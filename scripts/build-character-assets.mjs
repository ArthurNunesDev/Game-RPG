// Gera os assets de personagem otimizados a partir do pack KayKit Adventurers (CC0).
//
// Uso: node scripts/build-character-assets.mjs <caminho/para/Characters/gltf>
//
// Saída em public/assets/characters/:
//   - <classe>.glb     → só malhas + esqueleto (sem animações)
//   - animations.glb   → só esqueleto + clipes (compartilhado por todas as classes)
//
// Tudo sai com EXT_meshopt_compression (o useGLTF do drei decodifica por padrão).
//
// As trilhas de escala constantes (~1) são removidas dos clipes para que os sliders
// de proporção (escala de ossos) não sejam sobrescritos pelo AnimationMixer a cada frame.

import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const SOURCES = {
  knight: "Knight.glb",
  mage: "Mage.glb",
  barbarian: "Barbarian.glb",
  rogue: "Rogue.glb",
  rogue_hooded: "Rogue_Hooded.glb",
};

const ANIMATION_SOURCE = "knight";
const SCALE_EPSILON = 1e-4;

const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error("Informe o diretório Characters/gltf do pack KayKit.");
  process.exit(1);
}

const outDir = path.resolve("public/assets/characters");
await mkdir(outDir, { recursive: true });

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

function isConstantUnitScale(sampler) {
  const values = sampler.getOutput()?.getArray();
  if (!values) return false;
  for (let i = 0; i < values.length; i += 1) {
    if (Math.abs(values[i] - 1) > SCALE_EPSILON) return false;
  }
  return true;
}

async function writeMeshesOnly(key, file) {
  const doc = await io.read(path.join(sourceDir, file));
  // Descartar só a Animation deixa samplers órfãos segurando os accessors; o prune não os remove.
  for (const animation of doc.getRoot().listAnimations()) {
    for (const channel of animation.listChannels()) channel.dispose();
    for (const sampler of animation.listSamplers()) sampler.dispose();
    animation.dispose();
  }
  await doc.transform(prune(), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(path.join(outDir, `${key}.glb`), doc);
}

async function writeAnimationsOnly(file) {
  const doc = await io.read(path.join(sourceDir, file));
  const root = doc.getRoot();

  for (const node of root.listNodes()) node.setMesh(null);
  for (const skin of root.listSkins()) skin.dispose();

  let removedScaleTracks = 0;
  let keptScaleTracks = 0;
  for (const animation of root.listAnimations()) {
    for (const channel of animation.listChannels()) {
      if (channel.getTargetPath() !== "scale") continue;
      const sampler = channel.getSampler();
      if (sampler && isConstantUnitScale(sampler)) {
        channel.dispose();
        sampler.dispose();
        removedScaleTracks += 1;
      } else {
        keptScaleTracks += 1;
      }
    }
  }

  await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(path.join(outDir, "animations.glb"), doc);
  console.log(`animations.glb: ${removedScaleTracks} trilhas de escala removidas, ${keptScaleTracks} mantidas`);
}

for (const [key, file] of Object.entries(SOURCES)) {
  await writeMeshesOnly(key, file);
  console.log(`${key}.glb ok`);
}
await writeAnimationsOnly(SOURCES[ANIMATION_SOURCE]);
