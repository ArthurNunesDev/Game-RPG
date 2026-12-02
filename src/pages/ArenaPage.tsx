import { ArrowLeft, Backpack, Check, CircleHelp, Crosshair, HeartHandshake, Link2, RefreshCw, Swords, Users, X } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useGo } from "../app/Transition";
import { useAuth } from "../contexts/AuthContext";
import { makeAppearance, type CharacterAppearance } from "../game/character/appearance";
import { CLASSES, CLASS_IDS, type Attributes, type ClassId } from "../game/character/classes";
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
} from "../game/arena/ArenaHud";
import { createPlayerState, type ArenaTarget, type FloatingText, type Locomotion, type TargetStatus } from "../game/arena/ArenaScene";
import { generateArena, randomSeed } from "../game/arena/generateMap";
import { randomRoomCode, useArenaRoom, type HitEvent, type RoomEvent } from "../game/arena/useArenaRoom";
import { rollFormula } from "../game/dice";
import { MAPS, findMap } from "../game/maps";
import { createSheet, newId, type Ability, type CharacterSheet, type InventoryItem, type ResourceKind } from "../game/sheet";
import { STATUSES, TURN_SECONDS, type StatusId } from "../game/status";
import { listCharacters } from "../lib/characters";

const ArenaScene = lazy(() => import("../game/arena/ArenaScene"));

interface Fighter {
  readonly id: string;
  readonly name: string;
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
  readonly sheet: CharacterSheet;
}

interface LogEntry {
  readonly id: string;
  readonly text: string;
  readonly tone: "hit" | "crit" | "miss" | "heal" | "info" | "hurt";
}

interface ActiveStatus extends TargetStatus {
  readonly source: string;
  /** Pontos restantes do Escudo. */
  readonly shieldLeft?: number;
}

type Pools = Record<Exclude<ResourceKind, "none">, { current: number; max: number }>;

interface DummyDef {
  readonly name: string;
  readonly appearance: CharacterAppearance;
  readonly hp: number;
  readonly defense: number;
  readonly attack: { readonly range: number; readonly test: string; readonly damage: string; readonly statusId: StatusId | "none"; readonly clip: string };
}

const DEMO_FIGHTERS: Fighter[] = CLASS_IDS.map((classId) => ({
  id: `demo-${classId}`,
  name: CLASSES[classId].name,
  classId,
  attributes: CLASSES[classId].base,
  appearance: CLASSES[classId].preset,
  sheet: createSheet(classId, CLASSES[classId].base),
}));

const TRAINING_DUMMIES: readonly DummyDef[] = [
  {
    name: "Esqueleto de treino",
    appearance: makeAppearance({ head: "skeleton_minion", body: "skeleton_minion", arms: "skeleton_minion", legs: "skeleton_minion", headwear: "none", cape: "skeleton_minion_cloak", mainHand: "bone_axe", offHand: "none" }),
    hp: 50,
    defense: 11,
    attack: { range: 3.6, test: "1d20+3", damage: "1d6+2", statusId: "none", clip: "1H_Melee_Attack_Chop" },
  },
  {
    name: "Guarda de ossos",
    appearance: CLASSES.death_knight.preset,
    hp: 80,
    defense: 14,
    attack: { range: 3.6, test: "1d20+4", damage: "1d8+2", statusId: "bleeding", clip: "1H_Melee_Attack_Slice_Diagonal" },
  },
  {
    name: "Atirador esqueleto",
    appearance: makeAppearance({ head: "skeleton_rogue", body: "skeleton_rogue", arms: "skeleton_rogue", legs: "skeleton_rogue", headwear: "skeleton_rogue_hood", cape: "skeleton_rogue", mainHand: "bone_crossbow", offHand: "none" }),
    hp: 40,
    defense: 12,
    attack: { range: 15, test: "1d20+3", damage: "1d6", statusId: "poisoned", clip: "2H_Ranged_Shoot" },
  },
];

const ABILITY_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"];
const ITEM_KEYS = ["KeyQ", "KeyE", "KeyR", "KeyF"];
const ACTION_LOCK_SECONDS = 0.85;
const IMPACT_DELAY_MS = 420;
const RESPAWN_MS = 4000;
const PLAYER_RESPAWN_MS = 3500;
const SUPPORT_RADIUS = 8;
const DUMMY_ATTACK_SECONDS = 3.5;

function poolsFrom(sheet: CharacterSheet): Pools {
  return {
    health: { ...sheet.resources.health, current: sheet.resources.health.max },
    mana: { ...sheet.resources.mana, current: sheet.resources.mana.max },
    stamina: { ...sheet.resources.stamina, current: sheet.resources.stamina.max },
  };
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return !!target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
}

/** Adiciona ou renova uma condição (a mesma condição não acumula, só renova a duração). */
function withStatus<T extends TargetStatus>(list: readonly T[], entry: T): T[] {
  return [...list.filter((s) => s.statusId !== entry.statusId), entry];
}

const statusName = (id: StatusId) => STATUSES[id].label;

