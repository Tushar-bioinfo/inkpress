# Fable's view: motion, the Layered redesign, the `adv` kit and the cold runs

Written 2026-11-30 on branch `t3/advanced-visual-style`. Nothing under `plugin-fable/` was changed.
Every line number below was re-read in this session. Every number is from output seen in this session;
where nothing was measured the text says **not measured**.

The short answers:

1. A ball that rolls, a ball that bounces and a person who walks are **not a limit of the engine**. They are
   three gaps around it: the guide has no words for them, the kit has no helpers for them, and the check loop
   cannot see them.
2. The plugin **should** go that way, under one rule: motion only when the motion is the idea.
3. Build the `adv` work in four small steps. The first step (motion helpers plus a motion sheet) does not need
   the `adv` look at all and fixes the gradient-descent complaint in the stable look.
4. The cold runs cannot start yet. A cold agent gets only `plugin-fable/`, and none of this is in it.
5. You rejected my second pass at the Layered register. I threw the method away and made it a different way.
   My honest view after doing so: it is a beautiful still and an expensive working register. See part 5.

---

## 1. Is it an engine limit? No. Here is the evidence.

### What the engine can do

- The stage is a pure function of time. `plugin-fable/kit/kernel/film.js` lines 15 to 17: scene state "is
  replayed every frame, so any frame renders alone".
- Every draw call gets the clock: `c.t` (seconds into the shot), `c.p` (0 to 1 through the shot) and `c.bp`
  (0 to 1 through the beat). `film.js` lines 323 and 324.
- So anything you can write as "where is it at second t" can be drawn: a roll along a curve, a thrown arc, a
  squash on landing, a walk cycle.

Proof on screen: `atelier/probe-adv-specimen/strip-motion-probe.png`. Ten real mid-motion frames from
`atelier/probe-adv-specimen/films/motion-probe.js`, on the untouched engine.

- Row 1: the loss ball on L(w) = w². At rate 0.15 each step keeps 70 % of the distance, so the ball rolls down
  and settles. At rate 0.92 each step lands on the other wall at 84 % of the height, so the ball leaps from
  wall to wall. Both use the same nine steps and the same clock. The dots on the trail are the real iterates.
- Row 2: a person from the redesigned Layered figure walks seven steps. The foot on the ground does not slide;
  the pink marks show where each foot was put down.

### What the engine offers ready-made

One thing: a number that eases from one value to the next.

- `track()` in `film.js` lines 236 to 243 turns each `set` into one eased slide. The ease is a single cubic
  ease-in-out, `F.filmEase`, line 45.
- A bounce is not one eased slide. A roll is not one eased slide. A walk is not one eased slide.

### Gap 1: the guide has no words for it

- `plugin-fable/AUTHOR.md` lines 122 and 123 teach "Numbers that move": read a number with `c.v`, change it
  with `set`.
- The motion table, lines 236 to 245, has ten moves: reveal, light walk, lean, back, change, ride, count up,
  fly, hold, cut. There is no row for "follows a path", "bounces", "leaves a trail" or "walks".
- Line 247 says "Things that carry meaning move; nothing else does." A bounce at a high learning rate carries
  the whole meaning of the scene. So the taste rule already allows it. The guide just never shows how.

Both gradient-descent cold runs did exactly what the guide teaches, and no more:

| Film | What it does | Where |
|---|---|---|
| `atelier/cold/descent-opus/descent.js` | The ball's position is one eased number | line 73 (`c.v('w', w0)`), line 236 (`set: { w: W[1], over: 1.6 }`) |
| same | In the too-big-rate scene the ball is drawn at a fixed place and two arrows stand in for the leaps | line 175 (ball at `A.sx(0)`), lines 178 to 188 (`hop:0`, `hop:1`) |
| same | The voice says "It bounces forever and never settles." over a ball that does not move | line 279 |
| `atelier/cold/descent-hydrogen/grad.js` | The overshoot is a still arrow | lines 382 to 385 (`arc1`) |
| same | The leap past the bottom is one eased slide | line 611 (`set: { w: W_BRK, over: 1.6 }`) |

