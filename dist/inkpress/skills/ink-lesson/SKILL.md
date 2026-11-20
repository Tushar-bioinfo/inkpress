---
name: ink-lesson
description: Interactive and motion lessons built on Inkpress: step-by-step arithmetic, zoom from architecture to one unit, live knobs, and think stops. Use for "teach me X visually", "lesson on X", "show how X works step by step", "interactive lesson", "motion lesson", or "zoom into X".
---

# Inkpress Lesson

You author one lesson spec (raw toy inputs, named objects, beats). Never write derived numbers, coordinates,
colours, timings, or raw HTML/SVG: the kit computes and checks them. `ink` = `bin/ink` inside this skill folder.
For motion-first work (animated calculations, zooms, or single motion shots), use the `ink-motion` skill.

## 0. Read profile + series memory

Run in one call before asking anything:
```bash
ink lesson profile --topic "<topic>"
ink lesson series show <slug>   # only when continuing or expanding a multi-part topic
```
Reads `$VIZOS_HOME/learner.yaml` or `~/.viz-os/learner.yaml` read-only. Never edit `learner.yaml` directly.

## 1. Probe (once, <= 3 questions, then wait)

Send ONE message with only the questions the profile and user prompt left open, then stop for the answer.
If the user says `"just build"`, skip the probe and state your assumptions in one line.
1. **Prerequisites:** list 3–5 topic prerequisites (`knows >= 2` already omitted) — which do you already know?
2. **Depth:** `a) big-picture` (overview + 1 close-up)  `b) working` (default: 1 toy by hand)  `c) full-maths` (What / How / Why series)
3. **Output:** `a) stepper` (default: interactive HTML, `--format page`)  `b) motion` (autoplay HTML `--format play`, or MP4 `--format video`)  `c) both`

## 2. Spine + toy

Read `TEACH.md` once. Choose ONE small toy (3–6 items, matrices `<= 4x4`, a turn where a sign or decision flips)
from the learner's `anchors` that runs through every beat. Write one plan line:

`PLAN: slug=<slug> | depth=<d> | output=<o> | beats=<n> | toy=<desc> | calls<=8`

If the topic needs > 3 new ideas or > 10 beats, split into a What / How / Why series, show each part's question,
and wait for OK before writing part 1. Reuse the series toy and reach back to saved `blocks` in part 2+.

## 3. Write the lesson

Read `lesson/README.md` once. Take parts, not whole scenes (see `lesson/README.md`, "Compose from parts"). Write ONE spec file (`lessons/<slug>.js` per `lesson/README.md`) with:
- raw toy `data` inputs only (zero derived outputs, products, sums, or shapes);
- persistent object `id`s keeping identity colours (`x c1`, `W c4`, `b c2`, `h c3`, `z ink`);
- 1 idea per beat, `<= 3` visual groups, `<= 8-word` stage question `q`, `<= 14-word` off-stage `say` line;
- think stops every 4–6 beats, at least one `<= 2`-knob `what-if` beat, and a `limits` beat before `next`.

## 4. Lint, build, look once, fix once

```bash
ink lesson lint lessons/<slug>.js
ink lesson build lessons/<slug>.js --format still --out out/<slug>/shots   # review frames + sheet.png
ink lesson build lessons/<slug>.js --format page --out out/<slug>           # stepper; add --format play or video for motion
```
Open `out/<slug>/shots/sheet.png` **once**: check type legibility, shape chips, partial-product flow, and the flip. Fix once
and rebuild once; on a second `FAIL` or `STOP`, stop and give the user that line.

## 5. Record to series memory

```bash
ink lesson series add <slug> --part <N> --question "<opening question>" --path lessons/<slug>.js --concepts "<c1,c2>" --toy "<toy>" --block "<concept>=<beat>"
ink lesson series loop <slug> "<next question>"
```
Safe to run twice. If `series add` prints a `memory.py` hint, run it only if updating shared history; never raise `knows` without learner confirmation.

## Token rules

- Plan once; read ONLY `TEACH.md` (step 2) and `lesson/README.md` (step 3).
- Never open `engine/`, `forms/`, `patterns/`, or single-figure cards.
- Max **8 tool calls** per lesson; chain independent CLI calls; no helper scripts.
- Reply in `<= 5` lines: output path, toy + depth used, check status, and next question.
