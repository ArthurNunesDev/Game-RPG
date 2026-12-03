// Liga o combate por turnos (useEncounter) ao herói local e às criaturas: início do seu turno,
// vez das criaturas (só o anfitrião executa), economia de ações, recargas em turnos e deslocamento.

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { rollFormula } from "../dice";
import type { Ability, ActionCost } from "../sheet";
import { percentMultiplier } from "./combat";
import {
  FULL_BUDGET,
  NPC_MOVE_UNITS,
  PLAYER_TURN_LIMIT_MS,
  blockReason,
  movementUnits,
  spendAction,
  stepToward,
  type Combatant,
  type TurnBudget,
} from "./encounter";
import type { Fighter } from "./fighters";
import { CREATURE_RADIUS, pushOutOfCircles, resolveCollisions, type ArenaMap } from "./generateMap";
import type { PlayerState } from "./types";
import type { ArenaFeedback } from "./useArenaFeedback";
import type { PeerInfo, RemoteState, RoomEvent } from "./useArenaRoom";
import type { ArenaTargets } from "./useArenaTargets";
import { useEncounter, type EncounterNpc } from "./useEncounter";
import type { SelfCombatant } from "./useSelfCombatant";

const NPC_WALK_SPEED = 3.4;
const NPC_ATTACK_DELAY_MS = 450;

export type NpcAttackEvent = Extract<RoomEvent, { type: "npcAttack" }>;

export interface RoomLink {
  readonly clientId: string;
  readonly isHost: boolean;
  readonly hostId: string;
  readonly peers: readonly PeerInfo[];
  readonly remoteStates: MutableRefObject<Map<string, RemoteState>>;
  send(event: RoomEvent): void;
}

interface Options {
  readonly room: RoomLink;
  /** Versão do elenco de criaturas (vai junto do estado das criaturas). */
  readonly rosterVersion: number;
  readonly myName: string;
  readonly fighter: Fighter;
  readonly player: PlayerState;
  readonly map: ArenaMap;
  readonly self: SelfCombatant;
  readonly targets: ArenaTargets;
  readonly combatRef: MutableRefObject<boolean>;
  readonly feedback: Pick<ArenaFeedback, "addLog" | "showBanner" | "setMessage">;
}

/** Rola uma fórmula de iniciativa; fórmula inválida na ficha vira 1d20 puro. */
export function rollInitiative(formula: string, attributes: Parameters<typeof rollFormula>[1]): { total: number; text: string } {
  try {
    const roll = rollFormula(formula || "1d20", attributes);
    const dice = roll.rolls.map((r) => r.value).join("+");
    const modifier = roll.modifier ? `${roll.modifier > 0 ? "+" : ""}${roll.modifier}` : "";
    return { total: roll.total, text: ` (${roll.formula}: ${dice}${modifier})` };
  } catch {
    return { total: 1 + Math.floor(Math.random() * 20), text: " (1d20)" };
  }
}

