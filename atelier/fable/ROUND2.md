# Fable round 2 — one house look, real lessons

Round 1 drew the same three pages in ten looks (`directions/*`, renders in `out/`). Round 2 takes the best ideas
from those ten, joins them into **one house look called "Fable Press"**, and proves it on **three complete
lessons that a learner steps through**, each with one live step the learner can drag.

Read `API.md` and `BRIEF.md` first. The eight laws in `BRIEF.md` still hold for every step of every lesson.

## 1. The house look: two voices on one page

The owner's taste, from six sprints of his feedback: colours around pink and purple; riso print, halftone, offset
(misregistered) fills, very big numbers; real pencil and crayon strokes; Space Mono; hand annotations; stacked
fractions; focus by fading the rest. He rejects: glow, plain white, flat digital fills, small or crammed text,
pills behind text, "pretty but does not teach".

Fable Press gives each of these a job by splitting the page into two voices:

| Voice | Says | Drawn as | Borrow from |
|---|---|---|---|
| **Print** | what is true: data, shapes, totals | two-ink riso: flat grainy ink blocks with 6 to 8 px misregistration, no outlines, halftone for "amount", thick flat lines, giant two-plate numerals | `directions/overprint`, `directions/plate` |
| **Pencil** | how to see it: the tutor's hand | 4B graphite handwriting, pencil arrows, circled step numbers, sums written out, one crayon swoosh under the answer, light construction lines | `directions/sketch` |

Rule: **print never explains, pencil never states a fact that print does not show.** A learner can read only the
print and get the result, or follow the pencil and get the reasoning.

Palette (day, id `press`): paper `#F1E9DC` with tooth; pink `#FF4F8B` for fills, `#C2187E` for pink text;
violet `#3D2DA8` for fills, lines and print text; their overlap prints plum; lilac `#C8AEF4` for quiet fills;
graphite `#2E2A33` and soft graphite `#6E6873` for the pencil voice; crayon pink `#E8457F` and crayon lavender
`#8F74DC` for pencil accents. Colour code, fixed across all lessons: **pink = before / wrong / the thing being
compared; violet = after / right / the answer; plum = where they overlap; graphite = the tutor.**

Night twin (id `pressnight`): paper `#14112B`; pink `#F8348D`; cyan `#4CC9F0` takes violet's job (the answer);
violet `#B95AF7` quiet; cream `#F5EAD3` chalk takes graphite's job. No glow at all. Same role names as day, so a
lesson renders in either without change.

Type: 'Big Shoulders Display' 900 for titles and numerals (two-plate print); 'Space Mono' 700 caps for small
print labels; 'Space Grotesk' 600 for print sentences; 'Shantell Sans' 600 for everything the pencil writes;
KaTeX for math (bold). Shantell's "z" looks like "2": set a lone z in KaTeX italic.

Devices to reuse where they teach (not as decoration):
- **Piles** (cut paper, night): a total is shown as its parts laid side by side at one scale.
- **Count the squares** (notebook): a unit square key next to any area.
- **Small multiples that line up** (monograph): each small plot sits exactly over its point on the summary curve.
- **Written sums** (sketch): the pencil writes the arithmetic, 3 decimals inside the sum, "≈" at each rounding.
- **Focus by fading** (night): on each step the new ink is at full strength and the old ink is dimmed to about
  0.4, never removed.
- **Dimensions** (blueprint): a pencil dimension line when a length or side is the point.

Furniture: registration marks in two corners; top left the lesson name in Space Mono caps; the title; one
how-to-read line; bottom left a row of step ticks (done / current / to come) with "3 / 8"; nothing else.
Furniture receives `meta = { lesson, title, how, step, n }` (step and n are absent on a plain page).

## 2. Teaching laws for a lesson (on top of the eight page laws)

1. **One step, one new thing.** A step adds exactly one idea. If you need "and", it is two steps.
2. **Question first.** Each step's title is the question the step answers or the one sentence it proves
   (6 words or fewer). The first step shows the problem with no answer.
3. **Concrete before general.** Work one real example with its real numbers before any rule. The formula comes
   last, and each of its symbols is tied by a pencil leader to the ink it stands for.
4. **Nothing is assumed.** A word the learner may not know (slope, codon, e) gets a 3-to-6-word pencil gloss the
   first time it appears. No step depends on something that was not drawn in an earlier step.
5. **Print stays, pencil belongs to its step.** Print ink (data, shapes, totals) never moves and never leaves:
   it stays where it was and dims. Pencil ink (notes, arrows, written sums, magnifiers) is the tutor talking
   about the current step: it is drawn on its own step and is gone on the next, like a tutor rubbing out a
   side note. Keep an old pencil mark only when the current step points at it, and never more than two.
   This keeps late steps as open and readable as early ones. A late step must not look more crowded than
   step 2.
6. **One live step.** One step has a knob. The learner changes one number and sees every dependent thing
   change at once (shape, written sum, total). The page says what to try ("drag until the pile is smallest").
7. **End with the rule and a check.** The last step states the rule in one sentence beside the formula, and asks
   one question the learner can answer by looking at the page.

## 3. The three lessons

Numbers come from `Fable.data` (extend inside the lesson file if you need more; compute, never type results).

