# Branch 1 Master Design Specification — `/ink-video` & Inkpress V5.5 Teaching Engine

> **Status:** Phase 1A Design Spec (**Revised Post-`mid $committee` Review**) · **Repo:** `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (branch `version-2`)
> **Owner:** Branch 1 Main Orchestrator (`Neon High`)
> **Inputs Synthesized:** [INK-VIDEO-PROGRAM-CHARTER.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/INK-VIDEO-PROGRAM-CHARTER.md), [HANDOFF-CASE-STUDY.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/HANDOFF-CASE-STUDY.md), [storytelling-research.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/storytelling-research.md), [creative-direction.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/creative-direction.md), [phase1a-committee-review.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/phase1a-committee-review.md), [DESIGN.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/DESIGN.md), [ENGINE.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/ENGINE.md), V3 blueprints (`v3-type.css`, `narrate-kokoro.mjs`, `DESIGN-BLUEPRINT-V3.md`, `SPINE.md`, `REVIEW-V2.md`), and read-only reference skills (`/video`, `/class`, `$proff-viz` L3).

---

## 1. Architecture Overview & Root-Problem Traceability

This specification upgrades Inkpress so a single invocation of **`/ink-video`** produces **storytelling-grade, deeply pedagogical, visually rich Riso educational videos (MP4 `<= 19.8 MB` + VTT + `cues.json`) AND a synced, offline L3+ interactive `InkClassShell` HTML** from **one canonical source of truth (`episode.json` + `assets.js` + `toy.mjs → numbers.json`)**, eliminating every workaround documented in the PHC 6756 Module 3.1 V1→V2→V3 case study.

### Complete Traceability Matrix (Problems 1–8 & Pillars A/B/C → Native Design)

| Case-Study Problem / Pillar | Current Codebase Root Cause (Verified) | Native Architectural Solution in This Spec | Priority |
|---|---|---|---|
| **P1: Rushed pacing, 14-word cap, no `[pause Xs]`** | `cli/lesson-lint.mjs:47-48` caps `say` at `14w/78c`; `cli/audio.mjs:85,100-101` defaults `rate: 1.0`, `lead: 0.35`, `hold: 0.65`, no pause parser or `cueTimes`. | Native **`calm-tutor`** preset (`kokoro` `af_heart @ 0.88`, adaptive `[105–138]` spoken WPM, `lead 0.6s`, `hold 2.4s`, `result 3.2s`, `predict 5.5s`); native `[pause Xs]` PCM silence splicing + `cues.json` + clean `sayPlain` VTT; decoupled `narration` (`30–65 w/beat`). | **P0** |
| **P2: Prereqs assumed (read-only 5-topic `profile.mjs`)** | `cli/profile.mjs:30-51` hardcodes 5 topics, strictly read-only; `cli/series.mjs:77` lacks `plan`, `home`, `ruleSentences`, `visualsUsed`. | Unified **comment-preserving R/W `~/.viz-os/learner.yaml`** under **`ink learner`** (preserving `ink profile` for `~/.inkpress/profile.json` and `viz-os/memory.py` compatibility) + open-domain `--prereqs` partitioning + full `series.json` schema + `reachBack` enforcement. | **P1** |
| **P3: Cold intros & no declarative glow/fade sync** | `Ink.story` frames abstract ops (`op=distribute`); no clause-timestamp binding to V5 `focusMark`. | Mandatory **Context-First Scene 1** + 3 narrative shapes × 5 story styles + declarative `subCues` bound to `cues.json` `clause:i` / `pause:i` timestamps driving V5 `focusMark` glow + sibling dim (`0.38`/`0.42`, `0.6 s` `io`) + sunlit KaTeX pill. | **P0 / P1** |
| **P4: Split-brain (camera & FX coupled to tensor `Ink.lesson`)** | `engine/lesson.js:34-65` assumes `data` tensors + `lmath` ops; `engine/cue.js` camera lacks clamped bounds & stationary plate clip; `S.g` ignores `S._cameraScale` (`ink.js:1454`). | New general **Video Storyboard Runtime (`Ink.video` in `engine/video-stage.js` — preserving existing `Ink.stage` in `cue.js:1233`)** compiling to standard `Ink.scene` + **ONE unified camera path** (`Ink.cue.camera` + `Ink.cue.withCamera` + `S.g` stroke scaling + CSS viewport plate clip), unifying custom Riso assets, forms, and flagship comps with `Ink.probe` compatibility intact. | **P0** |
| **P5: Tiny figures vs text & mobile unreadability** | `tools/lint.mjs:638-669` measures `hero` from total `inkBox` (including wide text/KaTeX); `engine/class-shell.js` shrinks plates on mobile to ~6 CSS px. | Anti-gaming `graphicFill` (`32×18` non-text graphic tile coverage, `>= 45%` fail / `>= 55%` target) + `quadrantWaste` check; full-plate teaching safe box `[84..1836, 84..996]`; built-in mobile **`⤢ Expand figure`** full-screen sheet (`>= 820 CSS px` wide) in `engine/class-shell.js`. | **P0 / P2** |
| **P6: Stark black Computer Modern KaTeX** | `engine/vendor/fonts.css` bundles `Space Grotesk` / `JetBrains Mono` / `Shantell Sans`, unused in `plate` labels, and leaves KaTeX unstyled; `ink.js:3408` sets inline `text-shadow` on wrapper. | Native **`engine/type.css`** porting verified `v3-type.css` (`mathInk` `#3A2766` rose / `#F5EAD3` night; `Shantell Sans 600` on KaTeX glyph runs; strict metric-bound `KaTeX_Main`/`Size1..4` preservation; `--ink-glow` CSS var fix in `ink.js:3408`; SVG `x̄` overline fix; separate `VIDEO_FONT_FAMILIES` / `CLASS_FONT_FAMILIES` preserving `LOCKED_LOOK_FONTS`). | **P0** |
| **P7: Imprecise naming, say/show breaks, silent linter gaps** | `tools/lint.mjs:336-377` penalizes qualified names against 12-word cap; no ghost-chip, z-order occlusion, palette CIEDE2000, or claim-to-visual binding checks. | Qualified symbol exemption (`qual: true` = 1 semantic unit); non-opt-in P2 linter checks (`ghostChips`, `zOcclusion`, `paletteCollision` CIEDE2000 on contrasting pairs, `graphicFill`, `quadrantWaste`); `cli/video-lint.mjs` (bound `shows[]`, clean VTT, WPM bounds) + mandatory Gate 6 audit on `--format video\|all`. | **P0 / P2** |
| **P8: Missing L3+ `InkClassShell` & 3-way edit drift** | `cli/lesson.mjs:199-306` boots Class only through `Ink.lesson` with a separate floating Listen bar and no L3+ sections. | **One Canonical `episode.json`** + `assets.js` + `numbers.json` compiled by `cli/video.mjs` + **`Ink.video.createClassAdapter`** into BOTH narrated MP4 (`<= 19.8 MB`) and full 9-section offline L3+ `InkClassShell` HTML sharing assets, live sliders, and unified per-move Kokoro Listen. | **P1** |

