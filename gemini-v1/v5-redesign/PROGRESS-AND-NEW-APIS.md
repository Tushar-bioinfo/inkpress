# Inkpress V5 Redesign — Progress Ledger & Live New-API Registry

> **MANDATORY PROTOCOL FOR EVERY WAVE ORCHESTRATOR:**
> 1. **Before launching Wave K (`K > 1`):** Confirm Wave `K-1` is marked `[SIGNED OFF]` below. Read ALL entries in `Locked Prototype Picks`, `New / Updated APIs & Helpers`, and `Stale Pattern -> Use Instead` from Waves `1..K-1`, and paste the relevant contracts verbatim into your Opus 5.5 worker briefs.
> 2. **After Wave K completes & user signs off:** Fill in Wave K's section below completely (exact symbols, signatures, options, file paths, and migration rules) BEFORE handing off to Wave `K+1`.

---

## Baseline (Pre-Wave 1 Snapshot — Verified 2026-11-23)

- **Working Tree:** Uncommitted V4 engine port across `engine/`, `forms/`, `patterns/`, `cli/`, `tools/lint.mjs`, `dist/inkpress/`, `out/asset-atlas/` (184 items total; **77 reviewed items**: 73 `[CHANGE]`, 3 `[DISCARD]`, 1 `[NOTE]`).
- **Tests:**
  - Pure-Node suites: **18/18 suites (77/77 subtests) PASS** (`v4-engine`, `v3-engine-guardrails`, `v2-visual-engine`, `forms1..3`, `tiles-core/bio`, `detail-net/tissue`, `patterns`, `lesson`, `tour`, `catalog-cli`, `story`, `openings`, `profile`, `recipes`).
  - Chrome suites: Require `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000` (without flags, `test/badges.test.mjs` hits 30s CDP screenshot timeout on `examples/flow-row.json`).
- **Key Baseline Root Causes Being Resolved in Order:**
  - `engine/ink.js`: `focusMark` draws felt circles on light palettes; `S.plotBox` hardcodes `live: 0`; `highlightBlock` draws ragged dot-spill behind `S.tag`; `S.brace/rect/poly/circle/wedge/bar/table` need V4 craft.
  - `engine/riso.js`: still exposes `brush.bold` and `brush.dry`.
  - `engine/micro.js`: `cell`, `knockout`/`label`, `marker`, `leader` (missing bounds clamp), `dimLine`, `scaleBar`, `bluntArrow` still use flat sharp digital styles.
  - `engine/parts.js`: `wheel` uses `fc: 'ink'` (renders cream in `night`).
  - `engine/tiles-core.js`: `tile('table')` uses `dots1/dots2` behind row text (`toneBehindText`).
  - `engine/cue.js` & `engine/fx.js`: `cue.glow` & `cue.spotlight` behave asymmetrically across `rose` vs `night`; `fx.ponder` and `lesson.js` `qMark()` duplicate flat `c3` `?` circles; `fx.travel` overlaps text.
  - `forms/matrix.js`: `rows`/`cols` exist in `drawAxisLabels` but `heat` hardcodes `\det A` (`L250`) and uses V1 `tone1..4`.
  - `engine/comps/dl/attention-geometry.js`: monolithic/noisy; splitting into `attentionScores` + `attentionMap` + thin `attentionGeometry` wrapper.

---

## Wave 1: Foundations, Ink Primitives, Micro-Instruments, Wheel & Bio/Table Tiles (21 items)
- **Status:** `[SIGNED OFF]`
- **Date / Orchestrator Thread:** `2026-11-23` / `fb6a535b-6db8-42a9-87db-620f082398d0`
- **Worker Threads:**
  - `W1-A`: [W1-A Stage 1: Riso, S.* Primitives, Tags & Global Glow/Fade](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A7e24d01a-70ff-415b-987f-71a91adc6d85%3Adelegate-task%3Aw1-a-stage1-v1)
  - `W1-B`: [W1-B Stage 1: Ink.micro.* V4 Upgrade & s-dim-live-clip](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A7e24d01a-70ff-415b-987f-71a91adc6d85%3Adelegate-task%3Aw1-b-stage1-v1)
  - `W1-C`: [W1-C Stage 1: wheel, tile('table'), receptor & synapse](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A7e24d01a-70ff-415b-987f-71a91adc6d85%3Adelegate-task%3Aw1-c-stage1-v1)
- **Locked 3-Variant Prototype Picks (User Approved):**
  - **Global Focus Glow + Dim-Fade (`rose` + `night`):** **C1 · Neon lit** — 6-rung same-hue stepped glow ladder (`GLOW_RUNGS`), zero CSS/SVG filters (`glowCss` & `focusMark` circling removed globally), `night` lit glyph fill `mix(hue, pal.ink, 0.5)` (rose glyphs stay `ink`), rose KaTeX radial hue pool, `S.plotBox({ live })` rim-only ladder (ground never dims), default `dim: 0.45`.
  - **`S.tag` / `S.label({ hero: true })` / `S.num` / `S.bar` / `S.table`:** **2-A · Soft Pastel pill** (`padX: 24, padY: 10, rot: 0`, 6 px `plateShadow` in `DEEP` on `night`, 4B edge, `ink` text; shared by `S.tag`, `highlightBlock`, and `S.label({ hero: true })`; non-solo `look.title` gets 220 px `c3` pill accent bar) + **`S.num` hero number `heroPatch` on `tone3`** (`hlTone: 3` default; larger number regions unchanged) + **3-C · Wax strokes + tab-row table** (`S.ring` & `S.arc` untouched; 4B pencil opt-in via `pen: '4b'`, crayon fill via `fill: 'crayon'`).
  - **`Ink.micro.*`:** **Option A across all 3 groups** (`cell` rounded paper stock + crayon tint + corner polarity pip; `knockout`/`label` paper pill + 4B rim; `leader` 4 px paper-haloed orthogonal/straight routes with `within` clamping + matched pill rim; `marker` keeping `box` & `underline`, replacing circle/bracket/corners with `focus`/`highlight`; `dimLine` drafting inline gap with `noCut: true` + witness lines; `scaleBar` alternating ink/paper checker bar + configurable `value`/`unit` + paper pill backdrop; `bluntArrow` `>= 3.6 px` colored lines + capsule T-bar; `s-dim-live-clip` col 1 organic V4 cells).
  - **`Ink.tile('table')`:** **Option A · Soft Pastel mini-plate + `c3` left bar** (`hl: 'plate'` default; also supports `'band'` and `'ledger'`; zero `dots1`/`dots2` behind text).
  - **`Ink.detail.receptor`, `Ink.detail.synapse`, `part('wheel')`:** **Receptor C** (dual crayon aura + 3 cytoplasm ripple arcs inside `reg: true`, faint `0.09` gold outer aura in `night` so gold core stays crisp, `roles` dark map) + **Synapse A** (`night`: teal bulb/vesicle walls/channels, gold transmitter/cargo, rose ions, violet dendrite; `rose` unchanged) + **Wheel A** (deep `'rubber'` derived token + `mute` sheen arc + optional `tread: true`).
- **New / Updated APIs & Helpers (for Waves 2–5):**

