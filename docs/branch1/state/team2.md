# State: Team 2 — Visuals / Engine / Visual Lint (`team2`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:1`
- **Approved Spec:** `docs/branch1/user-visuals-locked.md` (SHA-256 locked).
- **Owned Paths:** `engine/**`, `forms/**`, `patterns/**`, `tools/lint.mjs`, `DESIGN.md`, `ENGINE.md`, `test/v*-*.test.mjs`, `test/video-stage.test.mjs`, `test/tools.test.mjs`, `test/story.test.mjs`, `test/forms*.test.mjs`, `test/patterns.test.mjs`, `docs/branch1/state/team2.md`.
- **Policy:** Delegate-First / No Self-Editing outside `docs/branch1/state/team2.md`; compute directive `INKPRESS_MAX_BROWSERS=3` (burst `4` when `MemAvailable >= 4.5 GiB`) + `--test-concurrency=3..4` / pure-Node `6`.
- **Completed Legacy Pass-On (`inkpress-team2-sprint2b-v3-approved`):**
  - 12 Team 2-owned files updated; v3 rules + §4 Greek bold-italic (`KaTeX_Math 700 italic` + `0.34em` comma spacing) verified (`65/65` serial tests, Opus 5.5 16-frame Rose/Night PASS at `/tmp/inkpress-v3-verify/verify-report.json`).
- **Completed Sprint 2 Regression Fix (`team2-fix-matrix-heat-textbackdrop-r1`):**
  - Fixed `matrix-heat` `textBackdrop` false positive generally via allowlisted `DATA_OBJECT_CRAYON_ROLES` (`data-cell`, `cell-highlight`, `row-highlight`, `col-highlight`, `swatch`) in `engine/ink.js`, tagged real drawn data cells/highlights/swatches in `forms/matrix.js`, `forms/table.js`, `engine/tiles-core.js`, documented in `tools/lint.mjs` & `ENGINE.md`, and added Test 8 (positive Rose/Night + negative decorative/unapproved-role controls) in `test/v6-visuals-locked.test.mjs`.
  - Verified: `bin/ink build examples/matrix-heat.json --format still --out /tmp/ink-mh-check` (`OK`, `0` `textBackdrop` errors, `16/16` numbers), `test/v6-visuals-locked.test.mjs` + `test/v4-engine.test.mjs` + `test/forms1.test.mjs` (`24/24`, `forms1 64/64`), `test/forms2.test.mjs` (`61/61`).
- **Status:** Fix verified and handed back to Integration & Pack Orchestrator for re-pack and `test/cli.test.mjs` verification.
