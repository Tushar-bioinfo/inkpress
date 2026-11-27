# W6 Creation-Speed & Agent Efficiency Research Report (Sprint 4)

> **Scope:** Forensic diagnosis of Re-Gate B cold `/ink-video` creation (`20.9–74.5 min` per ~60 s clip; mean `44.8 min/min`) and a **zero-quality-loss** speedup plan across Teams 1–3 and Integration.
> **Mandate:** Generalize every fix into `engine/`, `cli/`, `tools/`, and packed `dist/inkpress/skills/` — zero one-off patches, zero `viz-vid` edits, zero net doc bloat.

---

## 1. Quantified Forensic Breakdown (All 4 Re-Gate B Cold Runs)

Evidence: full `t3_thread_read(view="activity")` timelines and `/tmp/inkpress-regate-b/*` logs from 2026-11-26 (`20:13–21:27 UTC`).

| Phase | H-Bayes (Night)<br>`20.91m` · 82 items | O-GD (Rose)<br>`40.20m` · 98 items | H-GD (Rose)<br>`43.58m` · 150 items | O-Bayes (Night)<br>`74.53m` · 165 items | Mean (min) | Share |
|---|---:|---:|---:|---:|---:|---:|
| 1. Doc discovery, reading, `init` & engine grep | 1.24m (74s) | 2.00m (120s) | 0.61m (37s) | 4.05m (243s) | **1.98m** | 4.4% |
| 2. Story, `toy.mjs`, `SPINE`, `assets.js`, `episode.json` | 2.52m (151s) | 4.39m (264s)* | 2.27m (137s) | 3.99m (240s) | **3.29m** | 7.3% |
| 3. Draft static lint (`--draft`) | 0.07m (4s) | 0.03m (2s) | 0.06m (3s) | 0.18m (11s) | **0.09m** | 0.2% |
| 4. Audio `narrate` (Kokoro) & WPM / `pronounce` retries | 1.50m (90s) | 3.81m (229s) | 2.77m (166s) | 3.38m (203s) | **2.86m** | 6.4% |
| 5. Visual lint (`--visual`) & fix loops | 1.44m (87s) | 1.96m (118s) | 3.06m (184s) | 5.53m (332s) | **3.00m** | 6.7% |
| 6. Stills (`--format stills`), visual inspect & polish | 1.81m (109s) | 1.09m (66s) | 1.39m (83s) | 0.42m (26s) | **1.18m** | 2.6% |
| 7. Video render, cloud finalize fail, fallback & re-renders | 11.54m (693s) | 26.91m (1615s)† | 32.78m (1967s) | 55.98m (3359s)‡ | **31.80m** | **71.0%** |
| 8. `ffprobe` + 6-frame motion check & final report | 0.79m (48s) | 0.00m (blocked) | 0.65m (39s) | 0.98m (59s) | **0.61m** | 1.4% |
| **Total Wall-Clock** | **20.91m** | **40.20m** | **43.58m** | **74.53m** | **44.81m** | **100%** |
| **Tool Profile** (`cmds / edits / reads / polls`) | `21 / 11 / 24 / 1` | `40 / 0 / 2 / 2` | `41 / 19 / 23 / 25` | `54 / 1 / 8 / 7` | `39 / 8 / 14 / 9` | — |

*\*Includes 24.8s transient Claude API error. †Cloud encode overshot twice (`21.4 -> 20.6 MB > 19.8 MB`), Colab exited 1, local fallback hit 120s Chrome lock timeout; ended with no MP4. ‡Three full renders: v1 (`12.6m`) caught undocumented `autoGlow` pink capsule, v2 (`9.2m`) caught 3 frozen spans via `freezedetect`, v3 (`29.8m`) hit Cloud finalize overshoot (`19.83 MB`), Colab fail, local stall, manual 19.3 MB Cloud finalize fail (`10m`), then 3.7s manual local stream-copy mux of GCS segments (`16.5 MB -> 17.48 MB`).*

