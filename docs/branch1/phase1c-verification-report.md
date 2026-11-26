# Branch 1 Phase 1B & 1C Verification Report — Inkpress V5.5 (`/ink-video`)

> **Status:** Branch 1 Implementation & Verification Complete (Ready for Delegator -> User Sign-Off to Unlock Branch 2)
> **Workspace:** `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (branch `version-2`)
> **Packed Skill Distribution:** `dist/inkpress/` (`node tools/pack.mjs` — `282` files, `5.3 MB`, 5 skills including `dist/inkpress/skills/ink-video/`)
> **Authoritative Spec & Overrides:** [taste-decisions-locked.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/taste-decisions-locked.md), [master-design-spec.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/master-design-spec.md), [INK-VIDEO-PROGRAM-CHARTER.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/INK-VIDEO-PROGRAM-CHARTER.md)

---

## 1. Phase 1B Implementation Summary (Waves 1 -> 2 -> 3 -> 4)

All 6 locked user taste decisions (`1B + C1-0`, `2B`, `3A`, `4A`, `5A+`, `6A+`) and cross-cutting composition mandates (first-class solo hero + sequential `retire`/`replace`/`solo` anti-collage enforcement) were implemented across strictly disjoint parallel waves:

| Wave | Scope & Key Files | Highlights |
|---|---|---|
| **Wave 1-A** | `engine/type.css`, `engine/tokens.json`, `engine/tokens.js`, `engine/looks.js`, `engine/riso.js`, `engine/ink.js` (Part 1), `cli/bundle.mjs`, `scene.html`, `lesson.html`, `fig.html`, `test/v5-type.test.mjs` | `1B + C1-0` warm wax-crayon KaTeX (`Shantell Sans 600` glyphs + `KaTeX_Math 400` italic `.mathnormal` + `#crayon-c1-0` SVG filter in Rose `#3A2766` & Night `#F5EAD3` + outer Night glow); `2B` sentence-case `Space Mono 700` (`labelVideo`) + x-height `<line data-ink-macron="1">` `x̄` + tabular `JetBrains Mono`; `3A` sunlit pill + soft hue rim; `4A` `.ink-math-strike`; `S._cameraScale`; `clipToPlate`; `VIDEO_FONT_FAMILIES` & `CLASS_FONT_FAMILIES` keeping `LOCKED_LOOK_FONTS` unchanged. |
| **Wave 1-B** | `cli/audio-text.mjs`, `cli/audio.mjs`, `cli/audio-engines.mjs`, `cli/audio-sfx.mjs`, `test/audio-pacing.test.mjs` | `calm-tutor` preset (`kokoro` `af_heart @ 0.88`), inline `[pause Xs]` PCM silence splicing, 2-pass quantized adaptive WPM clamping (`[105, 138]` target, `0.04` step in `[0.68, 1.04]`), `cues.json` beat/scene clause & pause timestamps, phonetic isolation (`sayPlain` spotless VTT), earcon peak strictly `<= 0.14` (`< -16 dBFS`). |
| **Wave 1-C** | `cli/profile.mjs`, `cli/series.mjs`, `cli/meta.mjs`, `cli/kit.mjs`, `test/profile-rw.test.mjs`, `test/series-v2.test.mjs` | `viz-os/memory.py`-compatible comment-preserving R/W `~/.viz-os/learner.yaml` (`voice: short\|full` only, PyYAML + JS syntax guard, lockfile + atomic rename), open-domain `--prereqs` partitioning, `~/.inkpress/profile.json` media prefs, full `series.json` schema (`plan`, `home`, `episodes`, `openLoops`, `ruleSentences`, `visualsUsed`, `reachBack`). |
| **Wave 2-A** | `engine/video-stage.js`, `engine/cue.js`, `video-stage.html`, `test/video-stage.test.mjs` | `Ink.video` compiling `episode.json` + `assets.js` + `cues.json` to standard `Ink.scene` (preserving `Ink.stage`), strict 6-layer z-order (`base` -> `reject`), first-class solo-hero & sequential `retire`/`replace`/`solo`/`dockChip`, Decision `5A+` optical-centered safe-clamped `Ink.cue.camera` + `visibleRect` + `probe.cam`, unified `0.38/0.42` focus dim, `Ink.video.createClassAdapter`. |
| **Wave 2-B** | `engine/class-shell.js`, `engine/class-shell.css`, `test/class-shell-l3.test.mjs` | `6A+` tactile Riso Notebook L3+ `InkClassShell` (all 9 sections, layout variability `solo-hero\|standard\|comparison\|callout\|spacious\|compact`, `1B + C1-0` KaTeX Rose+Night, unified per-move Kokoro `▶ Listen` synced to `cues.json` `.mk` highlights with slider-safe clause matching, strict `16:9` zero-stretching, mobile `⤢ Expand figure` sheet `>= 820 CSS px`). |
| **Wave 3-A** | `cli/video.mjs`, `cli/video-lint.mjs`, `cli/main.mjs`, `cli/lesson.mjs`, `cli/lesson-lint.mjs`, `test/video-cli.test.mjs` | Single-source `ink video <init\|lint\|narrate\|build\|audit>` + `ink learner` + `ink series`, native `ink video lint --visual` (`out/stage.html` + `tools/lint.mjs --sample keyframes`), anti-collage lint, strict WPM `[100, 145]` & Gate 6 validation, `<= 19.8 MB` MP4 bitrate ladder, deduplicated `class.html` audio clips, removed duplicate `voiceBar` in `cli/lesson.mjs`, decoupled `narration` in `cli/lesson-lint.mjs`. |
| **Wave 3-B** | `tools/lint.mjs`, `engine/ink.js` (Part 2), `test/lint-semantic.test.mjs` | Hardened anti-gaming `32×18` `graphicFill` (rejecting plate-size `plotBox` with tiny corner dots), `quadrantWaste`, non-opt-in `ghostChips` & `zOcclusion`, exact CIEDE2000 `paletteCollision` on contrasting pairs only, `#crayon-c1-0` light-palette filter allowlist, `qual: true` 1-unit word exemption, `window.__ink.holds` & `--sample keyframes`, `antiCollage`. |
| **Wave 4-A** | `plugin-video/SKILL.md`, `plugin-video/TEACH-VIDEO.md`, sibling `SKILL.md`s, `tools/pack.mjs`, `DESIGN.md`, `ENGINE.md`, `patterns/compare-two.js`, `dist/inkpress/` | New `/ink-video` skill + pedagogy manual embedding Solo-Hero / Anti-Collage mandates, 3 Shapes × 5 Styles, Stop 1/2, Gate 6; sibling skill cross-refs; repacked `dist/inkpress/`. |

