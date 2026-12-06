import { ContactShadows, Html, OrbitControls, Sky } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { BufferGeometry, BoxGeometry, Color, ConeGeometry, CylinderGeometry, MOUSE, MathUtils, Object3D, PerspectiveCamera, Spherical, Vector3, type Camera, type Group, type InstancedMesh } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { CharacterAppearance } from "../character/appearance";
import { ModularCharacter, type PreviewRequest } from "../character/ModularCharacter";
import { CREATURE_RADIUS, pushOutOfCircles, resolveCollisions, type ArenaMap } from "./generateMap";
import type { PeerInfo, RemoteState } from "./useArenaRoom";
import { THEMES, type ObstacleShape, type Theme } from "./themes";
import { STATUSES } from "../status";
import { STICK_RUN, type ArenaTarget, type FloatingText, type Locomotion, type PlayerState, type StickInput } from "./types";
import { useGraphics, type ResolvedQuality } from "../../settings/hooks";
import { useSettings } from "../../settings/store";

// Qualidade (configurações): no automático, celular e tablet ficam na média (um pouco menos de
// resolução e sombra para o jogo rodar liso e não esquentar) e o computador na alta.
const QUALITY: Record<ResolvedQuality, { readonly dpr: [number, number]; readonly shadowMap: number }> = {
  low: { dpr: [1, 1], shadowMap: 0 },
  medium: { dpr: [1, 1.5], shadowMap: 1024 },
  high: { dpr: [1, 1.75], shadowMap: 2048 },
};

const WALK_SPEED = 3.4;
const RUN_SPEED = 7.2;
const GRAVITY = 24;
const JUMP_SPEED = 8;
const PLAYER_RADIUS = 0.6;

// --- Cenário -------------------------------------------------------------------------

interface Part {
  readonly geometry: () => BufferGeometry;
  readonly color: (theme: Theme) => string;
  readonly offset: readonly [number, number, number];
  readonly scale?: readonly [number, number, number];
  readonly tilt?: readonly [number, number, number];
  /** Varia a altura por instância (colunas quebradas). */
  readonly varyHeight?: boolean;
}

const trunk = (theme: Theme) => theme.obstacleColor;
const leaves = (theme: Theme) => theme.foliage;

const SHAPES: Record<ObstacleShape, readonly Part[]> = {
  pine: [
    { geometry: () => new CylinderGeometry(0.22, 0.32, 1.8, 6), color: trunk, offset: [0, 0.9, 0] },
    { geometry: () => new ConeGeometry(1.5, 2.4, 7), color: leaves, offset: [0, 2.6, 0] },
    { geometry: () => new ConeGeometry(1.2, 2, 7), color: leaves, offset: [0, 3.7, 0], scale: [0.75, 0.75, 0.75] },
  ],
  snowPine: [
    { geometry: () => new CylinderGeometry(0.22, 0.32, 1.8, 6), color: trunk, offset: [0, 0.9, 0] },
    { geometry: () => new ConeGeometry(1.5, 2.4, 7), color: leaves, offset: [0, 2.6, 0] },
    { geometry: () => new ConeGeometry(1.2, 2, 7), color: () => "#f4f8fc", offset: [0, 3.7, 0], scale: [0.75, 0.75, 0.75] },
  ],
  cactus: [
    { geometry: () => new CylinderGeometry(0.34, 0.38, 2.8, 8), color: trunk, offset: [0, 1.4, 0] },
    { geometry: () => new CylinderGeometry(0.2, 0.22, 1.1, 7), color: trunk, offset: [0.55, 1.7, 0] },
    { geometry: () => new CylinderGeometry(0.18, 0.2, 0.9, 7), color: trunk, offset: [-0.5, 1.2, 0] },
  ],
  deadTree: [
    { geometry: () => new CylinderGeometry(0.12, 0.3, 3.4, 5), color: trunk, offset: [0, 1.7, 0], tilt: [0.06, 0, 0.05] },
    { geometry: () => new CylinderGeometry(0.05, 0.12, 1.5, 4), color: trunk, offset: [0.45, 2.6, 0], tilt: [0, 0, -0.9] },
    { geometry: () => new CylinderGeometry(0.04, 0.1, 1.2, 4), color: trunk, offset: [-0.4, 2.1, 0.1], tilt: [0.2, 0, 1] },
  ],
  pillar: [
    { geometry: () => new BoxGeometry(1, 4.2, 1), color: trunk, offset: [0, 2.1, 0] },
    { geometry: () => new BoxGeometry(1.35, 0.35, 1.35), color: trunk, offset: [0, 4.3, 0] },
    { geometry: () => new BoxGeometry(1.35, 0.35, 1.35), color: trunk, offset: [0, 0.17, 0] },
  ],
  brokenPillar: [
    { geometry: () => new CylinderGeometry(0.5, 0.55, 3, 10), color: trunk, offset: [0, 1.5, 0], varyHeight: true },
    { geometry: () => new BoxGeometry(1.3, 0.3, 1.3), color: trunk, offset: [0, 0.15, 0] },
  ],
};

