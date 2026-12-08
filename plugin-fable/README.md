# fable-video

Narrated teaching videos on any topic, in the Overprint look: pink and violet ink on warm paper. One picture per
scene stays still; a light walks over it one part per visual beat, the camera leans in and pulls back, and a calm
local voice builds the idea by hand with automatic cognitive-load pauses, then ties each piece to its textbook term and its symbol. Text on screen is
names and numbers only. An AI agent writes one film file; the `fable` tool checks it, renders it and encodes it.

**Output** per film, in `out/<id>/`: `<id>.mp4` (1920 x 1080, 30 fps) with voice, `<id>.srt`, `script.md` (the spoken
text beside what is on screen), storyboard sheets (`sheet-N.png`), motion strips (`strip-moving.png` / `strip-*.png`)
and `proof.png` (8 frames of the motion).

## Needs

- node 22 or newer (no npm packages)
- Google Chrome (headless; set `CHROME_PATH` if it is not found)
- ffmpeg
- a local Kokoro voice: python with `kokoro_onnx` and the model files (`KOKORO_PYTHON`, `KOKORO_MODEL`,
  `KOKORO_VOICES`; default: the Inkpress audio install under `~/.inkpress`)

`fable doctor` checks each one and says how to point to it.

## Commands

Run from your project folder (or add `--dir <project>`); films live in `films/<id>.js`, output goes to `out/<id>/`.

| command | does |
|---|---|
| `fable doctor` | checks node, Chrome, ffmpeg and the voice |
| `fable new <id> [--title "..."]` | writes `films/<id>.js` from the template; never overwrites |
| `fable plan <id> [--table\|--brief] [--profile <learner.json>]` | text only: story, flow and pause check (2.4 wps, 75..600 s/episode); `--profile` adds recall hints (opt-in; never read unless passed) |
| `fable check <id> [--only a,b] [--workers N]` | one still per beat, picture lint, storyboard sheets |
| `fable still <id> <shot>[.<beat>] [--p 0.5]` | one full-size PNG of one beat, or mid-motion |
| `fable strip <id> <shot>[.<beat>] [--n 5]` | 2 to 9 mid-motion frames of a shot or a beat in one PNG |
| `fable strip <id> a,b.2,c \| --moving` | many strips on one warm Chrome + one contact sheet (`strip-multi.png` or `strip-moving.png` for every moving shot: a `set`, a `c.carry` glide, or a change on `c.now`) |
| `fable voice <id> [--voice-provider <profile>\|--voice-cmd <cmd>]` | speaks each beat with local Kokoro by default (cached); opt-in external command provider via per-command flag only (see `kit/tools/providers/README.md`) |
| `fable build <id> [--only a,b] [--workers N] [--crf 18] [--max-mb N] [--voice-provider <profile>\|--voice-cmd <cmd>]` | check, voice, MP4, proof image; `--only` makes `<id>-clip.mp4`. Kokoro is always the default unless `--voice-provider` or `--voice-cmd` is passed on that command. No size limit unless `--max-mb` asks for one |
| `fable build <id> --cloud [--tasks N] [--task-timeout 45m]` | renders frames in Google Cloud Run while keeping voice and encode local (needs `cloud-render` or `FABLE_CLOUD_RENDER`). Paid compute: ask the owner first |
| `--theme day\|night` on `check`, `still`, `build` | `night` = dark paper with cyan in place of violet; `theme: 'night'` in the film file does the same |
| `fable example [name]` | lists the example films, or prints one's path |
| `fable series init <slug> --topic "..." --parts "Q1\|Q2\|Q3" [--toy "..."] [--hero "..."]` | scaffolds a series (1–6 episodes accepted, 2–4 advised) in `series/<slug>.json` plus `series/<slug>-shared.js` (auto-loaded when `Fable.film({ series, part, use })` is set) |
| `fable series show <slug>` / `record <slug> --part N --id <filmId> [--title "..."] [--terms a,b] [--loop "..."] [--close-loop "..."] [--secs N]` | shows series state, terms taught and open loops; records an episode |
| `fable profile show \| knows <concept> <0..3> \| note --topic t --note n \| import-vizos [--from <learner.yaml>]` | opt-in learner profile (`~/.fable/learner.json`, `$FABLE_HOME`, or `--profile <path>`); `import-vizos` reads `~/.viz-os/learner.yaml` read-only; never read by `plan`/`check`/`strip`/`build` unless `--profile` is passed |
| `fable harvest <id>` | copies `/* @harvest name: contract */` domain-free helpers from `films/<id>.js` to `atelier/harvest/` + `queue.md` (never writes inside the plugin) |
| `fable note --kind kit\|lint\|doc\|motion\|build --ref <rule\|api> --at <film:shot.beat> --text "..." [--notes <path>] [--global]` | logs one deduplicated line in `atelier/FIELD-NOTES.md` (cap 80 open; `--global` writes `$FABLE_HOME/field-notes.md`) |

Exit codes: 0 ok, 1 lint or build failed, 2 usage or environment. Voice, speed and pronunciation are set in the film
(`Fable.film({ voice, speed, pronounce })`). Temp files go to `$FABLE_TMP` (or the system temp folder) and are removed.
Nothing is written inside this folder at run time: every command refuses (exit 2) a destination inside the plugin or the viz-os home (`~/.viz-os`, `$VIZOS_HOME`), also when a symbolic link leads there. Every command appends one line to `out/<id>/run.jsonl`. A 3-minute
film builds in about 6 to 11 minutes on 6 cores.

## Install

`bin/fable-install` links this folder as the skill `fable-video` for Claude Code, Codex, Gemini / Antigravity and Grok,
plus the `fable-author` and `fable-critic` agents for Claude Code. It is safe to rerun and never replaces a real folder
without `--force`. `bin/fable-install --check` reports each link and runs `fable doctor`; `--uninstall` removes the links.

## Files

- `SKILL.md`: the agent's workflow. `AUTHOR.md`: the one guide for writing a film (form, teaching, API, drawing
  kit, motion basics). `ADV.md`: the opt-in page for `adv` (close detail and real motion, down to the cause); plots stay plain.
- `agents/`: `fable-author` (makes one film from a topic) and `fable-critic` (fresh-eyes review of the sheets and strips).
- `bin/fable`, `kit/`: the tool and the drawing kit. `examples/`: finished reference film (`eigenvectors`).
- `test/smoke.sh` (runs `words`, `voice-teaching`, `voice-providers`, `motion`, `real`, `look`, `kit`, `table`, `v3-cli`, `install`, `stale` unit tests + template smoke), `test/regress.sh`, `test/refs.sh` (full example builds).
