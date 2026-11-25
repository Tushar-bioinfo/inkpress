> **STALE / SUPERSEDED (Historical V2/V3 record only):** Do NOT use visual rules here. Source of truth: [ORCHESTRATOR-HANDOFF.md](../v4-pilot/ORCHESTRATOR-HANDOFF.md) & [HANDOFF-v4-style.md](../v4-pilot/HANDOFF-v4-style.md).

# Inkpress V3 Visual & Design Overhaul — Lead Neon Orchestrator Brief

## 1. Mission & Context Carried Over from Main Thread

- **Previous Main Thread:** `[Inkpress Architecture and Visual Expansion](t3-thread://v2/58008d70-880c-4fee-9046-a57ee164a9fc/b11b68c3-548f-457c-b170-2c64141ef883)`
- **User Mission:** *"Lets build something which can help people learn easily. It's for a cause — even a single person who can learn is a cause helped."*
- **Repository Baseline on Disk:**
  - Workspace: `/home/tusharsingh/Work/Project/v2-fabel/inkpress` (Git HEAD `3001a4c`, 1 commit ahead of `origin/main` `44aee4b`, with uncommitted V2 visual engine + `gemini-v1/` files on disk).
  - **Non-Visual Engineering Already Landed & Approved (KEEP INTACT!):**
    - `tools/chrome.mjs`: kernel-backed browser locks (Linux abstract Unix domain socket + POSIX `flock`), `--disable-gpu`, CDP timeouts (`30 s`), `rAF` wakeup, `window.__ink.frameReady` / `pendingAssets`.
    - `cli/bundle.mjs`: 4-font subsetting & dependency pruning (`-23%` to `-45%` HTML size, `0` pixel diff).
    - `cli/catalog.mjs`: progressive-disclosure CLI (`~73–98%` turn-token savings).
    - `cli/build.mjs`: POSIX `flock` atomic `appendRuns()`.
    - Verified green prior baseline: `553+` pure-Node tests + `7/7` strictly serialized Chrome parity suites passing.
  - **V2 Visual Engine Currently on Disk:**
    - Contract: `DESIGN.md` (Law 0 + Two Registers: Print vs Instrument).
    - Engine modules: `engine/micro.js` (12 primitives), `engine/cue.js` (11 cue verbs), `engine/comp.js` (3-LOD registry).
    - 8 flagship components in `engine/comps/` (`roc-linked.js`, `bayes-population.js`, `conv-window.js`, `attention-geometry.js`, `basis-warp.js`, `tissue-specimen.js`, `toggle-switch.js`, `phase-portrait.js`).
    - Showcases & golden harness: `gemini-v1/v2-showcase/` (`showcase-a-screening.html`, `showcase-b-pathology.html`, `showcase-c-conv-reuse.html`, `golden-sheet.html`).
    - Library expansion & motion lab: `gemini-v1/library-expansion/` (`parts-ext.js`, `tiles-ext.js`, `catalogue-ext.html`), `gemini-v1/motion-lab/` (`effects-ext.js`, `cuts-demo.html`).
    - 9 domain stress-tests: `gemini-v1/neon-tests/{bio,dl,stats}/`.
    - Hub: `gemini-v1/index.html`.
- **Key Existing Reference Docs (read selectively — do NOT dump in full):**
  - `DESIGN.md`
  - `gemini-v1/v2-program/GOALS.md`
  - `gemini-v1/v2-program/opus-creative-direction.md`
  - `gemini-v1/v2-program/v2-visual-engine-spec.md`
  - `gemini-v1/v2-program/opus-wave3-visual-review.md`
  - `gemini-v1/reports/01-architecture-and-optimizations.md`
  - `gemini-v1/reports/02-visual-expansion-library-and-agent-tools.md`

---

## 2. Exact Role Split, Model IDs & T3 Platform Pitfalls

