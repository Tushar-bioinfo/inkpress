# adv: the real thing, in real motion, down to the cause

Read this only when the user asks for `adv`. Everything in `AUTHOR.md` still holds, and so does its baseline: every
film already draws a real thing as itself and shows each action the voice names. `adv` is not that baseline plus
one nicer drawing.

In `adv` the film's main effort goes into its hero and its mechanism:

1. **The thing as it really is.** Close enough, and detailed enough, that the viewer sees the very feature the
   answer hangs on: the stitched seam, the polished half and the worn one, the valve, the pore.
2. **The motion as it really goes.** The thing moves the way it moves; the medium around it (air, water, blood, a
   current, a crowd) flows along its true paths, fast where it is fast, and lets go where it lets go.
3. **The cause at the scale where it lives.** If the reason is in a layer a hair thick, the film goes there and
   shows that layer doing it.
4. **One thing, followed.** The same hero, drawn by the same function, goes through the scenes: whole, in the
   world; close, in its medium; magnified, at the cause. The viewer never wonders if it is still the same thing.

You are the director. Nothing here is a quota. Decide what this topic needs to be understood, and spend the effort
there.

## 1. Before the beat sheet: run the scene in your head

Add these lines to the brief. They are the difference between a film that names a mechanism and one that shows it.

```
anatomy:  the 5 to 8 true parts and surfaces of the hero; star the ones the answer hangs on
medium:   what moves round or through it; where it is fast, slow, smooth, churned; where it lets go; what it
          leaves behind
scales:   wide (the thing in its world) · close (the thing in its medium) · micro (where the cause lives)
doubts:   for each link of `chain`, the question a sharp viewer asks ("clings to what?", "what holds it there?",
          "why does a tilted wake push the ball?") and the scene that answers it
```

If a line is hard to write, the film is not ready: you would be animating a sentence you do not yet understand.
Work the physics, the biology or the mechanics out first, in plain words, then draw it. A starred part that is
never large on screen, or a doubt with no scene, is the thing the viewer will complain about.

## 2. The hero: built in layers, drawn once

A figure is cut paper in two inks, built back to front:

| layer | call | note |
|---|---|---|
| the body | `L.path(S, P(outline), { fill: 'a1', stroke: false })` | one flat plate, the true silhouette |
| its parts | `L.within(S, body, ...)` with `L.path`, `L.along`, `L.poly` | printed in the other ink, cut at the edge of the body: a seam, veins, a hinge, a stripe |
| its surface | `L.texture` | only where the surface matters to the answer; rough and smooth must look different |
| its form | `L.shade`, then `L.shine` | one light for the whole film (`light: 135`); shade last but one, shine last |

```js
function pebble(S, pose) {                                   /* called in every scene the pebble is in */
  var L = Fable.look, G = Fable.geo;
  return L.figure(S, 'pebble', pose, function (P) {
    var body = P(G.ellipse(0, 0, 100, 70, 48)), worn = P(G.ellipse(30, 10, 60, 45, 32));
    L.path(S, body, { fill: 'a2', stroke: false });
    L.within(S, body, function () {
      L.path(S, P([[-100, 20], [-20, -10], [100, -30]]), { color: 'paper', w: P.len(5) });      /* a vein of quartz */
      if (P.k > 1) L.texture(S, worn, 'stipple', { n: 40, size: P.len(2), color: 'paper' });    /* fine marks only when large */
    });
    L.shade(S, body, { light: 135, color: 'a1' });
    L.shine(S, body, { light: 135, size: 0.14 });
  });
}
```

- **A detail earns its place** when the answer needs it, or when the viewer would miss it (a ball with no stitches
  is a disc). Then draw it properly: counted, spaced, the right way round. Leave out the rest.
- **Detail follows size.** The hero close up carries everything; the same function drawn small drops its finest
  marks (`P.k`). Few, large marks: a fine noise shimmers on video.
- **Turn it, do not redraw it.** `turn` in the pose spins it; `P.pose` hangs a part on a part (a limb, a wheel, a
  lid), so the thing can work as it really works.
- **People, animals, machines, tissue** are figures too: a body plate, parts on poses, a surface. A crowd is one
  figure function called along a row with small changes of pose.

