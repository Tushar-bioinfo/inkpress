# Inkpress Engine Redesign — Master Context & Style Bible (V5 Redesign Kit)

> **Purpose:** Single source of truth shared by all 5 Wave Orchestrators (**Orchestrator Neon High**) and every **Claude Opus 5.5** worker. Keep prompts lean by injecting **this doc's relevant rules + [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) + the active `wave-K-*.md` slice** rather than letting workers wander the repo.

---

## 1. North Star: Modular, Composable, Zero Hardcoding

The whole point of Inkpress is enabling teaching agents to explain **any topic** using our hand-drawn riso style and visual language.

1. **Break monoliths into atomic, standalone-usable parts:**
   - Every complex visual (`Ink.comp`, `Ink.detail`, `Ink.form`, `Ink.fx`) MUST expose clean atomic building blocks that agents can either use **alone** or **compose together**.
   - Bigger composite assets should be **quick composable presets** built out of smaller public primitives — with toggleable sub-parts (e.g. `parts: [...]` / `show*` flags) so an agent can include, swap, or omit pieces cleanly.
2. **Zero hardcoding of domain assumptions or layout chrome:**
   - Do **not** bake topic-specific math/text into generic forms/comps (e.g. remove hardcoded `\det A` from `matrix/heat` in `forms/matrix.js:250`; make scale units like `µm` configurable in `tissueSpecimen` / `scaleBar`; parameterize labels/names/units in `toggleSwitch`, `bayesPopulation`, `rocLinked`, `matrix`).
   - Do **not** bake `rgba`/`#rrggbb` hex colors in forms/comps/micro/fx/cues — always resolve through active palette tokens (`ink`, `mute`, `paper`, `paper2`, `c1..c4`, `cat1..cat4`), reserving `S.data('#rrggbb')` / `Ink.TRUE.*` strictly for true-color biological micrographs.
3. **Reuse upstream waves — never duplicate or fall back to stale patterns:**
   - Wave 1 builds raw primitives, tags, focus glow+fade, and `Ink.micro.*`.
   - Wave 2–4 workers MUST read [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) and call the newly built Wave 1–3 APIs instead of reinventing strokes, pills, circling rings, or custom question marks.

---

## 2. Locked User Decisions (From Atlas Review & Sign-Off)

| Topic | Locked Decision |
|---|---|
| **`pen-brush-bold`, `pen-brush-dry`** `[DISCARD]` | Remove from `VARIANTS.brush` (`engine/riso.js:128-129`) & Atlas pen grid (`01-foundations.js:552-553`). Keep a silent fallback to `sketch`/`soft` in `Ink.riso.draw` if any legacy caller requests them. |
| **`lesson-chrome-preview`** `[DISCARD]` | Remove the preview card from `07-motion-fx-cues-lesson.js:1683` and remove the `../../engine/class-shell.css` link in `out/asset-atlas/index.html:9`. **Keep** `engine/class-shell.{css,js}` and `lesson.html` intact for CLI `--format class` builds. |
| **Global Focus Effect (`rose` & `night`)** | **Remove felt circling (`focusMark` rings) globally** across plots, grids, patterns, and cues (`form-plot-scatter`, `form-whole-grid`, `pat-build-up`, `cue-glow`). Replace with a **soft colored halo/glow on focused elements + gentle dim fade on non-attention elements**, working symmetrically in **both `rose` and `night`**. Keep `underline` and `box` inside `Ink.micro.marker`. |
| **Code Split (`comp-attentionGeometry`)** | Split into standalone composable sub-components (**`attentionScores`** + **`attentionMap`**) that agents can use independently or together, while keeping `attentionGeometry` as a thin composable preset combining them. |
| **Matrix Axis Labels & Hardcoding** | Surface and upgrade `rows` / `cols` axis & header label options on `matrix/grid` and `matrix/heat` (showing clear row/column meanings); **remove hardcoded `\det A`** from `matrix/heat`. |
| **3-Variant Quick Prototype Gate** | Before fully building exploratory/design-heavy items, workers MUST first produce **3 quick, lightweight design variants (Options A / B / C)** side-by-side in `rose` + `night`, share the sheet with the user for selection, and only implement the chosen direction in full. |

---

## 3. Locked V4 Style & Theme Bible

Source of truth: [DESIGN.md](../../DESIGN.md), [HANDOFF-v4-style.md](../v4-pilot/HANDOFF-v4-style.md), [ORCHESTRATOR-HANDOFF.md](../v4-pilot/ORCHESTRATOR-HANDOFF.md), [engine/tokens.json](../../engine/tokens.json), [engine/riso.js](../../engine/riso.js).

