import { useCallback, useEffect, useRef, useState } from "react";

const LIMIT = 80;
/** Mudanças em sequência rápida (ex.: arrastar slider/cor) viram um passo só no histórico. */
const COALESCE_MS = 450;

interface History<T> {
  readonly past: T[];
  readonly present: T;
  readonly future: T[];
}

export interface HistoryApi<T> {
  readonly value: T;
  set(next: T | ((current: T) => T)): void;
  /** Substitui o estado sem gerar passo de desfazer (ex.: carregar do banco). */
  reset(next: T): void;
  undo(): void;
  redo(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export function useHistory<T>(initial: T): HistoryApi<T> {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });
  const lastChange = useRef(0);

  const set = useCallback((next: T | ((current: T) => T)) => {
    setHistory((current) => {
      const value = typeof next === "function" ? (next as (c: T) => T)(current.present) : next;
      if (Object.is(value, current.present)) return current;
      const now = performance.now();
      const coalesce = now - lastChange.current < COALESCE_MS && current.past.length > 0;
      lastChange.current = now;
      const past = coalesce ? current.past : [...current.past, current.present].slice(-LIMIT);
      return { past, present: value, future: [] };
    });
  }, []);

  const reset = useCallback((next: T) => {
    lastChange.current = 0;
    setHistory({ past: [], present: next, future: [] });
  }, []);

  const undo = useCallback(() => {
    lastChange.current = 0;
    setHistory((current) => {
      const previous = current.past[current.past.length - 1];
      if (previous === undefined) return current;
      return { past: current.past.slice(0, -1), present: previous, future: [current.present, ...current.future] };
    });
  }, []);

  const redo = useCallback(() => {
    lastChange.current = 0;
    setHistory((current) => {
      const [next, ...future] = current.future;
      if (next === undefined) return current;
      return { past: [...current.past, current.present], present: next, future };
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName) && (target as HTMLInputElement).type === "text") return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  return {
    value: history.present,
    set,
    reset,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
