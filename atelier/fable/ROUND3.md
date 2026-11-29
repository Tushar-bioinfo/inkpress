# Fable round 3 — films: one focus, and the focus moves

Read `TASTE.md` first: it is the owner's verdict and the reason for everything below. Round 2's lessons had the
right teaching order but the wrong form (too much on a page) and the wrong look. Round 3 keeps the teaching
order, changes the form to a narrated video, and polishes the two looks he likes: **Overprint** and
**Lab Notebook**.

## 1. The form (taken from how Inkpress sprint 6 told a story)

Sprint 6's rule: *little screen text, rich drawn pictures, moved by voice, like a calm friend.* The picture
stays put; a light walks over it, one part per spoken clause; the camera leans in on a part, walks, pulls back.

- A **film** is a list of **scenes**. A scene is one picture (one plot, one equation, one strand) that stays in
  the same place while it is talked about.
- A scene is told in **shots**. A shot is one thought: one or two sentences.
- A shot is told in **beats**. A beat is one spoken clause (3 to 14 words) and **one thing lit**.
- A picture is made of named **parts** (`dots`, `line`, `gap`, `eq:top`). A beat says which parts enter
  (`show`), which leave (`hide`), which are lit (`focus`), where the camera is (`cam`), and which numbers
  change (`set`). The drawing itself is a plain function of that state.

Camera verbs (sprint 6), and how a beat writes them:

| verb | meaning | beat |
|---|---|---|
| center | one thing alone on the stage | first beat of a scene, `cam: 'wide'` |
| lean | zoom on one part; that part is lit | `focus: 'gap', cam: { on: 'gap', fit: 0.6 }` |
| walk | same zoom, the light moves to the next part | `focus: 'side'` (no `cam`) |
| back | pull out; the last part stays lit | `cam: 'wide'` |
| cut | a new scene | the next shot has another `scene` |

### Shot laws (checked by lint and by eye)

1. **One lit thing per beat.** Everything else on the stage is absent, or faded (about 0.3) if the eye needs
   it to know where it is. Never two new things in one beat.
2. **Centred and large.** What is lit sits in the middle of the frame and fills it: after the camera, the lit
   parts are at least half the stage high or wide. No side columns, no corner clusters, no dead half.
3. **At most 6 words lit**, names and numbers only. Numbers, single letters, axis ticks and math are not words.
   No sentences on screen, no titles, no how-to-read lines. A chapter card is 2 to 5 words, alone.
4. **Big type.** Nothing under 40 px as seen (size times camera zoom). Labels 44+, math 60+, a hero number 140+.
5. **The picture stays put.** Inside a scene nothing jumps, rescales or re-wobbles between shots. Only the
   focus, the camera and the one new part change.
6. **A page is three or four shots.** If a still would need two glances to read, split it. When a scene has
   had its say, cut to a clean stage; do not keep piling on. At most 5 parts visible at once, at most 2 lit.
7. **Motion is the explanation.** The new part arrives by moving: a line is drawn, a gap drops, a square grows
   from its side, a number counts up, a line tilts. Calm: ease in and out, no bounce, nothing moves that is
   not the subject. Each move ends before the clause ends; then hold.
8. **Lean, then back.** Every scene with more than two parts has at least one lean (zoom of 1.3 or more on
   the lit part) and ends wide. No zoom that does not land on something.
9. **Concrete first, formula last.** Real numbers of one real example before any rule. The formula gets its
   own scene near the end, alone and centred, and the light walks over its terms one by one, each tied by the
   voice to the picture it came from.
10. **Colour is a code**, the same in every film: `a1` (pink) = the first try, the thing being judged;
    `a2` (violet) = the better one, the result; the look's `mark` = "look here"; `ink` = structure.
11. **Voice.** Plain spoken English for a beginner. Say "you". Short clauses. Why before result. No term
    before its picture. No camera words ("here we see", "as shown"). Numbers the way a person says them
    ("six point seven one"). Say every middle step. Let the wrong guess be tried before it is dropped.

## 2. Film contract (`kernel/film.js`, full reference in `FILM.md`)

