import {
  PALETTE_COLORS,
  PROPORTION_LIMITS,
  SLOTS,
  SWATCHES,
  TINT_REGIONS,
  V3_SLOTS,
  V3_TINT_REGIONS,
  isTwoHanded,
  slotOptionIds,
  type BackId,
  type BeardId,
  type BodyId,
  type CapeId,
  type FaceId,
  type HeadId,
  type HeadwearId,
  type HornsId,
  type MainHandId,
  type OffHandId,
  type PaletteColor,
  type ProportionKey,
  type ShouldersId,
  type SlotKey,
  type TintRegion,
  type WaistId,
} from "./catalog";

/** Peças da versão 2 (sempre presentes). */
export interface BaseParts {
  readonly head: HeadId;
  readonly body: BodyId;
  readonly arms: BodyId;
  readonly legs: BodyId;
  readonly headwear: HeadwearId;
  readonly cape: CapeId;
  readonly mainHand: MainHandId;
  readonly offHand: OffHandId;
}

/** Acessórios da versão 3 (barba, rosto, chifres, ombreiras, costas, cintura). */
export interface AccessoryParts {
  readonly beard: BeardId;
  readonly face: FaceId;
  readonly horns: HornsId;
  readonly shoulders: ShouldersId;
  readonly back: BackId;
  readonly waist: WaistId;
}

export interface AppearanceParts extends BaseParts, AccessoryParts {}

export const NO_ACCESSORIES: AccessoryParts = { beard: "none", face: "none", horns: "none", shoulders: "none", back: "none", waist: "none" };

export interface CharacterAppearance {
  readonly version: 3;
  readonly parts: AppearanceParts;
  /** Recolor de pele/cabelo/olhos (hex minúsculo) ou null para a cor original da textura. */
  readonly colors: Readonly<Record<PaletteColor, string | null>>;
  /** Tinta multiplicada sobre roupas/armaduras/armas. Branco = original. */
  readonly tints: Readonly<Record<TintRegion, string>>;
  readonly proportions: Readonly<Record<ProportionKey, number>>;
}

export const NEUTRAL_TINTS: Readonly<Record<TintRegion, string>> = Object.fromEntries(
  TINT_REGIONS.map((region) => [region, "#ffffff"]),
) as Record<TintRegion, string>;

export const ORIGINAL_COLORS: Readonly<Record<PaletteColor, string | null>> = { skin: null, hair: null, eyes: null };

export const NEUTRAL_PROPORTIONS: Readonly<Record<ProportionKey, number>> = {
  height: 1,
  build: 1,
  headSize: 1,
  arms: 1,
  legs: 1,
};

export function makeAppearance(
  parts: BaseParts & Partial<AccessoryParts>,
  overrides: {
    colors?: Partial<Record<PaletteColor, string | null>>;
    tints?: Partial<Record<TintRegion, string>>;
    proportions?: Partial<Record<ProportionKey, number>>;
  } = {},
): CharacterAppearance {
  return normalizeAppearance({
    version: 3,
    parts: { ...NO_ACCESSORIES, ...parts },
    colors: { ...ORIGINAL_COLORS, ...overrides.colors },
    tints: { ...NEUTRAL_TINTS, ...overrides.tints },
    proportions: { ...NEUTRAL_PROPORTIONS, ...overrides.proportions },
  });
}

/** Aplica regras de consistência (ex.: arma de duas mãos libera a mão secundária). */
export function normalizeAppearance(appearance: CharacterAppearance): CharacterAppearance {
  if (isTwoHanded(appearance.parts.mainHand) && appearance.parts.offHand !== "none") {
    return { ...appearance, parts: { ...appearance.parts, offHand: "none" } };
  }
  return appearance;
}

export function clampProportion(key: ProportionKey, value: number): number {
  const { min, max } = PROPORTION_LIMITS[key];
  if (!Number.isFinite(value)) return 1;
  // Duas casas decimais: evita ruído de float no banco e mantém o slider estável.
  return Math.round(Math.min(max, Math.max(min, value)) * 100) / 100;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/;

export function normalizeHex(value: string): string | null {
  const lower = value.trim().toLowerCase();
  return HEX_COLOR.test(lower) ? lower : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => key in value);
}

export class InvalidAppearanceError extends Error {
  constructor(field: string) {
    super(`Aparência inválida: campo "${field}".`);
    this.name = "InvalidAppearanceError";
  }
}

const SLOT_KEYS = Object.keys(SLOTS) as SlotKey[];
const PROPORTION_KEYS = Object.keys(PROPORTION_LIMITS) as ProportionKey[];

const V2_SLOT_KEYS = SLOT_KEYS.filter((slot) => !(V3_SLOTS as readonly SlotKey[]).includes(slot));
const V2_TINT_REGIONS = TINT_REGIONS.filter((region) => !(V3_TINT_REGIONS as readonly TintRegion[]).includes(region));

