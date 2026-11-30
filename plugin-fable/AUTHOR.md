# Writing a fable film

Read once. Sections 1–2 are the craft, 3–5 the tools, 6–8 help. Past the fixed points in section 1, the design is yours.

## 1. The form

A **film** is one file, `films/<id>.js`, on a 1920 x 1080 stage in the Overprint look: pink and violet ink on warm paper, flat grainy shapes, no outlines.

- A **scene** is one picture that stays put. A **shot** is one thought (1–2 sentences) in a scene. A **beat** is one spoken clause. A **part** is a named piece (`dot:4`, `gap`, `eq:top`).
- **One thing lit per clause.** Each beat lights the one thing its clause is about; the rest is gone or faded. The picture stays and the light walks so the viewer always knows where to look.
- **Voice explains, picture shows.** On screen only names and numbers, never sentences.
- **Cut to a clean stage for each new idea.** When a scene finishes its point, start a new `scene`. Nothing piles up.
- **Motion is the explanation.** A thing arrives by doing what it means: a gap drops, a square grows from its side, cells fly into a pile, a number counts up. Each scene has one move the viewer would rewind for.
- **Big and few.** Poster, not slide: main picture spans most of the frame; a result is one hero number (not a dashboard of read-outs). A clause's subject takes a third of the frame: draw big or lean in (example median lit span: 53–72 %; printed as `scale:`).
- **Every number is computed** in the film file; spoken numbers are built from shown ones.
- **What the voice says happens, the picture does.** ("It clings", "it lets go", "it pushes" happen in that beat.)
- **Real things look like themselves.** Seam on a ball, veins in a leaf, rim on a coin: a stranger names it from the picture alone (§4).

Pace feel (not a quota): ~3 s and ~7 words per beat, 2–3 beats per shot, clean stage ~every 15 s, camera moving ~half the beats, 20–25 shots and 50–60 beats in ~3 minutes.

## 2. Teaching

Viewer leaves able to: (1) explain it in plain words, (2) follow every step with nothing assumed, (3) recognise textbook names and symbols, (4) say where it breaks. Cut scope before adding detail: one question, at most 3 new ideas.

**The brief** (top comment of `films/<id>.js` before any beat):

```
question:  the one question the film answers
hook:      the real fact the answer hangs on (polished side of a ball, gap between cells); open on it and keep it to the end
wrong:     the sensible beginner mistake, and what on screen shows it fail
toy:       the tiny example worked by hand, with its numbers
picture:   the one drawn object they remember tomorrow
chain:     cause link by link as verbs (meets -> slows -> lets go -> pushes), each beside what on screen does it
moments:   per scene, the one move (or large held detail) worth rewinding for
terms:     3 to 5 textbook terms and symbols, each beside its plain word
breaks:    where the idea stops working, shown on the same toy
remember:  the one sentence they keep
```

**The order** ("build it by hand"): concrete case ending on the question → wrong guess tried and seen to fail → toy worked step by step (every middle step shown and said) → rule in one sentence → formula built from what was just done → second test case → where it breaks → rule once more. Never drift the toy: same objects, places and values throughout.

For a process, mechanism, system or grammar rule, the "formula" step is the field's formal picture (labelled diagram, rule notation, named stages in order).

**Series & recall.** Broad topics split into 2–4 connected episodes (`75..300 s` each; `series init` accepts 1–6 questions, 2–4 is the advice) with `fable series init|show|record`, sharing toy data and hero helpers in `series/<slug>-shared.js` via `Fable.film({ series, part, use })`; each episode opens the next question. Terms taught in an earlier episode — or marked `knows >= 2` in an opt-in `--profile` (`fable profile`) — collapse to a 1-beat visual recall instead of re-teaching.

**Four angles, own scene each:** visual (see it), geometric (measure length/area/angle), logical (why it must be so), mathematical (write it).

**Moves that teach:** honour the wrong guess before dropping it · why before result · every middle step · predict then check (`min: 7` on a 1-beat shot holds for a guess) · change one thing and let the picture follow · growth is drawn (more marks, not a bigger numeral).

