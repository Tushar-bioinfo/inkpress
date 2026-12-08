> **RETIRED (v1/v3 archive):** Superseded by `reference/teaching/v4-style.md` and `plugin-fable/AUTHOR.md`. Do not copy into new films.

# How the Inkpress source engine moved focus, part by part

Evidence file for Fable round 3 film authors. Read-only study of the source engine (`reference/source-engine/`),
a snapshot with SNAPSHOT_SHA `7237ab3` and VERSION `2.0.0`. Paths below are relative to that folder unless
they start with `atelier/` or `reference/`. `TV` = `plugin-video/TEACH-VIDEO.md`. `VS` = `engine/video-stage.js`.
`LS` = `engine/lesson.js`. Every number was read in a file this session; "unknown" / "not found" means it was not.

**What was and was not found.**
- No real episode with narration exists in the snapshot: no `episode.json`, `SPINE.md`, `assets.js`,
  `narration/cues.json` anywhere (checked with `find` and a grep for `subCues`, `narration`, `clause:`).
- `/home/tusharsingh/Box/vids/inkpress-library` has 5 folders (`parts recipes slots stickers stills`), all empty.
- So "real stories" are four things: (A1) the source engine's softmax film `lessons/softmax.js`, (A2) the softmax narration
  in `TV` section 8.2, (B1) the `episode.json` skeleton in `TV` section 10, (B2) the episode template that
  `ink video init` writes (`cli/video.mjs:1365-1407`). `TV` section 9 (ridge penalty) is used as a short third table.
- `scenes/softmax.js` has no narration and no camera cues. It is a timed 18-second table: the one-page style the owner rejected.
- `scenes/focus-options.js` is a review sheet of four focus marks, not a story. It confirms a faded neighbour is drawn at alpha 0.3 (line 66).
- Clause timing from a real voice (`cues.json`) is not found. Times below are draft (124 words/min, `VS:20`) or engine constants.

---

## 1. The grammar in one page

**Shape of one scene** (`TV:55-65`, `ENGINE.md:105`): `center` (one thing alone) then `lean` (zoom on one part, one piece lit)
then `walk` (light moves piece to piece, same zoom) then `back` (pull out, last piece stays lit) then `cut` (new picture).
Written as order: `center -> lean -> walk -> back -> cut`.

