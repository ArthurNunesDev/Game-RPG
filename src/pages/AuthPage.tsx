import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, UserRound } from "lucide-react";
import { Suspense, lazy, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { TransitionLink, useGo } from "../app/Transition";
import { Emblem } from "../components/Emblem";
import { GAME_TITLE } from "../config";
import { useAuth } from "../contexts/AuthContext";
import { errorMessage, supabase } from "../lib/supabase";

const TitleScene = lazy(() => import("../game/scenes/TitleScene"));

type Mode = "login" | "signup" | "reset" | "update";

function readableError(message: string): string {
  if (/invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (/user already registered/i.test(message)) return "Este e-mail já possui uma conta.";
  if (/password should be at least/i.test(message)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/email not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
  if (/rate limit/i.test(message)) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  return message || "Não foi possível concluir a operação.";
}

const COPY: Record<Mode, { eyebrow: string; title: string; submit: string }> = {
  login: { eyebrow: "Bem-vindo de volta", title: "Entre na sua conta", submit: "Entrar" },
  signup: { eyebrow: "Sua jornada começa", title: "Crie sua conta", submit: "Criar conta" },
  reset: { eyebrow: "Recuperar acesso", title: "Recupere sua senha", submit: "Enviar instruções" },
  update: { eyebrow: "Segurança da conta", title: "Crie uma nova senha", submit: "Atualizar senha" },
};

function Field({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        {icon}
        {children}
      </span>
    </label>
  );
}

export default function AuthPage() {
  const { configured } = useAuth();
  const location = useLocation();
  const go = useGo();
  const [mode, setMode] = useState<Mode>(location.hash.includes("type=recovery") ? "update" : "login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
        go("/characters", { replace: true, label: "Reunindo seus heróis" });
      } else if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: displayName.trim() },
            emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
          },
        });
        if (authError) throw authError;
        if (data.session) go("/characters", { replace: true, label: "Reunindo seus heróis" });
        else setNotice("Conta criada! Confirme o cadastro pelo link enviado ao seu e-mail e depois entre.");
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
          : "/characters";
        go(from === "/auth" ? "/characters" : from, { replace: true, label: "Reunindo seus heróis" });
      }
    } catch (authError) {
      setError(readableError(errorMessage(authError, "")));
    } finally {
      setBusy(false);
    }
  }

  const copy = COPY[mode];
  const isNewPassword = mode === "signup" || mode === "update";

  return (
    <main className="auth-screen">
      <div className="scene-layer blurred" aria-hidden="true">
        <Suspense fallback={null}>
          <TitleScene />
        </Suspense>
      </div>
      <div className="title-shade" aria-hidden="true" />

      <TransitionLink to="/" className="btn btn-ghost corner-back" label="Voltando ao acampamento">
        <ArrowLeft size={16} /> Menu
      </TransitionLink>

      <section className="auth-card frame">
        <div className="auth-brand">
          <Emblem size={40} />
          <span>{GAME_TITLE}</span>
        </div>
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}</h1>

        {!configured && (
          <p className="alert" role="alert">
            Supabase não configurado. Copie <code>.env.example</code> para <code>.env.local</code>.
          </p>
        )}

        <form className="form" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <Field label="Nome de exibição" icon={<UserRound size={16} />}>
              <input autoComplete="nickname" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} required placeholder="Como o grupo te chama" />
            </Field>
          )}
          {mode !== "update" && (
            <Field label="E-mail" icon={<Mail size={16} />}>
              <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="voce@exemplo.com" />
            </Field>
          )}
          {mode !== "reset" && (
            <Field label="Senha" icon={<KeyRound size={16} />}>
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={isNewPassword ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={isNewPassword ? 8 : undefined}
                required
                placeholder={isNewPassword ? "Mínimo de 8 caracteres" : "Sua senha"}
              />
              <button type="button" className="icon-btn" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}>
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </Field>
          )}
          {mode === "login" && (
            <button className="link-btn align-end" type="button" onClick={() => switchMode("reset")}>
              Esqueci minha senha
            </button>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="form-notice" role="status">{notice}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy || !configured}>
            {busy ? "Aguarde..." : copy.submit}
          </button>
        </form>

        <div className="auth-switch">
          {mode === "login" && (
            <>Ainda não tem conta? <button type="button" className="link-btn" onClick={() => switchMode("signup")}>Criar conta</button></>
          )}
          {mode === "signup" && (
            <>Já tem conta? <button type="button" className="link-btn" onClick={() => switchMode("login")}>Entrar</button></>
          )}
          {mode === "reset" && (
            <button type="button" className="link-btn" onClick={() => switchMode("login")}>Voltar para o login</button>
          )}
        </div>
      </section>
    </main>
  );
}
