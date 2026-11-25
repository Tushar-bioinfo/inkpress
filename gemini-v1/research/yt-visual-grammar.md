# YouTube Visual Storytelling -> Inkpress-Native Visual Grammar Catalog

**Research scope:** 3Blue1Brown, StatQuest, Welch Labs, Artem Kirsanov, Reducible, Primer, Visually Explained, Mutual Information, Sebastian Lague.  
**Grounded against Inkpress contracts:** [DESIGN.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/DESIGN.md), [ENGINE.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/ENGINE.md), [engine/parts.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/engine/parts.js), [engine/tiles-core.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/engine/tiles-core.js), [engine/tiles-bio.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/engine/tiles-bio.js), [engine/lesson.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/engine/lesson.js), [engine/tour.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/engine/tour.js), [plugin-motion/SKILL.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/plugin-motion/SKILL.md), and [lesson/README.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/lesson/README.md).

---

## 1. Executive Synthesis: Translating YouTube Visual DNA into Inkpress

Top math/ML/bio YouTube channels succeed through **structural visual continuity**—every pixel moves for a single causal reason. Inkpress shares this philosophy (`DESIGN.md` Law 1: *One driver, one response*; Law 2: *Hero in the middle*; Law 3: *<= 12 words*; Law 4: *>= 34 px type*; Law 5: *Texture = meaning*).

Inspecting Inkpress's current library reveals a domain skew:
- **`engine/lesson.js`** (`shot` + `do` film grammar) is tailored to dense matrix layers (`wide`, `dive`, `rise`, `meet`, `close`, `pull`, `stage`, `focus`, `calc`, `morph`, `activate`, `fanOut`).
- **`engine/parts.js`** is physics/optics-heavy (`medallion`, `lamp`, `photon`, `atom`, `dial`, `gauge`, `cuvette`, `wheel`, `ladder`).
- **`engine/tiles-core.js` & `engine/tiles-bio.js`** cover core/bio blocks (`table`, `tally`, `curve`, `vessel`, `graph`/`net`, `doc`, `line`, `helix`, `strand`, `chain`, `cell`), but lack statistical inference, dynamical systems, spatial kernels, and geometric transform primitives.

### Translation Guardrails (Non-Negotiable `DESIGN.md` Filters)

| YouTube Idiom | Common Violation if Copied Literally | Inkpress-Native Translation |
|---|---|---|
| Glowing neon curves / blurs (3B1B, Kirsanov) | Raw CSS glow on light backgrounds; gradients | **Focus rule (`DESIGN.md` §4):** Soft CSS `drop-shadow` ONLY on `night` when `live:true`; on `rose`, a drawn felt ring/underline + 50% dim on rest. Zero gradients. |
| Smooth opacity/color heatmaps (Welch Labs, Kirsanov) | CSS linear/radial gradients; raw hex ramps | **Halftone & `tone1..4` (`DESIGN.md` Law 5):** `shade` for 3D form; `tone1..4` ONLY where dot density IS the quantity (probability area, concentration, attention weight, impurity). `hatch` for blocked/negative/zeroed regions. |
| Continuous particle/dot swarms (Primer, Lague) | Plain undecorated circles; unseeded `Math.random()` | **Seeded deterministic geometry (`Ink.hash01`):** `S.dot()` for particles or shaded/ringed discs for cells/balls; zero `Math.random()`. |
| Side-by-side multi-chart dashboards (StatQuest, Mutual Info) | Two charts side-by-side with empty center (`DESIGN.md` §2) | **`split` / `hero+read` + causal tether:** Something physically travels between cause and effect, OR one hero sits centered while the synced readout docks cleanly. |
| Dense annotations / callout boxes (StatQuest) | Bordered text cards, `< 34 px` labels, >12 words | **`S.tag` brush swatches & `S.note`:** 1-2 word tags (`>= 34 px`), `<= 12` words total on stage, direct object labeling (no legends). |
| Pause-and-ponder text overlays (3B1B) | Paragraphs or sub-34px prompts | **Upgraded `qStyle: 'pause'` / `Ink.cuts.ponder`:** Handwritten `font:'hand'`, `size >= 50 px`, `<= 12` words, `paper` scrim (`fillAlpha: 0.55`) with `c3` `?` badge. |

---

## 2. Source Channel -> Technique Mapping