```js
Fable.film({
  id: 'least-squares', name: 'Least squares', voice: 'af_heart',
  shots: [
    { id: 'one-miss', scene: 'plot',
      beats: [
        { say: 'Take one dot.',                 focus: 'dot:4', cam: { on: ['dot:4', 'line'], fit: 0.55 } },
        { say: 'Go straight down to the line.', show: 'gap', focus: 'gap' },
        { say: 'That gap is the miss.',         show: 'gap:name', focus: 'gap', pause: 1.3 }
      ],
      draw: plot },
    { id: 'tilt', scene: 'plot', say: 'Now tilt the line.', set: { m: 0.87 }, focus: 'line', cam: 'wide', draw: plot }
  ]
});

function plot(S, c) {
  var m = c.v('m', 0.30);                                   // a scene number; `set` moves it, eased
  c.part('axes', function () { L.axes(S, box, {...}); });
  DOTS.forEach(function (d, k) { c.part('dot:' + k, function () { L.disc(S, sx(d[0]), sy(d[1]), 16); }); });
  c.part('line', function () { L.line(S, ...); }, { wipe: 'right', dur: 1.2 });
  c.part('gap', function (q) { L.gap(S, x, y0, y0 + (y1 - y0) * q, { color: 'a1' }); }, { dur: 0.9 });
}
```

- `c.part(name, fn(q), { wipe, dur })`: a named part. Hidden until a beat shows or focuses it; `q` runs 0 to 1
  (eased) over `dur` seconds from that moment and is 1 ever after, in later shots of the scene too.
- `focus: 'gap'` lights `gap` and its children `gap:*`; lighting `eq:top` leaves `eq:bottom` faded. No `focus`
  on a beat keeps the last one. `focus: null` lights everything.
