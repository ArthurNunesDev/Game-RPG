// Heróis de exemplo, bonecos de treino e utilidades de estado do campo de treino.

import { makeAppearance, parseAppearance, type CharacterAppearance } from "../character/appearance";
import { ATTRIBUTES, CLASSES, CLASS_IDS, type Attributes, type ClassId } from "../character/classes";
import { isValidFormula } from "../dice";
import { DAMAGE_TYPE_IDS, createSheet, effectiveStats, parseAffinityMap, type Affinities, type CharacterSheet, type DamageType, type ResourceKind } from "../sheet";
import { isStatusId, type StatusId } from "../status";
import { animationFor, rangeInUnits } from "./combat";
import type { TargetStatus } from "./types";

export interface Fighter {
  readonly id: string;
  readonly name: string;
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
  readonly sheet: CharacterSheet;
}

export interface LogEntry {
  readonly id: string;
  readonly text: string;
  readonly tone: "hit" | "crit" | "miss" | "heal" | "info" | "hurt" | "turn";
}

export interface ActiveStatus extends TargetStatus {
  readonly source: string;
  /** Pontos restantes do Escudo. */
  readonly shieldLeft?: number;
}

export type Pools = Record<Exclude<ResourceKind, "none">, { current: number; max: number }>;

export interface DummyAttack {
  readonly range: number;
  readonly test: string;
  readonly damage: string;
  readonly damageType: DamageType;
  readonly statusId: StatusId | "none";
  readonly clip: string;
}

export interface DummyDef {
  readonly name: string;
  readonly appearance: CharacterAppearance;
  readonly hp: number;
  readonly defense: number;
  readonly armor: number;
  readonly affinities: Affinities;
  /** Fórmula de iniciativa e atributos usados nela (criaturas do bestiário têm ficha). */
  readonly initiative: string;
  readonly attributes: Attributes | null;
  readonly attack: DummyAttack;
}

export const DEMO_FIGHTERS: readonly Fighter[] = CLASS_IDS.map((classId) => ({
  id: `demo-${classId}`,
  name: CLASSES[classId].name,
  classId,
  attributes: CLASSES[classId].base,
  appearance: CLASSES[classId].preset,
  sheet: createSheet(classId, CLASSES[classId].base),
}));

export const TRAINING_DUMMIES: readonly DummyDef[] = [
  {
    name: "Esqueleto de treino",
    appearance: makeAppearance({ head: "skeleton_minion", body: "skeleton_minion", arms: "skeleton_minion", legs: "skeleton_minion", headwear: "none", cape: "skeleton_minion_cloak", mainHand: "bone_axe", offHand: "none" }),
    hp: 50,
    defense: 11,
    armor: 0,
    // Esqueletos: flechas e veneno pouco adiantam; maças e magia sagrada quebram ossos.
    affinities: { piercing: "resistant", poison: "immune", bludgeoning: "weak", radiant: "weak" },
    initiative: "1d20+1",
    attributes: null,
    attack: { range: 3.6, test: "1d20+3", damage: "1d6+2", damageType: "slashing", statusId: "none", clip: "1H_Melee_Attack_Chop" },
  },
  {
    name: "Guarda de ossos",
    appearance: CLASSES.death_knight.preset,
    hp: 80,
    defense: 14,
    armor: 1,
    affinities: { necrotic: "resistant", poison: "immune", radiant: "weak" },
    initiative: "1d20",
    attributes: null,
    attack: { range: 3.6, test: "1d20+4", damage: "1d8+2", damageType: "slashing", statusId: "bleeding", clip: "1H_Melee_Attack_Slice_Diagonal" },
  },
  {
    name: "Atirador esqueleto",
    appearance: makeAppearance({ head: "skeleton_rogue", body: "skeleton_rogue", arms: "skeleton_rogue", legs: "skeleton_rogue", headwear: "skeleton_rogue_hood", cape: "skeleton_rogue", mainHand: "bone_crossbow", offHand: "none" }),
    hp: 40,
    defense: 12,
    armor: 0,
    affinities: { piercing: "resistant", poison: "immune", bludgeoning: "weak" },
    initiative: "1d20+2",
    attributes: null,
    attack: { range: 15, test: "1d20+3", damage: "1d6", damageType: "piercing", statusId: "poisoned", clip: "2H_Ranged_Shoot" },
  },
];

/** Recursos cheios, com os máximos já somando o equipamento. */
export function poolsFrom(sheet: CharacterSheet): Pools {
  const { maxima } = effectiveStats(sheet);
  return {
    health: { current: maxima.health, max: maxima.health },
    mana: { current: maxima.mana, max: maxima.mana },
    stamina: { current: maxima.stamina, max: maxima.stamina },
  };
}

/** Adiciona ou renova uma condição (a mesma condição não acumula, só renova a duração). */
export function withStatus<T extends TargetStatus>(list: readonly T[], entry: T): T[] {
  return [...list.filter((s) => s.statusId !== entry.statusId), entry];
}