- **3Blue1Brown (Manim):** (1) `TransformMatchingTex` term-by-term flight preserving color tokens; (2) Grid-warping linear transforms & determinant area shear with tracked $\hat{i}, \hat{j}$ basis vectors; (3) Bayes conditional area square partitioned by prior & likelihood then cropped; (4) Dual-space synchronized views linked by one driver; (5) Zoom-to-local-linearity flattening curves to tangents; (6) Ghost afterimages (`TracedPath` fading trails); (7) Pause-and-ponder reflective framing.
- **StatQuest:** (1) Progressive visual layering on tiny concrete datasets (4-8 points: data -> fit -> errors -> score); (2) Sliding threshold <-> overlapping distributions + confusion/ROC sync; (3) Vertical residual tethers unfolding into squared error boxes; (4) Bootstrap sampling urn/jar with replacement; (5) Decision-tree impurity split bars.
- **Welch Labs:** (1) Architecture-to-neuron zoom dives; (2) Image-patch / spatial receptive field weight overlays; (3) Geometric boundary folding.
- **Artem Kirsanov:** (1) Phase portraits with vector flow fields, nullclines, fixed points, and traced trajectories; (2) Neural/signaling pulse cascades scaled by edge weight; (3) Gene regulatory motifs using pointed activation arrows & blunt-T repression bars; (4) Spatial concentration gradients via stepped isolines/density bands.
- **Reducible, Primer, Visually Explained, Mutual Information, Sebastian Lague:** (1) Algorithmic pointer/window sweeps (`L`, `R`, `mid`, sliding window); (2) Divide-and-conquer split/merge cuts (FFT parity, merge sort); (3) Sliding convolution/attention kernels; (4) Population dot simulations morphing into histograms; (5) Conditional slicing & marginal collapse.

---

## 3. Inkpress-Native Visual Grammar Catalog

### 3.1 Creative Cuts (`Ink.cuts`)

Extending `lesson.js`'s shot compiler (`normShot` + `framing` + `drawFilm`) and `tour.js`'s `Ink.tourCamera`, each cut is a pure, 1-driver declarative `shot`.

#### 1. `Ink.cuts.ponder` — Pause-and-Ponder Framing
- **Inspiration:** 3Blue1Brown (pause-and-ponder beats); upgrades `lesson.js` `qStyle: 'pause'` to a first-class cut.
- **`DESIGN.md` Compliance:** `paper` wash (`fillAlpha: 0.62`), centered `font:'hand'` prompt (`size: 76 >= 34`, `<= 12` words), `c3` `?` medallion badge (`off: true`, no bordered card). Works on `plate`/`poster` x `rose`/`night`. Single driver `u`.
- **Teaching Concepts:** Prediction stops before Bayes crops, ReLU folds, backprop signs, ROC cutoffs, bifurcations.
- **1-Line API:** `{ name: 'predict', shot: ['ponder', 'Which cell vanishes first?', { hold: 3.2, target: 'p' }] }`

#### 2. `Ink.cuts.localLinearity` — Zoom-to-Local-Linearity Dive
- **Inspiration:** 3Blue1Brown (*Essence of Calculus* / Jacobians).
- **`DESIGN.md` Compliance:** `Ink.tourCamera` eased cubic `io` zoom (`1x -> 6x`) while dividing stroke widths by `camZ` so felt widths stay true `guide`/`mark`/`hero` (3/6/9 px). Tangent in `c3`, secant ghosts in `mute`, inside 70/110 px safe margins. Single driver `p`.
- **Teaching Concepts:** Derivatives as slope, Jacobian linearization, Taylor first-order approximation, gradient step validity, Michaelis-Menten linear regime.
- **1-Line API:** `{ name: 'zoom-tan', shot: ['localLinearity', 'curvePlot', { at: 1.5, zoom: 5.5, tangent: true }] }`

#### 3. `Ink.cuts.dualSync` — Dual-Space Synchronized Split
- **Inspiration:** 3Blue1Brown (Duality / Parameter vs Output space) & StatQuest (Distributions <-> ROC).
- **`DESIGN.md` Compliance:** Follows `DESIGN.md` §7 `split` layout—cause on left (`x ~ 520`), effect on right (`x ~ 1400`), plus a **visible causal tether** (dashed felt arc + travelling `c3` badge) crossing center so there is never an empty center between two charts. Single driver `p`.
- **Teaching Concepts:** ROC curves from overlapping distributions, Primal vs Dual vectors, Parameter vs Loss landscape, Phase plane vs Time trace, Time vs Frequency domain (FFT).
- **1-Line API:** `{ name: 'roc-sync', shot: ['dualSync', 'distPair', 'rocPlot', { driver: 'thresh', tether: 'c3' }] }`