---

## 2. Skill Ecosystem, CLI Namespaces & Flag Registration

### 2.1 Skill Boundaries (Zero Duplication)
Inkpress packs 5 skills under `dist/inkpress/skills/`, all sharing `../ink/_kit` via thin `bin/ink` launchers (`tools/pack.mjs`):

| Skill | Source Dir | Primary Use Case | Runtime / Engine Path |
|---|---|---|---|
| **`/ink`** | `plugin/` | Single figures, diagrams, charts, slides, interactive tours (`<= 4` stops) | `Ink.story` (`forms/`, `patterns/`, `comps/`) |
| **`/ink-motion`** | `plugin-motion/` | Short kinetic motion clips (20–60 s), algebraic/tensor animations | `Ink.lesson` (v8 film) OR `Ink.video` (custom scenes) |
| **`/ink-lesson`** | `plugin-lesson/` | Interactive step-by-step tensor/matrix lessons with live knobs & stepper | `Ink.lesson` + `InkClassShell` |
| **`/ink-audio`** | `plugin-audio/` | Standalone TTS summaries, 2-speaker dialogues, Riso audio cards, MP4 muxing | `cli/audio*.mjs` (shared audio engine) |
| **`/ink-video`** *(NEW)* | `plugin-video/` | **Full narrated storytelling teaching videos (3–9 min, `<= 3` ideas/ep) + synced offline L3+ `InkClassShell` HTML** | **`Ink.video` (`engine/video-stage.js`) + `cli/video.mjs` + upgraded `InkClassShell` + `calm-tutor` audio** |

### 2.2 Disambiguated CLI Surface (`cli/main.mjs`)
To avoid colliding with existing `ink profile` (which `cli/meta.mjs:420-447` owns for `~/.inkpress/profile.json`), we keep CLI namespaces strictly clean:

- **`ink profile`** (`cli/meta.mjs` — UNCHANGED purpose): manages `~/.inkpress/profile.json` (look, pal, audio defaults + new optional `voiceDepth`, `wpmTarget`, `inlinePauses`, `mathFont`, `audioPreset`).
- **`ink learner`** *(NEW top-level command; `ink lesson profile` remains a backward-compatible alias)*: reads and safely updates `~/.viz-os/learner.yaml`:
  ```bash
  ink learner show [--topic "<words>"] [--prereqs "a,b,c"] [--file <path>]
  ink learner record --topic "<slug>" --note "<summary>" [--skill ink-video] [--home <path>] [--voice short|full] [--confirm-knows concept=2] [--add-confusion "..."]
  ```
- **`ink series`** *(NEW top-level alias of `ink lesson series`)*: manages `~/.inkpress/series/<slug>.json` (or `--file <ep-series.json>`):
  ```bash
  ink series show|plan|add|loop <slug> [flags]
  ```
- **`ink video`** *(NEW top-level command in `cli/video.mjs`)*:
  ```bash
  ink video init <slug> [--part 1] [--shape build-by-hand|follow-the-data|ground-up] [--style side-by-side|trace-one|break-first|zoom|build-and-break] [--out DIR]
  ink video lint <ep-dir> [--draft] [--json]
  ink video narrate <ep-dir> [--preset calm-tutor] [--engine kokoro] [--voice tutor] [--rate 0.88] [--adaptive-wpm]
  ink video build <ep-dir> --format stills|clip|video|class|all [--scene s01] [--first 1] [--draft] [--skip-audit] [--look plate|poster] [--pal rose|night] [--out DIR]
  ink video audit <ep-dir> [--check-gate6]
  ```
- **Mandatory `cli/main.mjs` Parser Registration:** Wave 3-A explicitly adds `draft`, `adaptive-wpm`, `check-gate6`, `skip-audit` to `BOOL_FLAGS` and `confirm-knows`, `add-confusion`, `prereqs` to `MULTI_FLAGS` / value flags in `cli/main.mjs:14-15` so `parseArgs()` parses every flag cleanly without throwing.

---

## 3. P0-A: General Video Storyboard Runtime (`Ink.video`), Unified Camera Path & V5 `focusMark` Sync

### 3.1 Preserving `Ink.stage` & Unifying on ONE Camera + Probe Path
Verification against source revealed two critical architectural constraints:
1. **`Ink.stage` ALREADY exists** in `engine/cue.js:1233` (`Ink.stage = { compile: compileBeats }`), tested by `test/v3-engine-guardrails.test.mjs:486-506`.
2. **`Ink.cue.withCamera` + `S.g({ x, y, scale })`** (`engine/cue.js:549-605`) ALREADY transforms both SVG paths (`M`) AND HTML KaTeX items (`applyMat(M, x, y)`, `effSize = size * matScale(M)` in `engine/ink.js:1208`) through the SAME matrix `M`, keeping `Ink.probe()` (`tools/chrome.mjs:611`) 100% geometrically coherent.

Therefore:
- **Runtime Name & File:** Create **`engine/video-stage.js`** exposing **`Ink.video`** (NEVER overwriting `Ink.stage`).
- **Compiles to Standard `Ink.scene`:** `Ink.video.register(episodeSpec, assetsModule, cuesData)` compiles the entire episode (or one scene for `--scene s01` / `--format stills`) into a standard `Ink.scene({ id, dur, clipToPlate: true, draw(S, t) { ... } })` mounted by `Ink.mount()`.
  - Result: **`window.__ink.seek(t)`, `window.__ink.ready`, `window.__ink.holds`, `window.__ink.keyframes`, and `Ink.probe(t)` work natively** in `tools/chrome.mjs` and `tools/lint.mjs` with zero custom probe hacks.