- **User = Visual Head:** Gives interactive visual feedback in each parallel Opus scene thread after the first `xhigh` pass completes, and makes the final quality-threshold decision after Phase 3 QA & cold testing.
- **Lead Neon Orchestrator (YOU):** `providerInstanceId: "antigravity"`, `model: "gemini-pro-orchestrator-neon"`, `options: { thought_level: "high" }`.
- **Design, Creative Thinking & Building Visuals → Claude Opus 5.5 ONLY (plus Claude Fable 5.2 in `premium /committee`):**
  - **CRITICAL T3 PLATFORM PITFALL:** Must target `providerInstanceId: "claudeAgent"`, `driverKind: "claudeAgent"`, `model: "claude-opus-5-5"` (NEVER `antigravity`, because `antigravity`'s `claude-opus-5-5` lacks `xhigh`!).
  - First pass per scene thread: `options: { effort: "xhigh" }`.
  - Immediately after Opus 5.5 `xhigh` finishes its first build fix on a thread, call `t3_thread_configure` on that **same thread** with `modelSelection: { provider: "claudeAgent", model: "claude-opus-5-5", options: { effort: "high" } }` so the User (Visual Head) can interact directly in that same session to give feedback and iterate.
- **All Engineering, Orchestration, Engine/Linter/Packaging & QA → Gemini Models ONLY:**
  - `gemini-pro-orchestrator-neon` (`thought_level: "high"`) for the 2 subordinate orchestrators:
    1. **Visual Studio Neon Orchestrator** (manages the parallel Phase 2 `claude-opus-5-5` scene threads + serialized Chrome renders).
    2. **QA & Cold-Test Neon Orchestrator** (waits for finished user-approved work, enforces reproducibility/robustness, runs cold test on Hydrogen High, compiles final review package for the User).
  - `gemini-4-neon` (`thought_level: "high"`) for core engine/linter/CSS/test engineering tasks.
  - `gemini-4-hydrogen` (`thought_level: "high"`) for the cold reproducibility test on a brand-new unseen topic.
- **Pre-Authorized `premium /committee`:**
  - User explicitly requested starting with a `premium` committee (`python3 /home/tusharsingh/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/config/skills/orchestrate/scripts/route.py committee premium --workspace /home/tusharsingh/Work/Project/v2-fabel/inkpress ...`):
    - `#1 Gemini 4 Carbon high` (20%)
    - `#2 Claude Fable 5.2 high` (40%)
    - `#3 GPT-6.2 Astra high` (40%)
  - The user already authorized this `premium` board at Phase 1 — proceed directly unless a command error or `.model` mismatch occurs.

---

## 3. Core Problems to Solve (Philosophy, Storytelling, Engineering & Rules)

### 3.1 Storytelling, Pacing & Attention Focus ("Explain like to a 5-year-old")
- Current visuals move too fast with too many things happening at once.
- A "detailed visual" does **NOT** mean stuffing everything onto the stage at once. It means **knowing how to stage and show it**, writing the **tiniest details & story FIRST** before any drawer (Opus) touches code so the drawer knows exactly what to show and in what sequence.
- Assume the viewer is a 5-year-old child: explain every step cleanly, hold attention on one focal question at a time, and let the picture carry the cause → mechanism → quantity → context chain.
- **Canonical Exemplar (Showcase B — Slide to Stain Maps):**
  1. **Big-Picture Overview (Zoomed Out):** Show all components connected in one calm frame so the viewer understands the whole pipeline first.
  2. **Zoom into the Patch:** Smoothly zoom into the tissue patch, clearly revealing the patch section anatomy.
  3. **Mark / Annotate `EPITHELIUM`:** Use a tasteful, riso-native thin marker with subtle offset shadow (NOT a raw pink circle/line).
  4. **Focus & Light Absorption Transition:** Fade background/distracting elements to put full attention on the transition, and show a rich, physical effect of **light hitting the patch and getting absorbed** (NEVER moving a tiny ugly ball or patch across the screen!).
  5. **Plots in Focused View / Separate Scene:** Show the optical-density plots clearly when needed (never crammed or clipped), then **zoom back out together** showing all components coupled so the viewer grasps how changing one component drives the others.

### 3.2 Theme Adherence & Preventing Agent Drift
- Agents currently forget theme/style/user choices, produce off-theme plots, poor glow, noisy halftone backgrounds behind numbers, cramped/misaligned layouts, text overlaps, and truncated captions.
- Solve this at the root via design philosophy + mechanical engineering guardrails (compact cards, hard lint failures, safe-zone/knockout/contrast rules, strict palette/plot-look alignment) while keeping everything **token-efficient** (zero wasted tokens or RAM).

### 3.3 Visual Craft Failures Across All 14 Annotated Feedback Screenshots
All 14 screenshots are saved in `/home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/v3-program/feedback-shots/`:

| Shot File | Affected Targets | User's Exact Feedback & Observed Defects |
|---|---|---|
| `01-spatial-niche.png` | `gemini-v1/neon-tests/bio/spatial-niche.*` | "Good idea, but poor asset choice, detailing" |
| `02-toggleSwitch-flagships.png` | `engine/comps/` & `golden-sheet.html` | "Need to improve the quality , better implementation of the idea, the visuals look poorly made & implemented, not matching our plugin theme / style. The assets showing things are too small and crammed up to make any sense of them" |
| `03-showcase-a-night-fill.png` | `bayes-population.js` / `showcase-a-screening.html` (night) | "These filled in are so noise, not really well colored or drawn properly so get a good sense of whats happening" |
| `04-showcase-a-night-title.png` | `engine/ink.js` / `showcase-a-screening.html` (opening title) | "Get rid of these or just have these in the center at first then disappear it and, then comes out the other main scene stuff" |
| `05-showcase-c-conv-reuse.png` | `conv-window.js` / `showcase-c-conv-reuse.html` / `engine/cue.js` | (1) "I need a better design for these annotation makers etc, this is poor and off theme just same color is all it gets it right"; (2) "So many such text issues" (`H CROP 12x12` crossed by leader); (3) "How is the view supposed to read these numbers when the bg is so noisy." (dense halftone dots behind `-1,-2,-1,+1,+2,+1,+0.7,+1.8,+0.9`) |
| `06-showcase-a-rose-crammed.png` | `showcase-a-screening.html` / `roc-linked.js` | "Crammed up , non room to breath. Or at least not well aligned , centered well btw the objects. Text overlapping issues, can reduce the PPV % and give room to other things" |
| `07-conv-kernel.png` | `gemini-v1/neon-tests/dl/conv-kernel.*` | "For such kernel animations , I feel like idea is great but its hard to really see what the maps Is learning. I see that it means to show edges learnt etc but its hard to see, need better way to show this , like better bg / fills on the map , inputs , kernel" |
| `08-showcase-b-pathology.png` | `showcase-b-pathology.html` / `tissue-specimen.js` / `engine/cue.js` | (1) "This whole seems like it does not belong to our style/engine. So Many weird things, The annotation style is just a pink like with no taste of choice, we can use something like a marker with a bit of offset shadows but thin , The plotlook from a different theme not centered . OD_G almost sticking to another figure"; (2) "Very low quality design chosen for these effects to show tissue etc"; (3) "The effect of that patch going to the bottle was very poorly done as well. Try fade other things while showing that to put attention on it as so many things are happening at once. Think better of where the attention of the viewer should be. And also moving around such tiny obj wont really help people understand whats happening." |
| `09-showcase-a-night-alignment.png` | `showcase-a-screening.html` (night) | "Ask it to fix this goal to try to put them in the center of stuff so that it all looks well aligned ( in mostt cases) see gaps in left and these figures look quite small and poor quality because of their design" |
| `10-library-catalogue.png` | `gemini-v1/library-expansion/` | "I want all these in detailed form, good motions but the assets used with them need detailed versions to better understand them" |
| `11-motion-lab.png` | `gemini-v1/motion-lab/` | (4) "Can use a detailed illustration in these 1,2,3 [residualSquare, dualSync, basisShear] as its quite unclear and not looking all that great. The motion is good however. But, I would like for these motions to be useable & transferable across other assets / part of assets to make them actually useable for us" |
| `12-showcase-a-night-glow.png` | `engine/ink.js` / `engine/cue.js` (night spotlight) | "Very poor quality of glow" |
| `13-he-unmix-text-cut.png` | `engine/lesson.js` / `gemini-v1/neon-tests/bio/he-unmix-film.js` | "Text cut ?" (bottom caption truncated with `phy...`, plus flying ghost numbers overlapping axis) |
| `14-least-squares.png` | `gemini-v1/neon-tests/stats/least-squares.*` | "See the overlaps etc, we need detailed assets for such cases" |

---

## 4. Phased Multi-Orchestrator Execution Blueprint

### Phase 1 — Design Philosophy, Rules & Shared Engine Engineering (Lead Orchestrator + `premium /committee` + Gemini Engineering)
1. **Run Pre-Authorized `premium /committee`:**
   - Invoke `route.py committee premium` targeting `DESIGN.md`, `engine/{ink,lesson,micro,cue,comp}.js`, and all 14 shots in `gemini-v1/v3-program/feedback-shots/` (asking especially Fable 5.2, Astra 6.2, and Carbon 4 for deep design/detailing diagnosis and why agents miss these issues).
   - Focus the committee question on:
     - (a) Story-first 5-year-old pacing, zoom/fade/focus staging grammar;
     - (b) Why agents forget style/theme/user choices and how to enforce adherence mechanically without inflating token usage;
     - (c) Upgraded riso-native annotation markers (thin marker + subtle offset shadow), night glow rendering, readable numeric cell backgrounds (no dot noise behind numbers), and centered opening title → fade-out → main scene reveal;
     - (d) Transferable motion effects (`effects-ext.js` / `Ink.cue`) across arbitrary assets/sub-parts + detailed versions of library assets;
     - (e) Keeping CLI/cards/skills ultra token-efficient.
2. **Synthesize `gemini-v1/v3-program/V3-SPEC.md`:** Lock exact rules, API contracts, layout centering/breathing budgets, marker/glow/numeral specs, story-first authoring checklist, and strict lint checks.
3. **Gemini Core Engineering First (`gemini-4-neon`, `thought_level: "high"`):**
   - Implement ALL shared engine, linter, CSS, card, and skill updates FIRST in `engine/ink.js`, `engine/lesson.js`, `engine/micro.js`, `engine/cue.js`, `engine/comp.js`, `DESIGN.md`, `plugin*/SKILL.md`, `cli/catalog.mjs`, and `tools/lint*` (hardening overlap/clip/contrast/noise checks, fixing opening title center-then-vanish transition, fixing night glow filter, fixing `lesson.js` caption truncation & flying-ghost collisions, adding clean thin-shadow marker style, adding clean numeric cell backing, and making motion primitives transferable).
   - Verify all pure-Node unit tests pass before fanning out Phase 2 scene threads.

### Phase 2 — Parallel Per-Scene Visual Overhaul (Visual Studio Neon Orchestrator + Parallel `claude-opus-5-5` Threads + User as Visual Head)
1. Spawn a dedicated **Visual Studio Neon Orchestrator** (`providerInstanceId: "antigravity"`, `model: "gemini-pro-orchestrator-neon"`, `options: { thought_level: "high" }`) to orchestrate the parallel scene threads and enforce strict serialized Chrome rendering.
2. Launch parallel top-level scene threads via `create_threads` with **strict disjoint file ownership** (never two concurrent writers on one file). Pass each Opus thread ONLY `V3-SPEC.md`, its 1–3 relevant feedback PNGs, and a story-first beat brief:
   - **Thread 1 — Showcase A + Bayes + ROC:** `gemini-v1/v2-showcase/showcase-a-screening.html`, `engine/comps/stats/bayes-population.js`, `engine/comps/stats/roc-linked.js` *(Shots 03, 04, 06, 09, 12)*
   - **Thread 2 — Showcase B + Tissue Specimen:** `gemini-v1/v2-showcase/showcase-b-pathology.html`, `engine/comps/bio/tissue-specimen.js` *(Shot 08 + exact zoom/focus/absorption story exemplar)*
   - **Thread 3 — Showcase C + Conv Window + Conv Kernel:** `gemini-v1/v2-showcase/showcase-c-conv-reuse.html`, `engine/comps/dl/conv-window.js`, `gemini-v1/neon-tests/dl/conv-kernel.*` *(Shots 05, 07)*
   - **Thread 4 — Remaining Flagships + Golden Sheet:** `engine/comps/bio/toggle-switch.js`, `engine/comps/bio/phase-portrait.js`, `engine/comps/math/basis-warp.js`, `engine/comps/dl/attention-geometry.js`, `gemini-v1/v2-showcase/golden-sheet.html` *(Shot 02)*
   - **Thread 5 — Detailed Library & Transferable Motion Lab:** `gemini-v1/library-expansion/parts-ext.js`, `gemini-v1/library-expansion/tiles-ext.js`, `gemini-v1/library-expansion/catalogue-ext.html`, `gemini-v1/motion-lab/effects-ext.js`, `gemini-v1/motion-lab/cuts-demo.html` *(Shots 10, 11)*
   - **Thread 6 — Domain Stress-Tests:** `gemini-v1/neon-tests/bio/spatial-niche.*`, `gemini-v1/neon-tests/stats/least-squares.*`, `gemini-v1/neon-tests/bio/he-unmix-film.js`, and remaining `gemini-v1/neon-tests/` files *(Shots 01, 13, 14 — may split into smaller per-scene threads if helpful for review, strictly `<= 20` batch limit and disjoint ownership)*.
3. **Strict Two-Stage Opus Protocol per Thread:**
   - Start with `providerInstanceId: "claudeAgent"`, `driverKind: "claudeAgent"`, `model: "claude-opus-5-5"`, `options: { effort: "xhigh" }`:
     1. First write out the explicit beat-by-beat **story, focus & camera/zoom plan** (5-year-old clarity, one focal action per beat).
     2. Implement the visual build fix using the shared V3 engine/rules.
     3. Render screenshots / 6-frame contact sheets via serialized Chrome (never concurrently with another thread!) and visually inspect them.
   - Immediately after Opus finishes its `xhigh` pass, call `t3_thread_configure` on that **same thread** to switch to `options: { effort: "high" }`, and send the User (Visual Head) the verbatim T3 `link` for interactive feedback and follow-up changes in that same session.

### Phase 3 — Reproducibility, Robustness & Hydrogen High Cold-Test Gate (QA & Cold-Test Neon Orchestrator)
1. Spawn a dedicated **QA & Cold-Test Neon Orchestrator** (`providerInstanceId: "antigravity"`, `model: "gemini-pro-orchestrator-neon"`, `options: { thought_level: "high" }`) to wait for finished, User-approved Phase 2 work.
2. Execute integration & robustness checks:
   - Wire updated components/effects into `cli/kit.mjs`, `cli/catalog.mjs`, `cards/`, `fig.html`, and `gemini-v1/index.html`.
   - Run single centralized `node tools/pack.mjs` into `dist/inkpress/`.
   - Run full pure-Node test suites + strictly serialized Chrome parity & visual lint checks (`0` text overlaps, `0` clipped text, `0` console errors, `0` stray Chrome PIDs).
3. **Strict Cold Test on Gemini 4 Hydrogen High:**
   - Launch a fresh `delegate_task` on `antigravity` / `gemini-4-hydrogen` (`options: { thought_level: "high" }`) with zero prior conversation context, instructing it to use ONLY the packaged Inkpress skill/CLI (`dist/inkpress`) to build a **brand-new unseen topic** (e.g., PCR exponential amplification, CRISPR-Cas9 targeting, Attention KV-Cache, or Bayes Drug Trial — select an unseen topic).
   - Measure token efficiency, turn count, Chrome RSS, lint pass rate, and visual quality against the V3 standard.
4. **Final Review to User (Visual Head):**
   - Only after basic agent checks + Hydrogen cold test pass, present the complete review package (stills, contact sheets, live HTML links, Hydrogen cold-test outputs, and honest defect/metrics report) to the User to decide whether it meets the quality threshold.

---

## 5. Non-Negotiable Operational Guardrails

1. **VM OOM Safety (`11 GiB` RAM, `0 B` swap):** Strictly **1 headless Chrome process at a time** across ALL threads and subagents (`TMPDIR=/tmp`, `--disable-gpu`, explicit timeouts, clean up any stray Chrome PIDs). Never let parallel Opus threads invoke Chrome simultaneously — route renders through a single lock/queue or serialize via the Visual Studio Orchestrator.
2. **Token & RSS Efficiency:** Use `ink catalog` progressive disclosure, pass only 1–3 relevant feedback PNGs per thread, keep briefs compact, and never bulk-dump unrelated engine code into prompts.
3. **Disjoint File Ownership:** Enforce strict 1-writer-per-path boundaries across parallel threads and workers.
4. **Git Hygiene:** Do NOT run `git commit` or `git push` unless the User explicitly requests it. Keep all V3 planning, specs, committee verdicts, and feedback assets under `gemini-v1/v3-program/`.
