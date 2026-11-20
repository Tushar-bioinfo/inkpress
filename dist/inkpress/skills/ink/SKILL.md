---
name: ink
description: Inkpress, one hand-drawn riso-print look for any teaching visual (still, slide deck, live HTML, lesson-page figure, short video). The picture explains, text only names. Use for "draw", "figure", "diagram", "chart", "tree", "flow chart", "distribution", "table", "matrix", "in my style", "inkpress", or when class, deck or video needs a figure.
---

# Inkpress

You do not draw. You choose, fill in data, and run one command. The kit owns layout, type size, colour and
motion, and it checks its own output. Cost = tool calls x context size, so: plan once, call little.

`ink` below means `bin/ink` inside this skill's folder (write the full path in each shell call).

## 1. Plan first, before ANY tool call

Decide the picture before the command:

- **What does the learner SEE?** Name the pictures (an image, a network, a curve, a table, a tree), not the
  words. A row of named circles is a list, not a figure: every part must look like the thing it is. The card
  lists picture tiles (a table, a tally of things counted, a curve, a document, a DNA helix ...): give every
  part one, and let every part show the SAME small example one step later (one image, one sentence, one DNA
  string), so the learner sees what changed. No tile fits a part? Picture what is counted, ordered or tested
  there, not the noun.
- **How are the parts related?** A chain: a row. A cycle: a ring. One thing with several inputs or outputs:
  a hub. Two results of one step: a fork. Choose the arrangement from the relationship, not from habit.
- **Words and labels.** At most 12 content words on screen (names 1-2 short words); structural labels (shape chips,
  row/col roles) are exempt. For matrices set optional `name`, `role`, `rows`, `cols` and bias `b` (`ink card matrix`);
  for equation ratios use `terms` or `num`/`den` for stacked fractions (`ink card equation`).
- **Detailed or simple.** A part the learner looks inside, or that later gets something drawn on one of its parts
  (an image, a mask, a network, a vector, DNA, a cell), is drawn detailed; the kit's pictures already do this.
  Dots, counts, tables, vessels, gauges, frames and arrows stay simple. A stained specimen keeps its real colours.
- **One idea per figure, at most 6 pictured parts.** More: split, never shrink. Figure 1 is the overview (the
  whole path in at most 6 blocks); then one figure for each part that needs a closer look. Several figures go
  out as a `page`, a deck (`slide`) or separate files.
- **How deep?** Take it from the user's words. "What is X", "overview": the overview alone. "How does X
  work", "explain": the overview plus a closer look at the 1 or 2 parts that carry the idea. "Step by step",
  "the math", "by hand": each closer look is a worked calculation on small numbers with `"motion": "teach"`
  (calm 0.85 s moves, 1.5 s step holds, 2.2 s result hold; length follows steps). Join overview + closer looks as
  a **tour** when moving (`html`, `video`, `slide`, `page`, `still`; 4 stops at most; `ink card tour`).
- **What moves?** A real quantity of the subject turned on a dial (a temperature, a threshold, k), or the parts
  arriving in order (patterns build-up, follow-one, worked-calc). Never a made-up number, never "time" or "progress".

Then write this one line, and follow it:

`PLAN: figures=<n> | <id>: sees="<the pictures>" op=<op> in=<in> q="<topic>" | tour=<part,part or none> | format=<f> | calls<=<budget>`

- `op` (what the picture does): compare, relate, distribute, sequence, hierarchy, part-whole, transform, calc, lookup
- `in` (what you hold): points, series, groups, tree, steps, table, matrix, vectors, expr, parts
- A model, an architecture or a method (data in, network, result out): `op=sequence in=parts`, and put the
  word "architecture" or "model" in `q`. A process with a number at each step: `op=sequence in=steps`.
- `format`: still (PNG), slide (one .pptx), html (one live file each), page (one scrolling file), video (MP4)
- Budget: 2 calls for a recipe, 5 for a form with your data, 8 for a custom slot. A job with several figures
  shares them: `pick` once per figure kind (chain them with `;` in ONE shell call), ONE `build` for everything.

