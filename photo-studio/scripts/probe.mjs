// node scripts/probe.mjs '<json array of {name, patch}>'  -> test-output/probe-<name>.png via in-app capture
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const cases = JSON.parse(process.argv[2]);
const w = Number(process.argv[3] ?? 720);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text()); });
await page.goto(process.env.URL ?? 'http://localhost:5173/');
await page.waitForFunction(() => window.__studio?.engine?.photoCamera, null, { timeout: 30000 });
await page.waitForTimeout(3000);
for (const c of cases) {
  const url = await page.evaluate(async ({ patch, w }) => {
    const s = window.__studio;
    s.store.getState().resetAll();
    if (patch) s.store.getState().patchConfig(patch);
    await new Promise((r) => setTimeout(r, 600));
    return s.capture(w, Math.round(w / 1.5));
  }, { patch: c.patch, w });
  writeFileSync(`test-output/probe-${c.name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log('ok', c.name);
}
await browser.close();
