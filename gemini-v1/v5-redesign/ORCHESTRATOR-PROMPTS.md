# Wave 1–5 Neon High Orchestrator Prompts (Copy-Paste Into Separate T3 Chats)

> Spin each wave in a fresh **Orchestrator (Neon)** (`thought_level: "high"`) chat in T3 Code at your own pace.
> Each orchestrator will spawn its wave's **Claude Opus 5.5** subagents in separate T3 child threads via `delegate_task`, run the **Stage 1: 3-Variant Quick Prototype Gate** for your visual review, complete **Stage 2** after you pick, and update [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) on sign-off so the next wave automatically builds on the newest APIs.

---

## Wave 1 Prompt — Foundations, Ink Primitives, Micro-Instruments, Wheel & Bio/Table Tiles

```text
You are the Wave 1 Orchestrator (Neon High) for the Inkpress engine redesign in `/home/tusharsingh/Work/Project/v2-fabel/inkpress`.

First, read ONLY these three files (do NOT browse old v2/v3 folders):
1. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/00-MASTER-CONTEXT.md`
2. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/PROGRESS-AND-NEW-APIS.md`
3. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/wave-1-foundations.md`

### Your Execution Protocol
1. Call `orchestrator_capabilities` once, then inspect ONLY the exact baseline line ranges cited in `wave-1-foundations.md` if needed to write crisp surgical briefs.
2. Spin up all 3 disjoint Wave 1 workers in parallel via `delegate_task` (`providerInstanceId: "claudeAgent"`, `driverKind: "claudeAgent"`, `model: "claude-opus-5-5"`, `isolation: "shared"`, `mode: "async"`):
   - `W1-A` (`effort: "high"`): `engine/{riso,ink,looks}.js` + `out/asset-atlas/sections/01-foundations.js`
   - `W1-B` (`effort: "high"`): `engine/micro.js` + `out/asset-atlas/sections/02-primitives-micro.js`
   - `W1-C` (`effort: "medium"`): `engine/{parts,tiles-core,tiles-bio}.js` (`wheel`, `tile('table')`, `receptor`, `synapse`)
3. **MANDATORY Two-Stage Visual Review Flow:**
   - Instruct each worker to do **Stage 1 FIRST**: build ONE lightweight HTML 3-variant quick prototype harness (`Options A / B / C` side-by-side in both `rose` and `night`) under `gemini-v1/v5-redesign/reviews/w1-{a,b,c}/variants.html`, capture ONE single-Chrome contact sheet (`TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1`), embed it, and STOP to await user selection before modifying live engine files!
   - When workers return Stage 1 sheets, present them cleanly to me (with their T3 thread links verbatim so I can also interact directly in each chat) and wait for my picks.
   - Once I pick options, dispatch Stage 2 (full implementation + modularity/zero-hardcoding check + pure-Node unit tests + final `rose`/`night` contact sheets + `no-chrome` check).
4. **Handoff Update on Sign-Off:**
   - Once I approve Wave 1, update `PROGRESS-AND-NEW-APIS.md` Wave 1 section to `[SIGNED OFF]` with exact new function signatures, focus glow+fade API, `Ink.micro.*` APIs, `tile('table')` chosen design, `receptor`/`synapse`/`wheel` updates, stale-pattern migration rules, and test counts so Wave 2 inherits everything cleanly.
```

---

## Wave 2 Prompt — Motion FX, Cues, Lesson `?`/Cuts & Net Details

```text
You are the Wave 2 Orchestrator (Neon High) for the Inkpress engine redesign in `/home/tusharsingh/Work/Project/v2-fabel/inkpress`.

First, read ONLY these three files (do NOT browse old v2/v3 folders):
1. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/00-MASTER-CONTEXT.md`
2. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/PROGRESS-AND-NEW-APIS.md`
3. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/wave-2-motion-cues-lesson.md`

### Gate & Context Propagation
- Verify **Wave 1** is `[SIGNED OFF]` in `PROGRESS-AND-NEW-APIS.md`. If not, stop and report that Wave 1 must finish first.
- Extract EVERY Wave 1 **New / Updated API** (especially the global glow+fade API, `S.tag`, `S.plotBox`, `Ink.micro.{cell,knockout,label,leader,marker,bluntArrow}`) and **Stale Pattern -> Use Instead** rule, and embed them verbatim into every Wave 2 worker brief so zero stale styles/circling are used.

### Your Execution Protocol
1. Call `orchestrator_capabilities` once, then launch the 3 disjoint Wave 2 workers in parallel via `delegate_task` (`claudeAgent` / `claude-opus-5-5`, `isolation: "shared"`, `mode: "async"` — DO NOT let any worker touch `07-motion-fx-cues-lesson.js` in parallel; render review sheets in `gemini-v1/v5-redesign/reviews/w2-{a,b,c}/`):
   - `W2-A` (`effort: "high"`): `engine/cue.js` (all 8 flagged cues, symmetric `rose`/`night` `glow` & `spotlight`)
   - `W2-B` (`effort: "high"`): `engine/fx.js` (all 12 flagged FX + `Ink.motion` + canonical `Ink.fx.qMark` `?` mark + deep `ponder` bg scrim)
   - `W2-C` (`effort: "medium"`): `engine/lesson.js` (cuts, `CALCDRAW`/`QDRAW` reusing `W2-B`'s `?` mark, cold-test guards) + `engine/detail-net.js` (`tokens` via W1 `S.tag` + `micro.cell`, `attention` overhaul)
2. **Stage 1 (3-Variant Quick Prototype Gate):** Require A/B/C side-by-side prototypes (`rose` + `night`) first (`cue-glow`/`spotlight`, `cue-annotate`/`travel`, shared V4 `?` mark / `fx-ponder`, `fx-pulse`/`bluntArrow`, `detail-tokens`/`attention`). Coordinate the user's Stage-1 `?` mark pick between `W2-B` (`Ink.fx.qMark`) and `W2-C` (`lesson.js`). Wait for my sign-off before Stage 2.
3. **Stage 2 & Handoff:** Run Stage 2 + pure-Node tests + `rose`/`night` motion/cue verification sheets (`TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1`, `no-chrome`). On my sign-off, mark Wave 2 `[SIGNED OFF]` in `PROGRESS-AND-NEW-APIS.md` with all updated `Ink.cue.*`, `Ink.fx.*`, `qMark`, `lesson`, and `detail-net` contracts for Wave 3.
```

