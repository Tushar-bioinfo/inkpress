# State: Integration & Pack (`integration`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:3`
- **Owned Paths:** `dist/inkpress/**`, `tools/pack.mjs`, `tools/studio-guard.mjs`, `test/studio-guard.test.mjs`, `test/profile-rw.test.mjs`, `test/video-cli.test.mjs`, `test/class-shell-l3.test.mjs`, `docs/branch1/STUDIO-LEDGER.md`, `docs/branch1/STUDIO-STATE.json`, `docs/branch1/state/*.md`.
- **In-flight Legacy:** Draining `inkpress-sprint2-integ-fix-v1` + `inkpress-team2-sprint2b-v3-approved`. Do NOT redo.
- **Next After Drain:** Check `engine/type.css` conflict (coordinate Team 2 if touched), ask Team 1 for `plugin-video/` summary sync if needed, run `node tools/pack.mjs` + full serial test suite (`--test-concurrency=1`), create local checkpoint commit on `version-2`, report `<=120`-word readiness to Delegator for User Gate A + Gate B.
