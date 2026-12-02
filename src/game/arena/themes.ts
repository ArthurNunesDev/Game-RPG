// Temas visuais dos mapas provisórios de teste. Todos usam o mesmo gerador; muda a aparência
// e a densidade de obstáculos.

export const THEME_IDS = ["forest", "crypt", "desert", "snow", "swamp", "ruins"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type ObstacleShape = "pine" | "snowPine" | "cactus" | "deadTree" | "pillar" | "brokenPillar";

export interface Theme {
  readonly label: string;
  readonly ground: string;
  readonly patch: string;
  readonly clearing: string;
  readonly obstacle: ObstacleShape;
  readonly obstacleColor: string;
  readonly foliage: string;
  readonly rock: string;
  readonly obstacleCount: number;
  readonly rockCount: number;
  /** Céu aberto (Sky) ou ambiente fechado (cor sólida + tochas). */
  readonly outdoor: boolean;
  readonly background: string;
  readonly fog: readonly [string, number, number];
  readonly hemisphere: readonly [string, string, number];
  readonly sun: readonly [string, number];
  /** Discos de água decorativos. */
  readonly water?: string;
}

export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  forest: {
    label: "Floresta", ground: "#4f6b34", patch: "#5c7a3a", clearing: "#8a7552", obstacle: "pine", obstacleColor: "#5a3a24", foliage: "#2f6b33",
    rock: "#77736c", obstacleCount: 34, rockCount: 22, outdoor: true, background: "#b9c7d6", fog: ["#b9c7d6", 35, 85],
    hemisphere: ["#dfeaff", "#4a5a2a", 0.9], sun: ["#fff4e0", 2.4],
  },
  crypt: {
    label: "Cripta", ground: "#3a3632", patch: "#2c2926", clearing: "#4c463e", obstacle: "pillar", obstacleColor: "#6e675d", foliage: "#6e675d",
    rock: "#4f4a44", obstacleCount: 26, rockCount: 18, outdoor: false, background: "#0b0a09", fog: ["#0b0a09", 16, 50],
    hemisphere: ["#b3a28a", "#2a231b", 0.9], sun: ["#ffcf9a", 1.1],
  },
  desert: {
    label: "Deserto", ground: "#d6b373", patch: "#c79f5c", clearing: "#b68a4f", obstacle: "cactus", obstacleColor: "#4f8a3c", foliage: "#5f9a46",
    rock: "#a8744a", obstacleCount: 18, rockCount: 26, outdoor: true, background: "#f1dcae", fog: ["#f1dcae", 30, 90],
    hemisphere: ["#fff3d6", "#a37a45", 1.0], sun: ["#fff0d0", 2.8],
  },
  snow: {
    label: "Neve", ground: "#e6edf3", patch: "#d2dde8", clearing: "#b8c4ce", obstacle: "snowPine", obstacleColor: "#5a4232", foliage: "#2c5a46",
    rock: "#97a3b0", obstacleCount: 30, rockCount: 20, outdoor: true, background: "#dbe6f0", fog: ["#dbe6f0", 25, 75],
    hemisphere: ["#eef5ff", "#9aa8b8", 1.0], sun: ["#ffffff", 2.0],
  },
  swamp: {
    label: "Pântano", ground: "#3c4a2a", patch: "#344230", clearing: "#5a4e36", obstacle: "deadTree", obstacleColor: "#3b3024", foliage: "#3b3024",
    rock: "#55584a", obstacleCount: 30, rockCount: 16, outdoor: true, background: "#7d8a6c", fog: ["#7d8a6c", 14, 55],
    hemisphere: ["#b9c4a4", "#2a301c", 0.75], sun: ["#e8f0c8", 1.4], water: "#2e4a48",
  },
  ruins: {
    label: "Ruínas", ground: "#6f7448", patch: "#8a8466", clearing: "#9a9076", obstacle: "brokenPillar", obstacleColor: "#b2aa96", foliage: "#b2aa96",
    rock: "#8c867a", obstacleCount: 28, rockCount: 24, outdoor: true, background: "#cfc8b4", fog: ["#cfc8b4", 30, 80],
    hemisphere: ["#fff6e2", "#5c5a3c", 0.9], sun: ["#ffe9c8", 2.2],
  },
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}
