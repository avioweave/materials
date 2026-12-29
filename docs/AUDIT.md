# Material and shader audit (AvioWeave, 2026-12-29)

Read-only inventory of every three.js material, shader patch, ShaderMaterial and procedural texture in the public
[avioweave](https://github.com/avioweave) repos, plus a candidates-only note on the private ones. It decided what went
into v0.1.0 of this library; [ADOPTION.md](ADOPTION.md) maps each source back to its library replacement.

## Method

- Shallow clones of all 23 public org repos (`gh repo list avioweave`), heads: .github `4768179`, avioweave.github.io `38b6182`, cockpit `294a998`, cockpit-designer `c3c9c6c`, ground-school `bf0d875`, hangar `1e41b48`, hotas `28da645`, instrument-panel `a6e8c6a`, knob `96db8ec`, liveries `7acb85e`, multi-panel `49abd63`, people `f1b9df7`, power-levers `fd6f6f7`, radio-chatter `40948e9`, radio-panel `abec809`, rudder-pedals `f01ab5b`, sim `2a47419`, switch-panel `7d6cf4e`, terrain `ad52299`, throttle-quadrant `917b85a`, trees `37775ca`, usb-tester `a1d7c4a`, yoke `f5de7af`.
- A scan for `new X.<Material|ShaderMaterial|CanvasTexture|DataTexture>(` and `onBeforeCompile =` in `.js`, `.mjs` and
  `.html`, skipping `node_modules`, vendored copies (`*/vendor/*`: the hangar is vendored into 7 repos, the cockpit into
  2, people into 2) and tests; then reading every shader site and every material cluster by hand.
- Counts are construction sites: a helper such as hangar's `STD()` or the sim's `lam()` counts once, however often it is called.

## Summary

- **551 sites in 101 source files across 14 repos** use three.js materials: cockpit, cockpit-designer, ground-school, hangar, hotas, instrument-panel, liveries, people, rudder-pedals, sim, switch-panel, throttle-quadrant, trees, yoke.
  The other 9 public repos (.github, avioweave.github.io, knob, multi-panel, power-levers, radio-chatter, radio-panel,
  terrain, usb-tester) have none; terrain makes material *tiles* (images), not three.js materials.
- By kind: MeshStandardMaterial 150, MeshBasicMaterial 121, MeshLambertMaterial 90, CanvasTexture 70, onBeforeCompile 26, DataTexture 26, LineBasicMaterial 22, SpriteMaterial 13, PointsMaterial 12, ShaderMaterial 7, MeshPhysicalMaterial 7, MeshPhongMaterial 7.
- **33 shader sites** (26 `onBeforeCompile` patches, 7 ShaderMaterials; the sim's copy of the trees counts again).
- **96 procedural textures** (70 canvas, 26 pure-JS DataTexture).
- Only 4 of the 26 patches chain an earlier `onBeforeCompile` (sim weather.js and retro.js, hangar surface-detail.js and
  livery-design.js); the rest overwrite it, so two features on one material silently fight. One (sim weather.js fog) edits three.js's global
  shader chunks for the whole page. Seven sites hash with `fract(sin(x) * 43758.5453)`, which loses precision on some
  mobile GPUs. v0.1.0 fixes all three: `patchMaterial` chains and keys every patch, the fog is a per-material patch,
  and all hashes are sine-free.

### Duplicate and near-duplicate clusters (17)

1. Soft radial glow textures: 15+ files (sim objects/gas/plane-v2/parade-floats/holiday-star/santa/weather/events, hangar needle + whorl, trees lights, yoke, throttle-quadrant, switch-panel, rudder-pedals, hotas, cockpit) -> `glowTexture(kind)` with each repo's stop list named.
1. Value noise -> normal map: cockpit part-kit.js and yoke.js, hangar skein/textures.js and surface-detail.js packField (4 copies, 2 repos) -> `valueNoise`, `normalMapFromHeight`.
1. PBR finish values: hangar PART_FINISH vs cockpit part materials (chrome, steel, rubber, satin plastic) -> surfaces presets.
1. Canopy / window glass: hangar needle, whorl, spindle, doily, darner; liveries preview; cockpit demo (3 repos) -> `glass-canopy`, `glass-tinted`.
1. Water: sim features.js, vehicles.js, steamboat.js; cockpit demo lakes (2 repos) -> `waterMaterial()`.
1. Code-drawn reflection environments: hangar studio, sim gold-toilet sky (2 repos) -> `studioEnvironment()`, `skyEnvironment()`.
1. Floor light pools: yoke, throttle-quadrant, switch-panel demos (identical), sim gas.js, hangar ground pools (5 repos) -> `lightPoolMaterial()`.
1. Soft contact shadow blob: hotas, rudder-pedals, cockpit demos (3 repos) -> `glowTexture('shadow')`.
1. Inverted-hull outline: ground-school plane3d.js + saucer3d.js; people clothing inflate (2 repos) -> `outlineMaterial()`.
1. Cockpit panel gray: ground-school 0x59616b, cockpit 0x585c63, cockpit-designer (3 repos) -> `cockpit-panel`.
1. Signal red lens 0xff2a1a: sim objects / parade floats / santa, rudder-pedals (2 repos) -> `LIGHT_COLORS.red`, `lamp-red`.
1. Runway asphalt + white dashes: ground-school, instrument-panel, cockpit demo (3 repos) -> `asphalt`, `marking-white`.
1. Snow cover by slope: sim weather.js, trees render.js (2 repos) -> `snowCover()`.
1. Sine hash `fract(sin(dot(p, ...)) * 43758.5453)`: trees x3, sim x4 (+ the sim's trees copy) -> `HASH_GLSL` (sine-free).
1. Mask-livery recolor shader: hangar livery-design.js vs liveries material.js (2 repos). Not moved: the liveries repo owns the format; hangar should consume it.
1. AvioWeave Trees copied into the sim (`web/js/trees/`, 4 files differ from the trees repo). Not moved: follow the trees repo.
1. Heat-tint ramp twice inside hangar (surface-detail.js, needle/detailed.js). Not moved (one repo).

## Inventory

Share-worthy = used in 2+ repos or obviously generic, extractable without globals. "Later" = generic but only one user or still changing; listed in the follow-ups.

| # | Repo / path | What it does | Globals / dependencies | Duplicates | Quality | Share-worthy? | v0.1.0 export |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H1 | hangar `src/common/surface-detail.js` FINISHES, PART_FINISH, CLEARCOAT | PBR values: paint gloss/satin/matte/metallic + clear coat; metal, steel, aluminum, chrome, rubber, plastic, fabric, nylon, dacron, fiberglass, carbon, line, heat-tinted exhaust | imports `FINISH_NAMES` from needle/livery.js | cockpit part materials use the same values (chrome 0.14-0.15/1, rubber 0.92, satin plastic 0.5-0.55) | good, documented, tuned against the hangar studio | **Yes**: generic values used in 2 repos | `surfaces/*` presets (paint-*, aluminum-bare, steel, chrome, rubber, plastic-satin, fabric, nylon-ripstop, fiberglass, carbon-fiber) |
| H2 | hangar `surface-detail.js` stamps + `packField` + `addDetailShader` + `surfaceDetailSwitch` | Panel seams, plates, fasteners, rivet rows, soot streaks, ripstop as a packed detail map + normal map; shader hook with per-slot finish and clear-coat twins | shader reads the livery mask uniforms (`liveryOn`, `liveryMask`); needs a `detailUv` attribute | height-to-normal step duplicates cockpit `normalMapFrom` and skein `normalsFromHeight` | good, node-tested | Partly: the height-to-normal step now (folded into `normalMapFromHeight`); the stamp/shader layer after it is decoupled from hangar liveries (v0.2 candidate) | `normalMapFromHeight` |
| H3 | hangar `surface-detail.js` `environmentTexture` | Code-drawn equirect studio (dim room, two soft boxes) so metal has something to reflect | none | sim `gold-toilet.js goldEnvMap` (sky/ground) | good | **Yes**: 2 repos draw their own | `studioEnvironment()` |
| H4 | hangar `surface-detail.js` + `needle/detailed.js` HEAT_TINT/heatColor | Exhaust heat-tint color ramp | none | the same table twice inside hangar | good | No (one repo, aircraft-specific) | - |
| H5 | hangar `src/common/livery-design.js` addLiveryShader | 3-color mask livery recolor in the fragment shader | uniforms per livery | liveries `src/material.js createLiveryMaterial` does the same job | good | No: the liveries repo owns the format; hangar should consume liveries' version | - |
| H6 | hangar `models/needle/textures.js` glowTexture, beamTexture, glowSprite | Soft round light glow, light-cone fade, additive glow sprite | DOM canvas | 15+ radial-gradient glows in sim, trees and the device demos | good | **Yes**: the most duplicated texture in the family | `glowTexture('soft')`, `beamTexture()`, `glowSprite()`, `glowSpriteMaterial()` |
| H7 | hangar `needle/textures.js` propDiscTexture, shimmerTexture | Spinning-prop blur disc, pitot heat shimmer | DOM canvas | sim `models/prop-disc.js` (vertex-colored disc) | good | Later: aircraft-specific; hangar owns it | - |
| H8 | hangar `needle/detailed.js` skin / surface onBeforeCompile | Discard cut-outs (cabin opening, wheel wells) by rest position | constants from shape.js | - | fine | No (model-specific) | - |
| H9 | hangar `needle/cabin.js` cabinLit | Three cheap point lights added as emissive on cabin materials (no shadows needed) | uniform arrays | - | good | Later: generic idea, one repo | - |
| H10 | hangar `models/skein/textures.js` fabricTile, nomexTile, wickerTile, leatherTile | Pure-JS tiles: balloon fabric with load tapes, coarse weave, wicker, leather | none | weave pattern also needed by fabric presets | good, node-tested | Weave: yes (generic); the others later (one repo) | `weaveMaps()` (from nomexTile) |
| H11 | hangar `skein/build.js` addGlow | Burner glow: emissive += diffuse x glow | shared uniform | - | fine | No (tiny, model-specific) | - |
| H12 | hangar `models/doily/build.js` CLOAK/HEAT/TRAIL/COMB ShaderMaterials, spotTexture | Saucer effects: fresnel cloak shimmer, heat glow, trail, beam comb; radial spot | none | - | good (pow bases clamped by abs) | Cloak (rim/fresnel glow): yes, generic; the rest saucer-specific | `rimGlowMaterial()` |
| H13 | hangar glass in `needle`, `whorl`, `spindle`, `doily`, `darner` builds | Canopy / window glass: roughness 0.04-0.06, metalness 0.1-0.2, opacity per level of detail, opaque tinted at low levels | none | 5 copies in hangar + liveries preview + cockpit demo | good | **Yes**: 3 repos | `glass-canopy`, `glass-tinted` |
| H14 | hangar `common/lod-stages.js` far / dot materials | Vertex-colored clustered far level and dot | none | - | good | No (hangar LOD internals) | - |
| S1 | sim `web/js/weather.js` fog chunks | Exponential height fog + distance haze by REPLACING `THREE.ShaderChunk.fog_*` for the whole page | **global**: mutates three.js chunks at import; constants baked in | - | works; global side effect | **Yes** as a per-material patch with uniforms (no global edit) | `heightFog()`, `FOG_GLSL` |
| S2 | sim `weather.js` patchSnowMaterial | Snow cover: slope-based whitening on Lambert materials, chains earlier hooks | module-level shared uniform `snowU`; window.weather API | trees whiten by the same slope test | good | **Yes**: 2 repos, generic | `snowCover()` |
| S3 | sim `weather.js` snow flakes PointsMaterial + distance fade | Falling snow particles | localStorage / location / window | flake glow = radial glow | fine | Glow texture only; the particle system stays in the sim | `glowTexture('flake')` |
| S4 | sim `web/js/main.js` makeSky ShaderMaterial | Sky dome gradient + sun disc and glow | uniforms driven by app | - | fine (pow base clamped) | Later: one repo; a sky module needs the night sky too | - |
| S5 | sim `web/js/features.js` BuildingLayer night windows | Lit windows per pixel in world space (floors 3.2 m, bays 3 m, ~40 % lit by hash) | sine hash | private avioweave-buildings draws schedule-lit windows | good | **Yes**: generic, Lewis asked for night windows | `nightWindows()` (sine-free hash, instancing aware) |
| S6 | sim `features.js` water Phong, `vehicles.js` river ribbon, `boats/steamboat.js` water | Calm glossy blue-green water | none | 3 copies in sim + cockpit demo lakes | fine (flat, no ripples) | **Yes**: 2 repos | `waterMaterial()` |
| S7 | sim `retro.js` + `retromath.js` | Retroreflective road signs lit by the player's headlights | module-global `HL_UNIFORMS`, beam.js pattern | - | excellent (unit-tested GLSL/JS twins) | Later: tied to the sim's headlight model | - |
| S8 | sim `web/js/gas.js` glowMaterial + pool | Far pinpoint lights with pixel-size clamp; canopy light pools | none | pools = device demos; glows = H6 | good | Glow + pool yes; the pixel-clamped point shader later | `glowTexture('pinpoint')`, `lightPoolMaterial()` |
| S9 | sim `web/js/objects.js` kit | Sign faces, lamp lenses (0xffffff, red 0xff2a1a), glow Points, fences, sign canvases | canvas | red lens = rudder-pedals, parade floats, santa | fine | Lenses + glows yes; sign art no (content) | `lampMaterial()`, `LIGHT_COLORS.red`, `glowPointsMaterial()` |
| S10 | sim `santa.js`, `models/parade-floats.js`, `holiday-star.js`, `events/*.js` | Bulbs, lamps, additive glow sprites / points, window glow panes | canvas glows | H6, S9 | fine | Covered by the emissive module | `lamp-*`, `glow-*` presets |
| S11 | sim `models/gold-toilet.js` goldEnvMap, glintTexture, gold material | Sky/ground env, four-point sparkle, gold metal | none | env = H3 | good | **Yes** | `skyEnvironment()`, `glintTexture()`, `glintMaterial()`, `gold` |
| S12 | sim `models/kit.js` lam/phong/decal | Small material helpers, alpha-tested decals with polygonOffset | none | decal offset = markings | fine | Pattern only | `marking-*` (polygonOffset) |
| S13 | sim `web/js/trees/*` | Older vendored copy of AvioWeave Trees | - | trees repo | - | Follow trees | - |
| S14 | sim `terrain.js`, `roads.js`, `airport.js`, `bridges.js` | Data-driven Lambert (tile maps, vertex colors), road ribbons with polygonOffset | - | - | fine | No (data, not materials) | - |
| S15 | sim `models/*-r0.js`, `*-r1.js`, `plane-v2.js`, `trainer-mac-r1.js` | Superseded revisions kept for history; the trainer is now hangar Spindle | - | hangar | - | No | - |
| S16 | sim `piper.js`, `beer-garden-tent.js`, `closures.js`, `plane-v2.js` paint canvases | Tartan, lozenge, barricade stripes, paint schemes | canvas | - | fine | No (content textures) | - |
| T1 | trees `src/render.js` makeTreeMaterial, DITHER_GLSL | Seasonal leaf/flower/twig instance attributes, LOD dither cross-fade, snow, outward light | - | sim copy | good | Dither: **yes** (generic); the rest is tree-specific and being restructured | `DITHER_GLSL` (`awIgn`, `awDitherKeep`), `ditherFade()` |
| T2 | trees `src/simple.js` makeLeafMaterial, makeBareMaterial | Cover dither on simple crowns; hashed alpha test / alpha-to-coverage for far bare twigs | sine hash (leaf), Hoskins hash (bare) | sim copy | good | Hashed alpha: yes (generic) | `awHashedAlpha()` |
| T3 | trees `src/impostor.js` bake + card materials | Impostor atlas bake (channel-masked passes) and billboard card shader | - | sim copy | good | No: vegetation module is a TODO until trees settles | - |
| T4 | trees `src/lights.js` HolidayLights | Additive point strings: steady / twinkle / chase, night boost | sine hash | sim copy | good | **Yes**: generic emissive | `holidayLightsMaterial()`, `holidayLightsGeometry()` |
| C1 | cockpit `src/three/part-kit.js` valueNoise, normalMapFrom, dataTexture, surfaceNormals | Pure-JS tileable noise and normal maps (grain, fine); THREE passed in | none | yoke.js copy; hangar skein + surface-detail versions | good | **Yes**: 4 copies in 2 repos | `valueNoise`, `normalMapFromHeight`, `dataTexture`, `grainNormalMap()`, `fineNormalMap()` |
| C2 | cockpit `src/three/yoke.js`, `plunger.js`, `flap-control.js`, `trim-wheel.js`, `rudder-pedals.js` materials | Grip plastic, satin hub, chrome shafts, rubber boots, painted steel, gloss knobs | - | values match hangar PART_FINISH | good | **Yes** as presets | `plastic-grain`, `plastic-gloss-knob`, `chrome`, `steel`, `rubber`, `painted-metal` |
| C3 | cockpit `yoke.js` columnPaint | Painted column worn to bare metal where the boot rubs (color + roughness/metalness maps) | none | - | good | Later: one repo; a generic wear mask needs a second user | - |
| C4 | cockpit `demo/scene3d.js` | Fields + runway canvases, water, clouds, contact shadow | canvas | runway = ground-school / instrument-panel; shadow = hotas / rudder-pedals | fine | Runway, water, shadow yes | `asphalt`, `marking-white`, `waterMaterial()`, `glowTexture('shadow')` |
| C5 | cockpit `demo/yoke3d.js` cockpit room | Panel face 0x585c63, dark trim, glass, firewall, carpet | - | ground-school PANEL_GRAY 0x59616b | fine | **Yes** | `cockpit-panel`, `dark-trim`, `glass-tinted` |
| C6 | cockpit `src/three/label-font.js` rasterLabel | Engraved placard text raster | - | - | good | Later (decals) | - |
| CD1 | cockpit-designer `app/preview3d.js` | Panel preview: panel paint, gauge planes, translucent behind-panel boxes | T alias | - | fine | Presets cover the panel paint | `cockpit-panel` |
| G1 | ground-school `src/lib/plane3d.js`, `saucer3d.js` lineMat | Inverted-hull outline: BackSide, vertices pushed along normals | shared uniform | 2 copies; people layer inflate pushes the same way | good | **Yes**: generic | `outlineMaterial()` |
| G2 | ground-school `plane3d.js` panel, runway pave + dashes | PANEL_GRAY 0x59616b roughness 0.85, pave 0x4a4e54, dashes 0xe8e8e8 | - | cockpit C5, instrument-panel I1 | fine | **Yes** | `cockpit-panel`, `asphalt`, `marking-white` |
| G3 | ground-school `saucer3d.js` field, barn, stars | Course scenery | - | - | fine | No | - |
| P1 | people `src/humans.js` aCover / layer inflate, `src/index.js` face blush | Hide skin under clothes by bitmask; inflate clothing layers; recolor face blush | per-character | - | good | No (character-specific) | - |
| L1 | liveries `src/material.js` createLiveryMaterial, LIVERY_FINISH | Mask livery recolor; satin finish 0.45 / 0.05 | - | hangar H5 | good | No: liveries owns the format | - |
| L2 | liveries `demo/preview.js` base / dark / glass | Preview body, dark parts, glass | - | H13, C5 | fine | Yes via presets | `dark-trim`, `glass-tinted` |
| D1 | yoke, throttle-quadrant, switch-panel `demo/scene3d.js` | Hangar floor radial canvas; landing / taxi / nav light pools as additive planes | canvas | 3 identical copies | fine | **Yes** (pools); the floor is scenery | `lightPoolMaterial()`, `glowTexture('pool')` |
| D2 | rudder-pedals, hotas `demo/scene3d.js` | Ground canvas, far ground, soft contact shadow; rudder-pedals brake ring 0xff2a1a | canvas | shadow also in cockpit demo | fine | **Yes** | `glowTexture('shadow')`, `lamp-red` |
| I1 | instrument-panel `demo/world.js`, `demo/plane.js` | Flat Lambert grass, runway, dashes, buildings, box trees, plane | - | runway = G2 / C4 | placeholder | Runway / marking yes | `asphalt`, `marking-white` |

## Private repos (candidates only; no code published from them)

| Repo (Forgejo, private) | What it has | Candidates for a later release |
| --- | --- | --- |
| lewismoten/avioweave-buildings (`src/material.js`, `src/textures.js`) | One patched MeshStandardMaterial: windows, doors and storefronts drawn per pixel from per-vertex facade data, lit by an hour/schedule uniform; a DataArrayTexture of 24 procedural PBR layers (brick, clapboard, vinyl, board and batten, stucco, CMU, stone, metal panel, shingle siding, concrete, asphalt shingle, standing seam, slate, clay tile, membrane, wood shake, corrugated, paint, dark metal, pavement, grass, asphalt, wood, fiber cement); derivative normal mapping | The layer generators as surfaces presets (siding, roofing, CMU, stone), the schedule-driven night lighting as an option of `nightWindows`, `perturbDeriv`-style normal mapping without tangents |
| lewismoten/avioweave-decals (`src/materials.js`, `src/textures.js`, `catalog/`) | MaterialLibrary: one MeshStandardMaterial per (material, color) with wet and wear modifiers; cast-iron diamond normal, iron color, wear and asphalt textures; catalog materials paint, thermoplastic, cast iron, grate, worn paint, raised marker, concrete | Wet / wear modifiers as generic patches; cast-iron grate and thermoplastic / raised-marker presets; compare its asphalt with ours and keep one |
| avioweave-surfaces (local, unpublished, in progress) | `src/shaders/`: NOISE, HEX_TILING (for sampler2DArray), HEIGHT_BLEND GLSL chunks kept standalone for a later move; JS hash32 / fbm / worley / blur; SurfaceMaterial | Once public: its array-texture hex tiling and worley / blur next to ours (`aw` prefixes chosen not to clash: ours are `awHash*`, `awValueNoise*`, `awStochastic`, `awHeightBlend*`) |

## Appendix: every file with material sites

Counts per file (S = MeshStandard, P = MeshPhysical, L = Lambert, Ph = Phong, B = Basic, Pt = Points, Sp = Sprite, Ln = Line, Sh = ShaderMaterial, OBC = onBeforeCompile, CT = CanvasTexture, DT = DataTexture).

| File | S | P | L | Ph | B | Pt | Sp | Ln | Sh | OBC | CT | DT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `cockpit-designer/app/preview3d.js` | 9 |  |  |  |  |  |  | 2 |  |  | 1 |  |
| `cockpit/demo/scene3d.js` | 7 |  |  |  | 1 |  |  |  |  |  | 3 |  |
| `cockpit/demo/yoke3d.js` | 6 |  |  |  | 2 |  |  |  |  |  |  |  |
| `cockpit/src/three/flap-control.js` | 10 | 1 |  |  |  |  |  |  |  |  |  |  |
| `cockpit/src/three/part-kit.js` | 2 |  |  |  |  |  |  |  |  |  |  | 1 |
| `cockpit/src/three/plunger.js` | 5 | 1 |  |  |  |  |  |  |  |  |  |  |
| `cockpit/src/three/rudder-pedals.js` | 6 |  |  |  |  |  |  |  |  |  |  |  |
| `cockpit/src/three/trim-wheel.js` | 5 |  |  |  |  |  |  |  |  |  |  |  |
| `cockpit/src/three/yoke.js` | 11 |  |  |  |  |  |  |  |  |  |  | 1 |
| `ground-school/src/lib/plane3d.js` | 3 |  |  |  | 8 |  |  |  |  | 1 |  |  |
| `ground-school/src/lib/saucer3d.js` | 4 |  |  |  | 3 | 1 |  |  |  | 1 |  |  |
| `hangar/demo/main.js` | 1 |  |  |  | 1 |  |  |  |  |  | 1 |  |
| `hangar/scripts/model-images.mjs` |  |  |  |  |  |  |  |  |  |  | 1 |  |
| `hangar/src/common/livery-design.js` |  |  |  |  |  |  |  |  |  | 1 | 1 |  |
| `hangar/src/common/lod-stages.js` | 1 |  |  |  |  |  |  |  |  |  |  |  |
| `hangar/src/common/surface-detail.js` |  | 1 |  |  |  |  |  |  |  | 2 |  | 4 |
| `hangar/src/common/ultralight/powerplant.js` |  |  |  |  | 2 |  |  | 1 |  |  |  |  |
| `hangar/src/common/ultralight/ram-air.js` |  |  |  |  |  |  |  | 1 |  |  |  |  |
| `hangar/src/models/bobbin/bobbin.js` |  |  |  |  |  |  |  |  |  |  | 1 |  |
| `hangar/src/models/bobbin/build.js` | 1 |  |  |  | 1 |  |  | 1 |  |  |  |  |
| `hangar/src/models/darner/build.js` | 2 | 2 |  |  | 4 |  |  | 3 |  |  |  | 2 |
| `hangar/src/models/darner/darner.js` |  |  |  |  | 1 |  |  | 1 |  |  | 1 |  |
| `hangar/src/models/doily/build.js` | 16 | 1 |  |  | 16 | 1 |  |  | 1 |  | 4 | 5 |
| `hangar/src/models/doily/cow.js` | 1 |  |  |  | 1 |  |  |  |  |  |  |  |
| `hangar/src/models/doily/crop.js` | 2 |  |  |  |  |  |  |  |  |  |  | 2 |
| `hangar/src/models/doily/doily.js` | 1 |  |  |  | 1 |  |  | 1 |  |  | 1 |  |
| `hangar/src/models/doily/interior.js` | 6 |  |  |  | 4 |  |  |  |  |  | 4 |  |
| `hangar/src/models/needle/cabin.js` |  |  |  |  | 2 |  |  |  |  | 1 |  |  |
| `hangar/src/models/needle/detailed.js` | 6 |  |  |  | 5 |  | 1 |  |  | 2 |  |  |
| `hangar/src/models/needle/low.js` | 6 |  |  |  | 2 |  |  |  |  |  |  |  |
| `hangar/src/models/needle/textures.js` |  |  |  |  |  |  | 1 |  |  |  | 1 |  |
| `hangar/src/models/skein/build.js` | 2 | 1 |  |  | 4 |  |  | 4 |  | 1 | 1 | 2 |
| `hangar/src/models/skein/skein.js` |  |  |  |  |  |  |  |  |  |  | 1 |  |
| `hangar/src/models/spindle/build.js` | 5 |  |  |  | 3 |  |  |  |  |  |  |  |
| `hangar/src/models/spindle/spindle.js` |  |  |  |  |  |  |  |  |  |  | 1 |  |
| `hangar/src/models/tatting/build.js` | 1 |  |  |  | 1 |  |  | 2 |  |  |  |  |
| `hangar/src/models/tatting/tatting.js` |  |  |  |  |  |  |  |  |  |  | 1 |  |
| `hangar/src/models/whorl/build.js` | 4 |  |  |  | 10 |  |  |  |  |  | 1 |  |
| `hangar/src/models/whorl/whorl.js` |  |  |  |  |  |  |  |  |  |  | 1 |  |
| `hotas/demo/scene3d.js` | 2 |  |  |  | 1 |  |  |  |  |  | 2 |  |
| `instrument-panel/demo/plane.js` |  |  | 2 |  |  |  |  |  |  |  |  |  |
| `instrument-panel/demo/world.js` |  |  | 4 |  | 1 |  |  |  |  |  |  |  |
| `liveries/demo/preview.js` | 3 |  |  |  | 1 |  |  | 1 |  |  | 2 |  |
| `liveries/examples/three-plain.mjs` | 1 |  |  |  |  |  |  |  |  | 1 |  |  |
| `liveries/src/material.js` | 1 |  |  |  |  |  |  |  |  | 1 | 1 |  |
| `people/demo/main.js` | 5 |  |  |  | 1 |  |  |  |  |  |  |  |
| `people/demo/render.html` | 1 |  |  |  | 1 |  |  |  |  |  |  |  |
| `people/src/humans.js` | 1 |  |  |  |  |  |  |  |  | 2 |  |  |
| `people/src/index.js` |  |  |  |  |  |  |  |  |  | 1 |  |  |
| `rudder-pedals/demo/scene3d.js` | 2 |  |  |  | 2 |  |  |  |  |  | 2 |  |
| `sim/web/js/airport.js` |  |  | 1 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/boats/steamboat-current.js` |  |  | 1 |  |  |  |  |  |  |  |  | 1 |
| `sim/web/js/boats/steamboat.js` |  |  |  | 2 |  |  |  |  |  |  |  |  |
| `sim/web/js/bridges.js` |  |  | 2 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/closures.js` |  |  | 1 |  |  |  |  |  |  |  | 2 |  |
| `sim/web/js/events/burns-night.js` |  |  |  |  | 3 | 1 |  |  |  |  | 1 |  |
| `sim/web/js/events/camping-for-hunger.js` |  |  | 1 |  | 1 |  |  |  |  |  | 1 |  |
| `sim/web/js/events/crowd.js` |  |  | 2 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/events/lone-pine-day.js` |  |  | 3 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/events/merry-market.js` |  |  | 3 |  | 1 |  |  |  |  |  |  |  |
| `sim/web/js/events/red-kettles.js` |  |  | 1 | 1 |  |  |  |  |  |  |  |  |
| `sim/web/js/features.js` |  |  | 2 | 1 |  |  | 1 |  |  | 1 | 1 |  |
| `sim/web/js/gas.js` |  |  | 2 |  | 2 |  |  |  | 1 |  | 2 |  |
| `sim/web/js/goldtoilet/gold-toilet.js` |  |  | 1 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/main.js` |  |  |  |  | 1 |  |  |  | 1 |  | 1 |  |
| `sim/web/js/models/beer-garden-tent.js` |  |  | 1 |  |  |  |  | 1 |  |  | 1 |  |
| `sim/web/js/models/gold-toilet-r0.js` | 1 |  | 3 |  |  |  | 1 |  |  |  | 1 | 2 |
| `sim/web/js/models/gold-toilet-r1.js` | 3 |  | 6 |  |  |  | 1 |  |  |  | 2 | 2 |
| `sim/web/js/models/gold-toilet.js` | 4 |  | 3 |  |  |  | 1 |  |  |  | 1 | 2 |
| `sim/web/js/models/holiday-star-r0.js` |  |  | 9 |  | 1 |  | 1 |  |  |  | 1 |  |
| `sim/web/js/models/holiday-star.js` |  |  | 9 |  | 1 |  | 1 |  |  |  | 1 |  |
| `sim/web/js/models/kit.js` |  |  | 2 | 1 |  |  |  |  |  |  | 1 |  |
| `sim/web/js/models/lone-pine.js` |  |  |  |  |  |  | 1 |  |  |  | 1 |  |
| `sim/web/js/models/marching-band.js` |  |  | 1 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/models/parade-floats.js` |  |  |  |  | 5 | 1 |  |  |  |  | 1 |  |
| `sim/web/js/models/piper.js` |  |  | 1 |  |  |  |  |  |  |  | 1 |  |
| `sim/web/js/models/plane-v2-r0.js` |  |  |  |  | 5 |  |  |  |  |  |  |  |
| `sim/web/js/models/plane-v2.js` |  |  | 2 |  | 5 | 1 |  |  |  |  | 3 |  |
| `sim/web/js/models/prop-disc.js` |  |  |  |  | 1 |  |  |  |  |  |  |  |
| `sim/web/js/models/santa-v2.js` |  |  |  |  | 2 |  |  |  |  |  |  |  |
| `sim/web/js/models/trainer-mac-r1.js` |  |  | 2 |  | 2 |  |  |  |  |  | 1 |  |
| `sim/web/js/models/water-tower.js` |  |  | 1 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/objects.js` |  |  | 6 |  | 4 | 4 |  | 2 |  |  | 2 |  |
| `sim/web/js/retro.js` |  |  |  |  |  |  |  |  |  | 1 |  |  |
| `sim/web/js/roads.js` |  |  | 1 |  | 1 |  |  |  |  |  |  |  |
| `sim/web/js/santa.js` |  |  | 1 | 1 | 4 | 2 | 4 | 2 |  |  | 2 |  |
| `sim/web/js/terrain.js` |  |  | 3 |  |  |  |  |  |  |  |  |  |
| `sim/web/js/trees/impostor.js` |  |  | 1 |  |  |  |  |  | 1 | 1 |  |  |
| `sim/web/js/trees/lights.js` |  |  |  |  |  |  |  |  | 1 |  | 1 |  |
| `sim/web/js/trees/render.js` |  |  | 1 |  |  |  |  |  |  | 1 | 1 |  |
| `sim/web/js/trees/simple.js` |  |  | 2 |  |  |  |  |  |  | 2 |  | 1 |
| `sim/web/js/vehicles.js` |  |  | 4 | 1 |  |  |  |  |  |  |  |  |
| `sim/web/js/weather.js` |  |  |  |  |  | 1 |  |  |  | 2 | 1 |  |
| `switch-panel/demo/scene3d.js` | 1 |  |  |  | 1 |  |  |  |  |  | 2 |  |
| `throttle-quadrant/demo/scene3d.js` | 1 |  |  |  | 1 |  |  |  |  |  | 2 |  |
| `trees/docs/demo.js` |  |  | 1 |  |  |  |  |  |  |  |  |  |
| `trees/src/impostor.js` |  |  | 1 |  |  |  |  |  | 1 | 1 |  |  |
| `trees/src/lights.js` |  |  |  |  |  |  |  |  | 1 |  | 1 |  |
| `trees/src/render.js` |  |  | 1 |  |  |  |  |  |  | 1 | 1 |  |
| `trees/src/simple.js` |  |  | 2 |  |  |  |  |  |  | 2 |  | 1 |
| `yoke/demo/scene3d.js` | 1 |  |  |  | 1 |  |  |  |  |  | 2 |  |
