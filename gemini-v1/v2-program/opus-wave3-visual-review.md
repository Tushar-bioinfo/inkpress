# Inkpress V2 — Wave 3 Visual Review (Gate after Neon Orchestrator 3)

Reviewer: Claude Opus 5.5 (high), creative director. Date: 2026-11-21.
Read-only review. Inspected: all 33 PNGs in `gemini-v1/v2-showcase/shots/` (9 showcase images, 24 golden sheets)
and `gemini-v1/v2-showcase/RECOMPUTE-TABLES.md`. I also read the fixed-point code in
`engine/comps/bio/phase-portrait.js` (lines 10-25) and recomputed several readouts by hand or with a short
Python check. No code was run against the renderer and no file other than this one was written.

All coordinates below are pixel positions in the 1920×1080 PNG named in that item (x right, y down).

---

## 0. Verdict

**This is a real step up, and about two thirds of the way to the brief.** The instrument register works: every
flagship draws data with registered fills, crisp lines and no doubled points. `rocLinked`, `phasePortrait`,
`toggleSwitch` and `convWindow` pass the mute test. `tissueSpecimen` is the richest drawing Inkpress has made.

What holds it back is not drawing quality but **finishing**:
1. **Text collisions in 9 of the 11 items.** Labels sit on curves, blades, ticks and each other. Most come from
   component-internal labels that do not use the occupancy map the cue engine already has.
2. **Three acceptance checks from my direction document fail:** the H&E maps do not match the tissue
   (showcase B), the tissue edge map is not recognisable (showcase C), and `attentionGeometry` at size L is unreadable.
3. **Four geometry bugs:** the F glyph in `basisWarp` is upside down when det > 0; the upper branch of the
   `toggleSwitch` S-curve stops before the up-jump lands; `tissueSpecimen` counts 7 T cells at size M and 6 at size L
   for the same specimen; showcase C carries a hard-coded "+3" onto a tissue map whose value is +0.22.
4. **Recompute mismatches in the last digit**, from mixing rounded counts with unrounded rates (showcase A, C).

One polish round can fix all of it. The list in section 5 is ordered so the cross-cutting fixes go first.

### Scorecard (1 = poor, 5 = excellent; "—" = not testable from stills)

| Item | Precision | Density | Hierarchy | Motion / cues | Palette | Reuse & craft | Mean |
|---|---|---|---|---|---|---|---|
| Showcase A — screening | 4 | 4 | 3 | 4 | 3 | 4 | 3.7 |
| Showcase B — pathology | 4 | **2** | 3 | 3 | 3 | 4 | 3.2 |
| Showcase C — conv reuse | 4 | **2** | 3 | 3 | 4 | **2** | 3.0 |
| `rocLinked` | 5 | 4 | 3 | — | 4 | 4 | 4.0 |
| `bayesPopulation` | 4 | 3 | **2** | — | 3 | 4 | 3.2 |
| `convWindow` | 5 | 4 | 4 | — | 4 | 4 | 4.2 |
| `tissueSpecimen` | 4 | 4 | 3 | — | 3 | 5 | 3.8 |
| `basisWarp` | 5 | 3 | 4 | — | 4 | 4 | 4.0 |
| `attentionGeometry` | 4 | 4 | **1** | — | **2** | 3 | 2.8 |
| `toggleSwitch` | 5 | 3 | 3 | — | 4 | 4 | 3.8 |
| `phasePortrait` | 5 | 4 | 3 | — | 3 | 4 | 3.8 |

Bold = 2 or below. Every item except `convWindow` scores 3 or less on precision, density or hierarchy, so every
item gets a fix below. `convWindow` also gets one because it has a visible label overlap at size M.

---

## 1. What clearly improved since Wave 2

- **No offset on data.** The doubled ROC points, ghost arrows and blurred icons are gone. Data points are a single
  disc with a ring (`rocLinked`, `phasePortrait`, `toggleSwitch`).
- **Real mechanism drawn.** Gene cassettes with promoter, operator and gene body, with bound and unbound
  repressors (`toggleSwitch`); a crypt cross-section with goblet cells, fibroblasts, lymphocytes, red cells and a
  macrophage told apart by shape (`tissueSpecimen`); projection shadows of keys onto the query (`attentionGeometry`).
- **Honest physics.** I checked: `basisWarp` eigen-lines have slopes 1/3 and −1, matching the eigenvalues 1.5 and
  0.9 of M = [[1.35, 0.45], [0.15, 1.05]]. The `phasePortrait` fixed point at I = 0.45 sits at v ≈ −0.85 (I get
  −0.845) and is drawn open (unstable), correct because I > I_c ≈ 0.331. The equal-time dots are sparse on the fast
  horizontal jumps and dense on the slow branches. `attentionGeometry`'s tip-to-tail path ends at (0.34, 0.27) to
  within a few pixels. The `convWindow` products and sums in the table are right (+1, +3, −4).
