// HUD do combate por turnos: ordem de iniciativa (topo) e painel de ações do turno (acima da barra).

import { Dices, Footprints, Hourglass, Shield, Skull, Sparkles, Swords, Zap } from "lucide-react";
import type { ReactNode } from "react";
import type { Combatant, EncounterState, TurnBudget } from "./encounter";
import type { ArenaTarget } from "./types";
import type { Vitals } from "./useEncounter";

const METERS_PER_UNIT = 1 / 1.3;

interface TrackerProps {
  readonly encounter: EncounterState;
  readonly current: Combatant | null;
  readonly clientId: string;
  readonly selfVitals: Vitals;
  readonly vitals: Readonly<Record<string, Vitals>>;
  readonly targets: readonly ArenaTarget[];
  readonly presentIds: ReadonlySet<string>;
  onSelectNpc(id: string): void;
}

export function InitiativeTracker({ encounter, current, clientId, selfVitals, vitals, targets, presentIds, onSelectNpc }: TrackerProps) {
  if (encounter.phase === "rolling") {
    return (
      <div className="initiative-tracker frame-lite rolling" role="status">
        <Dices size={16} /> Rolando iniciativa...
      </div>
    );
  }
  return (
    <div className="initiative-tracker frame-lite" aria-label="Ordem de iniciativa">
      <span className="initiative-round">Rodada <strong>{encounter.round}</strong></span>
      <ol>
        {encounter.order.map((combatant) => {
          const target = combatant.kind === "npc" ? targets.find((t) => t.id === combatant.id) : undefined;
          const life = combatant.kind === "npc"
            ? target ? { hp: target.hp, hpMax: target.hpMax, dead: target.dead } : null
            : combatant.id === clientId ? selfVitals : vitals[combatant.id] ?? null;
          const away = combatant.kind === "player" && !presentIds.has(combatant.id);
          const classes = [
            "initiative-entry",
            combatant.kind,
            combatant.id === current?.id ? "current" : "",
            combatant.id === clientId ? "self" : "",
            life?.dead || away ? "out" : "",
          ].filter(Boolean).join(" ");
          const title = `${combatant.name}${combatant.detail ? ` (${combatant.detail})` : ""} · iniciativa ${combatant.initiative}${combatant.rollText}${away ? " · saiu da sala" : ""}`;
          const content = (
            <>
              <span className="initiative-score">{combatant.initiative}</span>
              <span className="initiative-name">
                {life?.dead ? <Skull size={11} /> : null}
                {combatant.id === clientId ? "Você" : combatant.kind === "player" ? combatant.detail || combatant.name : combatant.name}
              </span>
              {life && (
                <span className="initiative-hp" aria-hidden="true">
                  <span style={{ width: `${life.hpMax > 0 ? Math.max(0, Math.min(100, (life.hp / life.hpMax) * 100)) : 0}%` }} />
                </span>
              )}
            </>
          );
          return (
            <li key={combatant.id} className={classes} title={title}>
              {combatant.kind === "npc" && !life?.dead
                ? <button type="button" onClick={() => onSelectNpc(combatant.id)}>{content}</button>
                : <div>{content}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface TurnPanelProps {
  readonly current: Combatant | null;
  readonly isMyTurn: boolean;
  readonly inOrder: boolean;
  readonly budget: TurnBudget;
  readonly moveLeft: number;
  readonly moveMax: number;
  readonly secondsLeft: number | null;
  onEndTurn(): void;
}

export function TurnPanel({ current, isMyTurn, inOrder, budget, moveLeft, moveMax, secondsLeft, onEndTurn }: TurnPanelProps) {
  if (!inOrder) {
    return <div className="turn-panel frame-lite spectator"><Hourglass size={14} /> Combate em andamento — você entra no próximo.</div>;
  }
  const moved = moveLeft < moveMax - 0.05;
  return (
    <div className={isMyTurn ? "turn-panel frame-lite mine" : "turn-panel frame-lite"}>
      <strong className="turn-who">
        {isMyTurn ? "Seu turno" : current ? `Vez de ${current.kind === "player" ? current.detail || current.name : current.name}` : "Aguardando..."}
        {secondsLeft !== null && secondsLeft <= 30 && <small className="turn-timer"> · {secondsLeft}s</small>}
      </strong>
      <div className="turn-pips">
        {isMyTurn && (
          <>
            <Pip on={budget.standard} icon={<Swords size={13} />} label="Padrão" hint="Ataques, magias e habilidades comuns." />
            <Pip
              on={budget.move && moveLeft > 0.05}
              icon={<Footprints size={13} />}
              label={`Movimento ${(moveLeft * METERS_PER_UNIT).toFixed(1)}m`}
              hint={moved ? "Você já se deslocou: dá para continuar andando, mas habilidades de movimento ou completas ficam indisponíveis." : "Andar gasta o deslocamento do turno."}
            />
            <Pip on={budget.bonus} icon={<Zap size={13} />} label="Bônus" hint="Itens consumíveis e habilidades de ação bônus." />
          </>
        )}
        <Pip on={budget.reaction} icon={<Shield size={13} />} label="Reação" hint="Uma por rodada, até fora do seu turno." />
      </div>
      {isMyTurn && (
        <button type="button" className="btn btn-primary turn-end" onClick={onEndTurn}>
          <Sparkles size={14} /> Encerrar turno <kbd>Enter</kbd>
        </button>
      )}
    </div>
  );
}

function Pip({ on, icon, label, hint }: { on: boolean; icon: ReactNode; label: string; hint: string }) {
  return (
    <span className={on ? "turn-pip" : "turn-pip used"} title={`${label}: ${on ? "disponível" : "usada"}. ${hint}`}>
      {icon}
      {label}
    </span>
  );
}
