# Inkpress: from a scene kit to a design plugin

> Status: **historical** — v2 design plan (19 Nov 2026), implemented. Current rules live in `plugin/SKILL.md` and `DESIGN.md`; the teaching upgrade plan is in `../notes/PLAN-teach.md`.

Inputs: your past sessions and both project repos (dug by Gemini Hydrogen medium, saved in
`ref/history-findings.md`), a design review by Astra 6.2 (high effort), and a review plus build
breakdown by the Neon orchestrator. Section 11 says where they disagreed and what I chose.

## 1. The goal in four lines

- **A design plugin, not a format plugin.** It owns how things look and how a picture explains. It does
  not own the lesson: `class`, `deck` and `video` keep their teaching rules and call it for figures.
- **One style everywhere:** live HTML, still image, lesson page, slide (pptx), video.
- **Agents pick, they do not invent.** A small tool names the kind of picture that fits, hands over
  the one page to read, and builds and checks in one command.
- **Cheap by construction.** Few tool calls, small reading, no review loops.

## 2. What your own history says

| Problem | Evidence | What the plan does |
|---|---|---|
| Cost is calls x context | Your own measurement (`docs/inefficiencies.md` in both projects): every tool call re-reads the whole chat. Nine video scenes cost $1.20 to $2.35 each over 20 to 43 calls; one two-lesson chat cost $11.00 over 99 calls | Section 6 budgets **calls**, not only reading. One command per figure, many figures in one command |
| Fix and screenshot loops | One video scene spent 83 % of its cost in look-and-fix rounds and opened 18 images. "i dont want hundred of tests done at each step" (13 Nov) | One check, one repair, stop. Errors name the element and the fix on one line |
| Whole manuals read "just in case" | Class agents read about 9,500 words before writing; 74 source digs in 9 video builds | The agent sees SKILL.md, one card, the tool. The engine is hidden |
| Stale docs bring old bugs back | "notice old problems still being there" (16 Nov), "run in loops getting same errors" (17 Nov) | Cards and limits are generated from the code, never hand-kept |
| Same template every time | "it should not always be using same hard coded template" (12 Nov) | Sections 4 and 7 |
| Overlap, small text, crammed or empty frames | 31 + 21 complaints across the three projects; "occurs way too much despite me saying so many times" (14 Nov) | Forms own layout; checks measure at the size the figure is shown |
| Slop cards | twin verdict cards rejected as "this slop" (15 Nov) | Banned in the checker, not only in prose |
| A copied engine drifted | video project: a pinned engine "no longer matches its lock" | One install, a lock file, no copies |

Kept because you said you liked it: the printed inks look, bright solid colour on objects, dots that
mean "more", numbers before symbols, one colour per symbol, think stops.

## 3. The machine

```
 request ─▶ ink pick ─▶ ONE of four rungs ─▶ ink build ─▶ still / live / page / slide / video
            (the agent states     (cheapest       (draw + check,
             WHAT it shows;        that fits)       one error line)
             the tool looks up HOW)

 Rung 1  RECIPE       a known explanation, data and answer included. Agent writes nothing.
 Rung 2  FORM + DATA  a known kind of picture. Agent fills a small data file. No coordinates.
 Rung 3  CUSTOM SLOT  a new mechanism. Agent draws ONE clipped box with the pens; the pattern
                      still owns time, layout and the hero number. The out-of-distribution path.
 Rung 4  FREE SCENE   today's hand-written scene. Premium mode only.

 Under every rung:  tokens (colours, sizes, timings) ─▶ pens (the engine) ─▶ parts and stickers
```

Style lives in the pens, so no rung can break it. The story lives in the pattern, so rungs 1 to 3
cannot break it. Only rung 4 trusts the agent with both, and it is the expensive one.

## 4. The pieces

**Forms** (kinds of picture). Each takes data and a box, never coordinates; owns layout, label sizes
and reveal order; computes its own derived numbers from the raw data (a data file with pre-typed
answers is rejected); answers a bad file with the exact field that is wrong.

| Form | Variants (same lesson, different picture) | Typical use |
|---|---|---|
| `tree` | top-down, dendrogram | taxonomy, decision tree, clustering |
| `flow` | row, snake, cycle | pipeline, pathway, algorithm |
| `dist` | dot population, histogram, density curve; one or two groups | sampling, p-values, effect size |
| `plot` | scatter, line, bar, projections | regression, PCA, trends |
| `table` | typed columns: number = bar in cell, category = colour chip, yes/no = tick or hatch, text = label, series = small line | data types, a worked dataset |
| `matrix` | numbers grid, row and column highlight, multiply step, heat cells | linear algebra, attention, confusion matrix |
| `vectors` | plane with arrows, a matrix transforming them | linear maps, eigenvectors |
| `scale` | number line with markers and thresholds | units, cut-offs, logs |
| `equation` | terms lit one at a time, stacked ratio fractions | any formula |
| `whole` | stacked bar, dot grid | proportions |
| `blocks` | row, loop, hub of pictured stages & tiles | architectures, pipelines |

