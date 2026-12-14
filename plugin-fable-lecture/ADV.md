# Opt-in craft: real things, and figures the reader turns

Read this page only when the lecture (a) draws a real physical object or mechanism, or (b) uses a rotatable 3D figure. Lectures that stay with plots, arrays, tables and flat constructions skip it. Everything in `AUTHOR.md` holds; both crafts below are earned, never decoration, and each is used in the one or two places where it carries the answer.

## Part A. A real thing, drawn as itself

Use it when the answer is how a thing works: an organ, a cell, a machine, a material, a moving medium. The page's main effort then goes into that one **hero** and its mechanism.

1. **The thing as it really is.** Close and detailed enough that the reader sees the exact feature the answer hangs on (a valve leaflet, a pore, a worn half against a polished half).
2. **The cause at the scale where it lives.** If the reason sits in a hair-thick layer, go there: a frame at that scale, or an `L.lens`.
3. **One thing, followed.** The same hero function serves every frame: whole in its world, close in its medium, magnified at the cause. It never looks like a different object.

Add to the brief:

```
anatomy:  5 to 8 true parts and surfaces of the hero; star the ones the answer hangs on
medium:   what moves round or through it; where fast, slow, smooth, churned; what it leaves behind
scales:   wide (in its world) · close (in its medium) · micro (where the cause lives)
doubts:   for each causal link, the sharp reader's question ("clings to what?") and the frame that answers it
```

A starred part never shown large, or a doubt without a frame, is a hole.

**Built in layers, drawn once** (cut paper in two inks, back to front):

| layer | call | note |
|---|---|---|
| the body | `L.path(S, P(outline), { fill: 'a2', stroke: false })` | one flat plate, the true silhouette |
| its parts | `L.within(S, body, fn)` with `L.path`, `L.along`, `L.poly` | printed in the other ink, clipped at the body edge (seam, veins, hinge) |
| its surface | `L.texture(S, pts, 'grain'\|'hatch'\|'stipple'\|'weave'\|'contour'\|'rays'\|'scuff', o)` | engraved marks, fine and even. Matte and pale (stone, wood, a cell): a wash body (`fill: { color, tone: 0.2..0.4 }`) with marks in the same ink. Dense or glossy (leather, steel, a leaf): a flat plate with marks in `'paper'` |
| its form | `grade` on the texture, or `L.shade(S, pts, { light: 135, kind: 'flat'\|'lines' })` | one light for the whole lecture; `grade: 0.6..1` makes the marks carry the light |
| its gloss | `L.shine(S, pts, { kind: 'glint'\|'rim' })` | ONLY on glossy, wet or metal surfaces. Never on matte stone, wood, cloth or cells |

```js
function pebble(S, X, pose) {                                 /* called in every frame the pebble is in */
  const L = X.L, G = X.G;
  return L.figure(S, 'pebble', pose, (P) => {                 /* pose = { x, y, k, turn }; P maps local units */
    const body = P(G.ellipse(0, 0, 100, 70, 48)), worn = P(G.ellipse(30, 10, 60, 45, 32));
    L.path(S, body, { fill: { color: 'a2', tone: 0.2 }, stroke: false });               /* matte: a pale wash body */
    L.texture(S, body, 'stipple', { color: 'a2', grade: 0.7 });                         /* grit, denser on the dark side */
    L.within(S, body, () => {
      L.path(S, P([[-100, 20], [-20, -10], [100, -30]]), { color: 'paper', w: P.len(5) });   /* a vein of quartz */
      if (P.k > 1) L.texture(S, worn, 'scuff', { color: 'a2' });                        /* fine wear only when large */
    });
  });
}
```

- **A detail earns its place** when the answer needs it or a reader would miss it; draw it properly (counted, spaced, the right way round) and leave out the rest. Drop fine marks when small (`if (P.k > 1)`).
- **Turn, do not redraw.** `turn` in the pose spins it; `P.pose` hangs moving parts (a lid, a limb, a leaflet).
- **Names beside, never on.** A label on `L.figure`, `L.within` or `L.lens` fails `textOnFigure`: put it on clear paper and give the part itself the card: `S.part('valve', fn, { tip: 'Mitral valve|open|Blood pushes the two leaflets apart.' })`.
- **Scale jumps:** `L.lens(S, { at: [x, y], r: 36, to: [X, Y], R: 250 }, (Z) => …)` opens a magnifier on the cause (`Z(pts)`, `Z.len(v)`). Two lenses on two spots of one hero teach a contrast in a glance.
- **Motion on a page is the reader's hand.** Nothing animates by itself. A mechanism moves through frames (closed → opening → open, one per step) or under one knob: the knob sets the cause (`pressure`), and `live` rebuilds the pose and the medium from that number. For flow, `L.flow(S, X.K.streams(field, X.K.rake(x1, y1, x2, y2, n)), { t: st.phase })` with `phase` a state value the knob drives; streaks lengthen where the flow is fast, and it lets go where it truly lets go. True, or absent: never a pulse or a glow standing in for a change.
- **Plots stay plain.** Grain, shade and texture belong to the hero only. A plot, table or formula in the same lecture is lines on open paper.

## Part B. A figure the reader turns

**The test.** Name the one viewpoint where the claim becomes visible. If a single still from there teaches it, draw that still with `cam3d` math and stop. Make it turnable only when the reader must see the claim hold, or fail, from a second viewpoint to believe it.

