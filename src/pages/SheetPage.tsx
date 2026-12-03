import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Dices,
  Minus,
  Paintbrush,
  Plus,
  Save,
  Shield,
  Sparkles,
  Swords,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { useGo, useTransitionHold } from "../app/Transition";
import { InlineLoader } from "../app/LoadingScreen";
import { AttributeBars } from "../components/AttributeBars";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useAuth } from "../contexts/AuthContext";
import { CLASSES } from "../game/character/classes";
import { CharacterViewer } from "../game/character/CharacterViewer";
import { isValidFormula, rollFormula, type DiceRoll } from "../game/dice";
import {
  ABILITY_EFFECTS,
  ABILITY_KINDS,
  ACTION_COSTS,
  AFFINITIES,
  BONUS_FIELDS,
  DAMAGE_LABEL,
  DAMAGE_TYPES,
  EQUIP_SLOTS,
  LIMITS,
  RESOURCES,
  ITEM_EFFECTS,
  ITEM_KINDS,
  STARTER_ABILITIES,
  TARGETS,
  abilityStatusLabel,
  affinityFor,
  blankAbility,
  blankItem,
  bonusSummary,
  dealsDamage,
  effectiveStats,
  newId,
  normalizeEquipment,
  starterItems,
  toggleEquipped,
  type Affinity,
  type DamageType,
  type InventoryItem,
  type Ability,
  type AbilityKind,
  type CharacterSheet,
  type Resource,
} from "../game/sheet";
import { DISPOSITION_LABELS, SheetConflictError, getCharacter, updateSheet, type Character } from "../lib/characters";
import { STATUSES, STATUS_IDS, STATUS_OPTIONS, type StatusId } from "../game/status";
import { errorMessage } from "../lib/supabase";

type Tab = "abilities" | "combat" | "identity" | "inventory" | "notes";

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: "abilities", label: "Habilidades" },
  { id: "combat", label: "Combate" },
  { id: "identity", label: "Identidade" },
  { id: "inventory", label: "Inventário" },
  { id: "notes", label: "Anotações" },
];

const KIND_LABEL = Object.fromEntries(ABILITY_KINDS.map((k) => [k.id, k.label])) as Record<AbilityKind, string>;
const RESOURCE_LABEL = Object.fromEntries(RESOURCES.map((r) => [r.id, r.label]));
const AFFINITY_LABEL = Object.fromEntries(AFFINITIES.map((a) => [a.id, a.label])) as Record<Affinity, string>;
const RESISTANCE_OPTIONS: ReadonlyArray<{ id: DamageType | "none"; label: string }> = [{ id: "none", label: "Nenhuma" }, ...DAMAGE_TYPES];

interface RollLogEntry {
  readonly id: string;
  readonly title: string;
  readonly test: DiceRoll | null;
  readonly power: DiceRoll | null;
  readonly critical: DiceRoll | null;
  readonly effectLabel: string;
}

// --- Campos genéricos -------------------------------------------------------------

function TextInput({ label, value, onChange, placeholder, max = LIMITS.shortText, invalid }: {
  label: string; value: string; onChange(v: string): void; placeholder?: string; max?: number; invalid?: string | false;
}) {
  return (
    <label className={invalid ? "sheet-field invalid" : "sheet-field"}>
      <span>{label}</span>
      <input value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {invalid && <small className="field-error">{invalid}</small>}
    </label>
  );
}

function NumberInput({ label, value, onChange, min = 0, max = 9999 }: { label: string; value: number; onChange(v: number): void; min?: number; max?: number }) {
  return (
    <label className="sheet-field">
      <span>{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value));
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
      />
    </label>
  );
}

function SelectInput<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: ReadonlyArray<{ id: T; label: string }>; onChange(v: T): void;
}) {
  return (
    <label className="sheet-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
  );
}

