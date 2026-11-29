# attentionMap (`dl`) — script `engine/comps/dl/attention-map.js`
Two grounded plot cards, each with a centred origin and unit circle: the `q·k_i` plane (winner key heavier) and the tip-to-tail blend `y = Σ w_i v_i`; the output arrow and `y` chip glow softly (`live 0.35`).

## Parameters & Defaults
- `q1` `1.2`, `q2` `0.4` (or `q: [..]`), `K` 3x2, `V` 3x2, `dk`
- `queryLabel`, `keyLabels`, `valueLabels`, `outLabel`, `planeLabel` (default `q·k_i`), `blendFormula`
- `parts`: `['plane', 'blend']` (either alone), `showProjections` (`false`: dashed drops onto the query line)

## States & LOD
- `base`, `shift`, `neg` (as attentionScores). S: vectors only. M: `q`, winner key, `y` (3 texts). L: full.

## Parts & Readouts
- `parts`: `plane`, `plane.q`, `plane.keys`, `plane.k1`, `plane.k1.shadow`, `plane.k2`, `plane.k3`, `blend`, `blend.y`
- `readouts`: `{ q, raw, scaled, w, chain, y, blendTipPx, tipErrorPx }` (`tipErrorPx < 0.5`)
