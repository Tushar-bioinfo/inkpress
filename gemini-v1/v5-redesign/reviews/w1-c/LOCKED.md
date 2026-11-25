# W1-C Stage 1 — locked picks (user, 2026-11-23)

Prototype source: `variants.html` (page-local), captures `w1c-*.png`, gates `gates.json` (27 stages, all zero; minFont 50).

| Group | Locked option | Stage 2 target |
|---|---|---|
| `Ink.tile('table')` | **A · Soft Pastel mini-plate + c3 bar** | `engine/tiles-core.js` table lit-row block (`:184-201`): replace `dots1`/`dots2` band + spill with `S.plotBox` mini-plate (inset 10 px, own seed) + solid `c3` left bar (w 14). Option `hl: 'plate'` (default). |
| `Ink.detail.receptor` | **C · Dual aura + cytoplasm ripples** | `engine/tiles-bio.js` receptor (`:1501-1558`): at `g.phos` when `active && qP`: outer `S.crayon(blobPts r 58k)` in `c3` + inner `S.crayon(blobPts r 30k)` in `c1`, three exact ripple arcs (r 64/88/114 k, 25-155 deg, y-squash 0.62) inside `S.g({reg:true})`. Night via `roles` dark default: c1 gold, c2 rose, c3 teal, c4 violet. Refine: the teal outer aura muddied the gold core in night; drop outer aura `fa` (0.16 -> ~0.10) or use the `c1` hue for both layers in night. |
| `part('wheel')` | **A · Deep rubber + sheen** | `engine/parts.js:315`: `fc: 'ink'` -> derived token `rubber` (night `mix(paper2, DEEP, .55)`, rose `mix(ink, paper2, .18)`), `fill: 'solid'`, `fillAlpha .94`; add `mute` sheen arc (r .87R, 200-290 deg, w 5, a .7). |
| `Ink.detail.synapse` | **A · Teal bulb · gold transmitter · rose ions** | `engine/tiles-bio.js` synapse (`:1605-1665`): `roles` dark default bulb/vesicle wall/channels = teal, transmitter + cargo = gold, ions + mito = rose, dendrite = violet. Rose unchanged. |

Proposed shared API (Stage 2): derived palette tokens `rubber`, `deep` in `Ink.resolveColor`; `roles` option on `Ink.detail.receptor` / `Ink.detail.synapse` with light and dark defaults.
