/**
 * The typed, serializable configuration model. Everything that affects the
 * rendered photograph lives here, and this object is the single source of
 * truth: the UI only writes it, the engine only reads it.
 *
 * Units: distances in metres, angles in degrees, focal length in millimetres
 * (full-frame 36 x 24 mm sensor), colours as #rrggbb strings.
 */

export const CONFIG_VERSION = 1;

export type EnvironmentId = 'studio' | 'street' | 'alley' | 'garage' | 'coast';
export type SubjectId = 'bust' | 'car' | 'objects' | 'product' | 'imported';
export type AspectRatio = '3:2' | '16:9' | '4:5' | '1:1' | '2.39:1' | '9:16' | '4:3';
export type DofQuality = 'low' | 'medium' | 'high';
export type LightType = 'spot' | 'point' | 'directional' | 'area';
export type LightPresetId =
  | 'custom'
  | 'stage'
  | 'reflector'
  | 'flash'
  | 'ring'
  | 'softbox'
  | 'bulb';
export type ToneMapping = 'agx' | 'aces' | 'neutral' | 'linear';
export type GridType = 'none' | 'thirds' | 'golden' | 'center';

export interface EnvironmentConfig {
  id: EnvironmentId;
  /** Sky/ground hemisphere fill, in lux-like units. */
  ambient: number;
  /** Strength of the image-based reflections (scene.environmentIntensity). */
  reflections: number;
  /** Seamless backdrop colour (studio) or wall tint. */
  backdropColor: string;
  /** Exponential fog density per metre (atmospheric haze). */
  haze: number;
  sunEnabled: boolean;
  sunElevation: number;
  sunAzimuth: number;
  sunIntensity: number;
  /** Multiplier for practical lights that belong to the set (lamps, neon, tubes). */
  practicals: number;
  /** Real planar reflections on the floor (rendered twice). */
  wetFloor: boolean;
}

export interface SubjectConfig {
  id: SubjectId;
  color: string;
  roughness: number;
  metalness: number;
  /** Subject turntable rotation around Y, degrees. */
  rotation: number;
}

export interface CameraConfig {
  /** Look-at point (the orbit pivot). */
  targetX: number;
  targetY: number;
  targetZ: number;
  /** Orbit angle around the pivot. 0 = in front of the subject (+Z), positive = to camera-right. */
  azimuth: number;
  /** Orbit height angle. Positive = looking down on the subject. */
  elevation: number;
  /** Dolly: distance from the pivot in metres. Moves the camera. */
  distance: number;
  /** Zoom: focal length in mm on a 36 mm-wide sensor. Changes field of view, does not move the camera. */
  focalLength: number;
  roll: number;
  /** f-number (N). */
  aperture: number;
  /** Manual focus distance in metres (ignored when autoFocus is on). */
  focusDistance: number;
  /** Keep focus locked on the subject's focus point (eyes, headlight...). */
  autoFocus: boolean;
  dofEnabled: boolean;
  dofQuality: DofQuality;
  aspect: AspectRatio;
}

export interface LightConfig {
  id: string;
  name: string;
  enabled: boolean;
  type: LightType;
  /** Which modifier preset the light was last set from (informational). */
  preset: LightPresetId;
  /** Spherical placement around the subject's focus point. */
  azimuth: number;
  elevation: number;
  distance: number;
  /** Feathering: aim offset from pointing straight at the subject. */
  aimYaw: number;
  aimPitch: number;
  /** cd for spot/point, lux for directional, nits for area. */
  intensity: number;
  hue: number;
  saturation: number;
  /** Cut-off range in metres, 0 = unlimited (inverse-square only). */
  range: number;
  /** Full beam angles in degrees (spot only). */
  innerAngle: number;
  outerAngle: number;
  castShadow: boolean;
  /** PCF filter radius. */
  shadowSoftness: number;
  shadowBias: number;
  /** Area light panel size in metres. */
  width: number;
  height: number;
}

export interface EffectsConfig {
  /** Exposure compensation in stops (EV). */
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  saturation: number;
  sharpness: number;
  grain: number;
  grainSize: number;
  /** White balance shift, -1 (cool) .. +1 (warm). */
  temperature: number;
  /** -1 (green) .. +1 (magenta). */
  tint: number;
  gamma: number;
  toneMapping: ToneMapping;
  bloomIntensity: number;
  bloomThreshold: number;
  bloomRadius: number;
  lensFlare: number;
  chromaticAberration: number;
  vignette: number;
  vignetteSoftness: number;
  colorIsolation: boolean;
  isolationHue: number;
  isolationRange: number;
}

export interface OverlaysConfig {
  grid: GridType;
  /** Tints the in-focus zone (within acceptable circle of confusion) green. */
  focusGuide: boolean;
  /** Shows the focus point reticle. */
  focusPoint: boolean;
  /** Show light helpers in the camera view (never in captures). */
  lightHelpers: boolean;
  /** Overhead lighting diagram picture-in-picture. */
  overheadMap: boolean;
  /** Horizon level indicator for camera roll. */
  horizon: boolean;
}

export interface StudioConfig {
  version: number;
  environment: EnvironmentConfig;
  subject: SubjectConfig;
  camera: CameraConfig;
  lights: LightConfig[];
  effects: EffectsConfig;
  overlays: OverlaysConfig;
}

export const MAX_LIGHTS = 5;

/** A recursive partial used for recipe/exercise patches. Arrays replace wholesale. */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U> ? U[] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};
