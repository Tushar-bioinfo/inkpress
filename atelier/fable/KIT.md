# The look kit (`L`)

The two film looks, `riso` and `lab`, implement this kit in the same way: same call names, same argument order,
same options and the same return shape. A film written against it renders in either look without change. In a
film, `var L = Fable.look;`. Every call takes the stage `S` first and returns the box it drew,
`{ x, y, w, h, cx, cy, r, b }`, unless noted. Any box argument may be a plain `{ x, y, w, h }`. If one look does
not need an option, it accepts it and ignores it, and never fails on it. Colours are role names only (see Rules).
Where the two looks have different defaults, they are written `riso / lab`.

**Grid and boxes.** `L.G` = 40 (the grid step). `L.snap(v)` rounds to the nearest grid line. `L.union(box, ...)`
returns one box around the given boxes and skips `null`. `L.MIS` and `L.ink` are look internals; films never use them.

## Words and numbers
**`L.card(S, lines, { x: 960, y: 540, size: auto, maxW: 1560, color, mark })`**: a chapter card with 1 to 3
short lines, centred on (x, y). Returns the box of all the lines. The automatic `size` fits the widest line into
`maxW`, up to 200 (170 with 3 lines) / 170.
- riso: condensed display numerals printed in two plates. lab: typed Space Mono with a yellow swipe under line
  `mark` (default: the last line; `false` = no swipe). riso ignores `mark`.

**`L.num(S, text, x, y, { size: 220, color: a2 / hi, anchor: 'middle', baseline: 'middle', maxW, swipe, textColor, seed })`**:
a hero number. `y` is the vertical centre of the figures. `maxW` shrinks the size until the number fits.
- riso: two plates. The pink plate sits 6, 5 px under the violet one, so the core prints plum. With `a1`, pink
  leads and violet prints as a fine halftone. Ignores `swipe` and `textColor`.
- lab: navy Space Mono on a highlighter swipe in `color`. `swipe: false` = no swipe. `textColor` changes the
  figures (default `ink`).

**`L.label(S, text, x, y, { size: 44, color: 'ink', anchor: 'middle', baseline: 'middle', caps: true, tracking, hand, on, lint })`**:
a name. `hand: true` is the same as `L.tag`. `on` is the colour behind the text (for the contrast lint).
- riso: Space Grotesk 600 caps, always violet (`color: 'paper'` knocks out to paper). lab: Space Mono 700 caps;
  the colour is mapped to its text-safe role (see Rules).

**`L.tag(S, text, x, y, o)`**: a short pointer word, size 46, at most one per shot. Same options as `label`.
- riso: label face, lower case. lab: handwriting (Shantell Sans).

**`L.eq(S, tex, x, y, { size: 72, color: a2 / ink, anchor: 'middle', baseline: 'middle', bold: true, on, lint })`**:
bold KaTeX math, centred on y. `\sum`, `\prod` and `\int` are overprinted so they look bold.
- riso: violet (pink is mapped to violet), and multiplies over a mark to plum. lab: navy, or the text-safe role.

**`L.eqRow(S, [tex, ...], cx, cy, { size: 72, gap: size * 0.1, color, bold: true })`**: math terms on one
baseline, with the row centred on (cx, cy). It draws nothing. It returns `[{ tex, box, draw(o) }]`, one entry per
term. `draw({ color, on })` draws that term and returns its box, so each term can be its own part. A term that
starts with `^` or `_` hangs on the term before it, with no gap: `['\sum', '(y-\hat{y})', '^{2}']`.
Both looks place the terms the same way.

## Areas and counting
**`L.block(S, x, y, w, h, { color: 'a2', tone, seed, outline: true, passes })`**: a filled area. x, y is the
top-left corner. A negative w or h grows the other way. `tone` (0 to 1) means "less" or "not yet".
- riso: a flat grainy plate, or a halftone when `tone` < 1. lab: highlighter passes in a fineliner rule (`tone`:
  one light pass, dashed outline; `ink`/`soft`: hatching). Not snapped in either look: snap in the film.

