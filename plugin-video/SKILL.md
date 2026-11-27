---
name: ink-video
description: Narrated hand-drawn Riso teaching videos (3-9 min MP4 <= 19.8 MB + clean VTT) and synced offline L3+ interactive InkClassShell HTML from one canonical episode package. Use for "teaching video", "explainer video", "narrated lesson", "video series", or "/ink-video".
---

# Inkpress Video (`ink-video`)

Build calm Riso videos (`<= 19.8 MB` MP4, `captions.vtt`, `cues.json`) and synced offline 9-section interactive class HTML (`out/class.html`) from `episode.json` + `assets.js` + `toy.mjs` -> `numbers.json`. `ink` = `bin/ink` (shares `../ink/_kit`).

**Turn-1 Read Manifest (1 parallel batch; never re-search/re-read skill docs later):** `SKILL.md`, `TEACH-VIDEO.md`, `../ink-motion/SKILL.md` (optional `../ink/_kit/docs/ENGINE.md` only for custom `S.*` drawing).

## 0. Author Contract (`TEACH-VIDEO.md` owns full specs)

- **Voice & Pacing:** Warm friend-over-coffee talk to a tired listener, never clipped bullets; `30–65`-word beats, `[pause 0.7]` + `[pause breath]` (`1.7 s`), `calm-tutor` (`rate: 0.87`, `[112, 155]` WPM, `1.80`/`2.00 s` gaps); 5-Move beats (`TEACH-VIDEO.md` §1).
- **Terms:** Any term outside `ink learner show` `skip` (`knows >= 2`) is shown on a concrete toy quantity and unpacked in plain words before naming and formalizing (§1).
- **Proof & Motion:** Never hold a static table/card under causal/geometric claims; cut into the mechanism (`>= 1` `cutaway: true`). Drive motion strictly from `ctx`/`pState`, never invent timing props (`../ink-motion/SKILL.md`).
- **Attention & Space:** Clause `focus`/`spotlight` (`partId`, `partId:subKey`, `@tag`, `zoom`, `release: true`) lights every twin and dims siblings (§3). Fill safe area (`>= 55%`), grow type (`48 px` default), keep contrast passing (§3).

## 1. Eight-Step Workflow

1. **Read memory** (1 batch; read `~/.viz-os/learner.yaml` only via `ink learner show`, write `learner.yaml` only via `ink learner record`; series JSON via `ink series add`; media prefs: `~/.inkpress/profile.json`):
   ```bash
   ink learner show --topic "<topic>" --prereqs "<p1,p2,...>"   # skip / refresh / teach-from-zero, anchors, connections
   ink series show <slug> --compact   # includes visualsUsed.analogies
   ```
2. **Calibrate (1 brief message, 2–3 questions, wait):** Drop any the profile answers — (a) prior topics or mental models you know well? (b) familiar analogy world to compare to? (c) depth (`big-picture | working | full-maths`) & goal? Cold/non-interactive/`"just build"`: don't wait — unrated prereqs default to `knows: 0` (`teach-from-zero`), `working`, profile `anchors` or everyday objects, warm voice; record 1 line in `SPINE.md`.
3. **Shape × Style (`<= 3` new ideas/ep):** Shapes `build-by-hand` | `follow-the-data` | `ground-up`; Styles `trace-one` | `break-first` | `side-by-side` | `zoom` | `build-and-break`. Split `> 3` ideas into What/How/Why (`part >= 2` needs `reachBack` + `think: { reachBack: true }` in scenes 1–3):
   ```bash
   ink series plan <slug> --part <N> --phase What|How|Why --question "<Q>" --new-ideas "a,b,c"
   ```
4. **Scaffold, author (`TEACH-VIDEO.md` first) & draft lint:**
   ```bash
   ink video init <slug> [--part 1] [--shape ...] [--style ...] [--out <ep>]
   # Author SPINE.md (Shot-Craft), toy.mjs -> numbers.json, [facts.json], assets.js, episode.json
   ink video lint <ep> --draft   # prints pre-TTS estDurSec + per-beat estimates; trim before Kokoro
   ```
5. **STOP 1 — Single-Pass Outline + Draft Stills (WAIT):**
   ```bash
   ink video verify <ep> --draft [--look plate|poster] [--pal rose|night]
   ```
   1 `stage.html`, 1 Chrome boot (static+visual lint + beat `mid`/`end` stills + `out/stills/contact-sheet.png`). Share Shape × Style, scene leads, cutaway(s), `contact-sheet.png`, Scene 1 + hardest stills.
6. **Narrate (`calm-tutor`, `0.87×`):** `ink video narrate <ep>`
7. **STOP 2 — Voiced ~1-Min Clip (WAIT):**
   ```bash
   ink video build <ep> --format clip --first 1   # run synchronously or single async wait; NEVER timer-poll
   ```
   Verify `0.87×` cadence/pauses, back-and-forth cuts, and cutaway timing on `out/clip.mp4`.
8. **Verify, Gate 6, Build All & Record** (`--confirm-knows` only after user confirmation):
   ```bash
   ink video verify <ep> [--look plate|poster] [--pal rose|night]
   ink video audit <ep> --check-gate6   # fresh-eyes <ep>/audit-gate6.json (schemaVersion: 2, PASS)
   ink video build <ep> --format all    # out/episode.mp4 <= 19.8 MB, captions.vtt, offline out/class.html (no timer-poll)
   ink series add <slug> --part <N> --phase What|How|Why --question "<Q>" --path <ep>/episode.json --video-path <ep>/out/episode.mp4 --class-path <ep>/out/class.html --concepts "<c1,c2>" --rule-sentence "<rule>" --analogy "<new idea ~ known idea>"
   ink learner record --topic "<slug>" --note "<summary>" --skill ink-video
   ```

## 2. Sibling Skills

- Single figure, diagram, slide, or `<= 4`-stop tour -> `ink` (`ink init` / `ink build`)
- Short 20–60 s clip or `Ink.motion`/`Ink.fx` primitives -> `ink-motion` (`../ink-motion/SKILL.md`)
- Interactive tensor/matrix stepper -> `ink-lesson`
- Standalone voiceover, 2-speaker dialogue, Riso audio card, or MP4 mux -> `ink-audio`
