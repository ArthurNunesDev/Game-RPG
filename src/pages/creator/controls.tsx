import { RotateCcw } from "lucide-react";
import { useId, type CSSProperties, type ReactNode } from "react";
import { normalizeHex } from "../../game/character/appearance";
import { partOption, slotOptionIds, type OptionGroup, type SlotKey } from "../../game/character/catalog";

export function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="creator-section">
      <header className="section-header">
        <div>
          <h3>{title}</h3>
          {hint && <p className="muted">{hint}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

const GROUP_ORDER: readonly OptionGroup[] = [
  "Humano",
  "Morto-vivo",
  "Chapéus",
  "Coroas",
  "Orelhas",
  "Chifres",
  "Acessório",
  "Arma de uma mão",
  "Arma de duas mãos",
  "Escudo",
  "Outros",
];

interface SlotPickerProps {
  readonly slot: SlotKey;
  readonly value: string;
  onChange(value: string): void;
  readonly disabled?: boolean;
}

/** Grade de opções de um slot, agrupada (Humano / Morto-vivo, tipos de arma...). */
export function SlotPicker({ slot, value, onChange, disabled = false }: SlotPickerProps) {
  const ids = slotOptionIds(slot);
  const groups = new Map<OptionGroup, string[]>();
  for (const id of ids) {
    if (id === "none") continue;
    const group = partOption(slot, id).group;
    groups.set(group, [...(groups.get(group) ?? []), id]);
  }

  const renderOption = (id: string) => (
    <button
      key={id}
      type="button"
      className={id === value ? "option active" : "option"}
      aria-pressed={id === value}
      onClick={() => onChange(id)}
      disabled={disabled}
    >
      {partOption(slot, id).label}
    </button>
  );

  return (
    <div className={disabled ? "slot-picker disabled" : "slot-picker"}>
      {ids.includes("none") && <div className="option-grid">{renderOption("none")}</div>}
      {GROUP_ORDER.filter((group) => groups.has(group)).map((group) => (
        <div key={group} className="option-group">
          {groups.size > 1 && <p className="option-group-label">{group}</p>}
          <div className="option-grid">{(groups.get(group) ?? []).map(renderOption)}</div>
        </div>
      ))}
    </div>
  );
}

interface ColorPickerProps {
  readonly label: string;
  readonly value: string | null;
  readonly swatches: readonly string[];
  onChange(value: string | null): void;
  /** Mostra a opção "Original" (cor da textura). */
  readonly allowOriginal?: boolean;
  /** Valor considerado "neutro" para o botão de resetar. */
  readonly neutral?: string | null;
}

export function ColorPicker({ label, value, swatches, onChange, allowOriginal = false, neutral = null }: ColorPickerProps) {
  const inputId = useId();
  const isCustom = value !== null && !swatches.includes(value);

  return (
    <div className="color-picker">
      <div className="color-picker-header">
        <span>{label}</span>
        {value !== neutral && (
          <button type="button" className="link-btn small" onClick={() => onChange(neutral)}>
            <RotateCcw size={12} /> Original
          </button>
        )}
      </div>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {allowOriginal && (
          <button
            type="button"
            role="radio"
            aria-checked={value === null}
            className={value === null ? "swatch swatch-original active" : "swatch swatch-original"}
            title="Cor original"
            onClick={() => onChange(null)}
          />
        )}
        {swatches.map((swatch) => (
          <button
            key={swatch}
            type="button"
            role="radio"
            aria-checked={value === swatch}
            className={value === swatch ? "swatch active" : "swatch"}
            style={{ backgroundColor: swatch }}
            title={swatch}
            onClick={() => onChange(swatch)}
          />
        ))}
        <label
          htmlFor={inputId}
          className={isCustom ? "swatch swatch-custom active" : "swatch swatch-custom"}
          style={isCustom && value ? { backgroundColor: value } : undefined}
          title="Cor personalizada"
        >
          <input
            id={inputId}
            type="color"
            value={value ?? "#ffffff"}
            onChange={(e) => {
              const hex = normalizeHex(e.target.value);
              if (hex) onChange(hex);
            }}
          />
        </label>
      </div>
    </div>
  );
}

interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  onChange(value: number): void;
}

export function Slider({ label, value, min, max, onChange }: SliderProps) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <label className="slider">
      <span className="slider-label">
        {label}
        <output className="tabular">{Math.round(value * 100)}%</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value}
        style={{ "--fill": `${percent}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