### Key Forensic Takeaways
1. **71.0% of total time (`31.8 min` avg) was video render/encode/re-render failure**, NOT creative authoring (`5.3 min` avg for doc read + full episode authoring!).
2. **Pre-render verify + audio retries burned another `7.0 min` avg (`15.7%`)**: 2× Kokoro narrate (`3/4` runs), 3–5× visual lint (`3/4` runs), 23 redundant Chromium cold boots, and 25 full `stage.html` rebuilds across the 4 runs.
3. **Late defect discovery caused full 10–30 min re-renders**: beat-end-only stills hid mid-beat `autoGlow` capsules and static/frozen spans until after MP4 encode.

---

## 2. KV / Prompt-Cache-Friendly Skill & Doc Layout (Team 1 + Integration)

### Forensic Friction Observed
| Friction | Runs Hit | Root Cause (Exact File/Line) | Cost |
|---|---|---|---|
| Broken `plugin-motion/SKILL.md` path | **4 / 4** | `plugin-video/SKILL.md:12,17`, `TEACH-VIDEO.md:55` cite repo path instead of packed `../ink-motion/SKILL.md` | 2–4 extra `find`/`ls` turns + prefix churn |
| Mid-run engine `grep`/`sed` hunting | **2 / 4** (both Opus) | Missing author-facing signatures: `drawMarker(S, st)` (`engine/fx.js:2299`), `strikeBox` (`video-stage.js:2009`), `autoGlow` (`video-stage.js:1873`), `ctx.beat`/`ctx.numbers`, `[pause]`-only clause split | +1.5–3.0 min + 6–10 extra turns |
| Contradictory init scaffold | **4 / 4** | `cli/video.mjs:668,682` scaffolds deprecated `glowClass: "container"` and static SE sample | Confused agents; forced full rewrites |
| Undocumented lint flags in `--help` | **2 / 4** | `cli/video.mjs:2542`, `cli/video-lint.mjs:2964` omit `--visual`, `--look`, `--pal` | Extra probing turns |
| Polling loops during long builds | **2 / 4** (`H-GD`: 25 items!) | No explicit ban on `schedule`/`manage_task` polling in `SKILL.md` | 11 poll cycles invalidating cache & inflating context |

### Prefix-Stable Turn-1 Protocol (Standing Optimal-Writing Standard: Zero Net Bloat)
1. **Turn-1 Single-Batch Read Manifest (top of `plugin-video/SKILL.md`):**
   - State exact relative packed paths (`SKILL.md`, `TEACH-VIDEO.md`, `../ink-motion/SKILL.md`; optional `../ink/_kit/docs/ENGINE.md` only for custom `S.*` drawing).
   - Instruct cold agents: *"Read these files in ONE parallel Turn-1 batch; never search or re-read skill docs later."* Keeps the static system+doc prefix 100% KV-cache-hot from Turn 2 through delivery.
2. **Replace/Tighten In-Place Micro-Contract (`TEACH-VIDEO.md` §3, `<= 0 B` net delta):**
   - Fold the 6 missing runtime contracts into the existing `Motion & Timing Contract` bullet (trimming redundant prose elsewhere in `TEACH-VIDEO.md`):
     - `ctx` also exposes `beat` (`{ id }`) & `numbers`; clauses split **strictly** on `[pause X]`.
     - `drawStepPath`/`drawRollAlong` custom marker callback: `drawMarker(S, st)` (`st.x, st.y, st.angle, st.scaleX, st.scaleY`).
     - `subCues.rejected` auto-strikes `defObj.strikeBox || pState.box` — set `strikeBox` on composite parts (or call `S.strike` directly) to avoid whole-canvas diagonals.
     - `autoGlow` (after Team 2 W1 fix) defaults off on large containers; `autoGlow: false` opts out explicitly.
     - Formula beats need a paired geometric twin / visual strip so `graphicFill >= 0.55` on beat-end AND beat-mid frames.
