# Opt-in voice providers

Local **Kokoro** (`af_heart`, speed `0.84`) is always the default voice for `fable voice` and `fable build`.

## Policy
- Running `fable voice <id>` or `fable build <id>` with no provider flag always uses Kokoro.
- `FABLE_VOICE_PROVIDER` accepts only `kokoro` (a hard lock for tests and cold runs). Any other value exits `2` on every voice-aware command (`plan`, `check`, `still`, `strip`, `voice`, `build`, `doctor`), and passing `--voice-provider <profile>` while `FABLE_VOICE_PROVIDER=kokoro` is set exits `2`. Under `FABLE_VOICE_PROVIDER=kokoro`, `fable doctor` also skips running external profile `doctorCmd`s.
- `$FABLE_HOME/config.json` (`~/.fable/config.json`) defines named profiles only; it never sets a standing default that overrides Kokoro.
- Film files never name a provider.
- External providers activate only on an explicit per-command flag:
  - `--voice-provider <profile>` — looks up `voiceProfiles.<profile>` (or `audio.providers.<profile>`) in `$FABLE_HOME/config.json` (`--voice-provider kokoro` is also accepted). Pass the same `--voice-provider <profile>` to `plan`, `check`, `still`, or `strip` when inspecting an externally voiced film so real voiced durations are used.

## Profile schema (`$FABLE_HOME/config.json`)

```json
{
  "voiceProfiles": {
    "myvoice": {
      "cmd": ["node", "/abs/path/to/my-voice-adapter.mjs"],
      "doctorCmd": ["my-tts-cli", "doctor", "--offline"],
      "voice": "SpeakerName",
      "ver": 1
    }
  }
}
```

- `fable doctor` reports configured profiles as `opt` and never fails if an opt-in profile is absent or unready (any secret patterns in `doctorCmd` output are redacted).
- **Bump `ver` whenever your adapter changes how it sounds** (e.g., DSP, onset trim, normalization, or model/voice defaults outside the fingerprinted fields) so Fable invalidates cached WAVs and re-voices cleanly.

## External command protocol (stdin JSON -> WAV files)

`voice.mjs` spawns `cmd[0]` with `cmd.slice(1)` (with a 5-minute timeout) and writes one JSON document to stdin:

```json
{
  "protocol": 1,
  "profile": "myvoice",
  "filmId": "example",
  "voice": null,
  "pronounce": {},
  "profileConfig": {},
  "jobs": [
    {
      "id": "s1.1",
      "key": "0123456789abcdef",
      "scene": "intro",
      "shot": "s1",
      "shotIndex": 0,
      "beat": 0,
      "rawText": "Here A always pairs with T.",
      "text": "Here A always pairs with T.",
      "out": "/abs/path/out/example/audio/0123456789abcdef.wav.tmp-1234-0.wav"
    }
  ]
}
```

- `rawText` is clean English with only the film's `pronounce` overrides and Unicode Greek expansion applied (never Kokoro's espeak-ng respellings).
- Fable hands each job a unique temporary `.wav` path in `job.out`. The adapter writes a valid RIFF/WAVE file to each `job.out` and exits `0`. Fable verifies exit `0`, file existence, RIFF/WAVE header, and `ffprobe` duration before atomically renaming each file into the cache, and removes all temp files on any failure so partial outputs are never cached.
- Cache entries for external providers store `provider`, `profile`, `fingerprint` and `ver` in `audio/index.json` so switching between Kokoro and an opt-in provider never serves stale audio, while Kokoro cache keys stay unchanged.
- Never place API keys in `config.json` or inside `plugin-fable/`; let the local adapter manage its own auth outside the plugin.
