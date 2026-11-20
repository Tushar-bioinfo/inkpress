# Flow, third review: rows, brick offset and badge line accepted; one fault left in counted stages

Accepted, keep: the proximity gap between rows, the brick offset of a short last row, one badge line per row,
the figure-level `unit`. I looked at all twelve stills.

The fault, seen in `out/blocks-review/r3/pcr-doubling-rose.png`: the five auto-tally stages (1, 2, 4, 8, 16)
draw their units at five different sizes (START's disc is about 3.5 times a CYCLE 2 disc) and the numbers of
row 1 are not on one line ("1" sits well below "2" and "4", because the tile prints no number for a count of 1
and the form prints it lower). A doubling must look like more of the same piece, not a smaller piece.

The tally tile now takes `of` (the largest count it is shown beside): same unit size and columns for every
total, and its number on the tile's bottom line for every total, 1 included. (The spacing worker added it in
`engine/tiles-core.js`; read its schema there; do not edit that file.)

YOUR files only: `forms/flow.js`, `test/forms1.test.mjs`, `cards/flow.md`, flow recipes and examples.

1. Every auto-tally stage of a figure gets `of` = the largest auto-tally value in that figure.
2. The value is still printed exactly once per stage: the tile prints it, the form does not print it again.
3. Tests in `test/forms1.test.mjs`: the auto-tally stages of `pcr-doubling` share one `of`; the value of the
   START stage is printed once; the existing "print value once" test still passes.
4. Set `"unit": "dna"` in `recipes/pcr-doubling.json` (the unit exists now).
5. Re-shoot `pcr-doubling` (rose and night) and `flow-row` into `out/blocks-review/r3/` and look at them.

Report: one bold sentence; test last lines; what you could not do.
