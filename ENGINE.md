# Inkpress — engine contract

Plain browser JavaScript, classic `<script>` tags, one global `Ink`. No modules, no build step, no npm
packages at runtime: every page must open from `file://` by double click. Fonts and KaTeX are vendored
under `engine/vendor/` (woff2 + CSS, loaded with relative URLs).

## Files

```
inkpress/
  engine/ink.js        stage, clock, pens, text, math, player, lint probes
  engine/looks.js      the 2 looks (plate, poster) + 2 palettes (rose, night) (DESIGN.md sections 3 and 6)
  engine/parked.js     parked, loaded by no page or tool: looks medallion, sheet, board + palettes press,
                       mint, pitch, plum. `<script src="engine/parked.js">` after looks.js brings them back
  engine/parts.js      asset library: Ink.part(name, draw)
  engine/vendor/       fonts/*.woff2, fonts.css, katex/
  stickers/            <name>.line.png + <name>.tone.png masks, stickers.js (generated registry)
  scenes/<id>.js       one scene per file: Ink.scene({...})
  scene.html           one scene, full window:  ?scene=cosine&look=plate&pal=rose&t=3.2&ui=0[&seed=5]
                       (seed overrides the background seed only, for previewing backgrounds)
  strip.html           filmstrip: ?scene=..&look=..&pal=..&n=6  (n frozen frames on one 1920x1080 page; the
                       grid always fits: 2x2 up to 4, 3x2 at 6, 3x3 at 9, 4x3 at 12)
  parts.html           the parts catalogue: every part, helper and sticker at ~250 px, each looping its own
                       parameter, name under it. ?look=&pal= [&t=2.6 to freeze]
  gallery.html         all scenes; pickers for look and palette; a "matrix" mode: one scene as the 2x2 grid of look x palette
  tools/shot.sh        headless system Chrome -> PNG (strip or single frame; --page parts.html for any page
                       that sets window.__ink, e.g. `tools/shot.sh parts plate rose out/x.png --page parts.html --t 2.6`)
  tools/lint.sh        headless system Chrome -> JSON report per scene (waits up to 30 s for the page and
                       60 s for __ink.ready, retries once on a start-up failure)
  tools/render.mjs     scene -> MP4 (frames at fixed dt, then ffmpeg), node built-ins only
  tools/sticker.py     riso art PNG on white -> sticker masks + stickers/stickers.js (Pillow + numpy)
```

Use the installed Google Chrome (`/Applications/Google Chrome.app`) headless. Do not install packages.
A working reference for driving Chrome and ffmpeg with node built-ins only:
`/Users/tusharsingh/.gemini/antigravity/scratch/mgr-mechanism-riso/scripts/render-video.mjs`.

## A scene is a pure function of time

```js
Ink.scene({
  id: 'cosine', dur: 12, seed: 7, layout: 'solo',
  title: null,                       // or {text:'Shadow = similarity', hold:'intro'|'stay'}
  heroBox: null,                     // optional {x,y,w,h}: the box looks hug (plate lozenge)
  heroT: null,                       // optional: time whose ink box is the hero box (default: dur)
  draw(S, t) { ... }                 // called every frame; no state kept between calls
});
```

`draw` rebuilds the whole foreground each frame (immediate mode). The engine turns the calls into one
SVG (viewBox 0 0 1920 1080) plus an HTML layer for KaTeX, scaled to fit the window. Because `draw` is
pure, `seek(t)` gives the same frame every time: that is what makes filmstrips, lint and video cheap.

Stage layers, back to front: background canvas (painted once per scene/look/palette/seed) -> look
ornament -> scene SVG -> math layer.

## S: the drawing API

Time helpers (all pure):
- `S.tw(t, a, b, ease='io')` -> 0..1 progress of t between a and b. Eases: `lin, io, out, in, back`.
- `S.mix(a, b, p)`, `S.clamp(v, lo, hi)`, `S.pulse(t, a, b)` 0->1->0.
- `S.rnd(key)` seeded 0..1 from the scene seed and a string key (string hash + avalanche mixer:
  sequential keys like `'ph0'`, `'ph1'` are independent). `Ink.hash01(key, seed)` is the same function
  for code outside a scene (parts use it for particle layouts).
