// Tipos do schema público. Mantidos à mão até o projeto Supabase existir;
// depois substitua por `supabase gen types typescript --linked > src/lib/database.types.ts`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          preferred_role: AccountRole | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { display_name?: string; preferred_role?: AccountRole };
        Relationships: [];
      };
      characters: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          class_id: string;
          attributes: Json;
          appearance: Json;
          kind: "hero" | "npc";
          disposition: NpcDisposition | null;
          sheet: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          name: string;
          class_id: string;
          attributes: Json;
          appearance: Json;
          kind?: "hero" | "npc";
          disposition?: NpcDisposition | null;
          sheet?: Json;
        };
        Update: { name?: string; class_id?: string; attributes?: Json; appearance?: Json; disposition?: NpcDisposition | null; sheet?: Json };
        Relationships: [];
      };
      campaigns: {
        Row: {
          id: string;
          owner_id: string;
          title: string;
          description: string;
          map_id: string | null;
          pin: string;
          session_status: "idle" | "live";
          session_started_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: { title: string; description?: string; map_id?: string | null };
        Update: { title?: string; description?: string; map_id?: string | null; session_status?: "idle" | "live" };
        Relationships: [];
      };
      campaign_members: {
        Row: {
          campaign_id: string;
          user_id: string;
          role: AccountRole;
          character_id: string | null;
          joined_at: string;
        };
        Insert: never;
        Update: { character_id?: string | null };
        Relationships: [
          { foreignKeyName: "campaign_members_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "campaign_members_character_id_fkey"; columns: ["character_id"]; isOneToOne: false; referencedRelation: "characters"; referencedColumns: ["id"] },
        ];
      };
      user_settings: {
        Row: {
          user_id: string;
          data: Json;
          updated_at: string;
        };
        Insert: { user_id: string; data: Json };
        Update: { data?: Json };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      join_campaign: { Args: { p_pin: string }; Returns: string | null };
      consume_item: { Args: { p_character_id: string; p_item_id: string; p_amount?: number }; Returns: number };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}

export type AccountRole = "gm" | "player" | "observer";
export type NpcDisposition = "enemy" | "ally" | "neutral";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type CharacterRow = Database["public"]["Tables"]["characters"]["Row"];
export type CampaignRow = Database["public"]["Tables"]["campaigns"]["Row"];
export type CampaignMemberRow = Database["public"]["Tables"]["campaign_members"]["Row"];