#### 4. `Ink.cuts.condCrop` — Conditional Slicing & Renormalization Cut
- **Inspiration:** 3Blue1Brown (Bayes area square) & Mutual Information (Conditional slicing).
- **`DESIGN.md` Compliance:** Draws joint space, drops `hatch` (`DESIGN.md` Law 5: absent/blocked) over non-evidence slices, centers surviving slice (`solo`), and scales its `tone` fill/bars to total `1.00`. Single driver `p`.
- **Teaching Concepts:** Bayes' theorem, conditional probability, joint-to-conditional distributions, tensor slicing, gene set filtering.
- **1-Line API:** `{ name: 'condition', shot: ['condCrop', 'bayesGrid', { keep: 'positive', renorm: true }] }`

#### 5. `Ink.cuts.splitMerge` — Divide-and-Conquer Split / Merge Cut
- **Inspiration:** Reducible (Merge Sort, FFT even/odd split).
- **`DESIGN.md` Compliance:** Splits one centered `tensor`/`bars` hero into `c1` (left/even) and `c4` (right/odd) sub-arrays along `Math.sin(Math.PI * p)` arcs (`lesson.js` move pattern), shows local op, then zips back into a `c3` merged vector. Single driver `p`.
- **Teaching Concepts:** FFT butterfly decomposition, Merge Sort / Quicksort, Strassen block matmul, phylogenetic splits, k-mer branching.
- **1-Line API:** `{ name: 'fft-split', shot: ['splitMerge', 'signalVec', { mode: 'parity', op: 'butterfly' }] }`

#### 6. `Ink.cuts.sweep` — Pointer & Sliding-Window Sweep Cut
- **Inspiration:** Reducible (Two-pointers, binary search, sliding window) & Welch Labs (CNN kernel sweep).
- **`DESIGN.md` Compliance:** Centered hero array/grid (`solo` or `hero+read`), `c4` felt bracket/window (`w:'hero'`, `+8/+8` off), `<= 2` single-letter `S.tag`s (`>= 40 px`), `hatch` on eliminated cells (`binarySearch`). Single driver `p`.
- **Teaching Concepts:** 1D/2D convolutions, self-attention scanning, binary search, DNA motif/PWM scanning, moving-average smoothing.
- **1-Line API:** `{ name: 'conv-scan', shot: ['sweep', 'imgGrid', { window: [3, 3], stride: 1, out: 'featMap' }] }`

#### 7. `Ink.cuts.morphField` — Micro-Agents to Macro-Distribution Cut
- **Inspiration:** Primer (dots sorting into trait histograms) & StatQuest (bootstrap pile-up).
- **`DESIGN.md` Compliance:** Deterministic `Ink.hash01` agent dots (`S.dot`, `c1`/`c2`) translate along smooth arcs on `p in 0.4..1.0` into stacked bins or halftone `tone2` histogram bars with a `c3` summary marker. Zero `Math.random()`, zero gradients.
- **Teaching Concepts:** Central Limit Theorem, Bootstrap CIs, Natural selection / Wright-Fisher drift, SGD noise, Boltzmann distributions.
- **1-Line API:** `{ name: 'clt-bin', shot: ['morphField', 'sampleDots', 'histBins', { bins: 6, stat: 'mean' }] }`

#### 8. `Ink.cuts.circuitTrace` — Causal Pathway Isolation Cut
- **Inspiration:** Artem Kirsanov (isolating one feedback loop inside a neural/gene network).
- **`DESIGN.md` Compliance:** Uses `DESIGN.md` §4 Focus law: non-active nodes/edges dim to 40% (`night`) / 50% (`rose`), active loop gets `live: true` (`drop-shadow` glow on `night`, drawn felt ring on `rose`), camera pushes `1.3x..1.8x`.
- **Teaching Concepts:** Gene feedback loops, Hodgkin-Huxley excitability, Residual skip connections, Vanishing gradients, Metabolic bottlenecks.
- **1-Line API:** `{ name: 'loop-focus', shot: ['circuitTrace', 'grn', { path: [0, 2, 0], push: 1.5 }] }`

---

### 3.2 Motion & Visual Effects (`Ink.fx`)

Pure immediate-mode helpers `(S, ..., p)` emitting only `S.*` felt primitives, `+8/+8` offsets, `tone1..4`/`hatch`, and `S.math`.

