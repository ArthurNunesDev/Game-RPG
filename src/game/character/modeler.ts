// Modelagem procedural mínima para acessórios no estilo low-poly dos KayKit.
//
// Tudo é gerado no espaço do modelo (pose de repouso, ver rigSpace.ts) e pintado com células da
// paleta 8×4 das texturas KayKit: cada célula é um degradê vertical, então a coordenada v dentro da
// célula faz o papel do sombreado (topo claro, base escura), como nas peças originais.

import {
  IDENTITY,
  MIRROR_X,
  applyAffine,
  applyLinear,
  compose,
  modelToBone,
  type Affine,
  type FramedBone,
  type Vec3,
} from "./rigSpace";

export interface MeshData {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly uv: Float32Array;
  readonly index: Uint16Array | Uint32Array;
}

/** Célula (coluna, linha) da paleta 8×4. */
export type Cell = readonly [number, number];

export interface Paint {
  readonly cell: Cell;
  /** Faixa do degradê dentro da célula: 0 = topo (claro), 1 = base (escura). */
  readonly shade?: readonly [number, number];
  /** Eixo do degradê: altura no modelo (padrão), parâmetro u/v da superfície ou cor única. */
  readonly gradient?: "y" | "u" | "v" | "flat";
}

// --- Vetores --------------------------------------------------------------------------------------

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mulS = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export function normalize(a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 {
  const l = length(a);
  return l > 1e-12 ? mulS(a, 1 / l) : fallback;
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const smoothstep = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
/** Potência com sinal (superelipses). */
export const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
export const DEG = Math.PI / 180;

/** Curva de Bézier cúbica. */
export function bezier(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3): (t: number) => Vec3 {
  return (t) => {
    const s = 1 - t;
    const a = s * s * s;
    const b = 3 * s * s * t;
    const c = 3 * s * t * t;
    const d = t * t * t;
    return [
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
      a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2],
    ];
  };
}

/** Polilinha suave (Catmull-Rom) passando pelos pontos. */
export function spline(points: readonly Vec3[]): (t: number) => Vec3 {
  const n = points.length;
  if (n < 2) throw new Error("Spline precisa de ao menos dois pontos.");
  const at = (i: number): Vec3 => {
    const p = points[clamp(i, 0, n - 1)];
    if (!p) throw new Error("Índice de spline inválido.");
    return p;
  };
  return (t) => {
    const x = clamp(t, 0, 1) * (n - 1);
    const i = Math.min(Math.floor(x), n - 2);
    const f = x - i;
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const f2 = f * f;
    const f3 = f2 * f;
    const c = (k: 0 | 1 | 2) =>
      0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f3);
    return [c(0), c(1), c(2)];
  };
}

// --- Construção -----------------------------------------------------------------------------------

interface Vertex {
  readonly p: Vec3;
  readonly n: Vec3;
  /** Parâmetros da superfície, para degradês em u/v. */
  readonly uv: readonly [number, number];
}

interface Batch {
  readonly vertices: Vertex[];
  readonly triangles: number[];
}

const H = 1e-4;
const wrap01 = (u: number) => ((u % 1) + 1) % 1;

export interface SurfaceOptions {
  readonly nu: number;
  readonly nv: number;
  /** u = 0 e u = 1 são a mesma borda (cilindros, anéis). */
  readonly closeU?: boolean;
  /** Ponto "de dentro" para orientar as normais para fora. */
  readonly inside?: (u: number, v: number) => Vec3;
}

export interface SlabOptions extends SurfaceOptions {
  /** Espessura total (metade para cada lado da superfície média). */
  readonly thickness: number | ((u: number, v: number) => number);
}

export interface TubeOptions {
  /** Segmentos ao longo do caminho. */
  readonly segments: number;
  /** Lados da seção. */
  readonly sides: number;
  /** Achatamento da seção (eixo "para cima" ÷ eixo lateral). */
  readonly aspect?: number;
  /** Vetor de referência para orientar a seção. */
  readonly up?: Vec3;
  readonly capStart?: boolean;
  readonly capEnd?: boolean;
}

export interface LatheOptions {
  readonly segments: number;
  readonly xf?: Affine;
  /** Arco em graus (0 = frente, +90 = lado esquerdo). Padrão: volta inteira. */
  readonly arc?: readonly [number, number];
  /** Deformação aplicada antes de xf: ângulo em graus e parâmetro do perfil (0 = início). */
  readonly warp?: (p: Vec3, angle: number, s: number) => Vec3;
}

