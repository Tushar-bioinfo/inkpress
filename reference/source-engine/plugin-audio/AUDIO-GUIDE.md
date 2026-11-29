# Inkpress Audio Guide

Reference for multi-speaker JSON scripts, custom pronunciation maps, lesson beat overrides, and opt-in cloud TTS engines.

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
Run: `ink audio speak --in script.json --format card --captions --out out/softmax-card.html`.

Plain-text `.txt` scripts auto-detect dialogue when lines start with `Name: ...` (or pass `--dialogue`):
```text
Host: Why normalize vectors before taking a dot product?
Guest: Otherwise a longer vector looks more similar even at the same angle.
```

## 2. Lesson `pronounce` & Beat Overrides (`lessons/<id>.js`)

Optional top-level `pronounce` and beat-level audio fields pass `ink lesson lint`:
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

## 3. Opt-in Online & BYOK Cloud Engines

Pass `--engine <name>` (or persist via `ink profile`) to use online neural voices:
- `edge` (free online neural, `$0`)
- `gemini` (`GEMINI_API_KEY` — `gemini-2.5-flash-preview-tts`, ~$0.015/min)
- `openai` (`OPENAI_API_KEY` — `gpt-4o-mini-tts`, ~$0.015/min)
- `elevenlabs` (`ELEVENLABS_API_KEY` — `eleven_flash_v2_5`, ~$0.04/min)

Persist defaults in `~/.inkpress/profile.json`:
```bash
ink profile --set audioEngine=kokoro --set audioVoice=tutor --set audioSfx=subtle
```