Neither agent was lazy. Each used the only motion tool it was given.

### Gap 2: the kit has no helpers for it

To make the probe I had to write three small pieces of maths by hand:

- `onCurve`: a point on a curve with its tangent, its normal and the length travelled. This is what makes a
  ball sit on a curve and roll by the right angle.
- `hop`: a thrown arc between two points, with the speed direction, so the ball can stretch in the air and
  squash on landing.
- `gait`: a walk cycle. Hip, knee and arm angles for a step, with the standing foot held in place.

A cold agent with a budget of 30 tool calls will not invent these. One more trap: `L.disc` takes its grain seed
from its position (`plugin-fable/kit/looks/riso/theme.js` line 370), and the Opus film draws its moving ball
without a fixed seed (`descent.js` line 84). So the grain inside a moving disc probably changes from frame to
frame. I did not check this on video.

### Gap 3: the check loop cannot see motion (the biggest gap)

- `fable check` renders only the settled end of each beat. `plugin-fable/kit/tools/film.mjs` line 337 asks for
  `{ beat: m }`, and `film.js` lines 609 to 612 turn that into a settled still.
- The only way to see a moving frame is `fable still --p`, which writes one PNG for each call
  (`film.mjs` lines 416 to 428). Five frames of a bounce cost five tool calls out of 30.
- The check rules look at the middle of a beat for two things only, `offStage` and `textOverlap`
  (`film.js` lines 627 to 633).

An agent that cannot look at its motion will not draw motion. It will draw an arrow, because an arrow is
visible on the sheet it checks. That is the real reason both films show arrows.

### Verdict

| Layer | Is it the limit? | Why |
|---|---|---|
| Engine | No | The clock is there; the probe runs on it unchanged |
| Guide | Yes | No vocabulary beyond "ease one number" |
| Kit | Yes | No path, hop, trail or gait helper; a moving disc has no stable grain |
| Check loop | Yes, the most | Sheets show settled frames only; one tool call for each moving frame |

---

## 2. Should the plugin go that way? Yes, with one rule.

**Motion only when the motion is the idea.** Sort every wish for motion into one of three kinds.

| Kind | Example | My advice |
|---|---|---|
| The process is the lesson | the loss ball settling or bouncing, a pendulum, a queue that grows, a wave, a signal passing down a line | Do it. A drawing of arrows is a diagram of the process. The moving ball is the process |
| A carrier | a person walks a message from one place to another, a car drives data along a road | Sparingly. One carrier, two to four seconds, and only when "it travels" is part of the point |
| Life in the background | pigeons that bob, a crowd that shifts, a dog's tail | No. It breaks the calm, it costs frames, and it pulls the eye off the lit thing |

Five rules I would put in the guide:

1. **One moving thing in a beat.** The rest of the stage holds still.
2. **The motion leaves a trace.** A trail, foot marks, landing dots. Then the settled frame still tells the
   story, the check sheet can show it, and a viewer who pauses the film loses nothing.
3. **The numbers are real.** The landing points in the probe are the real steps of gradient descent. Never
   fake a path that looks right.
4. **Say what is drawn and what is computed.** Gradient descent has no "in the air". The arc between two steps
   is a picture of a jump, not a state of the method. The trail dots are the truth; the arc is the drawing. A
   teaching film must not blur these, so the voice or a label names the dots.
5. **The voice steps back.** A motion beat has a short line, then a hold (`min` on the shot or a `pause`), so
   the viewer watches instead of reading. Predict, watch, then name it.

What it costs:

- Vector motion (the ball row) is as cheap as any other frame. One `fable still` call took 2.67 s wall
  including the browser start.
- A painted-light figure repaints the whole stage on a canvas every frame. One `fable still` call of the walk
  took 2.44 s wall, also including the browser start. The cost of each frame inside a full `fable build` is
  **not measured**.
- The real risk is not speed. It is agents using motion as decoration. Rule 1 and rule 2 are the guard.

---

## 3. The smallest `adv` kit and guide that would work

Your picks: Poster (register A) for all three topics, Canvas Grain (register C) for colour deconvolution, and
Layered (register B) for people. The Layered register has since been redesigned and you have not seen it yet,
so I treat it as open.

