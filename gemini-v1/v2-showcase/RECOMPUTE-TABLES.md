# Inkpress V2 — Recompute Verification Tables & Render Targets

## Render Queries (For Centralized Serial Chromium Renderer & Opus 5.5 High Review)
- Golden Sheets (`1920x1080`, `grid` = 3 LODs side-by-side, `mute` = LOD `l` with all text hidden):
  - `gemini-v1/v2-showcase/golden-sheet.html?comp=<id>&pal=rose&mode=grid&ui=0`
  - `gemini-v1/v2-showcase/golden-sheet.html?comp=<id>&pal=night&mode=grid&ui=0`
  - `gemini-v1/v2-showcase/golden-sheet.html?comp=<id>&pal=rose&mode=mute&ui=0`
  - Extra state golden mute shots:
    - `gemini-v1/v2-showcase/golden-sheet.html?comp=convWindow&pal=rose&mode=mute&state=done&ui=0`
    - `gemini-v1/v2-showcase/golden-sheet.html?comp=basisWarp&pal=rose&mode=mute&state=flip&ui=0`
  - `<id>` in: `rocLinked`, `bayesPopulation`, `convWindow`, `tissueSpecimen`, `basisWarp`, `attentionGeometry`, `toggleSwitch`, `phasePortrait`
- Cross-Domain Showcases (6-frame contact sheets + `rose` & `night` keyframes + Showcase B/C `maps` keyframes at `t=26.5s`):
  - Showcase A (`dur=36`, `keyT=22.0`): `gemini-v1/v2-showcase/showcase-a-screening.html?pal=rose|night&t=<sec>&ui=0`
  - Showcase B (`dur=30`, `keyT=18.0`, `mapsT=26.5`): `gemini-v1/v2-showcase/showcase-b-pathology.html?pal=rose|night&t=<sec>&ui=0`
  - Showcase C (`dur=30`, `keyT=18.5`, `mapsT=26.5`): `gemini-v1/v2-showcase/showcase-c-conv-reuse.html?pal=rose|night&t=<sec>&ui=0`

---

## Flagship Asset Recompute Tables

### 1. `rocLinked`
| Readout | Formula / Source | Default Value (`muNeg=0, muPos=1.5, sd=0.85, tau=0.9`) | Where Drawn |
|---|---|---:|---|
| `auc` | `Phi((muPos - muNeg) / (sd * sqrt(2)))` | `0.89` (`0.8940`) | Lower-right ROC plot (single print) |
| `fpr` | `1 - Phi((tau - muNeg) / sd)` | `0.14` (`0.1448`) | Orthogonal vertical drop onto FPR axis (`c2`) |
| `tpr` | `1 - Phi((tau - muPos) / sd)` | `0.76` (`0.7599`) | Orthogonal horizontal drop onto TPR axis (`c1`) |
| `tau` | Threshold blade x-coordinate | `0.90` | `c4` vertical blade on shared score `axisPro` |

### 2. `bayesPopulation`
| Readout | Source Counts (`N=1000`, `sens=0.90, spec=0.85`) | `p=0.02` | `p=0.30` | Where Drawn |
|---|---|---:|---:|---|
| `nTP` / `nSick` | `round(p * 1000 * sens)` / `round(p * 1000)` | `18 / 20` | `270 / 300` | Right sick column dots + flat `c1` `loupe` |
| `nFP` / `nWell` | `round((1-p)*1000*(1-spec))` | `147 / 980` | `105 / 700` | Well column positive (`c2`) dots + LOD-`l` `loupe` grid |
| `nPos` | `nTP + nFP` | `165` | `375` | Unified `c3` L-shaped contour (`TP U FP`) |
| `ppvPct` | `100 * nTP / (nTP + nFP)` (exact integer ratio) | `10.9%` (`10.909%`) | `72.0%` | Dedicated `condBar` below square (`18/165`) + Showcase hero |

