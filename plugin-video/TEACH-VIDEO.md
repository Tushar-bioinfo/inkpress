# Inkpress Video Teaching Guide (`TEACH-VIDEO.md`)

Read once with `SKILL.md` before writing `SPINE.md`, `assets.js` or `episode.json`. This guide holds judgment; lint fix messages carry every number limit and its fix.

**Golden Rule:** little text on screen never means little information. Draw a real picture of what is happening (crisp, registered `S.g({ reg: true })`), move it while the voice explains it, and talk like a calm friend.

## 1. Think First: the Teaching Brief

`ink video init` opens `SPINE.md` with this Brief. Fill all 6 lines before any file, and show them at STOP 1.

1. What is really happening, in my own words?
2. What wrong guess does a beginner make?
3. What will the viewer see that shows the guess is wrong?
4. One everyday picture: why does it behave like the math, and where does it stop working?
5. What real situation does this live in?
6. The arc: question -> surprise -> payoff -> where it breaks.

Then answer 5 yes/no checks honestly. Rework the plan until every answer is good:
- Would a tired viewer lean in at second 5?
- Is there one drawn object they would remember tomorrow?
- Does every number have a place on screen?
- Is exactly one thing lit per sentence?
- Is any scene just a chart with labels? (must be no)

## 2. Voice: a Friend Over Coffee

- **Who you talk to:** a half-tired friend who would rather not study right now. Open on a real tension ("this is the exact spot where most people grab the wrong number"), use full, slightly wordy human sentences, and never read bullet points aloud.
- **Natural Flow rule:** explain each pointed piece in connected talk: what it means, its job, how it links to the last piece, and a bridge to the next ("so we have this, which does that, and right next to it sits..."). Between points, a calm `[pause point]` (`1.3 s`) lets the eye land without breaking voice flow.
  - BAD (clipped fragments written to tick a box): *"First, the error: how far we miss. Then, a penalty. Lambda: how hard it pulls."*
  - GOOD: *"The first part is the error, which is simply how far our line misses the dots, [pause point] and right next to it we add a penalty, a second charge for using big weights."*
- **Check-ins by purpose:** vary them and never repeat one as a tic (at most one *right?* per episode).
  - check: "does that match what you'd expect?"
  - notice: "look at the right edge for a second"
  - predict: "before I slide it, guess which way the fence goes"
  - reassure: "if this feels slippery, that's normal; it gets clearer in a moment"
  - reframe: "here's another way to see it"
  - surprise: "and this is the part that caught me off guard"
- **Real terms, earned:** terms under `ink learner show` `skip` (`knows >= 2`) are assumed. Every other term goes show a real toy amount -> say it in plain words -> name the real term and unpack it ("what I mean by that is...") -> write the symbol.
- **Pace:** `calm-tutor` (`af_heart`, `rate: 0.87`). Beats of 3-5 sentences, split on `[pause 0.7]` (short), `[pause point]` (`1.3 s`, after each pointed piece) and `[pause breath]` (`1.7 s`, end of an idea). Play `--format clip --first 1` to feel it.
- **No hype or roadmaps:** never "amazing", "powerful", "magic", "let's dive in", "in this video we will".

## 3. Teaching Discipline

**5-move beat:** (1) hook a wrong guess -> (2) show a real toy amount in plain words -> (3) name and unpack the term -> (4) walk the logic or math -> (5) prove it on screen by moving the picture.

**Point -> name -> explain naturally -> `[pause point]` -> move.** The voice points at one thing, focus and camera arrive with the words, and the pause lets the eye land.
- **Equations, term by term:** light the whole equation first, then one term per sentence, saying what each term means and does.
- **Axes before curves:** say what `x` measures, then what `y` measures, before reading any shape.
- **Every plugged-in number** says what it is and where it came from on screen: `provenance: { symbol, meaning, from: "part:key" }` links the slot to its source key and flies the `symbol` from source to slot (`value: "{toy.a}"` flies the number). Reveal the source first and keep it in frame.
- **Never jump input -> output:** show the step doing the work (`shows[]` with `cutaway: true`, or a `cut` to the mechanism and back).
- **Scene 1 (`<= 45 s`):** a concrete situation and a question, no cold Greek, no spoilers. Before a hard turn, a predict stop: `think: { prompt, target }` or `stop: true`.
- **4 angles** (`meta.angles`): logical, mathematical, visual, geometrical, each mapped to a beat.