| Symbol | File & Line | Signature & Options | Purpose / Notes |
|---|---|---|---|
| `Ink.riso.glowLadder`, `GLOW_RUNGS`, `GLOW_REACH`, `litInk` | `engine/riso.js:1010-1034` | `glowLadder(shape, hex, pal, { k, rungs })` -> `{ def, body }` | Filter-free 6-rung focus ladder (`GLOW_REACH = 19`, `shape` = `d` or `{ d, fill, w, transform }`) |
| `Ink.riso.tagBody`, `barBody`, `tableRules`, `rrectPts` | `engine/riso.js:995,1035-1097` | `tagBody(box, hex, pal, { padX: 24, padY: 10, r, shOff: 6, seed, id, edge })`; `barBody(x, y, w, h, segs, pal, { ticks, seed, id })`; `tableRules(T, pal, { seed, id })` | Pure, seeded, filter-free V4 SVG builders for pills, wax bars & tab-row tables; `brush.bold`/`dry` fall back silently to `sketch/soft` (`:184`) |
| Derived tokens `'deep'`, `'rubber'` | `engine/ink.js:10-18,129-150` | `Ink.resolveColor(pal, 'deep' \| 'rubber')` | `deep`: `DEEP` (`#070512`) dark / `ink` light; `rubber`: `mix(paper2, DEEP, .55)` dark / `mix(ink, paper2, .18)` light |
| Focus Glow + Fade API (`S.focus`, `S.focusGlow`, `S.g`, `S.plotBox`) | `engine/ink.js:1417-1460,1693-1706,2456-2490` | `S.focus({ style: 'neon'\|'none', dim: 0.45 })`; `S.g({ live, dim: false\|0..1, pen: '4b'\|'felt', reg }, fn)`; `S.focusGlow(target, { tok, live, fill, a })`; `S.plotBox(x, y, w, h, { live, focusTok: 'c3', a, seed, edges })` | Global filter-free C1 glow in `rose` & `night`; `S.plotBox` glows rim-only and never dims; `glowAreaSum` accounts for `GLOW_REACH` |
| `S.tag`, `S.tagBody`, `S.label({ hero: true })`, `S.num` | `engine/ink.js:1231,1272,1920,1975,2127,2181` | `S.tag(x, y, str, { c, textC, math, size, rot: 0, live, padX, padY })` -> `{ x, y, w, h, anchors: { top, bottom, left, right } }`; `S.tagBody(box, opts)`; `S.label(..., { hero: true, textC, padX, padY })`; `S.num(..., { hlTone: 3 })` | Soft Pastel pill shared by `S.tag`, `highlightBlock`, and `S.label({ hero: true })`; `S.num` keeps `heroPatch` (`tone3` default, `hlTone: 0` restores V4 `dots3`) |
| `S.bar`, `S.table`, Print primitives & probe hooks | `engine/ink.js:1018,1117,1165,2334,2393,2671,3630,3642` | `S.bar(x, y, w, h, frac\|segs, { c, ticks, live })`; `S.table({ x, y, rows, cols, colW, rowH, header, rowTok, ground, cell })` -> `{ box, cellBox(r, c) }`; `S.rect/poly/circle/wedge/brace` opt-in `{ pen: '4b', fill: 'crayon' }`; `S.line(..., { noCut: true })`; hollow `S.cell` (`fillAlpha >= 0.85`) | `S.ring` & `S.arc` untouched; `noCut` & hollow-cell `paperCover` prevent false `onLine` probe hits |
| `S.look.title` accent | `engine/looks.js:237,280,296` | `S.look.title(S, text, { accent: 'pill' \| false, accentC: 'c3', solo })` | Non-solo uses crisp `+3,+3` tint title + 220 px `c3` pill bar (`accent: false` restores hero patch); `solo` unchanged |
| `Ink.micro.*` V4 Upgrade | `engine/micro.js:255,1245,1830,1912,1966,2005,2063,2145,2183-2187` | `cell(S, box, val, { maxAbs, posC, negC, activeC, active, dec, sign, size, text, fmt })`; `knockout(S, box, { pad, r, rim, rimC, feather, fillAlpha })`; `label(S, text, pos, { knockout, knockoutPill, prefer, within, clear, fixed })`; `leader(S, target, labelPos, { route, within, minLen, gap, pad, size, knockout })`; `marker(S, box, { kind: 'box'\|'underline'\|'focus'\|'highlight'\|'tick' })`; `dimLine(S, x1, y1, x2, y2, { label, inline, witness, noCut })`; `scaleBar(S, x, y, lenPx, label\|{ value, unit }, { segments, backdrop, size })`; `bluntArrow(S, pts, { c, w, bar, dash })` | All composed on `S.*`/`Ink.riso.*` inside `reg: true` (`isRiso` gate preserves Node mock fallback); `leader` enforces `within` bounds & zero crossing (`crosses: false`); `marker` preserves `box` & `underline` and remaps `circle`/`bracket`/`corners`; exports `isRiso`, `rrPts`, `stadiumPts`, `measuredWidth` |
| `S.part('wheel')` | `engine/parts.js:312-345` | `S.part('wheel', x, y, size, { angle, spokes, c, tyre: 'rubber', tread: false, sheen: true, a, draw })` | Resolves `'rubber'` token (with `S.data` palette fallback), adds `mute` sheen arc (`0.87R`, `200..290°`), optional `tread` ticks |
| `Ink.tile('table')` | `engine/tiles-core.js:67,96,187-205` | `Ink.tile('table').draw(S, { cols, rows, lit, cut, hl: 'plate'\|'band'\|'ledger' }, T, q, ctx)` | Default `'plate'` (`S.plotBox` mini-plate + solid `c3` bar); `'band'` (`S.crayon` + underline); `'ledger'` (`S.pip` + underline); zero `dots`/`tone` behind text |
| `Ink.detail.receptor`, `Ink.detail.synapse` | `engine/tiles-bio.js:1502-1700` | `receptor(S, box, { dock, active, q, seed, roles, burst: false\|{ rings } })`; `synapse(S, box, { release, q, seed, roles })` | Light palettes unchanged; dark defaults via `REC_ROLES` / `SYN_ROLES` (`rolesFor` merges overrides); `receptorBurst` draws dual crayon aura (outer `0.09` gold in `night`) + 3 ripple arcs in `reg: true` |

- **Stale Pattern -> Use Instead (MANDATORY for Waves 2–5):**
  - `VARIANTS.brush.bold` / `.dry` -> **REMOVED** (falls back silently to `sketch`/`soft`).
  - `focusMark` circling rings & CSS `drop-shadow` / `blur` filters -> **REMOVED**; use `S.focus({ style: 'neon', dim: 0.45 })`, `S.g({ live, dim })`, `S.plotBox(..., { live, focusTok })`, or `S.focusGlow(target, { tok, live })` (filter-free C1 glow in both `rose` & `night`).
  - `highlightBlock` ragged dot-spill or halftone patch behind `S.label({ hero: true })` -> **REMOVED**; use `S.tag(...)`, `S.tagBody(...)`, or `S.label(..., { hero: true })` (all emit Soft Pastel pill; `S.num` keeps `tone3` `heroPatch` for large hero numbers).
  - `dots1`/`dots2` behind `tile('table')` rows -> **REMOVED**; use `Ink.tile('table')` (`hl: 'plate'` default, `'band'`, or `'ledger'`).
  - Raw `M.rectSharp` cell grids / sharp knockouts / circling `micro.marker` -> use V4 `Ink.micro.{cell, knockout, label, leader, marker, dimLine, scaleBar, bluntArrow}` (`marker` legacy `circle`/`bracket`/`corners` auto-map to `box`/`underline`/`focus`).
  - `fc: 'ink'` for dark rubber/tyres -> use derived `'rubber'` or `'deep'` tokens via `Ink.resolveColor`.
  - Inline drafting gaps or paper pill covers tripping `onLine` -> use `S.line(..., { noCut: true })` and hollow `S.cell(..., { hollow: true, fillAlpha >= 0.85 })`.
- **Files Modified in Wave 1:** `engine/riso.js`, `engine/ink.js`, `engine/looks.js`, `engine/micro.js`, `engine/parts.js`, `engine/tiles-core.js`, `engine/tiles-bio.js`, `out/asset-atlas/sections/01-foundations.js`, `out/asset-atlas/sections/02-primitives-micro.js`, `test/tiles-core.test.mjs`, `test/v3-engine-guardrails.test.mjs` (+ review harnesses/PNGs under `gemini-v1/v5-redesign/reviews/w1-{a,b,c}/`).
- **Verification Snapshot (2026-11-23):**
  - **Pure-Node suites:** **18/18 suites PASS** (`78/78` checks, `0` failures after all engine/test edits).
  - **Chrome verification (`flock` + `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000`):**
    - `W1-A` (`stage2-capture.mjs` re-run after final `S.label` & `02-primitives-micro.js` edits): 52 live stages (`01-foundations`, `w1a` APIs, `02` S.* cards) — `0` errors, `0` filters, `handWeights: ["600"]`, `s-brace` & `s-text-title` all gates `0` (`toneBehindText: 0`, `textOverlap: 0`, `onLine: 0`, `glowLeak: false`).
    - `W1-B` (`verify.mjs` across 16 stages `rose` + `night`): `0` errors, `0` across all gates (`onLine: 0`, `toneBehindText: 0`, `textOverlap: 0`, `outOfSafe: 0`, `regViolations: 0`, `flatBodies: 0`, `flatCards: 0`, `ungroundedPlots: 0`, `minFont: 34`, all 20 `leader` checks `inBounds: true`, `crosses: false`).
    - `W1-C` (`verify.mjs` across 12 live tiles `rose` + `night`): `0` errors, `0` across all gates (`toneBehindText: 0`, `flatBodies: 0`, `flatCards: 0`, `ungroundedPlots: 0`, `regViolations: 0`, `issues: 0`).
    - Browser cleanup: `no-chrome` verified after every Chrome run.

