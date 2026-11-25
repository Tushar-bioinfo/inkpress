# Inkpress Audio & TTS Research

> Empirical engine evaluation, pricing analysis, local CPU benchmarks, and architecture recommendations for Inkpress narration, audio cards, multi-speaker dialogues, and beat-synced lessons/videos.

---

## 1. Can LLMs Generate Audio Directly?

**Short answer: Yes, specialized multimodal LLMs can—but standard coding/chat agents cannot, and calling a dedicated local-first CLI is dramatically cheaper, faster, and more reliable for Inkpress.**

There are two distinct classes of models in 2026:

1. **Text-Only / Tool-Using LLMs** (Claude, standard GPT/Gemini text endpoints): Cannot emit audio waveforms directly in a completion. They must invoke a tool or CLI that runs a TTS engine.
2. **Multimodal Audio-Output LLMs** (`gemini-2.5-flash-preview-tts`, `gemini-3.8-flash-tts` family, OpenAI `gpt-4o-mini-tts`): Accept text plus natural-language style/direction prompts (e.g., *"calm professor explaining a formula"* or multi-speaker scripts) and emit quantized audio tokens directly (e.g., Gemini bills at **~25–32 audio tokens/sec ≈ 1,500–1,920 tokens/min**). Note provider deprecation schedules: `gemini-2.5-flash-preview-tts` preview retires Dec 18, 2026 and `gpt-4o-mini-tts` retires Jan 6, 2027 (override via `INKPRESS_GEMINI_TTS_MODEL` / `INKPRESS_OPENAI_TTS_MODEL`).

### Why Inkpress Uses a Local-First Tiered CLI Instead of LLM-Only Audio

- **Zero API keys & offline-ready by default:** Local ONNX models (`Kokoro-82M`, `Piper`) run completely offline at **$0.00/min** with zero credentials, matching Inkpress's self-contained philosophy.
- **Deterministic beat timing & caching:** Lesson videos and interactive pages need exact per-beat durations (`durationSec`) and content-hash caching so re-rendering a slide or tweaking layout doesn't re-pay or alter speech cadence.
- **Native multi-speaker & style via BYOK when wanted:** When a user sets `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ELEVENLABS_API_KEY`, Inkpress can route directly to those APIs via pure `fetch()` with zero extra dependencies.

---

## 2. TTS Engine Landscape & Pricing Comparison

Normalized to **cost per minute of speech** assuming a natural teaching pace of **~165 WPM (~950–1,000 characters/min, or 1,500 Gemini audio tokens/min)**.

