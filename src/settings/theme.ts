// Tema: transforma as quatro cores escolhidas (destaque, fundo, painéis, texto) em todas as
// variáveis de cor do CSS. Cada variável é uma cor do tema original "recolorida" pela diferença
// entre a cor escolhida e a original da mesma família, então o tema padrão sai idêntico e os
// outros mantêm as mesmas relações de claro/escuro. As escolhas passam por um ajuste de contraste
// para o texto continuar legível.

import { contrast, ensureContrast, fromHsl, mix, parseColor, toChannels, toHex, toHsl, type Hsl, type Rgb } from "./color";
import { DEFAULT_THEME, type ThemeColors } from "./model";

type Family = "night" | "panel" | "accent" | "accent-ink" | "text";
type Format = "hex" | "rgb";

/** Variável, família, cor no tema padrão e formato (hex ou canais para `rgb(var(--x) / a)`). */
const TOKENS: ReadonlyArray<readonly [string, Family, string, Format]> = [
  ["--night", "night", "#07080d", "hex"],
  ["--night-rgb", "night", "#07080d", "rgb"],
  ["--backdrop-rgb", "night", "#030306", "rgb"],

  ["--surface-solid", "panel", "#16120f", "hex"],
  ["--surface-rgb", "panel", "#14100d", "rgb"],
  ["--sunken-rgb", "panel", "#080706", "rgb"],
  ["--panel-rgb", "panel", "#0d0b0a", "rgb"],
  ["--panel-deep-rgb", "panel", "#0a0806", "rgb"],
  ["--panel-dim-rgb", "panel", "#0c0a08", "rgb"],
  ["--panel-soft-rgb", "panel", "#110e0b", "rgb"],
  ["--panel-warm-rgb", "panel", "#14100c", "rgb"],
  ["--panel-hot-rgb", "panel", "#140f08", "rgb"],
  ["--panel-light-rgb", "panel", "#201a14", "rgb"],
  ["--stage-rgb", "panel", "#0e0b09", "rgb"],
  ["--btn-top", "panel", "#241d17", "hex"],
  ["--btn-bottom", "panel", "#1a1511", "hex"],
  ["--slot-top", "panel", "#2a221b", "hex"],
  ["--slot-bottom", "panel", "#120e0b", "hex"],
  ["--cell-bg", "panel", "#17120e", "hex"],
  ["--glow-boot", "panel", "#1c1610", "hex"],
  ["--glow-title", "panel", "#18130e", "hex"],
  ["--glow-auth", "panel", "#1d1610", "hex"],
  ["--glow-creator", "panel", "#221a12", "hex"],
  ["--glow-shell", "panel", "#1a140e", "hex"],
  ["--glow-stage", "panel", "#241b12", "hex"],
  ["--glow-portrait", "panel", "#2a1f14", "hex"],

  ["--gold", "accent", "#d9a441", "hex"],
  ["--gold-rgb", "accent", "#d9a441", "rgb"],
  ["--gold-bright", "accent", "#f3c868", "hex"],
  ["--gold-bright-rgb", "accent", "#f3c868", "rgb"],
  ["--gold-soft", "accent", "#ffd88a", "hex"],
  ["--gold-cream", "accent", "#f6deb0", "hex"],
  ["--gold-pale", "accent", "#fff3d3", "hex"],
  ["--gold-pale-title", "accent", "#fff1cf", "hex"],
  ["--gold-pale-bar", "accent", "#fff0c2", "hex"],
  ["--gold-mid", "accent", "#a9782f", "hex"],
  ["--gold-deep", "accent", "#8a5a1c", "hex"],
  ["--gold-dark", "accent", "#6d4d22", "hex"],
  ["--gold-ink", "accent-ink", "#1d1406", "hex"],
  ["--gold-ink-2", "accent-ink", "#1b130a", "hex"],

  ["--ink", "text", "#efe6d8", "hex"],
  ["--ink-rgb", "text", "#efe6d8", "rgb"],
  ["--ink-soft", "text", "#d8cbb8", "hex"],
  ["--ink-neutral", "text", "#d8d0c4", "hex"],
  ["--ink-warm", "text", "#e8c9a8", "hex"],
  ["--muted", "text", "#a3968a", "hex"],
  ["--faint", "text", "#6f655c", "hex"],
];

