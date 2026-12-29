// AvioWeave Materials catalog: every preset as a small rendered tile per group, three lighting presets, and a live
// view of the selected material with its preset params and code to copy. Test API: window.catalog.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  VERSION, PRESETS, GROUPS, createMaterial, createLighting, applyLighting, LIGHTING_PRESETS,
  holidaySpiral, createSurface, surfaceGlints,
} from '../src/index.js';

const $ = (s) => document.querySelector(s);
const GROUP_INFO = {
  core: 'Shader building blocks, shown applied',
  surfaces: 'PBR presets',
  emissive: 'Lights and glows',
  effects: 'Water, sparkle, snow, outlines',
};
const TILE_PX = 192;
const errors = [];
const results = {};
let lighting = 'day';
let selected = null;

$('#version').textContent = 'v' + VERSION;

function hasWebGL2() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }
if (!hasWebGL2()) { $('.nogl').hidden = false; $('main').hidden = true; throw new Error('no WebGL 2'); }

// ------------------------------------------------------------------ renderers
function makeRenderer(canvas, w, h) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
  r.setPixelRatio(1); r.setSize(w, h, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.debug.checkShaderErrors = true;
  r.debug.onShaderError = (gl, program, vs, fs) => {
    const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n');
    const msg = `shader error in ${r.__current || '?'}: ${log.slice(0, 600)}`;
    errors.push(msg); console.error(msg);
  };
  return r;
}
const thumbCanvas = document.createElement('canvas');
const thumbR = makeRenderer(thumbCanvas, TILE_PX, TILE_PX);
const view = $('#view');
const viewR = makeRenderer(view, 720, 600);

// ------------------------------------------------------------------ demo shapes
function fitCamera(camera, object, { elevation = 0.35, azimuth = 0.6, margin = 1.25 } = {}) {
  const box = new THREE.Box3().setFromObject(object, true), sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(sphere.radius, 0.01), d = (r * margin) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation)).multiplyScalar(d).add(sphere.center);
  camera.near = d / 50; camera.far = d * 10; camera.updateProjectionMatrix();
  camera.lookAt(sphere.center);
  return sphere.center;
}

const floorMat = () => createSurface({ color: '#1b2438', roughness: 0.95 });

/** World direction TO the sun of a lighting rig (fixed in the world, never tied to the camera). */
const sunDirection = (L) => L.sun.position.clone().sub(L.sun.target.position).normalize();

