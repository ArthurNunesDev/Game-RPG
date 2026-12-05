// Acessórios modelados em código: barbas, rosto, orelhas e chifres, chapéus, ombreiras, costas e
// cintura.
//
// Cada forma é descrita no espaço do modelo (pose de repouso: y para cima, rosto em +z, lado
// esquerdo do personagem em +x) e pintada com células da paleta KayKit da textura indicada no
// catálogo. As superfícies de referência (rosto, cabelo, tronco) foram medidas nos modelos
// Adventurers (ver surfaceTables.ts); esqueletos são um pouco menores e recebem as mesmas peças.

import { bezier, clamp, lerp, lerp3, smoothstep, spline, Modeler, type Cell, type MeshData, type Paint } from "./modeler";
import { applyAffine, composeAll, rotateX, rotateY, rotateZ, scale, translate, type Affine, type FramedBone, type Vec3 } from "./rigSpace";
import { FACE_RADIUS, HAIR_RADIUS, TABLE_AZIMUTH_STEP, TORSO_RADIUS } from "./surfaceTables";

// --- Paleta ---------------------------------------------------------------------------------------
// Células (coluna, linha) das texturas KayKit. Pele, cabelo e olhos (linha 0, colunas 0–2) são
// recoloridos pelo shader com as cores escolhidas no criador; as demais recebem a tinta da região.

const KNIGHT = {
  skin: [0, 0],
  hair: [1, 0],
  steel: [3, 0],
  darkSteel: [4, 0],
  leather: [5, 0],
  darkLeather: [6, 0],
  red: [0, 1],
  silver: [1, 1],
  gold: [4, 1],
  wood: [5, 1],
  umber: [6, 1],
  white: [0, 2],
  ash: [1, 2],
} as const satisfies Record<string, Cell>;

const ROGUE = {
  leather: [5, 0],
  darkLeather: [6, 0],
  forest: [0, 1],
  green: [1, 1],
  cream: [0, 2],
  lime: [0, 3],
  orange: [1, 3],
  violet: [2, 3],
  cyan: [3, 3],
  scarlet: [4, 3],
  tan: [5, 3],
} as const satisfies Record<string, Cell>;

const MAGE = {
  darkSteel: [4, 0],
  indigo: [0, 1],
  night: [7, 1],
  magenta: [2, 1],
} as const satisfies Record<string, Cell>;

const BONES = {
  bone: [0, 2],
  ivory: [1, 1],
  sand: [2, 1],
  rust: [1, 0],
} as const satisfies Record<string, Cell>;

// --- Superfícies de referência --------------------------------------------------------------------

function sampleRadius(table: readonly (readonly number[])[], y0: number, step: number, y: number, azimuth: number): number {
  const rows = table.length;
  const fy = clamp((y - y0) / step, 0, rows - 1);
  const j = Math.min(Math.floor(fy), rows - 2);
  const ty = fy - j;
  const columns = 360 / TABLE_AZIMUTH_STEP;
  const fa = ((((azimuth + 180) % 360) + 360) % 360) / TABLE_AZIMUTH_STEP;
  const i = Math.floor(fa) % columns;
  const ta = fa - Math.floor(fa);
  const i2 = (i + 1) % columns;
  const at = (r: number, c: number) => table[r]?.[c] ?? 0;
  return lerp(lerp(at(j, i), at(j, i2), ta), lerp(at(j + 1, i), at(j + 1, i2), ta), ty);
}

function radialPoint(azimuth: number, y: number, radius: number, zc: number): Vec3 {
  const a = azimuth * (Math.PI / 180);
  return [radius * Math.sin(a), y, zc + radius * Math.cos(a)];
}

/** Rosto de referência (Knight): azimute em graus (0 = frente, 90 = lado esquerdo), altura e afastamento. */
const facePoint = (azimuth: number, y: number, offset = 0): Vec3 =>
  radialPoint(azimuth, y, sampleRadius(FACE_RADIUS, 1.2, 0.05, y, azimuth) + offset, -0.005);

/** Contorno externo de qualquer cabeça humana, cabelo incluso. */
const hairPoint = (azimuth: number, y: number, offset = 0): Vec3 =>
  radialPoint(azimuth, y, sampleRadius(HAIR_RADIUS, 1.2, 0.05, y, azimuth) + offset, -0.005);

/** Tronco humano (entre y = 0.45 e 1.25). */
const torsoPoint = (azimuth: number, y: number, offset = 0): Vec3 =>
  radialPoint(azimuth, y, sampleRadius(TORSO_RADIUS, 0.45, 0.05, y, azimuth) + offset, 0);

// Braço esquerdo na pose em T: eixo do braço em +x a partir do ombro, centro em y ≈ 1.12.
const ARM = { x0: 0.21, y: 1.12, z: -0.01 } as const;

const HEAD_CENTER: Vec3 = [0, 1.7, 0];
const at = (xf: Affine, p: Vec3) => applyAffine(xf, p);

// --- Peças reaproveitáveis ------------------------------------------------------------------------

function ellipse(rx: number, ry: number, points = 12): [number, number][] {
  return Array.from({ length: points }, (_, k) => {
    const a = (k / points) * Math.PI * 2;
    return [Math.cos(a) * rx, Math.sin(a) * ry];
  });
}

/** Faixa em volta da cabeça ou do tronco, seguindo uma superfície de referência. */
function band(
  m: Modeler,
  surface: (azimuth: number, y: number, offset: number) => Vec3,
  options: { y: (azimuth: number) => number; width: number; offset: number; thickness: number; nu?: number },
  paint: Paint,
): void {
  m.slab(
    (u, v) => {
      const azimuth = -180 + 360 * u;
      return surface(azimuth, options.y(azimuth) + (v - 0.5) * options.width, options.offset);
    },
    { nu: options.nu ?? 36, nv: 1, closeU: true, thickness: options.thickness, inside: (u) => [0, options.y(-180 + 360 * u), 0] },
    paint,
  );
}

function mustache(m: Modeler, size = 1): void {
  m.tube(
    spline([
      [0.0, 1.455, 0.495],
      [0.1, 1.45, 0.485],
      [0.2, 1.42, 0.445],
      [0.27 * size, 1.36 - 0.04 * (size - 1), 0.39],
    ]),
    (t) => (0.044 * (1 - t) ** 0.8 + 0.01) * size,
    { segments: 9, sides: 8, aspect: 0.75 },
    { cell: KNIGHT.hair, shade: [0.15, 0.75] },
  );
}

