import { FileText, Paintbrush, Plus, Skull, Swords, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useGo, useTransitionHold } from "../app/Transition";
import { InlineLoader } from "../app/LoadingScreen";
import { AttributeBars } from "../components/AttributeBars";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CLASSES } from "../game/character/classes";
import { CharacterViewer } from "../game/character/CharacterViewer";
import {
  DISPOSITION_LABELS,
  MAX_CHARACTERS,
  MAX_NPCS,
  deleteCharacter,
  listCharacters,
  type Character,
  type CharacterKind,
} from "../lib/characters";
import type { NpcDisposition } from "../lib/database.types";
import { useAuth } from "../contexts/AuthContext";
import { errorMessage } from "../lib/supabase";

type Filter = "all" | NpcDisposition;

const COPY: Record<CharacterKind, { empty: string; emptyTitle: string; newLabel: string; base: string; max: number }> = {
  hero: { empty: "Nenhum herói ainda", emptyTitle: "Toda lenda começa com um nome", newLabel: "Novo herói", base: "/characters", max: MAX_CHARACTERS },
  npc: { empty: "Bestiário vazio", emptyTitle: "Prepare inimigos e aliados para suas sessões", newLabel: "Nova criatura", base: "/bestiary", max: MAX_NPCS },
};

export default function RosterPage({ kind }: { kind: CharacterKind }) {
  const go = useGo();
  const { user } = useAuth();
  const copy = COPY[kind];
  const [characters, setCharacters] = useState<Character[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [pendingDelete, setPendingDelete] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");

  useTransitionHold(characters === null && !loadError);

  useEffect(() => {
    let active = true;
    listCharacters(kind, user?.id)
      .then((list) => {
        if (!active) return;
        setCharacters(list);
        setSelectedId(list[0]?.id ?? null);
      })
      .catch((error: unknown) => active && setLoadError(errorMessage(error, "Falha ao carregar.")));
    return () => {
      active = false;
    };
  }, [kind, user?.id]);

  const visible = useMemo(
    () => (characters ?? []).filter((c) => filter === "all" || c.disposition === filter),
    [characters, filter],
  );
  const selected = (characters ?? []).find((c) => c.id === selectedId) ?? null;

  async function confirmDelete() {
    if (!pendingDelete || !characters) return;
    setDeleting(true);
    try {
      await deleteCharacter(pendingDelete.id);
      const remaining = characters.filter((c) => c.id !== pendingDelete.id);
      setCharacters(remaining);
      setSelectedId(remaining[0]?.id ?? null);
      setPendingDelete(null);
    } catch (error) {
      setNotice(errorMessage(error, "Não foi possível excluir."));
    } finally {
      setDeleting(false);
    }
  }

  const openCreator = (id?: string) => go(id ? `${copy.base}/${id}` : `${copy.base}/new`, { label: "Abrindo o criador" });
  const openSheet = (id: string) => go(`${copy.base}/${id}/sheet`, { label: "Abrindo a ficha" });

  if (loadError) return <p className="alert" role="alert">{loadError}</p>;
  if (!characters) return <InlineLoader label="Consultando os registros..." />;

  const atLimit = characters.length >= copy.max;

  return (
    <div className="roster">
      <section className="roster-stage frame">
        {selected ? (
          <>
            <CharacterViewer appearance={selected.appearance} autoRotate pageScroll />
            <div className="stage-caption">
              <p className="eyebrow">{kind === "npc" && selected.disposition ? DISPOSITION_LABELS[selected.disposition] : CLASSES[selected.classId].role}</p>
              <h2>{selected.name}</h2>
              <p className="muted">{CLASSES[selected.classId].name} · Nível {selected.sheet.progression.level}</p>
            </div>
          </>
        ) : (
          <div className="stage-empty">
            {kind === "npc" ? <Skull size={40} className="empty-icon" /> : <Users size={40} className="empty-icon" />}
            <p className="eyebrow">{copy.empty}</p>
            <h2>{copy.emptyTitle}</h2>
            <button type="button" className="btn btn-primary" onClick={() => openCreator()}>
              <Plus size={16} /> {copy.newLabel}
            </button>
          </div>
        )}
      </section>

      <aside className="roster-panel frame">
        <div className="panel-heading">
          <h2>{kind === "npc" ? "Criaturas" : "Heróis"}</h2>
          <span className="muted tabular">{characters.length}/{copy.max}</span>
        </div>

        {kind === "npc" && (
          <div className="segmented" role="tablist">
            {(["all", "enemy", "ally", "neutral"] as const).map((value) => (
              <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>
                {value === "all" ? "Todos" : DISPOSITION_LABELS[value]}
              </button>
            ))}
          </div>
        )}

        <ul className="roster-slots">
          {visible.map((character) => (
            <li key={character.id}>
              <button type="button" className={character.id === selectedId ? "roster-slot active" : "roster-slot"} onClick={() => setSelectedId(character.id)}>
                <span className="roster-slot-name">{character.name}</span>
                <span className={character.disposition ? `roster-slot-class tag tag-${character.disposition}` : "roster-slot-class"}>
                  {character.disposition ? DISPOSITION_LABELS[character.disposition] : CLASSES[character.classId].name}
                </span>
              </button>
            </li>
          ))}
          {!atLimit && (
            <li>
              <button type="button" className="roster-slot roster-slot-new" onClick={() => openCreator()}>
                <Plus size={16} /> <span>{copy.newLabel}</span>
              </button>
            </li>
          )}
        </ul>

        {selected && (
          <div className="selected-details">
            <AttributeBars classId={selected.classId} attributes={selected.attributes} compact />
            {notice && <p className="form-error">{notice}</p>}
            <div className="detail-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={() => openSheet(selected.id)}>
                <FileText size={16} /> Abrir ficha
              </button>
              {kind === "hero" && (
                <button type="button" className="btn btn-block" onClick={() => go(`/arena?character=${selected.id}`, { label: "Gerando o campo de treino" })}>
                  <Swords size={15} /> Testar no campo de treino
                </button>
              )}
              <div className="row">
                <button type="button" className="btn" onClick={() => openCreator(selected.id)}>
                  <Paintbrush size={15} /> Aparência
                </button>
                <button type="button" className="btn btn-danger" onClick={() => setPendingDelete(selected)}>
                  <Trash2 size={15} /> Excluir
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>

      {pendingDelete && (
        <ConfirmDialog
          title={`Excluir ${pendingDelete.name}?`}
          message="O personagem e a ficha serão apagados para sempre."
          confirmLabel="Excluir"
          danger
          busy={deleting}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
