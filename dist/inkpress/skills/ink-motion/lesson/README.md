# Lessons: v8 Motion Film Schema (Single Source of Truth)

A lesson = toy `data` + `ops` + named `objects` + camera `shot` beats on the v3 oil-pastel plate (nothing behind text, 4B crayon pen + fills, engine-automatic `live: 1` `1.0×` focus: Rose flipped duotone no glow / Night soft theme glow, siblings `0.38`/`0.42`, bare `L3` labels). Runtime places objects, moves camera, and animates.

- **Scaffold & pre-check:** `bin/ink catalog --scaffold film --name <id> --ops map,sum,div --out lessons/<id>.js` | `bin/ink catalog --budget-check lessons/<id>.js --compact`
- **Build & inspect:** `bin/ink lesson lint lessons/<id>.js --strict-v8` | `bin/ink lesson build lessons/<id>.js --format class|page|play|still|video` | `node lesson/shots.mjs <id> plate rose <outDir> [--mode play|step|class] [--beats 1,4]` | `lesson.html?lesson=<id>&look=plate|poster&pal=rose|night&mode=play|step`

## Spec (`lessons/<id>.js`)
```js
Ink.lesson({ id, seed, qStyle?,
  data:    { x: [[0.9],[0.2],[0.6]], W: [[..],[..]], b: [[..],[..]] }, // toy INPUTS only (2D arrays)
  layer:   { x:'x', W:'W', b:'b', z:'z', h:'h', act:'relu' },           // optional; computes z = W x + b, h = act(z)
  ops:     [{ out:'e', fn:'map', of:'z', act:'exp' }, ...],             // optional dataflow; unique out key per op
  knobs:   [{ id:'x2', bind:'x[1]', min:0, max:1, tex:'x_2' }],         // off-stage sliders in step mode
  objects: { <id>: { kind, ... } },
  beats:   [{ name, shot, title?, q?, qStyle?, say, think?, do? }],     // 1 beat = 1 shot = 1 step
});
```
Never type a derived number. Every product, sum, output tensor, and shape chip (`2×3`) is computed by `engine/lmath.js`.

## Ops (`dataflow` via `engine/lmath.js`)
| fn | fields | result |
|---|---|---|
| `matvec` | `W`, `x` | `W x` (`n x 1`); per-row terms stored as `_rows:<out>` |
| `add` `sub` `mul` `div` | `a`, `b` | elementwise (`a` sets shape); `b` can be same shape, `1x1` key, or plain number |
| `map` | `of`, `act` | `act` in `relu`, `sigmoid`, `tanh`, `identity`, `exp`, `square`, `abs` |
| `sum` | `of` | `1 x 1` sum |
| `dot` | `a`, `b` | `1 x 1` dot product; terms stored as `_rows:<out>` |
| `pick` | `of` + `row` \| `col` \| `cell:[i,j]` | sub-slice as its own key (`row` -> `1 x m`, `col` -> `n x 1`, `cell` -> `1 x 1`) |

## Objects (identity colours: `x c1`, `W c4`, `b c2`, answer/shares `c3`, intermediates `ink`; `block` = breadcrumb)
- `tensor {of, sym, role, c, rowTex?, colTex?, colSym?, cellTex?, blank?, block?}`: top = `ROLE` (1 word), under = `r×c` shape (muted), left = `sym`, right = `rowTex:'\\ca{p_#}'`, over cols = `colTex:'\\ca{x_#}'` (**always `rowTex`/`colTex`, never deprecated `rows`/`rowRole`**). `cellTex` labels a cell on `calc` lines (e.g. `'W_{#2}'`). `blank:true` shows `?` until `calc`; **do NOT set `blank:true` on a `pick` output** (starts empty and fills as values fly out). `colSym` overrides column symbol in `meet`.
- `bars {of, c, role, sym, rowTex?, cellTex?, max?, h?, bw?, blank?}`: vector bars; negatives hang below baseline.
- `plot {fn, w, h, xr, yr, xl, tex, label?, block?}`: activation curve (`relu` keeps two strokes; others sampled).
- `plane {w, h, xr, yr, xl, yl, block?}` and `pixels {of, n:12, strip:[row, col], role, block?}`.
- `arch {blocks:[{id, label, icon, inner?, in?, out?, of?, fn?}]}`: icons `image | net | hinge | vector | curve | bars | sum`. `inner` = id(s) shown on `dive`; `in` = docked left; `out` = rides lane on `rise`; `vector` icons require `of` (or matching `data`/`ops` key).

