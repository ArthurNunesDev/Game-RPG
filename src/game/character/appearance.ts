import {
  BODY_SOURCES,
  CAPES,
  HEAD_SOURCES,
  HEADWEAR,
  MAIN_HAND,
  OFF_HAND,
  PROPORTION_LIMITS,
  TINT_REGIONS,
  isTwoHanded,
  type BodySource,
  type CapeId,
  type HeadSource,
  type HeadwearId,
  type MainHandId,
  type OffHandId,
  type ProportionKey,
  type TintRegion,
} from "./catalog";

export interface CharacterAppearance {
  readonly version: 1;
  readonly parts: {
    readonly head: HeadSource;
    readonly body: BodySource;
    readonly arms: BodySource;
    readonly legs: BodySource;
    readonly headwear: HeadwearId;
    readonly cape: CapeId;
  };
  readonly equipment: {
    readonly mainHand: MainHandId;
    readonly offHand: OffHandId;
  };
  /** Cores hex minúsculas (#rrggbb), multiplicadas sobre a textura. Branco = original. */
  readonly tints: Readonly<Record<TintRegion, string>>;
  readonly proportions: Readonly<Record<ProportionKey, number>>;
}

const NEUTRAL_TINTS: Record<TintRegion, string> = {
  head: "#ffffff",
  body: "#ffffff",
  arms: "#ffffff",
  legs: "#ffffff",
  headwear: "#ffffff",
  cape: "#ffffff",
};

const NEUTRAL_PROPORTIONS: Record<ProportionKey, number> = { height: 1, build: 1, headSize: 1 };

export const PRESETS: Readonly<Record<BodySource, CharacterAppearance>> = {
  knight: {
    version: 1,
    parts: { head: "knight", body: "knight", arms: "knight", legs: "knight", headwear: "knight_helmet", cape: "knight" },
    equipment: { mainHand: "sword_1h", offHand: "shield_badge" },
    tints: NEUTRAL_TINTS,
    proportions: NEUTRAL_PROPORTIONS,
  },
  mage: {
    version: 1,
    parts: { head: "mage", body: "mage", arms: "mage", legs: "mage", headwear: "mage_hat", cape: "mage" },
    equipment: { mainHand: "staff", offHand: "none" },
    tints: NEUTRAL_TINTS,
    proportions: NEUTRAL_PROPORTIONS,
  },
  barbarian: {
    version: 1,
    parts: { head: "barbarian", body: "barbarian", arms: "barbarian", legs: "barbarian", headwear: "barbarian_hat", cape: "barbarian" },
    equipment: { mainHand: "axe_2h", offHand: "none" },
    tints: NEUTRAL_TINTS,
    proportions: { height: 1.05, build: 1.12, headSize: 1 },
  },
  rogue: {
    version: 1,
    parts: { head: "rogue_hooded", body: "rogue", arms: "rogue", legs: "rogue", headwear: "none", cape: "rogue" },
    equipment: { mainHand: "knife", offHand: "knife_offhand" },
    tints: NEUTRAL_TINTS,
    proportions: { height: 0.97, build: 0.93, headSize: 1 },
  },
};

export const DEFAULT_APPEARANCE: CharacterAppearance = PRESETS.knight;

