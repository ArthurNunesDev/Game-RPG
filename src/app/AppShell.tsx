import {
  BookOpen,
  Castle,
  Crown,
  Dices,
  Eye,
  Home,
  LogOut,
  Map as MapIcon,
  Menu,
  Settings,
  Skull,
  Swords,
  Target,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Emblem } from "../components/Emblem";
import { GAME_TITLE, GAME_VERSION } from "../config";
import { useAuth } from "../contexts/AuthContext";
import { ROLE_LABELS } from "../lib/campaigns";
import type { AccountRole } from "../lib/database.types";
import { useOpenSettings } from "../settings/SettingsHost";
import { TransitionLink, useGo } from "./Transition";

interface NavItem {
  readonly to: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly roles?: readonly AccountRole[];
  readonly end?: boolean;
}

const NAVIGATION: ReadonlyArray<{ label: string; items: readonly NavItem[] }> = [
  {
    label: "Aventura",
    items: [
      { to: "/home", label: "Início", icon: Home, end: true },
      { to: "/campaigns", label: "Campanhas", icon: Castle },
      { to: "/arena", label: "Campo de treino", icon: Target },
    ],
  },
  {
    label: "Personagens",
    items: [
      { to: "/characters", label: "Meus heróis", icon: Users, roles: ["gm", "player"] },
      { to: "/bestiary", label: "Bestiário", icon: Skull, roles: ["gm"] },
    ],
  },
  {
    label: "Mestre",
    items: [{ to: "/maps", label: "Mapas", icon: MapIcon, roles: ["gm"] }],
  },
  {
    label: "Ferramentas",
    items: [
      { to: "/dice", label: "Rolar dados", icon: Dices },
      { to: "/guide", label: "Guia de regras", icon: BookOpen },
    ],
  },
];

const ROLE_ICON: Record<AccountRole, LucideIcon> = { gm: Crown, player: Swords, observer: Eye };

const TITLES: ReadonlyArray<[RegExp, string]> = [
  [/^\/home/, "Início"],
  [/^\/campaigns\/.+/, "Campanha"],
  [/^\/campaigns/, "Campanhas"],
  [/^\/characters\/.+\/sheet/, "Ficha"],
  [/^\/characters/, "Meus heróis"],
  [/^\/bestiary\/.+\/sheet/, "Ficha do NPC"],
  [/^\/bestiary/, "Bestiário"],
  [/^\/maps/, "Mapas"],
  [/^\/dice/, "Rolar dados"],
  [/^\/guide/, "Guia de regras"],
  [/^\/account/, "Conta"],
];

export function AppShell() {
  const { profile, role, signOut } = useAuth();
  const location = useLocation();
  const go = useGo();
  const [open, setOpen] = useState(false);
  const openSettings = useOpenSettings();
  const currentRole: AccountRole = role ?? "player";
  const RoleIcon = ROLE_ICON[currentRole];
  const title = TITLES.find(([pattern]) => pattern.test(location.pathname))?.[1] ?? GAME_TITLE;

  const close = () => setOpen(false);

  return (
    <div className={`shell role-${currentRole}`}>
      {open && <button type="button" className="shell-backdrop" aria-label="Fechar menu" onClick={close} />}

      <aside className={open ? "sidebar open" : "sidebar"}>
        <div className="sidebar-brand">
          <TransitionLink to="/" label="Voltando ao acampamento" className="sidebar-logo">
            <Emblem size={34} />
            <span>{GAME_TITLE}</span>
          </TransitionLink>
          <button type="button" className="icon-btn sidebar-close" aria-label="Fechar menu" onClick={close}>
            <X size={18} />
          </button>
        </div>

        <div className={`role-badge role-badge-${currentRole}`}>
          <RoleIcon size={15} />
          <span>{ROLE_LABELS[currentRole]}</span>
        </div>

        <nav className="sidebar-nav">
          {NAVIGATION.map((group) => {
            const items = group.items.filter((item) => !item.roles || item.roles.includes(currentRole));
            if (items.length === 0) return null;
            return (
              <div key={group.label} className="nav-group">
                <p className="nav-heading">{group.label}</p>
                {items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end ?? false}
                    onClick={close}
                    className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                  >
                    <Icon size={17} strokeWidth={1.8} />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <NavLink to="/account" onClick={close} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            <UserRound size={17} strokeWidth={1.8} />
            <span>Conta</span>
          </NavLink>
          <button
            type="button"
            className="nav-link"
            onClick={() => {
              close();
              openSettings();
            }}
          >
            <Settings size={17} strokeWidth={1.8} />
            <span>Configurações</span>
          </button>
          <button type="button" className="nav-link" onClick={() => void signOut().then(() => go("/", { replace: true, label: "Até a próxima" }))}>
            <LogOut size={17} strokeWidth={1.8} />
            <span>Sair</span>
          </button>
          <p className="sidebar-version">v{GAME_VERSION}</p>
        </div>
      </aside>

      <div className="shell-main">
        <header className="shell-topbar">
          <button type="button" className="icon-btn shell-menu" aria-label="Abrir menu" onClick={() => setOpen(true)}>
            <Menu size={20} />
          </button>
          <h1 className="shell-title">{title}</h1>
          <TransitionLink to="/account" className="account-chip" label="Abrindo sua conta">
            <span className="account-avatar">{(profile?.display_name ?? "?").slice(0, 1).toUpperCase()}</span>
            <span className="account-copy">
              <strong>{profile?.display_name}</strong>
              <small>{ROLE_LABELS[currentRole]}</small>
            </span>
          </TransitionLink>
        </header>
        <div className="shell-content" key={location.pathname}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
