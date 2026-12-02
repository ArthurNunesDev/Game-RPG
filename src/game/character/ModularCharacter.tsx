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
  Vector3,
  type AnimationAction,
  type AnimationMixerEventMap,
  type Group,
  type Material,
} from "three";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import type { CharacterAppearance } from "./appearance";
import {
  ASSET_SOURCES,
  PALETTE_COLORS,
  SLOTS,
  TINT_REGIONS,
  idleClipFor,
  partOption,
  type AssetSource,
  type MeshPiece,
  type SlotKey,
  type TintRegion,
} from "./catalog";
import {
  applyPaletteShader,
  createPaletteUniforms,
  setPaletteColor,
  type PaletteMaterialHandle,
  type PaletteUniforms,
} from "./paletteMaterial";

const assetUrl = (name: string) => `${import.meta.env.BASE_URL}assets/characters/${name}.glb`;
const SOURCE_URLS = ASSET_SOURCES.map(assetUrl);
const ANIMATIONS_URL = assetUrl("animations");
export const CHARACTER_ASSET_URLS: readonly string[] = [...SOURCE_URLS, ANIMATIONS_URL];

const BASE_SOURCE: AssetSource = "knight";
const FADE_SECONDS = 0.25;

const SLOT_REGION: Record<SlotKey, TintRegion> = {
  head: "head",
  body: "body",
  arms: "arms",
  legs: "legs",
  headwear: "headwear",
  cape: "cape",
  mainHand: "equipment",
  offHand: "equipment",
};
const SLOT_KEYS = Object.keys(SLOTS) as SlotKey[];

// O GLTFLoader sanitiza nomes de nós ("handslot.r" vira "handslotr"); o catálogo usa os nomes originais.
const nodeName = (name: string) => PropertyBinding.sanitizeNodeName(name);

/** Texturas dos Adventurers seguem o layout pele/cabelo/olhos; Skeletons e props não. */
const hasPaletteLayout = (source: AssetSource) => !source.startsWith("skeleton") && source !== "props";

export function preloadCharacterAssets(): void {
  for (const url of CHARACTER_ASSET_URLS) useGLTF.preload(url);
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
  /** Substitui o idle automático (ex.: sentado na tela inicial). */
  readonly idleClip?: string;
  /** Desloca o início do idle para personagens lado a lado não ficarem sincronizados. */
  readonly timeOffset?: number;
}

interface BaseRig {
  readonly root: Object3D;
  /** Nó "Rig", pai das malhas com skin. */
  readonly skinParent: Object3D;
  readonly nodes: ReadonlyMap<string, Object3D>;
  /** Distância vertical quadril→tornozelo na pose de repouso, para compensar o slider de pernas. */
  readonly legLength: number;
}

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

  root.updateMatrixWorld(true);
  const hip = nodes.get(nodeName("upperleg.l"))?.getWorldPosition(new Vector3());
  const ankle = nodes.get(nodeName("foot.l"))?.getWorldPosition(new Vector3());
  const legLength = hip && ankle ? Math.max(0, hip.y - ankle.y) : 0;

  return { root, skinParent, nodes, legLength };
}

function requireNode(root: Object3D, name: string): Object3D {
  const node = root.getObjectByName(nodeName(name));
  if (!node) throw new Error(`Nó "${name}" ausente nos assets.`);
  return node;
}

function firstMaterial(material: Material | Material[]): MeshStandardMaterial {
  const source = Array.isArray(material) ? material[0] : material;
  if (!(source instanceof MeshStandardMaterial)) throw new Error("Material inesperado nos assets de personagem.");
  return source;
}

/** Material "Glow" dos olhos dos esqueletos: emissivo, recolorido pela cor dos olhos. */
const isGlowMaterial = (material: MeshStandardMaterial) => material.name === "Glow";

interface PartSet {
  readonly objects: Object3D[];
  readonly tinted: Map<TintRegion, PaletteMaterialHandle[]>;
  readonly glow: Map<MeshStandardMaterial, { color: string; emissive: string }>;
}

function disposePartSet(set: PartSet): void {
  for (const object of set.objects) object.removeFromParent();
  // Geometrias são compartilhadas com o cache do useGLTF; só os materiais clonados são nossos.
  for (const list of set.tinted.values()) for (const handle of list) handle.material.dispose();
  for (const material of set.glow.keys()) material.dispose();
}

function applyColors(set: PartSet, uniforms: PaletteUniforms, appearance: CharacterAppearance): void {
  for (const channel of PALETTE_COLORS) setPaletteColor(uniforms, channel, appearance.colors[channel]);
  for (const region of TINT_REGIONS) {
    for (const handle of set.tinted.get(region) ?? []) handle.tint.value.set(appearance.tints[region]);
  }
  const eyes = appearance.colors.eyes;
  for (const [material, original] of set.glow) {
    material.color.set(eyes ?? original.color);
    material.emissive.set(eyes ?? original.emissive);
  }
}

