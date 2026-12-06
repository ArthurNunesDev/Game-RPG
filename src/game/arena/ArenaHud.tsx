// Componentes do HUD do campo de treino: barra de habilidades, atalhos de itens,
// inventário ligado à ficha e tooltips detalhados ao passar o mouse.

import {
  Backpack,
  Bomb,
  Droplet,
  FlaskConical,
  FlaskRound,
  Gem,
  HeartPulse,
  Hourglass,
  Package,
  Pill,
  Plus,
  RotateCcw,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Wand,
  WandSparkles,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ABILITY_EFFECTS,
  ABILITY_KINDS,
  DAMAGE_LABEL,
  EQUIP_SLOTS,
  ITEM_EFFECTS,
  ITEM_KINDS,
  RESOURCES,
  TARGETS,
  bonusSummary,
  dealsDamage,
  type Ability,
  type InventoryItem,
  type ItemKind,
} from "../sheet";
import { STATUSES } from "../status";
import { RESOURCE_SHORT, cooldownSeconds } from "./combat";

export const QUICK_KEY_LABELS = ["Q", "E", "R", "F"] as const;
export const QUICK_SLOT_COUNT = QUICK_KEY_LABELS.length;
const DRAG_TYPE = "application/x-game-rpg-item";

const labelOf = <T extends { readonly id: string; readonly label: string }>(list: readonly T[], id: string): string => list.find((entry) => entry.id === id)?.label ?? id;

export const isUsableItem = (item: InventoryItem): boolean => item.kind === "consumable" && item.effect !== "none";

// --- Ícones -------------------------------------------------------------------------------

interface Visual {
  readonly Icon: LucideIcon;
  readonly color: string;
}

export function abilityVisual(ability: Ability): Visual {
  switch (ability.effect) {
    case "healing":
      return { Icon: HeartPulse, color: "#8fe07a" };
    case "cleanse":
      return { Icon: Sparkles, color: "#bfe8ff" };
    case "buff":
      return { Icon: ability.statusId === "regenerating" ? HeartPulse : ability.statusId === "hasted" ? Zap : Shield, color: ability.statusId !== "none" ? STATUSES[ability.statusId].color : "#f3c868" };
    case "debuff":
      return { Icon: Skull, color: "#c49bff" };
    case "utility":
      return { Icon: Wand, color: "#9fd1c9" };
    case "damage":
      if (ability.kind === "spell") return { Icon: WandSparkles, color: "#7aa6ff" };
      if (ability.kind === "reaction") return { Icon: Zap, color: "#5fd0c5" };
      return { Icon: Swords, color: "#ff8a6b" };
  }
}

export function itemVisual(item: InventoryItem): Visual {
  if (item.kind === "equipment") return { Icon: Shield, color: "#d9c3a0" };
  if (item.kind === "material") return { Icon: Gem, color: "#9fd1c9" };
  switch (item.effect) {
    case "heal":
      return { Icon: FlaskConical, color: "#ff6b5b" };
    case "mana":
      return { Icon: FlaskConical, color: "#6b9bff" };
    case "stamina":
      return { Icon: FlaskRound, color: "#a8d68f" };
    case "cure":
      return { Icon: Pill, color: "#bfe8ff" };
    case "buff":
      return { Icon: Droplet, color: item.statusId !== "none" ? STATUSES[item.statusId].color : "#f3c868" };
    case "damage":
      return { Icon: Bomb, color: "#ff9a3d" };
    case "none":
      return { Icon: item.kind === "consumable" ? ScrollText : Package, color: "#b9ab9a" };
  }
}

// --- Tooltip ------------------------------------------------------------------------------

export interface TipAnchor {
  readonly kind: "ability" | "item";
  readonly id: string;
  readonly rect: DOMRect;
  /** Lado preferido; cai para o oposto se não couber. */
  readonly side?: "top" | "right";
}

/** Tooltip flutuante acima do elemento, preso à viewport. */
export function HudTooltip({ rect, side = "top", children }: { rect: DOMRect; side?: "top" | "right"; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ left: rect.left, top: rect.top, visibility: "hidden" });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const margin = 8;
    if (side === "right") {
      const right = rect.right + 12;
      const x = right + width <= window.innerWidth - margin ? right : Math.max(margin, rect.left - width - 12);
      const y = Math.min(window.innerHeight - height - margin, Math.max(margin, rect.top + rect.height / 2 - height / 2));
      setStyle({ left: x, top: y, visibility: "visible" });
      return;
    }
    const left = Math.min(window.innerWidth - width - margin, Math.max(margin, rect.left + rect.width / 2 - width / 2));
    const above = rect.top - height - 10;
    const top = above >= margin ? above : Math.min(window.innerHeight - height - margin, rect.bottom + 10);
    setStyle({ left, top, visibility: "visible" });
  }, [rect, side, children]);

  return createPortal(
    <div ref={ref} className="hud-tooltip" style={style} role="tooltip">
      {children}
    </div>,
    document.body,
  );
}

function TipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="tip-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** No combate por turnos: recarga em turnos e o motivo de não poder usar agora. */
export interface TurnSlotInfo {
  readonly cooldownTurns: number;
  readonly blocked: string | null;
}

export function AbilityTooltip({ ability, slotLabel, cooldownLeft, lacking, turn = null, touch = false }: { ability: Ability; slotLabel: string; cooldownLeft: number; lacking: boolean; turn?: TurnSlotInfo | null; touch?: boolean }) {
  const { Icon, color } = abilityVisual(ability);
  const status = ability.statusId !== "none" ? STATUSES[ability.statusId] : null;
  const recharge = cooldownSeconds(ability);
  const power = ability.effect === "healing" ? "Cura" : ability.effect === "damage" || ability.kind === "attack" ? "Dano" : "Potência";
  return (
    <>
      <header className="tip-head">
        <span className="tip-icon" style={{ color, borderColor: color }}><Icon size={18} /></span>
        <div>
          <strong>{ability.name || "Sem nome"}</strong>
          <small>{labelOf(ABILITY_KINDS, ability.kind)} · {labelOf(ABILITY_EFFECTS, ability.effect)}</small>
        </div>
        <kbd>{slotLabel}</kbd>
      </header>
      <div className="tip-chips">
        <span className={lacking ? "tip-chip bad" : "tip-chip"}>{ability.resource !== "none" && ability.cost > 0 ? `${ability.cost} ${labelOf(RESOURCES, ability.resource)}` : "Sem custo"}</span>
        <span className="tip-chip"><Hourglass size={11} /> {ability.cooldown > 0 ? `${ability.cooldown} ${ability.cooldown === 1 ? "turno" : "turnos"} (${recharge.toFixed(1)}s)` : `${recharge.toFixed(1)}s`}</span>
        <span className="tip-chip">{labelOf(TARGETS, ability.target)}</span>
        {ability.range && <span className="tip-chip">{ability.range}</span>}
        <span className="tip-chip">Ação {ability.actionCost}</span>
        {dealsDamage(ability) && <span className="tip-chip damage-chip">{DAMAGE_LABEL[ability.damageType]}</span>}
      </div>
      <dl className="tip-list">
        <TipRow label="Teste">{ability.testFormula || "Acerto automático"}</TipRow>
        {ability.powerFormula && <TipRow label={power}>{ability.powerFormula}</TipRow>}
        {ability.criticalFormula && <TipRow label="Crítico">+{ability.criticalFormula}</TipRow>}
        {status && (
          <TipRow label="Condição">
            <b style={{ color: status.color }}>{status.label}</b>
            {` · ${ability.statusPotency || status.defaultPotency} · ${Math.max(1, ability.conditionTurns || 1)}t`}
            <small>{status.description}</small>
          </TipRow>
        )}
        {ability.condition && !status && <TipRow label="Efeito">{ability.condition}</TipRow>}
      </dl>
      {ability.description && <p className="tip-desc">{ability.description}</p>}
      <footer className="tip-foot">
        {turn
          ? turn.cooldownTurns > 0
            ? <span className="bad">Recarregando · {turn.cooldownTurns} {turn.cooldownTurns === 1 ? "turno" : "turnos"}</span>
            : lacking ? <span className="bad">{RESOURCE_SHORT[ability.resource]} insuficiente</span>
            : turn.blocked ? <span className="bad">{turn.blocked}</span>
            : <span className="ok">Pronta</span>
          : cooldownLeft > 0.05 ? <span className="bad">Recarregando · {cooldownLeft.toFixed(1)}s</span> : lacking ? <span className="bad">{RESOURCE_SHORT[ability.resource]} insuficiente</span> : <span className="ok">Pronta</span>}
        <span>{touch ? "Toque para usar" : `Clique ou tecla ${slotLabel}`}</span>
      </footer>
    </>
  );
}

