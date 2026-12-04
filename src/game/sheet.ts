// Ficha do personagem: identidade, progressão, recursos, habilidades de combate, inventário.
// Habilidades seguem o modelo do REALMS (teste, dano, crítico, cura, condição, custo, alcance),
// adaptadas aos atributos e recursos deste jogo (Vida, Mana, Vigor) e ao catálogo de condições.

import { derivedStats, type Attributes, type ClassId } from "./character/classes";
import { STATUSES, isStatusId, type StatusId } from "./status";

export const ABILITY_KINDS = [
  { id: "attack", label: "Ataque" },
  { id: "active", label: "Ativa" },
  { id: "spell", label: "Magia" },
  { id: "reaction", label: "Reação" },
  { id: "passive", label: "Passiva" },
] as const;
export type AbilityKind = (typeof ABILITY_KINDS)[number]["id"];

export const ABILITY_EFFECTS = [
  { id: "damage", label: "Dano" },
  { id: "healing", label: "Cura" },
  { id: "buff", label: "Bônus / proteção" },
  { id: "debuff", label: "Condição negativa" },
  { id: "cleanse", label: "Purificar (remove condições negativas)" },
  { id: "utility", label: "Utilidade" },
] as const;
export type AbilityEffect = (typeof ABILITY_EFFECTS)[number]["id"];

export const ACTION_COSTS = ["padrão", "movimento", "bônus", "reação", "livre", "completa"] as const;
export type ActionCost = (typeof ACTION_COSTS)[number];

export const TARGETS = [
  { id: "single", label: "Um alvo" },
  { id: "area", label: "Área" },
  { id: "self", label: "Si mesmo" },
  { id: "allies", label: "Aliados próximos" },
] as const;
export type AbilityTarget = (typeof TARGETS)[number]["id"];

export const RESOURCES = [
  { id: "none", label: "Sem custo" },
  { id: "mana", label: "Mana" },
  { id: "stamina", label: "Vigor" },
  { id: "health", label: "Vida" },
] as const;
export type ResourceKind = (typeof RESOURCES)[number]["id"];

// --- Tipos de dano e afinidades ------------------------------------------------------

export const DAMAGE_TYPES = [
  { id: "slashing", label: "Corte" },
  { id: "piercing", label: "Perfuração" },
  { id: "bludgeoning", label: "Impacto" },
  { id: "fire", label: "Fogo" },
  { id: "cold", label: "Gelo" },
  { id: "lightning", label: "Raio" },
  { id: "poison", label: "Veneno" },
  { id: "necrotic", label: "Necrótico" },
  { id: "radiant", label: "Sagrado" },
  { id: "arcane", label: "Arcano" },
] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number]["id"];
export const DAMAGE_TYPE_IDS: readonly DamageType[] = DAMAGE_TYPES.map((d) => d.id);
export const DAMAGE_LABEL = Object.fromEntries(DAMAGE_TYPES.map((d) => [d.id, d.label])) as Readonly<Record<DamageType, string>>;

export const AFFINITIES = [
  { id: "normal", label: "Normal" },
  { id: "resistant", label: "Resistente" },
  { id: "weak", label: "Fraqueza" },
  { id: "immune", label: "Imune" },
] as const;
export type Affinity = (typeof AFFINITIES)[number]["id"];
/** Resistente toma metade, fraqueza toma 50% a mais, imune não toma dano daquele tipo. */
export const AFFINITY_MULTIPLIER: Readonly<Record<Affinity, number>> = { normal: 1, resistant: 0.5, weak: 1.5, immune: 0 };
/** Só os tipos diferentes de "normal" são gravados. */
export type Affinities = Readonly<Partial<Record<DamageType, Exclude<Affinity, "normal">>>>;

export function affinityFor(affinities: Affinities, type: DamageType): Affinity {
  return affinities[type] ?? "normal";
}

// --- Equipamentos --------------------------------------------------------------------

export const EQUIP_SLOTS = [
  { id: "mainHand", label: "Arma", limit: 1 },
  { id: "offHand", label: "Mão secundária", limit: 1 },
  { id: "body", label: "Armadura", limit: 1 },
  { id: "head", label: "Cabeça", limit: 1 },
  { id: "accessory", label: "Acessório", limit: 2 },
] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number]["id"];

export interface ItemBonuses {
  readonly defense: number;
  readonly armor: number;
  /** Soma nos testes de habilidades de ataque. */
  readonly attack: number;
  /** Soma no dano de habilidades de ataque. */
  readonly damage: number;
  readonly health: number;
  readonly mana: number;
  readonly stamina: number;
}

export const BONUS_FIELDS: ReadonlyArray<{ readonly id: keyof ItemBonuses; readonly label: string; readonly min: number; readonly max: number }> = [
  { id: "defense", label: "Defesa", min: -20, max: 20 },
  { id: "armor", label: "Armadura", min: -20, max: 20 },
  { id: "attack", label: "Acerto", min: -20, max: 20 },
  { id: "damage", label: "Dano", min: -20, max: 20 },
  { id: "health", label: "Vida máx.", min: -200, max: 500 },
  { id: "mana", label: "Mana máx.", min: -200, max: 500 },
  { id: "stamina", label: "Vigor máx.", min: -200, max: 500 },
];

export const NO_BONUSES: ItemBonuses = { defense: 0, armor: 0, attack: 0, damage: 0, health: 0, mana: 0, stamina: 0 };

export interface Ability {
  readonly id: string;
  readonly name: string;
  readonly kind: AbilityKind;
  readonly effect: AbilityEffect;
  /** Rolagem de acerto/teste (ex.: 1d20+FOR). Vazio = acerto automático. */
  readonly testFormula: string;
  /** Dano ou cura, conforme `effect`. */
  readonly powerFormula: string;
  /** Dano extra no acerto crítico. */
  readonly criticalFormula: string;
  /** Tipo do dano causado (resistências e fraquezas do alvo). */
  readonly damageType: DamageType;
  /** Condição do catálogo aplicada ao acertar (ou em si/aliados, para bônus). */
  readonly statusId: StatusId | "none";
  /** Potência da condição (dano por turno, bônus...). Vazio = padrão do catálogo. */
  readonly statusPotency: string;
  /** Texto livre extra (legado / condições narrativas). */
  readonly condition: string;
  readonly conditionTurns: number;
  readonly resource: ResourceKind;
  readonly cost: number;
  readonly actionCost: ActionCost;
  readonly range: string;
  readonly target: AbilityTarget;
  /** Turnos de recarga após o uso (0 = sem recarga). */
  readonly cooldown: number;
  readonly description: string;
}