## 2. The only moves

| Step | Command | Notes |
|---|---|---|
| choose | `ink pick --q "<topic words>" [--op <op> --in <in>] [--format <f>]` | prints the rung, the `CARD:` and `INIT:` / `EDIT:` / `BUILD:` lines |
| learn | `ink card <form>` | only the card `pick` names; it has the data shape and an example |
| start | `ink init --form <f> --variant <v> --pattern <p> --out figs/<id>.json` | a spec that already builds; never overwrites (`--force` does) |
| fill | edit `data`, `question`, `answer` in that file | raw inputs only; the kit computes every derived number |
| make | `ink build figs/*.json --format <f> --out <dir>` | all figures in one call; one line each; a file name only for one figure, a deck or a page (video: allow 60 s per figure) |
| tour | `ink init --tour --overview <spec or recipe> --stops <part>=<spec or recipe>,... --out figs/<id>.json` | after the overview and stop figures exist; then `ink build figs/<id>.json --format html\|video\|slide\|page\|still` |

Rung 1 = a ready recipe on your topic: run its `RUN:` line; that is the overview, so a "how does X work" job still
adds its closer look (§1, How deep) unless `pick` names a tour recipe (the `INIT:` / `EDIT:` / `BUILD:` lines under
`OWN DATA` keep the picture and take your numbers). Rung 2 = a form + your data: run `INIT:`, do `EDIT:`, run
`BUILD:`, each its own step. Rung 3 = one custom box (`ink card slot`), only when `pick` says `RUNG: 3` or `NO FORM SHOWS IT?`.
Rung 4 (custom drawing or new parts via `ink card slot`) only in premium mode.

## Parts, not whole figures

A recipe is a start, not the answer: put the learner's own data in, and take one part of a figure as its own
figure (for example, one matrix from the multiply recipe as a `grid` with its row lit). For motion, zooms, or
step-by-step animated calculations, use `ink-motion`.

## 3. Rules that save money

- Read nothing but what `pick` names. Never open the kit's folders, the engine, or other cards.
- In `eco` mode, never open the output image: `OK` from `build` means ship it. In `standard` (or `premium`),
  look ONCE at the still or contact sheet `build` writes, fix at most one thing, rebuild once, and stop.
- `FAIL` gives the field and the fix: change that one thing, build once more. A `FAIL` that says "split" or
  "too many" is not solved by shorter names or smaller parts: make a second figure.
- Two formats of one figure (html and a still): build one; build the other only after the first prints `OK`.
- `STOP` means this spec failed twice in a row (a custom slot: three times): stop, give the user that line.
- `ERR` means the tool itself broke (no Chrome, no ffmpeg, no write access): give the user that line.
- No extra tests, no helper scripts, no files besides the spec files. No coordinates, sizes or colours in a spec.
- No headings on figures: leave `title` null unless the user asks for one in the picture (then 4 words at most).
  `question` and `answer` belong to the host (slide title, speaker notes, page text); they are never drawn.
  Names in data are 1 or 2 short words.
- Unsure which `op` or `in`? Take the closest; `--q` does the rest. Do not browse for alternatives.
- Looks: `--look plate|poster`, `--pal rose|night`. Leave them out unless the user asks; the profile decides.

## 4. Modes

`eco`: rungs 1-2, library only. `standard` (default): rungs 1-3. `premium`: everything, new parts allowed.
The mode comes from the user's words ("cheap", "quick" = eco; "premium", "go all out" = premium), else from
`~/.inkpress/profile.json`. Never raise it yourself. `ink keep figs/<id>.json` saves a figure the user liked
to their library, so the next `pick` offers it as a recipe.

## 5. Under another skill (class, deck, video, sketch)

The host skill owns the words and the page; Inkpress owns every figure. See `HOSTS.md` once.