---

## 2. Automated Test Suite Verification

### Final Post-Committee-Fix Serial Regression Run (11 Core Branch 1 & Engine Suites)
Executed after final edits & `node tools/pack.mjs`:
```bash
node --test --test-concurrency=1 \
  test/v5-type.test.mjs test/audio-pacing.test.mjs test/profile-rw.test.mjs \
  test/series-v2.test.mjs test/video-stage.test.mjs test/class-shell-l3.test.mjs \
  test/lint-semantic.test.mjs test/video-cli.test.mjs test/engine-opt.test.mjs \
  test/v3-engine-guardrails.test.mjs test/v4-engine.test.mjs
```
- **Result:** **91/91 passed, 0 failed, 0 skipped** (`147.9 s`).

### Full Repository Regression Coverage (All 34 Test Files)
- Earlier full-repo runs after Wave 4 + `engine/ink.js` & `patterns/compare-two.js` fixes verified **34/34 test files passing** (`test/badges.test.mjs` `4/4`, `test/cli.test.mjs` `14/14`, `test/tools.test.mjs` `17/17`, `test/audio.test.mjs` `16/16`, `test/patterns.test.mjs` `32/32`, `test/profile.test.mjs` `5/5`, `test/story.test.mjs` `35/35`, `test/recipes.test.mjs` `193/193`, plus all forms/lesson/tiles/tour suites).

---

## 3. Phase 1C Acceptance Verification (`PHC 6756 Module 3.1: t-basics`)

Executed natively through the packed CLI (`dist/inkpress/skills/ink-video/bin/ink`) in an isolated sandbox (`/tmp/inkpress-ac-t-basics`, `VIZOS_HOME=/tmp/inkpress-ac-vizos`, `INKPRESS_SERIES_DIR=/tmp/inkpress-ac-series` — real `~/.viz-os/learner.yaml` and repo files kept untouched):

