# Round 4 for the blocks worker: one badge fix first, then the tour

## Part 0: badges still cover two pictures (do this first, re-shoot, then start the tour)

Fix 1 worked for the people counts, the network, the word tags and the vector. Still wrong, seen in
`out/blocks-review/r3/instanseg-night.png`: badge 2 sits on the bottom of the U-Net's first bar. The owner
pointed at exactly this badge: "pull those dots down a bit, shouldn't come into the asset".
Cause: `FRAMED_KINDS` in `forms/blocks.js` lists kinds that have no frame around the whole picture. Only a
picture enclosed by its own drawn rectangle (`image`, `map`, `field`, `mask`, `grid`, `doc`) may carry the badge
on its frame corner. For every other kind (`unet`, `encoder`, `decoder`, `layer`, `op`, `bars`, every registered
tile) the badge sits OUTSIDE the ink box: below the lower-left of the picture with 8 px or more of air, clear of
arrows and of the next row's name, and room for it is reserved in the row and hub solvers as you did for `tally`.
Test: for every kind, the badge disc intersects no drawn stroke or fill of its own picture. Re-shoot
`instanseg`, `autoencoder`, `next-word`, `blocks`, `law` (rose and night) into `out/blocks-review/r3/` and LOOK
at each badge before going on.

## Files and limits for the tour (two other workers are still running)

- Yours: `forms/blocks.js`, `test/forms3.test.mjs`, `engine/story.js`, `engine/ink.js`, `cli/build.mjs`,
  `cli/bundle.mjs`, `cli/init.mjs`, `cli/main.mjs`, `cli/pick.mjs`, `cli/kit.mjs`, `patterns/follow-one.js`,
  `fig.html`, and NEW files: `engine/tour.js`, `cli/tour.mjs`, `cards/tour.md`, `test/tour.test.mjs`, the new
  recipes and stop figures.
- NOT yours (others are editing them): `forms/flow.js`, every other `forms/*.js`, `cli/cards.mjs`,
  `tools/lint.mjs`, `tools/room.mjs`, `engine/tiles-core.js`, `engine/tiles-bio.js`, `patterns/one-driver.js`,
  `patterns/worked-calc.js`, `test/patterns.test.mjs`, `test/forms1.test.mjs`, `test/cli.test.mjs`,
  `plugin/SKILL.md`. If the tour card needs a line in `cli/cards.mjs`, write the card as the plain file
  `cards/tour.md` and say in the report what `cli/cards.mjs` needs; I will add it.
