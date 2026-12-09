# Real things: the object as it is, in real motion, down to the cause

The craft guide for every film whose answer is how a real thing works: an object, body, organism, machine, material or
moving medium. It is the default for such a topic and needs no keyword; asking for `adv` only makes sure this page is
read. Films on maths, statistics, data or code, and every `mode: 'quick'` film, skip it. Everything in `AUTHOR.md`
holds, including its baseline: every film draws a real thing as itself and shows each action the voice names. This
page is not that baseline plus one nicer drawing: the film's main effort goes into its hero and mechanism:

1. **The thing as it really is.** Close and detailed enough that the viewer sees the exact feature the answer hangs on
   (stitched seam, polished half vs worn half, valve, pore).
2. **The motion as it really goes.** The thing moves as it moves; the medium (air, water, blood, current, crowd) flows
   along its true paths, fast where fast, letting go where it lets go.
3. **The cause at the scale where it lives.** If the reason sits in a hair-thick layer, go there and show it act.
4. **One thing, followed.** The same hero function goes through the scenes: whole in the world, close in its medium,
   magnified at the cause, never looking like a different object.

You are the director. Nothing here is a quota. Spend effort where understanding demands it. A film that meets a real
thing in one scene only gives it one true, close drawing there; its plots, tables and formulas stay plain.

## 1. Before the beat sheet: run the scene in your head

Add these lines to the brief. They separate a film that names a mechanism from one that shows it.

```
anatomy:  5 to 8 true parts and surfaces of the hero; star the ones the answer hangs on
medium:   what moves round or through it; where fast, slow, smooth, churned; where it lets go; what it leaves behind
scales:   wide (in its world) · close (in its medium) · micro (where the cause lives)
doubts:   for each link of `chain`, the sharp viewer's question ("clings to what?", "why does a tilted wake push?")
          and the scene that answers it
```

If a line is hard to write, work out the physics, biology or mechanics in plain words before drawing. Any starred part
never shown large, or any doubt without a scene, leaves a hole.

## 2. The hero: built in layers, drawn once

A figure is cut paper in two inks, built back to front:

| layer | call | note |
|---|---|---|
| the body | `L.path(S, P(outline), { fill: 'a1', stroke: false })` | one flat plate, the true silhouette |
| its parts | `L.within(S, body, ...)` with `L.path`, `L.along`, `L.poly` | printed in the other ink, clipped at the body edge (seam, veins, hinge) |
| its surface | `L.texture(S, pts, 'grain'\|'hatch'\|'stipple'\|'weave'\|'contour'\|'rays'\|'scuff', o)` | engraved marks, fine and even, never scattered. Matte and pale (wood, stone, a cell): a wash body (`fill: { color, tone: 0.2..0.4 }`) with marks in the same ink. Dense or glossy (cloth, leather, steel, a leaf): a flat plate with marks in `'paper'` |
| its form | `grade` on the texture, or `L.shade`; `L.shine` ONLY if glossy, wet or metal | one light for the film (`light: 135`); `grade: 0.6..1` makes the marks carry the light (a ball: `'contour'`, `n: 99, grade: 1`); NEVER use `L.shine` on matte stone, wood, cloth or cells |

```js
function pebble(S, pose) {                                   /* called in every scene the pebble is in */
  var L = Fable.look, G = Fable.geo;
  return L.figure(S, 'pebble', pose, function (P) {
    var body = P(G.ellipse(0, 0, 100, 70, 48)), worn = P(G.ellipse(30, 10, 60, 45, 32));
    L.path(S, body, { fill: { color: 'a2', tone: 0.2 }, stroke: false });                       /* matte: a pale wash body */
    L.texture(S, body, 'stipple', { color: 'a2', grade: 0.7 });                                 /* grit, denser on the dark side */
    L.texture(S, body, 'hatch', { color: 'a2', angle: 38, grade: 1, cross: true });             /* the faces turned from the light */
    L.within(S, body, function () {
      L.path(S, P([[-100, 20], [-20, -10], [100, -30]]), { color: 'paper', w: P.len(5) });      /* a vein of quartz */
      if (P.k > 1) L.texture(S, worn, 'scuff', { color: 'a2' });                                /* fine wear only when large */
    });
    /* matte stone: no L.shine; add L.shine(..., { kind: 'glint'|'rim' }) only on glossy, wet or metal surfaces */
  });
}
```

- **A detail earns its place** when the answer needs it or a viewer would miss it; draw it properly (counted, spaced,
  right way round) and leave out the rest.
