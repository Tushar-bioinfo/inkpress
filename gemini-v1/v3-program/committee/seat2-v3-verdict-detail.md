# Seat #2 (Claude Fable 5.2) — Inkpress V3 verdict, full detail

Read-only review. No Chrome launched. All paths relative to the inkpress repo root.
"Observed" = read or run this session. "Reasoning" = my inference. "Unknown" = not verified.

## 1. Thesis

The 14 defects are mostly not agent forgetfulness. They are (i) guardrails that are documented but do
not exist, (ii) guardrails that exist but cannot see the failure, (iii) contract lines that license the
defect, and (iv) a free-scene path (hand-written HTML + Ink.cue) that sits outside the kit, the linter
and the skills. V3 should make the right thing the default and the wrong thing a thrown error or lint
failure, and add almost nothing to prompts.

## 2. Root causes, each with evidence

R1. Lint rules promised by the contract do not exist. DESIGN.md:205-207 names `reg-violation`,
    `small-offset`, `dup-number`, `empty-quadrant` as tools/lint checks. grep over the repo finds these
    strings only in DESIGN.md, its dist copy and one v2-program doc; zero hits in any .js/.mjs. (Observed)
R2. The cue concurrency guard is not the binding constraint. I compiled the three showcase cue lists in
    Node WITHOUT `allowManyMoves`: all three compile (A 8 cues, B 4, C 4). Yet all three pass the opt-out
    flag (showcase-a:56, showcase-b:59, showcase-c:92). The crowding comes from `S.key` drivers and
    always-on drawing (showcase-b:72-80 probe path, :137 map build 8-16 s, no `appear` cues at all in B),
    which cue.js:290-318 cannot see. (Observed)
R3. Whole components glow. cue.js:343-345 `targetMatches` is a two-way prefix match, so
    spotlight('bayes.loupe') (showcase-a:51) makes the parent 'bayes' live. Node run: state(plan,14,'bayes',
    {dark:true}) = {live:1}. comp.js:561 and :599 pass that `live` to the whole component group, and
    ink.js:2233-2237 puts the filter on every item. glowCss (ink.js:548-551) is two stacked drop-shadows,
    5 px at 0.85 and 16 px at 0.55. Result: frame, hatch, every pip glows = Shot 12. (Observed)
R4. Title is not an intro. ink.js:2840-2848 draws the title at alpha 1 - tw(t,1.4,2.0) and line 2849 calls
    the scene draw unconditionally in the same frame. looks.js:241-243 places it at (960,120), size 72.
    showcase-a:113-117 draws the PPV hero from t=0 with no `appear` cue = Shot 04. showcase-b:65 uses
    hold:'stay'. Showcase A's title is 6 words; DESIGN.md:23 says at most 4. Nothing checks it. (Observed)
R5. Dots behind digits are written into the components and allowed by the contract.
    conv-window.js:139-144 maps weights to tone1..4; :296-303 and :316-327 put that tone under the digit
    text. bayes-population.js:133 keeps tone3 under the pip grid; :262-263 tone3/tone2 bar with the
    "n/N" label on it at :272. DESIGN.md:28-29 allows full tone for "a cell data bar, a probability area"
    and DESIGN.md:170-171 (table as chart) asks for tone bars in cells. (Observed)
R6. Label collision is opt-in and the showcases opt out. micro.js:212 `fixed:true` reduces the search to
    the given spot; micro.js:213 obstacle checks run only with `avoidObstacles:true`. Showcases pass
    `fixed:true` on nearly every label (showcase-b:122,123,158,161; showcase-c:174,176).
    micro.leader draws its label through drawTextSlot at the line end (micro.js:1149-1157) with no
    collision search, in the 'hand' font (micro.js:1152) = Shot 05 "H CROP 12x12" on its own leader.
    `window.__inkOverlaps` (showcase-a:131, b:180, c:191) has no reader in tools/ or cli/. (Observed)
R7. Light-palette spotlight is a plain circle: cue.js:721-730, r = max(w,h)/2 + 12, 5 px, c3.
    On the 320 px square H map that is r = 172: it cuts the square's corners (corner distance 226) and its
    top sits 12 px above the box, inside the 34 px label drawn 24 px above the box (showcase-b:157-158)
    = Shot 08. (Observed code; the distances are arithmetic.)