## 4. Camera & Attention

| Verb | Meaning |
|---|---|
| `center` | one thing alone, centred |
| `lean` | camera moves in on one part, one piece of it lit |
| `walk` | the light moves piece to piece with the voice, same zoom |
| `back` | pull out; the piece just discussed stays lit |
| `cut` | switch to another picture (and later back), or move on |

- **Default per idea:** `center -> lean -> walk -> back -> cut`.
- **Zoomable parts:** give the equation, the hero picture and the context their own small parts, none near full page. A lean must reach `>= 1.08×`; a no-op zoom is a lint error ("give it its own smaller part"). For one piece of a big plot, frame by key: `frame: "plot:xAxis"`, with `anchors["plot:xAxis"] = { x, y, w, h }` in `assets.js` (else it frames the whole part).
- **Lean crops:** a `lean` fades parts more than 20% outside its frame; stay wide (`back`, then `walk`) while a source is cited, an item rejected or a twin lit.
- **One thing per sentence:** one focus key per clause. One key = one place (`spotOnePlace`): never reuse a key on a caption or arrow somewhere else; split it into its own key.
- **Several targets:** list them in speech order; the engine lights them one at a time (`>= 1.5 s` slots). They light together only when each was already met alone in this scene, or when you declare `twins: ["eq:w2", "band:bead"]` for two views of one thing.
- **Releases:** never author one at beat end; focus holds through cuts/end (engine drops pre-cut, pre-end or `< 4.2 s` releases).
- **Layout:** one hero per scene, `<= 2` boxed panels, retire what is finished (`retire`, `replace`, `solo`, `dockChip`). Nothing behind text: no tape, patches, capsules or wireframe boxes (`S.plotBox` is invisible).

## 5. Pictures You Draw

**Mechanism -> everyday picture** (plain everyday objects only; no physics or math-heavy comparisons):

| Mechanism | Everyday picture |
|---|---|
| pull back toward zero | rubber bands tying beads to a post |
| split into shares | cutting a paper strip; filling jars |
| trade-off | a see-saw |
| yes/no cutoff | a fence or a gate |
| filtering | a crowd squeezing through a sieve |
| step-by-step improvement | a ball rolling downhill |
| exponential stretch | a ramp that launches values upward |

The Brief's everyday picture is **drawn for your topic** unless a library prop already fits. Charts stay as the measuring view that the picture maps onto.

**Draw your own asset in 4 steps** (custom drawing is the default):
1. **Shape:** in `assets.js`, a part's `draw(S, pState, ctx)` is plain JavaScript. Build shapes from point lists or an SVG path `d` string with `S.path` / `S.poly`, plus `S.circle`, `S.arc`, `S.wedge`, `S.brace`.
2. **Colour:** `fill: 'crayon'` with pen tokens `c1`-`c4`; outlines get the 4B pencil automatically.
3. **Focus:** spread `ctx.spot('key')` into each piece so it lights or dims with the voice; drive motion from `ctx.subSpeech`.
4. **Reuse (optional):** `Ink.part('name', (S, params, size) => ...)` registers an episode-local prop. Props get `(S, params, size)` (`params` = options + `spot`, `prefix`), never `(S, pState, ctx)`; call inside `draw` (starter kit below), never as `draw`.

```js
function drawBand(S, pState, ctx) {            // beads tied to a post by rubber bands
  const pull = ctx.subSpeech(0.3, 0.9, 'io');    // the voice is the clock
  const x = 1500 - 700 * pull;                   // bead slides home as the band tightens
  S.path([[360, 520], [x, 540]], { c: 'c3', w: 7, ...ctx.spot('band') });
  S.poly([[330, 470], [390, 470], [390, 610], [330, 610]], { c: 'ink', fill: 'crayon', ...ctx.spot('post') });
  S.circle(x, 540, 46, { c: 'c2', fill: 'crayon', ...ctx.spot('bead') });
}
```

