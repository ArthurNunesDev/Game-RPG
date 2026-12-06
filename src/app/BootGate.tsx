import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../contexts/AuthContext";
import { errorMessage } from "../lib/supabase";
import { BootScreen } from "./LoadingScreen";

const MIN_BOOT_MS = 1400;
const LEAVE_MS = 700;

type Phase = "loading" | "leaving" | "done";

/**
 * Segura o app atrás da tela de carregamento até: motor 3D baixado, assets decodificados,
 * fontes prontas e sessão do Supabase resolvida.
 */
export function BootGate({ children }: { children: ReactNode }) {
  const { loading: authLoading } = useAuth();
  const [engineReady, setEngineReady] = useState(false);
  const [assetProgress, setAssetProgress] = useState(0);
  const [assetsReady, setAssetsReady] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // A tela estática do index.html cobre o intervalo até o React montar.
    document.getElementById("static-boot")?.remove();
    const timer = window.setTimeout(() => setMinElapsed(true), MIN_BOOT_MS);
    void document.fonts.ready.then(() => setFontsReady(true));
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setError("");
    import("../game/preload")
      .then((module) => {
        if (!active) return undefined;
        setEngineReady(true);
        return module.preloadGameAssets((fraction) => active && setAssetProgress(fraction));
      })
      .then(() => active && setAssetsReady(true))
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, "Não foi possível carregar o jogo. Verifique sua conexão."));
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const ready = engineReady && assetsReady && fontsReady && !authLoading && minElapsed;

  // Dois efeitos separados: se o temporizador ficasse no mesmo efeito que muda a fase, a troca
  // para "leaving" refaria o efeito, cancelaria o temporizador e a tela nunca sairia da árvore.
  useEffect(() => {
    if (ready && phase === "loading") setPhase("leaving");
  }, [ready, phase]);

  useEffect(() => {
    if (phase !== "leaving") return undefined;
    const timer = window.setTimeout(() => setPhase("done"), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const progress = (engineReady ? 0.15 : 0.05) + assetProgress * 0.75 + (fontsReady ? 0.05 : 0) + (authLoading ? 0 : 0.05);
  const status = !engineReady
    ? "Preparando o motor..."
    : !assetsReady
      ? "Forjando heróis..."
      : authLoading
        ? "Consultando os arquivos do reino..."
        : "Acendendo a fogueira...";

  return (
    <>
      {phase !== "loading" && children}
      {phase !== "done" && (
        <BootScreen progress={ready ? 1 : progress} status={status} leaving={phase === "leaving"} error={error} onRetry={retry} />
      )}
    </>
  );
}