### Shape

- `adv` is opt-in. A film asks for it in its header. A film that does not ask renders exactly as it does at
  the tag `fable-v1`.
- Four small modules. Each is a few functions that already exist as working sketches in
  `atelier/probe-adv-specimen/films/specimen.js` or `atelier/probe-adv-specimen/films/motion-probe.js`.

| Module | For | Functions (sketch names) | Count |
|---|---|---|---|
| move | any look, also the stable one | `onCurve`, `hop`, `gait`, plus a trail drawn from past positions | 4 |
| plate | Poster | a flat ink shape, a knockout shape (paper colour), shapes with holes and unions (`ringShape`, `many`), cut-paper outlines (`blob`, `capsule`), the hero numeral (`numB`), one flat tone screen | 6 |
| grain | Canvas Grain | a cached canvas picture (`canvasOnce`), the two-ink grain print (`litPrint`), the callout (leader plus label) | 3 |
| lit | Layered, if you accept it | the stage (`litStage`), a paper piece with shade and shadow (`piece`), added ink (`tint`), the posed person (`litPerson` on the `figure` rig), the ground shadow (`litGround`) | 5 |

### Two changes to the tool, both small

1. **A motion sheet.** `fable strip <id> <shot> --n 5`: one PNG with five mid-motion frames in a row. One tool
   call instead of five. The probe's `render.mjs motion` is the sketch. Without this the helpers will not get
   used, for the reason in gap 3.
2. **A motion check.** For a beat that uses a motion helper, run `offStage` on shapes at three moments, not
   only on text at one.

### The guide

- `plugin-fable/AUTHOR.md` is 313 lines against a ceiling of 340, and `plugin-fable/SKILL.md` is 61 lines
  against 70 (`.studio/NORTH-STAR.md` line 38: "a new rule replaces an old one"). The `adv` rules cannot go into the main guide.
- Put them in a second file, read only by a film that asks for `adv`, with its own ceiling. I suggest 120
  lines.
- The main guide gets about eight lines: three new rows in the motion table (roll along a path, hop, walk),
  the trace rule, and one pointer to the second file.
- The second file opens with one table, so the agent picks a register by what the picture must do, not by
  taste:

| The picture must show | Register |
|---|---|
| an idea, a count, a name, a comparison | Poster |
| what the real thing looks like (tissue, a photo, a field of values) | Canvas Grain, at most one scene in a film |
| people or objects in a place | Layered, built only from the rig's named poses |

- One register in a scene. A change of register is a cut to a new scene.
- People are never drawn freehand. The agent places a person by pose name (stand, walk, tell, listen, sit,
  look at a phone). A cold agent that draws people from raw shapes will fail; a cold agent that calls a rig
  will not.

### Order of work, smallest first

1. **move plus the motion sheet.** No new look. It answers your gradient-descent question, and the two old
   descent films are a ready-made "before".
2. **plate (Poster).** You liked it for all three topics. It is vectors only, so it is cheap to render and the
   existing checks understand it.
3. **grain (Canvas Grain).** One plate in a film.
4. **lit (Layered).** Last, and only after you have seen the redesign and the cost of a frame in a real build
   is measured.

Each step is one backlog item on its own `fable/<topic>` branch, as `AGENTS.md` requires.

---

## 4. The cold runs

### What has to exist first

A cold run is a fresh agent that gets only `plugin-fable/` and a one-line topic. Today the `adv` drawing lives
in hand-written probe code (1,574 lines in `specimen.js`, 364 in `motion-probe.js`) that a cold agent never sees. So the order is: you choose,
the kit and the second guide file are built, then the cold runs. A cold run today would only repeat the old
result.

### Run 1: a topic from the specimen

- Topic line: "How a computer separates the two stains of an H&E slide."
- Why this one: it uses the two registers you have already accepted (Poster for the idea, Canvas Grain for the
  tissue). It does not depend on the Layered decision.
- What it tests: does the agent pick the register from the table, does it keep to one grain plate, does it
  stay in two inks.

### Run 2: a topic nobody has drawn

