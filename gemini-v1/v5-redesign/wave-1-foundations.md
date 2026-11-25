# Wave 1 Handoff — Foundations, Ink Primitives, Micro-Instruments, Wheel & Bio/Table Tiles (21 Items)

> **Prerequisites:** Read [00-MASTER-CONTEXT.md](00-MASTER-CONTEXT.md) and [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) (`Baseline`).
> **Why Wave 1 Goes First:** Almost every Wave 2–4 component, form, pattern, cue, and FX calls `Ink.riso`, `S.*`, `focusMark`/glow, `Ink.micro.*`, `S.part`, and `Ink.tile`. Locking clean V4 APIs and global glow+fade here automatically fixes or unlocks downstream layers.

---

## 1. Item Roster (21 Reviewed Items)

| Worker | Atlas ID | Verdict | Source & Line | Atlas Line | User Review Note / Root Cause |
|---|---|---|---|---|---|
| `W1-A` | `pen-brush-bold` | **DISCARD** | `engine/riso.js:128` (`VARIANTS.brush.bold`) | `01-foundations.js:552` | Remove from `VARIANTS.brush` & Atlas pen grid; silent fallback to `sketch/soft` |
| `W1-A` | `pen-brush-dry` | **DISCARD** | `engine/riso.js:129` (`VARIANTS.brush.dry`) | `01-foundations.js:553` | Remove from `VARIANTS.brush` & Atlas pen grid; silent fallback to `sketch/soft` |
| `W1-A` | `reg-vs-hand` | CHANGE | `engine/ink.js:830,982-1051` | `01-foundations.js:1011` | *"drawn in new style"* (Atlas card draws old felt boxes instead of V4 `S.plotBox` + 4B edges) |
| `W1-A` | `s-brace` | CHANGE | `engine/ink.js:1525` (`S.brace`) | `02-primitives-micro.js:166` | *"drawn in new style"* (currently flat felt stroke via `buildStrokeAndFill`) |
| `W1-A` | `s-rect-poly` | CHANGE | `engine/ink.js:1512,1583` (`S.poly`, `S.rect`) | `02-primitives-micro.js:210` | *"drawn in new style"* (upgrade default Print craft; preserve `reg: true` sharp path) |
| `W1-A` | `s-circle-ring-arc-wedge` | CHANGE | `engine/ink.js:1553,1569,1724,1737` | `02-primitives-micro.js:270` | *"drawn in new style (leave the ring & arc as it is)"* — **DO NOT alter `S.ring` or `S.arc`** |
| `W1-A` | `s-bar` | CHANGE | `engine/ink.js:2208` (`S.bar`) | `02-primitives-micro.js:311` | *"drawn in new style & a better design execution"* (upgrade track, border, crayon/shade fill) |
| `W1-A` | `s-table` | CHANGE | `engine/ink.js:2247` (`S.table`) | `02-primitives-micro.js:391` | *"Redesign for theme"* (un-grounded V1 table; ground on `S.plotBox` + V4 rules) |
| `W1-A` | `s-text-title` | CHANGE | `engine/ink.js:1141,1814,1869,2017,2106`; `engine/looks.js:237-289` | `02-primitives-micro.js:430` | *"Tag brushed & inkpress typography labels need a re-design"* (`highlightBlock` ragged dot-spill behind `S.tag` + label/title hierarchy) |
| `W1-B` | `s-dim-live-clip` | CHANGE | `engine/ink.js:1395,1679,2392` | `02-primitives-micro.js:488-509` | *"first col figure needs a redesign"* (col 1 draws bare `S.plotBox` + flat `c1`/`c2` `S.rect`s; col 2 links to W1-A's new glow+fade) |
| `W1-B` | `micro-dimline` | CHANGE | `engine/micro.js:593-639` | `02-primitives-micro.js:670` | *"drawn in new style & a bit differently"* |
| `W1-B` | `micro-scalebar` | CHANGE | `engine/micro.js:642-669` | `02-primitives-micro.js:715` | *"drawn in new style the backdrop figure, better colors & design"* (plus Atlas specimen backdrop!) |
| `W1-B` | `micro-leader` | CHANGE | `engine/micro.js:1106-1228` | `02-primitives-micro.js:996` | *"drawn in new style, ensure the text does not go out of bounds and is robust"* |
| `W1-B` | `micro-knockout-label` | CHANGE | `engine/micro.js:180-308,1229-1271` | `02-primitives-micro.js:1048` | *"drawn in new style - re-design"* (replace hard digital `rectSharp` knockout) |
| `W1-B` | `micro-marker` | CHANGE | `engine/micro.js:1325-1447` | `02-primitives-micro.js:1103` | *"drawn in new style & better designs - keep the underline . box"* (**preserve `underline` & `box`**; replace noisy circling/brackets) |
| `W1-B` | `micro-cell` | CHANGE | `engine/micro.js:1448-1540` | `02-primitives-micro.js:1138` | *"complete redesign - drawn in new style"* (high fan-out: `attentionGeometry`, `convWindow`, `detail-*`) |
| `W1-B` | `micro-bluntarrow` | CHANGE | `engine/micro.js:1272-1324` | `02-primitives-micro.js:1183` | *"redesign drawn in new style"* |
| `W1-C` | `part-wheel` | CHANGE | `engine/parts.js:315` (`wheel`) | `03-parts-stickers-tiles.js:395` | *"drawn in new style the dark one"* — `fc: 'ink'` renders tyre cream `#F5EAD3` in `night`! |
| `W1-C` | `tile-table` | CHANGE | `engine/tiles-core.js:184-201` | `03-parts-stickers-tiles.js:490` | *"i need to see some other designs for this"* (uses `dots1`/`dots2` behind text -> fails `toneBehindText`) |
| `W1-C` | `detail-receptor` | CHANGE | `engine/tiles-bio.js:1501-1604` | `04-details-bio-dl.js:709` | *"add a better effect at the end when the small pink dot shines, maybe more glow or more (show me), also diff colors in dark theme"* |
| `W1-C` | `detail-synapse` | **NOTE** | `engine/tiles-bio.js:1605-1720` | `04-details-bio-dl.js:742` | *"change colors in dark theme"* |

---

## 2. Disjoint Parallel Workers (Max 3 — Claude Opus 5.5)

### Worker `W1-A`: Core Riso, `S.*` Primitives, Tags & Global Glow/Fade Engine
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES (DO NOT TOUCH anything outside):**
  - `engine/riso.js`, `engine/ink.js`, `engine/looks.js`
  - `out/asset-atlas/sections/01-foundations.js`
  - `gemini-v1/v5-redesign/reviews/w1-a/` (prototype & verification HTML/PNGs)
- **Stage 1 — 3-Variant Quick Prototype Gate (Review FIRST before editing engine files):**
  Create ONE self-contained HTML harness in `gemini-v1/v5-redesign/reviews/w1-a/variants.html` rendering Options **A / B / C** side-by-side in BOTH `rose` and `night` for:
  1. **Global Focus Glow + Background Dim-Fade** (replacing `focusMark` circling rings symmetrically in BOTH `rose` & `night`, AND working cleanly on `S.plotBox`/containers without violating `glowLeak`!). E.g. `(A)` soft multi-pass tinted watercolor halo + gentle `0.55` dim, `(B)` crisp soft-focus luminous bloom + stronger `0.42` dim, `(C)` subtle ink-bleed aura + `0.48` dim + faint soft shadow lift.
  2. **`S.tag` & `highlightBlock` + Typography Hierarchy** (`s-text-title`). E.g. `(A)` Soft Pastel badge pill with offset `c4` shadow + 4B edge, `(B)` Crayon marker underline/wash strip (no ragged dots), `(C)` Bracketed tab card with colored left accent bar.
  3. **`S.bar` & `S.table`** in V4 style (3 compact side-by-side looks).
  Capture ONE Chrome contact sheet (`TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1`) and wait for user selection.
- **Stage 2 — Production Implementation (After user picks A/B/C):**
  1. **Discard `brush.bold` & `brush.dry` (`engine/riso.js:128-129`, `01-foundations.js:552-553`):** Remove from `VARIANTS.brush` & Atlas pen grid; add silent fallback to `sketch`/`soft` inside `Ink.riso.draw` so no legacy scene crashes.
  2. **Fix Global Focus Glow + Fade (`engine/ink.js:2392-2637` + `S.plotBox` `live` handling):**
     - Expose a clean, documented public focus/glow API (e.g. `S.g({ live, dim })` / `S.focusGlow(...)`) that works on **both** `rose` and `night` AND on grounded cards/plots (`S.plotBox` + shapes), **without** drawing felt circles (`focusMark(..., isRound=true)` disabled by default!). Ensure `glowLeak === false` still holds cleanly.
  3. **Upgrade `S.brace`, `S.rect`, `S.poly`, `S.circle`, `S.wedge`, `S.bar`, `S.table`, `highlightBlock`/`S.tag`/`S.label`/`S.num`/`S.note`, `S.look.title`:**
     - **HARD RULE:** **Leave `S.ring` and `S.arc` untouched!**
     - Preserve `S.g({ reg: true })` crisp instrument mode (`wobble: 0, off: false`) vs Print register (`sketch`/`soft`, `S.plotBox`, crayon/cell).
     - Keep `S.table` modular (customizable `colW`, `rowH`, header styles, zero baked domain assumptions) and `S.tag` cleanly reusable by `detail-tokens` and `tree/topdown`.
  4. **Update `out/asset-atlas/sections/01-foundations.js`:** Drop `pen-brush-bold`/`dry` cards, redraw `reg-vs-hand` (`L1011`) in V4 `S.plotBox` + 4B style.
  5. **Verify:** Run pure-Node tests (`v4-engine`, `v3-engine-guardrails`, `v2-visual-engine`, `forms1..3`, `openings`) + render final `rose`/`night` verification sheet + `no-chrome` check.

---

### Worker `W1-B`: `Ink.micro.*` Full V4 Upgrade & `s-dim-live-clip`
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "high"`, `isolation: "shared"`
- **OWNED FILES (DO NOT TOUCH `engine/ink.js` or other files outside):**
  - `engine/micro.js`
  - `out/asset-atlas/sections/02-primitives-micro.js`
  - `gemini-v1/v5-redesign/reviews/w1-b/`
- **Note on coordination with `W1-A`:** `W1-B` MUST keep `Ink.micro.*` decoupled from `W1-A`'s `engine/ink.js` edits — use public `S.*` / `Ink.riso.*` primitives and coordinate focus/glow styling in Stage 2 with the locked Wave 1 look.
- **Stage 1 — 3-Variant Quick Prototype Gate:**
  Build `gemini-v1/v5-redesign/reviews/w1-b/variants.html` showing **Options A / B / C** in `rose` + `night` for:
  1. **`Ink.micro.cell`** (`1448-1540`): replace digital `rectSharp` + hairline bar with 3 tactile V4 options (e.g., `(A)` rounded cream/dark paper stock + crayon polarity fill + 4B pencil frame, `(B)` soft pastel swatch + thick colored end-cap bar + clean value pill, `(C)` layered micro-card with clipped `-24°` crayon wash + optional bar). Ensure **zero `toneBehindText`**, high contrast on `night`, and clean scaling for `attentionGeometry` / `convWindow` / `detail-tokens`.
  2. **`Ink.micro.knockout` + `Ink.micro.label` + `Ink.micro.leader` + `Ink.micro.marker`**: replace sharp `rectSharp` knockouts & noisy marker rings. Keep `underline` & `box` inside `micro.marker`; show 3 clean V4 variants for `knockout`, `leader`, and non-circling `marker` highlight.
  3. **`Ink.micro.dimLine` + `Ink.micro.scaleBar` + `Ink.micro.bluntArrow`**: 3 cohesive V4 Instrument-register treatments (including `scaleBar` backdrop figure + configurable unit string).
  Capture ONE Chrome contact sheet and wait for user selection.
- **Stage 2 — Production Implementation (After user pick):**
  1. Implement chosen V4 designs across `micro.cell`, `micro.knockout`, `micro.label`, `micro.leader` (**MUST enforce `within` stage/card bounds clamping so leader text NEVER goes out of bounds and line never crosses text**), `micro.marker` (**keep `underline` and `box`**; replace circling `circle` mode or add soft glow highlight), `micro.dimLine`, `micro.scaleBar` (clean backdrop & configurable unit/color), `micro.bluntArrow` (crisp, readable T-bar inhibitor).
  2. Update `out/asset-atlas/sections/02-primitives-micro.js`:
     - Redesign **`s-dim-live-clip` col 1** (`L488-509`): replace flat `c1`/`c2` `S.rect`s with expressive V4 objects showing dim vs lit + clean clip.
     - Refresh `micro-dimline`, `micro-scalebar` (re-drawn V4 specimen backdrop figure + colors), `micro-leader`, `micro-knockout-label`, `micro-marker`, `micro-cell`, `micro-bluntarrow` demo cards.
  3. **Verify:** Run relevant unit tests + render `02-primitives-micro` verification sheet in `rose` + `night` + `no-chrome`.

---

### Worker `W1-C`: `part-wheel`, `tile-table` Options, `detail-receptor` & `detail-synapse`
- **Model:** `claudeAgent` / `claude-opus-5-5`, `effort: "medium"`, `isolation: "shared"`
- **OWNED FILES (DO NOT TOUCH `engine/ink.js`, `engine/micro.js`, or `01`/`02`):**
  - `engine/parts.js` (ONLY `wheel` around `:315` + shared wheel helpers)
  - `engine/tiles-core.js` (ONLY `table` around `:184-201`)
  - `engine/tiles-bio.js` (ONLY `receptor` `:1501-1604` & `synapse` `:1605-1720`)
  - `gemini-v1/v5-redesign/reviews/w1-c/`
  - *(Note: `03-parts-stickers-tiles.js` & `04-details-bio-dl.js` Atlas section wrappers are updated cleanly by Wave 5 `W5-A`, though `W1-C`'s live engine edits immediately reflect when viewing those cards in Atlas!)*
- **Stage 1 — 3-Variant Quick Prototype Gate:**
  Build `gemini-v1/v5-redesign/reviews/w1-c/variants.html` showing **Options A / B / C** in `rose` + `night` for:
  1. **`Ink.tile('table')`** (**REQUIRED by user:** *"i need to see some other designs for this"*, **ZERO `dots1/dots2` behind text**!):
     - `(A)` Soft Pastel mini-plate (`plateShadow` + 4B edge) with crisp `c3` left highlight bar on active row,
     - `(B)` Crayon-washed highlight band (solid/soft crayon edge, zero dots) + clean typographic header divider,
     - `(C)` Ruled sketch-ledger card with alternating `paper`/`paper2` row tint + dot-free indicator pip on active row.
  2. **`Ink.detail.receptor`** end activation effect (`p -> 1` when `g.phos` shines — *"maybe more glow or more (show me), also diff colors in dark theme"*):
     - `(A)` Multi-ring luminous radial burst + soft spark rays around `g.phos` + `night` teal/gold palette,
     - `(B)` Expanding crayon bloom halo + rising phosphorylation pulse particles + `night` rose/cyan contrast,
     - `(C)` Warm incandescent dual-layer aura + crisp energy ripples propagating into cytoplasm.
  3. Quick visual check of **`part-wheel`** (`night` dark tyre fix — dark charcoal/slate rubber `#2B2542` or `#1F1A3D`/`DEEP` rimmed with `ink`/`mute` spokes instead of `fc: 'ink'` turning cream!) and **`detail-synapse`** `night` color palette tuning.
  Capture ONE Chrome contact sheet and wait for user pick.
- **Stage 2 — Production Implementation:**
  1. Fix `wheel` in `engine/parts.js` (dark-aware tyre token + V4 craft in both `rose` & `night`).
  2. Implement chosen `Ink.tile('table')` in `engine/tiles-core.js` (and keep `tile('table')` modular/parameterizable). Confirm `toneBehindText === 0`.
  3. Implement chosen `receptor` end glow + `night` colors, and `synapse` `night` color tuning in `engine/tiles-bio.js`.
  4. **Verify:** Run `node --test test/tiles-core.test.mjs test/tiles-bio.test.mjs test/detail-tissue.test.mjs` + final `rose`/`night` contact sheet + `no-chrome`.

---

## 3. Wave 1 Exit Checklist (For Orchestrator Before Opening Wave 2)

1. Confirm user has visually reviewed and approved all 3 worker chats (`W1-A`, `W1-B`, `W1-C`).
2. Update [PROGRESS-AND-NEW-APIS.md](PROGRESS-AND-NEW-APIS.md) Wave 1 section to `[SIGNED OFF]`, documenting:
   - Exact signature/options of the new **Focus Glow + Fade API** (used by Waves 2 & 3 to eliminate circling everywhere),
   - Exact `S.tag` / `S.bar` / `S.table` / `S.brace` / `S.rect` / `S.poly` / `S.circle` / `S.wedge` signatures,
   - Exact `Ink.micro.{cell, knockout, label, leader, marker, dimLine, scaleBar, bluntArrow}` signatures & options,
   - Exact `part('wheel')`, `tile('table')`, `detail.receptor`, `detail.synapse` updates,
   - Pure-Node test status.
