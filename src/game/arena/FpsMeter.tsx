import { useEffect, useRef } from "react";

/** Quadros por segundo (configurações → Mostrar FPS); conta os quadros do navegador. */
export function FpsMeter() {
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frames = 0;
    let since = performance.now();
    let handle = 0;
    const tick = (now: number) => {
      frames += 1;
      if (now - since >= 500) {
        if (label.current) label.current.textContent = `${Math.round((frames * 1000) / (now - since))} FPS`;
        frames = 0;
        since = now;
      }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, []);
  return (
    <span ref={label} className="fps-meter" aria-hidden="true">
      -- FPS
    </span>
  );
}
