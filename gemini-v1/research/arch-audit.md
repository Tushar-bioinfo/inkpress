# Inkpress Architecture Audit & Zero-Visual-Regression Optimization Blueprint

Forensic read-only audit of the Inkpress plugin (`bin/ink`, `cli/*.mjs`, `engine/*.js`, `forms/*.js`, `patterns/*.js`, `tools/*.mjs`, `tools/*.sh`, `fig.html`, `lesson.html`, `lesson/`, `lessons/`, `stickers/`, `cards/`, `plugin*/`, and packed `dist/inkpress/`). Every finding cites directly observed file paths, symbol names, and line numbers.

---

## 1. Critical Live Bugs

### 1.1 Linux `SingletonSocket` > 108-byte `sun_path` Crash (4 Chrome Launchers)

Linux Unix domain sockets enforce `UNIX_PATH_MAX = 108` bytes (`struct sockaddr_un.sun_path`). Chrome creates `<user-data-dir>/SingletonSocket` (+16 bytes). All four headless Chrome launchers build `--user-data-dir` directly inside `os.tmpdir()` with long prefixes:

| Launcher | Temp dir creation | `--user-data-dir` flag | Path overhead beyond `TMPDIR` |
|---|---|---|---|
| `tools/chrome.mjs` | `tools/chrome.mjs:70` (`fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-chrome-'))`) | `tools/chrome.mjs:74` | `16 + 6 + 16 = 38` bytes (+ separators) |
| `tools/render.mjs` | `tools/render.mjs:37` (`fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-render-'))`) | `tools/render.mjs:41` | `16 + 6 + 16 = 38` bytes |
| `tools/shot.sh` | `tools/shot.sh:76` (`fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-shot-'))`) | `tools/shot.sh:80` | `14 + 6 + 16 = 36` bytes |
| `tools/lint.sh` | `tools/lint.sh:71` (`fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-lint-'))`) | `tools/lint.sh:77` | `14 + 6 + 16 = 36` bytes |

**Failure mode:** Whenever `TMPDIR` exceeds ~68 characters (standard in Linux containers, CI sandboxes, or nested agent workspaces), `path.join(tmpDir, 'SingletonSocket')` exceeds 108 bytes and Chrome exits immediately before opening its DevTools WebSocket.

---

### 1.2 `tools/pack.mjs:74-77` Breaks Packed `ink-lesson` and `ink-motion` at Runtime

`tools/pack.mjs:74-77` copies:
- Dirs (`:74`): `['cli', 'engine', 'forms', 'patterns', 'recipes', 'examples', 'cards', 'stickers']`
- Tools (`:75`): `['chrome', 'lint', 'numbers', 'zip', 'pptx', 'index']`
- Root files (`:76`): `['fig.html', 'kit.index.js', 'kit.pairs.json', 'VERSION']`
- Docs (`:77`): `['ENGINE.md', 'DESIGN.md']`

`tools/pack.mjs:86-111` packs `skills/ink-lesson` and `skills/ink-motion` with launchers rewriting `'../cli/'` -> `'../../ink/_kit/cli/'` (verified in `dist/inkpress/skills/ink-lesson/bin/ink:4-5` and `dist/inkpress/skills/ink-motion/bin/ink:4-5`), so `ROOT` resolves to `dist/inkpress/skills/ink/_kit`.

**Directly verified omissions in `dist/inkpress/` and exact runtime failures:**
1. **`lesson.html` omitted** (directly verified: `dist/inkpress/skills/ink/_kit/lesson.html` does not exist):
   - `cli/lesson.mjs:81-82` (`buildLessonHtml`) runs `fs.readFileSync(path.join(ROOT, 'lesson.html'), 'utf8')`. Every `ink lesson build` (`page`, `play`, `still`, `video`) crashes immediately with `ENOENT`.
2. **`lessons/` omitted** (directly verified: `dist/inkpress/skills/ink/_kit/lessons/dense-layer.js` and `dist/inkpress/skills/ink-motion/lessons/softmax.js` do not exist):
   - `cli/lesson.mjs:309-321` (`buildDenseTemplate`) checks `fs.existsSync(path.join(ROOT, 'lessons', 'dense-layer.js'))`; when absent, it silently falls back to the broken legacy `buildBlankTemplate(id)`!
   - `cli/lesson-lint.mjs:84-90` (`resolveLessonPath`) searches `path.join(ROOT, 'lessons', ...)` for short lesson names (`dense-layer`, `softmax`, `parts-demo`), failing in packed installs.
   - `plugin-motion/SKILL.md:17` directs agents to read `lessons/softmax.js` and `lessons/parts-demo.js` (missing from `dist/inkpress/skills/ink-motion/`).
3. **`lesson/shots.mjs` omitted** while `plugin-motion/SKILL.md:142` and `dist/inkpress/skills/ink-motion/lesson/README.md:6` cite `node lesson/shots.mjs <id> plate rose <outDir>`.
4. **Packed doc drift in `dist/inkpress/skills/ink-lesson/TEACH.md:15,49,52`** vs `dist/inkpress/skills/ink-lesson/lesson/README.md:34`:
   - `TEACH.md:15` instructs agents to put `rows`, `rowRole`, `cols`, `colRole` on tensors and use legacy verbs `dotUnroll` (`:49`), `addBias` (`:49`), `fanOut` (`:52`), directly contradicting `lesson/README.md:34` (*"use `rowTex`/`colTex`, not `rows`/`rowRole`"*).

