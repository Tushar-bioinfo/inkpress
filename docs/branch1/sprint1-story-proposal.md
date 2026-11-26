# Sprint 1 Proposal — Team 1 (Story / Teaching / Logic)

> **Scope:** Generalizable `/ink-video` authoring rules, `cli/video-lint.mjs` static checks, and 2 concrete `t-basics` beat diffs for user taste sign-off. Zero production files edited yet.

---

## A. Three Generalized Plugin Rules + Static Lint Contracts

### Rule 1 — "Walk a 5-Year-Old" Formula-First + Number Provenance Choreography
Fixes the root defect where worked beats jump straight to plugged arithmetic (caused in part by `TEACH-VIDEO.md §3.3`'s old *"Numbers before symbols"* phrasing, which we will revise to **Study Data -> Named Recipe -> Number-by-Number Substitution**):
1. **Learner-Level Gate (`learner.yaml` via `ink learner show`):**
   - `knows >= 2` -> 1-clause verbal anchor (*"Recall `SE = s / √n`..."*), then plug with quick provenance glow.
   - `knows <= 1` or unknown -> motivate *why* the recipe exists and state it in plain words + symbols **before** any number appears.
2. **Formula-First Stage:** Reveal the symbolic/plain-words recipe first (e.g., `SE = sample SD of individuals / √(sample size) = s / √n`, then `ME = critical value × SE = t* × SE`).
3. **One-Number-at-a-Time Provenance:** Substitute each operand on its own `clause:i` `subCue` with **token glow + sibling-fade** (color-locked to the Symbol Ledger) while speech names **both value and meaning** (*"9.5, the sample SD of individuals, divided by the square root of 14, our sample size"*).

### Rule 2 — "Never Say a Distinction Without Showing It" (Visual/Geometric Contrast Mandate)
Whenever narration invokes a structural contrast (*one-sided vs two-sided*, *SD vs SE*, *z vs t*, *0.05 in one tail vs 0.025 + 0.025*), the stage MUST show **both states on the actual geometry** (curve, axis, or diagram — side-by-side or morphing sequentially) *before* referencing the consequence in a table or formula. Verbal-only contrast inside a table header fails lint.

### Rule 3 — 4-Angle Transfer Intuition Contract (Logical · Mathematical · Visual · Geometrical)
Every core concept in `SPINE.md` and `episode.json` must hit all **4 angles** folded into existing scenes (zero runtime bloat; still `<= 3` new ideas/episode):
| Angle | What It Proves to the Learner | Example in `t-basics` |
|---|---|---|
| **Logical** | *Why* the rule exists (cause -> effect) | Estimating unknown `σ` with noisy `s` adds uncertainty -> wider margin |
| **Mathematical** | Named recipe + unit-checked provenance steps | `SE = s/√n -> 9.5/√14 = 2.539`; `ME = t*×SE -> 2.160×2.539 = 5.48` |
| **Visual** | Color-locked tokens, glow+fade attention, trap strike | Coral `s`, teal `n`, amber `t*`; `c2` strike on `1.771` vs `c3` pick `2.160` |
| **Geometrical** | Area/length truth on curve or axis | Same `5%` tail area split `0.025+0.025` pushes cutoff `1.771 -> 2.160` |

### Proposed Static Checks in `cli/video-lint.mjs` + Gate 6 Update
| Check ID | Level | Deterministic Trigger & Pass Condition |
|---|---|---|
| `formula-provenance-missing` | Error | Any worked-step TeX/math part containing plugged numeric literals (e.g., `\dfrac{9.5}{\sqrt{14}}`) MUST reference a prior/paired symbolic formula (`formulaPart`) AND bind `>= 2` operand `subCues` with `{ provenance: { symbol, meaning, color } }` (waived to 1 anchor cue only if `meta.prereqKnows[concept] >= 2`). |
| `contrast-unshown` | Error | Narration matching contrast triggers (`one-sided`/`two-sided`, `one-tailed`/`two-tailed`, `vs`, `instead of`, `split across both tails`, `wider/narrower than`) MUST bind a `shows[]` entry with `kind: "contrast"` targeting `>= 2` non-table geometric parts/states on stage in that beat or the immediately preceding beat. |
| `four-angle-coverage` | Error (final) | `episode.json` `meta.angles` (`logical`, `mathematical`, `visual`, `geometrical`) must each map to `>= 1` valid `beatId`; `GATE6_PILLARS` adds `fourAngleIntuition` (or upgrades `firstPrinciples` rubric) requiring fresh-eyes sign-off on all 4 angles. |

---

## B. Two Concrete Before/After Beat Diffs (`t-basics`)

### Diff 1 — Worked `SE` & `ME` Steps (`s03.d` -> `s03.d1` + `s03.d2`)
**BEFORE (`s03.d` — 1 cramped beat, cold plugged numbers, zero recipe or provenance):**
> *"Dividing 9.5 by the square root of 14 gives standard error 2.539. [pause 0.7] Multiplying by critical value 2.160 yields margin of error 5.48 beats per minute. [pause 0.7] Adding and subtracting around 63.3 sets our ninety-five percent confidence interval..."*
- Visual: Jumps straight to full plugged `ciStepSE` (`9.5 / √14 = 2.539`), then full `ciStepME` (`2.160 × 2.539 = 5.48`).

**AFTER (`s03.d1` SE + `s03.d2` ME & CI — recipe first, operand-by-operand glow + sibling-fade):**
- **`s03.d1` (Standard Error — 46 words, `knows <= 1` path):**
  > *"Standard error shrinks individual spread by the square root of sample size: `SE` equals `s` over root `n`. [pause 0.7] Plug in `9.5`, our sample SD of individuals, [pause 0.6] divide by the square root of `14`, our sample size, [pause 0.6] and the mean's typical wobble is `2.539` beats per minute."*
  ```json
  "subCues": [
    { "at": "clause:0", "reveal": ["seFormula"], "focus": ["seFormula"] },
    { "at": "clause:1", "reveal": ["sePlugS"], "focus": ["sePlugS", "sdChip"], "provenance": { "symbol": "s", "color": "c2" } },
    { "at": "clause:2", "reveal": ["sePlugN"], "focus": ["sePlugN", "nChip"], "provenance": { "symbol": "n", "color": "c1" } },
    { "at": "clause:3", "reveal": ["seResult"], "focus": ["seResult"] },
    { "at": "post", "release": true }
  ]
  ```
- **`s03.d2` (Margin of Error -> Interval — 49 words):**
  > *"Margin of error scales one standard error by our critical cutoff: `ME` equals `t*` times `SE`. [pause 0.7] Multiply `2.160`, our ninety-five percent two-sided cutoff, [pause 0.6] by `2.539`, our standard error, [pause 0.6] to get `5.48` beats per minute — reaching `57.82` to `68.78` around `63.3`."*
  ```json
  "subCues": [
    { "at": "clause:0", "reveal": ["meFormula"], "focus": ["meFormula"] },
    { "at": "clause:1", "reveal": ["mePlugT"], "focus": ["mePlugT", "tStarChip"], "provenance": { "symbol": "t*", "color": "c3" } },
    { "at": "clause:2", "reveal": ["mePlugSE"], "focus": ["mePlugSE", "seResult"], "provenance": { "symbol": "SE", "color": "c3" } },
    { "at": "clause:3", "reveal": ["meResult", "ciLine"], "focus": ["meResult", "ciLine"] },
    { "at": "post", "release": true }
  ]
  ```

### Diff 2 — `1-Sided vs 2-Sided` Geometric Contrast (`s03.0`, inserted right before `s03.a` `t`-table)
**BEFORE (`s02.d` -> `s03.a`/`s03.b` — table asserts contrast verbally with zero geometry):**
> `s03.b`: *"Reject 1.771 in the ninety percent column, because point zero five sits in one tail only. [pause 0.7] For a ninety-five percent two-tailed interval, pick 2.160 where each tail holds point zero two five."*
- Visual: Only `tTable` rows/headers are on screen; learner never sees *why* splitting `0.05` across two tails shifts `1.771 -> 2.160`.

**AFTER (`s03.0` — ~16 s geometric bridge on `t(13)` before `tTable` opens, 52 words):**
> *"Before opening the `t`-table, watch where the outer five percent lives. [pause 0.6] Pack all `0.05` into one right tail, and the cutoff sits near the middle at `1.771`. [pause 0.7] Split that same `0.05` into two equal tails of `0.025` each, [pause 0.6] and each thinner tail pushes the cutoff outward to `2.160`."*
```json
"shows": [
  { "claim": "one-sided 0.05 right tail at t=1.771 vs two-sided 0.025+0.025 tails at ±2.160", "kind": "contrast", "target": "tailSplitCompare", "at": "clause:1" }
],
"subCues": [
  { "at": "clause:0", "reveal": ["tCurveClean"], "focus": ["tCurveClean"] },
  { "at": "clause:1", "reveal": ["oneTail05", "cut1771"], "focus": ["oneTail05", "cut1771"] },
  { "at": "clause:2", "reveal": ["twoTail025L", "twoTail025R"], "focus": ["twoTail025L", "twoTail025R"] },
  { "at": "clause:3", "reveal": ["cut2160Shift"], "focus": ["cut2160Shift", "twoTail025R"] },
  { "at": "post", "release": true }
]
```
*(Then `s03.a`/`s03.b` opens `tTable` and strikes `1.771` — now geometrically obvious instead of rote!)*

---

## C. Sign-Off Questions Before Team 1 Edits Docs, Linter & `t-basics`
1. **Formula pacing (`Rule 1`):** For `knows <= 1`, should `s03.d` split into two calm beats (`s03.d1` SE + `s03.d2` ME/CI, ~12 s total extra) as drafted above, or keep one beat with tighter clauses?
2. **1-sided vs 2-sided layout (`Rule 2`):** Do you prefer **sequential morph on one `t(13)` curve** (`0.05` one-tail fades/splits into `0.025 + 0.025` with an animated cutoff shift `1.771 -> 2.160`) or **top/bottom stacked curves** shown side-by-side?
3. **Gate 6 & lint strictness (`Rule 3`):** Should `formula-provenance-missing` and `contrast-unshown` be hard build **errors** (blocking final build unless waived by `knows >= 2`), and should `fourAngleIntuition` become a 7th Gate 6 pillar or live inside `firstPrinciples`?
