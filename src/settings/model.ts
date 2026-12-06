// Configurações do jogo: aparência, texto, gráficos e controles.
// A parte "da conta" acompanha a pessoa entre aparelhos (tabela user_settings); a parte "do
// aparelho" (tamanho do texto, gráficos, toque) fica só onde foi escolhida. Tudo que vem de fora
// (localStorage, arquivo importado, banco) passa por sanitizeSettings.

import { normalizeColor } from "./color";

// --- Tipos ---------------------------------------------------------------------------------

export type ThemeId = "brasa" | "gelo" | "floresta" | "arcano" | "rubi" | "oceano" | "prata" | "custom";

export interface ThemeColors {
  /** Botões principais, títulos pequenos, molduras. */
  readonly accent: string;
  /** Fundo das telas. */
  readonly background: string;
  /** Tom dos painéis (usado em versões escuras). */
  readonly panel: string;
  readonly text: string;
}

/**
 * bundled: fonte que vem com o jogo; system: pilha do sistema (family = "sans" | "serif" | "mono" |
 * "rounded"); google: Google Fonts; local: instalada no aparelho; file: arquivo enviado (fica neste
 * aparelho); inherit: só para títulos, usa a fonte do texto.
 */
export type FontSource = "bundled" | "system" | "google" | "local" | "file" | "inherit";

export interface FontChoice {
  readonly source: FontSource;
  readonly family: string;
}

export type Corners = "square" | "soft" | "round";
export type MotionPreference = "system" | "reduce" | "full";
export type TextWeight = "normal" | "medium" | "bold";
export type TextSpacing = "normal" | "relaxed";
export type GraphicsQuality = "auto" | "low" | "medium" | "high";
export type NameplateMode = "all" | "target" | "none";
export type TouchMode = "auto" | "always" | "never";
export type StickSide = "left" | "right";

export interface AccountSettings {
  readonly theme: ThemeId;
  readonly customColors: ThemeColors;
  readonly bodyFont: FontChoice;
  readonly displayFont: FontChoice;
  readonly textWeight: TextWeight;
  readonly textSpacing: TextSpacing;
  readonly corners: Corners;
  readonly ornaments: boolean;
  readonly highContrast: boolean;
  readonly motion: MotionPreference;
  /** Multiplica a velocidade de girar a câmera (0,4–2). */
  readonly cameraSensitivity: number;
  readonly nameplates: NameplateMode;
  readonly damageNumbers: boolean;
}

export interface DeviceSettings {
  /** Multiplica o tamanho do texto e da interface (0,85–1,3). */
  readonly textScale: number;
  readonly graphics: GraphicsQuality;
  /** Desfoque atrás dos painéis translúcidos. */
  readonly blur: boolean;
  readonly showFps: boolean;
  readonly touchControls: TouchMode;
  /** Tamanho dos controles de toque (0,8–1,3). */
  readonly touchScale: number;
  readonly stickSide: StickSide;
  /** Levar a parte "da conta" para outros aparelhos quando estiver logado. */
  readonly syncAccount: boolean;
}

export interface Settings {
  readonly account: AccountSettings;
  readonly device: DeviceSettings;
  /** Última mudança da parte da conta (ms, relógio do aparelho); decide quem vence na sincronização. */
  readonly accountUpdatedAt: number;
}

// --- Limites --------------------------------------------------------------------------------

export const TEXT_SCALE = { min: 0.85, max: 1.3 } as const;
export const TOUCH_SCALE = { min: 0.8, max: 1.3 } as const;
export const CAMERA_SENSITIVITY = { min: 0.4, max: 2 } as const;
export const FONT_NAME_MAX = 64;

// --- Temas ----------------------------------------------------------------------------------

export interface ThemePreset {
  readonly id: Exclude<ThemeId, "custom">;
  readonly label: string;
  readonly colors: ThemeColors;
}

export const THEMES: readonly ThemePreset[] = [
  { id: "brasa", label: "Brasa", colors: { accent: "#d9a441", background: "#07080d", panel: "#16120f", text: "#efe6d8" } },
  { id: "gelo", label: "Gelo", colors: { accent: "#7cc4ff", background: "#05080d", panel: "#0f141b", text: "#e6eef7" } },
  { id: "floresta", label: "Floresta", colors: { accent: "#8fd06b", background: "#050906", panel: "#0f1510", text: "#e5eedf" } },
  { id: "arcano", label: "Arcano", colors: { accent: "#b68cff", background: "#07060d", panel: "#140f1c", text: "#ece6f7" } },
  { id: "rubi", label: "Rubi", colors: { accent: "#ff6f86", background: "#0b0507", panel: "#1a0f12", text: "#f4e4e7" } },
  { id: "oceano", label: "Oceano", colors: { accent: "#3fd3c6", background: "#04090b", panel: "#0d1719", text: "#e1f1f0" } },
  { id: "prata", label: "Prata", colors: { accent: "#d0d7e1", background: "#070708", panel: "#131416", text: "#ececec" } },
];

