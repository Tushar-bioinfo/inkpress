# Round 3, room: the built-in charts, tables and trees get breathing space

Your seven general tiles are accepted. This job is in the kit's older forms.

Three workers edit this folder at once. YOUR files: `forms/table.js`, `forms/tree.js`, `forms/scale.js`,
`forms/matrix.js`, `forms/whole.js`, `forms/dist.js`, `forms/plot.js`, `patterns/worked-calc.js`,
`tools/lint.mjs`, `tools/room.mjs`, `engine/tiles-core.js`, `test/forms2.test.mjs`, `test/tools.test.mjs`,
`test/tiles-core.test.mjs`, `test/room.test.mjs` (new), the recipes and examples of those forms, images under
`out/room-review/`. Touch nothing else: `forms/blocks.js`, `forms/flow.js`, `engine/story.js`, `engine/ink.js`,
`cli/`, `cards/`, `test/forms1`, `test/forms3`, `test/story`, `test/cli` belong to the other two. If one of
their tests fails because of your change (tree and scale tests may live there), do not edit it: list the test
and the new expected value in your report. Build and test only your own figures; `blocks` and `flow` figures
are mid-change. `node tools/index.mjs` may be run by anyone. No pack, no golden record, no git, no installs.

Read first: `ENGINE.md` (forms; the build command: every `bin/ink build` needs a fresh `INKPRESS_STATE_DIR`
and `INKPRESS_LIBRARY`; `INK_ALL_FAILS=1` prints every failure), `tools/lint.mjs`, `tools/room.mjs` and its
output `out/blocks-review/r2/room.tsv` (a spacing survey of all 99 built-in figures).

## Why

The owner: "All these are so crammed up with no room to breathe ... cramming issue needs big solving", and he
does not want to be the one who spots it. He also rejects staggered labels, small text and text touching lines.
The survey and my own look agree on where it is tight. The rule for every fix: GIVE ROOM (wider pitch, use the
empty stage, fewer items); never shrink type below its present size, never stagger, never rotate text. When
the data cannot fit with room, raise `S.issue` naming the limit ("at most 4 columns at this width").

## 1. One new lint limit

Two word labels on one line (the definition `tools/room.mjs` uses for `nameGap`: text made of letters, no
digits, at least 30 % vertical overlap) must be at least `nameGap: 1.0` x the smaller font size apart. Under
that they read as one phrase. Failure text: `names read as one phrase: "<a>" "<b>"`, fix `give each name its
own column: a wider pitch, fewer items or a second figure`. Keep the present `textGap` for all other pairs.
Words that ARE one phrase in one text item are not affected.

## 2. The figures (survey value in brackets; build each before and after)

- `table` (typed 0.47, calc and lookup 0.56): headers run together ("KCAL LOCAL PRICE"). Column width = its
  widest cell or header + a gap of at least 1.2 x font size; the table uses the width of its box; left edge
  inside the safe box (lookup is 7 px outside it, calc 0 px).
- `tree`: dendrogram leaf names (0.68) and top-down leaf tags ("MISS ALARM CLEAR": the highlighter blocks
  almost touch). Leaf pitch = widest leaf name + 1.0 x font size; highlighter blocks at least 0.5 x font size
  apart; spread the tree over its box.
- `scale` (scale-line 0.60; ph-scale 0.14, smallest text 35 px, rotated names): names horizontal on one
  baseline, 1.0 apart, none under the kit's text floor; when all names cannot fit, show the names that fit
  and raise an issue with the count that does.
- `matrix` multiply: the drawing covers 0.75 x 0.39 of the stage with the rest empty. Scale the cells so the
  product spans at least 0.85 of its box width (or 0.6 of its height, whichever comes first).
- `whole` bar and grid, recipe blood-types (0.25): a narrow share drops its label under the bar while the
  others sit above (staggered), and name and percent are stacked tight. All labels on one baseline above the
  bar; a label wider than its share moves sideways and gets one short elbow leader to its share; name and
  percent on one line or with a clear line gap.
- `worked-calc` pattern (mean-by-hand, molarity, matrix-vector, pcr-doubling): a small unnamed stack of step
  results sits above the readout ("70 58 74 66", no label, and one value missing). Nothing small and unnamed
  may stay in the readout column: in a still, drop the stack (the values are already in the picture); in
  motion a value may travel from the picture into the readout number and vanish as it lands.
- Margins: `hist-bins`, `ph-scale`, `table-calc`, pair `plot-projections one-driver` have ink exactly on the
  safe edge (0 px). Keep 12 px inside.
- `engine/tiles-core.js`: on palette night the dotted band behind the lit `table` row lowers the contrast of
  the text on it: a sparser tone there, text fully readable.

## Proof

- `test/room.test.mjs`: the new lint limit (a pair at 0.9 fails, at 1.1 passes, one two-word item passes);
  for each form fixed above, its example has `nameGap` of 1.0 or more and every margin of 12 px or more.
- Before and after stills of every figure you changed, palette rose, in `out/room-review/before/` and
  `out/room-review/after/`, plus `ph-scale`, `table-typed` and `tree-topdown` on night. Look at each pair.
- Run `node tools/room.mjs` again into `out/room-review/room.tsv`; list every figure still under 1.0 (only
  `blocks` and `flow` figures should remain: they are being fixed by the others).
- Run `test/forms2`, `test/tools`, `test/tiles-core`, `test/room`; report their last lines.
- Report: one bold sentence; files; per figure what changed in numbers; tests of other workers that now need
  a new expected value; what you could not do; the figure you are least happy with.
