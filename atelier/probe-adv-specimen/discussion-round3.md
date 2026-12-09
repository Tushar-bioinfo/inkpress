# Round 3: general motion, coupled motion, and what each drawing style costs in tokens

Written 2026-11-30 on branch `t3/advanced-visual-style`. Nothing under `plugin-fable/` was changed and nothing was
rendered. It answers the owner's four follow-up questions on `atelier/probe-adv-specimen/mentorship-motion.md`.

- **measured** = counted in this session (`wc`, `sed`, `grep` on the named file) or copied from
  `atelier/cold/README.md`. **estimate** = my judgment; no cold run of any `adv` style exists.
- Token figures marked ≈ are bytes ÷ 3.5 for code and bytes ÷ 4 for prose. No tokenizer was run; treat them as
  ± 25 %. The ratios between rows do not depend on that factor.

Short answers:
1. The four helpers are **not enough**. They are special cases; the general form is three small ideas.
2. "One moving thing in a beat" was **wrong as I wrote it**. The better rule is one cause in a beat.
3. Canvas Grain costs 3 to 5 times a normal scene when the agent paints the canvas by hand, and about one normal
   scene when the kit paints it. It can be expanded, through the kit only.
4. Layered Painted-Light is the **most expensive style in tokens**, even with its helpers in the kit. Putting
   tokens before render time strengthens my advice against it, and moves Canvas Grain up.

## The fact behind all four answers: where a cold run spends its tokens

| Measured (`atelier/cold/README.md`, lines 15 and 19) | `dns-opus` | `passive-opus` |
|---|---|---|
| Tokens for the whole run | 135,631 | 98,821 |
| Room left under the 150,000 bar | 14,369 | 51,179 |
| Tool calls, and check rounds | 25, 2 | 12, 5 |
| Tokens for each tool call (division) | 5,425 | 8,235 |
| Film file the agent wrote | 19,163 B ≈ 5.5k tokens | 15,673 B ≈ 4.5k tokens |

- The film file is about 4 to 5 % of the run. The guide (`AUTHOR.md` 23,970 B plus `SKILL.md` 3,894 B ≈ 7k
  tokens) is another 5 to 7 %. The rest is reading check output, looking at sheets and thinking. How that rest
  splits was **not recorded**.
- So **code size is not the cost. Extra look-and-fix cycles are.** One cycle (edit, check, look) is 2 to 3 tool
  calls, so about 11k to 25k tokens (estimate from the per-call figures above).
- Opus has room for one to three extra cycles. Gemini Hydrogen has little room in tool calls: it used 27, 22 and
  21 of 30 on three of its four counted films (README lines 21, 20, 16). Its token counts are unknown.
- A drawing style is cheap when the text checks can see its mistakes, and expensive when only the eye can. This
  one test decides questions 3 and 4.

## 1. Are `onCurve`, `hop`, `gait` and a trail enough for general motion? No.

**What the stable films do today (measured).**
- All 13 stable films (4 examples, 9 cold runs) read the clock (`c.t`, `c.bp`, `c.p`, `c.at(`) **zero times**.
  Every motion goes through a scene number: `c.v` (1 to 9 uses a film) and a beat's `set` (1 to 24 uses a film).
- `set` takes two options only, `to` and `over` (`plugin-fable/kit/kernel/film.js` lines 108 to 113). Every
  change follows one curve, a slow-fast-slow ease (line 45).
- My motion probe read `c.t` and set its own timings by hand (`STEP_T`, `T0` in `films/motion-probe.js`
  line 265). That ignores the beat, so it ignores the voice. A cold agent will not copy it, and should not.
- So general motion has to hang on `set`, where agents already work. It must not be a second system.

**Stress test.**