const jawTop = (a: number) => lerp(1.37, 1.6, smoothstep((Math.abs(a) - 15) / 70));
const jawBottom = (a: number) => lerp(1.2, 1.31, smoothstep(Math.abs(a) / 90));

/** Casca rente ao rosto, do queixo até as costeletas. */
function beardShell(m: Modeler, offset: number, thickness: number): void {
  m.slab(
    (u, v) => {
      const azimuth = lerp(-100, 100, u);
      return facePoint(azimuth, lerp(jawBottom(azimuth), jawTop(azimuth), v), offset);
    },
    { nu: 18, nv: 6, thickness, inside: (_u, v) => [0, lerp(1.25, 1.5, v), 0] },
    { cell: KNIGHT.hair, shade: [0.2, 0.8] },
  );
}

function fullBeard(m: Modeler): void {
  beardShell(m, 0.03, 0.06);
  m.blob([0.25, 0.15, 0.15], { xf: composeAll(translate(0, 1.26, 0.32), rotateX(-14)), e1: 0.8, e2: 0.9 }, { cell: KNIGHT.hair, shade: [0.25, 0.85] });
  mustache(m, 1.1);
  m.mirrorDuplicate();
}

/** Ombreira em cúpula sobre o braço esquerdo (o catálogo espelha para o direito). */
function shoulderDome(m: Modeler, options: { from: number; to: number; radius: number; bulge: number; span: number; thickness: number }, paint: Paint): void {
  m.slab(
    (u, v) => {
      const a = lerp(-options.span, options.span, u) * (Math.PI / 180);
      const x = lerp(ARM.x0 + options.from, ARM.x0 + options.to, v);
      const r = options.radius + options.bulge * Math.sin(Math.PI * clamp(v * 1.15, 0, 1));
      return [x, ARM.y + r * Math.cos(a), ARM.z + r * Math.sin(a)];
    },
    {
      nu: 12,
      nv: 6,
      thickness: options.thickness,
      inside: (_u, v) => [lerp(ARM.x0 + options.from, ARM.x0 + options.to, v), ARM.y, ARM.z],
    },
    paint,
  );
}

/** Ponto na cúpula da ombreira (ângulo em graus a partir do topo, posição ao longo do braço). */
function shoulderPoint(angle: number, along: number, radius: number): Vec3 {
  const a = angle * (Math.PI / 180);
  return [ARM.x0 + along, ARM.y + radius * Math.cos(a), ARM.z + radius * Math.sin(a)];
}

function crownBand(m: Modeler, cell: Cell, spikes: number, height: number, gem: Cell): void {
  band(m, hairPoint, { y: () => 2.0, width: 0.13, offset: 0.06, thickness: 0.03 }, { cell });
  for (let k = 0; k < spikes; k++) {
    const azimuth = (360 / spikes) * k;
    const foot = hairPoint(azimuth, 2.05, 0.06);
    const tip = lerp3(hairPoint(azimuth, 2.05, 0.1), [0, 2.05, 0], 0.08);
    const top: Vec3 = [tip[0], tip[1] + height, tip[2]];
    m.tube(bezier(foot, lerp3(foot, top, 0.4), lerp3(foot, top, 0.7), top), (t) => 0.05 * (1 - t) + 0.008, { segments: 4, sides: 6 }, { cell });
    m.blob([0.03, 0.03, 0.03], { xf: translate(...top), nu: 8, nv: 6 }, { cell, shade: [0.1, 0.4] });
  }
  for (const azimuth of [0, 90, -90, 180]) {
    m.blob([0.04, 0.045, 0.035], { xf: composeAll(translate(...hairPoint(azimuth, 2.0, 0.085)), rotateY(azimuth)), nu: 8, nv: 6 }, { cell: gem, shade: [0.1, 0.5] });
  }
}

/**
 * Copa de chapéu que acompanha o contorno de qualquer cabelo (tabela HAIR_RADIUS) e fecha em
 * domo acima dele. `warp` deforma a copa (ponta caída, amassado) a partir da altura relativa.
 */
function hatShell(m: Modeler, options: { bottom: number; top: number; offset: number; thickness?: number; warp?: (p: Vec3, h: number) => Vec3 }, paint: Paint): void {
  const shoulder = 2.18;
  m.slab(
    (u, v) => {
      const azimuth = -180 + 360 * u;
      const y = lerp(options.bottom, options.top, v);
      const base = sampleRadius(HAIR_RADIUS, 1.2, 0.05, Math.min(y, shoulder), azimuth) + options.offset;
      const dome = y > shoulder ? Math.sqrt(Math.max(0, 1 - ((y - shoulder) / (options.top - shoulder)) ** 2)) : 1;
      const p = radialPoint(azimuth, y, base * dome, -0.005);
      return options.warp ? options.warp(p, v) : p;
    },
    { nu: 32, nv: 9, closeU: true, thickness: options.thickness ?? 0.035, inside: () => HEAD_CENTER },
    paint,
  );
}

/** Aba de chapéu como chapa (ângulo × raio), com deformação livre. */
function brim(m: Modeler, inner: number, outer: (angle: number) => number, lift: (angle: number, s: number) => number, xf: Affine, thickness: number, paint: Paint): void {
  m.slab(
    (u, v) => {
      const angle = -180 + 360 * u;
      const r = lerp(inner, outer(angle), v);
      const a = angle * (Math.PI / 180);
      return at(xf, [r * Math.sin(a), lift(angle, v), r * Math.cos(a)]);
    },
    { nu: 40, nv: 4, closeU: true, thickness, inside: () => at(xf, [0, -0.3, 0]) },
    paint,
  );
}

/** Pena achatada (chapéu de caçador, asas, elmo alado). */
function feather(m: Modeler, base: Vec3, tip: Vec3, width: number, normalHint: Vec3, cell: Cell): void {
  const mid = lerp3(base, tip, 0.5);
  m.tube(
    bezier(base, lerp3(base, mid, 0.6), lerp3(mid, tip, 0.4), tip),
    (t) => width * Math.sin(Math.PI * clamp(0.12 + t * 0.88, 0, 1)) ** 0.7 + 0.004,
    { segments: 8, sides: 8, aspect: 0.18, up: normalHint },
    { cell, gradient: "v", shade: [0.08, 0.55] },
  );
}

