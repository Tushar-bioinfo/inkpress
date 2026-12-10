# Writing a fable lecture

Read once. Sections 1–2 are the craft, 3–5 the tools, 6–8 help. Three kinds of statement live here and bind differently:

- **Fixed** (written *always* / *never*): the look, one theme per page, no collision, no silent jump, data introduced before it is plotted. Lint or the critic fails these.
- **Grammar** (the forms you compose with): column, spread, plate, instrument, strip, figure families, the kit. Combine them as the idea asks; past the fixed points the design is yours.
- **Examples** (marked *e.g.*): one topic's illustration, never a template. A lecture on tides should not look like a lecture on gradients.

## 1. The form

A **lecture** is one file, `lectures/<id>.html`: a page one learner reads at their own pace, in the Overprint look (two inks on paper, flat grainy shapes, no outlines, no boxes).

- The **Monograph** (`.mono`) is the centred reading column: prose, worked **strips** of maths, small tables and single figures (**plates**). It carries the reasoning.
- A **Folio spread** (`.bk-spread`) opens when a visual sequence earns a pinned figure. The **stage** stays put on the left and shows one **frame** at a time; short **steps** scroll past on the right and move the light. The reader drags the divider or picks `Figure full · Split · Text full` (injected for you). Then the page returns to the column.
- An **instrument** (`.bk-instrument`) is a figure with knobs, named stops and a witness number.
- A **part** is a named piece of a figure (`pts`, `spot:S5`, `angle`). A step, a linked word, a table row or the pointer can light it.

**Fixed points**

- **The text explains, the figure shows.** A figure carries names and numbers, never sentences. The column carries every reason.
- **One centred object per frame.** You can name what is on the stage in one noun phrase with no "and": one pair of axes, or one circle, or one row of things. A second chart is a second frame. The object sits in the middle and takes 55–70 % of the width, with about seven labelled things at full ink and one hero number at most.
- **Balanced plots.** A plot box is `1.0–1.5 : 1` (width : height); two axes in the same unit get a true square. Never a tall thin box or a `3 : 1` strip.
- **Two inks, one paper, one theme per page.** Day (default): Soft Cream `#EFE4CC`, violet `#3D2DA8`, pink `#FF4F8B`. Night (only when asked): Pitch Black `#08080B`, cyan `#5CCBF2`, pink `#FF4F8B`. Draw by ink role, never by hex, and the same code prints in both. Words are never pink. Pink means one thing in a frame. Equations print `+4 px`, locked: do not size them.
- **Focus is light, never a box.** The lit part gets the Second Plate (a small offset second print of its own shape) and the rest of its figure steps back. Never a pink rectangle, wash or outline behind a part or a word.
- **Hover is a margin dictionary.** Every symbol and every plot mark opens a frosted-glass card (name, value, role). A card repeats a meaning; it is never the only home of one (§2).
- **An underline means "this word moves the light".** Only `.link-word`; at most 2 per `<p>`; never on maths, numbers or symbols.
- **Every number is computed** in the data script and checked by its `verify()`. Prose and formulas take numbers through `@KEY@` only.
- **Nothing collides.** A label keeps a quarter of its height clear of every line, dot and curve, at every knob setting and camera preset.
- **Calm hands-on.** Knobs, named stops, a figure the reader turns. Nothing moves by itself. Never a quiz, a "predict" prompt or an answer button inside a figure.

**Yours to choose: the figure family.** Let the picture come from the idea, and let it differ from section to section: a plot of a function or a cloud, a geometric construction, an array in its true matrix or vector shape, tracks or a contrast on one shared scale, a number line, a drawn mechanism or a rotatable 3D view when a second viewpoint is the proof (both `ADV.md`), a small table. A page that stamps the same widget under every heading has stopped listening to its topic.

Length feel (not a quota): a focused lesson is about 1,800–2,800 words, 6–10 figures, one or two spreads, at most one instrument. If the level-0 rungs do not fit, narrow the question or make a series. Never trim steps.

## 2. Teaching and voice

The reader leaves able to: (1) explain it in plain words, (2) follow every step with nothing assumed, (3) recognise the real names and symbols, (4) say where it breaks, (5) say what it is for. Cut scope before compressing steps: one question, at most 3 new core ideas.

**The brief** (an HTML comment at the top of `lectures/<id>.html`, written before any prose):

```
brief:
  question:  the one question the lecture answers
  answer:    the answer in one plain sentence (the page returns to it)
  theme:     day | night (night only when the user asked for dark)
  rungs:     the 3 to 6 ideas the answer stands on, each with its level: mean(3), log_scale(1), invariance(0)
  toy:       the tiny example worked by hand, with its numbers; real data or a hand-sized miniature
  pivots:    the 2 or 3 ideas the lecture fails without, each as seed -> build -> name -> test -> return
  holds:     the facts the reader is asked to keep (5 at most), each with the place it is cashed
  breaks:    where the idea stops working, as numbers on the same toy
  matters:   the one real job the idea does and the decision it changes there (never a list of fields)
```

