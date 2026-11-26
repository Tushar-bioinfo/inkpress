# State: Integration & Pack (`integration`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:3`
- **Owned Paths:** `dist/inkpress/**`, `tools/pack.mjs`, `tools/studio-guard.mjs`, `test/studio-guard.test.mjs`, `test/profile-rw.test.mjs`, `test/video-cli.test.mjs`, `test/class-shell-l3.test.mjs`, `docs/branch1/STUDIO-LEDGER.md`, `docs/branch1/STUDIO-STATE.json`, `docs/branch1/state/*.md`.
- **Completed:**
  - Legacy drain complete (`integ-fix` + `team2-v3`, zero `engine/type.css` conflict); `legacyInFlight: []`.
  - Team 1 synced `plugin-video/` (`22/22`); Team 2 fixed `matrix-heat` `textBackdrop` via `DATA_OBJECT_CRAYON_ROLES` (`SCOPE_OK`).
  - `node tools/pack.mjs` clean (`282` files, `5.5 MB`, 5 skills); all **38/38** test files green (`0` failures; post-fix targeted `50/50`).
  - Studio v2 governance upgrade: `check-orchestrator` (`team1`/`team2`/`team3`) + `auditSincePosition`, Rule #3 direct-to-user `create_threads`, `workerRouting`, `computeBudget` (`--test-concurrency=6` Node, `INKPRESS_MAX_BROWSERS=3..4` + `--test-concurrency=3..4` Chrome, `>= 2 GiB` free RAM).
- **Next:** Coordinate Team 3 `cli/video.mjs:renderFramesAndMux` (`3–4` Chromes) -> render **Gate A** (~45–60 s proof clip `t-basics` `s03.0a..s03.b`) + open direct-to-user review thread (`create_threads`, return to Integration) -> **Gate B** (cold `gemini-4-hydrogen` `high`). Branch 2 GATED.
