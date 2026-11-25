# Inkpress V2 — Creative Direction (Gate 2A)

Reviewer: Claude Opus 5.5 (high), acting as creative director. Date: 2026-11-21.
Scope: read-only review of 13 rendered images (3 `ref/` targets, 10 `gemini-v1` renders) plus the
H&E unmix contact sheet, `DESIGN.md`, `gemini-v1/research/yt-visual-grammar.md`,
`engine/detail-net.js` (lines 1-260, 1021-1050, 1280-1303), `engine/detail-tissue.js` (lines 1-160) and the
fill/offset code in `engine/ink.js` (lines 18-19, 755-775, 895-935, 1230-1245).
Nothing was built or rendered for this review. Night versions of the neon-test stills were **not inspected**
(only the two night catalogue sheets were).

---

## 0. The verdict in eight lines

1. The **look** is right. Frame, registration targets, paper, the two palettes and the triple-layer hero number
   all match `ref/` and should stay.
2. The **drawings** are wrong for teaching. Most are pictograms: the shape of an idea, not the thing itself.
   The learner sees *that* something changed but not *what it is made of* or *why* it changed.
3. The +8/+8 offset fill and the 1.4 px wobble are print effects. On large flat shapes they read as craft.
   On data points, curves, thin columns and small icons they read as **error**: doubled points, a 2 % column
   that disappears, blurred icons.
4. Four of the six neon stills share one skeleton (three panels, a row of big numbers, a knob and a 3-tick
   slider). Every topic looks the same and the hero never owns the centre.
5. The worst single failure: the **H&E stain-unmixing film shows no tissue at all**. It is five frames of
   matrices. A registered colon-tissue drawing already exists in `engine/detail-tissue.js` and was not used.
6. Fix: split every drawing into two **registers**. *Print* (editorial accents, may wobble and offset) and
   *Instrument* (anything whose position, size or shape is data or anatomy: registered, no offset, near-zero wobble).
7. Adopt the Golden Rule as **Law 0** with a four-layer test: every hero shows *cause, mechanism, quantity and
   context* inside the drawing, checked by a "mute test" and a "recompute test" (section 3).
8. Build a small cue engine (11 verbs compiled to per-frame SVG, no CSS) and a component registry with
   three detail levels per component, then 8 flagship assets and 3 showcase pages (sections 4-6).

---

## 1. Critique of the current renders

### 1.1 What works — keep it

| Element | Where seen | Why it works |
|---|---|---|
| Plate frame, corner hatch ticks, registration targets | every render | Matches `ref/optical-density-target.webp` exactly. It says "printed object" without a word. |
| Triple-layer hero number (pale patch, offset tint copy, crisp front digits) | `bayes-square` 72.0 %, `threshold-roc` 36.2 %, `gene-circuit` 5.50 | Faithful to `ref/hero-number-target.jpg`. The offset belongs here: it is type, it is big, it is decoration of an answer. |
| Correct numbers | `bayes-square`, `threshold-roc`, `attention` | I re-derived them. Bayes: 0.02 × 0.90 = 1.8 %, 0.98 × 0.15 = 14.7 %, PPV = 1.8 / 16.5 = 10.9 %. ROC: the TPR, FPR and AUC 0.89 values are consistent with a positive class N(1.50, 0.85²) and negative class N(0, 0.85²). Attention: K·q = (1.28, 0.80, −0.72) and the blend y = (0.34, 0.27) are right. Data honesty is good. |
| `spatial-niche` | neon-tests/bio | The best of the set. Real cell bodies with nuclei, a radius that grows, neighbour edges, and the count is *true to the picture*: at 105 µm I count exactly 5 green-ringed cells inside the dashed ring, matching N_T = 5. This is the direction. |
| Tone as quantity | `conv-kernel` output map (dot size = activation), `bayes-square` areas | Correct use of law 5. |
| Hatch as "absent" | motion-lab `condCrop` | The eliminated region is hatched and pale. Correct semantics. |
| `texMorph`, `basisShear` | motion-lab | Clean, colour-consistent symbols; the grid warp is legible. |

### 1.2 Where the offset and wobble destroy precision

The offset is a global constant (`OFF_X = OFF_Y = 8` in `engine/ink.js:18-19`) applied to every filled shape
that is not inside `S.g({ reg: true })`. An 8 px shift is 0.7 % of a 1200 px hero but 4-6 % of a 150-200 px
icon or plot. The same effect therefore reads as warmth at large size and as a mistake at small size.

| Render | What happens | Why it hurts |
|---|---|---|
| `threshold-roc` | Each ROC operating point is a ring plus a pink disc shifted down-right. | It reads as **two points**. On a 220 px plot, 8 px is about 0.04 in rate units: the drawing misstates the data it exists to show. |
| `gene-circuit` | Steady-state marker doubled the same way; the input arrow has a ghost shaft. | The one point that carries the answer is blurred. |
| `bayes-square`, left panel (prevalence 0.02) | The sick column is about 7 px wide and sits under a 9 px outline plus offset fill. | **The case the lesson exists for is invisible.** The base-rate fallacy is "this column is tiny". You cannot see it. |
| `catalogue-rose` icons (`urn`, `geneCircuit`, `gradField`, `dist`) | Halftone spills 8 px outside small outlines. | At 200 px the icons look out of focus, not printed. |
| Data curves (`dist`, ROC curve, regression line, axes) | Felt wobble on lines whose position is the data. | Where two curves cross, or where a threshold meets a curve, the reader cannot tell the exact place. |
| `threshold-roc` tether | A wobbly dashed connector from the threshold to the ROC point; in the right panel it wanders and plunges. | A connector that wanders reads as a third data series. |

