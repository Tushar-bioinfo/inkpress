> **STALE / SUPERSEDED (Historical V2/V3 record only):** Do NOT use visual rules here. Source of truth: [ORCHESTRATOR-HANDOFF.md](../v4-pilot/ORCHESTRATOR-HANDOFF.md) & [HANDOFF-v4-style.md](../v4-pilot/HANDOFF-v4-style.md).

# Inkpress V2 Program — Master Goals, Architecture & Execution Ledger

**Owner Mission:** *"Lets build something which can help people learn easily. It's for a cause — even a single person who can learn is a cause helped."*

**Program Status:** **COMPLETE (All Gates Passed — Triple GPT-6.2 Sol Medium/High `APPROVE` + Claude Opus 5.5 High Visual `APPROVE` + Full Pure-Node & Chrome Parity Green)**

## 1. Non-Negotiable Golden Rule (Codified in `DESIGN.md`, `plugin/SKILL.md`, `plugin-lesson/SKILL.md`, `plugin-motion/SKILL.md`)

> **Law 0 — Few words, many facts (Visually Information-Rich Despite Minimal Text):**
> Keeping visible prose minimal NEVER means minimal information. Every visual must carry a complete, self-sufficient teaching message through **rich, crisp, registered structural detail** (`S.g({ reg: true })`, zero offset/wobble in the Instrument register), deliberate visual cues, layered anatomy, and clear causal motion — never bare shapes, empty diagrams, or sloppy low-quality wobble/offset fills that starve the viewer of meaning.

---

## 2. Core User Requirements Checklist

- [x] **Role & Team Topology:** Main Orchestrator coordinated **3 Neon Orchestrators** (`gemini-pro-orchestrator-neon`), independent **GPT-6.2 Sol High/Medium** code reviewers (`codex` / `gpt-6.2-sol`, fresh reviewer per re-review), and **Claude Opus 5.5 High** (`claudeAgent` / `claude-opus-5-5`, `effort: "high"`) as creative director & visual reviewer.
- [x] **Gate 1 — Non-Visual Reports via `$committee (mid)` (`PASS_WITH_CHANGES`, 3/3 unanimous):**
  - Ran `gemini-v1/reports/01-architecture-and-optimizations.md` (+ audits/benchmarks) through `route.py committee mid` (`Claude Opus 5.5 xhigh`, `Gemini 4 Neon high`, `GPT-6.2 Sol xhigh`).
  - Synthesized in [committee-nonvis-verdict.md](committee-nonvis-verdict.md).
- [x] **Gate 2A — Visual Creative Direction via Claude Opus 5.5 High (BEFORE visual building):**
  - Inspected 13 rendered images (`ref/` targets + `gemini-v1/` renders), `DESIGN.md`, `yt-visual-grammar.md`, `detail-net.js`, `detail-tissue.js`, `ink.js`.
  - Authored 575-line visual blueprint [opus-creative-direction.md](opus-creative-direction.md) defining Law 0, Two Registers (Print vs Instrument), 5-width stroke scale, 3-plane depth, 12-item precision micro-kit, 11-verb pure SVG cue engine, 3-LOD component registry, 8 flagship assets, and 3 showcases.
- [x] **Gate 2B — Animation & Composable Engine Brainstorm via `$committee default` (`budget`, 3/3 unanimous):**
  - Ran `route.py committee budget` (`Claude Opus 5.5 high`, `Gemini 4 Neon high`, `GPT-6.2 Sol medium`) synthesizing Manim, Motion Canvas, Explorable Explanations, Observable/D3, and `yt-visual-grammar.md` into [committee-visual-brainstorm.md](committee-visual-brainstorm.md) and unified spec [v2-visual-engine-spec.md](v2-visual-engine-spec.md).
- [x] **Wave 2 — Engineering & Optimization Builds (2 Neon Orchestrators + GPT-6.2 Sol High/Medium Reviewers):**
  - **Neon Orchestrator 1 (Engine, Chrome/OOM, Bundler & Renderer):** Fixed CDP timeouts, kernel-backed browser locks (Linux abstract Unix socket + POSIX `flock` fallback), Linux `--disable-gpu` headless screenshot deadlock, `LOOKS.plate.usesInkBox = false`, `S.g` inheritance, `S.axes` zero-span, DOM/LRU/sticker decode readiness (`frameReady`/`pendingAssets`), `ABLOCK.net` per-block dims, `workGeo` `n>=4` preserving `n<=3` layout, `pickBeatStillTime` opaque hold window, 4-font subsetting & dependency pruning in `cli/bundle.mjs`, atomic `flock` `appendRuns()` in `cli/build.mjs`, and `cosine` starter normalization. **GPT-6.2 Sol Medium Final Verdict: `APPROVE` (`8/8` `engine-opt` + `26/26` `lesson`).**
  - **Neon Orchestrator 2 (CLI, Discovery, Token Efficiency, Docs & Tests):** Implemented progressive-disclosure `cli/catalog.mjs` (`--intent`, `--list`, `--inspect`, `--scaffold`, `--budget-check`), fixed `cli/main.mjs`, `cli/meta.mjs` (kept relative tours + ID checks), `cli/pick.mjs`, `cli/init.mjs` (`--slot`), `cli/lesson-lint.mjs` (`--strict-v8`), `cli/kit.mjs` fast paths, `cards/index.md` + compact cards (`-67.1%` on `slot.md`), and consolidated skill docs (`-39.1%`, `-21,797 B` combined, zero `gemini-v1` imports). **GPT-6.2 Sol Medium Final Verdict: `APPROVE` (`9/9` `catalog-cli` + `5/5` `profile`).**
