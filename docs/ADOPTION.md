# Adoption plan (per source repo)

Which local material each repo can replace with an `@avioweave/materials` export, and what should change on screen.
Adoption itself is a later task per repo (this release edits no other repo). Install with
`npm install github:avioweave/materials#v0.1.0` (the package is not on npm), or vendor `src/` the way the device demos
vendor the hangar. Every swap below should land with a before/after screenshot at the same camera, and the repo's own
browser test.

"Expected diff" is what a reviewer should see. "None" means the preset carries the repo's own values.

## sim

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `web/js/weather.js` global `THREE.ShaderChunk.fog_*` replacement | `heightFog(material, { density, floorY: 175, scaleHeight: 45, haze: 6e-10 })` on terrain, buildings, roads, trees; drop the global edit | Same fog curve (identical closed form). Fog color now comes from the patch uniform instead of `scene.fog.color`: wire the time-of-day color into `awFogColor`. Sprites and ShaderMaterials no longer get fog for free; check gas glows and holiday lights (they set `fog: false` already). |
| `weather.js` `patchSnowMaterial` + `snowU` | `snowCover(mat, { uniforms: sharedSnow })` with one shared uniforms object | None (same slope band and 0.85 mix); snow color becomes a uniform (`0xe6edf9`, was `vec3(0.9, 0.93, 0.98)`, the same color). |
| `weather.js` `flakeTexture()` | `glowTexture('flake', 32)` | None. |
| `features.js` BuildingLayer lit windows | `nightWindows(this.mat, { lit: 0.4 })`; `setNight` sets `awNight.value` | Different lit pattern (sine-free hash picks other windows); the unlit window glass darkens slightly at night (new); instanced buildings now work. |
| `features.js` water Phong, `vehicles.js` river ribbon, `boats/steamboat.js` water | `waterMaterial({ color: 0x2f5f74 })`, advance `userData.water.awTime` in the frame loop | Water moves (ripples) and reflects the sky env instead of a Phong highlight; slightly darker at grazing angles. Keep the existing polygonOffset values on the ribbons. |
| `models/gold-toilet.js` `goldEnvMap`, `glintTexture`, gold material | `skyEnvironment()`, `glintTexture()` / `glintMaterial()`, `createMaterial('gold')` | None with `skyEnvironment({ W: 32, H: 16 })` (the same gradient, within 1/255: ours rounds where the toilet truncated); the 64 x 32 default is a touch smoother. Same glint. Keep the toilet's vertex colors (`createMaterial('gold', { vertexColors: true, color: '#ffffff' })`). |
| `objects.js` / `gas.js` / `plane-v2.js` / `parade-floats.js` / `holiday-star.js` / `santa.js` glow canvases | `glowTexture('lamp' / 'pinpoint' / 'soft' / 'halo')`, `glowPointsMaterial`, `glowSpriteMaterial` | None to the eye (same stop lists; pure-JS bytes instead of canvas, so they also build in workers). |
| `objects.js` lens / red / redOff basic materials, santa lamps | `lampMaterial({ color: 'red' \| 'warm' })`, `LIGHT_COLORS.redOff` | None. |
| `gas.js` canopy light pool | `lightPoolMaterial({ color: 'cool' })` | None. |
| `web/js/trees/*` (old trees copy) | the trees repo (its own adoption plan, `docs/SIM-WIRING.md`) | n/a here. |

## hangar

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `common/surface-detail.js` `FINISHES`, `PART_FINISH`, `CLEARCOAT` | read values from the presets (`getPreset('chrome').params` ...) or keep the table and test it equals the presets | None (presets carry these values). |
| `common/surface-detail.js` `environmentTexture()` | `studioEnvironment()` | None (identical bytes). |
| `surface-detail.js` packField's height-to-normal and `skein/textures.js` `normalsFromHeight` | `normalMapFromHeight(h, W, H, { strength })` / `{ metersX, metersY, float: true }` | None (same differences; check packField's `normalScale * 0.5` maps to `strength`). |
| `models/needle/textures.js` `glowTexture`, `beamTexture`, `glowSprite` | `glowTexture('soft')`, `beamTexture()`, `glowSprite()` | None. |
| glass in needle / whorl / spindle / doily / darner builds | `createMaterial('glass-canopy', { opacity: D.glassOpacity, color })`, `glass-tinted` at opaque levels | None at the same color/opacity; each model keeps its own tint and per-level opacity as overrides. |
| `models/doily/build.js` CLOAK_FRAG | `rimGlowMaterial({ color, power: 2.2, bands: 1 })` (+ keep the glitch stripe locally) | Cloak bands match; the glitch stripe stays a local addition. |
| `models/skein/textures.js` `nomexTile` | `weaveMaps()` | Thread count 32 vs 64 per tile: set `threads: 64` to match. |
| `common/livery-design.js` addLiveryShader | (not this library) the liveries repo's `createLiveryMaterial` | n/a. |