/** Build the object that shows a preset: { object, animate(t, camera), camera opts }. */
function buildShape(preset, material, L) {
  const shape = preset.demo?.shape || 'sphere', g = new THREE.Group();
  const animate = [];
  const t = (fn) => animate.push(fn);
  switch (shape) {
    case 'box': g.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), material)); break;
    case 'plane': {
      if (preset.id.startsWith('marking')) {
        const pave = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), createMaterial('asphalt', { repeat: [2, 2] }));
        pave.rotation.x = -Math.PI / 2; g.add(pave);
        for (const z of [-0.9, 0.4]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 1.1), material); s.rotation.x = -Math.PI / 2; s.position.set(0, 0.002, z); g.add(s); }
        return { object: g, cam: { elevation: 0.75, margin: 0.95 } };
      }
      const geo = new THREE.PlaneGeometry(3, 3);
      if (preset.id === 'water') {
        const bed = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), createSurface({ color: '#3d3526', roughness: 1 }));
        bed.rotation.x = -Math.PI / 2; bed.position.y = -0.25; g.add(bed);
        const w = new THREE.Mesh(geo, material); w.rotation.x = -Math.PI / 2; g.add(w);
        t((s) => { material.userData.water.awTime.value = s; });
        return { object: g, animate, cam: { elevation: 0.55, margin: 0.95 } };
      }
      const m = new THREE.Mesh(geo, material); m.rotation.x = -Math.PI / 2; g.add(m);
      return { object: g, cam: { elevation: 0.7, margin: 0.95 } };
    }
    case 'disc': {
      const face = new THREE.Mesh(new THREE.CircleGeometry(1, 64), material);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.07, 12, 64), createMaterial('dark-trim'));
      g.add(face, rim);
      return { object: g, cam: { elevation: 0.05, azimuth: 0.15, margin: 1.15 } };
    }
    case 'sprite': {
      const s = new THREE.Sprite(material); s.scale.setScalar(preset.params.size || 1.5); g.add(s);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), createMaterial('lamp-warm')); g.add(core);
      return { object: g, animate, cam: { elevation: 0, azimuth: 0, margin: 1.3 } };
    }
    case 'glints': {
      // flecks pinned to the ball (children of the mesh), lit by the fixed world sun: orbit and they move with the
      // surface, and the ones that flash follow the sun's mirror point the way the real highlight does
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.8, 64, 40), createMaterial('paint-metallic', { color: '#a9b1bd' }));
      g.add(ball);
      const glints = surfaceGlints(ball, { material, count: 900, seed: 11, size: 0.3, sharpness: 30, tilt: 0.2 });
      const sun = sunDirection(L);
      t((sec, camera) => { if (camera) glints.update(camera, sun); });
      return { object: g, animate, glints, ball, sun, cam: { elevation: 0.3, azimuth: 0.6, margin: 1.0 } };
    }
    case 'points': {
      const pos = [];
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) pos.push((i - 3) * 0.45, 0.02, (j - 1.5) * 0.9);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4), floorMat()); ground.rotation.x = -Math.PI / 2;
      g.add(ground, new THREE.Points(geo, material));
      return { object: g, cam: { elevation: 0.5, margin: 0.85 } };
    }
    case 'pool': {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), floorMat()); floor.rotation.x = -Math.PI / 2;
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), material); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.002;
      g.add(floor, pool);
      return { object: g, cam: { elevation: 0.8, margin: 0.8 } };
    }
    case 'building': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 12), material); b.position.y = 8; g.add(b);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.4, 12.4), createSurface({ color: '#5a5652', roughness: 0.9 })); roof.position.y = 16.2; g.add(roof);
      return { object: g, cam: { elevation: 0.15, margin: 1.05 } };
    }
    case 'spiral': {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2, 24), createSurface({ color: '#1f3a24', roughness: 1 })); cone.position.y = 1;
      const pts = new THREE.Points(holidaySpiral({ h: 2, r: 0.85, n: 140, mode: preset.params.mode ?? 1 }), material);
      g.add(cone, pts);
      t((s) => { material.uniforms.uTime.value = s; });
      return { object: g, animate, cam: { elevation: 0.15, margin: 1.05 } };
    }
    case 'glass': {
      // glass reads only against what is behind it: a seat-like painted block inside a bubble canopy
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.6), createMaterial('paint-satin', { color: '#c8202a' }));
      seat.position.y = -0.35;
      const frame = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.04, 10, 64), createMaterial('dark-trim'));
      frame.rotation.x = Math.PI / 2; frame.position.y = -0.02;
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), material);
      g.add(seat, frame, bubble);
      return { object: g, cam: { elevation: 0.3, margin: 1.15 } };
    }
    case 'knot': g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.7, 0.26, 160, 24), material)); break;
    case 'outlined': {
      const geo = new THREE.SphereGeometry(0.9, 48, 32);
      g.add(new THREE.Mesh(geo, createMaterial('paint-satin')), new THREE.Mesh(geo, material));
      break;
    }
    case 'shell': {
      const geo = new THREE.SphereGeometry(1, 48, 32);
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 48, 32), createMaterial('steel')), new THREE.Mesh(geo, material));
      t((s) => { material.uniforms.time.value = s; });
      return { object: g, animate };
    }
    case 'columns': {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), material); ground.rotation.x = -Math.PI / 2; g.add(ground);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        const h = 0.4 + ((i * 7 + j * 3) % 5) * 0.35, b = new THREE.Mesh(new THREE.BoxGeometry(0.4, h, 0.4), material);
        b.position.set((i - 2) * 0.7, h / 2, (j - 1) * 1.1); g.add(b);
      }
      return { object: g, cam: { elevation: 0.3, margin: 0.85 } };
    }
    default: g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), material));
  }
  return { object: g, animate };
}

/** Per-lighting adjustments for materials that react to night. */
function applyNight(material, preset) {
  const n = LIGHTING_PRESETS[lighting].night;
  // the code-drawn environments don't change with the sun: dim reflections with the lighting preset
  if (material.envMap) material.envMapIntensity *= LIGHTING_PRESETS[lighting].envIntensity;
  const patch = material.userData.patch;
  if (preset.factory === 'night-windows' && patch) patch.awNight.value = 0.5 + 0.5 * n;
  if (preset.factory === 'holiday-lights') material.uniforms.uNight.value = n;
}

