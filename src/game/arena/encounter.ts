// Combate por turnos: ordem de iniciativa, rodadas e economia de ações (estilo REALMS).
// Funções puras; quem decide e transmite o estado é o anfitrião da sala (useEncounter).

import type { Ability, ActionCost } from "../sheet";

export type CombatantKind = "player" | "npc";

export interface Combatant {
  /** clientId do jogador na sala ou id do boneco/criatura. */
  readonly id: string;
  readonly name: string;
  /** Jogadores: nome do herói (o `name` é o da conta). */
  readonly detail: string;
  readonly kind: CombatantKind;
  readonly initiative: number;
  readonly rollText: string;
  /** Desempate sorteado uma vez, para todos verem a mesma ordem. */
  readonly tiebreak: number;
}

export interface EncounterState {
  readonly id: string;
  readonly phase: "rolling" | "active";
  readonly round: number;
  readonly order: readonly Combatant[];
  readonly turnIndex: number;
  /** Date.now() do anfitrião quando o turno (ou a rolagem) começou. */
  readonly turnStartedAt: number;
}

/** Tempo para todos rolarem iniciativa antes de o anfitrião fechar a ordem. */
export const ROLLING_MS = 2200;
/** Turno de jogador parado por mais que isso passa sozinho (alguém saiu da aba, por ex.). */
export const PLAYER_TURN_LIMIT_MS = 90_000;
export const NPC_TURN_LIMIT_MS = 8_000;
/** Deslocamento de uma criatura por turno (unidades de mundo). */
export const NPC_MOVE_UNITS = 9;
/** Escala da ficha: 1 m ≈ 1,3 unidade (a mesma de rangeInUnits). */
const UNITS_PER_METER = 1.3;

export function sortByInitiative(list: readonly Combatant[]): Combatant[] {
  return [...list].sort((a, b) => b.initiative - a.initiative || b.tiebreak - a.tiebreak || a.id.localeCompare(b.id));
}

export function currentCombatant(state: EncounterState | null): Combatant | null {
  if (!state || state.phase !== "active") return null;
  return state.order[state.turnIndex] ?? null;
}

/** Identifica um turno específico (muda a cada passagem de vez, mesmo com uma pessoa só). */
export function turnKey(state: EncounterState | null): string {
  if (!state) return "";
  return state.phase === "rolling" ? `${state.id}:rolling` : `${state.id}:${state.round}:${state.turnIndex}`;
}

/** Passa a vez para o próximo que pode agir; vira a rodada ao fim da lista. `null` = ninguém pode agir. */
export function advanceTurn(state: EncounterState, canTakeTurn: (combatant: Combatant) => boolean, now: number): EncounterState | null {
  const total = state.order.length;
  if (total === 0) return null;
  let index = state.turnIndex;
  let round = state.round;
  for (let step = 0; step < total; step++) {
    index += 1;
    if (index >= total) {
      index = 0;
      round += 1;
    }
    const combatant = state.order[index];
    if (combatant && canTakeTurn(combatant)) return { ...state, phase: "active", turnIndex: index, round, turnStartedAt: now };
  }
  return null;
}

/** Fecha a rolagem: ordena e entrega o primeiro turno da rodada 1. */
export function beginEncounter(state: EncounterState, combatants: readonly Combatant[], canTakeTurn: (combatant: Combatant) => boolean, now: number): EncounterState | null {
  return advanceTurn({ ...state, phase: "active", round: 1, turnIndex: -1, order: sortByInitiative(combatants) }, canTakeTurn, now);
}

// --- Economia de ações -------------------------------------------------------------------

export interface TurnBudget {
  readonly standard: boolean;
  /** Ação de movimento: some ao andar ou ao usar algo que custe movimento. */
  readonly move: boolean;
  readonly bonus: boolean;
  /** Uma por rodada; volta no início do seu turno e pode ser usada fora dele. */
  readonly reaction: boolean;
}

export const FULL_BUDGET: TurnBudget = { standard: true, move: true, bonus: true, reaction: true };

export const ACTION_LABEL: Record<ActionCost, string> = {
  padrão: "Ação padrão",
  movimento: "Ação de movimento",
  bônus: "Ação bônus",
  reação: "Reação",
  livre: "Ação livre",
  completa: "Ação completa",
};

/** Usar um item consumível em combate custa a ação bônus. */
export const ITEM_ACTION: ActionCost = "bônus";

export function abilityActionCost(ability: Ability): ActionCost {
  return ability.kind === "reaction" ? "reação" : ability.actionCost;
}

/** Motivo de não poder pagar o custo agora; `null` = pode. */
export function blockReason(cost: ActionCost, budget: TurnBudget, context: { readonly myTurn: boolean; readonly moved: boolean }): string | null {
  if (cost === "reação") return budget.reaction ? null : "Você já usou sua reação nesta rodada.";
  if (!context.myTurn) return "Aguarde o seu turno.";
  switch (cost) {
    case "livre":
      return null;
    case "padrão":
      return budget.standard ? null : "Você já usou a ação padrão neste turno.";
    case "bônus":
      return budget.bonus ? null : "Você já usou a ação bônus neste turno.";
    case "movimento":
      return budget.move && !context.moved ? null : "A ação de movimento já foi usada (você se deslocou).";
    case "completa":
      return budget.standard && budget.move && !context.moved ? null : "Ação completa exige a ação padrão e o movimento livres.";
  }
}

export function spendAction(budget: TurnBudget, cost: ActionCost): TurnBudget {
  switch (cost) {
    case "reação":
      return { ...budget, reaction: false };
    case "padrão":
      return { ...budget, standard: false };
    case "bônus":
      return { ...budget, bonus: false };
    case "movimento":
      return { ...budget, move: false };
    case "completa":
      return { ...budget, standard: false, move: false };
    case "livre":
      return budget;
  }
}

/** Deslocamento por turno a partir do campo "Deslocamento" da ficha (ex.: "9m"). */
export function movementUnits(speed: string, multiplier: number): number {
  const match = speed.replace(",", ".").match(/\d+(?:\.\d+)?/);
  const meters = match ? Number(match[0]) : 9;
  return Math.max(0, (Number.isFinite(meters) ? meters : 9) * UNITS_PER_METER * multiplier);
}

/** Recuperação de mana/vigor no início do turno (no tempo real ela é contínua). */
export function turnRegen(max: number, ratio: number): number {
  return max > 0 ? Math.max(1, Math.round(max * ratio)) : 0;
}

/** Ponto até onde uma criatura anda em direção ao alvo, parando ao chegar no alcance. */
export function stepToward(from: readonly [number, number], to: readonly [number, number], maxDistance: number, stopAt: number): [number, number] {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const distance = Math.hypot(dx, dz);
  const travel = Math.min(maxDistance, Math.max(0, distance - stopAt));
  if (distance < 1e-4 || travel <= 0) return [from[0], from[1]];
  return [from[0] + (dx / distance) * travel, from[1] + (dz / distance) * travel];
}
