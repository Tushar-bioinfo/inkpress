# Inkpress Video Authoring & Pedagogy Manual (`TEACH-VIDEO.md`)

Read once per episode before editing `SPINE.md`, `assets.js`, `episode.json`. Author choices only; engine defaults (ground, pens, type, z-order, DSP, visual lint): `../ink/_kit/docs/DESIGN.md` & `../ink/_kit/docs/ENGINE.md`.

**Golden Rule:** Minimal stage text never means minimal information — draw crisp registered (`S.g({ reg: true })`) data/anatomy, prove every causal/geometric claim in motion on screen, cut into the mechanism doing the work, and speak warmly and unhurriedly.

## 1. Voice, Pedagogy & Visual-Proof Rules

1. **Friend-Over-Coffee Voice:** Talk to a half-tired listener reluctant to study right now. Hook a real tension (*"pause with me — this is where almost everyone grabs the wrong number"*, *"your brain naturally goes..."*), use fuller, slightly wordy human sentences + check-ins (*"right?"*, *"here's the wild part"*, *"what I mean by that is..."*, *"all that really means is..."*). Never read clipped bullets aloud.
2. **Real Terms, Earned (Unassumed-Term Rule):** Never hide vocabulary. Only terms under `ink learner show` `skip` (`knows >= 2`) are assumed. Otherwise: **show** concrete toy quantity -> **plain** words -> **name & unpack** real term conversationally (*"what I mean by that is..."*) -> **formula**/symbol. Echo profile `connection`/`anchor` when helpful (`knows: 1`: show+plain in 1 clause; `knows >= 2`: name + 1-clause anchor).
3. **Calm Divided Beats & Dwell (`calm-tutor`):** Split formula, cutaway, and resolution into separate calm beats (`~3–5` lines, **`30–65` words**; warn `<20`/`>75`, fail `>90`) with **`[pause 0.7]`** (`0.6–0.8 s`/`[pause short]`) after new quantities/cuts + **`[pause 1.5]`–`[pause 2.0]`** / **`[pause breath]`** (`1.7 s`). Locked `calm-tutor`: `af_heart` **`rate: 0.87`**, **`[112, 155]` WPM** (target `135`, warn `<112`/`>158`, fail `<102`/`>168`), **`leadSec: 0.30`**, **`holdSec: 1.50`** (`1.80 s` gap), **`resultHoldSec: 1.70`** (`2.00 s` gap), `predictHoldSec: 5.50`, `computeHoldSec: 6.50`, `--sfx subtle`, clean `captions.vtt` (isolate `pronounce`). Feel it on `--format clip --first 1`.
   - **Transitions & Dwell:** `replace`/`solo` `~1.70–1.80 s` (`0.60` retire + `0.20–0.30` breath + `0.90` enter), `cutaway` `~0.90 s` (return `0.85 s`, `hardCut` `0 s`), `reveal` `0.40 s`. Enforce **`<= 2` transitions/beat**; states **`>= 1.5 s`** dwell (`>= 2.2–2.5 s` target, `< voiceEnd`, **`holds.postSec >= 0.8 s`** targeting `1.50`/`1.70 s`); formulas **`>= 4.0 s`** (`>= 4.5 s` target, NO mid-beat multi-overwrite).
4. **BINGO Rule (Zero Unshown Mental Math):** Never park on a static table/card during causal, spatial, geometric, area, or comparative claims (*mirror, split, shrink, stretch, explode, push outward, spill, overlap, project, rotate, fold, bind, cancel, widen/narrow, leaves X%*). Prove change via active cuts/zooms in `shows[]` (`kind: "contrast"`/`"cutaway"`) targeting geometry/mechanism parts.
5. **Micro-Mechanism Cutaways:** Never teleport Input -> Output. Cut/zoom into the engine doing the work (`shows[]` `cutaway: true` or `kind: "cutaway"`).
6. **Formula-First Provenance + 4 Angles:**
   - **Provenance:** Concrete toy -> plain-words recipe (`formulaPart`) before plugged numbers -> operand `clause:i` `subCues` (`{ provenance: { symbol, meaning, color } }`, Symbol Ledger color) lighting operand twins and dimming siblings (§3) while voicing value + meaning (*"<value>, <what it counts>"*). Waived to 1-clause anchor when `meta.prereqKnows >= 2`.
   - **4 Angles** (`<= 3` new ideas/ep; `meta.angles`/`angles[]`): **Logical**, **Mathematical**, **Visual**, **Geometrical**.

