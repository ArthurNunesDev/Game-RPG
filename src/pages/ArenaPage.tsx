import { ArrowLeft, Backpack, Check, CircleHelp, Crosshair, HeartHandshake, Link2, RefreshCw, Swords, Target, Users, X } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useGo } from "../app/Transition";
import { useAuth } from "../contexts/AuthContext";
import { CLASSES } from "../game/character/classes";
import type { PreviewRequest } from "../game/character/ModularCharacter";
import {
  AREA_RADIUS,
  RESOURCE_SHORT,
  animationFor,
  cooldownSeconds,
  has,
  needsTarget,
  percentMultiplier,
  rangeInUnits,
  resolveAgainst,
  rollHealing,
  rollPotency,
  sumMechanic,
} from "../game/arena/combat";
import {
  AbilitySlot,
  AbilityTooltip,
  HudTooltip,
  InventoryPanel,
  ItemTooltip,
  QUICK_KEY_LABELS,
  QuickSlot,
  isUsableItem,
  loadQuickSlots,
  saveQuickSlots,
  type TipAnchor,
  type TurnSlotInfo,
} from "../game/arena/ArenaHud";
import {
  FULL_BUDGET,
  PLAYER_TURN_LIMIT_MS,
  ITEM_ACTION,
  NPC_MOVE_UNITS,
  abilityActionCost,
  blockReason,
  movementUnits,
  spendAction,
  stepToward,
  turnRegen,
  type Combatant,
  type TurnBudget,
} from "../game/arena/encounter";
import { InitiativeTracker, TurnPanel } from "../game/arena/EncounterHud";
import {
  DEMO_FIGHTERS,
  TRAINING_DUMMIES,
  poolsFrom,
  withStatus,
  type ActiveStatus,
  type DummyDef,
  type Fighter,
  type LogEntry,
  type Pools,
} from "../game/arena/fighters";
import { generateArena, randomSeed, resolveCollisions, type ArenaMap } from "../game/arena/generateMap";
import { createPlayerState, type ArenaTarget, type FloatingText, type Locomotion, type TargetStatus } from "../game/arena/types";
import { randomRoomCode, useArenaRoom, type HitEvent, type RoomEvent } from "../game/arena/useArenaRoom";
import { useEncounter, type EncounterNpc } from "../game/arena/useEncounter";
import { rollFormula } from "../game/dice";
import { MAPS, findMap } from "../game/maps";
import { newId, type Ability, type InventoryItem } from "../game/sheet";
import { STATUSES, TURN_SECONDS, type StatusId } from "../game/status";
import { listCharacters } from "../lib/characters";

const ArenaScene = lazy(() => import("../game/arena/ArenaScene"));

const ABILITY_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"];
const ITEM_KEYS = ["KeyQ", "KeyE", "KeyR", "KeyF"];
const ACTION_LOCK_SECONDS = 0.85;
const IMPACT_DELAY_MS = 420;
const RESPAWN_MS = 4000;
const PLAYER_RESPAWN_MS = 3500;
const SUPPORT_RADIUS = 8;
const DUMMY_ATTACK_SECONDS = 3.5;
/** Recuperação no início de cada turno seu (fração do máximo). */
const TURN_REGEN = { mana: 0.12, stamina: 0.2 } as const;
const NPC_WALK_SPEED = 3.4;

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return !!target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
}

const statusName = (id: StatusId) => STATUSES[id].label;

function buildTargets(map: ArenaMap, defs: readonly DummyDef[]): ArenaTarget[] {
  return map.targetSpots.map((spot, index) => {
    const def = defs[index % defs.length]!;
    return { id: `t${index}`, name: def.name, appearance: def.appearance, position: [spot.x, 0, spot.z], facing: spot.facing, hp: def.hp, hpMax: def.hp, defense: def.defense, dead: false, preview: null, statuses: [] };
  });
}

/** Rola uma fórmula de iniciativa; fórmula inválida na ficha vira 1d20 puro. */
function rollInitiative(formula: string, attributes: Parameters<typeof rollFormula>[1]): { total: number; text: string } {
  try {
    const roll = rollFormula(formula || "1d20", attributes);
    return { total: roll.total, text: ` (${roll.formula}: ${roll.rolls.map((r) => r.value).join("+")}${roll.modifier ? `${roll.modifier > 0 ? "+" : ""}${roll.modifier}` : ""})` };
  } catch {
    const value = 1 + Math.floor(Math.random() * 20);
    return { total: value, text: " (1d20)" };
  }
}

