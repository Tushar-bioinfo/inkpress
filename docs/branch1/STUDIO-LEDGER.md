# Inkpress `/ink-video` Studio Context Ledger (Single Source of Truth)

> **Purpose:** Compact, zero-bloat living ledger (`<= 120` lines) keeping all 5 Studio v2 threads aligned across `freshContext: true` rotations. State registry: `docs/branch1/STUDIO-STATE.json`.
> **Repo:** `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (branch `version-2`) · **Branch 2:** GATED until Branch 1 user sign-off.

---

## 1. Studio v2 Organization, Routing & Hybrid Oversight
| Role / Thread | Model / Target | Responsibility & Thread ID |
|---|---|---|
| **Delegator v2** (Pure Router) | `antigravity` / `gemini-4-neon` (`high`) | User ↔ Orchestrators only (`<=120`-word receipts). Zero shell/code/PNG/edits/`delegate_task`/workshops. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-delegator:0` |
| **Team 1 Orchestrator** (Story/Docs/Lint) | `antigravity` / `gemini-4-neon` (`high`) | Owns `plugin-video/**`, `cli/video-lint.mjs`, `test/*lint*.test.mjs`, own workshops. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:0` |
| **Team 2 Orchestrator** (Visuals/Engine) | `antigravity` / `gemini-4-neon` (`high`) | Owns `engine/**`, `forms/**`, `patterns/**`, `tools/lint.mjs`, `DESIGN.md`, `ENGINE.md`, visual tests, own workshops. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:1` |
| **Team 3 Orchestrator** (Audio/CLI) | `antigravity` / `gemini-4-neon` (`high`) | Owns `cli/audio*.mjs`, `cli/kit.mjs`, `cli/video.mjs`, `test/audio*.test.mjs`, own workshops. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:2` |
| **Integration & Pack** (Tests/Guard/Clip) | `antigravity` / `gemini-pro-orchestrator-neon` (`high`) | Sole owner of `pack.mjs`, `dist/inkpress/**`, full serial suite, cross-team tests (`profile-rw`, `video-cli`, `class-shell-l3`), Gate A/B, ledger. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:3` |
| **Hybrid Oversight** (`tools/studio-guard.mjs`) | 0-token CLI + `claude-haiku-5-5` (`xhigh`) | Enforces `APPROVED_BY_USER` sha256 lock, `check-scope`, `check-loop <=2`, `check-delegator`, `freshContext:true` rotation (`50/8` Delegator, `80/10` Orchs). Haiku wakes ONLY on guard failure or deadlock. |
| **Worker Specialists & Gates** | Unchanged strict routing | `claude-opus-5-5` `xhigh` (Creative Head/hard styles), `medium` (Drawing); `gemini-pro-orchestrator-neon` `high` (eng/audio/lint/docs); `gemini-4-hydrogen` `high` (Cold Test); `mid $committee` (major gates). |

**Mandate:** Every fix MUST **generalize** to Inkpress's engine, asset library, skill docs (`plugin-video/`), and linters. Never edit `dist/inkpress/` directly (only Integration runs `node tools/pack.mjs`). Never touch `viz-vid`, `viz-os`, or `~/.viz-os/learner.yaml`.

---

## 2. Locked Baseline Decisions (NEVER Regress)
- **Oil-Pastel Background:** Keep `paintPastelBg` (`engine/riso.js`) active on every frame (oil-pastel strokes around edges, calmer paper behind figure zones); never drop back to flat paper.
- **Math (`1B + C1-0`):** `Shantell Sans 600` digits/operators/brackets/`\mathrm` + `KaTeX_Math 400` italic `.mathnormal` (`:where()`), warm ink (`#3A2766` rose / `#F5EAD3` night), metric-bound KaTeX untouched, `#crayon-c1-0` SVG wax-crayon filter (allowlisted in light-palette filter gate, `--ink-glow` in Night).
- **Default Pen & Fill:** Soft 4B sketch/crayon pen (`exact: true` in `reg: true`, dashed sketch strokes) + `fill: 'crayon'` (`mis: 0` in `reg: true`, Night `C1` velvet cross-grain) across engine & `forms/`/`patterns/`. Legacy felt (`pen: 'felt'`) opt-in only.
- **Trap/Rejection (`4A`):** Opposer-hue `c2` crayon strike above readable `70%` digits + `c2` tag (`zOcclusion: 0`).
- **Camera (`5A+`):** Steady hand, deeper detail/tail pushes, optical subject centering, clean prop resizing, stationary plate frame (`A -> B -> A`).
- **L3+ Class Page (`6A+`):** Notebook texture, high layout variability, even spacing, zero aspect-ratio stretching (`16:9`), mobile `Expand figure >= 820 px`.
- **Composition:** Solo hero first-class; sequential `retire`/`replace`/`solo` (anti-collage); no identical full-plate box monotony; `wireframeTextBox: 0`.

---

## 3. Sprint 1 User-Locked Workshop Specs (Input to Sprint 2 Implementation)
1. **Team 1 — Story / Teaching / Logic (`docs/branch1/user-coauthored-scene-draft.md`):**
   - **Voice:** Warm, slightly wordy friend-over-coffee rhythm for a reluctant listener; **keep real technical terms** (*one-sided / two-sided, critical value, logits, entropy, Sensitivity, AUC*) and unpack each generously (*"what I mean by that is..."*).
   - **Divided Beats:** Split dense conceptual turns into calm breathing beats (`~3–5` lines each, `~1.5 s` inter-beat gaps, `[pause 0.5–0.7]` inline).
   - **"BINGO" Rule (Zero Unshown Mental Math):** Never leave viewer on a static table/card while stating causal/geometric/area claims; use active cuts, zooms, and back-and-forth switches (e.g. Table `1.771` ↔ `t(13)` Curve AUC shrinking to `90%` ↔ Table strike).
   - **Micro-Mechanism Cutaways (`e^x` ramp standard):** Never teleport Input → Output; cut/zoom into the engine doing the work.
   - **Formula-First Provenance + 4-Angle Transfer Intuition:** Symbolic/plain-words recipe first → operand-by-operand glow/fade provenance (gated by `learner.yaml` `knows`); hit Logical, Mathematical, Visual, Geometrical angles.
   - **Anti-Fade Enforcement:** Mandatory 5-move beat structure + embed all 3 cross-domain golden specimens (`t-basics`, `Softmax T`, `ROC/AUC`) into `plugin-video/TEACH-VIDEO.md` & `SKILL.md`; add `static-table-causal-claim`, `mechanism-cutaway-present`, `formula-provenance-missing`, `four-angle-coverage`, and Gate 6 "Zero-Imagination" watch audit to `cli/video-lint.mjs`.
2. **Team 2 — Visuals / Design (`docs/branch1/user-visuals-locked.md`):**
   - **Focus / Hero Number → `F4-C`:** `1.08×` scale anchored at baseline center (reserved room, zero sibling shift); dual print pass (top hue ink + second pass offset `(+10, +8) px` at `0.45`, `c4` multiply Rose / `cyan` screen Night); ragged partial-height wax band (`-0.07·H` to `+0.72·H`, `-1°`, `#crayon-c1-0`, `mis: 0`; Rose `#EE4C8B` op `0.55` multiply; Night `violet` group op `≈0.50`, unconfirmed — check contrast); siblings fade `0.38` Rose / `0.42` Night; crisp 4B pointer arrow; ZERO blur/pill/rounded box; wax-band height cap `<= 0.8·H`.
   - **Labels → `L3`:** Bare crayon type in its hue + at most one partial 4B underline or leader; `28 px` clear zone; ZERO fill/box/capsule/tape/swatch (retire capsule `S.tag` everywhere).
   - **Writing & Symbols → `S1`:** Space Mono 700 inside `#crayon-c1-0` for all prose/labels/units/numbers; Greek/math symbols (`μ, σ, x̄, s, …`) rendered as optically matched 1B KaTeX islands (`k = 1.12`, `+0.027 em` stem, shared baseline, `#crayon-c1-0`) — lint-ban Greek outside KaTeX. Watch small faded Space Mono (`<= 36 px` at `0.38`) legibility (lighten tooth for small sizes only if needed; never change font).
3. **Team 3 — Audio Cadence (`docs/branch1/user-audio-locked.md`, provisional until 1-min clip check):**
   - **`calm-tutor` Preset:** Kokoro `af_heart`, `rate: 0.92`, inline `[pause 0.7]` default (`0.60–0.80 s`), `leadSec: 0.30`, `holdSec: 1.20` (`1.50 s` inter-beat gap), `resultHoldSec: 1.60`, `predictHoldSec: 5.50`, `computeHoldSec: 6.50`.
   - **Bounds:** `adaptiveWpm` `{ min: 120, max: 162, target: 145, warnAbove: 165, failAbove: 175 }` (`minRate: 0.76, maxRate: 1.08, step: 0.04`). `calmPacing` lint: pass `[120, 162]`, warn outside, fail `< 110` or `> 175`; `estimateBeatMaxSec` defaults `lead: 0.30`, `post: 1.60`.

---

## 4. Sprint 2 Legacy Drain & User Gates (ACTIVE)
1. **Completed:** Team 1 (`plugin-video/`, `cli/video-lint.mjs`, anti-overfitting `22/22`) and Team 3 (`cli/audio*.mjs`, `cli/kit.mjs`, `cli/video.mjs`, `11/11` + `17/17`).
2. **Legacy Drain (No Rework):** Frozen legacy Delegator drains `inkpress-team2-sprint2b-v3-approved` -> Team 2 + Integration, and `inkpress-sprint2-integ-fix-v1` -> Integration, then settles.
3. **Integration Handoff:** Reconcile `engine/type.css` if touched -> Team 1 `plugin-video/` summary sync (if needed) -> `node tools/pack.mjs` + full serial suite (`--test-concurrency=1`) -> local git commit.
4. **User Gates:** **Gate A** (~45–60 s proof clip `t-basics` `s03.0a..s03.b`) -> **Gate B** (cold `gemini-4-hydrogen` `high` test on unseen topic). Branch 2 unlocks only after Branch 1 sign-off.
