# Findings: Teaching-Visual Tools History

## 1. Recurring OUTPUT complaints (ranked by owner-message count across 717 owner messages)

- **Stale/slop look and wrong theme (47 matches: 8 proff, 23 class, 16 video):** Owner rejected twin ✗/✓ verdict cards as `"this slop"` (`docs/issues/class.md:348`; `586fe7c5 2026-11-15`), stale bars (`b2343678 2026-11-16`: `"artstyle compared to the board is just stale"`), and the video board look (`b3431bd1 2026-11-17`: `"incorrect directions with the board style"`).
- **Small text, overlap, and text clutter (31 matches: 7 proff, 22 class, 2 video):** Weak models overlapped labels (`d34be9f7 2026-10-10`: `"text overlap issue still happening by weak models"`), figures looked `"like text cluttering"` (`e3081f5a 2026-10-15`), and prose crowded visuals (`4670669d 2026-11-18`: `"Keep visible text minimal"`).
- **Frame padding, crammed plots, alignment (21 matches: 5 proff, 10 class, 6 video):** Legends hugged top edges leaving empty bottom bands (`e763685b 2026-11-14`: `"occurs way too much despite me saying so many times"`), double plots felt `"crammed"` (`44b415e9 2026-10-10`), and multi-matrices looked `"elongated and strange"` (`e3081f5a 2026-10-15`).
- **Same errors returning from stale docs (19 matches: 16 class, 3 video):** Old defaults and bugs kept recurring (`8051f5ad 2026-11-16`: `"notice old problems still being there"`; `c327de9a 2026-11-17`: `"run in loops getting same errors"`).
- **Motion too fast or missing (8 matches: 2 proff, 4 class, 2 video):** Multi-step math ran `"thru all so quickly"` (`e3081f5a 2026-10-15`) and videos lacked live parameter motion (`b3431bd1 2026-11-17`: `"motion visuals integrated a lot"`).

## 2. Where tokens and time were burned

- **Cache re-reads dominate:** Every Opus 5.5 call re-reads full context (`viz-os-dev/docs/inefficiencies.md:6-8`). Nine KD v2 scenes cost $1.20–$2.35 each (~$15.50 total): 18k–37k output vs 1.2M–3.7M cached reads over 20–43 calls, 223–427 s/scene (`58cd1c5f 2026-11-17`; `viz-vid/docs/inefficiencies.md:6`).
- **Long chats & desktop baseline:** A two-request contrastive lesson cost $11.00 over 99 calls (207k mean context, 288k peak); desktop starts at 76–96k tokens vs ~22k CLI (`viz-os-dev/docs/inefficiencies.md:8,23`).
- **Whole-file reads & source digging:** Shell reads were 31% of the $11.00 run (`viz-os-dev/docs/inefficiencies.md:14`). Nine video builds did 74 source digs (`viz-vid/docs/inefficiencies.md:13`).
- **Fix/screenshot loops:** Video s07 spent 83% of cost in fix/look loops, opening 18 images (`c11464a0 2026-11-17`). Cold `class` final-2 spent ~8 rounds on one kit rounding bug (`viz-os-dev/docs/inefficiencies.md:66`).
- **Instruction bloat & multi-agent caps:** `class` agents read ~9,500 words across `SKILL.md`+`lesson.md`+`board.md` (`7f9082c6 2026-11-02`). Codex reviewers hit 3-call/5-hour caps (`viz-vid/AGENTS.md:27`), and usage-limit pauses stalled sessions (`e3081f5a 2026-10-16`).

## 3. What the owner explicitly liked and wanted kept

- **Dark flat + one orange + glass pop-ups:** BlockFrame dark plates (`#0b0c0e`), thin borders, one orange (`#ff5a36`), and `"yours"` 50%-alpha colour-edge pop-ups (`viz-os-dev/docs/learner.md:10-13`; `e1058d81 2026-11-07`).
- **Inks-on-black / riso drawn look:** Cover A1 and Look B felt-tip/offset-fill/halftone (`4670669d 2026-11-18`; `3348f583 2026-11-15`: `"B, inks on black"`), plus riso-ink bar charts (`605db8cd 2026-11-16`: `"i like C"`).
- **Concrete, visual-first pedagogy:** Numbers before symbols, step-by-step matrix/dot-product visuals, think stops, colour-matched text, minimal prose (`viz-os-dev/docs/learner.md:5-13`; `3bfee042 2026-10-11`).
- **Clean output folder:** Packing sources into hidden `.lesson/` so only `lesson.html` shows (`c0b25107 2026-11-15`: `"B: pack beside"`).