export function ItemTooltip({ item, count, hint }: { item: InventoryItem; count: number; hint: string }) {
  const { Icon, color } = itemVisual(item);
  const status = item.statusId !== "none" ? STATUSES[item.statusId] : null;
  return (
    <>
      <header className="tip-head">
        <span className="tip-icon" style={{ color, borderColor: color }}><Icon size={18} /></span>
        <div>
          <strong>{item.name || "Item"}</strong>
          <small>{labelOf(ITEM_KINDS, item.kind)}{item.effect !== "none" ? ` · ${labelOf(ITEM_EFFECTS, item.effect)}` : ""}</small>
        </div>
        <kbd>×{count}</kbd>
      </header>
      <dl className="tip-list">
        {item.formula && <TipRow label={item.effect === "damage" ? "Dano" : "Recupera"}>{item.formula}</TipRow>}
        {item.effect === "cure" && <TipRow label="Cura">{status ? <b style={{ color: status.color }}>{status.label}</b> : "Todas as condições negativas"}</TipRow>}
        {(item.effect === "buff" || item.effect === "damage") && status && (
          <TipRow label={item.effect === "buff" ? "Aplica em si" : "Aplica no alvo"}>
            <b style={{ color: status.color }}>{status.label}</b>
            {` · ${item.statusTurns || (item.effect === "buff" ? 3 : 2)}t`}
            <small>{status.description}</small>
          </TipRow>
        )}
        {item.kind === "consumable" && item.effect === "damage" && <TipRow label="Tipo">{DAMAGE_LABEL[item.damageType]}</TipRow>}
        {item.kind === "consumable" && item.effect === "damage" && <TipRow label="Alcance">Arremesso, até 12 m</TipRow>}
        {item.kind === "equipment" && <TipRow label="Espaço">{EQUIP_SLOTS.find((slot) => slot.id === item.slot)?.label ?? "—"}</TipRow>}
        {item.kind === "equipment" && <TipRow label="Bônus">{bonusSummary(item) || "Nenhum"}</TipRow>}
      </dl>
      {item.notes && <p className="tip-desc">{item.notes}</p>}
      <footer className="tip-foot">
        {item.kind === "equipment"
          ? item.equipped ? <span className="ok">Equipado</span> : <span>Guardado · equipe pela ficha</span>
          : count <= 0 ? <span className="bad">Esgotado</span> : isUsableItem(item) ? <span className="ok">Utilizável</span> : <span>Sem uso em combate</span>}
        <span>{hint}</span>
      </footer>
    </>
  );
}

// --- Slots --------------------------------------------------------------------------------

interface HoverHandlers {
  onHover: (rect: DOMRect | null) => void;
}

/** Tempo segurando o dedo até abrir os detalhes. */
const LONG_PRESS_MS = 420;

function isFocusVisible(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * Detalhes de um botão do HUD: com mouse, ao passar por cima; pelo teclado, ao focar; no toque,
 * segurando o dedo (o toque curto continua usando o botão). Foco vindo de um toque não abre nada,
 * senão o tooltip ficaria preso na tela depois de usar a habilidade.
 */
function usePressTip(onHover: (rect: DOMRect | null, mouse: boolean) => void) {
  const timer = useRef(0);
  const longPressed = useRef(false);
  const pointerType = useRef("mouse");
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const endPress = () => {
    window.clearTimeout(timer.current);
    if (!longPressed.current) return;
    onHover(null, false);
    // Se o navegador não mandar o clique depois do toque longo, a marca não pode engolir o próximo uso.
    window.setTimeout(() => {
      longPressed.current = false;
    }, 400);
  };

  const handlers = {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse") onHover(event.currentTarget.getBoundingClientRect(), true);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse") onHover(null, true);
      else endPress();
    },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      pointerType.current = event.pointerType;
      longPressed.current = false;
      if (event.pointerType === "mouse") return;
      const element = event.currentTarget;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        longPressed.current = true;
        onHover(element.getBoundingClientRect(), false);
      }, LONG_PRESS_MS);
    },
    onPointerUp: endPress,
    onPointerCancel: endPress,
    // Foco pelo teclado se comporta como o mouse (detalhes ao lado, sem dedo cobrindo).
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (isFocusVisible(event.currentTarget)) onHover(event.currentTarget.getBoundingClientRect(), true);
    },
    onBlur: () => onHover(null, true),
  };

  return {
    handlers,
    /** O toque longo abriu os detalhes: o clique que vem ao soltar não usa o botão. */
    consumeLongPress: (): boolean => {
      const was = longPressed.current;
      longPressed.current = false;
      return was;
    },
    /** O último aperto foi de mouse (botão direito tem função própria; no toque, não). */
    fromMouse: () => pointerType.current === "mouse",
  };
}

