# Inkpress Video Authoring & Pedagogy Manual (`TEACH-VIDEO.md`)

Read once per episode before editing `SPINE.md`, `assets.js`, and `episode.json`. This manual defines the voice, visual-proof pedagogy, 5-move beat structure, golden specimens, composition, timing, schema, and Gate 6 contract enforced by `Ink.video`, `cli/video.mjs`, `cli/video-lint.mjs`, and `tools/lint.mjs`.

**Golden Rule:** Minimal stage text never means minimal information — draw crisp, registered (`S.g({ reg: true })`) precision data/anatomy, prove every causal/geometric claim in motion on screen (zero unshown mental math), cut directly into the mechanism doing the work, and keep the voice warm, conversational, and unhurried.

---

## 1. Six User-Locked Voice & Visual-Lock Rules (Non-Negotiable)

Every `/ink-video` episode MUST obey all 6 rules below. Cold agents must never revert to clipped textbook bullet prose, static table lectures, or Input -> Output teleportation.

### Rule 1 — Conversational "Friend-Over-Coffee" Voice (Warm, Slightly Wordy, Human)
- Imagine the listener is half-tired and **not** excited to study right now. Grab and hold attention with relatable hooks (*"pause with me for a second — this next part is where almost everyone accidentally grabs the wrong number"*, *"your brain naturally goes..."*).
- Allow fuller, slightly expansive, slightly messy human phrasing instead of clipped textbook bullet-points read aloud.
- Use natural spoken bridges and check-ins (*"right?"*, *"here's the wild part"*, *"think about it this way"*, *"and what I mean by that is..."*, *"all that really means is..."*).

### Rule 2 — Keep Real Technical Terms, Then Unpack Them Generously
- Plain English **never** means hiding or dropping real technical vocabulary — otherwise the learner never learns what concepts are actually called in class, papers, or exams.
- **Mandatory 2-step pattern:** Name the real technical term (*one-sided / one-tailed*, *two-sided / two-tailed*, *critical value `t*`*, *degrees of freedom*, *logits*, *softmax*, *entropy*, *decision threshold*, *True Positive Rate / Sensitivity*, *False Positive Rate*, *AUC*) -> immediately unpack it conversationally with enough plain-English intuition + visual action that the learner truly feels what it means.

### Rule 3 — Divide Dense Concepts into Calm, Breathing Beats
- Never cram two conceptual turns (e.g., 1-sided `0.05` trap + 2-sided `0.025` split) into one rushed beat.
- **Divide** into separate short beats (`~3–5` spoken lines / `30–65` words each) separated by `1.50 s` inter-beat gaps (`holdSec: 1.20` + `leadSec: 0.30`) and `[pause 0.7]` default (`0.60–0.80 s`) inline pauses at `0.92×` Kokoro cadence (`[120, 162]` spoken WPM target).

### Rule 4 — "BINGO" Rule: Zero Unshown Mental Math (Back-and-Forth Visual Proof)
- **Root defect prevented:** Writing a clear causal/geometric explanation while leaving the viewer parked on a static table or equation card forces the viewer to picture the geometry in their own head — defeating the entire point of a video.
- **Mandate:** Whenever narration states a causal, geometric, area-based, or comparative claim (*mirror, split, shrink, stretch, explode, push outward, spill, leaves X% in the middle, overlap, one-sided vs two-sided, sharpen/flatten*), the camera **MUST physically show it in motion** using active cinematography:
  - Hard cuts / pull-outs / split-screen back-and-forth between representations (**Table <-> Curve AUC**, **Raw Bars <-> Function Curve <-> Probability Bars**, **Overlapping Distributions <-> Live ROC Plot**).
  - Zooms into the exact area/gap/overlap being spoken about, live shading/morphing, timed pauses, and snap-backs to pay off the decision.
  - Treat the stage like an **immersive visual teaching wall**, never a static slide deck.
- **Linter gate (`cli/video-lint.mjs`):** `static-table-causal-claim` (**Error**) rejects any beat stating a causal/geometric/area claim while the stage holds only a static table/text plate without a `kind: "contrast"` or `kind: "cutaway"` visual proof cue targeting geometry/plot parts.

### Rule 5 — Micro-Mechanism Cutaways (The `e^x` Ramp Standard)
- Never teleport magically from Input -> Output (`logits [4, 2, 1]` -> `probs [84%, 11%, 4%]`, or `95% CI` -> `2.160`).
- **Cut/zoom directly into the engine doing the mathematical or physical work:**
  - Cut/zoom onto a quick **`e^x` ramp** where `4` shoots up to `54.6`, `2` lands at `7.4`, and `1` sits at `2.7`, so the viewer *sees* why dividing by `T = 0.5` explodes the gap exponentially.
  - Cut from the `t`-table `1.771` cell back to the `t(13)` curve shading `0.05` right + mirrored `0.05` left (`= 10%`), visibly squeezing the center belly down to **`90%`**.
  - Zoom into the exact overlap beneath the sliding threshold fence so the viewer watches the teal healthy tail spill into the positive side as false alarms rise.
- **Linter gate (`cli/video-lint.mjs`):** `mechanism-cutaway-present` (**Error at final / Gate 6**) requires at least one explicit `cutaway: true` in `shows[]` (or `kind: "cutaway"`) on every episode with mathematical transformations or lookup traps.

### Rule 6 — Formula-First Provenance + 4-Angle Transfer Intuition
- **Study Data -> Formula-First Named Recipe -> Operand-by-Operand Provenance:**
  1. **Learner-Level Gate (`learner.yaml` via `ink learner show`):**
     - `knows >= 2` (`meta.prereqKnows >= 2`) -> 1-clause verbal anchor (*"Recall `SE = s / √n`..."*), then plug (waives full provenance expansion).
     - `knows <= 1` or unknown -> motivate *why* the recipe exists and reveal the symbolic/plain-words recipe first (e.g., `SE = s / √n`, `ME = t* × SE`) **before** any plugged number appears.
  2. **One-Number-at-a-Time Provenance:** Substitute each operand on its own `clause:i` `subCue` with focus spotlight + sibling-fade and `{ provenance: { symbol, meaning, color } }` color-locked to the Symbol Ledger, while speech names **both value and meaning** (*"9.5, our sample SD of individuals, divided by the square root of 14, our sample size"*).
  3. **Linter gate (`cli/video-lint.mjs`):** `formula-provenance-missing` (**Error**, unless waived by `prereqKnows >= 2`).
- **4-Angle Transfer Intuition Contract:** Every core concept organically hits all **4 angles** folded into existing scenes (`<= 3` new ideas/ep) and declared via `meta.angles` (`{ logical, mathematical, visual, geometrical }`) or beat-level `angles[]` (`four-angle-coverage` Error at final):

| Angle | What It Proves to the Learner | Example (`t-basics`) |
|---|---|---|
| **Logical** | *Why* the rule exists (cause -> effect) | Estimating unknown `σ` with noisy `s` adds uncertainty -> wider margin |
| **Mathematical** | Named recipe + unit-checked provenance steps | `SE = s/√n -> 9.5/√14 = 2.539`; `ME = t*×SE -> 2.160×2.539 = 5.48` |
| **Visual** | Color-locked tokens, `F4-C` spotlight + sibling fade, `4A` trap strike | Coral `s`, teal `n`, amber `t*`; `c2` strike on `1.771` vs `c3` pick `2.160` |
| **Geometrical** | Area/length/slope truth on curve, ramp, or axis | Splitting `5%` tail area into `0.025 + 0.025` pushes cutoff outward `1.771 -> 2.160` |

