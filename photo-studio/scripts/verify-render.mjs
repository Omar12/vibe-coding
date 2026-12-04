/**
 * Render verification: for every rendering setting in the registry, render a
 * clean capture before and after changing that setting (in a context where it
 * should matter) and require a measurable pixel difference. Viewing aids are
 * checked the other way round: they must NOT change the captured image.
 *
 *   npm run test:render              (starts its own dev server)
 *   URL=http://localhost:5173 npm run test:render
 *
 * Writes test-output/render-report.json and a contact sheet of the diffs.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require(require.resolve('playwright', { paths: [process.env.NODE_PATH ?? ''] })));
}

const W = 360;
const H = 240;
const THRESHOLD = 0.15; // mean absolute difference, 0-255 scale

// ---- Contexts: base patches that make a setting observable.
const portraitLights = [
  { id: 'key', name: 'Key', type: 'spot', azimuth: -45, elevation: 30, distance: 2.2, intensity: 40, innerAngle: 30, outerAngle: 50, castShadow: true, shadowSoftness: 2, hue: 35, saturation: 0.05 },
  { id: 'rim', name: 'Rim', type: 'spot', azimuth: 150, elevation: 30, distance: 2.4, intensity: 50, innerAngle: 20, outerAngle: 35, castShadow: false },
];
const spot = (p = {}) => ({ lights: [{ ...portraitLights[0], ...p }] });
const point = (p = {}) => ({ lights: [{ ...portraitLights[0], type: 'point', intensity: 12, ...p }] });
const area = (p = {}) => ({ lights: [{ ...portraitLights[0], type: 'area', intensity: 20, width: 1, height: 1.4, castShadow: true, shadowSoftness: 4, ...p }] });
const dir = (p = {}) => ({ lights: [{ ...portraitLights[0], type: 'directional', intensity: 3, ...p }] });
const street = { environment: { id: 'street', sunEnabled: true, sunElevation: 35, sunAzimuth: -60, sunIntensity: 3.5, ambient: 0.9, reflections: 0.6, haze: 0.012 } };
const alley = { environment: { id: 'alley', ambient: 0.05, reflections: 0.15, haze: 0.03, practicals: 1, wetFloor: false } };
const backlit = { lights: [{ id: 'rim', name: 'Rim', type: 'spot', azimuth: 168, elevation: 8, distance: 2.4, intensity: 120, innerAngle: 40, outerAngle: 70, castShadow: false }] };
const fxOn = (fx) => ({ effects: fx });
// Material study seen at an angle: depth variation for DoF, a plinth for shadows to land on.
const objects = { subject: { id: 'objects' }, camera: { targetX: 0, targetY: 0.9, targetZ: 0, azimuth: 35, elevation: 18, distance: 2.2, focalLength: 85 } };
const objSpot = (p = {}) => ({ ...objects, lights: [{ ...portraitLights[0], azimuth: -50, elevation: 45, distance: 2.5, ...p }] });

/** [key, basePatch, newValue] */
const CASES = [
  // Camera
  ['camera.distance', {}, 4],
  ['camera.azimuth', {}, 40],
  ['camera.elevation', {}, 25],
  ['camera.targetX', {}, 0.3],
  ['camera.targetY', {}, 1.2],
  ['camera.targetZ', {}, 0.5],
  ['camera.focalLength', {}, 35],
  ['camera.roll', {}, 12],
  ['camera.aperture', { ...objects, camera: { ...objects.camera, aperture: 1.4 } }, 16],
  ['camera.focusDistance', { camera: { autoFocus: false, focusDistance: 2.1 } }, 0.8],
  ['camera.autoFocus', { camera: { autoFocus: false, focusDistance: 0.8 } }, true],
  ['camera.dofEnabled', { ...objects, camera: { ...objects.camera, aperture: 1.4 } }, false],
  // Sample density only shows on high-frequency, strongly blurred backgrounds.
  ['camera.dofQuality', { ...street, camera: { aperture: 1.4, dofQuality: 'low' } }, 'high'],
  ['camera.aspect', {}, '16:9'],
  // Lights
  ['light.enabled', spot(), false],
  ['light.type', spot(), 'point'],
  ['light.azimuth', spot(), 60],
  ['light.elevation', spot(), 70],
  ['light.distance', spot(), 4],
  ['light.aimYaw', spot(), 20],
  ['light.aimPitch', spot(), 20],
  ['light.intensity', spot(), 10],
  ['light.hue', spot({ saturation: 0.6 }), 200],
  ['light.saturation', spot(), 0.8],
  ['light.range', point({ range: 0 }), 2.2],
  ['light.innerAngle', spot({ innerAngle: 2, outerAngle: 30 }), 30],
  ['light.outerAngle', spot(), 12],
  ['light.castShadow', objSpot(), false],
  ['light.shadowSoftness', objSpot({ shadowSoftness: 0 }), 15],
  ['light.shadowBias', spot({ shadowBias: 0 }), -0.005],
  ['light.width', area(), 3],
  ['light.height', area(), 3.5],
  ['light.castShadow#area', area(), false],
  ['light.type#directional', spot(), 'directional'],
  ['light.shadowSoftness#directional', { ...objects, ...dir({ shadowSoftness: 0, azimuth: -50, elevation: 45 }) }, 15],
  // Environment
  ['environment.ambient', {}, 1.5],
  ['environment.reflections', { subject: { id: 'car' }, camera: { targetY: 0.6, distance: 8, focalLength: 50, azimuth: 40, elevation: 6 } }, 1.5],
  ['environment.backdropColor', {}, '#b03030'],
  ['environment.haze', { environment: { id: 'street' } }, 0.08],
  ['environment.sunEnabled', street, false],
  ['environment.sunElevation', street, 8],
  ['environment.sunAzimuth', street, 90],
  ['environment.sunIntensity', street, 8],
  ['environment.practicals', alley, 3],
  ['environment.wetFloor', { ...alley, camera: { elevation: 15, distance: 3 } }, true],
  // Subject
  ['subject.color', {}, '#3050c0'],
  ['subject.roughness', { subject: { id: 'objects', roughness: 0.05 }, camera: { targetX: -0.32, targetY: 1.0, distance: 1.2, focalLength: 85, elevation: 10 } }, 0.9],
  ['subject.metalness', { subject: { id: 'objects' }, camera: { targetY: 0.9, distance: 3.2, focalLength: 50, elevation: 12 } }, 1],
  ['subject.rotation', {}, 45],
  // Effects
  ['effects.exposure', {}, 1],
  ['effects.contrast', {}, 0.5],
  ['effects.highlights', {}, -0.8],
  ['effects.shadows', {}, 0.8],
  ['effects.saturation', { subject: { color: '#c03030' } }, 0],
  ['effects.sharpness', {}, 1.5],
  ['effects.sharpness#soften', {}, -1],
  ['effects.grain', {}, 0.6],
  ['effects.grainSize', fxOn({ grain: 0.6 }), 3],
  ['effects.temperature', {}, 0.8],
  ['effects.tint', {}, 0.8],
  ['effects.gamma', {}, 1.8],
  ['effects.toneMapping', {}, 'linear'],
  ['effects.bloomIntensity', { ...alley }, 2],
  ['effects.bloomThreshold', { ...alley, effects: { bloomIntensity: 1.5, bloomThreshold: 1.5 } }, 0.2],
  ['effects.bloomRadius', { ...alley, effects: { bloomIntensity: 1.5, bloomRadius: 0.1 } }, 1],
  ['effects.lensFlare', backlit, 1.5],
  ['effects.chromaticAberration', {}, 1],
  ['effects.vignette', {}, 0.8],
  ['effects.vignetteSoftness', fxOn({ vignette: 0.8, vignetteSoftness: 0.05 }), 1],
  ['effects.colorIsolation', { subject: { color: '#c03030' }, environment: { backdropColor: '#3050c0' } }, true],
  ['effects.isolationHue', { subject: { color: '#c03030' }, environment: { backdropColor: '#3050c0' }, effects: { colorIsolation: true, isolationHue: 0 } }, 225],
  ['effects.isolationRange', { subject: { color: '#c06030' }, environment: { backdropColor: '#3050c0' }, effects: { colorIsolation: true, isolationHue: 0, isolationRange: 4 } }, 60],
];

