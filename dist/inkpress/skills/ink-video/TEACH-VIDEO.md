# Inkpress Video Authoring & Pedagogy Manual (`TEACH-VIDEO.md`)

Read once per episode before editing `SPINE.md`, `assets.js`, and `episode.json`. Covers ONLY author choices: voice, visual-proof pedagogy, composition, timing, schema, story lint, and Gate 6. (Pastel plate ground, 4B pen, crayon fill grain, Night fill scaling, symbol-island typography, render z-order, audio loudness DSP, and visual lint checks run automatically — see `DESIGN.md` and `ENGINE.md`.)

**Golden Rule:** Minimal stage text never means minimal information — draw crisp registered (`S.g({ reg: true })`) data/anatomy, prove every causal/geometric claim in motion on screen, cut into the mechanism doing the work, and speak warmly and unhurriedly.

## 1. Voice, Pedagogy & Visual-Proof Rules

1. **Friend-Over-Coffee Voice:** Speak to a half-tired, reluctant listener. Open with relatable tension (*"pause with me for a second — this is where almost everyone grabs the wrong number"*, *"your brain naturally goes..."*), use warm slightly expansive human phrasing, and add check-ins (*"right?"*, *"here's the wild part"*, *"what I mean by that is..."*, *"all that really means is..."*). Never read clipped textbook bullets aloud.
2. **Keep Real Technical Terms + Generous Unpack:** Never hide real vocabulary. Mandatory 2-step move: name the exact term learners meet in class/papers -> immediately unpack it conversationally with intuition + visual motion.
3. **Calm Divided Beats (`calm-tutor`):** Never cram two conceptual turns into one beat. Split into `~3–5` spoken lines / **`30–65` spoken words** (warn `< 20` or `> 75`, fail `> 90`). Use **`[pause 0.7]`** default (`0.60–0.80 s`) after new quantities, clause shifts, or cuts. Locked targets: Kokoro `af_heart` **`rate: 0.92`**, spoken WPM **`[120, 162]`** (adaptive target `145`), **`leadSec: 0.30`** + **`holdSec: 1.20`** = **`1.50 s`** inter-beat gaps (`resultHoldSec: 1.60`, `predictHoldSec: 5.50`, `computeHoldSec: 6.50`), `--sfx subtle`. Keep `pronounce` isolated to TTS so `captions.vtt` never leaks `[pause]` or phonetics. Verify cadence, pauses, and cuts together on a **~1-minute visual-sync clip** (`--format clip --first 1`) before full render.
4. **BINGO Rule (Zero Unshown Mental Math):** Never park the viewer on a static table or equation card while making causal, spatial, geometric, area, or comparative claims (*mirror, split, shrink, stretch, explode, push outward, spill, overlap, project, rotate, fold, bind, cancel, widen/narrow, leaves X% in the middle*). Show the change physically via active cuts, zooms, and back-and-forth switches bound in `shows[]` (`kind: "contrast"` or `kind: "cutaway"`) targeting a geometry/mechanism part.
5. **Micro-Mechanism Cutaways:** Never teleport Input -> Output. Cut/zoom directly into the engine doing the work and bind `shows[]` with `cutaway: true` or `kind: "cutaway"`.
6. **Formula-First Provenance + 4 Angles:**
   - **Provenance:** Concrete study/toy first -> symbolic/plain-words recipe (`formulaPart`) before any plugged number -> operand-by-operand `clause:i` `subCues` with `{ provenance: { symbol, meaning, color } }` color-locked to the Symbol Ledger, naming both value and meaning aloud (*"9.5, our sample SD of individuals, divided by root 14, our sample size"*). Waived to a 1-clause anchor (*"Recall `SE = s / √n`..."*) when `learner.yaml` `knows >= 2` (`meta.prereqKnows >= 2`).
   - **4 Angles** (fold into existing scenes, `<= 3` new ideas/ep; declare via `meta.angles` or beat `angles[]`): **Logical** (cause -> effect), **Mathematical** (recipe + provenance), **Visual** (color-locked tokens, spotlight, rejection strike), **Geometrical** (area/length/slope/overlap/projection moving on screen).