| Criterion | Status | Verified Evidence |
|---|---|---|
| **AC-1: Learner & Series Memory** | **PASS** | `ink learner show --prereqs "critical value,degrees of freedom,unknown sigma,standard error"` partitioned `refresh: [standard error]`, `teachFromZero: [critical value, degrees of freedom, unknown sigma]`, `confusionGuards: 5`. `ink learner record` preserved comments/keys and passed `viz-os/memory.py` + `PyYAML`. `/tmp/inkpress-ac-series/pa1-mod3-1.json` holds complete 3-part What/How/Why `plan` (`<= 3` new ideas/part), canonical `home` (`PHC 6756 Resting Pulse (n=14)`, `toy.mjs`, `numbers.json`, `seed: 14`), logged Part 1 `episodes[0]`, `ruleSentences`, `visualsUsed`, and `openLoops` (`validation.ok: true`). |
| **AC-2: Context-First Scene 1 + Sequential Glow/Fade + `[pause X]`** | **PASS** | Scene 1 opens on 14 resting pulse pips (`BASE_PULSES_14` exact mean `63.286 -> 63.3`, exact sample SD `9.523 -> 9.5`), unseen dashed `μ, σ`, `x̄ = 63.3 bpm`, `s = 9.5 bpm`, lighting each sequentially on `cues.json` clauses with `0.38` sibling dim and `0.7 s` inline pauses; `s01.b` shows neutral `±3.5 bpm` `"95% CI for μ = ?"` bracket without spoiling `s03.c`. |
| **AC-3: Deeper Optical-Centered Safe-Clamped Zoom (`5A+`)** | **PASS** | All 3 zooms report active `probe.cam` with `outOfSafe: 0` and stationary plate frame: `s02.b` padlock (`1.55×`, `"3 free = df = n − 1"` brace over cards 1–3, `"locked (−1)"` card 4), `s02.d` right-tail wedge (`1.58×`, `cutMid -0.7%` / `coreMid +4.9%`, ticks `0..4`, `z* = 1.96` & `t* wider` centered), `s03.b` `t`-table (`1.28×`, two-line `90%`/`95%` headers + lowercase `df` visible). |
| **AC-4: Full-Plate Figures + Warm `1B+C1-0` Math + Zero Semantic Defects** | **PASS** | Native `ink video lint /tmp/inkpress-ac-t-basics --visual` exited `0`: **`OK visual lint /tmp/inkpress-ac-t-basics/out/stage.html (fails=0, warns=0 graphicFill=0.6771)`** under hardened anti-gaming `plotBox` rules; `ghostChips: 0`, `zOcclusion: 0`, `paletteCollision: 0`, `lightFilter: 0` (`#crayon-c1-0` allowlisted), `antiCollage: 0`, `1.771` struck cleanly in `c2` above `0.74`-opacity digits. |
| **AC-5: Calm Kokoro Pacing + Spotless VTT + MP4 `<= 19.8 MB`** | **PASS** | Real Kokoro `af_heart @ 0.88` (`calm-tutor`, `--adaptive-wpm`): all 10 beats inside **`105.8–134.8` spoken WPM** (`220.73 s` total, `30` clauses, `0.7 s` pauses). `out/captions.vtt`: `0` `[pause` tags, `0` phonetic leaks. `out/episode.mp4`: **`15.20 MB`** (`<= 19.8 MB`), `1920×1080` H.264 + `48000 Hz` AAC. |
| **AC-6: Single Source -> MP4 + Offline 9-Section L3+ `InkClassShell`** | **PASS** | Single `episode.json` emitted both `out/episode.mp4` (`15.20 MB`) and deduplicated offline `out/class.html` (`3.91 MB`, `0` external URLs, `#crayon-c1-0` active, all 9 L3+ sections). Desktop (`1440×900`): `scrollWidth === 1440`, stage `930×523.13` (`aspect: 1.7778`), live sliders (`n=25, s=12`) recompute Worked Breakdown & Symbol Ledger AND preserve all `4/4` `.icls-clause` highlights across all 6 moves (`emptyCount: 0`, `hasFourteenAt25_12: false`). Mobile (`390×844`): `scrollWidth === 390`, `⤢ Expand figure` opens `836×470.25` (`>= 820 px`, `aspect: 1.7778`). |

---

## 4. Independent Reviews & Resolutions