export function AbilitySlot({ ability, keyLabel, cooldownLeft, lacking, onCast, onHover, turn = null }: { ability: Ability; keyLabel: string; cooldownLeft: number; lacking: boolean; onCast: () => void; turn?: TurnSlotInfo | null } & HoverHandlers) {
  const { Icon, color } = abilityVisual(ability);
  const tip = usePressTip(onHover);
  const cooling = turn ? turn.cooldownTurns > 0 : cooldownLeft > 0.05;
  const progress = !cooling ? 0 : turn ? Math.min(1, turn.cooldownTurns / Math.max(1, ability.cooldown)) : Math.min(1, cooldownLeft / cooldownSeconds(ability));
  const cooldownText = turn ? `${turn.cooldownTurns}t` : cooldownLeft >= 10 ? String(Math.ceil(cooldownLeft)) : cooldownLeft.toFixed(1);
  return (
    <div className="slot-wrap">
      <button
        type="button"
        className={`slot ability-slot kind-${ability.kind}${lacking ? " lacking" : ""}${cooling ? " cooling" : ""}${turn?.blocked ? " blocked" : ""}`}
        style={{ "--slot-color": color, "--cd": `${progress * 360}deg` } as CSSProperties}
        onClick={() => {
          if (!tip.consumeLongPress()) onCast();
        }}
        onContextMenu={(event: MouseEvent) => {
          if (!tip.fromMouse()) event.preventDefault();
        }}
        aria-label={`${ability.name} (${keyLabel})`}
        {...tip.handlers}
      >
        <Icon className="slot-icon" size={26} strokeWidth={1.8} />
        <kbd className="slot-key">{keyLabel}</kbd>
        {ability.statusId !== "none" && <span className="slot-status" style={{ background: STATUSES[ability.statusId].color }} />}
        {ability.resource !== "none" && ability.cost > 0 && <span className={`slot-cost res-${ability.resource}`}>{ability.cost}</span>}
        {cooling && <span className="slot-cooldown"><span>{cooldownText}</span></span>}
      </button>
      <span className="slot-label">{ability.name || "Sem nome"}</span>
    </div>
  );
}

export function QuickSlot({
  index,
  item,
  count,
  onUse,
  onAssign,
  onClear,
  onHover,
}: {
  index: number;
  item: InventoryItem | null;
  count: number;
  onUse: () => void;
  onAssign: (itemId: string, fromSlot: number | null) => void;
  onClear: () => void;
} & HoverHandlers) {
  const [over, setOver] = useState(false);
  const tip = usePressTip(onHover);
  const keyLabel = QUICK_KEY_LABELS[index] ?? "?";
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const payload = parseDrag(event);
    if (payload) onAssign(payload.itemId, payload.fromSlot);
  };
  const dragHandlers = {
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: drop,
  };

  if (!item) {
    return (
      <div className="slot-wrap">
        <div className={`slot quick-slot empty${over ? " drop-over" : ""}`} title="Arraste um item do inventário (I) para este atalho" {...dragHandlers}>
          <Plus size={18} className="slot-icon" />
          <kbd className="slot-key">{keyLabel}</kbd>
        </div>
        <span className="slot-label muted">Vazio</span>
      </div>
    );
  }

  const { Icon, color } = itemVisual(item);
  return (
    <div className="slot-wrap">
      <button
        type="button"
        draggable
        className={`slot quick-slot${count <= 0 ? " lacking" : ""}${over ? " drop-over" : ""}`}
        style={{ "--slot-color": color } as CSSProperties}
        onClick={() => {
          if (!tip.consumeLongPress()) onUse();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          // Botão direito do mouse esvazia o atalho; o toque longo só mostra os detalhes.
          if (tip.fromMouse()) onClear();
        }}
        onDragStart={(event) => startDrag(event, item.id, index)}
        aria-label={`${item.name} (${keyLabel})`}
        {...dragHandlers}
        {...tip.handlers}
      >
        <Icon className="slot-icon" size={24} strokeWidth={1.8} />
        <kbd className="slot-key">{keyLabel}</kbd>
        <span className="slot-count">{count}</span>
      </button>
      <span className="slot-label">{item.name || "Item"}</span>
    </div>
  );
}

function startDrag(event: DragEvent, itemId: string, fromSlot: number | null) {
  event.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ itemId, fromSlot }));
  event.dataTransfer.effectAllowed = "move";
}

