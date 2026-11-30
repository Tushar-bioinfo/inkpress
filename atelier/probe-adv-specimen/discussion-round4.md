# Round 4: no cost caps, good habits instead, and what `adv` is for

Written 2026-11-30 on branch `t3/advanced-visual-style`, after the owner read
`atelier/probe-adv-specimen/discussion-round3.md`. Nothing under `plugin-fable/` was changed and nothing was
rendered. File and line references were read in this session. Anything not built or not run is marked
**estimate** or **not measured**.

The owner's thought, in short: do not put cost caps in the plugin. Bake in good practice, which gives quality and
sensible cost together, and learn from cold runs where cost comes from. `adv` is the mode that tells a model to
take the extra step and build something special.

My short answer: **you are right about the caps, and I made the mistake you are pointing at. You are half right
about "good practice gives the best quality". And "take the extra step" is a trap as an instruction unless it
says where the step goes.**

## 1. Caps against habits

**A fact first: the plugin has no cap today.**
- `plugin-fable/SKILL.md` lines 44 to 48 ("Spend") describes a good run: "about 20 tool calls and 6 to 10
  images". It is a habit list. It blocks nothing.
- The 30 tool calls and 150,000 tokens are in `.studio/NORTH-STAR.md` line 26, the Definition of Done. That is a
  pass mark for *our test* of a cold run. The agent never reads it.
- So the plugin is already written your way. What needs changing is how I used the pass mark.

**Where you are 100 % right.**
- In Round 3 I took the pass mark of the default mode and used it as a design limit for a different mode. From
  it I produced quotas ("at most three plate scenes") and parked a style. That was the wrong tool. A pass mark
  tells us when something went wrong; it cannot tell us what a style is worth.
- Waste and quality have the same cause. Round 3 found the film file is about 4 to 5 % of a run (estimate from
  file bytes); the rest is looking and fixing. An agent that cannot see its motion wastes cycles *and* draws an
  arrow in place of the motion. One fix (make the mistake visible early, as text or on one sheet) serves both.
- A quota in the guide teaches nothing. "At most three plates" does not tell an agent when a plate is right.
  "Use a plate when the subject is a real thing the viewer has never seen" does.

**Where the framing has a real trap. Four of them.**

| Trap | Evidence in this repo | What to do |
|---|---|---|
| "Take extra effort" turns into more things on the page, not more craft | `reference/taste.md` line 37: "Three rounds of misses so far had one cause: I filled the page." Crammed scenes: 9 complaints (`reference/problems/complaints-transcripts.md`, theme 4). Unwanted effects and furniture: about 10 (`reference/problems/complaints-docs.md`, T8). Extra motion: "rmv that zoom - dock - slide (dont need this)", "remove the circling effect" (transcripts, theme 8) | Never say "try harder". Say where the effort goes (part 2) |
| Good practice removes bad work; it does not create great work | Three gate reviews in a row passed every check and the owner still asked for changes (`complaints-docs.md`, "Two big facts", item 1) | Great work needs three more things: a kit that can reach it, one `adv` example film to imitate, and the owner's eye on clips |
| No cap means no finish line | Polishing what only the eye sees (grain, speckle) has no natural end. Focus and glow alone flipped at least 9 times in the old project (`complaints-docs.md`, 3a) | Define "done" in craft terms (part 2), and keep focus and glow owned by the engine, not open to the agent |
| "We have so much cold-run data" | We have token totals for 2 of 9 films, both Opus (`atelier/cold/README.md` lines 15, 19). Hydrogen and Sol: "the delegate tool does not report them" (line 64). No run recorded what each fix cycle fixed. The old Inkpress files in `reference/problems/` record taste complaints, not cost | Record it from now on. This is the first thing to build (part 4) |

**How each model is likely to react to "no caps, go all out" (estimate; nothing here was run):**
- Claude Opus 5.5: already the richest (27 shots, 62 beats, 135,631 tokens on `dns-opus`). Most likely to
  overfill. It needs direction, not encouragement.
- Gemini Hydrogen: already writes 1.35 to 1.76 times Opus's drawing code on the same topic (Round 3) and likes
  pale dotted tiles. More effort probably means more tiles.
- GPT Sol: one run, timid, lit thing fills 37 %. It may be the one model that gains from a plain push.
- Orchestrator Neon: no run. **Unknown.**

