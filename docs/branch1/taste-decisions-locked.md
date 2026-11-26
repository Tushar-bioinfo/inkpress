# Branch 1 Locked User Taste, Style & Composition Decisions

> **Status:** LOCKED by User Approval Gate (unlocks Phase 1B → Phase 1C)
> **Applies to:** All Phase 1B workers (`W1-A` through `W4-A`), Phase 1C acceptance verification, `Opus 5.5` fresh-eyes visual review, and the Branch 1 `mid $committee` gate.
> **Rule:** Where any earlier Phase 1A draft (`master-design-spec.md`, `creative-direction.md`) lists a different default option (e.g., `1A` vs `1B+C1-0`, `2A` vs `2B`), **this document is authoritative and overrides it.**

---

## 1. Locked Decisions 1–6

### Decision 1 — Math Lettering & Finish: **`1B + C1-0` (Hand Numbers, Italic Variables + Baseline Sharp Wax Crayon)**
Propagate across BOTH `/ink-video` stage equations AND L3+ `InkClassShell` equations, in both **Rose** and **Night** palettes:
- **Typography (`1B`):**
  - `Shantell Sans 600` (`font-style: normal`) for digits, operators, brackets, and `\mathrm` text (`.mord, .text, .mathrm, .mathit, .mbin, .mrel, .mopen, .mclose, .mpunct, .minner, .mop:not(.op-symbol)`).
  - `KaTeX_Math` italic (`font-weight: 400`, `font-style: italic`) for Latin & Greek `.mathnormal` variables (`t, x, μ, s, n`), in warm ink (`#3A2766` rose / `#F5EAD3` night).
  - Keep KaTeX metric-bound pieces (`.sqrt > .root`, `.sqrt .hide-tail`, `.accent-body`, `.delimcenter`, `.delimsizing.size1..4`, `.delimsizing.mult`, `.op-symbol.large-op`, `.stretchy`, `svg`) on KaTeX fonts (`font-weight: 400`) and `.frac-line` on `currentColor`.
  - Use `:where(...)` for the shared hand rule so `.mathnormal` cleanly overrides specificity without `!important` conflicts.
- **Sharp Wax Crayon Finish (`C1-0`, single pass, zero dilation):**
  - Apply fine rag-paper pinhole tooth + gentle hand-pressed edge wobble via `#crayon-c1-0`:
    ```xml
    <filter id="crayon-c1-0" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3" result="wob"/>
      <feDisplacementMap in="SourceGraphic" in2="wob" scale="1.25" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feTurbulence type="fractalNoise" baseFrequency="1.15 1.6" numOctaves="2" seed="7" result="t"/>
      <feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="tA"/>
      <feComponentTransfer in="tA" result="holes"><feFuncA type="linear" slope="-14" intercept="8.85"/></feComponentTransfer>
      <feComposite in="d" in2="holes" operator="in"/>
    </filter>
    ```
  - **Engine & Gate Requirements:**
    - Explicitly allowlist `#crayon-c1-0` (math wax-tooth finish) in any light-palette SVG/CSS filter gate (`tools/lint.mjs`, `ann-check.js`, etc.) — or match it visually via cached raster tooth synthesis if needed — without weakening the ban on arbitrary blur/drop-shadow filters.
    - Keep Night focus glow working cleanly via `--ink-glow` CSS variable on `.ink-math-item` so child glyph rules never clobber night glow.
    - Preserve exact visual parity in both **Rose** and **Night** palettes.
  - **Exact Reference Specimen:** `/home/tusharsingh/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/2e1461fb-9ad2-4dea-93a5-e8b469676450/scratch/board-crayon-c1-levels.src.html` (lines 101–150, `#crayon-c1-0`).

### Decision 2 — Qualified Plate Label Voice: **`2B` (Sentence-Case `Space Mono 700` Everywhere)**
- Keep the locked `plate` monospace voice (`'Space Mono', KaTeX_Math, KaTeX_Main, monospace`, weight `700`) across the entire plate.
- Switch qualified names to **sentence case** (e.g., `sample SD of individuals (s)`) so case distinctions (`s` vs `S`, `n` vs `N`) remain exact; keep short structural chips (`× SE`, `bpm`, row/col roles) in Space Mono 700 CAPS.
- Account for ~15–20% wider monospace label width in layout budgets so dense plots keep clean air and never clip.

### Decision 3 — "Lit" Text Lift on Rose Paper: **`3A` (Sunlit Pill + Soft Hue Rim)**
- V5 cream sunlit backing (`mix(#FBF7EE, hue, 0.10)`) with a soft low-alpha hue rim (`~0.25` spread) around the pill, **zero halo on the glyphs** so KaTeX and label edges stay razor-crisp. Guarded so it never double-stacks inside an existing tag pill.