- Part boxes WITHOUT touching the forms: `patterns/follow-one.js` already measures where item i is drawn
  (`spots()`: it draws the form with `focus: i` into a recording stand-in and takes the box of the live ink).
  Lift that recorder into one shared helper (`Ink.partBoxes(fig, box)` in `engine/tour.js` or `engine/story.js`,
  returning `{ id, name, box }` per part), make `follow-one` call it (behaviour unchanged: `test/patterns` must
  give the same result as before your edit, 27/29 today because of another worker's open item), and use it for
  the camera. That covers `flow` with no edit to `forms/flow.js`. For `blocks` use the same helper if the form
  answers `focus`; if it does not, expose the solved geometry from `forms/blocks.js` (yours).
- I added one thing to `engine/ink.js` today: a line drawn with `{ strike: true }` is left out of the
  text-on-line check (three small edits; search `strike`). Keep it.
- `engine/story.js` must not load scripts by `document.write`; new engine files get a script tag in `fig.html`,
  a line in the loader `cli/kit.mjs`, and a place in the core list of `cli/bundle.mjs`.
- Suites: run all of them at the end, but repair only failures in your own files; report the others verbatim.
  Known open in other workers' hands: `forms3` scale-line and whole-bar cases, `patterns` worked-calc cases.

---

# The tour (zoom into a part, teach it, zoom back out)

The owner: "first showing a zoomed out architecture which may or may not be static depending on context, then a
zoom in on the first part to show how the encoder works or embeddings come, with motion of numbers showing
calcs, once done zoom out ... just need to add in tools in our plugin so that such creative and great learning
ideas are at the disposal of our agents to use easily."

## The idea in one line

A tour is ONE overview figure plus up to 4 stops. Each stop names a part of the overview and an ordinary
figure that teaches that part. The kit plays: overview -> camera moves into the part -> the part's figure
plays its own motion -> camera pulls back, the part now marked as seen -> next stop -> overview complete.

Why this shape: every stop is a normal kit figure (any form, any pattern: a worked calculation, a dial, a
build-up), so it is already checked, already cheap for an agent to write, and the tour adds only a camera and
an order. No new drawing language, no per-picture detail levels in this round.

## What an agent writes

```json
{ "id": "ae-tour", "tour": {
    "overview": "figs/autoencoder.json",
    "intro": "build",
    "stops": [ { "at": "encoder", "fig": "figs/encoder-calc.json" },
               { "at": "latent",  "fig": "figs/latent.json" } ] } }
```
- `overview`: a spec file or a recipe id. Forms `blocks` and `flow` in this round (they have named parts).
- `intro`: `"still"` (the overview appears whole) or `"build"` (it builds up part by part); default `still`.
- `at`: a part's name (names are unique in a figure) or its 1-based number. `fig`: a spec file or recipe id.
- Look and palette come from the overview and are forced on every stop, so the tour is one piece.
- `ink init --tour --overview <spec|recipe> --stops <name>=<spec|recipe>,... --out figs/<id>.json` writes it.
- `ink build figs/<id>.json --format html|video|slide|page|still`.

## What the kit plays (html and video)

1. Overview, per `intro`. Hold 1.2 s.
2. For each stop: the stop's part gets its follow marker (as pattern follow-one draws it); every other part
   dims to 35 %; the camera scales and moves the CONTENT of the stage (never the paper, frame or corner marks)
   so the part's box grows toward the stage centre over 0.9 s with the kit's ease; in the last 0.4 s the
   overview fades out and the stop's figure fades in underneath. The stop's figure then plays its own timed
   motion from its start. Hold its last frame 1.0 s. Then the reverse move back to the overview, where the
   part is now drawn in its "seen" state (a small tick badge beside its number badge, full strength), and the
   dimming lifts.
3. After the last stop: the whole overview at full strength. Hold 1.5 s.
The camera is a transform on the scene's content layer (the engine already transforms `stage` in
`engine/ink.js`); find the part's box from the form's computed geometry (expose a box per part id from
`blocks` and `flow` if it is not there yet). Text is not re-laid during the move; the checks run on the
overview's rest state and on each stop's figure exactly as they run today, not on in-between camera frames.

## Other formats

- `slide`: overview slide, then per stop one slide of the overview with that part marked and the others
  dimmed, then the stop's figure; a last overview slide. `page`: the same order as sections.
- `still`: the same frames as PNG files `<id>-00.png`, `-01.png`, ... in order.

## Rules and failures (one line each, with a fix, like every other FAIL)

- Unknown `at`: `FAIL <id> | tour: no part named "<x>" in <overview> (parts: a, b, c) | fix: use one of those`.
- More than 4 stops: `fix: 4 stops at most; make a second tour for the rest`.
- A stop's figure fails its own checks: the usual FAIL line of that figure, prefixed with the stop's name.
- A stop that is itself a tour: refused in this round.
- Video length: sum of the parts; over 90 s is a FAIL that asks for fewer stops.

## The card and the chooser

`ink card tour`: 25 lines or fewer: the JSON above, the fields, the two commands, when to use it ("the topic
has parts and one or more of them needs a closer look: an architecture, a pipeline, a cycle"). `ink pick`
prints one extra line when it answers with `blocks` or `flow`: `TOUR: a part needs a closer look? ink card tour`.
Do not edit `plugin/SKILL.md` (I will).

## Proof

- New recipe `autoencoder-tour`: overview recipe `autoencoder`, intro build, two stops: `encoder` -> a new
  small figure that shows one layer as a worked calculation (form `matrix`, variant multiply, pattern
  worked-calc: a 2 x 3 weight matrix times a 3-vector, numbers a learner can do by hand) and `latent` -> a
  figure with the 4 latent numbers (form `vectors` or `table`, your choice of what teaches it best).
- New recipe `dogma-tour`: overview `central-dogma`, intro still, one stop `RNA` -> recipe `codon-lookup`.
- Tests: tour spec validation (each failure above); part boxes exist for every part of blocks and flow
  examples; the camera's end transform puts the part's box centre within 4 px of the stage centre; the
  timeline's total equals the sum of its parts; slide and still orders.
- Build both tours as html and video, plus slide for one. From each video take frames at: overview, mid-zoom,
  stop start, stop end, mid-zoom back, final overview, into `out/tour-review/<id>-<n>.png`. Look at every one:
  nothing cut by the frame at rest, no text over text at rest, the paper and frame never move.
- Suites and builds: all suites; every example, recipe and pair as still and html (counts; golden: report
  only, no record).
- Report: one bold sentence; files; durations; the frame paths; what you could not do; what looks weakest.
