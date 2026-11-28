# Inkpress Video Teaching Guide (`TEACH-VIDEO.md`)

Read with `SKILL.md` first; guide holds judgment, lint gives exact limits.

**Golden Rule:** little screen text, rich drawn pictures (`S.g({ reg: true })`), moved by voice, like a calm friend.

## 1. Think First: the Teaching Brief

`ink video init` opens `SPINE.md` with this Brief. Fill all 6 lines before STOP 1.

1. What is really happening, in my own words?
2. What wrong guess does a beginner make?
3. What will the viewer see that shows the guess is wrong?
4. One everyday picture: why does it behave like the math, and where does it stop working?
5. What real situation does this live in?
6. The arc: question -> surprise -> payoff -> where it breaks.

Answer 5 yes/no checks honestly; rework until every answer is good:
- Would a tired viewer lean in at second 5?
- Is there one drawn object they would remember tomorrow?
- Does every number have a place on screen?
- Does every changing number actually change in the drawn picture (sized for the max count), not just a text label?
- Is any scene just a chart with labels? (must be no)

## 2. Voice: a Friend Over Coffee

- **Plain global English (V1/V2):** warm, patient talk non-natives follow on first listen; say "you" (not "a beginner"). Short sentences, one step each; no bullets, idioms, slang, hype, roadmaps ("amazing", "let's dive in"), or camera words ("lean into", "zoom", "cut to", "frame"). Vary openings; no repeat catchphrases.
- **Natural Flow rule:** link each pointed piece in connected talk: meaning, job, link back, bridge ahead; `[pause point]` (`1.3 s`) lands the eye.
  - BAD: *"First, the error: how far we miss. Then, a penalty. Lambda: how hard it pulls."*
  - GOOD: *"First is the error: how far our line misses the dots. [pause point] Next, we add a penalty for large weights."*
- **Check-ins by purpose:** vary them; max one *right?* per episode.
  - check: "does that match what you expect?"
  - notice: "look at the right side for a moment"
  - predict: "before I move it, guess which way the line goes"
  - reassure: "if this feels strange, that is normal; it clears up soon"
  - reframe: "here is another way to see this"
  - surprise: "here is the part that surprises most people"
- **Show, don't assume (V3):** `knows >= 2` (`ink learner show` `skip`) assumed. Else show + speak every term/step before use (no unexplained jargon or unspoken sums): toy -> plain words -> term unpacked -> symbol; math readings ("one minus p"); spell symbols in `pronounce` (`χ²` -> "kai squared").
- **Pace & pauses (P1-P4):** pace by ideas, never drop depth (no word cap; minute cap cuts scope, never middle steps; P4: 60-90 s clip teaches one turn, full single-idea episode can run longer). `calm-tutor` (`af_heart`, `rate: 0.87`). `[pause 0.7]` brief; `[pause point]` (`1.3 s`) + visual move on `clause:i`; `[pause breath]` (`1.7 s`) beat end only, max 1/beat. Check `--format clip --first 1`.

## 3. Teaching Discipline

