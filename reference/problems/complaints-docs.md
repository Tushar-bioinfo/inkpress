# Owner complaints about the LOOK of Inkpress visuals: mined from project docs

Scope: look, layout, readability and teaching clarity only. Audio, cost and studio process are left out unless they touch the look.
Every file below was opened this session. Line numbers are from the file as read. Quotes are verbatim, typos kept. "(paraphrase)" marks my wording or a doc's wording about the owner. "(lead log)" marks text the lead (Opus orchestrator) wrote in its own log, even when it quotes the owner with ellipses.

## File key (short name = full path)

- GOALS = /home/tusharsingh/Work/Project/v2-fabel/notes/GOALS.md
- PLAN = /home/tusharsingh/Work/Project/v2-fabel/notes/PLAN-teach.md
- HANDOFF = /home/tusharsingh/Work/Project/v2-fabel/inkpress/HANDOFF-CASE-STUDY.md
- HIST = /home/tusharsingh/Work/Project/v2-fabel/inkpress/ref/history-findings.md
- B1 = /home/tusharsingh/Work/Project/v2-fabel/inkpress/docs/branch1/ (then the file name)
- VIS = B1/user-visuals-locked.md; TASTE = B1/taste-decisions-locked.md; COAUTH = B1/user-coauthored-scene-draft.md
- LEDGER = B1/STUDIO-LEDGER.md; CMTE = B1/phase1a-committee-review.md; CREATIVE = B1/creative-direction.md; MASTER = B1/master-design-spec.md; STORY = B1/storytelling-research.md
- STATE = B1/state/{integration,team1,team2,team3,delegator}.md
- DEC = /home/tusharsingh/Work/Project/v2-fabel/inkpress/.studio/DECISIONS.md; NS = .../inkpress/.studio/NORTH-STAR.md

## How to read the counts

A count is the number of separate problems the docs record under that theme. One owner message that hit two themes is counted in both. I could not see the original chat threads, only what the docs say about them. Dates are the ones the docs give. The order of the themes is by count.

Two big facts first:

1. Three Re-Gate B reviews in a row (Sprint 3, 4, 5) passed lint `0/0` and every test, and the owner still said REQUEST CHANGES (LEDGER:56, 71, 88; STATE/integration.md:15). Green lint did not predict that the owner would like the look. NS:12 now says so in its own words: lint and tests are "necessary, NEVER sufficient".
2. Many complaints repeat across 2026-10 to 2026-11 across different tools (proff-viz, class, video, Inkpress). The owner says this himself: "occurs way too much despite me saying so many times" (HIST:7).

---

# 1. COMPLAINTS (grouped by theme, most repeated first)

## T1. Focus, glow, fade and blur are wrong (about 15 items)

The owner wants one thing lit at a time, with the rest stepping back, and the viewer never hunting. He has rejected nearly every concrete glow style that was shown.

1. Intro has no spotlight. V2 owner feedback: "There is a problem with how a topic or something is introduced. It should be like — we have this data blah blah (give decent background/context), with sample mean x (glow it, or fade others as well, whatever looks good), same for others so that viewer can easily notice where to look & read." (HANDOFF:48, quoted as V2 feedback.)
2. Lesson film v1/v2 (lead log of the owner review): "big problem: stale/static, text size, layouts, can't tell where to focus -> glows, fade" (GOALS:62, lead log).
3. Filled ellipse halos rejected. Owner style rule: "NO filled ellipse halos (pink/purple). Focus bg must be 'light, subtle but nice'." (GOALS:74, lead log of owner marks on v4 screenshots.)
4. Corner-tick focus border rejected. Owner on the focus marks: "terrible" (GOALS:107, lead log: "Corner-tick focus border: REMOVE ("terrible")").
5. Rose "black layer flip": a dark layer appears when focus changes. Seen at GD Rose 0:13, 0:14 and 1:02 (LEDGER:58). The owner's note on the 1:02 screenshot: "work with a new opus worker again on this glow issue... For deciding on the color of this" (LEDGER:58).
6. Night "giant pink stadium ring": a big rounded ring drawn around a whole box (Bayes Night 0:16, LEDGER:58). Ring fix is in VIS:19.
7. Missed glow and fade link: talking about `P(+|sick)P(sick)`, the `9`s and the 9 dots did not glow together (Bayes Night 0:46, LEDGER:58).
8. Over-lit, non-exclusive focus: the whole board stayed bright while `λ w²` was spoken (hydrogen-l2-rose 0:20, LEDGER:75).
9. Missed glow on spoken equation parts and visual links in Sprint 5 Phase 2, for example `(1/2)^n` terms `1,2,3` across cups and the "multiply by half" cup links (LEDGER:91; DEC:17).
10. Run 5 "hot-pink small % changes" were over-glowed (LEDGER:91; DEC:17).
11. The Rose non-focus blur of 2.5 px was too strong (LEDGER:91 item c; DEC:18 lowers it to 1.2 px and the dim from 0.30 to 0.35).
12. "Stop over-focusing/over-glowing" while also fixing the missed glows (LEDGER:91 item b, paraphrase). So both too little and too much glow were reported in the same review.
13. Question cards must get the full focus effect: blur 1.2 px and fade 0.35 on all background drawings for the whole hold (DEC:21, user markup TWEAK; STATE/team2.md:12).
14. Night glow once overpowered: the beam and SE blocks were "too dark/strong" (VIS:44).
15. Focus not exclusive, and "zoom in/out, cuts, center-focus -> zoom-out -> move-to-next flow were lost" (LEDGER:75).

