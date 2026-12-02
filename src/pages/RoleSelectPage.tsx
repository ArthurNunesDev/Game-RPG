import { ArrowRight, Check, Crown, Eye, LogOut, Swords } from "lucide-react";
import { Suspense, lazy, useState } from "react";
import { useGo } from "../app/Transition";
import { Emblem } from "../components/Emblem";
import { GAME_TITLE } from "../config";
import { useAuth } from "../contexts/AuthContext";
import type { AccountRole } from "../lib/database.types";
import { errorMessage } from "../lib/supabase";

const TitleScene = lazy(() => import("../game/scenes/TitleScene"));

export const ROLE_OPTIONS: ReadonlyArray<{
  id: AccountRole;
  title: string;
  subtitle: string;
  description: string;
  icon: typeof Crown;
  features: readonly string[];
}> = [
  {
    id: "gm",
    title: "Mestre",
    subtitle: "Conduza a aventura",
    description: "Prepara campanhas, cria inimigos e aliados, escolhe o mapa e abre as sessões para o grupo entrar.",
    icon: Crown,
    features: ["Criar campanhas com PIN", "Bestiário de inimigos e NPCs", "Escolher mapa e iniciar sessões"],
  },
  {
    id: "player",
    title: "Jogador",
    subtitle: "Viva a aventura",
    description: "Cria heróis, monta a ficha com habilidades e entra nas campanhas do mestre pelo PIN.",
    icon: Swords,
    features: ["Criar heróis em 3D", "Ficha com habilidades de combate", "Entrar em campanhas pelo PIN"],
  },
  {
    id: "observer",
    title: "Observador",
    subtitle: "Assista à aventura",
    description: "Acompanha as campanhas como espectador, sem controlar personagens nem alterar a partida.",
    icon: Eye,
    features: ["Entrar em campanhas pelo PIN", "Ver o grupo e a sessão", "Sem ações na partida"],
  },
];

export default function RoleSelectPage() {
  const go = useGo();
  const { role, setRole, signOut, profile } = useAuth();
  const [selected, setSelected] = useState<AccountRole | null>(role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await setRole(selected);
      go("/home", { replace: true, label: "Preparando seu espaço" });
    } catch (saveError) {
      setError(errorMessage(saveError, "Não foi possível salvar sua escolha."));
      setBusy(false);
    }
  }

  return (
    <main className="role-screen">
      <div className="scene-layer blurred" aria-hidden="true">
        <Suspense fallback={null}>
          <TitleScene />
        </Suspense>
      </div>
      <div className="role-shade" aria-hidden="true" />

      <header className="role-topbar">
        <div className="auth-brand">
          <Emblem size={36} />
          <span>{GAME_TITLE}</span>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
          <LogOut size={15} /> Sair
        </button>
      </header>

      <section className="role-content">
        <p className="eyebrow">{profile ? `Bem-vindo, ${profile.display_name}` : "Defina sua jornada"}</p>
        <h1>O que você será?</h1>
        <p className="role-lead muted">
          Seu papel define a interface e como você entra nas campanhas. Dá para trocar depois em Conta.
        </p>

        <div className="role-grid">
          {ROLE_OPTIONS.map(({ id, title, subtitle, description, icon: Icon, features }) => (
            <button
              key={id}
              type="button"
              className={selected === id ? "role-card frame-lite active" : "role-card frame-lite"}
              aria-pressed={selected === id}
              onClick={() => setSelected(id)}
            >
              <span className="role-icon"><Icon size={26} strokeWidth={1.6} /></span>
              <span className="role-title">{title}</span>
              <span className="role-subtitle">{subtitle}</span>
              <span className="role-description">{description}</span>
              <span className="role-features">
                {features.map((feature) => (
                  <span key={feature}><Check size={13} /> {feature}</span>
                ))}
              </span>
              <span className="role-check" aria-hidden="true">{selected === id && <Check size={14} />}</span>
            </button>
          ))}
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="button" className="btn btn-primary role-confirm" disabled={!selected || busy} onClick={() => void confirm()}>
          {busy ? "Salvando..." : "Confirmar"} <ArrowRight size={16} />
        </button>
      </section>
    </main>
  );
}
