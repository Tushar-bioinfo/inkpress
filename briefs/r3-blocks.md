# Round 3, blocks: review fixes, any tile as a block, a hub arrangement

Round 2 gave the figures room. Good. This round is three parts, in order.

Three workers edit this folder at once. YOUR files: `forms/blocks.js`, `recipes/autoencoder.json`,
`recipes/instanseg.json`, `recipes/next-word.json`, `recipes/law.json` (new), `examples/blocks.json`,
`test/forms3.test.mjs`, `test/story.test.mjs`, `patterns/build-up.js`, `patterns/follow-one.js`, `engine/story.js`,
`engine/ink.js`, `kit.pairs.json`, images under `out/blocks-review/r3/`. Touch nothing else: `forms/flow.js`,
`cli/cards.mjs`, `cards/`, `tools/lint.mjs`, the other forms and `engine/tiles*.js` belong to the other two.
Run only `test/forms3`, `test/story`, `test/patterns` and builds of your own five figures; other suites and
figures are mid-change and not yours. `node tools/index.mjs` may be run by anyone (it only regenerates).
No pack, no golden record, no git, no installs. Never weaken a check.

News: `engine/tiles.js` (registry), `engine/tiles-core.js` (table, tally, curve, vessel, graph, doc, line; alias
`net`) and `engine/tiles-bio.js` (helix, strand, chain, cell) are now loaded by the kit loader and the page
bundle. Read `engine/tiles.js` (45 lines) and `tiles-core.html` (how `ctx.val` is supplied). The lint is getting
one new limit from another worker: two names on one line need a gap of at least 1.0 x their font size.

## A. Fixes from my review of your round 2 stills

1. Names in one row are staggered (autoencoder: ENCODER and DECODER sit 30 px above IMAGE, LATENT, REBUILT;
   next-word: all three names of each row at different heights; instanseg: MLP 20 px lower). Rule: every name
   in a row sits on ONE baseline, the highest any block of that row needs. Fork branches are their own column
   and keep their own names.
2. Encoder and decoder: the layer sizes (784, 256) follow the slope and nearly touch the outline. Put the
   sizes of one block on one straight line, at least 14 px clear of every stroke; the name goes above them.
3. The step badge of the decoder floats in empty space under the narrow end. A badge sits on the block's own
   ink: the lowest drawn point at the block's left edge.
4. Two rows (next-word): the columns do not line up (row 1 centres 375, 797, 1327; row 2: 450, 945, 1400) and
   the group spans only 70 % of the stage. Two rows share column centres at one equal pitch, each block centred
   in its column, the first block above the last, and the group spans at least 80 % of the wide box.
5. `bars` (NEXT): the bar for 0.71 is 60 px long and the numbers touch the bars. Three columns: name, a bar
   track at least 0.45 of the tile width with bar length = value / largest value, then the number right-aligned
   in its own column at least 0.4 letter heights clear of the track. No text under 34 px (the survey measured
   32 in next-word). Let the tile be wider (up to 1.5 T) if that is what it takes.
6. `grid` (ATTEND): header words need a gap of at least 1.0 x font size (now 0.60): widen the column pitch.
7. `vector`/`layer` drawn as one thin column is a 40 px sliver in a 300 px gap: at least 0.28 T wide.
8. Scene `cells` in `image`: three touching cells read as one grey blob. Each cell is brightest at its centre
   and dimmer toward its rim (as the SEEDS map already shows), so three cells can be counted.

## B. Any tile is a block

A block's `kind` may be any registered tile name (`Ink.tiles()`), e.g. `{ "kind": "tally", "name": "house",
"total": 12, "lit": 7, "unit": "person" }`. Validate its fields with the tile's `schema`; lay it out with the
tile's `w`, `h`; draw it with `q` = the block's draw-on progress; pass `ctx = { subject, main, minFont, index,
val }` where `subject` is the figure's scene (accept `"subject"` as the new name of `"scene"`, keep `scene`
working; `{ "dna": "ATGGCCTGG" }` is a valid subject and is simply passed on). Numbers a tile prints go through
the form's `nums` (use the tile's `nums(p, subject)`), so motion and the readout rules keep working.
Do NOT move your existing drawings; only make sure there is one picture per idea: for `net`, compare your
drawing with the tile `net` (alias of `graph` with `layers`) in a still and keep the better one under both names.
Set `tiles: true` on the form (another worker makes the card list tiles for forms with that flag).

## C. One more arrangement: `"arrange": "auto" | "row" | "loop" | "hub"` (auto = what you have)

The owner: "the same pattern of 2 x 3 used, no diversity", and he wants parts that can sit AROUND the centre in
balance, using the side bands of the stage. `hub`: block 1 is the subject, drawn 1.3 T at the stage centre; the
other 2 to 5 blocks sit on an ellipse inside the wide box at equal angles, starting at the left; try the
rotation by half a step as well and keep whichever gives the larger T. Solve T as the largest size at which
every two blocks, their names included, stay 0.6 T apart and every arrow is at least 0.5 T long; cap 330 px,
issue under 170 px. One arrow joins each outer block to the centre: outward by default, inward with
`"flow": "in"`. Names above each block, never on an arrow. No fork inside a hub. Build order: the centre, then
the outer blocks in order.
New recipe `law` (a non-science topic; pattern build-up, arrange hub, look plate): centre `doc` named "bill"
(6 lines, 2 lit); around it `tally` "house" (unit person, total 12, lit 7), `tally` "senate" (unit person,
total 10, lit 6), `tally` "president" (unit person, total 1, lit 1). Question: "What must a bill pass to
become law?" Use, op and in fields as the other blocks recipes; add its tests like theirs.

## Proof

- Tests (forms3): names of a row share a baseline; two-row columns share centres; every number in `bars` is
  clear of its bar; a block with a tile kind validates, lays out and draws; an unknown field of a tile is
  refused with a clear message; hub: 3, 4, 5 and 6 blocks solve with T of 170 px or more and no two boxes closer
  than 0.6 T.
- Stills in `out/blocks-review/r3/`, palettes rose and night: autoencoder, instanseg, next-word, law, the
  blocks example; plus law at three moments of its html build. Look at every one; fix what you would mark.
- Report: one bold sentence; files; T and gaps per figure; last lines of your three suites; what you could
  not do; the picture you are least happy with.
