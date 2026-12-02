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
    readonly resistances: string;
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
  return { id: newId("it"), name: "", quantity: 1, notes: "", kind: "misc", effect: "none", formula: "", statusId: "none", statusTurns: 0 };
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
    ability({ name: "Golpe de espada", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", criticalFormula: "1d8" }),
    ability({ name: "Golpe atordoante", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d6+FOR", statusId: "stunned", conditionTurns: 1, resource: "stamina", cost: 10, cooldown: 3 }),
    ability({ name: "Erguer escudo", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "3", conditionTurns: 2, resource: "stamina", cost: 5, target: "self" }),
  ],
  barbarian: () => [
    ability({ name: "Machadada brutal", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d12+FOR", criticalFormula: "2d6" }),
    ability({ name: "Corte profundo", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", statusId: "bleeding", statusPotency: "1d6", conditionTurns: 3, resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Fúria", kind: "active", effect: "buff", statusId: "enraged", statusPotency: "-30", conditionTurns: 4, resource: "stamina", cost: 10, target: "self", actionCost: "bônus", cooldown: 5 }),
  ],
  paladin: () => [
    ability({ name: "Golpe sagrado", kind: "attack", testFormula: "1d20+FOR", powerFormula: "2d6+SAB", criticalFormula: "1d8", resource: "mana", cost: 5 }),
    ability({ name: "Imposição de mãos", kind: "active", effect: "healing", powerFormula: "2d8+SAB", resource: "mana", cost: 8, range: "Toque", target: "single" }),
    ability({ name: "Escudo da fé", kind: "spell", effect: "buff", statusId: "shielded", statusPotency: "2d6+SAB", conditionTurns: 4, resource: "mana", cost: 8, target: "allies", cooldown: 4 }),
  ],
  rogue: () => [
    ability({ name: "Punhalada", kind: "attack", testFormula: "1d20+DES", powerFormula: "1d6+DES", criticalFormula: "2d6" }),
    ability({ name: "Lâmina envenenada", kind: "attack", testFormula: "1d20+DES", powerFormula: "1d4+DES", statusId: "poisoned", statusPotency: "1d4+1", conditionTurns: 4, resource: "stamina", cost: 6, cooldown: 2 }),
    ability({ name: "Esquiva", kind: "reaction", effect: "buff", statusId: "protected", statusPotency: "4", conditionTurns: 1, target: "self", cooldown: 2 }),
  ],
  ranger: () => [
    ability({ name: "Disparo certeiro", kind: "attack", testFormula: "1d20+DES", powerFormula: "1d10+DES", criticalFormula: "1d10", range: "Longo" }),
    ability({ name: "Flecha incendiária", kind: "attack", testFormula: "1d20+DES", powerFormula: "1d6", statusId: "burning", conditionTurns: 3, range: "Longo", resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Chuva de virotes", kind: "attack", testFormula: "1d20+DES", powerFormula: "2d6", range: "Longo", target: "area", resource: "stamina", cost: 10, cooldown: 3 }),
  ],
  mage: () => [
    ability({ name: "Bola de fogo", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "3d6+INT", criticalFormula: "2d6", statusId: "burning", conditionTurns: 2, resource: "mana", cost: 10, range: "Longo", target: "area" }),
    ability({ name: "Raio de gelo", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "1d8+INT", statusId: "slowed", conditionTurns: 2, resource: "mana", cost: 5, range: "Médio" }),
    ability({ name: "Escudo arcano", kind: "reaction", effect: "buff", statusId: "shielded", statusPotency: "3d6", conditionTurns: 2, resource: "mana", cost: 6, target: "self" }),
    ability({ name: "Pressa", kind: "spell", effect: "buff", statusId: "hasted", conditionTurns: 4, resource: "mana", cost: 8, target: "allies", cooldown: 5 }),
  ],
  necromancer: () => [
    ability({ name: "Toque necrótico", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "2d6+INT", statusId: "weakened", conditionTurns: 2, resource: "mana", cost: 5, range: "Toque" }),
    ability({ name: "Praga", kind: "spell", effect: "debuff", testFormula: "1d20+INT", statusId: "poisoned", statusPotency: "1d6", conditionTurns: 4, target: "area", resource: "mana", cost: 10, range: "Médio", cooldown: 3 }),
    ability({ name: "Drenar vida", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "1d10", resource: "health", cost: 4, range: "Médio", description: "Recupera vida igual à metade do dano causado." }),
  ],
  cleric: () => [
    ability({ name: "Cura", kind: "spell", effect: "healing", powerFormula: "2d8+SAB", resource: "mana", cost: 8, range: "Curto" }),
    ability({ name: "Purificar", kind: "spell", effect: "cleanse", resource: "mana", cost: 6, range: "Curto", target: "allies", description: "Remove condições negativas de você e dos aliados próximos." }),
    ability({ name: "Bênção", kind: "spell", effect: "buff", statusId: "blessed", conditionTurns: 4, resource: "mana", cost: 6, target: "allies" }),
    ability({ name: "Renovar", kind: "spell", effect: "buff", statusId: "regenerating", statusPotency: "1d6", conditionTurns: 4, resource: "mana", cost: 7, target: "single", range: "Curto" }),
  ],
  death_knight: () => [
    ability({ name: "Lâmina profana", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d10+FOR", criticalFormula: "1d10" }),
    ability({ name: "Aura de pavor", kind: "active", effect: "debuff", testFormula: "1d20+CON", statusId: "vulnerable", conditionTurns: 3, target: "area", resource: "mana", cost: 8, cooldown: 3 }),
    ability({ name: "Recusa a morrer", kind: "passive", effect: "buff", description: "Uma vez por combate, ao chegar a 0 de vida, fica com 1." }),
  ],
};

/** Itens iniciais: kit básico de aventureiro. */
export function starterItems(): InventoryItem[] {
  return [
    item({ name: "Poção de cura menor", quantity: 3, kind: "consumable", effect: "heal", formula: "2d4+2" }),
    item({ name: "Poção de mana", quantity: 2, kind: "consumable", effect: "mana", formula: "2d6+4" }),
    item({ name: "Tônico de vigor", quantity: 1, kind: "consumable", effect: "stamina", formula: "3d6" }),
    item({ name: "Antídoto", quantity: 2, kind: "consumable", effect: "cure", statusId: "poisoned" }),
    item({ name: "Frasco de fogo", quantity: 1, kind: "consumable", effect: "damage", formula: "2d6", statusId: "burning", statusTurns: 2 }),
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
      immunities: classId === "death_knight" ? ["poisoned", "bleeding"] : [],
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
  return {
    id: str(i.id) || newId("it"),
    name: str(i.name, 60),
    quantity: int(i.quantity, 0, 9999, 1),
    notes: str(i.notes, 200),
    kind: oneOf(ITEM_KIND_IDS, i.kind, "misc"),
    effect: oneOf(ITEM_EFFECT_IDS, i.effect, "none"),
    formula: str(i.formula, 40),
    statusId: statusOrNone(i.statusId),
    statusTurns: int(i.statusTurns, 0, 20, 0),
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
      immunities: (Array.isArray(combat.immunities) ? combat.immunities : []).filter(isStatusId),
    },
    abilities: (Array.isArray(s.abilities) ? s.abilities : []).slice(0, LIMITS.abilities).map(parseAbility),
    inventory: (Array.isArray(s.inventory) ? s.inventory : []).slice(0, LIMITS.inventory).map(parseItem),
    gold: int(s.gold, 0, 9999999, 0),
    notes: str(s.notes, LIMITS.text),
  };
}
