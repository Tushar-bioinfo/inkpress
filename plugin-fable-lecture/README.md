# Fable Lecture

Fable Lecture turns a topic into an interactive teaching page: one offline HTML file in the Overprint look (two inks on paper). It is the reading-and-playing sibling of the `fable-video` plugin in `plugin-fable/`, and it shares that plugin's drawing kernel.

A lecture is a centred reading column that builds one idea by hand on a tiny example. Where a visual sequence earns it, the column opens into a spread: a figure stays pinned on the left while short steps on the right walk a light over it, and the reader can drag the divider. Every symbol and every plot mark opens a hover card that says what it is. Knobs with named stops, and 3D figures the reader can turn, show cause and effect. There are no quizzes inside figures. It is written for any discipline: mathematics, statistics, machine learning, physics, computing, biology, economics.

## Install

```
plugin-fable-lecture/bin/fable-lecture-install     # links the skill and puts fable-lecture on PATH
fable-lecture doctor                               # checks Node >= 22, Chrome, vendored KaTeX and fonts
```

The folder is self-contained (no npm packages, no network at run time). To use it elsewhere, copy the whole `plugin-fable-lecture/` folder.

## Use

Ask an agent for an "interactive lecture" or a "visual lesson" on a topic, or run `/fable-lecture`. The agent reads `SKILL.md` and `AUTHOR.md` once and drives the tool:

```
fable-lecture <command> [--dir <project>]          lectures/<id>.html in, out/<id>/ out
  doctor                                           check the tools
  new <id> [--title "..."] [--theme day|night]     scaffold lectures/<id>.html
  plan <id> [--profile <learner.json>]             verify data and numbers, lint, write out/<id>/prose.md (no browser)
  check <id> [--only v1440,v390]                   audit at 4 screen widths, write 4 contact sheets
  build <id> [--theme day|night]                   plan -> check -> out/<id>/<id>.html (one offline file)
  sheet <id> [--only frames|interactive]           redraw the contact sheets only
  profile show | knows <c> <0..3> | checkin ...    the learner profile (levels 0..3, in ~/.fable-lecture/)
  series init | show | record                      a multi-part series with a shared example
  example [name]                                   list or print a golden example lecture
```

Exit codes: `0` ok, `1` a lint, check or build failure, `2` a usage or environment error.

## Day and Night

A built page has exactly one theme and no switcher.

| | paper | main ink | accent | when |
|---|---|---|---|---|
| Day | Soft Cream `#EFE4CC` | violet `#3D2DA8` | pink `#FF4F8B` | the default |
| Night | Pitch Black `#08080B` | cyan `#5CCBF2` | pink `#FF4F8B` | only when the user asks: `--theme night`, or `theme: night` in the brief |

Equations print 4 px larger than body text; that size is locked.

## What is in the folder

| path | what it is |
|---|---|
| `SKILL.md` | the workflow an agent follows: ask, write, plan, check, critic, build, report |
| `AUTHOR.md` | the one guide: the form, the teaching voice, the lecture file, the drawing kit, the lint rules |
| `ADV.md` | opt-in craft for drawn real objects and for rotatable 3D figures |
| `MULTIMODAL.md` | opt-in guide for pairing `fable-video` + `fable-lecture` via one `series/<slug>-shared.js` |
| `agents/` | `lecture-author` (makes one lecture alone) and `lecture-critic` (reviews `prose.md` and the sheets before build, gates L1–L8) |
| `bin/` | `fable-lecture` (the command-line tool) and `fable-lecture-install` |
| `kit/` | the page runtime (`booster/`), the drawing kernel and look shared with `plugin-fable` (`kernel/`, `looks/`, tracked in `SHARED.json`), KaTeX and fonts (`vendor/`), the starter (`template/`) and the tools behind each command (`tools/`) |
| `examples/` | golden example lectures |
| `test/` | unit and headless-browser tests |

**How a lecture is made.** The author writes one thin source file, `lectures/<id>.html`: a brief, the article, a data script that computes and verifies every number, and one `Booster.boot({...})` call. `plan` runs the data script in Node and writes the lecture as plain text. `check` opens the page offline in headless Chrome at four widths, exercises every step, knob and 3D view, and fails only on objective defects (cut or overlapping text, broken references, errors, tiny hover targets, a leaked theme switcher). Taste is a hint, never a block. `build` wraps the source into one single-theme offline file and writes it only when nothing fails.

## Tests

Run `node --test test/*.test.mjs` from inside this folder. The headless-browser tests need Chrome.