---

## Wave 2: Motion FX, Cues, Lesson `?`/Cuts & Net Details (25 items)
- **Status:** `[SIGNED OFF]`
- **Date / Orchestrator Thread:** `2026-11-24` / `6faf5899-97d9-4851-a962-59cc03e1b6c1`
- **Worker Threads:**
  - `W2-A`: [W2-A Stage 1: Ink.cue Overhaul (glow, spotlight, annotate, travel)](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3Add412d3a-fb38-4704-a5f4-2d1830181171%3Adelegate-task%3Aw2-a-stage1-v1)
  - `W2-B`: [W2-B Stage 1: Ink.fx, Ink.motion & Shared V4 ? Mark](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3Add412d3a-fb38-4704-a5f4-2d1830181171%3Adelegate-task%3Aw2-b-stage1-v1)
  - `W2-C`: [W2-C Stage 1: Lesson qMark/Cuts & detail-net (tokens, attention)](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3Add412d3a-fb38-4704-a5f4-2d1830181171%3Adelegate-task%3Aw2-c-stage1-v1)
- **Locked 3-Variant Prototype Picks (User Approved):**
  - **`cue.glow` & `cue.spotlight` (light/dark unified):** **A · Neon only** — symmetric C1 glow ladder in `rose` & `night`, zero felt rings/circles, unified `0.45` sibling dim (ancestor `live: 0, hasLiveChild: true, dim: 1` preserved), all overlay marks wrapped in `S.g({ dim: false })`.
  - **`cue.annotate` & `cue.travel`:** **Annotate B · Pastel tag callout** (44 px `S.tag` pill + 4 px `c3` bounded `Ink.micro.leader` + wax `underline` accent) + **Travel C · Lit wire + B paper flag** (6 px guide wire + lit `c3` traveled wire via `S.focusGlow`, crayon bead on paper ring, 54 px `c3`-rimmed paper flag on stem, 60 px arrival flag + target rim glow, default `dur: 1.4 s`, `0.12 s` fade-in).
  - **`fx.pulse` & `fx.bluntArrow`:** **Round 3 Option 3 · Ripple + gene** — shape-aware broken spreading ripple rings (`box` rounded outline or `point` arcs) + animated generic `fx.bluntArrow` built on W1 `micro.bluntArrow` (draw-on `0..0.55` -> `easeBack` T-bar snap `0.50..0.70` -> `17 px` recoil -> settle `0.60..1.0`, returns `{ pts, done, quiet }`).
  - **Shared V4 `?` Mark (`fx.ponder` + `lesson.js` `qMark()`):** **C · Cloud stamp** — scalloped 7-bump crayon cloud (`S.cell`) + 2 trailing `S.pip` dots + hand-drawn `?` hook/dot (`'deep'` on `night`, `'ink'` on `rose`/mock), unified across `Ink.fx.qMark`, `fx.ponder` (`0.86` veil + stock card + `S.focus({ style: 'none', dim: 0.30 })`), and `lesson.js` `qMark()` / `QDRAW.{bubble, pause}`.
  - **`fx.dualSync`, `fx.basisShear`, `fx.gridWarp`:** **Round 2 B + C wax trail + A `det` tag** (wax trail + dashed ahead + paper readout pill + optional twin gauges; enlarged `0.36×` shear + faint ghost grid + optional `shape: 'F'|'house'|'unit'` + `det` `S.tag` + pinned `i`/`j`; zoomed `0.27×` `gridWarp` + identity ghost).
  - **`Ink.detail.tokens`, `Ink.detail.attention` & `lesson.js`:** **B / B / B + crayon `S.tag` on `CALCDRAW.curve`** (`tokens` vertical `S.tag` + `Ink.micro.cell` columns with multi-tier pills & narrow-box row fallback; `attention` normalized `S.bar` split by weights + tiered key pills + `sum = 1.00` `dimLine`; `lesson.js` `QDRAW` stock-card drafting bubble + `deep` pause scrim/card, `CALCDRAW.curve` `dimLine` + hollow `S.pip` + `c3` `S.tag`, viewfinder `Ink.lessonCutFrame`).
- **New / Updated APIs & Helpers (for Waves 3–5):**

| Symbol | File & Line | Signature & Options | Purpose / Notes |
|---|---|---|---|
| `Ink.cue.*` (`glow`, `spotlight`, `mark`, `annotate`, `travel`, `appear`, `camera`, `fx`) | `engine/cue.js:27,368,452,506,549,794,853-1025` | `VERB_SPECS.travel.dur = 1.4`; `glow` / `spotlight`: symmetric `live = p`, `dim = 0.45`, `{ rim: true\|false }` (`overlay` rim via `S.focusGlow`, zero felt circles); `annotate`: `{ side, size: 44, c: 'c3', accent: true\|false, math }`; `travel`: `{ dur: 1.4, c: 'c3', carry, hold }` (lit wire + 54 px mid-flight / 60 px arrival paper flag; `trail` dot option retired); `mark`: delegates to W1 `Ink.micro.marker` | Symmetric `rose`/`night`; all overlay marks wrapped in `S.g({ dim: false })`; ancestor `live: 0, hasLiveChild: true, dim: 1` and numeric-literal carry ban preserved |
| `Ink.fx.qMark` **(NEW SHARED)** | `engine/fx.js:309,416` | `Ink.fx.qMark(S, cx, cy, r, { style: 'cloud'\|'coin'\|'neon', a: 1, c\|badgeC: 'c3', pips: true, live })` -> `{ cx, cy, r, box }` | Canonical V4 `?` mark (default `'cloud'` / `'C'`, aliases `'A'`/`'B'`); `'deep'` glyph on `night`, `'ink'` on `rose`/mock; all shapes inside `withReg`; delegated to by `lesson.js` `qMark()` |
| `Ink.fx.*` (12 upgraded FX) | `engine/fx.js:511,592,678,776,885,1009,1299,1889,1934,1990,2058,2088` | `dualSync` (`:511`: `{ gauges, value, gap, r, carry }` -> `{ start, end, marker, pts, fillFrac }`); `pulseCascade` (`:592`: `{ wake }`); `sweep` (`:678`: `{ glow: 0.3\|false }`, paper wash + dashed cut); `basisShear` (`:776`: `unit = 0.36×`, `{ origin: [0.30, 0.66], ghost, shape: 'F'\|'house'\|'unit', shapeScale: 0.55, labels, showDetTag, detTagAt }`); `condCrop` (`:885`: wax `S.bar` + pill); `ponder` (`:1009`: `{ scrimAlpha\|scrim: 0.86, dim: 0.30, r }` -> `{ cx, cy, box, card, mark }`); `bluntArrow` (`:1299`: `{ from, to, route: 'elbow', gap, r, recoil: 17 }` -> `{ pts, done, quiet }`); `travel` (`:1889`: `{ padFrom, padTo, trail: 'dash', carry\|label }`, edge-trimmed); `dock` (`:1934`: organic ligand + `{ guide, ripple }`); `lens` (`:1990`: `{ rays, frame }`); `pulse` (`:2058`: broken spreading ripples -> `{ x, y, s, r, reach }`); `gridWarp` (`:2088`: `U = 0.27×`, `u: [-3,3], v: [-2,2]`, `{ ghost, unitCell, vectors }`) | All composable, zero hardcoded domain text, zero raw hex / `Math.random` / `off: true` / `offX` / `offY`; all shapes strictly inside `withReg(S, ...)` with mock-safe fallbacks |
| `Ink.motion.spring` & `E.spring` | `engine/fx.js:1376,1386,1845` | `Ink.motion.spring(t, { damp: 6, freq: 1.25 })`; `Ink.motion.E.spring(t)` | Exact `0` at `t=0` and `1` at `t=1` (peaks ~1.12); all prior `Ink.motion` exports preserved |
| `Ink.lessonCutFrame`, `qMark`, `QDRAW`, `CALCDRAW`, guards | `engine/lesson.js:279,1260,2331,2433,2526,2534,2578,2640,2867,2906,3097,3158-3159` | `qMark(S, cx, cy, r, a, opts)` (delegates to `Ink.fx.qMark(..., { style: 'cloud' })` with identical local `cloudPts` fallback); `Ink.lessonCutFrame(S, box, { name, index, total, c: 'c3', a, seed, k })` -> inner box; `QDRAW.bubble` (stock card + `c3` tab + elbow leader + `qMark`); `QDRAW.pause` (`deep` 0.8 scrim + stock card + `qMark` + `S.focus({ style: 'none', dim: 0.30 })`); `CALCDRAW.curve` (`dimLine` + hollow `S.pip` + `c3` `S.tag` on riso); `softGlow` (`S.focusGlow` in `archDraw`/`partGlow`, with `S.focus({ dim: 1 })` in `drawFrame`/`drawFilm`); cold-test guards in `FOVER.fanWave` (`:2433`) & `ABLOCK.curve` (`:2331`) | `Ink.lessonInternals` also exports `qMark`, `cloudPts`, `cutFrame`, `QDRAW`, `CALCDRAW`; `drawPass` uses `S.plotBox`; `drawOpCard` tags use `rot: 0`; `lessonArrow`/`lessonDimLine` include fallback when `micro.js` is not loaded |
| `Ink.detail.tokens`, `Ink.detail.attention` | `engine/detail-net.js:734-749,777,1111` | `tokens(S, box, { names\|words, dims: 4, values, focused, live, main\|c: 'c1', altC: 'c4', fontSize, layout: 'auto'\|'columns'\|'rows', showValues, stripGap, stripW, preserveCase: true, q, seed })`; `attention(S, box, { words, query, weights, main\|c, altC, arcC: 'c3', colors, prompt, showPrompt, showSum, fontSize, top, preserveCase, q, seed })`; helpers `v4Stage`, `signedVal`, `tierPills` | Real V4 stages render locked B token columns (`S.tag` + `Ink.micro.cell`, narrow-box / `stripW` row fallback) and softmax split `S.bar` + tiered pills + `sum = 1.00` `dimLine`; preserves backward-compatible `parts` keys (`token-<i>`, `token-<i>/strip`, `arc-<q>-<i>`) and Node mock fallback |