- **ONE Unified Camera Path (`Ink.cue.camera` + `Ink.cue.withCamera`):**
  - Enhance `Ink.cue.camera` (`engine/cue.js:549-588`) with **safe-frame bounds clamping (`clampToPlate`)**:
    1. Given target `box = { x, y, w, h }`, desired `zoom` (`1.18–1.45` push/close, or `1.6–2.2` macro cut; dead band `1.46–1.59` avoided), and teaching safe rect `SAFE = { x0: 68, y0: 68, x1: 1852, y1: 1012 }`:
       - Compute `sMaxFit = Math.min((SAFE.x1 - SAFE.x0 - 2*pad) / Math.max(20, box.w), (SAFE.y1 - SAFE.y0 - 2*pad) / Math.max(20, box.h))`.
       - Effective `s = Math.max(1.0, Math.min(wantS, sMaxFit))`.
       - Clamp `(cx, cy)` so all corners of `box` map strictly inside `SAFE` AND the plate edge never pulls inward (solving V3 `s03.c` `hitZoomCam` edge clipping automatically).
    2. Add `Ink.cue.visibleRect(cam)` returning the visible stage rect inside `[56..1864, 56..1024]`, used to smoothly fade out non-landmark parts `> 20%` outside view during `p ∈ [0.15, 0.55]`.
  - **Stationary Riso Plate Frame via `clipToPlate: true` (`engine/ink.js`):**
    - In `Ink.mount` (`engine/ink.js:3108`), `bgCanvas` and `ornSvg` (Riso plate frame) already sit *outside* `contentViewport`.
    - When `sceneDef.clipToPlate === true`, `Ink.mount` sets `contentViewport.style.clipPath = 'inset(56px 56px 56px 56px round 6px)'` (CSS clip on container — NEVER an SVG `g[clip-path]` attribute, preserving `ann-check.js` flat-body checks).
    - Inside `draw(S, t)`, `Ink.cue.withCamera(S, cam, () => { ... })` applies `S.g({ x: cam.x, y: cam.y, scale: cam.scale })` so SVG, KaTeX, AND `Ink.probe()` lines/boxes ALL transform identically while the Riso plate frame and oil-pastel background stay rock-steady at `1.0×`.
  - **Stroke-Width Invariance in `engine/ink.js` (`S.g` + stroke helpers):**
    - Wire `S._cameraScale` (set by `Ink.cue.withCamera`) into `engine/ink.js` stroke width resolution: inside `S.g({ reg: true })` (instrument register), effective stroke width divides by `S._cameraScale`; in 4B print register, stroke width divides by `Math.sqrt(S._cameraScale)`.

### 3.2 Guaranteed Layer Z-Order (SVG + HTML Math Rejection Strikes)
Inside every `Ink.video` scene frame, parts render in strict back-to-front semantic layers:
1. `base`: Soft Pastel plot stocks (`S.plotBox`) + plate shadows
2. `glow`: V5 `focusMark` behind-ladders & `textBacking` lifts
3. `content`: Named asset parts (`data-part="<id>"`) + `Ink.fx`
4. `veil`: Optional `spotDim` even-odd paper veil (`0.62 * k`)
5. `over`: Active `focusMark` container keylines & rim highlights
6. `reject`: Active rejection strikes / cross-outs (`data-role="strike"`) — **ALWAYS painted above SVG knock-out windows and SVG table digits.**
- **HTML KaTeX Rejection Guarantee (addressing `ink.js:3117` HTML-over-SVG order):** Because `.ink-layer-math` sits above `.ink-layer-fg`, whenever a KaTeX equation/cell itself is marked `{ rejected: true, rejectTok }` in `S.math`, `engine/ink.js` renders the diagonal rejection strike as an inline `<svg class="ink-math-strike" data-role="strike">` *inside* `.ink-math-item` directly above `.katex` (`z-index: 2; pointer-events: none`), guaranteeing strike-above-digits z-order for BOTH SVG AND HTML KaTeX.

### 3.3 Declarative Phrase-Synced Attention Choreography (`subCues` + V5 `focusMark`)
Every beat in `episode.json` declares `shows[]` (bound to real targets) and `subCues[]` triggered directly by `cues.json` clause/pause indices:

```json
{
  "id": "s01.a",
  "narration": "Suppose we measure resting pulse in 14 adults [pause 0.7] and find a sample mean x-bar of 63.3 beats per minute, [pause 0.7] with a sample standard deviation of individuals, s, equal to 9.5.",
  "shows": [
    { "claim": "14 adults resting pulse sample", "target": "sampleDots", "at": "clause:0" },
    { "claim": "sample mean x-bar = 63.3 bpm", "target": "meanMarker", "at": "clause:1" },
    { "claim": "sample SD of individuals s = 9.5 bpm", "target": "sdBracket", "at": "clause:2" }
  ],
  "subCues": [
    { "at": "clause:0", "reveal": ["populationGroup", "sampleDots"], "focus": ["sampleDots"], "glowClass": "body" },
    { "at": "clause:1", "reveal": ["meanMarker"], "focus": ["meanMarker"], "glowClass": "wire" },
    { "at": "clause:2", "reveal": ["sdBracket"], "focus": ["sdBracket"], "glowClass": "container" }
  ],
  "holds": { "leadSec": 0.6, "postSec": 2.4 }
}
```

**Runtime Timing & Visual Rules:**
- **Clause resolution:** With real `cues.json`, `"clause:i"` resolves to `beatCue.clauses[i].sceneStartSec` (minus `0.12 s` attention lead); `"pause:i"` resolves to `beatCue.pauses[i].sceneStartSec`. In `--draft` mode (Stop 1 stills), deterministic word-proportional fallback at `124 WPM` + exact `[pause X]` durations drives the exact same `subCues`.
- **Ramps & Unified Dim Constants:**
  - Glow ramp: `0.4 s` `out` starting `0.12 s` before the clause.
  - Sibling dim ramp: **`0.6 s` `io`** (`cue.js` focus default — calm, zero flicker) to **`0.38` (`rose`) / `0.42` (`night`)**.
  - **Source-code alignment (Wave 1-A / Wave 2-A):** Unify the 4 conflicting dim constants in source (`engine/ink.js:591` `0.38/0.42`, `engine/cue.js:429` focus cue `0.22/0.20` → `0.38/0.42`, `engine/ink.js:765` `.ink-math-dimq` `\lv` `0.34` → `0.38/0.42`; keep `spotlight` `0.45` and `ponder` `0.30`).
  - **Declared holds exposure:** `Ink.video` publishes `window.__ink.holds` (every `[pause X]`, inter-beat hold, result hold, predict stop) AND `window.__ink.keyframes` (beat start, clause midpoints, camera peak, beat settled end) so `tools/lint.mjs` never false-fails calm pauses as "static 2 s spans".

---

## 4. P0-B: Warm Theme-Matched Typography & KaTeX Layer

### 4.1 Verified Font Strategy (Zero Regression on `LOCKED_LOOK_FONTS`)
All 8 `.woff2` fonts are ALREADY vendored in `engine/vendor/fonts/`: `Big Shoulders Display 900`, `Shantell Sans 600`, `Space Grotesk 600`, `Space Mono 700`, `JetBrains Mono 600`, `Bricolage Grotesque 800`, `Inter Tight`, `Fraunces 800`. **Do NOT add Kevin Sans Hand or download external fonts.**

**CRITICAL Bundler Guard (preserving `test/engine-opt.test.mjs:764-766`):**
- Keep `LOCKED_LOOK_FONTS` in `cli/bundle.mjs:32-37` **completely unchanged** (`['Big Shoulders Display', 'Shantell Sans', 'Space Grotesk', 'Space Mono']`) so standard single-figure `ink build` bundles NEVER leak parked fonts.
- Define separate explicit font allowlists in `cli/bundle.mjs`:
  - `VIDEO_FONT_FAMILIES`: `[...LOCKED_LOOK_FONTS, 'JetBrains Mono']` (used by `ink video` renders)
  - `CLASS_FONT_FAMILIES`: `[...LOCKED_LOOK_FONTS, 'JetBrains Mono', 'Bricolage Grotesque', 'Inter Tight']` (used by `InkClassShell` bundles)

