# Room, third review: one axis accepted; four details on the scale, then one tally field

Accepted, keep: one full-width axis per still with one arrow per state, three tiers under the axis, the
18 px inset in break-it, the `dna` and `cell` units (they read as a helix and a cell), `sciBounds`. I looked at
all nine stills in `out/room-review/after3/`.
YOUR files, as before: `forms/scale.js`, `patterns/one-driver.js`, `patterns/compare-two.js`,
`patterns/break-it.js`, `test/patterns.test.mjs`, `test/scale.test.mjs`, `engine/tiles-core.js`,
`test/tiles-core.test.mjs`, `recipes/ph-scale.json`, `cards/scale.md`, `tools/room.mjs`, `test/room.test.mjs`.
The blocks worker is still building the tour in `engine/story.js` and `cli/`; `tools/room.mjs` stopping at
`autoencoder-tour` is its half-built recipe, not yours: skip ids ending in `-tour` in the survey for now.

## 1. A threshold name must stay joined to its own line

`scale-line-one-driver.png`: FEVER's dashed line is drawn only ABOVE the axis (because the "37.5" label is near
it below), and the word FEVER sits about 130 px lower with nothing joining it to its line. A learner cannot tell
which mark FEVER names. In `scale-line-compare-two.png` the same names hang from their lines, which is right.
Rule: the line always runs down from the axis to its own name. When an arrow's value label is in its way, move
that LABEL sideways, away from the line, until it clears by half its height (the label stays above the foot of
its own arrow; an offset up to half the label's width is fine). The upward-only line is kept only for the case
the brief named: an arrow landing exactly on the threshold (DANGER at 41), and then the name sits directly
under that arrow's value on the same vertical. Test: every threshold name is within 1 L of an end of its own line.

## 2. The hero arrow must not be the shortest one

`ph-scale.png` and `ph-scale-night.png`: the hero arrow lands on the labelled tick 10^-2, so it is a short stub
squeezed between the tick number and its own value, and "10^-2" is printed twice, stacked. When an arrow lands
on a labelled tick, leave that tick's number out (the arrow's value names the spot) and draw the arrow at the
full length of the others. Test: in every overlay still, all arrows have the same length.

## 3. Break-it's still repeats its numbers in two formats

`scale-line-break-it.png`: 41 and 42 appear under the arrows, again as "VALUE 41.0 -> 42.0", and again as
"T 41  42": the same two numbers six times, in two formats (41.0 and 41). In an overlay still the arrows already
show before and after: leave out the "VALUE a -> b" strip and keep the driver symbol with its hero number.
One number, one format, in a whole figure. Test: no value string appears in two formats in one figure.

## 4. Trail arrows on night paper are too faint

`ph-scale-night.png`: the two earlier arrows (10^-7, 10^-4.5) almost vanish on dark paper. Keep 45 % on rose;
on night use the strength that gives the same contrast against the paper (measure it; report the number).

## 5. Then: `briefs/r3-room-fix3-tally-of.md` (one unit size across a figure's counts)

Read it in full; it is the second half of this round.

## Proof and report

Re-shoot into `out/room-review/after4/`: the four `scale-line` stills, `ph-scale` rose and night, the tally sheet
with the new `of` row. Look at each one. Suites: forms2, tools, tiles-core, room, patterns, scale (all must
pass), forms3 read-only (report). Report: one bold sentence; per item what changed; test last lines; the night
trail strength; the radius and columns for of = 16 at T = 219; what you could not do.
