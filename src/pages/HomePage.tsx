import { Castle, Dices, Map as MapIcon, Radio, Skull, Sparkles, Swords, Users, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useGo } from "../app/Transition";
import { useAuth } from "../contexts/AuthContext";
import { findMap } from "../game/maps";
import { listCampaigns, type Campaign } from "../lib/campaigns";
import { listCharacters } from "../lib/characters";
import type { AccountRole } from "../lib/database.types";
import { JoinByPin } from "./CampaignsPage";

interface QuickAction {
  readonly title: string;
  readonly text: string;
  readonly icon: LucideIcon;
  readonly to: string;
  readonly label: string;
}

const ACTIONS: Record<AccountRole, readonly QuickAction[]> = {
  gm: [
    { title: "Nova campanha", text: "Crie a mesa e compartilhe o PIN.", icon: Castle, to: "/campaigns", label: "Abrindo campanhas" },
    { title: "Criar inimigo", text: "Monte criaturas com aparência e ficha.", icon: Skull, to: "/bestiary/new", label: "Abrindo o criador" },
    { title: "Escolher mapa", text: "Veja os cenários disponíveis.", icon: MapIcon, to: "/maps", label: "Abrindo mapas" },
    { title: "Campo de treino", text: "Teste heróis e criaturas num mapa aleatório.", icon: Swords, to: "/arena", label: "Gerando o campo de treino" },
  ],
  player: [
    { title: "Criar herói", text: "Aparência, classe e atributos.", icon: Sparkles, to: "/characters/new", label: "Abrindo o criador" },
    { title: "Meus heróis", text: "Fichas e habilidades.", icon: Users, to: "/characters", label: "Reunindo seus heróis" },
    { title: "Campanhas", text: "Entre na mesa do mestre.", icon: Castle, to: "/campaigns", label: "Abrindo campanhas" },
    { title: "Campo de treino", text: "Teste habilidades num mapa aleatório.", icon: Swords, to: "/arena", label: "Gerando o campo de treino" },
  ],
  observer: [
    { title: "Campanhas", text: "Acompanhe as mesas em que entrou.", icon: Castle, to: "/campaigns", label: "Abrindo campanhas" },
    { title: "Rolar dados", text: "Brinque com os dados.", icon: Dices, to: "/dice", label: "Pegando os dados" },
    { title: "Campo de treino", text: "Experimente as classes num mapa aleatório.", icon: Swords, to: "/arena", label: "Gerando o campo de treino" },
  ],
};

const GREETING: Record<AccountRole, string> = {
  gm: "A mesa está pronta para você conduzir.",
  player: "Sua próxima aventura espera.",
  observer: "Puxe uma cadeira e acompanhe a história.",
};

export default function HomePage() {
  const go = useGo();
  const { profile, role, user } = useAuth();
  const current: AccountRole = role ?? "player";
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [counts, setCounts] = useState({ heroes: 0, npcs: 0 });

  useEffect(() => {
    let active = true;
    void listCampaigns().then((list) => active && setCampaigns(list)).catch(() => undefined);
    if (user && current !== "observer") {
      void Promise.all([
        listCharacters("hero", user.id),
        current === "gm" ? listCharacters("npc", user.id) : Promise.resolve([]),
      ]).then(([heroes, npcs]) => active && setCounts({ heroes: heroes.length, npcs: npcs.length })).catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [user, current]);

  const live = campaigns.filter((c) => c.session_status === "live");

  return (
    <div className="page-stack">
      <section className="welcome frame">
        <div>
          <p className="eyebrow">Bem-vindo de volta</p>
          <h2>{profile?.display_name}</h2>
          <p className="muted">{GREETING[current]}</p>
        </div>
        <dl className="welcome-stats">
          <div><dt>Campanhas</dt><dd>{campaigns.length}</dd></div>
          {current !== "observer" && <div><dt>Heróis</dt><dd>{counts.heroes}</dd></div>}
          {current === "gm" && <div><dt>Criaturas</dt><dd>{counts.npcs}</dd></div>}
        </dl>
      </section>

      {live.length > 0 && (
        <section className="page-section">
          <h3>Sessões ao vivo</h3>
          <ul className="live-list">
            {live.map((campaign) => (
              <li key={campaign.id}>
                <button type="button" className="live-card frame-lite" onClick={() => go(`/campaigns/${campaign.id}`, { label: "Entrando na sessão" })}>
                  <span className="live-pill"><Radio size={12} /> Ao vivo</span>
                  <strong>{campaign.title}</strong>
                  <span className="muted small">{findMap(campaign.map_id)?.name ?? "Sem mapa"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="page-section">
        <h3>Atalhos</h3>
        <ul className="quick-grid">
          {ACTIONS[current].map(({ title, text, icon: Icon, to, label }) => (
            <li key={title}>
              <button type="button" className="quick-card frame-lite" onClick={() => go(to, { label })}>
                <span className="quick-icon"><Icon size={20} /></span>
                <strong>{title}</strong>
                <span className="muted small">{text}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {current !== "gm" && (
        <section className="page-section">
          <JoinByPin />
        </section>
      )}
    </div>
  );
}
