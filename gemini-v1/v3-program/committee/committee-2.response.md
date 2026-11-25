**Verdict: pass with conditions — build the Phase 1 guardrails before any scene thread, because the defects come from missing or blind checks, not agent forgetfulness.**

Full specs for (a)–(e), per-shot causes and phase order are in `/home/tusharsingh/.t3/userdata/antigravity-tmp/ac0a3dfd6ddd/run-QAz3OG/seat2-v3-verdict-detail.md`.

**Load-bearing reasons**
- **Phantom lint rules (observed):** `DESIGN.md:205-207` names four lint checks; none exists in any `.js`/`.mjs`.
- **Whole-component glow (observed, Node run):** `engine/cue.js:343-345` matches prefixes both ways, so spotlighting `bayes.loupe` lights all of `bayes`; `engine/comp.js:599` and `engine/ink.js:2233-2237` then glow every item.
- **Crowding invisible to guards (observed, Node run):** all three showcase cue lists compile without `allowManyMoves`; the crowding comes from `S.key` drivers and always-drawn groups. Free scenes have no camera (`engine/cue.js:100`).
- **Contract licenses defects (observed):** dots under digits (`DESIGN.md:28-29`, `engine/comps/dl/conv-window.js:296-303`), the flying dot (`DESIGN.md:153`), the title drawn with the scene (`engine/ink.js:2840-2849`), the nowrap caption (`lesson.html:12-14`).

**Blocking conditions**
- Lint must read inline HTML scenes (`tools/lint.mjs:902-907`); showcase B builds a hex colour past it (`showcase-b-pathology.html:50`).
- A camera verb needs part anchors before drawing.
- The intro title shifts scene time, so version it or the `?t=` goldens break.
- The skills never mention `Ink.comp`, `Ink.cue` or `Ink.micro`.

**Unknown**
- The 73–98% token saving and single-Chrome safety were not tested.
- Why the existing `textOnLine` check missed Shot 13 is unknown.

**What would change my verdict**
One serialized `node tools/lint.mjs` run on showcase B. If it already fails, gating free scenes on lint comes before new rules.