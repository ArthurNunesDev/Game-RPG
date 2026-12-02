import { useAnimations, useGLTF } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Bone,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PropertyBinding,
  Skeleton,
  SkinnedMesh,
  type AnimationAction,
  type AnimationMixerEventMap,
  type Group,
  type Material,
} from "three";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import type { CharacterAppearance } from "./appearance";
import {
  ASSET_SOURCES,
  BODY_REGIONS,
  CAPES,
  HEADWEAR,
  MAIN_HAND,
  OFF_HAND,
  TINT_REGIONS,
  idleClipFor,
  skinnedMeshNames,
  type AssetSource,
  type AttachmentDef,
  type TintRegion,
} from "./catalog";

const assetUrl = (name: string) => `${import.meta.env.BASE_URL}assets/characters/${name}.glb`;
const SOURCE_URLS = ASSET_SOURCES.map(assetUrl);
const ANIMATIONS_URL = assetUrl("animations");
const BASE_SOURCE: AssetSource = "knight";

// O GLTFLoader sanitiza nomes de nós ("handslot.r" vira "handslotr"); o catálogo usa os nomes originais.
const nodeName = (name: string) => PropertyBinding.sanitizeNodeName(name);
const FADE_SECONDS = 0.25;

export function preloadCharacterAssets(): void {
  for (const url of [...SOURCE_URLS, ANIMATIONS_URL]) useGLTF.preload(url);
}

export interface PreviewRequest {
  readonly clip: string;
  readonly repetitions: number;
  /** Muda a cada clique para reiniciar o mesmo clipe. */
  readonly nonce: number;
}

interface ModularCharacterProps {
  readonly appearance: CharacterAppearance;
  readonly preview?: PreviewRequest | null;
}

interface BaseRig {
  readonly root: Object3D;
  /** Nó "Rig", pai das malhas com skin. */
  readonly skinParent: Object3D;
  readonly nodes: ReadonlyMap<string, Object3D>;
}

