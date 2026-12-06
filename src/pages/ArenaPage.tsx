import { Backpack, CircleHelp, Maximize, Minimize, Radio, ScrollText, Settings, Skull } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useGo } from "../app/Transition";
import { matchesMedia, useFullscreen, useMediaQuery, useTouchMode } from "../app/useViewport";
import { useAuth } from "../contexts/AuthContext";
import type { PreviewRequest } from "../game/character/ModularCharacter";
import {
  AbilitySlot,
  AbilityTooltip,
  HudTooltip,
  InventoryPanel,
  ItemTooltip,
  QUICK_KEY_LABELS,
  QuickSlot,
  isUsableItem,
  type TipAnchor,
  type TurnSlotInfo,
} from "../game/arena/ArenaHud";
import { AllyFrame, ArenaTopBar, CombatLog, HelpPanel, PlayerFrame, StatusRow, TargetFrame } from "../game/arena/ArenaPanels";
import {
  AREA_RADIUS,
  RESOURCE_SHORT,
  affinityMultiplier,
  animationFor,
  cooldownSeconds,
  has,
  mitigate,
  needsTarget,
  percentMultiplier,
  rangeInUnits,
  resolveAgainst,
  rollHealing,
  sumMechanic,
} from "../game/arena/combat";
import { ITEM_ACTION, abilityActionCost } from "../game/arena/encounter";
import { InitiativeTracker, TurnPanel } from "../game/arena/EncounterHud";
import { DEFAULT_ROSTER, DEMO_FIGHTERS, MAX_ROSTER, TRAINING_DUMMIES, dummyFromNpc, isNewerRoster, parseRosterDefs, type DummyDef, type Fighter, type Roster } from "../game/arena/fighters";
import { RosterPanel, type RosterOption } from "../game/arena/RosterPanel";
import { TouchActions, TouchStick } from "../game/arena/TouchControls";
import { FpsMeter } from "../game/arena/FpsMeter";
import { generateArena, randomSeed } from "../game/arena/generateMap";
import { createPlayerState, type ArenaTarget, type Locomotion } from "../game/arena/types";
import { useArenaFeedback } from "../game/arena/useArenaFeedback";
import { useArenaInput } from "../game/arena/useArenaInput";
import { randomRoomCode, useArenaRoom, type HitEvent, type RoomEvent } from "../game/arena/useArenaRoom";
import { useArenaTargets } from "../game/arena/useArenaTargets";
import { useCampaignSession } from "../game/arena/useCampaignSession";
import { useQuickSlots } from "../game/arena/useQuickSlots";
import { useSelfCombatant } from "../game/arena/useSelfCombatant";
import { useTurnCombat } from "../game/arena/useTurnCombat";
import { rollFormula } from "../game/dice";
import { MAPS, findMap } from "../game/maps";
import { dealsDamage, describeAffinities, effectiveStats, newId, type Ability, type InventoryItem } from "../game/sheet";
import { STATUSES, TURN_SECONDS } from "../game/status";
import { consumeItem, listCharacters } from "../lib/characters";
import { errorMessage } from "../lib/supabase";
import { useOpenSettings } from "../settings/SettingsHost";
import { useSettings } from "../settings/store";

const ArenaScene = lazy(() => import("../game/arena/ArenaScene"));

const ACTION_LOCK_SECONDS = 0.85;
const IMPACT_DELAY_MS = 420;
const ITEM_DELAY_MS = 380;
const SUPPORT_RADIUS = 8;
const DUMMY_ATTACK_SECONDS = 3.5;
const THROW_RANGE = 12;

/** Celular (em pé ou deitado) e janelas pequenas: HUD enxuto, um painel por vez. */
const SMALL_HUD_QUERY = "(max-width: 860px), (max-height: 560px)";
/** Abaixo disso a barra de cima não cabe numa linha: as opções vão para um menu. */
const COMPACT_BAR_QUERY = "(max-width: 1100px), (max-height: 560px)";
/** Espaço livre ao lado da faixa de baixo para o analógico (e os botões) ficarem nos cantos. */
const TOUCH_SIDE_ROOM = 170;

