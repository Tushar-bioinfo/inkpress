# Inkpress — design contract

One riso-print visual and motion system for teaching visuals: animated scenes, static SVG, HTML lessons, and video.
The picture explains; text only names things. Every clause below is a rule enforced by code and lint. API signatures live in `ENGINE.md`.

## 1. The five laws (plus Law 0)

0. **Few words, many facts.** Minimal text never means minimal information. Every hero shows, inside the drawing itself, four things: **cause** (what moves or is changed), **mechanism** (the parts it acts on and how), **quantity** (how much, encoded in geometry a learner could measure), and **context** (the larger structure it sits in). The real object, its abstraction, and the link between them appear together. Detail uses registered, precise lines; print effects stay on the frame, open labels, and hero type.
1. **One driver, one response.** Every scene has ONE number that changes over time (angle, temperature, energy, row index). The picture reacts in the same frame, and every displayed number is computed from it. Nothing is tweened on its own or hard-coded.
2. **The main event sits in the middle.** The hero occupies the centre of the stage and `>= 50%` of its width. Side elements exist only while showing what the hero cannot, entering when needed. Free scenes allow at most 3 groups on screen (standard forms allow up to 6 pictured parts); otherwise cut to a new scene.
3. **Read less.** At most 12 content words on screen at once (numbers, math, and structural chips like `× SE` or `bpm` are free; qualified labels `qual: true`, max 7 words, count as 1 semantic unit). No sentences, subtitles, or separate legends—label objects directly. An optional title is `<= 4` words and uses an exclusive centered opening beat (`hold: 'solo'`) exiting completely before foreground drawing (`hold: 'stay'` on `static: true` stills only).
4. **Big type or no type.** `1920x1080` stage, **34 px** floor. Omitted defaults: `S.label`/`S.text`/`S.tag` 48, `S.axes` ticks 38 / titles >= 44, `S.math` 96, `S.note` 46, `defObj.label` 48, `rejectTag` 42, `stepPath`/`rollAlong` labels 42. Targets: labels 44–56, companion math >= 60, hero math 80–120, hero nums 140–240, hand notes 36–46. Open-space labels `< 38` px or math `< 56` px fail `textScaleToSpace` (`< 42`/`< 60` warn). Stacked fractions (`\frac`/`\dfrac`, `OVER`) only.
5. **Nothing behind text; texture means something.**
   - **`textBackdrop`:** Text, numbers, and math sit directly on textured paper. Focus uses `live: 1` (`1.0×`: Rose P1–P4 breathing duotone; Night `G4`/`G3` stroke glow), partial 4B underline, or partial wax/navy band (`<= 0.80·H`); only `<= 30 px` accent bars and real data objects (`DATA_OBJECT_CRAYON_ROLES`: cards, tables, row/cell highlights, bars, blocks, rulers, beam) keep fills.
   - **Texture semantics:** Flat ink = object; `shade` = directional dot ramp (`>= 60%`); `tone1..4` = unlabelled density quantities only; `hatch` = absent/negative. Never place `tone1..4`/`hatch` behind text or pips (`toneBehindText`); matrix cells use `Ink.micro.cell`.

## 2. Banned (linter and reviewer rejections)

- **Text backdrops (`textBackdrop`):** `heroPatch`, capsule `S.tag` (`labelContainer`), focus pills (`focusNoContainer`), calm bands, tape strips, full-height wax bands (`> 0.80·H` `waxBandHeight`, `>= 0.90·H` `boxedText`/`wireframeTextBox`).
- **Boxes & collage:** Bordered text cards, stat tiles, wireframe rounded-rect text boxes (`wireframeTextBoxes`), `>= 3` panels (`antiCollage`), lingering dimmed panels, visible `S.plotBox`, repeated full-bleed boxes.
- **Flat fills:** Solid `fill:'solid'` colored areas/bars/wedges (`flatAreas`; use `'crayon'`, `S.crayon`, `S.pip`, `S.bar`), flat small bodies (`flatBodies`), flat `PAL.paper` cards (`flatCards`).
- **Filters & glyphs:** Rose `blur()`/`feGaussianBlur` (`focusNoBlur`; `lightFilter` allows ONLY `#crayon-c1-0`/`-sm`); Night `drop-shadow`/`feDropShadow` (`ink-glow-b*` allowed); non-KaTeX Greek (`greekFallback`), inline slashes (`inlineSlashFraction`), unpenciled Shantell (`unpenciledHand`).
- **Layout, scale & contrast slop:** `< 34 px`, small text in wide whitespace (`textScaleToSpace`), wasted canvas bands (`canvasUtilization`), dim non-spotlight resting text (`restingContrast`), grey captions, sentences, footers, chrome, empty side-by-side splits, `domTextCut`.
- **Raw colors, RNG, register & motion:** Raw hex/rgb/hsl outside `S.data()`/`Ink.TRUE.*` (`rawColour`), `> 4` hues, gradients, `Math.random`, decorative glow, felt circling, offset/wobble in `reg:true` (`regViolation`), frozen spans (`motion`) or frozen `>= 2 s` narrated speech (`motionLiveness`), unmotivated changes, number without twin.

