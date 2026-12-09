---
name: fable-evolve
description: Fable self-improvement loop for this repo only. Triages agent field notes, harvested helpers and backlog with node atelier/triage.mjs, then decides and ships one topic. Use for /fable-evolve, "evolve fable", "triage field notes", or "what should the plugin learn next".
---

Run the Fable self-improvement loop for THIS repository only, following `atelier/EVOLVE.md` (read it first, whole).

1. Run `node atelier/triage.mjs` from the repository root.
2. Show the owner the triage board: Bucket A (repeated agent field notes, by `[xN]`), Bucket B (harvested helpers, `generic` vs `flagged`), Bucket C (owner observations + open backlog).
3. Decide each row with the owner: kit, doc (`plugin-fable/*.md`), defer or archive; the owner names one topic and the agent team.
4. Do that topic on `fable/<topic>` from `fable/plugin`, prove it with a before / after frame or clip, pass `studio verify unit` and `studio guard check-docs`, log decisions in `atelier/TRIAGE-LOG.md`, show proofs before any commit.

Never read `~/.fable/` or other projects. Never edit `plugin-fable/kit/` while `pgrep -af "[f]able build"` prints anything. Never edit `atelier/cold-*`. Never push.