function parseDrag(event: DragEvent): { itemId: string; fromSlot: number | null } | null {
  try {
    const raw: unknown = JSON.parse(event.dataTransfer.getData(DRAG_TYPE));
    if (typeof raw !== "object" || raw === null) return null;
    const { itemId, fromSlot } = raw as Record<string, unknown>;
    if (typeof itemId !== "string") return null;
    return { itemId, fromSlot: typeof fromSlot === "number" ? fromSlot : null };
  } catch {
    return null;
  }
}

// --- Inventário ---------------------------------------------------------------------------

type Filter = "all" | ItemKind;
const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "consumable", label: "Consumíveis" },
  { id: "equipment", label: "Equipamento" },
  { id: "material", label: "Materiais" },
  { id: "misc", label: "Outros" },
];

/** Célula do inventário: clique escolhe, duplo clique usa, mouse em cima (ou dedo segurando) mostra os detalhes. */
function InventoryCell({
  item,
  count,
  quick,
  selected,
  panelRef,
  onSelect,
  onUse,
  onHoverItem,
}: {
  item: InventoryItem;
  count: number;
  quick: number;
  selected: boolean;
  panelRef: { readonly current: HTMLElement | null };
  onSelect: () => void;
  onUse: () => void;
  onHoverItem: (itemId: string | null, rect: DOMRect | null, side: "top" | "right") => void;
}) {
  const { Icon, color } = itemVisual(item);
  const tip = usePressTip((rect, mouse) => {
    if (!rect) {
      onHoverItem(null, null, "right");
      return;
    }
    // Com mouse (ou teclado), o tooltip abre ao lado do painel; no toque, acima do dedo.
    const panel = panelRef.current?.getBoundingClientRect();
    if (mouse && panel) onHoverItem(item.id, new DOMRect(panel.left, rect.top, panel.width, rect.height), "right");
    else onHoverItem(item.id, rect, "top");
  });
  return (
    <button
      type="button"
      draggable={isUsableItem(item)}
      className={`inventory-cell${selected ? " selected" : ""}${count <= 0 ? " lacking" : ""}`}
      style={{ "--slot-color": color } as CSSProperties}
      onClick={() => {
        tip.consumeLongPress();
        onSelect();
      }}
      onDoubleClick={() => isUsableItem(item) && onUse()}
      onContextMenu={(event) => {
        if (!tip.fromMouse()) event.preventDefault();
      }}
      onDragStart={(event) => startDrag(event, item.id, null)}
      aria-label={`${item.name} ×${count}`}
      {...tip.handlers}
    >
      <Icon size={22} strokeWidth={1.8} />
      <span className="slot-count">{count}</span>
      {quick >= 0 && <kbd className="slot-key">{QUICK_KEY_LABELS[quick]}</kbd>}
      {item.kind === "equipment" && item.equipped && <span className="equipped-badge" title="Equipado">E</span>}
    </button>
  );
}