#### 1. `Ink.fx.texMorph` — Term-by-Term Symbolic Morphing
- **Inspiration:** 3Blue1Brown (`TransformMatchingTex`).
- **`DESIGN.md` Compliance:** Pairs KaTeX tokens (`\ca..\cd`, `size >= 80 px`), flies matching terms along parabolic arcs (`lift: 50 px`), pops new terms (`0.85 -> 1.03 -> 1`), preserves semantic identity colors.
- **Teaching Concepts:** Bayes rearrangement, Softmax LogSumExp, Chain rule cancellation, Attention scaling, Characteristic equations.
- **1-Line API:** `Ink.fx.texMorph(S, 960, 540, '\\ca{P(A|B)}=\\frac{\\cb{P(A,B)}}{\\cd{P(B)}}', '\\ca{P(A|B)}=\\frac{\\cb{P(B|A)P(A)}}{\\cd{P(B)}}', p, { size: 96 });`

#### 2. `Ink.fx.ghostTrail` — Felt Afterimage Echoes
- **Inspiration:** 3Blue1Brown (`TracedPath` / ghosts) & Artem Kirsanov.
- **`DESIGN.md` Compliance:** Evaluates pure callback `fn(u)` at `k` trailing offsets (`u = p - i*step`) with decaying alpha (`0.42, 0.24, 0.12`) and `off: false` so trails never clutter as duplicate prints.
- **Teaching Concepts:** GD momentum, Phase-space limit cycles, Secant -> tangent convergence, Fourier phasors, Action potential trace.
- **1-Line API:** `Ink.fx.ghostTrail(S, (u) => S.arrow(0, 0, x(u), y(u), { c: 'c1', w: 'mark' }), p, { count: 4, span: 0.18 });`

#### 3. `Ink.fx.basisShear` — Linear Grid Warp & Determinant Halftone
- **Inspiration:** 3Blue1Brown (*Essence of Linear Algebra*).
- **`DESIGN.md` Compliance:** Warps `mute` grid (`w: 'guide'`, `wobble: 0.2`), highlights $\hat{i}$ (`c1`) and $\hat{j}$ (`c4`) in `w: 'hero'`, fills transformed unit square with `tone2` (`fc: 'c3'`) if $\det \ge 0$ or `hatch` (`fc: 'c2'`) if orientation flips ($\det < 0$).
- **Teaching Concepts:** Matrix transforms, Determinants, Singular collapse, PCA whitening, Jacobian area distortion.
- **1-Line API:** `Ink.fx.basisShear(S, 960, 540, 320, [[1.4, 0.6], [-0.3, 1.1]], p, { showDet: true });`

#### 4. `Ink.fx.residualSquare` — Error Tether & Squared-Area Unfold
- **Inspiration:** StatQuest (OLS residuals & SSR).
- **`DESIGN.md` Compliance:** Felt tether (`c2`, `w: 'mark'`) from $(x_i, y_i)$ to $(x_i, \hat{y}_i)$, unfolding a square of side $|y_i - \hat{y}_i|$ with `off: true`, `fill: 'tone2'` (`fc: 'c2'`, density = error magnitude).
- **Teaching Concepts:** OLS regression, Variance & SD, L1 vs L2 loss, Residual diagnostics, Bias-Variance tradeoff.
- **1-Line API:** `Ink.fx.residualSquare(S, px, py, pyHat, p, { c: 'c2', tone: 'tone2', side: 'right' });`

#### 5. `Ink.fx.pulseCascade` — Directional Signal Packet Cascade
- **Inspiration:** Artem Kirsanov (spikes) & Welch Labs (forward/backprop flow).
- **`DESIGN.md` Compliance:** Tapered felt packet (`S.dot` + 3-step arc wake) along edge `pts` at `p`, width/size scaled by `|weight|`, `dash: true` for negative (`c2`), solid (`c1`/`c3`) for positive, target ripple/glow at `p > 0.85`.
- **Teaching Concepts:** Forward/backprop signals, Action potentials, STDP, GNN message passing, Signaling cascades.
- **1-Line API:** `Ink.fx.pulseCascade(S, [[x0, y0], [xm, ym], [x1, y1]], p, { weight: 0.8, c: 'c1', ripple: true });`

#### 6. `Ink.fx.kernelSlide` — Receptive Field Spotlight & Dot-Product Echo
- **Inspiration:** Welch Labs (AlexNet) & Reducible (2D convolution).
- **`DESIGN.md` Compliance:** `c4` felt frame (`w: 'hero'`, `off: true`) over active $k \times k$ sub-patch, dims exterior to 35% alpha, arcs `c3` result spark to output cell.
- **Teaching Concepts:** 2D CNN filters, Edge detectors, Pooling/stride, DNA PWMs, Local vs global attention.
- **1-Line API:** `Ink.fx.kernelSlide(S, gridGeo, [row, col], [3, 3], p, { weights: K, outCell: [r, c] });`

