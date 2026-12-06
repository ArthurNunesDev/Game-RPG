import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource-variable/inter";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { BootGate } from "./app/BootGate";
import { TransitionProvider } from "./app/Transition";
import { GAME_TITLE } from "./config";
import { AuthProvider } from "./contexts/AuthContext";
import { SettingsHost } from "./settings/SettingsHost";
import { SettingsSync } from "./settings/sync";
import "./styles/global.css";
// Configurações (tema, fontes, tamanho do texto) aplicadas antes do primeiro desenho.
import "./settings/store";

document.title = GAME_TITLE;

const container = document.getElementById("root");
if (!container) throw new Error("Elemento #root não encontrado.");

createRoot(container).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
      <AuthProvider>
        <SettingsSync />
        <TransitionProvider>
          <BootGate>
            <App />
            <SettingsHost />
          </BootGate>
        </TransitionProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
