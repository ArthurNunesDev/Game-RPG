import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./app/AppShell";
import { CenteredLoader, PublicOnly, RequireAuth, RequireRole } from "./components/RouteGuards";

// Cada tela é um chunk; three.js/R3F já foram baixados pelo BootGate.
const TitlePage = lazy(() => import("./pages/TitlePage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const RoleSelectPage = lazy(() => import("./pages/RoleSelectPage"));
const HomePage = lazy(() => import("./pages/HomePage"));
const RosterPage = lazy(() => import("./pages/RosterPage"));
const SheetPage = lazy(() => import("./pages/SheetPage"));
const CampaignsPage = lazy(() => import("./pages/CampaignsPage"));
const CampaignPage = lazy(() => import("./pages/CampaignPage"));
const CharacterCreatorPage = lazy(() => import("./pages/CharacterCreatorPage"));
const ArenaPage = lazy(() => import("./pages/ArenaPage"));
const MapsPage = lazy(() => import("./pages/ToolPages").then((m) => ({ default: m.MapsPage })));
const DicePage = lazy(() => import("./pages/ToolPages").then((m) => ({ default: m.DicePage })));
const GuidePage = lazy(() => import("./pages/ToolPages").then((m) => ({ default: m.GuidePage })));
const AccountPage = lazy(() => import("./pages/ToolPages").then((m) => ({ default: m.AccountPage })));

export default function App() {
  return (
    <Suspense fallback={<CenteredLoader />}>
      <Routes>
        <Route path="/" element={<TitlePage />} />
        <Route path="/demo" element={<CharacterCreatorPage />} />
        {/* Campo de treino: funciona sem conta (classes de exemplo) e com conta (heróis reais). */}
        <Route path="/arena" element={<ArenaPage />} />
        <Route element={<PublicOnly />}>
          <Route path="/auth" element={<AuthPage />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route path="/role" element={<RoleSelectPage />} />

          <Route element={<RequireRole />}>
            <Route element={<AppShell />}>
              <Route path="/home" element={<HomePage />} />
              <Route path="/campaigns" element={<CampaignsPage />} />
              <Route path="/campaigns/:id" element={<CampaignPage />} />
              <Route path="/dice" element={<DicePage />} />
              <Route path="/guide" element={<GuidePage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route element={<RequireRole roles={["gm", "player"]} />}>
                <Route path="/characters" element={<RosterPage kind="hero" />} />
                <Route path="/characters/:id/sheet" element={<SheetPage kind="hero" />} />
              </Route>
              <Route element={<RequireRole roles={["gm"]} />}>
                <Route path="/bestiary" element={<RosterPage kind="npc" />} />
                <Route path="/bestiary/:id/sheet" element={<SheetPage kind="npc" />} />
                <Route path="/maps" element={<MapsPage />} />
              </Route>
            </Route>

            {/* Criador em tela cheia. */}
            <Route element={<RequireRole roles={["gm", "player"]} />}>
              <Route path="/characters/new" element={<CharacterCreatorPage key="new" />} />
              <Route path="/characters/:id" element={<CharacterCreatorPage key="edit" />} />
            </Route>
            <Route element={<RequireRole roles={["gm"]} />}>
              <Route path="/bestiary/new" element={<CharacterCreatorPage key="npc-new" kind="npc" />} />
              <Route path="/bestiary/:id" element={<CharacterCreatorPage key="npc-edit" kind="npc" />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
