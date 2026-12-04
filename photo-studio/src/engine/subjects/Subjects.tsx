import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import {
  Box3,
  BufferGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Mesh,
  Shape,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { SubjectConfig } from '../../config/types';
import { useDisposable } from '../environments/common';

type P = { subject: SubjectConfig };

/* ---------------------------------------------------------------- Bust */

function noseGeometry(): BufferGeometry {
  // Faceted wedge so it casts a clean nose shadow (the key to loop/Rembrandt patterns).
  const top: [number, number, number] = [0, 0.03, 0.082];
  const tip: [number, number, number] = [0, -0.014, 0.117];
  const l: [number, number, number] = [-0.019, -0.024, 0.088];
  const r: [number, number, number] = [0.019, -0.024, 0.088];
  const bot: [number, number, number] = [0, -0.028, 0.096];
  const tris = [top, l, tip, top, tip, r, l, bot, tip, tip, bot, r];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

function Bust({ subject }: P) {
  const head = useDisposable(() => {
    const pts = [
      [0, -0.122],
      [0.03, -0.12],
      [0.052, -0.105],
      [0.066, -0.08],
      [0.075, -0.045],
      [0.08, -0.005],
      [0.082, 0.035],
      [0.078, 0.07],
      [0.066, 0.1],
      [0.044, 0.122],
      [0.02, 0.131],
      [0, 0.133],
    ].map(([x, y]) => new Vector2(x, y));
    return new LatheGeometry(pts, 48);
  }, []);
  const torso = useDisposable(() => {
    const pts = [
      [0, -0.2],
      [0.16, -0.2],
      [0.2, -0.15],
      [0.215, -0.08],
      [0.2, -0.02],
      [0.14, 0.03],
      [0.06, 0.05],
      [0.045, 0.06],
      [0, 0.06],
    ].map(([x, y]) => new Vector2(x, y));
    return new LatheGeometry(pts, 48);
  }, []);
  const nose = useDisposable(noseGeometry, []);

  const skin = (
    <meshPhysicalMaterial color={subject.color} roughness={subject.roughness} metalness={subject.metalness} sheen={0.25} sheenRoughness={0.6} />
  );
  const eye = <meshPhysicalMaterial color="#21140d" roughness={0.05} clearcoat={1} clearcoatRoughness={0.02} />;
  const feature = (pos: [number, number, number], scale: [number, number, number]) => (
    <mesh position={pos} scale={scale} castShadow receiveShadow>
      <sphereGeometry args={[1, 24, 16]} />
      {skin}
    </mesh>
  );

  return (
    <group>
      {/* Pedestal */}
      <mesh position={[0, 0.575, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.12, 0.16, 1.15, 32]} />
        <meshStandardMaterial color="#d8d6d2" roughness={0.7} />
      </mesh>
      <group position={[0, 1.6, 0]}>
        <mesh geometry={head} scale={[0.95, 1, 1.15]} castShadow receiveShadow>
          {skin}
        </mesh>
        <mesh geometry={nose} castShadow receiveShadow>
          {skin}
        </mesh>
        {feature([0, 0.036, 0.066], [0.062, 0.012, 0.024])}
        {feature([0.042, -0.022, 0.056], [0.022, 0.016, 0.02])}
        {feature([-0.042, -0.022, 0.056], [0.022, 0.016, 0.02])}
        {feature([0, -0.058, 0.079], [0.022, 0.007, 0.011])}
        {feature([0, -0.098, 0.056], [0.026, 0.02, 0.024])}
        {feature([0.08, 0.0, -0.005], [0.012, 0.03, 0.02])}
        {feature([-0.08, 0.0, -0.005], [0.012, 0.03, 0.02])}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.032, 0.012, 0.077]} castShadow>
            <sphereGeometry args={[0.0125, 24, 16]} />
            {eye}
          </mesh>
        ))}
        {/* Neck and shoulders */}
        <mesh position={[0, -0.15, -0.012]} castShadow receiveShadow>
          <cylinderGeometry args={[0.052, 0.062, 0.13, 32]} />
          {skin}
        </mesh>
        <mesh geometry={torso} position={[0, -0.25, -0.012]} scale={[1, 1, 0.55]} castShadow receiveShadow>
          {skin}
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------------------------------------- Car */

