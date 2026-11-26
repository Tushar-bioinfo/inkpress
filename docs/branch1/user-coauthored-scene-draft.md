<!-- APPROVED_BY_USER: 2026-11-26T13:54:19.883Z sha256=e38f86ab59d55dde8b0d960b76ec8cf2beabb304294ceb28069fc51136f81276 -->
# User Co-Authored Scene Draft & Generalized Voice + Visual-Lock Specification (`/ink-video`)

> **Status:** Locked interactively with the user (`2026-11-26`) — ready for Delegator, Team 1 Orchestrator, Team 2 (Visuals/Cinematography), and Team 3 (Audio Cadence).
> **User Verdict:** *"loved the writing style, really me."* · On the `e^x` ramp cutaway: *"see, i love that u added that e ramp visual, this is the detail i want & have not been getting over the last 2-3 weeks of work."*
> **User Gate Before Scaling:** Needs to see this proven in **(1) an actual rendered 30–60 s proof clip** and **(2) cold-run reproducibility tests (e.g., cold Hydrogen high runs)** so the style and visual depth actually stick instead of fading on future runs.

---

## 1. The 6 Non-Negotiable Generalizable Rules (`/ink-video`)

### Rule 1 — Conversational "Friend-Over-Coffee" Voice (Warm, Slightly Wordy, Human)
- Imagine the listener is half-tired and **not** excited to study right now. Grab and hold attention with relatable hooks (*"pause with me for a second — this next part is where almost everyone accidentally grabs the wrong number"*, *"your brain naturally goes..."*).
- Allow fuller, slightly expansive, slightly messy human phrasing instead of clipped textbook bullet-points read aloud.
- Use natural spoken bridges and check-ins (*"right?"*, *"here's the wild part"*, *"think about it this way"*, *"and what I mean by that is..."*, *"all that really means is..."*).

### Rule 2 — Keep Real Technical Terms, Then Unpack Them Generously
- Plain English **never** means hiding or dropping real technical vocabulary — otherwise the learner never learns what concepts are actually called in class, papers, or exams.
- **Mandatory 2-step pattern:** Name the real technical term (*one-sided / one-tailed*, *two-sided / two-tailed*, *critical value `t*`*, *degrees of freedom*, *logits*, *softmax*, *entropy*, *decision threshold*, *True Positive Rate / Sensitivity*, *False Positive Rate*, *AUC*) → immediately unpack it conversationally with enough plain-English intuition + visual action that the learner truly feels what it means.

### Rule 3 — Divide Dense Concepts into Calm, Breathing Beats
- Never cram two conceptual turns (e.g., 1-sided `0.05` trap + 2-sided `0.025` split) into one rushed beat.
- **Divide** into separate short beats (`~3–5` lines spoken each) separated by real inter-beat breathing pauses (`~1.5 s`) and `[pause 0.5–0.7]` inline beats (testing `0.92×` cadence with Team 3).

### Rule 4 — "BINGO" Rule: Zero Unshown Mental Math (Back-and-Forth Visual Proof)
- **Root defect identified by user:** Writing a clear causal/geometric explanation while leaving the viewer parked on a static table or equation card forces the viewer to picture the geometry in their own head — defeating the entire point of a video.
- **Mandate:** Whenever narration states a causal, geometric, area-based, or comparative claim (*"if you mirror `0.05` on the left, you've lost 10% total, leaving only 90% in the middle"*), the camera **MUST physically show it in motion** using active cinematography:
  - Hard cuts / pull-outs / split-screen back-and-forth between representations (e.g., **Table ↔ Curve AUC**, **Raw Bars ↔ Function Curve ↔ Probability Bars**, **Overlapping Distributions ↔ Live ROC Plot**).
  - Zooms into the exact area/gap/overlap being spoken about, live shading/morphing, timed pauses, and snap-backs to pay off the decision.
- Treat the stage like an **immersive visual teaching wall**, never a static slide deck.

### Rule 5 — Micro-Mechanism Cutaways (The `e^x` Ramp Standard)
- Never teleport magically from Input → Output (`logits [4, 2, 1]` → `probs [84%, 11%, 4%]`, or `95% CI` → `2.160`).
- **Cut/zoom directly into the engine doing the mathematical or physical work** — e.g.:
  - Cut/zoom onto a quick **`e^x` ramp** where `4` shoots up to `54.6`, `2` lands at `7.4`, and `1` sits at `2.7`, so the viewer *sees* why dividing by `T = 0.5` explodes the gap exponentially.
  - Cut from the `t`-table `1.771` cell back to the `t(13)` curve shading `0.05` right + mirrored `0.05` left (`= 10%`), visibly squeezing the center belly down to **`90%`**.
  - Zoom into the exact overlap beneath the sliding threshold fence so the viewer watches the teal healthy tail spill into the positive side as false alarms rise.

