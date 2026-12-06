// Fontes: pilhas de CSS para cada escolha e carregamento sob demanda (Google Fonts, fontes
// instaladas no aparelho e arquivos enviados).

import { loadFontFile, type FontRole } from "./fontFiles";
import type { FontChoice } from "./model";

export const DEFAULT_STACK: Record<FontRole, string> = {
  body: `"Inter Variable", system-ui, -apple-system, "Segoe UI", sans-serif`,
  display: `"Cinzel", "Iowan Old Style", Georgia, serif`,
};

const SYSTEM_STACK: Record<string, string> = {
  sans: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`,
  serif: `"Iowan Old Style", "Palatino Linotype", Georgia, "Times New Roman", serif`,
  mono: `ui-monospace, "SF Mono", "Cascadia Code", Consolas, "Liberation Mono", monospace`,
};

/** Nome interno das fontes enviadas (o arquivo pode declarar qualquer nome). */
const FILE_FAMILY: Record<FontRole, string> = { body: "rpg-file-body", display: "rpg-file-display" };

/** Valor de `font-family` para uma escolha; o padrão do jogo fica como reserva. */
export function fontStack(choice: FontChoice, role: FontRole): string {
  switch (choice.source) {
    case "bundled":
      return DEFAULT_STACK[role];
    case "system":
      return SYSTEM_STACK[choice.family] ?? DEFAULT_STACK[role];
    case "inherit":
      return role === "display" ? "var(--font-body)" : DEFAULT_STACK.body;
    case "file":
      return `"${FILE_FAMILY[role]}", ${DEFAULT_STACK[role]}`;
    case "google":
    case "local":
      return `"${choice.family}", ${DEFAULT_STACK[role]}`;
  }
}

// --- Google Fonts ---------------------------------------------------------------------------

export function googleFontUrl(family: string, weights: readonly number[] | null): string {
  const name = encodeURIComponent(family.trim()).replace(/%20/g, "+");
  const axis = weights && weights.length > 0 ? `:wght@${[...weights].sort((a, b) => a - b).join(";")}` : "";
  return `https://fonts.googleapis.com/css2?family=${name}${axis}&display=swap`;
}

const stylesheets = new Map<string, Promise<boolean>>();

function addStylesheet(url: string): Promise<boolean> {
  const cached = stylesheets.get(url);
  if (cached) return cached;
  const promise = new Promise<boolean>((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    link.dataset.font = "google";
    link.onload = () => resolve(true);
    link.onerror = () => {
      link.remove();
      stylesheets.delete(url);
      resolve(false);
    };
    document.head.append(link);
  });
  stylesheets.set(url, promise);
  return promise;
}

export interface GoogleFontResult {
  readonly ok: boolean;
  /** Pesos que a família tem (null quando só o regular foi pedido). */
  readonly weights: readonly number[] | null;
}

const googleResults = new Map<string, Promise<GoogleFontResult>>();

/**
 * Carrega uma família do Google Fonts. Sem saber os pesos, tenta 400–700, depois 400/700 e por fim
 * só o regular (o Google recusa o pedido inteiro se um peso não existe).
 */
export function loadGoogleFont(family: string, knownWeights?: readonly number[]): Promise<GoogleFontResult> {
  const key = `${family}|${knownWeights?.join(",") ?? "?"}`;
  const cached = googleResults.get(key);
  if (cached) return cached;
  // Os pesos conhecidos vão primeiro; se o Google recusar, cai nas tentativas genéricas.
  const candidates: ReadonlyArray<readonly number[] | null> = [
    ...(knownWeights ? [knownWeights.length > 1 ? knownWeights : null] : [[400, 500, 600, 700]]),
    [400, 700],
    null,
  ];
  const attempts = candidates.filter((weights, index) => candidates.findIndex((other) => JSON.stringify(other) === JSON.stringify(weights)) === index);
  const promise = (async (): Promise<GoogleFontResult> => {
    for (const weights of attempts) {
      if (!(await addStylesheet(googleFontUrl(family, weights)))) continue;
      try {
        const faces = await document.fonts.load(`400 16px "${family}"`);
        if (faces.length > 0) return { ok: true, weights };
      } catch {
        // Nome que o CSS não aceita: tenta a próxima forma.
      }
    }
    return { ok: false, weights: null };
  })();
  googleResults.set(key, promise);
  void promise.then((result) => {
    if (!result.ok) googleResults.delete(key);
  });
  return promise;
}

// --- Fontes instaladas ----------------------------------------------------------------------

/** Compara larguras de texto com e sem a fonte: se mudar em alguma base, ela existe no aparelho. */
export function isFontInstalled(family: string): boolean {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return false;
  const sample = "mmmmmmmmmmlli1WQ@#&ÁÇãõ";
  return ["monospace", "serif", "sans-serif"].some((base) => {
    context.font = `72px ${base}`;
    const without = context.measureText(sample).width;
    context.font = `72px "${family}", ${base}`;
    return context.measureText(sample).width !== without;
  });
}

interface LocalFontData {
  readonly family: string;
}

type QueryLocalFonts = () => Promise<readonly LocalFontData[]>;

function localFontQuery(): QueryLocalFonts | null {
  if (typeof window === "undefined") return null;
  const query = (window as Window & { queryLocalFonts?: QueryLocalFonts }).queryLocalFonts;
  return typeof query === "function" ? query.bind(window) : null;
}

/** O navegador deixa listar as fontes do computador (Chrome e Edge no computador). */
export function canListLocalFonts(): boolean {
  return localFontQuery() !== null;
}

export async function listLocalFonts(): Promise<string[]> {
  const query = localFontQuery();
  if (!query) throw new Error("Este navegador não lista as fontes do computador.");
  const fonts = await query();
  return [...new Set(fonts.map((font) => font.family.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// --- Arquivos enviados ----------------------------------------------------------------------

const fileFaces = new Map<FontRole, FontFace>();

/** Confere se o arquivo é uma fonte que o navegador consegue usar. */
export async function readableFont(data: ArrayBuffer): Promise<boolean> {
  try {
    await new FontFace("rpg-file-check", data.slice(0)).load();
    return true;
  } catch {
    return false;
  }
}

/** Registra o arquivo como a fonte daquele papel; serve para todos os pesos (sem negrito falso). */
export async function registerFontFile(role: FontRole, data: ArrayBuffer): Promise<void> {
  const face = new FontFace(FILE_FAMILY[role], data.slice(0), { weight: "100 900", style: "normal" });
  await face.load();
  const previous = fileFaces.get(role);
  if (previous) document.fonts.delete(previous);
  document.fonts.add(face);
  fileFaces.set(role, face);
}

export function unregisterFontFile(role: FontRole): void {
  const previous = fileFaces.get(role);
  if (previous) document.fonts.delete(previous);
  fileFaces.delete(role);
}

/** Garante que o arquivo salvo neste aparelho está registrado; false se não houver arquivo. */
export async function ensureFontFile(role: FontRole): Promise<boolean> {
  if (fileFaces.has(role)) return true;
  const stored = await loadFontFile(role);
  if (!stored) return false;
  await registerFontFile(role, stored.data);
  return true;
}
