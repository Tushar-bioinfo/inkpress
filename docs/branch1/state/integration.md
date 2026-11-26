# State: Integration & Pack (`integration`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:3`
- **Owned Paths:** `dist/inkpress/**`, `tools/pack.mjs`, `tools/studio-guard.mjs`, `test/studio-guard.test.mjs`, `test/profile-rw.test.mjs`, `test/video-cli.test.mjs`, `test/class-shell-l3.test.mjs`, `docs/branch1/STUDIO-LEDGER.md`, `docs/branch1/STUDIO-STATE.json`, `docs/branch1/state/*.md`.
- **Completed:**
  - Legacy drain complete (`integ-fix` + `team2-v3`, zero `engine/type.css` conflict); `legacyInFlight: []`.
  - Team 1 synced `plugin-video/` (`22/22`); Team 2 fixed `matrix-heat` `textBackdrop` via `DATA_OBJECT_CRAYON_ROLES` (`SCOPE_OK`).
  - `node tools/pack.mjs` clean (`282` files, `5.5 MB`, 5 skills); all **38/38** test files green (`0` failures; post-fix targeted `50/50`).
  - Studio v2 governance upgrade: `check-orchestrator` (`team1`/`team2`/`team3`) + `auditSincePosition`, Rule #3 direct-to-user `create_threads`, `workerRouting`, `computeBudget` (`--test-concurrency=6` Node, `INKPRESS_MAX_BROWSERS=3..4` + `--test-concurrency=3..4` Chrome, `>= 2 GiB` free RAM).
  - Persisted **Standing Plugin Optimal-Writing Standard** (ALL plugin files, old & new: single-source, tight, generalizing, replace/tighten in place, zero quality/signal loss) into `STUDIO-LEDGER.md`, `STUDIO-STATE.json`, and `tools/studio-guard.mjs` (`rotate-payload`).
- **Pre-Tightening Packed Doc Baselines (`dist/inkpress/`):**
  - `ink-video/SKILL.md` `14873 B`, `ink-video/TEACH-VIDEO.md` `52681 B`
  - `ink-audio/SKILL.md` `5462 B`, `ink-audio/AUDIO-GUIDE.md` `2627 B`
  - `ink-lesson/SKILL.md` `5759 B`, `ink-lesson/TEACH.md` `4923 B`
  - `ink-motion/SKILL.md` `5397 B`
  - `ink/SKILL.md` `8474 B`, `ink/HOSTS.md` `1693 B`, `README.md` `1117 B`
  - `_kit/docs/ENGINE.md` `41722 B`, `_kit/docs/DESIGN.md` `42841 B`
- **Next:** Stand by for Team 3 (`cli/video.mjs` parallelization + plugin audit) -> render **Gate A** (`t-basics` `s03.0a..s03.b`) + direct-to-user `create_threads` (return to Integration). Hold final `pack.mjs` (report file-size deltas), full parallel tests, and **Gate B** (`antigravity/gemini-4-hydrogen` `high` on unseen topic) until **all** Teams 1, 2, and 3 report clean/landed. Branch 2 GATED.
