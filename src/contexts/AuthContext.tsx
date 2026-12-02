import type { Session, User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AccountRole, ProfileRow } from "../lib/database.types";
import { errorMessage, isSupabaseConfigured, supabase } from "../lib/supabase";

interface AuthContextValue {
  readonly configured: boolean;
  readonly session: Session | null;
  readonly user: User | null;
  readonly profile: ProfileRow | null;
  readonly loading: boolean;
  readonly profileError: string;
  readonly role: AccountRole | null;
  setRole(role: AccountRole): Promise<void>;
  updateDisplayName(name: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, preferred_role, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [profileError, setProfileError] = useState("");
  // Descarta respostas de perfil que chegam depois de o usuário ter mudado.
  const requestRef = useRef(0);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    let currentUserId: string | null = null;

    async function loadProfile(userId: string, silent: boolean) {
      const request = ++requestRef.current;
      try {
        const next = await fetchProfile(userId);
        if (!active || request !== requestRef.current) return;
        setProfile(next);
        setProfileError("");
      } catch (error) {
        if (!active || request !== requestRef.current) return;
        if (!silent) setProfile(null);
        setProfileError(errorMessage(error, "Não foi possível carregar o perfil."));
      } finally {
        if (active && request === requestRef.current) setLoading(false);
      }
    }

    // O Supabase emite INITIAL_SESSION ao assinar, então não é preciso chamar getSession().
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      const nextUserId = nextSession?.user.id ?? null;

      if (!nextUserId) {
        currentUserId = null;
        requestRef.current += 1;
        setProfile(null);
        setProfileError("");
        setLoading(false);
        return;
      }

      // Mesmo usuário (ex.: SIGNED_IN ao voltar para a aba): atualiza em segundo plano
      // para não desmontar a cena 3D com a tela de carregamento.
      const sameUser = nextUserId === currentUserId;
      currentUserId = nextUserId;
      if (!sameUser) setLoading(true);
      // Fora do callback: chamadas ao Supabase dentro dele podem travar o lock de auth.
      setTimeout(() => void loadProfile(nextUserId, sameUser), 0);
    });

    return () => {
      active = false;
      requestRef.current += 1;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    configured: isSupabaseConfigured,
    session,
    user: session?.user ?? null,
    profile,
    loading,
    profileError,
    role: profile?.preferred_role ?? null,
    async setRole(role) {
      if (!supabase || !session) throw new Error("Entre na sua conta.");
      const { data, error } = await supabase
        .from("profiles")
        .update({ preferred_role: role })
        .eq("id", session.user.id)
        .select("id, username, display_name, preferred_role, created_at, updated_at")
        .single();
      if (error) throw error;
      setProfile(data);
    },
    async updateDisplayName(name) {
      if (!supabase || !session) throw new Error("Entre na sua conta.");
      const trimmed = name.trim();
      if (trimmed.length < 1 || trimmed.length > 50) throw new Error("O nome precisa ter entre 1 e 50 caracteres.");
      const { data, error } = await supabase
        .from("profiles")
        .update({ display_name: trimmed })
        .eq("id", session.user.id)
        .select("id, username, display_name, preferred_role, created_at, updated_at")
        .single();
      if (error) throw error;
      setProfile(data);
    },
    async signOut() {
      if (!supabase) throw new Error("Supabase não está configurado.");
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    },
  }), [session, profile, loading, profileError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  return context;
}