3. **Zero-Poll Async Rule (`plugin-video/SKILL.md` §1):** One-line rule: run `ink video build` synchronously (or single async wait without timer polling).
4. **Pack-Time Link Guard (`tools/pack.mjs`):** Assert every relative `*.md` path mentioned in `dist/inkpress/skills/*/*.md` resolves inside `dist/inkpress/skills/`. Fail `pack.mjs` on broken refs.

---

## 3. Eliminating Avoidable Lint, Audio & Render Retry Loops (Teams 1, 2, 3)

| # | Avoidable Loop (Observed) | Root Cause (`file:line`) | Generalized Fix | Est. Time Saved |
|---|---|---|---|---:|
| **L1** | **Cloud Run `finalize` >19.8 MB overshoot + Colab/Local cascade** (`O-GD`, `H-GD`, `O-Bayes` v3; `15–30 min` wasted/run) | `cli/video.mjs:18` passes `--target-bytes 19800000` to `viz-vid/tools/render-cloud.mjs`. `encode.mjs` runs slow 2-pass libx264 (`preset slow`) which overshoots 3–10% on wax-crayon grain and exits 1 after 1 retry (`3%` margin), throwing away 4 finished GCS chunks and cascading into broken Colab + slow local fallback. | In `cli/video.mjs:renderFramesViaCloud` (zero `viz-vid` edits!): pass **`--video-only`** (native flag at `render-cloud.mjs:39`, `entrypoint.mjs:200`) so Cloud Run renders chunks (`~2m`) and `finalize` ONLY concats `out/video.mp4` (`~15s`, zero `encode.mjs`!). Download `out/video.mp4` and mux locally: if `videoBytes + estAudio <= VIDEO_MAX_BYTES`, stream-copy (`ffmpeg -c:v copy -c:a aac -b:a 96k -ar 48000 -ac 1 -movflags +faststart`, **~4s**!); else run local `runFfmpegEncodeFromRaw` CRF ladder (`18/21/24/28`, `~20s`). Default `--cloud-format jpeg` for `--format clip` Stop-2 previews. Also set `CLOUD_TARGET_BYTES = 19_300_000` for any direct encode mode, and skip Colab fallback on cloud post-render errors. | **12–30 min** / clip |
| **L2** | **Local render Chrome lock timeout (`120s`) & multi-worker CDP timeouts** (`O-GD` aborted; Integration forced `--workers 1`) | `cli/video.mjs:1544` spawns `3–4` separate Chrome processes (`450 MB`+ each, software `--disable-gpu`, `RENDER_EXTRA_LOCK_TIMEOUT_MS = 2500`, `abortAll()` on any worker error); `tools/chrome.mjs:110` defaults `maxBrowsers = 1` on `<16 GiB` Linux. | Refactor `cli/video.mjs:renderFramesAndMux` to run **`N` worker tabs (`browser.page`) inside 1 shared Chrome browser** (1 lock slot, ~60% less RAM, zero extra Chrome cold boots!), with 1-retry per frame on transient CDP timeout and graceful extra-tab shedding (never `abortAll` on an extra tab). In `tools/chrome.mjs:defaultMaxBrowsers`, allow `2` browsers on Linux when `MemAvailable >= 4 GiB`. | **3–8 min** on local renders |
| **L3** | **Kokoro `narrate` 2–3× ONNX cold loads + 2× re-narrate on duration overshoot** (`O-GD`: `3.8m`, `H-GD`: `2.8m`, `O-Bayes`: `3.4m`) | (a) `cli/audio.mjs:488` loops `for ([nextRate, group] of byRate)` spawning a fresh `kokoro_synth.py` + 300 MB ONNX load per unique rate, even though `audio-engines.mjs:442` & `kokoro_synth.py` already accept per-job `speed`! (b) Base `rate: 0.92` triggered pass-2 on `4/4` beats in `H-GD` and `2/4` in `O-Bayes`. (c) Agents couldn't see predicted duration before running Kokoro (`71.1s`/`69.1s`). | (a) In `cli/audio.mjs:475-491`, flatten all Pass-2 beats into **ONE `synthesizeBatch` call** carrying per-clause `rate`. (b) Tune `calm-tutor` base rate to `0.87` (W5) so Pass 1 lands squarely in `[120, 162]` WPM (`~90%` single-pass). (c) Print `estDurSec` & per-beat est duration in `ink video lint --draft` (`cli/video-lint.mjs`) so authors trim before synthesizing. | **1.5–2.8 min** / clip |
| **L4** | **Text-mode visual lint `"undefined"` + invalid double-JSON** (`H-GD`, `O-GD`, `O-Bayes`) | `cli/video.mjs:2620-2621` prints `f.detail` instead of `f.msg` (from `tools/lint.mjs`); `--visual --json` prints two concatenated JSON docs (`runVideoLint` + `visualRes`). | Fix `cli/video.mjs:2620-2621` to print `f.msg ?? f.detail` + `at=${f.at}`; emit **one** combined JSON `{ ok, static, visual }` under `--visual --json`. Fix `VIDEO_USAGE` (`cli/video.mjs:2542`) and `runVideoLint` help (`cli/video-lint.mjs:2964`) to document `--visual --look --pal`. | **0.5–1.5 min** & 2–3 turns |
| **L5** | **`pronounce` false-positive VTT fail** (`H-GD`, `O-GD`) | `cli/video-lint.mjs:2797-2807` fails if `captions.vtt` contains any `pronounce` value substring (e.g. `"eta"`, `"theta"`), even when written verbatim in `narration`. | Only flag `pronounce[k] -> rep` in `captions.vtt` when `rep` was injected by speech normalization (i.e. `captions.vtt` differs from `stripPauseTags(narration)` or `rep` appears where `narration` had `k` and not `rep`). | **0.5–2.0 min** / clip |
| **L6** | **Late detection of mid-beat motion freezes & `autoGlow` bugs** (`O-Bayes`: 2 extra renders = `22 min`!) | `buildVideoStills` only captures `b.end - 0.12`; `tools/lint.mjs` `motion` check does not flag per-beat static spans (`>= 2.0 s` zero hash change during active speech). | Add per-beat **mid-speech motion-liveness probe** (`25%/50%/75%` speech hash/position delta) in `tools/lint.mjs` (warns/fails on dead beats before render!) and capture `mid` + `end` keyframes in `verify` contact sheet. | **10–22 min** (prevents full re-renders) |

