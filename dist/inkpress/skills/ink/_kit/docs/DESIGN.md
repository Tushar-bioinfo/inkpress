# Inkpress — design contract

One look-and-motion system for teaching visuals: animated scenes, static SVG, HTML pages, video.
The picture explains. Text only names things. Everything below is a rule, not a suggestion.

## 1. The five laws

1. **One driver, one response.** Every scene has ONE number that changes over time (an angle, a
   temperature, an energy, a row index). The picture reacts to it in the same frame, and every number
   on screen is computed from it. Nothing is tweened on its own. Nothing is hardcoded.
2. **The main event sits in the middle.** The hero occupies the centre of the stage and at least half
   its width. A side element may exist only while it shows something the hero cannot, and it enters
   when it is needed, not before. In free scenes, never more than 3 groups on screen (standard forms
   allow up to 6 pictured parts). If more are needed, cut to a new scene.
3. **Read less.** At most 12 content words on screen at any moment (numbers, math, and structural labels
   such as shape chips and row/col roles are free). No sentences. No subtitles. No legends: label the object
   itself. A title is optional, at most 4 words, and by default shows only as an opening moment.
4. **Big type or no type.** Stage is 1920x1080. Nothing below 34 px. Labels 40-56. Equations 80-120.
   Hero numbers 140-240.
5. **Texture means something: tone = how much; shade = form; never tone as decoration.** Flat ink =
   the thing. Shade = halftone that falls across PART of a shape from the scene's one light, never a
   coat over the whole shape. Full-coverage tone (`tone1..4`) only where the dot density IS the
   quantity (a liquid getting denser, a cell data bar, a probability area). Hatch = absent / blocked /
   negative. Never fill an area with dots because it is empty.

## 2. Banned (these are the slop patterns; the linter and the reviewer reject them)

- Bordered text cards, info panels, "label over tiny value" boxes, stat tiles.
- A heading on every scene; a sentence under a heading; footers, brand pills, page chrome with words.
- Text under 34 px; grey-on-cream captions; mono micro-labels.
- Two charts side by side with nothing in the centre.
- A static frame: any 2 s span (except the final hold or a declared hold) where nothing moves.
- A number that changes with no visible cause; a bar that grows with no source.
- Raw hex colours in scenes (use palette tokens); more than 4 hues; gradients (use halftone).
- Decorative glow. Glow marks the single thing being talked about, only on dark palettes.

## 3. Palettes (tokens)

`paper` background, `paper2` quiet panel tone, `ink` lines and text, `mute` guides and ticks,
`c1` the subject / positive, `c2` the opposer / negative, `c3` the answer (one thing per frame),
`c4` the control or parameter.

| id | kind | paper | paper2 | ink | mute | c1 | c2 | c3 | c4 |
|---|---|---|---|---|---|---|---|---|---|
| rose  | light, 2-ink | #F4ECDD | #EADFCB | #2B1A4F | #7A6A93 | #EE4C8B | #6A4BA8 | #D4276F | #4E3A9E |
| night | dark | #15122B | #1F1A3D | #F5EAD3 | #9D94BC | #45D9C8 | #FF5C9A | #FFD23F | #A58BFF |

Category shades `cat1`-`cat4`: only where 3 or 4 things of one kind must be told apart (DNA and RNA bases,
amino-acid beads, mask instances, table chips, a third vector or series). Rose: #EE4C8B #7E5DBD #AD0255 #433193,
the c1-c4 hues spread in lightness (L* 57, 47, 37, 28); night: its c1-c4. Next to the answer (c3) keep c2, not
cat2: they have the same lightness. Everything else keeps c1-c4.

No pure white paper, ever. Any look works with any palette. Default: `rose`; dark: `night`.
Four more palettes (`press`, `mint`, `pitch`, `plum`) are parked in `engine/parked.js`.

## 4. The pens (what makes it look printed and drawn)

All geometry is seeded: same scene + seed = same bytes. No `Math.random`, no SVG filters on light palettes.

