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
- Keep `title` `null` or `hold: 'solo'` (<= 4 words); never place halftone dots behind body text or table digits (the engine's hero-number stamp is handled automatically). Put `question`/`answer` in the host; never hand-pick coordinates, sizes, or hex colours.
- Looks (`--look plate|poster`, `--pal rose|night`) come from `~/.inkpress/profile.json` unless requested (`ink profile --set ...`).

## 4. V4 look (locked; full rules in `DESIGN.md` section 11)

- **Plate & silhouettes:** oil-pastel background straight on the plate, no page-wide dot screen, <= 3 groups, no collage cards or taped notes. A cream band (`PAL.paper`, blur 22 px, 0.7) sits behind figure/plot boxes only; bare text, equations, apparatus, and physical metaphors sit directly on the plate. Never repeat identical full-bleed `S.plotBox` rectangles across scenes or draw wireframe rounded-rectangle text/equation boxes (`wireframeTextBoxes`).
- **Boxes:** every genuine coordinate plot, matrix, table, or specimen box = `shadowBox()` + `RisoPens.plotFill()` Soft Pastel stock + drawn `edges()`; never a flat paper card or bare axes on the pastel.
- **Pens & crayon fills (default 4B):** **4B soft sketch pencil (`pen: "4b"`)** is the automatic default pen whenever `engine/riso.js` is loaded across all geometry primitives (`S.line`, `S.path`, `S.arrow`, `S.axes`, `S.rect`, `S.poly`, `S.circle`, `S.wedge`, `S.brace`, `S.arc`, `S.wave`), including dashed strokes and `reg: true` (`exact: true`, zero wobble/offset, `S._cameraScale` screen-space scaling); `pen: "felt"` is explicit opt-out only and `S.ring` stays felt dashed. **`fill: "crayon"`** works in both print register (`mis: 3`) and `reg: true` (`mis: 0`) across Rose and Night (`C1`) and replaces flat `fill: "solid"` / legacy dot `fill: "shade"` on colored data areas, bars, wedges, and bodies (keep `solid` only for `paper`/`paper2` knockouts, tiny grid/pixel cells, and faint `<= 0.14` tracks).
- **Small bodies:** cells, nuclei, pips and dots use `S.pip()` / `RisoPens.cell()` + `RisoPens.blobPts()`, never flat fill + hairline.
- **Type:** KaTeX 80-100 px alone, 60-72 px beside a table/plot; mono labels outside a table 34-36 px; hand notes Shantell Sans 600 (never 700), 36-38 px, pencilized with `RisoPens.pencilizeHandText()` inside `window.__ink.ready`.
- **Math:** stacked fractions only (`\dfrac{a}{b}`), never `a / b`.
- **Alignment:** optically centre a column between its two boundaries; stacked companions share one vertical axis.
- **Dark:** `night` = Tokens Night (deep dark plot stock, indigo-black shadow).
- **Gate:** lint and `__annCheck()` must report 0 for `flatBodies`, `flatAreas` (`flatArea` warning), `flatCards`, `wireframeTextBoxes` (`wireframeTextBox`), `unpenciledHand`, `ungroundedPlots`, `inlineSlashFraction`, plus no overlaps and nothing outside the frame.

## 5. V5 options worth knowing (full list: `ENGINE.md` "V5 engine contracts")

- **Composable comps:** `Ink.comp.render(S, id, box, { state: { ...options, parts: [...] } })`. Attention splits into `attentionScores` (raw / scaled / weights gauges) and `attentionMap` (plane + blend); `attentionGeometry` is the preset that composes both. `convWindow`, `tissueSpecimen`, `phasePortrait`, `toggleSwitch`, `bayesPopulation`, `rocLinked` all take `parts` and custom labels (`labels`, `genes`, `unit`, `layout`).
- **Forms:** `matrix` `rows` / `cols` = `{ role, names }`; `heat` shows no readout unless `data.readout: 'det'`. `flow` `steps[i].via` puts the verb on the arrow. `blocks` `op` = pictogram discs; `bars` rows -> stacked whole.
- **Focus:** Hybrid glow + fade (siblings 0.38 on `rose`, 0.42 on `night`; cue `spotlight` 0.45); never circle a target. One `?` mark: `Ink.fx.qMark`.

## 6. Under another skill

The host owns prose, titles, and layout; Inkpress owns every figure. See `HOSTS.md` once when embedding.
