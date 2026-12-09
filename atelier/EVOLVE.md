# /fable-evolve: turn what the films taught us into the next plugin change

This is the one workflow behind `/fable-evolve` in every harness (Claude Code, Codex, Gemini / Antigravity, Grok).
It works on this repository only: it reads `atelier/` and `.studio/`, never `~/.fable/` or another project.
The rules in `AGENTS.md` still hold: one topic per branch and per session, never commit on `fable/plugin`, never
push without asking, never edit `plugin-fable/kit/` while a `fable build` runs.

## 1. Collect

Run `node atelier/triage.mjs` (add `--json` for data, `--all` to include settled items). It reads:

- every `FIELD-NOTES.md` under `atelier/`: open lines merged by `kind | ref`, `[xN]` counts summed, every film listed;
- every `harvest/queue.md` under `atelier/`: helpers grouped by name, with film and domain counts and the variability check;
- the open items of `.studio/backlog.md`;
- `atelier/TRIAGE-LOG.md`: decisions already taken (settled items are hidden until they come back more often).

## 2. Show the triage board

Show the owner the board in three buckets. Keep the row ids (`A1`, `B3`, `C8`) so the owner can answer by id.

- **Bucket A: repeated agent field notes.** Friction the agents met that nobody sees in an MP4, most frequent first.
  Point out the linked clusters (one note names another's ref): they usually share one root cause and one fix.
- **Bucket B: harvested helpers.** `generic` helpers may go to the kit only after 2+ unrelated films used them.
  `flagged` helpers read as one domain (a cell, a bat, a stock) and stay in their film: domain templates in `kit/`
  would make every film look alike. Say this plainly for each flagged row.
- **Bucket C: owner observations and open backlog.** Ask the owner for what they saw or heard in the films (story,
  pace, look) and add each as a row before deciding.

## 3. Decide with the owner

For each row the owner wants to act on, agree one of:

- **kit**: change the engine in `plugin-fable/kit/` (or `bin/fable`): a lint rule, a primitive, a default;
- **doc**: change the instructions in `plugin-fable/*.md` (`SKILL.md`, `AUTHOR.md`, `ADV.md`);
- **defer**: becomes or stays a line in `.studio/backlog.md`;
- **archive**: settled, no change (one-off, or the agent's own mistake).

Then the owner names **one topic** for this branch (for example "axes label reach", covering A1 + its cluster).
Everything else that was approved becomes a backlog line for a later session. Ask which team runs it: suggest a
Fable 5.2 lead, Opus 5.5 workers for code, Neon high on the docs, and an independent reviewer on a different model as
the gate; the owner's own choice wins. Ask at most once, with the board on screen.

## 4. Do it on a topic branch

1. `git switch -c fable/<topic> fable/plugin`. Never commit on `fable/plugin` itself.
2. Before touching `plugin-fable/kit/`, check that no build runs: `pgrep -af "[f]able build"` must print nothing.
3. Make the change. A kit change gets a unit test in `plugin-fable/test/`; a doc change stays inside the doc ceilings.
4. Prove it: a before / after frame (`fable still`) or a 5 s clip (`fable build <id> --only <shot>`) on the film that
   met the problem, and write what to watch in `atelier/SHOW.md`. Never ask a taste question without it on screen.
5. Pass `node ~/.claude/skills/studio/bin/studio.mjs verify unit` and
   `node ~/.claude/skills/studio/bin/studio.mjs guard check-docs`.
6. Settle the rows: add one line per decision to `atelier/TRIAGE-LOG.md` (format in that file); a harvested helper
   that was promoted or rejected gets that status there. Never edit the cold-run folders or their film files.
7. Show the proofs and the board again (`node atelier/triage.mjs`) to the owner, then commit on the topic branch.
   Merging into `fable/plugin` needs `studio gate --decision merge-stable`, run by the owner.