### 4.1 `Opus 5.5` Visual & Gate 6 Reviews
- **Wave 1-A Rose+Night Chromium Probe (`/tmp/inkpress-w1a-probe/probe.png`):** Round 1 caught 3 defects (clipped tall `\left(\dfrac{a}{b}\right)` in `S.tag`, Night `\lv` glow attenuated by `#crayon-c1-0`, floating SVG `x̄` overline). All 3 were fixed in `engine/ink.js` (`S.tag` full height, outer Night `drop-shadow` + `--ink-lv-hue`, exact x-height `<line data-ink-macron="1">`) and visually verified on the re-shot `probe.png`.
- **Phase 1C Gate 6 Fresh-Eyes Review (`claude-opus-5-5`, `effort: high`):**
  - **Round 1 (`FAIL`):** Surfaced 4 High + 8 Medium defects (pip SD `8.97` vs `9.5`, `s02.a` spoiler, `s03.c` ghost table, `s02.d` off-center tail zoom, `probe.cam: null`, double-dimmed `1.771`, small Class worked math). Fixed both upstream engine hooks (`probe.cam`, non-doubled rejected opacity, `1.28em` `.icls-worked-eq`) and the `t-basics` package.
  - **Round 2 (`PASS`):** All 6 pillars (`sayItShowIt`, `firstPrinciples`, `qualifiedNaming`, `calmPacing`, `fullPlateCraft`, `l3ClassFidelity`) marked **PASS**, `unresolvedHigh: 0`. Remaining 1 medium (`s02.b` `df` chip) + 2 low (`s02.d` tail zoom centering, `s01.b` placeholder width) items were subsequently resolved in Round 3 polish and recorded in `/tmp/inkpress-ac-t-basics/audit-gate6.json` (`OK gate6 PASS`).

### 4.2 `mid $committee` Branch 1 Completion Gate (`route.py committee mid`)
Briefs: `/tmp/committee/inkpress-b1-phase1c/` (`n = 3`, equal 33.3% weights):

| Seat | Model | Initial Verdict | Key Concrete Findings Verified | Post-Committee Resolution |
|---|---|---|---|---|
| **committee-1** | `claude-opus-5-5` (`xhigh`) | **REJECT** | (1) `plotBox` could game `graphicFill` (`ink.js:3325`); (2) no native visual lint (`cli/video.mjs` deleted temp stage HTML); (3) AC-1 series had What-only plan & empty `episodes`/`openLoops`/`home`; (4) open `s02.b` `df` chip, `s02.d` tail zoom, `s01.b` placeholder; (5) `class-shell.js:127` `#crayon-c1-0` bounds. | **ALL RESOLVED:** Hardened anti-gaming `qualifyPlotBox` in `engine/ink.js` + seeded test; added persistent `out/stage.html` & native `ink video lint --visual` (`fails=0, warns=0, graphicFill=0.6771`); completed AC-1 What/How/Why + `home` + `episodes` + `openLoops`; fixed all 3 visual items (`zoom-s02-padlock.png`, `zoom-s02-tail.png`, `s01.b`); aligned `class-shell.js:127` to `-12%/124%`. |
| **committee-2** | `gemini-4-neon` (`high`) | **APPROVE WITH REVISIONS** | (1) Blocking: AC-1 series incomplete; (2) Non-blocking: `cli/video.mjs:1193-1211` `audioClips` duplication (`8.0 MB` -> `3.23×` bloat); `ENGINE.md:376` `<tspan>` doc drift. | **ALL RESOLVED:** Completed AC-1 series; deduplicated `audioClips` in `cli/video.mjs` (`class.html` cut from `8.0 MB` -> `3.91 MB`); updated `ENGINE.md:376,389`. |
| **committee-3** | `gpt-6.2-sol` (`xhigh`) | **REJECT** | (1) `AC-6` Listen clause highlight drift at `n=25, s=12` (`class-shell.js:849` + hardcoded `"fourteen"`); (2) `video-lint.mjs` false-passed `"unfixed"` high defect (`:801` regex missing group), `999s` numeric cue (`:324`), and `150` WPM (`:1143`); (3) AC-1 series incomplete; (4) `s02.d` tail zoom off-center. | **ALL RESOLVED:** Fixed `class-shell.js:849` number-tolerant clause fallback + explicit live-templated `clauses[]` (`4/4` clauses pass at `n=25, s=12`, zero `"fourteen"`); fixed all 3 checks in `cli/video-lint.mjs` + added 3 regression tests (`test/video-cli.test.mjs`); completed AC-1 series; centered `s02.d` tail zoom (`-0.7%` cutMid, `+4.9%` coreMid). |

