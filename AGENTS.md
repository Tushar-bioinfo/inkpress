# Fable: rules for every session on this branch

## What this branch is
- `fable/plugin` is the stable line of the Fable video plugin. Fable turns a topic into a narrated teaching video in the Overprint look (two inks on paper).
- The tag `fable-v1` marks the first lock of the plugin. It is the rollback point.
- Every change goes on a new branch `fable/<topic>`, cut from `fable/plugin`. One backlog topic per branch and per session.
- Nobody commits directly on `fable/plugin`. The only exception is the merge of a topic branch that passed `studio gate --base <sha> --head <sha> --decision merge-stable`. After each merge, the next tag follows: `fable-v2`, `fable-v3`, and so on.
- Never push without asking the owner. The owner approved one push on 2026-11-29: `fable/plugin` and the tag `fable-v1` are on the private remote `origin`.

## Scope
- In scope: `plugin-fable/` (the plugin: `SKILL.md`, the `AUTHOR.md` guide, the `bin/fable` command-line tool, `kit/`, `test/`), `.studio/`, `reference/` and `atelier/`.
- `reference/` holds read-only copies and notes that Fable was derived from: the source engine, the teaching method, the owner's taste notes (`reference/taste.md`) and the problems that must not come back. Start at `reference/README.md`.
- `atelier/` holds the evidence for decisions: the cold-run films, the probe frames and `atelier/SHOW.md`.
- Nothing else is on this branch. The Inkpress files that sat at the root were removed after `fable-v1`; the copy that Fable was derived from is `reference/source-engine/`.
- Because of that, this branch cannot be merged into `main` as a whole. To bring Fable into another branch, copy the `plugin-fable/` folder.

## Start of a session
- Read `.studio/NORTH-STAR.md`, `.studio/backlog.md` and `plugin-fable/README.md`.
- Read `plugin-fable/AUTHOR.md` only when the task changes the guide or the drawing kit.
- Work on exactly one backlog item. The owner names it.
- If you find anything else on the way, add a line to `.studio/backlog.md`. Do not fix it now.

## End of a session
- The session ends when the item is shown to the owner (a clip or a before / after frame), the checks pass and the branch is committed.
- Do not start the next item in the same session.

## Proof rules
- Before any commit that touches `plugin-fable/`, run `node ~/.claude/skills/studio/bin/studio.mjs verify unit`.
- Never ask the owner a taste question without the change on screen: a 5 s clip or a before / after frame. Write what to watch in `atelier/SHOW.md`.
- Never edit files under `plugin-fable/kit/` while a `fable build` runs. The build reads them live.
- A cold run is a fresh agent that gets only `plugin-fable/` and a one-line topic. Build its film with the plugin at the commit the agent saw. Never edit its film file.
- Only a human runs `studio approve`, `studio guard north-star lock` and `studio guard roll-sprint`.
- A cloud render (`fable build <id> --cloud`) is paid compute. Use it only when the owner asks.

## Where things are
- Built videos (`*.mp4`) are not in git. Rebuild any film with `fable build <id>`.
- An archive copy of the v1 films, with an index page, is in `/home/tusharsingh/Work/Project/v2-fabel/fable-films/v1/`.
- Intent: `.studio/NORTH-STAR.md`. Decisions and their reasons: `.studio/DECISIONS.md`. Open work: `.studio/backlog.md`.
- Cold-run results: `atelier/cold/README.md`. What the owner should watch for the current change: `atelier/SHOW.md`.

## Rollback
- Back to the stable line: `git switch fable/plugin`.
- Back to the exact first lock: `git switch --detach fable-v1`.
