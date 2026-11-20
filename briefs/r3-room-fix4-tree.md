# Room, fourth item: the dendrogram recipe fails as html only

Your third round is accepted as it is (I looked at all nine stills in `out/room-review/after4/`): the joined
threshold lines, the equal arrows, one number format, the night trails and `tally.of`. Keep all of it.

`recipes/hclust-cut.json` (form `tree`, variant `dendrogram`, pattern `one-driver`, six leaves of three letters)
builds as a still but fails as html:
`FAIL hclust-cut | layout at t=0: tree: the leaf names do not fit horizontally on one line (longest "cat") | fix: at most 5 leaves fit at this width, or shorten leaf names`
Six three-letter names fit easily across a 1920 px stage, so the form is asking for more room than it needs,
probably because the name size grows with the box in the timed layout. The kit's rule: type comes down (to the
34 px floor) before a form says "does not fit". Find the cause, fix it in the form or the pattern, and do not
change the recipe. Check the same for `tree-dendrogram` and `tree-topdown` examples with every pattern in
`kit.pairs.json` as html and still.

YOUR files: `forms/tree.js`, `patterns/one-driver.js`, `test/patterns.test.mjs` (plus the files of your last
round). Others are running in `forms/flow.js`, `engine/tour.js`, `engine/story.js` and `cli/`; I edited
`engine/ink.js` and `tools/lint.mjs` (a new check: a line cut around a label); do not touch those.

Proof: html and still of `hclust-cut` into `out/room-review/after4/` (a frame of the html at rest as PNG), look
at both. Add a test that fails before your fix. Report: one bold sentence; the cause; the name size in the
still and in the html; test last lines.