## 3. Real motion: the medium is drawn, and it moves

Whenever the answer is about something that flows, presses, carries or mixes, the medium is a character: give it a
part of its own and let it run on the scene clock.

```js
var f = K.field({ wind: [380, 0], body: { x: 760, y: 540, r: 150, skin: 22, leave: [84, 84 + 40 * c.v('held', 0)] } });
c.part('water:flow', function () { L.flow(S, K.streams(f, K.rake(-200, 250, -200, 830, 12), { n: 420 }), { t: c.now }); });
c.part('water:wake', function () { L.eddies(S, f.bodies[0].trail.slice(0, 28), { t: c.now, n: 5, r: [16, 56] }); });
```

- **The cause is a number, the medium follows.** `set` the one number the clause is about (`held`) and build the
  field from it in the draw function: the stream lines, the wake and the eddies all move because of it, and the
  viewer sees the cause act.
- **True, or absent.** A streak is long where the flow is fast. A wake is where the flow let go. A layer that is
  churned is drawn churning (`K.wave` with `rough`, `L.eddies`). If you do not know how the medium really goes
  there, find out; do not decorate with arrows.
- **The thing moves too.** Put its pose on a path (`K.onCurve` at a `set` number, `turn` for its spin) and leave a
  trail. A hero that is carried, pushed or bent is shown being carried, pushed or bent.
- **The force is last.** First the medium is seen doing the thing that makes the force; only then the one arrow
  that names the push.
- Names keep clear of the stream lines as of any line (`textOnLine`): leave a strip of paper for them and tie them
  in with `L.link`.

## 4. One thing through the scenes

- **Wide, close, micro.** Establish the hero whole. Cut close for the medium. For the cause, open an `L.lens` on
  the exact spot: the hero stays in frame, the window shows the layer. Draw the window's content with the same
  function and the same field (`Z.pose`, `via: Z`), so it is the real picture, magnified, not a new cartoon.
- **Compare by the same view.** Two lenses on two spots of one thing (the side that holds, the side that lets go)
  teach the difference in a glance.
- **Match across cuts.** Same function, same light, same way round, or a visible turn between them. When the view
  changes (from the side, from above), say so and keep one feature in sight to steer by.
- **Bring it home.** End on the hero whole again, doing the thing the question asked about, now understood.

## 5. If the tool is not there, build it

The kit has no wing, no gear train, no synapse, no pendulum. It never will have everything. In `adv` that is
your call to make, not a reason to draw less: write the helper at the top of the film file and use it.

- It is a pure function of the scene's numbers and `c.now`: no `Math.random`, no clock, a fixed `seed` on anything
  that has grain. The same frame must come out the same whenever it is drawn.
- It draws with kit calls (`L.path`, `L.poly`, `L.along`, `L.flow`, inside `L.figure`), so the checks still see the
  lines and the figures.
- Its maths is real: integrate the motion (`K.sim`), solve the linkage, trace the ray. Compute, never eyeball.
- Name it in the report in one line, so it can be moved into the kit. Do not edit files under `kit/`.

## 6. What does not change

| Do not | Do |
|---|---|
| Put grain, tone or a fill on a plot, or a filled ground under a curve, to make it look rich | A plot is lines on paper. `adv` changes nothing about plots, diagrams and formulas |
| Add scenery, a backdrop or a second hero | One hero in a scene, on clean paper, half the frame or more |
| Put a name on the hero or in the flow | Clear paper beside it, tied with `L.link` |
| Show a motion that is only a sign for the motion (a pulse, a glow, a wiggle) | The real motion, or a still picture and an honest clause |
| Let detail crowd the frame | Richness in time: cut to the detail (or open a lens), then come back |
| Fight a fault the checks cannot see, round after round | Look once on a strip; a fault inside a kit-drawn piece: report it |

## The finish line

Look at the sheets and the strips as the viewer, and answer honestly:

- Would a stranger name the hero from the picture, and point to the part the answer hangs on?
- For every verb in `chain`: on which frame does it happen, and is it the real thing doing it?
- For every line of `doubts`: which scene answers it?
- Does the medium move the way it really moves, and does the hero?
- Is every plot plain, and does no check fail?

A "no" is the next edit. All "yes": stop.