**Starter kit** (`S.part(name, x, y, size, { spot: ctx.spot, prefix })` inside `draw`): `rubberBand`/`spring`, `seesaw`/`balance`, `fence`/`gate`, `jar`, `tokenCards`, `peopleGrid`, `dial`, `gauge`, `lamp`, `photon`, `atom`, `cuvette`, `wheel`, `ladder`, `medallion`. Never drop in outside SVG or image files (`S.svg` and `S.image` do not exist).

## 6. Look: Pens, Focus, Wrong Answers

- **Rose = 4 duotone pens only** (`rosePensOnly`): `P1` old purple `#6A4BA8` over indigo `#2B1A4F` (ink, axes, frame), `P2` hot pink `#FF5FA2` / oxblood `#6B0F2E`, `P3` lilac `#C9A0FF` / deep violet `#3D1E7A`, `P4` lavender `#D9C2FF` / magenta `#C2187E`. Use `c1`-`c4`; a raw hex snaps to the nearest pen. Focus never changes a colour: the lit item's under-print rises `0.85 -> 1.00`, no breathing; everything else fades to `0.30` with a fixed `2.5 px` blur (`focusBlurOnlyDimmed`; the lit item and structure never blur).
- **Night = N1 Quiet Halo:** text and equations get one soft halo in their own hue; shapes (curves, arrows, dots, bars, cards) get two own-hue layers around a lit core. No cream haze, no shimmer underline, no breathing (`nightNoShimmer`, `nightNoBreathe`). Keep crayon fills; hatching stays for blocked or negative areas.
- **Wrong answers = margin bracket:** mark `rejected: 1` (optional `rejectNote: '...'`) on an `S.*` item in `assets.js`; a beat or subCue takes part ids, `"rejected": ["part"]` or `[{ "id": "part", "note": "..." }]`, never `1`. The engine draws a `c2` 4B bracket `34 px` to the left, steps the item back to half strength and unlit (`live: 0`). Leave left margin; at most 1 per scene. Never draw strikes, X marks or lines through text (`noCrossOrStrike` fails).
- **Type:** labels `48 px` default, `S.math` `>= 60 px`, nothing under `34 px`; bare crayon labels with at most one short leader.

## 7. Motion Cheat Sheet (`draw(S, pState, ctx)`)

- `ctx`: `t`, `numbers`, `beat`, `beatT/Dur/P`, `speechP`, `clause`, `clauseIdx/T/Dur/P` (clauses split on every `[pause ...]`).
- `ctx.sub(a, b, ease)` = 0->1 over beat fraction `a..b`; `ctx.subSpeech(a, b, ease)` = same over speech. Eases `'lin'|'io'|'out'|'in'|'back'|'spring'`.
- `pState`: `t`, `age`, `prog`, `enteredAt`, `nextRetireAt`, `effA` (pass as `a`).
- Never invent timing props (`ctx.progress`, `pState.progress`, `ctx.time`).
- `ctx.motion` (`Ink.motion`): `subSpan`, `tweenValue` (numbers counting), `followCurve`, `morphPts`, `stepPath` + `drawStepPath` / `drawRollAlong` with `drawMarker(S, st)` (`st.x, st.y, st.angle, st.scaleX, st.scaleY`).
- `Ink.fx` from a subCue, `"cues": [["fx", "travel", "<part>", { "to": "<part>" }]]` (run by `Ink.cue.compile`): `travel`, `trace`, `sweep`, `pulse`, `pop`, `morphShape`, `rollAlong`.
- Attention: `ctx.spot(key, opts?)`, `ctx.live`, `isFocused`, `dim`, `focusKeys`, `hasSubFocus`; `\focus{key}{expr}` inside `S.math`.

## 8. Three Co-Written Examples (pattern, not template)

They show depth, flow and camera rhythm. Build the picture native to your own topic.

### 8.1 Statistics: where the 5% goes (`t`-test tails)
> "Before we open any table, let's slow down on one small choice, because this is where most people grab the wrong number. [pause 0.7] We want a ninety-five percent interval, so five percent is left over, and that leftover lives out in the thin ends of this curve, the tails, which are just the places our sample would land only rarely. [pause point] If we pushed all five percent into the right tail, that would be a one-sided cutoff, which means we only guard against missing in one direction, so the fence can sit close in."

