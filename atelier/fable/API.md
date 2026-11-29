# Fable kernel — how to draw with it

A from-scratch drawing kernel for teaching figures. Stage is always 1920 x 1080 px, pure SVG, seeded.
A **theme** says how things are drawn (paper, inks, type, pens, fills, frame). A **page** says what is drawn.

Files: `kernel/fable.js` (stage, pens, fills, text, lint), `kernel/kit.js` (axes, callouts, braces, dims),
`kernel/bio.js` (helix, strand, bead), `content/data.js` (all numbers, computed), `content/figs.js` (the three
shared figures). Working example of a full direction: `directions/plate/` (theme.js, p1.js, p2.js, p3.js).

## Render and check

```bash
cd atelier/fable
export FABLE_TMP=<your scratch dir>
node tools/render.mjs <direction>:1 <direction>:2 <direction>:3     # writes out/<direction>-p<n>.png
python3 tools/sheet.py out/_sheet-<direction>.png 2 out/<direction>-p1.png out/<direction>-p2.png out/<direction>-p3.png
```

The render prints `OK`, `LINT n` (with each problem), or `ERROR` (JS exception text). Lint rules:
`smallText` (under the theme floor, 28 px), `offStage` (text outside the safe margin), `lowContrast` (text under 4.5:1
against the paper, 3:1 when 60 px or larger; pass `on: <colour>` when text sits on a fill), `textOverlap`, `textOnLine`
(a drawn line passes through a label). A page is done only when it prints `OK` **and** you have looked at the PNG.

## Theme (`directions/<id>/theme.js`)

```js
Fable.theme({
  id: 'plate', name: 'Plate Reborn', kind: 'light',          // or 'dark'
  paper: { color: '#F3EADB',
           tooth: { freq: 0.75, depth: 0.6 },                 // paper relief; omit for smooth paper
           blotch: [{ color, alpha, freq, gain, bias, seed, stretch:[1,6], rotate:-24, blend }],  // soft colour clouds / pastel streaks
           dots: { color, pitch, r, angle, alpha, area:[x,y,w,h] },      // page-wide dot screen
           grid: { color, size, major, w, alpha, x, y, area } },         // graph paper
  ink: { ink, soft, faint, paper, a1, a2, a3, a4, math, ...any extra role },   // colour roles; pages use role names, not hex
  fonts: { display, label, body, num, mono, hand: { family, weight, style, tracking(em), caps, size }, math: { size, bold } },
  blend: 'multiply',                                          // how fills mix: multiply (light), screen (dark), or null
  pens: { outline, data, guide, hair, hand, accent },         // see Pen
  fills: { body, tint, shade, part, absent, ...: spec | function (colour) -> spec },   // see Fill
  tex: { myTexture: { freq, oct, disp, gain, bias, blur, stretch } },   // optional extra textures
  texText: null, texDisplay: null,                            // texture applied to small text / text >= 60 px
  shadow: { off:[9,9], fill: spec }, bases: { A, T, U, G, C },// colours for DNA letters
  safe: 56, floor: 28,
  furniture: function (S, meta) { ... }                       // frame, title block, footer. meta comes from the page.
});
```

**Pen** `{ w, amp, freq, passes, jitter, ribbon, pressure, taper, taperLen, over, tex, alpha, blend, cap, step }`
- `w` width px. `amp` wobble px (0 = ruler straight). `freq` wobble cycles per 100 px.
- `passes` 2 or 3 = sketchy re-drawn line; `jitter` = how far the extra passes wander.
- `ribbon: true` draws a variable-width stroke: `pressure` 0..1 (width varies), `taper` 0..1 (thin ends).
- `over` px a closed shape overshoots its start (hand-closed loops). `tex` texture name. `alpha`, `blend`, `cap`.

**Textures** (built in; grain holes plus rough edge): `pencil`, `graphite`, `crayon`, `pastel`, `chalk`, `ink`,
`rough`, `riso`, `wash`. A custom one: `{ freq, oct, disp (edge roughness px), gain, bias (alpha = bias - gain*noise),
blur, stretch:[x,y] }`. A texture with only `blur` gives a soft shadow.

**Fill** spec `{ kind, color, alpha, off:[dx,dy], tex, blend }` and by kind:
- `flat` solid ink. `off` shifts it from the outline (misregistration). `tex:'riso'` adds print grain.
- `hatch` `{ angle, gap, lw, jit }`; `cross` adds a second direction (`cross` = angle between them).
- `crayon` `{ gap, lw, angle, under }` dense wax strokes over a light underlay.
- `halftone` `{ pitch, r, angle, ramp:{dir,from,to} }` dots; `ramp` grows the dots across the shape.
- `wash` `{ body, edge }` watercolour: soft body with a darker edge (use `tex:'wash'`).
A fill can be a list of specs (drawn in order). `S.fill` and every shape take a fill name from `theme.fills`, a spec,
or a list. `fillColor` picks the colour when the theme fill is a function.

## Stage `S` (inside `draw(S)` and `furniture(S, meta)`)

Everything is painter's order: later calls draw on top. Colours are role names (`'ink'`, `'a1'`...) or hex.

