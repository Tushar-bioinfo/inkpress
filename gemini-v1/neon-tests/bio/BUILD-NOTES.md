# Computational Biology / Pathology Stress-Test — Build Notes

Workspace scope: `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/bio/` (zero tracked files, `tools/`, `engine/`, `dist/`, or `~/.inkpress/` modified).

All `bin/ink` and headless Chrome commands ran with:
```bash
TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-bio INKPRESS_LIBRARY=/tmp/ink-lib-bio
```

## 1. Deliverables & Exact Commands Run

### A. Beer–Lambert H&E Stain Deconvolution Film (`he-unmix-film.js`)
- Spec: v8 `Ink.lesson` with 5 beats (`wide`, `meet`, `stage` + `calc`, `dive` + `calc`, `hero` + `knob`), `ops` (`matvec` + `map/relu`), 1 live knob (`odR` bound to `od[0]`), `rowTex`/`colTex`, closing `q` on final beat.
- Commands:
  ```bash
  node bin/ink lesson lint gemini-v1/neon-tests/bio/he-unmix-film.js
  # -> OK he-unmix (0 errors, 0 warnings)

  timeout 40s node bin/ink lesson build gemini-v1/neon-tests/bio/he-unmix-film.js --format still --pal rose  --out gemini-v1/neon-tests/bio/he-unmix-still-rose
  # -> OK   he-unmix still gemini-v1/neon-tests/bio/he-unmix-still-rose (5 beats + sheet.png)

  timeout 40s node bin/ink lesson build gemini-v1/neon-tests/bio/he-unmix-film.js --format still --pal night --out gemini-v1/neon-tests/bio/he-unmix-still-night
  # -> OK   he-unmix still gemini-v1/neon-tests/bio/he-unmix-still-night (5 beats + sheet.png)

  timeout 40s node bin/ink lesson build gemini-v1/neon-tests/bio/he-unmix-film.js --format page  --pal rose  --out gemini-v1/neon-tests/bio/he-unmix-page
  # -> OK   he-unmix page gemini-v1/neon-tests/bio/he-unmix-page/he-unmix.html
  ```

### B. Bistable Genetic Toggle Switch (`gene-circuit.slot.js` + `gene-circuit.json`)
- Spec: Custom slot under `pattern: "break-it"` sweeping external inducer `u` (`0 -> 1.5`) past the saddle-node fold (`u_c ≈ 0.60`), with pointed activation arrows (`c1`/`c3`), thick perpendicular blunt-T repression bars (`c2`), outer expression halftone rings (`tone2`/`tone4`), live `S.val` readouts (`exprA`, `exprB`), and steady-state hysteresis curve.
- Commands:
  ```bash
  timeout 40s node bin/ink build gemini-v1/neon-tests/bio/gene-circuit.json --format still --pal rose  --out gemini-v1/neon-tests/bio/gene-circuit-rose.png
  # -> OK   gene-circuit still gemini-v1/neon-tests/bio/gene-circuit-rose.png | hero ok | numbers 2/2 | 3.6 s

  timeout 40s node bin/ink build gemini-v1/neon-tests/bio/gene-circuit.json --format still --pal night --out gemini-v1/neon-tests/bio/gene-circuit-night.png
  # -> OK   gene-circuit still gemini-v1/neon-tests/bio/gene-circuit-night.png | hero ok | numbers 2/2 | 1.7 s

  timeout 40s node bin/ink build gemini-v1/neon-tests/bio/gene-circuit.json --format page  --pal rose  --out gemini-v1/neon-tests/bio/gene-circuit-page.html
  # -> OK   gene-circuit page gemini-v1/neon-tests/bio/gene-circuit-page.html | hero ok | numbers 2/2 | 2.3 s
  ```
- Timed 6-frame contact sheet (`gene-circuit-sheet-rose.png`, `1920x1080`): rendered via `fig.html?scene=gene-circuit&look=plate&pal=rose&comp=timed&target=still&n=6&dir=file:///tmp/ink-state-bio/...` using `cli/kit.mjs` (`writeFigScript`) + `tools/chrome.mjs` (`withBrowser`).

### C. Spatial Transcriptomics Cell-Neighborhood Graph (`spatial-niche.slot.js` + `spatial-niche.json`)
- Spec: Custom slot under `pattern: "one-driver"` sweeping neighborhood radius `r` (`35 -> 105 µm`) around a focal tumor cell; deterministic 18-cell tissue ROI using `true:he.*` (eosin cytoplasm, haematoxylin nuclei, spindle stromal fibroblasts) and `true:fluo.*` (GFP+ CD8+ T-cells with DAPI nuclei, RFP tumor rims, far-red focal marker) inside `S.g({ reg: true })`, adjacency edges (`c3` immune, `c1` tumor/stroma, dashed `mute` local niche edges), `k` neighbor count via `S.val`, and enriched T-cell count `N_T` hero readout.
- Commands:
  ```bash
  node bin/ink build gemini-v1/neon-tests/bio/spatial-niche.json --format still --pal rose  --out gemini-v1/neon-tests/bio/spatial-niche-rose.png
  # -> OK   spatial-niche still gemini-v1/neon-tests/bio/spatial-niche-rose.png | hero ok | numbers 2/2 | 3.0 s

  timeout 40s node bin/ink build gemini-v1/neon-tests/bio/spatial-niche.json --format still --pal night --out gemini-v1/neon-tests/bio/spatial-niche-night.png
  # -> OK   spatial-niche still gemini-v1/neon-tests/bio/spatial-niche-night.png | hero ok | numbers 2/2 | 3.0 s

  node bin/ink build gemini-v1/neon-tests/bio/spatial-niche.json --format page  --pal rose  --out gemini-v1/neon-tests/bio/spatial-niche-page.html
  # -> OK   spatial-niche page gemini-v1/neon-tests/bio/spatial-niche-page.html | hero ok | numbers 2/2 | 2.6 s
  ```
