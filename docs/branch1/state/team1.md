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
  - **4-Tier SHA-Bound Review:** `L0` tests -> `L1` `codex/gpt-6.2-sol` (`high`; **temp swap until ~21:55:** fresh `antigravity/gemini-pro-orchestrator-neon` `high`) -> `L2` `claude-opus-5-5` (`high`) perceptual UX (`perceptualChecked: true`) or `$committee eco` -> `L3` `$committee mid` (cap `2`). Bind Sprint 5+ `APPROVE` to `{gitHeadSha, reviewerThreadId, tier, evidencePath}`. Debugger: `antigravity/gemini-pro-orchestrator-neon` (`high`).
- **Delegator Boundary:** `<=120`-word receipts only. User workshops/probes via `create_threads` with Team 1's `threadId`.

## Completed (Sprints 2–4)
- **Sprints 2–3 (`b915eb5`, `3782acf`, `31fbbb7`, `63c4df9`, `697de34`):** Story/teaching/lint + pacing lint + doc compression (`-40.7%`, zero engine leaks).
- **Sprint 4 (`94a6302`, Re-Gate B `REQUEST CHANGES`):** Copywriter/profile audit, `pronounce`/VTT fix, W2 `subCues`, W3/W5/W6/W1 sync (`35/35`, `pack --strict-links` exit `0`). User requested Sprint 5 interactive Opus workshops.

## Active — Sprint 5 (Workshop 3 LOCKED -> Phase 0 User Gate)
- **Workshop 3 USER LOCKED (2026-11-27):** `thread:mcp:cf541b25-04e9-4fc5-a45c-05b322bd08f5:team1-sprint5-opus-workshop3-v1:0` -> `/tmp/inkpress-sprint5-workshop3/workshop3-locked-spec.md` (`sha256: cabd04ac7f379a10`).
- **Locked Decisions (D1–D6 + A1/A2):**
  - `D1`: First read `SKILL.md` (`<=4 KB`) + `TEACH-VIDEO.md` (`<=24 KB`, total `<=28 KB`); `plugin-motion/SKILL.md` out of first read; restore 3 plain-word co-written examples (`8908a39`, softmax `T=3` fixed `53/27/20%`); guard test; `"right?" <= 1`.
  - `D2`: 6-line Teaching Brief + 5 yes/no self-checks atop `SPINE.md` (`ink video init`, shown STOP 1).
  - `D3` + `A2`: Upgrade 9 `engine/parts.js` props + ~6 new props; custom-drawn JS assets (`S.path`/`S.poly` + `ctx.spot`) = expected default (no outside SVG/images).
  - `D4` + `A1`: 5 shot verbs (`center`/`lean`/`walk`/`back`/`cut`), zoomable starter parts, no-op zoom error, per-key framing, auto-lean ON; speech-synced **point-pause** (`pointPauseSec`, default `1.5 s`, pick `P` in `1–3 s` via P0a — zero fixed silent holds).
  - `D5`: 2 new errors only (`camera-noop-zoom`, `multi-lit-sentence`); rest warnings; self-contained fix msgs.
  - `D6`: **Phase 0 user gate FIRST** (`P0a` 15 s clip at `P = 1.0/1.5/2.0/3.0 s`; `P0b` rebuilt `hydrogen-l2-rose` 0:20 `Cost = Error + λw²` with shot verbs + 1 custom picture side-by-side with old frame) -> **Phase 1** impl -> **Phase 2** before/after cold runs + 1 full 3–5 min episode.