| # | Rule | Exact value | Source |
|---|---|---|---|
| 1 | One lit thing per spoken clause; one focus key names one place only | "one focus key per clause" | `TV:68` |
| 2 | Two things lit together only if each was lit alone earlier, or declared as `twins` (a picture part and its equation term) | targets listed in speech order, each slot at least 1.5 s | `TV:69` |
| 3 | The light moves slightly before the words | 0.12 s before the clause starts | `VS:39`, `VS:501` |
| 4 | Lit part keeps its colour, fades up to full | rest 0.85, lit 1.00, no breathing | `engine/riso.js:954-955`, `TV:109` |
| 5 | All other parts fade | alpha 0.35 plus 1.2 px blur (rose); 0.42 (night); spotlight 0.45 | `riso.js:960-961`, `engine/cue.js:39,431` |
| 6 | New light fades in; handoff from another lit part is quicker | in 1.8 s; handoff 1.4 s; siblings dim over 2.1 s; release 2.4 s; curve is smootherstep | `riso.js:962-965`, `VS:2839,2853,2875,2889` |
| 7 | A release (everything un-lit) is dropped if it is less than 4.2 s before the next focus. Authors never write a release at beat end | 2.4 + 1.8 = 4.2 s | `VS:2236-2238`, `TV:70` |
| 8 | `lean` must really zoom | at least 1.08x, else the zoom is a no-op and lint fails | `VS:28`, `cue.js:617,722-729`, `TV:66` |
| 9 | Lean size: fit 0.62 of the stage by default, 48 px padding, cap 3.2x; named presets push 1.30, close 1.45, detail/tail 1.65, macro 2.2 | camera move 1.3 s (macro 2.4 s) | `cue.js:609-615,662,673,694-695`, `VS:48-49,1170` |
| 10 | Parts more than 20% outside the lean frame fade out (ramp over camera progress 0.15 to 0.55). So stay wide while citing a source, rejecting a guess, or lighting a twin | threshold 0.20 | `cue.js:791-795`, `TV:67` |
| 11 | `walk` moves only the light. The camera moves only if the cue also gives a `frame`/`zoom` | no camera by default | `VS:1741-1778` |
| 12 | `back` pulls wide (1.3 s) and leaves the last focus lit unless a new focus or a release is given | | `VS:1780-1818,1146-1150` |
| 13 | `cut` retires the old parts then brings the new in: retire 0.25 s, gap 0.08 s, enter 0.30 s. `center` and `replace` are slower: retire 0.6, gap 0.3, enter 0.9 | | `VS:1829-1831`, `VS:43-46` |
| 14 | Every scene has an effective lean followed by a back (lint rule `scene-without-lean-back`) | lean >= 1.08x | `cli/video-lint.mjs:8278-8281`, `TV:66` |
| 15 | A beat with 3+ clauses must change focus/shot/reveal on at least half of them | ceil(n/2) clauses | `video-lint.mjs:4838-4847` |
| 16 | Pauses: plain 0.7 s; `[pause point]` 1.3 s (the eye lands; a visual move may sit on it); `[pause breath]` 1.7 s at beat end only | allowed range 0.1 to 8 s | `VS:21-25`, `TV:39` |
| 17 | Draft timing assumes 124 words/min; real voice is `calm-tutor`, rate 0.87 | | `VS:20`, `TV:39` |
| 18 | At most 2 panels on stage; retire a finished part before adding another. Lint warns at 3 or more boxed panels at once | | `TV:71`, `video-lint.mjs:2208-2212` |
| 19 | Think/predict card: prompt at most 14 words (hard max 18 words / 110 chars), hold at least 3.5 s; enter 0.6 s, exit 0.5 s | defaults 4.5 s predict, 6.5 s compute | `TV:52`, `VS:29-31,37-38` |
| 20 | Wrong guess: margin bracket at 0.5 alpha, 34 px left of the part, max 1 per scene, no cross or strike | `rejected: [...]` in the cue | `TV:111`, `VS:4192` |
| 21 | Little screen text: labels 48 px, math at least 60 px, floor 34 px; scene 1 at most 45 s | | `TV:5,112,52` |
| 22 | Source-engine film (lesson) caps: spoken line at most 14 words / 78 chars; question at most 8 words; think prompt at most 12 | | `cli/lesson-lint.mjs:47-49`, `lesson/README.md:74` |
| 23 | Film camera times: title card 2.0 s (120 px type), move 1.3 s, dive 2.6 s, rise 2.4 s. Focus zoom default 1.8x, never under 1.15x; every other object drops to 0.3 | | `LS:940,1395,1209,3078,1201` |
| 24 | The spoken line is voice only: `say` is not drawn on screen (only title card, breadcrumb, objects, questions) | `say` appears in `lesson.js` only at 72-73, 1004, 1007 | grep of `engine/lesson.js` |

Discrepancy to know: `plugin-motion/SKILL.md:46` says other parts go to 0.30 with 2.5 px blur; the engine constants
(`riso.js:960-961`) and `TV:109` say 0.35 and 1.2 px. The engine wins.

---

## 2. Two stories, beat by beat

### Story 1: softmax ("which word next" in the source engine is a 12-beat film)

**1a. The source engine's film `lessons/softmax.js`** (12 beats, 5 camera "rooms": whole picture, scores, exp, divide, shares).
Data typed: scores 2.0, 1.0, -1.0 (`:10`). Everything else is computed (`:13-17`). One row per spoken line (each beat has one
voiced line of 8 to 13 words, 1 or 2 sentences). Verb column: film verb, then the video-verb it matches (my mapping).
Words on screen exclude the spoken line (rule 24). Block labels, roles and index letters come from the object specs `:29-40`.