| Teaching problem | Do the four cover it? | What is missing |
|---|---|---|
| Car speeds up, car brakes | Path yes (`onCurve`) | How the number moves in time: only slow-fast-slow exists |
| Gears, wheels | Yes; the second gear is the first angle times a ratio | A constant-speed change |
| Pendulum, orbit, wave | Path yes | A phase that runs at constant speed for many periods |
| Spring, overshoot, a dial that settles | No | A change that passes its target and comes back |
| Discrete clock: step 1, step 2, step 3 | Only by hand, as the probe did | A step counter tied to the beat |
| Queue, buses that bunch, heat spreading, k-means | No | The next state depends on the last: states must be computed first, then sampled |
| Vector field, particles, pixels going to seeds | No | Many things under one rule. No new tool: a loop over an index |
| Fold, matrix transform, shear | Half: `Fable.geo.tween` exists (`kit/kernel/kit.js` line 17) | It throws when the two outlines differ in point count |
| One cell becomes two, a stain separates | No | One outline cannot become two. Workaround: two shapes that start in one place, printed as one |
| Effect follows cause a moment later | No | A delay on `set` |

`onCurve` and `hop` answer **where** a thing is. `gait` is one ready-made cycle. Nothing answers **how a number
moves through time**, and nothing handles **a process with memory**. Those are the two real holes.
**The smallest general form is number, law, map, and a table for memory:**
1. **Number.** What moves is always a scene number. This exists (`c.v`).
2. **Law.** How the number moves in time, one word on `set`: `ease` (today's, the default), `linear` (constant
   speed), `in` (speeds up), `out` (brakes), `spring` (passes the target and settles), `step` (jumps). Plus
   `after`, a delay in seconds. Example: `set: { w: { to: 1, over: 1.6, as: 'spring', after: 0.3 } }`.
3. **Map.** Where the thing is for a given number. The helpers live here: `onCurve` (rides a path), `hop` (thrown
   arc), `tween` (one outline into another, fixed to resample unequal counts), `gait` (a walk; it belongs to the
   people rig). A **trail** is the same map drawn for the values the number has already passed.
4. **Table.** For a process with memory: compute every state once, then show the state for the current number.
   The probe does this by hand: `iterates(rate)` builds all ten positions first (`motion-probe.js` line 266) and
   each frame looks up step `k` and the fraction `u` inside it (line 283). Two kit functions make it general:
   `steps(n)` turns a number into `{ i, u }`, and `sim(start, next, count)` builds the table once. A step counter
   moved with `linear` then drives descent, queues, buses, diffusion and clustering alike.

| Layer | Change | Size |
|---|---|---|
| Engine | `as` and `after` on `set` | about 15 lines (estimate) |
| Kit | `onCurve`, `hop` (measured in the probe: 12 lines, 908 B), `trail`, `steps`, `sim`; `tween` resamples | about 40 lines (estimate) |
| Rig | `gait` (measured: 8 lines, 727 B) | with the people work, not here |
| Check loop | `fable strip <id> <shot> --n 5`: five mid-motion frames in one PNG, one tool call. `fable check` prints one text line for each moving beat (part 2) | not built |
| Guide | The `change` and `ride` rows of the motion table (`AUTHOR.md` lines 240, 241) become one row that lists the laws; add rows for path, hop and steps | about +6 lines; the guide is at 313 of 340 |

Still not covered: collisions between many bodies (use a table), 3D rotation, a real one-into-two shape change.

## 2. Motion as a sign of change, and several things moving together

**Where my rule was wrong.** "One moving thing in a beat" does not survive the stable films:
- `atelier/cold/search-hydrogen/search.js` line 438 sets three numbers in one beat (`lo`, `mid`, `step`): the
  span shrinks, the midpoint jumps and the counter ticks together. It passed every check and it teaches well.
- `plugin-fable/examples/softmax.js` line 408 sets one number and many cells fill.
- The owner's examples (slider, ball, loss read-out; late bus, queue, next bus) have the same shape. A rule that
  forbids them forbids the lesson.

**The better rule: one cause in a beat.**
- **Driver.** The one change the spoken clause names. Usually one number; two or three when they are one event.
- **Followers.** Everything else that moves is *computed from the driver* (loss = L(w); the read-out = the
  formatted loss). A follower may start 0.2 to 0.5 s later with `after`, so the eye sees the order: slider, then
  ball, then number. Reading order equals causal order.