/** Obstáculos do tema, um InstancedMesh por parte da forma. */
function Obstacles({ map }: { map: ArenaMap }) {
  const theme = THEMES[map.theme];
  const parts = SHAPES[theme.obstacle];
  return (
    <group>
      {parts.map((part, index) => (
        <ObstaclePart key={`${map.theme}-${index}`} map={map} part={part} theme={theme} />
      ))}
    </group>
  );
}

function ObstaclePart({ map, part, theme }: { map: ArenaMap; part: Part; theme: Theme }) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(part.geometry, [part]);
  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    map.trees.forEach((tree, i) => {
      const heightScale = part.varyHeight ? 0.35 + ((tree.hue + 0.05) / 0.09) * 0.9 : 1;
      const [ox, oy, oz] = part.offset;
      const cos = Math.cos(tree.rotation);
      const sin = Math.sin(tree.rotation);
      dummy.position.set(
        tree.x + (ox * cos + oz * sin) * tree.scale,
        oy * tree.scale * (part.varyHeight ? heightScale : 1),
        tree.z + (-ox * sin + oz * cos) * tree.scale,
      );
      const [tx, ty, tz] = part.tilt ?? [0, 0, 0];
      dummy.rotation.set(tx, tree.rotation + ty, tz);
      const [sx, sy, sz] = part.scale ?? [1, 1, 1];
      dummy.scale.set(sx * tree.scale, sy * tree.scale * heightScale, sz * tree.scale);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(i, dummy.matrix);
      color.set(part.color(theme)).offsetHSL(tree.hue * 0.5, 0, tree.hue);
      mesh.current?.setColorAt(i, color);
    });
    if (mesh.current) {
      mesh.current.instanceMatrix.needsUpdate = true;
      if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
      mesh.current.computeBoundingSphere();
    }
  }, [map, part, theme]);
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, map.trees.length]} castShadow receiveShadow>
      <meshStandardMaterial roughness={0.95} flatShading />
    </instancedMesh>
  );
}

function Rocks({ map }: { map: ArenaMap }) {
  const rocks = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const dummy = new Object3D();
    map.rocks.forEach((rock, i) => {
      dummy.position.set(rock.x, rock.scale * 0.35, rock.z);
      dummy.rotation.set(...rock.rotation);
      dummy.scale.set(rock.scale, rock.scale * 0.7, rock.scale);
      dummy.updateMatrix();
      rocks.current?.setMatrixAt(i, dummy.matrix);
    });
    if (rocks.current) {
      rocks.current.instanceMatrix.needsUpdate = true;
      rocks.current.computeBoundingSphere();
    }
  }, [map]);
  return (
    <instancedMesh ref={rocks} args={[undefined, undefined, map.rocks.length]} castShadow receiveShadow>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color={THEMES[map.theme].rock} roughness={1} flatShading />
    </instancedMesh>
  );
}