| # | Spoken line (verbatim) | Lit | Faded | Camera verb | Enters / leaves | Words visible | Src |
|---|---|---|---|---|---|---|---|
| 1 | Softmax turns raw scores into shares that add up to one. | the whole four-block strip | none | `wide` (= center) | strip draws in; title card clears after 2.0 s | title "Softmax" (120 px), then block names: scores, exp, divide, shares | `:44-45` |
| 2 | Three raw scores, one per class. One of them is negative. | the score column z (2.00, 1.00, -1.00), colour c1 | strip left behind | `dive` into "scores" (= lean) | z enters; breadcrumb appears | role word, index c1 c2 c3, 3 numbers, crumb | `:46-47` |
| 3 | A share cannot be negative. This score needs fixing first. | row 3 only (the -1.00) | the rest of z and everything else to 0.3 | `focus` row 2 (= lean, zoom up to 1.8x) | nothing | same, crumb gains the row name | `:48-49` |
| 4 | Back out: the scores travel on into the exp block. | the scores riding the lane to the exp block | none | `rise` (= back) | z leaves in the lane; strip returns | block names only | `:50-51` |
| 5 | Each score rides the curve: e to the z is always above zero. | curve e^z with the values riding it | z shown small, docked left | `dive` into "exp" + calc as curve | curve and blank tensor e enter; e fills | title "Lift", curve label, numbers | `:52-53` |
| 6 | Back out: the lifted values travel on to be shared out. | the lifted values in the lane | none | `rise` | e leaves in lane | block names | `:54-55` |
| 7 | First add the lifted values up into one total. | e column dropping into one sum line | none | `dive` into "divide" + calc sum | total tensor s enters (blank until summed) | title "Share out", symbols e, s, numbers | `:56-57` |
| 8 | Divide each by the total. Now the shares add up to one. | the line e / s = p, share cells filling one by one | none named | `stage` (= center) | p enters blank, fills cell by cell | symbols e, /, s, =, p; numbers | `:58-59` |
| 9 | Back out: the shares leave as the answer. | shares in the lane | none | `rise` | p leaves in lane | block names | `:60-61` |
| 10 | One bar per class. Together the bars fill exactly one. | the three bars (c3) | none | `dive` into "shares" | bars enter | role word "shares", index labels | `:62-63` |
| 11 | Push score 1 up. Its share grows, so the others must shrink. | the bars, big and alone; knob z1 drives 2 to 3.4 (at 4 s), holds to 6 s, back to 2 at 10 s | scene dims behind a centred question while it is asked | `hero` (= center) | question card in, lifts at the knob | title "What if"; question "Score 1 grows. What do the others do?" (8 words) | `:64-67` |
| 12 | The negative score still gets a small share, never zero. | the bar of row 3 (same score as beat 3) | other bars 0.3 | `focus` row 2 (= lean) | closing question after the work, held 2.6 s | question "Can a share ever reach zero?" (6 words) | `:68-69` |

Shape of the story: strip, then three times (dive, work, rise), then bars, then a "what if" knob, then one callback to the
score that was the problem in beat 3. Covered scenes: all 5 rooms.

**1b. The softmax narration in `TV` section 8.2** (episode style, with clauses). The guide gives the shot list as one chain,
not clause by clause (`TV:157`), so the table is per paragraph (a paragraph is one beat; clauses are split by pause tags).
Mapping of verbs to paragraphs follows the order of the chain and its numbers: it is inferred, not stated.

| Beat | First clause (verbatim) | Clauses | Verbs in chain | Numbers shown | Src |
|---|---|---|---|---|---|
| 1 | Picture a phone finishing 'the cat sat on the', with three word cards: mat, roof, and moon. | 3 | `center` cards, `lean` logits | scores 4, 2, 1 | `TV:143-144` |
| 2 | To turn raw scores into chances, we first send each score up an exponential ramp, which means e to the power of the score. | 2 | `cut` ramp, `travel` | 54.6, 7.4, 2.7 | `TV:145-146` |
| 3 | Now add those heights: fifty-four point six plus seven point four plus two point seven equals sixty-four point seven. | 2 | `cut` back to cards | 64.7; 84.4 / 11.4 / 4.2 % | `TV:147-148` |
| 4 | Beside the cards sits a dial called temperature. | 1 | `walk` dial | none | `TV:149-150` |
| 5 | Set temperature to zero point five. | 3 | `walk` 0.5, `cut` ramp | 8, 4, 2; 2981, 54.6, 7.4; 3043; 98 / 1.8 / 0.2 % | `TV:151-152` |
| 6 | Now turn temperature to three. | 3 | `walk` dial 3 | 1.33, 0.67, 0.33; 3.79, 1.95, 1.40; 7.14; 53 / 27 / 20 % | `TV:153-154` |
| 7 | Compare zero point five with three. | 1 | `walk` spread, `back` | entropy | `TV:155-156` |

