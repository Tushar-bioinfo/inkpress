# What to watch for this change

Each topic branch rewrites this file for its own change. The owner approves it with
`studio approve atelier/SHOW.md --scope merge-stable` after watching what it lists.

## `fable/modes-docs`: real-thing craft by default (`ADV.md`) + `mode: 'quick'` (~1 min films)

Stacked on `fable/vis-cue` (`265bf4b5`). Commits: A `e4301fc` (code + `voice-teaching` tests), B `4fc6206` (docs + `stale` S7 + backlog), C (this `SHOW.md`).
Spec: `atelier/v4/modes-docs/SPEC.md` (reviewed & **APPROVED** by Primary Thinker Fable 5.2 High).
All proofs are unmodified cold runs by Opus 5.5 Medium (`FABLE_VOICE_PROVIDER=kokoro`, MP4s via `$cloud-render`) under `atelier/v4/modes-docs/cold/` on the `fable/v4` worktree (`t3-4b8cd8fb-…`).

### 1. Gate G2-5 Pair — Same Topic, Default Craft vs. Quick Mode (Watch Side by Side)
- **Proof 1 — Default real-thing craft (NO `"adv"` keyword in prompt):**
  - Prompt: *"Make a video explaining how a heart valve keeps blood flowing one way."*
  - Result: automatically read `SKILL.md` + `AUTHOR.md` + `ADV.md` on the first batch, **13 tool calls**, `14 shots / 43 beats`, **`328.9 s` / `105.31 MB`**, `check: 25 ok, 0 allow, 0 fail, 18 warn`, `time: lint 14 s, voice 0 s (43 cached), frames 546 s (9868 in the cloud), encode 27 s, total 9 m 58 s`.
  - Files: `atelier/v4/modes-docs/cold/valve-default/opus/out/heart-valve/{heart-valve.mp4,sheet-1.png,sheet-2.png,strip-moving.png,proof.png}`
  - **What to watch (`ADV.md` finish line):** Can a stranger name the valve and point to the leaflets and cords? Does every verb of the cause chain happen on the valve itself? Do blood streaks and leaflets move truthfully?
- **Proof 2 — Quick mode (`mode: 'quick'`):**
  - Prompt: *"Make a quick, about one-minute video explaining how a heart valve keeps blood flowing one way."*
  - Result: automatically set `mode: 'quick'`, skipped `ADV.md`, **15 tool calls**, `7 shots / 12 beats`, **`84.1 s` / `54.22 MB`**, `plan: 0 fail, 0 warn` (**0 `filmSize` warns**), `check: 8 ok, 0 allow, 0 fail, 4 warn`, `time: lint 19 s, voice 0 s (12 cached), frames 353 s (2524 in the cloud), encode 8 s, total 6 m 36 s`.
  - Files: `atelier/v4/modes-docs/cold/valve-quick/opus/out/heart-valve/{heart-valve.mp4,sheet-1.png,strip-moving.png,proof.png}`
  - **What to watch:** Is every step still one clear picture and one sentence? Does it feel calm (not compressed)? Is the takeaway one sentence you could repeat?

### 2. Supporting Cold Proofs (Zero Render)
- **Proof 0 (12-topic blind read-rule check, `SKILL.md` only):** **`12/12` exact match** — heart valve, wing lift, capillary action, neuron firing, CT scanner, and `adv covariance` all added `ADV.md`; covariance, SVD, Bayes' rule, quicksort, TCP handshake, and `quick heart valve` all skipped `ADV.md`.
- **Proof 2b (`svd-quick` voice-only, prompt: *"Make a quick ~1-minute video explaining singular value decomposition."*):** set `mode: 'quick'`, skipped `ADV.md`, **12 tool calls**, `4 shots / 12 beats`, **`77.0 s` voiced** (down from `110.2 s` before `mode: 'quick'`), `plan: 0 fail, 0 warn` (**0 `filmSize` warns**), `check: 10 ok, 0 allow, 0 fail, 2 warn`. Sheet: `atelier/v4/modes-docs/cold/svd-quick/opus/out/svd/sheet-1.png`.

### 3. Receipts
- `studio guard check-docs`: `PASS` (`SKILL.md` 42L / 4,639 B; `AUTHOR.md` 283L / 32,547 B; `ADV.md` 124L / 9,128 B; `.studio/backlog.md` 88L / 7,803 B — fixes pre-existing 91-line guard off-by-one and logs owner-deferred equation-underline padding polish).
- `stale`: `PASS (0 hits, S1-S7 ok)` including `advOptIn` + `S7`; `voice-teaching`: `253/253 ok`; `voice-providers`: `63/63 ok`; `cue`: `44/44 pass`; `look`: `81/81 pass`.
- `studio verify unit`: PASS bound to final HEAD in `.studio/receipts.jsonl`.

---

## `fable/vis-cue`: words stay in their plates, the pink hero number, the target-adaptive cue

Stacked on `fable/voice-providers` (`5b9fe85`). Three commits: A `118f8d6`, B `e4dcb65`, C `e6062b1`.
Spec: `atelier/v4/vis-highlight/SHIP-SPEC.md`. Proofs are in `atelier/v4/vis-cue/` on the v4 orchestration
worktree (`t3-4b8cd8fb-…`). The MP4s are not in git; rebuild them from `atelier/v4/vis-cue/films/`.

### 1. Watch
- `spill-before-after.png` (base left, branch right, same film code). **Is any word outside its box on the right?**
  The chip grows to fit its word. A mark sized from the wrong face now fails `textSpill` (13.3 px), and the
  `measure: true` fix fits it. A table cell scales its type from 48 to 40.2 px to fit. A cell that still overhangs
  at the 40 px floor fails `textSpill` (102.4 px).
- `num-a1-before-after.png` (day and night, 72 / 110 / 200 px, a scene like your frame, plus a 2x zoom).
  **Does the pink number read at a glance, and is it clearly not the violet one?** It is a pink face with a dark
  outline (cyan by night), and its offset shrinks with size. The violet, paper and mix numbers are pixel-identical
  to the base (hash test).
- `cue-mixed.mp4` (51.3 s, day) and `cue-mixed-night.mp4` (12.9 s, night). **Does your eye reach the target
  before the word is said? Does any underline ↔ wash change look like a morph?** Words get an underline, a
  line or arrow gets a stroke wash, and a table column, row or cell gets a box wash. The same kind glides; a change of
  kind cross-fades (old out 0.25 s, new in 0.30 s). Mixed moments in the day film: 43.2 s (underline → column
  wash) and 46.9 s (column wash → underline). `cue-stills.png` shows these moments at 0 / 0.12 / 0.25 / 0.42 s.

### 1b. Watch after the review fixes (Fable 5.2 review, 7 must-fix items)
- `eigenvectors-cue-cap.png` (`examples/eigenvectors` 02.1, 02.2, 03.1, 04.1; the cap at 45 % left, 25 % right).
  **Is the pink panel behind the whole grid gone on the right, and does nothing else change?** A box wash is now
  capped at 25 % of the frame; underlines and stroke washes keep their 45 % cap.
- `cue-stills.png`, rows marked NEW. **Reveal + focus:** at beat +0 s and +0.15 s there is no pink mark on blank
  paper; the mark starts 0.15 s after its part starts to fade in. **Moving target:** the underline rides under the
  word as `set` slides it (x 500 -> 1400). **Growing target:** the wash grows with the bar (w 300 -> 1200), never ahead.
  A later beat that leaves the target where it is keeps the mark at rest (no second landing pulse).
- `cue-mixed.mp4` (rebuilt on `07d9f36`, Cloud Run, 75.0 s, 30.5 MB) now ends with the shots `reveal` (51.1 s) and
  `move` (59.5 s): the same moments in motion. `cue-mixed-contact.png` = frames cut from the MP4 at the
  `cue-stills.png` moments. `cue-mixed-night.mp4` was not rebuilt (its one shot is unchanged).

