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

/** Grupos para organizar a escolha de classe (filtros do criador, guia e listas). */
export const CLASS_GROUPS = [
  { id: "martial", label: "Combate" },
  { id: "precision", label: "Precisão" },
  { id: "arcane", label: "Arcano" },
  { id: "divine", label: "Fé e natureza" },
  { id: "undead", label: "Mortos-vivos" },
] as const;
export type ClassGroup = (typeof CLASS_GROUPS)[number]["id"];

// A ordem segue os grupos. Os ids são gravados no banco: nunca renomeie um id existente.
export const CLASS_IDS = [
  "warrior",
  "barbarian",
  "gladiator",
  "guardian",
  "duelist",
  "monk",
  "rogue",
  "ranger",
  "assassin",
  "hunter",
  "corsair",
  "alchemist",
  "mage",
  "necromancer",
  "sorcerer",
  "illusionist",
  "spellblade",
  "warlock",
  "cleric",
  "paladin",
  "druid",
  "shaman",
  "bard",
  "inquisitor",
  "death_knight",
  "lich",
  "wraith",
  "ghoul",
] as const;
export type ClassId = (typeof CLASS_IDS)[number];

export interface ClassDef {
  readonly name: string;
  readonly group: ClassGroup;
  readonly role: string;
  readonly description: string;
  /** Soma sempre 50, cada atributo entre 6 e 16. */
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
  // --- Combate --------------------------------------------------------------------------
  warrior: {
    name: "Guerreiro",
    group: "martial",
    role: "Linha de frente",
    description: "Disciplinado e resistente, segura a linha com espada e escudo.",
    base: attrs(12, 10, 12, 8, 8),
    preset: makeAppearance({
      head: "knight", body: "knight", arms: "knight", legs: "knight",
      headwear: "knight_helmet", cape: "knight", mainHand: "sword_1h", offHand: "shield_round", shoulders: "plate",
    }),
  },
  barbarian: {
    name: "Bárbaro",
    group: "martial",
    role: "Dano bruto",
    description: "Fúria em forma de gente. Troca defesa por golpes devastadores.",
    base: attrs(14, 10, 13, 6, 7),
    preset: makeAppearance(
      {
        head: "barbarian", body: "barbarian", arms: "barbarian", legs: "barbarian",
        headwear: "barbarian_hat", cape: "barbarian", mainHand: "axe_2h", offHand: "none", shoulders: "fur",
      },
      { proportions: { height: 1.05, build: 1.12, arms: 1.06 } },
    ),
  },
  gladiator: {
    name: "Gladiador",
    group: "martial",
    role: "Espetáculo",
    description: "Cresceu na arena: escudo cravejado, golpes de efeito e a plateia a seu favor.",
    base: attrs(13, 11, 12, 6, 8),
    preset: makeAppearance(
      {
        head: "barbarian", body: "barbarian", arms: "barbarian", legs: "knight",
        headwear: "laurel", cape: "none", mainHand: "sword_1h", offHand: "shield_spike", shoulders: "gladiator", waist: "sash",
      },
      { tints: { body: "#c94f3d", legs: "#8a7b6a", headwear: "#f2d58a" }, colors: { hair: "#3b2416" }, proportions: { build: 1.08, arms: 1.05 } },
    ),
  },
  guardian: {
    name: "Guardião",
    group: "martial",
    role: "Protetor",
    description: "Escudo grande e paciência maior ainda. Fica entre o grupo e o perigo.",
    base: attrs(11, 8, 14, 7, 10),
    preset: makeAppearance(
      {
        head: "knight", body: "knight", arms: "knight", legs: "knight",
        headwear: "knight_helmet", cape: "knight", mainHand: "axe_1h", offHand: "shield_rectangle", shoulders: "gold",
      },
      { tints: { cape: "#3f6fd0", body: "#d9e6ff", headwear: "#d9e6ff" }, proportions: { height: 1.05, build: 1.12 } },
    ),
  },
  duelist: {
    name: "Espadachim",
    group: "martial",
    role: "Duelo",
    description: "Duas espadas, passos leves e nenhuma abertura desperdiçada.",
    base: attrs(9, 15, 10, 9, 7),
    preset: makeAppearance(
      {
        head: "rogue", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "wide_hat", cape: "rogue", mainHand: "sword_1h", offHand: "sword_offhand", face: "earrings",
      },
      { tints: { body: "#9b2f4f", cape: "#2a2a33", legs: "#2a2a33" }, colors: { hair: "#151212" }, proportions: { height: 1.03, build: 0.94 } },
    ),
  },
  monk: {
    name: "Monge",
    group: "martial",
    role: "Mãos vazias",
    description: "Treinou o corpo até virar arma. Rápido, difícil de acertar e de derrubar.",
    base: attrs(9, 13, 10, 7, 11),
    preset: makeAppearance(
      {
        head: "barbarian", body: "rogue", arms: "barbarian", legs: "rogue",
        headwear: "none", cape: "none", mainHand: "none", offHand: "none", waist: "sash",
      },
      { tints: { body: "#e6a23c", legs: "#e6a23c" }, colors: { hair: "#151212" }, proportions: { build: 0.95 } },
    ),
  },