### 3. `convWindow`
| State (`at`) | 3x3 Patch (`DIGIT7` / `12x12` tissue H) | Kernel (`sobelX`) | Elementwise Products (`3x3`) | `sum` | Where Drawn |
|---|---|---|---:|---:|---|
| `start` (`0`) | `[0,1,1; 0,0,0; 0,0,0]` | `[-1,0,1; -2,0,2; -1,0,1]` | `[0,0,+1; 0,0,0; 0,0,0]` | `+1` | Input window -> products -> outer gutter leader -> `map(0,0)` |
| `mid` (`2`) | `[1,1,1; 0,0,1; 0,1,1]` | `[-1,0,1; -2,0,2; -1,0,1]` | `[-1,0,+1; 0,0,+2; 0,0,+1]` | `+3` | Input window -> products -> outer gutter leader -> `map(0,2)` |
| `at=4` | `[1,1,0; 1,1,0; 1,0,0]` | `[-1,0,1; -2,0,2; -1,0,1]` | `[-1,0,0; -2,0,0; -1,0,0]` | `-4` | Right edge of `7` (`c2` tone4) |
| `done` (`24`) | Complete `5x5` signed edge map | `[-1,0,1; -2,0,2; -1,0,1]` | Last cell `(4,4)` | `0` | Full `5x5` output map (`showAllMap: true`) |

### 4. `tissueSpecimen`
| Readout | Source Geometry | Default (`radiusUm=105, seed=7`) | Where Drawn |
|---|---|---:|---|
| `nT` | Lymphocytes inside niche radius `rNorm` (with `1.5*r` ring exclusion) | LOD-invariant count (`CANON_SIZE=520`) | Niche `1/d` edges + bottom `pips` + `T=...` |
| `scaleBar` | Physical calibration (`spanUm / sqSize`) | `50 um` or `25 um` | Outside bottom-left of specimen |
| `hGrid`, `eGrid` | Sub-sampled polygon/circle crypt nuclei & stroma H/E | `[0..1]` `48x48` rasters | Exported via `Ink.comp.tissueChannels()` + `findNucleusCrop(ch, 12)` |

### 5. `basisWarp`
| State | Matrix `[[m11, m12], [m21, m22]]` | `det(M)` | `flipped` | Where Drawn |
|---|---|---:|---|---|
| `identity` | `[[1,0],[0,1]]` | `1.000` | `false` | Unit square `c1` tone2, upright y-up `F` |
| default (`base`) | `[[1.35,0.45],[0.15,1.05]]` | `1.350` | `false` | Warped grid + `i-hat`/`j-hat` + eigen `lambda` (`x1.5`, `x0.9`) |
| `shear` | `[[1.2,0.65],[0.1,1.0]]` | `1.135` | `false` | Sheared parallelogram + upright `F` |
| `flip` | `[[-1.1,0.3],[0.25,0.95]]` | `-1.120` | `true` | `c2` **hatch** unit square + **mirrored `F` glyph** |
| `projection` | Beer-Lambert `H=[0.65,0.70], E=[0.07,0.99]` | `0.5945` | `false` | `OD_R`, `OD_G`, `H`, `E` parallelogram -> `[cH, cE]` |

### 6. `attentionGeometry` (`q=[1.2, 0.4]`)
| Token | `raw = K.q` | `scaled = raw / sqrt(2)` | `exp(scaled)` | `w = exp / Z` | `w_i * v_i` -> Tip-to-Tail `y` |
|---|---:|---:|---:|---:|---|
| `1` | `1.28` | `0.905` (`0.91`) | `2.472` (`2.47`) | `0.511` (`0.51`) | `(+0.460, +0.051)` |
| `2` | `0.80` | `0.566` (`0.57`) | `1.761` (`1.76`) | `0.364` (`0.36`) | `(-0.146, +0.291)` |
| `3` | `-0.72` | `-0.509` (`-0.51`) | `0.601` (`0.60`) | `0.124` (`0.12`) | `(+0.025, -0.075)` |
| **Total `y`** | — | **Single-baseline ladder `raw -> ÷√2 -> exp -> w`** | `Z = 4.834` | `sum = 1.00` (`c1` weights) | **`y = (0.340, 0.275)` -> `(0.34, 0.27)`** (`< 0.5 px` error, `c3` only `y`) |