**The order** ("build it by hand"): an everyday seed with real numbers → meet the data → work the toy step by step → name each thing after it is seen → build the formula from what was done → test a second or contrasting case → break it on the same toy → show the one real job (`matters`) → return to the seed and explain it with numbers → one `.remember` line → check-in. The toy never drifts: same objects, same values, start to end.

**Introduce the data before the first plot or calculation.** Always say, in the column: what one row and one value stand for; where the data comes from (measured, or a hand-sized miniature you made up, and say so); the variables and their units; why this data fits the question. Read one value back in plain words ("4.1 against 1.4 is about twenty times more, because the scale is a log"). The data script's `provenance` prints the same facts in the colophon.

**True-shape moments.** At the one or two places where array structure *is* the operation (a column sliced from a table, a row times a column, a batch dimension, a broadcast), draw the numbers in their true matrix or vector shape inside thin brackets with a shape tag (`6 × 1`), and light the slice or the pairing. Sparse and purposeful: a bracketed array under every paragraph is box spam.

**Voice: more steps, not more filler.** Write as a patient teacher talks to one student across a desk, the figure between them, and write down everything that teacher would say, including the reasons. Warm, plain global English to "you"; "we" for work done together. Walk forward: cause → mechanism → effect.

- **A paragraph has four moves:** *why* we take the step, *do* it on the toy with real numbers, *read* the result in plain words (with a yardstick: is it large?), *link* to the next step. Most sentences run 12–28 words, because a written sentence can carry its own "because".
- **Every sentence does a job:** gives a reason, does a step, reads a result, bridges, contrasts, calls back, or points at the picture. Cut announcements ("in this section we will"), praise of the topic, hedges, a sentence said again in other words, an analogy used once and dropped.
- **Two buckets of words:** everyday English, or a real term defined on this page. See it first in plain words with its number; then name the term in bold in its own sentence; then keep that one name. No nicknames, no four names for one quantity.
- **Guide the eye and the hand** ("watch the pink drops", "press *Shift alone*, then *Stretch alone*"). Never "as the figure below shows".
- **Bridge every section:** close on what we now hold and the question it raises; open the next by picking that up. No three paragraphs in a row should each be able to open the page.

*Avoid (a slogan in place of the step):* "Subtract the mean and the shift is gone. That is the whole story."
*Aim:* "Suppose every reading rose by 2. Their average rises by 2 as well, because adding 2 to each of five numbers adds 10 to their sum, and 10 shared among five is 2. So the reading of 7, which stood 1 above an average of 6, becomes 9 against an average of 8: still 1 above. The extra 2 went into every reading and into their average, and the subtraction took it straight back out."

**No silent jumps** (fixed):

1. Every "so" has its "because" in the same sentence or the one before.
2. Every number has a visible parent: a table cell, an earlier line, a named sum. If a total appears, its terms are on the page.
3. **One operation per line of algebra**, and the sentence between two lines names it. Two results never arrive in one line; a setup and its result are never dumped together.
4. **Both sides of every condition.** If the text says "for `a > 0`", it also works `a < 0` and `a = 0` with numbers on the toy. No rule for a case the page never worked.
5. Every change of picture gets a sentence: what became what.
6. **Complete without hovering.** A sign convention, a definition or a number the thread needs is in the main text. Cards, captions and margin notes may repeat it. Never write "hover to see".
7. A short keeper line may follow the unpacking. It never replaces it.

**Depth follows the profile level** of each rung (missing or unknown = 0). Verbosity is asymmetric: patient where the reader is new, razor-sharp where they are solid. A concept the reader is solid on, used in a new role, gets the depth of the new step.

| level | treatment | feel, not a quota |
|---|---|---|
| `0` unfamiliar | Full build, always open on the page: everyday intuition first → by hand on the toy → real name and notation → a contrast or second case → the edge cases | 250–450+ words, its own figure, frames or instrument |
| `1` rusty | Its own `.refresh` micro-section before first use: one everyday instance, the recipe run once on the running toy, one sentence on where this lecture uses it | 120–200 words, a small figure |
| `2` working | One recall sentence and a strip: shapes, notation, one verified line with the numbers filled in. Name each skipped step with its result ("squaring and adding the six gives 0.34"). Compress arithmetic, never logic | one paragraph |
| `3` solid | Use the symbol directly; its card is the reminder | none |

**Hard steps get more page.** The reader sets the pace, so a pause is worth nothing; a hard step earns more frames, more text, a second angle. Add the triggers: the meaning of a mark, axis or row **switches** (2); a level-0 rung is first used (2); a level-1 rung is first used (1); an **"always" claim** such as a proof, identity or invariance (1); a surprise or an edge case (1); something that **cannot be seen**, such as more than three dimensions (1); two or more new symbols at once (1). Score 0–1: one paragraph on the current frame. 2: two paragraphs, one worked number, the plain reading. 3–4: a bridge frame for each change of meaning, a second angle, one hold. 5 or more: all of that, plus a contrasting small case and a deep-dive in the column with by-hand rows. Visual load goes into frames on the stage; logical load (a proof, edge cases, a split into parts) goes into the full-width column; when both, see it first and prove it second.

