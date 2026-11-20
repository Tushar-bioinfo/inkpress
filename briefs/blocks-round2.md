# Round 2: the blocks figures are crammed. Give them room.

The owner looked at `out/blocks-review/instanseg-night.png` and said: "All these are so crammed up with no room
to breathe." He is right, and the cause is two numbers in my first brief, not your work: the drawing area is the
`solo` box (x 330 to 1590, only 1260 of the 1920 stage) and the gap between columns is 0.3 T (about 60 px).
Same rules as round 1 (no edits to `plugin/`, `cards/slot.md`, `DESIGN.md`, `dist/`; no pack; no git; fresh state
folder per build; do not weaken a check).

## A. Room (the main fix)

1. A wide stage for figures with no big number. Add layout `wide` to `Ink.slots` (`engine/story.js`):
   `hero = { x: m, y: 130, w: W - 2 * m, h: 820 }` (m = the safe margin already used there). A form opts in with
   `stage: 'wide'`; patterns build-up and follow-one use `wide` instead of `solo` when the form asks for it AND
   there is no readout. No other form changes; `blocks` sets `stage: 'wide'`. Check that nothing a pattern draws
   (the control, the follow-one token, step marks) is covered; if the control area `ctrl` is in use, keep the
   blocks clear of it.
2. Gaps are part of the picture. Between two columns: at least 0.6 T. Into a fork and out of a fork: at least
   0.85 T (the slanted arrows need the length; an arrow there must never be steeper than 45 degrees). The straight
   part of every arrow you can see is at least 0.4 T long.
3. Choose the arrangement by size, not by count. Solve T (the largest that fits with the minimum gaps) for one
   row AND for two rows; take two rows only when its T is at least 15 % larger (one row reads more easily).
   Cap T at 330 px.
   The owner's words: "centred is taken too literally ... multiple things circling around the centre to better
   use the space, while nothing is the centre but around it proportionally." So a figure of several blocks is a
   LOOP around the stage centre, balanced, not a clump in the middle:
   - Space left over after T is solved goes into the gaps (equally, up to 1.3 T each), not into the margins.
   - Two rows: both rows are justified to the same left and right extent, so the first block of row 1 sits
     above the last block of row 2 (input above output), and the turn is on the right. The bounding box of the
     whole group is centred on the stage centre; the centre itself may be empty.
   - The group spans at least 80 % of the wide box's width, or 80 % of its height, unless it has 3 blocks or fewer.
   Check yourself against `autoencoder` (5 blocks): on the wide stage it should reach T of about 225 px or more
   with gaps of 135 px or more (round 1 had 62 px gaps). Report the T and the gap you get for each recipe.
4. Fork members: the clear space between the bottom of one member and the NAME of the next is at least 0.9 L
   (L = the name size), and the name keeps its 0.45 L to its own block. A step mark never touches a name or
   another block: keep 0.3 L clear around it.
5. Two rows: between the rows, the clear space from the lowest thing in row 1 (blocks, step marks) to the names
   of row 2 is at least 1.2 L. The turning arrow keeps 0.5 T clear of every block. If even two rows give
   T < 170 px, raise the "too many blocks" issue (split into a second figure); never shrink further.
6. Nothing may touch the box edge. In the first run the right frame of the last tile was clipped at x = 1590.
   Keep 12 px inside the box on every side.
7. Add one test per rule above that can be measured (minimum gap, fork gap, row gap, inside the box).

## B. Pictures that did not read (review of the 8 stills)

1. `op` with "MLP": a circle with three letters explains nothing. Add kind `net`: the classic small network,
   2 to 4 columns of round nodes (`layers: [3, 4, 2]`, each 1 to 5) with a thin line from every node to every node
   in the next column; 1 T wide, nodes r = 0.07 T, lines `guide` weight in `mute`, nodes outlined `mark`. Motion:
   nodes pop column by column, then the lines draw. Use it for MLP in `instanseg` (layers [3, 4, 1]) and
   `next-word` (layers [3, 4, 3]). Keep `op` for true one-symbol operations only (`+`, `x`, `ReLU`, `softmax`),
   drawn smaller (r = 0.16 T) so it reads as a connector, not as a stage.
