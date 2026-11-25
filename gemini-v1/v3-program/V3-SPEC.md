> **STALE / SUPERSEDED (Historical V2/V3 record only):** Do NOT use visual rules here. Source of truth: [ORCHESTRATOR-HANDOFF.md](../v4-pilot/ORCHESTRATOR-HANDOFF.md) & [HANDOFF-v4-style.md](../v4-pilot/HANDOFF-v4-style.md).

# Inkpress V3 Visual & Engineering Specification

**Status:** Locked from 3-lab `premium /committee` verdict (`gemini-v1/v3-program/committee/`: Claude Fable 5.2 high 40%, GPT-6.2 Astra high 40%, Gemini 4 Carbon high 20%).
**Mission:** Make every visual clear enough for a 5-year-old to follow one focal step at a time, with crisp riso-print craft, strict theme adherence, transferable motion effects, and mechanical guardrails that fail bad frames automatically without inflating agent token usage.

---

## 1. Committee Verdict Summary & Root-Cause Matrix

| Seat | Model | Weight | Verdict | Deciding Verified Evidence |
|---|---|---|---|---|
| #1 | Gemini 4 Carbon high | 20% | Conditional Pass (Phase 1 gate first) | `cue.js:345` reverse prefix match lights whole component; `micro.js:197-289` opt-in obstacle checks; `lesson.html:12-14` nowrap ellipsis; `effects-ext.js` toy geometry |
| #2 | Claude Fable 5.2 high | 40% | Pass with Conditions (Phase 1 first) | `DESIGN.md:205-207` phantom lint rules; `lint.mjs:902-907` skips inline HTML scenes; `DESIGN.md:28-29,153` licensed dot-noise & flying balls; `SKILL.md` never cites V2 APIs |
| #3 | GPT-6.2 Astra high | 40% | Approve Phase 1 first; gate Phase 2 on Showcase B | `beat()` story contract before draw; exclusive centered intro title; thin 2px+shadow markers; flat tinted signed digits; anchor-bound `fx(name, part, p)` |

**Four Systemic Root Causes Fixed in Phase 1 (before any Phase 2 visual overhaul):**
1. **Engine craft bugs:** `cue.js:345` bidirectional `targetMatches`, muddy double `drop-shadow` in `ink.js:548-551` applied to whole containers, simultaneous top title + scene in `ink.js:2840-2849`, raw 5-6px pink circles in `cue.js:720-784`, `#say` `nowrap/ellipsis` truncation in `lesson.html:12-14`, 3-echo text ghost collisions in `lesson.js:1756-1765`.
2. **Opt-in guards & blind linters:** `micro.js` defaulted `avoidObstacles` to `false` and allowed `allowOverlap: true` / `fixed: true` to silence collisions; `DESIGN.md:205-207` rules were unimplemented; `lint.mjs` lacked `toneBehindText`, `glowLeak`, `titleExclusive`, `domTextCut`, and inline HTML `<script>` scanning.
3. **Contract traps:** `DESIGN.md` previously licensed halftone `tone1..4` behind text/pips and tiny flying dots across a crowded stage, and free scenes lacked a camera/zoom verb.
4. **Unbound motion & invisible APIs:** `effects-ext.js` drew hardcoded toy shapes with illegal print offsets; `plugin*/SKILL.md` omitted `Ink.comp`, `Ink.cue`, `Ink.micro`, `Ink.fx`.

---

## 2. Story-First "5-Year-Old" Pacing & Staging Grammar

