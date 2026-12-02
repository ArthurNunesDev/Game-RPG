import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useNavigate, useHref } from "react-router-dom";
import { TransitionScreen } from "./LoadingScreen";

const COVER_MS = 380;
const MIN_HOLD_MS = 420;
const REVEAL_MS = 520;
/** Se uma tela travar o carregamento, revela mesmo assim depois disso. */
const MAX_HOLD_MS = 10_000;

type Phase = "idle" | "in" | "hold" | "out";

interface GoOptions {
  readonly replace?: boolean;
  /** Texto da cortina (ex.: "Abrindo o criador"). */
  readonly label?: string;
}

interface TransitionContextValue {
  go(to: string, options?: GoOptions): void;
  setHold(key: string, active: boolean): void;
}

const TransitionContext = createContext<TransitionContextValue | null>(null);

export function TransitionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("idle");
  const [label, setLabel] = useState("");
  const [holdCount, setHoldCount] = useState(0);
  const holds = useRef(new Set<string>());
  const holdStartedAt = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  phaseRef.current = phase;

  const go = useCallback(
    (to: string, options: GoOptions = {}) => {
      if (phaseRef.current !== "idle") return;
      setLabel(options.label ?? "Carregando");
      setPhase("in");
      window.setTimeout(() => {
        navigate(to, { replace: options.replace ?? false });
        holdStartedAt.current = performance.now();
        setPhase("hold");
      }, COVER_MS);
    },
    [navigate],
  );

  const setHold = useCallback((key: string, active: boolean) => {
    const had = holds.current.has(key);
    if (active === had) return;
    if (active) holds.current.add(key);
    else holds.current.delete(key);
    setHoldCount(holds.current.size);
  }, []);

  useEffect(() => {
    if (phase !== "hold") return undefined;
    const elapsed = performance.now() - holdStartedAt.current;
    const wait = holdCount === 0 ? Math.max(0, MIN_HOLD_MS - elapsed) : Math.max(0, MAX_HOLD_MS - elapsed);
    const timer = window.setTimeout(() => setPhase("out"), wait);
    return () => window.clearTimeout(timer);
  }, [phase, holdCount]);

  useEffect(() => {
    if (phase !== "out") return undefined;
    const timer = window.setTimeout(() => setPhase("idle"), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const value = useMemo(() => ({ go, setHold }), [go, setHold]);

  return (
    <TransitionContext.Provider value={value}>
      {children}
      {phase !== "idle" && <TransitionScreen phase={phase} label={label} />}
    </TransitionContext.Provider>
  );
}

function useTransitionContext(): TransitionContextValue {
  const context = useContext(TransitionContext);
  if (!context) throw new Error("Use dentro de TransitionProvider.");
  return context;
}

/** Navegação com cortina de transição. */
export function useGo(): TransitionContextValue["go"] {
  return useTransitionContext().go;
}

/** Mantém a cortina fechada enquanto `active` for true (ex.: dados da tela carregando). */
export function useTransitionHold(active: boolean): void {
  const { setHold } = useTransitionContext();
  const key = useId();
  useEffect(() => {
    setHold(key, active);
    return () => setHold(key, false);
  }, [key, active, setHold]);
}

interface TransitionLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  readonly to: string;
  readonly label?: string;
  readonly replace?: boolean;
}

/** Link com cortina; mantém href real para abrir em nova aba e acessibilidade. */
export function TransitionLink({ to, label, replace, onClick, children, ...rest }: TransitionLinkProps) {
  const go = useGo();
  const href = useHref(to);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(to, { ...(label ? { label } : {}), ...(replace ? { replace } : {}) });
  };
  return (
    <a href={href} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