Beat 5 and 6 repeat one routine: say the change, say the next number on the ramp, say the sum, say the shares, one number set per
clause, each clause closed by a `[pause point]` (`TV:151,153`).

### Story 2: the clause-level cut lists (the only per-clause cues in the snapshot)

**2a. Skeleton scene `s02` in `TV` section 10** (`TV:206-227`). Speech is split into clauses at each pause tag. `eq` = the
symbolic formula; `toy` = the numbers; the equation is lit as a whole first, then term by term. Faded = all sibling keys
of the same part, plus other parts (rule 5). Words visible: not found (`assets.js` is not in the snapshot).

| Beat.clause | Clause (verbatim) | Lit | Verb | Enters / leaves | Src |
|---|---|---|---|---|---|
| a.0 | Here's the whole recipe we want to keep small. | `eq`, whole | `center` on `eq` | `eq` in alone | `TV:208,211` |
| a.pause0 | (pause point) | none moves | reveal `toy` | `toy` numbers appear mid-pause, before they are named | `TV:212` |
| a.1 | The first part, {toy.a}, is what we measured on the toy, | `eq:a` + twin `toy:a` | `walk` | none; provenance label: a = "what we measured" from `toy:a` | `TV:213` |
| a.2 | and right next to it {toy.b}, read off its knob, tells us how hard we push back, | `eq:b` + twin `toy:b` | `walk` | none; provenance: b = "how hard we push back" | `TV:214` |
| a.3 | so together they land on {calc.y}. | `eq:y` only (`twins: []`) | `lean` on `eq` | none | `TV:215` |
| b.0 | Now watch the picture do the same job. | picture | `cut` to `picture` | `eq`, `toy` retire; picture enters (a cutaway) | `TV:218-219,221` |
| b.1 | The easy guess would be {calc.trap}, | `trapCard` | `walk` | `trapCard` revealed | `TV:222` |
| b.2 | but that leaves the bead far from home, | `picture:trap` | `walk` + `rejected: ["trapCard"]` | margin bracket on `trapCard` | `TV:223` |
| b.pause2 | (pause point) | none | `replace` | `trapCard` out, `eq` in, at pause start | `TV:224` |
| b.3 | while {calc.y} pulls the bead smoothly right back home. | `picture:bead` + `eq:y` (declared twins) | `walk` | none | `TV:225` |
| b.pause3 | (pause breath) | whole | `back` at mid-pause | none | `TV:226` |

**2b. The template scene `s01` from `ink video init`** (`cli/video.mjs:1365-1407`; defaults count 6, step 4, `:1421-1422`).
Parts: `groupProp` (a divided tray), `pourTray`, `formulaEq`, `capacityJar`. Beat holds: lead 0.3 s, post 1.5 s (a.) and 1.7 s (b.).

| Beat.clause | Clause (verbatim, `{...}` are filled from numbers) | Lit | Verb | Enters / leaves | Src |
|---|---|---|---|---|---|
| a.0 | Picture a divided tray holding {input.count} equal slots right in front of you, | tray | `center` `groupProp` | tray in alone | `:1372,1380` |
| a.1 | and look closely at the first slot sitting on the left edge. | `groupProp:slot0` | `lean` framed on `groupProp:step` | none | `:1381` |
| a.2 | Its crisp marks divide that slot into a steady step of {input.step} units, | `groupProp:step` | `walk` | none | `:1382` |
| a.3 | and stepping back shows that same {input.step}-unit step repeating across all {input.count} slots for {calc.total} units in all before we touch a single symbol. | whole tray (last focus stays) | `back` | none | `:1383` |
| b.0 | Now pour the tray into our marked jar and write the same pattern as one compact equation. | `formulaEq`, `pourTray`, `capacityJar` (three parts) | `cut` | tray retires; the three enter | `:1390,1397` |
| b.1 | First, n counts the {input.count} equal groups we lined up, | `formulaEq:n` | `lean` framed on `formulaEq` | provenance chip: n = "count of equal groups" (c1) | `:1398` |
| b.2 | while k records the {input.step} units sitting inside each group. | `formulaEq:k` | `walk` | provenance: k = "size of each step" (c2) | `:1399` |
| b.3 | Multiply those two numbers together to reach {calc.total}, | `formulaEq:out` | `walk` | none | `:1400` |
| b.4 | so stepping back shows that total of {calc.total} sitting right beside the matching liquid level inside the jar. | jar level beside the total | `back`, `twins: []` | none | `:1401` |

