# Room, seventh round: two figures open badly when they play on their own

Found while reviewing the tour: the tour worker hid both faults inside tour playback only; the fix belongs in
your forms, so every figure gets it. I built both recipes alone as video and looked at a frame every 0.5 s.

YOUR files: `forms/table.js`, `forms/plot.js`, `patterns/build-up.js` (only if the fault is there),
`test/patterns.test.mjs`, NEW `test/openings.test.mjs`. Others: the tour worker may later remove its wrapper
in `engine/tour.js`; do not touch it.

## 1. A highlight band never covers a row that is not drawn yet (table, lookup)

`recipes/rna-codons.json` alone (table, lookup, build-up), frames at 0.5 to 3.0 s: the target row's band (row 3,
UGG) and the AMINO column's band are drawn down to the bottom of the table while only row 1 exists, so a pink
block stands over empty paper for about two seconds. Rule: a column band reaches only the rows drawn so far; a
row band appears when its row arrives. Same for `codon-lookup` and every table variant that draws bands.

## 2. A bar chart that builds up shows its names from the start

`recipes/latent-code.json` alone (plot, bar, build-up): for about 1.5 s the stage shows only a bare vertical
line; then each bar arrives with its name and value. The names are not computed values: draw the axis and all
the names (z1 to z4) at the start, then grow the bars in order, each value arriving with its bar. A learner then
sees from the first frame what is about to be measured.

## Proof and report

Build both recipes alone as video; take frames every 0.5 s for the first 4 s into `out/room-review/after6/`;
look at them. Test in `test/openings.test.mjs`: for every table recipe with bands, at every 0.25 s step, every
band's box lies within the drawn rows; for the bar build-up, all names are drawn at t = 0.1 s. Suites: yours
plus forms3 and recipes read-only. Report: one bold sentence; test last lines; what you could not do.
