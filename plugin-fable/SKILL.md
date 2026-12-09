---
name: fable-video
description: Makes a narrated teaching video on any topic in the Overprint look (two inks on paper). One picture per scene stays still while a light walks over it part by part and a calm voice builds the idea by hand, then ties each piece to its textbook term and its symbol. Use for "teaching video", "explainer video", "narrated lesson", "make a video explaining X", or "/fable-video".
---

# fable-video

**Output**, in `out/<id>/`: `<id>.mp4` (1920 x 1080, voiced), `<id>.srt`, `script.md`, `proof.png` (8 motion frames).
`fable` = `bin/fable` in this skill's folder (full path in every shell call); run from cwd or `--dir <project>`; film = `films/<id>.js`.
**Read once:** this file + `AUTHOR.md` in one batch; never open `kit/` source. Read `ADV.md` only when asked for `adv` (close detail, real motion, cause where it lives; plots stay plain).

## Ask, profile & series
- **Cold run / one-shot / "just build":** ask nothing; never read `~/.fable/` unless `--profile <path>` is passed. Viewer = beginner (`knows = 0`), 1 film: narrow scope and build every small piece, object feature, and formula ingredient from scratch.
- **Interactive:** run `fable profile show` (`~/.fable/learner.json`, `$FABLE_HOME`, or `--profile <path>`; `fable profile import-vizos` reads `~/.viz-os/learner.yaml` read-only). Ask <= 3 crisp lettered questions for unknowns only: (a) prior rungs, (b) toy/anchor and which parts of the object or data are already known, (c) 1 film vs 2–4 part series (`75..600 s`/ep; add `study` depth if asked). Match depth to profile (`AUTHOR.md` §2): `knows = 0`/missing = build every small piece visually from scratch (split into a series past ~8 min); `knows = 1` = 2–3 calm rebuild beats; `knows >= 2` = 1-beat visual recall; answer listed `confusions` on screen.
- **Series (2–4 episodes advised; `series init` accepts 1–6):** `fable series init <slug> --topic "..." --parts "Q1|Q2|Q3"`, `fable series show <slug>`, shared toy/hero in `series/<slug>-shared.js`, `Fable.film({ series, part, use })`; log done parts with `fable series record`.

## Workflow
1. **Tools.** `fable doctor`. Chrome, ffmpeg or voice missing: report that line and stop.
2. **Brief.** Top comment of `films/<id>.js` using every brief key in `AUTHOR.md` §2 (including `matters:`); init/show series if multi-part.
3. **Beat sheet.** Same file, stub scenes + computed numbers. `fable plan <id>` (add `--profile <path>` only if active); finish story and bridges here.
4. **Scenes.** Fill `draw(S, c)`. The pink cue follows `focus` on its own; `cue: false` turns it off (`AUTHOR.md` §3).
5. **Check.** `fable check <id>` (`--only a,b` after edits) → read `out/<id>/sheet-N.png` (24 stills/page). Fix `FAIL`s; judge `WARN`s against the sheet.
6. **Motion.** `fable strip <id> --moving` (one Chrome → `out/<id>/strip-moving.png`, or `a,b.2,c` → `strip-multi.png`). Inspect once: mover large and lit, trace left, no text/line hit, matches voice.
7. **Critic gate.** Run `fable-critic` on `out/<id>/script.md`, `sheet-*.png` and `strip-moving.png` before building. Fix every `major` finding (K1–K7, including `matters:`) and re-check once.
8. **Build.** `fable build <id>` (background or max timeout; rerun safe via cached voice; refuses on `FAIL`; `--cloud` only if user asks — paid).
9. **Proof.** Read `out/<id>/proof.png` once. Fix real defects only, rebuild once.
10. **Wrap (optional).** `fable series record` if series. Tag genuinely domain-free helpers (geometry/layout/motion/solvers — never domain silhouettes/templates) with `/* @harvest <name>: <contract> */` and run `fable harvest <id>` (stages into `atelier/harvest/`, never `plugin-fable/`). Log unseen kit/lint/doc/motion/build friction via `fable note --kind <kit|lint|doc|motion|build> --ref <rule|api> --at <film:shot.beat> --text "<obs & fix>"`.
11. **Report.**

## Spend
About 20–25 tool calls, 7–10 images: doctor 1, write 1, plan 2, edits 4–6, check 2–3, sheets 4–6, `strip --moving` 1 call + 1 sheet, critic 1, build 1, proof 1. Sheets before `still`. Write `films/<id>.js` (plus `series/` or `atelier/` only via CLI).

## Stop
- Command exits 2 twice on the same cause: report that line and stop.
- Beat still fails after 3 check rounds: do not build; report failing lines.
- `fable build` fails: report its line. Never edit `kit/` to make a run pass.

## Report (<= 10 lines)
- Paths: MP4, `.srt`, `script.md`, `proof.png`, `strip-moving.png` (if any), `films/<id>.js`.
- Seconds & MB (`build`), `check:` totals, shots & beats, `time:`, terms taught, `matters:` job shown, any `allow` + why.
- Not checked: MP4 beyond proof frames, voice by ear.
