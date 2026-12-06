// Aplica as configurações na página: variáveis de CSS no <html>, classes de preferência,
// carregamento das fontes e a cor da barra do navegador. Também guarda um resumo para a tela
// estática do index.html já nascer com as cores escolhidas.

import { useSyncExternalStore } from "react";
import type { FontRole } from "./fontFiles";
import { ensureFontFile, fontStack, isFontInstalled, loadGoogleFont } from "./fonts";
import { BODY_FONTS, DISPLAY_FONTS, findFontPreset, fontKey, themeColors, type FontChoice, type Settings, type TextWeight } from "./model";
import { resolveTheme } from "./theme";

export const BOOT_KEY = "game-rpg:boot";

const TEXT_WEIGHT: Record<TextWeight, string> = { normal: "400", medium: "500", bold: "600" };
const RADIUS = { square: ["3px", "2px"], soft: ["10px", "7px"], round: ["16px", "12px"] } as const;

// --- Estado das fontes (para a tela de configurações mostrar "carregando" / "não encontrada") ---

export type FontState = "ready" | "loading" | "missing" | "file-missing";

interface FontStatus {
  readonly key: string;
  readonly state: FontState;
}

let fontStatus: Readonly<Record<FontRole, FontStatus>> = {
  body: { key: "", state: "ready" },
  display: { key: "", state: "ready" },
};
const fontListeners = new Set<() => void>();

function setFontStatus(role: FontRole, status: FontStatus): void {
  if (fontStatus[role].key === status.key && fontStatus[role].state === status.state) return;
  fontStatus = { ...fontStatus, [role]: status };
  for (const listener of fontListeners) listener();
}

export function useFontStatus(): Readonly<Record<FontRole, FontStatus>> {
  return useSyncExternalStore(
    (listener) => {
      fontListeners.add(listener);
      return () => fontListeners.delete(listener);
    },
    () => fontStatus,
    () => fontStatus,
  );
}

/** Fonte de título com um peso só: os títulos não ganham negrito falso. */
function setDisplayWeights(single: boolean): void {
  const root = document.documentElement;
  root.style.setProperty("--display-weight", single ? "400" : "600");
  root.style.setProperty("--display-weight-bold", single ? "400" : "700");
}

async function loadFont(role: FontRole, choice: FontChoice): Promise<{ state: FontState; single: boolean }> {
  switch (choice.source) {
    case "bundled":
    case "system":
    case "inherit":
      return { state: "ready", single: false };
    case "local":
      return { state: isFontInstalled(choice.family) ? "ready" : "missing", single: false };
    case "file":
      try {
        return { state: (await ensureFontFile(role)) ? "ready" : "file-missing", single: false };
      } catch {
        return { state: "missing", single: false };
      }
    case "google": {
      const preset = findFontPreset(role === "body" ? BODY_FONTS : DISPLAY_FONTS, choice);
      const result = await loadGoogleFont(choice.family, preset?.weights);
      if (result.ok) return { state: "ready", single: result.weights === null };
      // Sem internet ou nome fora do Google Fonts: talvez esteja instalada no aparelho.
      return { state: isFontInstalled(choice.family) ? "ready" : "missing", single: false };
    }
  }
}

function syncFont(role: FontRole, choice: FontChoice, force = false): void {
  const key = fontKey(choice);
  if (fontStatus[role].key === key && !force) return;
  setFontStatus(role, { key, state: "loading" });
  if (role === "display") setDisplayWeights(false);
  void loadFont(role, choice).then(({ state, single }) => {
    if (fontStatus[role].key !== key) return; // a escolha mudou enquanto carregava
    setFontStatus(role, { key, state });
    if (role === "display") setDisplayWeights(single && state === "ready");
  });
}

/** Tenta carregar de novo as fontes escolhidas (ex.: a internet voltou ou o arquivo foi trocado). */
export function retryFonts(settings: Settings): void {
  syncFont("body", settings.account.bodyFont, true);
  syncFont("display", settings.account.displayFont, true);
}

// --- Aplicação ------------------------------------------------------------------------------

export function applySettings(settings: Settings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const { account, device } = settings;
  const theme = resolveTheme(themeColors(account), account.highContrast);
  for (const [name, value] of Object.entries(theme.variables)) root.style.setProperty(name, value);
  // Sem desfoque, os painéis ficam mais opacos para o texto não brigar com o que está atrás.
  if (!device.blur) root.style.setProperty("--surface-alpha", "0.95");

  const [radius, radiusSmall] = RADIUS[account.corners];
  const relaxed = account.textSpacing === "relaxed";
  const values: Record<string, string> = {
    "--text-scale": String(device.textScale),
    "--text-weight": TEXT_WEIGHT[account.textWeight],
    "--text-leading": relaxed ? "1.72" : "1.5",
    "--text-tracking": relaxed ? "0.025em" : "normal",
    "--text-word-spacing": relaxed ? "0.1em" : "normal",
    "--radius": radius,
    "--radius-sm": radiusSmall,
    "--touch-scale": String(device.touchScale),
    "--font-body": fontStack(account.bodyFont, "body"),
    "--font-display": fontStack(account.displayFont, "display"),
  };
  for (const [name, value] of Object.entries(values)) root.style.setProperty(name, value);

  root.classList.toggle("no-ornaments", !account.ornaments);
  root.classList.toggle("no-blur", !device.blur);
  root.classList.toggle("contrast-high", account.highContrast);
  root.classList.toggle("motion-reduce", account.motion === "reduce");
  root.classList.toggle("motion-full", account.motion === "full");
  root.classList.toggle("text-relaxed", relaxed);

  syncFont("body", account.bodyFont);
  syncFont("display", account.displayFont);

  const night = theme.variables["--night"] ?? "#07080d";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night);
  try {
    localStorage.setItem(
      BOOT_KEY,
      JSON.stringify({
        night,
        glow: theme.variables["--glow-boot"],
        gold: theme.variables["--gold"],
        reduce: account.motion === "reduce",
      }),
    );
  } catch {
    // Sem armazenamento: a tela estática usa as cores padrão.
  }
}