**Representation-bridge break** (fixed, at any level). Whenever what a mark *means* flips (dots become arrows, rows become axes, raw scale becomes log scale, time becomes frequency), stop and do four things: (1) say the swap out loud ("until now each dot was one measurement and each list an axis; now each list becomes one arrow and each measurement an axis"); (2) show a dedicated bridge frame that shrinks to a drawable miniature of the *same toy*, with the same numbers visible on both sides of the swap (*e.g.* three of six axes as a turnable `cam3d` view, or a two-item side-by-side); (3) earn the general case with one physical reason; (4) only then show the full frame. Say plainly when a picture is computed first and drawn second.

**The 150-word heartbeat.** Inside a spread, a `.bk-step` holds at most about 150 words in at most 3 short paragraphs, and every paragraph points at something lit on that frame. A step that needs more needs another frame or another part to light. A paragraph with nothing to point at, a long derivation, a domain setup: these belong in the column.

**Spiral, never parrot.** Each pivot gets five touches, and each touch changes the form, the example or the question: an everyday **seed** before the idea has a name → the **build** by hand on the toy → the real **name** and notation → a **test** (algebra, knobs, a contrasting case) → the **return**: the seed again, now explained with its own numbers, beside a concrete numerical failure on the same toy and the real job from `matters`. Show contrasts one at a time: A alone, B alone, then both (on an instrument: one knob per paragraph, free play last). A return that adds no new lens is cut.

**Anchors are run-in type, never boxes** (no fill, no border, no icon):

- `.hold-note`, **Hold onto this.** Sentence one states the fact, sentence two says where it returns. At most two a section, about five a lecture. Every hold is cashed later in the same words; a hold with no return is deleted.
- `.trap-note`, **Watch the trap.** A misreading on the main line, corrected with a worked number.
- `.doubt` (margin): the heading is the reader's own objection in their words; the body is the number that answers it.
- `.remember`: one keeper sentence, earned after the test and the break. The only sentence ever repeated word for word.

**Check-in and doubt pass.** Each check-in item names one rung and asks "could you …?" about something the text above worked with numbers; if the page never did it, the page is missing a step. Before `plan` and again on `prose.md`, read only the main text: find every "for", "if" and "when" on a rule (is the other side worked?), match every hold to its return, and read the last sentence of each paragraph (if it is a slogan, is the unpacking above it?).

## 3. The lecture file

Three blocks: the `brief:` comment, one `<article class="mono">`, two scripts. `fable-lecture build` owns everything else: never write `<html>`, `<head>`, `<link>`, a kit `<script src>`, the masthead, the layout buttons of a spread, the colophon's text, fonts, a theme or a switcher.

```html
<!--
brief:
  question: Why is the mean the point where a list balances?
  answer: The distances above it and below it add to zero, and they do so at no other point.
  theme: day
  rungs: number_line(3), signed_distance(1), mean(0)
  toy: five stacks of blocks, 3 5 6 2 4 high (a hand-sized miniature, made up)
  pivots: distances cancel only at the mean (seed: levelling the stacks -> return: the same stacks, with numbers)
  holds: "the signed distances add to zero" -> cashed at the knob
  breaks: raise the 5-stack to 40 and the mean jumps to 11, above four of the five stacks
  matters: reading an "average salary" without being fooled by one very large value
-->
<article class="mono" data-title="Where a list balances" data-kicker="Statistics · the mean" data-deck="Why the mean is the one point where a list balances, built by hand on five stacks." data-byline="One scene|Five stacks">
  <p class="lede">Five stacks of blocks stand between @LO@ and @HI@ high. Level them, and every stack holds @MEAN@ …</p>
  <div class="sec-head sub"><div class="sec-no">01</div><div class="sec-title"><span class="kicker">Meet the data</span><h2>Five stacks</h2></div></div>
  <p>… the <button type="button" class="link-word" data-fig="stacks" data-part="level">level line</button> sits at $\s{mean}=@MEAN@$ …</p>
  <figure class="plate"><div id="fig-stacks"></div><figcaption class="figcap"><b>Fig. 1</b><span>The blocks above the line fill the gaps below it.</span></figcaption></figure>
  <div class="bk-strip"><span class="bk-strip-tag">By hand</span><div data-display="true" data-tex="\s{mean}=\dfrac{@SUM_TEX@}{@N@}=\dfrac{@SUM@}{@N@}=@MEAN@"></div></div>
  <p class="remember"><small>Remember</small>The mean is the point where the distances above and below cancel.</p>
  <footer class="colophon" id="colophon"></footer>      <!-- left empty: boot prints the data's provenance here -->
</article>
<script data-fable="data">
return (function () {                                    /* pure and deterministic: no DOM, no Math.random */
  const provenance = { name: 'five-stacks', kind: 'toy', measured: false };
  const h = [3, 5, 6, 2, 4], sum = h.reduce((a, b) => a + b, 0), mean = sum / h.length;
  function verify(d) { let s = 0; for (const v of d.h) s += v; if (Math.abs(s / d.h.length - d.mean) > 1e-9) throw new Error('mean drifted'); return { checks: 1, errors: 0 }; }
  return { provenance, h, sum, mean, verify };          /* exposed as window.DATA */
})();
</script>
<script data-fable="page">
Booster.boot({
  data: window.DATA,
  numbers: (D, B) => ({ N: String(D.h.length), SUM: B.fmt(D.sum, 0), SUM_TEX: D.h.join('+'), MEAN: B.fmt(D.mean, 0), LO: B.fmt(Math.min(...D.h), 0), HI: B.fmt(Math.max(...D.h), 0) }),
  symbols: (D, B) => ({ mean: { tex: '\\bar{x}', name: 'mean', value: B.fmt(D.mean, 0), role: 'The level every stack reaches when the blocks are shared out.', fig: 'stacks', part: 'level' } }),
  figures: (D, B) => ({
    stacks: { host: '#fig-stacks', w: 1000, h: 700, aria: 'Five stacks of blocks and a level line at four.', draw: (S, st, X) => {
      const L = X.L, U = 80, base = 600, y = base - D.mean * U;
      D.h.forEach((v, k) => S.part('bar:' + k, () => L.block(S, 170 + k * 140, base - v * U, 100, v * U, { color: 'a2', seed: 'b' + k }), { tip: 'Stack ' + (k + 1) + '|' + v + ' blocks|' + B.fmt(v - D.mean, 0) + ' from the mean' }));
      S.part('level', () => L.line(S, 130, y, 870, y, { color: 'a1', w: 6 }), { sym: 'mean' });
    } }
  })
});
</script>
```

