# Round 3 room, second review: bars, grids, margins and small counts accepted; the scale is still crammed

Accepted as they are: both `whole` figures, `whole-grid`, `blood-types`, `hist-bins`, the one-driver margins,
the struck table row, the `tally` of 1 to 4. Keep them.

YOUR files: `forms/scale.js`, `patterns/one-driver.js`, `patterns/compare-two.js`, `patterns/break-it.js`,
`test/patterns.test.mjs`, NEW `test/scale.test.mjs`, `engine/tiles-core.js`, `test/tiles-core.test.mjs`,
`recipes/ph-scale.json`, `cards/scale.md`, `tools/room.mjs`, `test/room.test.mjs`.
NOT yours (two other workers are running): everything else, in particular `forms/blocks.js`, `forms/flow.js`,
`test/forms3.test.mjs`, `test/forms1.test.mjs`, `engine/ink.js`, `engine/story.js`, `cli/*`, `patterns/follow-one.js`.
(The two `blocks` failures in `forms3` after your tally change are with the blocks worker. The engine now
leaves `{ strike: true }` lines out of the text-on-line check: done, nothing for you to do.)

## 1. A scale shown in several states is ONE axis with several arrows, not several small axes

Look at `out/room-review/after2/scale-line-one-driver.png`: three copies of the same axis, each with 3 pin
names, 2 threshold names, tick numbers and a value: 27 pieces of text, the dashed fever line runs through
"37.5", tick numbers 35 and 40 come and go from panel to panel, and FLU needs a double elbow. Repeating an
axis teaches nothing: values on one shared axis are compared far better than values on three axes.

- When a pattern shows the scale in more than one state in a STILL (one-driver's three states, compare-two's
  two sides, break-it's before and after), the scale is drawn ONCE across the full width the pattern would
  have split, with one arrow per state on the same axis. The last (or hero) state's arrow is full strength and
  carries the hero colour; earlier ones are lighter (about 45 %). Each arrow has its value under it.
  How: the form declares it (for example `still: 'overlay'` in its definition); the three patterns, in their
  static composition only, then call the form once with the full box and `state.trail` = the earlier values
  (and the names of the two sides for compare-two, shown as the arrows' labels). Forms without the flag keep
  today's side-by-side panels. Timed playback is unchanged (one axis, one arrow moving) except that the
  moving arrow may leave a light mark at each dial stop.
- At full width nothing needs an elbow: every pin name sits above its own pin on one baseline (stems may lean
  up to 30 degrees only when two pins are closer than their names allow), every threshold name sits directly
  under its own dashed line on one baseline, tick numbers are the same set in every state, and the value
  labels under the arrows are on their own baseline. Three tiers under the axis, top to bottom: tick numbers,
  arrow values, threshold names. A dashed threshold line stops above any text in its way; no line of any kind
  touches a number or a name (the lint missed "37.5": find out why and say so; `tools/lint.mjs` is not yours,
  so only report it).
- An arrow that lands exactly on a threshold (37.5 on FEVER) must still read: the arrow stays, the dashed line
  is drawn from the axis upward there instead of downward, or the threshold name moves below the value on the
  same vertical; choose one rule and apply it everywhere.
- The pattern's readout row (the dial with 34, 37.5, 41) stays as it is; it now sits under one wide axis.
- Single-state uses of the scale (build-up, follow-one, a hero slot) keep today's drawing.
Tests in `test/scale.test.mjs`: one axis in each of the three static compositions; arrows count = states; no
elbow stems at full width for the two examples; identical tick label sets; every text box clear of every line
by half its height.

## 2. Break-it's bottom readout touches the frame

`patterns/break-it.js` places its bottom readout 10 px from the safe box on `scale` figures. Give it the same
18 px inner inset you gave one-driver.

## 3. Two more units for the tally tile (so a count never has to be blank discs)

`unit: 'dna'`: a short piece of double helix (two crossing strands with 3 or 4 rungs, upright, readable at a
24 px cell). `unit: 'cell'`: a round cell outline with a nucleus dot. Same lit / cut / total behaviour and the
same layout rules as `dot`. Add both to the schema, the `use` line, the tests, and the tiles-core review sheet
(`out/room-review/after3/tiles-core.png` and `-night.png`).

## Proof and report

Stills into `out/room-review/after3/`: `scale-line` in one-driver, compare-two, break-it and build-up;
`ph-scale` rose and night; a tally sheet with `dna` and `cell` at totals 1, 2, 4, 8, 16. Look at each one.
Suites: forms2, tools, tiles-core, room, patterns, scale (yours; all must pass), forms3 read-only (report).
Report: one bold sentence; what changed per file; test last lines; why the lint missed the line through
"37.5"; what you could not do; the figure you are least happy with.