**The refined principle.** No quota and no token number in the plugin. In the plugin: habits that make waste
visible, and a finish line in craft terms. In our test: a budget kept as a *measuring instrument* (record it,
compare it with the last run), not as a design limit.

## 2. What `adv` is: effort that is pointed

Look at what you praised and what you rejected. The pattern is consistent.

| You praised | You rejected |
|---|---|
| "i love that u added that e ramp visual, this is the detail i want" (`complaints-docs.md`, T2 item 9) | "rmv that zoom - dock - slide"; the whole DNA strand moving when it did not need to |
| "having such edits & cuts make the immersion so good" (T2 item 4: zoom into the red box) | "remove the circling effect" |
| The candle spreading 1, 4, 16, 64: "paying attention to such small details & efforts is what keeps the student hooked (with 2 sec hold on it)" | "better effect needed, too small, fast, Y hard to see"; "why are all the things bright?" |

Every praise is for **one chosen detail that carries the idea, shown large and held**. Every rejection is for an
effect that carries nothing. So "effort" in your sense is not amount. It is one well-chosen thing.

**The soul of `adv`, as one rule: every scene has one moment the viewer would rewind for, and everything else in
the scene serves it.** That moment is one of: a motion that is the idea, a cut that carries the subject across, a
plate of the real thing, or a place with light and depth. The default look stays calm and quick. `adv` spends
its extra effort on that one moment per scene.

**The bad practices `adv` must name.** Each one is a recorded failure.

| Bad practice | Why it is on the list | The habit that replaces it |
|---|---|---|
| Richness in space: more objects on the page | Theme 4, and `taste.md` item 4: "each of my old pages is 3 to 4 shots" | Richness in **time**: more shots, cutaways and returns. `adv` adds shots, not objects |
| An effect with no cause | "extra" motion, theme 8 | One cause in a beat (Round 3). Every effect is one of three kinds: focus, change, or the same thing in a new view. No fourth kind |
| Stacking treatments: grain, light, motion and a camera move in one scene | T8 furniture; crammed scenes | One hero moment in a scene, one style in a scene |
| Motion too small or too fast | Theme 8; the owner "had to pause ~50×" (T11 item 4) | The mover is lit and large, and the motion ends in a hold |
| A second bright thing | "why are all the things bright?" | No effect may light anything outside the beat's focus |
| A cut that loses the picture | "between-cut color/state reversion"; "stop losing zoom/cuts/focus features" (T2 item 11) | A return shows the same picture in the same state (see part 3: the engine blocks this today) |
| Frames, pills, patches behind things | T8 items 3 to 7 | Light and depth go on the subject, never behind text |
| Fixing what the checks cannot see, again and again | Round 3: blind cycles are the cost | Look once on a strip. A pixel fault inside a kit-painted piece is reported, not fought |

**The finish line, in craft terms:** each scene has its one moment; each motion beat was seen once on a strip;
no check fails; stop. No token number is needed for that.

## 3. The styles again, without the pass mark as a design limit

My Round 3 ranking mixed two arguments. One was "it does not fit under 150,000 tokens". That one is withdrawn.
The other was "its mistakes are invisible to the checks, so the result is ugly and slow to fix". That one is
about quality, and it stays until the kit removes it.

**Layered Painted-Light: no longer parked. Gated on one frame.** The 532 typed numbers in still 08 can be
attacked in four ways (sizes are estimates; none is built):
- **Materials, not shade ranges.** Today every piece carries typed ink ranges such as `{ v: [0.76, 1], p: [0,
  0.15, 0.65] }` (`films/specimen.js`, `litPerson`, lines 1332 to 1356). Replace them with four names: dark,
  light, lit, skin.
- **A stage with depth rows.** The agent says back, middle or front. The kit sets size, shade and shadow from
  the row and from one light direction.
- **A small prop grammar, not a prop library.** Five lit primitives (box, post, slab, disc, glass). A shelter is
  four calls. This is general; a library covers only the props someone thought of. My guess: still 08 falls from
  532 typed numbers to about 150.
- **Pieces register their boxes with the engine**, as vector parts do. Then `offStage`, `crowded` and `tooSmall`
  work on painted scenes. Layout mistakes stop being blind; only texture stays blind, and the kit owns texture.
- The speckle on small faces needs a kit fix: skin as a flat tint, not a mid tone. **No frame of this exists.**
  That frame is the gate.

**Canvas Grain.** Drop my quota of three. The rule is a reason: a plate is for a real thing the viewer has not
seen; it holds still; one on stage. The kit doors and the named anchor points of Round 3 stay.