**Markup** (plain HTML inside the article; every class below is styled and wired for you):

| markup | use |
|---|---|
| `<article class="mono" data-title data-kicker data-deck data-byline="a\|b">` | the page; the masthead is built from these four attributes. `<p class="lede">` opens on the everyday seed |
| `<div class="sec-head sub"><div class="sec-no">01</div><div class="sec-title"><span class="kicker">…</span><h2>…</h2></div></div>` | section head |
| `<div class="pair sub"><div class="pm">…</div><aside class="doubt"><b>objection</b><p>answer</p></aside></div>` | column text with a margin note |
| `<div class="refresh sub"><div class="refresh-tag"><b>Refresher</b>before first use</div><div class="refresh-body solo"><div><h3>…</h3><p>…</p><div id="fig-…"></div></div></div></div>` | level-1 micro-section |
| `<p class="hold-note"><b>Hold onto this</b>…</p>`, `<p class="trap-note"><b>Watch the trap</b>…</p>`, `<p class="remember"><small>Remember</small>…</p>` | the three run-in anchors |
| `<figure class="plate"><div id="fig-x"></div><figcaption class="figcap"><b>Fig. 1</b><span>…</span></figcaption></figure>` | one figure in the column; the caption states the point |
| `<div class="bk-strip"><span class="bk-strip-tag">By hand</span><div data-display="true" data-tex="…"></div></div>` | a worked strip; add `hang` and a `.bk-strip-body` (formula, then `<p>`) for proof steps |
| `<div class="table-wrap"><table class="bk-table">…</table></div>` | at most 4 columns and 7 rows; `<caption><b>Table 1</b>the answer it gives</caption>`; `<th><span class="th-sym">$\s{y}$</span><span class="th-name">Observed</span></th>`; `<tr data-fig="f1" data-part="spot:S5" tabindex="0">` lights with that part |
| `<section class="bk-spread">`, `<div class="bk-instrument">` | a Folio spread (below); an instrument (§5) |
| `<div class="pair sub checkin" id="checkin"><div class="pm"><ul class="ci-list"><li class="ci-row" data-concept="rung_id"><span class="ci-name">…</span><span class="ci-q">Could you …?</span><span class="ci-opts" role="group" aria-label="…"><button type="button" class="ci-opt" data-val="solid">Solid</button>` + the same for `shaky`, `lost` + `</span></li></ul><div class="ci-cmd"><input type="text" readonly aria-label="Check-in command"><button type="button" class="bk-btn primary ci-copy">Copy command</button></div><div class="ci-status" aria-live="polite"></div></div></div>` | check-in, one row per rung; boot fills the `fable-lecture profile checkin` command from the choices |

```html
<section class="bk-spread" id="spread" aria-label="From a gap to an angle"><div class="bk-spread-body">
  <div class="bk-stage"><div class="bk-frames">
    <div class="bk-frame" data-frame="1" data-title="the raw gap"><div id="fig-f1"></div></div>
    <div class="bk-frame" data-frame="2" data-title="the origin moves"><div id="fig-f2"></div></div>
  </div></div>
  <div class="bk-divider"></div>
  <div class="bk-steps">
    <div class="bk-step" data-frame="1" data-fig="f1" data-part="drops" data-short="Each drop is one miss.">
      <span class="bk-step-no">Frame 1 · the raw gap</span>
      <p>The vertical <button type="button" class="link-word" data-fig="f1" data-part="drops">drop</button> under each point …</p>
    </div>
  </div>
</div></section>
```