**Show what you say.** Action clauses move, bend, part, fill or arrive in that beat. Core verbs (`clings`, `pressure`, `charge`) get their own mechanism picture on first use, moving the real way (air along streamlines, fast where fast) — never a decorative pulse or wiggle. **Doubt pass** on plan and sheets: ask the viewer's question ("clings to what?", "which side is rough?") and ensure a frame answers it or cut the word. `fable plan` prints `shown:`, `fable check` tests `saidNotShown`.

**Two names for one thing (term bridge):** (1) build in plain words first ("the gap from the average"); (2) next clause, place `L.term(S, 'deviation', x, y)` once on the thing and name it ("The books call each gap a deviation"); (3) pair plain and book words once later; (4) in the formula scene, show symbol lit + small twin picture above + term below, naming each letter before the piece; (5) separate look-alikes in one clause ("variance is the area; standard deviation is its side"). Tag only drawn things (`fable example spread`).

**Voice (`say`).** Calm friend at a desk ("you"). One clause per beat (3–14 words, ~7 target). Flowing connected sentences across a shot ("so", "but", "because"), never label lists or camera words ("here we see"). Point at the picture; never read it out. Build spoken numbers from shown ones via `words(fmt(v, d))`, never digits. Rest after results (`pause: 0.6`).

## 3. Film API

`Fable.film({ id, name, voice: 'af_heart', shots: [...] })`; optional: `speed`, `seed`, `allow`, `theme: 'night'` (dark paper + cyan; use only when asked), `series`, `part`, `use` (auto-loads `series/<slug>-shared.js` if present plus any listed `use` project scripts before the film).
Shot fields: `id`, `draw(S, c)`, `beats: [...]`; optional: `scene`, `card: true` (<= 5 words), `min` (min seconds), `allow`. A single-beat shot may put beat fields on the shot itself. Unknown fields error.

| beat field | meaning |
|---|---|
| `say` | spoken clause: one voice file, one caption |
| `show` | name or list: parts appear (fade 0.4 s, or their `wipe`) |
| `hide` | name or list: parts fade out and vanish |
| `focus` | name or list: what is lit; omitted = keep last; `null` = all lit |
| `cam` | `'wide'`, `{ on, fit }` or `{ on, z }`; persists until changed |
| `set` | `{ m: 0.87 }`, `{ m: 0.87, over: 2 }` or `{ m: { to: 0.87, over: 2.5, as: 'spring', after: 0.3 } }` |
| `pause` | hold seconds after the clause |
| `allow` | lint rules accepted on this beat |

**Prefix rule.** Key `k` matches `k` and `k:...` (`show: 'dot'` shows `dot:0`..`dot:5`; `focus: 'eq:top'` dims `eq:bottom`). Showing/focusing a parent reveals its children: give delayed children their own top name or list keys individually.

**Parts.** `c.part(name, function (q, S, c) {...}, { wipe: 'right'|'left'|'up'|'down', dur: 0.6, tie })`. Hidden until named in `show` or `focus`; `q` eases 0..1 over `dur` s and stays 1. Visible unlit parts print at 0.3 alpha. `tie` names a subject part (`tie: 'hero'`): the callout lights whenever `focus` lights that subject and is left out of the *lit* count only (max 2 lit); it still counts as one of the 5 visible top-level parts. Call every `c.part` every frame in fixed order (no `if`, no nesting). Unparted ink is fixed ground, always lit. Draw order is print order.

**Camera.** `cam: { on: 'gap', fit: 0.6 }` centres those parts to fill 0.6 of the stage. `{ on: [...], z: 2 }` fixes zoom; `{ on: [x, y], z: 1.4 }` centres a point. Zoom 1..3; moves ease over 1.2 s.

**Numbers that move.** `var m = c.v('m', 0.30)` starts at 0.30; `set` drives it over `over` s (default 1.4) with law `as`: `'ease'` (default), `'linear'`, `'in'`, `'out'`, `'spring'` (overshoots once), `'step'`. `after` delays start in seconds. Shared `over`/`as` beside keys apply to all of them. Always animate via `set`, never `c.t`.

**Scene state.** Visible parts, focus, camera and numbers persist across shots sharing `scene`; a new `scene` resets all state.

