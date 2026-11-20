# Inkpress Teaching Map

Read once per lesson at step 2. Follow this map so any learner can trace every number from input to geometry to limit.

## 1. Spine and zoom ladder
Fixed end order, flexible middle:
```text
overview (L0) -> input (L1) -> by-hand 1 unit (L2->L3) -> unit 2 faster -> fan-out (L1) ->
  picture / plot -> formula (numbers first) -> what-if knob -> limits (same toy) -> next (L0)
```
- **Zoom ladder:** `L0` full architecture -> `L1` one layer/stage -> `L2` one unit (neuron, cell, or sample) -> `L3` arithmetic or 2D geometry, then zoom back out to `L1`/`L0`. Every close-up answers the question left by the step before.

## 2. One toy, multiple forms, named dimensions
- **One toy throughout:** 3–6 items, matrices `<= 4x4`, at most 2 decimals, chosen with a visible turn (e.g. one neuron `> 0`, one `< 0`, or a knob edit flipping the decision). Never type derived outputs, sums, or shapes; the kit computes them.
- **2+ forms for the same data:** show the same values as pixel/table strip `<->` labelled vector `<->` weighted edge or 2D point while locking identity colours (`x c1`, `W c4`, `b c2`, `h c3`, `z ink`).
- **Named dimensions:** keep matrices compact so labels breathe. Every tensor carries symbol, 1-word role, computed `r×c` shape (under the object), and row/col meanings (`rows`, `rowRole`, `cols`, `colRole`) on the active object.
- **Real notation:** write ratios as stacked `\frac{num}{den}`, never inline `/`. Put numbers under terms before symbols.

## 3. Pacing, think stops, and text policy
- **Pacing:** 1 idea per beat, `<= 3` visual groups on stage; hold after each worked step and each result.
- **Think stops:** place a predict or compute stop every 4–6 beats and before hard turns (sign flip, clipping, division). Stepper pauses until reveal; motion holds 4 s (predict) or 6 s (compute).
- **Split rule:** above 3 new ideas or 10 beats, split into a **What / How / Why** series on the same toy.
- **Text policy:** on stage show ONLY 1–2 word names, symbols, `[r×c]` chips, numbers, and one `<= 8-word` question `q`. Zero sentences on stage. Off stage keep one `say` line (`<= 14` words, plain English, define a term once) with derivations collapsed.

## 3b. Film and look rules (owner review; never break these)
- **A film, not a board:** each beat is one camera shot with ONE object in focus, shown big; the rest fades. Never show
  every object at once at small size except in a brief `pull` view.
- **Original Inkpress look:** detailed assets drawn straight on the paper (felt lines, halftone, few colours, bold mono
  caps), like the kit's autoencoder figure. Architecture shots: names above blocks, sizes below, plain arrows, no
  coloured card behind each block.
- **Focus is light and subtle:** no outlines, corner ticks, cards or strong blobs. The focused object gets one soft glow in
  its own colour (barely there); out-of-focus objects fade.
- **Label placement:** above an object = its name only (`WEIGHTS`); under it = the shape (`2×3`, muted); left/right =
  notation only (`W`, `x₁ x₂ x₃`, `n₁ n₂`). No words beside an object. Objects in one row share one baseline for names,
  one for symbols and one for shapes.
- **Cells are pale tiles:** each number sits in its own felt tile in the object's colour (pale fill, light outline).
- **Real data looks real:** an image is a picture made of pixels (natural tones allowed), not three coloured squares.

## 4. Misconception and limits beats
- **Misconception:** if `learner.yaml` `confusions` touch the topic, show the wrong shortcut vs true rule on the toy.
- **Limits:** mandatory beat before `next` showing where the method breaks on the **same toy** (e.g. dead ReLU or foreign pigment).

