// Estado das configurações: começa do localStorage (antes do primeiro desenho, para não piscar o
// tema padrão), vale na hora em todas as abas abertas e avisa quem assina (React e sincronização).

import { useSyncExternalStore } from "react";
import { applySettings } from "./apply";
import {
  DEFAULT_ACCOUNT,
  DEFAULT_DEVICE,
  DEFAULT_SETTINGS,
  sanitizeAccount,
  sanitizeDevice,
  sanitizeSettings,
  sanitizeTimestamp,
  sameJson,
  type AccountSettings,
  type DeviceSettings,
  type Settings,
} from "./model";

const STORAGE_KEY = "game-rpg:settings";
const EXPORT_KIND = "game-rpg-settings";

function read(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function write(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Modo privado ou armazenamento cheio: vale só nesta visita.
  }
}

let current: Settings = typeof window === "undefined" ? DEFAULT_SETTINGS : read();
const listeners = new Set<() => void>();

function commit(next: Settings, persist = true): void {
  if (sameJson(next, current)) return;
  current = next;
  if (persist) write(next);
  applySettings(next);
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  applySettings(current);
  // Outra aba mudou as configurações: aplica aqui também.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    let next = DEFAULT_SETTINGS;
    try {
      next = event.newValue ? sanitizeSettings(JSON.parse(event.newValue)) : DEFAULT_SETTINGS;
    } catch {
      next = DEFAULT_SETTINGS;
    }
    commit(next, false);
  });
}

export function getSettings(): Settings {
  return current;
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}

export function updateAccount(patch: Partial<AccountSettings>): void {
  const account = sanitizeAccount({ ...current.account, ...patch });
  if (sameJson(account, current.account)) return;
  commit({ ...current, account, accountUpdatedAt: Math.max(Date.now(), current.accountUpdatedAt + 1) });
}

export function updateDevice(patch: Partial<DeviceSettings>): void {
  commit({ ...current, device: sanitizeDevice({ ...current.device, ...patch }) });
}

/** Chegou da conta (outro aparelho): substitui sem contar como mudança deste aparelho. */
export function applyRemoteAccount(account: unknown, updatedAt: number): void {
  commit({ ...current, account: sanitizeAccount(account), accountUpdatedAt: sanitizeTimestamp(updatedAt) });
}

export function resetAccount(keys?: ReadonlyArray<keyof AccountSettings>): void {
  const patch: Partial<Record<keyof AccountSettings, unknown>> = {};
  for (const key of keys ?? (Object.keys(DEFAULT_ACCOUNT) as Array<keyof AccountSettings>)) patch[key] = DEFAULT_ACCOUNT[key];
  updateAccount(patch as Partial<AccountSettings>);
}

export function resetDevice(keys?: ReadonlyArray<keyof DeviceSettings>): void {
  const patch: Partial<Record<keyof DeviceSettings, unknown>> = {};
  for (const key of keys ?? (Object.keys(DEFAULT_DEVICE) as Array<keyof DeviceSettings>)) {
    if (key !== "syncAccount") patch[key] = DEFAULT_DEVICE[key];
  }
  updateDevice(patch as Partial<DeviceSettings>);
}

export function exportSettings(): string {
  return JSON.stringify({ kind: EXPORT_KIND, version: 1, exportedAt: new Date().toISOString(), account: current.account, device: current.device }, null, 2);
}

/** Lê um arquivo exportado; recusa o que não for deste jogo. */
export function importSettings(text: string): void {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  if (typeof data !== "object" || data === null || (data as { kind?: unknown }).kind !== EXPORT_KIND) {
    throw new Error("Este arquivo não é de configurações do jogo.");
  }
  const record = data as { account?: unknown; device?: unknown };
  const account = sanitizeAccount(record.account);
  const device = sanitizeDevice({ ...(typeof record.device === "object" && record.device !== null ? record.device : {}), syncAccount: current.device.syncAccount });
  commit({ account, device, accountUpdatedAt: Math.max(Date.now(), current.accountUpdatedAt + 1) });
}