### Rule 6 — Formula-First Provenance + 4-Angle Transfer Intuition (Preserved from Sprint 1)
- Walk a 5-year-old to the park: show symbolic/plain-words formula first → plug numbers one by one with glow/fade provenance naming both value and meaning (gated by `learner.yaml` `knows`).
- Every core concept hits all 4 angles organically: **Logical** (why), **Mathematical** (recipe + units), **Visual** (color-locked glow/fade/strike), **Geometrical** (curve/area/ramp/axis truth).

---

## 2. Anti-Fade Replicability Contract (So Future Cold Agents Don't Drift)

Why previous visual/writing quality faded on new runs: vague prose like *"be engaging and show visuals"* collapses under layout/token pressure when a cold agent generates a new topic. To make this **mechanically reproducible**:

1. **Mandatory 5-Move Beat Structure in `plugin-video/TEACH-VIDEO.md`:**
   - Every core teaching beat sequence must follow: **(1) Hook a real misconception/reluctant-listener tension → (2) Name the real technical term → (3) Generous conversational unpack ("what I mean by that is...") → (4) Walk the logic/math out loud → (5) Back-and-forth visual proof + micro-mechanism cutaway**.
2. **Embed the 3 Cross-Domain Golden Few-Shot Specimens (§3–§4 below)** directly into `plugin-video/TEACH-VIDEO.md` so any cold agent sees exact phrasing rhythm AND exact shot/cutaway granularity across Statistics, ML, and Medicine.
3. **Deterministic Linter & Gate 6 Upgrades (`cli/video-lint.mjs` + `GATE6_PILLARS`):**
   - `static-table-causal-claim` (**Error**): Rejects any beat where narration contains causal/geometric/area claims (*mirror, split, shrink, stretch, explode, push outward, spill, leaves X% in the middle, overlap*) while the stage holds only a static table/text plate without a `kind: "contrast"` or `kind: "cutaway"` visual proof cue targeting geometry/plot parts.
   - `mechanism-cutaway-present` (**Error at final / Gate 6**): Every episode containing a mathematical transformation or lookup trap MUST include at least one explicit **micro-mechanism cutaway** (`cutaway: true` in `shows[]`) showing the intermediate mechanism (e.g., `e^x` ramp, mirrored tail AUC shrink, sliding fence overlap).
   - `formula-provenance-missing` (**Error**, unless waived by `prereqKnows >= 2`): Plugged worked equations must follow a symbolic/plain-words recipe with operand-by-operand provenance cues.
   - **Gate 6 "Zero-Imagination" Watch Audit:** Fresh-eyes reviewer checks whether any causal sentence forces the viewer to picture a curve, area, or mechanism in their head; if yes → **FAIL**.

---

## 3. Locked Co-Authored Scene — `t-basics` (`s03.0a` → `s03.0b` → `s03.a/b`)

*(Continuity patch for `s02.d`: soften `"point zero two five upper tail area"` to `"the same tiny slice in the right tail"` so `s03.0a` earns `0.05` and `0.025` cleanly from scratch without spoiling.)*

### Beat `s03.0a` — The 95% Intuition & One-Sided Trap (~14–16 s)
> **Spoken:**
> "Okay, before we even touch a `t`-table, pause with me for a second — because this next part is where almost everyone accidentally grabs the wrong number. `[pause 0.6]` We want a ninety-five percent confidence interval, right? So your brain naturally goes: easy, one hundred minus ninety-five leaves five percent, which is point zero five. `[pause 0.6]` And you’re right that point zero five is our total leftover **tail area** — the little slice of the curve sitting outside our middle ninety-five percent. `[pause 0.7]` Now, if you shove that entire point zero five into just *one* end of the curve, that’s what we call a **one-sided** — or **one-tailed** — cutoff. What I mean by that is you’re only guarding against being wrong in one direction, so the fence doesn't have to walk very far out."