- **Detail follows size.** Drop fine marks when small (`if (P.k > 1)`). Keep marks few and large.
- **Turn, do not redraw.** `turn` in pose spins it; `P.pose` hangs parts (`limb`, `wheel`, `lid`). Crowds call one
  figure function along a row with pose variations.
- **3D & depth occlusion.** `Fable.geo.cam3d({ yaw, pitch, roll, cx, cy, k, persp })` returns `rot`, `turn`,
  `project -> [sx, sy, depth]` (signs: `AUTHOR.md` §4), and `splitDepth(pts, { at: 0, closed }) -> { front, back }`. Overprint recipe (inks
  overprint; only paper hides): draw the full ring, knock the occluding body out with `fill: 'paper'` then its ink,
  then draw `front` runs inside `L.within(S, body, fn)` with `wobble: 0, cap: 'butt'`.

## 3. Real motion: the medium is drawn, and it moves

When the answer involves flow, pressure, transport or mixing, the medium is a character on the scene clock (`c.now`):

```js
var f = K.field({ wind: [380, 0], body: { x: 760, y: 540, r: 150, skin: 22, leave: [84, 84 + 40 * c.v('held', 0)] } });
c.part('water:flow', function () { L.flow(S, K.streams(f, K.rake(-200, 250, -200, 830, 12), { n: 420 }), { t: c.now }); });
c.part('water:wake', function () { L.eddies(S, f.bodies[0].trail.slice(0, 28), { t: c.now, n: 5, r: [16, 56] }); });
```

- **Cause is a number, medium follows.** `set` one cause (`held`) and build the field from it in `draw`.
- **True, or absent.** Streaks lengthen where fast; wakes form where flow lets go; churned layers use `K.wave` + `L.eddies`.
- **Thing moves too.** Put pose on `K.onCurve` at a `set` number, `turn` for spin, and leave a trail.
- **Force is last.** Show the medium acting first; only then draw the push arrow. Keep names off streams (`L.link`).

## 4. One thing through the scenes

- **Wide, close, micro.** Show hero whole, cut close for medium, open `L.lens` on the cause (`Z.pose`, `via: Z`).
- **Compare by the same view.** Two lenses on two spots of one hero teach the contrast in a glance.
- **Match across cuts.** Same function, light and orientation, or a visible turn. Use `c.carry(fromBox, toBox, q?)` to
  glide a persistent hero cleanly across cuts instead of teleporting, and `tie` on `c.part` for callouts tied to a hero.
- **Bring it home.** End on the hero whole again, doing what the question asked about.

## 5. If the tool is not there, build it (and harvest generic helpers)

The kit has no wing, gear train, synapse or pendulum. Write missing helpers at the top of `films/<id>.js` and use them:

- Pure function of scene numbers and `c.now` (no `Math.random`, no wall clock, fixed `seed` on grain), using kit calls
  (`L.path`, `L.poly`, `L.along`, `L.flow`, inside `L.figure`) with real maths (`K.sim`, linkage solver, ray trace).
- **Harvest generic primitives only:** if a helper is truly domain-free (geometry, projection, layout, motion, solver —
  NEVER a domain template or silhouette like a wing, bat or cell, protecting creative variability), tag it
  `/* @harvest <name>: <one-line generic contract> */` right above its declaration and run `fable harvest <id>` (stages
  into `atelier/harvest/` + `queue.md` for human review after 2+ unrelated domains; never edit `kit/`).
- **Field notes:** when you hit kit, lint, doc or motion friction invisible in the MP4, log one deduplicated line with
  `fable note --kind <kit|lint|doc|motion|build> --ref <rule|api> --at <film:shot.beat> --text "<observation & fix>"`.

## 6. What does not change

| Do not | Do |
|---|---|
| Put grain, tone or fill on a plot, or filled ground under a curve | A plot is lines on open paper; plots, diagrams, tables and formulas stay plain in every film |
| Add scenery, a backdrop or a second hero | One hero in a scene, on clean paper, half the frame or more |
| Put a name on the hero or in the flow | Clear paper beside it, tied with `L.link` |
| Show a proxy motion (pulse, glow, wiggle) | Real motion, or a still picture with an honest clause |
| Let detail crowd the frame | Cut to the detail or open an `L.lens`, then return |
| Fight an invisible kit fault round after round | Inspect once with `fable strip <id> --moving`; log kit faults via `fable note` |

## The finish line

Check sheets and `strip-moving.png` honestly: (1) would a stranger name the hero and point to the key part? (2) does
every verb in `chain` happen on screen on the real thing? (3) does every `doubts` line have an answering scene? (4) do
medium and hero move truthfully? (5) are plots plain and `check` at `0 fail`? All yes: stop.
