// Tela de configurações: Visual, Texto, Jogo, Controles e Dados. Tudo vale na hora; a parte da
// conta vai para outros aparelhos quando a sincronização está ligada.

import { Check, Database, Download, Gamepad2, Hand, Palette, RotateCcw, Type, Upload, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured } from "../lib/supabase";
import { ColorField, Choice, Field, Range, Toggle } from "./controls";
import { FontPicker } from "./FontPicker";
import {
  CAMERA_SENSITIVITY,
  TEXT_SCALE,
  THEMES,
  TOUCH_SCALE,
  themeColors,
  type AccountSettings,
  type DeviceSettings,
  type Settings,
  type ThemeColors,
} from "./model";
import { exportSettings, importSettings, resetAccount, resetDevice, updateAccount, updateDevice, useSettings } from "./store";
import { useSyncStatus } from "./sync";
import { resolveTheme, themeSwatch } from "./theme";

type TabId = "visual" | "text" | "game" | "controls" | "data";

const TABS: ReadonlyArray<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: "visual", label: "Visual", icon: Palette },
  { id: "text", label: "Texto", icon: Type },
  { id: "game", label: "Jogo", icon: Gamepad2 },
  { id: "controls", label: "Controles", icon: Hand },
  { id: "data", label: "Dados", icon: Database },
];

const TAB_KEY = "game-rpg:settings-tab";
const percent = (value: number) => `${Math.round(value * 100)}%`;

function readTab(): TabId {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    return TABS.some((tab) => tab.id === saved) ? (saved as TabId) : "visual";
  } catch {
    return "visual";
  }
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

// --- Peças comuns ---------------------------------------------------------------------------

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function ResetButton({ onReset }: { onReset(): void }) {
  return (
    <button type="button" className="link-btn settings-reset" onClick={onReset}>
      <RotateCcw size={13} /> Restaurar o padrão desta seção
    </button>
  );
}

/** Amostra da interface com o tema e as fontes atuais (não é clicável). */
function Preview() {
  return (
    <div className="settings-preview frame" aria-hidden="true">
      <p className="eyebrow">Prévia</p>
      <h2>Noite no acampamento</h2>
      <p>
        O fogo estala e a estrada espera. <span className="muted">Texto secundário fica assim.</span>
      </p>
      <div className="settings-preview-row">
        <span className="btn btn-primary">Jogar</span>
        <span className="btn">Voltar</span>
        <span className="chip active">Escolhido</span>
      </div>
      <div className="progress">
        <div className="progress-fill" style={{ transform: "scaleX(0.62)" }} />
      </div>
    </div>
  );
}

/** Amostras dos temas calculadas uma vez (o cálculo do tema inteiro não é de graça). */
const swatches = new Map<string, ReturnType<typeof themeSwatch>>();
function cachedSwatch(colors: ThemeColors): ReturnType<typeof themeSwatch> {
  const key = `${colors.accent}${colors.background}${colors.panel}${colors.text}`;
  let swatch = swatches.get(key);
  if (!swatch) {
    swatch = themeSwatch(colors);
    swatches.set(key, swatch);
  }
  return swatch;
}

function ThemeCard({ label, colors, active, onSelect }: { label: string; colors: ThemeColors; active: boolean; onSelect(): void }) {
  const swatch = cachedSwatch(colors);
  return (
    <button type="button" role="radio" aria-checked={active} className={active ? "theme-card active" : "theme-card"} onClick={onSelect}>
      <span className="theme-card-preview" style={{ background: swatch.background }} aria-hidden="true">
        <span className="theme-card-panel" style={{ background: swatch.panel, borderColor: swatch.accent }}>
          <span style={{ color: swatch.text }}>Aa</span>
          <span className="theme-card-bar" style={{ background: swatch.accent }} />
        </span>
      </span>
      <span className="theme-card-label">
        {active && <Check size={13} />}
        {label}
      </span>
    </button>
  );
}

// --- Abas -----------------------------------------------------------------------------------

const COLOR_FIELDS: ReadonlyArray<{ key: keyof ThemeColors; label: string }> = [
  { key: "accent", label: "Destaque" },
  { key: "background", label: "Fundo" },
  { key: "panel", label: "Painéis" },
  { key: "text", label: "Texto" },
];

const VISUAL_KEYS: ReadonlyArray<keyof AccountSettings> = ["theme", "customColors", "corners", "ornaments", "highContrast", "motion"];

