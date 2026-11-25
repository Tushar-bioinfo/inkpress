# W1-C Stage 2 — implemented (live engine)

- `engine/parts.js:312` `tyreToken(S, tok)`; `:320` `S.part('wheel', x, y, size, {angle, spokes, c, tyre = 'rubber', tread = false, sheen = true, a, draw})`.
  Tyre: solid, fillAlpha 0.94; `'rubber'` if `Ink.resolveColor` knows it, else `S.data(...)` from the palette (dark: paper2 -> riso.DEEP 0.55; light: ink -> paper2 0.18). `:329` tread (40 mute ticks); `:337` mute sheen arc r 0.87R, 200-290 deg.
- `engine/tiles-core.js:67` schema `hl: plate|band|ledger`; `:96` default `'plate'`; `:187` ledger row tint; `:194` lit row (plate = S.plotBox mini-plate + solid c3 bar, falls back to an ink rect without plotBox; band = S.crayon + c3 underline; ledger = S.pip + c3 underline). No tone/dots/hatch.
- `engine/tiles-bio.js:1502` `REC_ROLES`, `:1506` `SYN_ROLES` (light = old colours, dark = V5 night map), `:1510` `rolesFor`, `:1517` `receptorBurst` (dual crayon aura, outer fa 0.09 in dark; 3 ripple arcs r 64/88/114 sk, 25-155 deg, squash 0.62, in `S.g({reg:true})`; skips the aura without S.crayon / Ink.riso).
  `:1539` `Ink.detail.receptor(S, box, {dock, active, q, seed, roles, burst: false | {rings: 0..5}})`; `:1596` burst call.
  `:1649` `Ink.detail.synapse(S, box, {release, q, seed, roles})`.
- `test/tiles-core.test.mjs:356` new table test; old dots test now covers doc + line only.
- Verify: `verify.html` + `verify.mjs` -> `w1c-stage2-verify.png`, `verify-gates.json` (12 stages, all gates 0).