- **Visual Choreography:**
  - `clause:0`: Clean `t(13)` curve solo on stage; soft `?` floats over the outer tails.
  - `clause:1`: Middle `95%` belly glows warm (`c1`); crisp `100% − 95% = 5% (0.05)` floats above.
  - `clause:2`: Outer tail region pulses (`tail area` label glows in crayon finish).
  - `clause:3`: Entire `0.05` coral crayon wedge packs into the **right tail only**; vertical fence drops closer to center (`one-sided: 0.05 in right tail`).
  - `post`: `1.5 s` calm inter-beat breath before `s03.0b`.

### Beat `s03.0b` — Unpacking "Two-Sided" & Watching the Fence Push Outward (~14–16 s)
> **Spoken:**
> "But think about our fourteen patients’ resting pulse — our sample mean `x̄` is sixty-three point three, and we honestly have no idea whether the true unseen population mean `μ` is *higher* than sixty-three point three or *lower* than sixty-three point three, right? `[pause 0.7]` Because we can miss on *either* side, a confidence interval has to be **two-sided** — or **two-tailed**. `[pause 0.5]` All that really means is we can’t dump all five percent on one end; we have to split that point zero five fairly down the middle, putting point zero two five — two and a half percent — in the left tail and point zero two five in the right tail. `[pause 0.7]` And look at what happens to the shape when you slice a tail in half: to squeeze half as much area into the corner, the cutoff fence has to slide further outward away from the center."

- **Visual Choreography:**
  - `clause:0`: Brief visual callback badge `x̄ = 63.3` with gentle left/right `μ?` arrows (`higher?` / `lower?`).
  - `clause:1`: Formula `0.05 / 2 = 0.025` glows cleanly above the curve (`two-sided / two-tailed`).
  - `clause:2`: **Live morph/cutaway:** The right `0.05` coral wedge physically splits in half — one half glides smoothly across the curve into the left tail, leaving symmetric `0.025` left + `0.025` right wedges while `95%` stays locked in the middle.
  - `clause:3`: **Zoom (`1.45×`) onto right tail fence:** As the right wedge thins from `0.05` → `0.025`, the vertical cutoff fence visibly slides outward away from center (with an outward motion arrow).
  - `post`: Pull back wide + `1.5 s` breath.

### Beats `s03.a` → `s03.b` — Opening the `t`-Table with Live Table ↔ Curve AUC Back-and-Forth (~18–20 s)
> **Spoken (`s03.a`):**
> "Now when we open the Student `t`-table, that whole picture pays off immediately. `[pause 0.6]` We slide down to row thirteen for our **degrees of freedom** (`df = n − 1`), and right at the top we see two neighboring columns: point zero five in one upper tail, and point zero two five in one upper tail."
>
> **Spoken (`s03.b`):**
> "That one point seven seven one sitting under point zero five is the classic trap — `[pause 0.5]` because if you put point zero five on the right *and* mirror point zero five on the left, you’ve lost ten percent total, leaving only a ninety percent interval in the middle, not ninety-five. `[pause 0.7]` So we cross out one point seven seven one, step one column over to point zero two five per tail, `[pause 0.6]` and lock in two point one six zero as our **critical value**, `t*`."

- **Visual Choreography (Back-and-Forth Visual Proof — ZERO static-table mental math):**
  - `s03.a`: `t`-table opens with mini tail icons in the `0.05` and `0.025` column headers matching the exact two curves just seen; row `df = 13` glows; each column header glows as named.
  - `s03.b` Shot 1 (Table Zoom `1.28×`): Camera pushes onto **`1.771`** under `0.05`.
  - `s03.b` Shot 2 (**Hard Cutaway to `t(13)` AUC Curve** — during *"because if you put 0.05 on the right and mirror 0.05 on the left..."*): Right tail shades `0.05` coral → left tail mirrors `0.05` coral → both tails pulse together (`0.05 + 0.05 = 10%`) → center belly visibly shrinks and stamps **`90%`** (with a soft `≠ 95%` shake).
  - `s03.b` Shot 3 (**Snap Back to Zoomed `t`-Table**): Bold `c2` crayon strike slashes cleanly over `1.771` (`0.05/tail → 90% 2-sided`) → camera pans right one column to `0.025` → quick split-peek confirms `0.025 + 0.025 = 5%` / **`95%` middle** → snaps back to **`2.160`** glowing cleanly as `t*`.

---

## 4. Two Cross-Domain Golden Specimens (Few-Shot Benchmarks for `TEACH-VIDEO.md`)