// Viewing aids must not leak into captures.
const AIDS = [
  ['overlays.grid', 'golden'],
  ['overlays.focusGuide', true],
  ['overlays.focusPoint', false],
  ['overlays.lightHelpers', true],
  ['overlays.overheadMap', false],
  ['overlays.horizon', true],
];

async function startServer() {
  if (process.env.URL) return { url: process.env.URL, stop: () => {} };
  const port = 5199;
  const proc = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite did not start')), 30000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('Local')) {
        clearTimeout(t);
        resolve();
      }
    });
  });
  return { url: `http://localhost:${port}/`, stop: () => proc.kill() };
}

const server = await startServer();
mkdirSync('test-output', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`${server.url}?fresh`);
await page.waitForFunction(() => window.__studio?.engine?.photoCamera, null, { timeout: 60000 });
await page.waitForTimeout(2000);

await page.evaluate(({ W, H }) => {
  const s = window.__studio;
  const load = (url) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = url; });
  const pixels = async (url) => {
    const img = await load(url);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, W, H);
    return ctx.getImageData(0, 0, W, H).data;
  };
  const settle = () => new Promise((r) => setTimeout(r, 450));
  const setKey = (key, value) => {
    const st = s.store.getState();
    const k = key.split('#')[0];
    if (k.startsWith('light.')) st.setLightValue(st.config.lights[0].id, k.slice(6), value);
    else st.setValue(k, value);
  };
  window.__runCase = async (key, base, value) => {
    const st = s.store.getState();
    st.resetAll();
    s.store.getState().patchConfig(base);
    await settle();
    // Two frames so shadow maps/env are up to date, then capture twice and keep the second.
    await s.capture(W, H);
    const a = await s.capture(W, H);
    setKey(key, value);
    await settle();
    await s.capture(W, H);
    const b = await s.capture(W, H);
    const pa = await pixels(a);
    const pb = await pixels(b);
    let sum = 0;
    for (let i = 0; i < pa.length; i += 4) sum += Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]);
    return { diff: sum / (W * H * 3), a, b };
  };
}, { W, H });