- **Stale Pattern -> Use Instead (MANDATORY for Waves 3–5):**
  - `cue.glow` / `cue.spotlight` `!dark`-only circle rings or `dark`-only `live` gating -> **REMOVED**; both verbs are symmetric across `rose` & `night` (`0.45` dim, filter-free C1 glow).
  - Bare flat `c3` disc `?` circles in `fx.ponder` or `lesson.js` -> **REMOVED**; call `Ink.fx.qMark(S, cx, cy, r, { style: 'cloud', ... })` (or `lesson.js` `qMark()` which delegates to it).
  - Weak `0.55`/`0.72` pause/ponder scrims that leave HTML KaTeX bright -> **REMOVED**; use `fx.ponder` (`0.86` veil) / `QDRAW.pause` (`deep` `0.80` scrim) + `S.focus({ style: 'none', dim: 0.30 })` so HTML KaTeX dims too.
  - Plain `ringReg` circle pulses, static bare `bluntArrow` lines, center-to-center `fx.travel` overlapping node labels, crude trapezoid `fx.dock`, and hand-rolled 4-ellipse glows in `lesson.js` -> **REMOVED**; use Wave 2 `Ink.fx.{pulse, bluntArrow, travel, dock, dualSync, basisShear, gridWarp}` and `S.focusGlow`.
  - Unprotected cue overlays fading under active focus cues -> wrap overlay marks in `S.g({ dim: false })`, and call `Ink.micro.beginFrame(S)` per frame before placing `micro.leader`/`micro.label`.
  - Tilted `rot: ±1.5` `detail.tokens` strips and overlapping parabolic `detail.attention` lines -> **REMOVED**; use Wave 2 `Ink.detail.tokens` (columns) and `Ink.detail.attention` (softmax split bar).
- **Files Modified in Wave 2:** `engine/cue.js`, `engine/fx.js`, `engine/lesson.js`, `engine/detail-net.js`, `test/v2-visual-engine.test.mjs` (+ review harnesses/PNGs under `gemini-v1/v5-redesign/reviews/w2-{a,b,c}/`; Atlas sections `04`/`07` and `dist/inkpress/` intentionally deferred to Wave 5).
- **Verification Snapshot (2026-11-24):**
  - **Pure-Node suites:** **18/18 suites PASS** (`0` failures: `78/78` `node:test` cases + all harness suites `forms1` 64/64, `forms2` 61/61, `forms3` 72/72, `lesson` 26/26, `openings` 10/10, `patterns` 32/32, `profile` 5/5, `recipes` 193/193, `story` 34/34, `tour` 7/7) + 9/9 cold-test guard checks (`FOVER.fanWave` missing `W`, `ABLOCK.curve` degenerate bounds/unknown `fn`).
  - **Chrome verification (`flock` + `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000`):**
    - `W2-A`: 22 live Atlas stages (`rose` + `night`) — `0` page errors, `0` filters, fixed prior `annotate` collision & `travel` `onLine` hits.
    - `W2-B`: 62 live stages (`rose` + `night`) — `0` errors, `0` filters, `0` across all layout/lint gates (`toneBehindText`, `flatBodies`, `flatCards`, `ungroundedPlots`, `regViolations`, `onLine`, `textOverlap`, `smallText`), `glowLeak: false`, `handWeights: ["600"]`, `minFont: 36`, live `lesson.js` `qMark()` -> `Ink.fx.qMark` delegation verified (2 calls).
    - `W2-C`: 22 live frames (`rose` + `night`) — `0` errors, `0` filters, `0` across all probe gates, `glowLeak: false`, `handWeights: ["600"]`, `minFont: 34`.
    - Browser cleanup: `no-chrome` verified clean.

---

## Wave 3: Forms, Story Motion Patterns & Tour (22 items)
- **Status:** `[SIGNED OFF]`
- **Date / Orchestrator Thread:** `2026-11-24` / `3cde098c-3305-43c2-8388-ec4f4c225aa8`
- **Worker Threads:**
  - `W3-A`: [W3-A Stage 1: matrix, plot & table 3-Variant Prototypes](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A6d843c60-c229-4bb6-a4b4-64bdec79e1e6%3Adelegate-task%3Aw3-a-stage1-v1)
  - `W3-B`: [W3-B Stage 1: blocks, flow/snake, tree & whole 3-Variant Prototypes](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A6d843c60-c229-4bb6-a4b4-64bdec79e1e6%3Adelegate-task%3Aw3-b-stage1-v1)
  - `W3-C`: [W3-C Stage 1: Story Motion Patterns & tour 3-Variant Prototypes](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A6d843c60-c229-4bb6-a4b4-64bdec79e1e6%3Adelegate-task%3Aw3-c-stage1-v1)
