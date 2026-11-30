# fable-video

Narrated teaching videos on any topic, in the Overprint look: pink and violet ink on warm paper. One picture per
scene stays still; a light walks over it one part per spoken clause, the camera leans in and pulls back, and a calm
local voice builds the idea by hand, then ties each piece to its textbook term and its symbol. Text on screen is
names and numbers only. An AI agent writes one film file; the `fable` tool checks it, renders it and encodes it.

**Output** per film, in `out/<id>/`: `<id>.mp4` (1920 x 1080, 30 fps) with voice, `<id>.srt`,
`script.md` (the spoken text beside what is on screen), storyboard sheets (`sheet-N.png`) and `proof.png` (8 frames
of the motion).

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
| `fable plan <id> [--table]` | text only: story and pace problems, totals; `--table` adds one line per beat |
| `fable check <id> [--only 3,4]` | one still per beat, picture lint, storyboard sheets |
| `fable still <id> <shot>[.<beat>] [--p 0.5]` | one full-size PNG of one beat, or mid-motion |
| `fable strip <id> <shot>[.<beat>] [--n 5]` | 2 to 9 mid-motion frames of a shot or a beat in one PNG: the way to look at a motion |
| `fable voice <id>` | speaks each beat with the local voice; cached by text |
| `fable build <id> [--only 3,4] [--workers 4] [--crf 18] [--max-mb N]` | check, voice, MP4, proof image; `--only` makes `<id>-clip.mp4`. No size limit unless `--max-mb` asks for one |
| `fable build <id> --cloud [--tasks 12] [--task-timeout 45m]` | the frames render in Google Cloud Run instead of on this machine; voice, sound mix and the final file stay local. Needs the viz-vid cloud render tool (found through the `cloud-render` skill, or `FABLE_CLOUD_RENDER=<path to render-cloud.mjs>`). Paid compute: ask the owner first |
| `--theme day\|night` on `check`, `still`, `build` | `night` = the same film on dark paper with cyan in place of violet; `theme: 'night'` in the film file does the same |
| `fable example [name]` | lists the example films, or prints one's path |

Exit codes: 0 ok, 1 lint or build failed, 2 usage or environment. Voice and speed are set in the film
(`Fable.film({ voice, speed })`). Temp files go to `$FABLE_TMP` (or the system temp folder) and are removed.
Nothing is written inside this folder at run time. Every command appends one line to `out/<id>/run.jsonl` (the run
journal: command, seconds, a hash of the film file, check totals, which rule fired on which beat, images made). A 3-minute film builds in about 6 to 11 minutes on 6 cores.

## Install

Link or copy this folder as a skill named `fable-video` (for example `~/.claude/skills/fable-video`). To use the
subagents, also link `agents/fable-author.md` and `agents/fable-critic.md` into your agents folder.

## Files

- `SKILL.md`: the agent's workflow. `AUTHOR.md`: the one guide for writing a film (form, teaching, API, drawing
  kit, motion basics). `ADV.md`: the opt-in page for `adv` (the real thing in close detail and real motion, down to the cause); plots stay plain.
- `agents/`: `fable-author` (makes one film from a topic) and `fable-critic` (fresh-eyes review of the sheets).
- `bin/fable`, `kit/`: the tool and the drawing kit. `examples/`: finished films (`spread` is the teaching model).
- `test/smoke.sh` (about 1 minute; it also runs `test/motion.test.mjs`), `test/regress.sh` (about 70 s), `test/refs.sh` (builds the examples in full).
