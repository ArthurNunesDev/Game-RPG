// Espaço do esqueleto KayKit na pose de repouso ("bind pose").
//
// Peças novas (acessórios gerados em código e armas reaproveitadas nas costas/cintura) são
// descritas no espaço do modelo — y para cima, rosto para +z, lado esquerdo do personagem em +x,
// pés em y = 0 — e convertidas aqui para o espaço local do osso onde ficam presas. Assim elas
// acompanham o osso nas animações e nos sliders de proporção.
//
// Os valores vêm do knight.glb (todos os packs KayKit usam o mesmo esqueleto de 41 ossos).

export type Vec3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

/** Ossos onde peças podem ser presas. */
export type Bone = "head" | "chest" | "spine" | "hips" | "upperarm.l" | "upperarm.r" | "handslot.l" | "handslot.r";

/** Ossos com quadro de repouso conhecido (necessário para converter do espaço do modelo). */
export type FramedBone = Exclude<Bone, "handslot.l" | "handslot.r">;

interface BindFrame {
  readonly position: Vec3;
  readonly rotation: Quat;
}

const HIPS_Y = 0.4056634306907654;
const SPINE_Y = HIPS_Y + 0.19197750091552734;
const CHEST_Y = SPINE_Y + 0.37498795986175537;
const HEAD_Y = CHEST_Y + 0.26879656314849854;
const SHOULDER_X = 0.21200737357139587;
const SHOULDER_Y = CHEST_Y + 0.13413214683532715;

export const BIND_FRAMES: Readonly<Record<FramedBone, BindFrame>> = {
  hips: { position: [0, HIPS_Y, 0], rotation: [0, 0, 0, 1] },
  spine: { position: [0, SPINE_Y, 0], rotation: [0, 0, 0, 1] },
  chest: { position: [0, CHEST_Y, 0], rotation: [0, 0, 0, 1] },
  head: { position: [0, HEAD_Y, 0], rotation: [0, 0, 0, 1] },
  "upperarm.l": {
    position: [SHOULDER_X, SHOULDER_Y, 0],
    rotation: [-0.5141214728355408, -0.485467791557312, -0.4854677617549896, 0.5141218900680542],
  },
  "upperarm.r": {
    position: [-SHOULDER_X, SHOULDER_Y, 0],
    rotation: [-0.514121413230896, 0.48546773195266724, 0.4854677617549896, 0.514121949672699],
  },
};

export function hasBindFrame(bone: Bone): bone is FramedBone {
  return bone in BIND_FRAMES;
}

// --- Álgebra mínima (matriz afim 3×4 por linhas) ------------------------------------------------

/** Transformação afim: p' = R·p + t, com R guardada por linhas. */
export interface Affine {
  readonly r0: Vec3;
  readonly r1: Vec3;
  readonly r2: Vec3;
  readonly t: Vec3;
}

export const IDENTITY: Affine = { r0: [1, 0, 0], r1: [0, 1, 0], r2: [0, 0, 1], t: [0, 0, 0] };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function applyAffine(m: Affine, p: Vec3): Vec3 {
  return [dot(m.r0, p) + m.t[0], dot(m.r1, p) + m.t[1], dot(m.r2, p) + m.t[2]];
}

/** Só a parte linear (direções). */
export function applyLinear(m: Affine, d: Vec3): Vec3 {
  return [dot(m.r0, d), dot(m.r1, d), dot(m.r2, d)];
}

/** a·b: aplica b e depois a. */
export function compose(a: Affine, b: Affine): Affine {
  const col = (k: 0 | 1 | 2): Vec3 => [b.r0[k], b.r1[k], b.r2[k]];
  const c0 = col(0);
  const c1 = col(1);
  const c2 = col(2);
  const row = (r: Vec3): Vec3 => [dot(r, c0), dot(r, c1), dot(r, c2)];
  return { r0: row(a.r0), r1: row(a.r1), r2: row(a.r2), t: applyAffine(a, b.t) };
}

export function composeAll(...steps: Affine[]): Affine {
  return steps.reduce((acc, step) => compose(acc, step), IDENTITY);
}

export const translate = (x: number, y: number, z: number): Affine => ({ ...IDENTITY, t: [x, y, z] });

export const scale = (x: number, y = x, z = x): Affine => ({ r0: [x, 0, 0], r1: [0, y, 0], r2: [0, 0, z], t: [0, 0, 0] });