---

## 2. Mandatory 5-Move Beat Structure & 3 Cross-Domain Golden Specimens

### 2.1 Mandatory 5-Move Beat Structure (Anti-Fade Contract)
Every core teaching beat sequence MUST follow these 5 moves in order:
1. **Hook a real misconception / reluctant-listener tension** (*"pause with me — this is where almost everyone grabs the wrong number"*).
2. **Name the real technical term** (*one-sided / two-sided*, *logits / softmax / entropy*, *decision threshold / Sensitivity / ROC / AUC*).
3. **Generous conversational unpack** (*"what I mean by that is..."*, *"all that really means is..."*).
4. **Walk the logic / math out loud** (symbolic recipe first, operand-by-operand provenance naming value + meaning).
5. **Back-and-forth visual proof + micro-mechanism cutaway** (live cut/zoom into the curve, ramp, or overlap — NEVER static-table mental math).

> **Domain-Agnostic Calibration Anchors (Never a Fixed Template):** The 3 golden specimens below (`t-basics`, `Softmax T`, `ROC/AUC`) are **domain-agnostic style and depth calibration anchors — never a fixed template or topic checklist**. Author the cutaway native to your subject — e.g., a **matrix projection** collapsing 2D points onto a principal eigenvector line, an **enzyme binding pocket** closing around a substrate to lower activation energy, or **wave cancellation** where crest meets trough point-by-point to flatten amplitude.

### 2.2 Golden Specimen 1 (Statistics) — `t-basics` (`s03.0a` -> `s03.0b` -> `s03.a` -> `s03.b`)
*Demonstrates divided breathing beats, generous term unpacking, and **Table <-> Curve AUC Back-and-Forth Visual Proof**.*

#### Beat `s03.0a` — The 95% Intuition & One-Sided Trap (~14–16 s)
> **Spoken:**
> "Okay, before we even touch a `t`-table, pause with me for a second — because this next part is where almost everyone accidentally grabs the wrong number. `[pause 0.6]` We want a ninety-five percent confidence interval, right? So your brain naturally goes: easy, one hundred minus ninety-five leaves five percent, which is point zero five. `[pause 0.6]` And you're right that point zero five is our total leftover **tail area** — the little slice of the curve sitting outside our middle ninety-five percent. `[pause 0.7]` Now, if you shove that entire point zero five into just *one* end of the curve, that's what we call a **one-sided** — or **one-tailed** — cutoff. What I mean by that is you're only guarding against being wrong in one direction, so the fence doesn't have to walk very far out."

- **Visual Choreography:**
  - `clause:0`: Clean `t(13)` curve solo on stage; soft `?` floats over the outer tails.
  - `clause:1`: Middle `95%` belly glows warm (`c1`); crisp `100% − 95% = 5% (0.05)` floats above.
  - `clause:2`: Outer tail region pulses (`tail area` bare `L3` crayon label glows).
  - `clause:3`: Entire `0.05` coral crayon wedge packs into the **right tail only**; vertical fence drops closer to center (`one-sided: 0.05 in right tail`).
  - `post`: `1.20 s` hold + `0.30 s` next lead (`1.50 s` calm inter-beat breath) before `s03.0b`.

#### Beat `s03.0b` — Unpacking "Two-Sided" & Watching the Fence Push Outward (~14–16 s)
> **Spoken:**
> "But think about our fourteen patients' resting pulse — our sample mean `x̄` is sixty-three point three, and we honestly have no idea whether the true unseen population mean `μ` is *higher* than sixty-three point three or *lower* than sixty-three point three, right? `[pause 0.7]` Because we can miss on *either* side, a confidence interval has to be **two-sided** — or **two-tailed**. `[pause 0.6]` All that really means is we can't dump all five percent on one end; we have to split that point zero five fairly down the middle, putting point zero two five — two and a half percent — in the left tail and point zero two five in the right tail. `[pause 0.7]` And look at what happens to the shape when you slice a tail in half: to squeeze half as much area into the corner, the cutoff fence has to slide further outward away from the center."

- **Visual Choreography:**
  - `clause:0`: Brief visual callback `x̄ = 63.3` with gentle left/right `μ?` arrows (`higher?` / `lower?`).
  - `clause:1`: Formula `0.05 / 2 = 0.025` glows cleanly above the curve (`two-sided / two-tailed`).
  - `clause:2` (`kind: "contrast"`): **Live morph/cutaway:** The right `0.05` coral wedge physically splits in half — one half glides smoothly across the curve into the left tail, leaving symmetric `0.025` left + `0.025` right wedges while `95%` stays locked in the middle.
  - `clause:3`: **Zoom (`1.45×`) onto right tail fence:** As the right wedge thins from `0.05` -> `0.025`, the vertical cutoff fence visibly slides outward away from center (with an outward motion arrow).
  - `post`: Pull back wide + `1.50 s` breath.

#### Beats `s03.a` -> `s03.b` — Opening the `t`-Table with Live Table <-> Curve AUC Back-and-Forth (~18–20 s)
> **Spoken (`s03.a`):**
> "Now when we open the Student `t`-table, that whole picture pays off immediately. `[pause 0.6]` We slide down to row thirteen for our **degrees of freedom** (`df = n − 1`), and right at the top we see two neighboring columns: point zero five in one upper tail, and point zero two five in one upper tail."
>
> **Spoken (`s03.b`):**
> "That one point seven seven one sitting under point zero five is the classic trap — `[pause 0.6]` because if you put point zero five on the right *and* mirror point zero five on the left, you've lost ten percent total, leaving only a ninety percent interval in the middle, not ninety-five. `[pause 0.7]` So we cross out one point seven seven one, step one column over to point zero two five per tail, `[pause 0.6]` and lock in two point one six zero as our **critical value**, `t*`."

- **Visual Choreography (Back-and-Forth Visual Proof — ZERO static-table mental math):**
  - `s03.a`: `t`-table opens with mini tail icons in the `0.05` and `0.025` column headers matching the two curves just seen; row `df = 13` glows; each column header glows as named.
  - `s03.b` Shot 1 (Table Zoom `1.28×`): Camera pushes onto **`1.771`** under `0.05`.
  - `s03.b` Shot 2 (**Hard Cutaway to `t(13)` AUC Curve**, `shows[]: { kind: "cutaway", cutaway: true, target: "tCurveAuc" }` — during *"because if you put 0.05 on the right and mirror 0.05 on the left..."*): Right tail shades `0.05` coral -> left tail mirrors `0.05` coral -> both tails pulse together (`0.05 + 0.05 = 10%`) -> center belly visibly shrinks and stamps **`90%`** (with a soft `≠ 95%` shake).
  - `s03.b` Shot 3 (**Snap Back to Zoomed `t`-Table**): Bold `c2` crayon strike (`4A`) slashes cleanly over `1.771` (`0.05/tail -> 90% 2-sided`) -> camera pans right one column to `0.025` -> quick split-peek confirms `0.025 + 0.025 = 5%` / **`95%` middle** -> snaps back to **`2.160`** with `F4-C` dual-pass spotlight as `t*`.

