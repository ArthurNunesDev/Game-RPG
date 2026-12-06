import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Focus,
  PersonStanding,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { useGo, useTransitionHold } from "../app/Transition";
import { AttributeBars } from "../components/AttributeBars";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useAuth } from "../contexts/AuthContext";
import {
  NEUTRAL_PROPORTIONS,
  clampProportion,
  normalizeAppearance,
  randomAppearance,
  type AppearanceParts,
  type CharacterAppearance,
} from "../game/character/appearance";
import {
  PALETTE_COLORS,
  PALETTE_LABELS,
  PREVIEW_CLIPS,
  PROPORTION_LIMITS,
  SLOT_LABELS,
  SWATCHES,
  TINT_LABELS,
  TINT_REGIONS,
  isTwoHanded,
  partOption,
  slotOptionIds,
  type PaletteColor,
  type ProportionKey,
  type SlotKey,
  type TintRegion,
} from "../game/character/catalog";
import {
  ATTRIBUTES,
  BONUS_POINTS,
  CLASSES,
  CLASS_GROUPS,
  CLASS_IDS,
  spentPoints,
  type Attribute,
  type Attributes,
  type ClassGroup,
  type ClassId,
} from "../game/character/classes";
import { CharacterViewer, type CameraFocus } from "../game/character/CharacterViewer";
import type { PreviewRequest } from "../game/character/ModularCharacter";
import { DISPOSITION_LABELS, NAME_MAX, NAME_MIN, createCharacter, getCharacter, normalizeName, updateCharacter, type CharacterKind } from "../lib/characters";
import type { NpcDisposition } from "../lib/database.types";
import { errorMessage } from "../lib/supabase";
import { ColorPicker, Section, Slider, SlotPicker } from "./creator/controls";
import { useHistory } from "./creator/useHistory";

type Step = "class" | "body" | "colors" | "proportions" | "equipment" | "attributes" | "identity";

const STEPS: ReadonlyArray<{ id: Step; label: string; focus: CameraFocus }> = [
  { id: "class", label: "Classe", focus: "body" },
  { id: "body", label: "Corpo", focus: "body" },
  { id: "colors", label: "Cores", focus: "face" },
  { id: "proportions", label: "Formas", focus: "body" },
  { id: "equipment", label: "Equipar", focus: "body" },
  { id: "attributes", label: "Atributos", focus: "body" },
  { id: "identity", label: "Nome", focus: "body" },
];

type BodyTab = "head" | "body" | "gear";

/** A etapa "Corpo" tem muitas peças: divididas em abas, cada uma com o enquadramento que ajuda a ver. */
const BODY_TABS: ReadonlyArray<{ id: BodyTab; label: string; focus: CameraFocus; slots: readonly SlotKey[] }> = [
  { id: "head", label: "Cabeça", focus: "face", slots: ["head", "beard", "face", "horns", "headwear"] },
  { id: "body", label: "Corpo", focus: "body", slots: ["body", "arms", "legs", "shoulders"] },
  { id: "gear", label: "Acessórios", focus: "body", slots: ["cape", "back", "waist"] },
];

const optionCount = (slots: readonly SlotKey[]) => slots.reduce((total, slot) => total + slotOptionIds(slot).filter((id) => id !== "none").length, 0);

/** Peças listadas no resumo da última etapa (as vazias ficam de fora). */
const SUMMARY_SLOTS: readonly SlotKey[] = ["head", "body", "headwear", "beard", "face", "horns", "shoulders", "back", "waist", "mainHand", "offHand"];

interface Draft {
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
}

const initialDraft = (classId: ClassId = "warrior"): Draft => ({
  classId,
  attributes: CLASSES[classId].base,
  appearance: CLASSES[classId].preset,
});