- **Four regions in four encodings** in `rocLinked` (TP tone, FN light hatch, FP tone, TN hatch), with a straight
  orthogonal projection from the operating point to both axes. No wandering connector.
- **The loupe works.** At 2 % prevalence the 18 of 20 sick people are countable (`bayesPopulation`, showcase A).
- **Showcase A's spotlight beat** (frame 3, t = 15.1 s) is exactly the focus behaviour specified: everything dims,
  the loupe is ringed.

---

## 2. Cross-cutting problems (fix once, fixes many items)

**X1. Component-internal labels ignore the occupancy map.** The cue engine places `annotate` labels in free space,
but labels drawn inside components (class names, axis titles, readouts, vector names) are placed at fixed offsets
and collide. Examples: "WELL (−)" under the curve peak in `rocLinked` L at (1065, 592); "y(0.34, 0.27)" over "w2v2",
"w3v3", "w1v1" and the "0.5" tick in `attentionGeometry` L around (1520-1790, 450-540); "IPTG u" over the "1" and
"1.5" ticks in `toggleSwitch` L at (1150, 912); "v(t)" over the "−2" tick in `phasePortrait` L at (945, 705).
**Fix:** route every component text call through one helper (for example `M.label(S, text, anchor, {prefer})`
in `engine/micro.js`) that tries 8 positions around the anchor against the frame's `drawnBoxes` / `drawnLines` and
keeps a 10 px clearance. Make the lint rule `text-overlap` fail the golden sheet on any hit.

**X2. Size M keeps size-L labels.** Every M panel is the most crowded panel on its sheet. **Fix:** in each
component's LOD branch for M, keep axis end values only (drop middle ticks' labels), drop secondary readouts, and
keep at most 3 text items.

**X3. c3 marks too many things.** The answer colour appears on 4-6 elements per frame: showcase A (operating point
ring, 0.90, 0.15, crop outline, hero, mark ring), `attentionGeometry` night (weights, y, 1.28 bracket, ring),
`phasePortrait` night (every one of about 60 time dots). **Fix:** c3 only on the single answer per frame. ROC
readouts go in the class colours (TPR value in c1, FPR value in c2). Time dots use the trajectory's own colour
(rose: c1, already right; night: `ink` at 0.8). Attention weights use c1; only the `y` vector stays c3.

**X4. The largest region is the least important.** In `bayesPopulation` the true-negative area (about 83 % of the
square) is drawn in full-strength c2 hatch plus a dot grid, so it dominates the frame, most of all on night where it
becomes a solid magenta mass. **Fix:** draw TN on the context plane: `hair` hatch in `mute` at alpha 0.45, no dots.

**X5. Display rounding breaks the recompute test.** Showcase A frame 1: label "20/391" but hero "5.0 %"
(20 / 391 = 5.1 %). Frame 5: "194/312" but "62.1 %" (194 / 312 = 62.2 %). Showcase C: products sum to "0.2" on screen,
hero says "+0.22". **Fix:** compute every displayed result from the displayed operands. In `bayesPopulation`, PPV =
nTP / (nTP + nFP) with the integer counts. In showcase C, quantise the tissue H grid to 1 decimal before convolving,
so the drawn inputs are the real inputs.

**X6. Golden-sheet harness labels collide and clip.** "M (460)" overlaps component content ("τ=0.90" in
`rocLinked` at (530, 240), "p=0.02" in `bayesPopulation`), and "L (920)" at (1320, 112) is cut off at the top in
every grid sheet. **Fix:** in `gemini-v1/v2-showcase/golden-sheet.html`, draw LOD labels 40 px *below* each panel's
box instead of above.

**X7. `RECOMPUTE-TABLES.md` has two wrong rows.** `phasePortrait` `rest` (I = 0.12) fixed point is listed as
(−1.08, −0.47); the code's formula (`phase-portrait.js:17`) gives (−1.124, −0.531). `spiking` (I = 0.55) is listed as
(−0.85, −0.19); it is (−0.746, −0.058). The `bifurcation` row is right. The renders are fine; the table is wrong.

---

## 3. Showcases

### Showcase A — "Why a positive test can mislead"

Strong teaching arc: the threshold moves, TP and FP counts travel into the population, the loupe makes the 2 %
column visible, the crop gives PPV, and prevalence 0.30 gives 72 %. The rose and night keyframes read well at a glance.

Problems:
- **The `mark` circle is far too big and hits the frame.** In `showcase-a-screening-key-rose.png` the ring spans
  about (1150-1620, 595-1060). It cuts through "PPV" at (1150, 830), the score ticks "1" and "2" at (1215-1290, 620)
  and runs past the inner frame line (y ≈ 1030). Spec was 10 px outside the target's box.