#### 7. `Ink.fx.layerPeel` — Progressive Dataset Layering
- **Inspiration:** StatQuest (layered tiny-dataset storytelling).
- **`DESIGN.md` Compliance:** Maps single driver `p` into sequential gates `[0..0.25..0.5..0.75..1]`, keeping settled layers in `ink`/`mute` while new layer draws on (`draw: seg(...)`) in `c1`/`c3`, preventing word/visual overload.
- **Teaching Concepts:** Regression fitting, K-means steps, Cross-validation folds, Volcano plot build-up, PCA variance capture.
- **1-Line API:** `Ink.fx.layerPeel(p, [drawPts, drawLine, drawResids, drawR2], { hold: 0.15 });`

#### 8. `Ink.fx.popToHist` — Particle Swarm -> Histogram Consolidation
- **Inspiration:** Primer (traits binning) & Mutual Information.
- **`DESIGN.md` Compliance:** Seeded `Ink.hash01` `S.dot` particles ease smoothly into discrete `shade`-filled bars (`fc: c1`, `+8/+8` off) or `tone2` density curve at `p = 1`.
- **Teaching Concepts:** Sampling distributions, CLT, Bootstrapping, MCMC trace histograms, ScRNA-seq expression.
- **1-Line API:** `Ink.fx.popToHist(S, vals, axesObj, p, { bins: 8, c: 'c1', morphBar: true });`

#### 9. `Ink.fx.bluntArrow` — Biological Activation / Repression Connector
- **Inspiration:** Artem Kirsanov & Primer (GRN notation).
- **`DESIGN.md` Compliance:** `kind: 'activate'` -> felt shaft + chevron (`c1`/`c3`); `kind: 'repress'` -> felt shaft (`c2`) + thick perpendicular blunt T-bar (`w: 'hero'`, round caps), optional `hatch` when blocked.
- **Teaching Concepts:** Gene toggle switches, Repressilators, Neural E/I balance, Allosteric inhibition, Feedback loops.
- **1-Line API:** `Ink.fx.bluntArrow(S, x0, y0, x1, y1, { kind: 'repress', c: 'c2', draw: p, bend: 24 });`

### 3.3 Parts (`Ink.part` — `engine/parts.js` Extensions)

All parts render at `200-360 px` using only `S.*` felt pens, `+8/+8` offset fills, directional `shade`, `tone1..4` (quantity only), and common `{ c, a, draw, live }`.

#### 1. `Ink.part('phasePlane', ...)` — 2D Dynamical Phase Portrait
- **Inspiration:** Artem Kirsanov (FitzHugh-Nagumo / neuronal phase planes).
- **`DESIGN.md` Compliance:** Felt axes (`w: 'mark'`), `mute` vector arrows (`w: 'guide'`), two nullcline curves (`c1`, `c4`), fixed-point markers (shaded `c3` attractor disc with outer felt ring; open saddle ring—never plain circles), and live state dot + `ghostTrail`.
- **Teaching Concepts:** Neuron excitability & bifurcations, Predator-prey cycles, Genetic toggle switches, Saddle points, Momentum oscillations.
- **1-Line API:** `S.part('phasePlane', 960, 540, 420, { fn: 'toggle', state: [x, y], nullclines: true, t: p });`

#### 2. `Ink.part('geneCircuit', ...)` — Gene Regulatory Motif
- **Inspiration:** Artem Kirsanov & Primer (Systems biology circuits).
- **`DESIGN.md` Compliance:** 2-4 shaded pill/medallion nodes (`fill: 'shade'`, `+8/+8` off) with `<= 3` char codes (`>= 34 px`), connected by `Ink.fx.bluntArrow` (`activate` `c1`, `repress` `c2`), with `tone1..4` outer expression ring modulated by `levels[i]`.
- **Teaching Concepts:** Repressilator clocks, Bistable switches, Feed-forward loops, Allosteric feedback, Synthetic gene logic.
- **1-Line API:** `S.part('geneCircuit', 960, 520, 360, { motif: 'toggle', levels: [0.85, 0.2], pulse: p });`

#### 3. `Ink.part('urn', ...)` — Bootstrap / Sampling Urn
- **Inspiration:** StatQuest (hat/jar sampling with replacement) & 3Blue1Brown.
- **`DESIGN.md` Compliance:** Extends `cuvette` shaded glass-wall architecture, filled with deterministic `Ink.hash01` shaded balls (`c1`/`c2`/`cat1..4`, `>= 34 px` labels when large). Parameter `drawIdx`/`phase` arcs one ball over the rim and returns it (`replace: true`).
- **Teaching Concepts:** Bootstrapping & bagging, Urn / hypergeometric tests, Monte Carlo sampling, Mini-batch SGD, Allele drift.
- **1-Line API:** `S.part('urn', 620, 540, 300, { items: [1, 2, 4, 9], picked: 2, phase: p, replace: true });`

