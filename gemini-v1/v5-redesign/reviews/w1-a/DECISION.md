# W1-A · Stage 1 decision and Stage 2 spec

Status: **Stage 2 implemented in the live files** (see the Stage 2 section at the end). Stage 1 picks below are unchanged.
Stage 2 owns these files: `engine/riso.js`, `engine/ink.js`, `engine/looks.js`, `out/asset-atlas/sections/01-foundations.js`.

Evidence (all in this folder): `variants.html` and `proto.js` (the prototype), `capture.mjs` (one Chrome, run under the `flock` lock), and the PNGs from each round:
`w1a-g1..3.png` (round 1), `w1a-r2-g1..2.png` (round 2), `w1a-r3-g1..2.png` (round 3, the final picks).

| Group | Pick | Source of the exact values |
|---|---|---|
| 1 · Focus glow + dim | **C1 · Neon lit**: a 6-rung glow ladder in the item's own hue; in night the glyph turns lit; no blur filter | `proto.js` `LADDER.neon`, `glowLadder`, `lit` |
| 2 · `S.tag` / `highlightBlock` | **A · Soft Pastel pill** | `proto.js` `tagA`, `P.TITLE.A` |
| 2b · Hero number | **Look kept as today, but the patch moves to `tone3`** (both palettes) | `proto.js` `P.heroTone3` |
| 3 · `S.bar` / `S.table` | **C · Wax strokes + tab rows** | `proto.js` `barC`, `P.TABLE.C` |
| 3b · Print primitives | 4B pencil outline + crayon fill on `S.rect` / `S.poly` / `S.circle` / `S.wedge` / `S.brace`. **`S.ring` and `S.arc` are not touched.** | `proto.js` `P.primitives` |

## 1 · Focus: C1 Neon lit (replaces `focusMark` and the night-only `glowCss`)

- **Glow colour:** only the item's own hue, resolved through `hueOf` (`Ink.riso.chalk` in dark palettes). No partner hue.
- **Lit glyph (night only):** the focused glyph is filled with `mix(hue, pal.ink, 0.5)`. Rose glyphs stay `ink`.
- **Ladder:** six copies of the glyph or outline, drawn widest first, each as stroke + fill with round joins. Each rung is `[strokeWidth px, opacity]`:
  - night: `[3,.55] [7,.30] [12,.18] [19,.11] [28,.07] [38,.045]`
  - rose: `[3,.45] [7,.24] [12,.14] [19,.09] [28,.055] [38,.035]`
- **What each item type gets:**
  - SVG text: clones of the text.
  - Cells and pips: copies of the outline path, filled.
  - KaTeX (HTML): the same ladder written as `text-shadow`, with blur = width / 2 and alpha × gain (gain 1.6 in night, 2.6 in rose). The fraction rule gets the same values as `box-shadow`.
  - Containers (`S.plotBox` with `live`): the ladder runs along the rim only, plus a crisp 3 px rim (lit colour in night, hue in rose). The box interior gets no glow.
- **Dim:** `0.45` for everything that is not live. This replaces `pal.dark ? 0.40 : 0.50`. The `S.plotBox` ground itself never dims, as today.
- **No filters:** no CSS `filter` and no SVG `<filter>`. A blur version timed out headless Chrome at 90 s. The glow cannot spread past its widest rung (19 px past the glyph edge), so its bounding box = item box + 19 px. That bounding box should count toward `glowAreaSum` / `MAX_GLOW_BOX_AREA`.
- **Known weakness:** in rose, the glow on KaTeX is faint (per-glyph shadows are thinner than stroked clones). Fix in Stage 2: add a small hue radial pool under the math, rose only, using a gradient fill (not tone or dots).

## 2 · `S.tag`: Soft Pastel pill (`highlightBlock` hands off to it, so the ragged edge and dot spill are gone)