The `ref/asset-halftone-note.jpg` target shows the opposite: a crisp thin circle, two clean vectors, a halftone
wedge only inside the angle (the quantity), and dashed-ring insets with the actual image each vector stands for.
No wobble, no offset on any precise line. The user's marks circle exactly that geometry and those insets.

### 1.3 Where the information is too thin

| Render | What is missing |
|---|---|
| **H&E unmix film** (`he-unmix-still-rose`) | No slide, no pixel, no stain colour, no concentration map. The topic is a picture of tissue and the film never shows a picture. A matrix of six numbers cannot explain why hematoxylin lands in nuclei. |
| `attention` film | The picture never shows the vectors, so the *cause* (the query points the same way as key 1) is never seen. The softmax frame silently divides by √2: e^1.28 = 3.60, but the frame shows 2.47 = e^(1.28/√2). A hidden step. The "NET / SCORE" tag stays on the softmax and blend frames (wrong label). The overview frame uses about 15 % of its area. |
| `conv-kernel` | Input cells show halftone but no values, so −7, 8 and 3 cannot be recomputed from the picture. The kernel is drawn three times, identical. "#5/9" and the slider 0/4/8 show the same index twice. In the first panel the output cell is highlighted but stays empty: the result never lands. Kernel signs use two encodings (+/− glyphs on the input, halftone/blank/hatch on the kernel thumbnail). Nothing shows what the filter *detects* (an edge). |
| `gene-circuit` | The idea (a bistable switch with memory, i.e. hysteresis) is never drawn. The plot has no axis meaning, two disconnected lines, no S-curve, no fold, no unstable branch. "A*" floats. The big numbers repeat the node labels (0.82 twice, 5.50 twice). The right panel is hatched as emphasis, but by law 5 hatch means *absent*. |
| `threshold-roc` | "AUC 0.89" is printed three times though it never changes (3 of the 9 labels wasted). The distributions have no score axis, so the slider values 0 / 0.9 / 1.8 cannot be mapped onto them. The overlap region mixes pink and purple tone into mud. |
| `bayes-square` | The positive set (TP in the sick column plus FP in the well column) is never drawn as one region, so PPV cannot be seen in the square; the bottom bar has to carry it. The "+" and "−" row marks sit outside the frame as tiny glyphs. |
| Catalogue icons | Fine as thumbnails, wrong as heroes. `phasePlane`: a straight dashed line and a sine, no fixed points, no stable-vs-saddle distinction. `splitTree`: dots with no counts. `hist`: no axis. `receptivePatch` and `kernel` are the same idea twice. `pulseCascade` (motion-lab) is a diamond of dots with no network meaning. |

### 1.4 Repetition and dryness

`bayes-square`, `threshold-roc`, `spatial-niche` and `conv-kernel` all use the same layout: three samples of the
driver side by side, a row of readouts, a knob, and a 3-tick slider across the bottom quarter. The build notes
call these `one-driver` slots, so this appears to come from how that pattern renders a static still, not from
each agent's choice (I did not trace the composer code to confirm). Effects:

- Law 2 (hero in the centre, at least half the width) is broken every time: attention splits into thirds.
- The bottom quarter of every frame carries a single number (the driver value), already shown by the panels.
- Every topic gets the same rhythm, so the series looks generated.

Small multiples are a legitimate form, but only when the comparison *is* the lesson, the panels share axes,
and the change between panels is marked (section 3, rule D5).

### 1.5 Distance from the targets and from 3B1B / Welch Labs / Kirsanov

Why `ref/optical-density-target.webp` works, element by element:

1. **A physical chain of cause**: lamp → beam → cuvette → meter. Each object is a step of the mechanism.
2. **Quantity in geometry**: the incoming beam is fat, the outgoing beam is fat (clear) or thin (dense). Beam width
   *is* intensity.
3. **Mechanism visible**: few particles vs many particles.
4. **Measurement visible**: the meter needle position and its wedge fill.
5. **The equation sits beside the picture it describes**, so symbols map to objects (I₀ on the incoming arrow).
6. **Two rows with identical geometry**, so the eye diffs them instantly.

About 20 words, yet every mark carries meaning. Our renders mostly have the abstraction (step 5) without the
apparatus (steps 1-4). The YouTube channels named in the brief succeed the same way: they show **the real thing**
(an image patch, a voltage trace, a neuron), **the abstraction** (matrix, vector, phase plane) and **the link**
between them, moving together. We show only the middle.

---

## 2. Visual craft: two registers

### 2.1 The rule

Every mark belongs to exactly one register. Components declare it; the linter checks it.

