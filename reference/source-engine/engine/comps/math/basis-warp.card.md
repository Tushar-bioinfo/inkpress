# basisWarp (`math`)
Teaches 2x2 linear maps (warped grid, i-hat/j-hat, mirroring F glyph, flat det-area tint, eigen-lines) and H&E optical-density (OD) projection.

## Parameters & Defaults
- `mode`: `'warp'` (`'warp' | 'projection'`), `u`: `1.0` (0..1 interpolation from I to M), `m11`: `1.35`, `m12`: `0.45`, `m21`: `0.15`, `m22`: `1.05`, `showEigen`: `true`, `showF`: `true`

## Named States
- `identity` (`u: 0`), `shear` (`m12: 0.65`), `flip` (`det < 0`, mirrored F + dashed tint), `projection` (H&E OD space)

## LOD
- S: grid + F silhouette, no text. M: `det =` pill (warp) or H/E/OD vectors (projection, no axis titles). L: î/ĵ, eigen `×λ` pills, OD_R/OD_G titles + cH/cE pills; render L in a box >= 600 px.

## Exported Parts & Readouts
- `parts`: `grid`, `unitArea`, `iHat`, `jHat`, `glyphF`, `eigen1`, `detBadge`
- `readouts`: `{ mode, u, m11, m12, m21, m22, det, flipped, eigen, cH, cE }`