function TextArea({ label, value, onChange, rows = 4, max = LIMITS.text }: { label: string; value: string; onChange(v: string): void; rows?: number; max?: number }) {
  return (
    <label className="sheet-field wide">
      <span>{label}</span>
      <textarea rows={rows} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const formulaError = (formula: string) => (isValidFormula(formula) ? false : "Fórmula inválida");

// --- Recursos -------------------------------------------------------------------

function ResourceBar({ label, tone, resource, onChange, readOnly }: { label: string; tone: string; resource: Resource; onChange(r: Resource): void; readOnly: boolean }) {
  const percent = resource.max > 0 ? (resource.current / resource.max) * 100 : 0;
  const set = (current: number) => onChange({ ...resource, current: Math.min(resource.max, Math.max(0, current)) });
  return (
    <div className={`resource resource-${tone}`}>
      <div className="resource-head">
        <span>{label}</span>
        <span className="tabular">{resource.current}/{resource.max}</span>
      </div>
      <div className="resource-row">
        {!readOnly && <button type="button" className="icon-btn" aria-label={`Diminuir ${label}`} onClick={() => set(resource.current - 1)}><Minus size={13} /></button>}
        <div className="resource-track"><div className="resource-fill" style={{ width: `${percent}%` }} /></div>
        {!readOnly && <button type="button" className="icon-btn" aria-label={`Aumentar ${label}`} onClick={() => set(resource.current + 1)}><Plus size={13} /></button>}
      </div>
    </div>
  );
}

// --- Habilidade -------------------------------------------------------------------

function AbilityCard({ ability, expanded, onToggle, onChange, onRemove, onDuplicate, onRoll, readOnly }: {
  ability: Ability; expanded: boolean; onToggle(): void; onChange(a: Ability): void; onRemove(): void; onDuplicate(): void; onRoll(): void; readOnly: boolean;
}) {
  const set = <K extends keyof Ability>(key: K, value: Ability[K]) => onChange({ ...ability, [key]: value });
  const isPassive = ability.kind === "passive";
  const showPower = ability.effect === "damage" || ability.effect === "healing";
  const showDamageType = dealsDamage(ability);
  const showCondition = ability.effect !== "cleanse" && ability.effect !== "utility" || ability.statusId !== "none" || Boolean(ability.condition);
  const statusLabel = abilityStatusLabel(ability);
  const summary = [
    ability.testFormula && `Teste ${ability.testFormula}`,
    showPower && ability.powerFormula && `${ability.effect === "healing" ? "Cura" : "Dano"} ${ability.powerFormula}${showDamageType ? ` (${DAMAGE_LABEL[ability.damageType]})` : ""}`,
    statusLabel && `${statusLabel}${ability.statusPotency ? ` ${ability.statusPotency}` : ""}${ability.conditionTurns ? ` (${ability.conditionTurns}t)` : ""}`,
    ability.effect === "cleanse" && "Purifica",
    ability.resource !== "none" && ability.cost > 0 && `${ability.cost} ${RESOURCE_LABEL[ability.resource]}`,
    !isPassive && ability.actionCost,
    ability.range,
  ].filter(Boolean);

  return (
    <article className={`ability ability-${ability.kind} ${expanded ? "expanded" : ""}`}>
      <header className="ability-head">
        <button type="button" className="ability-toggle" onClick={onToggle} aria-expanded={expanded}>
          <span className={`ability-kind kind-${ability.kind}`}>{KIND_LABEL[ability.kind]}</span>
          <span className="ability-name">{ability.name || "Sem nome"}</span>
          <ChevronDown size={16} className="chevron" />
        </button>
        {!isPassive && (
          <button type="button" className="btn btn-small" onClick={onRoll} disabled={!ability.testFormula && !ability.powerFormula}>
            <Dices size={14} /> Rolar
          </button>
        )}
      </header>
      {!expanded && summary.length > 0 && <p className="ability-summary">{summary.join(" · ")}</p>}

      {expanded && (
        <div className="ability-body">
          <fieldset className="sheet-grid" disabled={readOnly}>
            <TextInput label="Nome" value={ability.name} max={60} onChange={(v) => set("name", v)} />
            <SelectInput label="Tipo" value={ability.kind} options={ABILITY_KINDS} onChange={(v) => set("kind", v)} />
            <SelectInput label="Efeito" value={ability.effect} options={ABILITY_EFFECTS} onChange={(v) => set("effect", v)} />
            {!isPassive && <SelectInput label="Ação" value={ability.actionCost} options={ACTION_COSTS.map((c) => ({ id: c, label: c }))} onChange={(v) => set("actionCost", v)} />}
            {!isPassive && <TextInput label="Teste / acerto" value={ability.testFormula} placeholder="1d20+FOR" max={40} invalid={formulaError(ability.testFormula)} onChange={(v) => set("testFormula", v)} />}
            {showPower && <TextInput label={ability.effect === "healing" ? "Cura" : "Dano"} value={ability.powerFormula} placeholder="2d6+INT" max={40} invalid={formulaError(ability.powerFormula)} onChange={(v) => set("powerFormula", v)} />}
            {ability.effect === "damage" && <TextInput label="Extra no crítico" value={ability.criticalFormula} placeholder="1d8" max={40} invalid={formulaError(ability.criticalFormula)} onChange={(v) => set("criticalFormula", v)} />}
            {showDamageType && <SelectInput label="Tipo de dano" value={ability.damageType} options={DAMAGE_TYPES} onChange={(v) => set("damageType", v)} />}
            {showCondition && <SelectInput label="Condição aplicada" value={ability.statusId} options={STATUS_OPTIONS} onChange={(v) => set("statusId", v)} />}
            {ability.statusId !== "none" && (
              <TextInput
                label={`Potência (${STATUSES[ability.statusId].mechanic === "damageOverTime" || STATUSES[ability.statusId].mechanic === "healOverTime" ? "por turno" : "valor"})`}
                value={ability.statusPotency}
                placeholder={STATUSES[ability.statusId].defaultPotency}
                max={40}
                invalid={formulaError(ability.statusPotency)}
                onChange={(v) => set("statusPotency", v)}
              />
            )}
            {(ability.statusId !== "none" || ability.condition) && <NumberInput label="Duração (turnos)" value={ability.conditionTurns} max={20} onChange={(v) => set("conditionTurns", v)} />}
            {showCondition && <TextInput label="Condição extra (texto livre)" value={ability.condition} placeholder="Narrativa, ex.: Marcado" max={60} onChange={(v) => set("condition", v)} />}
            {!isPassive && <SelectInput label="Recurso gasto" value={ability.resource} options={RESOURCES} onChange={(v) => set("resource", v)} />}
            {!isPassive && ability.resource !== "none" && <NumberInput label="Custo" value={ability.cost} max={999} onChange={(v) => set("cost", v)} />}
            {!isPassive && <TextInput label="Alcance" value={ability.range} placeholder="Corpo a corpo, curto, longo" max={40} onChange={(v) => set("range", v)} />}
            {!isPassive && <SelectInput label="Alvo" value={ability.target} options={TARGETS} onChange={(v) => set("target", v)} />}
            {!isPassive && <NumberInput label="Recarga (turnos)" value={ability.cooldown} max={20} onChange={(v) => set("cooldown", v)} />}
            <TextArea label={isPassive ? "Descrição e quando ativa" : "Descrição e efeitos"} value={ability.description} rows={2} max={600} onChange={(v) => set("description", v)} />
          </fieldset>
          {!readOnly && (
            <div className="ability-actions">
              <button type="button" className="link-btn small" onClick={onDuplicate}><Copy size={12} /> Duplicar</button>
              <button type="button" className="link-btn small danger" onClick={onRemove}><Trash2 size={12} /> Remover</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function ItemRow({ item, readOnly, onChange, onRemove, onUse, onToggleEquip }: {
  item: InventoryItem; readOnly: boolean; onChange(i: InventoryItem): void; onRemove(): void; onUse(): void; onToggleEquip(): void;
}) {
  const set = <K extends keyof InventoryItem>(key: K, value: InventoryItem[K]) => onChange({ ...item, [key]: value });
  const usable = item.kind === "consumable" && item.effect !== "none";
  const isEquipment = item.kind === "equipment";
  const needsFormula = ["heal", "mana", "stamina", "damage"].includes(item.effect);
  const needsStatus = ["cure", "buff", "damage"].includes(item.effect);
  return (
    <li className="item-card">
      <fieldset disabled={readOnly} className="item-grid">
        <TextInput label="Item" value={item.name} max={60} placeholder="Poção de cura" onChange={(v) => set("name", v)} />
        <NumberInput label="Qtd." value={item.quantity} max={9999} onChange={(v) => set("quantity", v)} />
        <SelectInput label="Tipo" value={item.kind} options={ITEM_KINDS} onChange={(v) => set("kind", v)} />
        {item.kind === "consumable" && <SelectInput label="Efeito" value={item.effect} options={ITEM_EFFECTS} onChange={(v) => set("effect", v)} />}
        {item.kind === "consumable" && needsFormula && <TextInput label="Quantidade / dano" value={item.formula} max={40} placeholder="2d4+2" invalid={formulaError(item.formula)} onChange={(v) => set("formula", v)} />}
        {item.kind === "consumable" && needsStatus && (
          <SelectInput
            label={item.effect === "cure" ? "Cura qual condição" : "Condição aplicada"}
            value={item.statusId}
            options={item.effect === "cure" ? [{ id: "none" as StatusId | "none", label: "Todas as negativas" }, ...STATUS_OPTIONS.slice(1)] : STATUS_OPTIONS}
            onChange={(v) => set("statusId", v)}
          />
        )}
        {item.kind === "consumable" && (item.effect === "buff" || item.effect === "damage") && item.statusId !== "none" && (
          <NumberInput label="Turnos" value={item.statusTurns} max={20} onChange={(v) => set("statusTurns", v)} />
        )}
        {item.kind === "consumable" && item.effect === "damage" && <SelectInput label="Tipo de dano" value={item.damageType} options={DAMAGE_TYPES} onChange={(v) => set("damageType", v)} />}
        {isEquipment && (
          // Trocar de espaço guarda o item: evita passar do limite do novo espaço sem aviso.
          <SelectInput label="Espaço" value={item.slot} options={EQUIP_SLOTS} onChange={(v) => onChange({ ...item, slot: v, equipped: false })} />
        )}
        {isEquipment && BONUS_FIELDS.map((field) => (
          <NumberInput
            key={field.id}
            label={field.label}
            value={item.bonuses[field.id]}
            min={field.min}
            max={field.max}
            onChange={(v) => set("bonuses", { ...item.bonuses, [field.id]: v })}
          />
        ))}
        {isEquipment && <SelectInput label="Concede resistência" value={item.resistance} options={RESISTANCE_OPTIONS} onChange={(v) => set("resistance", v)} />}
        <TextInput label="Notas" value={item.notes} max={200} onChange={(v) => set("notes", v)} />
      </fieldset>
      <div className="item-actions">
        {isEquipment && (
          <button
            type="button"
            className={item.equipped ? "btn btn-small equip-toggle active" : "btn btn-small equip-toggle"}
            disabled={readOnly || item.quantity <= 0}
            aria-pressed={item.equipped}
            title={bonusSummary(item) || "Sem bônus"}
            onClick={onToggleEquip}
          >
            <Shield size={13} /> {item.equipped ? "Equipado" : "Equipar"}
          </button>
        )}
        {usable && !readOnly && (
          <button type="button" className="btn btn-small" disabled={item.quantity <= 0} onClick={onUse}>Usar</button>
        )}
        {!readOnly && <button type="button" className="icon-btn" aria-label="Remover item" onClick={onRemove}><Trash2 size={14} /></button>}
      </div>
    </li>
  );
}

function RollLog({ entries, onClear }: { entries: readonly RollLogEntry[]; onClear(): void }) {
  if (entries.length === 0) return null;
  const describe = (roll: DiceRoll) => `${roll.rolls.map((r) => r.value).join(" + ") || "0"}${roll.modifier ? ` ${roll.modifier > 0 ? "+" : "−"} ${Math.abs(roll.modifier)}` : ""}`;
  return (
    <aside className="roll-log frame" aria-live="polite">
      <header>
        <span className="eyebrow">Rolagens</span>
        <button type="button" className="link-btn small" onClick={onClear}>Limpar</button>
      </header>
      <ul>
        {entries.map((entry) => (
          <li key={entry.id}>
            <strong>{entry.title}</strong>
            {entry.test && (
              <p className={entry.test.critical ? "roll crit" : entry.test.fumble ? "roll fumble" : "roll"}>
                Teste <b className="tabular">{entry.test.total}</b> <small>({describe(entry.test)})</small>
                {entry.test.critical && <em>Crítico!</em>}
                {entry.test.fumble && <em>Falha crítica</em>}
              </p>
            )}
            {entry.power && (
              <p className="roll">
                {entry.effectLabel} <b className="tabular">{entry.power.total + (entry.critical?.total ?? 0)}</b>{" "}
                <small>({describe(entry.power)}{entry.critical ? ` + crítico ${entry.critical.total}` : ""})</small>
              </p>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="sheet-section">
      <header className="section-header"><h3>{title}</h3>{action}</header>
      {children}
    </section>
  );
}

// --- Página -----------------------------------------------------------------------

export default function SheetPage({ kind }: { kind: "hero" | "npc" }) {
  const { id } = useParams();
  const go = useGo();
  const { user } = useAuth();
  const base = kind === "npc" ? "/bestiary" : "/characters";

  const [character, setCharacter] = useState<Character | null>(null);
  const [sheet, setSheet] = useState<CharacterSheet | null>(null);
  const [savedJson, setSavedJson] = useState("");
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("abilities");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [rolls, setRolls] = useState<RollLogEntry[]>([]);
  const [leaveOpen, setLeaveOpen] = useState(false);
  // A ficha mudou em outro lugar (ex.: item gasto na sessão) depois que esta página carregou.
  const [conflict, setConflict] = useState(false);

  useTransitionHold(!character && !loadError);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    getCharacter(id)
      .then((loaded) => {
        if (!active) return;
        setCharacter(loaded);
        setSheet(loaded.sheet);
        setSavedJson(JSON.stringify(loaded.sheet));
      })
      .catch((error: unknown) => active && setLoadError(errorMessage(error, "Ficha não encontrada.")));
    return () => {
      active = false;
    };
  }, [id]);

  if (loadError) return <p className="alert" role="alert">{loadError}</p>;
  if (!character || !sheet) return <InlineLoader label="Abrindo a ficha..." />;

  const readOnly = character.ownerId !== user?.id;
  const dirty = JSON.stringify(sheet) !== savedJson;
  const classDef = CLASSES[character.classId];
  // Valores em jogo: ficha + equipamento equipado.
  const stats = effectiveStats(sheet);
  const equipBonus = { defense: stats.defense - sheet.combat.defense, armor: stats.armor - sheet.combat.armor };

  const patch = (recipe: (current: CharacterSheet) => CharacterSheet) => {
    setSaveMessage("");
    setSheet((current) => (current ? recipe(current) : current));
  };
  const setAbilities = (recipe: (list: readonly Ability[]) => Ability[]) => patch((s) => ({ ...s, abilities: recipe(s.abilities) }));
  const setIdentity = (key: keyof CharacterSheet["identity"], value: string) => patch((s) => ({ ...s, identity: { ...s.identity, [key]: value } }));
  const setCombat = <K extends keyof CharacterSheet["combat"]>(key: K, value: CharacterSheet["combat"][K]) => patch((s) => ({ ...s, combat: { ...s.combat, [key]: value } }));
  const setResource = (key: keyof CharacterSheet["resources"], value: Resource) => patch((s) => ({ ...s, resources: { ...s.resources, [key]: value } }));
  const setInventory = (recipe: (list: readonly InventoryItem[]) => InventoryItem[]) => patch((s) => ({ ...s, inventory: normalizeEquipment(recipe(s.inventory)) }));
  const setAffinity = (type: DamageType, value: Affinity) => patch((s) => {
    const next = { ...s.combat.affinities };
    if (value === "normal") delete next[type];
    else next[type] = value;
    return { ...s, combat: { ...s.combat, affinities: next } };
  });

  const invalidFormulas =
    sheet.abilities.some((a) => !isValidFormula(a.testFormula) || !isValidFormula(a.powerFormula) || !isValidFormula(a.criticalFormula) || !isValidFormula(a.statusPotency)) ||
    sheet.inventory.some((i) => !isValidFormula(i.formula)) ||
    !isValidFormula(sheet.combat.initiative);

  async function save() {
    if (!character || !sheet || invalidFormulas) return;
    setSaving(true);
    setSaveMessage("");
    try {
      const updated = await updateSheet(character.id, sheet, character.updatedAt);
      setCharacter(updated);
      setSheet(updated.sheet);
      setSavedJson(JSON.stringify(updated.sheet));
      setConflict(false);
      setSaveMessage("Ficha salva.");
    } catch (error) {
      if (error instanceof SheetConflictError) setConflict(true);
      setSaveMessage(errorMessage(error, "Não foi possível salvar."));
    } finally {
      setSaving(false);
    }
  }

  /** Descarta as edições locais e carrega a ficha como está no banco. */
  async function reload() {
    if (!character) return;
    setSaving(true);
    try {
      const loaded = await getCharacter(character.id);
      setCharacter(loaded);
      setSheet(loaded.sheet);
      setSavedJson(JSON.stringify(loaded.sheet));
      setConflict(false);
      setSaveMessage("Ficha recarregada.");
    } catch (error) {
      setSaveMessage(errorMessage(error, "Não foi possível recarregar."));
    } finally {
      setSaving(false);
    }
  }

  function roll(ability: Ability) {
    if (!character) return;
    try {
      const test = ability.testFormula ? rollFormula(ability.testFormula, character.attributes) : null;
      const power = ability.powerFormula && (ability.effect === "damage" || ability.effect === "healing") ? rollFormula(ability.powerFormula, character.attributes) : null;
      const critical = test?.critical && ability.criticalFormula ? rollFormula(ability.criticalFormula, character.attributes) : null;
      const entry: RollLogEntry = {
        id: newId("roll"),
        title: ability.name || "Habilidade",
        test,
        power,
        critical,
        effectLabel: ability.effect === "healing" ? "Cura" : "Dano",
      };
      setRolls((current) => [entry, ...current].slice(0, 8));
    } catch (error) {
      setSaveMessage(errorMessage(error, "Fórmula inválida."));
    }
  }

  function rollInitiative() {
    if (!character || !sheet) return;
    const result = rollFormula(sheet.combat.initiative, character.attributes);
    setRolls((current) => [{ id: newId("roll"), title: "Iniciativa", test: result, power: null, critical: null, effectLabel: "" }, ...current].slice(0, 8));
  }

  /** Usa um consumível fora de combate: aplica o efeito nos recursos e gasta uma unidade. */
  const useItemOnSheet = (index: number) => {
    const entry = sheet.inventory[index];
    if (!entry || entry.quantity <= 0 || !character) return;
    const amount = entry.formula && isValidFormula(entry.formula) ? Math.max(0, rollFormula(entry.formula, character.attributes).total) : 0;
    const key = entry.effect === "heal" ? "health" : entry.effect === "mana" ? "mana" : entry.effect === "stamina" ? "stamina" : null;
    patch((s) => ({
      ...s,
      resources: key ? { ...s.resources, [key]: { ...s.resources[key], current: Math.min(s.resources[key].max, s.resources[key].current + amount) } } : s.resources,
      inventory: s.inventory.map((it, i) => (i === index ? { ...it, quantity: it.quantity - 1 } : it)),
    }));
    setRolls((current) => [{ id: newId("roll"), title: `${entry.name || "Item"} usado`, test: null, power: key ? { formula: entry.formula, total: amount, rolls: [], modifier: 0, critical: false, fumble: false } : null, critical: null, effectLabel: key === "health" ? "Vida" : key === "mana" ? "Mana" : "Vigor" }, ...current].slice(0, 8));
  };

  const addStarterAbilities = () => {
    const existing = new Set(sheet.abilities.map((a) => a.name));
    setAbilities((list) => [...list, ...STARTER_ABILITIES[character.classId]().filter((a) => !existing.has(a.name))].slice(0, LIMITS.abilities));
  };

  const addAbility = (abilityKind: AbilityKind) => {
    const ability = blankAbility(abilityKind);
    setAbilities((list) => [...list, ability].slice(0, LIMITS.abilities));
    setExpanded(ability.id);
  };

  const leave = () => go(base, { label: kind === "npc" ? "Voltando ao bestiário" : "Reunindo seus heróis" });

  return (
    <div className="sheet-page">
      <header className="sheet-header">
        <button type="button" className="btn btn-ghost" onClick={() => (dirty ? setLeaveOpen(true) : leave())}>
          <ArrowLeft size={15} /> Voltar
        </button>
        <div className="sheet-title">
          <p className="eyebrow">
            {kind === "npc" && character.disposition ? `${DISPOSITION_LABELS[character.disposition]} · ` : ""}
            {classDef.name}
          </p>
          <h2>{character.name}</h2>
        </div>
        <div className="sheet-header-actions">
          {saveMessage && <span className={saveMessage === "Ficha salva." || saveMessage === "Ficha recarregada." ? "form-notice" : "form-error"}>{saveMessage}</span>}
          {conflict && (
            <button type="button" className="btn btn-small" disabled={saving} onClick={() => void reload()} title="Descarta as alterações desta página">
              Recarregar ficha
            </button>
          )}
          {kind === "hero" && (
            <button type="button" className="btn" disabled={dirty} title={dirty ? "Salve a ficha antes de testar" : undefined} onClick={() => go(`/arena?character=${character.id}`, { label: "Gerando o campo de treino" })}>
              <Swords size={15} /> Testar
            </button>
          )}
          {!readOnly && (
            <>
              <button type="button" className="btn" onClick={() => go(`${base}/${character.id}`, { label: "Abrindo o criador" })}>
                <Paintbrush size={15} /> Aparência
              </button>
              <button type="button" className="btn btn-primary" disabled={!dirty || saving || invalidFormulas} onClick={() => void save()} title={invalidFormulas ? "Corrija as fórmulas inválidas" : undefined}>
                <Save size={15} /> {saving ? "Salvando..." : dirty ? "Salvar ficha" : "Salvo"}
              </button>
            </>
          )}
        </div>
      </header>

      <div className="sheet-layout">
        <aside className="sheet-side">
          <div className="sheet-portrait frame">
            <CharacterViewer appearance={character.appearance} interactive={false} autoRotate />
            <div className="level-badge">
              <span>Nível</span>
              <strong>{sheet.progression.level}</strong>
            </div>
          </div>
          <div className="frame sheet-card">
            <ResourceBar label="Vida" tone="health" resource={sheet.resources.health} readOnly={readOnly} onChange={(r) => setResource("health", r)} />
            <ResourceBar label="Mana" tone="mana" resource={sheet.resources.mana} readOnly={readOnly} onChange={(r) => setResource("mana", r)} />
            <ResourceBar label="Vigor" tone="stamina" resource={sheet.resources.stamina} readOnly={readOnly} onChange={(r) => setResource("stamina", r)} />
            <dl className="quick-stats">
              <div title={equipBonus.defense ? `Ficha ${sheet.combat.defense} ${equipBonus.defense > 0 ? "+" : "−"} ${Math.abs(equipBonus.defense)} do equipamento` : undefined}>
                <dt>Defesa</dt><dd>{stats.defense}{equipBonus.defense !== 0 && <small className="equip-delta">{equipBonus.defense > 0 ? `+${equipBonus.defense}` : equipBonus.defense}</small>}</dd>
              </div>
              <div title={equipBonus.armor ? `Ficha ${sheet.combat.armor} ${equipBonus.armor > 0 ? "+" : "−"} ${Math.abs(equipBonus.armor)} do equipamento` : undefined}>
                <dt>Armadura</dt><dd>{stats.armor}{equipBonus.armor !== 0 && <small className="equip-delta">{equipBonus.armor > 0 ? `+${equipBonus.armor}` : equipBonus.armor}</small>}</dd>
              </div>
              <div><dt>Desloc.</dt><dd>{sheet.combat.speed}</dd></div>
              <div>
                <dt>Iniciativa</dt>
                <dd><button type="button" className="link-btn" onClick={rollInitiative} disabled={!isValidFormula(sheet.combat.initiative)}>{sheet.combat.initiative}</button></dd>
              </div>
            </dl>
          </div>
          {stats.equipped.length > 0 && (
            <div className="frame sheet-card">
              <p className="eyebrow">Equipado</p>
              <ul className="equipped-list">
                {stats.equipped.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.name || "Item"}</strong>
                    <small className="muted">{EQUIP_SLOTS.find((slot) => slot.id === entry.slot)?.label}{bonusSummary(entry) ? ` · ${bonusSummary(entry)}` : ""}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="frame sheet-card">
            <AttributeBars classId={character.classId} attributes={character.attributes} compact />
          </div>
        </aside>

        <section className="sheet-main frame">
          <nav className="tabs" role="tablist">
            {TABS.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "tab active" : "tab"} onClick={() => setTab(item.id)}>
                {item.label}
                {item.id === "abilities" && <span className="tab-count">{sheet.abilities.length}</span>}
              </button>
            ))}
          </nav>

          <div className="sheet-body" key={tab}>
            {tab === "abilities" && (
              <Section
                title="Habilidades e ataques"
                action={!readOnly && (
                  <div className="row-actions">
                    <button type="button" className="btn btn-small" onClick={addStarterAbilities}><Sparkles size={14} /> Sugestões da classe</button>
                    <select className="btn btn-small" value="" onChange={(e) => e.target.value && addAbility(e.target.value as AbilityKind)} aria-label="Adicionar habilidade">
                      <option value="">+ Adicionar...</option>
                      {ABILITY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                    </select>
                  </div>
                )}
              >
                <p className="muted small">
                  Fórmulas aceitam dados, números e atributos: <code>1d20+FOR</code>, <code>2d6+INT</code>, <code>1d8-1</code>. Essas habilidades ficam disponíveis nas batalhas.
                </p>
                {sheet.abilities.length === 0 && <p className="empty-note">Nenhuma habilidade. Use as sugestões da classe ou adicione uma.</p>}
                <div className="ability-list">
                  {sheet.abilities.map((ability, index) => (
                    <AbilityCard
                      key={ability.id}
                      ability={ability}
                      readOnly={readOnly}
                      expanded={expanded === ability.id}
                      onToggle={() => setExpanded((current) => (current === ability.id ? null : ability.id))}
                      onChange={(next) => setAbilities((list) => list.map((a, i) => (i === index ? next : a)))}
                      onRemove={() => setAbilities((list) => list.filter((_, i) => i !== index))}
                      onDuplicate={() => setAbilities((list) => [...list.slice(0, index + 1), { ...ability, id: newId("ab"), name: `${ability.name} (cópia)` }, ...list.slice(index + 1)].slice(0, LIMITS.abilities))}
                      onRoll={() => roll(ability)}
                    />
                  ))}
                </div>
              </Section>
            )}

            {tab === "combat" && (
              <>
                <Section title="Recursos máximos">
                  {(stats.maxima.health !== sheet.resources.health.max || stats.maxima.mana !== sheet.resources.mana.max || stats.maxima.stamina !== sheet.resources.stamina.max) && (
                    <p className="muted small">Com o equipamento: Vida {stats.maxima.health} · Mana {stats.maxima.mana} · Vigor {stats.maxima.stamina}.</p>
                  )}
                  <fieldset className="sheet-grid" disabled={readOnly}>
                    {(["health", "mana", "stamina"] as const).map((key) => (
                      <NumberInput
                        key={key}
                        label={`${key === "health" ? "Vida" : key === "mana" ? "Mana" : "Vigor"} máxima`}
                        value={sheet.resources[key].max}
                        onChange={(max) => setResource(key, { max, current: Math.min(sheet.resources[key].current, max) })}
                      />
                    ))}
                  </fieldset>
                </Section>
                <Section title="Defesa e movimento">
                  <fieldset className="sheet-grid" disabled={readOnly}>
                    <NumberInput label="Defesa" value={sheet.combat.defense} max={99} onChange={(v) => setCombat("defense", v)} />
                    <NumberInput label="Armadura (reduz dano)" value={sheet.combat.armor} max={50} onChange={(v) => setCombat("armor", v)} />
                    <TextInput label="Iniciativa" value={sheet.combat.initiative} max={40} invalid={formulaError(sheet.combat.initiative)} onChange={(v) => setCombat("initiative", v)} />
                    <TextInput label="Deslocamento" value={sheet.combat.speed} max={20} onChange={(v) => setCombat("speed", v)} />
                    <TextInput label="Notas de resistência" value={sheet.combat.resistances} max={200} placeholder="Ex.: só armas de prata ferem" onChange={(v) => setCombat("resistances", v)} />
                  </fieldset>
                </Section>
                <Section title="Resistências e fraquezas">
                  <p className="muted small">Por tipo de dano: resistente toma metade, fraqueza toma 50% a mais e imune não toma dano. Equipamentos podem conceder resistência.</p>
                  <div className="affinity-grid">
                    {DAMAGE_TYPES.map((type) => {
                      const value = affinityFor(sheet.combat.affinities, type.id);
                      const inPlay = affinityFor(stats.affinities, type.id);
                      return (
                        <div key={type.id} className="affinity-row">
                          <span className="affinity-name">
                            {type.label}
                            {inPlay !== value && <small className="muted"> → {AFFINITY_LABEL[inPlay]} com equipamento</small>}
                          </span>
                          <div className="segmented" role="radiogroup" aria-label={`Afinidade com ${type.label}`}>
                            {AFFINITIES.map((option) => (
                              <button
                                key={option.id}
                                type="button"
                                role="radio"
                                aria-checked={value === option.id}
                                disabled={readOnly}
                                className={value === option.id ? `seg active aff-${option.id}` : "seg"}
                                onClick={() => setAffinity(type.id, option.id)}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Section>
                <Section title="Imunidades">
                  <p className="muted small">Condições que não afetam este personagem.</p>
                  <div className="chip-toggles">
                    {STATUS_IDS.filter((id) => STATUSES[id].negative).map((id) => {
                      const active = sheet.combat.immunities.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={readOnly}
                          className={active ? "chip active" : "chip"}
                          aria-pressed={active}
                          onClick={() => setCombat("immunities", active ? sheet.combat.immunities.filter((x) => x !== id) : [...sheet.combat.immunities, id])}
                        >
                          {STATUSES[id].label}
                        </button>
                      );
                    })}
                  </div>
                </Section>
                <Section title="Progressão">
                  <fieldset className="sheet-grid" disabled={readOnly}>
                    <NumberInput label="Nível" value={sheet.progression.level} min={1} max={20} onChange={(level) => patch((s) => ({ ...s, progression: { ...s.progression, level } }))} />
                    <NumberInput label="Experiência" value={sheet.progression.xp} max={999999} onChange={(xp) => patch((s) => ({ ...s, progression: { ...s.progression, xp } }))} />
                  </fieldset>
                </Section>
              </>
            )}

            {tab === "identity" && (
              <Section title="Quem é este personagem">
                <fieldset className="sheet-grid" disabled={readOnly}>
                  <TextInput label="Ancestralidade" value={sheet.identity.ancestry} placeholder="Humano, elfo, morto-vivo..." onChange={(v) => setIdentity("ancestry", v)} />
                  <TextInput label="Origem" value={sheet.identity.origin} placeholder="Soldado, nobre, eremita..." onChange={(v) => setIdentity("origin", v)} />
                  <TextInput label="Idade" value={sheet.identity.age} onChange={(v) => setIdentity("age", v)} />
                  <TextInput label="Alinhamento" value={sheet.identity.alignment} placeholder="Leal e bom..." onChange={(v) => setIdentity("alignment", v)} />
                  <TextInput label="Divindade / juramento" value={sheet.identity.deity} onChange={(v) => setIdentity("deity", v)} />
                  <TextArea label="Personalidade" value={sheet.identity.personality} rows={3} onChange={(v) => setIdentity("personality", v)} />
                  <TextArea label="História" value={sheet.identity.backstory} rows={6} onChange={(v) => setIdentity("backstory", v)} />
                </fieldset>
              </Section>
            )}

            {tab === "inventory" && (
              <Section
                title="Inventário"
                action={!readOnly && (
                  <div className="row-actions">
                    <button type="button" className="btn btn-small" onClick={() => setInventory((list) => [...list, ...starterItems()].slice(0, LIMITS.inventory))}>
                      <Sparkles size={14} /> Kit do aventureiro
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => setInventory((list) => [...list, blankItem()].slice(0, LIMITS.inventory))}>
                      <Plus size={14} /> Item
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => setInventory((list) => [...list, { ...blankItem(), name: "Equipamento", kind: "equipment" as const }].slice(0, LIMITS.inventory))}>
                      <Shield size={14} /> Equipamento
                    </button>
                  </div>
                )}
              >
                <fieldset className="sheet-grid" disabled={readOnly}>
                  <NumberInput label="Moedas de ouro" value={sheet.gold} max={9999999} onChange={(gold) => patch((s) => ({ ...s, gold }))} />
                </fieldset>
                <p className="muted small">Consumíveis com efeito ficam nas teclas Q, E, R e F do campo de treino; "Usar" aqui aplica o efeito na ficha. Equipamentos equipados somam bônus em jogo (um por espaço, dois acessórios).</p>
                {sheet.inventory.length === 0 && <p className="empty-note">Mochila vazia.</p>}
                <ul className="inventory">
                  {sheet.inventory.map((entry, index) => (
                    <ItemRow
                      key={entry.id}
                      item={entry}
                      readOnly={readOnly}
                      onChange={(next) => setInventory((list) => list.map((it, i) => (i === index ? next : it)))}
                      onRemove={() => setInventory((list) => list.filter((_, i) => i !== index))}
                      onUse={() => useItemOnSheet(index)}
                      onToggleEquip={() => setInventory((list) => toggleEquipped(list, entry.id))}
                    />
                  ))}
                </ul>
              </Section>
            )}

            {tab === "notes" && (
              <Section title="Anotações">
                <fieldset className="sheet-grid" disabled={readOnly}>
                  <TextArea label="Diário, pistas, segredos..." value={sheet.notes} rows={14} onChange={(notes) => patch((s) => ({ ...s, notes }))} />
                </fieldset>
              </Section>
            )}
          </div>
        </section>
      </div>

      <RollLog entries={rolls} onClear={() => setRolls([])} />

      {leaveOpen && (
        <ConfirmDialog
          title="Sair sem salvar?"
          message="As alterações da ficha serão perdidas."
          confirmLabel="Descartar"
          cancelLabel="Continuar editando"
          danger
          onConfirm={() => { setLeaveOpen(false); leave(); }}
          onCancel={() => setLeaveOpen(false)}
        />
      )}
    </div>
  );
}