export const ITEM_KINDS = [
  { id: "consumable", label: "Consumível" },
  { id: "equipment", label: "Equipamento" },
  { id: "material", label: "Material" },
  { id: "misc", label: "Outro" },
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number]["id"];

export const ITEM_EFFECTS = [
  { id: "none", label: "Nenhum" },
  { id: "heal", label: "Recupera vida" },
  { id: "mana", label: "Recupera mana" },
  { id: "stamina", label: "Recupera vigor" },
  { id: "cure", label: "Cura condição" },
  { id: "buff", label: "Aplica condição em si" },
  { id: "damage", label: "Causa dano (arremessável)" },
] as const;
export type ItemEffect = (typeof ITEM_EFFECTS)[number]["id"];

export interface InventoryItem {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly notes: string;
  readonly kind: ItemKind;
  readonly effect: ItemEffect;
  /** Quanto recupera ou causa (ex.: 2d4+2). */
  readonly formula: string;
  /** Condição curada (cure; "none" = todas as negativas) ou aplicada (buff/damage). */
  readonly statusId: StatusId | "none";
  readonly statusTurns: number;
  /** Tipo de dano do arremessável. */
  readonly damageType: DamageType;
  /** Equipamento: onde é usado, se está equipado, o que soma e a resistência que concede. */
  readonly slot: EquipSlot;
  readonly equipped: boolean;
  readonly bonuses: ItemBonuses;
  readonly resistance: DamageType | "none";
}

export interface Resource {
  readonly current: number;
  readonly max: number;
}

export interface CharacterSheet {
  readonly version: 1;
  readonly identity: {
    readonly ancestry: string;
    readonly origin: string;
    readonly age: string;
    readonly alignment: string;
    readonly deity: string;
    readonly backstory: string;
    readonly personality: string;
  };
  readonly progression: { readonly level: number; readonly xp: number };
  readonly resources: { readonly health: Resource; readonly mana: Resource; readonly stamina: Resource };
  readonly combat: {
    readonly defense: number;
    /** Redução fixa de dano recebido (armadura). */
    readonly armor: number;
    readonly initiative: string;
    readonly speed: string;
    /** Anotações livres sobre resistências (o efeito mecânico está em `affinities`). */
    readonly resistances: string;
    /** Resistência, fraqueza ou imunidade por tipo de dano. */
    readonly affinities: Affinities;
    /** Condições às quais o personagem é imune. */
    readonly immunities: readonly StatusId[];
  };
  readonly abilities: readonly Ability[];
  readonly inventory: readonly InventoryItem[];
  readonly gold: number;
  readonly notes: string;
}

export const LIMITS = { abilities: 40, inventory: 100, text: 2000, shortText: 80 } as const;

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function blankAbility(kind: AbilityKind = "active"): Ability {
  return {
    id: newId("ab"),
    name: "",
    kind,
    effect: kind === "attack" ? "damage" : "utility",
    testFormula: kind === "attack" ? "1d20+FOR" : "",
    powerFormula: kind === "attack" ? "1d8+FOR" : "",
    criticalFormula: "",
    damageType: kind === "spell" ? "arcane" : "slashing",
    statusId: "none",
    statusPotency: "",
    condition: "",
    conditionTurns: 0,
    resource: "none",
    cost: 0,
    actionCost: kind === "reaction" ? "reação" : "padrão",
    range: kind === "attack" ? "Corpo a corpo" : "",
    target: "single",
    cooldown: 0,
    description: "",
  };
}

export function blankItem(): InventoryItem {
  return {
    id: newId("it"),
    name: "",
    quantity: 1,
    notes: "",
    kind: "misc",
    effect: "none",
    formula: "",
    statusId: "none",
    statusTurns: 0,
    damageType: "bludgeoning",
    slot: "body",
    equipped: false,
    bonuses: NO_BONUSES,
    resistance: "none",
  };
}

/** Nome exibido da condição de uma habilidade (catálogo ou texto livre). */
export function abilityStatusLabel(ability: Pick<Ability, "statusId" | "condition">): string {
  return ability.statusId !== "none" ? STATUSES[ability.statusId].label : ability.condition;
}

const ability = (partial: Partial<Ability> & Pick<Ability, "name" | "kind">): Ability => ({ ...blankAbility(partial.kind), ...partial, id: newId("ab") });
const item = (partial: Partial<InventoryItem> & Pick<InventoryItem, "name">): InventoryItem => ({ ...blankItem(), ...partial, id: newId("it") });