### 1c. Watch after the cue polish (`atelier/v4/vis-highlight/POLISH-SPEC.md`)
The rule now: words and math get an underline, lines and arrows a wash along the stroke, a box wash is printed only
on a spot (a table place or a `c.spot` box), and a filled figure (a fill, a closed outline, `L.axes`, `L.term`,
`L.chip`, `L.cells`) gets no mark at all. Proofs are in `atelier/v4/vis-highlight/polish/` on the v4 worktree
(settled `fable check` stills, local, no cloud render; the cold-run films were copied, `cmp` identical, never edited).
- `opus-before-after-crops.png` (Opus SVD 02.2, 04.3, 02.1, 06.1). **02.2: does the bar sit below the bracket feet
  now?** It sat 8 px inside them. **04.3:** no box on `Σ` and no shade on `SINGULAR VALUES`; the term's own pink
  bar is the only bar. **02.1, 06.1:** the pink boxes on the filled circle and the cell image are gone.
- `neon-before-after-crops.png` (Neon SVD 02.3, 03.3, 04.3, 07.1). **Is any term still shaded?** `MATRIX`,
  `SINGULAR VECTORS` and `SINGULAR VALUES` lose their boxes; 07.1 (6 x 6 heatmap) had no box and has none.
  `fable check` now warns `cueSkipped` on the 7 beats whose `cue:` names a figure (0 fails).
- **Taste question (a):** Opus 04.1 and 04.4, where a bar now sits under lit math next to a figure (04.1: two short
  bars under `U` and `V^T` plus a wash on the two arcs; 04.4: a bar under `A =`, the term keeps its own bar).
- **Taste question (b):** `eigenvectors-after-sheet.png`, beats 2.2, 3.1, 3.3 and 17.3: new arrow washes where
  there was no mark. Also 3.2 and 5.2 change from boxes to arrow wash + underline, 15.2 from a box to an underline,
  and the matrix bars at 6.1, 8.1 and 11.1 sit clear of the brackets.
- Not rebuilt: `cue-mixed.mp4`. Its 6.2 (`L.chip`) and 7.3, 7.4 (`L.block` bar) now get no cue; 4.2's label gets a bar.
- Receipts: `smoke.sh` PASS (voice-teaching 245/245, voice-providers 63/63, real 87/87, look 81/81, kit 473/473,
  cue 44/44, table 85/85, v3 cli 113/113, install 45/45, stale 0 hits); `regress.sh` 41 pass, 0 fail;
  `studio guard check-docs` PASS; `AUTHOR.md` 32,305 B, `SKILL.md` 4,540 B. `studio verify unit` runs on the commit.

### 2. Receipts (on `e6062b1`; the proof commit changes no plugin file)
- `smoke.sh`: PASS (look 76/76, cue 24/24, real 87/87, kit 473/473, table 85/85, voice-providers 63/63, stale 0 hits).
- `regress.sh`: 41 pass, 0 fail. `studio verify unit`: PASS. `studio guard check-docs`: PASS.
- `fable check` on `examples/eigenvectors`: 57 ok, 0 fail, 5 warn, the same as on the base.

---

## `fable/voice-providers` — Vendor-Neutral Opt-In Voice Provider Seam & Local Gemini Adapter

Stacked on `fable/v4-teaching` (`cc5c52e`). Implements Owner Gate G1-F & D5: **Kokoro (`af_heart`, `0.84`) remains the default voice everywhere** (public repo and local machine); external TTS providers activate strictly per command via `--voice-provider <profile>` (defined in `$FABLE_HOME/config.json`).

### 1. What changed
- **Public plugin (`plugin-fable/`, 100% vendor-neutral, zero npm deps, zero credentials):**
  - `kit/tools/providers/kokoro.mjs`: isolates Kokoro ONNX synth, R2 `"eh"` / clause-acronym / espeak-ng respellings, and byte-identical Kokoro cache keys (pinned literal `9aba6c2d04ddc2a9`, zero re-voicing of existing Kokoro films).
  - `kit/tools/providers/command.mjs`: generic stdin-JSON external command adapter receiving clean raw English (film `pronounce` + Greek expansion only, never Kokoro hacks), with **atomic temp-path staging** (`*.tmp-<pid>-<idx>.wav` validated via exit `0` + file exists + RIFF/WAVE + `ffprobe` before `renameSync`, with `finally` cleanup so crashed/partial providers never pollute the cache), 5-minute subprocess timeout, extended secret redaction (`Bearer`, `ya29.`, `AIza`, `sk-`), distinct cache keys, and offline `fable doctor` `opt` reporting (with redaction).
  - `kit/tools/voice.mjs`, `kit/tools/film.mjs`, `kit/film.html`, `bin/fable`: strict G1-F / Blueprint §5 resolver (`--voice-provider <profile>` only; `--voice-cmd` removed; `FABLE_VOICE_PROVIDER` accepts only `kokoro` as a hard lock across `plan`, `check`, `still`, `strip`, `voice`, `build`, and `doctor`; `fable doctor` skips external `doctorCmd`s under `FABLE_VOICE_PROVIDER=kokoro`; provider propagation into `still`/`strip`; script-named provider notices and provider-switch notices; per-provider freshness isolation in `audio/index.json` + `durations.js` + `film.html`).
  - `kit/tools/providers/README.md`, `test/stale.test.mjs`, `test/voice-providers.test.mjs`, `test/{smoke,regress,refs}.sh`: human provider docs kept cleanly in `kit/tools/providers/README.md` (with `ver` bump note; `plugin-fable/README.md` restored to the flag-ban scan set and `voice.mjs`/`providers/*`/`film.html` added to the vendor-name scan set in `stale.test.mjs`); `FABLE_VOICE_PROVIDER=kokoro` pinned in test scripts; 63 offline unit + CLI checks in `voice-providers.test.mjs` with zero `$HOME` or vendor imports.
- **Owner's local opt-in adapter (outside `plugin-fable/`, in `~/.fable/`):**
  - `~/.fable/bin/fable-gemini-voice.mjs` + `~/.fable/bin/fable-gemini-voice.test.mjs` + `~/.fable/config.json` (`voiceProfiles.gemini`, no standing default, no API key stored): Track B2 winning preset (`flash` only for G-Scene `<long pause>` valley slicing when `sceneMode === true`, fail-closed `[90, 290] WPM` + `>= 0.45 s` guard and automatic G-Beat fallback, `onsetTrim === false` honored in both G-Scene and G-Beat, strict numeric `targetRmsDb` validation, 5-minute subprocess timeout, extended redaction).

### 2. What to listen to (`atelier/v4/b3-proof/PROOF.md` on the `fable/v4` research branch)
Proof audio and notes live under `atelier/v4/b3-proof/` on the `fable/v4` research branch (kept out of this plugin branch). Two-beat scratch film (`"Look at how a cell turns DNA into protein."` / `"Here A always pairs with T."`) run through `fable voice` (default Kokoro) and `fable voice --voice-provider gemini` (`$0.0018` spend, 1 G-Scene call, logged in `atelier/v4/SPEND.md` on `fable/v4`):

| Voice | Final mixed file (on `fable/v4`) | Beat 2 spoken text | `mixAudio` gain | Final mix active RMS | Final mix LUFS | True peak |
|---|---|---|---:|---:|---:|---:|
| Default Kokoro (`af_heart`, `0.84`) | `atelier/v4/b3-proof/kokoro-mix.wav` | `Here eh always pairs with T.` | `+4.5 dB` | `-18.72 dBFS` | `-20.9 LUFS` | `-2.0 dBFS` |
| Opt-in Gemini (`Callirrhoe`, `tutor`, `targetRmsDb: -23.0`) | `atelier/v4/b3-proof/gemini-mix.wav` | `Here A always pairs with T.` | `+4.5 dB` | `-18.37 dBFS` (`+0.35 dB`) | `-19.5 LUFS` | `-3.8 dBFS` |

- **Listen for:** natural `"DNA"` and `"A"` pronunciation in Gemini without Kokoro `"eh"` hacks, zero opening breath / clipped consonants, and loudness parity (`+0.35 dB` active RMS vs Kokoro) after `mixAudio`.

### 3. Receipts
- `node ~/.fable/bin/fable-gemini-voice.test.mjs`: `18/18 ok` (offline `$0`, covers inhale onset trim, active RMS loudness norm + ceiling, G-Scene happy path, `sceneMode === true` opt-in, `onsetTrim: false`, non-numeric `targetRmsDb` rejection, WPM fail-closed fallback, `lite` safety gate, redaction, `gem-audio doctor --offline`).
- `HOME=$(mktemp -d) node plugin-fable/test/voice-providers.test.mjs`: `63/63 ok` (identical `63/63 ok` under both normal `HOME` and empty `HOME`; offline `$0`, zero vendor/`$HOME` imports).
- `node plugin-fable/test/stale.test.mjs`: `PASS (0 hits, S1-S6 ok)`.
- `node ~/.claude/skills/studio/bin/studio.mjs guard check-docs`: `PASS`.
- Post-commit `node ~/.claude/skills/studio/bin/studio.mjs verify unit`: recorded on final commit of `fable/voice-providers`.

