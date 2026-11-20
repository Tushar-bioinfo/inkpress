# Brief: pictured blocks for architectures, and two new build checks

You work in this folder (the Inkpress kit, plain browser JS on the global `Ink`, node 24 ESM tools, no npm).
Read first, in this order, and nothing else until you need it: `spec/contracts.md` (sections 4, 6, 7, 9),
`ENGINE.md` (section "S: the drawing API"), `forms/flow.js` (the model for a form), `cards/slot.md`,
`test/forms3.test.mjs`, `cli/pick.mjs`, `kit.pairs.json`.

## Why

A user asked two agents for "how the InstanSeg architecture works". One drew six empty circles with names.
The other drew tiny abstract glyphs with the names floating 270 px above them. Both passed every check and
neither explains anything. The kit has no form whose stages are real pictures (an image, a network, a map,
a mask), so agents fall back to names. Fix the kit, not the agents.

The standard to meet (teaching diagrams of an autoencoder, a small neural net, a transformer): every block is
a recognisable thing. An image looks like pixels. An encoder is a trapezoid that narrows, with layer bars and
their sizes. A latent is a bracketed column of numbers. A mask shows each object in its own colour.

## Rules for you

- Do not edit `plugin/SKILL.md`, `plugin/HOSTS.md`, `cards/slot.md`, `DESIGN.md` or anything in `dist/`. Do not
  run `tools/pack.mjs`. No installs, no network, no git commands.
- Do not weaken or exempt an existing check to make something pass. If a check blocks you, stop that item and
  report it.
- For every `bin/ink build`, set a fresh state folder so old failures do not trigger STOP:
  `INKPRESS_STATE_DIR=out/blocks-review/tmp/state-<n> INKPRESS_LIBRARY=out/blocks-review/tmp/lib`.
- `INK_ALL_FAILS=1` before `bin/ink build` prints every failure, not only the first.
- Plan before acting. Do Part 1 fully (with its tests green) before Part 2.

## Part 1: two checks

### 1a. `labelFloat`: a name far from anything it could name

Probe (`engine/ink.js`, beside the `onLine` code, search `const onLine = []`): for each text item that is a word
label (kind `label`, has 2+ letters in a row, no digits; not a title, not the hero word), measure the gap from
its box to the nearest drawn thing. Drawn things: every visible foreground shape (use what the frame data
already records, `lines` and `covers`, and add what is missing, for example shapes inside transformed groups
and parts; a DOM bounding box of each foreground shape element is acceptable) and every text item that is NOT a
word label (numbers, math). Other word labels do not count. Return `floats: [{i, kind, str, box, gap}]` for
every label whose gap is more than `labelGap` x its size (new limit `labelGap: 2`, next to `textGap` in
`tools/lint.mjs`).

Lint (`tools/lint.mjs`, after `textOnLine`): check `labelFloat`, one failure per label, message
`labelFloat at t=<t>: "<str>" <box> is <gap> px from the nearest drawn thing`, fix
`put the name within one letter height of the thing it names, or delete it`. Add `checks.labelFloat`.

Test in `test/tools.test.mjs` (model: the `textOnLine` test). Then build all 49 (`examples/*.json recipes/*.json`)
as `still` and as `html`, and the 44 form-pattern pairs (init each pair, see `ink init`), and get 0 failures.
A built-in figure that fails: if the name really floats, fix the form's placement; if it is a false alarm,
refine the rule (not the limit) and say what you did. Document the check in `ENGINE.md` and `spec/contracts.md`
next to `textOnLine`.

### 1b. A flow of empty circles

`forms/flow.js`: when a flow has 5 or more stages and no stage has a `part` or a `value`, call
`S.issue('flow: 5 or more stages drawn as empty circles', 'a row of names explains nothing: use form blocks (a picture per stage), or give every stage a value or a part, or keep at most 4 stages')`.
Add a case to the flow tests. No built-in figure may fail because of it; if one does, report it, do not change it.

## Part 2: the form `blocks`

