import { parseAppearance, type CharacterAppearance } from "../game/character/appearance";
import { isClassId, parseAttributes, type Attributes, type ClassId } from "../game/character/classes";
import { createSheet, parseSheet, type CharacterSheet } from "../game/sheet";
import type { CharacterRow, Json, NpcDisposition } from "./database.types";
import { errorMessage, requireSupabase } from "./supabase";

export type CharacterKind = "hero" | "npc";

export interface Character {
  readonly id: string;
  readonly ownerId: string;
  readonly kind: CharacterKind;
  readonly disposition: NpcDisposition | null;
  readonly sheet: CharacterSheet;
  readonly name: string;
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
  readonly updatedAt: string;
}

export interface CharacterDraft {
  readonly kind?: CharacterKind;
  readonly disposition?: NpcDisposition | null;
  readonly name: string;
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
}

export const MAX_CHARACTERS = 12;
export const MAX_NPCS = 150;

export const DISPOSITION_LABELS: Record<NpcDisposition, string> = { enemy: "Inimigo", ally: "Aliado", neutral: "Neutro" };
export const NAME_MIN = 2;
export const NAME_MAX = 32;

const COLUMNS = "id, owner_id, name, class_id, attributes, appearance, kind, disposition, sheet, created_at, updated_at";

function toCharacter(row: CharacterRow): Character {
  if (!isClassId(row.class_id)) throw new Error(`Classe desconhecida: ${row.class_id}`);
  const attributes = parseAttributes(row.class_id, row.attributes);
  return {
    id: row.id,
    ownerId: row.owner_id,
    kind: row.kind,
    disposition: row.disposition,
    name: row.name,
    classId: row.class_id,
    attributes,
    appearance: parseAppearance(row.appearance),
    sheet: parseSheet(row.sheet, row.class_id, attributes),
    updatedAt: row.updated_at,
  };
}

export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function validateName(raw: string): string {
  const name = normalizeName(raw);
  if (name.length < NAME_MIN || name.length > NAME_MAX) {
    throw new Error(`O nome precisa ter entre ${NAME_MIN} e ${NAME_MAX} caracteres.`);
  }
  return name;
}

function readableDbError(message: string): string {
  if (/limite de \d+ personagens/i.test(message)) return message;
  if (/violates check constraint/i.test(message)) return "Dados do personagem inválidos.";
  return message;
}

async function run<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await query;
  if (error) throw new Error(readableDbError(error.message));
  if (data == null) throw new Error("Personagem não encontrado.");
  return data;
}

function toRow(draft: CharacterDraft) {
  return {
    name: validateName(draft.name),
    class_id: draft.classId,
    attributes: draft.attributes as unknown as Json,
    appearance: draft.appearance as unknown as Json,
  };
}

const asJson = (value: unknown) => value as Json;

/** Personagens da própria conta (heróis ou NPCs do bestiário). */
export async function listCharacters(kind: CharacterKind = "hero", ownerId?: string): Promise<Character[]> {
  let query = requireSupabase().from("characters").select(COLUMNS).eq("kind", kind);
  if (ownerId) query = query.eq("owner_id", ownerId);
  const rows = await run(query.order("created_at", { ascending: true }));
  // Uma linha inválida (ex.: catálogo mudou) não pode derrubar a lista inteira.
  return rows.flatMap((row) => {
    try {
      return [toCharacter(row)];
    } catch (error) {
      console.warn(`Personagem ${row.id} ignorado:`, error);
      return [];
    }
  });
}

export async function getCharacter(id: string): Promise<Character> {
  return toCharacter(await run(requireSupabase().from("characters").select(COLUMNS).eq("id", id).maybeSingle()));
}

export async function createCharacter(draft: CharacterDraft): Promise<Character> {
  const kind = draft.kind ?? "hero";
  const row = {
    ...toRow(draft),
    kind,
    disposition: kind === "npc" ? (draft.disposition ?? "enemy") : null,
    // Ficha nasce com recursos derivados dos atributos e as habilidades iniciais da classe.
    sheet: asJson(createSheet(draft.classId, draft.attributes)),
  };
  return toCharacter(await run(requireSupabase().from("characters").insert(row).select(COLUMNS).single()));
}

export async function updateCharacter(id: string, draft: CharacterDraft): Promise<Character> {
  const row = { ...toRow(draft), ...(draft.disposition ? { disposition: draft.disposition } : {}) };
  return toCharacter(await run(requireSupabase().from("characters").update(row).eq("id", id).select(COLUMNS).single()));
}

/** A ficha foi alterada em outro lugar desde que foi carregada (ex.: itens gastos na sessão). */
export class SheetConflictError extends Error {
  constructor() {
    super("A ficha mudou em outro lugar (por exemplo, itens gastos na sessão). Recarregue antes de salvar para não desfazer essas mudanças.");
    this.name = "SheetConflictError";
  }
}

/**
 * Salva a ficha. Com `expectedUpdatedAt`, só grava se ninguém mudou a ficha desde então;
 * se mudou, lança SheetConflictError em vez de sobrescrever.
 */
export async function updateSheet(id: string, sheet: CharacterSheet, expectedUpdatedAt?: string): Promise<Character> {
  let query = requireSupabase().from("characters").update({ sheet: asJson(sheet) }).eq("id", id);
  if (expectedUpdatedAt) query = query.eq("updated_at", expectedUpdatedAt);
  const { data, error } = await query.select(COLUMNS).maybeSingle();
  if (error) throw new Error(readableDbError(error.message));
  if (!data) {
    if (expectedUpdatedAt) throw new SheetConflictError();
    throw new Error("Personagem não encontrado.");
  }
  return toCharacter(data);
}

/** Gasta itens da ficha direto no banco (sessão de campanha). Devolve quantos sobraram. */
export async function consumeItem(characterId: string, itemId: string, amount = 1): Promise<number> {
  const { data, error } = await requireSupabase().rpc("consume_item", { p_character_id: characterId, p_item_id: itemId, p_amount: amount });
  if (error) throw new Error(errorMessage(error, "Não foi possível gastar o item na ficha."));
  if (typeof data !== "number") throw new Error("Resposta inesperada ao gastar o item.");
  return data;
}

export async function deleteCharacter(id: string): Promise<void> {
  const { error } = await requireSupabase().from("characters").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