### 4.2 Warm Ink Tokens, `engine/type.css` & `--ink-glow` CSS-Variable Fix
1. **Palette `mathInk` Token (`engine/tokens.json` → regenerated `engine/tokens.js`):**
   - `rose`: `ink: "#2B1A4F"` (borders, axes, 4B pencil), **`mathInk: "#3A2766"`** (warm plum for text & KaTeX — `10.76:1` on `paper`, CIEDE2000 `72.9` vs `paper`).
   - `night`: `ink: "#F5EAD3"`, **`mathInk: "#F5EAD3"`** (`15.25:1` on `paper`, CIEDE2000 `89.7` vs `paper`, paired with subtle dark print edge `0.5px 0.5px 0 rgba(7, 5, 18, 0.55)`).
2. **Warm KaTeX CSS (`engine/type.css`):**
   - Ports `v3-type.css` scoped to `:is(.ink-math-item, .icls, .eq, .lab) .katex`:
     - Glyph runs (`.mord, .text, .mathrm, .mathit, .mbin, .mrel, .mopen, .mclose, .mpunct, .minner, .mop:not(.op-symbol)`) use `var(--ink-math-font, 'Shantell Sans'), KaTeX_Main, serif`, `font-weight: 600`, `text-shadow: var(--ink-glow, var(--math-edge))`.
     - `.mathnormal` uses `var(--ink-math-var-font, 'Shantell Sans'), KaTeX_Math, KaTeX_Main, serif` (Greek `μ, σ, α` seamlessly fall back to `KaTeX_Math`, never system fonts).
     - **Metric-bound exemptions (strictly `KaTeX_Main` / `KaTeX_Size1..4`, `font-weight: 400`):** `.sqrt > .root`, `.sqrt .hide-tail`, `.accent-body`, `.delimcenter`, `.delimsizing.size1..4`, `.delimsizing.mult`, `.op-symbol.large-op`, `.stretchy`, `svg`.
     - `.frac-line { border-bottom-color: currentColor; }`.
   - **Night-Glow CSS-Variable Fix (`engine/ink.js:3408`):** Replace `node.style.textShadow = shadow` with `node.style.setProperty('--ink-glow', shadow || '')` (removing `--ink-glow` when `gk <= 0`) so child glyph rules in `engine/type.css` inherit the night glow ladder cleanly instead of overriding it.
3. **Two-Voice Plate Label Roles (`engine/looks.js`):**
   - Add `labelVideo` (`'Space Grotesk', KaTeX_Math, KaTeX_Main, sans-serif`, weight `600`, sentence case — configurable per User Decision 2) and `tabular` (`'JetBrains Mono', monospace`, weight `600`, `tabular-nums`) to `plate` look while keeping legacy `plate.fonts.label` (`Space Mono 700` caps) intact for existing figures and `struct` chips (`× SE`, `bpm`, row/col roles).
4. **SVG `x̄` Overline Fix (`engine/ink.js`):**
   - In `S.label` (non-hand fonts), detect combining macron sequences (`[A-Za-z]\u0304`) and emit `<tspan text-decoration="overline">x</tspan>` so Chromium never offsets the bar beside `x`.
5. **Wave 1-A Chromium Probe Sheet Gate:**
   - Render a single side-by-side `rose` + `night` probe HTML testing `\dfrac`, `\sqrt{14}`, `\bar{x}-\mu`, `\left(\dfrac{a}{b}\right)`, `\ln \mathrm{RR}` (`.mop`), `\sum_{i=1}^n x_i` (`.op-symbol.large-op`), and rose/night focus lifts before marking Wave 1-A complete.

---

## 5. P0-C: Audio Pacing Engine (`calm-tutor`, `[pause Xs]`, `cueTimes`, Clean VTT)

1. **`AUDIO_PRESETS` (`cli/audio.mjs`):**
   - **`calm-tutor` *(default for `/ink-video`)*:** `engine: 'kokoro'`, `voice: 'tutor'` (`af_heart`), `rate: 0.88`, `adaptiveWpm: { min: 105, max: 138, target: 124, warnAbove: 145, failAbove: 155 }`, `leadSec: 0.6`, `holdSec: 2.4`, `resultHoldSec: 3.2`, `predictHoldSec: 5.5`, `computeHoldSec: 6.5`, `sfx: 'subtle'` (earcon peak strictly capped `<= 0.14` / `-17.1 dBFS`, below `-16 dBFS`).
   - **`standard-clip` *(existing `ink-motion` 30 s clips)*:** unchanged (`rate: 1.0`, `leadSec: 0.35`, `holdSec: 0.65`).
2. **Inline `[pause Xs]` Parser & Phonetic Isolation (`cli/audio-text.mjs`):**
   - `parsePauseSegments(text)` splits narration into `{ kind: 'speech', text } | { kind: 'pause', sec }` (clamped `[0.1, 8.0]`).
   - `stripPauseTags(text)` produces display-clean `sayPlain` for `captions.vtt` and transcripts.
   - `normalizeForSpeech(clauseText, pronounceMap)` runs **only** on TTS `spoken` input (NEVER on `sayPlain` / VTT, eliminating phonetic caption leaks).
3. **Batched Clause Synthesis & Exact PCM Splicing (`cli/audio.mjs`):**
   - Synthesizes speech clauses via `synthesizeBatch` (SHA-256 cached per clause under `~/.inkpress/state/audio-cache/`), splices exact zero-sample `Int16Array(Math.round(sec * 48000))` silence, supports 2-pass quantized adaptive WPM clamping (`0.04` rate step in `[0.68, 1.04]`), and writes **`narration/cues.json`** with exact beat-local & scene-local `clauses[]` and `pauses[]` timestamps.

---

## 6. P0-D: Decoupled Narration Track & Qualified "of What" Naming

- **`beats[*].narration` (spoken audio track in `episode.json` & `ink-lesson`):**
  - No 14-word cap. Target **`30–65 words/beat`** (*context → what → why → meaning* full sentences; soft warn `< 20` or `> 75`, hard fail `> 90`).
  - Typed derived-number guard still checks `narration` (require `{key.path}` interpolation from `numbers.json`).
  - Episode scope is bounded by `<= 3` new ideas and `<= 10 min` / `<= 19.8 MB`, NOT a 10-beat cap.
- **Qualified Symbol-Naming Exemption (`engine/ink.js` + `tools/lint.mjs`):**
  - `S.label(..., { qual: true })` / `S.tag(..., { qual: true })` (plus automatic match for qualified patterns like `(?:pop\.|population|sample|true)\s+(?:mean|SD|std|variance|SE|standard error)\s+of\s+`) counts as **1 semantic unit** against the 12-word stage cap (max 7 actual words per qualified label so prose cannot abuse it).

---

