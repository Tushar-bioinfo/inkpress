# Writing a fable film

Read once. Sections 1 and 2 are the craft, 3 to 5 the tools, 6 to 8 help. Past the few fixed points in
section 1, the design is yours.

## 1. The form

A **film** is one file, `films/<id>.js`, drawn on a 1920 x 1080 stage, in the Overprint look: pink and violet ink on
warm paper, flat grainy shapes, no outlines.

- A **scene** is one picture that stays put. A **shot** is one thought (a sentence or two) inside a scene. A **beat**
  is one spoken clause. A **part** is a named piece of the picture (`dot:4`, `gap`, `eq:top`).
- **One thing lit per clause.** Each beat lights the one thing its clause is about; the rest is gone or faded. The
  picture stays and the light walks. This is the whole style: the viewer always knows where to look.
- **The voice explains, the picture shows.** On screen only names and numbers, never sentences.
- **Cut to a clean stage for each new idea.** When a scene has had its say, the next shot starts a new scene.
  Nothing piles up.
- **Motion is the explanation.** A thing arrives by doing what it means: a gap drops, a square grows out of its
  side, cells fly into a pile, a number counts up. Each scene has one move the viewer would rewind for, and the rest
  of the scene serves it.
- **Big and few.** The stage is a poster, not a slide. The main picture spans most of the frame, a result is one
  hero number (not a table of read-outs), and a thing worth a clause is worth a third of the frame: draw it big or
  lean on it. In the example films the lit thing spans 53 to 72 % of the frame at the median; `fable check` prints
  yours as `scale:`.
- **Every number is computed** in the film file, and the spoken number is built from the shown one.
- **What the voice says happens, the picture does.** "It clings", "it lets go", "it pushes": each of these is seen
  happening, in that beat (section 2, "Show what you say").
- **A real thing is drawn as itself.** A ball has its seam and its stitches, a leaf its veins, a coin its rim: a
  stranger names it from the picture alone (section 4, "Real things").

Pace of the example films (a feel to aim for, not a quota): about 3 seconds and 7 words per
beat, 2 to 3 beats per shot, a clean stage about every 15 seconds, the camera moving on about half the beats,
20 to 25 shots and 50 to 60 beats in about 3 minutes.

## 2. Teaching

The viewer should leave able to (1) say what the thing does in their own words, (2) follow every step with nothing
assumed, (3) open a textbook and recognise each piece by its name and symbol, (4) say where it breaks. Cut scope
before adding detail: one question, at most three new ideas.

**The brief.** Write it as the top comment of the film file before any beat:

```
question:  the one question the film answers
hook:      the real thing or fact the whole answer hangs on (the polished half of the ball, the gap between two
           nerve cells). Find it before anything else: open on it, name it, keep it in the picture to the end
wrong:     the sensible wrong guess a beginner makes, and what on screen shows it fail
toy:       the tiny example worked by hand, with its numbers
picture:   the one drawn object they remember tomorrow
chain:     the cause, link by link, as verbs (meets -> slows -> lets go -> pushes); beside each verb, what on
           screen does it. A link with nothing beside it is a hole: the viewer will ask about exactly that
moments:   for each scene, the one move (or one large, held detail) the viewer would rewind for
terms:     3 to 5 textbook terms and symbols the viewer must leave with, each beside its plain word
breaks:    where the idea stops working, shown on the same toy
remember:  the one sentence they keep
```

**The order** ("build it by hand"): a concrete case that ends on the question → the wrong guess, tried for real and
seen to fail → the toy worked by hand, every middle step shown and said → the rule in one sentence → the formula,
built from what was just done → a second case to test it → where it breaks → the rule sentence once more. The toy
never drifts: same objects, same places, same values in every scene.

Not every topic has a formula. For a process, a mechanism, a system, an argument or a rule of language the
"formula" step is the field's own formal picture: the labelled diagram, the rule in its notation, the named stages
in order. The rest of the order holds.

**Four angles, each with its own scene:** visual (see it happen), geometric (measure it: a length, an area, an
angle), logical (why it must be so), mathematical (write it). A film that has all four leaves no hole.

