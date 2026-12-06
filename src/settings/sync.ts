// Sincroniza a parte "da conta" das configurações com a tabela user_settings enquanto há sessão.
// Vence a mudança mais recente (accountUpdatedAt): ao entrar, ao voltar para a aba e depois de
// cada mudança local (com uma pequena espera para não gravar a cada movimento de um controle).

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useAuth } from "../contexts/AuthContext";
import { errorMessage, supabase } from "../lib/supabase";
import { sanitizeTimestamp, type Settings } from "./model";
import { applyRemoteAccount, getSettings, useSettings } from "./store";

export type SyncPhase = "signed-out" | "disabled" | "syncing" | "synced" | "error";

export interface SyncStatus {
  readonly phase: SyncPhase;
  readonly message: string;
}

const SAVE_DELAY_MS = 1200;
const PULL_INTERVAL_MS = 60_000;

let status: SyncStatus = { phase: "signed-out", message: "" };
const listeners = new Set<() => void>();

function setStatus(next: SyncStatus): void {
  if (next.phase === status.phase && next.message === status.message) return;
  status = next;
  for (const listener of listeners) listener();
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
    () => status,
  );
}

interface RemoteSettings {
  readonly account: unknown;
  readonly updatedAt: number;
}

function parseRemote(data: unknown): RemoteSettings | null {
  if (typeof data !== "object" || data === null) return null;
  const record = data as { account?: unknown; accountUpdatedAt?: unknown };
  const updatedAt = sanitizeTimestamp(record.accountUpdatedAt);
  return updatedAt > 0 ? { account: record.account, updatedAt } : null;
}

async function pull(userId: string): Promise<RemoteSettings | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("user_settings").select("data").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data ? parseRemote(data.data) : null;
}

async function push(userId: string, settings: Settings): Promise<void> {
  if (!supabase) return;
  const payload = { version: 1, accountUpdatedAt: settings.accountUpdatedAt, account: settings.account };
  const { error } = await supabase.from("user_settings").upsert({ user_id: userId, data: JSON.parse(JSON.stringify(payload)) }, { onConflict: "user_id" });
  if (error) throw error;
}

/** Sem interface: mantém as configurações da conta em dia. Fica dentro do AuthProvider. */
export function SettingsSync(): null {
  const { user } = useAuth();
  const settings = useSettings();
  const userId: string | null = user?.id ?? null;
  const enabled = userId !== null && supabase !== null && settings.device.syncAccount;
  // Última versão que sabemos estar igual na conta; null até a primeira leitura terminar.
  const syncedAt = useRef<number | null>(null);
  const lastPull = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    syncedAt.current = null;
    if (!userId) {
      setStatus({ phase: "signed-out", message: "" });
      return undefined;
    }
    if (!enabled) {
      setStatus({ phase: "disabled", message: "" });
      return undefined;
    }
    let cancelled = false;

    const reconcile = async () => {
      if (busy.current) return;
      busy.current = true;
      lastPull.current = Date.now();
      setStatus({ phase: "syncing", message: "" });
      try {
        const remote = await pull(userId);
        if (cancelled) return;
        const local = getSettings();
        if (remote && remote.updatedAt > local.accountUpdatedAt) {
          applyRemoteAccount(remote.account, remote.updatedAt);
          syncedAt.current = remote.updatedAt;
        } else if (local.accountUpdatedAt > 0 && (!remote || remote.updatedAt < local.accountUpdatedAt)) {
          // Só grava o que a pessoa mudou de fato (o padrão nunca mexido não precisa ir para a conta).
          await push(userId, local);
          if (cancelled) return;
          syncedAt.current = local.accountUpdatedAt;
        } else {
          syncedAt.current = remote?.updatedAt ?? 0;
        }
        // Mudou algo enquanto lia? Grava agora (o efeito de baixo só reage a mudanças novas).
        const latest = getSettings();
        if (latest.accountUpdatedAt > (syncedAt.current ?? 0)) {
          await push(userId, latest);
          if (cancelled) return;
          syncedAt.current = latest.accountUpdatedAt;
        }
        setStatus({ phase: "synced", message: "" });
      } catch (error) {
        if (!cancelled) setStatus({ phase: "error", message: errorMessage(error, "Sem conexão com o servidor.") });
      } finally {
        busy.current = false;
      }
    };

    void reconcile();
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastPull.current > PULL_INTERVAL_MS) void reconcile();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [userId, enabled]);

  // Mudança local depois da primeira leitura: grava com uma pequena espera.
  const pending = settings.accountUpdatedAt;
  useEffect(() => {
    if (!enabled || !userId) return undefined;
    const known = syncedAt.current;
    if (known === null || pending <= known) return undefined;
    const timer = window.setTimeout(() => {
      setStatus({ phase: "syncing", message: "" });
      const latest = getSettings();
      push(userId, latest)
        .then(() => {
          syncedAt.current = Math.max(syncedAt.current ?? 0, latest.accountUpdatedAt);
          setStatus({ phase: "synced", message: "" });
        })
        .catch((error: unknown) => setStatus({ phase: "error", message: errorMessage(error, "Sem conexão com o servidor.") }));
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, userId, pending]);

  return null;
}