---

## `fable/v4-teaching` — Smart Adaptive Pauses, V4 Teaching Lints, Lean Docs, `eigenvectors` Example & Zero-Stale Gate

Built on `fable/kokoro-say` (`d1b3336`), reviewed by Primary Thinker (Fable 5.2 High) + 4-film Sonnet 5.5 golden critic calibration, with all 5 must-fixes, 7 minor fixes, and 4 critic rubric calibrations applied.

### 1. Smart Adaptive Pause Engine — Heard-Gap Parity Table
Every beat's silence is automatic from its visual load (`edgePad = 0.06 s` included in heard gap; explicit `pause` can only raise, never lower; silent-ending shots honor `think` `3.50–4.50 s` and give clean `0.90 s` / `1.20 s` end holds — verified across 6,000 random films / 5,274 silent-ending shots / 13,997 voiced pairs with `0` fails):

| Beat load / tier | Trigger | Target heard gap | Measured `heardGap` | Parity |
|---|---|---:|---:|---|
| `bridge` | voice-only continuation | `1.50 s` | `1.50 s` | exact (`0.000 s`) |
| `known` | focus on already-visible part | `1.65 s` | `1.65 s` | exact (`0.000 s`) |
| `see` | `show`, `hide`, card, or newly focused part | `1.85 s` | `1.85 s` | exact (`0.000 s`) |
| `anim` | `set` motion or `cam` move | `2.00 s` | `2.00 s` | exact (`0.000 s`) |
| `term` | `term` or `term:<x>` naming part | `2.15 s` | `2.15 s` | exact (`0.000 s`) |
| `land` | explicit `pause: 'land'` | `2.45 s` | `2.45 s` | exact (`0.000 s`) |
| `cut` | scene cut (`ADAPTIVE_PAUSES.cut`) | `2.55 s` | `2.55 s` | exact (`0.000 s`) |
| `cut + land` | explicit `land` / `breath` at scene cut | `2.65 s` | `2.65 s` | exact (`0.000 s`) |
| `think` | shot-level `think` (clamped `3.50–4.50 s`) | `3.50 s` | `3.50 s` | exact (`0.000 s`) |

### 2. Reference Film `plugin-fable/examples/eigenvectors.js` — Split Calculations & To-Scale `matters` Stills
- `fable plan eigenvectors`: **18 shots, 62 beats, est 538.3 s (breath 24%) | 0 fail, 0 warn** (`median 15 words/beat`, `flow 93%`, pauses `1.85..3.50 s`, `1 think`, `22/22` actions shown).
- `fable check eigenvectors`: **57 ok, 0 allow, 0 fail, 5 warn** (framing hints only; **0 teaching warns**, **0 `eqDump`** with `eq steps max 1`, **0 `heavyReveal`**, **0 `opposingReveal`**).
- All five calculations (`ord-horiz`, `ord-mix`, `eig1-reveal`, `eig1-name`, `eig2-action`) restore the full `A[v] = ...` setup and reveal setup and result in separate beats.
- `matters-forecast` shows concrete wildlife-habitat forecasting (north vs south) with **100% computed, to-scale geometry** (`1 -> 3 -> 9`: exact `1:3:9` vector lengths on the dashed eigenvector line and exact `50 px : 150 px : 450 px` bars), zero untaught jargon, and zero new formulas.

| What to inspect | Proof still (in research repo `atelier/v4/v4-teaching-proof/`) | Watch for |
|---|---|---|
| Split calculation (setup) | `atelier/v4/v4-teaching-proof/split-calc-setup.png` | Complete `A[2 0] = 2[2 1] + 0[1 2]` revealed alone (`eq steps max 1`) |
| Split calculation (result) | `atelier/v4/v4-teaching-proof/split-calc-result.png` | `= [4 2]` lands cleanly on the next beat below the setup |
| `matters` beat 1 (start) | `atelier/v4/v4-teaching-proof/matters-forecast-b1.png` | Balanced `(1, 1)` violet arrow on the dashed eigenvector track beside the Year 0 bar (`1`) |
| `matters` beat 2 (scale) | `atelier/v4/v4-teaching-proof/matters-forecast-b2.png` | Pink arrow glides to `(9, 9)` along the eigenvector line as Year 1 (`3`) and Year 2 (`9`) bars rise to exact 1:3:9 scale |
| `matters` beat 3 (forecast) | `atelier/v4/v4-teaching-proof/matters-forecast-b3.png` | Lean at `z: 1.3` with `EIGENVECTOR LINE` and `×3 EACH YEAR` jump arrow; zero text overlap or clipping |

### 3. Four-Film V4 Teaching Lint Matrix (`planLint`)
Run across the 4 Stage 1 / Stage 2 reference evaluations plus the V4 `eigenvectors` example:

| Film | Shots / Beats | Est. length | Median words | Flow | Pause range | V4 teaching & plan warns |
|---|---:|---:|---:|---:|---|---|
| Stage 1 Neon `covariance` | 14 / 25 | 114.1 s | 6 | 55% | 1.85..2.65 s | `telegraphicRun: 1`, `unbridgedScene: 3` |
| Stage 1 Opus `covariance` | 8 / 24 | 150.0 s | 10 | 81% | 1.85..2.65 s | `termWithNew: 1`, `manyNew: 1`, `noLean: 4` |
| Stage 2 Neon `eigenvectors` | 17 / 53 | 450.7 s | 15 | 90% | 1.85..3.50 s | **0 warns** |
| Stage 2 Opus `eigenvectors` | 19 / 60 | 524.8 s | 16 | 88% | 1.65..3.50 s | **0 teaching warns** (`noLean: 9` framing only) |
| **V4 example `eigenvectors`** | **18 / 62** | **538.3 s** | **15** | **93%** | **1.85..3.50 s** | **0 fail, 0 warn** |

### 4. Golden Critic Evaluation (`fable-critic.md`) & Zero-Stale Gate
- **4-film Sonnet 5.5 critic evaluation** (`atelier/v4/critic-eval/RESULTS.md` in research repo): `fable-critic.md` caught every Stage 1 fault (telegraphic commands K5, skipped mean/denominator K1/K6, bundled contrasting cases K2, unmade products K1/K4, missing break & K7) and Stage 2's missing K7. Four rubric calibrations were applied directly to `plugin-fable/agents/fable-critic.md` (37 lines, under the 60-line cap): K4 accepts a bridge just before or just after the cut, term drift allows a tied picture word (like `"arrow"` for a vector) while failing vague nicknames, K6 scopes Zero-Assumption to topic-specific prerequisites, and K2 clarifies newly revealed opposing cases/regions. `plugin-fable/agents/fable-author.md` (29 lines) now includes a self-audit fallback when no subagent tool is available.
- **Zero-stale gate (`node plugin-fable/test/stale.test.mjs`):** `PASS (0 hits, S1-S6 ok)`.
- **Unit tests & docs:** `node plugin-fable/test/voice-teaching.test.mjs` (`243/243 ok`), `node ~/.claude/skills/studio/bin/studio.mjs guard check-docs` (`PASS`), and `studio verify unit` recorded after the final commit on `fable/v4-teaching`.
- **Human-only North Star / manifest proposal:** `atelier/v4/NORTH-STAR-V4-PATCH.md` (preserves `"No file-size limit: picture quality comes first."` and documents lines 18 and 26 status).

---

## `fable/evolve-kit-fixes` — field-note fixes from the v3 cold runs (axes, lens, carry, card, paper number, short-beat strip)

Kit commits `79d3b79`..`bdf5f6f` on base `2c4c5c4`. Proof film: `atelier/probe-evolve-pa1/films/evolve-proof.js`
(`fable check`: 8 ok, 1 allow, 0 fail, 0 warn). Before frames were rendered at `2c4c5c4` from
`/tmp/fable-evolve-preview/` (not durable). Rebuild any clip with
`fable build evolve-proof --only <shot> --dir atelier/probe-evolve-pa1`.