/** Clona o esqueleto da classe base e remove todas as malhas, deixando só os ossos. */
function createBaseRig(template: Object3D): BaseRig {
  const root = cloneSkeleton(template);
  const meshes: Object3D[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  for (const mesh of meshes) mesh.removeFromParent();

  const nodes = new Map<string, Object3D>();
  root.traverse((object) => {
    if (object.name) nodes.set(object.name, object);
  });

  const skinParent = nodes.get("Rig");
  if (!skinParent) throw new Error('Esqueleto base sem o nó "Rig".');
  return { root, skinParent, nodes };
}

function requireNode<T extends Object3D>(
  root: Object3D,
  name: string,
  guard: (object: Object3D) => object is T,
): T {
  const node = root.getObjectByName(nodeName(name));
  if (!node || !guard(node)) throw new Error(`Nó "${name}" ausente ou com tipo inesperado.`);
  return node;
}

const isSkinnedMesh = (object: Object3D): object is SkinnedMesh => object instanceof SkinnedMesh;
const isMesh = (object: Object3D): object is Mesh => object instanceof Mesh;

function cloneMaterial(material: Material | Material[]): MeshStandardMaterial {
  const source = Array.isArray(material) ? material[0] : material;
  if (!(source instanceof MeshStandardMaterial)) {
    throw new Error("Material inesperado nos assets de personagem.");
  }
  return source.clone();
}

/** Recria uma malha com skin de outra classe ligada aos ossos do esqueleto base. */
function createSkinnedPart(sourceRoot: Object3D, meshName: string, rig: BaseRig): SkinnedMesh {
  const source = requireNode(sourceRoot, meshName, isSkinnedMesh);
  const bones = source.skeleton.bones.map((bone) => {
    const target = rig.nodes.get(bone.name);
    if (!(target instanceof Bone)) throw new Error(`Osso "${bone.name}" ausente no esqueleto base.`);
    return target;
  });

  const mesh = new SkinnedMesh(source.geometry, cloneMaterial(source.material));
  mesh.name = source.name;
  mesh.position.copy(source.position);
  mesh.quaternion.copy(source.quaternion);
  mesh.scale.copy(source.scale);
  mesh.bind(new Skeleton(bones, source.skeleton.boneInverses), source.bindMatrix);
  mesh.castShadow = true;
  // A bounding box da geometria não acompanha a pose animada.
  mesh.frustumCulled = false;
  return mesh;
}

function createAttachment(sourceRoot: Object3D, def: AttachmentDef): { object: Mesh; material: MeshStandardMaterial } {
  const source = requireNode(sourceRoot, def.node, isMesh);
  const material = cloneMaterial(source.material);
  const object = new Mesh(source.geometry, material);
  object.name = source.name;
  object.position.copy(source.position);
  object.quaternion.copy(source.quaternion);
  object.scale.copy(source.scale);
  object.castShadow = true;
  return { object, material };
}

interface PartSet {
  readonly objects: Object3D[];
  /** Materiais que recebem tinta, por região. */
  readonly materials: Map<TintRegion, MeshStandardMaterial[]>;
  /** Materiais sem tinta (armas). */
  readonly untinted: MeshStandardMaterial[];
}

function disposePartSet(set: PartSet): void {
  for (const object of set.objects) object.removeFromParent();
  // Geometrias são compartilhadas com o cache do useGLTF; só os materiais clonados são nossos.
  for (const list of set.materials.values()) for (const material of list) material.dispose();
  for (const material of set.untinted) material.dispose();
}

function applyTints(set: PartSet, tints: CharacterAppearance["tints"]): void {
  for (const region of TINT_REGIONS) {
    for (const material of set.materials.get(region) ?? []) material.color.set(tints[region]);
  }
}

export function ModularCharacter({ appearance, preview = null }: ModularCharacterProps) {
  const sourceGltfs = useGLTF(SOURCE_URLS);
  const { animations } = useGLTF(ANIMATIONS_URL);

  const sourceRoots = useMemo(() => {
    const roots = new Map<AssetSource, Object3D>();
    ASSET_SOURCES.forEach((source, index) => {
      const gltf = sourceGltfs[index];
      if (!gltf) throw new Error(`Asset "${source}" não carregou.`);
      roots.set(source, gltf.scene);
    });
    return roots;
  }, [sourceGltfs]);

  const rootOf = (source: AssetSource): Object3D => {
    const root = sourceRoots.get(source);
    if (!root) throw new Error(`Asset "${source}" não carregou.`);
    return root;
  };

  // O esqueleto é criado uma única vez: o AnimationMixer guarda referências aos ossos,
  // então trocar peças não pode recriar a hierarquia.
  const rig = useMemo(() => createBaseRig(rootOf(BASE_SOURCE)), [sourceRoots]);

  const groupRef = useRef<Group>(null);
  const { actions, mixer } = useAnimations(animations, groupRef);

  const partSetRef = useRef<PartSet | null>(null);
  const tintsRef = useRef(appearance.tints);
  tintsRef.current = appearance.tints;

  const { head, body, arms, legs, headwear, cape } = appearance.parts;
  const { mainHand, offHand } = appearance.equipment;

  useLayoutEffect(() => {
    const regionSources = { head, body, arms, legs } as const;
    const set: PartSet = { objects: [], materials: new Map(), untinted: [] };
    const addMaterial = (region: TintRegion, material: MeshStandardMaterial) => {
      const list = set.materials.get(region) ?? [];
      list.push(material);
      set.materials.set(region, list);
    };

    for (const region of BODY_REGIONS) {
      const source = regionSources[region];
      for (const meshName of skinnedMeshNames(source, region)) {
        const mesh = createSkinnedPart(rootOf(source), meshName, rig);
        rig.skinParent.add(mesh);
        set.objects.push(mesh);
        addMaterial(region, mesh.material as MeshStandardMaterial);
      }
    }

    const attachments: Array<[TintRegion | null, AttachmentDef | null]> = [
      ["headwear", headwear === "none" ? null : HEADWEAR[headwear]],
      ["cape", cape === "none" ? null : CAPES[cape]],
      [null, mainHand === "none" ? null : MAIN_HAND[mainHand]],
      [null, offHand === "none" ? null : OFF_HAND[offHand]],
    ];

    for (const [region, def] of attachments) {
      if (!def) continue;
      const bone = rig.nodes.get(nodeName(def.bone));
      if (!bone) throw new Error(`Osso "${def.bone}" ausente no esqueleto base.`);
      const { object, material } = createAttachment(rootOf(def.source), def);
      bone.add(object);
      set.objects.push(object);
      if (region) addMaterial(region, material);
      else set.untinted.push(material);
    }

    applyTints(set, tintsRef.current);
    partSetRef.current = set;

    return () => {
      disposePartSet(set);
      if (partSetRef.current === set) partSetRef.current = null;
    };
    // rootOf depende só de sourceRoots.
  }, [rig, sourceRoots, head, body, arms, legs, headwear, cape, mainHand, offHand]);

  useLayoutEffect(() => {
    if (partSetRef.current) applyTints(partSetRef.current, appearance.tints);
  }, [appearance.tints]);

  const { height, build, headSize } = appearance.proportions;
  useLayoutEffect(() => {
    rig.root.scale.setScalar(height);
    rig.nodes.get("spine")?.scale.set(build, 1, build);
    // Compensa o porte no osso da cabeça para que ele não altere o tamanho dela.
    rig.nodes.get("head")?.scale.set(headSize / build, headSize, headSize / build);
  }, [rig, height, build, headSize]);

  // --- Animação -------------------------------------------------------------

  const currentActionRef = useRef<AnimationAction | null>(null);
  const previewPlayingRef = useRef(false);
  const idleName = idleClipFor(mainHand);
  const idleNameRef = useRef(idleName);
  idleNameRef.current = idleName;

  const transitionTo = (next: AnimationAction, repetitions: number) => {
    const previous = currentActionRef.current;
    next.reset();
    next.setLoop(Number.isFinite(repetitions) && repetitions === 1 ? LoopOnce : LoopRepeat, repetitions);
    next.clampWhenFinished = Number.isFinite(repetitions);
    next.setEffectiveWeight(1).play();
    if (previous && previous !== next) previous.crossFadeTo(next, FADE_SECONDS, false);
    else next.fadeIn(FADE_SECONDS);
    currentActionRef.current = next;
  };

  const transitionRef = useRef(transitionTo);
  transitionRef.current = transitionTo;

  // Idle muda conforme a arma; se um preview estiver tocando, ele volta para o idle novo ao terminar.
  useEffect(() => {
    const idle = actions[idleName];
    if (idle && !previewPlayingRef.current) transitionRef.current(idle, Number.POSITIVE_INFINITY);
  }, [actions, idleName]);

  useEffect(() => {
    if (!preview) return;
    const action = actions[preview.clip];
    if (!action) return;
    previewPlayingRef.current = true;
    transitionRef.current(action, Math.max(1, preview.repetitions));
  }, [actions, preview]);

  useEffect(() => {
    const onFinished = (event: AnimationMixerEventMap["finished"]) => {
      if (event.action !== currentActionRef.current) return;
      previewPlayingRef.current = false;
      const idle = actions[idleNameRef.current];
      if (idle) transitionRef.current(idle, Number.POSITIVE_INFINITY);
    };
    mixer.addEventListener("finished", onFinished);
    return () => mixer.removeEventListener("finished", onFinished);
  }, [actions, mixer]);

  return (
    <group ref={groupRef} dispose={null}>
      <primitive object={rig.root} />
    </group>
  );
}