## 3. Palettes (tokens)

Semantic roles: `paper` background, `paper2` quiet stock, `ink` lines/text, `mathInk` equations/qualified labels, `mute` guides/ticks, `c1` subject/positive, `c2` opposer/negative, `c3` answer (one per frame), `c4` control/parameter.

| id | kind | paper | paper2 | ink | mathInk | mute | c1 | c2 | c3 | c4 |
|---|---|---|---|---|---|---|---|---|---|---|
| `rose` | light, 2-ink | `#F4ECDD` | `#EADFCB` | `#2B1A4F` | `#3A2766` | `#7A6A93` | `#EE4C8B` | `#6A4BA8` | `#D4276F` | `#4E3A9E` |
| `night` | dark | `#15122B` | `#1F1A3D` | `#F5EAD3` | `#F5EAD3` | `#9D94BC` | `#6880F1` | `#4CC9F0` | `#F8348D` | `#B95AF7` |

- **Category tokens (`cat1`–`cat4`):** Only when 3–4 items of one kind must be distinguished (bases, amino acids, masks, chips, vectors). Rose: `#EE4C8B #7E5DBD #AD0255 #433193` (L\* 57, 47, 37, 28). Night: `c3, c1, c2, c4` (`#F8348D #6880F1 #4CC9F0 #B95AF7`). Keep `c2` (not `cat2`) beside `c3`.
- **Derived dark-object tokens:** `'deep'` (`#070512` on dark, `ink` on light) and `'rubber'` (dark tyre rubber in both palettes; never use `ink` for dark physical objects—`ink` is cream on Night).
- **Rose discipline:** Resting hues (`c1`–`c4`, `cat*`, `data:`) keep their own hue over `mix(hue,#000,0.35)` @ `0.50`; `ink`/`mathInk` prints over `c3` @ `0.55`; focus uses P1–P4 (`live:1` only). Use `ink` at 62%, `mute` at 55%, 7 px halftone `< 120 px` (14 px large).
- **Resting contrast & Night rule:** Visible non-spotlight resting text composited over `paper` must reach `>= 3.5:1` (`< 36 px`) or `>= 3.0:1` (`>= 36 px`) (`restingContrast`, light auto-lift `>= 3.55:1` `< 36 px` / `>= 3.15:1` `>= 36 px`; transient fades exempt). Night hues are `>= 4.61:1`; `<= 2` full-saturation hues/frame (secondary 60%), context `mute` 50%, 1.5 px min hairline, `#070512` deep shadow.
- **Night large-fill rule (`crayonDark`):** Non-wash solid Night fills (`bars`/`blocks`/`slabs`) use **`0.5×` Rose strength @ `0.72` op** (`<= 0.55×`/`<= 0.78` `nightFillStrength`); card shadows **`0.43`** (`waxBand` and `tableRules` `noNightDim: true`).

No pure white paper. Default palette `rose`; dark `night`. Parked palettes (`press`, `mint`, `pitch`, `plum`) reside in `engine/parked.js`.

## 4. Two registers and the pens

Every mark belongs to one register:

| | **Print register** (editorial) | **Instrument register** (precision) |
|---|---|---|
| What | crayon plate frame, background, L3 open labels/tags, hero numbers/words, medallion rings, stickers, large apparatus bodies (`>= 40 px`), cue pen marks (`mark`) | anything whose **position, size, count, or shape is data or anatomy**: axes, ticks, curves, data points, matrix/grid cells, kernels, network edges, vectors, membranes, nuclei, organelles, DNA, leaders, dimLines, scaleBars |
| Wobble | `1.4 px` (or pen default) | `0` straight/curves; `<= 0.25 px` organic membranes; `<= 0.4 px` outer silhouette |
| Offset (`mis`) | `mis: 3` (`1.5` wash; legacy `clamp(0.035 * min(w, h), 3, 8)`, 0 `< 90 px`) | **never** (`S.g({ reg: true })`, `mis: 0`, `off: false`) |
| Joins | round | `sharp: true` rectilinear (cells, grids, axes); round organic |
| Halftone | may spill slightly on non-text apparatus | clipped to shape; dot size ramps for shade; full `tone1..4` only when density is quantity |

### Instrument stroke hierarchy (5 widths) & 3-plane depth
- **5 widths:** `hair` (`1.25 px`, `1.5 px` min on `night` — internal grids, chromatin, ECM fibres, minor ticks, hatch), `fine` (`2 px` — secondary structure, major ticks, leaders, dimLines, quiver), `guide` (`3 px` — axes, context outlines), `mark` (`5 px` instrument / `6 px` print — primary structure, data curves, primary edges), `hero` (`7 px` instrument / `9 px` print — outer silhouette). Under camera zoom, stroke widths divide by `S._cameraScale` (`√s` in print register).
- **3 depth planes (must separate at 25% squint test):** **Context** (`mute`, alpha `0.35–0.55`, `hair`), **Structure** (`ink`, alpha `0.62–1.0`, `fine`/`guide`), **Subject** (hue token, alpha `1.0`, `mark`/`hero` + clipped shade).

All geometry is seeded (`Math.random` banned).

- **Default 4B sketch pen (`pen: '4b'`):** Whenever `engine/riso.js` is loaded, `pen: '4b'` (`RisoPens.draw('sketch', 'soft', ...)`) is default across all geometry primitives (`S.line`, `S.path`, `S.arrow`, `S.axes`, `S.rect`, `S.poly`, `S.circle`, `S.wedge`, `S.brace`, `S.arc`, `S.wave`), including dashed strokes (`splitPolylineByDash` compound paths, `<= 24` `<path>` elements). In `reg: true`, strokes draw with `exact: true`. Opt out explicitly with `pen: 'felt' | 'none' | false`; `S.ring` stays felt dashed; plate frame and `S.strike` use `pen: 'crayon'`.
- **Felt line (opt-out & `S.ring`):** Round caps/joins, print widths 3/6/9, smooth seeded normal wobble (1.4 px amp, ~90 px wavelength), 6–10 px overshoot on circles.
- **Crayon & offset fills (`fill: 'crayon'`):** Default area/body fill in print (`mis: 3`, `1.5` wash) and `reg: true` (`mis: 0`), replacing `solid`/`shade`. Light: tint + `-24°` wax strokes + flecks; Night `C1`: hue tint + `-24°`/`+12°` cross-weave + `paper2` flecks + `litInk` sheen (no `DEEP` flecks; large solids `0.5× @ 0.72 op`); `wash: true` skips flecks. 12 px down-right plate shadow (`c4` 0.30 Rose; `#070512` 0.43 Night). Reserve `solid` for knockouts, tiny pixels, and `<= 0.14` tracks; `tone1..4` density only; `shade` legacy; `hatch` blocked/negative.
- **Small bodies & layer-value contrast:** Cells, nuclei, pips, dots, and particles use `RisoPens.cell()` + `RisoPens.blobPts()` (`S.pip` with dark 4B rim: `ink`-mixed light / `DEEP` dark; below scale 1 use thinner pencil `~0.95` + stronger fill; `flatBodies: 0`). Behind foreground `S.pip`, ticks, or marks, dim colored washes with `{ wash: true }` (never heavy `fa >= 0.3 / op >= 0.4` behind marks).
- **Focus & markers (zero containers):** Focus uses `live: 1` (`1.0×`); siblings smoothly fade over **`2.1 s` smoothstep** to **`0.20` (`rose`)** or **`0.42` (`night`)** (`Ink.cue` `spotlight` `0.45`; structure—plate, `plotBox`, axes/ticks/titles, table rules, washes, strikes, knockouts—never dims or duotones). Rose (`ROSE_FOCUS`): always-on duotone at `0.75×` offset (hues keep hue over `mix(hue,#000,0.35)` @ `0.50`; ink over `c3` @ `0.55`); focused items take P1–P4 (`#FF5FA2/#6B0F2E`, `#D9C2FF/#C2187E`, `#C9A0FF/#3D1E7A`, `#DF73FF/#4A1670`) by scene rank, breathing `0.50..1.00` over `2.2 s` (`0.75 - 0.25·cos(2πt/2.2)`), zero blur/glow. Night glows via explicit `glowD`/`glowPts` (`G4`/`G2`/`G3`, N3b navy band), zero container rings.
  - Hero numbers & open labels/tags (`L3`) sit directly on paper (`focusMark('container', { tag: true })` empty; `S.plotBox` draws nothing; geometric marks use `Ink.micro.marker`).

