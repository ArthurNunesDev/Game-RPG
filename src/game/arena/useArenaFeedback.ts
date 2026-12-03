// Retorno visual do campo de treino: números flutuantes, registro de combate, aviso curto
// acima da barra de ações e a faixa central ("Seu turno!", vitória...).

import { useCallback, useEffect, useRef, useState } from "react";
import { newId } from "../sheet";
import type { LogEntry } from "./fighters";
import type { FloatingText } from "./types";

const FLOATING_MS = 1300;
const BANNER_MS = 2600;
const LOG_LIMIT = 40;

export function useArenaFeedback() {
  const [floating, setFloating] = useState<FloatingText[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [message, setMessage] = useState("");
  const [banner, setBanner] = useState<string | null>(null);
  const bannerTimer = useRef(0);

  const addFloating = useCallback((text: string, tone: FloatingText["tone"], position: readonly [number, number, number]) => {
    const id = newId("ft");
    // Pequeno desvio lateral para números seguidos não se sobreporem.
    setFloating((current) => [...current, { id, text, tone, position: [position[0] + (Math.random() - 0.5) * 0.6, position[1], position[2]] }]);
    window.setTimeout(() => setFloating((current) => current.filter((f) => f.id !== id)), FLOATING_MS);
  }, []);

  const addLog = useCallback((text: string, tone: LogEntry["tone"]) => {
    setLog((current) => [{ id: newId("log"), text, tone }, ...current].slice(0, LOG_LIMIT));
  }, []);

  const clearLog = useCallback(() => setLog([]), []);

  const showBanner = useCallback((text: string) => {
    window.clearTimeout(bannerTimer.current);
    setBanner(text);
    bannerTimer.current = window.setTimeout(() => setBanner(null), BANNER_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(bannerTimer.current), []);

  return { floating, log, clearLog, addFloating, addLog, message, setMessage, banner, showBanner };
}

export type ArenaFeedback = ReturnType<typeof useArenaFeedback>;