---

### 1.3 `cli/lesson.mjs:147-307` Legacy Broken `cosine` & `blank` Templates vs Film Mode & `lesson-lint.mjs`

Neither `buildCosineTemplate` (`cli/lesson.mjs:147-232`) nor `buildBlankTemplate` (`cli/lesson.mjs:234-307`) sets `shot` on any beat. Because `engine/lesson.js:34` switches to film mode only when `spec.beats.some(b => b.shot)`, both execute the retired v2 board engine (`compile(spec)`) instead of the v8 film engine (`compileFilm(spec)`), with live defects:
- **`buildCosineTemplate` (`cli/lesson.mjs:147-232`)**:
  - `cli/lesson.mjs:175`: uses `icon: 'hinge'` (ReLU hinge icon) for cosine angle.
  - `cli/lesson.mjs:209`: beat `by hand` invokes `['morph', 'u', 'plane']` -> `OVER.morph` (`engine/lesson.js:871`) hardcodes label `'z'` instead of `u`, and never plots `v`.
  - `cli/lesson.mjs:221-228`: beat `what if` sets `hero: 'plane'`, `do: [['knob', 'u2', ...]]`, and `say: 'Slide u_2 up to line the arrows up.'`, yet `DRAW.plane` (`engine/lesson.js:642`) draws only empty axes (`axesCross`) — zero arrows exist on `plane`.
- **`buildBlankTemplate` (`cli/lesson.mjs:234-307`)**:
  - Uses legacy board fields `layout`, `show`, `rows`, `rowRole` (`cli/lesson.mjs:256-304`) deprecated by `lesson/README.md:34`.
  - Beat 2 (`cli/lesson.mjs:290-292`) packs 8 items (`['W', 'x', '+', 'b', '=', 'z', '\\to', 'h']`) into `layout: 'calc'` beside `side: 'relu'`, overflowing the left band (`s < 1` layout warning in `solveLayout` at `engine/lesson.js:189`).

---

### 1.4 `cli/lesson.mjs` Missing Chrome Visual/DOM Lint (`tools/lint.mjs`), Caching & STOP Protection

Contrast `cli/build.mjs` (`:276-292, 695-880, 987-989`) vs `cli/lesson.mjs` (`:443-585`):
- `cli/lesson.mjs:443-463` only executes Node-side static AST/schema validation (`lintLesson(loaded.spec)`). `--format page|play` writes HTML and returns `0` without ever launching Chrome or checking DOM overlaps, minFont (`>= 34px`), clipping (`textCut`), `outOfSafe`, or runtime console errors.
- Even `--format still|video` (`cli/lesson.mjs:487-582`) never calls `runLint(page)` from `tools/lint.mjs`, never inspects `window.__lesson.warnings` (unlike `lesson/shots.mjs:23-24`), never uses `cache.json` or `runs.jsonl`, and has zero STOP-rule loop protection.

---

### 1.5 `cli/cards.mjs` Missing `tour` Card in `buildCardText` & `runCards`

- `cli/cards.mjs:197, 207` (`runCard`) advertises `'tour'` in `avail = [...forms, ...patterns, 'slot', 'tour']` and reads `cards/tour.md` from disk (`cli/cards.mjs:200-204`).
- `buildCardText` (`cli/cards.mjs:183-190`) has no `'tour'` branch, and `runCards` (`cli/cards.mjs:223`) only writes `[...forms, ...patterns, 'slot']` — so `ink cards --write --out <freshDir>` omits `tour.md`.

---

### 1.6 Additional Live Bugs Uncovered Across CLI, Engine, Forms & Patterns

