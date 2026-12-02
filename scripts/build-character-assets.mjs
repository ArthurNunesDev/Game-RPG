// Gera os assets de personagem otimizados a partir dos packs KayKit (CC0):
//   - Adventurers 1.0: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
//   - Skeletons 1.0:   https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
//
// Uso: node scripts/build-character-assets.mjs <dir-adventurers> <dir-skeletons>
//   (cada dir é a raiz do repositório clonado)
//
// Saída em public/assets/characters/:
//   - <fonte>.glb      → malhas + esqueleto de cada classe (sem animações)
//   - props.glb        → armas e escudos avulsos do pack Skeletons (um nó por peça)
//   - animations.glb   → só esqueleto + clipes (Skeletons tem 95 clipes, superconjunto dos Adventurers)
//
// Os dois packs usam o mesmo esqueleto ("Rig", 41 ossos), então as peças são intercambiáveis.
// Trilhas de escala constantes (~1) são removidas para não sobrescreverem os sliders de proporção.
// Tudo sai com EXT_meshopt_compression (o useGLTF do drei decodifica por padrão).

import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, mergeDocuments, prune, unpartition, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const [adventurersDir, skeletonsDir] = process.argv.slice(2);
if (!adventurersDir || !skeletonsDir) {
  console.error("Uso: node scripts/build-character-assets.mjs <dir-adventurers> <dir-skeletons>");
  process.exit(1);
}

const ADV = path.join(adventurersDir, "addons/kaykit_character_pack_adventures/Characters/gltf");
const SKL = path.join(skeletonsDir, "addons/kaykit_character_pack_skeletons/Characters/gltf");
const SKL_ASSETS = path.join(skeletonsDir, "addons/kaykit_character_pack_skeletons/Assets/gltf");

const CHARACTER_SOURCES = {
  knight: path.join(ADV, "Knight.glb"),
  mage: path.join(ADV, "Mage.glb"),
  barbarian: path.join(ADV, "Barbarian.glb"),
  rogue: path.join(ADV, "Rogue.glb"),
  rogue_hooded: path.join(ADV, "Rogue_Hooded.glb"),
  skeleton_warrior: path.join(SKL, "Skeleton_Warrior.glb"),
  skeleton_mage: path.join(SKL, "Skeleton_Mage.glb"),
  skeleton_rogue: path.join(SKL, "Skeleton_Rogue.glb"),
  skeleton_minion: path.join(SKL, "Skeleton_Minion.glb"),
};

const PROPS = [
  "Skeleton_Axe",
  "Skeleton_Blade",
  "Skeleton_Crossbow",
  "Skeleton_Staff",
  "Skeleton_Shield_Large_A",
  "Skeleton_Shield_Large_B",
  "Skeleton_Shield_Small_A",
  "Skeleton_Shield_Small_B",
];

const ANIMATION_SOURCE = path.join(SKL, "Skeleton_Warrior.glb");
const SCALE_EPSILON = 1e-4;

const outDir = path.resolve("public/assets/characters");
await mkdir(outDir, { recursive: true });

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const compress = () => meshopt({ encoder: MeshoptEncoder, level: "medium" });

function disposeAnimations(doc) {
  // Descartar só a Animation deixa samplers órfãos segurando os accessors; o prune não os remove.
  for (const animation of doc.getRoot().listAnimations()) {
    for (const channel of animation.listChannels()) channel.dispose();
    for (const sampler of animation.listSamplers()) sampler.dispose();
    animation.dispose();
  }
}

function isConstantUnitScale(sampler) {
  const values = sampler.getOutput()?.getArray();
  if (!values) return false;
  for (let i = 0; i < values.length; i += 1) {
    if (Math.abs(values[i] - 1) > SCALE_EPSILON) return false;
  }
  return true;
}

async function writeCharacter(key, file) {
  const doc = await io.read(file);
  disposeAnimations(doc);
  await doc.transform(prune(), dedup(), weld(), compress());
  await io.write(path.join(outDir, `${key}.glb`), doc);
  console.log(`${key}.glb ok`);
}

async function writeProps() {
  const [first, ...rest] = PROPS;
  const doc = await io.read(path.join(SKL_ASSETS, `${first}.gltf`));
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];

  for (const name of rest) {
    const other = await io.read(path.join(SKL_ASSETS, `${name}.gltf`));
    const map = mergeDocuments(doc, other);
    for (const otherScene of other.getRoot().listScenes()) {
      const merged = map.get(otherScene);
      for (const child of merged.listChildren()) scene.addChild(child);
      merged.dispose();
    }
  }

  await doc.transform(unpartition(), prune(), dedup(), weld(), compress());
  await io.write(path.join(outDir, "props.glb"), doc);
  console.log("props.glb ok");
}

async function writeAnimations() {
  const doc = await io.read(ANIMATION_SOURCE);
  const root = doc.getRoot();

  for (const node of root.listNodes()) node.setMesh(null);
  for (const skin of root.listSkins()) skin.dispose();

  let removed = 0;
  const droppedClips = [];
  for (const animation of root.listAnimations()) {
    const animatesScale = animation.listChannels().some((channel) => {
      const sampler = channel.getSampler();
      return channel.getTargetPath() === "scale" && sampler && !isConstantUnitScale(sampler);
    });
    if (animatesScale) {
      // Clipes que escalam ossos (ex.: Spawn_*) deixariam os sliders de proporção corrompidos.
      droppedClips.push(animation.getName());
      for (const channel of animation.listChannels()) channel.dispose();
      for (const sampler of animation.listSamplers()) sampler.dispose();
      animation.dispose();
      continue;
    }
    for (const channel of animation.listChannels()) {
      if (channel.getTargetPath() !== "scale") continue;
      channel.getSampler()?.dispose();
      channel.dispose();
      removed += 1;
    }
  }

  await doc.transform(prune({ keepLeaves: true }), dedup(), compress());
  await io.write(path.join(outDir, "animations.glb"), doc);
  console.log(`animations.glb: ${root.listAnimations().length} clipes, ${removed} trilhas de escala removidas, clipes descartados: ${droppedClips.join(", ")}`);
}

for (const [key, file] of Object.entries(CHARACTER_SOURCES)) await writeCharacter(key, file);
await writeProps();
await writeAnimations();
