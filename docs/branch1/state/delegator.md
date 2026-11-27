# State: Delegator (`delegator`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-delegator:0`
- **Role:** Pure user↔orchestrator router (`<=120`-word summaries only; zero shell/code/PNG/edits/`delegate_task`/workshops).
- **Done (Sprint 5 Workshops & Phase 0 — ALL LOCKED 2026-11-27):**
  - **W1 (`75932ae7e86b8174`):** Rose 4-pen duotone (`0.85→1.00`), R3 slow smootherstep, S2 dim `0.30` + `2.5 px` blur, cut-clock hold at `holdT`, one-at-a-time spotlight.
  - **W2 (`5d92c2ed03534395`):** Night `N1 Quiet Halo`, fix `S.crayon` Rose oval bug, purge `X`/strikethrough → `R3` margin bracket.
  - **W3 (`cabd04ac7f379a10`) + Phase 0 PASSED:** **`pointPauseSec = 1.3 s`** default + natural flowing narration + custom JS assets (`S.path`/`S.poly` + `ctx.spot`) default + 5 shot verbs (`center`/`lean`/`walk`/`back`/`cut`).
- **Active — Sprint 5 Phase 1 (Studio v2.5 Hybrid):**
  - **Teams 1, 2, 3:** Executing Sprint 5 Phase 1 implementation waves under Studio v2.5 (`NORTH STAR sha256=deeddcb6c0195bb5aa1dd124f8db6bdf88dc9d55f7c5ff98cab6d2ea842fbbd7`, `check-brief` `<=8` files + leases, SHA-bound 4-tier reviews).
  - **Integration:** Standing by to delegate Sprint 5 pack, full sweep, `check-north-star` + `check-review --sprint5`, and timed Sprint 5 Re-Gate B once Teams 1–3 finish Phase 1 & log SHA-bound `APPROVE`.
- **Permanent Studio v2.5 Hybrid Framework (All Sprints & Branches):**
  - **4-Tier SHA-Bound Review Ladder:** `L0` (`verifyCmd`) -> `L1` (`codex/gpt-6.2-sol` `high` fresh code review) -> `L2` (`claude-opus-5-5` `high` perceptual UX review with `perceptualChecked: true` + rendered artifact for visual milestones, or `$committee eco`) -> `L3` (`$committee mid`, cap `maxMidRounds: 2`). Every Sprint 5+ verdict MUST bind `{gitHeadSha, reviewerThreadId, tier, evidencePath}` (`tools/studio-guard.mjs check-review --sprint5`).
  - **Debugger, Intent Lock & Audited Integration:** Dedicated `debugger` (`antigravity/gemini-pro-orchestrator-neon` `high`); live `.studio/NORTH-STAR.md` + append-only `.studio/DECISIONS.md` (`check-north-star`) + cache-warm `check-brief`; Integration audited delegate-first (`gemini-4-neon` `high`). Preserves Rule #3 direct-to-user workshops, VM `computeBudget`, and exception-only `haiku-5-5` auditor.
- **Branch 2:** GATED until Branch 1 user sign-off.
