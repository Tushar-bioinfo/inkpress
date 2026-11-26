# Inkpress — design contract

One riso-print visual and motion system for teaching visuals: animated scenes, static SVG, HTML lessons, and video.
The picture explains; text only names things. Every clause below is a rule enforced by code and lint. API signatures live in `ENGINE.md`.

## 1. The five laws (plus Law 0)

0. **Few words, many facts.** Minimal text never means minimal information. Every hero shows, inside the drawing itself, four things: **cause** (what moves or is changed), **mechanism** (the parts it acts on and how), **quantity** (how much, encoded in geometry a learner could measure), and **context** (the larger structure it sits in). The real object, its abstraction, and the link between them appear together. Detail uses registered, precise lines; print effects stay on the frame, open labels, and hero type.
1. **One driver, one response.** Every scene has ONE number that changes over time (angle, temperature, energy, row index). The picture reacts in the same frame, and every displayed number is computed from it. Nothing is tweened on its own or hard-coded.
2. **The main event sits in the middle.** The hero occupies the centre of the stage and `>= 50%` of its width. Side elements exist only while showing what the hero cannot, entering when needed. Free scenes allow at most 3 groups on screen (standard forms allow up to 6 pictured parts); otherwise cut to a new scene.
3. **Read less.** At most 12 content words on screen at once (numbers, math, and structural chips like `× SE` or `bpm` are free; qualified labels `qual: true`, max 7 words, count as 1 semantic unit). No sentences, subtitles, or separate legends—label objects directly. An optional title is `<= 4` words and uses an exclusive centered opening beat (`hold: 'solo'`) exiting completely before foreground drawing (`hold: 'stay'` on `static: true` stills only).
4. **Big type or no type.** Stage is `1920x1080`. Floor **34 px** (nothing smaller). Labels 40–56, equations 80–120, hero numbers 140–240, KaTeX beside a table/plot 60–72, secondary mono outside a table 34–36, hand notes 36–38. Fractions are always stacked (`\frac` / `\dfrac`, or `OVER` in mono titles), never `a / b`.
5. **Nothing behind text; texture means something.**
   - **Nothing sits behind text (`textBackdrop`):** Text, numbers, and equations sit directly on textured paper. Focus is shown by the type itself (scale, hue, dual print pass, partial 4B underline, or partial-height wax band), never by a container, capsule, halftone patch, calm band, or tape strip. Only F4-C partial wax bands (`<= 0.80·H`), thin accent bars / underline swooshes (`h <= 30 px`), and real drawn data objects (cards, tables and row/cell highlights via `DATA_OBJECT_CRAYON_ROLES`, bars, blocks, rulers, beam) stay.
   - **Texture semantics:** Flat ink = the object; `shade` = directional halftone dots across part of a shape (`>= 60%` across toward the far edge); `tone1..4` = full-coverage density where dot density IS the quantity on unlabelled surfaces only; `hatch` = absent, blocked, or negative. Never place `tone1..4` or `hatch` behind text or countable pips (`toneBehindText`); numeric/matrix cells use `Ink.micro.cell` (rounded paper stock + flat/crayon tint + corner polarity pip).

## 2. Banned (linter and reviewer rejections)

