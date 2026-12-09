# Fable v3 Design Dossier (for Premium 3-Lab Committee Roast)

**Locked baseline:** Commit `ff7d90e` (tag `fable-v2-overhaul-lock`; `plugin-fable/` at `9b74a1d`, `studio verify unit` PASS `122.77s`, `studio guard check-docs` PASS `63944 bytes`).

## 1. Owner's Direct Critique & Vision for Fable v3

1. **Generic material assets & table/cell fills look off:**
   - The new `L.texture` material swatches (`atelier/probe-overhaul/stills/stuff.png`: `WOOD`, `STONE`, `STEEL`, `CLOTH`) and organic cell fills do not feel cohesive with the Overprint aesthetic ("expecting better detail or at least the vibe that it belongs here type of look; feels off when cells use it").
   - In Opus's DataFrame film (`atelier/cold-overhaul/T1/out/groupby/proof.png`), using coarse dotted halftone (`L.block(..., { tone: <1 })` / `L.chip` low-tone) as cell fills looks busy/off.
   - **Need:** Much cleaner, cohesive, native-feeling **table / DataFrame display primitives** (`L.table` or clean cell styles: paper-with-rule, clean tinted/framed header, subtle wash/border/row highlight, keyed pills, smooth row-rearrange & merge choreography — without ugly coarse halftone noise) AND **re-engineered Overprint material/surface craft** that genuinely looks like two-ink riso printmaking rather than clipart dots/scribbles.

2. **Multi-video Series & Variable Depth (breaking the ~3 min single-film ceiling):**
   - Right now almost every Fable film lands at ~190–220 s (18–24 shots, ~50–60 beats) because `plan.mjs` warns above 240 s and `AUTHOR.md` frames every topic as one standalone 3-minute film.
   - **Need:** An easy, natural way to give a big topic and divide it into **multiple in-depth connected videos (a Series)** — e.g. Part 1 / Part 2 / Part 3 (What / How / Why or natural sub-questions), where each episode ends by opening the next question and the next episode builds directly on the previous episode's toy data, hero objects, and open loops.

3. **Learner Profile & Knowledge-Aware Storytelling (researched from `$class`):**
   - `$class` (`viz-os`) uses `~/.viz-os/learner.yaml` + `series/<slug>.yaml`:
     - Stores `knows: { concept: 0..3 }`, `prefers:`, `anchors:`, `connections:`, `confusions:`, `history:`, `voice:`, `home:`.
     - Asks a compact 3–4 question pre-flight probe (dropped if already answered in profile or user says "just build") to learn what the viewer already knows, which domain/data to use, and whether to make 1 film or a multi-part series.
     - Example from owner: *"I may already know basics sometimes like dot product so won't need them for vectors or deep learning vids — agents should keep track and cater to the user."*
   - **Trade-offs to debate:** Should Fable read `~/.fable/learner.yaml`, optionally import/read `~/.viz-os/learner.yaml` (read-only or shared?), and how do we keep cold-run / fresh-viewer workflows clean when no profile exists?

4. **Recursive Self-Improvement Loop for the Plugin (TWO halves):**
   - **Half A — Asset / Helper Harvest & Promotion Queue:** Whenever an agent builds reusable custom helpers inside a film (`ADV.md` §5 — e.g. in our 8 cold runs, agents invented 3D front/back-occluded gimbals + perspective camera + Rodrigues rotation, organic cells + MHC receptors, DataFrame row-flight + key tenons, ODE simulators!), those candidate helpers/assets should be cleanly staged/cataloged for owner review; approved ones get promoted into `plugin-fable/kit/` so the engine compounds in power over time.
   - **Half B — Agent Field-Notes / Feedback Log (short `.md` file):** Agents notice friction, kit gaps, check false positives, animation bottlenecks, and instruction ambiguities that the human cannot see just by watching the finished MP4. Agents should append concise, structured entries to a short rolling Markdown file (e.g., `atelier/FIELD-NOTES.md` or `~/.fable/feedback.md`) that the owner can periodically (daily/weekly) hand to a team of agents to act on.