  // --- Precisão -------------------------------------------------------------------------
  rogue: {
    name: "Ladino",
    group: "precision",
    role: "Furtividade",
    description: "Ataca das sombras com duas lâminas e some antes da resposta.",
    base: attrs(8, 14, 10, 10, 8),
    preset: makeAppearance(
      {
        head: "rogue_hooded", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "none", cape: "rogue", mainHand: "knife", offHand: "knife_offhand", face: "mask", waist: "pouches",
      },
      { proportions: { height: 0.97, build: 0.93 } },
    ),
  },
  ranger: {
    name: "Arqueiro",
    group: "precision",
    role: "Longo alcance",
    description: "Batedor paciente; derruba ameaças antes que elas se aproximem.",
    base: attrs(9, 14, 10, 8, 9),
    preset: makeAppearance(
      {
        head: "rogue", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "none", cape: "rogue", mainHand: "crossbow_2h", offHand: "none", horns: "elf_ears", back: "quiver",
      },
      { tints: { body: "#b9d9a4", cape: "#5c9e4a" }, colors: { hair: "#6e3c1e" } },
    ),
  },
  assassin: {
    name: "Assassino",
    group: "precision",
    role: "Golpe fatal",
    description: "Espera o momento certo e acaba a luta num golpe só.",
    base: attrs(8, 16, 9, 10, 7),
    preset: makeAppearance(
      {
        head: "rogue_hooded", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "none", cape: "rogue", mainHand: "knife", offHand: "knife_offhand", face: "mask", waist: "knives",
      },
      { tints: { head: "#2a2a33", body: "#2a2a33", arms: "#5b5b66", legs: "#2a2a33", cape: "#2a2a33" }, colors: { eyes: "#c43b3b" }, proportions: { height: 1.02, build: 0.9 } },
    ),
  },
  hunter: {
    name: "Caçador",
    group: "precision",
    role: "Rastreador",
    description: "Lê pegadas, arma laços e marca a presa antes de disparar.",
    base: attrs(10, 14, 11, 6, 9),
    preset: makeAppearance(
      {
        head: "barbarian", body: "rogue", arms: "rogue", legs: "barbarian",
        headwear: "none", cape: "barbarian", mainHand: "crossbow_1h", offHand: "knife_offhand", shoulders: "leather", back: "quiver",
      },
      { tints: { body: "#8a7b6a", cape: "#a8642c" }, colors: { hair: "#6e3c1e" } },
    ),
  },
  corsair: {
    name: "Corsário",
    group: "precision",
    role: "Lâmina e pólvora",
    description: "Sabre na mão, bomba no cinto e um truque sujo para cada briga.",
    base: attrs(11, 13, 11, 8, 7),
    preset: makeAppearance(
      {
        head: "barbarian", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "tricorn", cape: "rogue", mainHand: "sword_1h", offHand: "knife_offhand", face: "eyepatch", waist: "bombs",
      },
      { tints: { body: "#3f6fd0", cape: "#c94f3d", legs: "#2a2a33" }, colors: { hair: "#b4372f" } },
    ),
  },
  alchemist: {
    name: "Alquimista",
    group: "precision",
    role: "Frascos e reações",
    description: "Ácido, fogo engarrafado e elixires: a química resolve o que a espada não alcança.",
    base: attrs(7, 12, 10, 14, 7),
    preset: makeAppearance(
      {
        head: "mage", body: "mage", arms: "rogue", legs: "rogue",
        headwear: "none", cape: "none", mainHand: "throwable", offHand: "spellbook_open", face: "goggles", back: "backpack", waist: "potions",
      },
      { tints: { body: "#3aa7a0", arms: "#8a7b6a", legs: "#5b5b66" }, colors: { hair: "#c9c9c9" }, proportions: { headSize: 1.05 } },
    ),
  },

