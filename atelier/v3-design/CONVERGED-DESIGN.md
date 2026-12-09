# Fable v3 Converged Architecture

**Baseline locked:** `ff7d90e` (tag `fable-v2-overhaul-lock`, `plugin-fable/` at `9b74a1d`).
**Committee inputs:** 3-lab `/committee premium` roast — Google (`committee-1`, Orchestrator Carbon high, w=0.2), Anthropic (`committee-2`, Claude Fable 5.2 high, w=0.4), OpenAI (`committee-3`, GPT-6.2 Astra high, w=0.4). All 3 converged on the same 5 core defects and a clean 4-stream v3 architecture.

---

## 1. Converged Design Decisions & Trade-Offs

### Pillar 1 — Cohesive Overprint Surfaces, Headless `L.table`, & Generic Geometry (`theme.js`, `fable.js`, `kit.js`)
1. **Kill coarse default halftone on pale fills (`theme.js:155`):**
   - Replace coarse `pitch: 12` dot grids on default `tone < 1` fills with a clean Overprint fine ink wash (solid low-opacity ink through subtle paper/plate grain — **must pass a 5 s H.264 shimmer check**; if wash shimmers, fall back to clean tint / paper+rule). Keep coarse halftone dots only when explicitly opted in via `screen: 'dot'`.
   - Remove the `L.chip` blurry paper-hole patch hack (`theme.js:306`) where no longer needed by coarse dots; keep clean high-contrast legibility on `L.chip`.
2. **Re-engineer Overprint `L.texture` & `L.shine` (`theme.js:806-890`):**
   - Stop stamping vector-clipart polka dots (`circleD`), plastic `tex: null` ellipses, and uniform butt-cap stripes (`stuff.png` STONE/CLOTH/STEEL).
   - Route `L.texture` (`scuff`, `stipple`, `grain`, `hatch`) and `L.shine` through true Overprint printmaking marks (ink grain + organic tapered/contour-following strokes + irregular polygonal grit).
   - Keep `L.shine` strictly for genuinely glossy/wet/metallic surfaces — never matte stone or organic cells.
   - Fix `L.within` / `L.lens` clipping cleanly and ensure `textOnFigure` / `textOnLine` work with all new primitives.
3. **Headless native `L.table(S, spec)`:**
   - Signature: `L.table(S, { cols, rows, x, y, colW, rowH, index, header, size, align, pad })` — **draws nothing up front** (like `L.row` and `L.eqRow`), measures headers & cells, and returns:
     - `{ box, cols, rows, headerBox, drawHeader(opts), row(r), cell(r, c), draw(opts) }`
     - Each `row(r)` has `{ box, draw(opts) }`; each `cell(r, c)` has `{ box, text, draw({ kind, dx, dy, color, text, tone, rule }) }` supporting clean Overprint cell styles:
       - `'plain'` (clean paper + crisp horizontal rule — default)
       - `'key'` (flat solid pink/violet pill or tag, crisp white/paper text)
       - `'wash'` (subtle flat tint for highlighted row/column/cell — NO coarse dots)
       - `'ghost'` (dashed empty slot showing where a row moved from)
       - `'missing'` (clean framed `NaN` / empty indicator)
   - **Variability rule:** `L.table` handles geometry & clean Overprint typography ONLY — zero canned groupby/join/chi-square animations so authors retain 100% choreography freedom.
4. **Two compact generic primitives (zero domain lock-in):**
   - `Fable.geo.cam3d({ yaw, pitch, roll, cx, cy, k, persp })` (~40 lines: Rodrigues rotation `rot(p, axis, deg)`, `project([x,y,z]) -> [sx, sy, depth]`, `splitDepth(pts3d)` for front/back ring & curve occlusion — generalized from G1/G2!).
   - `K.tweenBox(boxA, boxB, u, lift)` — smooth arc-lifted interpolation between two layout boxes (`{ x, y, w, h, cx, cy }`) for flying table rows, image patches, or cards.
5. **What NOT to build:** No domain templates (`L.tcell`, `L.wing`, `L.dataframeGroupby`, `L.gimbal`), no WebGL/Canvas replacement of SVG, no auto-animated table widgets.

### Pillar 2 — Multi-Video Series + Opt-In Learner Profile (`kit/tools/series.mjs`, `kit/tools/profile.mjs`, `bin/fable`, `film.html`, `plan.mjs`)
1. **Multi-video Series (`fable series ...`):**
   - Stored in `<project>/series/<slug>.json`: `{ series, topic, episodes: [{ part, id, title, question, path, status, termsTaught, durationSec }], toy, hero, openLoops: [{ text, closedBy }] }`.
   - Optional shared helper file `<project>/series/<slug>-shared.js` automatically loaded by `kit/film.html` when `Fable.film({ series: '<slug>', part: N, use: ['...'] })` is declared, so multi-episode series share exact toy data and hero drawing functions without copy-paste drift.
   - CLI subcommands:
     - `fable series init <slug> --topic "..." --parts "Q1|Q2|Q3"` (creates `series/<slug>.json` + scaffolds episode stubs or plan)
     - `fable series show <slug>` (prints episodes, toy/hero, terms taught, open loops)
     - `fable series record <slug> --part N --id <filmId> [--terms a,b] [--loop "..."] [--close-loop "..."]`
   - Widen `plan.mjs` `RANGE.secs` from `[90, 240]` to `[75, 300]` per episode (keeping each episode tight and watchable; big topics split into 2–4 connected episodes instead of 10-minute monoliths).
