# Inkpress V4 Neon Orchestrator Handoff

**For:** Fresh Neon Orchestrator (`gemini-pro-orchestrator-neon`, `thought_level: "high"`) resuming when Claude Opus limits renew.
**Mission:** *"Help people learn easily."* Preserve locked V4 hand-drawn riso craft across remaining example types (7–10), port globally into `engine/`, pack `dist/inkpress`, cold-test on Gemini 4 Hydrogen High, and later explore other styles.

## 1. Locked Decisions & Anti-Regression Traps (Do NOT Repeat)
Source of truth for V4 look: [HANDOFF-v4-style.md](HANDOFF-v4-style.md).
- **Direct-on-plate ONLY:** Oil-pastel sky/cloud plate (`bg=pastel, pi=0.6`) + cream band (`blur 22px`, `0.7`) behind **figure/plot boxes ONLY** (normal oil-pastel bg behind bare text/equations/numbers). **Never** use collage cards/taped sheets (`Layout C`) or page-wide halftone dot screens (`dotPatch` is hero-only).
- **Soft Pastel plot ground ONLY:** Every 2D plot/matrix/table/specimen box = `shadowBox(x,y,w,h) + RisoPens.plotFill(x,y,w,h,PAL,defs) + edges()`. **Never** use flat `PAL.paper` cards (`flatCards: 0`) and **never** draw bare open-axes plots directly on oil-pastel (`ungroundedPlots: 0`). Box edges MUST be drawn or pastel stock blends into the page.
- **No flat digital bodies:** Small bodies (dots, cells, nuclei, pips) MUST use `RisoPens.cell()` + `RisoPens.blobPts()` (`flatBodies: 0`).
- **Same-pen handwritten notes & companion type scale:** `Shantell Sans 600` ONLY (**never `700`** — `fonts.css` ships `600` only, `700` faux-bolds) -> `RisoPens.pencilizeHandText(fg, PAL)` inside `window.__ink.ready` (`unpenciledHand: 0`), **`36–38 px` for outside-table hand notes**. Use **KaTeX** (`80–100 px` standalone; **`60–72 px` beside tables/plots**) for Greek math (`fonts.css` lacks `η`, etc.), and **`34–36 px` for outside-table / secondary mono labels** (floor `34 px`).
- **Stacked fractions ONLY (LOCKED):** Never write fractions with an inline slash (`a / b`, `e^z / \sum e^z`) in equations, labels, or value rows; always stack numerator over denominator via KaTeX `\frac`/`\dfrac` (or `OVER` in mono labels).
- **Interactive Lesson Chrome & Dynamic Spacing (LOCKED):** Matching **cream paper** (`PAL.paper`/`PAL.paper2`, never bright white) + V4 ink borders/riso shadows across both modes: **(1) Class reading** — pinned left column (**V4 figure + boxless 3-column `board.css` slider rows [pink symbol, aligned filled track, mono readout] + `Back / move-dots / Next` bar** below the figure, scaling together with window height) separated by `board.js`'s `20 px` `70/30` drag divider (`←`/`→`, `Home`/`End`, dblclick/`Enter` reset, `<300px`/`<240px` cover, persisted) from one 19 px reading column (`"Try it"` keeps 1 reset link; **NO** floating panes, side swapping, separate notes pane, or header buttons); Notes live in final `"Keep this"`, zero greyed-out prose, **reading line ONLY sets active step (no hover jumps)**, colored active margin bar, consistent keyed symbol colors (`z` pink, `e^z` purple, `s` plum, `p` magenta), padded cream equation cards; Think stops mask totals as `?` in both figure & prose (`Next` reveals answer first); all prose sentences recompute live under slider changes and URL slider params snap to `0.1`; cache static `plotFill` texture & `pencilizeHandText` across slider moves (`300–540 ms`, down from `700–900 ms`); **(2) Step-player** — responsive viewport scaling, `#say`/`#bar`, `t`/`h`/`n` toggles. Live sliders must avoid curve/dot label collisions, spread close axis ticks, and auto-fit long hero digits inside `dotPatch`. `render.mjs` asserts requested step/scores/divider actually match before capturing.
- **Golden alignment & centering rule (LOCKED):** optically center elements or columns (equations, hero, captions) between neighboring boundaries / plate borders and align stacked companions on one shared vertical axis with balanced left/right breathing room.
- **Gate & Checks:** `errors 0, warnings 0, pageErrors 0, flatBodies 0, flatCards 0, unpenciledHand 0, ungroundedPlots 0` (`ann-check.js`) + `2×` zoom crop eye check + `no-chrome` (`11 GiB RAM, 0 swap` -> **strictly 1 Chrome total**, `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1`).
- **Repo hygiene:** No `git commit`/`git push`; keep older `gemini-v1/v2-program/*` & `v3-program/*` marked stale (do not follow their visual rules).