The step at the reading line owns the stage: its `data-frame` shows and its `data-part` is lit. Several steps may share one frame and walk the light over it (about four stops, then a new frame). `data-short` is the one-line caption used in `Figure full`. An object that returns in the next frame keeps its place and size.

| inline token | does |
|---|---|
| `@KEY@` | a number from `numbers` (`[A-Z][A-Z0-9_]*`), filled in text, `data-tex`, `data-short` and tips; `<span data-n="KEY">` is the same |
| `$…$`, `$$…$$`, `data-tex="…"` (+ `data-display="true"`) | KaTeX. One backslash in HTML (`\dfrac`); two inside a JS string (`'\\dfrac'`); write `&amp;` for `&` in a `data-tex` |
| `\s{id}`, `\sym{id}{tex}` | the registered symbol `id` written as its `tex`, hoverable, no underline; `\sym` puts the same card on maths you set yourself (`\sym{norm}{\lVert v\rVert}`) |
| `<span data-sym="id">a</span>` | a symbol card on plain text (a knob label, a table header) |
| `<button type="button" class="link-word" data-fig="f1" data-part="drops">` | a linked word: hover lights the part, a click pins it |

**`Booster.boot({...})`** runs `data.verify(data)` first and stops on an error, builds the masthead and spread tools, fills every `@KEY@`, registers symbols, mounts figures, renders maths, binds links, rows and cards, then mounts spreads, cameras, check-in and colophon. You never order these calls.

| key | value |
|---|---|
| `data` | `window.DATA`, the object your data script returns. It must carry `verify(d)`: recompute the headline numbers a second, independent way, `throw` on a mismatch, return `{ checks, errors }`. Also `provenance: { name, kind: 'toy' \| 'real', measured }`. Past ~200 lines use `<script data-fable="data" src="./<id>.data.js">` |
| `numbers: (D, B) => ({ KEY: 'text' })` | every number the prose uses, as a formatted string: `B.fmt(v, d)` gives `d` decimals and a true minus sign. Optional `macros: { '\\yc': '\\tilde{y}' }` adds lesson-local KaTeX macros |
| `symbols: (D, B) => ({ id: { tex, name, value, role, fig, part, foot } })` | the "what is what" registry, each meaning written once. `value` is a string, `{ text, chip: 'shape (6,)', small: true }`, or a function (re-read while a knob moves; it may read `Booster.figs.<id>.state`). `fig` + `part` name the mark the card lights |
| `figures: (D, B) => ({ id: { host, w, h, aria, draw, live, state, cam3d, seed } })` | each entry becomes one `Booster.figure`; `id` is what `data-fig` names, and `host` defaults to `#fig-<id>`. `draw(S, st, X)` prints the still layer; optional `live(S, st, X)` prints the marks that move with `state` (§5) |
| `spreads: ['#spread']`, `checkin: { host: '#checkin', topic: '<id>' }` | the spreads and the check-in block to mount |
| `onBoot: (ctx) => {…}` | runs last, with `ctx = { data, figs, spreads, numbers, B }`: wire an instrument's knobs here (§5) |

## 4. Hoverables and the drawing kit

Inside `draw` and `live`: `const L = X.L` (the look), `X.G` (`Fable.geo`), `X.K` (`Fable.kit`), `X.w`, `X.h`, `X.night`, and `X.cam` when `cam3d` is set. Coordinates are the figure's own `w × h` units (stage frames `1000 × 780`; column plates `1000 × 300..580`). Every `L` call takes `S` first and returns `{ x, y, w, h, cx, cy, r, b }`: lay out from returned boxes, never guesses. Angles in degrees (0 = right, + = counter-clockwise). Points are `[[x, y], ...]`. Ink roles: `a1` pink, `a2` violet (cyan at night), `ink`, `soft`, `faint`, `paper`. Fix a `seed` on every shape so redraws do not shimmer.

**Parts and hover cards: one line per mark.**

```js
S.part('drops', () => rows.forEach((s, i) =>                                    // a group …
  S.part('spot:' + s.id, () => L.line(S, px(s.x), py(s.y), px(s.x), py(s.fit), { w: 8, color: 'a1', seed: 'd' + i }),
    { tip: 'Drop at ' + s.id + '|' + B.fmt(s.y - s.fit, 2) + '|Observed minus fitted. Positive: the fit reads low.' })));   // … and each mark in it
S.part('level', () => L.line(S, 130, y, 870, y, { color: 'a1', w: 6 }), { sym: 'mean' });   // opens the registered symbol's card
```