### Golden Specimen A (Machine Learning): Softmax & Temperature (`T`)
*Demonstrates the **Micro-Mechanism Cutaway (`e^x` ramp)** explicitly praised by the user.*

1. **Raw scores (`logits`) & why "highest wins" isn't enough:**
   > "Picture an AI trying to finish the sentence *'The cat sat on the ___'*. Before it picks a word, the model hands out raw preference scores — what engineers call **logits**. What I mean by that is just unfiltered points: say `mat` gets `4`, `roof` gets `2`, and `moon` gets `1`. Now, you can't roll a weighted die using raw scores like `4, 2, 1` because they don't add up to 100%, right? So we run them through a converter called **softmax**, which uses exponentials (`e` to the power of each score) to stretch differences and turn those raw points into clean probabilities that sum to `1`."
   - *Visuals:* Three word cards (`mat`, `roof`, `moon`) rise as crayon bars (`4`, `2`, `1`, labeled **`logits`**). **Cut/zoom onto a quick `e^x` ramp:** `4` shoots way up to `54.6`, `2` lands at `7.4`, `1` sits at `2.7` → **Transition** normalizes them into a 100%-stacked bar (`mat 84%`, `roof 11%`, `moon 4%`).

2. **Turning Temperature (`T`) down — sharpening into a robot:**
   > "Here's the wild part: before softmax ever touches those logits, we divide every score by a single dial called **temperature**, written `T`. Think of it like a contrast slider for confidence. If you turn `T` *down* below `1` — say `T = 0.5` — dividing by half actually *doubles* every score! So `4, 2, 1` suddenly become `8, 4, 2`. And because `e^x` explodes on bigger gaps, `mat` doesn't just win anymore — it crushes the competition, shooting up to `98%` while `moon` basically vanishes. That's what we mean when we say low temperature **sharpens** the probability distribution: the model plays it super safe, almost robotic."
   - *Visuals:* Tactile hand-drawn dial **`T`** clicks from `1.0 → 0.5`. **Back-and-forth:** Formula `z / T` glows (`4/0.5 = 8`, `2/0.5 = 4`, `1/0.5 = 2`) → raw bars stretch twice as tall, opening a huge gap → **Zoom into `e^x` ramp** as `e^8` rockets off the top of the frame → **Cut back** to probability bars: `mat` spikes to **`98%`**, while `roof` (`1.8%`) and `moon` (`0.2%`) flatten to slivers.

3. **Turning Temperature (`T`) up — flattening into chaos:**
   > "Now twist that exact same dial the other way — crank temperature *up* to `T = 3`. Suddenly we're dividing `4, 2, 1` by `3`, squeezing them down to `1.3, 0.7, 0.3`. Look at how tiny the gap between `mat` and `moon` just got! When softmax runs on numbers packed that close together, nobody can pull far ahead: `mat` drops down to around `51%`, `roof` climbs to `27%`, and even weird `moon` jumps to `21%`. High temperature **flattens** the distribution — increasing what information theory calls **entropy**, or pure unpredictability — so the model starts taking creative swings, and if you crank it too high, total gibberish."
   - *Visuals:* Dial **`T`** swings right to **`3.0`** → **Back-and-forth cut:** raw bars squish down near the floor (`1.3, 0.7, 0.3`) with a caliper bracket showing the gap collapsing → **Cut** to probability bars evening out (`51% / 27% / 21%`) → **Side-by-side flash** (`T = 0.5` tall needle vs `T = 3.0` wide flat hill) → `"The cat sat on the moon"` pops in with playful crayon underline.

### Golden Specimen B (Biology / Medicine): ROC Curve & AUC
*Demonstrates **Split / Back-and-Forth Live Correspondence** (Sliding Fence ↔ Live ROC Dot + AUC Morph).*

1. **The "95% accuracy" trap & overlapping curves:**
   > "Suppose a clinic pitches you a brand-new blood test for a rare disease and brags, *'Hey, our test is 95% accurate!'* Sounds awesome, right? Except pause for one second: what if only 5 out of 100 people actually have the disease? Then a completely broken test that doesn't even look at your blood — it just stamps *'Healthy!'* on everyone — is automatically 95% accurate while missing *every single sick patient*. That's why in medicine we stop trusting raw accuracy and look directly at the two overlapping bell curves of blood scores: healthy patients mostly sit on the left, sick patients mostly sit on the right, and right in the middle... they overlap."
   - *Visuals:* **`95% ACCURATE!`** badge drops in → **Cut** to 100 patient pips (`95` teal healthy, `5` coral sick) → rubber stamp slams *"ALL HEALTHY"* → `95/100` checkmarks light up while the `5` coral pips flash urgent red (`0/5 caught!`) → **Transition** melts pips into two overlapping crayon distributions with a zoomed spotlight on the overlap zone.

