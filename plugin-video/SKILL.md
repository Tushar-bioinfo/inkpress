---
name: ink-video
description: Narrated hand-drawn Riso teaching videos (3-9 min MP4 <= 19.8 MB + clean VTT) and synced offline L3+ interactive InkClassShell HTML from one canonical episode package. Use for "teaching video", "explainer video", "narrated lesson", "video series", or "/ink-video".
---

# Inkpress Video (`ink-video`)

Build calm, tactile, storytelling-grade Riso teaching videos (`<= 19.8 MB` MP4 + clean `captions.vtt` + `cues.json`) and synced offline 9-section L3+ `InkClassShell` HTML (`out/class.html`) from **one canonical package** (`episode.json` + `assets.js` + `toy.mjs` -> `numbers.json`). `ink` = `bin/ink` inside this skill folder (shares `../ink/_kit`).

**Golden Rule:** Minimal stage text never means minimal information — make every frame information-rich through crisp, registered (`S.g({ reg: true })`) data/anatomy, active back-and-forth visual proofs, micro-mechanism cutaways, and sequential cues rather than bare shapes, static slides, or text-heavy collages.

## 0. Non-Negotiable Voice, Visual & Composition Locks

Read `TEACH-VIDEO.md` once before authoring (including its 3 cross-domain golden specimens). Every episode must obey these locked rules:

### 0.1 Six User-Locked Voice + Visual-Proof Rules
1. **Conversational "Friend-Over-Coffee" Voice:** Write for a half-tired, reluctant listener. Grab attention with relatable hooks (*"pause with me for a second — this next part is where almost everyone accidentally grabs the wrong number"*, *"your brain naturally goes..."*), warm slightly expansive human phrasing, and spoken check-ins (*"right?"*, *"here's the wild part"*, *"what I mean by that is..."*, *"all that really means is..."*). Never read clipped textbook bullet points aloud.
2. **Keep Real Technical Terms, Then Unpack Generously:** Plain English never hides real vocabulary. Mandatory 2-step pattern: name the real technical term (*one-sided / two-sided*, *critical value `t*`*, *degrees of freedom*, *logits*, *softmax*, *entropy*, *decision threshold*, *True Positive Rate / Sensitivity*, *False Positive Rate*, *AUC*) -> immediately unpack it conversationally with intuition + visual action.
3. **Divide Dense Concepts into Calm, Breathing Beats:** Never cram two conceptual turns into one rushed beat. Split into calm short beats (`~3–5` spoken lines / `30–65` words each) separated by `1.50 s` inter-beat gaps (`holdSec: 1.20` + `leadSec: 0.30`) and `[pause 0.7]` default (`0.60–0.80 s`) inline pauses at `0.92×` rate.
4. **"BINGO" Rule — Zero Unshown Mental Math (Back-and-Forth Visual Proof):** Never leave the viewer parked on a static table or equation card while stating causal, geometric, area, or comparative claims (*mirror, split, shrink, stretch, explode, push outward, spill, leaves X% in the middle, overlap*). Physically show it in motion via active cuts, zooms, and back-and-forth switches (**Table <-> Curve AUC**, **Raw Bars <-> Function Curve <-> Probability Bars**, **Overlapping Curves <-> Live ROC Plot**). Enforced by `static-table-causal-claim` (Error) in `cli/video-lint.mjs`.
5. **Micro-Mechanism Cutaways (The `e^x` Ramp Standard):** Never teleport Input -> Output (`logits [4, 2, 1]` -> `probs [84%, 11%, 4%]`, or `95% CI` -> `2.160`). Cut/zoom directly into the engine doing the work (e.g., `e^x` ramp, mirrored tail AUC shrink to `90%`, sliding fence overlap spill) and bind `shows[]` with `cutaway: true` or `kind: "cutaway"`. Enforced at final / Gate 6 by `mechanism-cutaway-present` (Error).
6. **Formula-First Provenance + 4-Angle Transfer Intuition:** Follow **Study Data -> Symbolic/Plain-Words Recipe -> Operand-by-Operand Provenance** (`provenance: { symbol, meaning, color }` on `subCues`, gated by `learner.yaml` `knows`; `prereqKnows >= 2` waives full expansion). Every core concept must hit all **4 angles** — **Logical**, **Mathematical**, **Visual**, **Geometrical** — mapped via `meta.angles` or beat `angles[]`. Enforced by `formula-provenance-missing` and `four-angle-coverage` in `cli/video-lint.mjs`.