function makeStage(preset) {
  const scene = new THREE.Scene();
  const L = createLighting(lighting);
  scene.add(L.group);
  scene.background = new THREE.Color(LIGHTING_PRESETS[lighting].background).multiplyScalar(0.55);
  const material = createMaterial(preset.id);
  applyNight(material, preset);
  const shape = buildShape(preset, material, L);
  scene.add(shape.object);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const target = fitCamera(camera, shape.object, shape.cam);
  return { scene, camera, target, material, shape, lights: L };
}

function disposeStage(st) {
  st.scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) m.dispose();
  });
}

// ------------------------------------------------------------------ tiles
const tiles = new Map();
function buildGrid() {
  const root = $('#catalog');
  for (const g of GROUPS) {
    const list = PRESETS.filter((p) => p.group === g);
    if (!list.length) continue;
    const h = document.createElement('h2'); h.innerHTML = `${g} <small>${GROUP_INFO[g]} (${list.length})</small>`; root.append(h);
    const grid = document.createElement('div'); grid.className = 'grid'; root.append(grid);
    for (const p of list) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tile'; b.dataset.id = p.id; b.setAttribute('aria-pressed', 'false');
      const c = document.createElement('canvas'); c.width = c.height = TILE_PX;
      const s = document.createElement('span'); s.textContent = p.name; b.title = p.description;
      b.append(c, s); grid.append(b);
      b.addEventListener('click', () => select(p.id));
      tiles.set(p.id, { button: b, canvas: c });
    }
  }
}

function tileStats(ctx, bg) {
  const d = ctx.getImageData(0, 0, TILE_PX, TILE_PX).data;
  let s = 0, s2 = 0, diff = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) {
    const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    s += l; s2 += l * l; n++;
    if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 24) diff++;
  }
  const mean = s / n, std = Math.sqrt(Math.max(0, s2 / n - mean * mean));
  return { mean: +mean.toFixed(1), std: +std.toFixed(1), covered: +(diff / n).toFixed(3), nonBlank: std > 2 && diff / n > 0.01 };
}

async function renderTiles() {
  for (const p of PRESETS) {
    const st = makeStage(p);
    thumbR.__current = p.id;
    for (const fn of st.shape.animate || []) fn(1.3, st.camera);
    thumbR.toneMappingExposure = LIGHTING_PRESETS[lighting].exposure;
    thumbR.compile(st.scene, st.camera);
    thumbR.render(st.scene, st.camera);
    const tile = tiles.get(p.id), ctx = tile.canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(thumbCanvas, 0, 0);
    const srgb = st.scene.background.getRGB({}, THREE.SRGBColorSpace), bg = [srgb.r, srgb.g, srgb.b].map((v) => Math.round(v * 255));
    results[p.id] = { ...tileStats(ctx, bg), lighting };
    disposeStage(st);
    await new Promise((r) => setTimeout(r, 0));
  }
  thumbR.__current = null;
}

// ------------------------------------------------------------------ detail view
let live = null;
const controls = new OrbitControls(new THREE.PerspectiveCamera(), view);
function setLive(p) {
  if (live) disposeStage(live);
  live = makeStage(p);
  live.camera.aspect = 6 / 5; live.camera.updateProjectionMatrix();
  controls.object = live.camera; controls.target.copy(live.target); controls.update();
  viewR.__current = p.id;
  viewR.toneMappingExposure = LIGHTING_PRESETS[lighting].exposure;
  viewR.compile(live.scene, live.camera);
  for (const fn of live.shape.animate || []) fn((performance.now() - t0) / 1000, live.camera);
  viewR.render(live.scene, live.camera);
}