### 2.1 Pre-Code Beat Plan (`STORY_PLAN` / `Ink.stage.compile`)
Before writing scene draw code, every multi-beat scene declares a compact beat plan validated by `Ink.stage.compile(beats)`:
```js
{
  id: 'overview',        // unique beat id
  q: 'How do all parts connect?', // <= 8 words, ONE focal question a 5-year-old follows
  focus: '*' | 'partId', // '*' only for wide overview/closing beats; else exact 1 focal anchor
  show: ['a', 'b'],      // full-alpha groups (max 3 when focus !== '*')
  cam: 'wide' | { to: 'partId', fit: 0.62, maxScale: 3.0 },
  change: 'none' | 'driverName', // at most ONE driver or camera move per beat
  mark: null | ['partId', 'LABEL'],
  hold: 1.5,             // settled read hold (s)
}
```
**Concurrency & Pacing Thresholds:**
- **Exclusive intro title (optional):** `1.85 s` (`0.35 s` in + `1.10 s` hold + `0.40 s` out) + `0.15 s` clean paper breath (`2.00 s` total), then scene-local `t = 0`. Max **4 words**.
- **Opening wide overview hold:** `>= 2.0 s` so the learner sees all connected parts calmly before zooming.
- **Camera zoom/pan:** `1.2–1.5 s` `io` (`scale` `1.0–3.2`), followed by `>= 0.8 s` settle. Never move a data driver during a camera move.
- **Post-change read hold:** `>= 1.2 s` (`>= 1.5 s` in `teach`); closing hold `>= 2.0 s`; minimum beat `>= 3.0 s`.
- **Non-focus dimming during focus/zoom beats:** `0.22` alpha (`rose`), `0.20` alpha (`night`).
- **No tiny cross-stage flying dots:** Never animate a `< 64 px` ball/patch across `> 300 px` of stage to represent a physical transfer — dim distractors and show the physical mechanism **in place** (or use a large readable `>= 44 px` numeric carry / anchor-bound `Ink.fx.link`).
- **Exact `A -> B -> A` parity:** Closing wide beat restores exact opening wide framing so coupled interaction is crystal clear.

### 2.2 New Engine Camera & Focus APIs (`engine/cue.js`)
- `['camera', targetId, { fit: 0.62, maxScale: 3.2, dur: 1.3, until, pad: 48 }]`:
  - `Ink.cue.camera(plan, t, anchors, opts)` -> `{ x, y, scale, active, target }` (pure function of `(plan, t)`, identity `{ x: 0, y: 0, scale: 1, active: false }` outside camera cues).
  - `Ink.cue.withCamera(S, cam, drawFn)` wraps foreground draw in `S.g({ x: cam.x, y: cam.y, scale: cam.scale })` and sets `S._cameraScale = cam.scale` so `Ink.micro.w` and `Ink.comp`'s `makeCueProxy` maintain crisp screen-space stroke widths (clamped to `[0.45, 2.5]`).
- `['focus', targetId, { dim: 0.22, dur: 0.6, until }]`:
  - Focuses `targetId` and dims non-matching groups cleanly to `dim` WITHOUT drawing a ring or glow.
- `['fx', fxName, targetId, opts]`:
  - Runs a registered `Ink.fx` effect bound directly to resolved `anchors` inside `Ink.cue.overlay`, participating in cue timelines & concurrency checks.

### 2.3 Canonical 6-Beat Exemplar (Showcase B — Slide to Stain Maps)
1. **Beat 0 (`0.0–2.0 s`):** Centered exclusive title `"SLIDE TO STAIN MAPS"` -> disappears completely -> `0.15 s` clean paper breath.
2. **Beat 1 (`wide`):** Calm overview of all connected components (`tissueSpecimen`, `OD` basis plot, `H`/`E` stain maps) aligned on a balanced 3-column `Ink.micro.layout` grid (`>= 56 px` gutters), `>= 2.2 s` hold.
3. **Beat 2 (`camera -> tissue.patch`):** Smooth zoom (`~2.4x`) into the tissue crypt patch while sibling panels dim to `0.15`, revealing crisp columnar epithelium, purple H nuclei, pink E cytoplasm, and white lumen.
4. **Beat 3 (`mark -> epithelium`):** Riso-native thin-shadow marker names `EPITHELIUM` with crisp clearance.
5. **Beat 4 (`in-situ light absorption`):** Dim surroundings to `0.22`; show collimated incident light rays (`I_0`) hitting and passing **directly through the zoomed tissue patch**, visibly attenuating (`I = I_0 * 10^{-OD}`) as purple nuclei & pink cytoplasm absorb wavelengths in place with live `OD` response (NO tiny flying ball, NO separate ugly cuvette bottle).
6. **Beat 5 (`camera -> odPlot`) -> Beat 6 (`wide` coupled):** Clean centered `>= 600 px` `OD_R`/`OD_G` basis plot with generous margins (zero collision with tissue), then smooth zoom back out (`1.0x`) where sweeping the tissue probe visibly drives the `OD` vector and `H`/`E` stain maps together (`>= 2.0 s` end hold).