**2c. "BAD to GOOD" ridge penalty, `TV:176-195`.** One page with six stacked text lines on one full-page part (4 glowing items,
zoom 1.00x, `TV:176`) became 6 beats. Order of shots (`TV:195`): `center eq`, `lean eq:err`, `walk eq:pen`, `walk eq:lam`,
`walk eq:w2`, `back`, then `cut` to `["band","eq"]`, `lean` slack band, `back`, `walk` knob (provenance
"lambda = 2" from `eq:lam`), `walk` tight band. Beat openings (verbatim, `TV:179-189`): "First look at how far our curve misses the four dots."
/ "To stop wild wiggles, we add a penalty, an extra charge for large weights." / "Inside that penalty sits lambda, the knob for how hard we pull weights back."
/ "Think of each weight as a bead tied to zero by a rubber band." / "Turn lambda to two without moving the beads." / "Refitting pulls the beads in to zero point three eight."
The pairing of each opening with its verbs is by order and meaning (inferred).

---

## 3. Counts (measured from the stories above only)

| Measure | Result | Basis |
|---|---|---|
| Spoken lines (clauses) per room, story 1a | whole 1, scores 3, exp 2, divide 3, shares 3 | table 1a |
| Sentences / words per spoken line, 1a | 17 sentences in 12 lines (1.4 each); 8 to 13 words, mean 10.6 (127 words total) | counted from `:44-69` |
| Same, the dense-layer film (`lessons/dense-layer.js:52-83`) | 15 lines, 20 sentences, 9 to 14 words (170 total) | counted |
| Clauses per beat, 2a + 2b | 4, 4, 4, 5 (mean 4.25) | tables 2a, 2b |
| Words per clause, 2a + 2b (placeholders count as one word) | 6 to 24, mean 11.7 (199 words in 17 clauses) | counted from narration strings |
| Clauses per beat, 1b | 3, 2, 2, 1, 3, 3, 1 (15 clauses in 7 beats, mean 2.1) | table 1b |
| Parts visible at once, max | 1a: 3 objects (stage line e, s, p). 2a: 2. 2b: 3 (beat b, right after the cut). 1b: unknown | derived from specs/cues, not from a render |
| Parts visible at once, typical | 1 to 2 (1a: one object per dive; docked context small; 2a: picture plus one card) | same |
| Parts lit per clause | 1a: 1 in all beats except the stage line. 2a: 0 (cut clause) x1, 1 x4, 2 x3 (always a declared twin), mean 1.25. 2b: 1 in every clause except b.0 (three parts, cut) | tables |
| Verb tally, 1a (12 beats) | dive 4, focus 2 (lean-type 6); rise 3 (back); wide 1, hero 1, stage 1 (center-type 3). Cut: none (one picture family) | table 1a |
| Verb tally, 2a + 2b (18 verb cues over 17 clauses) | walk 8, lean 3, back 3, center 2, cut 2 | tables 2a, 2b |
| Verb tally, 1b (10 verbs in 7 beats) | walk 4, cut 3, center 1, lean 1, back 1 | `TV:157` |
| How often lean and back | 1a: lean-type in 6 of 12 beats, back in 3 of 12; 3 of the 4 dives are followed by a rise (the last room ends on a lean). 2a + 2b: every beat that leans also pulls back inside the same beat except 2a beat a (leans, then the next beat cuts) | tables |
| Walk is the most common move | walk 8 of 18 cues in 2a + 2b; the light travels more often than the camera | tally |
| Seconds per spoken line, 1a | 8 of 12 beats are fixed by formula (`LS:1009-1043`): whole 6.85, scores 6.3, problem 5.0, each rise 7.5, bars 6.3, last 7.6 (mean 6.8 s). The other 4 (the ones with calc or knob work) are **unknown**. These are lower bounds: a longer voice file stretches the beat (`LS:1053-1057`) | formula, not measured |
| Seconds per clause, 2a + 2b | draft only: 2.9 to 11.6 s at 124 words/min, mean 5.7 s, plus a pause of 0.7, 1.3 or 1.7 s after most clauses. Real cue times: **not found** | `VS:20` plus counted words |
| Words on screen per moment, 1a | the spoken line is never drawn. Typical: 1 role word, 1 crumb, 2 to 3 index letters, 2 to 5 numbers. Title card (1 to 2 words) alone for 2.0 s on 4 of 12 beats. A question is 6 or 8 words, shown alone | `LS:1392-1397,2514`, specs |
| Words on screen per moment, 2a + 2b | **unknown** (`assets.js` not found). The guide's rule is bare labels and numbers (`TV:5,112`) | |
| The one-page counter example, `scenes/softmax.js` (18 s, no camera cue, no narration) | at 15.5 s the single stage holds 4 column headers, 3 operation tags, 3 row medallions, up to 12 bars, up to 12 numbers, a stacked bar and a hero number | counted from `:222-566` |
| Page split in the guide's own fix | 1 page of 6 text lines became 6 beats and 9 verb cues (3 times the splitting the owner asked for: he said 3 to 4) | `TV:176-195` |