function flask(m: Modeler, xf: Affine, glass: Cell): void {
  m.lathe(
    [
      [0.0, -0.075],
      [0.045, -0.07],
      [0.062, -0.035],
      [0.058, 0.005],
      [0.03, 0.035],
      [0.022, 0.05],
      [0.022, 0.07],
    ],
    { segments: 10, xf },
    { cell: glass, shade: [0.1, 0.6] },
  );
  m.lathe(
    [
      [0.0, 0.06],
      [0.026, 0.062],
      [0.026, 0.095],
      [0.0, 0.1],
    ],
    { segments: 8, xf },
    { cell: ROGUE.tan, gradient: "flat" },
  );
}

const belt = (m: Modeler, cell: Cell, y = 0.55, width = 0.09) =>
  band(m, torsoPoint, { y: () => y, width, offset: 0.035, thickness: 0.03, nu: 32 }, { cell });

// --- Formas ---------------------------------------------------------------------------------------

type Builder = (m: Modeler) => void;

const SHAPES = {
  // Barbas (textura da cabeça escolhida; célula do cabelo) --------------------------------------------
  beard_mustache: (m) => {
    mustache(m);
    m.mirrorDuplicate();
  },
  beard_goatee: (m) => {
    mustache(m, 0.85);
    m.mirrorDuplicate();
    m.tube(
      spline([
        [0, 1.37, 0.43],
        [0, 1.27, 0.45],
        [0, 1.15, 0.43],
      ]),
      (t) => 0.07 * (1 - t) ** 0.6 + 0.014,
      { segments: 8, sides: 8, aspect: 0.6, up: [0, 0, 1] },
      { cell: KNIGHT.hair, shade: [0.2, 0.8] },
    );
  },
  beard_short: (m) => {
    beardShell(m, 0.014, 0.03);
    mustache(m, 0.85);
    m.mirrorDuplicate();
  },
  beard_full: fullBeard,
  beard_long: (m) => {
    fullBeard(m);
    m.tube(
      spline([
        [0, 1.24, 0.38],
        [0, 1.1, 0.47],
        [0, 0.95, 0.48],
        [0, 0.8, 0.45],
      ]),
      (t) => 0.21 * (1 - t) ** 0.75 + 0.025,
      { segments: 12, sides: 12, aspect: 0.42, up: [0, 0, 1] },
      { cell: KNIGHT.hair, shade: [0.2, 0.85] },
    );
  },
  beard_braided: (m) => {
    fullBeard(m);
    for (let k = 0; k < 6; k++) {
      const y = 1.15 - k * 0.055;
      const side = k % 2 === 0 ? -1 : 1;
      m.blob([0.058 - k * 0.004, 0.042, 0.046], { xf: composeAll(translate(side * 0.012, y, 0.45), rotateZ(side * 28)), nu: 10, nv: 7 }, { cell: KNIGHT.hair, shade: [0.2, 0.7] });
    }
    m.lathe(
      [
        [0.035, 0.0],
        [0.042, 0.015],
        [0.042, 0.045],
        [0.035, 0.06],
      ],
      { segments: 10, xf: translate(0, 0.77, 0.45) },
      { cell: KNIGHT.leather },
    );
    m.tube((t) => [0, lerp(0.79, 0.66, t), 0.45], (t) => 0.035 * (1 - t) + 0.006, { segments: 3, sides: 8 }, { cell: KNIGHT.hair, shade: [0.3, 0.8] });
  },

  // Rosto -----------------------------------------------------------------------------------------
  face_eyepatch: (m) => {
    const center = facePoint(-25, 1.61, 0.012);
    m.plate(ellipse(0.09, 0.082, 12), 0.03, composeAll(translate(...center), rotateY(-25), rotateX(-4)), { cell: KNIGHT.darkSteel, shade: [0.5, 0.7] });
    band(
      m,
      facePoint,
      { y: (a) => 1.76 + 0.1 * Math.sin(((a + 10) * Math.PI) / 180) - 0.08 * Math.exp(-(((a + 25) / 25) ** 2)), width: 0.035, offset: 0.012, thickness: 0.014 },
      { cell: KNIGHT.darkSteel, gradient: "flat", shade: [0.6, 0.6] },
    );
  },
  face_mask: (m) => {
    m.slab(
      (u, v) => {
        const azimuth = lerp(-88, 88, u);
        const sideways = smoothstep(Math.abs(azimuth) / 88);
        const y = lerp(lerp(1.24, 1.34, sideways), lerp(1.555, 1.52, sideways), v);
        const nose = 0.45 + 0.09 * Math.exp(-((azimuth / 20) ** 2));
        const drape = y < 1.52 ? nose * lerp(0.9, 1, clamp((y - 1.3) / 0.22, 0, 1)) : 0;
        const p = facePoint(azimuth, y, 0.022);
        const r = Math.max(Math.hypot(p[0], p[2] + 0.005), drape + 0.022);
        return [r * Math.sin((azimuth * Math.PI) / 180), y, -0.005 + r * Math.cos((azimuth * Math.PI) / 180)];
      },
      { nu: 18, nv: 8, thickness: 0.025, inside: (_u, v) => [0, lerp(1.3, 1.5, v), 0] },
      { cell: KNIGHT.red, shade: [0.15, 0.6] },
    );
    band(m, facePoint, { y: () => 1.5, width: 0.07, offset: 0.016, thickness: 0.02 }, { cell: KNIGHT.red, shade: [0.3, 0.5] });
    const knot = facePoint(180, 1.5, 0.05);
    m.blob([0.06, 0.05, 0.045], { xf: translate(...knot), nu: 10, nv: 7 }, { cell: KNIGHT.red, shade: [0.3, 0.6] });
    for (const side of [-1, 1]) {
      m.plate(
        [
          [-0.03, 0],
          [0.03, 0],
          [0.028, -0.2],
          [-0.026, -0.18],
        ],
        0.016,
        composeAll(translate(knot[0], knot[1] - 0.01, knot[2] - 0.02), rotateY(180), rotateZ(side * 14), rotateX(-10)),
        { cell: KNIGHT.red, shade: [0.4, 0.8] },
      );
    }
  },
  face_goggles: (m) => {
    for (const side of [-1, 1]) {
      const azimuth = side * 25;
      const xf = composeAll(translate(...facePoint(azimuth, 1.61, -0.01)), rotateY(azimuth), rotateX(90));
      m.lathe(
        [
          [0.098, -0.01],
          [0.11, 0.01],
          [0.11, 0.06],
          [0.092, 0.075],
          [0.078, 0.07],
        ],
        { segments: 14, xf },
        { cell: KNIGHT.gold, shade: [0.2, 0.7] },
      );
      m.lathe(
        [
          [0.0, 0.058],
          [0.082, 0.058],
        ],
        { segments: 14, xf },
        { cell: KNIGHT.silver, shade: [0.05, 0.25] },
      );
    }
    m.tube(
      spline([
        [-0.1, 1.64, 0.5],
        [0, 1.66, 0.53],
        [0.1, 1.64, 0.5],
      ]),
      () => 0.016,
      { segments: 6, sides: 6 },
      { cell: KNIGHT.gold, gradient: "flat" },
    );
    band(m, facePoint, { y: () => 1.63, width: 0.06, offset: 0.012, thickness: 0.018 }, { cell: KNIGHT.darkLeather });
  },
  face_monocle: (m) => {
    const xf = composeAll(translate(...facePoint(25, 1.61, 0.035)), rotateY(25), rotateX(90));
    m.tube(
      (t) => at(xf, [Math.sin(t * Math.PI * 2) * 0.08, 0, Math.cos(t * Math.PI * 2) * 0.08]),
      () => 0.013,
      { segments: 24, sides: 6 },
      { cell: KNIGHT.gold, gradient: "flat" },
    );
    m.lathe(
      [
        [0.0, -0.004],
        [0.075, -0.004],
      ],
      { segments: 16, xf },
      { cell: KNIGHT.silver, shade: [0.05, 0.2] },
    );
    m.tube(
      spline([at(xf, [0.03, 0, -0.075]), [0.27, 1.45, 0.42], [0.36, 1.36, 0.34], [0.41, 1.33, 0.22]]),
      () => 0.007,
      { segments: 14, sides: 4 },
      { cell: KNIGHT.gold, gradient: "flat" },
    );
  },
  face_earrings: (m) => {
    const xf = composeAll(translate(0.505, 1.365, 0.02), rotateZ(90));
    m.tube(
      (t) => at(xf, [Math.sin(t * Math.PI * 2) * 0.045, 0, Math.cos(t * Math.PI * 2) * 0.045]),
      () => 0.012,
      { segments: 18, sides: 6 },
      { cell: KNIGHT.gold, gradient: "flat" },
    );
    m.mirrorDuplicate();
  },

  // Orelhas e chifres --------------------------------------------------------------------------------
  ears_elf: (m) => {
    m.tube(
      spline([
        [0.4, 1.5, 0.02],
        [0.5, 1.6, -0.03],
        [0.6, 1.76, -0.12],
        [0.66, 1.88, -0.2],
      ]),
      (t) => 0.115 * (1 - t) ** 1.1 + 0.006,
      { segments: 10, sides: 10, aspect: 0.32, up: [1, -0.25, 0.45] },
      { cell: KNIGHT.skin, gradient: "flat" },
    );
    m.mirrorDuplicate();
  },
  ears_beast: (m) => {
    const base = hairPoint(48, 2.06, -0.06);
    const xf = composeAll(translate(...base), rotateY(30), rotateZ(-14), rotateX(-8), scale(1.35));
    m.plate(
      [
        [-0.12, 0],
        [0.12, 0],
        [0.07, 0.17],
        [0.0, 0.33],
        [-0.06, 0.18],
      ],
      0.07,
      xf,
      { cell: KNIGHT.hair, shade: [0.15, 0.7] },
    );
    m.plate(
      [
        [-0.07, 0.03],
        [0.07, 0.03],
        [0.04, 0.14],
        [0.0, 0.25],
        [-0.035, 0.15],
      ],
      0.03,
      composeAll(xf, translate(0, 0, 0.032)),
      { cell: KNIGHT.skin, gradient: "flat" },
    );
    m.mirrorDuplicate();
  },
  horns_small: (m) => {
    const base = facePoint(24, 1.98, -0.04);
    m.tube(
      spline([base, [base[0] + 0.02, base[1] + 0.1, base[2] + 0.05], [base[0] + 0.035, base[1] + 0.19, base[2] + 0.03]]),
      (t) => 0.062 * (1 - t) ** 0.9 + 0.006,
      { segments: 8, sides: 9 },
      { cell: KNIGHT.red, gradient: "v", shade: [0.2, 0.95] },
    );
    m.mirrorDuplicate();
  },
  horns_demon: (m) => {
    const b = facePoint(38, 2.0, -0.06);
    m.tube(
      spline([b, [b[0] + 0.05, b[1] + 0.14, b[2] + 0.02], [b[0] + 0.12, b[1] + 0.31, b[2] - 0.08], [b[0] + 0.12, b[1] + 0.43, b[2] - 0.26]]),
      (t) => 0.085 * (1 - t) ** 0.9 + 0.006,
      { segments: 14, sides: 10 },
      { cell: KNIGHT.darkSteel, gradient: "v", shade: [0.05, 0.95] },
    );
    m.mirrorDuplicate();
  },
  horns_ram: (m) => {
    // Espiral no plano y-z, ao lado da cabeça, abrindo para fora.
    const center: Vec3 = [0.5, 1.72, -0.06];
    const path = (t: number): Vec3 => {
      const angle = lerp(115, 470, t) * (Math.PI / 180);
      const r = lerp(0.25, 0.07, t);
      return [center[0] + lerp(-0.1, 0.1, t), center[1] + r * Math.sin(angle), center[2] + r * Math.cos(angle)];
    };
    m.tube(path, (t) => 0.095 * (1 - t) ** 0.7 + 0.02, { segments: 26, sides: 10, up: [1, 0, 0] }, { cell: BONES.bone, gradient: "v", shade: [0.15, 0.85] });
    m.mirrorDuplicate();
  },
  horns_bull: (m) => {
    const b = facePoint(80, 1.96, -0.05);
    m.tube(
      spline([b, [b[0] + 0.2, b[1] + 0.03, b[2] + 0.04], [b[0] + 0.36, b[1] + 0.14, b[2] + 0.08], [b[0] + 0.4, b[1] + 0.34, b[2] + 0.06]]),
      (t) => 0.085 * (1 - t) ** 0.8 + 0.012,
      { segments: 14, sides: 10 },
      { cell: BONES.ivory, gradient: "v", shade: [0.1, 0.8] },
    );
    m.mirrorDuplicate();
  },
  antlers: (m) => {
    const beam = spline([
      [0.2, 2.06, -0.03],
      [0.3, 2.28, -0.08],
      [0.42, 2.5, -0.15],
      [0.5, 2.7, -0.2],
    ]);
    const paint: Paint = { cell: KNIGHT.wood, gradient: "v", shade: [0.15, 0.75] };
    m.tube(beam, (t) => 0.048 * (1 - t) + 0.016, { segments: 12, sides: 8 }, paint);
    for (const [t, end] of [
      [0.35, [0.34, 2.55, 0.14]],
      [0.62, [0.66, 2.62, -0.04]],
      [0.82, [0.5, 2.86, -0.36]],
    ] as const) {
      const from = beam(t);
      m.tube(bezier(from, lerp3(from, end, 0.35), lerp3(from, end, 0.7), end), (s) => 0.03 * (1 - s) + 0.012, { segments: 5, sides: 7 }, paint);
    }
    m.mirrorDuplicate();
  },
  halo: (m) => {
    const tilt = rotateX(-12);
    m.tube(
      (t) => {
        const a = t * Math.PI * 2;
        return at(composeAll(translate(0, 2.52, -0.04), tilt), [Math.sin(a) * 0.32, 0, Math.cos(a) * 0.3]);
      },
      () => 0.032,
      { segments: 40, sides: 8 },
      { cell: KNIGHT.gold, gradient: "flat" },
    );
  },

  // Chapéus e coroas ------------------------------------------------------------------------------
  hat_crown: (m) => crownBand(m, KNIGHT.gold, 8, 0.17, KNIGHT.red),
  hat_crown_dark: (m) => crownBand(m, KNIGHT.darkSteel, 6, 0.27, KNIGHT.red),
  hat_circlet: (m) => {
    band(m, hairPoint, { y: (a) => 1.93 + 0.03 * Math.cos((a * Math.PI) / 180), width: 0.04, offset: 0.035, thickness: 0.025 }, { cell: KNIGHT.gold, shade: [0.2, 0.5] });
    const front = hairPoint(0, 1.97, 0.06);
    m.blob([0.05, 0.06, 0.03], { xf: translate(...front), nu: 10, nv: 8 }, { cell: KNIGHT.gold });
    m.blob([0.032, 0.04, 0.025], { xf: translate(front[0], front[1], front[2] + 0.02), nu: 8, nv: 6 }, { cell: KNIGHT.red, shade: [0.1, 0.4] });
  },
  hat_laurel: (m) => {
    for (let k = 0; k < 9; k++) {
      const azimuth = 22 + k * 18;
      const base = hairPoint(azimuth, 1.95, 0.05);
      for (const [lift, roll] of [
        [0.035, 28],
        [-0.02, -22],
      ] as const) {
        m.plate(ellipse(0.1, 0.038, 8), 0.02, composeAll(translate(base[0], base[1] + lift, base[2]), rotateY(azimuth), rotateZ(roll), translate(-0.06, 0, 0)), {
          cell: KNIGHT.gold,
          shade: [0.15, 0.6],
        });
      }
    }
    band(m, hairPoint, { y: () => 1.96, width: 0.03, offset: 0.035, thickness: 0.02 }, { cell: KNIGHT.gold, shade: [0.4, 0.7] });
    m.mirrorDuplicate();
  },
  hat_tricorn: (m) => {
    const xf = translate(0, 1.98, -0.02);
    hatShell(m, { bottom: 1.95, top: 2.46, offset: 0.045 }, { cell: KNIGHT.darkSteel, shade: [0.3, 0.9] });
    const corner = (angle: number) => Math.cos(3 * angle * (Math.PI / 180));
    brim(
      m,
      0.44,
      (angle) => 0.8 + 0.1 * corner(angle),
      (angle, s) => 0.02 + 0.3 * (0.5 - 0.5 * corner(angle)) * s ** 1.6,
      xf,
      0.035,
      { cell: KNIGHT.darkSteel, shade: [0.35, 0.85] },
    );
    m.tube(
      (t) => {
        const angle = -180 + 360 * t;
        const a = angle * (Math.PI / 180);
        const r = 0.8 + 0.1 * corner(angle);
        return at(xf, [r * Math.sin(a), 0.02 + 0.3 * (0.5 - 0.5 * corner(angle)), r * Math.cos(a)]);
      },
      () => 0.02,
      { segments: 60, sides: 6 },
      { cell: KNIGHT.gold, gradient: "flat" },
    );
  },
  hat_hunter: (m) => {
    const xf = composeAll(translate(0, 1.96, 0), rotateX(-8));
    hatShell(
      m,
      {
        bottom: 1.93,
        top: 2.6,
        offset: 0.045,
        warp: (p, h) => [p[0] * lerp(1, 0.55, smoothstep((h - 0.45) / 0.55)), p[1] - 0.06 * h * h, p[2] - 0.45 * smoothstep((h - 0.3) / 0.7) ** 1.5],
      },
      { cell: ROGUE.green, shade: [0.2, 0.85] },
    );
    brim(
      m,
      0.47,
      (angle) => 0.62 + 0.14 * Math.max(0, Math.cos(angle * (Math.PI / 180))) ** 2,
      (angle, s) => 0.2 * smoothstep((Math.abs(angle) - 80) / 100) * s - 0.04 * Math.max(0, Math.cos(angle * (Math.PI / 180))) * s,
      xf,
      0.035,
      { cell: ROGUE.green, shade: [0.3, 0.9] },
    );
    band(m, (a, y, o) => at(xf, radialPoint(a, y - 1.96, 0.5 + o, 0)), { y: () => 2.0, width: 0.07, offset: 0.012, thickness: 0.02 }, { cell: ROGUE.leather });
    feather(m, at(xf, [0.46, 0.08, -0.12]), at(xf, [0.62, 0.52, -0.5]), 0.07, [1, 0, 0.2], ROGUE.scarlet);
  },
  hat_wide: (m) => {
    const xf = translate(0, 1.98, -0.02);
    hatShell(m, { bottom: 1.95, top: 2.44, offset: 0.045, warp: (p, h) => [p[0], p[1] - 0.05 * Math.exp(-(((h - 1) / 0.12) ** 2)) * (1 - Math.abs(p[0]) * 2), p[2]] }, { cell: KNIGHT.leather, shade: [0.2, 0.85] });
    brim(m, 0.45, () => 0.88, (_angle, s) => 0.03 - 0.1 * s * s, xf, 0.035, { cell: KNIGHT.leather, shade: [0.3, 0.9] });
    band(m, (a, y, o) => at(xf, radialPoint(a, y - 1.96, 0.48 + o, 0)), { y: () => 2.03, width: 0.07, offset: 0.012, thickness: 0.02 }, { cell: KNIGHT.darkSteel });
  },
  hat_bandana: (m) => {
    m.slab(
      (u, v) => {
        const azimuth = -180 + 360 * u;
        const edge = lerp(1.72, 1.92, (1 + Math.cos((azimuth * Math.PI) / 180)) / 2);
        const y = lerp(edge, 2.36, smoothstep(v) * 0.9 + v * 0.1);
        const r = sampleRadius(HAIR_RADIUS, 1.2, 0.05, Math.min(y, 2.2), azimuth) * (y > 2.2 ? Math.sqrt(Math.max(0, 1 - ((y - 2.2) / 0.17) ** 2)) : 1);
        return radialPoint(azimuth, y, r + 0.04, -0.005);
      },
      { nu: 32, nv: 7, closeU: true, thickness: 0.03, inside: () => HEAD_CENTER },
      { cell: KNIGHT.red, shade: [0.15, 0.75] },
    );
    const knot = hairPoint(150, 1.82, 0.05);
    m.blob([0.07, 0.06, 0.06], { xf: translate(...knot), nu: 10, nv: 7 }, { cell: KNIGHT.red, shade: [0.4, 0.7] });
    for (const [roll, length] of [
      [18, 0.26],
      [-6, 0.2],
    ] as const) {
      m.plate(
        [
          [-0.035, 0],
          [0.035, 0],
          [0.03, -length],
          [-0.03, -length + 0.025],
        ],
        0.016,
        composeAll(translate(knot[0], knot[1] - 0.02, knot[2]), rotateY(150), rotateZ(roll), rotateX(-15)),
        { cell: KNIGHT.red, shade: [0.4, 0.85] },
      );
    }
  },
  hat_turban: (m) => {
    for (const [y, offset, radius] of [
      [1.9, 0.06, 0.075],
      [2.02, 0.055, 0.08],
      [2.14, 0.0, 0.075],
    ] as const) {
      m.tube(
        (t) => {
          const azimuth = -180 + 360 * t;
          return hairPoint(azimuth, Math.min(y, 2.1) + 0.02 * Math.sin(((azimuth + y * 300) * Math.PI) / 90), offset + radius * 0.6);
        },
        () => radius,
        { segments: 36, sides: 8 },
        { cell: KNIGHT.white, shade: [0.15, 0.7] },
      );
    }
    hatShell(m, { bottom: 1.88, top: 2.4, offset: 0.05 }, { cell: KNIGHT.white, shade: [0.1, 0.5] });
    const front = hairPoint(0, 2.02, 0.15);
    m.blob([0.055, 0.065, 0.03], { xf: translate(...front), nu: 10, nv: 8 }, { cell: KNIGHT.gold });
    m.blob([0.035, 0.045, 0.025], { xf: translate(front[0], front[1], front[2] + 0.018), nu: 8, nv: 6 }, { cell: KNIGHT.red, shade: [0.1, 0.4] });
  },
  hat_winged: (m) => {
    hatShell(m, { bottom: 1.9, top: 2.44, offset: 0.05 }, { cell: KNIGHT.steel, shade: [0.1, 0.8] });
    band(m, hairPoint, { y: () => 1.93, width: 0.06, offset: 0.07, thickness: 0.03 }, { cell: KNIGHT.gold });
    for (let k = 0; k < 4; k++) {
      const base = hairPoint(88, 2.0 + k * 0.05, 0.06);
      feather(m, base, [base[0] + 0.22 - k * 0.03, base[1] + 0.46 - k * 0.08, base[2] - 0.34 + k * 0.07], 0.075, [1, 0, 0], KNIGHT.white);
    }
    m.mirrorDuplicate();
  },

  // Ombreiras (braço esquerdo; o catálogo espelha para o direito) -----------------------------------
  pad_leather: (m) => {
    shoulderDome(m, { from: -0.03, to: 0.27, radius: 0.17, bulge: 0.05, span: 115, thickness: 0.035 }, { cell: KNIGHT.leather });
    shoulderDome(m, { from: 0.17, to: 0.3, radius: 0.19, bulge: 0.02, span: 105, thickness: 0.03 }, { cell: KNIGHT.darkLeather });
  },
  pad_plate: (m) => {
    for (let k = 0; k < 3; k++) {
      shoulderDome(
        m,
        { from: -0.02 + k * 0.08, to: 0.13 + k * 0.08, radius: 0.24 - k * 0.025, bulge: 0.02, span: 120, thickness: 0.03 },
        { cell: k === 0 ? KNIGHT.silver : KNIGHT.steel, shade: [0.1, 0.8] },
      );
    }
  },
  pad_spiked: (m) => {
    shoulderDome(m, { from: -0.03, to: 0.27, radius: 0.18, bulge: 0.05, span: 115, thickness: 0.035 }, { cell: KNIGHT.darkSteel });
    for (const [angle, along] of [
      [-25, 0.05],
      [0, 0.14],
      [25, 0.23],
    ] as const) {
      const base = shoulderPoint(angle, along, 0.2);
      const tip = shoulderPoint(angle, along + 0.04, 0.42);
      m.tube((t) => lerp3(base, tip, t), (t) => 0.055 * (1 - t) + 0.004, { segments: 2, sides: 8 }, { cell: KNIGHT.silver, gradient: "v", shade: [0.1, 0.6] });
    }
  },
  pad_bone: (m) => {
    shoulderDome(m, { from: -0.03, to: 0.2, radius: 0.18, bulge: 0.04, span: 115, thickness: 0.04 }, { cell: BONES.bone });
    shoulderDome(m, { from: 0.12, to: 0.29, radius: 0.2, bulge: 0.02, span: 100, thickness: 0.035 }, { cell: BONES.ivory });
    for (const angle of [-35, 35]) {
      const base = shoulderPoint(angle, 0.15, 0.2);
      const mid = shoulderPoint(angle * 1.4, 0.24, 0.36);
      const tip = shoulderPoint(angle * 1.7, 0.4, 0.44);
      m.tube(bezier(base, mid, mid, tip), (t) => 0.05 * (1 - t) + 0.006, { segments: 6, sides: 8 }, { cell: BONES.bone, gradient: "v", shade: [0.2, 0.8] });
    }
  },
  pad_gold: (m) => {
    shoulderDome(m, { from: -0.03, to: 0.27, radius: 0.19, bulge: 0.05, span: 118, thickness: 0.035 }, { cell: KNIGHT.gold });
    const rim = (t: number) => shoulderPoint(lerp(-118, 118, t), 0.265, 0.205);
    m.tube(rim, () => 0.022, { segments: 18, sides: 6 }, { cell: KNIGHT.gold, gradient: "flat", shade: [0.6, 0.6] });
    m.blob([0.045, 0.045, 0.045], { xf: translate(...shoulderPoint(0, 0.13, 0.245)), nu: 10, nv: 7 }, { cell: KNIGHT.red, shade: [0.1, 0.5] });
  },
  pad_gladiator: (m) => {
    for (let k = 0; k < 4; k++) {
      shoulderDome(
        m,
        { from: -0.04 + k * 0.08, to: 0.12 + k * 0.08, radius: 0.27 - k * 0.025, bulge: 0.02, span: 130, thickness: 0.03 },
        { cell: k % 2 === 0 ? KNIGHT.steel : KNIGHT.silver, shade: [0.1, 0.8] },
      );
    }
    m.tube(
      spline([shoulderPoint(-60, 0.0, 0.25), [0.15, 1.3, 0.24], [-0.15, 1.16, 0.3], [-0.36, 0.95, 0.16]]),
      () => 0.022,
      { segments: 16, sides: 6 },
      { cell: KNIGHT.darkLeather, gradient: "flat" },
    );
  },
  mantle_fur: (m) => {
    m.slab(
      (u, v) => {
        const azimuth = -180 + 360 * u;
        const a = azimuth * (Math.PI / 180);
        const lump = 0.035 * Math.sin(a * 9) + 0.02 * Math.sin(a * 5 + 1);
        const r = lerp(0.27, 0.6 + lump, v) * (Math.cos(a) > 0 ? lerp(1, 0.82, Math.cos(a) ** 2) : 1);
        const y = lerp(1.36, 1.06 + lump, v);
        return [r * Math.sin(a), y, r * Math.cos(a) - 0.03];
      },
      { nu: 44, nv: 5, closeU: true, thickness: (_u, v) => lerp(0.12, 0.17, v), inside: () => [0, 0.9, 0] },
      { cell: KNIGHT.ash, shade: [0.1, 0.85] },
    );
  },

  // Costas ------------------------------------------------------------------------------------------
  quiver: (m) => {
    const place = composeAll(translate(0.02, 0.92, -0.43), rotateZ(28), rotateX(-8));
    m.lathe(
      [
        [0.0, -0.3],
        [0.085, -0.29],
        [0.09, 0.0],
        [0.095, 0.27],
        [0.085, 0.29],
        [0.07, 0.25],
      ],
      { segments: 12, xf: place },
      { cell: KNIGHT.leather },
    );
    for (const y of [-0.18, 0.18]) {
      m.lathe(
        [
          [0.093, y - 0.025],
          [0.104, y],
          [0.093, y + 0.025],
        ],
        { segments: 12, xf: place },
        { cell: KNIGHT.darkLeather },
      );
    }
    for (const [dx, dz] of [
      [0.0, 0.0],
      [0.035, 0.03],
      [-0.035, 0.02],
      [0.02, -0.035],
      [-0.03, -0.03],
    ] as const) {
      const a = composeAll(place, translate(dx, 0, dz));
      const p0 = at(a, [0, 0.1, 0]);
      const p1 = at(a, [0, 0.5, 0]);
      m.tube((t) => lerp3(p0, p1, t), () => 0.012, { segments: 1, sides: 5, capEnd: true }, { cell: KNIGHT.wood, gradient: "flat" });
      for (const spin of [0, 120, 240]) {
        m.plate(
          [
            [0, 0],
            [0.035, 0.03],
            [0.035, 0.13],
            [0, 0.15],
          ],
          0.008,
          composeAll(a, translate(0, 0.33, 0), rotateY(spin)),
          { cell: KNIGHT.red, gradient: "flat", shade: [0.3, 0.3] },
        );
      }
    }
    m.tube(
      spline([
        [-0.13, 1.16, -0.36],
        [-0.27, 1.29, -0.06],
        [-0.2, 1.13, 0.29],
        [0.0, 0.88, 0.39],
        [0.24, 0.64, 0.38],
        [0.43, 0.56, 0.02],
        [0.27, 0.66, -0.38],
        [0.13, 0.7, -0.43],
      ]),
      () => 0.024,
      { segments: 40, sides: 6, aspect: 0.6 },
      { cell: KNIGHT.darkLeather, gradient: "flat", shade: [0.4, 0.4] },
    );
  },
  backpack: (m) => {
    const body = translate(0, 0.84, -0.5);
    m.blob([0.25, 0.23, 0.13], { xf: body, e1: 0.35, e2: 0.35, nu: 16, nv: 10 }, { cell: KNIGHT.leather });
    m.blob([0.26, 0.09, 0.14], { xf: composeAll(body, translate(0, 0.17, 0.005)), e1: 0.4, e2: 0.35, nu: 16, nv: 8 }, { cell: KNIGHT.darkLeather });
    m.blob([0.15, 0.1, 0.05], { xf: composeAll(body, translate(0, -0.08, -0.13)), e1: 0.45, e2: 0.4 }, { cell: KNIGHT.darkLeather });
    const roll = composeAll(body, translate(0, 0.32, 0.0), rotateZ(90));
    m.lathe(
      [
        [0.0, -0.3],
        [0.095, -0.29],
        [0.1, 0.0],
        [0.095, 0.29],
        [0.0, 0.3],
      ],
      { segments: 12, xf: roll },
      { cell: KNIGHT.red, shade: [0.2, 0.7] },
    );
    for (const side of [-1, 1]) {
      m.tube(
        spline([
          [side * 0.15, 1.02, -0.42],
          [side * 0.2, 1.29, -0.12],
          [side * 0.19, 1.2, 0.22],
          [side * 0.25, 0.95, 0.33],
          [side * 0.33, 0.8, 0.12],
        ]),
        () => 0.026,
        { segments: 22, sides: 6, aspect: 0.6 },
        { cell: KNIGHT.darkLeather, gradient: "flat" },
      );
    }
  },
  wings_bat: (m) => {
    const shoulder: Vec3 = [0.12, 1.02, -0.36];
    const elbow: Vec3 = [0.52, 1.46, -0.55];
    const wrist: Vec3 = [0.92, 1.58, -0.62];
    const tips: readonly Vec3[] = [
      [1.28, 1.2, -0.66],
      [1.08, 0.86, -0.62],
      [0.74, 0.74, -0.55],
    ];
    const bone: Paint = { cell: MAGE.darkSteel, gradient: "flat" };
    const membrane: Paint = { cell: MAGE.indigo, shade: [0.2, 0.85] };
    m.tube(spline([shoulder, lerp3(shoulder, elbow, 0.5), elbow]), (t) => 0.04 - 0.01 * t, { segments: 6, sides: 7 }, bone);
    m.tube(spline([elbow, lerp3(elbow, wrist, 0.5), wrist]), () => 0.03, { segments: 6, sides: 7 }, bone);
    for (const tip of tips) m.tube((t) => lerp3(wrist, tip, t), (t) => 0.024 * (1 - t) + 0.006, { segments: 4, sides: 6 }, bone);
    m.tube((t) => lerp3(wrist, [1.02, 1.82, -0.63], t), (t) => 0.03 * (1 - t) + 0.005, { segments: 3, sides: 6 }, bone);
    const panel = (a: Vec3, b: Vec3, scallop: number) => {
      m.slab(
        (u, v) => {
          const edge = lerp3(a, b, u);
          const pulled = lerp3(edge, wrist, scallop * Math.sin(Math.PI * u));
          return lerp3(wrist, pulled, v);
        },
        { nu: 8, nv: 4, thickness: 0.014 },
        membrane,
      );
    };
    for (let k = 0; k + 1 < tips.length; k++) {
      const a = tips[k];
      const b = tips[k + 1];
      if (a && b) panel(a, b, 0.22);
    }
    const last = tips[tips.length - 1];
    if (last) {
      m.slab(
        (u, v) => {
          const edge = lerp3(last, shoulder, u);
          const pulled = lerp3(edge, elbow, 0.25 * Math.sin(Math.PI * u));
          return lerp3(lerp3(wrist, elbow, u), pulled, v);
        },
        { nu: 8, nv: 4, thickness: 0.014 },
        membrane,
      );
    }
    m.mirrorDuplicate();
  },
  wings_feather: (m) => {
    const arm = spline([
      [0.12, 1.04, -0.38],
      [0.45, 1.42, -0.52],
      [0.8, 1.56, -0.6],
      [1.08, 1.44, -0.64],
    ]);
    m.tube(arm, (t) => 0.06 * (1 - t) + 0.03, { segments: 12, sides: 8 }, { cell: KNIGHT.white, shade: [0.1, 0.4] });
    const rows: readonly { from: number; to: number; count: number; length: number; width: number; drop: number }[] = [
      { from: 0.45, to: 1.0, count: 6, length: 0.62, width: 0.075, drop: 1 },
      { from: 0.15, to: 0.75, count: 6, length: 0.44, width: 0.07, drop: 0.85 },
      { from: 0.08, to: 0.95, count: 8, length: 0.25, width: 0.06, drop: 0.6 },
    ];
    rows.forEach((row, r) => {
      for (let k = 0; k < row.count; k++) {
        const t = lerp(row.from, row.to, k / (row.count - 1));
        const base = arm(t);
        const out = lerp(0.1, 0.55, t);
        const tip: Vec3 = [base[0] + out * row.length, base[1] - row.drop * row.length, base[2] - 0.04 - r * 0.02];
        feather(m, [base[0], base[1], base[2] - r * 0.015], tip, row.width, [0, 0, 1], KNIGHT.white);
      }
    });
    m.mirrorDuplicate();
  },

  // Cintura ----------------------------------------------------------------------------------------
  belt_plain: (m) => {
    belt(m, KNIGHT.darkLeather);
    m.box([0.11, 0.09, 0.03], translate(...torsoPoint(0, 0.55, 0.055)), { cell: KNIGHT.gold });
  },
  belt_pouches: (m) => {
    belt(m, KNIGHT.darkLeather);
    m.box([0.12, 0.1, 0.03], translate(...torsoPoint(0, 0.55, 0.055)), { cell: KNIGHT.gold });
    for (const [azimuth, size] of [
      [42, 1],
      [-50, 0.85],
    ] as const) {
      const xf = composeAll(translate(...torsoPoint(azimuth, 0.45, 0.085)), rotateY(azimuth), scale(size));
      m.blob([0.085, 0.09, 0.05], { xf, e1: 0.55, e2: 0.55 }, { cell: KNIGHT.leather });
      m.blob([0.09, 0.035, 0.055], { xf: composeAll(xf, translate(0, 0.07, 0.008)), e1: 0.5, e2: 0.5 }, { cell: KNIGHT.darkLeather });
    }
  },
  belt_sash: (m) => {
    band(m, torsoPoint, { y: () => 0.57, width: 0.12, offset: 0.045, thickness: 0.035, nu: 32 }, { cell: KNIGHT.red, shade: [0.15, 0.7] });
    const knot = torsoPoint(70, 0.56, 0.085);
    m.blob([0.06, 0.06, 0.055], { xf: composeAll(translate(...knot), rotateY(70)), nu: 10, nv: 7 }, { cell: KNIGHT.red, shade: [0.3, 0.7] });
    for (const [spread, length] of [
      [-12, 0.3],
      [10, 0.25],
    ] as const) {
      m.plate(
        [
          [-0.035, 0],
          [0.035, 0],
          [0.04, -length],
          [-0.03, -length + 0.03],
        ],
        0.018,
        composeAll(translate(knot[0], knot[1] - 0.03, knot[2]), rotateY(70), rotateZ(spread), rotateX(-6)),
        { cell: KNIGHT.red, shade: [0.35, 0.85] },
      );
    }
  },
  belt_potions: (m) => {
    belt(m, ROGUE.darkLeather);
    m.box([0.11, 0.09, 0.03], translate(...torsoPoint(0, 0.55, 0.055)), { cell: ROGUE.tan });
    for (const [azimuth, glass] of [
      [28, ROGUE.cyan],
      [52, ROGUE.scarlet],
      [-38, ROGUE.lime],
    ] as const) {
      const p = torsoPoint(azimuth, 0.42, 0.12);
      flask(m, composeAll(translate(...p), rotateY(azimuth), rotateX(6), scale(1.3)), glass);
    }
  },
} as const satisfies Record<string, Builder>;

export type ShapeId = keyof typeof SHAPES;
export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];

const cache = new Map<string, MeshData>();

/** Buffers da forma no espaço local do osso (memorizados). */
export function buildShape(shape: ShapeId, bone: FramedBone, mirror = false): MeshData {
  const key = `${shape}|${bone}|${mirror ? "m" : ""}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const modeler = new Modeler();
  SHAPES[shape](modeler);
  const data = modeler.build(bone, mirror);
  cache.set(key, data);
  return data;
}
