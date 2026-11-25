# Inkpress Audio Guide

Reference for multi-speaker JSON scripts, custom pronunciation maps, beat overrides, procedural SFX, and BYOK cloud TTS engines.

## 1. Structured JSON Script (`--in script.json`)

```json
{
  "title": "Why Softmax Needs Exp",
  "engine": "auto",
  "voice": "host",
  "sfx": "subtle",
  "pronounce": { "softmax": "soft-max", "z_i": "z sub i" },
  "segments": [
    { "speaker": "Host", "voice": "host", "text": "Why not divide raw logits directly?", "pauseMs": 220 },
    { "speaker": "Guest", "voice": "guest", "text": "Negative logits would break shares. Raising e to z makes every score positive." }
  ]
}
```
Run in 1 call: `ink audio speak --in script.json --format card --captions --out out/softmax-card.html`.

Plain-text `.txt` scripts also auto-detect dialogue when lines start with `Name: ...` (or pass `--dialogue`):
```text
Host: Why normalize vectors before taking a dot product?
Guest: Otherwise a longer vector looks more similar even at the same angle.
```

## 2. Lesson Narration & Pronunciation (`lessons/<id>.js`)

Optional top-level `pronounce` and beat-level audio fields pass `ink lesson lint` cleanly:
```js
Ink.lesson({
  id: 'softmax',
  pronounce: { ReLU: 'rel-loo', 'e^z': 'e to the z' },
  beats: [
    {
      name: 'lift',
      shot: ['dive', 'arch.exp'],
      say: 'Each score rides the exponential curve above zero.',
      narration: 'Now lift every score with the exponential curve, so even minus one becomes positive.',
      audioLead: 0.35,
      audioHold: 0.65,
    },
  ],
});
```
Build any narrated format directly:
- Video MP4: `ink lesson build lessons/softmax.js --format video --audio --sfx subtle --captions --out out/softmax.mp4`
- Interactive Step / Play / Class HTML: `ink lesson build lessons/softmax.js --format page --audio --out out/softmax.html`

## 3. Procedural Earcons (`--sfx subtle|off`)

Zero external audio files: `cli/audio-sfx.mjs` synthesizes soft Riso cues (`tick` at beat cuts, `ponder` at think stops, `chime` on completion, `pop` on card start) strictly bounded below `-16 dBFS`. Default is **`subtle`** (pass `--sfx off` for dry voice).

## 4. BYOK Cloud Engines & Profile Defaults

Set an env var to unlock expressive LLM-native or studio cloud voices:
- `GEMINI_API_KEY`: `--engine gemini` (`gemini-2.5-flash-preview-tts`, ~$0.015/min)
- `OPENAI_API_KEY`: `--engine openai` (`gpt-4o-mini-tts`, ~$0.015/min)
- `ELEVENLABS_API_KEY`: `--engine elevenlabs` (`eleven_flash_v2_5`, ~$0.04/min)

Persist defaults in `~/.inkpress/profile.json`:
```bash
ink profile --set audioEngine=kokoro --set audioVoice=tutor --set audioSfx=subtle
```
