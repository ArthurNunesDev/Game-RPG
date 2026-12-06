// A tela de configurações abre por cima de qualquer tela pelo endereço #configuracoes: o botão
// voltar (ou o gesto de voltar do celular) fecha, e a tela de baixo continua montada (o campo de
// treino não perde a luta).
//
// Abrir/fechar segue o endereço real (window.location), não o estado do roteador: o roteador
// atualiza a localização numa transição do React, que pode atrasar bastante com o 3D ocupando o
// processador; a janela tem de responder ao toque na hora.

import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentType } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// O código da janela vem num arquivo à parte. Sem Suspense de propósito: a nova tentativa de um
// Suspense roda com prioridade baixa e pode ficar esperando enquanto o 3D ocupa o processador; um
// setState comum quando o arquivo chega desenha na hora.
type DialogComponent = ComponentType<{ onClose(): void }>;
let loadedDialog: DialogComponent | null = null;
let loadingDialog: Promise<DialogComponent> | null = null;

function loadDialog(): Promise<DialogComponent> {
  loadingDialog ??= import("./SettingsDialog").then(
    (module) => (loadedDialog = module.default),
    (error: unknown) => {
      loadingDialog = null;
      throw error;
    },
  );
  return loadingDialog;
}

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
  const [Dialog, setDialog] = useState<DialogComponent | null>(() => loadedDialog);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Já baixado (pré-carregado depois da abertura do jogo): desenha direto.
  const Current = Dialog ?? loadedDialog;

  useEffect(() => {
    if (!open || Current) return undefined;
    let active = true;
    setFailed(false);
    loadDialog()
      .then((component) => active && setDialog(() => component))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [open, Current, attempt]);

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
  if (Current) return <Current onClose={close} />;
  return (
    <div className="settings-backdrop" aria-busy={!failed}>
      {failed && (
        <div className="modal frame" role="alertdialog" aria-modal="true" aria-labelledby="settings-failed">
          <h2 id="settings-failed">Configurações</h2>
          <p className="muted">Não foi possível abrir agora. Verifique a conexão e tente de novo.</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={close}>
              Fechar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setFailed(false);
                setAttempt((value) => value + 1);
              }}
              autoFocus
            >
              Tentar de novo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
