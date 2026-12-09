---
name: ink-motion
description: Hand-drawn motion graphics that explain a calculation or system by moving its parts (zoom from the whole into one part and back, values flying, results landing). Use for "animate", "motion graphic", "show it moving", "zoom into", "how is X computed step by step", or when a still cannot show order, flow or change.
---

# Inkpress Motion (`ink-motion`)

Author a v8 film (`Ink.lesson({...})` in `lessons/<id>.js`); runtime handles placement, camera, and derived math. `ink` = `bin/ink` (shares `../ink/_kit`).

**Golden Rule:** Minimal prose never means minimal information — make every visual information-rich through crisp, registered (`S.g({ reg: true })`) structural detail, clear causal motion, and visual cues rather than bare shapes or sloppy wobble/offset fills.

## 1. Think in parts, not scenes

Use `ink-motion` when learners need **order**, **dataflow**, step-by-step `calc`, whole-to-part zoom (`dive` / `rise` / `focus`), or a what-if `knob` (single still -> `ink`).

Each `data` key and `ops` output is a part: `pick` lifts a row/column/cell (`do NOT set blank: true` on `pick`), `stage` composes parts + operators + faded context (`{ id, s: 0.6, a: 0.45 }`, `s >= 0.54`), and `focus` pushes in without rebuilding.

## 2. Progressive-disclosure workflow

1. **Scaffold a valid v8 film starter** (`shot:`, `rowTex`/`colTex`, valid `pick`, closing `q`):
   ```bash
   ink catalog --scaffold film --name <id> --ops <fn1,fn2,...> --out lessons/<id>.js --compact
   ```
   Starter `--ops`: `pick,mul`, `pick,mul,map`, `map,sum,div`, `matvec`, `matvec,add`, `matvec,map`, `matvec,add,map`, `dot`, `map`, `sum,div`.
2. **Discover cuts, ops, and calc styles on demand** (full contract: `lesson/README.md`):
   ```bash
   ink catalog --list cuts --compact           # wide, dive, rise, hero, dock, meet, close, pull, focus, stage
   ink catalog --list comps|cues|fx --compact  # comps, cues, Ink.fx, ops, calcStyles, qStyles
   ink catalog --inspect cut:stage --compact
   ```
3. **Edit ONLY `data`, `ops`, `objects`, `beats[*].say`, `beats[*].q`**, keeping:
   - Colour = identity (`x c1`, `W c4`, `b c2`, answer/shares `c3`, intermediates `ink`).
   - Hard caps: `q <= 8` words (last beat), `say <= 14` words, `think.q <= 12` words, `<= 2` knobs/beat, vectors `<= 6` cells, matrices `<= 4x4`, `s >= 0.54`.
   - Zero typed derived numbers or retired v2 keys (`rows`/`rowRole`/`layout`/`show`/`dotUnroll`/`fanOut`).
   - `STORY_PLAN` (1 focal idea/beat, 5-year-old clarity); `title` `null`/`hold: 'solo'`; nothing behind text/digits (no halftone dots, patches, or capsules).
4. **Pre-check, lint, stills, video:**
   ```bash
   ink catalog --budget-check lessons/<id>.js --compact && ink lesson lint lessons/<id>.js --strict-v8
   ink lesson build lessons/<id>.js --format still --out out/<id>/shots   # or: node lesson/shots.mjs <id> plate rose <outDir>
   ink lesson build lessons/<id>.js --format video --out out/<id>         # or --format play / --format page
   ```

## 3. Visual lock, attention & FX (v3; `../ink/_kit/docs/DESIGN.md` §§11–14, `../ink/_kit/docs/ENGINE.md`)

- **Plate, pens, type & contrast:** Oil-pastel (`pi = 0.42`, no calm band), crayon frame, **nothing behind text** (invisible `S.plotBox`, no wireframe boxes; tables/cards/bars stay). **4B** + `fill: 'crayon'` (`pen: 'felt'` opt-in; Night large `0.5×`/`0.72`), `RisoPens.cell()` small bodies. Type (`>= 34 px`): `S.label`/`S.text`/`S.tag`/`defObj.label` `48` (`44–56` open, `<38` fail), axes `38`/`>= max(44,tick+6)`, dock `46/38/44`, reject/step `42`, `S.math` `60–72` by plots (`80–100` alone, `\dfrac`, no `a / b`), pencilized Shantell 600 (`36–46`). `< 3.05:1` lifts `>= 3.15:1`. Gates: `canvasUtilization` (`>= 55%`), `textScaleToSpace`, `restingContrast`, `motionLiveness`, `attentionChoreography`, `rosePensOnly`, `focusBlurOnlyDimmed`, `noContainerGlow`.
- **Focus & Attention:** Focus: `live: 1`. Rose: 4 duotone pens, focus lifts the under-print `0.85->1.00`, others `0.30` + `2.5 px` blur, no breathing; Night: text/equations get one own-hue halo, shapes (curves, arrows, dots, bars, cards) two own-hue layers around a lit core (no shimmer/breathing), others `0.42`; structure solid. `subCues`: `focus` (`'partId'`, `'partId:subKey'`, `'@tag'`, arrays), `spotlight: { targets, zoom, dim }` (`zoom: true|'wide'|partId`), `release: true` (`A->B->A`). Helpers: `\focus{key}{expr}`, `ctx.spot(key, opts?)`, `ctx.live/isFocused/dim/alpha/focusKeys/hasSubFocus/spotlightActive`. `autoGlow` never draws `pState.box` rings (`glowD`/`glowPts` only; `S.focusGlow <= 8%` cap; `autoGlow: false` opts out). Bare labels + 4B leader (`28 px` clear).
- **`Ink.motion` (`ctx.motion`, `reg: true`, deterministic, `>= 34 px`; `E`: `'lin'|'io'|'out'|'in'|'back'|'spring'`):** `subSpan(p, idx, count, { overlap, dwell, ease })`; `tweenValue(from, to, p, { dec, sign, prefix, unit, suffix, ease })`; `followCurve(curveOrPts, p, { steps, ease, clamp })`; `stepPath(wps, p, { mode: 'roll'|'hop'|'bounce'|'slide', curveFn, arcHeight, dwell, ease, speedScale, squash })` + `drawStepPath` / `drawRollAlong` (`drawMarker(S, st)` `x,y,angle,scaleX,scaleY`); `morphPts(ptsA, ptsB, p, { closed, count, align, ease })`.
- **`Ink.fx` & rejection (`ENGINE.md` V5; cue `['fx', id, target, opts]` in `Ink.cue.compile([...])` or a video subCue `"cues": [...]`):** `stepPath`, `bouncePath`, `rollAlong`, `morphShape`, `trace`, `sweep`, `travel` (`dur: 1.4`, `carry`), `pulse`, `pop`, `bluntArrow`, `dualSync`, `basisShear`, `gridWarp`, `ponder`. Not fx ids: `Ink.fx.qMark(S, cx, cy, r, opts)` draws the "?" mark directly; `annotate` is its own cue verb, `['annotate', target, opts]`. Wrong `S.*` items take `rejected: 1` (+ `rejectNote`): the engine draws a `c2` margin bracket, never a strike or X; Beat 0 title solo.

## 4. Under another skill (`video`, `class`, `deck`)

Builds MP4 (`--format video`) or motion HTML (`--format play`/`--format page`) with `--audio` (`kokoro` `af_heart` + earcons). For 3–9 min narrated episodes + offline 9-section L3+ `InkClassShell` HTML, use `ink-video`. Host owns prose/layout.