// Condições com efeito mecânico. Usadas pela ficha (habilidades e itens) e pelo combate.
// Um "turno" no campo de treino dura TURN_SECONDS.

export const TURN_SECONDS = 2.5;

export type StatusMechanic =
  | "damageOverTime"
  | "healOverTime"
  | "skipTurn"
  | "speed"
  | "defense"
  | "outgoingDamage"
  | "incomingDamage"
  | "testBonus"
  | "shield"
  | "none";

export interface StatusDef {
  readonly label: string;
  readonly negative: boolean;
  readonly mechanic: StatusMechanic;
  /** Fórmula ou número padrão da potência (dano por turno, bônus de defesa, % de velocidade...). */
  readonly defaultPotency: string;
  readonly description: string;
  readonly color: string;
}

export const STATUSES = {
  poisoned: { label: "Envenenado", negative: true, mechanic: "damageOverTime", defaultPotency: "1d4", description: "Sofre dano a cada turno.", color: "#7fd35b" },
  burning: { label: "Em chamas", negative: true, mechanic: "damageOverTime", defaultPotency: "1d6", description: "Sofre dano de fogo a cada turno.", color: "#ff8a3d" },
  bleeding: { label: "Sangrando", negative: true, mechanic: "damageOverTime", defaultPotency: "1d4", description: "Perde vida a cada turno.", color: "#e0644f" },
  stunned: { label: "Atordoado", negative: true, mechanic: "skipTurn", defaultPotency: "0", description: "Não age nem se move.", color: "#f3c868" },
  slowed: { label: "Lento", negative: true, mechanic: "speed", defaultPotency: "50", description: "Move-se mais devagar (potência = % de redução).", color: "#8fd3ff" },
  weakened: { label: "Enfraquecido", negative: true, mechanic: "outgoingDamage", defaultPotency: "25", description: "Causa menos dano (potência = % de redução).", color: "#b8a6c9" },
  vulnerable: { label: "Vulnerável", negative: true, mechanic: "incomingDamage", defaultPotency: "25", description: "Recebe mais dano (potência = % a mais).", color: "#ff6aa0" },
  regenerating: { label: "Regenerando", negative: false, mechanic: "healOverTime", defaultPotency: "1d4", description: "Recupera vida a cada turno.", color: "#9be37f" },
  protected: { label: "Protegido", negative: false, mechanic: "defense", defaultPotency: "2", description: "Defesa aumentada (potência = bônus).", color: "#a9c6ff" },
  blessed: { label: "Abençoado", negative: false, mechanic: "testBonus", defaultPotency: "1d4", description: "Soma a potência aos testes de acerto.", color: "#fff0c2" },
  hasted: { label: "Acelerado", negative: false, mechanic: "speed", defaultPotency: "-50", description: "Move-se mais rápido.", color: "#6fdcc8" },
  enraged: { label: "Enfurecido", negative: false, mechanic: "outgoingDamage", defaultPotency: "-25", description: "Causa mais dano.", color: "#ff5a3c" },
  shielded: { label: "Escudo", negative: false, mechanic: "shield", defaultPotency: "2d6", description: "Absorve dano até a potência acabar.", color: "#d9e6ff" },
} as const satisfies Record<string, StatusDef>;

export type StatusId = keyof typeof STATUSES;
export const STATUS_IDS = Object.keys(STATUSES) as StatusId[];

export function isStatusId(value: unknown): value is StatusId {
  return typeof value === "string" && value in STATUSES;
}

export function statusDef(id: StatusId): StatusDef {
  return STATUSES[id];
}

/** Opções para selects: "Nenhuma" + catálogo. */
export const STATUS_OPTIONS: ReadonlyArray<{ id: StatusId | "none"; label: string }> = [
  { id: "none", label: "Nenhuma" },
  ...STATUS_IDS.map((id) => ({ id, label: STATUSES[id].label })),
];