export interface BlobOptions {
  readonly xf?: Affine;
  /** Expoentes da superelipse (1 = elipsoide, menor = mais quadrado). */
  readonly e1?: number;
  readonly e2?: number;
  readonly nu?: number;
  readonly nv?: number;
}

export class Modeler {
  private readonly batches: { batch: Batch; paint: Paint }[] = [];

  private emit(batch: Batch, paint: Paint): void {
    this.batches.push({ batch, paint });
  }

  /** Superfície paramétrica (u, v ∈ [0, 1]) com normais por diferenças finitas. */
  surface(f: (u: number, v: number) => Vec3, options: SurfaceOptions, paint: Paint): this {
    const grid = this.sampleGrid(f, options);
    const batch: Batch = { vertices: [], triangles: [] };
    for (const cell of grid.cells) batch.vertices.push({ p: cell.p, n: cell.n, uv: cell.uv });
    this.gridTriangles(batch, grid.columns, options.nv, options.closeU === true, 0);
    this.emit(batch, paint);
    return this;
  }

  /** Chapa com espessura: duas superfícies paralelas e as bordas fechadas. */
  slab(f: (u: number, v: number) => Vec3, options: SlabOptions, paint: Paint): this {
    const grid = this.sampleGrid(f, options);
    const { columns } = grid;
    const rows = options.nv + 1;
    const closeU = options.closeU === true;
    const thickness = (u: number, v: number) => (typeof options.thickness === "number" ? options.thickness : options.thickness(u, v));
    const batch: Batch = { vertices: [], triangles: [] };
    const outer: Vec3[] = [];
    const inner: Vec3[] = [];
    for (const cell of grid.cells) {
      const half = thickness(cell.uv[0], cell.uv[1]) / 2;
      const o = add(cell.p, mulS(cell.n, half));
      const i = sub(cell.p, mulS(cell.n, half));
      outer.push(o);
      inner.push(i);
      batch.vertices.push({ p: o, n: cell.n, uv: cell.uv });
    }
    for (let k = 0; k < grid.cells.length; k++) {
      const cell = grid.cells[k];
      const p = inner[k];
      if (!cell || !p) continue;
      batch.vertices.push({ p, n: mulS(cell.n, -1), uv: cell.uv });
    }
    this.gridTriangles(batch, columns, options.nv, closeU, 0);
    this.gridTriangles(batch, columns, options.nv, closeU, grid.cells.length);

    // Bordas: percorre o contorno da grade e liga as duas faces. Cada borda guarda o vizinho
    // interno de cada ponto, para saber para que lado ela aponta.
    const indexAt = (i: number, j: number) => j * columns + i;
    const edges: { points: number[]; inward: number[] }[] = [];
    if (!closeU) {
      edges.push({ points: Array.from({ length: rows }, (_, j) => indexAt(0, j)), inward: Array.from({ length: rows }, (_, j) => indexAt(1, j)) });
      edges.push({
        points: Array.from({ length: rows }, (_, j) => indexAt(columns - 1, j)),
        inward: Array.from({ length: rows }, (_, j) => indexAt(columns - 2, j)),
      });
    }
    const rowEdge = (j: number, neighbor: number) => {
      const points = Array.from({ length: columns }, (_, i) => indexAt(i, j));
      const inward = Array.from({ length: columns }, (_, i) => indexAt(i, neighbor));
      if (closeU) {
        points.push(indexAt(0, j));
        inward.push(indexAt(0, neighbor));
      }
      return { points, inward };
    };
    edges.push(rowEdge(0, 1));
    edges.push(rowEdge(rows - 1, rows - 2));
    for (const edge of edges) {
      for (let k = 0; k + 1 < edge.points.length; k++) {
        const a = edge.points[k];
        const b = edge.points[k + 1];
        const na = edge.inward[k];
        if (a === undefined || b === undefined || na === undefined) continue;
        const oa = outer[a];
        const ob = outer[b];
        const ia = inner[a];
        const ib = inner[b];
        const ca = grid.cells[a];
        const inwardCell = grid.cells[na];
        if (!oa || !ob || !ia || !ib || !ca || !inwardCell) continue;
        const along = sub(ob, oa);
        let side = normalize(cross(along, ca.n));
        // A borda aponta para fora da chapa (para longe do vizinho interno).
        if (dot(side, sub(ca.p, inwardCell.p)) < 0) side = mulS(side, -1);
        this.quad(batch, [oa, ob, ib, ia], side, ca.uv);
      }
    }
    this.emit(batch, paint);
    return this;
  }