2. **Opt-In Learner Profile (`fable profile ...`):**
   - Zero-dep Node JSON at `~/.fable/learner.json` (overridable via `$FABLE_HOME` or `--profile <path>`).
   - Schema: `{ knows: { concept: 0..3 }, anchors: [], prefers: [], confusions: [], history: [], voice, theme }`.
   - Read-only importer `fable profile import-vizos` (and automatic read-only fallback on `fable profile show` when `~/.fable/learner.json` is absent and `~/.viz-os/learner.yaml` exists) — parses `knows`, `anchors`, `prefers`, `confusions`, `voice` with pure JS (zero PyYAML dep) and **NEVER writes to `~/.viz-os/learner.yaml`**.
   - CLI subcommands: `fable profile show`, `fable profile knows <concept> <0|1|2|3>`, `fable profile note --topic <t> --note <n>`, `fable profile import-vizos`.
   - **Cold-run hygiene:** `fable` never reads `~/.fable/` during `check`/`build` unless `--profile` is passed, and cold-run agents (`--no-profile` / `fable-author`) stay 100% clean. When a user profile IS active:
     - `SKILL.md` asks one compact 3-item pre-flight probe (only consequential unknowns not already in profile; skipped on `"just build"`): prior rungs, toy domain/anchor, single film vs 2–3 part series.
     - Concepts with `knows >= 2` collapse to a 1-beat visual recall instead of re-teaching from scratch.

### Pillar 3 — Recursive Self-Improvement Loop (Generic Primitives Only — Variability Protected) (`kit/tools/harvest.mjs`, `bin/fable`)
1. **Half A — Generic Primitive Harvest (`fable harvest <id>`):**
   - Authors optionally tag reusable, domain-free helpers inside `films/<id>.js` with `/* @harvest <name>: <one-line generic contract> */`.
   - `fable harvest <id> [--dir <project>]` extracts tagged function bodies cleanly into `<project>/atelier/harvest/<id>-<name>.js` and appends/updates `<project>/atelier/harvest/queue.md` (status: `proposed`, source film, line range, contract, domain count).
   - **Hard variability gate:** Rejects or flags domain-specific silhouettes/nouns; promotion into `plugin-fable/kit/` happens ONLY via human review on a dedicated `fable/<topic>` branch after 2+ unrelated domains prove the primitive genuinely lifts craft without homogenizing films. Runtime commands NEVER write inside `plugin-fable/` (keeps `smoke.sh` clean!).
2. **Half B — Agent Field-Notes Log (`fable note ...`):**
   - `fable note --kind <kit|lint|doc|motion|build> --ref <rule-or-api> --at <film:shot.beat> --text "<concise observation & fix idea>" [--notes <path>]`
   - Appends a deduplicated 1-line fingerprinted entry (`- [xN] <kind> | <ref> | <at> | <text>`) to `<project>/atelier/FIELD-NOTES.md` (or `~/.fable/field-notes.md` when `--global`), capped at 80 open entries by incrementing `[xN]` on matching `kind|ref`.
   - Designed for periodic human/team triage (daily/weekly) to catch friction invisible from watching the final MP4.