function carBodyShape(): Shape {
  const s = new Shape();
  s.moveTo(2.15, 0.26);
  s.lineTo(2.26, 0.42);
  s.quadraticCurveTo(2.28, 0.6, 2.05, 0.66);
  s.lineTo(0.85, 0.84);
  s.lineTo(-1.85, 0.92);
  s.quadraticCurveTo(-2.22, 0.9, -2.25, 0.7);
  s.lineTo(-2.2, 0.32);
  s.lineTo(-2.0, 0.26);
  s.lineTo(-1.82, 0.26);
  s.absarc(-1.38, 0.3, 0.42, Math.PI - 0.1, 0.1, true);
  s.lineTo(0.96, 0.26);
  s.absarc(1.4, 0.3, 0.42, Math.PI - 0.1, 0.1, true);
  s.lineTo(2.15, 0.26);
  return s;
}

function cabinShape(): Shape {
  const s = new Shape();
  s.moveTo(0.9, 0.82);
  s.quadraticCurveTo(0.35, 1.12, 0.05, 1.2);
  s.lineTo(-0.85, 1.21);
  s.quadraticCurveTo(-1.45, 1.1, -1.85, 0.9);
  s.lineTo(0.9, 0.82);
  return s;
}

function Wheel({ position }: { position: [number, number, number] }) {
  const side = position[2] > 0 ? 1 : -1;
  return (
    <group position={position}>
      <mesh rotation-x={Math.PI / 2} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.27, 40]} />
        <meshStandardMaterial color="#111214" roughness={0.85} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, 0, side * 0.14]}>
        <cylinderGeometry args={[0.25, 0.25, 0.02, 40]} />
        <meshStandardMaterial color="#c9ccd1" roughness={0.18} metalness={1} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} rotation-z={(i / 5) * Math.PI * 2} position={[0, 0, side * 0.152]}>
          <boxGeometry args={[0.05, 0.44, 0.02]} />
          <meshStandardMaterial color="#e6e8eb" roughness={0.12} metalness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Car({ subject }: P) {
  const body = useDisposable(() => {
    const g = new ExtrudeGeometry(carBodyShape(), { depth: 1.62, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 6, curveSegments: 24 });
    g.translate(0, 0, -0.81);
    return g;
  }, []);
  const cabin = useDisposable(() => {
    const g = new ExtrudeGeometry(cabinShape(), { depth: 1.3, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 4, curveSegments: 16 });
    g.translate(0, 0, -0.65);
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={body} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={subject.color}
          roughness={subject.roughness}
          metalness={subject.metalness}
          clearcoat={1}
          clearcoatRoughness={0.03}
        />
      </mesh>
      <mesh geometry={cabin} castShadow receiveShadow>
        <meshPhysicalMaterial color="#0b0f14" roughness={0.04} metalness={0.1} clearcoat={1} clearcoatRoughness={0.01} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[2.27, 0.53, s * 0.62]}>
            <boxGeometry args={[0.06, 0.08, 0.38]} />
            <meshStandardMaterial color="#fff" emissive="#eef4ff" emissiveIntensity={6} />
          </mesh>
          <mesh position={[-2.33, 0.68, s * 0.6]}>
            <boxGeometry args={[0.04, 0.06, 0.42]} />
            <meshStandardMaterial color="#300" emissive="#ff1a1a" emissiveIntensity={4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.18, 0]}>
        <boxGeometry args={[4.2, 0.14, 1.6]} />
        <meshStandardMaterial color="#0a0a0a" roughness={0.9} />
      </mesh>
      <Wheel position={[1.4, 0.36, 0.82]} />
      <Wheel position={[1.4, 0.36, -0.82]} />
      <Wheel position={[-1.38, 0.36, 0.82]} />
      <Wheel position={[-1.38, 0.36, -0.82]} />
    </group>
  );
}

/* ---------------------------------------------------------------- Material study */