export default function ArenaPage() {
  const go = useGo();
  const { user, role, profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const seed = Number(params.get("seed")) || 0;
  const room = params.get("room") ?? "";
  const mapDef = findMap(params.get("map")) ?? MAPS[0]!;
  const clientId = useMemo(() => newId("p"), []);
  const map = useMemo(() => generateArena(seed || 1, mapDef.theme), [seed, mapDef.theme]);

  const [fighters, setFighters] = useState<readonly Fighter[]>(DEMO_FIGHTERS);
  const [dummyDefs, setDummyDefs] = useState<readonly DummyDef[]>(TRAINING_DUMMIES);
  const fighterId = params.get("character");
  const fighter = fighters.find((f) => f.id === fighterId) ?? fighters[0] ?? DEMO_FIGHTERS[0]!;
  const myName = profile?.display_name ?? "Visitante";

  // Sala, mapa e semente na URL: o link da página é o convite.
  useEffect(() => {
    if (seed && room) return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (!next.get("seed")) next.set("seed", String(randomSeed()));
      if (!next.get("room")) next.set("room", randomRoomCode());
      return next;
    }, { replace: true });
  }, [seed, room, setParams]);

  // Heróis do usuário e, para o mestre, criaturas do bestiário como alvos.
  useEffect(() => {
    if (!user || role === "observer") return;
    let active = true;
    void listCharacters("hero", user.id).then((heroes) => {
      if (!active || heroes.length === 0) return;
      setFighters([...heroes.map((h) => ({ id: h.id, name: h.name, classId: h.classId, attributes: h.attributes, appearance: h.appearance, sheet: h.sheet })), ...DEMO_FIGHTERS]);
    }).catch(() => undefined);
    if (role === "gm") {
      void listCharacters("npc", user.id).then((npcs) => {
        const enemies = npcs.filter((n) => n.disposition !== "ally").slice(0, 3);
        if (!active || enemies.length === 0) return;
        setDummyDefs(enemies.map((n, i) => {
          const firstAttack = n.sheet.abilities.find((a) => a.kind === "attack" || a.effect === "damage");
          const fallback = TRAINING_DUMMIES[i % TRAINING_DUMMIES.length]!;
          return {
            name: n.name,
            appearance: n.appearance,
            hp: Math.max(1, n.sheet.resources.health.max),
            defense: n.sheet.combat.defense,
            initiative: n.sheet.combat.initiative || "1d20",
            attributes: n.attributes,
            attack: firstAttack
              ? { range: rangeInUnits(firstAttack.range), test: firstAttack.testFormula || fallback.attack.test, damage: firstAttack.powerFormula || fallback.attack.damage, statusId: firstAttack.statusId, clip: fallback.attack.clip }
              : fallback.attack,
          };
        }));
      }).catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [user, role]);

  const keys = useRef(new Set<string>());
  const player = useMemo(createPlayerState, [map, fighter.id]);
  const clockRef = useRef(0);
  const [locomotion, setLocomotion] = useState<Locomotion>("idle");
  const [playerPreview, setPlayerPreview] = useState<PreviewRequest | null>(null);
  const [pools, setPools] = useState<Pools>(() => poolsFrom(fighter.sheet));
  const [statuses, setStatuses] = useState<ActiveStatus[]>([]);
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => performance.now() / 1000);
  const [targets, setTargets] = useState<ArenaTarget[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedAllyId, setSelectedAllyId] = useState<string | null>(null);
  const [floating, setFloating] = useState<FloatingText[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState("");
  const [helpOpen, setHelpOpen] = useState(true);
  const [hostile, setHostile] = useState(false);
  const [dead, setDead] = useState(false);
  const [remotePreviews, setRemotePreviews] = useState<Record<string, PreviewRequest>>({});
  const [copied, setCopied] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [quickSlots, setQuickSlots] = useState<(string | null)[]>([]);
  const [tip, setTip] = useState<TipAnchor | null>(null);
  const [cameraLocked, setCameraLocked] = useState(false);
  const hoveredItemRef = useRef<string | null>(null);
  // Combate por turnos: ações do turno, recargas em turnos e deslocamento máximo do turno.
  const [budget, setBudget] = useState<TurnBudget>(FULL_BUDGET);
  const [turnCooldowns, setTurnCooldowns] = useState<Record<string, number>>({});
  const [moveMax, setMoveMax] = useState(0);
  const combatRef = useRef(false);

  // Refs espelhando o estado para callbacks de timers/eventos de rede.
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;
  const poolsRef = useRef(pools);
  poolsRef.current = pools;
  const locomotionRef = useRef(locomotion);
  locomotionRef.current = locomotion;
  const deadRef = useRef(dead);
  deadRef.current = dead;
  const fighterRef = useRef(fighter);
  fighterRef.current = fighter;
  const budgetRef = useRef(budget);
  budgetRef.current = budget;
  const turnCooldownsRef = useRef(turnCooldowns);
  turnCooldownsRef.current = turnCooldowns;

  // Reinicia o herói ao trocar de personagem ou de mapa.
  useEffect(() => {
    setPools(poolsFrom(fighter.sheet));
    setCooldowns({});
    setStatuses([]);
    setDead(false);
    setTurnCooldowns({});
    setItemCounts(Object.fromEntries(fighter.sheet.inventory.map((item) => [item.id, item.quantity])));
  }, [fighter, map]);

  // Atalhos Q/E/R/F: escolhidos pelo jogador no inventário, lembrados por herói.
  useEffect(() => {
    setQuickSlots(loadQuickSlots(fighter.id, fighter.sheet.inventory));
    setTip(null);
  }, [fighter]);

  const updateQuickSlots = useCallback((change: (current: (string | null)[]) => (string | null)[]) => {
    setQuickSlots((current) => {
      const next = change(current);
      saveQuickSlots(fighterRef.current.id, next, fighterRef.current.sheet.inventory);
      return next;
    });
  }, []);

  /** Coloca o item no atalho; se veio de outro atalho, troca os dois de lugar. */
  const assignQuick = useCallback((slot: number, itemId: string, fromSlot: number | null = null) => {
    const item = fighterRef.current.sheet.inventory.find((entry) => entry.id === itemId);
    if (!item || !isUsableItem(item)) return;
    updateQuickSlots((current) => {
      const next = current.map((id) => (id === itemId ? null : id));
      if (fromSlot !== null && fromSlot !== slot) next[fromSlot] = current[slot] ?? null;
      next[slot] = itemId;
      return next;
    });
  }, [updateQuickSlots]);

  const unassignQuick = useCallback((itemId: string) => updateQuickSlots((current) => current.map((id) => (id === itemId ? null : id))), [updateQuickSlots]);
  const clearQuick = useCallback((slot: number) => updateQuickSlots((current) => current.map((id, index) => (index === slot ? null : id))), [updateQuickSlots]);

  useEffect(() => {
    const fresh = buildTargets(map, dummyDefs);
    targetsRef.current = fresh;
    setTargets(fresh);
    setSelectedId(null);
  }, [map, dummyDefs]);

  // Velocidade conforme Lento/Acelerado.
  useEffect(() => {
    player.speedMultiplier = percentMultiplier(statuses, "speed");
  }, [player, statuses]);

  const addFloating = useCallback((text: string, tone: FloatingText["tone"], position: readonly [number, number, number]) => {
    const id = newId("ft");
    setFloating((current) => [...current, { id, text, tone, position: [position[0] + (Math.random() - 0.5) * 0.6, position[1], position[2]] }]);
    window.setTimeout(() => setFloating((current) => current.filter((f) => f.id !== id)), 1300);
  }, []);

  const addLog = useCallback((text: string, tone: LogEntry["tone"]) => {
    setLog((current) => [{ id: newId("log"), text, tone }, ...current].slice(0, 40));
  }, []);

  const selfHead = (): [number, number, number] => [player.position.x, 2.6, player.position.z];

  // --- Efeitos no próprio jogador -------------------------------------------------------

  const applySelfStatus = useCallback((statusId: StatusId, potency: string, turns: number, source: string) => {
    if (fighterRef.current.sheet.combat.immunities.includes(statusId)) {
      addFloating("Imune", "status", selfHead());
      addLog(`Imune a ${statusName(statusId)}.`, "info");
      return;
    }
    const shieldLeft = STATUSES[statusId].mechanic === "shield" ? Math.max(1, rollPotency(statusId, potency, fighterRef.current.attributes)) : undefined;
    const entry: ActiveStatus = { statusId, potency, turns: Math.max(1, turns), source, ...(shieldLeft ? { shieldLeft } : {}) };
    setStatuses((current) => withStatus(current, entry));
    // No tempo real o atordoamento trava por segundos; no combate por turnos ele faz perder a vez.
    if (STATUSES[statusId].mechanic === "skipTurn" && !combatRef.current) player.busyUntil = Math.max(player.busyUntil, clockRef.current + Math.max(1, turns) * TURN_SECONDS);
    addFloating(shieldLeft ? `${statusName(statusId)} ${shieldLeft}` : statusName(statusId), "status", selfHead());
  }, [addFloating, addLog, player]);

  const healSelf = useCallback((amount: number, label: string) => {
    if (amount <= 0) return;
    setPools((current) => ({ ...current, health: { ...current.health, current: Math.min(current.health.max, current.health.current + amount) } }));
    addFloating(`+${amount}`, "heal", selfHead());
    addLog(`${label}: +${amount} de vida.`, "heal");
  }, [addFloating, addLog]);

  const cleanseSelf = useCallback((only: StatusId | "none", label: string) => {
    const removed = statusesRef.current.filter((s) => STATUSES[s.statusId].negative && (only === "none" || s.statusId === only));
    if (removed.length === 0) {
      addLog(`${label}: nada para curar.`, "info");
      return;
    }
    setStatuses((current) => current.filter((s) => !removed.includes(s)));
    addFloating("Purificado", "heal", selfHead());
    addLog(`${label}: removeu ${removed.map((s) => statusName(s.statusId)).join(", ")}.`, "heal");
  }, [addFloating, addLog]);

  /** Dano recebido: vulnerável, armadura, escudo; 0 de vida = derrotado e renasce no centro. */
  const damageSelf = useCallback((raw: number, label: string) => {
    if (deadRef.current || raw <= 0) return;
    let amount = Math.round(raw * percentMultiplier(statusesRef.current, "incomingDamage"));
    amount = Math.max(0, amount - fighterRef.current.sheet.combat.armor);
    const shield = statusesRef.current.find((s) => s.shieldLeft !== undefined);
    if (shield?.shieldLeft) {
      const absorbed = Math.min(shield.shieldLeft, amount);
      amount -= absorbed;
      const left = shield.shieldLeft - absorbed;
      setStatuses((current) => (left > 0 ? current.map((s) => (s === shield ? { ...s, shieldLeft: left } : s)) : current.filter((s) => s !== shield)));
      if (absorbed > 0) addFloating(`(${absorbed})`, "status", selfHead());
    }
    if (amount <= 0) return;
    const hp = Math.max(0, poolsRef.current.health.current - amount);
    setPools((current) => ({ ...current, health: { ...current.health, current: hp } }));
    addFloating(`-${amount}`, "damage", selfHead());
    addLog(`${label}: você sofreu ${amount}.`, "hurt");
    if (hp === 0) {
      deadRef.current = true;
      setDead(true);
      setStatuses([]);
      setPlayerPreview((current) => ({ clip: "Death_A", repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));
      if (combatRef.current) {
        // No combate por turnos quem cai fica fora até a luta acabar.
        player.busyUntil = Number.POSITIVE_INFINITY;
        addLog("Você caiu! Fica fora até o fim do combate.", "hurt");
        return;
      }
      player.busyUntil = clockRef.current + PLAYER_RESPAWN_MS / 1000;
      addLog("Você foi derrotado! Renascendo no centro...", "hurt");
      window.setTimeout(() => respawnSelfRef.current(true), PLAYER_RESPAWN_MS);
    }
  }, [addFloating, addLog, player]);

  const respawnSelf = useCallback((toCenter: boolean) => {
    if (toCenter) player.position.set(0, 0, 0);
    player.busyUntil = 0;
    deadRef.current = false;
    setPools(poolsFrom(fighterRef.current.sheet));
    setDead(false);
    setPlayerPreview((current) => ({ clip: "Spawn_Ground_Skeletons", repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));
  }, [player]);
  const respawnSelfRef = useRef(respawnSelf);
  respawnSelfRef.current = respawnSelf;

  // --- Golpes nos bonecos (meus ou de outros jogadores) --------------------------------

  const applyHits = useCallback((hits: readonly HitEvent[], attacker: string, abilityName: string) => {
    const updates = new Map<string, Partial<ArenaTarget>>();
    for (const hit of hits) {
      const base = targetsRef.current.find((t) => t.id === hit.targetId);
      if (!base || base.dead) continue;
      const victim = { ...base, ...updates.get(base.id) };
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
      updates.set(victim.id, {
        hp,
        dead: isDead,
        statuses: isDead ? [] : nextStatuses,
        ...(hit.outcome !== "tick" || isDead ? { preview: { clip: isDead ? "Death_A" : "Hit_A", repetitions: 1, nonce: Date.now() + Math.random() } } : {}),
      });
      if (hit.amount > 0) addFloating(hit.outcome === "crit" ? `${hit.amount}!` : String(hit.amount), hit.outcome === "crit" ? "crit" : "damage", head);
      if (hit.statusId !== "none" && hit.outcome !== "tick") addFloating(statusName(hit.statusId), "status", [head[0], head[1] + 0.5, head[2]]);
      if (hit.outcome !== "tick") {
        addLog(
          `${who} → ${victim.name}: ${hit.outcome === "crit" ? "CRÍTICO, " : ""}${hit.amount > 0 ? `${hit.amount} de dano` : "acertou"}${hit.statusId !== "none" ? `, ${statusName(hit.statusId)}` : ""}${hit.testText}${isDead ? ". Derrotado!" : "."}`,
          hit.outcome === "crit" ? "crit" : "hit",
        );
      } else if (isDead) {
        addLog(`${victim.name} sucumbiu a ${abilityName}.`, "hit");
      }
      if (isDead && !combatRef.current) {
        window.setTimeout(() => {
          setTargets((current) => current.map((t) => (t.id === victim.id && t.dead ? { ...t, hp: t.hpMax, dead: false, statuses: [], preview: { clip: "Spawn_Ground_Skeletons", repetitions: 1, nonce: Date.now() } } : t)));
        }, RESPAWN_MS);
      }
    }
    if (updates.size > 0) {
      targetsRef.current = targetsRef.current.map((t) => (updates.has(t.id) ? { ...t, ...updates.get(t.id) } : t));
      setTargets((current) => current.map((t) => (updates.has(t.id) ? { ...t, ...updates.get(t.id) } : t)));
    }
  }, [addFloating, addLog, myName]);
  const applyHitsRef = useRef(applyHits);
  applyHitsRef.current = applyHits;

  // --- Sala multijogador ------------------------------------------------------------------

  const setMapParams = useCallback((nextSeed: number, nextMap: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("seed", String(nextSeed));
      next.set("map", nextMap);
      return next;
    }, { replace: true });
  }, [setParams]);

  const supportRef = useRef<(event: Extract<RoomEvent, { type: "support" }>) => void>(() => undefined);

  const encounterEventRef = useRef<(event: RoomEvent) => boolean>(() => false);
  const npcAttackRef = useRef<(event: Extract<RoomEvent, { type: "npcAttack" }>) => void>(() => undefined);

  const handleRoomEvent = useCallback((event: RoomEvent) => {
    if (encounterEventRef.current(event)) return;
    switch (event.type) {
      case "act":
        setRemotePreviews((current) => ({ ...current, [event.from]: { clip: event.clip, repetitions: 1, nonce: event.nonce } }));
        break;
      case "hits":
        applyHitsRef.current(event.hits, event.fromName, event.ability);
        break;
      case "fx": {
        const state = remoteStatesRef.current?.get(event.from);
        if (state) addFloating(event.text, event.tone, [state.x, 2.6, state.z]);
        addLog(event.log, event.tone === "heal" ? "heal" : "info");
        break;
      }
      case "seed":
        lastLocalSeedChange.current = performance.now();
        setMapParams(event.seed, event.mapId);
        break;
      case "targets":
        if (event.from !== hostIdRef.current) break;
        setTargets((current) => current.map((t) => {
          const remote = event.targets.find((r) => r.id === t.id);
          if (!remote) return t;
          return { ...t, hp: remote.hp, dead: remote.dead, statuses: [...remote.statuses], position: remote.position, facing: remote.facing };
        }));
        break;
      case "support":
        if (event.to === clientIdRef.current) supportRef.current(event);
        break;
      case "npcAttack":
        npcAttackRef.current(event);
        break;
    }
  }, [addFloating, addLog, setMapParams]);

  const clientIdRef = useRef(clientId);
  const roomState = useArenaRoom({
    room: room || "lobby",
    local: params.get("local") === "1",
    self: { id: clientId, name: myName, heroName: fighter.name, appearance: fighter.appearance, seed, mapId: mapDef.id },
    onEvent: handleRoomEvent,
  });
  const remoteStatesRef = useRef(roomState.remoteStates.current);
  remoteStatesRef.current = roomState.remoteStates.current;
  const hostIdRef = useRef(roomState.hostId);
  hostIdRef.current = roomState.hostId;
  const roomRef = useRef(roomState);
  roomRef.current = roomState;
  const send = useCallback((event: RoomEvent) => roomRef.current.sendEvent(event), []);

  const sendTargets = useCallback(() => {
    send({
      type: "targets",
      from: clientId,
      targets: targetsRef.current.map((t) => ({ id: t.id, hp: t.hp, dead: t.dead, statuses: t.statuses, position: t.position, facing: t.facing })),
    });
  }, [clientId, send]);
  const sendTargetsRef = useRef(sendTargets);
  sendTargetsRef.current = sendTargets;

  // Apoio recebido de outro jogador (cura, bônus, purificação).
  supportRef.current = (event) => {
    if (event.kind === "heal") healSelf(event.amount, `${event.fromName} · ${event.ability}`);
    else if (event.kind === "cleanse") cleanseSelf("none", `${event.fromName} · ${event.ability}`);
    else if (event.statusId !== "none") {
      applySelfStatus(event.statusId, event.potency, event.turns, event.fromName);
      addLog(`${event.fromName} · ${event.ability}: ${statusName(event.statusId)}.`, "heal");
    }
  };

  // Quem chega adota o mapa do anfitrião.
  const hostPeer = roomState.peers.find((p) => p.id === roomState.hostId);
  const lastLocalSeedChange = useRef(0);
  useEffect(() => {
    if (performance.now() - lastLocalSeedChange.current < 4000 || !hostPeer?.seed) return;
    if (hostPeer.seed !== seed || hostPeer.mapId !== mapDef.id) setMapParams(hostPeer.seed, hostPeer.mapId || mapDef.id);
  }, [hostPeer, seed, mapDef.id, setMapParams]);

  // Posição ~10x/s; anfitrião manda o estado dos bonecos a cada 2 s.
  useEffect(() => {
    const position = window.setInterval(() => {
      roomRef.current.sendPosition({ x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.yaw, loco: locomotionRef.current });
    }, 100);
    const snapshot = window.setInterval(() => {
      const current = roomRef.current;
      if (combatRef.current) {
        const health = poolsRef.current.health;
        current.sendEvent({ type: "vitals", from: clientId, hp: health.current, hpMax: health.max, dead: deadRef.current });
      }
      if (!current.isHost || current.peers.length === 0) return;
      sendTargetsRef.current();
    }, 2000);
    return () => {
      window.clearInterval(position);
      window.clearInterval(snapshot);
    };
  }, [clientId, player]);

  // --- Turnos: regeneração, condições no jogador e nos bonecos -----------------------------

  useEffect(() => {
    const clock = window.setInterval(() => {
      setNow(performance.now() / 1000);
      // No combate por turnos a recuperação acontece no início do seu turno.
      if (deadRef.current || combatRef.current) return;
      setPools((current) => ({
        ...current,
        mana: { ...current.mana, current: Math.min(current.mana.max, current.mana.current + 1) },
        stamina: { ...current.stamina, current: Math.min(current.stamina.max, current.stamina.current + 2) },
      }));
    }, 500);

    const turn = window.setInterval(() => {
      // No combate por turnos as condições contam a vez de cada um (ver onTurn).
      if (combatRef.current) return;
      // Jogador: dano/cura por turno e fim das condições.
      if (!deadRef.current) {
        for (const status of statusesRef.current) {
          const mechanic = STATUSES[status.statusId].mechanic;
          if (mechanic === "damageOverTime") damageSelfRef.current(rollPotency(status.statusId, status.potency), statusName(status.statusId));
          if (mechanic === "healOverTime") healSelfRef.current(rollPotency(status.statusId, status.potency), statusName(status.statusId));
        }
        setStatuses((current) => current.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0));
      }

      // Bonecos: só o anfitrião rola os ticks (os outros recebem pelo evento e pelo snapshot).
      if (!roomRef.current.isHost) return;
      const ticks: HitEvent[] = [];
      for (const target of targetsRef.current) {
        if (target.dead) continue;
        for (const status of target.statuses) {
          if (STATUSES[status.statusId].mechanic !== "damageOverTime") continue;
          ticks.push({ targetId: target.id, outcome: "tick", amount: Math.max(1, rollPotency(status.statusId, status.potency)), statusId: "none", statusPotency: "", statusTurns: 0, testText: "" });
        }
      }
      if (ticks.length > 0) {
        applyHitsRef.current(ticks, "Condições", "condições");
        send({ type: "hits", from: clientId, fromName: "Condições", ability: "condições", hits: ticks });
      }
      setTargets((current) => current.map((t) => (t.statuses.length ? { ...t, statuses: t.statuses.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0) } : t)));
    }, TURN_SECONDS * 1000);

    return () => {
      window.clearInterval(clock);
      window.clearInterval(turn);
    };
  }, [clientId, send]);

  const damageSelfRef = useRef(damageSelf);
  damageSelfRef.current = damageSelf;
  const healSelfRef = useRef(healSelf);
  healSelfRef.current = healSelf;

  // --- Bonecos revidam (opcional) ------------------------------------------------------

  /** Ataque de criatura contra este jogador: teste contra a sua defesa, dano e condição. */
  const receiveNpcAttack = useCallback((attack: { npcName: string; test: string; damage: string; statusId: StatusId | "none"; outgoing: number }) => {
    if (deadRef.current) return;
    const defense = fighterRef.current.sheet.combat.defense + sumMechanic(statusesRef.current, "defense");
    let test: ReturnType<typeof rollFormula>;
    let damage: number;
    try {
      test = rollFormula(attack.test);
      damage = rollFormula(attack.damage).total;
    } catch {
      addLog(`${attack.npcName} tem uma fórmula de ataque inválida.`, "info");
      return;
    }
    if (test.fumble || (!test.critical && test.total < defense)) {
      addFloating("Esquivou", "miss", selfHead());
      addLog(`${attack.npcName} errou você (${test.total} vs DEF ${defense}).`, "miss");
      return;
    }
    damageSelfRef.current(Math.round(damage * attack.outgoing * (test.critical ? 2 : 1)), attack.npcName);
    if (attack.statusId !== "none" && Math.random() < 0.4) {
      applySelfStatusRef.current(attack.statusId, "", 3, attack.npcName);
      addLog(`${attack.npcName} deixou você ${statusName(attack.statusId).toLowerCase()}.`, "hurt");
    }
  }, [addFloating, addLog]);

  const dummyTimers = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!hostile) return undefined;
    const timer = window.setInterval(() => {
      if (deadRef.current || combatRef.current) return;
      const nowSeconds = performance.now() / 1000;
      targetsRef.current.forEach((target, index) => {
        if (target.dead || has(target.statuses, "skipTurn")) return;
        if ((dummyTimers.current[target.id] ?? 0) > nowSeconds) return;
        const def = dummyDefs[index % dummyDefs.length]!;
        const distance = Math.hypot(target.position[0] - player.position.x, target.position[2] - player.position.z);
        if (distance > def.attack.range) return;
        dummyTimers.current[target.id] = nowSeconds + DUMMY_ATTACK_SECONDS + Math.random();
        setTargets((current) => current.map((t) => (t.id === target.id ? { ...t, preview: { clip: def.attack.clip, repetitions: 1, nonce: Date.now() } } : t)));
        window.setTimeout(() => {
          receiveNpcAttack({ npcName: target.name, test: def.attack.test, damage: def.attack.damage, statusId: def.attack.statusId, outgoing: percentMultiplier(target.statuses, "outgoingDamage") });
        }, 450);
      });
    }, 400);
    return () => window.clearInterval(timer);
  }, [hostile, dummyDefs, player, receiveNpcAttack]);

  const applySelfStatusRef = useRef(applySelfStatus);
  applySelfStatusRef.current = applySelfStatus;

  // --- Combate por turnos -------------------------------------------------------------------

  const dummyDefsRef = useRef(dummyDefs);
  dummyDefsRef.current = dummyDefs;
  /** Ficha do boneco pelo id (`t<índice>`), na mesma ordem em que foram posicionados. */
  const dummyDefFor = useCallback((targetId: string): DummyDef => {
    const defs = dummyDefsRef.current;
    const index = Number(targetId.slice(1)) || 0;
    return defs[index % defs.length] ?? TRAINING_DUMMIES[0]!;
  }, []);

  const updateTarget = useCallback((id: string, change: (target: ArenaTarget) => Partial<ArenaTarget>) => {
    targetsRef.current = targetsRef.current.map((t) => (t.id === id ? { ...t, ...change(t) } : t));
    setTargets(targetsRef.current);
  }, []);

  const onTurnRef = useRef<(combatant: Combatant, round: number) => void>(() => undefined);
  const onEncounterEndRef = useRef<(reason: string) => void>(() => undefined);

  const encounterApi = useEncounter({
    clientId,
    selfName: myName,
    selfHero: fighter.name,
    isHost: roomState.isHost,
    hostId: roomState.hostId,
    peers: roomState.peers,
    selfVitals: { hp: pools.health.current, hpMax: pools.health.max, dead },
    send,
    rollSelfInitiative: () => rollInitiative(fighterRef.current.sheet.combat.initiative, fighterRef.current.attributes),
    npcs: () => targetsRef.current.map((t): EncounterNpc => ({
      id: t.id,
      name: t.name,
      alive: !t.dead,
      rollInitiative: () => {
        const def = dummyDefFor(t.id);
        return rollInitiative(def.initiative, def.attributes ?? undefined);
      },
    })),
    log: (text, tone) => addLog(text, tone),
    onTurn: (combatant, state) => onTurnRef.current(combatant, state.round),
    onEnd: (reason) => onEncounterEndRef.current(reason),
  });
  const { encounter, isMyTurn } = encounterApi;
  const inCombat = encounter !== null;
  combatRef.current = inCombat;
  encounterEventRef.current = encounterApi.handleEvent;
  const encounterApiRef = useRef(encounterApi);
  encounterApiRef.current = encounterApi;
  const moveMaxRef = useRef(moveMax);
  moveMaxRef.current = moveMax;

  const [banner, setBanner] = useState<string | null>(null);
  const bannerTimer = useRef(0);
  const showBanner = useCallback((text: string) => {
    window.clearTimeout(bannerTimer.current);
    setBanner(text);
    bannerTimer.current = window.setTimeout(() => setBanner(null), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(bannerTimer.current), []);

  /** Já andou neste turno (perde as ações de movimento e completa). */
  const movedThisTurn = () => player.moveBudget !== null && player.moveBudget < moveMaxRef.current - 0.05;

  const endMyTurn = useCallback(() => {
    if (!encounterApiRef.current.isMyTurn) return;
    player.moveBudget = 0;
    encounterApiRef.current.endMyTurn();
  }, [player]);

  /** Início do seu turno: ações renovadas, recuperação, condições e deslocamento. */
  const startMyTurn = () => {
    if (deadRef.current) {
      endMyTurn();
      return;
    }
    const sheet = fighterRef.current.sheet;
    budgetRef.current = FULL_BUDGET;
    setBudget(FULL_BUDGET);
    setTurnCooldowns((current) => Object.fromEntries(Object.entries(current).map(([id, turns]) => [id, turns - 1] as const).filter(([, turns]) => turns > 0)));
    setPools((current) => ({
      ...current,
      mana: { ...current.mana, current: Math.min(current.mana.max, current.mana.current + turnRegen(current.mana.max, TURN_REGEN.mana)) },
      stamina: { ...current.stamina, current: Math.min(current.stamina.max, current.stamina.current + turnRegen(current.stamina.max, TURN_REGEN.stamina)) },
    }));

    const stunned = has(statusesRef.current, "skipTurn");
    for (const status of statusesRef.current) {
      const mechanic = STATUSES[status.statusId].mechanic;
      if (mechanic === "damageOverTime") damageSelfRef.current(rollPotency(status.statusId, status.potency), statusName(status.statusId));
      if (mechanic === "healOverTime") healSelfRef.current(rollPotency(status.statusId, status.potency), statusName(status.statusId));
    }
    const remaining = statusesRef.current.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0);
    if (!deadRef.current) setStatuses(remaining);

    const units = movementUnits(sheet.combat.speed, percentMultiplier(remaining, "speed"));
    setMoveMax(units);
    moveMaxRef.current = units;
    player.moveBudget = stunned ? 0 : units;
    player.busyUntil = 0;

    if (deadRef.current) {
      window.setTimeout(endMyTurn, 900);
      return;
    }
    if (stunned) {
      addLog("Você está atordoado e perde a vez.", "hurt");
      showBanner("Atordoado — perdeu a vez");
      window.setTimeout(endMyTurn, 1400);
      return;
    }
    setMessage("");
    showBanner("Seu turno!");
  };

  /** Vez de uma criatura (só o anfitrião executa): condições, aproximação e ataque. */
  const runNpcTurn = (npcId: string) => {
    const finish = (delay: number) => window.setTimeout(() => encounterApiRef.current.hostEndTurn(npcId), delay);
    const npc = targetsRef.current.find((t) => t.id === npcId);
    if (!npc || npc.dead) return finish(300);
    const def = dummyDefFor(npcId);

    const ticks = npc.statuses
      .filter((status) => STATUSES[status.statusId].mechanic === "damageOverTime")
      .map((status): HitEvent => ({ targetId: npc.id, outcome: "tick", amount: Math.max(1, rollPotency(status.statusId, status.potency)), statusId: "none", statusPotency: "", statusTurns: 0, testText: "" }));
    if (ticks.length > 0) {
      applyHits(ticks, "Condições", "condições");
      send({ type: "hits", from: clientId, fromName: "Condições", ability: "condições", hits: ticks });
    }
    const stunned = has(npc.statuses, "skipTurn");
    updateTarget(npc.id, (t) => ({ statuses: t.statuses.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0) }));
    if (targetsRef.current.find((t) => t.id === npcId)?.dead) return finish(900);
    if (stunned) {
      addLog(`${npc.name} está atordoado e perde a vez.`, "info");
      sendTargets();
      return finish(1000);
    }

    // Alvo: o herói de pé mais próximo entre os que estão no combate.
    const order = encounterApiRef.current.encounter?.order ?? [];
    const fighting = new Set(order.filter((c) => c.kind === "player").map((c) => c.id));
    const candidates: Array<{ id: string; x: number; z: number }> = [];
    if (fighting.has(clientId) && !deadRef.current) candidates.push({ id: clientId, x: player.position.x, z: player.position.z });
    for (const peer of roomRef.current.peers) {
      const state = remoteStatesRef.current.get(peer.id);
      if (state && fighting.has(peer.id) && !encounterApiRef.current.vitals[peer.id]?.dead) candidates.push({ id: peer.id, x: state.x, z: state.z });
    }
    const from: [number, number] = [npc.position[0], npc.position[2]];
    const victim = candidates.sort((a, b) => Math.hypot(a.x - from[0], a.z - from[1]) - Math.hypot(b.x - from[0], b.z - from[1]))[0];
    if (!victim) {
      sendTargets();
      return finish(600);
    }

    const range = def.attack.range;
    const [stepX, stepZ] = stepToward(from, [victim.x, victim.z], NPC_MOVE_UNITS, range * 0.8);
    const [x, z] = resolveCollisions(stepX, stepZ, 0.6, map);
    const walked = Math.hypot(x - from[0], z - from[1]);
    updateTarget(npc.id, () => ({ position: [x, 0, z], facing: Math.atan2(victim.x - x, victim.z - z) }));
    sendTargets();

    window.setTimeout(() => {
      const current = targetsRef.current.find((t) => t.id === npcId);
      if (!current || current.dead) return finish(200);
      if (Math.hypot(victim.x - x, victim.z - z) > range + 0.3) {
        addLog(`${npc.name} avança${walked > 0.5 ? "" : ", mas não alcança ninguém"}.`, "info");
        return finish(400);
      }
      updateTarget(npc.id, () => ({ preview: { clip: def.attack.clip, repetitions: 1, nonce: Date.now() } }));
      const attack = {
        type: "npcAttack" as const,
        from: clientId,
        npcId,
        npcName: npc.name,
        to: victim.id,
        test: def.attack.test,
        damage: def.attack.damage,
        statusId: def.attack.statusId,
        clip: def.attack.clip,
        outgoing: percentMultiplier(current.statuses, "outgoingDamage"),
      };
      send(attack);
      if (victim.id === clientId) window.setTimeout(() => receiveNpcAttack(attack), 450);
      finish(1600);
    }, Math.min(3000, (walked / NPC_WALK_SPEED) * 1000) + 150);
  };

  onTurnRef.current = (combatant, round) => {
    const mine = combatant.kind === "player" && combatant.id === clientId;
    const who = mine ? "seu turno" : `vez de ${combatant.kind === "player" ? `${combatant.name} (${combatant.detail})` : combatant.name}`;
    addLog(`Rodada ${round} · ${who}.`, "turn");
    if (mine) startMyTurn();
    else if (combatant.kind === "npc" && roomRef.current.isHost) runNpcTurn(combatant.id);
  };

  onEncounterEndRef.current = (reason) => {
    if (reason) {
      addLog(reason, "turn");
      showBanner(reason);
    }
    budgetRef.current = FULL_BUDGET;
    setBudget(FULL_BUDGET);
    setTurnCooldowns({});
    setMoveMax(0);
    player.moveBudget = null;
    // Campo de treino: depois da luta tudo volta ao normal.
    const fresh = buildTargets(map, dummyDefsRef.current);
    targetsRef.current = fresh;
    setTargets(fresh);
    if (deadRef.current) respawnSelf(false);
  };

  // Ataque de criatura anunciado pelo anfitrião: todos animam, só o alvo rola a defesa.
  npcAttackRef.current = (event) => {
    if (event.from !== roomRef.current.hostId) return;
    setTargets((current) => current.map((t) => (t.id === event.npcId ? { ...t, preview: { clip: event.clip, repetitions: 1, nonce: Date.now() } } : t)));
    if (event.to === clientId) window.setTimeout(() => receiveNpcAttack(event), 450);
  };

  // Fora do seu turno não anda; fora de combate anda livre.
  useEffect(() => {
    if (!inCombat) player.moveBudget = null;
    else if (!isMyTurn) player.moveBudget = 0;
  }, [inCombat, isMyTurn, player]);

  // Vida para a ordem de iniciativa dos outros (e para o anfitrião saber quem caiu).
  useEffect(() => {
    if (!inCombat) return;
    send({ type: "vitals", from: clientId, hp: pools.health.current, hpMax: pools.health.max, dead });
  }, [inCombat, pools.health.current, pools.health.max, dead, clientId, send]);

  // --- Habilidades -------------------------------------------------------------------------

  const hotbar = useMemo(() => fighter.sheet.abilities.filter((a) => a.kind !== "passive").slice(0, 9), [fighter]);
  const itemBar = useMemo(() => quickSlots.map((id) => fighter.sheet.inventory.find((item) => item.id === id) ?? null), [fighter, quickSlots]);

  const distanceTo = (x: number, z: number) => Math.hypot(x - player.position.x, z - player.position.z);

  const pickTarget = useCallback((range: number): ArenaTarget | null => {
    const alive = targetsRef.current.filter((t) => !t.dead);
    const selected = alive.find((t) => t.id === selectedId);
    if (selected) return distanceTo(selected.position[0], selected.position[2]) <= range ? selected : null;
    return alive.filter((t) => distanceTo(t.position[0], t.position[2]) <= range).sort((a, b) => distanceTo(a.position[0], a.position[2]) - distanceTo(b.position[0], b.position[2]))[0] ?? null;
  }, [selectedId]);

  /** Aliados que recebem um efeito de apoio: em si, no aliado selecionado ou nos próximos. */
  const supportTargets = (ability: Ability): { self: boolean; peers: string[] } => {
    if (ability.target === "self") return { self: true, peers: [] };
    const nearby = roomRef.current.peers.filter((p) => {
      const state = remoteStatesRef.current.get(p.id);
      return state && distanceTo(state.x, state.z) <= (ability.target === "allies" ? SUPPORT_RADIUS : rangeInUnits(ability.range));
    }).map((p) => p.id);
    if (ability.target === "allies") return { self: true, peers: nearby };
    if (selectedAllyId && nearby.includes(selectedAllyId)) return { self: false, peers: [selectedAllyId] };
    return { self: true, peers: [] };
  };

  const startAction = (clip: string, face: [number, number] | null) => {
    player.busyUntil = clockRef.current + ACTION_LOCK_SECONDS;
    player.faceTarget = face ? player.position.clone().set(face[0], 0, face[1]) : null;
    setPlayerPreview((current) => ({ clip, repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));
    send({ type: "act", from: clientId, clip, nonce: Date.now() });
  };

  const canAct = (): boolean => {
    if (deadRef.current) return false;
    if (has(statusesRef.current, "skipTurn")) {
      setMessage("Você está atordoado.");
      return false;
    }
    return clockRef.current >= player.busyUntil;
  };

  /** No combate por turnos: o que impede de usar algo agora (null = pode). */
  const turnBlock = (cost: Parameters<typeof blockReason>[0]): string | null => {
    const api = encounterApiRef.current;
    if (!api.encounter) return null;
    if (api.encounter.phase !== "active") return "Aguarde a rolagem de iniciativa.";
    if (!api.inOrder) return "Combate em andamento — você entra no próximo.";
    return blockReason(cost, budgetRef.current, { myTurn: api.isMyTurn, moved: movedThisTurn() });
  };

  const payTurnAction = (cost: Parameters<typeof spendAction>[1]) => {
    if (!combatRef.current) return;
    const next = spendAction(budgetRef.current, cost);
    budgetRef.current = next;
    setBudget(next);
    if (cost === "movimento" || cost === "completa") player.moveBudget = 0;
  };

  const castAbility = (ability: Ability) => {
    const nowSeconds = performance.now() / 1000;
    if (!canAct()) return;
    const cost = abilityActionCost(ability);
    if (combatRef.current) {
      const turnsLeft = turnCooldownsRef.current[ability.id] ?? 0;
      if (turnsLeft > 0) return setMessage(`${ability.name} recarrega em ${turnsLeft} ${turnsLeft === 1 ? "turno" : "turnos"}.`);
      const blocked = turnBlock(cost);
      if (blocked) return setMessage(blocked);
    } else if ((cooldowns[ability.id] ?? 0) > nowSeconds) {
      return setMessage(`${ability.name} está recarregando.`);
    }
    if (ability.resource !== "none" && pools[ability.resource].current < ability.cost) return setMessage(`${RESOURCE_SHORT[ability.resource]} insuficiente para ${ability.name}.`);

    const offensive = needsTarget(ability);
    const primary = offensive ? pickTarget(rangeInUnits(ability.range)) : null;
    if (offensive && !primary) return setMessage(selectedId ? "Alvo fora do alcance — aproxime-se." : "Nenhum alvo ao alcance. Clique num boneco ou aproxime-se.");
    setMessage("");

    if (ability.resource !== "none" && ability.cost > 0) {
      const resource = ability.resource;
      if (resource === "health") damageSelf(ability.cost, ability.name);
      else setPools((current) => ({ ...current, [resource]: { ...current[resource], current: current[resource].current - ability.cost } }));
    }
    if (combatRef.current) {
      payTurnAction(cost);
      if (ability.cooldown > 0) setTurnCooldowns((current) => ({ ...current, [ability.id]: ability.cooldown }));
    } else {
      setCooldowns((current) => ({ ...current, [ability.id]: nowSeconds + cooldownSeconds(ability) }));
    }
    if (primary) setSelectedId(primary.id);
    startAction(animationFor(ability, fighter.appearance.parts.mainHand), primary ? [primary.position[0], primary.position[2]] : null);

    window.setTimeout(() => {
      if (!primary) {
        const { self, peers } = supportTargets(ability);
        const label = ability.name || "Habilidade";
        const turns = Math.max(1, ability.conditionTurns || 1);
        if (ability.effect === "healing") {
          const amount = rollHealing(ability, fighter.attributes);
          if (self) healSelf(amount, label);
          for (const to of peers) send({ type: "support", from: clientId, fromName: myName, to, ability: label, kind: "heal", amount, statusId: "none", potency: "", turns: 0 });
        }
        if (ability.effect === "cleanse") {
          if (self) cleanseSelf("none", label);
          for (const to of peers) send({ type: "support", from: clientId, fromName: myName, to, ability: label, kind: "cleanse", amount: 0, statusId: "none", potency: "", turns: 0 });
        }
        if (ability.statusId !== "none" && ability.effect !== "cleanse") {
          if (self) applySelfStatus(ability.statusId, ability.statusPotency, turns, myName);
          for (const to of peers) send({ type: "support", from: clientId, fromName: myName, to, ability: label, kind: "status", amount: 0, statusId: ability.statusId, potency: ability.statusPotency, turns });
        }
        if (peers.length > 0) addLog(`${label} alcançou ${peers.length} ${peers.length === 1 ? "aliado" : "aliados"}.`, "heal");
        if (ability.effect === "utility" && ability.statusId === "none") addLog(`${label} usada.`, "info");
        send({ type: "fx", from: clientId, text: label, tone: "status", log: `${myName} usou ${label}.` });
        return;
      }

      const victims = ability.target === "area"
        ? targetsRef.current.filter((t) => !t.dead && Math.hypot(t.position[0] - primary.position[0], t.position[2] - primary.position[2]) <= AREA_RADIUS)
        : targetsRef.current.filter((t) => t.id === primary.id && !t.dead);
      const blessing = sumMechanic(statusesRef.current, "testBonus");
      const outgoing = percentMultiplier(statusesRef.current, "outgoingDamage");

      const hits: HitEvent[] = victims.map((victim) => {
        const defense = victim.defense + sumMechanic(victim.statuses, "defense");
        const result = resolveAgainst(ability, fighter.attributes, defense - blessing);
        const isDamage = ability.effect === "damage" || (ability.kind === "attack" && ability.effect !== "debuff");
        const landed = result.kind === "hit" || result.kind === "crit";
        const raw = landed && isDamage && "amount" in result ? result.amount : 0;
        return {
          targetId: victim.id,
          outcome: result.kind,
          amount: Math.round(raw * outgoing * percentMultiplier(victim.statuses, "incomingDamage")),
          statusId: landed ? ability.statusId : "none",
          statusPotency: ability.statusPotency,
          statusTurns: Math.max(1, ability.conditionTurns || 2),
          testText: result.test ? ` (${result.test.total}${blessing ? `+${blessing}` : ""} vs DEF ${defense})` : "",
        };
      });
      applyHits(hits, myName, ability.name);
      send({ type: "hits", from: clientId, fromName: myName, ability: ability.name, hits });
      // Drenar vida e afins: descrição pede cura de metade do dano.
      if (/metade do dano/i.test(ability.description)) healSelf(Math.floor(hits.reduce((sum, h) => sum + h.amount, 0) / 2), ability.name);
    }, IMPACT_DELAY_MS);
  };

  const useItem = (item: InventoryItem) => {
    if (!isUsableItem(item)) return setMessage(`${item.name} não pode ser usado em combate.`);
    if (!canAct()) return;
    const count = itemCounts[item.id] ?? 0;
    if (count <= 0) return setMessage(`Acabou: ${item.name}.`);
    const blocked = turnBlock(ITEM_ACTION);
    if (blocked) return setMessage(blocked);
    const target = item.effect === "damage" ? pickTarget(12) : null;
    if (item.effect === "damage" && !target) return setMessage("Nenhum alvo ao alcance para arremessar.");
    setMessage("");
    payTurnAction(ITEM_ACTION);
    setItemCounts((current) => ({ ...current, [item.id]: count - 1 }));
    startAction(item.effect === "damage" ? "Throw" : "Use_Item", target ? [target.position[0], target.position[2]] : null);

    window.setTimeout(() => {
      const label = item.name || "Item";
      const amount = item.formula ? Math.max(0, rollFormula(item.formula, fighter.attributes).total) : 0;
      switch (item.effect) {
        case "heal":
          healSelf(amount, label);
          break;
        case "mana":
        case "stamina": {
          const key = item.effect;
          setPools((current) => ({ ...current, [key]: { ...current[key], current: Math.min(current[key].max, current[key].current + amount) } }));
          addFloating(`+${amount} ${key === "mana" ? "MP" : "VG"}`, "heal", selfHead());
          addLog(`${label}: +${amount} de ${key === "mana" ? "mana" : "vigor"}.`, "heal");
          break;
        }
        case "cure":
          cleanseSelf(item.statusId, label);
          break;
        case "buff":
          if (item.statusId !== "none") applySelfStatus(item.statusId, "", item.statusTurns || 3, label);
          break;
        case "damage": {
          if (!target) break;
          const hits: HitEvent[] = [{ targetId: target.id, outcome: "hit", amount, statusId: item.statusId, statusPotency: "", statusTurns: item.statusTurns || 2, testText: "" }];
          applyHits(hits, myName, label);
          send({ type: "hits", from: clientId, fromName: myName, ability: label, hits });
          break;
        }
      }
    }, 380);
  };

  const cycleTarget = useCallback(() => {
    const alive = targetsRef.current.filter((t) => !t.dead);
    if (alive.length === 0) return;
    const index = alive.findIndex((t) => t.id === selectedId);
    setSelectedAllyId(null);
    setSelectedId(alive[(index + 1) % alive.length]!.id);
  }, [selectedId]);

  // Trava de câmera (Ctrl): pointer lock no canvas. O navegador solta sozinho com Esc.
  const arenaCanvas = () => document.querySelector<HTMLCanvasElement>(".arena canvas");
  const setPointerLock = useCallback((lock: boolean) => {
    const canvas = arenaCanvas();
    if (!canvas) return;
    if (!lock) {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      return;
    }
    if (document.pointerLockElement === canvas) return;
    try {
      // Chrome devolve Promise; Firefox/Safari, undefined.
      const result: unknown = canvas.requestPointerLock();
      if (result instanceof Promise) result.catch(() => setMessage("O navegador recusou travar a câmera. Clique na tela e tente de novo."));
    } catch {
      setMessage("O navegador recusou travar a câmera.");
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      const canvas = arenaCanvas();
      setCameraLocked(canvas !== null && document.pointerLockElement === canvas);
    };
    const fail = () => setMessage("Não foi possível travar a câmera agora. Tente de novo em instantes.");
    document.addEventListener("pointerlockchange", sync);
    document.addEventListener("pointerlockerror", fail);
    return () => {
      document.removeEventListener("pointerlockchange", sync);
      document.removeEventListener("pointerlockerror", fail);
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);

  // Teclado: movimento (lido a cada frame pela cena) + atalhos.
  const actionsRef = useRef({ castAbility, useItem, hotbar, itemBar, inventoryOpen, assignQuick, endMyTurn });
  actionsRef.current = { castAbility, useItem, hotbar, itemBar, inventoryOpen, assignQuick, endMyTurn };
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(event.code)) event.preventDefault();
      keys.current.add(event.code);
      if (event.repeat) return;
      const { castAbility: cast, useItem: consume, hotbar: abilities, itemBar: items, inventoryOpen: bagOpen, assignQuick: bind, endMyTurn: passTurn } = actionsRef.current;
      if (event.code === "Enter" || event.code === "NumpadEnter") {
        // Num botão focado o Enter já vira clique; não passa a vez duas vezes.
        if ((event.target as HTMLElement | null)?.tagName !== "BUTTON") passTurn();
        return;
      }
      if (event.code === "ControlLeft" || event.code === "ControlRight") {
        const canvas = arenaCanvas();
        setPointerLock(!(canvas && document.pointerLockElement === canvas));
        return;
      }
      const slot = ABILITY_KEYS.indexOf(event.code);
      if (slot >= 0 && abilities[slot]) cast(abilities[slot]!);
      const itemSlot = ITEM_KEYS.indexOf(event.code);
      if (itemSlot >= 0) {
        // Com o inventário aberto, a tecla fixa o item sob o mouse no atalho.
        const hovered = hoveredItemRef.current;
        if (bagOpen && hovered) bind(itemSlot, hovered);
        else if (items[itemSlot]) consume(items[itemSlot]!);
      }
      if (event.code === "KeyI" || event.code === "KeyB") {
        // Inventário precisa do cursor: solta a trava ao abrir.
        if (!bagOpen) setPointerLock(false);
        setInventoryOpen((open) => !open);
        hoveredItemRef.current = null;
        setTip(null);
      }
      if (event.code === "Space" && !has(statusesRef.current, "skipTurn")) player.jumpRequested = true;
      if (event.code === "Tab") cycleTarget();
      if (event.code === "Escape") {
        if (actionsRef.current.inventoryOpen) {
          setInventoryOpen(false);
          setTip(null);
          return;
        }
        setSelectedId(null);
        setSelectedAllyId(null);
      }
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [cycleTarget, player, setPointerLock]);

  const turnInfo = (ability: Ability): TurnSlotInfo | null => {
    if (!inCombat) return null;
    return { cooldownTurns: turnCooldowns[ability.id] ?? 0, blocked: turnBlock(abilityActionCost(ability)) };
  };
  const presentIds = new Set([clientId, ...roomState.peers.map((peer) => peer.id)]);
  const turnSecondsLeft = isMyTurn && encounter
    ? Math.max(0, Math.ceil((PLAYER_TURN_LIMIT_MS - (Date.now() - encounter.turnStartedAt)) / 1000))
    : null;

  const tipContent = (() => {
    if (!tip) return null;
    if (tip.kind === "ability") {
      const index = hotbar.findIndex((ability) => ability.id === tip.id);
      const ability = hotbar[index];
      if (!ability) return null;
      return (
        <AbilityTooltip
          ability={ability}
          slotLabel={String(index + 1)}
          cooldownLeft={Math.max(0, (cooldowns[ability.id] ?? 0) - now)}
          lacking={ability.resource !== "none" && pools[ability.resource].current < ability.cost}
          turn={turnInfo(ability)}
        />
      );
    }
    const item = fighter.sheet.inventory.find((entry) => entry.id === tip.id);
    if (!item) return null;
    const quick = quickSlots.indexOf(item.id);
    const hint = inventoryOpen && hoveredItemRef.current === item.id
      ? isUsableItem(item) ? "Duplo clique usa · Q/E/R/F fixa" : "Item da ficha"
      : `Tecla ${QUICK_KEY_LABELS[quick] ?? "?"} · botão direito remove`;
    return <ItemTooltip item={item} count={itemCounts[item.id] ?? 0} hint={hint} />;
  })();

  const selected = targets.find((t) => t.id === selectedId) ?? null;
  const selectedAlly = roomState.peers.find((p) => p.id === selectedAllyId) ?? null;
  const changeMap = (nextSeed: number, nextMap: string) => {
    lastLocalSeedChange.current = performance.now();
    setMapParams(nextSeed, nextMap);
    send({ type: "seed", from: clientId, seed: nextSeed, mapId: nextMap });
  };
  const chooseFighter = (id: string) => setParams((current) => { const next = new URLSearchParams(current); next.set("character", id); return next; });
  const copyInvite = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  const back = () => go(user ? "/home" : "/", { label: user ? "Voltando ao salão" : "Voltando ao acampamento" });

  const bar = (label: string, tone: string, pool: { current: number; max: number }) => (
    <div className={`hud-bar hud-${tone}`}>
      <span className="hud-bar-fill" style={{ width: `${pool.max ? (pool.current / pool.max) * 100 : 0}%` }} />
      <span className="hud-bar-text">{label} {pool.current}/{pool.max}</span>
    </div>
  );
  const shield = statuses.find((s) => s.shieldLeft !== undefined);

  return (
    <main className={dead ? "arena player-dead" : "arena"}>
      <Suspense fallback={null}>
        <ArenaScene
          map={map}
          appearance={fighter.appearance}
          keys={keys}
          player={player}
          playerPreview={playerPreview}
          locomotion={locomotion}
          onLocomotion={setLocomotion}
          targets={targets}
          selectedTargetId={selectedId}
          onSelectTarget={(id) => { setSelectedId(id); if (id) setSelectedAllyId(null); }}
          floating={floating}
          clockRef={clockRef}
          peers={roomState.peers}
          remoteStates={roomState.remoteStates}
          remotePreviews={remotePreviews}
          selectedAllyId={selectedAllyId}
          onSelectAlly={(id) => { setSelectedAllyId(id); setSelectedId(null); }}
          cameraLocked={cameraLocked}
        />
      </Suspense>

      <div className="hud">
        <header className="hud-top">
          <div className="hud-group">
            <button type="button" className="btn btn-ghost" onClick={back}><ArrowLeft size={15} /> Sair</button>
            <label className="hud-select">
              <span>Herói</span>
              <select value={fighter.id} onChange={(e) => chooseFighter(e.target.value)} disabled={inCombat}>
                {fighters.some((f) => !f.id.startsWith("demo-")) && (
                  <optgroup label="Seus heróis">
                    {fighters.filter((f) => !f.id.startsWith("demo-")).map((f) => <option key={f.id} value={f.id}>{f.name} ({CLASSES[f.classId].name})</option>)}
                  </optgroup>
                )}
                <optgroup label="Classes de exemplo">
                  {DEMO_FIGHTERS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </optgroup>
              </select>
            </label>
            <label className="hud-select">
              <span>Mapa</span>
              <select value={mapDef.id} onChange={(e) => changeMap(randomSeed(), e.target.value)} disabled={inCombat}>
                {MAPS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => changeMap(randomSeed(), mapDef.id)} title="Sortear outro mapa do mesmo tema" disabled={inCombat}>
              <RefreshCw size={15} /> Sortear <small className="muted">#{seed}</small>
            </button>
            <button
              type="button"
              className={inCombat ? "btn btn-ghost toggle-on" : "btn btn-ghost"}
              onClick={() => (inCombat ? encounterApi.stop() : encounterApi.start())}
              title={inCombat ? "Encerra o combate para todos na sala" : "Todos na sala rolam iniciativa e agem um de cada vez"}
            >
              <Swords size={15} /> {inCombat ? "Encerrar combate" : "Combate por turnos"}
            </button>
            {!inCombat && (
              <button type="button" className={hostile ? "btn btn-ghost toggle-on" : "btn btn-ghost"} onClick={() => setHostile((v) => !v)} title="Em tempo real, os bonecos atacam quem chegar perto">
                <Target size={15} /> Bonecos revidam: {hostile ? "sim" : "não"}
              </button>
            )}
            <div className="room-chip frame-lite" title={roomState.status === "online" ? "Conectado à sala" : "Conectando..."}>
              <span className={`room-dot ${roomState.status}`} />
              <Users size={14} />
              <span>{room.startsWith("c-") ? "Sala da campanha" : `Sala ${room}`} · <strong>{roomState.peers.length + 1}</strong></span>
              <button type="button" className="link-btn small" onClick={() => void copyInvite()}>
                {copied ? <><Check size={12} /> Copiado</> : <><Link2 size={12} /> Convidar</>}
              </button>
            </div>
          </div>

          {selected && (
            <div className="target-frame frame-lite">
              <Crosshair size={15} />
              <div>
                <strong>{selected.name}</strong>
                <div className="hud-bar hud-health small">
                  <span className="hud-bar-fill" style={{ width: `${(selected.hp / selected.hpMax) * 100}%` }} />
                  <span className="hud-bar-text">{selected.dead ? "Derrotado" : `${selected.hp}/${selected.hpMax}`}</span>
                </div>
                <small className="muted">Defesa {selected.defense}</small>
                <StatusRow statuses={selected.statuses} />
              </div>
              <button type="button" className="icon-btn" aria-label="Limpar alvo" onClick={() => setSelectedId(null)}><X size={14} /></button>
            </div>
          )}
          {selectedAlly && (
            <div className="target-frame ally frame-lite">
              <HeartHandshake size={15} />
              <div>
                <strong>{selectedAlly.name}</strong>
                <small className="muted">{selectedAlly.heroName} · curas e bônus de alvo único vão para este aliado</small>
              </div>
              <button type="button" className="icon-btn" aria-label="Limpar aliado" onClick={() => setSelectedAllyId(null)}><X size={14} /></button>
            </div>
          )}

          <button type="button" className="icon-btn hud-help-toggle" aria-label="Controles" onClick={() => setHelpOpen((v) => !v)}><CircleHelp size={18} /></button>
        </header>

        {encounter && (
          <InitiativeTracker
            encounter={encounter}
            current={encounterApi.current}
            clientId={clientId}
            selfVitals={{ hp: pools.health.current, hpMax: pools.health.max, dead }}
            vitals={encounterApi.vitals}
            targets={targets}
            presentIds={presentIds}
            onSelectNpc={(id) => {
              setSelectedId(id);
              setSelectedAllyId(null);
            }}
          />
        )}

        {helpOpen && (
          <aside className="hud-help frame-lite">
            <header><strong>Controles</strong><button type="button" className="icon-btn" aria-label="Fechar" onClick={() => setHelpOpen(false)}><X size={14} /></button></header>
            <dl>
              <div><dt>WASD</dt><dd>Andar</dd></div>
              <div><dt>Shift</dt><dd>Correr</dd></div>
              <div><dt>Espaço</dt><dd>Pular</dd></div>
              <div><dt>1–9</dt><dd>Habilidades</dd></div>
              <div><dt>Q E R F</dt><dd>Atalhos de itens</dd></div>
              <div><dt>I</dt><dd>Inventário</dd></div>
              <div><dt>Clique / Tab</dt><dd>Alvo / aliado</dd></div>
              <div><dt>Botão direito</dt><dd>Girar câmera</dd></div>
              <div><dt>Ctrl</dt><dd>Travar câmera</dd></div>
              <div><dt>Roda</dt><dd>Zoom</dd></div>
              <div><dt>Enter</dt><dd>Encerrar turno</dd></div>
            </dl>
            <p className="hud-peers-title">Na sala</p>
            <ul className="hud-peers">
              <li><strong>{myName}</strong> · {fighter.name}{roomState.isHost ? " (anfitrião)" : ""}</li>
              {roomState.peers.map((peer) => (
                <li key={peer.id}>{peer.name} · {peer.heroName}{peer.id === roomState.hostId ? " (anfitrião)" : ""}</li>
              ))}
            </ul>
          </aside>
        )}

        {inventoryOpen && (
          <InventoryPanel
            heroName={fighter.name}
            items={fighter.sheet.inventory}
            counts={itemCounts}
            quickSlots={quickSlots}
            onUse={useItem}
            onAssign={(slot, itemId) => assignQuick(slot, itemId)}
            onUnassign={unassignQuick}
            onRestock={() => {
              setItemCounts(Object.fromEntries(fighter.sheet.inventory.map((item) => [item.id, item.quantity])));
              addLog("Inventário reposto conforme a ficha.", "info");
            }}
            onOpenSheet={user && !fighter.id.startsWith("demo-") ? () => go(`/characters/${fighter.id}/sheet`) : null}
            onClose={() => {
              setInventoryOpen(false);
              setTip(null);
            }}
            onHoverItem={(itemId, rect) => {
              hoveredItemRef.current = itemId;
              setTip(itemId && rect ? { kind: "item", id: itemId, rect, side: "right" } : null);
            }}
          />
        )}

        {tipContent && tip && <HudTooltip rect={tip.rect} side={tip.side ?? "top"}>{tipContent}</HudTooltip>}

        {cameraLocked && (
          <>
            <div className="crosshair" aria-hidden="true" />
            <div className="camera-lock-chip">Câmera travada · <kbd>Ctrl</kbd> ou <kbd>Esc</kbd> solta</div>
          </>
        )}

        {dead && <div className="dead-banner">{inCombat ? "Caído — volta ao fim do combate" : "Derrotado — renascendo..."}</div>}
        {banner && !dead && <div className="turn-banner" role="status">{banner}</div>}

        <section className="hud-bottom">
          {message && <p className="hud-message">{message}</p>}
          {encounter?.phase === "active" && (
            <TurnPanel
              current={encounterApi.current}
              isMyTurn={isMyTurn}
              inOrder={encounterApi.inOrder}
              budget={budget}
              moveLeft={player.moveBudget ?? 0}
              moveMax={moveMax}
              secondsLeft={turnSecondsLeft}
              onEndTurn={endMyTurn}
            />
          )}
          <div className="player-frame frame-lite">
            <div className="player-name">
              <strong>{fighter.name}</strong>
              <small>{CLASSES[fighter.classId].name} · DEF {fighter.sheet.combat.defense + sumMechanic(statuses, "defense")}{fighter.sheet.combat.armor ? ` · ARM ${fighter.sheet.combat.armor}` : ""}</small>
            </div>
            {bar(shield?.shieldLeft ? `Vida (+${shield.shieldLeft})` : "Vida", "health", pools.health)}
            {bar("Mana", "mana", pools.mana)}
            {bar("Vigor", "stamina", pools.stamina)}
          </div>
          <StatusRow statuses={statuses} large />
          <div className="action-bars">
            <div className="hotbar" role="toolbar" aria-label="Habilidades">
              {hotbar.length === 0 && <p className="muted small">Este herói não tem habilidades ativas. Adicione na ficha.</p>}
              {hotbar.map((ability, index) => (
                <AbilitySlot
                  key={ability.id}
                  ability={ability}
                  keyLabel={String(index + 1)}
                  cooldownLeft={Math.max(0, (cooldowns[ability.id] ?? 0) - now)}
                  lacking={ability.resource !== "none" && pools[ability.resource].current < ability.cost}
                  onCast={() => castAbility(ability)}
                  turn={turnInfo(ability)}
                  onHover={(rect) => setTip(rect ? { kind: "ability", id: ability.id, rect } : null)}
                />
              ))}
            </div>
            <div className="hotbar items" role="toolbar" aria-label="Atalhos de itens">
              {QUICK_KEY_LABELS.map((label, index) => {
                const item = itemBar[index] ?? null;
                return (
                  <QuickSlot
                    key={label}
                    index={index}
                    item={item}
                    count={item ? itemCounts[item.id] ?? 0 : 0}
                    onUse={() => item && useItem(item)}
                    onAssign={(itemId, fromSlot) => assignQuick(index, itemId, fromSlot)}
                    onClear={() => {
                      clearQuick(index);
                      setTip(null);
                    }}
                    onHover={(rect) => setTip(rect && item ? { kind: "item", id: item.id, rect } : null)}
                  />
                );
              })}
              <div className="slot-wrap">
                <button type="button" className={`slot bag-slot${inventoryOpen ? " active" : ""}`} onClick={() => setInventoryOpen((open) => !open)} aria-label="Inventário (I)" aria-pressed={inventoryOpen}>
                  <Backpack className="slot-icon" size={24} strokeWidth={1.8} />
                  <kbd className="slot-key">I</kbd>
                </button>
                <span className="slot-label">Inventário</span>
              </div>
            </div>
          </div>
        </section>

        {log.length > 0 && (
          <aside className="combat-log frame-lite" aria-live="polite">
            <header><span className="eyebrow">Combate</span><button type="button" className="link-btn small" onClick={() => setLog([])}>Limpar</button></header>
            <ul>{log.map((entry) => <li key={entry.id} className={`log-${entry.tone}`}>{entry.text}</li>)}</ul>
          </aside>
        )}
      </div>
    </main>
  );
}

function StatusRow({ statuses, large = false }: { statuses: readonly (TargetStatus & { shieldLeft?: number })[]; large?: boolean }) {
  if (statuses.length === 0) return null;
  return (
    <div className={large ? "status-row large" : "status-row"}>
      {statuses.map((status) => (
        <span key={status.statusId} className={STATUSES[status.statusId].negative ? "status-pill negative" : "status-pill"} style={{ borderColor: STATUSES[status.statusId].color, color: STATUSES[status.statusId].color }} title={STATUSES[status.statusId].description}>
          {STATUSES[status.statusId].label}
          {status.shieldLeft !== undefined ? ` ${status.shieldLeft}` : ""}
          <small>{status.turns}t</small>
        </span>
      ))}
    </div>
  );
}