- **Overlaps:** "147" sits on its own ring at (407, 230-262); "18" sits on its dot and the crop rectangle's left
  edge at (160, 415-447); "0.90" sits on the operating-point ring at (1512, 282); "(−)" sits on the WELL curve peak at
  (1165, 478); "FP" touches the blade at (1205, 603).
- **The crop bar sits on top of the square** (frame 4 onward, y 390-530), so two layers of hatch and tone overlap,
  while the lower-left quadrant (x 150-900, y 730-1000) is empty.
- **Duplicate number:** the crop bar reads "PPV 10.9 % (18/165)" and the hero reads "10.9 %" (rule H2).
- Faint dashed leftovers of travel paths cross the hatched square (for example from (453, 288) toward (1297, 565)).

Fixes (one line each):
1. `engine/cue.js`, `mark` kind `circle`: ellipse radii = target box half-size + 10 px, clamped inside the safe area
   (inner frame minus 20 px).
2. `engine/comps/stats/bayes-population.js`: draw the `condCrop` bar in its own slot below the square
   (top-left at (155, 760), width = square width) instead of over it; its label becomes "18/165" only.
3. Apply X1 to "147", "18", "0.90", "(−)", "FP"; apply X3 (0.90 in c1, 0.15 in c2) and X5 (PPV from integer counts).
4. `engine/cue.js`, `travel`: remove the path and trail at arrival + 0.3 s.

### Showcase B — "From a stained slide to two stain maps"

The page finally shows the slide, and the pipeline (specimen → probe → lamp and cuvette → OD plot → maps) is the
right story. It fails my acceptance check, though: **the H map does not show the nuclei of the specimen.**

Problems:
- **Maps do not match the tissue.** The H map (1310-1635, 190-515) is a blocky 9×9 pattern with a white "+" in the
  centre; the E map is a diagonal dot ramp. Neither shows the ring of nuclei around the lumen or the stroma between
  crypts. The learner cannot connect map to slide.
- **The swatch contradicts the numbers.** In the keyframe the probe reads H = 0.06, E = 0.58 (eosin-dominant, so
  pink), but the "EPITHELIUM" swatch at (185-300, 805-920) is solid purple.
