# slot: one custom drawing inside a pattern (rung 3)

Use only when `ink pick` says no form fits. You write ONE file that draws inside ONE box. The pattern still owns
time, layout, the control and the hero number; the kit still checks type size, overlap, centre and numbers.

1. Copy the example at the end of this card into `figs/<name>.slot.js` and `figs/<name>.json`. Keep the shape.
2. Spec: `{"id", "pattern", "slot": "<name>.slot.js", "data", "driver" | "b", "question"}` (no "form").
   The slot file sits next to the spec. Pattern: one-driver, compare-two, build-up, follow-one, worked-calc, break-it.
3. The file calls `Ink.slot('<name>', {params, schema, compute, draw})`:
   - `params`: the numbers a pattern may turn: `{open: {min: 0, max: 1, default: 0, dec: 2}}`.
   - `schema`: what `data` must look like: `{type:'object', req:{pairs:{type:'number', min:4, max:12, int:true}}}`.
   - `compute(data, params)` returns `{nums: {id: {value, dec, unit, shown: true}}, readout: 'id', readoutLabel: 'n',
     steps: [], broken: false, items: []}`. EVERY number shown is computed here. `items` = names of the things that
     draw on one by one (build-up, follow-one); `steps` = `[{focus, num}]` (worked-calc); `broken` = true once the
     thing has failed (break-it).
   - `draw(S, box, fig, state)`: draw inside `box = {x, y, w, h}` only, from `state.data`, `state.params`,
     `state.computed`. Lay out from the box, never from fixed stage numbers. Anything outside the box is cut off.
4. Pens (all take palette names only: ink mute c1 c2 c3 c4; to tell 3 or 4 things of one kind apart (bases,
   cells, clusters) cat1 cat2 cat3 cat4, the same hues spread in lightness; never a hex colour; a stained
   specimen alone takes its real stain colours, the same in every palette: `true:he.hema`, `true:he.eosin` ...):
   `S.line(x1,y1,x2,y2,{c,w})`  `S.arrow(...)`  `S.path([[x,y],...],{c,w})`  `S.circle(x,y,r,{c,fc,fill})`
   `S.rect(x,y,w,h,{c,fc,fill})`  `S.dot(x,y,r,{c})`  `S.label(x,y,'NAME',{size,c})`  `S.tag(x,y,'NAME',{c})`
   `S.val('id',x,y,{size,c})`  `S.math(x,y,'tex',{size,c})`  `S.axes(cfg)`  `S.brace(...)`  `S.table(...)`
   `S.part('dial'|'gauge'|'lamp'|'atom'|'cuvette'|'wheel'|'photon'|'ladder'|'medallion',x,y,size,{...})`  `S.sticker(name,x,y,size)`
   widths `w`: 'hero' (the main outline), 'mark', 'guide' (thin). fills: 'solid', 'shade' (far-side halftone), 'tone1..tone4' (data only), 'hatch' (broken).
