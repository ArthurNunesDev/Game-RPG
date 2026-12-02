// Ficha do personagem: identidade, progressão, recursos, habilidades de combate, inventário.
// Habilidades seguem o modelo do REALMS (teste, dano, crítico, cura, condição, custo, alcance),
// adaptadas aos atributos e recursos deste jogo (Vida, Mana, Vigor).

import { derivedStats, type Attributes, type ClassId } from "./character/classes";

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
  { id: "utility", label: "Utilidade" },
] as const;
export type AbilityEffect = (typeof ABILITY_EFFECTS)[number]["id"];

export const ACTION_COSTS = ["padrão", "movimento", "bônus", "reação", "livre", "completa"] as const;
export type ActionCost = (typeof ACTION_COSTS)[number];

export const TARGETS = [
  { id: "single", label: "Um alvo" },
  { id: "area", label: "Área" },
  { id: "self", label: "Si mesmo" },
  { id: "allies", label: "Aliados" },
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

export interface InventoryItem {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly notes: string;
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
  readonly combat: { readonly defense: number; readonly initiative: string; readonly speed: string; readonly resistances: string };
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

const ability = (partial: Partial<Ability> & Pick<Ability, "name" | "kind">): Ability => ({ ...blankAbility(partial.kind), ...partial, id: newId("ab") });

/** Habilidades iniciais sugeridas por classe. */
export const STARTER_ABILITIES: Readonly<Record<ClassId, () => Ability[]>> = {
  warrior: () => [
    ability({ name: "Golpe de espada", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d8+FOR", criticalFormula: "1d8" }),
    ability({ name: "Erguer escudo", kind: "reaction", effect: "buff", condition: "Protegido (+2 defesa)", conditionTurns: 1, resource: "stamina", cost: 5, target: "self" }),
    ability({ name: "Provocar", kind: "active", effect: "debuff", testFormula: "1d20+CON", condition: "Provocado", conditionTurns: 2, range: "Curto", actionCost: "bônus" }),
  ],
  barbarian: () => [
    ability({ name: "Machadada brutal", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d12+FOR", criticalFormula: "2d6" }),
    ability({ name: "Fúria", kind: "active", effect: "buff", condition: "Enfurecido (+2 dano)", conditionTurns: 3, resource: "stamina", cost: 10, target: "self", actionCost: "bônus", cooldown: 3 }),
  ],
  paladin: () => [
    ability({ name: "Golpe sagrado", kind: "attack", testFormula: "1d20+FOR", powerFormula: "2d6+SAB", criticalFormula: "1d8", resource: "mana", cost: 5 }),
    ability({ name: "Imposição de mãos", kind: "active", effect: "healing", powerFormula: "2d8+SAB", resource: "mana", cost: 8, range: "Toque", target: "single" }),
  ],
  rogue: () => [
    ability({ name: "Punhalada", kind: "attack", testFormula: "1d20+DES", powerFormula: "1d6+DES", criticalFormula: "2d6" }),
    ability({ name: "Ataque furtivo", kind: "attack", testFormula: "1d20+DES", powerFormula: "3d6", criticalFormula: "3d6", resource: "stamina", cost: 8, cooldown: 2 }),
    ability({ name: "Esquiva", kind: "reaction", effect: "buff", condition: "Evasivo", conditionTurns: 1, target: "self" }),
  ],
  ranger: () => [
    ability({ name: "Disparo certeiro", kind: "attack", testFormula: "1d20+DES", powerFormula: "1d10+DES", criticalFormula: "1d10", range: "Longo" }),
    ability({ name: "Chuva de virotes", kind: "attack", testFormula: "1d20+DES", powerFormula: "2d6", range: "Longo", target: "area", resource: "stamina", cost: 10, cooldown: 3 }),
  ],
  mage: () => [
    ability({ name: "Bola de fogo", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "3d6+INT", criticalFormula: "2d6", resource: "mana", cost: 10, range: "Longo", target: "area" }),
    ability({ name: "Raio de gelo", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "1d8+INT", condition: "Lento", conditionTurns: 2, resource: "mana", cost: 5, range: "Médio" }),
    ability({ name: "Escudo arcano", kind: "reaction", effect: "buff", condition: "Protegido (+4 defesa)", conditionTurns: 1, resource: "mana", cost: 6, target: "self" }),
  ],
  necromancer: () => [
    ability({ name: "Toque necrótico", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "2d6+INT", resource: "mana", cost: 5, range: "Toque" }),
    ability({ name: "Erguer esqueleto", kind: "spell", effect: "utility", resource: "mana", cost: 15, range: "Curto", cooldown: 4, description: "Invoca um esqueleto lacaio que age no turno do invocador." }),
    ability({ name: "Drenar vida", kind: "spell", effect: "damage", testFormula: "1d20+INT", powerFormula: "1d10", resource: "health", cost: 4, range: "Médio", description: "Recupera vida igual à metade do dano causado." }),
  ],
  cleric: () => [
    ability({ name: "Cura", kind: "spell", effect: "healing", powerFormula: "2d8+SAB", resource: "mana", cost: 8, range: "Curto" }),
    ability({ name: "Bênção", kind: "spell", effect: "buff", condition: "Abençoado (+1d4 nos testes)", conditionTurns: 3, resource: "mana", cost: 6, target: "allies" }),
    ability({ name: "Chama sagrada", kind: "spell", effect: "damage", testFormula: "1d20+SAB", powerFormula: "1d8+SAB", resource: "mana", cost: 4, range: "Médio" }),
  ],
  death_knight: () => [
    ability({ name: "Lâmina profana", kind: "attack", testFormula: "1d20+FOR", powerFormula: "1d10+FOR", criticalFormula: "1d10" }),
    ability({ name: "Aura de pavor", kind: "active", effect: "debuff", testFormula: "1d20+CON", condition: "Amedrontado", conditionTurns: 2, target: "area", resource: "mana", cost: 8, cooldown: 3 }),
    ability({ name: "Recusa a morrer", kind: "passive", effect: "buff", description: "Uma vez por combate, ao chegar a 0 de vida, fica com 1." }),
  ],
};

export function createSheet(classId: ClassId, attributes: Attributes, withStarterAbilities = true): CharacterSheet {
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
    combat: { defense: 10 + Math.floor((attributes.dexterity - 10) / 2), initiative: "1d20+DES", speed: "9m", resistances: "" },
    abilities: withStarterAbilities ? STARTER_ABILITIES[classId]() : [],
    inventory: [],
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

const KIND_IDS = ABILITY_KINDS.map((k) => k.id);
const EFFECT_IDS = ABILITY_EFFECTS.map((e) => e.id);
const TARGET_IDS = TARGETS.map((t) => t.id);
const RESOURCE_IDS = RESOURCES.map((r) => r.id);

function parseAbility(raw: unknown): Ability {
  const a = record(raw);
  const kind = oneOf(KIND_IDS, a.kind, "active");
  return {
    id: str(a.id) || newId("ab"),
    name: str(a.name, 60),
    kind,
    effect: oneOf(EFFECT_IDS, a.effect, kind === "attack" ? "damage" : "utility"),
    testFormula: str(a.testFormula, 40),
    powerFormula: str(a.powerFormula, 40),
    criticalFormula: str(a.criticalFormula, 40),
    condition: str(a.condition, 60),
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
      initiative: str(combat.initiative, 40) || fallback.combat.initiative,
      speed: str(combat.speed, 20) || "9m",
      resistances: str(combat.resistances, 200),
    },
    abilities: (Array.isArray(s.abilities) ? s.abilities : []).slice(0, LIMITS.abilities).map(parseAbility),
    inventory: (Array.isArray(s.inventory) ? s.inventory : []).slice(0, LIMITS.inventory).map((raw) => {
      const item = record(raw);
      return { id: str(item.id) || newId("it"), name: str(item.name, 60), quantity: int(item.quantity, 0, 9999, 1), notes: str(item.notes, 200) };
    }),
    gold: int(s.gold, 0, 9999999, 0),
    notes: str(s.notes, LIMITS.text),
  };
}
