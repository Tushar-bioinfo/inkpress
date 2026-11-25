# Deep Learning Domain Visual Stress-Test — Build Notes

Scope: one v8 motion film (`Ink.lesson`) and two rung-3 custom slots (`Ink.slot`) built and verified strictly inside `gemini-v1/neon-tests/dl/` under isolated environment variables `TMPDIR=/tmp INKPRESS_STATE_DIR=/tmp/ink-state-dl INKPRESS_LIBRARY=/tmp/ink-lib-dl`.

*(Note: `neon-dl-builder` completed rendering every still, page, and 6-frame sheet before user cancellation paused its final write; coordinator finished inspecting both sheets and recorded this factual log directly from observed outputs and thread logs.)*

---

## 1. Deliverables & Verified Build Commands / Outputs

### A. Scaled Dot-Product Self-Attention Film (`attention-film.js`)
- Spec: v8 `Ink.lesson` with 3 tokens (`d_k = 2`), derived `ops` pipeline (`matvec` for $s = Kq$, `div` by $\sqrt{2}$, `exp`, `sum`, `div` for softmax weights $w$, `matvec` for $y = Vw$), 1 live knob (`q2` bound to `q[1]`), and 5 beats (`overview` `wide`, `score keys` `stage` + `calc`, `softmax weights` `stage` + `calc`, `blend values` `stage` + `think` + `calc`, `shift query` `stage` + `knob` + closing `q`).
- Verified CLI outputs:
  ```bash
  node bin/ink lesson lint gemini-v1/neon-tests/dl/attention-film.js
  # -> OK attention-film (0 errors, 0 warnings)

  node bin/ink lesson build gemini-v1/neon-tests/dl/attention-film.js --format still --pal rose --look plate --out gemini-v1/neon-tests/dl/attention-still-rose
  # -> OK   attention-film still gemini-v1/neon-tests/dl/attention-still-rose (5 beats + sheet.png)

  node bin/ink lesson build gemini-v1/neon-tests/dl/attention-film.js --format still --pal night --look plate --out gemini-v1/neon-tests/dl/attention-still-night
  # -> OK   attention-film still gemini-v1/neon-tests/dl/attention-still-night (5 beats + sheet.png)

  node bin/ink lesson build gemini-v1/neon-tests/dl/attention-film.js --format page --pal rose --look plate --out gemini-v1/neon-tests/dl/attention-page
  # -> OK   attention-film page gemini-v1/neon-tests/dl/attention-page/attention-film.html
  ```

### B. 2D Sliding Convolution Kernel (`conv-kernel.slot.js` + `conv-kernel.json`)
- Spec: `pattern: "one-driver"` sweeping kernel index `pos` (`0 -> 8` across a $5\times 5$ halftone-shaded input grid with a $3\times 3$ signed Sobel edge kernel `[1,0,-1; 2,0,-2; 1,0,-1]`, projection rays to the $3\times 3$ feature map, `#1/9..#9/9` counter, and inner-product readout `-7 -> 1 -> 3`).
- Verified CLI & sheet outputs:
  ```bash
  node bin/ink build gemini-v1/neon-tests/dl/conv-kernel.json --format still --pal rose --out gemini-v1/neon-tests/dl/conv-kernel-rose.png
  # -> OK   conv-kernel still gemini-v1/neon-tests/dl/conv-kernel-rose.png | hero ok | numbers 2/2 | 3.8 s

  node bin/ink build gemini-v1/neon-tests/dl/conv-kernel.json --format still --pal night --out gemini-v1/neon-tests/dl/conv-kernel-night.png
  # -> OK   conv-kernel still gemini-v1/neon-tests/dl/conv-kernel-night.png | hero ok | numbers 2/2 | 5.1 s

  node bin/ink build gemini-v1/neon-tests/dl/conv-kernel.json --format page --pal rose --out gemini-v1/neon-tests/dl/conv-kernel-page.html
  # -> OK   conv-kernel page gemini-v1/neon-tests/dl/conv-kernel-page.html | hero ok | numbers 2/2 | 4.2 s

  # 6-frame timed contact sheet via fig.html?comp=timed&target=video&n=6:
  # -> OK   sheet gemini-v1/neon-tests/dl/conv-kernel-sheet-rose.png (597 KB)
  ```

