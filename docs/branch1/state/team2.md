# State: Team 2 — Visuals / Engine / Visual Lint (`team2`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:1`
- **Approved Spec:** `docs/branch1/user-visuals-locked.md` + Sprint 3 Focus Glow lock `/tmp/inkpress-sprint3-glow/glow-locked-spec.md` (user-approved 2026-11-26).
- **Owned Paths:** `engine/**`, `forms/**`, `patterns/**`, `tools/lint.mjs`, `DESIGN.md`, `ENGINE.md`, `test/v*-*.test.mjs`, `test/video-stage.test.mjs`, `test/tools.test.mjs`, `test/story.test.mjs`, `test/forms*.test.mjs`, `test/patterns.test.mjs`, `docs/branch1/state/team2.md`.
- **Standing Rules:** Delegate-First / No Self-Editing outside `state/team2.md`; VM compute (`INKPRESS_MAX_BROWSERS=3` / burst `4`, `--test-concurrency=3..4` Chromium, `6` pure-Node, `>=2 GiB` free RAM); single-source crisp docs (net lines `<= 0`, zero signal loss).
- **Completed (Sprint 3 — ALL TRACKS LANDED ON `version-2`, NO PUSH):**
  - **Track B — Motion Primitives & Time Contract (`60b7d9d`):** `engine/video-stage.js` (`ctx`/`pState` beat/clause/`prog`/`age`), `engine/fx.js` (`Ink.motion`/`Ink.fx` roll/hop/bounce/morph), `ENGINE.md`/`DESIGN.md` (`-24 B`), `40/40` pure-Node + `17/17` `tools.test.mjs`, synced to Team 1.
  - **Track A — Focus Glow Workshop (Rule #3, Closed 2026-11-26):** `thread:mcp:01321e60-0977-470c-8514-0f76fa05f423:team2-sprint3-focus-glow-workshop-v1:0` locked `/tmp/inkpress-sprint3-glow/glow-locked-spec.md` (Updates 1–4 + 6/6 replicability pass).
  - **Track A — Engine Default Focus Glow + Rose Flipped Duotone (`team2-sprint3-focus-glow-impl-v1`):**
    - Retired `1.08×` F4-C expansion -> locked `scale 1.0`, `live: 1` alone drives theme-keyed defaults (`focusStyle` accepted silently as no-op): **Rose** = Flipped Duotone Print (zero glow/blur, resting `mathInk #3A2766` + `c3 #D4276F` `0.55` multiply, focused `c3` + derived `shadowPink #8A1948` `0.85` multiply, sibling dim `0.38`, native stroke-layer line/shape/bar/card duotone, KaTeX descendant color clean, axes/ticks excluded); **Night** = `N3b` hero (`#303078` navy band `op 1.0`, `#5059C8` shadow) + `G4`/`G2`/`G3` glow (no tag shimmer, cell `G3` by role, per-line `it.sw`).
    - Added in-memory `paperBgCache` (`8` entries, zero author flags).
    - Updated `tools/lint.mjs` (`focusMaxScale: 1.0`, Rose-only `focusNoBlur`), tightened `ENGINE.md` (`-3 B`) & `DESIGN.md` (`-2 lines / -1,097 B`) -> **`-2 lines / -1,100 B` net**.
    - Verified: **83/83** pure-Node + **17/17** `tools.test.mjs`, `SCOPE_OK` (`15/15`), `ORCHESTRATOR_CLEAN`, pixel-matched engine-only Chrome parity renders in `/tmp/inkpress-sprint3-glow/engine-verify/`.
- **Status:** Sprint 3 COMPLETE & IDLE on `version-2` (no push; Branch 2 gated). Handed `user-visuals-locked.md` stamp + golden re-record to Integration and one-line `F4-C` doc replacement to Team 1.
