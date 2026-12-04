import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RectAreaLight,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  Vector3,
  type Light,
} from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { SUBJECT_BY_ID } from '../config/catalog';
import { hsvToRgb } from '../config/color';
import { lightPlacement } from '../config/lighting';
import { cameraPosition, type Vec3 } from '../config/optics';
import type { LightConfig, StudioConfig } from '../config/types';
import { engineState, HELPER_LAYER } from './engineState';
import type { FlareSource } from './postfx/pipeline';

RectAreaLightUniformsLib.init();

const D2R = Math.PI / 180;

export function setHelperLayer(obj: Object3D) {
  obj.traverse((o) => {
    o.layers.set(HELPER_LAYER);
    o.castShadow = false;
    o.receiveShadow = false;
  });
}

function createLight(type: LightConfig['type']): { light: Light; target: Object3D | null } {
  switch (type) {
    case 'spot': {
      const l = new SpotLight();
      l.decay = 2;
      const t = new Object3D();
      l.target = t;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.normalBias = 0.01;
      return { light: l, target: t };
    }
    case 'point': {
      const l = new PointLight();
      l.decay = 2;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.normalBias = 0.01;
      return { light: l, target: null };
    }
    case 'directional': {
      const l = new DirectionalLight();
      const t = new Object3D();
      l.target = t;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.normalBias = 0.01;
      const sc = l.shadow.camera;
      sc.left = -6;
      sc.right = 6;
      sc.top = 6;
      sc.bottom = -6;
      sc.near = 0.5;
      sc.far = 40;
      return { light: l, target: t };
    }
    default:
      return { light: new RectAreaLight(), target: null };
  }
}

function makeHelper(type: LightConfig['type']): { group: Group; body: Mesh; line: Line } {
  const group = new Group();
  let geo: BufferGeometry;
  if (type === 'spot') {
    geo = new ConeGeometry(0.09, 0.2, 20, 1, true);
    geo.rotateX(-Math.PI / 2); // apex at the lamp, opening towards +Z (the target)
    geo.translate(0, 0, 0.1);
  } else if (type === 'area') {
    geo = new PlaneGeometry(1, 1);
  } else if (type === 'directional') {
    geo = new ConeGeometry(0.12, 0.35, 4);
    geo.rotateX(Math.PI / 2);
  } else {
    geo = new SphereGeometry(0.06, 16, 12);
  }
  const body = new Mesh(geo, new MeshBasicMaterial({ color: '#ffffff', wireframe: type !== 'point', side: DoubleSide, toneMapped: false }));
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
  const line = new Line(lineGeo, new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, toneMapped: false }));
  group.add(body);
  group.add(line);
  setHelperLayer(group);
  return { group, body, line };
}

const tmpColor = new Color();
const v1 = new Vector3();

/**
 * three.js RectAreaLight cannot cast shadows. When an area light has shadows
 * enabled, a co-located soft spot light carries AREA_SHADOW_SHARE of its
 * light and casts a wide-filtered shadow (approximation of a large source).
 */
export const AREA_SHADOW_SHARE = 0.6;

function useAreaCompanion(enabled: boolean) {
  const companion = useMemo(() => {
    if (!enabled) return null;
    const l = new SpotLight();
    l.decay = 2;
    l.penumbra = 0.85;
    l.shadow.mapSize.set(1024, 1024);
    l.shadow.normalBias = 0.015;
    l.target = new Object3D();
    return l;
  }, [enabled]);
  useEffect(() => () => companion?.dispose(), [companion]);
  return companion;
}