## 5. Backgrounds (seeded, never busy)

Painted once per scene on canvas from `seed` (paper + deterministic grain + look recipe); background ink stays `< 18%` of stage.

- **`plate` (default, v3 locked):** `paintPastelBg` oil-pastel sky at **`pi = 0.42`** on both Rose and Night with **no calm band** (`figs: []`, `plate.calmBand = false`) and no page-wide dot screen. `quiet: true` renders paper + tooth only.
- **`poster`:** One huge halftone disc entering from left, right, or bottom edge (whichever leaves most room), stopping 36 px clear of the scene ink box (120–340 px visible); seeds divisible by 4 are `quiet`.
- **Dense instrument knockout:** Scenes with dense precision detail over a `poster` disc may set `bg: 'knockout'` (via `Ink.micro.knockout`) for a borderless, soft-edged paper region behind the subject (never a bordered card or text pill).

## 6. The two looks & typography

Scenes never branch on which look is active. Parked looks (`medallion`, `sheet`, `board`) live in `engine/parked.js`.

| look | display / number | label / tabular | ornament | background | palettes |
|---|---|---|---|---|---|
| `plate` (default) | Space Mono 700 caps (`0.08em`) / Big Shoulders Display 900 | Space Mono 700 caps (`labelVideo` sentence-case Space Mono 700; `tabular` JetBrains Mono 600) | original plate frame redrawn in **`pen: 'crayon'`** (outer inset 36 `w 6.5`; inner inset 50 `mute w 2.6 a 0.65`; double corner hatch ticks `w 3.8`; 2 registration targets) | oil-pastel `pi = 0.42`, `figs: []` | `rose` / `night` |
| `poster` | Big Shoulders Display 900 | Space Grotesk 600 (`labelVideo` Space Mono 700; `tabular` JetBrains Mono 600) | none | edge halftone disc (`usesInkBox: true`) | `rose` / `night` |

- **Writing & symbols — `S1` (v3 locked):**
  - Every non-hand SVG text item (labels, ticks, numbers, titles) carries `#crayon-c1-0` wax tooth (auto `#crayon-c1-sm` for `<= 30 px` or muted `<= 36 px`).
  - Greek & math symbols in labels (`μ, σ, x̄, s, t* …`, plus Greek in `S.note`) route via `Ink.splitSymbolIslands` into bold math-italic KaTeX islands (`KaTeX_Math-BoldItalic` `700 italic`, `k = 1.12`, `+0.027 em` stem, NBSP at prose run edges so SVG/HTML spaces never collapse). Never render Greek in fallback glyphs (`greekFallback: 0`).
- **Math — `1B + C1-0` (`engine/type.css`, locked):**
  - Default `mathInk` (`#3A2766` rose / `#F5EAD3` night); a symbol keeps one token color everywhere (equation, arrow, bar, number).
  - Metrics/tall ops stay KaTeX; `#crayon-c1-0` tooth; zero Rose blur / zero drop-shadow (`G4/G3` glow on Night).
  - Stacked fractions (`\frac` / `\dfrac`) only (`inlineSlashFraction: 0`).
