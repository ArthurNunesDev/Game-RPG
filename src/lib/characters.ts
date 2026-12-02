import { parseAppearance, type CharacterAppearance } from "../game/character/appearance";
import { isClassId, parseAttributes, type Attributes, type ClassId } from "../game/character/classes";
import type { CharacterRow, Json } from "./database.types";
import { requireSupabase } from "./supabase";

export interface Character {
  readonly id: string;
  readonly name: string;
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
  readonly updatedAt: string;
}

export interface CharacterDraft {
  readonly name: string;
  readonly classId: ClassId;
  readonly attributes: Attributes;
  readonly appearance: CharacterAppearance;
}

export const MAX_CHARACTERS = 12;
export const NAME_MIN = 2;
export const NAME_MAX = 32;

const COLUMNS = "id, owner_id, name, class_id, attributes, appearance, created_at, updated_at";

function toCharacter(row: CharacterRow): Character {
  if (!isClassId(row.class_id)) throw new Error(`Classe desconhecida: ${row.class_id}`);
  return {
    id: row.id,
    name: row.name,
    classId: row.class_id,
    attributes: parseAttributes(row.class_id, row.attributes),
    appearance: parseAppearance(row.appearance),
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

export async function listCharacters(): Promise<Character[]> {
  const rows = await run(
    requireSupabase().from("characters").select(COLUMNS).order("created_at", { ascending: true }),
  );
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
  return toCharacter(await run(requireSupabase().from("characters").insert(toRow(draft)).select(COLUMNS).single()));
}

export async function updateCharacter(id: string, draft: CharacterDraft): Promise<Character> {
  return toCharacter(
    await run(requireSupabase().from("characters").update(toRow(draft)).eq("id", id).select(COLUMNS).single()),
  );
}

export async function deleteCharacter(id: string): Promise<void> {
  const { error } = await requireSupabase().from("characters").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