---

## 3. Visual Craft Specifications (Rose + Night)

### 3.1 Riso-Native Annotation Markers (`Ink.micro.marker` + `Ink.cue` `mark`/`spotlight`/`annotate`)
- **Two-pass registered thin marker + subtle offset shadow** (zero SVG filters on light palettes):
  - **Pass 1 (shadow):** offset `(+2.5, +2.5) px`, stroke width `2.5 px`, `ink` at `0.18` alpha (`rose`) / `c4` at `0.24` alpha (`night`), `wobble: 0.35`, round caps.
  - **Pass 2 (primary):** `(0, 0)`, stroke width `2.25 px` (`rose`) / `2.5 px` (`night`), `c3` (focal) or `ink` (structural), `alpha: 0.96`, `wobble: 0.35`, round caps.
- **Shape selection:**
  - Rectangular targets (`box` or `shortSide >= 120 px`, including `spotlight` on light palettes): draw **4 crisp registration corner brackets** (`arm = clamp(0.18 * shortSide, 14, 34) px`, outset `8–10 px`) or rounded thin bracket frame (`r: 10`). **NEVER** draw a giant circle slicing across a square/panel or its title.
  - Compact/circular targets (`circle`): tight thin ellipse (`+8 px` outset) using the same 2-pass thin+shadow pen.
  - `underline`: thin `2.5 px` stroke + `(+2.5, +2.5)` offset shadow, `8 px` below baseline.
- **No marker glow on `night`:** `cue.js` sets `live: 0` on marker overlay groups.
- **Leaders & `annotate` (`Ink.micro.leader`):** Default label font is look `'label'` (not `'hand'`). Leader shaft stops `8 px` before the label box; label center is pushed past `[lx, ly]` along the ray (`>= 14 px` clearance) and placed through `Ink.micro.label` with obstacle avoidance ON and optional `knockout` backing (`pad: 6`).

### 3.2 Crisp Night Glow (`engine/cue.js`, `engine/ink.js`, `engine/comp.js`)
- **Downward-only `targetMatches` (`engine/cue.js`):**
  - `targetMatches(targetId, cueTarget)` returns `true` ONLY when `targetId === cueTarget || targetId.startsWith(cueTarget + '.')`.
  - When `cueTarget.startsWith(targetId + '.')` (parent container of a spotlighted child), `state()` returns `live: 0, dim: 1, hasLiveChild: true` so the parent stays at full opacity WITHOUT glowing its outer frame, hatch, or sibling sub-parts.
- **Restrained `glowCss` (`engine/ink.js`):**
  - `drop-shadow(0 0 2.5px rgba(hue, 0.65*k)) drop-shadow(0 0 8px rgba(hue, 0.24*k))`.
- **Strict focal `useGlow` gating (`engine/ink.js`):**
  - On dark palettes only, allow glow ONLY on focal elements (`text`/`num` front digits, or shapes with hue `c1..c4`/`cat1..cat4` and box area `<= 8%` of stage `1920*1080`).
  - Automatically set `skipGlow = true` on `ink`/`mute`/`paper`/`paper2` outlines, `hatch`/`tone`/`dots` pattern fills, frame rects, and large unfilled containers (`max(w,h) > 200 px` or area `> 8%` stage).

