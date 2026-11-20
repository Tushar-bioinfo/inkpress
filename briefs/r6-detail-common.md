# Detailed look for the important pictures: rules all three workers share

The owner saw samples of a detailed look and wrote: "i absolutely loved that detailed page ... can we have this
style for all actually ? leaving basics stuff like dots or other non specific stuffs normal. but the way u changes
encoder from old to detailed is exactly what i want to see." On the H&E sample drawn in the night palette: "I dont
think such natural things like h&e or other things like this should go out of their real colors".

Look first, at full size: `out/detail-samples/sheet-1-now-vs-detailed.png`, `sheet-2-overlays-and-offset.png`,
`sheet-3-more-detailed.png`. The reference code is `out/detail-samples/specimen.slot.js` (H&E patch, crypt geometry
with ids, feature-map stacks, receptive-field cones, code vector, overlay views) and
`out/detail-samples/detail2.slot.js` (U-Net, DNA, cell, attention). That is the target look: port it, generalise
it, improve it. Do not copy its fixed sizes; lay out from the box you get.

## Which parts are detailed

Per part ask: will the learner look inside this part, or will something later be drawn on one of its parts?
Yes: detailed. No: simple, as today.

- Detailed: image, map, field, mask, encoder, decoder, unet, layer, vector, tokens, grid, net (layered graph);
  helix, strand, chain, cell; any tissue or specimen.
- Simple, unchanged, print offset kept: table, tally, curve, vessel, doc, line, graph (free nodes), op, bars; the
  parts (dial, gauge, lamp, atom, cuvette, wheel); stickers; frames, arrows, labels, badges; every chart form.

## Drawing rules for a detailed part

1. Frame. The part's outer frame or outline keeps the kit look: `w: 'mark'` ('hero' for the main part), today's
   wobble, the print offset. A halftone shade is allowed on the frame only.
2. Inside. Everything inside the frame is drawn in `S.g({ reg: true }, () => ...)`: fills sit exactly on their
   outlines (no offset) and share the outline's wobble. Inside fills are `fill: 'solid'` with `fillAlpha` tints
   (0.06 to 0.9). No shade, dots, hatch or tone fills inside.
3. Lines inside. Part outlines 2.2 to 3.5 px. Inner structure (grid lines, cristae, membranes) 1 to 2 px at alpha
   0.3 to 0.6. Arrows and labels as today.
4. Wobble inside. 0 on grids, pixels and tensor cells; at most 0.3 on small organic parts (nuclei, organelles);
   at most 0.4 on an organic outline.
5. Size. No key feature (a nucleus, a grid cell, a base-pair rung, a token cell) under 12 px on the 1920 x 1080
   stage. The amount of detail follows the size T the part gets: choose the number of sub-parts so the smallest
   key feature stays at 12 px or more (fewer crypts, fewer maps, a coarser grid at small T). Check the smallest T
   (a 6-block row) and the largest (a 2-block row).
6. Colour. A schematic part uses palette names in their roles (c1 the subject, c2 what opposes it, c3 the answer,
   c4 the control). A stained or imaged specimen (H&E, IHC/DAB, fluorescence) uses its real colours through
   `true:` names, the same in every palette (rose and night): `true:he.glass|stroma|eosin|fibre|hema|hemaDark|
   mucin|rbc`, `true:dab.glass|brown|light|hema`, `true:fluo.dark|dapi|gfp|rfp|far` (defined in `Ink.TRUE`,
   engine/ink.js). An overlay on a specimen (a mask outline, a heat tint, a highlight) uses a palette colour that
   stays visible on it. Never a raw hex colour in an engine file.
7. Geometry and ids. Every detailed drawing = a pure geometry function (seeded, no drawing) + a draw function. It
   returns `{ parts: { id: { cx, cy, r?, pts?, box? } } }` in stage coordinates, with stable ids such as `crypt-1`,
   `crypt-1/cell-07`, `crypt-1/cell-07/nucleus`, `stack-2`, `token-3`. Two views of one subject in one figure
   (image and mask, image and map) are drawn from the same geometry, so an overlay lands exactly on its part. Same
   seed and box give identical output: no Math.random (use `S.rnd(key)` or a seeded generator).
8. Motion. `q` (0 to 1) draws the part on: frame first, then the inside in an order that shows its structure
   (stacks left to right, crypts one by one). q = 0 draws nothing, q = 1 the full picture, never jumping back.
9. Budget. At most 800 drawn shapes per detailed part; a still build gets at most 0.3 s slower per detailed part.
   Report both numbers.
10. Text. The kit's checks hold (minFont, labelFloat, textCut, textOnLine). A part's name above it, its numbers
    below it.

## The engine API (engine/ink.js and engine/tiles.js are mine: do not edit them)

- `S.g({ reg: true }, fn)`: registered drawing inside fn (or `reg: true` on one shape).
- `Ink.detail.<name> = function (S, box, opts) { ...; return { parts }; }`: put every drawer here, box-based, so a
  custom slot can call it. `box = { x, y, w, h }`; opts = `{ q, main, seed, ... }` plus the part's own data.
- `Ink.kindDraw('<kind>', { draw(S, env), geom?(b, T, mf, k) })` makes a built-in blocks kind use your drawer.
  `env = { b, bi, g, x, y, cx, cy, T, main, scene, subject, minFont, p, qb, qin, focused, lp, keep }`: b is the
  block's data, bi its index, g its geometry (w, h, ...), (x, y) its top-left, qb the frame's progress, qin the
  inside's, `keep(fn)` wraps the inside so focus dimming works, `S.g({ live: lp }, ...)` wraps the frame as blocks
  does today. Numbers through `S.val` with the blocks ids: encoder or decoder sizes `b<bi>_s<j>`, a layer's size
  `b<bi>_s`, vector values `b<bi>_v<j>`. `geom` is optional and returns what blockGeom in forms/blocks.js returns
  ({ w, h, inX, outX, topOver, botOver, tileT, ... }); keep today's footprint unless the drawing cannot fit, and
  say so in the report.
- Your engine file already exists as a stub and is loaded by cli/kit.mjs, fig.html and the test loaders.

## Proof every worker gives

- A new test file of yours: same input gives the same shapes; q = 0 draws nothing and q = 1 everything; the
  smallest key feature is 12 px or more at the smallest T; ids are unique and complete; no raw hex in your file;
  no offset fill inside a detailed frame.
- Every suite: `for t in test/*.test.mjs; do node --test $t; done`, all pass. `node tools/golden.mjs check` will
  differ for figures that use your kinds: list them, do not record.
- Stills into `out/detail-review/<yours>/`, rose and night (a copy of the spec with `"pal": "night"`). Look at each at full size before you
  report, and fix what looks wrong.
- Report: one bold sentence; what changed, per item; the last lines of each suite; shape counts and build times;
  what you could not do.
