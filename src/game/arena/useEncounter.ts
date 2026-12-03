// Combate por turnos na sala do campo de treino.
//
// O anfitrião é a autoridade: abre a rolagem de iniciativa, fecha a ordem, passa a vez, pula quem
// caiu ou saiu e encerra com vitória/derrota. Os demais só pedem (iniciar, encerrar, passar a vez),
// mandam a própria iniciativa e a própria vida. O estado é reenviado a cada poucos segundos, então
// quem entra no meio ou herda o papel de anfitrião se sincroniza sozinho.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { newId } from "../sheet";
import {
  NPC_TURN_LIMIT_MS,
  PLAYER_TURN_LIMIT_MS,
  ROLLING_MS,
  advanceTurn,
  beginEncounter,
  currentCombatant,
  turnKey,
  type Combatant,
  type EncounterState,
} from "./encounter";
import type { PeerInfo, RoomEvent } from "./useArenaRoom";

export interface Vitals {
  readonly hp: number;
  readonly hpMax: number;
  readonly dead: boolean;
}

export interface EncounterNpc {
  readonly id: string;
  readonly name: string;
  readonly alive: boolean;
  rollInitiative(): { total: number; text: string };
}

interface Options {
  readonly clientId: string;
  readonly selfName: string;
  readonly selfHero: string;
  readonly isHost: boolean;
  readonly hostId: string;
  readonly peers: readonly PeerInfo[];
  readonly selfVitals: Vitals;
  send(event: RoomEvent): void;
  rollSelfInitiative(): { total: number; text: string };
  /** Criaturas da sala (só o anfitrião consulta). */
  npcs(): readonly EncounterNpc[];
  log(text: string, tone: "info" | "turn" | "heal" | "hurt"): void;
  /** Chamado em todos os clientes a cada nova vez (inclusive a sua). */
  onTurn(combatant: Combatant, state: EncounterState): void;
  /** Combate acabou (por qualquer motivo). */
  onEnd(reason: string): void;
}

const REBROADCAST_MS = 3000;
const WATCHDOG_MS = 500;

