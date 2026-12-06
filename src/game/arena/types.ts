// Tipos e estado compartilhados entre a página do campo de treino e a cena 3D.
// Ficam fora de ArenaScene.tsx para a cena (e o three/r3f que ela puxa) carregar só sob demanda.

import { Vector3 } from "three";
import type { CharacterAppearance } from "../character/appearance";
import type { Affinities } from "../sheet";
import type { PreviewRequest } from "../character/ModularCharacter";
import type { StatusId } from "../status";

export type Locomotion = "idle" | "walk" | "run";

/** Analógico virtual (toque): x para a direita, y para a frente, cada um de -1 a 1. */
export interface StickInput {
  x: number;
  y: number;
}

/** Abaixo disso o analógico não anda (dedo parado tremendo). */
export const STICK_DEADZONE = 0.18;
/** A partir daqui (perto da borda) o herói corre. */
export const STICK_RUN = 0.85;

export interface PlayerState {
  readonly position: Vector3;
  yaw: number;
  velocityY: number;
  /** Até quando o personagem está preso numa ação (segundos do relógio da cena). */
  busyUntil: number;
  /** Para onde virar durante uma ação (alvo). */
  faceTarget: Vector3 | null;
  jumpRequested: boolean;
  /** Multiplicador de velocidade vindo de condições (Lento, Acelerado). */
  speedMultiplier: number;
  /**
   * Distância que ainda pode andar (unidades de mundo). `null` = livre (tempo real);
   * no combate por turnos é o deslocamento restante do turno e 0 fora dele.
   */
  moveBudget: number | null;
}

export function createPlayerState(): PlayerState {
  // Cada jogador nasce num ponto diferente da clareira para não ficarem sobrepostos.
  const angle = Math.random() * Math.PI * 2;
  const radius = 1.5 + Math.random() * 2;
  return {
    position: new Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius),
    yaw: Math.PI,
    velocityY: 0,
    busyUntil: 0,
    faceTarget: null,
    jumpRequested: false,
    speedMultiplier: 1,
    moveBudget: null,
  };
}

export interface TargetStatus {
  readonly statusId: StatusId;
  readonly turns: number;
  readonly potency: string;
}

export interface ArenaTarget {
  readonly id: string;
  readonly name: string;
  readonly appearance: CharacterAppearance;
  readonly position: readonly [number, number, number];
  readonly facing: number;
  readonly hp: number;
  readonly hpMax: number;
  readonly defense: number;
  /** Redução fixa de dano por golpe. */
  readonly armor: number;
  readonly affinities: Affinities;
  readonly dead: boolean;
  readonly preview: PreviewRequest | null;
  readonly statuses: readonly TargetStatus[];
}

export interface FloatingText {
  readonly id: string;
  readonly text: string;
  readonly tone: "damage" | "crit" | "heal" | "miss" | "status";
  readonly position: readonly [number, number, number];
}