function VisualTab({ settings }: { settings: Settings }) {
  const { account } = settings;
  const current = themeColors(account);
  const adjusted = resolveTheme(current, account.highContrast).adjusted;
  const setColor = (key: keyof ThemeColors, value: string) => updateAccount({ theme: "custom", customColors: { ...current, [key]: value } });

  return (
    <>
      <Preview />
      <Section title="Tema">
        <div className="theme-grid" role="radiogroup" aria-label="Tema">
          {THEMES.map((theme) => (
            <ThemeCard key={theme.id} label={theme.label} colors={theme.colors} active={account.theme === theme.id} onSelect={() => updateAccount({ theme: theme.id })} />
          ))}
          <ThemeCard
            label="Personalizado"
            colors={account.customColors}
            active={account.theme === "custom"}
            onSelect={() => updateAccount({ theme: "custom", customColors: account.theme === "custom" ? account.customColors : current })}
          />
        </div>
        <p className="settings-hint">Mexa em qualquer cor abaixo para criar o seu tema a partir do atual. Quando uma cor deixaria o texto difícil de ler, o brilho é ajustado sozinho.</p>
        <div className="color-grid">
          {COLOR_FIELDS.map(({ key, label }) => (
            <ColorField key={key} label={label} value={current[key]} adjusted={adjusted.includes(key)} onChange={(value) => setColor(key, value)} />
          ))}
        </div>
      </Section>

      <Section title="Estilo">
        <Field label="Cantos" hint="Arredondamento de painéis e botões.">
          <Choice label="Cantos" value={account.corners} options={[{ value: "square", label: "Retos" }, { value: "soft", label: "Suaves" }, { value: "round", label: "Redondos" }]} onChange={(corners) => updateAccount({ corners })} />
        </Field>
        <Field label="Enfeites nas molduras" hint="Losangos e brilhos dourados nos cantos dos painéis.">
          <Toggle label="Enfeites nas molduras" checked={account.ornaments} onChange={(ornaments) => updateAccount({ ornaments })} />
        </Field>
        <Field label="Alto contraste" hint="Textos secundários, linhas e painéis mais fortes.">
          <Toggle label="Alto contraste" checked={account.highContrast} onChange={(highContrast) => updateAccount({ highContrast })} />
        </Field>
        <Field label="Animações" hint="“Do sistema” segue a opção de reduzir movimento do aparelho.">
          <Choice label="Animações" value={account.motion} options={[{ value: "system", label: "Do sistema" }, { value: "reduce", label: "Reduzidas" }, { value: "full", label: "Completas" }]} onChange={(motion) => updateAccount({ motion })} />
        </Field>
      </Section>
      <ResetButton onReset={() => resetAccount(VISUAL_KEYS)} />
    </>
  );
}

function TextTab({ settings }: { settings: Settings }) {
  const { account, device } = settings;
  return (
    <>
      <Preview />
      <Section title="Fonte do texto">
        <FontPicker role="body" label="Fonte do texto" value={account.bodyFont} onChange={(bodyFont) => updateAccount({ bodyFont })} />
      </Section>
      <Section title="Fonte dos títulos">
        <FontPicker role="display" label="Fonte dos títulos" value={account.displayFont} onChange={(displayFont) => updateAccount({ displayFont })} />
      </Section>
      <Section title="Leitura">
        <Field label="Tamanho do texto" device hint="Aumenta ou diminui letras e botões juntos." labelFor="settings-text-scale">
          <Range id="settings-text-scale" value={device.textScale} min={TEXT_SCALE.min} max={TEXT_SCALE.max} step={0.05} format={percent} onChange={(textScale) => updateDevice({ textScale })} />
        </Field>
        <Field label="Peso das letras" hint="Letras mais grossas no texto corrido.">
          <Choice label="Peso das letras" value={account.textWeight} options={[{ value: "normal", label: "Normal" }, { value: "medium", label: "Médio" }, { value: "bold", label: "Forte" }]} onChange={(textWeight) => updateAccount({ textWeight })} />
        </Field>
        <Field label="Espaçamento" hint="Mais espaço entre letras, palavras e linhas (ajuda na dislexia).">
          <Choice label="Espaçamento" value={account.textSpacing} options={[{ value: "normal", label: "Normal" }, { value: "relaxed", label: "Amplo" }]} onChange={(textSpacing) => updateAccount({ textSpacing })} />
        </Field>
      </Section>
      <ResetButton
        onReset={() => {
          resetAccount(["bodyFont", "displayFont", "textWeight", "textSpacing"]);
          resetDevice(["textScale"]);
        }}
      />
    </>
  );
}

const QUALITY_HINT: Record<DeviceSettings["graphics"], string> = {
  auto: "Média no celular e no tablet, alta no computador.",
  low: "Sem sombras e com menos resolução: bem mais leve para aparelhos simples.",
  medium: "Sombras simples e resolução média.",
  high: "Sombras detalhadas e resolução máxima (pesa mais).",
};