export default function CharacterCreatorPage({ kind = "hero" }: { kind?: CharacterKind }) {
  const { id } = useParams();
  const go = useGo();
  const { user } = useAuth();
  const isDemo = !user;
  const isEdit = Boolean(id);
  const isNpc = kind === "npc";
  const listPath = isNpc ? "/bestiary" : "/characters";
  const [disposition, setDisposition] = useState<NpcDisposition>("enemy");
  const [savedDisposition, setSavedDisposition] = useState<NpcDisposition>("enemy");

  const history = useHistory<Draft>(initialDraft());
  const { classId, attributes, appearance } = history.value;
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(initialDraft()));
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [step, setStep] = useState<Step>("class");
  // Filtro da grade de classes (são muitas): todas ou um grupo.
  const [classGroup, setClassGroup] = useState<ClassGroup | "all">("all");
  const [focus, setFocus] = useState<CameraFocus>("body");
  const [bodyTab, setBodyTab] = useState<BodyTab>("head");
  const [preview, setPreview] = useState<PreviewRequest | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const stepperRef = useRef<HTMLElement>(null);

  useTransitionHold(loading);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    getCharacter(id)
      .then((character) => {
        if (!active) return;
        const draft = { classId: character.classId, attributes: character.attributes, appearance: character.appearance };
        history.reset(draft);
        setSavedSnapshot(JSON.stringify(draft));
        setName(character.name);
        setSavedName(character.name);
        if (character.disposition) {
          setDisposition(character.disposition);
          setSavedDisposition(character.disposition);
        }
        setStep("body");
      })
      .catch((loadErr: unknown) => active && setLoadError(errorMessage(loadErr, "Personagem não encontrado.")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // history.reset é estável; recarregar só quando o id muda.
  }, [id]);

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const goToStep = (next: Step) => {
    setStep(next);
    const tabFocus = BODY_TABS.find((tab) => tab.id === bodyTab)?.focus;
    setFocus(next === "body" && tabFocus ? tabFocus : (STEPS.find((s) => s.id === next)?.focus ?? "body"));
  };
  const chooseBodyTab = (tab: BodyTab) => {
    setBodyTab(tab);
    setFocus(BODY_TABS.find((item) => item.id === tab)?.focus ?? "body");
  };

  // Se as etapas não couberem na largura do painel, a atual fica centralizada na faixa.
  useEffect(() => {
    const nav = stepperRef.current;
    const active = nav?.querySelector<HTMLElement>(".step.active");
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const left = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [step]);

  const dirty = JSON.stringify(history.value) !== savedSnapshot || normalizeName(name) !== savedName || (isNpc && disposition !== savedDisposition);
  const remaining = BONUS_POINTS - spentPoints(classId, attributes);
  const nameValid = normalizeName(name).length >= NAME_MIN && normalizeName(name).length <= NAME_MAX;

  // --- Mutadores ------------------------------------------------------------

  const updateAppearance = (recipe: (current: CharacterAppearance) => CharacterAppearance) =>
    history.set((draft) => ({ ...draft, appearance: normalizeAppearance(recipe(draft.appearance)) }));

  const setPart = (slot: SlotKey, value: string) =>
    updateAppearance((current) => ({ ...current, parts: { ...current.parts, [slot]: value } as AppearanceParts }));

  const setPaletteColor = (channel: PaletteColor, value: string | null) =>
    updateAppearance((current) => ({ ...current, colors: { ...current.colors, [channel]: value } }));

  const setTint = (region: TintRegion, value: string | null) =>
    updateAppearance((current) => ({ ...current, tints: { ...current.tints, [region]: value ?? "#ffffff" } }));

  const setProportion = (key: ProportionKey, value: number) =>
    updateAppearance((current) => ({ ...current, proportions: { ...current.proportions, [key]: clampProportion(key, value) } }));

  const chooseClass = (next: ClassId) =>
    history.set({ classId: next, attributes: CLASSES[next].base, appearance: CLASSES[next].preset });

  const changeAttribute = (attribute: Attribute, delta: 1 | -1) =>
    history.set((draft) => ({ ...draft, attributes: { ...draft.attributes, [attribute]: draft.attributes[attribute] + delta } }));

  const playPreview = (clip: string, repetitions: number) =>
    setPreview((current) => ({ clip, repetitions, nonce: (current?.nonce ?? 0) + 1 }));

  async function handleSave(event?: FormEvent) {
    event?.preventDefault();
    if (isDemo) return;
    if (!nameValid) {
      goToStep("identity");
      setError(`Dê um nome ao personagem (${NAME_MIN} a ${NAME_MAX} caracteres).`);
      window.setTimeout(() => nameRef.current?.focus(), 50);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const draft = { name, classId, attributes, appearance, kind, ...(isNpc ? { disposition } : {}) };
      if (id) await updateCharacter(id, draft);
      else await createCharacter(draft);
      setSavedSnapshot(JSON.stringify(history.value));
      setSavedName(normalizeName(name));
      go(listPath, { replace: true, label: isNpc ? "Registrando a criatura" : "Registrando seu herói" });
    } catch (saveError) {
      setError(errorMessage(saveError, "Não foi possível salvar."));
    } finally {
      setSaving(false);
    }
  }

  const leave = () => go(isDemo ? "/" : listPath, { label: isDemo ? "Voltando ao acampamento" : isNpc ? "Voltando ao bestiário" : "Reunindo seus heróis" });
  const requestLeave = () => (dirty ? setLeaveOpen(true) : leave());

  const summary = useMemo(
    () =>
      SUMMARY_SLOTS.map((slot) => ({ slot, id: appearance.parts[slot], label: partOption(slot, appearance.parts[slot]).label })).filter(
        (item) => item.id !== "none",
      ),
    [appearance.parts],
  );

  if (loadError) {
    return (
      <main className="center-screen">
        <div className="frame modal">
          <h2>Não foi possível abrir</h2>
          <p className="muted">{loadError}</p>
          <button type="button" className="btn btn-primary" onClick={leave}>Voltar</button>
        </div>
      </main>
    );
  }

  const twoHanded = isTwoHanded(appearance.parts.mainHand);
  const classDef = CLASSES[classId];

  return (
    <main className="creator">
      <section className="creator-stage">
        <CharacterViewer appearance={appearance} preview={preview} focus={focus} />

        <div className="stage-top">
          <button type="button" className="btn btn-ghost" onClick={requestLeave}>
            <ArrowLeft size={16} /> <span className="stage-back-label">{isDemo ? "Menu" : isNpc ? "Bestiário" : "Personagens"}</span>
          </button>
          <div className="toolbar">
            <button type="button" className="icon-btn" onClick={history.undo} disabled={!history.canUndo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer">
              <Undo2 size={17} />
            </button>
            <button type="button" className="icon-btn" onClick={history.redo} disabled={!history.canRedo} title="Refazer (Ctrl+Y)" aria-label="Refazer">
              <Redo2 size={17} />
            </button>
            <span className="toolbar-divider" />
            <button
              type="button"
              className={focus === "body" ? "icon-btn active" : "icon-btn"}
              onClick={() => setFocus("body")}
              title="Corpo inteiro"
              aria-label="Enquadrar corpo inteiro"
            >
              <PersonStanding size={17} />
            </button>
            <button
              type="button"
              className={focus === "face" ? "icon-btn active" : "icon-btn"}
              onClick={() => setFocus("face")}
              title="Rosto"
              aria-label="Enquadrar rosto"
            >
              <Focus size={17} />
            </button>
            <span className="toolbar-divider" />
            <button
              type="button"
              className="icon-btn"
              onClick={() => updateAppearance(() => randomAppearance())}
              title="Aparência aleatória"
              aria-label="Aparência aleatória"
            >
              <Dices size={17} />
            </button>
          </div>
        </div>

        <div className="stage-bottom">
          {PREVIEW_CLIPS.map((item) => (
            <button key={item.clip} type="button" className="chip" onClick={() => playPreview(item.clip, item.repetitions)}>
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <aside className="creator-panel">
        <header className="creator-header">
          <div>
            <p className="eyebrow">{isDemo ? "Modo demonstração" : isNpc ? (isEdit ? "Editar criatura" : "Nova criatura") : isEdit ? "Editar personagem" : "Novo personagem"}</p>
            <h1>{normalizeName(name) || classDef.name}</h1>
          </div>
          {!isDemo && (
            <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
              <Save size={15} /> {saving ? "Salvando..." : "Salvar"}
            </button>
          )}
        </header>

        <nav className="stepper" aria-label="Etapas" ref={stepperRef}>
          {STEPS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={item.id === step ? "step active" : index < stepIndex ? "step done" : "step"}
              aria-current={item.id === step ? "step" : undefined}
              // Em painéis estreitos só a etapa atual mostra o nome; as outras, o número.
              aria-label={`${index + 1}. ${item.label}`}
              title={item.label}
              onClick={() => goToStep(item.id)}
            >
              <span className="step-index">{index < stepIndex ? <Check size={11} /> : index + 1}</span>
              <span className="step-label">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="creator-body" key={step}>
          {step === "class" && (
            <Section title="Escolha sua classe" hint="Define atributos iniciais e um visual sugerido. Depois você pode trocar qualquer peça.">
              <div className="chip-toggles class-filters" role="group" aria-label="Filtrar classes por grupo">
                <button type="button" className={classGroup === "all" ? "chip active" : "chip"} aria-pressed={classGroup === "all"} onClick={() => setClassGroup("all")}>
                  Todas <small>{CLASS_IDS.length}</small>
                </button>
                {CLASS_GROUPS.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    className={classGroup === group.id ? "chip active" : "chip"}
                    aria-pressed={classGroup === group.id}
                    onClick={() => setClassGroup(group.id)}
                  >
                    {group.label} <small>{CLASS_IDS.filter((cid) => CLASSES[cid].group === group.id).length}</small>
                  </button>
                ))}
              </div>
              <div className="class-grid">
                {CLASS_IDS.filter((cid) => classGroup === "all" || CLASSES[cid].group === classGroup).map((cid) => {
                  const def = CLASSES[cid];
                  return (
                    <button
                      key={cid}
                      type="button"
                      className={cid === classId ? "class-card active" : "class-card"}
                      aria-pressed={cid === classId}
                      onClick={() => chooseClass(cid)}
                    >
                      <span className="class-role">{def.role}</span>
                      <span className="class-name">{def.name}</span>
                      <span className="class-desc">{def.description}</span>
                      <span className="class-stats">
                        {ATTRIBUTES.map((attr) => (
                          <span key={attr} className="class-stat" style={{ height: `${(def.base[attr] / 16) * 100}%` }} title={`${attr}: ${def.base[attr]}`} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Section>
          )}

          {step === "body" && (
            <>
              <div className="chip-toggles part-tabs" role="tablist" aria-label="Partes do personagem">
                {BODY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={bodyTab === tab.id}
                    className={bodyTab === tab.id ? "chip active" : "chip"}
                    onClick={() => chooseBodyTab(tab.id)}
                  >
                    {tab.label} <small>{optionCount(tab.slots)}</small>
                  </button>
                ))}
              </div>
              {(BODY_TABS.find((tab) => tab.id === bodyTab)?.slots ?? []).map((slot) => (
                <Section key={slot} title={SLOT_LABELS[slot]}>
                  <SlotPicker slot={slot} value={appearance.parts[slot]} onChange={(value) => setPart(slot, value)} />
                </Section>
              ))}
            </>
          )}

          {step === "colors" && (
            <>
              <Section title="Traços" hint="Pele, cabelo e olhos dos rostos humanos. Esqueletos usam a cor dos olhos no brilho.">
                {PALETTE_COLORS.map((channel) => (
                  <ColorPicker
                    key={channel}
                    label={PALETTE_LABELS[channel]}
                    value={appearance.colors[channel]}
                    swatches={SWATCHES[channel]}
                    allowOriginal
                    onChange={(value) => setPaletteColor(channel, value)}
                  />
                ))}
              </Section>
              <Section title="Roupas e armaduras" hint="Tinta aplicada sobre a textura. Branco mantém a cor original.">
                {TINT_REGIONS.map((region) => (
                  <ColorPicker
                    key={region}
                    label={TINT_LABELS[region]}
                    value={appearance.tints[region]}
                    swatches={SWATCHES.cloth}
                    neutral="#ffffff"
                    onChange={(value) => setTint(region, value)}
                  />
                ))}
              </Section>
            </>
          )}

          {step === "proportions" && (
            <Section
              title="Proporções"
              hint="Ajuste a silhueta do personagem."
              action={
                <button
                  type="button"
                  className="link-btn small"
                  onClick={() => updateAppearance((current) => ({ ...current, proportions: NEUTRAL_PROPORTIONS }))}
                >
                  <RotateCcw size={12} /> Resetar
                </button>
              }
            >
              {(Object.keys(PROPORTION_LIMITS) as ProportionKey[]).map((key) => (
                <Slider
                  key={key}
                  label={PROPORTION_LIMITS[key].label}
                  min={PROPORTION_LIMITS[key].min}
                  max={PROPORTION_LIMITS[key].max}
                  value={appearance.proportions[key]}
                  onChange={(value) => setProportion(key, value)}
                />
              ))}
            </Section>
          )}

          {step === "equipment" && (
            <>
              <Section title="Mão principal" hint="Armas de duas mãos ocupam também a mão secundária.">
                <SlotPicker slot="mainHand" value={appearance.parts.mainHand} onChange={(value) => setPart("mainHand", value)} />
              </Section>
              <Section title="Mão secundária" {...(twoHanded ? { hint: "Ocupada pela arma de duas mãos." } : {})}>
                <SlotPicker slot="offHand" value={appearance.parts.offHand} onChange={(value) => setPart("offHand", value)} disabled={twoHanded} />
              </Section>
            </>
          )}

          {step === "attributes" && (
            <Section
              title="Atributos"
              hint={`Base de ${classDef.name}. Distribua ${BONUS_POINTS} pontos extras.`}
              action={
                <span className={remaining > 0 ? "points-badge pending" : "points-badge"}>
                  {remaining} {remaining === 1 ? "ponto" : "pontos"}
                </span>
              }
            >
              <AttributeBars classId={classId} attributes={attributes} onChange={changeAttribute} remaining={remaining} />
              {remaining < BONUS_POINTS && (
                <button
                  type="button"
                  className="link-btn small align-start"
                  onClick={() => history.set((draft) => ({ ...draft, attributes: CLASSES[draft.classId].base }))}
                >
                  <RotateCcw size={12} /> Redistribuir pontos
                </button>
              )}
            </Section>
          )}

          {step === "identity" && (
            <form onSubmit={(e) => void handleSave(e)} className="identity">
              {isNpc && (
                <Section title="Disposição" hint="Como esta criatura age em relação ao grupo.">
                  <div className="option-grid">
                    {(["enemy", "ally", "neutral"] as const).map((value) => (
                      <button key={value} type="button" className={disposition === value ? "option active" : "option"} aria-pressed={disposition === value} onClick={() => setDisposition(value)}>
                        {DISPOSITION_LABELS[value]}
                      </button>
                    ))}
                  </div>
                </Section>
              )}
              <Section title={isNpc ? "Nome da criatura" : "Nome do personagem"}>
                <label className="field">
                  <span className="input-wrap">
                    <input
                      ref={nameRef}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={NAME_MAX}
                      placeholder={isNpc ? "Ex.: Lobo Sombrio" : "Ex.: Thorin Escudo-de-Carvalho"}
                      disabled={isDemo}
                      autoFocus={!isDemo}
                    />
                  </span>
                  <span className="field-hint tabular">{normalizeName(name).length}/{NAME_MAX}</span>
                </label>
              </Section>
              <Section title="Resumo">
                <dl className="summary">
                  <div><dt>Classe</dt><dd>{classDef.name}</dd></div>
                  {summary.map((item) => (
                    <div key={item.slot}><dt>{SLOT_LABELS[item.slot]}</dt><dd>{item.label}</dd></div>
                  ))}
                  <div><dt>Pontos livres</dt><dd>{remaining}</dd></div>
                </dl>
                {remaining > 0 && (
                  <p className="form-notice subtle">
                    Ainda há {remaining} {remaining === 1 ? "ponto" : "pontos"} de atributo sem uso.{" "}
                    <button type="button" className="link-btn" onClick={() => goToStep("attributes")}>Distribuir</button>
                  </p>
                )}
              </Section>
              {isDemo ? (
                <button type="button" className="btn btn-primary btn-block" onClick={() => go("/auth", { label: "Abrindo os portões" })}>
                  Entre para salvar seu personagem
                </button>
              ) : (
                <button className="btn btn-primary btn-block" type="submit" disabled={saving}>
                  <Save size={15} /> {saving ? "Salvando..." : isEdit ? "Salvar alterações" : isNpc ? "Criar criatura" : "Criar personagem"}
                </button>
              )}
            </form>
          )}
        </div>

        <footer className="creator-footer">
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="row spread">
            <button type="button" className="btn btn-ghost" disabled={stepIndex === 0} onClick={() => goToStep(STEPS[stepIndex - 1]?.id ?? "class")}>
              <ChevronLeft size={16} /> Anterior
            </button>
            <span className="muted small">{stepIndex + 1} de {STEPS.length}</span>
            <button
              type="button"
              className="btn"
              disabled={stepIndex === STEPS.length - 1}
              onClick={() => goToStep(STEPS[stepIndex + 1]?.id ?? "identity")}
            >
              Próximo <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      </aside>

      {leaveOpen && (
        <ConfirmDialog
          title="Descartar alterações?"
          message="Você tem mudanças que ainda não foram salvas."
          confirmLabel="Descartar"
          cancelLabel="Continuar editando"
          danger
          onConfirm={() => {
            setLeaveOpen(false);
            leave();
          }}
          onCancel={() => setLeaveOpen(false)}
        />
      )}
    </main>
  );
}
