# Inkpress (`/ink` / `/ink-video`) Plugin Upgrade Program Charter

> **Status:** Active Program Charter · Repo: `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (branch `version-2`, base commit `f87b5fc`, `VERSION` `2.0.0`)

---

## 1. Mission & End-State Goal

Upgrade **Inkpress** (`/home/tusharsingh/Work/Project/v2-fabel/inkpress`, installed via `/home/tusharsingh/Tools/inkpress` -> `dist/inkpress` symlinked into `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`) so the user can simply invoke **`/ink-video`** and get **storytelling-grade, deeply pedagogical, visually rich Riso educational videos (+ synced L3+ interactive `InkClassShell`)** at the **lowest sensible token/render cost** with **strict guardrails and reliable multi-agent / single-agent execution**.

### Primary User Priorities
- **Better videos, visuals, and storytelling design** — detailed, calm, context-first teaching (NOT AI slop).
- **Zero wasted tokens** on random testing, redundant image opens, source digging, or unbounded fix loops.
- **Strict adherence to roles, rules, context-window discipline, and prompt-cache stability** across long tasks.
- **Escalate taste / style / UX choices** to the user via the Delegator; solve **engineering optimization** autonomously to reach the optimal balance between cost and quality.

---

## 2. Verified Source Context & File Map

### Primary Case Study (Branch 1 Core Input — Verified on Disk)
- [`/home/tusharsingh/Work/Project/v2-fabel/inkpress/HANDOFF-CASE-STUDY.md`](/home/tusharsingh/Work/Project/v2-fabel/inkpress/HANDOFF-CASE-STUDY.md) (187 lines; PHC 6756 Module 3.1 `t`-basics V1→V2→V3 case study):
  - **8 Root Problems:**
    1. Rushed pacing (`155–175 WPM`), 14-word `say` cap, no inline `[pause Xs]` or phrase cue timestamps.
    2. Prerequisites assumed instead of taught from scratch (`profile.mjs` read-only, 5 hardcoded topics).
    3. Cold context-free intros & no declarative "glow X, fade siblings" attention sync.
    4. Architectural split-brain — camera cuts (`dive`/`focus`/`rise`) and `Ink.cue`/`Ink.fx` coupled to tensor-only `Ink.lesson` specs so non-tensor topics fell back to raw `viz-vid` scenes without V5 `focusMark`/camera.
    5. Tiny figures vs text & wasted stage space (`heroCentre` counts wide text as hero; mobile `InkClassShell` shrinks labels).
    6. Stark black default Computer Modern KaTeX clashing with warm Riso aesthetic.
    7. Imprecise symbol naming ("of individuals" vs "of the sample mean"), say-it/show-it breaks, silent linter blind spots (ghost chips, z-order occlusion, night palette collisions, phonetic caption leaks).
    8. Missing single-source pipeline emitting both MP4 and full L3+ `InkClassShell` (3-way maintenance drift).
  - **3 Missing Pillars to Absorb:**
    - **Pillar A (from `/class`):** R/W `~/.viz-os/learner.yaml` & full `series.json` memory, open-domain prerequisite extraction, canonical `home` dataset + `toy.mjs -> numbers.json` provenance, `openLoops` + `reachBack`.
    - **Pillar B (from `/video`):** 3 shapes (`build-by-hand`, `follow-the-data`, `ground-up`) × 5 story styles (`trace-one`, `break-first`, `side-by-side`, `zoom`, `build-and-break`), `SPINE.md`, `<= 3` new ideas/ep, calm pacing (`~115–135 WPM` Kokoro `af_heart @ 0.88`), inline `[pause Xs]`, Stop 1 / Stop 2 checkpoints, Gate 6 teaching audit.
    - **Pillar C (from `$proff-viz` L3 / L3+):** 9-section L3+ spine, formula origin, qualified "of what" symbol naming, errata reconciliation, progressive-disclosure deep folds inside `InkClassShell`.
  - **Prioritized Backlog:**
    - **P0:** General Scene/Storyboard Stage Runtime + Camera Rig + V5 `focusMark` sequential glow/fade; Warm Typography/KaTeX from `v3-type.css`; Audio pacing/`calm-tutor` preset/`[pause Xs]`/`cueTimes`/clean VTT; Decoupled deep narration + qualified symbol naming.
    - **P1:** Unified R/W Learner & Series Memory; Single-Source Teaching Package → MP4 + L3+ `InkClassShell` + mobile expand; Context-First Narrative Shapes/Styles & Stop 1/2.
    - **P2:** Semantic & Visual Linter Upgrades (figure-vs-text dominance, ghost chips, z-order occlusion, night palette delta-E, mandatory fresh-eyes teaching audit gate).
  - **Acceptance Test:** Re-run `PHC 6756 Module 3.1 (t-basics)` natively through `/ink-video` with zero custom workarounds, satisfying all 6 acceptance criteria in `HANDOFF-CASE-STUDY.md §5`.

### Verified V3 Workaround Blueprints (Read-Only Reference)
- [`/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/v4/v3-type.css`](/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/v4/v3-type.css) — warm plum `#3A2766` + `Shantell Sans 600` KaTeX overrides preserving metric-bound `KaTeX_Main`/`KaTeX_Size1..4`.
- [`/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/narrate-kokoro.mjs`](/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/narrate-kokoro.mjs) — `[pause Xs]` silence splicing + `sayPlain` clean captions.
- [`/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/SPINE.md`](/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/SPINE.md), `L3-GUIDE.md`, `DESIGN-BLUEPRINT-V3.md`.
- [`/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v2/ep-t-demo/REVIEW-V2.md`](/home/tusharsingh/Work/Project/viz-vid/videos/pa1-mod3-1-v2/ep-t-demo/REVIEW-V2.md) — 21 visual/pedagogical defects linters missed.

