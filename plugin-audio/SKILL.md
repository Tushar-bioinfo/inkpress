---
name: ink-audio
description: Voice narration, audio summaries, two-speaker dialogues, and beat-synced audio for Inkpress motion graphics and lessons. Use for "add audio", "voiceover", "narrate", "audio summary", "podcast dialogue", or voiced videos/pages.
---

# Inkpress Audio (`ink-audio`)

Generate narration, audio summaries, two-speaker dialogues, Riso audio cards, and beat-synced motion/lesson audio in 1–2 calls. Configured profile default: **`kokoro` (`tutor` = `af_heart`) + `--sfx subtle` procedural Riso earcons** (run `ink audio setup kokoro` once on a fresh host; pass `--sfx off` for dry voice). `ink` = `bin/ink` inside this skill folder (shares `../ink/_kit`).

## 1. Pick a command (1 call, zero boilerplate)

| Need | Command | Output |
|---|---|---|
| Audio summary MP3/WAV | `ink audio speak [script] --text "..." --out out/summary.mp3` | Normalized 48 kHz audio (`--captions` adds `.vtt`) |
| Riso Audio Card HTML | `ink audio speak --text "..." --format card --out out/summary.html` | Single-file player + synced clickable transcript |
| 2-speaker dialogue | `ink audio speak --dialogue --in script.txt --out out/dialogue.mp3` | Alternating `host` + `guest` voices in one pass |
| Narrated motion MP4 | `ink lesson build lessons/<id>.js --format video --audio --captions --out out/<id>.mp4` | Beat-synced 24fps H.264 + AAC + `.vtt` + subtle SFX |
| Voiced interactive lesson | `ink lesson build lessons/<id>.js --format page --audio --out out/<id>.html` | Step/play/class HTML with embedded MP3 clips |
| Voiceover on existing MP4 | `ink audio mux video.mp4 --text "..." --out voiced.mp4` | Extends last frame (`tpad`) if voice > video |

## 2. Fast ~30s narrated motion video recipe

1. Scaffold + inspect in 1 command: `ink catalog --scaffold film --name <id> --ops <ops> --out lessons/<id>.js --compact`
2. Keep **4 beats** (or 5 beats without slow `knob` sweeps) with ~10–13 word `say` lines to stay around **25–35s** total (`knob` + `q` adds ~6–7s on top of voiceover).
3. Lint, check stills, and build video (on CPU hosts expect ~3–6 min for 1080p24 MJPEG→H.264; stderr prints frame progress every ~10s):
   `ink lesson lint lessons/<id>.js --strict-v8 && ink lesson build lessons/<id>.js --format still --out out/<id>/stills`
   `ink lesson build lessons/<id>.js --format video --audio --captions --out out/<id>.mp4`

## 3. Voice presets (never dump raw voice lists)

Pass `--voice <preset>` (mapped cleanly per engine):
- `tutor` *(default)*: clear, balanced instructional narrator (`af_heart` / `Andrew` / `lessac` / `Kore`)
- `warm`: friendly conversational explainer (`af_bella` / `Emma` / `amy` / `Aoede`)
- `crisp`: brisk technical voice (`am_michael` / `Brian` / `ryan` / `Charon`)
- `british`: calm UK narrator (`bm_george` / `Ryan` / `alba` / `Puck`)
- `host` / `guest`: paired voices for `--dialogue`

## 4. Spoken-prose rules

- **Target pace:** 155–175 WPM (**45–55 words** for a 15–20s cut; **25–35 words** for a 10s beat).
- **Clean text:** Write plain clauses with punctuation. Strip markdown bullets/headers.
- **Auto math & bio normalization:** LaTeX (`\frac`, `e^z`, `x_1`), arrows (`->`), and terms (`ReLU`, `softmax`, `PCA`, `scRNA-seq`, `H&E`) normalize automatically. Add a lesson-level `pronounce: { term: "spoken" }` map for specialized acronyms.
- **Beat narration override:** Lesson `beats[*].say` stays `<= 14` words for on-stage captions; add optional `beats[*].narration` when spoken voiceover needs a slightly fuller sentence.

## 5. Engine tiers (`--engine auto`)

`auto` stays strictly **local-only** (never leaks text online or spends API credits unasked):
1. `kokoro` (local 82M ONNX, offline, `$0`, ~0.55x RTF warm) -> install once with `ink audio setup kokoro`
2. `say` (macOS native) -> `piper` (local VITS ONNX)
3. `espeak` (always-ready offline fallback + deterministic CI engine)

**Opt-in online / BYOK engines** (pass `--engine <name>` or set in profile):
- `edge` (free online neural, `$0` — `ink audio speak --engine edge ...`)
- `gemini` (`GEMINI_API_KEY`), `openai` (`OPENAI_API_KEY`), `elevenlabs` (`ELEVENLABS_API_KEY`)

Check available engines with `ink audio doctor`.

## 6. Token budget & advanced options

- Spend **0 extra tool calls** to voice `ink-motion` / `ink-lesson` builds: just add `--audio` (defaults to `kokoro` `af_heart` + `--sfx subtle`).
- Spend **1–2 calls** for standalone summaries, dialogues, or video muxing (`ink audio` caches clips by content hash in `~/.inkpress/state/audio-cache/`).
- Read `AUDIO-GUIDE.md` ONLY when authoring structured multi-speaker `.json` scripts, custom `pronounce` maps, or BYOK API setups.
