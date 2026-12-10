---
name: fable-lecture
description: Makes an interactive teaching lecture on any topic as one offline HTML page in the Overprint look (two inks on paper). A centred reading column builds the idea by hand on a tiny example, opens into a pinned figure with stepping text where a visual sequence earns it, and lets the reader hover every symbol and plot mark, turn knobs and rotate 3D views. Use for "interactive lecture", "teaching page", "visual lesson", "monograph", "explain X as a page I can read and play with", or "/fable-lecture".
---

# fable-lecture

**Output**, in `out/<id>/`: `<id>.html` (one offline file, one theme), `prose.md` (the lecture as plain text), `sheet-desktop.png`, `sheet-frames.png`, `sheet-interactive.png`, `sheet-mobile.png`.
`fable-lecture` = `bin/fable-lecture` in this skill's folder (full path in every shell call); run from cwd or `--dir <project>`; lecture = `lectures/<id>.html`.
**Read once:** this file + `AUTHOR.md` in one batch; never open `kit/` source. Add `ADV.md` only when the lecture draws a real physical object or mechanism, or a rotatable 3D figure.
**Theme:** one theme per page, never a Day/Night switcher. **Day** (Soft Cream `#EFE4CC`) is the default. **Night** (Pitch Black `#08080B`) only when the user asks for dark or night mode: pass `--theme night`, or write `theme: night` in the `brief:`.

## Ask, profile & series

- **Cold run / one-shot / "just build":** ask nothing; never read a learner profile (`~/.fable-lecture/`, `~/.fable/`) unless `--profile <path>` is passed. Reader = beginner on the topic (`knows = 0` for every topic rung), 1 lecture: narrow the question and build every rung from scratch.
- **Interactive:** run `fable-lecture profile show` (`~/.fable-lecture/learner.json`, `$FABLE_LECTURE_HOME`, or `--profile <path>`). It reads v1 profiles (`knows`) and v2 profiles (four levels `0..3` with evidence dates): stale evidence is marked uncertain and offered a refresh, and exposure alone never raises a level. `fable-lecture profile import-vizos` reads `~/.viz-os/learner.yaml` read-only. Ask <= 3 crisp lettered questions, only about prerequisites the profile leaves uncertain; never assume mastery because a concept was seen once. For each rusty or known rung let the learner choose: skip, refresh, or full build. Match depth to the level (`AUTHOR.md` §2) and answer listed `confusions` on the page.
- **After a lecture** the page's check-in prints a `fable-lecture profile checkin <topic> --solid … --shaky … --lost …` command. The learner runs it; you never run it for them.
- **Series (2–4 parts advised):** `fable-lecture series init <slug> --topic "..." --parts "Q1|Q2|Q3"`, `fable-lecture series show <slug>`, the shared toy in `series/<slug>-shared.js` (loaded by `series: <slug>` in the brief), and `fable-lecture series record <slug> --part N --id <id>` for each finished part.

## Workflow

1. **Tools.** `fable-lecture doctor`. Node, Chrome or a vendored file missing: report that line and stop.
2. **Brief.** Write the `brief:` comment at the top of `lectures/<id>.html` with every key in `AUTHOR.md` §2 (`fable-lecture new <id>` scaffolds the file; optional). Init or show the series if multi-part.
3. **Write.** The data script with its `verify()`, the article, the page script (`AUTHOR.md` §3). Every number comes from the data script.
4. **Plan.** `fable-lecture plan <id>` (add `--profile <path>` only if active): verifies the data and every `@KEY@`, writes `out/<id>/prose.md`. Read `prose.md` once as a first-time reader and finish the teaching here: gaps, bridges, both sides of every condition.
5. **Check.** `fable-lecture check <id>` → read the four `out/<id>/sheet-*.png` in one batch.
6. **Fix.** Fix every `FAIL`; judge each `WARN` against the sheet. Re-check (`--only v1440,v390` after small edits).
7. **Critic gate.** Run `lecture-critic` on `out/<id>/prose.md` and `sheet-*.png` only. Fix every `major` finding (L1–L8) and re-check once.
8. **Build.** `fable-lecture build <id>` (add `--theme night` only if asked). It runs plan and check again, refuses on any `FAIL`, and writes the single-theme offline HTML atomically.
9. **Wrap (optional).** `fable-lecture series record` if a series part. Tag genuinely domain-free helpers with `/* @harvest <name>: <contract> */` and run `fable-lecture harvest <id>` (stages into `atelier/harvest/`, never `plugin-fable-lecture/`). Log friction via `fable-lecture note --kind <kit|lint|doc|build> --ref <rule|api> --at <id:sec> --text "<obs & fix>"`.
10. **Report.**

## Spend

About 14–22 tool calls and at most 4 contact sheets per check round: read + doctor 2–3, write 1–2, plan 1–3, check + sheets 2–3, fixes + one re-check 2–4, critic 1–3, build 1. Read sheets, not the built HTML. Write only `lectures/<id>.html` (plus `lectures/<id>.data.js` for long data, and `series/` via the CLI).

## Stop

- A command exits 2 twice on the same cause: report that line and stop.
- A `FAIL` survives 3 check rounds: do not build; report the failing lines.
- `fable-lecture build` fails: report its line. Never edit `kit/`, loosen a lint, or hide an element to make a run pass.
- The level-0 rungs do not fit one lecture: narrow the question or propose a series. Never trim steps.

## Report (<= 10 lines)

- Paths: `out/<id>/<id>.html`, `prose.md`, the four sheets, `lectures/<id>.html`.
- Theme, KB (`build`), the `check:` totals line, sections / frames / figures / instruments, word count.
- Rungs with their levels, terms taught, the break shown, the `matters:` job, any `WARN` kept and why, `ADV.md` read or not.
- Not checked: the built page by hand in a browser, widths other than the four checked.