### 2.3 Golden Specimen 2 (Machine Learning) — Softmax & Temperature (`T`)
*Demonstrates the **Micro-Mechanism Cutaway (`e^x` ramp)** standard.*

1. **Raw scores (`logits`) & why "highest wins" isn't enough:**
   > "Picture an AI trying to finish the sentence *'The cat sat on the ___'*. Before it picks a word, the model hands out raw preference scores — what engineers call **logits**. What I mean by that is just unfiltered points: say `mat` gets `4`, `roof` gets `2`, and `moon` gets `1`. `[pause 0.7]` Now, you can't roll a weighted die using raw scores like `4, 2, 1` because they don't add up to 100%, right? `[pause 0.6]` So we run them through a converter called **softmax**, which uses exponentials (`e` to the power of each score) to stretch differences and turn those raw points into clean probabilities that sum to `1`."
   - *Visuals:* Three word bars (`mat`, `roof`, `moon`) rise as crayon bars (`4`, `2`, `1`, bare `L3` label **`logits`**). **Cut/zoom onto a quick `e^x` ramp (`kind: "cutaway", cutaway: true`):** `4` shoots way up to `54.6`, `2` lands at `7.4`, `1` sits at `2.7` -> **Transition** normalizes them into a 100%-stacked bar (`mat 84%`, `roof 11%`, `moon 4%`).

2. **Turning Temperature (`T`) down — sharpening into a robot:**
   > "Here's the wild part: before softmax ever touches those logits, we divide every score by a single dial called **temperature**, written `T`. Think of it like a contrast slider for confidence. `[pause 0.7]` If you turn `T` *down* below `1` — say `T = 0.5` — dividing by half actually *doubles* every score! So `4, 2, 1` suddenly become `8, 4, 2`. `[pause 0.7]` And because `e^x` explodes on bigger gaps, `mat` doesn't just win anymore — it crushes the competition, shooting up to `98%` while `moon` basically vanishes. That's what we mean when we say low temperature **sharpens** the probability distribution: the model plays it super safe, almost robotic."
   - *Visuals:* Hand-drawn dial **`T`** clicks from `1.0 -> 0.5`. **Back-and-forth:** Formula `z / T` glows (`4/0.5 = 8`, `2/0.5 = 4`, `1/0.5 = 2` with operand provenance) -> raw bars stretch twice as tall, opening a huge gap -> **Zoom into `e^x` ramp (`cutaway: true`)** as `e^8` rockets off the top of the frame -> **Cut back** to probability bars: `mat` spikes to **`98%`** (`F4-C` spotlight), while `roof` (`1.8%`) and `moon` (`0.2%`) flatten to slivers.

3. **Turning Temperature (`T`) up — flattening into chaos:**
   > "Now twist that exact same dial the other way — crank temperature *up* to `T = 3`. Suddenly we're dividing `4, 2, 1` by `3`, squeezing them down to `1.3, 0.7, 0.3`. `[pause 0.7]` Look at how tiny the gap between `mat` and `moon` just got! When softmax runs on numbers packed that close together, nobody can pull far ahead: `mat` drops down to around `51%`, `roof` climbs to `27%`, and even weird `moon` jumps to `21%`. `[pause 0.7]` High temperature **flattens** the distribution — increasing what information theory calls **entropy**, or pure unpredictability — so the model starts taking creative swings, and if you crank it too high, total gibberish."
   - *Visuals:* Dial **`T`** swings right to **`3.0`** -> **Back-and-forth cut:** raw bars squish down near the floor (`1.3, 0.7, 0.3`) with a caliper bracket showing the gap collapsing -> **Cut** to probability bars evening out (`51% / 27% / 21%`) -> **Side-by-side contrast (`kind: "contrast"`)** (`T = 0.5` tall needle vs `T = 3.0` wide flat hill) -> `"The cat sat on the moon"` pops in with playful 4B crayon underline.

### 2.4 Golden Specimen 3 (Biology / Medicine) — ROC Curve & AUC
*Demonstrates **Split / Back-and-Forth Live Correspondence** (Sliding Fence <-> Live ROC Dot + AUC Morph).*

1. **The "95% accuracy" trap & overlapping curves:**
   > "Suppose a clinic pitches you a brand-new blood test for a rare disease and brags, *'Hey, our test is 95% accurate!'* Sounds awesome, right? `[pause 0.6]` Except pause for one second: what if only 5 out of 100 people actually have the disease? Then a completely broken test that doesn't even look at your blood — it just stamps *'Healthy!'* on everyone — is automatically 95% accurate while missing *every single sick patient*. `[pause 0.7]` That's why in medicine we stop trusting raw accuracy and look directly at the two overlapping bell curves of blood scores: healthy patients mostly sit on the left, sick patients mostly sit on the right, and right in the middle... they overlap."
   - *Visuals:* **`95% ACCURATE!`** callout drops in -> **Cut** to 100 patient pips (`95` teal healthy, `5` coral sick) -> stamp slams *"ALL HEALTHY"* -> `95/100` checks light up while the `5` coral pips flash urgent `c2` (`0/5 caught!`) -> **Transition** melts pips into two overlapping crayon distributions with a zoomed spotlight on the overlap zone.

2. **Sliding threshold — catching sick patients vs. false alarms:**
   > "To make a yes-or-no call, you drop a vertical fence — our **decision threshold** — anywhere across that overlap. Anyone to the right of the fence gets flagged *'positive.'* `[pause 0.7]` Now watch what happens when we slide that fence to the left to be extra cautious. You catch way more of the coral sick curve — that's your **True Positive Rate**, also called **Sensitivity**, which just means *what fraction of truly sick people did we actually catch?* `[pause 0.7]` Sounds great — except look underneath the teal healthy curve at the exact same moment! Sliding the fence left also scoops up healthy people by mistake, pushing up your **False Positive Rate** — healthy folks getting a scary false alarm."
   - *Visuals:* Vertical 4B crayon fence drops across the overlap. **Live animated slide left** with `[pause 0.6]` stops: shaded coral area to its right swells (**`TPR / Sensitivity ↑`** glows) -> **Camera zooms into the overlap beneath the fence (`kind: "cutaway", cutaway: true`)** highlighting the teal healthy tail spilling across the wrong side (**`FPR / False Alarms ↑`** lights up).

3. **Drawing the ROC curve live & what AUC actually measures:**
   > "And *that* tug-of-war is literally all an **ROC curve** is — a live map of every single fence position you could ever pick. Put False Positive Rate along the bottom and True Positive Rate going up the side. `[pause 0.7]` When the fence sits way on the right, you catch nobody (`0, 0`). Slide it leftward notch by notch, and watch a glowing dot climb up and to the right, tracing out an arch! `[pause 0.7]` The area shaded underneath that arch is called **AUC — Area Under the Curve**. If your two patient curves sit cleanly separated, that arch hugs the top-left corner (`AUC ≈ 1.0`, near-perfect); if the two curves sit right on top of each other, the arch collapses onto the diagonal coin-flip line (`AUC = 0.5`) — meaning your test is literally guessing."
   - *Visuals (Split / Back-and-Forth, `kind: "contrast"`):* Left = overlapping curves + sliding fence; Right = `FPR vs TPR` ROC axes. Fence far right -> dot blinks at `(0, 0)` -> fence slides left in 3 notches (`[pause 0.6]` each) flashing coral `TPR` & teal `FPR` on the left while the glowing dot traces the crayon arch live on the right -> **Zoom onto ROC plot** as crayon wash fills **`AUC`** -> **2-state morph:** curves separate (`AUC = 0.99` top-left corner) vs curves stack identically (`AUC = 0.50` dashed 45° coin-flip diagonal).

