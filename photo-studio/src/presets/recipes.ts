/**
 * Photography recipes: reverse-engineered looks. Each is a patch on top of
 * the default config, so the summary shown in the UI is derived from the
 * same values that get applied (no drift between text and behaviour).
 */
import { makeLight } from '../config/defaults';
import type { DeepPartial, LightConfig, StudioConfig } from '../config/types';
import { kelvinToHueSat } from '../config/color';

export interface Recipe {
  id: string;
  title: string;
  /** What the final image looks like. */
  result: string;
  /** Environmental conditions to look for or build. */
  conditions: string[];
  /** Why the settings produce the look. */
  why: string[];
  patch: DeepPartial<StudioConfig>;
}

const L = (id: string, name: string, p: Partial<LightConfig>) => makeLight({ id, name, ...p });
const K = (k: number) => kelvinToHueSat(k);

const neutralFx = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 1,
  sharpness: 0,
  grain: 0,
  grainSize: 1.2,
  temperature: 0,
  tint: 0,
  gamma: 1,
  toneMapping: 'agx' as const,
  bloomIntensity: 0,
  bloomThreshold: 0.9,
  bloomRadius: 0.6,
  lensFlare: 0,
  chromaticAberration: 0,
  vignette: 0,
  vignetteSoftness: 0.5,
  colorIsolation: false,
  isolationHue: 0,
  isolationRange: 25,
};