> "But think about our fourteen resting pulses: they average sixty-three point three, and the true average could sit above that or below it. [pause point] Because we can miss on either side, the interval has to be two-sided, which just means we split the five percent fairly, two and a half percent in each tail. [pause point] And watch the right fence as its slice thins: half the area only fits further out in the corner, so the fence slides outward."

> "Now the table pays this off. [pause 0.7] Row thirteen is our degrees of freedom, which here is just our fourteen people minus one, and under five percent in one tail it reads one point seven seven one. [pause point] That is the one-sided number, and here it's a trap: use it on both sides and five percent sits in each tail, ten percent is gone, and the middle shrinks to ninety, not ninety-five. [pause point] So we set it aside and step to its neighbour, two point one six zero, under two and a half percent, our critical value, the fence that leaves exactly ninety-five percent in the middle."

Shots: `center` the `t(13)` curve, `95%` lit -> `lean` the right tail, all `0.05` lit, fence close in -> `back`. Beat 2: `center` `x̄ = 63.3`, `higher?` / `lower?` arrows -> `cut` to the curve: `walk` as half the wedge glides left (two `0.025` wedges) -> `lean` the fence sliding out -> `back`. Beat 3: `cut` to the table -> `lean` row 13, `1.771` lit -> `cut` to the curve with `0.05` shaded in both tails while the middle stamps `90%` -> `cut` back, `rejected` on `1.771` (`rejectNote: "only 90%"`) -> `walk` to `2.160` -> `back`.

### 8.2 Language models: word cards and a temperature dial (softmax)
> "Picture a phone finishing the sentence 'the cat sat on the', with three word cards waiting: mat, roof and moon. [pause 0.7] Before it picks, the model gives each card a raw score, four for mat, two for roof and one for moon, [pause point] and these raw scores, called logits, are just points that don't add up to anything yet, so you can't roll a weighted die with them. [pause point] To turn them into chances, softmax sends each score up a ramp, e to the power of the score, which launches bigger scores much higher, so four lands at fifty-four point six, two at seven point four, and one barely leaves the ground at two point seven, [pause point] and when we share those out of their total, mat gets eighty-four percent, roof eleven and moon four."

> "Now there's a dial on the side called temperature, and every score gets divided by it before the ramp. [pause 0.7] Turn it down to one half and the scores double to eight, four and two, so the ramp throws mat far ahead and it takes ninety-eight percent, [pause point] which is why low temperature feels safe and a bit robotic. [pause point] Turn it up to three and the scores squeeze down to one point three, point seven and point three, so the ramp can't separate them much, [pause point] and the chances even out to fifty-three, twenty-seven and twenty percent. [pause point] Entropy measures that spread, which just means how unpredictable the pick is, and with this much spread the phone now and then says the cat sat on the moon."

Shots: `center` the word cards -> `lean` the card scores, one score lit per sentence -> `cut` to the drawn ramp, scores launching (`travel`) -> `cut` back to cards filling like jars (`84 / 11 / 4 %`) -> `back`. Second beat: `center` the dial -> `walk` dial `-> 0.5`, scores doubling -> `cut` to the ramp -> `cut` back, cards `98 / 1.8 / 0.2 %` -> `walk` dial `-> 3` -> cards `53 / 27 / 20 %` -> `back` to the dial and cards.

### 8.3 Medicine: 100 patients and a sliding fence (ROC curve)
> "Suppose a clinic says its new blood test is ninety-five percent accurate. [pause 0.7] Here are a hundred patients, and only five of them are really sick, [pause point] so a lazy test that calls everyone healthy is also ninety-five percent accurate while catching nobody. [pause point] That's why we line the patients up by their blood score instead, healthy ones mostly on the left, sick ones mostly on the right, and look at where the two crowds overlap."

> "To say yes or no we drop a fence, our decision threshold, and everyone right of it gets flagged. [pause 0.7] Slide the fence left and we catch more of the sick crowd, which we call sensitivity, the share of sick people we catch, [pause point] but the same slide flags healthy people too, the false alarms. [pause point] Now look at this second picture, the ROC curve, which is a map of every fence we could pick: along the bottom the false-alarm share, or false positive rate, and up the side the caught share, the true positive rate. [pause point] With the fence far right we flag nobody, so the dot starts at zero, zero, and each notch to the left moves it up and to the right, tracing an arch. [pause point] The area under that arch is the AUC; near one means the crowds barely overlap, and when the crowds sit right on top of each other the arch sags onto the diagonal, one half, which means the test is guessing."

