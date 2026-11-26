# Inkpress Teaching Map

Read once per lesson at step 2. Follow this pedagogy + visual standard so learners trace every number from input to geometry to limit.

**Golden Rule:** Minimal prose never means minimal information — make every visual information-rich through crisp, registered (`S.g({ reg: true })`) structural detail, clear causal motion, and visual cues rather than bare shapes or sloppy wobble/offset fills.

## 1. Spine and zoom ladder

```text
overview (L0) -> input (L1) -> by-hand 1 unit (L2->L3) -> unit 2 faster -> all-at-once (L1) ->
  picture / plot -> formula (numbers first) -> what-if knob -> limits (same toy) -> next (L0)
```
`L0` full architecture (`'wide'`) -> `L1` one block (`['dive', 'arch.block']`) -> `L2` one unit (`'focus'`/`'stage'`) -> `L3` arithmetic or 2D geometry (`['calc', outId]`), then zoom back out (`['rise', 'arch.block']`). Every close-up answers the question left by the step before.

## 2. One toy, multiple forms, v8 labels

- **One toy throughout:** vectors `<= 6` cells, matrices `<= 4x4`, <= 2 decimals, chosen with a visible turn (sign flip, clipping, decision boundary). **Never type derived numbers, sums, or shapes** — compute them via `layer` or `ops` (`engine/lmath.js`).
- **Multiple views + locked identity colours:** show the same toy as pixel/table strip <-> vector <-> plot/bars while keeping `x c1`, `W c4`, `b c2`, `h/answer c3`, `z/totals ink`.
- **v8 tensor labels:** use `sym`, 1-word `role` (top), auto-computed `r×c` shape (under), `rowTex: '\\ca{p_#}'` (right), `colTex: '\\ca{x_#}'` (over columns), and `cellTex: 'W_{#2}'` (calc lines); never use legacy board tensor keys.
- **Real notation:** stacked `\frac{num}{den}`, numbers under terms before symbols.

## 3. Pacing, think stops, and v8 film rules

- **Pacing & caps:** 1 idea per beat, <= 3 visual groups per shot, <= 10 beats/film (split larger topics into What / How / Why series), `q <= 8` words (closing question held 2.6 s), `say <= 14` words (off stage), `think.q <= 12` words, `<= 2` knobs/beat. Place a `think` stop every 4-6 beats and before hard turns.
- **A film, not a board:** every beat sets `shot:` with ONE focus big and background faded to ~30%; never shrink all objects onto one small board except brief context (`{ id, s: 0.6, a: 0.45 }` in `stage`, never `s < 0.54`).
- **Locked Inkpress look (v3):** oil-pastel plate with nothing behind text (zero capsules, blur, or wireframe text boxes), default 4B crayon pen + crayon fills (`pen: 'felt'` opt-in only), `F4-C` bare focus (scale + dual pass + partial wax band, siblings dimmed `0.38`/`0.42`) and `L3` bare crayon labels, `S1` crayon mono `ROLE` above and muted `r×c` below (KaTeX islands for Greek), shared baselines on rows, and real pixel pictures (`pixels` kind) rather than coloured blocks.

## 4. Misconception and limits beats

- **Misconception:** if `learner.yaml` `confusions` match the topic, contrast shortcut vs rule on the toy.
- **Limits:** mandatory beat before closing showing where the method breaks on the **same toy** (e.g., dead ReLU slope 0, unmixing third stain).

## 5. Depth ladders (v8 shots — Dense Layer + ReLU example)

1. **`big-picture` (5 beats):** `wide` (L0 arch) -> `dive` input + `morph` pixels->`x` -> `close`/`stage` neuron 1 `calc` -> `hero` ReLU plot + `activate` -> `hero` what-if knob + limits.
2. **`working` (default, 9-10 beats):**
   - `overview`: `shot: 'wide'` (`arch` blocks: `input -> dense -> ReLU -> output`)
   - `input`: `shot: ['dive', 'arch.in']`, `do: [['morph', 'img', 'x']]`
   - `layer`: `shot: ['meet', 'W', 'x']` or `['focus', 'W', { row: 0 }]`
   - `by-hand 1`: `shot: ['close', 'W', 0]` + `think` before `z_1 > 0`
   - `activate 1`: `shot: ['dive', 'arch.relu']`, `do: [['activate', 0]]`
   - `by-hand 2`: `shot: ['pull', 1]` -> negative `z_2` clips to `0` (`['activate', 1]`)
   - `all at once + formula`: `shot: ['wide', { fan: 6 }]` + `['rise', 'arch.dense']`
   - `picture`: `shot: ['dive', 'arch.out']`, `do: [['morph', 'z', 'plane'], ['activate', 'plane']]`
   - `what-if + limits`: `shot: ['hero', 'plane']`, `<= 2` knobs flipping neuron 2 across `0` + closing `q`
3. **`full-maths` (3-part series on same toy):** Part 1 What (1 layer) -> Part 2 How (2 layers + softmax) -> Part 3 Why (loss, gradients, dead-ReLU failure).

## 6. Non-ML spine — H&E colour deconvolution

1. `wide` (`slide -> OD -> unmix -> H, E`) -> 2. `dive` pixel RGB->OD `y [3×1]` -> 3. `focus`/`stage` stain matrix `M [3×2]` (`rowTex: channel`, `colTex: stain`) -> 4. `stage` + `calc` `M * c` [think stop] -> 5. 4-pixel matrix unmix -> 6. 2D H-E plane + least-squares formula -> 7. `knob` red OD shift -> 8. `limits` (foreign DAB pixel off-plane residual) -> 9. closing `q` on adding a third stain.

## 7. Profile and series memory hooks

- `knows`: skip refreshers at 2-3; standard pace at 1; count-first at 0.
- `anchors` & `connections`: build the toy from `anchors`; echo matching `connections` in beats/thinks.
- `confusions`: introduce concrete numbers before symbols. Part 2+: recall saved `blocks[concept]` in an early think stop.
