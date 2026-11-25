# Statistics Domain Visual Stress-Test — Build Notes

Scope: three rung-3 custom slots (`Ink.slot`) built and verified strictly inside `gemini-v1/neon-tests/stats/` using isolated env `TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats`.

## Deliverables & Exact Build Commands / Outputs

### 1. `bayes-square` (`one-driver`, prevalence `p: 0.02 -> 0.30`, `sens = 0.90`, `spec = 0.85`)
Files:
- `bayes-square.slot.js`, `bayes-square.json`
- `bayes-square-rose.png`, `bayes-square-night.png`, `bayes-square-sheet-rose.png`, `bayes-square-page.html`

Commands & verified CLI outputs:
```bash
TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/bayes-square.json --format still --pal rose --out gemini-v1/neon-tests/stats/bayes-square-rose.png
# OK   bayes-square still gemini-v1/neon-tests/stats/bayes-square-rose.png | hero ok | numbers 3/3 | 2.4 s

TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/bayes-square.json --format still --pal night --out gemini-v1/neon-tests/stats/bayes-square-night.png
# OK   bayes-square still gemini-v1/neon-tests/stats/bayes-square-night.png | hero ok | numbers 3/3 | 2.5 s

TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/bayes-square.json --format page --pal rose --out gemini-v1/neon-tests/stats/bayes-square-page.html
# OK   bayes-square page gemini-v1/neon-tests/stats/bayes-square-page.html | hero ok | numbers 3/3 | 2.4 s
```
6-frame timed contact sheet (`fig.html?scene=bayes-square&comp=timed&target=still&look=plate&pal=rose&n=6`):
- `SHEET bayes-square -> gemini-v1/neon-tests/stats/bayes-square-sheet-rose.png (1920x1080)`

Visual inspection notes:
- Verified `bayes-square-rose.png`, `bayes-square-night.png`, and `bayes-square-sheet-rose.png` via `read_file`.
- Exact proportional areas (`TP` `tone4`, `FP` `tone2`, `FN` `tone1` + `hatch`, `TN` `hatch`), conditioned posterior bar (`tone3` vs `tone2`), `c4` prevalence divider wall, and hero `PPV` (`10.9% -> 53.3% -> 72.0%`) render cleanly with zero overlaps, zero clipping, and strong contrast in both `rose` and `night`.

---

### 2. `threshold-roc` (`one-driver`, threshold `tau: 0.0 -> 1.8`, `muNeg = 0.0`, `muPos = 1.5`, `sd = 0.85`)
Files:
- `threshold-roc.slot.js`, `threshold-roc.json`
- `threshold-roc-rose.png`, `threshold-roc-night.png`, `threshold-roc-sheet-rose.png`, `threshold-roc-page.html`

Commands & verified CLI outputs:
```bash
TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/threshold-roc.json --format still --pal rose --out gemini-v1/neon-tests/stats/threshold-roc-rose.png
# OK   threshold-roc still gemini-v1/neon-tests/stats/threshold-roc-rose.png | hero ok | numbers 3/3 | 2.1 s

TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/threshold-roc.json --format still --pal night --out gemini-v1/neon-tests/stats/threshold-roc-night.png
# OK   threshold-roc still gemini-v1/neon-tests/stats/threshold-roc-night.png | hero ok | numbers 3/3 | 2.0 s

TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/threshold-roc.json --format page --pal rose --out gemini-v1/neon-tests/stats/threshold-roc-page.html
# OK   threshold-roc page gemini-v1/neon-tests/stats/threshold-roc-page.html | hero ok | numbers 3/3 | 3.6 s
```
6-frame timed contact sheet (`fig.html?scene=threshold-roc&comp=timed&target=still&look=plate&pal=rose&n=6`):
- `SHEET threshold-roc -> gemini-v1/neon-tests/stats/threshold-roc-sheet-rose.png (1920x1080)`

Visual inspection notes:
- Verified `threshold-roc-rose.png`, `threshold-roc-night.png`, and `threshold-roc-sheet-rose.png` via `read_file`.
- Overlapping negative/positive felt distributions (`c2`/`c1`), shaded right-tails (`FPR` `tone2`, `TPR` `tone3`), curved dashed `c4` causal tether, `tone1` AUC shading, active `c3` ROC arc, and synced cursor dot (`TPR 96.1% -> 76.0% -> 36.2%`, `FPR 50.0% -> 14.5% -> 1.7%`, `AUC 0.89`) all stay crisp and overlap-free in both static triptych and timed hero+read layouts.

---

### 3. `least-squares` (`break-it`, outlier pull `pull: 0.0 -> 4.5`, 6 concrete scatter points, `breakSse = 3.0`)
Files:
- `least-squares.slot.js`, `least-squares.json`
- `least-squares-rose.png`, `least-squares-night.png`, `least-squares-sheet-rose.png`, `least-squares-page.html`

