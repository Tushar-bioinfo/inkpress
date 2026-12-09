# Debrief of the blind four-film run, and what comes next

Topic of all four films: "Gradient descent". Plugin at commit `763adef`. The owner ranked the films without
knowing which agent made which. This page says what the ranking and the run journals show, how `adv` should
work from here, and what the next step is.

Sources read for this page: `.studio/out/cold-motion/unblinded-report.json`, the four journals
(`atelier/cold-motion/arm-A/out/descent/run.jsonl` and the same file under `arm-B`, `arm-C`, `arm-D`), the four
film files, `atelier/probe-adv-specimen/discussion-round4.md`, and `fable check` run on copies of the four films
with the plugin as it is now.

## The key

| Blind name | Agent | It was given | Owner's verdict |
|---|---|---|---|
| Film 1 | Opus 5.5 medium | the motion tools, no craft page | "i like the look of the 1st one the most" |
| Film 2 | Opus 5.5 medium | the tools and the craft page (`plugin-fable/ADV.md` as it was) | "dont want these overlaps at all with text - red flag" |
| Film 3 | Orchestrator Neon high | the tools and the craft page | "the ideas & what it showed from 3 the most" |
| Film 4 | Opus 5.5 medium | the tools and one sentence: "go all out" | "looked very off": the hill, the colour, the glitter |

Round 4 planned the fourth agent as Gemini Hydrogen high. It ran as Orchestrator Neon high. So Film 3 against
Film 2 changes the model, not the page.

## Part a. What the ranking and the journals show

| | Film 1 | Film 2 | Film 3 | Film 4 |
|---|---:|---:|---:|---:|
| Film file, lines | 260 | 264 | 577 | 398 |
| Versions of the film file that were checked | 3 | 3 | 8 | 8 |
| `fable strip` calls (five mid-motion frames in one image) | 1 | 10 | 24 | 5 |
| "The one move of this scene" lines in the brief | 0 | 8 | 11 | 0 |
| Beats that failed in any check during the run | 6 | 0 | 1 | 1 |
| Length, s | 191.8 | 171.2 | 195.5 | 208.8 |
| File size, MB | 65.81 | 67.44 | 70.35 | 165.54 |
| Beats that fail with the old check | 0 | 0 | 0 | 0 |
| Beats that fail with the fixed check (a line through a text, or too close to it) | 13 | 13 | 4 | 0 |

### 1. The overlap was a hole in the check, and looking did not close it

- The old check tested a line against a text only when the author asked for it, and it skipped every formula.
  So all four films passed with 0 fails.
- The fixed check counts every line, curve, axis line, arrow shaft and arc, and tests formulas too. On the same
  four film files it fails 30 beats: 26 where a line runs through a text, 4 where it is too close.
- **Film 2, 13 beats.** The frame the owner flagged is shot 15 (`rate`): the formula `step = 0.25 × slope` is
  crossed by the faded axis line, and the name `LEARNING RATE` is crossed by the curve. The same formula is
  crossed in shots 12, 13, 14 and 24. `step = 1.5` is crossed by the curve in shots 6 and 7. That last frame is
  the second one the owner marked ("being this close to a figure does not look good either").
- **Film 1, 13 beats.** In 4 of them the trail is too close to the word `bottom` and to two formulas (shots 8 to
  10). In the other 9, `0.25 × 2 = 0.5` is crossed by the arrows of the ball's trail (shots 11 to 13), and
  `η = 1.25` is touched by the curve (shots 22 and 23). The best-liked look had the same fault, only milder.
- **Film 3, 4 beats.** The pink trail touches the minus sign of the number `−3` (shots 4 and 5).
- **Film 4, 0 beats.** Its fault is another one (see 3).
- The agent of Film 2 ran `fable strip` on shots 13 (`hops`) and 14 (`settle`), where the crossing is on screen.
  It looked and did not fix it. Its run never met a single failing beat. So "look at the frame" does not catch
  this fault. Only a check that fails does. That is why the fix is in the check and not only in the guide.
- On the 9 older cold-run films the fixed check fails 27 beats in 5 films and none in the other 4. Six cases are
  crossings: an arc through the number `45`, a curve into the word `LOSS`, a tangent through a tick number, a
  strike line over an address, and two cross-outs drawn over a word on purpose (for those an author writes
  `lint: false`). The rest are lines too close to a name, for example a tangent 11 px from an axis name and a
  label 11 px from the arrow it names.
- The same check also found a mild case in an approved example: in `plugin-fable/examples/dogma.js` a strand of
  the helix grazes the base letters A and T in two beats. Those two strands are now marked as the figure's own
  outline, so the picture did not change. The owner may want it redrawn (see "Needs the owner").

