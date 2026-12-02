import { ContactShadows, Html, OrbitControls, Sky } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Color, Object3D, Vector3, type Group, type InstancedMesh } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { CharacterAppearance } from "../character/appearance";
import { ModularCharacter, type PreviewRequest } from "../character/ModularCharacter";
import { resolveCollisions, type ArenaMap } from "./generateMap";
import type { PeerInfo, RemoteState } from "./useArenaRoom";

export type Locomotion = "idle" | "walk" | "run";

export interface PlayerState {
  readonly position: Vector3;
  yaw: number;
  velocityY: number;
  /** Até quando o personagem está preso numa ação (segundos do relógio da cena). */
  busyUntil: number;
  /** Para onde virar durante uma ação (alvo). */
  faceTarget: Vector3 | null;
  jumpRequested: boolean;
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
  };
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
  readonly dead: boolean;
  readonly preview: PreviewRequest | null;
  readonly conditions: readonly string[];
}

export interface FloatingText {
  readonly id: string;
  readonly text: string;
  readonly tone: "damage" | "crit" | "heal" | "miss" | "status";
  readonly position: readonly [number, number, number];
}

const WALK_SPEED = 3.4;
const RUN_SPEED = 7.2;
const GRAVITY = 24;
const JUMP_SPEED = 8;
const PLAYER_RADIUS = 0.6;

// --- Cenário -------------------------------------------------------------------------

function Trees({ map }: { map: ArenaMap }) {
  const trunks = useRef<InstancedMesh>(null);
  const crownsLow = useRef<InstancedMesh>(null);
  const crownsHigh = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    map.trees.forEach((tree, i) => {
      dummy.position.set(tree.x, 0.9 * tree.scale, tree.z);
      dummy.rotation.set(0, tree.rotation, 0);
      dummy.scale.setScalar(tree.scale);
      dummy.updateMatrix();
      trunks.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tree.x, 2.6 * tree.scale, tree.z);
      dummy.updateMatrix();
      crownsLow.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.3 + tree.hue, 0.45, 0.28);
      crownsLow.current?.setColorAt(i, color);

      dummy.position.set(tree.x, 3.7 * tree.scale, tree.z);
      dummy.scale.setScalar(tree.scale * 0.75);
      dummy.updateMatrix();
      crownsHigh.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.31 + tree.hue, 0.5, 0.33);
      crownsHigh.current?.setColorAt(i, color);
    });
    for (const mesh of [trunks.current, crownsLow.current, crownsHigh.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [map]);

  const count = map.trees.length;
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, count]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.32, 1.8, 6]} />
        <meshStandardMaterial color="#5a3a24" roughness={1} flatShading />
      </instancedMesh>
      <instancedMesh ref={crownsLow} args={[undefined, undefined, count]} castShadow>
        <coneGeometry args={[1.5, 2.4, 7]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={crownsHigh} args={[undefined, undefined, count]} castShadow>
        <coneGeometry args={[1.2, 2, 7]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
    </group>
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
      <meshStandardMaterial color="#77736c" roughness={1} flatShading />
    </instancedMesh>
  );
}