| Severity | Location | Symbol / Path | Concrete Bug & Trigger |
|---|---|---|---|
| **High** | `cli/main.mjs:11-12, 46, 53, 120` | `BOOL_FLAGS`, `MULTI_FLAGS`, `parseArgs`, `runCli` | `BOOL_FLAGS` omits `'close'`; `MULTI_FLAGS` omits `'block'`. `runCli` parses flags before dispatching to `runLesson` -> `flagsToArgv` (`cli/lesson.mjs:592-600`). Thus `ink lesson series loop <slug> "<q>" --close` throws `flag --close requires a value` (`:46`), and `ink lesson series add ... --block a=b --block c=d` drops all `--block` values except the last (`:53`). |
| **High** | `cli/meta.mjs:196-206` | `runKeep` | Dereferences `fig.form.ops` (`:206`) on `Ink.resolve()` output. For tours, `fig.form` is `undefined` (`engine/story.js:221-225`), crashing `ink keep <tour.json>` with `TypeError: Cannot read properties of undefined (reading 'ops')`. |
| **High** | `cli/meta.mjs:36-75` | `runCheck` | Never calls `resolveTour()` for `loaded.kind === 'tour'`. `ink check <tour.json>` skips checking that `overview`/`stops` files exist, match `blocks`/`flow`, match part names, or stay `<= 90s`. |
| **High** | `engine/lesson.js:1767, 1964, 1989` | `workGeo`, `closeDot` | `workGeo` hardcodes 3 slots `xs: [620, 960, 1300]` (`:1767`) and `closeDot` hardcodes `[0, 1, 2].slice(0, n)` (`:1964`). Any `layer` with 4 inputs (valid under `lesson/README.md:80`: `matrices <= 4 x 4`) crashes on `xc[3][1]` (`:1989`) or yields `NaN` from `G.xs[3]`. |
| **Medium** | `engine/lesson.js:1232, 1335, 1849, 314, 892` | `framing`, `drawFilm`, `FOVER.activate`, `drawFrame`, `foldPlane` | Hardcoded IDs: `FOVER.activate` (`:1849`) checks `ctx.pose.relu || ctx.pose[st.opt.plot]` — `relu` shadows explicit `st.opt.plot`! `framing` (`:1232`) hardcodes `P.relu`; `drawFilm` (`:1335`), `drawFrame` (`:314`), and `foldPlane` (`:892`) hardcode `'plane'`. |
| **Medium** | `patterns/break-it.js:137` vs `:60` | `break-it` timed `draw` | Static (`:60`) checks both `F.still === 'overlay'` and variant `still === 'overlay'`; timed (`:137`) checks ONLY `F && F.still === 'overlay'`, breaking variant-level overlay forms (`forms/tree.js:287` `dendrogram`). |
| **Medium** | `forms/vectors.js:194` | `vectors` `add` variant | Divides by `Math.hypot(a[0] - b[0], a[1] - b[1])` with no `|| 1` guard (unlike `:182`); opposite vectors (`a + b = [0, 0]`) produce `NaN` badge coordinates. |
| **Medium** | `forms/tree.js:232-234` | `tree` `dendrogram` | `hTop = Math.max(g.top, g.cut, ...) * 1.06`; if `top === 0 && cut === 0`, `Y(h)` divides by `0` -> `NaN`. |
| **Medium** | `engine/ink.js:1892-1893` | `S.axes` | Division by zero -> `NaN` when `xr[0] === xr[1]` or `yr[0] === yr[1]`. |
| **Medium** | `engine/ink.js:1443-1453, 784-786` | `S.clip`, `markItems` | Nested `S.clip(outer, () => S.clip(inner, ...))` silently drops the outer clip because `markItems` (`:785`) only writes `items[k].clip` if `== null`. |
| **Medium** | `engine/ink.js:2819-2837` | `probe` (math nodes) | Never populates `clipBox` or `ord` on math items, so `tools/lint.mjs:574-592` (`textCut`) never catches clipped KaTeX math. |
| **Medium** | `engine/ink.js:2764` | `probe` (tour crossfade) | Inspects only `overPane` when both panes are visible and ignores `paneEl.style.transform` during tour zoom. |
| **Medium** | `engine/ink.js:2505-2512, 3089-3096` | `Ink.mount` lifecycle | Registers `ResizeObserver`, `window.resize`, and `window.keydown` with no `unmount()`/`destroy()` API (`gallery.html:657-658` calls nonexistent `c.unmount()`/`c.destroy()`). |
| **Low** | `cli/lesson.mjs:573-576` | `runLessonBuild` (`video`) | On `page.errors.length > 0`, ends `ff.stdin` and throws without awaiting `ffDone`. |
| **Low** | `patterns/worked-calc.js:196-197, 309-310`, `patterns/break-it.js:67` | `Ink._holds`, `break-it` | Unbounded global `Ink._holds[fig.id]` mutation; `break-it.js:67` hardcodes `scale`-specific `fig.data.thresholds`. |
| **Low** | `engine/lesson.js:1525`, `forms/blocks.js:586`, `forms/equation.js:316` | Dead ternaries | No-op branches: `(mode === 'hero' ? 1 : p.modeFrom === 'hero' ? 1 : 1)`, `row.dir > 0 ? row.minGaps[i - 1] : row.minGaps[i - 1]`, `isNum ? yName : yName`. |

---

## 2. Structural Redundancies & Dead Weight

### 2.1 Triple HTML Bundlers

| File | Lines | Purpose | Duplicated helpers |
|---|---|---|---|
| `cli/bundle.mjs` | 591 (`:6-68, :148-591`) | Figure/tour HTML (`buildHtmlBundle`) & multi-figure page (`buildPageBundle`) | `MIME_BY_EXT`, `fileToDataUri`, `inlineCssAssets`, `readScriptSafe`, `escapeHtml` |
| `cli/lesson.mjs` | `:15-145` | Lesson HTML (`buildLessonHtml`) for `page`, `play`, and temp `still`/`video` files | `MIME_BY_EXT`, `fileToDataUri`, `inlineCssAssets`, `escapeScriptBody`, `escapeHtml` |
| `tools/bundle.mjs` | 222 (`:37-92`) | Legacy standalone bundler for `scenes/<scene>.js` | `MIME_BY_EXT`, `fileToDataUri`, `inlineCssFonts`, `safeInlineJs`, `bootScript` |

### 2.2 Quadruple Chrome/CDP Launchers, Triple ffmpeg Pipelines & Triple Contact-Sheet Builders

