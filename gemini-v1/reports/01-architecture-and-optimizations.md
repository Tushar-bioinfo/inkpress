# Report 01: Inkpress Architecture Audit, Optimization Prototypes & LLM Token Efficiency

> **Missing Brief Notice:** Checked remote Box folder via `rclone lsf box:cross_device/extra/ | grep -i brief` &rarr; `NO_BRIEF_FOUND`. Per instructions, this report derives from direct forensic inspection of the live Inkpress repository (HEAD commit `44aee4b`), isolated empirical profiling, zero-pixel-diff optimization prototypes, and Wave 1–3 agent telemetry recorded under [gemini-v1/](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1).
>
> **Interactive Showcase:** Open [gemini-v1/index.html](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/index.html) (`file://` compatible) to browse all artifacts, screenshots, and reports together.

---

## 1. Repository State: Tandem `44aee4b` Fixes vs. Isolated `gemini-v1/` Prototypes

All experimental prototypes, domain stress-tests, and audits live strictly inside [gemini-v1/](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1) (`git status -s` shows only `?? gemini-v1/`). In parallel, peer VM setup thread `1c8df2c2-da8a-474a-8ade-f51196e500e7` committed and pushed `44aee4b` (`inkpress: pack lesson assets and guard Linux Chrome TMPDIR/cleanup`) to `origin/main`, resolving two critical runtime failures caught during our Wave 1 audit:

| Audit Issue | Upstream Status (`44aee4b`) | Remaining Core Gap / `gemini-v1/` Prototype |
|---|---|---|
| **Packed `ink-lesson` / `ink-motion` omissions (`tools/pack.mjs:74-77`)** | **FIXED at `44aee4b`**: `lesson.html`, `lessons/`, and `lesson/shots.mjs` are now packed into `dist/inkpress/skills/ink/_kit/` (`236 files, 3.6 MB`; `test/lesson.test.mjs 26/26 PASS`). | Docs still retain redundant/conflicting tables (`TEACH.md` vs `lesson/README.md`). |
| **Linux > 108B `SingletonSocket` `sun_path` crash & `ENOTEMPTY` cleanup race** | **FIXED at `44aee4b`**: Added `/tmp` short-path fallback and `maxRetries: 5` temp-dir cleanup in `tools/chrome.mjs`, `tools/lint.sh`, `tools/shot.sh`, `tools/render.mjs`. | **No per-command CDP timeout** (`tools/chrome.mjs`), **no browser pooling**, and **no VM OOM concurrency guard**. |
| **Static/Video bundle bloat (`fonts.css` + unshaken modules + `engine/lesson.js` v2 dead code)** | Untouched on `main`. | Demonstrated in [fast-bundle-proto.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/fast-bundle-proto.mjs): **-23.19% to -44.82%** HTML size, **`diffPixels: 0`**. |
| **Single-tab CDP loop & hold re-encoding** | Untouched on `main`. | Demonstrated in [fast-render-proto.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/fast-render-proto.mjs): **1.80&times;&ndash;2.25&times;** speedup, **`diffPixels: 0`**. |
| **Prompt duplication, missing `cards/index.md`, broken `ink pick` / `lesson init`** | Untouched on `main`. | Demonstrated in [ink-catalog.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/ink-catalog.mjs): **-72.9% to -77.4%** turn tokens, **144.3&times;** token lookup. |

---

## 2. Executive Metrics Summary

All measurements below come verbatim from [benchmarks/RESULTS.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/benchmarks/RESULTS.md), [benchmarks/baseline.json](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/benchmarks/baseline.json), [benchmarks/optimizations.json](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/benchmarks/optimizations.json), and [research/token-agent-audit.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/research/token-agent-audit.md):