### Decision 4 — Rejected / Trap Candidate Styling: **`4A` (Opposer-Hue `c2` Diagonal Strike + `c2` Tag)**
- Bold `>= 6 px` `c2` diagonal strike drawn strictly **above** readable `70%` digits (both SVG `data-role="strike"` and HTML KaTeX `.ink-math-strike`) plus a `c2` callout tag (`90%, not 95%`), staying strictly within the locked 4-hue Riso palette (`ΔE00(c2, c3) >= 26`).

### Decision 5 — Camera Zoom Cadence: **`5A+` (Steady Hand with Deeper Detail/Tail Pushes, Proper Subject Centering & Clean Prop Resizing)**
- Base cadence: steady hand (`3–5` pushes/episode, up to `2` macro cuts with corner brackets, `A → B → A` spatial memory, stationary Riso plate frame).
- **Mandatory Refinements:**
  1. **Deeper zoom on detail/tail pushes:** Allow zoomed-in tail/detail pushes (e.g., tail-area wedge, critical-value cell) to zoom further in when clarity benefits (e.g., `1.35×–1.65×` or up to safe-fit `sMaxFit`) instead of staying timidly far out.
  2. **Optical centering of the main subject:** Camera target framing must properly center the main subject in the safe viewport (rather than leaving it awkwardly off-center), while preserving safe-frame bounds clamping (`outOfSafe === 0`) and keeping a subtle spatial landmark visible.
  3. **Clean resizing of elements/props when needed:** Size and proportion visual elements, labels, icons (`>= 48 px`), and callouts cleanly for the target zoom and framing so subjects are neither cramped/tiny nor awkwardly oversized.

### Decision 6 — L3+ `InkClassShell` Reading Page Texture: **`6A+` (Notebook with Higher Variability, Even Spacing, Comfortable Layout & Zero Stretching)**
- Base texture: tactile Riso notebook (cream paper, 4B pencil rules, wavy margin-bracket `<details>` folds, ledger-ruled tables, cream cards for equations, `c3` left rule on think stops, `rose` + `night` token support).
- **Mandatory Refinements:**
  1. **Higher variability & layout options:** Avoid rigid repetitive boilerplate across every section/lesson; support flexible notebook layouts (solo hero figures, varied callouts, folds, ruled tables, worked ladders, comparison ledgers, optional compact vs spacious bands).
  2. **Even spacing & comfortable layout:** Consistent, balanced vertical/horizontal spacing and comfortable reading measure across desktop, split-pane, and mobile viewports.
  3. **ZERO stretching of figures, plots, or equations:** Enforce strict aspect-ratio preservation (`aspect-ratio` / natural `viewBox` / `object-fit: contain` / `max-width: 100%; height: auto`) across figures, plots, and KaTeX equations at every viewport width and divider drag position — never distort or stretch graphics or math.

---

## 2. Cross-Cutting Video Storytelling & Composition Mandates

1. **One bold figure / single card is first-class:**
   - Do **not** force 2–3 cards or multi-panel grids on every scene. A single well-proportioned hero figure or single card on the plate is explicitly encouraged whenever it teaches the beat most clearly.
2. **Sequential figure progression — NEVER compile & dump all figures at once:**
   - A known failure mode from Inkpress's legacy figure engine is that agents build multi-figure, text-heavy static collages and display everything simultaneously on one plate.
   - In `/ink-video`, **move sequentially from one figure/visual to the next** across beats and scenes (using clean `retire` / `replace` transitions or dedicated single-hero scenes) instead of compiling and showing all figures at once:
     - **Runtime (`engine/video-stage.js`):** First-class `retire` / `replace` / `solo` transitions that cleanly clear finished visuals (fade/drift out + brief paper breath) before bringing the next figure to full plate size.
     - **Skill docs (`plugin-video/SKILL.md`, `plugin-video/TEACH-VIDEO.md`):** Prominent, non-negotiable authoring rule forbidding multi-figure text-heavy collages and guiding agents to sequence visuals one by one.
     - **Linter (`cli/video-lint.mjs` / `tools/lint.mjs`):** Detect and warn/fail simultaneous multi-card text-heavy collages (e.g., `>= 3` simultaneous boxed cards/sub-figures or lingering dimmed full-size retired panels across beats).

---

## 3. Default Engine & Asset-Library Style Mandate (User Visual Catch — Phase 1 Remediation)

- **Default Pen = Soft 4B Sketch / Crayon Pencil (Retire Legacy Felt Default):**
  - Across `engine/ink.js`, `engine/video-stage.js`, `forms/`, `patterns/`, and future `/ink-video` assets, **4B sketch / crayon pen** must be the **default** stroke style — NOT legacy smooth vector felt strokes (`pen: 'felt'` remains opt-in only for explicit legacy callers and `S.ring`).
  - Extend 4B sketch/crayon rendering beyond the 5 print primitives to cover **`S.line`, `S.path`, `S.arrow`, `S.axes`, and dashed curves/cutoffs** as well as `S.rect / S.poly / S.circle / S.wedge / S.brace`.
  - In **instrument register (`reg: true`)**, render with **`exact: true`** (zero offset, tight precision registration so data curves, axes, ticks, and cutoffs stay mathematically accurate while carrying authentic 4B pencil / crayon grain instead of smooth flat vector lines) and honor screen-space stroke scaling under camera zoom (`S._cameraScale`).
  - For dashed curves/lines (e.g. `z` normal curve, `z* = 1.96` reference line), apply dash rhythm along the sketch/crayon stroke rather than silently dropping back to flat felt dashes.