- `S.part(name, fn, { sym: 'id' } | { tip: 'name|value|role' })`. A tip may be `'name|role'`; `$…$` inside it is set as maths. Give `sym` or `tip` to every primary mark (points, bars, arrows, axes, angles, array cells).
- A name is one or more space-separated tokens (`'arrows arrow-y'`): `data-part="arrows"` lights every part carrying that token. Tokens match exactly; parts nest, and lighting a parent lights its children. A table row with the same token lights together with the mark.
- Hit areas are padded for you (`addHits()`) to at least 24 px on screen, so a thin line or a 14° wedge is still easy to hover; never draw your own. Unparted ink is fixed ground: it cannot be lit and has no card.

| call | use; key options |
|---|---|
| `L.axes(S, { x, y, w, h }, { x: { dom, ticks, label, fmt, at }, y: {...}, tickSize, w, over })` | quiet axes, at most 4 ticks an axis; returns `{ sx, sy, box }` (data → figure units). Keep the box `1.0–1.5 : 1` |
| `L.disc(S, x, y, r, { color, hollow, tone })` | data point; under 13 units use `Booster.dot(S, x, y, r, { color })`, a true circle |
| `L.line(S, x1, y1, x2, y2, { color, w, dash, cap })` | `w` in units; `dash: [12, 10]`; `cap: 'butt'` for bars and drops |
| `L.path(S, pts, { color, w, dash, closed, fill, cap, wobble })` | curve or outline; `wobble: 0, cap: 'butt'` for exact joins; a function is `X.G.fn(f, x0, x1, n)` mapped through `sx`, `sy` |
| `L.arrow(S, x1, y1, x2, y2, { color, w, head, bend })` | a vector is an arrow; never an arrow that means "then" |
| `L.arc(S, cx, cy, r, a0, a1, { color, w, dash })`, `L.angle(S, cx, cy, a0, a1, { r, color: 'a1', right, label })` | circle or arc; filled angle wedge (`right: true` = square corner) |
| `L.block(S, x, y, w, h, { color, tone, seed })`, `L.poly(S, pts, { color, tone, seed })` | filled rectangle from top-left; filled polygon (a plane, a region). `tone < 1` = a clean wash |
| `L.label(S, text, x, y, { size, anchor, caps, color, alpha })` | name; CAPITALS unless `caps: false` (values, units, symbols). Sizes 20–30 |
| `L.num(S, text, x, y, { size, anchor, color })` | the hero number, 84–112; one a frame |
| `L.eq(S, tex, x, y, { size, anchor })` | KaTeX in a figure, 30–40; still layer only |
| `L.brace(S, x1, y1, x2, y2, { side, depth, label, size })`, `L.dim(S, x1, y1, x2, y2, text, { side, off, size })` | brace over a span; a measured span with its value |
| `L.table(S, { cols, rows, x, y, colW, rowH, size })` | headless grid for an array drawn inside a figure: returns `cell(r, c)`, `row(r)`, `col(c)` boxes and `draw(o)`. A reading table is HTML `.bk-table` |

Also there, with their `fable-video` signatures: `L.cells`, `L.unit`, `L.gap`, `L.along`, `L.chip`; and for a drawn real object `L.figure`, `L.within`, `L.texture`, `L.shade`, `L.shine` (`ADV.md`). `X.G`: `move`, `turn`, `scale`, `tween`, `centroid`, `regular`, `along`, `frame`, `box`, `rect`, `ellipse`, `fn`, `cam3d`. `X.K`: `stat` (`normPdf/Cdf/Inv`, `tPdf/Cdf/Inv`, `chi2Pdf/Cdf/Inv`, `binomPmf`, `erf`), `sim(start, next, count)`, `onCurve(pts, u)`, `rng(seed)`.

**True-shape brackets** (no kit call; two lines): `L.path(S, [[x0 + 12, y0], [x0, y0], [x0, y1], [x0 + 12, y1]], { w: 4, wobble: 0, cap: 'butt' })`, its mirror at `x1`, values as `L.label(..., { caps: false })`, and a shape tag (`'6 × 1'`, size 22) beside it. Pink for the one slice or pairing the step is about.

**3D** (read `ADV.md` first). `cam3d: { yaw: -36, pitch: 24, k: 1, cx, cy, persp: 900, presets: [{ label: '3/4 view', yaw, pitch }, { label: 'Face plane', yaw, pitch }, { label: 'Reset', yaw, pitch }] }` on a figure gives `X.cam` (`project(p) -> [sx, sy, depth]`, `splitDepth`, `rot`, `turn`), pointer orbit (yaw free, pitch held to ±80°), arrow keys (±10°), `R` to reset, and the preset pills in a `.bk-cam-bar` under the figure. Cards pause while the reader drags.

## 5. Interactive craft

An instrument answers one "what if" that the prose then explains: one object, a few knobs, named stops, a witness.