---

## 4. Patterns worth copying

1. **Name the whole, then walk its parts.** Light the whole formula first (`center`), then one term per clause, then `lean` on the result.
   Ridge: `center eq`, `walk eq:err`, `eq:pen`, `eq:lam`, `eq:w2` (`TV:195`). Skeleton a.0 to a.3 does the same (`TV:211-215`).
2. **Show a number's source before it is spoken.** `reveal` the toy numbers inside a `[pause point]`, then light the term and its twin
   together on the clause; add a provenance chip (symbol, meaning, from). Source stays in frame, so stay wide (`TV:50,68,212-214`).
3. **Do changes of cast in the pauses; do the light on the words.** In the skeleton: reveal at `pause:0:mid`, replace at `pause:2:start`, `back` at
   `pause:3:mid`; focus moves only on `clause:i` (`TV:212,224,226`).
4. **Wrong guess: reveal it, light it, bracket it, replace it.** `trapCard` revealed (b.1), picture lit beside it, `rejected` gives a margin bracket
   (b.2), then it is swapped for the equation in a pause (`TV:222-224`). Same idea in 8.1: 1.771 is read, set aside, then "step over" to 2.160 (`TV:136-138,140`).
5. **Dive, work, rise, and say where the number goes next.** Each room is one dive, one piece of work, one rise whose spoken line starts "Back out:" and
   names the next block; the value rides the lane (`lessons/softmax.js:50-61`, `lesson/README.md:36`).
6. **Pick out the one row that is the problem, then come back to it.** Beat 3 lights the -1.00 score ("needs fixing first"); the last beat lights the
   same score's bar ("still gets a small share, never zero") (`lessons/softmax.js:48-49,68-69`).
7. **A knob answers a question.** Ask (8 words or fewer, scene dims), then let one number move while one part stays centred; two others react
   (`lessons/softmax.js:64-67`, `lesson/README.md:71-73`).
8. **Clear the stage between ideas.** `cut` retires everything not named (0.25 s) before the next picture comes; `center` retires others (0.6 s)
   (`VS:1606-1612,1829-1841`). In 8.2: `cut` to the ramp, `cut` back to the cards, `cut` to the ramp again (`TV:157`).
9. **A number travels, and its old copy stays behind, dimmer.** In the old table each value slides one column right, and the copy left in
   place is drawn at 0.55 alpha (`scenes/softmax.js:496,510,525`). Good for "source of a number"; bad as a whole page.
