# Report 02: Visual Storytelling Grammar, Domain Stress-Tests, Library Expansion & Agent Tools

> **Missing Brief Notice:** Checked remote Box folder via `rclone lsf box:cross_device/extra/ | grep -i brief` &rarr; `NO_BRIEF_FOUND`. Per instructions, this work is grounded directly on [DESIGN.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/DESIGN.md), [ENGINE.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/ENGINE.md), and the live Inkpress codebase at commit `44aee4b`, strictly isolated inside [gemini-v1/](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1).
>
> **Companion Links:** [Showcase Hub (index.html)](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/index.html) &middot; [Report 01: Architecture & Optimizations](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/01-architecture-and-optimizations.md) &middot; [Wave 3 Visual QA Scorecard](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/qa-visual-audit.md)

---

## 1. YouTube Visual Storytelling &rarr; Inkpress Felt Grammar

From [research/yt-visual-grammar.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/research/yt-visual-grammar.md), Inkpress shares core pedagogical principles with top technical animation channels (*3Blue1Brown, StatQuest, Welch Labs, Artem Kirsanov, Reducible, Primer, Visually Explained, Mutual Information, Sebastian Lague*), while enforcing stricter risograph constraints (`S.*` wobbled strokes, `+8/+8` misregistration, `tone1..4` quantity halftones, `hatch` negation/blocks, `>= 34 px` typography, `<= 12` stage words, zero boxed info cards, zero gradients):

| Channel Idiom | Raw Translation Risk | Inkpress-Native Solution Prototyped |
|---|---|---|
| 3B1B `TransformMatchingTex` &amp; Pause-and-Ponder | Formula swaps / small boxed notes | `Ink.fx.texMorph` (parabolic token flight preserving `\ca..\cd`) &amp; `Ink.cuts.ponder` (`paper` scrim + `font:'hand'` + `c3 ?` medallion) |
| 3B1B Area Shear &amp; Bayes Conditional Square | Gradients / 4+ hues / empty borders | `Ink.fx.basisShear` / `Ink.part('basisFrame')` (`tone2` positive det vs `hatch` flipped orientation) &amp; `Ink.part('bayesSquare')` / `Ink.cuts.condCrop` |
| StatQuest Overlapping Curves, ROC &amp; Residuals | Side-by-side dead center (`DESIGN.md` &sect;2) | `Ink.cuts.dualSync` (travelling `c3` causal felt tether), `Ink.tile('dist')`, `Ink.part('rocDial')`, `Ink.fx.residualSquare`, `Ink.part('urn')`, `Ink.part('splitTree')` |
| Welch Labs Receptive Patches &amp; Attention | Dense unscaled grids / CSS blurs | `Ink.part('receptivePatch')`, `Ink.tile('kernel')`, `Ink.tile('attention')` (`tone1..4` weights + `hatch` causal mask) |
| Artem Kirsanov Phase Portraits, Spikes &amp; GRNs | Neon CSS glow on light paper; gradients | `Ink.part('phasePlane')` (nullclines + vector field + attractors), `Ink.fx.pulseCascade`, `Ink.part('geneCircuit')`, `Ink.fx.bluntArrow` (`--\|` repression), `Ink.tile('gradField')` |
| Reducible / Primer Swarms &amp; Sweeps | `Math.random()` particles / tiny labels | `Ink.cuts.sweep` (`c4` bracket + `hatch` elimination), `Ink.fx.ghostTrail`, `Ink.tile('hist')`, seeded `Ink.hash01` `S.dot` swarms |

---

## 2. Neon High Domain Stress-Tests (`9` Complete Works) &amp; Aggregated API Friction Ledger

Three independent `gemini-4-neon` (High) builders stressed Inkpress across authentic mathematical domains strictly inside [gemini-v1/neon-tests/](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests):