### 3.3 Clean Readable Numeric, Matrix & Bayes Cells (`Ink.micro.cell` + `DESIGN.md`)
- **Hard rule:** NEVER place halftone patterns (`tone1..4`, `dots1..4`) or `hatch` behind digits/text labels OR underneath countable pip/disc grids. (Hero-number pale patches `isHeroPatch` are explicitly exempt.)
- **`Ink.micro.cell(S, box, val, opts)`:**
  - Base fill: solid `paper` (`rose`) or `paper2` (`night`).
  - Signed tint (`opts.signed !== false`): `v > 0` -> flat `c1`, `v < 0` -> flat `c2`, `v === 0` -> `paper`/`paper2`; `fillAlpha = mix(0.10, 0.28, |v|/maxAbs)` (`rose`) / `mix(0.14, 0.34, |v|/maxAbs)` (`night`).
  - Geometric twin polarity bar: `4.5 px` bar inside bottom (`c1` solid for `+`) or top (`c2` for `−`), width proportional to `|v|/maxAbs`.
  - Registered border (`sharp: true`, `w: 'hair'` or `'fine'`, `off: false`) + crisp `ink` digit (`size >= 34`, `> 8:1` contrast).
- **Feature maps:** Solid `paper` knockout base + 5-step flat opacity (`[0, 0.16, 0.34, 0.56, 0.80]`) in `c1`/`c2`; active cell uses a `3 px` `c3` registered frame.
- **Bayes square & ratio bar:** Flat low-alpha tint (`0.12–0.16`) behind countable person discs; hollow pips on plain paper for rejected negatives (no hatch behind pips); flat solid ratio bar segments with numeric ratio on a solid `paper` pill or placed `28 px` below the bar.

### 3.4 Exclusive Centered Opening Title (`engine/ink.js` + `engine/looks.js`)
- Opt-in via `title: { text: '...', hold: 'solo' }` (or `solo: true` — mandatory for all V3 scenes; legacy `hold: 'intro'` scenes keep exact `?t=` timestamps so existing golden tests stay green).
- **Lifecycle (`hold: 'solo'`):**
  - `t in [0, 1.85 s]`: ONLY the centered title is drawn at `(960, 520)`, `size: 88` (clamped if needed), `<= 4` words, clean 2-pass display type with subtle `3 px` tint shadow and thin `120 px` `c3` rule underneath (**no `dots3` `heroPatch`** blurring monospace caps). `0..0.35 s` ease-out appear, `0.35..1.45 s` hold, `1.45..1.85 s` ease-in exit. **`sceneDef.draw` is NOT called.**
  - `t in [1.85, 2.00 s]`: `0.15 s` clean empty paper breath.
  - `t >= 2.00 s`: `sceneDef.draw(S, curT - 2.00)` runs with clean scene-local time starting at `0`. `Ink.scene` auto-accounts for `introDur = 2.0` on effective duration and `motion` hold range.
- `hold: 'stay'` is allowed ONLY on `static: true` stills (rejected on timed scenes by `--budget-check`).

### 3.5 Caption Wrapping & `flyTrail` Clearance (`lesson.html`, `engine/lesson.js`, `cli/lesson-lint.mjs`)
- **`lesson.html` `#say`:** Replace `white-space: nowrap; overflow: hidden; text-overflow: ellipsis; height: 56px` with responsive centered flexbox wrapping up to 2 lines: `min-height: 68px; max-height: 82px; padding: 8px 36px; font-size: clamp(15px, 1.5vw, 22px); line-height: 1.3; white-space: normal; overflow-wrap: break-word; text-wrap: balance; align-items: center; justify-content: center;`, `body.step #say { display: flex; }`, `body.step #stage-root { height: calc(100% - 190px); }`.
- **`engine/lesson.js` `flyTrail` & `CALCDRAW.curve`:** Replace 3 semi-transparent text ghost copies with a clean dashed arc (`w: 2, dash: [6, 5], a: 0.45`) + ONE crisp moving digit backed by an opaque `paper` pill (`fillAlpha: 0.92, padX: 10, padY: 4`). In `CALCDRAW.curve`, place `at` with `>= 48 px` horizontal clearance from `yAx[0]`, back `at` with a `paper` pill, and start `flyTrail` from `at`.
- **`cli/lesson-lint.mjs`:** Emit a soft warning when `beat.say.length > 78` chars (alongside the existing 14-word hard limit).

