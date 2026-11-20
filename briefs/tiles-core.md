# Brief: seven general picture tiles (new files only)

You work in the Inkpress kit (this folder): plain browser JS on the global `Ink`, node 24 tools, no npm.
Two other workers are editing this folder at the same time. So:
- Create ONLY these files: `engine/tiles-core.js`, `test/tiles-core.test.mjs`, `tiles-core.html`, and images
  under `out/tiles-review/core/`. Do not edit or delete any existing file. No installs, no network, no git.
- Do not run the other test suites or any `bin/ink build`: files are mid-change and will fail for reasons
  that are not yours. Run only your own test file and your own preview shots.

Read first: `engine/tiles.js` (the contract; 45 lines), `ENGINE.md` section "S: the drawing API" (the pens),
`engine/parts.js` (how drawn parts are written: staged draw-on with `seg`, palette tokens only), `parts.html`
(a catalogue page you will copy), `tools/shot.sh` or `tools/render.mjs` (how a page becomes a PNG).

## Why

The kit's figures had stages drawn as empty circles with a name on top. The owner: "the assets used should be
clear and precise enough to at least understand what they are; if they are changing we should be able to
understand it as well ... details are low." The fix is tiles: pictures of a SHAPE OF DATA that any subject can
use (school, university, any field). Never clip-art, never a plain circle or box with a word.

## The seven tiles (pack `core`), each `Ink.tile(name, {...})` in `engine/tiles-core.js`

T is the tile side given to `draw`. Colours are palette tokens only (`ink mute c1 c2 c3 c4`); `ctx.main` is the
subject's colour, `c3` is the answer or the lit thing, `mute` is the rest. Numbers only through `ctx.val`.

1. `table` (w 1.3): a small table. `cols` 2 to 4 short words, `rows` 2 to 5 rows of short values (strings or
   numbers), `lit` (a row index, optional), `cut` (row indices, optional). Header words, a heavy header rule,
   thin row rules, the lit row on a highlighter band, cut rows struck through with one felt stroke and pale.
   Numbers in cells through `ctx.val`.
2. `tally` (w 1): things that are counted. `total` 1 to 40, `lit` (how many are solid `c3`, default 0), `cut` (how
   many are struck out and pale, default 0), `unit: dot | person | coin` (default dot; a person is a small head
   and shoulders, a coin a ring with a mark). Rows of at most 8, centred, units as large as fit; the total
   printed under the block through `ctx.val`. Draw-on: units pop one by one.
3. `curve` (w 1.2): a small plot. Two axes with 2 or 3 ticks each, one line through `y` (4 to 12 numbers) in
   `ctx.main`, optional `y2` in `c2`, optional `mark` (an index: dashed drop line and a dot in `c3`).
   Draw-on: axes, then the line left to right.
4. `vessel` (w 0.8): a container with liquid. `level` 0..1 (fill it with a tone, the surface a felt line),
   optional `count` 0 to 12 dots floating in the liquid. Reuse the look of the `cuvette` part, not its code path.
5. `graph` (w 1.1): things and their links. `nodes` 2 to 8 (each optional `{at: [x, y]}` in 0..1; nodes without
   `at` go on a ring), `edges` `[[i, j]]`, `directed` (arrows), `lit` (node indices drawn solid `c3`).
   Also `layers: [3, 4, 2]` (2 to 4 columns of 1 to 5 nodes, every node joined to every node of the next column):
   register the alias `Ink.tileAlias('net', 'graph')` and document that `net` takes `layers`.
   Edges thin (`guide`) in `mute`, nodes outlined `mark`. Draw-on: nodes pop, then edges draw.
6. `doc` (w 0.85, h 1.1): a document. A sheet with a folded corner, `lines` 4 to 7 text lines drawn as felt
   strokes of different lengths (stable: lengths from `Ink.hash01` keyed by the line index), `lit` (line indices
   on a highlighter band), `cut` (struck through), `add` (drawn in `c3`).
7. `line` (w 1.5, h 0.6): a number line. `min`, `max`, 3 to 5 ticks, the end values through `ctx.val`, `marks`
   (values as lollipops in `ctx.main`), `span: [a, b]` (a shaded interval in `c3`).

Each tile: `pack: 'core'`, a `use` line (at most 90 characters, plain words, says what it shows and its main
fields), a `schema` in the kit's schema language (see how `forms/flow.js` writes one), `nums` when it prints
numbers. Every tile must be recognisable with no name beside it. If a tile's text cannot fit at T with
`ctx.minFont`, call `S.issue(what, fix)` naming the limit.

## Proof (your own files only)

- `tiles-core.html`: copy the pattern of `parts.html`; load `engine/tiles.js` and `engine/tiles-core.js`; show
  every tile at T = 300 with its name under it, each with realistic data, in one frame at q = 1; a second frame
  (or `?q=0.5`) at half draw-on. Provide `ctx.val` in the page through `S.withNums` and `S.val`.
- Shots in `out/tiles-review/core/`: `rose.png`, `night.png` (look plate), `half.png`, and `small.png` (every
  tile at T = 170). Look at them yourself and fix what a stranger could not name.
- `test/tiles-core.test.mjs` (node --test): each tile registers with pack, use and schema; draws at T = 170 and
  T = 300 without throwing and without an issue; uses at least 6 drawn primitives; never passes a raw hex colour.
  Load the kit the way the existing tests do, then run `engine/tiles.js` and `engine/tiles-core.js` in the same
  context.

## Report

One bold sentence; then: the files, the last lines of your test run, the shot paths, the tile you are least
happy with and why, and anything you could not do.