const DEG = Math.PI / 180;

export function rotateX(degrees: number): Affine {
  const c = Math.cos(degrees * DEG);
  const s = Math.sin(degrees * DEG);
  return { r0: [1, 0, 0], r1: [0, c, -s], r2: [0, s, c], t: [0, 0, 0] };
}

export function rotateY(degrees: number): Affine {
  const c = Math.cos(degrees * DEG);
  const s = Math.sin(degrees * DEG);
  return { r0: [c, 0, s], r1: [0, 1, 0], r2: [-s, 0, c], t: [0, 0, 0] };
}

export function rotateZ(degrees: number): Affine {
  const c = Math.cos(degrees * DEG);
  const s = Math.sin(degrees * DEG);
  return { r0: [c, -s, 0], r1: [s, c, 0], r2: [0, 0, 1], t: [0, 0, 0] };
}

/** Rotação em X, depois Y, depois Z (eixos fixos do modelo). */
export const rotateXYZ = (x: number, y: number, z: number): Affine => composeAll(rotateZ(z), rotateY(y), rotateX(x));

function fromQuat([x, y, z, w]: Quat): Affine {
  return {
    r0: [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    r1: [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    r2: [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    t: [0, 0, 0],
  };
}

/** Inversa de uma transformação rígida (rotação + translação). */
function invertRigid(m: Affine): Affine {
  const r0: Vec3 = [m.r0[0], m.r1[0], m.r2[0]];
  const r1: Vec3 = [m.r0[1], m.r1[1], m.r2[1]];
  const r2: Vec3 = [m.r0[2], m.r1[2], m.r2[2]];
  const t: Vec3 = [-dot(r0, m.t), -dot(r1, m.t), -dot(r2, m.t)];
  return { r0, r1, r2, t };
}

const modelToBoneCache = new Map<FramedBone, Affine>();

/** Leva pontos do espaço do modelo (pose de repouso) para o espaço local do osso. */
export function modelToBone(bone: FramedBone): Affine {
  const cached = modelToBoneCache.get(bone);
  if (cached) return cached;
  const frame = BIND_FRAMES[bone];
  const world = compose(translate(...frame.position), fromQuat(frame.rotation));
  const inverse = invertRigid(world);
  modelToBoneCache.set(bone, inverse);
  return inverse;
}

/** Espelha no eixo x do modelo (lado esquerdo ↔ direito do personagem). */
export const MIRROR_X: Affine = scale(-1, 1, 1);

/** Matriz 4×4 coluna-maior (formato do three.js / WebGL). */
export function toMatrix4(m: Affine): number[] {
  return [m.r0[0], m.r1[0], m.r2[0], 0, m.r0[1], m.r1[1], m.r2[1], 0, m.r0[2], m.r1[2], m.r2[2], 0, m.t[0], m.t[1], m.t[2], 1];
}

/**
 * Quadro no espaço do modelo que faz o papel da "mão" que segura uma peça reaproveitada.
 * `y` é para onde a peça aponta (lâmina, cabo, alça) e `z` para onde fica a face larga
 * (o lado chato da lâmina, a frente do escudo), como no encaixe original da mão.
 */
export interface ModelFrame {
  readonly position: Vec3;
  readonly y: Vec3;
  readonly z: Vec3;
  readonly scale?: number;
}

const normalized = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const crossVec = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Rotação cujas colunas são os eixos x, y, z dados (y manda; z é ortogonalizado). */
function basis(yAxis: Vec3, zHint: Vec3): Affine {
  const y = normalized(yAxis);
  const zRaw = normalized(zHint);
  const d = dot(zRaw, y);
  const z = normalized([zRaw[0] - d * y[0], zRaw[1] - d * y[1], zRaw[2] - d * y[2]]);
  const x = crossVec(y, z);
  return { r0: [x[0], y[0], z[0]], r1: [x[1], y[1], z[1]], r2: [x[2], y[2], z[2]], t: [0, 0, 0] };
}

/** Converte um quadro do espaço do modelo para o espaço local do osso, como matriz 4×4. */
export function frameInBone(bone: FramedBone, frame: ModelFrame): number[] {
  const model = composeAll(translate(...frame.position), basis(frame.y, frame.z), scale(frame.scale ?? 1));
  return toMatrix4(compose(modelToBone(bone), model));
}
