# Triage log

Decisions taken in `/fable-evolve` sessions (see `atelier/EVOLVE.md`). `node atelier/triage.mjs` reads this file and
hides a settled item, until it is seen more often than when it was settled: then it comes back, marked `↺ back`.
The cold-run folders (`atelier/cold-*`) are evidence and are never edited; their notes are settled here instead.

One line per decision, newest last:

    - note | <kind> | <ref> | <kit|doc|defer|archive> | x<N seen when settled> | <branch or reason> | <YYYY-MM-DD>
    - helper | <name> | <promoted|rejected|defer> | <N films when settled> | <branch or reason> | <YYYY-MM-DD>

## Decisions
