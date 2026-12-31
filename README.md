<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" alt="AvioWeave"></a>

# AvioWeave Materials

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


Shared three.js materials and shader chunks for the AvioWeave family: GLSL building blocks, PBR surface presets,
lights and glows, and a few effects, each with a preset JSON and a tile in the catalog. Everything here was pulled out
of the family repos after an [audit](docs/AUDIT.md) of every material in them, and only where two repos already
carried a copy or the piece is plainly generic. Every texture is drawn in code: the library downloads nothing.

AvioWeave Materials. Part of the AvioWeave family of browser-based flight simulator projects. AvioWeave is a collection
of open-source libraries that connects physical flight simulator hardware to web browsers, enabling cross-platform
cockpit integration without manufacturer-specific desktop software.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/
All AvioWeave libraries: https://github.com/avioweave (site: https://avioweave.github.io/)

**Catalog:** https://avioweave.github.io/materials/ (any browser with WebGL 2): every material as a tile, by group,
under day, sunset or night light. Click one to turn it in a live view and copy its preset and code.

![The catalog under day light: core, surfaces, emissive and effects tiles](docs/screenshots/catalog-day.jpg)

Plain JavaScript modules, no build step. [three.js](https://threejs.org/) is the only dependency (a peer dependency,
`>=0.170.0`; tested with r170 and r187). Same preset + params = the same material and the same texture bytes, every
time. Not published to npm: install from GitHub.

```sh
npm install github:avioweave/materials#v0.1.1
```

## Use

```js
import { createMaterial } from '@avioweave/materials';

const chrome = createMaterial('chrome');
const paint = createMaterial('paint-gloss', { color: '#c8202a' });   // any param can be overridden
const runway = createMaterial('asphalt', { repeat: [8, 120] });

// patches add to the materials you already have (they chain with your own onBeforeCompile)
import { nightWindows } from '@avioweave/materials/emissive';
const windows = nightWindows(buildingMaterial, { lit: 0.45 });
windows.awNight.value = 1;   // at dusk
```

Group entry points pull in less: `@avioweave/materials/core`, `/surfaces`, `/emissive`, `/effects`, `/textures`,
`/lighting`. The preset list for tools and catalogs: `@avioweave/materials/catalog.json`.

## What's in v0.1.1

**core**: GLSL chunks as strings (`aw`-prefixed, combine with `glsl(...)`, which adds dependencies once):
`HASH_GLSL` (sine-free hashes), `NOISE_GLSL` (value noise 2D/3D, fbm), `COLOR_GLSL` (luma, saturation, sRGB, HSV),
`STOCHASTIC_GLSL` (no-repeat hex tiling), `TRIPLANAR_GLSL`, `HEIGHT_BLEND_GLSL`, `DITHER_GLSL` (interleaved gradient
noise, Bayer, LOD cross-fade keep test, hashed alpha), `FOG_GLSL` (exponential height fog, distance haze).
`patchMaterial(material, { key, uniforms, vertexPars, fragmentPars, vertex, fragment })` adds code to built-in
materials safely: it chains earlier hooks, extends the program cache key, is idempotent per key and records any
include it can't find. Ready patches: `heightFog`, `ditherFade`, `stochasticTiling`. Plain-JS helpers: seeded
`hash32`, `mulberry32`, tileable `valueNoise` / `fbm`, `normalMapFromHeight`, `dataTexture`.

**surfaces** (28 presets, `createSurface(params)`): gloss, satin, matte and metallic paint; painted metal; cockpit panel
paint; dark trim; bare aluminum; machined steel; chrome; gold; brass; rubber; satin, grained and gloss-knob plastic;
canopy glass and opaque tinted glass; fabric; ripstop nylon; carbon fiber; fiberglass; wood planks; concrete; asphalt;
brick; white and yellow pavement markings.

**emissive** (9 presets): `lampMaterial` (warm, red, nav green and the family's named `LIGHT_COLORS`),
`glowSprite` / `glowSpriteMaterial`, `glowPointsMaterial`, `lightPoolMaterial`, `instrumentBacklight` (markings glow,
the face stays dark), `nightWindows` (lit windows in world space), `holidayLightsMaterial` (steady / twinkle / chase).

**effects** (5 presets): `waterMaterial` (glossy water with drifting ripples), `glintMaterial` (sparkle sprite), `surfaceGlints` (glint flecks
pinned to a mesh, lit by a fixed world light: they turn with the surface and flash where the light's mirror point is), `snowCover`
(slope-based, any lit material), `outlineMaterial` (inverted hull), `rimGlowMaterial` (fresnel shell).

**textures**: `glowTexture(kind)` with the family's glow stop lists (soft, lamp, pinpoint, halo, pool, flake, shadow),
`beamTexture`, `glintTexture`, `grainNormalMap`, `fineNormalMap`, `brushedNormalMap`, `asphaltMaps`, `concreteMaps`,
`brickMaps`, `woodMaps`, `weaveMaps`, `dialTexture`, `studioEnvironment` and `skyEnvironment` (code-drawn reflection
environments). Shared textures are cached; `disposeSharedTextures()` frees them.

**lighting**: `LIGHTING_PRESETS` day / sunset / night (from the sim and trees), `createLighting`, `applyLighting`.

**vegetation**: not yet. Two-sided leaves, translucency and wind are being restructured in
[AvioWeave Trees](https://github.com/avioweave/trees); they move here when they settle ([note](src/vegetation/README.md)).

## Docs

- [docs/AUDIT.md](docs/AUDIT.md): every material and shader in the family, duplicates, what was shared and why.
- [docs/ADOPTION.md](docs/ADOPTION.md): for each repo, which local material a library export replaces and the expected
  visual difference.
- [CONTRIBUTING.md](CONTRIBUTING.md): when something is useful enough to share (used in 2+ repos or generic, no globals,
  a preset, a demo tile and a test) and the shader rules.
- [docs/CREDITS.md](docs/CREDITS.md): what's vendored (three.js), what's not (no downloaded textures — everything is
  drawn in code), and the research sources behind the GLSL techniques.

## Tests

- `npm test`: every preset builds in node and builds the same twice (texture bytes included); every patch finds its
  anchors in three's ShaderLib; generated preset files are current; no globals; every GLSL `pow()` base clamped.
- `node test/browser-demo.mjs <url>/docs/ test/out [--gpu]` (Playwright): every tile renders non-blank under day,
  sunset and night, no shader compile errors, no console errors or warnings; screenshots of each lighting and seven
  detail views. Passes on SwiftShader and on an NVIDIA GPU (Vulkan), with three r187 and r170.
- `node test/browser-glints.mjs <url>/docs/ test/out [--gpu]`: orbits the camera and turns the object on the glint
  demo; every fleck keeps its object-space anchor, turns exactly with the object, and the lit flecks are the ones a
  fixed world sun predicts (not a camera-locked light); the material's own highlight moves on screen with the orbit.

## License

MIT. Hash functions after Dave Hoskins, "Hash without Sine" (MIT). Stochastic tiling after Heitz & Neyret (2018) and
Deliot & Heitz (2019).
