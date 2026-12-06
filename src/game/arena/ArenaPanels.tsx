// Painéis do HUD do campo de treino: barra superior, quadro do herói, alvos, ajuda e registro.

import { ArrowLeft, Check, Crosshair, HeartHandshake, Link2, RefreshCw, Settings, SlidersHorizontal, Swords, Target, Users, X } from "lucide-react";
import type { ReactNode } from "react";
import { CLASSES, CLASS_GROUPS } from "../character/classes";
import type { MapDef } from "../maps";
import { STATUSES } from "../status";
import type { Fighter, LogEntry, Pools } from "./fighters";
import type { ArenaTarget, TargetStatus } from "./types";
import type { PeerInfo } from "./useArenaRoom";

export function StatusRow({ statuses, large = false }: { statuses: readonly (TargetStatus & { readonly shieldLeft?: number })[]; large?: boolean }) {
  if (statuses.length === 0) return null;
  return (
    <div className={large ? "status-row large" : "status-row"}>
      {statuses.map((status) => {
        const def = STATUSES[status.statusId];
        return (
          <span key={status.statusId} className={def.negative ? "status-pill negative" : "status-pill"} style={{ borderColor: def.color, color: def.color }} title={def.description}>
            {def.label}
            {status.shieldLeft !== undefined ? ` ${status.shieldLeft}` : ""}
            <small>{status.turns}t</small>
          </span>
        );
      })}
    </div>
  );
}

function Bar({ label, tone, pool }: { label: string; tone: string; pool: { current: number; max: number } }) {
  return (
    <div className={`hud-bar hud-${tone}`}>
      <span className="hud-bar-fill" style={{ width: `${pool.max ? (pool.current / pool.max) * 100 : 0}%` }} />
      <span className="hud-bar-text">{label} {pool.current}/{pool.max}</span>
    </div>
  );
}

export function PlayerFrame({ fighter, pools, defense, armor, shieldLeft }: { fighter: Fighter; pools: Pools; defense: number; armor: number; shieldLeft: number | null }) {
  return (
    <div className="player-frame frame-lite">
      <div className="player-name">
        <strong>{fighter.name}</strong>
        <small>{CLASSES[fighter.classId].name} · DEF {defense}{armor ? ` · ARM ${armor}` : ""}</small>
      </div>
      <Bar label={shieldLeft ? `Vida (+${shieldLeft})` : "Vida"} tone="health" pool={pools.health} />
      <Bar label="Mana" tone="mana" pool={pools.mana} />
      <Bar label="Vigor" tone="stamina" pool={pools.stamina} />
    </div>
  );
}

export function TargetFrame({ target, children, onClear }: { target: ArenaTarget; children?: ReactNode; onClear(): void }) {
  return (
    <div className="target-frame frame-lite">
      <Crosshair size={15} />
      <div>
        <strong>{target.name}</strong>
        <div className="hud-bar hud-health small">
          <span className="hud-bar-fill" style={{ width: `${target.hpMax ? (target.hp / target.hpMax) * 100 : 0}%` }} />
          <span className="hud-bar-text">{target.dead ? "Derrotado" : `${target.hp}/${target.hpMax}`}</span>
        </div>
        <small className="muted">Defesa {target.defense}</small>
        {children}
        <StatusRow statuses={target.statuses} />
      </div>
      <button type="button" className="icon-btn" aria-label="Limpar alvo" onClick={onClear}><X size={14} /></button>
    </div>
  );
}

export function AllyFrame({ ally, onClear }: { ally: PeerInfo; onClear(): void }) {
  return (
    <div className="target-frame ally frame-lite">
      <HeartHandshake size={15} />
      <div>
        <strong>{ally.name}</strong>
        <small className="muted">{ally.heroName} · curas e bônus de alvo único vão para este aliado</small>
      </div>
      <button type="button" className="icon-btn" aria-label="Limpar aliado" onClick={onClear}><X size={14} /></button>
    </div>
  );
}

const CONTROLS: ReadonlyArray<readonly [string, string]> = [
  ["WASD", "Andar"],
  ["Shift", "Correr"],
  ["Espaço", "Pular"],
  ["1–9", "Habilidades"],
  ["Q E R F", "Atalhos de itens"],
  ["I", "Inventário"],
  ["Clique / Tab", "Alvo / aliado"],
  ["Botão direito", "Girar câmera"],
  ["Ctrl", "Travar câmera"],
  ["Roda", "Zoom"],
  ["Enter", "Encerrar turno"],
];

const TOUCH_CONTROLS: ReadonlyArray<readonly [string, string]> = [
  ["Analógico", "Andar · na borda, correr"],
  ["Arrastar a tela", "Girar câmera"],
  ["Pinça", "Zoom"],
  ["Tocar boneco", "Alvo / aliado"],
  ["Mira", "Próximo alvo"],
  ["Seta dupla", "Pular"],
  ["Segurar botão", "Ver detalhes"],
  ["Mochila", "Inventário e atalhos"],
];

export function HelpPanel({ myName, heroName, isHost, hostId, peers, touch = false, onClose }: { myName: string; heroName: string; isHost: boolean; hostId: string; peers: readonly PeerInfo[]; touch?: boolean; onClose(): void }) {
  return (
    <aside className="hud-help frame-lite">
      <header><strong>Controles</strong><button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={14} /></button></header>
      <dl>
        {(touch ? TOUCH_CONTROLS : CONTROLS).map(([key, action]) => <div key={key}><dt>{key}</dt><dd>{action}</dd></div>)}
      </dl>
      <p className="hud-peers-title">Na sala</p>
      <ul className="hud-peers">
        <li><strong>{myName}</strong> · {heroName}{isHost ? " (anfitrião)" : ""}</li>
        {peers.map((peer) => (
          <li key={peer.id}>{peer.name} · {peer.heroName}{peer.id === hostId ? " (anfitrião)" : ""}</li>
        ))}
      </ul>
    </aside>
  );
}