Shots: `center` the `peopleGrid` (5 sick) -> `lean` the 5 sick pips -> `cut` to the two crowds -> `lean` the overlap. Second beat: `center` the fence -> `walk` the fence left in notches -> `cut` to the ROC axes beside the crowds (`to: ["crowds", "roc"]`, fence kept): `walk` `x` axis, then `y` axis -> `walk` the dot as it climbs (declared `twins` with the fence) -> `back` with the area washed in.

## 9. BAD -> GOOD: a Real Cold-Run Beat

**BAD** (Sprint 4 L2 penalty scene, 0:20): six stacked text lines on one full-page part ("Before (λ = 0): w² = 31.81", a bar, "Penalty = 2 × 31.81 = 63.62", an arrow, "Penalty squeezes weights toward zero", "After (λ = 2): w² = 0.38"). The voice said *"To stop that, we add an L2 penalty: lambda times each squared weight"* in one breath; keys `lam` and `w` lit together, and `lam` was reused on the arrow and caption, so 4 things glowed. The part filled the page, so the zoom resolved to `1.00×`. It is a slide, not a picture.

**GOOD** (two beats, everyday picture = beads on rubber bands):
> "So here's the full cost we're trying to keep small. [pause point] The first part is the error, which is simply how far our curve misses the four dots, [pause point] and right next to it we add a penalty, a second charge for having big weights. [pause point] Inside the penalty sits lambda, the knob for how hard we pull, [pause point] and it multiplies w squared, each weight squared, so a big weight costs far more than a small one."

> "Think of each weight as a bead tied to zero by a rubber band. [pause point] With lambda at zero the band is slack and charges nothing, so the beads drift out until their squares add up to thirty-one point eight one. [pause point] If we turned lambda up to two and left those beads where they are, the penalty would be two times that, sixty-three point six two. [pause point] Refitting lets the band pull them back in to point three eight, so the penalty drops to point seven six."

Baseline: `63.62` = the old weights (`w² = 31.81`) **with `λ = 2` on**, before refitting (`w² = 0.38`, penalty `0.76`).

Shots: `center` the equation (its own small part) -> `lean` with `eq:err` lit -> `walk` `eq:pen` -> `walk` `eq:lam` -> `walk` `eq:w2` -> `back` (w² stays lit). `cut` to the drawn band, `eq` kept small beside it (`to: ["band", "eq"]`) -> `lean` the slack band, beads far out -> `back`, then `walk` to the knob (`provenance: { from: "eq:lam", value: "λ = 2" }` flies it in, `eq` in frame; default flies `symbol`) -> `walk` the band as it tightens, beads close in.

## 10. Package & `episode.json` Skeleton

`<ep>/`: `episode.json`, `SPINE.md` (Brief first), `toy.mjs` -> `numbers.json`, [`facts.json`], `assets.js` (`{ kind, box, draw, math?, autoGlow? }`), `narration/`, `audit-gate6.json`, `out/`.