**Mandatory 5-Move Beat Structure (Anti-Fade Contract):** Every core teaching beat sequence must execute: **(1) Hook a real misconception / reluctant-listener tension -> (2) Name the real technical term -> (3) Generous conversational unpack ("what I mean by that is...") -> (4) Walk the logic/math out loud (formula-first + provenance) -> (5) Back-and-forth visual proof + micro-mechanism cutaway**. Study the 3 cross-domain golden specimens in `TEACH-VIDEO.md §2` (`t-basics`, `Softmax T`, `ROC/AUC`) before drafting.

> **Calibration Anchors, Not Templates:** Treat the 3 golden specimens (`t-basics`, `Softmax T`, `ROC/AUC`) strictly as **domain-agnostic style and depth calibration anchors — never a fixed template or topic checklist**. Invent the visual mechanism native to your subject — e.g., a **matrix projection** collapsing 2D points onto a principal eigenvector line, an **enzyme binding pocket** closing around a substrate to lower activation energy, or **wave cancellation** where crest meets trough point-by-point to flatten amplitude.

### 0.2 Locked Visuals, Composition & Background
- **Oil-Pastel Background (`paintPastelBg`) & "Nothing Behind Text":** Keep `paintPastelBg` (`engine/riso.js`) active on every frame at `pi = 0.42` with **NO calm band (`figs: []`)** ("Nothing sits behind text"); the original plate frame is redrawn in `pen: "crayon"`. **`S.plotBox` draws zero edges, shadows, or fills** (invisible layout/lint region only; real drawn objects like `S.table`, cards, blocks, rulers, and beam stay; zero tape/crayon patches behind text or equations; thin accent bars `<= 30 px` stay).
- **Solo-Hero Freedom & Sequential Progression (Anti-Collage):** One bold hero figure on the plate is first-class. Never dump `>= 3` simultaneous boxed cards or leave dimmed full-size panels lingering across `>= 2` beats (`antiCollage` gate). Sequence with `retire` (`0.6 s` fade + `40 px` drift), `replace: { out, in, breathSec: 0.3 }`, `solo`, or `dockChip` (`<= 12%` corner chip).
- **Focus / Hero Number (`F4-C` Dual-Pass Spotlight + Partial Wax Band):** Scale `1.08×` anchored at baseline center (reserved room, zero sibling shift); two print passes (hue ink + second pass offset `(+10, +8) px` at `0.45`, `c4` multiply Rose / `cyan` screen Night); ragged partial-height wax band (`-0.07·H` to `+0.72·H`, `-1°`, `#crayon-c1-0`, `mis: 0`, height cap `<= 0.8·H`; Rose `#EE4C8B` op `0.55` multiply; Night `violet` group op `0.50` contrast-checked via `nightBandContrast`); siblings fade `0.38` Rose / `0.42` Night; crisp 4B pointer arrow; **`heroPatch` is retired completely** (at rest: plain two-pass print, no patch/dots/box); **ZERO** blur, pill, rounded box, or full-height container.
- **Labels (`L3` — Retire Capsule `S.tag`):** Bare crayon type in its hue + at most one partial 4B underline or leader; `28 px` clear zone; **ZERO** fill, box, capsule, tape, or swatch (`labelContainer`). Retire capsule `S.tag` everywhere; distinguish live vs at-rest strictly by hue and sibling opacity.
- **Writing & Symbols (`S1` + `1B + C1-0`):** `Space Mono 700` inside `#crayon-c1-0` for all prose, labels, units, and numbers; Greek/math symbols (`μ, σ, x̄, s, …`) in labels render via `Ink.splitSymbolIslands` as **`KaTeX_Math 700 italic`** bold-italic islands (`k = 1.12`, `+0.027 em` stem, NBSP run-edge spaces, `0.34em` comma spacing, shared baseline) inside `#crayon-c1-0` (`greekFallback` lint-banned outside KaTeX), and **`#crayon-c1-sm`** handles small/faded SVG text (`<= 30 px` or muted `<= 36 px`; allowlisted in `lightFilter`). Equations keep `1B + C1-0` (`Shantell Sans 600` digits/operators/brackets/`\mathrm` + `KaTeX_Math 400 italic` `.mathnormal` + `KaTeX_Math 700 italic` `.boldsymbol`, warm ink `#3A2766` Rose / `#F5EAD3` Night, stacked `\dfrac` only).
- **Trap/Rejection (`4A`), Camera (`5A+`), L3+ Class (`6A+`), 4B Pen & Crayon Fill:**
  - `4A`: Opposer-hue `c2` diagonal crayon strike (`>= 6 px`, `data-role="strike"`) strictly **above** readable `70%` digits + bare `L3` `c2` callout (`zOcclusion: 0`, `ΔE00(c2, c3) >= 26`).
  - `5A+`: Steady hand (`3–5` pushes/ep, up to `2` macro cuts `1.6–2.2×` with corner brackets, `A -> B -> A` memory, stationary plate frame `clipToPlate: true`, deep detail/tail pushes `1.35–1.65×` optically centered & safe-clamped, props `>= 48 px`).
  - `6A+`: 9-section cream/night Riso notebook `InkClassShell`, varied layouts, zero `16:9` stretching, unified per-move Kokoro Listen `.mk` sync, mobile `⤢ Expand figure >= 820 px`.
  - **Default `pen: "4b"` + `fill: "crayon"`:** Automatic across strokes (`exact: true` in `reg: true`, dashed sketch paths) and colored fills (`mis: 0` in `reg: true`, Night `C1` velvet cross-grain). Never use flat `fill: "solid"` on colored data areas (`flatArea` lint), repetitive full-plate box-slides, or wireframe rounded-rect text/equation boxes (`wireframeTextBox: 0`).
  - **Night Palette Fill Strength (`nightFillStrength`):** Large non-wash Night solid crayon fills use **`0.5×` Rose fill strength at `0.72` opacity** (`0.43` for card/plate shadows), enforced by `nightFillStrength` (`waxBand` and `tableRules` row tabs exempt).