**`L.unit(S, x, y, s, { color: a2 / hi, tone, seed })`**: one unit square, as the key for counting. x, y = top-left.
- riso: a flat plate, exactly as asked. lab: a highlighter square with a fineliner rule. The side snaps to whole
  squares (at least 40) and the corner to the grid, with the centre kept. Use the box it returns.

**`L.whole(S, x, y, size, counts, { colors: [a1, a2, a3] / [a1, a2, hi], gap, seed })`**: 100 cells, filled row
by row by `counts` (for example `[66, 24, 10]`). x, y = top-left. It returns the box, plus `box.cell` (the cell
size) and `box.parts[i] = { count, first, last, box }` for each share (`box` is `null` when the count is 0).
- riso: cells with a wider gutter (`gap`) after every fifth row and column; empty cells a faint halftone.
- lab: cells on graph paper. The side stays within 10 % of `size`: whole squares when possible (400, 800), else
  half squares (600), else cells that keep the edges on grid lines. The centre is kept to within 20 px.

**`L.letter(S, ch, x, y, { size: 160, color, tone, seed })`**: one letter tile (a base, a token), centred on
(x, y), exactly `size` wide and 1.2 x `size` high in both looks. The default colour comes from the look's base
colours.

## Marks and lines
**`L.disc(S, x, y, r = 14, { color: a2 / ink, hollow, tone, seed })`**: a data point.
- riso: a flat disc (or a ring if `hollow`; a halftone if `tone`). lab: a fineliner ring with a centre dot. A
  highlighter colour adds a dab under it. lab ignores `tone`.

**`L.line(S, x1, y1, x2, y2, { color: a2 / ink, w: 'data', dash, seed, lint: false })`**: `w` is `'data'`, `'thin'`,
`'guide'` (dashed read-across) or a number of px.
- riso: 12 / 5 / 4 px plate strokes. lab: 4.2 / 2.6 / 2.4 px fineliner. A highlighter colour (a1, a2, a3, hi,
  mix) draws a 20 px band with a navy core.

**`L.path(S, pts, { color: a2 / ink, w: 'data', closed, fill, stroke: true, dash, seed, lint: false })`**: a curve or
an outline. `fill` is a role, `true` (= a2) or `{ color, tone }`. `w: 0` or `stroke: false` draws no stroke.

**`L.arrow(S, x1, y1, x2, y2, { color: a2 / ink, bend: 0 / 0.15, w: 'data', head, seed, lint: false })`**: a pointer.
`w` is `'data'`, `'thin'` or px. `head` is the head size in px (`headSize` also works).
- riso: a 10 px plate shaft with a solid head (36 px). lab: a 3 px hand pen with an open head (22 px). The bend is
  0.15 by default, so the arrow bows to one side by about 7 % of its length.

**`L.gap(S, x, y1, y2, { color: 'a1', label, side: 'right', size: 48 / 44, w: 12 / 24, tick: 40 / 28, labelColor, seed })`**:
a measured gap, with a thick stroke and end ticks. The label sits beside it on `side`. The returned box includes
the label.
- riso: a plate stroke with flat end bars, and a violet label. lab: a highlighter band, a navy core and ticks.
  The label is in the text-safe role of `color`, or in `labelColor`.

**`L.mark(S, boxOrCircle, { color: 'hi', pad, tone, w, seed })`**: "look here". Pass a box, or a circle
`{ cx, cy, r }`. **Call it before you draw the subject.**
- riso: a pink plate under the subject, offset 6, 5 px. A violet subject turns plum where it touches the plate.
  `pad` is 18 (box) or max(12, 0.55 r) (circle).
- lab: a yellow swipe over a box (`pad` 14), or a highlighter ring around a circle (`pad` 24, ring `w` 16).