  // --- Arcano ---------------------------------------------------------------------------
  mage: {
    name: "Mago",
    group: "arcane",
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
    group: "arcane",
    role: "Invocador",
    description: "Ergue os mortos e drena a vida dos vivos. Os outros que confiem.",
    base: attrs(6, 9, 10, 15, 10),
    preset: makeAppearance(
      {
        head: "mage", body: "skeleton_mage", arms: "skeleton_mage", legs: "skeleton_mage",
        headwear: "skeleton_mage_hat", cape: "mage", mainHand: "bone_staff", offHand: "none", shoulders: "bone",
      },
      { tints: { cape: "#7a4fc0" }, colors: { skin: "#d6cbbb", eyes: "#9d5cff" }, proportions: { build: 0.92 } },
    ),
  },
  sorcerer: {
    name: "Feiticeiro",
    group: "arcane",
    role: "Tempestade",
    description: "A magia nasceu com ele e sai em relâmpagos, nem sempre quando deveria.",
    base: attrs(6, 10, 10, 16, 8),
    preset: makeAppearance(
      {
        head: "mage", body: "mage", arms: "mage", legs: "mage",
        headwear: "mage_hat", cape: "mage", mainHand: "wand", offHand: "spellbook",
      },
      { tints: { body: "#3f6fd0", cape: "#3f6fd0", headwear: "#3f6fd0" }, colors: { hair: "#5a7fd6", eyes: "#38d8ff" } },
    ),
  },
  illusionist: {
    name: "Ilusionista",
    group: "arcane",
    role: "Controle",
    description: "Confunde, atrasa e engana. O inimigo nunca sabe qual de você é o verdadeiro.",
    base: attrs(6, 11, 9, 15, 9),
    preset: makeAppearance(
      {
        head: "mage", body: "mage", arms: "mage", legs: "mage",
        headwear: "none", cape: "mage", mainHand: "wand", offHand: "spellbook_open", face: "monocle",
      },
      { tints: { body: "#7a4fc0", cape: "#3aa7a0", legs: "#7a4fc0" }, colors: { hair: "#8e4fc8", eyes: "#9d5cff" }, proportions: { build: 0.94 } },
    ),
  },
  spellblade: {
    name: "Cavaleiro Arcano",
    group: "arcane",
    role: "Aço e magia",
    description: "Encanta a própria lâmina e protege-se com runas: luta de perto e conjura no meio da briga.",
    base: attrs(11, 10, 11, 12, 6),
    preset: makeAppearance(
      {
        head: "knight", body: "knight", arms: "mage", legs: "knight",
        headwear: "none", cape: "mage", mainHand: "sword_1h", offHand: "spellbook", shoulders: "plate",
      },
      { tints: { cape: "#7a4fc0", body: "#d9e6ff", equipment: "#c9b8ff" }, colors: { hair: "#3b2416", eyes: "#9d5cff" } },
    ),
  },
  warlock: {
    name: "Bruxo",
    group: "arcane",
    role: "Pacto sombrio",
    description: "Trocou um pouco da própria vida por poder. Amaldiçoa e cobra caro.",
    base: attrs(7, 9, 11, 14, 9),
    preset: makeAppearance(
      {
        head: "mage", body: "mage", arms: "mage", legs: "mage",
        headwear: "none", cape: "rogue", mainHand: "wand", offHand: "spellbook_open", horns: "demon",
      },
      { tints: { body: "#2a2a33", cape: "#9b2f4f", legs: "#2a2a33" }, colors: { eyes: "#c43b3b", hair: "#151212" } },
    ),
  },