## 7. P1-A: Unified R/W Learner Memory (`viz-os`-Safe) & Full `series.json`

### 7.1 `viz-os`-Compatible Comment-Preserving R/W `~/.viz-os/learner.yaml` (`cli/profile.mjs`)
Verification of `viz-os/skills/class/scripts/memory.py:8,151-154` showed `memory.py` enforces `voice in ("short", "full")` and refuses edits if keys outside `(history, home, voice)` change. Furthermore, `cli/profile.mjs:167` `parseLearnerYaml` is permissive on malformed YAML.

**Strict Compatibility & Safety Contract:**
1. **Separate Media Prefs from `learner.yaml`:**
   - `~/.viz-os/learner.yaml` holds ONLY standard `viz-os` learner fields (`style`, `prefers`, `goal`, `length`, `voice: short|full`, `anchors`, `knows`, `connections`, `confusions`, `home`, `history`). **NEVER write `voice: L3+` or custom `ink_media:` blocks into `learner.yaml`.**
   - Inkpress-specific media & depth preferences (`audioPreset: "calm-tutor"`, `audioRate: 0.88`, `wpmTarget: 124`, `inlinePauses: true`, `voiceDepth: "L3+"`, `mathFont`, `look`, `pal`) live in **`~/.inkpress/profile.json`** (managed via `ink profile --set ...` in `cli/meta.mjs` + `cli/kit.mjs`).
2. **Open-Domain Prerequisite Partitioning (`ink learner show --topic ... --prereqs ...`):**
   - Accepts `--prereqs "critical value,degrees of freedom,standard error,population sigma"` + expanded domain-agnostic fuzzy token/synonym matching across ALL `knows`, `connections`, `confusions`, and `history` entries.
   - Emits `skip (knows >= 2)`, `refresh (knows == 1)`, `teach-from-zero (knows == 0 or unknown)`, and `confusion-guards`.
3. **Strict YAML Validation + Concurrent Write Lock (`ink learner record ...`):**
   - Edits `~/.viz-os/learner.yaml` surgically in-place (preserving comments, blank lines, and existing duplicate-key formatting):
     - Appends `{date, topic, note, skill: 'ink-video'}` to `history:` (idempotent on `(date, topic, skill)`).
     - Updates `home:` and `voice:` (`short|full` ONLY) when specified.
     - Updates `knows:` ONLY with explicit `--confirm-knows concept=level` after user confirmation; appends `confusions:` via `--add-confusion`.
   - **Strict pre-write validation:** Rejects unclosed brackets/braces/quotes or malformed YAML (running `python3 -c "import yaml,sys; yaml.safe_load(sys.stdin)"` when PyYAML is available, plus strict JS bracket/quote balance validation) AND verifies untouched top-level keys are unchanged.
   - **Concurrent-write protection:** Acquires an exclusive lockfile (`~/.viz-os/.learner.yaml.lock` via `fs.openSync(..., 'wx')` with stale-lock timeout + `finally` unlink) and writes via temp file + atomic `fs.renameSync`.

### 7.2 Full `series.json` Schema & `reachBack` Enforcement (`cli/series.mjs`)
Supports `series`, `plan` (`[{ part, phase: 'What'|'How'|'Why', question, newIdeas: [<=3], buildsOn }]`), `home` (`{ name, toyScript, numbersFile, orientation, seed }`), `episodes` (`[{ part, phase, question, path, videoPath, classPath, date, concepts, ruleSentence, visualsUsed }]`), `openLoops`, `blocks`, `ruleSentences`, and `visualsUsed`.
- Hard fail if `plan[*].newIdeas.length > 3`.
- Hard fail if `part >= 2` lacks `episode.reachBack` or a `reachBack: true` think stop in scenes 1–3.
- Warns if `visualsUsed` repeats a prior episode's analogy or 3 consecutive layout templates.

---

## 8. P1-B: Single-Source Teaching Package (`episode.json`) → MP4 + L3+ `InkClassShell`

### 8.1 One Canonical Package Tree & Frozen Clock Schema (Zero 3-Way Drift)
There is **ONE** manifest file (`episode.json` — no separate `storyboard.json`) driving BOTH video renders AND the interactive L3+ `InkClassShell` HTML:

```text
<ep>/
├── episode.json          # SINGLE SOURCE OF TRUTH: meta, series, audio preset, scenes[] (beats, shows, subCues, camera, think), class (cover, knobs, moves[], l3{})
├── SPINE.md              # Human-readable pedagogy spine (0 Start .. 12 Source Notes)
├── toy.mjs               # Pure deterministic math -> writes numbers.json (exports compute(knobs) for live Class sliders!)
├── numbers.json          # Generated by toy.mjs (referenced via {key.path} templates)
├── facts.json            # Optional sourced claims & course/convention errata
├── assets.js             # Shared Riso visual builders ({ svg, parts, anchors, order }) consumed by BOTH video scenes & Class moves
├── scenes/               # Thin per-scene draw glue (s01.js .. s04.js) calling assets.js + Ink.video
├── narration/            # Generated by `ink video narrate`: clips/, cues.json, episode.wav, manifest.json
├── audit-gate6.json      # Mandatory fresh-eyes 6-pillar Gate 6 review record
└── out/                  # Generated by `ink video build`:
    ├── stills/           # Stop 1 draft/final contact sheets & per-beat stills
    ├── clip.mp4          # Stop 2 first-scene voiced preview
    ├── episode.mp4       # Final 1080p H.264 + AAC narrated video (STRICT <= 19.8 MB)
    ├── captions.vtt      # Clean WebVTT (from sayPlain, zero [pause] / phonetic leaks)
    └── class.html        # Self-contained offline L3+ InkClassShell HTML (shared assets.js + toy.compute + Kokoro MP3 clips)
```

### 8.2 Unified Video → Class Step Adapter & Single Listen Architecture
1. **Explicit `episode.json` → `InkClassShell` Adapter (`Ink.video.createClassAdapter` in `engine/video-stage.js`):**
   - `episode.json`'s `class` section defines:
     - `knobs`: `[{ id, label, tex, min, max, step, value, color, digits }]` — bound directly to `toy.compute(knobState)` (the exact same math function that generated `numbers.json`).
     - `moves`: `[{ id, fig, sceneId, beatId, cueAt?: 'end'|'pause:0'|'clause:i', hold?: boolean, audioBeat?: beatId, say, clauses?: [string], formulaOrigin?, more?, refresher?, think? }]`.
   - `InkClassShell` mounts `Ink.video.createClassAdapter(episode, assets, cues, toy)` as its `stage`:
     - On move `fig`, the adapter renders the exact same `assets.js` builder + `Ink.video` state at `cueAt` with live `knobState` values.
     - When the learner clicks a step's **`▶ Listen`** pill, `InkClassShell` plays that beat's embedded Kokoro MP3 clip AND tracks `audio.currentTime` against the exact same `cues.json` `clauses[]` timestamps — highlighting the active spoken clause with `.mk` underlay in the reading column AND lighting the exact same `focusMark` target in the pinned figure.