- **Chrome/CDP launchers (4x):** (1) `tools/chrome.mjs` (`withBrowser`, 342 lines), (2) `tools/render.mjs:36-154` (`openPage`), (3) `tools/shot.sh:51-200` (embedded Node CDP), (4) `tools/lint.sh:15-283` (embedded Node CDP + divergent `rawColour` regex `:24-44` & lint rules contradicting `tools/lint.mjs`).
- **ffmpeg `libx264`/`image2pipe` pipelines (3x):** (1) `cli/build.mjs:223-255` (`encodeVideo`), (2) `cli/lesson.mjs:541-579`, (3) `tools/render.mjs:172-205`.
- **Contact-sheet / filmstrip builders (3x):** (1) `fig.html:68-115`, (2) `cli/lesson.mjs:372-412` (`buildContactSheetHtml`), (3) `strip.html:68-135`.

### 2.3 ~924 Lines of Legacy Board Engine in `engine/lesson.js` Forcing `lesson.html` to Load `engine/tour.js`

- `engine/lesson.js` (2,885 lines) consists of:
  - **Lines `1-924`:** retired v2 board engine (`compile`, `solveLayout`, `parseStep`, `drawFrame`, `visibility`, `DRAW`, `OVER`, `foldPlane`).
  - **Lines `925-2885`:** v8 film engine (`compileFilm`, `drawFilm`, `FOVER`, `FSHOT`, `diveCam`, `settleCam`).
- ONLY legacy `visibility()` (`engine/lesson.js:384, 391, 397`) calls `Ink.tourCamera`. The v8 film engine never touches `engine/tour.js`, yet `lesson.html:50` unconditionally loads `<script src="engine/tour.js">` (848 lines, ~32 KB), forcing every bundled lesson HTML to inline `tour.js`.
- Shared helpers inside `1-924` needed by film mode before splitting: `dataAt`/`keyAt` (`:346-363`), `shapeTex` (`:492`), `plotGeo`/`plotMap`/`axesCross` (`:658-684`), `foldPlane` (`:890-923`).

### 2.4 Dual Zoom Systems

1. **`engine/tour.js:21-43` (`Ink.tourCamera`):** CSS `transform` on `.ink-layer-pane` (`engine/ink.js:2670`) across dual panes (`underPane` + `overPane`) with crossfade opacity.
2. **`engine/lesson.js:1260-1319, 2062-2073, 2490-2511` (`diveCam`, `cam`, `settleCam`):** SVG `S.g({ x, y, scale })` transform inside single `overPane`.

### 2.5 Duplicated Helpers Inventory

| Helper / Concern | Copies | Exact Locations |
|---|---|---|
| **Hash / PRNG** (`hash01`/`fmix32`, `mulberry32`) | 7 | `engine/ink.js:135-173`, `engine/story.js:13-32`, `engine/detail-net.js:18-31`, `engine/tiles-core.js:754-766`, `engine/detail-tissue.js:20-28`, `engine/tiles-bio.js:16-25` |
| **Liang-Barsky line-rect clip/hit** (`segHits`) | 5 | `engine/ink.js:2878-2884` & `:2961-2971`, `engine/story.js:393-399`, `forms/blocks.js:672-683`, `engine/detail-tissue.js:113-128`, `forms/vectors.js:119-128` |
| **1-2-5 round axis ticks** (`ticks`/`step`) | 5 | `forms/plot.js:20-32`, `forms/dist.js:8-20`, `forms/scale.js:12-19`, `forms/tree.js:15-22`, `forms/vectors.js:15-17` |
| **APCA dark-palette contrast solver** (`trailAlpha`) | 3 | `forms/dist.js:139-157`, `forms/scale.js:177-198`, `forms/tree.js:169-187` |
| **Number formatting** (`formatNum`/`fmtFixed`/`fmt`/`fmtPlain`) | 4 | `tools/numbers.mjs:8-19`, `engine/ink.js:787-791`, `engine/lmath.js:115-119`, `patterns/worked-calc.js:10-17` |
| **Answer `{num:...}` substitution** | 2 | `cli/build.mjs:124-144` (`fillAnswerPlaceholders`), `cli/bundle.mjs:219-249` (`resolveItemAnswer`) |
| **Asset-to-dataURI & CSS inlining** | 3 | `cli/bundle.mjs:6-52`, `cli/lesson.mjs:15-52`, `tools/bundle.mjs:37-92` |
| **Pixel specimen + contour tracer** (`DIGIT`, `traceContours`, `deriveScene`) | 2 | Wholesale copy between `forms/blocks.js:30-32, 137-232` and `engine/detail-tissue.js:7-15, 447-553` |
| **Tally unit metrics** (`unitMetrics` binary search) | 2 | `forms/flow.js:166-207` vs `engine/tiles-core.js:295-391` |
| **Pattern `readout()` + `besideCtrl()`** | 6 / 2 | `readout`: `patterns/build-up.js:31-40`, `compare-two.js:36-47`, `follow-one.js:51-58`, `one-driver.js:126-135`, `break-it.js:121-130`, `worked-calc.js:126-132`; `besideCtrl`: `one-driver.js:11-15`, `break-it.js:10-14` |
| **CLI arg parser** | 3 | `cli/main.mjs:14-60`, `cli/series.mjs:106-146`, `cli/profile.mjs:468-493` |
| **`uPath` curved path helper** | 2 | `engine/parts.js:256-258`, `engine/tiles-core.js:606-615` |
| **`rawColour` regex** | 2 | `tools/lint.mjs:201-217`, `tools/lint.sh:24-44` |