### `least-squares` — "Which line fits best?" (8 steps)
1. Six dots and two candidate lines, no verdict. Question: which one fits better, and how would you measure it?
2. One miss: for one dot, the vertical gap to the poor line, dimensioned, with the subtraction written out.
3. Each miss becomes a square: side = miss, area = miss × miss. Show why squaring: a miss above and a miss below
   both give a positive area, and a miss twice as long costs four times as much (unit-square key).
4. Add the squares: the six squares laid side by side as a pile, the sum written out, total 6.71.
5. **Live: tilt the line.** Knob = slope, 0.10 to 1.60. Squares, pile, written total and a dot on the (still
   empty) total-versus-slope axis all follow. "Drag until the pile is smallest."
6. Every tilt at once: the bowl curve, with five small plots lined up over their own points on it.
7. The lowest point: slope 0.87, total 0.94; the two piles 6.71 and 0.94 side by side.
8. The rule and a check: "the best line is the one whose squares add up to the least", the formula
   `\sum (y - \hat{y})^2` with leaders to the ink, and a check question (for example: "one dot moves far away.
   Which square grows most?").

### `softmax` — "How does a model pick the next word?" (8 steps)
1. The prompt "the cat sat on the ___" and three candidate words with raw scores 2.0, 1.0, 0.1 as plain bars.
   Question: how much should the model favour "mat"?
2. Why not use the scores directly: they do not add to 1 (3.1), and a score can be negative. We need shares.
3. Grow each score: the e^z ramp, each score lifted up to the curve and across (the owner loved this detail).
4. Equal steps multiply: +1 in score is ×2.72 in height, shown twice on the ramp.
5. Add them up: the three grown heights as a pile, sum written out, 11.21.
6. Divide by the total: stacked fractions, three shares 0.66, 0.24, 0.10, one whole bar cut in three.
7. **Live: move mat's score.** Knob = score of "mat", −1.0 to 4.0. Ramp point, grown heights, written sum and the
   whole bar all follow. "A lead of 1 already wins two thirds. Try a lead of 3."
8. The rule and a check: the formula with leaders, and a check question.

### `dogma` — "How does DNA become a protein?" (7 steps)
1. A DNA helix with its twelve letters. Question: how can four letters spell a protein?
2. Two strands pair: A with T, G with C (colour code the four bases; keep it in every later step).
3. Copy: the coding strand is copied into mRNA, T becomes U (the only change, marked).
4. Read in threes: codon brackets; 12 letters ÷ 3 = 4 codons, written out.
5. Look up each codon: AUG → Met, GCC → Ala, UGG → Trp, as a lookup the learner can follow with a finger.
6. Chain and stop: beads join with a bond; UAA has no amino acid, the chain is let go.
7. **Live: change one letter.** Knob = which base sits at one chosen position (cycle A, C, G, U at mRNA letter 9,
   the last letter of UGG). UGG → UGA is a stop: the protein ends early. Use the full standard genetic code
   (64 codons; assert 64 entries, 3 stops, AUG = Met, UGG = Trp), then the rule and a check on the same step or
   a short step 8.

## 4. Files and contract

```
kernel/lesson.js          Fable.lesson(def), Fable.lessons, Fable.runStep(lessonId, step, themeId, mount, opts)
lesson.html               player: lesson.html?l=<lesson>&t=<theme>&s=<step>
tools/render-lesson.mjs   node tools/render-lesson.mjs <lesson>[:<theme>]  -> out/lesson-<lesson>-<theme>-s<n>.png + lint
tools/bundle.mjs          node tools/bundle.mjs <lesson> -> dist/<lesson>.html (single file, fonts and KaTeX inlined)
directions/press/         theme.js (+ p1..p3: the round-1 pages in the house look, for comparison)
directions/pressnight/    theme.js (night twin; p1..p3 optional)
lessons/<id>.js           one lesson
```

```js
Fable.lesson({
  id: 'least-squares', name: 'Least squares',
  steps: [{
    id: 'miss', title: 'How far off is one dot?', how: 'The gap from the dot straight down to the line.',
    live: { name: 'm', min: 0.1, max: 1.6, step: 0.01, value: 0.3, label: 'slope' },   // only on the live step
    draw: function (S, ctx) { ... }
  }]
});
```

`ctx = { step, n, v, draft, part }`. `ctx.v` is the live value (the step's `live.value` when not dragged).
`ctx.draft` is true while the learner is dragging (the player may render without textures for speed, then
render fully on release). `ctx.part(k, fn)` draws `fn` only from step `k` on: at full strength on step `k`
(its group gets the class `fresh`, which the player fades in), dimmed on later steps. `ctx.part(k, fn, { keep:
true })` stays at full strength on later steps. A step may also just branch on `ctx.step`.

Lessons use colour **role names** only (`ink`, `soft`, `faint`, `paper`, `a1` pink, `a1t` pink text, `a2` violet,
`a3` lilac, `pencil`, `pencilSoft`, `cr1` crayon pink, `cr2` crayon lavender) and pen and fill names from the
theme (`pens`: `print`, `printThin`, `pencil`, `construct`, `crayon`; `fills`: `block`, `blockOff`, `tone`,
`ramp`, `crayon`, `hatch`), so the same lesson renders in `press` and `pressnight`.