**Mandatory 5-Move Beat Structure (Anti-Fade Contract):** Every core teaching beat sequence executes: **(1) Hook** a misconception/tension -> **(2) Name** the real technical term -> **(3) Unpack** conversationally -> **(4) Walk** logic/math out loud (formula-first + provenance) -> **(5) Prove visually** via back-and-forth cuts + micro-mechanism cutaway.

## 2. Calibration Anchors (Voice Rhythm & Cross-Domain Cutaways)

### 2.1 Bad vs. Good — Voice & Visual-Proof Contrast
- **BAD (Clipped Textbook + Parked Table):** *"For a 95% two-sided CI (`df = 13`), do not pick `1.771` under `0.05` because mirroring `0.05` leaves `90%`. Pick `2.160` under `0.025`."* Stage stays parked on `tTable` — unshown mental math.
- **GOOD (Friend-Over-Coffee + Active Cutaway):** *"Pause with me for a second — that one point seven seven one under point zero five is the classic trap. `[pause 0.6]` Put point zero five on the right and mirror point zero five on the left, and you've lost ten percent total — leaving only ninety percent in the middle, right? Not ninety-five. `[pause 0.7]` So we cross it out, step over to **two-sided** point zero two five per tail — all that really means is splitting five percent fairly across both ends — `[pause 0.6]` and lock in two point one six zero as our **critical value**, `t*`."*
  - *Stage:* `clause:0` zooms onto `1.771` in `tTable` -> `clause:1` **hard cutaway (`cutaway: true`, `replace`) to `tCurveAuc`** mirroring `0.05 + 0.05 = 10%` and visibly shrinking the center belly to `90%` -> `clause:2` **snaps back to `tTable`**, slashes `c2` strike (`4A`) over `1.771`, slides to `0.025`, and spotlights `2.160` (`F4-C`).

**Voice-rhythm anchors:** *"pause with me for a second — ..."* | *"your brain naturally goes..."* | *"right?"* | *"here's the wild part:"* | *"what I mean by that is..."* | *"all that really means is..."* | *"sounds great — except look underneath..."*

### 2.2 Cross-Domain Cutaway Pattern Table (Calibration Anchors — Never Templates)
Treat these strictly as **calibration anchors, never templates**. Invent the cutaway native to your subject and assign a geometry/mechanism `kind` in `assets.js`:

| Domain | Teleportation (BAD) | Native Micro-Mechanism Cutaway + Visual Proof (GOOD) | `assets.js` `kind` |
|---|---|---|---|
| **Statistics** (`t`-CI) | Park on `t`-table, say *"leaves 90%"*, jump to `2.160`. | Zoom `1.771` -> cutaway `t(13)` curve shading `0.05 + 0.05` (`90%` belly) -> snap back, strike `1.771`, spotlight `2.160`. | `table` <-> `curve` / `tail` |
| **ML** (Softmax `T`) | Jump `logits [4,2,1]` -> `probs [84%,11%,4%]`. | Logit bars -> **`e^x` ramp** (`4->54.6`, `2->7.4`, `1->2.7`; `z/0.5` explodes `e^8`) -> back to probability bars (`T=0.5` vs `3.0`). | `bars` <-> `ramp` |
| **Medicine / Bio** (ROC / Enzymes) | `95% accurate` card -> static ROC; or `S -> P`. | Sliding threshold fence on overlapping curves <-> live ROC dot tracing arch (zoom into healthy-tail `FPR` spill); or binding pocket closing to lower activation barrier. | `overlap` <-> `roc` / `enzyme` / `pocket` |
| **Linear Algebra** (PCA) | Covariance table + *"collapses onto PC1"*. | Cut to 2D cloud + eigenvector axis -> drop perpendicular projections onto the 1D subspace line. | `table` <-> `subspace` / `projection` |
| **Physics / Waves** | Two wave equations -> *"cancels to zero"*. | Stack phase-shifted waves -> cutaway aligning crest over trough with sum arrows flattening amplitude to zero. | `wave` / `spectrum` |

