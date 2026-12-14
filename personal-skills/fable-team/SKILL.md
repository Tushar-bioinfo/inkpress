---
name: fable-team
description: Opt-in personal multi-agent orchestration workflow for heavy Fable Lecture, Fable Video, or paired Multimodal (Video + Lecture) builds. Splits strategy, verified data, high-density teaching prose, Overprint visual/3D implementation, and fresh-eyes critic review across specialized models without redundant context transfer. Use only when the user explicitly asks for a team or multi-agent build ("/fable-team", "use a team for this lecture", "multi-agent fable").
---

# fable-team (Personal Multi-Agent Learning Skill)

Strictly **opt-in**. Never invoke this workflow for routine single-page lectures or short videos — empirical cold tests show a single capable agent (`Opus 5.5 Medium` or `Neon High`) already produces `0 fail / 0 warn` standalone Fable Lectures in **18–21 tool calls**.

## When Multi-Agent Collaboration Earns Its Cost

Use `fable-team` **only** when at least one holds:
1. **Multimodal Video + Lecture pair** sharing `series/<slug>-shared.js`.
2. **Multi-part series (2–4 episodes/lectures)** built in parallel against one frozen shared data & vocabulary contract.
3. **Complex research-to-lesson monograph** combining dense mathematical derivations/writing with custom rotatable 3D Overprint figures or live multi-knob simulations where splitting Writer vs. Visual Implementer improves craft.

## Default Role Split (User-Overridable)

The user may override any model or collapse roles on request:

| Role | Owns | Context Handed In (Minimal & Narrow!) | Output Contract |
|---|---|---|---|
| **Coordinator** (current session) | Topic intake, learner profile check, frozen `brief:` + verified `data.js` (`verify()` passing 100% first!), final integration & `build` | User prompt + `--profile` | `brief.md` + `lectures/<id>.data.js` (or `series/<slug>-shared.js`) |
| **Writer / Teacher** *(default: strong reasoning/writing model, e.g. Neon High)* | High-density zero-gap teaching prose, `@KEY@` placeholders, `\s{id}` symbol registry, spiral callbacks, check-in, and concise figure visual specs (`fig-spec`) | `brief.md` + `data.js` exports + target `learner-profile` summary (NEVER `kit/` source) | `<article class="mono">` prose + symbol defs + `fig-spec` |
| **Visual / Interactive Engineer** *(default: strong visual model, e.g. Opus 5.5 High/Medium)* | Overprint SVG figures (`L.*`), true-shape matrix/vector plates, rotatable 3D (`cam3d`), live knobs/dials, universal hoverables (`{ sym \| tip }`), `Booster.boot()` | `data.js` + `fig-spec` + `AUTHOR.md` §3–5 (+ `ADV.md` if 3D/real object) | `<script data-fable="page">` wired into `lectures/<id>.html`, passing `fable-lecture check` (`0` fails, `0` SVG collisions) |
| **Fresh-Eyes Critic** *(default: cheaper/medium model, e.g. Sonnet / Opus Medium)* | Independent gate audit (`agents/lecture-critic.md` L1–L8 or `fable-critic.md` K1–K7) | **ONLY** `out/<id>/prose.md` (or `script.md`) + `out/<id>/sheet-*.png` (NEVER raw HTML/JS!) | `<= 15` lines (`major`/`minor`) + `PASS` or `FAIL` |

## Anti-Bloat & Consistency Protocol

1. **Freeze `data.js` BEFORE splitting:** All numbers, `@KEY@` names, and `verify()` assertions are written and executed once by the Coordinator first. Writer and Visual Engineer import the exact same keys — zero number drift, zero re-computation.
2. **Never pass full conversation history:** Each specialist receives only its narrow artifact slice (`<= 2` files).
3. **One integration pass, never ping-pong:** Coordinator merges `<article>` + `<script data-fable="page">` once, runs `fable-lecture plan` + `check`, fixes tiny glue issues directly, runs **one** fresh-eyes Critic pass, fixes any `major`, and runs `fable-lecture build`.
4. **Scale down when simple:** If a task has <= 1 spread and no 3D/multimodal pair, drop the Writer/Visual split and run a single `lecture-author` + fresh `lecture-critic` instead.

## Installation (Personal, Outside `plugin-fable-lecture/`)

This folder is intentionally kept separate from `plugin-fable-lecture/` so the core plugin stays lean and single-agent by default. To enable personally:
```bash
ln -s "$(pwd)/personal-skills/fable-team" ~/.claude/skills/fable-team
```