## 5. Depth variants — Dense Layer + ReLU ladder
1. **`big-picture` (5 beats):** `overview` (L0 net blocks) -> `input` (L1 pixels -> `x [3×1]`) -> `by-hand` (L2 neuron 1 unroll + bias) -> `picture` (L1 ReLU plot + `0/1` side gate) -> `what-if + next` (knob flips sign; dead-ReLU tease).
2. **`working` (default, 9–10 beats):**
   - `overview` (L0): arch blocks (`pixels -> dense -> ReLU -> output`). *What does one layer do?*
   - `input` (L1): zoom into `pixels`, morph into `x [3×1]` (`pixel` rows). *What goes in?*
   - `layer` (L1->L2): enter `neuron` + `W [2×3]` (`neuron` rows, `input` cols), highlight row 1 then col 2. *What does the layer hold?*
   - `by-hand 1` (L3): `dotUnroll` row 0 + `addBias` row 0 -> `z_1 > 0` [think before result]. *What does neuron 1 compute?*
   - `activate` (L3): `z_1` lands on ReLU curve -> `h_1` drops in, side gate `1`. *What does ReLU do to it?*
   - `by-hand 2` (L3): row 1 faster -> `z_2 < 0` clipped flat to `h_2 = 0`, gate `0`. *And neuron 2?*
   - `fan-out + formula` (L1->L0): `fanOut`, `z = W x + b` with shapes, zoom out to `arch`. *All neurons at once?*
   - `picture` (L1): zoom into `output`, morph `z -> 2D plane`, fold `z -> h`. *Where did the input land?*
   - `what-if + limits` (L0): `<= 2` knobs (`x_2`, `b_2`) flip neuron 2 across 0 [think: dead ReLU when `z <= 0` -> zero slope].
   - `next`: answer opening question, leave multi-layer composition / training open.
3. **`full-maths` (3-part series on the same 3-pixel toy):**
   - **Part 1 (What):** the 9-beat working lesson above (one layer + ReLU geometry).
   - **Part 2 (How):** 2-layer composition (`h^(1) -> W^(2) -> sigmoid/softmax`), matrix shapes, and why ReLU stops collapse.
   - **Part 3 (Why):** loss surface on the same toy, chain-rule dot paths, and dead-ReLU zero-gradient failure.

## 6. Non-ML example spine — H&E colour deconvolution (9 beats)
1. `overview` (L0): stained slide -> RGB optical density -> stain unmix -> H & E amounts. *How do two stains mix in one pixel?*
2. `input` (L1): pick 1 nucleus pixel, morph RGB `[1×3]` into OD vector `y [3×1]` (`channel` rows). *Which numbers describe one pixel?*
3. `basis` (L1->L2): enter stain matrix `M [3×2]` (`channel` rows, `stain` cols: `H`, `E`). *What does each column mean?*
4. `by-hand` (L2->L3): test `c = [0.6, 0.2]` via `M c` term by term [think: which channel drops most?]. *How much RGB did H+E absorb?*
5. `fan-out` (L1): unmix 4 toy tissue pixels (`nucleus`, `stroma`, `blank`, `brown`) into `[2×4]` stain matrix.
6. `picture + formula` (L3): 2D H-E plane (`M` arrows), then the least-squares formula `\hat{c} = (M^\top M)^{-1} M^\top y` with each term's numbers under it.
7. `what-if`: slider shifts red OD -> watch projected point slide along the H-E sheet.
8. `limits`: pixel 4 (`brown` DAB) sits high off the H-E plane — large residual vector. *Where does two-stain unmixing break?*
9. `next`: summarize H-E projection; open next question on adding a third stain column.

## 7. Profile and series memory hooks
- **`knows`:** skip refreshers at `2–3`; normal pace at `1`; build from concrete counts at `0`.
- **`anchors` & `connections`:** pick the toy from `anchors` (e.g. pixels, cells) and echo matching `connections` in a beat lead or think stop.
- **`confusions`:** never introduce a symbol before its number; pair every table/matrix with its shape and formula.
- **Reach-back (part 2+):** keep the same toy + colours and add one early think stop calling the saved `blocks[concept]`.
