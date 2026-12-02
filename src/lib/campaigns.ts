import type { AccountRole, CampaignRow } from "./database.types";
import { errorMessage, requireSupabase } from "./supabase";

export interface CampaignMember {
  readonly userId: string;
  readonly role: AccountRole;
  readonly displayName: string;
  readonly characterId: string | null;
  readonly joinedAt: string;
}

export type Campaign = CampaignRow;

export const ROLE_LABELS: Record<AccountRole, string> = { gm: "Mestre", player: "Jogador", observer: "Observador" };

const CAMPAIGN_COLUMNS = "id, owner_id, title, description, map_id, pin, session_status, session_started_at, created_at, updated_at";

function fail(error: { message: string } | null, fallback: string): void {
  if (error) throw new Error(errorMessage(error, fallback));
}

export async function listCampaigns(): Promise<Campaign[]> {
  const { data, error } = await requireSupabase().from("campaigns").select(CAMPAIGN_COLUMNS).order("updated_at", { ascending: false });
  fail(error, "Falha ao carregar campanhas.");
  return data ?? [];
}

export async function getCampaign(id: string): Promise<Campaign> {
  const { data, error } = await requireSupabase().from("campaigns").select(CAMPAIGN_COLUMNS).eq("id", id).maybeSingle();
  fail(error, "Falha ao carregar a campanha.");
  if (!data) throw new Error("Campanha não encontrada ou você não participa dela.");
  return data;
}

export async function createCampaign(input: { title: string; description: string; mapId: string | null }): Promise<Campaign> {
  const title = input.title.trim().replace(/\s+/g, " ");
  if (title.length < 2 || title.length > 60) throw new Error("O nome da campanha precisa ter entre 2 e 60 caracteres.");
  const { data, error } = await requireSupabase()
    .from("campaigns")
    .insert({ title, description: input.description.trim().slice(0, 1000), map_id: input.mapId })
    .select(CAMPAIGN_COLUMNS)
    .single();
  fail(error, "Não foi possível criar a campanha.");
  if (!data) throw new Error("Não foi possível criar a campanha.");
  return data;
}

export async function updateCampaign(id: string, patch: { map_id?: string | null; session_status?: "idle" | "live"; title?: string; description?: string }): Promise<Campaign> {
  const { data, error } = await requireSupabase().from("campaigns").update(patch).eq("id", id).select(CAMPAIGN_COLUMNS).single();
  fail(error, "Não foi possível atualizar a campanha.");
  if (!data) throw new Error("Campanha não encontrada.");
  return data;
}

export async function deleteCampaign(id: string): Promise<void> {
  const { error } = await requireSupabase().from("campaigns").delete().eq("id", id);
  fail(error, "Não foi possível excluir a campanha.");
}

/** Entra numa campanha pelo PIN. Retorna o id, ou lança erro se o PIN não existir. */
export async function joinCampaign(pin: string): Promise<string> {
  const normalized = pin.trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(normalized)) throw new Error("O PIN tem 8 caracteres (letras e números).");
  const { data, error } = await requireSupabase().rpc("join_campaign", { p_pin: normalized });
  fail(error, "Não foi possível entrar na campanha.");
  if (!data) throw new Error("PIN inválido.");
  return data;
}

export async function listMembers(campaignId: string): Promise<CampaignMember[]> {
  const { data, error } = await requireSupabase()
    .from("campaign_members")
    .select("user_id, role, character_id, joined_at, profiles(display_name)")
    .eq("campaign_id", campaignId)
    .order("joined_at", { ascending: true });
  fail(error, "Falha ao carregar participantes.");
  return (data ?? []).map((row) => {
    const profile = row.profiles as { display_name?: string } | { display_name?: string }[] | null;
    const displayName = Array.isArray(profile) ? profile[0]?.display_name : profile?.display_name;
    return { userId: row.user_id, role: row.role, characterId: row.character_id, joinedAt: row.joined_at, displayName: displayName ?? "Aventureiro" };
  });
}

export async function chooseCharacter(campaignId: string, userId: string, characterId: string | null): Promise<void> {
  const { error } = await requireSupabase()
    .from("campaign_members")
    .update({ character_id: characterId })
    .eq("campaign_id", campaignId)
    .eq("user_id", userId);
  fail(error, "Não foi possível escolher o personagem.");
}

export async function removeMember(campaignId: string, userId: string): Promise<void> {
  const { error } = await requireSupabase().from("campaign_members").delete().eq("campaign_id", campaignId).eq("user_id", userId);
  fail(error, "Não foi possível remover o participante.");
}

/** Assina mudanças da campanha e dos membros (lobby ao vivo). Retorna a função de cancelamento. */
export function subscribeCampaign(campaignId: string, onChange: () => void): () => void {
  const supabase = requireSupabase();
  const channel = supabase
    .channel(`campaign:${campaignId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "campaigns", filter: `id=eq.${campaignId}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "campaign_members", filter: `campaign_id=eq.${campaignId}` }, onChange)
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}
