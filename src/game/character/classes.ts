// Classes jogáveis: definem atributos iniciais e um visual sugerido.
// O visual é só ponto de partida — o jogador pode trocar qualquer peça.
//
// IMPORTANTE: ids, bases e BONUS_POINTS são espelhados em private.class_base_attributes
// e private.is_valid_character_attributes no banco.

import { makeAppearance, type CharacterAppearance } from "./appearance";

export const ATTRIBUTES = ["strength", "dexterity", "constitution", "intelligence", "wisdom"] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export type Attributes = Readonly<Record<Attribute, number>>;

export const ATTRIBUTE_INFO: Record<Attribute, { label: string; short: string; hint: string }> = {
  strength: { label: "Força", short: "FOR", hint: "Dano corpo a corpo e carga." },
  dexterity: { label: "Destreza", short: "DES", hint: "Precisão, esquiva e armas de longo alcance." },
  constitution: { label: "Constituição", short: "CON", hint: "Vida e resistência." },
  intelligence: { label: "Inteligência", short: "INT", hint: "Poder de magias arcanas." },
  wisdom: { label: "Sabedoria", short: "SAB", hint: "Cura, fé e percepção." },
};

/** Pontos livres para distribuir além da base da classe. */
export const BONUS_POINTS = 6;

export const CLASS_IDS = [
  "warrior",
  "barbarian",
  "paladin",
  "rogue",
  "ranger",
  "mage",
  "necromancer",
  "cleric",
  "death_knight",
] as const;
export type ClassId = (typeof CLASS_IDS)[number];

export interface ClassDef {
  readonly name: string;
  readonly role: string;
  readonly description: string;
  readonly base: Attributes;
  readonly preset: CharacterAppearance;
}

const attrs = (strength: number, dexterity: number, constitution: number, intelligence: number, wisdom: number): Attributes => ({
  strength,
  dexterity,
  constitution,
  intelligence,
  wisdom,
});