### Pillar 4 — Lint Precision, Warning-Fatigue Fix, Motion & Editing Polish, & Crisp Instructions (`film.js`, `film.mjs`, `plan.mjs`, `*.md`)
1. **Fix pre-voice vs post-voice mid-beat overlap hole (Backlog #14):**
   - In `filmBeatLint` (`film.js:735`), evaluate full collisions (`textOverlap`, `textOnLine`, `textNearLine`, `textOnFigure`, `cutText`, `offStage`) at set-progress samples `[0.25, 0.5, 0.75]` plus active `set` midpoints — independent of voice length — so row-merge crossings (like `T1`'s `20.1 home1`) FAIL pre-voice reliably.
   - Skip linting invisible `alpha < 0.05` text/strokes (`c.dim(0)` ghost collisions).
   - Calibrate `TIMING.wps` from `2.4` → `2.9` so pre-voice estimates track Kokoro voice closely.
2. **Eliminate warning fatigue (353 noisy warnings → crisp signal):**
   - Exempt `offCentre` / `tooSmall` at `cam.z === 1` when the overall stage `rec.box` is centred and spans `>= 48%` of frame (light-walk exemption), and summarize any remaining framing hints into a single compact `scale:` line instead of flooding `MAX_LINES = 40` and burying `edgeSliver` / `saidNotShown`.
3. **Editing & visual polish upgrades:**
   - **Focus-tied callout labels (`tie: 'hero'` on `c.part`)**: lets pointer labels inherit their subject's focus state without dimming to `0.3` alpha or burning `topLit: 2`.
   - **Cross-scene continuity helper (`c.carry(fromBox, toBox, q)`)** or smooth entry glide so persistent objects don't teleport awkwardly across cuts.
   - **Multi-shot `fable strip` on ONE warm Chrome:** support `fable strip <id> s1,s2,s3` AND `fable strip <id> --moving` (auto-renders a single motion contact sheet of all moving shots in one Chrome launch!).
4. **Instructions tightening (Neon high — AFTER Streams A+B freeze APIs):**
   - Update `SKILL.md`, `AUTHOR.md`, `ADV.md`, `README.md`, `agents/fable-author.md`, `agents/fable-critic.md` to cleanly document:
     - `L.table`, upgraded Overprint surfaces (removing the contradictory `L.shine` on rough/organic things), `Fable.geo.cam3d`, `K.tweenBox`, `tie`, `c.carry`.
     - Multi-shot `fable strip --moving`, `fable series`, `fable profile` (opt-in, cold-run clean), `fable harvest`, and `fable note`.
     - Fix `fable-author.md` missing `strip` step.
     - Keep docs crisp, non-contradictory, and strictly within `.studio/manifest.json` ceilings (`studio guard check-docs` PASS!).

---

## 2. Clean Implementation Stream Split (Zero File Overlap)

1. **Stream A — Opus 5.5 Worker A (Surfaces, `L.table`, `Fable.geo.cam3d`, `K.tweenBox`):**
   - Owns: `plugin-fable/kit/looks/riso/theme.js`, `plugin-fable/kit/kernel/fable.js`, `plugin-fable/kit/kernel/kit.js`, `plugin-fable/test/table.test.mjs`, `plugin-fable/test/real.test.mjs`.
   - Must also render before/after probe frames (`atelier/probe-v3/surfaces.png`, `atelier/probe-v3/table.png`, and a 5 s H.264 clip verifying zero shimmer on `wash`).
2. **Stream B — Opus 5.5 Worker B (Lint, Timing, `tie`/`carry`, Multi-Strip, Series/Profile/Harvest/Notes CLI):**
   - Owns: `plugin-fable/kit/kernel/film.js`, `plugin-fable/kit/film.html`, `plugin-fable/kit/tools/film.mjs`, `plugin-fable/kit/tools/plan.mjs`, `plugin-fable/kit/tools/series.mjs`, `plugin-fable/kit/tools/profile.mjs`, `plugin-fable/kit/tools/harvest.mjs`, `plugin-fable/bin/fable`, `plugin-fable/test/motion.test.mjs`, `plugin-fable/test/v3-cli.test.mjs`, `plugin-fable/test/smoke.sh`.
3. **Stream C — Fable 5.2 (Lead Integration, Visual Art Direction & Verification — runs once A + B land):**
   - Reviews & polishes A + B's code, inspects every probe PNG & 5 s H.264 clip with its own eyes, tunes Overprint aesthetics so surfaces & tables genuinely feel printmade, runs `studio verify unit`, and confirms all 4 approved examples (`spread`, `least-squares`, `softmax`, `dogma`) pass `0 fail`!
4. **Stream D — Orchestrator Neon high (Instructions & Subagents — runs once Fable 5.2 freezes the v3 APIs):**
   - Owns: `plugin-fable/SKILL.md`, `plugin-fable/AUTHOR.md`, `plugin-fable/ADV.md`, `plugin-fable/README.md`, `plugin-fable/agents/fable-author.md`, `plugin-fable/agents/fable-critic.md`, `plugin-fable/kit/template/film.js`.
   - Gate: `studio guard check-docs` PASS + `studio verify unit` PASS.
5. **Alternative Review Gate (GPT-6.2 Astra high — independent pre-lock audit):**
   - Adversarial check of the full Fable v3 diff (`ff7d90e..HEAD`) against this converged design, verifying zero regressions, variability protection, clean cold-run isolation, and zero runtime writes into `plugin-fable/`.
6. **Dry-Run Cold Validation on Fable v3 (3 brand-new topics, 1080p voiced MP4s):**
   1. **Chi-square test** (Opus 5.5 med + Neon high — tests `L.table` + statistical visual intuition)
   2. **How embeddings are formed for images** (Opus 5.5 med + Neon high — tests visual patches → vector space + learner profile knows `dot_product`!)
   3. **Poisson distribution** (Opus 5.5 med + Neon high — tests random arrival process + discrete histogram + multi-episode series hook!)
