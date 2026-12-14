# Fable: rules for every session on this branch

## What this branch is
- `main` is the one stable line. It holds both live plugins: `plugin-fable/` (the `fable-video` skill, Fable video v4.2) and `plugin-fable-lecture/` with `personal-skills/fable-team/` (the `fable-lecture` and `fable-team` skills, v1). Fable turns a topic into a narrated teaching video or an interactive lecture in the Overprint look (two inks on paper).
- Releases are tags, not branches: `fable-v1` (first lock), `fable-v3`, `fable-v4`, `fable-video-v4.1`, `fable-video-v4.2`, `fable-lecture-v1`. Old topic branches were folded in or archived on 2026-12-14 (see `.studio/DECISIONS.md` DEC-010); `archive/kokoro-say` keeps the one unmerged log commit.
- Every change goes on a short-lived branch `fable/<topic>`, cut from `main`. One backlog topic per branch and per session. After the gate passes, merge it into `main`, tag the release, reinstall it, and delete the topic branch.
- Nobody commits directly on `main`. The only exception is the merge of a topic branch that passed `studio gate --base <sha> --head <sha> --decision merge-stable`.
- Never push without asking the owner. On 2026-12-14 the owner approved pushing `main` and the release tags to the private remote `origin`.

## Scope
- In scope: `plugin-fable/` (the plugin: `SKILL.md`, the `AUTHOR.md` guide, the `bin/fable` command-line tool, `kit/`, `test/`), `.studio/`, `reference/` and `atelier/`.
- `reference/` holds read-only copies and notes that Fable was derived from: the source engine, the teaching method, the owner's taste notes (`reference/taste.md`) and the problems that must not come back. Start at `reference/README.md`.
- `atelier/` holds the evidence for decisions: the cold-run films, the probe frames and `atelier/SHOW.md`.
- `plugin-fable-lecture/` and `personal-skills/fable-team/` are in scope the same way as `plugin-fable/`.
- The Inkpress files that sat at the root were removed after `fable-v1`; the copy that Fable was derived from is `reference/source-engine/`. The older Inkpress engine work stays in `main`'s history only.

## Start of a session
- Read `.studio/NORTH-STAR.md`, `.studio/backlog.md` and `plugin-fable/README.md`.
- Read `plugin-fable/AUTHOR.md` only when the task changes the guide or the drawing kit.
- Work on exactly one backlog item. The owner names it.
- If you find anything else on the way, add a line to `.studio/backlog.md`. Do not fix it now.

## End of a session
- The session ends when the item is shown to the owner (a clip or a before / after frame), the checks pass and the branch is committed.
- Do not start the next item in the same session.

## Proof rules
- Before any commit that touches `plugin-fable/` or `plugin-fable-lecture/`, run `node ~/.claude/skills/studio/bin/studio.mjs verify unit`.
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
- Back to the stable line: `git switch main`.
- Back to one release: `git switch --detach fable-video-v4.2` (or any release tag).
- Back to the exact first lock: `git switch --detach fable-v1`.