### 3.6 Collision-Aware Placement & Balanced Layout (`engine/micro.js`)
- Default `avoidObstacles` to `o.avoidObstacles !== false` (ON by default).
- When `fixed: true` is passed to `Ink.micro.label`, STILL test against previously placed labels and emit `S.issue('text-overlap', ...)` on collision.
- Add `o.knockoutPill` option to draw a crisp borderless `paper` pill (`fillAlpha: 0.92`) behind a label while retaining full overlap checks.
- Add `Ink.micro.layout(S, spec)`: computes centered, safe-margin-clamped slot boxes (`'1'`, `'1-1'`, `'2-1'`, `'1-2'`, `'1-1-1'`, `'hero+read'`, customizable `gap` default `56`, `top`/`bottom` inset) so scenes have balanced gutters and never drift off-center.

---

## 4. Transferable Motion Library (`engine/fx.js`) & 3-LOD Asset Contract

- **New core module `engine/fx.js`** (loaded in `fig.html` right after `engine/comp.js`, indexed by `cli/catalog.mjs`, auto-packed by `tools/pack.mjs`):
  - Registry: `Ink.fx.define(id, { use, needs, moving, focus, dur, draw(S, A, p, o) })`, `Ink.fx.run(S, id, anchors, p, opts)`, `Ink.fx.list()`, `Ink.fx.get(id)`.
  - Cue integration: `['fx', id, targetId, opts]` (and `{ to: targetId2 }` for two-anchor effects) inside `Ink.cue.overlay`.
  - All 9 transferable instrument-register effects (`reg: true`, `off: false`, zero hardcoded toy shapes):
    1. `residualSquare`: unfolds registered solid-tint square (`fillAlpha: 0.18`) between `from` point anchor and `to` predicted-point anchor on the obstacle-free side.
    2. `dualSync` (alias `link`): draws causal dashed felt tether + subtle traveling marker between any two part anchors `{ from, to }` with optional live readout carry.
    3. `pulseCascade`: directional weighted signal pulse along any anchor path/edge list (`pts` or `{ from, to }`) with tapering wake and arrival ring.
    4. `sweep`: sliding highlight window + optional hatch elimination overlaid directly onto ANY grid/array part anchor `{ x, y, w, h, rows, cols }` (`convWindow.parts.input`, tables, vectors).
    5. `basisShear`: affine transform wrapper (`drawFn` or target group) applying interpolated 2x2 matrix with clamped stroke compensation `[0.45, 2.5]` and optional determinant parallelogram overlay.
    6. `condCrop`: hatches/dims `dropBoxes` and smoothly morphs `keepBoxes` into a centered normalized proportion bar.
    7. `ghostTrail`: pure callback afterimage echoes forcing `mute: true` on echoes `k >= 1`.
    8. `ponder`: paper scrim wash + `c3` `?` medallion around any stage region / anchor.
    9. `texMorph`: term-by-term KaTeX symbolic morphing along arcs preserving colour tokens.
    - Plus `bluntArrow` thin alias delegating directly to `Ink.micro.bluntArrow` (zero duplication).
- **3-LOD Asset Floors (`engine/comp.js` + Phase 2):**
  - `S` (`<= 220 px`): crisp registered silhouette + 1 state indicator, zero text.
  - `M` (`440–680 px`): clear mechanism + 1 quantity encoding, `<= 3` labels.
  - `L` (`>= 820 px`): full Law 0 anatomy (cause + mechanism + quantity + context), smallest teachable part `>= 48 px`, digit cells `>= 56 px`.
  - `Ink.comp.define` supports optional `minBox: { s, m, l }`; when `strictLod: true` and drawn below floor, emits `S.issue('lod-fit', ...)`.

---

## 5. Mechanical Guardrails, Shared Probe Contract & Efficiency

