# Credits

- **three.js** (MIT, © 2010–2024 three.js authors) — vendored for the demo in `docs/vendor/` (`three.module.min.js`,
  `three.core.min.js`, `addons/controls/OrbitControls.js`); licence in `docs/vendor/three-LICENSE`. The library itself
  only peer-depends on `three` (`>=0.170.0`); nothing is bundled into `src/`.
- **Textures:** none are downloaded. Every surface, glow and normal map (paint, metals, glass, rubber, plastic,
  fabric, ripstop nylon, carbon fiber, fiberglass, wood planks, concrete, asphalt, brick, pavement markings, studio
  and sky reflection environments) is drawn in code at build time by [`src/textures/`](../src/textures) (seeded value
  noise + Sobel/height-derived normals, pure JS `DataTexture`, no `<canvas>`). No CC0 or other third-party image
  assets are used anywhere in the library or the catalog demo, so the install and page-load download size for
  textures is zero.
- **Provenance of each preset:** every material in [`presets/`](../presets) carries its own `sources` field naming
  the exact AvioWeave repo file and symbol it was extracted from (e.g. `hangar src/common/surface-detail.js
  PART_FINISH.chrome`); the catalog's "Found in" panel on each tile is generated straight from that field, not
  hand-written prose. The full extraction method and every candidate considered (shared and not) is
  [docs/AUDIT.md](AUDIT.md); the per-repo swap plan and expected visual diff is [docs/ADOPTION.md](ADOPTION.md).
- **Research sources** for the GLSL techniques: sine-free hashing after Dave Hoskins, "Hash without Sine" (MIT);
  stochastic/no-repeat tiling after Heitz & Neyret (2018) "High-Performance By-Example Noise using a Histogram-
  Preserving Blending Operator" and Deliot & Heitz (2019) "Procedural Stochastic Textures by Tiling and Blending".
- No brand logos, trademarks or third-party livery art are drawn or referenced; every preset is a generic PBR finish
  (paint, metal, glass, fabric, plastic, ...) named by what it is, not by any aircraft or manufacturer.