- **Qualified labels & tabular numerals — `2B`:** `labelVideo` keeps `s`/`S`, `n`/`N` case exact; structural chips stay CAPS; table/worked values use `JetBrains Mono 600` (`tabular-nums`). `qual: true` (max 7 words) counts as 1 semantic word unit.
- **Hand notes:** `Shantell Sans 600` only (no 700 faux-bold), 36–38 px outside tables, 2–3 short stacked lines in `>= 160 px` gutter, converted via `RisoPens.pencilizeHandText` in `window.__ink.ready` (`unpenciledHand: 0`).

## 7. Layouts, proportions & placement

- **Slots, canvas utilization & margins:** `solo` (x 330–1590, y 130–950; `form.soloW` widens `plot`/`bar` to 1400 px x 260–1660), `split`, `hero+read` (62%/38%); safe box `[84..1836, 84..996]` (`1752×912`), margin 70 px (`plate` 110 px). Settled non-title content spans `>= 42%` area (`>= 55%` target), `>= 58%` W x `>= 55%` H with no dead top/bottom/side outer bands (`canvasUtilization`).
- **Solo-hero & anti-collage:** One bold hero or single card is first-class; never show `>= 3` boxed cards at once or leave dimmed full-size panels lingering across beats.
- **Optical placement & sub-windows:** Optically center columns between adjacent boundaries; clear 12 px shadows; bulge braces away from figures (`+48 px` label); stop arrows short of text; dodge live curves/dots; spread close ticks; auto-fit long hero numbers (`maxW`). Sub-windows compute metrics via `Ink.boxScale` / `Ink.boxMetrics` / `Ink.fitBox` / `Ink.layoutBoxes` / `spec.fit`.
- **Locked W5 plot & comp proportions (sized by width; cards hug content):**
  - `blocks`: solo tile (1–2 cols) up to 460 px (else 330), fonts `<= 52 px`, 2-block link 150–200 px; RAW `bh = max(24, 0.11 T)`, card pad 24 px X / `max(14, 0.06 T)` Y; SHARE bar `max(64, 0.20 T)` wide, pad `max(18, 0.10 T)` X / `max(pad, 0.16 T)` Y, `Σ = 1.00` centered below card.
  - `whole` / `bar`: bar `<= min(130, 0.24 × free H)`; card hugs labels + leaders + bar with 46 px air above/below.
  - `plot` / `bar`: 1400 px solo hero; col width `min(0.66 × slot, 200)`, tallest col `<= 2.6 × width`, card hugs columns (~2:1).
  - `plot` / `projections`: rug ruler 14–30 px above card edge with 6–14 px gap above; angle chip clears pips by 20 px, feet 12 px, search gap 16 px.
  - `dist` / `curve` & `dist` / `hist`: bell / tallest bin `<= 0.46 × axis span`.
  - `attentionScores` (L): row `<= 144 px`, scaled bar `<= 48 px`, raw wash `<= 76 px`, weight gauge `<= 52 px`, gauges `max(400u, numSlot + 200)`, softmax gap `max(170u, texW + 30)`.
  - `rocLinked` (L): 64 px gutter, both cards hug ROC square (top 104, foot +44), bell `<= 0.40 × span`, class names/ticks/`score` `fixed: true`, names one line above bell tops.

## 8. Motion & cinematography