| helper | gives |
|---|---|
| `c.since(name)` | seconds since reveal; -1 while hidden |
| `c.now` | scene clock (runs across beats/shots); ONLY for continuous media (`L.flow`, `L.eddies`, `K.wave`) |
| `c.beat`, `c.nb`, `c.bp` | 0-based beat index, beat count, beat progress 0..1 |
| `c.p`, `c.t`, `c.dur` | shot progress 0..1, seconds in shot, shot duration |
| `c.dim(alpha, fn)` | draws `fn` at `alpha` (words inside still count as lit: give faded names their own unlit part) |
| `c.carry(fromBox, toBox, q?)` | `{ dx, dy, k, e, x, y, w, h, cx, cy, transform }`: ease-out glide of a persistent object from its prior shot box (`q` defaults to first 1.2 s) |
| `Fable.filmEase(t)` | cubic ease in-out clamped 0..1 |
| `Fable.kit.fmt(v, d)` | `v` with `d` decimals and true minus sign |
| `Fable.kit.words(text)` | shown number as spoken words (`'−1.22'` -> "minus one point two two", `'1,000,000'` -> "one million"; split dotted codes with `.split('.').map(words).join(' dot ')`) |
| `S.measure(text, { role: 'num'\|'label', size })` | `{ w, h }` before drawing |

**Timing.** Pre-voice estimate is **2.9 words/s** (+ 0.5 s base + `pause`, tracking Kokoro voice); voiced beat = voice + 0.3 s + `pause`. Shot adds 0.6 s hold and lasts at least `min` (default 2.5 s).

**Example**: card and one scene of three shots.

```js
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;
  var H = [3, 5, 6, 2, 4], MEAN = H.reduce(function (a, b) { return a + b; }, 0) / H.length;
  var U = 80, BASE = 840, W = 160, STEP = 240, X0 = 960 - (H.length * STEP - (STEP - W)) / 2;
  function bx(k) { return X0 + k * STEP; }

  function stacks(S, c) {
    var L = F.look, y = BASE - c.v('lv', Math.max.apply(null, H)) * U;
    c.part('level', function () {
      L.line(S, X0 - 40, y, bx(H.length - 1) + W + 40, y, { color: 'a1', w: 'data' });
    }, { wipe: 'right', dur: 0.9 });
    H.forEach(function (h, k) {
      c.part('bar:' + k, function (q) { L.block(S, bx(k), BASE - h * U * q, W, h * U * q, { color: 'a2', seed: 'b' + k }); }, { dur: 0.6 + 0.15 * k });
    });
    c.part('mean:num', function () { L.num(S, fmt(MEAN, 0), bx(H.length - 1) + W + 80, y, { size: 200, color: 'a1', anchor: 'start' }); });
    c.part('term', function () { L.term(S, 'mean', 960, 180); });
  }

  F.film({ id: 'mean', name: 'What is the mean?', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'What does the mean of some numbers tell you?', draw: function (S) { F.look.card(S, ['What is', 'the mean?']); } },
    { id: 'stacks', scene: 'stacks', draw: stacks, beats: [
      { say: 'Start with five stacks of blocks.', show: 'bar', focus: 'bar', cam: 'wide' },
      { say: 'The tallest stack is ' + words(fmt(Math.max.apply(null, H), 0)) + ' high.', focus: 'bar:2', cam: { on: 'bar:2', z: 1.5 } } ] },
    { id: 'level', scene: 'stacks', draw: stacks, beats: [
      { say: 'Lay a line across its top.', show: 'level', focus: ['bar', 'level'], cam: 'wide' },
      { say: 'Lower it until what sticks out fills the gaps.', set: { lv: MEAN, over: 1.6 }, focus: 'level' } ] },
    { id: 'mean', scene: 'stacks', draw: stacks, beats: [
      { say: 'It stops at ' + words(fmt(MEAN, 0)) + '.', show: 'mean:num', focus: ['level', 'mean:num'] },
      { say: 'The books call that level the mean.', show: 'term', focus: ['level', 'term'], pause: 0.8 } ] }
  ] });
})();
```

## 4. Drawing kit (`var L = Fable.look;` inside each draw function)