- Topic line: "Why buses arrive in bunches."
- Why this one: a late bus meets more waiting people, so it gets later, and the bus behind catches up. The
  mechanism is motion, and it needs people. Neither guide file mentions it (I searched
  `plugin-fable/AUTHOR.md` and `plugin-fable/SKILL.md` for "bus" and "bunch": no hits).
- What it tests: the motion helpers, the trace rule, and the people rig, together, with no example to copy.
- The second guide file must not use a bus stop as its example, or this topic is no longer unseen.

### Run 0, which I would do before either: gradient descent again

- Same one-line topic as the two old films, with only step 1 of the kit (motion helpers and the motion sheet).
- It is the cheapest test and the only one with a true "before": `atelier/cold/descent-opus/` and
  `atelier/cold/descent-hydrogen/`.
- Pass: the too-big-rate scene shows a ball that leaps, with a trail, and the agent looked at a motion sheet
  before it finished.

### For every run

- Models: a fresh Claude Opus 5.5 at medium effort and a fresh Gemini Hydrogen at high effort, as the
  Definition of Done in `.studio/NORTH-STAR.md` line 26 asks. Two topics and two models make four films. If
  you want only two films, keep both models on run 2, because the unseen topic is the real test.
- Limits: 30 tool calls and 150k tokens for each film, voiced, 0 failed checks (same line).
- Build: local. No cloud render unless you ask for one.
- The film file is never edited after the agent stops.

### What to record

| Measure | Why |
|---|---|
| failed checks, tool calls, tokens | the Definition of Done |
| register chosen for each scene, against the table | does the table steer the agent |
| beats with real motion, and how many of them leave a trace | is motion used, and used as the rule says |
| motion-sheet calls | does the agent look before it trusts |
| moving things in one beat (the maximum) | decoration shows up here first |
| people drawn with the rig against people drawn by hand | the rig rule |
| inks used, and tone screens where a flat plate was meant | Overprint discipline |
| build time for each frame and megabytes for each second, for canvas scenes against vector scenes | the real cost of grain and painted light |
| how much of the frame the lit thing fills (the read-out of `fable check`) | the old films read 37 to 67 % |

The run fails if any check fails, if a limit is passed, or if the agent draws people without the rig. After
that it is your eye: a 5 s clip of the best motion beat and the weakest one from each film, in
`atelier/SHOW.md`.

---

## 5. The Layered redesign, and why I would not make it the working register

You said you did not like the second pass (lighter dot screens, smaller plate offset). You were right: it was
the same picture with the volume turned down, so it lost its character and gained nothing.

The redesign changes how the picture is made, not how loud it is. Compare the three columns of
`atelier/probe-adv-specimen/before-after-layered.png`.

- Before: shade, glow and ground are dot screens. The pink plate sits 6 px right and 5 px down of the violet.
- Redesign: there are no dot screens and no plate offset. Each form is a piece of cut paper in light. It has a
  lit side, a shaded side and a soft shadow on what lies under it. The light is painted on two hidden canvases,
  one for each ink, and printed once through a fixed grain. Full ink prints solid, no ink leaves clean paper,
  and the tones between come out as fine grain.
- The figures are paper puppets: each limb is its own piece, the far arm and leg sit in shade.
- The grain pattern is fixed to the paper. When a figure walks, the figure moves and the grain stays put.

What is good: the forms have weight, the bus stop has a lamp that lights, the nuclei are round.

What is weak, from my own look at the stills:

- Small faces break up. In `atelier/probe-adv-specimen/stills/08-people-B-layered.png` the skin is a mid tone,
  so it prints as speckle. I raised the pink in the skin once; it is better, not solved.
- The shelter glass has rough edges where a soft tone meets paper.
- Fine grain is the hardest thing for video compression. `atelier/cold/README.md` (line 57) already notes that
  cloud-built films are larger for each second because all the paper grain survives the encode. The effect of this much grain on a built film is
  **not measured**; no video of the redesign was built.
- The stage is repainted on a canvas for every frame that moves. The cost inside a full build is
  **not measured**.
- A cold agent can only use it through the rig.

