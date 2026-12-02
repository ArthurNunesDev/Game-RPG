import { ArrowLeft, CircleHelp, Crosshair, Dices, RefreshCw, X } from "lucide-react";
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
  needsTarget,
  rangeInUnits,
  resolveAgainst,
  rollHealing,
} from "../game/arena/combat";
import { createPlayerState, type ArenaTarget, type FloatingText, type Locomotion } from "../game/arena/ArenaScene";
import { generateArena, randomSeed } from "../game/arena/generateMap";
import { createSheet, newId, type Ability, type CharacterSheet, type ResourceKind } from "../game/sheet";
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
  readonly tone: "hit" | "crit" | "miss" | "heal" | "info";
}

type Pools = Record<Exclude<ResourceKind, "none">, { current: number; max: number }>;

const DEMO_FIGHTERS: Fighter[] = CLASS_IDS.map((classId) => ({
  id: `demo-${classId}`,
  name: CLASSES[classId].name,
  classId,
  attributes: CLASSES[classId].base,
  appearance: CLASSES[classId].preset,
  sheet: createSheet(classId, CLASSES[classId].base),
}));

const TRAINING_DUMMIES: ReadonlyArray<{ name: string; appearance: CharacterAppearance; hp: number; defense: number }> = [
  {
    name: "Esqueleto de treino",
    appearance: makeAppearance({ head: "skeleton_minion", body: "skeleton_minion", arms: "skeleton_minion", legs: "skeleton_minion", headwear: "none", cape: "skeleton_minion_cloak", mainHand: "bone_axe", offHand: "none" }),
    hp: 50,
    defense: 11,
  },
  {
    name: "Guarda de ossos",
    appearance: CLASSES.death_knight.preset,
    hp: 80,
    defense: 14,
  },
  {
    name: "Atirador esqueleto",
    appearance: makeAppearance({ head: "skeleton_rogue", body: "skeleton_rogue", arms: "skeleton_rogue", legs: "skeleton_rogue", headwear: "skeleton_rogue_hood", cape: "skeleton_rogue", mainHand: "bone_crossbow", offHand: "none" }),
    hp: 40,
    defense: 12,
  },
];

const ABILITY_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"];
const ACTION_LOCK_SECONDS = 0.85;
const IMPACT_DELAY_MS = 420;
const RESPAWN_MS = 4000;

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

