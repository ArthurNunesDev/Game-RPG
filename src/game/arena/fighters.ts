// Heróis de exemplo, bonecos de treino e utilidades de estado do campo de treino.

import { makeAppearance, type CharacterAppearance } from "../character/appearance";
import { CLASSES, CLASS_IDS, type Attributes, type ClassId } from "../character/classes";
import { createSheet, effectiveStats, type Affinities, type CharacterSheet, type DamageType, type ResourceKind } from "../sheet";
import type { StatusId } from "../status";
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