### Reference Source Skills (READ-ONLY — Do NOT Modify `viz-vid` or `viz-os`)
- **`/video` (`viz-vid`):** `/home/tusharsingh/Work/Project/viz-vid/skills/video/` (`SKILL.md`, `teach.md`, `voice.md`, `styles.md`, `storyboard.md`, `memory.md`, `team.md`, `shapes/*`, `briefs/*`)
- **`/class` (`viz-os`):** `/home/tusharsingh/.gemini/config/plugins/viz-os/skills/class/` (`SKILL.md`, `lesson.md`, `scripts/memory.py`) & `/home/tusharsingh/.viz-os/learner.yaml`
- **`$proff-viz`:** `/home/tusharsingh/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/config/skills/proff-viz/` (`SKILL.md`, `levels/L3.md`)

### Missing Handoff Notice (IMPORTANT for Branch 2)
- `/home/tusharsingh/Work/Project/viz-vid/docs/handoff-token-render-fixes.md` **was NOT found on disk** (checked `viz-vid` main, all branches, worktrees, git refs, and scratch folders).
- **Verified `viz-vid` Token & Render Optimization Docs Supplied Instead:**
  - [`/home/tusharsingh/Work/Project/viz-vid/research/pipeline-optimization-report.md`](/home/tusharsingh/Work/Project/viz-vid/research/pipeline-optimization-report.md) — 3.59×–3.93× render speedup via opt-in static-frame reuse with 0-diff pixel parity, Chrome 158 startup/process-group SIGTERM/`sun_path` fixes, Part 2 ranked roadmap (redundant H.264 decodes, double AAC encode, warm Chrome batching for check+contact-sheet, bounded TTS concurrency, bundle pruning).
  - [`/home/tusharsingh/Work/Project/viz-vid/docs/inefficiencies.md`](/home/tusharsingh/Work/Project/viz-vid/docs/inefficiencies.md) — B16 cost model = calls × context; progressive-disclosure packs like `scene-pack.mjs`; compact 1-line checker diagnostics; 1 contact sheet per round; cap check loops at `<= 3`; batch shell rounds; never re-open identical PNGs.
  - [`/home/tusharsingh/Work/Project/viz-vid/docs/pitfalls.md`](/home/tusharsingh/Work/Project/viz-vid/docs/pitfalls.md) — 10 repeat pitfalls & mechanical stop rules.
  - [`/home/tusharsingh/Work/Project/viz-vid/research/out/B16-report.md`](/home/tusharsingh/Work/Project/viz-vid/research/out/B16-report.md) — scene-worker token cost cut `$2.35 -> $1.10`.
  - [`/home/tusharsingh/Work/Project/viz-vid/AGENTS.md`](/home/tusharsingh/Work/Project/viz-vid/AGENTS.md) — golden rules, quality-first cost-visible, hats.
