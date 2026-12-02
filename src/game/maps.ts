// Catálogo de mapas. O mestre escolhe um ao preparar a campanha; os mapas jogáveis chegam em breve.

export interface MapDef {
  readonly id: string;
  readonly name: string;
  readonly biome: string;
  readonly description: string;
  readonly size: "Pequeno" | "Médio" | "Grande";
  readonly recommendedLevel: string;
  readonly available: boolean;
  /** Cores do cartão (gradiente) enquanto não há miniatura. */
  readonly palette: readonly [string, string];
}

export const MAPS: readonly MapDef[] = [
  { id: "campfire", name: "Clareira da Fogueira", biome: "Floresta", description: "Acampamento cercado de pedras e árvores antigas. Bom para começar a aventura.", size: "Pequeno", recommendedLevel: "1–2", available: false, palette: ["#2f4a26", "#0d1a0b"] },
  { id: "crypt", name: "Cripta Esquecida", biome: "Masmorra", description: "Corredores estreitos, sarcófagos e mortos que não descansam.", size: "Médio", recommendedLevel: "2–4", available: false, palette: ["#3b3346", "#0f0c14"] },
  { id: "village", name: "Vila de Pedravale", biome: "Vila", description: "Praça, taverna e ruelas para intrigas e emboscadas.", size: "Grande", recommendedLevel: "1–5", available: false, palette: ["#5a4630", "#1a120a"] },
  { id: "tower", name: "Torre do Arquimago", biome: "Ruínas", description: "Andares em espiral, armadilhas arcanas e um topo aberto ao céu.", size: "Médio", recommendedLevel: "4–6", available: false, palette: ["#2a3f63", "#0a0f1c"] },
  { id: "swamp", name: "Pântano Sombrio", biome: "Pântano", description: "Névoa densa, água rasa e criaturas à espreita.", size: "Grande", recommendedLevel: "3–5", available: false, palette: ["#3c4a2a", "#10140a"] },
  { id: "arena", name: "Arena de Treino", biome: "Arena", description: "Espaço aberto para testar habilidades e combates rápidos.", size: "Pequeno", recommendedLevel: "Qualquer", available: false, palette: ["#5c3b22", "#170d06"] },
];

export function findMap(id: string | null | undefined): MapDef | null {
  return MAPS.find((map) => map.id === id) ?? null;
}