### Palettes
| Token | `rose` (Light, `dark: false`) | `night` (Dark, `dark: true` — Tokens Night A) |
|---|---|---|
| `paper` | `#F4ECDD` | `#15122B` |
| `paper2` | `#EADFCB` | `#1F1A3D` |
| `ink` | `#2B1A4F` | `#F5EAD3` |
| `mute` | `#7A6A93` | `#9D94BC` |
| `c1` | `#EE4C8B` (pink) | `#45D9C8` (teal) |
| `c2` | `#6A4BA8` (purple) | `#FF5C9A` (rose) |
| `c3` | `#D4276F` (deep magenta / focus / answers) | `#FFD23F` (gold) |
| `c4` | `#4E3A9E` (deep indigo) | `#A58BFF` (lavender) |
| `cat1..cat4` | `["#EE4C8B", "#7E5DBD", "#AD0255", "#433193"]` | `[c1, c2, c3, c4]` |

- **Riso constants (`engine/riso.js:20-21`):** `DEEP = "#070512"`, `CREAM = "#FBF7EE"`, `SH_OFF = 12`.
- **Dark-mode invariants (`test/v4-engine.test.mjs:41-54`):**
  - `plateShadow` (`SH_OFF = 12`) ALWAYS casts `#070512` (`DEEP`) in `night` — **never** bright lavender `c4` (`#A58BFF`).
  - `stockBase(night)` stays deep dark indigo — **never** blends warm cream `#FBF7EE`.
  - `plotFill` switches light cream to dark stock in `night`.
  - Never hardcode `'ink'` for inherently dark objects like tires (`part-wheel` bug: `ink` becomes `#F5EAD3` cream in `night`); distinguish dark shadow/ink roles cleanly from highlight stroke roles.

### Two Visual Registers
1. **Print Register** (editorial / hero / bio / cards / story forms):
   - **Background:** Seeded oil-pastel sky/cloud (`bg=pastel, pi=0.6`) + soft `PAL.paper` wash (`blur(22px)`, `0.7`) behind **figure/plot boxes ONLY** (let oil-pastel bg flow uninterrupted behind bare text/equations/numbers). **No** page-wide dot screen (`dotPatch` is hero-only). **No** collage cards or taped sheets.
   - **Plot / Box Ground:** Soft Pastel stock ONLY (`S.plotBox`: `shadowBox + RisoPens.plotFill + edges()` with overshoot `8`). **No** flat `PAL.paper` cards (`flatCards: 0`) and **no** bare open-axes plots directly on oil-pastel (`ungroundedPlots: 0`).
   - **Pens & Edges:** `Ink.riso.draw('sketch', 'soft', ...)` (4B pencil). Closed shapes wobble gently; open curves stay exact.
   - **Fills & Small Bodies:** Crayon tint + clipped `-24°` wax strokes + flecks (`3 px` misregister). `hatch` = absent / blocked / negative (TN/FN) ONLY. Small bodies (dots, cells, nuclei, pips) MUST use `S.cell()` / `S.pip()` / `Ink.riso.blobPts()` (`flatBodies: 0`) — never flat solid circles + hairline strokes.
   - **Foreground-Over-Wash Contrast (Mandatory):** Never place foreground data points (`S.pip`), ticks, or lines over heavy same-hue crayon fills where marks blend in. Dim any colored background spread/region/highlight band with `S.crayon(pts, { c, wash: true })` (light paper-tinted pastel on `rose`, soft translucent on `night`) so foreground `S.pip` points (which render with high-contrast dark 4B rims) pop unmistakably in **both** `rose` and `night`. Check figure-ground contrast proactively during visual review.
   - **Responsive Sub-Window Scaling:** Never hardcode large-stage margins/radii/padding inside sub-windows or multi-panel layouts — derive scale-aware sizes with `Ink.boxMetrics(box, ctx)` / `Ink.boxScale(box)` and use `Ink.fitBox` / `Ink.layoutBoxes` so dense small multiples breathe cleanly without collisions.
2. **Instrument Register** (`Ink.micro.*`, technical plots, vectors, dimension lines):
   - Always inside `S.g({ reg: true })` (`wobble: 0, off: false`).
   - 5 stroke tokens (`hair: 1.25/1.5`, `fine: 2`, `guide: 3`, `mark: 5`, `hero: 7`) across 3 depth planes (`context | structure | subject`).
   - Still visually harmonious with V4 stock/ink aesthetics (clean crisp ink lines, subtle paper knockouts — not clashing digital UI wireframes).

