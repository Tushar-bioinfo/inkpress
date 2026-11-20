# Round 3, flow: every stage is a picture

Your four biology tiles are accepted (helix, strand, chain, cell): they read with no name beside them. Now put
them, and the seven general tiles, to work in the kit's `flow` form.

Three workers edit this folder at once. YOUR files: `forms/flow.js`, `cli/cards.mjs`, `cards/flow.md`,
`cards/blocks.md` (generated), `recipes/central-dogma.json`, `recipes/cell-cycle.json`,
`recipes/pcr-doubling.json`, `examples/flow-row.json`, `examples/flow-cycle.json`, `examples/flow-snake.json`,
`engine/tiles-bio.js`, `test/forms1.test.mjs`, `test/cli.test.mjs`, `test/tiles-bio.test.mjs`, images under
`out/blocks-review/r3/`. Touch nothing else: `forms/blocks.js`, `engine/story.js`, `engine/ink.js`, the
patterns, `tools/lint.mjs`, the other forms and `engine/tiles-core.js` belong to the other two.
Run only `test/forms1`, `test/cli`, `test/tiles-bio` and builds of your own six figures; other suites and
figures are mid-change and not yours. `node tools/index.mjs` may be run by anyone (it only regenerates).
No pack, no golden record, no git, no installs. Never weaken a check.

Read first: `forms/flow.js` (176 lines), `forms/blocks.js` function `layout` and how it opts into the wide
stage (`stage: 'wide'`, used by `patterns/build-up.js` and `patterns/follow-one.js` when there is no readout),
`engine/tiles.js`, `tiles-core.html` (how `ctx.val` is supplied), `ENGINE.md` sections on forms and on the
build command (`bin/ink build`; every build needs a fresh `INKPRESS_STATE_DIR` and `INKPRESS_LIBRARY`;
`INK_ALL_FAILS=1` prints every failure). The tile files are already loaded by the kit loader and the bundle.

## Why

The owner, on the kit's "DNA -> RNA -> protein" drawn as three empty circles with names: "That's bad. We
could easily have a DNA helix, an RNA strand and a protein structure with details like nucleotides or amino
acids. Get rid of such lacking details over the board." And on spacing: "all these are so crammed up with no
room to breathe"; centred means balanced around the stage centre, using the side bands, not clumped in it.

## 1. Stages

- A stage takes `tile: { kind, ...fields }` (any registered tile; validate with the tile's schema) or the old
  `part`. The figure takes `subject` (for example `{ "dna": "ATGGCCTGG" }`), passed to every tile as
  `ctx.subject`.
- A stage with a `value` and no tile or part draws itself: a `tally` of the value when it is a whole number
  from 1 to 32, else a `vessel` whose level is value / (largest value in the figure).
- A stage with no tile, no part and no value is an issue: `flow: stage "<name>" has no picture`, fix
  `give it a tile (ink card flow lists them) or a value`. Delete the plain circle drawing and the
  "5 or more stages drawn as empty circles" rule that it replaces.
- A value is printed once: by the tile when the tile prints it, otherwise under the stage as now.

## 2. Room (the same rules blocks already follows)

- Neighbouring stages keep a gap of at least 0.6 x the stage size; arrows fill the gap, never a stub.
- Names of one row sit on one baseline, each over its own stage, and two names on a line keep at least
  1.0 x their font size between them (the lint is getting this limit). When that cannot be met, raise an issue
  that asks for fewer stages or a second figure; never shrink text under the floor, never stagger.
- With no readout, use the wide stage (x from the safe margin to the safe margin). A ring becomes an ellipse
  in that box (wider than tall, up to 1.6 to 1), so the side bands are used and the middle stays open.
- Nothing closer than 12 px to the box edge.

## 3. The six built-in figures, redone with real pictures

- `recipes/central-dogma`: subject dna `ATGGCCTGG`; stages `helix` "DNA", `strand` "RNA", `chain` "protein".
- `recipes/cell-cycle` and `examples/flow-cycle`: the four `cell` phases on the ring, named G1, S, G2, M.
- `recipes/pcr-doubling`: values 1, 2, 4, 8, 16 become tallies by themselves.
- `examples/flow-row`: vessels by value (automatic); keep its gauge stage.
- `examples/flow-snake` (was coffee, which the kit cannot draw): a data pipeline in five stages: `table`
  "data" -> `table` "clean" (the same table with two rows cut) -> `tally` "split" (total 10, lit 2 = the test
  share) -> `curve` "fit" -> `line` "score" (0 to 1, a mark at 0.86).
Each must pass `bin/ink build` as still and as html with no FAIL.

## 4. The card

`cli/cards.mjs`: a form that sets `tiles: true` gets a `tiles:` list in its card, one line per tile
(`name: use`), pack core first. Set the flag on `flow` (the blocks worker sets it on `blocks`). Each card stays
at 40 lines or fewer: cut the longest examples, keep one short one.

## Proof

- Tests (forms1, cli): a stage with a tile validates and draws; an unknown tile or field is refused with a
  clear message; value-only stages become tally or vessel by the rule; a bare stage raises the new issue; no
  built-in flow figure contains a stage drawn as a plain circle; neighbour gap of 0.6 or more in row, snake
  and ring; names of a row share a baseline.
- Stills in `out/blocks-review/r3/`, palettes rose and night: central-dogma, cell-cycle, pcr-doubling,
  flow-row, flow-snake, flow-cycle; plus central-dogma at three moments of its html build. Look at every one
  and fix what a designer would mark: anything cramped, staggered, floating, cut, or unreadable.
- Report: one bold sentence; files; stage size and gaps per figure; last lines of your three suites; what you
  could not do; the figure you are least happy with.
