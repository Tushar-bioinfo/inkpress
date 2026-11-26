<!-- APPROVED_BY_USER: 2026-11-26T13:54:20.115Z sha256=bf2e166f9f1be2a10d615ccaa251e0c22a10e8328f788541a26c8d28181ee27c -->
# User-Locked Audio Cadence (`calm-tutor` — Provisional Branch 1 Lock)

- **Status:** Provisionally locked by user on **2026-11-26** from 37.5 s probe `B2` (`/tmp/inkpress-sprint1-audio/sample-B2-30s-0.92x-p0.7-halfgap.mp3`, metadata `sample-B2-30s.json`).
- **Re-validation Gate (User-Requested):** Re-test these parameters on a **~1-minute rendered video clip** with the new visual look at the end of Branch 1 before final freeze.

## 1. Locked `calm-tutor` Synthesis & Timing Parameters
| Parameter | Old Baseline | Locked Value | Notes |
|---|---:|---:|---|
| `engine` / `voice` | `kokoro` / `tutor` (`af_heart`) | `kokoro` / `tutor` (`af_heart`) | Unchanged; 48 kHz mono, 2-pass EBU R128 (`I=-16`, `TP=-1.5`) |
| `rate` | `0.88` | **`0.92`** | Approved over `0.88×` (too slow) and `0.95×` (probe `B`) |
| Inline `[pause Xs]` | `0.60–0.80 s` | **`0.70 s` default** (`0.60–0.80 s` range) | Spliced PCM silence after new quantities / clause shifts |
| `leadSec` | `0.60 s` | **`0.30 s`** | Halved (`-50%`) |
| `holdSec` | `2.40 s` | **`1.20 s`** | Halved (`-50%`); standard inter-beat gap **`1.50 s`** (`1.20 + 0.30`) |
| `resultHoldSec` | `3.20 s` | **`1.60 s`** | Halved (`-50%`) proportionally (`1.90 s` gap with `leadSec`) |
| `predictHoldSec` / `computeHoldSec` | `5.50 s` / `6.50 s` | **`5.50 s` / `6.50 s`** (unchanged) | Not tested in `B2`; keep generous learner think-stops, review on 1-min clip |

## 2. Measured `B2` Pace & Required `adaptiveWpm` / Linter Bounds
- **Measured `B2` (`0.92×`, `76` words, `3.5 s` inline pauses):** overall **`147.1` spoken WPM / `132.2` effective WPM** (`s01.a` symbol-dense: `139.8` spoken / `125.5` effective; `s01.b` prose: `157.8` spoken / `142.0` effective).
- **Critical generalization fix:** Old `adaptiveWpm` (`[105, 138]`, target `124`) and `video-lint.mjs` (`fail > 145`, `warn > 138`) would pull `0.92×` Kokoro back down to `~0.80×` and fail valid beats like `s01.b` (`157.8` spoken WPM).
- **Updated `adaptiveWpm` (`cli/audio.mjs`):** `{ min: 120, max: 162, target: 145, warnAbove: 165, failAbove: 175 }` (rate clamp `minRate: 0.76, maxRate: 1.08, step: 0.04`). Keeps natural `0.92×` Kokoro beats untouched while still clamping runaway speeds.
- **Updated `calmPacing` lint (`cli/video-lint.mjs`):** target (pass) **`[120, 162]`** spoken WPM; warn outside `[120, 162]`; fail **`< 110` or `> 175`** spoken WPM; update `estimateBeatMaxSec` default `lead` to `0.30` and default non-stop `post` to `1.60`.

## 3. Target Files for Team 3 Generalization (Not Yet Edited)
1. `cli/audio.mjs` — `AUDIO_PRESETS['calm-tutor']`, `ADAPTIVE_WPM_RATE_CONFIG`, `quantizeAdaptiveRate` fallback defaults (`120`/`162`/`145`).
2. `cli/kit.mjs` & `cli/video.mjs` — `audioRate: 0.92`, scaffold beat `holds` (`leadSec: 0.3`, `postSec: 1.2` / `1.6`), CLI usage `--rate 0.92`.
3. `cli/video-lint.mjs` — `calm-tutor` spokenWpm warn/fail thresholds, fix hint (`--rate 0.92`), `estimateBeatMaxSec` lead/post defaults.
4. `plugin-video/SKILL.md` & `plugin-video/TEACH-VIDEO.md` — sync `0.92`, `0.70 s` inline pauses, `0.30 / 1.20 / 1.60 s` holds, `[120, 162]` WPM target, and 1-min visual-sync QA note.
