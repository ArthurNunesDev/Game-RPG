import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { CenteredLoader, PublicOnly, RequireAuth } from "./components/RouteGuards";

// Cada tela é um chunk; three.js/R3F já foram baixados pelo BootGate.
const TitlePage = lazy(() => import("./pages/TitlePage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const CharactersPage = lazy(() => import("./pages/CharactersPage"));
const CharacterCreatorPage = lazy(() => import("./pages/CharacterCreatorPage"));

export default function App() {
  return (
    <Suspense fallback={<CenteredLoader />}>
      <Routes>
        <Route path="/" element={<TitlePage />} />
        <Route path="/demo" element={<CharacterCreatorPage />} />
        <Route element={<PublicOnly />}>
          <Route path="/auth" element={<AuthPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/characters" element={<CharactersPage />} />
          <Route path="/characters/new" element={<CharacterCreatorPage key="new" />} />
          <Route path="/characters/:id" element={<CharacterCreatorPage key="edit" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
