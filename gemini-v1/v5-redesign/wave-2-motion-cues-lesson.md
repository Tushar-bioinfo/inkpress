# Wave 2 Handoff — Motion FX, Cues, Lesson `?`/Cuts & Net Details (25 Items)

> **Prerequisites & Gate:** Wave 1 MUST be `[SIGNED OFF]` in [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md). Read [00-MASTER-CONTEXT.md](00-MASTER-CONTEXT.md) + Wave 1's **New / Updated APIs** and **Stale Pattern -> Use Instead** tables in [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) and inject them directly into every Wave 2 worker brief!

---

## 1. Item Roster (25 Reviewed Items)

| Worker | Atlas ID | Verdict | Source & Line | Atlas Line | User Review Note / Root Cause |
|---|---|---|---|---|---|
| `W2-A` | `cue-appear` | CHANGE | `engine/cue.js` | `07-...js:888` | *"re-design in new theme"* |
| `W2-A` | `cue-glow` | CHANGE | `engine/cue.js:505-510,853-870` | `07-...js:1045-1080` | *"complete overhaul, glow is not glowing, annotations looks bad, rethink"* (blocked by `S.plotBox` `live:0`, `autoSkipGlow`, and `dark`-only branching — MUST consume W1 glow+fade!) |
| `W2-A` | `cue-spotlight` | CHANGE | `engine/cue.js:389,405-415,843-852` | `07-...js:1082` | *"its diff in both theme?"* — YES: `overlay()` drew `micro.marker` ONLY when `!dark` & used `dim = dark ? 0.40 : 0.50`! Unify across `rose` & `night`. |
| `W2-A` | `cue-camera` | CHANGE | `engine/cue.js` (`camera`, `withCamera`) | `07-...js:1165` | *"better execution"* |
| `W2-A` | `cue-mark` | CHANGE | `engine/cue.js` -> `micro.marker` | `07-...js:1201` | *"better executions & design choices & style"* (must use W1 `micro.marker`, keeping `underline` & `box`) |
| `W2-A` | `cue-annotate` | CHANGE | `engine/cue.js` -> `micro.leader`/`label`/`marker` | `07-...js:1229` | *"better style, design, effect"* (must use W1 clamped `micro.leader` + new `micro.knockout`/`label`) |
| `W2-A` | `cue-travel` | CHANGE | `engine/cue.js` | `07-...js:1290-1318` | *"better effect needed, too small, fast, Y hard to see"* |
| `W2-A` | `cue-fx` | CHANGE | `engine/cue.js` | `07-...js:1362` | *"better style, design, effect"* |
| `W2-B` | `fx-dualSync` | CHANGE | `engine/fx.js:305-382` | `07-...js:174` | *"re-design in new theme & better storytelling"* |
| `W2-B` | `fx-pulseCascade` | CHANGE | `engine/fx.js:385-465` | `07-...js:212` | *"better executions & re-design in new theme"* |
| `W2-B` | `fx-sweep` | CHANGE | `engine/fx.js:468-541` | `07-...js:249` | *"re-design in new theme & better execution"* |
| `W2-B` | `fx-basisShear` | CHANGE | `engine/fx.js:544-625` | `07-...js:311` | *"better execution, bigger object"* |
| `W2-B` | `fx-condCrop` | CHANGE | `engine/fx.js:628-717` | `07-...js:350` | *"re-design in new theme"* |
| `W2-B` | `fx-ponder` | CHANGE | `engine/fx.js:752-798` | `07-...js:436` | *"re-design in new theme, add more fade to bg stuff"* (`scrimAlpha = 0.72` too transparent; shares V4 `?` mark with `W2-C`) |
| `W2-B` | `fx-bluntArrow` | CHANGE | `engine/fx.js:1025-1044` | `07-...js:505` | *"re-design in new theme & new way of doing it"* (consumes W1 `micro.bluntArrow`) |
| `W2-B` | `fx-travel` | CHANGE | `engine/fx.js:1552-1572` | `07-...js:570` | *"fix text overlapping"* |
| `W2-B` | `fx-dock` | CHANGE | `engine/fx.js:1574-1594` | `07-...js:602` | *"re-design in new theme"* (replace crude default trapezoid `S.poly`) |
| `W2-B` | `fx-lens` | CHANGE | `engine/fx.js:1596-1612` | `07-...js:643` | *"re-design in new theme"* (V4 zoom frame + container/art fallback) |
| `W2-B` | `fx-pulse` | CHANGE | `engine/fx.js:1632-1650` | `07-...js:732` | *"re-design in new theme & better styles / idea to do it"* |
| `W2-B` | `fx-gridWarp` | CHANGE | `engine/fx.js:1468-1509,1652-1668` | `07-...js:760` | *"more zoom in on the object"* (also enlarge unit scale in Atlas in W5) |
| `W2-B` | `motion-easings-curves` | CHANGE | `engine/fx.js:1055-1071,1511-1514` (`Ink.motion`) | `07-...js:804` | *"overhaul, with less noise, re-design in new theme"* |
| `W2-C` | `lesson-cuts-guide` | CHANGE | `engine/lesson.js:2150-2485` | `07-...js:1579` | *"better style, design, effect"* (upgrade v8 cuts execution + visual cards) |
| `W2-C` | `lesson-calc-q-styles` | CHANGE | `engine/lesson.js:2517-2520,2784-2914` | `07-...js:1606-1679` | *"re-design the ? mark sign"* (currently flat solid `c3` circle + `'?'` — unify with `W2-B` `fx.ponder`!) |
| `W2-C` | `detail-tokens` | CHANGE | `engine/detail-net.js:738-815` | `04-...js:232` | *"Complete re-design - drawn in new style"* (MUST consume W1 `S.tag` + `micro.cell`!) |
| `W2-C` | `detail-attention` | CHANGE | `engine/detail-net.js:1021-1171` | `04-...js:325` | *"drawn in new style & better design to communicate the idea"* |