/** Aplica regras de consistência (ex.: arma de duas mãos libera a mão secundária). */
export function normalizeAppearance(appearance: CharacterAppearance): CharacterAppearance {
  if (isTwoHanded(appearance.equipment.mainHand) && appearance.equipment.offHand !== "none") {
    return { ...appearance, equipment: { ...appearance.equipment, offHand: "none" } };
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

function oneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

const HEADWEAR_IDS = ["none", ...Object.keys(HEADWEAR)] as HeadwearId[];
const CAPE_IDS = ["none", ...Object.keys(CAPES)] as CapeId[];
const MAIN_HAND_IDS = ["none", ...Object.keys(MAIN_HAND)] as MainHandId[];
const OFF_HAND_IDS = ["none", ...Object.keys(OFF_HAND)] as OffHandId[];

export class InvalidAppearanceError extends Error {
  constructor(field: string) {
    super(`Aparência inválida: campo "${field}".`);
    this.name = "InvalidAppearanceError";
  }
}

/**
 * Valida um JSON vindo do banco (ou de qualquer fonte não confiável).
 * Espelha private.is_valid_character_appearance no Postgres.
 */
export function parseAppearance(raw: unknown): CharacterAppearance {
  if (!isRecord(raw) || raw.version !== 1) throw new InvalidAppearanceError("version");
  const { parts, equipment, tints, proportions } = raw;
  if (!isRecord(parts)) throw new InvalidAppearanceError("parts");
  if (!isRecord(equipment)) throw new InvalidAppearanceError("equipment");
  if (!isRecord(tints)) throw new InvalidAppearanceError("tints");
  if (!isRecord(proportions)) throw new InvalidAppearanceError("proportions");

  if (!oneOf(HEAD_SOURCES, parts.head)) throw new InvalidAppearanceError("parts.head");
  if (!oneOf(BODY_SOURCES, parts.body)) throw new InvalidAppearanceError("parts.body");
  if (!oneOf(BODY_SOURCES, parts.arms)) throw new InvalidAppearanceError("parts.arms");
  if (!oneOf(BODY_SOURCES, parts.legs)) throw new InvalidAppearanceError("parts.legs");
  if (!oneOf(HEADWEAR_IDS, parts.headwear)) throw new InvalidAppearanceError("parts.headwear");
  if (!oneOf(CAPE_IDS, parts.cape)) throw new InvalidAppearanceError("parts.cape");
  if (!oneOf(MAIN_HAND_IDS, equipment.mainHand)) throw new InvalidAppearanceError("equipment.mainHand");
  if (!oneOf(OFF_HAND_IDS, equipment.offHand)) throw new InvalidAppearanceError("equipment.offHand");
  if (isTwoHanded(equipment.mainHand) && equipment.offHand !== "none") {
    throw new InvalidAppearanceError("equipment.offHand");
  }

  const parsedTints = {} as Record<TintRegion, string>;
  for (const region of TINT_REGIONS) {
    const value = tints[region];
    const hex = typeof value === "string" ? normalizeHex(value) : null;
    if (!hex) throw new InvalidAppearanceError(`tints.${region}`);
    parsedTints[region] = hex;
  }

  const parsedProportions = {} as Record<ProportionKey, number>;
  for (const key of Object.keys(PROPORTION_LIMITS) as ProportionKey[]) {
    const value = proportions[key];
    const { min, max } = PROPORTION_LIMITS[key];
    if (typeof value !== "number" || value < min || value > max) {
      throw new InvalidAppearanceError(`proportions.${key}`);
    }
    parsedProportions[key] = value;
  }

  return {
    version: 1,
    parts: {
      head: parts.head,
      body: parts.body,
      arms: parts.arms,
      legs: parts.legs,
      headwear: parts.headwear,
      cape: parts.cape,
    },
    equipment: { mainHand: equipment.mainHand, offHand: equipment.offHand },
    tints: parsedTints,
    proportions: parsedProportions,
  };
}

function pick<T>(options: readonly T[]): T {
  const value = options[Math.floor(Math.random() * options.length)];
  if (value === undefined) throw new Error("Lista de opções vazia.");
  return value;
}

function randomTint(): string {
  // Tons claros para não escurecer demais a textura (a tinta é multiplicativa).
  const channel = () => (170 + Math.floor(Math.random() * 86)).toString(16).padStart(2, "0");
  return `#${channel()}${channel()}${channel()}`;
}

function randomBetween(key: ProportionKey): number {
  const { min, max } = PROPORTION_LIMITS[key];
  return clampProportion(key, min + Math.random() * (max - min));
}

export function randomAppearance(): CharacterAppearance {
  const tints = {} as Record<TintRegion, string>;
  for (const region of TINT_REGIONS) tints[region] = Math.random() < 0.5 ? "#ffffff" : randomTint();

  return normalizeAppearance({
    version: 1,
    parts: {
      head: pick(HEAD_SOURCES),
      body: pick(BODY_SOURCES),
      arms: pick(BODY_SOURCES),
      legs: pick(BODY_SOURCES),
      headwear: pick(HEADWEAR_IDS),
      cape: pick(CAPE_IDS),
    },
    equipment: { mainHand: pick(MAIN_HAND_IDS), offHand: pick(OFF_HAND_IDS) },
    tints,
    proportions: {
      height: randomBetween("height"),
      build: randomBetween("build"),
      headSize: randomBetween("headSize"),
    },
  });
}