const results = [];
const sheet = [];
for (const [key, base, value] of CASES) {
  const r = await page.evaluate(([k, b, v]) => window.__runCase(k, b, v), [key, base, value]);
  const pass = r.diff > THRESHOLD;
  results.push({ key, value, diff: Number(r.diff.toFixed(3)), pass });
  sheet.push({ key, a: r.a, b: r.b, pass, diff: r.diff });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${key.padEnd(36)} Δ=${r.diff.toFixed(3)}`);
}
for (const [key, value] of AIDS) {
  const r = await page.evaluate(([k, v]) => window.__runCase(k, {}, v), [key, value]);
  const pass = r.diff <= 0.05;
  results.push({ key, value, diff: Number(r.diff.toFixed(3)), pass, expectation: 'not in capture' });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${key.padEnd(36)} Δ=${r.diff.toFixed(3)} (must stay out of captures)`);
}

// Contact sheet: before | after for every case.
const html = `<html><body style="background:#111;color:#ddd;font:12px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${sheet
  .map((s) => `<div><div style="color:${s.pass ? '#6c6' : '#f66'}">${s.key} Δ=${s.diff.toFixed(2)}</div><img src="${s.a}" width="180"><img src="${s.b}" width="180"></div>`)
  .join('')}</body></html>`;
writeFileSync('test-output/render-sheet.html', html);
writeFileSync('test-output/render-report.json', JSON.stringify({ threshold: THRESHOLD, results, errors }, null, 2));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (errors.length) console.log('Page errors:', errors.slice(0, 10));
await browser.close();
server.stop();
process.exit(failed.length || errors.length ? 1 : 0);