- `cam: { on: part | [parts] | [x, y], fit: 0.6 | z: 1.8 }` or `'wide'`; it eases, and stays until changed.
- `set: { m: 0.87 }` + `c.v('m', 0.30)`: a number that eases to its new value from that beat on.
- Scene state (visible parts, focus, camera, numbers) carries from shot to shot inside a scene and resets on a cut.
- One voice file per beat, so every cue lands on its own words. `pause: 1.3` holds after a beat (a "pause
  point": the eye lands before the voice goes on).

Tools: `node tools/film.mjs <film>[:<look>] --stills` (one PNG per beat + lint + a storyboard sheet with the
spoken line under each still), `node tools/voice.mjs <film>`, `node tools/film.mjs <film>[:<look>] --mp4
[--shots a,b]`, and the player `film.html?f=<film>&t=<look>`.

## 3. The two looks (both implement one kit, so a film renders in either without change)

Shared rules for a film look: paper is quiet; **no title block, no header, no footer, no page number**; only
tiny corner marks as furniture; faded parts must still be readable as shapes; text never sits on a fill that
drops its contrast under 4.5.

### `riso` — Overprint, polished (the favourite; study `directions/overprint/`, `out/overprint-p*.png`)

Keep: two inks only, pink `#FF4F8B` and violet-blue `#3D2DA8`, on warm paper `#F1EBDD`; **no outlines, no
black**; shapes are flat grainy ink blocks; where the two inks cross they print plum (multiply); giant
condensed numerals ('Big Shoulders Display' 900) printed as two plates a few px apart; halftone dots mean
"amount" or "not yet"; 'Space Grotesk' 600 labels; registration marks.

Polish:
- **Finer, calmer grain.** The old grain makes type edges fuzzy and the paper look like leather. Paper: a soft,
  low-contrast tooth. Ink: a fine speckle that is visible in big blocks and does not eat type under 80 px.
- **One misregistration, everywhere.** The pink plate sits at the same small offset (about 6, 5 px) under every
  two-plate numeral; never three layers; small type is one plate (violet) and stays crisp.
- **Overlap means something.** Plum appears only where a pink thing and a violet thing truly share space (a
  square on a line, two shares). Never as decoration.
- **Tints are halftones of the two inks**, never a third flat colour: `a3` is a violet halftone.
- **No decoration behind content** (the old corner sun disc goes). The stage is paper and the one subject.
- **Math matches the type:** bold KaTeX in violet at 60+; numerals in running labels use the label face.
- **Look here** (`mark`): a pink plate slipped under the thing (a disc, a bar), printed first so the violet
  subject sits on it and turns plum where they touch.
- Pink text fails contrast on paper: words are always violet; pink is for fills, plates and thick lines.

### `lab` — Lab Notebook, polished (study `directions/notebook/`, `out/notebook-p*.png`)

Keep: graph paper `#F6F3EA` with a 40 px lilac-blue grid; navy fineliner `#1B2759`, crisp, slight hand wobble;
highlighters pink `#FF86B8`, lilac `#BCA8FF`, yellow `#FFE066`; "count the squares" (lengths and areas snap to
the grid so they can be counted); a highlighter swipe under the number that matters; points drawn as small
crosses or ringed dots.

Polish:
- **Cleaner typewriter.** FreeMono Bold prints blotchy. Use 'Space Mono' 700 (already bundled; check
  `kernel/fonts.css`) for labels and numbers; hero numbers in the same face, navy, on a highlighter swipe.
- **Real highlighter.** The old fills band like scan lines. A highlighter fill is two or three broad,
  slightly overlapping passes with soft ends and a darker seam where passes overlap; it stays inside the
  fineliner outline by eye, with a little honest overshoot. Multiply over the grid so the grid shows through.
- **Grid with a rhythm.** Every fifth line slightly stronger; the grid never fights the ink (low alpha);
  the old pink margin line and the header rule go (furniture is corner marks only).
- **Strict snapping.** Axes, bars, squares and blocks start and end on grid lines; one data unit is a whole
  number of grid squares wherever the numbers allow.
- **Handwriting only as a pointer:** 'Shantell Sans' for at most one short tag per shot, never for data.
- **Look here** (`mark`): a yellow highlighter swipe or ring.

### The kit (`Fable.look`, called `L` in films; every function takes `S` first and returns the drawn box)

Each look registers its theme with `look: { ... }`; the film runtime sets `Fable.look` to it before drawing.
A film uses **only** `L.*`, `S.math`, and role names. Never hex, never a pen or fill name of one look.

Role names (both looks): `ink, soft, faint, paper, a1, a1t, a2, a3, hi, mix` (`a1t` = a1 dark enough for text;
`hi` = the mark colour; `mix` = what a1 over a2 looks like).

| call | draws |
|---|---|
| `L.G`, `L.snap(v)` | grid step (40) and snap to it |
| `L.card(S, lines, o)` | chapter card: 1 to 3 short lines, centred, the look's display type |
| `L.num(S, text, x, y, { size, color, anchor })` | hero number, the look's way (two plates / swipe); size 140+ |
| `L.label(S, text, x, y, { size, color, anchor, baseline })` | a name: caps label, 44+ |
| `L.eq(S, tex, x, y, { size, color, anchor })` | math, bold, 60+ |
| `L.eqRow(S, [tex...], cx, cy, { size, gap })` | lays terms in a row centred on (cx, cy); returns `[{ box, draw() }]` so each term can be its own part |
| `L.block(S, x, y, w, h, { color, tone, seed })` | a filled area; `tone` 0..1 = halftone / lighter pass ("less", "not yet") |
| `L.disc(S, x, y, r, { color, hollow })` | a data point |
| `L.line(S, x1, y1, x2, y2, { color, w, dash })` | `w`: `'data'` (thick), `'thin'`, `'guide'` (dashed read-across) |
| `L.path(S, pts, { color, w, closed, fill })` | a curve or outline shape |
| `L.axes(S, box, { x: { dom, ticks, label }, y: {...} })` | quiet axes, at most 4 ticks each, numbers 40+; returns `{ sx, sy, box }` |
| `L.gap(S, x, y1, y2, { color, label })` | a measured gap: thick stroke with end ticks |
| `L.arrow(S, x1, y1, x2, y2, { color, bend })` | a pointer |
| `L.mark(S, boxOrCircle, { color })` | "look here", drawn under the subject |
| `L.under(S, box, { color })` | a swipe / plate bar under a number or word |
| `L.unit(S, x, y, s, { color })` | one unit square, as a key for counting |
| `L.whole(S, x, y, size, counts, { colors })` | a 10 x 10 block = one whole, filled by counts (66, 24, 10) |
| `L.letter(S, ch, x, y, { size, color, tone })` | one big letter tile (a base, a token), same footprint in both looks |

Sizes and boxes differ a little between looks (different faces). Films place things by centre anchors and by
the boxes these calls return, never by a guessed text width.

## 4. The three films

Numbers come from `Fable.data` (`content/data.js`); compute, never type a result. Each film: 18 to 26 shots,
40 to 60 beats, 2 to 3.5 minutes. The lists give scenes and the order of ideas; authors write the beats.

### `least-squares` — which line fits best?

1. **card** "WHICH LINE FITS?"
2. **scene dots** (one plot, centred): six dots land one by one. Beat: they climb. Beat: not in a perfect row.
3. **scene plot** (same plot): a pink line is drawn through them. Then a second, steeper one; the first fades.
   Then both lit: which is better? We need a score.
4. **plot, lean:** second line leaves. Take one dot (lean on it and the line under it). Go straight down (the gap
   drops). That gap is the miss (name it).
5. **plot, still leaned:** the dot is at 5.40 (read across). The line says 4.18. The miss is 1.22 (counts up).
6. **plot, back:** every dot has a miss (six gaps drop). Some above (those lit). Some below (those lit).
7. **scene cancel** (clean stage): one up-gap and one down-gap, large, side by side; added together they nearly
   vanish. Adding plain misses lets a bad line hide.
8. **scene square** (one gap, centred, huge): the gap swings out into a square. Its side is the miss. Its area
   is miss times miss: 1.49. A square is never negative.
9. **scene double** (clean): a miss of 1 makes 1 square; a miss of 2 makes 4. Big misses cost much more.
10. **plot again, wide:** all six squares grow on the pink line. Lean on the biggest; back.
11. **scene pile** (clean): the six squares in a row, largest first; the total counts up to 6.71.
12. **plot:** tilt the line (set m to best). Squares shrink while it turns. Hold.
13. **scene bowl** (clean): total against tilt; a dot rides the curve from 6.71 down. Lean on the bottom: 0.87.
14. **scene two piles** (clean): 6.71 beside 0.94.
15. **scene formula** (alone): `\sum (y - \hat{y})^2`; the light walks: `y − ŷ` the miss, the square, the sum.
16. **card** "LEAST SQUARES".

### `softmax` — which word comes next?

card "WHICH WORD NEXT?" · scene prompt: "the cat sat on the ___", the blank lit · scene scores: three word
tiles, each gets its score (2.0, 1.0, 0.1), one per beat · scene whole: an empty 10 x 10 block: we want shares
of one whole · scene trouble: the scores add to 3.1, not 1; and a score can be below zero, a share cannot ·
scene ramp (alone, large): the curve `e^z`; it never touches zero · ramp, lean: 0.1 goes up to the curve and
across: 1.105; walk: 1.0 gives 2.718; back and walk: 2.0 gives 7.389 · ramp: one step right is always times
2.718 (two equal steps, two equal multiplications) · scene grown: the three heights as blocks side by side ·
scene total: they stack: 11.212 · scene fraction (alone): 7.389 over 11.212; top lit, bottom lit, then 0.66 ·
scene whole again: the block fills 66, 24, 10, one share per beat · scene lead: mat's score goes 2, 3, 4; its
share grows 0.66, 0.84, 0.93 · scene formula (alone): the light walks over `e^{z_i}`, the sum, the fraction ·
card.

### `dogma` — from DNA to protein

card "DNA TO PROTEIN" · scene helix (alone, large) · helix, lean: one rung, a pair of bases · scene pairs
(clean): A with T, then G with C, shapes interlock, one pair per beat · scene strand: twelve letter tiles
ATG GCC TGG TAA; the light walks along them · scene copy: an mRNA strand forms under it, letter by letter ·
copy, lean: the one change, T becomes U (three places lit in turn) · scene threes: the strand alone; brackets
close over three letters at a time; 12 ÷ 3 = 4 · scene book: the code book as an 8 x 8 grid of 64 boxes; one
lights · scene build: the reader sits on AUG, a Met bead appears; walk to GCC, Ala, a bond; walk to UGG, Trp;
back: a chain of three · build: UAA has no bead: stop, the chain is let go · scene typo: letter 9 flips G to A;
UGG becomes UGA; a stop; the chain ends at two beads · scene path (wide): DNA, mRNA, protein, each lit in turn ·
card.