### 0.3 Locked Audio Cadence (`calm-tutor`)
- Kokoro `af_heart` at **`rate: 0.92`**, inline **`[pause 0.7]` default** (`0.60–0.80 s` range), **`leadSec: 0.30`**, **`holdSec: 1.20`** (`1.50 s` standard inter-beat gap), **`resultHoldSec: 1.60`** (`1.90 s` gap), `predictHoldSec: 5.50`, `computeHoldSec: 6.50`.
- Spoken WPM target **`[120, 162]`** (adaptive target `145`, `minRate: 0.76, maxRate: 1.08, step: 0.04`; `calmPacing` lint warns outside `[120, 162]` and fails `< 110` or `> 175`).
- **1-Minute Visual-Sync QA Check:** Before freezing a full episode or new cadence tuning, verify voice rate, inline pauses, inter-beat gaps, and back-and-forth visual cuts together on a **~1-minute rendered video clip** with the locked visual look.

## 1. Eight-Step Workflow

1. **Check learner & series memory** (1 batch before asking anything):
   ```bash
   ink learner show --topic "<topic>" --prereqs "<p1,p2,p3,...>"
   ink series show <slug>
   ```
   `ink learner` manages `~/.viz-os/learner.yaml` safely (`voice: short|full` only; media defaults stay in `~/.inkpress/profile.json`). `ink series` manages `~/.inkpress/series/<slug>.json`.
2. **Ask once (max 1 concise message, then wait):** Ask ONLY for unrated prerequisites (skip `knows >= 2`), depth (`big-picture | working | full-maths`), and effort (`light | medium | hard`). (If the user says `"just build"`, skip asking and state assumptions in 1 line.)
3. **Pick Shape × Story Style & bound scope (`<= 3` new ideas/ep):**
   - **Shapes:** `build-by-hand` | `follow-the-data` | `ground-up`
   - **Story Styles:** `trace-one` | `break-first` | `side-by-side` | `zoom` | `build-and-break`
   - Split topics with `> 3` new ideas into a What / How / Why plan via `ink series plan <slug> --part <N> --phase What|How|Why --question "<Q>" --new-ideas "a,b,c"`. Any `part >= 2` MUST include `reachBack` metadata AND a `think: { reachBack: true }` stop in scenes 1–3.