function Ground({ map }: { map: ArenaMap }) {
  const size = map.halfSize * 2;
  const theme = THEMES[map.theme];
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[size + 40, size + 40]} />
        <meshStandardMaterial color={theme.ground} roughness={1} />
      </mesh>
      {map.patches.map((patch, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[patch.x, 0.01 + i * 0.0004, patch.z]} receiveShadow>
          <circleGeometry args={[patch.radius, 18]} />
          <meshStandardMaterial color={new Color(theme.patch).offsetHSL(0, 0, patch.shade)} roughness={1} />
        </mesh>
      ))}
      {map.pools.map((pool, i) => (
        <mesh key={`pool-${i}`} rotation-x={-Math.PI / 2} position={[pool.x, 0.03, pool.z]}>
          <circleGeometry args={[pool.radius, 24]} />
          <meshStandardMaterial color={theme.water ?? "#2e4a48"} roughness={0.15} metalness={0.3} transparent opacity={0.9} />
        </mesh>
      ))}
      {/* Clareira central onde o personagem nasce. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.02} receiveShadow>
        <circleGeometry args={[5.5, 32]} />
        <meshStandardMaterial color={theme.clearing} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.025}>
        <ringGeometry args={[5.2, 5.5, 48]} />
        <meshStandardMaterial color="#6b5a3d" roughness={1} />
      </mesh>
      {/* Limite do campo. */}
      <mesh position-y={0.4}>
        <boxGeometry args={[size, 0.8, size]} />
        <meshBasicMaterial color="#d9a441" wireframe transparent opacity={0.06} />
      </mesh>
    </group>
  );
}

// --- Jogador ----------------------------------------------------------------------------

interface PlayerProps {
  readonly appearance: CharacterAppearance;
  readonly map: ArenaMap;
  readonly keys: MutableRefObject<Set<string>>;
  /** Analógico de toque (zero quando não está em uso). */
  readonly stick: MutableRefObject<StickInput>;
  readonly state: PlayerState;
  readonly preview: PreviewRequest | null;
  readonly locomotion: Locomotion;
  onLocomotion(next: Locomotion): void;
  /** Criaturas vivas bloqueiam a passagem onde estão agora. */
  readonly creatures: readonly ArenaTarget[];
}

function Player({ appearance, map, keys, stick, state, preview, locomotion, onLocomotion, creatures }: PlayerProps) {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const forward = useMemo(() => new Vector3(), []);
  const right = useMemo(() => new Vector3(), []);
  const move = useMemo(() => new Vector3(), []);
  const lastLocomotion = useRef<Locomotion>(locomotion);

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const pressed = keys.current;
    const busy = clock.elapsedTime < state.busyUntil;

    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, new Vector3(0, 1, 0));

    move.set(0, 0, 0);
    // Analógico: direção relativa à câmera, como o teclado; empurrado até a borda, corre.
    const { x: stickX, y: stickY } = stick.current;
    const stickAmount = Math.hypot(stickX, stickY);
    // No combate por turnos só anda quem tem deslocamento sobrando.
    const canWalk = state.moveBudget === null || state.moveBudget > 0.01;
    if (!busy && canWalk) {
      if (pressed.has("KeyW") || pressed.has("ArrowUp")) move.add(forward);
      if (pressed.has("KeyS") || pressed.has("ArrowDown")) move.sub(forward);
      if (pressed.has("KeyD") || pressed.has("ArrowRight")) move.add(right);
      if (pressed.has("KeyA") || pressed.has("ArrowLeft")) move.sub(right);
      if (stickAmount > 0) move.addScaledVector(forward, stickY).addScaledVector(right, stickX);
    }

    const moving = move.lengthSq() > 1e-6;
    const running = moving && (pressed.has("ShiftLeft") || pressed.has("ShiftRight") || stickAmount >= STICK_RUN);
    if (moving) {
      let step = (running ? RUN_SPEED : WALK_SPEED) * state.speedMultiplier * delta;
      if (state.moveBudget !== null) step = Math.min(step, state.moveBudget);
      move.normalize().multiplyScalar(step);
      const blockers = creatures.filter((c) => !c.dead).map((c) => ({ x: c.position[0], z: c.position[2], radius: CREATURE_RADIUS }));
      const [px, pz] = pushOutOfCircles(state.position.x + move.x, state.position.z + move.z, PLAYER_RADIUS, blockers);
      const [x, z] = resolveCollisions(px, pz, PLAYER_RADIUS, map);
      if (state.moveBudget !== null) {
        // Conta o que realmente andou (encostar num obstáculo não gasta o deslocamento).
        state.moveBudget = Math.max(0, state.moveBudget - Math.hypot(x - state.position.x, z - state.position.z));
      }
      state.position.x = x;
      state.position.z = z;
      state.yaw = turnTowards(state.yaw, Math.atan2(move.x, move.z), delta * 12);
    } else if (state.faceTarget) {
      const angle = Math.atan2(state.faceTarget.x - state.position.x, state.faceTarget.z - state.position.z);
      state.yaw = turnTowards(state.yaw, angle, delta * 14);
    }

    // Pulo com gravidade simples.
    const grounded = state.position.y <= 0.0001;
    if (state.jumpRequested && grounded && !busy) state.velocityY = JUMP_SPEED;
    state.jumpRequested = false;
    if (!grounded || state.velocityY > 0) {
      state.velocityY -= GRAVITY * delta;
      state.position.y = Math.max(0, state.position.y + state.velocityY * delta);
      if (state.position.y === 0) state.velocityY = 0;
    }

    if (group.current) {
      group.current.position.copy(state.position);
      group.current.rotation.y = state.yaw;
    }

    const next: Locomotion = running ? "run" : moving ? "walk" : "idle";
    if (next !== lastLocomotion.current) {
      lastLocomotion.current = next;
      onLocomotion(next);
    }
  });

  const idleClip = locomotion === "run" ? "Running_A" : locomotion === "walk" ? "Walking_A" : undefined;

  return (
    <group ref={group}>
      <ModularCharacter appearance={appearance} preview={preview} {...(idleClip ? { idleClip } : {})} />
      {/* Anel de seleção sob o jogador. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.75, 0.9, 32]} />
        <meshBasicMaterial color="#f3c868" transparent opacity={0.65} toneMapped={false} />
      </mesh>
    </group>
  );
}

function turnTowards(current: number, target: number, step: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + Math.sign(diff) * Math.min(Math.abs(diff), step);
}

/** A câmera orbita com o mouse e acompanha o jogador. */
function FollowCamera({ state }: { state: PlayerState }) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera);
  const last = useRef(new Vector3());
  const initialized = useRef(false);

  useFrame(() => {
    if (!controls) return;
    const anchor = state.position;
    if (!initialized.current) {
      last.current.copy(anchor);
      initialized.current = true;
    }
    const dx = anchor.x - last.current.x;
    const dz = anchor.z - last.current.z;
    camera.position.x += dx;
    camera.position.z += dz;
    controls.target.set(anchor.x, 1.4, anchor.z);
    controls.update();
    last.current.copy(anchor);
  });
  return null;
}

