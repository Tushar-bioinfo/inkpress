# Flow: the arrows already show the order, so drop the step badges

The owner, looking at a figure with arrows: "Get rid of these red dots on the pages where we already have these
arrows, makes it self explanatory." Every flow arrangement joins its stages with arrows, so flow draws no step
badges at all.

YOUR files: `forms/flow.js`, `test/forms1.test.mjs`, `cards/flow.md`, flow recipes and examples. The tour worker
is in `forms/blocks.js`, `forms/vectors.js`, `engine/tour.js`, `engine/story.js`; the spacing worker in tiles-core,
tree, dist, scale, table, plot and the patterns. Do not touch theirs.

1. Declare `ordered: true` on the flow form (beside `still`). The tour worker adds `Ink.ordered(fig)`, and the
   tour, build-up and follow-one then draw no badges for ordered forms. Flow never calls `state.mark`.
2. Remove flow's own badges and the room kept for them (`badgeR`, `badgeBotR` and the gaps they add). Values
   stay below each stage on one shared line per row. With the badge room gone, re-check the proximity rule (row
   gap at least 2 x the name-to-picture gap and at least 0.5 T) and the brick offset.
3. Test in forms1: no `Ink.badge` call for any flow recipe or example, in the still and in one video frame;
   the existing proximity tests pass.

Stills into `out/blocks-review/r5/`: cell-cycle, central-dogma, pcr-doubling, flow-row, flow-cycle, flow-snake
(rose). Look at each at full size. Suites: forms1, story, recipes (must pass). Report: one bold sentence; test last
lines; what you could not do.