const SNIPPETS = {
  surface: (p) => `// or build it from params directly:\nimport { createSurface } from '@avioweave/materials/surfaces';\nconst material = createSurface(${JSON.stringify(p.params)});`,
  lamp: (p) => `import { lampMaterial } from '@avioweave/materials/emissive';\nconst lens = lampMaterial(${JSON.stringify(p.params)});`,
  'glow-sprite': (p) => `import { glowSprite } from '@avioweave/materials/emissive';\nconst halo = glowSprite(${JSON.stringify(p.params)});\nlamp.add(halo);`,
  'glow-points': (p) => `import { glowPointsMaterial } from '@avioweave/materials/emissive';\nconst lights = new THREE.Points(positions, glowPointsMaterial(${JSON.stringify(p.params)}));`,
  'light-pool': (p) => `import { lightPoolMaterial } from '@avioweave/materials/emissive';\nconst pool = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), lightPoolMaterial(${JSON.stringify(p.params)}));\npool.rotation.x = -Math.PI / 2;`,
  'instrument-face': () => `import { instrumentBacklight } from '@avioweave/materials/emissive';\nconst backlight = instrumentBacklight(panelMaterial, { color: '#ffe2a8' });\nbacklight.awBacklight.value = dimmer;   // 0 off .. 1 full`,
  'night-windows': () => `import { nightWindows } from '@avioweave/materials/emissive';\nconst windows = nightWindows(wallMaterial, { lit: 0.45, floor: 3.2, bay: 3 });\nwindows.awNight.value = isNight ? 1 : 0;`,
  'holiday-lights': () => `import { holidayLightsGeometry, holidayLightsMaterial } from '@avioweave/materials/emissive';\nconst lights = new THREE.Points(holidayLightsGeometry({ positions, colors, phases, modes }), holidayLightsMaterial());\n// every frame: lights.material.uniforms.uTime.value = seconds;`,
  water: (p) => `import { waterMaterial } from '@avioweave/materials/effects';\nconst water = waterMaterial(${JSON.stringify(p.params)});\n// every frame: water.userData.water.awTime.value = seconds;`,
  glint: () => `import { glintMaterial, surfaceGlints } from '@avioweave/materials/effects';\n// flecks pinned to a mesh (they turn with it), lit by a fixed world light:\nconst glints = surfaceGlints(mesh, { material: glintMaterial(), count: 300 });\n// every frame: glints.update(camera, sunDirection);   // world direction TO the sun\n// or one sparkle at a fixed spot on an object:\nmesh.add(new THREE.Sprite(glintMaterial()));`,
  'snow-cover': () => `import { snowCover } from '@avioweave/materials/effects';\nconst snow = snowCover(terrainMaterial);   // share snow.awSnow across materials\nsnow.awSnow.value = 0.9;`,
  outline: (p) => `import { outlineMaterial } from '@avioweave/materials/effects';\nscene.add(new THREE.Mesh(mesh.geometry, outlineMaterial(${JSON.stringify(p.params)})));`,
  'rim-glow': (p) => `import { rimGlowMaterial } from '@avioweave/materials/effects';\nconst shield = new THREE.Mesh(geometry, rimGlowMaterial(${JSON.stringify(p.params)}));`,
  'dither-fade': () => `import { ditherFade } from '@avioweave/materials/core';\nconst a = ditherFade(nearLevel.material), b = ditherFade(farLevel.material);\na.awFadeOut.value = t; b.awFadeIn.value = 1 - t;   // t 0..1 across the switch`,
  'height-fog': () => `import { heightFog } from '@avioweave/materials/core';\nconst fog = heightFog(material, { density: 0.0035, floorY: 175, scaleHeight: 45 });`,
};

function select(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  selected = id;
  for (const [k, t] of tiles) t.button.setAttribute('aria-pressed', String(k === id));
  $('#d-name').textContent = p.name;
  $('#d-meta').textContent = `${p.group} · ${p.id} · ${p.tags.join(', ')}`;
  $('#d-desc').textContent = p.description;
  const extra = p.factory === 'surface' && JSON.stringify(p.params).length > 260 ? '' : '\n\n' + (SNIPPETS[p.factory]?.(p) || '');
  $('#d-code').textContent = `import { createMaterial } from '@avioweave/materials';\nconst material = createMaterial('${p.id}');${extra}`;
  $('#d-params').textContent = JSON.stringify({ id: p.id, name: p.name, group: p.group, factory: p.factory, params: p.params, tags: p.tags }, null, 2);
  const ul = $('#d-sources'); ul.replaceChildren(...p.sources.map((s) => { const li = document.createElement('li'); li.textContent = s; return li; }));
  setLive(p);
  if (history.replaceState) history.replaceState(null, '', '#' + id);
}

