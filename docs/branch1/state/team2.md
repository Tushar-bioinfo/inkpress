# Team 2 State — Visuals / Engine / Visual Lint (Sprint 5)

- **Status:** **SPRINT 5 + INTEGRATION 5-FIX DELTA APPROVED & HANDED OFF TO INTEGRATION** (2026-11-27)
- **Branch / Base HEAD:** `version-2` (`a588d2eef27a90b2845d921bee210e290fb54059`, uncommitted working tree ready for Integration commit/pack)
- **Active Leases:** None (`{}`)

## Locked User Workshops (3/3 Implemented)
1. **W1 (Rose 4-Pen, R3 Slow, S2 Blur, Cut Hold, One-at-a-Time):** `sha256: 75932ae7...`
   - 4 duotone Rose pens (`P1 #6A4BA8/#2B1A4F`, `P2 #FF5FA2/#6B0F2E`, `P3 #C9A0FF/#3D1E7A`, `P4 #D9C2FF/#C2187E`, `mute #7B6E88`), `kHue = 0`, under-op `0.85 + 0.15*w`, zero breathing (`noBreathe`).
   - R3 Slow smootherstep (`1.8` in / `1.4` hand-off / `2.1` dim / `2.4` out), cut clock/attention hold (`holdT`), S2 `2.5 px` blur strictly on dimmed siblings (`isDimmedSibling`, never `\focus` equations), W1 §6 `floor(avail / 1.5 s)` 1-target slot cap, smooth C¹/C² `patterns/*.js`.
2. **W2 (Night N1 Quiet Halo, Crayon Poly Fix, R3 Margin Bracket, Purge `X`/Strike):** `sha256: 5d92c2ed...`
   - Night `N1 Quiet Halo` (`G4` single-layer `{w:6, blur:5, op:0.42, own hue, screen}`), `S.crayon` sharp polygon `pointsToSharpPolyPath`, `R3 Margin bracket` (obstacle-aware + asymmetric/inset horizontal-rule trimming + contiguous cut-row runs inside `tiles-core` left gutter), `class-shell` Rose WCAG AA (`4.80–10.74:1`), `type.css` `rgba(43, 26, 79, 0.14)`.
3. **W3 (`T2-1..T2-9`, `pointPauseSec = 1.3 s` locked at Phase 0 gate):** `sha256: cabd04ac...`
   - Shot verbs + `twins`, `resolveZoomScale`/`checkNoopZoom`, runtime `1.3 s` cooldown (including `zCheck.isNoop`), `engine/parts.js` (`v9-parts` 14/14).

## Integration 5-Fix Pre-Pack Closure (Generalized, Zero One-Offs)
1. **`focusNoJump` (`ink video init` -> `verify`):** `video-stage.js` skips parent `_focusGroup` when `useSubDim`; `ink.js` skips synthetic parent weights when `videoAttn.focusWeights` tracks sub-keys; `fx.js` `ponder` `?` badge uses `{ live: false, dim: false }`.
2. **`noCrossOrStrike` false positives:** `ink.js` propagates `isAxis`/`isPlotAxis`/`isGrid`/`isTableRule`/`isBeam`/`noCut`/`dash`/`role`/`a` into `drawnLines` & `graphicBoxes`; `tiles-bio.js` tags chromatids `noCut/bio-anatomy`; `forms/vectors.js` tags grid/axes; `forms/plot.js` tags PCA drops/axis; `tools/lint.mjs` keeps opaque `2.73:1` X detection.
3. **`rejectBracketClear`:** `tiles-core.js` reserves internal left gutter + groups contiguous cut-row runs on one aligned spine (`>= 19 px` core-to-bracket air on `flow-snake`); `ink.js` clamps `[y0, y1]` inside `REJECT_SAFE`, applies full `28 px` `crowdsAnyText` to `defCand`, trims around horizontal rules, and maximizes clearance.
4. **`spotOnePlace` (`codon-lookup`):** `forms/table.js` uses per-cell `_focusGroup: 'tbl#' + i + '_' + j`.
5. **Night trail alpha (`scale.test.mjs`):** `forms/scale.js` resolves Rose APCA reference ink via locked W1 `ROSE_PENS` `.under` -> Night `0.90` (`0.80..0.92`), Rose `0.45`.

## Verification & Final SHA-Bound Approvals
- **L0:** `badges` 4/4, `cli` 14/14, `tour` 7/7, `scale` 2/2, `audio-video-render` 22/22, `video-cli:677` PASS, plus 16/16 Team 2 suites (`tools` 33/33, `v8-focus-glow` 15/15, `video-stage` 38/38, `forms1/2/3`, `patterns` 34/34, `v2..v9`, `story`) + `lint-semantic` 13/13 + `audio` 18/18 + `class-shell-l3` 3/3.
- **Docs (`<= 0 B` vs `HEAD`):** `DESIGN.md` **-261 B**, `ENGINE.md` **-17 B**.
- **Final L1 (`codex/gpt-6.2-sol` `high`, `team2-s5-integ5-review-l1-sol-r4`):** **`APPROVE`** (0B/0M/0m, `engine/ink.js` `950434407273`, `engine/tiles-core.js` `8be7156bba19`).
- **Final L2 (`claude-opus-5-5` `high`, `team2-s5-integ5-review-l2-opus-r4`):** **`APPROVE`** (`perceptualChecked: true`, 0B/0M/0m, byte-identical `flow-snake.png`, aligned spine `x=802–821`, `~20 px` air).
- **L3 R2 (`$committee mid` 2/2) + Audit R3 (`team2-s5-final-audit-r3-haiku`):** **`AUDIT: PASS`**.

## Integration Handoff Notes (Outside Team 2 Scope)
1. `test/tiles-core.test.mjs:380` (1 pre-W2 `strike:true` assertion) and `cli/video-lint.mjs:3957-3981` (`video-cli.test.mjs:710,897,912,968` Team 3 `camera-noop-zoom` on `tailPlot`).
2. Run `node tools/golden.mjs record`, `tools/pack.mjs`, full 42-suite sweep, commit & Gate B.