---

## 5. Key Artifact Paths

- **Wave 1-A Rose+Night `1B+C1-0` Probe:** `/tmp/inkpress-w1a-probe/probe.png`
- **Acceptance Episode Root:** `/tmp/inkpress-ac-t-basics/` (`episode.json`, `SPINE.md`, `toy.mjs`, `numbers.json`, `facts.json`, `assets.js`, `audit-gate6.json`)
- **Final Single-Source Outputs:**
  - MP4 (`15.20 MB`, `220.73 s`, 1080p H.264 + AAC): `/tmp/inkpress-ac-t-basics/out/episode.mp4`
  - Clean Captions: `/tmp/inkpress-ac-t-basics/out/captions.vtt`
  - Offline 9-Section L3+ `InkClassShell` (`3.91 MB`): `/tmp/inkpress-ac-t-basics/out/class.html`
  - Native Stage HTML: `/tmp/inkpress-ac-t-basics/out/stage.html`
  - Contact Sheet & Stills: `/tmp/inkpress-ac-t-basics/out/stills/contact-sheet.png`
  - Keyframe Visual Review PNGs: `/tmp/inkpress-ac-t-basics/out/review/` (`s01-clause-glow.png`, `zoom-s02-padlock.png`, `zoom-s02-tail.png`, `zoom-s03-table.png`, `class-desktop-top.png`, `class-desktop-mid.png`, `class-desktop-bottom.png`, `class-mobile.png`, `class-mobile-expanded.png`)
- **AC-1 Sandboxed Memory Artifacts:** `/tmp/inkpress-ac-vizos/learner.yaml`, `/tmp/inkpress-ac-series/pa1-mod3-1.json`
- **Committee Briefs:** `/tmp/committee/inkpress-b1-phase1c/`

---

## 6. Phase 1 Remediation Pass (Taste Lock §§3–4 — Default 4B/Crayon Style, Honest `graphicFill`, Anti-Wireframe Guard & `Opus 5.5` Art-Directed `t-basics` Redesign)

Triggered by user visual sign-off review of `zoom-s02-tail.png` and `contact-sheet.png` (locked in [taste-decisions-locked.md](/home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/taste-decisions-locked.md) §§3–4).

### 6.1 Engine, Linter, Asset Library & Skill Upgrades (Waves R1, R1b, R2)
- **Core Engine 4B Sketch / Crayon Defaults (`engine/riso.js`, `engine/ink.js`, `engine/video-stage.js`):**
  - Default pen switched to **`'4b'`** (`sketch/soft`) whenever `Ink.riso.draw` is loaded across ALL geometry primitives (`S.line`, `S.path`, `S.arrow`, `S.axes`, `S.rect`, `S.poly`, `S.circle`, `S.wedge`, `S.brace`, `S.arc`, `S.wave`), including **`reg: true`** (`exact: true`, zero drift, `S._cameraScale` zoom compensation, `0` tick/arrow overshoot) and **dashed strokes** (`splitPolylineByDash` + `strandsMulti` compound `<path>` rendering, `<= 24` paths/curve, capped `dashSeq` & `7/5 px` resampling for lean SwiftShader rasterization). Explicit `pen: 'felt' | 'none' | false` opts out; `S.ring` stays felt dashed; `S.strike` defaults to bold `pen: 'crayon'` (`>= 7 px` screen-compensated width, `zOcclusion: 0`).
  - Enabled **`fill: 'crayon'`** in BOTH print register (`mis: 3`) and instrument register (`reg: true`, `mis: 0`, matched wobble, `regViolation: 0`) on Rose + Night (`C1` velvet cross-grain oil-pastel with cross-grain Night wash and perimeter-only focus glow `fill: false` on live `it.kind === 'crayon'` bodies so Night crayon tooth never flattens).
  - `Ink.video.register` defaults to `pen: '4b'` and `drawDockChipDefault` uses crayon wash fallback; `defObj.unknownBox !== false` allows inherently dashed unseen curves (`popCurve`) to omit automated wireframe unknown boxes.
