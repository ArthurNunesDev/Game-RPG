import { ArrowLeft, Check, Copy, Crown, DoorOpen, Eye, Play, Radio, Skull, Square, Swords, Trash2, UserMinus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useGo, useTransitionHold } from "../app/Transition";
import { InlineLoader } from "../app/LoadingScreen";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useAuth } from "../contexts/AuthContext";
import { CLASSES } from "../game/character/classes";
import { CharacterViewer } from "../game/character/CharacterViewer";
import { MAPS, findMap } from "../game/maps";
import {
  ROLE_LABELS,
  chooseCharacter,
  deleteCampaign,
  getCampaign,
  listMembers,
  removeMember,
  subscribeCampaign,
  updateCampaign,
  type Campaign,
  type CampaignMember,
} from "../lib/campaigns";
import { DISPOSITION_LABELS, getCharacter, listCharacters, type Character } from "../lib/characters";
import type { AccountRole } from "../lib/database.types";
import { errorMessage } from "../lib/supabase";

const ROLE_ICON: Record<AccountRole, typeof Crown> = { gm: Crown, player: Swords, observer: Eye };

export default function CampaignPage() {
  const { id = "" } = useParams();
  const go = useGo();
  const { user } = useAuth();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [members, setMembers] = useState<CampaignMember[]>([]);
  const [party, setParty] = useState<Map<string, Character>>(new Map());
  const [myHeroes, setMyHeroes] = useState<Character[]>([]);
  const [npcs, setNpcs] = useState<Character[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "delete" } | { kind: "leave" } | { kind: "kick"; member: CampaignMember }>(null);

  useTransitionHold(!campaign && !error);

  const load = useCallback(async () => {
    const [loadedCampaign, loadedMembers] = await Promise.all([getCampaign(id), listMembers(id)]);
    const heroIds = loadedMembers.map((m) => m.characterId).filter((value): value is string => Boolean(value));
    const heroes = await Promise.all(heroIds.map((heroId) => getCharacter(heroId).catch(() => null)));
    setCampaign(loadedCampaign);
    setMembers(loadedMembers);
    setParty(new Map(heroes.filter((h): h is Character => h !== null).map((h) => [h.id, h])));
  }, [id]);

  useEffect(() => {
    let active = true;
    load().catch((loadError: unknown) => active && setError(errorMessage(loadError, "Campanha indisponível.")));
    // Lobby ao vivo: entradas, saídas, escolha de herói e início da sessão.
    const unsubscribe = subscribeCampaign(id, () => void load().catch(() => undefined));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [id, load]);

  const me = members.find((m) => m.userId === user?.id) ?? null;
  const isGm = campaign?.owner_id === user?.id;

  useEffect(() => {
    if (!user || !me) return;
    if (me.role !== "observer") void listCharacters("hero", user.id).then(setMyHeroes).catch(() => undefined);
    if (isGm) void listCharacters("npc", user.id).then(setNpcs).catch(() => undefined);
  }, [user, me?.role, isGm]);

  const partyHeroes = useMemo(() => members.flatMap((m) => (m.characterId && party.get(m.characterId) ? [party.get(m.characterId)!] : [])), [members, party]);
  const focused = partyHeroes.find((h) => h.id === focusId) ?? partyHeroes[0] ?? null;

  if (error) {
    return (
      <div className="empty-card frame">
        <h3>Não foi possível abrir</h3>
        <p className="muted">{error}</p>
        <button type="button" className="btn" onClick={() => go("/campaigns")}>Voltar</button>
      </div>
    );
  }
  if (!campaign || !me) return <InlineLoader label="Abrindo a campanha..." />;

  const map = findMap(campaign.map_id);
  const live = campaign.session_status === "live";

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await load();
    } catch (actionError) {
      setError(errorMessage(actionError, "A ação falhou."));
    } finally {
      setBusy(false);
    }
  }

  async function copyPin() {
    if (!campaign) return;
    await navigator.clipboard.writeText(campaign.pin);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="campaign-page">
      <header
        className="campaign-hero frame"
        style={map ? { backgroundImage: `linear-gradient(90deg, rgb(var(--panel-deep-rgb) / 0.96) 30%, rgb(var(--panel-deep-rgb) / 0.55)), linear-gradient(135deg, ${map.palette[0]}, ${map.palette[1]})` } : undefined}
      >
        <button type="button" className="btn btn-ghost" onClick={() => go("/campaigns", { label: "Voltando às campanhas" })}>
          <ArrowLeft size={15} /> Campanhas
        </button>
        <div className="campaign-hero-copy">
          <p className="eyebrow">{isGm ? "Você é o mestre" : `Você participa como ${ROLE_LABELS[me.role].toLowerCase()}`}</p>
          <h2>{campaign.title}</h2>
          {campaign.description && <p className="muted">{campaign.description}</p>}
          <div className="campaign-meta">
            <span className={live ? "live-pill" : "tag"}>{live ? <><Radio size={12} /> Sessão ao vivo</> : "Sessão fechada"}</span>
            <span className="tag">{map ? `Mapa: ${map.name}` : "Sem mapa"}</span>
            <button type="button" className="pin-chip" onClick={() => void copyPin()} title="Copiar PIN">
              PIN <strong>{campaign.pin}</strong> {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>
        <div className="campaign-hero-actions">
          {isGm ? (
            <>
              {live ? (
                <button type="button" className="btn" disabled={busy} onClick={() => void run(() => updateCampaign(campaign.id, { session_status: "idle" }))}>
                  <Square size={15} /> Encerrar sessão
                </button>
              ) : (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(() => updateCampaign(campaign.id, { session_status: "live" }))}>
                  <Play size={15} /> Iniciar sessão
                </button>
              )}
              <button type="button" className="btn btn-danger" onClick={() => setConfirm({ kind: "delete" })}>
                <Trash2 size={15} /> Excluir
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirm({ kind: "leave" })}>
              <DoorOpen size={15} /> Sair da campanha
            </button>
          )}
        </div>
      </header>

      {live && (
        <div className="live-banner frame-lite">
          <Radio size={18} />
          <div>
            <strong>A sessão está aberta.</strong>
            <p className="muted small">O grupo já está reunido. Enquanto o mapa da sessão não fica pronto, entrem juntos no campo de treino: todos da campanha caem na mesma sala.</p>
          </div>
          <button type="button" className="btn btn-small" onClick={() => go(`/arena?room=c-${campaign.id}${campaign.map_id ? `&map=${campaign.map_id}` : ""}${me.characterId ? `&character=${me.characterId}` : ""}`, { label: "Entrando no treino do grupo" })}>
            Treinar em grupo
          </button>
        </div>
      )}

      <div className="campaign-grid">
        <section className="frame campaign-party">
          <div className="panel-heading">
            <h3>Grupo</h3>
            <span className="muted small">{partyHeroes.length} {partyHeroes.length === 1 ? "herói" : "heróis"}</span>
          </div>
          <div className="party-stage">
            {focused ? (
              <>
                <CharacterViewer appearance={focused.appearance} autoRotate interactive={false} />
                <div className="stage-caption small-caption">
                  <h3>{focused.name}</h3>
                  <p className="muted small">{CLASSES[focused.classId].name} · Nível {focused.sheet.progression.level}</p>
                </div>
              </>
            ) : (
              <p className="muted center-note">Nenhum herói escolhido ainda.</p>
            )}
          </div>
          {partyHeroes.length > 1 && (
            <div className="party-chips">
              {partyHeroes.map((hero) => (
                <button key={hero.id} type="button" className={hero.id === focused?.id ? "chip active" : "chip"} onClick={() => setFocusId(hero.id)}>
                  {hero.name}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="frame campaign-members">
          <div className="panel-heading">
            <h3>Participantes</h3>
            <span className="muted small">{members.length}</span>
          </div>
          <ul className="member-list">
            {members.map((member) => {
              const Icon = ROLE_ICON[member.role];
              const hero = member.characterId ? party.get(member.characterId) : undefined;
              const isMe = member.userId === user?.id;
              return (
                <li key={member.userId} className="member">
                  <span className={`member-role role-${member.role}`}><Icon size={14} /></span>
                  <span className="member-copy">
                    <strong>{member.displayName}{isMe && <small> (você)</small>}</strong>
                    <small>{ROLE_LABELS[member.role]}{hero ? ` · ${hero.name}, ${CLASSES[hero.classId].name}` : member.role === "player" ? " · sem herói" : ""}</small>
                  </span>
                  {isGm && member.role !== "gm" && (
                    <button type="button" className="icon-btn" title="Remover da campanha" aria-label={`Remover ${member.displayName}`} onClick={() => setConfirm({ kind: "kick", member })}>
                      <UserMinus size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {me.role !== "observer" && (
            <label className="sheet-field wide hero-choice">
              <span>Seu herói nesta campanha</span>
              <select
                value={me.characterId ?? ""}
                disabled={busy}
                onChange={(e) => void run(() => chooseCharacter(campaign.id, me.userId, e.target.value || null))}
              >
                <option value="">— Nenhum —</option>
                {myHeroes.map((hero) => <option key={hero.id} value={hero.id}>{hero.name} ({CLASSES[hero.classId].name})</option>)}
              </select>
              {myHeroes.length === 0 && (
                <small className="muted">
                  Você ainda não tem heróis. <button type="button" className="link-btn" onClick={() => go("/characters/new", { label: "Abrindo o criador" })}>Criar agora</button>
                </small>
              )}
            </label>
          )}
        </section>

        {isGm && (
          <>
            <section className="frame campaign-maps">
              <div className="panel-heading">
                <h3>Mapa da sessão</h3>
              </div>
              <div className="map-picker">
                {MAPS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    disabled={busy}
                    className={campaign.map_id === option.id ? "map-chip active" : "map-chip"}
                    style={{ backgroundImage: `linear-gradient(135deg, ${option.palette[0]}, ${option.palette[1]})` }}
                    onClick={() => void run(() => updateCampaign(campaign.id, { map_id: option.id }))}
                  >
                    <strong>{option.name}</strong>
                    <small>{option.biome} · {option.available ? "Disponível" : "Em breve"}</small>
                  </button>
                ))}
              </div>
            </section>

            <section className="frame campaign-npcs">
              <div className="panel-heading">
                <h3>Bestiário</h3>
                <button type="button" className="btn btn-small" onClick={() => go("/bestiary", { label: "Abrindo o bestiário" })}>
                  <Skull size={14} /> Gerenciar
                </button>
              </div>
              {npcs.length === 0 ? (
                <p className="muted small">Crie inimigos e aliados no bestiário para usá-los nas batalhas.</p>
              ) : (
                <ul className="npc-list">
                  {npcs.slice(0, 8).map((npc) => (
                    <li key={npc.id}>
                      <button type="button" className="npc-row" onClick={() => go(`/bestiary/${npc.id}/sheet`, { label: "Abrindo a ficha" })}>
                        <span>{npc.name}</span>
                        <span className={`tag tag-${npc.disposition ?? "neutral"}`}>{npc.disposition ? DISPOSITION_LABELS[npc.disposition] : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      {confirm && (
        <ConfirmDialog
          title={confirm.kind === "delete" ? "Excluir a campanha?" : confirm.kind === "leave" ? "Sair da campanha?" : `Remover ${confirm.member.displayName}?`}
          message={
            confirm.kind === "delete"
              ? "Todos os participantes perdem o acesso. Os personagens continuam existindo."
              : confirm.kind === "leave"
                ? "Você pode voltar depois usando o PIN."
                : "A pessoa pode voltar usando o PIN, se ainda tiver."
          }
          confirmLabel={confirm.kind === "delete" ? "Excluir" : confirm.kind === "leave" ? "Sair" : "Remover"}
          danger
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const current = confirm;
            setConfirm(null);
            if (current.kind === "delete") void deleteCampaign(campaign.id).then(() => go("/campaigns", { replace: true, label: "Voltando às campanhas" })).catch((e: unknown) => setError(errorMessage(e, "Falha ao excluir.")));
            else if (current.kind === "leave") void removeMember(campaign.id, me.userId).then(() => go("/campaigns", { replace: true, label: "Voltando às campanhas" })).catch((e: unknown) => setError(errorMessage(e, "Falha ao sair.")));
            else void run(() => removeMember(campaign.id, current.member.userId));
          }}
        />
      )}
    </div>
  );
}
