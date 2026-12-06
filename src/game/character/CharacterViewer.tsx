import { ContactShadows, OrbitControls, Sparkles } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import { Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { CharacterAppearance } from "./appearance";
import { pixelRatio, useGraphics, useReducedMotion } from "../../settings/hooks";
import { ModularCharacter, type PreviewRequest } from "./ModularCharacter";

export type CameraFocus = "body" | "face";

const FOCUS: Record<CameraFocus, { position: Vector3; target: Vector3 }> = {
  body: { position: new Vector3(0, 1.9, 7.4), target: new Vector3(0, 1.15, 0) },
  face: { position: new Vector3(0, 2.2, 4.6), target: new Vector3(0, 1.95, 0) },
};

/** Leva câmera e alvo até o enquadramento escolhido; depois devolve o controle ao usuário. */
function CameraRig({ focus }: { focus: CameraFocus }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  const animating = useRef(true);
  const desired = useRef(new Vector3());

  useEffect(() => {
    animating.current = true;
  }, [focus]);

  useFrame((_, delta) => {
    if (!animating.current || !controls) return;
    const goal = FOCUS[focus];
    // Preserva o ângulo horizontal que o usuário escolheu ao girar.
    const azimuth = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    const distance = goal.position.z - goal.target.z;
    desired.current.set(
      goal.target.x + Math.sin(azimuth) * distance,
      goal.position.y,
      goal.target.z + Math.cos(azimuth) * distance,
    );
    const k = 1 - Math.exp(-delta * 6);
    camera.position.lerp(desired.current, k);
    controls.target.lerp(goal.target, k);
    controls.update();
    if (camera.position.distanceTo(desired.current) < 0.01 && controls.target.distanceTo(goal.target) < 0.01) {
      animating.current = false;
    }
  });
  return null;
}

function Pedestal() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[1.5, 48]} />
        <meshStandardMaterial color="#231c16" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <ringGeometry args={[1.42, 1.5, 64]} />
        <meshBasicMaterial color="#d9a441" transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <ringGeometry args={[1.62, 1.64, 64]} />
        <meshBasicMaterial color="#d9a441" transparent opacity={0.22} toneMapped={false} />
      </mesh>
    </group>
  );
}

interface CharacterViewerProps {
  readonly appearance: CharacterAppearance;
  readonly preview?: PreviewRequest | null;
  readonly focus?: CameraFocus;
  /** Gira lentamente (tela de seleção). */
  readonly autoRotate?: boolean;
  readonly interactive?: boolean;
  /**
   * O visualizador fica numa página que rola (lista de heróis no celular): o dedo arrastando na
   * vertical rola a página e, na horizontal, gira o modelo.
   */
  readonly pageScroll?: boolean;
}

export function CharacterViewer({
  appearance,
  preview = null,
  focus = "body",
  autoRotate = false,
  interactive = true,
  pageScroll = false,
}: CharacterViewerProps) {
  // Sem interação (ficha, campanha) o canvas nem recebe toques: senão prenderia a rolagem da
  // página no celular, porque o OrbitControls bloqueia os gestos do navegador sobre ele.
  const className = !interactive ? "viewer-canvas viewer-static" : pageScroll ? "viewer-canvas viewer-pan-y" : "viewer-canvas";
  const graphics = useGraphics();
  const still = useReducedMotion();
  const shadows = graphics.resolved !== "low";
  return (
    <Canvas
      shadows={shadows}
      dpr={pixelRatio(graphics, [1, 2])}
      camera={{ position: FOCUS.body.position.toArray(), fov: 35 }}
      gl={{ antialias: true, alpha: true }}
      className={className}
    >
      <fog attach="fog" args={["#0d0b0a", 9, 20]} />
      <hemisphereLight args={["#fff1dc", "#2b1f17", 0.85]} />
      <directionalLight
        position={[3, 6, 4]}
        intensity={2.1}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={4}
        shadow-camera-bottom={-1}
      />
      {/* Contraluz frio para destacar a silhueta contra o fundo escuro. */}
      <directionalLight position={[-3, 3.5, -4]} intensity={1.6} color="#8fb0ff" />
      <pointLight position={[0, 0.3, 1.6]} intensity={2.2} distance={4} color="#ffb35c" />

      <Suspense fallback={null}>
        <ModularCharacter appearance={appearance} preview={preview} />
      </Suspense>

      <Pedestal />
      <ContactShadows position={[0, 0.01, 0]} opacity={0.6} scale={5} blur={2.2} far={3} />
      <Sparkles count={24} scale={[3.5, 3, 3.5]} position={[0, 1.5, 0]} size={2} speed={0.25} color="#ffcf8a" opacity={0.5} />

      <OrbitControls
        makeDefault
        target={FOCUS.body.target.toArray()}
        enablePan={false}
        enableZoom={interactive}
        enableRotate={interactive}
        autoRotate={autoRotate && !still}
        autoRotateSpeed={0.8}
        minDistance={2.2}
        maxDistance={9}
        minPolarAngle={Math.PI * 0.2}
        maxPolarAngle={Math.PI * 0.53}
      />
      <CameraRig focus={focus} />
    </Canvas>
  );
}