---

## 2. Disjoint Parallel Workers (Max 3 — Claude Opus 5.5)

> **File Separation Rule:** Do NOT have `W2-A`, `W2-B`, `W2-C` edit `out/asset-atlas/sections/07-motion-fx-cues-lesson.js` in parallel (that causes merge conflicts). Each worker builds & verifies its dedicated review sheets in `gemini-v1/v5-redesign/reviews/w2-<a|b|c>/` using live engine calls! (`W5-A` updates `07-...js` & `04-...js` after Waves 2–4 stabilize.)
> **Shared `?` Mark Coordination (`W2-B` + `W2-C`):** In Stage 1, `W2-B` (or `W2-C`) prototypes 3 V4 `?` mark designs (`Options A/B/C`) for user selection. In Stage 2, **`W2-B` exposes canonical `Ink.fx.qMark(S, cx, cy, r, opts)` in `engine/fx.js`**, and **`W2-C` delegates `qMark()` in `engine/lesson.js` to `Ink.fx.qMark`** (with an identical lightweight fallback if `Ink.fx` isn't loaded).

### Worker `W2-A`: `Ink.cue.*` Complete Overhaul
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:** `engine/cue.js`, `gemini-v1/v5-redesign/reviews/w2-a/`
- **Must Consume from Wave 1:** W1-A's global glow+fade helper & `S.*`; W1-B's `micro.marker` (`underline`+`box`), bounded `micro.leader`, and soft `micro.knockout`/`label`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w2-a/variants.html`, `rose` + `night`):**
  Prototype 3 distinct visual treatments for:
  1. **`cue: glow` + `cue: spotlight`** (symmetric quality across `rose` and `night`, working on cards/containers AND objects, no noisy circles!).
  2. **`cue: annotate` + `cue: travel`** (clear crisp V4 callouts + larger, well-paced traveling token/pip with readable `Y` / label contrast).
- **Stage 2 — Production Implementation (`engine/cue.js`):**
  - Overhaul `appear`, `glow`, `spotlight` (symmetric dim/halo across `rose` & `night`), `camera` (smooth easing + clean framing), `mark`, `annotate`, `travel` (bigger carry object, smoother timing window, visible `Y`/label), and `fx`.
  - Keep every cue modular, composable, and zero-hardcoded-colors (tokens only).
  - Verify against pure-Node tests (`lesson`, `patterns`, `tour`, `v4-engine`) + final `rose`/`night` contact sheet + `no-chrome`.

### Worker `W2-B`: `Ink.fx.*`, `Ink.motion` & Shared `?` Mark
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES:** `engine/fx.js`, `gemini-v1/v5-redesign/reviews/w2-b/`
- **Must Consume from Wave 1:** W1-A's glow+fade + `S.plotBox`/4B styling; W1-B's `micro.bluntArrow`, `micro.knockout`, `micro.cell`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w2-b/variants.html`, `rose` + `night`):**
  Prototype 3 distinct V4 visual options for:
  1. **Shared V4 `?` Mark + `fx.ponder`** (stronger background fade/scrim > 0.72 + non-generic V4 hand-drawn `?` medallion/card — **this pick also sets the `?` design for `W2-C`**).
  2. **`fx.pulse` + `fx.bluntArrow`** (fresh V4 visual concepts replacing plain `ringReg` circle and plain T-bar).
  3. **`fx.dualSync` + `fx.basisShear` / `fx.gridWarp`** (bigger objects, grounded panels, clear storytelling).
