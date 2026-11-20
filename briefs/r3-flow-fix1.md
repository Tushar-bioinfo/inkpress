# Round 3 flow, review: the pictures are right, four layout fixes

Central dogma, the cell cycle, the PCR tallies and the data pipeline now explain themselves. Keep the pictures.
Same file rules as before (two other workers are still running). The `flow-snake` failure on struck-out table
rows is not yours: I will exempt strike lines from the text-on-line check myself once the owners of those two
files are done. Leave it.

1. Badges cover the pictures in the ring (each badge sits on a cell's membrane) and in `flow-row` (on the
   beaker corners). The owner today, on exactly this: "pull those dots down a bit, shouldn't come into the
   asset". Rule everywhere in `flow`: a badge sits outside its stage's ink box (below it at the left, as you
   already do in central-dogma) with at least 8 px of air to anything drawn, and the layout reserves the room.
   In a ring, put it on the outer side of the stage, away from the arrows.
2. The ring wastes the stage: it spans 990 of 1920 px with 440 px empty on each side. My cap of 1.6 to 1 was
   too tight. Let the ellipse go to 2.2 to 1 and solve so the figure (names included) spans at least 65 % of
   the wide box; put the height you gain into the stage size (cap 330).
3. `flow-row` with its readout: four stages at 189 px with EXTRACT and AMPLIFY half a letter apart. Rule: a
   row of 4 or more stages wraps to two rows (first above last, shared column centres, the turn arrow on the
   right as in the snake) when that makes the stages at least 15 % larger; names on a line stay 1.0 x font
   size apart either way. The example should come out near 280 px.
4. The numbers under the stages (PCR: 1, 2, 4, 8, 16; the pipeline's 10; the 0 and 1 of the score line) look
   smaller than everything else. None may be under the kit's text floor; print each at the stage's name size
   times 0.8 or the floor, whichever is larger, and report the sizes you measure.

Proof: re-shoot cell-cycle, flow-cycle, flow-row and pcr-doubling (rose and night) into
`out/blocks-review/r3/`; look at them. Report: one bold sentence, stage size, ring ratio and span, measured
text sizes, last lines of `test/forms1` and `test/cli` (name any failure that is not yours), what you could
not do.