**5-move beat & D1-D7:** (1) wrong guess -> (2) toy & why -> (3) name & unpack -> (4) middle steps -> (5) build/test rule.
- **D1 One idea/beat (no word cap):** end beat when one idea lands; new beat for next stage/term.
- **D2 Why before result:** speak every `SPINE.md` cause, constraint or invariant behind the result.
- **D3 Every middle step (show, don't assume):** never jump input -> output; show + speak each step/sum/intermediate value; show mechanism (`shows[]` `cutaway: true` or `cut`/back).
- **D4 Honour wrong guess:** state smart wrong guess, why via everyday picture, name failing assumption.
- **D5 Build, then test formula:** build from worked numbers (light equation, then term/sentence), then test one case back in.
- **D6 Missing blocks:** each `knows: 0` term/prereq gets its own beat, shown + spoken before use.
- **D7 Exact numbers & provenance:** tiny `toy.mjs`/`numbers.json` values; plug via `provenance: { symbol, meaning, from: "part:key" }` (source shown first, kept in frame). **Axes & plot grounding:** name `x` then `y`; before reading a new plot, walk 1-2 concrete toy points onto axes aloud, showing how Y comes from the toy objects.
- **Growth drawn, not written:** changing counts/amounts must change in the picture itself (marks multiply/grow/shrink across a field sized for max spoken count, pulling back—never text-only strips).
- **Scene 1 (`<= 45 s`) & Q-B cards:** concrete setup/question, no cold Greek/spoilers. On `think`/`predict`/`compute` (`stop: true` or `think: { prompt, target }`), `prompt` `<= 14` words (max `18` words / `110` chars; auto-wraps), `holds.postSec >= 3.5 s` (defaults `4.5 s` think/predict, `6.5 s` compute). Engine auto-draws Q-B card (Rose `0.35` fade + `1.2 px` blur; Night `0.42`)—NEVER hand-draw question text/banner in `assets.js`; point `think.target` at a visual part.
- **4 angles** (`meta.angles`): logical, mathematical, visual, geometrical, each mapped to a beat.

## 4. Camera & Attention

| Verb | Meaning |
|---|---|
| `center` | one thing alone, centred |
| `lean` | zoom on one part, one piece lit |
| `walk` | light moves piece to piece, same zoom |
| `back` | pull out; last piece stays lit |
| `cut` | switch picture (and back), or move on |

- **Default:** `center -> lean -> walk -> back -> cut`.
- **Zoomable parts:** keep equation, hero and context in small parts (none near full page); lean `>= 1.08×` (no-op zoom fails). Frame plot parts via `frame: "plot:xAxis"` + `anchors["plot:xAxis"]`.
- **Lean crops:** `lean` fades parts > 20% outside frame; stay wide (`back`, then `walk`) while citing source, rejecting item, or lighting twin.
- **One thing per sentence:** one focus key per clause; one key = one place (`spotOnePlace`, never reuse keys).
- **Targets & equation twins:** list targets in speech order (`>= 1.5 s` slots); together only if each met alone earlier in this scene or declared `twins`. Every `shows[]` keyed target (`part:subKey`) and `fx.travel` `{ to: "part:subKey" }` spoken on a clause MUST be lit via `shot.focus` or `shot.twins` (or split with `[pause point]`). When focusing `eq:<k>` / `\focus{k}` while a picture part is visible and fully dimmed, declare `shot.twins: ["<part>:<key>"]` (or `twins: []` to opt out).
- **Releases:** never author beat-end release (engine drops pre-cut/pre-end/`< 4.2 s` releases).
- **Layout:** one hero/scene, `<= 2` panels, retire finished parts (`retire`, `replace`, `solo`, `dockChip`). Nothing behind text (no tape, patches, capsules, wireframes; `S.plotBox` invisible).

## 5. Pictures You Draw

**Mechanism -> everyday picture** (plain everyday objects; no math/physics jargon):

| Mechanism | Everyday picture |
|---|---|
| pull back to zero | rubber bands tying beads to post |
| split into shares | cutting paper strip; filling jars |
| trade-off | see-saw |
| yes/no cutoff | fence or gate |
| filtering | crowd through a sieve |
| step improvement | ball rolling downhill |
| exponential stretch | ramp launching values up |

Draw Brief's everyday picture first; charts only measure it. **Small craft payoffs:** each scene plans >= 1 visual payoff shown rather than told (e.g. spread filling the field as counts rise, ~2 s settle hold).

**Draw your own asset in 4 steps** (custom default):
1. **Shape:** `draw(S, pState, ctx)` builds via `S.path`/`S.poly`, `S.circle`, `S.arc`, `S.wedge`, `S.brace`.
2. **Colour:** `fill: 'crayon'` with `c1`-`c4`; outlines get 4B pencil automatically.
3. **Focus:** spread `ctx.spot('key')` into each piece; drive motion via `ctx.subSpeech`.
4. **Reuse (optional):** `Ink.part('name', (S, params, size) => ...)` (`params` = opts + `spot`, `prefix`; never `(S, pState, ctx)`); call inside `draw`.

```js
function drawBand(S, pState, ctx) { // beads on rubber bands
  const pull = ctx.subSpeech(0.3, 0.9, 'io');
  const x = 1500 - 700 * pull;
  S.path([[360, 520], [x, 540]], { c: 'c3', w: 7, ...ctx.spot('band') });
  S.poly([[330, 470], [390, 470], [390, 610], [330, 610]], { c: 'ink', fill: 'crayon', ...ctx.spot('post') });
  S.circle(x, 540, 46, { c: 'c2', fill: 'crayon', ...ctx.spot('bead') });
}
```

**Starter kit** (`S.part(name, x, y, size, { spot: ctx.spot, prefix })`): `rubberBand`/`spring`, `seesaw`/`balance`, `fence`/`gate`, `jar`, `tokenCards`, `peopleGrid`, `dial`, `gauge`, `lamp`, `photon`, `atom`, `cuvette`, `wheel`, `ladder`, `medallion` (no `S.svg`/`S.image`).

## 6. Look: Pens, Focus, Wrong Answers

- **Rose = 4 duotone pens only** (`rosePensOnly`): `P1` `#6A4BA8`/`#2B1A4F` (ink/axes/frame), `P2` `#FF5FA2`/`#6B0F2E`, `P3` `#C9A0FF`/`#3D1E7A`, `P4` `#D9C2FF`/`#C2187E`. Use `c1`-`c4` (raw hex snaps); pick toy metaphors mapping cleanly to these 4 pens + shape/pattern instead of 7-11 paint colors. Lit keeps hue (`0.85->1.00`, no breathe); rest fade `0.35` + `1.2 px` blur (`focusBlurOnlyDimmed`).
- **Night = N1 Quiet Halo:** text and equations get one soft own-hue halo; shapes get two own-hue layers around lit core. No haze, shimmer, or breathe (`nightNoShimmer`, `nightNoBreathe`); keep crayon fills, hatch negatives.
- **Wrong answers = margin bracket:** `rejected: 1` (+ `rejectNote`) on `S.*` in `assets.js`; cue takes `"rejected": ["part"]` or `[{ "id": "part", "note": "..." }]`, never `1`. Engine draws `c2` 4B bracket `34 px` left (0.5 alpha, `live: 0`), max 1/scene; no strikes/X (`noCrossOrStrike`).
- **Type:** labels `48 px`, `S.math` `>= 60 px`, min `34 px`; bare crayon labels, `<= 1` leader.

## 7. Motion Cheat Sheet (`draw(S, pState, ctx)`)

- `ctx`: `t`, `numbers`, `beat`, `beatT/Dur/P`, `speechP`, `clause`, `clauseIdx/T/Dur/P` (`[pause ...]`).
- `ctx.sub(a, b, ease)` / `ctx.subSpeech(a, b, ease)` (`'lin'|'io'|'out'|'in'|'back'|'spring'`).
- `pState`: `t`, `age`, `prog`, `enteredAt`, `nextRetireAt`, `effA` (as `a`). Never invent `ctx.progress`/`pState.progress`/`ctx.time`.
- `ctx.motion` (`Ink.motion`): `subSpan`, `tweenValue`, `followCurve`, `morphPts`, `stepPath`, `drawStepPath`/`drawRollAlong` + `drawMarker(S, st)` (`x,y,angle,scaleX,scaleY`).
- `Ink.fx` (`"cues": [["fx", "travel", "<from>", { "to": "<to>" }]]`, `Ink.cue.compile`): `travel`, `trace`, `sweep`, `pulse`, `pop`, `morphShape`, `rollAlong`.
- Spot: `ctx.spot(key, opts?)`, `ctx.live`, `isFocused`, `dim`, `focusKeys`, `hasSubFocus`; `\focus{key}{expr}` in `S.math`.

## Runtime Signatures

- `drawMarker(S, st)`: optional `opts.drawMarker` of `ctx.motion.drawStepPath(S, waypoints, p, opts)` or `ctx.motion.drawRollAlong(S, curveOrPts, p, opts)`. Replaces the default bead. `st` = head state: `x`, `y`; roll adds `dx`, `dy`, `angle`; step adds `scaleX`, `scaleY`, `stepIdx`. Return value ignored; both calls return `st`. Ex: `ctx.motion.drawRollAlong(S, pts, ctx.beatP, { drawMarker: (S, st) => S.dot(st.x, st.y, 12, { c: 'c2' }) });`
- `strikeBox`: part field in `assets.js`, alias of `rejectBox`. `[x, y, w, h]` or `{ x, y, w, h }`: the box the engine brackets while the part is `rejected` (margin bracket, never a strike). Ex: `wrong: { kind, box, strikeBox: [600, 400, 320, 90], draw }`.
- `autoGlow`: part field. `false` = no auto focus glow; `true` = glow even a large container part. Auto glow traces only `glowD` / `glowPts` (or `layers.glow`). Ex: `curve: { kind, box, glowPts: pts, autoGlow: true, draw }`.
- `ctx.beat`: on the 3rd arg of `draw(S, pState, ctx)`. Current beat timing record: `id`, `index`, `sceneId`, `start`, `end`, `dur`; the `episode.json` beat itself is `ctx.beat.beat` (`kind`, `narration`). Read only. Ex: `if (ctx.beat.beat.kind === 'title') return;`
- `ctx.t` (seconds) and `pState.prog` (0..1) are real fields.

## 8. Three Co-Written Examples (pattern, not template)

Patterns in plain global English, D1 beat splits, and middle steps. Draw a native picture.

### 8.1 Statistics: where the 5% goes (`t`-test tails)
> "Before we open any table, let's pause on one choice. This is where many people pick the wrong number. [pause 0.7] We want a ninety-five percent interval, so one hundred minus ninety-five leaves five percent, or point zero five, outside. That slice sits in the thin ends of the curve, called the tails, where rare values land. [pause breath]"

> "Putting all five percent in the right tail is a one-sided cutoff. It guards one side only, so the fence sits close in. [pause breath]"

> "Now check our fourteen resting pulses. They average sixty-three point three, and the true average could sit higher or lower. [pause point] Because we can miss either way, the interval must be two-sided. We split five percent in half: two and a half percent in the left tail, and two and a half percent in the right tail. [pause point] Watch the right fence as its slice drops from five to two and a half. Half the area only fits farther out, so the fence slides outward. [pause breath]"

> "Next, open the table. [pause 0.7] Row thirteen is degrees of freedom, fourteen people minus one, and at the top sit two neighboring columns: point zero five and point zero two five in one upper tail. [pause breath]"

> "Under five percent in one tail, it reads one point seven seven one. [pause point] That one-sided number is a trap here. Use five percent on each side and five plus five is ten percent gone, leaving ninety percent in the middle, not ninety-five. [pause point] So we set one point seven seven one aside. [pause breath]"

> "Instead, step over to point zero two five per tail and lock in two point one six zero as our critical value. Both point zero two five tails add to five percent, leaving ninety-five percent in the middle. [pause breath]"

Shots: `center` `t(13)` curve, `95%` lit. Beat 2: `lean` right tail `0.05` -> `back`. Beat 3: `center` `x̄ = 63.3`, `higher?`/`lower?` -> `cut` to curve: `walk` half wedge left (two `0.025` wedges) -> `lean` fence sliding out -> `back`. Beats 4–6: `cut` to table (`0.05`/`0.025` headers) -> `lean` row 13 `1.771` -> `cut` to curve (`0.05` both tails, `90%` middle) -> `cut` back, `rejected` on `1.771` (`rejectNote: "only 90%"`) -> `walk` to `2.160`, quick curve peek (`0.025`×2 = `5%`, `95%` middle) -> `back`.

### 8.2 Language models: word cards and a temperature dial (softmax)
> "Picture a phone finishing 'the cat sat on the', with three word cards: mat, roof, and moon. [pause 0.7] The model scores each card first: four points for mat, two for roof, and one for moon. [pause point] These raw scores are called logits. They are plain points of any size, so they are not chances yet. [pause breath]"

> "To turn raw scores into chances, we first send each score up an exponential ramp, which means e to the power of the score. Since e is about two point seven two, bigger scores climb much faster. [pause point] Four climbs to fifty-four point six, two climbs to seven point four, and one climbs to two point seven. [pause breath]"

> "Now add those heights: fifty-four point six plus seven point four plus two point seven equals sixty-four point seven. [pause point] Divide each height by sixty-four point seven to get shares adding to one hundred percent: mat gets eighty-four point four percent, roof eleven point four, and moon four point two. Turning raw scores into shares like this is called softmax. [pause breath]"

> "Beside the cards sits a dial called temperature. We divide every score by this dial before the ramp. [pause breath]"

> "Set temperature to zero point five. Dividing by one half doubles scores to eight, four, and two. [pause point] On the ramp, e to those powers gives two thousand nine hundred eighty-one, fifty-four point six, and seven point four. Add them: three thousand forty-three. [pause point] Divide by three thousand forty-three: mat gets ninety-eight percent, roof one point eight, and moon zero point two. [pause breath]"

> "Now turn temperature to three. Scores shrink to one point three three, zero point six seven, and zero point three three. [pause point] On the ramp, e to those powers gives three point seven nine, one point nine five, and one point four zero. Their sum is seven point one four. [pause point] Divide by seven point one four: chances even out to fifty-three, twenty-seven and twenty percent. [pause breath]"

> "Compare zero point five with three. That spread across choices is called entropy, measuring how unpredictable the next pick is. With wide spread, the phone sometimes picks moon. [pause breath]"

Shots: `center` cards -> `lean` logits -> `cut` ramp (`travel`, `54.6/7.4/2.7`) -> `cut` back (`64.7`, `84.4 / 11.4 / 4.2 %`) -> `walk` dial -> `walk` `0.5`, `cut` ramp (`3043`, `98 / 1.8 / 0.2 %`) -> `walk` dial `3` (`7.14`, `53 / 27 / 20 %`) -> `walk` spread (`entropy`) -> `back`.

### 8.3 Medicine: 100 patients and a sliding fence (ROC curve)
> "Suppose a clinic calls its blood test ninety-five percent accurate. [pause 0.7] Look at these hundred patients: five of them are sick, and ninety-five are healthy. [pause point] A lazy test calling everyone healthy is right ninety-five times out of one hundred, scoring ninety-five percent while catching nobody. [pause point] Instead, we line all hundred patients up by blood score: healthy left, sick right, with an overlap in the middle. [pause breath]"

> "To decide yes or no, we drop a vertical line called a decision threshold, the cutoff fence where everyone right of it is flagged. [pause point] Far right flags nobody. Sliding the fence left flags more people. [pause breath]"

> "Moving left catches more sick patients. That caught share is sensitivity, the true positive rate. [pause breath]"

> "The same slide also flags healthy people in the middle. Of all healthy people, the share we flag by mistake is the false positive rate. [pause breath]"

> "Beside the crowds sits the ROC curve, mapping every fence: false alarms along the bottom, sensitivity up the side. [pause point] Far right flags nobody, putting the dot at zero, zero. Slide left until it catches four of our five sick patients—eighty percent sensitivity—and flags nineteen of the ninety-five healthy people—twenty percent false alarms—placing a dot at twenty, eighty. [pause breath]"

> "The area under that arch is the AUC, measuring how cleanly the crowds separate. [pause point] Near one means little overlap. When crowds sit right on top of each other, the test has no ranking signal—random guessing—so the arch hugs the diagonal at one half. [pause breath]"

Shots: `center` `peopleGrid` (5 sick) -> `lean` 5 sick -> `cut` crowds -> `lean` overlap. `center` fence -> `walk` fence left -> `cut` `["crowds", "roc"]`: `walk` `x`, `y` -> `walk` dot (`twins` with fence) -> `walk` AUC -> `back`.

## 9. BAD -> GOOD: a Real Cold-Run Beat

**BAD** (Sprint 4 L2, 0:20): six stacked text lines on one full-page part (`λ = 0 -> w² = 31.81`, bar, arrow, `After: w² = 0.38`). Voice packed *"lambda times each squared weight"* in one breath; `lam` and `w` lit together and `lam` reused 3 places (4 glowing items, zoom `1.00×`). A slide, not a picture.

**GOOD** (split by idea, picture = beads on rubber bands):
> "First look at how far our curve misses the four dots. That miss is called the error, and making it tiny lets the curve wiggle too wildly. [pause breath]"

> "To stop wild wiggles, we add a penalty, an extra charge for large weights. Total cost is the error plus the penalty. [pause breath]"

> "Inside that penalty sits lambda, the knob for how hard we pull weights back. Lambda multiplies w squared, each weight times itself, so big weights cost far more than small ones. [pause breath]"

> "Think of each weight as a bead tied to zero by a rubber band. [pause point] With lambda at zero, the band is slack and adds zero cost, so the beads drift out until their squares add to thirty-one point eight one. [pause breath]"

> "Turn lambda to two without moving the beads. Two times thirty-one point eight one equals sixty-three point six two. [pause breath]"

> "Refitting pulls the beads in to zero point three eight. [pause point] Two times zero point three eight drops the penalty to zero point seven six. [pause breath]"

**Two voice contrasts (BEFORE -> AFTER):**
- **Why:** *"So elk is definitely not here."* -> *"The same word always hits the same switches. If elk had been added, this switch would be lit. It is dark, so elk was never added."*
- **Middle step:** *"A quarter on 93 and three quarters on 73, so 78."* -> *"One quarter of 93 is 23.25. Three quarters of 73 is 54.75. Add them: 78."*

Shots: `center` `eq` -> `lean` `eq:err` -> `walk` `eq:pen` -> `walk` `eq:lam` -> `walk` `eq:w2` -> `back`. `cut` `["band", "eq"]` -> `lean` slack band -> `back`, `walk` knob (`provenance: { from: "eq:lam", value: "λ = 2" }`) -> `walk` tight band.

## 10. Package & `episode.json` Skeleton

`<ep>/`: `episode.json`, `SPINE.md` (Brief first), `toy.mjs` -> `numbers.json`, [`facts.json`], `assets.js` (`{ kind, box, draw, math?, autoGlow? }`), `narration/`, `audit-gate6.json`, `out/`.

```json
{
  "meta": { "id": "topic-p1", "title": "Core question", "part": 1, "shape": "build-by-hand", "style": "build-and-break", "prereqKnows": { "core": 1 }, "angles": { "logical": ["s02.a"], "mathematical": ["s02.a"], "visual": ["s02.b"], "geometrical": ["s02.b"] } },
  "series": { "part": 1 },
  "audio": { "preset": "calm-tutor", "engine": "kokoro", "voice": "tutor", "rate": 0.87, "adaptiveWpm": true },
  "scenes": [{ "id": "s02", "beats": [
    { "id": "s02.a", "concept": "core", "formulaPart": "eq",
      "narration": "Here's the whole recipe we want to keep small. [pause point] The first part, {toy.a}, is what we measured on the toy, [pause point] and right next to it {toy.b}, read off its knob, tells us how hard we push back, [pause point] so together they land on {calc.y}. [pause breath]",
      "shows": [{ "claim": "the whole recipe", "target": "eq", "at": "clause:0" }],
      "subCues": [
        { "at": "clause:0", "shot": { "verb": "center", "target": "eq", "focus": "eq" } },
        { "at": "pause:0:mid", "reveal": "toy" },
        { "at": "clause:1", "shot": { "verb": "walk", "focus": "eq:a", "twins": ["toy:a"] }, "provenance": { "symbol": "a", "meaning": "what we measured", "from": "toy:a" } },
        { "at": "clause:2", "shot": { "verb": "walk", "focus": "eq:b", "twins": ["toy:b"] }, "provenance": { "symbol": "b", "meaning": "how hard we push back", "from": "toy:b" } },
        { "at": "clause:3", "shot": { "verb": "lean", "target": "eq", "focus": "eq:y", "twins": [] } }
      ] },
    { "id": "s02.b",
      "narration": "Now watch the picture do the same job. [pause point] The easy guess would be {calc.trap}, [pause point] but that leaves the bead far from home, [pause point] while {calc.y} pulls the bead smoothly right back home. [pause breath]",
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

Lights `eq`, then one key/clause with `twins`; reveals `toy`/`trapCard` first; stays wide for `provenance`, `rejected`, `twins`; swaps `trapCard` for `eq` (`replace`); `<= 2` panels. Symbolic `eq` (`toy` = numbers); numeric re-entry needs `provenance`. TeX braces: `\dfrac{ {a.b} }{ {c.d} }` (spaces around `{key.path}`), never `\dfrac{{a.b}}`.

Class (`out/class.html`): 9 offline sections (`rose`+`night`), varied layouts, live knobs, `.mk` sync, `>= 820 px`.

## 11. Gate 6 Audit & Final Checks

`ink video audit <ep> --check-gate6` needs `<ep>/audit-gate6.json` (fresh-eyes reviewer):

```json
{ "schemaVersion": 2, "verdict": "PASS", "reviewer": { "model": "<model>", "role": "fresh-eyes critic" }, "unresolvedHigh": 0, "defects": [],
  "pillars": { "sayItShowIt": "PASS", "firstPrinciples": "PASS", "qualifiedNaming": "PASS", "calmPacing": "PASS", "fullPlateCraft": "PASS", "l3ClassFidelity": "PASS", "zeroImagination": "PASS", "fourAngleIntuition": "PASS" } }
```
- `sayItShowIt`: picture moves with words (`±0.25 s`), no spoilers/ghost chips, margin bracket on rejected part.
- `firstPrinciples`: toy -> provenance, `<= 3` ideas, shows breaks, `reachBack` (`part >= 2`).
- `qualifiedNaming`: term shown + unpacked before naming ("of what?").
- `calmPacing`: natural flow, idea-paced beats, point-pauses, beat-end `[pause breath]`, 1-min clip, clean VTT.
- `fullPlateCraft`: one hero, one lit/sentence, lean + back/scene, drawn picture, nothing behind text.
- `l3ClassFidelity`: 9 sections, live knobs, zero stretch.
- `zeroImagination`: no static chart under "watch it move"; `>= 1` cutaway.
- `fourAngleIntuition`: all 4 angles proven & mapped.

**Reject on sight:** clipped fragments; check-in tics; chart-only scenes; multiple lit/sentence; no-op zooms; input->output jumps; unshown jargon/sums; strikes/X; capsules/patches/wireframes; hype/roadmaps, burned subs, `[pause]` VTT leaks.

**5-s frame test:** (1) one lit `< 1 s`? (2) spoken item moving? (3) picture fills plate at 25%? (4) Riso ink on pastel, no white boxes? (5) every number has an on-screen source?