export const DEFAULT_THEME = THEMES[0] as ThemePreset;

export function themeColors(account: Pick<AccountSettings, "theme" | "customColors">): ThemeColors {
  if (account.theme === "custom") return account.customColors;
  return THEMES.find((theme) => theme.id === account.theme)?.colors ?? DEFAULT_THEME.colors;
}

// --- Fontes ---------------------------------------------------------------------------------

export interface FontPreset {
  readonly id: string;
  readonly label: string;
  readonly choice: FontChoice;
  /** Pesos disponíveis no Google Fonts (pedidos no carregamento). */
  readonly weights?: readonly number[];
  readonly note?: string;
}

const google = (family: string, weights: readonly number[], note?: string): FontPreset => ({
  id: `google:${family}`,
  label: family,
  choice: { source: "google", family },
  weights,
  ...(note ? { note } : {}),
});

export const BODY_FONTS: readonly FontPreset[] = [
  { id: "bundled:inter", label: "Inter", choice: { source: "bundled", family: "Inter" }, note: "Padrão" },
  { id: "system:sans", label: "Do sistema", choice: { source: "system", family: "sans" }, note: "A do seu aparelho" },
  { id: "system:serif", label: "Serifada do sistema", choice: { source: "system", family: "serif" } },
  { id: "system:mono", label: "Monoespaçada", choice: { source: "system", family: "mono" } },
  google("Atkinson Hyperlegible", [400, 700], "Feita para leitura fácil"),
  google("Lexend", [400, 500, 600, 700], "Leitura fácil"),
  google("Roboto", [400, 500, 600, 700]),
  google("Open Sans", [400, 500, 600, 700]),
  google("Lato", [400, 700]),
  google("Nunito", [400, 500, 600, 700]),
  google("Poppins", [400, 500, 600, 700]),
  google("Montserrat", [400, 500, 600, 700]),
  google("Source Sans 3", [400, 500, 600, 700]),
  google("Merriweather", [400, 700]),
  google("Lora", [400, 500, 600, 700]),
  google("Crimson Pro", [400, 500, 600, 700]),
  google("Comic Neue", [400, 700]),
  google("JetBrains Mono", [400, 500, 600, 700]),
];

export const DISPLAY_FONTS: readonly FontPreset[] = [
  { id: "bundled:cinzel", label: "Cinzel", choice: { source: "bundled", family: "Cinzel" }, note: "Padrão" },
  { id: "inherit", label: "Igual ao texto", choice: { source: "inherit", family: "" } },
  google("Cinzel Decorative", [400, 700]),
  google("Cormorant SC", [400, 500, 600, 700]),
  google("Marcellus SC", [400]),
  google("MedievalSharp", [400]),
  google("Uncial Antiqua", [400]),
  google("IM Fell English SC", [400]),
  google("Almendra", [400, 700]),
  google("Metamorphous", [400]),
  google("Pirata One", [400]),
  google("Grenze Gotisch", [400, 500, 600, 700]),
  google("UnifrakturMaguntia", [400]),
  google("Macondo", [400]),
  google("New Rocker", [400]),
  google("Eagle Lake", [400]),
];

export function fontKey(choice: FontChoice): string {
  return `${choice.source}:${choice.family}`;
}

export function findFontPreset(list: readonly FontPreset[], choice: FontChoice): FontPreset | undefined {
  const key = fontKey(choice);
  return list.find((preset) => fontKey(preset.choice) === key);
}

// --- Padrões --------------------------------------------------------------------------------

export const DEFAULT_ACCOUNT: AccountSettings = {
  theme: "brasa",
  customColors: DEFAULT_THEME.colors,
  bodyFont: { source: "bundled", family: "Inter" },
  displayFont: { source: "bundled", family: "Cinzel" },
  textWeight: "normal",
  textSpacing: "normal",
  corners: "soft",
  ornaments: true,
  highContrast: false,
  motion: "system",
  cameraSensitivity: 1,
  nameplates: "all",
  damageNumbers: true,
};

