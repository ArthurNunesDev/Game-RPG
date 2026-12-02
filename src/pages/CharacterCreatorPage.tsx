import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { LoadingScreen } from "../components/RouteGuards";
import { useAuth } from "../contexts/AuthContext";
import {
  DEFAULT_APPEARANCE,
  PRESETS,
  clampProportion,
  normalizeAppearance,
  normalizeHex,
  randomAppearance,
  type CharacterAppearance,
} from "../game/character/appearance";
import {
  BODY_SOURCES,
  CAPES,
  HEAD_SOURCES,
  HEADWEAR,
  MAIN_HAND,
  OFF_HAND,
  PREVIEW_CLIPS,
  PROPORTION_LIMITS,
  REGION_LABELS,
  SOURCE_LABELS,
  TINT_REGIONS,
  isTwoHanded,
  type ProportionKey,
  type TintRegion,
} from "../game/character/catalog";
import { CharacterViewer } from "../game/character/CharacterViewer";
import type { PreviewRequest } from "../game/character/ModularCharacter";
import { NAME_MAX, createCharacter, getCharacter, updateCharacter } from "../lib/characters";
import { errorMessage } from "../lib/supabase";

type Tab = "presets" | "body" | "equipment" | "colors" | "proportions";

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: "presets", label: "Classe" },
  { id: "body", label: "Corpo" },
  { id: "equipment", label: "Equipamento" },
  { id: "colors", label: "Cores" },
  { id: "proportions", label: "Proporções" },
];

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
}

function labeled<T extends string>(record: Record<T, { label: string }>): Option<T>[] {
  return (Object.keys(record) as T[]).map((value) => ({ value, label: record[value].label }));
}

const NONE = { value: "none", label: "Nenhum" } as const;
const HEAD_OPTIONS = HEAD_SOURCES.map((value) => ({ value, label: SOURCE_LABELS[value] }));
const BODY_OPTIONS = BODY_SOURCES.map((value) => ({ value, label: SOURCE_LABELS[value] }));
const HEADWEAR_OPTIONS = [NONE, ...labeled(HEADWEAR)];
const CAPE_OPTIONS = [NONE, ...labeled(CAPES)];
const MAIN_HAND_OPTIONS = [NONE, ...labeled(MAIN_HAND)];
const OFF_HAND_OPTIONS = [NONE, ...labeled(OFF_HAND)];

function OptionGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="option-group" disabled={disabled}>
      <legend>{label}</legend>
      <div className="chips">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={option.value === value ? "chip active" : "chip"}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Section({ children }: { children: ReactNode }) {
  return <div className="creator-section">{children}</div>;
}