**5-Move Beat Structure:** **(1) Hook** misconception -> **(2) Show & Plain** concrete toy in plain words -> **(3) Name & Unpack** real term conversationally -> **(4) Walk** logic/math (formula-first + provenance) -> **(5) Prove visually** via back-and-forth cuts + micro-mechanism cutaway.

## 2. Calibration Anchors (Voice Rhythm & Cross-Domain Cutaways)

### 2.1 Bad vs. Good — Voice & Visual-Proof Contrast (pattern, fill with your topic)
- **BAD (clipped + parked):** *"Don't pick `<trap value>`, because `<claim>`. Pick `<answer>`."* while holding a static table/card.
- **GOOD:** *"Pause with me for a second — `<trap value>` is where almost everyone accidentally grabs the wrong number, right? `[pause 0.7]` Watch what actually happens if we use it: `<show physical/geometric failure in plain words>`. `[pause breath]` So we cross it out and lock in `<answer>` — what we call our **`<real term>`**; all that really means is `<plain gloss>`."*
  - *Stage:* `clause:0` zooms trap -> `clause:1` hard `cutaway: true` (`replace`) to geometry/mechanism move -> `clause:2` snaps back, `c2` strike on trap, spotlights answer (`release` at `post`).

### 2.2 Cross-Domain Cutaway Pattern Table (Anchors, Never Templates)
| Domain | Teleportation (BAD) | Native Cutaway + Visual Proof (GOOD) | `assets.js` `kind` |
|---|---|---|---|
| **Statistics** (`t`-CI) | Park on `t`-table, jump to `2.160`. | Zoom `1.771` -> cutaway `t(13)` shading `0.05+0.05` (`90%` belly) -> snap back, strike, spotlight `2.160`. | `table` <-> `curve` / `tail` |
| **ML** (Softmax `T`) | Jump `logits` -> `probs`. | Logit bars -> **`e^x` ramp** (`z/0.5` explodes `e^8`) -> prob bars (`T=0.5` vs `3.0`). | `bars` <-> `ramp` |
| **Bio/Med** (ROC/Enzyme) | `95% accurate` card -> static ROC. | Sliding fence on overlap <-> live ROC dot (zoom `FPR`); or pocket closing on barrier. | `overlap` <-> `roc`/`enzyme`/`pocket` |
| **LinAlg** (PCA) | Covariance table + *"collapses"*. | 2D cloud + eigenvector axis -> drop perpendicular projections onto 1D subspace. | `table` <-> `subspace`/`projection` |
| **Physics** (Waves) | Equations -> *"cancels to zero"*. | Stack phase-shifted waves -> align crest over trough with sum arrows flattening. | `wave` / `spectrum` |

## 3. Composition, Visual Choices & Stage Craft

