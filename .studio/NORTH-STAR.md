# North Star: Fable video plugin (Overprint)

Pack: creative

## Goal
One skill folder, `plugin-fable/`: hand any agent a topic and it returns a narrated teaching video in the
Overprint look that gives the viewer visual, geometric, logical and mathematical intuition, with the cuts and pace
of the example films in `plugin-fable/examples/`.

## Non-Negotiable Constraints
- One thing lit per spoken clause; names and numbers only on screen; the picture stays and the light moves. The engine makes this the default; it is not left to prose rules.
- Overprint only, two themes the author or user can choose: `day` (pink + violet on warm paper) and `night` (pink + cyan on dark paper).
- The guide gives drawing styles, motion basics and a few principles, then leaves the author free. Lint fails only on objective defects (cut, overlapping or unreadable text; digits in narration; broken names). Taste is a hint, never a block.
- Teaching method comes from `reference/teaching/`. The problems listed in `reference/problems/` (cuts, transitions, crowded pages) must not come back.
- Every film bridges plain words to textbook terms: each term lands once on the thing it names, and the formula scene shows symbol, picture and term together.
- One short guide, written for strong models. A weaker model gets the same guide; rules are never added for it at the cost of the strong ones.
- Cheap for a fresh agent: one read of the guide, text checks before pictures, sheets before single frames.
- Self-contained folder, no npm packages, local voice; nothing written inside the plugin at run time.
- Show before asking, and prove the direction on one small real video first: never ask the owner for a decision without the actual change on the video (a 5 s clip or a before / after frame), and never spend time and tokens on more videos before one small real video shows the direction works.
- `fable/plugin` is the stable line, marked by tags (`fable-v1`, then `fable-v2`, ...). Each session works on one topic on its own `fable/<topic>` branch, and a branch merges only after the gate passes and the owner has seen the change on video.

## Definition of Done
This is the bar for every merge into the stable line.
- [ ] `studio verify unit`: plugin smoke and regression tests pass.
- [ ] `studio verify refs-build`: the four example films build through the plugin, voiced. No file-size limit: picture quality comes first.
- [ ] Only when the guide or the kit changed: a fresh Opus 5.5 medium agent and a fresh Gemini Hydrogen high agent each make a film on a topic the guide does not mention, voiced, with 0 failed checks, within 30 tool calls and 150k tokens.
- [ ] `studio gate --base <sha> --head <sha> --decision merge-stable` passes on the final commit of the branch.

## Decisions (owner)
- merge-stable (user): the owner has seen the change on video, as listed in `atelier/SHOW.md`.
- night-theme (user): the night theme sample is approved for the plugin.
- cold-signoff (user): the owner has watched the v1 cold-run films.

## Architecture Invariants
- Any frame renders alone from the film file and the beat index.
- Every number on screen is computed in the film file; spoken numbers are built from the shown ones.
- Output files are written atomically; a failed step exits non-zero with one line that says what to do.
- `plugin-fable/AUTHOR.md` stays under 340 lines and `plugin-fable/SKILL.md` under 70: a new rule replaces an old one. `studio guard check-docs` enforces this.

## Out of Scope
- Lab Notebook and every other look; changes to anything outside `plugin-fable/`, `reference/`, `atelier/` and `.studio/`; installing the skill.
- More than one backlog topic in one session.
