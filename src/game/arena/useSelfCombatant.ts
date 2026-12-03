// Estado do próprio herói no campo de treino: recursos, condições, dano e cura recebidos,
// derrota e renascimento. É local: os outros jogadores veem as animações e a vida (vitals).
//
// Vida e condições mudam por funções que atualizam a ref antes do estado; assim dois golpes no
// mesmo quadro (ou um escudo absorvendo duas vezes) nunca leem um valor velho.

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { Attributes } from "../character/classes";
import type { PreviewRequest } from "../character/ModularCharacter";
import { rollFormula } from "../dice";
import { DAMAGE_LABEL, type DamageType, type EffectiveStats, type ResourceKind } from "../sheet";
import { STATUSES, TURN_SECONDS, type StatusId } from "../status";
import { AFFINITY_FLOAT, STATUS_DAMAGE, affinityMultiplier, has, mitigate, percentMultiplier, rollPotency, sumMechanic } from "./combat";
import { turnRegen } from "./encounter";
import { poolsFrom, withStatus, type ActiveStatus, type Fighter, type Pools } from "./fighters";
import type { PlayerState } from "./types";
import type { ArenaFeedback } from "./useArenaFeedback";

const RESPAWN_MS = 3500;
/** Recuperação no início de cada turno seu (fração do máximo). */
const TURN_REGEN = { mana: 0.12, stamina: 0.2 } as const;

const statusName = (id: StatusId) => STATUSES[id].label;

export interface NpcAttack {
  readonly npcName: string;
  readonly test: string;
  readonly damage: string;
  readonly damageType: DamageType | null;
  /** Atributos da criatura, para fórmulas como 1d20+FOR. */
  readonly attributes: Attributes | null;
  readonly statusId: StatusId | "none";
  /** Multiplicador de dano da criatura (Enfraquecido/Enfurecido). */
  readonly outgoing: number;
}

export interface DamageOptions {
  /** Tipo do dano (resistências e fraquezas). Sem tipo = perda comum. */
  readonly type?: DamageType | null;
  /** Condições (veneno, sangramento) passam pela armadura. */
  readonly ignoreArmor?: boolean;
}

interface Options {
  readonly fighter: Fighter;
  /** Defesa, armadura, máximos e afinidades já com o equipamento. */
  readonly stats: EffectiveStats;
  readonly player: PlayerState;
  /** Trocar de mapa também reinicia o herói. */
  readonly resetKey: unknown;
  readonly clockRef: MutableRefObject<number>;
  readonly combatRef: MutableRefObject<boolean>;
  readonly feedback: Pick<ArenaFeedback, "addFloating" | "addLog">;
}