| Optimization / Metric | Baseline | Measured Prototype / Audited Target | Delta / Gain | Pixel / Contract Integrity |
|---|---:|---:|---:|---|
| **Figure HTML (`pca-axis`)** | `1,747,385 B` (`1.666 MB`) | **`964,133 B`** (`0.919 MB`) | **`-44.82%` (`-783 KB`)** | `diffPixels: 0`, `maxChannelDiff: 0` |
| **Figure HTML (`autoencoder`)** | `1,798,376 B` (`1.715 MB`) | **`1,213,393 B`** (`1.157 MB`) | **`-32.53%` (`-585 KB`)** | `diffPixels: 0`, `maxChannelDiff: 0` |
| **Film HTML (`lessons/softmax.js`)** | `1,391,280 B` (`1.327 MB`) | **`1,068,599 B`** (`1.019 MB`) | **`-23.19%` (`-323 KB`)** | `diffPixels: 0` at `t = 0.5, 4.0, 12.0` |
| **150-Frame Video (`softmax150`)** | `74,658.0 ms` (`73,131.5 ms` loop) | **`41,531.0 ms`** (`39,227.4 ms` loop) | **`1.80&times;`** total / **`1.86&times;`** loop | `122` cap / `28` dedup; `diffPixels: 0` (5 sampled frames) |
| **150-Frame Video (`pcaAxis150`)** | `74,448.1 ms` (`72,542.3 ms` loop) | **`34,955.8 ms`** (`32,260.9 ms` loop) | **`2.13&times;`** total / **`2.25&times;`** loop | `126` cap / `24` dedup; `diffPixels: 0` (5 sampled frames) |
| **`computeKitHash()` scan** | `37.39 ms` warm (`250.50 ms` cold) | `22.39 ms` (no vendor) / **`4.73 ms`** (`stat`) | **`1.67&times;`** / **`7.90&times;`** | Deterministic hash over mutable files |
| **Token/Palette CLI (`ink tokens`)** | `37.99 ms` / `+1,853.9 KB` heap (`loadKit()`) | **`0.263 ms`** / **`+24.5 KB`** heap | **`144.3&times;`** / **`-98.7%`** heap | `palettesMatch: true` (`tokens.json` direct) |
| **Multi-turn Authoring Token Cost** | `14,883`&ndash;`31,262` cumulative tok | **`3,540`&ndash;`7,160`** cumulative tok | **`-72.9%` to `-77.4%`** | Eliminates 6 live doc/CLI traps |

---

## 3. Forensic Architecture, Runtime Bugs & VM OOM Analysis

From [research/arch-audit.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/research/arch-audit.md) plus empirical failures observed during Wave 1–3 execution:

### 3.1 VM OOM Root Cause (`11 GiB` RAM / `0 B` Swap) & Headless Chrome Stalls
1. **Isolated vs. Concurrent Chrome RSS:** Single cold `bin/ink` builds measured in [baseline.json](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/benchmarks/baseline.json) peaked at **`1,620.14 MB` RSS** (`pca-axis --format still`), **`1,829.62 MB` RSS** (`autoencoder-tour --format html`), and **`2,000.43 MB` RSS** (`lessons/softmax.js --format still`). Every single build spawns a fresh headless Chromium browser instead of reusing a session or tab pool. On an **`11 GiB` RAM / `0 B` swap** host VM, running 3–4 concurrent `bin/ink` builders alongside Node/agent runtimes exhausts physical memory with zero swap headroom, triggering Linux OOM kills.
2. **Un-timeouted CDP Commands (`tools/chrome.mjs`):** All three Wave 2 Neon domain builders (`stats`, `dl`, `bio`) independently hit **7–10+ minute Chrome deadlocks** (eventually dying with `ERR CDP WebSocket closed unexpectedly` at `tools/chrome.mjs:192`) until each CLI invocation was wrapped in `timeout -k 5s 40s` with retry. `tools/chrome.mjs` lacks both per-command WebSocket timeouts on `Page.captureScreenshot` / `Runtime.evaluate` and an inter-process concurrency cap.
3. **Linux Node `stdio: 'pipe'` Child-Spawn Hang (`benchmarks/RESULTS.md` §3):** Spawning `bin/ink` from Node via `cp.spawn(..., { stdio: ['ignore', 'pipe', 'pipe'] })` repeatedly hung Chrome children for 45–180s on this Linux host, whereas file-descriptor redirection (`outFd`/`errFd`) completed `pca-axis` cleanly in `2.98 s`.

