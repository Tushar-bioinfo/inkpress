# Inkpress `/ink-video` Studio Context Ledger (Single Source of Truth)

> **Purpose:** Compact living ledger (`<= 120` lines) keeping all 5 Studio v2 threads aligned across `freshContext: true` rotations. State registry: `docs/branch1/STUDIO-STATE.json`.
> **Repo:** `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (branch `version-2`) · **Branch 2:** GATED until Branch 1 user sign-off.

---

## 1. Studio v2 Organization, Delegate-First, Rule #3 & Parallel Compute
| Role / Thread | Model / Target | Responsibility & Thread ID |
|---|---|---|
| **Delegator v2** (Pure Router) | `antigravity` / `gemini-4-neon` (`high`) | User ↔ Orchestrators only (`<=120`-word receipts). Zero shell/code/PNG/edits/`delegate_task`/workshops. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-delegator:0` |
| **Team 1 Orchestrator** (Story/Docs/Lint) | `antigravity` / `gemini-4-neon` (`high`) | Owns `plugin/**`, `plugin-lesson/**`, `plugin-motion/**`, `plugin-video/**`, `lesson/README.md`, `cli/video-lint.mjs`, `test/*lint*.test.mjs`, workshops. **Delegate-first.** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:0` |
| **Team 2 Orchestrator** (Visuals/Engine) | `antigravity` / `gemini-4-neon` (`high`) | Owns `engine/**`, `forms/**`, `patterns/**`, `tools/lint.mjs`, `DESIGN.md`, `ENGINE.md`, visual tests, workshops. **Delegate-first.** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:1` |
| **Team 3 Orchestrator** (Audio/CLI) | `antigravity` / `gemini-4-neon` (`high`) | Owns `plugin-audio/**`, `cli/audio*.mjs`, `cli/kit.mjs`, `cli/video.mjs`, `test/audio*.test.mjs`, workshops. **Delegate-first.** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:2` |
| **Integration & Pack** (Tests/Guard/Clip) | `antigravity` / `gemini-pro-orchestrator-neon` (`high`) | Sole owner of `pack.mjs`, `dist/inkpress/**`, test sweeps, cross-team tests (`profile-rw`, `video-cli`, `class-shell-l3`, `studio-guard`), Gate A/B, ledger. `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:3` |
| **Hybrid Oversight** (`tools/studio-guard.mjs`) | 0-token CLI + `claude-haiku-5-5` (`xhigh`) | Enforces `APPROVED_BY_USER` sha256, `check-scope`, `check-loop <=2`, `check-delegator`, `check-orchestrator`, `freshContext:true` rotation (`50/8` Del, `80/10` Orchs). |

- **Delegate-First (Teams 1–3):** Teams 1–3 Orchestrators NEVER directly edit source/docs/tests (ONLY `docs/branch1/state/teamN.md` + `studio-guard.mjs` checks); all edits & test runs execute via `delegate_task` workers.
- **Worker Model Routing (Strict — NEVER Swap Models):**
  - `claudeAgent/claude-opus-5-5` `xhigh` (Creative Head / hard visual or story styles / repeated rejections), `high`/`medium` (drawing specimens, layout prototypes, creative workshops)
  - `antigravity/gemini-pro-orchestrator-neon` `high`/`medium` (engine plumbing, CLI, audio, linters, skill docs, tests)
  - `antigravity/gemini-4-neon` `high` (research / architecture when delegated) · `claudeAgent/claude-fable-5-2` `high` (escalation advisor only when stuck)
  - `antigravity/gemini-4-hydrogen` `high` (Gate B cold test) · `claudeAgent/claude-haiku-5-5` `xhigh` (exception-only auditor) · `mid $committee` (major gates)
- **Direct-to-User Delivery (Rule #3 — All 4 Orchestrators):** Teams 1–3 (`create_threads` for workshops/short probes) and Integration (`create_threads` for Gate A proof clip/demos) open user-visible top-level threads directly passing **their OWN `threadId`** as return address (NEVER Delegator's). Delegator v2 gets ONLY a `<=120`-word summary receipt + link + artifact path.
- **VM Parallel Compute Policy (`computeBudget`):** `6` vCPUs, `11 GiB` RAM; keep **`>= 2 GiB` RAM free** (`MemAvailable >= 2048 MB`). Pure-Node tests run `node --test --test-concurrency=6`; Chromium tests/renders override `tools/chrome.mjs` default (`1`) with `INKPRESS_MAX_BROWSERS=3` (burst `4` when `MemAvailable >= 4.5 GiB`) + `--test-concurrency=3` (`4` burst) and `3–4` parallel render workers. Coordinate Team 3 `cli/video.mjs:renderFramesAndMux` parallel frame capture before Gate A/B.
- **Standing Plugin Optimal-Writing Standard (ALL plugin files, old & new):** Every plugin skill, doc, spec, and prompt MUST be single-source, tight, and generalizing — always update by replacing/tightening in place (NEVER pile new instructions onto stale fluff or hardcode single-topic transcripts/engine internals) with **zero quality/signal loss**.
- **Mandate:** Every fix MUST generalize to engine, asset library, `plugin-video/`, and linters. Never edit `dist/inkpress/` directly; never touch `viz-vid`, `viz-os`, or `~/.viz-os/learner.yaml`.

---

## 2. Locked Baseline Decisions (NEVER Regress)
- **Oil-Pastel & Nothing Behind Text (v3):** `paintPastelBg` (`engine/riso.js`) at `pi = 0.42`, NO calm band (`figs: []`), original plate frame redrawn in `pen: "crayon"`, invisible `S.plotBox` (real objects like `S.table`/cards/blocks/beam stay), Night large non-wash solid crayon fills `0.5×`/`0.72` op (`0.43` card/plate shadows).
- **Math (`1B + C1-0` + `S1`):** `Shantell Sans 600` digits/operators/brackets/`\mathrm` + `KaTeX_Math 400` italic `.mathnormal` + `KaTeX_Math 700` italic `.boldsymbol` (`0.34em` comma spacing), warm ink (`#3A2766` rose / `#F5EAD3` night), `#crayon-c1-0` SVG wax-crayon filter (`#crayon-c1-sm` for small/faded text; `--ink-glow` in Night).
- **Default Pen & Fill:** Soft 4B sketch/crayon pen (`exact: true` in `reg: true`, dashed sketch paths) + `fill: 'crayon'` (`mis: 0` in `reg: true`, Night `C1` velvet cross-grain) across engine & `forms/`/`patterns/`. Legacy felt (`pen: 'felt'`) opt-in only.
- **Trap/Rejection (`4A`) & Camera (`5A+`):** Opposer-hue `c2` crayon strike above readable `70%` digits + bare `L3` `c2` tag (`zOcclusion: 0`); steady hand, deeper detail/tail pushes, optical centering, stationary plate frame (`A -> B -> A`).
- **L3+ Class (`6A+`) & Composition:** Notebook texture, varied layouts, zero `16:9` stretching, mobile `Expand >= 820 px`; solo hero first-class, sequential `retire`/`replace`/`solo`, `wireframeTextBox: 0`.

---

## 3. Sprint 1 User-Locked Workshop Specs (Input to Sprint 2 Implementation)
1. **Team 1 — Story / Teaching / Logic (`docs/branch1/user-coauthored-scene-draft.md`):** Warm, slightly wordy friend-over-coffee rhythm keeping real technical terms unpacked generously; calm divided beats (`30–65` words, `1.50 s` inter-beat gaps, `[pause 0.7]`); **BINGO Rule** (zero unshown mental math — active back-and-forth proof); **Micro-Mechanism Cutaways** (`e^x` ramp standard); **Formula-First Provenance + 4-Angle Transfer**; mandatory 5-move beat structure + 3 golden specimens in `plugin-video/`; `static-table-causal-claim`, `mechanism-cutaway-present`, `formula-provenance-missing`, `four-angle-coverage`, Gate 6 `zeroImagination`.
2. **Team 2 — Visuals / Design (`docs/branch1/user-visuals-locked.md`):** **Theme-Keyed Focus (`live: 1`, scale `1.0`, F4-C & `heroPatch` retired)** — Rose flipped duotone (`mathInk`/`c3`/`#8A1948` multiply, zero glow/blur, Rose-only `duotone` option, siblings `0.38`), Night `N3b` hero (`#303078` navy band `<=0.8·H` + `#5059C8` shadow, `G4`/`G2`/`G3` glow, siblings `0.42`), in-memory `paperBgCache`; **`L3`** (bare `#crayon-c1-0` hue type + partial 4B underline/leader, `28 px` clear zone, zero capsule `S.tag`); **`S1`** (`Space Mono 700` `#crayon-c1-0`, Greek via `Ink.splitSymbolIslands` `KaTeX_Math 700 italic` `k=1.12`, `#crayon-c1-sm` small tooth); v3/Sprint 3 lint gates (`textBackdrop` + `DATA_OBJECT_CRAYON_ROLES`, `greekFallback`, `nightFillStrength`, `focusMaxScale: 1.0`, Rose-only `focusNoBlur`, `focusNoContainer`, `waxBandHeight`, `labelContainer`, `nightBandContrast`).
3. **Team 3 — Audio Cadence (`docs/branch1/user-audio-locked.md`, provisional until Gate A clip):** `calm-tutor` Kokoro `af_heart`, `rate: 0.92`, `[pause 0.7]`, `leadSec: 0.30`, `holdSec: 1.20` (`1.50 s` gap), `resultHoldSec: 1.60`, `predictHoldSec: 5.50`, `computeHoldSec: 6.50`, adaptive `[120, 162]` WPM (`target: 145`).

---

## 4. Gate A APPROVED · Gate B FAIL -> Sprint 3 Remediation (ACTIVE — Branch 2 GATED)
1. **User Verdict (`integ-gate-a-user-review-v1:0`):** **Gate A (`t-basics`) APPROVED ("loved it")**; **Gate B (cold Hydrogen) FAIL** -> Branch 1 NOT signed off, **Branch 2 stays GATED**.
2. **6 User-Mandated Fixes (Generalize to Engine, Skills & Ops):**
   - **Motion (Team 2 + Team 1):** Cold Hydrogen guessed nonexistent `ctx.t`/`pState.prog` props -> static snapshots. Diagnose & bake easy first-class motion primitives into `engine/` (rolling/bouncing/path-follow/morph + explicit `ctx` beat/clause time contract) and expose cleanly in `plugin-video/`/`plugin-motion/`.
   - **Pacing (Team 1 + Team 3):** Formula beat rushed (`updateFormula` -> `stepCutaway` -> `valleyBalanced` crammed in 1 beat) & skipped frames. Audit beat-dwell rules + `cli/video.mjs` frame/dedup timing.
   - **Focus Glow Workshop (Team 2, Direct-to-User Rule #3):** `F4-C` expansion looked bad; user prefers **glow**. Team 2 visual worker MUST iterate glow variants across asset types **directly with user** via `create_threads` (return to Team 2) before locking.
   - **Zero-Bloat Skills (Team 1/2/3):** Prune redundancies in place — never stack new rules onto old instructions.
   - **Ops (`cloud-render`, Team 3 + Integration):** Wire `cloud-render` (`window.LL` stage shim / Cloud Run Jobs) for fast multi-topic renders; keep direct worker↔user visual review loop.
   - **Re-Gate B (Integration):** Cold-test **Hydrogen `high`** vs **Opus 5.5 `high`** across multiple ~1-min unseen topics/transitions.