export function useSelfCombatant({ fighter, stats, player, resetKey, clockRef, combatRef, feedback }: Options) {
  const { addFloating, addLog } = feedback;
  const [pools, setPools] = useState<Pools>(() => poolsFrom(fighter.sheet));
  const [statuses, setStatuses] = useState<readonly ActiveStatus[]>([]);
  const [dead, setDead] = useState(false);
  const [preview, setPreview] = useState<PreviewRequest | null>(null);

  const poolsRef = useRef(pools);
  const statusesRef = useRef(statuses);
  const deadRef = useRef(dead);
  const fighterRef = useRef(fighter);
  fighterRef.current = fighter;
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const updatePools = useCallback((recipe: (current: Pools) => Pools) => {
    poolsRef.current = recipe(poolsRef.current);
    setPools(poolsRef.current);
  }, []);

  const updateStatuses = useCallback((recipe: (current: readonly ActiveStatus[]) => readonly ActiveStatus[]) => {
    statusesRef.current = recipe(statusesRef.current);
    setStatuses(statusesRef.current);
  }, []);

  const markDead = useCallback((value: boolean) => {
    deadRef.current = value;
    setDead(value);
  }, []);

  // Reinicia ao trocar de herói ou de mapa (a ficha atualizada, ex. item gasto, não reinicia).
  useEffect(() => {
    updatePools(() => poolsFrom(fighterRef.current.sheet));
    updateStatuses(() => []);
    markDead(false);
  }, [fighter.id, resetKey, updatePools, updateStatuses, markDead]);

  // Velocidade conforme Lento/Acelerado.
  useEffect(() => {
    player.speedMultiplier = percentMultiplier(statuses, "speed");
  }, [player, statuses]);

  const head = useCallback((): [number, number, number] => [player.position.x, 2.6, player.position.z], [player]);

  const animate = useCallback((clip: string) => {
    setPreview((current) => ({ clip, repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));
  }, []);

  const applyStatus = useCallback((statusId: StatusId, potency: string, turns: number, source: string) => {
    if (fighterRef.current.sheet.combat.immunities.includes(statusId)) {
      addFloating("Imune", "status", head());
      addLog(`Imune a ${statusName(statusId)}.`, "info");
      return;
    }
    const shieldLeft = STATUSES[statusId].mechanic === "shield" ? Math.max(1, rollPotency(statusId, potency, fighterRef.current.attributes)) : undefined;
    const entry: ActiveStatus = { statusId, potency, turns: Math.max(1, turns), source, ...(shieldLeft ? { shieldLeft } : {}) };
    updateStatuses((current) => withStatus(current, entry));
    // No tempo real o atordoamento trava por segundos; no combate por turnos ele faz perder a vez.
    if (STATUSES[statusId].mechanic === "skipTurn" && !combatRef.current) {
      player.busyUntil = Math.max(player.busyUntil, clockRef.current + Math.max(1, turns) * TURN_SECONDS);
    }
    addFloating(shieldLeft ? `${statusName(statusId)} ${shieldLeft}` : statusName(statusId), "status", head());
  }, [addFloating, addLog, clockRef, combatRef, head, player, updateStatuses]);

  const heal = useCallback((amount: number, label: string) => {
    if (amount <= 0 || deadRef.current) return;
    updatePools((current) => ({ ...current, health: { ...current.health, current: Math.min(current.health.max, current.health.current + amount) } }));
    addFloating(`+${amount}`, "heal", head());
    addLog(`${label}: +${amount} de vida.`, "heal");
  }, [addFloating, addLog, head, updatePools]);

  const restore = useCallback((key: "mana" | "stamina", amount: number, label: string) => {
    if (amount <= 0 || deadRef.current) return;
    updatePools((current) => ({ ...current, [key]: { ...current[key], current: Math.min(current[key].max, current[key].current + amount) } }));
    addFloating(`+${amount} ${key === "mana" ? "MP" : "VG"}`, "heal", head());
    addLog(`${label}: +${amount} de ${key === "mana" ? "mana" : "vigor"}.`, "heal");
  }, [addFloating, addLog, head, updatePools]);

  const cleanse = useCallback((only: StatusId | "none", label: string) => {
    const removed = statusesRef.current.filter((s) => STATUSES[s.statusId].negative && (only === "none" || s.statusId === only));
    if (removed.length === 0) {
      addLog(`${label}: nada para curar.`, "info");
      return;
    }
    updateStatuses((current) => current.filter((s) => !removed.includes(s)));
    addFloating("Purificado", "heal", head());
    addLog(`${label}: removeu ${removed.map((s) => statusName(s.statusId)).join(", ")}.`, "heal");
  }, [addFloating, addLog, head, updateStatuses]);

  const respawn = useCallback((toCenter: boolean) => {
    if (toCenter) player.position.set(0, 0, 0);
    player.busyUntil = 0;
    updatePools(() => poolsFrom(fighterRef.current.sheet));
    markDead(false);
    animate("Spawn_Ground_Skeletons");
  }, [animate, markDead, player, updatePools]);
  const respawnRef = useRef(respawn);
  respawnRef.current = respawn;

  /** Perda direta de vida (custo de habilidade ou dano já reduzido). 0 de vida = derrotado. */
  const loseHealth = useCallback((amount: number, label: string) => {
    if (deadRef.current || amount <= 0) return;
    const hp = Math.max(0, poolsRef.current.health.current - amount);
    updatePools((current) => ({ ...current, health: { ...current.health, current: hp } }));
    addFloating(`-${amount}`, "damage", head());
    addLog(`${label}: você sofreu ${amount}.`, "hurt");
    if (hp > 0) return;
    markDead(true);
    updateStatuses(() => []);
    animate("Death_A");
    if (combatRef.current) {
      // No combate por turnos quem cai fica fora até a luta acabar.
      player.busyUntil = Number.POSITIVE_INFINITY;
      addLog("Você caiu! Fica fora até o fim do combate.", "hurt");
      return;
    }
    player.busyUntil = clockRef.current + RESPAWN_MS / 1000;
    addLog("Você foi derrotado! Renascendo no centro...", "hurt");
    window.setTimeout(() => respawnRef.current(true), RESPAWN_MS);
  }, [addFloating, addLog, animate, clockRef, combatRef, head, markDead, player, updatePools, updateStatuses]);

  /** Dano recebido: vulnerável, afinidade com o tipo, armadura e escudo, nessa ordem. */
  const damage = useCallback((raw: number, label: string, options: DamageOptions = {}) => {
    if (deadRef.current || raw <= 0) return;
    const type = options.type ?? null;
    const { multiplier, affinity } = affinityMultiplier(statsRef.current.affinities, type);
    if (affinity === "immune") {
      addFloating(AFFINITY_FLOAT.immune, "status", head());
      addLog(`${label}: você é imune a ${type ? DAMAGE_LABEL[type].toLowerCase() : "esse dano"}.`, "info");
      return;
    }
    if (affinity !== "normal") addFloating(AFFINITY_FLOAT[affinity], "status", [player.position.x, 3.2, player.position.z]);
    let amount = mitigate(raw, percentMultiplier(statusesRef.current, "incomingDamage") * multiplier, options.ignoreArmor ? 0 : statsRef.current.armor);
    const shield = statusesRef.current.find((s) => s.shieldLeft !== undefined);
    if (shield?.shieldLeft) {
      const absorbed = Math.min(shield.shieldLeft, amount);
      amount -= absorbed;
      const left = shield.shieldLeft - absorbed;
      updateStatuses((current) => (left > 0 ? current.map((s) => (s === shield ? { ...s, shieldLeft: left } : s)) : current.filter((s) => s !== shield)));
      if (absorbed > 0) addFloating(`(${absorbed})`, "status", head());
    }
    loseHealth(amount, label);
  }, [addFloating, addLog, head, loseHealth, player, updateStatuses]);

  /** Ataque de criatura contra este herói: teste contra a defesa, dano e talvez uma condição. */
  const receiveNpcAttack = useCallback((attack: NpcAttack) => {
    if (deadRef.current) return;
    const defense = statsRef.current.defense + sumMechanic(statusesRef.current, "defense");
    let test: ReturnType<typeof rollFormula>;
    let rolled: number;
    try {
      test = rollFormula(attack.test, attack.attributes ?? undefined);
      rolled = rollFormula(attack.damage, attack.attributes ?? undefined).total;
    } catch {
      addLog(`${attack.npcName} tem uma fórmula de ataque inválida.`, "info");
      return;
    }
    if (test.fumble || (!test.critical && test.total < defense)) {
      addFloating("Esquivou", "miss", head());
      addLog(`${attack.npcName} errou você (${test.total} vs DEF ${defense}).`, "miss");
      return;
    }
    damage(Math.round(rolled * attack.outgoing * (test.critical ? 2 : 1)), attack.npcName, { type: attack.damageType ?? null });
    if (attack.statusId !== "none" && Math.random() < 0.4 && !deadRef.current) {
      applyStatus(attack.statusId, "", 3, attack.npcName);
      addLog(`${attack.npcName} deixou você ${statusName(attack.statusId).toLowerCase()}.`, "hurt");
    }
  }, [addFloating, addLog, applyStatus, damage, head]);

  /** Vida não paga com o último ponto; os outros recursos podem zerar. */
  const canPay = useCallback((resource: ResourceKind, cost: number): boolean => {
    if (resource === "none" || cost <= 0) return true;
    const pool = poolsRef.current[resource].current;
    return resource === "health" ? pool > cost : pool >= cost;
  }, []);

  const spend = useCallback((resource: ResourceKind, cost: number, label: string) => {
    if (resource === "none" || cost <= 0) return;
    if (resource === "health") {
      loseHealth(cost, label);
      return;
    }
    updatePools((current) => ({ ...current, [resource]: { ...current[resource], current: Math.max(0, current[resource].current - cost) } }));
  }, [loseHealth, updatePools]);

  /** Tempo real: mana e vigor voltam aos poucos. */
  const regenTick = useCallback(() => {
    if (deadRef.current) return;
    updatePools((current) => ({
      ...current,
      mana: { ...current.mana, current: Math.min(current.mana.max, current.mana.current + 1) },
      stamina: { ...current.stamina, current: Math.min(current.stamina.max, current.stamina.current + 2) },
    }));
  }, [updatePools]);

  /** Combate por turnos: recuperação no início do seu turno. */
  const regenTurn = useCallback(() => {
    if (deadRef.current) return;
    updatePools((current) => ({
      ...current,
      mana: { ...current.mana, current: Math.min(current.mana.max, current.mana.current + turnRegen(current.mana.max, TURN_REGEN.mana)) },
      stamina: { ...current.stamina, current: Math.min(current.stamina.max, current.stamina.current + turnRegen(current.stamina.max, TURN_REGEN.stamina)) },
    }));
  }, [updatePools]);

  /**
   * Um turno das condições: dano/cura por turno e fim das que acabaram.
   * Devolve se estava atordoado e as condições que sobraram.
   */
  const tickStatuses = useCallback((): { stunned: boolean; remaining: readonly ActiveStatus[] } => {
    const current = statusesRef.current;
    const stunned = has(current, "skipTurn");
    for (const status of current) {
      const mechanic = STATUSES[status.statusId].mechanic;
      if (mechanic === "damageOverTime") damage(rollPotency(status.statusId, status.potency), statusName(status.statusId), { type: STATUS_DAMAGE[status.statusId] ?? null, ignoreArmor: true });
      if (mechanic === "healOverTime") heal(rollPotency(status.statusId, status.potency), statusName(status.statusId));
    }
    if (!deadRef.current) updateStatuses((list) => list.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0));
    return { stunned, remaining: statusesRef.current };
  }, [damage, heal, updateStatuses]);

  return {
    pools,
    statuses,
    dead,
    preview,
    poolsRef,
    statusesRef,
    deadRef,
    head,
    animate,
    applyStatus,
    heal,
    restore,
    cleanse,
    damage,
    loseHealth,
    respawn,
    receiveNpcAttack,
    canPay,
    spend,
    regenTick,
    regenTurn,
    tickStatuses,
  };
}

export type SelfCombatant = ReturnType<typeof useSelfCombatant>;