- **A crowd under one rule is one thing.** Thirty pixels converging on three seeds, moved by one number with one
  law, read as one motion. The limit is one rule, not one object.
- **Still.** Anything that does not depend on the driver does not move.

**Motion as a sign of change: yes, I had left it out.** When a state changes, the thing that changed shows it at
that moment: a short `spring` or `step` (0.6 s or less) on that thing only, even in a scene with no "process".
Something changed, so it moves; nothing changed, so it holds.

**A chain too long for one clause** (the bus slows, the queue grows, the next bus closes in) becomes three beats.
A `set` with a long `over` keeps running through later beats of the same scene (read from `track()`, `film.js`
lines 236 to 243; not run), so the first bus keeps slowing while the voice names the queue.

**How the checks tell coupled motion from clutter.** The engine knows which numbers a beat sets, and which named
part is being drawn when a number is read. So it can report as text, before any picture:
`moves: rate -> ball (spring 1.6 s), loss read-out (after 0.3 s)`

| Check | Kind | Fires when |
|---|---|---|
| `offStage` at three moments of a moving beat | fail (objective) | a moving shape leaves the stage; today only text is tested, at one mid-point (`film.js` lines 632, 633) |
| `strayMotion` | hint | a part changes between two mid-beat samples, reads no number this beat sets, and is not being revealed |
| `clockMotion` | hint | a part is animated straight from `c.t`; this is how background life gets written |
| `unlitMover` | hint | a part moves and is not in the beat's `focus` |
| `manyDrivers` | hint | a beat sets more than three numbers |

Honest limit: this proves a motion has a declared cause, not that the cause is worth showing. A pigeon wired to
the driver would pass. That is taste, and the North Star keeps taste a hint.

## 3. Canvas Grain: cost, difficulty for other models, and how to expand it

**Measured footprint in `films/specimen.js`.**

| Piece | Still 03 (H&E field) | Still 06 (nuclei) | Still 09 (street) |
|---|---|---|---|
| Canvas painter, raw canvas code | 77 lines, 5,841 B | 39 lines, 3,391 B | 53 lines, 4,439 B |
| Vector overlay (frame, callouts, names) | 28 lines, 1,852 B | 28 lines, 1,890 B | 33 lines, 2,456 B |
| Layout constants | 14 lines, 1,442 B | 5 lines, 496 B | 4 lines, 343 B |
| **Scene total the author writes today** | **119 lines, 9,135 B ≈ 2.6k** | **72 lines, 5,777 B ≈ 1.7k** | **90 lines, 7,238 B ≈ 2.1k** |
| Hand-typed numbers in the painter | 220 | 121 | 231 |
| Subject model, shared by all three styles | glands: 69 lines, 5,504 B | cluster: 51 lines, 3,392 B | people rig: 77 lines, 6,467 B |
| Baseline: one scene's drawing code in the 12 stable films that name scenes | 1,083 B (`dns-opus`) to 2,571 B (`dogma`) | median 1,918 B | ≈ 0.55k tokens |

**The four cost parts.**

| Part | Size | Who pays |
|---|---|---|
| One-time kit code (`canvasOnce`, `image`, `noise2`, `printPlates`, `coverOf`, `soft`, `screenPlate`) | 62 lines, 4,115 B (measured) | Nobody per film: **0 tokens** |
| Guide | about 8 lines of a second guide file ≈ 0.2k tokens (estimate) | Once per film |
| Authoring, raw canvas | 5.8 to 9.1 kB a scene: **3.0 to 4.8 times** the median stable scene; about +1.1k to +2.0k tokens | Each plate scene |
| Look-and-fix cycles, raw canvas | +2 to +4 cycles a plate (estimate), 11k to 25k tokens each | Each plate scene. **This is the real cost** |

Why the cycles: the engine sees a canvas picture as a box and nothing more (`specimen.js` line 178 passes only
`bb`), so no text check reads inside it and grain is hard to judge on a small sheet tile. One failure is on
record: a blur for each mark timed out at 60 s on still 03 (`atelier/probe-adv-specimen/notes.md`, last
section). How many cycles my own three plates took was **not recorded**.