Commands & verified CLI outputs:
```bash
TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/least-squares.json --format still --pal rose --out gemini-v1/neon-tests/stats/least-squares-rose.png
# OK   least-squares still gemini-v1/neon-tests/stats/least-squares-rose.png | hero ok | numbers 3/3 | 2.0 s

TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/least-squares.json --format still --pal night --out gemini-v1/neon-tests/stats/least-squares-night.png
# OK   least-squares still gemini-v1/neon-tests/stats/least-squares-night.png | hero ok | numbers 3/3 | 1.9 s

TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-stats INKPRESS_LIBRARY=/tmp/ink-lib-stats \
  ./bin/ink build gemini-v1/neon-tests/stats/least-squares.json --format page --pal rose --out gemini-v1/neon-tests/stats/least-squares-page.html
# OK   least-squares page gemini-v1/neon-tests/stats/least-squares-page.html | hero ok | numbers 3/3 | 1.6 s
```
6-frame timed contact sheet (`fig.html?scene=least-squares&comp=timed&target=still&look=plate&pal=rose&n=6`):
- `SHEET least-squares -> gemini-v1/neon-tests/stats/least-squares-sheet-rose.png (1920x1080)`

Visual inspection notes:
- Verified `least-squares-rose.png`, `least-squares-night.png`, and `least-squares-sheet-rose.png` via `read_file`.
- Literal squared residual boxes (`tone2`..`tone4`) sit along every vertical residual tether; `pull: 2.3 -> 4.5` flips `broken = true`, swaps `c1 -> c2` via `state.role === 'b'`, triggers the `break-it` hatched panel and `BROKEN` highlighter tag, and drives `SSE 2.84 -> 10.21`, `b 0.35 -> 0.04`, `R2 0.44 -> 0.00`.

---

## Inkpress API Friction & Missing Statistics Primitives Discovered

1. **`tools/chrome.mjs` CDP deadlock on headless Chrome startup/session**:
   - During the first rebuild of `bayes-square`, an upstream Chrome instance launched by `tools/chrome.mjs` hung for 10+ minutes without timing out until killed externally (yielding `ERR CDP WebSocket closed unexpectedly` at `tools/chrome.mjs:192`). Adding an explicit per-command wall-clock timeout / CDP command timeout in `tools/chrome.mjs` would prevent stalled headless Chrome processes from blocking builds indefinitely.
2. **`patterns/one-driver.js` static `readoutLabel` width collision**:
   - In `one-driver` static triptych mode (`patterns/one-driver.js:66`), `rLabel` is anchored at `x = mIn` (`128 px`) with `size: 72`, while the first panel's readout number is centered at `cx[0] = 393 px`. A 5-char number like `"10.9%"` (`190 px` wide) starts at `x = 298 px`, leaving only `170 px` of horizontal clearance for `readoutLabel`. Using standard conditional probability notation `P(D\mid +)` (`290 px` wide at `72 px`) failed `textOverlap` by `77 px` in static mode (while passing `page` timed mode cleanly). Workaround: shortened `readoutLabel` to `\mathrm{PPV}` (`~140 px`). Automatically scaling down or shifting `rLabel` in `one-driver` static mode would allow full conditional notation (`P(D\mid +)`).
3. **No built-in CLI `--format sheet` for custom slots**:
   - `bin/ink build` supports `still|html|slide|page|video`, while `fig.html` already supports 6-frame timed filmstrips (`?n=6&comp=timed`) and `bin/ink lesson --format still` writes `sheet.png`. Generating a 6-frame timed contact sheet for a standalone figure spec currently requires driving `fig.html?n=6` via `tools/chrome.mjs` directly.
4. **Missing Statistics primitives in the core kit**:
   - **No normal CDF / `erfc` / quantile helper in `engine/`**: `forms/dist.js` keeps its own private Abramowitz & Stegun `erfc` helper rather than exposing `Ink.stats.normCdf` / `Ink.stats.normPdf`, forcing `threshold-roc.slot.js` to duplicate it.
   - **No proportional area-grid / mosaic (`mosaic` / `eikosogram`) primitive**: Bayes conditional area diagrams and contingency tables require manual rectangle subdivision, dual-axis split lines, and conditioned-strip wiring.
   - **No coupled dual-pane / causal-tether coordinate helper**: `S.axes` draws a single coordinate frame and forces tick labels at fixed offsets (`+34` / `-18` / `+78`), which is too wide for compact `530x514` static triptych sub-panes; synchronized two-pane statistical views (score distributions <-> ROC, residual plot <-> QQ plot) need lightweight compact axes and a built-in curve-to-point tether helper.
   - **No equal-aspect data-to-pixel square helper for geometric residual proofs**: literal squared residual boxes (`e_i^2`) require matching screen side lengths to vertical data errors while clamping left/right orientation inside the plot bounds.