- [x] **Wave 3 — Detailed Visual Assets & Composable Cue/Animation Engine (3rd Neon Orchestrator + Opus 5.5 High Visual Review + GPT-6.2 Sol Medium Review):**
  - Codified **Law 0** & **Two Registers** in `DESIGN.md` and skill docs.
  - Built `engine/micro.js` (12 precision Instrument-register primitives + collision-aware `M.label`), `engine/cue.js` (11-verb pure declarative SVG cue engine: `appear`, `disappear`, `fade`, `scale`, `glow`, `spotlight`, `mark`, `annotate`, `cross`, `travel`, `morph` with strict `A -> B -> A` determinism, chronological queuing, exact sweep-line concurrency, literal numeric `carry` ban), `engine/comp.js` (3-LOD `s/m/l` registry with scale-invariant stroke compensation, curved/compact SVG path length reveal, and `rose`/`night` focus lifting), and all **8 flagship components** (`rocLinked`, `bayesPopulation`, `convWindow`, `tissueSpecimen` + real `48×48` geometry-rasterized `tissueChannels()`, `basisWarp`, `attentionGeometry`, `toggleSwitch`, `phasePortrait`) with `<= 15`-line `.card.md` cards.
  - Built 3 cross-domain showcases (`showcase-a-screening.html`, `showcase-b-pathology.html`, `showcase-c-conv-reuse.html`), `golden-sheet.html`, `RECOMPUTE-TABLES.md`, and `render-v2-shots.mjs` (37 PNGs rendered with `0` console errors).
  - **GPT-6.2 Sol Medium Final Verdict: `APPROVE` (`7/7` `v2-visual-engine`).**
  - **Claude Opus 5.5 High Visual Sign-Off ([opus-wave3-visual-review.md](opus-wave3-visual-review.md)): `APPROVE`** — every single one of 11 items improved (`3.8`–`4.4 / 5`, zero scores `< 3`); the single blocking condition (Showcase B & C title clipping by `M.knockout` top edge) was fixed, re-rendered, and visually verified unclipped.
- [x] **Wave 4 — Integration Wiring, Single Repack & Full Verification:**
  - Wired `engine/micro.js`, `engine/cue.js`, `engine/comp.js`, and all 8 `engine/comps/**/*.js` into `cli/kit.mjs`, `cli/catalog.mjs` (`--list comps|cues|all`, `--inspect comp:<id>|cue:<verb>|micro:<prim>`), and `fig.html`.
  - Ran single centralized `node tools/pack.mjs` into `dist/inkpress/`.
  - Verified full pure-Node suite (`553+` tests across `engine-opt`, `catalog-cli`, `v2-visual-engine`, `tiles-*`, `detail-*`, `lesson`, `profile`, `openings`, `forms1..3`, `patterns`, `story`, `recipes`) AND all 7 legacy Chrome parity suites strictly sequentially (`badges 4/4`, `overlay 2/2`, `room 3/3`, `scale 2/2`, `tour 7/7`, `tools 17/17`, `cli 14/14`), plus packed launcher smoke test.
  - Updated `gemini-v1/index.html` and verified `0` stray Chrome processes & zero `git commit`/`git push`.

---

## 3. Operational Guardrails (All Honored)
1. **VM OOM Safety (`11 GiB` RAM, `0 B` swap):** Strictly 1 Chrome process at a time (`TMPDIR=/tmp`, explicit timeouts). Zero OOMs across the entire program.
2. **Disjoint File Ownership:** Strictly enforced across all 3 Neon Orchestrators.
3. **Evidence Over Claims:** Every test suite re-run after edits; rendered PNGs visually inspected via `read_file`; fresh reviewers per re-review.
4. **No Git Commit / No Git Push:** Workspace left uncommitted and ready for user review.
