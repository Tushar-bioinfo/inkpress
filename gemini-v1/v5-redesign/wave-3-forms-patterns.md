# Wave 3 Handoff — Forms, Story Motion Patterns & Tour (22 Items)

> **Prerequisites & Gate:** Waves 1 AND 2 MUST be `[SIGNED OFF]` in [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md). Inject Wave 1 (`S.*`, glow+fade, `Ink.micro.*`) and Wave 2 (`Ink.cue.*`, `Ink.fx.*`, `Ink.detail.tokens`/`attention`, `?` mark) APIs + migration rules into every Wave 3 Opus 5.5 brief.

---

## 1. Item Roster (22 Reviewed Items)

| Worker | Atlas ID | Verdict | Source & Line | Atlas Line | User Review Note / Root Cause |
|---|---|---|---|---|---|
| `W3-A` | `form-matrix-grid` | CHANGE | `forms/matrix.js:277-317,333` | `06-...js:437` | *"make sure it comes with label options above or on side to say what cols or rows represent - agents should have the option to put in those to give an idea of what even is a col / row"* |
| `W3-A` | `form-matrix-multiply` | CHANGE | `forms/matrix.js:366-580` | `06-...js:458` | *"change colors in both a bit, better design & bigger as well"* |
| `W3-A` | `form-matrix-heat` | CHANGE | `forms/matrix.js:250,582-639` | `06-...js:479` | *"complete overhaul of design, style, need to give agent options to put labels to show what rows/cols even mean or are"* + **remove hardcoded `\det A` (`L250`)** + replace `tone1..4` & floating pills with V4 `micro.cell`/crayon |
| `W3-A` | `form-plot-scatter` | CHANGE | `forms/plot.js:230` | `06-...js:505` | *"re-design, also i dont like how it circles all. too noisy"* — **remove circling `focusMark`**, use W1 glow+fade |
| `W3-A` | `form-plot-bar` | CHANGE | `forms/plot.js` | `06-...js:551` | *"re-design in new theme"* (use W1 `S.bar`/crayon + `S.plotBox`) |
| `W3-A` | `form-plot-projections` | CHANGE | `forms/plot.js` | `06-...js:576` | *"re-design in new theme"* |
| `W3-A` | `form-table-typed` | CHANGE | `forms/table.js:109-252` | `06-...js:629` | *"re-design in new theme"* |
| `W3-A` | `form-table-lookup` | CHANGE | `forms/table.js:211-249` | `06-...js:647` | *"re-design in new theme"* (softer V4 row/col band highlights) |
| `W3-A` | `form-table-calc` | CHANGE | `forms/table.js:58-71,211-250` | `06-...js:666` | *"re-design in new theme"* |
| `W3-B` | `blocks-op` | CHANGE | `forms/blocks.js:1002-1008` | `03-...js:774` | *"drawn in new style"* (replaces felt circle `fc:'c4'`) |
| `W3-B` | `blocks-bars` | CHANGE | `forms/blocks.js:1024-1042` | `03-...js:797` | *"drawn in new style"* (uses `S.plotBox` + W1 `S.bar`) |
| `W3-B` | `form-blocks` | CHANGE | `forms/blocks.js:1119` | `06-...js:214` | *"re-design in new theme & more detailed assets used, matching the color theme"* (upgrade using W1/W2 tiles/details!) |
| `W3-B` | `form-flow-snake` | CHANGE | `forms/flow.js:521-774,777` | `06-...js:346` | *"good visuals but not really informative abt whats happening"* — add inter-stage transformation cues, step numbers/deltas, & clearer progression |
| `W3-B` | `form-tree-topdown` | CHANGE | `forms/tree.js:110-162` | `06-...js:685` | Upgrade with W1 `S.tag` + `S.plotBox` + 4B links |
| `W3-B` | `form-whole-grid` | CHANGE | `forms/whole.js:270` | `06-...js:875` | *"remove the circling effect, instead add simple glow and light fade for non attention stuff when that happens"* |
| `W3-C` | `pat-build-up` | CHANGE | `patterns/build-up.js:58` | `06-...js:901` | *"rmv circling effect - use glow / fade effects"* |
| `W3-C` | `pat-follow-one` | CHANGE | `patterns/follow-one.js` | `06-...js:924` | *"poor transitions, re-design"* |
| `W3-C` | `pat-compare-two` | CHANGE | `patterns/compare-two.js` | `06-...js:966` | *"overhaul"* |
| `W3-C` | `pat-one-driver` | CHANGE | `patterns/one-driver.js` | `06-...js:987` | *"re-design in new theme"* |
| `W3-C` | `pat-break-it` | CHANGE | `patterns/break-it.js` | `06-...js:1010` | *"re-design in new theme"* (preserve `toneBehindText === 0`) |
| `W3-C` | `pat-worked-calc` | CHANGE | `patterns/worked-calc.js` | `06-...js:1044` | *"better colors"* |
| `W3-C` | `pat-tour` | CHANGE | `engine/tour.js:148,241,262,558` | `06-...js:90-120,1069` | *"re-design in new theme"* |