- Yes: two arrows and the plane that holds them; a drop onto a plane (projection, least squares); a cloud that is flat from one side; a surface with a valley or a saddle; a bridge frame when rows become axes (`AUTHOR.md` §2).
- No: bars with depth; anything about two numbers; anything that reads in one flat view.

**Set-up.** On the figure: `cam3d: { yaw: -36, pitch: 24, k: 1, cx: 560, cy: 380, persp: 900, presets: [...] }`. The reader drags to orbit (yaw free, pitch held to ±80°), the arrow keys turn ±10°, `R` returns home; the preset pills sit in the `.bk-cam-bar` under the figure. `draw(S, st, X)` runs again on every orbit frame with a fresh `X.cam`.

```js
draw: (S, st, X) => {
  const L = X.L, cam = X.cam, U = 132;                                    /* world units -> figure units */
  const Pj = (v) => cam.project([v[0] * U, v[1] * U, v[2] * U]);          /* -> [sx, sy, depth]; larger depth = nearer */
  const O = Pj([0, 0, 0]);
  AXES.forEach((ax, k) => S.part('axes axis:' + ax.id, () => {
    const runs = cam.splitDepth([ax.neg, ax.tip].map(v => v.map(c => c * U)), { at: 0 });
    runs.back.forEach(r => r.length > 1 && L.path(S, r, { w: 3, dash: [8, 8], wobble: 0, cap: 'butt', seed: 'ab' + k }));   /* behind: dashed */
    runs.front.forEach(r => r.length > 1 && L.path(S, r, { w: 4, wobble: 0, seed: 'af' + k }));                             /* in front: solid */
    const lp = Pj(ax.tip.map(c => c * 1.24)); L.label(S, ax.id, lp[0], lp[1], { size: 30, caps: false });                   /* label past the tip */
  }, { tip: 'Axis ' + ax.id + '|one of the three axes|' + ax.role }));
  S.part('plane', () => L.poly(S, QUAD.map(q => Pj(inPlane(q)).slice(0, 2)), { color: 'a1', tone: 0.16, seed: 'pl' }), { tip: PLANE_TIP });
  S.part('arrows arrow-u', () => { const T = Pj(D.u); L.arrow(S, O[0], O[1], T[0], T[1], { w: 8, head: 30, seed: 'au' }); }, { sym: 'u' });
}
```

- **Signs.** World `+x` right, `+y` up, `+z` toward the reader. `+yaw` swings the right side away; `+pitch` looks down from above. Compute every 3D point in the data script (and check it in `verify()`); the figure only projects.
- **Depth in two inks.** Inks overprint; only paper hides. Draw far to near: sort marks by their mean `depth` before drawing. The part of a line behind a sheet is dashed (`splitDepth`), a sheet is a pale wash (`tone` about 0.16), and a pink arrow under a violet sheet prints plum, which reads as "behind". To hide a line behind a solid body: draw the ring whole, knock the body out with `fill: 'paper'` then its ink, then draw the `front` runs inside `L.within(S, bodyOutline, fn)` with `wobble: 0, cap: 'butt'`.
- **The "Face plane" preset** is the view that looks straight down the plane's normal, where lengths and the angle are true. Compute it in the data script: with unit normal `n = normalize(u × v)`, flipped if needed so that `n[1] >= 0`, `pitch = asin(n[1])` and `yaw = atan2(-n[0], n[2])`, both in degrees. Pass them as `{ label: 'Face plane', yaw: D.faceYaw, pitch: D.facePitch }` and let `verify()` assert that both arrows keep their true length in that view. A preset whose label is `Reset` is drawn quiet.
- **Presets are the argument.** 2–4 named views (`3/4 view`, `Face plane`, `Top`, `Reset`), each one a view the text reads: "press *Face plane*: the two arrows now show their true angle, 14.1°". The home view must already teach; never open on an ambiguous angle.
- **Fast redraws.** A drag redraws the whole figure each frame: keep one pass under 15 ms. Plain SVG text (`L.label`) for every label that moves with the camera, including symbols (`'ỹ'`, a separate `'~'`), never `L.eq`; a few dozen marks, not hundreds; no texture, no shade, no `L.within` on moving geometry; fixed seeds.
- **Labels clear at every preset.** Put each axis label past its tip (about `1.24 ×` the axis length) and each arrow label beyond its head, pushed away from the neighbouring arrow. Make the axes long enough that their tips and labels stand outside the spanned plane in every preset: check the home view, `Face plane` and `Top` on `sheet-interactive.png`, since a label that is clear in one view often lands on the plane in another.
- **Honesty.** If the figure shows three of six axes, say so on the stage (one small muted label: "three of the six axes") and in the step. Say when a length or an angle is computed from all the numbers and then drawn. Nothing rotates by itself; the wheel scrolls the page.
- **One hover card per meaning.** Axes, plane, wedge, arrows and the dashed walk each get `sym` or `tip`; cards pause during a drag and return on release.

## The finish line

On the sheets: (1) would a stranger name the hero and point to the part the answer hangs on? (2) does every causal link happen on the real thing, in a frame or under a knob? (3) does each 3D preset show something the text reads, with every label on clear paper? (4) do plots stay plain and `check` end at `0 fail`? All yes: stop.