```json
{
  "meta": { "id": "topic-p1", "title": "Core question", "part": 1, "shape": "build-by-hand", "style": "build-and-break", "prereqKnows": { "core": 1 }, "angles": { "logical": ["s02.a"], "mathematical": ["s02.a"], "visual": ["s02.b"], "geometrical": ["s02.b"] } },
  "series": { "part": 1 },
  "audio": { "preset": "calm-tutor", "engine": "kokoro", "voice": "tutor", "rate": 0.87, "adaptiveWpm": true },
  "scenes": [{ "id": "s02", "beats": [
    { "id": "s02.a", "concept": "core", "formulaPart": "eq",
      "narration": "Here's the whole recipe we want to keep small. [pause point] The first part, {toy.a}, is what we measured on the toy, [pause point] and right next to it {toy.b}, read off its knob, tells us how hard we push back, [pause point] so together they land on {calc.y}.",
      "shows": [{ "claim": "the whole recipe", "target": "eq", "at": "clause:0" }],
      "subCues": [
        { "at": "clause:0", "shot": { "verb": "center", "target": "eq", "focus": "eq" } },
        { "at": "pause:0:mid", "reveal": "toy" },
        { "at": "clause:1", "shot": { "verb": "walk", "focus": "eq:a" }, "provenance": { "symbol": "a", "meaning": "what we measured", "from": "toy:a" } },
        { "at": "clause:2", "shot": { "verb": "walk", "focus": "eq:b" }, "provenance": { "symbol": "b", "meaning": "how hard we push back", "from": "toy:b" } },
        { "at": "clause:3", "shot": { "verb": "lean", "target": "eq", "focus": "eq:y" } }
      ] },
    { "id": "s02.b",
      "narration": "Now watch the picture do the same job. [pause point] The easy guess would be {calc.trap}, [pause point] but that leaves the bead far from home, [pause point] while {calc.y} pulls it right back in. [pause point]",
      "shows": [{ "claim": "mechanism", "target": "picture", "cutaway": true, "at": "clause:0" }],
      "subCues": [
        { "at": "clause:0", "shot": { "verb": "cut", "to": "picture" } },
        { "at": "clause:1", "reveal": "trapCard", "shot": { "verb": "walk", "focus": "trapCard" } },
        { "at": "clause:2", "shot": { "verb": "walk", "focus": "picture:trap" }, "rejected": ["trapCard"] },
        { "at": "pause:2:start", "replace": { "out": "trapCard", "in": "eq" } },
        { "at": "clause:3", "shot": { "verb": "walk", "focus": ["picture:bead", "eq:y"] }, "twins": ["picture:bead", "eq:y"] },
        { "at": "pause:3:mid", "shot": "back" }
      ] }
  ] }],
  "class": { "...": "keep the 9 sections ink video init writes" }
}
```

It lights the whole `eq`, then one key per clause; reveals `toy` and `trapCard` before using them; stays wide while `toy` is cited, `trapCard` rejected and the twin lit; swaps the card for `eq` (`replace`) so `eq:y` is on screen; keeps `<= 2` panels. Keep `eq` symbolic (`toy` holds numbers); numeric re-entry needs operand `provenance` with `from` visible on screen.

Class page (`out/class.html`): 9 offline sections in `rose` + `night`, varied layouts, live knobs, `.mk` sync, mobile `>= 820 px`.

## 11. Gate 6 Audit & Final Checks

`ink video audit <ep> --check-gate6` needs `<ep>/audit-gate6.json` from a fresh-eyes reviewer:

```json
{ "schemaVersion": 2, "verdict": "PASS", "reviewer": { "model": "<model>", "role": "fresh-eyes critic" }, "unresolvedHigh": 0, "defects": [],
  "pillars": { "sayItShowIt": "PASS", "firstPrinciples": "PASS", "qualifiedNaming": "PASS", "calmPacing": "PASS", "fullPlateCraft": "PASS", "l3ClassFidelity": "PASS", "zeroImagination": "PASS", "fourAngleIntuition": "PASS" } }
```
- `sayItShowIt`: picture moves with the words (`±0.25 s`), no spoilers, a rejected item reads clearly through its margin bracket.
- `firstPrinciples`: toy -> provenance, `<= 3` ideas, shows where it breaks, `reachBack` on `part >= 2`.
- `qualifiedNaming`: each term shown and unpacked before it is named ("of what?").
- `calmPacing`: natural flow, point-pauses, the 1-minute clip, clean VTT.
- `fullPlateCraft`: one hero, one thing lit per sentence, lean + back in every scene, drawn picture, nothing behind text.
- `l3ClassFidelity`: 9 sections, live knobs, no stretched layouts.
- `zeroImagination`: no static chart under a "watch it move" sentence; `>= 1` cutaway.
- `fourAngleIntuition`: all 4 angles proven and mapped.

**Reject on sight:** clipped fragments; a check-in tic; a chart-with-labels scene; several things lit per sentence; a lean that does not zoom; input -> output jumps; a term named before it is shown; strikes or X marks; capsules, patches or wireframe boxes; hype, roadmaps, burned subtitles, `[pause]` leaks in VTT.

**Five-second frame test:** (1) can you find the one lit thing in under a second? (2) is the thing the voice describes moving now? (3) at 25% size, does the picture fill the plate? (4) Riso ink on pastel, no white boxes? (5) does every number have one source on screen?
