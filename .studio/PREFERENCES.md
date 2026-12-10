# Fable Lecture — Studio MAX Preferences

## 1. Agent Hierarchy (Fable Lecture Branch)
- **Coordinator (Lean Orchestrator)**: Coordinates waves, dependencies, quota, and Visual Lead checkpoints; does not duplicate Thinking Team analysis.
- **Thinking Team (3 Independent Thinkers)**:
  - Lead Thinker: `claudeAgent/claude-fable-5-2` (`effort: high`) — research direction, pedagogy, creative design, strategic synthesis.
  - Co-Thinker: `antigravity/gemini-4-neon` (`thought_level: high`) — independent ideation, critique of Lead Thinker assumptions, alternative designs.
  - Engineering Thinker: `antigravity/gemini-4-neon` (`thought_level: high`) — architecture, bug/rendering root-cause audit, token/runtime optimization, testability.
  - Preserve meaningful disagreements between Fable and Neon rather than forcing false consensus.
- **Implementation Team (Phase 2+)**:
  - Engineering/Infra: `antigravity/gemini-pro-orchestrator-neon` (`thought_level: high`).
  - Complex Visual/HTML: `claudeAgent/claude-opus-5-5` (`effort: high`).
  - Lighter Defined Design/Impl: `claudeAgent/claude-opus-5-5` (`effort: medium`).
- **Cold-Test Panel (Phase 4)**: Fresh `claudeAgent/claude-opus-5-5@medium` and `antigravity/gemini-pro-orchestrator-neon@high` with zero privileged context.

## 2. Compute, Scope & Preservation
- **Branch & Preservation**: Branch `fable/lecture` off `fable/plugin` (`fable-v4`, `be7b63d`). Preserve `plugin-fable/` and `viz-os` intact while building and testing Fable Lecture.
- **Wave Caps**: Studio MAX (`maxWorkersPerWave: 3`, `maxReviewTier: 3`, unlimited sequential waves, `maxHeavyWorkers: 1`), paced by live T3 quota and RAM floor.
- **Disjoint Writes**: Parallel workers write only to disjoint paths (Phase 1 reports under `.studio/out/phase1/`); parallel code writers use `isolation: "worktree"`.

## 3. Quality, Verification & Visual Leadership
- **Visual Lead Gates**: Present Phase 1 findings before prototyping; Phase 2 shows 2–3 small (1–2 page) HTML prototypes before full build; cold tests decide final docs/architecture.
- **Evidence Over Speculation**: Root-cause bugs via real runs; never trim docs arbitrarily at the cost of output quality or creativity; use controlled ablation for doc changes.
- **Non-Waivable Human Gates**: Never auto-run `studio approve`, `north-star lock`, `roll-sprint`, or `git push`. Interactive Sentinel timers stay off by default.