  /** Tubo ao longo de um caminho, com raio variável (chifres, alças, flechas, tranças). */
  tube(path: (t: number) => Vec3, radius: (t: number) => number, options: TubeOptions, paint: Paint): this {
    const aspect = options.aspect ?? 1;
    const reference = options.up ?? [0, 1, 0];
    const frame = (t: number) => {
      const tangent = normalize(sub(path(Math.min(1, t + 1e-3)), path(Math.max(0, t - 1e-3))), [0, 1, 0]);
      let ref = reference;
      if (Math.abs(dot(tangent, ref)) > 0.97) ref = Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const side = normalize(cross(tangent, ref));
      const up = cross(side, tangent);
      return { tangent, side, up };
    };
    const f = (u: number, v: number): Vec3 => {
      const { side, up } = frame(v);
      const a = u * Math.PI * 2;
      const r = radius(v);
      return add(path(v), add(mulS(side, Math.cos(a) * r), mulS(up, Math.sin(a) * r * aspect)));
    };
    this.surface(f, { nu: options.sides, nv: options.segments, closeU: true, inside: (_u, v) => path(v) }, paint);
    const cap = (t: number, sign: number) => {
      if (radius(t) <= 1e-4) return;
      const { tangent } = frame(t);
      const ring = Array.from({ length: options.sides }, (_, k) => f(k / options.sides, t));
      this.fan(path(t), ring, mulS(tangent, sign), paint);
    };
    if (options.capStart) cap(0, -1);
    if (options.capEnd) cap(1, 1);
    return this;
  }

  /** Sólido de revolução em torno do eixo y; perfil [raio, altura] de baixo para cima. */
  lathe(profile: ReadonlyArray<readonly [number, number]>, options: LatheOptions, paint: Paint): this {
    if (profile.length < 2) throw new Error("Perfil precisa de ao menos dois pontos.");
    const [a0, a1] = options.arc ?? [-180, 180];
    const full = a1 - a0 >= 359.999;
    const xf = options.xf ?? IDENTITY;
    const segmentsOfProfile = profile.length - 1;
    const sampleProfile = (v: number): readonly [number, number] => {
      const x = clamp(v, 0, 1) * segmentsOfProfile;
      const i = Math.min(Math.floor(x), segmentsOfProfile - 1);
      const p = profile[i];
      const q = profile[i + 1];
      if (!p || !q) throw new Error("Perfil inválido.");
      return [lerp(p[0], q[0], x - i), lerp(p[1], q[1], x - i)];
    };
    const at = (u: number, v: number): Vec3 => {
      const angle = lerp(a0, a1, u);
      const [r, y] = sampleProfile(v);
      const base: Vec3 = [r * Math.sin(angle * DEG), y, r * Math.cos(angle * DEG)];
      return applyAffine(xf, options.warp ? options.warp(base, angle, v) : base);
    };
    const inside = (_u: number, v: number): Vec3 => applyAffine(xf, [0, sampleProfile(v)[1], 0]);
    return this.surface(at, { nu: options.segments, nv: segmentsOfProfile * 3, closeU: full, inside }, paint);
  }

  /** Superelipsoide (bolhas, almofadas, bolsas). */
  blob(radii: Vec3, options: BlobOptions, paint: Paint): this {
    const e1 = options.e1 ?? 1;
    const e2 = options.e2 ?? 1;
    const xf = options.xf ?? IDENTITY;
    const f = (u: number, v: number): Vec3 => {
      const phi = -Math.PI + 2 * Math.PI * u;
      const theta = -Math.PI / 2 + Math.PI * v;
      const ct = spow(Math.cos(theta), e1);
      return applyAffine(xf, [radii[0] * ct * spow(Math.sin(phi), e2), radii[1] * spow(Math.sin(theta), e1), radii[2] * ct * spow(Math.cos(phi), e2)]);
    };
    const center = applyAffine(xf, [0, 0, 0]);
    return this.surface(f, { nu: options.nu ?? 14, nv: options.nv ?? 9, closeU: true, inside: () => center }, paint);
  }

