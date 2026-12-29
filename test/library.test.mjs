// Unit tests (node, no browser): every preset builds, builds the same twice, patches land on three's real shader
// source, the generated preset files are current, no globals, GLSL portability rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import * as M from '../src/index.js';
import { collect, render } from '../scripts/build-presets.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
}
const srcFiles = walk(join(root, 'src')).filter((f) => f.endsWith('.js'));

/** A stable fingerprint of a material: its JSON (minus uuids) plus the bytes of every data texture it uses. */
function fingerprint(m) {
  const h = createHash('sha256');
  const json = JSON.stringify(m.toJSON(), (k, v) => (k === 'uuid' || k === 'textures' || k === 'images' || k === 'metadata' ? undefined : v));
  h.update(json.replace(/"[0-9A-F-]{36}"/gi, '"id"'));
  for (const k of Object.keys(m)) { const t = m[k]; if (t?.isDataTexture) h.update(Buffer.from(t.image.data.buffer)); }
  if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isDataTexture) h.update(Buffer.from(u.value.image.data.buffer));
  return h.digest('hex');
}

test('VERSION matches package.json and package stays unpublished', () => {
  assert.equal(M.VERSION, pkg.version);
  assert.equal(pkg.private, true);
  assert.match(pkg.peerDependencies.three, /^>=0\.170\.0$/);
});

test('generated presets.js and catalog.json are up to date', () => {
  const { js, json } = render(collect());
  assert.equal(readFileSync(join(root, 'src', 'presets.js'), 'utf8'), js, 'run npm run presets');
  assert.equal(readFileSync(join(root, 'presets', 'catalog.json'), 'utf8'), json, 'run npm run presets');
});

test('every preset has the catalog fields', () => {
  const ids = new Set();
  for (const p of M.PRESETS) {
    assert.match(p.id, /^[a-z0-9-]+$/); assert.ok(!ids.has(p.id), `duplicate ${p.id}`); ids.add(p.id);
    for (const k of ['name', 'group', 'factory', 'description']) assert.equal(typeof p[k], 'string', `${p.id}.${k}`);
    assert.ok(M.GROUPS.includes(p.group), `${p.id} group`);
    assert.ok(p.factory in M.FACTORIES, `${p.id} factory ${p.factory}`);
    assert.ok(Array.isArray(p.tags) && p.tags.length >= 2, `${p.id} tags`);
    assert.ok(Array.isArray(p.sources) && p.sources.length >= 1, `${p.id} sources`);
    assert.ok(p.params && typeof p.params === 'object', `${p.id} params`);
    assert.ok(p.demo?.shape, `${p.id} demo shape`);
    const file = join(root, 'presets', p.group, p.id + '.json');
    assert.ok(statSync(file).isFile(), `${file}`);
  }
  assert.ok(M.PRESETS.length >= 40);
});

test('every preset builds a three.js material, and builds the same twice', () => {
  for (const p of M.PRESETS) {
    const a = M.createMaterial(p.id), b = M.createMaterial(p.id);
    assert.ok(a.isMaterial, p.id);
    assert.equal(a.userData.preset, p.id);
    assert.equal(fingerprint(a), fingerprint(b), `${p.id} is not deterministic`);
    a.dispose(); b.dispose();
  }
});

test('procedural textures are byte-identical after the cache is cleared', () => {
  const grab = () => [M.asphaltMaps(), M.concreteMaps(), M.brickMaps(), M.woodMaps(), M.weaveMaps()]
    .flatMap((s) => Object.values(s)).map((t) => createHash('sha256').update(Buffer.from(t.image.data.buffer)).digest('hex'))
    .concat([M.grainNormalMap(), M.fineNormalMap(), M.brushedNormalMap(), M.dialTexture(), M.glowTexture('soft'), M.glintTexture(), M.studioEnvironment()]
      .map((t) => createHash('sha256').update(Buffer.from(t.image.data.buffer)).digest('hex')));
  const first = grab();
  M.disposeSharedTextures();
  assert.equal(M.sharedTextureCount(), 0);
  assert.deepEqual(grab(), first);
});

test('overrides change params without touching the preset', () => {
  const red = M.createMaterial('paint-gloss', { color: '#c8202a', roughness: 0.3 });
  assert.equal(red.color.getHexString(THREE.SRGBColorSpace), 'c8202a');
  assert.equal(red.roughness, 0.3);
  assert.equal(M.getPreset('paint-gloss').params.color, '#f2f2ee');
  const w = M.createMaterial('night-windows', { base: { color: '#ff0000' }, lit: 0.9 });
  assert.equal(w.userData.patch.awWinLit.value, 0.9);
  assert.equal(w.color.getHexString(THREE.SRGBColorSpace), 'ff0000');
  assert.equal(w.roughness, 0.9, 'base params merge, not replace');
  assert.throws(() => M.createMaterial('no-such-material'), /unknown preset/);
});