- `S.key(t, [[t0, v0], [t1, v1, 'io'], ...])` piecewise keyframes for a driver: holds `v0` before the
  first key and the last value after the last key; the ease on a key (default `'io'`) shapes the segment
  that ends at it. Values may be numbers or equal-length arrays. Example:
  `const lv = S.key(t, [[6.4, 0], [6.7, 1, 'out'], [9.8, 1], [10.1, 0]])`.
- `S.enter(t, t0, dur=0.4)` -> 0..1 with the entrance ease (`out`), for alphas and slide-ins.

Style object `st` accepted by every shape (all optional):
`{ c:'ink', fill:null|'solid'|'shade'|'tone1'..'tone4'|'dots1'..'dots4'|'hatch', fc:<token, default c>, w:'mark'|'guide'|'hero'|px,
   a:1 (alpha), draw:1 (0..1 draw-on along length), dash:false, live:false, off:true, id:null,
   shadeDir, shadeStart:0.6, shadeFlat }`
- `shade` (form; DESIGN.md law 5): a flat tint of `fc` (light palettes 0.16, dark 0.22; `shadeFlat`
  overrides), offset like every fill, plus same-hue dots on the far side only. The dots start at
  `shadeStart` (0.6) of the shape's extent along the light, tiny, and reach full size at the far
  edge: three bands of dot radius (1.3, 2.7, 4.4 px at pitch 14) each behind a soft alpha mask (a
  linear gradient in the shape's bounding-box units, aimed so its isolines are perpendicular to the
  light in stage space). No SVG filters. The light is one value per scene: `scene.shadeDir` (screen
  degrees clockwise from +x: the direction in which the SHADED side lies), else seeded in 25..65
  (light from the top-left, dots bottom-right); `st.shadeDir` overrides it for one shape. Dot
  patterns are in the static defs; band masks are made the first time a geometry needs them
  (quantised to 4 deg and 0.04 of the box) and reused by every later frame.
- `tone1..4` (full-coverage halftone) are for data only, where the density is the quantity
  (cuvette liquid, `S.table` cell bars, `axes.area`). `dots1..4` = the same dots with no flat tint.
- `c`, `fc` are palette tokens only (`ink mute paper paper2 c1 c2 c3 c4`). A raw hex throws.
- `S.data('#rrggbb')` returns a data-colour token usable as `c` / `fc` (solid, tones, dots, hatch): the one
  legal way to use a real-world colour, for when the colour itself is the data (a stain, a wavelength).
  Lint counts these calls as `dataColours` (informational; they never count as `rawColour`).
- `live:true` marks the focused element. If any element in a frame is live, all others dim
  (DESIGN.md section 4, Focus). `S.dim(false)` on a group exempts it. Light palettes draw a felt mark that
  draws on with `live`: a ring around round shapes and dots, an underline under any other shape and under
  text. A live part (`S.part(..., {live})`) is one unit: one ring (squarish part) or one underline.

Scene option `shadeDir` (degrees): the scene's light, see `shade` above.

Shapes (felt line + offset fill built in):
- `S.line(x1,y1,x2,y2,st)`, `S.arrow(x1,y1,x2,y2,st)` (drawn head, sized from width; the head is one
  sharp felt chevron whose apex sits exactly on the tip, so it joins the shaft cleanly at any angle;
  `st.head:'fill'` gives a filled triangle instead),
  `S.path(points|d, st)` (points get a smooth curve through them; `st.closed` closes it),
  `S.poly(points, st)` (`st.sharp:true` = straight edges, sharp corners: arrowheads, needles),
  `S.circle(cx,cy,r,st)`, `S.ring(cx,cy,r,st)` (dashed medallion ring), `S.rect(x,y,w,h,st)` (`st.r` radius),
  `S.wedge(cx,cy,r,a0,a1,st)` (degrees, counter-clockwise from +x), `S.arc(cx,cy,r,a0,a1,st)`,
  `S.dot(x,y,r,st)` (no wobble, for particles), `S.wave(x1,y1,x2,y2,{amp,len,phase,...st})`.
