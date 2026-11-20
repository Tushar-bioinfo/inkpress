# Round 4, first review: badges and the tour machinery accepted; three teaching faults in the stops

Accepted, keep: Part 0 (I looked at all ten badge stills: no badge on an open picture), `Ink.partBoxes`, the two
content layers, the camera (paper and frame stay still), the seen tick, the dimming, every format. I looked at
your twelve frames and at a frame every 2.5 s of `autoencoder-tour.mp4`.

## Files this round

Yours: `engine/tour.js`, `engine/story.js`, `cli/tour.mjs`, `cli/build.mjs`, `cli/init.mjs`, `cli/main.mjs`,
`cli/pick.mjs`, `cli/kit.mjs`, `cli/bundle.mjs`, `fig.html`, `cards/tour.md`, `test/tour.test.mjs`,
`forms/blocks.js`, `test/forms3.test.mjs`, `patterns/follow-one.js`, the recipes you made (`encoder-layer`,
`latent-code`, `autoencoder-tour`, `dogma-tour`) and new stop recipes.
NOT yours this round: `engine/ink.js` (I am adding a check there; if the tour needs an engine change, say what
and I will make it), `cli/cards.mjs` (I am adding the tour lines you listed), every other `forms/*.js`,
`engine/tiles-core.js`, `recipes/codon-lookup.json`, `recipes/central-dogma.json`.

## 1. A stop must start before its first answer

`autoencoder-tour-3.png` (stop start): the result already shows 4. You chose `tLead` = 0.75 s so the matrices
open at full strength, but that skips the first row's calculation, the very thing the stop is there to teach.
Rule: the first full-strength frame of a stop shows no value the stop computes (no result cell, no readout).
Pick `tLead` as the last time before the first computed value appears (the end of the stop's opening), never
later; if the opening is a fade, cross-fade into that frame. Test: for `encoder-layer`, no result cell and no
readout is drawn at `tLead`; for every stop, `tLead` is earlier than its first computed value.

## 2. The latent stop is a text card with a false claim

The `latent-code` stop is a word table (DIM, STROKE, VALUE) and says each latent number is a stroke ("top bar",
"mid curve"). An autoencoder's latent numbers have no fixed meaning like that, so the figure teaches something
untrue, and a table of words is the text card the owner keeps rejecting. Replace `latent-code` with a picture of
the same four numbers the overview shows (0.11, 0.52, 0.71, 0.32), names `z1` to `z4` only: bars (form `plot`,
variant `bar`) or `vectors`, whichever shows four small numbers best, pattern `build-up`. Rewrite its `use`,
`question` and `answer` without any meaning per dimension.

## 3. The RNA stop must look up the overview's own codons

My brief asked for `codon-lookup`; that was wrong. It looks up AUG, UUU, GGC, UGG, but the overview's RNA is
AUG GCC UGG -> Met Ala Trp, so the stop shows a different example from the part it zooms into. New stop recipe
`rna-codons`: form `table`, the same variant and pattern as `codon-lookup`, rows = the overview's three codons in
order with their amino acids (AUG Met, GCC Ala, UGG Trp); keep a number column only if the form requires one.
Point `dogma-tour` at it; leave `codon-lookup` as it is. Also seen in `dogma-tour-3.png`: a pink highlight band
is drawn over empty space below the first row before its row exists. At every frame of a stop, no highlight
band covers a row that is not drawn yet.

## 4. Tools that walk all recipes must not crash on a tour

`tools/room.mjs` stopped at `autoencoder-tour` with `TypeError: Cannot read properties of undefined (reading
'build') at Ink.story` (`engine/story.js`, about line 523). A tour spec given to `Ink.story` must either play
(as a tour) or be refused with one plain line naming the right entry point; never a TypeError.

## Proof and report

Rebuild both tours as html and video, `autoencoder-tour` also as slide. From each video take frames into
`out/tour-review/`: overview, and for EACH stop: mid-zoom in, stop start, stop end, mid-zoom out; then the final
overview. Name them `<id>-<nn>-<what>.png`. Look at every one: no computed value at a stop start, no empty
highlight band, nothing cut by the frame at rest. Suites: tour, story, forms3, recipes, cli (yours; must pass);
the others read-only (report). Report: one bold sentence; tLead per stop and the time of its first computed
value; the frame paths; the tour durations; what you could not do.