**Moves that teach**
- Honour the wrong guess: state it, try it, name what failed.
- Why before result: the cause or the need first, then the outcome.
- Every middle step: never jump from input to output.
- Predict, then check: ask for a guess before the reveal that matters and hold the picture still (`min: 7` on a
  one-beat shot gives a long hold).
- Change one thing: move one number and let the picture follow.
- Growth is drawn: a count that grows shows more marks, not a bigger numeral.

**Show what you say.** If it can be shown, show it: that is what builds the right intuition.
- A clause that names an action gets that action on screen in its beat: something moves, bends, parts, fills or
  arrives. A lit arc and an arrow while the voice says "the air clings" teaches a word, not a mechanism.
- A word the film leans on (clings, holds, pressure, charge) gets its own picture the first time it is said: what
  clings, to what, and what that does. If you cannot draw it, you do not know it yet: find out, then draw it.
- The thing that moves is the real thing, moving the real way: the air goes round the ball along its true paths,
  fast where it is fast. A motion that is only a sign for the motion (a pulse, a wiggle, a glow) explains nothing.
- **The doubt pass**, before the scenes are drawn and again on the sheets: read each clause as the viewer and write
  the question they would ask ("clings to what?", "why does that push it?", "which side is the rough one?"). Each
  question needs a frame that answers it. If none does, add the beat, or cut the word.
`fable plan` counts the beats that name an action and change nothing (`shown:`); `fable check` tests them on the
drawn frames (`saidNotShown`).

**Two names for one thing (the term bridge).** Plain words build the intuition; the book's words let the viewer
carry it to a textbook, a paper or a lecture. Do both, in this order:
1. Build the thing in plain words first ("the gap from the average").
2. In the next clause hand over the book word, once, on the thing itself: `L.term(S, 'deviation', x, y)` draws the
   term tag, and the voice says "The books call each of these gaps a deviation." One tag per term.
3. Later, say the two names side by side at least once ("the gap: the deviation"), so they fuse.
4. In the formula scene every symbol shows three things together: the symbol lit, a small copy of the picture it
   stands for above it, and its term under it. Say what each letter is ("x is one score, and mu is the mean")
   before naming the piece. Symbol = picture = word.
