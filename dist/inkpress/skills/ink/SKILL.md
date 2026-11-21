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
- **Depth & motion:** Overview ("what is X") = 1 figure; explain ("how does X work") = overview + 1-2 closer looks (`tour`); math/by-hand = worked calculation with `"motion": "teach"`. Move only a real domain driver (`params`), reveal order (`build-up`/`follow-one`), or step-by-step film (`ink-motion`), never fake `"progress"`.

Write one plan line and follow it:
`PLAN: figures=<n> | <id>: sees="<pictures>" op=<op> in=<in> q="<topic>" | tour=<parts|none> | format=<f> | calls<=<budget>`
- `op`: `compare | relate | distribute | sequence | hierarchy | part-whole | transform | calc | lookup`
- `in`: `points | series | groups | tree | steps | table | matrix | vectors | expr | parts`
- Models/architectures: `op=sequence in=parts` + `"architecture"`/`"model"` in `q`. Budgets: 2 calls (recipe), 5 (form), 8 (custom slot).

## 2. Progressive-disclosure moves

| Step | Command | Notes |
|---|---|---|
| discover | `ink catalog --intent "<topic>" [--op <op> --in <in>] --compact` | or `ink pick --q "<topic>"`; returns Rung 1/2/3 + schema hint (format-neutral unless `--format` passed) |
| inspect | `ink catalog --inspect <form[/variant]\|tile:<id>\|detail:<id>\|slot\|tour> --compact` | replaces reading full cards; `cards/index.md` is the 1-page directory; `ink card <name>` for prose card |
| start | `ink init --form <f> [--variant <v>] --pattern <p> --out figs/<id>.json` | or `--recipe <id>`, `--slot --name <id> --pattern <p>`, `--tour --overview ... --stops ...` (`ink catalog --scaffold slot` also writes verified `.json` + `.slot.js`) |
| pre-check | `ink catalog --budget-check figs/<id>.json --compact` | catches schema, word-cap, part-cap & slot-hygiene issues before Chrome (`exit 2` on FAIL) |
| build | `ink build figs/*.json --format <still\|slide\|html\|page\|video> --out <dir\|file>` | one call for all figures of a lesson; pass `--target slide\|page\|column\|video` when embedded |

**Rungs & modes:** Rung 1 (recipe: `RUN:` or `--recipe` for own data) & Rung 2 (form + data) run in `eco`/`standard`/`premium`. Rung 3 (`ink init --slot` / `ink catalog --scaffold slot`) runs in `standard`/`premium` (`eco` refuses). Rung 4 (custom multi-part scenes) requires `premium` and only opens `DESIGN.md` if needed. Save approved figures with `ink keep figs/<id>.json`.

## 3. Rules that save tokens & turns

- Read ONLY what `ink catalog`/`pick` names. Never browse `engine/`, `forms/`, or `patterns/`.
- For motion, zooms, or step-by-step math (`shots`), use `ink-motion` / `ink-lesson`; for parts of a recipe, extract one part as its own figure.
- In `eco`, ship on `OK` without opening PNGs. In `standard`/`premium`, inspect the output ONCE, fix at most once, and rebuild once. On `STOP` (failed twice) or `ERR`, report that exact line to the user.
- Keep `title` `null` unless asked (<= 4 words). Put `question`/`answer` in the host, never drawn in the figure; never hand-pick coordinates, sizes, or hex colours in specs.
- Looks (`--look plate|poster`, `--pal rose|night`) come from `~/.inkpress/profile.json` unless requested (`ink profile --set ...`).

## 4. Under another skill

The host owns prose, titles, and layout; Inkpress owns every figure. See `HOSTS.md` once when embedding.