5. **Broader Plugin Roast (NO tunnel vision — challenge everything!):**
   - Inspect the ENTIRE plugin at `9b74a1d`: `SKILL.md` (67 lines / 4.5 KB), `AUTHOR.md` (395 lines / 34 KB — grew from 27 KB!), `ADV.md` (142 lines / 9.2 KB), `kit/` (`fable.js`, `film.js`, `kit.js`, `theme.js`, `film.mjs`, `plan.mjs`), `agents/fable-critic.md`, and the 8 post-overhaul cold runs (`atelier/cold-overhaul/{C1,C2,T1,T2,I1,I2,G1,G2}`).
   - Roast and propose concrete improvements/cuts/optimizations across:
     1. **Agent instructions & cognitive load:** `AUTHOR.md` + `ADV.md` + `SKILL.md` is now ~48 KB of prose. Is it bloated or contradictory? What actually changes model behavior vs gets ignored? How do we get Opus's visual polish + Neon's storytelling/math rigor from BOTH models?
     2. **Animation, pacing & editing craft:** Where are animations still stiff, repetitive, or rushed? Look at our 8 cold runs: `T1` hit 4 post-voice mid-beat `textOverlap` fails that pre-voice `fable check` missed (backlog #14); `C1`/`C2`/`I1`/`I2`/`G1`/`G2` still generate 20–45 `offCentre`/`tooSmall`/`noLean` warnings per film — is warning fatigue hiding real defects?
     3. **Visual richness & Overprint cohesion:** Beyond tables & materials, what 2–3 highest-leverage `kit/` additions (e.g., clean `L.table`, upgraded printmaking surfaces/fills, lightweight 3D projection helper `Fable.geo.proj3d` / depth sort, crisp cell/node styling, smooth cross-scene state handoff) deliver maximum leap across diverse topics (stats like Chi-square & Poisson, ML like image embeddings, biology, 3D geometry, tables) without adding bloat?
     4. **Storytelling & pedagogy:** What makes a Fable film genuinely unforgettable vs "correct but flat"? How should series arcs, knowledge skipping ("already knows dot product"), and "show what you say" (`saidNotShown`) work without becoming rigid boilerplate?
     5. **Tooling, speed, & reliability:** Local vs Cloud Run rendering (`C2`/`T2`/`I1`/`I2`/`G1`/`G2` rendered locally in 5–11 min with 35–72 MB vs Cloud Run's 84–101 MB and regional quota failures), pre-voice vs post-voice mid-beat linting, `fable strip` ergonomics (e.g., auto motion-sheet vs manual strip calls).

## 2. Ground-Truth Telemetry from the 8 Post-Overhaul Cold Runs (`9b74a1d`)

| ID | Topic | Model | Lines | Duration / Size | Strips | Initial→Final Fails | Remaining Warns | Built via |
|---|---|---|---:|---:|---:|---|---:|---|
| C1 | Cricket ball swing | Opus 5.5 med | 424 | 196.9 s / 84.3 MB | 8 | 12 → 0 | 45 | Cloud Run |
| C2 | Cricket ball swing | Neon high | 907 | 197.4 s / 49.4 MB | 13 | 27 → 0 | 32 | Local |
| T1 | DataFrame tables | Opus 5.5 med | 367 | 190.7 s / 91.7 MB | 12 | 15 → 0 (+4 post-voice) | 41 | Cloud Run |
| T2 | DataFrame tables | Neon high | 1549 | 207.4 s / 35.9 MB | 6 | 11 → 0 | 33 | Local |
| I1 | Immune T cells | Opus 5.5 med | 381 | 220.5 s / 72.5 MB | 7 | 5 → 0 | 44 | Local |
| I2 | Immune T cells | Neon high | 1125 | 199.9 s / 56.3 MB | 14 | 53 → 0 | 32 | Local |
| G1 | 3D Gimbal lock | Opus 5.5 med | 430 | 207.0 s / 44.7 MB | 7 | 1 → 0 | 35 | Local |
| G2 | 3D Gimbal lock | Neon high | 1011 | 187.9 s / 34.6 MB | 10 | 5 → 0 | 26 | Local |

## 3. Target Validation Topics After Fable v3 Ships
Dry runs will test v3 cold on three brand-new topics:
1. **Chi-square test** (heavy table/contingency matrix + distribution + intuition)
2. **How embeddings are formed for images** (visual patches/pixels → layers → vector space + learner profile knows dot product!)
3. **Poisson distribution** (random arrivals, rate, discrete histogram, real-world visual intuition + possible series hook!)

## 4. What We Need From Each Committee Member
Be sharp, adversarial, concrete, and trade-off driven — no rubber-stamping:
1. **Roast the current plugin (`9b74a1d`)**: top 5 real flaws/blind spots across visuals/materials/tables, instructions, animation/editing, storytelling, checks/tooling.
2. **Design each of the 4 v3 pillars** with concrete APIs, file formats, and **explicit trade-offs & what NOT to build**:
   - Pillar 1: Upgraded Overprint surface/material craft + native Table/DataFrame primitive (`L.table` / clean cell styles, killing ugly halftone cell fills) + any 1–2 highest-leverage kit additions.
   - Pillar 2: Multi-video Series + Learner Profile & knowledge tracking (how it works with `~/.fable/` vs `~/.viz-os/learner.yaml`, pre-flight probe vs `"just build"` / cold-run hygiene, episode chaining & open loops).
   - Pillar 3: Recursive self-improvement loop (Helper/Asset Harvest & Review Queue + Agent Field-Notes `.md` log — exact lightweight format, noise/bloat prevention, how promotion into `kit/` works safely).
   - Pillar 4: Instruction & workflow tightening (`SKILL.md`, `AUTHOR.md`, `ADV.md`, `fable-critic.md`, warning-fatigue cleanup, pre-voice vs post-voice mid-beat check fix).
3. **Implementation stream split** for Fable 5.2 (lead) + Opus 5.5 workers + Neon high (instructions) so changes land cleanly with zero merge conflicts and clear proof tests.