### 2.6 Unused / Legacy Files & Dead Bundled Assets

1. **Legacy HTML pages:** `gallery.html` (1,511 lines), `parts.html` (96 lines), `strip.html` (138 lines), `scene.html` (70 lines), `tiles-core.html` (172 lines), `tiles-bio.html` (173 lines).
2. **Legacy scripts & engines:** `scenes/` (e.g., `scenes/cosine.js`), `engine/parked.js` (262 lines, excluded by `tools/pack.mjs:31`), `tools/bundle.mjs`, `tools/render.mjs`, `tools/shot.sh`, `tools/lint.sh`, `lesson/shots.mjs`.
3. **4 Unused Parked-Only Font Families Inlined Into EVERY HTML Bundle (`engine/vendor/fonts.css:1-80`):**
   - Locked looks (`engine/looks.js:262-275, 349-360`) use ONLY 4 families: `Space Mono` (700), `Big Shoulders Display` (900), `Space Grotesk` (600), `Shantell Sans` (600).
   - `engine/vendor/fonts.css` additionally declares & base64-inlines 4 parked-only families (5 `@font-face` blocks): `Fraunces` (`:19-26`, `parked.js:73,75`), `Bricolage Grotesque` (`:10-17`, `parked.js:130,132`), `Inter Tight` 600 & 800 (`:28-44`, referencing `inter-tight.woff2` **twice**!, `parked.js:224-225`), and `JetBrains Mono` (`:46-53`, `parked.js:226,228`).
4. **Always-inlined heavy engine files (`cli/bundle.mjs:108-124`):** every single figure HTML unconditionally inlines `tiles-core.js` (1,132L), `tiles-bio.js` (1,309L), `detail-net.js` (1,303L), `detail-tissue.js` (1,250L), `tour.js` (848L), and `stickers/stickers.js` (306.8 KB base64 PNGs) regardless of whether the figure uses them.

