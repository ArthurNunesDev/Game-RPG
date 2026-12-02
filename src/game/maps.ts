// Catálogo de mapas. Por enquanto são mapas provisórios gerados por tema (para testes);
// os mapas definitivos substituirão estas entradas mantendo os ids.

import type { ThemeId } from "./arena/themes";

export interface MapDef {
  readonly id: string;
  readonly name: string;
  readonly biome: string;
  readonly description: string;
  readonly size: "Pequeno" | "Médio" | "Grande";
  readonly recommendedLevel: string;
  readonly available: boolean;
  /** Tema do gerador provisório. */
  readonly theme: ThemeId;
  /** Cores do cartão (gradiente) enquanto não há miniatura. */
  readonly palette: readonly [string, string];
}

export const MAPS: readonly MapDef[] = [
  { id: "campfire", name: "Clareira da Fogueira", biome: "Floresta", theme: "forest", description: "Pinheiros, pedras e uma clareira central. Mapa provisório de teste.", size: "Médio", recommendedLevel: "1–2", available: true, palette: ["#2f4a26", "#0d1a0b"] },
  { id: "crypt", name: "Cripta Esquecida", biome: "Masmorra", theme: "crypt", description: "Escuro, colunas de pedra e pouca luz. Mapa provisório de teste.", size: "Médio", recommendedLevel: "2–4", available: true, palette: ["#3b3346", "#0f0c14"] },
  { id: "village", name: "Ruínas de Pedravale", biome: "Ruínas", theme: "ruins", description: "Colunas quebradas e pedras espalhadas. Mapa provisório de teste.", size: "Grande", recommendedLevel: "1–5", available: true, palette: ["#5a4630", "#1a120a"] },
  { id: "tower", name: "Pico Gelado", biome: "Neve", theme: "snow", description: "Pinheiros nevados e rochas de gelo. Mapa provisório de teste.", size: "Médio", recommendedLevel: "4–6", available: true, palette: ["#2a3f63", "#0a0f1c"] },
  { id: "swamp", name: "Pântano Sombrio", biome: "Pântano", theme: "swamp", description: "Névoa densa, árvores mortas e poças. Mapa provisório de teste.", size: "Grande", recommendedLevel: "3–5", available: true, palette: ["#3c4a2a", "#10140a"] },
  { id: "arena", name: "Dunas Escaldantes", biome: "Deserto", theme: "desert", description: "Areia, cactos e rochas vermelhas. Mapa provisório de teste.", size: "Pequeno", recommendedLevel: "Qualquer", available: true, palette: ["#8a6a3a", "#2a1a08"] },
];

export function findMap(id: string | null | undefined): MapDef | null {
  return MAPS.find((map) => map.id === id) ?? null;
}