## 3. Composition, Visual Choices & Stage Craft

- **Solo-Hero & Sequential Lifecycle (Anti-Collage):** One bold hero on the plate is first-class. Keep **`<= 2` active boxed panels** and never leave a dimmed full-size non-landmark panel lingering across `>= 2` beats. Sequence with `solo: ["next"]`, `retire: ["old"]` (`0.6 s` fade+drift), `replace: { out, in, breathSec: 0.3 }`, or `dockChip: { id, corner, w, h, label, value }` (`<= 12%` safe area).
- **Nothing Behind Text:** Text, labels, and equations sit directly on the pastel plate. **`S.plotBox` is an invisible layout/lint region only** (draws no box/fill). Real drawn objects (`S.table`, cards, blocks, rulers, beam) stay; **zero tape, patches, wireframe rounded-rect boxes, or capsule tags** behind text/equations (`heroPatch` retired; thin accent bars `<= 30 px` stay).
- **Visual Roles:**
  - **Focus (`F4-C`):** Baseline-centered `1.08×` spotlight (reserve room so siblings don't shift), sibling dim (`0.38` Rose / `0.42` Night), crisp pointer arrow — zero box/pill/blur.
  - **Labels (`L3`):** Bare crayon type + at most one partial underline/leader, `>= 28 px` clear zone, **zero capsule `S.tag`**. Mark qualified stage labels `{ qual: true }` (`<= 7` words = 1 unit against 12-word stage cap).
  - **Math & Fills:** Stacked `\dfrac` only (never `\frac` or inline `/`). Distinguish multiple curves by **hue AND dash**. Use `fill: "crayon"` (`{ wash: true }` under pips/axes; reserve flat `fill: "solid"` for paper knockouts, tiny pixel cells, or tracks `<= 0.14` alpha).
  - **Rejection (`4A`):** Opposer-hue `c2` diagonal strike (`S.strike` / `rejected: [...]`) strictly **above** readable `70%` digits + bare `L3` `c2` callout (HTML KaTeX: `{ rejected: true, rejectTok: 'c2' }`).
  - **Camera (`5A+`):** `3–5` pushes/ep, `<= 2` macro cuts (`preset: "macro"`, `1.6–2.2×`, `brackets: true`, no `"cut n / N"` text), `detail`/`tail` (`1.35–1.65×`), `"wide"` auto-reset (`holdAcrossBeats: true` to keep), `A -> B -> A` memory, `landmarks: [...]` exempt from dim. Never zoom and change a data driver in the same beat.
  - **L3+ Class (`6A+`):** 9-section offline `InkClassShell` (`rose` + `night`), varied section layouts (`standard | compact | spacious | callout | comparison | solo-hero`), live `toy.compute` knobs, per-move Kokoro Listen `.mk` sync, mobile `⤢ Expand >= 820 px`, zero `16:9` stretching.
- **Safe Area & 5 Layout Templates** (`1920 × 1080`, safe `[84..1836, 84..996]`, `graphicFill >= 55%` / fail `< 45%`, icons `>= 48 px`, label gap `>= 12 px`, group gap `>= 48 px`; never repeat a template 3 scenes straight):
  - `T1` Solo hero `{120,110,1680,800}` | `T2` Hero `{84,96,1160,888}` + KaTeX `x 1300..1836` | `T3` Split `L {84,144,792,796}` / `R {972,144,864,796}` (`96 px` channel) | `T4` Hero `{84,84,1752,620}` + bottom worked `y 744..996` | `T5` Study plate `{84,86,1752,904}`.
- **Pre-`assets.js` Shot-Craft Table (write in `SPINE.md` BEFORE coding `assets.js`):**

| Scene | Template & Ground | Hero & Physical Metaphor | Cutaway / Proof Shot | Riso Primitives | Callback |
|---|---|---|---|---|---|
| `s01` | `T5` on pastel plate | Concrete physical study setup | — | `S.pip`, `F4-C`, `L3` | Sets recurring marks |
| `s03` | `T3` / Back-and-Forth | Mechanism doing the work | Active `kind: "cutaway"` + snap-back | `S.table`, `S.crayon`, `S.strike`, `F4-C` | Echoes `s01` hues |

- **Context-First Scene 1 (`<= 45 s`), Zero Spoilers & Predict Stops:** Never open with roadmaps or cold Greek. Flow: concrete observations + hook -> unseen target (`unknown` + `?`) -> summary 1 -> summary 2 -> `release: true`. Never show derived answers before the beat that computes/finds them (`±t*` until lookup). Use `think: { prompt, target }` or `stop: true` (`5.50 s` hold) before hard turns; keep completed worked rows at `0.62` alpha.

## 4. Shapes × Story Styles & Series Scope

- **Shapes:** `build-by-hand` (data -> toy step -> geometry -> formula provenance) | `follow-the-data` (one input -> cutaway stage by stage -> output/residual) | `ground-up` (failure/puzzle -> invent fix -> test limit).
- **Styles:** `trace-one` | `break-first` (naive rule fails via `c2` strike -> repair) | `side-by-side` (structural contrast/correspondence) | `zoom` (`wide` -> `1.35–2.2×` cutaway -> `A -> B -> A`) | `build-and-break` (build -> trap + predict stop).
- **Scope (`<= 3` new ideas/ep):** Split bigger topics into What / How / Why (`ink series plan`). Any `part >= 2` MUST set `reachBack` metadata AND place a `think: { reachBack: true }` stop in scenes 1–3.

## 5. Package, `episode.json` Skeleton & Story Lint

`<ep>/`: `episode.json` (single source), `SPINE.md` (spine + Shot-Craft table), `toy.mjs` -> `numbers.json` (`{key.path}` templates + live Class sliders), optional `facts.json`, `assets.js` (`{ kind, box, plotBox, layers|draw, math, label }`), `scenes/s01.js...`, `narration/` (`cues.json`, `clips/`), `audit-gate6.json`, `out/` (`stills/`, `clip.mp4`, `episode.mp4`, `captions.vtt`, `class.html`).

```json
{
  "meta": {
    "id": "t-basics-p1", "title": "Why t sits wider than z", "part": 1,
    "shape": "build-by-hand", "style": "build-and-break",
    "prereqKnows": { "se": 1 },
    "angles": { "logical": ["s03.0a"], "mathematical": ["s03.d1"], "visual": ["s03.b"], "geometrical": ["s03.b"] }
  },
  "series": { "part": 1 },
  "audio": { "preset": "calm-tutor", "engine": "kokoro", "voice": "tutor", "rate": 0.92, "adaptiveWpm": true },
  "pronounce": { "x̄": "x bar" },
  "scenes": [{
    "id": "s03", "layout": "solo", "landmarks": ["axis"],
    "beats": [
      {
        "id": "s03.b", "angles": ["visual", "geometrical"],
        "narration": "Pause with me — 1.771 under 0.05 is the trap. [pause 0.6] Mirror 0.05 on the left and only ninety percent stays in the middle. [pause 0.7] Strike it and lock in 2.160 as t*.",
        "shows": [
          { "claim": "zoom on 1.771 cell", "target": "tTable", "at": "clause:0" },
          { "claim": "cutaway to t(13) curve shrinking middle to 90%", "kind": "cutaway", "cutaway": true, "target": "tCurveAuc", "at": "clause:1" },
          { "claim": "snap back, strike 1.771, spotlight 2.160", "target": "tTable", "at": "clause:2" }
        ],
        "subCues": [
          { "at": "clause:0", "solo": ["tTable"], "focus": ["tTable"], "camera": { "target": "tTable", "preset": "detail", "zoom": 1.4 } },
          { "at": "clause:1", "replace": { "out": ["tTable"], "in": ["tCurveAuc"], "breathSec": 0.2 }, "focus": ["tCurveAuc"], "camera": { "target": "tCurveAuc", "preset": "tail", "zoom": 1.5 } },
          { "at": "clause:2", "replace": { "out": ["tCurveAuc"], "in": ["tTable"], "breathSec": 0.2 }, "rejected": ["tTable"], "focus": ["tTable"], "camera": "wide" },
          { "at": "post", "release": true }
        ],
        "holds": { "leadSec": 0.30, "postSec": 1.60 }
      },
      {
        "id": "s03.d1", "concept": "se", "formulaPart": "seFormula", "angles": ["mathematical"],
        "narration": "SE equals s over root n. [pause 0.7] Plug in {sample.s}, sample SD of individuals, [pause 0.7] over root {sample.n}, sample size, giving {calc.se}.",
        "shows": [
          { "claim": "symbolic SE recipe", "target": "seFormula", "at": "clause:0" },
          { "claim": "plugged SE step", "target": "seWorked", "at": "clause:1" }
        ],
        "subCues": [
          { "at": "clause:0", "reveal": ["seFormula"], "focus": ["seFormula"] },
          { "at": "clause:1", "reveal": ["seWorked"], "focus": ["seWorked"], "provenance": { "symbol": "s", "meaning": "sample SD of individuals", "color": "c2" } },
          { "at": "clause:2", "focus": ["seWorked"], "provenance": { "symbol": "n", "meaning": "sample size", "color": "c1" } },
          { "at": "post", "release": true }
        ],
        "holds": { "leadSec": 0.30, "postSec": 1.60 }
      }
    ]
  }],
  "class": {
    "cover": { "kick": "Part 1", "title": "Why t sits wider than z", "lead": "...", "legend": [["c1", "n", "sample size", "n"]] },
    "knobs": [{ "id": "n", "tex": "n", "min": 4, "max": 40, "step": 1, "value": 14, "color": "c1", "digits": 0 }],
    "moves": [{ "id": "m1", "fig": 1, "beatId": "s03.b", "audioBeat": "s03.b", "cueAt": "end", "say": "...", "formulaOrigin": { "title": "...", "body": "..." } }],
    "l3": {
      "knows": 1,
      "answer": { "title": "Short answer", "say": "...", "layout": "standard" },
      "refreshers": [{ "id": "r1", "concept": "sd", "title": "Sample SD s", "body": "...", "tex": "s = {sample.s}" }],
      "worked": { "layout": "spacious", "rows": [{ "id": "se", "step": "SE", "prefix": "SE =", "color": "c3", "pluggedTex": "\\dfrac{{sample.s}}{\\sqrt{{sample.n}}}", "result": "{calc.se}" }] },
      "breaks": { "layout": "callout", "say": "...", "moveId": "m1", "errata": [{ "courseSays": "...", "convention": "...", "whatWeUse": "..." }] },
      "doNotConfuse": { "layout": "comparison", "leftHeader": "SD (s)", "rightHeader": "SE", "rows": [{ "this": "...", "that": "..." }] },
      "examAngles": [{ "id": "ex1", "kind": "REVERSED", "fig": 1, "hold": true, "q": "... (?)", "a": "..." }],
      "ruleSentence": { "text": "..." },
      "symbolLedger": [{ "key": "s", "tex": "s", "name": "sample SD of individuals", "now": "{sample.s}", "unit": "bpm", "color": "c2" }],
      "readNext": "...",
      "provenance": { "claim": "...", "evidence": "...", "uncertainty": "...", "unknown": "..." },
      "sources": [{ "title": "SPINE", "where": "SPINE.md" }]
    }
  }
}
```
*(Clause spotlight leads `0.12 s`; `--draft` estimates timing at `145 WPM` + `[pause X]` before narration.)*

### Story Lint Rules (`cli/video-lint.mjs`)
| Rule | Severity | How to Pass |
|---|---|---|
| `static-table-causal-claim` | Error | Any causal/spatial/geometric/dynamic beat must bind `shows[]` (`kind: "contrast"` or `"cutaway"` / `cutaway: true`) targeting a geometry/mechanism part (`curve`, `plot`, `ramp`, `bars`, `roc`, `subspace`, `projection`, `enzyme`, `pocket`, `wave`, `mechanism`, etc.). |
| `mechanism-cutaway-present` | Error (final/Gate 6) | Episodes with math transforms, worked equations, or lookup traps need `>= 1` `shows[]` with `cutaway: true` or `kind: "cutaway"`. |
| `formula-provenance-missing` | Error (waived `>= 2`) | Pair plugged numeric math with `formulaPart` AND operand `subCues` having `{ provenance: { symbol, meaning, color } }`. |
| `four-angle-coverage` | Error (final) | Cover `logical`, `mathematical`, `visual`, `geometrical` via `meta.angles` or beat `angles[]` using valid beat IDs. |
| `calmPacing` | Warn / Error | Spoken WPM passes `[120, 162]`, warns outside, fails `< 110` or `> 175` (`--rate 0.92`). |

## 6. Gate 6 Audit (`audit-gate6.json`) & Quality Checks

Final builds require `<ep>/audit-gate6.json` passing `ink video audit <ep> --check-gate6` from a fresh-eyes reviewer:

```json
{
  "schemaVersion": 2, "verdict": "PASS",
  "reviewer": { "model": "<reviewer-model>", "role": "fresh-eyes pedagogical & visual critic" },
  "unresolvedHigh": 0, "defects": [],
  "pillars": {
    "sayItShowIt": "PASS", "firstPrinciples": "PASS", "qualifiedNaming": "PASS",
    "calmPacing": "PASS", "fullPlateCraft": "PASS", "l3ClassFidelity": "PASS",
    "zeroImagination": "PASS", "fourAngleIntuition": "PASS"
  }
}
```
- **6 Core Pillars:** `sayItShowIt` (`±0.25 s` sync, zero spoilers, `4A` strike above `70%` digits) | `firstPrinciples` (study -> provenance, `<= 3` ideas, break beat, `part >= 2` `reachBack`) | `qualifiedNaming` (terms kept + unpacked, *"of what"* locked) | `calmPacing` (friend-over-coffee, `30–65` words, `[pause 0.7]`, `[120, 162]` WPM, 1-min clip, clean VTT) | `fullPlateCraft` (pastel plate, `graphicFill >= 55%`, `F4-C`, bare `L3`, nothing behind text, `<= 2` panels, `5A+` camera) | `l3ClassFidelity` (9 sections, live knobs, Listen sync, mobile expand `>= 820 px`, zero stretch).
- **2 Story Checks:** `zeroImagination` (Watch Audit: zero static-table causal/geometric sentences + `>= 1` genuine cutaway) | `fourAngleIntuition` (all 4 angles proven & mapped).

**Anti-AI-Slop (reject on sight):** static table/card during causal/geometric speech; Input -> Output teleportation; cold plugged math without provenance (`knows < 2`); clipped bullets or un-unpacked jargon; capsule tags, text backdrops/patches, wireframe text boxes, flat fills on data areas; `>= 3` simultaneous cards or lingering dimmed panels; hype (*"amazing"*, *"powerful"*, *"magic"*, *"simply"*, *"just"*, *"let's dive in"*), roadmap intros, burned-in subtitles, spoilers, inline `a / b`, or `[pause]`/phonetic VTT leaks.

**Five-Second Frame Test:** (1) **Finger:** point to the single focused element in `< 1 s`? (2) **Zero-Imagination:** is the spoken geometry/mechanism moving on screen right now? (3) **Squint:** at `25%`, do context, structure, and subject separate? (4) **Paper:** printed Riso ink on pastel paper — zero white, blur, capsules, or SaaS chrome? (5) **Truth:** one provenance, one truth, one geometric twin per number?
