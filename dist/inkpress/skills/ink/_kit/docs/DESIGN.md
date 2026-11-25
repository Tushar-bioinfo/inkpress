# Inkpress — design contract

One look-and-motion system for teaching visuals: animated scenes, static SVG, HTML pages, video.
The picture explains. Text only names things. Everything below is a rule, not a suggestion.

## 1. The five laws (plus Law 0)

0. **Few words, many facts.** Minimal text never means minimal information. Every hero shows, inside the
   drawing itself, four things: the **cause** (what moves or is changed), the **mechanism** (the parts it acts on
   and how), the **quantity** (how much, encoded in geometry a learner could measure), and the **context** (the
   larger structure it sits in). The real object, its abstraction, and the link between them appear together.
   Detail is drawn with registered, precise lines; print effects stay on the frame, tags and hero type.

1. **One driver, one response.** Every scene has ONE number that changes over time (an angle, a
   temperature, an energy, a row index). The picture reacts to it in the same frame, and every number
   on screen is computed from it. Nothing is tweened on its own. Nothing is hardcoded.
2. **The main event sits in the middle.** The hero occupies the centre of the stage and at least half
   its width. A side element may exist only while it shows something the hero cannot, and it enters
   when it is needed, not before. In free scenes, never more than 3 groups on screen (standard forms
   allow up to 6 pictured parts). If more are needed, cut to a new scene.
3. **Read less.** At most 12 content words on screen at any moment (numbers, math, and structural labels
   such as shape chips and row/col roles are free). No sentences. No subtitles. No legends: label the object
   itself. A title is optional, at most 4 words, and uses an exclusive centered opening moment (`hold: 'solo'`)
   that exits completely before foreground drawing (`hold: 'stay'` is allowed on `static: true` stills only).
4. **Big type or no type.** Stage is 1920x1080. Nothing below 34 px. Labels 40-56. Equations 80-120.
   Hero numbers 140-240. V4 companion scale (section 11): KaTeX beside a table or plot 60-72, secondary mono
   labels outside the table 34-36, hand notes 36-38. Fractions are always stacked (`\dfrac`), never `a / b`.
5. **Texture means something: tone = how much; shade = form; never tone as decoration or behind text/pips.**
   Flat ink = the thing. Shade = halftone that falls across PART of a shape from the scene's one light, never a
   coat over the whole shape. Full-coverage tone (`tone1..4`) only where the dot density IS the quantity on
   unlabelled surfaces (a liquid getting denser, a probability area without digits or pips). Halftone `tone1..4`
   and `hatch` are **NEVER** placed directly behind digits/text or underneath countable pip grids (only pale
   hero-number patches are exempt); numeric/matrix cells use solid `paper`/`paper2` + flat intensity tint +
   geometric polarity bar (`Ink.micro.cell`). Hatch = absent / blocked / negative. Never fill an area with dots
   because it is empty.

## 2. Banned (these are the slop patterns; the linter and the reviewer reject them)

- Bordered text cards, info panels, "label over tiny value" boxes, stat tiles.
- A heading on every scene; a sentence under a heading; footers, brand pills, page chrome with words.
- Text under 34 px; grey-on-cream captions; mono micro-labels.
- Two charts side by side with nothing in the centre.
- A static frame: any 2 s span (except the final hold or a declared hold) where nothing moves.
- A number that changes with no visible cause; a bar that grows with no source.
- Raw hex colours in scenes (use palette tokens); more than 4 hues; gradients (use halftone).
- Decorative glow. Glow marks the single live thing being talked about (section 4, Hybrid glow), nothing else.
- Offset or wobble on a data point, data curve, data cell or anatomy line (instrument register only).
- A number with no geometric twin; an invariant repeated per panel.
- A topic about a real object (tissue, image, signal) drawn without the object.
- Hatch used for emphasis (hatch means absent, blocked or negative).
- Three scenes in a row with the same skeleton.

## 3. Palettes (tokens)

`paper` background, `paper2` quiet panel tone, `ink` lines and text, `mute` guides and ticks,
`c1` the subject / positive, `c2` the opposer / negative, `c3` the answer (one thing per frame),
`c4` the control or parameter.

