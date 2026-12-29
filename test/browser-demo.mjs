// Headless browser check of the catalog: every preset renders a non-blank tile under day, sunset and night lighting,
// no shader compile errors, no console errors; screenshots of each lighting and a few detail views.
//   node test/browser-demo.mjs <url of the repo root or docs/> <outdir> [--gpu]
// Needs Playwright (NODE_PATH or a local install), e.g.
//   NODE_PATH=/home/ai/dev/anywhere-store/node_modules node test/browser-demo.mjs http://127.0.0.1:18761/docs/ test/out
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.NODE_PATH ? require.resolve('playwright', { paths: [process.env.NODE_PATH] }) : 'playwright');
const [url = 'http://127.0.0.1:18761/docs/', out = 'test/out'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const gpu = process.argv.includes('--gpu');
mkdirSync(out, { recursive: true });

const args = gpu ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));

const t0 = Date.now();
await page.goto(url.endsWith('/') || url.endsWith('.html') ? url : url + '/');
await page.waitForFunction(() => window.catalog, null, { timeout: 60000 });
await page.evaluate(() => window.catalog.ready);
await page.evaluate(() => window.catalog.pause());
const renderer = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
});
const report = { url, renderer, lightings: {}, errors: [], consoleErrors };
let failures = 0;
for (const light of ['day', 'sunset', 'night']) {
  if (light !== 'day') await page.evaluate((l) => window.catalog.setLighting(l), light);
  const r = await page.evaluate(() => JSON.parse(JSON.stringify(window.catalog.results)));
  const ids = await page.evaluate(() => window.catalog.PRESETS.map((p) => p.id));
  const bad = ids.filter((id) => !r[id]?.nonBlank || r[id].lighting !== light);
  report.lightings[light] = { count: ids.length, blank: bad, results: r };
  if (bad.length) { failures += bad.length; console.log(`${light}: BLANK tiles: ${bad.join(', ')}`); }
  else console.log(`${light}: ${ids.length}/${ids.length} tiles non-blank`);
  await page.screenshot({ path: join(out, `catalog-${light}.png`), fullPage: true });
}
await page.evaluate(() => window.catalog.setLighting('day'));
for (const id of ['chrome', 'glint', 'brick', 'water', 'holiday-lights', 'night-windows', 'instrument-backlight']) {
  await page.evaluate((i) => { window.catalog.select(i); window.catalog.drawAt(1.7); }, id);
  await page.locator('#detail').screenshot({ path: join(out, `detail-${id}.png`) });
}
report.errors = await page.evaluate(() => window.catalog.errors.slice());
report.seconds = Math.round((Date.now() - t0) / 1000);
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();

const problems = [...report.errors, ...consoleErrors];
console.log(`renderer: ${renderer}`);
console.log(`shader errors: ${report.errors.length}, console errors/warnings: ${consoleErrors.length}, ${report.seconds} s`);
for (const p of problems) console.log('  ' + p.slice(0, 300));
if (failures || problems.length) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