- **Any text backdrop (`textBackdrop`):** `heroPatch` halftone patches, capsule `S.tag` pills (`labelContainer`), live-label focus pills (`focusNoContainer`), calm bands behind figures, equation/text tape strips, sunlit text pills, or full-height wax bands (`> 0.80·H` fails `waxBandHeight`; `>= 0.90·H` also fails `boxedText` / `wireframeTextBox`).
- **Boxes & collage:** Bordered text cards, stat tiles, wireframe rounded-rect text/equation boxes (`wireframeTextBoxes`), `>= 3` simultaneous boxed panels (`antiCollage`), lingering dimmed full-size panels across beats, visible `S.plotBox` edges/shadows/fills, and repeated identical full-bleed boxes across scenes.
- **Flat fills & ungrounded small bodies:** Flat `fill: 'solid'` on colored data areas, wedges, bars, or bodies (`flatAreas`; use `fill: 'crayon'`, `S.crayon`, `S.pip`, or `S.bar`), flat digital cells/pips (`flatBodies`), or flat `PAL.paper` plot cards (`flatCards`).
- **Blur filters & fallback glyphs:** Any CSS/SVG `blur()`, `drop-shadow()`, `feGaussianBlur`, or `feDropShadow` (`focusNoBlur`, `lightFilter`; light palettes allow ONLY `#crayon-c1-0` and `#crayon-c1-sm` wax tooth); raw Greek Unicode or combining macrons outside KaTeX (`greekFallback` / `greekOutsideKatex`); inline slash fractions (`inlineSlashFraction`); unpenciled Shantell hand notes (`unpenciledHand`).
- **Typography & chrome slop:** Text `< 34 px`, grey-on-cream captions, micro-labels, headings on every scene, sentences, footers, brand chrome, two side-by-side charts with nothing between, or `domTextCut` overflow.
- **Raw colors, RNG & register violations:** Raw hex/rgb/hsl outside `S.data()` / `Ink.TRUE.*` (`rawColour`), `> 4` hues, CSS/SVG gradients, `Math.random`, decorative glow, felt circling, or offset/wobble on instrument-register data/anatomy (`regViolation`).
- **Story slop:** Static `>= 2 s` span outside declared/final holds (`motion`), unmotivated number/bar change, number without geometric twin, repeated invariant, topic about a real object without drawing it, hatch used for emphasis, or 3 consecutive scenes with the same skeleton.

## 3. Palettes (tokens)

Semantic roles: `paper` background, `paper2` quiet stock, `ink` lines/text, `mathInk` equations/qualified labels, `mute` guides/ticks, `c1` subject/positive, `c2` opposer/negative, `c3` answer (one per frame), `c4` control/parameter.

| id | kind | paper | paper2 | ink | mathInk | mute | c1 | c2 | c3 | c4 |
|---|---|---|---|---|---|---|---|---|---|---|
| `rose` | light, 2-ink | `#F4ECDD` | `#EADFCB` | `#2B1A4F` | `#3A2766` | `#7A6A93` | `#EE4C8B` | `#6A4BA8` | `#D4276F` | `#4E3A9E` |
| `night` | dark | `#15122B` | `#1F1A3D` | `#F5EAD3` | `#F5EAD3` | `#9D94BC` | `#6880F1` | `#4CC9F0` | `#F8348D` | `#B95AF7` |

- **Category tokens (`cat1`–`cat4`):** Only when 3–4 items of one kind must be distinguished (bases, amino acids, masks, chips, vectors). Rose: `#EE4C8B #7E5DBD #AD0255 #433193` (L\* 57, 47, 37, 28). Night: `c3, c1, c2, c4` (`#F8348D #6880F1 #4CC9F0 #B95AF7`). Keep `c2` (not `cat2`) beside `c3`.
- **Derived dark-object tokens:** `'deep'` (`#070512` on dark, `ink` on light) and `'rubber'` (dark tyre rubber in both palettes; never use `ink` for dark physical objects—`ink` is cream on Night).
- **Rose discipline:** `c3` marks ONE element per frame and pairs with shape/print differentiation (F4-C dual pass + wax band or distinct geometry). Use `ink` at 62% (`ink2` role) for secondary structure, `mute` at 55% (`hair` role) for context, 7 px halftone pitch inside instrument shapes `< 120 px` (14 px large).
- **Night discipline (AA-lifted, locked):** Every Night hue is `>= 4.61:1` on `paper`/`paper2`. At most 2 hues at full saturation per frame (secondary hues at 60% alpha); context `mute` at 50%; minimum hairline **1.5 px**; deep indigo-black shadow `#070512`.
- **Night large-fill rule (`crayonDark`):** Non-wash solid Night crayon fills (bars, blocks, slabs) use **`0.5×` Rose fill strength at `0.72` opacity** (`<= 0.55×` / `<= 0.78` op enforced by `nightFillStrength`); card plate shadows drop to **`0.43`**. (`waxBand` and 12 px `tableRules` row tabs pass `noNightDim: true`.)

