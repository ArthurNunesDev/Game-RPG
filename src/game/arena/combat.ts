// Resolução de habilidades no campo de treino. Funções puras: recebem dados, devolvem o resultado.

import { isTwoHanded, type MainHandId } from "../character/catalog";
import type { Attributes } from "../character/classes";
import { rollFormula, type DiceRoll } from "../dice";
import type { Ability, ResourceKind } from "../sheet";
import { STATUSES, type StatusId, type StatusMechanic } from "../status";

/** Unidades de mundo por faixa de alcance escrita na ficha. */
export function rangeInUnits(range: string): number {
  const text = range.toLowerCase();
  if (/corpo|toque|adjacente/.test(text)) return 3.2;
  if (/curt/.test(text)) return 9;
  if (/m[ée]di/.test(text)) return 16;
  if (/long/.test(text)) return 26;
  const meters = text.match(/(\d+)\s*m/);
  if (meters) return Number(meters[1]) * 1.3;
  return 9;
}

/** Recarga em segundos: no campo de treino cada turno vale 2,5 s. */
export const cooldownSeconds = (ability: Ability) => Math.max(0.9, ability.cooldown * 2.5);

export const AREA_RADIUS = 3.5;

export function needsTarget(ability: Ability): boolean {
  if (ability.kind === "passive") return false;
  if (ability.target === "self" || ability.target === "allies") return false;
  return ability.effect === "damage" || ability.effect === "debuff" || ability.kind === "attack";
}

/** Animação adequada ao tipo de habilidade e à arma equipada. */
export function animationFor(ability: Ability, mainHand: MainHandId): string {
  if (ability.kind === "reaction") return "Block";
  if (ability.kind === "spell") {
    if (ability.effect === "damage" || ability.effect === "debuff") return "Spellcast_Shoot";
    if (ability.effect === "utility") return "Spellcast_Summon";
    return "Spellcast_Raise";
  }
  if (ability.kind === "attack" || ability.effect === "damage") {
    if (mainHand === "none") return "Unarmed_Melee_Attack_Punch_A";
    if (/crossbow/.test(mainHand)) return isTwoHanded(mainHand) ? "2H_Ranged_Shoot" : "1H_Ranged_Shoot";
    if (mainHand === "throwable") return "Throw";
    if (/wand|staff/.test(mainHand)) return "Spellcast_Shoot";
    return isTwoHanded(mainHand) ? "2H_Melee_Attack_Chop" : "1H_Melee_Attack_Slice_Diagonal";
  }
  if (ability.effect === "debuff") return "Taunt";
  if (ability.effect === "healing" || ability.effect === "buff") return "Spellcast_Raise";
  return "Use_Item";
}

export type HitResult =
  | { readonly kind: "miss" | "fumble"; readonly test: DiceRoll }
  | { readonly kind: "hit" | "crit"; readonly test: DiceRoll | null; readonly amount: number };

/** Teste de acerto contra a defesa do alvo e, se acertar, o dano (com extra no crítico). */
export function resolveAgainst(ability: Ability, attributes: Attributes, defense: number): HitResult {
  const test = ability.testFormula ? rollFormula(ability.testFormula, attributes) : null;
  if (test?.fumble) return { kind: "fumble", test };
  if (test && !test.critical && test.total < defense) return { kind: "miss", test };
  const base = ability.powerFormula ? Math.max(0, rollFormula(ability.powerFormula, attributes).total) : 0;
  const extra = test?.critical && ability.criticalFormula ? Math.max(0, rollFormula(ability.criticalFormula, attributes).total) : 0;
  return { kind: test?.critical ? "crit" : "hit", test, amount: base + extra };
}

export function rollHealing(ability: Ability, attributes: Attributes): number {
  return ability.powerFormula ? Math.max(0, rollFormula(ability.powerFormula, attributes).total) : 0;
}

export const RESOURCE_SHORT: Record<ResourceKind, string> = { none: "", mana: "MP", stamina: "VG", health: "PV" };

// --- Condições ----------------------------------------------------------------------

export interface StatusLike {
  readonly statusId: StatusId;
  readonly potency: string;
}

/** Potência numérica: rola fórmulas (1d4) ou lê números ("25", "-50"). */
export function rollPotency(statusId: StatusId, potency: string, attributes?: Attributes): number {
  const source = (potency || STATUSES[statusId].defaultPotency).trim();
  if (/^-?\d+$/.test(source)) return Number(source);
  try {
    return rollFormula(source, attributes).total;
  } catch {
    return 0;
  }
}

/** Soma das potências de um tipo de mecânica (ex.: bônus de defesa de Protegido). */
export function sumMechanic(statuses: readonly StatusLike[], mechanic: StatusMechanic): number {
  return statuses
    .filter((s) => STATUSES[s.statusId].mechanic === mechanic)
    .reduce((total, s) => total + rollPotency(s.statusId, s.potency), 0);
}

export function has(statuses: readonly StatusLike[], mechanic: StatusMechanic): boolean {
  return statuses.some((s) => STATUSES[s.statusId].mechanic === mechanic);
}

/** Multiplicador percentual: Enfraquecido 25 → ×0,75; Enfurecido -30 → ×1,3. */
export function percentMultiplier(statuses: readonly StatusLike[], mechanic: "outgoingDamage" | "incomingDamage" | "speed"): number {
  const total = statuses
    .filter((s) => STATUSES[s.statusId].mechanic === mechanic)
    .reduce((sum, s) => sum + rollPotency(s.statusId, s.potency), 0);
  return mechanic === "incomingDamage" ? Math.max(0, 1 + total / 100) : Math.max(0.1, 1 - total / 100);
}
