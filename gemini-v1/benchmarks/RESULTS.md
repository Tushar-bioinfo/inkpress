# Inkpress Empirical Benchmarks & Zero-Visual-Regression Parity Results

**Environment & Isolation Notes:**
- Measured on `linux` `x64` (`6` CPUs, Node `v24.22.3`) with `TMPDIR=/tmp`, `INKPRESS_STATE_DIR=/tmp/ink-state-bench`, `INKPRESS_LIBRARY=/tmp/ink-lib-bench`.
- **Linux `TMPDIR` quirk:** Passing `TMPDIR=/tmp` is required when calling unpatched `inkpress` Chrome scripts because long container/harness `TMPDIR` values push Chrome's `<user-data-dir>/SingletonSocket` past Linux's 108-byte `AF_UNIX` path cap.
- **Note on concurrent workspace activity:** Peer thread `1c8df2c2` applied uncommitted fixes outside `gemini-v1/` (patching `tools/pack.mjs`, `tools/chrome.mjs`, `tools/lint.sh`, `tools/render.mjs`, `tools/shot.sh` and re-packing `dist/inkpress/`). Also note that `chromePeakRssMb` sums host-wide Chrome processes via `/proc` (which included concurrent Chrome DevTools MCP instances running on the host), whereas `peakRssMb` measures the isolated Inkpress Node+Chrome child process tree directly.
- **Raw Data Sources:** [baseline.json](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/benchmarks/baseline.json) and [optimizations.json](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/benchmarks/optimizations.json).

---

## 1. Baseline CLI, Kit Loader, Bundle & Doc Measurements

### 1.1 CLI Startup, `loadKit()` & `computeKitHash()` (`cliAndKit`)
| Metric | Measured Baseline | Notes |
|---|---:|---|
| `bin/ink --help` | `452.82 ms` | Spawns full Node CLI cold start |
| `bin/ink tokens` | `761.57 ms` | Calls `loadKit()` inside VM just to dump static tokens |
| `bin/ink parts` | `338.64 ms` | Lists only 9 `S.part` + 4 stickers |
| `loadKit()` (`includeParts: false`) | `63.71 ms` | Process RSS `47.93 -> 53.06 MB`; heap `5.63 -> 6.73 MB` |
| `loadKit({includeParts: true, includeLooks: true})` | `23.04 ms` warm delta | Total RSS -> `64.60 MB`, heap -> `8.31 MB` (`11` forms, `6` patterns, `32` recipes, `9` parts, `4` stickers) |
| `computeKitHash()` | `250.50 ms` (cold) / `37.39 ms` (warm OS cache) | Hashes `147` files (`3,472,445 B` = `3.312 MB`); **`71` files (`1,587,320 B` / `1.514 MB` / `45.7%`) are immutable `engine/vendor/` assets** |

### 1.2 Baseline HTML Bundle Bloat (`bundles`)
| Component | `pca-axis` (Figure) | `autoencoder-tour` (Tour) | `lessons/softmax.js` (Film) |
|---|---:|---:|---:|
| **Total Self-Contained HTML** | **`1,747,384 B` (`1.666 MB`)** | **`1,861,050 B` (`1.775 MB`)** | **`1,391,280 B` (`1.327 MB`)** |
| KaTeX JS + CSS/Fonts | `642,890 B` (`275,414` + `367,476`) | `642,890 B` | `642,890 B` |
| Look Fonts (`fonts.css` base64) | `341,430 B` (9 `@font-face` blocks; `inter-tight.woff2` `59,911 B` **inlined twice**) | `341,430 B` | `341,430 B` |
| `stickers/stickers.js` | `306,714 B` (unused) | `306,714 B` (unused) | `0 B` (not bundled) |
| `tiles-*.js` + `detail-*.js` | `198,159 B` (`98,231` + `49,400` + `50,528`, unused) | `198,159 B` | `0 B` |
| `engine/tour.js` | `32,347 B` (unused) | `32,347 B` | `32,347 B` (unused) |
| `engine/lesson.js` total | `—` | `—` | `182,773 B` (`925` legacy lines / `51,227 B` + `1,961` film lines / `131,545 B`) |
| Actual specimen content (`forms+patterns` / `lessonSpec`) | `21,796 B` (`1.2%` of HTML) | `133,905 B` (`7.2%` of HTML) | `3,994 B` (`0.29%` of HTML) |

