import type { CameraConfig, EnvironmentConfig, EnvironmentId, SubjectConfig, SubjectId } from './types';
import type { Vec3 } from './optics';

export interface SubjectMeta {
  id: SubjectId;
  label: string;
  description: string;
  /** Where autofocus locks (eyes, badge, label...). Before turntable rotation. */
  focusPoint: Vec3;
  /** Lights orbit around this point. */
  lightCenter: Vec3;
  framing: Partial<CameraConfig>;
  material: Pick<SubjectConfig, 'color' | 'roughness' | 'metalness'>;
  materialNote: string;
}

export const SUBJECTS: SubjectMeta[] = [
  {
    id: 'bust',
    label: 'Portrait bust',
    description: 'Sculpted head with nose, brow and eyes so classic portrait patterns (Rembrandt, split, loop) and catchlights read clearly.',
    focusPoint: [0, 1.612, 0.088],
    lightCenter: [0, 1.6, 0],
    framing: { targetX: 0, targetY: 1.5, targetZ: 0, distance: 2.2, focalLength: 85, elevation: 2, azimuth: 0 },
    material: { color: '#c9a48a', roughness: 0.55, metalness: 0 },
    materialNote: 'Skin-like matte material; eyes are always glossy.',
  },
  {
    id: 'car',
    label: 'Sports coupe',
    description: 'Clear-coated car body for reflections, highlight lines and automotive lighting.',
    focusPoint: [2.27, 0.53, 0.62],
    lightCenter: [0, 0.8, 0],
    framing: { targetX: 0, targetY: 0.6, targetZ: 0, distance: 8, focalLength: 50, elevation: 6, azimuth: 40 },
    material: { color: '#8c1119', roughness: 0.25, metalness: 0.5 },
    materialNote: 'Car paint (clear-coat over the colour layer).',
  },
  {
    id: 'objects',
    label: 'Material study',
    description: 'Matte, glossy, metal and glass objects side by side: see how each material responds to the same light.',
    focusPoint: [0, 0.95, 0],
    lightCenter: [0, 0.9, 0],
    framing: { targetX: 0, targetY: 0.85, targetZ: 0, distance: 3.2, focalLength: 50, elevation: 12, azimuth: 0 },
    material: { color: '#2f6fd6', roughness: 0.2, metalness: 0 },
    materialNote: 'Applies to the hero sphere; the others are fixed references (matte clay, chrome, glass).',
  },
  {
    id: 'product',
    label: 'Perfume bottle',
    description: 'Glass bottle with liquid and a metal cap on an acrylic plinth, for product and tabletop lighting.',
    focusPoint: [0, 0.96, 0.058],
    lightCenter: [0, 1.0, 0],
    framing: { targetX: 0, targetY: 1.0, targetZ: 0, distance: 1.1, focalLength: 100, elevation: 4, azimuth: 0 },
    material: { color: '#e0a32e', roughness: 0.1, metalness: 0.9 },
    materialNote: 'Applies to the cap. The bottle is glass (transmission), the liquid is tinted.',
  },
  {
    id: 'imported',
    label: 'Imported model',
    description: 'Load your own GLTF/GLB model. It is scaled to fit and placed on the floor. Not saved in presets.',
    focusPoint: [0, 1, 0],
    lightCenter: [0, 1, 0],
    framing: { targetX: 0, targetY: 0.9, targetZ: 0, distance: 4, focalLength: 50, elevation: 8, azimuth: 0 },
    material: { color: '#cccccc', roughness: 0.5, metalness: 0 },
    materialNote: 'Imported models keep their own materials; these sliders do not apply.',
  },
];

export const SUBJECT_BY_ID = Object.fromEntries(SUBJECTS.map((s) => [s.id, s])) as Record<SubjectId, SubjectMeta>;

export interface EnvironmentMeta {
  id: EnvironmentId;
  label: string;
  description: string;
  defaults: Partial<EnvironmentConfig>;
  /** Which environment settings apply here (others are hidden). */
  fields: (keyof EnvironmentConfig)[];
}

export const ENVIRONMENTS: EnvironmentMeta[] = [
  {
    id: 'studio',
    label: 'Photo studio',
    description: 'Seamless cyclorama backdrop. Total control: nothing lights the subject except your lights and a little ambient bounce.',
    defaults: { ambient: 0.06, reflections: 0.08, haze: 0, sunEnabled: false, backdropColor: '#5d6066', wetFloor: false },
    fields: ['ambient', 'reflections', 'backdropColor', 'haze', 'wetFloor'],
  },
  {
    id: 'street',
    label: 'Urban street',
    description: 'Daylight city street receding into the distance. Strong perspective lines and a hard sun.',
    defaults: { ambient: 0.9, reflections: 0.6, haze: 0.012, sunEnabled: true, sunElevation: 38, sunAzimuth: -60, sunIntensity: 3.5, backdropColor: '#9a8f84', wetFloor: false },
    fields: ['ambient', 'reflections', 'haze', 'sunEnabled', 'sunElevation', 'sunAzimuth', 'sunIntensity', 'practicals', 'backdropColor', 'wetFloor'],
  },
  {
    id: 'alley',
    label: 'Neon alley',
    description: 'Narrow night alley lit by neon tubes. Coloured practicals, wet ground and haze.',
    defaults: { ambient: 0.05, reflections: 0.15, haze: 0.03, sunEnabled: false, practicals: 1, backdropColor: '#2a2b33', wetFloor: true },
    fields: ['ambient', 'reflections', 'haze', 'practicals', 'backdropColor', 'wetFloor'],
  },
  {
    id: 'garage',
    label: 'Parking garage',
    description: 'Low concrete ceiling with rows of fluorescent tubes. Overhead, slightly green industrial light.',
    defaults: { ambient: 0.1, reflections: 0.25, haze: 0.01, sunEnabled: false, practicals: 1, backdropColor: '#80807a', wetFloor: false },
    fields: ['ambient', 'reflections', 'haze', 'practicals', 'backdropColor', 'wetFloor'],
  },
  {
    id: 'coast',
    label: 'Tropical coast',
    description: 'Beach with palms, sea and an open sky. Move the sun from midday to golden hour.',
    defaults: { ambient: 1.0, reflections: 0.8, haze: 0.004, sunEnabled: true, sunElevation: 12, sunAzimuth: 120, sunIntensity: 3, backdropColor: '#d8c39a', wetFloor: false },
    fields: ['ambient', 'reflections', 'haze', 'sunEnabled', 'sunElevation', 'sunAzimuth', 'sunIntensity', 'backdropColor'],
  },
];

export const ENVIRONMENT_BY_ID = Object.fromEntries(ENVIRONMENTS.map((e) => [e.id, e])) as Record<EnvironmentId, EnvironmentMeta>;

/** Subject focus point after the turntable rotation is applied. */
export function subjectFocusPoint(subject: SubjectConfig): Vec3 {
  const [x, y, z] = SUBJECT_BY_ID[subject.id].focusPoint;
  const r = (subject.rotation * Math.PI) / 180;
  return [x * Math.cos(r) + z * Math.sin(r), y, -x * Math.sin(r) + z * Math.cos(r)];
}
