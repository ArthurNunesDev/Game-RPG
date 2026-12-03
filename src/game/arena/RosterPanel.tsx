// Painel do mestre: escolhe as criaturas da sala (bonecos de treino e fichas do bestiário).
// O rascunho só vale para todos ao aplicar; no combate por turnos o elenco fica travado.

import { Copy, Plus, RotateCcw, Skull, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DAMAGE_LABEL, describeAffinities } from "../sheet";
import { MAX_ROSTER, TRAINING_DUMMIES, type DummyDef } from "./fighters";

export interface RosterOption {
  readonly key: string;
  readonly def: DummyDef;
  readonly group: "Bonecos de treino" | "Seu bestiário";
}

interface Props {
  readonly current: readonly DummyDef[];
  readonly options: readonly RosterOption[];
  readonly locked: boolean;
  onApply(defs: readonly DummyDef[]): void;
  onClose(): void;
}

function summary(def: DummyDef): string {
  return `PV ${def.hp} · DEF ${def.defense}${def.armor ? ` · ARM ${def.armor}` : ""} · ${def.attack.damage} ${DAMAGE_LABEL[def.attack.damageType].toLowerCase()}`;
}

export function RosterPanel({ current, options, locked, onApply, onClose }: Props) {
  const [draft, setDraft] = useState<readonly DummyDef[]>(current);
  // Outro mestre (ou o anfitrião) mudou o elenco: o rascunho acompanha.
  useEffect(() => setDraft(current), [current]);

  const full = draft.length >= MAX_ROSTER;
  const changed = draft.length !== current.length || draft.some((def, index) => def !== current[index]);
  const groups = (["Bonecos de treino", "Seu bestiário"] as const).map((group) => ({ group, entries: options.filter((option) => option.group === group) }));

  return (
    <aside className="roster-panel frame-lite" aria-label="Criaturas da sala">
      <header className="roster-head">
        <Skull size={17} />
        <div>
          <strong>Criaturas da sala</strong>
          <small>{draft.length}/{MAX_ROSTER} · valem para todos ao aplicar</small>
        </div>
        <button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={14} /></button>
      </header>

      {locked && <p className="roster-locked">Combate em andamento: o elenco muda quando a luta acabar.</p>}

      <ol className="roster-list">
        {draft.length === 0 && <li className="muted small">Nenhuma criatura. Adicione abaixo.</li>}
        {draft.map((def, index) => (
          <li key={`${def.name}-${index}`}>
            <div>
              <strong>{def.name}</strong>
              <small>{summary(def)}</small>
              {describeAffinities(def.affinities) && <small className="roster-affinities">{describeAffinities(def.affinities)}</small>}
            </div>
            <button type="button" className="icon-btn" disabled={locked || full} title="Duplicar" aria-label={`Duplicar ${def.name}`} onClick={() => setDraft((list) => [...list.slice(0, index + 1), def, ...list.slice(index + 1)])}>
              <Copy size={13} />
            </button>
            <button type="button" className="icon-btn" disabled={locked} title="Remover" aria-label={`Remover ${def.name}`} onClick={() => setDraft((list) => list.filter((_, i) => i !== index))}>
              <X size={13} />
            </button>
          </li>
        ))}
      </ol>

      {groups.map(({ group, entries }) => (
        <section key={group} className="roster-options">
          <p className="eyebrow">{group}</p>
          {entries.length === 0 ? (
            <p className="muted small">Crie inimigos no bestiário para usá-los aqui.</p>
          ) : (
            <ul>
              {entries.map((option) => (
                <li key={option.key}>
                  <button type="button" className="roster-add" disabled={locked || full} onClick={() => setDraft((list) => [...list, option.def])}>
                    <Plus size={13} />
                    <span>
                      <strong>{option.def.name}</strong>
                      <small>{summary(option.def)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <footer className="roster-foot">
        <button type="button" className="link-btn small" disabled={locked} onClick={() => setDraft(TRAINING_DUMMIES)}>
          <RotateCcw size={12} /> Bonecos padrão
        </button>
        <button type="button" className="btn btn-primary btn-small" disabled={locked || !changed || draft.length === 0} onClick={() => onApply(draft)}>
          Aplicar na sala
        </button>
      </footer>
    </aside>
  );
}
