// Catálogo de peças do criador de personagem.
// Fontes: KayKit Adventurers 1.0 e Skeletons 1.0 (CC0). Os dois packs compartilham o mesmo
// esqueleto ("Rig"), então qualquer peça combina com qualquer outra.
//
// IMPORTANTE: os ids das opções são persistidos no banco. Ao adicionar/remover opções, atualize
// private.is_valid_character_appearance em uma nova migration (o teste de catálogo compara os dois).

/** Arquivos .glb em public/assets/characters/. */
export const ASSET_SOURCES = [
  "knight",
  "mage",
  "barbarian",
  "rogue",
  "rogue_hooded",
  "skeleton_warrior",
  "skeleton_mage",
  "skeleton_rogue",
  "skeleton_minion",
  "props",
] as const;
export type AssetSource = (typeof ASSET_SOURCES)[number];

export type Bone = "head" | "chest" | "handslot.l" | "handslot.r";

export type MeshPiece =
  | { readonly kind: "skinned"; readonly source: AssetSource; readonly node: string }
  | { readonly kind: "attached"; readonly source: AssetSource; readonly node: string; readonly bone: Bone };

export type OptionGroup = "Humano" | "Morto-vivo" | "Arma de uma mão" | "Arma de duas mãos" | "Escudo" | "Outros";

export interface PartOption {
  readonly label: string;
  readonly group: OptionGroup;
  readonly pieces: readonly MeshPiece[];
  readonly twoHanded?: true;
}

const skinned = (source: AssetSource, node: string): MeshPiece => ({ kind: "skinned", source, node });
const attached = (source: AssetSource, node: string, bone: Bone): MeshPiece => ({ kind: "attached", source, node, bone });

type BodyKey = "knight" | "mage" | "barbarian" | "rogue" | "skeleton_warrior" | "skeleton_mage" | "skeleton_rogue" | "skeleton_minion";

const BODY_PREFIX: Record<BodyKey, string> = {
  knight: "Knight",
  mage: "Mage",
  barbarian: "Barbarian",
  rogue: "Rogue",
  skeleton_warrior: "Skeleton_Warrior",
  skeleton_mage: "Skeleton_Mage",
  skeleton_rogue: "Skeleton_Rogue",
  skeleton_minion: "Skeleton_Minion",
};

const BODY_LABEL: Record<BodyKey, string> = {
  knight: "Cavaleiro",
  mage: "Mago",
  barbarian: "Bárbaro",
  rogue: "Ladino",
  skeleton_warrior: "Esqueleto guerreiro",
  skeleton_mage: "Esqueleto mago",
  skeleton_rogue: "Esqueleto ladino",
  skeleton_minion: "Esqueleto lacaio",
};

const BODY_KEYS = Object.keys(BODY_PREFIX) as BodyKey[];
const groupOf = (key: string): OptionGroup => (key.startsWith("skeleton") ? "Morto-vivo" : "Humano");

function bodyRegion(suffixes: readonly string[]): Record<BodyKey, PartOption> {
  const result = {} as Record<BodyKey, PartOption>;
  for (const key of BODY_KEYS) {
    result[key] = {
      label: BODY_LABEL[key],
      group: groupOf(key),
      pieces: suffixes.map((suffix) => skinned(key, `${BODY_PREFIX[key]}_${suffix}`)),
    };
  }
  return result;
}

export const HEADS = {
  knight: { label: "Cavaleiro", group: "Humano", pieces: [skinned("knight", "Knight_Head")] },
  mage: { label: "Mago", group: "Humano", pieces: [skinned("mage", "Mage_Head")] },
  barbarian: { label: "Bárbaro", group: "Humano", pieces: [skinned("barbarian", "Barbarian_Head")] },
  rogue: { label: "Ladino", group: "Humano", pieces: [skinned("rogue", "Rogue_Head")] },
  rogue_hooded: { label: "Ladino encapuzado", group: "Humano", pieces: [skinned("rogue_hooded", "Rogue_Head_Hooded")] },
  skeleton_warrior: {
    label: "Caveira com elmo",
    group: "Morto-vivo",
    pieces: ["Head", "Jaw", "Eyes"].map((p) => skinned("skeleton_warrior", `Skeleton_Warrior_${p}`)),
  },
  skeleton_mage: {
    label: "Crânio arcano",
    group: "Morto-vivo",
    pieces: ["Skull", "Jaw", "Eyes"].map((p) => skinned("skeleton_mage", `Skeleton_Mage_${p}`)),
  },
  skeleton_rogue: {
    label: "Caveira sorrateira",
    group: "Morto-vivo",
    pieces: ["Head", "Jaw", "Eyes"].map((p) => skinned("skeleton_rogue", `Skeleton_Rogue_${p}`)),
  },
  skeleton_minion: {
    label: "Caveira simples",
    group: "Morto-vivo",
    pieces: ["Head", "Jaw", "Eyes"].map((p) => skinned("skeleton_minion", `Skeleton_Minion_${p}`)),
  },
} as const satisfies Record<string, PartOption>;