export function ModularCharacter({ appearance, preview = null, idleClip, timeOffset = 0 }: ModularCharacterProps) {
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

  // O esqueleto é criado uma única vez: o AnimationMixer guarda referências aos ossos,
  // então trocar peças não pode recriar a hierarquia.
  const rig = useMemo(() => {
    const template = sourceRoots.get(BASE_SOURCE);
    if (!template) throw new Error("Esqueleto base não carregou.");
    return createBaseRig(template);
  }, [sourceRoots]);

  const uniforms = useMemo(createPaletteUniforms, []);
  const groupRef = useRef<Group>(null);
  const { actions, mixer } = useAnimations(animations, groupRef);

  const partSetRef = useRef<PartSet | null>(null);
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;

  const { head, body, arms, legs, headwear, cape, mainHand, offHand } = appearance.parts;

  useLayoutEffect(() => {
    const parts = { head, body, arms, legs, headwear, cape, mainHand, offHand };
    const set: PartSet = { objects: [], tinted: new Map(), glow: new Map() };

    const rootOf = (source: AssetSource): Object3D => {
      const root = sourceRoots.get(source);
      if (!root) throw new Error(`Asset "${source}" não carregou.`);
      return root;
    };

    const prepareMaterial = (source: MeshStandardMaterial, piece: MeshPiece, region: TintRegion): MeshStandardMaterial => {
      const material = source.clone();
      if (isGlowMaterial(material)) {
        set.glow.set(material, { color: `#${material.color.getHexString()}`, emissive: `#${material.emissive.getHexString()}` });
        return material;
      }
      const handle = applyPaletteShader(material, uniforms, hasPaletteLayout(piece.source));
      const list = set.tinted.get(region) ?? [];
      list.push(handle);
      set.tinted.set(region, list);
      return material;
    };

    const build = (piece: MeshPiece, region: TintRegion) => {
      const source = requireNode(rootOf(piece.source), piece.node);
      if (!(source instanceof Mesh)) throw new Error(`"${piece.node}" não é uma malha.`);
      const material = prepareMaterial(firstMaterial(source.material), piece, region);

      if (piece.kind === "skinned") {
        if (!(source instanceof SkinnedMesh)) throw new Error(`"${piece.node}" não tem skin.`);
        const bones = source.skeleton.bones.map((bone) => {
          const target = rig.nodes.get(bone.name);
          if (!(target instanceof Bone)) throw new Error(`Osso "${bone.name}" ausente no esqueleto base.`);
          return target;
        });
        const mesh = new SkinnedMesh(source.geometry, material);
        mesh.name = source.name;
        mesh.position.copy(source.position);
        mesh.quaternion.copy(source.quaternion);
        mesh.scale.copy(source.scale);
        mesh.bind(new Skeleton(bones, source.skeleton.boneInverses), source.bindMatrix);
        mesh.castShadow = true;
        // A bounding box da geometria não acompanha a pose animada.
        mesh.frustumCulled = false;
        rig.skinParent.add(mesh);
        set.objects.push(mesh);
        return;
      }

      const bone = rig.nodes.get(nodeName(piece.bone));
      if (!bone) throw new Error(`Osso "${piece.bone}" ausente no esqueleto base.`);
      const mesh = new Mesh(source.geometry, material);
      mesh.name = source.name;
      mesh.position.copy(source.position);
      mesh.quaternion.copy(source.quaternion);
      mesh.scale.copy(source.scale);
      mesh.castShadow = true;
      bone.add(mesh);
      set.objects.push(mesh);
    };

    for (const slot of SLOT_KEYS) {
      for (const piece of partOption(slot, parts[slot]).pieces) build(piece, SLOT_REGION[slot]);
    }

    applyColors(set, uniforms, appearanceRef.current);
    partSetRef.current = set;

    return () => {
      disposePartSet(set);
      if (partSetRef.current === set) partSetRef.current = null;
    };
  }, [rig, sourceRoots, uniforms, head, body, arms, legs, headwear, cape, mainHand, offHand]);

  useLayoutEffect(() => {
    if (partSetRef.current) applyColors(partSetRef.current, uniforms, appearance);
  }, [uniforms, appearance]);

  const { height, build: buildScale, headSize, arms: armScale, legs: legScale } = appearance.proportions;
  useLayoutEffect(() => {
    const node = (name: string) => rig.nodes.get(nodeName(name));
    rig.root.scale.setScalar(height);
    // Pernas mais longas empurrariam os pés para dentro do chão: sobe a raiz na mesma medida.
    rig.root.position.y = (legScale - 1) * rig.legLength * height;
    node("spine")?.scale.set(buildScale, 1, buildScale);
    // Compensa o porte no osso da cabeça para que ele não altere o tamanho dela.
    node("head")?.scale.set(headSize / buildScale, headSize, headSize / buildScale);
    for (const side of ["l", "r"]) {
      node(`upperarm.${side}`)?.scale.setScalar(armScale);
      node(`upperleg.${side}`)?.scale.setScalar(legScale);
      // Mantém os pés no tamanho original.
      node(`foot.${side}`)?.scale.setScalar(1 / legScale);
    }
  }, [rig, height, buildScale, headSize, armScale, legScale]);

  // --- Animação -------------------------------------------------------------

  const currentActionRef = useRef<AnimationAction | null>(null);
  const previewPlayingRef = useRef(false);
  const idleName = idleClip ?? idleClipFor(mainHand);
  const idleNameRef = useRef(idleName);
  idleNameRef.current = idleName;

  const transitionTo = (next: AnimationAction, repetitions: number) => {
    const previous = currentActionRef.current;
    next.reset();
    next.setLoop(repetitions === 1 ? LoopOnce : LoopRepeat, repetitions);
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
    if (!idle || previewPlayingRef.current) return;
    const isFirst = currentActionRef.current === null;
    transitionRef.current(idle, Number.POSITIVE_INFINITY);
    if (isFirst && timeOffset > 0) idle.time = timeOffset % Math.max(idle.getClip().duration, 0.001);
  }, [actions, idleName, timeOffset]);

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