- **Locked 3-Variant Prototype Picks (User Approved):**
  - **`W3-A` (`forms/{matrix,plot,table}.js`):**
    - `matrix/heat`: **B** crayon wash + **C** role labels (no `ROWS`/`COLS` keys); default **no readout**, opt-in `data.readout: 'det'` (zero forced `\det A`).
    - `matrix/grid`: **A** tiles + **B** brackets + **C** role labels + **B** lit pill (no underline).
    - `matrix/multiply`: **A** enlarged & recolored operands (`rose` & `night`).
    - `plot/scatter`: **A** lit trend + W1 glow/fade focus (zero felt circling).
    - `plot/bar`: **B** crayon columns (upward y-axis direction fixed).
    - `plot/projections`: **C** rug ruler with dimmed `{ c: 'c3', wash: true }` spread band + dark-rimmed `S.pip` + `Ink.boxMetrics` small-window scaling + clearest-corner angle chip.
    - `table/typed`: **A** ledger rules; `table/calc`: **A lighter** (`0.05` `c3` wash + `c1` bars); `table/lookup`: **R1** quiet mute 4B hollow `S.cell` row frame + `c4` header underline + single crossing glow.
  - **`W3-B` (`forms/{blocks,flow,tree,whole}.js`) — frozen as L0 overview / structural cards per Path A / [V5.1-ROADMAP.md](V5.1-ROADMAP.md):**
    - `whole/grid` + `tree/topdown`: **A** plain labels, W1 glow+fade replacing circling, `tree` shallow-tree `topPad` headroom.
    - `flow/snake`: **A** verb on the arrow via optional `steps[i].via` (question line removed).
    - `blocks` pipeline: **A** pictures + names centered; `blocks/op`: **C** pictogram disc (`+`, `×`, `ReLU`, `softmax` + text fallback); `blocks/bars`: **C** rows -> stacked whole.
  - **`W3-C` (`patterns/*.js`, `engine/tour.js`):**
    - `pat-compare-two`: **C** drafting plate + split timed.
    - `pat-follow-one`: **B** at `0.55` glow + `Ink.fx.qMark` `?` cloud; Stop 1 `1/3` pill above `PEOPLE` + centered bottom dot; collinear center-to-center `edgeOut` branch wire (`PEOPLE → ILL`) & centered `pulse` ripple.
    - `pat-build-up`: **A** glow+fade + `S.g({ reg: true })` badge fix.
    - `pat-worked-calc`: **C**; `pat-one-driver`: **C** responsive 3-up static via `Ink.boxMetrics`/`Ink.layoutBoxes`; `pat-break-it`: **C** body + **B** control.
    - `pat-tour`: **C** lit route + clean `1/2` / `2/2` editorial step counter with `c3` wax underline (no progress dots).
- **New / Updated APIs & Helpers (for Waves 4–5):**

| Symbol / Module | File & Line | Signature & Options / Notes |
|---|---|---|
| Responsive sub-window kit (`Ink.boxScale`, `Ink.boxMetrics`, `Ink.fitBox`, `Ink.layoutBoxes`, `spec.fit`) | `engine/story.js:374,388,426,457,537,551,635` | `boxMetrics(box, ctx, opts)` -> box-aware `lerp`/`pip`/`tagPadX`/`tagPadY`/`w`; `fitBox(box, opts)` & `layoutBoxes(box, n, opts)` avoid fixed large-stage cramming in sub-windows; `formIn` applies `spec.fit`/`form.aspect`; `partBoxes` `tag` includes `padX`/`padY` |
| Upstream contrast (`S.crayon` `wash`, dark-rimmed `S.pip`, `_kind: 'counter'`) | `engine/riso.js:380-418,497-505`, `engine/ink.js:1710-1740,2164,3898-3907` | `R.crayon(..., { wash: true, edge })` / `S.crayon(..., { wash, edge })` dim background washes behind foreground points; `R.pip` / `S.pip(..., { lc })` draw dark 4B-rimmed rich-pigment pips; `S.tag(..., { _kind })` + `kind === 'counter'` exempts `1/2` tour counters from `inlineSlashFractions` |
| `matrix` (`grid`, `multiply`, `heat`) | `forms/matrix.js:5-18,41,154-280,359-425` | `rows`/`cols` `AXIS_META` (`names`, `role`) + `rowRole`/`colRole` aliases; `data.readout: 'det'` opt-in on `2×2`/`3×3` `heat` (no forced `\det A`); crayon washes replacing flat bands/tones |
| `plot` (`scatter`, `bar`, `projections`) | `forms/plot.js` (`L344-345` quiet mark guard) | W1 glow+fade focus (zero circling); upward `bar` y-axis fix; `projections` uses `{ c: 'c3', wash: true }` spread band + `Ink.boxMetrics` sub-window scaling + clearest-corner angle chip |
| `table` (`typed`, `lookup`, `calc`) | `forms/table.js:8,235-256` | `S.table` ledger rules; `lookup` hollow `S.cell` row frame (`mute`) + `c4` header underline + single crossing glow; `calc` light `0.05` `c3` crayon wash |
| `blocks`, `flow`, `tree`, `whole` (+ `dist`, `scale`, `vectors` scaling) | `forms/{blocks,flow,tree,whole,dist,scale,vectors}.js` | `flow` `steps[i].via` (`max: 14`); `blocks/op` `{ text }` pictograms + `blocks/bars` stacked whole; `tree` shallow-tree `topPad` headroom; `whole` glow+fade; responsive `boxMetrics` scaling across forms |
| Story patterns & `Ink.tour` | `patterns/{build-up,follow-one,compare-two,one-driver,break-it,worked-calc}.js`, `engine/tour.js:176-238,627,809` | Soft glow (`0.55` in `follow-one`), `Ink.fx.qMark` `?` cloud, collinear `edgeOut` branch wires, responsive `one-driver` 3-up panels via `Ink.layoutBoxes`, crisp `1/2` `drawStepStrip` counter + lit `tour` route |

- **Stale Pattern -> Use Instead (MANDATORY for Waves 4–5):**
  - **Foreground points/marks over heavy same-hue washes** -> **BANNED** (codified in `DESIGN.md §11` & `00-MASTER-CONTEXT.md §3`); dim background washes with `S.crayon(pts, { c, wash: true })` and rely on dark-rimmed `S.pip`. Check figure-ground contrast proactively in both `rose` & `night`.
  - **Hardcoded large-stage margins/radii inside sub-windows** -> use `Ink.boxMetrics(box, ctx)` / `Ink.boxScale(box)` and `Ink.fitBox` / `Ink.layoutBoxes` / `spec.fit`.
  - **Forced `\det A` on `matrix/heat`**, flat `0.16` table/matrix highlight bands, felt circling in `plot`/`whole`/`build-up`, and vertical-shortcut branch wires instead of collinear `edgeOut` -> **REMOVED**.
  - **Scope / Deferred to Wave 5 (`V5.1-ROADMAP.md`):** `blocks`/`flow` are frozen as L0 overview/structural forms (deep-teach workflows belong in `ink-lesson` / `ink-motion` / `V5.1` physical-intuitive bricks); dishonest Atlas C3 specs in `out/asset-atlas/sections/03-parts-stickers-tiles.js` (`blocks-bars` softmax, `flow-row`) & `06-forms-patterns.js` (`flow-snake`), `badges.test.mjs` / `plot-projections` alignment check & `engine/tiles-core.js` `tally`/`line` small-shape offset (`reg`) reconcile, and `w3c-s2-tour` zoomed-midframe `outOfSafe` framing remain scoped for Wave 5 (`03..07` Atlas sweep).