- **Default Area / Shape Fill = Crayon Colouring-In (Retire Flat Translucent Solid / Legacy Felt Fills):**
  - Enable `fill: 'crayon'` (via `Ink.riso.crayon`, using `mis: 0` in `reg: true` and `3 px` misregister in print register, dark-aware Night `C1` Velvet Cross-Grain Oil-Pastel on `night`) across BOTH print and instrument-register shapes (e.g. shaded probability tails like `tail 0.025`, distribution areas, bars, cards, padlocks, table bands) instead of silently downgrading `reg: true` shapes to flat solid or dot `shade`.
  - Audit and upgrade `forms/*.js`, `patterns/*.js`, `engine/video-stage.js`, `plugin-video/` skill docs, and the `PHC 6756 Module 3.1 (t-basics)` acceptance episode so existing engine assets and all future agent-authored visuals default to the 4B sketch / crayon aesthetic automatically (and add a linter/doc guard steering agents away from flat `fill: 'solid'` on data areas/bodies).

---

## 4. Visual Art Direction, Craft Coherence & Anti-Wireframe Mandate (User Visual Catch — Phase 1 Remediation)

The user reviewed the Phase 1C `t-basics` video/stills and flagged that beyond the felt-pen default, the overall visual design looked **stale, flat, and unthoughtful** (repetitive identical full-plate rectangles, wireframe rounded-rectangle text boxes, minimal visual craft/coherence). Enforce these systemic upgrades across the engine, linter, `/ink-video` skill workflow, and the `t-basics` acceptance redesign:

1. **No Identical Box-Slide Monotony:**
   - **NEVER** wrap every scene in the same giant full-bleed `S.plotBox(96, 100, 1728, 868)` rectangle. Reserve `S.plotBox` for genuine coordinate plots and tables (`T1/T2/T4`), and let apparatus, physical metaphors, worked-math, and predict scenes sit directly on the warm oil-pastel plate with varied silhouettes, plate shadows, hero patches, and clean breathing room.
2. **Ban Wireframe Text-Card Slop:**
   - **NEVER** draw rounded-rectangle text boxes with thin borders and centered prose/equations (like the old `s03.c` predict boxes or `s03.d` equation boxes).
   - Use Inkpress's authentic V4/V5 Riso craft primitives: `S.heroNumber` (dual-plate dotPatch + misregistered print pass), `S.crayon` washes/fills, `S.table` (V5 tab-row table with 4B header rule + crayon row accent bars), `S.bar` (wax bars), `S.tag` (Soft Pastel pill with tapered crayon swoosh), `S.pip` (crayon cells), `S.brace` (4B curly braces), hard 12 px offset plate shadows, and drawn physical metaphors (fulcrums/balance bars, visual gauges/rulers, pulse waveforms, physical print cards).
3. **Honest `graphicFill` (Do Not Let Empty `plotBox` Mask Sparse Wireframes):**
   - `tools/lint.mjs` / `engine/ink.js` must NOT credit a giant nearly-empty `S.plotBox` stock rectangle with 70% `graphicFill`. Measure `graphicFill` from actual drawn non-text visual geometry/content (curves, crayon washes/fills, bars, pips, table cells/rules, apparatus, hero patches/numbers, visual metaphors) so empty wireframe slides cannot game the metric.
4. **Mandatory Visual Art Direction Step in `/ink-video` (`plugin-video/SKILL.md` & `TEACH-VIDEO.md`):**
   - Require a dedicated **Visual Art Direction / Shot-List Design** pass before writing `assets.js` (defining each scene's distinct silhouette, physical metaphor, depth planes, color identity, hero focal anchor, and visual callback to prior scenes; when running multi-agent, owned by the Design/Creative specialist `Opus 5.5`).
5. **`t-basics` Acceptance Redesign:**
   - Have **`Opus 5.5` (`effort: high`)** design the concrete visual art direction for all scenes of `PHC 6756 Module 3.1 (t-basics)` first — distinct scene silhouettes, tactile V4/V5 crayon/4B craft, physical balance/card metaphor in Scene 2A, rich crayon-shaded tail plot in Scene 2B, authentic V5 `S.table` in Scene 3A, drawn geometric `10 bpm` gauge/ruler predict visual (zero text boxes!) in Scene 3B, and a visual callback overlaying the bold crayon-shaded CI ribbon onto the 14 resting-pulse pips in Scene 3C — then implement, rebuild **all** artifacts (including `episode.mp4`, `class.html`, `contact-sheet.png`, `review/*.png`), and run `Opus 5.5` final visual sign-off.