**Motion.** Unchanged, and still first. `adv` adds one habit: a motion ends in a hold, so it can be watched.

**Cuts, back and forth, effects. Round 3 under-served this, and it is half of what you asked for.**
- **Back and forth is blocked by the engine today.** `plugin-fable/AUTHOR.md` lines 125 and 126: "a scene that
  comes back starts fresh". `kit/kernel/film.js` line 195 starts a new state whenever the scene name changes. So
  a cutaway to a detail and a return to the same picture means redrawing the state by hand. A `return` that
  restores the scene as it was left is the single most useful cut tool, and it is small.
- **Match cut.** Named parts carry across a cut and reshape (still 11, lower row). It needs `tween` to accept
  unequal point counts (Round 3).
- **Push-in cut.** Lean into a part until it fills the frame, then cut to its own scene. This is your red-box
  request. The camera can already lean to zoom 3.
- **Effects.** Three kinds only, as in part 2. Focus and glow stay engine-owned: they were the largest source
  of churn on record, and an agent must not reopen them film by film.

## 4. The first buildable step, and how we observe

One topic branch, `fable/motion`, because motion is what you named first and it has a true "before" (the two old
gradient-descent films). Three parts:

1. **A run journal.** Every `fable` command appends one line to `out/<id>/run.jsonl`: command, seconds, check
   totals, which rule fired on which beat, a hash of the film file, images made. Nothing is written inside the
   plugin. This replaces guessing: for the first time we see what each fix cycle fixed. No such log exists today
   (searched `plugin-fable/kit/tools/` and `plugin-fable/bin/fable`).
2. **The motion tools of Round 3**: time laws and a delay on `set`, `steps`, `sim`, `onCurve`, `hop`, `trail`,
   and `fable strip` (five mid-motion frames, one call).
3. **A craft page of about 25 lines** for `adv`: the one-moment rule, the bad-practice table, the finish line.
   No numbers about cost.

**Proof before any cold run** (North Star: one small real video first): I build a 5 s clip of the too-big-rate
scene with the new tools. You see it before anything else is spent.

**Then four cold runs on gradient descent, as an experiment, not a pass or fail.**

| Run | Model | The agent gets | What it tests |
|---|---|---|---|
| A | Opus 5.5 medium | the motion tools, no craft page | do the tools alone bring the motion |
| B | Opus 5.5 medium | the tools and the craft page | does pointed effort beat A |
| C | Opus 5.5 medium | the tools and one sentence: "go all out, make it jaw-dropping" | **my claim that bare effort words cause clutter. If C is as good as B, I am wrong and the page can shrink** |
| D | Gemini Hydrogen high | the same as B | does the craft page carry to a cheaper model |

- No token or call pass mark. Everything is recorded. The only stop is a runaway guard in the harness (I suggest
  60 tool calls), not in the plugin.
- Built locally. No cloud render unless you ask.
- **You rank the four films without knowing which is which.** That keeps my bias out.

| Recorded for each run | It answers |
|---|---|
| Fix cycles, and the rule or defect each one fixed (from the journal) | where cost really comes from |
| Tool calls, tokens where the harness reports them, wall time | the price of each arm |
| Motion beats, how many leave a trace, strips looked at | are the tools used, and used as intended |
| Objects on stage in each beat, `crowded` hints, how much of the frame the lit thing fills | did effort turn into clutter |
| Shots and beats, cutaways and returns | did richness go into time |
| Your blind rank, with the best and the weakest 5 s clip of each film in `atelier/SHOW.md` | quality, by the only judge that counts |

After that the next step picks itself: the largest cause of fix cycles in the journal is the next thing the kit
fixes, and `return` for back and forth is my candidate for the second branch.

## Needs the owner

1. Agree that the pass mark stays in our test as a measurement, and that `adv` gets no token or call line? The
   Definition of Done is locked; only you can change that line and lock it again.
2. Agree to run C, the run I expect to fail? It costs one cold run and it tests my correction of you.
3. Layered: agree it is gated on one frame of the flat-skin fix, not parked?

## Not checked

- Nothing in this file was built or run. The model reactions in part 1 and the "532 to about 150" figure are
  estimates.
- Whether `fable strip`, the journal and `return` are as small as I believe.
- The old Inkpress cost data: I read the two files in `reference/problems/`; they hold complaints, not token
  counts. If cost records exist elsewhere, I have not seen them.