- **Cross-Team Ownership & Handoffs (STRICT `STUDIO-STATE.json` scope):**
  - **Team 1:** `T1-1` (`TEACH-VIDEO.md`), `T1-2` (`SKILL.md`), `T1-4` (`cli/video-lint.mjs`), `T1-5` (`test/`), plus Phase 0 `P0a`/`P0b` `workerVisual` (`claude-opus-5-5` `high`) & Rule #3 user gate.
  - **Team 2 (`orchestrators:1`):** §3 `T2-1..T2-9`; **P0 slice (`T2-1`/`T2-2`/`T2-5`) APPROVED (`33/33`, Haiku auditor sign-off)** (`POINT_PAUSE_SEC=1.5`, `[pause point]`, `subCues[].shot`, `resolveZoomScale`/`checkNoopZoom`).
    - **W2 USER LOCKED (`5d92c2ed`, `/tmp/inkpress-sprint5-workshop2/workshop2-locked-spec.md`):** Purge `X`/strikethrough -> `R3 Margin bracket` (`rejected: 1`, `rejectNote`, `34 px` left `c2` bracket, `a*0.5`, `live: 0`; never `S.strike`/`cross`); Night `N1 Quiet Halo` (own-hue screen halo, no cream haze/shimmer/breathing); keep crayon/hatch fills. Team 1 Phase 1 sync: `TEACH-VIDEO.md`, `plugin-motion/SKILL.md`, `cli/video-lint.mjs` (`rejected` key).
    - **W1 USER LOCKED (`75932ae7`, `/tmp/inkpress-sprint5-workshop1/workshop1-locked-spec.md`):** Rose 4 duotone pens (`P1` purple/indigo, `P2` hot pink/oxblood, `P3` lilac/deep violet, `P4` lavender/magenta; `0.85 -> 1.00`, zero hue shift/breathing; S2 others `0.30` alpha + `2.5 px` blur); engine auto-drops pre-cut/pre-end/`<4.2 s` releases. Team 1 Phase 1 sync: drop `{"at":"post","release":true}` from `TEACH-VIDEO.md`, update lint names (`rosePensOnly`, `focusBlurOnlyDimmed`), `SKILL.md` one-key=one-place (`spotOnePlace`) + speech-order targets; update 6 `S.strike`/`cross` lines in `test/lint-semantic.test.mjs` once Team 2 W2 Wave A lands.
  - **Team 3 (`orchestrators:2`):** `A1`/`T2-2` (`[pause point]`, `--point-pause <sec>`) **READY (`56/56`, `eco` approved)**; `T1-3` (`cli/video.mjs` starter) queued for Phase 1.
- **Status:** **SPRINT 5 PHASE 1 COMPLETE & APPROVED (Working Tree on `version-2`, No Push; Zero Active Leases):**
  - **Phase 0 Gate PASSED (2026-11-27):** `thread:mcp:5fd155d2-1ebd-4ed8-99b5-9e99c8e3e1f6:team1-s5-w3-phase0-user-gate-v1:0` (`pointPauseSec = 1.3 s` locked + Natural Flow rule; `/tmp/inkpress-sprint5-p0/`).
  - **Deliverables (6 Team 1 files, `SCOPE_OK` `6/6`, `git diff --check` exit `0`):**
    - `plugin-video/SKILL.md` (`4,092 B <= 4096`, `468be5f`), `plugin-video/TEACH-VIDEO.md` (`24,466 B <= 24576`, sum `28,558 B <= 28672`, `4db9d99`), `plugin-motion/SKILL.md` (`6,126 B`, `f70a0d3`): W3 (`T1-1`/`T1-2`/A1/A2/3 restored examples `53/27/20%`/BAD->GOOD/4-step custom asset/Teaching Brief/5 shot verbs/6 check-ins/`"right?"=1`), W1, W2, `1.3 s` + Natural Flow.
    - `cli/video-lint.mjs` (`b39cb7a`), `test/story-lint.test.mjs` (`7449880`, **`31/31`**), `test/lint-semantic.test.mjs` (`c3d824d`, **`13/13`**, R3 cover rect fixed + L1 Sol `APPROVE` `/tmp/inkpress-sprint5-team1-review/l1-r3-fixture-confirm.md`): `T1-4`/`T1-5`, 2 errors + 5 warnings, W2 `rejected`, W1/W2 semantic sync, `cues?.pointPauseSec`.
  - **Studio v2.5 Review Ladder (`APPROVE`):** `L1` Sol `high` (14/14 closed) -> `L3` `$committee mid` R1 (17/17 addressed) -> `L3` `$committee mid` R2 (cap `2/2`, Neon `APPROVE`, 4 major + 7 minor closed by Neon Debugger) -> **Haiku 5.5 `xhigh` Exception Auditor** (`thread:delegated-task:command%3Amcp%3A5fd155d2-1ebd-4ed8-99b5-9e99c8e3e1f6%3Adelegate-task%3Ateam1-s5-phase1-auditor-final-v1`, `/tmp/inkpress-sprint5-team1-review/auditor-final-report.md`, base HEAD `a588d2e`): **`APPROVE`** (`44/44` green, `6/6` blobs matched, `0` defects).
  - **Handed Off:** Sent SHA-bound receipt to Integration (`orchestrators:3`) & `<=120`-word receipt to Delegator (`delegator:0`). Ready for Integration pack, sweep & Phase 2 cold runs.