| Domain | Deliverable (`gemini-v1/neon-tests/...`) | Kind / Pattern | Core Mathematical Concept &amp; Driver | QA Grade (Pre &rarr; Post Polish) |
|---|---|---|---|---|
| **DL** | [dl/attention-film.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/attention-film.js) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/attention-still-rose/sheet.png) &middot; [page](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/attention-page/attention-film.html) | v8 `Ink.lesson` (5 beats) | Scaled dot-product attention `matvec &rarr; div(&radic;2) &rarr; exp &rarr; sum &rarr; matvec`; live `q2` shifts max weight to `t_2` (`0.63`) | `FAIL (P0)` &rarr; **`PASS`** (`P0-1` fixed via `think` + `q2` hold) |
| **DL** | [dl/conv-kernel.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/conv-kernel.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/conv-kernel-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/conv-kernel-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/conv-kernel-sheet-rose.png) | `one-driver` | 5&times;5 halftone image &times; 3&times;3 Sobel kernel (`pos = 0..8`, inner products `-7 &rarr; 1 &rarr; 3`) | Sheet **`PASS`** / Stills `MINOR` |
| **DL** | [dl/grad-descent.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/grad-descent.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/grad-descent-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/grad-descent-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/grad-descent-sheet-rose.png) | `break-it` | Quadratic bowl (`a=1, b=5`), sweeps `eta: 0.08 &rarr; 0.48` past `2/b = 0.40` (`L: 0.38 &rarr; 114.81`) | `MINOR` (clipped arrow pad / `ETA`) |
| **Stats** | [stats/bayes-square.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/bayes-square.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/bayes-square-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/bayes-square-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/bayes-square-sheet-rose.png) | `one-driver` | Proportional Bayes area mosaic (`p: 0.02 &rarr; 0.30`, `sens=0.90, spec=0.85`, `PPV: 10.9% &rarr; 72.0%`) | **`3/3 PASS`** |
| **Stats** | [stats/threshold-roc.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/threshold-roc.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/threshold-roc-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/threshold-roc-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/threshold-roc-sheet-rose.png) | `one-driver` | Threshold `tau: 0.0 &rarr; 1.8` synced via causal tether to ROC (`AUC = 0.89`, `TPR 96.1% &rarr; 36.2%`) | **`3/3 PASS`** |
| **Stats** | [stats/least-squares.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/least-squares.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/least-squares-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/least-squares-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/stats/least-squares-sheet-rose.png) | `break-it` | High-leverage outlier `pull: 0.0 &rarr; 4.5`, squared `e_i^2` boxes (`SSE: 2.84 &rarr; 10.21`, `b: 0.35 &rarr; 0.04`) | **`3/3 PASS`** |
| **Bio** | [bio/he-unmix-film.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/he-unmix-film.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/he-unmix-still-rose/sheet.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/he-unmix-still-night/sheet.png) &middot; [page](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/he-unmix-page/he-unmix.html) | v8 `Ink.lesson` (5 beats) | Beer&ndash;Lambert H&amp;E optical density unmixing (`matvec + relu` clamp, live `odR` knob) | `MINOR` (`NET /` crumb, baseline hold) |
| **Bio** | [bio/gene-circuit.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/gene-circuit.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/gene-circuit-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/gene-circuit-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/gene-circuit-sheet-rose.png) | `break-it` | Bistable genetic toggle switch `u: 0 &rarr; 1.5` past fold `u_c &approx; 0.60`, blunt-T inhibition (`A*: 0.06 &rarr; 5.50`) | Sheet **`PASS`** / Stills `MINOR` |
| **Bio** | [bio/spatial-niche.slot.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/spatial-niche.slot.js) &middot; [rose](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/spatial-niche-rose.png) &middot; [night](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/spatial-niche-night.png) &middot; [sheet](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/spatial-niche-sheet-rose.png) | `one-driver` | 18-cell ROI radial niche sweep `r: 35 &rarr; 105 &micro;m`, CD8+ T-cell enrichment (`k: 0 &rarr; 14`, `N_T: 0 &rarr; 5`) | `MINOR` (`>4` mixed hues) |

