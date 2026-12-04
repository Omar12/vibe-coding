import { MeshReflectorMaterial } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';

/**
 * Seamless cyclorama: a floor that curves up into a back wall, extruded along X.
 */
export function cycloramaGeometry(width: number, floorDepth: number, radius: number, height: number, seg = 24): BufferGeometry {
  // Profile in (z, y) from the front of the floor to the top of the wall.
  const profile: [number, number][] = [];
  const zCurve = -floorDepth / 2;
  profile.push([floorDepth / 2, 0]);
  profile.push([zCurve + 0.001, 0]);
  for (let i = 1; i <= seg; i++) {
    const a = (i / seg) * (Math.PI / 2);
    profile.push([zCurve - Math.sin(a) * radius, radius - Math.cos(a) * radius]);
  }
  profile.push([zCurve - radius, height]);
  const xs = 2;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let len = 0;
  const lens = profile.map((p, i) => {
    if (i > 0) len += Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]);
    return len;
  });
  for (let i = 0; i < profile.length; i++) {
    for (let j = 0; j < xs; j++) {
      const x = (j / (xs - 1) - 0.5) * width;
      pos.push(x, profile[i][1], profile[i][0]);
      uv.push(j, lens[i] / len);
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * xs;
    const b = (i + 1) * xs;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Geometry created in useMemo and disposed when it changes or unmounts. */
export function useDisposable<T extends { dispose: () => void }>(factory: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const obj = useMemo(factory, deps);
  useEffect(() => () => obj.dispose(), [obj]);
  return obj;
}

/**
 * Real planar reflection (scene is rendered a second time from a mirrored
 * camera), blurred and mixed by roughness to read as a wet surface.
 */
export function WetFloor({ size, color, y = 0.002 }: { size: [number, number]; color: string; y?: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, 0]} receiveShadow>
      <planeGeometry args={size} />
      <MeshReflectorMaterial
        color={color}
        resolution={1024}
        blur={[300, 80]}
        mixBlur={0.8}
        mixStrength={2.5}
        mirror={0.75}
        roughness={0.35}
        metalness={0.2}
        depthScale={0.6}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.2}
      />
    </mesh>
  );
}