- `S.brace(x1, x2, y, {dir:'down'|'up', c, w, draw, depth})` hand-drawn curly brace over x1..x2 at y, the
  tip pointing `dir`; returns the tip `[x, y]` (put a label there).
- `S.g({x,y,scale,rot,a}, fn)` group transform. Its alpha multiplies into every shape, text and math inside.

Text (sizes in stage px; the engine throws below 34):
- `S.label(x,y,str,{size:44,c:'ink',anchor:'middle'|'start'|'end',font:'label'|'display'|'num'|'hand'})`
- `S.num(x,y,value,{dec:2,unit:'',sign:false,size:180,c:'c3',hl:true})` hero number in three layers
  (DESIGN.md section 9, `ref/hero-number-target.jpg`): (a) hero patch (`hl:false` drops it): a plain
  rough-edged rectangle 0.25 em wider than the number each side, top at about 25 % of the digit height below
  the digit tops (measured on the glyph ink), bottom a quarter of the digit height below the baseline, hue 8 % flat + a
  regular dot grid at 20 % (dark: 10 % + 26 %), rotation within 0.8 deg, no outline; (b) the digits
  in the hue mixed 50 % toward paper, shifted 0.06 em right and down; (c) the digits in the full hue.
  Patch and copy use `c`; a live number on a dark palette glows on the front digits only. Returns the
  digits' box. A unit sign (`%`) is set in the number font at the digits' size; a unit word (`eV`)
  stays smaller in the label font. Negative values use a true minus (U+2212); the sign is the
  digits' size and weight, with a small measured gap (0.06 em of ink-to-ink space), never overlapping.
  Number font: Big Shoulders Display 900 in both looks (the parked looks keep their own).
- `S.label(..., {hero:true})` draws the same patch and tint copy behind a word: the looks' display
  titles use it (the hero word).
- `S.tag(x,y,str,{c:'c1',size:44,rot:-2,textC:'ink',math:false})` brush tag: text on a highlighter block.
  `math:true` renders `str` with KaTeX on the swatch (the swatch hugs the measured formula).
- Highlighter block (behind `S.tag`): no outline, hand-ragged edge, flat hue (light 35 %, dark 24 %),
  with dots only off ONE end, the shaded end of the scene's light (right when the light comes from
  the left): over the last 25 % of the block and a little past its edge, growing towards the tip.
- `S.math(x,y,latex,{size:96,anchor:'middle',a:1})` KaTeX. Colour macros: `\ca{..} \cb{..} \cc{..} \cd{..}`
  = c1..c4, `\mu{..}` = mute, `\lv{..}` = live (glow or underline). Re-rendered only when the string changes.
  When any `\lv{}` is present, every glyph outside it dims to 34 %, inside fractions, scripts and roots
  too (a lit numerator dims its denominator and the fraction bar; a lit exponent dims its base).
- `S.note(x,y,str,{c,size:46,to:[x,y]})` 1-3 hand-lettered words with an optional little drawn arrow.

Stickers (illustrated subjects recoloured by palette):
- `S.sticker(name,x,y,size,{c:'c1',a:1,flip:false,off:true,lineC:'ink',toneA:1,live,shade:false})`
  centred at (x,y), `size` px square. The tone mask (a solid body) is filled with `c` and shifted by
  the print offset (+8,+8); the line mask is filled with `lineC` on top. `shade:true` (or 0..1 for its
  strength, default 0.55) adds the scene's shade on the body's far side, in `c` mixed 40 % toward ink. Masks are SVG `<mask>` + `<image>` defined once in the
  foreground `<defs>`; no canvas pixel reads, works from `file://`. Returns its box.
- `Ink.sticker(name, {line, tone})` registers a sticker (two image URIs); `Ink.sticker(name)` gets it;
  `Ink.stickers()` lists names. `stickers/stickers.js` registers every converted sticker; load it after
  `engine/parts.js` (scene.html, strip.html and gallery.html do).