### Owner taste question: the dimmed axis may run off the frame
- Frame: `atelier/probe-evolve-pa1/taste-dimmed-axis.png`. Clip (7.5 s, voiced): `atelier/probe-evolve-pa1/taste-dimmed-axis.mp4`.
- What changed: on a lean (`cam: { on: 'bars', z: 1.5 }`) the dimmed axis ticks and the x name now run off the right
  edge and `cutText` passes (0 fail). Lit axis text off the edge still fails.
- **Decide:** is a dim axis cut by the frame edge acceptable on a lean, or should lint keep blocking it? **Owner verdict (2026-12-01): Yes — approved.**

### What to watch
| Fix | Proof | Watch for |
|---|---|---|
| `L.axes` `x.at: 'under'` | `atelier/probe-evolve-pa1/axes-under-compare.png` | `box.r = 1700`: the default `'end'` puts "time in months" off the frame (`FAIL offStage`, film `films/evolve-axes-end.js`); `'under'` centres it under the axis, 0 fail |
| `L.lens` seal | `atelier/probe-evolve-pa1/lens-before-after.png` | Before: camera on the lens lands on blank paper. After: a textured `L.figure` drawn via `Z.pose` stays inside the lens and `cam: { on: 'lens', z: 1.35 }` frames it centred |
| `c.carry` once per run | `atelier/probe-evolve-pa1/carry-before-after-strip.png`; clip (7.6 s, voiced) `atelier/probe-evolve-pa1/carry-after.mp4`; before clip `/tmp/fable-evolve-preview/a2-carry-replay.mp4` | Shot 2 opens with the sample already in its slot and does not glide again. (The after film also keeps the sample lit in shot 2; the before film dimmed it. Position is the point.) |
| `L.card` Q tail | `atelier/probe-evolve-pa1/card-before-after.png` | `L.card(['Chi-square', 'test'], { size: 220 })`: the Q tail no longer touches line 2; 0 `textOverlap` |
| `L.num` paper knock-out | `atelier/probe-evolve-pa1/paper-num-before-after.png` | Before: dark digits sunk in the violet block (`lowContrast`). After: a clean one-plate knock-out in `day` and `night`, 0 `lowContrast` |
| `fable strip --moving` short beat | `atelier/probe-evolve-pa1/strip-moving-after.png` (film `films/evolve-strip.js`) | The only `c.now` motion sits in a 1.2 s beat; `fable strip --moving` lists it (`beat 2 of shot shortnow, moves by c.now`), frames all 5 tiles inside beat 2, and leaves out the reveal-fade-only sibling |

### L1 review fixes (GPT-6.2 Sol follow-up)
- `film.js`: conditional `c.carry` first invoked in shot 2 of a shared `scene` + `draw` now glides cleanly on shot 2 and stays landed on shot 3 (lazily caches the first shot in the chain that calls `c.carry`).
- `kit.js`: `K.stat` hardened for extreme tails/parameters — log-space Newton tail refinement in `normInv(Number.MIN_VALUE)`, Temme uniform asymptotic `gammaTemmeP` for `a >= 1e4` (`chi2Cdf(1e8, 1e8)` matches SciPy to 12 digits), and cancellation-free `logBinom` (`binomPmf(1, 1e8, 1e-8)` matches exact to 12 digits).
- `film.mjs` + `regress.sh`: short-beat `movingShots` probes two incommensurate shifts (`0.11 s` and `0.37 s`) to prevent periodic aliasing and frames strips directly inside the short moving beat.
- `AUTHOR.md:244`: aligned zoom exemption threshold note to `z > 1.001`.

### Sweep: no picture changed in existing films
`node atelier/probe-evolve-pa1/sweep.mjs --diff atelier/probe-evolve-pa1/base.json atelier/probe-evolve-pa1/head.json`
(`2c4c5c4` -> `fb94f18`): 20 films, 1,158 beats; 0 mark diffs, 0 cam diffs, 0 lint-issue diffs. Only 25 beats in
4 films changed, all stale `offCentre` / `edgeSliver` warnings cleared on `L.lens` shots.

### Triage
All 9 open field notes (Bucket A) and all 11 harvested helpers (Bucket B) are settled in `atelier/TRIAGE-LOG.md`;
`rng32` -> `K.rng` and `chi2Dist` -> `K.stat` promoted. `node atelier/triage.mjs`: Bucket A and B `_none open_`.

---

## Fable v3 — Teaching Craft, Profile-Driven Depth & Calm Voice (`0.84` + `0.35 s` breath + `2.5 s` maxGap + static gain)

Not committed yet. Built on `49d9b16`; every film below was built before the pre-commit audit fixes (see "Audit fixes").

### What changed
- **Voice & timing.** One flat Kokoro speed `0.84` (no WPM clamp). Each beat is split into sentences and joined by `0.35 s` of silence. Named pauses: `short` 0.7 s, `land` 1.3 s, `breath` 1.7 s; `think: 2.5` holds silence after a question. Every voiced beat-to-beat silence is capped at `2.5 s`. Voice enters a short lead after the picture (`0.35 s` scene, `0.12 s` beat, `0.2 s` card). One static mix gain per build lifts the peak toward -1.5 dBFS, at most +4.5 dB (no limiter, no loudnorm). Film-level `pronounce` table; `VOICE_VER` 3 re-speaks stale audio; the player (`film.html`) matches speed, version, pronounce and lead.
- **Teaching craft & profile depth.** A beat is one visual step with 1–2 short sentences (<= 22 words each, cap 28). New plan checks: `longSentence`, `staticBeat` (> 11 s with no picture change), `lowBreath` (< 20 % silence). Film size 12..32 shots, 30..95 beats, 75..480 s. Depth follows the learner profile: `knows >= 2` = 1-beat recall, `knows = 1` = 2–3 rebuild beats, `knows = 0` or missing = its own visual scene; `fable plan --profile` prints these as hint lines.
- **Pre-commit audit fixes** (Fable 5.2 high + GPT-6.2-Sol high reviews):
  - All four silence-cap leaks closed in `kit/kernel/film.js`: a card's in-shot cap uses the card lead, and the last beat's own `pause` before a voiced shot is cut to fit `2.5 s` (same scene, scene cut, with `think`). `pause: true` is now refused. Dead `Fable.filmLead` removed.
  - `kokoro_synth.py` passes the installed `kokoro_onnx` `create()` defaults explicitly (`trim=True, sentence_pause=0.25, clause_pause=0.1, continuous=False`, only the names the installed signature accepts), so an upgrade cannot change the approved sound. `VOICE_VER` unchanged.
  - `voice.mjs`: custom pronounce values parked as private-use characters (keys like `P0` can no longer collide); micro sign `µ` -> "mu"; Greek letters get a space only next to a letter or digit (`β-cell` -> "beta-cell", `2σ` -> "2 sigma"); a lowercase single letter now ends a sentence (`number k. Now`), capital initials (`J. Smith`) do not.
  - `plan.mjs` `longSentence` uses the voice's own sentence split (`Dr.`, `e.g.` no longer hide a long sentence). `profileHint` survives a hand-edited profile (string `confusions`, blank items, `knows: 1.5` rounds to 2).
  - Doc, hint and agent parity: `AUTHOR.md` cap note, README "one visual beat", template comment, `fable-author` default level `knows = 0` and `study` depth, `fable-critic` profile levels, `lowBreath` hint `think: 2.5`.

### Proof
| Film | Source | Result | What to watch / listen for |
|---|---|---|---|
| 1-minute proof | `atelier/probe-teaching/films/ppv-proof.js` -> `atelier/probe-teaching/out/ppv-proof/ppv-proof.mp4` | 69.2 s, check `8 ok / 0 fail / 1 warn`, gain +4.5 dB on a raw peak of -6.3 dB (MP4 audio peak measured -1.8 dB) | One calm even pace; a short breath between the sentences of one beat; no silence longer than about 2.5 s; voice lands just after the picture changes; loud enough without pumping |
| `adv` cold run, episode 1 | `atelier/cold/mod33-neon-orch/films/mod33-ep1.js` | `53 ok / 0 fail / 0 warn`, 495.2 s | Long series episode keeps the light moving; terms named after their picture |
| `adv` cold run, episode 2 | `atelier/cold/mod33-neon-orch/films/mod33-ep2.js` | `47 ok / 0 fail / 0 warn`, 535.8 s | Episode 1 recalled in one beat (`ep1_recall` shot), then the new question |
| Round 2 story probe, beginner + profile | `atelier/cold/story-probe-r2-opus/films/osmosis.js` (with `learner.json`) | plan only, `0 fail / 0 warn`; no MP4 | Brief maps each rung to its profile level (2 = recall, 1 = three beats, 0 = own scene) and answers the listed confusion on screen |
| Round 2 story probe, beginner | `atelier/cold/story-probe-r2-hydrogen/films/pvalue-trap.js` | plan only, `0 fail / 0 warn`; no MP4 | Every rung marked `knows = 0` gets its own scene |