test('repeat clones shared textures instead of changing them', () => {
  const a = M.createMaterial('rubber'), b = M.createMaterial('rubber', { repeat: [2, 2] });
  assert.notEqual(a.normalMap, M.fineNormalMap());
  assert.equal(a.normalMap.repeat.x, 6); assert.equal(b.normalMap.repeat.x, 2); assert.equal(M.fineNormalMap().repeat.x, 1);
  assert.equal(a.normalMap.source, M.fineNormalMap().source, 'clones share the image data');
});

test('every patch finds its anchors in three.js ShaderLib (this three version)', () => {
  const patched = [];
  for (const p of M.PRESETS) {
    const m = M.createMaterial(p.id);
    if (!M.patchesOf(m).length) continue;
    const r = M.previewPatch(m, THREE.ShaderLib);
    assert.deepEqual(r.missing, [], `${p.id}: ${r.missing.join(', ')}`);
    patched.push(p.id);
  }
  // and the standalone patches on the material types they document
  for (const [fn, mk] of [[M.snowCover, () => new THREE.MeshLambertMaterial()], [M.nightWindows, () => new THREE.MeshLambertMaterial()],
    [M.heightFog, () => new THREE.MeshLambertMaterial()], [M.heightFog, () => new THREE.MeshBasicMaterial()], [M.ditherFade, () => new THREE.MeshBasicMaterial()],
    [M.stochasticTiling, () => new THREE.MeshLambertMaterial()], [M.instrumentBacklight, () => new THREE.MeshLambertMaterial()]]) {
    const m = mk(); fn(m);
    assert.deepEqual(M.previewPatch(m, THREE.ShaderLib).missing, [], `${fn.name} on ${m.type}`);
  }
  assert.ok(patched.length >= 8, patched.join(','));
});

test('patchMaterial chains hooks, extends the cache key and is idempotent', () => {
  const m = new THREE.MeshStandardMaterial();
  let firstRan = 0;
  m.onBeforeCompile = () => { firstRan++; };
  m.customProgramCacheKey = () => 'app';
  M.patchMaterial(m, { key: 'one', fragmentPars: 'uniform float one;' });
  M.patchMaterial(m, { key: 'two', fragmentPars: 'uniform float two;' });
  M.patchMaterial(m, { key: 'one', fragmentPars: 'uniform float again;' });
  assert.deepEqual(M.patchesOf(m), ['one', 'two']);
  assert.equal(m.customProgramCacheKey(), 'app|aw:one|aw:two');
  const r = M.previewPatch(m, THREE.ShaderLib);
  assert.equal(firstRan, 1);
  assert.match(r.fragmentShader, /uniform float one;/); assert.match(r.fragmentShader, /uniform float two;/);
  assert.doesNotMatch(r.fragmentShader, /again/);
  const bad = M.patchMaterial(new THREE.MeshBasicMaterial(), { key: 'x', fragment: { no_such_chunk: 'x' } });
  assert.deepEqual(M.previewPatch(bad, THREE.ShaderLib).missing, ['x:fragment:#include <no_such_chunk>']);
});

test('glsl() resolves dependencies once, in order', () => {
  const s = M.glsl(M.NOISE_GLSL, M.DITHER_GLSL, M.HASH_GLSL);
  assert.equal(s.split('float awHash12').length - 1, 1);
  assert.ok(s.indexOf('awHash12(vec2 p)') < s.indexOf('awValueNoise2(vec2 p)'));
});

test('no globals: library code never touches window, document, storage, location or three.js global chunks', () => {
  for (const f of srcFiles) {
    const s = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
    for (const bad of [/\bwindow\./, /\bdocument\./, /localStorage/, /\blocation\./, /ShaderChunk\.\w+\s*=/, /globalThis\./]) assert.doesNotMatch(s, bad, `${f}: ${bad}`);
  }
});