- **Solo-Hero & Lifecycle (Anti-Collage):** One hero is first-class; keep **`<= 2` boxed panels**, no dimmed non-landmark lingering `>= 2` beats. Sequence with `solo`, `retire` (`0.6 s`), `replace: { out, in, breathSec: 0.3 }`, or `dockChip` (`<= 12%` safe area).
- **Nothing Behind Text:** Text/equations sit on bare pastel plate; **`S.plotBox` is invisible**; real drawn objects (`S.table`, cards, blocks, rulers) stay; **zero tape/patches/wireframe boxes/capsules** (accent bars `<= 30 px` stay).
- **Visual Roles:**
  - **Focus:** `live: 1`. Rose keeps every colour and prints the focused notation in the scene's next focus palette; Night glows it (zero new flags; resting `c1`-`c4` own-shade duotone, frame/plotBox/axes solid; auto `P1`-`P4`, breathes, slow sibling fade `0.20` Rose / `0.42` Night, `1.0×`, no blur/containers).
  - **Attention Choreography & Linked Twins (`subCues` + helpers):**
    - `subCues.focus` accepts `'partId'`, `'partId:subKey'`, `'@tag'`, or arrays; `spotlight: { targets, zoom, dim }` (`zoom: true` auto-targets primary part, `'wide'`, or `partId`); `release: true` releases dim/glow and returns zoom (`A->B->A`).
    - Light all visible **linked twins** together (formula term, number, marks/cells) while siblings dim; 1 quantity/clause, 1 ledger color, `release` at `post`. Helpers: `\focus{key}{expr}` in `S.math` (multi-key/nested/`{{var}}`), `ctx.spot(key, opts?)` (spread into `S.dot`/`S.pip`/`S.bar`/`S.line`/`S.label`/`S.table` cells), `ctx.live`/`isFocused`/`dim`/`alpha`/`focusKeys`/`hasSubFocus`/`spotlightActive`.
    - Night ring kill: Stage `autoGlow` never draws whole-box `pState.box` rings (explicit `glowD`/`glowPts` only; `S.focusGlow <= 8%` cap; off on `hasSubFocus`/`plotBox`/`autoGlow: false`). Gate `checks.attentionChoreography` (`0` default): multi-clause formula/dense beats spotlight active twins + dim siblings (vary focus/zoom on `>= 3` clauses).
  - **Canvas Space, Type & Contrast (`1920×1080`):** Defaults (`>= 34 px`): `S.label`/`S.text`/`S.tag`/`defObj.label` **`48 px`**, `S.axes` tick **`38`** / titles `>= max(44, tick+6)`, dock **`46/38/44`**, reject/step **`42`**. Light text `< 3.05:1` lifts `>= 3.15:1`; keep `y < 920`; retire, not ghost. Gates (`ink video verify`): `canvasUtilization` (`>= 55%` fill, fail `< 42%` area / `< 58%` W / `< 55%` H / sparse bands), `textScaleToSpace` (open `>= 42`/fail `< 38`, `S.math >= 60`/fail `< 56`), `restingContrast` (`>= 3.5:1` `< 36 px`, `>= 3.0:1` `>= 36 px`), `motionLiveness` (`25%/50%/75%` of `>= 2.0 s` speech changes), `roseHueKept`, `roseNoFlip`, `focusPaletteOnlyLive`, `noContainerGlow`.
  - **Labels, Math, Fills, Strikes, Camera & Class:** Bare crayon labels + <=1 partial underline/leader (`>= 28 px` clear, zero capsule `S.tag`); `{ qual: true }` (`<= 7` w = 1 unit of 12-word cap). Stacked `\dfrac` only; curves differ by hue AND dash; `fill: "crayon"` (`{ wash: true }` under pips/axes; `fill: "solid"` only for knockouts, tiny cells, `<= 0.14` tracks). Strikes: `subCues.rejected` strikes `defObj.strikeBox || pState.box` (part-level) — use `strikeBox` on composite parts or `S.strike`/`Ink.cue.drawStrike` for cells/sub-elements above `70%` digits + `42 px` `c2` callout. Camera: `3–5` pushes/ep, `<= 2` macros (`1.6–2.2×`, `brackets: true`, no `"cut n/N"`), `detail`/`tail` `1.35–1.65×`, `"wide"`/`holdAcrossBeats: true`, `landmarks` exempt from dim; never zoom + swap data in 1 beat. Class (`out/class.html`): 9 offline sections (`rose`+`night`), varied layouts, live knobs, `.mk` sync, mobile `>= 820 px`, zero stretch.
