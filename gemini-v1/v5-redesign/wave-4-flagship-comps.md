# Wave 4 Handoff — Flagship 3-LOD Components & `attentionGeometry` Code Split (8 Items)

> **Prerequisites & Gate:** Waves 1, 2, AND 3 MUST be `[SIGNED OFF]` in [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md).
> **Core Architectural Rule for Wave 4:** Every Flagship component MUST be **modular, parameterizable, and zero-hardcoded**!
> - Agents must be able to render individual sub-parts **standalone** OR **composed together**, toggle sections via options (`parts`, `show*`), and pass any domain labels/units/data cleanly.
> - Reuse Wave 1 (`S.plotBox`, `S.tag`, `S.bar`, glow+fade, `Ink.micro.*`), Wave 2 (`Ink.cue.*`, `Ink.fx.*`, `Ink.detail.tokens`/`attention`), and Wave 3 (`forms/*` V4 styling) — do NOT duplicate drawing primitives.

---

## 1. Item Roster (8 Reviewed Items + 2 New Split Components)

| Worker | Atlas ID | Verdict | Source & Line | Atlas Line | User Review Note / Root Cause |
|---|---|---|---|---|---|
| `W4-A` | `comp-phasePortrait` | CHANGE | `engine/comps/bio/phase-portrait.js:119` | `05-comps.js:58` | *"better design, this is too noisy, and better use of colors"* |
| `W4-A` | `comp-tissueSpecimen` | CHANGE | `engine/comps/bio/tissue-specimen.js:472,563,633-641` | `05-comps.js:94` | *"re-drawn patch, better annotation design / the µm should be shown outside the patch, better coloring as well"* |
| `W4-A` | `comp-toggleSwitch` | CHANGE | `engine/comps/bio/toggle-switch.js:283` | `05-comps.js:134` | *"re-drawn in new style"* |
| `W4-A` | `comp-lod-compare` | CHANGE | Uses `tissueSpecimen` (default), `bayesPopulation`, `rocLinked` | `05-comps.js:334` | *"re-desing in new theme & change patch to of a better quality, better annotations etc"* — inherits `W4-A` & `W4-C` upgrades! |
| `W4-B` | `comp-attentionGeometry` | CHANGE (SPLIT!) | `engine/comps/dl/attention-geometry.js:53` + `engine/comp.js` | `05-comps.js:170` | *"Very very noisy. divide into diff parts. overhaul of the table, better plot as well with less noise. re-design in new style."* + **User decision: CODE SPLIT into standalone composable components!** |
| `W4-B` | `comp-convWindow` | CHANGE | `engine/comps/dl/conv-window.js:277,430-449` | `05-comps.js:199` | *"re-design in new theme. the kernel & map looks bad and i dont even know what the matrix below kernel is ?"* (`L430-449` draws unlabeled `3×3` `products = patch × kernel`!) |
| `W4-C` | `comp-bayesPopulation` | CHANGE | `engine/comps/stats/bayes-population.js:156` | `05-comps.js:269` | *"complete overhaul"* |
| `W4-C` | `comp-rocLinked` | CHANGE | `engine/comps/stats/roc-linked.js:64` | `05-comps.js:305` | *"re-design in new theme"* |

---

## 2. Disjoint Parallel Workers (Max 3 — Claude Opus 5.5)

> **File Separation Rule:** Do NOT edit `out/asset-atlas/sections/05-comps.js` in parallel during Wave 4 (`W5-A` updates `05-comps.js` + `cli/bundle.mjs`/`fig.html` updates happen in Wave 5, though `W4-B` creates the new split JS/card files under `engine/comps/dl/` and registers them cleanly in `engine/comp.js`).

### Worker `W4-A`: Bio Flagship Components (`phasePortrait`, `tissueSpecimen`, `toggleSwitch`)
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:**
  - `engine/comps/bio/phase-portrait.js`, `engine/comps/bio/phase-portrait.card.md`
  - `engine/comps/bio/tissue-specimen.js`, `engine/comps/bio/tissue-specimen.card.md`
  - `engine/comps/bio/toggle-switch.js`, `engine/comps/bio/toggle-switch.card.md`
  - `gemini-v1/v5-redesign/reviews/w4-a/`