**Patterns** (how the explanation unfolds): `one-driver`, `follow-one`, `build-up`, `compare-two`,
`worked-calc`, `break-it`. These are your teaching styles. Each has a *timed* composition (a driver
changes, the hero answers) and a *static* one for slides and print (the states at the same scale with
a link drawn between them in the centre, so the middle is never empty).

**Recipes.** Pattern + form + variant + raw data + the question the learner can answer from the
marks. Example: "Which line keeps more spread?", the same points projected on two candidate axes,
variances 0.5 and 4.5 computed by the form.

**The picker.** The agent is already a language model, so it does the understanding and the tool
does the lookup. The agent states two facts from a 10-line table in SKILL.md:
`ink pick --op compare|transform|distribute|sequence|relate|part-whole|calc --in points|table|tree|expr --format slide`.
The tool answers in at most 20 lines: `RUNG: 2`, `READ ONLY: cards/plot.md`, the command that writes
a starter data file, the build command. Two readings: it prints both and marks a default.

**Checks** (three new ones, each closing a hole found in review):
- *Named hero.* Today "hero in the centre" measures the box around all ink, so two side charts with
  an empty middle pass (confirmed in `tools/lint.sh`). Forms mark their hero; the check measures that.
- *Size where shown.* A figure placed in a narrow lesson column is scaled to under half; 34 px on the
  stage becomes 13 px. Each target (slide, page, column) has a scale; the form receives the minimum
  font for that target and lays out for it.
- *Numbers as drawn.* The check reads the numbers from the rendered picture and compares them with
  the form's own computation, so a wrong, clipped or misformatted number fails.
Motion checks run only on timed outputs. Slop is rejected by code: an outlined box around text, long
words hidden inside math, dots coating a whole shape, perfectly straight "flat chart" lines.

## 5. Modes and the profile

| Mode | Rungs | New assets | Review | For |
|---|---|---|---|---|
| `eco` | 1, 2 | none, library only | tool checks only, no image opened | daily use, weak models |
| `standard` (default) | 1, 2, 3 | one new part | checks + one strip image, one repair | a new topic |
| `premium` | all | new parts and stickers | + a second model looks once, video | a showpiece |

The tool enforces the mode: in `eco` a request for rung 3 or 4 is refused with the nearest rung-2
form named. Defaults (mode, look, palette, motion) live in `~/.inkpress/profile.json`; words in the
request override them. (Reading `~/.viz-os/learner.yaml` is planned for the later lesson layer.)

## 6. Budget (targets, not yet measured)

| Rung | Tool calls | Agent reads | Agent writes |
|---|---|---|---|
| 1 recipe | 2 (pick, build) | SKILL.md, picker output | nothing |
| 2 form + data | 4 to 5 | + one 40-line card | a 20-line data file |
| 3 custom slot | 8 to 12 | + the pens page | 40 to 80 lines |
| 4 free scene | 20 or more | today's reading list | 100 to 200 lines |

- `ink build` takes many figures at once (`ink build figs/*.json`): a lesson with eight figures is
  one call, not eight. This matters most inside a long class or video chat, where each call is expensive.
- One error line that names the element, its box, the gap and the fix. One repair, then the tool
  returns the failure and the file instead of looping.
- Results are cached by input; an unchanged figure costs nothing.
- Real cost is measured, not guessed: each slice ends with a dry run on a fresh weak model, and the
  transcript goes through your existing `tools/session_cost.py`.

## 7. Variety without chaos

- **Never varies:** the laws, type sizes, what a fill means, one colour per idea. Inside one lesson
  or series the data, colours and form stay fixed for a given dataset.
- **May vary:** which equal variant, mirror, background seed, light direction, sticker, entrance order.
- **Inside a series:** the picker scans that series' own figure files and takes the least-used
  variant. No extra state.
- **Across separate requests:** the kept figures in the library are the memory. Each kept recipe file
  records its topic and variant; the picker scans those files and avoids what the topic already has.
  There is no separate usage log to sync or go stale. `--vary 2` asks for another variant on purpose
  and is saved in the figure file, so every figure can be rebuilt exactly.
