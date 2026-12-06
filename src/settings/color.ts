// Contas de cor para o tema: conversões, mistura e contraste (WCAG 2).

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface Hsl {
  /** 0–360 */
  readonly h: number;
  /** 0–1 */
  readonly s: number;
  /** 0–1 */
  readonly l: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export const WHITE: Rgb = { r: 255, g: 255, b: 255 };
export const BLACK: Rgb = { r: 0, g: 0, b: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const channel = (value: number) => clamp(Math.round(value), 0, 255);

/** "#abc" ou "#aabbcc" (qualquer caixa) → "#aabbcc"; qualquer outra coisa → null. */
export function normalizeColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!HEX.test(text)) return null;
  const digits = text.slice(1).toLowerCase();
  return digits.length === 3 ? `#${[...digits].map((d) => d + d).join("")}` : `#${digits}`;
}

export function parseColor(value: string): Rgb {
  const hex = normalizeColor(value) ?? "#000000";
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => channel(v).toString(16).padStart(2, "0")).join("")}`;
}

/** "217 164 65": para usar em `rgb(var(--x-rgb) / 0.2)`. */
export function toChannels({ r, g, b }: Rgb): string {
  return `${channel(r)} ${channel(g)} ${channel(b)}`;
}

/** t = 0 devolve `a`; t = 1 devolve `b`. */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp(t, 0, 1);
  return { r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k };
}

export function toHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

export function fromHsl({ h, s, l }: Hsl): Rgb {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  if (sat === 0) return { r: light * 255, g: light * 255, b: light * 255 };
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const part = (t0: number) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: part(hue + 1 / 3) * 255, g: part(hue) * 255, b: part(hue - 1 / 3) * 255 };
}

/** Luminância relativa (WCAG). */
export function luminance({ r, g, b }: Rgb): number {
  const lin = (v: number) => {
    const c = channel(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Clareia (ou escurece) `color` mantendo matiz e saturação até chegar ao contraste pedido com
 * `against`. Devolve a cor original se ela já basta.
 */
export function ensureContrast(color: Rgb, against: Rgb, minimum: number, direction: "lighter" | "darker"): Rgb {
  if (contrast(color, against) >= minimum) return color;
  const hsl = toHsl(color);
  const step = direction === "lighter" ? 0.01 : -0.01;
  let current = color;
  for (let l = hsl.l + step; l >= 0 && l <= 1; l += step) {
    current = fromHsl({ ...hsl, l });
    if (contrast(current, against) >= minimum) return current;
  }
  return direction === "lighter" ? WHITE : BLACK;
}