---

## 3. Non-Negotiable Visuals, Composition & Style Locks (Team 2 Sync)

### 3.1 Oil-Pastel Background, Solo-Hero Freedom & Anti-Collage
- **Oil-Pastel Background (`paintPastelBg`) & "Nothing Behind Text":** Keep `paintPastelBg` (`engine/riso.js`) active on every frame at `pi = 0.42` with **NO calm band (`figs: []`)** ("Nothing sits behind text"), never dropping back to flat paper; the original plate frame is redrawn in `pen: "crayon"`. **`S.plotBox` draws zero edges, shadows, or fills** (invisible layout/lint region only; real drawn objects like `S.table`, cards, blocks, rulers, and beam stay; zero tape/crayon patches behind text or equations; thin accent bars `<= 30 px` stay).
- **One bold hero / single card is first-class:** Never force 2–3 cards or multi-panel grids on every scene. Give a single figure the full teaching plate whenever it explains the beat most clearly.
- **Sequential progression — NEVER compile & dump collages:** Move sequentially one visual at a time across beats using explicit lifecycle transitions:
  - **`retire: ["oldPart"]`:** Fades out and drifts `40 px` toward the nearest plate edge over `0.6 s` (`io`).
  - **`replace: { out: ["oldPart"], in: ["newPart"], breathSec: 0.3 }`:** Retires `oldPart` (`0.6 s io`), leaves `0.3 s` of clean empty paper breath, then brings `newPart` to full template size (`0.9 s io`).
  - **`solo: ["nextHero"]`:** Automatically retires all non-landmark, non-docked siblings before entering `nextHero` at full scale.
  - **`dockChip: { id: "refPart", corner: "tr", w: 340, h: 108, label: "...", value: "..." }`:** Docks an earlier panel into a corner memory chip (`<= 12%` of safe area) when comparison is genuinely required.
- **Automated Enforcement (`cli/video-lint.mjs` & `tools/lint.mjs`):** `antiCollage` **fails** if `>= 3` distinct boxed panels/cards/sub-figures are active simultaneously (`maxActivePanels: 2`), or if a dimmed full-size non-landmark panel lingers across `>= 2` consecutive beats without retiring or docking as a `dockChip`.

### 3.2 Locked Visual Picks (`F4-C`, `L3`, `S1`, `1B+C1-0`, `4A`, `5A+`, `6A+`)
| Lock | Role | Runtime / CSS / Lint Contract |
|---|---|---|
| **`F4-C`** | **Focus / Hero Number (Dual-Pass Spotlight + Partial Wax Band)** | `1.08×` scale anchored at baseline center (reserve layout room; zero sibling shift). **Two print passes:** top pass = hue ink; second pass offset `(+10, +8) px` at `0.45` (`c4` multiply Rose / `cyan` screen Night). **Partial-height ragged wax band:** `-0.07·H` below baseline to `+0.72·H` above (`<= 0.8·H` cap via `waxBandHeight`; full-height fill counts as a box!), `-1°`, `#crayon-c1-0`, `mis: 0`; Rose `#EE4C8B` op `0.55` multiply; Night `violet` group op **`0.50` contrast-checked (`nightBandContrast`)**. **`heroPatch` is retired completely** (at rest: plain two-pass print, no patch/dots/box). Siblings fade `0.38` Rose / `0.42` Night; one crisp 4B pointer arrow. **ZERO** blur (`focusNoBlur`), halo, pill, or rounded box (`focusNoContainer`). |
| **`L3`** | **Bare Crayon Labels (Retire Capsule `S.tag`)** | Bare crayon type in its hue + at most **one partial 4B underline or leader**; **`28 px` clear zone** around label; **ZERO** fill, box, capsule, tape, or swatch (`labelContainer`). Replaces capsule `S.tag` everywhere (`95% CI for μ = ?`, `tail 0.025`, `90%, not 95%`). Live vs at-rest told apart strictly by hue + sibling opacity. Mark qualified stage labels `{ qual: true }` (= 1 unit against 12-word stage cap, max 7 words). |
| **`S1`** | **Crayon Space Mono + Bold Math-Italic Greek Islands** | All prose, labels, units, and numbers use **`Space Mono 700`** inside `#crayon-c1-0`. Greek/math symbols (`μ, σ, x̄, s, …`) in labels render via `Ink.splitSymbolIslands` as **`KaTeX_Math 700 italic`** bold-italic islands (`k = 1.12`, `+0.027 em` stem, NBSP run-edge spaces, `0.34em` comma spacing, shared baseline) inside `#crayon-c1-0` — **lint-banned outside KaTeX (`greekFallback`)**. **`#crayon-c1-sm`** handles small/faded SVG text (`<= 30 px` or muted `<= 36 px`; allowlisted alongside `#crayon-c1-0` in `lightFilter`). |
| **`1B + C1-0`** | **Wax-Crayon Warm KaTeX Equations & Hero Digits** | `Shantell Sans 600` digits/operators/brackets/`\mathrm` + `KaTeX_Math 400 italic` `.mathnormal` + `KaTeX_Math 700 italic` `.boldsymbol` (`:where()`), warm ink (`#3A2766` Rose / `#F5EAD3` Night), metric-bound KaTeX untouched, `#crayon-c1-0` wax-crayon filter (allowlisted with `#crayon-c1-sm` by `lightFilter`, `--ink-glow` in Night). Stacked `\dfrac` only (never `\frac` or inline `/`). |
| **`4A`** | **Rejected / Trap Candidate** | Opposer-hue `c2` diagonal crayon strike (`>= 6 px`, `data-role="strike"` in SVG Layer 6 or `.ink-math-strike` in HTML KaTeX) drawn strictly **above** readable `70%` digits + bare `L3` `c2` callout (`zOcclusion: 0`, `ΔE00(c2, c3) >= 26`). |
| **`5A+`** | **Steady-Hand Camera + Prop Resizing** | `3–5` pushes/ep, up to `2` macro cuts (`1.6–2.2×` with `c3` corner brackets, no `cut n / N` text), `A -> B -> A` spatial memory, stationary plate frame (`clipToPlate: true`). Detail/tail pushes (`1.35–1.65×` or up to `sMaxFit`) optically centered and safe-clamped (`outOfSafe === 0`) keeping a landmark visible (`landmarks`). Apparatus/icons `>= 48 px`; never zoom and change a data driver in the same beat. |
| **`6A+`** | **Notebook L3+ `InkClassShell`** | 9-section tactile Riso notebook (`rose` + `night`), layout variability (`standard | compact | spacious | callout | comparison | solo-hero`), balanced spacing, strict zero `16:9` stretching, unified per-move Kokoro Listen `.mk` clause sync, mobile `⤢ Expand figure >= 820 CSS px`. |

