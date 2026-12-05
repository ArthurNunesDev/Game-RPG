import { useAnimations, useGLTF } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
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
  type Material,
} from "three";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { buildShape, type ShapeId } from "./accessories";
import type { CharacterAppearance } from "./appearance";
import {
  ASSET_SOURCES,
  PALETTE_COLORS,
  SLOTS,
  TINT_REGIONS,
  idleClipFor,
  partOption,
  pieceRegion,
  type AssetSource,
  type HeadId,
  type MeshPiece,
  type SlotKey,
  type TintRegion,
} from "./catalog";
import { frameInBone, type FramedBone } from "./rigSpace";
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
/** Brilho da auréola (peças com `glow`). */
const GLOW_COLOR = "#ffcf5a";

const SLOT_KEYS = Object.keys(SLOTS) as SlotKey[];

// O GLTFLoader sanitiza nomes de nós ("handslot.r" vira "handslotr"); o catálogo usa os nomes originais.
const nodeName = (name: string) => PropertyBinding.sanitizeNodeName(name);

/** Texturas dos Adventurers seguem o layout pele/cabelo/olhos; Skeletons e props não. */
const hasPaletteLayout = (source: AssetSource) => !source.startsWith("skeleton") && source !== "props";

/** Barbas e orelhas usam a textura da cabeça escolhida (mesma cor de cabelo e pele). */
function headTexture(head: HeadId): AssetSource {
  const first = partOption("head", head).pieces[0];
  const source = first && first.kind !== "procedural" ? first.source : BASE_SOURCE;
  return hasPaletteLayout(source) ? source : BASE_SOURCE;
}

// Geometrias dos acessórios modelados em código: estáticas e compartilhadas entre personagens.
const shapeGeometries = new Map<string, BufferGeometry>();
function shapeGeometry(shape: ShapeId, bone: FramedBone, mirror: boolean): BufferGeometry {
  const key = `${shape}|${bone}|${mirror ? "m" : ""}`;
  const cached = shapeGeometries.get(key);
  if (cached) return cached;
  const data = buildShape(shape, bone, mirror);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.position, 3));
  geometry.setAttribute("normal", new BufferAttribute(data.normal, 3));
  geometry.setAttribute("uv", new BufferAttribute(data.uv, 2));
  geometry.setIndex(new BufferAttribute(data.index, 1));
  geometry.computeBoundingSphere();
  shapeGeometries.set(key, geometry);
  return geometry;
}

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
  // Geometrias são compartilhadas (cache do useGLTF e dos acessórios); só os materiais clonados são nossos.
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

  const { head, body, arms, legs, headwear, cape, mainHand, offHand, beard, face, horns, shoulders, back, waist } = appearance.parts;

  // Material-base (com a textura) de cada asset, para os acessórios modelados em código.
  const textureMaterials = useMemo(() => {
    const materials = new Map<AssetSource, MeshStandardMaterial>();
    for (const [source, root] of sourceRoots) {
      root.traverse((object) => {
        if (materials.has(source) || !(object instanceof Mesh)) return;
        const material = firstMaterial(object.material);
        if (material.map && !isGlowMaterial(material)) materials.set(source, material);
      });
    }
    return materials;
  }, [sourceRoots]);

  useLayoutEffect(() => {
    const parts = { head, body, arms, legs, headwear, cape, mainHand, offHand, beard, face, horns, shoulders, back, waist };
    const set: PartSet = { objects: [], tinted: new Map(), glow: new Map() };

    const rootOf = (source: AssetSource): Object3D => {
      const root = sourceRoots.get(source);
      if (!root) throw new Error(`Asset "${source}" não carregou.`);
      return root;
    };

    const boneNode = (name: string): Object3D => {
      const bone = rig.nodes.get(nodeName(name));
      if (!bone) throw new Error(`Osso "${name}" ausente no esqueleto base.`);
      return bone;
    };

    const prepareMaterial = (source: MeshStandardMaterial, texture: AssetSource, region: TintRegion): MeshStandardMaterial => {
      const material = source.clone();
      if (isGlowMaterial(material)) {
        set.glow.set(material, { color: `#${material.color.getHexString()}`, emissive: `#${material.emissive.getHexString()}` });
        return material;
      }
      const handle = applyPaletteShader(material, uniforms, hasPaletteLayout(texture));
      const list = set.tinted.get(region) ?? [];
      list.push(handle);
      set.tinted.set(region, list);
      return material;
    };

    const build = (piece: MeshPiece, region: TintRegion) => {
      if (piece.kind === "procedural") {
        const texture = piece.texture === "head" ? headTexture(parts.head) : piece.texture;
        const base = textureMaterials.get(texture);
        if (!base) throw new Error(`Textura "${texture}" não carregou.`);
        const material = prepareMaterial(base, texture, region);
        if (piece.glow) {
          material.emissive.set(GLOW_COLOR);
          material.emissiveIntensity = 0.85;
        }
        const mesh = new Mesh(shapeGeometry(piece.shape, piece.bone, piece.mirror === true), material);
        mesh.name = piece.shape;
        mesh.castShadow = true;
        boneNode(piece.bone).add(mesh);
        set.objects.push(mesh);
        return;
      }

      const source = requireNode(rootOf(piece.source), piece.node);
      if (!(source instanceof Mesh)) throw new Error(`"${piece.node}" não é uma malha.`);
      const material = prepareMaterial(firstMaterial(source.material), piece.source, region);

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

      const mesh = new Mesh(source.geometry, material);
      mesh.name = source.name;
      mesh.position.copy(source.position);
      mesh.quaternion.copy(source.quaternion);
      mesh.scale.copy(source.scale);
      mesh.castShadow = true;

      if (piece.kind === "placed") {
        // Um "encaixe" no lugar da mão: a peça mantém o próprio transform relativo a ele.
        const holder = new Group();
        holder.name = `${source.name}_holder`;
        holder.matrixAutoUpdate = false;
        holder.matrix.fromArray(frameInBone(piece.bone, piece.frame));
        holder.add(mesh);
        boneNode(piece.bone).add(holder);
        set.objects.push(holder);
        return;
      }

      boneNode(piece.bone).add(mesh);
      set.objects.push(mesh);
    };

    for (const slot of SLOT_KEYS) {
      for (const piece of partOption(slot, parts[slot]).pieces) build(piece, pieceRegion(slot, piece));
    }

    applyColors(set, uniforms, appearanceRef.current);
    partSetRef.current = set;

    return () => {
      disposePartSet(set);
      if (partSetRef.current === set) partSetRef.current = null;
    };
  }, [rig, sourceRoots, textureMaterials, uniforms, head, body, arms, legs, headwear, cape, mainHand, offHand, beard, face, horns, shoulders, back, waist]);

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
