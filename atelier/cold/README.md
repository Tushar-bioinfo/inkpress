# Cold runs: can a fresh agent make a film on a topic the plugin has never seen?

A cold run is one agent that gets only the plugin folder and a one-line topic. It reads `SKILL.md` and `AUTHOR.md`,
writes one film file, checks it with `fable check`, and reports. Nobody helps it and it does not see the other runs.
The film is then built without any edit to its file.

All numbers below are from output seen on 2026-11-29. "unknown" means the tool did not report it.

## The nine films

| folder | topic | model | shots / beats | check (ok, fail, hint) | lit thing fills | tool calls | check rounds | tokens | video | built |
|---|---|---|---|---|---|---|---|---|---|---|
| `descent-opus` | gradient descent | Claude Opus 5.5, medium | see film | 0 fail | see film | unknown | unknown | unknown | 178.5 s | local |
| `descent-hydrogen` | gradient descent | Gemini 4 Hydrogen, high | see film | 0 fail | see film | unknown | unknown | unknown | 168.5 s | local |
| `dns-opus` | how a browser finds a website | Claude Opus 5.5, medium | 27 / 62 | 9, 0, 53 | 44 % | 25 | 2 | 135,631 | 241.0 s, 41.91 MB | local, 19 m 34 s |
| `dns-hydrogen` | how a browser finds a website | Gemini 4 Hydrogen, high | 20 / 39 | 18, 0, 21 | 55 % | 21 | 4 | unknown | 162.6 s, 44.74 MB | local, 14 m 58 s |
| `dns-sol` | how a browser finds a website | GPT-6.2 Sol, medium | 17 / 38 | 11, 0, 27 | 37 % | 19 | 3 | unknown | 133.9 s, 21.98 MB | local, 4 m 50 s (voice cached) |
| `pcr-hydrogen` | how PCR copies DNA | Gemini 4 Hydrogen, high | 16 / 41 | 21, 0, 20 | 55 % | 13 | 2 | unknown | 170.9 s, 43.24 MB | cloud, 9 m 7 s |
| `passive-opus` | the passive voice | Claude Opus 5.5, medium | 21 / 51 | 18, 0, 33 | 44 % | 12 | 5 (2 full, 3 partial) | 98,821 | 179.9 s, 43.07 MB | cloud, 8 m 57 s |
| `passive-hydrogen` | the passive voice | Gemini 4 Hydrogen, high | 15 / 40 | 24, 0, 16 | 60 % | 22 | 3 | unknown | 159.5 s, 67.58 MB | cloud, 7 m 19 s |
| `search-hydrogen` | binary search | Gemini 4 Hydrogen, high | 22 / 46 | 19, 0, 27 | 67 % | 27 | 5 | unknown | 167.2 s, 72.43 MB | cloud, 8 m 38 s |

- "check" is the totals line of `fable check`: beats with no remark, beats that fail (a build refuses these), beats
  with a hint (the agent may ignore a hint when the frame is good).
- "lit thing fills" is the scale read-out of `fable check`: how much of the frame the lit thing spans, median over
  beats. The four example films read 53 to 72 %.
- The two gradient-descent films are from the first wave, before these measurements were kept.
- The three website films were built with the plugin as it was when those agents ran (commit `eee802d`). The four
  later films were written against commit `49335d4` and built with the current plugin; the changes in between
  (night theme, `L.row`) do not touch what those films draw.
- Local build times are from a machine that other render jobs were loading at the time. Cloud times are with
  12 Cloud Run tasks; voice lines were made first and are not in the cloud time.

Each folder holds the film file, the video, captions (`.srt`), `script.md` (spoken text beside what is on screen),
`proof.png` (8 frames from the built video) and the storyboard sheets the agent looked at.

## What the runs show

1. **Every run finished with no failing beat, and every film built with no edit to its file.** Seven of seven on topics the guide does
   not mention (a network system, a lab method, a grammar rule, an algorithm), across three model families.
2. **The teaching method carries over.** Every film opens on a question, tries the obvious wrong idea and shows it
   fail, works a small case by hand, then puts the textbook word on the thing already on screen (resolver, primer,
   past participle, midpoint, logarithm). The ones read closely end on the case where the idea breaks (a stale saved
   answer, the plateau, a verb with no receiver, an unsorted list).
3. **Spend is near the target.** 12 to 27 tool calls a film against a target of about 20; 2 to 5 check rounds.
4. **Models differ in boldness, not in correctness.** Opus draws the richest films (more shots, more motion, a
   second worked case). Hydrogen is solid and got better between its first and later runs. GPT Sol teaches correctly
   but draws a timid row of small pale boxes (lit thing fills 37 %).
5. **Weak spots seen in the stills, and what was done**
   - Hydrogen likes pale dotted tiles with a word on top (`L.chip` with a low `tone`): the letters merged with the
     dots. Fixed in the kit after these runs: the word now sits on a clean paper window
     (`pale-tile-before-after.png` in this folder). The films here were built before that fix.
   - Small named boxes in a row (GPT Sol, first Hydrogen run). The bolder chip default and `L.row` came after those
     runs; no cold run has used `L.row` yet.
   - `Fable.kit.words` read one million digit by digit, so the binary-search agent wrote that spoken number by hand.
     Fixed after these runs: it now speaks whole numbers up to the trillions.
   - Cloud-built films are larger per second (0.24 to 0.43 MB/s against 0.16 to 0.28 MB/s local) because cloud
     frames are lossless before the encode, so all the paper grain survives. There is no size limit, so this is left.

## Not checked

- No film was watched in motion or heard from start to end by the author of this file: the read above is from the
  storyboards and the 8 proof frames of each video. Each video has a voice track (checked with `ffprobe`).
- Hydrogen and GPT Sol token counts: the delegate tool does not report them.