// --- Câmera travada (pointer lock) -----------------------------------------------------

const LOOK_SENSITIVITY = 0.0028;
/** Distância máxima (em NDC) do centro da tela para o clique travado escolher um alvo. */
const CENTER_PICK_RADIUS = 0.3;

/**
 * Com o ponteiro travado, o mouse gira a câmera sem segurar botão e o clique esquerdo
 * escolhe o alvo mais perto da mira (centro da tela).
 */
function MouseLook({ active, targets, onSelectTarget }: { active: boolean; targets: readonly ArenaTarget[]; onSelectTarget(id: string): void }) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera);
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const selectRef = useRef(onSelectTarget);
  selectRef.current = onSelectTarget;
  const sensitivityRef = useRef(1);
  sensitivityRef.current = useSettings().account.cameraSensitivity;

  useEffect(() => {
    if (!active || !controls) return;
    const offset = new Vector3();
    const spherical = new Spherical();
    const projected = new Vector3();

    const look = (event: MouseEvent) => {
      const speed = LOOK_SENSITIVITY * sensitivityRef.current;
      offset.copy(camera.position).sub(controls.target);
      spherical.setFromVector3(offset);
      spherical.theta -= event.movementX * speed;
      spherical.phi = MathUtils.clamp(spherical.phi - event.movementY * speed, controls.minPolarAngle, controls.maxPolarAngle);
      offset.setFromSpherical(spherical);
      camera.position.copy(controls.target).add(offset);
      camera.lookAt(controls.target);
    };

    const pick = (event: MouseEvent) => {
      if (event.button !== 0) return;
      let best: { id: string; distance: number } | null = null;
      for (const target of targetsRef.current) {
        if (target.dead) continue;
        projected.set(target.position[0], 1.2, target.position[2]).project(camera);
        if (projected.z > 1) continue; // atrás da câmera
        const distance = Math.hypot(projected.x, projected.y);
        if (distance <= CENTER_PICK_RADIUS && (!best || distance < best.distance)) best = { id: target.id, distance };
      }
      if (best) selectRef.current(best.id);
    };

    document.addEventListener("mousemove", look);
    document.addEventListener("mousedown", pick);
    return () => {
      document.removeEventListener("mousemove", look);
      document.removeEventListener("mousedown", pick);
    };
  }, [active, controls, camera]);

  return null;
}