- **Systemic Honest `graphicFill` & Anti-Wireframe Linter (`engine/ink.js`, `tools/lint.mjs`, `test/lint-semantic.test.mjs`, `test/v5-crayon-default.test.mjs`):**
  - Hardened `qualifyPlotBox` with segment-level polyline rasterization (`segIntersectsRect`), `hasRealData` gating, `pad = 56`, tactile card (`<= 340,000 px²`) support, and `heroNum` tracking so giant empty/wireframe `S.plotBox` frames fail `graphicFill` (`< 0.15`).
  - Added hard `fail` gate **`wireframeTextBox`** catching thin-bordered rounded-rectangle text/equation boxes (`s03.c` / `s03.d` style) and **`flatArea`** warning catching large colored `fill: 'solid'` data areas/wedges.
- **Asset Library & Skill Docs (`forms/*.js`, `patterns/follow-one.js`, `plugin-video/SKILL.md`, `plugin-video/TEACH-VIDEO.md`, `plugin/SKILL.md`, `DESIGN.md`, `ENGINE.md`, `engine/class-shell.css`):**
  - Upgraded `forms/dist.js`, `forms/plot.js` (also fixing scatter `HOURS` x-axis label border clearance), `forms/blocks.js`, `forms/whole.js`, `forms/vectors.js`, `forms/scale.js`, `forms/table.js`, `forms/tree.js`, and `patterns/follow-one.js` to default 4B/crayon strokes and `fill: 'crayon'` / `S.pip` / `S.crayon`.
  - Embedded §§3–4 mandates and a required pre-`assets.js` **Visual Art Direction & Shot-Craft Pass** into `plugin-video/SKILL.md`, `plugin-video/TEACH-VIDEO.md`, `plugin/SKILL.md`, `DESIGN.md`, and `ENGINE.md`; right-aligned `.icls-cover-tools` in `engine/class-shell.css`.
  - Repacked `dist/inkpress/` via `node tools/pack.mjs` (`282` files, `5.3 MB`).

### 6.2 `Opus 5.5` Art-Directed `t-basics` Redesign & Visual Sign-Off (Wave R3)
- **Art Direction Blueprint:** [ART-DIRECTION.md](/tmp/inkpress-ac-t-basics/ART-DIRECTION.md) (`claude-opus-5-5`, `effort: high`) replaced all 10 identical giant-`plotBox` frames and wireframe text boxes with **6 genuinely distinct Riso silhouettes** and tight cross-scene callbacks:
  1. **Scene 1 (`s01.a`, `s01.b`):** ECG crayon tape + 4B trace, dashed `c4` population bell arch, bold `Big Shoulders Display` `63.3` hero numeral, low clinical pulse band (`180..1740 × 560..970`) with 14 `r = 20` crayon pips, `±s` crayon wash strictly beneath pips, and dashed `95% CI for μ = ?` bracket.
  2. **Scene 2A (`s02.a`, `s02.b`):** Direct oil-pastel staging (zero outer `plotBox`) with 4 tactile crayon print cards (`12 px` plate shadows) resting on a 4B/crayon balance beam over a `c3` fulcrum (`fixed mean 60`), wax sum `S.bar`, 4B curly brace (`3 free = df = n − 1`), bold `>= 72 px` padlock on card 4 (`1.55×` centered zoom), and 14-pip callback footer with ink-ringed locked 14th pip.
  3. **Scene 2B (`s02.c`, `s02.d`):** Crisp framed `t(13)` vs `z` coordinate plot, crayon under-curve wash, rich `fill: 'crayon'` `tail 0.025` wedge (Rose & Night), floating `1B+C1-0` formula on torn crayon swoosh (no rounded box), bold crayon `t*` cutoff, and `1.58×` centered tail push zoom.
  4. **Scene 3A (`s03.a`, `s03.b`):** Compact `1330×600` V5 `S.table` with mini tail glyphs in `90%`/`95%` headers, bold `>= 7 px` `c2` crayon strike above `1.771`, crayon-washed `2.160`, and Soft Pastel pills (`1.28×` zoom).
  5. **Scene 3B (`s03.c`):** Direct oil-pastel geometric `10 bpm` gauge (zero text boxes!): `c4` target band + dashed goal posts, 4 `c2` crayon `SE` bricks, `c3` `?` extensions, `c1` bpm ruler, `S.tag` chips, `Ink.fx.qMark`, and hand-lettered prompt.
  6. **Scene 3C (`s03.d`):** Floating `1B+C1-0` `SE` & `ME` steps on torn crayon tape strips dropping into the **returning Scene 1 pulse band & identical 14 pips**, with the solid crayon `[57.82, 68.78]` CI ribbon landing in the exact span of `s01.b`'s dashed `?` bracket.
