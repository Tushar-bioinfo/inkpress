# W2-A · Ink.cue overhaul · Stage 1 decision

The user picked **glow A · spotlight A · annotate B · travel C with B's paper flag**.
Confirmation render: `w2a-picked.png` (rose | night). Option sheets: `w2a-g1-glow-spotlight.png` and `w2a-g2-annotate-travel.png`.
Prototype code: `proto.js` (`LIGHT.A`, `annotate(... 'B')`, `lane(... 'CF')`). Gates: `gates.json` (32 stages, 0 gate hits).

## Locked treatments (Stage 2 target: `engine/cue.js` only)

1. **glow: A · neon only.** `state()` returns `live = p` in **both** palettes (drop the `if (dark)` gate). `overlay()` draws
   nothing for glow, so the old `!dark` felt circles and `micro.marker` are removed. The light comes from the Wave 1 C1 ladder
   (the six-step, filter-free glow). The scene puts the target in `S.g({ live })` and passes `live` to `S.plotBox` for cards.
   The rest of the frame dims to the engine default of 0.45.
2. **spotlight: A · neon only.** The default push is still clamped to 1.0..1.3 (the prototype used 1.12). The target gets `live = p`.
   The dim default is **0.45 in both palettes** (currently `dark ? 0.40 : 0.50`). Remove the `!dark` `micro.marker` overlay.
   Keep the ancestor contract `live: 0, hasLiveChild: true, dim: 1` (`test/v3-engine-guardrails.test.mjs`).
3. **annotate: B · pastel tag callout.** The note is an `S.tag` pill (`c: opts.c || 'c3'`, 44 px, `math` when the label is LaTeX).
   A `c3` 4 px `Ink.micro.leader` (`label: null`, `within`) runs from the target edge to the facing pill anchor
   (top/bottom/left/right). The target gets `micro.marker` with `kind: 'underline'`. Keep `findFreeLabelSpot` and the
   `annotate-collision` issue.
4. **travel: C · lit wire + B paper flag.**
   - A 6 px `mute` guide wire (a = 0.55). The travelled part is a 6 px `c3` path, plus `S.focusGlow(donePts, { tok: 'c3', live: 0.85 })`.
   - Head: a crayon bead (`S.pip` r 14 `c3` on an r 20 `paper` ring).
   - Carry: a 4 px ink stem (`noCut: true`) up to an `Ink.micro.label` of 54 px in ink with
     `knockoutPill: { padX: 18, padY: 8, rimC: 'c3', rimW: 2.4 }`, centred 88 px above the bead.
   - Arrival (last 14 % of u): the destination card gets `live = arrive` (rim ladder). The carry lands as the same paper flag pill
     (60 px) under the card, with alpha `min(1, 1.4 · arrive)`. The head hides once arrive ≥ 0.6.
   - The default `dur` goes from 0.8 to 1.4 s (`io`). The numeric-literal carry ban stays.

## Stage 2 cautions found in Stage 1
- **Keep cue marks bright:** wrap every overlay mark (pills, leaders, flags, underline) in `S.g({ dim: false }, ...)`.
  Otherwise the engine focus pass fades them to 0.45 as soon as anything in the frame is lit.
- **Travel and annotate are not focus cues:** wrap their overlay in a dim exemption. The travel arrival glow raises the frame's
  highest live value, and that dims everything else.
- **Spotlight may dim twice (not tested):** `state()` multiplies `a` by the dim value, and the engine focus pass also dims items
  that are not lit. Use one source only, or a neighbour ends near 0.45 × 0.45 ≈ 0.2.
- **Reset the label registry each frame:** `Ink.micro` keeps it on `S` across redraws (`S._microOcc`). Without
  `Ink.micro.beginFrame(S)` each frame, a static redraw collides with its own earlier labels (`text-overlap` issue).
- Not yet previewed in the picked direction: `cue-mark`, `cue-appear`, `cue-camera`, `cue-fx`.

## Stage 2 status (landed in `engine/cue.js`)
- The locked picks are implemented as specified above, plus three changes:
  - glow and spotlight also draw a filter-free rim glow (`S.focusGlow`) around the target box (the pushed box for spotlight).
    Scenes that light their own `S.plotBox({ live })` can opt out with `rim: false`.
  - The travel overlay is at full strength during the flight (0.12 s fade-in). Before this, the whole move doubled as an
    alpha ramp, so the token was half-transparent mid-flight.
  - The travel wire runs between the facing box edges, not the box centres.
- Every overlay mark is wrapped in `S.g({ dim: false })`. Node fallbacks without riso: a dot instead of a pip, no
  `focusGlow`. The `trail` option is no longer drawn (the lit wire replaces it).
- Baseline: `baseline/cue.js.orig`. `engine/cue.js` is untracked in git, and `dist/.../_kit/engine/cue.js` still holds the old copy.
- Tests: `test/v3-engine-guardrails` passes. `test/v2-visual-engine` fails on one assertion only, "rose glow must draw
  crisp circle ring", which is the behaviour this decision removes. The replacement expectations are in
  `v2-visual-engine-v5-expect.test.mjs`; that file plus v3 pass 14/14.
- Atlas check (`stage2-verify.html` → `w2a-s2-s1.png`, `w2a-s2-s2.png`, `stage2-gates.json` vs `stage2-gates-baseline.json`):
  - The run covers 22 stages: 0 page errors, 0 filters, and no gate worse than the old cue.js.
  - Better than the old cue.js: the annotate text-overlap issue and the travel-arrival onLine hit are gone.
  - Left as they were: one outOfSafe per stage, plus tone patterns and onLine on the appear card. Both come from the atlas
    items' own content and are identical on the baseline.