- **Motion & Timing Contract (`assets.js` `draw(S, pState, ctx)`):**
  - **`ctx`:** `t`, `beat` (`{ id }`), `numbers`, `beatT/Dur/P`, `speechP`, `clause` (clauses split **strictly** on `[pause X]`), `clauseIdx/T/Dur/P`, `sub(a,b,ease)`, `subSpeech(a,b,ease)` (`'lin'|'io'|'out'|'in'|'back'|'spring'`), `motion`, plus attention helpers. **`pState`:** `t`, `age`, `prog` (`enteredAt -> nextRetireAt||beat.voiceEnd`, fallback `beatP`), `enteredAt`, `nextRetireAt`, mirrored `beat*/speechP/clause*`.
  - **NEVER invent timing props** (`ctx.progress`, `pState.progress`, `ctx.time`). Custom markers in `drawStepPath`/`drawRollAlong` take `drawMarker(S, st)` (`st.x, st.y, st.angle, st.scaleX, st.scaleY`). Formula beats pair a geometric twin/visual strip (`graphicFill >= 0.55` on beat-mid AND beat-end). Full `reg: true` `Ink.motion`/`Ink.fx` API: `../ink-motion/SKILL.md`.
- **Safe Area & 5 Templates** (safe `[84..1836,84..996]`, `graphicFill >= 55%`/fail `< 45%`, icons `>= 48 px`, label gap `>= 12 px`, group gap `>= 48 px`; never repeat 3×): `T1` `{120,110,1680,800}` | `T2` `{84,96,1160,888}`+KaTeX `x 1300..1836` | `T3` `L {84,144,792,796}`/`R {972,144,864,796}` | `T4` `{84,84,1752,620}`+worked `y 744..996` | `T5` `{84,86,1752,904}`.
- **Shot-Craft Table (`SPINE.md` BEFORE `assets.js`):**

| Scene | Template & Ground | Hero & Metaphor | Cutaway / Proof | Riso Primitives | Callback |
|---|---|---|---|---|---|
| `s01` | `T5` pastel plate | Concrete toy setup | — | `S.pip`, `live: 1`, bare labels | Sets recurring marks |
| `s03` | `T3` / Back-and-Forth | Working mechanism | Active `kind: "cutaway"` + snap-back | `S.table`, `S.crayon`, `S.strike`, `live: 1` | Echoes `s01` hues |

- **Scene 1 (`<= 45 s`), Zero Spoilers & Predict Stops:** No roadmaps or cold Greek: concrete study + hook -> `unknown` + `?` -> summaries -> `release: true`. Never reveal derived answers early. Use `think: { prompt, target }` or `stop: true` (`5.50 s` hold) before hard turns; completed rows `0.62` alpha.

## 4. Shapes × Story Styles & Series Scope

- **Shapes:** `build-by-hand` (data->toy->geometry->provenance) | `follow-the-data` (input->cutaway stages->output) | `ground-up` (break->fix->limit).
- **Styles:** `trace-one` | `break-first` (`c2` strike->repair) | `side-by-side` (contrast) | `zoom` (`wide`->`1.35–2.2×`->`A->B->A`) | `build-and-break` (build->trap+stop).
- **Scope (`<= 3` new ideas/ep):** Split larger topics into What/How/Why (`ink series plan`); `part >= 2` MUST set `reachBack` metadata + `think: { reachBack: true }` in scenes 1–3.

## 5. Package, `episode.json` Skeleton & Story Lint

`<ep>/`: `episode.json`, `SPINE.md`, `toy.mjs`->`numbers.json`, [`facts.json`], `assets.js` (`{ kind, box, plotBox, layers|draw, math, label, strikeBox?, autoGlow? }`), `scenes/s01.js...`, `narration/` (`cues.json`, `clips/`), `audit-gate6.json`, `out/` (`stills/`, `clip.mp4`, `episode.mp4`, `captions.vtt`, `class.html`).

