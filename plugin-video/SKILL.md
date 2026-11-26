---
name: ink-video
description: Narrated hand-drawn Riso teaching videos (3-9 min MP4 <= 19.8 MB + clean VTT) and synced offline L3+ interactive InkClassShell HTML from one canonical episode package. Use for "teaching video", "explainer video", "narrated lesson", "video series", or "/ink-video".
---

# Inkpress Video (`ink-video`)

Build calm Riso videos (`<= 19.8 MB` MP4, `captions.vtt`, `cues.json`) and synced offline 9-section L3+ `InkClassShell` HTML (`out/class.html`) from `episode.json` + `assets.js` + `toy.mjs` -> `numbers.json`. `ink` = `bin/ink` (shares `../ink/_kit`).

**Golden Rule:** Minimal stage text never means minimal information — earn every frame with crisp registered (`S.g({ reg: true })`) data/anatomy, active back-and-forth visual proofs, micro-mechanism cutaways, and sequential cues, never bare shapes, parked slides, or collages.

**Read `TEACH-VIDEO.md` first** — single source for voice, cutaways, timing/pacing contract, schema, lint, and Gate 6 (reusable `Ink.motion`/`Ink.fx` API: `plugin-motion/SKILL.md`).

## 0. Author Contract (Quick Reference)

- **Voice, Beats & Pacing:** Warm "friend-over-coffee" voice (never clipped bullets); keep + unpack real terms; `30–65` word beats, `[pause 0.7]`, `calm-tutor` (`rate: 0.92`, `[120, 162]` WPM, `1.50 s` gaps); **5-Move Beat Structure**. Transitions: `replace`/`solo` `~1.70–1.80 s`, `cutaway` `~0.90 s`, `reveal` `0.40 s`. Hard dwell: `<= 2` transitions/beat; state `>= 1.5 s` (target `>= 2.2–2.5 s`, enters `< voiceEnd`, `holds.postSec >= 0.8 s`); formula `>= 4.0 s` (target `>= 4.5 s`, no mid-beat multi-overwrite).
- **Motion & Timing (`assets.js`):** Drive continuous motion from `ctx` (`beatP`, `speechP`, `clauseP`, `sub`, `subSpeech`, `motion`) or `pState` (`prog`, `age`, `enteredAt`, `nextRetireAt`) — **NEVER invent timing props**; use `ctx.motion` / `Ink.cue(['fx', id, ...])` (`plugin-motion/SKILL.md`).
- **BINGO & Cutaways:** Never park on a static table/card during causal/spatial/geometric/comparative claims — prove via active cuts (`kind: "contrast"` / `"cutaway"`). Never teleport Input -> Output (`>= 1` `cutaway: true`).
- **Provenance & 4 Angles:** Context-First Scene 1, zero spoilers -> symbolic recipe before plugged numbers + operand `provenance` subCues (waived `prereqKnows >= 2`). Cover **Logical, Mathematical, Visual, Geometrical**.
- **Stage Choices:** Solo-hero; sequence via `solo`/`retire`/`replace`/`dockChip` (`<= 2` panels, no lingering dimmed); **nothing behind text** (invisible `S.plotBox`, bare `L3` labels, `4A` `c2` strike above digits, `5A+` camera, `\dfrac` only). Focus is engine-automatic via `live: 1` at `1.0×` scale (zero expansion/containers): Rose prints flipped duotone (no glow), Night adds soft theme glow (siblings dim `0.38`/`0.42`). Defaults handle pastel ground, 4B pen, crayon fills, type, DSP (`DESIGN.md`/`ENGINE.md`).

## 1. Eight-Step Workflow

1. **Read memory** (1 batch; never edit `~/.viz-os/learner.yaml` — prefs live in `~/.inkpress/profile.json`):
   ```bash
   ink learner show --topic "<topic>" --prereqs "<p1,p2,p3,...>"
   ink series show <slug>
   ```
2. **Ask once (1 concise message, wait):** Unrated prereqs (`knows < 2`), depth (`big-picture | working | full-maths`), effort (`light | medium | hard`). Skip on `"just build"` (state 1-line assumptions).
3. **Shape × Style (`<= 3` new ideas/ep):** Shapes `build-by-hand` | `follow-the-data` | `ground-up`; Styles `trace-one` | `break-first` | `side-by-side` | `zoom` | `build-and-break`. Split `> 3` ideas into What/How/Why (`part >= 2` needs `reachBack` + `think: { reachBack: true }` in scenes 1–3):
   ```bash
   ink series plan <slug> --part <N> --phase What|How|Why --question "<Q>" --new-ideas "a,b,c"
   ```
4. **Scaffold, author (`TEACH-VIDEO.md` first) & pre-check:**
   ```bash
   ink video init <slug> [--part 1] [--shape ...] [--style ...] [--out <ep>]
   # Author SPINE.md (Shot-Craft), toy.mjs -> numbers.json, [facts.json], assets.js, episode.json
   ink video lint <ep> --draft
   ```
5. **STOP 1 — Outline + Draft Stills (WAIT):**
   ```bash
   ink video build <ep> --format stills --draft
   ```
   Share Shape × Style, scene leads, cutaway(s), `out/stills/contact-sheet.png`, Scene 1 + hardest stills.
6. **Narrate (`calm-tutor`):** `ink video narrate <ep>`
7. **STOP 2 — Voiced ~1-Min Clip (WAIT):**
   ```bash
   ink video build <ep> --format clip --first 1
   ```
   Verify `0.92×` cadence/pauses, back-and-forth cuts, and cutaway timing on `out/clip.mp4`.
8. **Finish, Lint, Gate 6, Build All & Record** (`--confirm-knows` only after user confirmation):
   ```bash
   ink video lint <ep> --visual
   ink video audit <ep> --check-gate6   # fresh-eyes <ep>/audit-gate6.json (schemaVersion: 2, PASS)
   ink video build <ep> --format all    # out/episode.mp4 <= 19.8 MB, captions.vtt, offline out/class.html
   ink series add <slug> --part <N> --phase What|How|Why --question "<Q>" --path <ep>/episode.json --video-path <ep>/out/episode.mp4 --class-path <ep>/out/class.html --concepts "<c1,c2>" --rule-sentence "<rule>"
   ink learner record --topic "<slug>" --note "<summary>" --skill ink-video
   ```

## 2. Sibling Skills

- Single figure, diagram, slide, or `<= 4`-stop tour -> `ink` (`ink init` / `ink build`)
- Short 20–60 s clip or `Ink.motion`/`Ink.fx` primitives -> `ink-motion`
- Interactive tensor/matrix stepper -> `ink-lesson`
- Standalone voiceover, 2-speaker dialogue, Riso audio card, or MP4 mux -> `ink-audio`
