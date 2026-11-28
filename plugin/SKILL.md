---
name: ink
description: Inkpress, one hand-drawn riso-print look for any teaching visual (still, slide deck, live HTML, lesson-page figure, short video). The picture explains, text only names. Use for "draw", "figure", "diagram", "chart", "tree", "flow chart", "distribution", "table", "matrix", "in my style", "inkpress", or when class, deck or video needs a figure.
---

# Inkpress

You choose, fill in raw data, and build. The kit owns layout, type size, colour, motion, and verification. `ink` = `bin/ink` inside this skill folder (use its full path in shell calls).

**Golden Rule:** Minimal prose never means minimal information — make every visual information-rich through crisp, registered (`S.g({ reg: true })`) structural detail, clear causal motion, and visual cues rather than bare shapes or sloppy wobble/offset fills.

## 1. Plan first, before ANY tool call

Decide the picture before any command:
- **What does the learner SEE?** Name concrete pictures (`image`, `network`, `curve`, `table`, `tree`, `helix`), never labelled circles. Give every `blocks`/`flow` stage a picture tile showing the SAME small example progressing one step later.
- **Arrangement & parts:** Chain -> `row`, cycle -> `loop`/`cycle`, hub -> `hub`, fork -> two-item row. At most **6 pictured parts** and **12 content words** on stage (1-2 word names; shape chips & row/col roles are exempt). Split > 6 parts into an overview + closer-look figures (joined via `tour`, <= 4 stops).
- **Detailed vs simple:** Insides the learner inspects or overlays (`image`, `mask`, `net`, `vector`, `dna`, `cell`, `Ink.detail.*`) draw crisp and registered (`S.g({ reg: true })`); counts, frames, tables, vessels, gauges, and arrows stay simple; stained specimens keep real stain colours (`true:he.*`).
- **Depth & motion:** Overview = 1 figure; explain = overview + 1-2 closer looks (`tour`); math/by-hand = worked calc (`"motion": "teach"`). Use `STORY_PLAN` (1 focal idea/beat, 5-year-old clarity); move real `params`, reveal order (`build-up`/`follow-one`), or `ink-motion`, never fake `"progress"`.

Write one plan line and follow it:
`PLAN: figures=<n> | <id>: sees="<pictures>" op=<op> in=<in> q="<topic>" | tour=<parts|none> | format=<f> | calls<=<budget>`
- `op`: `compare | relate | distribute | sequence | hierarchy | part-whole | transform | calc | lookup`
- `in`: `points | series | groups | tree | steps | table | matrix | vectors | expr | parts`
- Models/architectures: `op=sequence in=parts` + `"architecture"`/`"model"` in `q`. Budgets: 2 calls (recipe), 5 (form), 8 (custom slot).

## 2. Progressive-disclosure moves

| Step | Command | Notes |
|---|---|---|
| discover | `ink catalog --intent "<topic>" [--op <op> --in <in>] --compact` | or `--list comps\|cues\|fx --compact` / `ink pick --q "<topic>"`; Rung 1/2/3 + schema hint |
| inspect | `ink catalog --inspect <form[/variant]\|tile:<id>\|detail:<id>\|slot\|tour> --compact` | replaces reading full cards; `cards/index.md` is the 1-page directory; `ink card <name>` for prose card |
| start | `ink init --form <f> [--variant <v>] --pattern <p> --out figs/<id>.json` | or `--recipe <id>`, `--slot --name <id> --pattern <p>`, `--tour --overview ... --stops ...` (`ink catalog --scaffold slot` also writes verified `.json` + `.slot.js`) |
| pre-check | `ink catalog --budget-check figs/<id>.json --compact` | catches schema, word-cap, part-cap & slot-hygiene issues before Chrome (`exit 2` on FAIL) |
| build | `ink build figs/*.json --format <still\|slide\|html\|page\|video> --out <dir\|file>` | one call for all figures of a lesson; pass `--target slide\|page\|column\|video` when embedded |

**Rungs & modes:** Rung 1 (recipe: `RUN:` or `--recipe` for own data) & Rung 2 (form + data) run in `eco`/`standard`/`premium`. Rung 3 (`ink init --slot` / `ink catalog --scaffold slot`) runs in `standard`/`premium` (`eco` refuses). Rung 4 (custom multi-part scenes) requires `premium` and only opens `DESIGN.md` if needed. Save approved figures with `ink keep figs/<id>.json`.

## 3. Rules that save tokens & turns

- Read ONLY what `ink catalog`/`pick` names. Never browse `engine/`, `forms/`, or `patterns/`.
- For short kinetic clips (20-60 s) or interactive tensor steppers, use `ink-motion` / `ink-lesson`; for full narrated storytelling teaching videos (3-9 min MP4 + synced L3+ `InkClassShell` HTML), use `ink-video`. For parts of a recipe, extract one part as its own figure.
- In `eco`, ship on `OK` without opening PNGs. In `standard`/`premium`, inspect the output ONCE, fix at most once, and rebuild once. On `STOP` (failed twice) or `ERR`, report that exact line to the user.
- Keep `title` `null` or `hold: 'solo'` (<= 4 words); never put halftone dots, patches, pills, or boxes behind text or digits. Put `question`/`answer` in the host; never hand-pick coordinates, sizes, or hex colours.
- Looks (`--look plate|poster`, `--pal rose|night`) come from `~/.inkpress/profile.json` unless requested (`ink profile --set ...`).