2. **Sliding threshold — catching sick patients vs. false alarms:**
   > "To make a yes-or-no call, you drop a vertical fence — our **decision threshold** — anywhere across that overlap. Anyone to the right of the fence gets flagged *'positive.'* Now watch what happens when we slide that fence to the left to be extra cautious. You catch way more of the coral sick curve — that's your **True Positive Rate**, also called **Sensitivity**, which just means *what fraction of truly sick people did we actually catch?* Sounds great — except look underneath the teal healthy curve at the exact same moment! Sliding the fence left also scoops up healthy people by mistake, pushing up your **False Positive Rate** — healthy folks getting a scary false alarm."
   - *Visuals:* Vertical crayon fence drops across the overlap. **Live animated slide left** with `[pause 0.6]` stops: shaded coral area to its right swells (**`TPR / Sensitivity ↑`** glows) → **Camera zooms into the overlap beneath the fence** highlighting the teal healthy tail spilling across the wrong side (**`FPR / False Alarms ↑`** lights up).

3. **Drawing the ROC curve live & what AUC actually measures:**
   > "And *that* tug-of-war is literally all an **ROC curve** is — a live map of every single fence position you could ever pick. Put False Positive Rate along the bottom and True Positive Rate going up the side. When the fence sits way on the right, you catch nobody (`0, 0`). Slide it leftward notch by notch, and watch a glowing dot climb up and to the right, tracing out an arch! The area shaded underneath that arch is called **AUC — Area Under the Curve**. If your two patient curves sit cleanly separated, that arch hugs the top-left corner (`AUC ≈ 1.0`, near-perfect); if the two curves sit right on top of each other, the arch collapses onto the diagonal coin-flip line (`AUC = 0.5`) — meaning your test is literally guessing."
   - *Visuals (Split / Back-and-Forth):* Left = overlapping curves + sliding fence; Right = `FPR vs TPR` ROC axes. Fence far right → dot blinks at `(0, 0)` → fence slides left in 3 notches (`[pause 0.5]` each) flashing coral `TPR` & teal `FPR` on the left while the glowing dot traces the crayon arch live on the right → **Zoom onto ROC plot** as crayon wash fills **`AUC`** → **2-state morph:** curves separate (`AUC = 0.99` top-left corner) vs curves stack identically (`AUC = 0.50` dashed 45° coin-flip diagonal).

---

## 5. Action Plan Requested by User (Hand-Off to Delegator & Teams 1 / 2 / 3)

1. **Team 1 Orchestrator (Rules, Docs & Linter):**
   - Fold §§1–4 into `plugin-video/SKILL.md`, `plugin-video/TEACH-VIDEO.md` (including the 3 cross-domain golden specimens as explicit few-shot benchmarks), and `cli/video-lint.mjs` (`static-table-causal-claim`, `mechanism-cutaway-present`, `formula-provenance-missing`, updated Gate 6 "Zero-Imagination" watch audit).
2. **Real 30–60 s Proof Clip (Teams 1 + 2 + 3 Together — User Sign-Off Gate):**
   - Render a real **30–60 second MP4 clip** executing this exact voice + back-and-forth visual proof + micro-mechanism cutaway choreography (either `t-basics` `s03.0a → s03.0b → s03.a/b` with the Table ↔ Curve AUC cuts, OR `Softmax T` featuring the `e^x` ramp cutaway) at the user's preferred audio cadence so the user can **watch and judge in motion**.
3. **Cold-Run Reproducibility Verification (Cold Hydrogen High Runs):**
   - After packing the updated skill (`node tools/pack.mjs`), run **cold-start reproducibility tests** (e.g., **cold Hydrogen `high`** runs on 1–2 brand-new unseen topics with zero coaching from this chat) and score them strictly against:
     - Warm friend-over-coffee voice + generous unpacked technical terms
     - Divided breathing beats
     - Zero static-table/equation mental math (real back-and-forth cuts & zooms)
     - At least one genuine **micro-mechanism cutaway** (`e^x` ramp bar)