export const DEFAULT_DEVICE: DeviceSettings = {
  textScale: 1,
  graphics: "auto",
  blur: true,
  showFps: false,
  touchControls: "auto",
  touchScale: 1,
  stickSide: "left",
  syncAccount: true,
};

export const DEFAULT_SETTINGS: Settings = { account: DEFAULT_ACCOUNT, device: DEFAULT_DEVICE, accountUpdatedAt: 0 };

// --- Validação ------------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function range(value: unknown, limits: { readonly min: number; readonly max: number }, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(limits.max, Math.max(limits.min, value)) * 100) / 100;
}

/** Tira o que quebraria o CSS (aspas, barras, chaves, ponto e vírgula, controles). */
export function cleanFontName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f"'\\;{}<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, FONT_NAME_MAX);
}

const FONT_SOURCES: readonly FontSource[] = ["bundled", "system", "google", "local", "file", "inherit"];
const SYSTEM_FAMILIES = ["sans", "serif", "mono", "rounded"] as const;

function sanitizeFont(value: unknown, role: "body" | "display", fallback: FontChoice): FontChoice {
  if (!isRecord(value)) return fallback;
  const source = oneOf(value.source, FONT_SOURCES, fallback.source);
  switch (source) {
    case "bundled": {
      const family = role === "body" ? "Inter" : "Cinzel";
      return { source, family };
    }
    case "system":
      return { source, family: oneOf(value.family, SYSTEM_FAMILIES, "sans") };
    case "inherit":
      return role === "display" ? { source, family: "" } : fallback;
    case "google":
    case "local":
    case "file": {
      const family = cleanFontName(value.family);
      return family ? { source, family } : fallback;
    }
  }
}

function sanitizeColors(value: unknown, fallback: ThemeColors): ThemeColors {
  if (!isRecord(value)) return fallback;
  return {
    accent: normalizeColor(value.accent) ?? fallback.accent,
    background: normalizeColor(value.background) ?? fallback.background,
    panel: normalizeColor(value.panel) ?? fallback.panel,
    text: normalizeColor(value.text) ?? fallback.text,
  };
}

const THEME_IDS: readonly ThemeId[] = [...THEMES.map((theme) => theme.id), "custom"];

export function sanitizeAccount(value: unknown): AccountSettings {
  const d = DEFAULT_ACCOUNT;
  if (!isRecord(value)) return d;
  return {
    theme: oneOf(value.theme, THEME_IDS, d.theme),
    customColors: sanitizeColors(value.customColors, d.customColors),
    bodyFont: sanitizeFont(value.bodyFont, "body", d.bodyFont),
    displayFont: sanitizeFont(value.displayFont, "display", d.displayFont),
    textWeight: oneOf(value.textWeight, ["normal", "medium", "bold"] as const, d.textWeight),
    textSpacing: oneOf(value.textSpacing, ["normal", "relaxed"] as const, d.textSpacing),
    corners: oneOf(value.corners, ["square", "soft", "round"] as const, d.corners),
    ornaments: bool(value.ornaments, d.ornaments),
    highContrast: bool(value.highContrast, d.highContrast),
    motion: oneOf(value.motion, ["system", "reduce", "full"] as const, d.motion),
    cameraSensitivity: range(value.cameraSensitivity, CAMERA_SENSITIVITY, d.cameraSensitivity),
    nameplates: oneOf(value.nameplates, ["all", "target", "none"] as const, d.nameplates),
    damageNumbers: bool(value.damageNumbers, d.damageNumbers),
  };
}

export function sanitizeDevice(value: unknown): DeviceSettings {
  const d = DEFAULT_DEVICE;
  if (!isRecord(value)) return d;
  return {
    textScale: range(value.textScale, TEXT_SCALE, d.textScale),
    graphics: oneOf(value.graphics, ["auto", "low", "medium", "high"] as const, d.graphics),
    blur: bool(value.blur, d.blur),
    showFps: bool(value.showFps, d.showFps),
    touchControls: oneOf(value.touchControls, ["auto", "always", "never"] as const, d.touchControls),
    touchScale: range(value.touchScale, TOUCH_SCALE, d.touchScale),
    stickSide: oneOf(value.stickSide, ["left", "right"] as const, d.stickSide),
    syncAccount: bool(value.syncAccount, d.syncAccount),
  };
}

export function sanitizeTimestamp(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function sanitizeSettings(value: unknown): Settings {
  if (!isRecord(value)) return DEFAULT_SETTINGS;
  return {
    account: sanitizeAccount(value.account),
    device: sanitizeDevice(value.device),
    accountUpdatedAt: sanitizeTimestamp(value.accountUpdatedAt),
  };
}

export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
