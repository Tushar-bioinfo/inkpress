# attentionScores (`dl`) — script `engine/comps/dl/attention-scores.js`
Squeeze gauges: per key, raw `q·k_i` as a faint wash and scaled `q·k_i/√d` as the wax body on one zero-centred track, then `softmax` into weight gauges (winner soft-lit, `live 0.35`).

## Parameters & Defaults
- `q1` `1.2`, `q2` `0.4` (or `q: [..]`), `K` 3x2, `dk` (`q.length`), `queryLabel`, `keyLabels`
- `columnLabels: { raw, scaled (stacked \dfrac), weights }`, `ops: { softmax }`, `formula`, `showFormula` (`false`)
- `parts`: `['raw', 'scaled', 'weights']` (drop any; without `weights` the track takes the full width)

## States & LOD
- `base` (`q2 0.4`), `shift` (`q2 1.6`), `neg` (`q2 -0.4`)
- S: bars only, no text. M: winner key + its weight (<= 3 texts). L: full header, values, gauges.

## Parts & Readouts
- `parts`: `scores`, `scores.s1`, `lift`, `lift.sqrtd`, `weights`, `weights.w` (winner gauge row)
- `readouts`: `{ q, raw, scaled, exp, Z, w, best }`
