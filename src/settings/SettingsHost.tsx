// A tela de configurações abre por cima de qualquer tela pelo endereço #configuracoes: o botão
// voltar (ou o gesto de voltar do celular) fecha, e a tela de baixo continua montada (o campo de
// treino não perde a luta).
//
// Abrir/fechar segue o endereço real (window.location), não o estado do roteador: o roteador
// atualiza a localização numa transição do React, que pode atrasar bastante com o 3D ocupando o
// processador; a janela tem de responder ao toque na hora.

import { Suspense, lazy, useCallback, useEffect, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const loadDialog = () => import("./SettingsDialog");
const SettingsDialog = lazy(loadDialog);

export const SETTINGS_HASH = "#configuracoes";

/** Abrimos nós (há uma entrada a mais no histórico para voltar) ou chegaram pelo endereço. */
let openedHere = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  window.addEventListener("hashchange", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
    window.removeEventListener("hashchange", listener);
  };
}

const isOpen = () => typeof window !== "undefined" && window.location.hash === SETTINGS_HASH;

export function useOpenSettings(): () => void {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  return useCallback(() => {
    if (isOpen()) return;
    openedHere = true;
    navigate({ pathname, search: window.location.search, hash: SETTINGS_HASH }, { state });
    notify();
  }, [navigate, pathname, state]);
}

export function SettingsHost() {
  const open = useSyncExternalStore(subscribe, isOpen, () => false);
  const navigate = useNavigate();
  const { pathname, state } = useLocation();

  useEffect(() => {
    if (!open) openedHere = false;
  }, [open]);

  // Baixa o código da janela depois que o jogo abriu, para ela aparecer na hora do toque.
  useEffect(() => {
    const timer = window.setTimeout(() => void loadDialog().catch(() => undefined), 4000);
    return () => window.clearTimeout(timer);
  }, []);

  const close = useCallback(() => {
    if (!isOpen()) return;
    if (openedHere) {
      openedHere = false;
      navigate(-1);
    } else {
      navigate({ pathname, search: window.location.search, hash: "" }, { replace: true, state });
      notify();
    }
  }, [navigate, pathname, state]);

  if (!open) return null;
  return (
    <Suspense fallback={<div className="settings-backdrop" aria-busy="true" />}>
      <SettingsDialog onClose={close} />
    </Suspense>
  );
}