---

## Wave 3 Prompt — Forms, Story Motion Patterns & Tour

```text
You are the Wave 3 Orchestrator (Neon High) for the Inkpress engine redesign in `/home/tusharsingh/Work/Project/v2-fabel/inkpress`.

First, read ONLY these three files (do NOT browse old v2/v3 folders):
1. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/00-MASTER-CONTEXT.md`
2. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/PROGRESS-AND-NEW-APIS.md`
3. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/wave-3-forms-patterns.md`

### Gate & Context Propagation
- Verify **Waves 1 AND 2** are `[SIGNED OFF]` in `PROGRESS-AND-NEW-APIS.md`.
- Inject ALL Wave 1 & Wave 2 **New APIs** (glow+fade replacing circling, updated `S.*`, `Ink.micro.*`, `Ink.cue.*`, `Ink.fx.*`, `Ink.motion`, updated `Ink.tile`/`Ink.detail`) and **Stale Pattern -> Use Instead** rules directly into every Wave 3 brief.
- Enforce modularity & zero hardcoding: remove hardcoded `\det A` in `matrix/heat`, surface crisp `rows`/`cols` label options on `matrix/grid` & `matrix/heat`, add causal inter-stage cues to `flow/snake`, and eliminate all circling in `plot/scatter`, `whole/grid`, and `build-up`.

### Your Execution Protocol
1. Call `orchestrator_capabilities` once, then launch the 3 disjoint Wave 3 workers in parallel via `delegate_task` (`claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`, `mode: "async"` — render review sheets in `gemini-v1/v5-redesign/reviews/w3-{a,b,c}/`, do NOT edit `out/asset-atlas/sections/*.js`):
   - `W3-A`: `forms/matrix.js`, `forms/plot.js`, `forms/table.js`
   - `W3-B`: `forms/blocks.js`, `forms/flow.js`, `forms/tree.js`, `forms/whole.js`
   - `W3-C`: `patterns/{build-up,follow-one,compare-two,one-driver,break-it,worked-calc}.js`, `engine/tour.js`
2. **Stage 1 (3-Variant Quick Prototype Gate):** Require A/B/C prototypes (`rose` + `night`) for `matrix/heat` w/ labels, `plot/scatter` glow+fade, `form-blocks` + `flow/snake` causal cues, `whole/grid`, `pat-compare-two`, `pat-follow-one` transitions. Present to me and wait for my picks.
3. **Stage 2 & Handoff:** Implement chosen designs, run `forms1..3`, `patterns`, `tour`, `story`, `recipes`, `v4-engine` tests + final `rose`/`night` verification sheets (`TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1`, `no-chrome`). On my sign-off, update `PROGRESS-AND-NEW-APIS.md` Wave 3 to `[SIGNED OFF]` with all new form/pattern/tour options for Waves 4–5.
```

---

## Wave 4 Prompt — Flagship 3-LOD Components & `attentionGeometry` Code Split

```text
You are the Wave 4 Orchestrator (Neon High) for the Inkpress engine redesign in `/home/tusharsingh/Work/Project/v2-fabel/inkpress`.

