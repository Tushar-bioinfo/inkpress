# What to watch for this change

Each topic branch rewrites this file for its own change. The owner approves it with
`studio approve atelier/SHOW.md --scope merge-stable` after watching what it lists.

## Change
The Inkpress files at the branch root (595 tracked files) are removed from this branch, because they are a different Inkpress version from the one Fable was derived from (`reference/source-engine/`).

## Before / After
Before, the top-level names tracked on the branch (`git ls-files | awk -F/ '{print $1}' | sort -u`):
- Inkpress files and folders: `DESIGN.md`, `ENGINE.md`, `HANDOFF.md`, `PLAN.md`, `VERSION`, `bin`, `briefs`, `cards`, `cli`, `dist`, `engine`, `examples`, `fig.html`, `forms`, `gallery.html`, `kit.index.js`, `kit.pairs.json`, `legacy`, `lesson`, `lesson.html`, `lessons`, `parts.html`, `patterns`, `plugin`, `plugin-lesson`, `plugin-motion`, `recipes`, `ref`, `scene.html`, `scenes`, `spec`, `stickers`, `strip.html`, `test`, `tiles-bio.html`, `tiles-core.html`, `tools`.
- Fable files and folders: `.gitignore`, `.studio`, `AGENTS.md`, `CLAUDE.md`, `atelier`, `plugin-fable`, `reference`.

After (`git ls-files | awk -F/ '{print $1}' | sort -u`):
- `.gitignore`, `.studio`, `AGENTS.md`, `CLAUDE.md`, `atelier`, `plugin-fable`, `reference`.

## What to look for
- The branch root shows only Fable folders and files.
- `plugin-fable/` is unchanged from `fable-v1`.
- The removed files are still at tag `fable-v1`: list them with `git ls-tree --name-only fable-v1`.

## Checks run
Seen on 2026-11-29, at commit `80b31cf` (the root files already removed):
- `studio guard check-docs`: PASS.
- `studio verify unit`: PASS, exit 0, 67.89 s.
- `studio verify scene1-probe` (a voiced clip of the first three shots of one example film): PASS, exit 0, 129.74 s.
- `git diff --stat fable-v1 -- plugin-fable`: empty.
- Not run: the full reference build (it passed for `fable-v1`, and the plugin folder is unchanged), and the `merge-stable` gate, which needs the owner's `studio approve`.