export const BODIES = bodyRegion(["Body"]);
export const ARMS = bodyRegion(["ArmLeft", "ArmRight"]);
export const LEGS = bodyRegion(["LegLeft", "LegRight"]);

export const HEADWEAR = {
  knight_helmet: { label: "Elmo de cavaleiro", group: "Humano", pieces: [attached("knight", "Knight_Helmet", "head")] },
  mage_hat: { label: "Chapéu de mago", group: "Humano", pieces: [attached("mage", "Mage_Hat", "head")] },
  barbarian_hat: { label: "Elmo de bárbaro", group: "Humano", pieces: [attached("barbarian", "Barbarian_Hat", "head")] },
  skeleton_warrior_helmet: { label: "Elmo enferrujado", group: "Morto-vivo", pieces: [attached("skeleton_warrior", "Skeleton_Warrior_Helmet", "head")] },
  skeleton_mage_hat: { label: "Chapéu do necromante", group: "Morto-vivo", pieces: [attached("skeleton_mage", "Skeleton_Mage_Hat", "head")] },
  skeleton_rogue_hood: { label: "Capuz rasgado", group: "Morto-vivo", pieces: [attached("skeleton_rogue", "Skeleton_Rogue_Hood", "head")] },
} as const satisfies Record<string, PartOption>;

export const CAPES = {
  knight: { label: "Capa de cavaleiro", group: "Humano", pieces: [attached("knight", "Knight_Cape", "chest")] },
  mage: { label: "Capa de mago", group: "Humano", pieces: [attached("mage", "Mage_Cape", "chest")] },
  barbarian: { label: "Capa de bárbaro", group: "Humano", pieces: [attached("barbarian", "Barbarian_Cape", "chest")] },
  rogue: { label: "Capa de ladino", group: "Humano", pieces: [attached("rogue", "Rogue_Cape", "chest")] },
  skeleton_rogue: { label: "Capa puída", group: "Morto-vivo", pieces: [attached("skeleton_rogue", "Skeleton_Rogue_Cape", "chest")] },
  skeleton_warrior_cloak: { label: "Manto de guerra", group: "Morto-vivo", pieces: [skinned("skeleton_warrior", "Skeleton_Warrior_Cloak")] },
  skeleton_minion_cloak: { label: "Trapos", group: "Morto-vivo", pieces: [skinned("skeleton_minion", "Skeleton_Minion_Cloak")] },
} as const satisfies Record<string, PartOption>;

const R = "handslot.r" as const;
const L = "handslot.l" as const;

export const MAIN_HAND = {
  sword_1h: { label: "Espada", group: "Arma de uma mão", pieces: [attached("knight", "1H_Sword", R)] },
  axe_1h: { label: "Machado", group: "Arma de uma mão", pieces: [attached("barbarian", "1H_Axe", R)] },
  knife: { label: "Faca", group: "Arma de uma mão", pieces: [attached("rogue", "Knife", R)] },
  wand: { label: "Varinha", group: "Arma de uma mão", pieces: [attached("mage", "1H_Wand", R)] },
  crossbow_1h: { label: "Besta de mão", group: "Arma de uma mão", pieces: [attached("rogue", "1H_Crossbow", R)] },
  bone_axe: { label: "Machado de osso", group: "Arma de uma mão", pieces: [attached("props", "Skeleton_Axe", R)] },
  bone_blade: { label: "Lâmina serrilhada", group: "Arma de uma mão", pieces: [attached("props", "Skeleton_Blade", R)] },
  throwable: { label: "Bomba", group: "Outros", pieces: [attached("rogue", "Throwable", R)] },
  mug: { label: "Caneca", group: "Outros", pieces: [attached("barbarian", "Mug", R)] },
  sword_2h: { label: "Montante", group: "Arma de duas mãos", twoHanded: true, pieces: [attached("knight", "2H_Sword", R)] },
  axe_2h: { label: "Machado de guerra", group: "Arma de duas mãos", twoHanded: true, pieces: [attached("barbarian", "2H_Axe", R)] },
  staff: { label: "Cajado", group: "Arma de duas mãos", twoHanded: true, pieces: [attached("mage", "2H_Staff", R)] },
  crossbow_2h: { label: "Besta pesada", group: "Arma de duas mãos", twoHanded: true, pieces: [attached("rogue", "2H_Crossbow", R)] },
  bone_staff: { label: "Cajado de ossos", group: "Arma de duas mãos", twoHanded: true, pieces: [attached("props", "Skeleton_Staff", R)] },
  bone_crossbow: { label: "Besta sombria", group: "Arma de duas mãos", twoHanded: true, pieces: [attached("props", "Skeleton_Crossbow", R)] },
} as const satisfies Record<string, PartOption>;