#### 4. `Ink.part('rocDial', ...)` — Threshold-Synced ROC Meter
- **Inspiration:** StatQuest (ROC curve synced to threshold).
- **`DESIGN.md` Compliance:** Square felt axes `[0,1]x[0,1]`, dashed `mute` diagonal, `c1` ROC curve (`w: 'hero'`), `tone1` AUC fill (density = area), and `c3` cursor medallion (`live: true`) driven by `at: thresh`. Labels `0`/`1` `>= 34 px`.
- **Teaching Concepts:** ROC-AUC, Precision-Recall, Sensitivity vs Specificity, Likelihood ratio cutoffs.
- **1-Line API:** `S.part('rocDial', 1320, 540, 340, { pts: rocPts, at: thresh, showAuc: true, live: true });`

#### 5. `Ink.part('bayesSquare', ...)` — Conditional Area Partition Square
- **Inspiration:** 3Blue1Brown (Bayes conditional area square).
- **`DESIGN.md` Compliance:** Unit square (`w: 'hero'`, `+8/+8` paper2 backing) split vertically at `prior` (`c1` vs `c2`) and horizontally at `tpr`/`fpr`; `tone3` (`c3`) highlights surviving evidence mass, `hatch` crosses out non-evidence when `cond: p` crops.
- **Teaching Concepts:** Bayes' theorem, Base-rate fallacy, Screening PPV/NPV, Naive Bayes, Mutual information.
- **1-Line API:** `S.part('bayesSquare', 960, 540, 380, { prior: 0.15, tpr: 0.9, fpr: 0.08, cond: p });`

#### 6. `Ink.part('basisFrame', ...)` — 2x2 Linear Transform & Unit Area
- **Inspiration:** 3Blue1Brown (*Essence of Linear Algebra*).
- **`DESIGN.md` Compliance:** `mute` grid (`w: 'guide'`), tracked `iHat` (`c1`) & `jHat` (`c4`) felt arrows (`w: 'hero'`), unit parallelogram filled with `tone2` (`c3`) for $\det \ge 0$ or `hatch` (`c2`) for inverted orientation ($\det < 0$).
- **Teaching Concepts:** Linear transforms, Determinants, Eigenvectors, Shear/rotation, Jacobian local area.
- **1-Line API:** `S.part('basisFrame', 960, 540, 360, { mat: [[1.5, 0.5], [0.2, 1.0]], t: p, detFill: true });`

#### 7. `Ink.part('splitTree', ...)` — Impurity Split Node & Purity Bars
- **Inspiration:** StatQuest (Decision Trees) & Reducible (Huffman/BST).
- **`DESIGN.md` Compliance:** Shaded felt node (`paper2`, `+8/+8` off) with `c1`/`c2` class tally dots, `>= 36 px` split rule, `S.bar`-style stacked purity bar, and two `c4` felt branch arrows to child purity nodes.
- **Teaching Concepts:** Decision tree splits, Gini & Entropy impurity, Information Gain, Random Forests, Huffman trees.
- **1-Line API:** `S.part('splitTree', 960, 520, 380, { rule: 'w > 4', left: [6, 1], right: [1, 5], draw: p });`

#### 8. `Ink.part('receptivePatch', ...)` — Sliding Convolution / Weight Overlay
- **Inspiration:** Welch Labs (*AlexNet*) & Reducible (2D kernels).
- **`DESIGN.md` Compliance:** Crisp pixel grid (`ink` density cells), `c4` felt kernel frame (`w: 'hero'`) at `[r, c]` with signed weight ticks (`c1` +, `c2` -, `hatch` 0), converging lines to a `c3` shaded output cell.
- **Teaching Concepts:** CNN filters, Feature maps, Receptive field growth, ViT patching, Motif PWMs.
- **1-Line API:** `S.part('receptivePatch', 960, 540, 360, { grid: img, kernel: K, at: [r, c], out: val });`