  // --- Fé e natureza --------------------------------------------------------------------
  cleric: {
    name: "Clérigo",
    group: "divine",
    role: "Suporte e cura",
    description: "Mantém o grupo de pé com bênçãos — e uma varinha firme quando precisa.",
    base: attrs(9, 8, 11, 9, 13),
    preset: makeAppearance(
      {
        head: "mage", body: "knight", arms: "mage", legs: "knight",
        headwear: "none", cape: "mage", mainHand: "wand", offHand: "spellbook", horns: "halo",
      },
      { tints: { cape: "#ffffff", body: "#f2d58a" }, colors: { hair: "#d8a85b" } },
    ),
  },
  paladin: {
    name: "Paladino",
    group: "divine",
    role: "Tanque sagrado",
    description: "Guerreiro de fé que protege aliados e pune os mortos-vivos.",
    base: attrs(12, 8, 11, 8, 11),
    preset: makeAppearance(
      {
        head: "knight", body: "knight", arms: "knight", legs: "knight",
        headwear: "knight_helmet", cape: "mage", mainHand: "sword_2h", offHand: "none", shoulders: "gold",
      },
      { tints: { cape: "#f2d58a", body: "#fff3d6" }, proportions: { height: 1.04, build: 1.05 } },
    ),
  },
  druid: {
    name: "Druida",
    group: "divine",
    role: "Natureza",
    description: "Fala com raízes e espinhos. Prende inimigos no chão e faz aliados brotarem de novo.",
    base: attrs(8, 9, 11, 8, 14),
    preset: makeAppearance(
      {
        head: "barbarian", body: "mage", arms: "barbarian", legs: "mage",
        headwear: "none", cape: "barbarian", mainHand: "staff", offHand: "none", horns: "antlers", shoulders: "fur",
      },
      { tints: { body: "#5c9e4a", legs: "#5c9e4a", cape: "#8a7b6a", equipment: "#b9d9a4" }, colors: { hair: "#a8642c", eyes: "#4b6b2e" } },
    ),
  },
  shaman: {
    name: "Xamã",
    group: "divine",
    role: "Espíritos",
    description: "Chama os ancestrais: raios para os inimigos, totens de cura para o grupo.",
    base: attrs(10, 8, 11, 8, 13),
    preset: makeAppearance(
      {
        head: "barbarian", body: "barbarian", arms: "barbarian", legs: "mage",
        headwear: "barbarian_hat", cape: "mage", mainHand: "staff", offHand: "none", face: "earrings", shoulders: "bone",
      },
      { tints: { cape: "#3aa7a0", legs: "#8a7b6a", equipment: "#9fe3dc" }, colors: { hair: "#c9c9c9", eyes: "#38d8ff" } },
    ),
  },
  bard: {
    name: "Bardo",
    group: "divine",
    role: "Inspiração",
    description: "Uma canção para animar o grupo, uma palavra afiada para o inimigo.",
    base: attrs(7, 13, 9, 10, 11),
    preset: makeAppearance(
      {
        head: "rogue", body: "rogue", arms: "rogue", legs: "rogue",
        headwear: "hunter_hat", cape: "rogue", mainHand: "sword_1h", offHand: "spellbook_open", waist: "mug",
      },
      { tints: { body: "#e6a23c", cape: "#9b2f4f" }, colors: { hair: "#d8a85b" }, proportions: { build: 0.95 } },
    ),
  },
  inquisitor: {
    name: "Inquisidor",
    group: "divine",
    role: "Caçador de hereges",
    description: "Besta carregada e fé inflexível. Julga rápido e pune com fogo sagrado.",
    base: attrs(10, 11, 10, 8, 11),
    preset: makeAppearance(
      {
        head: "rogue_hooded", body: "knight", arms: "knight", legs: "knight",
        headwear: "none", cape: "rogue", mainHand: "crossbow_1h", offHand: "sword_offhand", shoulders: "leather", waist: "sword",
      },
      { tints: { head: "#2a2a33", body: "#5b5b66", cape: "#9b2f4f", equipment: "#f2d58a" }, colors: { eyes: "#e0b33a" } },
    ),
  },