export const OFF_HAND = {
  sword_offhand: { label: "Espada", group: "Arma de uma mão", pieces: [attached("knight", "1H_Sword_Offhand", L)] },
  axe_offhand: { label: "Machado", group: "Arma de uma mão", pieces: [attached("barbarian", "1H_Axe_Offhand", L)] },
  knife_offhand: { label: "Faca", group: "Arma de uma mão", pieces: [attached("rogue", "Knife_Offhand", L)] },
  shield_badge: { label: "Escudo brasão", group: "Escudo", pieces: [attached("knight", "Badge_Shield", L)] },
  shield_rectangle: { label: "Escudo retangular", group: "Escudo", pieces: [attached("knight", "Rectangle_Shield", L)] },
  shield_round: { label: "Escudo redondo", group: "Escudo", pieces: [attached("knight", "Round_Shield", L)] },
  shield_spike: { label: "Escudo com espinhos", group: "Escudo", pieces: [attached("knight", "Spike_Shield", L)] },
  shield_barbarian: { label: "Escudo bárbaro", group: "Escudo", pieces: [attached("barbarian", "Barbarian_Round_Shield", L)] },
  bone_shield_large_a: { label: "Pavês de ossos", group: "Escudo", pieces: [attached("props", "Skeleton_Shield_Large_A", L)] },
  bone_shield_large_b: { label: "Pavês rachado", group: "Escudo", pieces: [attached("props", "Skeleton_Shield_Large_B", L)] },
  bone_shield_small_a: { label: "Broquel de ossos", group: "Escudo", pieces: [attached("props", "Skeleton_Shield_Small_A", L)] },
  bone_shield_small_b: { label: "Broquel rachado", group: "Escudo", pieces: [attached("props", "Skeleton_Shield_Small_B", L)] },
  spellbook: { label: "Grimório", group: "Outros", pieces: [attached("mage", "Spellbook", L)] },
  spellbook_open: { label: "Grimório aberto", group: "Outros", pieces: [attached("mage", "Spellbook_open", L)] },
} as const satisfies Record<string, PartOption>;

export const NONE_OPTION: PartOption = { label: "Nenhum", group: "Outros", pieces: [] };

export type HeadId = keyof typeof HEADS;
export type BodyId = BodyKey;
export type HeadwearId = keyof typeof HEADWEAR | "none";
export type CapeId = keyof typeof CAPES | "none";
export type MainHandId = keyof typeof MAIN_HAND | "none";
export type OffHandId = keyof typeof OFF_HAND | "none";

/** Slots de peças e o catálogo de cada um. */
export const SLOTS = {
  head: HEADS,
  body: BODIES,
  arms: ARMS,
  legs: LEGS,
  headwear: HEADWEAR,
  cape: CAPES,
  mainHand: MAIN_HAND,
  offHand: OFF_HAND,
} as const;

export type SlotKey = keyof typeof SLOTS;
/** Slots que aceitam "none". */
export const OPTIONAL_SLOTS = ["headwear", "cape", "mainHand", "offHand"] as const satisfies readonly SlotKey[];

export const SLOT_LABELS: Record<SlotKey, string> = {
  head: "Cabeça",
  body: "Tronco",
  arms: "Braços",
  legs: "Pernas",
  headwear: "Chapéu / elmo",
  cape: "Capa",
  mainHand: "Mão principal",
  offHand: "Mão secundária",
};

export function slotOptionIds(slot: SlotKey): string[] {
  const ids = Object.keys(SLOTS[slot]);
  return (OPTIONAL_SLOTS as readonly SlotKey[]).includes(slot) ? ["none", ...ids] : ids;
}