## 4. Visual & lint lock (v3; full rules in `DESIGN.md` §§11–14)

- **Plate & nothing behind text:** Oil-pastel plate (`pi = 0.42`) with crayon-pen frame, **no calm band**, no page-wide dot screen, `<= 3` groups, no collage cards or taped notes. Text, numbers, and equations sit directly on the plate; `S.plotBox` is an invisible layout/lint region (real tables, cards, blocks, rulers, and specimens stay drawn). No flat cards, wireframe text/equation boxes, or repeated full-bleed plot boxes.
- **Pens & crayon fills (default 4B):** Soft 4B crayon pen (`pen: "4b"`, exact in `reg: true`) and `fill: "crayon"` (`mis: 3` print / `mis: 0` in `reg: true`; Night `C1` velvet cross-grain dimmed `0.5×` strength / `0.72` opacity on large non-wash fills, `0.43` shadows) are automatic defaults across primitives. `pen: "felt"` is opt-in only (`S.ring` stays dashed felt); keep `fill: "solid"` only for `paper`/`paper2` knockouts, tiny pixel cells, and faint `<= 0.14` tracks. Small bodies use `S.pip()` / `RisoPens.cell()` + `RisoPens.blobPts()`.
- **Focus & labels (`L3`):** Focus: `live: 1`. Rose keeps every colour and prints the focused notation in the scene's next focus palette; Night glows it (auto `1.0×`, `c1`-`c4` own-shade rest, `P1`-`P4`, breathing, slow fade `0.20`/`0.42`, structure solid, no blur/rings). Bare `L3` labels (`S.tag`/`S.label`): crayon + 4B leader (`28 px` clear, no capsules); `?`: `Ink.fx.qMark`.
- **Type, math (`S1`, `1B + C1-0`) & alignment:** Plate text uses Space Mono 700 with crayon tooth (`#crayon-c1-0`/`#crayon-c1-sm`) and automatic bold math-italic KaTeX symbol islands for Greek/math (`Ink.splitSymbolIslands`, zero fallback glyphs). KaTeX 80–100 px standalone / 60–72 px beside a table or plot (stacked fractions `\dfrac{a}{b}` only, never `a / b`), labels 44–56 px (48 default, 34 floor), hand notes Shantell Sans 600 (never 700) at 36–46 px pencilized (`RisoPens.pencilizeHandText()`). Optically centre columns between boundaries; stacked companions share one vertical axis. Dark = Tokens Night (`night`).
- **Gate:** Lint/`__annCheck()` = 0: `flatBodies`, `flatAreas`, `flatCards`, `wireframeTextBoxes`, `unpenciledHand`, `ungroundedPlots`, `inlineSlashFraction`, `textBackdrop`, `greekFallback`, `nightFillStrength`, `focusNoContainer`, `focusNoBlur`, `roseHueKept`, `roseNoFlip`, `focusPaletteOnlyLive`, `noContainerGlow`, `waxBandHeight`, `labelContainer`, `nightBandContrast`, zero overlaps/out-of-frame.

## 5. Comps & forms (`ENGINE.md` "V5 engine contracts")

- **Composable comps:** `Ink.comp.render(S, id, box, { state: { ...options, parts: [...] } })`. Attention splits into `attentionScores` (raw / scaled / weights gauges) and `attentionMap` (plane + blend); `attentionGeometry` composes both. `convWindow`, `tissueSpecimen`, `phasePortrait`, `toggleSwitch`, `bayesPopulation`, `rocLinked` all take `parts` and custom labels (`labels`, `genes`, `unit`, `layout`).
- **Forms:** `matrix` `rows`/`cols` = `{ role, names }`; `heat` omits readout unless `data.readout: 'det'`. `flow` `steps[i].via` puts the verb on the arrow. `blocks` `op` = pictogram discs; `bars` rows -> stacked whole.

## 6. Under another skill

The host owns prose, titles, and layout; Inkpress owns every figure. See `HOSTS.md` once when embedding.

## Runtime Signatures

- `drawMarker(S, st)`: `opts.drawMarker` of `Ink.motion.drawStepPath(S, waypoints, p, opts)` / `Ink.motion.drawRollAlong(S, curveOrPts, p, opts)`; `p` = progress 0..1 (fixed in a still). Replaces the default bead. `st`: `x`, `y`; roll adds `dx`, `dy`, `angle`; step adds `scaleX`, `scaleY`. Return ignored; the call returns `st`. Ex: `Ink.motion.drawRollAlong(S, pts, 0.6, { drawMarker: (S, st) => S.dot(st.x, st.y, 12, { c: 'c2' }) });`
- `strikeBox`, `autoGlow`: video `assets.js` part fields only; no effect in stills.
- `ctx.beat`: video and lesson runtime only; stills have no beats.