2. **Eliminate Duplicate Listen UI (`cli/lesson.mjs` + `engine/class-shell.js`):**
   - Move Listen audio playback natively into `InkClassShell` (per-move `▶ 0:24` Soft Pastel pill + optional auto-advance toggle), and update `cli/lesson.mjs:206-248` to pass `audioClips` into `InkClassShell.mount({ audioClips })` instead of injecting a second floating `voiceBar` DOM element.
3. **Full 9-Section L3+ `InkClassShell` (`engine/class-shell.js` + `engine/class-shell.css`):**
   - Renders all 9 L3+ sections on tactile cream Riso paper (supporting both `rose` and `night` palettes via tokens):
     1. Cover + Answer lead + Keyed Symbol Legend
     2. Need-First collapsible `<details class="icls-fold icls-refresher">` (auto-open if `knows <= 1`, closed if `knows >= 2`)
     3. Interactive Moves with full-voice prose + `<details class="icls-fold icls-more">` Formula Origin / Deep Dive folds + per-move `▶ Listen` pill synced to `cues.json`
     4. Worked Calculation Breakdown ladder (`\dfrac` stacked, live slider updates, tabular `JetBrains Mono` results, prefixes kept)
     5. Where It Breaks + Course/Convention Errata table
     6. Do Not Confuse ruled ledger (`this | ≠ | that`, dark `--ink` headers)
     7. Exam Angles (`THINK · REVERSED / EDGE CASE / CONFUSABLE / TRANSFER` cards with `Show answer`, nowrap `<span class="icls-mask-nowrap">(?)</span>` fixing `L9`)
     8. Symbol Ledger ("Keep this") with Rule Sentence, qualified *"of what"* meanings, live `Now` column, tap-to-explain symbol chips
     9. Read Next + Claim / Evidence / Uncertainty / Unknown provenance table
   - **Mobile `⤢ Expand figure` Sheet (`M8` fix):** Below the 520 px figure breakpoint (`!beside`), renders a compact `⤢ Expand figure` pill that opens a full-screen cream sheet rendering the figure at **`>= 820 CSS px` wide** (keeping 34 px stage labels `>= 14.5 CSS px` on 390 px phones), auto-centered on the active live part's anchor box, with touch pan/scroll (`0` document overflow) and a `‹ Back to reading` button.
4. **MP4 `<= 19.8 MB` Encode Budget (`cli/video.mjs`):**
   - `cli/video.mjs` computes target video bitrate cap `maxVkbps = Math.max(400, Math.floor((19.0 * 8192) / durSec) - 96)` and passes `-crf 18 -maxrate ${maxVkbps}k -bufsize ${maxVkbps * 2}k` to `ffmpeg` (re-encoding at `-crf 21` / `24` if final file size still exceeds `19.8 MB`), guaranteeing Charter & `/video` size compliance.
   - Note: `cli/video.mjs` renders via packed `tools/chrome.mjs` (same headless CDP architecture as `cli/lesson.mjs`), NOT unpacked `tools/render.mjs` (which remains a standalone `scene.html` dev helper).

---

## 9. P1-C: Narrative Shapes (3) × Story Styles (5) & Stop 1 / Stop 2 Workflow (`plugin-video/`)

`plugin-video/SKILL.md` + `plugin-video/TEACH-VIDEO.md` embed Pillar B's workflow:
1. Run `ink learner show --topic "<topic>" --prereqs "<list>"` and `ink series show <slug>`.
2. Ask at most **1 message** for unrated prereqs, depth (`big-picture` | `working` | `full-maths`), and effort (`light` | `medium` | `hard`).
3. Pick **Shape** (`build-by-hand`, `follow-the-data`, `ground-up`) × **Story Style** (`trace-one`, `break-first`, `side-by-side`, `zoom`, `build-and-break`); enforce `<= 3` new ideas/ep (split larger topics into What/How/Why `series.json` `plan`).
4. Author `SPINE.md`, `toy.mjs → numbers.json`, `facts.json`, `assets.js`, `episode.json` → `ink video lint <ep> --draft`.
5. **STOP 1 (Outline + Draft Stills):** `ink video build <ep> --format stills --draft` → show user story style, scene leads, and 3–4 stills of Scene 1 + hardest moment. **Wait for user approval.**
6. `ink video narrate <ep>` (`calm-tutor` Kokoro + `[pause Xs]` + `cues.json` + clean `captions.vtt`).
7. **STOP 2 (Voiced First-Scene Clip):** `ink video build <ep> --format clip --first 1` → user checks pace, pauses, glow/fade sync, camera zoom. **Wait for user approval.**
8. Finish scenes → run `ink video lint` + **Gate 6 Fresh-Eyes Audit** (`audit-gate6.json`) → `ink video build <ep> --format all` (MP4 `<= 19.8 MB` + L3+ `InkClassShell` HTML) → `ink series add` + `ink learner record`.

---

## 10. P2: Hardened Semantic & Visual Linter Upgrades + Gate 6 Audit

### 10.1 Closing Every Blind Spot in `tools/lint.mjs`, `engine/ink.js`, `cli/video-lint.mjs`