Every call takes `S` first and returns `{ x, y, w, h, cx, cy, r, b }`: lay out from returned boxes, never guesses. Angles in degrees (0 = right, + = CCW). Points are `[[x, y], ...]`.

| call | use; key options |
|---|---|
| `L.card(S, lines, { size })` | chapter card: 1–3 lines, 1–3 short words, centred |
| `L.num(S, text, x, y, { size: 220, anchor, maxW })` | hero number; `y` = figure centre |
| `L.label(S, text, x, y, { size: 44, anchor, caps })` | name; CAPITALS unless `caps: false` (symbols, units, lower-case) |
| `L.term(S, text, x, y, { size: 56 })` | textbook term: caps word on pink bar; terms only (§2) |
| `L.tag(S, text, x, y)` | short lower-case pointer word |
| `L.chip(S, text, cx, cy, { color: 'a1', tone, screen, size: 68, w, h, caps })` | named plate (~370 x 170 px default); low `tone` = clean steady ink wash on its true box (`screen: 'dot'` for dots). 4–5 fit a frame |
| `L.row(S, items, cx, cy, { size: 110, maxW: 1680, color })` | headless chip row; returns `[{ text, box, draw({ color, tone, dx, dy }) }]` |
| `L.table(S, { cols, rows, x, y \| cx, cy, colW, rowH, index, header, size: 48, align, pad, maxW: 1680, fmt, seed })` | headless data table (draws nothing); returns `{ box, cols, rows, headerBox, indexBox, row(r), col(c), cell(r, c), drawHeader(o), draw(o) }` (`r = -1` header, `c = -1` index). `draw(o)` takes `kind: 'plain'\|'key'\|'wash'\|'ghost'\|'missing'\|'band'`, `dx, dy, color, tone, text, rule` (`true\|false\|'top'\|'both'`), `align, seed`. It prints as a page of a book: open header in small caps between a two-plate top rule and a thin rule, hairlines between rows, a firm rule under the last; numbers line up on the decimal point (`decimal: false` = flush right). `key` = pale wash tag with a sharp bar of its ink (`color: 'a1'\|'a2'` = the group); `wash` = one soft band along the row; `missing` = muted `NaN` inside four crop marks; `ghost` = dashed slot; `band` = the old solid header plate, only when asked. Row/col/table `draw` also take `each(r, c) -> false \| { opts }`; `table.draw` takes `header: false, skip: [r, ...]`. Cut-plate rules never trip `textOnLine`/`textNearLine`; cells <= 3 words are free from `tooManyWords` (max 30 lit word cells) |
| `L.link(S, boxA, boxB, { color, bend })` | arrow edge to edge between two boxes |
| `L.eq(S, tex, x, y, { size: 72 })` | bold KaTeX centred on `(x, y)` |
| `L.eqRow(S, [tex, ...], cx, cy, { size, gap })` | headless `[{ tex, box, draw() }]`; leading `^`/`_` attaches to prior term |
| `L.block(S, x, y, w, h, { color: 'a2', tone, screen, seed })` | filled rect from top-left; `tone < 1` = clean steady ink wash (zero H.264 shimmer). Halftones opt-in via `screen: 'dot'\|'line'` or `{ kind, pitch }` on `block`/`poly`/`chip`/`cells`/`letter`/`shade` |
| `L.unit(S, x, y, s, { color })` | unit square for counting |
| `L.cells(S, x, y, cols, rows, s, { gap, color, tone, fill(c, r) })` | grid of squares (`fill` -> `null`, `{ color, tone }` or `false`); returns box + `cell(c, r)`, `pitch` |
| `L.whole(S, x, y, size, counts, { colors })` | 10 x 10 whole block filled row-wise (`[66, 24, 10]`) |
| `L.poly(S, pts, { color: 'a2', tone, seed })` | filled polygon |
| `L.disc(S, x, y, r, { color, hollow, tone })` | data point; `r` 16–22 reads well |
| `L.letter(S, ch, x, y, { size: 160, color, tone })` | letter tile centred on `(x, y)` |
| `L.line(S, x1, y1, x2, y2, { color, w, dash })` | `w`: `'data'`, `'thin'`, `'guide'` (dashed) or px |
| `L.path(S, pts, { color, w, closed, fill, cap, wobble })` | curve or outline; `fill` = role or `{ color, tone }`; `cap: 'butt', wobble: 0` for clean seam joins |
| `L.arrow(S, x1, y1, x2, y2, { color, bend, w })` | pointer; `bend: 0.15` bows down going right, up going left (`-0.15` opposite) |
| `L.arc(S, cx, cy, r, a0, a1, { color, w, dash })` | circular arc |
| `L.angle(S, cx, cy, a0, a1, { r: 90, color: 'a1', right, label })` | filled angle wedge (`right: true` = square corner) |
| `L.gap(S, x, y1, y2, { color: 'a1', label, side })` | vertical measured gap with ticks |
| `L.dim(S, x1, y1, x2, y2, text, { side: 1, off: 46, size: 56 })` | measured span (`side: 1` = left of 1→2, above L→R; `-1` opposite) |
| `L.brace(S, x1, y1, x2, y2, { side: 1, depth: 28, label, size })` | brace over span with optional label |
| `L.mark(S, boxOrCircle, { pad })`, `L.under(S, box)` | pink highlight plate / bar; draw before subject |
| `L.axes(S, box, { x: { dom, ticks, label, fmt }, y: {...} })` | quiet axes (<= 4 ticks/axis; number line <= 11; `measure: true` draws nothing); use `sx, sy` |
| `L.snap(v)`, `L.union(a, b, ...)` | snap to 40 px grid; union of boxes |