export function partOption(slot: SlotKey, id: string): PartOption {
  if (id === "none") return NONE_OPTION;
  const option = (SLOTS[slot] as Record<string, PartOption>)[id];
  if (!option) throw new Error(`Opção "${id}" inexistente no slot "${slot}".`);
  return option;
}

export function isTwoHanded(id: MainHandId): boolean {
  return id !== "none" && partOption("mainHand", id).twoHanded === true;
}

// --- Cores ------------------------------------------------------------------

/**
 * Células da paleta (grade 8×4) com significado fixo em todas as texturas KayKit.
 * O shader recolore essas células preservando o gradiente; as demais recebem a tinta da região.
 */
export const PALETTE_COLORS = ["skin", "hair", "eyes"] as const;
export type PaletteColor = (typeof PALETTE_COLORS)[number];

export const PALETTE_LABELS: Record<PaletteColor, string> = {
  skin: "Pele",
  hair: "Cabelo e barba",
  eyes: "Olhos",
};

/** Regiões que recebem tinta multiplicada (roupas, armaduras, armas). */
export const TINT_REGIONS = ["head", "body", "arms", "legs", "headwear", "cape", "equipment"] as const;
export type TintRegion = (typeof TINT_REGIONS)[number];

export const TINT_LABELS: Record<TintRegion, string> = {
  head: "Rosto (acessórios)",
  body: "Tronco",
  arms: "Braços",
  legs: "Pernas",
  headwear: "Chapéu / elmo",
  cape: "Capa",
  equipment: "Armas e escudos",
};

export const SWATCHES: Record<PaletteColor | "cloth", readonly string[]> = {
  skin: ["#ffe0c4", "#f6c9a3", "#e8b08a", "#d29872", "#b07850", "#8d5a3b", "#6b4228", "#4a2c1b", "#9fd39a", "#9bb8e0"],
  hair: ["#f4e3b4", "#d8a85b", "#a8642c", "#6e3c1e", "#3b2416", "#151212", "#c9c9c9", "#b4372f", "#5a7fd6", "#8e4fc8"],
  eyes: ["#2b1a10", "#4b6b2e", "#2d5d9e", "#6b8f9e", "#8a5a2b", "#c43b3b", "#e0b33a", "#38d8ff", "#9d5cff", "#f2f2f2"],
  cloth: ["#ffffff", "#f2d58a", "#e6a23c", "#c94f3d", "#9b2f4f", "#7a4fc0", "#3f6fd0", "#3aa7a0", "#5c9e4a", "#8a7b6a", "#5b5b66", "#2a2a33"],
};

// --- Proporções -------------------------------------------------------------

export const PROPORTION_LIMITS = {
  height: { min: 0.85, max: 1.15, label: "Altura" },
  build: { min: 0.85, max: 1.2, label: "Porte físico" },
  headSize: { min: 0.8, max: 1.25, label: "Tamanho da cabeça" },
  arms: { min: 0.85, max: 1.2, label: "Braços" },
  legs: { min: 0.85, max: 1.25, label: "Comprimento das pernas" },
} as const;

export type ProportionKey = keyof typeof PROPORTION_LIMITS;

// --- Animações --------------------------------------------------------------

/** Clipe de idle adequado à arma equipada. */
export function idleClipFor(mainHand: MainHandId): string {
  if (mainHand === "none") return "Unarmed_Idle";
  return isTwoHanded(mainHand) ? "2H_Melee_Idle" : "Idle";
}

export interface PreviewClip {
  readonly clip: string;
  readonly label: string;
  /** Quantas vezes o clipe roda antes de voltar ao idle. */
  readonly repetitions: number;
}

export const PREVIEW_CLIPS: readonly PreviewClip[] = [
  { clip: "Cheer", label: "Comemorar", repetitions: 1 },
  { clip: "Taunt", label: "Provocar", repetitions: 1 },
  { clip: "Walking_A", label: "Andar", repetitions: 3 },
  { clip: "Running_A", label: "Correr", repetitions: 4 },
  { clip: "1H_Melee_Attack_Jump_Chop", label: "Atacar", repetitions: 1 },
  { clip: "Spellcast_Summon", label: "Conjurar", repetitions: 1 },
  { clip: "Block", label: "Defender", repetitions: 1 },
  { clip: "Dodge_Forward", label: "Esquivar", repetitions: 1 },
];