// --- Seleção por clique ou toque ------------------------------------------------------

/**
 * Mouse escolhe o alvo ao apertar (como sempre foi); no toque, só um toque curto escolhe —
 * arrastar o dedo sobre um boneco para girar a câmera não troca o alvo.
 */
function pickHandlers(onSelect: () => void) {
  return {
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      if (event.nativeEvent.pointerType === "touch") return;
      event.stopPropagation();
      onSelect();
    },
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      onSelect();
    },
  };
}

// --- Plaquinhas presas ao mundo ---------------------------------------------------------

/** Abaixo desta altura de tela as plaquinhas encolhem junto com a cena (celular deitado). */
const LABEL_SCREEN_HEIGHT = 700;
/** Quanto a tela pode encolher as plaquinhas (o texto continua legível). */
const LABEL_SCREEN_MIN = 0.7;
const LABEL_MIN_SCALE = 0.5;
const LABEL_MAX_SCALE = 1.5;
const labelPoint = new Vector3();
const labelCamera = new Vector3();

/** Escala de uma plaquinha pela distância até a câmera e pela altura da tela. */
function labelScale(node: Object3D, camera: Camera, screenHeight: number, distanceFactor: number): number {
  node.updateWorldMatrix(true, false);
  labelPoint.setFromMatrixPosition(node.matrixWorld);
  labelCamera.setFromMatrixPosition(camera.matrixWorld);
  const distance = Math.max(0.01, labelPoint.distanceTo(labelCamera));
  const fov = camera instanceof PerspectiveCamera ? camera.fov : 50;
  const screen = MathUtils.clamp(screenHeight / LABEL_SCREEN_HEIGHT, LABEL_SCREEN_MIN, 1);
  const raw = (distanceFactor * screen) / (2 * Math.tan(MathUtils.degToRad(fov) / 2) * distance);
  return MathUtils.clamp(raw, LABEL_MIN_SCALE, LABEL_MAX_SCALE * screen);
}

/**
 * Plaquinha (nome, vida, números de dano) presa a um ponto do mundo. Diminui com a distância como
 * o `distanceFactor` do drei, mas acompanha a altura da tela (num celular deitado a cena inteira
 * fica menor) e tem limites: um boneco colado na câmera não ganha uma plaquinha do tamanho da
 * tela, e um distante continua legível.
 */
function WorldLabel({ position, distanceFactor, zIndexRange, children }: { position: [number, number, number]; distanceFactor: number; zIndexRange: [number, number]; children: ReactNode }) {
  const anchor = useRef<Group>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const applied = useRef(0);
  const get = useThree((state) => state.get);

  // A plaquinha já aparece na escala certa, sem piscar no tamanho cheio no primeiro quadro.
  const attach = useCallback(
    (element: HTMLDivElement | null) => {
      box.current = element;
      const node = anchor.current;
      if (!element || !node) {
        applied.current = 0;
        return;
      }
      const { camera, size } = get();
      applied.current = labelScale(node, camera, size.height, distanceFactor);
      element.style.transform = `scale(${applied.current.toFixed(3)})`;
    },
    [get, distanceFactor],
  );

  useFrame(({ camera, size }) => {
    const node = anchor.current;
    const element = box.current;
    if (!node || !element) return;
    const scale = labelScale(node, camera, size.height, distanceFactor);
    if (Math.abs(scale - applied.current) < 0.005) return;
    applied.current = scale;
    element.style.transform = `scale(${scale.toFixed(3)})`;
  });

  return (
    <group ref={anchor} position={position}>
      <Html center zIndexRange={zIndexRange} style={{ pointerEvents: "none" }}>
        <div ref={attach} className="world-label">{children}</div>
      </Html>
    </group>
  );
}

/** Configuração "nomes sobre os personagens": todos, só o alvo escolhido ou nenhum. */
function showNameplate(mode: "all" | "target" | "none", selected: boolean): boolean {
  return mode === "all" || (mode === "target" && selected);
}

