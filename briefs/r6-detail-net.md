# Network and tensor parts, drawn detailed

Read `briefs/r6-detail-common.md` first: the owner's words, the samples, the rules and the engine API are there.

YOUR files: `engine/detail-net.js` (a stub exists), `engine/tiles-core.js` (the graph tile's `layers` mode only),
NEW `test/detail-net.test.mjs`, NEW `out/detail-review/net/`. Others at work: the bio worker in
`engine/tiles-bio.js`, `test/tiles-bio.test.mjs`, `forms/flow.js`; the tissue worker in `engine/detail-tissue.js`,
`forms/blocks.js`, `cards/blocks.md`, `test/detail-tissue.test.mjs`. I own `engine/ink.js`, `engine/tiles.js`,
`plugin/`, `cards/slot.md`. Do not touch theirs.

Shared tests: `test/forms1.test.mjs` belongs to the bio worker; `test/forms3.test.mjs`, `test/badges.test.mjs`,
`test/tour.test.mjs` to the tissue worker. If a check in a test that is not yours fails because a picture of yours
changed shape, do not edit that test: change your drawing if the check is right, else name the check and why it
is outdated in your report.

## What to build

Expose each drawer as `Ink.detail.<name>(S, box, opts)` and register the blocks kinds with `Ink.kindDraw`.

1. **encoder, decoder.** Feature-map stacks, as the encoder on sheet 1 (code: `slabs` and the pipeline view in
   specimen.slot.js). One stack per `sizes` entry, else 3. Going deeper in an encoder, the maps get smaller and
   the stack gets deeper; a decoder is the mirror. The front map of each stack is a grid of registered cells, and
   its pattern says what that depth sees: first edges or stripes, then rings or texture, last blobs or parts (`ACT`
   in detail2.slot.js). One receptive-field link: a small highlighted square on one map joined by thin cone lines
   to one cell of the next stack. Each size number sits below its stack (`b<bi>_s<j>`). Activations in the main
   colour; a decoder's last stack in c3 and shaped like a mask.
2. **unet.** The U of stacks from the unet view of detail2.slot.js: down the left, the bottleneck, up the right;
   elbow arrows (straight down out of a stack, then across into the next); dashed c3 skip arrows across each
   level. It must fit the blocks footprint 1.4T x T; at small T use 2 levels, not 3.
3. **layer.** A column of units as registered cells tinted by activation, 1.4 px separators; `size` below it.
4. **vector.** A bracketed column of registered cells tinted by |value| in the main colour, each number centred in
   its own cell (`b<bi>_v<j>`), cells tall enough that no number touches a line.
5. **tokens.** Each word tag (today's tag) with its embedding strip: a short row of registered cells tinted from a
   seeded hash of the word. The strips line up so they read as one matrix. Ids `token-<i>`, `token-<i>/strip`.
6. **grid.** A matrix of registered cells tinted by value in the main colour, 1 px inner lines, row and column names
   as today. Today it draws dots: replace them with cells.
7. **net** (the graph tile in `layers` mode, engine/tiles-core.js). Nodes as registered circles tinted by a seeded
   activation with a 2.2 px outline; edges 1 to 2 px, width and alpha by a seeded weight. A free graph (nodes and
   edges) stays as it is.
8. **Ink.detail.attention(S, box, { words, query, weights })**, for slots, not a blocks kind: the attention view of
   detail2.slot.js (embedding strips, arcs from the query's strip corners with width by weight, a small self
   loop).

## Stills (out/detail-review/net/, rose and night)

The recipes `autoencoder`, `encoder-layer`, `next-word`, `latent-code` and the frames of `autoencoder-tour` at the
first overview and the first stop. Your own specs: a 6-block row that uses your kinds at the smallest T; a 2-block
row encoder -> decoder with sizes; a unet; tokens -> grid; a slot that calls `Ink.detail.attention`; a layered net
tile. Image and mask blocks keep today's look until the tissue worker lands: that is fine.
