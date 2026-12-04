import { kelvinToHueSat } from '../config/color';
import type { CameraConfig, LightConfig, LightPresetId } from '../config/types';

export interface LightPresetMeta {
  id: Exclude<LightPresetId, 'custom'>;
  label: string;
  summary: string;
  /** How faithfully three.js reproduces this modifier. */
  fidelityNote: string;
}

export const LIGHT_PRESETS: LightPresetMeta[] = [
  {
    id: 'stage',
    label: 'Stage light',
    summary: 'Narrow hard-edged spot (fresnel/profile). Crisp shadows, defined pool of light.',
    fidelityNote: 'Spot cone and inverse-square falloff are physical. The shadow edge comes from a filtered shadow map, not from the real size of the lamp.',
  },
  {
    id: 'reflector',
    label: 'Reflector',
    summary: 'Large, dim, neutral bounce surface used as fill. Lifts shadows without adding new ones.',
    fidelityNote: 'Shown as an emitting area light. It does not bounce real light from your key (no global illumination), and area lights cast no shadows in three.js.',
  },
  {
    id: 'flash',
    label: 'Camera flash',
    summary: 'Small, bright, daylight-balanced source right on top of the lens. Flat, frontal light with a hard shadow behind the subject.',
    fidelityNote: 'Placed above the camera. Modelled as a continuous wide spot light: the light pattern is right, but there is no flash duration or sync.',
  },
  {
    id: 'ring',
    label: 'Ring light',
    summary: 'Circular source around the lens. Shadowless frontal light with a ring catchlight in the eyes.',
    fidelityNote: 'Approximation: one soft point light on the lens axis. Real ring lights wrap a little more and give ring-shaped catchlights.',
  },
  {
    id: 'softbox',
    label: 'Softbox',
    summary: 'Big diffused rectangular source. Soft shadows that wrap around the subject, flattering on skin.',
    fidelityNote: 'Physically based area-light shading (soft wrap, real rectangular highlights). three.js area lights cast no shadows, so shadows come from a hidden soft spot light at the same position that carries 60% of the light (approximation).',
  },
  {
    id: 'bulb',
    label: 'Bulb',
    summary: 'Bare tungsten bulb (2700 K). Warm light that radiates in every direction and falls off quickly.',
    fidelityNote: 'Point light with physical inverse-square falloff. The range cut-off fades it out smoothly before it reaches zero.',
  },
];

/** Returns a new light configured as the given modifier, keeping identity and placement where sensible. */
export function applyLightPreset(light: LightConfig, preset: LightPresetId, camera: CameraConfig): LightConfig {
  const base = { ...light, preset };
  const daylight = kelvinToHueSat(5600);
  const tungsten = kelvinToHueSat(2700);
  switch (preset) {
    case 'stage':
      return { ...base, type: 'spot', intensity: 60, innerAngle: 16, outerAngle: 24, castShadow: true, shadowSoftness: 1, range: 0, hue: 38, saturation: 0.12 };
    case 'reflector':
      return { ...base, type: 'area', intensity: 4, width: 1.1, height: 1.1, castShadow: false, hue: 0, saturation: 0, elevation: Math.min(base.elevation, 10) };
    case 'flash':
      return {
        ...base,
        type: 'spot',
        intensity: 45,
        innerAngle: 60,
        outerAngle: 85,
        castShadow: true,
        shadowSoftness: 1.5,
        range: 0,
        azimuth: camera.azimuth,
        elevation: camera.elevation + 6,
        distance: camera.distance,
        aimYaw: 0,
        aimPitch: 0,
        ...daylight,
      };
    case 'ring':
      return {
        ...base,
        type: 'point',
        intensity: 6,
        castShadow: true,
        shadowSoftness: 12,
        range: 0,
        azimuth: camera.azimuth,
        elevation: camera.elevation,
        distance: Math.max(0.6, camera.distance * 0.92),
        aimYaw: 0,
        aimPitch: 0,
        ...daylight,
      };
    case 'softbox':
      return { ...base, type: 'area', intensity: 22, width: 1, height: 1.4, castShadow: true, shadowSoftness: 8, hue: 30, saturation: 0.04 };
    case 'bulb':
      return { ...base, type: 'point', intensity: 8, range: 8, castShadow: true, shadowSoftness: 3, ...tungsten };
    default:
      return base;
  }
}
