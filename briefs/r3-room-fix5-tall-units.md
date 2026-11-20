# Room, fifth item: a tall unit gets tall cells

`tally.of` is accepted and the flow worker now passes it (`pcr-doubling` draws 1, 2, 4, 8, 16 DNA pieces at one
size). But look at `out/blocks-review/r3/pcr-doubling-rose.png`: at T = 219 and of = 16 each DNA piece is about
20 to 30 px tall, so it reads as a small x, not a helix. The grid is square (4 x 4 cells) while a helix is tall
and narrow, so most of each cell is empty.

YOUR files: `engine/tiles-core.js`, `test/tiles-core.test.mjs` (and the tiles-core review sheet).

1. Each unit kind has an aspect (width : height): `dot`, `coin` and `cell` 1 : 1, `person` about 1 : 1.7, `dna`
   about 1 : 2.5 (use the real proportions of your drawings). The grid search picks columns and rows that make
   the drawn unit as LARGE as possible for that aspect, not the largest square cell. For of = 16 and `dna` that
   is likely 8 x 2 rather than 4 x 4. Rows still fill left to right; with `of` the grid comes from `of`.
2. A `dna` piece keeps its rungs and crossing readable at that size (3 or 4 rungs).
3. Without `of` and for `dot`, `coin` and `cell`, results must not change (existing tests pass unchanged).
4. Tests: at T = 219 and of = 16, one `dna` piece is at least 0.3 T tall; the same for `person` at least 0.25 T.
5. Re-shoot the tiles-core sheet and the `of` sheet into `out/room-review/after4/`; look at them.

Report: one bold sentence; columns x rows and unit height for dna and person at of = 16, T = 219; test last lines.