---

## 2. Disjoint Parallel Workers (Max 3 — Claude Opus 5.5)

> **File Separation Rule:** Do NOT edit `out/asset-atlas/sections/*.js` during Wave 3 (`W5-A` updates `03` & `06` cleanly after Wave 4). Build fast side-by-side HTML review harnesses in `gemini-v1/v5-redesign/reviews/w3-{a,b,c}/` calling the live `forms/` & `patterns/` modules.

### Worker `W3-A`: `forms/matrix.js`, `forms/plot.js`, `forms/table.js`
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:** `forms/matrix.js`, `forms/plot.js`, `forms/table.js`, `gemini-v1/v5-redesign/reviews/w3-a/`
- **Must Consume from Waves 1–2:** W1 `S.plotBox`, `S.bar`, `S.table`, glow+fade, `Ink.micro.cell`, `Ink.micro.label`/`knockout`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w3-a/variants.html`, `rose` + `night`):**
  Prototype 3 options for:
  1. **`matrix/heat` & `matrix/grid` + prominent `rows` / `cols` headers & side role labels** (zero `tone1..4`, zero floating white pills, zero hardcoded `\det A`).
  2. **`plot/scatter` + `plot/projections`** using W1's non-circling glow+fade focus and V4 `S.pip`/crayon markers.
  3. **`table/lookup` + `table/calc`** highlight band treatment (replacing flat solid color blocks with V4 crayon/pencil emphasis).
- **Stage 2 — Production Implementation:**
  - `forms/matrix.js`:
    - Complete V4 overhaul of `heat` (uses `micro.cell`/V4 crayon heat cells + zero `toneBehindText`).
    - Remove forced `\det A` hardcoding (`L250` — only show `compute` readout if explicitly passed or computed from `params.op`).
    - Upgrade `drawAxisLabels` (`rows`, `cols`, optional `rowRole`/`colRole`/`names` strings/objects) so row & column meanings read crisply above and to the left without clipping `S.plotBox` margins (`>= 12 px` outer margin).
    - Enlarge & recolor `multiply` operands in both `rose` & `night`.
  - `forms/plot.js`: Replace circling `focus` with W1 glow+fade across `scatter`, `bar`, `projections`; upgrade `bar` & projection residuals to V4 style; make `series[*].name` tolerate digits cleanly if safe (`plot/line` guardrail check).
  - `forms/table.js`: Align `typed`, `lookup`, `calc` with `W1-A` `S.table`/V4 styling & `W3-C` `worked-calc` coherence (support multi-column/flexible `calc` cleanly if easy without breaking schema).
  - Verify `node --test test/forms1.test.mjs test/forms2.test.mjs test/forms3.test.mjs test/v4-engine.test.mjs` + final `rose`/`night` sheet + `no-chrome`.

### Worker `W3-B`: `forms/blocks.js`, `forms/flow.js`, `forms/tree.js`, `forms/whole.js`
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:** `forms/blocks.js`, `forms/flow.js`, `forms/tree.js`, `forms/whole.js`, `gemini-v1/v5-redesign/reviews/w3-b/`
- **Must Consume from Waves 1–2:** W1 `S.tag`, `S.bar`, `S.plotBox`, glow+fade, `Ink.micro.bluntArrow`/`leader`; W2 `Ink.detail.tokens`/`attention` & updated `Ink.detail.*`/`Ink.tile.*`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w3-b/variants.html`, `rose` + `night`):**
  Prototype 3 options for:
  1. **`form-flow-snake` causal clarity** — e.g. `(A)` pill delta tags + directional flow arrows along bends, `(B)` mini input->output preview chips on connectors + active stage glow, `(C)` numbered stage medallions + animated packet/ribbon cue showing what transforms at each hop.
  2. **`form-blocks` + `blocks/op` + `blocks/bars`** (using richer V4 detail drawers/tiles/bars inside grounded `S.plotBox` cards).
  3. **`form-whole-grid`** (W1 glow+fade focus replacing circling discs).
