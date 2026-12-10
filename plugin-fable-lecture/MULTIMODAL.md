# Pairing `fable-video` and `fable-lecture` (Opt-In Multimodal Guide)

Read this file **only** when the user explicitly asks for both a narrated video (`fable-video`) and an interactive lecture (`fable-lecture`) on the same topic or series. Standalone videos and standalone lectures never load this file and pay zero token or build overhead.

## Division of Labour (No Duplication)

Each format does what the other cannot:

- **`fable-video` (first — visual intuition & motion):** Establishes the core picture in 2–6 minutes with voice, light-walk focus, and real motion ("watch the cloud lift while the angle freezes"). Keeps screen text minimal (names and numbers only).
- **`fable-lecture` (second — deep prose, proofs & hands-on exploration):** Picks up the **exact same toy, numbers, symbols, and Overprint figures**, turns the video's static/animated visuals into hoverable figures + live parameter knobs + rotatable 3D views, fills every algebraic derivation and edge case (`a < 0`, `a = 0`), and provides the check-in receipt.

## Shared Backbone: One `series/<slug>-shared.js`

Because both plugins run the exact same Overprint kernel (`Fable.kit`, `Fable.geo`, `Fable.geo.cam3d`, `L = Fable.look`), share **one deterministic pure-JS file** at `series/<slug>-shared.js` holding:

1. **The toy dataset & `verify(d)`:** Every computed number (`base`, `transform(a, b)`, presets, edge cases) lives once. Neither the film nor the lecture ever duplicates or re-computes a constant by hand.
2. **The shared vocabulary map:** Exact canonical terms and symbols so the film never calls a quantity "gap" while the lecture calls it "residual".
3. **Reusable pure Overprint figure builders (`drawHero(S, L, st)`):** Pure drawing functions taking `(S, L, state)` work unchanged inside both `films/<id>.js` (driven by `c.v(...)` timeline motion) and `lectures/<id>.html` (driven by live sliders and `cam3d` orbit).

```js
// series/<slug>-shared.js — loaded by BOTH fable-video (series: '<slug>') and fable-lecture (series: <slug>)
(function (root) {
  'use strict';
  const data = { /* toy values, computed stats, transform(a, b), verify(d) */ };
  function drawSceneCore(S, L, opts) { /* pure Overprint drawing using L.* and Fable.geo.* */ }
  root.SERIES_SHARED = { data, drawSceneCore };
})(typeof window !== 'undefined' ? window : globalThis);
```

## Wiring Both Formats

1. **Initialize once:**
   ```bash
   fable series init <slug> --topic "<topic>" --parts "Video: intuition|Lecture: proof & playground"
   ```
2. **In `films/<id>.js` (`fable-video`):** Set `series: '<slug>', part: 1` (auto-loads `series/<slug>-shared.js`), read numbers from `SERIES_SHARED.data`, and end the closing card pointing cleanly to the interactive companion.
3. **In `lectures/<id>.html` (`fable-lecture`):** Set `series: <slug>` in the `brief:` comment (auto-loads `series/<slug>-shared.js`), delegate `<script data-fable="data">` to `return window.SERIES_SHARED.data;`, and open Section 01 with a 2-sentence bridge picking up the film's exact toy and numbers rather than re-teaching the film's opening beats from scratch.
4. **Shared Learner Profile & Theme:** Pass the same `--profile <learner.json>` to both `fable plan` and `fable-lecture plan`, and match `--theme day` (Soft Cream `#EFE4CC`, default) or `--theme night` (Pitch Black `#08080B`, when dark mode is requested) across both outputs.

## Multimodal Critic Check

Before delivering the pair:
- Every headline number, term, and symbol matches 1:1 between `out/<film>/script.md` and `out/<lecture>/prose.md`.
- The lecture adds genuine interactive manipulation, derivations, and edge cases the video could not fit — never a pasted transcript of the video.
- Both artifacts remain 100% usable standalone if opened separately.