- **Felt line.** Round caps and joins. Widths: guide 3, mark 6, hero 9. A slow wobble: displace points
  along the normal by smooth seeded noise, amplitude 1.4 px, wavelength about 90 px. Straight lines
  stay nearly straight; circles close with a 6-10 px overshoot tail like a pen lifting. Not shaky.
- **Offset fill.** The fill is a separate shape shifted (+8, +8) under the outline, so the colour
  sits off its line like a misregistered print. Fill kinds: `solid`, `shade` (the default for form),
  `tone1..tone4` (data only), `hatch`.
- **Halftone pen = shade.** One light per scene (seeded, default from the top-left). A shaded shape
  gets a flat tint of its hue (light palettes 16 %, dark 22 %); dots of the same hue cover only the
  far side, away from the light: they start about 60 % across the shape with tiny dots and grow to
  full size at the far edge (true halftone: the dot SIZE ramps), so at most about a third of the
  area carries dots. Grid pitch 14 px, angle per look. Dots are a second ink: they may overlap
  outlines by the offset. Full-coverage tone (tone1 r=1.8 .. tone4 r=4.8) is for data only.
- **Highlighter block** (behind a brush tag): a rough parallelogram, rotated -1.5 deg, no outline,
  flat hue (light 35 %, dark 24 %), with dots spilling off ONE end only (the shaded end: the last
  25 % of the block and a little past its edge). Hand placed, never a neat box or card.
- **Hero patch** (behind a hero number or hero word): see section 9.
- **Brush tag.** A short label (1-2 words) on a brushed swatch with ragged ends.
- **Medallion.** A subject sits on an offset shaded disc inside a dashed felt ring.
- **Sticker.** The body is clean flat colour (the art's own halftone is smoothed away); it may take
  the scene's shade on its far side, subtly, nothing more.
- **Focus.** One element at a time is "live": dark palettes give it a soft glow in its own colour
  and dim the rest to 40 %; light palettes give it a felt ring or underline that draws on, and dim
  the rest to 50 %. A live hero number gets no underline: its patch already marks it.

## 5. Backgrounds (never the same twice, never busy)

Painted once per scene on a canvas from `seed`: paper colour, fine grain, then the look's recipe
picks from seeded options (which hues, where, screen angle, pitch). Ink coverage of the background
stays under 18 % of the stage and never sits under the hero's centre: blooms live at edges and corners.
The page's own screen (the `plate` dot screen, the `poster` disc) is paper texture and stays as it is;
law 5's shade rule is about the assets drawn on the page, not the page.
One scene in four gets a `quiet` background (paper and grain only).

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
- `split` — cause on the left half, effect on the right half, and something visibly travels between them.
- `hero+read` — hero centred in the left 62 %, one live readout (big number) in the right 38 %.

Safe margin 70 px (inside the frame for `plate`: 110 px).

## 8. Motion

- Moves 0.6-0.9 s `io` (cubic in-out). Entrances 0.4 s `out`. Arrivals of a result may overshoot once.
- Lines draw on along their length. Fills arrive 0.15 s after their outline. Tags pop (0.85 -> 1.03 -> 1).
- After every change, hold 0.8 s or more so the eye can read. End every scene with a 1.5 s hold.
- Numbers roll because their driver moves. A value that jumps is shown jumping (flash, travel), never faded.
- Things that carry a quantity physically travel: a photon flies, a value slides from one cell to the next.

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
- **Table as chart**: cells are large (row height 130+), each cell carries its own data bar in tone
  fill (data tone), one operation at a time sweeps the columns, values slide from source cell to result cell.
- **Sticker**: an illustrated subject (animal, instrument) as a 2-layer ink mask recoloured by palette;
  flat body colour, optional subtle shade.

## 10. Review, cheaply

One still or filmstrip contact sheet (6 frames at even times) is the whole visual review.
`tools/lint` gives numbers for: min font size, words on screen, text overlap, safe area, hero centring,
motion coverage. Fix what lint reports; in `standard` mode look once at the still or sheet, fix at most
one thing, and rebuild once (never loop on screenshots; `eco` mode skips image inspection).
