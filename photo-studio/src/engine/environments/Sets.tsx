import { useMemo } from 'react';
import { CatmullRomCurve3, Color, TubeGeometry, Vector3 } from 'three';
import type { EnvironmentConfig } from '../../config/types';
import { cycloramaGeometry, useDisposable, WetFloor } from './common';
import { brickTexture, facadeTextures, noiseTexture, rng } from './textures';

type SetProps = { env: EnvironmentConfig };

/* ---------------------------------------------------------------- Studio */

export function StudioSet({ env }: SetProps) {
  // Floor runs from z=+8 to -2, sweeps up with a 2.5 m radius into a wall at z=-4.5.
  const geo = useDisposable(() => cycloramaGeometry(26, 10, 2.5, 10), []);
  return (
    <group>
      <mesh geometry={geo} position={[0, 0, 3]} receiveShadow>
        <meshStandardMaterial color={env.backdropColor} roughness={0.92} metalness={0} />
      </mesh>
      {env.wetFloor && <WetFloor size={[26, 10]} color={env.backdropColor} />}
    </group>
  );
}

/* ---------------------------------------------------------------- Street */

function StreetLamp({ x, z, flip, glow }: { x: number; z: number; flip: boolean; glow: number }) {
  const dir = flip ? -1 : 1;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 3, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.09, 6, 8]} />
        <meshStandardMaterial color="#2b2f33" roughness={0.6} metalness={0.6} />
      </mesh>
      <mesh position={[dir * 0.7, 6, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 1.4, 6]} />
        <meshStandardMaterial color="#2b2f33" roughness={0.6} metalness={0.6} />
      </mesh>
      <mesh position={[dir * 1.35, 5.92, 0]}>
        <boxGeometry args={[0.5, 0.1, 0.25]} />
        <meshStandardMaterial color="#111" emissive="#ffcf8a" emissiveIntensity={glow * 6} />
      </mesh>
    </group>
  );
}

export function StreetSet({ env }: SetProps) {
  const asphalt = useDisposable(() => {
    const t = noiseTexture(3, 70, 40);
    t.repeat.set(4, 40);
    return t;
  }, []);
  const pavement = useDisposable(() => {
    const t = noiseTexture(5, 160, 30);
    t.repeat.set(2, 40);
    return t;
  }, []);
  const buildings = useMemo(() => {
    const r = rng(11);
    const out: { x: number; z: number; w: number; d: number; h: number; color: string; seed: number }[] = [];
    for (const side of [-1, 1]) {
      let z = 12;
      while (z > -140) {
        const d = 8 + r() * 10;
        const h = 8 + r() * 26;
        const w = 10;
        const hue = 20 + r() * 25;
        const color = new Color().setHSL(hue / 360, 0.12 + r() * 0.12, 0.35 + r() * 0.25).getStyle();
        out.push({ x: side * (9 + w / 2), z: z - d / 2, w, d, h, color, seed: Math.floor(r() * 1000) });
        z -= d + 0.4;
      }
    }
    return out;
  }, []);
  const facades = useDisposable(() => {
    const f = facadeTextures(21, 6, 10);
    return { ...f, dispose: () => (f.map.dispose(), f.emissive.dispose()) };
  }, []);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -60]} receiveShadow>
        <planeGeometry args={[12, 160]} />
        <meshStandardMaterial map={asphalt} color={env.backdropColor} roughness={0.85} />
      </mesh>
      {env.wetFloor && <WetFloor size={[12, 60]} color="#2a2a2a" />}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 7.5, 0.075, -60]} receiveShadow castShadow>
          <boxGeometry args={[3, 0.15, 160]} />
          <meshStandardMaterial map={pavement} color="#b9b4ab" roughness={0.9} />
        </mesh>
      ))}
      {Array.from({ length: 18 }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[0, 0.005, 10 - i * 8]}>
          <planeGeometry args={[0.15, 3]} />
          <meshStandardMaterial color="#e8e3d0" roughness={0.6} />
        </mesh>
      ))}
      {buildings.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2, b.z]} castShadow receiveShadow>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial
            color={b.color}
            map={facades.map}
            emissiveMap={facades.emissive}
            emissive="#ffffff"
            emissiveIntensity={0.15 * env.practicals}
            roughness={0.8}
          />
        </mesh>
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <StreetLamp key={i} x={(i % 2 ? 1 : -1) * 6.4} z={6 - i * 14} flip={i % 2 === 1} glow={env.practicals} />
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------- Neon alley */

