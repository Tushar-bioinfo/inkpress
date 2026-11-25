# Wave 5 Handoff — Atlas Sync, Docs/Skills, `dist/inkpress` Pack & Full QA (1 Remaining Item + Integration)

> **Prerequisites & Gate:** Waves 1, 2, 3, AND 4 MUST ALL be `[SIGNED OFF]` in [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md).
> **Execution Order inside Wave 5:**
> - **Stage 1 (Parallel `W5-A` + `W5-B` wiring):** `W5-A` updates Atlas sections (`03..07`, `index.html`) + `DESIGN.md`/`ENGINE.md`/`cards/index.md`/`plugin*/SKILL.md`, while `W5-B` updates `cli/*`, HTML entrypoints (`fig.html`, `lesson.html`, `scene.html`, `gallery.html`, `parts.html`, `strip.html`), and tests (`test/v4-engine.test.mjs`, `test/catalog-cli.test.mjs`).
> - **Stage 2 (`W5-B` after `W5-A` finishes):** Run `node tools/pack.mjs` so `dist/inkpress/` gets the final engine, new split comps, AND updated `SKILL.md`/docs, then run the full Node + serial Chrome + Atlas verification sweep!

---

## 1. Item & Integration Scope

| Worker | Item / Target | Verdict / Scope | Exact Files & Actions |
|---|---|---|---|
| `W5-A` | `lesson-chrome-preview` | **DISCARD** | Remove preview card from `out/asset-atlas/sections/07-motion-fx-cues-lesson.js:1683` and remove `<link rel="stylesheet" href="../../engine/class-shell.css">` from `out/asset-atlas/index.html:9`. **Keep** `engine/class-shell.{css,js}` & `lesson.html` functional for CLI `--format class`. |
| `W5-A` | Atlas `03..07` & `index.html` refresh | Sync all visual cards | - `03-parts-stickers-tiles.js`: verify `part-wheel`, `tile-table` (locked design), `blocks-op`, `blocks-bars` cards match final Wave 1/3 APIs.<br>- `04-details-bio-dl.js`: verify `detail-tokens`, `detail-attention`, `detail-receptor` (end glow + `night`), `detail-synapse` (`night`) cards.<br>- `05-comps.js`: add standalone cards for **`attentionScores`** and **`attentionMap`** alongside refactored `attentionGeometry`, update `convWindow`, `phasePortrait`, `tissueSpecimen`, `toggleSwitch`, `bayesPopulation`, `rocLinked`, and `comp-lod-compare` (`s`/`m`/`l`).<br>- `06-forms-patterns.js`: add `rows`/`cols` axis labels + `api:` docs to **`form-matrix-grid`** (`L437`) and **`form-matrix-heat`** (`L479`), refresh **`form-flow-snake`** (`L346`) with informative inter-stage deltas, refresh `blocks`, `matrix/multiply`, `plot/*`, `table/*`, `tree`, `whole`, `pat-*`, `pat-tour` demos.<br>- `07-motion-fx-cues-lesson.js`: refresh `fx-*` (enlarge `fx-gridWarp` zoom scale `U`, clear `fx-travel` text spacing, `fx-basisShear` bigger object), overhaul `motion-easings-curves` (`L804` less noise), refresh `cue-*` (slower/bigger/readable `Y` in `cue-travel` `L1290-1318`, unified `cue-glow` & `cue-spotlight`), update `lesson-cuts-guide` (`L1579`) and `lesson-calc-q-styles` (`L1606-1679` — replace static `?` schematic with real Wave 2 V4 `?` mark!). |
| `W5-A` | Docs, Cards & Skills | Agent discoverability | Update `DESIGN.md`, `ENGINE.md`, `cards/index.md`, `plugin/SKILL.md`, `plugin-motion/SKILL.md`, `plugin-lesson/SKILL.md` so downstream teaching agents know:<br>- All Wave 1–4 modular/composable options (`attentionScores` + `attentionMap`, `convWindow` `parts`, `matrix` `rows`/`cols`, `flow/snake` deltas, `tissueSpecimen` external scale/unit, `bayesPopulation` / `rocLinked` / `toggleSwitch` `parts` & custom labels),<br>- Global glow+fade (no circling), new `Ink.micro.*` bounded leaders & cells, discarded `brush.bold`/`brush.dry`. |
| `W5-B` | Entrypoints, CLI & Tests | Wiring + Pack + Full QA | - Wire `engine/comps/dl/attention-scores.js` & `attention-map.js` into `out/asset-atlas/index.html` (coordinate script list with `W5-A` or `W5-B` owns `<script>` tags cleanly), `fig.html`, `lesson.html`, `cli/bundle.mjs`, `cli/kit.mjs`, `cli/catalog.mjs`.<br>- Add/update assertions in `test/v4-engine.test.mjs` & `test/catalog-cli.test.mjs` covering: removed `brush.bold`/`dry` fallback, non-circling symmetric `rose`/`night` focus glow+fade, bounded `micro.leader`, `tile('table')` `toneBehindText === 0`, `matrix/heat` zero `\det A` hardcode, `attentionScores` + `attentionMap` split registration.<br>- Run `node tools/pack.mjs` → `dist/inkpress/`.<br>- Run ALL 18 pure-Node tests + ALL 7 serial Chrome tests + `window.__atlas.verifySection()` across all 7 Atlas sections in both `rose` and `night`, plus capture final contact sheets for user sign-off! |