### C. Anisotropic Gradient Descent Breakdown (`grad-descent.slot.js` + `grad-descent.json`)
- Spec: `pattern: "break-it"` driving step size `eta` (`0.08 -> 0.48`) on an anisotropic quadratic bowl ($a = 1.0, b = 5.0$, critical stability limit $\eta_{\max} = 2/b = 0.40$), transitioning from smooth convergent descent ($L: 0.98 \to 0.38$) into unstable cross-valley oscillation ($L: 114.81$, `broken: true`, `DIVERGES` hatched break-it state).
- Verified CLI & sheet outputs:
  ```bash
  node bin/ink build gemini-v1/neon-tests/dl/grad-descent.json --format still --pal rose --out gemini-v1/neon-tests/dl/grad-descent-rose.png
  # -> OK   grad-descent still gemini-v1/neon-tests/dl/grad-descent-rose.png | hero ok | numbers 1/1 | 2.3 s

  node bin/ink build gemini-v1/neon-tests/dl/grad-descent.json --format still --pal night --out gemini-v1/neon-tests/dl/grad-descent-night.png
  # -> OK   grad-descent still gemini-v1/neon-tests/dl/grad-descent-night.png | hero ok | numbers 1/1 | 2.0 s

  node bin/ink build gemini-v1/neon-tests/dl/grad-descent.json --format page --pal rose --out gemini-v1/neon-tests/dl/grad-descent-page.html
  # -> OK   grad-descent page gemini-v1/neon-tests/dl/grad-descent-page.html | hero ok | numbers 1/1 | 1.7 s

  # 6-frame timed contact sheet via fig.html?comp=timed&target=video&n=6:
  # -> OK   sheet gemini-v1/neon-tests/dl/grad-descent-sheet-rose.png (685 KB)
  ```

---

## 2. Visual Inspection Notes & Observed Inkpress API Friction

1. **Upstream `tools/chrome.mjs` deadlock (same issue hit by Stats & Bio builders)**:
   - The first un-timeouted Chrome build chain hung indefinitely on `attention-still-rose` Chrome (`XfiGbj`) until terminated externally; wrapping each individual `bin/ink` invocation in `timeout -k 5s 40s` with 1 retry (notice both `attention-still-rose` and `grad-descent-rose` required a retry after initial timeout/termination) completed every deliverable cleanly in `1.7–5.1 s`.
2. **`Ink.lesson` softmax / multi-term `stage` constraints & runtime crashes**:
   - In Beat 3 (`softmax weights`), a complex multi-element `shot: ['stage', [{ id: 'sc', s: 0.72, a: 0.65 }, '|', ...]]` triggered Beat-3/4 runtime exceptions (`Cannot read properties of null (reading 'style')`, `undefined.length`) and shrunk below scale floor (`0.1`), requiring simplification to a clean single-row `['stage', ['e', '/', 'tot', '=', 'w']]`.
   - `attention-film.js` also hit two layout behaviors noted during visual review: Beat 2–5 top-left breadcrumbs display `NET / SCORE` hardcoded (`NET / ...`), and in Beat 5 (`b5 shift query`), `qStyle` defaulted to translucent `'bubble'` fallback overlapping `wb -> out` text directly (candidate for `qStyle: 'pause'` if flagged by Wave 3 QA).
3. **`state.reveal` gating in custom slots during `timed` filmstrips**:
   - Initial frames (`t = 0.63s`, `#1`) of `conv-kernel-sheet-rose.png` and `grad-descent-sheet-rose.png` fade in elements only after gating custom geometry and `S.label` opacity on `state.reveal`. `Ink.slot` docs (`cards/slot.md`) do not clearly document that slot authors must manually honor `state.reveal` on secondary labels/annotations during the intro beat.
4. **No built-in CLI `--format sheet` for slots & missing DL primitives**:
   - Like Stats and Bio, `conv-kernel-sheet-rose.png` and `grad-descent-sheet-rose.png` required a custom `fig.html?comp=timed&n=6` CDP script because `bin/ink build` lacks `--format sheet`. Core tiles also lacked dedicated 2D sliding convolution kernel (`kernel`), attention matrix (`attention`), and contour/gradient field (`gradField`) primitives — driving the library expansion prototypes in `gemini-v1/library-expansion/`.

5. **Post-QA Beat-5 Polish (`attention-film.js`)**:
   - Following Wave 3 Visual QA (`P0-1`), Beat 5 in [attention-film.js](file:///home/tusharsingh/Work/Project/v2-fabel/inkpress/gemini-v1/neon-tests/dl/attention-film.js#L90-L98) was updated with `qStyle: 'pause'`, `think: { q: 'Query shifts up. Which token wins?', reveal: 'knob' }`, and `[['knob', 'q2', [[0, 0.4], [3.2, 1.8], [6.5, 1.8]]]]`. Re-linted (`OK attention-film`) and sequentially re-built (`attention-still-rose`, `attention-still-night`, `attention-page/attention-film.html`); visually verified zero translucent overlap and shifted `w = [0.27, 0.63, 0.10]` -> `y = [0.01, 0.47]` in Beat 5.