- Make stickers: `python3 tools/sticker.py art1.png art2.png` (riso art on white). Writes
  `stickers/<name>.line.png` (dark outline) and `stickers/<name>.tone.png` (coloured body as ONE solid
  mask: a morphological closing fills the gaps between the art's halftone dots, so the body is flat
  colour; silhouette and inner white highlights are kept), 512 px, cropped to the subject, then rebuilds `stickers/stickers.js` with base64 data URIs.
  `--index-only` just rebuilds the registry. Available now: `fox_anchor`, `fox_positive`,
  `owl_negative`, `crow_negative`.

Data:
- `const P = S.axes({x,y,w,h,xr:[0,1],yr:[0,3],xt:[..],yt:[..],xl:'',yl:''})` draws felt axes with big
  ticks and returns `{px(x), py(y), curve(fn,st,[x0,x1]), area(fn,st,[x0,x1]), dot(x,y,st)}`.
- `S.bar(x,y,w,h,frac,st)` a track with a filled part (frac 0..1), offset `shade` fill (the length is
  the quantity, not the density). `frac` may also be
  segments stacked left to right: `[{frac, c, fill, live}, ...]` (sum clipped to 1).
- `S.table({x,y,colW:[..],rowH,rows,cols,cell(r,c) -> {text|math, c, bar:0..1, a, live}})`.

Parts (the asset library, `engine/parts.js`): `S.part(name, x, y, size, params)`.
Each part is drawn only with the pens (felt line, offset fill, halftone), so it follows look and palette,
and reads at 200-320 px. Every part takes `{c, a, draw, live}`: `draw` 0..1 draws it on (outlines first,
fills after). Angles inside parts are screen degrees, clockwise from +x (90 = down).
See them all, moving, in `parts.html`.
- `lamp {on:0..1, c, dir:'right'|'left'|'up'|'down'|deg, baseC:'c4'}` round bulb (hero outline, offset solid
  fill in c that arrives with `on`), small open filament loop, ribbed base behind (shade), 5 ray ticks
  of alternating length when on, a flat 16 % halo when on > 0.5. `size` = total width.
- `photon {phase, c, len:220, amp:32, lambda:len/3.4}` a sine wave under a smooth envelope (zero at both
  ends), hero width, solid arrowhead; centred on (x, y), flying +x (rotate with `S.g` for other directions).
  `phase` (radians) scrolls the wave. `size` is ignored when `len` is given.
- `atom {orbits:[r..], er, ea, c:'c1', cn:'c2', nr, r, trail:60, spin:1, ow, elive}` orbits in px (first solid
  ink, others dashed mute; `ow` pen width), nucleus radius `nr` (bold disc, offset fill, highlight tick),
  electron of radius `r` at orbit radius `er` (continuous) and angle `ea`, with a tapering trail `trail`
  degrees long behind it (`spin` +1 if `ea` grows with time). `elive` focuses the electron alone.
  Old params still work: `level` (0..1 between the first two orbits), `n1Angle` (CCW degrees).
- `dial {v:0..1, c:'c4'}` a hi-fi knob: scalloped edge (24 bumps) that turns with v, shaded face, thick
  pointer notch, a 270 deg scale arc with end ticks and 3 mid ticks, the arc up to v drawn thick in c.
- `gauge {v:0..1, c:'c1', bodyC:'mute'}` a round meter: shaded ring, 7 ticks on 270 deg, shaded sweep from zero to
  the needle, tapered needle, pivot cap. v = 0 bottom-left, v = 1 bottom-right.
- `cuvette {w, h, c:'c2', tone:'tone2', n, seed, level:0.86, wall, pr:9, wave}` glass box open at the top
  (thick shaded walls, small lips), wavy liquid surface (`wave` = surface phase), liquid tone fill (offset;
  data tone: denser = more concentrated),
  `n` seeded ink particles of radius `pr`. Particle k keeps its place as n grows; fractional n pops
  particle k in as n passes k. Liquid spans x `-w/2 + wall .. w/2 - wall` from the centre.
- `wheel {angle, c:'c4', spokes:6}` thick tyre ring (shade), rim, spokes, hub in c, one marked spoke and a
  valve dot in c3 so rotation shows.