export const CLASSES: Readonly<Record<ClassId, ClassDef>> = {
  warrior: {
    name: "Guerreiro",
    role: "Linha de frente",
    description: "Disciplinado e resistente, segura a linha com espada e escudo.",
    base: attrs(12, 10, 12, 8, 8),
    preset: makeAppearance({
      head: "knight", body: "knight", arms: "knight", legs: "knight",
      headwear: "knight_helmet", cape: "knight", mainHand: "sword_1h", offHand: "shield_round",
    }),
  },
  barbarian: {
    name: "Bárbaro",
    role: "Dano bruto",
    description: "Fúria em forma de gente. Troca defesa por golpes devastadores.",
    base: attrs(14, 10, 13, 6, 7),
    preset: makeAppearance(
      {
        head: "barbarian", body: "barbarian", arms: "barbarian", legs: "barbarian",
        headwear: "barbarian_hat", cape: "barbarian", mainHand: "axe_2h", offHand: "none",
      },
      { proportions: { height: 1.05, build: 1.12, arms: 1.06 } },
    ),
  },
  paladin: {
    name: "Paladino",
    role: "Tanque sagrado",
    description: "Guerreiro de fé que protege aliados e pune os mortos-vivos.",
    base: attrs(12, 8, 11, 8, 11),
    preset: makeAppearance(
      {
        head: "knight", body: "knight", arms: "knight", legs: "knight",
        headwear: "knight_helmet", cape: "mage", mainHand: "sword_2h", offHand: "none",
      },
      { tints: { cape: "#f2d58a", body: "#fff3d6" }, proportions: { height: 1.04, build: 1.05 } },
    ),
  },
  rogue: {
    name: "Ladino",
    role: "Furtividade",
    description: "Ataca das sombras com duas lâminas e some antes da resposta.",
    base: attrs(8, 14, 10, 10, 8),
    preset: makeAppearance(
      {
        head: "rogue_hooded", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "none", cape: "rogue", mainHand: "knife", offHand: "knife_offhand",
      },
      { proportions: { height: 0.97, build: 0.93 } },
    ),
  },
  ranger: {
    name: "Arqueiro",
    role: "Longo alcance",
    description: "Batedor paciente; derruba ameaças antes que elas se aproximem.",
    base: attrs(9, 14, 10, 8, 9),
    preset: makeAppearance(
      {
        head: "rogue", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "none", cape: "rogue", mainHand: "crossbow_2h", offHand: "none",
      },
      { tints: { body: "#b9d9a4", cape: "#5c9e4a" }, colors: { hair: "#6e3c1e" } },
    ),
  },
  mage: {
    name: "Mago",
    role: "Magia arcana",
    description: "Estudioso dos elementos; frágil, mas com o maior poder de fogo.",
    base: attrs(6, 9, 9, 16, 10),
    preset: makeAppearance({
      head: "mage", body: "mage", arms: "mage", legs: "mage",
      headwear: "mage_hat", cape: "mage", mainHand: "staff", offHand: "none",
    }),
  },
  necromancer: {
    name: "Necromante",
    role: "Invocador",
    description: "Ergue os mortos e drena a vida dos vivos. Os outros que confiem.",
    base: attrs(6, 9, 10, 15, 10),
    preset: makeAppearance(
      {
        head: "mage", body: "skeleton_mage", arms: "skeleton_mage", legs: "skeleton_mage",
        headwear: "skeleton_mage_hat", cape: "mage", mainHand: "bone_staff", offHand: "none",
      },
      { tints: { cape: "#7a4fc0" }, colors: { skin: "#d6cbbb", eyes: "#9d5cff" }, proportions: { build: 0.92 } },
    ),
  },
  cleric: {
    name: "Clérigo",
    role: "Suporte e cura",
    description: "Mantém o grupo de pé com bênçãos — e uma varinha firme quando precisa.",
    base: attrs(9, 8, 11, 9, 13),
    preset: makeAppearance(
      {
        head: "mage", body: "knight", arms: "mage", legs: "knight",
        headwear: "none", cape: "mage", mainHand: "wand", offHand: "spellbook",
      },
      { tints: { cape: "#ffffff", body: "#f2d58a" }, colors: { hair: "#d8a85b" } },
    ),
  },
  death_knight: {
    name: "Cavaleiro da Morte",
    role: "Morto-vivo",
    description: "Um juramento que nem a morte quebrou. Lento para cair, impossível de assustar.",
    base: attrs(13, 9, 13, 7, 8),
    preset: makeAppearance(
      {
        head: "skeleton_warrior", body: "skeleton_warrior", arms: "skeleton_warrior", legs: "skeleton_warrior",
        headwear: "skeleton_warrior_helmet", cape: "skeleton_warrior_cloak", mainHand: "bone_blade", offHand: "bone_shield_large_a",
      },
      { colors: { eyes: "#38d8ff" } },
    ),
  },
};

/** Recursos máximos derivados dos atributos (valores iniciais da ficha). */
export function derivedStats(attributes: Attributes) {
  return {
    health: 40 + attributes.constitution * 6 + attributes.strength * 2,
    mana: 10 + attributes.intelligence * 5 + attributes.wisdom * 3,
    stamina: 30 + attributes.dexterity * 4 + attributes.constitution * 2,
  };
}

export function baseTotal(classId: ClassId): number {
  return ATTRIBUTES.reduce((sum, key) => sum + CLASSES[classId].base[key], 0);
}

export function spentPoints(classId: ClassId, attributes: Attributes): number {
  return ATTRIBUTES.reduce((sum, key) => sum + attributes[key] - CLASSES[classId].base[key], 0);
}

export function isValidAttributes(classId: ClassId, attributes: Attributes): boolean {
  const base = CLASSES[classId].base;
  return (
    ATTRIBUTES.every((key) => Number.isInteger(attributes[key]) && attributes[key] >= base[key] && attributes[key] <= base[key] + BONUS_POINTS) &&
    spentPoints(classId, attributes) <= BONUS_POINTS
  );
}

export function isClassId(value: unknown): value is ClassId {
  return typeof value === "string" && (CLASS_IDS as readonly string[]).includes(value);
}

export function parseAttributes(classId: ClassId, raw: unknown): Attributes {
  if (typeof raw !== "object" || raw === null) throw new Error("Atributos inválidos.");
  const record = raw as Record<string, unknown>;
  const result = {} as Record<Attribute, number>;
  for (const key of ATTRIBUTES) {
    const value = record[key];
    if (typeof value !== "number") throw new Error(`Atributo "${key}" inválido.`);
    result[key] = value;
  }
  if (Object.keys(record).length !== ATTRIBUTES.length || !isValidAttributes(classId, result)) {
    throw new Error("Atributos fora das regras da classe.");
  }
  return result;
}