### Typography, Math & Zero-Tolerance Gates
- **Stage:** `1920×1080`. Effective rendered font `>= 34 px` (account for `S.g` scale + camera zoom; inside dense blocks use `>= 37 px`).
- **Scales:** Hero `140–240 px` (`Big Shoulders Display 900` dual-plate on `dotPatch`); primary labels `40–56 px`; companion/outside-table mono labels `34–36 px` (`Space Mono 700` caps); standalone KaTeX `80–100 px`; companion beside-table/plot KaTeX `60–72 px`.
- **Hand notes:** `Shantell Sans 600` ONLY (**never `700`** — `fonts.css` lacks `700` and faux-bolds) at `36–38 px`, converted via `Ink.riso.pencilizeHandText` (`HAND_MAX = 400`, mark static mounts `data-pencilized="1"`).
- **Stacked Fractions ONLY:** NEVER write `a/b` or `e^z / \sum e^z` inline — always stack with KaTeX `\frac`/`\dfrac` (or `OVER` in mono labels).
- **Zero-Tolerance Lint Gates (`tools/lint.mjs`, `engine/ink.js`, `ann-check.js`):**
  `flatBodies === 0`, `flatCards === 0`, `unpenciledHand === 0`, `ungroundedPlots === 0`, `inlineSlashFraction === 0`, `toneBehindText === 0`, `regViolation === 0`, `glowLeak === false`, `titleExclusive === true`, `titleWords <= 4`, zero `Math.random()`.
  - **CRITICAL:** Never place halftone `tone1..4` or `dots1..2` or `hatch` directly behind digits/text (`toneBehindText`).
  - Remember `S.clip(box)` can clip the `12 px` down-right `plateShadow` and `8 px` 4B edge overshoots if boxes hug clip boundaries (`>= 12 px` outer clearance, `>= 24–42 px` margin).

---

## 4. Orchestration, Token Efficiency & Chrome Guardrails

### Model & Concurrency Rules
- **Orchestrator:** Gemini Pro Orchestrator (Neon) (`thought_level: "high"`).
- **Workers:** Claude Opus 5.5 via `delegate_task`:
  - `providerInstanceId: "claudeAgent"`, `driverKind: "claudeAgent"`, `model: "claude-opus-5-5"`
  - `options: { "effort": "high" }` (or `"medium"` for targeted/integration tasks as specified in each wave)
  - `isolation: "shared"` (**CRITICAL:** V4 work is uncommitted on `main`; `"worktree"` drops uncommitted files!)
  - `mode: "async"` — **Max 3 parallel workers per wave**, with **100% disjoint file ownership** per wave.
- **User Review Flow:** Each worker spawns in its own T3 chat (`delegate_task`) so the user can visually inspect its Stage 1 (3-variant sheet) and Stage 2 (final `rose` + `night` contact sheets) in that chat or via the orchestrator. Never nest subagents. Never `git commit` or `git push`.

### Token & Cache Efficiency Rules
- Give each Opus worker a **surgical brief**: exact owned files + line ranges, exact rules from this doc + active entries from `PROGRESS-AND-NEW-APIS.md`, and the exact user review notes.
- **Ban wandering:** Tell workers NOT to browse stale `gemini-v1/v2-program/` or `v3-program/` folders (only reference `gemini-v1/v4-pilot/` or `v4-sets/` if specifically cited).
- Group tightly coupled modules into the same agent so prompt prefix & codebase reads reuse cache across Stage 1 -> Stage 2 (or across related primitives).

### Linux VM Chrome / Memory Guardrail (11 GiB RAM, 0 Swap)
- **Strictly 1 headless Chrome process at a time.** Every browser render/test command MUST set:
  ```bash
  TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000
  ```
- **Single Chrome load, multi-state seek:** Never launch a fresh Chrome per frame/variant/theme. Render multi-variant grids or multi-frame contact sheets (`rose` + `night` side-by-side) in ONE page load.
- **Check before & after every browser run:**
  ```bash
  ps -eo pid,comm | grep -E '[c]hromium|[g]oogle-chrome|headless_shell' || echo no-chrome
  ```

### Fast Atlas & Test Commands
- **Pure-Node unit suite (fast, ~2s, zero Chrome):**
  ```bash
  node --test test/v4-engine.test.mjs test/v3-engine-guardrails.test.mjs test/v2-visual-engine.test.mjs test/forms1.test.mjs test/forms2.test.mjs test/forms3.test.mjs test/patterns.test.mjs test/lesson.test.mjs test/tiles-core.test.mjs test/tiles-bio.test.mjs test/detail-net.test.mjs test/detail-tissue.test.mjs test/tour.test.mjs test/catalog-cli.test.mjs test/story.test.mjs test/openings.test.mjs test/profile.test.mjs test/recipes.test.mjs
  ```
- **Chrome test suites (run serially with env flags):**
  ```bash
  TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node --test test/badges.test.mjs test/room.test.mjs test/overlay.test.mjs test/engine-opt.test.mjs test/scale.test.mjs test/cli.test.mjs test/tools.test.mjs
  ```
- **Asset Atlas live inspection:** `out/asset-atlas/index.html?theme=both&look=plate&section=<sectionId>` (`01-foundations` .. `07-motion-fx-cues-lesson`) and `window.__atlas.verifySection('<sectionId>', 'rose' | 'night')`.
- **Pack to `dist/inkpress/` (Wave 5 final step after doc/engine edits):**
  ```bash
  node tools/pack.mjs
  ```
