# phasePortrait (`bio`)
Teaches excitability and the Hopf bifurcation with FitzHugh-Nagumo nullclines, a calm quiver, the fixed point, an orbit with chevrons and a v(t) trace card.
## Parameters & Defaults
- `mode` `'fhn'` (`'fhn'|'toggle'`), `I` `0.45` (Hopf `I_c ~ 0.33`), `showTrace` `true`, `showQuiver` `true`, `u` `1.0`, `branch` `'low'|'high'` (toggle mode), `card` `true`
- `parts` `['plane','quiver','nullclines','trajectory','trace']`
- `labels` `{x, y, t, driver, vNull, wNull}` (defaults `v`, `w`, `t`, `I`, `\dot{v}=0`, `\dot{w}=0`; toggle mode `LacI`, `TetR`)
## Named States
- `rest` (`I 0.12`, stable, v ~ -1.124), `bifurcation` (`I 0.34`), `spiking` (`I 0.55`, unstable, v ~ -0.746), `toggle`
## LOD
- S: plane silhouette, no text. M: 7x3 quiver, axis titles + driver pill (3 texts). L: nullcline key row, 10x4 quiver, I=0 ghost, v(t) trace card with lit end pips.
## Exported Parts & Readouts
- `parts`: `plane`, `vNullcline`, `wNullcline`, `quiver`, `fixedPoint`, `trajectory`, `trace`, `driver`
- `readouts`: fhn `{ mode, I, fixedPoint, oscillating, vEnd, wEnd }`; toggle `{ mode, u, equilibria, selected }`