// --- Outros jogadores -----------------------------------------------------------------

const LOCOMOTION_CLIP: Record<Locomotion, string | undefined> = { idle: undefined, walk: "Walking_A", run: "Running_A" };

function RemotePlayer({ peer, states, preview, selected, onSelect }: { peer: PeerInfo; states: MutableRefObject<Map<string, RemoteState>>; preview: PreviewRequest | null; selected: boolean; onSelect(): void }) {
  const nameplates = useSettings().account.nameplates;
  const group = useRef<Group>(null);
  const [locomotion, setLocomotion] = useState<Locomotion>("idle");
  const initialized = useRef(false);

  useFrame((_, delta) => {
    const state = states.current.get(peer.id);
    const node = group.current;
    if (!state || !node) return;
    if (!initialized.current) {
      node.position.set(state.x, state.y, state.z);
      node.rotation.y = state.yaw;
      initialized.current = true;
    }
    // Interpola entre os pacotes (~10 por segundo) para o movimento ficar suave.
    const k = 1 - Math.exp(-delta * 12);
    node.position.x += (state.x - node.position.x) * k;
    node.position.y += (state.y - node.position.y) * k;
    node.position.z += (state.z - node.position.z) * k;
    node.rotation.y = turnTowards(node.rotation.y, state.yaw, delta * 10);
    if (state.loco !== locomotion) setLocomotion(state.loco);
  });

  const idleClip = LOCOMOTION_CLIP[locomotion];
  return (
    <group ref={group} position={[0, -100, 0]}>
      <ModularCharacter appearance={peer.appearance} preview={preview} {...(idleClip ? { idleClip } : {})} />
      <mesh position-y={1.2} visible={false} {...pickHandlers(onSelect)}>
        <cylinderGeometry args={[0.8, 0.8, 2.6, 8]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.75, selected ? 1.05 : 0.9, 32]} />
        <meshBasicMaterial color={selected ? "#9be37f" : "#6b9bff"} transparent opacity={selected ? 0.95 : 0.6} toneMapped={false} />
      </mesh>
      {showNameplate(nameplates, selected) && (
        <WorldLabel position={[0, 3.1, 0]} distanceFactor={12} zIndexRange={[20, 0]}>
          <div className={selected ? "nameplate ally selected-ally" : "nameplate ally"}>
            <span className="nameplate-name">{peer.name}</span>
            <span className="nameplate-status">{peer.heroName}</span>
          </div>
        </WorldLabel>
      )}
    </group>
  );
}

// --- Bonecos de treino ------------------------------------------------------------------

function TargetDummy({ target, selected, onSelect }: { target: ArenaTarget; selected: boolean; onSelect(): void }) {
  const nameplates = useSettings().account.nameplates;
  const percent = target.hpMax > 0 ? (target.hp / target.hpMax) * 100 : 0;
  const group = useRef<Group>(null);
  const goal = useMemo(() => new Vector3(), []);
  const [walking, setWalking] = useState(false);
  const walkingRef = useRef(false);

  // Posição inicial só na montagem; depois quem move é o useFrame abaixo.
  useLayoutEffect(() => {
    group.current?.position.set(target.position[0], target.position[1], target.position[2]);
    if (group.current) group.current.rotation.y = target.facing;
  }, []);

  // No combate por turnos as criaturas andam: desliza até a nova posição em vez de teleportar.
  useFrame((_, rawDelta) => {
    const node = group.current;
    if (!node) return;
    const delta = Math.min(rawDelta, 0.05);
    goal.set(target.position[0], target.position[1], target.position[2]);
    const distance = node.position.distanceTo(goal);
    const moving = distance > 0.05 && !target.dead;
    if (distance > 12) node.position.copy(goal);
    else if (distance > 0.001) node.position.lerp(goal, Math.min(1, (WALK_SPEED * delta) / distance));
    const heading = moving ? Math.atan2(goal.x - node.position.x, goal.z - node.position.z) : target.facing;
    node.rotation.y = turnTowards(node.rotation.y, heading, delta * 10);
    if (moving !== walkingRef.current) {
      walkingRef.current = moving;
      setWalking(moving);
    }
  });

  const idleClip = target.dead ? "Death_A_Pose" : walking ? "Walking_A" : "Idle_Combat";
  return (
    <group ref={group}>
      <ModularCharacter appearance={target.appearance} preview={target.preview} idleClip={idleClip} />
      {/* Volume invisível para clicar (malhas com skin são imprecisas para raycast). */}
      <mesh position-y={1.2} visible={false} {...pickHandlers(onSelect)}>
        <cylinderGeometry args={[0.8, 0.8, 2.6, 8]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.85, 1.02, 32]} />
        <meshBasicMaterial color={selected ? "#ff6a4d" : "#7a2a20"} transparent opacity={selected ? 0.9 : 0.45} toneMapped={false} />
      </mesh>
      {showNameplate(nameplates, selected) && (
        <WorldLabel position={[0, 3.25, 0]} distanceFactor={12} zIndexRange={[20, 0]}>
          <div className={selected ? "nameplate selected" : "nameplate"}>
            <span className="nameplate-name">{target.name}</span>
            <span className="nameplate-bar"><span style={{ width: `${percent}%` }} /></span>
            {target.statuses.length > 0 && (
              <span className="nameplate-statuses">
                {target.statuses.map((status) => (
                  <span key={status.statusId} style={{ color: STATUSES[status.statusId].color }}>{STATUSES[status.statusId].label} {status.turns}</span>
                ))}
              </span>
            )}
          </div>
        </WorldLabel>
      )}
    </group>
  );
}