test('GLSL portability: every pow() base is clamped, no derivatives in vertex code', () => {
  const allGlsl = [...Object.values(M.CHUNKS), M.holidayLightsMaterial().vertexShader, M.holidayLightsMaterial().fragmentShader,
    M.rimGlowMaterial().fragmentShader, M.rimGlowMaterial().vertexShader];
  for (const f of srcFiles) for (const m of readFileSync(f, 'utf8').matchAll(/`([^`]*)`/g)) if (/void main|float |vec3 /.test(m[1])) allGlsl.push(m[1]);
  let pows = 0;
  for (const src of allGlsl) {
    for (const m of src.matchAll(/pow\(\s*([^,]+),/g)) {
      const base = m[1]; pows++;
      assert.match(base, /max\(|clamp\(|abs\(|^\s*\(?c \+ 0\.055|^\s*1\.0 - facing|^\s*c$/, `unclamped pow base: pow(${base}, ...)`);
    }
  }
  assert.ok(pows >= 5, `found only ${pows} pow() calls: the scan is broken`);
  for (const m of [M.holidayLightsMaterial(), M.rimGlowMaterial()]) assert.doesNotMatch(m.vertexShader, /dFd[xy]|fwidth/);
});

test('JS noise helpers are seeded and in range', () => {
  const a = M.valueNoise(32, 4, 7), b = M.valueNoise(32, 4, 7), c = M.valueNoise(32, 4, 8);
  assert.deepEqual(a, b); assert.notDeepEqual(a, c);
  assert.ok(a.every((v) => v >= 0 && v <= 1));
  const f = M.fbm(32, { seed: 3 }); assert.ok(f.every((v) => v >= 0 && v <= 1));
  const r = M.mulberry32(42); const x = r(), y = r(); assert.notEqual(x, y); assert.equal(M.mulberry32(42)(), x);
  assert.equal(M.hash32(1, 2, 3), M.hash32(1, 2, 3)); assert.notEqual(M.hash32(1, 2, 3), M.hash32(3, 2, 1));
  // tileable: the first column continues the last
  const n = M.valueNoise(64, 8, 1), dEdge = Math.abs(n[63] - n[0]), dIn = Math.abs(n[1] - n[0]);
  assert.ok(dEdge < 0.2 && dIn < 0.2);
});

test('normalMapFromHeight: flat is straight up, slopes lean away from the rise', () => {
  const flat = M.normalMapFromHeight(new Float32Array(16), 4, 4);
  assert.deepEqual([...flat.slice(0, 4)], [128, 128, 255, 255]);
  const ramp = new Float32Array(16).map((_, i) => (i % 4) * 0.5);
  const n = M.normalMapFromHeight(ramp, 4, 4, { wrap: false });
  assert.ok(n[4 + 0] < 128, 'x leans negative where height rises along +x');
});

test('surfaceGlints: flecks ride on the mesh and flash toward a fixed light, not the camera', () => {
  // a mirror fleck facing up glints only when the eye sits on the light's reflection
  assert.equal(M.glintStrength([0, 1, 0], [0.6, 0.8, 0], [-0.6, 0.8, 0]), 1);
  assert.ok(M.glintStrength([0, 1, 0], [0.6, 0.8, 0], [0.6, 0.8, 0]) < 1e-6);
  assert.equal(M.glintStrength([0, 1, 0], [0, -1, 0], [0, 1, 0]), 0);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshStandardMaterial());
  const g = M.surfaceGlints(mesh, { count: 400, seed: 3 });
  assert.equal(g.group.parent, mesh);
  for (const f of g.flecks) assert.ok(Math.abs(f.position.length() - 1.004) < 1e-3);
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 0, 5); cam.updateMatrixWorld();
  const sun = new THREE.Vector3(1, 1, 1).normalize();
  const lit = (gl) => gl.flecks.filter((f) => f.sprite.visible).map((f) => f.position.toArray().join());
  g.update(cam, sun); const a = lit(g);
  assert.ok(a.length > 0);
  // the lit flecks sit near the sun's mirror point: normal ~ half vector of sun and eye
  const H = sun.clone().add(new THREE.Vector3(0, 0, 1)).normalize();
  for (const f of g.flecks.filter((x) => x.sprite.visible)) assert.ok(f.position.clone().normalize().dot(H) > 0.85);
  // turning the mesh carries every fleck along (same anchors) and changes which ones flash
  mesh.rotation.y = 0.7; mesh.updateMatrixWorld(); g.update(cam, sun);
  assert.notDeepEqual(lit(g), a);
  assert.deepEqual(M.surfaceGlints(new THREE.Mesh(mesh.geometry), { count: 400, seed: 3 }).flecks.map((f) => f.position.toArray()), g.flecks.map((f) => f.position.toArray()));
});

test('lighting presets apply', () => {
  const L = M.createLighting('night');
  assert.equal(L.preset, 'night');
  M.applyLighting(L, 'day');
  assert.equal(L.sun.intensity, M.LIGHTING_PRESETS.day.sunIntensity);
  assert.throws(() => M.applyLighting(L, 'noon'));
});

test('group entry points export their pieces', async () => {
  const core = await import('../src/core/index.js'), surfaces = await import('../src/surfaces/index.js');
  const emissive = await import('../src/emissive/index.js'), effects = await import('../src/effects/index.js'), textures = await import('../src/textures/index.js');
  assert.equal(typeof core.patchMaterial, 'function'); assert.equal(typeof surfaces.createSurface, 'function');
  assert.equal(typeof emissive.nightWindows, 'function'); assert.equal(typeof effects.waterMaterial, 'function');
  assert.equal(typeof textures.glowTexture, 'function');
  for (const [k, v] of Object.entries(pkg.exports)) if (v.endsWith('.js')) await import(join(root, v));
});