No pure white paper. Default palette `rose`; dark `night`. Parked palettes (`press`, `mint`, `pitch`, `plum`) reside in `engine/parked.js`.

## 4. Two registers and the pens

Every mark belongs to one register:

| | **Print register** (editorial) | **Instrument register** (precision) |
|---|---|---|
| What | crayon plate frame, background, L3 open labels/tags, F4-C hero numbers/words, medallion rings, stickers, large apparatus bodies (`>= 40 px`), cue pen marks (`mark`) | anything whose **position, size, count, or shape is data or anatomy**: axes, ticks, curves, data points, matrix/grid cells, kernels, network edges, vectors, membranes, nuclei, organelles, DNA, leaders, dimLines, scaleBars |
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
- **Crayon & offset fills (`fill: 'crayon'`):** Default area/body fill in **both** print register (`mis: 3`, `1.5` wash) and `reg: true` (`mis: 0`), replacing flat `solid` / dot `shade` on colored data areas, wedges, bars, and bodies. Light: crayon tint + clipped `-24°` wax strokes + flecks; Night **`C1` Velvet Cross-Grain Oil-Pastel**: pure hue tint + two clipped wax passes (`-24°` main, `+12°` cross-weave) + `paper2` pin-tooth flecks + `litInk` sheen (zero `DEEP` flecks), with large non-wash solid bodies dimmed per §3 (`0.5× @ 0.72 op`); `wash: true` uses tint + one `-24°` pass + soft 4B edge (no flecks). One 12 px down-right plate shadow (`c4` 0.30 + grain on Rose; `#070512` at `0.43` on Night). Reserve `solid` for `paper`/`paper2` knockouts, tiny pixel cells, and faint low-alpha tracks (`<= 0.14`); `tone1..4` (`r=1.8..4.8`) for density data only; `shade` (legacy fallback: 16% light / 22% dark tint + far-side dot ramp from 60%, pitch 14 px / 7 px `< 120 px`); `hatch` for absent/blocked/negative.
- **Small bodies & layer-value contrast:** Cells, nuclei, pips, dots, and particles use `RisoPens.cell()` + `RisoPens.blobPts()` (`S.pip` with dark 4B rim: `ink`-mixed light / `DEEP` dark; below scale 1 use thinner pencil `~0.95` + stronger fill; `flatBodies: 0`). Behind foreground `S.pip`, ticks, or marks, dim colored washes with `{ wash: true }` (never heavy `fa >= 0.3 / op >= 0.4` behind marks).
- **Focus & markers (zero blur, zero text containers):** One element at a time is live; siblings fade to **`0.38` (`rose`) / `0.42` (`night`)** (`Ink.cue` `spotlight` keeps `0.45`; verify faded text stays legible on textured paper—raise fade before strengthening paper). No CSS/SVG blur/drop-shadow, no felt circling, and no containers/pills behind text/labels/tags (`focusMark('container', { tag: true })` is empty; `S.plotBox` draws nothing).
  - Hero numbers use **F4-C** (§9); open labels/tags use **L3** (§9).
  - Non-text focal elements (`<= 12` elements, `<= 12%` stage area): **Rose** discs = 2.5 px stock gap + 3 px spot keyline, boxes = offset spot keyline, wires = crisp 4B (zero wide halo), bars/pips = 4-rung `RA` halo; **Night** discs = `NB` core + pool, boxes = hairline + `NA_RIM`, wires = at most 2 tight crisp rungs (`[[2, 0.45], [5, 0.18]]`), bars/pips = `NA` halo.
  - Geometric marks use `Ink.micro.marker` (`box`, `underline`, `focus`, `highlight`, `tick`).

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
  - Digits, operators, brackets, `\mathrm`: `Shantell Sans 600` (`font-style: normal`); `.mathnormal` variables: italic `KaTeX_Math 400`; `.boldsymbol`: `KaTeX_Math 700 italic`; metric-bound pieces (`.sqrt > .root`, `.sqrt .hide-tail`, `.accent-body`, `.delimcenter`, `.delimsizing.size1..4`, `.delimsizing.mult`, `.op-symbol.large-op`, `.stretchy`, `svg`) stay on KaTeX fonts; `#crayon-c1-0` tooth, zero blur/drop-shadow (`--ink-glow` on Night).
  - Stacked fractions (`\frac` / `\dfrac`) only (`inlineSlashFraction: 0`).
