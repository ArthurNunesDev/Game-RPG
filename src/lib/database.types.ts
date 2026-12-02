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
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { display_name?: string };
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
          created_at: string;
          updated_at: string;
        };
        Insert: { name: string; class_id: string; attributes: Json; appearance: Json };
        Update: { name?: string; class_id?: string; attributes?: Json; appearance?: Json };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type CharacterRow = Database["public"]["Tables"]["characters"]["Row"];
