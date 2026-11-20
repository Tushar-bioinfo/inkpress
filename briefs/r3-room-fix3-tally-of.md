# Room, third item (after fix2 is accepted): one unit size across a figure's counts

Seen in `out/blocks-review/r3/pcr-doubling-rose.png` (flow figure, 5 counts 1, 2, 4, 8, 16 drawn by your
`tally` tile): the START disc is about 3.5 times the size of each CYCLE 2 disc, 4 units sit in one row while 8
sit 3-3-2 and 16 sit 4 x 4, and the count of 1 has no number while 2 and 4 have theirs right under the discs.
The learner reads "the piece shrank", not "the amount doubled". A count that grows must keep ONE unit size and
ONE grid across the figure, so only the number of units changes.

YOUR files: `engine/tiles-core.js`, `test/tiles-core.test.mjs` (and the tiles-core review sheet). Nothing else.

1. New optional field `of` on `tally` (integer, `total <= of <= 40`): the largest count this tile is shown
   beside. With `of` given, the columns, the cell and the unit radius are the ones `of` units would get in this
   box; the `total` units are drawn with that same size and those same columns, rows filled left to right, the
   block centred horizontally in the tile and centred vertically in the space above the number.
2. With `of` given, the number is drawn for EVERY total (1 included) at one fixed place: the bottom line of the
   tile, the same y for every total. So tiles of one row put their numbers on one line with no help from the form.
3. Without `of`: today's behaviour, unchanged (all existing figures and tests must give the same result).
4. Schema line and `use` line updated; validation: `of < total` is an error that names both values.
5. Tests: for of = 16 and totals 1, 2, 4, 8, 16, the unit radius is identical, the column count is identical,
   and the number's y is identical; without `of`, the old radii are unchanged.
6. Add a row to the tiles-core review sheet: `of: 16` with totals 1, 2, 4, 8, 16 in `dot` and in `dna`.
   Look at it before reporting.

Report: one bold sentence; the radius and columns you got for of = 16 at T = 219; test last lines.