- **Qualified labels & tabular numerals — `2B`:** `labelVideo` keeps `s`/`S`, `n`/`N` case exact; structural chips stay CAPS; table/worked values use `JetBrains Mono 600` (`tabular-nums`). `qual: true` (max 7 words) counts as 1 semantic word unit.
- **Hand notes:** `Shantell Sans 600` only (no 700 faux-bold), 36–38 px outside tables, 2–3 short stacked lines in `>= 160 px` gutter, converted via `RisoPens.pencilizeHandText` in `window.__ink.ready` (`unpenciledHand: 0`).

## 7. Layouts, proportions & placement

- **Slots & margins:** `solo` (x 330–1590, y 130–950; `form.soloW` widens `plot`/`bar` to 1400 px x 260–1660), `split` (cause left, effect right, visible link), `hero+read` (62% hero / 38% readout). Safe margin: 70 px (`plate`: 110 px).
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
- **Sequential & active cinematography (`Ink.video`):** `retire` (`0.6 s io` + `40 px` drift), `replace` (`0.6 s` + `0.3 s` breath + `0.9 s` entry), `solo`, `dockChip` (`<= 12%` safe area), `cutaway`, `contrast`, `split`, `zoom` (continuous lerp); lesson cuts use `Ink.lessonCutFrame`.
- **In-situ mechanisms & `Ink.fx`:** Never fly `< 64 px` dots `> 300 px` across a crowded stage; keep mechanisms in place, `>= 44 px` value carries, anchor-bound `Ink.fx` (`trace`, `sweep`, `travel`, `pulse`, `pop`, `gridWarp`, `residualSquare`, `dualSync`/`link`, `pulseCascade`, `basisShear`, `condCrop`, `stepPath`, `rollAlong`, `bouncePath`, `morphShape`), and mandatory pre-`assets.js` Shot-Craft pass on `/ink-video`.

## 9. Components for explaining

- **Hero number → `F4-C` (v3 locked):**
  - **At rest (`S.num`):** Plain two-pass print with NO `heroPatch`, dots, or box.
  - **When live (`S.focusNum` / live `S.num`):** Scale `<= 1.08×` anchored at baseline centre (layout room reserved), second print pass offset `(+10, +8) px` at `0.45` (`c4` multiply on `rose` / `c2` cyan screen on `night`), optional crisp 4B pointer arrow (`to: [x, y]`), and one ragged partial-height `fill: 'crayon'` wax band (`#crayon-c1-0`, `mis: 0`): spans `-0.07·H` below baseline to `+0.72·H` above (hard cap `<= 0.80·H`), width = ink bounds `+18 px` L / `+26 px` R, long edges ragged `±3 px`, ends hand-cut `±5 px`, rotated `-1°`; Rose `c1` (`#EE4C8B`) at `0.55` multiply, Night violet group opacity `~0.50` (`>= 3.0:1` WCAG contrast). Unit sign (`%`) matches digits; unit word (`eV`) smaller label font on same baseline; true minus (`U+2212`) with `0.06 em` gap; auto-fits `maxW`.