| Call | What it does |
|---|---|
| `S.stroke(points, {pen, color, w, close, dash:[on,off], wobble, seed, alpha, lint:false})` | a hand-drawn line through points |
| `S.line(x1,y1,x2,y2, o)` | straight stroke |
| `S.shape(points, {fill, fillColor, pen, color, w, stroke:false, smooth:false, shadow:true, seed, dash})` | closed outline plus fill |
| `S.rect(x,y,w,h, {r, sharp:true, cross, ...shape opts})` | `sharp` = four ruled sides with crossing corners |
| `S.circle(cx,cy,r,o)`, `S.ellipse(cx,cy,rx,ry,o)` | |
| `S.arrow([x,y],[x,y], {bend, head:'open'\|'solid'\|'none', headSize, both, pen, color, dash})` | `bend` is a fraction of the length |
| `S.fill({d, bb}, spec, {color})` | fill any SVG path `d` with bounding box `bb` |
| `S.text(str \| [{t,color,role,scale,dy}], x, y, {role, size, color, anchor, baseline, caps, weight, tracking, rotate, under:{color,dx,dy}, underline, tex, alpha, on, lint:false})` | returns its box `{x,y,w,h,cx,cy,r,b}`. `anchor` start/middle/end. `baseline` alphabetic/middle/top. `under` = second offset print. `underline: true` = hand rule under 62% of the word |
| `S.textBlock(lines \| 'a\nb', x, y, {lh, maxW, ...text opts})` | several lines; `maxW` wraps |
| `S.math(tex, x, y, {size, color, anchor, baseline, bold})` | KaTeX; default `baseline:'middle'`. Use `\dfrac` for fractions, `\textcolor{#hex}{...}` to colour a term |
| `S.measure(str, {role, size})` | `{w, h}` before drawing |
| `S.push({alpha, transform, blend}) ... S.pop()` | a group: dim context to 0.35, or move/scale a block |
| `S.raw(svgMarkup, {tex, bb})` | escape hatch for anything else |
| `S.col(role)`, `S.pen(name)`, `S.theme`, `S.geo` | lookups |

Geometry helpers `Fable.geo`: `box(x,y,w,h)`, `inset(box, pad)`, `split(box, n, 'x'|'y', gap, weights)`,
`rect`, `ellipse`, `arc`, `fn(f, x0, x1, n)`, `resample`, `smooth`, `bbox`. Colour helpers `Fable.color`:
`mix(a,b,t)`, `contrast(a,b)`, `multiply(a,b)`.

## Kit `Fable.kit`

- `axes(S, box, {x:{dom,ticks,label,fmt,labelAt:'under'}, y:{...}, grid, pen, color, tickColor, tickSize, tickLen, tickRole, labelRole, labelSize, over, xAxis:false, yAxis:false})` -> `{sx, sy, box}`. `box` is the data rectangle. A label may be a string or `{tex:'e^{z}'}`. The y label is horizontal above the axis (never rotated).
- `callout(S, text|lines, at, to, {size, color, role, bend, from, gap, head})` note plus leader that stops short.
- `brace(S, a, b, {depth, side, pen, color})` -> tip point. `dim(S, a, b, label, {off, size, color})` dimension line.
- `grid(box, rows, cols, {rowW, colW, gapX, gapY})` -> cell boxes. `badge(S, n, x, y, {r, color})`. `dot(S, x, y, r, {color, fill})`.
- `scale(d0,d1,r0,r1)`, `fmt(v, digits)` (uses a true minus sign).

## Bio `Fable.bio`

`slots(x0,x1,n,group,gapK)`, `helix(S, box, {seq, xs})`, `strand(S, box, {seq, xs})`, `letters(S, seq, xs, y, o)`,
`bead(S, cx, cy, r, name, colour, o)`, `bond(S, a, b, {r})`.

## Shared content `Fable.data` and figures `Fable.figs`

All numbers are computed in `content/data.js`; never type a result into a page.
- `data.fit`: `pts`, `best` (0.87), `bad` (0.30), `sse(m)`, `res(m)`, `line(m)`, `xbar`, `ybar`.
- `data.softmax`: `prompt`, `rows[{word,z,e,p}]`, `sum`, `psum`. `data.dogma`: `coding`, `mrna`, `codons`, `protein`, `table`.
- `figs.fit(S, box, {m, squares, misses, sqColor, sqFill, lineColor, ptR, axes, tickSize, ml,mr,mt,mb})` -> `{pb, pts, sq, line, sse}`
- `figs.bowl(S, box, {marks:[{m,color,fill}], curveColor, ...})` -> `{pb, marks}`
- `figs.softmax(S, box, {colors, colW, heads, wordSize, numSize, pSize, headSize, barFill, pFill, pUnder, rules})` -> `{cols, cells, rowY, footY}`
- `figs.ramp(S, box, {colors})` -> `{pb, marks}`; `figs.whole(S, box, {colors, fill, labels})` -> segment boxes
- `figs.dogma(S, box, {lanes, gap, letterSize, beadColors, brace, links})` -> `{xs, laneA, laneB, laneC, codons, beads, beadR}`

A direction may call these, pass options, or copy one into its own `theme.js` and redraw it differently.
Do **not** edit `kernel/`, `content/` or another direction's folder.
