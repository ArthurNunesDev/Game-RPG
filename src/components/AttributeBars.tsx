import { Minus, Plus } from "lucide-react";
import { ATTRIBUTES, ATTRIBUTE_INFO, BONUS_POINTS, CLASSES, type Attribute, type Attributes, type ClassId } from "../game/character/classes";

/** Escala visual das barras: maior valor possível (16 de base + bônus). */
const BAR_MAX = 22;

export function derivedStats(attributes: Attributes) {
  return {
    health: 40 + attributes.constitution * 6 + attributes.strength * 2,
    mana: 10 + attributes.intelligence * 5 + attributes.wisdom * 3,
    stamina: 30 + attributes.dexterity * 4 + attributes.constitution * 2,
  };
}

interface AttributeBarsProps {
  readonly classId: ClassId;
  readonly attributes: Attributes;
  /** Sem controles nem estatísticas derivadas. */
  readonly compact?: boolean;
  onChange?(attribute: Attribute, delta: 1 | -1): void;
  readonly remaining?: number;
}

export function AttributeBars({ classId, attributes, compact = false, onChange, remaining = 0 }: AttributeBarsProps) {
  const base = CLASSES[classId].base;
  const stats = derivedStats(attributes);

  return (
    <div className={compact ? "attributes compact" : "attributes"}>
      <ul className="attribute-list">
        {ATTRIBUTES.map((key) => {
          const value = attributes[key];
          const bonus = value - base[key];
          return (
            <li key={key} className="attribute-row" title={ATTRIBUTE_INFO[key].hint}>
              <span className="attribute-name">
                <abbr title={ATTRIBUTE_INFO[key].label}>{ATTRIBUTE_INFO[key].short}</abbr>
                {!compact && <span className="muted">{ATTRIBUTE_INFO[key].label}</span>}
              </span>
              <span className="attribute-bar" aria-hidden="true">
                <span className="attribute-base" style={{ width: `${(base[key] / BAR_MAX) * 100}%` }} />
                <span
                  className="attribute-bonus"
                  style={{ left: `${(base[key] / BAR_MAX) * 100}%`, width: `${(bonus / BAR_MAX) * 100}%` }}
                />
              </span>
              <span className="attribute-value tabular">
                {value}
                {bonus > 0 && <small>+{bonus}</small>}
              </span>
              {onChange && (
                <span className="attribute-controls">
                  <button type="button" className="icon-btn" aria-label={`Diminuir ${ATTRIBUTE_INFO[key].label}`} disabled={bonus <= 0} onClick={() => onChange(key, -1)}>
                    <Minus size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Aumentar ${ATTRIBUTE_INFO[key].label}`}
                    disabled={remaining <= 0 || bonus >= BONUS_POINTS}
                    onClick={() => onChange(key, 1)}
                  >
                    <Plus size={14} />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {!compact && (
        <dl className="derived-stats">
          <div><dt>Vida</dt><dd className="tabular">{stats.health}</dd></div>
          <div><dt>Mana</dt><dd className="tabular">{stats.mana}</dd></div>
          <div><dt>Vigor</dt><dd className="tabular">{stats.stamina}</dd></div>
        </dl>
      )}
    </div>
  );
}