## Camera shots (`shot` — `ink catalog --list cuts --compact`)
| shot | what the viewer sees |
|---|---|
| `'wide'`, `['wide', {fan: n}]` | Full `arch`; `fan` pulses `n` neurons in turn |
| `['dive', 'arch.block']` | Camera flies into block (`inner` becomes stage; `net` edges fly into `W`) |
| `['rise', 'arch.block']` | Camera zooms out; `out` rides lane under arrows to highlighted next block |
| `['hero', id]` | Single object centred large (`plot` docks its `map` input left, output right) |
| `['dock', id, 'left'\|'right', heroId]` | Context `id` small & faded beside `heroId` |
| `['meet', A, v]` | `(n×k) × (k×1)` column picture `v_1 a_1 + ... = A v` + shape-match focus |
| `['close', W, row]`, `['pull', row]` | Layer row dot product close-up / pull view (needs `layer`) |
| `['focus', id, part?, {zoom}?]` | Keeps whole object + labels framed, then pushes 1.15–1.8× onto `{row:i}`, `{col:j}`, or `{cell:[i,j]}` (`bars`: `{row:i}`, crumb `bar i`); others fade to 30% |
| `['stage', items, {y, s, dock}?]` | Line of ids & ops (`+ - = × x * / -> →` or TeX), `'|'` newline. `{id, s, a, focus}` uses exact `s`; unsized items share fit scale (`s < 0.54` throws; `< 0.8` omits indices). `y` is 470 with line calc else 580 |

## Verbs in `do` (`ink catalog --list fx --compact`)
| verb | args | what moves |
|---|---|---|
| `calc` | `outId, {style?, cells?, plot?, slow?, hold?}` | Animates an `ops` output (styles below) |
| `morph` | `from, to` | `pixels -> tensor` strip stands into column, or `tensor -> plane` |
| `activate` | `row i \| 'plane'` | `z_i` rides ReLU hinge to `h_i`, or `plane` folds |
| `knob` | `knobId, [[sec, value], ...]` | Drives toy input in play mode (step mode uses slider) |
| `wait` / `think` | `seconds` / `text` | Pause / think stop (usually via `beat.think`) |

**`calc` default styles & auto-glide:**
- `map -> curve` (if matching `plot` in shot) else `chip` (`a -> f(a) -> r`).
- `add|sub|mul|div -> each` (`a op b = r` cell by cell).
- `sum -> sum` (values drop into signed sum line).
- `dot|matvec -> dot|rows` (pair products pop, then sum).
- `pick -> pick` (values fly from source cells into target).
First cell runs slow unless `slow: true`; `cells: [0, [1, 2]]` subsets cells. Line calcs lift `hero`/`dock`/`dive` by 150 px (`stage` sits at `y` 470). After an inner shot's last work-line `calc` (`each`/`chip`/`sum`/`dot`/`rows`), the camera auto-glides (~0.9 s) up to 1.3× to re-centre content before any closing `q`.

## Compose from parts
Every `data` key or `ops` output can be its own stage object: use `pick` to extract a row/col/cell, `stage` with small faded context (`{id, s: 0.6, a: 0.45}`) to show part-in-whole, and `focus` to isolate one slice. Borrow single moves from `lessons/softmax.js` and `lessons/parts-demo.js`.

## Think stops, `qStyle`, and hard caps
- `think: { q, reveal, at? }` pauses before the first `do` step matching `reveal`. Beat `q` runs after beat work + glide settle and holds 2.6 s (recommended on final beat). Both render in sentence-case handwriting.
- `qStyle` (beat overrides lesson): `'bubble'` (default — trailing dots to `think.at`, else focus/first object; auto-falls back to `'pause'` if crowded) or `'pause'` (dim scene, centred prompt for big predict beats).
- **Caps:** `q <= 8` words, `say <= 14` words, `think.q <= 12` words, `<= 2` knobs/beat, vectors `<= 6` cells, matrices `<= 4×4`, `stage` `s >= 0.54`. New lessons MUST use `shot` (v2 board specs still run for legacy tests only).
