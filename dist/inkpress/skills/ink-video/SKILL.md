---
name: ink-video
description: Narrated hand-drawn Riso teaching videos (3-9 min MP4 <= 19.8 MB + clean VTT) and synced offline L3+ interactive InkClassShell HTML from one canonical episode package. Use for "teaching video", "explainer video", "narrated lesson", "video series", or "/ink-video".
---

# Inkpress Video (`ink-video`)

MP4 (`<= 19.8 MB`), `captions.vtt` and offline `out/class.html` from `episode.json` + `assets.js` + `toy.mjs` -> `numbers.json`. `ink` = `bin/ink` (shares `../ink/_kit`).

**First read (1 parallel batch, never re-read):** `SKILL.md` + `TEACH-VIDEO.md`. `../ink/_kit/docs/ENGINE.md` only when a lint fix message points there.

## 0. Author Contract

- **Think first:** Teaching Brief (6 lines) + 5 yes/no checks top `SPINE.md` before any JSON or code.
- **Voice:** a warm friend in connected sentences, never fragments: point, name, explain, `[pause point]` (`1.3 s`), move.
- **Attention:** one thing lit per sentence; one key = one place (`spotOnePlace`). Several targets go in speech order and light one at a time (`>= 1.5 s` slots); together only if each was met alone earlier in the scene, or declared `twins`.
- **Camera:** shots `center`/`lean`/`walk`/`back`/`cut`; parts small enough to zoom (`>= 1.08×`).
- **Pictures:** draw the everyday picture in `assets.js` (`S.path`, crayon, `ctx.spot`); props are a starter kit; no outside SVG/images.
- **Wrong answers:** `S.*` `rejected: 1` (+ `rejectNote`) or subCue `rejected: ["part"]` = margin bracket; never strikes or X marks.

## 1. Workflow

1. **Read memory** (`learner.yaml` only via `ink learner show/record`, series only via `ink series add`; prefs `~/.inkpress/profile.json`):
   ```bash
   ink learner show --topic "<topic>" --prereqs "<p1,p2,...>"
   ink series show <slug> --compact   # includes visualsUsed.analogies
   ```
2. **Calibrate (1 message, 2-3 questions, wait):** known topics? a familiar world to compare to? depth (`big-picture | working | full-maths`), goal? Skip what the profile answers. Cold or `"just build"`: don't wait; `knows: 0`, `working`, everyday objects; note it in `SPINE.md`.
3. **Teaching Brief:** scaffold, then fill the Brief + 5 checks first:
   ```bash
   ink video init <slug> [--part 1] [--shape ...] [--style ...] [--out <ep>]
   ```
4. **Shape × Style (`<= 3` new ideas/ep):** `build-by-hand`|`follow-the-data`|`ground-up` × `trace-one`|`break-first`|`side-by-side`|`zoom`|`build-and-break`. More ideas -> What/How/Why (`part >= 2`: `reachBack` + `think: { reachBack: true }` in scenes 1-3):
   ```bash
   ink series plan <slug> --part <N> --phase What|How|Why --question "<Q>" --new-ideas "a,b,c"
   ```
5. **Author + draft lint:** `toy.mjs`, [`facts.json`], `assets.js` (custom picture first), `episode.json`.
   ```bash
   ink video lint <ep> --draft   # estDurSec per beat; trim before narrating
   ```
6. **STOP 1 (WAIT):** `ink video verify <ep> --draft [--look plate|poster] [--pal rose|night]`. Share the Brief + checks, Shape × Style, scene leads, `out/stills/contact-sheet.png`, Scene 1 + hardest still.
7. **Narrate:** `ink video narrate <ep>` (`calm-tutor`, `0.87×`).
8. **STOP 2 (WAIT):** `ink video build <ep> --format clip --first 1` (synchronous; never timer-poll). Check flow, point-pauses, camera on `out/clip.mp4`.
9. **Verify, Gate 6, build, record** (`--confirm-knows` only after user confirms):
   ```bash
   ink video verify <ep> [--look plate|poster] [--pal rose|night]
   ink video audit <ep> --check-gate6   # fresh-eyes audit-gate6.json, PASS
   ink video build <ep> --format all
   ink series add <slug> --part <N> --phase What|How|Why --question "<Q>" --path <ep>/episode.json --video-path <ep>/out/episode.mp4 --class-path <ep>/out/class.html --concepts "<c1,c2>" --rule-sentence "<rule>" --analogy "<new idea ~ known idea>"
   ink learner record --topic "<slug>" --note "<summary>" --skill ink-video
   ```

## 2. Sibling Skills

Figure, slide or `<= 4`-stop tour -> `ink`; 20-60 s clip or full `Ink.motion`/`Ink.fx` API -> `ink-motion`; tensor stepper -> `ink-lesson`; voiceover, dialogue or MP4 mux -> `ink-audio`.
