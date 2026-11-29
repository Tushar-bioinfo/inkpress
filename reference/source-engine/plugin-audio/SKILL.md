---
name: ink-audio
description: Voice narration, audio summaries, two-speaker dialogues, and beat-synced audio for Inkpress motion graphics and lessons. Use for "add audio", "voiceover", "narrate", "audio summary", "podcast dialogue", or voiced videos/pages.
---

# Inkpress Audio (`ink-audio`)

Generate narration, summaries, 2-speaker dialogues, Riso audio cards, and beat-synced audio in 1–2 calls. Locked default: **`kokoro` (`tutor` = `af_heart` @ `0.87`) + `--sfx subtle` earcons** (`ink audio setup kokoro` once on fresh host; `--sfx off` for dry voice). `ink` = `bin/ink` here (shares `../ink/_kit`).

## 1. Commands

| Need | Command | Output |
|---|---|---|
| Audio summary MP3/WAV | `ink audio speak [script] --text "..." --out out/summary.mp3` | Normalized 48 kHz audio (`--captions` adds `.vtt`) |
| Riso Audio Card HTML | `ink audio speak --text "..." --format card --out out/summary.html` | Single-file player + synced clickable transcript |
| 2-speaker dialogue | `ink audio speak --dialogue --in script.txt --out out/dialogue.mp3` | Alternating `host` + `guest` voices |
| Narrated motion MP4 | `ink lesson build lessons/<id>.js --format video --audio --captions --out out/<id>.mp4` | Beat-synced 24fps H.264 + AAC + `.vtt` |
| Voiced interactive lesson | `ink lesson build lessons/<id>.js --format page --audio --out out/<id>.html` | Step/play/class HTML with embedded MP3 clips |
| Full teaching video + L3+ Class | `ink video narrate <ep>` -> `ink video build <ep> --format all` | `calm-tutor` (`cues.json`, clean `.vtt`, MP4 + `class.html`) via `ink-video` |
| Voiceover on existing MP4 | `ink audio mux video.mp4 --text "..." --out voiced.mp4` | Extends last frame (`tpad`) if voice > video |

## 2. Voice Presets (`--voice <preset>`)

- `tutor` *(default)*: clear, balanced instructional narrator
- `warm`: friendly conversational explainer
- `crisp`: brisk technical voice
- `british`: calm UK narrator
- `host` / `guest`: paired voices for `--dialogue`

## 3. Pacing Presets, `[pause Xs]` & Spoken-Prose Rules

- **`calm-tutor`** *(`/ink-video` default)*: `kokoro` `af_heart @ 0.87`, adaptive **`112–155` spoken WPM** (target `135`; explicit `--rate` locks rate unless paired with `--adaptive-wpm` to scale bounds proportionally; `--adaptive-wpm=false` disables clamping), `lead 0.30s`, `hold 1.50s` (`1.80s` gap), `result 1.70s` (`2.00s` gap), `predict 4.50s (min 3.50s)`, `compute 6.50s`, earcons (`tick`, `ponder`, `chime`, `pop`) `<= 0.14` peak (`< -16 dBFS`).
- **`standard-clip`** *(30 s `ink-motion` clips)*: `rate 1.0`, **155–175 WPM** (`45–55` words/15–20s cut; `lead 0.35s`, `hold 0.65s`).
- **`[pause Xs]` & `cues.json`:** `[pause 0.7]`/`[pause short]` (`0.6-0.8s`), `[pause point]` (`1.3s`; `--point-pause SEC`/`episode.audio.pointPauseSec`), `[pause 1.5-2.0]`/`[pause breath]` (`1.7s`) after reveals; splices zero-PCM silence into `narration/cues.json`. Trailing `[pause ...]` absorbs into non-stop `hold` (no double-stacking).
- **Clean text & phonetic isolation:** Plain punctuated clauses (no markdown). LaTeX (`\frac`, `e^z`, `x_1`), Greek/superscripts (`χ²`), arrows (`->`), and terms (`ReLU`, `softmax`, `PCA`, `scRNA-seq`, `H&E`) normalize ONLY on TTS input; `sayPlain` strips `[pause ...]` and skips `pronounce` so `captions.vtt` stays clean.
- **Beat narration override:** Keep lesson `beats[*].say <= 14` words for captions; use `beats[*].narration` (one idea/beat in `ink-video`) for spoken explanation.

## 4. Engine Tiers (`--engine auto`)

`auto` stays **local-only** (never sends text online or spends credits): `kokoro` (local 82M ONNX, `$0`, `ink audio setup kokoro`) -> `say` (macOS) -> `piper` (local VITS ONNX) -> `espeak` (offline fallback/CI). Inspect via `ink audio doctor`.

Opt-in online (`--engine edge`) and BYOK cloud engines (`gemini`, `openai`, `elevenlabs`) require explicit `--engine` or profile config — see [AUDIO-GUIDE.md](AUDIO-GUIDE.md).

## 5. Budget & Reference

- **0 extra calls** to voice `ink-motion`/`ink-lesson` builds: add `--audio` (uses profile defaults).
- **1–2 calls** for summaries, dialogues, or muxing (`~/.inkpress/state/audio-cache/` SHA-256 cache).
- Read [AUDIO-GUIDE.md](AUDIO-GUIDE.md) ONLY for `.json` scripts, custom `pronounce` maps, or BYOK/profile settings.
