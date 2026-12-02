import { useEffect, useState } from "react";
import { Emblem } from "../components/Emblem";
import { GAME_SUBTITLE, GAME_TITLE, LOADING_TIPS } from "../config";

function useRotatingTip(intervalMs = 4200): string {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * LOADING_TIPS.length));
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % LOADING_TIPS.length), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return LOADING_TIPS[index] ?? "";
}

interface BootScreenProps {
  /** 0 a 1. */
  readonly progress: number;
  readonly status: string;
  readonly leaving: boolean;
  readonly error?: string;
  readonly onRetry?: () => void;
}

/** Tela de carregamento inicial (cobre o app até os assets 3D estarem prontos). */
export function BootScreen({ progress, status, leaving, error, onRetry }: BootScreenProps) {
  const tip = useRotatingTip();
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className={`boot-screen ${leaving ? "is-leaving" : ""}`} role="status" aria-live="polite">
      <div className="boot-vignette" aria-hidden="true" />
      <div className="boot-center">
        <Emblem size={96} spinning className="boot-emblem" />
        <h1 className="boot-title">{GAME_TITLE}</h1>
        <p className="boot-subtitle">{GAME_SUBTITLE}</p>
      </div>

      <div className="boot-footer">
        {error ? (
          <div className="boot-error">
            <p>{error}</p>
            {onRetry && (
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                Tentar novamente
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="progress" aria-label={`Carregando ${percent}%`}>
              <div className="progress-fill" style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
            <div className="boot-status">
              <span>{status}</span>
              <span className="tabular">{percent}%</span>
            </div>
            <p className="boot-tip">
              <span className="eyebrow">Dica</span> {tip}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

interface TransitionScreenProps {
  readonly phase: "in" | "hold" | "out";
  readonly label: string;
}

/** Cortina exibida entre telas. */
export function TransitionScreen({ phase, label }: TransitionScreenProps) {
  const tip = useRotatingTip(3600);
  return (
    <div className={`transition-screen phase-${phase}`} aria-hidden={phase === "out"}>
      <div className="transition-center">
        <Emblem size={56} spinning />
        <p className="transition-label">{label}</p>
        <p className="transition-tip">{tip}</p>
      </div>
    </div>
  );
}

/** Indicador inline, para estados de carregamento dentro de uma tela. */
export function InlineLoader({ label = "Carregando..." }: { label?: string }) {
  return (
    <div className="inline-loader" role="status">
      <Emblem size={36} spinning />
      <span>{label}</span>
    </div>
  );
}