**`L.under(S, box, { color: a1 / hi, k: 0.24 / 0.52, seed })`**: a bar under a number or a word. `k` is the
share of the box height that the bar covers.
- riso: a pink plate bar across the lower quarter. lab: a highlighter swipe across the lower half.
  Draw it before the text.

**`L.axes(S, box, { x: { dom, ticks, label, fmt }, y: {...}, xAxis: true, yAxis: true, tickSize: 42 / 40 })`**:
quiet axes, with at most 4 ticks drawn per axis. `label` is a word, or `{ tex, size }` for math. `fmt(v)` formats
a tick. Returns `{ sx, sy, box }`. **Always place data with the returned `sx`, `sy` and `box`.**
- riso: the box exactly as asked; thin violet lines. lab: the box snaps to the grid. One data unit becomes a
  whole number of squares when that keeps each side within 10 % of the asked size; otherwise the side just
  snaps. The centre moves by 20 px at most. A one-letter word label is drawn as math.

## Rules
- **Roles** (both looks): `ink, soft, faint, paper, a1, a1t, a2, a3, hi, mix`; never hex, never a pen or fill
  name of one look. riso: ink = soft = a2 = a1t = violet, a1 = hi = pink, a3 = violet halftone, mix = plum.
  lab: ink = navy; highlighters a1 pink, a2 lilac, a3 pale lilac, hi yellow; mix = pink over lilac.
- **Text colour.** riso words are always violet: `label`, `tag`, `gap` labels and `eq` print violet whatever
  colour you pass (pink text fails contrast). The colour only changes the plate of `num`, `card` and fills. lab
  maps a highlighter colour to its text-safe version (a1 to a1t, a2/a3 to a2t, hi to hit), so asking for
  `color: 'a1'` is safe.
- **riso draw order.** Pink prints first, as on a riso press. Where a pink (a1, hi) thing and a violet thing
  overlap, draw the pink one first; the violet one then multiplies over it to plum. Draw `mark` and `under`
  before their subject. Make plum appear only where two things truly share space.
- **Dim and focus.** Parts that are visible but not lit are drawn at 0.3 opacity in both looks (`film.dim`). In
  riso they become pale plates on warm paper. In lab they become faint fineliner and pale highlighter, with the
  grid showing through. Faded shapes stay readable as shapes, so you can fade context and need not hide it.
- **Lint.** Lines, paths and arrows are checked for text crossing them only when you pass `lint: true`.

## Footprint: what differs between the looks
These are the same arguments drawn in both looks (riso box / lab box). The centres match to within 20 px.
- Same size: `eq`, `eqRow`, `block`, `letter`, `line`, `path` (within 3 %), and `mark` around a box.
- **Hero numbers:** lab is about 1.5 x wider and 12 % shorter (`num('6.71', size 480)`: 724 x 422 riso, 1117 x 370
  lab). `card` is about 20 % wider in lab. Labels are 1 to 9 % wider in lab; a labelled `gap` 10 % narrower.
- `unit`, `whole`, `axes`: lab snaps to the grid. A side can change by up to 10 % (`unit` 340 becomes 360,
  `whole` 620 becomes 600, `axes` 660 becomes 680) and the position by up to 20 px.
- `mark` around a circle: the lab ring reaches about 25 px further out (r 19: 111 px wide in lab, 62 in riso).
  `under`: lab covers the lower half of the box, riso the lower quarter. `arrow`: lab bows by default.

## Layout advice
- Anchor words, numbers and math at their middle, with y as the vertical centre (this is the default).
- Place things using the boxes the calls return (`ub = L.unit(...)`, then `ub.cx`, `ub.b`), and use `sx`, `sy`
  and `box` from `axes`. Never place by a guessed text width. If you must measure, use
  `S.measure(text, { role: 'num', size })`, which measures in the current look.
- Leave room for the wider lab numbers, or pass `maxW`. Make a hero number with its label pass the size lint
  by height as well as by width: riso numerals are narrow.
- Render every film in both looks (`node tools/film.mjs <film>:riso --stills`, then `:lab`) and look at both
  sheets.