### 3.3 Default 4B Sketch/Crayon Pen, Crayon Fill & v3 Lint Gates
- **4B sketch pencil is the automatic default (`pen: "4b"`):** Applies across strokes (`S.line`, `S.path`, `S.arrow`, `S.axes`, `S.rect`, `S.poly`, `S.circle`, `S.wedge`, `S.brace`, `S.arc`, `S.wave`), including **`reg: true` (`exact: true`)** precision curves/axes/ticks/cutoffs (honoring `S._cameraScale`) and **dashed lines/curves** (`splitPolylineByDash` compound paths; never silently dropping back to flat felt dashes). `pen: "felt"` / `false` is opt-out only; `S.ring` stays felt dashed; `S.strike` emits a `pen: "crayon"` slash with `data-role="strike"`.
- **`fill: "crayon"` everywhere (print + `reg: true`):** Renders authentic wax coloring-in in both print register (`mis: 3`, `1.5` wash) and `reg: true` (`mis: 0`), dark-aware (`C1` Velvet Cross-Grain Oil-Pastel on Night). Use `{ wash: true }` under foreground `S.pip` marks/axes. **NEVER** use flat `fill: "solid"` on colored data areas, wedges, bars, or bodies (`flatArea` lint warning; keep `fill: "solid"` strictly for `paper`/`paper2` knockouts, tiny pixel cells, and faint low-alpha tracks `fillAlpha <= 0.14`).
- **Night Palette Fill Strength (`nightFillStrength`):** Large non-wash Night solid crayon fills use **`0.5×` Rose fill strength at `0.72` opacity** (`0.43` for card/plate shadows), enforced by `nightFillStrength` (`waxBand` and `tableRules` row tabs exempt).
- **v3 Visual Lint Gates (`tools/lint.mjs`):** Enforces `textBackdrop` (zero backdrops/patches behind text or equations; thin accent bars `<= 30 px` stay), `greekFallback`, `nightFillStrength`, `focusNoContainer`, `focusNoBlur`, `waxBandHeight` (`<= 0.8·H`), `labelContainer`, `nightBandContrast` (`0.50` Night band), and `lightFilter` (allowlists `#crayon-c1-0` and `#crayon-c1-sm`).

### 3.4 Mandatory Visual Art Direction & Shot-Craft Pass (Before Writing `assets.js`)
Before writing a single line of `assets.js`, complete an explicit **Visual Art Direction & Shot-Craft Pass** (owned by **`Opus 5.5`** in multi-agent runs):
1. **BAN identical full-bleed box-slides & "Nothing Behind Text":** `S.plotBox` draws **zero edges, shadows, or fills** (invisible layout/lint region only); let apparatus, physical metaphors, worked steps, text, and equations sit directly on the `paintPastelBg` (`pi = 0.42`, `figs: []`) oil-pastel plate inside its `pen: "crayon"` plate frame. Real drawn objects (`S.table`, cards, blocks, rulers, beam) stay, while tape/crayon patches behind text or equations are banned (`textBackdrop`; thin accent bars `<= 30 px` stay).
2. **BAN wireframe rounded-rectangle text/equation boxes & capsule tags:** Zero thin-bordered rounded-rect text/equation boxes (`wireframeTextBox: 0`) and zero capsule/pill containers around labels (`L3`).
3. **Mandate authentic Riso craft primitives & cutaway choreography:** Build from `F4-C` dual-pass spotlights, `L3` bare crayon labels, `S1` crayon Space Mono + KaTeX Greek islands, `S.crayon` washes/fills, `S.table`, `S.bar`, `S.pip`, `S.brace`, `S.strike`, drawn physical metaphors, 3 depth planes (`Context` / `Structure` / `Subject`), active back-and-forth cuts, and cross-scene callbacks.
4. **Required Pre-`assets.js` Shot-Craft Table (in `SPINE.md`):**

| Scene | Silhouette & Ground | Hero Focal Anchor & Physical Metaphor | Cutaway / Visual Proof Shot | Riso Craft Primitives | Visual Callback |
|---|---|---|---|---|---|
| `s01` | Direct on oil-pastel plate (`paintPastelBg`) | *Concrete physical setup* | — | `S.pip`, `F4-C`, `L3`, `S1` | Introduces recurring subject marks |
| `s03` | Split / Back-and-Forth (`Table <-> Curve`) | *Tail wedge split + fence slide* | Table `1.771` -> `t(13)` `90%` AUC -> Strike | `S.table`, `S.crayon`, `S.strike`, `F4-C` | Echoes `s01` color & marks |

---

## 4. Three Shapes × Five Story Styles Matrix & Series Planning

### 4.1 Shapes (`--shape`)
| Shape | Pedagogical Arc | Best Fit |
|---|---|---|
| **`build-by-hand`** | Concrete study data -> manual step on a tiny toy -> intermediate geometric pieces -> formula-first provenance | Statistics, numerical algorithms, matrix/attention ops, confidence intervals |
| **`follow-the-data`** | One specimen/input enters -> passes through mechanism cutaway stage by stage -> output & residual measured | Pipelines, softmax/ML layers, signal processing, cell/molecular workflows |
| **`ground-up`** | Real failure/puzzle motivates a need -> invent the simplest fix -> test where the fix itself breaks | Theoretical limits, ROC/AUC traps, overdispersion, non-linear boundaries |

### 4.2 Story Styles (`--style`)
- **`trace-one`:** Follow one patient, sample, or datum from raw measurement to final judgment.
- **`break-first`:** Try the naive rule first, watch it visibly fail on the toy (`c2` strike/residual), then build the repair.
- **`side-by-side`:** Hold one clean structural contrast across a shared channel (`T3` split `96 px` channel) or back-and-forth correspondence.
- **`zoom`:** Establish whole system wide (`1.0×`), dive into micro-mechanism cutaway (`1.35–2.2×`), pull back (`A -> B -> A`).
- **`build-and-break`:** Build the method cleanly step-by-step, verify a result, then stress-test a trap + predict stop.

### 4.3 Series Planning (`<= 3` New Ideas / Episode)
- Hard limit: **at most 3 new ideas per episode**. Split larger subjects into a **What / How / Why** plan via `ink series plan`.
- **Part `>= 2` Contract (`cli/video-lint.mjs`):** Must define `episode.reachBack` (or `meta.reachBack`) AND include at least one `think: { reachBack: true, ... }` stop inside **scenes 1–3** recalling the previous part's rule sentence.

---

## 5. Context-First Scene 1, Attention Sync & Locked Audio Cadence (Team 3 Sync)