| Check | Where Measured | Exact Anti-Gaming Algorithm | Threshold / Action |
|---|---|---|---|
| **`graphicFill` (Anti-Gaming)** | `engine/ink.js` `probe()` + `tools/lint.mjs` | Partition teaching safe box `[84..1836, 84..996]` into a `32 × 18` occupancy grid (`576` tiles). Mark a tile occupied ONLY when it intersects a **drawn non-text graphic primitive** (`S.plotBox` stock *that contains at least 2 interior data marks/axes/cells*, drawn curves, pips, bars, tables, apparatus shapes — excluding text, KaTeX, glow, ornament, and empty border-only rects). Compute `graphicFill = occupiedTiles / 576`. (Two tiny 6 px dots in opposite corners score `2/576 = 0.35%`, NEVER 100%.) | **Fail** `< 0.45` on settled plot/figure beats; **Warn** `< 0.55` (target `>= 55%`). |
| **`quadrantWaste`** | `engine/ink.js` `probe()` + `tools/lint.mjs` | Using the same `32 × 18` grid partitioned into 2×2 quadrants, flag if `> 70%` of occupied tiles sit in 1 quadrant while total `graphicFill < 0.35` on settled beat frames (catches V2 `s02.a–c` M4). | **Warn/Fail** on single-quadrant cramping. |
| **`ghostChips` (Non-Opt-In)** | `engine/ink.js` `probe()` + `tools/lint.mjs` | Auto-tag `[data-riso="knockout"]` in `Ink.micro.knockout` / `S.tagBody` AND scan ALL visible (`opacity > 0.05`) paper/pastel rects (`w >= 36 && h >= 20`, not plot stocks or shadows). Fail if any visible chip has zero intersecting visible text, KaTeX, or pip/icon glyphs. | **Fail** (`ghostChips > 0`) — catches V2 `s01.b–c` H3 without manual opt-in. |
| **`zOcclusion` (Non-Opt-In)** | `engine/ink.js` `probe()` + `tools/lint.mjs` | Auto-tag `[data-role="strike"]` in `Ink.cue` `cross` and `S.strike` (both SVG and `.ink-math-strike`). Verify DOM/paint order `ord`: if any opaque knock-out/background cover overlaps `> 15%` of a strike's box AND paints *after* (`cover.ord > strike.ord`), fail. | **Fail** (`zOcclusion > 0`) — catches V2 `s03.d` H1. |
| **`paletteCollision` (Exact CIEDE2000)** | `tools/lint.mjs` (pure JS CIEDE2000) | Compute exact **CIEDE2000 ($\Delta E_{00}$)** on **contrasting semantic pairs ONLY** (verified values: `rose` `ink-paper=81.5`, `mathInk-paper=72.9`, `c1-c2=30.5`, `c2-c3=26.9`; `night` `ink-paper=89.7`, `c1-c2=27.1`, `c2-c3=68.1`, `c1-c3=35.0`, `c2-c4=40.3`). Do NOT fail intentional same-family `rose` `c1-c3 (9.4)`, `c2-c4 (6.7)`, or `night` `ink===mathInk`. Also check any scene-declared custom semantic pair (`{ hit, miss }`, `{ trap, answer }`). | **Fail** if any contrasting pair (`ink/paper`, `mathInk/paper`, `c1/c2`, `c2/c3`, `hit/miss`, `trap/answer`) has identical hex OR $\Delta E_{00} < 18$. |
| **Keyframe Sampling & Declared Holds** | `tools/lint.mjs` | Support `--sample keyframes` (reads `window.__ink.keyframes`: ~3 frames/beat = ~50 frames for a 9-min video instead of 1,080 at 0.5 s) and honor `window.__ink.holds` so calm `[pause X]`, result holds, and predict stops pass `motion` cleanly. | Fast, deterministic lint on 3–9 min videos. |
| **Video & Audio Contract Lint (`cli/video-lint.mjs`)** | Static + post-narrate check | (1) Every beat's `shows[]` binds `{ claim, target, at }` where `target` exists in `assets.js` parts/anchors and `at` matches a valid clause/pause/time; (2) Every `subCues[*].focus` / `camera.target` resolves; (3) `captions.vtt` has zero `[pause` tags and zero phonetic `pronounce` values; (4) `spokenWpm` in `[100, 145]` (`calm-tutor`); (5) `plan[*].newIdeas <= 3`; (6) `part >= 2` includes `reachBack` think stop in scenes 1–3; (7) Stacked `\dfrac` only across all video + L3+ TeX strings; (8) **Gate 6 `audit-gate6.json` required for BOTH `--format video` AND `--format all`** (unless `--draft` or `--skip-audit`). | **Fail** on structural/binding/VTT/WPM/Gate-6 violations. |

---

## 11. Complete Disjoint Phase 1B Implementation Wave Plan

Every file touched in Phase 1B is explicitly assigned below with **strictly one writer per file per wave** (no unowned files, no parallel conflicts):

### Wave 1 — Typography, Audio & Memory Foundations (3 Parallel Workers)
| Worker | Exclusive File Ownership | Deliverables & Verification |
|---|---|---|
| **W1-A: Warm Typography, KaTeX & Engine Hooks** | `engine/type.css` *(new)*, `engine/tokens.json`, `engine/tokens.js` *(via `tools/index.mjs`)*, `engine/looks.js`, `engine/riso.js`, `engine/ink.js` *(Part 1: `mathInk`, `--ink-glow` CSS var, `\lv` `0.38/0.42`, SVG `x̄` overline, `qual: true`, `S._cameraScale` stroke compensation in `S.g`, `clipToPlate`, `.ink-math-strike`)*, `cli/bundle.mjs` *(separate `VIDEO_FONT_FAMILIES` & `CLASS_FONT_FAMILIES`, keeping `LOCKED_LOOK_FONTS` intact)*, `scene.html`, `lesson.html`, `fig.html`, `test/v5-type.test.mjs` *(new)* | Warm plum `#3A2766` (`rose`) / `#F5EAD3` (`night`), `Shantell Sans 600` KaTeX overrides preserving metric-bound pieces, `--ink-glow` fix (`ink.js:3408`), rose text lift per Decision 3, `data-riso="knockout"` auto-tagging, SVG `x̄` overline, `test/engine-opt.test.mjs` stays 100% green, Chromium probe sheet verified. |
| **W1-B: Audio Pacing & Pause Engine** | `cli/audio-text.mjs`, `cli/audio.mjs`, `cli/audio-engines.mjs`, `cli/audio-sfx.mjs`, `test/audio-pacing.test.mjs` *(new)* | `calm-tutor` preset, `[pause Xs]` parser & PCM silence splicing, 2-pass adaptive WPM quantization (`[105–138]`), `cues.json` clause/pause timestamps, clean `sayPlain` VTT (zero phonetic leaks), earcon `-16 dBFS` peak cap. |
| **W1-C: Unified R/W Learner & Series Memory** | `cli/profile.mjs`, `cli/series.mjs`, `cli/meta.mjs`, `cli/kit.mjs`, `test/profile-rw.test.mjs` *(new)*, `test/series-v2.test.mjs` *(new)* | `viz-os`-safe comment-preserving R/W `~/.viz-os/learner.yaml` (`voice: short\|full` only, strict YAML validation, lockfile + atomic rename), open-domain `--prereqs` partitioning, `~/.inkpress/profile.json` media prefs (`voiceDepth`, `audioPreset`, `wpmTarget`, `mathFont`), full `series.json` schema (`plan`, `home`, `ruleSentences`, `visualsUsed`, `reachBack`). |

### Wave 2 — General Video Runtime (`Ink.video`), Unified Camera & L3+ `InkClassShell` (2 Parallel Workers)
| Worker | Exclusive File Ownership | Deliverables & Verification |
|---|---|---|
| **W2-A: Video Stage Runtime & Unified Camera** | `engine/video-stage.js` *(new: `Ink.video` + `createClassAdapter`)*, `engine/cue.js` *(preserving `Ink.stage`; adding safe-box clamping, `visibleRect`, focus dim `0.38/0.42`, `data-role="strike"` on `cross`)*, `video-stage.html` *(new)*, `test/video-stage.test.mjs` *(new)* | `Ink.video` compiling `episode.json` + `assets.js` + `cues.json` to `Ink.scene` (`Ink.probe`, `holds`, `keyframes` native), ONE unified `Ink.cue.camera` path with clamped bounds & stationary plate frame, `0.12s` lead / `0.4s` glow / `0.6s` dim sequential choreography, `createClassAdapter` for Class sync, `test/v3-engine-guardrails.test.mjs` stays 100% green. |
| **W2-B: L3+ `InkClassShell` & Mobile Sheet** | `engine/class-shell.js`, `engine/class-shell.css`, `test/class-shell-l3.test.mjs` *(new)* | Full 9-section L3+ rendering (notebook texture per Decision 6, `<details>` folds, Formula Origin, Worked Breakdown, Where It Breaks + Errata, Do Not Confuse, Exam Angles with nowrap `?` masks, Symbol Ledger + tap chips, Read Next/Claim), unified per-move Kokoro `▶ Listen` pill with `cues.json` clause `.mk` highlight, full-screen `⤢ Expand figure` (`>= 820 CSS px`, auto-centered on live anchor), `rose` + `night` theme support. |