### 5.1 Shared Probe Telemetry (`engine/ink.js` -> `tools/lint.mjs`)
`Ink.mount(...).probe(t)` exports these exact fields alongside existing probe metrics:
- `toneBehindText`: `Array<{ i, kind, str, box, fillKind }>` — any `text`/`num`/`math` box overlapping a non-`isHeroPatch` `tone1..4`/`dots1..4`/`hatch` cover without a later opaque `paper`/`paper2` cover.
- `glowCount`: integer count of SVG elements emitted with a glow filter this frame (`0` on light palettes).
- `glowAreaFrac`: `number` (`0..1`), sum/union glowing box area divided by `1920 * 1080` (`0` on light palettes).
- `titleConflict`: `boolean`, `true` iff a `title` item is visible (`a > 0.02`) alongside non-title foreground items on a `hold: 'solo'` title scene.
- `titleWords`: integer word count of `sceneDef.title.text` (`0` if absent).
- `regViolations`: `Array<{ kind: 'reg-violation' | 'small-offset', what, box }>`.

### 5.2 `tools/lint.mjs` & `cli/catalog.mjs` Hard Gates
- **`tools/lint.mjs` `evaluate()` + `runLint()`:**
  - `toneBehindText`: FAIL when `probe.toneBehindText.length > 0`.
  - `glowLeak`: FAIL on dark palettes when `glowCount > 12` or `glowAreaFrac > 0.12`.
  - `titleExclusive`: FAIL when `probe.titleConflict === true`.
  - `titleWords`: FAIL when `probe.titleWords > 4`.
  - `regViolation`: FAIL on any `reg-violation` entry in `probe.regViolations`.
  - `domTextCut`: in `runLint()`, inspect `#say, .btn, .dot, .knob` for `scrollWidth > clientWidth + 1` (zero extra browser launch).
  - Standalone `.html` `rawColour`: when `tools/lint.mjs` runs on an `.html` file without `scenes/<id>.js`, extract inline `<script>` source and also flag `String.fromCharCode(35)` hex construction.
- **`cli/catalog.mjs`:**
  - Index `engine/fx.js` under `--list fx --compact` and `--inspect fx:<id> --compact`.
  - Extend `--budget-check` to accept standalone `.html` scenes and `.beats.json` plans, failing (`exit 2`) on `allowOverlap: true`, `hold: 'stay'` in timed scenes, `String.fromCharCode(35)`, `title > 4` words, and invalid beat plans.
- **Token & VM Safety:**
  - Keep `plugin*/SKILL.md` edits ultra-compact (`<= +5` lines total across all 3 files).
  - Keep `tools/chrome.mjs` untouched and approved (`1` browser max on `11 GiB / 0 B` swap Linux VM); never run parallel Chrome instances or attach browser MCP sidecars to workers.

---

## 6. Phase 2 Parallel Visual Studio Ownership (Reference Only)
1. **Thread 1 — Showcase A + Bayes + ROC:** `gemini-v1/v2-showcase/showcase-a-screening.html`, `engine/comps/stats/{bayes-population,roc-linked}.js` *(Shots 03, 04, 06, 09, 12)*
2. **Thread 2 — Showcase B + Tissue Specimen:** `gemini-v1/v2-showcase/showcase-b-pathology.html`, `engine/comps/bio/tissue-specimen.js` *(Shot 08 + 6-beat exemplar)*
3. **Thread 3 — Showcase C + Conv Window + Conv Kernel:** `gemini-v1/v2-showcase/showcase-c-conv-reuse.html`, `engine/comps/dl/conv-window.js`, `gemini-v1/neon-tests/dl/conv-kernel.*` *(Shots 05, 07)*
4. **Thread 4 — Remaining Flagships + Golden Sheet:** `engine/comps/bio/{toggle-switch,phase-portrait}.js`, `engine/comps/math/basis-warp.js`, `engine/comps/dl/attention-geometry.js`, `gemini-v1/v2-showcase/golden-sheet.html` *(Shot 02)*
5. **Thread 5 — Detailed Library & Motion Lab:** `gemini-v1/library-expansion/{parts-ext.js,tiles-ext.js,catalogue-ext.html}`, `gemini-v1/motion-lab/{effects-ext.js,cuts-demo.html}` *(Shots 10, 11)*
6. **Thread 6 — Domain Stress-Tests:** `gemini-v1/neon-tests/{bio/spatial-niche.*,bio/he-unmix-film.js,stats/least-squares.*}` and remaining `gemini-v1/neon-tests/` files *(Shots 01, 13, 14)*
```
