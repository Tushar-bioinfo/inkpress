# tissueSpecimen (`bio`)
Teaches H&E histology of colon crypts (purple H nuclei, pink E cytoplasm, white lumen) and, optionally, the immune niche around a vessel: rulers outside, an INSIDE NICHE composition panel.
## Parameters & Defaults
- `radiusUm` `105`, `maxUm` `120`, `stain` `'he'` (`'he'|'dab'|'fluo'`), `seed` `7`, `unit` `'µm'`, `scaleUm` `50`, `card` `true`
- `parts` `['specimen','niche','network','scale','pips','annotations']`; switches `niche`, `pips`, `showNetwork`, `showScale`, `showAnnotations` remove one each
- `labels` `{tcell, mac, fibro, epi, lumen, goblet, nucleus, lymph, rbc, slide, niche, radius}` rename every text
## Named States
- `tight` (`45`), `mid` (`75`), `wide` (`105`), `histo` (pure H&E slide, no niche overlays)
## LOD
- S: silhouette + ring + pips, no text. M: specimen + scale + count line. L: niche (rulers + composition panel) or slide (key + scale).
## Exported Parts & Readouts
- `parts`: `specimen`, `patch`, `epithelium`, `nucleus`, `lumen`, `spotLumen|spotCyto|spotNucleus`, `crypt-1..3`, `nicheRing`, `dimRadius`, `scaleBar`, `pips`, `vessel`
- `readouts`: `{ radiusUm, unit, nT, nMac, nFibro, nEpithelial, nTotal, hGrid, eGrid, spots }`; `nT` is the same at every LOD
- Helpers: `tissueChannels({seed, gridSize})`, `tissueFrame(box, {lod, niche})`, `drawRasterMap(S, box, grid, c)`, `findNucleusCrop(ch, 12)`
