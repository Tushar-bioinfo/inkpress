---
description: "Fable self-improvement loop for this repo: triage agent field notes, harvested helpers and backlog, then decide and ship one topic."
argument-hint: "[focus, e.g. lint or a backlog id]"
---

Run the Fable self-improvement loop for THIS repository only, following `atelier/EVOLVE.md` (read it first, whole).

1. Run `node atelier/triage.mjs` from the repository root.
2. Show the owner the triage board: Bucket A (repeated agent field notes, by `[xN]`), Bucket B (harvested helpers, `generic` vs `flagged`), Bucket C (owner observations + open backlog).
3. Decide each row with the owner: kit, doc (`plugin-fable/*.md`), defer or archive; the owner names one topic and the agent team.
4. Do that topic on `fable/<topic>` from `fable/plugin`, prove it with a before / after frame or clip, pass `studio verify unit` and `studio guard check-docs`, log decisions in `atelier/TRIAGE-LOG.md`, show proofs before any commit.

Never read `~/.fable/` or other projects. Never edit `plugin-fable/kit/` while `pgrep -af "[f]able build"` prints anything. Never edit `atelier/cold-*`. Never push.

Owner focus for this run (may be empty): $ARGUMENTS