### 3.2 Remaining High-Impact Bugs Across Core CLI & Engine
- **Mid-Fade Closing Question Capture in `cli/lesson.mjs:495` (`tEnd = 0.995`) & `engine/lesson.js:2437-2462`:** For any beat that sets `q` **without** `think` and falls back to `qStyle: 'pause'`, `cli/lesson.mjs:495` samples `tEnd = b.t0 + (b.t1 - b.t0) * 0.995`, landing inside `qNow()`'s fade-out ramp (`off = 1 - seg(t, beat.t1 - 0.6, beat.t1)`). Caught as **`P0-1`** in `attention-film` Beat 5 (resolved in our test spec by adding `think`, see [Report 02](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/02-visual-expansion-library-and-agent-tools.md)). Upstream should clamp `still` capture outside `[qAt + 0.4, beat.t1 - 0.6]`.
- **`ABLOCK.net` Crash on `ops`-Only Lessons (`engine/lesson.js:2210`):** Passing `icon: 'net'` in `arch.blocks` passes `ink lesson lint` with 0 errors, then crashes Chrome with `TypeError: Cannot read properties of undefined (reading 'reduce')` because `ABLOCK.net` dereferences `ctx.V[ctx.lay.W]` when `ctx.lay` is absent.
- **`cli/lesson.mjs:147-307` Legacy Board Templates (`cosine`, `blank`):** Neither sets `shot` on any beat, booting the retired v2 board engine (`engine/lesson.js:34`) where `DRAW.plane` draws empty axes (`:642`), `OVER.morph` hardcodes `'z'` (`:871`), and `buildBlankTemplate` overflows 8-item `calc` bands.
- **`cli/lesson.mjs:443-588` Missing Visual/DOM Lint:** Unlike `cli/build.mjs`, `ink lesson build --format page|play` returns `0` without launching Chrome (`tools/lint.mjs`), checking `window.__lesson.warnings`, caching, or enforcing STOP rules.
- **Additional Core Bugs Catalogued in [arch-audit.md §1.5–1.6](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/research/arch-audit.md#L68-L95):**
  - `cli/main.mjs:11-12, 46, 53`: `BOOL_FLAGS` omits `'close'`, `'compact'`, `'json'`; `MULTI_FLAGS` omits `'block'` (breaking `ink lesson series loop --close` and multi-`--block` calls).
  - `cli/meta.mjs:36-75, 196-206`: `runKeep` crashes on tours (`fig.form.ops` is `undefined`); `runCheck` never calls `resolveTour()` on `tour.json`.
  - `cli/cards.mjs:183-226`: `buildCardText` / `runCards` omits `tour.md` on `--write`, and `renderSlotCard()` is drifted.
  - `engine/lesson.js:1767, 1964, 1989` (`workGeo` / `closeDot`): hardcodes 3 slots `[620, 960, 1300]` & `[0, 1, 2]`, crashing valid 4-input layers with `NaN`.
  - `engine/lesson.js:1849` (`FOVER.activate`), `patterns/break-it.js:137`, `forms/vectors.js:194`, `forms/tree.js:232`, `engine/ink.js:1892, 785, 2819, 2764`.

---

## 4. Redundancies, Memory/DOM Hot Paths & Zero-Diff Optimization Results

### 4.1 Code Duplication & Dead Weight (`arch-audit.md §2–3`)
- **Multiple Parallel Implementations:** `3` HTML bundlers (`cli/bundle.mjs`, `cli/lesson.mjs`, `tools/bundle.mjs`), `4` Chrome/CDP runners (`chrome.mjs`, `render.mjs`, `shot.sh`, `lint.sh` with divergent `rawColour` rules), `3` ffmpeg encoders, `3` contact-sheet builders, `7` PRNG copies, `5` Liang-Barsky `segHits` copies, `5` tick helpers, `3` APCA contrast solvers, and wholesale `DIGIT`/`traceContours` duplication between `forms/blocks.js` and `engine/detail-tissue.js`.
- **Legacy v2 Board Dead Code (`engine/lesson.js:1-924`):** Out of `2,885` lines (`182,773 B`), the pre-film section (`1-924`, `51,227 B`) contains **`24` dead board-only functions (`43,702 B`)** plus only **`8` film-shared helpers (`4,833 B`: `dataAt`, `keyAt`, `shapeTex`, `fly`, `plotGeo`, `plotMap`, `axesCross`, `foldPlane`)**. Only dead board `visibility()` (`:384-397`) calls `engine/tour.js`, yet `lesson.html:50` forces every film bundle to inline `tour.js` (`32,347 B`).
- **Look / DOM / Cache Waste (`engine/ink.js` & `engine/looks.js`):**
  1. `LOOKS.plate` sets `usesInkBox: true` (`looks.js:280`) while `plate.bg` disables the lozenge (`LOZENGE = false` at `:304-305`), forcing **5+ `seek()` calls, 2 DOM `probe()` passes, and 2 full `1920&times;1080` canvas paints** (double `2 &times; 14,000` speckles + `2 &times; ~9,100` halftone dots) on every `plate` mount!
  2. `Ink.mount` eagerly decodes all **8** `512&times;512` sticker PNGs (`306,714 B` base64 &rarr; `~8.4 MB` RGBA textures) even when unused, clones `buildDefsHtml` `3&times;` (`432 <pattern>` nodes across `ornSvg`, `overPane`, and unused `underPane`), and lacks `ctrl.destroy()` (`gallery.html:657-658`).
  3. Multi-figure `page` bundles eagerly mount all `N` `1920&times;1080` canvases upfront instead of driving mount/unmount via the existing `IntersectionObserver` (`cli/bundle.mjs:434-452`).
  4. `p.mathNodes` (`ink.js:2606`) never prunes anonymous dynamic keys (`slot:i:latex`), `mathHtmlCache`/`mathMeasureCache`/`shadeDefsSeen` grow unboundedly, and `syncMathNodes` (`:2630-2649`) interleaves style writes with `offsetWidth`/`offsetHeight` layout reads.

### 4.2 Verified Prototype Results & Upstreaming Caveats (`fast-bundle-proto.mjs` & `fast-render-proto.mjs`)
- **Bundler Tree-Shaking & 4-Font Subsetting ([fast-bundle-proto.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/fast-bundle-proto.mjs)):**
  - Drops 5 `@font-face` blocks belonging solely to `engine/parked.js` (`Fraunces`, `Bricolage Grotesque`, duplicate `inter-tight.woff2` (`59,911 B` &times; 2), `JetBrains Mono`), strips unused `stickers.js` / `tiles*` / `detail*` / `tour.js`, and strips the `24` dead v2 board functions (`43,702 B`) while keeping transitive closure of the `8` shared helpers (`4,833 B`).
  - **Measured parity (`diffPngBuffers`):** `pca-axis` **`-44.82%`** (`1,747,385 &rarr; 964,133 B`, `diffPixels: 0`), `autoencoder` **`-32.53%`** (`1,798,376 &rarr; 1,213,393 B`, `diffPixels: 0`), `lessons/softmax.js` **`-23.19%`** (`1,391,280 &rarr; 1,068,599 B`, `diffPixels: 0` at `t = 0.5, 4.0, 12.0`).
- **4-Tab `newWindow: true` CDP Renderer + Hash Dedup ([fast-render-proto.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/fast-render-proto.mjs)):**
  - Discovered that Chrome `--headless=new` stalls `requestAnimationFrame` in background tabs unless launched with `Target.createTarget({ newWindow: true })` + background anti-throttling flags, and caught/fixed empty standby `panes[0]` hashing by hashing **all** `.ink-layer-pane` DOM/style/math state.
  - **Measured parity:** `softmax150` **`1.80&times;`** total (`1.86&times;` loop, `122` captured / `28` deduped) and `pcaAxis150` **`2.13&times;`** total (`2.25&times;` loop, `126` captured / `24` deduped) with **`diffPixels: 0`** on sampled frames `[0, 37, 75, 112, 149]`.
- **Upstreaming Caveats Identified by [qa-visual-audit.md §4.1](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/qa-visual-audit.md#L125-L133):**
  1. Run **exhaustive 150/150 frame pixel parity** (including chunk boundaries `f = 38, 76, 114`) rather than only 5 sampled frames before replacing upstream video loops.
  2. Include `<canvas>` bitmap / draw-call state in `seekAndHash` (currently omits `<canvas>`, safe only for Inkpress's static-paper canvas scenes).
  3. Expand `detectFigureFeatures()` regex (`fast-bundle-proto.mjs:121`) to include `\ca`, `\cb`, `\cc`, `\cd`, `\mu`, `\mathrm` and validate against `autoencoder-tour` (`needsTour: true`, `1,861,050 B`), not only `autoencoder` (`needsTour: false`).

---

## 5. LLM Token Cost, Skill Prompt Bloat & Agent UX Audit

From [research/token-agent-audit.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/research/token-agent-audit.md) across `2,008` lines / `126,943` B (`~31,736` tok):

1. **Upfront Prompt & Manual Overhead:** The `7` agent-facing manuals total **`533` L / `43,542` B (`~10,886` tok)** with **`~14,850` B (`34.1%`)** duplicated across 2–6 files (shot tables, calc tables, identity colours, word caps, 11-tile dumps). Starting one `ink-lesson` task forces loading **`21,355` B (`~5,339` tok)** (`SKILL.md` + `TEACH.md` + `lesson/README.md`) before coding.
2. **Card Monoliths & Missing Index:** All `19` `cards/*.md` files total **`349` L / `24,858` B (`~6,215` tok)**. `cards/index.md` is missing (`ENOENT`), and `cards/slot.md` alone consumes **`7,647` B (`30.8%` of `cards/`)**.
3. **Six Verified Agent Traps Wasting Turns & Tokens:**
   - **Trap 1 (`TEACH.md:16,49,52` vs `lesson/README.md:34`):** `TEACH.md` teaches retired `rows`/`rowRole` & `dotUnroll`/`addBias`/`fanOut`, which pass `ink lesson lint` silently and fail in v8 films (`+6k–12k` wasted tokens).
   - **Trap 2 (`cli/lesson.mjs:147-307`):** `--toy cosine` and `--toy blank` scaffold broken v2 board code with zero `shot` keys.
   - **Trap 3 (`cli/cards.mjs:162-232`):** `--write` omits `tour.md`, `renderSlotCard()` is stale, and `cards/index.md` does not exist.
   - **Trap 4 (`cli/pick.mjs:23-40, 101-123`):** Regex line 101 shadows line 112 (`"transformer"` &rarr; 2&times;2 `vectors/transform`), `GENERIC` strips `matrix`/`mean` (missing `matrix-vector` and `mean-by-hand`), substring matching false-positives on 3-char tokens, and omitting `--format` hides timed recipes.
   - **Trap 5 (`cli/init.mjs` & `cli/meta.mjs:77-90`):** No `--slot` scaffolder (`slot.md` dumps boilerplate) and `ink parts` hides all 11 tiles + 18 `Ink.detail.*` generators while `SKILL.md:79` forbids reading `engine/`.
   - **Trap 6 (`cli/main.mjs:11` & `cli/lesson-lint.mjs:45-51`):** `BOOL_FLAGS` breaks `--compact`/`--json`; `lesson-lint` omits `4&times;4` matrix / `6`-cell vector caps.
4. **Measured Solution ([ink-catalog.mjs](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/tools-prototype/ink-catalog.mjs)):** Progressive discovery + v8/slot scaffolding + pre-Chrome `--budget-check` cuts multi-turn workflow tokens by **`-76.2%` on figures** (`14,883 &rarr; 3,540` tok), **`-77.4%` on custom slots** (`24,599 &rarr; 5,550` tok), and **`-77.1%` / `-72.9%` on motion films** (`31,262 &rarr; 7,160` tok vs `ink-lesson`) — further detailed in [Report 02](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/reports/02-visual-expansion-library-and-agent-tools.md).

---

## 6. Prioritized Upstreaming Roadmap (Post-Prototype)

| Priority | Action | Primary Targets | Expected Impact | Verification Gate |
|---|---|---|---|---|
| **P0-1** | Add per-command CDP timeouts + browser-pool / semaphore cap (`maxConcurrentBrowsers = 1` or `2` on low-RAM hosts) | `tools/chrome.mjs` | Eliminates 7–10m CDP hangs & VM OOM kills under `11 GiB / 0 B swap` | Stress test 6 sequential + 2 concurrent builds `< 60 s`, peak RSS tracked |
| **P0-2** | Fix `cli/lesson.mjs:495` `tEnd` pause-ramp collision + `ABLOCK.net` `ops`-only crash (`engine/lesson.js:2210`) + `cos`/`blank` templates (`cli/lesson.mjs:147-307`) | `cli/lesson.mjs`, `engine/lesson.js` | Stops Beat-5 mid-fade overlaps, runtime crashes, and v2 board bleed | `test/lesson.test.mjs` + lint/render check on `attention-film` & `he-unmix` |
| **P0-3** | Set `LOOKS.plate.usesInkBox = false` (`looks.js:280`) + fix `cli/main.mjs`, `cli/meta.mjs` tour bugs, `closeDot`/`workGeo` 4-input crash | `engine/looks.js`, `cli/main.mjs`, `cli/meta.mjs`, `engine/lesson.js` | **45&ndash;60% faster `plate` mounts** + fixes crashing CLI flags/4D layers | **`diffPixels === 0`** on all 11 forms &times; 6 patterns &times; 2 looks/palettes |
| **P1-1** | Upstream `fast-bundle-proto.mjs` (4-font subsetting, tree-shaking, AST split of `engine/lesson.js` `24` dead fns & dropping `tour.js` from films) | `cli/bundle.mjs`, `cli/lesson.mjs`, `engine/vendor/fonts.css`, `engine/lesson.js` | **-23% to -45% HTML bundle sizes** (`diffPixels === 0`) | Parity gate across figures, `autoencoder-tour`, and films |
| **P1-2** | Upstream `fast-render-proto.mjs` (multi-window CDP pool + full-pane+canvas `seekAndHash` dedup + drop 3rd rAF) | `tools/chrome.mjs`, `cli/build.mjs`, `cli/lesson.mjs` | **1.80&times;&ndash;2.25&times;** faster 150-frame video capture | **150/150 frame** RGBA pixel parity including chunk boundaries |
| **P1-3** | Upstream lazy `p.mathNodes` pruning, LRU caches, lazy `underPane`/sticker decode, `IntersectionObserver` `page` mounting, `computeKitHash` `stat` + direct `tokens.json` | `engine/ink.js`, `cli/bundle.mjs`, `cli/kit.mjs`, `cli/build.mjs` | Bounded RSS, **144.3&times;** token lookup, **7.90&times;** kit hash | Heap/DOM sweep stability over 300+ knob frames + page scroll check |
| **P2-1** | Consolidate shared base + thin skill deltas (`TEACH.md` contradiction removal), upstream `ink-catalog.mjs` (`--intent`, `--list`, `--inspect`, `--scaffold`, `--budget-check`) & `cards/index.md` | `plugin*/`, `cards/`, `cli/pick.mjs`, `cli/cards.mjs`, `cli/lesson-lint.mjs` | **-72.9% to -77.4%** billed agent tokens; eliminates all 6 live traps | `node --test`, `--budget-check` CI gate on every shipped recipe & film |