- **Story-first beats (`STORY_PLAN` / `Ink.stage` + `Ink.cue`):** Declare beats before drawing—one focal question (`<= 8` words), <= 1 driver change or camera move per beat (never both), exact `A -> B -> A` framing parity.
- **Exclusive opening title (`hold: 'solo'`):** `<= 4` words centered alone for `1.85 s` + `0.15 s` clean breath (`2.0 s`) before `t = 0`.
- **Timings & progressive reveal:** Moves `0.6–0.9 s io`, entries `0.4 s out`, settle overshoot (`Ink.motion.E.spring`), lines draw on, fills +0.15 s, tags pop (`0.85 -> 1.03 -> 1`), opening hold `>= 2.0 s`, post-change hold `>= 1.2 s` (`>= 1.5 s` in `teach`), closing hold `>= 2.0 s`; numbers roll or jump. Multi-step paths, curves, and morphs MUST reveal progressively from `pState.prog`, `ctx.beatP`, or `ctx.sub` via `Ink.motion` (`drawStepPath`, `drawRollAlong`, `morphPts`, `tweenValue`, `subSpan`) or `Ink.fx` (`stepPath`, `rollAlong`, `bouncePath`, `morphShape`)—never dump trajectories statically at `p = 0`.
- **Steady-hand camera (`5A+`):** `3–5` pushes/episode (`1.18–1.45×`; `detail`/`tail` `1.35–1.65×` clamped to `sMaxFit`), <= 2 macro cuts (`1.6–2.2×` with `c3` brackets), optical centering in `[68..1852, 68..1012]`, stationary plate frame (`clipToPlate: true`), icons `>= 48 px`.
- **Sequential & attention choreography (`Ink.video`):** `retire` (`0.6 s io` + `40 px` drift), `replace` (`0.6 s` + `0.3 s` breath + `0.9 s` entry), `solo`, `dockChip` (`<= 12%` safe area), `cutaway`, `contrast`, `split`, `zoom` (continuous lerp, `release: true` returns `A -> B -> A`), and clause-synced `focus`/`spotlight` targeting whole `'part'`, scoped `'part:key'`, or shared `'@tag'` across equations + visuals; lesson cuts use `Ink.lessonCutFrame`.
- **In-situ mechanisms & `Ink.fx`:** Never fly `< 64 px` dots `> 300 px` across a crowded stage; keep mechanisms in place, `>= 44 px` value carries, anchor-bound `Ink.fx` (`trace`, `sweep`, `travel`, `pulse`, `pop`, `gridWarp`, `residualSquare`, `dualSync`/`link`, `pulseCascade`, `basisShear`, `condCrop`, `stepPath`, `rollAlong`, `bouncePath`, `morphShape`), and mandatory pre-`assets.js` Shot-Craft pass on `/ink-video`.

## 9. Components for explaining

- **Hero number (`S.num` / `S.focusNum`):**
  - **At rest (`S.num`):** Plain two-pass print (`c3` offset on Rose dark ink) with NO `heroPatch`, dots, or box.
  - **When live (`live: 1`):** `1.0×` scale, 2nd pass + crisp 4B pointer (`to: [x, y]`), partial `crayon` band (`<= 0.80·H`, `-0.07..+0.72·H`, `-1°`): Rose uses active P1–P4 + `c1` wax band (`0.55` multiply); Night navy `#303078` + `#5059C8` (`>= 3.0:1`) + `G4` `1.5×`. True minus (`U+2212`, `0.06 em` gap); auto-fits `maxW`.
- **Open editorial labels → `L3` (v3 locked):** `S.tag` / `S.label` render bare `#crayon-c1-0` hue crayon type + at most one partial 4B underline (`~62%` width, `3.4 -> 1.5 px` taper, default on `S.tag` without leader) or 4B leader (`7/10 px` crayon dot), `28 px` clear zone; live vs rest shown solely by hue, opacity, and underline. Capsules and live-label focus pills are retired.
- **Rejected / trap styling → `4A`:** Opposer-hue `c2` diagonal crayon strike (`>= 6 px`, `data-role="strike"` Layer 6 / `.ink-math-strike` HTML KaTeX) strictly above readable `70%` digits + `c2` callout tag (`ΔE00(c2, c3) >= 26`).
- **Invisible `S.plotBox` & real drawn objects:** `S.plotBox` emits zero edges, shadows, or stock fills (stays an invisible layout/lint region for `graphicFill`/`qualifyPlotBox`/`ungroundedPlots`). Real drawn objects stay: cards, tables and row/cell highlights (`DATA_OBJECT_CRAYON_ROLES`: `'data-cell' | 'cell-highlight' | 'row-highlight' | 'col-highlight' | 'swatch'`), blocks, rulers, beam, and thin accent bars (`h <= 30 px`).
- **Live parameter & Equation spotlight:** `c4` dial/slider turns live; `\focus{key}{expr}` (`S.math`, compiles matched terms to `\lv{..}`) paired with `...ctx.spot('key')` / `@tag` on linked dots, bars, curves, and labels highlights each narrated term and its visual twins in shared rank P1–P4 while dimming all other terms and elements to `0.20`/`0.42`.
- **Table as chart & `Ink.micro.cell`:** Row height `>= 130` standalone / `>= 56 px` dense grids, rounded paper stock + crayon tint + corner polarity pip, row/col sweeps (`Ink.fx.sweep`).
- **Question mark & think stops:** Every `?` is `Ink.fx.qMark` (cloud stamp); think stops use `fx.ponder` (0.86 veil) or `QDRAW.pause` (0.80 deep scrim, rest `0.30`).
- **Medallion & Sticker:** 2-layer ink mask recoloured by palette (`flat` body, optional far-side shade).
- **Composable forms & 10 flagship comps:** Public parts switchable via `parts` / `show*`; options control all labels/units/symbols (no topic text/hex inside forms, comps, micro, fx, or cues). `matrix` rows/cols carry `{role, names}`, heat requires opt-in `data.readout: 'det'`; `flow` arrows carry `steps[i].via`; `tile('table')` `hl: 'plate'|'band'|'ledger'`; `blocks`/`flow` stay L0 overviews. 10 comps (`attentionScores`, `attentionMap`, `attentionGeometry`, `convWindow`, `tissueSpecimen`, `phasePortrait`, `toggleSwitch`, `bayesPopulation`, `rocLinked`, `basisWarp`) each expose S/M/L LOD (S no text, M `<= 3` texts).
- **Lesson chrome → `6A+`:** (1) `InkClassShell` (`engine/class-shell.*`): 9-section tactile cream/night Riso notebook, `layout` variants (`standard | compact | spacious | callout | comparison | solo-hero`), pinned left column (figure + boxless 3-col sliders + `Back/dots/Next`) beside 19 px reading column with 20 px 70/30 drag divider, active step driven by reading line, think stops mask `?`, `formulaStep`, "Keep this", strict `16:9` aspect preservation, per-move Kokoro Listen synced to `cues.json`, mobile `⤢ Expand figure` (`>= 820 CSS px`). (2) Step-player `lesson.html`: responsive scaling, `#say`/`#bar`, `t`/`h`/`n` toggles.