const NEON = [
  { pos: [-2.42, 3.2, -3], size: [0.06, 0.08, 2.6], color: '#ff2a8a' },
  { pos: [2.42, 2.6, -6], size: [0.06, 1.6, 0.08], color: '#19e3ff' },
  { pos: [2.42, 3.6, -1.5], size: [0.06, 0.08, 1.8], color: '#9d4dff' },
  { pos: [-2.42, 2.2, -9], size: [0.06, 0.08, 3], color: '#19e3ff' },
  { pos: [0, 4.4, -16], size: [3, 0.1, 0.06], color: '#ff2a8a' },
  { pos: [-2.42, 4.5, -12], size: [0.06, 1.2, 0.08], color: '#ffb02e' },
] as const;

export function AlleySet({ env }: SetProps) {
  const brick = useDisposable(() => {
    const t = brickTexture();
    t.repeat.set(10, 3);
    return t;
  }, []);
  const ground = useDisposable(() => {
    const t = noiseTexture(9, 60, 50);
    t.repeat.set(2, 12);
    return t;
  }, []);
  const k = env.practicals;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -15]} receiveShadow>
        <planeGeometry args={[5, 50]} />
        <meshStandardMaterial map={ground} color="#3a3d44" roughness={0.6} />
      </mesh>
      {env.wetFloor && <WetFloor size={[5, 50]} color="#24262c" y={0.003} />}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.5, 5, -15]} rotation-y={(-s * Math.PI) / 2} receiveShadow>
          <planeGeometry args={[50, 10]} />
          <meshStandardMaterial map={brick} color={env.backdropColor} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 5, -40]} receiveShadow>
        <planeGeometry args={[5, 10]} />
        <meshStandardMaterial map={brick} color={env.backdropColor} roughness={0.9} />
      </mesh>
      {NEON.map((n, i) => (
        <mesh key={i} position={n.pos as unknown as [number, number, number]}>
          <boxGeometry args={n.size as unknown as [number, number, number]} />
          <meshStandardMaterial color="#000" emissive={n.color} emissiveIntensity={8 * k} toneMapped />
        </mesh>
      ))}
      {/* Practical light spill from the neon (no shadows, cheap). */}
      <pointLight position={[-2.1, 3.2, -3]} color="#ff2a8a" intensity={5 * k} distance={9} decay={2} />
      <pointLight position={[2.1, 2.6, -6]} color="#19e3ff" intensity={5 * k} distance={9} decay={2} />
      <pointLight position={[2.1, 3.6, -1.5]} color="#9d4dff" intensity={3 * k} distance={7} decay={2} />
      <pointLight position={[0, 4.2, -15]} color="#ff2a8a" intensity={8 * k} distance={14} decay={2} />
      {/* Clutter */}
      <mesh position={[-1.7, 0.6, -7]} castShadow receiveShadow>
        <boxGeometry args={[1.2, 1.2, 2]} />
        <meshStandardMaterial color="#1f4a3a" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[1.95, 4, -10]} castShadow>
        <boxGeometry args={[0.8, 0.7, 1]} />
        <meshStandardMaterial color="#77797c" roughness={0.6} metalness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.3, 6.5, -15]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.07, 0.07, 50, 8]} />
          <meshStandardMaterial color="#555" roughness={0.4} metalness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------- Parking garage */