- **Rule for Branch 2:** Before Branch 2 enters its active phase, check with the user (via Delegator) whether `handoff-token-render-fixes.md` has been added/relocated so any additional findings are ingested alongside the verified docs above.

### Current Inkpress Key Paths (`/home/tusharsingh/Work/Project/v2-fabel/inkpress`)
- **Skills sources:** `plugin/SKILL.md`, `plugin-motion/SKILL.md`, `plugin-lesson/SKILL.md`, `plugin-audio/SKILL.md`, `plugin-lesson/TEACH.md` (plus new `plugin-video/` or `/ink-video` skill + separate solo vs multi-agent instruction docs decided in Branch 1/2)
- **Engine:** `engine/ink.js`, `engine/lesson.js`, `engine/cue.js`, `engine/riso.js`, `engine/fx.js`, `engine/class-shell.js`, `engine/class-shell.css`, `engine/tokens.js`, `engine/vendor/fonts.css`
- **CLI & Tools:** `cli/main.mjs`, `cli/lesson.mjs`, `cli/lesson-lint.mjs`, `cli/audio.mjs`, `cli/audio-engines.mjs`, `cli/audio-text.mjs`, `cli/audio-sfx.mjs`, `cli/profile.mjs`, `cli/series.mjs`, `cli/catalog.mjs`, `cli/build.mjs`, `tools/lint.mjs`, `tools/render.mjs`, `tools/chrome.mjs`, `tools/pack.mjs`
- **Tests:** `test/*.test.mjs` (25 test files; run with `node test/<name>.test.mjs` or `node --test test/<name>.test.mjs`)
- **Packaging:** `node tools/pack.mjs` writes `dist/inkpress/` (which `/home/tusharsingh/Tools/inkpress` symlinks to). Do NOT edit `dist/inkpress/` directly; always edit sources and repack via `node tools/pack.mjs`.

---

## 3. Organization, Hierarchy & Exact Model Routing (Strict — NEVER Substitute Models)

Every orchestrator/delegator is **explicitly authorized** to spawn subagents via T3 `delegate_task` (calling `orchestrator_capabilities` once per thread before its first `delegate_task`; if native T3 tools are absent, use the `ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call delegate_task '...'` fallback).

- **Failure Rule:** If a model/provider returns an error or model mismatch, report verbatim and escalate — NEVER silently swap models.
- **No Polling Rule:** For async `delegate_task`, follow its `next` instruction; never poll (`task_status`, `sleep`, watchers).

