# Round 3: no blobs anywhere. Every stage is a picture, for any topic.

The owner, on `central-dogma` (three empty circles named DNA, RNA, PROTEIN): "That's bad. We could easily have a
DNA helix, an RNA strand and a protein structure with details like nucleotides or amino acids. Get rid of such
lacking details over the board." And on `next-word`: "the same pattern of 2 x 3 used, no diversity, details are
low as well." He also wants the kit to teach ANY topic, not only deep learning and biology.

Two advisers and I agree on the cut: layout is topic-neutral; pictures are TILES that draw a shape of data
(a grid, a list, a count, a curve), so any subject can use them; domain names (encoder, helix) are tiles or
presets on top; every tile in a figure shows the SAME toy example after one more step, so the learner sees what
changed. Never noun clip-art: picture the thing that is counted, ordered or tested at each step.

Same rules as before (no edits to `plugin/`, `cards/slot.md`, `DESIGN.md`, `dist/`; no pack; no git; fresh state
folder per build; never weaken a check). Plan first. Do the parts in order; suites green after each.

## 1. A tile registry

New file `engine/tiles.js` (add it wherever the kit lists engine files: bundle, index tool, tests' loader):
`Ink.tile(name, { pack, use, w, h, schema, draw(S, p, T, q, ctx) })`, `Ink.tiles()` lists them.
- `pack`: `core`, `dl` or `bio`. `use`: one line, at most 90 characters, shown on the card.
- `w`, `h`: footprint in units of T (h is 1 unless said). `schema`: the block's own fields, checked like form data.
- `draw` draws centred on (0, 0) inside w T x h T. `q` is the draw-on progress 0..1 (frame or outline first, then
  the inside, in an order that shows structure). `ctx = { subject, main, minFont, index }`.
- Every tile: an outline or frame at weight `mark` or heavier, and inner structure that depends on its data.
  No tile may be a plain circle, a plain box or a bare word. Text inside a tile is never under `ctx.minFont`;
  a tile whose text cannot fit at T raises `S.issue` naming the most letters or items it can take.
Move the 13 drawings out of `forms/blocks.js` into tiles (the form keeps layout, arrows, names, motion order).
`forms/blocks.js` should end near 300 lines. Old kind names keep working as aliases, so recipes do not break.

## 2. The tiles

`core` (topic-neutral; what each draws, its fields):
1. `pixels`: a square grid of flat pixels in a frame. `mode: image | heat | regions`, `peaks`, `soft`. Reads the
   subject's grid. Aliases: `image`, `map` (heat), `mask` (regions).
2. `field`: an arrow in every object pixel, pointing to its object's peak.
3. `stages`: slabs on one centre line, joined by short arrows. `heights: [0..1]` (2 to 6), `sizes` (numbers above),
   `skips: [[i, j]]` (dashed arcs). Aliases: `encoder` (falling, in a trapezoid), `decoder` (rising), `unet`.
4. `slots`: one tall bar divided into 6 to 8 toned cells, `size` above. Alias: `layer`.
5. `vector`: 2 to 5 numbers between tall brackets.
6. `grid`: dot matrix with optional `rows` and `cols` words.
7. `table`: a small table, `cols` (2 to 4 short words), `rows` (2 to 5 rows of short values), `lit` (a row index),
   `cut` (row indices struck through). Header rule, row rules, the lit row on a highlighter band.
8. `tokens`: a stack of 2 to 6 words on highlighter blocks; `cut: [i]` strikes one, `add: [i]` marks one in `c3`.
9. `tally`: `total` (1 to 40) round units in rows of at most 8, `lit` of them solid `c3`, `cut` of them struck
   out and pale; the count printed beside it through `S.val`. For anything counted: molecules, votes, people.
10. `bars`: as fixed in round 2.
11. `curve`: a small plot, axes and one line through `y` (4 to 12 numbers), optional second line `y2` in `c2`,
    optional `mark` (an x index: dashed drop line and a dot).
12. `vessel`: a container (reuse the `cuvette` part's drawing), `level` 0..1 of liquid, optional `count` dots in it.
13. `graph`: `nodes` (2 to 8, each `{at: [x, y] in 0..1}` or laid out on a ring when `at` is missing), `edges`
    `[[i, j]]` as thin lines or arrows (`directed`), `lit: [i]` solid. Alias `net` (`layers: [3, 4, 2]`).
14. `gate`: a small round operator (`text` up to 7 characters). Alias: `op`. A connector, not a stage: 0.4 T wide.
15. `doc`: a sheet with a folded corner and 4 to 7 text lines drawn as felt strokes of different lengths;
    `lit: [i]` lines on a highlighter band, `cut: [i]` struck, `add: [i]` drawn in `c3`.
16. `line`: a number line with ticks, `min`, `max`, `marks` (values as lollipops), `span: [a, b]` (a shaded
    interval), numbers at the ends through `S.val`.

`bio`:
17. `helix`: DNA. Two strands that twist around each other across 1.5 T, a rung per base pair, each rung in two
    halves coloured by base (A and T share one colour pair, G and C the other), the top strand's letters printed
    above their rungs. `seq` (4 to 9 letters of A C G T) or read from the subject.
18. `strand`: RNA. One wavy strand across 1.5 T with a short tooth per base, coloured by base, its letter
    above. `seq` (A C G U) or computed from the subject by transcription (T becomes U).
19. `chain`: protein. A bent chain of beads (a path that folds back once, never a straight row), each bead an
    outlined circle with the amino acid's three-letter code inside. `seq` (2 to 6 codes) or computed from the
    subject by translating codons with the standard genetic code (stop codons end the chain).
20. `cell`: a round cell with a nucleus and 2 chromosomes. `phase: G1 | S | G2 | M`: G1 two single rods;
    S one rod already doubled into an X; G2 both doubled and the cell 15 % larger; M the cell pinched in the
    middle with one rod of each pair pulled to each side, no nucleus outline.

Subject (what `scene` was): `"subject": "cells" | "digit" | {"labels": [[..]]} | {"dna": "ATGGCCTGG"}`. `scene`
stays as an alias. Derived values (transcript, translation, distances, peaks) are computed in `compute`.
Test the genetic code: ATG is Met, GCC is Ala, TGG is Trp, TAA TAG TGA stop, and `ATGGCCTGG` gives AUGGCCUGG and
Met, Ala, Trp.

## 3. No stage without a picture, in `flow` too

`forms/flow.js`: a stage takes `tile: { kind, ...fields }` (any tile) or the old `part`. A stage with a `value`
and neither gets a picture by itself: `tally` of the value when it is a whole number of 32 or less, else a
`vessel` whose level is value / (largest value). A stage with no tile, no part and no value is an issue:
`flow: stage "<name>" has no picture` / `give it a tile (ink card flow lists them) or a value`. Remove the plain
circle drawing and the "5 or more" rule it replaces. Rewrite the built-ins so that each passes with real pictures:
- `recipes/central-dogma`: subject dna ATGGCCTGG; tiles helix, strand, chain. (If `flow` cannot carry a subject,
  move this recipe to form `blocks`.)
- `recipes/cell-cycle` and `examples/flow-cycle`: the four `cell` phases on the ring.
- `recipes/pcr-doubling`: values 1, 2, 4, 8, 16 as tallies (automatic).
- `examples/flow-row`: vessels by value (automatic), keep the gauge.
- `examples/flow-snake` (coffee, shapes the kit cannot draw): replace its data with a topic the tiles carry:
  table "data" -> table with cut rows "clean" -> tally "split" (lit = the test share) -> curve "fit" -> bars "score".
Names stay close above their own tile; apply round 2's room rules to `flow` rows, snakes and rings as well
(minimum gap 0.6 of the stage size, the wide stage when there is no readout).

## 4. More than one arrangement in `blocks`

`"arrange": "auto" | "row" | "loop" | "hub"` (default auto = round 2's chooser between row and loop).
`hub`: the first block is the subject, drawn at 1.3 T in the stage centre; the other 3 to 5 blocks sit around it
on an ellipse that uses the wide box (at the left and right first, then the top and bottom), each joined to the
centre by one arrow pointing inward (or outward with `"flow": "out"`). Names above each block as usual. No fork
in a hub. Add recipe `law` (pattern build-up, arrange hub, a non-science topic): centre `doc` "bill" with 2 lit
lines; around it `tally` "house" (total 12, lit 7), `tally` "senate" (total 10, lit 6), `gate` text "sign"
named "president", `doc` "law" with those lines added in `c3`. Question: "What must a bill pass to become law?"

## 5. The card and the chooser

`ink card blocks` and `ink card flow` list the tiles: one line each (`name: use`), core first, at most 40 lines
for the whole card; the three longest examples go, one short example stays. `pick` keeps ranking by `op` and
`in` first; topic words only break ties (do not filter tiles by topic).

## 6. Proof

- A form test per tile: it draws at T = 170 and T = 300 with no issue, its ink covers between 8 % and 65 % of its
  box, and it uses at least 6 drawn primitives. A test that no built-in figure contains a stage drawn as a
  plain circle.
- All suites; golden report (no re-record); every example, recipe and pair as still and html: counts.
- Stills for review in `out/blocks-review/r3/`, palette rose and night: `central-dogma`, `cell-cycle`,
  `pcr-doubling`, `flow-row`, `flow-snake`, `law`, `autoencoder`, `instanseg`, `next-word`; plus one sheet per
  pack showing every tile alone at T = 300 with its name under it (`tiles-core.png`, `tiles-dl.png`, `tiles-bio.png`).
- Report as in round 1, and say plainly which tile you are least happy with.