function MaterialStudy({ subject }: P) {
  const top = 0.8;
  return (
    <group>
      <mesh position={[0, top / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.6, top, 0.9]} />
        <meshStandardMaterial color="#e9e7e2" roughness={0.85} />
      </mesh>
      {/* Matte clay cube */}
      <mesh position={[-0.93, top + 0.16, 0.05]} rotation-y={0.5} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.32, 0.32]} />
        <meshStandardMaterial color="#c7b8a3" roughness={1} />
      </mesh>
      {/* Hero sphere: user-controlled material */}
      <mesh position={[-0.32, top + 0.2, 0.05]} castShadow receiveShadow>
        <sphereGeometry args={[0.2, 64, 32]} />
        <meshPhysicalMaterial color={subject.color} roughness={subject.roughness} metalness={subject.metalness} />
      </mesh>
      {/* Chrome torus knot */}
      <mesh position={[0.32, top + 0.21, 0.05]} castShadow receiveShadow>
        <torusKnotGeometry args={[0.12, 0.04, 160, 24]} />
        <meshStandardMaterial color="#e8e8e8" roughness={0.08} metalness={1} />
      </mesh>
      {/* Glass sphere */}
      <mesh position={[0.93, top + 0.18, 0.05]} castShadow receiveShadow>
        <sphereGeometry args={[0.18, 64, 32]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.02} transmission={1} thickness={0.3} ior={1.5} />
      </mesh>
    </group>
  );
}

/* ---------------------------------------------------------------- Product */

function Product({ subject }: P) {
  const top = 0.9;
  const bottle = useDisposable(() => {
    const pts = [
      [0, 0],
      [0.05, 0],
      [0.056, 0.006],
      [0.058, 0.02],
      [0.058, 0.1],
      [0.054, 0.112],
      [0.03, 0.122],
      [0.014, 0.126],
      [0.014, 0.142],
      [0, 0.142],
    ].map(([x, y]) => new Vector2(x, y));
    return new LatheGeometry(pts, 64);
  }, []);
  const liquid = useDisposable(() => {
    const pts = [
      [0, 0.008],
      [0.05, 0.008],
      [0.052, 0.02],
      [0.052, 0.085],
      [0, 0.085],
    ].map(([x, y]) => new Vector2(x, y));
    return new LatheGeometry(pts, 64);
  }, []);
  return (
    <group>
      <mesh position={[0, top / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, top, 0.5]} />
        <meshPhysicalMaterial color="#0d0d0f" roughness={0.06} clearcoat={1} clearcoatRoughness={0.02} />
      </mesh>
      <group position={[0, top, 0]}>
        <mesh geometry={bottle} castShadow receiveShadow>
          <meshPhysicalMaterial color="#ffffff" roughness={0.02} transmission={1} thickness={0.02} ior={1.5} />
        </mesh>
        <mesh geometry={liquid}>
          <meshPhysicalMaterial color="#ffb347" roughness={0.05} transmission={0.9} thickness={0.1} ior={1.34} attenuationColor="#e07a10" attenuationDistance={0.08} />
        </mesh>
        <mesh position={[0, 0.162, 0]} castShadow>
          <cylinderGeometry args={[0.024, 0.024, 0.042, 48]} />
          <meshPhysicalMaterial color={subject.color} roughness={subject.roughness} metalness={subject.metalness} clearcoat={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------------------------------------- Imported GLTF/GLB */

function Imported({ url }: { url: string }) {
  const gltf = useGLTF(url);
  const { object, scale, offset } = useMemo(() => {
    const object = gltf.scene.clone(true);
    object.traverse((o) => {
      if ((o as Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const box = new Box3().setFromObject(object);
    const size = box.getSize(new Vector3());
    const scale = 1.8 / Math.max(size.x, size.y, size.z, 1e-3);
    const center = box.getCenter(new Vector3());
    return { object, scale, offset: new Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale) };
  }, [gltf]);
  useEffect(
    () => () => {
      disposeObject(gltf.scene);
      useGLTF.clear(url);
    },
    [gltf, url],
  );
  return <primitive object={object} scale={scale} position={offset} />;
}

function disposeObject(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as Material[];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v && typeof v === 'object' && 'isTexture' in v) (v as { dispose: () => void }).dispose();
      mat.dispose();
    }
  });
}

export function SubjectRoot({ subject, importedUrl }: { subject: SubjectConfig; importedUrl: string | null }) {
  return (
    <group rotation-y={(subject.rotation * Math.PI) / 180}>
      {subject.id === 'bust' && <Bust subject={subject} />}
      {subject.id === 'car' && <Car subject={subject} />}
      {subject.id === 'objects' && <MaterialStudy subject={subject} />}
      {subject.id === 'product' && <Product subject={subject} />}
      {subject.id === 'imported' && importedUrl && <Imported url={importedUrl} />}
    </group>
  );
}
