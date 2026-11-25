# `$committee (mid)` (3-Lab Mid Board) Verdict — Non-Visual Reports & Engineering Plan

**Verdict: `PASS_WITH_CHANGES` (3/3 unanimous) — Approved to dispatch Neon Orchestrator 1 and Neon Orchestrator 2 under the mandatory adjustments and disjoint file ownership below.**

| Seat | Model | Weight | Verdict | Deciding Evidence |
|---|---|---:|---|---|
| **committee-1** | `claude-opus-5-5` (`xhigh`, Anthropic) | 33.3% | **`PASS_WITH_CHANGES`** | Verified core bugs at `44aee4b` (`chrome.mjs:212-221,286-289`, `cli/main.mjs:11`, `cli/lesson.mjs:495`, `lesson.js:1767,1964,2445`, `looks.js:280,304`, `pick.mjs:101->112`, `cards.mjs`). Caught 4 critical caveats: keep all 4 locked-look fonts (`?look=` runtime switch at `bundle.mjs:167`), declared-dependency pruning instead of fragile regex, `QPLAN` frame-order dependency in `lesson.js:2450-2460`, keep content hashing for `computeKitHash`, and run full parity gate. |
| **committee-2** | `gemini-4-neon-high` (`high`, Google) | 33.3% | **`PASS_WITH_CHANGES`** | Verified core bugs at `44aee4b`. Caught exact lines (`chrome.mjs:205-210`, `cli/lesson.mjs:496`), `tokens.json` lacks look `fonts` (`cli/meta.mjs:98-106`), `fast-bundle-proto.mjs` dropped `Space Grotesk` & `tourFrame` (`bundle.mjs:141`), `ink-catalog.mjs` imported `gemini-v1/` paths, and `test/lesson.test.mjs:52-57` still lints legacy `examples/lessons/cosine.js`. |
| **committee-3** | `gpt-6.2-sol` (`xhigh`, OpenAI) | 33.3% | **`PASS_WITH_CHANGES`** | Confirmed Chrome handshake/command lack deadlines (`chrome.mjs:179`), reproduced bracket-notation sticker pruning risk & 5/150 sampled parity limitation, confirmed `meta.mjs:92` token contract, and required host-wide 1-browser cap + preserving legacy boards + deferring frame-hash dedup until 150/150 frame parity is verified. |

---

## Mandatory Adjustments Baked Into Wave 2 Orchestrator Briefs

1. **Host-Wide Browser Concurrency Cap & Per-Command CDP Deadlines (`tools/chrome.mjs`):**
   - Add launch handshake deadline + per-command CDP timeout (`Page.captureScreenshot`, `Runtime.evaluate`, `Page.navigate`, etc.) with clean Chromium/FFmpeg teardown.
   - Add a cross-process file-lock semaphore (`INKPRESS_MAX_BROWSERS`, default `1` on Linux hosts `< 16 GiB` RAM or when swap is `0`) so concurrent builds serialize cleanly instead of OOM-killing the VM. Preserve `44aee4b` `TMPDIR` & `ENOTEMPTY` cleanup fixes.
2. **Safe Bundler Optimizations (`cli/bundle.mjs`, `engine/vendor/fonts.css`):**
   - Retain **all 4 locked-look font families** (`Space Mono`, `Big Shoulders Display`, `Space Grotesk`, `Shantell Sans`) so runtime `?look=plate|poster` never drops a font; drop ONLY the 4 parked-only families (`Fraunces`, `Bricolage Grotesque`, duplicate `Inter Tight`, `JetBrains Mono`).
   - Preserve `tourFrame` (`bundle.mjs:141`), keep full assets for dynamic custom `.slot.js` code, and prune `stickers.js` / `tour.js` / `tiles-*.js` / `detail-*.js` strictly from **declared form/spec metadata** (never fragile regexes that break dynamic/bracket calls or trigger silent plain-drawing fallbacks).
3. **Preserve Legacy v2 Boards & `test/lesson.test.mjs` Compatibility:**
   - Do NOT strip `engine/lesson.js:1-924` destructively while `examples/lessons/cosine.js` and `test/lesson.test.mjs` still use it; fix `ABLOCK.net` (`ctx.lay` guard at `:2210`), 4-input `workGeo`/`closeDot` (`:1767,1964,1989`), `FOVER.activate` explicit `plot` precedence (`:1849`), and `cli/lesson.mjs:496` `tEnd` pause-ramp avoidance.
   - Defer unsafe `QPLAN`-breaking frame-order tab-sharding and unverified frame-hash dedup; focus on safe `LOOKS.plate.usesInkBox = false`, `p.mathNodes` pruning & LRU caches, lazy `underPane`/sticker decode, `ctrl.destroy()`, and `IntersectionObserver` lazy page mount.
4. **Preserve Content Hashing & `ink tokens` Contract:**
   - Keep SHA-256 content hashing in `computeKitHash()` (no size/mtime `stat` shortcuts), only avoiding re-hashing identical unchanged vendor files safely or caching deterministically with `VERSION`.
   - Preserve exact `ink tokens` output (including `fonts` from locked looks).
   - Build clean production `cli/catalog.mjs` with **zero** imports from `gemini-v1/`.
   - In `cli/lesson-lint.mjs`, emit `WARN` (not breaking `FAIL`) for legacy v2 keys unless `--strict-v8` is set so existing `examples/lessons/cosine.js` tests keep passing.
5. **Centralized Verification & Repack:**
   - Orchestrators 1 & 2 run Node unit tests ONLY (no concurrent Chrome builds).
   - Main orchestrator runs GPT-6.2 Sol high/medium diff reviews, centralized serial Chrome parity/lint verification, and single final `node tools/pack.mjs` repack after all 3 orchestrators complete.

---

## Clean Disjoint File Ownership Split

- **Neon Orchestrator 1 (Engine, Chrome/OOM Safety, Bundler & Runtime Fixes):**
  `tools/chrome.mjs`, `engine/looks.js`, `engine/ink.js`, `engine/lesson.js`, `engine/vendor/fonts.css`, `forms/vectors.js`, `forms/tree.js`, `patterns/break-it.js`, `cli/bundle.mjs`, `cli/build.mjs`, `cli/lesson.mjs`, `test/engine-opt.test.mjs`.
- **Neon Orchestrator 2 (CLI, Catalog, Cards, Lint & Token-Efficient Docs):**
  `cli/main.mjs`, `cli/meta.mjs`, `cli/kit.mjs`, `cli/pick.mjs`, `cli/cards.mjs`, `cli/init.mjs`, `cli/lesson-lint.mjs`, `cli/series.mjs`, `cli/catalog.mjs` (new), `cli/lesson-init.mjs` (new helper), `cards/*`, `plugin/*`, `plugin-lesson/*`, `plugin-motion/*`, `lesson/README.md`, `test/catalog-cli.test.mjs`.
