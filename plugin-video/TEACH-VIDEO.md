# Inkpress Video Authoring & Pedagogy Manual (`TEACH-VIDEO.md`)

Read once per episode before editing `SPINE.md`, `assets.js`, and `episode.json`. Covers ONLY author choices: voice, visual-proof pedagogy, composition, timing, schema, story lint, and Gate 6. (Auto-defaults handle pastel ground, 4B pen, crayon grain, Night fill scaling, symbol-island typography, z-order, loudness DSP, and visual lint — see `DESIGN.md` / `ENGINE.md`.)

**Golden Rule:** Minimal stage text never means minimal information — draw crisp registered (`S.g({ reg: true })`) data/anatomy, prove every causal/geometric claim in motion on screen, cut into the mechanism doing the work, and speak warmly and unhurriedly.

## 1. Voice, Pedagogy & Visual-Proof Rules

1. **Friend-Over-Coffee Voice:** Speak to a half-tired listener with relatable tension (*"pause with me for a second — this is where almost everyone grabs the wrong number"*, *"your brain naturally goes..."*), warm phrasing, and check-ins (*"right?"*, *"here's the wild part"*, *"what I mean by that is..."*, *"all that really means is..."*). Never read clipped bullets aloud.
2. **Keep Real Technical Terms + Generous Unpack:** Never hide vocabulary — name the exact class/paper term, then immediately unpack it conversationally with intuition + visual motion.
3. **Calm Divided Beats & Dwell (`calm-tutor`):** Never cram formula update + cutaway + resolution into one beat — split into separate calm beats (`~3–5` lines, **`30–65` words**; warn `< 20`/`> 75`, fail `> 90`) with **`[pause 0.7]`** (`0.60–0.80 s`) after new quantities/cuts. Locked `calm-tutor`: Kokoro `af_heart` **`rate: 0.92`**, **`[120, 162]` WPM** (draft/adaptive `145`), **`leadSec: 0.30`** + **`holdSec: 1.20`** = **`1.50 s`** gaps (`resultHoldSec: 1.60`, `predictHoldSec: 5.50`, `computeHoldSec: 6.50`), `--sfx subtle`, clean `captions.vtt` (isolate `pronounce`). Verify cadence, pauses, and cuts on `--format clip --first 1`.
   - **Transitions & Dwell:** `replace`/`solo` `~1.70–1.80 s` (`0.60` retire + `0.20–0.30` breath + `0.90` enter), `cutaway` `~0.90 s` (return `0.85 s`, `hardCut` `0 s`), `reveal` `0.40 s`. Enforce **`<= 2` full-stage transitions/beat**; major states need **`>= 1.5 s` dwell** (target `>= 2.2–2.5 s`, warn `< 2.2 s`), MUST enter `< voiceEnd` (no skipped frames), **`holds.postSec >= 0.8 s`** (warn `< 1.0 s`, target `1.20`/`1.60 s`). Formula beats need **`>= 4.0 s` dwell** (target `>= 4.5 s`, warn `< 4.5 s`) and **NO mid-beat multi-state overwrite**.
4. **BINGO Rule (Zero Unshown Mental Math):** Never park on a static table/card during causal, spatial, geometric, area, or comparative claims (*mirror, split, shrink, stretch, explode, push outward, spill, overlap, project, rotate, fold, bind, cancel, widen/narrow, leaves X%*). Prove change via active cuts/zooms bound in `shows[]` (`kind: "contrast"`/`"cutaway"`) on a geometry/mechanism part.
5. **Micro-Mechanism Cutaways:** Never teleport Input -> Output. Cut/zoom directly into the engine doing the work and bind `shows[]` with `cutaway: true` or `kind: "cutaway"`.
6. **Formula-First Provenance + 4 Angles:**
   - **Provenance:** Concrete study/toy -> symbolic recipe (`formulaPart`) before plugged numbers -> operand `clause:i` `subCues` (`{ provenance: { symbol, meaning, color } }`) locked to Symbol Ledger, naming value + meaning aloud (*"9.5, sample SD of individuals, over root 14, sample size"*). Waived to 1-clause anchor when `learner.yaml` `knows >= 2` (`meta.prereqKnows >= 2`).
   - **4 Angles** (fold into scenes, `<= 3` new ideas/ep; `meta.angles`/`angles[]`): **Logical** (cause->effect), **Mathematical** (recipe+provenance), **Visual** (color tokens, spotlight, rejection strike), **Geometrical** (area/length/slope/overlap/projection moving).