## 2. Reusable V4 Kit & Approved Showcase Registry
- **Core kit:** `gemini-v1/v4-pilot/{riso-pens.js, ann-check.js, HANDOFF-v4-style.md}`
- **Set helpers:** `set2-pathology/set2-common.js`, `set4-flagships/set4-kit.js`, `set5-library-motion/{set5-kit.js, set5-motion.js}`, `set7-lesson-ui/softmax-stage.js`
- **Completed & Verified / Done (19 primary pages, Sets 1–7):**
  - **Set 1** (`set1-screening/`): `page-01-roc-threshold.html`, `page-02-ppv-prevalence.html`, `page-03-ppv-breakeven.html`
  - **Set 2** (`set2-pathology/`): `page-01-slide-to-stains.html`, `page-02-beer-lambert-od.html`, `page-03-tissue-probes.html`
  - **Set 3** (`set3-conv/`): `page-01-conv-window.html`, `page-02-conv-response.html`
  - **Set 4** (`set4-flagships/`): `page-01-toggle-switch.html`, `page-02-phase-portrait.html`, `page-03-basis-warp.html`, `page-04-attention-geometry.html`
  - **Set 5** (`set5-library-motion/`): `page-01-bio-assets-sheet.html`, `page-02-bio-machines.html`, `page-03-motion.html` (+ `shots/page-03-motion.mp4`)
  - **Set 6** (`set6-stress-tests/`): `page-01-least-squares.html`, `page-02-spatial-niche.html`, `page-03-grad-descent.html`
  - **Set 7** (`set7-lesson-ui/` — DONE, Neon + Sol 6.2 High reviewed & Hydrogen High cold-test PASSED):
    - `page-02-lesson-softmax-class.html` + `softmax-stage.js` + `render.mjs` (`class` arg) (`shots/{page-02-scores.png, page-02-think.png, page-02-divide.png, page-02-knob.png, page-02-notes.png, page-02-class-sheet.png, page-02-class-zoom.png}`) — `5` captures `0` errors, pixel-matched figure, `110` slider pairs `0` collisions (`real mouse drag` not tested in headless).
    - *(Superseded draft `page-01-lesson-softmax.html` kept as step-player reference; `shots/page-01-*` pruned.)*
  - **Set 8** (`set8-calc-table/` — **DONE & APPROVED**):
    - `page-01-table-calc.html` + `render.mjs` (`shots/{page-01-table-calc.png, page-01-sheet.png, ann-check.json}`) — centered right-hand calc column (`66 px` KaTeX stacked `\dfrac`, `34 px` mono labels, `38 px` pencilized hand note, normal oil-pastel bg behind bare text/equations), reworked `PRICE` delta sparklines, all zeros on `ann-check`.
  - **Set 9** (`set9-math-motion/` — **DONE & APPROVED**):
    - `page-01-math-motion.html` + `set9-fx.js` + `render.mjs` (`shots/{page-01-math-motion-sheet.png, page-01-math-motion.mp4}` + 8 keyframes) — Beat 0 exclusive opening title, live `gridWarp` (`A = [[2,1],[0,1.5]]`), tip-to-tail walk, stretch payoff (`2.24×`), all zeros across all 8 keyframes and 195 video frames.
  - **Set 10** (`set10-night-dark/` — **DONE & APPROVED**, **Candidate A `Tokens Night` LOCKED**):
    - Palette: `#15122B / #1F1A3D / #F5EAD3 / #9D94BC / #45D9C8 / #FF5C9A / #FFD23F / #A58BFF` with dark-aware `plotFill` (deep stock, never milky), deep indigo-black `plateShadow` (`#070512`), and dark-aware `paintBg`/`crayon`/`pencilizeHandText` (`page-01-night-compare.html` + `set10-night-kit.js`).

## 3. NEXT TO DO Queue (Strict Serial Order — 1 Worker & 1 Example Each)
Run **ONE Claude Opus 5.5 High (`effort: "high"`) worker at a time** for **ONE example** of each type below (show result to User for sign-off before advancing):

1. `[x]` **Type 8 — `"Calc by Hand" + Table` (`gemini-v1/v4-sets/set8-calc-table/`) — DONE & APPROVED:**
   - 1 page (`page-01-table-calc.html`): Soft Pastel table (`examples/table-calc.json`), reworked `PRICE` baseline+crayon delta sparklines, centered right calc column (`66 px` KaTeX stacked `\dfrac`, `34 px` mono, `38 px` hand note, normal oil-pastel bg behind bare text), all zeros on `ann-check`.

2. `[x]` **Type 9 — `Data / Math Motion + Opening Title + Transferable FX` (`gemini-v1/v4-sets/set9-math-motion/`) — DONE & APPROVED:**
   - `set9-fx.js` (`trace`, `sweep`, `travel`, `pulse`, `pop`, `focus`, `gridWarp`), Beat 0 exclusive title, live grid-warp matrix-vector multiply + tip-to-tail walk + `2.24×` payoff (`195` frames & `8` keyframes all zeros, `page-01-math-motion.mp4`).

