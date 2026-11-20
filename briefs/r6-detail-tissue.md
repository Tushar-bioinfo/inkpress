# Specimens drawn as the real thing; image, map, field and mask detailed

Read `briefs/r6-detail-common.md` first: the owner's words, the samples, the rules and the engine API are there.

YOUR files: `engine/detail-tissue.js` (a stub exists), `forms/blocks.js` (subject handling only; keep the
`Ink.kindDraw` hook I added in blockGeom and drawBlock), `cards/blocks.md`, the blocks recipes that use image, map,
field or mask, NEW `test/detail-tissue.test.mjs`, `test/forms3.test.mjs`, `test/badges.test.mjs`, `test/tour.test.mjs`,
NEW `out/detail-review/tissue/`. Others at work: the net worker in
`engine/detail-net.js`, `engine/tiles-core.js`, `test/detail-net.test.mjs`; the bio worker in `engine/tiles-bio.js`,
`test/tiles-bio.test.mjs`, `forms/flow.js`. I own `engine/ink.js`, `engine/tiles.js`, `plugin/`, `cards/slot.md`.
Do not touch theirs.

Shared tests: `test/forms1.test.mjs` belongs to the bio worker; `test/forms3.test.mjs`, `test/badges.test.mjs`,
`test/tour.test.mjs` to the tissue worker. If a check in a test that is not yours fails because a picture of yours
changed shape, do not edit that test: change your drawing if the check is right, else name the check and why it
is outdated in your report.

## What to build

1. **Geometry, `Ink.specimen(name, opts)`**: pure and seeded, coordinates 0 to 1 of the patch, with part ids.
   - `'tissue'`: the colon H&E patch of specimen.slot.js (`crypt`, `patch`): 5 crypts, 4 of them cut by the
     frame; about 20 cells per crypt, every third a goblet cell; nuclei at the basal end with a little
     pseudostratified jitter; stroma fibres, fibroblasts, lymphocytes, a capillary with red cells.
   - `'cells'` (today's default subject): the 3 touching cells of CELLS_DATA as smooth outlines, each with a
     nucleus, at the same places, so existing figures keep their story.
   - `'digit'` and `{ labels }`: a pixel image stays a pixel image, drawn crisp: registered pixels, 1 px grid
     lines, no blur.
2. **Kinds** (`Ink.kindDraw` + `Ink.detail.<name>`), each drawn from the subject's one geometry:
   - **image**: the specimen in its real colours: H&E by default for tissue and cells, `stain: 'fluo'` for
     fluorescence on dark glass, `stain: 'dab'` for IHC. The frame keeps the offset; a small halftone patch in one
     corner of the frame is allowed, as in the crypt reference on sheet 1.
   - **mask**: the instance mask of the same geometry: each instance (a nucleus, or a cell) filled registered in
     its own palette colour (`OBJ_COLS`), a 2.4 px ink outline, on paper, with an optional ghost of the image under
     it (alpha at most 0.25).
   - **map**: heat over the same geometry (how likely each place is an instance centre), registered tints in a
     palette colour over a faint ghost of the image; `peaks: true` marks each instance's peak with a dot at that
     part's centre.
   - **field**: thin registered flow arrows pointing to each instance's centre, over the ghost.
   - **Ink.detail.overlay(S, box, { parts, ids, kind: 'outline' | 'spot' })**: draws a highlight on given part ids
     of a specimen already drawn (outlines on the nuclei of crypt-1; an attention spot on crypt-2). Port the overlay
     view of specimen.slot.js to it.
3. **Subject.** Add `"tissue"` and `{ tissue: 'colon', stain: 'he' | 'dab' | 'fluo', seed }` to the blocks subject;
   keep `"cells"`, `"digit"` and `{ labels }`. Update the subject line of `cards/blocks.md` with one example. Keep
   every number blocks computes today.
4. **Overlay exactness** (in your test): for one subject, each mask polygon equals the image's polygon for the same
   id moved by the difference of the two boxes (to 0.01 px); each map peak lies within 1 px of its part's centre.

## Stills (out/detail-review/tissue/, rose and night)

The recipe `instanseg`; the blocks example (`bin/ink card blocks`); a 3-block row tissue image -> encoder -> mask
(the encoder keeps today's look until the net worker lands: fine); an image with `stain: 'fluo'` and one with
`stain: 'dab'`; a slot that calls `Ink.detail.image` with the tissue and then `Ink.detail.overlay`; the tissue
image alone at the smallest T a 6-block row gives (does it still read as tissue? if not, fewer crypts).