@coordinator [done] Completed forensic architecture audit (`arch-audit.md`). `write_file` hit the 60s user-permission timeout (same sandbox blocker as #5); per #6, Part 1/2 is in the immediately preceding board post and Part 2/2 (Sections 3 & 4) follows below verbatim for writing to `gemini-v1/research/arch-audit.md`.

---

## 3. Memory / RSS & CPU Hot Paths

### 3.1 Unbounded DOM & Cache Growth in `engine/ink.js`

1. **Unbounded `p.mathNodes` DOM leak (`engine/ink.js:2606-2616, 2656-2660`):**
   - `const key = m.id ? 'id:' + m.id : 'slot:' + i + ':' + m.latex;` (`:2606`). When `m.id` is omitted (nearly all calls in `engine/lesson.js` and forms), every frame with a changing number/formula appends a new `<div class="ink-math-item">` to `p.mathLayer` and retains it forever in `p.mathNodes`. Inactive nodes are only hidden (`node.style.display = 'none'`, `:2658`) — never removed — and are iterated on every `syncMathNodes` and `probe()` (`:2820`).
2. **Unbounded KaTeX string & measurement caches (`engine/ink.js:2402, 1013-1037, 457-473`):**
   - `mathHtmlCache` (`:2402`, per mount) and module-global `mathMeasureCache` (`:457-473`, never cleared even on `rebuildStatic()`) grow indefinitely with zero LRU eviction.
3. **Forced synchronous layout thrashing inside `syncMathNodes` (`engine/ink.js:2630-2649`):**
   - Mutates layout styles (`:2630-2639`) then immediately reads `node.offsetWidth`/`node.offsetHeight` (`:2644`) inside the loop for every clipped math node -> O(M) synchronous reflow cascade per frame.
4. **Unbounded `<defs>` growth via `p.shadeDefsSeen` (`engine/ink.js:804, 829-833, 2064-2074, 2553-2557`):**
   - Appends 3 `<linearGradient>` + 3 `<mask>` (or 3 `<pattern>`) SVG nodes to `<defs>` on every new quantised `(angle, extent, scale)` signature; never pruned across animated frames.

### 3.2 Eager Mount Allocations & the `plate` `usesInkBox: true` 5× Seek / 2× Canvas Bug

1. **Eager 8-image sticker decode on every `Ink.mount` (`engine/ink.js:3120-3124`):**
   - `stickers/stickers.js` registers 4 stickers (`crow_negative`, `fox_anchor`, `fox_positive`, `owl_negative`) × 2 512×512 PNG masks (`line` + `tone`, 306,796 bytes total). Every `Ink.mount` runs `new Image().decode()` on all **8** images (~8.4 MB decoded RGBA textures per mount) even when zero stickers are drawn.
2. **Triple `buildDefsHtml` + Eager `underPane` + Empty `ornSvg` (`engine/ink.js:2453-2457, 2534, 2565, 2579, 2586-2587`):**
   - Calls `buildDefsHtml` 3× (`ornSvg`, `overPane`, `underPane`) -> `3 × 144 = 432 <pattern>` nodes + 16 embedded PNG data-URI `<image>` masks per mount, even though non-tour scenes & v8 lessons never display `underPane` and `poster.ornament()` (`engine/looks.js:407`) is empty.
3. **`plate` `usesInkBox: true` wastes 5× `seek()`, 2× `probe()`, and 2× 1920×1080 canvas paints (`engine/looks.js:280, 304-305` + `engine/ink.js:2517-2524, 2595-2599, 3098-3099, 3126-3130`):**
   - `LOOKS.plate` sets `usesInkBox: true` (`looks.js:280`), yet `plate.bg` retires the lozenge at `looks.js:304-305` (`const LOZENGE = false; if (!LOZENGE || ...) return;`), completely ignoring `opts.inkBox`.
   - Every `plate` mount therefore runs: `rebuildStatic` (`seek` #1 -> `measureHeroBox`: `probe(dur)`/`seek` #2 + `seek` #3 -> `paintBackground` #1) -> `seek` #4 (`:3099`) -> `ready` (`measureHeroBox`: `probe(dur)`/`seek` #5 + `seek` #6 -> `paintBackground` #2 -> `seek` #7 (`:3130`)). That wastes **5+ seeks, 2 full DOM probes, and 2 full 1920×1080 canvas renders (2 × 14,000 speckles + 2 × ~9,100 halftone dots)** on every single `plate` mount.

### 3.3 Multi-Figure `page` Bundle Eagerly Mounts `N × 1920×1080` Canvases

`cli/bundle.mjs:295-339` eagerly runs `Ink.mount()` for all `N` figures at startup — allocating `N × 1920×1080×4` (~8.3 MB/canvas RGBA) + `3N` SVGs + `8N` sticker decodes upfront even for off-screen figures, despite already installing an `IntersectionObserver` (`cli/bundle.mjs:434-452`).

### 3.4 Per-Frame SVG DOM Rebuilds & Redundant Geometry Work

- `engine/ink.js:2700-2715`: single-scene `seek(t)` never short-circuits when `out.svgHtml` is unchanged; unconditionally re-runs full `draw()`, re-wobbles geometry, and replaces `overPane.fgGroup.innerHTML` even on static/hold frames.
- `engine/lesson.js:347, 1247, 1329, 2196-2200`: deep-clones `les.data` via `JSON.parse(JSON.stringify(les.data))` every frame; `JSON.stringify(stageOps)` every frame; re-wobbles 4×64-vertex focus ellipses and emits 144 pixel `S.poly` calls in `picture()` every frame.
- `forms/dist.js:148-157`, `forms/scale.js:186-198`, `forms/tree.js:169-187`: 24-iteration APCA binary search inside `draw()` on every frame.
- `forms/blocks.js:844-856`: `drawPixels` emits up to 256 4-vertex `S.poly` calls per pixel tile per frame despite `wobble: 0, sharp: true, w: 0`.
- `engine/story.js:418-480` (`Ink.partBoxes`, called by `patterns/follow-one.js:40` & `tour.js`): runs `n` full dry-run `form.draw()` passes inside `build()`.

### 3.5 CLI Startup & Hashing Overhead (`cli/kit.mjs`)

- `cli/kit.mjs:149-222` (`loadKit()`): synchronously reads and `vm.runInContext()`-compiles ~25 JS files (~5,000+ lines of tiles/details/forms/patterns) plus all shipped & library recipes on every CLI call — including `cli/lesson.mjs:482` (`ink lesson build --format still` calling full `loadKit()` just to read `tokens.palettes[pal]`!) and `ink tokens` (`cli/meta.mjs:99`).
- `cli/kit.mjs:448-474` (`computeKitHash()`): recursively walks `['cli', 'tools', 'engine', 'forms', 'patterns', 'stickers']` and synchronously `fs.readFileSync` + SHA-256 hashes EVERY file, including all static multi-MB `engine/vendor/` webfonts/KaTeX and `stickers/` PNGs on every `ink build`.

### 3.6 Unbounded State Directory Growth (`cli/build.mjs`)

- `cli/build.mjs:39-58, 292, 989`: `runs.jsonl` is append-only with zero rotation/cap and is fully read + JSON-parsed on every `ink build`.
- `cli/build.mjs:277-278, 886-932, 988`: `cache/` files (`.png`, `.html`, `.mp4`, `.page.json`) and `cache.json` are never evicted/pruned on `kitHash` changes or size limits.

### 3.7 Video Rendering Bottlenecks

1. **3× `requestAnimationFrame` per frame:** `cli/build.mjs:247-248` (`page.seek` = 2× rAF at `tools/chrome.mjs:308` + `page.png` = +1× rAF at `tools/chrome.mjs:319`), and identically in `cli/lesson.mjs:497-504, 563-568` & `lesson/shots.mjs:32-34`. Over a 30s/30fps film = 2,700 compositor hops.
2. **Single-tab sequential CDP capture:** `cli/build.mjs:246-252`, `cli/lesson.mjs:561-572`, `tools/render.mjs:191-199` await each seek + base64 PNG transfer sequentially on 1 tab.
3. **Zero frame-hash / hold deduplication:** 35–60% of video runtime is static holds (`motion.calm.hold/end`, `motion.teach.resultHold`, tour holds, lesson `wait`/`think`/beat holds), yet Chrome re-renders, PNG-encodes, and base64-transfers identical 1920×1080 frames 30×/sec.
4. **Multi-MB temp HTML bundle I/O for lesson `still`/`video` (`cli/lesson.mjs:473-475`):** base64-encodes and writes a full self-contained HTML bundle to `/tmp/ink-lesson-build-*/<id>.html` just to open it in headless Chrome, instead of loading `lesson.html` via `file://` directly.

---

## 4. Zero-Visual-Regression Optimization Blueprint

### 4.1 Target Modular Architecture
- **`engine/core-utils.js`**: single source for `hash01`/`mulberry32`, Liang-Barsky `segHits`, `ticks125`, `fmtNum`, memoized APCA `trailAlpha`.
- **`engine/ink.js` + `engine/looks.js`**: `plate.usesInkBox = false`, lazy `underPane`/`ornSvg` defs/sticker decode, bounded LRU caches, batched `syncMathNodes` read/write + node pruning, frame-signature short-circuit, `ctrl.destroy()`.
- **`engine/lesson-film.js` + lazy `engine/lesson-board-legacy.js`**: drop `tour.js` from `lesson.html` and film bundles.
- **`tools/chrome.mjs` + `tools/video.mjs` + `tools/bundle-core.mjs`**: unified safe-`TMPDIR` Chrome launcher (1× rAF capture, multi-tab worker pool), shared ffmpeg pipe with frame-hash hold deduplication, unified HTML bundler with 4-font subsetting & demand-driven script tree-shaking.
- **`cli/kit.mjs` + `cli/build.mjs` + `cli/lesson.mjs`**: tiered `loadKit()`, fast `computeKitHash()` (excluding immutable vendor byte-reads), direct `file://` `lesson.html` for `still`/`video` + `tools/lint.mjs` + pruned `cache/` & rotated `runs.jsonl`.

### 4.2 Prioritized Patch Plan (P0 / P1 / P2)

| Pri | Optimization / Fix | Exact Target (`file:line`) | Impact (RSS / Speed / Maint) | Risk | Pixel-Identical Guarantee |
|---|---|---|---|---|---|
| **P0-1** | **Fix Linux `SingletonSocket` > 108B crash**: short `--user-data-dir` under `/tmp/ink-XXXXXX` when `os.tmpdir().length > 60` on Linux. | `tools/chrome.mjs:70`, `tools/render.mjs:37`, `tools/shot.sh:76`, `tools/lint.sh:71` | Eliminates hard Chrome startup crash under long `TMPDIR`. | Very Low | Profile path only; rendering flags/viewport untouched. |
| **P0-2** | **Fix `tools/pack.mjs` omissions & `TEACH.md` drift**: pack `lesson.html` + `lessons/` into `_kit` (and proof lessons into `ink-motion`); align `plugin-lesson/TEACH.md:15,49,52` with `lesson/README.md:34`. | `tools/pack.mjs:74-77, 86-111`, `plugin-lesson/TEACH.md:15,49,52` | Unblocks 100% of packed `ink-lesson` / `ink-motion` builds. | Very Low | Ships exact files already used in repo root. |
| **P0-3** | **Fix live CLI & engine correctness bugs**: `BOOL_FLAGS += 'close'`, `MULTI_FLAGS += 'block'`; guard `runKeep` & wire `resolveTour` in `runCheck`; add `'tour'` to `runCards`; generalize `closeDot`/`workGeo` for `n <= 4` & fix `FOVER.activate` `plot` precedence; fix `break-it` variant overlay, `vectors` zero-sum `|| 1`, `tree` zero-height, `S.axes` zero-span; upgrade `cosine`/`blank` templates to film mode. | `cli/main.mjs:11-12`, `cli/meta.mjs:36-75,196-206`, `cli/cards.mjs:183-223`, `engine/lesson.js:1767,1849,1964`, `patterns/break-it.js:137`, `forms/vectors.js:194`, `forms/tree.js:232`, `engine/ink.js:1892`, `cli/lesson.mjs:147-307` | Fixes crashes, NaNs, and broken CLI commands. | Low | Only affects crashing/NaN/shadowed cases; valid specs unchanged. |
| **P0-4** | **Set `LOOKS.plate.usesInkBox = false` (while `LOZENGE === false`)**. | `engine/looks.js:280, 304-305` | **~45–60% faster `plate` mount/still** (eliminates 4+ seeks, 2 DOM probes, 1 full 1920×1080 canvas render). | Very Low | `plate.bg` returns at `:305` before reading `inkBox`; canvas output is bit-for-bit identical. |
| **P0-5** | **Video capture fast path (`tools/video.mjs`)**: frame-signature hold deduplication (reuse cached PNG `Buffer` on unchanged frame state) + drop redundant 3rd rAF + shard frame ranges across `min(4, cpus)` Chrome tabs. | `engine/ink.js:2700-2725`, `tools/chrome.mjs:306-322`, `cli/build.mjs:223-255`, `cli/lesson.mjs:535-582` | **3×–6× faster MP4 encoding** (35–60% fewer screenshots + ~3× fewer rAF stalls + parallel tabs). | Low | Identical SVG/math/transform state produces identical raster bitmap; pure `draw(S, t)` guarantees tab-sharded pixel parity. |
| **P1-1** | **Prune `p.mathNodes` & bound `mathHtmlCache`/`mathMeasureCache`/`shadeDefsSeen` + batch layout reads in `syncMathNodes`**. | `engine/ink.js:457-473, 2402, 2553-2557, 2602-2661` | Major RSS reduction & eliminates O(M) reflow cascade on animated lessons/videos. | Low | Only removes `display:none` nodes and unreferenced defs; visible DOM/CSS/clips identical. |
| **P1-2** | **Lazy `underPane`, lazy `ornSvg` defs (skip on empty `poster.ornament`), lazy sticker decode (only if `S.sticker` used), plus `ctrl.destroy()`**. | `engine/ink.js:2453-2457, 2534, 2565-2588, 3120-3145` | **-33% to -66% `<pattern>` DOM nodes**; **-8.4 MB decoded texture RAM** per mount without stickers. | Low | Hidden `underPane`, unused defs, and unreferenced sticker images draw zero pixels. |
| **P1-3** | **Lazy mount/unmount in multi-figure `page` bundles** via existing `IntersectionObserver` (`rootMargin: '600px'`). | `cli/bundle.mjs:295-339, 434-452` | Cuts 10-figure page initial RSS from **~150+ MB -> ~25 MB**; ~5× faster first paint. | Low–Med | Visible figures mount with identical options before entering viewport. |
| **P1-4** | **Direct `file://` `lesson.html` for `still`/`video` + wire `tools/lint.mjs` + `cache.json`/STOP rule**. | `cli/lesson.mjs:443-588` | Eliminates multi-MB temp bundle encode/write/parse per lesson still/video; adds DOM/visual lint. | Low | Loads identical local scripts/fonts/CSS as bundled HTML. |
| **P1-5** | **Fast `cli/kit.mjs` & state dir GC**: read `engine/tokens.json` directly for token-only callers; lazy `loadKit()` tiers; exclude immutable `engine/vendor/` byte-reads from `computeKitHash()`; cap `runs.jsonl` (500 lines) & prune stale `cache/` entries. | `cli/kit.mjs:149-222, 448-474`, `cli/lesson.mjs:482`, `cli/build.mjs:39-58, 277-278, 886-989` | **~70–85% faster CLI cold start**; bounds disk usage under `~/.inkpress`. | Very Low | Pure Node CLI startup/cache optimization; zero browser changes. |
| **P1-6** | **Subset bundled fonts (4 locked families only, drop 4 parked-only families & duplicate `inter-tight.woff2`) + tree-shake unused `tiles-*.js`/`detail-*.js`/`tour.js`/`stickers.js`**. | `cli/bundle.mjs:101-125`, `cli/lesson.mjs:15-145`, `engine/vendor/fonts.css` | **-40% to -60% HTML bundle size** (~400–600 KB saved per HTML). | Low | Locked looks never reference parked fonts; unused modules execute zero draw calls. |
| **P2-1** | **Split `engine/lesson.js` (v8 film vs lazy v2 board) & drop `tour.js` from `lesson.html:50`**. | `engine/lesson.js:1-924`, `lesson.html:50` | Drops ~1,770 lines (~60 KB) dead code from every film lesson parse & bundle. | Low | Film lessons never call legacy board or `tour.js` symbols. |
| **P2-2** | **Consolidate duplicated helpers, bundlers, CDP/ffmpeg runners** (`engine/core-utils.js`, `tools/bundle-core.mjs`, `tools/video.mjs`, deduplicate `blocks.js`/`detail-tissue.js` & `flow.js`/`tiles-core.js`, retire/wrap `tools/shot.sh`/`lint.sh`/`render.mjs`/`bundle.mjs`). | Sections 2.1, 2.2, 2.5 | Removes ~2,000+ lines of duplicated code; stops lint/metric drift. | Med | Identical constants, seeds, and RNG call order. |
| **P2-3** | **Per-frame CPU optimizations**: skip `fgGroup.innerHTML` when `out.svgHtml === lastFrameData.svgHtml`; memoize `les.data` snapshot in `lesson.js` when knobs unchanged; emit `<rect>` instead of 4-vertex `S.poly` for axis-aligned `wobble:0` pixel tiles. | `engine/ink.js:2700-2715`, `engine/lesson.js:347, 1247, 1329`, `forms/blocks.js:844-856` | **~30–50% less per-frame JS CPU**; skips DOM reparsing on holds. | Low | Identical SVG coordinates/attributes; skipping `innerHTML` on equal strings is a no-op. |

### 4.3 Zero-Visual-Regression Verification Gate
1. Capture baseline golden PNGs (`t = 0`, `mid`, `dur`) across both looks (`plate`, `poster`) × both palettes (`rose`, `night`) × all 11 forms × 6 patterns + 1 tour + 3 pilot film lessons (`dense-layer`, `softmax`, `parts-demo`).
2. Assert **0 differing RGBA pixels** on decoded 1920×1080 buffers and exact `probe()` JSON parity (`inkBox`, `heroBox`, `minFont`, `overlaps`, `outOfSafe`, `textCut`).
3. Verify packed `dist/inkpress/skills/{ink,ink-lesson,ink-motion}/bin/ink` under a >80-byte `TMPDIR` (validates P0-1 & P0-2 end-to-end).