New file `forms/blocks.js`. One-line purpose (its `use`): "how a model or a method works: real pictures of the
data and the network, joined by arrows". `not`: "a process with no pictures to show (use flow) or more than 6 blocks in a row".
`ops: ['sequence', 'transform']`, `inputs: ['steps', 'parts']`. Patterns: `build-up` and `follow-one`
(add both to `kit.pairs.json` in the file's own format). No readout (`readout: null`): the picture fills the stage.

### Data

```
{ "scene": "cells" | "digit" | { "labels": [[int]] },          // optional; the toy picture the data tiles are computed from
  "blocks": [ Block | [Block, Block] | [Block, Block, Block] ] } // 2..6 columns; an inner list is a fork (parallel outputs, stacked)
Block = { "kind": <kind>, "name": string(<=10, 1 word), ...per kind }
```
At most 8 blocks in all. More than 6 columns or 8 blocks is a schema error whose message says:
`split it: one overview figure of at most 6 blocks, then one figure per part`.

Scene: `cells` = a fixed 10 x 10 label grid with 3 touching round objects (labels 1..3, 0 = background), each
with a small nucleus; `digit` = a fixed 7 x 7 bitmap of a "5"; `{labels}` = the user's own square grid, 4..12
wide, ints, 0 = background. `compute` derives from the labels, per pixel: the grey level (image), the distance to
the nearest pixel outside its object (map; normalised 0..1), the peak of each object (the pixel with the largest
distance), the vector to its object's peak (field). All derived values are computed in `compute`, never typed.

### The 13 kinds (T = the block's tile side; all positions relative to the tile; outline always `w:'mark'` or heavier, never `'guide'`)

Data tiles (a square frame T x T, the pixel grid inside; pixels are flat squares with no outline and no wobble):
1. `image`: grey level as tone. Background almost empty, object bodies mid, nuclei strongest. Opt `soft: true`
   draws it slightly weaker with every pixel pulled 30 % toward its neighbours' mean (a reconstruction).
2. `map`: the distance value as tone (far from the edge = strongest). Opt `peaks: true`: a dot (r = 0.35 pixel)
   in the answer colour `c3` on each object's peak, drawn last.
3. `field`: in each object pixel a short arrow (length up to 0.8 pixel) pointing to its object's peak, in the
   object's colour. Background pixels empty.
4. `mask`: each object's pixels filled solid in its own colour (objects take `c1`, `c3`, `c4`, `c2` in turn), and
   one ink outline around each object.
Network blocks:
5. `encoder`: a trapezoid, 1.25 T wide, T tall at the left edge and 0.45 T at the right, light `shade` fill.
   Inside, 2 or 3 vertical bars, evenly spaced, each 0.1 T wide, heights falling from 0.8 T to 0.35 T. Opt
   `sizes: [784, 256]` (one per bar, max 3): each number above its bar, through `S.val`.
6. `decoder`: the mirror of `encoder` (narrow at the left, bars rising).
7. `unet`: 1.4 T wide. 5 vertical bars whose heights go 0.8, 0.55, 0.3, 0.55, 0.8 of T, centred on one line,
   joined bar to bar by short arrows along that line, and two dashed arcs over the top that join bar 1 to bar 5
   and bar 2 to bar 4 (the skip connections).
8. `layer`: one vertical bar 0.16 T wide and 0.8 T tall, light fill. Opt `size: 256` printed above it through `S.val`.
9. `op`: a circle of radius 0.2 T with opt `text` (<= 7 characters, for example `ReLU`, `softmax`, `MLP`, `+`)
   centred inside. The text is never smaller than `fig.ctx.minFont`; enlarge the circle to hold it. `op` may have
   no `name`.
Value blocks:
10. `vector`: `values` (2..5 numbers) as a column between two tall felt brackets, 0.5 T wide. Each through `S.val`.
11. `bars`: `names` (2..5 short words) and `values` (same length, 0..1): horizontal bars, the name at the left of
    its bar, the longest bar in `c3`, the others in `mute`; 1.2 T wide.
12. `tokens`: `names` (2..6 short words): a column of words, each on its own highlighter block (`S.tag`), 0.7 T wide.
13. `grid`: `values` (a square 2D list, 2..6 wide, 0..1): a matrix of dots, the dot's radius = the value
    (largest 0.42 of a cell), in `c1`; a frame like the data tiles.

Draw every kind so a stranger names it at a glance. If a kind cannot be drawn clearly with the pens that exist,
say so in the report instead of drawing a vague glyph.

### Layout (the point of this form: use the centre and the height, never one thin row in a wide empty stage)

- Column widths: data tile and `grid` 1 T; `encoder`, `decoder` 1.25 T; `unet` 1.4 T; `bars` 1.2 T; `tokens`
  0.7 T; `vector` 0.5 T; `op` 0.5 T; `layer` 0.4 T. Gap between columns for the arrow: 0.3 T. A fork column is
  as wide as its widest member.
- T is one value for the whole figure: the largest that fits. One row when that gives T >= 200 px. With a fork
  of 2 the row needs 2 T + 0.5 T of height (3 members: 3 T + 1 T); the other columns sit on the row's centre line.
- When one row gives T < 200 px, use two rows: the first half of the columns on top left to right, the rest
  below right to left, joined by a turning arrow at the right side (as `flow` variant `snake` does). T is then
  the largest that fits two rows.
- If T is still under 160 px: `S.issue('blocks: too many blocks to draw each one clearly', 'use at most <n> blocks in this figure and move the rest to a second figure')`
  and draw nothing else.
- The whole group is centred in the box both ways and should span at least 70 % of the box width or 70 % of its
  height.
- Names: one size L for all (between `fig.ctx.minFont` and 0.22 T), each centred above its own block with a gap
  of 0.45 L to the block's top edge. Names never float, never stagger. If two neighbouring names would be closer
  than 0.3 L, shrink all to the floor, then raise an issue naming the longest allowed letters (as flow does).
- Arrows: felt arrows, weight `mark`, from the right edge of a block to the left edge of the next on the centre
  line. Into a fork: one arrow per member, leaving the same point. Out of a fork: one arrow per member, meeting
  at the next block's edge. Arrows stop 0.06 T short of both edges. No arrow may cross a name or a number.

### Motion (a learner must see what each block is and what it adds)

Items = the blocks in reading order (fork members top to bottom). Each block and the arrow into it draw on with
its own progress p (`Ink.itemP(state.reveal, i, n)`):
- data tiles: the frame draws, then the pixels appear column by column from the left; `map` peaks pop in last;
  `field` arrows grow from zero length; `mask` fills one object after another.
- network blocks: the outline draws, then the bars grow out from the centre line, left to right.
- `vector` numbers appear top to bottom; `bars` grow from zero to their value; `tokens` appear top to bottom;
  `grid` dots grow from zero.
The focused block (`state.focus`) is wrapped in `S.g({live: ...})` as flow does. `state.mark(i, x, y)` at each
block's lower left corner, as flow does. At `reveal = 1` with no focus the figure is complete and still.

### Card, chooser, examples

- The card (`bin/ink card blocks`, generated from the form's own fields) must fit in 45 lines and show the data
  shape, the 13 kinds in one line each, and one example. Put the wording in the form's `use`, `variants` or
  whatever field the card generator reads; do not hand-write a card unless that is how cards are made here.
- `bin/ink pick --op sequence --in steps --format html --q "<words>"` must offer `blocks` first when the words
  include any of: architecture, network, model, encoder, decoder, autoencoder, unet, layer, embedding,
  segmentation, transformer, attention, pipeline. A query like "PCR steps yield" must still offer `flow` first.
  Use the mechanism `pick` already has for ranking; add the smallest thing that does it.
- The form's own `example`: image (scene cells) -> unet -> fork [map with peaks, field] -> mask.
- Three recipes in `recipes/` (copy the fields an existing recipe has; `question` and `answer` are plain, true
  sentences; `title` null):
  1. `autoencoder` (pattern build-up): scene digit; image "image" -> encoder sizes [784, 256] "encoder" ->
     vector [0.11, 0.52, 0.71, 0.32] "latent" -> decoder sizes [256, 784] "decoder" -> image soft "rebuilt".
  2. `instanseg` (pattern follow-one): scene cells; image "image" -> unet "U-Net" -> fork [map peaks "seeds",
     field "embed"] -> op text "MLP" -> mask "cells". Answer text (true to the paper, arXiv 2408.15954 section
     2.3): a U-Net predicts for every pixel a seed value (its distance to the nearest object edge) and an
     embedding; the peaks of the seed map are the seeds; a small network (MLP) scores every pixel against every
     seed; each pixel takes the label of its best seed.
  3. `next-word` (pattern build-up; this one must come out as two rows): tokens ["the", "cat", "sat"] "words" ->
     layer size 64 "embed" -> grid 3 x 3 values "attend" -> op "MLP" -> layer size 64 "hidden" ->
     bars names ["on", "down", "up"] values [0.71, 0.21, 0.08] "next".

### Tests and proof

- Add `blocks` to the form tests the way the other forms are covered (own example draws with no issue in every
  supported box; schema errors; the split message; two rows when one row is too tight; the issue under 160 px).
- Regenerate the generated index (see the header of `kit.index.js` for the tool).
- All eight suites pass: `for t in test/*.test.mjs; do node --test "$t"; done`.
- `node tools/golden.mjs` : report its output; do not re-record.
- Build as `still` and as `html`, 0 failures: all examples and recipes (49 old + your new ones), and every
  form-pattern pair including the two new ones.
- Save for review, in `out/blocks-review/`: each new recipe and the form example as a still in `--pal rose` and
  in `--pal night` (8 PNG files), and for `instanseg` three more stills that show motion: the html scene sampled
  near its start, its middle and its end, if the kit has a way to render a frame at a time t (look at how
  `tools/golden.mjs` does it); if not, say so.

## Report back

1. One bold sentence: what is done.
2. Per part: files changed, and the exact last lines of each test and build run (counts of OK and FAIL).
3. Every built-in figure you had to change, and why.
4. Everything you could not do or did not check, plainly.