- **Stage 2 — Production Implementation (`engine/fx.js`):**
  - Upgrade all 12 flagged `Ink.fx.*` effects (`dualSync`, `pulseCascade`, `sweep`, `basisShear` [bigger object], `condCrop`, `ponder` [stronger bg fade + export `Ink.fx.qMark`], `bluntArrow`, `travel` [**fix text overlapping**], `dock` [better default ligand/cleft geometry], `lens`, `pulse`, `gridWarp` [zoomed/scaled cleanly]) + clean up `Ink.motion` curves/helpers.
  - Ensure every FX works cleanly as an **independent composable primitive** on arbitrary target boxes/points (zero hardcoded domain text).
  - Verify pure-Node tests + multi-frame `rose`/`night` motion sheet + `no-chrome`.

### Worker `W2-C`: Lesson `qMark`/Cuts & Net Details (`tokens`, `attention`)
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "medium"`, `isolation: "shared"`
- **OWNED FILES:** `engine/lesson.js`, `engine/detail-net.js`, `gemini-v1/v5-redesign/reviews/w2-c/`
- **Must Consume from Wave 1:** W1-A's `S.tag` & `S.plotBox`; W1-B's `micro.cell` & `micro.leader`.
- **Stage 1 — 3-Variant Quick Prototype Gate (`reviews/w2-c/variants.html`, `rose` + `night`):**
  Prototype 3 distinct V4 designs for:
  1. **`Ink.detail.tokens`** (rebuilt on W1 `S.tag` + `micro.cell` vector strips).
  2. **`Ink.detail.attention`** (clear, intuitive query-to-key comparison + weighted attention ribbons/bars instead of cluttered parabolic lines).
  3. **Lesson `CALCDRAW` / `QDRAW` / `?` mark preview** (coordinating `?` design with `W2-B`'s Stage 1 pick!).
- **Stage 2 — Production Implementation:**
  - `engine/detail-net.js`: overhaul `tokens` (`:738-815`) and `attention` (`:1021-1171`) — make both modular, parameterizable (custom words, dims, query, weights), and clearly communicative.
  - `engine/lesson.js`: upgrade `qMark()` (matching `W2-B`'s `Ink.fx.qMark`), polish `QDRAW` (`bubble`, `pause`), `CALCDRAW`, and v8 shot transitions (`wide`, `dive`, `rise`, `hero`, `dock`, `meet`, `close`, `pull`, `focus`, `stage`), plus fix cold-test robustness (`FOVER.fanWave` missing `W` guard, `ABLOCK.curve` degenerate bounds guard).
  - Verify `node --test test/lesson.test.mjs test/detail-net.test.mjs test/v4-engine.test.mjs` + final `rose`/`night` sheet + `no-chrome`.

---

## 3. Wave 2 Exit Checklist

1. Confirm user sign-off on `W2-A`, `W2-B`, `W2-C`.
2. Update [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) Wave 2 to `[SIGNED OFF]`, recording:
   - `Ink.cue.*` updated signatures (especially `glow`, `spotlight`, `annotate`, `travel`, `mark`, `camera`, `appear`, `fx`),
   - `Ink.fx.*` updated signatures + `Ink.fx.qMark`, `fx.ponder` scrim defaults, `fx.gridWarp` / `fx.basisShear` sizing,
   - `engine/lesson.js` v8 cuts / `QDRAW` / `CALCDRAW` changes,
   - `Ink.detail.tokens` & `Ink.detail.attention` new signatures/options.