export default function CharacterCreatorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isDemo = !user;
  const isEdit = Boolean(id);

  const [appearance, setAppearance] = useState<CharacterAppearance>(DEFAULT_APPEARANCE);
  const [name, setName] = useState("");
  const [tab, setTab] = useState<Tab>("presets");
  const [preview, setPreview] = useState<PreviewRequest | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    getCharacter(id)
      .then((character) => {
        if (!active) return;
        setAppearance(character.appearance);
        setName(character.name);
      })
      .catch((loadError: unknown) => active && setError(errorMessage(loadError, "Personagem não encontrado.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  const update = (recipe: (current: CharacterAppearance) => CharacterAppearance) =>
    setAppearance((current) => normalizeAppearance(recipe(current)));

  const setPart = <K extends keyof CharacterAppearance["parts"]>(key: K, value: CharacterAppearance["parts"][K]) =>
    update((current) => ({ ...current, parts: { ...current.parts, [key]: value } }));

  const setEquipment = <K extends keyof CharacterAppearance["equipment"]>(
    key: K,
    value: CharacterAppearance["equipment"][K],
  ) => update((current) => ({ ...current, equipment: { ...current.equipment, [key]: value } }));

  const setTint = (region: TintRegion, raw: string) => {
    const hex = normalizeHex(raw);
    if (hex) update((current) => ({ ...current, tints: { ...current.tints, [region]: hex } }));
  };

  const setProportion = (key: ProportionKey, value: number) =>
    update((current) => ({ ...current, proportions: { ...current.proportions, [key]: clampProportion(key, value) } }));

  const playPreview = (clip: string, repetitions: number) =>
    setPreview((current) => ({ clip, repetitions, nonce: (current?.nonce ?? 0) + 1 }));

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDemo) return;
    setSaving(true);
    setError("");
    try {
      if (id) await updateCharacter(id, name, appearance);
      else await createCharacter(name, appearance);
      navigate("/", { replace: true });
    } catch (saveError) {
      setError(errorMessage(saveError, "Não foi possível salvar."));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingScreen message="Carregando personagem..." />;

  const twoHanded = isTwoHanded(appearance.equipment.mainHand);

  return (
    <main className="creator">
      <section className="creator-stage">
        <CharacterViewer appearance={appearance} preview={preview} />
        <div className="stage-toolbar">
          {PREVIEW_CLIPS.map((item) => (
            <button key={item.clip} type="button" className="chip" onClick={() => playPreview(item.clip, item.repetitions)}>
              {item.label}
            </button>
          ))}
        </div>
        <Link className="button ghost stage-back" to={isDemo ? "/auth" : "/"}>← {isDemo ? "Entrar" : "Voltar"}</Link>
      </section>

      <aside className="creator-panel">
        <header className="creator-header">
          <p className="eyebrow">{isDemo ? "Modo demonstração" : isEdit ? "Editar personagem" : "Novo personagem"}</p>
          <h1>Criação de personagem</h1>
        </header>

        <nav className="tabs" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "tab active" : "tab"}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="creator-body">
          {tab === "presets" && (
            <Section>
              <p className="muted">Comece por uma classe e depois misture as peças como quiser.</p>
              <div className="preset-grid">
                {BODY_SOURCES.map((source) => (
                  <button key={source} type="button" className="preset" onClick={() => setAppearance(PRESETS[source])}>
                    {SOURCE_LABELS[source]}
                  </button>
                ))}
                <button type="button" className="preset accent" onClick={() => setAppearance(randomAppearance())}>
                  Aleatório
                </button>
              </div>
            </Section>
          )}

          {tab === "body" && (
            <Section>
              <OptionGroup label="Cabeça" options={HEAD_OPTIONS} value={appearance.parts.head} onChange={(v) => setPart("head", v)} />
              <OptionGroup label="Tronco" options={BODY_OPTIONS} value={appearance.parts.body} onChange={(v) => setPart("body", v)} />
              <OptionGroup label="Braços" options={BODY_OPTIONS} value={appearance.parts.arms} onChange={(v) => setPart("arms", v)} />
              <OptionGroup label="Pernas" options={BODY_OPTIONS} value={appearance.parts.legs} onChange={(v) => setPart("legs", v)} />
              <OptionGroup label="Chapéu / elmo" options={HEADWEAR_OPTIONS} value={appearance.parts.headwear} onChange={(v) => setPart("headwear", v)} />
              <OptionGroup label="Capa" options={CAPE_OPTIONS} value={appearance.parts.cape} onChange={(v) => setPart("cape", v)} />
            </Section>
          )}

          {tab === "equipment" && (
            <Section>
              <OptionGroup label="Mão principal" options={MAIN_HAND_OPTIONS} value={appearance.equipment.mainHand} onChange={(v) => setEquipment("mainHand", v)} />
              <OptionGroup
                label={twoHanded ? "Mão secundária (ocupada pela arma de duas mãos)" : "Mão secundária"}
                options={OFF_HAND_OPTIONS}
                value={appearance.equipment.offHand}
                onChange={(v) => setEquipment("offHand", v)}
                disabled={twoHanded}
              />
            </Section>
          )}

          {tab === "colors" && (
            <Section>
              <p className="muted">A cor é multiplicada sobre a textura. Branco mantém o original.</p>
              <div className="color-list">
                {TINT_REGIONS.map((region) => (
                  <label key={region} className="color-row">
                    <span>{REGION_LABELS[region]}</span>
                    <input type="color" value={appearance.tints[region]} onChange={(e) => setTint(region, e.target.value)} />
                    <button type="button" className="link-button" onClick={() => setTint(region, "#ffffff")}>Resetar</button>
                  </label>
                ))}
              </div>
            </Section>
          )}

          {tab === "proportions" && (
            <Section>
              {(Object.keys(PROPORTION_LIMITS) as ProportionKey[]).map((key) => {
                const { min, max, label } = PROPORTION_LIMITS[key];
                const value = appearance.proportions[key];
                return (
                  <label key={key} className="slider">
                    <span>
                      {label} <output>{Math.round(value * 100)}%</output>
                    </span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={0.01}
                      value={value}
                      onChange={(e) => setProportion(key, Number(e.target.value))}
                    />
                  </label>
                );
              })}
            </Section>
          )}
        </div>

        <form className="creator-footer" onSubmit={handleSave}>
          <label className="field">
            <span>Nome</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} minLength={2} required disabled={isDemo} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {isDemo ? (
            <Link className="button primary" to="/auth">Entre para salvar</Link>
          ) : (
            <button className="button primary" type="submit" disabled={saving}>
              {saving ? "Salvando..." : isEdit ? "Salvar alterações" : "Criar personagem"}
            </button>
          )}
        </form>
      </aside>
    </main>
  );
}
