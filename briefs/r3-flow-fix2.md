# Round 3 flow, second review: rings and badges are right; four layout points left

The ring now uses the stage, badges are off the pictures, `flow-row` wraps well. Keep all of it.
YOUR files only: `forms/flow.js`, `test/forms1.test.mjs`, `cards/flow.md`, flow recipes and examples.
(Another worker is building in `engine/`, `cli/` and `forms/blocks.js`; a third in `engine/tiles-core.js`.)
The strike-line exemption is in `engine/ink.js` now; `flow-snake` passes once the table tile passes
`{ strike: true }`, which is the other worker's item. Do not chase it.

1. Two rows read as one block of text. In `flow-row` the number "120" under SAMPLE is closer to the name
   READ below it than READ is to its own picture's row above; same for badge 1 and SCORE, badge 3 and FIT in
   `flow-snake`. Rule (proximity): the clear space between the lowest ink of row 1 (picture, number, badge)
   and the name of row 2 must be at least 2 x the gap between a name and its own picture, and never under
   0.5 T. Solve it in the fit (T may come down a little; never below the floor of 170).
2. A short last row leaves a hole in the middle. `flow-snake` has 3 stages above and 2 below, placed under
   columns 1 and 3 with a 500 px arrow across an empty centre. When the last row has fewer stages than the
   first, centre it under the gaps of the row above (the "brick" offset), same pitch as the row above, so the
   five stages sit balanced around the stage centre and every arrow has a similar length. The turn arrow from
   the end of row 1 curves down into the first stage of row 2. `pcr-doubling` (3 + 2) gets the same.
3. Badges of one row sit at different heights (badge 5 under SCORE at y 945, badge 4 under FIT at y 995).
   All badges and all under-picture numbers of one row share one line: the lowest one any stage of that row
   needs.
4. Value-only stages: accept a figure-level `"unit"` (for example `"unit": "dna"`) and pass it to the tally
   tile for every auto-tally stage; default stays `dot`. Unknown units are the tile's own validation error.
   Do not change `recipes/pcr-doubling.json` to a new unit yet (the unit is being added by another worker).

Tests for 1 to 3 in `test/forms1.test.mjs`. Re-shoot the six figures (rose and night) into
`out/blocks-review/r3/` and look at every one before reporting. Report: one bold sentence; T per figure; the
row gap in units of T; test last lines; what you could not do.