### Wave 3 — Single-Source Video CLI & P2 Semantic Linters (2 Parallel Workers)
| Worker | Exclusive File Ownership | Deliverables & Verification |
|---|---|---|
| **W3-A: Single-Source `/ink-video` CLI** | `cli/video.mjs` *(new)*, `cli/video-lint.mjs` *(new)*, `cli/main.mjs` *(register `video`, `learner`, `series`, new `BOOL_FLAGS`/`MULTI_FLAGS`)*, `cli/lesson.mjs` *(remove duplicate floating `voiceBar`, delegate to `InkClassShell`, keep `ink lesson profile` alias)*, `cli/lesson-lint.mjs` *(decoupled `narration` track)*, `test/video-cli.test.mjs` *(new)* | `ink video init\|lint\|narrate\|build\|audit`, single-source `episode.json` → stills (Stop 1), clip (Stop 2), MP4 (`<= 19.8 MB` bitrate-capped) + `.vtt` + `cues.json` AND offline L3+ `InkClassShell` HTML (`--format all`), Gate 6 enforcement on `video\|all`. Includes a 2-scene packaged parity test fixture. |
| **W3-B: P2 Semantic & Visual Linters** | `tools/lint.mjs`, `engine/ink.js` *(Part 2: probe fields ONLY — sequenced strictly after Wave 1 completes)*, `test/lint-semantic.test.mjs` *(new)* | Anti-gaming `32×18` grid `graphicFill` & `quadrantWaste`, non-opt-in `ghostChips` & `zOcclusion`, exact CIEDE2000 `paletteCollision` on contrasting pairs, `--sample keyframes`, qualified symbol `qual: true` word-cap exemption. Includes seeded-defect unit tests proving every check rejects real bugs. |

### Wave 4 — `/ink-video` Skill Docs, Packing & Full Regression Gate (1 Worker)
| Worker | Exclusive File Ownership | Deliverables & Verification |
|---|---|---|
| **W4-A: Skills, Index, Docs & Packing** | `plugin-video/SKILL.md` *(new)*, `plugin-video/TEACH-VIDEO.md` *(new)*, `plugin-audio/SKILL.md`, `plugin-lesson/SKILL.md`, `plugin-motion/SKILL.md`, `plugin/SKILL.md`, `tools/pack.mjs` *(pack `plugin-video/` + `video-stage.html` + `engine/type.css` + `engine/video-stage.js`)*, `tools/index.mjs` + `kit.index.js` *(regenerated)*, `DESIGN.md`, `ENGINE.md` | Complete `/ink-video` skill docs (3 shapes × 5 styles, Stop 1/2, anti-AI-slop rules, Gate 6), update sibling skill cross-refs, repack `dist/inkpress/`, run full `node --test test/*.test.mjs` regression suite. |

---

## 12. Phase 1C Acceptance Test Plan (`PHC 6756 Module 3.1: t-basics`)

Phase 1C builds and verifies **PHC 6756 Module 3.1 (`t`-basics)** natively via `ink video` with zero custom workarounds, satisfying all 6 acceptance criteria in `HANDOFF-CASE-STUDY.md §5`:

| # | Acceptance Criterion | Exact Verification Check |
|---|---|---|
| **AC-1** | Reads `~/.viz-os/learner.yaml`, detects gaps (`critical value`, `df`, `unknown σ`), plans What/How/Why split (`<= 3` new ideas/ep), logs history & open loops back safely. | `ink learner show --topic "PHC 6756 t-interval" --prereqs "critical value,degrees of freedom,unknown sigma,standard error"` + `ink series show pa1-mod3-1` + YAML comment-preservation & `viz-os/memory.py` compatibility test on sandboxed `$VIZOS_HOME`. |
| **AC-2** | Scene 1 opens on concrete clinical data (`n = 14`, `x̄ = 63.3`, `s = 9.5`, unseen `μ, σ`) and sequentially glows each datum while fading siblings (`0.38`, `0.6 s` `io`), pausing `0.6–0.8 s` inline on every highlight. | `narration/cues.json` clause/pause timestamps + `out/stills/s01` frames at each clause midpoint showing V5 `focusMark` glow & dimmed siblings. |
| **AC-3** | Dense sub-regions (`rightTail` wedge `α/2`, 4-card padlock `df`, `2.160` table cell) trigger smooth `1.18×–1.40×` camera zoom cuts with stationary Riso plate frame, clamped bounds, then pull back wide (`A → B → A`). | `test/video-stage.test.mjs` + zoomed Chromium `Ink.probe()` verification (`outOfSafe === 0`, frame stationary, `hitZoomCam` right edge intact). |
| **AC-4** | Figures dominate 1920×1080 plate (`graphicFill >= 55%`), zero ghost chips, trap `1.771` struck cleanly *above* digits (`zOcclusion === 0`), warm theme-matched KaTeX (`#3A2766` + `Shantell Sans 600`) with crisp radicals/delimiters. | `ink video lint` + `tools/lint.mjs --sample keyframes` (`0` errors, `0` warnings, `graphicFill >= 0.55`, `ghostChips: 0`, `zOcclusion: 0`, `paletteCollision: 0`, `inlineSlashFraction: 0`) + Chromium KaTeX probe sheet. |
| **AC-5** | Spoken audio runs at calm `115–135` spoken WPM (Kokoro `af_heart @ 0.88`) with `30–65 w/beat` *what → why → meaning* prose, precise *"of what"* naming, `[pause X]` silence gaps, and spotless `captions.vtt`. | `ink video narrate` WPM table (`105 <= spokenWpm <= 138` per beat) + grep `captions.vtt` for zero `[pause` and zero phonetic respellings + `ffprobe` loudness/size (`<= 19.8 MB`) check. |
| **AC-6** | Single source (`episode.json`) emits BOTH narrated MP4 (`<= 19.8 MB`) AND offline `InkClassShell` HTML with all 9 L3+ sections, live sliders, mobile `⤢ Expand figure` (`390 px`, `0` overflow), and clause-synced Kokoro Listen. | `ink video build <ep> --format all` (blocked until Gate 6 passes) + headless Chromium check on desktop (`1440×900`) & mobile (`390×844`) + `Opus 5.5` fresh-eyes Gate 6 visual review + `mid $committee` Phase 1C sign-off. |
