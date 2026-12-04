/**
 * Guided exercises. Each step can apply a config patch and/or take the
 * "before" snapshot, so the learner compares results from the same camera.
 */
import { makeLight } from '../config/defaults';
import type { DeepPartial, StudioConfig } from '../config/types';

export interface ExerciseStep {
  text: string;
  patch?: DeepPartial<StudioConfig>;
  /** Take a "before" snapshot after applying this step's patch. */
  snapshot?: boolean;
  /** Turn on comparison after this step. */
  compare?: boolean;
}

export interface Exercise {
  id: string;
  title: string;
  goal: string;
  concept: string;
  steps: ExerciseStep[];
  observe: string[];
}

const studio = { id: 'studio' as const, ambient: 0.04, reflections: 0.06, haze: 0, backdropColor: '#5d6066', wetFloor: false };
const bust = { id: 'bust' as const, color: '#c9a48a', roughness: 0.55, metalness: 0, rotation: 0 };
const neutral = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, saturation: 1, sharpness: 0, grain: 0, temperature: 0, tint: 0, gamma: 1,
  toneMapping: 'agx' as const, bloomIntensity: 0, lensFlare: 0, chromaticAberration: 0, vignette: 0, colorIsolation: false,
};
const portraitCam = { targetX: 0, targetY: 1.55, targetZ: 0, azimuth: 0, elevation: 2, distance: 2.1, focalLength: 85, roll: 0, aperture: 4, autoFocus: true, dofEnabled: true, aspect: '4:5' as const };
const hardKey = (azimuth: number, elevation: number, extra = {}) =>
  makeLight({ id: 'key', name: 'Key', type: 'spot', preset: 'stage', azimuth, elevation, distance: 2, intensity: 40, innerAngle: 30, outerAngle: 50, castShadow: true, shadowSoftness: 1.5, hue: 35, saturation: 0.05, ...extra });

