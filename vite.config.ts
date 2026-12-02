import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages serve o projeto em /Game-RPG/, não na raiz do domínio.
  base: "/Game-RPG/",
  plugins: [react()],
  server: { host: "0.0.0.0", port: 5173, strictPort: true },
  preview: { host: "0.0.0.0", port: 4173, strictPort: true },
  build: {
    // three.js + drei ficam num chunk carregado só no criador (rota lazy).
    chunkSizeWarningLimit: 1500,
  },
});
