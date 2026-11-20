# Round 3 room, review: accepted, with six follow-ups

Tables, both trees, the matrix product, the worked calculations and the pulse table are right now. Keep them.
The other two workers are still running, so the same rule holds: only the files named here.
YOUR files this round: `forms/scale.js`, `forms/whole.js`, `engine/tiles-core.js`, `patterns/one-driver.js`,
`test/patterns.test.mjs`, `tools/room.mjs`, `test/room.test.mjs`, `test/tiles-core.test.mjs`, and the recipes
and examples of `scale` and `whole`. Do not edit `test/forms3.test.mjs` (after this round its four cases
should pass again unchanged; tell me if not).

1. The kit's own examples must build in every pair the chooser can recommend (`kit.pairs.json`). After your
   change `scale-line` raises an issue in compare-two (side) and one-driver (third), and `whole-bar` in
   compare-two (side). An issue is right for data that cannot fit, wrong for our own example. Fix by layout:
   - `scale`: spread the pin names on ONE baseline, 1.0 x font size apart, each as near its pin as it can be;
     a stem may lean up to 30 degrees or take one elbow to reach its name (as you did for `whole-bar`).
   - both forms: when names still do not fit, the type may come down to the kit's text floor, no lower; raise
     the issue only when they do not fit at the floor.
2. `whole-grid`: the labels are one evenly spaced stack (OCEAN / 97% / ICE / 2% / GROUNDWATER / 1%), so a
   percent sits as near the next name as its own. Write name and percent on one line when it fits (as
   `blood-types` does); otherwise keep the pair tight and leave at least one line height between pairs. And
   the grid is 530 px in a box that allows about 680: draw it as large as the box height allows.
3. `tally` tile: with a small `total` the units stay tiny in a big empty tile (total 1, unit person: a 100 px
   figure in a 247 px tile, so the block's name floats far above it). Units are as large as fit: total 1
   fills about 0.6 of the tile height, 2 to 4 sit in one row, and the printed count sits directly under the
   units. For `total: 1` do not print the count at all.
4. `table` tile, cut rows: the strike line crosses the row's numbers, which the kit's text-on-line check
   rejects (`flow-snake` fails on it). Pass `{ strike: true }` in the options of that one `S.line` call. I
   will make the engine and the check honour that flag; do not touch `engine/ink.js` or `tools/lint.mjs` for it.
5. `patterns/one-driver.js`: figures built with it have ink exactly on the safe edge (hist-bins, ph-scale,
   normal-tail, the one-driver pairs of plot-projections, dist-hist, dist-curve, tree-dendrogram, scale).
   Keep 12 px inside the safe box on every side.
6. `test/patterns.test.mjs`: the two worked-calc cases expect the old step stack. Update them to the new
   behaviour (only the hero total on the final frame; step values vanish as they land). `tools/room.mjs`:
   you noted pcr-doubling "fails resolve on Ink.tile"; make the tool load the kit the way `cli/kit.mjs` does
   so tile figures are measured too.

Proof: rebuild scale-line and whole-bar in each of their pairs (still), whole-grid, hist-bins, ph-scale, and
the tiles-core sheet; put the stills in `out/room-review/after2/` and look at them. Run `forms2`, `tools`,
`tiles-core`, `room`, `patterns`, and read-only `forms3`; report their last lines, the measured margins of
the one-driver figures, and what you could not do.