3. `[x]` **Type 10 — `Dark Palette (night) in V4 — Palette & Color Revisions` (`gemini-v1/v4-sets/set10-night-dark/`) — DONE & APPROVED (Candidate A `Tokens Night` locked):**
   - Verified dark-aware `set10-night-kit.js` (`plotFill` deep dark stock, `plateShadow` `#070512`, dark-aware `paintBg`/`crayon`/`pencilizeHandText`) across `A/B/C` (`errors 0, warnings 0, pageErrors 0, flatBodies 0, flatCards 0, unpenciledHand 0, ungroundedPlots 0`); User picked **Candidate A (`Tokens Night`)** (`#15122B / #1F1A3D / #F5EAD3 / #9D94BC / #45D9C8 / #FF5C9A / #FFD23F / #A58BFF`) for Phase 3 global `engine/` port.

4. `[x]` **Phase 3 — Global `engine/` Port, `dist/inkpress` Pack, & Cold-Test QA — DONE:**
   - **Global port (Stage A W1–W4 + Stage B/C fixes):**
     - `engine/riso.js` (new) + `engine/tokens.{json,js}` + `engine/looks.js` (V4 oil-pastel sky & calm band behind figure/plot stocks, Soft Pastel stocks, `S.cell`/`S.plotBox`/`S.pip`/`S.crayon`, pencilized `Shantell Sans 600`, Candidate A `Tokens Night` `#070512` dark shadow & deep stock).
     - `engine/fx.js` (+7 V4 FX `trace`, `travel`, `gridWarp`, `dock`, `lens`, `pop`, `pulse` + `Ink.motion`), `engine/tiles-bio.js` (+5 `Ink.detail` bio drawers using `S.cell` with clean fallback).
     - `engine/class-shell.{css,js}` (new) + `lesson.html` + `cli/lesson.mjs` (`--format class`, `buildClassHtml`, `engine/riso.js`), `lesson/shots.mjs` (1-load multi-state + `--help` + CWD `outDir`).
     - `engine/ink.js` (`S.cell`, V4 probe checks `flatBodies`/`flatCards`/`unpenciledHand`/`ungroundedPlots`/`inlineSlashFractions`, `measuringBg` lazy-sticker guard), `engine/lesson.js` (`symEm` multi-char `sym` spacing in `stageLayout`, `ABLOCK.vector` missing-data guard).
     - `forms/{plot,table,matrix,vectors}.js` & `patterns/break-it.js` (`S.plotBox` inset/content-hugging margin clearance `>= 12 px`, `matrix/heat` & `break-it` vector `paper` knockout pills clearing `toneBehindText`).
     - `tools/lint.mjs`, `cli/lesson-lint.mjs` (stacked `\dfrac` checks + `arch` `vector` block key validation), `cli/bundle.mjs` (full script parity + `engine/riso.js`), `DESIGN.md`, `ENGINE.md`, `plugin*/SKILL.md`, `lesson/README.md`, `test/v4-engine.test.mjs`.
   - **Verified suites & pack (`node tools/pack.mjs` -> `261` files, `4.3 MB` in `dist/inkpress`):**
     - Pure-Node suites (`18` files, `84/84` subtests before lesson-cold edits; `30/30` re-verified across `lesson`, `engine-opt`, `catalog-cli`, `v4-engine`, `v3-engine-guardrails` after final edits).
     - Serial Chrome suites (`INKPRESS_MAX_BROWSERS=1`, `INKPRESS_CDP_TIMEOUT_MS=90000`, `no-chrome` before/after): `badges` (`4/4`), `tour` (`7/7`), `tools` (`17/17`), `scale` (`2/2`), `overlay` (`2/2`), `room` (`3/3`), `cli` (`14/14`).
   - **Stage B.2 Visual Regression & Stage C Cold-Test QA (`gemini-4-hydrogen`, `thought_level: "high"`):**
     - Stage B.2 contact sheet (`plot-scatter`, `table-calc`, `matrix-heat`, `det-collapse`, `night` scatter, `dense-layer` Class shell): all clean.
     - Stage C cold test built an unseen radioactive half-life `rose` plot, `night` `vectors/project` figure, and 2D projection-share `--format class` lesson with `knobs` (`a_1`, `a_2`) from packed `dist/inkpress/skills/`. Cold test surfaced `arch.blocks[*].of` lint gap, `shots.mjs` `--help`/`outDir` CWD resolution, `stageLayout` wide `sym` collision, and doc clarifications (`SKILL.md`, `lesson/README.md`) — all fixed, re-packed, and re-verified on `lesson-cold` (beats `1..7` + `sheet.png` clean with zero collisions).

## 4. Worker Prompt Protocol (Token Efficiency)
- Briefs <=25 lines with exact file paths to read (ban browsing other sets).
- Instruct workers: terse reasoning, short tool summaries, final reply <=12 lines (exact printed `ann-check` line + shot paths + `no-chrome`), max 2 single-Chrome runs (`render` once, fix, `render` final).
