# toggleSwitch (`bio`)
Teaches genetic bistability and hysteresis: a circuit band of two cassettes with blunt repression arms and an inducer, an S-curve with a washed bistable band, and a phase-plane inset.
## Parameters & Defaults
- `u` `1.0` (inducer, `0..2.2`; folds `0.28`, `1.72`), `dir` `'up'` (`'up'|'down'` sweep memory), `showPhaseInset` `true`, `card` `true`
- `genes` `['lacI','tetR']`, `proteins` (default: genes capitalised), `inducerLabel` `'IPTG'`, `driverSym` `'u'`
- `parts` `['circuit','bifurcation','phaseInset']`
## Named States
- `low` (`u 1.0, up`), `jumped` (`u 1.9, up`), `hysteresisHigh` (`u 1.0, down`), `resetLow` (`u 0.15, down`)
## LOD
- S: S-curve silhouette + state pip, no text. M: circuit + unlabeled S-curve + `u =` tag. L: circuit, titled S-curve, phasePortrait toggle inset.
## Exported Parts & Readouts
- `parts`: `inducers`, `dnaA`, `dnaB`, `repressorA`, `repressorB`, `repression`, `bifurcation`, `stateDot`, `phaseInset`
- `readouts`: `{ u, dir, branch, tetR, lacI, lacIBound, tetRBound, foldUp, foldDown, highMaxU }`