#### 9. `Ink.part('pointerRail', ...)` — Algorithmic Array & Dual-Pointer Rail
- **Inspiration:** Reducible (Binary search, Two-pointers, Sliding window).
- **`DESIGN.md` Compliance:** Row of felt cell tiles (`shade`, `+8/+8` off, `>= 40 px` `num` values), `c4` bracket (`w: 'hero'`), `hatch` (`mute`) on eliminated cells, felt pointer tags (`L`, `R`, `M`) clear of cell borders.
- **Teaching Concepts:** Binary search, Two-pointers, Sliding windows, 1D DP tables, Sequence alignment trace.
- **1-Line API:** `S.part('pointerRail', 960, 540, 560, { vals: [2, 5, 8, 12, 16], ptrs: { L: 1, R: 3 }, cut: [0] });`

#### 10. `Ink.part('gradField', ...)` — Stepped Halftone Concentration Field
- **Inspiration:** Artem Kirsanov (morphogen/neurotransmitter diffusion) & Primer.
- **`DESIGN.md` Compliance:** Zero CSS gradients! Renders spatial scalar concentration via 4 stepped contour isolines filled with `tone1` -> `tone2` -> `tone3` -> `tone4` (`fc: c1|c4`) so dot density = concentration, plus optional felt flux arrows.
- **Teaching Concepts:** Morphogen gradients, Chemotaxis & diffusion, Loss contours & gradient descent, Spatial transcriptomics, KDE.
- **1-Line API:** `S.part('gradField', 960, 540, 360, { source: [0.3, 0.4], spread: p, c: 'c1', contours: 4 });`

---

### 3.4 Tiles (`Ink.tile` — `engine/tiles-core.js` & `engine/tiles-bio.js` Extensions)

All tiles follow `Ink.tile(name, { pack, use, w, h, schema, nums, draw(S, p, T, q, ctx) })`, formatting numbers strictly through `ctx.val` and calling `S.issue` if `minFont >= 34` cannot fit.

1. **`Ink.tile('dist')`** (`pack: 'core'`, `w: 1.4, h: 1`) — *StatQuest / Mutual Info:* Two felt distribution curves (`c1`, `c2`), `c4` cutoff line, `tone2` (`c3`) / `hatch` tail areas. API: `{ tile: 'dist', mu1: 0.35, mu2: 0.65, cut: 0.52, shade: 'tp' }`
2. **`Ink.tile('conf2x2')`** (`pack: 'core'`, `w: 1.0, h: 1`) — *StatQuest:* 2x2 TP/FP/FN/TN felt quadrants (`+8/+8` off, `tone` density proportional to count, `hatch` on FP, `ctx.val` counts >= 36 px). API: `{ tile: 'conf2x2', tp: 42, fp: 5, fn: 8, tn: 45 }`
3. **`Ink.tile('treeSplit')`** (`pack: 'core'`, `w: 1.1, h: 1`) — *StatQuest / Reducible:* Parent stacked purity bar splitting via felt arrows into left/right child purity bars (`c1`/`c2`). API: `{ tile: 'treeSplit', root: [5, 5], left: [5, 1], right: [0, 4] }`
4. **`Ink.tile('matrix2d')`** (`pack: 'core'`, `w: 1.0, h: 1`) — *3Blue1Brown:* Dashed `mute` unit square + warped `tone2`/`hatch` parallelogram + `c1`/`c4` felt basis arrows. API: `{ tile: 'matrix2d', m: [[1.2, 0.5], [0.0, 0.8]] }`
5. **`Ink.tile('bayes')`** (`pack: 'core'`, `w: 1.0, h: 1`) — *3Blue1Brown:* Unit-square prior/likelihood partition (`tone3` `c3` surviving evidence, `hatch` on eliminated rows when `cond: true`). API: `{ tile: 'bayes', prior: 0.2, tpr: 0.85, fpr: 0.1, cond: true }`
6. **`Ink.tile('attention')`** (`pack: 'core'`, `w: 1.1, h: 1`) — *3Blue1Brown / Welch Labs:* $k \times k$ grid (`k <= 5`) using `tone1..4` dot density = attention weight, `hatch` for causal upper-triangle masking, felt attention arcs for `lit` row. API: `{ tile: 'attention', weights: [[0.7, 0.2, 0.1], [0.1, 0.8, 0.1]], causal: true, lit: 0 }`
7. **`Ink.tile('kernel')`** (`pack: 'core'`, `w: 1.0, h: 1`) — *Welch Labs / Reducible:* $6 \times 6$ felt pixel grid + `c4` receptive window frame + `c3` center dot. API: `{ tile: 'kernel', n: 6, at: [1, 2], k: 3 }`
8. **`Ink.tile('hist')`** (`pack: 'core'`, `w: 1.2, h: 1`) — *Primer / StatQuest:* `4..8` `shade`-filled histogram bars (`+8/+8` off), `c3` `lit` bar, baseline `ci` bracket. API: `{ tile: 'hist', bins: [2, 5, 9, 6, 3], lit: 2, ci: [1, 3] }`
9. **`Ink.tile('phase')`** (`pack: 'bio'`, `w: 1.0, h: 1`) — *Artem Kirsanov:* `reg: true` `4x4` `mute` flow arrows, `c4` cubic nullcline, `c1` spiral/limit-cycle trajectory, `c3` attractor ring. API: `{ tile: 'phase', kind: 'limitCycle', at: 0.7 }`
10. **`Ink.tile('circuit')`** (`pack: 'bio'`, `w: 1.1, h: 1`) — *Artem Kirsanov / Primer:* 2-4 shaded pill nodes connected by `Ink.fx.bluntArrow` (`activate`/`repress`), `>= 34 px` single-letter/symbolic labels. API: `{ tile: 'circuit', motif: 'toggle', lit: [0] }`