- **Must Consume from Waves 1–3:** W1 `S.plotBox`, `S.pip`, `S.cell`, `micro.axisPro`, `micro.quiver`, `micro.fixedPoint`, `micro.scaleBar`, `micro.dimLine`, bounded `micro.leader`, `micro.bluntArrow`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w4-a/variants.html`, `rose` + `night`):**
  Prototype 3 options for:
  1. **`tissueSpecimen` (across `s`/`m`/`l` LODs!)**: rich, cleaner organic histological tissue patch art + better H&E/fluorescence token coloring (`rose` & `night` aware) + **scale bar (`µm` or configurable `unit`) placed cleanly OUTSIDE the patch** with crisp leader/bracket annotations.
  2. **`phasePortrait`**: decluttered vector field density + clearer nullcline color hierarchy + grounded `S.plotBox` + zero text overlap.
- **Stage 2 — Production Implementation:**
  - `tissue-specimen.js`:
    - Move `M.dimLine` / scale readout (`${radius}${unit}`) **outside** `tBox` patch (`lines 633-641` -> clean outer gutter/bracket using W1 `micro.scaleBar`/`micro.dimLine` + clamped `micro.leader`). Make `unit` (default `'µm'`) & channel names configurable!
    - Upgrade `tissueChannels` / `drawRasterMap` patch quality & V4 coloring, ensuring `s`, `m`, and `l` LODs all look crisp (`comp-lod-compare`).
    - Expose toggleable parts (`showScale`, `showAnnotations`, `showChannels` / `parts`).
  - `phase-portrait.js`: Ground on `S.plotBox`, reduce quiver density / noise, assign distinct clean roles for `x`-nullcline, `y`-nullcline, trajectory, and fixed points (`micro.fixedPoint`), support custom axis labels/equations/parts.
  - `toggle-switch.js`: Redesign promoter/gene/repressor nodes in V4 Soft Pastel + 4B + W1 `micro.bluntArrow`; allow arbitrary gene/node labels (`genes: [A, B]` instead of hardcoded names) & standalone/combined views.
  - Update `.card.md` files with exact modular APIs & verify `s`/`m`/`l` LODs in `rose` + `night` + `no-chrome`.

### Worker `W4-B`: DL Flagships & `attentionGeometry` Code Split (`attentionScores`, `attentionMap`, `convWindow`)
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:**
  - `engine/comp.js`
  - `engine/comps/dl/attention-scores.js` **(NEW)** & `engine/comps/dl/attention-scores.card.md` **(NEW)**
  - `engine/comps/dl/attention-map.js` **(NEW)** & `engine/comps/dl/attention-map.card.md` **(NEW)**
  - `engine/comps/dl/attention-geometry.js` & `engine/comps/dl/attention-geometry.card.md`
  - `engine/comps/dl/conv-window.js` & `engine/comps/dl/conv-window.card.md`
  - `gemini-v1/v5-redesign/reviews/w4-b/`
- **Must Consume from Waves 1–3:** W1 `S.plotBox`, `S.table`, `micro.cell`, `micro.axisPro`, `micro.leader`; W2 `detail-attention`; W3 `forms/matrix.js` (`rows`/`cols` label conventions).
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w4-b/variants.html`, `rose` + `night`):**
  Prototype 3 options for:
  1. **Split Attention System**:
     - **`attentionScores`** (standalone clean V4 table of token `q`/`k`, dot products, and softmax weights using W1 `micro.cell` & `S.bar`/`S.table` — zero noise!).
     - **`attentionMap`** (standalone sparse V4 2D projection/vector-space plot on grounded `S.plotBox`, clear query-to-key geometry & similarity bands — zero overlapping clutter!).
     - **`attentionGeometry`** (clean composable side-by-side layout combining `attentionScores` + `attentionMap` with generous breathing room & optional `parts: ['scores', 'map']`).
  2. **`convWindow` layout**: clean grounded V4 layout for `PATCH` (input matrix), `KERNEL` (filter weights), `ELEMENTWISE PRODUCTS` (`patch × kernel` — explicitly titled & toggleable via `showProducts` / `parts`!), and `OUTPUT` (feature map) so no viewer ever wonders what any matrix is!
