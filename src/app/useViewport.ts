// Ganchos de tela: media queries, modo de toque e tela cheia.

import { useCallback, useEffect, useState } from "react";

/** Consulta pontual (segura fora do navegador). */
export function matchesMedia(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

/** Acompanha uma media query (muda ao girar o aparelho ou redimensionar a janela). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => matchesMedia(query));
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/**
 * Se o jogador está usando toque. Começa pelo tipo de ponteiro do aparelho e passa a seguir o
 * último uso real: notebook com tela de toque alterna entre dedo e mouse.
 */
export function useTouchMode(): boolean {
  const [touch, setTouch] = useState(() => matchesMedia("(pointer: coarse)"));
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") setTouch(true);
      else if (event.pointerType === "mouse") setTouch(false);
    };
    window.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", onPointer, { capture: true });
  }, []);
  return touch;
}

/** Tela cheia do documento, onde o navegador permite (no iPhone o Safari não permite). */
export function useFullscreen() {
  const supported = typeof document !== "undefined" && document.fullscreenEnabled === true;
  const [active, setActive] = useState(() => supported && document.fullscreenElement !== null);

  useEffect(() => {
    if (!supported) return undefined;
    const sync = () => setActive(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [supported]);

  const toggle = useCallback(() => {
    if (!supported) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
  }, [supported]);

  return { supported, active, toggle };
}