| id | kind | paper | paper2 | ink | mute | c1 | c2 | c3 | c4 |
|---|---|---|---|---|---|---|---|---|---|
| rose  | light, 2-ink | #F4ECDD | #EADFCB | #2B1A4F | #7A6A93 | #EE4C8B | #6A4BA8 | #D4276F | #4E3A9E |
| night | dark | #15122B | #1F1A3D | #F5EAD3 | #9D94BC | #6880F1 | #4CC9F0 | #F8348D | #B95AF7 |

Category shades `cat1`-`cat4`: only where 3 or 4 things of one kind must be told apart (DNA and RNA bases,
amino-acid beads, mask instances, table chips, a third vector or series). Rose: #EE4C8B #7E5DBD #AD0255 #433193,
the c1-c4 hues spread in lightness (L* 57, 47, 37, 28); night: cat1-cat4 = c3, c1, c2, c4 (#F8348D #6880F1
#4CC9F0 #B95AF7). Next to the answer (c3) keep c2, not
cat2: they have the same lightness. Everything else keeps c1-c4.

Palette discipline refinements:
- **rose:** `c1` and `c3` share a pink family, so `c3` appears on **one** element per frame and always pairs with a print/highlight device (hero patch or `c3` glow) so the answer is marked by shape as well as hue. Use `ink` at 62% opacity (`ink2` role) for secondary structure and `mute` at 55% (`hair` role) for the context plane. Use 7 px halftone pitch inside instrument shapes narrower than 120 px (14 px for page texture and large areas).
- **night (V5 W5 R1 AA-lifted, locked).** Every night hue is >= 4.61 : 1 on `paper` and `paper2`. At most **two** hues at full saturation per frame; secondary hues drop to 60% alpha. Context plane uses `mute` at 50%. Glow appears only on the single live element, never on context. Minimum hairline width is **1.5 px** on dark palettes.

No pure white paper, ever. Any look works with any palette. Default: `rose`; dark: `night`.
Four more palettes (`press`, `mint`, `pitch`, `plum`) are parked in `engine/parked.js`.

## 4. Two registers and the pens

Every mark belongs to exactly one register:

| | **Print register** (editorial) | **Instrument register** (precision) |
|---|---|---|
| What | plate frame, background, brush tags, hero numbers and hero words, highlighter blocks, hero patch, medallion rings, stickers, large flat apparatus bodies (>= 40 px), teacher pen marks from cues (`mark`) | anything whose **position, size, count or shape is data or anatomy**: axes, ticks, curves, data points, grid/matrix cells, kernel windows, network edges, vectors, membranes, nuclei, organelles, DNA, leaders, dimension lines, scale bars |
| Wobble | 1.4 px | `0` for straight segments and data curves; `<= 0.25 px` for organic membranes; `<= 0.4 px` outer silhouette |
| Offset fill | scaled `clamp(0.035 * min(w, h), 3, 8)` px; none below 90 px | **never**: fills sit inside their outline (`S.g({ reg: true })`, `off: false`) |
| Joins | round | `sharp: true` for rectilinear structure (cells, grids, plot frames); round for organic |
| Halftone | may spill one end (highlighter) | clipped to the shape; dot size ramps for shade; full coverage only where density is quantity |

### Instrument stroke hierarchy (5 widths) & 3-plane depth
- **5 widths:** `hair` (`1.25 px`, `1.5 px` min on `night` — internal grids, chromatin, ECM fibres, minor ticks, hatch), `fine` (`2 px` — secondary structure, major ticks, leaders, dimLines, quiver arrows), `guide` (`3 px` — axes, plot frames, context outlines), `mark` (`5 px` instrument / `6 px` print — primary structure, data curves, primary edges), `hero` (`7 px` instrument / `9 px` print — outer silhouette). Under `scale` cues and zoom, divide stroke widths by the scale factor for screen-space stroke invariance.
- **3 depth planes (squint test at 25% size must separate them):**
  - **Context:** `mute`, alpha `0.35–0.55`, `hair` stroke (surrounding tissue, unused grid cells, reference diagonal).
  - **Structure:** `ink`, alpha `0.62–1.0`, `fine` / `guide` stroke (axes, cell walls, scaffold).
  - **Subject:** hue token, alpha `1.0`, `mark` / `hero` stroke + clipped shade (live teaching target).

All geometry is seeded: same scene + seed = same bytes. No `Math.random`, no SVG filters on light palettes.

- **Felt line.** Round caps and joins. Print widths: guide 3, mark 6, hero 9. A slow wobble: displace points
  along the normal by smooth seeded noise, amplitude 1.4 px, wavelength about 90 px. Straight lines
  stay nearly straight; circles close with a 6-10 px overshoot tail like a pen lifting. Not shaky.
- **Offset fill.** In print register, the fill is a separate shape shifted (+8, +8) under the outline (scaled down on smaller print shapes, zero below 90 px), so the colour sits off its line like a misregistered print. In instrument register (`S.g({ reg: true })`), offset is strictly zero. Fill kinds: `solid`, `shade` (the default for form), `tone1..tone4` (data only), `hatch`.
- **Halftone pen = shade.** One light per scene (seeded, default from the top-left). A shaded shape
  gets a flat tint of its hue (light palettes 16 %, dark 22 %); dots of the same hue cover only the
  far side, away from the light: they start about 60 % across the shape with tiny dots and grow to
  full size at the far edge (true halftone: the dot SIZE ramps), so at most about a third of the
  area carries dots. Grid pitch 14 px (7 px inside instrument shapes < 120 px), angle per look. Dots are a second ink: they may overlap outlines by the offset in print register, and stay clipped in instrument register. Full-coverage tone (tone1 r=1.8 .. tone4 r=4.8) is for data only.
- **Highlighter block** (behind a brush tag): a rough parallelogram, rotated -1.5 deg, no outline,
  flat hue (light 35 %, dark 24 %), with dots spilling off ONE end only (the shaded end: the last
  25 % of the block and a little past its edge). Hand placed, never a neat box or card.
- **Hero patch** (behind a hero number or hero word): see section 9.
- **Brush tag.** A short label (1-2 words) on a brushed swatch with ragged ends.
- **Medallion.** A subject sits on an offset shaded disc inside a dashed felt ring.
- **Sticker.** The body is clean flat colour (the art's own halftone is smoothed away); it may take
  the scene's shade on its far side, subtly, nothing more.
- **Focus & markers (V5 W5 Hybrid glow).** One element at a time is "live". The live element gets a glow chosen
  per element class and palette (stepped same-hue rungs, zero CSS/SVG filters), and every non-focus group fades:
  - **Rose Hybrid** (siblings dim to `0.38`): discs get Option B (a 2.5 px stock gap + 3 px spot keyline); text and
    KaTeX get a warm sunlit paper backing (never on tags, never on container keylines); containers (tags, boxes)
    get a crisp offset spot keyline; wires keep the CURRENT 6-rung open ladder; bars and pips get the Option A
    tight 4-rung halo.
  - **Night Hybrid** (siblings dim to `0.42`): discs, text and KaTeX get Option B (luminous core + ambient pool,
    lit glyph fill); containers get Option A (hairline + rim); wires, bars and pips get the Option A tight halo.
  - `Ink.cue` `spotlight` keeps its own sibling dim of `0.45` in both palettes.
  Glow applies ONLY to active focal marks or front digits (`<= 12`
  elements, `<= 12%` stage area — never whole containers, outer frames, hatch/tone fills; `S.plotBox({ live })`
  lights the rim only and never dims its ground). **No felt circling** anywhere (the old `focusMark` rings are
  retired). When a shape mark is needed, use `Ink.micro.marker` `box`, `underline`, `focus`, `highlight` or
  `tick` (legacy `circle` / `corners` / `bracket` map to these). A live hero number gets no underline: its
  patch already marks it.

## 5. Backgrounds (never the same twice, never busy)

Painted once per scene on a canvas from `seed`: paper colour, fine grain, then the look's recipe
picks from seeded options (which hues, where, screen angle, pitch). Ink coverage of the background
stays under 18 % of the stage and never sits under the hero's centre: blooms live at edges and corners.
The page's own screen (the `plate` dot screen, the `poster` disc) is paper texture and stays as it is;
law 5's shade rule is about the assets drawn on the page, not the page.
One scene in four gets a `quiet` background (paper and grain only).
**V4 (locked, section 11):** the V4 plate is oil-pastel only, with no page-wide dot screen; the dot screen
above belongs to the V3 `plate` look.
Scenes with dense instrument-register detail may set `bg: 'knockout'` (via `Ink.micro.knockout`) to clear
the plate's dot screen inside a borderless, soft-edged paper region behind the precision subject without
creating a bordered box or card.

## 6. The two looks

A look = fonts + ornament + background recipe + component styling. Scenes do not change between looks.

| look | from | display / number | label | ornament | background recipe | palettes (light / dark) |
|---|---|---|---|---|---|---|
| `plate` | Optical Density print (the favourite) | Space Mono 700 caps, tracked 0.08em; hero numbers Big Shoulders Display 900 | Space Mono 700 caps | thick hand frame inset 36 px with a thin second line, corner hatch ticks, registration targets outside frame | even fine dot screen in c1 at tone1 over the whole plate (the old tone lozenge behind the hero is retired) | rose / night |
| `poster` | "Why clean metals quench" | Big Shoulders Display 900 | Space Grotesk 600 | none | one huge halftone disc coming in from the left, right or bottom edge, most of it off stage, 36 px clear of the scene's ink box; flat otherwise | rose / night |

Default look `plate`. Three more looks (`medallion`, `sheet`, `board`) are parked in `engine/parked.js`.

Math is always KaTeX, coloured by token: a symbol keeps one colour everywhere it appears
(in the equation, on its arrow, on its bar, on its number).

## 7. Layouts

- `solo` — hero in the centre box (x 330-1590, y 130-950). One readout may dock to a corner of the hero.
  A form may widen it for one variant (`form.soloW`): `plot` / `bar` gets a centred 1400 px hero (x 260-1660).
- `split` — cause on the left half, effect on the right half, and something visibly travels between them.
- `hero+read` — hero centred in the left 62 %, one live readout (big number) in the right 38 %.

Safe margin 70 px (inside the frame for `plate`: 110 px).

## 8. Motion

- **Story-first 5-year-old pacing (`STORY_PLAN` / `Ink.stage` + `Ink.cue`):** Declare beats before drawing —
  one focal question (`<= 8` words) and at most ONE driver change or camera move per beat (never move a data
  driver during a camera zoom/pan). Use `Ink.cue` `camera` (`1.2–1.5 s` `io`, `1.0–3.2x` with screen-space stroke
  compensation), `focus` / `glow` (Hybrid glow on the target, rest fades to 0.38 rose / 0.42 night) /
  `spotlight` (rest fades to 0.45), never a ring,
  and `fx` (anchor-bound `Ink.fx` effects).
  Maintain exact `A -> B -> A` wide framing parity between opening and closing beats.
- **Exclusive opening title (`hold: 'solo'`):** Optional centered title (`<= 4` words) plays alone for `1.85 s`
  followed by a `0.15 s` clean paper breath (`2.0 s` total) before scene-local `t = 0` begins.
- Moves 0.6-0.9 s `io` (cubic in-out). Entrances 0.4 s `out`. Arrivals of a result may overshoot once.
- Lines draw on along their length. Fills arrive 0.15 s after their outline. Tags pop (0.85 -> 1.03 -> 1).
- Opening wide overview hold `>= 2.0 s`; post-change read hold `>= 1.2 s` (`>= 1.5 s` in `teach`); end every
  scene with a `>= 2.0 s` closing hold.
- Numbers roll because their driver moves. A value that jumps is shown jumping (flash, travel), never faded.
- **In-situ mechanisms & anchor-bound effects (`Ink.fx`):** Never animate a tiny `< 64 px` dot/ball across
  `> 300 px` of crowded stage to represent physical transfer. Dim distractors and show the physical mechanism in
  place (e.g. incident light attenuating directly through a zoomed specimen) or use anchor-bound `Ink.fx` effects
  (`residualSquare`, `dualSync`/`link`, `pulseCascade`, `sweep`, `basisShear`, `condCrop`) and large (`>= 44 px`)
  readable value carries.

## 9. Components for explaining

- **Live parameter**: a dial or slider in c4 that visibly turns while the hero responds.
- **Hero number** (and hero word, the display title), three layers back to front, as in
  `ref/hero-number-target.jpg`: (a) a pale hero patch: a plain rectangle with a slightly rough edge,
  0.25 em wider than the ink on each side, its top about 25 % of the digit height below the digit tops (the
  top of the number stands clear) and its bottom a quarter of the digit height below the baseline; the hue at 8 % flat plus
  a regular dot grid at 20 % (dark: 10 % and 26 %); rotation under 1 deg, no outline, no spill; it
  never competes with the digits. (b) A copy of the digits in a light tint of the SAME hue (mixed
  50 % toward paper), shifted 0.06 em right and down: a second, misregistered print pass. (c) The
  digits in the full hue, crisp. Patch and copy use the number's own colour token; on dark palettes
  a live number glows on the front digits only. A unit sign (%) is the digits' size and font; a unit
  word (eV) is smaller, same baseline.
- **Equation spotlight**: whole equation visible but dim; one term lit at a time and a picture
  answers "what does this term do" by moving.
- **Table as chart & numeric cells (`Ink.micro.cell`)**: cells are large (row height 130+ in standalone tables;
  `>= 56 px` in dense grids) on rounded paper stock with a crayon intensity tint and a corner polarity pip
  (never halftone `tone1..4` or `hatch` behind digits or countable pips); one
  operation at a time sweeps rows/columns (`Ink.fx` `sweep`), values travel cleanly with a paper pill backing.
- **Sticker**: an illustrated subject (animal, instrument) as a 2-layer ink mask recoloured by palette;
  flat body colour, optional subtle shade.

## 10. Review, cheaply & information-density checklist

One still or filmstrip contact sheet (6 frames at even times) is the whole visual review.
`tools/lint` gives numbers for: min font size, words on screen, text overlap, safe area, hero centring,
motion coverage. Fix what lint reports; in `standard` mode look once at the still or sheet, fix at most
one thing, and rebuild once (never loop on screenshots; `eco` mode skips image inspection).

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

**Linter checks (`tools/lint.mjs`):** `toneBehindText` (halftone/hatch pattern behind non-hero text -> error),
`glowLeak` (`glowCount > 12` or `glowAreaFrac > 0.12` on dark palettes -> error), `titleExclusive` (solo title
visible alongside foreground items -> error), `titleWords` (title > 4 words -> error), `regViolation`
(instrument-register mark with offset or illegal wobble -> error), `domTextCut` (UI `#say`/`.btn`/`.dot`/`.knob`
horizontal overflow -> error), plus `rawColour` (including inline HTML `<script>` and `String.fromCharCode(35)`).
V4 checks, enforced whenever the probe (or a `__annCheck()` result passed as `annCheck`) reports them, must all
be 0: `flatBodies`, `flatCards`, `unpenciledHand`, `ungroundedPlots`, `inlineSlashFraction` (also derived from
every math item's LaTeX). `outOfSafe` is measured in stage space (1920x1080), never raw viewport pixels.

## 11. V4 riso craft (locked)

The V4 style lock replaces older V2/V3 visual notes wherever they disagree. Every rule is checked by
`ann-check.js` / `tools/lint.mjs` where it can be measured; the rest is the eye check.

- **Direct on the plate.** An oil-pastel background (`bg=pastel`, intensity 0.6, seeded, thinning near the
  figures) with **no page-wide dot screen** (`dotPatch` is for the hero only). At most 3 groups sit straight on
  the plate. **No** collage sheets, taped notes or cards.
- **Cream band behind boxes only.** A soft `PAL.paper` wash (blur 22 px, opacity 0.7) sits behind figure, plot
  and specimen boxes only. Bare text, equations and numbers sit on the normal oil-pastel background.
- **Soft Pastel plot ground.** Every plot, matrix, table or specimen box is `shadowBox(x, y, w, h)` +
  `RisoPens.plotFill(x, y, w, h, PAL, defs)` + drawn `edges()` (seg overshoot 8). **Never** a flat `PAL.paper`
  card (`flatCards: 0`); **never** bare open axes straight on the oil pastel (`ungroundedPlots: 0`).
- **Pens, shadow, fills (light palettes).** Soft 4B pencil (`RisoPens.draw('sketch', 'soft', ...)`): closed shapes wobble, open
  data curves stay exact. One uniform 12 px down-right plate shadow (`c4` at 0.30 + grain, cut at the casting
  outline). Fills are crayon tint + clipped -24 deg wax strokes + flecks (3 px misregister); hatch = negative or absent.
- **Night crayon `C1` · Velvet Cross-Grain Oil-Pastel (V5 W5, locked).** On dark palettes a crayon body is the pure
  hue tint + two clipped wax passes (-24 deg main, +12 deg cross-weave) + `paper2` pin-tooth flecks + a few `litInk`
  sheen strokes; zero `DEEP` flecks. A `wash` is the pure hue tint + one -24 deg pass + a soft 4B edge, no flecks.
- **Tags by palette (V5 W5, locked).** Light (`rose`) keeps the CURRENT Soft Pastel pill: fill
  `mix(hue, paper, 0.66)`, 4B edge, 6 px plate shadow. Dark (`night`) uses **Tag O · Wax Underswoosh**: fill
  `mix(hue, paper2, 0.84)`, zero outline, nothing behind the text, and a pressure-tapered wax swoosh along the
  pill's bottom edge. Only real pills get the swoosh (some padding, w >= 28, h >= 24); thin accent bars and padless
  coins keep the Soft Pastel body (the non-pill guard).
- **Small bodies.** Cells, nuclei, pips, dots and particles use `RisoPens.cell()` + `RisoPens.blobPts()`, never a
  flat fill + hairline stroke (`flatBodies: 0`). Below scale 1, use a thinner coloured pencil (w about 0.95) and a
  stronger fill.
- **Layer-value separation & foreground-over-wash contrast.** Whenever foreground points (`S.pip`), ticks, bars, or
  marks sit over a same-hue or colored background band/wash (`S.crayon`), dim the background wash with `{ wash: true }`
  (tinting strongly toward `PAL.paper` on light palettes, low-alpha translucent on dark palettes, with a soft crisp
  perimeter) — never put heavy `fa >= 0.3 / op >= 0.4` crayon fills behind foreground data marks. Filled pips carry
  a rich pigment fill plus a contrasting dark 4B rim (`ink`-mixed on light, `DEEP` on dark; never same-hue low-contrast
  outlines). Always verify figure-ground separation in both `rose` and `night`.
- **Responsive small-window scaling.** Whenever mounting a form or component inside a smaller sub-window (multi-panel
  grids, `one-driver` small multiples, inset readouts), compute box-aware metrics via `Ink.boxScale` / `Ink.boxMetrics`
  and honor `Ink.fitBox` / `Ink.layoutBoxes` / `spec.fit` so pip radii, stroke weights, pill padding, and plot margins
  adapt gracefully without cramming or overlapping.
- **Companion type scale.** Hero 140-240 px (Big Shoulders Display 900, dual-plate on a `c1` `dotPatch`).
  Primary headers >= 40 px. Secondary mono labels outside a table 34-36 px (floor 34, Space Mono 700 caps,
  <= 12 words). KaTeX standalone 80-100 px; KaTeX beside a table or plot 60-72 px (never oversized next to it).
- **Stacked fractions only.** Never write a fraction with an inline slash (`a / b`, `e^z / \sum e^z`) in an
  equation, label or value row. Stack it with KaTeX `\frac` / `\dfrac` (or the word `OVER` in a mono title).
  `tools/lint.mjs` (`inlineSlashFraction`) and `ink lesson lint` (every `tex`/`sym`/`rowTex` field) fail it.
- **Hand notes.** Shantell Sans **600** only (`700` faux-bolds: the font ships 600), 36-38 px outside a table,
  2-3 short stacked lines in a >= 160 px gutter, converted with `RisoPens.pencilizeHandText(fg, PAL)` inside
  `window.__ink.ready` after `document.fonts.ready` (`unpenciledHand: 0`).
- **Golden centering and alignment.** An element or column that sits between two boundaries (an equation column
  between a table edge and the plate border, a hero, a caption) is optically centred between them, and stacked
  companions share one vertical axis with balanced left and right breathing room.
- **Placement.** Labels clear the 12 px box shadows; braces bulge away from the figure (+48 px label); arrows stop
  short of text. Under live sliders, curve value labels move clear of the curve and dots, close axis ticks spread
  apart, and long hero numbers auto-fit inside their `dotPatch`.
- **Tokens Night (dark, locked, V5 W5 R1 AA-lifted).** `#15122B / #1F1A3D / #F5EAD3 / #9D94BC / c1 #6880F1 /
  c2 #4CC9F0 / c3 #F8348D / c4 #B95AF7` (the `night` tokens; `cat1..4 = [c3, c1, c2, c4]`). Plot stock is deep and dark (never milky), the plate shadow is deep indigo-black
  (`#070512`), and the background, crayon and hand-note pencil are dark-aware.
- **V4 motion FX.** `Ink.fx` `trace`, `sweep`, `travel`, `pulse`, `pop` and `gridWarp` (a whole plot grid carried
  by a 2x2 matrix, for linear maps) plus the `focus` cue; a Beat 0 opening title plays alone. Every keyframe passes the same checks.
- **Lesson chrome, two modes.** Both use cream paper (`PAL.paper` / `PAL.paper2`, never bright white), V4 ink
  borders and riso shadows. **(1) Class Shell** (`engine/class-shell.js` + `class-shell.css`): a pinned left
  column (V4 figure, boxless 3-column slider rows [symbol, aligned filled track, mono value], a `Back / dots /
  Next` bar) beside one 19 px reading column, split by a 20 px 70/30 drag divider; the reading line alone sets
  the active step (no hover jumps); think stops mask totals as `?` in figure and prose until answered; notes live
  in a final "Keep this"; keyed symbol colours; padded cream equation cards with stacked fractions; the figure
  hides its formula until the formula step. **(2) Step-player** (`lesson.html`): responsive scaling, `#say` /
  `#bar`, `t` / `h` / `n` toggles.
- **Gate.** Every page reports all zeros before review: `errors, warnings, pageErrors, flatBodies, flatCards,
  unpenciledHand, ungroundedPlots, inlineSlashFraction`, then one 2x zoom eye check of the smallest shapes.

## 12. V5 composable engine (Waves 1-5, locked)

Full signatures: `ENGINE.md` "V5 engine contracts". These rules sit on top of section 11.

- **Composable, never hard-coded.** Every big visual is a preset over public parts that also work alone; switch
  sub-parts with `parts: [...]` / `show*` flags and rename every word, unit and symbol with options (`labels`,
  `genes`, `unit`, `rows` / `cols`, `columnLabels`, ...). No topic text, units or hex inside forms, comps, micro,
  fx or cues; `S.data('#rrggbb')` / `Ink.TRUE.*` only for true-colour specimens.
- **Focus = Hybrid glow + fade (W5).** Per-class glow (section 4): Rose Hybrid with `dim 0.38`, Night Hybrid with
  `dim 0.42` (`S.focus({ style, dim })`, `S.g({ live, dim })`, `S.focusGlow`, `S.plotBox({ live })`); the cue
  `spotlight` keeps `0.45`. Zero felt circling, zero CSS/SVG filters.
- **Pills and wax.** `S.tag`, `S.tagBody`, the highlight block and `S.label({ hero: true })` share one pill
  (`padX 24`, `padY 10`, `rot 0`): the Soft Pastel pill on `rose`, Tag O · Wax Underswoosh on `night` (section 11);
  `S.bar` wax bars and `S.table` tab-row tables; `S.num` keeps its hero patch. Retired: ragged dot-spill tag
  blocks, `brush.bold`, `brush.dry`.
- **Plot proportions (W5, locked).** Marks are sized by their own width, not by the slot height, and cards hug
  the content instead of stretching to the slot:
  - `blocks`: alone on the stage (1-2 columns) the tile may grow to 460 px (else 330) and fonts to 52 px; two blocks
    keep a 150-200 px link; RAW bars `bh = max(24, 0.11 T)` in a card padded 24 px across and `max(14, 0.06 T)`
    vertically; the SHARE stacked bar is `max(64, 0.20 T)` wide with `max(18, 0.10 T)` padding across and
    `max(pad, 0.16 T)` above / below; `Σ = 1.00` centres under the whole SHARE card.
  - `whole` / `bar`: the bar is at most `min(130, 0.24 x free height)`; the card hugs labels + leaders + bar with
    46 px of air above and below, centred in the slot.
  - `plot` / `bar`: 1400 px solo hero; column width `min(0.66 x slot, 200)`, tallest column <= 2.6 x its width,
    card hugs the columns (about 2:1). `plot` / `projections`: the rug ruler sits `14-30` px above the card edge
    with a `6-14` px gap above it; the angle chip clears pips by 20 px, feet by 12 px, search gap 16.
  - `dist` / `curve`: bell height <= 0.46 x the axis span (spare height split above and below); `dist` / `hist`:
    tallest bin <= 0.46 x the axis span.
  - `attentionScores` (L): row <= 144 px, scaled bar <= 48 px, raw wash <= 76 px, weight gauge <= 52 px; gauges
    `max(400u, numSlot + 200)`, softmax gap `max(170u, texW + 30)`.
  - `rocLinked` (L): 64 px gutter, both cards hug the ROC square (top margin 104, foot +44), bell <= 0.40 x span,
    class names, ticks and `score` pinned (`fixed: true`), names one line above the bell tops.
- **Dark objects.** Tyres and other dark bodies use the derived `'rubber'` / `'deep'` tokens, never `ink`.
- **Instruments.** `Ink.micro.cell`, `knockout`, `label`, bounded `leader` (`within`, never crossing),
  `marker` (`box`, `underline`, `focus`, `highlight`, `tick`), `dimLine` (`noCut`, witness lines), `scaleBar`
  (`{ value, unit }`) and `bluntArrow`; call `Ink.micro.beginFrame(S)` each frame before labels/leaders.
- **One question mark.** Every `?` is `Ink.fx.qMark` (cloud stamp); think stops use `fx.ponder` (0.86 veil) or
  `QDRAW.pause` (deep 0.80 scrim) with the rest of the stage at `0.30` so KaTeX dims too.
- **Contrast and sub-windows.** Foreground over wash: `S.crayon(..., { wash: true })` under dark-rimmed `S.pip`.
  Small windows: `Ink.boxMetrics` / `Ink.boxScale` / `Ink.fitBox` / `Ink.layoutBoxes`, never large-stage margins.
- **Forms.** `matrix` rows/cols carry meaning (`{ role, names }`), heat has no readout unless
  `data.readout: 'det'`; `flow` arrows carry the verb (`steps[i].via`); `tile('table')` `hl: 'plate'|'band'|'ledger'`;
  `blocks` / `flow` stay L0 overview forms — deep step-by-step teaching belongs in `ink-lesson` / `ink-motion`.
- **Flagship comps (10).** `attentionScores` + `attentionMap` (standalone) and their thin preset
  `attentionGeometry`; `convWindow`, `tissueSpecimen`, `phasePortrait`, `toggleSwitch`, `bayesPopulation`,
  `rocLinked`, `basisWarp`. Each has S / M / L LOD picked from the box (S no text, M <= 3 texts).
- **Lesson frames.** Cuts use the viewfinder `Ink.lessonCutFrame`; motion uses `Ink.motion.E.spring` for a
  single settle overshoot.