Pure `Fable.geo` helpers: `move(pts, dx, dy)`, `turn(pts, cx, cy, deg)`, `scale(pts, cx, cy, k)`, `tween(A, B, q)`, `centroid(pts)`, `regular(n, cx, cy, r, deg0)`, `along(x1, y1, x2, y2, t)`, `box(x, y, w, h)`. Fix `seed` on moving shapes.
Curve: `Fable.geo.fn(f, x0, x1, n)` -> `[[x, y], ...]` in data units; map via `ax.sx`, `ax.sy` before `L.path`.
3D camera: `Fable.geo.cam3d({ yaw, pitch, roll, cx: 960, cy: 540, k: 1, persp: 0 })` -> `{ rot(p, axis, deg), turn(p), project(p) -> [sx, sy, depth], splitDepth(pts, { at: 0, closed }) -> { front, back } }`. **Depth occlusion recipe** (inks overprint; only paper hides): draw the ring whole, knock the body out with `fill: 'paper'` then its ink, then draw `front` runs inside `L.within(S, bodyOutline, fn)` with `wobble: 0, cap: 'butt'`.

**Real things.** Draw the hero once in its own function (`P` units) and reuse it everywhere at every scale:

| call | use |
|---|---|
| `L.figure(S, name, { x, y, k, turn }, fn(P))` | hero in local units `(0, 0)` placed by pose (`P(pts)`, `P.len(v)`, `P.pose({...})`); grain stays locked; labels go beside via `textOnFigure` |
| `L.within(S, pts, fn)` | clips everything inside to `pts` (seams, veins, window) |
| `L.along(S, pts, { pitch, mark: 'tick', len, w, shift })` | repeated marks along path (`'tick'\|'slant'\|'dash'\|'dot'`, `shift` px animates chains/belts) |
| `L.texture(S, pts, kind, { color: 'paper', gap, w, size, n, angle, grade: 0, light: 135, seed })` | engraved surface marks fixed to the figure, fine and even: `'grain'` (flowing lines; `knots: 1` = wood), `'hatch'` (parallel lines; `cross: true`), `'stipple'` (even fine dots), `'weave'` (cloth; `folds: n`), `'contour'` (lines that follow the outline inward: a membrane, a shell; `n: 99` fills the form), `'rays'` (ticks to the middle: `n, from, to`), `'scuff'` (short creases). `grade: 0..1` lets the light model the form: marks swell on the dark side and die out towards the light |
| `L.shade(S, pts, { light: 135, depth: 0.16, kind: 'flat'\|'lines' })` | shaded side printed in the other ink (plum): `'flat'` = a hard cut-paper edge, `'lines'` = engraved lines that follow the form (quieter) |
| `L.shine(S, pts, { light: 135, kind: 'glint'\|'rim', size, at })` | paper cut-out highlight (one slim sliver, or a hairline at the rim); ONLY for glossy, wet or metal surfaces (NEVER matte stone, wood, cloth or cells: use `L.texture`) |
| `L.lens(S, { at: [x, y], r: 36, to: [X, Y], R: 250 }, fn(Z))` | magnifier window (`Z(pts)`, `Z.pose`, `via: Z` on `L.flow`) |

