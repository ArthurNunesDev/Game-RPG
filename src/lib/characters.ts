import { parseAppearance, type CharacterAppearance } from "../game/character/appearance";
import type { CharacterRow, Json } from "./database.types";
import { requireSupabase } from "./supabase";

export interface Character {
  readonly id: string;
  readonly name: string;
  readonly appearance: CharacterAppearance;
  readonly updatedAt: string;
}

export const MAX_CHARACTERS = 12;
export const NAME_MIN = 2;
export const NAME_MAX = 32;

const COLUMNS = "id, owner_id, name, appearance, created_at, updated_at";

function toCharacter(row: CharacterRow): Character {
  return { id: row.id, name: row.name, appearance: parseAppearance(row.appearance), updatedAt: row.updated_at };
}

export function validateName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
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

export async function listCharacters(): Promise<Character[]> {
  const rows = await run(
    requireSupabase().from("characters").select(COLUMNS).order("created_at", { ascending: false }),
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

export async function createCharacter(name: string, appearance: CharacterAppearance): Promise<Character> {
  const row = await run(
    requireSupabase()
      .from("characters")
      .insert({ name: validateName(name), appearance: appearance as unknown as Json })
      .select(COLUMNS)
      .single(),
  );
  return toCharacter(row);
}

export async function updateCharacter(id: string, name: string, appearance: CharacterAppearance): Promise<Character> {
  const row = await run(
    requireSupabase()
      .from("characters")
      .update({ name: validateName(name), appearance: appearance as unknown as Json })
      .eq("id", id)
      .select(COLUMNS)
      .single(),
  );
  return toCharacter(row);
}

export async function deleteCharacter(id: string): Promise<void> {
  const { error } = await requireSupabase().from("characters").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