- **Honest limit:** variety is bounded by how many good variants exist. Real freshness comes from
  premium runs that add a part, a sticker or a recipe.

**Library** in Box, `vids/inkpress-library/`: `recipes/`, `parts/`, `stickers/`, `stills/`.
`ink keep` saves privately. Promotion to the shared catalog needs a use the nearest recipe cannot
serve, a number check, an overflow test, and your approval of one 2x2 sheet (plate and poster, rose
and night). Passing lint is not enough to get in.

## 8. Formats and hosts

The engine draws the figure once; the host places it and owns the words around it.

| Output | Notes |
|---|---|
| Still | PNG, static composition |
| Live HTML | one self-contained block, timed |
| Page | figures stacked; plays on scroll into view with play/pause, scrub, replay and collapsed answer |
| Slide | pptx written without extra installs: full-bleed still, a real editable title, speaker notes, alt text |
| Video | MP4, timed |

`class`, `deck` and `video` get one page, `HOSTS.md`: "need a figure? write its data file, call
`ink build` once for all of them". The class kit already carries a small inks-on-black drawing engine
(`cover.js`) and six picture kinds; pointing those at Inkpress is a later step and needs your word.
I change nothing inside those plugins now.

Flex points: **palettes** rose and night active, four parked; a new one is 8 colours plus a contrast
check. **Looks** plate and poster. **Backgrounds** seeded per look, quiet or full.
**Motion styles** `calm` (timed) and `step` (slides, print) first; `snappy` and `draw-on` later.

## 9. Packaging

One repo, one version. What an agent can see: `SKILL.md` (< 100 lines), `cards/`, the `ink` command.
Everything else (engine, forms, patterns, example scenes) sits in a `_kit/` folder the skill never
points at, because raw drawing code in view tempts a weak model to write drawing code.
`plugin.json` (Claude Code) and `gemini-extension.json` (Gemini CLI) are generated from the one
version; Codex is linked through `~/.agents/harness` (needs your go-ahead, I follow MAINTAINING.md).
A project holds its own figure files, never a copy of the engine.

## 10. Build order

**Slice 1, prove the path** (one PCA figure, request to checked slide):
- Step 0, by me: freeze six contracts in one file (tokens, form, pattern, recipe, what the page
  reports for checks, the spec compiler).
- Wave 1, four jobs in parallel, no shared files: engine hooks and tokens; the `plot/projections`
  form (hard drawing, Opus); the `compare-two` pattern (hard drawing, Opus); one browser runner with
  lint, number check and pptx writer.
- Wave 2, two jobs: the `pca-axis` recipe with the compiler; the `ink` command with cache and log.
- Gate: a fresh Haiku 5.5 or Hydrogen makes the PCA slide from SKILL.md alone; record calls, seconds
  and dollars. If it does not land on rung 1 in 2 calls, fix the tool output before building more.

**Slice 2** the forms you named (tree, flow, dist, table, plot, matrix), then the other patterns.
Each form is approved by you on one 2x2 sheet.
**Slice 3** picker, about 12 recipes across biology, statistics and linear algebra, custom slot, modes, profile.
**Slice 4** library, `ink keep`, variety scan, promotion gate.
**Slice 5** page, video, host command, `HOSTS.md`.
**Slice 6** package, then stress tests: Hydrogen high and Haiku 5.5 on four tasks (short class
lesson, short video, HTML explainer, pptx) in biology, linear algebra and statistics.

Parked: extra palettes and looks, `snappy` and `draw-on`, editable pptx shapes, automatic second reviewers.

## 11. Where the reviewers disagreed, and what I chose

| Question | Astra | Neon | Chosen |
|---|---|---|---|
| Picker | match the teaching operation before keywords | no free text at all; the agent passes the operation and input type as flags | Neon's: the caller is a language model, let it classify |
| Variety memory | a saved seed that `--fresh` advances | no global file; hash plus a scan of the series folder | Scan the figure files themselves (series folder, then library). No separate log |
| Variety, modes, library | delay all of them | keep, simplify | Keep, as slices 3 and 4: you asked for them |
| Budget enforcement | one command, one repair, cache | the same, plus hide the engine and refuse rungs by mode | Both |
| Cost of the cheapest path | about 900 tokens (unmeasured) | stdout logs undercount; measure with a dry run | Measure with your `session_cost.py` |
| Slice 1 size | three small builds | bigger than it looks: compiler, one browser runner, pptx writer | Neon's seven jobs in two waves |
