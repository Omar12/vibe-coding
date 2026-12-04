/**
 * End-to-end checks of capture and persistence through the real UI:
 *  - PNG export at 4K has the exact requested pixel size and contains no UI
 *  - presets save to localStorage, survive a reload and load back
 *  - JSON export -> import round-trips; invalid values are clamped
 *  - per-setting reset and full scene reset
 *
 *   URL=http://localhost:5173/ node scripts/e2e.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const URL = process.env.URL ?? 'http://localhost:5173/';
mkdirSync('test-output', { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const ready = () => page.waitForFunction(() => window.__studio?.engine?.photoCamera, null, { timeout: 60000 });
await page.goto(`${URL}?fresh`);
await ready();
await page.evaluate(() => localStorage.clear());
await page.waitForTimeout(1500);

// ---- PNG capture at 4K
await page.selectOption('select[aria-label="Output resolution"]', '3840');
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.click('[data-testid=capture]')]);
const pngPath = 'test-output/e2e-capture.png';
await dl.saveAs(pngPath);
const png = readFileSync(pngPath);
const w = png.readUInt32BE(16);
const h = png.readUInt32BE(20);
check('PNG export is a real PNG', png.subarray(1, 4).toString() === 'PNG');
check('PNG export at 4K long edge (3:2 → 3840×2560)', w === 3840 && h === 2560, `${w}×${h}`);
check('Download filename includes resolution', dl.suggestedFilename().includes('3840x2560'), dl.suggestedFilename());
// Capture must equal a clean engine render (no grid/reticle/readouts burnt in).
const cleanDiff = await page.evaluate(async () => {
  const s = window.__studio;
  s.store.getState().setValue('overlays.grid', 'thirds');
  s.store.getState().setValue('overlays.focusGuide', true);
  const a = await s.capture(480, 320);
  s.store.getState().setValue('overlays.grid', 'none');
  s.store.getState().setValue('overlays.focusGuide', false);
  await new Promise((r) => setTimeout(r, 400));
  const b = await s.capture(480, 320);
  return a === b ? 0 : 1;
});
check('Captures exclude overlays (identical with grid/focus guide on and off)', cleanDiff === 0);

// ---- Per-setting reset
await page.click('[data-testid=tab-effects]');
await page.evaluate(() => window.__studio.store.getState().setValue('effects.exposure', 1.5));
await page.locator('.ctl', { hasText: 'Exposure' }).first().locator('button[title="Reset to default"]').click();
const expo = await page.evaluate(() => window.__studio.store.getState().config.effects.exposure);
check('Individual setting reset button', expo === 0, `exposure=${expo}`);

// ---- Presets: save, reload, load
await page.evaluate(() => window.__studio.applyRecipe('noir'));
await page.click('[data-testid=ltab-presets]');
await page.fill('input[placeholder="Preset name"]', 'My noir');
await page.click('[data-testid=save-preset]');
await page.evaluate(() => window.__studio.store.getState().resetAll());
await page.reload();
await ready();
await page.click('[data-testid=ltab-presets]');
const listed = await page.locator('.preset-list li', { hasText: 'My noir' }).count();
check('Preset persisted in localStorage across reload', listed === 1);
await page.locator('.preset-list li', { hasText: 'My noir' }).getByRole('button', { name: 'Load' }).click();
const sat = await page.evaluate(() => window.__studio.store.getState().config.effects.saturation);
check('Preset loads its settings back', sat === 0, `saturation=${sat}`);

// ---- Session autosave survives reload (without ?fresh)
await page.evaluate(() => window.__studio.store.getState().setValue('camera.focalLength', 135));
await page.waitForTimeout(800);
await page.goto(URL);
await ready();
const fl = await page.evaluate(() => window.__studio.store.getState().config.camera.focalLength);
check('Working session restored after reload', fl === 135, `focalLength=${fl}`);

// ---- JSON export / import
await page.click('[data-testid=ltab-presets]');
const [jdl] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=export-json]')]);
const jsonPath = 'test-output/e2e-settings.json';
await jdl.saveAs(jsonPath);
const exported = JSON.parse(readFileSync(jsonPath, 'utf8'));
check('JSON export contains the config', exported.camera?.focalLength === 135 && Array.isArray(exported.lights));
exported.camera.focalLength = 9999; // out of range -> must clamp to 400
exported.effects.grain = 0.42;
exported.bogus = { evil: true };
writeFileSync('test-output/e2e-import.json', JSON.stringify(exported));
await page.evaluate(() => window.__studio.store.getState().resetAll());
await page.setInputFiles('input[type=file][accept="application/json,.json"]', 'test-output/e2e-import.json');
await page.waitForTimeout(500);
const imported = await page.evaluate(() => {
  const c = window.__studio.store.getState().config;
  return { fl: c.camera.focalLength, grain: c.effects.grain, bogus: 'bogus' in c };
});
check('JSON import applies values', imported.grain === 0.42);
check('JSON import clamps invalid values', imported.fl === 400, `focalLength=${imported.fl}`);
check('JSON import drops unknown keys', imported.bogus === false);

// ---- Reset entire scene
await page.click('[data-testid=reset-all]');
const after = await page.evaluate(() => window.__studio.store.getState().config.camera.focalLength);
check('Reset entire scene', after === 85, `focalLength=${after}`);

// ---- GLB import: build a real GLB in the page, upload it through the file picker
const glb = await page.evaluate(async () => {
  const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('/node_modules/three/build/three.module.js'));
  const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
  const scene = new THREE.Scene();
  const m = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 64, 12), new THREE.MeshStandardMaterial({ color: '#33aa55', roughness: 0.3 }));
  scene.add(m);
  const buf = await new GLTFExporter().parseAsync(scene, { binary: true });
  return Array.from(new Uint8Array(buf));
});
await page.click('[data-testid=ltab-scene]');
const before = await page.evaluate(() => window.__studio.capture(360, 240));
await page.setInputFiles('input[type=file][accept=".glb,.gltf,model/gltf-binary"]', { name: 'knot.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(glb) });
await page.waitForTimeout(3000);
const glbState = await page.evaluate(async () => {
  const s = window.__studio;
  const after = await s.capture(360, 240);
  return { subject: s.store.getState().config.subject.id, name: s.store.getState().ui.importedModelName, after };
});
check('GLB import switches subject and renders it', glbState.subject === 'imported' && glbState.name === 'knot.glb' && glbState.after !== before);
writeFileSync('test-output/e2e-glb.png', Buffer.from(glbState.after.split(',')[1], 'base64'));

check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