| | **Print register** (editorial) | **Instrument register** (precision) |
|---|---|---|
| What | plate frame, background, brush tags, hero numbers and hero words, highlighter blocks, hero patch, medallion rings, stickers, large flat apparatus bodies (lamp body, a beam arrow 40 px or thicker), the teacher's pen marks from cues (circle, underline) | anything whose **position, size, count or shape is data or anatomy**: axes, ticks, curves, data points, grid and matrix cells, kernel windows, network edges, vectors, membranes, nuclei, organelles, DNA, leader lines, dimension lines, scale bars |
| Wobble | 1.4 px (as today) | 0 for straight segments and data curves; at most 0.25 px for organic anatomy outlines (membranes); the subject's outer silhouette may take 0.4 |
| Offset fill | allowed, scaled: `off = clamp(0.035 × min(w, h), 3, 8)` px; none below 90 px | **never**: fills sit exactly inside their outline (`S.g({ reg: true })`) |
| Joins | round | `sharp: true` for rectilinear structure (cells, grids, frames of plots); round for organic |
| Halftone | may spill one end (highlighter) | clipped to the shape; dot size ramps for shade; full coverage only where density is the quantity |
| Typical code | `S.tag`, `S.heroNum`, frame | `S.g({ reg: true }, () => …)`, as `drawFeatureStack` in `engine/detail-net.js:170-235` already does |

`engine/detail-net.js` already shows the instrument register working: oblique bevels with `wobble: 0` and
`sharp: true`, registered front-face cells with value-driven fill alpha, 1.1 px inner grid lines at 38 % ink,
and only the outer frame at `wobble: 0.25`. That is the house style for all precision subjects.

### 2.2 Stroke hierarchy for detailed subjects

The current three widths (guide 3, mark 6, hero 9) are too heavy for intricate anatomy: at 9 px fine structure
fills in. Law 4's 34 px floor is about type, not strokes. Add two thin widths, used only in the instrument register:

| token | px | use |
|---|---|---|
| `hair` | 1.25 | internal grids, micro-anatomy (cristae, chromatin, ECM fibres), minor ticks, hatch |
| `fine` | 2 | secondary structure, major ticks, leader lines, dimension lines, vector field arrows |
| `guide` | 3 | axes, plot frames, context outlines |
| `mark` | 5 (was 6) | primary structure, data curves, primary edges |
| `hero` | 7 (was 9) for instrument subjects; 9 stays for print-register shapes | the subject's outer silhouette |

Under `scale` cues and camera zoom, divide stroke width by the scale factor so lines stay the same weight on
screen (the localLinearity cut in the research note already plans this).

### 2.3 Depth hierarchy: three planes in every hero

| plane | ink | alpha | stroke | content |
|---|---|---|---|---|
| Context | `mute` | 0.35-0.55 | `hair` | surrounding tissue, unused grid cells, reference diagonal, other branches |
| Structure | `ink` | 0.7-1 | `fine` / `guide` | the scaffold the idea lives on: axes, the cell wall, the network layout |
| Subject | hue token | 1 | `mark` / `hero`, plus shade | the part that carries the lesson right now |

Squint test: at 25 % size the three planes must still separate. In `spatial-niche` the grey outer cells, the
dashed radius and the T cells currently sit at almost the same weight, so the eye has no entry point.

### 2.4 Precision micro-kit (shared by every flagship)

Small instrument-register parts that make any drawing look detailed and honest. Build these first.

- `dataPoint`: filled disc r = 7 in the hue + 2 px ink ring, registered. The selected point gets a concentric
  c3 ring r = 16 drawn on. Never an offset disc.
- `axisPro`: axis with major ticks (`fine`, labelled, ≥ 34 px numbers) and minor ticks (`hair`, unlabelled),
  optional axis symbol (KaTeX). Zero wobble.
- `dimLine`: a measured span with end bars, in `fine`, with a value slot (for radius, width, Δ).
- `scaleBar`: physical scale ("50 µm") for every biological specimen.
- `brace`: curly bracket with an apex slot for a number or symbol.
- `pips`: count marks (tally dots or ticks) so a count is seen, not read.
- `loupe`: a magnifier: dashed source ring on the hero, a clean leader, an enlarged inset at 3-6× (like the
  dashed insets in `ref/asset-halftone-note.jpg`). This is how tiny-but-crucial things (the 2 % column, one pixel,
  one synapse) stay visible.
- `vector`: precision arrow with a solid chevron (`drawChevronHead` in `engine/detail-net.js:58-77` is the model),
  optional tip label, optional projection shadow onto another vector.
- `quiver`: vector field whose arrow length encodes speed (clipped at 0.8 × cell), `hair` weight in `mute`.
- `fixedPoint`: filled disc = stable, open ring = unstable, half-filled = saddle, plus a `hair` ring.
- `leader`: straight leader, at most one elbow, starts at the target's *edge* with a 3 px dot, never at its centre.
- `knockout`: removes the plate's background dot screen inside a borderless soft-edged region behind a precision
  subject, the way a riso print knocks out a second ink. No outline, so it is not a "bordered card". The plate's
  even dot screen currently competes with data dots and hairlines.

### 2.5 Palette and look

**Keep both palettes and both looks.** Specific refinements:

**rose**
- c1 (#EE4C8B) and c3 (#D4276F) are both pinks. In `bayes-square` the 72.0 % answer and the TP column read as the
  same colour family. Keep the hues, but enforce: c3 appears on *one* element per frame and always with a print
  device (hero patch, c3 ring) so the answer is marked by shape as well as hue.
- Add `ink2` = ink at 62 % (structure plane) and `hair` = mute at 55 % (context plane) as tokens, so agents stop
  inventing alphas.
- Halftone pitch: keep 14 px for page texture and large tone areas; use 7 px pitch for tone inside instrument
  shapes narrower than 120 px, so small shapes still carry a readable density.

**night**
- Four saturated hues on dark (teal, pink, yellow, violet) look festive when all appear at once
  (`catalogue-night`). Rule: on night, at most two hues at full saturation per frame; the others drop to 60 %.
- Context plane uses `mute` (#9D94BC) at 0.5; glow only on the single live element, never on context.
- Hairlines need 1.5 px minimum on night (light-on-dark thin lines vanish under video compression).

**A third look?** No. The problem is the assets, and DESIGN.md §6 says scenes do not change between looks, so a
look cannot fix it. Instead, add a scene flag `bg: 'knockout'` for `plate` (dot screen removed behind the hero's
ink box) and promote it to a separate `atlas` look (straight double-rule frame, no plate screen) only if the
showcase pages prove `knockout` is not enough.

---

## 3. The Golden Rule

### 3.1 Exact wording for DESIGN.md (insert as Law 0, above the five laws)

> **0. Few words, many facts.** Minimal text never means minimal information. Every hero shows, inside the
> drawing itself, four things: the **cause** (what moves or is changed), the **mechanism** (the parts it acts on
> and how), the **quantity** (how much, encoded in geometry a learner could measure), and the **context** (the
> larger structure it sits in). The real object, its abstraction, and the link between them appear together.
> Detail is drawn with registered, precise lines; print effects stay on the frame, tags and hero type.

### 3.2 How this coexists with ≤ 12 words and ≥ 34 px

Law 3 already makes numbers, math and structural labels free. Law 4 forbids text under 34 px. So detail must be
**graphical, not textual**:

- Micro-annotation = marks, not words: ticks, braces, dimension lines, scale bars, angle arcs, count pips,
  projection lines, loupes, magnitude-scaled arrows.
- Numbers (free under law 3) sit on the geometry they measure, at ≥ 34 px.
- Anatomy is identified by **shape**, not colour alone (a T cell is small, round, with a dense nucleus; a
  fibroblast is a spindle), so it needs no legend.
- Words go only to the 1-3 names a learner must carry away.

### 3.3 Information-density checklist (for DESIGN.md §10 and the reviewer)

A hero passes when every line below is true.

**Content (the four layers)**
- [ ] C1 Cause: the driver is a visible object (dial, blade, slider, inducer molecule, moving pixel), placed next
  to what it acts on.
- [ ] C2 Mechanism: the parts the cause acts on are drawn as parts (cells with nuclei, kernel cells with weights,
  promoter + operator + gene), not as one blob or one box.
- [ ] C3 Quantity: at least two independent geometric encodings of data (position, length, area, angle, count,
  dot density), and the main readout can be **recomputed from the picture** (recompute test).
- [ ] C4 Context: the subject sits inside its larger structure at the context plane (the tissue around the niche,
  the full image around the kernel, the axis range around the point).
- [ ] C5 Real + abstract + link: if the topic has a real object (slide, image, cell, signal), it appears, linked
  to its abstraction by a leader, loupe, projection or travel.

**Honesty**
- [ ] H1 Every on-screen number has a geometric twin (a bar, area, angle, count or position).
- [ ] H2 No number is shown twice unless the second copy is geometric. No invariant is repeated per panel.
- [ ] H3 No hidden steps: every operation between two shown values is shown (the √d in attention).
- [ ] H4 Instrument-register marks have zero offset and no wobble beyond §2.1.

**Design**
- [ ] D1 Three depth planes are separable at 25 % size (squint test).
- [ ] D2 The hero's ink box spans ≥ 55 % of the safe-area width and the hero has no empty quadrant larger than
  20 % of its box.
- [ ] D3 Mute test: hide all text. A learner can still say what changes, what it acts on, and roughly by how much.
- [ ] D4 One element is live; c3 marks one thing.
- [ ] D5 Small multiples only when the comparison is the lesson: shared axes, aligned baselines, and the change
  between panels marked (a delta brace, a ghost of the previous state).
- [ ] D6 Not the same layout skeleton as the previous two scenes in the lesson.

**Banned additions for DESIGN.md §2**
- Offset or wobble on a data point, data curve, data cell or anatomy line.
- A number with no geometric twin; an invariant repeated per panel.
- A topic about a real object (tissue, image, signal) drawn without the object.
- Hatch used for emphasis (hatch means absent, blocked or negative).
- Three scenes in a row with the same skeleton.

**Linter rules to add** (`tools/lint`): `reg-violation` (data-tagged item with offset ≠ 0 or wobble > 0.3 →
error), `small-offset` (offset fill on a shape under 90 px → warning), `dup-number` (same value and unit drawn
twice in a frame → warning), `empty-quadrant` (D2 → warning).

---

## 4. Cue and motion engine: `Ink.cue`

### 4.1 Principles

1. **A cue is data, not code**: `[verb, target, ...args, opts]`. Agents write a list; the engine compiles it.
2. **Pure function of scene time.** A compiled plan + time `t` gives every modifier. No tween state, no
   `requestAnimationFrame` bookkeeping, same bytes for the same `t`. This keeps law 1 (one driver): cues are
   attention moves; data still comes only from the driver.
3. **SVG geometry only.** Every cue draws through `S.*` primitives. No CSS transitions, no CSS keyframes, no SVG
   filters on light palettes. Stills, pages and video render identically.
4. **Targets are named parts.** `Ink.detail.*` already returns a `parts` map of named sub-boxes
   (`addPart` in `engine/detail-net.js:41-53`). Every component exports `parts` and `anchors`; cues address
   `'<instance>.<part>'`, for example `'tissue.crypt-1/nucleus'` or `'roc.point'`.

### 4.2 The verbs

Defaults: moves use `io` (cubic in-out), entrances `out`, a result arrival may overshoot once (`back1`). After
each cue group the scheduler inserts a hold of at least 0.8 s.

| verb | form | default dur | what it draws | rose | night | ends |
|---|---|---|---|---|---|---|
| `appear` | `['appear', t, {how: 'draw'\|'pop'\|'grow'\|'wipe'}]` | 0.4 | `draw`: strokes along length, fills 0.15 s later. `pop`: 0.85 → 1.03 → 1. `grow`: from its source or baseline (a bar grows from its axis). `wipe`: region reveal along an axis | same | same | stays |
| `disappear` | `['disappear', t, {how: 'undraw'\|'shrink'\|'fade'}]` | 0.4 | reverse of appear; `fade` is banned for a value that changes (law §8) | same | same | gone |
| `fade` | `['fade', t, {to: 0.4}]` | 0.6 | alpha ramp; moves a target to the context plane | to 0.5 | to 0.4 | `until` |
| `scale` | `['scale', t, k, {origin: 'center'}]` | 0.7 | scales about an anchor; k in 0.6-1.6; stroke widths divided by k; collision check against neighbours | same | same | `until` |
| `glow` | `['glow', t]` | 0.4 | night: soft glow in the target's own hue. Rose: automatically becomes `mark` with `ring` | ring | glow | `until` |
| `spotlight` | `['spotlight', t, {push: 1.0}]` | 0.7 | everything outside the target's group dims; optional camera push up to 1.3 | rest 50 % + ring | rest 40 % + glow | `until` |
| `mark` | `['mark', t, kind]` with kind `circle`, `underline`, `bracket`, `box`, `highlight`, `tick` | 0.5 | teacher's pen in print register: c3 felt ellipse 10 px outside the bbox with overshoot tail; underline 8 px under baseline; brace with apex slot; highlighter block behind (z below) | as listed | same; ring may glow | `until` or stays |
| `annotate` | `['annotate', t, label, {side: 'auto'}]` | 0.6 | `leader` (§2.4) draws on 0.4 s, then label pops; label is text, a number or KaTeX; side chosen by free-space search | same | same | stays |
| `cross` | `['cross', t, kind]` with kind `strike`, `x`, `hatch` | 0.5 | `strike`: one c2 line through a term or tag. `x`: two c2 strokes across a part. `hatch`: mute hatch over a region + fade to 0.5 (eliminated) | same | same | stays |
| `travel` | `['travel', from, to, {carry, path: 'arc'\|'straight'\|{along: edgeId}, trail: 3, count: 1}]` | 0.8 | a copy of `carry` (a value, glyph or token from `from`) flies along the path; source stays as a dim ghost; target flashes on arrival; `trail` adds ghost echoes; `count > 1` makes a stream (flow) | same | same | lands |
| `morph` | `['morph', a, b, {match: 'auto'}]` | 0.9 | shapes: resample both outlines to N points, align start angle, interpolate. KaTeX: token match by id (`texMorph`). Numbers: digits roll. Grids: cell-wise | same | same | b stays |

### 4.3 Timing grammar (minimum tokens)

- `at: 2.4` absolute seconds, or `at: '+0.2'` relative to the previous cue's end (the default is `'+0'`).
- `dur` overrides the default.
- `until: 5.0` or `until: '+2'` returns a state cue (fade, scale, glow, spotlight, mark) to rest with reverse easing.
- `with: 'prev'` starts together with the previous cue.

Example: the attention lesson in 9 lines.

```js
cues: [
  ['appear',    'plane.q',    { how: 'draw' }],
  ['appear',    'plane.keys', { how: 'draw', at: '+0.3' }],
  ['spotlight', 'plane.k1',   { until: '+2.5' }],
  ['annotate',  'plane.k1.shadow', '1.28'],
  ['travel',    'plane.k1.shadow', 'scores.s1', { carry: '1.28' }],
  ['annotate',  'lift.sqrtd', '\\div\\sqrt{2}'],
  ['travel',    'weights.w', 'blend.y', { path: { along: 'tipToTail' }, trail: 3 }],
  ['mark',      'blend.y', 'circle'],
  ['cross',     'plane.k3', 'x', { at: '+0.5' }],
]
```

### 4.4 Composition rules (zero overlap, zero slop)

1. **One focus at a time.** At most one of `spotlight`, `glow`, `mark` is active per frame. The compiler rejects
   overlapping focus cues with a clear error, or (with `queue: true`) delays the later one.
2. **At most two moving cues at once**: one primary, one follower (`with: 'prev'`).
3. **Occupancy map.** Overlay cues (`annotate`, `mark`, `cross`, `travel` labels) reserve their footprint in the
   per-frame box list the engine already keeps for `labelFloat` (`drawnBoxes`, `drawnLines`, `objectBoxes` in
   `engine/ink.js:2152-2154`). An annotation that cannot find free space raises `S.issue`; it never overlaps silently.
4. **Scale never pushes into neighbours.** A `scale` whose grown box would hit another object raises an issue
   (or, with `room: 'fade'`, fades the neighbour to the context plane).
5. **Three easings only** (`io`, `out`, `back1`). No springs, no bounces, no per-cue bezier.
6. **Auto-hold.** ≥ 0.8 s after each group; 1.5 s at scene end. The scene length is computed, not guessed.
7. **Register.** Pen marks (`mark`) are print register. Leaders, dimension lines, travel paths are instrument
   register (registered, no wobble).
8. **Stroke invariance** under `scale` and camera moves.

### 4.5 Implementation shape (about 400-500 lines, one file `engine/cue.js`)

- `Ink.cue.compile(cues, {dur}) → plan`: once per scene. Resolves relative times, validates verbs and target names
  against the components' declared `parts`, checks focus conflicts, inserts holds, returns a frozen plan.
- `Ink.cue.state(plan, t, id) → { a, k, live, dim, draw }`: per-target modifiers. The scene wraps each component
  call in `S.g(Ink.cue.state(plan, t, id), () => …)`; `S.g` already supports `a`, `scale`, `live`, `dim` and `reg`
  (`engine/ink.js:1230-1245`).
- `Ink.cue.overlay(S, plan, t, anchors)`: draws overlay verbs after the hero, in a second pass within the frame,
  so anchors registered by the hero are known.
- Tests: determinism (same `t` → same SVG bytes), focus-conflict rejection, annotation collision issue, scale
  stroke invariance, every verb at t = start, mid, end for both palettes.

---

## 5. Component registry: `Ink.comp`

### 5.1 Contract

```js
Ink.comp.define('convWindow', {
  domain: 'dl', tags: ['convolution', 'filter', 'edge'],
  params: { image: 'grid', kernel: 'grid', at: 'int' },        // schema, validated
  defaults: { image: 'digit7', kernel: 'sobelX', at: 0 },
  states: { start: { at: 0 }, mid: { at: 12 }, done: { at: 24 } },  // named presets
  lod: { s: 160, m: 420, l: 900 },                               // detail level by box width (px)
  parts: ['input', 'window', 'kernel', 'products', 'sum', 'map', 'map.cell'],
  draw(S, box, p, ctx) { /* runs inside S.g({ reg: true }) by default */
    return { parts, anchors, readouts: { y } };
  },
});
```

Every component accepts the same five scene-level parameters:

| param | meaning |
|---|---|
| `size` | `'s' \| 'm' \| 'l'` or a box `{x, y, w, h}`. Picks the detail level (LOD) automatically. |
| `state` | a named preset or the driver value. |
| `focus` | part id(s) to make live (compiles to a `spotlight` or `mark` cue). |
| `annotations` | `[[part, label], …]`, compiled to `annotate` cues with auto placement. |
| `palette` | role mapping `{ subject: 'c1', opposer: 'c2', answer: 'c3', control: 'c4' }`; tokens only, never hex. |

### 5.2 Three detail levels per component

This is the key to "pick any asset from prior work and it looks right":

- **s (icon, ≤ 200 px)**: pictogram. The current catalogue icons live here. No offset, fewer parts.
- **m (panel, 300-500 px)**: structural: all parts, numbers on major elements, context plane simplified.
- **l (hero, ≥ 700 px)**: full anatomy, micro-kit marks, loupes, all numbers.

A component is accepted into the registry only with a golden sheet: 3 LODs × 2 palettes in one PNG.

### 5.3 Rules

- `draw` runs inside `S.g({ reg: true })`. Print accents must be requested through `ctx.accent(fn)`, which is the
  only place an offset fill is allowed.
- Seeds come from component name + instance id, so a reused asset looks identical across works.
- `readouts` are computed inside the component and bound by name in the scene
  (`read: ['heroNumber', { from: 'hero.readouts.ppv' }]`), so the math lives in one place and the hero number
  always agrees with the picture.
- Files: `engine/comps/<domain>/<name>.js`, a `<name>.card.md` of at most 15 lines (what it teaches, params,
  states, parts), and the golden sheet. `ink-catalog --list --domain bio`, `--inspect convWindow` print the card
  and the path to the sheet.
- Adapter: wrap existing `Ink.detail.*` (they already return `parts`), `Ink.tile` and `S.part` entries as comps.
  Merge duplicates (`receptivePatch` + `kernel` tile → `convWindow`).
- Scene composition stays declarative:

```js
{ layout: 'hero+read',
  hero: ['convWindow', { size: 'l', state: 'mid', focus: 'window' }],
  read: ['heroNumber', { from: 'hero.readouts.y' }],
  cues: [ … ] }
```

---

## 6. What to build

### 6.1 Eight flagship assets

Each is listed with what it replaces, the four layers (cause, mechanism, quantity, context), states, parts, and the
acceptance check I will apply at review.

**1. `convWindow` (deep learning).** Replaces `receptivePatch`, the `kernel` tile and `conv-kernel`.
- Cause: the window position (driver), drawn as a c4 frame on the input.
- Mechanism: input = a real glyph (the 7×7 `DIGIT` bitmap in `engine/detail-tissue.js:6-14`, upscaled) with pixel
  values printed in cells at LOD l; kernel with signed weights as numbers, positive = c1 tone, negative = c2 tone
  (one encoding everywhere); a strip of the 9 products under the kernel, a brace summing them.
- Quantity: the sum travels to its map cell; map cells use dot density = value; positive and negative in c1/c2.
- Context: the full image stays at the context plane; the finished map visibly shows the **edge of the 7**, so
  the learner sees what the filter detects.
- States: `start`, `mid`, `done`, `sweep`. Parts: `input`, `window`, `kernel`, `products`, `sum`, `map`, `map.cell`.
- Accept: any map value can be recomputed from the visible input values and kernel weights; the edge is
  recognisable in the `done` map with text hidden.

**2. `attentionGeometry` (deep learning).** Replaces the matrix-only attention film.
- Cause: the query vector q (driver: its angle), drawn in a 2D plane with keys k1-k3 as precision vectors.
- Mechanism: each score is the projection of k onto q, drawn as a projection shadow with a dimension line; the
  exponent "lift" is shown as bars rising, with the ÷√d step drawn as its own visible step.
- Quantity: weights as dot density on the value vectors; the blend y built tip-to-tail from weighted value vectors.
- Context: the matrices stay available as a small side readout (LOD m), linked by leaders.
- Accept: the blend arrow tip matches y = (0.34, 0.27) to within 2 px of the plot scale; no hidden step.

**3. `bayesPopulation` (statistics).** Upgrades `bayesSquare`.
- Cause: prevalence dial (c4).
- Mechanism: unit square split by prevalence and by test result; the positive set (TP ∪ FP) outlined as **one**
  c3 contour; a `condCrop` beat crops to the positive band and rescales it so PPV is the pink share of one rectangle.
- Quantity: areas; a `loupe` magnifies the sick column whenever it is under 24 px wide.
- Context: 1,000-dot population at LOD l (one dot per person), so "18 of 165 positives are sick" is countable.
- Accept: at prevalence 0.02 the TP area is clearly visible (via the loupe); PPV is visible as an area ratio
  with text hidden.

**4. `rocLinked` (statistics).** Upgrades `threshold-roc` and `rocDial`.
- Cause: the threshold as a physical blade on a shared score axis (`axisPro`) under both distributions.
- Mechanism: four regions with four distinct encodings: TP (c1 tone), FN (c1 light hatch), FP (c2 tone), TN
  (c2 light hatch). No mixed overlap tone: the overlap is split by class, drawn one over the other.
- Quantity: the ROC point with straight orthogonal projections to the FPR and TPR axes (values on the axes);
  a ghost trail of earlier thresholds; AUC shown **once**.
- Context: the diagonal (chance) in `hair`/`mute`.
- Accept: the blade position, the region areas and the point coordinates agree numerically; no wandering connector.

**5. `toggleSwitch` (biology and dynamical systems).** Replaces `gene-circuit`.
- Cause: inducer molecules (IPTG-style glyphs, c4) whose count follows the driver u.
- Mechanism: two promoter–operator–gene cassettes on a DNA strand (promoter arrow, operator site, gene body);
  LacI and TetR repressors drawn as simple registered protein silhouettes, **bound or unbound** to operator sites;
  blunt-T repression connectors.
- Quantity: bifurcation diagram, steady state vs u: S-curve with stable branches solid, unstable branch dashed,
  both fold points marked; the state dot travels and **jumps** at the fold; the return path traces the hysteresis loop.
- Context: an inset phase plane (reusing `phasePortrait`) with two nullclines, two stable nodes and a saddle.
- Accept: with text hidden, a learner can see that the jump happens at a different u going up than going down.

**6. `phasePortrait` (dynamical systems, neuroscience).** Replaces the `phasePlane` icon.
- Cause: the input current I (driver) shifting one nullcline.
- Mechanism: FitzHugh–Nagumo nullclines; `quiver` field with length = speed; `fixedPoint` glyphs by stability.
- Quantity: the trajectory with time dots every Δt (spacing = speed, so fast and slow phases are visible);
  a linked voltage trace strip (dual view, with travel between the two).
- Context: axes with physical meaning (v, w), minor ticks.
- Accept: at the bifurcation value the fixed point changes glyph and a limit cycle appears; time-dot spacing
  matches the trace's slope.

**7. `tissueSpecimen` (biology, spatial).** Upgrades `spatial-niche`, built on the registered crypt drawing in
`engine/detail-tissue.js` (`buildCrypt`, line 169).
- Cause: the query radius (driver), drawn with `dimLine` and a `scaleBar` in µm.
- Mechanism: cell types told apart by **shape**: epithelial (columnar, basal nuclei), goblet (mucin vacuole), T cell
  (small round, dense nucleus), fibroblast (spindle), macrophage (kidney nucleus); crypt lumen, lamina propria,
  one vessel.
- Quantity: neighbour edges with weight ∝ 1/distance; count `pips` per cell type; H&E-like halftone in nuclei
  (chromatin as `hair` speckle).
- Context: the surrounding tissue at the context plane; the niche ring is the only bold dashed shape.
- Accept: counts match the drawing (as `spatial-niche` already does); cell types identifiable with colour removed.

**8. `basisWarp` (mathematics, linear algebra).** Upgrades `basisFrame` / `basisShear`.
- Cause: matrix entries (driver: interpolation from identity to M).
- Mechanism: warped grid (`hair`), î and ĵ as precision vectors, a small asymmetric glyph (the letter F) carried by
  the map so a flip is visible.
- Quantity: the unit square's image with its area printed as det(M), tone if positive, hatch if negative; the
  eigen-directions as invariant lines that only stretch.
- Context: the original grid ghosted at the context plane.
- Accept: the F glyph mirrors exactly when det < 0; the area matches det(M).

### 6.2 Three showcase pages (bring all three back for final review)

Each must reuse at least two registered components and include one component from another domain.

**A. "Why a positive test can mislead" (statistics animation, about 45 s, `split` layout).**
- Components: `bayesPopulation` (left), `rocLinked` (right), `heroNumber` (PPV), micro-kit `loupe`.
- Driver: threshold t; prevalence fixed at 0.02, then a second beat at 0.30.
- Beats: (1) population appears; (2) the threshold blade moves on `rocLinked`, TP/FP regions resize; (3) the same
  areas `travel` into `bayesPopulation`; (4) `loupe` on the sick column; (5) `condCrop` to positives, PPV lands
  as hero number; (6) prevalence dial turns to 0.30 and the same crop gives 72 %.
- Words on screen: at most 8 ("sick", "well", "positive", "PPV" + numbers).

**B. "From a stained slide to two stain maps" (pathology page: 4 stills + 1 motion, replaces the H&E film).**
- Components: `tissueSpecimen` (biology), the `lamp` and `cuvette` parts from `engine/parts.js` (physics; the
  optical-density apparatus from `ref/`), `basisWarp` in projection mode (mathematics).
- Beats: (1) slide with a `loupe` on one pixel; (2) the pixel's light passes through a three-channel cuvette to
  give an OD vector (Beer–Lambert, linked to the OD reference); (3) in OD space, the hematoxylin and eosin vectors
  and the pixel's projection onto each; (4) the two derived maps appear in register with the slide: H lights
  nuclei, E lights stroma; (5) motion: the loupe slides across the slide and both concentration values update live.
- Accept: the H map visibly matches the nuclei of the source specimen.

**C. "What a filter sees" (deep learning animation, about 40 s, `hero+read`).**
- Components: `convWindow`, then the H-channel map from page B as a second input (biology reuse).
- Beats: (1) window sweeps the digit 7, products, sum, travel to map; (2) sweep accelerates, the edge map forms;
  (3) `morph` the input from the digit to the H-channel tissue map; (4) the same kernel finds nuclear boundaries;
  (5) `spotlight` one nucleus edge and its map cell.
- Accept: the first three map values are recomputable on screen; the tissue edge map is recognisable.

---

## 7. Review protocol for Wave 3 (what to send me)

For each flagship asset:
- the golden sheet (3 LODs × rose and night);
- one LOD l still with all text hidden (mute test);
- a recompute table: every readout on screen, the values it comes from, and where those values are drawn.

For each showcase page:
- a 6-frame contact sheet at even times, plus 2 full-resolution keyframes (one rose, one night);
- the cue list as written (to check token economy and the composition rules).

I will score each item 1-5 on: precision (register discipline), density (the four layers), hierarchy (squint
test), motion legibility (one focus, holds), palette discipline, and reuse. Anything scoring 2 or less on
precision or density goes back once with one concrete fix.

---

## 8. Build order (recommended)

1. DESIGN.md: Law 0, the two registers, new stroke tokens, new bans, `knockout`.
2. Linter rules `reg-violation`, `small-offset`, `dup-number`, `empty-quadrant`.
3. Micro-kit (§2.4); everything else depends on it.
4. `engine/cue.js` with tests.
5. `Ink.comp` registry and adapters for existing `Ink.detail.*`.
6. Flagships in this order: `rocLinked`, `bayesPopulation`, `convWindow` (they feed showcases A and C), then
   `tissueSpecimen`, `basisWarp` (showcase B), then `attentionGeometry`, `toggleSwitch`, `phasePortrait`.
7. Showcases A, C, B.
8. Change the `one-driver` still composition so it renders one hero at a chosen state with a ghost of the other
   states, instead of three equal panels.

## 9. Not checked

- I did not run any code or render anything.
- I did not inspect the night versions of the neon-test stills, `least-squares`, `grad-descent`, or the motion
  sheets.
- I read `detail-net.js` and `detail-tissue.js` only in the line ranges listed at the top.
- That the triptych layout comes from the `one-driver` pattern's static still is inferred from the build notes,
  not traced in `engine/story.js`.