```html
<div class="bk-instrument" id="inst">
  <div class="bk-instrument-visuals"><div class="bk-plot" id="fig-knob"></div><div class="bk-dial" id="fig-dial"></div></div>
  <div class="bk-panel">
    <div class="bk-witness"><div><span class="bk-wit-label">Pattern <span data-sym="r">r</span></span><span class="bk-wit-num" id="out-r">—</span><span class="bk-wit-note">the angle between the arrows</span></div></div>
    <div class="bk-knobs"><div class="bk-knob"><label class="bk-knob-name" for="knob-a">Scale <span data-sym="a">a</span></label><span class="bk-range"><input type="range" id="knob-a" min="-2" max="3" step="0.05" value="1"></span><output id="out-a" for="knob-a">×1.00</output></div></div>
    <div class="bk-stops" role="group" aria-label="Named settings"><button type="button" class="bk-pill" data-a="1">Matched</button><button type="button" class="bk-pill" data-a="2">Stretch alone</button><button type="button" class="bk-pill quiet" data-a="1">Reset</button></div>
  </div>
</div>
```

```js
onBoot: ({ data: D, figs }) => {
  const el = document.querySelector('#knob-a');
  const set = (a) => { const t = D.at(a); el.value = a;         // one pure function in the data script gives every live value
    [figs.knob, figs.dial].forEach(f => f.update({ a }));       // redraws only each figure's live layer
    document.querySelector('#out-r').textContent = t.r == null ? '—' : Booster.fmt(t.r, 2);
    document.querySelector('#out-a').textContent = '×' + Booster.fmt(a, 2); Booster.card.refresh(); };
  el.addEventListener('input', () => set(+el.value));
  document.querySelectorAll('#inst .bk-pill').forEach(p => p.addEventListener('click', () => set(+p.dataset.a)));
  set(1);
}
```

- **Show what the prose claims.** If the text says "the angle stays frozen while the gap grows", the frozen thing is on screen and live: a companion figure in `.bk-instrument-visuals`, synced to the same state. A claim the reader cannot watch is said, not shown.
- **Still and live.** `draw` prints axes, labels and ghosts once. `live` prints only the marks that move. Keep a `live` pass under 15 ms: plain `L.label` text, no `L.eq`, no layout, no loops over hundreds of marks. (Maths built at drag time also keeps the KaTeX runtime in the page, about 269 KB.)
- **Edge cases are part of the lesson.** Let the knob reach the settings the prose works (`0`, a negative value, the extreme). At each, every read-out is a number or an honest `—` with a note ("flat line · 0/0"). Never `NaN`, `Infinity` or `undefined`. A mark that leaves the plot is drawn as a ring at the edge and says so in its tip.
- **Named stops carry the argument:** 2–4 pills, each a setting the text walks one at a time, plus a quiet `Reset`; values come from the data script, so text, pill and figure agree. No sentence rewrites itself during a drag: only the figures, the witness and the knob read-outs change.
- **Never:** a quiz, a guess box or a "predict" button in or beside a figure; a live `<feTurbulence>`; anything that animates by itself. For a think-first moment, write it as prose ("before you press it, check the signs at S1 and S6") and let the knob answer.

## 6. Layout and restraint

- **Open paper.** No cards, panels, tinted backgrounds or rules around text. A figure prints straight on the page's paper; plots are lines on open paper (fill objects and amounts, never the ground under a curve). Side facts go into a tip or the colophon, not a box under the figure.
- **A centred, symmetrical column.** Blocks sit on the grid the classes give them. Do not set widths, margins or inline styles.
- **One pink role per frame.** The rival, the residual, the angle: pick one and keep it for the whole spread. Pink fill is for a small component that *is* the thing (an angle wedge, one answer cell). Draw pink first where inks overlap, so the overlap prints plum.
- **Labels on clear paper,** a quarter of their height from any line, dot or circle, beside the mark and never on it. Check the extremes of every knob and every camera preset, where labels collide first.
- **Tables answer one question,** and the caption says the answer. At most 4 columns and 7 rows, one number a cell, units in the header, one precision a column. A table never repeats the figure beside it. More columns means a strip, a second table or a figure.
- **A frame hands over cleanly.** No arrows between objects, no flowchart of panels. To keep the thread, one small muted label at the top of the stage may carry the last result ("from before · MSE 0.06").

## 7. Tool output

Every command prints at most 40 lines; a failing line ends in `| fix: <what to change>`. Exit `0` ok, `1` lint, check or build failure, `2` usage or environment.

**`fable-lecture plan <id> [--profile <learner.json>]`** (under 1 s, no browser): runs the data script and `verify()`, resolves every `@KEY@`, checks every symbol and part reference, prints profile hints, and writes `out/<id>/prose.md`: the lecture as a first-time reader meets it (brief, prose, notes, tables, equations with numbers filled, captions, symbol glossary, check-in).