---

## 4. Single-Pass Verify CLI (`ink video verify <ep>`) & Pipeline Speedups

### Problem
In Re-Gate B, every edit cycle executed 3 separate commands: `ink video lint --draft` -> `ink video lint --visual` -> `ink video build --format stills`. That compiled the `1.66 MB` `out/stage.html` (re-reading and base64-encoding all `.woff2` fonts + KaTeX CSS + 10 engine scripts) **twice** and cold-booted Chromium **twice** (`35–60 s` per verify cycle; `23` Chrome boots and `25` `stage.html` builds across the 4 runs).

### Proposed `ink video verify <ep>` Architecture
Wire `ink video verify <ep> [--draft] [--look plate|poster] [--pal rose|night] [--scene s01] [--mid] [--json] [--compact]` through `cli/main.mjs` -> `cli/video.mjs`:

```
ink video verify <ep> [--look plate] [--pal rose] [--mid] [--json]
  1. Static + Story + Audio/Cue Sanity (0 ms Chrome)
     └─ lintVideoEpisode() + predicted/actual totalDurSec + per-beat WPM/dwell
        (fail-fast if static fails, unless --force-visual)
  2. Compile out/stage.html ONCE (memoized font/CSS data URIs in cli/bundle.mjs)
  3. ONE withBrowser() session, ONE page.navigate(out/stage.html):
     ├─ runLint(page, { sample: 'keyframes', look, pal, comp: 'motion' })
     │    └─ includes per-beat graphicFill breakdown + mid-speech motion-liveness check
     ├─ Capture beat stills on the SAME live page (beat-end + optional beat-mid via --mid, default ON)
     └─ Open 2nd tab in SAME browser -> render out/stills/contact-sheet.png
  4. Output ONE valid JSON object (--json) or crisp text report:
     └─ static + visual fails/warns (with check | at | msg | fix) + graphicFill + stills paths
```