export default function ArenaPage() {
  const go = useGo();
  const { user, role } = useAuth();
  const [params, setParams] = useSearchParams();
  const seed = Number(params.get("seed")) || 0;
  const map = useMemo(() => generateArena(seed || 1), [seed]);

  const [fighters, setFighters] = useState<Fighter[]>(DEMO_FIGHTERS);
  const [npcDummies, setNpcDummies] = useState<typeof TRAINING_DUMMIES>(TRAINING_DUMMIES);
  const fighterId = params.get("character");
  const fighter = fighters.find((f) => f.id === fighterId) ?? fighters[0] ?? DEMO_FIGHTERS[0]!;

  // Semente aleatória na primeira visita, gravada na URL para dar para repetir o mapa.
  useEffect(() => {
    if (!seed) setParams((current) => { const next = new URLSearchParams(current); next.set("seed", String(randomSeed())); return next; }, { replace: true });
  }, [seed, setParams]);

  // Heróis do usuário (com ficha real) e, para o mestre, criaturas do bestiário como alvos.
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
        setNpcDummies(enemies.map((n) => ({ name: n.name, appearance: n.appearance, hp: Math.max(1, n.sheet.resources.health.max), defense: n.sheet.combat.defense })));
      }).catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [user, role]);

  const keys = useRef(new Set<string>());
  const player = useMemo(createPlayerState, [map, fighter.id]); // novo mapa/herói = volta ao centro
  const clockRef = useRef(0);
  const [locomotion, setLocomotion] = useState<Locomotion>("idle");
  const [playerPreview, setPlayerPreview] = useState<PreviewRequest | null>(null);
  const [pools, setPools] = useState<Pools>(() => poolsFrom(fighter.sheet));
  const [playerConditions, setPlayerConditions] = useState<string[]>([]);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => performance.now() / 1000);
  const [targets, setTargets] = useState<ArenaTarget[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [floating, setFloating] = useState<FloatingText[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState("");
  const [helpOpen, setHelpOpen] = useState(true);
  const targetsRef = useRef(targets);
  targetsRef.current = targets;

  // Reinicia recursos e alvos ao trocar de herói ou de mapa.
  useEffect(() => {
    setPools(poolsFrom(fighter.sheet));
    setCooldowns({});
    setPlayerConditions([]);
  }, [fighter]);

  useEffect(() => {
    setTargets(
      map.targetSpots.map((spot, index) => {
        const def = npcDummies[index % npcDummies.length]!;
        return {
          id: `t${index}`,
          name: def.name,
          appearance: def.appearance,
          position: [spot.x, 0, spot.z],
          facing: spot.facing,
          hp: def.hp,
          hpMax: def.hp,
          defense: def.defense,
          dead: false,
          preview: null,
          conditions: [],
        };
      }),
    );
    setSelectedId(null);
  }, [map, npcDummies]);

  // Regeneração lenta de mana e vigor para dar para continuar testando + relógio das recargas.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(performance.now() / 1000);
      setPools((current) => ({
        ...current,
        mana: { ...current.mana, current: Math.min(current.mana.max, current.mana.current + 1) },
        stamina: { ...current.stamina, current: Math.min(current.stamina.max, current.stamina.current + 2) },
      }));
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  const addFloating = useCallback((text: string, tone: FloatingText["tone"], position: readonly [number, number, number]) => {
    const id = newId("ft");
    setFloating((current) => [...current, { id, text, tone, position: [position[0] + (Math.random() - 0.5) * 0.6, position[1], position[2]] }]);
    window.setTimeout(() => setFloating((current) => current.filter((f) => f.id !== id)), 1300);
  }, []);

  const addLog = useCallback((text: string, tone: LogEntry["tone"]) => {
    setLog((current) => [{ id: newId("log"), text, tone }, ...current].slice(0, 30));
  }, []);

  const hotbar = useMemo(() => {
    return fighter.sheet.abilities.filter((a) => a.kind !== "passive").slice(0, 9);
  }, [fighter]);

  const pickTarget = useCallback((ability: Ability): ArenaTarget | null => {
    const range = rangeInUnits(ability.range);
    const alive = targetsRef.current.filter((t) => !t.dead);
    const distance = (t: ArenaTarget) => Math.hypot(t.position[0] - player.position.x, t.position[2] - player.position.z);
    const selected = alive.find((t) => t.id === selectedId);
    if (selected) return distance(selected) <= range ? selected : null;
    const nearest = alive.filter((t) => distance(t) <= range).sort((a, b) => distance(a) - distance(b))[0];
    return nearest ?? null;
  }, [player, selectedId]);

  const castAbility = useCallback((ability: Ability) => {
    const nowSeconds = performance.now() / 1000;
    if (clockRef.current < player.busyUntil) return;
    if ((cooldowns[ability.id] ?? 0) > nowSeconds) {
      setMessage(`${ability.name} está recarregando.`);
      return;
    }
    if (ability.resource !== "none" && pools[ability.resource].current < ability.cost) {
      setMessage(`${RESOURCE_SHORT[ability.resource]} insuficiente para ${ability.name}.`);
      return;
    }

    const primary = needsTarget(ability) ? pickTarget(ability) : null;
    if (needsTarget(ability) && !primary) {
      setMessage(selectedId ? "Alvo fora do alcance — aproxime-se." : "Nenhum alvo ao alcance. Clique num boneco ou aproxime-se.");
      return;
    }
    setMessage("");

    // Custo, recarga, animação e trava de ação.
    if (ability.resource !== "none" && ability.cost > 0) {
      const resource = ability.resource;
      setPools((current) => ({ ...current, [resource]: { ...current[resource], current: current[resource].current - ability.cost } }));
    }
    setCooldowns((current) => ({ ...current, [ability.id]: nowSeconds + cooldownSeconds(ability) }));
    player.busyUntil = clockRef.current + ACTION_LOCK_SECONDS;
    player.faceTarget = primary ? player.position.clone().set(primary.position[0], 0, primary.position[2]) : null;
    if (primary) setSelectedId(primary.id);
    setPlayerPreview((current) => ({ clip: animationFor(ability, fighter.appearance.parts.mainHand), repetitions: 1, nonce: (current?.nonce ?? 0) + 1 }));

    const selfPosition: [number, number, number] = [player.position.x, 2.6, player.position.z];

    window.setTimeout(() => {
      // Efeitos em si mesmo / aliados.
      if (!primary) {
        if (ability.effect === "healing") {
          const amount = rollHealing(ability, fighter.attributes);
          setPools((current) => ({ ...current, health: { ...current.health, current: Math.min(current.health.max, current.health.current + amount) } }));
          addFloating(`+${amount}`, "heal", selfPosition);
          addLog(`${ability.name}: curou ${amount} de vida.`, "heal");
        } else if (ability.condition) {
          const condition = ability.condition;
          setPlayerConditions((current) => [...current.filter((c) => c !== condition), condition]);
          window.setTimeout(() => setPlayerConditions((current) => current.filter((c) => c !== condition)), Math.max(1, ability.conditionTurns) * 2500);
          addFloating(condition, "status", selfPosition);
          addLog(`${ability.name}: ${condition}.`, "info");
        } else {
          addLog(`${ability.name} usada.`, "info");
        }
        return;
      }

      // Alvo principal e, em área, os vizinhos.
      const victims = ability.target === "area"
        ? targetsRef.current.filter((t) => !t.dead && Math.hypot(t.position[0] - primary.position[0], t.position[2] - primary.position[2]) <= AREA_RADIUS)
        : targetsRef.current.filter((t) => t.id === primary.id && !t.dead);

      const updates = new Map<string, Partial<ArenaTarget>>();
      for (const victim of victims) {
        const result = resolveAgainst(ability, fighter.attributes, victim.defense);
        const head: [number, number, number] = [victim.position[0], 2.8, victim.position[2]];
        const testText = result.test ? ` (${result.test.total} vs DEF ${victim.defense})` : "";

        if (result.kind === "miss" || result.kind === "fumble") {
          addFloating(result.kind === "fumble" ? "Falha crítica" : "Errou", "miss", head);
          addLog(`${ability.name} → ${victim.name}: ${result.kind === "fumble" ? "falha crítica" : "errou"}${testText}.`, "miss");
          continue;
        }

        const isDamage = ability.effect === "damage" || (ability.kind === "attack" && ability.effect !== "debuff");
        const amount = isDamage && "amount" in result ? result.amount : 0;
        const hp = Math.max(0, victim.hp - amount);
        const dead = hp === 0;
        const conditions = ability.condition && !dead ? [...victim.conditions.filter((c) => c !== ability.condition), ability.condition] : victim.conditions;
        updates.set(victim.id, {
          hp,
          dead,
          conditions,
          preview: { clip: dead ? "Death_A" : "Hit_A", repetitions: 1, nonce: Date.now() + Math.random() },
        });

        if (amount > 0) addFloating(result.kind === "crit" ? `${amount}!` : String(amount), result.kind === "crit" ? "crit" : "damage", head);
        if (ability.condition) addFloating(ability.condition, "status", [head[0], head[1] + 0.5, head[2]]);
        addLog(
          `${ability.name} → ${victim.name}: ${result.kind === "crit" ? "CRÍTICO, " : ""}${amount > 0 ? `${amount} de dano` : "acertou"}${ability.condition ? `, ${ability.condition}` : ""}${testText}${dead ? ". Derrotado!" : "."}`,
          result.kind === "crit" ? "crit" : "hit",
        );

        if (ability.condition && !dead) {
          const condition = ability.condition;
          window.setTimeout(() => setTargets((current) => current.map((t) => (t.id === victim.id ? { ...t, conditions: t.conditions.filter((c) => c !== condition) } : t))), Math.max(1, ability.conditionTurns) * 2500);
        }
        if (dead) {
          window.setTimeout(() => {
            setTargets((current) => current.map((t) => (t.id === victim.id ? { ...t, hp: t.hpMax, dead: false, conditions: [], preview: { clip: "Spawn_Ground_Skeletons", repetitions: 1, nonce: Date.now() } } : t)));
          }, RESPAWN_MS);
        }
      }
      if (updates.size > 0) setTargets((current) => current.map((t) => (updates.has(t.id) ? { ...t, ...updates.get(t.id) } : t)));
    }, IMPACT_DELAY_MS);
  }, [addFloating, addLog, cooldowns, fighter, pickTarget, player, pools, selectedId]);

  const cycleTarget = useCallback(() => {
    const alive = targetsRef.current.filter((t) => !t.dead);
    if (alive.length === 0) return;
    const index = alive.findIndex((t) => t.id === selectedId);
    setSelectedId(alive[(index + 1) % alive.length]!.id);
  }, [selectedId]);

  // Teclado: movimento (lido a cada frame pela cena) + atalhos.
  const hotbarRef = useRef(hotbar);
  hotbarRef.current = hotbar;
  const castAbilityRef = useRef(castAbility);
  castAbilityRef.current = castAbility;
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(event.code)) event.preventDefault();
      keys.current.add(event.code);
      if (event.repeat) return;
      const slot = ABILITY_KEYS.indexOf(event.code);
      if (slot >= 0 && hotbarRef.current[slot]) castAbilityRef.current(hotbarRef.current[slot]!);
      if (event.code === "Space") player.jumpRequested = true;
      if (event.code === "Tab") cycleTarget();
      if (event.code === "Escape") setSelectedId(null);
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
  }, [cycleTarget, player]);

  const selected = targets.find((t) => t.id === selectedId) ?? null;
  const newMap = () => setParams((current) => { const next = new URLSearchParams(current); next.set("seed", String(randomSeed())); return next; });
  const chooseFighter = (id: string) => setParams((current) => { const next = new URLSearchParams(current); next.set("character", id); return next; });
  const back = () => go(user ? "/home" : "/", { label: user ? "Voltando ao salão" : "Voltando ao acampamento" });

  const bar = (label: string, tone: string, pool: { current: number; max: number }) => (
    <div className={`hud-bar hud-${tone}`}>
      <span className="hud-bar-fill" style={{ width: `${pool.max ? (pool.current / pool.max) * 100 : 0}%` }} />
      <span className="hud-bar-text">{label} {pool.current}/{pool.max}</span>
    </div>
  );

  return (
    <main className="arena">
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
          onSelectTarget={setSelectedId}
          floating={floating}
          clockRef={clockRef}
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
            <button type="button" className="btn btn-ghost" onClick={newMap} title="Gerar outro mapa aleatório">
              <RefreshCw size={15} /> Novo mapa <small className="muted">#{seed}</small>
            </button>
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
                <small className="muted">Defesa {selected.defense}{selected.conditions.length ? ` · ${selected.conditions.join(", ")}` : ""}</small>
              </div>
              <button type="button" className="icon-btn" aria-label="Limpar alvo" onClick={() => setSelectedId(null)}><X size={14} /></button>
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
              <div><dt>Clique / Tab</dt><dd>Escolher alvo</dd></div>
              <div><dt>Arrastar</dt><dd>Girar câmera</dd></div>
              <div><dt>Roda</dt><dd>Zoom</dd></div>
            </dl>
          </aside>
        )}

        <section className="hud-bottom">
          {message && <p className="hud-message">{message}</p>}
          <div className="player-frame frame-lite">
            <div className="player-name">
              <strong>{fighter.name}</strong>
              <small>{CLASSES[fighter.classId].name}{playerConditions.length ? ` · ${playerConditions.join(", ")}` : ""}</small>
            </div>
            {bar("Vida", "health", pools.health)}
            {bar("Mana", "mana", pools.mana)}
            {bar("Vigor", "stamina", pools.stamina)}
          </div>
          <div className="hotbar">
            {hotbar.length === 0 && <p className="muted small">Este herói não tem habilidades ativas. Adicione na ficha.</p>}
            {hotbar.map((ability, index) => {
              const remaining = Math.max(0, (cooldowns[ability.id] ?? 0) - now);
              const total = cooldownSeconds(ability);
              const lacking = ability.resource !== "none" && pools[ability.resource].current < ability.cost;
              return (
                <button
                  key={ability.id}
                  type="button"
                  className={`hotbar-slot kind-${ability.kind} ${lacking ? "lacking" : ""}`}
                  onClick={() => castAbility(ability)}
                  title={`${ability.name}${ability.description ? ` — ${ability.description}` : ""}`}
                >
                  <span className="hotbar-key">{index + 1}</span>
                  <span className="hotbar-name">{ability.name || "Sem nome"}</span>
                  <span className="hotbar-meta">
                    {ability.powerFormula && <><Dices size={11} /> {ability.powerFormula}</>}
                    {ability.resource !== "none" && ability.cost > 0 && <em>{ability.cost} {RESOURCE_SHORT[ability.resource]}</em>}
                  </span>
                  {remaining > 0.05 && (
                    <span className="hotbar-cooldown" style={{ height: `${Math.min(100, (remaining / total) * 100)}%` }}>
                      <span>{remaining.toFixed(1)}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {log.length > 0 && (
          <aside className="combat-log frame-lite" aria-live="polite">
            <header><span className="eyebrow">Combate</span><button type="button" className="link-btn small" onClick={() => setLog([])}>Limpar</button></header>
            <ul>
              {log.map((entry) => <li key={entry.id} className={`log-${entry.tone}`}>{entry.text}</li>)}
            </ul>
          </aside>
        )}
      </div>
    </main>
  );
}
