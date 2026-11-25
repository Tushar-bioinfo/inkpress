> **STALE / SUPERSEDED (Historical V2/V3 record only):** Do NOT use visual rules here. Source of truth: [ORCHESTRATOR-HANDOFF.md](../v4-pilot/ORCHESTRATOR-HANDOFF.md) & [HANDOFF-v4-style.md](../v4-pilot/HANDOFF-v4-style.md).

# Inkpress V2 Visual Engine & Detailed Asset Specification (Fused Gate 2A + Gate 2B)

**Synthesized From:**
- Gate 2A: [opus-creative-direction.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v2-program/opus-creative-direction.md) (Claude Opus 5.5 High creative critique & architecture)
- Gate 2B: [committee-visual-brainstorm.md](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v2-program/committee-visual-brainstorm.md) (`$committee default` 3-lab consensus)

---

## 1. Non-Negotiable Core Changes (`DESIGN.md`)

1. **Add Law 0 (The Golden Rule — "Few words, many facts")** verbatim from `opus-creative-direction.md §3.1`, backed by the 16-item Information-Density Checklist (`C1–C5`, `H1–H4`, `D1–D6`), the **mute test**, and the **recompute test**.
2. **Codify the Two Registers (`DESIGN.md §4`):**
   - **Print Register (editorial):** plate frame, background, brush tags, hero numbers/words, highlighter blocks, hero patches, medallion rings, teacher pen marks (`mark` cue). May wobble (`1.4 px`) and offset (`clamp(0.035 * min(w,h), 3, 8)`, never `< 90 px`).
   - **Instrument Register (precision):** anything whose position, size, count, or shape IS data or anatomy (axes, ticks, curves, data points, matrix/grid cells, kernels, vectors, membranes, nuclei, organelles, DNA, leaders, dimLines, scaleBars). Runs inside `S.g({ reg: true })` with `0` offset and `0` wobble on straight/data geometry (`<= 0.25 px` organic anatomy, `<= 0.4 px` outer silhouette).
3. **5-Width Instrument Stroke Hierarchy & 3-Plane Depth:**
   - `hair` (`1.25 px`, `1.5 px` min on `night`), `fine` (`2 px`), `guide` (`3 px`), `mark` (`5 px`), `hero` (`7 px` instrument / `9 px` print).
   - 3 depth planes: Context (`mute`, `0.35–0.55`, `hair`), Structure (`ink`, `0.7–1.0`, `fine`/`guide`), Subject (hue token, `1.0`, `mark`/`hero` + clipped shade).
   - `bg: 'knockout'` option for removing plate dot screen behind intricate high-detail figures without a bordered box.
4. **New Bans (`DESIGN.md §2`):** No offset/wobble on data points/curves/cells/anatomy; no number without a geometric twin; no repeated invariant per panel; no topic about a real object drawn without the object; no hatch for emphasis; no three scenes in a row with the same skeleton.

---

## 2. Three Engine Modules (Strictly New Modular Files)

### A. `engine/micro.js` — Precision Micro-Kit (`Ink.micro`)
Pure instrument-register helpers (`S.g({ reg: true })`, `wobble: 0`):
`dataPoint`, `axisPro`, `dimLine`, `scaleBar`, `brace`, `pips`, `loupe`, `vector`, `quiver`, `fixedPoint`, `leader`, `knockout`.

### B. `engine/cue.js` — Pure Declarative 11-Verb Cue Engine (`Ink.cue`)
- Pure function of `(plan, t)` — zero CSS transitions/keyframes, zero hidden tween state, exact `A → B → A` seek parity.
- **11 Verbs:** `appear` (`draw|pop|grow|wipe`), `disappear` (`undraw|shrink|fade`), `fade`, `scale` (stroke-width invariant), `glow` (night glow / rose ring), `spotlight` (dims rest to `0.50` rose / `0.40` night + ring/glow), `mark` (`circle|underline|bracket|box|highlight|tick`), `annotate` (`leader` + auto free-space `>= 34px` label; raises `S.issue` on collision, never overlaps silently), `cross` (`strike|x|hatch`), `travel` (arc/straight/along path + `trail` + `count` stream), `morph` (equal-point polygon / matched-ID KaTeX / rolling number / grid cell-wise).
- **Timing Grammar:** `at` (absolute or `'+0.2'`), `dur`, `until` (absolute or `'+2'`), `with: 'prev'`, auto-holds (`>= 0.8 s`, `1.5 s` end).
- **Composition Enforcement:** One active focus (`spotlight`/`glow`/`mark`) per frame (rejects conflicts or queues with `queue: true`), max 2 concurrent moving cues, 3 easings only (`io`, `out`, `back1`).

### C. `engine/comp.js` — 3-LOD Reusable Component Registry (`Ink.comp`)
- `Ink.comp.define(id, spec)` + `Ink.comp.render(S, id, box, opts)` + `Ink.comp.list(filter)` + adapters wrapping existing `Ink.detail.*`, `Ink.tile`, and `S.part`.
- Unified 5 scene-level params: `size` (`'s'|'m'|'l'` or `{x,y,w,h}` auto-selecting LOD `s <= 200`, `m 300-500`, `l >= 700`), `state`, `focus`, `annotations`, `palette`.
- Every `draw(S, box, p, ctx)` runs inside `S.g({ reg: true })` (with `ctx.accent(fn)` print escape hatch), transforms returned `{ parts, anchors }` to stage coordinates, uses seed-invariant part IDs, and returns exact computed `{ readouts }`.

---

## 3. Eight Flagship High-Detail Components (`engine/comps/<domain>/<name>.js` + `.card.md`)

1. `engine/comps/stats/roc-linked.js` (`rocLinked`)
2. `engine/comps/stats/bayes-population.js` (`bayesPopulation`)
3. `engine/comps/dl/conv-window.js` (`convWindow`)
4. `engine/comps/bio/tissue-specimen.js` (`tissueSpecimen`, built on `engine/detail-tissue.js` crypts + morphological cell shapes)
5. `engine/comps/math/basis-warp.js` (`basisWarp`, with asymmetric `F` glyph + eigen-lines)
6. `engine/comps/dl/attention-geometry.js` (`attentionGeometry`, 2D vectors + projection shadows + explicit `÷√d` + tip-to-tail blend)
7. `engine/comps/bio/toggle-switch.js` (`toggleSwitch`, DNA cassettes + bound/unbound repressors + S-curve hysteresis + inset `phasePortrait`)
8. `engine/comps/bio/phase-portrait.js` (`phasePortrait`, FitzHugh-Nagumo nullclines + speed `quiver` + stability `fixedPoint` + `Δt` dots + voltage strip)

---

## 4. Three Cross-Domain Showcase Pages (`gemini-v1/v2-showcase/`)

- `showcase-a-screening.html`: **"Why a positive test can mislead"** (`bayesPopulation` + `rocLinked` + `heroNumber` + `loupe`, 6 beats across `p = 0.02 -> 0.30`).
- `showcase-b-pathology.html`: **"From a stained slide to two stain maps"** (`tissueSpecimen` + `lamp`/`cuvette` + `basisWarp` projection -> live H & E maps matching source nuclei/stroma).
- `showcase-c-conv-reuse.html`: **"What a filter sees"** (`convWindow` on digit `7` -> `morph` to Showcase B's H-channel tissue map detecting nuclear boundaries).
- `golden-sheet.html`: Universal golden sheet harness rendering any `Ink.comp` across 3 LODs (`s`, `m`, `l`) × `rose`/`night` + `?mute=1` text-hidden mute test!