**`fable-lecture check <id> [--only v1440,v390] [--theme day|night]`** (about 15 s): loads the page offline at 1440, 1024, 768 and 390 px wide, steps every spread and layout mode, sweeps every knob and stop, orbits every 3D figure, opens cards, and writes four sheets: `sheet-desktop.png` (sections), `sheet-frames.png` (every frame, lit, plus the three layout modes), `sheet-interactive.png` (knob stops, a turned 3D view, two open cards), `sheet-mobile.png`. Each tile is stamped `OK`, `WARN` or `FAIL` with its rule names. `fable-lecture sheet <id> [--only frames|interactive]` redraws sheets only.

**`fable-lecture build <id> [--theme day|night] [--keep-katex]`**: runs `plan`, then `check`, then writes one offline single-theme `out/<id>/<id>.html`. It writes nothing while any `FAIL` remains.

| FAIL (must fix) | means |
|---|---|
| `missingData`, `missingVerify`, `dataVerify`, `randomData`, `nanNumber` | no data script or no `verify(d)`; the script or `verify` threw; it used `Math.random`; a `numbers` value is not finite or is empty |
| `consoleError`, `pageError`, `externalRequest`, `failedLoad` | a script error or `console.error`; any `http(s)://` request or a load that failed offline |
| `katexError`, `rawTex`, `unresolvedKey` | TeX did not render, raw `\frac` or `\s{` is visible, or an `@KEY@` is left |
| `brokenSym`, `brokenPart`, `brokenLink` | a `\s{id}` or `data-sym` not in `symbols`; a `data-fig` or `data-part` that matches no figure or `S.part`; a linked word that lights nothing |
| `hOverflow`, `clippedText`, `eqOverflow` | the page scrolls sideways at some width or layout mode; text or an equation is cut by its container (split a long equation across lines) |
| `textOverlap`, `textOnLine`, `textOnFigure`, `textSpill`, `cutText` | in a figure, at rest and at knob extremes: two texts collide; a line runs through text; a label sits on a drawn object; a word leaves its plate; text is cut by the figure edge |
| `lowContrast` | text under 4.5 : 1 (display 3 : 1), or any pink text |
| `dupSvgId`, `liveSvgFilter` | two figures share an id; a live `<feTurbulence>` or `<feDisplacementMap>` |
| `interactiveError` | a knob, stop or orbit throws, prints `NaN`, `Infinity` or `undefined`, fails to update the witness or figure, or a sync averages 20 ms or more |
| `tinyHitTarget` | a hover target under 16 px on screen (remove `hitPad: false` or enlarge the mark) |
| `themeLeak` | a theme or equation-size switcher, the wrong theme, or equations not at `+4 px` |
| `quizInFigure` | a quiz or predict `<button>` or `<input>` inside a figure |
| `centeringSkew` | the reading column or a full-width block sits more than 2 px off the page centre |

| WARN (judge against the sheet) | means |
|---|---|
| `hoverCoverage` | under 60 % of a figure's primary parts carry `sym` or `tip` |
| `crowdedFigure`, `tallStep` | more than 2 axis groups or 28 texts in one figure (split into frames); a step taller than 1.25 screens (split it, or move the reasoning to the column) |
| `smallHitTarget`, `textNearLine`, `textNearFigure`, `aspectRatio` | a hover target of 16–24 px; a line or a drawn object close to a label; a plot box far from `1.0–1.5 : 1` |
| `underlineBudget`, `underlineHeavy`, `tableWide` | more than 2 linked words in a paragraph, or maths inside one; more than 4 columns in a `.bk-table` |
| `profileLevel0Terse`, `missingRefresher`, `unansweredConfusion` | a level-0 rung treated in one short step; a level-1 rung with no `.refresh` before first use; a listed confusion never answered |
| `staleLingo`, `hardcodedNum`, brief hints | stock hype or filler; a typed decimal that duplicates a `numbers` value; a brief key (`question`, `answer`, `rungs`, `toy`, `breaks`, `matters`) or its section is missing |

A `WARN` is a hint. Keep the choice when the sheet shows it reads well, and say why in the report.

## 8. Engine facts

- All figures mount at boot, including frames not yet on the stage. A figure id is used once; two views of one idea are two figures sharing a draw helper.
- `update(patch)` on a figure with `live` redraws only the live layer; without `live` it redraws everything. `Booster.figs.<id>` also has `redraw()`, `light(part)`, `hover(part)`, `state` and, with `cam3d`, `setView({ yaw, pitch }, true)`.
- A symbol whose `value` is a function is re-read on `Booster.card.refresh()`, so a pinned card stays true under a knob.
- The data script runs alone in Node during `plan`: no `Fable`, no DOM. Type a toy's numbers, or write a tiny seeded generator. `verify()` must not call the functions it checks: recompute with a plain loop, as the skeleton does. Pick toy numbers that survive rounding (a shown `1.22² = 1.48` must hold at the printed precision).
- Night is the same source built with `--theme night`. If a figure must differ, branch on `X.night`, never on a colour.
- Series and shared files: `series: <slug>` in the brief loads `series/<slug>-shared.js` before the data script, and `use: a.js, b.js` loads other project scripts (paths from `lectures/`). A later part recalls an earlier part's rungs in one line (level 2 or higher).