function GameTab({ settings }: { settings: Settings }) {
  const { account, device } = settings;
  return (
    <>
      <Section title="Gráficos">
        <Field label="Qualidade" device hint={QUALITY_HINT[device.graphics]} stacked>
          <Choice label="Qualidade" value={device.graphics} options={[{ value: "auto", label: "Automática" }, { value: "low", label: "Baixa" }, { value: "medium", label: "Média" }, { value: "high", label: "Alta" }]} onChange={(graphics) => updateDevice({ graphics })} />
        </Field>
        <Field label="Desfoque atrás dos painéis" device hint="Desligue se o jogo pesar; os painéis ficam mais opacos.">
          <Toggle label="Desfoque atrás dos painéis" checked={device.blur} onChange={(blur) => updateDevice({ blur })} />
        </Field>
        <Field label="Mostrar FPS" device hint="Quadros por segundo no campo de treino.">
          <Toggle label="Mostrar FPS" checked={device.showFps} onChange={(showFps) => updateDevice({ showFps })} />
        </Field>
      </Section>
      <Section title="Câmera e combate">
        <Field label="Sensibilidade da câmera" hint="Velocidade para girar arrastando ou com a câmera travada." labelFor="settings-camera">
          <Range id="settings-camera" value={account.cameraSensitivity} min={CAMERA_SENSITIVITY.min} max={CAMERA_SENSITIVITY.max} step={0.05} format={percent} onChange={(cameraSensitivity) => updateAccount({ cameraSensitivity })} />
        </Field>
        <Field label="Nomes sobre os personagens" hint="Nome e vida flutuando sobre bonecos, criaturas e aliados.">
          <Choice label="Nomes sobre os personagens" value={account.nameplates} options={[{ value: "all", label: "Todos" }, { value: "target", label: "Só o alvo" }, { value: "none", label: "Nenhum" }]} onChange={(nameplates) => updateAccount({ nameplates })} />
        </Field>
        <Field label="Números de dano" hint="Dano, cura e erros subindo sobre quem foi atingido.">
          <Toggle label="Números de dano" checked={account.damageNumbers} onChange={(damageNumbers) => updateAccount({ damageNumbers })} />
        </Field>
      </Section>
      <ResetButton
        onReset={() => {
          resetAccount(["cameraSensitivity", "nameplates", "damageNumbers"]);
          resetDevice(["graphics", "blur", "showFps"]);
        }}
      />
    </>
  );
}

function ControlsTab({ settings }: { settings: Settings }) {
  const { device } = settings;
  return (
    <>
      <Section title="Controles na tela">
        <Field label="Analógico e botões de toque" device hint="Automático: aparecem quando você toca na tela. “Nunca” deixa só teclado e mouse." stacked>
          <Choice label="Analógico e botões de toque" value={device.touchControls} options={[{ value: "auto", label: "Automático" }, { value: "always", label: "Sempre" }, { value: "never", label: "Nunca" }]} onChange={(touchControls) => updateDevice({ touchControls })} />
        </Field>
        <Field label="Tamanho dos controles" device labelFor="settings-touch-scale">
          <Range id="settings-touch-scale" value={device.touchScale} min={TOUCH_SCALE.min} max={TOUCH_SCALE.max} step={0.05} format={percent} onChange={(touchScale) => updateDevice({ touchScale })} />
        </Field>
        <Field label="Lado do analógico" device hint="Do outro lado ficam pular e próximo alvo.">
          <Choice label="Lado do analógico" value={device.stickSide} options={[{ value: "left", label: "Esquerda" }, { value: "right", label: "Direita" }]} onChange={(stickSide) => updateDevice({ stickSide })} />
        </Field>
      </Section>
      <Section title="Teclado e mouse">
        <dl className="settings-keys">
          <div><dt>WASD / setas</dt><dd>Andar (Shift corre)</dd></div>
          <div><dt>Espaço</dt><dd>Pular</dd></div>
          <div><dt>1–9</dt><dd>Habilidades</dd></div>
          <div><dt>Q E R F</dt><dd>Atalhos de itens</dd></div>
          <div><dt>Tab</dt><dd>Próximo alvo</dd></div>
          <div><dt>I</dt><dd>Inventário</dd></div>
          <div><dt>Botão direito</dt><dd>Girar a câmera</dd></div>
          <div><dt>Ctrl</dt><dd>Travar a câmera no mouse</dd></div>
        </dl>
      </Section>
      <ResetButton onReset={() => resetDevice(["touchControls", "touchScale", "stickSide"])} />
    </>
  );
}

const SYNC_TEXT: Record<string, string> = {
  syncing: "Sincronizando...",
  synced: "Em dia com a sua conta.",
  disabled: "Desligada neste aparelho.",
};

