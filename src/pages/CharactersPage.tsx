import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { SOURCE_LABELS } from "../game/character/catalog";
import { MAX_CHARACTERS, deleteCharacter, listCharacters, type Character } from "../lib/characters";
import { errorMessage } from "../lib/supabase";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; characters: Character[] };

export default function CharactersPage() {
  const { profile, signOut } = useAuth();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listCharacters()
      .then((characters) => active && setState({ status: "ready", characters }))
      .catch((error: unknown) => active && setState({ status: "error", message: errorMessage(error, "Falha ao carregar personagens.") }));
    return () => {
      active = false;
    };
  }, []);

  async function handleDelete(character: Character) {
    if (!window.confirm(`Excluir "${character.name}"? Isso não pode ser desfeito.`)) return;
    setDeletingId(character.id);
    try {
      await deleteCharacter(character.id);
      setState((current) =>
        current.status === "ready"
          ? { status: "ready", characters: current.characters.filter((c) => c.id !== character.id) }
          : current,
      );
    } catch (error) {
      window.alert(errorMessage(error, "Não foi possível excluir."));
    } finally {
      setDeletingId(null);
    }
  }

  const atLimit = state.status === "ready" && state.characters.length >= MAX_CHARACTERS;

  return (
    <main className="page">
      <header className="topbar">
        <p className="brand">Game RPG</p>
        <div className="topbar-actions">
          <span className="muted">{profile?.display_name}</span>
          <button className="button ghost" type="button" onClick={() => void signOut()}>Sair</button>
        </div>
      </header>

      <section className="page-header">
        <div>
          <p className="eyebrow">Seus heróis</p>
          <h1>Personagens</h1>
        </div>
        {atLimit ? (
          <span className="muted">Limite de {MAX_CHARACTERS} personagens</span>
        ) : (
          <Link className="button primary" to="/characters/new">Criar personagem</Link>
        )}
      </section>

      {state.status === "loading" && <p className="muted">Carregando...</p>}
      {state.status === "error" && <p className="alert" role="alert">{state.message}</p>}
      {state.status === "ready" && state.characters.length === 0 && (
        <div className="panel empty">
          <p>Nenhum personagem ainda.</p>
          <Link className="button primary" to="/characters/new">Criar o primeiro</Link>
        </div>
      )}
      {state.status === "ready" && state.characters.length > 0 && (
        <ul className="character-grid">
          {state.characters.map((character) => (
            <li key={character.id} className="panel character-card">
              <div>
                <h2>{character.name}</h2>
                <p className="muted">
                  {SOURCE_LABELS[character.appearance.parts.body]} · atualizado em{" "}
                  {new Date(character.updatedAt).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <div className="card-actions">
                <Link className="button" to={`/characters/${character.id}`}>Editar</Link>
                <button
                  className="button danger"
                  type="button"
                  disabled={deletingId === character.id}
                  onClick={() => void handleDelete(character)}
                >
                  Excluir
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
