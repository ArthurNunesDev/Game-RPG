import { ContactShadows, OrbitControls, useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import type { CharacterAppearance } from "./appearance";
import { ModularCharacter, type PreviewRequest } from "./ModularCharacter";

/** Overlay em DOM fora do Canvas: <Html> do drei como fallback de Suspense quebra o reconciler no unmount. */
function LoaderOverlay() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return <div className="viewer-loader">Carregando {Math.round(progress)}%</div>;
}

interface CharacterViewerProps {
  readonly appearance: CharacterAppearance;
  readonly preview?: PreviewRequest | null;
  /** Câmera mais próxima e sem controles, para miniaturas. */
  readonly compact?: boolean;
}

export function CharacterViewer({ appearance, preview = null, compact = false }: CharacterViewerProps) {
  return (
    <div className="viewer">
    <Canvas
      shadows
      dpr={[1, compact ? 1.5 : 2]}
      camera={{ position: compact ? [0, 1.6, 5] : [0, 1.9, 7.6], fov: compact ? 32 : 35 }}
      gl={{ antialias: true, preserveDrawingBuffer: false }}
    >
      <color attach="background" args={["#17130f"]} />
      <fog attach="fog" args={["#17130f", 9, 18]} />

      <hemisphereLight args={["#fff4e0", "#3a2c22", 0.9]} />
      <directionalLight
        position={[3, 6, 4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={4}
        shadow-camera-bottom={-1}
      />
      <directionalLight position={[-4, 3, -3]} intensity={0.9} color="#9fb6ff" />

      <Suspense fallback={null}>
        <ModularCharacter appearance={appearance} preview={preview} />
      </Suspense>

      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[2.2, 48]} />
        <meshStandardMaterial color="#2a221b" roughness={1} />
      </mesh>
      <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={6} blur={2.4} far={3} />

      <OrbitControls
        target={[0, 1.15, 0]}
        enablePan={false}
        enableZoom={!compact}
        enableRotate={!compact}
        minDistance={2.5}
        maxDistance={8}
        minPolarAngle={Math.PI * 0.2}
        maxPolarAngle={Math.PI * 0.52}
      />
    </Canvas>
    <LoaderOverlay />
    </div>
  );
}
