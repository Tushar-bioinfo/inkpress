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
- **Delegator Boundary:** `<=120`-word receipts only. User workshops/probes via `create_threads` with Team 1's `threadId`.

## Completed
- Sprint 2 story/teaching/lint + anti-overfitting generalization (`22/22`).
- v3 visual summary sync (`plugin-video/SKILL.md`, `plugin-video/TEACH-VIDEO.md`, `test/lint-semantic.test.mjs` test 10 invisible-`S.plotBox` fix; `22/22` passed).
- **Worker 1 (`team1-plugin-video-compress-gen-v1`) COMPLETE (`b915eb5`):**
  - `plugin-video/SKILL.md`: `14,873 B -> 5,382 B` (`-63.8%`, desc `264` chars `< 350`).
  - `plugin-video/TEACH-VIDEO.md`: `52,681 B -> 20,190 B` (`-61.7%`). Combined `67,554 B -> 25,572 B` (`-62.1%`).
  - Tests: `story-lint` `10/10`, `lint-semantic` `12/12` (`22/22`, `0` failures); `0` leaked engine/CSS/SVG/DSP hits.
- **Worker 2 (`team1-sibling-plugins-tighten-v1`) COMPLETE (`3782acf`):**
  - Audited 7 sibling docs (6 updated, `plugin/HOSTS.md` clean `1,693 B`): `plugin/SKILL.md` `8,474 -> 8,351 B` (desc `343`), `plugin/README.md` `1,117 -> 1,111 B`, `plugin-lesson/SKILL.md` `5,759 -> 6,167 B` (desc `275`), `plugin-lesson/TEACH.md` `4,923 -> 5,095 B`, `plugin-motion/SKILL.md` `5,397 -> 5,408 B` (desc `314`), `lesson/README.md` `6,999 -> 7,000 B`.
  - Replaced stale v2/v4 visual rules with locked v3 baseline; zero signal loss; `SCOPE_OK` (`8/8`).
  - Tests: `story-lint` + `class-shell-l3` + `catalog-cli` `23/23`, `lint-semantic` `12/12` (`0` failures).
- **Receipts Sent:** Integration & Delegator v2 notified (`101.9 -> 60.4 KB`, `-40.7%` across all 9 Team 1 docs).

## Active & Pending — Sprint 3 (Gate B FAIL Remediation; Branch 2 GATED)
- **Completed Worker A (`team1-sprint3-pacing-lint-v1`, commit `31fbbb7`):**
  - Modified `cli/video-lint.mjs` & `test/story-lint.test.mjs` (`SCOPE_OK`).
  - Added generalized `beat-visual-cramming` (`<=2` full-stage transitions/beat), `formula-beat-dwell` (min `4.0s` / warn `4.5s`, no multi-state mid-beat overwrite), `beat-state-dwell` (min `1.5s` / warn `2.2s`, enter before `voiceEnd`, `holds.postSec >= 0.8s`).
  - Verified: catches Gate B `s01.b` (3 FAILs in full & `--draft`), `0` false positives on approved Gate A `t-basics` (`0` warns); tests `story-lint` `13/13`, `lint-semantic` `12/12`, `video-cli` `2/2` (`0` fails).
