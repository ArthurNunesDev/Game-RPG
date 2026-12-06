// Arquivos de fonte enviados pela pessoa: ficam no IndexedDB deste aparelho (podem ter alguns MB,
// grande demais para o localStorage), um por papel (texto ou títulos).

export type FontRole = "body" | "display";

export interface StoredFont {
  readonly role: FontRole;
  readonly name: string;
  readonly data: ArrayBuffer;
  readonly savedAt: number;
}

const DB_NAME = "game-rpg";
const STORE = "fonts";
export const FONT_FILE_MAX_BYTES = 8 * 1024 * 1024;
export const FONT_FILE_ACCEPT = ".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Este navegador não guarda arquivos."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "role" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível abrir o armazenamento."));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Não foi possível salvar o arquivo."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Não foi possível salvar o arquivo."));
    });
  } finally {
    db.close();
  }
}

function isStoredFont(value: unknown): value is StoredFont {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (record.role === "body" || record.role === "display") && typeof record.name === "string" && record.data instanceof ArrayBuffer;
}

export async function loadFontFile(role: FontRole): Promise<StoredFont | null> {
  const value: unknown = await run("readonly", (store) => store.get(role));
  return isStoredFont(value) ? value : null;
}

export async function saveFontFile(font: StoredFont): Promise<void> {
  await run("readwrite", (store) => store.put(font));
}

export async function deleteFontFile(role: FontRole): Promise<void> {
  await run("readwrite", (store) => store.delete(role));
}