### Aggregated Inkpress API &amp; Domain Friction Ledger (`dl/`, `stats/`, `bio/` `BUILD-NOTES.md`)
1. **`tools/chrome.mjs` CDP deadlock:** All 3 builders hit 7&ndash;10+ min Chrome hangs until wrapping each CLI call in `timeout -k 5s 40s` with retry (builds then completed in `1.6&ndash;5.1 s`).
2. **`ABLOCK.net` runtime crash (`engine/lesson.js:2210`):** Passes `ink lesson lint` (`0` errors) on `ops`-only lessons, then throws `TypeError` in Chrome when `ctx.lay` is absent (`bio/BUILD-NOTES.md`).
3. **Hardcoded `"NET / ..."` breadcrumb prefix (`engine/lesson.js`):** Forces `NET / UNMIX`, `NET / SCORE`, `NET / CLAMP` across non-neural-net topics (`dl/`, `bio/`), and consecutive `['stage', ...]` beats freeze the crumb (`attention-film` `b2..b5`).
4. **`rowTex`/`colTex` `#`-only indexing &amp; missing `lmath` ops (`engine/lesson.js`, `engine/lmath.js`):** No named biological/channel labels (`R, G, B` or `H, E`), and `lmath.ops` lacks `log10`, `inv`/`pinv`, and `erfc`/`normCdf` (forcing `threshold-roc.slot.js` to duplicate Abramowitz-Stegun `erfc`).
5. **Complex multi-term `stage` crashes (`attention-film` Beat 3):** Nesting scaled context objects inside `['stage', ...]` beside arithmetic triggered `Cannot read properties of null (reading 'style')` / `s < 0.1` until simplified.
6. **Pattern / Slot Ergonomics:** `one-driver.js:66` static `rLabel` overlaps 5-char hero numbers when `readoutLabel` exceeds ~`170 px` (`P(D\mid +)`); `break-it.js` omits the live numeric driver readout beneath the timed dial; `S.axes` rightmost x-tick clips panel bounds without explicit `50 px` padding; `S.arrow` lacks a blunt-T (`--|`) repression head; `cli/build.mjs` lacks `--format sheet` for slots; `cards/slot.md` leaves `state.reveal` intro gating undocumented; fixed-background `true:he.*` / `true:fluo.*` tokens conflict visually against adaptive `c1..c4` or dark `night` substrates when mixed in one ROI.

---

## 3. Expanded Primitives &amp; Motion Lab (`library-expansion/` &amp; `motion-lab/`)

All 24 primitives run live in Inkpress's genuine felt/riso engine, pass `Ink.probe` with **0 issues**, and render in [catalogue-ext.html](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/library-expansion/catalogue-ext.html) and [cuts-demo.html](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/motion-lab/cuts-demo.html):

### 3.1 `8` Expanded `Ink.part` Primitives ([parts-ext.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/library-expansion/parts-ext.js))
- `bayesSquare` (`prior, tpr, fpr, cond, c, negC, ansC`) &mdash; conditional area mosaic + evidence crop
- `phasePlane` (`fn, state, t, nullclines, c, altC, ansC`) &mdash; 2D vector field, nullclines, fixed points, trace
- `geneCircuit` (`motif, levels, pulse, labels, c, altC, repC`) &mdash; shaded GRN nodes, expression rings, blunt-T repression
- `receptivePatch` (`grid, kernel, at, out, c, winC, outC`) &mdash; spatial grid + sliding kernel + projected output cell
- `urn` (`items, picked, phase, seed, replace, c, altC, pickC`) &mdash; seeded shaded balls with arc-out draw &amp; replacement
- `rocDial` (`pts, at, showAuc, c, curC`) &mdash; threshold-synced ROC curve with `tone1` AUC halftone + medallion
- `basisFrame` (`mat, t, detFill, c1, c2`) &mdash; 2&times;2 grid warp with tracked `i-hat`/`j-hat` arrows &amp; determinant tone/hatch
- `splitTree` (`rule, root, left, right, split, c1, c2`) &mdash; decision-tree split node with tally dots &amp; purity bars

