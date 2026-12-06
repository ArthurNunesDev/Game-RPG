import { Stars } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useMemo } from "react";
import { CLASSES } from "../character/classes";
import { ModularCharacter } from "../character/ModularCharacter";
import { pixelRatio, useGraphics, useReducedMotion, useThemeColor } from "../../settings/hooks";
import { Campfire } from "./Campfire";

interface Seat {
  readonly classId: keyof typeof CLASSES;
  readonly angle: number;
  readonly radius: number;
  readonly idle: string;
  readonly offset: number;
}

// Grupo ao redor da fogueira, todos virados para o fogo.
const SEATS: readonly Seat[] = [
  { classId: "warrior", angle: 1.85, radius: 2.9, idle: "Idle", offset: 0 },
  { classId: "mage", angle: 2.5, radius: 2.7, idle: "Sit_Floor_Idle", offset: 0.8 },
  { classId: "ranger", angle: 3.14, radius: 2.9, idle: "Sit_Chair_Idle", offset: 1.7 },
  { classId: "barbarian", angle: 3.78, radius: 2.7, idle: "Sit_Floor_Idle", offset: 0.4 },
  { classId: "death_knight", angle: 4.45, radius: 2.9, idle: "Idle_Combat", offset: 2.4 },
];

const ROCKS = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * Math.PI * 2 + (i % 3) * 0.1;
  const radius = 6.2 + ((i * 37) % 10) * 0.25;
  return { angle, radius, scale: 0.25 + ((i * 13) % 7) * 0.09, tilt: i * 0.9 };
});

function CameraDrift() {
  // Movimento reduzido (sistema ou configurações): câmera parada no enquadramento inicial.
  const still = useReducedMotion();
  useFrame(({ camera, clock, size }) => {
    const t = still ? 0 : clock.elapsedTime * 0.12;
    // Tela larga: grupo à direita do quadro (o menu ocupa a esquerda). Tela em pé (celular,
    // tablet): grupo centralizado no alto, com a câmera mais longe (o menu ocupa a parte de baixo).
    const aspect = size.width / Math.max(1, size.height);
    const k = Math.min(1, Math.max(0, (1.25 - aspect) / 0.65));
    const mix = (wide: number, tall: number) => wide + (tall - wide) * k;
    camera.position.set(
      mix(-2.4, 0) + Math.sin(t) * mix(0.9, 0.5),
      mix(3.6, 4.6) + Math.sin(t * 0.7) * 0.15,
      mix(10.4, 16.5) + Math.cos(t) * 0.4,
    );
    camera.lookAt(mix(-2.15, 0), mix(0.9, -0.1), mix(-1.0, -1.2));
  });
  return null;
}

function Stool({ angle, radius }: { angle: number; radius: number }) {
  return (
    <mesh position={[Math.sin(angle) * radius, 0.22, Math.cos(angle) * radius]} castShadow receiveShadow>
      <cylinderGeometry args={[0.32, 0.36, 0.44, 7]} />
      <meshStandardMaterial color="#3b2a1e" roughness={1} flatShading />
    </mesh>
  );
}

function Party() {
  const seats = useMemo(
    () =>
      SEATS.map((seat) => ({
        ...seat,
        position: [Math.sin(seat.angle) * seat.radius, 0, Math.cos(seat.angle) * seat.radius] as [number, number, number],
        rotation: seat.angle + Math.PI,
      })),
    [],
  );

  return (
    <>
      {seats.map((seat) => (
        <group key={seat.classId} position={seat.position} rotation-y={seat.rotation}>
          {seat.idle === "Sit_Chair_Idle" && <Stool angle={0} radius={-0.05} />}
          <ModularCharacter appearance={CLASSES[seat.classId].preset} idleClip={seat.idle} timeOffset={seat.offset} />
        </group>
      ))}
    </>
  );
}

/** Cena de fundo do menu inicial e da tela de login. */
export default function TitleScene() {
  const graphics = useGraphics();
  // Céu e névoa na cor de fundo do tema (no padrão, o mesmo preto azulado de sempre).
  const night = useThemeColor("--night");
  return (
    <Canvas shadows={graphics.resolved !== "low"} dpr={pixelRatio(graphics, [1, 1.75])} camera={{ position: [-2.2, 3.3, 9], fov: 34 }} gl={{ antialias: true }}>
      <color attach="background" args={[night]} />
      <fog attach="fog" args={[night, 10, 22]} />
      <hemisphereLight args={["#4a5a8f", "#24150b", 0.9]} />
      <directionalLight position={[-6, 8, -4]} intensity={0.5} color="#7f9cff" />

      <Stars radius={60} depth={30} count={2200} factor={3} saturation={0} fade speed={0.4} />

      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[12, 48]} />
        <meshStandardMaterial color="#1b1712" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005} receiveShadow>
        <circleGeometry args={[4.2, 32]} />
        <meshStandardMaterial color="#2a2219" roughness={1} />
      </mesh>
      {ROCKS.map((rock) => (
        <mesh
          key={rock.angle}
          position={[Math.sin(rock.angle) * rock.radius, rock.scale * 0.4, Math.cos(rock.angle) * rock.radius]}
          rotation={[rock.tilt, rock.tilt * 1.7, 0]}
          scale={rock.scale * 2}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[0.5, 0]} />
          <meshStandardMaterial color="#2c2a28" roughness={1} flatShading />
        </mesh>
      ))}

      <Campfire />
      <Suspense fallback={null}>
        <Party />
      </Suspense>
      <CameraDrift />
    </Canvas>
  );
}
