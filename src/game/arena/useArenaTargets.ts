// Bonecos e criaturas da sala: vida, condições, posição e animações.
// O anfitrião decide os ticks de condição e os movimentos; os golpes de cada jogador chegam
// como HitEvent e são aplicados igual em todos os clientes.

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { STATUSES, type StatusId } from "../status";
import { AFFINITY_FLOAT, AFFINITY_NOTE, STATUS_DAMAGE, affinityMultiplier, has, rollPotency } from "./combat";
import { TRAINING_DUMMIES, withStatus, type DummyDef } from "./fighters";
import { spotsFor, type ArenaMap } from "./generateMap";
import type { ArenaTarget } from "./types";
import type { ArenaFeedback } from "./useArenaFeedback";
import type { HitEvent, TargetSnapshot } from "./useArenaRoom";

const RESPAWN_MS = 4000;

const statusName = (id: StatusId) => STATUSES[id].label;

export function buildTargets(map: ArenaMap, defs: readonly DummyDef[]): ArenaTarget[] {
  // Uma criatura por entrada do elenco, espalhadas pelos lugares reservados do mapa.
  return spotsFor(map, defs.length).map((spot, index) => {
    const def = defs[index] ?? TRAINING_DUMMIES[0]!;
    return {
      id: `t${index}`,
      name: def.name,
      appearance: def.appearance,
      position: [spot.x, 0, spot.z],
      facing: spot.facing,
      hp: def.hp,
      hpMax: def.hp,
      defense: def.defense,
      armor: def.armor,
      affinities: def.affinities,
      dead: false,
      preview: null,
      statuses: [],
    };
  });
}

/** Dano das condições de uma criatura (fogo e veneno respeitam as afinidades; armadura não reduz). */
function conditionTicks(target: ArenaTarget): HitEvent[] {
  return target.statuses
    .filter((status) => STATUSES[status.statusId].mechanic === "damageOverTime")
    .map((status): HitEvent => {
      const { multiplier, affinity } = affinityMultiplier(target.affinities, STATUS_DAMAGE[status.statusId] ?? null);
      return {
        targetId: target.id,
        outcome: "tick",
        amount: Math.round(Math.max(1, rollPotency(status.statusId, status.potency)) * multiplier),
        statusId: "none",
        statusPotency: "",
        statusTurns: 0,
        testText: "",
        affinity,
      };
    })
    .filter((hit) => hit.amount > 0);
}

const decrement = <T extends { readonly turns: number }>(list: readonly T[]): T[] => list.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0);

interface Options {
  readonly map: ArenaMap;
  readonly defs: readonly DummyDef[];
  readonly myName: string;
  readonly combatRef: MutableRefObject<boolean>;
  readonly feedback: Pick<ArenaFeedback, "addFloating" | "addLog">;
}

