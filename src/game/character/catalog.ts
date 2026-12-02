// Catálogo de peças do criador de personagem.
// Fonte: KayKit Adventurers (CC0). Todas as classes compartilham o mesmo esqueleto ("Rig"),
// então qualquer peça pode ser combinada com qualquer outra.
//
// IMPORTANTE: os ids aqui são persistidos no banco. Ao adicionar/remover opções, atualize
// private.is_valid_character_appearance em uma nova migration.

export const BODY_SOURCES = ["knight", "mage", "barbarian", "rogue"] as const;
export const HEAD_SOURCES = [...BODY_SOURCES, "rogue_hooded"] as const;

export type BodySource = (typeof BODY_SOURCES)[number];
export type HeadSource = (typeof HEAD_SOURCES)[number];
/** Arquivo .glb em public/assets/characters/. */
export type AssetSource = HeadSource;

export const ASSET_SOURCES: readonly AssetSource[] = HEAD_SOURCES;

export const SOURCE_LABELS: Record<AssetSource, string> = {
  knight: "Cavaleiro",
  mage: "Mago",
  barbarian: "Bárbaro",
  rogue: "Ladino",
  rogue_hooded: "Ladino (capuz)",
};

/** Regiões do corpo que são malhas com skin (SkinnedMesh) e podem vir de classes diferentes. */
export const BODY_REGIONS = ["head", "body", "arms", "legs"] as const;
export type BodyRegion = (typeof BODY_REGIONS)[number];

/** Regiões que aceitam tinta (cor multiplicada sobre a textura). */
export const TINT_REGIONS = [...BODY_REGIONS, "headwear", "cape"] as const;
export type TintRegion = (typeof TINT_REGIONS)[number];

export const REGION_LABELS: Record<TintRegion, string> = {
  head: "Cabeça",
  body: "Tronco",
  arms: "Braços",
  legs: "Pernas",
  headwear: "Chapéu / elmo",
  cape: "Capa",
};