/**
 * Registro de combate. Em telas grandes aparece sozinho quando há algo registrado; em telas
 * pequenas fica escondido e abre pelo botão do canto (`open`).
 */
export function CombatLog({ entries, open = false, onClear, onClose }: { entries: readonly LogEntry[]; open?: boolean; onClear(): void; onClose?: () => void }) {
  if (entries.length === 0 && !open) return null;
  return (
    <aside className={open ? "combat-log frame-lite open" : "combat-log frame-lite"} aria-live="polite">
      <header>
        <span className="eyebrow">Combate</span>
        <div className="combat-log-actions">
          {entries.length > 0 && <button type="button" className="link-btn small" onClick={onClear}>Limpar</button>}
          {onClose && <button type="button" className="icon-btn combat-log-close" aria-label="Fechar registro" onClick={onClose}><X size={14} /></button>}
        </div>
      </header>
      {entries.length > 0 ? (
        <ul>{entries.map((entry) => <li key={entry.id} className={`log-${entry.tone}`}>{entry.text}</li>)}</ul>
      ) : (
        <p className="muted small">Nada registrado ainda.</p>
      )}
    </aside>
  );
}

interface TopBarProps {
  readonly fighters: readonly Fighter[];
  readonly fighter: Fighter;
  readonly demoFighters: readonly Fighter[];
  readonly maps: readonly MapDef[];
  readonly mapId: string;
  readonly seed: number;
  readonly inCombat: boolean;
  readonly hostile: boolean;
  readonly roomLabel: string;
  readonly roomStatus: string;
  readonly people: number;
  readonly copied: boolean;
  /** Controles extras (sessão da campanha, criaturas do mestre...). */
  readonly extra?: ReactNode;
  /** Telas pequenas e toque: as opções ficam num menu que abre pelo botão "Opções". */
  readonly menuOpen: boolean;
  onToggleMenu(): void;
  /** Abre as configurações (no menu compacto; nas telas grandes o botão fica no canto). */
  onOpenSettings(): void;
  onBack(): void;
  onChooseFighter(id: string): void;
  onChooseMap(id: string): void;
  onReroll(): void;
  onToggleCombat(): void;
  onToggleHostile(): void;
  onCopyInvite(): void;
}

export function ArenaTopBar(props: TopBarProps) {
  const own = props.fighters.filter((f) => !f.id.startsWith("demo-"));
  return (
    <div className={props.menuOpen ? "hud-group menu-open" : "hud-group"}>
      <button type="button" className="btn btn-ghost" onClick={props.onBack}><ArrowLeft size={15} /> <span className="hud-btn-label">Sair</span></button>
      <button
        type="button"
        className="btn btn-ghost hud-menu-toggle"
        aria-expanded={props.menuOpen}
        aria-controls="arena-options"
        onClick={props.onToggleMenu}
      >
        <SlidersHorizontal size={15} /> <span className="hud-btn-label">Opções</span>
      </button>
      {/* Em telas grandes este bloco some do layout (display: contents) e os controles ficam na barra. */}
      <div className="hud-options" id="arena-options">
        <label className="hud-select">
          <span>Herói</span>
          <select value={props.fighter.id} onChange={(e) => props.onChooseFighter(e.target.value)} disabled={props.inCombat}>
            {own.length > 0 && (
              <optgroup label="Seus heróis">
                {own.map((f) => <option key={f.id} value={f.id}>{f.name} ({CLASSES[f.classId].name})</option>)}
              </optgroup>
            )}
            {CLASS_GROUPS.map((group) => (
              <optgroup key={group.id} label={`Exemplo · ${group.label}`}>
                {props.demoFighters.filter((f) => CLASSES[f.classId].group === group.id).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="hud-select">
          <span>Mapa</span>
          <select value={props.mapId} onChange={(e) => props.onChooseMap(e.target.value)} disabled={props.inCombat}>
            {props.maps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-ghost" onClick={props.onReroll} title="Sortear outro mapa do mesmo tema" disabled={props.inCombat}>
          <RefreshCw size={15} /> Sortear <small className="muted">#{props.seed}</small>
        </button>
        <button
          type="button"
          className={props.inCombat ? "btn btn-ghost toggle-on" : "btn btn-ghost"}
          onClick={props.onToggleCombat}
          title={props.inCombat ? "Encerra o combate para todos na sala" : "Todos na sala rolam iniciativa e agem um de cada vez"}
        >
          <Swords size={15} /> {props.inCombat ? "Encerrar combate" : "Combate por turnos"}
        </button>
        {!props.inCombat && (
          <button type="button" className={props.hostile ? "btn btn-ghost toggle-on" : "btn btn-ghost"} onClick={props.onToggleHostile} title="Em tempo real, os bonecos atacam quem chegar perto">
            <Target size={15} /> Bonecos revidam: {props.hostile ? "sim" : "não"}
          </button>
        )}
        {props.extra}
        <div className="room-chip frame-lite" title={props.roomStatus === "online" ? "Conectado à sala" : "Conectando..."}>
          <span className={`room-dot ${props.roomStatus}`} />
          <Users size={14} />
          <span>{props.roomLabel} · <strong>{props.people}</strong></span>
          <button type="button" className="link-btn small" onClick={props.onCopyInvite}>
            {props.copied ? <><Check size={12} /> Copiado</> : <><Link2 size={12} /> Convidar</>}
          </button>
        </div>
        <button type="button" className="btn btn-ghost hud-settings" onClick={props.onOpenSettings}>
          <Settings size={15} /> Configurações
        </button>
      </div>
    </div>
  );
}