```json
{
  "meta": { "id": "topic-p1", "title": "Core question", "part": 1, "shape": "build-by-hand", "style": "build-and-break", "prereqKnows": { "core": 1 }, "angles": { "logical": ["s03.b"], "mathematical": ["s03.d1"], "visual": ["s03.b"], "geometrical": ["s03.b"] } },
  "series": { "part": 1 },
  "audio": { "preset": "calm-tutor", "engine": "kokoro", "voice": "tutor", "rate": 0.87, "adaptiveWpm": true },
  "pronounce": { "x̄": "x bar" },
  "scenes": [{ "id": "s03", "layout": "solo", "landmarks": ["axis"], "beats": [
    { "id": "s03.b", "angles": ["logical", "visual", "geometrical"],
      "narration": "Pause with me for a second — {calc.trap} is the number almost everyone grabs, right? [pause 0.6] Watch what really happens when we use it. [pause 0.7] So we cross it out and lock in {calc.answer}.",
      "shows": [{"claim":"zoom trap","target":"lookup","at":"clause:0"},{"claim":"cutaway proof","kind":"cutaway","cutaway":true,"target":"mechanism","at":"clause:1"},{"claim":"strike trap","target":"lookup","at":"clause:2"}],
      "subCues": [
        {"at":"clause:0","solo":["lookup"],"spotlight":{"targets":["lookup:trap","@trap"],"zoom":"lookup"}},
        {"at":"clause:1","replace":{"out":["lookup"],"in":["mechanism"],"breathSec":0.2},"focus":["mechanism","@trap"],"camera":{"target":"mechanism","preset":"detail","zoom":1.5}},
        {"at":"clause:2","replace":{"out":["mechanism"],"in":["lookup"],"breathSec":0.2},"rejected":["lookup"],"focus":["lookup:ans","@ans"],"camera":"wide"},
        {"at":"post","release":true}
      ], "holds": { "leadSec": 0.30, "postSec": 1.70 } },
    { "id": "s03.d1", "concept": "core", "formulaPart": "formula", "angles": ["mathematical"],
      "narration": "Let's write the recipe in plain words first, before touching any numbers, right? [pause 0.7] Now we plug in {toy.a} — the first quantity we actually measured — [pause 0.7] divide by {toy.b}, our matching baseline count, and land cleanly on {calc.y}.",
      "shows": [{"claim":"plain recipe","target":"formula","at":"clause:0"},{"claim":"plugged twins","target":"worked","at":"clause:1"}],
      "subCues": [
        {"at":"clause:0","reveal":["formula"],"focus":["formula:a","@a"]},
        {"at":"clause:1","reveal":["worked"],"spotlight":{"targets":["worked:a","@a"],"zoom":true},"provenance":{"symbol":"a","meaning":"first measured quantity","color":"c2"}},
        {"at":"clause:2","focus":["worked:b","@b"],"provenance":{"symbol":"b","meaning":"matching baseline count","color":"c1"}},
        {"at":"post","release":true}
      ], "holds": { "leadSec": 0.30, "postSec": 1.70 } }
  ] }],
  "class": { "...": "ink video init scaffolds all 9 class sections (cover, knobs, moves, l3); fill them, keep keys" }
}
```
*(Clause spotlight leads `0.12 s`; `--draft` estimates `135 WPM` + `[pause X]` and prints `estDurSec`.)*