### 2. Why Film 3 won on ideas

- Its brief names one move for every scene: fog rolls over the valley and leaves only the ground under the ball
  lit; a plank on the curve tilts from steep to flat; a close-up shows run 1 and rise 4 shrinking; a hill with
  two valleys traps the ball in the shallow one. These are the things the owner remembered.
- It then looked at the motion 24 times and went through 8 versions of the film. Film 1 looked once.
- The craft page asked for exactly this habit (one move per scene, look at it on a strip). Neon followed it
  to the letter. Opus with the same page (Film 2) wrote 8 such lines and looked 10 times: more than Film 1,
  less than Film 3.
- What this does not prove: one run per agent. The page and the model cannot be told apart in Film 3. Opus with
  the page was not liked better than Opus without it, and the overlap may be the whole reason. The owner said so:
  "mostly because of that overlap issue".

### 3. Why Film 1 won on look, and what Film 4 shows

- Film 1 had no craft page. It drew the plot the way the guide draws it: thin lines, flat marks, clean paper, a
  small ball that hops. The look the owner likes best is the plain default.
- Film 4 was told only to "go all out". It filled the whole ground under the curve as one full-tone violet plate
  (`ground(S, V, -2, 8, { tone: 1 })` in `atelier/cold-motion/arm-C/films/descent.js`) and added tone rings.
  Its file is 165.54 MB against 65.81 to 70.35 MB for the others. The owner: "the effect of lines on that hill
  with that color & glitter effect ... just done too much".
- Round 4 predicted that bare effort words turn into more things on the page, not more craft. The run supports
  the claim, with one correction: the effort did not become more objects, it became surface (a big fill, grain,
  rings). The check totals of Film 4 look like the others (23 ok, 34 hints), so no check saw it. Only the owner
  and the file size did.
- Round 4 also said: if the go-all-out film is as good as the film with the page, the page can shrink. It was
  not as good. But the page also did not make Opus better than Opus without it. Both readings lead to the same
  move: the motion habits go into the default guide, and the page stops being about effort.

### 4. What changed because of this (all in `plugin-fable/`)

- `textOnLine` now fails any text or formula that a line, curve, axis line, arrow shaft or arc runs through or
  touches, lit or faded, and names the part that owns the line. Axis ticks, `L.under` and `L.term` bars and
  strokes marked `lint: false` are left out.
- A second rule, `textNearLine`, fails a line that is not through the text but closer than a quarter of its
  height (10 to 30 px). It began as a hint. The owner's verdict made it a fail: "i don't like too close text to
  figures". A pointer that ends at a text and aims at it, and a number or name the kit itself puts by its own
  axis or dimension line, do not count.
- The motion habits are in `plugin-fable/AUTHOR.md` and `plugin-fable/SKILL.md` for every film: one move a scene
  is for, one cause in a beat, a hold and a trace, one look at each moving shot on a strip, and "a plot is lines
  on paper".
- `plugin-fable/ADV.md` is no longer a page about effort. It is a page about drawing real things.

## Part b. How `adv` should work on a cold run

**The rule in one line:** the default owns every plot, curve, diagram, formula and count. `adv` is for a subject
that plain shapes cannot draw: a tree, flowing water, an animal, a person, a crowd, a cell, tissue, an object, a
place. It is used on that subject and nowhere else.

1. **When it starts.** Only when the user's request says `adv`. Without the word the agent never opens
   `plugin-fable/ADV.md`, and loses nothing: the motion craft is in the default.
2. **How the agent decides.** Scene by scene, with one question: would the viewer know this thing from its
   outline alone? Yes: draw it as a figure, large, on clean paper. No (a plot, a diagram, a formula): draw it as
   the default does. A film on gradient descent with `adv` therefore gets at most one figure (the hiker in fog
   that opens it) and all its plots stay plain.
3. **What keeps Film 4 from coming back.** Today: words. `AUTHOR.md` says "a plot is lines on paper" and
   `ADV.md` says "never dress up a plot" and names the hillside. Words alone are weak, as part a.1 shows. The
   proposal is a hint in `fable check`, `bigFill`: a filled shape of mid or full tone that covers more than about
   a quarter of the frame. Not built yet; the threshold must be set on the example films first.
4. **What the kit gives a figure today.** Only the Poster style: cut-paper silhouettes made with `L.path` and a
   fill, `L.poly`, `L.disc`, and the outline moves in `Fable.geo`. The People style and the Canvas Grain style
   exist as sketches in `atelier/probe-adv-specimen/` and are not in the kit. `ADV.md` says so, and tells the
   agent to draw a Poster silhouette and name the wanted style in its report instead of hand-building shading.
