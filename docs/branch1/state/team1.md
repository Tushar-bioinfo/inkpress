# State: Team 1 — Story / Teaching / Docs (`team1`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:0`
- **Approved Spec:** `docs/branch1/user-coauthored-scene-draft.md` (SHA-256 locked).
- **Owned Paths (STRICT — NEVER touch `plugin-audio/**` which is Team 3's):**
  `plugin-video/**`, `plugin/**`, `plugin-lesson/**`, `plugin-motion/**`, `lesson/README.md`, `cli/video-lint.mjs`, `test/lint-semantic.test.mjs`, `test/story-lint.test.mjs`, `docs/branch1/state/team1.md`.

## Operating Policy (Survives Rotation)
- **Delegate-First:** NEVER self-edit files outside `docs/branch1/state/team1.md` or run multi-step test loops directly. Only run lightweight `studio-guard.mjs` checks and compact state reads.
- **Worker Routing (`orchestrator_capabilities` once before first `delegate_task`):**
  - Docs/lint/tests: `antigravity` / `gemini-pro-orchestrator-neon` (`thought_level: "high"`, `"medium"` for tiny tweaks).
  - Creative story workshops/rewrites: `claudeAgent` / `claude-opus-5-5` (`effort: "high"`, `"xhigh"` flagship, `"medium"` quick workshops).
  - Research: `antigravity/gemini-4-neon` (`high`); Advisor: `claudeAgent/claude-fable-5-2` (`high`); Exception auditor: `claudeAgent/claude-haiku-5-5` (`xhigh`).
- **Compute Budget (Pass to ALL Workers):** Keep `MemAvailable >= 2048 MB`. Pure-Node tests: `--test-concurrency=6`. Chromium lint tests (`test/lint-semantic.test.mjs`): `INKPRESS_MAX_BROWSERS=3` (burst `4` if `MemAvailable >= 4.5 GiB`) with `--test-concurrency=3` (or `4`).
- **Studio v2.5 Hybrid Policy (Permanent — All Future Dispatches):**
  - Prepend `NORTH STAR sha256=deeddcb6c0195bb5aa1dd124f8db6bdf88dc9d55f7c5ff98cab6d2ea842fbbd7` (`.studio/NORTH-STAR.md`), `<=8` `WRITES:` files, explicit `DONE:`/`VERIFY:`, run `node tools/studio-guard.mjs check-brief` + `release-lease`.
  - **4-Tier SHA-Bound Review:** `L0` tests -> `L1` fresh `antigravity/gemini-pro-orchestrator-neon` (`high`, permanent, `reviewerThreadId != authorThreadId`) -> `L2` `claude-opus-5-5` (`high`) perceptual UX (`perceptualChecked: true`) or `$committee eco` -> `L3` `$committee mid` (cap `2`, Codex `gpt-6.2-sol` reserved for high-level committee; track 5h reset). Bind Sprint 5+ `APPROVE` to `{gitHeadSha, reviewerThreadId, tier, evidencePath}`. Debugger: `antigravity/gemini-pro-orchestrator-neon` (`high`).
- **Delegator Boundary:** `<=120`-word receipts only. User workshops/probes via `create_threads` with Team 1's `threadId`.

## Completed (Sprints 2–5)
- **Sprints 2–4 (`b915eb5`..`94a6302`):** Story/teaching/pacing lint, `-40.7%` doc compression, copywriter/profile audit, `pronounce`/VTT, W2 `subCues`, W1/W3/W5/W6 sync.
- **Sprint 5 (`0f8cafa`, `44/44` Team 1 tests, Haiku Auditor + L1 Sol `APPROVE`):** Workshop 3 (`cabd04ac`) + Phase 0 (`pointPauseSec = 1.3 s`, Natural Flow) + W1/W2 sync across `plugin-video/SKILL.md` (`4,092 B`), `TEACH-VIDEO.md` (`24,466 B`), `plugin-motion/SKILL.md`, `cli/video-lint.mjs`, `test/story-lint.test.mjs` (`31/31`), `test/lint-semantic.test.mjs` (`13/13`). Phase 2 / Re-Gate B: `REQUEST CHANGES` -> Sprint 6.

## Active — Sprint 6 COMPLETE & APPROVED (Handed Off to Integration & Delegator; Zero Active Leases)
- **North Star:** `sha256=deeddcb6c0195bb5aa1dd124f8db6bdf88dc9d55f7c5ff98cab6d2ea842fbbd7` (`NORTH_STAR_OK`, `activeSprint: 6`, base `HEAD` `07450ce`).
- **Workshops & User Markup:** Story-Writer Workshop locked (`c1f8cb29`, `team1-s6-story-writer-workshop-v1:0`), 6 text-only cold scripts + 6 Scene 1 sample MP4s watched by user (`team1-s6-cold-scripts-user-markup-v1:0`, `user-markup-summary.md` `TWEAK` -> all Team 1 deltas landed, Team 2 Q-B focus & Team 3 `3.50->2.00s` pause absorption landed).
- **Deliverables (`SCOPE_OK` `5/5`, `55/55` L0 green, `git diff --check` exit `0`, zero `2.5` blur literals):**
  - `plugin-video/SKILL.md` (`4,032 B <= 4,092 B`, `-60 B`, `93beef1c`), `plugin-video/TEACH-VIDEO.md` (`24,149 B <= 24,466 B`, `-317 B`, `f8b7494e`, `0` §8/§9 `verbal-tic`): D1–D7, V1–V3, P1–P4, Show-Don't-Assume, Plot Grounding, Growth-Drawn + Toy Capacity, Craft Payoffs, 4-Pen Rule, Q-B no duplicate banner, E-A `shot.twins`, spaced TeX `{ {x} }`.
  - `cli/video-lint.mjs` (`4691fff8`), `test/story-lint.test.mjs` (`5d0590be`, `42/42`), `test/lint-semantic.test.mjs` (`1ca92837`, `13/13`): beat word cap removed; `breath-mid-beat`, `static-long-beat`, `multi-idea-beat`, `think-hold-too-short`, `think-prompt-length`, `equation-focus-missing-twins`, `tex-double-brace-collision`, `shown-target-unfocused`, `duplicate-think-prompt-part`, `spoken-sequence-text-only`, `resolveBeatStop` & trailing-pause `estDurSec` parity.
- **SHA-Bound Review (`APPROVE`, `tier: "l3"`, `midRounds: 2`):** L1 Neon `high` **`APPROVE`** (`0B/0M/1m`) + Opus 5.5 `high` **`APPROVE`** (`0B/0M/3m`) + Sol 6.2 `high` (`0B/2M/2m`, 14/17 closed) -> **Haiku 5.5 `xhigh` Exception Auditor `APPROVE`** (`thread:delegated-task:command%3Amcp%3A5c6247f3-55e6-44a8-9be0-312ba978357e%3Adelegate-task%3Ateam1-s6-auditor-final`, `/tmp/inkpress-sprint6-team1-review/auditor-final-report.md`; pinned `engine/video-stage.js` `3a212036`, `cli/audio.mjs` `3537d80c`).
- **Active Leases:** None. Receipts sent to Integration (`orchestrators:3`) & Delegator (`delegator:0`).