| Engine / Model | Category | List Pricing | Est. $/min | Quality Tier | Offline | Word Timestamps | Multi-Speaker | Notes / Footprint |
| :--- | :--- | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| **`gemini-2.5-flash-preview-tts`** *(and `gemini-3.8-flash-tts` family)* | LLM-native multimodal | ~$0.50 / 1M text in<br>~$10.00 / 1M audio out *(~25–32 tok/s)* | ~$0.015–0.019 | Expressive Studio | No | No *(segment-level)* | **Native** *(prompted dialogue)* | Style/emotion controllable via prompt; requires `GEMINI_API_KEY`; preview retires Dec 18, 2026. |
| **OpenAI `gpt-4o-mini-tts`** | LLM-native multimodal | ~$0.60 / 1M text in<br>~$12.00 / 1M audio out | ~$0.015 | Expressive Studio | No | No | Via per-turn calls | Promptable delivery instructions (`instructions` field); requires `OPENAI_API_KEY`; retires Jan 6, 2027. |
| **ElevenLabs Flash v2.5** | Dedicated Neural API | ~$40 / 1M chars *($0.04/1k)* | ~$0.040 | Studio / Ultra-low latency | No | **Yes** *(native alignment)* | Via voice IDs | ~75ms TTFB; ideal for real-time agents; requires `ELEVENLABS_API_KEY`. |
| **ElevenLabs v3 (`eleven_v3`)** | Dedicated Neural API | $80 / 1M chars *($0.08/1k)*<br>*(v3 Conv: $0.04/1k)* | ~$0.080 | Flagship Expressive | No | **Yes** *(`with_timestamps`)* | Via voice IDs | Highest emotional range; highest cost per minute. |
| **Google Cloud Chirp 3 HD** | Dedicated Neural API | $30 / 1M chars *(1M/mo free)* | ~$0.030 | Broadcast Neural | No | Partial *(SSML/marks)* | Via voice IDs | Strong multilingual HD voices; generous 1M chars/mo free tier. |
| **Cartesia Sonic** | Dedicated Neural API | ~$37–$50 / 1M chars | ~$0.040 | Studio / Streaming | No | **Yes** | Via voice IDs | SSM-based ultra-low latency; credit-tier pricing. |
| **Deepgram Aura / Aura-2** | Dedicated Neural API | $15 / 1M *(Aura)*<br>$30 / 1M *(Aura-2)* | $0.015–$0.030 | Crisp Conversational | No | No | Via voice IDs | Fast, economical cloud API; Aura-2 improves naturalness. |
| **`edge-tts`** *(Microsoft Edge Read Aloud)* | Free Online Neural | **$0.00** *(unofficial endpoint)* | **$0.00** | High Neural | No | **Yes** *(`WordBoundary`)* | Via per-turn voices | Uses Edge's public WebSocket; no API key, but subject to undocumented throttling/chunk limits. |
| **`Kokoro-82M`** *(`kokoro-onnx`)* | Local CPU ONNX | **$0.00** *(Apache-2.0)* | **$0.00** | High Neural *(near-studio)* | **Yes** | Via phoneme/beat | **Yes** *(54 voices in 1 model)* | **338 MB** total (`311 MB` ONNX + `27 MB` voices). Best local quality/footprint ratio. |
| **`Piper`** *(`piper-tts` VITS ONNX)* | Local CPU ONNX | **$0.00** *(MIT)* | **$0.00** | Good Neural | **Yes** | Via phoneme/beat | Per-voice model | **61 MB** per voice (`en_US-lessac-medium`). ~4.5x faster than real-time on 6-core CPU. |
| **Kyutai `Pocket TTS`** *(100M LM)* | Local CPU PyTorch/LM | **$0.00** *(open weights)* | **$0.00** | High Neural + Voice Clone | **Yes** | No | Zero-shot 5s clone | ~236 MB weights, **but `pip` pulls full PyTorch + 13 CUDA wheels** (see §3.3). |
| **`Supertonic` (v3, 5-step)** | Local CPU ONNX (Flow) | **$0.00** *(open weights)* | **$0.00** | Good–High Neural | **Yes** | No | Multi-voice / 31 langs | ~99M params; literature reports ~0.24–0.32 CPU RTF; strong future watch-list candidate. |
| **`KittenTTS` (Nano)** | Local CPU ONNX/Edge | **$0.00** *(open weights)* | **$0.00** | Lightweight / Draft | **Yes** | No | Limited | Tiny (~24 MB) experimental edge model; lower naturalness than Kokoro/Piper. |
| **macOS `say`** | OS Native (Darwin) | **$0.00** *(built-in)* | **$0.00** | Good *(Enhanced/Premium)* | **Yes** | No | System voices | Zero install on macOS; unavailable on Linux/CI containers. |
| **`espeak-ng`** | Local Formant Synth | **$0.00** *(GPL)* | **$0.00** | Robotic *(Fallback)* | **Yes** | Phoneme events | Pitch/variant | <10 MB; RTF **0.010**; deterministic offline fallback and CI test engine. |

---

## 3. Measured Local CPU Benchmarks (6-Core Linux)

All comparison samples were generated on the target workstation and normalized through the identical Inkpress mastering pipeline:

- **Host Hardware:** `6-core x86_64 CPU, 11 GiB RAM, no GPU`
- **Normalization & Encoding:** `ffmpeg -ac 1 -ar 48000 -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:a libmp3lame -b:a 96k`
- **Standard 51-Word Softmax Script (~17–21s):**
  > *"Softmax turns raw model scores into shares that add up to one. Start with three scores: two, one, and minus one. First, lift each score with the exponential curve, so even minus one turns positive. Next, add them into one total, and divide. Every class now gets a share, never zero."*
- **Source Data:** `out/audio-samples/manifest.json` *(gitignored local benchmark artifact)*

### 3.1 Sample-by-Sample Benchmark Table

