---
name: ink-audio
description: Voice narration, audio summaries, two-speaker dialogues, and beat-synced audio for Inkpress motion graphics and lessons. Use for "add audio", "voiceover", "narrate", "audio summary", "podcast dialogue", or voiced videos/pages.
---

# Inkpress Audio (`ink-audio`)

Generate narration, audio summaries, two-speaker dialogues, Riso audio cards, and beat-synced lesson/video audio in 1–2 calls. Locked default: **`kokoro` (`tutor` = `af_heart` @ `0.92`) + procedural `--sfx subtle` earcons** (`ink audio setup kokoro` once on a fresh host; pass `--sfx off` for dry voice). `ink` = `bin/ink` inside this skill folder (shares `../ink/_kit`).

## 1. Commands

| Need | Command | Output |
|---|---|---|
| Audio summary MP3/WAV | `ink audio speak [script] --text "..." --out out/summary.mp3` | Normalized 48 kHz audio (`--captions` adds `.vtt`) |
| Riso Audio Card HTML | `ink audio speak --text "..." --format card --out out/summary.html` | Single-file player + synced clickable transcript |
| 2-speaker dialogue | `ink audio speak --dialogue --in script.txt --out out/dialogue.mp3` | Alternating `host` + `guest` voices in one pass |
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

- **`calm-tutor`** *(default for `/ink-video`)*: `kokoro` `af_heart @ 0.92`, adaptive **`120–162` spoken WPM** (target `145`), `lead 0.30s`, `hold 1.20s` (`1.50s` inter-beat gap), `result 1.60s`, `predict 5.50s`, `compute 6.50s`, procedural earcons (`tick`, `ponder`, `chime`, `pop`) `<= 0.14` peak (`< -16 dBFS`).
- **`standard-clip`** *(30 s `ink-motion` clips)*: `rate 1.0`, **155–175 WPM** (`45–55` words per 15–20 s cut; `lead 0.35s`, `hold 0.65s`).
- **Inline `[pause Xs]` & `cues.json`:** Insert `[pause 0.7]` default (`0.6–0.8s` range) after naming new quantities or camera pushes. Synthesis splices exact zero-sample PCM silence and records clause/pause timestamps in `narration/cues.json` for `Ink.video` and `InkClassShell` `.mk` highlights.
- **Clean text & phonetic isolation:** Write plain punctuated clauses (no markdown bullets/headers). LaTeX (`\frac`, `e^z`, `x_1`), arrows (`->`), and domain terms (`ReLU`, `softmax`, `PCA`, `scRNA-seq`, `H&E`) normalize ONLY on TTS input; `sayPlain` strips `[pause Xs]` and omits `pronounce` substitutions so `captions.vtt` never leaks phonetic text.
- **Beat narration override:** Keep lesson `beats[*].say <= 14` words for captions; use `beats[*].narration` (`30–65` words in `ink-video`) for fuller spoken explanation.

## 4. Engine Tiers (`--engine auto`)

`auto` stays strictly **local-only** (never leaks text online or spends API credits unasked): `kokoro` (local 82M ONNX, `$0`, `ink audio setup kokoro`) -> `say` (macOS) -> `piper` (local VITS ONNX) -> `espeak` (offline fallback + deterministic CI). Run `ink audio doctor` to inspect availability.

Opt-in online (`--engine edge`) and BYOK cloud engines (`gemini`, `openai`, `elevenlabs`) require explicit `--engine` selection or profile config — see [AUDIO-GUIDE.md](AUDIO-GUIDE.md).

## 5. Budget & Reference

- **0 extra calls** to voice `ink-motion` / `ink-lesson` builds: add `--audio` (uses profile defaults).
- **1–2 calls** for standalone summaries, dialogues, or muxing (`~/.inkpress/state/audio-cache/` caches clips by SHA-256 content hash).
- Read [AUDIO-GUIDE.md](AUDIO-GUIDE.md) ONLY when authoring structured `.json` scripts, custom `pronounce` maps, or BYOK/profile settings.
