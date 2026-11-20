# Round 3 blocks, review: accepted except the hub and the badges

Autoencoder, instanseg and next-word are right now: names on one baseline, columns lined up, bars readable,
three countable cells. Keep them. Same file rules as before (the other two workers are still running; the 4
`scale`/`whole` and 2 `worked-calc` test failures you saw are theirs, leave them).
One change of mine to know: I removed the `document.write` fallback from `engine/story.js` and added the three
tile script tags to `fig.html` instead (the bundle and the kit loader already load them). Do not put it back.

## 1. Hub: balance left and right

`law` now has HOUSE and PRESIDENT stacked 450 px left of the bill and SENATE alone 715 px to its right with an
arrow more than twice as long. Equal angles on an ellipse cannot be balanced with an odd count. Replace the
ellipse with two side columns that flank the centre:
- The centre block sits at the stage centre. Outer blocks go into a left column and a right column at the SAME
  distance from the centre (mirror images), filled in reading order left column top to bottom, then right
  column top to bottom: 2 outer = 1 + 1; 3 = 2 + 1; 4 = 2 + 2; 5 = 3 + 2.
- A column with one block puts it at the centre's height; with two or three they are spread evenly over the
  box height. The columns sit as far out as the wide box allows while every arrow stays between 0.5 T and
  1.6 T long; the extra width goes into T (cap 330).
- Solve T as before (every two blocks, names included, 0.6 T apart). Drop the half-step rotation.
So `law` reads: HOUSE upper left, PRESIDENT lower left, BILL centre, SENATE right at mid height, with three
arrows of similar length. Update the hub tests to the mirror rule (left and right column distances equal).

## 2. A badge never covers part of a picture

Badge 2 hides one of the twelve HOUSE members, badge 3 one SENATE member, badge 4 the president's chest, and in
instanseg and next-word the badge covers a node of the MLP. A hidden unit is a wrong count. Rule: a block with
a frame keeps its badge on the frame's lower left corner; a block without a frame (tally, net, vector, tokens,
any tile that draws no frame) gets its badge OUTSIDE its ink box, at the lower left, with at least 8 px of
air to the nearest drawn thing, and the layout reserves that room. Add a test: no badge box intersects a
filled shape of its own block when the block has no frame.

## Proof

Re-shoot into `out/blocks-review/r3/`: law (rose, night, and the three build moments), instanseg-night,
next-word-night. Look at them. Report: one bold sentence, T and the two column distances and three arrow
lengths for law, last line of `test/forms3` (name any failure that is not yours), what you could not do.