5. Where two terms are easy to swap, tell them apart in one clause ("the variance is the area; the standard
   deviation is its side").
Tag only what the film has drawn. `fable example spread` is a film built this way.

**Voice (`say`).** A calm friend at a desk, talking to one person: "you". One clause per beat, about 7 words, 3 to
14. Connected talk: the clauses of a shot read as one or two flowing sentences ("so", "but", "because"), never a
list of labels. Point at the picture; do not read it out. No hype, no road map, no camera words ("here we see").
Numbers are spoken as words, never digits: build them from the shown string with `words(fmt(v, d))`. Rest the eye
after a result (`pause: 0.6`).

## 3. Film API

`Fable.film({ id, name, voice: 'af_heart', shots: [...] })`; optional film fields `speed`, `seed`, `allow`, and
`theme: 'night'` (dark paper, cyan in place of violet; the film code is the same, so use it only when asked).
Shot fields: `id`, `draw(S, c)`, `beats: [...]`; optional `scene`, `card: true` (a card of 5 words at most), `min`
(least seconds), `allow`. A shot without `beats` may carry one beat's fields itself. An unknown field is an error.

| beat field | meaning |
|---|---|
| `say` | the spoken clause: one voice file, one caption |
| `show` | a name or list: those parts appear (fade 0.4 s, or their wipe) |
| `hide` | a name or list: those parts fade out and are gone |
| `focus` | a name or list: what is lit. Left out = keep the last. `null` = all lit |
| `cam` | `'wide'`, `{ on, fit }` or `{ on, z }`; stays until changed |
| `set` | `{ m: 0.87 }`, `{ m: 0.87, over: 2 }` or `{ m: { to: 0.87, over: 2.5, as: 'spring', after: 0.3 } }` |
| `pause` | seconds of hold after the clause |
| `allow` | lint rules accepted for this beat |

**Prefix rule.** Key `k` means part `k` and every part `k:...`. `show: 'dot'` shows `dot:0` to `dot:5`; `focus: 'eq:top'`
leaves `eq:bottom` faded. Showing or focusing a parent also shows its hidden children: a piece that must come later
gets its own top name, or you list keys one by one.

**Parts.** `c.part(name, function (q, S, c) {...}, { wipe: 'right'|'left'|'up'|'down', dur: 0.6 })`. Hidden until a
beat names it in `show` or `focus`; then `q` eases 0 to 1 over `dur` s and stays 1 for the rest of the scene: use `q`
for the part's own motion. Visible but not lit = drawn at 0.3. Call every `c.part` every frame, in the same order,
no `if` around it, never a part inside a part. Ink drawn outside any part is always visible and always lit: good
for a scene's fixed ground. Draw order is print order.

**Camera.** `cam: { on: 'gap', fit: 0.6 }` brings the box of those parts to the centre and makes it fill 0.6 of the
stage. `{ on: [...], z: 2 }` = same centre, fixed zoom; `{ on: [x, y], z: 1.4 }` centres a point. Zoom 1 to 3; moves
ease over 1.2 s.

**Numbers that move.** `var m = c.v('m', 0.30)` reads a scene number that starts at 0.30. A beat's `set` moves it to
a new value over `over` seconds (default 1.4). Draw with it: the line tilts, the dot rides, the cells fly. `as` says
how it moves in time: `'ease'` (default: slow, fast, slow), `'linear'` (even speed: a counter, a sweep),
`'in'` (speeds up), `'out'` (brakes), `'spring'` (passes the target once and settles), `'step'` (jumps). `after`
delays the start, in seconds, so an effect follows its cause. `as` beside the names is shared by all of them, like
`over`. Time every motion this way, never from `c.t`: only `set` follows the voice.

**Scene state.** Visible parts, focus, camera and numbers carry across the shots of one scene. A cut (a new `scene`)
resets all of it; a scene that comes back starts fresh.

| helper | gives |
|---|---|
| `c.since(name)` | seconds since that part appeared; -1 while hidden |
| `c.now` | seconds on the scene's own clock; it runs on through every beat and shot of the scene. Only for a medium that never stops (air, water, a crowd): pass it as `t` to `L.flow`, `L.eddies`, `K.wave` |
| `c.beat`, `c.nb`, `c.bp` | beat index (0-based), beats in the shot, progress 0..1 inside the beat |
| `c.p`, `c.t`, `c.dur` | shot progress 0..1, seconds into the shot, shot length |
| `c.dim(alpha, fn)` | draws `fn` at that alpha (a cross-fade, a faint route). Words inside it still count as lit: to fade names, give them their own part and leave it out of `focus` |
| `Fable.filmEase(t)` | cubic ease in-out, clamped to 0..1 |
| `Fable.kit.fmt(v, d)` | `v` with `d` decimals and a true minus sign: every number on screen |
| `Fable.kit.words(text)` | a shown number as spoken words: `'−1.22'` gives "minus one point two two", `'1,000,000'` gives "one million". An address or a code: speak each piece, `'45.12.8.19'.split('.').map(words).join(' dot ')` |
| `S.measure(text, { role: 'num' or 'label', size })` | `{ w, h }` before drawing |

**Timing.** A beat lasts its voice + 0.3 s + `pause`. A shot adds a 0.6 s hold and lasts at least `min` (default 2.5).

**Example**: a card and one scene of three shots.

```js
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;   // fmt = as shown, words = the same number as spoken
  var H = [3, 5, 6, 2, 4], MEAN = H.reduce(function (a, b) { return a + b; }, 0) / H.length;    // computed, never typed
  var U = 80, BASE = 840, W = 160, STEP = 240, X0 = 960 - (H.length * STEP - (STEP - W)) / 2;
  function bx(k) { return X0 + k * STEP; }

  function stacks(S, c) {
    var L = F.look, y = BASE - c.v('lv', Math.max.apply(null, H)) * U;   // the level line's height, eased by `set`
    c.part('level', function () {                                         // pink first: violet bars print over it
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

Every call takes the stage `S` first and returns the box it drew, `{ x, y, w, h, cx, cy, r, b }`: place the next
thing by that box, never by a guessed width. Angles are in degrees, 0 = right, positive = counter-clockwise on
screen. Points are `[[x, y], ...]`.

| call | use; the options that matter |
|---|---|
| `L.card(S, lines, { size })` | chapter card: 1 to 3 lines of 1 to 3 short words, centred; it sizes itself to fit |
| `L.num(S, text, x, y, { size: 220, anchor, maxW })` | hero number; `y` = centre of the figures |
| `L.label(S, text, x, y, { size: 44, anchor, caps })` | a name. It prints in CAPITALS unless `caps: false`: pass that for a symbol, a unit or a lower-case word (`w`, `x = 3`, `ms`) |
| `L.term(S, text, x, y, { size: 56 })` | a textbook term: caps word on a pink bar, centred. Only for terms (section 2) |
| `L.tag(S, text, x, y)` | one short lower-case pointer word |
| `L.chip(S, text, cx, cy, { color: 'a1', tone, size: 68, w, h, caps })` | a named box (a stage, a place, an actor): word on a plate, centred, about 370 x 170 px by default (wider for a long word). CAPITALS unless `caps: false`. A low `tone` gives a pale dotted plate with the word on a clean window ("not yet", "less"). Four or five fit a frame; with more, show the ones talking and cut |
| `L.row(S, items, cx, cy, { size: 110, maxW: 1680, color })` | a row of chips sized to fill the frame: the words of a sentence, stages in order, a queue. Draws nothing; returns `[{ text, box, draw({ color, tone, dx, dy }) }]`, one per item, so each can be its own part and can move (`dx`, `dy`) |
| `L.link(S, boxA, boxB, { color, bend })` | an arrow from one box to another, edge to edge |
| `L.eq(S, tex, x, y, { size: 72 })` | bold KaTeX centred on (x, y) |
| `L.eqRow(S, [tex, ...], cx, cy, { size, gap })` | draws nothing; returns `[{ tex, box, draw() }]`, one per term, so each term can be its own part; a term starting `^` or `_` hangs on the one before |
| `L.block(S, x, y, w, h, { color: 'a2', tone, seed })` | filled area from its top-left; `tone` 0..1 = pale ink for "less" or "not yet". A pale tone prints as coarse dots: put no small word on it (use `L.chip`) |
| `L.unit(S, x, y, s, { color })` | one unit square, for counting |
| `L.cells(S, x, y, cols, rows, s, { gap, color, tone, fill(c, r) })` | a grid of squares; `fill` returns `null` (default), `{ color, tone }` or `false` (no cell); returns its box plus `cell(c, r)` and `pitch` |
| `L.whole(S, x, y, size, counts, { colors })` | 10 x 10 block = one whole, filled row by row (`[66, 24, 10]`) |
| `L.poly(S, pts, { color: 'a2', tone, seed })` | any filled shape: a triangle, a wedge, a region |
| `L.disc(S, x, y, r, { color, hollow, tone })` | a data point; r 16 to 22 reads well |
| `L.letter(S, ch, x, y, { size: 160, color, tone })` | a letter tile centred on (x, y) |
| `L.line(S, x1, y1, x2, y2, { color, w, dash })` | `w`: `'data'`, `'thin'`, `'guide'` (dashed read-across) or px |
| `L.path(S, pts, { color, w, closed, fill })` | curve or outline; `fill` = a role or `{ color, tone }` |
| `L.arrow(S, x1, y1, x2, y2, { color, bend, w })` | pointer, straight by default; `bend: 0.15` bows it down when it points right and up when it points left; `-0.15` the other way |
| `L.arc(S, cx, cy, r, a0, a1, { color, w, dash })` | part of a circle |
| `L.angle(S, cx, cy, a0, a1, { r: 90, color: 'a1', right, label })` | a filled angle wedge; `right: true` draws the square corner |
| `L.gap(S, x, y1, y2, { color: 'a1', label, side })` | a vertical measured gap with end ticks |
| `L.dim(S, x1, y1, x2, y2, text, { side: 1, off: 46, size: 56 })` | a measured length in any direction, with ticks and its number. `side: 1` = on your left going from point 1 to point 2 (above a line drawn left to right); `-1` = the other side. Same for `L.brace` |
| `L.brace(S, x1, y1, x2, y2, { side: 1, depth: 28, label, size })` | a brace over a span, with an optional name |
| `L.mark(S, boxOrCircle, { pad })` | "look here": a pink plate; draw it before its subject |
| `L.under(S, box)` | a pink bar under a hero number; draw it before the number |
| `L.axes(S, box, { x: { dom: [0, 6], ticks: [0, 3, 6], label, fmt }, y: {...} })` | quiet axes (`ticks` = a list of values, at most 4 per axis); returns `{ sx, sy, box }`: place data only with these. No `y` = a number line (up to 11 ticks). `measure: true` draws nothing and returns the same |
| `L.snap(v)`, `L.union(a, b, ...)` | snap to the 40 px grid; one box around boxes |

Shape moves, pure (they return new points, nothing is drawn): `Fable.geo.move(pts, dx, dy)`, `turn(pts, cx, cy,
deg)`, `scale(pts, cx, cy, k)`, `tween(A, B, q)` (unequal point counts are matched for you), `centroid(pts)`, `regular(n, cx, cy,
r, deg0)`, `along(x1, y1, x2, y2, t)`, `box(x, y, w, h)`. A shape that moves needs a fixed `seed`, or its grain
flickers.

A curve: `Fable.geo.fn(f, x0, x1, n)` calls `f(x)` (it returns y) at `n` steps and gives `[[x, y], ...]` in data
units. Map them through the axes before drawing:
`L.path(S, Fable.geo.fn(f, 0, 6, 60).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; }), { color: 'a2' })`.

**Real things.** When the topic has a real object, it is the hero: draw it so a stranger would name it, once, as a
function, and call that function in every scene it is in, at every size. Ten lines do it: the outline, the two or
three parts that make it itself, its surface where that matters to the answer.

| call | use |
|---|---|
| `L.figure(S, name, { x, y, k, turn }, function (P) {...})` | one real thing, drawn in its own units (centre 0, 0) and placed by a pose. `P(pts)` maps points, `P.len(v)` a width, `P.pose({...})` a part of it. Its grain stays fixed while it moves, turns and changes size. Names go beside it (`textOnFigure`); a mark of its own (a stamp, a number on a shirt) is drawn inside the function |
| `L.within(S, pts, function () {...})` | everything drawn inside is cut to the outline `pts`: a seam that ends at the edge of the ball, veins in a leaf, the view through a window |
| `L.along(S, pts, { pitch, mark: 'tick', len, w, shift })` | one small mark again and again along a path: stitches, rungs, teeth, sleepers, cilia. `mark`: `'tick'`, `'slant'`, `'dash'`, `'dot'`; `shift` (px) runs them along it (a belt, a chain) |
| `L.texture(S, pts, kind, { n, size, angle, gap, color: 'paper' })` | what a surface is like to the touch, fixed to it: `'scuff'` (worn, scratched), `'stipple'` (pores, sand), `'grain'` (wood, muscle, hair), `'hatch'` (cloth, layers). Few, large marks |
| `L.shade(S, pts, { light: 135, depth: 0.16 })`, `L.shine(S, pts, { light: 135, kind: 'glint' })` | the side away from the light, printed in the other ink (plum); light caught by a smooth surface, cut out in paper (`'rim'` = a bright edge). Rough = texture, smooth = shine: the two then look different to the touch |
| `L.lens(S, { at: [x, y], r: 36, to: [X, Y], R: 250 }, function (Z) {...})` | a magnifier: the thing stays whole while a round window shows one spot `R / r` times larger. `Z` carries stage points into the window: `Z(pts)`, `Z.pose({...})`, `via: Z` on `L.flow` |

Colour `'paper'` on a fill or a line cuts it out of the ink under it. Drop the finest marks when the thing is small
(`if (P.k > 1)`): detail that cannot be read is noise.

**Ink.** Colours are role names: `a1` pink, `a2` violet, `ink`, `soft`, `faint`, `paper`, `hi`. Words always print
violet. Give the two inks one meaning each and keep it for the whole film (for example pink = the thing being
judged or the first try, violet = the result). Pink prints first: where pink and violet share space, draw the pink
part first so the overlap prints plum.

**Sizes that read.** Text 40+ px as seen (size x zoom) is the floor; names 44 to 64, formulas 110 to 140, hero
numbers 200 to 320.

**A plot is lines on paper.** Fill a thing or an amount (a gap, a square, a bar), never the ground under a curve
or a backdrop: a large filled plate shimmers on video. A name or a formula keeps a clear gap (a quarter of
its height) from the curve and both axis lines, faded ones too: use the empty region, or its own scene.

## 5. Motion basics

| move | how | says |
|---|---|---|
| reveal | `show` a part; its `q` runs 0 to 1 (`wipe`, or draw it growing) | "here is a new thing" |
| light walk | a new `focus`, camera still | "now this piece" |
| lean | `focus` + `cam: { on, fit }` or `z` 1.3+ | "look closer" |
| back | `cam: 'wide'` | "now the whole again" |
| change | `set` a scene number; the drawing follows. `as: 'spring'` for a thing that just changed | "watch what this does" |
| ride | `set` over 2 s or more, `as: 'linear'`, on a dot, a line, a reader | "all the cases in one sweep" |
| along a path | `K.onCurve` at a `set` number: a ball on a curve, a car on a road | "it goes this way" |
| step by step | `K.sim` for the states, `K.steps` for the counter, `K.hop` or `tween` between two states, `K.trail` behind | "this happens, then this" |
| cause, then effect | two numbers in one `set`, the second with `after: 0.3` | "this makes that happen" |
| count up | a number drawn as `fmt(V * q, d)` | "it adds up to this" |
| a medium flows | `L.flow` along the stream lines of a `K.field`, at `t: c.now` | "this is how it really goes round" |
| fly | cells or shapes tween from where they were to where they go (`Fable.geo.tween`, `along`) | "the same stuff, rearranged" |
| hold | `pause`, or `min` on the shot | "let that land" |
| cut | the next shot names another `scene` | "new idea, clean stage" |

When a picture comes back in a later scene, draw it where and how it was, so the eye knows it. Stagger a group's
arrival inside one part with `q` and `Fable.filmEase`. Three habits, in every film:
- **One cause in a beat.** The clause names one change. Anything else that moves is computed from it or follows it
  with `after`; what does not depend on it holds still. Things that carry meaning move; nothing else does.
- **A motion ends in a hold and leaves a trace.** The mover is lit and large. It stops before its clause ends
  (`pause`), and a trail, marks or the new number stay, so it can be read after it stops.
- **Look at each moving shot once** on `fable strip`: a sheet shows only where a motion ends.

Motion maps (`var K = Fable.kit`) draw nothing: a scene number goes in, a place comes out.

| map | gives |
|---|---|
| `K.steps(v, n)` | a number 0..n read as a step counter: `{ i, u, done }` = the step it is in, 0..1 inside it, whole steps finished. Move `v` with `as: 'linear'` |
| `K.sim(start, next, count)` | a process with memory (descent, a queue), worked out once at the top of the file: `[s0, ..., s_count]` with `s[k + 1] = next(s[k], k)`. A frame looks up states `i` and `i + 1` |
| `K.onCurve(pts, u)` | riding a path: `{ x, y, tx, ty, nx, ny, ang, s, len }` at `u` = 0..1 along the points (for `Fable.geo.fn` points: along x); a third argument `true` makes `u` the share of the length (even speed). `nx, ny` is the unit normal on the upper side: a ball of radius `r` rests at `x + nx * r, y + ny * r`. `s` is the length travelled (a wheel has turned `s / r` radians) |
| `K.hop(a, b, u, height)` | one thrown hop from point `a` to point `b`: `{ x, y, vx, vy, ang, squash, air }`. It flies until `u` = 0.8, then lands. Draw the mover `1 + squash` long along `ang` and `1 - squash` across (negative = pressed flat): `L.path(S, G.turn(G.ellipse(x, y, r * (1 + q), r * (1 - q)), x, y, h.ang), { fill: 'a1', w: 0, closed: true, seed: 'ball' })` with `G = Fable.geo` |
| `K.trail(map, uMax, samples)` | where the mover has been: the points `map(u)` for `u` from 0 to `uMax` (24 samples a unit of `u`), ready for `L.path` |

A medium (air, water, blood, heat, a current, a crowd) is never still, so it runs on the scene clock, not on `set`:

| call | gives |
|---|---|
| `K.field({ wind: [vx, vy], body: { x, y, r, skin, leave: [a, b] }, swirl, source })` | the velocity of the medium at every point, px per second. A `body` is a round thing the wind goes round; `skin` (px) slows the medium at its surface; `leave` = degrees round from the front where the flow lets go of each side (`a` counter-clockwise on screen, `b` clockwise): behind them lies a slow wake, bent to the side that let go first. `f.bodies[0]` has `sa`, `sb` (those two points) and `trail` (the middle line of the wake). A function `(x, y) -> [vx, vy]` is a field too |
| `K.streams(field, K.rake(x1, y1, x2, y2, n), { n: 240, box })` | the true paths of the medium from `n` start points on a segment. They never cross. Keep the rake inside the picture band, so a strip of clear paper is left for the names |
| `L.flow(S, lines, { t: c.now, w: 6, dash: 0.22, every: 0.9, dots, speed })` | draws the lines faint and whole, with bright streaks riding them at the medium's speed: long where it is fast, short where it is slow. `dots: true` = discs (cells, cars, charges). Hand-drawn lines need `speed` (px per second) |
| `L.eddies(S, path, { t: c.now, n: 4, r: [10, 44], life: 2.4, spin })` | curls born at the start of a path that drift along it, grow and unwind: a wake, smoke, two liquids mixing |
| `K.wave(pts, { amp, len, t: c.now, speed, from, rough })` | the path with a travelling wave on it: a ripple, a shaken rope, a churned layer, a flag |

A change to the medium is still a `set` (the number that says how far round it holds on); only its ceaseless
running uses `c.now`. Look at every scene with a medium on `fable strip`.

Opt-in: when the user asks for `adv`, read `ADV.md` first. It turns the hero and its mechanism into the film's main
effort: the real thing in close detail, in real motion, down to the cause. Plots and formulas stay as drawn here.

## 6. Scene ideas (starting points; invent your own)

- **Card.** `{ id: 'title', card: true, say: '<the question, spoken>', draw: function (S) { Fable.look.card(S, ['Same', 'average']); } }`.
  First shot; the last shot is a card that names the thing.
- **Number line with dots**, a mark for the centre, gaps as bars: for anything about spread, error, distance.
- **Plot with one point leaned on**: axes, dots, a line; lean on one dot, its gap drops, a name for it, back wide.
- **Gap grows into a shape**: a length becomes a square on that length (`L.cells`), so "squared" is seen.
- **Pool and share**: cells fly out of their places into one pile, a total counts up, the pile splits evenly.
- **Curve with a riding dot**: the dot rides at `c.v('m')` with read-across guides to the axes; ride wide, axes in frame.
- **Side by side**: two cases that differ in one thing, each with its number under it.
- **Formula walk with twins**: own scene; `L.eqRow` at 110 to 140 px, each symbol a part; the light walks one symbol
  per clause while its small picture shows above and its `L.term` under (section 2). Camera still.
- **Stages of a process**: `L.chip` boxes joined by `L.link` arrows, each stage its own part; the light walks stage
  by stage while a token (a disc, a letter tile) travels along. Lean on one stage to open it up in its own scene.
- **Sentence or sequence of tiles**: `L.row` across the frame, each tile its own part under one prefix (`w:0`, `w:1`);
  the light walks tile by tile, a tile changes ink when its job changes, tiles slide (`dx`) when the order changes.
  For language, code, a sequence of bases, a queue. A lit tile in a wide row is small: that is fine, do not lean.
- **Rearranging proof**: the same shapes (`L.poly`) fly to new places (`Fable.geo.tween`, `turn`, `move`); nothing
  is added or removed, so the areas must match.
- **The break**: the toy again, one value pushed far; the picture visibly goes wrong.

## 7. Engine facts that cost a round

- Hiding the part that is in `focus` leaves nothing lit: set a new `focus` (or `focus: null`) in that beat.
- A hidden part's function never runs: compute layout outside parts (`L.eqRow`, `S.measure`, `L.axes` with
  `measure: true`), not from a box made inside another part.
- Tick labels and axis names drawn by `L.axes` are text like any other. Outside a part they stay lit and a lean
  cuts them (`cutText`): put the axes in their own part, and hide it (or lean less) when you zoom. That part counts
  as one of the 5 visible.
- A lean that cuts a faded neighbour or a text at the frame edge reads as a mistake: hide it for that beat, zoom
  less, or lean on the thing plus its context (`on: ['dot:4', 'line']`).
- A stagger timed by `c.since` replays when the part is hidden and shown again; drive it from a `c.v` number instead.
- Rounding a viewer can catch (1.22 x 1.22 shown as 1.48): pick toy numbers that survive the check.

## 8. Tool output

**`fable plan <id>`** (text only): problems and totals; `--table` adds one line per beat:
`04.2 one | scene plot | +gap | focus gap | lean | 6w 2.9s | Go straight down to the line.`
Its `shown:` line counts the beats that name an action and how many of them change the picture (`show`, `hide`,
`set`), and lists the rest: decide what moves in each (a medium on `c.now` counts; the sheet cannot know it).

**`fable check <id>`** prints only beats with a problem, each with its rule, numbers and a `fix:` hint, then
`check: N ok, N allow, N fail, N warn` and the sheet paths.

| FAIL (must fix) | means |
|---|---|
| `smallText` | a text under 40 px as seen |
| `cutText`, `offStage` | a text cut by the frame, or lit text outside the safe margin (`offStage`: also while a number moves) |
| `textOverlap`, `textOnLine`, `textNearLine`, `lowContrast` | text on text; a line, curve, axis, arrow or stream line (lit or faded) through a text or formula, or within a quarter of its height (a pointer aimed at it is fine); text unreadable on its fill |
| `textOnFigure` | a name or a formula on a real thing (`L.figure`, `L.within`, the window of an `L.lens`), also while it moves: put it on clear paper beside the thing and tie it with `L.link` |
| `tooManyWords` | more than 6 words lit (card 5): names only, the rest is for the voice |
| `crowded` | more than 5 top-level parts visible, or more than 2 lit: hide, or cut to a new scene. Counted by the name before the first `:` (`srv:root` and `srv:com` are one); ink drawn outside a part does not count |
| `sayDigit` | a digit in `say` |

| WARN (a hint: look at the sheet, then decide) | means |
|---|---|
| `offCentre`, `tooSmall` | what is lit sits off the middle, or is small in the frame. Fine when the whole picture is centred and the light walks over it; worth a lean when one small thing is lit |
| `edgeSliver`, `stackedParts` | a faded shape half in the frame; two text parts on each other |
| `saidNotShown` | the voice names an action and the picture is the same all through the beat: show it happen, or say what the still picture does show |
| `noFocus`, `noLean`, `focusMissing`, `camMissing` | 3+ parts all lit; a busy scene with no lean (leave it when a lean would cut the neighbours of a wide diagram); a name with no part |
| `sayLength`, `manyNew`, `manyDrivers`, `filmSize`, `allowMany` | a clause over 16 words; 3+ new parts in one beat; a beat setting over 3 numbers; film far from 14..28 shots, 35..70 beats, 90..240 s |

**Sheets** are where you judge the film: on each still ask, is one thing lit, can I read it, does the number match
the voice, is anything cut. **`fable still <id> <shot>.<beat>`** gives one PNG (`--p 0.5` = mid-motion).
**`fable strip <id> <shot>[.<beat>]`** gives five mid-motion frames of a shot or beat in one PNG (`--n` 2 to 9).