- **Stage 2 — Production Implementation:**
  - `forms/blocks.js`: Upgrade `op`, `bars`, and block renderers (`image`, `map`, `mask`, `encoder`, `unet`, `tokens`, etc.) to compose W1/W2 V4 tiles/details cleanly inside grounded `S.plotBox` frames. Keep every block independently toggleable/parameterizable.
  - `forms/flow.js`: Add optional per-edge / inter-stage transition metadata (`delta`, `via`, `op`, `step`) in `snake` (and keep `row`/`cycle` compatible) so agents can show **what happens between stages**, not just static boxes.
  - `forms/tree.js`: Upgrade `topdown` using W1's redesigned `S.tag` + `S.plotBox` + crisp V4 connectors.
  - `forms/whole.js`: Replace circling waffle/grid discs with W1 glow+fade (glow focused group, dim unfocused groups gently) + V4 `S.pip`/crayon discs.
  - Verify `node --test test/forms1.test.mjs test/forms2.test.mjs test/forms3.test.mjs` + final `rose`/`night` sheet + `no-chrome`.

### Worker `W3-C`: `patterns/*.js` & `engine/tour.js`
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:** `patterns/build-up.js`, `patterns/follow-one.js`, `patterns/compare-two.js`, `patterns/one-driver.js`, `patterns/break-it.js`, `patterns/worked-calc.js`, `engine/tour.js`, `gemini-v1/v5-redesign/reviews/w3-c/`
- **Must Consume from Waves 1–2:** W1 glow+fade; W2 `Ink.cue.*` & `Ink.fx.*` & `Ink.motion.*`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w3-c/variants.html`, `rose` + `night`):**
  Prototype 3 options for:
  1. **`pat-compare-two` overhaul** (side-by-side grounded comparison staging + delta highlight + clean alignment).
  2. **`pat-follow-one` transitions** (smooth eased step handoffs + glow spotlight vs abrupt jumps).
  3. **`pat-build-up` + `pat-worked-calc` + `pat-tour` badges/colors** (showing non-circling glow+fade in `rose` & `night`).
- **Stage 2 — Production Implementation:**
  - `patterns/build-up.js`: Switch focus signaling from felt circling to W1 glow + gentle dim-fade on non-focused elements.
  - `patterns/follow-one.js`: Replace abrupt jumps with smooth eased cross-fades/glides (`Ink.motion` / W2 cues).
  - `patterns/compare-two.js`: Complete V4 overhaul (balanced split slots, synchronized diff highlight, optional diff badge/connector).
  - `patterns/one-driver.js`, `patterns/break-it.js`, `patterns/worked-calc.js`: V4 theme polish, better `worked-calc` step/term colors across `rose` & `night`, zero `toneBehindText` on `break-it`.
  - `engine/tour.js`: Replace old solid felt token dots (`L262`) & tick circles (`L148`) with V4 `S.pip`/badge styling and smooth overview->stop transitions.
  - Verify `node --test test/patterns.test.mjs test/tour.test.mjs test/story.test.mjs test/recipes.test.mjs` + final `rose`/`night` sheet + `no-chrome`.

---

## 3. Wave 3 Exit Checklist

1. Confirm user sign-off on `W3-A`, `W3-B`, `W3-C`.
2. Update [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) Wave 3 to `[SIGNED OFF]`, recording:
   - Exact `matrix` (`rows`, `cols`, `rowRole`, `colRole` / labels) & `heat` options (confirming `\det A` hardcode removed),
   - Exact `flow/snake` new inter-stage label/cue options,
   - Exact `forms/{plot,table,blocks,tree,whole}` & `patterns/*` & `tour.js` new options/behaviors for Wave 4 Flagship Comps & Wave 5 Atlas/Docs.