10. **Ground a new plot with one or two toy points, named x then y, before reading it** (`TV:50`). Fits "dots on axes".
11. **Every beat ends wide.** Each template beat closes with `back` (`cli/video.mjs:1383,1401`); the skeleton closes with `back` at the
    final pause (`TV:226`). The story's last beat may instead end on one lit part plus a question (`lessons/softmax.js:68-69`).
12. **Repeat one routine for each case** (8.2 beats 5 and 6): say the change, say the next number, say the sum, say the shares (`TV:151,153`).
    The viewer learns the routine once, then each case costs only its numbers.

---

## 5. Translation to Fable round 3

Beat fields from `atelier/fable/ROUND3.md` (removed after `fable-v1`) section 2: `say`, `show`, `focus`, `cam`, `set`, `pause` (lines 61-92). Note: `hide` is
named in the prose (`ROUND3.md:18`, "which leave") but has no entry in the contract and no example (lines 61-92): **its exact
behaviour is not specified**; ask Fable before relying on it. Mapping of verbs is in `ROUND3.md:23-29`:
lean = `focus` + `cam {on, fit}`; walk = `focus` only; back = `cam: 'wide'`; cut = next shot with another `scene`.

| Pattern | Fable beat fields | Tiny example |
|---|---|---|
| 1. whole then walk the terms | scene `formula`; first beat `focus: 'eq'`, `cam: 'wide'`; then one `focus: 'eq:a'` per beat, no `cam`; last one `cam` lean | `{ say: 'Start with the miss.', focus: 'eq:miss' }` |
| 2. source before it is spoken | `show` in a beat that has `pause`; next beat `focus` the term and its source part as children of one name | `{ say: 'Here is what we measured.', show: 'src', pause: 1.3 }` then `{ say: 'This number came from there.', focus: 'src' }` |
| 3. cast changes in pauses | `show` / `hide` on the beat whose clause is the pause; light only on spoken beats | `{ say: 'Now the picture.', show: 'bead', pause: 1.3 }` |
| 4. wrong guess shown then dropped | beat 1 `show: 'guess', focus: 'guess'`; beat 2 `focus: 'truth'`; beat 3 `hide: 'guess'` (needs `hide` confirmed) | `{ say: 'The easy guess is five.', show: 'guess', focus: 'guess' }` |
| 5. dive, work, rise | `cam: { on: 'part', fit: 0.55 }` on the first beat, `set` for the work, `cam: 'wide'` on the last | `{ say: 'Back out: the score goes on.', cam: 'wide' }` |
| 6. problem row, then callback | `focus: 'row:2'` in an early shot; the same `focus: 'row:2'` in the last shot | `{ say: 'Still not zero.', focus: 'bar:2' }` |
| 7. a knob answers a question | `set: { m: 0.87 }` on the beat after a `pause`; `c.v('m', 0.30)` in the drawing | `{ say: 'Now tilt the line.', set: { m: 0.87 }, focus: 'line' }` (`ROUND3.md:71`) |
| 8. clear the stage | next shot has a new `scene` (state resets on a cut, `ROUND3.md:90`) | `{ id: 'cancel', scene: 'cancel', ... }` |
| 9. a number travels | `show` the new number as its own part; the old one stays on stage but is no longer lit (so it fades); `set` can move it | `{ say: 'It moves across.', show: 'num:b', focus: 'num:b' }` |
| 10. ground the plot | scene `dots`, beats `focus: 'dot:0'` then `focus: 'axes:x'` then `focus: 'axes:y'` | `{ say: 'Across is the first number.', focus: 'axes:x' }` |
| 11. end wide | last beat of each shot `cam: 'wide'` (focus stays on the last part) | `{ say: 'That is one miss.', cam: 'wide' }` |
| 12. repeat a routine | same four-beat shot, new `set` values each time | `set: { t: 3 }` |

**Where Fable differs from the source engine, and what to do about it (my reading, not stated in either spec):**
- The source engine needs at least 1.5 s per lit target (`TV:69`) and fades take 1.4 to 2.1 s (`riso.js:962-965`). Fable allows 3-word beats
  (about 1.5 s at 124 words/min: 3 x 60 / 124 = 1.45 s). A 2.1 s fade will not finish inside a short beat. Use a quicker crossfade for
  Fable (about 0.6 s is my suggestion, not a measured value) and keep the rule "each move ends before the clause ends" (`ROUND3.md:46`).