R8. Free scenes escape the linter and pre-check. tools/lint.mjs:902-907 reads source only from
    scenes/<id>.js; with no source, analyzeRawColours returns 0 (lint.mjs:202). showcase-b:45-51 builds a
    colour with String.fromCharCode(35) + hex, which no regex at lint.mjs:206-209 can match; that is the
    flat magenta square in Shot 08. catalog budget-check handles figure .json, .slot.js and film .js only
    (catalog.mjs:1663-1670). (Observed)
R9. The skills never mention the V2 engine. grep count of "Ink.comp|Ink.cue|Ink.micro|--list comps|
    --list cues" is 0 in all three SKILL.md files, although catalog.mjs:87,279,295 serve those lists.
    plugin/SKILL.md section 3 says never hand-pick coordinates; showcases hand-pick all of them
    (showcase-a:80-81,111; showcase-b:87,98,128,139-140). (Observed)
R10. Caption cut is CSS, not content. lesson.html:12-14: fixed 22 px, height 56 px, `white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis`. The cut caption (he-unmix-film.js:71) is 10 words, under
    the 14-word cap at lesson.js:71 and :997. A word cap cannot guarantee width. The caption is DOM outside
    the stage, so stage lint cannot see it. (Observed. Exact viewport threshold: unknown.)
R11. flyTrail (lesson.js:1756-1765) draws three copies of the number string (alpha 1, 0.16, 0.06) along a
    sine arc with no avoidance = ghost "0.75" on the axis in Shot 13. Why the existing `textOnLine` lint
    did not flag it: unknown.
R12. No camera for free scenes. cue `scale` is clamped to 0.6-1.6 (cue.js:100), spotlight push to 1.3
    (cue.js:128). A real camera exists only in the film runtime (lesson.js:1111, 1186-1203, 1275-1288) and
    tour.js (:9, :65-74). So Showcase B could not zoom into the patch. (Observed)
R13. `travel` is a 10 px dot (cue.js:894) with 3 smaller trail dots; DESIGN.md:153 says "a photon flies".
    That is the "tiny ugly ball" and the contract asks for it. (Observed)
R14. motion-lab effects draw their own toy assets from raw coordinates (effects-ext.js:512-573 basisShear
    draws its own panel and grid; :580-609 residualSquare its own point) and put print-register offsets on
    data shapes (:550-552, :596), against DESIGN.md:42 and :79. Ink.fx.bluntArrow (:747) duplicates
    Ink.micro.bluntArrow (micro.js:1206). (Observed)

## 3. Screenshot by screenshot

01 spatial-niche: cells are 20-30 px blobs; no LOD floor (R-lod below). Low-detail asset, not a layout bug.
02 flagships: S(180)/M(460)/L(920) of one component packed into one frame; comp.js:51,91-99 picks LOD by
   width only, nothing rejects a box below the LOD's minimum. Hand font + mono labels mixed.
03 night fill: R5 (tone3 under pips, hollow pips over hatch, label on dotted bar).
04 night title: R4.
05 conv reuse: R5 (kernel/product cells), R6 (leader label), R7 (spotlight circle on window).
06 rose crammed: 4 groups + hero number, hand-picked boxes (R9); no balance/gutter lint; lint `hero`
   (lint.mjs:594-620) measures the union ink box, which is always near centre for a full-stage layout.
07 conv-kernel: tone dots in 40-60 px cells alias against the 7-14 px dot pitch; hatch on a kernel column.
08 pathology: R2, R7, R8, R12, R13; 5 groups on stage against Law 2's 3 (DESIGN.md:19-20); basisWarp plot
   labels in a different font than the map labels; "OD_G" label has no clearance check against the tissue.
09 night alignment: same as 06; left block and right block not on a shared grid.
10 library catalogue: 14 tiles at about 150 px; detail knob `q` exists (comp.js:690, :717) but unused.
11 motion lab: R14.
12 night glow: R3.
13 text cut: R10, R11.
14 least squares: tone squares + hatch plot background + tag over the plot; "b 0.04 / R2 0.00" on hatch (R5).

## 4. (a) Story-first pacing contract