**Other models, drawing a plate from raw canvas code.**

| Model | Evidence in this repo | My estimate for raw canvas |
|---|---|---|
| Claude Opus 5.5, medium | 3 cold films; 12 to 25 calls; 98,821 to 135,631 tokens; the richest drawing | Can write it. Cannot afford the blind cycles: 14k to 51k tokens of room |
| Gemini Hydrogen, high | 5 cold films; writes 1.35 to 1.76 times Opus's drawing code on the same topic (13,120 against 9,746 B; 15,244 against 8,988 B; 16,843 against 9,552 B); likes pale dotted tiles (README line 50) | Would pass 30 calls. No |
| GPT Sol | 1 cold film; 19 calls; lit thing fills 37 %; "timid row of small pale boxes" (README line 48) | A pale, empty plate. No |
| Orchestrator Neon, high | none | **unknown** |

**The design that lets it expand: one print, three doors, all in the kit.** The agent never touches a canvas. It
picks a door; the kit paints, softens, prints, caches, frames and clips.

| Door | The agent writes | Authoring size | Use |
|---|---|---|---|
| 1. Subject model | `Fable.bio.tissuePlate(S, box, { seed })`: one call. The gland and cluster models move into the kit beside the existing `kit/kernel/bio.js` (89 lines) | overlay only: 1.9 to 2.5 kB measured today; about 1 kB with the kit's `callout` (estimate) | The owner's field: tissue, nuclei, cells |
| 2. Vector to grain | `L.plate(S, box, paint)`: inside `paint` the agent draws shapes with a coverage of 0 to 1 for each ink, with verbs it already knows; the kit turns them into grain | 1.5 to 2.5 kB (estimate, not built) | Any topic the kit has no model for |
| 3. Real image | `L.photo(S, box, 'tile.png')`: a file the user puts beside the film, printed in two inks; for H&E the kit runs the real stain separation | about 0.1 kB plus overlay | Strongest for real science. Never required: a cold agent has no file |

Three details make it safe:
- **The plate returns named anchor points** (`plate.at('nucleus', 6)`). The stills needed this already: still 03
  reaches into `FIELD.glands[4].m.cells[6]` (line 553) and still 09 reads `f.data.nodes` (line 1156). Without
  anchors, callouts are placed by eye, and the cycles come back.
- **The plate holds still; the lit thing is a crisp vector on top.** This is the North Star's own rule: the
  picture stays and the light moves. The text checks see every vector mark.
- **One plate on stage at a time.** I would lift my old limit of one plate scene a film to three, once one cold
  run confirms the cost.

With the doors, a plate scene costs about what a stable scene costs to write, and its retry risk falls to that of
an ordinary overlay. What remains is render time and file size inside `fable build`: **not measured**.

## 4. Token cost and difficulty, side by side

| Style | Guide read, once | Code for one scene (measured) | Hand-typed numbers in a scene | Text checks see mistakes? | Extra look-and-fix cycles for a scene: Opus / Hydrogen / Sol (estimate) |
|---|---|---|---|---|---|
| Stable look (no `adv`) | 27,864 B ≈ 7k | 1.1 to 2.6 kB ≈ 0.3k to 0.75k | 33 (`dns-opus`) to 98 (`passive-hydrogen`) | Yes | 0: the baseline is 2 to 5 check rounds a film (measured) |
| Poster | + a second guide file, about 120 lines ≈ 2.3k for all styles (estimate) | 1.2 to 1.8 kB ≈ 0.35k to 0.5k (stills 01, 04, 07) | 37 to 75 | Yes | 0 to 1 / 0 to 1 / 1 |
| Silhouette Theatre | same file | **no frame drawn, not measured**; one person is one line of 150 to 190 B in the rig's format | few | Yes | 0 to 1 for all (an estimate on an estimate) |
| Canvas Grain, raw canvas | same file | 5.8 to 9.1 kB ≈ 1.7k to 2.6k (stills 03, 06, 09) | 121 to 231 in the painter | No | 2 to 4 / over the call limit / poor result |
| Canvas Grain, through the kit doors | same file | about 1 to 2.5 kB (estimate) | few | Yes, for the overlay | 0 to 1 / 1 / 1 |
| Layered Painted-Light, helpers in the kit | same file | 5.0 to 8.3 kB ≈ 1.4k to 2.4k (stills 02, 05, 08) | **221 to 532** | No | 2 to 4 or more / over the call limit / poor result |