export function InventoryPanel({
  heroName,
  items,
  counts,
  quickSlots,
  sessionItems,
  touch = false,
  onUse,
  onAssign,
  onUnassign,
  onRestock,
  onOpenSheet,
  onClose,
  onHoverItem,
}: {
  heroName: string;
  items: readonly InventoryItem[];
  counts: Readonly<Record<string, number>>;
  quickSlots: readonly (string | null)[];
  /** Sessão ao vivo da campanha: o que é usado sai da ficha (e não dá para repor). */
  sessionItems: boolean;
  /** Jogando no toque: textos de ajuda sem mouse e teclado. */
  touch?: boolean;
  onUse: (item: InventoryItem) => void;
  onAssign: (slot: number, itemId: string) => void;
  onUnassign: (itemId: string) => void;
  onRestock: () => void;
  onOpenSheet: (() => void) | null;
  onClose: () => void;
  /** Com mouse, o retângulo é o do painel (o tooltip abre ao lado); no toque, o da célula. */
  onHoverItem: (itemId: string | null, rect: DOMRect | null, side: "top" | "right") => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const visible = filter === "all" ? items : items.filter((item) => item.kind === filter);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const total = items.reduce((sum, item) => sum + (counts[item.id] ?? 0), 0);

  return (
    <aside ref={panelRef} className="inventory-panel frame-lite" aria-label="Inventário">
      <header className="inventory-head">
        <Backpack size={18} />
        <div>
          <strong>Inventário</strong>
          <small>{heroName} · {items.length} {items.length === 1 ? "tipo" : "tipos"} · {total} itens</small>
        </div>
        {!touch && <kbd>I</kbd>}
        <button type="button" className="icon-btn" aria-label="Fechar inventário" onClick={onClose}><X size={14} /></button>
      </header>

      <nav className="inventory-filters">
        {FILTERS.map((entry) => (
          <button key={entry.id} type="button" className={filter === entry.id ? "active" : ""} onClick={() => setFilter(entry.id)}>{entry.label}</button>
        ))}
      </nav>

      {visible.length === 0 ? (
        <p className="muted small inventory-empty">{items.length === 0 ? "A ficha deste herói não tem itens. Adicione no inventário da ficha." : "Nada nesta categoria."}</p>
      ) : (
        <ul className="inventory-grid">
          {visible.map((item) => (
            <li key={item.id}>
              <InventoryCell
                item={item}
                count={counts[item.id] ?? 0}
                quick={quickSlots.indexOf(item.id)}
                selected={selectedId === item.id}
                panelRef={panelRef}
                onSelect={() => setSelectedId(item.id)}
                onUse={() => onUse(item)}
                onHoverItem={onHoverItem}
              />
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <section className="inventory-detail">
          <div>
            <strong>{selected.name || "Item"}</strong>
            <small className="muted">{labelOf(ITEM_KINDS, selected.kind)}{selected.formula ? ` · ${selected.formula}` : ""} · ×{counts[selected.id] ?? 0}</small>
          </div>
          {isUsableItem(selected) ? (
            <>
              <button type="button" className="btn btn-primary btn-small" disabled={(counts[selected.id] ?? 0) <= 0} onClick={() => onUse(selected)}>Usar</button>
              <div className="inventory-bind">
                <span className="muted small">Atalho</span>
                {QUICK_KEY_LABELS.map((label, slot) => (
                  <button
                    key={label}
                    type="button"
                    className={quickSlots[slot] === selected.id ? "active" : ""}
                    onClick={() => (quickSlots[slot] === selected.id ? onUnassign(selected.id) : onAssign(slot, selected.id))}
                    aria-pressed={quickSlots[slot] === selected.id}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : selected.kind === "equipment" ? (
            <small className="muted">{selected.equipped ? "Equipado" : "Guardado"}{bonusSummary(selected) ? ` · ${bonusSummary(selected)}` : ""}. Equipe ou guarde pela ficha.</small>
          ) : (
            <small className="muted">Não pode ser usado em combate.</small>
          )}
        </section>
      )}

      <footer className="inventory-foot">
        <span className="muted small">
          {touch ? "Toque num item e escolha o atalho; segure para ver detalhes." : "Arraste para Q/E/R/F ou passe o mouse e aperte a tecla."}{" "}
          {sessionItems ? <b className="session-note">Sessão ao vivo: o que você usar sai da ficha.</b> : "Gastos do treino não alteram a ficha."}
        </span>
        <div>
          {!sessionItems && <button type="button" className="link-btn small" onClick={onRestock}><RotateCcw size={12} /> Repor</button>}
          {onOpenSheet && <button type="button" className="link-btn small" onClick={onOpenSheet}><ScrollText size={12} /> Ficha</button>}
        </div>
      </footer>
    </aside>
  );
}

/** Lê/salva os atalhos por herói (ids com nome de reserva, já que heróis de demonstração regeneram ids). */
export function loadQuickSlots(heroId: string, items: readonly InventoryItem[]): (string | null)[] {
  const empty: (string | null)[] = Array.from({ length: QUICK_SLOT_COUNT }, () => null);
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(`game-rpg:quick:${heroId}`) ?? "null");
    if (!Array.isArray(raw)) return empty;
    return empty.map((_, index) => {
      const entry: unknown = raw[index];
      if (typeof entry !== "object" || entry === null) return null;
      const { id, name } = entry as Record<string, unknown>;
      const match = items.find((item) => item.id === id) ?? items.find((item) => item.name === name);
      return match && isUsableItem(match) ? match.id : null;
    });
  } catch {
    return empty;
  }
}

export function saveQuickSlots(heroId: string, slots: readonly (string | null)[], items: readonly InventoryItem[]) {
  try {
    const payload = slots.map((id) => {
      const item = id ? items.find((entry) => entry.id === id) : undefined;
      return item ? { id: item.id, name: item.name } : null;
    });
    localStorage.setItem(`game-rpg:quick:${heroId}`, JSON.stringify(payload));
  } catch {
    // Armazenamento indisponível (modo privado, cota): atalhos ficam só na sessão.
  }
}

