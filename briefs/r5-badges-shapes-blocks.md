# Arrows already show the order: no step badges there; a part's numbers go below it

The owner looked at the autoencoder overview and asked, in his words: "Get rid of these red dots on the pages
where we already have these arrows, makes it self explanatory. And also those shapes of objects can be put
below the object."

YOUR files: `forms/blocks.js`, `forms/vectors.js`, `engine/tour.js`, `engine/story.js`, `patterns/follow-one.js`,
`test/forms3.test.mjs`, `test/tour.test.mjs`, NEW `test/badges.test.mjs`, `cards/blocks.md`, `cards/vectors.md`,
`cards/tour.md`, blocks, vectors and tour recipes. Others at work: the flow worker in `forms/flow.js`,
`test/forms1.test.mjs`, `cards/flow.md`; the spacing worker in tiles-core, tree, dist, scale, table, plot and the
patterns one-driver, compare-two, break-it, build-up. Do not touch theirs. I own `plugin/` and `cards/slot.md`.

## 1. One signal: the form's drawing already shows the order

A form declares `ordered: true` or `ordered: (data) => boolean` (beside `still`) when its own drawing shows the
order of its parts: arrows from part to part, vectors tip to tail, a drawn path. Add `Ink.ordered(fig)` in
`engine/story.js` beside `Ink.badge`. The flow worker declares `ordered: true` on flow.

Rule: a step badge (the red numbered dot) is drawn only when `Ink.ordered(fig)` is false.
- blocks: ordered when arrows join its parts. Then it does not call `state.mark` and draws no badge of its own.
  Build-up numbers only the marks a form reports, so it draws none.
- vectors `add`: ordered (tip to tail); no `state.mark`.
- tour: `showBadges` becomes `!Ink.ordered(overviewFig)`. The seen tick then sits right after the part's name, at
  the name's size, in the hero colour. Dimming and the camera stay as they are.
- follow-one: no badges on an ordered form.

## 2. A part's numbers go below its picture

Encoder/decoder `sizes` and a layer's `size` sit today between the name and the picture (`topOver`). Draw them
below the picture, each under the end it measures: the encoder's 784 under its wide end, 256 under its narrow
end; a layer's 64 centred under it. Number font; the gap below the picture equals the name's gap above it. Drop
`topOver` for them. The proximity rule holds: each number is nearer its own picture than anything else; rows
below move down if needed; numbers never touch an arrow.

## Proof and report

`test/badges.test.mjs`: build every blocks, vectors and flow recipe and example as a still, and both tours at
their overview frames; count `Ink.badge` calls: zero for every ordered figure. `latent-code` (plot build-up, not
ordered) keeps its badges. In forms3: for `autoencoder` and `next-word`, each size number's box top lies below its
picture's ink bottom and its centre x lies within the end it measures.

Stills into `out/blocks-review/r5/`: autoencoder, next-word, instanseg, law, the blocks example, vectors-add; frames
of autoencoder-tour and dogma-tour at the first overview, the first stop and the last overview (seen ticks).
Look at each at full size. Suites: forms3, tour, story, patterns, cli, recipes (all must pass); forms1 read-only.
Report: one bold sentence; what changed per item; test last lines; what you could not do.