### 5.1 Context-First Scene 1 Blueprint
Never open with a roadmap (*"Today we will cover..."*) or an unmotivated Greek formula. Scene 1 (`<= 45 s`) establishes the concrete study/problem first:
1. **Clause 0:** Show concrete observations (e.g., 14 individuals' resting pulse pips or 100 patient pips) with a warm hook. `[pause 0.7]`
2. **Clause 1:** Reveal the unseen target or tension (`unknown: ["popCurve"]` dashed hairline + `Ink.fx.qMark`), while pips dim to context (`0.38` Rose / `0.42` Night). `[pause 0.7]`
3. **Clause 2:** Introduce concrete summary value `1` naming both value and plain meaning before symbol (`x̄ = 63.3 bpm`). `[pause 0.7]`
4. **Clause 3:** Introduce concrete summary value `2` (`s = 9.5 bpm`). `[pause 0.7]`
5. **Release (`release: true`):** Clear focus spotlight and return siblings to `1.0` over `0.8 s io`, holding calmly before Scene 2.

### 5.2 Attention Sync & Locked `calm-tutor` Audio Cadence
- **Clause attention lead:** Each `subCue` at `"clause:i"` starts spotlight `0.12 s` before the spoken clause starts, ramps in `0.4 s out`, and dims non-landmark siblings over `0.6 s io` to `0.38` (Rose) or `0.42` (Night).
- **Draft fallback:** During `--draft` (Stop 1 stills before `narration/cues.json` exists), `Ink.video` estimates clause windows deterministically at `145 WPM` plus exact `[pause X]` durations.
- **Locked `calm-tutor` Synthesis & Timing Parameters:**
  - **Voice / Rate:** Kokoro `af_heart` at **`rate: 0.92`** (48 kHz mono, 2-pass EBU R128 `I=-16`, `TP=-1.5`).
  - **Word budget per beat:** Target **`30–65` spoken words** (warn `< 20` or `> 75`; fail `> 90`) divided into calm breathing beats (`~3–5` spoken lines each).
  - **Inline pauses:** **`[pause 0.7]` default** (`0.60–0.80 s` range) splicing exact PCM silence after new quantities, clause shifts, or camera cuts.
  - **Beat holds:** **`leadSec: 0.30`**, **`holdSec: 1.20`** (standard inter-beat gap **`1.50 s`**), **`resultHoldSec: 1.60`** (`1.90 s` gap with `leadSec`), **`predictHoldSec: 5.50`**, **`computeHoldSec: 6.50`**.
  - **Spoken WPM bounds:** Adaptive rate (`minRate: 0.76, maxRate: 1.08, step: 0.04`) targets **`145` spoken WPM** inside **`[120, 162]`**. `cli/video-lint.mjs` `calmPacing` passes `[120, 162]`, warns outside `[120, 162]`, and **fails `< 110` or `> 175`** spoken WPM.
  - **1-Minute Visual-Sync QA Check:** Re-verify cadence, pauses, and visual-sync cuts together on a **~1-minute rendered video clip** with the locked visual look before freezing full episode parameters.
  - **Phonetic isolation & earcons:** `pronounce: { "x̄": "x bar", "ReLU": "rel-loo" }` runs ONLY on TTS input; `sayPlain` (via `stripPauseTags()`) writes `out/captions.vtt` so captions contain zero `[pause]` or phonetic leaks. `--sfx subtle` peaks `<= 0.14` (`< -16 dBFS`).

### 5.3 Formula-First Worked Steps, Zero Spoilers & Predict Stops
- **Study Data -> Named Recipe -> Operand-by-Operand Provenance:** Show the symbolic/plain-words formula first (`formulaPart`), then plug each operand on its own `clause:i` `subCue` with `provenance: { symbol, meaning, color }` and `F4-C` focus + sibling fade (`prereqKnows >= 2` waives full expansion to a 1-clause anchor). Keep completed rows readable on the structure plane (`0.62` alpha) with stacked `\dfrac` only.
- **Zero spoilers:** Never print derived answers (`±2.160`, `5.48`) on stage before the beat that derives or looks them up (`±t*` until lookup lands).
- **Predict stops:** Set `think: { prompt, target }` or `stop: true` (`5.50 s` hold, rest dims to `0.30` behind `Ink.fx` `ponder` + `Ink.fx.qMark`).

---

## 6. Full-Plate Craft, 6-Layer Z-Order & Camera Rules

### 6.1 Plate Proportions & Safe Area
- Canvas `1920 × 1080`; Riso frame inset `36 px` (`plate` clip `[56..1864, 56..1024]`).
- **Teaching safe box:** `[84..1836, 84..996]` (`1752 × 912`, `1,597,824 px²`).
- **`graphicFill` (`tools/lint.mjs`):** `32 × 18` (`576`-tile) occupancy grid over `[84..1836, 84..996]` counting drawn non-text primitives (`qualifyPlotBox` rejects empty/nearly-empty `S.plotBox`). **Fail `< 45%`**, **warn `< 55%`** (target `>= 55%`). `quadrantWaste` fails if `> 70%` tiles huddle in one quadrant while `graphicFill < 35%`. Enforce `flatAreas === 0` and `wireframeTextBoxes === 0`.
- **Anti-cramping minimums:** Apparatus/icons `>= 48 px`; `L3` label clear zone `>= 28 px`; label-to-mark gap `>= 12 px`; group gap `>= 48 px`; distinguish multiple curves by both **hue AND dash**.
- **5 Layout Templates (never repeat the same skeleton 3 scenes in a row):**
  - `T1` Solo hero `{120, 110, 1680, 800}` (~84% fill)
  - `T2` Hero + optically centered KaTeX column (`hero {84, 96, 1160, 888}`, KaTeX `x 1300..1836`, ~64% fill)
  - `T3` Split cause -> effect (`L {84, 144, 792, 796}`, `R {972, 144, 864, 796}`, `96 px` center travel channel, ~82% fill)
  - `T4` Hero + bottom worked strip (`hero {84, 84, 1752, 620}`, worked row `y 744..996`, ~68% fill)
  - `T5` Study plate context-first (`{84, 86, 1752, 904}`, ~99% fill)

### 6.2 Strict 6-Layer Z-Order (`engine/video-stage.js`)
Every frame renders back-to-front in 6 deterministic passes inside `Ink.cue.withCamera`:
1. **`base`**: `paintPastelBg` oil-pastel ground (`pi = 0.42`, `figs: []`), invisible `plotBox` layout regions + `layers.base`
2. **`glow`**: `layers.glow` or `F4-C` partial-height wax band + offset second pass
3. **`content`**: `draw` / `layers.content` / `S.math` / `S.label` (`L3`, `S1`) / `dockChip` / `unknown` dashed outline + `qMark`
4. **`veil`**: `layers.veil` + active `think`/`predict` `Ink.fx` `ponder` veil (`0.30` dim)
5. **`over`**: `layers.over`, `chosen` `c3` keyline, and non-`cross` `Ink.cue.overlay` cues
6. **`reject`**: `layers.reject`, `rejected` `>= 6 px` `c2` diagonal strike (`Ink.cue.drawStrike`, `data-role="strike"`) + bare `L3` `c2` callout, and `cross` cues. HTML KaTeX items marked `{ rejected: true, rejectTok: 'c2' }` emit inline `<svg class="ink-math-strike" data-role="strike">` strictly above `.katex`.

### 6.3 Camera Grammar (`5A+`)
- `camera` spec in beat or `subCue`:
  - `{ target: "tailWedge", preset: "tail", zoom: 1.5, returnAt: "pause:1" }` (`detail` / `tail` presets reach `1.35×–1.65×` clamped to `sMaxFit` with optical centering)
  - `{ target: "cellZoom", preset: "macro", zoom: 1.85, brackets: true }` (`macro` adds plate-level `c3` corner brackets without `"cut n / N"` UI words)
  - `"wide"` or `{ wide: true }`: pulls back to `1.0×` (automatic at next beat start unless `holdAcrossBeats: true`).
- `landmarks: ["axis", ...]` exempts spatial anchors from sibling dim and off-frame fade.

---

## 7. Single-Source Package & `episode.json` Contract

```text
<ep>/
├── episode.json       # Single source of truth: meta (incl. angles), series, audio, pronounce, scenes[], class{}
├── SPINE.md           # Human-readable pedagogy spine + pre-assets.js Shot-Craft table
├── toy.mjs            # Deterministic compute(knobs) -> numbers.json (shared by live Class sliders!)
├── numbers.json       # Generated by `node toy.mjs` (referenced via {key.path} templates)
├── facts.json         # Sourced claims & course/convention errata
├── assets.js          # Shared Riso parts ({ box, plotBox, layers|draw, math, label }) + anchors + order
├── scenes/            # Thin per-scene entry scripts (s01.js, ...)
├── narration/         # Generated by `ink video narrate`: clips/*.wav, cues.json, episode.wav, manifest.json
├── audit-gate6.json   # Mandatory Gate 6 fresh-eyes audit record (incl. zeroImagination + fourAngleIntuition)
└── out/               # Generated by `ink video build`: stills/, clip.mp4, episode.mp4, captions.vtt, class.html
```

### 7.1 Canonical `episode.json` Skeleton
```json
{
  "meta": {
    "id": "t-basics-p1",
    "title": "Why t sits wider than z",
    "part": 1,
    "shape": "build-by-hand",
    "style": "build-and-break",
    "prereqKnows": { "se": 1 },
    "angles": {
      "logical": ["s03.0a"],
      "mathematical": ["s03.d1"],
      "visual": ["s03.b"],
      "geometrical": ["s03.0b", "s03.b"]
    }
  },
  "series": { "part": 1 },
  "audio": { "preset": "calm-tutor", "engine": "kokoro", "voice": "tutor", "rate": 0.92, "adaptiveWpm": true },
  "pronounce": { "x̄": "x bar" },
  "scenes": [
    {
      "id": "s03",
      "layout": "solo",
      "beats": [
        {
          "id": "s03.b",
          "angles": ["visual", "geometrical"],
          "narration": "That one point seven seven one sitting under point zero five is the classic trap — [pause 0.6] because if you mirror point zero five on the left, you lose ten percent total, leaving only ninety percent in the middle. [pause 0.7] So we cross it out and lock in two point one six zero as our critical value.",
          "shows": [
            { "claim": "t-table zoom on 1.771 trap cell", "target": "tTable", "at": "clause:0" },
            { "claim": "hard cutaway to t(13) curve mirroring 0.05 + 0.05 = 10% and shrinking center to 90%", "kind": "cutaway", "cutaway": true, "target": "tCurveAuc", "at": "clause:1" },
            { "claim": "snap back to table, strike 1.771 and spotlight 2.160", "target": "tTable", "at": "clause:2" }
          ],
          "subCues": [
            { "at": "clause:0", "solo": ["tTable"], "focus": ["tTable"], "camera": { "target": "tTable", "preset": "detail" } },
            { "at": "clause:1", "replace": { "out": ["tTable"], "in": ["tCurveAuc"], "breathSec": 0.2 }, "focus": ["tCurveAuc"] },
            { "at": "clause:2", "replace": { "out": ["tCurveAuc"], "in": ["tTable"], "breathSec": 0.2 }, "rejected": ["tTable"], "focus": ["tTable"] },
            { "at": "post", "release": true }
          ],
          "holds": { "leadSec": 0.30, "postSec": 1.60 }
        },
        {
          "id": "s03.d1",
          "concept": "se",
          "formulaPart": "seFormula",
          "angles": ["mathematical"],
          "narration": "Standard error shrinks individual spread by the square root of sample size: SE equals s over root n. [pause 0.7] Plug in {sample.s}, our sample SD of individuals, [pause 0.7] divide by the square root of {sample.n}, our sample size, [pause 0.7] and we get {calc.se} beats per minute.",
          "shows": [
            { "claim": "symbolic SE = s / sqrt(n) recipe", "target": "seFormula", "at": "clause:0" },
            { "claim": "worked plugged SE step", "target": "seWorked", "at": "clause:1" }
          ],
          "subCues": [
            { "at": "clause:0", "reveal": ["seFormula"], "focus": ["seFormula"] },
            { "at": "clause:1", "reveal": ["seWorked"], "focus": ["seWorked"], "provenance": { "symbol": "s", "meaning": "sample SD of individuals", "color": "c2" } },
            { "at": "clause:2", "focus": ["seWorked"], "provenance": { "symbol": "n", "meaning": "sample size", "color": "c1" } },
            { "at": "post", "release": true }
          ],
          "holds": { "leadSec": 0.30, "postSec": 1.60 }
        }
      ]
    }
  ],
  "class": {
    "cover": { "kick": "Part 1", "title": "Why t sits wider than z", "lead": "...", "legend": [["c1", "n", "sample size of individuals", "n"]] },
    "knobs": [{ "id": "n", "tex": "n", "min": 4, "max": 40, "step": 1, "value": 14, "color": "c1", "digits": 0 }],
    "moves": [{ "id": "m1", "fig": 1, "beatId": "s03.b", "audioBeat": "s03.b", "cueAt": "end", "say": "...", "formulaOrigin": { "title": "...", "body": "..." } }],
    "l3": {
      "knows": 1,
      "answer": { "title": "Short answer", "say": "...", "layout": "standard" },
      "refreshers": [{ "id": "r1", "concept": "sd", "title": "What is sample SD s?", "body": "...", "tex": "s = {sample.s}" }],
      "worked": { "layout": "spacious", "rows": [{ "id": "se", "step": "SE", "prefix": "SE =", "color": "c3", "pluggedTex": "\\dfrac{ {sample.s} }{ \\sqrt{ {sample.n} } }", "result": "{calc.se}" }] },
      "breaks": { "layout": "callout", "say": "...", "moveId": "m1", "errata": [{ "courseSays": "...", "convention": "...", "whatWeUse": "..." }] },
      "doNotConfuse": { "layout": "comparison", "leftHeader": "Sample SD (s)", "rightHeader": "Standard error (SE)", "rows": [{ "this": "...", "that": "..." }] },
      "examAngles": [{ "id": "ex1", "kind": "REVERSED", "fig": 1, "hold": true, "q": "... (?)", "a": "..." }],
      "ruleSentence": { "text": "..." },
      "symbolLedger": [{ "key": "s", "tex": "s", "name": "sample SD of individuals", "now": "{sample.s}", "unit": "bpm", "color": "c2" }],
      "readNext": "...",
      "provenance": { "claim": "...", "evidence": "...", "uncertainty": "...", "unknown": "..." },
      "sources": [{ "title": "SPINE", "where": "SPINE.md" }]
    }
  }
}
```

### 7.2 Deterministic Story & Pedagogy Lint Rules (`cli/video-lint.mjs`)
| Rule ID | Severity | Trigger & Pass Condition |
|---|---|---|
| `static-table-causal-claim` | **Error** | Beat narration states a causal, spatial, geometric, transformation, or dynamic claim (*mirror, split, shrink, project, rotate, fold, bind, dock, cancel, interfere, converge, shift, widen/narrow, area/volume/boundary changes*, etc.) while stage holds only a static table/text plate without a `shows[]` cue having `kind: "contrast"` or `kind: "cutaway"` (`cutaway: true`) targeting a geometry/mechanism part (`GEOMETRY_PART_KINDS`). |
| `mechanism-cutaway-present` | **Error (final / Gate 6)** | Episode contains mathematical transformations, lookup traps, or worked equations/transforms in `episode.json` or `assets.js` (`S.eq`, `formulaTex`, `pluggedTex`, `S.focusNum`, `workedCalc`, transform helpers) -> MUST include `>= 1` `shows[]` entry with `cutaway: true` or `kind: "cutaway"`. |
| `formula-provenance-missing` | **Error** (waived if `prereqKnows >= 2`) | Worked/plugged numeric math part MUST pair with a symbolic formula (`formulaPart` or prior/paired symbolic recipe) AND bind operand `subCues` with `{ provenance: { symbol, meaning, color } }`. |
| `four-angle-coverage` | **Error (final)** | `meta.angles` (`logical`, `mathematical`, `visual`, `geometrical`) and/or beat-level `angles[]` must cover all 4 angles and reference valid beat IDs. |
| `calmPacing` | **Warn / Error (post-narrate)** | `calm-tutor` spoken WPM passes `[120, 162]`, warns outside `[120, 162]`, fails `< 110` or `> 175` (fix hint: `--rate 0.92`). `estimateBeatMaxSec` defaults `lead: 0.30`, non-stop `post: 1.60`. |

---

## 8. Mandatory Gate 6 Fresh-Eyes Audit (`audit-gate6.json`)

Final builds (`ink video build <ep> --format video` and `--format all`) require `<ep>/audit-gate6.json` passing `ink video audit <ep> --check-gate6` (`--draft` or `--skip-audit` bypasses for previews only). Perform the review from a **fresh external reviewer perspective** over stills/clip/VTT/Class HTML:

```json
{
  "schemaVersion": 2,
  "verdict": "PASS",
  "reviewer": { "model": "<reviewer-model>", "role": "fresh-eyes pedagogical & visual critic" },
  "unresolvedHigh": 0,
  "defects": [],
  "pillars": {
    "sayItShowIt": "PASS",
    "firstPrinciples": "PASS",
    "qualifiedNaming": "PASS",
    "calmPacing": "PASS",
    "fullPlateCraft": "PASS",
    "l3ClassFidelity": "PASS",
    "zeroImagination": "PASS",
    "fourAngleIntuition": "PASS"
  }
}
```

| Pillar / Check | Pass Standard |
|---|---|
| `sayItShowIt` | Every spoken claim binds to a drawing/spotlight/reveal within `±0.25 s`; zero premature spoilers; zero ghost chips; rejections struck cleanly above `70%` digits in `c2`. |
| `zeroImagination` (**Watch Audit**) | Fresh-eyes reviewer watches every causal/geometric/area sentence: does ANY sentence force the viewer to picture a curve, area, overlap, or mechanism in their head while parked on a static table/card? If yes -> **FAIL**. Episode includes at least one genuine micro-mechanism cutaway (`e^x` ramp bar). |
| `firstPrinciples` | Concrete study/toy before abstract formulas; Formula-First Named Recipe -> Operand-by-Operand Provenance (gated by `learner.yaml` `knows`); `<= 3` new ideas; explicit break/misconception beat; `reachBack` think stop in scenes 1–3 for `part >= 2`. |
| `fourAngleIntuition` | All 4 angles (**Logical**, **Mathematical**, **Visual**, **Geometrical**) organically proven and mapped via `meta.angles` or beat `angles[]`. |
| `qualifiedNaming` | Real technical terms kept AND generously unpacked conversationally; *"of what"* qualifiers kept exact in speech, bare `L3` plate labels (`S1`), and Symbol Ledger; color identity locked across video and Class. |
| `calmPacing` | Warm friend-over-coffee voice, divided breathing beats (`30–65` spoken words), `[pause 0.7]` (`0.60–0.80 s`) inline pauses, `0.30 / 1.20 / 1.60 s` holds, `[120, 162]` spoken WPM (`rate: 0.92`), 1-min visual-sync QA checked, clean `captions.vtt`. |
| `fullPlateCraft` | `paintPastelBg` (`pi = 0.42`, `figs: []`, `pen: "crayon"` frame, invisible `S.plotBox`), `graphicFill >= 55%` (never `< 45%`), varied scene silhouettes, `F4-C` dual-pass spotlight + `0.50` contrast-checked Night band (`heroPatch` retired), `L3` bare crayon labels (zero capsule `S.tag`), `S1` crayon Space Mono + `Ink.splitSymbolIslands` `KaTeX_Math 700 italic` Greek islands + `#crayon-c1-sm` small/faded text, `1B + C1-0` KaTeX (`.mathnormal` + `.boldsymbol`), `4b` default pen + `fill: "crayon"` (`flatArea === 0`, Night `0.5×` at `0.72` / `0.43` shadows), `wireframeTextBox: 0`, zero simultaneous `>= 3`-card collages, `5A+` camera, and clean v3 `tools/lint.mjs` gates (`textBackdrop`, `greekFallback`, `nightFillStrength`, `focusNoContainer`, `focusNoBlur`, `waxBandHeight`, `labelContainer`, `nightBandContrast`, `lightFilter` with `#crayon-c1-sm`). |
| `l3ClassFidelity` | All 9 L3+ sections complete in offline `out/class.html`, live `toy.compute` sliders, unified per-move Kokoro Listen `.mk` clause sync, mobile `⤢ Expand figure >= 820 px`, zero figure/math stretching. |

---

## 9. Anti-AI-Slop Checklist & Five-Second Frame Test

**Reject on sight if ANY of these appear:**
- Static table or equation card parked on screen while narration makes causal, geometric, or area claims (Zero-Imagination violation)
- Input -> Output teleportation with zero micro-mechanism cutaway
- Cold plugged numeric equations without a symbolic/plain-words recipe and operand provenance (unless waived by `prereqKnows >= 2`)
- Clipped textbook bullet narration, dropped technical terms, or un-unpacked jargon
- Capsule/pill `S.tag` containers around labels (`labelContainer`), full-height box focus highlights (`focusNoContainer`, `waxBandHeight`), blur/halo filters (`focusNoBlur`), or Space Mono fallback Greek glyphs outside KaTeX (`greekFallback`)
- Identical full-bleed box-slides repeated across scenes, tape/crayon patches behind text or equations (`textBackdrop`), flat `fill: "solid"` on colored data areas (`flatArea`), wireframe rounded-rect text/equation boxes (`wireframeTextBox`), or flat paper missing `paintPastelBg`
- Multi-figure text-heavy collages dumped onto one plate, or dimmed full-size panels lingering past one beat
- Hype filler (*"amazing"*, *"powerful"*, *"magic"*, *"simply"*, *"just"*, *"let's dive in"*), roadmap intros, burned-in stage subtitles, raw `#000`/`#FFF`, premature spoilers, inline `a / b` fractions, or `[pause]` / phonetic leaks in `captions.vtt`

**Five-Second Frame Test (spot-check any paused frame):**
1. **Finger:** Can you point within `1 s` at the single `F4-C`-lit element the narrator is naming?
2. **Zero-Imagination:** Is the geometry/mechanism named in speech literally visible and moving right now?
3. **Squint:** At `25%` size, do context (`0.38`/`0.42`), structure (`ink`), and subject (`c1..c4` + `F4-C` wax band) cleanly separate?
4. **Paper:** Does it read as printed Riso ink on `paintPastelBg` oil-pastel paper with sharp `#crayon-c1-0` wax tooth — zero white, blur, capsule tags, or SaaS chrome?
5. **Truth:** Does every number have one provenance, one truth, and one geometric twin?