function copy(id, btn) {
  const text = $(id).textContent;
  const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy'; }, 1200); };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => {});
  else { const r = document.createRange(); r.selectNodeContents($(id)); getSelection().removeAllRanges(); getSelection().addRange(r); done(); }
}
$('#copy-code').addEventListener('click', (e) => copy('#d-code', e.currentTarget));
$('#copy-params').addEventListener('click', (e) => copy('#d-params', e.currentTarget));

// ------------------------------------------------------------------ lighting
let busy = Promise.resolve();
function setLighting(name) {
  lighting = name;
  for (const b of document.querySelectorAll('.lighting button')) b.setAttribute('aria-pressed', String(b.dataset.light === name));
  busy = busy.then(renderTiles).then(() => { if (selected) select(selected); });
  return busy;
}
for (const b of document.querySelectorAll('.lighting button')) b.addEventListener('click', () => setLighting(b.dataset.light));

// ------------------------------------------------------------------ loop
let paused = false;
const t0 = performance.now();
function frame() {
  if (!paused) requestAnimationFrame(frame);
  if (!live) return;
  const t = (performance.now() - t0) / 1000;
  controls.update();
  for (const fn of live.shape.animate || []) fn(t, live.camera);
  viewR.render(live.scene, live.camera);
}

buildGrid();
const ready = renderTiles().then(() => {
  const first = location.hash.slice(1);
  select(PRESETS.some((p) => p.id === first) ? first : 'paint-gloss');
  frame();
  document.body.classList.add('ready');
});

window.catalog = {
  ready, errors, results, PRESETS,
  select, setLighting,
  /** pause the live view and draw one frame at time t (tests) */
  pause() { paused = true; },
  drawAt(t) { if (!live) return; for (const fn of live.shape.animate || []) fn(t, live.camera); viewR.render(live.scene, live.camera); },
  /** orbit the live camera around its target by deg (azimuth, like dragging the view) and redraw at time t */
  orbit(deg, t = 1.3) {
    if (!live) return;
    const off = live.camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));
    live.camera.position.copy(controls.target).add(off); live.camera.lookAt(controls.target); controls.update();
    this.drawAt(t);
  },
  /** turn the live object itself about world Y by deg and redraw at time t */
  turn(deg, t = 1.3) { if (!live) return; live.shape.object.rotation.y += THREE.MathUtils.degToRad(deg); live.shape.object.updateMatrixWorld(true); this.drawAt(t); },
  /** show or hide the glint flecks of the live view (tests measure the material's own highlight without them) */
  showGlints(on = true) { if (live?.shape.glints) live.shape.glints.group.visible = on; },
  /** glint state of the live view (glint preset): sun, camera, and per fleck its object-space anchor, world and
   * screen position, world normal and strength */
  glints() {
    const s = live?.shape; if (!s?.glints) return null;
    const cam = live.camera, w = view.width, h = view.height;
    s.ball.updateMatrixWorld(true);
    const nm = new THREE.Matrix3().getNormalMatrix(s.ball.matrixWorld);
    const flecks = s.glints.flecks.map((f) => {
      const world = f.sprite.getWorldPosition(new THREE.Vector3()), ndc = world.clone().project(cam);
      return { anchor: f.position.toArray(), world: world.toArray(), normal: f.normal.clone().applyMatrix3(nm).normalize().toArray(),
        screen: [(ndc.x + 1) / 2 * w, (1 - ndc.y) / 2 * h], strength: f.strength || 0, visible: f.sprite.visible, parentIsBall: f.sprite.parent.parent === s.ball };
    });
    const c = cam.getWorldPosition(new THREE.Vector3()), center = s.ball.getWorldPosition(new THREE.Vector3());
    const project = (v) => { const p = new THREE.Vector3(...v).project(cam); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; };
    return { sun: s.sun.toArray(), sharpness: s.glints.sharpness, camera: c.toArray(), center: center.toArray(), radius: 0.8, size: [w, h], flecks,
      ballMatrix: s.ball.matrixWorld.toArray(), centerScreen: project(center.toArray()) };
  },
  get selected() { return selected; },
  get lighting() { return lighting; },
};