## T2. Look is stale, static, flat, with no effects, motion or camera (about 11 items)

1. HIST:5: "artstyle compared to the board is just stale" (message b2343678, 2026-11-16).
2. HIST:5: the twin check/cross verdict cards were rejected as "this slop" (message 586fe7c5, 2026-11-15; also docs/issues/class.md:348 per HIST).
3. HIST:5: the video board look had "incorrect directions with the board style" (message b3431bd1, 2026-11-17).
4. V2 with a red-box screenshot: "I notice very less use of the engine's tools related to effects like glow, fade, or motion graphic stuff (`$ink-motion`). We could zoom into this red box to see a bigger figure & have a closer look — having such edits & cuts make the immersion so good." (HANDOFF:55.)
5. GOALS:17 goal list (paraphrase): "Motion + effects + transitions missing". The owner liked the assets, not the motion.
6. Lesson v1/v2 review (lead log): "not great first look... seems very much like what i already have with other skills... bring the original style back, inc the text size... glows, effects, transitions smartly..." (GOALS:62).
7. HIST:9: "motion visuals integrated a lot" was requested for video (message b3431bd1, 2026-11-17).
8. The Phase 1C `t-basics` video looked "stale, flat, and unthoughtful" with "repetitive identical full-plate rectangles, wireframe rounded-rectangle text boxes, minimal visual craft/coherence" (TASTE:91, doc's words about the owner's catch; paraphrase).
9. Owner on the e^x ramp cutaway: "see, i love that u added that e ramp visual, this is the detail i want & have not been getting over the last 2-3 weeks of work." (COAUTH:5.) The complaint inside the praise: for weeks, static tables and equation cards made the viewer imagine the geometry (COAUTH:26).
10. Static 1.0x camera in V1 and V2 for every beat, while the engine already had glow, fade and camera tools nobody fired (HANDOFF:57-58).
11. Sprint 4 Re-Gate B: user lost zoom, cuts and focus features and wanted them back (LEDGER:71; DEC:7). The owner asked for "stop losing zoom/cuts/focus features" through interactive workshops (LEDGER:71, doc's paraphrase).

## T3. Layout, unused space, small figures, crammed, misaligned (about 10 items)

1. "I see very small figures used, compared to the text — make better use of space, expand." (V2 with screenshot, HANDOFF:65.)
2. V1 opening panels filled about 1/3 of the plate in the top-left and the rest was blank (HANDOFF:67, audit REVIEW.md Medium 9). V2: `s02.a-c` (about 52 s) stuck in the top-left quarter with a 20 px padlock and 18-22 px text (HANDOFF:68).
3. Legends hugging the top edge and leaving an empty bottom band: "occurs way too much despite me saying so many times" (HIST:7, message e763685b, 2026-11-14).
4. Double plots felt "crammed" (HIST:7, message 44b415e9, 2026-10-10).
5. Multi-matrices looked "elongated and strange" (HIST:7, message e3081f5a, 2026-10-15).
6. Re-Gate B annotated screenshots for unused space and small text: GD Rose 0:13 (345daa3b) and Bayes Night 0:21 (71685a5e, also a dim label) (LEDGER:58; workstream W3 at LEDGER:63).
7. Lesson film: "layouts" listed with the big problems (GOALS:62, lead log). Lead's own review items: stage under-used with empty halves, mid frames dip to near-empty (GOALS:56, 81; lead log, not owner).
8. Owner rule: align labels across a row; top = name, notation, shape; left/right = notation only (GOALS:76-77, lead log).
9. Every scene boxed in the same giant `plotBox` rectangle: "identical full-plate rectangles" (TASTE:91-94, paraphrase).
10. Old panels staying on stage dimmed while the new figure squeezed into the rest (CREATIVE:528-529, from REVIEW-V2 H2 and M4).

## T4. Text too small, text too heavy, black Computer Modern font (about 9 items)

1. Lesson film review (lead log): "bring the original style back, inc the text size" and "showing so much text won't help" (GOALS:62).
2. The lead's response set a floor: hero numbers 130-220 px, names 48-64 px, min 40 px (GOALS:63, lead log).
3. HIST:6: "text overlap issue still happening by weak models" (message d34be9f7, 2026-10-10).
4. HIST:6: figures looked "like text cluttering" (message e3081f5a, 2026-10-15).
5. HIST:6: "Keep visible text minimal" (message 4670669d, 2026-11-18).
6. GOALS:11: every data point legible, "Done smartly, minimizing text." (owner goal, screenshot `notes/src/user-review-matmul.webp`).
7. Black Computer Modern math on warm paper: "Big issue was also with the black text — primarily its font — might have to use some other fonts as it's not matching the theme." (V2, HANDOFF:75.)
8. Mobile shrinks plate labels to about 5-6 CSS px (HANDOFF:69; CREATIVE:675-677). This is a doc finding, not a quoted owner line.
9. Greek and math symbols in labels still look "small and upright" in the engine (VIS:34, open warning flagged by the team after the owner workshop).

## T5. Teaching clarity: meaning not shown, basics assumed, mental math left to the viewer (about 11 items)

1. GOALS:10-11 (paraphrase): matrix and vector cells must say what each cell IS, with rows, columns, dims, shape chips and a name. The old kit did not.
2. V1: "Teach basics like what's a critical value, degree of freedom etc — nothing was shown, just assumed." (HANDOFF:41.)
3. V1 with a `s03.c` screenshot: "Mean, s are called different things, not properly called 'mean of this', 'std of this' — be more precise. Often something was said and not shown visually, or shown and not spoken/explained in detail." (HANDOFF:82.)
4. V1 `s03.c` drew an empty t-table (4 labels and blank boxes) while the narration described a table (HANDOFF:84).
5. Spoilers: V2 printed `±2.160` before the table lookup; V1 predict stop drew the bracket wider (408 px vs 352 px) and gave away the guess (HANDOFF:87).
6. The BINGO root defect: narration states a geometric claim while the stage shows a static table or equation, so the viewer pictures it in their head (COAUTH:26-28).
7. Magic jumps: logits to probabilities, or 95% CI to 2.160, with no mechanism shown. Owner praised the e^x ramp fix (COAUTH:32-37, 5).
8. Sprint 4: "replace dull generic 2D plots/bars with custom intuitive assets/examples", cut `"right? right?"` repetition, make story the backbone before layout (LEDGER:82, doc's paraphrase of the owner's workshop request).
9. Sprint 6 TWEAK: "show-don't-assume teaching": every term and step, and the Y-axis, shown before use; growth drawn in the picture rather than text strips like `1->4->16->64` (DEC:21).
10. Lesson film: owner wanted "first big picture then zooming in effect into a layer" and "centered zoomed-in big vector with its shape, then it moves left, another matrix with its info, goes out, calc zoomed in / all 3 view" (GOALS:62, lead log).
11. Owner's ladder: architecture, then input, then tensor with shape, then calc, then one neuron, then many neurons, then activation plot where you change the input (GOALS:10, paraphrase).

## T6. Overlap, collisions, ghosts, stale marks on stage (about 10 items)

Most of these were found by the lead or by review, not quoted from the owner. Two are owner items.

1. Owner-flagged: old equation ratio "num up not on left" (GOALS:67, lead log of owner flag).
2. Owner on label overlap (weak models): HIST:6 "text overlap issue still happening by weak models".
3. Chip and name collide (WEIGHTS 2x3) (GOALS:81, lead).
4. Title card collides with 7% ghosts of other objects (GOALS:98, lead).
5. W column flies back across x mid-shot; "+ b" term overlaps b's second cell (GOALS:99, lead).
6. 0.66 echo trail reads as duplicates (GOALS:81, lead).
7. Calc flight copy overlaps its source cell for a few frames (GOALS:171, lead).
8. Empty cream "knock-out" chips shown before their text arrives (V2 `s01.b/c`, HANDOFF:84).
9. Red X painted under a cream window so the wrong value looked highlighted (V2 `s03.d`, HANDOFF:85; CREATIVE:345-348).
10. Stray blue line, raw `\tfrac{1}{2}` LaTeX leak mid-beat, inline `[` where a tall bracket belonged, and later "collapsed `[` in Queue" (LEDGER:91; DEC:17; STATE/integration.md:24).

## T7. Colour and fill problems (about 9 items)

1. "No forced colour fill on every tile; original cell style." (GOALS:75, lead log of owner marks.)
2. Dark purple on Rose (`Cost = Error + λ w²`) is not in the 4-colour palette; lavender also needs rearranging (LEDGER:74, screenshot 2b3acb69).
3. Rose black-layer flip (see T1 item 5), and "between-cut color/state reversion": pen colours wear off or the scene snaps back to an old partial state just before cuts, "in every scene/video" (LEDGER:73).
4. Night large fills too dark and strong (VIS:44; rule VIS:43).
5. Whole "filled-in/hatched space" style needs "complete overhaul" (Night bars, screenshot b6f81432, LEDGER:77).
6. Flat translucent solid fills and smooth felt strokes are not wanted; crayon and 4B pencil are the default instead (TASTE:79-85, doc's text of the owner's catch).
7. Night palette: `--c2 === --bad` made misses invisible (HANDOFF:87, audit finding).
8. Pixels in the face picture should be a real image with natural tones (GOALS:77, lead log).
9. Rose lit-text lift is only 1.02-1.07 to 1 contrast against paper (CREATIVE:278-283, computed). The owner picked the stronger variant (TASTE:41).

## T8. Unwanted effects and furniture (about 10 items)

1. Overused strikethrough: replace the `λ = 50` strike (LEDGER:76).
2. Remove `X` crosses completely (LEDGER:78; DEC:11).
3. Pill or capsule behind labels, and the live-label pill: retired (VIS:25).
4. Tape and crayon patches behind equations and the ECG: removed (VIS:40).
5. Plot-box frames, edges, shadows and fills: removed, kept only as an invisible lint region (VIS:39).
6. Calm band behind figures counted as "a background behind text" and was removed (VIS:38).
7. "Wireframe text-card slop": thin-border rounded boxes with centred prose or equations (`s03.c`, `s03.d`) (TASTE:96-97).
8. Pink lines in the column picture (x_j w_j) (GOALS:139, lead log of owner ask).
9. Caps question line at the bottom: owner "disliked the caps question at the bottom ("perhaps other options?")" (GOALS:157, lead log).
10. Mock-up option sheets drawn outside the real film frame lost fonts, placement and colours and were rejected (GOALS:86-88, lead log).

## T9. Drift from the original look / new work does not look like the owner's style (about 7 items)

1. "seems very much like what i already have with other skills... bring the original style back" (GOALS:62, lead log).
2. "dont sway too much from the original template & style" (GOALS:79, lead log of owner marks; references `ref/optical-density-target.webp` and `hero-number-target.jpg`).
3. Wide and architecture shots must use "the kit's detailed autoencoder look (recipes/autoencoder.json via forms/blocks.js): names above, dims below, plain felt arrows, detailed assets, NO coloured card backgrounds." (GOALS:73, lead log.)
4. Chip-sheet reaction, 2026-11-19 23:36: "bad, bad, bad" (GOALS:103, lead log).
5. First lesson-film option sheets: the owner wanted "just show one sheet, so we can fix it & lock one decision" (GOALS:85, lead log).
6. HIST:5: video board look had "incorrect directions with the board style" (2026-11-17).
7. Same errors returning from stale docs: "notice old problems still being there" (HIST:8, message 8051f5ad, 2026-11-16) and "run in loops getting same errors" (HIST:8, message c327de9a, 2026-11-17).

## T10. Math typesetting (about 6 items)

1. Fractions must have numerator over denominator (GOALS:12; screenshot `notes/src/user-review-cosine-eq.webp`, paraphrase).
2. Old before-fix ratio equation put the number "num up not on left" (GOALS:67, lead log).
3. Black Computer Modern KaTeX clashes with oil-pastel look (HANDOFF:75-79; quote in T4 item 7).
4. Greek still small and upright in engine renders (VIS:34).
5. Raw `\tfrac{1}{2}` LaTeX leaking mid-beat and `{ {x} }` brace spacing (LEDGER:90-91; DEC:19).
6. Inline `[` where a tall bracket was needed (LEDGER:91).

## T11. Pace of what is on screen (about 6 items; audio left out)

1. Pace of lesson visuals: "past outputs were rushed, too fast, didn't help understanding" (GOALS:14, paraphrase).
2. V1: "Super fast paced, I am having difficulties trying to understand..." (full quote is audio-led, HANDOFF:30). V2: "we need more depth, more info & explanation, more wait between things (just 0.5 / 1 sec more at places — to let the viewer see)." (HANDOFF:31.)
3. HIST:9: multi-step math ran "thru all so quickly" (message e3081f5a, 2026-10-15).
4. LEDGER:57: the owner "had to pause ~50×" in the Sprint 3 Re-Gate B watch (doc's count, not a quote).
5. Question cards "appeared & vanished in a rush in Run 5" (LEDGER:90; DEC:17).
6. Stacked end-of-beat silences of 3.50 s were too long, cut to about 2.00 s (DEC:21).

---

# 2. LIKES (things the owner said he likes, or locked)

## 2a. Direct owner words

1. "loved the writing style, really me." (COAUTH:5.) That is about script voice, not look.
2. "see, i love that u added that e ramp visual, this is the detail i want & have not been getting over the last 2-3 weeks of work." (COAUTH:5.) He wants a drawn micro-mechanism, not a jump from input to output.
3. "i like C" for riso-ink bar charts (HIST:22, message 605db8cd, 2026-11-16).
4. "B, inks on black" (HIST:22, message 3348f583, 2026-11-15), and Cover A1 plus Look B (felt-tip, offset fill, halftone) (HIST:22, message 4670669d, 2026-11-18).
5. "B: pack beside": output folder clean with sources in hidden `.lesson/` and only `lesson.html` visible (HIST:24, message c0b25107, 2026-11-15).
6. Asset style itself: "keep riso/plate look, halftone, offset fill, big numbers" (GOALS:17, paraphrase of owner).
7. Dark flat plates `#0b0c0e`, thin borders, one orange `#ff5a36`, and "yours" 50%-alpha colour-edge pop-ups (HIST:21, message e1058d81, 2026-11-07).
8. Owner picked focus option 4, "soft colour glow" (GOALS:112, lead log).
9. Owner picked question style: "default Bubble, but keep pause as well which could be used depending on the cuts" (GOALS:159, lead log).
10. Pale chunky tiles with felt outline and shade fill (GOALS:106, lead log of owner direction): "outline w 2.6 at a 0.6 in the object colour, fill 'shade' shadeFlat 0.09 fillAlpha 0.75, r 12". Shape goes UNDER the matrix, centred, muted; name alone on top (GOALS:107).
11. Concrete, visual-first teaching: numbers before symbols, step-by-step matrix and dot-product visuals, think stops, colour-matched text, minimal prose (HIST:23).
12. Owner wants "one bold figure / single card" allowed, and sequential figure progression, never a collage of all figures (TASTE:65-72).

## 2b. Locked taste (owner approved; header of VIS:1 says APPROVED_BY_USER 2026-11-27T05:12:02Z)

Core principle, VIS:9-10: "Nothing sits behind text." Text, numbers and equations go straight onto textured paper. Focus is shown by the type itself.

- Rose focus: always-on hue-preserving duotone with four ranked palettes, zero glow or blur; siblings fade to 0.20 over 2.1 s; frame and axes never fade (VIS:12-20).
- Night focus: glow plus "N3b" hero (navy wax band `#303078`, offset pass `#5059C8`), siblings 0.42, no container rings (VIS:19).
- Labels: bare crayon type in its hue, at most one partial 4B underline (about 62% of text width), clear zone about 28 px; pills retired (VIS:22-25).
- Writing: Space Mono 700 with crayon tooth on every SVG text item; Greek as KaTeX islands at 1.12 times host size (VIS:27-34).
- Page: the original plate frame redrawn with crayon pen; oil-pastel background at intensity 0.42 with no calm band; no plot-box frames; no tape behind text (VIS:36-41).
- Night large fills at 0.5 times Rose strength (VIS:43-44).
- Taste lock D1: hand numbers, italic variables, baseline sharp wax crayon (`1B + C1-0`), Shantell Sans 600 plus KaTeX_Math italic, warm ink `#3A2766` rose, `#F5EAD3` night (TASTE:11-34).
- D2: sentence-case Space Mono 700 labels (`sample SD of individuals (s)`), accept 15-20% wider labels (TASTE:36-39).
- D3: sunlit pill with soft hue rim on Rose (TASTE:41-42). Note: this sits uneasily with "nothing behind text" (VIS:9); see Churn.
- D4: opposer-hue `c2` diagonal strike at least 6 px above readable digits, plus `c2` tag (TASTE:44-45).
- D5: steady-hand camera, 3-5 pushes per episode, deeper detail pushes (1.35-1.65x), optical centring, clean prop resizing (TASTE:47-52).
- D6: notebook-style class page with variation, even spacing, ZERO stretching of figures, plots or equations (TASTE:54-59).
- Default pen is soft 4B sketch crayon, default fill is crayon colouring-in, felt is opt-in (TASTE:78-85).
- Sprint 6 locks: Q-B index-card question (0.6 s in, at least 3.5 s hold, 0.5 s out, 3-dot dwell), per-part orphan-label adoption, Rose lit-eq hue `#6A4BA8`/`#C2187E`, Rose blur 2.5 to 1.2 px and dim 0.30 to 0.35 (DEC:18).
- Sprint 5: custom-drawn JS assets as default over generic plots, five camera verbs `center/lean/walk/back/cut`, `"right?" <= 1` (DEC:7, 12).
- Liked standalone pages: `/tmp/inkpress-sprint1-visuals/final-pages.html` (VIS:7).

## 2c. Lead judgments (not owner words, so use with care)

- "look RIGHT (W hero = quality bar)" (GOALS:82, lead). The lead calls the W-matrix hero shot the quality bar.
- "dive + hero x + W hero + dock + meet strong" (GOALS:69, lead).

---

# 3. CHURN (fixes that flipped or re-broke)

Counts are flips I can see in the docs. A flip means a decision was reversed or a bug returned after a fix.

## 3a. Focus / glow: the biggest churn, at least 9 flips

Lesson film, one night (2026-11-19, GOALS:62-112), 4 flips in about 90 minutes:
1. v1/v2 board with no glow, owner says "can't tell where to focus -> glows, fade".
2. v4 (22:17): lead adds filled ellipse halos (pink/purple), allowed on light palettes (GOALS:63).
3. Owner rejects ellipse halos (GOALS:74). v6 (23:13) uses corner-tick focus plus fade to 30% (GOALS:81).
4. Owner calls corner ticks "terrible" (GOALS:107). Four options shown: none, old halo dim, light spot, soft colour glow. Owner picks 4 (GOALS:112).

Video engine, Sprints 3 to 6, at least 5 more flips:
5. Sprint 3 focus used "F4-C" 1.08x expansion plus `heroPatch`; Sprint 4 retired both (VIS:12).
6. Sprint 3 Rose dark flip bug reported at Re-Gate B (LEDGER:58); Sprint 4 "retires Dark Resting Flip & Stadium Ring" (VIS:12); Sprint 4 Re-Gate B still reports "between-cut color/state reversion" in every scene (LEDGER:73); Sprint 5 fixed it with a cut-clock hold (DEC:10). So the same family of bug was fixed in Sprint 4 and returned in Sprint 4's review.
7. Rose sibling dim value: 0.38 in design (CREATIVE:19), 0.20 in Sprint 4 lock (VIS:18), 0.30 with 2.5 px blur in Sprint 5 (DEC:10), 0.35 with 1.2 px blur in Sprint 6 (DEC:18). Four values in four rounds. CREATIVE:839-841 also finds four different dim constants in source (0.38/0.42, 0.22/0.20, 0.34, 0.45).
8. Rose focus pen: breathing 0.50 to 1.00 over 2.2 s (VIS:17-18) replaced by 0.85 to 1.00 "Rose 4-pen duotone" in Sprint 5 (DEC:10); Sprint 5 Workshop 1 asked for fixed-100 ramp instead of 50-100 under-glow breathing (LEDGER:80, paraphrase).
9. Night: stadium ring found at Re-Gate B (LEDGER:58), killed in Sprint 4 (VIS:19), Night "N1 Quiet Halo" redesign in Sprint 5 (DEC:11), then "Night glow unchanged" in Sprint 6 (DEC:18).
10. Over-glow and under-glow reported together in the same review (LEDGER:91): the fix target keeps moving.

## 3b. Rejection / wrong-answer cue, at least 4 flips

- V1/V2: red X under the cream cell window (HANDOFF:85) -> V2 fix pass used heavy crimson wash, double border and banner, but crimson is the `c3` answer hue (CREATIVE:345-348) -> Sprint 1 lock 4A: `c2` diagonal strike (TASTE:44) -> Sprint 4: "remove X crosses entirely" and "overused strikethrough" (LEDGER:76, 78) -> Sprint 5: `R3` margin bracket (DEC:11) -> Sprint 6: bracket defects "inline `[` vs tall R3 bracket" and "collapsed `[` in Queue" (LEDGER:91; STATE/integration.md:24).

## 3c. Behind-text treatment, 2 to 3 flips

- Sprint 1 taste lock D3 chose a "sunlit pill + soft hue rim" behind lit text on Rose (TASTE:41). The same sprint's visuals lock says "Nothing sits behind text" and retires pills (VIS:9, 25). Both were approved by the user. My reading (inference, not stated in the docs): VIS supersedes TASTE D3 on Rose because VIS ranks as engine-wide rules and its header is dated later (2026-11-27). Please treat that as unverified.
- CREATIVE:278-283 had already warned that the sunlit pill is only 1.02-1.07 to 1 against paper.

## 3d. Cell, chip, tile style in the lesson film, 3 flips

- v4 (22:17): chunky tiles with forced colour fill on every tile (GOALS:68, 75).
- v6 (23:13): thin grid cells, name plus shape chip on top (GOALS:81).
- 23:36: owner "bad, bad, bad" on chip options; back to chunky tiles but paler, shape under matrix, name alone on top (GOALS:103-107). So the look returned to something close to v4's tiles, paler.

## 3e. Whole direction, at least 2 flips

- Lesson as board stepper (v1/v2) -> lesson as motion-graphics film (v4, GOALS:63) -> back toward "original template & style" (v6, GOALS:79) -> general motion kit with `stage` free composition (GOALS:139-147).
- Camera: 5A steady hand 1.18-1.45x (CREATIVE:788) -> 5A+ deeper pushes 1.35-1.65x (TASTE:50) -> Sprint 4 "stop losing zoom/cuts" (LEDGER:71) -> five shot verbs in Sprint 5 (DEC:7).

## 3f. Question card look, 3 flips

- Caps question line at the bottom (disliked, GOALS:157) -> bubble default plus "pause" mode (GOALS:159-165) -> video engine: Q-B index card (DEC:18) -> TWEAK: card must get full focus effect with blur, and double-stacked pauses cut (DEC:21).

## 3g. Default pen and fill

- Felt-pen vector strokes and flat translucent fills were the default; after the Phase 1C catch they were replaced by 4B crayon pen and crayon fill (TASTE:78-85). Sprint 5 then had to "overhaul filled-in/hatched space" again for Night bars (LEDGER:77), so the fill style was reworked twice.

## 3h. Linter vs eyes

- Honest `graphicFill`: an empty `plotBox` was credited with 70% fill, so wireframe slides passed (TASTE:98-99). V1 and V2 both passed all automated checks and still "failed the real learner on first watch" (HANDOFF:11). REVIEW-V2 by an Opus visual audit caught 21 real issues linters missed (HANDOFF:98).
- Sprint 5 L2 scorecard found two P1 leaks even though lint was `0/0` (STATE/integration.md:15).

## 3i. Mock-ups drawn off-frame

- Two first option sheets (`label-options.js`, `focus-options.js`) were drawn outside the real film and rejected. New rule: options are always shown on the real film frame, one decision per sheet (GOALS:86-89).

## 3j. Repeat-offender issues the owner called out

- "notice old problems still being there" (HIST:8); "run in loops getting same errors" (HIST:8); legends hugging top edge "occurs way too much despite me saying so many times" (HIST:7).

---

# 4. REVIEWER VERDICTS (committee and gates) about visuals

## 4a. User gates (all REQUEST CHANGES except one TWEAK)

| Date | Gate | Verdict | Why (visual only) | Source |
|---|---|---|---|---|
| 2026-11-26 | Re-Gate B, Sprint 3 output (4 cold clips: GD Rose and Bayes Night, by hydrogen and opus) | REQUEST CHANGES | All lint `0/0`, 41/41 suites, 40/40 golden. Owner paused about 50 times. 7 annotated screenshots: Rose black-layer flip at 0:13 and 0:14 and 1:02; unused space and small text (Rose 0:13, Night 0:21, dim label); Night missed glow and fade link at 0:46; giant pink stadium ring at 0:16. | LEDGER:56-58 |
| 2026-11-27 | Sprint 4 Re-Gate B (L2 Rose and Softmax Night) | REQUEST CHANGES | 7 screenshots: between-cut colour or state reversion in every scene; unwanted dark purple on Rose; over-lit non-exclusive focus and lost camera choreography; overused strikethrough; Night filled/hatched space needs a complete overhaul; remove X crosses. | LEDGER:71-78 |
| 2026-11-28 | Sprint 5 Phase 2 Re-Gate B (5 cold runs, Half-Life, Bloom, Simpson) | REQUEST CHANGES | Zero X, dark-flips or stadium rings, yet: question cards rushed; missed glow on spoken equation parts and visual links; over-glow of small percentage changes; Rose blur too strong; mid-beat `\tfrac` leak; stray blue line; inline `[` vs tall bracket. | LEDGER:88-91; DEC:17 |
| 2026-11-28 | Sprint 6 Scene 1 markup (6 clips, Neon vs Opus on Herd Immunity, Public Secret, CLT) | TWEAK | Question cards need the full focus effect; show-don't-assume; growth drawn in the picture; planned visual payoffs. | DEC:21 |
| after 2026-11-28 | Sprint 6 Re-Gate B (5 cold runs) | Awaiting the owner. L2 Opus score 3.68 out of 5, 0 P1 and 5 P2 items: Q-B exit ghost, card over subject, push-in edge clip, collapsed `[` in Queue | STATE/integration.md:24-25 |

Note on a Phase 1C step before these: the owner "reviewed the Phase 1C `t-basics` video/stills" and flagged stale, flat, wireframe look; the doc calls it a "User Visual Catch" (TASTE:91; B1/phase1c-verification-report.md:95 per grep, remediation section only, not read in full).

## 4b. Committee and automated tiers

- Phase 1A `mid $committee` (CMTE:9-17): three seats (Opus 5.5, Neon high, Sol 6.2) all said APPROVE WITH REVISIONS, not REQUEST CHANGES. Ten defects; visual ones: two competing camera paths and `S.g` ignoring camera scale (CMTE:15, 17, 29); `graphicFill` could be gamed by two 6 px marks (CMTE:17, 34); rose `c1-c3` (9.4 delta E) and `c2-c4` (6.7) too close for a naive colour check (CMTE:15, 34); `#cam/#tex` split would break the probe (CMTE:16); six taste options pruned because they would produce bugs, for example `s`/`S` case collapse, 1.02:1 faint backing, crimson-vs-`c3` collision (CMTE:36).
- L2 Opus perceptual scores in Sprint 5: 2.8, 3.8, 3.4, 4.2, 3.6 (STATE/integration.md:15). Sprint 6: 3.2, 3.8, 3.2, 4.4, 3.8 (STATE/integration.md:24). The two lowest-scoring items are hydrogen runs (2.8 Half-Life Rose in S5; 3.2 twice in S6). Opus runs score higher than hydrogen runs in both sprints.
- Earlier audits: V1 REVIEW.md "Medium 9"; V2 REVIEW-V2.md found 21 issues linters missed, including H1 (X under window), H2 (assert heavy tails without drawing), H3 (blank chips), M4 (cramped figures), M8 (mobile labels 5 CSS px) (HANDOFF:67-69, 84-85, 98).
- Lesson-film pilot reviews by the lead (not gates): v1 faults (GOALS:56), v4 faults (GOALS:69), v6 faults (GOALS:81), v7 flaws (GOALS:98-99), v8 still-open items (GOALS:123-124).
- Cold-author trial: a docs-only agent could not build a softmax lesson because the lesson kit expressed only a dense layer (GOALS:128-131). This is a capability gap, not a look verdict.

---

# 5. REFERENCE TARGETS the owner pointed to

## Images and files

- `ref/optical-density-target.webp` and `hero-number-target.jpg`: the "original template & style" the owner told the lead not to stray from (GOALS:79; paths as logged, I did not open them).
- `notes/src/user-review-matmul.webp`: owner screenshot on matrix legibility (GOALS:11).
- `notes/src/user-review-cosine-eq.webp`: owner screenshot on stacked fractions (GOALS:12).
- Owner's marked screenshots of v4 (GOALS:72).
- `recipes/autoencoder.json` via `forms/blocks.js`: the "detailed autoencoder look" for wide shots (GOALS:73).
- `/tmp/inkpress-sprint1-visuals/frames/v3-{rose,night}-*.png`: approved reference frames; `/tmp/inkpress-sprint1-visuals/final-pages.html` (`?p=rose|night|lesson&pi=0.42`): liked standalone pages (VIS:5-7).
- `/tmp/inkpress-sprint4-glow/glow-v2-locked-spec.md` plus approved frames: Sprint 4 glow evidence (VIS:13).
- `board-crayon-c1-levels.src.html` lines 101-150: exact crayon filter specimen for `#crayon-c1-0` (TASTE:34).
- V3 `v3-type.css` (Shantell Sans 600, warm plum `#3A2766`) as the working fix for the black-math problem (HANDOFF:79, 140; CREATIVE:87-100).
- Owner annotated screenshots under `/home/tusharsingh/.t3/userdata/attachments/thread-mcp-cc08a8c4-...-integ-regate-b-user-review-v1-0-*.png` (7 files, LEDGER:57-58) and `thread-mcp-7882bac9-...-integ-s4-regate-b-user-review-v1-*.png` (7 files, LEDGER:72-78).

## Other tools and styles the owner called good

- `/viz-os:class` and `/video` "have a good learning style" (GOALS:25, paraphrase).
- `$proff-viz` L3 style "is the guide" for interactive class form (V1, HANDOFF:94).
- Dark flat BlockFrame plates, one orange, glass pop-ups "yours" (HIST:21).
- "Inks on black" riso cover: `plugins/viz-os/skills/class/kit/cover.js` (HIST:22, 40).
- Look B felt-tip / offset fill / halftone; Cover A1 (HIST:22).
- Board look for video (the owner objected to the board *direction*, HIST:5).
- The viz-os `class` kit files named in HIST:36-41 (`vizos.css`, `board.css`, `parts.js`, `cover.js`, `pictures.js`) are how class and deck get their look today (HIST:35-41).

## Named creators and books

- No designer or book was named by the owner in any file I opened.
- 3Blue1Brown, Veritasium and Kurzgesagt, and Mayer, Sweller and Guo/Brame, appear only in the agent-written research STORY:18, 59-78. They were chosen by an agent, not pointed to by the owner. I could not confirm the owner endorsed them.
- Co-authored golden specimens the owner approved as few-shot benchmarks (COAUTH:101-131): Softmax and temperature (e^x ramp cutaway) and ROC/AUC with sliding fence.

## Not checked (gaps that matter)

- I did not open the actual image files, so I cannot describe the look of any reference.
- I did not read B1/phase1c-verification-report.md, B1/sprint1-story-proposal.md, B1/user-audio-locked.md or B1/w6-speed-research.md in full; one grep of the first two found no extra owner quotes.
- All "owner quote" lines tagged lead log were typed by the lead, so punctuation and ellipses may differ from the owner's original messages.
- The count per theme is my tally from the docs, not from the chat threads; the real number of owner messages is higher.