- `ladder {levels:[{y, math}], at, c, w, size:56, rr:18}` one rail, rungs `w` wide (y in part coordinates:
  place the part at y = 0 to use stage y), math labels left of the rungs, a rider dot at `at` (continuous
  level index). Old form `levels:[0..1 fractions]` still works.
- `medallion {c, fill:'shade', sticker, stickerScale:0.8, flip}` a sticker inside the dashed ring on the shaded disc.
Adding a part = `Ink.part('name', (S, p, size) => {...})` in a scene file or parts.js.

## Looks and palettes

Locked set: looks `plate` (default) and `poster`; palettes `rose` (light, default) and `night` (dark);
each look lists `defaultPalettes: ['rose', 'night']`. `Ink.looks()` / `Ink.palettes()` list what is loaded.
An unknown or parked name never throws: `Ink.look(id)` returns `plate` and `Ink.palette(id)` returns
`rose`, with one `console.warn` per name. `Ink.look({id, ...})` / `Ink.palette({id, ...})` register one
(this is how `engine/parked.js` adds the parked ones; look helpers are on `Ink._lookKit`).

`Ink.look(id)` / `Ink.palette(id)` are data + a few functions:
`{fonts:{display,label,num,hand,mono}, caps:bool, screen:{pitch,angle}, bg(ctx, pal, rnd, opts), ornament(S),
  title(S, text), num(S, ...), tag(S, ...)}`. Scenes never test which look is active.
`bg` gets `opts = {seed, quiet, inkBox}`. A look with `usesInkBox:true` (plate, poster) gets `inkBox`, the hero's
foreground ink box (scene `heroBox`, else the ink box at `heroT`/the last frame, measured again after
fonts load). The plate tone lozenge that used this box is retired (`LOZENGE = false` in looks.js): next to the pale hero-number patch it read as a blob.
The poster disc uses the box: it comes in from the left, right or bottom edge, whichever side the box leaves
the most room, and stops 36 px short of it (120-340 px visible), so it never runs under the hero number.
Every look's background varies with the seed (corner, hue, size, jitter); seeds divisible by 4 are quiet.

Focus glow (dark palettes only): a live element gets a CSS `drop-shadow` in its own colour, on that
element only. Light palettes never glow (ring or underline instead).

## Player and probes

- `Ink.mount(el, {scene, look, pal, t, ui})` -> `{seek(t), play(), pause(), set({look,pal})}`.
- UI (`ui=1`): space = play/pause, a thin scrub line at the bottom, nothing else. `ui=0`: bare stage.
- `window.__ink = {ready:Promise, seek(t), dur}` for tools. `ready` resolves after fonts and KaTeX load.
- `Ink.probe(t)` returns for lint: every text item `{str, size, box}`, word count, union box of
  foreground ink, and a hash of the foreground SVG.

## Lint (tools/lint.sh <scene> [look] [pal]) -> JSON, exit 1 on failure

Samples the scene every 0.5 s and reports:
`minFont` (>= 34), `maxWords` (<= 12; a word = a run of 2+ letters in label/tag/note/title; math and
numbers do not count), `textOverlap` (pairs of text boxes that intersect: must be 0), `layout` (crowded or
staggered word labels, and `S.issue(what, fix)` reports from a form: must be 0), `textOnLine` (a drawn line
through a label, a number or a math symbol, or text touching a dot or a badge it does not sit on: must be 0),
`labelFloat` (a word label more than 2 x its size from the nearest foreground shape, number or math: must be 0), `outOfSafe`
(text outside the 70 px margin: 0), `heroCentre` (centre of the foreground ink box within x 0.40-0.60 and
y 0.36-0.64 of the stage, and box width >= 0.5 of the stage, at the time the most ink is visible),
`motion` (share of 0.5 s steps where the foreground hash changed: >= 0.7, final 1.5 s excluded),
`rawColour` (0: hex or rgb()/hsl() in the scene source outside `S.data('#..')`), `dataColours`
(informational: the number of `S.data` calls).