- **Files Modified in Wave 3:** `engine/riso.js`, `engine/ink.js`, `engine/story.js`, `engine/tour.js`, `forms/{blocks,dist,flow,matrix,plot,scale,table,tree,vectors,whole}.js`, `patterns/{break-it,build-up,compare-two,follow-one,one-driver,worked-calc}.js`, `DESIGN.md`, `gemini-v1/v5-redesign/{00-MASTER-CONTEXT.md,V5.1-ROADMAP.md}`, `test/{badges,openings,story}.test.mjs` (+ review harnesses/PNGs under `gemini-v1/v5-redesign/reviews/w3-{a,b,c}/`).
- **Verification Snapshot (2026-11-24):**
  - **Pure-Node suites:** **18/18 test files PASS** (`0` failures: `78/78` `node:test` cases including `DESIGN.md` guardrails, plus per-file suites `forms1` 64/64, `forms2` 61/61, `forms3` 72/72, `lesson` 26/26, `openings` 10/10, `patterns` 32/32, `profile` 5/5, `recipes` 193/193, `story` 35/35, `tour` 7/7).
  - **Chrome Stage 2 verification (`flock` + `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000`):**
    - `W3-A` ([reviews/w3-a/stage2-gates.json](reviews/w3-a/stage2-gates.json)): 52 stages (`rose` + `night`), `0` `pageErrors`/`errors`/`filters`, `forcedHeatDet: false`, `toneBehindText: 0`, `flatBodies: 0`, `flatCards: 0`, `ungroundedPlots: 0`, `textOverlap: 0`, `outOfSafe: 0`, `regViolations: 4` (`2+2` on static `form-plot-line`), `glowLeak: false`, `minFont: 36`.
    - `W3-B` (`reviews/w3-b/stage2-gates.json`): 48 stages (`rose` + `night`), `0` across all gates (`pageErrors`, `errors`, `filters`, `regViolations`, `toneBehindText`, `flatBodies`, `flatCards`, `ungroundedPlots`, `textOverlap`, `outOfSafe`, `issues`), `glowLeak: false`, `minFont: 34`.
    - `W3-C` (`reviews/w3-c/stage2-gates.json`, post-final-fix): 40 stages (`rose` + `night`), `0` `pageErrors`/`sceneErrors`/`filters`, `0` across `toneBehindText`, `flatBodies`, `flatCards`, `ungroundedPlots`, `unpenciledHand`, `inlineSlashFraction`, `regViolations`, `textOverlap`, `smallText`, `glowLeak: false`, `minFont: 36`, `outOfSafe: 0` on 38/40 frames (`5+5` on zoomed `s2c-4-rose`/`night` only).
    - Browser cleanup: `no-chrome` verified clean.

---