| Sample File | Engine | Voice | Mode | Audio (s) | Synth (s) | RTF *(lower = faster)* | Size (KB) | Offline | Cost/min | Notes |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| `01-edge-andrew.mp3` | `edge` | `en-US-AndrewMultilingualNeural` | single | 21.288 | 12.069 | **0.567** | 249.8 | No | $0.00 (unofficial) | Warm male tutor; network-dependent latency |
| `02-edge-emma.mp3` | `edge` | `en-US-EmmaMultilingualNeural` | single | 19.200 | 6.423 | **0.335** | 225.3 | No | $0.00 (unofficial) | Bright female tutor; faster round-trip |
| `03-kokoro-heart.mp3` | `kokoro` | `af_heart` | single | 19.536 | 19.828 | **1.015** | 229.3 | **Yes** | $0.00 (local ONNX) | Warm female; first inference in batch (model load 5.684s paid once) |
| `04-kokoro-george.mp3` | `kokoro` | `bm_george` | single | 19.944 | 11.107 | **0.557** | 234.0 | **Yes** | $0.00 (local ONNX) | British narrator; ~1.8x faster than real-time once warm |
| `05-piper-lessac.mp3` | `piper` | `en_US-lessac-medium` | single | 17.544 | 3.907 | **0.223** | 205.9 | **Yes** | $0.00 (local ONNX) | Ultra-fast VITS ONNX (~4.5x faster than real-time) |
| `06-pocket-alba.mp3` | `pocket-tts` | — | *omitted* | — | — | — | — | **Yes** | $0.00 | Skipped: requires full PyTorch + 13 CUDA wheels (see §3.3) |
| `07-espeak-baseline.mp3` | `espeak` | `en-us` (`-s 155`) | single | 21.600 | 0.205 | **0.010** | 253.5 | **Yes** | $0.00 (system) | ~100x faster than real-time; robotic baseline & CI engine |
| `08-dialogue-2speaker.mp3` | `kokoro` | `am_michael` + `af_heart` | dialogue | 19.152 | 10.267 | **0.536** | 224.8 | **Yes** | $0.00 (local ONNX) | 4-turn 2-speaker Q&A in single warm Kokoro batch |

### 3.2 Disk Footprints & Batching Insight

- **Isolated Install Location:** `~/.inkpress/venvs/{kokoro,piper}` and `~/.inkpress/models/{kokoro,piper}` (zero pollution of system Python or project repo).
- **Model Weights on Disk:**
  - **Kokoro-82M:** **338 MB** total (`kokoro-v1.0.onnx` = 311 MB, `voices-v1.0.bin` = 27 MB covering all built-in voices including `af_heart`, `bm_george`, `am_michael`).
  - **Piper (`en_US-lessac-medium`):** **61 MB** total (`en_US-lessac-medium.onnx` = 61 MB, `en_US-lessac-medium.onnx.json` = 4.8 KB).
- **Why Process-Level Batching Matters for Kokoro:** Loading `kokoro-v1.0.onnx` takes **5.684s** once per Python process. Once warm, synthesis drops to **RTF 0.536–0.557** (~1.8–1.9x faster than real-time on 6 CPU cores)—even across multiple speakers (`08-dialogue-2speaker.mp3` generated 4 alternating turns in 10.267s for 19.152s of audio). Therefore, `tools/kokoro_synth.py` loads `Kokoro(model, voices)` **once** and processes all uncached beats/segments in a single stdin JSON batch.
- **Compact Embedded Audio Budget:** At 96 kbps mono MP3, a 20-second clip is **~225–250 KB** (~11.7 KB/s). Even base64-encoded inside a self-contained HTML Audio Card or Lesson (at 64 kbps mono), a 1-minute narrated lesson adds only ~640 KB—well within single-file sharing limits.

### 3.3 Kyutai Pocket TTS Evaluation (`uv pip install --dry-run`)

We evaluated `pocket-tts==4.0.1` via `uv pip install --dry-run` on the CPU-only Linux host:

- **Dependency resolution:** Resolved **68 packages** (48 downloads, 65 installs), pulling the full **PyTorch** wheel stack plus **13 NVIDIA CUDA packages** (`cuda-bindings==13.5.0`, `cuda-toolkit==13.2.2`, `nvidia-cublas==13.4.1.3`, `nvidia-cudnn-cu13==9.26.0.51`, `nvidia-cufft`, `nvidia-cusolver`, `nvidia-cusparse`, `nvidia-nccl-cu13`, `nvidia-nvshmem-cu13`, etc.).
- **Decision:** Skipped installing full CUDA PyTorch on a CPU-only 11 GiB host (`06-pocket-alba.mp3` omitted). While Pocket TTS is compelling for local zero-shot voice cloning and offers a PyTorch CPU-only wheel index (`https://github.com/kyutai-labs/pocket-tts#cpu-only-installation`, not separately benchmarked here), its default PyTorch/CUDA dependency tree makes it unsuitable as a zero-config default Inkpress engine compared to pure-ONNX `kokoro-onnx` (338 MB, CPU-only wheels) and `piper-tts` (61 MB).

---

## 4. Agent Token Overhead (Estimated): `ink audio` vs. Bespoke Scripting

Estimated comparison (not empirically measured across multi-run transcripts) when a coding agent is asked to add narration, an audio summary, or a 2-speaker podcast to a lesson:

| Approach | Tool Calls *(est.)* | Est. Context / Output Tokens | Failure Modes |
| :--- | :---: | :---: | :--- |
| **Bespoke ad-hoc scripts** *(discovering TTS libs, writing Python scripts, invoking ffmpeg loudnorm, padding silence, computing VTT, base64-embedding in HTML)* | **10–18 calls** | **4,000–8,000+ tokens** *(est.)* | Missing venvs, inconsistent LUFS loudness, broken math pronunciation (`e^z`, `ReLU`), desynced video/audio durations, external URL leaks in HTML. |
| **Inkpress `ink audio speak`** *(standalone MP3 / WAV / HTML Audio Card / 2-speaker dialogue)* | **1–2 calls** | **~200–350 tokens** *(est.)* | Deterministic presets (`tutor`, `warm`, `crisp`, `british`, `host`, `guest`), auto math/bio text normalization, built-in SHA-256 cache & loudnorm. |
| **Inkpress `ink lesson build ... --audio`** *(narrated motion MP4 or voiced interactive HTML)* | **0 extra calls** *(1 flag)* | **~5 tokens** *(est.)* | Exact beat-synced timings, automatic video `tpad`/duration matching, zero-external-URL single-file bundle. |

**Result:** Routing audio through `ink audio` avoids bespoke glue code and cuts multi-step agent turn overhead to 1–2 commands.

---

## 5. Recommended Inkpress Architecture

### 5.1 Tiered `auto` Engine Cascade (Local-Only Default)

`resolveEngine({ engine: 'auto' })` stays **strictly local-only** so an agent never sends script text to an external endpoint or spends BYOK API credits unless explicitly requested:

1. **`kokoro`** *(if `~/.inkpress/venvs/kokoro` + `~/.inkpress/models/kokoro/{kokoro-v1.0.onnx,voices-v1.0.bin}` exist)* — Best offline quality (RTF ~0.54–0.56 warm, multi-speaker, $0).
2. **`say`** *(macOS / `darwin` only)* — Zero-download OS native fallback.
3. **`piper`** *(if `~/.inkpress/venvs/piper` or `piper` on PATH + `.onnx` model exists)* — Ultra-fast offline VITS fallback (RTF 0.223, 61 MB).
4. **`espeak`** (`espeak-ng` / `espeak`) — Always-available local fallback (RTF 0.010) and deterministic CI test engine.

**Opt-in Online / BYOK Engines** (invoked ONLY via explicit `--engine <name>` or `ink profile --set audioEngine=<name>`, blocked by `--offline`):
- **`edge`** (`edge-tts`) — Free online neural with `WordBoundary` support.
- **`gemini`** (`GEMINI_API_KEY`), **`openai`** (`OPENAI_API_KEY`), **`elevenlabs`** (`ELEVENLABS_API_KEY`) — Expressive studio cloud voices via pure `fetch()`.

### 5.2 Beat-Synced Timing & Mastering Model

1. **Text Normalization (`cli/audio-text.mjs`):** Before synthesis, strip markdown and expand LaTeX/math/bio tokens (`\frac`, `e^z`, `x_1`, `ReLU`, `softmax`, `PCA`, `scRNA-seq`, `H&E`, plus optional lesson `pronounce` map) so every engine speaks clean prose at 155–175 WPM.
2. **Content-Addressed Caching:** Key every utterance by `SHA-256(engine, voice, rate, normalizedText)` in `~/.inkpress/state/audio-cache/` as silence-trimmed **48 kHz mono s16le WAV**. Re-builds hit cache in milliseconds.
3. **Single-Batch Synthesis:** Uncached Kokoro beats are synthesized in a single `tools/kokoro_synth.py` invocation so the 5.68s model load is amortized across the entire lesson or dialogue.
4. **Audio-Driven Beat Timings:** Measured trimmed WAV durations + inter-beat pauses (e.g., 220ms–350ms) become the source of truth for `window.__inkAudioTimings`:
   - **Video (`--format video --audio`):** Captures 24 fps JPEG frames (`--fps 24` default) into H.264 while each beat holds for `max(visualDuration, audioDuration + pad)` so narration never clips or drifts out of sync with animations; combined track is loudnorm-mastered (`-16 LUFS`, `-1.5 dBTP`).
   - **Interactive HTML (`--format play|page|class --audio`) & Audio Cards (`--format card`):** Normalized (`-16 LUFS`, `-1.5 dBTP`) mono MP3 clips are embedded strictly as `data:audio/mpeg;base64,...` alongside inlined fonts—maintaining Inkpress's **zero external URLs** single-file invariant.
   - **Subtle Earcons (`--sfx subtle`, locked default):** Pure-Node synthesized WAV cues (`tick`, `chime`, `ponder`, `pop`, peak ≤ -16 dBFS) mixed via soft limiter on beat transitions without external audio assets (pass `--sfx off` for dry voice).
