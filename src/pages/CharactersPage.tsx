import { ArrowLeft, Pencil, Plus, Swords, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { TransitionLink, useGo, useTransitionHold } from "../app/Transition";
import { InlineLoader } from "../app/LoadingScreen";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { AttributeBars } from "../components/AttributeBars";
import { useAuth } from "../contexts/AuthContext";
import { CLASSES } from "../game/character/classes";
import { CharacterViewer } from "../game/character/CharacterViewer";
import { MAX_CHARACTERS, deleteCharacter, listCharacters, type Character } from "../lib/characters";
import { errorMessage } from "../lib/supabase";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; characters: Character[] };

export default function CharactersPage() {
  const go = useGo();
  const { profile } = useAuth();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");

  useTransitionHold(state.status === "loading");

  useEffect(() => {
    let active = true;
    listCharacters()
      .then((characters) => {
        if (!active) return;
        setState({ status: "ready", characters });
        setSelectedId(characters[0]?.id ?? null);
      })
      .catch((error: unknown) => active && setState({ status: "error", message: errorMessage(error, "Falha ao carregar personagens.") }));
    return () => {
      active = false;
    };
  }, []);

  async function confirmDelete() {
    if (!pendingDelete || state.status !== "ready") return;
    setDeleting(true);
    try {
      await deleteCharacter(pendingDelete.id);
      const remaining = state.characters.filter((c) => c.id !== pendingDelete.id);
      setState({ status: "ready", characters: remaining });
      setSelectedId(remaining[0]?.id ?? null);
      setPendingDelete(null);
    } catch (error) {
      setNotice(errorMessage(error, "Não foi possível excluir."));
    } finally {
      setDeleting(false);
    }
  }

  const characters = state.status === "ready" ? state.characters : [];
  const selected = characters.find((c) => c.id === selectedId) ?? null;
  const emptySlots = Math.max(0, MAX_CHARACTERS - characters.length);

  return (
    <main className="select-screen">
      <header className="screen-topbar">
        <TransitionLink to="/" className="btn btn-ghost" label="Voltando ao acampamento">
          <ArrowLeft size={16} /> Menu
        </TransitionLink>
        <div className="topbar-title">
          <p className="eyebrow">Seleção de personagem</p>
          <h1>Seus heróis</h1>
        </div>
        <span className="topbar-user">{profile?.display_name}</span>
      </header>

      <section className="select-stage">
        {selected ? (
          <>
            <CharacterViewer appearance={selected.appearance} autoRotate interactive />
            <div className="stage-caption">
              <p className="eyebrow">{CLASSES[selected.classId].role}</p>
              <h2>{selected.name}</h2>
              <p className="muted">{CLASSES[selected.classId].name}</p>
            </div>
          </>
        ) : (
          state.status === "ready" && (
            <div className="stage-empty">
              <p className="eyebrow">Nenhum herói ainda</p>
              <h2>Toda lenda começa com um nome</h2>
              <button type="button" className="btn btn-primary" onClick={() => go("/characters/new", { label: "Abrindo o criador" })}>
                <Plus size={16} /> Criar personagem
              </button>
            </div>
          )
        )}
      </section>

      <aside className="select-panel frame">
        {state.status === "loading" && <InlineLoader label="Consultando os registros..." />}
        {state.status === "error" && <p className="alert" role="alert">{state.message}</p>}

        {state.status === "ready" && (
          <>
            <div className="panel-heading">
              <h2>Personagens</h2>
              <span className="muted tabular">{characters.length}/{MAX_CHARACTERS}</span>
            </div>

            <ul className="slot-list">
              {characters.map((character) => (
                <li key={character.id}>
                  <button
                    type="button"
                    className={character.id === selectedId ? "slot active" : "slot"}
                    onClick={() => setSelectedId(character.id)}
                  >
                    <span className="slot-name">{character.name}</span>
                    <span className="slot-class">{CLASSES[character.classId].name}</span>
                  </button>
                </li>
              ))}
              {emptySlots > 0 && (
                <li>
                  <button type="button" className="slot slot-new" onClick={() => go("/characters/new", { label: "Abrindo o criador" })}>
                    <Plus size={16} />
                    <span>Novo personagem</span>
                  </button>
                </li>
              )}
            </ul>

            {selected && (
              <div className="selected-details">
                <AttributeBars classId={selected.classId} attributes={selected.attributes} compact />
                {notice && <p className="form-error">{notice}</p>}
                <div className="detail-actions">
                  <button type="button" className="btn btn-primary btn-block" disabled title="A aventura chega na próxima atualização">
                    <Swords size={16} /> Jogar <small>(em breve)</small>
                  </button>
                  <div className="row">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => go(`/characters/${selected.id}`, { label: "Abrindo o criador" })}
                    >
                      <Pencil size={15} /> Editar
                    </button>
                    <button type="button" className="btn btn-danger" onClick={() => setPendingDelete(selected)}>
                      <Trash2 size={15} /> Excluir
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </aside>

      {pendingDelete && (
        <ConfirmDialog
          title={`Excluir ${pendingDelete.name}?`}
          message="O personagem será apagado para sempre. Essa ação não pode ser desfeita."
          confirmLabel="Excluir"
          danger
          busy={deleting}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </main>
  );
}