---

## 4. Ranked Implementation Shortlists for Wave 2

### Top 8 Cuts & Effects (`Ink.cuts` + `Ink.fx`)

| Rank | API Name | Kind | Channel Source | Wave 2 Rationale | Complexity |
|---|---|---|---|---|---|
| **1** | `Ink.fx.texMorph` | `fx` | 3Blue1Brown | Smooth equation term morphing across ML, Stats, Bio without jarring formula swaps | Medium |
| **2** | `Ink.cuts.dualSync` | `cuts` | 3B1B / StatQuest | Solves `DESIGN.md` "no empty-center 2-chart" rule; unlocks ROC, Duality, Phase-vs-Trace | Medium |
| **3** | `Ink.fx.pulseCascade` | `fx` | Kirsanov / Welch | Animated weighted spikes/gradients on any edge (`E/I`, `backprop`, `GNN`, signaling) | Low |
| **4** | `Ink.cuts.sweep` | `cuts` | Reducible / Welch | Generalizes 1D strip to sliding CNN windows, attention scans, DNA PWMs, binary search | Medium |
| **5** | `Ink.fx.basisShear` | `fx` | 3Blue1Brown | Live 2x2 area deformation with pure `tone2`/`hatch` determinant fills (`LA`, `PCA`, `Jacobians`) | Low |
| **6** | `Ink.fx.residualSquare` | `fx` | StatQuest | Instant geometric L2 loss / OLS / variance intuition using `tone2` area boxes | Low |
| **7** | `Ink.cuts.condCrop` | `cuts` | 3B1B / Mutual Info | Bayesian conditioning & tensor slicing via `hatch` elimination + renormalization | Medium |
| **8** | `Ink.fx.ghostTrail` | `fx` | 3B1B / Kirsanov | Adds motion history to any pure `S` callback in ~15 lines (`tangents`, `GD`, `phase`) | Very Low |

### Top 8 Parts & Tiles (`Ink.part` + `Ink.tile`)

| Rank | API Name | Kind | Channel Source | Wave 2 Rationale | Complexity |
|---|---|---|---|---|---|
| **1** | `Ink.tile('dist')` | `tile` | StatQuest / Mutual Info | Core statistical primitive missing from `tiles-core.js` (p-values, ROC, priors) | Low |
| **2** | `Ink.part('bayesSquare')` | `part` | 3Blue1Brown | Iconic Bayes / PPV visual proof using `tone` = probability mass | Low |
| **3** | `Ink.tile('attention')` | `tile` | 3B1B / Welch Labs | Essential DL/LLM tile showcasing `tone1..4` weights & `hatch` causal masking | Low |
| **4** | `Ink.part('phasePlane')` | `part` | Artem Kirsanov | Flagship Comp-Neuro & Dynamical Systems asset (nullclines, flows, limit cycles) | Medium |
| **5** | `Ink.part('geneCircuit')` | `part` | Kirsanov / Primer | Fills systems-biology gap in `tiles-bio.js` with activation arrows & blunt-T repression bars | Low-Med |
| **6** | `Ink.tile('conf2x2')` | `tile` | StatQuest | Universal ML classification diagnostic tile (`ctx.val` + `tone` quantities) | Low |
| **7** | `Ink.part('receptivePatch')` | `part` | Welch Labs / Reducible | Bridges `pixels` images to CNN convolutions & ViT patches | Medium |
| **8** | `Ink.part('urn')` | `part` | StatQuest / Primer | Unlocks bootstrap, bagging & Monte Carlo in the visual family of `cuvette` | Low-Med |