function StudioLight({ light, center, selected }: { light: LightConfig; center: Vec3; selected: boolean }) {
  const { light: obj, target } = useMemo(() => createLight(light.type), [light.type]);
  const companion = useAreaCompanion(light.type === 'area');
  const helper = useMemo(() => makeHelper(light.type), [light.type]);

  useEffect(
    () => () => {
      obj.dispose();
      helper.body.geometry.dispose();
      (helper.body.material as MeshBasicMaterial).dispose();
      helper.line.geometry.dispose();
      (helper.line.material as LineBasicMaterial).dispose();
    },
    [obj, helper],
  );

  useLayoutEffect(() => {
    engineState.lightObjects.set(light.id, helper.group);
    return () => {
      if (engineState.lightObjects.get(light.id) === helper.group) engineState.lightObjects.delete(light.id);
    };
  }, [light.id, helper]);

  // Map config -> three.js every render (cheap, and only runs when config changes).
  const pl = lightPlacement(light, center);
  const [r, g, b] = hsvToRgb(light.hue, light.saturation);
  tmpColor.setRGB(r, g, b, SRGBColorSpace);
  obj.color.copy(tmpColor);
  obj.visible = light.enabled;
  obj.intensity = light.enabled ? light.intensity : 0;

  if (light.type === 'directional') {
    obj.position.set(center[0] - pl.direction[0] * 15, center[1] - pl.direction[1] * 15, center[2] - pl.direction[2] * 15);
  } else {
    obj.position.set(...pl.position);
  }
  if (target) {
    target.position.set(...pl.target);
    target.updateMatrixWorld();
  }
  if (obj instanceof SpotLight) {
    obj.angle = Math.min(Math.PI / 2, (light.outerAngle / 2) * D2R);
    obj.penumbra = Math.max(0, Math.min(1, 1 - light.innerAngle / Math.max(0.01, light.outerAngle)));
    obj.distance = light.range;
    obj.shadow.camera.near = 0.1;
    obj.shadow.camera.far = Math.max(10, light.distance * 4);
  }
  if (obj instanceof PointLight) {
    obj.distance = light.range;
    obj.shadow.camera.near = 0.05;
    obj.shadow.camera.far = Math.max(10, light.distance * 4);
  }
  if (obj instanceof RectAreaLight) {
    obj.width = light.width;
    obj.height = light.height;
    obj.lookAt(v1.set(...pl.target));
    const shadowed = light.castShadow && light.enabled;
    obj.intensity = light.enabled ? light.intensity * (shadowed ? 1 - AREA_SHADOW_SHARE : 1) : 0;
    if (companion) {
      const A = light.width * light.height;
      const d = light.distance;
      const E = (light.intensity * A) / (d * d + A / Math.PI);
      companion.visible = shadowed;
      companion.intensity = shadowed ? AREA_SHADOW_SHARE * E * d * d : 0;
      companion.color.copy(tmpColor);
      companion.position.set(...pl.position);
      companion.target.position.set(...pl.target);
      companion.target.updateMatrixWorld();
      companion.angle = Math.min(1.4, Math.atan((Math.max(light.width, light.height) / 2 + 0.8) / d) + 0.35);
      companion.castShadow = shadowed;
      companion.shadow.radius = light.shadowSoftness + (8 * Math.max(light.width, light.height)) / d;
      companion.shadow.bias = light.shadowBias;
      companion.shadow.blurSamples = 16;
      companion.shadow.camera.near = 0.1;
      companion.shadow.camera.far = Math.max(10, d * 4);
    }
  }
  if (obj instanceof SpotLight || obj instanceof PointLight || obj instanceof DirectionalLight) {
    obj.castShadow = light.castShadow && light.enabled;
    obj.shadow.radius = light.shadowSoftness;
    obj.shadow.bias = light.shadowBias;
    obj.shadow.blurSamples = 16;
  }

  // Helper visual
  helper.group.position.set(...pl.position);
  helper.group.lookAt(v1.set(...pl.target));
  if (light.type === 'area') helper.body.scale.set(light.width, light.height, 1);
  else helper.body.scale.set(1, 1, 1);
  (helper.body.material as MeshBasicMaterial).color.setRGB(r, g, b, SRGBColorSpace);
  (helper.body.material as MeshBasicMaterial).opacity = light.enabled ? 1 : 0.3;
  (helper.body.material as MeshBasicMaterial).transparent = !light.enabled;
  (helper.line.material as LineBasicMaterial).color.set(selected ? '#ffcc33' : '#ffffff');
  helper.line.scale.set(1, 1, light.distance);

  return (
    <>
      <primitive object={obj} />
      {target && <primitive object={target} />}
      {companion && <primitive object={companion} />}
      {companion && <primitive object={companion.target} />}
      <primitive object={helper.group} />
    </>
  );
}

function flareStrength(l: LightConfig, center: Vec3, cam: Vec3): FlareSource | null {
  if (!l.enabled || l.intensity <= 0 || l.type === 'directional') return null;
  const pl = lightPlacement(l, center);
  const toCam = [cam[0] - pl.position[0], cam[1] - pl.position[1], cam[2] - pl.position[2]];
  const d = Math.max(0.2, Math.hypot(toCam[0], toCam[1], toCam[2]));
  const n = toCam.map((x) => x / d);
  const facing = pl.direction[0] * n[0] + pl.direction[1] * n[1] + pl.direction[2] * n[2];
  let factor = 1;
  let emitted = l.intensity;
  if (l.type === 'spot') {
    const ci = Math.cos((l.innerAngle / 2) * D2R);
    const co = Math.cos((l.outerAngle / 2) * D2R);
    factor = Math.max(0, Math.min(1, (facing - co) / Math.max(0.001, ci - co)));
  } else if (l.type === 'area') {
    factor = Math.max(0, facing);
    emitted = l.intensity * l.width * l.height;
  }
  const strength = Math.min(1.5, Math.log2(1 + emitted / (d * d)) / 4) * factor;
  if (strength <= 0.001) return null;
  const [r, g, b] = hsvToRgb(l.hue, l.saturation);
  return { position: new Vector3(...pl.position), color: [r, g, b], strength };
}

export function StudioLights({ config, selectedLightId }: { config: StudioConfig; selectedLightId: string | null }) {
  const center = SUBJECT_BY_ID[config.subject.id].lightCenter;
  const cfg = useRef(config);
  cfg.current = config;

  useFrame(() => {
    const c = cfg.current;
    const cam = cameraPosition(c.camera);
    const sources: FlareSource[] = [];
    for (const l of c.lights) {
      const s = flareStrength(l, SUBJECT_BY_ID[c.subject.id].lightCenter, cam);
      if (s) sources.push(s);
    }
    engineState.flareSources = sources;
  }, -1);

  return (
    <>
      {config.lights.map((l) => (
        <StudioLight key={l.id} light={l} center={center} selected={l.id === selectedLightId} />
      ))}
    </>
  );
}
