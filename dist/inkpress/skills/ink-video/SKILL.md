---
name: ink-video
description: Narrated hand-drawn Riso teaching videos (3-9 min MP4 <= 19.8 MB + clean VTT) and synced offline L3+ interactive InkClassShell HTML from one canonical episode package. Use for "teaching video", "explainer video", "narrated lesson", "video series", or "/ink-video".
---

# Inkpress Video (`ink-video`)

Build calm Riso teaching videos (`<= 19.8 MB` MP4, clean `captions.vtt`, `cues.json`) and synced offline 9-section L3+ `InkClassShell` HTML (`out/class.html`) from one canonical package (`episode.json` + `assets.js` + `toy.mjs` -> `numbers.json`). `ink` = `bin/ink` here (shares `../ink/_kit`).

**Golden Rule:** Minimal stage text never means minimal information — earn every frame with crisp registered (`S.g({ reg: true })`) data/anatomy, active back-and-forth visual proofs, micro-mechanism cutaways, and sequential cues, never bare shapes, parked slides, or collages.

**Read `TEACH-VIDEO.md` once before authoring** — it is the single source for voice & visual-proof rules, Bad-vs-Good & cross-domain cutaway anchors, stage/camera choices, `episode.json` schema, lint rules, and Gate 6.

## 0. Author Contract (Quick Reference)

- **Voice & Beats:** Warm "friend-over-coffee" voice for a half-tired listener (never clipped bullets); keep real technical terms and unpack generously; `30–65` word beats, `[pause 0.7]`, `calm-tutor` (`rate: 0.92`, `[120, 162]` WPM, `1.50 s` gaps); follow the **5-Move Beat Structure** in `TEACH-VIDEO.md`.
- **BINGO Rule & Cutaways:** Never park on a static table/card during causal, spatial, geometric, or comparative claims — show motion via active cuts (`kind: "contrast"` / `kind: "cutaway"`). Never teleport Input -> Output: include `>= 1` native micro-mechanism cutaway (`cutaway: true`).
- **Provenance & 4 Angles:** Context-First Scene 1, zero spoilers -> symbolic recipe before plugged numbers + operand `provenance` subCues (waived if `prereqKnows >= 2`). Cover **Logical, Mathematical, Visual, Geometrical** (`meta.angles` or beat `angles[]`).
- **Stage Choices:** Solo-hero freedom; sequence via `solo` / `retire` / `replace` / `dockChip` (`<= 2` active panels, no lingering dimmed panels); **nothing behind text** (invisible `S.plotBox`, bare `L3` labels, `F4-C` focus, `4A` `c2` strike above digits, `5A+` camera, `\dfrac` only). Engine defaults handle pastel ground, 4B pen, crayon fills, typography, and audio DSP (`DESIGN.md` / `ENGINE.md`).

## 1. Eight-Step Workflow

1. **Read memory** (1 batch before asking):
   ```bash
   ink learner show --topic "<topic>" --prereqs "<p1,p2,p3,...>"
   ink series show <slug>
   ```
   Never hand-edit `~/.viz-os/learner.yaml` (media prefs live in `~/.inkpress/profile.json`).
2. **Ask once (max 1 concise message, wait):** Ask ONLY unrated prerequisites (skip `knows >= 2`), depth (`big-picture | working | full-maths`), and effort (`light | medium | hard`). Skip on `"just build"` and state assumptions in 1 line.
3. **Pick Shape × Story Style (`<= 3` new ideas/ep):**
   - Shapes: `build-by-hand` | `follow-the-data` | `ground-up`
   - Styles: `trace-one` | `break-first` | `side-by-side` | `zoom` | `build-and-break`
   - Split `> 3` new ideas into a What / How / Why series (`part >= 2` requires `reachBack` metadata + `think: { reachBack: true }` in scenes 1–3):
     ```bash
     ink series plan <slug> --part <N> --phase What|How|Why --question "<Q>" --new-ideas "a,b,c"
     ```
4. **Scaffold & author (read `TEACH-VIDEO.md` first):**
   ```bash
   ink video init <slug> [--part 1] [--shape ...] [--style ...] [--out <ep>]
   ```
   Author `SPINE.md` (with pre-`assets.js` Shot-Craft table), `toy.mjs` -> `numbers.json`, optional `facts.json`, `assets.js`, and `episode.json`, then pre-check:
   ```bash
   ink video lint <ep> --draft
   ```
5. **STOP 1 — Outline + Draft Stills (WAIT for approval):**
   ```bash
   ink video build <ep> --format stills --draft
   ```
   Share Shape × Style, scene leads, planned cutaway(s), `out/stills/contact-sheet.png`, and stills of Scene 1 + hardest moment.
6. **Narrate (`calm-tutor`):**
   ```bash
   ink video narrate <ep>
   ```
7. **STOP 2 — Voiced ~1-Min Visual-Sync Clip (WAIT for approval):**
   ```bash
   ink video build <ep> --format clip --first 1
   ```
   Verify voice, `0.92×` cadence/pauses, back-and-forth cuts, and cutaway timing on `out/clip.mp4`.
8. **Finish, Lint, Gate 6 Audit, Build All & Record:**
   ```bash
   ink video lint <ep> --visual
   ink video audit <ep> --check-gate6   # after fresh-eyes <ep>/audit-gate6.json (schemaVersion: 2, PASS)
   ink video build <ep> --format all    # out/episode.mp4 <= 19.8 MB, captions.vtt, offline out/class.html
   ink series add <slug> --part <N> --phase What|How|Why --question "<Q>" --path <ep>/episode.json --video-path <ep>/out/episode.mp4 --class-path <ep>/out/class.html --concepts "<c1,c2>" --rule-sentence "<one-line rule>"
   ink learner record --topic "<slug>" --note "<summary>" --skill ink-video
   ```
   *(Pass `--confirm-knows` only after explicit user confirmation.)*

## 2. Sibling Skills

- Single figure, diagram, slide, or short tour (`<= 4` stops) -> `ink` (`ink init` / `ink build`)
- Short 20–60 s kinetic algebraic/tensor clip -> `ink-motion`
- Interactive step-by-step tensor/matrix stepper -> `ink-lesson`
- Standalone voiceover, 2-speaker dialogue, Riso audio card, or MP4 mux -> `ink-audio`
