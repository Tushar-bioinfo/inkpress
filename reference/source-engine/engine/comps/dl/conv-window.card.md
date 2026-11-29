# convWindow (`dl`)
Sliding-window convolution on titled, grounded cards: INPUT (lit window + PATCH tag), KERNEL over PATCH × KERNEL, a Σ brace + chip, and a gutter elbow to the lit FEATURE MAP cell.

## Parameters & Defaults
- `image`: `'digit7'` (`'digit5'` or a number grid), `kernel`: `'sobelX'` (`'sobelY'`, `'laplace'` or a grid), `at`: `2`, `showAllMap`: `false`
- `labels: { input, patch, kernel, products, map, sum }` (legacy `inputLabel`); `parts`: `['input', 'kernel', 'products', 'map']`
- `showProducts` (`true`; `false` reflows without the products card), `dim: { input, kernel, products, map }` alphas

## Named States & LOD
- `start` (`at 0`), `mid` (`at 2`), `sweep` (`at 12`), `done` (`at 24`, full map). S: no text. M: no products, no KERNEL title. L: full.

## Parts, Readouts & Camera
- `parts`: `input`, `window`, `kernel`, `products`, `sum`, `map`, `map.cell`; `readouts`: `{ sum, y, at, wr, wc, map, maxAbs }`
- `Ink.comp.convWindowLayout(box, state, size)` -> `{ lod, parts }` without drawing (aim `Ink.cue.camera` first).
