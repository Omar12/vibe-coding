/**
 * Metadata for every adjustable setting. Drives the UI controls, numeric
 * validation/clamping on import, per-setting reset, contextual help lookup
 * and the automated render verification.
 */

export type Fidelity = 'physical' | 'approximation' | 'artistic' | 'aid';

export const FIDELITY_LABEL: Record<Fidelity, string> = {
  physical: 'Physically based',
  approximation: 'Approximation',
  artistic: 'Artistic effect',
  aid: 'Viewing aid (not in photo)',
};

interface BaseSetting {
  /** Path in StudioConfig ("camera.aperture") or per-light key ("light.intensity"). */
  key: string;
  label: string;
  fidelity: Fidelity;
}

export interface NumberSetting extends BaseSetting {
  kind: 'number';
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Display formatter. */
  format?: (v: number) => string;
}

export interface BoolSetting extends BaseSetting {
  kind: 'bool';
}

export interface EnumSetting extends BaseSetting {
  kind: 'enum';
  options: { value: string; label: string }[];
}

export interface ColorSetting extends BaseSetting {
  kind: 'color';
}

export type Setting = NumberSetting | BoolSetting | EnumSetting | ColorSetting;

const n = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  fidelity: Fidelity,
  unit?: string,
  format?: (v: number) => string,
): NumberSetting => ({ kind: 'number', key, label, min, max, step, fidelity, unit, format });
const b = (key: string, label: string, fidelity: Fidelity): BoolSetting => ({ kind: 'bool', key, label, fidelity });
const e = (
  key: string,
  label: string,
  fidelity: Fidelity,
  options: [string, string][],
): EnumSetting => ({ kind: 'enum', key, label, fidelity, options: options.map(([value, l]) => ({ value, label: l })) });
const c = (key: string, label: string, fidelity: Fidelity): ColorSetting => ({ kind: 'color', key, label, fidelity });

const signed = (v: number) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2));
const fstop = (v: number) => `f/${v < 10 ? v.toFixed(1) : v.toFixed(0)}`;

