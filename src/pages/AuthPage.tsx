import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { errorMessage, supabase } from "../lib/supabase";

type Mode = "login" | "signup" | "reset" | "update";

function readableError(message: string): string {
  if (/invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (/user already registered/i.test(message)) return "Este e-mail já possui uma conta.";
  if (/password should be at least/i.test(message)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/email not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
  return message || "Não foi possível concluir a operação.";
}

const COPY: Record<Mode, { eyebrow: string; title: string; submit: string }> = {
  login: { eyebrow: "Bem-vindo de volta", title: "Entre na sua conta", submit: "Entrar" },
  signup: { eyebrow: "Sua jornada começa", title: "Crie sua conta", submit: "Criar conta" },
  reset: { eyebrow: "Recuperar acesso", title: "Recupere sua senha", submit: "Enviar instruções" },
  update: { eyebrow: "Segurança da conta", title: "Crie uma nova senha", submit: "Atualizar senha" },
};

export default function AuthPage() {
  const { configured } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(location.hash.includes("type=recovery") ? "update" : "login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) return undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "PASSWORD_RECOVERY") return;
      setMode("update");
      setNotice("Defina uma nova senha para sua conta.");
      setError("");
    });
    return () => subscription.unsubscribe();
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!supabase) {
      setError("Configure as variáveis do Supabase no arquivo .env.local.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "update") {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        navigate("/", { replace: true });
      } else if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (authError) throw authError;
        if (data.session) navigate("/", { replace: true });
        else setNotice("Conta criada. Confirme o cadastro pelo e-mail e depois entre.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}auth`,
        });
        if (authError) throw authError;
        setNotice("Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        const state: unknown = location.state;
        const from = typeof state === "object" && state !== null && "from" in state && typeof state.from === "string"
          ? state.from
          : "/";
        navigate(from === "/auth" ? "/" : from, { replace: true });
      }
    } catch (authError) {
      setError(readableError(errorMessage(authError, "")));
    } finally {
      setBusy(false);
    }
  }

  const copy = COPY[mode];
  const needsPassword = mode !== "reset";
  const isNewPassword = mode === "signup" || mode === "update";

  return (
    <main className="center-screen auth-screen">
      <section className="panel auth-card">
        <p className="brand">Game RPG</p>
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}</h1>

        {!configured && (
          <p className="alert" role="alert">
            Supabase não configurado. Copie <code>.env.example</code> para <code>.env.local</code>, preencha e reinicie o Vite.
          </p>
        )}

        <form className="form" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label className="field">
              <span>Nome de exibição</span>
              <input autoComplete="nickname" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} required />
            </label>
          )}
          {mode !== "update" && (
            <label className="field">
              <span>E-mail</span>
              <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
          )}
          {needsPassword && (
            <label className="field">
              <span>Senha</span>
              <input
                type="password"
                autoComplete={isNewPassword ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={isNewPassword ? 8 : undefined}
                required
              />
            </label>
          )}
          {mode === "login" && (
            <button className="link-button align-end" type="button" onClick={() => switchMode("reset")}>
              Esqueci minha senha
            </button>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="form-notice" role="status">{notice}</p>}
          <button className="button primary" type="submit" disabled={busy || !configured}>
            {busy ? "Aguarde..." : copy.submit}
          </button>
        </form>

        <div className="auth-switch">
          {mode === "login" && (
            <>Ainda não tem conta? <button type="button" className="link-button" onClick={() => switchMode("signup")}>Criar conta</button></>
          )}
          {mode === "signup" && (
            <>Já tem conta? <button type="button" className="link-button" onClick={() => switchMode("login")}>Entrar</button></>
          )}
          {mode === "reset" && (
            <button type="button" className="link-button" onClick={() => switchMode("login")}>← Voltar para o login</button>
          )}
        </div>
      </section>
    </main>
  );
}