4.1 Beat plan = data, written before code, validated in pure Node by `ink catalog --budget-check`.
    scenes/<id>.beats.json:
    { "id": "...", "question": "<= 8 words",
      "beats": [ { "id": "overview", "idea": "<= 8 words, one idea",
                   "focus": "tissue",              // exactly one anchor id, or "*" for the wide beat
                   "show": ["tissue","lamp","plot","maps"],   // groups at full alpha, max 3 unless focus "*"
                   "context": ["plot"],            // groups kept at context alpha
                   "cam": "wide" | { "to": "tissue.patch", "fit": 0.62 },
                   "change": "none" | "<driver id>", // at most one driver moves in a beat
                   "mark": ["tissue.epithelium", "EPITHELIUM"],
                   "hold": 2.0 } ] }
    Throws: beat without focus; more than 1 driver changing; more than 3 groups in `show` when focus is
    not "*"; a `cam.to` target that is not a declared part; first or last beat not `cam:"wide"`; fewer than
    3 beats.
4.2 Thresholds (proposed; DESIGN.md:149-152 today says move 0.6-0.9 s, hold 0.8 s):
    camera move 1.4 s `io` (range 1.2-1.8; lesson.js:14 already uses 1.8); zoom factor 1.0-3.0;
    one camera move OR one driver change OR one cue at a time (camera counts as moving);
    hold after every change >= 1.2 s; beat length >= 3.0 s; wide opening hold >= 2.5 s;
    non-focus groups 0.25 alpha during a focus beat (0.40/0.50 today, cue.js:383);
    effective text >= 34 px after zoom (ink.js:813-821 already records this);
    A -> B -> A: the closing wide camera equals the opening one exactly.
4.3 Camera API (new 12th cue verb, pure function of plan and t like the rest of cue.js):
    ['camera', 'tissue.patch', { fit: 0.62, dur: 1.4, until: 9.0 }]
    Ink.cue.camera(plan, t, anchors) -> { x, y, scale }   // identity outside camera cues
    Ink.cue.stage(S, plan, t, anchors, drawFn)            // wraps drawFn in S.g({x,y,scale})
    Stroke invariance: reuse strokeScale (cue.js:470) and makeCueProxy (comp.js:366-448).
    Dimming: ['focus', id, { dim: 0.25, until }] = spotlight without glow or ring.
4.4 Showcase B as six beats: (1) wide, all four groups, 2.5 s hold; (2) camera to tissue.patch, fit 0.62;
    (3) mark EPITHELIUM with the new marker; (4) dim rest to 0.25, in-place absorption: N parallel rays
    enter the patch, ray count and beam width fall as I = I0 * 10^-OD (already computed, showcase-b:112-113),
    patch tint deepens; nothing travels across the stage; (5) cut or camera to the OD plot at >= 620 px,
    alone; (6) camera back to wide, then one driver moves the probe and all groups respond together.
4.5 Lint `tiny-mover`: a moving item under 64 px on its short side that travels more than 300 px fails,
    unless it is a number of >= 44 px. DESIGN.md:153 must be reworded.

## 5. (b) Mechanical guardrails (no prompt growth)

tools/lint.mjs (same single lint page, no extra browser launch):
  text-on-pattern  text box overlapping a tone1-4 or hatch fill by > 5 % of its area -> fail
                   (hero patch exempt: ink.js:1199 isHeroPatch; DESIGN.md:160-162).
  pattern-stack    dots/pips with r < 8 drawn over a tone fill -> fail.
  balance          free-space left vs right of the union of object boxes (ink.js:2210 objectBoxes) differs
                   by > 8 % of stage width; gutters between groups < 48 px or unequal by > 25 % -> fail.
                   Layout-aware: `hero+read` (DESIGN.md:143) is exempt from left/right symmetry.
  groups           more than 3 groups above 0.5 alpha in a non-wide beat -> fail (Law 2).
  glow-count       more than 12 filtered elements, or glow area > 6 % of stage -> fail.
  caption-cut      #say scrollWidth > clientWidth, or more than 2 lines -> fail.
  lod-fit          component drawn in a box below its LOD minimum -> fail.
  title-words      title over 4 words -> fail (pure Node).
  tiny-mover       see 4.5.
  plus the four promised and missing rules (R1).
  Source scans (pure Node, any .html/.js scene): `allowManyMoves`, `fixed: true` count > 2,
  `allowOverlap`, `fromCharCode`/string-built colours, hand-typed boxes outside `Ink.micro.layout`.
  Feed inline <script> source to rawColour for .html scenes (fix lint.mjs:902-907).
engine: micro.label keeps checking collisions when `fixed:true` and raises S.issue instead of moving
  (micro.js:212); avoidObstacles default true (micro.js:213); `window.__inkOverlaps` replaced by S.issue,
  which lint already reads (lint.mjs:396-399).
  New `Ink.micro.layout(S, { slots: '1' | '1-1' | '2-1' | '1-1-1', gap: 64 })` returns centred boxes.
