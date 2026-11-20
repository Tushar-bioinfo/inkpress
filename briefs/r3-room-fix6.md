# Room, sixth round: tall cells accepted in principle, but the units touch; two more forms repeat themselves

Accepted, keep: the `hclust-cut` html fix (I looked at `out/room-review/after4/hclust-cut-html.png`: six names
on one line at 36 px), the tall-cell search for `dna` and `person`, the readout and the shared line of numbers.
I rebuilt `pcr-doubling` myself and looked at it at full size, and built every pair that shows several states
in a still (one-driver, compare-two, break-it) and looked at the twelve stills.

YOUR files: `engine/tiles-core.js`, `test/tiles-core.test.mjs`, `forms/tree.js`, `forms/dist.js`,
`forms/scale.js`, `patterns/one-driver.js`, `patterns/compare-two.js`, `patterns/break-it.js`,
`test/patterns.test.mjs`, `test/scale.test.mjs`, NEW `test/overlay.test.mjs`, `cards/tree.md`, `cards/dist.md`,
`tools/room.mjs`, `test/room.test.mjs`. The tour worker is running in `engine/tour.js`, `engine/story.js`,
`cli/` and its recipes; I own `engine/ink.js` and `tools/lint.mjs`.

## 1. Units must not touch (tally)

At 8 x 2 the DNA pieces stand about 6 px apart, so from 2 copies upward their strands touch and the group reads as
a chain-mail lattice, not as separate helices (crop of `pcr-doubling` at full size: only START reads as DNA).
Rule for every unit kind: the clear gap between two neighbours is at least half a unit's width side by side and
a fifth of a unit's height between rows. Choose the grid that gives the tallest unit UNDER that rule. Test: for
every kind at of = 4, 8 and 16 (T = 219), no two units' ink boxes come closer than those gaps; report the unit
height you get for `dna` at of = 16.

## 2. A dendrogram shown in several states is ONE tree with several cut lines

`tree-dendrogram` with one-driver (and `hclust-cut`) as a still: three small trees, three copies of the height
axis, and no leaf names at all (they are left out below 700 px). A dendrogram without its leaf names does not
say what was clustered. Same rule as the scale: the form declares `still: 'overlay'`; the static composition
draws the tree once at full width with every leaf name, one dashed cut line per state (earlier ones lighter, as
your scale trail, each with its height value at its right end), branches coloured by the hero (last) cut, and the
readout row with the dial as it is.

## 3. A distribution moved by the driver is ONE axis with its earlier curves as outlines

`dist-curve` with one-driver: three copies of the same bell curve, and the threshold printed three ways ("1",
"1.00", "1.0"); with compare-two "1" and "1.0". Overlay it the same way: one axis at full width, the hero curve
filled as today, the earlier curves as light outlines on the same axis, the threshold line once with its value
once. Compare-two keeps its two sides only if the two curves cannot share an axis; otherwise overlay A and B.
Keep `dist-hist` as it is (histograms with different bins do not overlay).

## 4. One number, one format, in a whole figure (now for every form you own)

The same value must print with the same decimals everywhere in one figure (axis tick, threshold, arrow, readout
row). Make it a check in `test/overlay.test.mjs` over every pair still of your forms.

## Proof and report

Stills into `out/room-review/after5/`: `pcr-doubling` (rose), the tally `of` sheet, `tree-dendrogram` with
one-driver, `hclust-cut`, `dist-curve` with one-driver and compare-two. Look at each one at full size, not only
on a sheet. Suites: forms2, tools, tiles-core, room, patterns, scale, overlay (all must pass); forms3 and forms1
read-only (report). Report: one bold sentence; per item what changed; the dna unit height at of = 16; test last
lines; what you could not do.
