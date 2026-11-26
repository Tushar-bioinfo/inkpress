# State: Team 2 — Visuals / Engine / Visual Lint (`team2`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:1`
- **Approved Spec:** `docs/branch1/user-visuals-locked.md` (SHA-256 locked; Focus Glow update in direct-to-user workshop).
- **Owned Paths:** `engine/**`, `forms/**`, `patterns/**`, `tools/lint.mjs`, `DESIGN.md`, `ENGINE.md`, `test/v*-*.test.mjs`, `test/video-stage.test.mjs`, `test/tools.test.mjs`, `test/story.test.mjs`, `test/forms*.test.mjs`, `test/patterns.test.mjs`, `docs/branch1/state/team2.md`.
- **Standing Rules:** Delegate-First / No Self-Editing outside `state/team2.md`; VM compute (`INKPRESS_MAX_BROWSERS=3` / burst `4`, `--test-concurrency=3..4` Chromium, `6` pure-Node, `>=2 GiB` free RAM); single-source crisp docs (replace in place, zero signal loss).
- **Completed (Sprint 2):**
  - `inkpress-team2-sprint2b-v3-approved`, `team2-fix-matrix-heat-textbackdrop-r1`, `team2-plugin-docs-audit-r1` (`29be369`).
- **Completed (Sprint 3 — Track B: Motion Primitives & Time Contract):**
  - `team2-sprint3-motion-primitives-v1` (`antigravity/gemini-pro-orchestrator-neon` `high`):
    - `engine/video-stage.js`: Explicit `ctx` (`t`, `beatT`, `beatDur`, `beatP`, `speechP`, `clause`, `clauseIdx`, `clauseT`, `clauseDur`, `clauseP`, `sub`, `subSpeech`, `motion`) & `pState` (`t`, `age`, `prog`, `enteredAt`, `nextRetireAt`, mirrored beat/clause fields).
    - `engine/fx.js`: Pure `Ink.motion` (`subSpan`, `tweenValue`, `followCurve`, `stepPath`, `drawStepPath`, `drawRollAlong`, `morphPts`) + `Ink.fx` (`stepPath`, `bouncePath`, `rollAlong`, `morphShape`).
    - Zero-bloat docs: `ENGINE.md` `19,757 -> 19,652 B` (`-105 B`), `DESIGN.md` `29,316 -> 29,397 B` (`+81 B`), combined **`-24 B`**.
    - Verified: `40/40` pure-Node (`video-stage`, `v7-motion-primitives`, `v4-engine`, `v3-engine-guardrails`) + `17/17` `tools.test.mjs` (`0` failures); `SCOPE_OK` (`6/6`). Synced verbatim to Team 1.
- **Active (Sprint 3 — Track A: Direct-to-User Focus Glow Workshop, Rule #3):**
  - `thread:mcp:01321e60-0977-470c-8514-0f76fa05f423:team2-sprint3-focus-glow-workshop-v1:0` (`claudeAgent/claude-opus-5-5` `xhigh`, returns to Team 2). Iterating 4 non-expanding glow options across 5 asset types on Rose & Night in `/tmp/inkpress-sprint3-glow/`.
- **Next:** Await user Focus Glow sign-off in workshop -> stamp `docs/branch1/user-visuals-locked.md` -> delegate engine/lint/doc landing -> sync Team 1 + Integration.
