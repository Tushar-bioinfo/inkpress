# Inkpress `/ink-video` Studio Ledger (Studio v4)

> **Purpose:** Compact living ledger (`<= 120` lines, `<= 20,000 B`). State lives in `.studio/manifest.json` (`studio.manifest/2`).
> **Repo:** `inkpress`, branch `version-2`. **Branch 2: GATED** until Branch 1 user sign-off.

---

## 1. Studio v4 Topology (Permanent)

| Role | Count | Rule |
|---|---|---|
| Coordinator | 1 | The invoking session. Plans waves, writes briefs, runs `studio` checks, talks to the user. |
| Workers | `<= 3` at once | Short-lived. Max **2 heavy** (Chromium / render). 2+ parallel writers each get an `isolation: "worktree"` checkout. |
| Reviewer | 1 per wave | Fresh session, never the author. |

- **Retired for good (no flag):** Delegator, Team 1–3 Orchestrator and Integration persistent threads; delegate-first rule; thread receipts.
- **Rotation is advisory:** `studio status` warns at `250` items. No `contextPct` block.
- **Retired state:** `docs/branch1/STUDIO-STATE.json` and `tools/studio-guard.mjs`.
  Replaced by `studio verify | approve | correct | guard check-scope | gate --decision`.
- **Intent lock:** `.studio/NORTH-STAR.md` (SHA-256 in `.studio/manifest.json`) + append-only `.studio/DECISIONS.md` govern all sprints.
  Briefs stay `<= 8` write files (`limits.maxWriteFilesPerBrief`) and list `WRITES:`, `DONE:`, `VERIFY:`.
- **Checks and decisions:** named in `.studio/manifest.json` `checks` (argv, no shell) and `decisions`
  (`engine-merge` needs `unit`, `temporal-lint`, `pack`; `scene1-signoff` needs `scene1-probe`, `cut-strip`, `temporal-lint`, owner `user`).

### Worker model routing (never swap a named model)

| Use | Model |
|---|---|
| Creative head, hard visual or story styles, repeated rejections | `claudeAgent/claude-opus-5-5` `xhigh` |
| Workshops, specimens, L2 perceptual review | `claudeAgent/claude-opus-5-5` `high` / `medium` |
| Bounded code / engine / CLI / audio / lint / doc workers, debugger, L1 reviewer | `antigravity/gemini-pro-orchestrator-neon` `high` (`medium` minor) |
| High-level reviews only (L3); check Codex **5-hour** limit, not weekly | `codex/gpt-6.2-sol` `high` |
| Research | `antigravity/gemini-4-neon` `high` |
| Deadlock advisor only | `claudeAgent/claude-fable-5-2` `high` |
| Gate B cold test | `antigravity/gemini-4-hydrogen` `high` |
| Exception-only auditor | `claudeAgent/claude-haiku-5-5` `xhigh` |

## 2. Review Cadence (target `<= 8` reviews/sprint; was `38+`)

| Tier | When | What |
|---|---|---|
| **L0** | `<= 3` files, stakes 0–1, non-visual, non-seam, read-only | Proof only: the check passes. |
| **L1** | Once per wave | Fresh reviewer on `<waveBase>...HEAD`. |
| **L2** | Before human sign-off | `claude-opus-5-5` `high` on the cut-boundary filmstrip (`ink video verify --strip` -> `out/stills/cut-strip.png`) AND a playable Scene-1 voiced clip. |
| **L3** | Manual, or stakes 2 with no executable check | `<= 1` per sprint, economical board. |

- Max **1 follow-up round**, then the human decides.
- A **major** finding must cite `file:line` plus a failing command or a frame timestamp. Otherwise it is a non-blocking note.

## 3. Compute Budget (`computeBudget`)

