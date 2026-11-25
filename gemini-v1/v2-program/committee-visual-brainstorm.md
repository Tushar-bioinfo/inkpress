# `$committee default` (3-Lab Budget Board) Synthesis — Visual Craft, Reusable Components & Composable Cue/Animation Engine

**Recommendation: Build an Anchor-Driven Registered Component & Declarative Cue Engine directly atop `engine/ink.js` (`S.g({ reg: true })` + `Ink.asset`/`Ink.comp` + `Ink.cue` / `S.cues`), codified with the Golden Rule in `DESIGN.md` and indexed via `ink-catalog`.**

| Seat | Model | Weight | Verdict | Deciding Evidence |
|---|---|---:|---|---|
| **committee-1** | `claude-opus-5-5` (`high`, Anthropic) | 33.3% | **BUILD (3 layers, conditional)** | `reg:true` drops offset (`engine/ink.js:908-912`); `Ink.detail` returns `{parts}` (`engine/tiles.js:44-46`); `Ink.spot` (`story.js:385`) & `Ink.tourCamera` (`tour.js:21`) exist. Condition: verify seed-invariant `parts` keys & codify `reg:true` asset art in `DESIGN.md §4`. |
| **committee-2** | `gemini-4-neon-high` (`high`, Google) | 33.3% | **ADOPT (`Ink.asset` + `Ink.cue`)** | Pure immediate-mode `S.g({reg:true,scale,a,live})` + `S.tw`/`S.key` (`ink.js:908-915,1229-1240`) beats adding a stateful engine. Unify `part`/`tile`/`detail` under `Ink.asset` returning `{parts}` and query via `ink-catalog.mjs`. |
| **committee-3** | `gpt-6.2-sol` (`medium`, OpenAI) | 33.3% | **PILOT (registered comps + declarative cues)** | Caught `S.g` discards callback returns (`engine/ink.js:1241`) — anchors MUST be transformed alongside artwork; reject competing writes & ambiguous morph keys; require deterministic `A→B→A` seek parity. |

---

## Synthesized Design Pillars (Unanimous 3/3 Convergence)

### 1. Golden Rule & Visual Information-Density Rubric (`DESIGN.md`)
- **Rule:** Minimal visible prose (`<= 12` words) NEVER means minimal information. Every visual must communicate its complete teaching message through rich, crisp, registered structural detail so a viewer can identify the parts, trace the causal mechanism, and read quantitative change directly from the picture.
- **5 Visual Information Carriers (every teaching frame should carry `>= 3`):**
  1. **Structure:** `>= 2` levels of crisp, registered sub-parts (`S.g({ reg: true })`, zero cartoon wobble/misregistration blur on intricate subjects).
  2. **Quantity:** Live driver-computed values encoded visually (calibrated halftone density, height/area, tick/gauge, exact numeric readout).
  3. **Relation:** Visible causal connector (arrow, tether, projection ray, blunt-T inhibition, flow path).
  4. **Driver-induced Change:** Visible transformation driven deterministically by `t` / parameter (no disconnected tweens).
  5. **Scale / Reference Context:** Baseline ghost, axis ticks, threshold line, count/unit reference, or before/after anchor.

### 2. Simple, Deterministic, Agent-Cheap Cue & Animation Engine (`Ink.cue` / `S.cues`)
- Pure function of `(S, t, anchors, cues)` compiling directly to Inkpress's existing pens (`S.tw`, `S.g`, `S.note`, `Ink.spot`, `hatch`, `live`), supporting both parallel and sequential intervals (`[t0, t1]` or `[at, dur]`):
  - **`annotate`**: crisp `>= 34px` `S.note` + leader line auto-placed in free space via `Ink.spot` (zero overlap).
  - **`mark`**: `circle` / `ring` / `underline` / `bracket` / `tag` drawn cleanly around/under target anchor box.
  - **`cross`**: `hatch` + crisp `c2` X or diagonal strikethrough over eliminated/rejected parts.
  - **`scale`**: smooth emphasis grow/shrink (`S.g({ scale })`) with anchor-box coordinate transform.
  - **`glow`**: palette-aware focus — soft glow on `night`, crisp drawn focus ring/underline on `rose`.
  - **`spotlight`**: dims non-target scene (`0.40` night / `0.50` rose) while lifting and highlighting target anchor(s).
  - **`fade` / `appear` / `disappear`**: eased opacity & clean pop/reveal entrance/exit (`S.enter` / `S.tw`).
  - **`travel`**: weighted packet/value dot + wake + optional badge traveling along curved path `from>to`.
  - **`morph`**: equal-point polygon / matched-ID symbolic transition.
- **Engine Guardrails:** Reject conflicting simultaneous transform writes to the same target; guarantee exact deterministic `A → B → A` seek parity; transform returned `{ parts }` anchor coordinates whenever a component renders inside `S.g({ x, y, scale })`.

### 3. Cross-Work Reusable Component System (`Ink.comp` / `Ink.asset` + `ink-catalog`)
- Every detailed component registers `{ id, pack, tags, schema, minSize, anchors, draw(S, box, opts) -> { parts } }` with **seed-invariant anchor IDs** (so cues targeting `'enc.s2'` or `'cell.nucleus'` never break when `seed` changes).
- Indexed automatically so any new agent runs `--intent` / `--inspect` (token cost ~70–130 tok) and composes ANY detailed component from previous works cleanly into new layouts.

### 4. High-Variety Teaching Animation Archetypes (12 Core Patterns)
1. Encoder/Decoder squeeze & latent bottleneck
2. Token/attention travel + weighted arc ticks
3. Receptive-field kernel spotlight sweep
4. Bayes conditional area crop + renormalization
5. Crossed-out outlier + unfolding residual squares
6. Synchronized threshold-to-ROC causal tether (`dualSync`)
7. Basis shear + determinant halftone/hatch flip
8. Phase-plane trajectory with nullclines & ghost trail
9. Gene regulatory toggle/repressilator with blunt-T repression & pulse cascade
10. Tissue ROI + matching gland/nuclei mask peel & tally
11. Particle swarm → histogram consolidation
12. Pause-and-ponder reflective beat + divide-and-conquer split/merge
