<!-- APPROVED_BY_USER: 2026-11-27T00:46:47.254Z sha256=96d716111739b728c4bc04fc878bb61d3f9526aa6d0c84c6d22a8d370081c058 -->
# User-Locked Audio Cadence (`calm-tutor` — Sprint 4 W5 Provisional Update)

- **Provenance:**
  - **User-directed in Re-Gate B (`integ-regate-b-user-review-v1:0`, 2026-11-26):** slow `calm-tutor` rate `0.92× -> 0.87×` and add `1.5–2.0 s` breathing pauses so viewers do not have to pause repeatedly.
  - **Sprint 4 W5 agent-derived calibration (pending Sprint 4 Re-Gate B clip sign-off):** `holdSec: 1.50`, `resultHoldSec: 1.70`, `[112, 155]` WPM (`target: 135`) aligned proportionally to `0.87×`.
- **Re-validation Gate:** Confirm all Sprint 4 W5 parameters live on Sprint 4 timed Re-Gate B ~1-minute cold clips before Branch 1 final freeze.

## 1. `calm-tutor` Synthesis & Timing Parameters
| Parameter | Sprint 1-3 (`B2`) | Sprint 4 W5 | Source / Status |
|---|---:|---:|---|
| `engine` / `voice` | `kokoro` / `tutor` (`af_heart`) | `kokoro` / `tutor` (`af_heart`) | User-locked (48 kHz mono, 2-pass EBU R128 `I=-16`, `TP=-1.5`) |
| `rate` | `0.92` | **`0.87`** | **User-directed** (`DEFAULT_PROFILE.audioRate = 0.87`) |
| Short inline pause | `[pause 0.7]` | **`[pause 0.7]`** (`[pause short]`, `0.6–0.8 s`) | User-locked (clause shifts / new quantities) |
| Breathing inline pause | *(none)* | **`[pause 1.5]`–`[pause 2.0]`** (`[pause breath]`, default `1.7 s`) | **User-directed** (breathing room between steps & reveals) |
| `leadSec` | `0.30 s` | **`0.30 s`** | User-locked |
| `holdSec` | `1.20 s` | **`1.50 s`** | Derived (`1.80 s` inter-beat gap; pending Re-Gate B sign-off) |
| `resultHoldSec` | `1.60 s` | **`1.70 s`** | Derived (`2.00 s` inter-beat gap; pending Re-Gate B sign-off) |
| `predictHoldSec` / `computeHoldSec` | `5.50 s` / `6.50 s` | **`5.50 s` / `6.50 s`** | User-locked think-stops |

## 2. `adaptiveWpm` & `calmPacing` Linter Bounds (Derived for `0.87×`, Pending Re-Gate B Sign-Off)
- **`CALM_TUTOR_WPM_BOUNDS` (`cli/audio.mjs`, shared with `cli/video-lint.mjs`):** `{ min: 112, max: 155, target: 135, warnAbove: 158, failAbove: 168 }` (`DEFAULT_PROFILE.wpmTarget = 135`).
- **`ADAPTIVE_WPM_RATE_CONFIG`:** `minRate: 0.72, maxRate: 1.04, step: 0.04` (Pass-2 synthesized in a single `synthesizeBatch()` call with per-clause `rate`).
- **`calmPacing` lint (`cli/video-lint.mjs`):** target **`[112, 155]`** spoken WPM (`target: 135`); warn **`< 112` or `> 158`**; fail **`< 102` or `> 168`**.

## 3. Cloud & Local Render Budget (`cli/video.mjs`)
- **`CLOUD_TARGET_BYTES = 19_300_000`**; default Cloud Run **`--video-only`** + fast local stream-copy mux (`runFfmpegDirectMux`, `<= 19.8 MB`, automatic local CRF ladder fallback if over cap); clip default `--cloud-format jpeg`; multi-tab single-Chrome local renderer (`1` lock slot, 180s CDP timeout, per-frame retry).