export function GarageSet({ env }: SetProps) {
  const concrete = useDisposable(() => {
    const t = noiseTexture(13, 150, 40);
    t.repeat.set(8, 8);
    return t;
  }, []);
  const k = env.practicals;
  const columns: [number, number][] = [];
  for (const x of [-6, 6]) for (let z = 8; z >= -40; z -= 8) columns.push([x, z]);
  const tubes: [number, number][] = [];
  for (const x of [-3, 3]) for (let z = 6; z >= -38; z -= 4) tubes.push([x, z]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -15]} receiveShadow>
        <planeGeometry args={[30, 60]} />
        <meshStandardMaterial map={concrete} color={env.backdropColor} roughness={0.8} />
      </mesh>
      {env.wetFloor && <WetFloor size={[30, 60]} color="#55554f" />}
      <mesh rotation-x={Math.PI / 2} position={[0, 3, -15]} receiveShadow>
        <planeGeometry args={[30, 60]} />
        <meshStandardMaterial map={concrete} color="#8a8a84" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.5, -42]} receiveShadow>
        <planeGeometry args={[30, 3]} />
        <meshStandardMaterial map={concrete} color="#6d6d68" roughness={0.9} />
      </mesh>
      {columns.map(([x, z], i) => (
        <mesh key={i} position={[x, 1.5, z]} castShadow receiveShadow>
          <boxGeometry args={[0.6, 3, 0.6]} />
          <meshStandardMaterial map={concrete} color="#9c9c95" roughness={0.85} />
        </mesh>
      ))}
      {tubes.map(([x, z], i) => (
        <mesh key={i} position={[x, 2.95, z]}>
          <boxGeometry args={[0.12, 0.05, 1.5]} />
          <meshStandardMaterial color="#000" emissive="#e6ffe9" emissiveIntensity={10 * k} />
        </mesh>
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[-4.5 + i * 2.5 - 4, 0.004, -9]}>
          <planeGeometry args={[0.1, 5]} />
          <meshStandardMaterial color="#e6d36a" roughness={0.7} />
        </mesh>
      ))}
      {/* Practical fluorescent fixtures near the subject as area lights (no shadows). */}
      {[
        [-3, 2],
        [3, 2],
        [-3, -2],
        [3, -2],
      ].map(([x, z], i) => (
        <rectAreaLight key={i} position={[x, 2.9, z]} rotation-x={-Math.PI / 2} width={0.2} height={1.5} color="#e6ffe9" intensity={45 * k} />
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------- Tropical coast */

function Palm({ position, lean, seed }: { position: [number, number, number]; lean: number; seed: number }) {
  const trunk = useDisposable(() => {
    const curve = new CatmullRomCurve3([
      new Vector3(0, 0, 0),
      new Vector3(lean * 0.3, 2, 0),
      new Vector3(lean * 0.9, 4, 0),
      new Vector3(lean * 1.8, 5.8, 0),
    ]);
    return new TubeGeometry(curve, 24, 0.14, 8, false);
  }, [lean]);
  const r = useMemo(() => rng(seed), [seed]);
  const fronds = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        yaw: (i / 9) * Math.PI * 2 + r() * 0.3,
        droop: 0.35 + r() * 0.35,
      })),
    [r],
  );
  return (
    <group position={position}>
      <mesh geometry={trunk} castShadow receiveShadow>
        <meshStandardMaterial color="#7a6248" roughness={0.95} />
      </mesh>
      <group position={[lean * 1.8, 5.8, 0]}>
        {fronds.map((f, i) => (
          <group key={i} rotation-y={f.yaw}>
            <mesh position={[1.2, -0.35, 0]} rotation-z={-f.droop} castShadow>
              <boxGeometry args={[2.6, 0.02, 0.5]} />
              <meshStandardMaterial color="#3f7a2e" roughness={0.7} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

export function CoastSet({ env }: SetProps) {
  const sand = useDisposable(() => {
    const t = noiseTexture(17, 200, 30);
    t.repeat.set(30, 30);
    return t;
  }, []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[200, 60]} />
        <meshStandardMaterial map={sand} color={env.backdropColor} roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.05, -130]} receiveShadow>
        <planeGeometry args={[600, 200]} />
        <meshPhysicalMaterial color="#1b5c78" roughness={0.08} metalness={0} clearcoat={1} clearcoatRoughness={0.15} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, -29]}>
        <planeGeometry args={[200, 2]} />
        <meshStandardMaterial color="#efe9dc" roughness={0.6} transparent opacity={0.7} />
      </mesh>
      <mesh position={[-70, -18, -190]} scale={[60, 30, 20]}>
        <sphereGeometry args={[1, 32, 16]} />
        <meshStandardMaterial color="#3c5e45" roughness={1} />
      </mesh>
      <Palm position={[-5, 0, -6]} lean={0.8} seed={1} />
      <Palm position={[6, 0, -10]} lean={-1.1} seed={2} />
      <Palm position={[-12, 0, -16]} lean={0.5} seed={3} />
      <Palm position={[14, 0, -4]} lean={-0.6} seed={4} />
      <Palm position={[3, 0, -22]} lean={0.9} seed={5} />
    </group>
  );
}
