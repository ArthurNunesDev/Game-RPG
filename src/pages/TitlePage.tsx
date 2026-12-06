import { LogIn, LogOut, ScrollText, Settings, Sparkles, Swords, Target, X } from "lucide-react";
import { Suspense, lazy, useState } from "react";
import { useGo } from "../app/Transition";
import { Emblem } from "../components/Emblem";
import { GAME_SUBTITLE, GAME_TITLE, GAME_VERSION } from "../config";
import { useAuth } from "../contexts/AuthContext";
import { useOpenSettings } from "../settings/SettingsHost";

const TitleScene = lazy(() => import("../game/scenes/TitleScene"));

function CreditsDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal frame" role="dialog" aria-modal="true" aria-labelledby="credits-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn modal-close" aria-label="Fechar" onClick={onClose}>
          <X size={18} />
        </button>
        <p className="eyebrow">Créditos</p>
        <h2 id="credits-title">Feito por amigos, para amigos</h2>
        <ul className="credits-list">
          <li>
            <strong>Personagens, armas e animações</strong>
            <span>KayKit Adventurers &amp; Skeletons — Kay Lousberg (CC0)</span>
          </li>
          <li>
            <strong>Motor</strong>
            <span>three.js, React Three Fiber, drei</span>
          </li>
          <li>
            <strong>Contas e dados</strong>
            <span>Supabase</span>
          </li>
          <li>
            <strong>Tipografia</strong>
            <span>Cinzel e Inter</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default function TitlePage() {
  const go = useGo();
  const { user, profile, role, signOut } = useAuth();
  const [creditsOpen, setCreditsOpen] = useState(false);
  const openSettings = useOpenSettings();

  return (
    <main className="title-screen">
      <div className="scene-layer" aria-hidden="true">
        <Suspense fallback={null}>
          <TitleScene />
        </Suspense>
      </div>
      <div className="title-shade" aria-hidden="true" />

      <section className="title-menu">
        <header className="title-logo">
          <Emblem size={72} className="title-emblem" />
          <h1>{GAME_TITLE}</h1>
          <p>{GAME_SUBTITLE}</p>
        </header>

        <nav className="menu-list" aria-label="Menu principal">
          <button
            type="button"
            className="menu-item primary"
            onClick={() => go(user ? (role ? "/home" : "/role") : "/auth", { label: user ? "Abrindo o salão" : "Abrindo os portões" })}
          >
            <Swords size={18} />
            <span>Jogar</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => go(user && role !== "observer" ? (role ? "/characters/new" : "/role") : "/demo", { label: "Abrindo o criador" })}
          >
            <Sparkles size={18} />
            <span>Criar personagem</span>
            {!user && <small>demonstração</small>}
          </button>
          <button type="button" className="menu-item" onClick={() => go("/arena", { label: "Gerando o campo de treino" })}>
            <Target size={18} />
            <span>Campo de treino</span>
          </button>
          <button type="button" className="menu-item" onClick={openSettings}>
            <Settings size={18} />
            <span>Configurações</span>
          </button>
          <button type="button" className="menu-item" onClick={() => setCreditsOpen(true)}>
            <ScrollText size={18} />
            <span>Créditos</span>
          </button>
          {user ? (
            <button type="button" className="menu-item subtle" onClick={() => void signOut()}>
              <LogOut size={18} />
              <span>Sair</span>
            </button>
          ) : (
            <button type="button" className="menu-item subtle" onClick={() => go("/auth", { label: "Abrindo os portões" })}>
              <LogIn size={18} />
              <span>Entrar ou criar conta</span>
            </button>
          )}
        </nav>

        <footer className="title-footer">
          {user && profile && (
            <p className="signed-in">
              Conectado como <strong>{profile.display_name}</strong>
            </p>
          )}
          <p className="version">v{GAME_VERSION}</p>
        </footer>
      </section>

      {creditsOpen && <CreditsDialog onClose={() => setCreditsOpen(false)} />}
    </main>
  );
}