## trees

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `src/render.js` `DITHER_GLSL` / `treeDither` | `DITHER_GLSL` (`awIgn`, `awDitherKeep`) | None (same interleaved gradient noise constants). |
| `src/simple.js` `BARE_HASH` / `bareThreshold` | `awHashedAlpha(uv, vec2(512.0), seed)` | None (same Hoskins hash and mip logic). |
| `src/simple.js` `NOISE` (sine hash) | `awIgn` or `awHash12` | Different speckle pattern in the leaf-cover dither, same density. |
| `src/lights.js` HolidayLights material + glow | `holidayLightsMaterial()` + `holidayLightsGeometry()` | Twinkle timing pattern differs (sine-free hash), same rates and colors. |
| two-sided leaf lighting, translucency, wind | stay in trees until it settles; then move to `vegetation/` | n/a in v0.1.0. |

## cockpit

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `src/three/part-kit.js` `valueNoise`, `normalMapFrom`, `dataTexture`, `surfaceNormals` | `valueNoise`, `normalMapFromHeight` (strength x2: ours halves the central difference), `dataTexture`, `grainNormalMap()`, `fineNormalMap()` | Grain pattern differs (different lattice hash), same scale and strength. The cockpit passes THREE in; the library imports `three`, so this needs the cockpit to depend on three directly or keep its local copy. |
| part materials in yoke / plunger / flap-control / trim-wheel / rudder-pedals | `chrome`, `steel`, `rubber`, `plastic-grain`, `plastic-gloss-knob`, `painted-metal`, `plastic-satin` with color overrides | Near none: values within 0.05 roughness of the current ones; chrome and steel get the studio env (brighter highlights, as the hangar). |
| `demo/scene3d.js` runway canvas, water, contact shadow | `asphalt` + `marking-white`, `waterMaterial()`, `glowTexture('shadow')` | Runway gets aggregate texture instead of flat gray; water ripples. |
| `demo/yoke3d.js` face / dark / glass | `cockpit-panel`, `dark-trim`, `glass-tinted` | Panel gets a fine crinkle normal. |

## ground-school

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `src/lib/plane3d.js`, `saucer3d.js` `lineMat` outlines | `outlineMaterial({ color: ACCENT, width })` (+ the existing clipping planes as material props) | None. |
| `plane3d.js` PANEL_GRAY panel, runway pave + dashes | `cockpit-panel`, `asphalt`, `marking-white` | Panel gets a fine crinkle normal; runway gets texture. |

## yoke, throttle-quadrant, switch-panel (device demos)

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `demo/scene3d.js` light pool canvas + additive pool material | `lightPoolMaterial({ color, opacity })` | None (same stops, same blending; polygonOffset units -4 added). |
| landing / taxi lamp colors | `LIGHT_COLORS.landing`, `LIGHT_COLORS.taxi` | None. |

## rudder-pedals, hotas

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `demo/scene3d.js` contact shadow canvas | `glowTexture('shadow')` on the same MeshBasicMaterial | Slightly softer edge (stop list from the three demos merged). |
| rudder-pedals brake ring 0xff2a1a | `lampMaterial({ color: 'red' })` with its opacity animation | None. |

## liveries

| Local | Replace with | Expected diff |
| --- | --- | --- |
| `demo/preview.js` dark / glass materials | `dark-trim` (`#2a2f36` override), `glass-tinted` | Glass a touch darker and glossier. |
| `src/material.js` | stays (owns the livery format) | n/a. |

## instrument-panel, cockpit-designer

| Local | Replace with | Expected diff |
| --- | --- | --- |
| instrument-panel `demo/world.js` runway + dashes | `asphalt`, `marking-white` | Textured runway instead of flat. |
| cockpit-designer `app/preview3d.js` panel material | `cockpit-panel` with the layout's color | Fine crinkle normal. |

## people, terrain, the rest

people's shader patches (skin hiding, clothing inflate, face blush) are character-specific and stay. terrain, knob,
power-levers, multi-panel, radio-panel, radio-chatter and usb-tester have no three.js materials.

## Private repos (when they go public)

- avioweave-buildings: adopt `patchMaterial` for its building shader (chained, keyed), `nightWindows` only if its
  schedule moves into the library; offer its siding / roofing layers as surfaces presets.
- avioweave-decals: `marking-white` / `marking-yellow` presets vs its paint / thermoplastic; its wet / wear modifiers
  are candidates for generic patches.
- avioweave-surfaces: keep its array-texture hex tiling; its `aw*` GLSL names don't clash with ours. When it moves its
  chunks here, merge NOISE (ours: `awValueNoise2/3`, `awFbm2`) and HEIGHT_BLEND (ours: `awHeightBlend`, `awHeightBlend3`).
