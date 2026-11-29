# What to watch for this change

Each topic branch rewrites this file for its own change. The owner approves it with
`studio approve atelier/SHOW.md --scope merge-stable` after watching what it lists.

## Change
Every source Fable was derived from now sits in one folder, `reference/`, and the old exploration that `plugin-fable/` replaced is gone from the branch (it stays at tag `fable-v1`).

## Before / After
Before, the folders in `atelier/` at `fable-v1` (`git ls-tree --name-only fable-v1 atelier/`):
- `atelier/.gitignore`, `atelier/SHOW.md`, `atelier/cold`, `atelier/engine-s6`, `atelier/fable`, `atelier/probe-spread`, `atelier/research`.

After (`ls reference atelier`):
- `reference/`: `README.md`, `baseline`, `problems`, `source-engine`, `source-engine-anatomy.md`, `taste.md`, `teaching`.
- `atelier/`: `SHOW.md`, `cold`, `fable`, `probe-spread`. The folder `atelier/fable` now holds only ignored build output on this disk; git tracks no file in it.

## What to look for
- `reference/README.md`: one row for each source, with what Fable took from it and what must not come back.
- `AGENTS.md` and `.studio/NORTH-STAR.md`: they name `reference/` paths and no longer say "sprint 6".
- `plugin-fable/` is unchanged from `fable-v1`.

## Checks run
Seen on 2026-11-29:
- `studio guard check-docs`: PASS.
- `studio verify unit` at commit `ca04ac2`: PASS, exit 0, 69.93 s.
- `git diff --stat fable-v1 -- plugin-fable`: empty, so the reference build that passed for `fable-v1` still stands.
- Not run: the `merge-stable` gate, because it needs the owner's `studio approve`.
