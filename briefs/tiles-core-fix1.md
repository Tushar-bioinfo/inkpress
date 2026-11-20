Review of your seven tiles: they read well at T = 300 and at T = 170, keep the drawings. Three small fixes, same
rules as before (only your own files; only your own test and shots):

1. On the night palette the lit bands go muddy olive (table lit row, doc lit line, line span): a low-alpha flat
   c3 over dark paper. Do not use a flat low-alpha fill. Use what the kit's own highlighter does on a dark
   palette (read how `S.tag` or the look's tag block is drawn in `engine/ink.js` / `engine/looks.js`, and how
   `fill: 'shade'` / `'tone2'` / `'dots2'` with `fc: 'c3'` render), so the band is clearly yellow on night and
   clearly pink on rose, and the text on it stays readable.
2. Cut things are almost invisible (table row C, the two struck people, the doc's cut line): draw them at about
   half strength (alpha 0.5 to 0.55) with the strike stroke at full strength, so a learner sees WHAT was removed.
3. The catalogue shows only `unit: person`. Add `dot` and `coin` tallies to `tiles-core.html` (a second row or a
   second frame) and shoot them; fix them if they do not read.

Re-shoot rose, night, half, small into `out/tiles-review/core/` (overwrite), run your test, and report in five
lines: what changed, the test's last lines, and anything you could not do.