  /** Caixa de faces planas. */
  box(size: Vec3, xf: Affine, paint: Paint): this {
    const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
    const corner = (x: number, y: number, z: number) => applyAffine(xf, [x * hx, y * hy, z * hz]);
    const center = applyAffine(xf, [0, 0, 0]);
    const faces: ReadonlyArray<readonly [Vec3, Vec3, Vec3, Vec3]> = [
      [corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(1, -1, 1)],
      [corner(-1, -1, -1), corner(-1, -1, 1), corner(-1, 1, 1), corner(-1, 1, -1)],
      [corner(-1, 1, -1), corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1)],
      [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)],
      [corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)],
      [corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1), corner(1, -1, -1)],
    ];
    const batch: Batch = { vertices: [], triangles: [] };
    for (const face of faces) {
      const faceCenter = mulS(face.reduce<Vec3>((acc, p) => add(acc, p), [0, 0, 0]), 0.25);
      this.quad(batch, face, normalize(sub(faceCenter, center)), [0.5, 0.5]);
    }
    this.emit(batch, paint);
    return this;
  }

  /** Placa: contorno 2D (estrelado em torno do centroide) extrudado no eixo z local. */
  plate(outline: ReadonlyArray<readonly [number, number]>, thickness: number, xf: Affine, paint: Paint): this {
    const half = thickness / 2;
    const top = outline.map(([x, y]) => applyAffine(xf, [x, y, half]));
    const bottom = outline.map(([x, y]) => applyAffine(xf, [x, y, -half]));
    const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
    const cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const centerTop = applyAffine(xf, [cx, cy, half]);
    const centerBottom = applyAffine(xf, [cx, cy, -half]);
    const center = applyAffine(xf, [cx, cy, 0]);
    const normalTop = normalize(sub(centerTop, center));
    this.fan(centerTop, top, normalTop, paint);
    this.fan(centerBottom, bottom, mulS(normalTop, -1), paint);
    const batch: Batch = { vertices: [], triangles: [] };
    for (let k = 0; k < outline.length; k++) {
      const a = top[k];
      const b = top[(k + 1) % outline.length];
      const c = bottom[(k + 1) % outline.length];
      const d = bottom[k];
      if (!a || !b || !c || !d) continue;
      const mid = mulS(add(add(a, b), add(c, d)), 0.25);
      let side = normalize(cross(sub(b, a), normalTop));
      if (dot(side, sub(mid, center)) < 0) side = mulS(side, -1);
      this.quad(batch, [a, b, c, d], side, [0.5, 0.5]);
    }
    this.emit(batch, paint);
    return this;
  }

  /** Duplica tudo o que já foi modelado, espelhado no eixo x. */
  mirrorDuplicate(): this {
    const count = this.batches.length;
    for (let k = 0; k < count; k++) {
      const entry = this.batches[k];
      if (!entry) continue;
      this.batches.push({ batch: mirrorBatch(entry.batch), paint: entry.paint });
    }
    return this;
  }

  /** Gera os buffers no espaço local do osso (opcionalmente espelhado para o lado direito). */
  build(bone: FramedBone, mirror = false): MeshData {
    const toBone = mirror ? compose(modelToBone(bone), MIRROR_X) : modelToBone(bone);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (const { batch, paint } of this.batches) {
      const base = positions.length / 3;
      const [lo, hi] = paint.shade ?? [0.12, 0.88];
      const gradient = paint.gradient ?? "y";
      let minY = Infinity;
      let maxY = -Infinity;
      for (const vertex of batch.vertices) {
        minY = Math.min(minY, vertex.p[1]);
        maxY = Math.max(maxY, vertex.p[1]);
      }
      const spanY = Math.max(maxY - minY, 1e-6);
      for (const vertex of batch.vertices) {
        const p = applyAffine(toBone, vertex.p);
        const n = normalize(applyLinear(toBone, vertex.n));
        positions.push(p[0], p[1], p[2]);
        normals.push(n[0], n[1], n[2]);
        const t =
          gradient === "y" ? (vertex.p[1] - minY) / spanY : gradient === "u" ? vertex.uv[0] : gradient === "v" ? vertex.uv[1] : 0.5;
        const shade = lo + (hi - lo) * (1 - clamp(t, 0, 1));
        uvs.push((paint.cell[0] + 0.45) / 8, (paint.cell[1] + shade) / 4);
      }
      for (let k = 0; k + 2 < batch.triangles.length; k += 3) {
        const a = batch.triangles[k];
        const b = batch.triangles[k + 1];
        const c = batch.triangles[k + 2];
        if (a === undefined || b === undefined || c === undefined) continue;
        // O espelho inverte a orientação dos triângulos.
        if (mirror) indices.push(base + a, base + c, base + b);
        else indices.push(base + a, base + b, base + c);
      }
    }
    const vertexCount = positions.length / 3;
    return {
      position: new Float32Array(positions),
      normal: new Float32Array(normals),
      uv: new Float32Array(uvs),
      index: vertexCount < 65536 ? new Uint16Array(indices) : new Uint32Array(indices),
    };
  }

  // --- auxiliares ---------------------------------------------------------------------------------

  private sampleGrid(f: (u: number, v: number) => Vec3, options: SurfaceOptions) {
    const closeU = options.closeU === true;
    const columns = closeU ? options.nu : options.nu + 1;
    const cells: { p: Vec3; n: Vec3; uv: readonly [number, number] }[] = [];
    const du = (u: number, v: number): Vec3 =>
      closeU ? sub(f(wrap01(u + H), v), f(wrap01(u - H), v)) : sub(f(Math.min(1, u + H), v), f(Math.max(0, u - H), v));
    const dv = (u: number, v: number): Vec3 => sub(f(u, Math.min(1, v + H)), f(u, Math.max(0, v - H)));
    for (let j = 0; j <= options.nv; j++) {
      for (let i = 0; i < columns; i++) {
        const u = i / options.nu;
        const v = j / options.nv;
        let a = du(u, v);
        let b = dv(u, v);
        // Polos (anel degenerado): mede a derivada um pouco para dentro.
        if (length(a) < 1e-9) a = du(u, v < 0.5 ? v + 1e-2 : v - 1e-2);
        if (length(b) < 1e-9) b = dv(closeU ? wrap01(u + 1e-2) : u < 0.5 ? u + 1e-2 : u - 1e-2, v);
        cells.push({ p: f(u, v), n: normalize(cross(a, b)), uv: [u, v] });
      }
    }
    if (options.inside) {
      // Vota a orientação: as normais devem apontar para longe do "dentro".
      let score = 0;
      for (const cell of cells) score += Math.sign(dot(cell.n, sub(cell.p, options.inside(cell.uv[0], cell.uv[1]))));
      if (score < 0) for (const cell of cells) cell.n = mulS(cell.n, -1);
    }
    return { cells, columns };
  }

  /** Triângulos da grade, cada um orientado conforme as normais dos vértices. */
  private gridTriangles(batch: Batch, columns: number, nv: number, closeU: boolean, offset: number): void {
    const lastColumn = closeU ? columns : columns - 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < lastColumn; i++) {
        const i2 = (i + 1) % columns;
        const a = offset + j * columns + i;
        const b = offset + j * columns + i2;
        const c = offset + (j + 1) * columns + i2;
        const d = offset + (j + 1) * columns + i;
        this.orientedTriangle(batch, a, b, c);
        this.orientedTriangle(batch, a, c, d);
      }
    }
  }

  private orientedTriangle(batch: Batch, a: number, b: number, c: number): void {
    const va = batch.vertices[a];
    const vb = batch.vertices[b];
    const vc = batch.vertices[c];
    if (!va || !vb || !vc) return;
    const geometric = cross(sub(vb.p, va.p), sub(vc.p, va.p));
    if (length(geometric) < 1e-14) return;
    const wanted = add(add(va.n, vb.n), vc.n);
    if (dot(geometric, wanted) >= 0) batch.triangles.push(a, b, c);
    else batch.triangles.push(a, c, b);
  }

  private quad(batch: Batch, corners: readonly [Vec3, Vec3, Vec3, Vec3], normal: Vec3, uv: readonly [number, number]): void {
    const base = batch.vertices.length;
    for (const p of corners) batch.vertices.push({ p, n: normal, uv });
    this.orientedTriangle(batch, base, base + 1, base + 2);
    this.orientedTriangle(batch, base, base + 2, base + 3);
  }

  private fan(center: Vec3, ring: readonly Vec3[], normal: Vec3, paint: Paint): void {
    const batch: Batch = { vertices: [{ p: center, n: normal, uv: [0.5, 0.5] }], triangles: [] };
    for (const p of ring) batch.vertices.push({ p, n: normal, uv: [0.5, 0.5] });
    for (let k = 0; k < ring.length; k++) this.orientedTriangle(batch, 0, 1 + k, 1 + ((k + 1) % ring.length));
    this.emit(batch, paint);
  }
}

function mirrorBatch(batch: Batch): Batch {
  const vertices = batch.vertices.map((v) => ({ p: [-v.p[0], v.p[1], v.p[2]] as Vec3, n: [-v.n[0], v.n[1], v.n[2]] as Vec3, uv: v.uv }));
  const triangles: number[] = [];
  for (let k = 0; k + 2 < batch.triangles.length; k += 3) {
    const a = batch.triangles[k];
    const b = batch.triangles[k + 1];
    const c = batch.triangles[k + 2];
    if (a === undefined || b === undefined || c === undefined) continue;
    triangles.push(a, c, b);
  }
  return { vertices, triangles };
}