// --- Elenco de criaturas da sala -------------------------------------------------------------
//
// O mestre escolhe as criaturas (bonecos de treino ou fichas do bestiário) e o elenco viaja pela
// sala: vale o de versão mais nova. Quem chega recebe do anfitrião.

export const MAX_ROSTER = 8;

export interface Roster {
  /** Momento da escolha (Date.now()); 0 = bonecos de treino padrão. */
  readonly version: number;
  /** clientId de quem escolheu (desempate). */
  readonly author: string;
  readonly defs: readonly DummyDef[];
}

export const DEFAULT_ROSTER: Roster = { version: 0, author: "", defs: TRAINING_DUMMIES };

export function isNewerRoster(current: Roster, incoming: Roster): boolean {
  return incoming.version > current.version || (incoming.version === current.version && incoming.author > current.author);
}

/** Criatura do bestiário vira alvo: valores em jogo (com equipamento) e o primeiro ataque da ficha. */
export function dummyFromNpc(npc: { readonly name: string; readonly appearance: CharacterAppearance; readonly attributes: Attributes; readonly sheet: CharacterSheet }, index = 0): DummyDef {
  const firstAttack = npc.sheet.abilities.find((a) => a.kind === "attack" || a.effect === "damage");
  const fallback = TRAINING_DUMMIES[index % TRAINING_DUMMIES.length]!;
  const stats = effectiveStats(npc.sheet);
  return {
    name: npc.name,
    appearance: npc.appearance,
    hp: stats.maxima.health,
    defense: stats.defense,
    armor: stats.armor,
    affinities: stats.affinities,
    initiative: npc.sheet.combat.initiative || "1d20",
    attributes: npc.attributes,
    attack: firstAttack
      ? {
        range: rangeInUnits(firstAttack.range),
        test: firstAttack.testFormula || fallback.attack.test,
        damage: firstAttack.powerFormula || fallback.attack.damage,
        damageType: firstAttack.damageType,
        statusId: firstAttack.statusId,
        clip: animationFor(firstAttack, npc.appearance.parts.mainHand),
      }
      : fallback.attack,
  };
}

const ATTACK_CLIPS = new Set([
  "1H_Melee_Attack_Chop",
  "1H_Melee_Attack_Slice_Diagonal",
  "2H_Melee_Attack_Chop",
  "1H_Ranged_Shoot",
  "2H_Ranged_Shoot",
  "Unarmed_Melee_Attack_Punch_A",
  "Spellcast_Shoot",
  "Spellcast_Raise",
  "Spellcast_Summon",
  "Throw",
  "Taunt",
  "Block",
  "Use_Item",
]);

const asRecord = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const clampInt = (value: unknown, min: number, max: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback);
const safeFormula = (value: unknown, fallback: string) => (typeof value === "string" && value.trim() && value.length <= 40 && isValidFormula(value) ? value : fallback);

function parseLooseAttributes(raw: unknown): Attributes | null {
  const source = asRecord(raw);
  if (!ATTRIBUTES.every((key) => typeof source[key] === "number")) return null;
  return Object.fromEntries(ATTRIBUTES.map((key) => [key, clampInt(source[key], 1, 30, 10)])) as unknown as Attributes;
}

/** Valida um elenco vindo da rede; descarta entradas inválidas. */
export function parseRosterDefs(raw: unknown): DummyDef[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_ROSTER).flatMap((entry): DummyDef[] => {
    const d = asRecord(entry);
    let appearance: CharacterAppearance;
    try {
      appearance = parseAppearance(d.appearance);
    } catch {
      return [];
    }
    const attack = asRecord(d.attack);
    const fallback = TRAINING_DUMMIES[0]!.attack;
    const damageType = typeof attack.damageType === "string" && (DAMAGE_TYPE_IDS as readonly string[]).includes(attack.damageType) ? (attack.damageType as DamageType) : fallback.damageType;
    return [{
      name: typeof d.name === "string" && d.name.trim() ? d.name.trim().slice(0, 40) : "Criatura",
      appearance,
      hp: clampInt(d.hp, 1, 9999, 30),
      defense: clampInt(d.defense, 0, 99, 10),
      armor: clampInt(d.armor, 0, 50, 0),
      affinities: parseAffinityMap(d.affinities),
      initiative: safeFormula(d.initiative, "1d20"),
      attributes: parseLooseAttributes(d.attributes),
      attack: {
        range: typeof attack.range === "number" && Number.isFinite(attack.range) ? Math.min(40, Math.max(1, attack.range)) : fallback.range,
        test: safeFormula(attack.test, fallback.test),
        damage: safeFormula(attack.damage, fallback.damage),
        damageType,
        statusId: isStatusId(attack.statusId) ? attack.statusId : "none",
        clip: typeof attack.clip === "string" && ATTACK_CLIPS.has(attack.clip) ? attack.clip : fallback.clip,
      },
    }];
  });
}