### 7. `toggleSwitch` (`b0=0.2, a1=5.2, a2=2.2, n=3`)
| State | `u` (IPTG) | `dir` | Active Branch | `tetR` | `lacI` | Fold Points |
|---|---:|---|---|---:|---:|---|
| `low` | `1.0` | `'up'` | `low` (LacI bound, upper arm solid `LacI -\| TetR`) | `~0.31` | `~5.25` | `foldDown = (0.284, 1.99)` |
| `jumped` | `1.9` | `'up'` | `high` (TetR active, upper branch smooth to `u=2.20`) | `~2.38` | `~0.56` | `foldUp = (1.722, 0.645)` |
| `hysteresisHigh` | `1.0` | `'down'` | `high` (remembers!) | `~2.34` | `~0.58` | Different state at same `u = 1.0`! |

### 8. `phasePortrait` (FitzHugh-Nagumo `a=0.7, b=0.8, tau=12.5`)
| State | `I` | Exact Fixed Point `(v*, w*)` | `tr(J)` | Glyph | Behavior |
|---|---:|---|---|---|
| `rest` | `0.12` | `(-1.124, -0.531)` | `< 0` | Solid disc (`stable`) | Decays to rest (with `I=0` ghost cubic reference) |
| `bifurcation` | `0.34` | `(-0.962, -0.328)` | `> 0` | Open ring (`unstable`) | Hopf threshold crossed (`I_c ~ 0.331`) |
| `spiking` | `0.55` | `(-0.746, -0.058)` | `> 0` | Open ring (`unstable`) | Relaxation limit cycle + `v(t)` spike train |

---

## Showcase Cue Lists

### Showcase A (`showcase-a-screening.html`)
1. `['appear', 'roc', { at: 0.2, how: 'draw', dur: 0.6 }]`
2. `['appear', 'bayes', { at: 0.4, how: 'draw', dur: 0.6 }]`
3. `['travel', 'roc.tp', 'bayes.tp', { at: 9.2, dur: 1.2, carry: { from: 'bayes.readouts.nTP', dec: 0 }, c: 'c1', trail: 3 }]`
4. `['travel', 'roc.fp', 'bayes.fp', { at: 10.6, dur: 1.2, carry: { from: 'bayes.readouts.nFP', dec: 0 }, c: 'c2', trail: 3 }]`
5. `['spotlight', 'bayes.loupe', { at: 12.6, dur: 0.6, until: 17.6 }]`
6. `['mark', 'ppvHero', 'circle', { at: 21.8, dur: 0.5, until: 25.0 }]`
7. `['mark', 'ppvHero', 'circle', { at: 32.0, dur: 0.5, until: 35.2 }]`
8. `['annotate', 'bayes.condBar', 'POSITIVES ONLY', { at: 32.4, dur: 0.6, side: 'bottom', until: 35.6 }]`

### Showcase B (`showcase-b-pathology.html`)
1. `['travel', 'probe', 'cuvette', { at: 4.5, dur: 1.1, carry: { from: 'odMean', dec: 2, prefix: 'OD ' }, c: 'c3', trail: 3 }]`
2. `['travel', 'cuvette', 'proj', { at: 9.2, dur: 1.1, carry: 'H,E', c: 'c4', trail: 3 }]`
3. `['spotlight', 'hMap', { at: 20.5, dur: 0.6, until: 24.5 }]`
4. `['mark', 'eMap', 'box', { at: 25.4, dur: 0.5, until: 29.5 }]`

### Showcase C (`showcase-c-conv-reuse.html`)
1. `['travel', 'conv.sum', 'conv.map.cell', { at: 6.2, dur: 0.9, carry: <live conv.readouts.sum fn>, c: 'c3', trail: 3 }]`
2. `['morph', 'conv.input', 'tissueH', { at: 13.0, dur: 3.0, match: 'grid' }]`
3. `['spotlight', 'conv.window', { at: 24.4, dur: 0.6, until: 28.5 }]`
4. `['annotate', 'conv.map.cell', 'NUCLEUS EDGE', { at: 24.8, dur: 0.6, side: 'bottom', until: 29.2 }]`