export const SETTINGS: Setting[] = [
  // ---- Camera
  n('camera.distance', 'Dolly (camera distance)', 0.4, 30, 0.01, 'physical', 'm'),
  n('camera.azimuth', 'Orbit angle', -180, 180, 1, 'physical', '°'),
  n('camera.elevation', 'Orbit height', -30, 85, 0.5, 'physical', '°'),
  n('camera.targetX', 'Pivot X', -10, 10, 0.01, 'physical', 'm'),
  n('camera.targetY', 'Pivot height', 0, 5, 0.01, 'physical', 'm'),
  n('camera.targetZ', 'Pivot Z', -10, 10, 0.01, 'physical', 'm'),
  n('camera.focalLength', 'Focal length (field of view)', 12, 400, 1, 'physical', 'mm'),
  n('camera.roll', 'Camera roll', -45, 45, 0.5, 'physical', '°'),
  n('camera.aperture', 'Aperture', 1.2, 22, 0.1, 'physical', '', fstop),
  n('camera.focusDistance', 'Focus distance', 0.3, 50, 0.01, 'physical', 'm'),
  b('camera.autoFocus', 'Autofocus on subject', 'physical'),
  b('camera.dofEnabled', 'Depth of field', 'approximation'),
  e('camera.dofQuality', 'Bokeh quality', 'approximation', [
    ['low', 'Low (fast)'],
    ['medium', 'Medium'],
    ['high', 'High'],
  ]),
  e('camera.aspect', 'Aspect ratio', 'physical', [
    ['3:2', '3:2 (35mm still)'],
    ['4:3', '4:3'],
    ['16:9', '16:9 (video)'],
    ['2.39:1', '2.39:1 (anamorphic cinema)'],
    ['4:5', '4:5 (portrait social)'],
    ['1:1', '1:1 (square)'],
    ['9:16', '9:16 (vertical video)'],
  ]),

  // ---- Lights (per light)
  b('light.enabled', 'Enabled', 'physical'),
  e('light.type', 'Light type', 'physical', [
    ['spot', 'Spot (cone)'],
    ['point', 'Point (bare bulb)'],
    ['area', 'Area (soft panel)'],
    ['directional', 'Directional (sun)'],
  ]),
  n('light.azimuth', 'Angle around subject', -180, 180, 1, 'physical', '°'),
  n('light.elevation', 'Height angle', -60, 89, 1, 'physical', '°'),
  n('light.distance', 'Distance from subject', 0.3, 15, 0.01, 'physical', 'm'),
  n('light.aimYaw', 'Feather (horizontal aim)', -60, 60, 1, 'physical', '°'),
  n('light.aimPitch', 'Feather (vertical aim)', -60, 60, 1, 'physical', '°'),
  n('light.intensity', 'Intensity', 0, 300, 0.1, 'physical'),
  n('light.hue', 'Hue', 0, 360, 1, 'physical', '°'),
  n('light.saturation', 'Saturation', 0, 1, 0.01, 'physical'),
  n('light.range', 'Range (cut-off)', 0, 30, 0.1, 'approximation', 'm', (v) => (v === 0 ? '∞' : `${v.toFixed(1)} m`)),
  n('light.innerAngle', 'Inner beam angle', 1, 160, 1, 'approximation', '°'),
  n('light.outerAngle', 'Outer beam angle', 2, 160, 1, 'physical', '°'),
  b('light.castShadow', 'Cast shadows', 'physical'),
  n('light.shadowSoftness', 'Shadow softness', 0, 20, 0.5, 'approximation'),
  n('light.shadowBias', 'Shadow bias', -0.005, 0.005, 0.0001, 'approximation'),
  n('light.width', 'Panel width', 0.1, 4, 0.05, 'physical', 'm'),
  n('light.height', 'Panel height', 0.1, 4, 0.05, 'physical', 'm'),

  // ---- Environment
  n('environment.ambient', 'Ambient fill', 0, 3, 0.01, 'approximation'),
  n('environment.reflections', 'Environment reflections', 0, 2, 0.01, 'approximation'),
  c('environment.backdropColor', 'Backdrop colour', 'physical'),
  n('environment.haze', 'Atmospheric haze', 0, 0.2, 0.001, 'approximation'),
  b('environment.sunEnabled', 'Sun', 'physical'),
  n('environment.sunElevation', 'Sun elevation', 1, 90, 0.5, 'physical', '°'),
  n('environment.sunAzimuth', 'Sun direction', -180, 180, 1, 'physical', '°'),
  n('environment.sunIntensity', 'Sun intensity', 0, 10, 0.05, 'physical', 'lux×'),
  n('environment.practicals', 'Practical lights', 0, 4, 0.01, 'physical', '×'),
  b('environment.wetFloor', 'Wet floor reflections', 'physical'),

  // ---- Subject
  c('subject.color', 'Primary colour', 'physical'),
  n('subject.roughness', 'Roughness', 0, 1, 0.01, 'physical'),
  n('subject.metalness', 'Metalness', 0, 1, 0.01, 'physical'),
  n('subject.rotation', 'Turntable rotation', -180, 180, 1, 'physical', '°'),

  // ---- Effects
  n('effects.exposure', 'Exposure', -4, 4, 0.05, 'physical', 'EV', signed),
  n('effects.contrast', 'Contrast', -1, 1, 0.01, 'artistic', '', signed),
  n('effects.highlights', 'Highlights', -1, 1, 0.01, 'artistic', '', signed),
  n('effects.shadows', 'Shadows', -1, 1, 0.01, 'artistic', '', signed),
  n('effects.saturation', 'Saturation', 0, 2, 0.01, 'artistic', '×'),
  n('effects.sharpness', 'Sharpness', -1, 2, 0.01, 'artistic', '', signed),
  n('effects.grain', 'Grain', 0, 1, 0.01, 'approximation'),
  n('effects.grainSize', 'Grain size', 0.5, 4, 0.05, 'approximation', 'px'),
  n('effects.temperature', 'Temperature', -1, 1, 0.01, 'approximation', '', signed),
  n('effects.tint', 'Tint', -1, 1, 0.01, 'approximation', '', signed),
  n('effects.gamma', 'Gamma', 0.4, 2.5, 0.01, 'artistic'),
  e('effects.toneMapping', 'Tone curve (film response)', 'approximation', [
    ['agx', 'AgX (filmic, gentle)'],
    ['aces', 'ACES (cinematic, punchy)'],
    ['neutral', 'Khronos Neutral'],
    ['linear', 'Linear (digital clip)'],
  ]),
  n('effects.bloomIntensity', 'Bloom', 0, 3, 0.01, 'approximation'),
  n('effects.bloomThreshold', 'Bloom threshold', 0, 2, 0.01, 'approximation'),
  n('effects.bloomRadius', 'Bloom radius', 0, 1, 0.01, 'approximation'),
  n('effects.lensFlare', 'Lens flare', 0, 2, 0.01, 'artistic'),
  n('effects.chromaticAberration', 'Chromatic aberration', 0, 1, 0.01, 'approximation'),
  n('effects.vignette', 'Vignette', 0, 1, 0.01, 'approximation'),
  n('effects.vignetteSoftness', 'Vignette softness', 0.05, 1, 0.01, 'approximation'),
  b('effects.colorIsolation', 'Colour isolation', 'artistic'),
  n('effects.isolationHue', 'Isolated hue', 0, 360, 1, 'artistic', '°'),
  n('effects.isolationRange', 'Hue range', 2, 90, 1, 'artistic', '°'),

  // ---- Overlays
  e('overlays.grid', 'Composition grid', 'aid', [
    ['none', 'None'],
    ['thirds', 'Rule of thirds'],
    ['golden', 'Golden ratio (phi grid)'],
    ['center', 'Centre cross'],
  ]),
  b('overlays.focusGuide', 'Focus guide (in-focus zone)', 'aid'),
  b('overlays.focusPoint', 'Focus point reticle', 'aid'),
  b('overlays.lightHelpers', 'Light helpers in camera view', 'aid'),
  b('overlays.overheadMap', 'Overhead lighting diagram', 'aid'),
  b('overlays.horizon', 'Horizon level', 'aid'),
];

export const SETTINGS_BY_KEY: Record<string, Setting> = Object.fromEntries(SETTINGS.map((s) => [s.key, s]));

export function getSetting(key: string): Setting {
  const s = SETTINGS_BY_KEY[key];
  if (!s) throw new Error(`Unknown setting ${key}`);
  return s;
}

export function lightIntensityUnit(type: string): string {
  switch (type) {
    case 'directional':
      return 'lux';
    case 'area':
      return 'nits';
    default:
      return 'cd';
  }
}

/** Which per-light settings apply to which light type. Inapplicable controls are hidden, not shown dead. */
export const LIGHT_FIELDS_BY_TYPE: Record<string, string[]> = {
  spot: ['range', 'innerAngle', 'outerAngle', 'castShadow', 'shadowSoftness', 'shadowBias'],
  point: ['range', 'castShadow', 'shadowSoftness', 'shadowBias'],
  directional: ['castShadow', 'shadowSoftness', 'shadowBias'],
  area: ['width', 'height', 'castShadow', 'shadowSoftness', 'shadowBias'],
};
