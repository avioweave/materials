# Contributing to AvioWeave Materials

This library holds the materials and shader pieces the AvioWeave repos share. It grows by pulling proven pieces out of
the family, not by inventing new ones here first.

## Is it useful enough to share?

A material, texture or shader chunk belongs here when it meets **all** of these:

1. **Used in 2+ repos, or obviously generic.** Two repos already carry a copy (check [docs/AUDIT.md](docs/AUDIT.md)
   and grep the org), or it is a textbook building block any three.js scene could use (a hash, a fog curve, chrome).
   One repo's model-specific trick stays in that repo.
2. **No globals.** No `window`, `document`, `localStorage`, `location`, no edits to `THREE.ShaderChunk`, no module
   state that two scenes would share by accident (shared *caches* of immutable textures are fine). Patches go through
   `patchMaterial` so they chain with other patches and get a program cache key. The tests enforce the obvious cases.
3. **A preset.** A JSON file in `presets/<group>/<id>.json` with `id`, `name`, `group`, `factory`, `params`, `tags`
   (2+), `description`, `sources` (where it came from: repo + path) and `demo.shape`. Run `npm run presets` to
   regenerate `src/presets.js` and `presets/catalog.json` (the tests fail when they are stale).
4. **A demo tile.** It shows up in the catalog (`docs/`) from its preset; add a demo shape in `docs/demo.js` only if no
   existing one shows it well.
5. **A test.** It builds in node, builds the same twice, and its patches find their anchors in three's ShaderLib (the
   generic tests cover every preset automatically); the browser test renders it non-blank in day, sunset and night with
   no shader errors. Add a focused unit test for any new pure function.

Stable only: code another helper is still restructuring (today: the trees' foliage shaders) waits; leave a TODO note
in the group folder instead of copying it.

## Rules for shader code

- Prefix GLSL functions `aw` and keep chunks standalone (list dependencies in `DEPS` in `src/core/glsl/chunks.js`).
- Clamp every `pow()` base (`pow(max(x, 0.0), n)`): Apple and many mobile GPUs return NaN for negative bases.
- `dFdx` / `dFdy` only in fragment code; say "fragment only" in the chunk's comment.
- Sine-free hashes only (`awHash*`); `fract(sin(x) * 43758.5453)` breaks on some mobile GPUs.
- Textures are drawn in plain JS (no canvas, no image files), seeded, so node tests can check them byte for byte.

## Checks before a pull request

```sh
npm test                                   # unit tests (node)
npm run presets                            # after editing a preset
python3 -m http.server 18761 --bind 127.0.0.1 &
NODE_PATH=/path/to/playwright/node_modules node test/browser-demo.mjs http://127.0.0.1:18761/docs/ test/out
```

Look at the screenshots in `test/out/` yourself: a tile can be non-blank and still wrong.

## Commits

US spelling. One topic per commit. Describe what changed and why in the body.
