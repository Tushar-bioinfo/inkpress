---
name: ink-motion
description: Hand-drawn motion graphics that explain a calculation or system by moving its parts (zoom from the whole into one part and back, values flying, results landing). Use for "animate", "motion graphic", "show it moving", "zoom into", "how is X computed step by step", or when a still cannot show order, flow or change.
---

# Inkpress Motion (`ink-motion`)

Author one v8 film spec (`Ink.lesson({...})` in `lessons/<id>.js`). The runtime places objects, moves the camera, and computes every derived number. `ink` = `bin/ink` inside this skill folder (shares `../ink/_kit`).

**Golden Rule:** Minimal prose never means minimal information — make every visual information-rich through crisp, registered (`S.g({ reg: true })`) structural detail, clear causal motion, and visual cues rather than bare shapes or sloppy wobble/offset fills.

## 1. Think in parts, not scenes

Use `ink-motion` whenever the learner needs **order**, **dataflow**, a **step-by-step calculation** (`calc`), a **whole-to-part zoom** (`dive` / `rise` / `focus`), or a what-if `knob` (if one still suffices, use `ink`).

Every `data` key and every `ops` output is a standalone part: use `pick` to lift a row, column, or cell out (`do NOT set blank: true` on a `pick` output), `stage` to compose parts with operators + faded context (`{ id, s: 0.6, a: 0.45 }`, always `s >= 0.54`), and `focus` to push in without rebuilding the scene. Borrow small moves from `lessons/softmax.js` and `lessons/parts-demo.js` — never copy whole films blindly.

## 2. Progressive-disclosure workflow (saves >70% tokens)

Instead of memorizing full tables or boilerplate, run `ink catalog`:
1. **Scaffold a valid v8 film starter** (already uses `shot:`, `rowTex`/`colTex`, valid `pick`, and closing `q`):
   ```bash
   ink catalog --scaffold film --name <id> --ops <fn1,fn2,...> --out lessons/<id>.js --compact
   ```
   Supported starter `--ops` combinations: `pick,mul`, `pick,mul,map`, `map,sum,div`, `matvec`, `matvec,add`, `matvec,map`, `matvec,add,map`, `dot`, `map`, `sum,div`.
2. **Discover available cuts, ops, and calc styles on demand:**
   ```bash
   ink catalog --list cuts --compact     # 10 v8 shots: wide, dive, rise, hero, dock, meet, close, pull, focus, stage
   ink catalog --list fx --compact       # 9 lmath ops, 7 activations, 7 calcStyles, 6 v8 doVerbs, qStyles
   ink catalog --inspect cut:stage --compact
   ```
   Full authoritative spec & shot contract: read `lesson/README.md` once when needed.
3. **Edit ONLY `data`, `ops`, `objects`, `beats[*].say`, `beats[*].q`**, keeping:
   - Colour = identity (`x c1`, `W c4`, `b c2`, answer/shares `c3`, intermediates `ink`).
   - Hard caps: `q <= 8` words (use on last beat), `say <= 14` words, `think.q <= 12` words, `<= 2` knobs/beat, vectors `<= 6` cells, matrices `<= 4x4`, `s >= 0.54`.
   - Zero typed derived numbers; zero deprecated v2 keys (`rows`/`rowRole`/`layout`/`show`/`dotUnroll`/`fanOut`).
4. **Pre-check, lint, stills, video:**
   ```bash
   ink catalog --budget-check lessons/<id>.js --compact && ink lesson lint lessons/<id>.js --strict-v8
   ink lesson build lessons/<id>.js --format still --out out/<id>/shots   # or: node lesson/shots.mjs <id> plate rose <outDir>
   ink lesson build lessons/<id>.js --format video --out out/<id>         # or --format play / --format page
   ```

## 3. Under another skill (`video`, `class`, `deck`)

`ink-motion` builds the MP4 (`--format video`) or motion HTML (`--format play` / `--format page`). The host skill owns narration, prose, and page layout, and embeds the output.