cli/catalog.mjs: `--scaffold scene` writes the beats file plus a scene that uses layout slots;
  budget-check accepts scene files.
plugin/SKILL.md: one line in the rung-4 sentence pointing to `--scaffold scene` and
  `--list comps|cues|fx`. No rule text; lint messages already carry the fix (lint.mjs:233).
DESIGN.md: fix the three licensing lines (28-29, 153, 170-171) and delete or implement 205-207.

## 6. (c) Craft specs

c1 Marker (cue.js:721-783, micro.js:1139-1158). Two passes, no filter (DESIGN.md:90):
   shadow pass: same path, offset dx +3, dy +3 px, colour = token mixed 50 % toward paper on rose
   (same recipe as the hero-number tint copy, DESIGN.md:163-165), token at 0.35 alpha on night;
   ink pass: 3 px, round caps, wobble 0.8, alpha 1, c3 (rose #D4276F, night #FFD23F).
   Shape: target short side >= 160 px -> four corner brackets, arm = clamp(0.18 * short side, 18, 44),
   10 px outside the box; smaller -> rounded rectangle (r 12) 8 px outside. No circle on rectangular targets.
   Night: marker never glows (cue.js:736 live -> 0). Label: look label font, not 'hand'; >= 12 px from the
   marker, >= 10 px from any reserved line; leader stops 8 px short of the label box; label placed through
   Ink.micro.label with obstacle avoidance.
c2 Glow (ink.js:548-551, 2233-2237, 673; comp.js:561, 599; cue.js:343-345):
   glowCss -> drop-shadow(0 0 3px rgba(hue, 0.70k)) drop-shadow(0 0 9px rgba(hue, 0.22k)).
   Only on items flagged focal: text/number digits, or shapes stroked in c1-c4 with box area <= 6 % of
   stage. Never on tone/hatch fills, ink/mute/paper strokes, frame rects. targetMatches becomes one-way
   (a cue on a child no longer lights the parent); the parent passes `focus:[part]` to comp.render, which
   already redraws only that part (comp.js:595-631).
c3 Cells (conv-window.js:139-144, 296-327, 369; bayes-population.js:94-97, 131-134, 262-272):
   shared helper Ink.micro.cell(S, box, v, { max, signed }). Flat solid fill, never a pattern, under text.
   Signed weights -2..+2: positive c1, negative c2; alpha rose 0.14 (|1|), 0.28 (|2|); night 0.22, 0.40;
   zero = paper. Digits in `ink`, 44-56 px, cell >= 56 px. Geometric twin: a 6 px bar at the cell foot,
   width proportional to |w|. My hand estimate of contrast for ink on the strongest fill: about 9.8:1 on
   rose, 7.6:1 on night (not measured in a browser).
   Feature maps: 5 flat steps of the sign hue, alpha 0, 0.18, 0.36, 0.58, 0.82; active cell = 3 px c3
   ring. Tone fills only on shapes >= 120 px short side with no text inside.
   Bayes: pips on a flat tint (0.12 rose, 0.20 night; bayes-population.js:131 already does this for one
   region at LOD l); rejected cases as hollow pips on plain paper, no hatch under pips; ratio bar flat
   (0.85 / 0.35 alpha) with the n/N label outside the bar or on a flat segment using pickContrastToken
   (ink.js:539-546).
c4 Title (ink.js:2840-2849, looks.js:237-256): hold 'intro' becomes a real intro. Centre (960,540), size
   96-120, <= 4 words. 0-0.4 s pop in, hold to 1.6 s, 1.6-2.0 s fade out, 0.2 s empty stage. The scene is
   not drawn before 2.2 s and receives t - 2.2. hold:'stay' allowed only for static stills, where the
   layout box shrinks by 110 px at the top. Gate by a scene version field so old `?t=` goldens keep
   their timing.
c5 Caption and layout (lesson.html:12-14, lesson.js:71, 997, 1756-1765):
   #say: white-space normal; text-wrap balance; max 2 lines; line-height 1.25;
   font-size clamp(18px, 1.9vw, 30px); no ellipsis; stage height uses a 2-line reserve. Add a 72-character
   cap beside the 14-word cap. flyTrail: one number on a paper chip (0.9 alpha, 6 px pad) plus a 2 px
   dashed arc, no text ghosts; landing spot at least 0.6 x font size from any axis line.

## 7. (d) Transferable motion and detailed assets

Ink.fx.define(id, { needs: { on: 'point|box|segment|path|grid', to: ... }, moving, focus, dur,
                    draw(S, A, p, o) })   // A = anchors resolved from Ink.comp.render(...).anchors
Used as a cue: ['fx', 'square', { on: 'fit.pt3', to: 'fit.line' }], so compile-time focus and
concurrency rules apply (cue.js:27-39, 219-318). Anchors get a `kind` field and grid sub-addresses
('conv.kernel[1,2]'); today parts are untyped mixes of box, cx/cy/r, x1..y2, pts (comp.js:128-156).
  residualSquare -> fx.square(point, point on line)      any point/prediction pair
  dualSync       -> fx.link(from, to, { carry })         any two anchors; replaces the travel dot
  pulseCascade   -> fx.pulse(path[])                     any edge list
  sweep          -> fx.sweep(grid, window)               any grid part
  condCrop       -> fx.crop(box, keepBox)                any area chart
  ghostTrail     -> keep (already generic, effects-ext.js:683-705)
  basisShear     -> not an effect: tween the basisWarp component's matrix state
  bluntArrow     -> delete, use Ink.micro.bluntArrow
  texMorph, ponder -> keep; anchor texMorph by math id
All effects draw in the instrument register (no offsets on data shapes).
LOD = information contract plus a minimum box, declared in Ink.comp.define and enforced by `lod-fit`:
  S  <= 220 px: silhouette + one state cue, no text, context plane only
  M  460-700 px: structure + one quantity encoding, <= 3 labels
  L  >= 900 x 620 px, one per stage: cause, mechanism, quantity, context; >= 6 named parts; smallest
     teachable part >= 48 px; digit cells >= 56 px
Tiles and parts use the existing `q` knob (comp.js:690, :717) as q0/q1/q2 instead of new files.
Review sheets show L one per row at >= 600 px.

## 8. (e) Tokens and memory

Observed: SKILL.md sizes 4986, 3414, 3586 bytes; eight component cards total 5613 bytes; catalog serves
comps and cues lists. The 73-98 % saving: unknown, I found no measurement to re-check this session.
V3 cost: +1 skill line, +2 lines per component card (LOD minimum box, focal parts). The beats file
replaces free-form planning prose. Every new rule is a default, a throw, or a lint message with its fix.
Memory: beats validation, cue compile, caption length, title words and source scans run in pure Node.
Browser checks ride on the one existing lint page behind the existing lock (tools/chrome.mjs:163, :490;
read by grep, not tested). Fewer filtered elements should lower Chrome memory; size of the gain unknown.

## 9. Order of work

Phase 1 (shared, before any scene thread):
 1 lint: implement the missing and new rules; lint inline HTML scenes; source scans
 2 cue.js: one-way targetMatches, marker, camera + focus verbs, 1.2 s default hold
 3 ink.js: intro title, glow gating and glowCss
 4 micro.js: cell helper, layout slots, collision-on-fixed, leader label routing
 5 lesson.html caption, lesson.js flyTrail
 6 catalog scaffold scene + budget-check for scenes; one skill line; card lines
 7 DESIGN.md corrections; one `pack` into dist afterwards (dist copies already differ in git status)
Phase 2 (per scene): B as six beats; A as two scenes or beats of <= 3 groups with a smaller hero number;
 C cells and marker; flagships at L only; library q levels; stress tests.

## 10. Risks

 - Camera targets need anchors before the frame is drawn: needs a no-draw measure pass or declared boxes.
 - Intro title shifts scene time: breaks `?t=` goldens unless versioned.
 - One-way targetMatches changes current showcase behaviour and test/v2-visual-engine.test.mjs expectations.
 - `balance` can false-positive on intended asymmetric layouts.
 - text-on-pattern vs the hero patch (dots behind hero numbers are by design); user did not flag it; exempt.
 - Marker corner brackets and label font are my design judgement; the user is the visual head.

## 11. What would change this verdict

Cheapest decisive check: one serialized `node tools/lint.mjs` run on showcase-b. If today's lint already
fails it, the main cause is that lint was not a gate for free scenes, and gating moves to the top of
Phase 1 ahead of new rules. If it passes, R1-R8 stand as written.
