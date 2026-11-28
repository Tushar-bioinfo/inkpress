# Team 2 State — Visuals / Engine / Visual Lint (Sprint 6)

- **Status:** **SPRINT 6 + USER MARKUP `TWEAK` APPROVED & HANDED OFF TO INTEGRATION** (2026-11-28)
- **Branch / Base HEAD:** `version-2` (`07450cede33ce0be8677ba3e5b2fcd7784b650f0`, ready for Integration commit/pack/golden re-bless)
- **Active Leases:** None (`{}`)
- **Modified Team 2 Files (18, `SCOPE_OK`):** `engine/{fx,ink,riso,video-stage}.js`, `engine/type.css`, `forms/{plot,scale}.js`, `tools/lint.mjs`, `DESIGN.md` (-345 B), `ENGINE.md` (-255 B), `test/{video-stage,tools,v3-engine-guardrails,v4-engine,v5-type,v6-visuals-locked,v8-focus-glow,v9-parts}.test.mjs`.

## Complete Delivered Scope (Zero One-Offs)
1. **Track A (Phase 2 L2 Defects):** Mid-beat raw LaTeX leak (`looksLikeLatex`, `$...$`-first islands, KaTeX error/fallback detection, `provenance` `S.math` + `provenance-mid` + `rawLatexInText`); thin Rose `c3` stroke duotone restraint + clipped/`<use>`/`<symbol>` SVG color audit + Part 2b shape-strike parity (incl. mixed curved+straight SVG paths) + `plot.js`/`scale.js` tags; tall centered R3 margin brackets (`MIN=104`, obstacle-band clamping, non-inline shallow card/label notes, `checkRejectBracketClear`).
2. **Track B (User-Locked Visuals Spec `514147de` + User Markup `TWEAK`):**
   - `Q-B` index card (`0.6 s` / `>=3.5 s` min / `0.5 s`, default `4.5 s` think/predict, `6.5 s` compute, `resolveBeatStop` incl. `beat.compute`, short-stop clamping, balanced DP wrap + strict width/hyphen fallback, safe-plate clamping `[96..W-96]x[92..H-96]`, outside ragged L-shadow, `?` gutter, 3-dot timer, `transientFade` `restingContrast` exemption + `think-mid` keyframe, trailing-pause absorption 1:1 parity with `cli/audio.mjs`).
   - **Q-B Exclusive Focus (User `TWEAK`):** Card renders on Layer 7 while ALL background elements (incl. previously `live: 1` parts, `dim: false`, Layer 5/6, KaTeX equations — excluding paper/plate frame) smoothly dim to `0.35` + `1.2 px` S2 blur (Rose) / `0.42` (Night), enforced by hard-fail `think-card-unfocused` (`thinkCardUnfocused: 0`) visual lint with clean cross-layer `isThinkCard` exemptions.
   - `F-C` per-part orphan-label adoption (`_partTag`, two-pass `minGap+2 px`, spine exclusion, no chaining).
   - `E-B2` Rose lit-eq `--ink-eq-accent` (`#6A4BA8`/`#C2187E`, Rose-only, un-capped twin vote, strict opaque hex `checkEqAccentTable`); Night glow unchanged.
   - `B-1` Rose S2 blur `2.5 -> 1.2 px`, dim `0.30 -> 0.35` via single shared `ROSE_FOCUS` (`0` hardcoded `2.5` blur literals left in Team 2).

## SHA-Bound Approvals (`REVIEW_APPROVED`, `NORTH_STAR_OK`, `LEDGER_OK`)
- **L0:** 15/15 Team 2 suites + `cli.test.mjs` `14/14` PASS (`video-stage` 44, `tools` 42, `v8-focus-glow` 25, `v6-visuals-locked` 9, `v3`/`v4`/`v5`/`v9` B-1 `0.35` sync 43/43 + `v2`/`v7` 15/15, `lint-semantic` 13, `tiles-core` 12, `forms1` 64, `forms2` 61, `forms3` 72, `patterns` 34, `story` 35); `golden.mjs check` `40/40` match; `git diff --check` clean; `DESIGN.md` -345 B, `ENGINE.md` -255 B.
- **Perf & CDP Hardening (`4c1d9a53` / `f0750387`):** Linear `extractSvgPaintHexes` + live-DOM fast path + S6 `seek`/`probe` trim (`pca-axis` `avgSeek` `82.1 ms`, `avgProbe` `163.5 ms` — faster than `0f8cafa`, `0` pixel drift `40/40` golden); chunked `sampleInPageFocusMicro` (`12` samples/eval, max `2.67 s`) + `isFatalCdpError` propagation.
- **L1 (`antigravity/gemini-pro-orchestrator-neon` `high`):** `APPROVE` — `team2-s6-final-l1-neon-r2.md`, `team2-s6-qb-fade-l1-neon.md`, `team2-s6-qb-clamp-l1-neon.md`, `team2-s6-trailing-pause-l1-neon.md`, `team2-s6-qb-focus-l1-neon-r2.md`, `team2-s6-v-tests-l1-neon.md`, `team2-s6-probe-perf-l1-neon.md`.
- **L2 (`claudeAgent/claude-opus-5-5` `high`, `perceptualChecked: true`):** `APPROVE` — `team2-s6-final-l2-opus-r2.md` + `team2-s6-qb-focus-l2-opus.md` (thread `thread:delegated-task:command%3Amcp%3Ac3b87196-2837-46f7-a9c5-335e348e9bdd%3Adelegate-task%3Ateam2-s6-qb-focus-l2-opus-confirm`, 0B/0M/0 regressions; `40/40` golden match confirms zero visual change).
- **Integration Handoff:** Re-pack `dist/` (`engine/ink.js`, `tools/lint.mjs`) & run final 42/42 sweep.