**5-Move Beat Structure (Anti-Fade):** **(1) Hook** misconception -> **(2) Name** real term -> **(3) Unpack** conversationally -> **(4) Walk** logic/math (formula-first + provenance) -> **(5) Prove visually** via back-and-forth cuts + micro-mechanism cutaway.

## 2. Calibration Anchors (Voice Rhythm & Cross-Domain Cutaways)

### 2.1 Bad vs. Good — Voice & Visual-Proof Contrast
- **BAD (Clipped + Parked Table):** *"For a 95% two-sided CI (`df = 13`), do not pick `1.771` under `0.05` because mirroring `0.05` leaves `90%`. Pick `2.160` under `0.025`."* Stage parked on `tTable` — unshown mental math.
- **GOOD (Friend-Over-Coffee + Active Cutaway):** *"Pause with me for a second — that one point seven seven one under point zero five is the classic trap. `[pause 0.6]` Put point zero five on the right and mirror point zero five on the left, and you've lost ten percent total — leaving only ninety percent in the middle, right? Not ninety-five. `[pause 0.7]` So we cross it out, step over to **two-sided** point zero two five per tail — all that really means is splitting five percent fairly across both ends — `[pause 0.6]` and lock in two point one six zero as our **critical value**, `t*`."*
  - *Stage:* `clause:0` zooms `1.771` (`tTable`) -> `clause:1` **hard cutaway (`cutaway: true`, `replace`) to `tCurveAuc`** mirroring `0.05+0.05=10%` and shrinking middle to `90%` -> `clause:2` **snaps to `tTable`**, `c2` strike (`4A`) on `1.771`, slides to `0.025`, spotlights `2.160` (`F4-C`).

**Voice-rhythm anchors:** *"pause with me for a second — ..."* | *"your brain naturally goes..."* | *"right?"* | *"here's the wild part:"* | *"what I mean by that is..."* | *"all that really means is..."* | *"sounds great — except look underneath..."*

### 2.2 Cross-Domain Cutaway Pattern Table (Anchors, Never Templates)
Invent your subject's native cutaway and set a geometry/mechanism `kind` in `assets.js`:

| Domain | Teleportation (BAD) | Native Cutaway + Visual Proof (GOOD) | `assets.js` `kind` |
|---|---|---|---|
| **Statistics** (`t`-CI) | Park on `t`-table, say *"leaves 90%"*, jump to `2.160`. | Zoom `1.771` -> cutaway `t(13)` shading `0.05+0.05` (`90%` belly) -> snap back, strike `1.771`, spotlight `2.160`. | `table` <-> `curve` / `tail` |
| **ML** (Softmax `T`) | Jump `logits [4,2,1]` -> `probs [84%,11%,4%]`. | Logit bars -> **`e^x` ramp** (`4->54.6`, `2->7.4`, `1->2.7`; `z/0.5` explodes `e^8`) -> prob bars (`T=0.5` vs `3.0`). | `bars` <-> `ramp` |
| **Medicine / Bio** (ROC / Enzymes) | `95% accurate` card -> static ROC; or `S -> P`. | Threshold fence on overlap curves <-> live ROC dot (zoom healthy `FPR`); or pocket closing to lower barrier. | `overlap` <-> `roc` / `enzyme` / `pocket` |
| **Linear Algebra** (PCA) | Covariance table + *"collapses onto PC1"*. | Cut to 2D cloud + eigenvector axis -> drop perpendicular projections onto 1D subspace line. | `table` <-> `subspace` / `projection` |
| **Physics / Waves** | Two equations -> *"cancels to zero"*. | Stack phase-shifted waves -> cutaway aligning crest over trough with sum arrows flattening to zero. | `wave` / `spectrum` |

## 3. Composition, Visual Choices & Stage Craft