## Wave 4: Flagship 3-LOD Components & `attentionGeometry` Code Split (8 items -> 9 flagship components)
- **Status:** `[SIGNED OFF]`
- **Date / Orchestrator Thread:** `2026-11-24` / `c225579a-d8dd-473c-aa00-6c433566cb98`
- **Worker Threads (Stage 2):**
  - `W4-A`: [W4-A Stage 2: Production Bio Flagships (tissueSpecimen, phasePortrait...](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3Ae21eee18-92ed-41a4-9011-16d24b0abfeb%3Adelegate-task%3Aw4-a-stage2-prod-v1)
  - `W4-B`: [W4-B Stage 2: Production DL Flagships, attentionGeometry Split & engi...](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3Ae21eee18-92ed-41a4-9011-16d24b0abfeb%3Adelegate-task%3Aw4-b-stage2-prod-v1)
  - `W4-C`: [W4-C Stage 2: Production Stats Flagships (bayesPopulation, rocLinked)](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3Ae21eee18-92ed-41a4-9011-16d24b0abfeb%3Adelegate-task%3Aw4-c-stage2-prod-v1)
- **Locked 3-Variant Prototype Picks (User Approved):**
  - **`tissueSpecimen` (`W4-A` R4):** **A (`niche` + external `µm` rulers + INSIDE NICHE panel) & B (`histo` pure H&E slide)** — multi-crypt riso H&E slide ported from `gemini-v1/v4-sets/set2-pathology/page-01-slide-to-stains.html` in rose stain inks on both `rose` & `night` (dark `deep` mat), distinct purple `fibroblast` swatch/bar slice + bright teal `night` LOD `S` T-cell pips, LOD-invariant `nT = 31` (`31 · 31 · 31`).
  - **`toggleSwitch` (`W4-A`):** **A · Stacked** — V4 circuit band with W1 `Ink.micro.bluntArrow` + S-curve with bistable wash band + `phasePortrait` toggle inset (`lacI`/`tetR` or custom `genes`).
  - **`phasePortrait` (`W4-A`):** **A · Calm Quiver** — `10×4` quiver at 0.6, top nullcline key row, grounded `S.plotBox`, `v(t)` trace card, stacked KaTeX `\dot{v}=0`/`\dot{w}=0`, `I=0` ghost, lit end pips, both `'fhn'` & `'toggle'` modes.
  - **`attentionScores` (`W4-B` R2, NEW SPLIT):** **C · Squeeze Gauges (enlarged)** — raw wash vs scaled wax bars on one zero-centred track, `softmax` weight gauges, winner glow `0.35`, stacked `\dfrac`.
  - **`attentionMap` (`W4-B` R2, NEW SPLIT):** **C1 · Map + Blend · Soft Glow (`0.35`)** — centered origin + unit circle in both grounded plot cards (`q·k_i` & tip-to-tail `y = \sum w_i v_i`), output arrow + `y` chip at glow `0.35`, `k_2` clear of y-axis.
  - **`attentionGeometry` (`W4-B` wrapper):** Thin composable wrapper delegating to `attentionMap` + `attentionScores` via `Ink.comp.render` (with pre-Wave-5 single-file fallback).
  - **`convWindow` (`W4-B` R2):** **B · Kernel Over Products** — grounded `S.plotBox` cards for `INPUT` (+ `PATCH` tag under window), `KERNEL` over `PATCH × KERNEL`, `Σ` brace + chip -> lit `FEATURE MAP` cell via gutter elbows, W1 `Ink.micro.cell`, toggleable `parts` / `showProducts`.
  - **`engine/comp.js` direct `o.focus`:** Symmetric Wave 1 C1 glow (`live = 1`) with dry-run `dryProxy` (`:415`) + `cullProxy` (`:400`) clip-lift on both `rose` & `night` (`!dark`-only `S.circle` felt ring removed) + `_inkCompDepth` `live` inheritance (`:637-654`) for nested compositions.
  - **`bayesPopulation` (`W4-C` R2):** **Rare (`p < 0.12`): C2 · Condition Hues, uncropped (`crop: 0`)** + **Common (`p >= 0.12`): R1 B · Unit-Square Area Mosaic** (`layout: 'auto' | 'flow' | 'mosaic'`, zero hardcoded screening copy).
  - **`rocLinked` (`W4-C` R2):** **B2 · Focus Tag + Rejected-Side Shade** — `c3` focus-hue `\tau` tag tethered to lit ROC pip, denser FP crayon over TP wash, faint FN/TN hatch left of `\tau`, `c4` `AUC` pill off `c1` wash.
- **New Composable Component Registry (MUST wire `attention-scores.js` & `attention-map.js` into `fig.html`, `lesson.html`, `cli/bundle.mjs`, `out/asset-atlas/index.html` in Wave 5!):**

| Component ID | File & Line | Standalone Parts / `parts` / Configurable Options |
|---|---|---|
| `attentionScores` **(NEW SPLIT)** | `engine/comps/dl/attention-scores.js:219` (`.card.md` 15 lines) | `parts`: `['raw', 'scaled', 'weights']`; options: `q1`/`q2`/`q`, `K`, `dk`, `queryLabel`, `keyLabels`, `columnLabels: { raw, scaled, weights }`, `ops: { softmax }`, `formula`, `showFormula`; states: `base`, `shift`, `neg`; readouts: `{ q, raw, scaled, exp, Z, w, best }` |
| `attentionMap` **(NEW SPLIT)** | `engine/comps/dl/attention-map.js:333` (`.card.md` 14 lines) | `parts`: `['plane', 'blend']` (either standalone); options: `q1`/`q2`/`q`, `K`, `V`, `dk`, `queryLabel`, `keyLabels`, `valueLabels`, `outLabel`, `planeLabel`, `blendFormula`, `showProjections`; states: `base`, `shift`, `neg`; readouts: `{ q, raw, scaled, w, chain, y, blendTipPx, tipErrorPx }` (`tipErrorPx < 0.5`) |
| `attentionGeometry` (composable preset) | `engine/comps/dl/attention-geometry.js:388` (`.card.md` 14 lines) | Composes `attentionMap` + `attentionScores`; `parts`: `['plane', 'scores', 'blend']` (`'map'` = plane + blend); forwards all `attentionScores`/`attentionMap` options + `showFormula`; pre-Wave-5 single-file fallback |
| `convWindow` | `engine/comps/dl/conv-window.js:330` (`.card.md` 14 lines) | `parts`: `['input', 'kernel', 'products', 'map']`, `showProducts: true` (`false` reflows without products card); `labels: { input, patch, kernel, products, map, sum }` (legacy `inputLabel`); `image`, `kernel`, `at`, `showAllMap`, `dim`; `Ink.comp.convWindowLayout(box, state, size)` |
| `tissueSpecimen` | `engine/comps/bio/tissue-specimen.js:728` (`.card.md` 14 lines) | `parts`: `['specimen', 'niche', 'network', 'scale', 'pips', 'annotations']` + `niche`/`pips`/`showNetwork`/`showScale`/`showAnnotations`; `radiusUm`, `maxUm`, `stain` (`he\|dab\|fluo`), `seed`, `unit` (`µm`), `scaleUm`, `card`, `labels`; states: `tight`, `mid`, `wide`, `histo`; helpers `tissueChannels`, `tissueFrame`, `drawRasterMap`, `findNucleusCrop` |
| `phasePortrait` | `engine/comps/bio/phase-portrait.js:188` (`.card.md` 13 lines) | `parts`: `['plane', 'quiver', 'nullclines', 'trajectory', 'trace']`; `mode` (`fhn\|toggle`), `I`, `showTrace`, `showQuiver`, `u`, `branch`, `card`, `labels: { x, y, t, driver, vNull, wNull }`; states: `rest`, `bifurcation`, `spiking`, `toggle` |
| `toggleSwitch` | `engine/comps/bio/toggle-switch.js:198` (`.card.md` 13 lines) | `parts`: `['circuit', 'bifurcation', 'phaseInset']`; `u`, `dir`, `showPhaseInset`, `card`, `genes` (`['lacI', 'tetR']`), `proteins`, `inducerLabel`, `driverSym`; states: `low`, `jumped`, `hysteresisHigh`, `resetLow` |
| `bayesPopulation` | `engine/comps/stats/bayes-population.js:695` (`.card.md` 15 lines) | `layout`: `'auto' \| 'flow' \| 'mosaic'`; `prior\|p`, `tpr\|sens`, `fpr\|spec`, `popCount\|totalCount`, `crop` (`0` default); `conditionLabel`, `positiveLabel`, `negativeLabel`, `testLabel`, `testNegLabel`, `tpLabel`, `fpLabel`, `fnLabel`, `tnLabel`, `unitLabel`; `parts`: `['population', 'tree', 'posterior', 'formula']`; states: `rare`, `cropped`, `common`, `commonCropped`; `.geom(box, state, size)` |
| `rocLinked` | `engine/comps/stats/roc-linked.js:366` (`.card.md` 14 lines) | `parts`: `['dist', 'roc']` (either fills box standalone); `muNeg`, `muPos`, `sd`, `tau`, `trail`, `showAuc`; `labels: { positive, negative, score, tp, fp, fn, tn, tpr, fpr, auc, tau }`; states: `low`, `mid`, `high`; `.geom(box, state, size)` |
| `Ink.comp.render` focus & nesting | `engine/comp.js:400,415,637-741` | `cullProxy`, `dryProxy`, nested `_inkCompDepth` `live` inheritance, symmetric `live: 1` clip-lift focus without felt ring |

- **Files Modified / Added in Wave 4:**
  - Production engine/comps: `engine/comp.js`, `engine/comps/bio/{phase-portrait,tissue-specimen,toggle-switch}.{js,card.md}`, `engine/comps/dl/{attention-scores,attention-map,attention-geometry,conv-window}.{js,card.md}` (`attention-scores.*` and `attention-map.*` NEW), `engine/comps/stats/{bayes-population,roc-linked}.{js,card.md}`.
  - Tests & Ledger: `test/v2-visual-engine.test.mjs` (added `attentionScores` & `attentionMap` to `FLAGSHIPS` + readouts, updated `o.focus` assertion to 0 felt rings + `live: 1`), `gemini-v1/v5-redesign/PROGRESS-AND-NEW-APIS.md` (+ Stage 1/2 harnesses/PNGs/gates under `gemini-v1/v5-redesign/reviews/w4-{a,b,c}/`).
- **Verification Snapshot (2026-11-24):**
  - **Pure-Node suites:** **18/18 suites PASS (0 failures)**:
    - `node --test`: `v4-engine`, `v3-engine-guardrails`, `v2-visual-engine`, `tiles-core`, `tiles-bio`, `detail-net`: **51/51 pass** (`0` fail, `0` skipped); `detail-tissue`: **8/8 pass**; `catalog-cli`: **9/9 pass**.
    - Standalone scripts: `forms1` **64/64**, `forms2` **61/61**, `forms3` **72/72**, `patterns` **32/32**, `lesson` **26/26**, `tour` **7/7**, `story` **35/35**, `openings` **10/10**, `profile` **5/5**, `recipes` **193/193**.
  - **Stage 2 Live Chrome verification (`flock` + `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000`):**
    - `W4-A` (`reviews/w4-a/stage2-gates.json`, 28 stages): `0` across all layout/lint gates, `glowLeak: false`, `minFont: 34`, `lodCounts: [31, 31, 31]`, rawColor/MathRandom `0`, cards 13–14 lines.
    - `W4-B` (`reviews/w4-b/stage2-gates.json`, 34 stages): `0` across all layout/lint gates (`236` math items, `0` filters/tonePatterns/rawHex/MathRandom), `glowLeak: false`, `minFont: 34`, cards 14–15 lines.
    - `W4-C` (`reviews/w4-c/stage2-gates.json`, 24 stages): `0` across all layout/lint gates (`maxGlowAreaFrac: 0.053`, `glowLeak: false`, `minFont: 34`, `rawHexInComps: 0`, `mathRandomInComps: 0`), cards 14–15 lines.
    - Browser cleanup: `pgrep -af 'chrome|chromium'` confirmed `no-chrome` (only ambient `chrome-devtools-mcp` server processes).

---

## Wave 5: Atlas Sync, Visual Redesign (`R1-AA`, Hybrid Glow, `C1` Crayon, `Tag O`, Proportions), Pack (`dist/inkpress`) & Full QA
- **Status:** `[SIGNED OFF]`
- **Date / Orchestrator Thread:** `2026-11-25` / `34cdaae9-3939-4eb4-8fd8-9c58fe23a9c4`
- **Worker Threads (Stage 1 Visual Redesign + Stage 2 Global Propagation & QA):**
  - `W5-P2A`: [W5-P2A: Dark Theme Cyan-First Palettes + Hybrid Focus/Glow Confirmation](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A180626f3-3bae-4bfc-a2d3-bc0a893fef7c%3Adelegate-task%3Aw5-p2a-palettes-glow-v1)
  - `W5-P2B`: [W5-P2B: Plot Proportions/Scaling Audit + Dark Crayon Option-C Deep-Di...](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A180626f3-3bae-4bfc-a2d3-bc0a893fef7c%3Adelegate-task%3Aw5-p2b-crayon-scale-v1)
  - `W5-P2C`: [W5-P2C: Paler Table/Pill Tags (S.tag) Variety Sheet — Rose & Night (5...](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A180626f3-3bae-4bfc-a2d3-bc0a893fef7c%3Adelegate-task%3Aw5-p2c-tags-v1)
  - `W5-S2-CORE`: [W5-S2-CORE: Night R1-AA Palette, Hybrid Focus Glow, Dark Crayon C1 & ...](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A180626f3-3bae-4bfc-a2d3-bc0a893fef7c%3Adelegate-task%3Aw5-s2-core-v1)
  - `W5-S2-PLOTS`: [W5-S2-PLOTS: Plot Proportions/Scaling Propagation + Docs Refresh](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A180626f3-3bae-4bfc-a2d3-bc0a893fef7c%3Adelegate-task%3Aw5-s2-plots-v1)
  - `W5-S2-QA`: [W5-S2-QA: Pack dist/, 18 Node + 7 Serial Chrome Suites & Full 7-Secti...](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/thread:delegated-task:command%3Amcp%3A180626f3-3bae-4bfc-a2d3-bc0a893fef7c%3Adelegate-task%3Aw5-s2-qa-v1)
- **Locked Visual Redesign Picks (User Approved in Wave 5 Follow-Up):**
  - **Night Palette (`R1 order · AA-lifted`, `Sheet A6` / `PICK.md`):** `c1: #6880F1` (blue, subject), `c2: #4CC9F0` (cyan, opposer), `c3: #F8348D` (pink, answer/hero/focus), `c4: #B95AF7` (violet, control), `cat1..4 = [c3, c1, c2, c4]`; `paper: #15122B`, `paper2: #1F1A3D`, `ink: #F5EAD3`, `mute: #9D94BC` and Light `rose` unchanged. All four hues pass WCAG AA (`>= 4.61:1` on `paper` and `paper2`).
  - **Hybrid Focus Glow (`Rose Hybrid` + `Night Hybrid`, `Sheet A2`):** Theme-aware defaults `dim: 0.38` (`rose`) and `dim: 0.42` (`night`) in `engine/ink.js` (`engine/cue.js` `spotlight` sibling `dim: 0.45` symmetry preserved). Dispatched per element class (`disc`, `text`, `container`, `wire`, `body`, `outline`) without CSS/SVG filters: Rose uses `stockBase` gap + spot keyline on discs/cells, warm sunlit `textBacking` on text/KaTeX (`max(6, 0.18 × h)` vertical pad, skipped inside `S.tag` pills), crisp offset keylines on containers, 6-rung ladder on open wires, and 4-rung warm halo on bars/pips; Night uses luminous core + subtle `0.005` ambient pool + `litInk` on discs/text/KaTeX, `2 px` `litInk` hairline + 3-rung `NA_RIM` on containers, and tight 6-rung `NA` on wires/bars/pips.
  - **Dark Crayon (`C1 · Velvet Cross-Grain Oil-Pastel`, `Sheet B2`):** `crayonDark` in `engine/riso.js` uses pure `hue0`, `-24°/+12°` clipped wax passes (`o.rawA` opt-out for caller alpha scaling, `0.98` scaled cap), `pal.paper2` pin-tooth flecks, and `6` `litInk` sheen strokes (zero muddy `DEEP` flecks; Light `rose` unchanged).
  - **Tags (`CURRENT` in Light, `Tag O · Wax Underswoosh` in Dark, `Sheet C6`):** Light `rose` keeps `CURRENT` Soft Pastel pill + 4B edge + `6 px` `plateShadow`; Dark `night` uses pale `mix(hex, paper2, 0.84)` fill with zero outline, zero strokes behind text, and a bottom tapered `-60°` wax underswoosh (`tagBodyDark`), guarded by `tagSwooshOk` so thin decorative `S.tagBody` bars (`looks.js`, `lesson.js`) and padless coins (`fx.js`) do not emit a protruding swoosh.
  - **Plot Proportions & Scaling (`Sheet B1` Round 2):** `forms/blocks.js` (centered `Σ = 1.00`, solo `T` cap `460` / font `52`, `RAW` `0.11×T` bar, `SHARE` `0.20×T` bar + `padY = max(pad, 0.16×T)`), `forms/whole.js` (horizontal `bar` hugging `S.plotBox`), `forms/plot.js` + `engine/story.js` (`form.soloW` `1400 px` solo slot for `plot/bar`, `2.6×` column height cap, `projections` ruler/chip clearance), `forms/dist.js` (`0.46×` bell/hist cap), `engine/comps/dl/attention-scores.js` (capped track/row/bar/gauge proportions), `engine/comps/stats/roc-linked.js` (`gap: 64`, ROC-hugging card, `0.40×` bell cap, pinned ticks/`score`/`negative`/`positive` -> `0` `toneBehindText`).
- **New / Updated APIs & QA Fixes:**

| Symbol / Area | File & Line | Signature / Change & Notes |
|---|---|---|
| Night `R1 AA-lifted` palette tokens | `engine/tokens.json:20-36`, `engine/tokens.js`, `engine/looks.js:39-46`, `out/asset-atlas/{index.html,sections/01-foundations.js}` | Ships `c1 #6880F1`, `c2 #4CC9F0`, `c3 #F8348D`, `c4 #B95AF7`, `cat1..4 = [c3, c1, c2, c4]` (`engine/parked.js` `plum` left untouched) |
| `crayonDark` (`C1`), `tagBodyDark` (`Tag O`), `tagSwooshOk` | `engine/riso.js:411-458,1210-1258` | `crayon(pts, hue0, pal, { ..., rawA })` dispatches to `crayonDark` when `pal.dark`; `tagBody(box, hex, pal, { ..., swoosh })` dispatches to `tagBodyDark` only when `dark && tagSwooshOk(o, px, py, w, hh)` |
| Hybrid Focus Glow (`focusMark`, `textBacking`, `glowReach`) | `engine/riso.js:1135-1200`, `engine/ink.js:597-608,2720-2745` | Class-dispatched glow (`container`, `disc`, `body`, `outline`, `wire`) + Rose `textBacking(box, hex, pal, { k, transform })` with `max(6, Math.round(box.h * 0.18))` vertical padding + per-class `glowReach` (`glowAreaFrac <= 0.12`) |
| `form.soloW` variant solo width + proportions | `engine/story.js:300-305,349-371`, `forms/{blocks,dist,plot,whole}.js`, `engine/comps/{dl/attention-scores,stats/roc-linked}.js` | `resolve` copies `F.soloW` (number or `(data, variant) => number`) into `ctx.soloW` for centered wide solo slots (`plot/bar` = `1400 px`); capped heights/margins across forms & comps |
| QA Fixes (`labelFloat`, `micro` pips, `bayesPopulation`) | `engine/ink.js:3778-3779`, `engine/micro.js:1035`, `engine/comps/stats/bayes-population.js:394-409` | `labelFloat` treats `S.plotBox` grounds as drawn boxes; `Ink.micro` `isRiso(S)` projection foot uses `S.pip` (`0` `flatBodies`); `bayesPopulation` pins 3 header labels with `fixed: true` (`0` `textOverlap`) |

- **Checklist:**
  - `[x]` `lesson-chrome-preview` card removed from `07-motion-fx-cues-lesson.js` & `class-shell.css` link removed from `out/asset-atlas/index.html` (while preserving `engine/class-shell.{css,js}` & `lesson.html` for `--format class`).
  - `[x]` All 7 Atlas sections (`01..07`) updated with new split comps (`attentionScores`, `attentionMap`), matrix `rows`/`cols` examples & docs, `fx-gridWarp` zoom, `cue-travel`, `motion-easings-curves`, `lesson-cuts-guide`, `lesson-calc-q-styles`, `comp-lod-compare`, Night `R1 AA`, Dark Crayon `C1`, Dark `Tag O`, Hybrid Glow, and clean overlap-free card layouts (`01, 02, 04, 06, 07`).
  - `[x]` `cli/bundle.mjs`, `cli/kit.mjs`, `cli/catalog.mjs`, `fig.html`, `lesson.html`, `DESIGN.md`, `ENGINE.md`, `cards/index.md`, `plugin*/SKILL.md`, and `test/v4-engine.test.mjs` updated & synced.
  - `[x]` `node tools/index.mjs` & `node tools/pack.mjs` synced `dist/inkpress/` (`265` files, `4.7 MB`).
  - `[x]` 18/18 pure-Node suites + 7/7 serial Chrome suites + `window.__atlas.verifySection()` across `01..07` × `rose` & `night` ALL PASS (`0` errors, `no-chrome`).
- **Verification Snapshot (2026-11-25):**
  - **Pure-Node suites:** **18/18 suites PASS (`89/89` tests, `0` failures)**.
  - **Serial Chrome suites (`flock` + `TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000`):** **7/7 suites PASS (`18/18` tests, `0` failures)**: `badges` 1/1, `room` 3/3, `overlay` 2/2, `engine-opt` 8/8, `scale` 2/2, `cli` 1/1, `tools` 1/1.
  - **Asset Atlas Full Verification (`01..07` × `rose` + `night` = 366 stages):** **0** errors, **0** filters, **0** glow leaks (peak `0.0938 <= 0.12`), **0** text overlaps, **0** flat bodies, **0** flat cards, **0** unpenciled hand, **0** ungrounded plots, **0** tone-behind-text (`rocLinked` = 0); all 9 section/theme contact sheets + `atlas-overview-sheet.png` regenerated in `out/asset-atlas/verify/`.
  - **Browser cleanup:** `no-chrome` verified clean.
