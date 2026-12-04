// Renders every recipe to test-output/recipe-<id>.png (in-app capture, no UI).
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
mkdirSync('test-output', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto((process.env.URL ?? 'http://localhost:5173/') + '?fresh');
await page.waitForFunction(() => window.__studio?.engine?.photoCamera, null, { timeout: 60000 });
await page.waitForTimeout(2000);
const ids = await page.evaluate(() => window.__studio.recipes.map((r) => r.id));
for (const id of ids) {
  const url = await page.evaluate(async (id) => {
    const s = window.__studio;
    s.applyRecipe(id);
    await new Promise((r) => setTimeout(r, 1500));
    const a = s.store.getState().config.camera.aspect.split(':').map(Number);
    const w = 900;
    const ratio = a[0] / a[1];
    await s.capture(ratio >= 1 ? w : Math.round(w * ratio * 0.75), ratio >= 1 ? Math.round(w / ratio) : Math.round(w * 0.75));
    return s.capture(ratio >= 1 ? w : Math.round(w * ratio * 0.75), ratio >= 1 ? Math.round(w / ratio) : Math.round(w * 0.75));
  }, id);
  writeFileSync(`test-output/recipe-${id}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log('rendered', id);
}
console.log(errs.length ? errs.slice(0, 5) : 'no page errors');
await browser.close();