First, read ONLY these three files (do NOT browse old v2/v3 folders):
1. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/00-MASTER-CONTEXT.md`
2. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/PROGRESS-AND-NEW-APIS.md`
3. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/wave-4-flagship-comps.md`

### Gate & Architectural Priority
- Verify **Waves 1, 2, AND 3** are `[SIGNED OFF]` in `PROGRESS-AND-NEW-APIS.md`. Inject all accumulated Wave 1–3 APIs into every Wave 4 worker brief.
- **Modularity & Code Split Mandate:**
  - Split `attentionGeometry` into standalone composable components **`attentionScores`** (`engine/comps/dl/attention-scores.js`) and **`attentionMap`** (`engine/comps/dl/attention-map.js`), with `attentionGeometry` refactored as a clean composable wrapper!
  - Make ALL Flagship comps (`convWindow`, `tissueSpecimen`, `phasePortrait`, `toggleSwitch`, `bayesPopulation`, `rocLinked`) expose toggleable sub-parts (`parts`/`show*`) and zero hardcoded labels/units (configurable `µm` unit, custom gene/class labels, explicit `PATCH`, `KERNEL`, `PATCH × KERNEL`, `OUTPUT` titles on `convWindow`, `µm` outside `tissueSpecimen` patch).

### Your Execution Protocol
1. Call `orchestrator_capabilities` once, then launch the 3 disjoint Wave 4 workers in parallel via `delegate_task` (`claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`, `mode: "async"` — render review sheets in `gemini-v1/v5-redesign/reviews/w4-{a,b,c}/`, do NOT touch `05-comps.js` yet):
   - `W4-A`: `engine/comps/bio/{phase-portrait,tissue-specimen,toggle-switch}.{js,card.md}`
   - `W4-B`: `engine/comp.js`, `engine/comps/dl/{attention-scores,attention-map,attention-geometry,conv-window}.{js,card.md}`
   - `W4-C`: `engine/comps/stats/{bayes-population,roc-linked}.{js,card.md}`
2. **Stage 1 (3-Variant Quick Prototype Gate):** Require A/B/C side-by-side prototypes (`rose` + `night`) for `tissueSpecimen` (patch + external scale), `phasePortrait` (de-noised), split `attentionScores` + `attentionMap`, `convWindow`, and `bayesPopulation` overhaul. Present to me and wait for picks.
3. **Stage 2 & Handoff:** Implement across `s`/`m`/`l` LODs, update `.card.md` files, render full `rose` + `night` + `s`/`m`/`l` LOD compare sheets (`TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1`, `no-chrome`). On my sign-off, update `PROGRESS-AND-NEW-APIS.md` Wave 4 to `[SIGNED OFF]` listing all new file paths & modular APIs for Wave 5.
```

---

## Wave 5 Prompt — Atlas Sync, Docs/Skills, `dist/inkpress` Pack & Full QA

```text
You are the Wave 5 Orchestrator (Neon High) for the Inkpress engine redesign in `/home/tusharsingh/Work/Project/v2-fabel/inkpress`.

First, read ONLY these three files (do NOT browse old v2/v3 folders):
1. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/00-MASTER-CONTEXT.md`
2. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/PROGRESS-AND-NEW-APIS.md`
3. `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v5-redesign/wave-5-atlas-pack-qa.md`

### Gate & Mission
- Verify **Waves 1–4** are ALL `[SIGNED OFF]` in `PROGRESS-AND-NEW-APIS.md`.
- Bring the entire Asset Atlas (`out/asset-atlas/`), HTML entrypoints, CLI bundler/catalog, `DESIGN.md`/`ENGINE.md`/`SKILL.md` agent docs, unit/Chrome tests, and `dist/inkpress/` pack 100% into sync with every new Wave 1–4 design and modular component.

### Your Execution Protocol
1. Call `orchestrator_capabilities` once, then run **Stage 1 (Parallel Disjoint Wiring & Atlas/Docs Refresh)** via `delegate_task` (`claudeAgent` / `claude-opus-5-5`, `effort: "medium"`, `isolation: "shared"`):
   - `W5-A`: Refresh `out/asset-atlas/sections/03..07.js` (remove `lesson-chrome-preview`, add `attentionScores` & `attentionMap` cards, pass `rows`/`cols` + update `api:` on `matrix/grid` & `matrix/heat`, zoom `fx-gridWarp`, slow/enlarge `cue-travel`, overhaul `motion-easings-curves`, update `lesson-cuts-guide`, real V4 `?` mark in `lesson-calc-q-styles`, update `comp-lod-compare`) + update `DESIGN.md`, `ENGINE.md`, `cards/index.md`, `plugin*/SKILL.md` with all new modular APIs.
   - `W5-B` (Stage 1 — BEFORE packing): Wire new `attention-scores.js` & `attention-map.js` into `out/asset-atlas/index.html` (also removing `class-shell.css` link on line 9), `fig.html`, `lesson.html`, `scene.html`, `gallery.html`, `parts.html`, `strip.html`, `cli/{bundle,kit,lesson,catalog}.mjs`, and add regression tests in `test/v4-engine.test.mjs` & `test/catalog-cli.test.mjs`.
2. **Stage 2 (After BOTH `W5-A` and `W5-B` Stage 1 finish):** Have `W5-B` (or a final `W5-B` follow-up) run:
   - `node tools/pack.mjs` → sync `dist/inkpress/`,
   - All 18 pure-Node unit suites,
   - All 7 serial Chrome test suites (`TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000`),
   - Full `window.__atlas.verifySection()` across all 7 sections × `rose` & `night` (`0` errors, `no-chrome`), regenerating `out/asset-atlas/verify/*.png`.
3. Present the verified Atlas contact sheets & test summary to me for final sign-off, then mark Wave 5 `[SIGNED OFF]` in `PROGRESS-AND-NEW-APIS.md`.
```