- Timed 6-frame contact sheet (`spatial-niche-sheet-rose.png`, `1920x1080`): rendered via `fig.html?scene=spatial-niche&look=plate&pal=rose&comp=timed&target=still&n=6&dir=file:///tmp/ink-state-bio/...`.

## 2. Visual Inspection Summary

All 8 rendered sheets/stills were visually inspected with `read_file`:
- `he-unmix-still-rose/sheet.png` & `he-unmix-still-night/sheet.png`: all 5 beats render cleanly with zero overlaps, legible math/numbers, and strong contrast in both palettes.
- `gene-circuit-rose.png`, `gene-circuit-night.png`, `gene-circuit-sheet-rose.png`: toggle-switch circuit, blunt-T repression bars, expression halftone rings, and saddle-node jump curve read clearly across static and timed layouts with strong `night` contrast.
- `spatial-niche-rose.png`, `spatial-niche-night.png`, `spatial-niche-sheet-rose.png`: nuclei/membranes, swept `c4` dashed radius ring, `c3` enriched T-cell edges, and readouts (`k = 0 -> 4 -> 14`, `N_T = 0 -> 1 -> 5`) are crisp with zero clipping or contrast loss in both `rose` and `night`.

## 3. Observed Inkpress Bugs, Friction & Computational Biology API Gaps

1. **Upstream `tools/chrome.mjs` deadlock**: During the first batched build run, headless Chrome hung for 10+ minutes on `spatial-niche-night.png` until externally killed (`ERR CDP WebSocket closed unexpectedly`). Wrapping each individual Chrome invocation in `timeout 40s` with retry resolved the hang and completed every build in `1.7–3.6 s`.
2. **`ABLOCK.net` crashes on `ops`-only v8 lessons (uncaught by `lesson lint`)**: Setting `icon: 'net'` in `arch.blocks` passed `bin/ink lesson lint` (`OK he-unmix`), then crashed at runtime in Chrome with `TypeError: Cannot read properties of undefined (reading 'reduce') at Object.flat at net at archDraw` because `engine/lesson.js` line 2210 reads `ctx.V[ctx.lay.W]` and `ctx.V[ctx.lay.x]` instead of checking `ctx.lay` or falling back to `ops`. Workaround: switched block icon to `'sum'` (and `'curve'` for the clamp block).
3. **Hardcoded `"NET / ..."` breadcrumb prefix in `engine/lesson.js`**: Every inner beat of `he-unmix-film.js` renders `NET / UNMIX`, `NET / CLAMP`, `NET / STAINS` because the root breadcrumb is hardcoded for neural networks rather than configurable per lesson/arch for non-ML scientific domains.
4. **Missing math primitives in `engine/lmath.js` for bio/physics**: `lmath.ops` lacks `log10`/`log` (preventing live Beer–Lambert $-\log_{10}(I/I_0)$ conversion from raw RGB pixel intensities) and `inv`/`pinv` (preventing live inversion of the H&E stain basis matrix $M$). Lessons must start from pre-converted optical density `od` and pre-inverted `U`.
5. **No named per-row/per-column tensor labels in `engine/lesson.js`**: `rowTex` and `colTex` only support `#` 1-based numeric substitution (`o.rowTex.replace('#', i + 1)`), forcing pathology channels and stains to be labeled `ch_1..ch_3` and `s_1, s_2` instead of biological names `R, G, B` and `H, E`.
6. **No blunt-T repression cap in `S.arrow`**: `S.arrow` supports pointed chevron and filled triangular heads (`head: 'fill'`) but has no blunt-T (`--|`) inhibition head required for gene regulatory circuits and signaling pathways; had to compute curve endpoint tangents and draw perpendicular `S.line` caps manually.
7. **`S.axes` rightmost `xt` tick clips panel bounds (`textCut`)**: `S.axes` centers the last x-tick directly on `x + w` with no margin guard. An initial right margin of `28 px` failed `gene-circuit` with `textCut: "1.5" [667,673,71,31] is cut by its panel by 8 px`; increasing right margin to `50 px` (`axW = box.w - 132`) fixed all three formats.
8. **No first-class CLI flag for timed slot contact sheets**: `bin/ink build --format still` renders `comp=static` (and `--comp timed` outputs only the final frame). Producing 6-frame `*-sheet-rose.png` filmstrips required invoking `fig.html?comp=timed&n=6&dir=...` directly through `cli/kit.mjs` + `tools/chrome.mjs`.
9. **Asymmetry between `patterns/one-driver.js` and `patterns/break-it.js` timed dials**: `one-driver` prints the live driver value under the timed dial (`35µm`, `92µm`, `105µm`), whereas `break-it` omits the driver readout beneath the dial in `timed` mode (visible in `gene-circuit-sheet-rose.png`).
10. **Fixed-background `true:*` specimen tokens vs adaptive `c1..c4` palette tokens**: `true:he.glass` (`#FBF4F6`) and `true:fluo.dark` (`#08080F`) stay fixed across `rose` and `night`, while `c1..c4` invert luminance between palettes. Drawing `c1..c4` graph edges on a fixed `true:he.glass` background reduces contrast for `night` `c3` (`#FFD23F`), and `true:fluo.dark` reduces contrast for `rose` `c4` (`#4E3A9E`). Rendering `true:he.*`/`true:fluo.*` cells directly over the palette-adaptive `paper2` substrate maintained high contrast in both palettes.
