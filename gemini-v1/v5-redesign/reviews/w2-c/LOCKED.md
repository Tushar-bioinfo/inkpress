# W2-C locked picks (user sign-off: "b,b,b")

| Group | Pick | Stage 2 target |
|---|---|---|
| 1 · `Ink.detail.tokens` | **B · Token columns** — `S.tag` pills across the top (rot 0); each token drops a vertical `Ink.micro.cell` column of signed 1-decimal values (crayon tint + polarity pip); focus = lit pill + `S.focusGlow` around the column, cells `active` | `engine/detail-net.js` `tokens` |
| 2 · `Ink.detail.attention` | **B · Softmax split bar** — query pill on top; one `S.bar` of length 1 split by weight (segment per key); each key pill sits over its own share with a guide tick; weight under each share; `Ink.micro.dimLine` "sum = 1.00"; top key segment + pill live | `engine/detail-net.js` `attention` |
| 3 · Lesson | **B · Drafting card**, with one change: the `CALCDRAW.curve` result is a **crayon tag** (`S.tag(..., { c: 'c3' })`), not a knockout box + label | `engine/lesson.js` |

Group 3 B detail:
- `QDRAW.bubble`: `S.plotBox` stock card + `c3` tab bar (`S.tagBody`) on the left edge + `Ink.micro.bluntArrow` elbow leader to the target; `?` badge on the card's top-right corner.
- `QDRAW.pause`: `deep` token scrim (~0.78) + centred `S.plotBox` card with badge + hand question (text `ink` on the card).
- `CALCDRAW.curve`: `Ink.micro.dimLine` (witness, `noCut`) for the rise labelled with the function, dashed guide to the y axis, hollow `S.pip` point, **result as `S.tag` crayon pill in `c3`**.
- v8 cut frame: `S.plotBox` + four `c3` viewfinder corner brackets, shot name top-left (display, `c3`), `cut n / N` top-right in `mute`.
- `?` badge stays a placeholder: Stage 2 `qMark()` delegates to W2-B's `Ink.fx.qMark` (fallback identical when `Ink.fx` is absent).

Sheets: `w2c-g1-detail-tokens.png`, `w2c-g2-detail-attention.png`, `w2c-g3-lesson-q-calc-cuts.png` (re-rendered with the crayon tag).