### 3.2 `6` Expanded `Ink.tile` Primitives ([tiles-ext.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/library-expansion/tiles-ext.js))
- `dist` (`mu1, mu2, cut, shade`, `w: 1.4`) &middot; `attention` (`weights, causal, lit`, `w: 1.1`) &middot; `conf2x2` (`tp, fp, fn, tn`, `w: 1.0`) &middot; `gradField` (`source, spread, contours`, `w: 1.0`) &middot; `kernel` (`n, k, at`, `w: 1.0`) &middot; `hist` (`bins, lit, ci`, `w: 1.2`)

### 3.3 `10` Creative `Ink.fx` &amp; `Ink.cuts` Primitives ([effects-ext.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/motion-lab/effects-ext.js))
- **Effects (`6`):** `Ink.fx.texMorph` (term-by-term KaTeX parabolic flight), `Ink.fx.pulseCascade` (weighted edge packet + ripple), `Ink.fx.basisShear` (linear grid warp + determinant), `Ink.fx.residualSquare` (error tether &rarr; `tone2` squared box), `Ink.fx.ghostTrail` (decaying felt echoes), `Ink.fx.bluntArrow` (activation chevron &amp; `--|` repression T-bar).
- **Cuts (`4`):** `Ink.cuts.dualSync` (synchronized split + travelling causal tether), `Ink.cuts.sweep` (sliding pointer/2D window + `hatch` elimination), `Ink.cuts.condCrop` (Bayesian hatch elimination + renormalization), `Ink.cuts.ponder` (reflective `paper` wash + `font:'hand'` + `c3 ?` medallion).

---

## 4. Progressive-Disclosure Agent CLI ([ink-catalog.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/ink-catalog.mjs))

Built strictly read-only on tracked repo files (`--scaffold` writes only to `--out` or `gemini-v1/scratch/`), exposing all 39 parts, 32 tiles, 14 cuts, 15 fx/op specs, 11 forms, 7 patterns, and 3 pilot lessons across 5 modes:

| Mode | Purpose &amp; Fixes Over `cli/*.mjs` | Verified Output &amp; Latency ([CATALOG-DEMO.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/CATALOG-DEMO.md)) |
|---|---|---|
| `--intent "<q>"` | Word-boundary/synonym matching (`GENERIC` kept, NN `"transformer"` before `2x2` shear, format-neutral) | `~70&ndash;104 tok` compact JSON; `74.8&ndash;99.1 ms` internal (`168&ndash;258 ms` warm spawn, `1,254.9 ms` cold page-cache) |
| `--list <cat>` | Exposes hidden 18 `Ink.detail.*`, 11+6 tiles, 10+4 cuts, `9 lmath` ops, plus all `ext` assets | Fast-path (`cuts`/`fx`): **`3.79&ndash;4.92 ms`** internal (`102.7&ndash;112.8 ms` spawn) |
| `--inspect <target>` | Tiered progressive cards (`blocks` `-86%`, `slot` `-93%` vs `7,647 B` `slot.md`); never dumps duplicate tiles | **`6.16&ndash;7.64 ms`** internal (`fx:*`/`cut:*`); **`99.33 ms`** (`part:*`) |
| `--scaffold <slot\|film>` | Generates verified v8 `shot:` films (`pick,mul,map` fixed post-QA to emit `["pick","pick","mul","map"]` with `lint: OK, warns: 0`) &amp; resolved slots | **`~60&ndash;63 tok`** response; `61.8 ms` internal slot verify (`119&ndash;148 ms` spawn) |
| `--budget-check <file>` | Pre-Chrome static gate (`exit 2` on `FAIL`): catches `V2_LEGACY_KEYS`, `TENSOR_DIM_CAP` (`>4x4` / `>6`), `SLOT_HYGIENE`, `STAGE_WORDS`, `RESOLVE_SCHEMA` | **`57.7&ndash;67.0 ms`** internal (`120.9&ndash;183.5 ms` spawn) |