export const EXERCISES: Exercise[] = [
  {
    id: 'perspective',
    title: 'Perspective distortion',
    goal: 'Prove that distance, not focal length, changes perspective.',
    concept: 'Facial proportions depend only on where the camera is. A wide lens up close enlarges the nose and shrinks the ears; a telephoto from further away flattens and flatters. Zooming without moving only crops.',
    steps: [
      { text: 'Set up a 24 mm lens 0.6 m from the face (close and wide). Snapshot it as "before".', patch: { environment: studio, subject: bust, camera: { ...portraitCam, focalLength: 24, distance: 0.6, aperture: 8 }, lights: [hardKey(-35, 25, { castShadow: false, type: 'area', width: 1.2, height: 1.2, intensity: 20 })], effects: neutral }, snapshot: true },
      { text: 'Now 85 mm from 2.1 m. The head is about the same size in the frame. Compare the nose, ears and background.', patch: { camera: { focalLength: 85, distance: 2.1 } }, compare: true },
      { text: 'Bonus: go back to 0.6 m but keep 85 mm. Same perspective as 24 mm, just cropped tighter. Then try 200 mm at 5 m.', patch: { camera: { focalLength: 200, distance: 5 } } },
    ],
    observe: ['At 24 mm the nose looks bigger and the ears are barely visible', 'At 85 mm the face is flatter and the ears come back', 'The background looks larger behind the subject at long focal lengths (compression)'],
  },
  {
    id: 'separation',
    title: 'Background separation',
    goal: 'Make a subject stand out from the background using light, tone and distance.',
    concept: 'Separation comes from contrast between subject and background: in brightness (rim or background light), in colour, or in sharpness. Moving the background further away helps every one of these.',
    steps: [
      { text: 'Flat front light, with the subject the same tone as the backdrop. Snapshot.', patch: { environment: { ...studio, backdropColor: '#b39a85' }, subject: bust, camera: { ...portraitCam, aperture: 11 }, lights: [makeLight({ id: 'key', name: 'Key', type: 'area', azimuth: 0, elevation: 15, distance: 2, intensity: 20, castShadow: false })], effects: neutral }, snapshot: true },
      { text: 'Add a rim light behind the subject. Watch the edge of the head.', patch: { lights: [makeLight({ id: 'key', name: 'Key', type: 'area', azimuth: -30, elevation: 20, distance: 2, intensity: 20, castShadow: false }), makeLight({ id: 'rim', name: 'Rim', type: 'spot', azimuth: 160, elevation: 35, distance: 2, intensity: 60, innerAngle: 20, outerAngle: 35, castShadow: false, hue: 210, saturation: 0.2 })] }, compare: true },
      { text: 'Darken the backdrop and open the aperture to f/2: tone and focus separation added.', patch: { environment: { backdropColor: '#2e3033' }, camera: { aperture: 2 } } },
    ],
    observe: ['Tone separation: a bright edge against a darker background', 'A cool rim against a warm key adds colour separation', 'Shallow focus separates the planes'],
  },
  {
    id: 'dof',
    title: 'Depth of field',
    goal: 'Understand the three things that control how much is in focus.',
    concept: 'Depth of field gets shallower with a wider aperture (small f-number), a longer focal length at the same distance, and a closer focus distance. Turn on the focus guide to see the sharp zone.',
    steps: [
      { text: 'Material study, f/1.4, focus guide on. Only a thin slice is green. Snapshot.', patch: { environment: studio, subject: { id: 'objects', color: '#2f6fd6', roughness: 0.2, metalness: 0, rotation: 0 }, camera: { targetX: 0, targetY: 0.9, targetZ: 0, azimuth: 35, elevation: 18, distance: 2.2, focalLength: 85, roll: 0, aperture: 1.4, autoFocus: true, dofEnabled: true, aspect: '3:2' }, lights: [makeLight({ id: 'key', name: 'Key', type: 'area', azimuth: -40, elevation: 40, distance: 2, intensity: 25, width: 1.5, height: 1.5 })], effects: neutral, overlays: { focusGuide: true } }, snapshot: true },
      { text: 'Stop down to f/11. The green zone grows to cover the whole row.', patch: { camera: { aperture: 11 } }, compare: true },
      { text: 'Back to f/1.4, but shorten the lens to 28 mm and move in to keep a similar framing. Notice how the background is now much sharper and wider.', patch: { camera: { aperture: 1.4, focalLength: 28, distance: 0.9 } } },
      { text: 'Double-click any object to move focus to it.' },
    ],
    observe: ['The f-number is the biggest single control', 'The focus guide shows near and far limits', 'Background blur depends on how far the background is behind the focus plane'],
  },
  {
    id: 'front',
    title: 'Front (flat) lighting',
    goal: 'See what light from the camera axis does to shape.',
    concept: 'Light from the camera\'s direction fills every shadow the camera can see. Texture and wrinkles vanish, but so does the sense of 3D form. Think beauty, flash and ring light.',
    steps: [
      { text: 'A ring light on the lens axis. Snapshot.', patch: { environment: studio, subject: bust, camera: portraitCam, lights: [makeLight({ id: 'key', name: 'Ring light', type: 'point', preset: 'ring', azimuth: 0, elevation: 2, distance: 1.9, intensity: 6, castShadow: true, shadowSoftness: 12, hue: 40, saturation: 0.03 })], effects: neutral }, snapshot: true },
      { text: 'Move the same light to 45° to the side. The face suddenly has depth.', patch: { lights: [makeLight({ id: 'key', name: 'Key', type: 'point', azimuth: -45, elevation: 30, distance: 1.9, intensity: 6, castShadow: true, shadowSoftness: 6, hue: 40, saturation: 0.03 })] }, compare: true },
    ],
    observe: ['Front light: nearly no shadows, the nose flattens', 'Look for the catchlight centred in each eye'],
  },
  {
    id: 'split',
    title: 'Split lighting',
    goal: 'Light exactly one half of the face.',
    concept: 'A light at 90° to the side lights one half of the face and leaves the other in shadow, split down the nose. Dramatic, mysterious, masculine; often used for villains and moody portraits.',
    steps: [
      { text: 'A hard light at 90°, level with the face. Snapshot.', patch: { environment: studio, subject: bust, camera: portraitCam, lights: [hardKey(-90, 5)], effects: neutral }, snapshot: true },
      { text: 'Add a dim fill from the other side to keep some detail (ratio about 1:8).', patch: { lights: [hardKey(-90, 5), makeLight({ id: 'fill', name: 'Fill', type: 'area', azimuth: 70, elevation: 0, distance: 2, intensity: 2, castShadow: false, saturation: 0 })] }, compare: true },
    ],
    observe: ['The shadow line runs down the bridge of the nose', 'The shadow-side eye only gets a catchlight if the light wraps'],
  },
  {
    id: 'rembrandt',
    title: 'Rembrandt lighting',
    goal: 'Create the classic triangle of light on the shadow-side cheek.',
    concept: 'Key at about 45° to the side and 45° up. The nose shadow joins the cheek shadow and leaves a small triangle of light under the far eye. Named after the painter\'s portraits.',
    steps: [
      { text: 'Start with a loop light (30° side, 30° up): a small nose shadow that does not touch the cheek shadow. Snapshot.', patch: { environment: studio, subject: bust, camera: portraitCam, lights: [hardKey(-30, 30)], effects: neutral }, snapshot: true },
      { text: 'Move the key to 50° side and 45° up. Look for the triangle under the camera-right eye.', patch: { lights: [hardKey(-55, 42)] }, compare: true },
      { text: 'Fine-tune: drag the key in the overhead map or nudge Angle/Height until the triangle is about the width of the eye.' },
    ],
    observe: ['Nose and cheek shadows merge', 'A triangle of light (no wider than the eye) on the shadow side', 'A catchlight in the lit-side eye'],
  },
  {
    id: 'rim',
    title: 'Rim lighting',
    goal: 'Outline the subject with a bright edge.',
    concept: 'A light behind the subject, pointed back towards the camera, skims the edges and leaves a bright outline. It separates the subject from the background and suggests a backlit atmosphere.',
    steps: [
      { text: 'Only a rim light from behind, against a dark backdrop. Snapshot.', patch: { environment: { ...studio, backdropColor: '#1d1e21', haze: 0.01 }, subject: bust, camera: portraitCam, lights: [makeLight({ id: 'rim', name: 'Rim', type: 'spot', azimuth: 150, elevation: 25, distance: 2, intensity: 80, innerAngle: 20, outerAngle: 35, castShadow: false, hue: 210, saturation: 0.15 })], effects: neutral }, snapshot: true },
      { text: 'Add a second rim from the other side and turn on a little lens flare: the lights start to "see" the lens.', patch: { lights: [makeLight({ id: 'rim', name: 'Rim', type: 'spot', azimuth: 150, elevation: 25, distance: 2, intensity: 80, innerAngle: 20, outerAngle: 35, castShadow: false, hue: 210, saturation: 0.15 }), makeLight({ id: 'rim2', name: 'Rim 2', type: 'spot', azimuth: -155, elevation: 20, distance: 2, intensity: 80, innerAngle: 20, outerAngle: 35, castShadow: false, hue: 30, saturation: 0.3 })], effects: { lensFlare: 0.8 } }, compare: true },
    ],
    observe: ['Rim light shows on edges seen at a grazing angle', 'Lights pointing at the lens cause flare'],
  },
  {
    id: 'threepoint',
    title: 'Three-point lighting',
    goal: 'Build the standard key + fill + back setup one light at a time.',
    concept: 'The key creates shape. The fill controls how dark the shadows are (the lighting ratio). The back/rim light separates subject from background. It is the foundation of film and TV lighting.',
    steps: [
      { text: 'Key only (softbox 40° side, 30° up). Snapshot.', patch: { environment: studio, subject: bust, camera: portraitCam, lights: [makeLight({ id: 'key', name: 'Key', type: 'area', preset: 'softbox', azimuth: -40, elevation: 30, distance: 1.9, intensity: 24, castShadow: true, shadowSoftness: 8 })], effects: neutral }, snapshot: true },
      { text: 'Add a fill from the other side at about a quarter of the key (2 stops less).', patch: { lights: [makeLight({ id: 'key', name: 'Key', type: 'area', preset: 'softbox', azimuth: -40, elevation: 30, distance: 1.9, intensity: 24, castShadow: true, shadowSoftness: 8 }), makeLight({ id: 'fill', name: 'Fill', type: 'area', preset: 'reflector', azimuth: 45, elevation: 5, distance: 1.9, intensity: 6, castShadow: false, saturation: 0 })] }, compare: true },
      { text: 'Add the back light. Toggle each light on and off in the Lighting tab to see its job.', patch: { lights: [makeLight({ id: 'key', name: 'Key', type: 'area', preset: 'softbox', azimuth: -40, elevation: 30, distance: 1.9, intensity: 24, castShadow: true, shadowSoftness: 8 }), makeLight({ id: 'fill', name: 'Fill', type: 'area', preset: 'reflector', azimuth: 45, elevation: 5, distance: 1.9, intensity: 6, castShadow: false, saturation: 0 }), makeLight({ id: 'back', name: 'Back', type: 'spot', preset: 'stage', azimuth: 165, elevation: 45, distance: 2.2, intensity: 45, innerAngle: 20, outerAngle: 32, castShadow: false })] } },
    ],
    observe: ['The fill changes contrast, not shape', 'The back light adds a bright edge on the hair and shoulders'],
  },
  {
    id: 'complementary',
    title: 'Complementary colours',
    goal: 'Use colour opposites to make an image pop.',
    concept: 'Colours opposite on the colour wheel (orange/teal, magenta/green, yellow/purple) create maximum colour contrast. The "teal and orange" film look puts warm skin against cool shadows and backgrounds.',
    steps: [
      { text: 'Two lights of the same warm colour. Snapshot.', patch: { environment: { ...studio, backdropColor: '#2b2d31' }, subject: bust, camera: portraitCam, lights: [makeLight({ id: 'a', name: 'Key', type: 'spot', azimuth: -50, elevation: 20, distance: 2, intensity: 35, innerAngle: 30, outerAngle: 55, hue: 28, saturation: 0.6 }), makeLight({ id: 'b', name: 'Rim', type: 'spot', azimuth: 130, elevation: 20, distance: 2, intensity: 50, innerAngle: 25, outerAngle: 45, hue: 28, saturation: 0.6, castShadow: false })], effects: neutral }, snapshot: true },
      { text: 'Change the rim to the complement (hue +180° ≈ teal).', patch: { lights: [makeLight({ id: 'a', name: 'Key', type: 'spot', azimuth: -50, elevation: 20, distance: 2, intensity: 35, innerAngle: 30, outerAngle: 55, hue: 28, saturation: 0.6 }), makeLight({ id: 'b', name: 'Rim', type: 'spot', azimuth: 130, elevation: 20, distance: 2, intensity: 50, innerAngle: 25, outerAngle: 45, hue: 195, saturation: 0.7, castShadow: false })] }, compare: true },
      { text: 'Try magenta (315°) against green (135°), then yellow (55°) against purple (270°).' },
    ],
    observe: ['Opposite hues make each other look more saturated', 'Where they mix, they cancel towards neutral'],
  },
  {
    id: 'film',
    title: 'Film emulation',
    goal: 'Turn a clean digital frame into something that looks shot on film.',
    concept: 'Film has a soft highlight shoulder, lifted or tinted blacks, colour casts from its dyes, grain that sits in the mid-tones, and lens imperfections like halation and fringing. Digital clips hard and is clean.',
    steps: [
      { text: 'A clean digital frame: Linear tone curve, no effects. Snapshot.', patch: { environment: { id: 'coast', ambient: 0.9, reflections: 0.7, haze: 0.005, sunEnabled: true, sunElevation: 20, sunAzimuth: -110, sunIntensity: 3, backdropColor: '#d8c39a', wetFloor: false }, subject: bust, camera: { ...portraitCam, distance: 2.8, focalLength: 50, aspect: '3:2' }, lights: [], effects: { ...neutral, toneMapping: 'linear' } }, snapshot: true },
      { text: 'Apply a film response: AgX curve, lifted shadows, softened highlights, lower contrast.', patch: { effects: { toneMapping: 'agx', shadows: 0.25, highlights: -0.2, contrast: -0.12 } }, compare: true },
      { text: 'Add the stock character: warmth, grain, halation (bloom), slight softness and fringing.', patch: { effects: { temperature: 0.25, tint: 0.08, grain: 0.4, grainSize: 1.6, bloomIntensity: 0.4, bloomThreshold: 0.7, sharpness: -0.25, chromaticAberration: 0.25, vignette: 0.3 } } },
    ],
    observe: ['Linear clips the sky and skin highlights abruptly', 'The film curve rolls highlights off gently', 'Grain is most visible in the mid-tones'],
  },
];

export const EXERCISE_BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
