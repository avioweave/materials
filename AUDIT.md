# Cross-repo audit (2027-01-01)

Scope: verify this repo's tests and live demo for real, and check real consumption by the repos its
own `docs/ADOPTION.md` names (sim, hangar, trees, cockpit, ground-school, device demos, liveries,
instrument-panel/cockpit-designer) plus the private repos named in `docs/ADOPTION.md`'s "Private
repos" section (buildings, decals, surfaces) and weather (checked because the audit brief named it,
even though this library's own docs never claimed it as a target). No bugs found in this repo during
this pass — see below for the real (non-)adoption findings, which are roadmap/decision items, not
defects in this library.

## Verified (fresh clone, head f1756f8)
- `npm test`: 17 tests, all pass.
- Live Pages: the advertised root URL (`https://avioweave.github.io/materials/`) is a
  `<meta http-equiv="refresh">` stub that redirects to `/materials/docs/` — a real browser (checked
  with a live Playwright/Chromium session, not just curl) follows it cleanly with no console errors
  and a working `window.catalog`. **Gotcha for future test runs**: `test/browser-demo.mjs` and
  `test/browser-glints.mjs` must be pointed at the `docs/`-suffixed URL directly
  (`https://avioweave.github.io/materials/docs/`) — pointing them at the bare root occasionally races
  the meta-refresh navigation and fails with `window.catalog.pause is not a function` (a stale
  `window.catalog` captured before the redirect completes). This is a test-script/navigation-timing
  quirk, not a live-site bug: confirmed the real root URL works fine in an actual browser. Passing
  the `docs/` URL directly (as this repo's own skill notes already recommend) avoids it entirely.
  With the `docs/` URL: `browser-demo.mjs` → 45/45 tiles non-blank across day/sunset/night, 0 shader
  or console errors. `browser-glints.mjs` → glints stay anchored under orbit, 0 errors.

## Cross-repo consumption: real adoption status of the repos this library names

| Repo | This library's own claim (`docs/ADOPTION.md`) | Real status found |
| --- | --- | --- |
| avioweave/cockpit | C1-C6: noise/normal-map helpers, part finishes, runway/water/shadow, panel/glass | **Not adopted.** No `@avioweave/materials` dependency, no import anywhere in `src/` or `demo/`. |
| avioweave/cockpit-designer | CD1: panel paint → `cockpit-panel` | **Not adopted.** Same check, same result. |
| avioweave/instrument-panel | runway/dashes → `asphalt`/`marking-white` | **Not adopted.** |
| avioweave/surfaces (private) | "keep its own hex tiling; **when it moves its chunks here**, merge NOISE/HEIGHT_BLEND" | **Not adopted, and surfaces' own README still says so itself**: `README.md` line ~142/183 explicitly calls its `NOISE_GLSL`/`HEX_TILING_GLSL`/`HEIGHT_BLEND_GLSL` chunks "ready to move to the shared avioweave/materials library" and lists `avioweave/materials (starting)` under "what belongs where" — i.e. surfaces' **own roadmap** still treats this as a pending move, unfulfilled on both sides. This is the one genuine, both-sides-documented gap of the three named in the audit brief. |
| avioweave/buildings (private) | "adopt `patchMaterial` ... when it goes public" | **Not adopted, and not actually claimed by buildings itself.** Checked `buildings/README.md` and `buildings/LAYOUT-RULES-ROADMAP.md` directly: neither mentions `avioweave/materials` at all. The adoption plan is this library's own aspiration for buildings, not something buildings' own roadmap promises — so there's no broken promise here, just an open invitation buildings hasn't picked up. |
| avioweave/weather | (not named anywhere in this library's own `docs/ADOPTION.md` or `docs/AUDIT.md`) | **No claim exists to check.** Checked `weather/README.md`, `weather/PORTABILITY-ROADMAP.md` and `weather/AUDIT.md` directly for any mention of `avioweave/materials`: none. The audit brief's premise that weather's roadmap claims materials adoption does not hold — correcting that here rather than inventing a gap. |

**Needs Lewis's decision**: only the surfaces case is a real, named-on-both-sides gap (this
library's `ADOPTION.md` and surfaces' own `README.md` both describe the same intended move, neither
side has done it). Everything else above is either intentionally deferred per this library's own
"adoption is a later task per repo" policy, or was never actually promised by the consuming repo.
Not touched in this audit: migrating surfaces' NOISE/HEX_TILING/HEIGHT_BLEND chunks into this
library is a multi-repo shader change with real visual-regression risk (surfaces has its own
`test/browser-demo.mjs --gpu` pixel checks that would need to stay green) and wasn't requested as a
bug fix — flagging it here as the one adoption item worth actually scheduling.