### Supporting CLI / Bundle / Pack Speedups
- **`cli/bundle.mjs` (`buildSharedHead`):** Cache inlined font/KaTeX/type CSS strings in-process by `(looks, fontFamilies, includeTypeCss)` key; skip rewriting `out/stage.html` when input hash matches.
- **`cli/video.mjs` (`buildVideoClip` / `buildVideoMp4`):** Reuse existing up-to-date `out/stage.html` (or build once) and expose `--verify-skip` only internally; add a crisp 1-line backend progress log (`[render] backend=cloud-video-only tasks=4 frames=1934`) so agents never shell out `ps`/`gcloud` to guess status.
- **`cli/video.mjs` (`buildInitScaffold`):** Replace deprecated `glowClass: "container"` with clean v3 defaults (`live: 1`, `reg: true`, `4B` pen, `crayon` fill, zero capsule tags) so cold agents start from a valid contract instead of fighting scaffold lint mismatches.

---

## 5. Concrete Team Dispatch Recommendations (Sprint 4)

### Team 1 — Story / Teaching / Docs / Story Lint
*Owned files:* `plugin-video/{SKILL.md,TEACH-VIDEO.md}`, `plugin-motion/SKILL.md`, `cli/video-lint.mjs`, `test/*lint*.test.mjs`
- [ ] **Fix broken paths (`plugin-video/SKILL.md`, `TEACH-VIDEO.md`):** Replace all 3 `plugin-motion/SKILL.md` references with `../ink-motion/SKILL.md`.
- [ ] **Turn-1 KV-Cache Batch Manifest (`plugin-video/SKILL.md`):** Add a 4-line top-of-file Turn-1 single-batch read list (`SKILL.md`, `TEACH-VIDEO.md`, `../ink-motion/SKILL.md`), switch workflow verification commands to `ink video verify`, and add 1-line zero-polling async rule.
- [ ] **Tighten `TEACH-VIDEO.md` §3 in place (`<= 0 B` net):** Document `drawMarker(S, st)`, `strikeBox` vs `S.strike`, `ctx.beat`/`ctx.numbers`, `[pause]`-only clause split, `autoGlow: false` opt-out, and formula-beat visual twin (`graphicFill >= 0.55`).
- [ ] **Fix `pronounce` false positive (`cli/video-lint.mjs:2797-2807`):** Only flag `captions.vtt` phonetic leaks when `pronounce` replacement was injected over a symbol key `k` (not when the plain English word was authored in `narration`).
- [ ] **Add pre-TTS duration estimate (`cli/video-lint.mjs`):** Emit `estDurSec` (and per-beat estimate) in `--draft` output + fix `runVideoLint` usage text (`cli/video-lint.mjs:2964`) to list `--visual --look --pal`.
- [ ] Add unit tests in `test/story-lint.test.mjs` covering `pronounce` plain-word non-leak and `estDurSec`.