function Ground({ map }: { map: ArenaMap }) {
  const size = map.halfSize * 2;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[size + 40, size + 40]} />
        <meshStandardMaterial color="#4f6b34" roughness={1} />
      </mesh>
      {map.patches.map((patch, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[patch.x, 0.01 + i * 0.0004, patch.z]} receiveShadow>
          <circleGeometry args={[patch.radius, 18]} />
          <meshStandardMaterial color={new Color().setHSL(0.24, 0.38, 0.27 + patch.shade)} roughness={1} />
        </mesh>
      ))}
      {/* Clareira central onde o personagem nasce. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.02} receiveShadow>
        <circleGeometry args={[5.5, 32]} />
        <meshStandardMaterial color="#8a7552" roughness={1} />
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
  readonly state: PlayerState;
  readonly preview: PreviewRequest | null;
  readonly locomotion: Locomotion;
  onLocomotion(next: Locomotion): void;
}

function Player({ appearance, map, keys, state, preview, locomotion, onLocomotion }: PlayerProps) {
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
    if (!busy) {
      if (pressed.has("KeyW") || pressed.has("ArrowUp")) move.add(forward);
      if (pressed.has("KeyS") || pressed.has("ArrowDown")) move.sub(forward);
      if (pressed.has("KeyD") || pressed.has("ArrowRight")) move.add(right);
      if (pressed.has("KeyA") || pressed.has("ArrowLeft")) move.sub(right);
    }

    const moving = move.lengthSq() > 0;
    const running = moving && (pressed.has("ShiftLeft") || pressed.has("ShiftRight"));
    if (moving) {
      move.normalize().multiplyScalar((running ? RUN_SPEED : WALK_SPEED) * delta);
      const [x, z] = resolveCollisions(state.position.x + move.x, state.position.z + move.z, PLAYER_RADIUS, map);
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

// --- Outros jogadores -----------------------------------------------------------------

const LOCOMOTION_CLIP: Record<Locomotion, string | undefined> = { idle: undefined, walk: "Walking_A", run: "Running_A" };

function RemotePlayer({ peer, states, preview }: { peer: PeerInfo; states: MutableRefObject<Map<string, RemoteState>>; preview: PreviewRequest | null }) {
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
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.75, 0.9, 32]} />
        <meshBasicMaterial color="#6b9bff" transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <Html position={[0, 3.1, 0]} center distanceFactor={12} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className="nameplate ally">
          <span className="nameplate-name">{peer.name}</span>
          <span className="nameplate-status">{peer.heroName}</span>
        </div>
      </Html>
    </group>
  );
}

// --- Bonecos de treino ------------------------------------------------------------------

function TargetDummy({ target, selected, onSelect }: { target: ArenaTarget; selected: boolean; onSelect(): void }) {
  const percent = target.hpMax > 0 ? (target.hp / target.hpMax) * 100 : 0;
  return (
    <group position={target.position as [number, number, number]} rotation-y={target.facing}>
      <ModularCharacter appearance={target.appearance} preview={target.preview} idleClip={target.dead ? "Death_A_Pose" : "Idle_Combat"} />
      {/* Volume invisível para clicar (malhas com skin são imprecisas para raycast). */}
      <mesh
        position-y={1.2}
        visible={false}
        onPointerDown={(event) => {
          event.stopPropagation();
          onSelect();
        }}
      >
        <cylinderGeometry args={[0.8, 0.8, 2.6, 8]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.85, 1.02, 32]} />
        <meshBasicMaterial color={selected ? "#ff6a4d" : "#7a2a20"} transparent opacity={selected ? 0.9 : 0.45} toneMapped={false} />
      </mesh>
      <Html position={[0, 3.25, 0]} center distanceFactor={12} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className={selected ? "nameplate selected" : "nameplate"}>
          <span className="nameplate-name">{target.name}</span>
          <span className="nameplate-bar"><span style={{ width: `${percent}%` }} /></span>
          {target.conditions.length > 0 && <span className="nameplate-status">{target.conditions.join(" · ")}</span>}
        </div>
      </Html>
    </group>
  );
}

function FloatingTexts({ texts }: { texts: readonly FloatingText[] }) {
  return (
    <>
      {texts.map((text) => (
        <Html key={text.id} position={text.position as [number, number, number]} center distanceFactor={11} zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
          <span className={`float-text float-${text.tone}`}>{text.text}</span>
        </Html>
      ))}
    </>
  );
}

// --- Cena ---------------------------------------------------------------------------------

interface ArenaSceneProps {
  readonly map: ArenaMap;
  readonly appearance: CharacterAppearance;
  readonly keys: MutableRefObject<Set<string>>;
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
}

function Clock({ clockRef }: { clockRef: MutableRefObject<number> }) {
  useFrame(({ clock }) => {
    clockRef.current = clock.elapsedTime;
  });
  return null;
}

export default function ArenaScene(props: ArenaSceneProps) {
  const { map, targets } = props;
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 6, 10], fov: 50 }} onPointerMissed={() => props.onSelectTarget(null)}>
      <Sky sunPosition={[40, 30, -20]} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} />
      <fog attach="fog" args={["#b9c7d6", 35, 85]} />
      <hemisphereLight args={["#dfeaff", "#4a5a2a", 0.9]} />
      <directionalLight
        position={[25, 35, -15]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-bias={-0.0005}
      />

      <Ground map={map} />
      <Trees map={map} />
      <Rocks map={map} />
      <ContactShadows position={[0, 0.03, 0]} scale={map.halfSize * 2} opacity={0.35} blur={2} far={4} frames={1} />

      <Suspense fallback={null}>
        <Player
          appearance={props.appearance}
          map={map}
          keys={props.keys}
          state={props.player}
          preview={props.playerPreview}
          locomotion={props.locomotion}
          onLocomotion={props.onLocomotion}
        />
        {props.peers.map((peer) => (
          <RemotePlayer key={peer.id} peer={peer} states={props.remoteStates} preview={props.remotePreviews[peer.id] ?? null} />
        ))}
        {targets.map((target) => (
          <TargetDummy key={target.id} target={target} selected={target.id === props.selectedTargetId} onSelect={() => props.onSelectTarget(target.id)} />
        ))}
      </Suspense>
      <FloatingTexts texts={props.floating} />

      <OrbitControls makeDefault enablePan={false} minDistance={5} maxDistance={18} minPolarAngle={0.35} maxPolarAngle={1.35} />
      <FollowCamera state={props.player} />
      <Clock clockRef={props.clockRef} />
    </Canvas>
  );
}