export function useArenaTargets({ map, defs, myName, combatRef, feedback }: Options) {
  const { addFloating, addLog } = feedback;
  const [targets, setTargets] = useState<readonly ArenaTarget[]>([]);
  const targetsRef = useRef(targets);
  const defsRef = useRef(defs);
  defsRef.current = defs;

  /** Toda mudança passa pela ref primeiro: timers e eventos de rede nunca leem lista velha. */
  const update = useCallback((recipe: (current: readonly ArenaTarget[]) => readonly ArenaTarget[]) => {
    targetsRef.current = recipe(targetsRef.current);
    setTargets(targetsRef.current);
  }, []);

  const reset = useCallback(() => update(() => buildTargets(map, defsRef.current)), [map, update]);

  useEffect(() => {
    update(() => buildTargets(map, defs));
  }, [map, defs, update]);

  /** Ficha da criatura pelo id (`t<índice>`), na mesma ordem em que foram posicionadas. */
  const defFor = useCallback((targetId: string): DummyDef => {
    const list = defsRef.current;
    const index = Number(targetId.slice(1)) || 0;
    return list[index % list.length] ?? TRAINING_DUMMIES[0]!;
  }, []);

  const patch = useCallback((id: string, change: (target: ArenaTarget) => Partial<ArenaTarget>) => {
    update((list) => list.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));
  }, [update]);

  const animate = useCallback((id: string, clip: string) => {
    patch(id, () => ({ preview: { clip, repetitions: 1, nonce: Date.now() + Math.random() } }));
  }, [patch]);

  /** Aplica golpes (meus ou de outros jogadores) e registra no log. */
  const applyHits = useCallback((hits: readonly HitEvent[], attacker: string, abilityName: string) => {
    const changes = new Map<string, Partial<ArenaTarget>>();
    for (const hit of hits) {
      const base = targetsRef.current.find((t) => t.id === hit.targetId);
      if (!base || base.dead) continue;
      const victim = { ...base, ...changes.get(base.id) };
      if (victim.dead) continue;
      const head: [number, number, number] = [victim.position[0], 2.8, victim.position[2]];
      const who = attacker === myName ? abilityName : `${attacker} · ${abilityName}`;
      if (hit.outcome === "miss" || hit.outcome === "fumble") {
        addFloating(hit.outcome === "fumble" ? "Falha crítica" : "Errou", "miss", head);
        addLog(`${who} → ${victim.name}: ${hit.outcome === "fumble" ? "falha crítica" : "errou"}${hit.testText}.`, "miss");
        continue;
      }
      const hp = Math.max(0, victim.hp - hit.amount);
      const isDead = hp === 0;
      let nextStatuses = victim.statuses;
      if (hit.statusId !== "none" && !isDead) nextStatuses = withStatus(nextStatuses, { statusId: hit.statusId, potency: hit.statusPotency, turns: Math.max(1, hit.statusTurns) });
      changes.set(victim.id, {
        hp,
        dead: isDead,
        statuses: isDead ? [] : nextStatuses,
        ...(hit.outcome !== "tick" || isDead ? { preview: { clip: isDead ? "Death_A" : "Hit_A", repetitions: 1, nonce: Date.now() + Math.random() } } : {}),
      });
      // Clientes antigos não mandam a afinidade: trata como normal.
      const affinity = hit.affinity ?? "normal";
      if (hit.amount > 0) addFloating(hit.outcome === "crit" ? `${hit.amount}!` : String(hit.amount), hit.outcome === "crit" ? "crit" : "damage", head);
      if (affinity !== "normal" && hit.outcome !== "tick") addFloating(AFFINITY_FLOAT[affinity], "status", [head[0], head[1] + 0.9, head[2]]);
      if (hit.statusId !== "none" && hit.outcome !== "tick") addFloating(statusName(hit.statusId), "status", [head[0], head[1] + 0.5, head[2]]);
      if (hit.outcome !== "tick") {
        addLog(
          `${who} → ${victim.name}: ${hit.outcome === "crit" ? "CRÍTICO, " : ""}${hit.amount > 0 ? `${hit.amount} de dano` : "acertou"}${AFFINITY_NOTE[affinity]}${hit.statusId !== "none" ? `, ${statusName(hit.statusId)}` : ""}${hit.testText}${isDead ? ". Derrotado!" : "."}`,
          hit.outcome === "crit" ? "crit" : "hit",
        );
      } else if (isDead) {
        addLog(`${victim.name} sucumbiu a ${abilityName}.`, "hit");
      }
      // No tempo real o boneco volta depois de um tempo; no combate por turnos fica caído.
      if (isDead && !combatRef.current) {
        const victimId = victim.id;
        window.setTimeout(() => {
          update((list) => list.map((t) => (t.id === victimId && t.dead ? { ...t, hp: t.hpMax, dead: false, statuses: [], preview: { clip: "Spawn_Ground_Skeletons", repetitions: 1, nonce: Date.now() } } : t)));
        }, RESPAWN_MS);
      }
    }
    if (changes.size > 0) update((list) => list.map((t) => (changes.has(t.id) ? { ...t, ...changes.get(t.id) } : t)));
  }, [addFloating, addLog, combatRef, myName, update]);

  /** Estado enviado pelo anfitrião para os outros clientes. */
  const snapshot = useCallback((): TargetSnapshot[] => targetsRef.current.map((t) => ({ id: t.id, hp: t.hp, dead: t.dead, statuses: t.statuses, position: t.position, facing: t.facing })), []);

  const applySnapshot = useCallback((remote: readonly TargetSnapshot[]) => {
    update((list) => list.map((t) => {
      const entry = remote.find((r) => r.id === t.id);
      return entry ? { ...t, hp: entry.hp, dead: entry.dead, statuses: [...entry.statuses], position: entry.position, facing: entry.facing } : t;
    }));
  }, [update]);

  /** Tempo real (anfitrião): dano das condições e fim das que acabaram. Devolve os golpes para avisar a sala. */
  const realtimeTick = useCallback((): HitEvent[] => {
    const ticks = targetsRef.current.filter((t) => !t.dead).flatMap(conditionTicks);
    if (ticks.length > 0) applyHits(ticks, "Condições", "condições");
    update((list) => list.map((t) => (t.statuses.length ? { ...t, statuses: decrement(t.statuses) } : t)));
    return ticks;
  }, [applyHits, update]);

  /** Início da vez de uma criatura no combate por turnos (anfitrião). */
  const npcTurnStart = useCallback((id: string): { ticks: HitEvent[]; stunned: boolean; dead: boolean } => {
    const npc = targetsRef.current.find((t) => t.id === id);
    if (!npc || npc.dead) return { ticks: [], stunned: false, dead: true };
    const ticks = conditionTicks(npc);
    if (ticks.length > 0) applyHits(ticks, "Condições", "condições");
    const stunned = has(npc.statuses, "skipTurn");
    patch(id, (t) => ({ statuses: decrement(t.statuses) }));
    const after = targetsRef.current.find((t) => t.id === id);
    return { ticks, stunned, dead: !after || after.dead };
  }, [applyHits, patch]);

  return { targets, targetsRef, defFor, reset, patch, animate, applyHits, snapshot, applySnapshot, realtimeTick, npcTurnStart };
}

export type ArenaTargets = ReturnType<typeof useArenaTargets>;