- VM: `6` vCPUs, `11 GiB` RAM. Keep `>= 2 GiB` free (`MemAvailable >= 2048 MB`). Max **2 heavy workers**.
- Pure-Node tests: `node --test --test-concurrency=6`.
- Chromium tests and renders: override the `tools/chrome.mjs` default (`1`) with `INKPRESS_MAX_BROWSERS=3`
  (burst `4` when `MemAvailable >= 4.5 GiB`), `--test-concurrency=3` (`4` burst), `3–4` parallel render workers.

## 4. Standing Rules (Never Regress)

- **Optimal plugin writing:** every plugin skill, doc, spec and prompt is single-source, tight and generalizing.
  Replace or tighten in place with zero quality or signal loss. Never pile new rules onto stale text. Never hardcode single-topic transcripts or engine internals.
- **Generalize every fix** to engine, asset library, `plugin-video/` and linters. Zero one-off or hard-coded fixes for cited examples
  (`GD`, `Bayes`, `η`, `P(sick|+)`): fresh cold agents must get the upgraded behavior on unseen topics from packed `dist/inkpress/skills/`.
- Never edit `dist/inkpress/` directly. Never touch `viz-vid`, `viz-os` or `~/.viz-os/learner.yaml`.

## 5. Locked Baseline Decisions (Never Regress)

- **Oil-pastel, nothing behind text (v3):** `paintPastelBg` (`engine/riso.js`) at `pi = 0.42`, no calm band (`figs: []`), plate frame in `pen: "crayon"`.
  Invisible `S.plotBox` (real `S.table` / cards / blocks / beam stay). Night large non-wash solid crayon fills `0.5×` / `0.72` op (`0.43` card/plate shadows).
- **Math (`1B + C1-0` + `S1`):** `Shantell Sans 600` digits / operators / brackets / `\mathrm`; `KaTeX_Math 400` italic `.mathnormal`;
  `KaTeX_Math 700` italic `.boldsymbol` (`0.34em` comma spacing). Warm ink `#3A2766` rose / `#F5EAD3` night.
  `#crayon-c1-0` SVG wax-crayon filter (`#crayon-c1-sm` small/faded text; `--ink-glow` in Night).
- **Default pen and fill:** soft 4B sketch/crayon pen (`exact: true` in `reg: true`, dashed sketch paths) + `fill: 'crayon'`
  (`mis: 0` in `reg: true`, Night `C1` velvet cross-grain) across engine, `forms/`, `patterns/`. Felt (`pen: 'felt'`) opt-in only.
- **Trap/rejection (`4A`) and camera (`5A+`):** opposer-hue `c2` crayon strike above readable `70%` digits + bare `L3` `c2` tag (`zOcclusion: 0`).
  Steady hand, deeper detail/tail pushes, optical centering, stationary plate frame (`A -> B -> A`).
  Sprint 4 gate asked to remove `X` and the overused strike; Sprint 5 packed docs use the margin bracket (`noCrossOrStrike`).
- **L3+ class (`6A+`) and composition:** notebook texture, varied layouts, zero `16:9` stretching, mobile `Expand >= 820 px`.
  Solo hero first-class; sequential `retire` / `replace` / `solo`; `wireframeTextBox: 0`.

## 6. Approved Specs (`approvedSpecs`, user-locked)

- `docs/branch1/user-coauthored-scene-draft.md` (story): warm friend-over-coffee rhythm, real terms unpacked generously.
  Beats `30–65` words, `1.50 s` gaps, `[pause 0.7]`. BINGO rule (zero unshown mental math). Micro-mechanism cutaways (`e^x` ramp).
  Formula-first provenance + 4-angle transfer. 5-move beat structure + 3 golden specimens.
- `docs/branch1/user-visuals-locked.md` (visuals, Sprint 4 W1, 2026-11-27): theme-keyed focus (`live: 1`, scale `1.0`).
  Rose hue-preserving duotone; Night `N3b` + `G4`/`G2`/`G3`; ring kill (no `pState.box` autoGlow); `L3` bare type + `S1`.