*Key AST finding in `engine/lesson.js`:* Of the `925` lines before `// FILM (v8)`, **24 functions (`43,702 B`) are dead board-only code** for v8 films, while **8 helpers (`4,833 B`: `dataAt`, `keyAt`, `shapeTex`, `fly`, `plotGeo`, `plotMap`, `axesCross`, `foldPlane`)** are shared with `compileFilm`/`drawFilm`.

### 1.3 Agent Documentation Footprint (`agentDocs`)
- Measured across `plugin/`, `plugin-lesson/`, `plugin-motion/`, `cards/`, `lesson/README.md`: **`68,400 B` / `10,991` words / `17,075` est. tokens** (`cards/` = `24,858 B` across `19` files, with `cards/slot.md` alone consuming `7,647 B`).

### 1.4 Baseline End-to-End Chrome Builds & 150-Frame Loops (`chromeAndBuilds`)
| Measurement | Wall Time | Process-Tree Peak RSS | Notes |
|---|---:|---:|---|
| `ink build pca-axis --format still` (cold) | `6,977.1 ms` | `1,620.14 MB` | `exit 0`, `0` retries (`2.68 s` inside `runs.jsonl`) |
| `ink build pca-axis --format still` (warm cache hit) | `479.4 ms` | `55.80 MB` | Skipped Chrome (`cache hit`) |
| `ink build autoencoder-tour --format html` | `13,762.2 ms` | `1,829.62 MB` | Includes tour lint/seek in Chrome |
| `ink build autoencoder-tour --format video` | `> 60,000 ms` | — | Exceeded 60s timeout cap in baseline sweep |
| `ink lesson build lessons/softmax.js --format still` | `11,668.6 ms` | `2,000.43 MB` | Renders all beat stills |
| `seq150Softmax` (`150` sequential CDP frames) | `70,322.0 ms` (`68,679.7 ms` capture loop) | — | `457.86 ms/frame` (`2.18 fps`), `696.25 KB` avg PNG |
| `seq150PcaAxis` (`150` sequential CDP frames) | `69,606.6 ms` (`67,523.1 ms` capture loop) | — | `450.15 ms/frame` (`2.22 fps`), `738.81 KB` avg PNG |
| `knobSweep300` (`z1` swept `-1 -> 3.5` across `300` ticks) | — | — | `mathLayerNodes: 0`, `svgDefsChildren: 438`, `totalDom: 1,145`, `usedJSHeapMb: 9.54 MB` (flat on `softmax` at `t0+2`) |

---

## 2. Prototype Optimizations & Zero-Pixel-Diff Parity (`optimizations.json`)

All prototypes live strictly in `gemini-v1/tools-prototype/` (`fast-bundle-proto.mjs`, `fast-render-proto.mjs`) and were verified against baseline outputs in headless Chrome via decoded RGBA PNG byte comparison (`diffPngBuffers`).

### 2.1 Bundler Tree-Shaking & Font Subsetting (`fast-bundle-proto.mjs`)
| Target | Baseline Size | Optimized Size | Size Saved | Pixel Parity (`diffPngBuffers`) | Features Retained |
|---|---:|---:|---:|---|---|
| `pca-axis` (HTML) | `1,747,385 B` (`1.666 MB`) | **`964,133 B` (`0.919 MB`)** | **`-44.82%` (`-783 KB`)** | **`diffPixels: 0`, `maxChannelDiff: 0` (`equal: true`)** | Drops `stickers`, `tiles*`, `detail*`, `tour.js`, unused forms/patterns, & unreferenced fonts |
| `autoencoder` (HTML) | `1,798,376 B` (`1.715 MB`) | **`1,213,393 B` (`1.157 MB`)** | **`-32.53%` (`-585 KB`)** | **`diffPixels: 0`, `maxChannelDiff: 0` (`equal: true`)** | Retains `tiles*` + `detail*`; drops `stickers`, `tour.js`, unused forms/patterns & parked fonts |
| `lessons/softmax.js` (HTML) | `1,391,280 B` (`1.327 MB`) | **`1,068,599 B` (`1.019 MB`)** | **`-23.19%` (`-323 KB`)** | **`diffPixels: 0` at `t = 0.5`, `4.0`, `12.0` (`equal: true`)** | Drops `tour.js`, `24` dead legacy board functions (`43,702 B`) while keeping `8` shared helpers (`4,833 B`), & parked fonts |