| Role | Model | Exact Dispatch Target | Responsibilities |
|---|---|---|---|
| **Delegator** | **Neon High** | `antigravity` / `gemini-4-neon` / `options: {"thought_level": "high"}` | Single communicator between the 2 Main Orchestrators and the User. Starts Branch 1; gates Branch 2 until Branch 1 is complete & signed off; escalates taste/style decisions to the User; enforces anti-waste and role discipline. Never writes production code itself. |
| **Branch 1 & Branch 2 Main Orchestrators (2 workers)** | **Neon High** | `antigravity` / `gemini-4-neon` / `options: {"thought_level": "high"}` | Own their branch end-to-end; manage their own specialist sub-teams (thinking, creative, implementation, advisor, `mid $committee` review); report milestones, committee verdicts, and taste/style questions to the Delegator. |
| **Thinking / Planning / Research** | **Neon High** | `antigravity` / `gemini-4-neon` / `options: {"thought_level": "high"}` | Online research, architecture design, specs, decomposition, guardrails/context-engineering design. |
| **Design / Creative** | **Opus 5.5** | `claudeAgent` / `claude-opus-5-5` / `options: {"effort": "high"}` (`"xhigh"` for flagship visual/storytelling exploration) | Visual aesthetics, Riso craft, typography, camera choreography, storytelling feel, fresh-eyes visual taste critique. |
| **Implementation** | **Neon Orchestrator Medium** | `antigravity` / `gemini-pro-orchestrator-neon` / `options: {"thought_level": "medium"}` | Bounded, well-specified implementation tasks (engine, CLI, linters, tests, packing). Strictly disjoint file ownership when parallel (or `isolation: "worktree"` via `delegate_task`; NEVER create git worktrees manually in shell). |
| **Advisor (Escalation Only)** | **Fable High** | `claudeAgent` / `claude-fable-5-2` / `options: {"effort": "high"}` | Used ONLY by main thinkers when genuinely stuck on a hard architectural, pedagogical, or design trade-off. |
| **Reviews** | **Mid `$committee`** | `python3 ~/.gemini/config/skills/orchestrate/scripts/route.py committee mid --workspace /home/tusharsingh/Work/Project/v2-fabel/inkpress --briefs-dir /tmp/committee/<run-id> --question "..." --inputs ...` (`Claude Opus 5.5 xhigh` 33% + `Gemini 4 Neon high` 33% + `GPT-6.2 Sol xhigh` 33%) | Independent 3-lab review at every major design freeze, Branch 1 completion gate, and Branch 2 completion gate. Synthesize evidence-first; verify concrete defects against files/commands before applying weights. |

---

## 4. Phased Execution Loop

