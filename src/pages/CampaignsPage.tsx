import { Castle, KeyRound, Plus, Radio, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useGo, useTransitionHold } from "../app/Transition";
import { InlineLoader } from "../app/LoadingScreen";
import { useAuth } from "../contexts/AuthContext";
import { MAPS, findMap } from "../game/maps";
import { createCampaign, joinCampaign, listCampaigns, type Campaign } from "../lib/campaigns";
import { errorMessage } from "../lib/supabase";

export function JoinByPin({ compact = false }: { compact?: boolean }) {
  const go = useGo();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const id = await joinCampaign(pin);
      go(`/campaigns/${id}`, { label: "Entrando na campanha" });
    } catch (joinError) {
      setError(errorMessage(joinError, "Não foi possível entrar."));
      setBusy(false);
    }
  }

  return (
    <form className={compact ? "pin-form compact" : "pin-form frame"} onSubmit={(e) => void submit(e)}>
      {!compact && (
        <div>
          <h3>Entrar com PIN</h3>
          <p className="muted small">Peça ao mestre o código de 8 caracteres da campanha.</p>
        </div>
      )}
      <div className="pin-row">
        <span className="input-wrap">
          <KeyRound size={16} />
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
            placeholder="EX.: K7M2QX9P"
            aria-label="PIN da campanha"
            className="pin-input"
            autoComplete="off"
          />
        </span>
        <button type="submit" className="btn btn-primary" disabled={busy || pin.length !== 8}>
          {busy ? "Entrando..." : "Entrar"}
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </form>
  );
}

function CreateCampaignDialog({ onClose }: { onClose(): void }) {
  const go = useGo();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mapId, setMapId] = useState<string | null>(MAPS[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const campaign = await createCampaign({ title, description, mapId });
      go(`/campaigns/${campaign.id}`, { label: "Preparando a mesa" });
    } catch (createError) {
      setError(errorMessage(createError, "Não foi possível criar."));
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <form className="modal modal-wide frame" role="dialog" aria-modal="true" aria-labelledby="new-campaign" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)}>
        <button type="button" className="icon-btn modal-close" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
        <p className="eyebrow">Nova campanha</p>
        <h2 id="new-campaign">Prepare a mesa</h2>
        <label className="sheet-field wide">
          <span>Nome da campanha</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required placeholder="A Maldição de Pedravale" autoFocus />
        </label>
        <label className="sheet-field wide">
          <span>Descrição (opcional)</span>
          <textarea rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Gancho da aventura, tom, regras da casa..." />
        </label>
        <div className="sheet-field wide">
          <span>Mapa inicial</span>
          <div className="map-picker">
            {MAPS.map((map) => (
              <button
                key={map.id}
                type="button"
                className={mapId === map.id ? "map-chip active" : "map-chip"}
                style={{ backgroundImage: `linear-gradient(135deg, ${map.palette[0]}, ${map.palette[1]})` }}
                onClick={() => setMapId(map.id)}
              >
                <strong>{map.name}</strong>
                <small>{map.biome}</small>
              </button>
            ))}
          </div>
          <small className="muted">Os mapas jogáveis chegam em breve; dá para trocar a qualquer momento.</small>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Criando..." : "Criar campanha"}</button>
        </div>
      </form>
    </div>
  );
}

export default function CampaignsPage() {
  const go = useGo();
  const { role, user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  useTransitionHold(campaigns === null && !error);

  useEffect(() => {
    let active = true;
    listCampaigns()
      .then((list) => active && setCampaigns(list))
      .catch((loadError: unknown) => active && setError(errorMessage(loadError, "Falha ao carregar campanhas.")));
    return () => {
      active = false;
    };
  }, []);

  const isGm = role === "gm";

  return (
    <div className="page-stack">
      <header className="page-intro">
        <div>
          <p className="eyebrow">{isGm ? "Suas mesas" : "Onde você joga"}</p>
          <h2>Campanhas</h2>
          <p className="muted">{isGm ? "Crie campanhas, compartilhe o PIN e inicie as sessões." : "Entre nas campanhas do mestre usando o PIN."}</p>
        </div>
        {isGm && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> Nova campanha
          </button>
        )}
      </header>

      <JoinByPin />

      {error && <p className="alert">{error}</p>}
      {!campaigns && !error && <InlineLoader label="Procurando campanhas..." />}
      {campaigns && campaigns.length === 0 && (
        <div className="empty-card frame">
          <Castle size={36} className="empty-icon" />
          <h3>{isGm ? "Nenhuma campanha ainda" : "Você ainda não entrou em nenhuma campanha"}</h3>
          <p className="muted">{isGm ? "Crie a primeira e mande o PIN para o grupo." : "Use o PIN que o mestre compartilhar."}</p>
        </div>
      )}

      {campaigns && campaigns.length > 0 && (
        <ul className="card-grid">
          {campaigns.map((campaign) => {
            const map = findMap(campaign.map_id);
            const owner = campaign.owner_id === user?.id;
            return (
              <li key={campaign.id}>
                <button
                  type="button"
                  className="campaign-card frame-lite"
                  style={map ? { backgroundImage: `linear-gradient(180deg, transparent, rgb(10 8 6 / 0.95) 70%), linear-gradient(135deg, ${map.palette[0]}, ${map.palette[1]})` } : undefined}
                  onClick={() => go(`/campaigns/${campaign.id}`, { label: "Abrindo a campanha" })}
                >
                  <span className="campaign-badges">
                    {campaign.session_status === "live" && <span className="live-pill"><Radio size={12} /> Ao vivo</span>}
                    <span className="tag">{owner ? "Mestre" : "Participante"}</span>
                  </span>
                  <strong className="campaign-title">{campaign.title}</strong>
                  <span className="muted small">{map ? map.name : "Sem mapa"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <CreateCampaignDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