- **Synced Inputs Received (Sprint 3):**
  - **Team 2 LANDED (`60b7d9d`, `SCOPE_OK`, `40/40` + `17/17`):**
    - `ctx` (`engine/video-stage.js`): `t`, `beatT`, `beatDur`, `beatP` (`0..1`), `speechP` (`0..1`), `clause` (`null|obj`), `clauseIdx` (`-1..n-1`), `clauseT`, `clauseDur`, `clauseP` (`0..1`), `sub(a,b,ease)`, `subSpeech(a,b,ease)` (`'lin'|'io'|'out'|'in'|'back'|'spring'`), `motion` (`=== Ink.motion`).
    - `pState`: `t`, `age` (`t - enteredAt`), `prog` (`0..1` over `enteredAt -> nextRetireAt || beat.voiceEnd`, fallback `beatP`), `enteredAt`, `nextRetireAt`, plus mirrored `beatT/Dur/P`, `speechP`, `clauseIdx`, `clauseP`.
    - `Ink.motion` (`engine/fx.js`, `reg:true`, deterministic, `>=34px`): `subSpan(p,idx,count,{overlap,dwell,ease})`, `tweenValue(from,to,p,{ease,dec,sign,prefix,unit,suffix})`, `followCurve(curveOrPts,p,{ease,steps,clamp})`, `stepPath(waypoints,p,{mode:'roll'|'hop'|'bounce'|'slide',curveFn,dwell,ease,arcHeight,speedScale,squash})`, `drawStepPath(S,waypoints,p,{...})`, `drawRollAlong(S,curveOrPts,p,{...})`, `morphPts(ptsA,ptsB,p,{closed,count,ease,align})`.
    - `Ink.fx` (`Ink.cue(['fx',id,...])`): `stepPath`, `bouncePath`, `rollAlong`, `morphShape`. Focus Glow workshop (`team2-sprint3-focus-glow-workshop-v1:0`) still live with user; leave `F4-C` wording alone until locked.
  - **Team 3 (`cli/video.mjs` audit):** `replace`/`solo` `1.70–1.80s`, `cutaway` `0.90s`, `reveal` `0.40s`. Match `31fbbb7`: `<=2` full-stage swaps/beat (`beat-visual-cramming`), formula dwell `>=4.0s` / target `>=4.5s` (`formula-beat-dwell`), state dwell `>=1.5s` / target `>=2.2–2.5s` & enter before `voiceEnd` & `holds.postSec >= 0.8s` (`beat-state-dwell`), `[pause 0.7]`.
- **Completed Worker B (`team1-sprint3-docs-sync-v1`, commit `63c4df9`, `SCOPE_OK`):**
  - Synced Team 2 `ctx`/`pState` + `Ink.motion`/`Ink.fx` (`60b7d9d`) & Team 1/3 beat-dwell/transition limits (`31fbbb7`, `cli/video.mjs`) across 3 scoped docs; left `F4-C` untouched pending Team 2 Focus Glow lock.
  - Zero-net-bloat budget PASS: `plugin-video/SKILL.md` `5,382 -> 5,377 B` (`-5 B`, desc `264`), `plugin-video/TEACH-VIDEO.md` `20,190 -> 19,922 B` (`-268 B`), `plugin-motion/SKILL.md` `5,408 -> 5,575 B` (`+167 B`, desc `314`); combined **`30,980 -> 30,874 B` (`-106 B`)**.
  - Tests: `49/49` green (`story-lint` `13/13`, `class-shell-l3` `3/3`, `video-cli` `11/11`, `catalog-cli` `10/10`, Chromium `lint-semantic` `12/12`).
- **Completed Worker C (`team1-sprint3-focus-glow-sync-v1`, commit `697de34`, `SCOPE_OK` `9/9`):**
  - Synced Team 2 Focus Glow & Rose Flipped Duotone (`ee83917`: `1.0×` `live: 1`, zero expansion/containers, Rose flipped duotone, Night soft theme glow) across all 7 Team 1 docs + `cli/video-lint.mjs` + `test/lint-semantic.test.mjs` (`0` stale `F4-C`/`1.08×`/wax-band/hex/internal hits).
  - Zero-bloat PASS: 7 docs `523 lines / 57,487 B -> 523 lines / 57,424 B` (**`0 lines / -63 B`**); all 4 `SKILL.md` descriptions `< 350` (`264`, `343`, `275`, `314`).
  - Tests: `49/49` green (`story-lint` `13/13`, `class-shell-l3` `3/3`, `catalog-cli` `10/10`, `video-cli` `11/11` w/ `INKPRESS_MAX_BROWSERS=3`, `lint-semantic` `12/12`).
- **Status:** Team 1 Sprint 3 ALL COMPLETE (`31fbbb7`, `63c4df9`, `697de34`). Ready for Integration pack & Re-Gate B.