- **Stage 2 — Production Implementation:**
  - Create standalone `Ink.comp` entries **`attentionScores`** and **`attentionMap`** (registered in `engine/comp.js` / `Ink.comp.register` so agents can call either one independently across `s`/`m`/`l` LODs!).
  - Refactor `attentionGeometry` into a **thin, spacious composable wrapper** delegating to `attentionScores` and `attentionMap` (supporting `parts`, custom `tokens`, `q`, `keys`, `weights`, and optional `formula`).
  - Overhaul `convWindow`: replace raw `M.cell` grids (`L430-449`) with W1 V4 `micro.cell` inside grounded `S.plotBox` cards, add crisp explicit headers (`PATCH`, `KERNEL`, `PATCH × KERNEL`, `FEATURE MAP` — configurable via `labels`), add `parts: ['patch', 'kernel', 'products', 'map']` so agents can toggle `products` or render sub-blocks cleanly, and make `kernel`/`patch`/dimensions fully data-driven.
  - Document all new script files (`attention-scores.js`, `attention-map.js`) in `.card.md` and report them clearly in `PROGRESS-AND-NEW-APIS.md` so **Wave 5 (`W5-B`)** wires them into `fig.html`, `lesson.html`, `cli/bundle.mjs`, and `out/asset-atlas/index.html`.
  - Verify `rose`/`night` `s`/`m`/`l` renders + `no-chrome`.

### Worker `W4-C`: Stats Flagship Components (`bayesPopulation`, `rocLinked`)
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:**
  - `engine/comps/stats/bayes-population.js`, `engine/comps/stats/bayes-population.card.md`
  - `engine/comps/stats/roc-linked.js`, `engine/comps/stats/roc-linked.card.md`
  - `gemini-v1/v5-redesign/reviews/w4-c/`
- **Must Consume from Waves 1–3:** W1 `S.plotBox`, `S.pip`, `S.crayon`, `S.bar`, `micro.axisPro`, `micro.leader`, glow+fade; W2 `fx.condCrop` visual grammar.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w4-c/variants.html`, `rose` + `night`):**
  Prototype 3 distinct complete overhauls for **`bayesPopulation`** (`rose` + `night`):
  - `(A)` Grounded population dot/pip grid (`S.pip` in Soft Pastel tray) + split conditional posterior bar (`S.bar`) + clean stacked `\dfrac` Bayes ratio callout,
  - `(B)` Unit-square area mosaic (`crayon` TP/FP/TN/FN `hatch` only for negative/absent) + animated crop bracket into conditioned posterior strip,
  - `(C)` Dual-panel: Prior population tray on left + Posterior split tree/bar on right connected by clean directional ribbon.
  Also show **`rocLinked`** V4 grounded styling (clean linked PDF threshold slider + ROC curve panel).
- **Stage 2 — Production Implementation:**
  - `bayes-population.js`: Implement chosen overhaul; **zero hardcoded disease/screening copy** (parameterize `positiveLabel`, `negativeLabel`, `conditionLabel`, `testLabel`, `totalCount`, `prior`, `tpr`, `fpr`, and toggleable `parts: ['population', 'tree', 'posterior', 'formula']`).
  - `roc-linked.js`: Ground both threshold distribution panel and ROC curve panel on `S.plotBox` with V4 4B strokes, crayon area fills (`TPR` vs `FPR`), clean `micro.axisPro`, configurable class/metric labels, and `parts: ['dist', 'roc']` so agents can also use either half alone!
  - Update `.card.md` files and verify `s`/`m`/`l` LODs in `rose` + `night` + `no-chrome`.

---

## 3. Wave 4 Exit Checklist

1. Confirm user sign-off on `W4-A`, `W4-B`, `W4-C` (including verifying the new `attentionScores` & `attentionMap` split components!).
2. Update [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) Wave 4 to `[SIGNED OFF]`, listing:
   - Exact new script paths (`engine/comps/dl/attention-scores.js`, `engine/comps/dl/attention-map.js`) to wire in Wave 5,
   - Exact modular `parts` / `labels` / `unit` options for all 9 components (`8` existing + `2` split -> `10` total!).
