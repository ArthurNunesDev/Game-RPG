import { Check, Crown, Eye, Swords, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useGo } from "../app/Transition";
import { useAuth } from "../contexts/AuthContext";
import { ATTRIBUTES, ATTRIBUTE_INFO, CLASSES, CLASS_GROUPS, classesInGroup } from "../game/character/classes";
import { DiceFormulaError, rollFormula, type DiceRoll } from "../game/dice";
import { MAPS } from "../game/maps";
import { ABILITY_KINDS } from "../game/sheet";
import { STATUSES, STATUS_IDS, TURN_SECONDS } from "../game/status";
import { ROLE_LABELS } from "../lib/campaigns";
import type { AccountRole } from "../lib/database.types";
import { errorMessage } from "../lib/supabase";
import { ROLE_OPTIONS } from "./RoleSelectPage";

// --- Mapas ------------------------------------------------------------------------

export function MapsPage() {
  return (
    <div className="page-stack">
      <header className="page-intro">
        <div>
          <p className="eyebrow">Cenários</p>
          <h2>Mapas</h2>
          <p className="muted">Escolha o mapa de cada campanha na tela da campanha. Os cenários jogáveis em 3D estão em produção.</p>
        </div>
      </header>
      <ul className="map-grid">
        {MAPS.map((map) => (
          <li key={map.id} className="map-card frame-lite" style={{ backgroundImage: `linear-gradient(180deg, transparent 20%, rgb(var(--panel-deep-rgb) / 0.96) 75%), linear-gradient(135deg, ${map.palette[0]}, ${map.palette[1]})` }}>
            <span className={map.available ? "tag tag-ally" : "tag"}>{map.available ? "Disponível" : "Em breve"}</span>
            <div className="map-card-body">
              <p className="eyebrow">{map.biome}</p>
              <h3>{map.name}</h3>
              <p className="muted small">{map.description}</p>
              <p className="map-meta small">Tamanho {map.size} · Nível {map.recommendedLevel}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Dados -------------------------------------------------------------------------

const QUICK_DICE = ["1d4", "1d6", "1d8", "1d10", "1d12", "1d20", "2d6", "1d100"];

export function DicePage() {
  const [formula, setFormula] = useState("1d20");
  const [history, setHistory] = useState<DiceRoll[]>([]);
  const [error, setError] = useState("");

  const roll = (value: string) => {
    setError("");
    try {
      const result = rollFormula(value);
      setHistory((current) => [result, ...current].slice(0, 20));
    } catch (rollError) {
      setError(rollError instanceof DiceFormulaError ? rollError.message : errorMessage(rollError, "Fórmula inválida."));
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    roll(formula);
  };

  const latest = history[0];

  return (
    <div className="page-stack dice-page">
      <section className="frame dice-hero">
        <div className={latest?.critical ? "dice-result crit" : latest?.fumble ? "dice-result fumble" : "dice-result"} key={history.length}>
          <span className="eyebrow">{latest ? latest.formula : "Role os dados"}</span>
          <strong className="tabular">{latest ? latest.total : "—"}</strong>
          {latest && <small className="muted">{latest.rolls.map((r) => r.value).join(" + ")}{latest.modifier ? ` ${latest.modifier > 0 ? "+" : "−"} ${Math.abs(latest.modifier)}` : ""}</small>}
          {latest?.critical && <em>Crítico!</em>}
          {latest?.fumble && <em>Falha crítica</em>}
        </div>
        <form className="dice-form" onSubmit={submit}>
          <span className="input-wrap">
            <input value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="2d6+3" aria-label="Fórmula" maxLength={40} />
          </span>
          <button type="submit" className="btn btn-primary">Rolar</button>
        </form>
        {error && <p className="form-error">{error}</p>}
        <div className="dice-quick">
          {QUICK_DICE.map((value) => (
            <button key={value} type="button" className="chip" onClick={() => { setFormula(value); roll(value); }}>{value}</button>
          ))}
        </div>
      </section>
      {history.length > 1 && (
        <section className="frame dice-history">
          <div className="panel-heading">
            <h3>Histórico</h3>
            <button type="button" className="link-btn small" onClick={() => setHistory([])}><Trash2 size={12} /> Limpar</button>
          </div>
          <ul>
            {history.slice(1).map((entry, index) => (
              <li key={`${entry.formula}-${index}`}><span>{entry.formula}</span><strong className="tabular">{entry.total}</strong></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// --- Guia ---------------------------------------------------------------------------

export function GuidePage() {
  return (
    <div className="page-stack guide">
      <header className="page-intro">
        <div>
          <p className="eyebrow">Referência rápida</p>
          <h2>Guia de regras</h2>
        </div>
      </header>
      <section className="frame guide-card">
        <h3>Atributos</h3>
        <dl className="guide-list">
          {ATTRIBUTES.map((key) => (
            <div key={key}><dt>{ATTRIBUTE_INFO[key].short} · {ATTRIBUTE_INFO[key].label}</dt><dd>{ATTRIBUTE_INFO[key].hint}</dd></div>
          ))}
        </dl>
        <p className="muted small">Modificador de um atributo = (valor − 10) ÷ 2, arredondado para baixo. Ex.: FOR 14 → +2.</p>
      </section>
      <section className="frame guide-card">
        <h3>Fórmulas de dados</h3>
        <p className="muted">Some dados, números e atributos: <code>1d20+FOR</code>, <code>2d6+1d4+3</code>, <code>1d8-1</code>. Em testes de acerto, 20 natural no d20 é crítico (soma o dano extra do crítico) e 1 natural é falha crítica.</p>
      </section>
      <section className="frame guide-card">
        <h3>Tipos de habilidade</h3>
        <dl className="guide-list">
          {ABILITY_KINDS.map((kind) => (
            <div key={kind.id}><dt>{kind.label}</dt><dd>{
              { attack: "Golpe ou disparo: teste de acerto contra a defesa do alvo, depois dano.", active: "Ação com efeito (dano, cura, condição ou utilidade).", spell: "Como a ativa, normalmente gasta mana.", reaction: "Usada fora do seu turno, em resposta a um ataque.", passive: "Sempre ativa ou disparada por uma condição." }[kind.id]
            }</dd></div>
          ))}
        </dl>
      </section>
      <section className="frame guide-card">
        <h3>Condições</h3>
        <p className="muted small">Duram alguns turnos (no campo de treino, 1 turno = {TURN_SECONDS}s). A mesma condição não acumula: renova a duração. A potência pode ser fórmula (1d4) ou número.</p>
        <dl className="guide-list">
          {STATUS_IDS.map((id) => (
            <div key={id}><dt style={{ color: STATUSES[id].color }}>{STATUSES[id].label}</dt><dd>{STATUSES[id].description} Padrão: {STATUSES[id].defaultPotency}.</dd></div>
          ))}
        </dl>
      </section>
      <section className="frame guide-card">
        <h3>Itens consumíveis</h3>
        <p className="muted">Na ficha, marque o item como consumível e escolha o efeito: recuperar vida, mana ou vigor, curar uma condição (ou todas as negativas), aplicar uma condição em si ou causar dano arremessando. No campo de treino, os quatro primeiros ficam nas teclas Q, E, R e F.</p>
      </section>
      <section className="frame guide-card">
        <h3>Classes</h3>
        {CLASS_GROUPS.map((group) => (
          <div key={group.id} className="guide-group">
            <p className="eyebrow">{group.label}</p>
            <dl className="guide-list">
              {classesInGroup(group.id).map((id) => (
                <div key={id}><dt>{CLASSES[id].name} · {CLASSES[id].role}</dt><dd>{CLASSES[id].description}</dd></div>
              ))}
            </dl>
          </div>
        ))}
      </section>
      <section className="frame guide-card">
        <h3>Papéis</h3>
        <p className="muted">O <strong>mestre</strong> cria a campanha, prepara inimigos, escolhe o mapa e abre a sessão. <strong>Jogadores</strong> entram pelo PIN e escolhem o herói que levam. <strong>Observadores</strong> entram pelo PIN só para assistir.</p>
      </section>
    </div>
  );
}

// --- Conta ----------------------------------------------------------------------------

const ROLE_ICON: Record<AccountRole, typeof Crown> = { gm: Crown, player: Swords, observer: Eye };

export function AccountPage() {
  const go = useGo();
  const { profile, role, user, setRole, updateDisplayName, signOut } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function act(action: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setMessage(errorMessage(error, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack account-page">
      <section className="frame account-card">
        <h3>Perfil</h3>
        <form className="pin-row" onSubmit={(e) => { e.preventDefault(); void act(() => updateDisplayName(name), "Nome atualizado."); }}>
          <label className="sheet-field wide">
            <span>Nome de exibição</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
          </label>
          <button type="submit" className="btn" disabled={busy || name.trim() === profile?.display_name}>Salvar</button>
        </form>
        <dl className="guide-list compact">
          <div><dt>E-mail</dt><dd>{user?.email}</dd></div>
          <div><dt>Usuário</dt><dd>@{profile?.username}</dd></div>
        </dl>
      </section>

      <section className="frame account-card">
        <h3>Papel</h3>
        <p className="muted small">Muda a interface e como você entra em campanhas novas. Nas campanhas em que já participa, o papel continua o mesmo.</p>
        <div className="role-switch">
          {ROLE_OPTIONS.map((option) => {
            const Icon = ROLE_ICON[option.id];
            return (
              <button
                key={option.id}
                type="button"
                disabled={busy}
                className={role === option.id ? "role-mini active" : "role-mini"}
                onClick={() => void act(() => setRole(option.id), `Agora você é ${ROLE_LABELS[option.id].toLowerCase()}.`)}
              >
                <Icon size={18} />
                <strong>{option.title}</strong>
                {role === option.id && <Check size={14} />}
              </button>
            );
          })}
        </div>
      </section>

      {message && <p className="form-notice" role="status">{message}</p>}

      <button type="button" className="btn btn-danger align-start" onClick={() => void signOut().then(() => go("/", { replace: true, label: "Até a próxima" }))}>
        Sair da conta
      </button>
    </div>
  );
}
