import { Sky } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Color, DirectionalLight, FogExp2, Object3D, PMREMGenerator, SRGBColorSpace, Vector3 } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ENVIRONMENT_BY_ID } from '../../config/catalog';
import { hsvToRgb, kelvinToHueSat } from '../../config/color';
import { sphericalOffset } from '../../config/optics';
import type { EnvironmentConfig, EnvironmentId } from '../../config/types';
import { engineState } from '../engineState';
import { AlleySet, CoastSet, GarageSet, StreetSet, StudioSet } from './Sets';

const LOOK: Record<EnvironmentId, { sky: string; ground: string; background: string; fog: string }> = {
  studio: { sky: '#ffffff', ground: '#8a8a8a', background: '#16171a', fog: '#2a2b2e' },
  street: { sky: '#bcd4f0', ground: '#7d7364', background: '#a9c3df', fog: '#c3d0dc' },
  alley: { sky: '#3a4a8a', ground: '#201a24', background: '#07080d', fog: '#141826' },
  garage: { sky: '#d9e8d8', ground: '#5d5d58', background: '#0c0c0c', fog: '#30322f' },
  coast: { sky: '#9cc9f5', ground: '#d8c39a', background: '#8cc0ea', fog: '#cfe2f0' },
};

/** Sun colour from elevation: warm near the horizon, neutral high up (approximation of atmospheric scattering). */
export function sunColor(elevation: number): [number, number, number] {
  const k = 2200 + Math.min(1, Math.max(0, elevation / 50)) * 3600;
  const { hue, saturation } = kelvinToHueSat(k);
  return hsvToRgb(hue, saturation);
}

function Sun({ env }: { env: EnvironmentConfig }) {
  const light = useMemo(() => {
    const l = new DirectionalLight();
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    const c = l.shadow.camera;
    c.left = -14;
    c.right = 14;
    c.top = 14;
    c.bottom = -14;
    c.near = 1;
    c.far = 140;
    l.target = new Object3D();
    return l;
  }, []);
  useEffect(() => () => light.dispose(), [light]);
  const dir = sphericalOffset(env.sunAzimuth, env.sunElevation, 1);
  light.position.set(dir[0] * 60, dir[1] * 60, dir[2] * 60);
  light.target.position.set(0, 0, 0);
  light.target.updateMatrixWorld();
  const [r, g, b] = sunColor(env.sunElevation);
  light.color.setRGB(r, g, b, SRGBColorSpace);
  // Less light reaches the ground through more atmosphere at low sun angles.
  light.intensity = env.sunIntensity * Math.min(1, 0.25 + Math.sin((env.sunElevation * Math.PI) / 180) * 1.1);
  const cfg = useRef(env);
  cfg.current = env;
  useFrame(() => {
    const e = cfg.current;
    const d = sphericalOffset(e.sunAzimuth, e.sunElevation, 150);
    const [sr, sg, sb] = sunColor(e.sunElevation);
    engineState.envFlareSources = [{ position: new Vector3(d[0], d[1], d[2]), color: [sr, sg, sb], strength: Math.min(1.5, 0.4 * e.sunIntensity) }];
  }, -1);
  useEffect(
    () => () => {
      engineState.envFlareSources = [];
    },
    [],
  );
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  );
}

export function EnvironmentRoot({ env }: { env: EnvironmentConfig }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const look = LOOK[env.id];
  const meta = ENVIRONMENT_BY_ID[env.id];
  const sunAllowed = meta.fields.includes('sunEnabled');
  const outdoor = env.id === 'street' || env.id === 'coast';

  // Image-based reflections from a procedural room, generated once on the GPU.
  const envMap = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return rt;
  }, [gl]);
  useEffect(() => () => envMap.dispose(), [envMap]);

  useLayoutEffect(() => {
    scene.environment = envMap.texture;
    return () => {
      scene.environment = null;
    };
  }, [scene, envMap]);

  scene.environmentIntensity = env.reflections;
  if (!outdoor) scene.background = new Color(env.id === 'studio' ? new Color(env.backdropColor).multiplyScalar(0.25) : look.background);
  else scene.background = null;

  useLayoutEffect(() => {
    scene.fog = new FogExp2(look.fog, 0);
    return () => {
      scene.fog = null;
    };
  }, [scene, look.fog]);
  if (scene.fog instanceof FogExp2) {
    scene.fog.density = env.haze;
    // Haze picks up the sky colour, darker at night.
    if (env.id === 'studio') scene.fog.color.set(env.backdropColor).multiplyScalar(0.6);
  }

  const sunDir = sphericalOffset(env.sunAzimuth, env.sunElevation, 1);
  return (
    <>
      <hemisphereLight args={[look.sky, look.ground, env.ambient]} />
      {sunAllowed && env.sunEnabled && <Sun env={env} />}
      {outdoor && (
        <Sky
          distance={300}
          sunPosition={[sunDir[0], sunDir[1], sunDir[2]]}
          turbidity={env.id === 'street' ? 6 : 3}
          rayleigh={env.sunElevation < 15 ? 2.5 : 1}
          mieCoefficient={0.005}
          mieDirectionalG={0.85}
        />
      )}
      {env.id === 'studio' && <StudioSet env={env} />}
      {env.id === 'street' && <StreetSet env={env} />}
      {env.id === 'alley' && <AlleySet env={env} />}
      {env.id === 'garage' && <GarageSet env={env} />}
      {env.id === 'coast' && <CoastSet env={env} />}
    </>
  );
}
