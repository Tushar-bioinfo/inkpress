---
name: ink-lesson
description: Interactive and motion lessons built on Inkpress: step-by-step arithmetic, zoom from architecture to one unit, live knobs, and think stops. Use for "teach me X visually", "lesson on X", "show how X works step by step", "interactive lesson", "motion lesson", or "zoom into X".
---

# Inkpress Lesson

Author ONE v8 film spec (`lessons/<slug>.js` calling `Ink.lesson({...})`). Never type derived numbers, coordinates, colours, timings, or raw HTML/SVG: `lmath` and the runtime compute and check them. `ink` = `bin/ink` inside this skill folder. For motion-only clips, use `ink-motion`.

## 0. Read profile + series memory

Run in one call before asking anything:
```bash
ink lesson profile --topic "<topic>"
ink lesson series show <slug>   # when continuing a multi-part topic
```
Reads `learner.yaml` read-only (`$VIZOS_HOME` or `~/.viz-os`); never edit `learner.yaml` directly.

## 1. Probe (once, <= 3 questions, then wait)

Ask ONLY what the prompt + profile left open, then stop (if `"just build"`, skip probe and state assumptions in 1 line):
1. **Prerequisites:** list 3-5 topic prerequisites (`knows >= 2` already omitted) — which do you already know?
2. **Depth:** `a) big-picture` (overview + 1 close-up) | `b) working` (default: 1 toy by hand) | `c) full-maths` (What / How / Why series)
3. **Output:** `a) stepper` (default: interactive `--format page`) | `b) motion` (`--format play` or `--format video`) | `c) both`

## 2. Spine + scaffold

Read `TEACH.md` once. Pick ONE small toy from `anchors` (vectors `<= 6`, matrices `<= 4x4`, visible sign/decision flip) and write one plan line:
`PLAN: slug=<slug> | depth=<d> | output=<o> | beats=<n> | toy=<desc> | calls<=8`

If > 3 new ideas or > 10 beats, split into a What / How / Why series and confirm questions before Part 1. Scaffold a clean v8 starter instead of writing boilerplate:
```bash
ink catalog --scaffold film --name <slug> --ops <fn1,fn2,...> --out lessons/<slug>.js --compact
```
For exact shot/op syntax, run `ink catalog --list cuts --compact` / `--list fx --compact` or consult `lesson/README.md` (single authoritative v8 schema). Never use retired v2 keys (`layout`, `show`, `rows`, `rowRole`, `dotUnroll`, `addBias`, `fanOut`).

## 3. Pre-check, build, look once

```bash
ink catalog --budget-check lessons/<slug>.js --compact && ink lesson lint lessons/<slug>.js --strict-v8
ink lesson build lessons/<slug>.js --format still --out out/<slug>/shots
ink lesson build lessons/<slug>.js --format page --out out/<slug>   # add --format play or video if motion requested
```
Open `out/<slug>/shots/sheet.png` **once** (type legibility, shape chips, partial-product flow, sign/decision flip). Fix once and rebuild once; on a second `FAIL`/`STOP`, hand back that line.

## 4. Record to series memory

```bash
ink lesson series add <slug> --part <N> --question "<opening question>" --path lessons/<slug>.js --concepts "<c1,c2>" --toy "<toy>" --block "<concept>=<beat>"
ink lesson series loop <slug> "<next question>"   # add --close to close a resolved loop
```
Never run `memory.py` unless updating shared history; never raise `knows` without learner confirmation.

## Token rules

- Max **8 tool calls** per lesson; use `ink catalog --compact` instead of opening `engine/`, `forms/`, `patterns/`, or single-figure cards.
- Reply in `<= 5` lines: output path, toy + depth, check status, and next question.