/** Fichas salvas antes dos acessórios (versão 2) ganham "nenhum" nos slots novos e tinta neutra. */
function upgradeV2(raw: Record<string, unknown>): Record<string, unknown> {
  const { parts, tints } = raw;
  if (!isRecord(parts) || !hasExactKeys(parts, V2_SLOT_KEYS)) throw new InvalidAppearanceError("parts");
  if (!isRecord(tints) || !hasExactKeys(tints, V2_TINT_REGIONS)) throw new InvalidAppearanceError("tints");
  return {
    ...raw,
    version: 3,
    parts: { ...parts, ...NO_ACCESSORIES },
    tints: { ...tints, ...Object.fromEntries(V3_TINT_REGIONS.map((region) => [region, "#ffffff"])) },
  };
}

/**
 * Valida um JSON vindo do banco (ou de qualquer fonte não confiável), aceitando a versão 2
 * (convertida) e a 3. Espelha private.is_valid_character_appearance no Postgres.
 */
export function parseAppearance(input: unknown): CharacterAppearance {
  if (!isRecord(input) || !hasExactKeys(input, ["version", "parts", "colors", "tints", "proportions"]) || (input.version !== 2 && input.version !== 3)) {
    throw new InvalidAppearanceError("version");
  }
  const raw = input.version === 2 ? upgradeV2(input) : input;
  const { parts, colors, tints, proportions } = raw;

  if (!isRecord(parts) || !hasExactKeys(parts, SLOT_KEYS)) throw new InvalidAppearanceError("parts");
  for (const slot of SLOT_KEYS) {
    const value = parts[slot];
    if (typeof value !== "string" || !slotOptionIds(slot).includes(value)) throw new InvalidAppearanceError(`parts.${slot}`);
  }
  const typedParts = parts as unknown as AppearanceParts;
  if (isTwoHanded(typedParts.mainHand) && typedParts.offHand !== "none") throw new InvalidAppearanceError("parts.offHand");

  if (!isRecord(colors) || !hasExactKeys(colors, PALETTE_COLORS)) throw new InvalidAppearanceError("colors");
  const parsedColors = {} as Record<PaletteColor, string | null>;
  for (const key of PALETTE_COLORS) {
    const value = colors[key];
    if (value === null) {
      parsedColors[key] = null;
      continue;
    }
    const hex = typeof value === "string" && HEX_COLOR.test(value) ? value : null;
    if (!hex) throw new InvalidAppearanceError(`colors.${key}`);
    parsedColors[key] = hex;
  }

  if (!isRecord(tints) || !hasExactKeys(tints, TINT_REGIONS)) throw new InvalidAppearanceError("tints");
  const parsedTints = {} as Record<TintRegion, string>;
  for (const region of TINT_REGIONS) {
    const value = tints[region];
    if (typeof value !== "string" || !HEX_COLOR.test(value)) throw new InvalidAppearanceError(`tints.${region}`);
    parsedTints[region] = value;
  }

  if (!isRecord(proportions) || !hasExactKeys(proportions, PROPORTION_KEYS)) throw new InvalidAppearanceError("proportions");
  const parsedProportions = {} as Record<ProportionKey, number>;
  for (const key of PROPORTION_KEYS) {
    const value = proportions[key];
    const { min, max } = PROPORTION_LIMITS[key];
    if (typeof value !== "number" || value < min || value > max) throw new InvalidAppearanceError(`proportions.${key}`);
    parsedProportions[key] = value;
  }

  return {
    version: 3,
    parts: { ...typedParts },
    colors: parsedColors,
    tints: parsedTints,
    proportions: parsedProportions,
  };
}

function pick<T>(options: readonly T[]): T {
  const value = options[Math.floor(Math.random() * options.length)];
  if (value === undefined) throw new Error("Lista de opções vazia.");
  return value;
}

function randomBetween(key: ProportionKey): number {
  const { min, max } = PROPORTION_LIMITS[key];
  // Média de dois sorteios: concentra perto do centro e evita aberrações frequentes.
  const t = (Math.random() + Math.random()) / 2;
  return clampProportion(key, min + t * (max - min));
}

/** Chance de cada acessório ficar vazio no sorteio (para não sair um personagem fantasiado de tudo). */
const EMPTY_CHANCE: Readonly<Record<keyof AccessoryParts, number>> = {
  beard: 0.55,
  face: 0.75,
  horns: 0.8,
  shoulders: 0.55,
  back: 0.6,
  waist: 0.5,
};

export function randomAppearance(): CharacterAppearance {
  const parts = Object.fromEntries(
    SLOT_KEYS.map((slot) => {
      const empty = (EMPTY_CHANCE as Partial<Record<SlotKey, number>>)[slot];
      return [slot, empty !== undefined && Math.random() < empty ? "none" : pick(slotOptionIds(slot).filter((id) => empty === undefined || id !== "none"))];
    }),
  ) as unknown as AppearanceParts;
  const tints = Object.fromEntries(
    TINT_REGIONS.map((region) => [region, Math.random() < 0.55 ? "#ffffff" : pick(SWATCHES.cloth)]),
  ) as Record<TintRegion, string>;

  return makeAppearance(parts, {
    colors: {
      skin: Math.random() < 0.3 ? null : pick(SWATCHES.skin.slice(0, 8)),
      hair: Math.random() < 0.3 ? null : pick(SWATCHES.hair),
      eyes: Math.random() < 0.5 ? null : pick(SWATCHES.eyes),
    },
    tints,
    proportions: Object.fromEntries(PROPORTION_KEYS.map((key) => [key, randomBetween(key)])),
  });
}