Color `'paper'` knocks out under-ink; drop fine marks when small (`if (P.k > 1)`).

**Ink.** Roles: `a1` pink, `a2` violet, `ink`, `soft`, `faint`, `paper`, `hi`. Words always print violet. Keep one meaning per ink all film; draw pink first so overlap prints plum.

**Sizes.** Effective size (`size * zoom`) >= 40 px; labels 44–64, formulas 110–140, hero numbers 200–320.

**Plots stay open paper.** Fill objects or amounts (bars, gaps, squares), never the ground under a curve or backdrops. Keep names 1/4 height clear of curves and axes (faded ones too).

## 5. Motion basics

| move | how | says |
|---|---|---|
| reveal | `show` part (`q` 0→1 or `wipe`) | "here is a new thing" |
| light walk / lean / back | `focus` alone; `focus` + `cam: { on, fit \| z >= 1.3 }`; `cam: 'wide'` | "this piece" / "closer" / "whole again" |
| change / ride / step | `set` (`as: 'spring'`, `'linear'` >= 2 s, `K.sim` + `K.steps`, `K.trail`) | "watch this" / "all cases" / "step by step" |
| carry across cut / fly | `c.carry(fromBox, toBox, q?)`; `K.tweenBox` / `geo.tween` / `along` | "same object, new framing" / "rearranged" |
| path / cause→effect / medium | `K.onCurve`; second key `after: 0.3`; `L.flow(S, K.streams(...), { t: c.now })` | "goes this way" / "causes that" / "flows" |
| hold / cut | `pause` or `min`; new `scene` | "let that land" / "clean stage" |

Three habits: (1) **One cause per beat** (extras computed or `after`-delayed); (2) **Hold + trace** (mover large and lit, settles before beat ends); (3) **Check every moving shot** with `fable strip <id> --moving`.

Motion maps (`var K = Fable.kit`, pure):
- `K.steps(v, n)` -> `{ i, u, done }` (use `as: 'linear'`).
- `K.sim(start, next, count)` -> `[s0, ..., s_count]`, computed once at top.
- `K.onCurve(pts, u, evenLen?)` -> `{ x, y, tx, ty, nx, ny, ang, s, len }`.
- `K.hop(a, b, u, height)` -> `{ x, y, vx, vy, ang, squash, air }` (lands at `u = 0.8`).
- `K.tweenBox(a, b, u, lift)` -> `{ x, y, w, h, cx, cy, r, b, u, air }` (`lift` = px or `[lx, ly]`): arc-lifted box glide for flying table rows, patches or cards.
- `K.trail(map, uMax, samples)` -> `[[x, y], ...]` for `L.path`.
- `K.field({ wind, body: { x, y, r, skin, leave: [a, b] }, swirl, source })`, `K.streams(field, K.rake(x1, y1, x2, y2, n), { n: 240, box })`, `L.flow(..., { t: c.now, w: 6, dash: 0.22, every: 0.9, dots, speed })`, `L.eddies(..., { t: c.now, n: 4, r: [10, 44], life: 2.4, spin })`, `K.wave(pts, { amp, len, t: c.now, speed, from, rough })`.

Opt-in `adv` (`ADV.md`): puts effort into hero anatomy, real medium physics, and cause scale; plots stay plain.

## 6. Scene ideas

