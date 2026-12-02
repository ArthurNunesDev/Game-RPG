import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh, PointLight } from "three";

const LOGS = [0, 1, 2, 3, 4].map((i) => (i / 5) * Math.PI * 2);
const STONES = Array.from({ length: 11 }, (_, i) => (i / 11) * Math.PI * 2);

/** Fogueira low-poly: troncos, pedras, chamas pulsantes, brasas e luz tremulante. */
export function Campfire({ position = [0, 0, 0] as [number, number, number] }) {
  const light = useRef<PointLight>(null);
  const flameOuter = useRef<Mesh>(null);
  const flameInner = useRef<Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const flicker = Math.sin(t * 13) * 0.15 + Math.sin(t * 7.3) * 0.2 + Math.sin(t * 23.1) * 0.08;
    if (light.current) light.current.intensity = 24 + flicker * 8;
    if (flameOuter.current) {
      flameOuter.current.scale.set(1 + flicker * 0.08, 1 + flicker * 0.25, 1 + flicker * 0.08);
      flameOuter.current.rotation.y = t * 0.8;
    }
    if (flameInner.current) {
      flameInner.current.scale.set(1 - flicker * 0.06, 1 + flicker * 0.3, 1 - flicker * 0.06);
      flameInner.current.rotation.y = -t * 1.3;
    }
  });

  return (
    <group position={position}>
      {LOGS.map((angle) => (
        <mesh
          key={angle}
          position={[Math.cos(angle) * 0.22, 0.12, Math.sin(angle) * 0.22]}
          rotation={[0, -angle, Math.PI / 2.6]}
          castShadow
        >
          <cylinderGeometry args={[0.07, 0.09, 0.75, 6]} />
          <meshStandardMaterial color="#4a2f1f" roughness={1} flatShading />
        </mesh>
      ))}
      {STONES.map((angle, i) => (
        <mesh
          key={angle}
          position={[Math.cos(angle) * 0.62, 0.07, Math.sin(angle) * 0.62]}
          rotation={[i * 0.7, i * 1.3, 0]}
          receiveShadow
          castShadow
        >
          <dodecahedronGeometry args={[0.12 + (i % 3) * 0.025, 0]} />
          <meshStandardMaterial color="#5c5650" roughness={1} flatShading />
        </mesh>
      ))}

      <mesh ref={flameOuter} position={[0, 0.48, 0]}>
        <coneGeometry args={[0.28, 0.85, 7, 1, true]} />
        <meshBasicMaterial color="#ff7a1f" transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <mesh ref={flameInner} position={[0, 0.4, 0]}>
        <coneGeometry args={[0.15, 0.6, 6, 1, true]} />
        <meshBasicMaterial color="#ffd36b" transparent opacity={0.95} toneMapped={false} />
      </mesh>

      <pointLight
        ref={light}
        position={[0, 0.9, 0]}
        color="#ff9a4a"
        intensity={24}
        distance={16}
        decay={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.002}
      />
      <Sparkles count={46} scale={[1.1, 2.6, 1.1]} position={[0, 1.4, 0]} size={3.2} speed={0.7} color="#ffb35c" opacity={0.9} />
    </group>
  );
}