  // --- Mortos-vivos ---------------------------------------------------------------------
  death_knight: {
    name: "Cavaleiro da Morte",
    group: "undead",
    role: "Morto-vivo",
    description: "Um juramento que nem a morte quebrou. Lento para cair, impossível de assustar.",
    base: attrs(13, 9, 13, 7, 8),
    preset: makeAppearance(
      {
        head: "skeleton_warrior", body: "skeleton_warrior", arms: "skeleton_warrior", legs: "skeleton_warrior",
        headwear: "skeleton_warrior_helmet", cape: "skeleton_warrior_cloak", mainHand: "bone_blade", offHand: "bone_shield_large_a", shoulders: "spiked",
      },
      { colors: { eyes: "#38d8ff" } },
    ),
  },
  lich: {
    name: "Lich",
    group: "undead",
    role: "Gelo e morte",
    description: "Um mago que se recusou a morrer. Congela, drena e não se impressiona com nada.",
    base: attrs(6, 8, 10, 16, 10),
    preset: makeAppearance(
      {
        head: "skeleton_mage", body: "skeleton_mage", arms: "skeleton_mage", legs: "skeleton_mage",
        headwear: "dark_crown", cape: "mage", mainHand: "bone_staff", offHand: "none", shoulders: "bone",
      },
      { tints: { cape: "#3aa7a0" }, colors: { eyes: "#38d8ff" }, proportions: { height: 1.05, build: 0.9 } },
    ),
  },
  wraith: {
    name: "Espectro",
    group: "undead",
    role: "Assombração",
    description: "Rápido como um arrepio. Lâmina fria, grito que tira a força e corpo difícil de tocar.",
    base: attrs(8, 15, 9, 9, 9),
    preset: makeAppearance(
      {
        head: "skeleton_rogue", body: "skeleton_rogue", arms: "skeleton_rogue", legs: "skeleton_rogue",
        headwear: "skeleton_rogue_hood", cape: "skeleton_rogue", mainHand: "bone_blade", offHand: "knife_offhand",
      },
      { tints: { cape: "#5b5b66", headwear: "#5b5b66" }, colors: { eyes: "#9be37f" }, proportions: { build: 0.9 } },
    ),
  },
  ghoul: {
    name: "Carniçal",
    group: "undead",
    role: "Fome",
    description: "Garras, dentes e uma fome que cura. Quanto mais morde, mais aguenta.",
    base: attrs(13, 12, 13, 6, 6),
    preset: makeAppearance(
      {
        head: "skeleton_minion", body: "skeleton_minion", arms: "skeleton_minion", legs: "skeleton_minion",
        headwear: "none", cape: "skeleton_minion_cloak", mainHand: "none", offHand: "none",
      },
      { colors: { eyes: "#e0b33a" }, proportions: { height: 0.92, build: 1.08, arms: 1.12 } },
    ),
  },
};

/** Classes de um grupo, na ordem de CLASS_IDS. */
export function classesInGroup(group: ClassGroup): ClassId[] {
  return CLASS_IDS.filter((id) => CLASSES[id].group === group);
}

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