- `docs/branch1/user-audio-locked.md` (audio): `calm-tutor` Kokoro `af_heart`, `rate: 0.87`, `leadSec: 0.30`, `holdSec: 1.50`,
  `resultHoldSec: 1.70`, `predictHoldSec: 5.50`, `computeHoldSec: 6.50`, adaptive `[112, 155]` WPM (target `135`).

- Story lints: `static-table-causal-claim`, `mechanism-cutaway-present`, `formula-provenance-missing`, `four-angle-coverage`, Gate 6 `zeroImagination`.
- Visual lints: `textBackdrop`, `greekFallback`, `nightFillStrength`, `focusMaxScale: 1.0`, `focusNoBlur` (Rose only), `roseHueKept`,
  `roseNoFlip`, `focusPaletteOnlyLive`, `noContainerGlow`.
- Sprint 5 look (current packed docs): Rose = 4 duotone pens only (`rosePensOnly`); Night = N1 quiet halo (`nightNoShimmer`, `nightNoBreathe`);
  wrong answers = `c2` margin bracket, max 1/scene (`noCrossOrStrike`).

## 7. Sprint History (Branch 1 not signed off; Branch 2 GATED throughout)

- **Sprint 1:** workshops locked the 3 approved specs above.
- **Re-Gate B, 2026-11-26:** 4 cold clips (GD Rose, Bayes Night), `0/0` lint, `41/41` suites, `40/40` golden, `-3,037 B` docs.
  REQUEST CHANGES; user paused ~50×. Rose black-layer / dark flip, Night stadium ring, unused space and small text, missed glow links.
- **Sprint 4 plan (W1–W6):** W1 glow/duotone + ring; W2 clause-synced glow + dim + zoom; W3 canvas space + larger type;
  W4 copywriter audit + learner profile; W5 rate `0.87`, Cloud Run `--target-bytes 19300000`; W6 speed research.
- **Sprint 4 Re-Gate B, 2026-11-27:** `94a6302`, `41/41` suites, `40/40` golden, `-1,413 B` docs; 4 cold clips (L2 Rose, Softmax Night) `0/0` lint.
  REQUEST CHANGES: between-cut color/state reversion; Rose dark purple; over-lit focus, lost camera flow; overused strike; filled-space redesign; remove `X`.
- **Sprint 5, 2026-11-28:** `0f8cafa`, `42/42` suites, `40/40` golden; 5/5 cold runs (Half-Life Rose, Bloom Night, Simpson Rose) `0/0` lint, `0` `X` / dark flips / rings.
  REQUEST CHANGES: deeper script and pacing (story-writer workshop, then text-only cold script runs); question cards rushed;
  over-glow + missed glow on spoken parts and links; Rose `2.5 px` blur too harsh.
- **Sprint 6 plan:** fix Sprint 5 L2 defects (mid-beat raw `\tfrac{1}{2}` leak, cut-off hook text, stray blue line, inline `[` vs tall R3 bracket)
  and CLI friction (`--first 1`, `--rate` with `adaptiveWpm`, `verify` Chrome-lock default).
- **Sprint 6:** `6f79f4c` (reviews bound in `7237ab3`). Commit subject: `42/42` suites, `389/389` tests, `40/40` golden. User verdict not recorded here.

- Re-Gate B (2026-11-26) screenshots: `/home/tusharsingh/.t3/userdata/attachments/thread-mcp-cc08a8c4-f9ec-4888-b0f7-4cbc911c6ff9-integ-regate-b-user-review-v1-0-*.png`.
- Sprint 4 Re-Gate B screenshots: `/home/tusharsingh/.t3/userdata/attachments/thread-mcp-7882bac9-dd55-441b-8676-c3fc97766341-integ-s4-regate-b-user-review-v1-*.png`.

## 8. Current Work: Arch Re-Do (Studio v4)

- Subset seam in engine + CLI; `ink video verify --strip` cut strip; temporal lints (`tools/lint-temporal.mjs`); `## Runtime Signatures` docs floor;
  state consolidated into `studio.manifest/2`. Branch 2 stays **GATED**.