Timing effect of the audit fixes on these films (same audio, old vs new kernel, measured with a Node replay of the timeline): `ppv-proof` and `mod33-ep2` are unchanged; `mod33-ep1` had one 2.60 s gap at a scene cut that now caps at 2.50 s, so a rebuild would run slightly shorter.

### Receipts
- `node ~/.claude/skills/studio/bin/studio.mjs verify unit`: **PASS**, exit 0, 251.91 s on the final tree (`smoke.sh` + `regress.sh`, head `49d9b16` with the uncommitted changes; an earlier run passed in 186.28 s).
- Unit tests, run one by one in this session: words 20/20, voice-teaching 103/103 (25 new audit checks), motion 119/119, real 87/87, table 85/85, v3-cli 113/113 (3 new `profileHint` checks), install 45/45.
- The new checks fail on the pre-fix code (7 timing, split and plan checks, plus the pinned-kwargs check).
- `node ~/.claude/skills/studio/bin/studio.mjs guard check-docs`: **PASS** (61950 bytes of docs, 0 retired terms; run again after this file was written).

---

## Fable v3 — Dry-Run Validation (3 New Topics × 2 Models, all 6 built in 1080p) + Cross-Harness `/fable-evolve`

Six cold `adv` runs on commit `3a476f0` (zero coordinator edits, `0 fail, 0 allow` across all 6, zero post-voice lint fails, plus opt-in learner profile verified on `E1`/`E2` and live `fable harvest` + `fable note` telemetry collected):

| ID | Topic | Model | Check (`ok/fail/warn`) | Length / Size | Harvested | Field notes | Video (1080p voiced) | Proof |
|---|---|---|---|---:|---:|---:|---|---|
| **X1** | Chi-square test | Opus 5.5 med | `56 / 0 / 14` | 227.9 s / 58.3 MB | 3 | 2 | `atelier/cold-v3/X1/out/chisquare/chisquare.mp4` | `atelier/cold-v3/X1/out/chisquare/proof.png` |
| **X2** | Chi-square test | Neon high | `52 / 0 / 4` | 247.4 s / 66.9 MB | 2 | 2 | `atelier/cold-v3/X2/out/chisquare/chisquare.mp4` | `atelier/cold-v3/X2/out/chisquare/proof.png` |
| **E1** | Image embeddings (+ profile) | Opus 5.5 med | `41 / 0 / 25` | 227.2 s / 58.7 MB | 3 (2 generic, 1 flagged) | 1 | `atelier/cold-v3/E1/out/embeddings/embeddings.mp4` | `atelier/cold-v3/E1/out/embeddings/proof.png` |
| **E2** | Image embeddings (+ profile) | Neon high | `49 / 0 / 9` | 274.7 s / 46.3 MB | 1 (flagged) | 2 | `atelier/cold-v3/E2/out/embeddings/embeddings.mp4` | `atelier/cold-v3/E2/out/embeddings/proof.png` |
| **P1** | Poisson distribution | Opus 5.5 med | `55 / 0 / 7` | 220.4 s / 60.0 MB | 1 | 1 | `atelier/cold-v3/P1/out/poisson/poisson.mp4` | `atelier/cold-v3/P1/out/poisson/proof.png` |
| **P2** | Poisson distribution | Neon high | `62 / 0 / 0` | 265.8 s / 55.9 MB | 1 | 2 | `atelier/cold-v3/P2/out/poisson/poisson.mp4` | `atelier/cold-v3/P2/out/poisson/proof.png` |