- **Size:** pad x 24, pad y 10; radius = height / 2; rotation **0** (it is −2° today, so tags line up in trees and token rows).
- **Plate shadow:** `Ink.riso.plateShadow` offset by `SH_OFF / 2` = 6 px. In night it is deep indigo (`DEEP`), never the bright `c4`.
- **Body:** filled with `mix(hue, paper, 0.66)` in rose and `mix(chalk(hue), paper, 0.62)` in night. On top: crayon tooth `{ a: 0, op: 0.2, mis: 0 }`, then a 4B pencil edge (`draw('sketch','soft')`, w 3) in `mix(hue, ink, .35)` (rose) or `chalk(hue, .1)` (night). Text is `ink`.
- **Neutral tags** (unfocused tokens) use `mute`.
- **Math tags** sit on the same pill. The box is measured as the union of the KaTeX glyph boxes plus the fraction rule.
- **Title accent** (`look.title`, non-solo): a 220 px pill bar in `c3`, padY 7, centred 22 px under the title box.
- **Return value:** `S.tag` returns `{ x, y, w, h, anchors: { top, bottom, left, right } }` for tree and detail-token connectors. Connectors are 4B lines in `mute`, w 3.

## 2b · Hero number: patch on `tone3`

- **Change** in `heroPatch` (`engine/ink.js`, the shape pushed with `patternUrl(cTok, 'dots3')`, about L1255): use `'tone3'` at fill-opacity **1** and drop the separate flat hue layer (0.08 rose / 0.10 night). `tone3` already carries its own 24 % base tint.
- **Unchanged:** the paper layer, the offset tint copy and the digits.
- **Optional knob:** `S.num(..., { hlTone: 3 })`, default 3.
- **Scope:** the user approved "both palettes". The title hero patch was not asked about and is not changed.

## 3 · Bars and table: C

- **`S.bar`, single and segmented:**
  - remainder: crayon in `mute` `{ a: .10, op: .12 }`;
  - each segment: crayon in its hue `{ a: .30 rose / .32 night, op: .66, gap: 3.6, mis: 2 }`, overlapping the next segment by 3 px;
  - 4B scale ticks at 0, 0.5 and 1 below the bar (12 px long, `mute`, w 2.5);
  - no outline, no hatch (hatch stays reserved for absent / blocked / negative).
- **`S.table`:**
  - drawn on `S.plotBox`;
  - header rule: 4B in `ink`, w 4;
  - each data row: a 12 px crayon accent bar in `rowTok(r)` (default `cat1..4`) and a 4B `mute` row rule, w 2;
  - `colW` can be a number or an array; `rowH` and `header` are settable; numbers sit in their columns; no domain assumptions.

## Proposed Stage 2 API

```js
// engine/riso.js: pure, seeded, filter-free, each returns { def, body }
Ink.riso.glowLadder(shape, hex, pal, { rungs, lit })      // shape: path d | {kind:'rim', box}
Ink.riso.tagBody(box, hex, pal, { padX: 24, padY: 10, r, shOff: SH_OFF / 2, seed })
Ink.riso.barBody(x, y, w, h, segs, pal, { ticks: [0, .5, 1], seed })
Ink.riso.tableRules(T, pal, { rowTok })

// engine/ink.js
S.g({ live: 0..1 | true, dim: false | 0..1 }, fn)
S.focus({ style: 'neon', dim: 0.45 })                     // scene default; also scene.focus
S.focusGlow(target, { tok, live })                        // explicit glow for custom marks
S.plotBox(x, y, w, h, { live, focusTok, a, seed, edges }) // live = rim ladder only
S.tag(x, y, str, { c, textC, math, rot: 0, live, id })    // -> box + anchors
S.num(x, y, v, { hlTone: 3 })                             // heroPatch on tone3
S.bar(x, y, w, h, frac | [{ frac, c, live }], { ticks, live, id })
S.table({ x, y, colW, rowH, rows, cols, header, rowTok, ground: true,
          cell: (r, c) => ({ text | math | num, bar, c, align, live }) })  // -> { box, cellBox(r, c) }
// engine/looks.js: defaultTitle accent = pill bar (non-solo); the solo title is unchanged
```

## Checks still owed in Stage 2 (not tested in Stage 1: the prototype marks were added outside the engine's item list)

