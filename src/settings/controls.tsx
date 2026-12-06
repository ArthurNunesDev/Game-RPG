// Peças da tela de configurações: linha com rótulo, escolha em segmentos, chave, régua e cor.

import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { normalizeColor } from "./color";

interface FieldProps {
  readonly label: string;
  readonly hint?: ReactNode;
  /** Só vale neste aparelho (não vai para a conta). */
  readonly device?: boolean;
  /** Controle ocupa a linha inteira embaixo do texto. */
  readonly stacked?: boolean;
  readonly labelFor?: string;
  readonly children: ReactNode;
}

export function Field({ label, hint, device = false, stacked = false, labelFor, children }: FieldProps) {
  const labelText = (
    <>
      {label}
      {device && <small className="settings-device">neste aparelho</small>}
    </>
  );
  return (
    <div className={stacked ? "settings-field stacked" : "settings-field"}>
      <div className="settings-field-text">
        {labelFor ? (
          <label className="settings-label" htmlFor={labelFor}>
            {labelText}
          </label>
        ) : (
          <span className="settings-label">{labelText}</span>
        )}
        {hint && <p className="settings-hint">{hint}</p>}
      </div>
      <div className="settings-control">{children}</div>
    </div>
  );
}

export interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly ChoiceOption<T>[]; onChange(value: T): void }) {
  return (
    <div className="segmented settings-choice" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={option.value === value ? "active" : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={checked ? "settings-switch on" : "settings-switch"} onClick={() => onChange(!checked)}>
      <span className="settings-switch-knob" aria-hidden="true" />
    </button>
  );
}

interface RangeProps {
  readonly id: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly format: (value: number) => string;
  onChange(value: number): void;
}

/** Régua com o valor ao lado; vale na hora. */
export function Range({ id, value, min, max, step, format, onChange }: RangeProps) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <div className="settings-range">
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--fill": `${percent}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id} className="tabular">
        {format(value)}
      </output>
    </div>
  );
}

/** Cor com seletor do sistema e campo de texto (#rrggbb). */
export function ColorField({ label, value, adjusted, onChange }: { label: string; value: string; adjusted: boolean; onChange(value: string): void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const commit = (text: string) => {
    const hex = normalizeColor(text.startsWith("#") ? text : `#${text}`);
    if (hex) onChange(hex);
    setDraft(null);
  };
  return (
    <div className="settings-color">
      <label className="settings-color-swatch" style={{ backgroundColor: value }} title={`${label}: escolher cor`}>
        <input type="color" value={value} aria-label={`${label}: escolher cor`} onChange={(event) => onChange(event.target.value.toLowerCase())} />
      </label>
      <div className="settings-color-text">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          value={shown}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={draft !== null && !normalizeColor(draft.startsWith("#") ? draft : `#${draft}`)}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => draft !== null && commit(draft)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && draft !== null) commit(draft);
          }}
        />
        {adjusted && <small className="settings-adjusted">ajustada para leitura</small>}
      </div>
    </div>
  );
}