### Story Lint Rules (`cli/video-lint.mjs`)
| Rule | Severity | How to Pass |
|---|---|---|
| `static-table-causal-claim` | Error | Causal/spatial/geometric beat binds `shows[]` (`kind: "contrast"`/`"cutaway"`/`cutaway: true`) to geometry/mechanism (`curve`, `plot`, `ramp`, `roc`, `subspace`, `enzyme`, `wave`, `mechanism`). |
| `mechanism-cutaway-present` | Error (final/G6) | Math transforms, worked equations, or lookup traps need `>= 1` `shows[]` with `cutaway: true` or `kind: "cutaway"`. |
| `formula-provenance-missing` | Error (`< 2`) | Pair plugged numeric math with `formulaPart` + operand `subCues` (`{ provenance: { symbol, meaning, color } }`). |
| `four-angle-coverage` | Error (final) | Map `logical`, `mathematical`, `visual`, `geometrical` via `meta.angles` or beat `angles[]` to valid beat IDs. |
| `calmPacing` | Warn / Error | Spoken WPM passes `[112, 155]` (`135` target), warns `< 112` or `> 158`, fails `< 102` or `> 168` (`--rate 0.87`). |
| `beat-visual-cramming` | Error | `<= 2` transitions/beat (or `>= 3` states avg `>= 3.0 s` dwell); split formula, cutaway, and resolution across beats. |
| `formula-beat-dwell` | Error / Warn | Formula dwell `>= 4.0 s` (`< 3.5 s` total fail; target `>= 4.5 s`, warn `< 4.5 s`); NO mid-beat multi-state overwrite. |
| `beat-state-dwell` | Error / Warn | State dwell `>= 1.5 s` (target `>= 2.2–2.5 s`, warn `< 2.2 s`), enters `< voiceEnd`, `holds.postSec >= 0.8 s` (`1.50`/`1.70 s` targets). |

## 6. Gate 6 Audit (`audit-gate6.json`) & Quality Checks

Requires `<ep>/audit-gate6.json` passing `ink video audit <ep> --check-gate6` from a fresh-eyes reviewer:

```json
{ "schemaVersion": 2, "verdict": "PASS", "reviewer": { "model": "<model>", "role": "fresh-eyes critic" }, "unresolvedHigh": 0, "defects": [],
  "pillars": { "sayItShowIt": "PASS", "firstPrinciples": "PASS", "qualifiedNaming": "PASS", "calmPacing": "PASS", "fullPlateCraft": "PASS", "l3ClassFidelity": "PASS", "zeroImagination": "PASS", "fourAngleIntuition": "PASS" } }
```
- **6 Core Pillars:** `sayItShowIt` (`±0.25 s`, zero spoilers, strike `> 70%`) | `firstPrinciples` (study->provenance, `<= 3` ideas, break, `part >= 2` `reachBack`) | `qualifiedNaming` (terms shown+unpacked->named, *"of what"*) | `calmPacing` (`30–65` w, `[pause 0.7]`/`[pause breath]` `1.7 s`, `[112, 155]` WPM `0.87×`, 1-min clip, clean VTT) | `fullPlateCraft` (pastel, `>= 55%` fill, `1.0×` focus, `attentionChoreography`, `canvasUtilization`, `textScaleToSpace`, `restingContrast`, `motionLiveness`, bare labels, nothing behind text, `<= 2` panels) | `l3ClassFidelity` (9 sections, live knobs, `.mk` sync, expand `>= 820 px`, no stretch).
- **2 Story Checks:** `zeroImagination` (zero static-table causal/geometric speech + `>= 1` cutaway) | `fourAngleIntuition` (all 4 angles proven & mapped).

**Anti-AI-Slop (reject):** static table/card during causal/geometric speech; Input->Output teleportation; unassumed term named before shown; unlit twins; small type beside empty space; ghosted resting labels; clipped bullets/jargon; capsules, backdrops/patches, wireframe boxes, flat area fills; `>= 3` cards or lingering dimmed panels; crammed beats/formulas or skipped states; hype (*"amazing"*, *"powerful"*, *"magic"*, *"let's dive in"*), roadmaps, burned subtitles, spoilers, `a / b`, `[pause]`/phonetic VTT leaks.

**Five-Second Frame Test:** (1) **Finger:** spot lit twins `< 1 s`? (2) **Zero-Imagination:** spoken geometry/mechanism moving now? (3) **Squint:** at `25%`, open type and subject fill plate cleanly? (4) **Paper:** Riso ink on pastel — zero white/boxes/capsules/chrome? (5) **Truth:** one provenance, one truth, one geometric twin per number?