/** Nomes das malhas com skin dentro de cada .glb, por região. */
export function skinnedMeshNames(source: AssetSource, region: BodyRegion): readonly string[] {
  const prefix = source === "rogue_hooded" ? "Rogue" : capitalize(source);
  switch (region) {
    case "head":
      return [source === "rogue_hooded" ? "Rogue_Head_Hooded" : `${prefix}_Head`];
    case "body":
      return [`${prefix}_Body`];
    case "arms":
      return [`${prefix}_ArmLeft`, `${prefix}_ArmRight`];
    case "legs":
      return [`${prefix}_LegLeft`, `${prefix}_LegRight`];
  }
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Peça rígida presa a um osso (chapéus, capas, armas). */
export interface AttachmentDef {
  readonly label: string;
  readonly source: AssetSource;
  /** Nome do nó da malha no .glb de origem. */
  readonly node: string;
  /** Osso onde a peça é presa no esqueleto base. */
  readonly bone: "head" | "chest" | "handslot.l" | "handslot.r";
}

export const HEADWEAR = {
  knight_helmet: { label: "Elmo de cavaleiro", source: "knight", node: "Knight_Helmet", bone: "head" },
  mage_hat: { label: "Chapéu de mago", source: "mage", node: "Mage_Hat", bone: "head" },
  barbarian_hat: { label: "Elmo de bárbaro", source: "barbarian", node: "Barbarian_Hat", bone: "head" },
} as const satisfies Record<string, AttachmentDef>;

export const CAPES = {
  knight: { label: "Capa de cavaleiro", source: "knight", node: "Knight_Cape", bone: "chest" },
  mage: { label: "Capa de mago", source: "mage", node: "Mage_Cape", bone: "chest" },
  barbarian: { label: "Capa de bárbaro", source: "barbarian", node: "Barbarian_Cape", bone: "chest" },
  rogue: { label: "Capa de ladino", source: "rogue", node: "Rogue_Cape", bone: "chest" },
} as const satisfies Record<string, AttachmentDef>;

interface WeaponDef extends AttachmentDef {
  readonly twoHanded?: true;
}

export const MAIN_HAND = {
  sword_1h: { label: "Espada", source: "knight", node: "1H_Sword", bone: "handslot.r" },
  sword_2h: { label: "Montante", source: "knight", node: "2H_Sword", bone: "handslot.r", twoHanded: true },
  axe_1h: { label: "Machado", source: "barbarian", node: "1H_Axe", bone: "handslot.r" },
  axe_2h: { label: "Machado de guerra", source: "barbarian", node: "2H_Axe", bone: "handslot.r", twoHanded: true },
  mug: { label: "Caneca", source: "barbarian", node: "Mug", bone: "handslot.r" },
  wand: { label: "Varinha", source: "mage", node: "1H_Wand", bone: "handslot.r" },
  staff: { label: "Cajado", source: "mage", node: "2H_Staff", bone: "handslot.r", twoHanded: true },
  knife: { label: "Faca", source: "rogue", node: "Knife", bone: "handslot.r" },
  crossbow_1h: { label: "Besta de mão", source: "rogue", node: "1H_Crossbow", bone: "handslot.r" },
  crossbow_2h: { label: "Besta pesada", source: "rogue", node: "2H_Crossbow", bone: "handslot.r", twoHanded: true },
  throwable: { label: "Bomba", source: "rogue", node: "Throwable", bone: "handslot.r" },
} as const satisfies Record<string, WeaponDef>;

export const OFF_HAND = {
  sword_offhand: { label: "Espada", source: "knight", node: "1H_Sword_Offhand", bone: "handslot.l" },
  axe_offhand: { label: "Machado", source: "barbarian", node: "1H_Axe_Offhand", bone: "handslot.l" },
  knife_offhand: { label: "Faca", source: "rogue", node: "Knife_Offhand", bone: "handslot.l" },
  shield_badge: { label: "Escudo brasão", source: "knight", node: "Badge_Shield", bone: "handslot.l" },
  shield_rectangle: { label: "Escudo retangular", source: "knight", node: "Rectangle_Shield", bone: "handslot.l" },
  shield_round: { label: "Escudo redondo", source: "knight", node: "Round_Shield", bone: "handslot.l" },
  shield_spike: { label: "Escudo com espinhos", source: "knight", node: "Spike_Shield", bone: "handslot.l" },
  shield_barbarian: { label: "Escudo bárbaro", source: "barbarian", node: "Barbarian_Round_Shield", bone: "handslot.l" },
  spellbook: { label: "Grimório", source: "mage", node: "Spellbook", bone: "handslot.l" },
  spellbook_open: { label: "Grimório aberto", source: "mage", node: "Spellbook_open", bone: "handslot.l" },
} as const satisfies Record<string, AttachmentDef>;

export type HeadwearId = keyof typeof HEADWEAR | "none";
export type CapeId = keyof typeof CAPES | "none";
export type MainHandId = keyof typeof MAIN_HAND | "none";
export type OffHandId = keyof typeof OFF_HAND | "none";

export function isTwoHanded(id: MainHandId): boolean {
  if (id === "none") return false;
  const def: WeaponDef = MAIN_HAND[id];
  return def.twoHanded === true;
}

export const PROPORTION_LIMITS = {
  height: { min: 0.85, max: 1.15, label: "Altura" },
  build: { min: 0.85, max: 1.2, label: "Porte físico" },
  headSize: { min: 0.8, max: 1.25, label: "Tamanho da cabeça" },
} as const;

export type ProportionKey = keyof typeof PROPORTION_LIMITS;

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
  { clip: "Walking_A", label: "Andar", repetitions: 3 },
  { clip: "Running_A", label: "Correr", repetitions: 4 },
  { clip: "1H_Melee_Attack_Slice_Diagonal", label: "Atacar", repetitions: 1 },
  { clip: "Spellcast_Shoot", label: "Magia", repetitions: 1 },
  { clip: "Block", label: "Defender", repetitions: 1 },
];