## 10. Review, checklist & linter gates

One still or 6-frame filmstrip is the visual review. Fix lint findings; `standard` mode inspects once, fixes at most one thing, and rebuilds once (`eco` skips image inspection); finish with a 2x zoom eye check on smallest shapes.

### Information-Density Checklist (16 items — every hero must pass)

**Content (the four layers)**
- [ ] **C1 Cause:** the driver is a visible object (dial, blade, slider, inducer molecule, moving pixel), placed next to what it acts on.
- [ ] **C2 Mechanism:** the parts the cause acts on are drawn as parts (cells with nuclei, kernel cells with weights, promoter + operator + gene), not as one blob or one box.
- [ ] **C3 Quantity:** at least two independent geometric encodings of data (position, length, area, angle, count, dot density), and the main readout can be **recomputed from the picture** (recompute test).
- [ ] **C4 Context:** the subject sits inside its larger structure at the context plane (tissue around niche, full image around kernel, axis range around point).
- [ ] **C5 Real + abstract + link:** if the topic has a real object (slide, image, cell, signal), it appears, linked to its abstraction by a leader, loupe, projection or travel.

**Honesty**
- [ ] **H1** Every on-screen number has a geometric twin (a bar, area, angle, count or position).
- [ ] **H2** No number is shown twice unless the second copy is geometric. No invariant is repeated per panel.
- [ ] **H3** No hidden steps: every operation between two shown values is shown (e.g. `÷√d` in attention).
- [ ] **H4** Instrument-register marks have zero offset and no wobble beyond §4 (`0` on data/lines, `<= 0.25 px` organic anatomy).

**Design**
- [ ] **D1** Three depth planes are separable at 25% size (squint test).
- [ ] **D2** The hero's ink box spans >= 55% of the safe-area width and has no empty quadrant larger than 20% of its box.
- [ ] **D3 Mute test:** hide all text. A learner can still say what changes, what it acts on, and roughly by how much.
- [ ] **D4** One element is live; `c3` marks one thing.
- [ ] **D5** Small multiples only when the comparison is the lesson: shared axes, aligned baselines, and the change between panels marked (delta brace, ghost of previous state).
- [ ] **D6** Not the same layout skeleton as the previous two scenes in the lesson.