Cross-harness setup & project-specific self-improvement loop:
- **Installer:** `plugin-fable/bin/fable-install` (`45/45` tests PASS, `4/4` harnesses linked & healthy: Claude Code + agents, Codex, Gemini/Antigravity, Grok).
- **Project-only `/fable-evolve`:** `.claude/commands/fable-evolve.md`, `.agent/workflows/fable-evolve.md`, `.codex/prompts/fable-evolve.md`, `.agents/skills/fable-evolve/SKILL.md` → `atelier/EVOLVE.md`, `atelier/triage.mjs`, `atelier/TRIAGE-LOG.md` (scans ONLY this repo's `atelier/`, never `~/.fable/`).
- **Checks:** `studio verify unit` PASS (`194.86s`, including `install.test.mjs`), `studio guard check-docs` PASS (`55420 bytes`).

---

## Fable v3 — Editorial Surfaces, Book-Grade `L.table`, Series, Learner Profile & Recursive Loop

Built from the 3-lab `/committee premium` roast ([CONVERGED-DESIGN.md](v3-design/CONVERGED-DESIGN.md)), implemented across Streams A/B (Opus 5.5 high), C (Fable 5.2 high), D (Neon high), audited by GPT-6.2 Astra high (5 reproduced bugs fixed + 64 new regression tests), and art-overhauled by a fresh Fable 5.2 (high).

| Proof board | File | What to watch |
|---|---|---|
| Materials before / after | `atelier/probe-v3-art/before-after-surfaces.png` | Engraved linework replaces cartoon clipart: wood grain + knot, graded stipple & cross-hatch stone, interlaced cloth weave, creased stitched leather, concentric lathe-turned steel — plus organic `CELL`, `LEAF`, `TISSUE` and dimmed row |
| Table before / after | `atelier/probe-v3-art/before-after-table.png` | Open paper book header (two-plate rule), decimal-aligned condensed numbers, whisper wash + ink-bar key tags, corner-cropped muted `NaN`, ghost-slot row move, and editorial $\chi^2$ contingency table |
| Wash H.264 shimmer proof | `atelier/probe-v3/shimmer-diff.png` | Fine ink `wash` (`tone < 1`, zero coarse polka dots) measures `0.00–0.02/255` luminance delta on 13.4 s H.264 CRF 18 |
| 3D projection strip | `atelier/probe-v3/cam3d.png` | Generic `Fable.geo.cam3d` with 3D-plane `splitDepth` occlusion |

Key v3 additions:
- **Kit:** Editorial `L.table` (`plain|key|wash|ghost|missing|band`, decimal alignment, exempt from `tooManyWords` up to 30 short cells), engraved `L.texture` (`grain|hatch|stipple|scuff|weave|contour|rays`, `grade: 0..1`), slim `L.shine`, clean `tone < 1` ink wash (dots opt-in via `screen: 'dot'`), `Fable.geo.cam3d`, `K.tweenBox`, `c.part(..., { tie })`, `c.carry`.
- **Lint & CLI:** Voice-independent 5-point mid-beat checks (`textOverlap`, 2-of-5 per-instance `textOnLine`/`textOnFigure`), `alpha < 0.05` skip, folded `scale:` framing summary, `2.9` wps, `75..300 s`/episode, single-Chrome `fable strip --moving` / multi-shot `strip`, `realpath` write guard (`safe.mjs` blocking writes into `plugin-fable/` or `~/.viz-os/`).
- **Series & Opt-In Learner Profile:** `fable series init|show|record` (`series/<slug>.json` + shared `series/<slug>-shared.js`), `fable profile show|knows|note|import-vizos` (opt-in `--profile`, read-only toward `~/.viz-os/learner.yaml`).
- **Recursive Self-Improvement Loop:** `fable harvest <id>` (`/* @harvest name: contract */` domain-free primitive queue in `atelier/harvest/`) + deduplicated `fable note` rolling field-notes log (`atelier/FIELD-NOTES.md`).
- **Checks:** `studio verify unit` PASS (`224.68s`: `table 85/85`, `real 87/87`, `motion 119/119`, `v3-cli 108/108`, `words 20/20`, `regress 33/33`), `studio guard check-docs` PASS (`55420 bytes`), all 4 examples `0 fail`.

---

## Overhaul cold-run suite — 4 domains × 2 models (commit `9b74a1d`, `adv`, all 8 built in 1080p with voice)

Eight completely cold `adv` runs (zero edits by coordinator; `plugin-fable/` untouched at `9b74a1d`; `0 fail` across all 8; `T1` self-fixed 4 post-voice mid-beat overlap lines via its own thread — logged as backlog item 14):

| ID | Topic | Model | Length / Size | Strips | Initial → Final fails | New kit tools used | Video (1080p voiced) | Proof |
|---|---|---|---:|---:|---|---:|---|---|
| **C1** | Cricket ball swing (before/after) | Opus 5.5 med | 196.9 s / 84.3 MB | 8 | 12 → 0 | 12 | `atelier/cold-overhaul/C1/out/swing/swing.mp4` | `atelier/cold-overhaul/C1/out/swing/proof.png` |
| **C2** | Cricket ball swing (before/after) | Orchestrator Neon high | 197.4 s / 49.4 MB | 13 | 27 → 0 | 13 | `atelier/cold-overhaul/C2/out/swing/swing.mp4` | `atelier/cold-overhaul/C2/out/swing/proof.png` |
| **T1** | DataFrame group-by & merge | Opus 5.5 med | 190.7 s / 91.7 MB | 12 | 15 → 0 (+4 post-voice → 0) | 0 (kept tables clean/geometric) | `atelier/cold-overhaul/T1/out/groupby/groupby.mp4` | `atelier/cold-overhaul/T1/out/groupby/proof.png` |
| **T2** | DataFrame group-by & merge | Orchestrator Neon high | 207.4 s / 35.9 MB | 6 | 11 → 0 | 8 | `atelier/cold-overhaul/T2/out/groupby/groupby.mp4` | `atelier/cold-overhaul/T2/out/groupby/proof.png` |
| **I1** | Immune T cells (Helper / Killer / Treg) | Opus 5.5 med | 220.5 s / 72.5 MB | 7 | 5 → 0 | 9 | `atelier/cold-overhaul/I1/out/tcells/tcells.mp4` | `atelier/cold-overhaul/I1/out/tcells/proof.png` |
| **I2** | Immune T cells (Helper / Killer / Treg) | Orchestrator Neon high | 199.9 s / 56.3 MB | 14 | 53 → 0 | 10 | `atelier/cold-overhaul/I2/out/tcells/tcells.mp4` | `atelier/cold-overhaul/I2/out/tcells/proof.png` |
| **G1** | 3D Gimbal lock | Opus 5.5 med | 207.0 s / 44.7 MB | 7 | 1 → 0 | 1 (+ custom 3D occluded gimbal + Rodrigues) | `atelier/cold-overhaul/G1/out/gimbal/gimbal.mp4` | `atelier/cold-overhaul/G1/out/gimbal/proof.png` |
| **G2** | 3D Gimbal lock | Orchestrator Neon high | 187.9 s / 34.6 MB | 10 | 5 → 0 | 3 (+ custom 3D orbit cam, IK whip, freedom box) | `atelier/cold-overhaul/G2/out/gimbal/gimbal.mp4` | `atelier/cold-overhaul/G2/out/gimbal/proof.png` |

---

## Overhaul after the cricket-ball test: show what you say, real things, real motion (committed at `9b74a1d`)

What changed: the kit can now draw a real thing in layers and a medium that moves; the guide asks for the hook and
the cause chain; two new checks. The proof is a short probe film, `atelier/probe-overhaul/films/real.js` (stills
and strips only; no voice, no video built).

| Look at | File | What to watch |
|---|---|---|
| The whole probe, one still per beat | `atelier/probe-overhaul/sheet.png` | 14 beats, 0 fail |
| The hero, close | `atelier/probe-overhaul/stills/thing.png` | Do you know it is a cricket ball at once? Seam, four rows of stitches, a polished half with a glint, a worn half with scuffs, a shaded side (plum = violet printed over pink) |
| Air moving round the ball | `atelier/probe-overhaul/strip-air.png`, `atelier/probe-overhaul/strip-air-b3.png` | The streaks sit in a new place in each frame (the air runs all the time). In beat 3 the upper side holds on further round and the wake and its curls swing down. No name sits in the flow |
| The cause, magnified | `atelier/probe-overhaul/strip-skin.png`, `atelier/probe-overhaul/stills/skin.png` | Two lenses on the same ball: the air follows the leather on the seam side and leaves it on the polished side. This scene is the roughest of the five |
| The same ball, small, in flight | `atelier/probe-overhaul/strip-flight.png` | It is the same drawing as the hero, with the finest marks dropped; it keeps its grain while it moves |
| Other materials, another medium | `atelier/probe-overhaul/strip-stuff.png`, `atelier/probe-overhaul/stills/stuff.png` | Wood, stone, steel and cloth from the same calls; blood cells that speed up where the vessel narrows |

Taste questions for you:
1. Is the hero ball at the level you call "should be in default"? Is the air scene plus the two lenses the level you call `adv`?
2. Plum where violet prints over pink (seam, stitches, shade): keep, or should parts on a pink body stay pure violet?
3. Should this probe, once you like it, become a fifth example film (`fable example real`) for `adv` runs? It is a line in the backlog, not done.

The real test is a new blind cold run on a topic that is not a cricket ball. That run is not done.

---

## Blind 3-way `adv` test ("How a cricket ball swings" — commit `99777ed`) — UNSEALED

Owner verdict:
- **Swing 2 (`A3`, Orchestrator Neon high, `adv`)**: best idea / story (shiny vs rough side, stumps, separation angles, speed-vs-force curve).
- **Swing 3 (`A2`, Opus 5.5 med, `adv`)**: better animation (stitched rotating ball), **but** that level of detail belongs in **default**, not `adv` — and Opus missed the shiny vs rough side hook entirely.
- **Swing 1 (`A1`, Opus 5.5 med, default no `adv`)**: plain circle with a bar, no shiny/rough hook.
- **Core gap across all three:** visual intuition & mechanical depth fell short. After watching, *"clinging"* and *"hold"* were still unexplained visually; `adv` needs real physical detail on the hero object, real motion of the medium (wind/streamlines/eddies) and object across scenes, and a generic **"if you say it, show the mechanism"** craft discipline.

| Blind ID | Source | Model & Mode | Length / Size | Strips | Initial → Final fails |
|---|---|---|---:|---:|---|
| **Swing 1** | `A1` | Opus 5.5 med (default, no `adv`) | 182.9 s / 100.8 MB | 5 | 6 → 0 |
| **Swing 2** | `A3` | Orchestrator Neon high (`adv`) | 203.2 s / 101.0 MB | 11 | 10 → 0 |
| **Swing 3** | `A2` | Opus 5.5 med (`adv`) | 202.7 s / 74.0 MB | 6 | 30 → 0 |

---

## Blind 4-way redo (Gradient Descent — baseline winners vs new default commit `99777ed`) — UNSEALED

Owner ranking: **Cut 3 > Cut 4 > Cut 1 > Cut 2** (`3, 4, 1, 2`).
- **#1 Cut 3** = Baseline Film 1 (`arm-A`, Opus 5.5 med, `763adef` tools only)
- **#2 Cut 4** = Redo R2 (Orchestrator Neon high, `99777ed` new default, no `adv` — beat its own baseline Film 3 with 0 overlaps)
- **#3 Cut 1** = Baseline Film 3 (`arm-D`, Orchestrator Neon high, `763adef` tools + old `ADV.md`)
- **#4 Cut 2** = Redo R1 (Opus 5.5 med, `99777ed` new default, no `adv`)

Two fresh cold runs (**R1** and **R2**, default mode, no `adv`) ran against commit `99777ed` (strict `textOnLine` + `textNearLine` hard fail, motion craft in default `AUTHOR.md` / `SKILL.md`, zero edits to either film file) and were built in full 1080p with voice on Google Cloud Run (`--cloud --tasks 24`).

All four films — the two baseline winners (**Film 1** and **Film 3** from commit `763adef`) plus the two new default redo films (**R1** and **R2** from commit `99777ed`) — are shuffled into **Cut 1 – Cut 4** below. Identities and per-film telemetry are sealed in `.studio/out/cold-motion-redo/blind-key.json` until you rank them.

| Blind ID | Video (1080p voiced) | Proof sheet |
|---|---|---|
| **Cut 1** | `atelier/cold-motion-redo/out/blind/cut-1.mp4` | `atelier/cold-motion-redo/out/blind/cut-1-proof.png` |
| **Cut 2** | `atelier/cold-motion-redo/out/blind/cut-2.mp4` | `atelier/cold-motion-redo/out/blind/cut-2-proof.png` |
| **Cut 3** | `atelier/cold-motion-redo/out/blind/cut-3.mp4` | `atelier/cold-motion-redo/out/blind/cut-3-proof.png` |
| **Cut 4** | `atelier/cold-motion-redo/out/blind/cut-4.mp4` | `atelier/cold-motion-redo/out/blind/cut-4-proof.png` |

**What to watch for:**
1. **Zero text-on-line / too-close overlaps:** Any frame where words or math cross or crowd a curve, axis, or trail?
2. **Look vs ideas:** Does a new default cut match or beat Film 1's clean look *and* Film 3's teaching ideas without needing `adv`?
3. **Rank Cut 1 – Cut 4** (best to worst) + call out any frame or motion beat you liked or disliked. Once you rank them, I'll unseal the key and show the full `run.jsonl` telemetry table.
4. **Next `adv` topic:** Which real-thing topic should we use for the first real-thing `adv` branch (Poster figure call + Canvas Grain plate call), e.g., *"How a tree lifts water"* or *"What an H&E slide shows"*?

---

## Change (commit `99777ed`)
The owner ranked the four blind films on gradient descent. This change acts on that verdict. The full debrief
and the plan for the next step are in `atelier/cold-motion/debrief-and-next.md`.

1. **A line through a text now fails the check.** The rule `textOnLine` in `fable check` used to test a line
   only when the author asked for it, and it skipped every formula. Now every line, curve, axis line, arrow shaft
   and arc counts, lit or faded, and formulas are tested like words. A line that only touches a letter counts
   too. The fail line names the part that owns the line (`line=axes`, `line=curve`). Left out on purpose: axis
   ticks, the bar of `L.term`, `L.under`, the name of an axis against its own axis, and any stroke the author
   marks `lint: false` (a strike-through, the outline of a figure).
2. **A line too close to a text fails too: `textNearLine`.** The owner's verdict on the first version of this
   page: "Yes fail that first i don't like too close text to figures". The rule fires when a line is not through
   a text but closer to it than a quarter of the text height (10 to 30 px). It was a hint; it is now a fail, and
   `fable build` refuses to build while it stands. Left out on purpose: a pointer (a stroke that only ends near
   the text and is aimed at it, as `L.link` and a leader line are), the numbers and names that `L.axes` puts by
   its own axis, and the name that `L.dim` puts by its own dimension line.
3. **Motion craft is now in the default guide.** `plugin-fable/AUTHOR.md` and `plugin-fable/SKILL.md` tell every
   film, with or without `adv`: name the one move each scene is for; one cause in a beat; a motion ends in a hold
   and leaves a trace; look at each moving shot once with `fable strip`; a plot is lines on paper, with no filled
   ground or backdrop.
4. **`plugin-fable/ADV.md` has a new job.** It is no longer a page about effort. It is a page about drawing real
   things: a tree, flowing water, an animal, people, a cell, tissue, an object, a place. Plots, diagrams and
   formulas stay as the default draws them. The page names the filled violet hillside of Film 4 as the thing
   not to do, and it has no cost caps.
5. **A word on a pale dotted tile.** The owner's note on a frame of an older film: no clear window behind the
   word. `L.chip` with a pale `tone` used to cut a hard paper window behind its word. Now the dots fade out softly
   behind the word (a blurred paper patch). The four example films use no pale tile, so they did not change.

Two approved example films got one `lint: false` each, with no change to the picture:
- `plugin-fable/examples/dogma.js`: the two strands of the helix. A strand grazes the base letters A and T in two
  beats. The new check found it. It is marked as the outline of the figure; see decision 3.
- `plugin-fable/examples/spread.js`: the hand-drawn root sign, which sits close to its formula on purpose.

Two approved example films had a number too close to a line. Each number moved a little:
- `plugin-fable/examples/least-squares.js`, shot 16: the score `0.94` beside the dot sat close to the curve at
  the bottom of the bowl. It now rises 35 px as the dot nears the bottom. Shot 15 is unchanged.
- `plugin-fable/examples/softmax.js`, shot 6: the sum `3.1` sat 29 px under its rule. It is 8 px lower.

## Before / After
Open these first:
- `atelier/cold-motion/textonline-film2-caught.png`: the two frames of Film 2 that the owner marked. Left: shot
  15, `step = 0.25 × slope` on the faded axis line and `LEARNING RATE` on the curve. Right: shot 6, `step = 1.5`
  on the curve. The red boxes are the texts the check now fails. The film itself is not changed.
- `atelier/cold-motion/pale-chip-before-after.png`: one frame of an older film, top with the hard paper window,
  bottom with the soft backing.
- `atelier/cold-motion/examples-nudge-before-after.png`: the two example frames before and after the numbers
  moved.

`fable check` on a copy of the Film 2 film file (`atelier/cold-motion/arm-B/films/descent.js`):

Before (plugin at commit `763adef`), exit code 0:
```
check: 12 ok, 0 allow, 0 fail, 36 warn
```

After (this change), exit code 1:
```
  06.1,06.2 guess FAIL textOnLine "\boldsymbol{\text{step} = 1.5}" line=curve box=308,183,423,115
  07.1 pingpong FAIL textOnLine "\boldsymbol{\text{step} = 1.5}" line=curve box=308,183,423,115
  12.1,12.2 better FAIL textOnLine "\boldsymbol{\text{step} = 0.25 \t…" line=axes box=209,189,703,102
  13.1,13.2,13.3 hops FAIL textOnLine "\boldsymbol{\text{step} = 0.25 \t…" line=axes box=209,189,703,102
  14.1 settle FAIL textOnLine "\boldsymbol{\text{step} = 0.25 \t…" line=axes box=209,189,703,102
  15.1,15.2 rate FAIL textOnLine "\boldsymbol{\text{step} = 0.25 \t…" line=axes box=209,189,703,102
  15.2 rate FAIL textOnLine "LEARNING RATE" line=curve box=340,338,441,43
  24.1,24.2 recap FAIL textOnLine "\boldsymbol{\text{step} = 0.25 \t…" line=axes box=209,189,703,102
  24.1,24.2 recap FAIL textOnLine "LEARNING RATE" line=curve box=340,338,441,43
check: 11 ok, 0 allow, 13 fail, 24 warn
```
Each fail line ends with the hint: `fix: a line runs through this text: move the text (or the line) clear, or
hide that part in this beat. lint: false on the stroke only when the crossing is meant (a strike-through, a
figure outline)`. `fable build` refuses to build while a beat fails.

The same check on all four blind films and the four example films:

| Film | Old check | New check | What it found |
|---|---|---|---|
| Film 1 (Opus 5.5 medium, tools only) | 0 fail | 13 beats fail | crossed (9 beats): `0.25 × 2 = 0.5` by the arrows of the ball's trail, `η = 1.25` by the curve. Too close (4 beats): the word `bottom` and two more formulas by the trail |
| Film 2 (Opus 5.5 medium, tools and craft page) | 0 fail | 13 beats fail | the output above; all 13 are crossings |
| Film 3 (Orchestrator Neon high, tools and craft page) | 0 fail | 4 beats fail | the pink trail touches the minus sign of `−3` in shots 4 and 5 |
| Film 4 (Opus 5.5 medium, "go all out") | 0 fail | 0 fail | its fault is the filled hillside, which no check sees |
| `spread`, `least-squares`, `softmax`, `dogma` (examples) | 0 fail | 0 fail | pass, after the two numbers moved; the totals are the same as with the old check |

## What to look for
In `textonline-film2-caught.png`:
- Are the red boxes exactly the overlaps you called a red flag? Is any overlap in these two frames not boxed?
- Right frame: `step = 1.5` sits on the curve. This is the frame you marked "being this close to a figure does
  not look good either". It now fails as a crossing.

In `pale-chip-before-after.png`:
- Bottom row: is the soft fade behind `MAYA`, `WAS`, `QUICK` and `BY SOMEONE` what you meant by "some minor
  blur"? Is the word still easy to read on the bright pink tile?
- Should the fade be wider, or weaker (more dots left under the letters)?

In `examples-nudge-before-after.png`:
- Left pair: is `0.94` now far enough from the curve? It is also further from its dot.
- Right pair: the sum under its rule. Is the wider gap still one sum, or does `3.1` now float?

In `plugin-fable/ADV.md` (64 lines): does the line between "plain plot" and "real thing" sit where you want it?
The test it gives an agent: "would the viewer know this thing from its outline alone?"

## Owner decisions
Decided by the owner on the first version of this page ("Yes fail that first ... Rest approved"): "too close"
is a fail (done here); the soft backing on pale tiles and the next step are approved. The helix in `dogma` was
an either-or question; "rest approved" is read here as "leave it as it is". Say so if it should be redrawn.

Open:
1. **The two moved numbers** in `least-squares` and `softmax` (frames above): yes, or adjust?
2. **Text beside a filled shape.** The check knows lines and texts. It does not know filled shapes, so a name
   that sits tight against a ball, a bar or a filled area is not caught (only text on a fill it cannot be read
   on is, as `lowContrast`). A rule for it needs care: a word on a tile, a number on a bar and a highlighted term
   are text on a shape on purpose. Proposed as its own backlog item, with frames, after the redo.
3. Still open from the change before this one: the spring overshoot on a number read-out
   (`atelier/probe-motion/out/bounce/bounce.mp4`) and the flat skin
   (`atelier/probe-adv-specimen/before-after-flat-skin.png`).

## The blind run this change answers (Gradient Descent, plugin commit `763adef`)
The owner has ranked the films, so the key is open: Film 1 = Opus 5.5 medium with the motion tools only; Film 2 =
Opus 5.5 medium with the tools and the craft page; Film 3 = Orchestrator Neon high with the tools and the craft
page; Film 4 = Opus 5.5 medium with the tools and "go all out". Verdict: the look of Film 1, the ideas of Film 3,
the overlaps of Film 2 are a red flag, Film 4 is overdone.

| Blind ID | Video (1080p voiced) | Proof sheet | Length / Size | Check totals at build time | Motion strips | Revisions / Checks |
|---|---|---|---|---|---:|---:|
| **Film 1** | `atelier/cold-motion/blind/film-1.mp4` | `atelier/cold-motion/blind/proof-1.png` | 191.8 s / 65.81 MB | 28 ok, 0 allow, 0 fail, 28 warn | 1 | 3 / 4 |
| **Film 2** | `atelier/cold-motion/blind/film-2.mp4` | `atelier/cold-motion/blind/proof-2.png` | 171.2 s / 67.44 MB | 12 ok, 0 allow, 0 fail, 36 warn | 10 | 3 / 4 |
| **Film 3** | `atelier/cold-motion/blind/film-3.mp4` | `atelier/cold-motion/blind/proof-3.png` | 195.5 s / 70.35 MB | 21 ok, 0 allow, 0 fail, 35 warn | 24 | 8 / 5 |
| **Film 4** | `atelier/cold-motion/blind/film-4.mp4` | `atelier/cold-motion/blind/proof-4.png` | 208.8 s / 165.54 MB | 23 ok, 0 allow, 0 fail, 34 warn | 5 | 8 / 6 |

## Checks run
All on the working tree, nothing committed.

| command | result |
|---|---|
| `node ~/.claude/skills/studio/bin/studio.mjs verify unit` | exit 0 (`PASS verify unit exit=0 134.18s`) |
| `node ~/.claude/skills/studio/bin/studio.mjs guard check-docs` | exit 0 (`PASS check-docs (46415 bytes)`) |
| `node plugin-fable/test/motion.test.mjs` (also run inside the unit check) | exit 0, 80 of 80 checks. 10 of them are new: 6 for a line through a text, 1 for a line too close (it must fail), 1 for the name of an `L.dim` and the ends of an `L.link` (they must not), 1 for an axis name, 1 for the pale tile |
| An earlier version of that file (76 checks) against the plugin at commit `763adef` | 71 of 76: the 5 crossing tests fail, so the tests do detect the old hole |
| `fable check` on the 4 example films | exit 0 each. `spread` 35 ok, 0 allow, 0 fail, 19 warn; `least-squares` 51 ok, 0 allow, 0 fail, 9 warn; `softmax` 49 ok, 1 allow, 0 fail, 9 warn; `dogma` 60 ok, 0 allow, 0 fail, 0 warn. These are the totals the four films had before this change |
| `fable check` on copies of the 4 blind film files | Film 1 exit 1 (`17 ok, 0 allow, 13 fail, 26 warn`); Film 2 exit 1 (`11 ok, 0 allow, 13 fail, 24 warn`); Film 3 exit 1 (`18 ok, 0 allow, 4 fail, 34 warn`); Film 4 exit 0 (`23 ok, 0 allow, 0 fail, 34 warn`) |
| `fable check` on copies of the 9 older cold-run films | 4 films 0 fail; 5 films fail 27 beats in all. 6 fail lines are crossings (an arc through the number `45`, a curve into the word `LOSS`, a tangent through a tick number, a strike line over an address, two cross-outs drawn on purpose); 17 fail lines are a line too close to a name. Of those 17 I looked at one frame only: a leader line under a formula, which was a wrong fail and is fixed by the 6 px of grace in the pointer rule |

Sizes after this change: `plugin-fable/AUTHOR.md` 339 lines and 26,993 bytes (limits 340 and 27,000);
`plugin-fable/SKILL.md` 67 lines and 4,492 bytes (limits 70 and 4,500); `plugin-fable/ADV.md` 64 lines;
`atelier/cold-motion/debrief-and-next.md` 197 lines.

Found on the way and handled inside this change:
- The first version missed a thick curve that only touches a formula (`η = 1.25` in Film 1). The check now adds
  half the width of the line.
- With that, the example `softmax` failed: the name `e^z` at the top of its own axis. The picture is right, the
  check was wrong. An axis name is no longer tested against its own axis.
- When "too close" became a fail, three kinds of line that sit by a text on purpose had to stay clean: the tail
  of an `L.link` (16 px from its name), the name of an `L.dim` beside its own line, and a leader line that starts
  at a term. The first and the third are covered by the pointer rule, the second by the kit.
- Moving the score `0.94` up for the whole film cut a tick number in shot 15 (`cutText`). The lift now happens
  only near the bottom of the bowl.

## Not run
- No film was rebuilt and no cold run was made. The redo is the next step and needs the owner's go.
- The soft backing was looked at on one frame of one older film, as a still. Not looked at: in motion, on the
  night theme, on a tile smaller than the default.
- `fable check` was run on copies of the cold-run film files, so the journals and sheets in
  `atelier/cold-motion/` stay as the agents left them.
- `refs-build` (the full build of the reference films) and any cloud render.
- No taste judgement by a second viewer: only the frames above were looked at by the agent that made them.

---

## Branch `fable/bg-palette` — Soft Cream (`#EFE4CC`) Day & Pitch Black (`#08080B`) Night Defaults (2026-12-10)

**Change:** Updated `PAPER` (`#F1EBDD` → `#EFE4CC` Soft Cream) and `N_PAPER` (`#15122E` → `#08080B` Pitch Black) in `plugin-fable/kit/looks/riso/theme.js` to match the owner-locked `fable-lecture` Overprint stocks (`a2` violet `#3D2DA8`, `N_INK` cyan `#5CCBF2`, and `a1` pink `#FF4F8B` unchanged). Updated the 6 `paper` knock-out markup hashes in `plugin-fable/test/look.test.mjs` (`a2` and `mix` hashes byte-identical).

**What to watch (`eigenvectors`, shot `eig1-name.1`):**
- **Day Before / After:** `atelier/probe-bg-palette/before-day.png` (`#F1EBDD`) vs. `atelier/probe-bg-palette/after-day.png` (`#EFE4CC` Soft Cream) — warmer cream stock with identical violet/pink overprint contrast.
- **Night Before / After:** `atelier/probe-bg-palette/before-night.png` (`#15122E`) vs. `atelier/probe-bg-palette/after-night.png` (`#08080B` Pitch Black) — quieter pitch-black ground removing the bright navy wash while keeping cyan & pink inks crisp.