function FloatingTexts({ texts }: { texts: readonly FloatingText[] }) {
  const visible = useSettings().account.damageNumbers;
  if (!visible) return null;
  return (
    <>
      {texts.map((text) => (
        <WorldLabel key={text.id} position={text.position as [number, number, number]} distanceFactor={11} zIndexRange={[30, 0]}>
          <span className={`float-text float-${text.tone}`}>{text.text}</span>
        </WorldLabel>
      ))}
    </>
  );
}

// --- Cena ---------------------------------------------------------------------------------

interface ArenaSceneProps {
  readonly map: ArenaMap;
  readonly appearance: CharacterAppearance;
  readonly keys: MutableRefObject<Set<string>>;
  readonly stick: MutableRefObject<StickInput>;
  readonly player: PlayerState;
  readonly playerPreview: PreviewRequest | null;
  readonly locomotion: Locomotion;
  onLocomotion(next: Locomotion): void;
  readonly targets: readonly ArenaTarget[];
  readonly selectedTargetId: string | null;
  onSelectTarget(id: string | null): void;
  readonly floating: readonly FloatingText[];
  /** Relógio da cena, para a página saber o "agora" de busyUntil. */
  readonly clockRef: MutableRefObject<number>;
  readonly peers: readonly PeerInfo[];
  readonly remoteStates: MutableRefObject<Map<string, RemoteState>>;
  readonly remotePreviews: Readonly<Record<string, PreviewRequest>>;
  readonly selectedAllyId: string | null;
  onSelectAlly(id: string): void;
  /** Ponteiro travado: o mouse gira a câmera e o clique mira pelo centro. */
  readonly cameraLocked: boolean;
}

function Clock({ clockRef }: { clockRef: MutableRefObject<number> }) {
  useFrame(({ clock }) => {
    clockRef.current = clock.elapsedTime;
  });
  return null;
}

/**
 * O OrbitControls ouve pointermove/pointerup no documento inteiro enquanto um dedo gira a câmera
 * e não confere de qual dedo veio o evento: um toque no HUD (habilidade, analógico) faria a câmera
 * pular ou parar. Este filtro, registrado antes dele, barra no documento os toques que não começaram
 * no canvas — o React já tratou esses eventos (ele escuta na raiz do app, abaixo do documento).
 */
function IsolateCanvasTouches() {
  const gl = useThree((state) => state.gl);
  const connected = useThree((state) => state.events.connected) as unknown;
  useEffect(() => {
    const surface: HTMLElement = connected instanceof HTMLElement ? connected : gl.domElement;
    const filter = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      const target = event.target;
      if (target instanceof Node && surface.contains(target)) return;
      event.stopImmediatePropagation();
    };
    const types = ["pointermove", "pointerup", "pointercancel"] as const;
    for (const type of types) document.addEventListener(type, filter);
    return () => {
      for (const type of types) document.removeEventListener(type, filter);
    };
  }, [gl, connected]);
  return null;
}

