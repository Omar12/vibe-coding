import { describe, expect, it } from 'vitest';
import { kelvinToHueSat } from '../src/config/color';
import { createDefaultConfig } from '../src/config/defaults';
import { applyPatch, normalizeConfig } from '../src/config/normalize';
import {
  circleOfConfusionMm,
  depthOfField,
  horizontalFov,
  hyperfocal,
  sphericalOffset,
  toSpherical,
  verticalFov,
} from '../src/config/optics';
import { SETTINGS } from '../src/config/registry';
import { HELP } from '../src/learn/settingsHelp';
import { RECIPES } from '../src/presets/recipes';
import { EXERCISES } from '../src/learn/exercises';

describe('optics', () => {
  it('matches known full-frame fields of view', () => {
    expect(horizontalFov(50, 1.5)).toBeCloseTo(39.6, 1);
    expect(verticalFov(50, 1.5)).toBeCloseTo(27.0, 1);
    expect(horizontalFov(24, 1.5)).toBeCloseTo(73.7, 1);
  });
  it('hyperfocal and depth of field follow the textbook formulas', () => {
    expect(hyperfocal(50, 8)).toBeCloseTo(10.83, 1);
    const wide = depthOfField(85, 1.4, 2);
    const deep = depthOfField(85, 16, 2);
    expect(wide.near).toBeLessThan(2);
    expect(wide.far).toBeGreaterThan(2);
    expect(deep.total).toBeGreaterThan(wide.total * 8);
    expect(depthOfField(24, 11, 5).far).toBe(Infinity);
  });
  it('blur circle is zero at focus and grows with aperture and distance', () => {
    expect(circleOfConfusionMm(85, 2, 2, 2)).toBe(0);
    expect(circleOfConfusionMm(85, 1.4, 2, 6)).toBeGreaterThan(circleOfConfusionMm(85, 8, 2, 6));
    expect(circleOfConfusionMm(85, 2, 2, 10)).toBeGreaterThan(circleOfConfusionMm(85, 2, 2, 4));
  });
  it('spherical conversions round-trip', () => {
    const [x, y, z] = sphericalOffset(35, 20, 3);
    const s = toSpherical(x, y, z);
    expect(s.azimuth).toBeCloseTo(35);
    expect(s.elevation).toBeCloseTo(20);
    expect(s.distance).toBeCloseTo(3);
    expect(sphericalOffset(0, 0, 1)[2]).toBeCloseTo(1);
  });
});

describe('colour', () => {
  it('warm Kelvin is orange, daylight is near neutral', () => {
    const tungsten = kelvinToHueSat(2700);
    expect(tungsten.hue).toBeGreaterThan(15);
    expect(tungsten.hue).toBeLessThan(45);
    expect(tungsten.saturation).toBeGreaterThan(0.4);
    expect(kelvinToHueSat(6500).saturation).toBeLessThan(0.1);
  });
});

describe('config', () => {
  it('defaults survive normalisation unchanged', () => {
    const d = createDefaultConfig();
    expect(normalizeConfig(d)).toEqual(d);
  });
  it('clamps, drops unknown keys and survives garbage', () => {
    const c = normalizeConfig({ camera: { focalLength: 9999, aperture: -3 }, junk: 1 });
    expect(c.camera.focalLength).toBe(400);
    expect(c.camera.aperture).toBeGreaterThan(0);
    expect('junk' in c).toBe(false);
    expect(() => normalizeConfig('nonsense')).not.toThrow();
    expect(normalizeConfig(null).camera.focalLength).toBe(85);
  });
  it('applyPatch merges objects and replaces arrays', () => {
    const d = createDefaultConfig();
    const p = applyPatch(d, { effects: { grain: 0.3 }, lights: [d.lights[0]] });
    expect(p.effects.grain).toBe(0.3);
    expect(p.effects.exposure).toBe(d.effects.exposure);
    expect(p.lights).toHaveLength(1);
  });
  it('every setting has help text', () => {
    const missing = SETTINGS.filter((s) => !HELP[s.key]).map((s) => s.key);
    expect(missing).toEqual([]);
  });
  it('ships 10 recipes and 10 exercises that produce valid configs', () => {
    expect(RECIPES).toHaveLength(10);
    expect(EXERCISES).toHaveLength(10);
    for (const r of RECIPES) expect(() => applyPatch(createDefaultConfig(), r.patch)).not.toThrow();
  });
});