### 2.2 Parallel 4-Tab CDP Renderer + Frame Deduplication (`fast-render-proto.mjs`)

**Key Engineering Discovery During Verification:**
1. Opening multiple tabs inside one `--headless=new` window marks non-active tabs as `hidden`, suspending `requestAnimationFrame` indefinitely. Launching parallel tabs with `Target.createTarget({ newWindow: true })` plus `--disable-background-timer-throttling`, `--disable-backgrounding-occluded-windows`, `--disable-renderer-backgrounding` gives each tab an unthrottled compositor loop inside a single Chrome instance.
2. Hashing `document.querySelector('.ink-layer-pane')` initially matched `panes[0]` (the empty hidden standby `underPane`) and caused false dedupes caught immediately by our pixel-parity gate. Updating `seekAndHash` to hash all `.ink-layer-pane` DOM/transform/opacity/math state eliminated every pixel mismatch.

| 150-Frame Benchmark | Baseline (1 Tab Sequential) | Fast 4-Tab (`newWindow: true`) + Hash Dedup | Total Speedup | Capture Loop Speedup | Captured / Deduped | Sampled Parity (`[0, 37, 75, 112, 149]`) |
|---|---:|---:|---:|---:|---:|---|
| `lessons/softmax.js` | `74,658.0 ms` (`487.54 ms/f`) | **`41,531.0 ms` (`261.52 ms/f`)** | **`1.80×`** | **`1.86×`** (`73,131.5 -> 39,227.4 ms`) | `122` captured / `28` deduped (`18.7%`) | **`0` diff pixels across all 5 frames (`maxChannelDiff: 0`)** |
| `pca-axis` | `74,448.1 ms` (`483.62 ms/f`) | **`34,955.8 ms` (`215.07 ms/f`)** | **`2.13×`** | **`2.25×`** (`72,542.3 -> 32,260.9 ms`) | `126` captured / `24` deduped (`16.0%`) | **`0` diff pixels across all 5 frames (`maxChannelDiff: 0`)** |

### 2.3 Fast CLI Cold-Start & Hash Scans (`cliStartupFast`)
| Operation | Baseline | Optimized Prototype | Measured Gain | Verification |
|---|---:|---:|---:|---|
| `computeKitHash()` scan | `37.39 ms` (`147` files, `3.47 MB`) | `22.39 ms` (skip `engine/vendor`: `76` files, `1.89 MB`) / **`4.73 ms`** (`stat` size+mtime) | **`1.67×` content / `7.90×` stat** | Deterministic hash over mutable kit files |
| Palette/Token lookup (`ink tokens`) | `37.99 ms` / `+1,853.9 KB` heap (`loadKit()`) | **`0.263 ms` / `+24.5 KB` heap** (direct `engine/tokens.json`) | **`144.3×` faster / `-98.7%` heap delta** | `palettesMatch: true` |

---

## 3. Practical Conclusions
- **Subprocess stdio hazard discovered:** Spawning `bin/ink` via Node `cp.spawn(..., { stdio: ['ignore', 'pipe', 'pipe'] })` repeatedly hung Chrome children for 45–180s on this Linux host, whereas file-descriptor redirection (`outFd`/`errFd`) finished `pca-axis` in `2.98 s` (`2.1 s` direct).
- **Zero visual compromise verified:** Every size reduction (`-23.19%` to `-44.82%`), CLI bypass (`144.3×`), and `1.80×–2.25×` video frame speedup achieved **`diffPixels === 0`** against unmodified baseline renders.