## 4. Machinery already tried

- **Asset libraries:** `viz-vid/library/art/*.svg` (41 SVGs) and Looseleaf doodles/stickers/icons — **abandoned/retired** (`viz-vid/docs/pitfalls.md:19`); replaced by `viz-os` inline `-1..1` SVG `parts.js` (`viz-os-dev/plugins/viz-os/skills/class/kit/parts.js`) and `viz-vid/lab/starter-library/svg` (76 SVGs, `viz-vid/PROGRESS.md:18`).
- **Memory files:** `memory.py` + `~/.viz-os/learner.yaml` and `viz-vid/skills/video/memory.md` (`series.json`) — **still used**, though `memory.py` lacks flags for `knows`/`confusions` (`docs/issues/class.md:389`).
- **Style/roster/team systems:** `viz-vid/skills/video/styles.md` (5 story styles), `roster.json`/`roster.team.json`, `team.md` (`lane.mjs`) — **still used**.
- **Economy/premium modes:** `proff-viz` efficient/premium modes (`d34be9f7 2026-10-10`) — **replaced** by `class` `short`/`full` voice + `adv.md` (`docs/issues/class.md:130,308`).
- **Lint & browser checks:** `lesson_lint.py` + `check.py` (Chromium 1440×900) and `check-scene.mjs` — **still used**, though browser-only gaps still cause loops (`viz-os-dev/docs/inefficiencies.md:18`).

## 5. How `class` and `video` get their look today

**Class / Deck (`viz-os-dev`):**
- `plugins/viz-os/skills/deck/kit/vizos.css` — Base `:root` palette (`--bg: #0b0c0e`, `--accent: #ff5a36`, `--s1..s3`), Inter/JetBrains Mono fonts, BlockFrame rules.
- `plugins/viz-os/skills/class/kit/board.css` — Overrides `:root` data colours (`--s1..s5`, `--ch-red/green/blue`), line weights, typography, layout.
- `plugins/viz-os/skills/class/kit/parts.js` — Inline SVG parts (`-1..1` box) reading CSS colour tokens.
- `plugins/viz-os/skills/class/kit/cover.js` — `"Inks on black"` deterministic felt-tip/offset-fill/halftone SVG engine (`VizOS.cover.scene`).
- `plugins/viz-os/skills/class/kit/pictures.js` — Six `picture:` kinds rendered via `cover.js`.

**Video (`viz-vid`):**
- `engine/fonts/fonts.css` — Local `@font-face` for Kevin Sans and IBM Plex Mono.
- `engine/runtime.js` — `PALETTE_MAP`, `NOTATION_PAPER`, `BOARD_THEME` colour tokens and SVG/canvas runtime.
- `skills/video/art-palette.md` — Hex palette for paper, ink, markers, sticky notes.
- `build/ink/paper/stocks.js` & `build/ink/pens.js` — Paper stocks/rules and pen strokes.
- `engine/kit/kit.js` & `lab/starter-library/svg/` — `.kit` drawing compiler (`tools/kit.mjs`) and 76 starter SVGs.

## 6. Seven rules for a new, format-independent design plugin

1. **One source of truth for tokens & limits:** Store colours, fonts, gaps, and word caps in one machine-readable file; generate docs/linters from it (`viz-vid/docs/pitfalls.md:16`).
2. **Ban slop patterns in the linter:** Hard-reject twin verdict cards, repeated names, uncomputed numbers, and prose walls inside figures (`docs/issues/class.md:348`).
3. **Pack-only context & CLI-first:** Serve task-scoped packs (`docs.py` / `scene-pack.mjs`), never whole manuals; start fresh chats per unit (`viz-os-dev/docs/inefficiencies.md:14,21`).
4. **Shift browser failures into static lint:** Validate expression scope, colour names, and axis indices before Chromium runs (`viz-os-dev/docs/inefficiencies.md:18,40`).
5. **Enforce layout air & text floors automatically:** Check top/bottom frame padding, minimum text size, and no-overlap across all target widths (`docs/issues/class.md:300,379`).
6. **Cap visual fix loops and image re-reads:** Open one contact sheet per round, fix all visible flaws in one edit pass, cap at 3 rounds (`viz-vid/docs/inefficiencies.md:20,23`).
7. **Separate visual skin from teaching structure:** Keep pedagogy/data schema fixed while swapping palette, typography, and rendering engine cleanly (`viz-vid/AGENTS.md:13`).
