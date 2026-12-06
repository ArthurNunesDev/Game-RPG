// Teclado e trava de câmera do campo de treino. As teclas de movimento ficam num Set lido a cada
// quadro pela cena (junto com o analógico de toque); os atalhos chamam os handlers mais recentes
// (sem refazer os listeners).

import { useCallback, useEffect, useRef, useState } from "react";
import type { StickInput } from "./types";

const ABILITY_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"];
const ITEM_KEYS = ["KeyQ", "KeyE", "KeyR", "KeyF"];
const PREVENT_DEFAULT = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"]);

export interface ArenaInputHandlers {
  ability(slot: number): void;
  item(slot: number): void;
  endTurn(): void;
  toggleInventory(): void;
  jump(): void;
  cycleTarget(): void;
  escape(): void;
  /** Mensagem curta para o jogador (ex.: navegador recusou travar a câmera). */
  notify(text: string): void;
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return !!target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
}

const arenaCanvas = () => document.querySelector<HTMLCanvasElement>(".arena canvas");

export function useArenaInput(handlers: ArenaInputHandlers) {
  const keys = useRef(new Set<string>());
  // Escrito pelo analógico da tela (TouchStick) e lido pela cena a cada quadro.
  const stick = useRef<StickInput>({ x: 0, y: 0 });
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const [cameraLocked, setCameraLocked] = useState(false);

  // Trava de câmera (Ctrl): pointer lock no canvas. O navegador solta sozinho com Esc.
  const setPointerLock = useCallback((lock: boolean) => {
    const canvas = arenaCanvas();
    if (!canvas) return;
    if (!lock) {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      return;
    }
    if (document.pointerLockElement === canvas) return;
    try {
      // Chrome devolve Promise; Firefox/Safari, undefined.
      const result: unknown = canvas.requestPointerLock();
      if (result instanceof Promise) result.catch(() => handlersRef.current.notify("O navegador recusou travar a câmera. Clique na tela e tente de novo."));
    } catch {
      handlersRef.current.notify("O navegador recusou travar a câmera.");
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      const canvas = arenaCanvas();
      setCameraLocked(canvas !== null && document.pointerLockElement === canvas);
    };
    const fail = () => handlersRef.current.notify("Não foi possível travar a câmera agora. Tente de novo em instantes.");
    document.addEventListener("pointerlockchange", sync);
    document.addEventListener("pointerlockerror", fail);
    return () => {
      document.removeEventListener("pointerlockchange", sync);
      document.removeEventListener("pointerlockerror", fail);
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);

  useEffect(() => {
    const pressed = keys.current;
    const down = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (PREVENT_DEFAULT.has(event.code)) event.preventDefault();
      pressed.add(event.code);
      if (event.repeat) return;
      const on = handlersRef.current;
      if (event.code === "Enter" || event.code === "NumpadEnter") {
        // Num botão focado o Enter já vira clique; não passa a vez duas vezes.
        if ((event.target as HTMLElement | null)?.tagName !== "BUTTON") on.endTurn();
        return;
      }
      if (event.code === "ControlLeft" || event.code === "ControlRight") {
        const canvas = arenaCanvas();
        setPointerLock(!(canvas && document.pointerLockElement === canvas));
        return;
      }
      const slot = ABILITY_KEYS.indexOf(event.code);
      if (slot >= 0) on.ability(slot);
      const itemSlot = ITEM_KEYS.indexOf(event.code);
      if (itemSlot >= 0) on.item(itemSlot);
      if (event.code === "KeyI" || event.code === "KeyB") {
        // Inventário precisa do cursor: solta a trava ao abrir.
        setPointerLock(false);
        on.toggleInventory();
      }
      if (event.code === "Space") on.jump();
      if (event.code === "Tab") on.cycleTarget();
      if (event.code === "Escape") on.escape();
    };
    const up = (event: KeyboardEvent) => pressed.delete(event.code);
    const blur = () => pressed.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [setPointerLock]);

  return { keys, stick, cameraLocked, setPointerLock };
}