export function useEncounter(options: Options) {
  const [encounter, setEncounter] = useState<EncounterState | null>(null);
  const [vitals, setVitals] = useState<Record<string, Vitals>>({});
  const encounterRef = useRef(encounter);
  encounterRef.current = encounter;
  const vitalsRef = useRef(vitals);
  vitalsRef.current = vitals;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const initiatives = useRef(new Map<string, { total: number; text: string }>());
  const lastBroadcast = useRef(0);

  // --- Anfitrião ----------------------------------------------------------------------------

  const broadcast = useCallback((state: EncounterState | null, reason = "") => {
    const { send, clientId } = optionsRef.current;
    lastBroadcast.current = Date.now();
    encounterRef.current = state;
    setEncounter(state);
    send({ type: "encounter", from: clientId, state, reason });
    if (!state) optionsRef.current.onEnd(reason);
  }, []);

  const isPresent = useCallback((id: string) => {
    const { clientId, peers } = optionsRef.current;
    return id === clientId || peers.some((peer) => peer.id === id);
  }, []);

  const playerDead = useCallback((id: string) => {
    const { clientId, selfVitals } = optionsRef.current;
    return id === clientId ? selfVitals.dead : vitalsRef.current[id]?.dead === true;
  }, []);

  const canTakeTurn = useCallback((combatant: Combatant) => {
    if (combatant.kind === "npc") return optionsRef.current.npcs().some((npc) => npc.id === combatant.id && npc.alive);
    return isPresent(combatant.id) && !playerDead(combatant.id);
  }, [isPresent, playerDead]);

  /** Vitória/derrota; devolve o motivo se o combate deve acabar. */
  const outcome = useCallback((state: EncounterState): string | null => {
    const npcs = state.order.filter((c) => c.kind === "npc");
    const players = state.order.filter((c) => c.kind === "player" && isPresent(c.id));
    if (npcs.length > 0 && npcs.every((c) => !canTakeTurn(c))) return "Vitória! Todos os inimigos foram derrotados.";
    if (players.length === 0) return "Não restou nenhum jogador no combate.";
    if (players.every((c) => playerDead(c.id))) return "Derrota... todos os heróis caíram.";
    return null;
  }, [canTakeTurn, isPresent, playerDead]);

  const hostAdvance = useCallback((note = "") => {
    const state = encounterRef.current;
    if (!state || state.phase !== "active") return;
    const finished = outcome(state);
    if (finished) return broadcast(null, finished);
    if (note) optionsRef.current.log(note, "info");
    const next = advanceTurn(state, canTakeTurn, Date.now());
    broadcast(next, next ? "" : "Ninguém mais pode agir.");
  }, [broadcast, canTakeTurn, outcome]);

  const hostFinalizeRolling = useCallback(() => {
    const state = encounterRef.current;
    if (!state || state.phase !== "rolling") return;
    const { clientId, selfName, selfHero, peers, npcs } = optionsRef.current;
    const players: Combatant[] = [{ id: clientId, name: selfName, detail: selfHero }, ...peers.map((p) => ({ id: p.id, name: p.name, detail: p.heroName }))].map((p) => {
      // Quem não respondeu a tempo (aba em segundo plano, por ex.) recebe uma rolagem simples.
      const rolled = initiatives.current.get(p.id) ?? fallbackInitiative();
      return { ...p, kind: "player" as const, initiative: rolled.total, rollText: rolled.text, tiebreak: Math.random() };
    });
    const enemies: Combatant[] = npcs().filter((npc) => npc.alive).map((npc) => {
      const rolled = npc.rollInitiative();
      return { id: npc.id, name: npc.name, detail: "", kind: "npc" as const, initiative: rolled.total, rollText: rolled.text, tiebreak: Math.random() };
    });
    if (enemies.length === 0) return broadcast(null, "Não há inimigos de pé para combater.");
    const started = beginEncounter(state, [...players, ...enemies], canTakeTurn, Date.now());
    broadcast(started, started ? "" : "Ninguém pode agir.");
  }, [broadcast, canTakeTurn]);

  const hostHandleRequest = useCallback((action: "start" | "stop" | "endTurn", from: string, fromName: string) => {
    const state = encounterRef.current;
    if (action === "start") {
      if (state) return;
      initiatives.current.clear();
      broadcast({ id: newId("enc"), phase: "rolling", round: 0, order: [], turnIndex: -1, turnStartedAt: Date.now() });
      return;
    }
    if (!state) return;
    if (action === "stop") return broadcast(null, `${fromName} encerrou o combate.`);
    const current = currentCombatant(state);
    if (current?.kind === "player" && current.id === from) hostAdvance();
  }, [broadcast, hostAdvance]);

  // Vigia do anfitrião: fecha a rolagem, pula ausentes/derrotados, aplica limite de tempo e
  // reenvia o estado para quem chegou depois.
  useEffect(() => {
    if (!options.isHost) return undefined;
    const timer = window.setInterval(() => {
      const state = encounterRef.current;
      if (!state) return;
      const now = Date.now();
      if (state.phase === "rolling") {
        if (now - state.turnStartedAt >= ROLLING_MS) hostFinalizeRolling();
        return;
      }
      const finished = outcome(state);
      if (finished) return broadcast(null, finished);
      const current = currentCombatant(state);
      if (!current || !canTakeTurn(current)) {
        hostAdvance(current ? `${current.name} não pode agir; a vez passou.` : "");
        return;
      }
      const limit = current.kind === "npc" ? NPC_TURN_LIMIT_MS : PLAYER_TURN_LIMIT_MS;
      if (now - state.turnStartedAt > limit) {
        hostAdvance(`Tempo esgotado para ${current.name}.`);
        return;
      }
      if (now - lastBroadcast.current > REBROADCAST_MS) {
        lastBroadcast.current = now;
        optionsRef.current.send({ type: "encounter", from: optionsRef.current.clientId, state, reason: "" });
      }
    }, WATCHDOG_MS);
    return () => window.clearInterval(timer);
  }, [options.isHost, broadcast, canTakeTurn, hostAdvance, hostFinalizeRolling, outcome]);

  // --- Todos os clientes -----------------------------------------------------------------------

  /** Trata eventos de combate vindos da sala. Devolve true se o evento era deste módulo. */
  const handleEvent = useCallback((event: RoomEvent): boolean => {
    const { isHost, hostId } = optionsRef.current;
    switch (event.type) {
      case "encounter": {
        if (event.from !== hostId) return true;
        const previous = encounterRef.current;
        encounterRef.current = event.state;
        setEncounter(event.state);
        if (previous && !event.state) optionsRef.current.onEnd(event.reason);
        return true;
      }
      case "encounterRequest":
        if (isHost) hostHandleRequest(event.action, event.from, event.fromName);
        return true;
      case "initiative":
        if (isHost && encounterRef.current?.id === event.encounterId) initiatives.current.set(event.from, { total: event.total, text: event.text });
        return true;
      case "vitals":
        setVitals((current) => ({ ...current, [event.from]: { hp: event.hp, hpMax: event.hpMax, dead: event.dead } }));
        return true;
      default:
        return false;
    }
  }, [hostHandleRequest]);

  const request = useCallback((action: "start" | "stop" | "endTurn") => {
    const { isHost, clientId, selfName, send } = optionsRef.current;
    if (isHost) hostHandleRequest(action, clientId, selfName);
    else send({ type: "encounterRequest", from: clientId, fromName: selfName, action });
  }, [hostHandleRequest]);

  // Reações a cada mudança de vez: rolar a própria iniciativa, anunciar o turno.
  const key = turnKey(encounter);
  const rolledFor = useRef("");
  useEffect(() => {
    if (!encounter) return;
    const { clientId, isHost, send, rollSelfInitiative, log, onTurn } = optionsRef.current;
    if (encounter.phase === "rolling") {
      if (rolledFor.current === encounter.id) return;
      rolledFor.current = encounter.id;
      const rolled = rollSelfInitiative();
      log(`Combate! Sua iniciativa: ${rolled.total}${rolled.text}.`, "turn");
      if (isHost) initiatives.current.set(clientId, rolled);
      else send({ type: "initiative", from: clientId, encounterId: encounter.id, total: rolled.total, text: rolled.text });
      return;
    }
    const current = currentCombatant(encounter);
    if (current) onTurn(current, encounter);
    // Só a troca de vez interessa; o estado reenviado igual não repete o anúncio.
  }, [key]);

  /** Anfitrião encerra a vez de uma criatura depois que ela agiu. */
  const hostEndTurn = useCallback((combatantId: string) => {
    const current = currentCombatant(encounterRef.current);
    if (optionsRef.current.isHost && current?.id === combatantId) hostAdvance();
  }, [hostAdvance]);

  const current = currentCombatant(encounter);
  const inOrder = useMemo(() => !!encounter?.order.some((c) => c.id === options.clientId), [encounter, options.clientId]);

  return {
    encounter,
    current,
    vitals,
    /** Participa da ordem atual (quem entrou no meio só assiste até o próximo combate). */
    inOrder,
    isMyTurn: current?.kind === "player" && current.id === options.clientId,
    handleEvent,
    start: () => request("start"),
    stop: () => request("stop"),
    endMyTurn: () => request("endTurn"),
    hostEndTurn,
  };
}

function fallbackInitiative(): { total: number; text: string } {
  const total = 1 + Math.floor(Math.random() * 20);
  return { total, text: " (1d20, automática)" };
}
