---
name: ink-lesson
description: Interactive and motion lessons built on Inkpress: step-by-step arithmetic, zoom from architecture to one unit, live knobs, and think stops. Use for "teach me X visually", "lesson on X", "show how X works step by step", "interactive lesson", "motion lesson", or "zoom into X".
---

# Inkpress Lesson

Author ONE v8 film spec (`lessons/<slug>.js` calling `Ink.lesson({...})`). Never type derived numbers, coordinates, colours, timings, or raw HTML/SVG: `lmath` and the runtime compute and check them. `ink` = `bin/ink` inside this skill folder. For motion-only clips, use `ink-motion`; for full narrated storytelling teaching videos + synced 9-section L3+ `InkClassShell` HTML from one canonical `episode.json`, use `ink-video` (`ink video`).

## 0. Read profile + series memory

Run in one call before asking anything:
```bash
ink learner show --topic "<topic>" --prereqs "p1,p2,p3"
ink series show <slug>   # when continuing a multi-part topic
```
Reads `~/.viz-os/learner.yaml` safely (`voice` stays `short|full` only; media prefs live in `~/.inkpress/profile.json`); `ink lesson profile` and `ink lesson series` remain backward-compatible aliases. Never hand-edit `learner.yaml`.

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
Run `ink catalog --list cuts|comps|cues|fx --compact` or `lesson/README.md`. Follow `STORY_PLAN` (1 focal idea/beat, 5-year-old clarity), `title` `null`/`hold: 'solo'`, nothing behind text/digits (no halftone dots, patches, or capsules), no retired v2 keys (`layout`, `show`, `rows`, `rowRole`, `dotUnroll`, `addBias`, `fanOut`).

## 3. Pre-check, build, look once

```bash
ink catalog --budget-check lessons/<slug>.js --compact && ink lesson lint lessons/<slug>.js --strict-v8
ink lesson build lessons/<slug>.js --format still --out out/<slug>/shots
ink lesson build lessons/<slug>.js --format class --out out/<slug>-class.html   # or --format page, play, video (sliders use knobs)
```
Open `out/<slug>/shots/sheet.png` **once** (type legibility, shape chips, partial-product flow, sign/decision flip). Fix once and rebuild once; on a second `FAIL`/`STOP`, hand back that line.

## 4. Visual & shell rules (v3 locked; `DESIGN.md` §§11–14, `ENGINE.md`)

- **Two modes:** **Class Shell** (`engine/class-shell.js` + `.css`): pinned figure + boxless slider rows + `Back / dots / Next` bar on the left, one 19 px reading column on the right, 20 px 70/30 drag divider (L3+ notebook layouts, zero `16:9` stretching); the reading line sets the step; think stops mask `?` until answered; notes close in "Keep this". **Step-player** (`lesson.html`): `#say` / `#bar`, `t` / `h` / `n` toggles. Shell chrome uses cream paper (`PAL.paper` / `PAL.paper2`, never bright white), keyed symbol colours, and padded cream equation cards.
- **Plate, pens & type (v3):** Oil-pastel plate (`pi = 0.42`, no calm band) with crayon-pen frame and **nothing behind text** (`S.plotBox` is invisible; zero wireframe text boxes; real tables/cards/bars stay drawn). Default **4B crayon pen** + `fill: 'crayon'` (`pen: 'felt'` opt-in only; Night large non-wash fills dimmed `0.5×` / `0.72` op), `RisoPens.cell()` small bodies, `S1` crayon Space Mono 700 + automatic KaTeX Greek islands (`44–56 px`, default `48`), `1B + C1-0` KaTeX (`60–72 px` beside tables/plots), pencilized Shantell Sans 600 hand notes (`36–46 px`), optical centering.
- **Math:** Stacked fractions only. Every `tex` / `sym` / `rowTex` field uses `\frac` / `\dfrac`; `ink lesson lint` fails `a / b` (a stage operator item `'/'` is fine).
- **Focus, labels & engine:** Focus: `live: 1`. Rose keeps every colour and prints the focused notation in the scene's next focus palette; Night glows it (auto `1.0×`, `P1`-`P4`, breathing, slow fade `0.20`/`0.42`, structure solid, no blur/rings). Bare `L3` labels (4B leader, `28 px` clear, no capsules); cuts `Ink.lessonCutFrame`; thinks `Ink.fx.qMark` (`bubble`/`pause` `0.80`, dim `0.30`). Comps (`attentionScores`, `attentionMap`, `convWindow`, `bayesPopulation`, `rocLinked`) take `parts` + labels.

## 5. Record to series & learner memory

```bash
ink series plan <slug> --part <N> --phase What|How|Why --question "<Q>" --new-ideas "<i1,i2>"
ink series add <slug> --part <N> --phase What|How|Why --question "<opening question>" --path lessons/<slug>.js --concepts "<c1,c2>" --toy "<toy>" --block "<concept>=<beat>"
ink series loop <slug> "<next question>"   # add --close to close a resolved loop
ink learner record --topic "<slug>" --note "<summary>" --skill ink-lesson
```
Never raise `knows` without learner confirmation (only pass `--confirm-knows concept=level` after confirmation).

## Token rules

- Max **8 tool calls** per lesson; use `ink catalog --compact` instead of opening `engine/`, `forms/`, `patterns/`, or single-figure cards.
- Add `--audio` to `ink lesson build` (supports `--preset calm-tutor|standard-clip`, `beats[*].narration`, and inline `[pause Xs]`; `InkClassShell` plays per-move Listen clips natively with no duplicate floating voice bar).
- Reply in `<= 5` lines: output path, toy + depth, check status, and next question.

## Runtime Signatures

Lesson specs are data: the lesson engine takes no author draw callbacks.
- `drawMarker(S, st)`: `opts.drawMarker` of `Ink.motion.drawStepPath(S, waypoints, p, opts)` / `Ink.motion.drawRollAlong(S, curveOrPts, p, opts)`; replaces the bead. `st`: `x`, `y` (roll adds `dx`, `dy`, `angle`). Only for hand-written sheet code, e.g. `Ink.motion.drawRollAlong(S, pts, 0.5, { drawMarker: (S, st) => S.dot(st.x, st.y, 12, { c: 'c2' }) });`
- `strikeBox`, `autoGlow`: video `assets.js` part fields only; no lesson use.
- `ctx.beat`: lesson-engine internal (`les.beats[k]`: `k`, `t0`, `steps`, `at`); authors never read it.