### BRANCH 1 — Design, Storytelling Pedagogy & `/ink-video` Engine/Style Upgrade (ACTIVE IMMEDIATELY)
- **Phase 1A (Research + Design Spec — BEFORE mass coding):**
  1. *Online Research (`Neon High`):* Research best practices for detailed, storytelling-driven educational videos (e.g., 3Blue1Brown, Kurzgesagt, Veritasium, Mayer's Cognitive Theory of Multimedia Learning — signaling, segmenting, weeding, spatial/temporal contiguity, curiosity gaps, visual pacing & camera motion) to define concrete anti-AI-slop storytelling principles.
  2. *Architecture & Spec (`Neon High`, consulting `Fable High` only if needed):* Synthesize `HANDOFF-CASE-STUDY.md` (Problems 1–8, Pillars A/B/C, P0–P2), `/video`, `/class`, `$proff-viz` L3+, and V3 blueprints onto Inkpress's V4–V5 engine. Define the `/ink-video` entry point and single-source package contract (1 source → narrated MP4 + L3+ `InkClassShell`).
  3. *Creative Direction & Visual Prototypes (`Opus 5.5`):* Design the warm typography/KaTeX layer, sequential glow/fade choreography, cinematic camera rig moves, full-plate visual proportions, and storytelling visual rhythm. Produce crisp taste/style choices (2–3 concrete options where user taste matters).
  4. *Design Review (`mid $committee`):* Audit the Branch 1 Master Design Spec before implementation begins.
  5. **User Taste/Style Checkpoint (Delegator → User):** Present the committee-vetted Branch 1 plan + numbered taste/style decisions for user choice before heavy implementation.
- **Phase 1B (Bounded Implementation via `Neon Orchestrator Medium` waves):**
  - Implement approved P0 → P1 → P2 upgrades in clean non-overlapping file waves (Stage/Camera/Focus runtime, Typography/KaTeX theme, Audio `[pause Xs]` + `calm-tutor` + `cueTimes` + clean VTT, Decoupled narration & qualified naming, R/W `learner.yaml` & `series.json` memory, Single-Source MP4 + L3+ `InkClassShell`, Semantic Linter checks, `/ink-video` skill wiring).
- **Phase 1C (Verification & Branch 1 Gate):**
  - Run targeted tests + `Opus 5.5` fresh-eyes visual review + acceptance test (`PHC 6756 Module 3.1 t-basics` natively through `/ink-video`) + **`mid $committee`** Branch 1 completion review → report to Delegator → User sign-off.

### BRANCH 2 — Efficiency, Guardrails, Context-Window Engineering & Solo vs Multi-Agent Plugin Instructions (GATED — ACTIVATES ONLY AFTER BRANCH 1 COMPLETES)
- Do NOT launch Branch 2 writers while Branch 1 is active (prevents stale optimizations and merge conflicts).
- Before activating Branch 2, Delegator confirms whether `/home/tusharsingh/Work/Project/viz-vid/docs/handoff-token-render-fixes.md` is now available.
- **Phase 2A (Audit & Optimization Spec via `Neon High` + `mid $committee`):**
  1. Audit Branch 1's finished `/ink-video` pipeline for token cost (calls × context), cache stability, render time, Chrome reliability, and failure modes.
  2. Port/adapt verified `viz-vid` wins: static-frame reuse with strict 0-diff pixel parity, Chrome 158 startup + process-group SIGTERM/`sun_path` hardening, warm Chrome batching for check + contact-sheet, redundant encode/decode elimination, bounded TTS concurrency, content-hash caching.
  3. Design **hard mechanical guardrails & context-window management**: progressive-disclosure packs (so agents read only what their current step needs), 1-line actionable lint diagnostics (element + box + gap + fix so workers never dig engine source), hard loop caps (`<= 2–3` check rounds, zero random test runs, never re-open identical PNGs, batch shell steps), prompt-cache-friendly static prefix ordering, and checkpoint/compaction handoffs for long video jobs.
  4. Design **separate plugin instruction files for Single-Agent vs Multi-Agent jobs** packed into Inkpress (e.g., `SOLO.md` vs `MULTI-AGENT.md` referenced cleanly from `SKILL.md` without bloating default single-agent startup context) covering: role boundaries & anti-drift rules, pitfall guards, context & cache hygiene, disciplined tool-calling strategy, and organized review protocols for every situation.
- **Phase 2B (Bounded Implementation via `Neon Orchestrator Medium` waves):**
  - Implement render/pipeline optimizations, progressive-disclosure CLI helpers, linter ergonomics, and solo vs multi-agent plugin instruction files; repack `dist/inkpress` via `node tools/pack.mjs`.
- **Phase 2C (Cold-Run Cost/Quality Benchmark & Final `mid $committee` Gate):**
  - Benchmark cold single-agent AND multi-agent `/ink-video` runs (tracking calls, context/cache tokens, render time, and visual/pedagogical quality against Branch 1 baseline — zero quality regression allowed), run final **`mid $committee`** review, and report final readiness to Delegator → User.

---

## 5. Non-Negotiable Operational Rules (For ALL Agents in This Program)

1. **No random testing or blind loops:** Every command/test must have a concrete verification goal; cap fix-check rounds at 2–3 before escalating.
2. **Preserve prompt caches & lean context:** Pass file paths + targeted line ranges instead of pasting large documents; batch independent tool calls; trim noisy shell output (`| tail -25` where safe); never re-read unchanged files or identical images.
3. **One writer per file:** Never assign overlapping write scopes to parallel workers.
4. **Checks decide "done":** A worker's claim of passing is not verification; orchestrators verify diffs/outputs and visual artifacts before passing a gate.
5. **Repo hygiene:** Work only inside `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (on branch `version-2`). Do NOT push to remote, do NOT modify `viz-vid` or `viz-os`, and do NOT edit `dist/inkpress/` by hand (always use `node tools/pack.mjs`).