### Linter gates (`tools/lint.mjs`, `cli/video-lint.mjs`)
- **Stage & core:** `minFont` (`>= 34`), `maxWords` (`<= 12`), `textOverlap` (`0`), `layout` (`0`), `textOnLine` (`0`), `labelFloat` (`0`), `nameGap` (`0`), `outOfSafe` (`0` in 1920x1080 stage space), `textCut` (`0`), `hero` (cx `0.40–0.60`, cy `0.36–0.64`, w `>= 0.50`), `motion` (`>= 0.70`, no static `>= 2 s`), `boxedText` (`0`), `rawColour` (`0`, checks inline HTML `<script>` + `fromCharCode(35)`), `consoleErrors` (`0`).
- **V3/V4/V5 craft:** `toneBehindText`, `glowLeak` (`> 12` or `> 12%`), `titleExclusive`, `titleWords` (`<= 4`), `regViolation`, `domTextCut`, `flatBodies`, `flatAreas` (`flatArea` warning `>= 48x32`, area `>= 2400`, `fillOp >= 0.18`), `flatCards`, `unpenciledHand`, `ungroundedPlots`, `inlineSlashFraction`.
- **P2 & W3/W6 semantic + video gates:** `graphicFill` (`32×18` `[84..1836, 84..996]`: `< 45%` fail, `< 55%` warn, `qualifyPlotBox` blocks empty `plotBox`, msgs name worst `beatId` + `t` + `%`), `canvasUtilization` (`>= 42%` area / `55%` warn, `>= 58%W×55%H`, max outer margins `0.22T/0.24B/0.22S`, no empty outer graphic bands), `textScaleToSpace` (open-space labels `< 38` fail / `< 42` warn, math `< 56` / `< 60`; ticks/cells/titles/nums/notes exempt), `restingContrast` (non-spotlight resting composited `>= 3.5:1` `< 36px`, `>= 3.0:1` `>= 36px`), `motionLiveness` (`25%/50%/75%` of `>= 2.0 s` active speech; 0 visual change fails; stills/titles/short/pause exempt), `quadrantWaste`, `ghostChips`, `zOcclusion`, `paletteCollision` (`ΔE00 >= 18`), `lightFilter` (`#crayon-c1-0`/`-sm`), `antiCollage` (`> 2` panels), `wireframeTextBox`, `attentionChoreography` (clause focus+dim via `part:key`/`@tag`/`\focus`/`ctx.spot`), `--sample keyframes`, bound `shows[]`, `captions.vtt`, Gate 6.
- **V6 & Focus v2 gates:** `textBackdrop`, `greekFallback`, `nightFillStrength`, `focusNoContainer`, `focusNoBlur`, `waxBandHeight`, `labelContainer`, `nightBandContrast`, `roseHueKept` (resting hues preserved), `roseNoFlip` (focus never flips siblings), `focusPaletteOnlyLive` (P1–P4 live only), `noContainerGlow` (Night glow `<= 8%` area, no enclosing rect).

## 11. Locked visual summary (v3 / W3 / W6 quick contract)

| Rule | Locked behavior | Section |
|---|---|---|
| Nothing behind text | Text/nums/math straight on paper; `textBackdrop: 0` | §1.5, §2 |
| `plate` background | `paintPastelBg` `pi = 0.42`, `figs: []`; `pen: 'crayon'` frame | §5, §6 |
| Invisible `S.plotBox` | Zero edges/shadows/fills; invisible layout/lint region only | §2, §9 |
| Hero & `L3` labels | Rest: 2-pass; Live (`1.0×`): Rose P1–P4 breathing + `c1` band, Night N3b `#303078` + `G4` (`<= 0.80·H`). `L3`: bare hue + underline/leader (`28 px` clear) | §9 |
| Canvas, type & contrast | `48` label/tag, `38/44` axes; `canvasUtilization`; `textScaleToSpace`; `restingContrast` (`3.5:1`/`3.0:1`); `motionLiveness` | §1.4, §3, §7, §10 |
| `S1` & `1B + C1-0` | `#crayon-c1-0`/`-sm` on SVG text; Greek -> `KaTeX_Math-BoldItalic` (`k=1.12`, `+0.027 em`, NBSP) | §6 |
| Pens & Night fills | Default `pen: '4b'` + `fill: 'crayon'`; Night solids `0.5× @ 0.72` (`0.43` shadow) | §3, §4, §9 |
