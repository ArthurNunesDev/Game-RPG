// Gera um campo de treino simples a partir de uma semente e de um tema: obstáculos, pedras,
// água decorativa e pontos dos bonecos. Mesma semente + tema = mesmo mapa.

import { THEMES, type ThemeId } from "./themes";

export interface Collider {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface Tree {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotation: number;
  readonly hue: number;
}

export interface Rock {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotation: readonly [number, number, number];
}

export interface Patch {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly shade: number;
}

export interface ArenaMap {
  readonly seed: number;
  readonly theme: ThemeId;
  /** Metade do lado do quadrado jogável. */
  readonly halfSize: number;
  readonly trees: readonly Tree[];
  readonly rocks: readonly Rock[];
  readonly patches: readonly Patch[];
  readonly pools: readonly Patch[];
  readonly targetSpots: ReadonlyArray<{ x: number; z: number; facing: number }>;
  readonly colliders: readonly Collider[];
}

/** PRNG determinístico (mulberry32). */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

const SPAWN_CLEAR_RADIUS = 7;

/** Lugares reservados para criaturas: o elenco da sala usa até este número (MAX_ROSTER). */
export const TARGET_SPOTS = 8;

export function generateArena(seed: number, theme: ThemeId = "forest", targetCount = TARGET_SPOTS): ArenaMap {
  const random = createRandom(seed);
  const config = THEMES[theme];
  const between = (min: number, max: number) => min + random() * (max - min);
  const halfSize = 30;
  const occupied: Collider[] = [];

  const isFree = (x: number, z: number, radius: number, gap: number) =>
    Math.hypot(x, z) > SPAWN_CLEAR_RADIUS + radius &&
    occupied.every((other) => Math.hypot(other.x - x, other.z - z) > other.radius + radius + gap);

  const place = (count: number, radius: (i: number) => number, gap: number, inner = 0): Array<{ x: number; z: number; r: number }> => {
    const result: Array<{ x: number; z: number; r: number }> = [];
    for (let i = 0, attempts = 0; result.length < count && attempts < count * 40; attempts += 1) {
      const r = radius(i);
      const x = between(-halfSize + 2, halfSize - 2);
      const z = between(-halfSize + 2, halfSize - 2);
      if (Math.hypot(x, z) < inner || !isFree(x, z, r, gap)) continue;
      occupied.push({ x, z, radius: r });
      result.push({ x, z, r });
      i += 1;
    }
    return result;
  };

  // Bonecos primeiro, num anel próximo do centro, para ficarem sempre acessíveis.
  const targetSpots: Array<{ x: number; z: number; facing: number }> = [];
  const baseAngle = between(0, Math.PI * 2);
  for (let i = 0; i < targetCount; i += 1) {
    const angle = baseAngle + (i / targetCount) * Math.PI * 1.2 - 0.6;
    const distance = between(9, 13);
    const x = Math.sin(angle) * distance;
    const z = -Math.cos(angle) * distance;
    occupied.push({ x, z, radius: 1.6 });
    // Virado para o centro (onde o jogador nasce).
    targetSpots.push({ x, z, facing: Math.atan2(-x, -z) });
  }

  const pools = config.water
    ? place(5, () => between(2, 4), 1, 10).map(({ x, z, r }) => ({ x, z, radius: r, shade: 0 }))
    : [];
  // Água é decorativa: sai da lista de ocupados para o personagem poder andar nela.
  occupied.splice(occupied.length - pools.length, pools.length);

  const trees = place(config.obstacleCount, () => between(0.9, 1.4), 1.2, 12).map(({ x, z, r }) => ({
    x,
    z,
    scale: r,
    rotation: between(0, Math.PI * 2),
    hue: between(-0.04, 0.05),
  }));

  const rocks = place(config.rockCount, () => between(0.5, 1.2), 0.6).map(({ x, z, r }) => ({
    x,
    z,
    scale: r,
    rotation: [between(0, 3), between(0, 3), between(0, 3)] as const,
  }));

  const patches = Array.from({ length: 26 }, () => ({
    x: between(-halfSize, halfSize),
    z: between(-halfSize, halfSize),
    radius: between(1.5, 4.5),
    shade: between(-0.06, 0.06),
  }));

  // Criaturas não entram aqui: elas andam e morrem, então colidem pela posição atual (pushOutOfCircles).
  const colliders: Collider[] = [
    ...trees.map((t) => ({ x: t.x, z: t.z, radius: 0.45 * t.scale + 0.35 })),
    ...rocks.map((r) => ({ x: r.x, z: r.z, radius: r.scale * 0.75 + 0.3 })),
  ];

  return { seed, theme, halfSize, trees, rocks, patches, pools, targetSpots, colliders };
}

export const CREATURE_RADIUS = 0.9;

/** Empurra um ponto para fora de círculos (criaturas vivas, por exemplo). */
export function pushOutOfCircles(x: number, z: number, radius: number, circles: ReadonlyArray<{ readonly x: number; readonly z: number; readonly radius: number }>): [number, number] {
  let nx = x;
  let nz = z;
  for (const circle of circles) {
    const dx = nx - circle.x;
    const dz = nz - circle.z;
    const distance = Math.hypot(dx, dz);
    const minimum = circle.radius + radius;
    if (distance < minimum && distance > 1e-4) {
      nx = circle.x + (dx / distance) * minimum;
      nz = circle.z + (dz / distance) * minimum;
    }
  }
  return [nx, nz];
}

/** Lugares das criaturas espalhados pelo anel, conforme quantas são. */
export function spotsFor(map: ArenaMap, count: number): ArenaMap["targetSpots"] {
  const total = map.targetSpots.length;
  const used = Math.min(count, total);
  return Array.from({ length: used }, (_, i) => map.targetSpots[Math.floor((i * total) / used)]!);
}

/** Empurra um ponto para fora dos colisores e o mantém dentro dos limites. */
export function resolveCollisions(x: number, z: number, radius: number, map: ArenaMap): [number, number] {
  let nx = Math.max(-map.halfSize + radius, Math.min(map.halfSize - radius, x));
  let nz = Math.max(-map.halfSize + radius, Math.min(map.halfSize - radius, z));
  for (const collider of map.colliders) {
    const dx = nx - collider.x;
    const dz = nz - collider.z;
    const distance = Math.hypot(dx, dz);
    const minimum = collider.radius + radius;
    if (distance < minimum && distance > 1e-4) {
      nx = collider.x + (dx / distance) * minimum;
      nz = collider.z + (dz / distance) * minimum;
    }
  }
  return [nx, nz];
}
