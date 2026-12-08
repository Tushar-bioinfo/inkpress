# Opt-in voice providers

Local **Kokoro** (`af_heart`, speed `0.84`) is always the default voice for `fable voice` and `fable build`.

## Policy
- Running `fable voice <id>` or `fable build <id>` with no provider flag always uses Kokoro.
- `FABLE_VOICE_PROVIDER` accepts only `kokoro` (a hard lock for tests and cold runs). Any other value exits `2`, and passing `--voice-provider` or `--voice-cmd` while `FABLE_VOICE_PROVIDER=kokoro` is set exits `2`.
- `$FABLE_HOME/config.json` (`~/.fable/config.json`) defines named profiles only; it never sets a standing default that overrides Kokoro.
- Film files never name a provider.
- External providers activate only on an explicit per-command flag:
  - `--voice-provider <profile>` — looks up `voiceProfiles.<profile>` (or `audio.providers.<profile>`) in `$FABLE_HOME/config.json` (`--voice-provider kokoro` is also accepted).
  - `--voice-cmd "<executable> [args]"` — runs an external command directly for that invocation.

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

`fable doctor` reports configured profiles as `opt` and never fails if an opt-in profile is absent or unready.

## External command protocol (stdin JSON -> WAV files)

`voice.mjs` spawns `cmd[0]` with `cmd.slice(1)` and writes one JSON document to stdin:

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
      "out": "/abs/path/out/example/audio/0123456789abcdef.wav"
    }
  ]
}
```

- `rawText` is clean English with only the film's `pronounce` overrides and Unicode Greek expansion applied (never Kokoro's espeak-ng respellings).
- The adapter writes a valid RIFF/WAVE file at each `job.out` (atomically) and exits `0`.
- Cache entries for external providers store `provider`, `profile`, `fingerprint` and `ver` in `audio/index.json` so switching between Kokoro and an opt-in provider never serves stale audio, while Kokoro cache keys stay unchanged.
- Never place API keys in `config.json` or inside `plugin-fable/`; let the local adapter manage its own auth outside the plugin.