### Team 2 — Visuals / Engine / Visual Lint
*Owned files:* `engine/video-stage.js`, `engine/fx.js`, `tools/lint.mjs`, `ENGINE.md`, `DESIGN.md`, `test/tools.test.mjs`, `test/video-stage.test.mjs`
- [ ] **Mid-speech motion-liveness check (`tools/lint.mjs`):** During `sample: 'keyframes'` on video pages, sample `25%/50%/75%` of each narrated beat's speech window (reusing `probe.hash` / graphic boxes) and warn/fail when a beat has `0` visual change over `>= 2.0 s` of active speech (prevents 10-min re-renders from frozen beats).
- [ ] **Actionable per-beat `graphicFill` diagnostic (`tools/lint.mjs`):** Include worst beat ID, timestamp, and fill % in `graphicFill` failure `msg` so authors fix the exact frame in 1 pass instead of writing Python scripts to parse `vlint.json`.
- [ ] **Document `drawMarker(S, st)` & `strikeBox` cleanly in `ENGINE.md`:** Keep `ENGINE.md` concise (`<= 0 B` net growth) while matching `engine/fx.js:2299` and `engine/video-stage.js:2009`.
- [ ] *(Coordinates with W1)* Ensure `engine/video-stage.js:1873` does not auto-draw stadium glow capsules on large container parts (eliminating the `O-Bayes` v1 full re-render class).

### Team 3 — Audio / Video CLI
*Owned files:* `cli/audio.mjs`, `cli/audio-engines.mjs`, `cli/video.mjs`, `plugin-audio/**`, `test/audio*.test.mjs`
- [ ] **Single-batch Pass-2 Kokoro synthesis (`cli/audio.mjs:475-491`):** Pass per-clause `rate` inside ONE `synthesizeBatch()` call instead of looping `for ([nextRate, group] of byRate)` (eliminates 1–3 redundant 300 MB ONNX cold loads = `15–45 s` saved per `narrate`). Coordinate with W5 `0.87x` base rate.
- [ ] **Cloud Run `--video-only` + Fast Local Mux (`cli/video.mjs:renderFramesViaCloud`):**
  - Pass `--video-only` to `viz-vid/tools/render-cloud.mjs`, download concatenated `out/video.mp4`, and stream-copy mux locally (`ffmpeg -c:v copy -c:a aac ...`, ~4 s) when `videoBytes + estAudio <= VIDEO_MAX_BYTES`; fall back to local `runFfmpegEncodeFromRaw` CRF ladder (`~20 s`) only when oversized.
  - Lower `CLOUD_TARGET_BYTES` to `19_300_000` (`cli/video.mjs:18`), default `--cloud-format jpeg` for `--format clip`, and fail fast without slow Colab upload hang when Cloud fails post-chunk.
  - Print 1-line backend/progress summary (`backend`, `frames`, `elapsed`) so agents never waste turns inspecting `ps`/`gcloud`.
- [ ] **Multi-Tab Local Renderer (`cli/video.mjs:renderFramesAndMux`):** Open `N` worker tabs inside 1 `withBrowser` session (1 lock slot, ~60% less RAM), add 1-retry per frame on CDP timeout, and shed extra tabs gracefully instead of `abortAll`.
- [ ] **Fix `ink video lint --visual` bugs (`cli/video.mjs:2542,2614-2623`):** Fix `f.detail` -> `f.msg ?? f.detail` (eliminates `"undefined"`), emit single valid JSON under `--visual --json`, and update `VIDEO_USAGE`.
- [ ] **Implement `verifyVideoEpisode()` (`cli/video.mjs`):** Single-pass static lint + 1× `stage.html` build + 1× Chromium session running `runLint` + beat (`mid` + `end`) stills + `contact-sheet.png`.
- [ ] **Clean `buildInitScaffold()` (`cli/video.mjs:549-810`):** Remove deprecated `glowClass: "container"` and align scaffold with v3 visual lock.