- **Open editorial labels → `L3` (v3 locked):** `S.tag` / `S.label` render bare `#crayon-c1-0` hue crayon type + at most one partial 4B underline (`~62%` width, `3.4 -> 1.5 px` taper, default on `S.tag` without leader) or 4B leader (`7/10 px` crayon dot), `28 px` clear zone; live vs rest shown solely by hue, opacity, and underline. Capsules and live-label focus pills are retired.
- **Rejected / trap styling → `4A`:** Opposer-hue `c2` diagonal crayon strike (`>= 6 px`, `data-role="strike"` Layer 6 / `.ink-math-strike` HTML KaTeX) strictly above readable `70%` digits + `c2` callout tag (`ΔE00(c2, c3) >= 26`).
- **Invisible `S.plotBox` & real drawn objects:** `S.plotBox` emits zero edges, shadows, or stock fills (stays an invisible layout/lint region for `graphicFill`/`qualifyPlotBox`/`ungroundedPlots`). Real drawn objects stay: cards, tables and row/cell highlights (`DATA_OBJECT_CRAYON_ROLES`: `'data-cell' | 'cell-highlight' | 'row-highlight' | 'col-highlight' | 'swatch'`), blocks, rulers, beam, and thin accent bars (`h <= 30 px`).
- **Live parameter & Equation spotlight:** `c4` dial/slider turns live; `\lv{..}` in `S.math` dims non-live terms to 34% while a figure responds.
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
- **P2 semantic & video:** `graphicFill` (`32×18` non-text grid over `[84..1836, 84..996]`: `< 45%` fail, `< 55%` warn; `qualifyPlotBox` ensures empty `S.plotBox` cannot game fill), `quadrantWaste`, `ghostChips`, `zOcclusion`, `paletteCollision` (CIEDE2000 `ΔE00 >= 18`), `lightFilter` (`#crayon-c1-0` & `#crayon-c1-sm` allowlist), `antiCollage` (`> 2` simultaneous boxed panels), `wireframeTextBox` (`wireframeTextBoxes`), `--sample keyframes`, bound `shows[]`, clean `captions.vtt`, Gate 6 (`audit-gate6.json`).
- **V6 v3 visual-lock:** `textBackdrop` (bans fills/patches/pills/tapes behind text; exempts F4-C wax band `<= 0.80·H`, thin accent bars `h <= 30 px`, and `DATA_OBJECT_CRAYON_ROLES`), `greekFallback` (`greekOutsideKatex`), `nightFillStrength` (large non-wash Night crayon fills `<= 0.55×` & `<= 0.78` op), `focusNoContainer` (scale `<= 1.08×`, zero focus pills), `focusNoBlur`, `waxBandHeight` (`<= 0.80·H`; `>= 0.90·H` fails `boxedText`/`wireframeTextBox`), `labelContainer` (no `S.tag` capsules), `nightBandContrast` (`>= 3.0:1`).

## 11. Locked visual summary (v3 / V6 quick contract)

| Rule | Locked behavior | Section |
|---|---|---|
| Nothing behind text | Text, numbers, equations straight on textured paper; `textBackdrop: 0` | §1.5, §2 |
| Page & frame (`plate`) | `paintPastelBg` at `pi = 0.42`, `figs: []` (no calm band); original frame in `pen: 'crayon'` | §5, §6 |
| Invisible `S.plotBox` | Zero edges/shadows/fills drawn; invisible layout/lint region only | §2, §9 |
| `F4-C` Hero number | Rest: plain 2-pass print (`heroPatch` retired). Live: `<= 1.08×`, `(+10,+8) @ 0.45`, partial wax band (`-0.07·H..+0.72·H`, `<= 0.80·H`), zero blur | §9 |
| `L3` Open labels | Bare `#crayon-c1-0` hue type + optional partial 4B underline (`~62%`) or leader, `28 px` clear zone; capsules retired | §9 |
| `S1` & `1B + C1-0` | `#crayon-c1-0` / `#crayon-c1-sm` on all SVG text; Greek/macrons -> `KaTeX_Math-BoldItalic` (`k=1.12`, `+0.027 em`, NBSP); `1B+C1-0` equations | §6 |
| Pens & Night fills | Default `pen: '4b'` + `fill: 'crayon'`; Night large non-wash fills `0.5× @ 0.72 op` (`0.43` shadow); `DATA_OBJECT_CRAYON_ROLES` preserved | §3, §4, §9 |
