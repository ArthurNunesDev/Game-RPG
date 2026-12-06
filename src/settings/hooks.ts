// Ganchos para o resto do jogo ler as configurações já resolvidas (qualidade gráfica efetiva,
// movimento reduzido).

import { useMemo } from "react";
import { useMediaQuery } from "../app/useViewport";
import { themeColors, type GraphicsQuality } from "./model";
import { useSettings } from "./store";
import { resolveTheme } from "./theme";

export type ResolvedQuality = "low" | "medium" | "high";

const COARSE_POINTER = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

export interface GraphicsChoice {
  /** O que a pessoa escolheu (auto mantém o comportamento original de cada cena). */
  readonly setting: GraphicsQuality;
  /** Qualidade efetiva: auto vira média no toque e alta no computador. */
  readonly resolved: ResolvedQuality;
}

export function useGraphics(): GraphicsChoice {
  const setting = useSettings().device.graphics;
  return { setting, resolved: setting === "auto" ? (COARSE_POINTER ? "medium" : "high") : setting };
}

/** Densidade de pixels por qualidade; `auto` devolve o padrão da cena. */
export function pixelRatio(graphics: GraphicsChoice, fallback: [number, number]): [number, number] {
  if (graphics.setting === "auto") return fallback;
  switch (graphics.resolved) {
    case "low":
      return [1, 1];
    case "medium":
      return [1, 1.5];
    case "high":
      return fallback[1] >= 1.75 ? fallback : [1, 1.75];
  }
}

export function useReducedMotion(): boolean {
  const motion = useSettings().account.motion;
  const system = useMediaQuery("(prefers-reduced-motion: reduce)");
  return motion === "reduce" || (motion === "system" && system);
}

/** Uma cor do tema atual (ex.: o fundo da cena 3D do menu acompanha o fundo escolhido). */
export function useThemeColor(name: "--night"): string {
  const { account } = useSettings();
  return useMemo(() => resolveTheme(themeColors(account), account.highContrast).variables[name] ?? "#07080d", [account]);
}