/** Habilidades iniciais sugeridas por classe. */
export const STARTER_ABILITIES: Readonly<Record<ClassId, () => Ability[]>> = {
  warrior: () => [
    ability({ name: "Golpe de espada", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", criticalFormula: "1d8" }),
    ability({ name: "Golpe atordoante", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+FOR", powerFormula: "1d6+FOR", statusId: "stunned", conditionTurns: 1, resource: "stamina", cost: 10, cooldown: 3 }),
    ability({ name: "Erguer escudo", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "3", conditionTurns: 2, resource: "stamina", cost: 5, target: "self" }),
  ],
  barbarian: () => [
    ability({ name: "Machadada brutal", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d12+FOR", criticalFormula: "2d6" }),
    ability({ name: "Corte profundo", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", statusId: "bleeding", statusPotency: "1d6", conditionTurns: 3, resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Fúria", kind: "active", effect: "buff", statusId: "enraged", statusPotency: "-30", conditionTurns: 4, resource: "stamina", cost: 10, target: "self", actionCost: "bônus", cooldown: 5 }),
  ],
  paladin: () => [
    ability({ name: "Golpe sagrado", kind: "attack", damageType: "radiant", testFormula: "1d20+FOR", powerFormula: "2d6+SAB", criticalFormula: "1d8", resource: "mana", cost: 5 }),
    ability({ name: "Imposição de mãos", kind: "active", effect: "healing", powerFormula: "2d8+SAB", resource: "mana", cost: 8, range: "Toque", target: "single" }),
    ability({ name: "Escudo da fé", kind: "spell", effect: "buff", statusId: "shielded", statusPotency: "2d6+SAB", conditionTurns: 4, resource: "mana", cost: 8, target: "allies", cooldown: 4 }),
  ],
  rogue: () => [
    ability({ name: "Punhalada", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "1d6+DES", criticalFormula: "2d6" }),
    ability({ name: "Lâmina envenenada", kind: "attack", damageType: "poison", testFormula: "1d20+DES", powerFormula: "1d4+DES", statusId: "poisoned", statusPotency: "1d4+1", conditionTurns: 4, resource: "stamina", cost: 6, cooldown: 2 }),
    ability({ name: "Esquiva", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "4", conditionTurns: 1, target: "self", cooldown: 2 }),
  ],
  ranger: () => [
    ability({ name: "Disparo certeiro", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "1d10+DES", criticalFormula: "1d10", range: "Longo" }),
    ability({ name: "Flecha incendiária", kind: "attack", damageType: "fire", testFormula: "1d20+DES", powerFormula: "1d6", statusId: "burning", conditionTurns: 3, range: "Longo", resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Chuva de virotes", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "2d6", range: "Longo", target: "area", resource: "stamina", cost: 10, cooldown: 3 }),
  ],
  mage: () => [
    ability({ name: "Bola de fogo", kind: "spell", effect: "damage", damageType: "fire", testFormula: "1d20+INT", powerFormula: "3d6+INT", criticalFormula: "2d6", statusId: "burning", conditionTurns: 2, resource: "mana", cost: 10, range: "Longo", target: "area" }),
    ability({ name: "Raio de gelo", kind: "spell", effect: "damage", damageType: "cold", testFormula: "1d20+INT", powerFormula: "1d8+INT", statusId: "slowed", conditionTurns: 2, resource: "mana", cost: 5, range: "Médio" }),
    ability({ name: "Escudo arcano", kind: "reaction", effect: "buff", statusId: "shielded", statusPotency: "3d6", conditionTurns: 2, resource: "mana", cost: 6, target: "self" }),
    ability({ name: "Pressa", kind: "spell", effect: "buff", statusId: "hasted", conditionTurns: 4, resource: "mana", cost: 8, target: "allies", cooldown: 5 }),
  ],
  necromancer: () => [
    ability({ name: "Toque necrótico", kind: "spell", effect: "damage", damageType: "necrotic", testFormula: "1d20+INT", powerFormula: "2d6+INT", statusId: "weakened", conditionTurns: 2, resource: "mana", cost: 5, range: "Toque" }),
    ability({ name: "Praga", kind: "spell", effect: "debuff", testFormula: "1d20+INT", statusId: "poisoned", statusPotency: "1d6", conditionTurns: 4, target: "area", resource: "mana", cost: 10, range: "Médio", cooldown: 3 }),
    ability({ name: "Drenar vida", kind: "spell", effect: "damage", damageType: "necrotic", testFormula: "1d20+INT", powerFormula: "1d10", resource: "health", cost: 4, range: "Médio", description: "Recupera vida igual à metade do dano causado." }),
  ],
  gladiator: () => [
    ability({ name: "Golpe de gládio", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", criticalFormula: "1d8" }),
    ability({ name: "Pancada de escudo", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+FOR", powerFormula: "1d4+FOR", statusId: "stunned", conditionTurns: 1, resource: "stamina", cost: 8, cooldown: 3 }),
    ability({ name: "Provocar a plateia", kind: "active", effect: "buff", statusId: "enraged", statusPotency: "-25", conditionTurns: 3, resource: "stamina", cost: 6, target: "self", actionCost: "bônus", cooldown: 4, description: "Causa mais dano por alguns turnos." }),
    ability({ name: "Aparar", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "3", conditionTurns: 1, target: "self", cooldown: 2 }),
  ],
  guardian: () => [
    ability({ name: "Machadada firme", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d8+FOR" }),
    ability({ name: "Golpe de escudo", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+FOR", powerFormula: "1d6+CON", statusId: "weakened", statusPotency: "25", conditionTurns: 2, resource: "stamina", cost: 6, cooldown: 2 }),
    ability({ name: "Muralha de escudos", kind: "active", effect: "buff", statusId: "protected", statusPotency: "3", conditionTurns: 3, resource: "stamina", cost: 10, target: "allies", cooldown: 4, description: "Você e os aliados próximos ganham defesa." }),
    ability({ name: "Interpor-se", kind: "reaction", effect: "buff", statusId: "shielded", statusPotency: "2d6+CON", conditionTurns: 2, resource: "stamina", cost: 6, target: "single", range: "Curto", description: "Escudo em você ou no aliado selecionado." }),
  ],
  duelist: () => [
    ability({ name: "Estocada", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "1d8+DES", criticalFormula: "2d8" }),
    ability({ name: "Corte em cruz", kind: "attack", damageType: "slashing", testFormula: "1d20+DES", powerFormula: "2d6+DES", statusId: "bleeding", statusPotency: "1d4", conditionTurns: 2, resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Dança das lâminas", kind: "attack", damageType: "slashing", testFormula: "1d20+DES", powerFormula: "1d6+DES", target: "area", resource: "stamina", cost: 10, cooldown: 3 }),
    ability({ name: "Contra-ataque", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "4", conditionTurns: 1, target: "self", cooldown: 2 }),
  ],
  monk: () => [
    ability({ name: "Punhos rápidos", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+DES", powerFormula: "1d6+DES", criticalFormula: "1d6" }),
    ability({ name: "Golpe de pressão", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+DES", powerFormula: "1d4+SAB", statusId: "stunned", conditionTurns: 1, resource: "stamina", cost: 8, cooldown: 3 }),
    ability({ name: "Passo do vento", kind: "active", effect: "buff", statusId: "hasted", conditionTurns: 3, resource: "stamina", cost: 6, target: "self", actionCost: "bônus", cooldown: 3 }),
    ability({ name: "Meditação", kind: "active", effect: "healing", powerFormula: "1d8+SAB", resource: "stamina", cost: 8, target: "self", cooldown: 3 }),
  ],
  assassin: () => [
    ability({ name: "Golpe pelas costas", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "2d6+DES", criticalFormula: "3d6" }),
    ability({ name: "Lâmina hemorrágica", kind: "attack", damageType: "slashing", testFormula: "1d20+DES", powerFormula: "1d6+DES", statusId: "bleeding", statusPotency: "1d6", conditionTurns: 3, resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Veneno paralisante", kind: "attack", damageType: "poison", testFormula: "1d20+DES", powerFormula: "1d4", statusId: "slowed", statusPotency: "50", conditionTurns: 2, resource: "stamina", cost: 6, cooldown: 3 }),
    ability({ name: "Sumir nas sombras", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "5", conditionTurns: 1, resource: "stamina", cost: 5, target: "self", cooldown: 3 }),
  ],
  hunter: () => [
    ability({ name: "Tiro rápido", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "1d8+DES", range: "Longo" }),
    ability({ name: "Marcar a presa", kind: "active", effect: "debuff", testFormula: "1d20+SAB", statusId: "vulnerable", statusPotency: "25", conditionTurns: 3, range: "Longo", resource: "stamina", cost: 5, actionCost: "bônus", cooldown: 3 }),
    ability({ name: "Armadilha de laço", kind: "active", effect: "debuff", testFormula: "1d20+DES", statusId: "slowed", statusPotency: "50", conditionTurns: 2, target: "area", range: "Médio", resource: "stamina", cost: 8, cooldown: 3 }),
    ability({ name: "Faca de caça", kind: "attack", damageType: "slashing", testFormula: "1d20+DES", powerFormula: "1d6+FOR" }),
  ],
  corsair: () => [
    ability({ name: "Sabre", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", criticalFormula: "1d8" }),
    ability({ name: "Bomba de pólvora", kind: "active", effect: "damage", damageType: "fire", testFormula: "1d20+DES", powerFormula: "2d6", statusId: "burning", conditionTurns: 2, target: "area", range: "Médio", resource: "stamina", cost: 10, cooldown: 3 }),
    ability({ name: "Truque sujo", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+DES", powerFormula: "1d4+DES", statusId: "weakened", statusPotency: "25", conditionTurns: 2, resource: "stamina", cost: 6, actionCost: "bônus", cooldown: 3 }),
    ability({ name: "Gole de rum", kind: "active", effect: "healing", powerFormula: "1d8+CON", resource: "stamina", cost: 6, target: "self", actionCost: "bônus", cooldown: 4 }),
  ],
  alchemist: () => [
    ability({ name: "Frasco ácido", kind: "active", effect: "damage", damageType: "poison", testFormula: "1d20+INT", powerFormula: "2d4+INT", statusId: "poisoned", statusPotency: "1d4", conditionTurns: 3, range: "Médio", resource: "stamina", cost: 6 }),
    ability({ name: "Bomba incendiária", kind: "active", effect: "damage", damageType: "fire", testFormula: "1d20+INT", powerFormula: "2d6", statusId: "burning", conditionTurns: 2, target: "area", range: "Médio", resource: "stamina", cost: 10, cooldown: 3 }),
    ability({ name: "Elixir revigorante", kind: "active", effect: "healing", powerFormula: "2d6+INT", target: "single", range: "Curto", resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Mutagênico", kind: "active", effect: "buff", statusId: "enraged", statusPotency: "-25", conditionTurns: 3, target: "self", resource: "stamina", cost: 8, actionCost: "bônus", cooldown: 4 }),
  ],
  sorcerer: () => [
    ability({ name: "Relâmpago", kind: "spell", effect: "damage", damageType: "lightning", testFormula: "1d20+INT", powerFormula: "2d8+INT", criticalFormula: "2d8", resource: "mana", cost: 6, range: "Longo" }),
    ability({ name: "Corrente elétrica", kind: "spell", effect: "damage", damageType: "lightning", testFormula: "1d20+INT", powerFormula: "2d6", statusId: "stunned", conditionTurns: 1, target: "area", resource: "mana", cost: 12, range: "Médio", cooldown: 4 }),
    ability({ name: "Sobrecarga", kind: "spell", effect: "buff", statusId: "enraged", statusPotency: "-30", conditionTurns: 3, target: "self", resource: "mana", cost: 6, actionCost: "bônus", cooldown: 4 }),
    ability({ name: "Pele de faíscas", kind: "reaction", effect: "buff", statusId: "shielded", statusPotency: "2d6", conditionTurns: 2, target: "self", resource: "mana", cost: 5 }),
  ],
  illusionist: () => [
    ability({ name: "Raio arcano", kind: "spell", effect: "damage", damageType: "arcane", testFormula: "1d20+INT", powerFormula: "1d10+INT", resource: "mana", cost: 4, range: "Longo" }),
    ability({ name: "Confusão", kind: "spell", effect: "debuff", testFormula: "1d20+INT", statusId: "stunned", conditionTurns: 1, resource: "mana", cost: 8, range: "Médio", cooldown: 3 }),
    ability({ name: "Lentidão", kind: "spell", effect: "debuff", testFormula: "1d20+INT", statusId: "slowed", statusPotency: "50", conditionTurns: 3, target: "area", resource: "mana", cost: 8, range: "Médio", cooldown: 3 }),
    ability({ name: "Imagem espelhada", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "5", conditionTurns: 2, target: "self", resource: "mana", cost: 6, cooldown: 3 }),
  ],
  spellblade: () => [
    ability({ name: "Golpe de espada", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", criticalFormula: "1d8" }),
    ability({ name: "Lâmina encantada", kind: "attack", damageType: "arcane", testFormula: "1d20+FOR", powerFormula: "2d6+INT", resource: "mana", cost: 5, cooldown: 1 }),
    ability({ name: "Escudo rúnico", kind: "spell", effect: "buff", statusId: "shielded", statusPotency: "2d6+INT", conditionTurns: 3, target: "self", resource: "mana", cost: 8, cooldown: 3 }),
    ability({ name: "Explosão arcana", kind: "spell", effect: "damage", damageType: "arcane", testFormula: "1d20+INT", powerFormula: "2d6", target: "area", range: "Curto", resource: "mana", cost: 10, cooldown: 3 }),
  ],
  warlock: () => [
    ability({ name: "Rajada sombria", kind: "spell", effect: "damage", damageType: "necrotic", testFormula: "1d20+INT", powerFormula: "1d10+INT", resource: "mana", cost: 4, range: "Longo" }),
    ability({ name: "Maldição", kind: "spell", effect: "debuff", testFormula: "1d20+INT", statusId: "vulnerable", statusPotency: "25", conditionTurns: 3, resource: "mana", cost: 6, range: "Médio", cooldown: 2 }),
    ability({ name: "Pacto de sangue", kind: "active", effect: "buff", statusId: "enraged", statusPotency: "-40", conditionTurns: 3, target: "self", resource: "health", cost: 6, actionCost: "bônus", cooldown: 4, description: "Paga com a própria vida para causar muito mais dano." }),
    ability({ name: "Toque da fraqueza", kind: "spell", effect: "debuff", testFormula: "1d20+INT", statusId: "weakened", statusPotency: "25", conditionTurns: 3, target: "area", resource: "mana", cost: 8, range: "Médio", cooldown: 3 }),
  ],
  druid: () => [
    ability({ name: "Chicote de espinhos", kind: "spell", effect: "damage", damageType: "piercing", testFormula: "1d20+SAB", powerFormula: "1d8+SAB", statusId: "bleeding", statusPotency: "1d4", conditionTurns: 2, resource: "mana", cost: 4, range: "Médio" }),
    ability({ name: "Raízes", kind: "spell", effect: "debuff", testFormula: "1d20+SAB", statusId: "slowed", statusPotency: "50", conditionTurns: 2, target: "area", resource: "mana", cost: 8, range: "Médio", cooldown: 3 }),
    ability({ name: "Rejuvenescer", kind: "spell", effect: "buff", statusId: "regenerating", statusPotency: "1d6+1", conditionTurns: 4, target: "single", range: "Curto", resource: "mana", cost: 7 }),
    ability({ name: "Pele de casca", kind: "spell", effect: "buff", statusId: "protected", statusPotency: "3", conditionTurns: 3, target: "self", resource: "mana", cost: 5, actionCost: "bônus", cooldown: 3 }),
  ],
  shaman: () => [
    ability({ name: "Raio dos ancestrais", kind: "spell", effect: "damage", damageType: "lightning", testFormula: "1d20+SAB", powerFormula: "1d10+SAB", resource: "mana", cost: 5, range: "Longo" }),
    ability({ name: "Totem de cura", kind: "spell", effect: "buff", statusId: "regenerating", statusPotency: "1d4+1", conditionTurns: 4, target: "allies", resource: "mana", cost: 10, cooldown: 4, description: "Você e os aliados próximos regeneram vida." }),
    ability({ name: "Fúria espiritual", kind: "spell", effect: "buff", statusId: "enraged", statusPotency: "-25", conditionTurns: 3, target: "single", range: "Curto", resource: "mana", cost: 6, cooldown: 3, description: "No aliado selecionado (ou em você): causa mais dano." }),
    ability({ name: "Golpe de cajado", kind: "attack", damageType: "bludgeoning", testFormula: "1d20+FOR", powerFormula: "1d6+FOR" }),
  ],
  bard: () => [
    ability({ name: "Estocada elegante", kind: "attack", damageType: "piercing", testFormula: "1d20+DES", powerFormula: "1d6+DES", criticalFormula: "1d6" }),
    ability({ name: "Palavra cortante", kind: "spell", effect: "damage", damageType: "arcane", testFormula: "1d20+SAB", powerFormula: "1d6+SAB", statusId: "weakened", statusPotency: "25", conditionTurns: 2, resource: "mana", cost: 4, range: "Médio" }),
    ability({ name: "Canção de coragem", kind: "spell", effect: "buff", statusId: "blessed", conditionTurns: 4, target: "allies", resource: "mana", cost: 6, cooldown: 3 }),
    ability({ name: "Melodia restauradora", kind: "spell", effect: "healing", powerFormula: "1d8+SAB", target: "allies", resource: "mana", cost: 10, cooldown: 3, description: "Cura você e os aliados próximos." }),
  ],
  inquisitor: () => [
    ability({ name: "Virote sagrado", kind: "attack", damageType: "radiant", testFormula: "1d20+DES", powerFormula: "1d8+SAB", range: "Longo" }),
    ability({ name: "Julgamento", kind: "spell", effect: "debuff", testFormula: "1d20+SAB", statusId: "vulnerable", statusPotency: "25", conditionTurns: 2, resource: "mana", cost: 6, range: "Médio", cooldown: 2 }),
    ability({ name: "Chama purificadora", kind: "spell", effect: "damage", damageType: "fire", testFormula: "1d20+SAB", powerFormula: "2d6+SAB", statusId: "burning", conditionTurns: 2, resource: "mana", cost: 8, range: "Médio", cooldown: 2 }),
    ability({ name: "Convicção", kind: "reaction", effect: "buff", statusId: "blessed", conditionTurns: 2, target: "self", resource: "mana", cost: 4, cooldown: 2 }),
  ],
  cleric: () => [
    ability({ name: "Cura", kind: "spell", effect: "healing", powerFormula: "2d8+SAB", resource: "mana", cost: 8, range: "Curto" }),
    ability({ name: "Purificar", kind: "spell", effect: "cleanse", resource: "mana", cost: 6, range: "Curto", target: "allies", description: "Remove condições negativas de você e dos aliados próximos." }),
    ability({ name: "Bênção", kind: "spell", effect: "buff", statusId: "blessed", conditionTurns: 4, resource: "mana", cost: 6, target: "allies" }),
    ability({ name: "Renovar", kind: "spell", effect: "buff", statusId: "regenerating", statusPotency: "1d6", conditionTurns: 4, resource: "mana", cost: 7, target: "single", range: "Curto" }),
  ],
  death_knight: () => [
    ability({ name: "Lâmina profana", kind: "attack", damageType: "necrotic", testFormula: "1d20+FOR", powerFormula: "1d10+FOR", criticalFormula: "1d10" }),
    ability({ name: "Aura de pavor", kind: "active", effect: "debuff", testFormula: "1d20+CON", statusId: "vulnerable", conditionTurns: 3, target: "area", resource: "mana", cost: 8, cooldown: 3 }),
    ability({ name: "Recusa a morrer", kind: "passive", effect: "buff", description: "Uma vez por combate, ao chegar a 0 de vida, fica com 1." }),
  ],
  lich: () => [
    ability({ name: "Toque gélido", kind: "spell", effect: "damage", damageType: "cold", testFormula: "1d20+INT", powerFormula: "2d6+INT", statusId: "slowed", statusPotency: "50", conditionTurns: 2, resource: "mana", cost: 5, range: "Toque" }),
    ability({ name: "Nova de gelo", kind: "spell", effect: "damage", damageType: "cold", testFormula: "1d20+INT", powerFormula: "2d6", statusId: "slowed", statusPotency: "50", conditionTurns: 2, target: "area", range: "Curto", resource: "mana", cost: 12, cooldown: 4 }),
    ability({ name: "Raio da morte", kind: "spell", effect: "damage", damageType: "necrotic", testFormula: "1d20+INT", powerFormula: "2d8+INT", resource: "mana", cost: 8, range: "Longo", cooldown: 2 }),
    ability({ name: "Filactério", kind: "passive", effect: "utility", description: "A alma está guardada em outro lugar: enquanto o filactério existir, o lich sempre volta." }),
  ],
  wraith: () => [
    ability({ name: "Lâmina espectral", kind: "attack", damageType: "necrotic", testFormula: "1d20+DES", powerFormula: "1d8+DES", criticalFormula: "1d8" }),
    ability({ name: "Arrepio", kind: "attack", damageType: "cold", testFormula: "1d20+DES", powerFormula: "1d6", statusId: "slowed", statusPotency: "50", conditionTurns: 2, resource: "stamina", cost: 5, cooldown: 2 }),
    ability({ name: "Grito do além", kind: "active", effect: "debuff", testFormula: "1d20+DES", statusId: "weakened", statusPotency: "25", conditionTurns: 2, target: "area", range: "Curto", resource: "stamina", cost: 8, cooldown: 3 }),
    ability({ name: "Forma etérea", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "5", conditionTurns: 1, target: "self", cooldown: 2 }),
  ],
  ghoul: () => [
    ability({ name: "Garras", kind: "attack", damageType: "slashing", testFormula: "1d20+FOR", powerFormula: "1d6+FOR", criticalFormula: "1d6" }),
    ability({ name: "Mordida pútrida", kind: "attack", damageType: "poison", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", statusId: "poisoned", statusPotency: "1d4", conditionTurns: 3, resource: "stamina", cost: 6, cooldown: 2 }),
    ability({ name: "Devorar", kind: "attack", damageType: "necrotic", testFormula: "1d20+FOR", powerFormula: "1d8+CON", resource: "stamina", cost: 8, cooldown: 3, description: "Recupera vida igual à metade do dano causado." }),
    ability({ name: "Frenesi", kind: "active", effect: "buff", statusId: "enraged", statusPotency: "-30", conditionTurns: 3, target: "self", resource: "stamina", cost: 8, actionCost: "bônus", cooldown: 4 }),
  ],
};

/** Traços de nascença por classe: mortos-vivos não sangram nem se envenenam, e a luz sagrada dói. */
const UNDEAD_TRAITS: { readonly immunities: readonly StatusId[]; readonly affinities: Affinities } = {
  immunities: ["poisoned", "bleeding"],
  affinities: { poison: "immune", necrotic: "resistant", radiant: "weak" },
};

export const CLASS_TRAITS: Readonly<Partial<Record<ClassId, { readonly immunities: readonly StatusId[]; readonly affinities: Affinities }>>> = {
  death_knight: UNDEAD_TRAITS,
  lich: UNDEAD_TRAITS,
  wraith: UNDEAD_TRAITS,
  ghoul: UNDEAD_TRAITS,
};

/** Itens iniciais: kit básico de aventureiro. */
export function starterItems(): InventoryItem[] {
  return [
    item({ name: "Poção de cura menor", quantity: 3, kind: "consumable", effect: "heal", formula: "2d4+2" }),
    item({ name: "Poção de mana", quantity: 2, kind: "consumable", effect: "mana", formula: "2d6+4" }),
    item({ name: "Tônico de vigor", quantity: 1, kind: "consumable", effect: "stamina", formula: "3d6" }),
    item({ name: "Antídoto", quantity: 2, kind: "consumable", effect: "cure", statusId: "poisoned" }),
    item({ name: "Frasco de fogo", quantity: 1, kind: "consumable", effect: "damage", formula: "2d6", statusId: "burning", statusTurns: 2, damageType: "fire" }),
  ];
}

export function createSheet(classId: ClassId, attributes: Attributes, withStarterKit = true): CharacterSheet {
  const stats = derivedStats(attributes);
  return {
    version: 1,
    identity: { ancestry: "", origin: "", age: "", alignment: "", deity: "", backstory: "", personality: "" },
    progression: { level: 1, xp: 0 },
    resources: {
      health: { current: stats.health, max: stats.health },
      mana: { current: stats.mana, max: stats.mana },
      stamina: { current: stats.stamina, max: stats.stamina },
    },
    combat: {
      defense: 10 + Math.floor((attributes.dexterity - 10) / 2),
      armor: 0,
      initiative: "1d20+DES",
      speed: "9m",
      resistances: "",
      affinities: CLASS_TRAITS[classId]?.affinities ?? {},
      immunities: [...(CLASS_TRAITS[classId]?.immunities ?? [])],
    },
    abilities: withStarterKit ? STARTER_ABILITIES[classId]() : [],
    inventory: withStarterKit ? starterItems() : [],
    gold: 10,
    notes: "",
  };
}

// --- Leitura tolerante (dados do banco podem vir de versões anteriores) --------------

const str = (value: unknown, max: number = LIMITS.shortText): string => (typeof value === "string" ? value.slice(0, max) : "");
const int = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
};
const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : fallback;
const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const statusOrNone = (value: unknown): StatusId | "none" => (isStatusId(value) ? value : "none");

const KIND_IDS = ABILITY_KINDS.map((k) => k.id);
const EFFECT_IDS = ABILITY_EFFECTS.map((e) => e.id);
const TARGET_IDS = TARGETS.map((t) => t.id);
const RESOURCE_IDS = RESOURCES.map((r) => r.id);
const ITEM_KIND_IDS = ITEM_KINDS.map((k) => k.id);
const ITEM_EFFECT_IDS = ITEM_EFFECTS.map((e) => e.id);
const EQUIP_SLOT_IDS = EQUIP_SLOTS.map((slot) => slot.id);
const STORED_AFFINITIES = ["resistant", "weak", "immune"] as const;

const deaccent = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Tipo de dano provável pelo nome (fichas antigas não tinham o campo). */
export function guessDamageType(name: string, kind: AbilityKind, statusId: StatusId | "none"): DamageType {
  const text = deaccent(name);
  if (/fogo|chama|incend|brasa|igne|queim/.test(text) || statusId === "burning") return "fire";
  if (/gelo|gelid|frio|congel|neve/.test(text)) return "cold";
  if (/raio|relamp|trov|eletr/.test(text)) return "lightning";
  if (/venen|toxic|acid|praga/.test(text) || statusId === "poisoned") return "poison";
  if (/necro|sombr|profan|drenar|morte|trevas/.test(text)) return "necrotic";
  if (/sagrad|divin|luz|santo|radian/.test(text)) return "radiant";
  if (/flecha|virote|disparo|tiro|punhal|estoc|perfur|lanca|adaga/.test(text)) return "piercing";
  if (/martel|maca|soco|punho|impact|atordo|clava|cajado|pedra/.test(text)) return "bludgeoning";
  return kind === "spell" ? "arcane" : "slashing";
}

const damageTypeOrNone = (value: unknown): DamageType | "none" =>
  typeof value === "string" && (DAMAGE_TYPE_IDS as readonly string[]).includes(value) ? (value as DamageType) : "none";

/** Palavras que indicam cada tipo no texto livre de resistências das fichas antigas. */
const DAMAGE_KEYWORDS: Readonly<Record<DamageType, readonly string[]>> = {
  slashing: ["corte", "cortante"],
  piercing: ["perfura"],
  bludgeoning: ["impacto", "contundente", "esmag"],
  fire: ["fogo", "chama"],
  cold: ["gelo", "frio"],
  lightning: ["raio", "eletric", "relamp"],
  poison: ["veneno", "acido", "toxin"],
  necrotic: ["necro", "sombra", "trevas"],
  radiant: ["sagrado", "radiante", "divino"],
  arcane: ["arcano", "magia", "magico"],
};

/** Fichas antigas tinham só texto em "Resistências": cada tipo citado vira resistência. */
function inferAffinities(text: string): Affinities {
  const normalized = deaccent(text);
  const result: Partial<Record<DamageType, Exclude<Affinity, "normal">>> = {};
  for (const type of DAMAGE_TYPE_IDS) if (DAMAGE_KEYWORDS[type].some((word) => normalized.includes(word))) result[type] = "resistant";
  return result;
}

function parseAffinities(raw: unknown, legacyText: string): Affinities {
  if (raw === undefined || raw === null) return inferAffinities(legacyText);
  const source = record(raw);
  const result: Partial<Record<DamageType, Exclude<Affinity, "normal">>> = {};
  for (const type of DAMAGE_TYPE_IDS) {
    const value = source[type];
    if (typeof value === "string" && (STORED_AFFINITIES as readonly string[]).includes(value)) result[type] = value as Exclude<Affinity, "normal">;
  }
  return result;
}

/** Afinidades vindas de fora (rede): só aceita tipos e valores conhecidos. */
export function parseAffinityMap(raw: unknown): Affinities {
  return parseAffinities(raw ?? {}, "");
}

function parseBonuses(raw: unknown): ItemBonuses {
  const b = record(raw);
  const value = (key: keyof ItemBonuses) => {
    const field = BONUS_FIELDS.find((entry) => entry.id === key)!;
    return int(b[key], field.min, field.max, 0);
  };
  return { defense: value("defense"), armor: value("armor"), attack: value("attack"), damage: value("damage"), health: value("health"), mana: value("mana"), stamina: value("stamina") };
}

/** Garante o limite de itens equipados por espaço (os primeiros da lista ficam). */
export function normalizeEquipment(inventory: readonly InventoryItem[]): InventoryItem[] {
  const used = new Map<EquipSlot, number>();
  return inventory.map((item) => {
    if (!item.equipped) return item;
    if (item.kind !== "equipment") return { ...item, equipped: false };
    const limit = EQUIP_SLOTS.find((slot) => slot.id === item.slot)?.limit ?? 1;
    const count = used.get(item.slot) ?? 0;
    if (count >= limit) return { ...item, equipped: false };
    used.set(item.slot, count + 1);
    return item;
  });
}

/** Equipa ou guarda um item; ao equipar num espaço cheio, o mais antigo daquele espaço sai. */
export function toggleEquipped(inventory: readonly InventoryItem[], itemId: string): InventoryItem[] {
  const target = inventory.find((item) => item.id === itemId);
  if (!target || target.kind !== "equipment") return [...inventory];
  if (target.equipped) return inventory.map((item) => (item.id === itemId ? { ...item, equipped: false } : item));
  const limit = EQUIP_SLOTS.find((slot) => slot.id === target.slot)?.limit ?? 1;
  const sameSlot = inventory.filter((item) => item.kind === "equipment" && item.equipped && item.slot === target.slot);
  const leaving = new Set(sameSlot.slice(0, Math.max(0, sameSlot.length - limit + 1)).map((item) => item.id));
  return inventory.map((item) => (item.id === itemId ? { ...item, equipped: true } : leaving.has(item.id) ? { ...item, equipped: false } : item));
}

/** Mapeia condições antigas em texto livre para o catálogo (ex.: "Lento" → slowed). */
function legacyStatus(condition: string): StatusId | "none" {
  const text = condition.toLowerCase();
  const match = (Object.keys(STATUSES) as StatusId[]).find((id) => text.startsWith(STATUSES[id].label.toLowerCase()));
  return match ?? "none";
}

function parseAbility(raw: unknown): Ability {
  const a = record(raw);
  const kind = oneOf(KIND_IDS, a.kind, "active");
  const condition = str(a.condition, 60);
  const statusId = a.statusId === undefined ? legacyStatus(condition) : statusOrNone(a.statusId);
  return {
    id: str(a.id) || newId("ab"),
    name: str(a.name, 60),
    kind,
    effect: oneOf(EFFECT_IDS, a.effect, kind === "attack" ? "damage" : "utility"),
    testFormula: str(a.testFormula, 40),
    powerFormula: str(a.powerFormula, 40),
    criticalFormula: str(a.criticalFormula, 40),
    damageType: oneOf(DAMAGE_TYPE_IDS, a.damageType, guessDamageType(str(a.name, 60), kind, statusId)),
    statusId,
    statusPotency: str(a.statusPotency, 40),
    condition: statusId !== "none" && a.statusId === undefined ? "" : condition,
    conditionTurns: int(a.conditionTurns, 0, 20, 0),
    resource: oneOf(RESOURCE_IDS, a.resource, "none"),
    cost: int(a.cost, 0, 999, 0),
    actionCost: oneOf(ACTION_COSTS, a.actionCost, "padrão"),
    range: str(a.range, 40),
    target: oneOf(TARGET_IDS, a.target, "single"),
    cooldown: int(a.cooldown, 0, 20, 0),
    description: str(a.description, 600),
  };
}

function parseItem(raw: unknown): InventoryItem {
  const i = record(raw);
  const name = str(i.name, 60);
  const kind = oneOf(ITEM_KIND_IDS, i.kind, "misc");
  const statusId = statusOrNone(i.statusId);
  return {
    id: str(i.id) || newId("it"),
    name,
    quantity: int(i.quantity, 0, 9999, 1),
    notes: str(i.notes, 200),
    kind,
    effect: oneOf(ITEM_EFFECT_IDS, i.effect, "none"),
    formula: str(i.formula, 40),
    statusId,
    statusTurns: int(i.statusTurns, 0, 20, 0),
    damageType: oneOf(DAMAGE_TYPE_IDS, i.damageType, guessDamageType(name, "attack", statusId)),
    slot: oneOf(EQUIP_SLOT_IDS, i.slot, "body"),
    equipped: kind === "equipment" && i.equipped === true,
    bonuses: parseBonuses(i.bonuses),
    resistance: damageTypeOrNone(i.resistance),
  };
}

function parseResource(raw: unknown, fallback: number): Resource {
  const r = record(raw);
  const max = int(r.max, 0, 9999, fallback);
  return { max, current: int(r.current, 0, max, max) };
}

export function parseSheet(raw: unknown, classId: ClassId, attributes: Attributes): CharacterSheet {
  const s = record(raw);
  if (Object.keys(s).length === 0) return createSheet(classId, attributes);
  const fallback = createSheet(classId, attributes, false);
  const identity = record(s.identity);
  const progression = record(s.progression);
  const resources = record(s.resources);
  const combat = record(s.combat);

  return {
    version: 1,
    identity: {
      ancestry: str(identity.ancestry),
      origin: str(identity.origin),
      age: str(identity.age),
      alignment: str(identity.alignment),
      deity: str(identity.deity),
      backstory: str(identity.backstory, LIMITS.text),
      personality: str(identity.personality, LIMITS.text),
    },
    progression: { level: int(progression.level, 1, 20, 1), xp: int(progression.xp, 0, 999999, 0) },
    resources: {
      health: parseResource(resources.health, fallback.resources.health.max),
      mana: parseResource(resources.mana, fallback.resources.mana.max),
      stamina: parseResource(resources.stamina, fallback.resources.stamina.max),
    },
    combat: {
      defense: int(combat.defense, 0, 99, fallback.combat.defense),
      armor: int(combat.armor, 0, 50, 0),
      initiative: str(combat.initiative, 40) || fallback.combat.initiative,
      speed: str(combat.speed, 20) || "9m",
      resistances: str(combat.resistances, 200),
      affinities: parseAffinities(combat.affinities, str(combat.resistances, 200)),
      immunities: (Array.isArray(combat.immunities) ? combat.immunities : []).filter(isStatusId),
    },
    abilities: (Array.isArray(s.abilities) ? s.abilities : []).slice(0, LIMITS.abilities).map(parseAbility),
    inventory: normalizeEquipment((Array.isArray(s.inventory) ? s.inventory : []).slice(0, LIMITS.inventory).map(parseItem)),
    gold: int(s.gold, 0, 9999999, 0),
    notes: str(s.notes, LIMITS.text),
  };
}

// --- Valores em jogo (ficha + equipamento) -------------------------------------------------

export interface EffectiveStats {
  readonly defense: number;
  readonly armor: number;
  /** Bônus das armas/equipamentos em habilidades de ataque. */
  readonly attackBonus: number;
  readonly damageBonus: number;
  readonly maxima: { readonly health: number; readonly mana: number; readonly stamina: number };
  readonly affinities: Affinities;
  readonly equipped: readonly InventoryItem[];
}

export function equippedItems(sheet: Pick<CharacterSheet, "inventory">): InventoryItem[] {
  return sheet.inventory.filter((item) => item.kind === "equipment" && item.equipped && item.quantity > 0);
}

export function effectiveStats(sheet: CharacterSheet): EffectiveStats {
  const equipped = equippedItems(sheet);
  const sum = (key: keyof ItemBonuses) => equipped.reduce((total, item) => total + item.bonuses[key], 0);
  const affinities: Partial<Record<DamageType, Exclude<Affinity, "normal">>> = { ...sheet.combat.affinities };
  for (const item of equipped) {
    if (item.resistance === "none") continue;
    // Equipamento melhora um passo: fraqueza vira normal, normal vira resistência.
    const current = affinities[item.resistance];
    if (current === "weak") delete affinities[item.resistance];
    else if (!current) affinities[item.resistance] = "resistant";
  }
  return {
    defense: Math.max(0, sheet.combat.defense + sum("defense")),
    armor: Math.max(0, sheet.combat.armor + sum("armor")),
    attackBonus: sum("attack"),
    damageBonus: sum("damage"),
    maxima: {
      health: Math.max(1, sheet.resources.health.max + sum("health")),
      mana: Math.max(0, sheet.resources.mana.max + sum("mana")),
      stamina: Math.max(0, sheet.resources.stamina.max + sum("stamina")),
    },
    affinities,
    equipped,
  };
}

/** Resumo legível das afinidades (ex.: "Fraqueza: Fogo · Resiste: Veneno"). */
export function describeAffinities(affinities: Affinities): string {
  const group = (value: Exclude<Affinity, "normal">) => DAMAGE_TYPE_IDS.filter((type) => affinities[type] === value).map((type) => DAMAGE_LABEL[type]);
  const groups: ReadonlyArray<readonly [string, readonly string[]]> = [
    ["Fraqueza", group("weak")],
    ["Resiste", group("resistant")],
    ["Imune", group("immune")],
  ];
  return groups.filter(([, list]) => list.length > 0).map(([label, list]) => `${label}: ${list.join(", ")}`).join(" · ");
}

/** Habilidade que causa dano (e por isso tem tipo de dano). */
export function dealsDamage(ability: Pick<Ability, "effect" | "kind">): boolean {
  return ability.effect === "damage" || (ability.kind === "attack" && ability.effect !== "debuff" && ability.effect !== "healing");
}

/** Bônus de um equipamento em texto curto (ex.: "+2 Defesa, resiste a Fogo"). */
export function bonusSummary(item: Pick<InventoryItem, "bonuses" | "resistance">): string {
  const parts = BONUS_FIELDS.filter((field) => item.bonuses[field.id] !== 0).map((field) => `${item.bonuses[field.id] > 0 ? "+" : ""}${item.bonuses[field.id]} ${field.label}`);
  if (item.resistance !== "none") parts.push(`resiste a ${DAMAGE_LABEL[item.resistance]}`);
  return parts.join(", ");
}