My advice: use the redesign for one or two hero pictures in a film (the cover, the "here is the scene" shot),
not for whole scenes of explanation. For people in working scenes I would test a cheaper option first, listed
below as silhouette theatre.

---

## 6. Other directions, so we are not stuck on three registers

First a caution about how the three were chosen. Each pick comes from one still. A film is 15 to 25 shots made
by an agent that has never seen the specimen. A still that looks lovely can fail both tests: it may not hold
for three minutes, and a cold agent may not be able to make it. The cold run is the test, not the board.

What a teaching style has to do, in order of weight:

1. Make one thing the lit thing in every frame.
2. Survive a cold agent: few rules and few ways to go wrong.
3. Draw anything: a formula, an object, a living thing, a place, data.
4. Cost little for each frame, in render time and in megabytes.
5. Be recognisable.

Directions I would put next to the three, with a frank view of each:

| Direction | What it is | Carries across topics? | Fit for a cold agent | My view |
|---|---|---|---|---|
| Line and one spot | One confident violet line with changing weight. Pink is a flat spot, used only for the lit thing | The best of all: a line can draw anything | High: agents already draw lines, and "pink means look here" is one rule | **My first choice as the base grammar.** Cheapest to render. Needs one new primitive, a brush line with weight. Without it the look is thin |
| Three-tone isometric | Each idea is a small world on a tile. Top faces are paper, left faces pink, right faces violet. Two inks give shading for free, with no dot screen | Strong for systems: networks, pipelines, labs, machines, a cell as a factory. Weak for formulas and faces | High: it is a grid. "Put a box at row 2, column 3" | **Best new register for process topics.** The website film would have gained the most |
| Silhouette theatre | People as solid violet shapes with one pink item each. Gesture carries everything; no faces | Any topic with people | High with the rig, and a walk reads best as a silhouette | **The cheap answer for people.** Vectors only, no canvas. I would test it against the Layered redesign before choosing |
| Real data under two inks | A real, openly licensed image (an H&E tile) printed through the two-ink grain. For colour deconvolution, the kit runs the real separation on the real image | Science topics where the subject is an image or a measurement | Medium: needs a way to load an image file | **For your field this is the strongest single shot.** The picture is the data, not a drawing of it. Small kit work |
| Type as the picture | A hero number or word is the whole frame | Abstract ideas, grammar, counts | High | Poster already goes here. Keep it inside Poster |
| Route map | Everything is stations and lines, like a transit map | Flows and cause-and-effect | High | Clear but dry. Useful as one diagram type, not as a look |
| Printed-matter collage | Cut photo fragments in two inks with flat shapes | History, people, places | Low: needs a library of images and their licences | Outside the plugin. A different product |
| Pictures from an image model | A generated two-ink plate for each scene, vectors on top | Looks like it carries anything | Low for teaching: not repeatable, paid, the style drifts, and scientific detail comes out wrong | **No** for anything that explains. At most a title card |
| True 3D | Lit, turning objects in the browser | Objects and spaces | Low: heavy, and the checks cannot read it | No. Isometric gives most of it for a fraction of the work |

If I were choosing the system and not the stills:

- **One base grammar**: Poster plates with a brush line (the first row of the table folded into register A).
  It covers ideas, counts, objects and diagrams.
- **One evidence register**: Canvas Grain, with real data where real data exists.
- **One way to show people**: the rig, drawn as silhouettes in working scenes and as painted light in hero
  pictures. Same poses, two finishes.
- **One way to show systems**: three-tone isometric, added only when a cold run on a system topic asks for it.
- **Motion helpers under all of them.**

Three equal registers mean three sets of rules in a guide that has 27 lines left. One base, two special cases
and a rig is a system an agent can hold in its head. That is what carries.

---

## What I did not check

- No video was built: not of the motion probe, not of the redesign. All motion evidence is ten still frames.
- Render cost of a painted-light frame inside `fable build`, and the file size of a film with this grain.
- Whether the grain of a moving `L.disc` flickers on video (gap 2).
- The night theme, and voice.
- The directions in part 6 are opinions. None of them has a drawn frame yet.