**Is Layered Painted-Light cheap in tokens once `litStage`, `piece` and `litPerson` are in the kit? No.**
- The three Layered stills were **already written against those helpers**: they are functions in `specimen.js`
  (lines 1256 to 1360: 105 lines, 8,448 B), and the scene code that calls them is still 4,951 to 8,298 B. So
  5.0 to 8.3 kB is the cost *with* the kit.
- The cost is hand-placed geometry. Still 08 (the bus stop) makes 16 `piece`, 8 `tint` and 10 `stroke` calls and
  holds 532 typed numbers. The whole drawing code of `dns-opus`, nine scenes, holds 296.
- People are the cheap part: `litPerson` appears once, in a loop, and each person is one line. Props are the
  expensive part (shelter, lamp, dog, loupe): each is a shape and a shade range typed by hand. A library of
  ready-made props would fix that, at the price of kit and guide lines for every prop.
- The mistakes are pixel-level: small faces break into speckle and soft tones leave rough edges
  (`mentorship-motion.md`, part 5). No text check sees them, and each one costs a zoomed still: a tool call.

**Does putting tokens before render time change my advice? Yes, in two places.**
- **Canvas Grain moves up.** Its weakness was render time and file size. In tokens it is cheap once the kit
  paints. It becomes the working style for "this is what the real thing looks like", not a once-a-film treat.
- **Layered moves down, for a new reason.** I had argued from render cost. In tokens it is the worst row of the
  table. One cheap piece survives: painted-light *figures* from the rig on a flat Poster ground, with no painted
  props. That costs one line a person. Whether small faces hold up there has **no frame yet**.

## Revised proposal, for a yes or no

Each step is one backlog item on its own `fable/<topic>` branch, shown on one small real clip before the next.

| Step | What is built | Proof before the next step |
|---|---|---|
| 1. Motion | `as` and `after` on `set`; `steps`, `sim`, `onCurve`, `hop`, `trail`; `tween` resamples; `fable strip`; the `moves:` line and the four hints; about +6 guide lines | A 5 s clip of the too-big-rate scene: the ball leaps and leaves a trail. Then gradient descent as a cold run, against the two old films |
| 2. Poster | Flat plates, knockout, shapes with holes, hero numeral; the second guide file starts here | One Poster scene clip; unit checks |
| 3. Canvas Grain | Doors 1 and 2, anchor points, the kit's `callout`; door 3 only if the owner wants it | Cold run on "how a computer separates the two stains of an H&E slide": 0 failed checks, within 30 calls and 150k tokens |
| 4. People | The rig with named poses and `gait`, drawn as silhouettes | Cold run on "why buses arrive in bunches"; it also tests the one-cause rule |
| 5. Layered | Parked. Reopen only as painted-light figures on a Poster ground, after a frame shows that small faces hold | A before / after frame for the owner |

**Needs the owner:**
1. Accept "one cause in a beat" in place of "one moving thing in a beat"?
2. Expand Canvas Grain to at most three plate scenes a film, through the kit doors only?
3. Park Layered Painted-Light as a working style?
4. Door 3 (real images) now or later? It needs image files and a licence check for each. Neither was done.

## Not checked

- No tokenizer was run. No `adv` cold run exists. Every "extra cycles" figure is my estimate.
- How the 135,631 and 98,821 token totals split between reading, looking and thinking. If the total counted the
  guide again on every call, the guide alone would pass 135,631 (7k × 25 calls), so I read it as counted once.
  That is an inference.
- `L.plate`, `as`, `after`, `steps` and `sim` are not built; Silhouette Theatre has no frame. Also not checked:
  build time and file size of grain scenes, the night theme, voice, whether the camera follows a moving part.
