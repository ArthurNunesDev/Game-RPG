// A tela de configurações abre por cima de qualquer tela pelo endereço #configuracoes: o botão
// voltar (ou o gesto de voltar do celular) fecha, e a tela de baixo continua montada (o campo de
// treino não perde a luta).

import { Suspense, lazy, useCallback, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const SettingsDialog = lazy(() => import("./SettingsDialog"));

export const SETTINGS_HASH = "#configuracoes";

/** Abrimos nós (há uma entrada a mais no histórico para voltar) ou chegaram pelo endereço. */
let openedHere = false;

export function useOpenSettings(): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname, search, hash, state } = location;
  return useCallback(() => {
    if (hash === SETTINGS_HASH) return;
    openedHere = true;
    navigate({ pathname, search, hash: SETTINGS_HASH }, { state });
  }, [navigate, pathname, search, hash, state]);
}

export function SettingsHost() {
  const location = useLocation();
  const navigate = useNavigate();
  const open = location.hash === SETTINGS_HASH;
  const { pathname, search, state } = location;

  useEffect(() => {
    if (!open) openedHere = false;
  }, [open]);

  const close = useCallback(() => {
    if (openedHere) {
      openedHere = false;
      navigate(-1);
    } else {
      navigate({ pathname, search, hash: "" }, { replace: true, state });
    }
  }, [navigate, pathname, search, state]);

  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <SettingsDialog onClose={close} />
    </Suspense>
  );
}