5. Draw the thing itself, big. Every part must be recognisable with its name covered: an image is a grid of
   pixels, a cell is a round body with a nucleus, a network is layers that narrow or widen, a vector is a
   bracketed column of numbers. A small abstract glyph with a name beside it teaches nothing. The drawing fills
   the box: use its height as well as its width (two rows, or a centre piece with parts around it), not one thin
   row. At most 6 parts; more means a second figure (tell the user, or `S.issue('too many parts', 'split ...')`).
   What changes must be visible in the drawing itself (it grows, fills, moves, splits), not only in a number.
   A part the learner looks inside, or that later gets something drawn on one of its parts, is detailed: draw its
   inside in `S.g({ reg: true }, () => ...)` (fills sit on their outlines), inner lines 1-3 px, wobble 0.3 at most,
   no feature under 12 px. Only those parts: dots, counts, frames and arrows keep the offset. The kit draws most
   of them: `const r = Ink.detail.image(S, box, {subject: 'tissue'})` ('cells', `stain: 'fluo'|'dab'`), then
   `Ink.detail.overlay(S, box, {parts: r.parts, ids: ['crypt-1'], kind: 'spot'})`; also `.mask .map .encoder
   .decoder .unet .vector .tokens .grid .net .layer .field .attention .helix .strand .chain .cell`, each `(S, box, opts)`.
   No number worth reading? Return `nums: {}, readout: null`, set `params: {}`, list the parts in `items`, and
   use pattern build-up or follow-one: the drawing gets the whole stage. Never invent a number, a unit or a
   0-1 "progress" param to have something to show.
   Rules (the build fails otherwise): colour is identity (c1 the subject, c2 what opposes it, c3 the answer, c4 the
   control); numbers only through `S.val`; no text smaller than `fig.ctx.minFont`; names are 1 or 2 words, no
   sentences, no boxes around text; do not draw the hero number, a title or a legend; no Math.random (use `S.rnd('key')`).
   Labels: at most 3 (one per part when the parts are the subject), each 1 or 2 short words, centred on the thing it
   names and within one letter height of it (a name far from its thing fails `labelFloat`), and narrower than
   the box (a still with a dial draws your box three times, each about 540 px wide: a cut-off label fails the build).
   Labels that sit side by side go on ONE line, at one size, each centred on its own thing, with a gap of at least
   a third of the letter height: never raise or lower every other label to make them fit (shorten them or shrink
   them all; the build fails on crowded or staggered labels). If names cannot fit, call
   `S.issue('what does not fit', 'how to fix it')` and draw none of them.
   No label, number or symbol may sit on a drawn line or touch a dot (the build fails on `textOnLine`). Put a name
   beside the thing it names with a gap of half its height, or ask the kit for a clear place:
   `const q = Ink.spot({at: [tipX, tipY], w: textW, h: size, dirs: [[1, 0]], lines: [[x1, y1, x2, y2], ...], within: box})`
   then `S.label(q[0], q[1], 'NAME', {size})` (list every line you draw near it; `q` is null when nothing is clear).
   A part's name goes above it, its numbers (`S.val`: a shape, a count, a value) below it. Arrows between parts
   already show the order: draw no step numbers.
   The dial shows the driver's own values; never write a second scale for it.
6. Build: `ink build <spec>.json --format <f> --out <dir>`. Fix what a FAIL line names; after STOP hand back to the user.

## Example (builds as it stands)

`figs/helix.json`
```json
{ "id": "helix", "pattern": "one-driver", "slot": "helix.slot.js", "data": { "pairs": 8 },
  "driver": { "param": "open", "from": 0, "to": 0.75 }, "question": "How many bases are free to copy?" }
```
`figs/helix.slot.js`
```js
// Rung 3 example: a DNA ladder that unzips. One box, pens only; the pattern owns time, layout and the hero number.
Ink.slot('helix', {
  params: { open: { min: 0, max: 1, default: 0, dec: 2 } },
  schema: { type: 'object', req: { pairs: { type: 'number', min: 4, max: 12, int: true } } },
  compute(data, params) {
    const free = Math.round(data.pairs * params.open);
    return { nums: { free: { value: free, dec: 0, unit: '', shown: true } }, readout: 'free', readoutLabel: 'n', steps: [], broken: false, items: [] };
  },
  draw(S, box, fig, state) {
    const n = state.data.pairs, free = state.computed.nums.free.value;
    const cx = box.x + box.w / 2, top = box.y + 60, gap = (box.h - 120) / (n - 1), half = Math.min(box.w * 0.16, 200);
    const pts = (side) => Array.from({ length: n }, (_, i) => {
      const spread = i < free ? 1 + (free - i) * 0.6 / n * 3 : 1;
      return [cx + side * half * spread, top + i * gap];
    });
    const L = pts(-1), R = pts(1);
    S.path(L, { c: 'c1', w: 'hero' });
    S.path(R, { c: 'c2', w: 'hero' });
    for (let i = 0; i < n; i++) {
      if (i < free) {
        S.line(L[i][0], L[i][1], L[i][0] + half * 0.5, L[i][1], { c: 'c1', w: 'mark' });
        S.line(R[i][0], R[i][1], R[i][0] - half * 0.5, R[i][1], { c: 'c2', w: 'mark' });
      } else {
        S.line(L[i][0], L[i][1], R[i][0], R[i][1], { c: 'ink', w: 'mark' });
      }
    }
  },
});
```