- The source engine lets a beat run 6 to 24 words (2a/2b). Fable caps at 14 (`ROUND3.md:16`). The source engine's film itself used 8 to 13 (counts above), so copy the film, not the template.
- Fable bans a title block on the stage (`reference/taste.md:34-35`, `ROUND3.md:100`). The source engine's film used a 2.0 s title card per room (4 of 12 beats). Replace with a chapter card (2 to 5 words, alone, `ROUND3.md:38`).
- The source engine's `focus` fades the rest to 0.3 or 0.35. `ROUND3.md:33` says "about 0.3". Same.

### Worked example: "one dot's miss" in least squares, 4 shots / 10 beats

Scene `plot` (axes, six dots, one pink line already drawn in an earlier shot). Numbers come from `Fable.data`, never typed:
dot 5.40, line 4.18, miss 1.22 (`ROUND3.md:190`; check: 5.40 - 4.18 = 1.22). Top-level parts: `axes`, `dot:0..5`, `line`, `gap` (with children
`gap:name`, `gap:num`; `focus: 'gap'` also lights them, `ROUND3.md:86`), `read:dot`, `read:line`: at most 5 names visible, 1 lit per beat, at most 6 words lit.

**The dense page this replaces** (what the owner rejected): dots, line, gap, a title, a how-to-read sentence, "5.40", "4.18", "5.40 - 4.18 = 1.22", all at once.

| Shot | Beat | `say` (words) | Fields | What the eye does |
|---|---|---|---|---|
| 1 `pick-one` | 1 | Take one dot. (3) | `focus: 'dot:4'`, `cam: { on: ['dot:4','line'], fit: 0.55 }` | lean: the other five dots fade, view moves in |
| | 2 | The line runs just under it. (6) | `focus: 'line'` | walk: light moves to the line, same zoom |
| 2 `the-gap` | 3 | Go straight down to the line. (6) | `show: 'gap'`, `focus: 'gap'` | the gap drops (0.9 s), alone lit |
| | 4 | That gap is the miss. (5) | `show: 'gap:name'`, `focus: 'gap'`, `pause: 1.3` | the word "miss" appears; hold 1.3 s |
| 3 `the-numbers` | 5 | Across from the dot, the side says five point four. (10) | `show: 'read:dot'`, `focus: 'read:dot'` | dashed guide to the side, tick reads 5.40 |
| | 6 | The line says four point one eight. (7) | `show: 'read:line'`, `focus: 'read:line'` | second guide, 4.18 |
| | 7 | Take the small one from the big one. (8) | `focus: 'gap'` | light returns to the gap; both guides stay faded |
| | 8 | That leaves one point two two. That is the miss. (10) | `show: 'gap:num'`, `set: { miss: 1.22 }`, `focus: 'gap'` | 1.22 counts up on the gap; 140 px |
| 4 `pull-back` | 9 | One dot, one miss. (4) | `cam: 'wide'` (focus stays on `gap`) | back: whole plot visible, gap still lit |
| | 10 | Every dot has one. (4) | `show: 'gap:rest'`, `focus: 'gap:rest'` | five more gaps drop together, now lit; hand-off to the "six gaps" shot |

Check against round-3 laws (`ROUND3.md:31-56`): lit parts 1 per beat; words lit are "miss" plus numbers (at most 2 non-number words per beat);
one lean (beat 1) and one wide (beat 9); one new thing per beat; a 10-beat dot-to-miss story with the arithmetic told in
two lights (5.40, then 4.18), not one line "5.40 - 4.18 = 1.22". If Fable wants the subtraction drawn, put `L.eqRow` on its own clean `scene`
after beat 8; do not add it to this plot.

**Why 4 shots:** each shot is one thought (pick, drop, read, return). The source engine did the same in softmax: one room = one dive, one piece
of work, one rise (table 1a rows 5 to 9). **Not tested:** this cut was not rendered (no renders were run).
