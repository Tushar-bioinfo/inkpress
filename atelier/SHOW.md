# What to watch for this change

Each topic branch rewrites this file for its own change. The owner approves it with
`studio approve atelier/SHOW.md --scope merge-stable` after watching what it lists.

## Change
The v1 freeze: the plugin as it is now is tagged `fable-v1` on `fable/plugin`, and later changes go on topic branches.

## Before / After
- `atelier/cold/README.md`: the cold-run films and what they show.
- `atelier/cold/pale-tile-before-after.png`: the word on a pale tile, before and after the paper window behind it.
- `atelier/probe-spread/night-before-after.png`: the same frame in the day theme and the night theme.
- `atelier/probe-spread/size-cap-before-after.png`: the paper grain with the old size cap and without it.

## What to look for
- In the cold-run films, with sound: the pace, the cuts and the voice.
- In the night sample: whether the night theme should stay in the plugin.
- In the pale-tile sample: whether the word now reads cleanly on the paper window.

## Checks run
Seen on 2026-11-29:
- `studio verify unit` at commit `aa618e5`: PASS, exit 0, 71.02 s.
- `studio verify refs-build` at commit `de9be4e`: PASS, exit 0, 2557.20 s. The four example films built with voice: spread of data 194.1 s, least squares 184.8 s, softmax 193.2 s, DNA to protein 194.1 s. The plugin folder is identical in `de9be4e` and `aa618e5`.
- `studio guard check-docs`: PASS.
- Not checked: nobody has watched a whole film with sound yet. That is the owner's part.
