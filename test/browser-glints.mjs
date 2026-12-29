// Headless check that glints stay on the surface and follow a fixed world light (Lewis: "the glint seems to hover
// over the material when I rotate it"). Orbits the camera and turns the object on the glint demo and asserts:
//  - every fleck is a child of the ball and keeps its object-space anchor (it never slides over the surface);
//  - turning the object moves every fleck in the world by exactly that rotation;
//  - the flecks that flash sit where the FIXED sun's mirror point is (normal close to the half vector of sun and
//    eye), so that point moves across the ball when the camera orbits and stays put when only the object turns;
//  - the material's own brightest highlight (flecks hidden) moves on screen with the orbit like a fixed light's.
// Saves frames to <outdir>/glints-*.png.
//   NODE_PATH=/home/ai/dev/anywhere-store/node_modules node test/browser-glints.mjs http://127.0.0.1:18761/docs/ test/out [--gpu]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { glintStrength } from '../src/effects/index.js';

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
await page.goto((url.endsWith('/') || url.endsWith('.html') ? url : url + '/') + '#glint');
await page.waitForFunction(() => window.catalog, null, { timeout: 60000 });
await page.evaluate(() => window.catalog.ready);
await page.evaluate(() => { window.catalog.pause(); window.catalog.select('glint'); window.catalog.drawAt(1.3); });

let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failures++; };
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rotY = ([x, y, z], deg) => { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c * x + s * z, y, -s * x + c * z]; };

/** The fixed sun's half vector at the ball center, the lit flecks, and how many flecks disagree with a fixed sun
 * (lit but should be dark, or the reverse) versus a light riding on the camera. */
function analyze(g) {
  const half = (from) => norm(norm(sub(g.camera, from)).map((v, i) => v + g.sun[i]));
  const lit = g.flecks.filter((f) => f.visible);
  const eye = (f) => norm(sub(g.camera, f.world));
  const wrongSun = g.flecks.filter((f) => f.visible !== (glintStrength(f.normal, g.sun, eye(f), g.sharpness) > 0.02)).length;
  const wrongCam = g.flecks.filter((f) => f.visible !== (glintStrength(f.normal, eye(f), eye(f), g.sharpness) > 0.02)).length;
  return { H: half(g.center), lit, wrongSun, wrongCam };
}
const state = () => page.evaluate(() => window.catalog.glints());
/** Brightest spot of the ball itself (flecks hidden): brightness-weighted centroid of the top 0.5% pixels. */
async function highlight() {
  return page.evaluate(() => {
    window.catalog.showGlints(false); window.catalog.drawAt(1.3);
    const v = document.querySelector('#view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
    const x = c.getContext('2d'); x.drawImage(v, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
    const lum = []; for (let i = 0; i < d.length; i += 4) lum.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    const sorted = lum.slice().sort((a, b) => b - a), cut = sorted[Math.floor(lum.length * 0.005)];
    let sx = 0, sy = 0, sw = 0;
    lum.forEach((l, i) => { if (l >= cut) { const w = l - cut + 1; sx += (i % c.width) * w; sy += Math.floor(i / c.width) * w; sw += w; } });
    window.catalog.showGlints(true); window.catalog.drawAt(1.3);
    return [sx / sw, sy / sw];
  });
}
const shot = (name) => page.locator('#view').screenshot({ path: join(out, `glints-${name}.png`) });

const g0 = await state();
check(!!g0 && g0.flecks.length > 0, `glint demo exposes ${g0?.flecks.length || 0} flecks`);
check(g0.flecks.every((f) => f.parentIsBall), 'every fleck is a child of the ball (object space, not screen space)');
const a0 = analyze(g0), hl0 = await highlight();
await shot('orbit+0');
check(a0.lit.length >= 4, `${a0.lit.length} flecks lit at the start`);
check(a0.wrongSun === 0 && a0.wrongCam > 0, `the lit flecks are exactly the ones a fixed world sun predicts (camera-locked light would get ${a0.wrongCam} wrong)`);

// ---- orbit the camera 40 deg: anchors fixed, flash point follows the fixed sun across the ball
const ORBIT = 40;
await page.evaluate((d) => window.catalog.orbit(d), ORBIT);
const g1 = await state(), a1 = analyze(g1), hl1 = await highlight();
await shot(`orbit+${ORBIT}`);
check(g1.flecks.every((f, i) => Math.hypot(...sub(f.anchor, g0.flecks[i].anchor)) < 1e-6 && Math.hypot(...sub(f.world, g0.flecks[i].world)) < 1e-5),
  'orbit: every fleck keeps its anchor and world position (glued to the surface)');
check(a1.wrongSun === 0 && a1.wrongCam > 0, `orbit: the lit flecks are exactly the ones a fixed world sun predicts (camera-locked light would get ${a1.wrongCam} wrong)`);
const lit0 = new Set(a0.lit.map((f) => g0.flecks.indexOf(f))), lit1 = new Set(a1.lit.map((f) => g1.flecks.indexOf(f)));
const changed = [...lit1].filter((i) => !lit0.has(i)).length;
check(changed > 0, `orbit: a different set of flecks flashes (${changed} new of ${lit1.size})`);
const hAngle = Math.acos(Math.min(1, dot(a0.H, a1.H))) * 180 / Math.PI;
check(hAngle > ORBIT / 4, `orbit: the sun's mirror point moved across the ball by ${hAngle.toFixed(1)} deg (camera-locked light: 0 deg on the ball)`);
const move = dist2(hl0, hl1);
check(move > 8, `orbit: the material's own highlight moved ${move.toFixed(1)} px on screen`);

// ---- turn the object 40 deg (camera still): flecks turn with it exactly, the flash point stays where the sun puts it
const TURN = 40;
const before = await state();
await page.evaluate((d) => window.catalog.turn(d), TURN);
const g2 = await state(), a2 = analyze(g2);
await shot(`orbit+${ORBIT}-turn+${TURN}`);
const worstRot = Math.max(...g2.flecks.map((f, i) => Math.hypot(...sub(f.world, rotY(before.flecks[i].world, TURN)))));
check(worstRot < 1e-4, `turn: every fleck moved by exactly the object's rotation (worst error ${worstRot.toExponential(1)})`);
check(g2.flecks.every((f, i) => Math.hypot(...sub(f.anchor, before.flecks[i].anchor)) < 1e-6), 'turn: anchors unchanged in object space');
const slid = Math.max(...g2.flecks.map((f, i) => dist2(f.screen, before.flecks[i].screen)));
check(slid > 10, `turn: flecks travel on screen with the surface (up to ${slid.toFixed(0)} px)`);
check(a2.wrongSun === 0 && a2.wrongCam > 0, `turn: the lit flecks are exactly the ones a fixed world sun predicts (camera-locked light would get ${a2.wrongCam} wrong)`);
const lit2 = new Set(a2.lit.map((f) => g2.flecks.indexOf(f)));
check([...lit2].some((i) => !lit1.has(i)), 'turn: the surface moved under the highlight, so other flecks flash now');

// a short orbit sequence for looking at
for (const d of [-60, -40, -20, 0, 20, 40, 60]) {
  await page.evaluate((x) => { window.catalog.select('glint'); window.catalog.orbit(x); }, d);
  await shot(`seq${String(d + 100).padStart(3, '0')}`);
}

const errors = await page.evaluate(() => window.catalog.errors.slice());
await browser.close();
for (const e of [...errors, ...consoleErrors]) { console.log('  ' + e.slice(0, 300)); failures++; }
console.log(failures ? 'FAIL' : 'PASS');
process.exit(failures ? 1 : 0);