export function useTurnCombat(options: Options) {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const { room, player, self, combatRef } = options;

  const [budget, setBudget] = useState<TurnBudget>(FULL_BUDGET);
  const [turnCooldowns, setTurnCooldowns] = useState<Readonly<Record<string, number>>>({});
  const [moveMax, setMoveMax] = useState(0);
  const budgetRef = useRef(budget);
  const turnCooldownsRef = useRef(turnCooldowns);
  const moveMaxRef = useRef(moveMax);

  const commitBudget = useCallback((next: TurnBudget) => {
    budgetRef.current = next;
    setBudget(next);
  }, []);
  const commitCooldowns = useCallback((next: Readonly<Record<string, number>>) => {
    turnCooldownsRef.current = next;
    setTurnCooldowns(next);
  }, []);
  const commitMoveMax = useCallback((next: number) => {
    moveMaxRef.current = next;
    setMoveMax(next);
  }, []);

  const onTurnRef = useRef<(combatant: Combatant, round: number) => void>(() => undefined);
  const onEndRef = useRef<(reason: string) => void>(() => undefined);

  const encounterApi = useEncounter({
    clientId: room.clientId,
    selfName: options.myName,
    selfHero: options.fighter.name,
    isHost: room.isHost,
    hostId: room.hostId,
    peers: room.peers,
    selfVitals: { hp: self.pools.health.current, hpMax: self.pools.health.max, dead: self.dead },
    send: room.send,
    rollSelfInitiative: () => {
      const { fighter } = optionsRef.current;
      return rollInitiative(fighter.sheet.combat.initiative, fighter.attributes);
    },
    npcs: () => {
      const { targets } = optionsRef.current;
      return targets.targetsRef.current.map((t): EncounterNpc => ({
        id: t.id,
        name: t.name,
        alive: !t.dead,
        rollInitiative: () => {
          const def = targets.defFor(t.id);
          return rollInitiative(def.initiative, def.attributes ?? undefined);
        },
      }));
    },
    log: (text, tone) => optionsRef.current.feedback.addLog(text, tone),
    onTurn: (combatant, state) => onTurnRef.current(combatant, state.round),
    onEnd: (reason) => onEndRef.current(reason),
  });
  const { encounter, isMyTurn } = encounterApi;
  const inCombat = encounter !== null;
  combatRef.current = inCombat;
  const apiRef = useRef(encounterApi);
  apiRef.current = encounterApi;

  const sendTargets = useCallback(() => {
    const { room: link, targets, rosterVersion } = optionsRef.current;
    link.send({ type: "targets", from: link.clientId, rosterVersion, targets: targets.snapshot() });
  }, []);

  /** Já andou neste turno (perde as ações de movimento e completa). */
  const movedThisTurn = useCallback(() => {
    const budgetLeft = optionsRef.current.player.moveBudget;
    return budgetLeft !== null && budgetLeft < moveMaxRef.current - 0.05;
  }, []);

  const endMyTurn = useCallback(() => {
    if (!apiRef.current.isMyTurn) return;
    optionsRef.current.player.moveBudget = 0;
    apiRef.current.endMyTurn();
  }, []);

  /** Início do seu turno: ações renovadas, recuperação, condições e deslocamento. */
  const startMyTurn = useCallback(() => {
    const { self: me, player: hero, fighter, feedback } = optionsRef.current;
    if (me.deadRef.current) {
      endMyTurn();
      return;
    }
    commitBudget(FULL_BUDGET);
    commitCooldowns(Object.fromEntries(Object.entries(turnCooldownsRef.current).map(([id, turns]) => [id, turns - 1] as const).filter(([, turns]) => turns > 0)));
    me.regenTurn();
    const { stunned, remaining } = me.tickStatuses();
    const units = movementUnits(fighter.sheet.combat.speed, percentMultiplier(remaining, "speed"));
    commitMoveMax(units);
    if (me.deadRef.current) {
      hero.moveBudget = 0;
      window.setTimeout(endMyTurn, 900);
      return;
    }
    hero.busyUntil = 0;
    hero.moveBudget = stunned ? 0 : units;
    if (stunned) {
      feedback.addLog("Você está atordoado e perde a vez.", "hurt");
      feedback.showBanner("Atordoado — perdeu a vez");
      window.setTimeout(endMyTurn, 1400);
      return;
    }
    feedback.setMessage("");
    feedback.showBanner("Seu turno!");
  }, [commitBudget, commitCooldowns, commitMoveMax, endMyTurn]);

  /** Vez de uma criatura (só o anfitrião executa): condições, aproximação e ataque. */
  const runNpcTurn = useCallback((npcId: string) => {
    const { room: link, targets, self: me, player: hero, map, feedback } = optionsRef.current;
    const finish = (delay: number) => window.setTimeout(() => apiRef.current.hostEndTurn(npcId), delay);
    const npc = targets.targetsRef.current.find((t) => t.id === npcId);
    if (!npc || npc.dead) return finish(300);
    const def = targets.defFor(npcId);

    const start = targets.npcTurnStart(npcId);
    if (start.ticks.length > 0) link.send({ type: "hits", from: link.clientId, fromName: "Condições", ability: "condições", hits: start.ticks });
    if (start.dead) return finish(900);
    if (start.stunned) {
      feedback.addLog(`${npc.name} está atordoado e perde a vez.`, "info");
      sendTargets();
      return finish(1000);
    }

    // Alvo: o herói de pé mais próximo entre os que estão no combate.
    const order = apiRef.current.encounter?.order ?? [];
    const fighting = new Set(order.filter((c) => c.kind === "player").map((c) => c.id));
    const candidates: Array<{ id: string; x: number; z: number }> = [];
    if (fighting.has(link.clientId) && !me.deadRef.current) candidates.push({ id: link.clientId, x: hero.position.x, z: hero.position.z });
    for (const peer of link.peers) {
      const state = link.remoteStates.current.get(peer.id);
      if (state && fighting.has(peer.id) && !apiRef.current.vitals[peer.id]?.dead) candidates.push({ id: peer.id, x: state.x, z: state.z });
    }
    const from: [number, number] = [npc.position[0], npc.position[2]];
    const distance = (c: { x: number; z: number }) => Math.hypot(c.x - from[0], c.z - from[1]);
    const victim = [...candidates].sort((a, b) => distance(a) - distance(b))[0];
    if (!victim) {
      sendTargets();
      return finish(600);
    }

    const range = def.attack.range;
    const [stepX, stepZ] = stepToward(from, [victim.x, victim.z], NPC_MOVE_UNITS, range * 0.8);
    // Não para em cima de outra criatura nem dentro de árvores e pedras.
    const others = targets.targetsRef.current.filter((t) => t.id !== npcId && !t.dead).map((t) => ({ x: t.position[0], z: t.position[2], radius: CREATURE_RADIUS }));
    const [freeX, freeZ] = pushOutOfCircles(stepX, stepZ, CREATURE_RADIUS, others);
    const [x, z] = resolveCollisions(freeX, freeZ, 0.6, map);
    const walked = Math.hypot(x - from[0], z - from[1]);
    targets.patch(npcId, () => ({ position: [x, 0, z], facing: Math.atan2(victim.x - x, victim.z - z) }));
    sendTargets();

    return window.setTimeout(() => {
      const current = optionsRef.current.targets.targetsRef.current.find((t) => t.id === npcId);
      if (!current || current.dead) return finish(200);
      if (Math.hypot(victim.x - x, victim.z - z) > range + 0.3) {
        optionsRef.current.feedback.addLog(`${npc.name} avança${walked > 0.5 ? "" : ", mas não alcança ninguém"}.`, "info");
        return finish(400);
      }
      optionsRef.current.targets.animate(npcId, def.attack.clip);
      const attack: NpcAttackEvent = {
        type: "npcAttack",
        from: link.clientId,
        npcId,
        npcName: npc.name,
        to: victim.id,
        test: def.attack.test,
        damage: def.attack.damage,
        damageType: def.attack.damageType,
        attributes: def.attributes,
        statusId: def.attack.statusId,
        clip: def.attack.clip,
        outgoing: percentMultiplier(current.statuses, "outgoingDamage"),
      };
      link.send(attack);
      if (victim.id === link.clientId) window.setTimeout(() => optionsRef.current.self.receiveNpcAttack(attack), NPC_ATTACK_DELAY_MS);
      return finish(1600);
    }, Math.min(3000, (walked / NPC_WALK_SPEED) * 1000) + 150);
  }, [sendTargets]);

  onTurnRef.current = (combatant, round) => {
    const { room: link, feedback } = optionsRef.current;
    const mine = combatant.kind === "player" && combatant.id === link.clientId;
    const who = mine ? "seu turno" : `vez de ${combatant.kind === "player" ? `${combatant.name} (${combatant.detail})` : combatant.name}`;
    feedback.addLog(`Rodada ${round} · ${who}.`, "turn");
    if (mine) startMyTurn();
    else if (combatant.kind === "npc" && link.isHost) runNpcTurn(combatant.id);
  };

  onEndRef.current = (reason) => {
    const { feedback, player: hero, targets, self: me } = optionsRef.current;
    if (reason) {
      feedback.addLog(reason, "turn");
      feedback.showBanner(reason);
    }
    commitBudget(FULL_BUDGET);
    commitCooldowns({});
    commitMoveMax(0);
    hero.moveBudget = null;
    // Campo de treino: depois da luta tudo volta ao normal.
    targets.reset();
    if (me.deadRef.current) me.respawn(false);
  };

  /** Ataque de criatura anunciado pelo anfitrião: todos animam, só o alvo rola a defesa. */
  const handleNpcAttack = useCallback((event: NpcAttackEvent) => {
    const { room: link, targets, self: me } = optionsRef.current;
    if (event.from !== link.hostId) return;
    targets.animate(event.npcId, event.clip);
    if (event.to === link.clientId) window.setTimeout(() => me.receiveNpcAttack(event), NPC_ATTACK_DELAY_MS);
  }, []);

  // Fora do seu turno não anda; fora de combate anda livre.
  useEffect(() => {
    if (!inCombat) player.moveBudget = null;
    else if (!isMyTurn) player.moveBudget = 0;
  }, [inCombat, isMyTurn, player]);

  // Vida para a ordem de iniciativa dos outros (e para o anfitrião saber quem caiu).
  const hp = self.pools.health.current;
  const hpMax = self.pools.health.max;
  const { send, clientId } = room;
  useEffect(() => {
    if (!inCombat) return;
    send({ type: "vitals", from: clientId, hp, hpMax, dead: self.dead });
  }, [inCombat, hp, hpMax, self.dead, send, clientId]);

  /** O que impede de pagar este custo agora (null = pode). Fora de combate, nada impede. */
  const turnBlock = useCallback((cost: ActionCost): string | null => {
    const api = apiRef.current;
    if (!api.encounter) return null;
    if (api.encounter.phase !== "active") return "Aguarde a rolagem de iniciativa.";
    if (!api.inOrder) return "Combate em andamento — você entra no próximo.";
    return blockReason(cost, budgetRef.current, { myTurn: api.isMyTurn, moved: movedThisTurn() });
  }, [movedThisTurn]);

  const payTurnAction = useCallback((cost: ActionCost) => {
    if (!apiRef.current.encounter) return;
    commitBudget(spendAction(budgetRef.current, cost));
    if (cost === "movimento" || cost === "completa") optionsRef.current.player.moveBudget = 0;
  }, [commitBudget]);

  /** Recarga em turnos: conta a partir do seu próximo turno. */
  const startCooldown = useCallback((ability: Ability) => {
    if (ability.cooldown > 0) commitCooldowns({ ...turnCooldownsRef.current, [ability.id]: ability.cooldown });
  }, [commitCooldowns]);

  const turnSecondsLeft = isMyTurn && encounter
    ? Math.max(0, Math.ceil((PLAYER_TURN_LIMIT_MS - (Date.now() - encounter.turnStartedAt)) / 1000))
    : null;

  return {
    encounter,
    current: encounterApi.current,
    vitals: encounterApi.vitals,
    inOrder: encounterApi.inOrder,
    isMyTurn,
    inCombat,
    start: encounterApi.start,
    stop: encounterApi.stop,
    handleEvent: encounterApi.handleEvent,
    handleNpcAttack,
    budget,
    turnCooldowns,
    moveMax,
    turnSecondsLeft,
    endMyTurn,
    turnBlock,
    payTurnAction,
    startCooldown,
  };
}

export type TurnCombat = ReturnType<typeof useTurnCombat>;