- **Card**: `{ id: 'title', card: true, say, draw: function (S) { F.look.card(S, ['Same', 'average']); } }` (open & close).
- **Number line / plot / square growth / pool & share / riding dot / side by side**; **Formula twins** (`L.eqRow` 110–140 px, camera still, symbol = picture above + `L.term` below).
- **Stages / sequence**: `L.chip` + `L.link`, or `L.row` across the frame (`w:0`, `w:1`; do not lean on a single wide-row tile).
- **Data table**: lay out `L.table` once outside parts; make rows parts; highlight with `wash`/`key`, fly rows with `K.tweenBox` leaving a `ghost` slot; choreograph every move (no canned animations).
- **Rearranging proof** (`L.poly` + `tween`) and **The break** (same toy pushed past its limit).

## 7. Engine facts

- Hiding the focused part leaves nothing lit: set new `focus` (or `null`) on that beat.
- Hidden parts never run: compute layout (`L.eqRow`, `L.table`, `S.measure`, `L.axes(..., { measure: true })`) outside parts.
- `L.axes` text stays lit if unparted: put axes in their own part and hide when zooming in (counts toward 5 visible).
- Zooming past faded neighbours or edge text cuts them: hide them or broaden `on: ['dot:4', 'line']`. (Pale `L.chip` boxes report true smaller bounds in v3, so zooms sit closer.)
- `c.since` replays on hide/show: drive staggers from `c.v`. Pick toy numbers without rounding drift (e.g. 1.22^2 -> 1.48).

## 8. Tool output

**`fable plan <id> [--table|--brief] [--profile <learner.json>]`**: text lint at **2.9 words/s** estimate; `shown:` flags action beats with no `show`/`hide`/`set`. `--profile` prints recall hints (never read unless passed).
**`fable check <id>`**: prints only failing/warning beats + `check: N ok, N allow, N fail, N warn` + sheet paths.

| FAIL (must fix) | means |
|---|---|
| `smallText` | text < 40 px effective |
| `cutText`, `offStage` | cut by frame, or lit text outside safe margin |
| `textOverlap`, `textOnLine`, `textNearLine`, `lowContrast` | text collision; line/curve/stream through text or within 1/4 height (aimed pointer ok); unreadable on fill |
| `textOnFigure` | label/formula on `L.figure`/`L.within`/`L.lens` (place beside + `L.link`) |
| `tooManyWords` | > 6 words lit (card 5); numbers, math, and `L.table` cells <= 3 words are free (fails past 30 lit word cells; >= 4 words = prose) |
| `crowded` | > 5 top-level visible or > 2 lit (a `tie` part is left out of the lit count only, it still counts as visible; unparted ink is left out of both) |
| `sayDigit` | digit inside `say` |

Ink under `0.05` alpha is not linted. When `set` moves a number, voice-independent 5-point mid-beat checks sample `1/6..5/6` of that number's motion (`(mid-beat, set <key> NN%)`): `textOverlap` fails for two different parts' solid texts (`>= 50%` alpha; exempt: same part, clone on source, cross-fade, or both gone at settle); `textOnLine`/`textOnFigure` fail mid-beat only if the text stays at settle and hits at `>= 2` different samples of the 5 (counted per text, not per word: 1 sample = passing through; these samples do not test `cutText`, `offStage` or `textNearLine`); `offStage`/`textOnFigure` also check 25/50/75% of the beat.

| WARN (judge against sheet) | means |
|---|---|
| `offCentre`, `tooSmall` | centred light-walk frames at `cam.z === 1` are exempt; > 4 framing hints fold into the `scale:` summary line |
| `edgeSliver`, `stackedParts`, `saidNotShown` | clipped faded shape; stacked text parts; action word with unchanged picture |
| `noFocus`, `noLean`, `focusMissing`, `camMissing` | 3+ lit; busy scene with no zoom >= 1.3; missing part key |
| `sayLength`, `manyNew`, `manyDrivers`, `filmSize`, `allowMany` | > 16 words; 3+ new parts; > 3 `set` keys; far from `14..28` shots, `35..70` beats, **`75..300 s`** per episode (`fable series` for bigger topics); > 3 allowed beats |

**Sheets & strips**: judge on `sheet-N.png`; use `fable still <id> <shot>.<beat> [--p 0.5]` for one frame; inspect motion once via `fable strip <id> --moving` (`strip-moving.png`, one warm Chrome), `fable strip <id> a,b.2,c` (`strip-multi.png`), or `fable strip <id> <shot>[.<beat>] [--n 5]`.
