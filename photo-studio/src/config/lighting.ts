import { sphericalOffset, toSpherical, type Vec3 } from './optics';
import type { LightConfig } from './types';

export interface LightPlacement {
  position: Vec3;
  /** Unit aim direction. */
  direction: Vec3;
  /** A point along the aim, at the subject's distance. */
  target: Vec3;
}

/**
 * Where a light sits and where it points. Lights orbit the subject's light
 * centre; with zero feathering they aim straight at it.
 */
export function lightPlacement(light: LightConfig, center: Vec3): LightPlacement {
  const off = sphericalOffset(light.azimuth, light.elevation, light.distance);
  const position: Vec3 = [center[0] + off[0], center[1] + off[1], center[2] + off[2]];
  const back = toSpherical(-off[0], -off[1], -off[2]);
  const direction = sphericalOffset(back.azimuth + light.aimYaw, Math.max(-89, Math.min(89, back.elevation + light.aimPitch)), 1);
  const target: Vec3 = [
    position[0] + direction[0] * light.distance,
    position[1] + direction[1] * light.distance,
    position[2] + direction[2] * light.distance,
  ];
  return { position, direction, target };
}

/** Approximate illuminance (lux-like) delivered at the subject centre, used for teaching readouts. */
export function illuminanceAtSubject(light: LightConfig): number {
  if (!light.enabled) return 0;
  const offAxis = Math.hypot(light.aimYaw, light.aimPitch);
  switch (light.type) {
    case 'directional':
      return light.intensity;
    case 'area': {
      // Lambertian rectangle seen face-on: E ≈ L * A / d² for small sources (approx).
      const A = light.width * light.height;
      return (light.intensity * A) / (light.distance * light.distance + A / Math.PI);
    }
    case 'spot': {
      const inner = light.innerAngle / 2;
      const outer = light.outerAngle / 2;
      const t = offAxis <= inner ? 1 : offAxis >= outer ? 0 : 1 - (offAxis - inner) / Math.max(0.001, outer - inner);
      return (light.intensity / (light.distance * light.distance)) * t * t;
    }
    default:
      return light.intensity / (light.distance * light.distance);
  }
}
