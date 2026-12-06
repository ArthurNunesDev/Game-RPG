// Controles de toque do campo de treino: analógico (andar e, na borda, correr), pular e trocar de alvo.

import { ChevronsUp, Crosshair } from "lucide-react";
import { useEffect, useRef, type MutableRefObject } from "react";
import { STICK_DEADZONE, STICK_RUN, type StickInput } from "./types";

/** Quanto do raio da base o pino percorre (o resto é a borda). */
const KNOB_TRAVEL = 0.36;

/**
 * Analógico fixo no canto. Os eventos são nativos e não sobem para o documento: o OrbitControls
 * escuta movimentos de ponteiro no documento inteiro e giraria a câmera com o dedo do analógico.
 */
export function TouchStick({ stick }: { stick: MutableRefObject<StickInput> }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const base = baseRef.current;
    const knob = knobRef.current;
    if (!base || !knob) return undefined;
    const input = stick.current;
    let pointerId: number | null = null;
    let centerX = 0;
    let centerY = 0;
    let radius = 1;

    const apply = (clientX: number, clientY: number) => {
      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const length = Math.hypot(dx, dy);
      if (length > radius) {
        dx = (dx / length) * radius;
        dy = (dy / length) * radius;
      }
      const magnitude = Math.min(1, length / radius);
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      if (magnitude < STICK_DEADZONE) {
        input.x = 0;
        input.y = 0;
      } else {
        input.x = dx / radius;
        input.y = -dy / radius;
      }
      base.classList.toggle("running", magnitude >= STICK_RUN);
    };

    const release = () => {
      pointerId = null;
      input.x = 0;
      input.y = 0;
      knob.style.transform = "";
      base.classList.remove("active", "running");
      base.style.bottom = "";
    };

    const down = (event: PointerEvent) => {
      if (pointerId !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
      event.preventDefault();
      event.stopPropagation();
      pointerId = event.pointerId;
      // Congela a posição durante o gesto: a faixa de baixo do HUD muda de altura (condições,
      // turno) e a base não pode fugir do dedo.
      base.style.bottom = getComputedStyle(base).bottom;
      const rect = base.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
      radius = Math.max(1, rect.width * KNOB_TRAVEL);
      base.classList.add("active");
      try {
        base.setPointerCapture(event.pointerId);
      } catch {
        // Sem captura o gesto ainda funciona enquanto o dedo estiver sobre a base.
      }
      apply(event.clientX, event.clientY);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      event.stopPropagation();
      apply(event.clientX, event.clientY);
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      event.stopPropagation();
      release();
    };

    base.addEventListener("pointerdown", down);
    base.addEventListener("pointermove", move);
    base.addEventListener("pointerup", up);
    base.addEventListener("pointercancel", up);
    base.addEventListener("lostpointercapture", up);
    window.addEventListener("blur", release);
    return () => {
      base.removeEventListener("pointerdown", down);
      base.removeEventListener("pointermove", move);
      base.removeEventListener("pointerup", up);
      base.removeEventListener("pointercancel", up);
      base.removeEventListener("lostpointercapture", up);
      window.removeEventListener("blur", release);
      release();
    };
  }, [stick]);

  return (
    <div ref={baseRef} className="touch-stick" aria-hidden="true">
      <span ref={knobRef} className="touch-stick-knob" />
    </div>
  );
}

/** Botões do polegar direito: pular e passar para o próximo alvo. */
export function TouchActions({ onJump, onCycleTarget }: { onJump(): void; onCycleTarget(): void }) {
  return (
    <div className="touch-actions">
      <button type="button" className="touch-btn touch-target" aria-label="Próximo alvo" onClick={onCycleTarget}>
        <Crosshair size={20} />
      </button>
      <button
        type="button"
        className="touch-btn touch-jump"
        aria-label="Pular"
        // Pula no toque (sem esperar soltar); pelo teclado, o clique sem ponteiro (detail 0).
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return;
          event.preventDefault();
          onJump();
        }}
        onClick={(event) => {
          if (event.detail === 0) onJump();
        }}
      >
        <ChevronsUp size={28} />
      </button>
    </div>
  );
}