export default function ArenaPage() {
  const go = useGo();
  const { user, role, profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const seed = Number(params.get("seed")) || 0;
  const room = params.get("room") ?? "";
  const mapDef = findMap(params.get("map")) ?? MAPS[0]!;
  const clientId = useMemo(() => newId("p"), []);
  const map = useMemo(() => generateArena(seed || 1, mapDef.theme), [seed, mapDef.theme]);

  const [fighters, setFighters] = useState<Fighter[]>(DEMO_FIGHTERS);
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

  // Reinicia o herói ao trocar de personagem ou de mapa.
  useEffect(() => {
    setPools(poolsFrom(fighter.sheet));
    setCooldowns({});
    setStatuses([]);
    setDead(false);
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
    setTargets(
      map.targetSpots.map((spot, index) => {
        const def = dummyDefs[index % dummyDefs.length]!;
        return { id: `t${index}`, name: def.name, appearance: def.appearance, position: [spot.x, 0, spot.z], facing: spot.facing, hp: def.hp, hpMax: def.hp, defense: def.defense, dead: false, preview: null, statuses: [] };
      }),
    );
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
    if (STATUSES[statusId].mechanic === "skipTurn") player.busyUntil = Math.max(player.busyUntil, clockRef.current + Math.max(1, turns) * TURN_SECONDS);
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
      setDead(true);
      setStatuses([]);
      player.busyUntil = clockRef.current + PLAYER_RESPAWN_MS / 1000;
      setPlayerPreview((current) => ({ clip: "Death_A", repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));
      addLog("Você foi derrotado! Renascendo no centro...", "hurt");
      window.setTimeout(() => {
        player.position.set(0, 0, 0);
        setPools(poolsFrom(fighterRef.current.sheet));
        setDead(false);
        setPlayerPreview((current) => ({ clip: "Spawn_Ground_Skeletons", repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));
      }, PLAYER_RESPAWN_MS);
    }
  }, [addFloating, addLog, player]);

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
      if (isDead) {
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

  const handleRoomEvent = useCallback((event: RoomEvent) => {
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
          return { ...t, hp: remote.hp, dead: remote.dead, statuses: [...remote.statuses] };
        }));
        break;
      case "support":
        if (event.to === clientIdRef.current) supportRef.current(event);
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
      if (!current.isHost || current.peers.length === 0) return;
      current.sendEvent({ type: "targets", from: clientId, targets: targetsRef.current.map((t) => ({ id: t.id, hp: t.hp, dead: t.dead, statuses: t.statuses })) });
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
      if (deadRef.current) return;
      setPools((current) => ({
        ...current,
        mana: { ...current.mana, current: Math.min(current.mana.max, current.mana.current + 1) },
        stamina: { ...current.stamina, current: Math.min(current.stamina.max, current.stamina.current + 2) },
      }));
    }, 500);

    const turn = window.setInterval(() => {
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

  const dummyTimers = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!hostile) return undefined;
    const timer = window.setInterval(() => {
      if (deadRef.current) return;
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
          const defense = fighterRef.current.sheet.combat.defense + sumMechanic(statusesRef.current, "defense");
          const test = rollFormula(def.attack.test);
          if (!test.critical && test.total < defense) {
            addFloating("Esquivou", "miss", selfHead());
            addLog(`${target.name} errou você (${test.total} vs DEF ${defense}).`, "miss");
            return;
          }
          const weakness = percentMultiplier(target.statuses, "outgoingDamage");
          damageSelfRef.current(Math.round(rollFormula(def.attack.damage).total * weakness * (test.critical ? 2 : 1)), target.name);
          if (def.attack.statusId !== "none" && Math.random() < 0.4) {
            applySelfStatusRef.current(def.attack.statusId, "", 3, target.name);
            addLog(`${target.name} deixou você ${statusName(def.attack.statusId).toLowerCase()}.`, "hurt");
          }
        }, 450);
      });
    }, 400);
    return () => window.clearInterval(timer);
  }, [hostile, dummyDefs, player, addFloating, addLog]);

  const applySelfStatusRef = useRef(applySelfStatus);
  applySelfStatusRef.current = applySelfStatus;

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

  const castAbility = (ability: Ability) => {
    const nowSeconds = performance.now() / 1000;
    if (!canAct()) return;
    if ((cooldowns[ability.id] ?? 0) > nowSeconds) return setMessage(`${ability.name} está recarregando.`);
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
    setCooldowns((current) => ({ ...current, [ability.id]: nowSeconds + cooldownSeconds(ability) }));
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
    const target = item.effect === "damage" ? pickTarget(12) : null;
    if (item.effect === "damage" && !target) return setMessage("Nenhum alvo ao alcance para arremessar.");
    setMessage("");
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
  const actionsRef = useRef({ castAbility, useItem, hotbar, itemBar, inventoryOpen, assignQuick });
  actionsRef.current = { castAbility, useItem, hotbar, itemBar, inventoryOpen, assignQuick };
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(event.code)) event.preventDefault();
      keys.current.add(event.code);
      if (event.repeat) return;
      const { castAbility: cast, useItem: consume, hotbar: abilities, itemBar: items, inventoryOpen: bagOpen, assignQuick: bind } = actionsRef.current;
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
              <select value={fighter.id} onChange={(e) => chooseFighter(e.target.value)}>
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
              <select value={mapDef.id} onChange={(e) => changeMap(randomSeed(), e.target.value)}>
                {MAPS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => changeMap(randomSeed(), mapDef.id)} title="Sortear outro mapa do mesmo tema">
              <RefreshCw size={15} /> Sortear <small className="muted">#{seed}</small>
            </button>
            <button type="button" className={hostile ? "btn btn-ghost toggle-on" : "btn btn-ghost"} onClick={() => setHostile((v) => !v)} title="Bonecos atacam quem chegar perto">
              <Swords size={15} /> Bonecos revidam: {hostile ? "sim" : "não"}
            </button>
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

        {dead && <div className="dead-banner">Derrotado — renascendo...</div>}

        <section className="hud-bottom">
          {message && <p className="hud-message">{message}</p>}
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