2. Scene `cells` reads as three plus signs. Make it a 14 x 14 grid with three ROUND touching cells of different
   sizes (radius about 3.2, 3.6, 2.8 pixels), each with a 2 x 2 nucleus off its centre. Check `mask`, `map`
   and `field` again after that: a stranger should say "three cells".
3. `bars` ("next" in `next-word`): the names sit left of slivers and the block has no body. Give it a frame like
   the data tiles' (1.2 T x T), names left-aligned inside at the left, bars from 40 % of the width to the right
   edge at most, bar height 0.14 T, the value printed at the end of each bar through `S.val`, the longest in `c3`.
4. `grid` ("attend"): add optional `rows` and `cols` (short words, the same count as the grid) printed along the
   left and the top inside the frame, so it reads as "which word looks at which". In `next-word` use
   rows = cols = ["the", "cat", "sat"].
5. `layer` is a blank bar: low detail. Draw it as a column of 6 to 8 small square cells inside the bar's outline,
   each cell a different tone (values from `S.rnd` keyed by the block index, so they are stable), so it reads
   as "a list of numbers", with its `size` above.
6. `tokens`: fine. `encoder`, `decoder`, `unet`, `vector`, `image` (digit): fine. Keep them.

## B2. Two failures your round 1 report listed

- `hclust-cut` (still) and the pair `tree-dendrogram one-driver` (still) fail `textOnLine`: the hero number
  "touches a dot or a badge". Cause: before your run I shortened the halftone strip under hero numbers
  (`heroPatch` in `engine/ink.js`, it now ends 0.25 of the digit height under the baseline), so for a single
  digit the strip is now small enough to count as a "dot". The strip is the hero's own background: leave it out
  of that probe (as you did for `floats`). Do not change the strip.
- `golden`: the 24 changed frames come from that same strip change (the four scenes with a hero number). That is
  intended; I will look and re-record. Do not act on it.
- `flow-snake` (6 empty circles): leave it failing in this round; round 3 gives every stage a picture.

6. `labelFloat` passes a name that is near ANY line. In `blocks`, every name must sit over its OWN block: add a
   form test that each name's centre x is within its block's width and its gap to that block is <= 0.6 L.

## C. Measure the whole kit for cramming (report only, change nothing)

I looked at all 51 stills. The same fault shows outside `blocks`: stages that touch with stub arrows
(`flow-row`, `pcr-doubling`), names so close they read as one phrase (`central-dogma` "RNA PROTEIN", table
headers "KCAL LOCAL PRICE", `scale-line` "COLD NORMAL FLU", tree leaves "MISS ALARM CLEAR"), drawings far smaller
than the room they have (`matrix-multiply`, `flow-cycle`). Before any rule is set I need numbers. Write
`tools/room.mjs` (read-only, uses the same probe as lint) and run it over every example, recipe and pair as a
still. One line per figure, tab separated, saved to `out/blocks-review/r2/room.tsv`:
- `inkW`, `inkH`: the foreground ink bounding box as a fraction of the stage width and height;
- `marginL`, `marginR`, `marginT`, `marginB`: px from that box to the safe area's edges;
- `nameGap`: the smallest horizontal gap between two word labels on the same line, in letter heights (blank if none);
- `objGap`: the smallest gap between two neighbouring drawn objects divided by the smaller object's shorter side,
  where an object is a connected group of drawn shapes (boxes that overlap or lie within 6 px), text and thin
  connector strokes (arrows, guide lines) left out (blank if there is one object);
- `minText`: the smallest text height in px.
Say how you defined anything you had to decide. No new check and no form change from this part.

## Proof

Rebuild the 8 review stills and the 3 motion stills into `out/blocks-review/r2/` (keep round 1's files for the
before and after). All suites, golden report (no re-record), all examples, recipes and pairs as still and html:
give the counts. Report as in round 1.