const REFERENCE: Record<Family, string> = {
  night: DEFAULT_THEME.colors.background,
  panel: DEFAULT_THEME.colors.panel,
  accent: DEFAULT_THEME.colors.accent,
  "accent-ink": DEFAULT_THEME.colors.accent,
  text: DEFAULT_THEME.colors.text,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const scaleSaturation = (base: number, from: number, to: number, cap: number) =>
  from < 0.01 ? clamp(to, 0, cap) : clamp(base * (to / from), 0, cap);

/** Recolore uma cor do tema padrão segundo a diferença entre a referência da família e a escolha. */
function recolor(family: Family, original: Hsl, chosen: Hsl): Hsl {
  const ref = toHsl(parseColor(REFERENCE[family]));
  const h = original.h + (chosen.h - ref.h);
  switch (family) {
    case "night":
      return { h, s: scaleSaturation(original.s, ref.s, chosen.s, 0.9), l: clamp(original.l * clamp(chosen.l / ref.l, 0.3, 4), 0, 0.2) };
    case "panel":
      return { h, s: scaleSaturation(original.s, ref.s, chosen.s, 0.85), l: clamp(original.l * clamp(chosen.l / ref.l, 0.5, 2.4), 0, 0.4) };
    case "accent":
      return { h, s: scaleSaturation(original.s, ref.s, chosen.s, 1), l: clamp(original.l + (chosen.l - ref.l), 0.04, 0.97) };
    case "accent-ink":
      return { h, s: scaleSaturation(original.s, ref.s, chosen.s, 0.9), l: original.l };
    case "text":
      return { h, s: scaleSaturation(original.s, ref.s, chosen.s, 1), l: clamp(original.l + (chosen.l - ref.l), 0, 1) };
  }
}

export interface ResolvedTheme {
  /** Cores realmente usadas, depois do ajuste de contraste. */
  readonly colors: ThemeColors;
  /** Quais cores escolhidas precisaram de ajuste para o texto continuar legível. */
  readonly adjusted: ReadonlyArray<keyof ThemeColors>;
  readonly variables: Readonly<Record<string, string>>;
}

function sameColors(a: ThemeColors, b: ThemeColors): boolean {
  return a.accent === b.accent && a.background === b.background && a.panel === b.panel && a.text === b.text;
}

/**
 * Variáveis de cor para as cores escolhidas. Com alto contraste, textos secundários e linhas
 * ficam mais fortes e os painéis mais opacos.
 */
export function resolveTheme(chosen: ThemeColors, highContrast: boolean): ResolvedTheme {
  const isDefault = sameColors(chosen, DEFAULT_THEME.colors);
  const values = new Map<string, Rgb>();
  const adjusted: Array<keyof ThemeColors> = [];

  // Painéis primeiro: o contraste do texto e do destaque é medido contra eles.
  const panelChoice = toHsl(parseColor(chosen.panel));
  const familyColor = (family: Family, hex: string, choice: Hsl): Rgb =>
    isDefault ? parseColor(hex) : fromHsl(recolor(family, toHsl(parseColor(hex)), choice));
  for (const [name, family, hex] of TOKENS) {
    if (family === "panel") values.set(name, familyColor("panel", hex, panelChoice));
  }
  const surface = values.get("--surface-solid") ?? parseColor(DEFAULT_THEME.colors.panel);

  const textInput = parseColor(chosen.text);
  const text = ensureContrast(textInput, surface, 7, "lighter");
  if (toHex(text) !== chosen.text) adjusted.push("text");
  const accentInput = parseColor(chosen.accent);
  const accent = ensureContrast(accentInput, surface, 4.5, "lighter");
  if (toHex(accent) !== chosen.accent) adjusted.push("accent");
  const backgroundInput = parseColor(chosen.background);
  const background = ensureContrast(backgroundInput, text, 7, "darker");
  if (toHex(background) !== chosen.background) adjusted.push("background");

  const choices: Record<Exclude<Family, "panel">, Hsl> = {
    night: toHsl(background),
    accent: toHsl(accent),
    "accent-ink": toHsl(accent),
    text: toHsl(text),
  };
  for (const [name, family, hex] of TOKENS) {
    if (family !== "panel") values.set(name, familyColor(family, hex, choices[family]));
  }

  // Legibilidade garantida mesmo com escolhas extremas.
  const get = (name: string) => values.get(name) ?? surface;
  values.set("--muted", ensureContrast(get("--muted"), surface, 4.5, "lighter"));
  values.set("--faint", ensureContrast(get("--faint"), surface, 2.6, "lighter"));
  const gold = get("--gold");
  for (const name of ["--gold-ink", "--gold-ink-2"]) {
    const ink = get(name);
    if (contrast(ink, gold) < 4.5) values.set(name, ensureContrast(ink, gold, 4.5, "darker"));
  }
  if (highContrast) {
    const ink = get("--ink");
    values.set("--muted", mix(get("--muted"), ink, 0.45));
    values.set("--faint", mix(get("--faint"), ink, 0.4));
    values.set("--ink-soft", mix(get("--ink-soft"), ink, 0.5));
  }

  const variables: Record<string, string> = {};
  for (const [name, , , format] of TOKENS) {
    const color = values.get(name);
    if (color) variables[name] = format === "rgb" ? toChannels(color) : toHex(color);
  }
  variables["--line-alpha"] = highContrast ? "0.32" : "0.16";
  variables["--line-strong-alpha"] = highContrast ? "0.66" : "0.38";
  variables["--surface-alpha"] = highContrast ? "0.95" : "0.86";

  return {
    colors: { accent: toHex(accent), background: toHex(background), panel: toHex(surface), text: toHex(text) },
    adjusted,
    variables,
  };
}

/** Prévia pequena de um tema (cartões da lista de temas). */
export function themeSwatch(chosen: ThemeColors): { background: string; panel: string; accent: string; text: string } {
  const resolved = resolveTheme(chosen, false);
  return {
    background: resolved.variables["--night"] ?? chosen.background,
    panel: resolved.variables["--surface-solid"] ?? chosen.panel,
    accent: resolved.variables["--gold"] ?? chosen.accent,
    text: resolved.variables["--ink"] ?? chosen.text,
  };
}
