# Triage log

Decisions taken in `/fable-evolve` sessions (see `atelier/EVOLVE.md`). `node atelier/triage.mjs` reads this file and
hides a settled item, until it is seen more often than when it was settled: then it comes back, marked `↺ back`.
The cold-run folders (`atelier/cold-*`) are evidence and are never edited; their notes are settled here instead.

One line per decision, newest last:

    - note | <kind> | <ref> | <kit|doc|defer|archive> | x<N seen when settled> | <branch or reason> | <YYYY-MM-DD>
    - helper | <name> | <promoted|rejected|defer> | <N films when settled> | <branch or reason> | <YYYY-MM-DD>

## Decisions
- note | doc | L.axes | kit | x2 | fable/evolve-kit-fixes: L.axes x.at 'under' + axis hint on cutText/offStage (79d3b79, ff154fd); AUTHOR.md row (7fc5207) | 2026-12-01
- note | motion | c.carry | kit | x1 | fable/evolve-kit-fixes: default q glides once per run of shots sharing scene and draw (ff154fd) | 2026-12-01
- note | lint | cutText | kit | x1 | fable/evolve-kit-fixes: dimmed axis text off the edge while zoomed is skipped; lit axis text still fails (ff154fd) | 2026-12-01
- note | doc | Fable.geo.cam3d | doc | x1 | fable/evolve-kit-fixes: cam3d screen and depth signs in AUTHOR.md (7fc5207) | 2026-12-01
- note | kit | L.card | kit | x1 | fable/evolve-kit-fixes: L.card Q-tail line height, 0 textOverlap at size 220 (79d3b79) | 2026-12-01
- note | doc | L.lens | doc | x1 | fable/evolve-kit-fixes: Z.len documented in AUTHOR.md and theme.js header (7fc5207) | 2026-12-01
- note | kit | L.lens | kit | x1 | fable/evolve-kit-fixes: L.lens seals its part bbox via S.quiet; cam on lens centred (79d3b79, ff154fd) | 2026-12-01
- note | lint | lowContrast | kit | x1 | fable/evolve-kit-fixes: L.num color 'paper' + on: one-plate knock-out, 0 lowContrast day and night (79d3b79) | 2026-12-01
- note | lint | noLean | kit | x1 | fable/evolve-kit-fixes: conflict removed by the dimmed-axis cutText skip; noLean itself unchanged (ff154fd) | 2026-12-01
- helper | rng32 | promoted | 1 | fable/evolve-kit-fixes: K.rng over Fable.rng (fb94f18); 1 in-repo film + 10 PA1 files per coordinator count | 2026-12-01
- helper | chi2Dist | promoted | 1 | fable/evolve-kit-fixes: owner PA1 override -> K.stat chi2Pdf/Cdf/Inv (fb94f18) | 2026-12-01
- helper | barLayout | defer | 1 | needs 2+ unrelated films | 2026-12-01
- helper | conv2d | defer | 1 | needs 2+ unrelated films | 2026-12-01
- helper | cubeRoll | defer | 1 | needs 2+ unrelated films | 2026-12-01
- helper | gridArgMax | defer | 1 | needs 2+ unrelated films | 2026-12-01
- helper | histogramBins | defer | 1 | needs 2+ unrelated films; see backlog K.stat/plot deferrals | 2026-12-01
- helper | rot3 | defer | 1 | needs 2+ unrelated films | 2026-12-01
- helper | swapPair | defer | 1 | needs 2+ unrelated films | 2026-12-01
- helper | subgridLayout | rejected | 1 | domain-shaped (cells); stays in its film | 2026-12-01
- helper | valueGrid | rejected | 1 | domain-shaped (cells, pitch); stays in its film | 2026-12-01
