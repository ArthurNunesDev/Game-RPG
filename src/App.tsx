import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LoadingScreen, PublicOnly, RequireAuth } from "./components/RouteGuards";
import AuthPage from "./pages/AuthPage";
import CharactersPage from "./pages/CharactersPage";

// three.js/R3F ficam fora do bundle inicial (login e lista não precisam deles).
const CharacterCreatorPage = lazy(() => import("./pages/CharacterCreatorPage"));

export default function App() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route element={<PublicOnly />}>
          <Route path="/auth" element={<AuthPage />} />
        </Route>
        <Route path="/demo" element={<CharacterCreatorPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<CharactersPage />} />
          <Route path="/characters/new" element={<CharacterCreatorPage />} />
          <Route path="/characters/:id" element={<CharacterCreatorPage key="edit" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