function DataTab({ settings }: { settings: Settings }) {
  const { user } = useAuth();
  const sync = useSyncStatus();
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const download = () => {
    const blob = new Blob([exportSettings()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "configuracoes-game-rpg.json";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ tone: "ok", text: "Arquivo baixado." });
  };

  const upload = async (file: File) => {
    try {
      if (file.size > 64 * 1024) throw new Error("Arquivo grande demais para ser de configurações.");
      importSettings(await file.text());
      setMessage({ tone: "ok", text: "Configurações importadas." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Não foi possível importar." });
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <>
      <Section title="Sua conta">
        {!isSupabaseConfigured ? (
          <p className="settings-hint">As contas estão desligadas nesta versão; as configurações ficam neste aparelho.</p>
        ) : !user ? (
          <p className="settings-hint">Entre na sua conta para levar tema, fontes e opções de jogo para outros aparelhos.</p>
        ) : (
          <Field
            label="Levar para outros aparelhos"
            hint={sync.phase === "error" ? `Não foi possível sincronizar: ${sync.message}` : (SYNC_TEXT[sync.phase] ?? "")}
          >
            <Toggle label="Levar para outros aparelhos" checked={settings.device.syncAccount} onChange={(syncAccount) => updateDevice({ syncAccount })} />
          </Field>
        )}
        <p className="settings-hint">Ficam só neste aparelho: tamanho do texto, gráficos, desfoque, FPS e controles de toque. Fontes enviadas por arquivo também.</p>
      </Section>
      <Section title="Cópia de segurança">
        <div className="settings-actions">
          <button type="button" className="btn" onClick={download}>
            <Download size={15} /> Exportar
          </button>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
            <Upload size={15} /> Importar
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
        </div>
        {message && <p className={`settings-note ${message.tone}`}>{message.text}</p>}
      </Section>
      <Section title="Recomeçar">
        <div className="settings-actions">
          {confirmReset ? (
            <>
              <button
                type="button"
                className="btn btn-danger-solid"
                onClick={() => {
                  resetAccount();
                  resetDevice();
                  setConfirmReset(false);
                  setMessage({ tone: "ok", text: "Tudo voltou ao padrão." });
                }}
              >
                Sim, restaurar tudo
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}>
              <RotateCcw size={15} /> Restaurar tudo ao padrão
            </button>
          )}
        </div>
      </Section>
    </>
  );
}

// --- Janela ---------------------------------------------------------------------------------

export default function SettingsDialog({ onClose }: { onClose(): void }) {
  const settings = useSettings();
  const [tab, setTab] = useState<TabId>(readTab);
  const dialog = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<TabId, HTMLButtonElement>());

  useEffect(() => {
    try {
      sessionStorage.setItem(TAB_KEY, tab);
    } catch {
      // sem sessionStorage: abre sempre na primeira aba
    }
  }, [tab]);

  // Foco: entra na aba atual e volta para onde estava ao fechar.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    tabRefs.current.get(readTab())?.focus({ preventScroll: true });
    return () => previous?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Atalhos do jogo (andar, pular, Tab de alvo) não disparam com a janela aberta.
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onTabKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((item) => item.id === tab);
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    else return;
    event.preventDefault();
    const id = TABS[next]?.id;
    if (!id) return;
    setTab(id);
    tabRefs.current.get(id)?.focus();
  };

  const syncing = settings.device.syncAccount;
  return createPortal(
    <div
      className="settings-backdrop"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={dialog} className="settings-dialog frame" role="dialog" aria-modal="true" aria-labelledby="settings-title" onKeyDown={onKeyDown}>
        <header className="settings-head">
          <div>
            <p className="eyebrow">Do seu jeito</p>
            <h2 id="settings-title">Configurações</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Fechar configurações" onClick={onClose}>
            <X size={19} />
          </button>
        </header>

        <div className="settings-tabs" role="tablist" aria-label="Seções" onKeyDown={onTabKey}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              ref={(element) => {
                if (element) tabRefs.current.set(id, element);
                else tabRefs.current.delete(id);
              }}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={tab === id}
              aria-controls="settings-panel"
              tabIndex={tab === id ? 0 : -1}
              className={tab === id ? "settings-tab active" : "settings-tab"}
              onClick={() => setTab(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="settings-body" role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${tab}`} tabIndex={-1}>
          {tab === "visual" && <VisualTab settings={settings} />}
          {tab === "text" && <TextTab settings={settings} />}
          {tab === "game" && <GameTab settings={settings} />}
          {tab === "controls" && <ControlsTab settings={settings} />}
          {tab === "data" && <DataTab settings={settings} />}
        </div>

        <footer className="settings-foot">
          <p className="settings-hint">Vale na hora e fica salvo{syncing ? "; com conta, vai junto para outros aparelhos" : " neste aparelho"}.</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Pronto
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