export const RECIPES: Recipe[] = [
  {
    id: 'cinematic',
    title: 'Cinematic movie still',
    result: 'A wide 2.39:1 frame with the subject backlit by a low sun, glowing haze, warm highlights against cooler shadows, soft background and a little flare. It looks like a frame from a film, not a snapshot.',
    conditions: ['Golden hour: the sun 5–15° above the horizon, behind the subject', 'Atmosphere (haze, dust or mist) to catch the light', 'A background with depth, like a street running away from the camera'],
    why: [
      'The 2.39:1 anamorphic aspect ratio is the strongest single cue for "cinema".',
      'Backlight from a low sun outlines the head with a warm rim, and haze turns that light into visible atmosphere.',
      'A soft cool fill from the camera side keeps the face readable and adds warm/cool colour contrast.',
      'ACES has a punchy, high-contrast filmic shoulder. The bloom, flare and grain add the optical imperfections we link with film.',
    ],
    patch: {
      environment: { id: 'street', ambient: 0.35, reflections: 0.4, haze: 0.025, sunEnabled: true, sunElevation: 7, sunAzimuth: 170, sunIntensity: 4, practicals: 0.6, backdropColor: '#9a8f84', wetFloor: false },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.55, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.55, targetZ: 0, azimuth: -15, elevation: 1, distance: 2.6, focalLength: 50, roll: 0, aperture: 2, autoFocus: true, dofEnabled: true, aspect: '2.39:1' },
      lights: [L('fill', 'Cool fill', { type: 'area', preset: 'softbox', azimuth: -35, elevation: 10, distance: 2.2, intensity: 7, width: 1.2, height: 1.2, hue: 210, saturation: 0.25, castShadow: false })],
      effects: { ...neutralFx, toneMapping: 'aces', exposure: 0.2, contrast: 0.12, highlights: -0.15, saturation: 0.9, temperature: 0.12, bloomIntensity: 0.45, bloomThreshold: 0.75, lensFlare: 0.6, vignette: 0.35, grain: 0.18, chromaticAberration: 0.12 },
    },
  },
  {
    id: 'portrait',
    title: 'Professional portrait',
    result: 'A clean, flattering head-and-shoulders shot. Soft directional key light with a small loop shadow under the nose, gentle fill, a subtle hair light separating the subject from a mid-grey backdrop, eyes sharp with catchlights.',
    conditions: ['A controlled studio or a large window as the key', 'A plain, non-distracting backdrop at least 2 m behind the subject', 'Room to stand back and shoot a short telephoto'],
    why: [
      'An 85 mm lens from about 2 m flatters the face: no nose enlargement, and the background is compressed.',
      'f/2.8 keeps both eyes in focus while softening the backdrop.',
      'A large softbox 45° to the side and above gives soft shadows that wrap around the face (loop/Rembrandt). A reflector opposite lifts the shadows to about a 1:3 ratio.',
      'A rim light behind the subject draws a bright edge that separates the head from the background.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.06, reflections: 0.08, haze: 0, backdropColor: '#6a6d72', wetFloor: false },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.55, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.52, targetZ: 0, azimuth: 0, elevation: 2, distance: 2.1, focalLength: 85, roll: 0, aperture: 2.8, autoFocus: true, dofEnabled: true, aspect: '4:5' },
      lights: [
        L('key', 'Key softbox', { type: 'area', preset: 'softbox', azimuth: -40, elevation: 30, distance: 1.8, intensity: 24, width: 1, height: 1.4, castShadow: true, shadowSoftness: 8, ...K(5200) }),
        L('fill', 'Reflector', { type: 'area', preset: 'reflector', azimuth: 55, elevation: 0, distance: 1.6, intensity: 4, width: 1, height: 1, castShadow: false, hue: 0, saturation: 0 }),
        L('rim', 'Hair light', { type: 'spot', preset: 'stage', azimuth: 155, elevation: 45, distance: 2.2, intensity: 35, innerAngle: 18, outerAngle: 30, castShadow: false, ...K(5600) }),
      ],
      effects: { ...neutralFx, contrast: 0.05, sharpness: 0.2, vignette: 0.15 },
    },
  },
  {
    id: 'automotive',
    title: 'Luxury automotive',
    result: 'A dark, reflective, glossy car in a black studio. Long gradient highlights run along the body lines, the floor reflects the car, and the headlights glow.',
    conditions: ['A dark, featureless studio (an "infinity cove") or an empty space at night', 'Huge diffused sources: overhead scrims and tall strip lights', 'A wet or glossy floor for the reflection'],
    why: [
      'Car paint is a mirror, so you light it with large sources whose reflections become the highlight lines. The size and shape of the light is what you see.',
      'An overhead softbox draws a long highlight on the bonnet and roof. Tall strips at the sides trace the shoulder line.',
      'A dark environment keeps everything else out of the reflections, so the surfaces read as deep and glossy.',
      'A longer lens (70 mm) from further away avoids distorting the car, and f/5.6 keeps the whole car sharp.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.02, reflections: 0.15, haze: 0.004, backdropColor: '#1d1e21', wetFloor: true },
      subject: { id: 'car', color: '#11161f', roughness: 0.2, metalness: 0.6, rotation: 0 },
      camera: { targetX: 0, targetY: 0.55, targetZ: 0, azimuth: 38, elevation: 5, distance: 9.5, focalLength: 70, roll: 0, aperture: 5.6, autoFocus: true, dofEnabled: true, aspect: '16:9' },
      lights: [
        L('top', 'Overhead scrim', { type: 'area', preset: 'softbox', azimuth: 0, elevation: 82, distance: 3.2, intensity: 14, width: 5, height: 2, castShadow: true, shadowSoftness: 14, hue: 0, saturation: 0 }),
        L('stripL', 'Strip left', { type: 'area', preset: 'softbox', azimuth: -70, elevation: 15, distance: 4.5, intensity: 30, width: 0.4, height: 3, castShadow: false, hue: 0, saturation: 0 }),
        L('stripR', 'Strip right', { type: 'area', preset: 'softbox', azimuth: 95, elevation: 15, distance: 4.5, intensity: 30, width: 0.4, height: 3, castShadow: false, hue: 0, saturation: 0 }),
        L('kick', 'Rear kicker', { type: 'spot', preset: 'stage', azimuth: -150, elevation: 20, distance: 6, intensity: 120, innerAngle: 30, outerAngle: 50, castShadow: false, ...K(6500) }),
      ],
      effects: { ...neutralFx, toneMapping: 'aces', contrast: 0.18, highlights: -0.1, shadows: -0.1, bloomIntensity: 0.4, bloomThreshold: 1, vignette: 0.3, sharpness: 0.25 },
    },
  },
  {
    id: 'neon',
    title: 'Neon nightlife',
    result: 'Saturated magenta and cyan light on the face, glowing signs, haze, a wet ground full of coloured reflections and deep, dark shadows.',
    conditions: ['Night, with coloured practical lights (signs, shop fronts)', 'Rain or a wet street for the reflections', 'Haze, smoke or steam'],
    why: [
      'Two strongly coloured sources from opposite sides (magenta key, cyan rim) give complementary colour contrast across the face.',
      'Practical neon in frame adds bloom and tells the story of the location. The haze makes the light visible.',
      'A wide aperture (f/1.8) turns background lights into soft bokeh and lets in more light.',
      'Bloom and chromatic aberration mimic real lenses pointed at bright point sources at night.',
    ],
    patch: {
      environment: { id: 'alley', ambient: 0.04, reflections: 0.12, haze: 0.04, practicals: 1.3, backdropColor: '#2a2b33', wetFloor: true },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.45, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.5, targetZ: 0, azimuth: 10, elevation: 3, distance: 1.9, focalLength: 50, roll: 0, aperture: 1.8, autoFocus: true, dofEnabled: true, aspect: '4:5' },
      lights: [
        L('key', 'Magenta key', { type: 'spot', preset: 'stage', azimuth: -60, elevation: 15, distance: 1.8, intensity: 28, innerAngle: 30, outerAngle: 55, hue: 320, saturation: 0.85, castShadow: true, shadowSoftness: 3 }),
        L('rim', 'Cyan rim', { type: 'spot', preset: 'stage', azimuth: 130, elevation: 20, distance: 2, intensity: 45, innerAngle: 25, outerAngle: 45, hue: 188, saturation: 0.9, castShadow: false }),
      ],
      effects: { ...neutralFx, toneMapping: 'aces', exposure: 0.3, contrast: 0.2, shadows: -0.1, saturation: 1.25, bloomIntensity: 0.9, bloomThreshold: 0.55, bloomRadius: 0.75, chromaticAberration: 0.25, lensFlare: 0.3, grain: 0.12, vignette: 0.3 },
    },
  },
  {
    id: 'vintage80s',
    title: 'Vintage 1980s film',
    result: 'Warm, faded colour: lifted milky blacks, soft highlights that bloom, visible grain, slight colour fringing and softness, like a consumer film print from 1985.',
    conditions: ['Warm afternoon or golden-hour sun', 'Outdoor holiday or street scenes', 'Simple light, nothing too controlled'],
    why: [
      'Consumer film and prints had low contrast and lifted blacks. Raising Shadows and lowering Contrast recreates the faded print.',
      'A warm temperature with a slight magenta tint matches the colour casts of ageing dyes and warm processing.',
      'Grain, softness (negative sharpness), halation-like bloom and chromatic aberration simulate cheap lenses and film stock.',
      'The Neutral tone curve rolls off highlights gently instead of clipping them hard like digital.',
    ],
    patch: {
      environment: { id: 'coast', ambient: 0.9, reflections: 0.7, haze: 0.006, sunEnabled: true, sunElevation: 14, sunAzimuth: -110, sunIntensity: 3.2, backdropColor: '#d8c39a', wetFloor: false },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.55, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.45, targetZ: 0, azimuth: -10, elevation: 4, distance: 2.8, focalLength: 50, roll: 0, aperture: 4, autoFocus: true, dofEnabled: true, aspect: '3:2' },
      lights: [],
      effects: { ...neutralFx, toneMapping: 'neutral', exposure: 0.15, contrast: -0.18, shadows: 0.3, highlights: -0.2, saturation: 1.12, temperature: 0.35, tint: 0.12, grain: 0.45, grainSize: 1.8, sharpness: -0.3, bloomIntensity: 0.5, bloomThreshold: 0.7, chromaticAberration: 0.3, vignette: 0.35, vignetteSoftness: 0.8 },
    },
  },
  {
    id: 'noir',
    title: 'Black-and-white noir',
    result: 'Hard, high-contrast black and white. One sharp light carves the face out of darkness, half of it falls into deep shadow, and smoke hangs in the beam.',
    conditions: ['A dark room with a single hard source: a bare bulb, a streetlight, light through blinds', 'Smoke or haze', 'Little or no fill'],
    why: [
      'One small, hard light high to the side creates crisp shadows and strong modelling. Without fill, the shadow side goes black.',
      'Removing colour (saturation 0) makes the image entirely about tone, shape and contrast.',
      'High contrast with crushed shadows gives the dramatic chiaroscuro of 1940s film noir.',
      'Haze makes the beam itself visible. Grain and vignette add period texture and pull the eye to the face.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.01, reflections: 0.03, haze: 0.025, backdropColor: '#3a3b3e', wetFloor: false },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.6, metalness: 0, rotation: -15 },
      camera: { targetX: 0, targetY: 1.52, targetZ: 0, azimuth: 0, elevation: 4, distance: 2.3, focalLength: 50, roll: 0, aperture: 4, autoFocus: true, dofEnabled: true, aspect: '4:3' },
      lights: [
        L('key', 'Hard key', { type: 'spot', preset: 'stage', azimuth: -75, elevation: 40, distance: 2.4, intensity: 22, innerAngle: 14, outerAngle: 26, castShadow: true, shadowSoftness: 0.5, hue: 0, saturation: 0 }),
        L('bg', 'Background slash', { type: 'spot', preset: 'stage', azimuth: 25, elevation: 30, distance: 5, aimYaw: -20, aimPitch: -5, intensity: 60, innerAngle: 6, outerAngle: 14, castShadow: false, hue: 0, saturation: 0 }),
      ],
      effects: { ...neutralFx, toneMapping: 'aces', saturation: 0, contrast: 0.45, shadows: -0.3, highlights: 0.05, grain: 0.3, grainSize: 1.4, vignette: 0.5 },
    },
  },
  {
    id: 'airy',
    title: 'Bright and airy',
    result: 'Light, soft and clean: a near-white background, pastel colour, almost no shadow and a fresh, optimistic feel.',
    conditions: ['Lots of large, soft light: big windows, white walls, overcast daylight', 'Light-coloured backgrounds and wardrobe', 'Shoot with the light, not against it'],
    why: [
      'Huge, close, frontal sources give very soft, low-contrast light. Plenty of fill and ambient keep the shadows open.',
      'Exposing to the right (+EV) and lifting the shadows push the whole picture into the upper tones.',
      'Lower contrast and saturation give the pastel, matte look. A touch of warmth keeps the skin healthy instead of grey.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.5, reflections: 0.25, haze: 0, backdropColor: '#ece8e1', wetFloor: false },
      subject: { id: 'bust', color: '#d6b49b', roughness: 0.55, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.5, targetZ: 0, azimuth: 0, elevation: 3, distance: 2.1, focalLength: 85, roll: 0, aperture: 2, autoFocus: true, dofEnabled: true, aspect: '4:5' },
      lights: [
        L('key', 'Big softbox', { type: 'area', preset: 'softbox', azimuth: -25, elevation: 20, distance: 1.6, intensity: 18, width: 1.5, height: 2, castShadow: true, shadowSoftness: 14, ...K(5600) }),
        L('fill', 'White bounce', { type: 'area', preset: 'reflector', azimuth: 40, elevation: 0, distance: 1.4, intensity: 9, width: 1.5, height: 1.5, castShadow: false, hue: 0, saturation: 0 }),
        L('bg', 'Background light', { type: 'spot', preset: 'stage', azimuth: 180, elevation: 10, distance: 2, aimYaw: 180, intensity: 40, innerAngle: 60, outerAngle: 100, castShadow: false, hue: 0, saturation: 0 }),
      ],
      effects: { ...neutralFx, exposure: 0.35, contrast: -0.2, shadows: 0.25, highlights: -0.1, saturation: 0.85, temperature: 0.08 },
    },
  },
  {
    id: 'moody',
    title: 'Dark and moody',
    result: 'Low-key: most of the frame is in shadow. A single soft light reveals part of the face, colours are muted and cool, and the edges fall into darkness.',
    conditions: ['One light source, ideally from the side (a window in a dark room)', 'Dark backgrounds and clothing', 'Control spill so the background stays dark'],
    why: [
      'A small softbox at about 80° gives soft but directional light: one side lit, the other falling into shadow.',
      'Feathering the light (aiming it slightly past the subject) uses its softer edge and keeps it off the background.',
      'Negative exposure and deeper shadows put most tones in the lower part of the histogram.',
      'Lower saturation, a cool temperature and a heavy vignette add mood and keep the eye on the lit area.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.01, reflections: 0.03, haze: 0.004, backdropColor: '#2a2b2e', wetFloor: false },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.55, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.52, targetZ: 0, azimuth: 10, elevation: 2, distance: 2.2, focalLength: 85, roll: 0, aperture: 2, autoFocus: true, dofEnabled: true, aspect: '4:5' },
      lights: [
        L('key', 'Side softbox', { type: 'area', preset: 'softbox', azimuth: -80, elevation: 20, distance: 1.6, aimYaw: 15, intensity: 22, width: 0.8, height: 1.2, castShadow: true, shadowSoftness: 8, ...K(4800) }),
      ],
      effects: { ...neutralFx, exposure: -0.5, contrast: 0.25, shadows: -0.25, highlights: -0.05, saturation: 0.75, temperature: -0.1, vignette: 0.45, vignetteSoftness: 0.7, grain: 0.08 },
    },
  },
  {
    id: 'product',
    title: 'Product photography',
    result: 'A crisp, fully sharp product on a glossy black surface. Clean white edge lines define the glass, the metal cap catches a highlight, and the background is a smooth dark gradient.',
    conditions: ['A small tabletop set where every light and reflection is controlled', 'Strip softboxes or diffusion panels for edges', 'A glossy surface (acrylic) under the product'],
    why: [
      'Glass is defined by its edges: two tall strip lights behind and to the sides reflect along the bottle and outline it in white ("dark field" lighting).',
      'A soft top light describes the cap and gives the liquid its glow.',
      'A 100 mm macro-style lens at f/8 keeps the whole product sharp. Product shots should not have shallow depth of field.',
      'Extra sharpness and a little contrast give the clean commercial finish.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.01, reflections: 0.1, haze: 0, backdropColor: '#3a3c40', wetFloor: false },
      subject: { id: 'product', color: '#e0a32e', roughness: 0.12, metalness: 0.95, rotation: 0 },
      camera: { targetX: 0, targetY: 0.98, targetZ: 0, azimuth: 0, elevation: 5, distance: 1.2, focalLength: 100, roll: 0, aperture: 8, autoFocus: true, dofEnabled: true, aspect: '4:5' },
      lights: [
        L('stripL', 'Strip left', { type: 'area', preset: 'softbox', azimuth: -130, elevation: 5, distance: 0.8, intensity: 30, width: 0.2, height: 1, castShadow: false, hue: 0, saturation: 0 }),
        L('stripR', 'Strip right', { type: 'area', preset: 'softbox', azimuth: 130, elevation: 5, distance: 0.8, intensity: 30, width: 0.2, height: 1, castShadow: false, hue: 0, saturation: 0 }),
        L('top', 'Top softbox', { type: 'area', preset: 'softbox', azimuth: 0, elevation: 75, distance: 0.9, intensity: 12, width: 0.6, height: 0.6, castShadow: true, shadowSoftness: 10, hue: 0, saturation: 0 }),
        L('bg', 'Background glow', { type: 'spot', preset: 'stage', azimuth: 180, elevation: 5, distance: 1.5, aimYaw: 180, aimPitch: 5, intensity: 15, innerAngle: 30, outerAngle: 70, castShadow: false, ...K(6000) }),
      ],
      effects: { ...neutralFx, contrast: 0.1, sharpness: 0.35, vignette: 0.2 },
    },
  },
  {
    id: 'musicvideo',
    title: 'Music video editorial',
    result: 'Bold, graphic, energetic: a low wide-angle close-up, a tilted horizon, hard on-camera flash mixed with strong coloured gels, and lens artefacts.',
    conditions: ['A saturated coloured backdrop or a graphic set', 'Hard light: direct flash, bare bulbs, coloured gels', 'Freedom to break rules: close, low and tilted'],
    why: [
      'A 24 mm lens very close and low exaggerates perspective and makes the subject loom over the viewer. That distortion is the point here.',
      'A Dutch tilt (camera roll) adds tension and movement.',
      'Direct flash gives the hard, frontal, "paparazzi" look with a crisp shadow. A complementary coloured rim adds punch.',
      'High contrast and saturation, chromatic aberration and flare give a deliberately raw, stylised finish.',
    ],
    patch: {
      environment: { id: 'studio', ambient: 0.05, reflections: 0.1, haze: 0.01, backdropColor: '#4b2a86', wetFloor: false },
      subject: { id: 'bust', color: '#c9a48a', roughness: 0.4, metalness: 0, rotation: 0 },
      camera: { targetX: 0, targetY: 1.58, targetZ: 0, azimuth: -12, elevation: -14, distance: 0.75, focalLength: 24, roll: 9, aperture: 5.6, autoFocus: true, dofEnabled: true, aspect: '16:9' },
      lights: [
        L('flash', 'On-camera flash', { type: 'spot', preset: 'flash', azimuth: -12, elevation: -6, distance: 0.75, intensity: 2.2, innerAngle: 60, outerAngle: 85, castShadow: true, shadowSoftness: 1, ...K(5600) }),
        L('rim', 'Yellow rim', { type: 'spot', preset: 'stage', azimuth: 140, elevation: 25, distance: 1.8, intensity: 35, innerAngle: 20, outerAngle: 40, hue: 52, saturation: 0.85, castShadow: false }),
        L('bg', 'Magenta background', { type: 'spot', preset: 'stage', azimuth: 200, elevation: 5, distance: 1.5, aimYaw: 160, intensity: 60, innerAngle: 40, outerAngle: 90, hue: 315, saturation: 0.8, castShadow: false }),
      ],
      effects: { ...neutralFx, toneMapping: 'aces', contrast: 0.3, saturation: 1.3, chromaticAberration: 0.4, bloomIntensity: 0.35, bloomThreshold: 0.8, lensFlare: 0.5, grain: 0.2, vignette: 0.25, sharpness: 0.2 },
    },
  },
];

export const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