type SupportEvent = Extract<RoomEvent, { type: "support" }>;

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
  // Criaturas da sala (sincronizadas) e, para o mestre, as fichas do bestiário disponíveis.
  const [roster, setRoster] = useState<Roster>(DEFAULT_ROSTER);
  const [bestiary, setBestiary] = useState<readonly DummyDef[]>([]);
  const [rosterOpen, setRosterOpen] = useState(false);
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

  // Heróis do usuário e, para o mestre, as criaturas do bestiário (escolhidas no painel "Criaturas").
  useEffect(() => {
    if (!user || role === "observer") return;
    let active = true;
    void listCharacters("hero", user.id).then((heroes) => {
      if (!active || heroes.length === 0) return;
      setFighters([...heroes.map((h) => ({ id: h.id, name: h.name, classId: h.classId, attributes: h.attributes, appearance: h.appearance, sheet: h.sheet })), ...DEMO_FIGHTERS]);
    }).catch(() => undefined);
    if (role === "gm") {
      void listCharacters("npc", user.id).then((npcs) => {
        if (!active) return;
        setBestiary(npcs.filter((n) => n.disposition !== "ally").slice(0, 40).map((n, i) => dummyFromNpc(n, i)));
      }).catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [user, role]);

  const player = useMemo(createPlayerState, [map, fighter.id]);
  const clockRef = useRef(0);
  const combatRef = useRef(false);
  const feedback = useArenaFeedback();
  const { addFloating, addLog, setMessage } = feedback;
  // Defesa, armadura, máximos e afinidades com o equipamento da ficha.
  const stats = useMemo(() => effectiveStats(fighter.sheet), [fighter.sheet]);
  const self = useSelfCombatant({ fighter, stats, player, resetKey: map, clockRef, combatRef, feedback });
  const targets = useArenaTargets({ map, defs: roster.defs, myName, combatRef, feedback });
  const session = useCampaignSession(room, user?.id ?? null);
  // Mestre escolhe as criaturas; na sala de uma campanha, só o mestre dela.
  const canManageRoster = role === "gm" && (session.campaignId ? session.isOwner : true);
  // Sessão ao vivo da campanha com um herói seu: itens gastos saem da ficha no banco.
  const sessionItems = session.live && Boolean(user) && !fighter.id.startsWith("demo-");

  const [locomotion, setLocomotion] = useState<Locomotion>("idle");
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => performance.now() / 1000);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedAllyId, setSelectedAllyId] = useState<string | null>(null);
  // A ajuda começa aberta só no computador; no celular ela cobriria o jogo.
  const [helpOpen, setHelpOpen] = useState(() => !matchesMedia(SMALL_HUD_QUERY) && !matchesMedia("(pointer: coarse)"));
  const [menuOpen, setMenuOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  // Controles de toque: automático (último toque/mouse), sempre ou nunca (configurações).
  const { device: deviceSettings } = useSettings();
  const autoTouch = useTouchMode();
  const touch = deviceSettings.touchControls === "always" ? true : deviceSettings.touchControls === "never" ? false : autoTouch;
  const touchScale = deviceSettings.touchScale;
  const openSettings = useOpenSettings();
  const smallHud = useMediaQuery(SMALL_HUD_QUERY);
  const compactBar = useMediaQuery(COMPACT_BAR_QUERY) || touch;
  const fullscreen = useFullscreen();
  const [hostile, setHostile] = useState(false);
  const [remotePreviews, setRemotePreviews] = useState<Record<string, PreviewRequest>>({});
  const [copied, setCopied] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [tip, setTip] = useState<TipAnchor | null>(null);
  const hoveredItemRef = useRef<string | null>(null);
  const locomotionRef = useRef(locomotion);
  locomotionRef.current = locomotion;
  const fighterRef = useRef(fighter);
  fighterRef.current = fighter;

  // Recargas e itens recomeçam ao trocar de herói ou de mapa.
  useEffect(() => {
    setCooldowns({});
    setItemCounts(Object.fromEntries(fighterRef.current.sheet.inventory.map((item) => [item.id, item.quantity])));
    setTip(null);
  }, [fighter.id, map]);

  useEffect(() => {
    setSelectedId(null);
  }, [map, roster.defs]);

  const { quickSlots, assign: assignQuick, unassign: unassignQuick, clear: clearQuick } = useQuickSlots(fighter);

  // --- Sala multijogador ------------------------------------------------------------------

  const setMapParams = useCallback((nextSeed: number, nextMap: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("seed", String(nextSeed));
      next.set("map", nextMap);
      return next;
    }, { replace: true });
  }, [setParams]);

  const roomEventRef = useRef<(event: RoomEvent) => void>(() => undefined);
  const roomState = useArenaRoom({
    room: room || "lobby",
    local: params.get("local") === "1",
    self: { id: clientId, name: myName, heroName: fighter.name, appearance: fighter.appearance, seed, mapId: mapDef.id },
    onEvent: (event) => roomEventRef.current(event),
  });
  const roomRef = useRef(roomState);
  roomRef.current = roomState;
  const send = useCallback((event: RoomEvent) => roomRef.current.sendEvent(event), []);

  const turn = useTurnCombat({
    room: { clientId, isHost: roomState.isHost, hostId: roomState.hostId, peers: roomState.peers, remoteStates: roomState.remoteStates, send },
    rosterVersion: roster.version,
    myName,
    fighter,
    player,
    map,
    self,
    targets,
    combatRef,
    feedback,
  });
  const { encounter, inCombat, isMyTurn } = turn;

  // --- Elenco de criaturas: vale o mais novo; durante o combate, fica para depois ---------------
  const rosterRef = useRef(roster);
  rosterRef.current = roster;
  const pendingRoster = useRef<Roster | null>(null);
  const adoptRoster = useCallback((incoming: Roster) => {
    if (!isNewerRoster(rosterRef.current, incoming)) return;
    if (combatRef.current) {
      if (!pendingRoster.current || isNewerRoster(pendingRoster.current, incoming)) pendingRoster.current = incoming;
      return;
    }
    rosterRef.current = incoming;
    setRoster(incoming);
  }, []);
  useEffect(() => {
    if (inCombat || !pendingRoster.current) return;
    const next = pendingRoster.current;
    pendingRoster.current = null;
    adoptRoster(next);
  }, [inCombat, adoptRoster]);

  const applyRoster = (defs: readonly DummyDef[]) => {
    if (combatRef.current || defs.length === 0) return;
    const next: Roster = { version: Date.now(), author: clientId, defs: defs.slice(0, MAX_ROSTER) };
    rosterRef.current = next;
    setRoster(next);
    send({ type: "roster", from: clientId, version: next.version, author: next.author, defs: next.defs });
    addLog(`Criaturas da sala: ${next.defs.map((def) => def.name).join(", ")}.`, "info");
    setRosterOpen(false);
  };

  // O anfitrião repassa o elenco escolhido para quem chega (e de tempos em tempos).
  const peerCount = roomState.peers.length;
  useEffect(() => {
    if (!roomState.isHost || peerCount === 0) return undefined;
    const share = () => {
      const current = rosterRef.current;
      if (current.version > 0) send({ type: "roster", from: clientId, version: current.version, author: current.author, defs: current.defs });
    };
    share();
    const timer = window.setInterval(share, 10_000);
    return () => window.clearInterval(timer);
  }, [roomState.isHost, peerCount, clientId, send]);

  const rosterOptions = useMemo((): RosterOption[] => [
    ...TRAINING_DUMMIES.map((def, index): RosterOption => ({ key: `t${index}`, def, group: "Bonecos de treino" })),
    ...bestiary.map((def, index): RosterOption => ({ key: `b${index}`, def, group: "Seu bestiário" })),
  ], [bestiary]);

  /** Apoio recebido de outro jogador (cura, bônus, purificação). */
  const receiveSupport = (event: SupportEvent) => {
    const label = `${event.fromName} · ${event.ability}`;
    if (event.kind === "heal") self.heal(event.amount, label);
    else if (event.kind === "cleanse") self.cleanse("none", label);
    else if (event.statusId !== "none") {
      self.applyStatus(event.statusId, event.potency, event.turns, event.fromName);
      addLog(`${label}: ${STATUSES[event.statusId].label}.`, "heal");
    }
  };

  const lastLocalSeedChange = useRef(0);
  roomEventRef.current = (event) => {
    if (turn.handleEvent(event)) return;
    switch (event.type) {
      case "act":
        setRemotePreviews((current) => ({ ...current, [event.from]: { clip: event.clip, repetitions: 1, nonce: event.nonce } }));
        break;
      case "hits":
        targets.applyHits(event.hits, event.fromName, event.ability);
        break;
      case "fx": {
        const state = roomState.remoteStates.current.get(event.from);
        if (state) addFloating(event.text, event.tone, [state.x, 2.6, state.z]);
        addLog(event.log, event.tone === "heal" ? "heal" : "info");
        break;
      }
      case "seed":
        lastLocalSeedChange.current = performance.now();
        setMapParams(event.seed, event.mapId);
        break;
      case "targets":
        // Estado de um elenco diferente (troca ainda chegando) seria aplicado na criatura errada.
        if (event.from === roomRef.current.hostId && (event.rosterVersion ?? 0) === rosterRef.current.version) targets.applySnapshot(event.targets);
        break;
      case "support":
        if (event.to === clientId) receiveSupport(event);
        break;
      case "npcAttack":
        turn.handleNpcAttack(event);
        break;
      case "roster": {
        const defs = parseRosterDefs(event.defs);
        if (defs.length > 0 && typeof event.version === "number" && typeof event.author === "string") adoptRoster({ version: event.version, author: event.author, defs });
        break;
      }
      default:
        break;
    }
  };

  // Quem chega adota o mapa do anfitrião.
  const hostPeer = roomState.peers.find((p) => p.id === roomState.hostId);
  useEffect(() => {
    if (performance.now() - lastLocalSeedChange.current < 4000 || !hostPeer?.seed) return;
    if (hostPeer.seed !== seed || hostPeer.mapId !== mapDef.id) setMapParams(hostPeer.seed, hostPeer.mapId || mapDef.id);
  }, [hostPeer, seed, mapDef.id, setMapParams]);

  // Posição ~10x/s; o anfitrião manda o estado dos bonecos a cada 2 s; no combate, todos mandam a vida.
  const { poolsRef, deadRef, regenTick, tickStatuses, receiveNpcAttack } = self;
  const { snapshot: targetSnapshot, realtimeTick, animate: animateTarget, defFor, targetsRef } = targets;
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
      current.sendEvent({ type: "targets", from: clientId, rosterVersion: rosterRef.current.version, targets: targetSnapshot() });
    }, 2000);
    return () => {
      window.clearInterval(position);
      window.clearInterval(snapshot);
    };
  }, [clientId, deadRef, player, poolsRef, targetSnapshot]);

  // Tempo real: recuperação, condições no herói e (anfitrião) nos bonecos. Pausado no combate por turnos.
  useEffect(() => {
    const clock = window.setInterval(() => {
      setNow(performance.now() / 1000);
      if (!combatRef.current) regenTick();
    }, 500);
    const tick = window.setInterval(() => {
      if (combatRef.current) return;
      if (!deadRef.current) tickStatuses();
      if (!roomRef.current.isHost) return;
      const hits = realtimeTick();
      if (hits.length > 0) send({ type: "hits", from: clientId, fromName: "Condições", ability: "condições", hits });
    }, TURN_SECONDS * 1000);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(tick);
    };
  }, [clientId, deadRef, realtimeTick, regenTick, send, tickStatuses]);

  // Bonecos revidam (opcional, só em tempo real): atacam quem chega perto.
  const dummyTimers = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!hostile) return undefined;
    const timer = window.setInterval(() => {
      if (deadRef.current || combatRef.current) return;
      const nowSeconds = performance.now() / 1000;
      for (const target of targetsRef.current) {
        if (target.dead || has(target.statuses, "skipTurn")) continue;
        if ((dummyTimers.current[target.id] ?? 0) > nowSeconds) continue;
        const def = defFor(target.id);
        const distance = Math.hypot(target.position[0] - player.position.x, target.position[2] - player.position.z);
        if (distance > def.attack.range) continue;
        dummyTimers.current[target.id] = nowSeconds + DUMMY_ATTACK_SECONDS + Math.random();
        animateTarget(target.id, def.attack.clip);
        const attack = {
          npcName: target.name,
          test: def.attack.test,
          damage: def.attack.damage,
          damageType: def.attack.damageType,
          attributes: def.attributes,
          statusId: def.attack.statusId,
          outgoing: percentMultiplier(target.statuses, "outgoingDamage"),
        };
        window.setTimeout(() => receiveNpcAttack(attack), 450);
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [hostile, animateTarget, deadRef, defFor, player, receiveNpcAttack, targetsRef]);

  // --- Habilidades e itens -----------------------------------------------------------------

  const hotbar = useMemo(() => fighter.sheet.abilities.filter((a) => a.kind !== "passive").slice(0, 9), [fighter]);
  const itemBar = useMemo(() => quickSlots.map((id) => fighter.sheet.inventory.find((item) => item.id === id) ?? null), [fighter, quickSlots]);

  const distanceTo = (x: number, z: number) => Math.hypot(x - player.position.x, z - player.position.z);

  const pickTarget = (range: number): ArenaTarget | null => {
    const alive = targetsRef.current.filter((t) => !t.dead);
    const selected = alive.find((t) => t.id === selectedId);
    if (selected) return distanceTo(selected.position[0], selected.position[2]) <= range ? selected : null;
    return alive
      .filter((t) => distanceTo(t.position[0], t.position[2]) <= range)
      .sort((a, b) => distanceTo(a.position[0], a.position[2]) - distanceTo(b.position[0], b.position[2]))[0] ?? null;
  };

  /** Aliados que recebem um efeito de apoio: em si, no aliado selecionado ou nos próximos. */
  const supportTargets = (ability: Ability): { self: boolean; peers: string[] } => {
    if (ability.target === "self") return { self: true, peers: [] };
    const nearby = roomState.peers.filter((p) => {
      const state = roomState.remoteStates.current.get(p.id);
      return state && distanceTo(state.x, state.z) <= (ability.target === "allies" ? SUPPORT_RADIUS : rangeInUnits(ability.range));
    }).map((p) => p.id);
    if (ability.target === "allies") return { self: true, peers: nearby };
    if (selectedAllyId && nearby.includes(selectedAllyId)) return { self: false, peers: [selectedAllyId] };
    return { self: true, peers: [] };
  };

  const startAction = (clip: string, face: [number, number] | null) => {
    player.busyUntil = clockRef.current + ACTION_LOCK_SECONDS;
    player.faceTarget = face ? player.position.clone().set(face[0], 0, face[1]) : null;
    self.animate(clip);
    send({ type: "act", from: clientId, clip, nonce: Date.now() });
  };

  const canAct = (): boolean => {
    if (deadRef.current) return false;
    if (has(self.statusesRef.current, "skipTurn")) {
      setMessage("Você está atordoado.");
      return false;
    }
    return clockRef.current >= player.busyUntil;
  };

  /** Falta recurso para a habilidade (vida não pode ser paga com o último ponto). */
  const lacks = (ability: Ability): boolean => {
    if (ability.resource === "none" || ability.cost <= 0) return false;
    const pool = self.pools[ability.resource].current;
    return ability.resource === "health" ? pool <= ability.cost : pool < ability.cost;
  };

  const castAbility = (ability: Ability) => {
    const nowSeconds = performance.now() / 1000;
    if (!canAct()) return;
    const cost = abilityActionCost(ability);
    if (combatRef.current) {
      const turnsLeft = turn.turnCooldowns[ability.id] ?? 0;
      if (turnsLeft > 0) return setMessage(`${ability.name} recarrega em ${turnsLeft} ${turnsLeft === 1 ? "turno" : "turnos"}.`);
      const blocked = turn.turnBlock(cost);
      if (blocked) return setMessage(blocked);
    } else if ((cooldowns[ability.id] ?? 0) > nowSeconds) {
      return setMessage(`${ability.name} está recarregando.`);
    }
    if (!self.canPay(ability.resource, ability.cost)) return setMessage(`${RESOURCE_SHORT[ability.resource]} insuficiente para ${ability.name}.`);

    const offensive = needsTarget(ability);
    const primary = offensive ? pickTarget(rangeInUnits(ability.range)) : null;
    if (offensive && !primary) return setMessage(selectedId ? "Alvo fora do alcance — aproxime-se." : `Nenhum alvo ao alcance. ${touch ? "Toque" : "Clique"} num boneco ou aproxime-se.`);
    setMessage("");

    self.spend(ability.resource, ability.cost, ability.name);
    if (combatRef.current) {
      turn.payTurnAction(cost);
      turn.startCooldown(ability);
    } else {
      setCooldowns((current) => ({ ...current, [ability.id]: nowSeconds + cooldownSeconds(ability) }));
    }
    if (primary) setSelectedId(primary.id);
    startAction(animationFor(ability, fighter.appearance.parts.mainHand), primary ? [primary.position[0], primary.position[2]] : null);

    const caster = fighter;
    const casterStats = stats;
    window.setTimeout(() => {
      if (!primary) {
        const { self: onSelf, peers } = supportTargets(ability);
        const label = ability.name || "Habilidade";
        const turns = Math.max(1, ability.conditionTurns || 1);
        if (ability.effect === "healing") {
          const amount = rollHealing(ability, caster.attributes);
          if (onSelf) self.heal(amount, label);
          for (const to of peers) send({ type: "support", from: clientId, fromName: myName, to, ability: label, kind: "heal", amount, statusId: "none", potency: "", turns: 0 });
        }
        if (ability.effect === "cleanse") {
          if (onSelf) self.cleanse("none", label);
          for (const to of peers) send({ type: "support", from: clientId, fromName: myName, to, ability: label, kind: "cleanse", amount: 0, statusId: "none", potency: "", turns: 0 });
        }
        if (ability.statusId !== "none" && ability.effect !== "cleanse") {
          if (onSelf) self.applyStatus(ability.statusId, ability.statusPotency, turns, myName);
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
      const blessing = sumMechanic(self.statusesRef.current, "testBonus");
      const outgoing = percentMultiplier(self.statusesRef.current, "outgoingDamage");
      // Bônus de arma/equipamento valem para habilidades de ataque.
      const weapon = ability.kind === "attack" ? { attack: casterStats.attackBonus, damage: casterStats.damageBonus } : { attack: 0, damage: 0 };
      const testBonus = blessing + weapon.attack;
      const isDamage = dealsDamage(ability);

      const hits: HitEvent[] = victims.map((victim) => {
        const defense = victim.defense + sumMechanic(victim.statuses, "defense");
        const result = resolveAgainst(ability, caster.attributes, defense - testBonus);
        const landed = result.kind === "hit" || result.kind === "crit";
        const raw = landed && isDamage && "amount" in result ? Math.max(0, result.amount + weapon.damage) : 0;
        const { multiplier, affinity } = affinityMultiplier(victim.affinities, isDamage ? ability.damageType : null);
        return {
          targetId: victim.id,
          outcome: result.kind,
          amount: mitigate(raw, outgoing * percentMultiplier(victim.statuses, "incomingDamage") * multiplier, victim.armor),
          statusId: landed ? ability.statusId : "none",
          statusPotency: ability.statusPotency,
          statusTurns: Math.max(1, ability.conditionTurns || 2),
          testText: result.test ? ` (${result.test.total}${testBonus ? `${testBonus > 0 ? "+" : ""}${testBonus}` : ""} vs DEF ${defense})` : "",
          affinity: landed && raw > 0 ? affinity : "normal",
        };
      });
      targets.applyHits(hits, myName, ability.name);
      send({ type: "hits", from: clientId, fromName: myName, ability: ability.name, hits });
      // Drenar vida e afins: descrição pede cura de metade do dano.
      if (/metade do dano/i.test(ability.description)) self.heal(Math.floor(hits.reduce((sum, h) => sum + h.amount, 0) / 2), ability.name);
    }, IMPACT_DELAY_MS);
  };

  /** Efeito do item (depois da animação e, na sessão, da confirmação do banco). */
  const resolveItem = (item: InventoryItem, owner: Fighter, target: ArenaTarget | null) => {
    const label = item.name || "Item";
    let amount = 0;
    try {
      amount = item.formula ? Math.max(0, rollFormula(item.formula, owner.attributes).total) : 0;
    } catch {
      addLog(`${label}: fórmula inválida na ficha.`, "info");
      return;
    }
    switch (item.effect) {
      case "heal":
        self.heal(amount, label);
        break;
      case "mana":
      case "stamina":
        self.restore(item.effect, amount, label);
        break;
      case "cure":
        self.cleanse(item.statusId, label);
        break;
      case "buff":
        if (item.statusId !== "none") self.applyStatus(item.statusId, "", item.statusTurns || 3, label);
        break;
      case "damage": {
        if (!target) break;
        const current = targetsRef.current.find((t) => t.id === target.id) ?? target;
        const { multiplier, affinity } = affinityMultiplier(current.affinities, item.damageType);
        const dealt = mitigate(amount, percentMultiplier(current.statuses, "incomingDamage") * multiplier, current.armor);
        const hits: HitEvent[] = [{ targetId: target.id, outcome: "hit", amount: dealt, statusId: item.statusId, statusPotency: "", statusTurns: item.statusTurns || 2, testText: "", affinity }];
        targets.applyHits(hits, myName, label);
        send({ type: "hits", from: clientId, fromName: myName, ability: label, hits });
        break;
      }
      default:
        break;
    }
  };

  const applyItem = (item: InventoryItem) => {
    if (!isUsableItem(item)) return setMessage(`${item.name} não pode ser usado em combate.`);
    if (!canAct()) return;
    const count = itemCounts[item.id] ?? 0;
    if (count <= 0) return setMessage(`Acabou: ${item.name}.`);
    const blocked = turn.turnBlock(ITEM_ACTION);
    if (blocked) return setMessage(blocked);
    const target = item.effect === "damage" ? pickTarget(THROW_RANGE) : null;
    if (item.effect === "damage" && !target) return setMessage("Nenhum alvo ao alcance para arremessar.");
    setMessage("");
    turn.payTurnAction(ITEM_ACTION);
    setItemCounts((current) => ({ ...current, [item.id]: count - 1 }));
    startAction(item.effect === "damage" ? "Throw" : "Use_Item", target ? [target.position[0], target.position[2]] : null);

    const owner = fighter;
    // Na sessão ao vivo o item sai da ficha no banco antes de fazer efeito; se falhar, volta.
    const confirmed: Promise<boolean> = sessionItems
      ? consumeItem(owner.id, item.id).then(
        (left) => {
          setItemCounts((current) => ({ ...current, [item.id]: Math.min(current[item.id] ?? left, left) }));
          setFighters((list) => list.map((f) => (f.id === owner.id
            ? { ...f, sheet: { ...f.sheet, inventory: f.sheet.inventory.map((entry) => (entry.id === item.id ? { ...entry, quantity: left } : entry)) } }
            : f)));
          return true;
        },
        (error: unknown) => {
          setItemCounts((current) => ({ ...current, [item.id]: (current[item.id] ?? 0) + 1 }));
          setMessage(`${item.name || "Item"} não foi usado: ${errorMessage(error, "falha ao gravar na ficha.")}`);
          return false;
        },
      )
      : Promise.resolve(true);

    window.setTimeout(() => {
      void confirmed.then((ok) => {
        if (ok) resolveItem(item, owner, target);
      });
    }, ITEM_DELAY_MS);
  };

  const cycleTarget = () => {
    const alive = targetsRef.current.filter((t) => !t.dead);
    if (alive.length === 0) return;
    const index = alive.findIndex((t) => t.id === selectedId);
    setSelectedAllyId(null);
    setSelectedId(alive[(index + 1) % alive.length]!.id);
  };

  const closeInventory = () => {
    setInventoryOpen(false);
    setTip(null);
  };

  /** Em telas pequenas cabe um painel por vez: abrir um fecha os outros (e o menu de opções). */
  const closeOverlays = (keep: "help" | "log" | "roster" | "inventory") => {
    setMenuOpen(false);
    if (!smallHud) return;
    if (keep !== "help") setHelpOpen(false);
    if (keep !== "log") setLogOpen(false);
    if (keep !== "roster") setRosterOpen(false);
    if (keep !== "inventory") closeInventory();
  };

  const toggleInventory = () => {
    hoveredItemRef.current = null;
    setTip(null);
    if (inventoryOpen) {
      setInventoryOpen(false);
      return;
    }
    closeOverlays("inventory");
    setInventoryOpen(true);
  };

  const toggleHelp = () => {
    const next = !helpOpen;
    if (next) closeOverlays("help");
    setHelpOpen(next);
  };

  const toggleLog = () => {
    const next = !logOpen;
    if (next) closeOverlays("log");
    setLogOpen(next);
  };

  // O menu de opções fecha ao tocar fora dele.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".hud-group")) return;
      setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuOpen]);

  // Altura das faixas de cima e de baixo do HUD, para painéis e controles de toque não se
  // sobreporem a elas (as faixas mudam com o tamanho da tela, o alvo escolhido e o combate).
  const hudRef = useRef<HTMLDivElement>(null);
  const hudTopRef = useRef<HTMLElement>(null);
  const hudBottomRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const hud = hudRef.current;
    const top = hudTopRef.current;
    const bottom = hudBottomRef.current;
    if (!hud || !top || !bottom) return undefined;
    const update = () => {
      hud.style.setProperty("--hud-top-h", `${top.offsetHeight}px`);
      hud.style.setProperty("--hud-bottom-h", `${bottom.offsetHeight}px`);
      hud.style.setProperty("--hud-bottom-w", `${bottom.offsetWidth}px`);
      // Controles de toque: nos cantos de baixo quando sobra espaço ao lado da faixa (tablet
      // deitado); senão, logo acima dela.
      let content = 0;
      for (const child of Array.from(bottom.children)) {
        if (child instanceof HTMLElement && getComputedStyle(child).position !== "absolute") content = Math.max(content, child.offsetWidth);
      }
      const sideRoom = (hud.clientWidth - content) / 2;
      hud.style.setProperty("--touch-lift", sideRoom >= TOUCH_SIDE_ROOM * touchScale ? "0px" : `${bottom.offsetHeight + 12}px`);
    };
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(hud);
    observer.observe(top);
    observer.observe(bottom);
    return () => observer.disconnect();
  }, [touchScale]);

  // Registro em telas pequenas: um ponto avisa que chegou algo novo desde a última olhada.
  const latestLogId = feedback.log[0]?.id ?? "";
  const [seenLogId, setSeenLogId] = useState("");
  useEffect(() => {
    if (logOpen) setSeenLogId(latestLogId);
  }, [logOpen, latestLogId]);
  const logUnread = latestLogId !== "" && latestLogId !== seenLogId && !logOpen;

  const { keys, stick, cameraLocked } = useArenaInput({
    ability: (slot) => {
      const ability = hotbar[slot];
      if (ability) castAbility(ability);
    },
    item: (slot) => {
      // Com o inventário aberto, a tecla fixa o item sob o mouse no atalho.
      const hovered = hoveredItemRef.current;
      if (inventoryOpen && hovered) assignQuick(slot, hovered);
      else {
        const item = itemBar[slot];
        if (item) applyItem(item);
      }
    },
    endTurn: turn.endMyTurn,
    toggleInventory,
    jump: () => {
      if (!has(self.statusesRef.current, "skipTurn")) player.jumpRequested = true;
    },
    cycleTarget,
    escape: () => {
      if (menuOpen) {
        setMenuOpen(false);
        return;
      }
      if (inventoryOpen) {
        closeInventory();
        return;
      }
      setSelectedId(null);
      setSelectedAllyId(null);
    },
    notify: setMessage,
  });

  // --- Interface ----------------------------------------------------------------------------

  const turnInfo = (ability: Ability): TurnSlotInfo | null => {
    if (!inCombat) return null;
    return { cooldownTurns: turn.turnCooldowns[ability.id] ?? 0, blocked: turn.turnBlock(abilityActionCost(ability)) };
  };
  const presentIds = new Set([clientId, ...roomState.peers.map((peer) => peer.id)]);
  const selfVitals = { hp: self.pools.health.current, hpMax: self.pools.health.max, dead: self.dead };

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
          lacking={lacks(ability)}
          turn={turnInfo(ability)}
          touch={touch}
        />
      );
    }
    const item = fighter.sheet.inventory.find((entry) => entry.id === tip.id);
    if (!item) return null;
    const quick = quickSlots.indexOf(item.id);
    const hint = inventoryOpen && hoveredItemRef.current === item.id
      ? isUsableItem(item) ? (touch ? "Toque e escolha o atalho abaixo" : "Duplo clique usa · Q/E/R/F fixa") : "Item da ficha"
      : touch ? "Toque para usar · atalhos no inventário" : `Tecla ${QUICK_KEY_LABELS[quick] ?? "?"} · botão direito remove`;
    return <ItemTooltip item={item} count={itemCounts[item.id] ?? 0} hint={hint} />;
  })();

  const selected = targets.targets.find((t) => t.id === selectedId) ?? null;
  const selectedAlly = roomState.peers.find((p) => p.id === selectedAllyId) ?? null;
  const changeMap = (nextSeed: number, nextMap: string) => {
    lastLocalSeedChange.current = performance.now();
    setMapParams(nextSeed, nextMap);
    send({ type: "seed", from: clientId, seed: nextSeed, mapId: nextMap });
  };
  const chooseFighter = (id: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.set("character", id);
    return next;
  });
  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setMessage("Não foi possível copiar o link. Copie da barra de endereço.");
    }
  };
  const back = () => go(user ? "/home" : "/", { label: user ? "Voltando ao salão" : "Voltando ao acampamento" });
  const shield = self.statuses.find((s) => s.shieldLeft !== undefined);
  const arenaClass = ["arena", self.dead ? "player-dead" : "", touch ? "touch-ui" : "", compactBar ? "hud-compact" : "", deviceSettings.stickSide === "right" ? "stick-right" : ""].filter(Boolean).join(" ");

  return (
    <main className={arenaClass}>
      <Suspense fallback={null}>
        <ArenaScene
          map={map}
          appearance={fighter.appearance}
          keys={keys}
          stick={stick}
          player={player}
          playerPreview={self.preview}
          locomotion={locomotion}
          onLocomotion={setLocomotion}
          targets={targets.targets}
          selectedTargetId={selectedId}
          onSelectTarget={(id) => {
            setSelectedId(id);
            if (id) setSelectedAllyId(null);
          }}
          floating={feedback.floating}
          clockRef={clockRef}
          peers={roomState.peers}
          remoteStates={roomState.remoteStates}
          remotePreviews={remotePreviews}
          selectedAllyId={selectedAllyId}
          onSelectAlly={(id) => {
            setSelectedAllyId(id);
            setSelectedId(null);
          }}
          cameraLocked={cameraLocked}
        />
      </Suspense>

      <div className="hud" ref={hudRef}>
        <header className="hud-top" ref={hudTopRef}>
          <ArenaTopBar
            fighters={fighters}
            fighter={fighter}
            demoFighters={DEMO_FIGHTERS}
            maps={MAPS}
            mapId={mapDef.id}
            seed={seed}
            inCombat={inCombat}
            hostile={hostile}
            roomLabel={room.startsWith("c-") ? "Sala da campanha" : `Sala ${room}`}
            roomStatus={roomState.status}
            people={roomState.peers.length + 1}
            copied={copied}
            menuOpen={menuOpen}
            onToggleMenu={() => setMenuOpen((open) => !open)}
            onOpenSettings={() => {
              setMenuOpen(false);
              openSettings();
            }}
            onBack={back}
            onChooseFighter={(id) => {
              setMenuOpen(false);
              chooseFighter(id);
            }}
            onChooseMap={(id) => {
              setMenuOpen(false);
              changeMap(randomSeed(), id);
            }}
            onReroll={() => {
              setMenuOpen(false);
              changeMap(randomSeed(), mapDef.id);
            }}
            onToggleCombat={() => {
              setMenuOpen(false);
              if (inCombat) turn.stop();
              else turn.start();
            }}
            onToggleHostile={() => {
              setMenuOpen(false);
              setHostile((v) => !v);
            }}
            onCopyInvite={() => void copyInvite()}
            extra={canManageRoster || session.live ? (
              <>
                {session.live && (
                  <span className="live-pill" title={sessionItems ? "Sessão da campanha: itens usados saem da ficha." : "Escolha um herói seu para os itens contarem na ficha."}>
                    <Radio size={12} /> Sessão ao vivo
                  </span>
                )}
                {canManageRoster && (
                  <button
                    type="button"
                    className={rosterOpen ? "btn btn-ghost toggle-on" : "btn btn-ghost"}
                    title="Escolher as criaturas da sala"
                    onClick={() => {
                      // O painel abre no lugar da ajuda.
                      const next = !rosterOpen;
                      if (next) closeOverlays("roster");
                      setRosterOpen(next);
                      setHelpOpen(false);
                    }}
                  >
                    <Skull size={15} /> Criaturas
                  </button>
                )}
              </>
            ) : null}
          />

          {selected && (
            <TargetFrame target={selected} onClear={() => setSelectedId(null)}>
              {describeAffinities(selected.affinities) && <small className="target-affinities">{describeAffinities(selected.affinities)}</small>}
            </TargetFrame>
          )}
          {selectedAlly && <AllyFrame ally={selectedAlly} onClear={() => setSelectedAllyId(null)} />}

          <div className="hud-corner">
            {fullscreen.supported && (
              <button type="button" className="icon-btn hud-icon" aria-label={fullscreen.active ? "Sair da tela cheia" : "Tela cheia"} title={fullscreen.active ? "Sair da tela cheia" : "Tela cheia"} onClick={fullscreen.toggle}>
                {fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}
              </button>
            )}
            <button type="button" className="icon-btn hud-icon hud-log-toggle" aria-label="Registro de combate" aria-pressed={logOpen} onClick={toggleLog}>
              <ScrollText size={17} />
              {logUnread && <span className="hud-dot" aria-hidden="true" />}
            </button>
            <button type="button" className="icon-btn hud-icon hud-help-toggle" aria-label="Controles" aria-pressed={helpOpen} onClick={toggleHelp}><CircleHelp size={18} /></button>
            <button type="button" className="icon-btn hud-icon hud-settings" aria-label="Configurações" title="Configurações" onClick={openSettings}><Settings size={17} /></button>
          </div>
        </header>

        {encounter && (
          <InitiativeTracker
            encounter={encounter}
            current={turn.current}
            clientId={clientId}
            selfVitals={selfVitals}
            vitals={turn.vitals}
            targets={targets.targets}
            presentIds={presentIds}
            onSelectNpc={(id) => {
              setSelectedId(id);
              setSelectedAllyId(null);
            }}
          />
        )}

        {rosterOpen && canManageRoster && (
          <RosterPanel current={roster.defs} options={rosterOptions} locked={inCombat} onApply={applyRoster} onClose={() => setRosterOpen(false)} />
        )}

        {helpOpen && (
          <HelpPanel myName={myName} heroName={fighter.name} isHost={roomState.isHost} hostId={roomState.hostId} peers={roomState.peers} touch={touch} onClose={() => setHelpOpen(false)} />
        )}

        {inventoryOpen && (
          <InventoryPanel
            heroName={fighter.name}
            items={fighter.sheet.inventory}
            counts={itemCounts}
            quickSlots={quickSlots}
            sessionItems={sessionItems}
            touch={touch}
            onUse={applyItem}
            onAssign={(slot, itemId) => assignQuick(slot, itemId)}
            onUnassign={unassignQuick}
            onRestock={() => {
              setItemCounts(Object.fromEntries(fighter.sheet.inventory.map((item) => [item.id, item.quantity])));
              addLog("Inventário reposto conforme a ficha.", "info");
            }}
            onOpenSheet={user && !fighter.id.startsWith("demo-") ? () => go(`/characters/${fighter.id}/sheet`) : null}
            onClose={closeInventory}
            onHoverItem={(itemId, rect, side) => {
              hoveredItemRef.current = itemId;
              setTip(itemId && rect ? { kind: "item", id: itemId, rect, side } : null);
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

        {self.dead && <div className="dead-banner">{inCombat ? "Caído — volta ao fim do combate" : "Derrotado — renascendo..."}</div>}
        {feedback.banner && !self.dead && <div className="turn-banner" role="status">{feedback.banner}</div>}

        {deviceSettings.showFps && <FpsMeter />}
        {touch && <TouchStick stick={stick} />}
        {touch && (
          <TouchActions
            onJump={() => {
              if (!has(self.statusesRef.current, "skipTurn")) player.jumpRequested = true;
            }}
            onCycleTarget={cycleTarget}
          />
        )}

        <section className="hud-bottom" ref={hudBottomRef}>
          {feedback.message && <p className="hud-message">{feedback.message}</p>}
          {encounter?.phase === "active" && (
            <TurnPanel
              current={turn.current}
              isMyTurn={isMyTurn}
              inOrder={turn.inOrder}
              budget={turn.budget}
              moveLeft={player.moveBudget ?? 0}
              moveMax={turn.moveMax}
              secondsLeft={turn.turnSecondsLeft}
              onEndTurn={turn.endMyTurn}
            />
          )}
          <PlayerFrame
            fighter={fighter}
            pools={self.pools}
            defense={stats.defense + sumMechanic(self.statuses, "defense")}
            armor={stats.armor}
            shieldLeft={shield?.shieldLeft ?? null}
          />
          <StatusRow statuses={self.statuses} large />
          <div className="action-bars">
            <div className="hotbar" role="toolbar" aria-label="Habilidades">
              {hotbar.length === 0 && <p className="muted small">Este herói não tem habilidades ativas. Adicione na ficha.</p>}
              {hotbar.map((ability, index) => (
                <AbilitySlot
                  key={ability.id}
                  ability={ability}
                  keyLabel={String(index + 1)}
                  cooldownLeft={Math.max(0, (cooldowns[ability.id] ?? 0) - now)}
                  lacking={lacks(ability)}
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
                    onUse={() => item && applyItem(item)}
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
                <button type="button" className={`slot bag-slot${inventoryOpen ? " active" : ""}`} onClick={toggleInventory} aria-label="Inventário (I)" aria-pressed={inventoryOpen}>
                  <Backpack className="slot-icon" size={24} strokeWidth={1.8} />
                  <kbd className="slot-key">I</kbd>
                </button>
                <span className="slot-label">Inventário</span>
              </div>
            </div>
          </div>
        </section>

        <CombatLog entries={feedback.log} open={logOpen} onClear={feedback.clearLog} {...(smallHud ? { onClose: () => setLogOpen(false) } : {})} />
      </div>
    </main>
  );
}
