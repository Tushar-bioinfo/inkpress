# attentionGeometry (`dl`)
Thin composed preset: `attentionMap` (plane + blend) above `attentionScores` (squeeze gauges), via `Ink.comp.render`. Load `attention-scores.js` + `attention-map.js` first; without them it falls back to the older single-file drawer.

## Parameters & Defaults
- `parts`: `['plane', 'scores', 'blend']` (`'map'` = plane + blend), e.g. `['map']`, `['scores']`
- Passes through `q1`/`q2`/`q`, `K`, `V`, `dk`, every label, `columnLabels`, `ops`, `formula`, `showFormula`, `blendFormula`
- Base `y = (0.34, 0.27)`, `raw = (1.28, 0.80, -0.72)`

## States & LOD
- `base` (`q2 0.4`), `shift` (`q2 1.6`), `neg` (`q2 -0.4`). S: no text. M: <= 3 texts (gauges muted). L: full; wide boxes go side by side.

## Exported Parts & Readouts
- `parts`: `plane`, `plane.q`, `plane.keys`, `plane.k1`, `plane.k1.shadow`, `plane.k2`, `plane.k3`, `scores`, `scores.s1`, `lift`, `lift.sqrtd`, `weights`, `weights.w`, `blend`, `blend.y`
- `readouts`: `{ q, raw, scaled, exp, Z, w, chain, y, blendTipPx, tipErrorPx }`