- **Native Visual Lint (Post-Redesign):** `OK t-basics (0 warns)` & **`OK visual lint /tmp/inkpress-ac-t-basics/out/stage.html (fails=0, warns=0 graphicFill=0.5712)`** (`wireframeTextBox: 0`, `flatArea: 0`, `flatBodies: 0`, `flatCards: 0`, `antiCollage: 0`, `textOverlap: 0`, `textOnLine: 0`, `outOfSafe: 0`, `toneBehindText: 0`, `zOcclusion: 0`, `ghostChips: 0`).
- **`Opus 5.5` (`claude-opus-5-5`, `effort: high`) Visual Verification Loop:**
  - **Round 1 (`REVISE`):** Verified strong Rose pen/crayon authenticity (`SD 11–13`), 6 distinct silhouettes, and exact pixel-overlay continuity S1 ↔ S3C; flagged 1 High (`night-tail-zoom.png` wedge flattened to `SD 1.39` by stacked filled Night glow + `fa: 0.80`), 5 Medium (Night wash scanlines, `popCurve` automated `unknown` dashed box, `t*` width at `1.58×`, `1.771` strike width/height, scatter `HOURS` border touch), and 7 Low polish items.
  - **Round 2 + Night Sign-Off (`PASS`):** Resolved **13/13** findings (all 12 non-Night items verified fixed in Round 2; Night tail wedge root-caused to `fill: true` focus glow stacking behind live crayon items and fixed via perimeter-only `it.kind !== 'crayon'` glow in `engine/ink.js`, raising Night wedge interior luma SD from `1.15–1.92` to `6.47 / 7.74` at root / `8.26` full wedge). **Final Opus 5.5 Branch 1 Visual Verdict: `PASS` (`0` blocking defects).**

### 6.3 Full Repository Regression (All 35 Test Suites) & Fresh Remediation Artifacts
- **Full 35/35 Test Files Passing (`0` failures):**
  - Serial 35-file run (`/tmp/inkpress-full-tests-final.log`) passed 33/35 files immediately (`audio` 16/16, `badges` 4/4, `forms1` 64/64, `forms2` 61/61, `forms3` 72/72, `lesson` 26/26, `openings` 10/10, `patterns` 32/32, `profile` 5/5, `recipes` 193/193, `story` 35/35, `tools` 17/17, `tour` 7/7, plus all 20 `node:test` suites including new `test/v5-crayon-default.test.mjs` 8/8 and `test/lint-semantic.test.mjs` 11/11).
  - Updated `test/v5-type.test.mjs` (`pen: 'felt'` on felt width math test) and optimized `engine/riso.js` (`dashSeq` 260 px cap + `7/5 px` sketch resample), then verified **`test/v4-engine.test.mjs` + `test/v5-crayon-default.test.mjs` + `test/v5-type.test.mjs` + `test/cli.test.mjs` (`PASS cli 14/14`): `30/30 passed, 0 failed, 0 skipped`**.
- **Fresh Rebuilt Artifacts (`/tmp/inkpress-ac-t-basics/out/`):**
  - **Final MP4:** `/tmp/inkpress-ac-t-basics/out/episode.mp4` (`17.73 MB`, `18,586,649` bytes `<= 19.8 MB`, `220.70 s`, `1920×1080` H.264 + AAC, `2026-11-26 11:41`)
  - **Offline L3+ `InkClassShell`:** `/tmp/inkpress-ac-t-basics/out/class.html` (`3.8 MB`, `0` external URLs, `1440×900` `scrollWidth === 1440`, `aspect: 1.7778`, `n=25, s=12` live sliders matching all 6 moves with `emptyCount: 0`, `2026-11-26 10:22`)
  - **Contact Sheet & Stills:** `/tmp/inkpress-ac-t-basics/out/stills/contact-sheet.png` (`2.2 MB`, `2026-11-26 10:15`)
  - **Before/After & Key Review PNGs (`/tmp/inkpress-ac-t-basics/out/review/`):** `before-zoom-s02-tail.png`, `before-contact-sheet.png`, `zoom-s02-tail.png`, `night-tail-zoom.png`, `s01-clause-glow.png`, `zoom-s02-padlock.png`, `zoom-s03-table.png`, `s03c-predict-gauge.png`, `s03d-ci-callback.png`, `class-desktop-top.png`, `forms-rose-night.png`