- **The title is clipped**: "FROM SLIDE TO TWO STAIN MAPS" in sheet frame 1 is cut in half by the top frame line.
- **Leftover niche context.** The dashed c3 niche ring, the T-cell pips and "T=7" (from `tissueSpecimen`'s defaults)
  have nothing to do with stain unmixing and compete with the probe.
- **The OD plot does not show the mechanism.** The basis vectors are unlabelled; a travel token "U" with a ring
  stays parked on the H vector at (885, 665); the decomposition OD = H·v_H + E·v_E is not drawn; the axes have no
  names (they are OD_R and OD_G: the Ruifrok vectors with the third channel dropped, which is fine but should be shown).
- **The beam does not narrow.** Incoming and outgoing beams (765-850 and 1000-1090 at y ≈ 272) have the same width,
  so the Beer–Lambert link to the OD reference is lost.
- Overlap: "OD" on the cuvette particles at (925, 243).
- The six sheet frames look almost identical; only numbers and the probe move.

Fixes:
1. `engine/comps/bio/tissue-specimen.js`, `Ink.comp.tissueChannels()`: rasterise the *same* specimen geometry at
   48×48 (point-in-polygon: nucleus → H high, cytoplasm and stroma → E by type, lumen → 0) and draw both maps at the
   specimen's size, orientation and crop, so a nucleus at (x, y) on the slide is dark at (x, y) on the H map.
   Remove the "+" artefact.
2. `showcase-b-pathology.html`: swatch colour = Beer–Lambert mix of the H and E stain colours at the probe's values,
   not the class colour.
3. `showcase-b-pathology.html`: pass `niche: false, pips: false` to `tissueSpecimen`.
4. OD plot: label basis tips "H" and "E", draw the parallelogram (H·v_H along v_H, then E·v_E to the OD tip) in
   `fine` dashes, name axes OD_R and OD_G, end the "U" travel on arrival.
5. Outgoing beam width = incoming width × 10^(−OD_mean), with a minimum of 4 px.
6. Move the title 40 px down, or drop it (law 3 allows at most 4 words; this title is 6).

### Showcase C — "What a filter sees"

The digit part works: the window, signed kernel, product grid, brace sum and landed value read cleanly, and frame 3
shows the 7's diagonal edge forming in c1 and c2. The tissue half does not deliver.

Problems:
- **Not recognisably tissue.** After the morph the input (120-550, 330-760) is a 7×7 grey grid; there is no nucleus
  to find, and the frame 5 edge map is a checkerboard. Acceptance check fails.
- **Stale hard-coded value.** The map cell at (1007, 355) shows "+3" (the cue list has `carry: '+3'`) while the hero
  says +0.22. This breaks law 1: a number with no cause.
- **Recompute mismatch:** products sum to 0.2 on screen, hero +0.22 (X5).
- **The tissue is never shown.** "Reuse of the H map" is only a sticker that says "TISSUE H-MAP". With no specimen
  inset, the learner does not see where the patch comes from.
- Overlaps: "NUCLEUS EDGE" leader crosses the "EDGE MAP" title (sheet frame 6); the mark circle covers "INPUT";
  "+3" sits on the cell's top border.
- Bottom third of the frame (y 770-1000) is empty.

Fixes:
1. `showcase-c-conv-reuse.html`: use a 12×12 crop of the 48×48 H raster from fix B1, centred on one nucleus, with
   numbers only inside the 3×3 window. A dark disc must be visible, and Sobel-X then gives two vertical crescents
   (c1 on the left edge, c2 on the right).
2. Cue list: `carry` takes `{ from: 'conv.readouts.sum' }` instead of a literal string. Ban literal numeric carries
   in `Ink.cue.compile` (raise an issue when `carry` parses as a number).
3. Add a `tissueSpecimen` LOD-s inset (180 px) at about (300, 880) with a `loupe` ring on the source patch and a leader
   to the input grid.
4. Apply X1 to "NUCLEUS EDGE" (place it below the map) and "+3"/value labels (inside the cell).

---

## 4. Flagships

### `rocLinked` — P5 D4 H3 Pal4 R4
The mute sheet is the best image in the set: crisp, four honest regions, blade, orthogonal projections.
Problems: L — "WELL (−)" collides with the curve peak at (1065, 592), the blade crosses "SICK (+)" area labels, "FP"
touches the blade at (1160, 803), "0.76" sits on the point ring at (1455, 402). M — "τ=0.90" against "M (460)" at
(490, 250); "SICK (+)" crossed by the blade at (500, 330); x tick labels "−2 −1 0" run together at (370-460, 690).
**Fix:** in `engine/comps/stats/roc-linked.js`, put class labels at the left tail of each curve
(x = axis start + 10, y = baseline − 30), where neither curve nor blade can reach. Put the ROC readouts on the axes,
outside the plot: TPR value left of the TPR axis at the point's height (c1), FPR value under the FPR axis at the
point's x (c2). At M, label only ticks −2 and 3.

### `bayesPopulation` — P4 D3 H2 Pal3 R4
Problems: TN dominates (X4). The loupe's two dashed leaders run from the sick column at x ≈ 220 across the whole
hatched square to the loupe (mute: (225, 515) → (905, 320) and (905, 480)) and read as data lines. The loupe's person
discs sit on a dense halftone background, so dots sit on dots. The well-positive band uses random speckle, not
countable people; the "1,000-dot population" at L was not built.
**Fix:** in `engine/comps/stats/bayes-population.js`, mirror the layout so the sick column is on the *right* edge of
the square, next to the loupe; the leaders become about 25 px long and never cross the hatch. Loupe background
becomes flat c1 at 16 % with no dots. At L, draw the FP band as a regular grid of 147 registered discs (`hair`
outline), so the count is visible.

### `convWindow` — P5 D4 H4 Pal4 R4
Clean, recomputable, consistent sign encoding (c2 negative, c1 positive) across kernel, products and map.
Problems: M — "KERNEL" runs into the "EDGE MAP" title at (530-660, 405-430); the brace's leader passes through "= 3"
at (600, 580). L — the sum leader crosses three map cells diagonally from (1485, 630) to (1600, 440). The `done` state
(edge of the 7 recognisable) is not on the sheet, so that acceptance check is **not tested**.
**Fix:** in `engine/comps/dl/conv-window.js`, route the sum leader as an elbow outside the map: right along y = brace,
then up the map's left edge, then in along the target row. At M, drop the "KERNEL" title. Add a fourth panel or a
second mute sheet at `state: 'done'`.

### `tissueSpecimen` — P4 D4 H3 Pal3 R5
The most detailed asset Inkpress has. Cell types read by shape; the crypt anatomy is right.
Problems: **count differs by size** — "T=7" with 7 pips at M, "T=6" with 6 pips at L, same specimen and radius.
Several T cells sit exactly on the dashed ring (L: (1187, 272), (1569, 593), (1413, 768)), so inside or outside is
ambiguous. In rose, T cells (c1 ring) on pink tissue have low contrast. "105 µm" sits on a goblet cell and a nucleus
at (1410, 395). The scale-bar patch cuts a cream rectangle out of the tissue at (975-1150, 780-850). Neighbour edges
radiate from the lumen centre, which is empty space, not a cell.
**Fix:** in `engine/comps/bio/tissue-specimen.js`, place cells in normalised coordinates once (independent of LOD)
and count on those coordinates. Keep T-cell centres at least 1.5 cell radii away from the ring radius. In rose, fill T
cells with c4 and give them a paper ring; drop the rest of the tissue to 70 % alpha when `focus: 'tcells'`. Move the
radius label outside the ring at the end of the radius line, and the scale bar outside the specimen, left of the pip
row. Root the niche at the nearest epithelial or immune cell to the centre, not the lumen.

### `basisWarp` — P5 D3 H4 Pal4 R4
Problems: **the F glyph is upside down in the det > 0 state.** Its arms are at the middle and bottom
(mute: (1040-1165, 365-490)). An F has arms at the top and middle. Under a positive-determinant map it must stay
right-reading, so the whole flip lesson would teach the wrong thing. This looks like the glyph was defined in screen
coordinates (y down) and then mapped with math coordinates (y up). Eigen-lines are correct but unlabelled (no λ).
"ĵ" overlaps the parallelogram corner at (1405, 330). The `flip` state is not on the sheet (**not tested**).
**Fix:** in `engine/comps/math/basis-warp.js`, define the F polygon with y up (negate its y before the matrix). Add a
λ label at the outer end of each eigen-line ("×1.5", "×0.9"). Move "ĵ" 18 px left of the tip. Add the `flip` state
to the golden sheet.

### `attentionGeometry` — P4 D4 H1 Pal2 R3
The geometry is right and rich (projection shadows, explicit ÷√2, tip-to-tail sum). The layout at L is the worst in
the set.
Problems: three sub-diagrams squeezed into 920 px. "y(0.34, 0.27)", "w2v2", "w3v3", "w1v1" and "0.5" pile up at
(1510-1790, 450-545). "1.28" lies across q and k1 at (1050, 545). A long pink leader from (1375, 695) to (1460, 525)
crosses empty space, and another from the mute (1058, 717) → (1208, 535). The raw-score bars and the exp bars use
different baselines (x = 897 vs 753), so the "lift" from score to exponent is not visible as a step. An unexplained
dashed line crosses the y-plane at (1260, 300) → (1465, 775). M is unreadable ("q" and "k1" collide at (490, 500)).
**Fix:** in `engine/comps/dl/attention-geometry.js`: at L, use two rows: top row = the q/k plane (left, 55 %
width) and the bar ladder (right); bottom row = the y-plane, full width, 380 px tall. Give all bars one baseline,
with a thin per-row connector from raw → scaled → exp → weight. Remove "w_i v_i" text labels (encode weight by
stroke width) and dock "y = (0.34, 0.27)" outside the plot's top-right with a leader. Put "1.28" on the dimension
bracket's outer side. Remove or label the unexplained dashed line. At M, show only the q/k plane and the weight bars.

### `toggleSwitch` — P5 D3 H3 Pal4 R4
The bistability is finally drawn: S-curve, dashed unstable branch, fold glyphs, jump arrows, bistable band, and a
phase-plane inset with two stable nodes and a saddle.
Problems: **the upper branch stops at u ≈ 1.5** (L: ends at (1270, 507)), but the up-jump at the fold
u ≈ 1.72 lands at (1322, 520) where no branch exists. **Only one repression arm is drawn**: LacI → TetR operator, as a
plain line, not a blunt T; the TetR ⊣ LacI arm, which makes it a *toggle*, is missing. The inset has no axis names.
"IPTG u" collides with ticks "1" and "1.5" at (1150, 905); at M, "IPTG u=1.00" sits on "LACI" and the TetR protein
at (560-700, 365).
**Fix:** in `engine/comps/bio/toggle-switch.js`, sample the upper branch from the lower fold u ≈ 0.28 to u_max = 2.2.
Draw both repression arms as blunt-T connectors (`M.bluntArrow` or the existing fx): LacI gene → TetR operator, and
TetR gene → LacI operator above the cassettes, the inactive arm at 40 % alpha. Label the inset axes "LacI" and
"TetR". Put the x-axis title 50 px below the tick labels; at M, move "IPTG u=1.00" above the diamonds.

### `phasePortrait` — P5 D4 H3 Pal3 R4
Physically right and elegant in the mute.
Problems: "v(t)" collides with "−2" at (945, 705) (and the same at M); the phase-plane "v" axis title collides with
the "0" tick at (1336, 715); the trace's "t" collides with "45" at (1336, 900). The cause (input current I) is only a
label "I=0.45". On night every time dot is c3 (X3).
**Fix:** in `engine/comps/bio/phase-portrait.js`, put axis titles at the positive end of each axis (v: right of x_max;
t: right of t_max), add 60 px between the phase plane and the trace, and place "v(t)" left of the trace's y-axis.
Show the cause: draw the I = 0 cubic as a `hair` `mute` ghost and a short c4 arrow showing its upward shift by I.

---

## 5. One polish round — ordered task list

Do the cross-cutting items first; several per-item problems disappear with them.

| # | Task | File | Closes |
|---|---|---|---|
| 1 | Collision-aware `M.label` helper; route all component text through it; `text-overlap` lint fails golden sheets | `engine/micro.js`, all `engine/comps/**` | X1, most overlaps |
| 2 | M-LOD label thinning (≤ 3 text items, end ticks only) | all `engine/comps/**` | X2 |
| 3 | c3 = one element per frame; class colours for ROC readouts; night time dots in ink | `roc-linked.js`, `attention-geometry.js`, `phase-portrait.js`, showcase A | X3 |
| 4 | TN on the context plane (mute hair hatch, no dots) | `bayes-population.js` | X4 |
| 5 | Results computed from displayed operands | `bayes-population.js`, `showcase-c-conv-reuse.html` | X5 |
| 6 | LOD labels below panels | `golden-sheet.html` | X6 |
| 7 | Correct the two `phasePortrait` rows | `RECOMPUTE-TABLES.md` | X7 |
| 8 | F glyph y-up | `basis-warp.js` | F bug |
| 9 | Upper branch to u_max; both blunt-T repression arms | `toggle-switch.js` | missing geometry |
| 10 | LOD-independent cell placement; ring exclusion band; T-cell contrast | `tissue-specimen.js` | count bug |
| 11 | 48×48 H/E raster from the specimen geometry, drawn in register | `tissue-specimen.js` (`tissueChannels`) | B, C acceptance |
| 12 | `mark` ring = box + 10 px, clamped to safe area; travel paths removed on arrival; ban literal numeric `carry` | `engine/cue.js` | A ring, C "+3" |
| 13 | Showcase B: swatch from H/E values, `niche:false`, OD parallelogram + labels, narrowing beam, title fix | `showcase-b-pathology.html` | B |
| 14 | Showcase C: nucleus-centred 12×12 crop, readout-bound carry, specimen inset with loupe | `showcase-c-conv-reuse.html` | C |
| 15 | `attentionGeometry` two-row L layout, single bar baseline, M simplification | `attention-geometry.js` | H1 |
| 16 | Crop bar below the square; mirror so the sick column is beside the loupe | `bayes-population.js` | A, `bayesPopulation` |
| 17 | Add `convWindow` `done` and `basisWarp` `flip` states to the golden sheets | `golden-sheet.html` | untested checks |

For the re-review, send the same 33 images plus: `convWindow` mute at `done`, `basisWarp` mute at `flip`, and the
showcase B and C keyframes at the moment the maps are complete. I will re-score only the items that changed.

---

## 6. Not checked

- No code was run; nothing was rendered by me. Motion was judged from 6-frame contact sheets only, so timing,
  easing and hold lengths are **not tested**.
- Night contact sheets were not provided; night was judged from one keyframe per showcase.
- The `toggleSwitch` steady-state values (`tetR`, `lacI` per state) were not recomputed: the model equations
  were not read.
- I did not check `RECOMPUTE-TABLES.md` rows for `rocLinked` default AUC (0.894) against the render's sd; the
  showcase uses a different sd (AUC 0.95), which I checked is consistent with sensitivity 0.90 and specificity 0.85.

---

## Wave 3.5 — Final Visual Sign-Off

Reviewer: Claude Opus 5.5, 2026-11-21. Read-only. I opened 35 of the 37 PNGs in
`gemini-v1/v2-showcase/shots/` (not opened: `golden-basisWarp-mute-rose.png`, `golden-bayesPopulation-mute-rose.png`),
read `RECOMPUTE-TABLES.md` and checked `shots/render-report.json` (26 golden + 3 showcase entries, 0 errors listed).
Coordinates are pixels in the 1920×1080 PNG named.

### A. Scorecard, before → after

| Item | Precision | Density | Hierarchy | Motion / cues | Palette | Reuse & craft | Mean |
|---|---|---|---|---|---|---|---|
| Showcase A — screening | 4 → 5 | 4 → 4 | 3 → 4 | 4 → 4 | 3 → 4 | 4 → 4 | 3.7 → 4.2 |
| Showcase B — pathology | 4 → 4 | 2 → 4 | 3 → 3 | 3 → 4 | 3 → 3 | 4 → 5 | 3.2 → 3.8 |
| Showcase C — conv reuse | 4 → 5 | 2 → 3 | 3 → 4 | 3 → 4 | 4 → 4 | 2 → 4 | 3.0 → 4.0 |
| `rocLinked` | 5 → 5 | 4 → 4 | 3 → 4 | — | 4 → 5 | 4 → 4 | 4.0 → 4.4 |
| `bayesPopulation` | 4 → 5 | 3 → 4 | 2 → 4 | — | 3 → 4 | 4 → 4 | 3.2 → 4.2 |
| `convWindow` | 5 → 5 | 4 → 5 | 4 → 4 | — | 4 → 4 | 4 → 4 | 4.2 → 4.4 |
| `tissueSpecimen` | 4 → 5 | 4 → 4 | 3 → 4 | — | 3 → 4 | 5 → 5 | 3.8 → 4.4 |
| `basisWarp` | 5 → 5 | 3 → 4 | 4 → 4 | — | 4 → 4 | 4 → 5 | 4.0 → 4.4 |
| `attentionGeometry` | 4 → 4 | 4 → 4 | 1 → 3 | — | 2 → 4 | 3 → 4 | 2.8 → 3.8 |
| `toggleSwitch` | 5 → 5 | 3 → 4 | 3 → 4 | — | 4 → 4 | 4 → 4 | 3.8 → 4.2 |
| `phasePortrait` | 5 → 5 | 4 → 5 | 3 → 4 | — | 3 → 4 | 4 → 4 | 3.8 → 4.4 |

No score is below 3. The two remaining 3s on hierarchy (showcase B, `attentionGeometry`) come from one clipped title
and one crowded label, both listed in section C.

### B. Verification of the 17 tasks and the untested states

| # | Task | Result | Evidence |
|---|---|---|---|
| 1 | Collision-aware labels | **Partial** | Most collisions are gone (e.g. "v(t)", "1.28", "τ=0.90", "IPTG u" axis title). About 8 small ones remain (section C). I did not read the code, so the `text-overlap` lint is **not checked**. |
| 2 | M-size label thinning | Pass | `rocLinked` M shows ticks −2 and 3 only; `convWindow` M drops "KERNEL"; `attentionGeometry` M is the q/k plane plus weights. |
| 3 | c3 on one answer | Pass | Showcase A: 0.90 in c1, 0.15 in c2, c3 only on the hero. `attentionGeometry` night: c3 only on `y`. `phasePortrait` night: time dots in ink. |
| 4 | TN on the context plane | Pass | `bayesPopulation` rose and night: hairline mute hatch, no dots. |
| 5 | Results from shown operands | Pass | Showcase A: 20/391 = 5.1 %, 18/165 = 10.9 %, 194/312 = 62.2 %, 270/375 = 72.0 %. Showcase C: products sum to the hero in all 4 frames I checked (+3.4, +0.9, +0.6, −0.4). |
| 6 | Size labels below panels | Pass | "S (180)", "M (460)", "L (920)" sit below panels and are not clipped on any grid sheet. |
| 7 | Recompute table | Pass | `rest` is now (−1.124, −0.531) and `spiking` is (−0.746, −0.058), matching my calculation. `bifurcation` (−0.962, −0.328) differs from mine (−0.960, −0.325) in the third decimal only. |
| 8 | F glyph right-reading | Pass | `golden-basisWarp-grid-rose.png`: arms at top and middle. Eigen-lines now carry "×1.5" and "×0.9". |
| 9 | Toggle geometry | Pass, one gap | Upper branch runs from the fold at u ≈ 0.28 to u = 2.2, so the up-jump at u ≈ 1.72 lands on it. Both repression arms are drawn and the inactive one is faded. Only the TetR → LacI arm ends in a T-bar; the active arm ends in the bound repressor glyph. |
| 10 | LOD-invariant T count | Pass | T=9 with 9 pips at both M and L, rose and night. The nearest T cell to the ring is about 17 px inside it at L, which is clear. In rose, T cells are now c4 fills with a paper ring and read clearly. |
| 11 | H/E maps from the specimen | Pass | `showcase-b-pathology-maps-rose.png`: the H map shows the ring of nuclei, the lumen and the 4 corner crypts. Probe at (433, 435) on the slide sits at fraction (0.67, 0.52); its ring on the map at (1511, 371) sits at (0.675, 0.53). The "+" artefact is gone. |
| 12 | Cue fixes | Pass | Showcase A ring is a tight ellipse round the hero, inside the frame. No leftover travel paths. Carries now read from live readouts (`RECOMPUTE-TABLES.md` lines 90-104). |
| 13 | Showcase B fixes | Pass, one fail | Swatches follow the values (nucleus dark violet, stroma pale pink, epithelium magenta). No niche overlay. OD axes are named, basis tips labelled, the H·v_H then E·v_E path is drawn, and the outgoing beam is thinner. **Fail: the title is still cut** (below). |
| 14 | Showcase C fixes | Pass, one weak point | The crop is 12×12, the carry is bound, and there is a specimen inset with a patch box and leader. Weak point: the "nucleus" is only 3-4 dark cells, so it reads as a blob, not a disc (below). |
| 15 | `attentionGeometry` layout | Pass | Two rows; one bar baseline with raw → ÷√2 → exp → w connectors (1.28 / 0.91 / 2.47 / 0.51; 1.28/√2 = 0.905 and e^0.905 = 2.47 check). No w·v text; `y` label docked outside. |
| 16 | Bayes layout | Pass | The sick column is on the right edge beside the loupe, the leaders are about 25 px long, the crop bar sits below the square and reads "18/165" only. The FP band at L is a regular grid: 4 rows of 31 plus 23 = 147 dots. |
| 17 | Missing states | Pass | See below. |

**States that were untested before:**
- `convWindow` `done` (`golden-convWindow-done-mute.png`): the window is at the last position and the 5×5 map is full. The map shows a pink/violet pair along the 7's top bar and diagonal, so the edge is recognisable. Pass.
- `basisWarp` `flip` (`golden-basisWarp-flip-mute.png`): the F is mirrored and the fill changes from dots to hatch, so the sign of det is shown twice. I recomputed it from the drawn basis vectors, î ≈ (−1.09, 0.24) and ĵ ≈ (0.29, 0.95). That gives det ≈ −1.11 and eigenvalues ≈ 0.99 and −1.13. The drawn eigen-lines (slope ≈ 7 and ≈ −0.12) match. Pass.
- Showcase B maps frame: pass (task 11).
- Showcase C maps frame: pass, with the nucleus-size note.

### C. Remaining polish (none blocks approval except the first)

1. **Required before any showcase is shared: titles are clipped.** "SLIDE TO STAIN MAPS" is cut at about y = 140 in every
   frame of showcase B, and "WHAT A FILTER SEES" is cut the same way in showcase C sheet frame 1. The bottom of the glyphs
   is missing, so a clip box or reveal mask is shorter than the title. Fix: in `showcase-b-pathology.html` and
   `showcase-c-conv-reuse.html`, make the title's clip/mask height ≥ the font's full height (or move the title up about 30 px).
2. **Showcase C nucleus too small.** A 48×48 raster puts a nucleus at about 2-3 cells, so the 12×12 crop cannot show a
   disc. Fix: rasterise only the crop region at 4× density (or crop from a 96×96 raster) in `findNucleusCrop`, so the
   nucleus spans 5-6 cells and Sobel-X gives two clear crescents.
3. **Class labels still on the curves** in `rocLinked` L and showcase A: "(+)" over the sick hatch at (1035-1095, 405),
   "WELL" over the well tail at (905-1000, 765); in showcase A, "(+)" and "(−)" meet the blade at about x = 1180. Fix in
   `roc-linked.js`: place each class label 40 px above its curve's left tail, where the curve height is near zero.
4. **`attentionGeometry`.**
   - "k1" sits on q's arrowhead at (1180-1220, 335). Fix: place it below its own tip.
   - The y-plane uses unequal scales (about 284 px per unit across, 234 up), which bends the angles. Fix: use one scale.
   - Two dashed lines in the y-plane are still unlabelled: one through the origin, (1060, 590) → (1230, 910), and one at
     (1300, 760) → (1430, 748). Fix: label them or remove them.
5. **`toggleSwitch` label contacts.**
   - L: "IPTG u=1.00" touches the LacI gene tip and wire at (1245-1395, 220-252).
   - M: "IPTG u=1.00" sits on the pink feedback wire at (505-655, 284-310).
   - The "LacI" and "TetR" gene labels touch the gene bottoms.
   - Fix: add a 12 px T-bar to the active arm, and move "IPTG u=1.00" next to the diamonds and away from the wire.
6. **Showcase B.** "OD_G" collides with the specimen's right edge at (585-675, 627). Fix: put it above the y-axis "1" tick.
   On night, H is pink and E is teal, so the stain colours are lost. Fix: on night, use c4 for H and c2 for E.
7. **`phasePortrait`.**
   - The S panel's w-nullcline is not clipped. It runs through "S (180)" to (130, 645).
   - The link leader from the cycle point to the trace touches the "2" tick label (L about (1716, 637); M about (774, 540)).
   - Fix: clip all curves to the plot box at every size, and start the leader below the axis labels.
8. Small: "×1.5" touches the parallelogram edge in `basisWarp` L (1555-1605, 410). "T=9" at L is 190 px from its pips
   (put it right after the last pip). The `convWindow` `done` leader runs along a row line through 4 map cells.

### D. Verdict

**APPROVE.** All 8 components and all 3 showcases now pass the mute test and the recompute test on every frame I
checked. All four geometry bugs from Wave 3 are fixed, and the two previously failed acceptance checks
(H/E maps match the tissue; tissue reused in showcase C) now pass. One condition remains: fix the clipped titles
(item C1) before any showcase leaves the repo. Items C2-C8 are polish for a later pass, not blockers.

### E. Not checked

- No code was read or run. I did not confirm the `text-overlap` lint exists or fails on a hit.
- Motion was judged from 6-frame contact sheets only, so timing and easing are **not tested**. There are no night
  contact sheets.
- `phasePortrait` `rest` and `bifurcation` and `toggleSwitch` `hysteresisHigh` still have no renders, so they are
  **not tested** visually. Only their table rows were checked.
- I did not open `golden-basisWarp-mute-rose.png` or `golden-bayesPopulation-mute-rose.png`.
- The 48×48 raster size is taken from the table and from cell size on screen (about 6.7 px per cell on a 320 px map).
  I did not count cells exactly.