### Integration — Entrypoint / Pack / Shared Tools / Tests
*Owned files:* `cli/main.mjs`, `tools/pack.mjs`, `tools/chrome.mjs` *(shared infra)*, `cli/bundle.mjs` *(shared infra)*, `test/video-cli.test.mjs`, `dist/inkpress/**`
- [ ] **Wire `ink video verify` flags (`cli/main.mjs`):** Add `'mid'` and `'force-visual'` to `BOOL_FLAGS` and verify CLI help/dispatch.
- [ ] **Memoize `buildSharedHead()` (`cli/bundle.mjs`):** In-process cache for base64 font/KaTeX/type CSS data URIs across `verify`/`build` calls.
- [ ] **Smart Linux Browser Concurrency (`tools/chrome.mjs:102-114`):** Keep safe `2 GiB` free RAM floor, but default `maxBrowsers = 2` on Linux when `MemAvailable >= 4 GiB` (preventing unnecessary single-slot serialization while staying OOM-safe).
- [ ] **Pack Broken-Link Guard (`tools/pack.mjs`):** Validate all relative `*.md` links inside `dist/inkpress/skills/*/*.md` at pack time; fail pack if any target is missing.
- [ ] **Cross-Team Tests & Timed Sprint 4 Re-Gate B (`test/video-cli.test.mjs`):** Add tests for `ink video verify` (single Chrome boot, valid single JSON, zero `"undefined"`), `--video-only` cloud mux path, and multi-tab local render.

---

## 6. Target Cold-Creation Budget & Sprint 4 Re-Gate B Verification Metrics

### Realistic Target Budget (60 s Clip, Zero Quality Loss)
| Phase | Re-Gate B Mean | Sprint 4 Target | Primary Enabler |
|---|---:|---:|---|
| 1. Doc read & `init` | 1.98m | **0.4–0.6m** | Turn-1 batch manifest + fixed paths + clean scaffold |
| 2. Authoring (`toy`, `SPINE`, `assets`, `episode`) | 3.29m | **2.0–3.5m** | Complete `TEACH-VIDEO.md` micro-contract (zero engine grep) |
| 3. `lint --draft` (w/ `estDurSec`) | 0.09m | **0.1m** | Catch duration overshoot before Kokoro |
| 4. `narrate` (Kokoro) | 2.86m | **0.7–1.2m** | `0.87x` base rate + single-batch pass-2 + no `pronounce` false fail |
| 5. `ink video verify` (lint + `mid`/`end` stills + polish) | 4.18m | **0.8–1.8m** | Single-pass CLI (1 Chrome boot, 1 `stage.html`, zero `"undefined"`, motion-liveness check) |
| 6. `build --format clip` (render + mux) | 31.80m | **2.2–3.5m** | Cloud `--video-only` + 4s local stream-copy mux (or multi-tab local); zero re-renders |
| 7. `ffprobe` + motion check + report | 0.61m | **0.4–0.6m** | Unchanged thoroughness |
| **Total (60 s clip)** | **44.81m** | **6.6–11.3m (median ~8.5m)** | **~5.3× faster, zero quality loss** |

### Sprint 4 Re-Gate B Pass Metrics (Timed Cold Benchmark)
1. **Wall-Clock SLA:** `<= 12.0 min` per ~60 s cold clip (`<= 10.0 min` median across 4 cold runs; zero failed/blocked renders).
2. **Agent Efficiency:** `<= 50` activity items, `<= 22` shell/tool calls, `0` doc-hunting `find`/`grep` calls outside Turn 1, `0` timer-polling turns.
3. **Render Reliability:** `4/4` clips succeed on first `ink video build --format clip` attempt (`<= 19.8 MB`, `0` cloud encode overshoots, `0` Chrome lock timeouts).
4. **Verify Hygiene:** `<= 2` Chrome cold boots pre-render (via `ink video verify`), `0` `"undefined"` lint lines, `0` `pronounce` false positives, `0` post-render re-renders caused by missed mid-beat freezes or glow bugs.
5. **Zero Quality Regression:** All 4 cold clips pass `0/0` static+visual lint, `graphicFill >= 55%`, W1–W5 visual/audio/pedagogy locks, and user sign-off without pause-fatigue.