4. **Scaffold & author single-source package (read `TEACH-VIDEO.md` once first):**
   ```bash
   ink video init <slug> [--part 1] [--shape ...] [--style ...] [--out <ep>]
   ```
   First author `SPINE.md`, `toy.mjs` (exports `compute(knobs)` + writes `numbers.json`), optional `facts.json`, and a mandatory **Visual Art Direction & Shot-Craft Pass** (per-scene silhouette/ground, hero focal anchor & physical metaphor, depth planes, Riso craft primitives, micro-mechanism cutaway shots, and cross-scene visual callbacks; owned by **`Opus 5.5`** in multi-agent runs) **BEFORE** writing `assets.js`. Then author shared `assets.js` and canonical `episode.json` (`meta.angles`, `scenes[*].beats[*]` following the 5-Move Beat Structure, `30–65` spoken words, `{key.path}` placeholders, bound `shows[]` with `kind: "contrast"`/`"cutaway"` & `cutaway: true` where required, clause-synced `subCues[]` with operand `provenance`; plus `class.{cover,knobs,moves,l3}`). Pre-check:
   ```bash
   ink video lint <ep> --draft
   ```
5. **STOP 1 — Outline + Draft Stills (WAIT for user approval):**
   ```bash
   ink video build <ep> --format stills --draft
   ```
   Present the chosen Shape × Story Style, scene leads, planned micro-mechanism cutaway(s), `out/stills/contact-sheet.png`, and stills of Scene 1 + the hardest moment. **Wait for user approval before narrating.**
6. **Narrate (`calm-tutor` preset):**
   ```bash
   ink video narrate <ep>
   ```
   Synthesizes Kokoro `af_heart @ 0.92` (adaptive `[120, 162]` spoken WPM, target `145`), splices inline `[pause 0.7]` (`0.60–0.80 s`) PCM silence, applies `0.30 / 1.20 / 1.60 s` holds, writes `narration/cues.json`, and emits clean `sayPlain` `out/captions.vtt` (zero `[pause]` or phonetic leaks).
7. **STOP 2 — Voiced ~1-Minute Visual-Sync Clip (WAIT for user approval):**
   ```bash
   ink video build <ep> --format clip --first 1
   ```
   Show `out/clip.mp4` (~45–60 s proof clip) so the user verifies friend-over-coffee voice, `0.92×` cadence & pauses, `F4-C` / `L3` / `S1` visuals, back-and-forth visual proof cuts, and micro-mechanism cutaway timing. **Wait for user approval before building the full episode.**
8. **Finish, Lint, Mandatory Gate 6 Audit, Build All & Record:**
   - Complete all scenes, then run static + visual lint:
     ```bash
     ink video lint <ep> --visual
     ```
   - Perform a fresh-eyes **Gate 6** audit (separate reviewer perspective) including the **"Zero-Imagination" Watch Audit** (`zeroImagination`) and **4-Angle Transfer Intuition** (`fourAngleIntuition`) sign-off, writing `<ep>/audit-gate6.json` (`verdict: "PASS"`, `reviewer`, all 6 core pillars + `zeroImagination` + `fourAngleIntuition` passing, `unresolvedHigh: 0`) and validate:
     ```bash
     ink video audit <ep> --check-gate6
     ```
   - Build all final outputs (`out/episode.mp4 <= 19.8 MB`, `out/captions.vtt`, offline 9-section L3+ `out/class.html`):
     ```bash
     ink video build <ep> --format all
     ```
   - Update series and learner memory (only pass `--confirm-knows` after explicit user confirmation):
     ```bash
     ink series add <slug> --part <N> --phase What|How|Why --question "<Q>" --path <ep>/episode.json --video-path <ep>/out/episode.mp4 --class-path <ep>/out/class.html --concepts "<c1,c2>" --rule-sentence "<one-line rule>"
     ink learner record --topic "<slug>" --note "<summary>" --skill ink-video
     ```

## 2. Routing to Sibling Skills

- Single figure, diagram, slide, or short tour (`<= 4` stops) -> `ink` (`ink init` / `ink build`)
- Short 20–60 s kinetic algebraic/tensor clip -> `ink-motion`
- Interactive step-by-step tensor/matrix stepper -> `ink-lesson`
- Standalone voiceover, 2-speaker dialogue, Riso audio card, or MP4 mux -> `ink-audio`
