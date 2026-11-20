# Inkpress handoff (written 2026-11-19, 13:25 EST, when the owner closed the laptop)

You are the new main thread. You are the designer and reviewer; three "Neon" workers do the building.
Everything was stopped cleanly at 13:20. No worker is running. Nothing was pushed, committed or repacked.

Kit folder (work only here): `/Users/tusharsingh/Library/CloudStorage/Box-Box/vids/v2-fabel/inkpress`
It is not a git repository. The full earlier transcript, if you need a detail:
`/Users/tusharsingh/.claude/projects/-Users-tusharsingh-Library-CloudStorage-Box-Box-vids-v2-fabel/0cedccd0-8fce-4a4f-9ef8-c1d71fdaeddf.jsonl`

## 1. What the owner wants

Inkpress is a reusable design system and skill (`ink`) for teaching visuals where the picture explains and
text only names things: riso-print look, big type, almost no text, main event balanced around the centre,
motion driven by one changing number, cheap for agents to use, reproducible by weaker models. Two looks
(`plate`, `poster`), two palettes (`rose`, `night`). Any topic; deep learning and biology matter most to him.

His standing order: finish the plugin without needing him; plan before acting; no wasted tool calls.
His complaints, which are the review checklist (catch these yourself, he should not have to point them out):
- crammed layouts, no room to breathe; small text; text over lines; staggered names; text cards; headings
- side-heavy layouts with an empty centre; also "centred" taken too literally (balance AROUND the centre,
  use the side bands, corners may stay empty)
- the same 2 x 3 grid every time; mix rows, columns, rings, hubs to fit the relationship
- plain circles with a name on top ("lacking details"): every part must look like the thing it is
  (DNA helix, RNA strand, protein chain with residues)