---

## 2. Disjoint Workers (Max 2 — Claude Opus 5.5 Medium)

### Worker `W5-A`: Atlas Sections (`03..07`), Cards Index & Plugin Docs
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "medium"`, `isolation: "shared"`
- **OWNED FILES:**
  - `out/asset-atlas/sections/03-parts-stickers-tiles.js`, `04-details-bio-dl.js`, `05-comps.js`, `06-forms-patterns.js`, `07-motion-fx-cues-lesson.js` (plus `01`/`02` minor API alignment if needed)
  - `DESIGN.md`, `ENGINE.md`, `cards/index.md`, `plugin/SKILL.md`, `plugin-motion/SKILL.md`, `plugin-lesson/SKILL.md`
  - *(Do NOT edit `out/asset-atlas/index.html`, `cli/*`, `test/*`, or `dist/*` — `W5-B` owns script wiring & packing!)*
- **Note:** No 3-variant prototype gate needed here (all visual choices are already locked in Waves 1–4), unless a specific Atlas card layout looks unclear in `verifySection`.

### Worker `W5-B`: HTML/CLI Script Wiring, Tests, `node tools/pack.mjs` & Full QA Sweep
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "medium"`, `isolation: "shared"`
- **OWNED FILES:**
  - `out/asset-atlas/index.html` (remove `class-shell.css` on `:9`, wire new `attention-scores.js` / `attention-map.js` script tags)
  - `fig.html`, `lesson.html`, `scene.html`, `gallery.html`, `parts.html`, `strip.html`
  - `cli/bundle.mjs`, `cli/kit.mjs`, `cli/lesson.mjs`, `cli/catalog.mjs`, `tools/lint.mjs`, `tools/pack.mjs`
  - `test/v4-engine.test.mjs`, `test/catalog-cli.test.mjs` (and any test expectations impacted by discarded `brush.bold`/`dry` or new split comps)
  - `dist/inkpress/**` (via `node tools/pack.mjs` ONLY AFTER `W5-A` completes!)
- **Mandatory Verification Commands (Stage 2, after `W5-A` finishes + `node tools/pack.mjs`):**
  1. Pure-Node suite (all 18 files):
     `node --test test/v4-engine.test.mjs test/v3-engine-guardrails.test.mjs test/v2-visual-engine.test.mjs test/forms1.test.mjs test/forms2.test.mjs test/forms3.test.mjs test/patterns.test.mjs test/lesson.test.mjs test/tiles-core.test.mjs test/tiles-bio.test.mjs test/detail-net.test.mjs test/detail-tissue.test.mjs test/tour.test.mjs test/catalog-cli.test.mjs test/story.test.mjs test/openings.test.mjs test/profile.test.mjs test/recipes.test.mjs`
  2. Serial Chrome suite (`no-chrome` before & after):
     `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node --test test/badges.test.mjs test/room.test.mjs test/overlay.test.mjs test/engine-opt.test.mjs test/scale.test.mjs test/cli.test.mjs test/tools.test.mjs`
  3. Atlas full sweep (1 Chrome load iterating `verifySection` across `01-foundations`..`07-motion-fx-cues-lesson` in both `rose` & `night`, plus fresh side-by-side PNGs in `out/asset-atlas/verify/`).

---

## 3. Wave 5 Exit Checklist

1. Confirm `0` errors across all 7 Atlas sections (`rose` & `night`) and all Node + Chrome tests passing.
2. User visually inspects refreshed `out/asset-atlas/index.html` (`?theme=both`) and final verify sheets.
3. Mark Wave 5 `[SIGNED OFF]` in [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) — **Inkpress V5 Engine Redesign Complete!**
