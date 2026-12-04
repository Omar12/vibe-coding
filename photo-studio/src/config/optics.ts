/**
 * Pure photographic math shared by the engine and the UI.
 * Sensor: full frame, 36 x 24 mm. The longer image side maps to 36 mm,
 * matching three.js PerspectiveCamera.filmGauge semantics.
 */
import type { AspectRatio, CameraConfig } from './types';

export const SENSOR_LONG_MM = 36;
/** Acceptable circle of confusion for full frame (d/1500 convention). */
export const COC_LIMIT_MM = 0.029;

export function aspectValue(a: AspectRatio): number {
  const [w, h] = a.split(':').map(Number);
  return w / h;
}

/** Sensor width/height in mm for an aspect ratio (long side = 36 mm). */
export function sensorSize(aspect: number): { w: number; h: number } {
  return aspect >= 1
    ? { w: SENSOR_LONG_MM, h: SENSOR_LONG_MM / aspect }
    : { w: SENSOR_LONG_MM * aspect, h: SENSOR_LONG_MM };
}

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

export function horizontalFov(focalMm: number, aspect: number): number {
  return deg(2 * Math.atan(sensorSize(aspect).w / (2 * focalMm)));
}
export function verticalFov(focalMm: number, aspect: number): number {
  return deg(2 * Math.atan(sensorSize(aspect).h / (2 * focalMm)));
}
export function diagonalFov(focalMm: number, aspect: number): number {
  const s = sensorSize(aspect);
  return deg(2 * Math.atan(Math.hypot(s.w, s.h) / (2 * focalMm)));
}

export type Vec3 = [number, number, number];

/** Spherical offset: azimuth 0 = +Z (front), positive towards +X; elevation positive = up. */
export function sphericalOffset(azimuthDeg: number, elevationDeg: number, dist: number): Vec3 {
  const az = rad(azimuthDeg);
  const el = rad(elevationDeg);
  return [Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist];
}

export function toSpherical(dx: number, dy: number, dz: number): { azimuth: number; elevation: number; distance: number } {
  const distance = Math.max(1e-6, Math.hypot(dx, dy, dz));
  return {
    azimuth: deg(Math.atan2(dx, dz)),
    elevation: deg(Math.asin(Math.max(-1, Math.min(1, dy / distance)))),
    distance,
  };
}

export function cameraPosition(c: CameraConfig): Vec3 {
  const o = sphericalOffset(c.azimuth, c.elevation, c.distance);
  return [c.targetX + o[0], c.targetY + o[1], c.targetZ + o[2]];
}

export function distance3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Focus distance actually used by the lens. */
export function effectiveFocusDistance(c: CameraConfig, subjectFocusPoint: Vec3): number {
  if (!c.autoFocus) return c.focusDistance;
  return Math.max(0.3, distance3(cameraPosition(c), subjectFocusPoint));
}

/** Hyperfocal distance in metres. */
export function hyperfocal(focalMm: number, n: number, cocMm = COC_LIMIT_MM): number {
  return (focalMm * focalMm) / (n * cocMm) / 1000 + focalMm / 1000;
}

/** Near/far limits of acceptable sharpness, metres (far may be Infinity). */
export function depthOfField(focalMm: number, n: number, focusM: number, cocMm = COC_LIMIT_MM) {
  const H = hyperfocal(focalMm, n, cocMm);
  const f = focalMm / 1000;
  const s = focusM;
  const near = (s * (H - f)) / (H + s - 2 * f);
  const far = s >= H ? Infinity : (s * (H - f)) / (H - s);
  return { near, far, total: far - near, hyperfocal: H };
}

/**
 * Thin-lens blur circle diameter on the sensor (mm) for an object at
 * distance d when focused at s:  c = f² |d - s| / (N d (s - f))
 */
export function circleOfConfusionMm(focalMm: number, n: number, focusM: number, objectM: number): number {
  const f = focalMm;
  const s = focusM * 1000;
  const d = objectM * 1000;
  if (s <= f) return Infinity;
  return (f * f * Math.abs(d - s)) / (n * d * (s - f));
}

/** Magnification of the subject plane (sensor size / subject size). */
export function magnification(focalMm: number, focusM: number): number {
  return focalMm / (focusM * 1000 - focalMm);
}

export function formatDistance(m: number): string {
  if (!Number.isFinite(m)) return '∞';
  if (m < 1) return `${(m * 100).toFixed(0)} cm`;
  return `${m.toFixed(m < 10 ? 2 : 1)} m`;
}

/** Standard full-stop aperture series, used for "stops" readouts. */
export function stopsBetween(n1: number, n2: number): number {
  return 2 * Math.log2(n2 / n1);
}