- step badges (the numbered dots) must never sit on a picture ("pull those dots down, shouldn't come into
  the asset"); he pointed at badge 2 (U-Net) and badge 5 (MLP) of the InstanSeg figure
- newest request: a zoom "tour": show the whole architecture, zoom into one part, play how it works
  (numbers moving, a calculation), zoom back out; "tools in our plugin so such ideas are at the disposal
  of our agents to use easily". Depth of the lesson should follow what the user asked for.

His global rules (in `~/.claude/CLAUDE.md`, read it): thinking partner; closing message format (one bold
sentence, bullets with bold 2-4 word labels, a small ASCII flowchart, what was not done); explain terms; no
bare IDs; file links relative to the session folder; never invent numbers, report only what you saw this
session; ask before installs, pushes, deleting or overwriting data; delegate only as he asked (he asked:
"delegate with neon orchestrator, u focus on design & review", "3 at once"); never substitute a model; if a
worker's status is not success or `.model` differs, report `error_message` and `.model` and stop.
Do not use `rm -rf` on variable paths. Do not edit the class or video plugins. No push, no commits.

## 2. The three workers (Neon orchestrator, model `gemini-pro-orchestrator-neon`)

Call a worker again with its session ID so it keeps its memory. One line, run in the background, do not poll:

```bash
bash tools/dev/run_worker.sh <brief.md, relative to the kit> <session-id> <result.json, relative to the kit>
```

The script runs `python3 ~/.claude/skills/agent-delegate/scripts/delegate.py --to agy --model orchestrator
--role worker --workspace <kit> --session <id> --timeout 3600` (never pass `--effort` for this model), then
prints the status line and the worker's report. Load the `agent-delegate` skill once before the first call.

| Worker | Session ID | Owns | Stopped while doing | Send this to resume |
|---|---|---|---|---|
| Blocks and engine | `dc35f5e3-2475-4513-aa9c-e3f57afab14d` | `forms/blocks.js`, `test/forms3.test.mjs`, `engine/story.js`, `engine/ink.js`, `cli/*` except `cli/cards.mjs`, `patterns/follow-one.js`, `fig.html`, new tour files | 13 min into `briefs/r4-tour.md`: the badge fix (Part 0) was in progress, the tour not started | `briefs/resume-blocks-tour.md` -> `out/tour-review/result4-tour.json` |
| Flow | `f6fd00ba-acd9-4918-93ad-f6180cdb396c` | `forms/flow.js`, `test/forms1.test.mjs`, `cards/flow.md`, `cli/cards.mjs`, flow recipes and examples, `engine/tiles-bio.js` | 9 min into `briefs/r3-flow-fix2.md` | `briefs/resume-flow-fix2.md` -> `out/blocks-review/result3-flow-fix2.json` |
| Chart spacing and general tiles | `197817dd-8cd9-452f-8a76-424c636b96e7` | `forms/scale.js`, `whole.js`, `table.js`, `tree.js`, `matrix.js`, `plot.js`, `patterns/one-driver.js`, `compare-two.js`, `break-it.js`, `worked-calc.js`, `test/patterns.test.mjs`, `engine/tiles-core.js`, `test/tiles-core.test.mjs`, `tools/room.mjs`, `test/room.test.mjs` (it added `nameGap` to `tools/lint.mjs` earlier, but that file is yours now) | 2 min into `briefs/r3-room-fix2.md` | `briefs/resume-room-fix2.md` -> `out/room-review/result3-room-fix2.json` |

The three resume commands, ready to run (each in the background, all three at once is fine):

```bash
bash tools/dev/run_worker.sh briefs/resume-blocks-tour.md dc35f5e3-2475-4513-aa9c-e3f57afab14d out/tour-review/result4-tour.json
```
```bash
bash tools/dev/run_worker.sh briefs/resume-flow-fix2.md f6fd00ba-acd9-4918-93ad-f6180cdb396c out/blocks-review/result3-flow-fix2.json
```
```bash
bash tools/dev/run_worker.sh briefs/resume-room-fix2.md 197817dd-8cd9-452f-8a76-424c636b96e7 out/room-review/result3-room-fix2.json
```

Rule for parallel work: two writers never touch the same file; every brief lists the worker's files; each
worker repairs only its own failures; you run the full sweep after all three return. Workers report their own
numbers: treat them as claims, look at the stills yourself, re-run suites yourself before saying "passes".
If a session ID is refused, start a fresh worker with the same brief plus `briefs/r3-*.md` for background.

Other models the owner named for later: Opus high = `--to claude --model opus --effort high`; Hydrogen high =
`--to agy --model gemini-4-hydrogen-high`; Astra 6.2 = `--to codex --model gpt-6.2-astra --effort high`;
Carbon = `--to agy --model gemini-4-carbon-high --effort high`.

## 3. State of the kit at the stop (my own run at 13:22, after stopping the workers)

```
forms1 57/58   FAIL flow: value-only stages become tally (1..32) or vessel (else) and print value once
forms2 59/59   forms3 70/70   story 32/32   patterns 29/29   recipes 163/163   tools 15/15   cli 13/13
tiles-core 8/8   tiles-bio 13/13   room 3/3
```
The one failure is the flow worker's half-finished edit. All six interrupted files pass a syntax check.
Run suites as `node test/<name>.test.mjs` (forms1/2/3, story, patterns, recipes, tools, cli) or
`node --test test/<name>.test.mjs` (tiles-core, tiles-bio, room).
NOT run by me since the last edits: any `bin/ink build`, the 40 golden frames, the pack, the installed skill.

What exists and is accepted (I looked at the stills):
- Picture tiles: registry `engine/tiles.js`; general pack `engine/tiles-core.js` (table, tally, curve,
  vessel, graph, doc, line, alias net); biology pack `engine/tiles-bio.js` (helix, strand, chain, cell).
  Loaded by `cli/kit.mjs`, `cli/bundle.mjs`, `fig.html`, and now `test/recipes.test.mjs`.
- `forms/blocks.js`: any tile as a block; `arrange` row / loop / hub (hub = mirrored side columns);
  recipe `law` (a non-science proof). Stills: `out/blocks-review/r3/`.
- `forms/flow.js`: every stage is a picture; ring is a 2.2:1 ellipse; long rows wrap. Same folder.
- Spacing pass on tables, trees, matrix, whole, plot, worked-calc; new check `nameGap` in `tools/lint.mjs`.
  Stills: `out/room-review/after/` and `after2/`; survey `out/room-review/room.tsv`.
- My engine edit: a line drawn with `{ strike: true }` is left out of the text-on-line check
  (`engine/ink.js`, search `strike`); the table tile passes it. `flow-snake` should now build: not re-run.
- `plugin/SKILL.md` (source of the skill, 91 lines): has the picture-tile rule, the relationship rule
  (chain row, cycle ring, hub, fork), the depth rule and the tour command. Not packed.

## 4. Open work, in order

1. Resume the three workers (section 2). What each brief asks:
   - `briefs/r4-tour.md`: Part 0 = only pictures with their own drawn frame (image, map, field, mask, grid,
     doc) may carry the badge on the frame; every other kind gets it outside the ink with 8 px air (the U-Net
     badge was still on the first bar in `out/blocks-review/r3/instanseg-night.png` as of my last look; the
     file was re-shot at 13:20, look again). Then the tour: one overview plus up to 4 stops, each stop an
     ordinary figure; camera moves the stage content, never the paper; part boxes come from a shared helper
     lifted out of `patterns/follow-one.js`; `ink init --tour`, `ink card tour`; proof recipes
     `autoencoder-tour` and `dogma-tour`; frames into `out/tour-review/`.
   - `briefs/r3-flow-fix2.md`: bigger gap between two rows than between a name and its picture; a short last
     row sits centred under the gaps of the row above (3 + 2 without a hole); badges of one row on one line;
     figure-level `"unit"` for auto counts.
   - `briefs/r3-room-fix2.md`: a scale shown in several states becomes ONE full-width axis with one arrow per
     state (see the crammed `out/room-review/after2/scale-line-one-driver.png`); break-it readout inset;
     tally units `dna` and `cell`; find out why the lint missed the dashed line through "37.5".
2. Review every returned still as a designer against the checklist in section 1. Make contact sheets with
   `python3 tools/dev/sheet.py <out.png> <columns> <img> <img> ...` (write the sheet to your scratchpad).
   Send faults back to the same session; do not accept a figure because its tests pass.
3. After the tally units exist: set `"unit": "dna"` in `recipes/pcr-doubling.json` (PCR copies are still
   blank discs). Add the tour card to `cli/cards.mjs` if the blocks worker says it needs a line there.
4. Full sweep by you: all suites; every example, recipe and pair in `kit.pairs.json` as still and html with
   fresh `INKPRESS_STATE_DIR` and `INKPRESS_LIBRARY` per build (`INK_ALL_FAILS=1` prints every failure);
   look at the shorter hero strip, then `node tools/golden.mjs record` (24 of 40 frames changed on purpose
   earlier; record only after looking); test a slot with `readout: null`; `node tools/index.mjs`;
   `node tools/pack.mjs` (fills `dist/inkpress/`, which is stale); build one figure through the installed
   skill link. Harness or skill-link changes: read `~/.agents/harness/START.md` first.
5. Check `plugin/SKILL.md` and `plugin/HOSTS.md` against the final tour field names; pack again.
6. Re-test promised to the owner: Opus high versus Hydrogen high, night plate, prompts ready in
   `out/trial2/opus/PROMPT.txt` and `out/trial2/hydrogen/PROMPT.txt` (InstanSeg plus the greenhouse effect,
   not forced to one figure). Compare cost (duration, tool calls) and quality side by side. The first trial
   is in `out/trial-instanseg/`. Run it only after the pack, so the workers use the new skill.
7. Final report to the owner in his closing format, with before and after sheets.

Status, 19 Nov evening (main thread): items 4, 5 and 6 done.
- All 18 suites pass. Every example, recipe and pair (106 specs) builds as still and html: 212 of 212 OK.
- Four html failures found by the sweep were old (they fail in the older snapshot too) and are fixed:
  the follow-one token is gone from figures whose arrows show the order (the owner's "red dots" rule;
  the focused part's highlight is the stop), and a scale threshold name that snaps under the pointer now
  pushes its neighbours aside (`forms/scale.js`).
- `engine/tour.js` no longer clips table bands (the table form does it); the matrix-multiply gate stays.
- Category shades `cat1`-`cat4` (owner approved): rose c1-c4 unchanged; the shades are used only to tell
  3-4 things of one kind apart (bases, beads, mask instances, table chips, a third vector or series).
  Rule in `DESIGN.md` section 3 and `cards/slot.md`.
- Golden re-recorded after looking (hero strip, density poster disc): 40 of 40 match.
- `pick`: two topic words anywhere in a recipe now make it lead, and in a sequence `parts` and `steps`
  match each other (models are asked as parts, the recipes were filed as steps). Recipes central-dogma,
  dogma-tour and instanseg got topic tags. Index and pack rebuilt; the installed link builds.
- Re-test (item 6), installed skill, night, html, InstanSeg + greenhouse; sheet `out/trial2/compare.png`.
  Opus high: success, claude-opus-5-5, 78 s, 5 calls; InstanSeg = the recipe overview only (no closer look,
  although the job asked how it works); greenhouse STOPPED twice on a kit bug. Hydrogen high: success,
  gemini-4-hydrogen-high, 133 s, 15 calls (it read 4 cards); InstanSeg tour with a stop on the MLP; greenhouse
  built on its second try after it hit the same bug. Call counts are the workers' own.
- Fixed from the re-test: (a) a `photon` stage in a flow row was a flat ray, so its name on the shared name
  line floated 114 px above it (labelFloat); it now fills the stage height (`forms/flow.js`). (b) A name that
  carries a measured number ("mild +15 C") slipped past the number check; the validator now fails it and
  says to use the value field (`engine/story.js`, test in `test/story.test.mjs`). (c) `plugin/SKILL.md`:
  a rung-1 recipe is the overview; a "how does X work" job still adds its closer look.
  After the fixes: 18 suites pass, golden 40/40, pack rebuilt, both specs re-built through the installed link.
- Blocks wrap (owner said yes): from 5 blocks, a row now wraps into the two-row loop when the blocks keep at
  least 95% of their single-row size (before: only when they grew 15%), so the drawing uses the box's height
  (slot rule 5). Only the autoencoder recipe changes. In the right-to-left row an encoder or decoder now
  faces its input end to the incoming arrow (picture swapped, sizes reversed) and a layered net reverses its
  layers; before, a decoder there read 784 -> 256. `forms/blocks.js`, `engine/detail-net.js`; new check in
  `test/forms3.test.mjs`. Sheet: `out/wrap-review/autoencoder-before-after.png`.

## 5. Design decisions already made (do not reopen without a reason)

- Layout is topic-neutral; pictures are tiles showing a shape of data; every part of a figure shows the SAME
  small example one step later.
- Arrangement follows the relationship: chain = row or loop, cycle = ring, one-to-many = hub, two results =
  fork. At most 6 pictured parts per figure; more means a second figure, never smaller parts.
- Names of a row on one baseline; never stagger, never rotate text, never go under the 34 px type floor;
  give room first. Proximity: a name is always nearer to its own picture than to anything else.
- Type may come down to the floor before a figure raises a "does not fit" issue.
- A tour is ordinary figures plus a camera; depth = number of stops (overview only; a stop per part that
  needs a closer look; stops as worked calculations when the user asks for the math).
- Subject tags are open (the recipes test allows civics, physics, chemistry, economics, history, general).

## 6. Things that look odd but are not mine to touch

- A process `antigravity acp` under "T3 Code (Nightly)" was running at the stop. It belongs to another app
  of the owner's, not to these workers. Leave it.
- Harness manifest rows from an earlier window are uncommitted (never asked for again).