function Torches({ map }: { map: ArenaMap }) {
  // Tochas nas colunas mais próximas do centro, para a cripta não ficar um breu.
  const spots = useMemo(() => [...map.trees].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 6), [map]);
  return (
    <>
      {spots.map((spot, i) => (
        <group key={i} position={[spot.x, 2.6 * spot.scale, spot.z]}>
          <mesh position={[0, 0, 0.62]}>
            <sphereGeometry args={[0.14, 8, 8]} />
            <meshBasicMaterial color="#ffb35c" toneMapped={false} />
          </mesh>
          <pointLight position={[0, 0.2, 0.9]} color="#ff9a4a" intensity={12} distance={12} decay={1.8} />
        </group>
      ))}
      <pointLight position={[0, 4, 0]} color="#ffcf9a" intensity={18} distance={16} decay={1.6} />
    </>
  );
}

export default function ArenaScene(props: ArenaSceneProps) {
  const { map, targets } = props;
  const theme = THEMES[map.theme];
  const { resolved: quality } = useGraphics();
  const { dpr, shadowMap } = QUALITY[quality];
  const sensitivity = useSettings().account.cameraSensitivity;
  return (
    <Canvas className="arena-canvas" shadows={shadowMap > 0} dpr={dpr} camera={{ position: [0, 6, 10], fov: 50 }} onPointerMissed={(event) => {
        // Só o clique esquerdo limpa o alvo (o direito gira a câmera); travado, quem decide é a mira.
        if (event.type === "click" && event.button === 0 && !props.cameraLocked) props.onSelectTarget(null);
      }}>
      {theme.outdoor ? <Sky sunPosition={[40, 30, -20]} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} /> : <color attach="background" args={[theme.background]} />}
      <fog attach="fog" args={[...theme.fog]} />
      <hemisphereLight args={[...theme.hemisphere]} />
      {!theme.outdoor && <Torches map={map} />}
      {/* A chave troca a luz quando muda a qualidade (o mapa de sombra precisa ser recriado). */}
      <directionalLight
        key={quality}
        position={[25, 35, -15]}
        color={theme.sun[0]}
        intensity={theme.sun[1]}
        castShadow={shadowMap > 0}
        shadow-mapSize={[Math.max(shadowMap, 512), Math.max(shadowMap, 512)]}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-bias={-0.0005}
      />

      <Ground map={map} />
      <Obstacles map={map} />
      <Rocks map={map} />
      <ContactShadows position={[0, 0.03, 0]} scale={map.halfSize * 2} opacity={0.35} blur={2} far={4} frames={1} />

      <Suspense fallback={null}>
        <Player
          appearance={props.appearance}
          map={map}
          keys={props.keys}
          stick={props.stick}
          state={props.player}
          preview={props.playerPreview}
          locomotion={props.locomotion}
          onLocomotion={props.onLocomotion}
          creatures={props.targets}
        />
        {props.peers.map((peer) => (
          <RemotePlayer
            key={peer.id}
            peer={peer}
            states={props.remoteStates}
            preview={props.remotePreviews[peer.id] ?? null}
            selected={props.selectedAllyId === peer.id}
            onSelect={() => !props.cameraLocked && props.onSelectAlly(peer.id)}
          />
        ))}
        {targets.map((target) => (
          <TargetDummy key={`${map.seed}-${map.theme}-${target.id}-${target.name}`} target={target} selected={target.id === props.selectedTargetId} onSelect={() => !props.cameraLocked && props.onSelectTarget(target.id)} />
        ))}
      </Suspense>
      <FloatingTexts texts={props.floating} />

      {/* Botão direito gira, roda/meio aproxima; o esquerdo fica livre para mirar e clicar. */}
      <OrbitControls makeDefault enablePan={false} rotateSpeed={sensitivity} minDistance={5} maxDistance={18} minPolarAngle={0.35} maxPolarAngle={1.35} mouseButtons={{ MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }} />
      <MouseLook active={props.cameraLocked} targets={targets} onSelectTarget={props.onSelectTarget} />
      <FollowCamera state={props.player} />
      <Clock clockRef={props.clockRef} />
      <IsolateCanvasTouches />
    </Canvas>
  );
}