5. **What the kit needs next for `adv`, in this order.**
   - A figure call for Poster: the agent gives an outline (or picks a stock one: tree, person, drop, cell) and a
     box; the kit cuts it, keeps it one plate, and tells the check its outline. Then `textOnLine` and the
     contrast check can see a figure. A figure built by hand in the film file is invisible to them.
   - A plate call for Canvas Grain: an image file goes in, two ink plates come out, with the grain size fixed by
     the kit so it cannot turn into glitter. This is the door for H&E tissue and micrographs.
   - People: only after the owner's verdict on the flat-skin frame
     (`atelier/probe-adv-specimen/before-after-flat-skin.png`).
6. **How to test it.** `adv` cannot be judged on gradient descent: the topic has no real thing in it. It needs a
   topic where the subject is a real thing, one model, two films: one made without the word `adv`, one with it.
   The owner ranks them blind. Good result: the figure scenes are liked better with `adv`, the plots in both
   films are equally plain, no beat fails.
7. **Cost.** No caps, as decided in Round 4. Every run is recorded in the journal. One thing to know: the default
   workflow now asks for one look at each moving shot, which brings a good run to about 25 tool calls. The pass
   mark in `.studio/NORTH-STAR.md` is 30. If the redo runs above it, the fix is in the tool, not in the agent:
   `fable check` can write one "motion sheet" (the middle frame of every moving beat in one image) so the look
   costs no extra call.

## Part c. The next step, exactly

**Step 1. The owner looks at `atelier/SHOW.md`** (the Film 2 frame with the new fail lines, the pale-tile
before and after) and says yes or no.

**Step 2. Commit this change** on a topic branch cut from `fable/plugin`. The work sits uncommitted on the
branch `t3/advanced-visual-style` today.

**Step 3. Redo gradient descent with the new default plugin. Two films, no `adv`.**

| Film | Model | The agent gets | It answers |
|---|---|---|---|
| R1 | Opus 5.5 medium | `plugin-fable/` at the new commit and the topic "Gradient descent" | does the default now give Film 1's look with Film 3's kind of ideas |
| R2 | Orchestrator Neon high | the same | does Neon keep its ideas without the craft page, and without crossings |

- No `adv` in the request. Under the new rule `adv` adds nothing to a plot topic, so a film with it would test
  nothing here.
- Same harness as before: a fresh agent, only the plugin folder, the film file never edited, the journal kept.
- Recorded: beats that fail `textOnLine` in the first check and how many rounds it took to clear them;
  the same for `textNearLine`; strips looked at; "one move" lines in the brief; tool calls;
  seconds and MB.
- The owner watches both beside Film 1 and Film 3, blind, and ranks the four.
- Good result: no text is crossed or crowded by a line in either film; the look is at least Film 1's; the ideas
  are at least Film 3's. A film cannot be built while a beat fails, so a crossing in the final film would mean
  the check still has a hole. That frame then becomes the next test.
- Rendering: the last four films were rendered in the cloud, which is paid. The redo can be built on this
  machine (6 to 12 minutes a film) unless the owner asks for the cloud.

**Step 4. Only after the redo: the first `adv` branch.** Build the Poster figure call (part b.5), then run the
test of part b.6 on one real-thing topic. Suggested topics: "How a tree lifts water", "What an H&E slide
shows". The Canvas Grain plate call is the branch after that.

## Needs the owner

Decided by the owner on the first version of this page ("Yes fail that first ... Rest approved"): "too close" is
a fail; the soft pale tile and the redo are approved. The helix in `plugin-fable/examples/dogma.js` was an
either-or question; "rest approved" is read here as "leave it as it is". Say so if it should be redrawn.

Open:
1. Which real-thing topic for the first `adv` test.
2. Text beside a filled shape. The check knows lines and texts, not filled shapes. A name tight against a ball,
   a bar or a filled area is not caught. A rule for it needs care, because a word on a tile and a number on a bar
   are text on a shape on purpose. Proposed as its own backlog item after the redo.

## Not checked

- No film was rebuilt and no cold run was made for this page. The check results are from `fable check` on copies
  of the four film files; the films in `atelier/cold-motion/` were not touched.
- "Objects on stage in each beat" and "how much of the frame the lit thing fills", which Round 4 listed, were not
  compared across the four films.
- Tokens and tool calls of the four agents are not in the journals; only `fable` commands are.
- `bigFill`, the figure call, the plate call and the motion sheet are proposals. None is built.