- The probe gives `toneBehindText === 0`. Note: the hero patch on `tone3` is still exempt through `isHeroPatch`; confirm this is intended.
- `glowLeak === false`, with the ladder area counted.
- `flatBodies: 0`, `flatCards: 0`, `ungroundedPlots: 0`.
- At least 12 px clearance inside `S.clip`; effective text size at least 34 px.
- The atlas cards in `out/asset-atlas/sections/01-foundations.js` re-rendered in rose and night.

## Stage 2 · implemented (live files)

Evidence: `stage2-verify.html` + `stage2-capture.mjs` (one Chrome, under the flock lock), PNGs `w1a-s2-f1..f3.png` (01-foundations),
`w1a-s2-s1.png` (new APIs), `w1a-s2-s2.png` (02 S.* cards), probe gates `stage2-gates.json`, pre-change gates `stage2-gates-baseline.json`
(same cards on the pre-change copies in `baseline/`).

Public API as shipped:

```js
// engine/riso.js (pure, seeded, filter-free; each returns { def, body })
Ink.riso.glowLadder(shape /* d | { d, fill, w, transform } */, hex, pal, { k, rungs })
Ink.riso.tagBody(box, hex, pal, { padX: 24, padY: 10, r /* h/2 */, shOff: SH_OFF / 2, seed, id, edge })   // + .box, .fill
Ink.riso.barBody(x, y, w, h, [{ f, hex /* null = skip */ }], pal, { ticks: [0, .5, 1] | false, seed, id })
Ink.riso.tableRules({ x, y, colW: number[], rowH, rows, header, rowHex: (hex|null)[] }, pal, { seed, id })
Ink.riso.rrectPts, GLOW_RUNGS, GLOW_REACH (19), glowRungs(pal), litInk(pal, hex); DEEP, CREAM already exported
draw('brush', 'bold' | 'dry', ...) -> silently draws sketch / soft

// engine/ink.js
tokens 'deep', 'rubber' (derived; valid everywhere a token is)
S.g({ live, dim: false | 0..1, pen: '4b' | 'felt' | null, reg, ... }, fn)
S.focus({ style: 'neon' | 'none', dim: 0.45 })      // per frame, merged over scene.focus
S.focusGlow(target /* box | pts | d */, { tok: 'c3', live, fill, a })
S.plotBox(x, y, w, h, { live, focusTok: 'c3', a, seed, edges })
S.tag(x, y, str, { c, textC, math, size, rot: 0, live, a, id, padX, padY, preserveCase })  // -> { x, y, w, h, anchors }
S.tagBody(box, { c: 'c3', padX, padY, r, rot, a, live, id, edge })                          // pill without text
S.num(x, y, v, { hlTone: 3 /* 1..4; 0 = V4 dots3 patch */ })
S.bar(x, y, w, h, frac | [{ frac, c, live, fill: 'hatch', a }], { c, ticks, live, a, id })  // -> box
S.table({ x, y, rows, cols, colW, rowH, header, rowTok, ground, live, a, seed,
          cell: (r, c) => ({ text | math | num, dec, unit, bar, c, align, size, live, a }) }) // -> { box, cellBox(r, c) }
S.rect / S.poly / S.circle / S.wedge / S.brace: { pen: '4b', fill: 'crayon', fa, op } (opt-in; ignored in reg mode)
S.line(..., { noCut: true })                          // probe: its ends never form a "cut"
S.cell(pts, { hollow, fillAlpha })                    // hollow + fillAlpha >= .85 = paper cover for the probe
// engine/looks.js: look.title(S, text, { accent: 'pill' (default) | false, accentC: 'c3' })
```

Decisions taken during Stage 2 (flag to the orchestrator):
- 4B pencil on the five primitives is **opt-in** (`pen: '4b'` per call, `S.g({ pen })` or `scene.pen`). One 4B rect outline is about 77 KB of SVG,
  so default-on would make every frame of every lesson far heavier. Output is cached in the pane's defs per geometry.
- Title accent `'pill'` uses the crisp +3,+3 tint title (as in the approved prototype), not the hero patch; `accent: false` gives the V4 hero title.
- `test/v3-engine-guardrails.test.mjs:674-683` asserts the retired V3 glow (drop-shadow strings, zero rose glow). It fails by design;
  `v3-guardrails-v5-expect.test.mjs` here is the same test with only those three assertions changed to V5, and it passes.