- **Solo-Hero & Lifecycle (Anti-Collage):** One bold hero is first-class; keep **`<= 2` active boxed panels**, no dimmed non-landmark lingering `>= 2` beats. Sequence with `solo: ["next"]`, `retire: ["old"]` (`0.6 s` fade+drift), `replace: { out, in, breathSec: 0.3 }`, or `dockChip: { id, corner, w, h, label, value }` (`<= 12%` safe area).
- **Nothing Behind Text:** Text/equations sit on the pastel plate. **`S.plotBox` is an invisible layout/lint region only**; real objects (`S.table`, cards, blocks, rulers, beam) stay; **zero tape, patches, wireframe rounded-rect boxes, or capsules** behind text (`heroPatch` retired; accent bars `<= 30 px` stay).
- **Visual Roles:**
  - **Focus (`F4-C`):** Baseline-centered `1.08×` spotlight (reserve room so siblings don't shift), sibling dim (`0.38` Rose / `0.42` Night), crisp pointer arrow — zero box/pill/blur.
  - **Labels (`L3`):** Bare crayon type + at most one partial underline/leader, `>= 28 px` clear zone, **zero capsule `S.tag`**. Qualified labels `{ qual: true }` (`<= 7` words = 1 unit of 12-word stage cap).
  - **Math & Fills:** Stacked `\dfrac` only (never `\frac` or `/`). Distinguish curves by **hue AND dash**. Use `fill: "crayon"` (`{ wash: true }` under pips/axes; flat `fill: "solid"` only for knockouts, tiny cells, `<= 0.14` tracks).
  - **Rejection (`4A`):** Opposer `c2` diagonal strike (`S.strike`/`rejected`) **above** readable `70%` digits + bare `L3` `c2` callout (KaTeX: `{ rejected: true, rejectTok: 'c2' }`).
  - **Camera (`5A+`):** `3–5` pushes/ep, `<= 2` macros (`preset: "macro"`, `1.6–2.2×`, `brackets: true`, no `"cut n / N"`), `detail`/`tail` (`1.35–1.65×`), `"wide"` auto-reset (`holdAcrossBeats: true`), `A -> B -> A` memory, `landmarks` exempt from dim. Never zoom + swap data driver in one beat.
  - **L3+ Class (`6A+`):** 9-section offline `InkClassShell` (`rose`+`night`), varied layouts (`standard|compact|spacious|callout|comparison|solo-hero`), live `toy.compute` knobs, per-move Kokoro Listen `.mk` sync, mobile `⤢ Expand >= 820 px`, zero stretch.
- **Motion & Timing Contract (`assets.js` `draw(S, pState, ctx)`):**
  - **`ctx`:** `t`, `beatT`, `beatDur`, `beatP` (`0..1`), `speechP` (`0..1`), `clause` (`null|obj`), `clauseIdx` (`-1..n-1`), `clauseT`, `clauseDur`, `clauseP` (`0..1`), `sub(a, b, ease)`, `subSpeech(a, b, ease)` (easings `'lin'|'io'|'out'|'in'|'back'|'spring'`), `motion` (`=== Ink.motion`).
  - **`pState`:** `t`, `age` (`t - enteredAt`), `prog` (`0..1` over `enteredAt -> nextRetireAt || beat.voiceEnd`, fallback `beatP`), `enteredAt`, `nextRetireAt`, plus mirrored `beatT`, `beatDur`, `beatP`, `speechP`, `clauseIdx`, `clauseP`.
  - **NEVER invent timing props** (`ctx.progress`, `pState.progress`, `ctx.time`) — drive motion strictly from `ctx.beatP`/`speechP`/`clauseP`/`sub`/`subSpeech` or `pState.prog`. Use `ctx.motion` (`subSpan`, `tweenValue`, `followCurve`, `stepPath`, `drawStepPath`, `drawRollAlong`, `morphPts`) or `subCues[*].cues` (`Ink.cue(['fx', id, target, opts])`: `stepPath`, `bouncePath`, `rollAlong`, `morphShape`) — full `reg: true`, deterministic, `>= 34 px` API in `plugin-motion/SKILL.md`.
- **Safe Area & 5 Templates** (`1920×1080`, safe `[84..1836,84..996]`, `graphicFill >= 55%`/fail `< 45%`, icons `>= 48 px`, label gap `>= 12 px`, group gap `>= 48 px`; never repeat 3×): `T1` `{120,110,1680,800}` | `T2` `{84,96,1160,888}`+KaTeX `x 1300..1836` | `T3` `L {84,144,792,796}`/`R {972,144,864,796}` (`96 px` gap) | `T4` `{84,84,1752,620}`+worked `y 744..996` | `T5` `{84,86,1752,904}`.
- **Shot-Craft Table (`SPINE.md` BEFORE `assets.js`):**

| Scene | Template & Ground | Hero & Metaphor | Cutaway / Proof | Riso Primitives | Callback |
|---|---|---|---|---|---|
| `s01` | `T5` pastel plate | Concrete study setup | — | `S.pip`, `F4-C`, `L3` | Sets recurring marks |
| `s03` | `T3` / Back-and-Forth | Working mechanism | Active `kind: "cutaway"` + snap-back | `S.table`, `S.crayon`, `S.strike`, `F4-C` | Echoes `s01` hues |

- **Scene 1 (`<= 45 s`), Zero Spoilers & Predict Stops:** No roadmaps or cold Greek: concrete study + hook -> `unknown` + `?` -> summary 1 -> summary 2 -> `release: true`. Never reveal derived answers early (`±t*`). Use `think: { prompt, target }` or `stop: true` (`5.50 s` hold) before hard turns; completed worked rows `0.62` alpha.

## 4. Shapes × Story Styles & Series Scope

- **Shapes:** `build-by-hand` (data->toy->geometry->provenance) | `follow-the-data` (input->cutaway stages->output) | `ground-up` (break->fix->limit).
- **Styles:** `trace-one` | `break-first` (`c2` strike->repair) | `side-by-side` (contrast) | `zoom` (`wide`->`1.35–2.2×`->`A->B->A`) | `build-and-break` (build->trap+stop).
- **Scope (`<= 3` new ideas/ep):** Split larger topics into What/How/Why (`ink series plan`); `part >= 2` MUST set `reachBack` metadata + `think: { reachBack: true }` in scenes 1–3.

## 5. Package, `episode.json` Skeleton & Story Lint

`<ep>/`: `episode.json`, `SPINE.md`, `toy.mjs`->`numbers.json`, [`facts.json`], `assets.js` (`{ kind, box, plotBox, layers|draw, math, label }`), `scenes/s01.js...`, `narration/` (`cues.json`, `clips/`), `audit-gate6.json`, `out/` (`stills/`, `clip.mp4`, `episode.mp4`, `captions.vtt`, `class.html`).

```json
{
  "meta": { "id": "t-basics-p1", "title": "Why t sits wider than z", "part": 1, "shape": "build-by-hand", "style": "build-and-break", "prereqKnows": { "se": 1 }, "angles": { "logical": ["s03.0a"], "mathematical": ["s03.d1"], "visual": ["s03.b"], "geometrical": ["s03.b"] } },
  "series": { "part": 1 },
  "audio": { "preset": "calm-tutor", "engine": "kokoro", "voice": "tutor", "rate": 0.92, "adaptiveWpm": true },
  "pronounce": { "x̄": "x bar" },
  "scenes": [{ "id": "s03", "layout": "solo", "landmarks": ["axis"], "beats": [
    { "id": "s03.b", "angles": ["visual", "geometrical"],
      "narration": "Pause with me — 1.771 under 0.05 is the trap. [pause 0.6] Mirror 0.05 left and 90% stays in the middle. [pause 0.7] Strike it and pick 2.160 as t*.",
      "shows": [{ "claim": "zoom 1.771", "target": "tTable", "at": "clause:0" }, { "claim": "cutaway t(13) 90% middle", "kind": "cutaway", "cutaway": true, "target": "tCurveAuc", "at": "clause:1" }, { "claim": "strike 1.771, spotlight 2.160", "target": "tTable", "at": "clause:2" }],
      "subCues": [
        { "at": "clause:0", "solo": ["tTable"], "focus": ["tTable"], "camera": { "target": "tTable", "preset": "detail", "zoom": 1.4 } },
        { "at": "clause:1", "replace": { "out": ["tTable"], "in": ["tCurveAuc"], "breathSec": 0.2 }, "focus": ["tCurveAuc"], "camera": { "target": "tCurveAuc", "preset": "tail", "zoom": 1.5 } },
        { "at": "clause:2", "replace": { "out": ["tCurveAuc"], "in": ["tTable"], "breathSec": 0.2 }, "rejected": ["tTable"], "focus": ["tTable"], "camera": "wide" },
        { "at": "post", "release": true }
      ], "holds": { "leadSec": 0.30, "postSec": 1.60 } },
    { "id": "s03.d1", "concept": "se", "formulaPart": "seFormula", "angles": ["mathematical"],
      "narration": "SE equals s over root n. [pause 0.7] Plug in {sample.s}, sample SD, [pause 0.7] over root {sample.n}, sample size, giving {calc.se}.",
      "shows": [{ "claim": "SE recipe", "target": "seFormula", "at": "clause:0" }, { "claim": "plugged SE", "target": "seWorked", "at": "clause:1" }],
      "subCues": [
        { "at": "clause:0", "reveal": ["seFormula"], "focus": ["seFormula"] },
        { "at": "clause:1", "reveal": ["seWorked"], "focus": ["seWorked"], "provenance": { "symbol": "s", "meaning": "sample SD", "color": "c2" } },
        { "at": "clause:2", "focus": ["seWorked"], "provenance": { "symbol": "n", "meaning": "sample size", "color": "c1" } },
        { "at": "post", "release": true }
      ], "holds": { "leadSec": 0.30, "postSec": 1.60 } }
  ] }],
  "class": {
    "cover": { "kick": "Part 1", "title": "Why t sits wider than z", "lead": "...", "legend": [["c1", "n", "sample size", "n"]] },
    "knobs": [{ "id": "n", "tex": "n", "min": 4, "max": 40, "step": 1, "value": 14, "color": "c1", "digits": 0 }],
    "moves": [{ "id": "m1", "fig": 1, "beatId": "s03.b", "audioBeat": "s03.b", "cueAt": "end", "say": "...", "formulaOrigin": { "title": "...", "body": "..." } }],
    "l3": {
      "knows": 1, "answer": { "title": "Short answer", "say": "...", "layout": "standard" },
      "refreshers": [{ "id": "r1", "concept": "sd", "title": "Sample SD", "body": "...", "tex": "s = {sample.s}" }],
      "worked": { "layout": "spacious", "rows": [{ "id": "se", "step": "SE", "prefix": "SE =", "color": "c3", "pluggedTex": "\\dfrac{{sample.s}}{\\sqrt{{sample.n}}}", "result": "{calc.se}" }] },
      "breaks": { "layout": "callout", "say": "...", "moveId": "m1", "errata": [{ "courseSays": "...", "convention": "...", "whatWeUse": "..." }] },
      "doNotConfuse": { "layout": "comparison", "leftHeader": "SD", "rightHeader": "SE", "rows": [{ "this": "...", "that": "..." }] },
      "examAngles": [{ "id": "ex1", "kind": "REVERSED", "fig": 1, "hold": true, "q": "... (?)", "a": "..." }],
      "ruleSentence": { "text": "..." },
      "symbolLedger": [{ "key": "s", "tex": "s", "name": "sample SD", "now": "{sample.s}", "unit": "bpm", "color": "c2" }],
      "readNext": "...", "provenance": { "claim": "...", "evidence": "...", "uncertainty": "...", "unknown": "..." },
      "sources": [{ "title": "SPINE", "where": "SPINE.md" }]
    }
  }
}
```
*(Clause spotlight leads `0.12 s`; `--draft` estimates `145 WPM` + `[pause X]`.)*

### Story Lint Rules (`cli/video-lint.mjs`)
| Rule | Severity | How to Pass |
|---|---|---|
| `static-table-causal-claim` | Error | Causal/spatial/geometric/dynamic beat binds `shows[]` (`kind: "contrast"`/`"cutaway"`/`cutaway: true`) to a geometry/mechanism part (`curve`, `plot`, `ramp`, `roc`, `subspace`, `enzyme`, `wave`, `mechanism`). |
| `mechanism-cutaway-present` | Error (final/G6) | Math transforms, worked equations, or lookup traps need `>= 1` `shows[]` with `cutaway: true` or `kind: "cutaway"`. |
| `formula-provenance-missing` | Error (`< 2`) | Pair plugged numeric math with `formulaPart` + operand `subCues` (`{ provenance: { symbol, meaning, color } }`). |
| `four-angle-coverage` | Error (final) | Map `logical`, `mathematical`, `visual`, `geometrical` via `meta.angles` or beat `angles[]` to valid beat IDs. |
| `calmPacing` | Warn / Error | Spoken WPM passes `[120, 162]`, warns outside, fails `< 110` or `> 175` (`--rate 0.92`). |
| `beat-visual-cramming` | Error | `<= 2` transitions/beat (or `>= 3` states avg `>= 3.0 s` dwell); split formula, cutaway, and resolution into separate beats. |
| `formula-beat-dwell` | Error / Warn | Formula dwell `>= 4.0 s` (`< 3.5 s` total fail; target `>= 4.5 s`, warn `< 4.5 s`); NO mid-beat multi-state overwrite. |
| `beat-state-dwell` | Error / Warn | State dwell `>= 1.5 s` (target `>= 2.2–2.5 s`, warn `< 2.2 s`), enters `< voiceEnd` (no skipped frames), `holds.postSec >= 0.8 s` (`1.20`/`1.60 s`). |

## 6. Gate 6 Audit (`audit-gate6.json`) & Quality Checks

Requires `<ep>/audit-gate6.json` passing `ink video audit <ep> --check-gate6` from a fresh-eyes reviewer:

```json
{ "schemaVersion": 2, "verdict": "PASS", "reviewer": { "model": "<model>", "role": "fresh-eyes pedagogical & visual critic" }, "unresolvedHigh": 0, "defects": [],
  "pillars": { "sayItShowIt": "PASS", "firstPrinciples": "PASS", "qualifiedNaming": "PASS", "calmPacing": "PASS", "fullPlateCraft": "PASS", "l3ClassFidelity": "PASS", "zeroImagination": "PASS", "fourAngleIntuition": "PASS" } }
```
- **6 Core Pillars:** `sayItShowIt` (`±0.25 s`, zero spoilers, `4A` `> 70%`) | `firstPrinciples` (study->provenance, `<= 3` ideas, break, `part >= 2` `reachBack`) | `qualifiedNaming` (terms kept+unpacked, *"of what"*) | `calmPacing` (`30–65` w, `[pause 0.7]`, `[120, 162]` WPM, 1-min clip, clean VTT) | `fullPlateCraft` (pastel, `>= 55%` fill, `F4-C`, bare `L3`, nothing behind text, `<= 2` panels, `5A+`) | `l3ClassFidelity` (9 sections, live knobs, Listen sync, expand `>= 820 px`, no stretch).
- **2 Story Checks:** `zeroImagination` (zero static-table causal/geometric speech + `>= 1` cutaway) | `fourAngleIntuition` (all 4 angles proven & mapped).

**Anti-AI-Slop (reject):** static table/card during causal/geometric speech; Input->Output teleportation; cold math (`knows < 2`); clipped bullets/jargon; capsules, backdrops/patches, wireframe boxes, flat area fills; `>= 3` cards or lingering dimmed panels; crammed beats/formulas or skipped states; hype (*"amazing"*, *"powerful"*, *"magic"*, *"simply"*, *"just"*, *"let's dive in"*), roadmaps, burned subtitles, spoilers, `a / b`, `[pause]`/phonetic VTT leaks.

**Five-Second Frame Test:** (1) **Finger:** spot focus `< 1 s`? (2) **Zero-Imagination:** spoken geometry/mechanism moving now? (3) **Squint:** at `25%`, context/structure/subject separate? (4) **Paper:** Riso ink on pastel — zero white/blur/capsules/chrome? (5) **Truth:** one provenance, one truth, one geometric twin per number?