- **Accurate Dual-Baseline Token Accounting (clarifying `CATALOG-DEMO.md` &sect;1 per [qa-visual-audit.md &sect;4.2](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/qa-visual-audit.md#L141)):** A full `--intent` &rarr; `--inspect` &rarr; `--scaffold` &rarr; `--budget-check` pass uses **`~228&ndash;317` tokens** total &mdash; a **`~98%` reduction** vs the `68,400 B` (`~17,075 tok`) agent Markdown corpus in `RESULTS.md` &sect;1.3, **`~93%`** vs a `~4,500 tok` single-task card+skill subset, and **`~99%`** vs reading the `126,055 B` (`~31,514 tok`) raw engine/CLI reference subset.

---

## 5. Wave 3 Visual QA &amp; Post-Polish Scorecard ([qa-visual-audit.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/qa-visual-audit.md))

| Batch | Total PNGs | Pre-Polish (`PASS / MINOR / P1 / P0`) | Post-Polish (`PASS / MINOR / P1 / P0`) | Post-Polish Resolution |
|---|---:|---|---|---|
| **A: Library Expansion &amp; Motion Lab** | 4 | `0 / 2 / 2 / 0` | **`2 / 2 / 0 / 0`** | Fixed `P1-1` HTML HUD chrome in `catalogue-{rose,night}.png` (`catalogue-ext.html:236` + `&ui=0`) |
| **B: Deep Learning (`dl`)** | 8 | `1 / 5 / 0 / 2` | **`3 / 5 / 0 / 0`** | Fixed `P0-1` Beat-5 translucent question overlap in `attention-film` (`think` + `q2=1.8` hold) |
| **C: Statistics (`stats`)** | 9 | `9 / 0 / 0 / 0` | **`9 / 0 / 0 / 0`** | Standout 100% publication-grade `PASS` |
| **D: Computational Biology (`bio`)** | 8 | `1 / 7 / 0 / 0` | **`1 / 7 / 0 / 0`** | All 8 authentic `S.*` felt stages; non-blocking polish items logged |
| **Total** | **29** | **`11 PASS, 14 MINOR, 2 P1, 2 P0`** | **`15 PASS (51.7%), 14 MINOR (48.3%), 0 P1, 0 P0`** | **Zero P0/P1 defects remaining** |

### Remaining Non-Blocking `MINOR` Polish Backlog (For Optional Future Pass)
1. `motion-lab-{rose,night}.png`: Enforce `>= 34 px` `\frac` sub-terms in `Ink.fx.texMorph` at `u >= 0.95` and add `>= 20 px` clearance before `dualSync`.
2. `conv-kernel-{rose,night}.png`: Add a subtle `paper` halo (`r = arm + 3`, `fillAlpha: 0.72`) behind `+`/`-` kernel ticks in `night`.
3. `grad-descent-{rose,night,sheet-rose}.png`: Clamp divergent `hero` arrow tips to `0.88 * yMax` above `WEIGHT SPACE` and render KaTeX `\eta`.
4. `gene-circuit-{rose,night}.png`: Remove collinear overlapping secondary arrow shaft and raise bottom `S.axes` margin to `74 px` for `1.5`.
5. `spatial-niche-{rose,night,sheet-rose}.png`: Restrict each ROI to a single modality/token budget (`<= 4` hues) so peripheral nuclei remain crisp on `night` `#1F1A3D`.
6. `he-unmix-still-{rose,night}/sheet.png`: Replace `NET /` breadcrumb once engine supports domain prefixes, include a negative input component on `b4 clamp`, and remove radial spotlight banding on `night`.
