---
name: ink-motion
description: Hand-drawn motion graphics that explain a calculation or system by moving its parts (zoom from the whole into one part and back, values flying, results landing). Use for "animate", "motion graphic", "show it moving", "zoom into", "how is X computed step by step", or when a still cannot show order, flow or change.
---

# Inkpress Motion (`ink-motion`)

Author one film spec (`Ink.lesson({...})` in `lessons/<id>.js`). The kit places objects, moves the camera, and computes every derived number. `ink` = `bin/ink` inside this skill folder (shares `../ink/_kit`).

## 1. When motion beats a still

Use `ink-motion` when the learner needs to see **order**, **flow between parts**, a **step-by-step calculation**, a **whole-to-part zoom** (`dive` / `rise` / `focus`), or a what-if `knob`. When one frozen picture carries the whole point, use a still (`ink`) instead.

## 2. Think in parts, not scenes

Every object is a part, and any `data` key (including an `ops` output) can be its own object. `pick` lifts a row, column, or cell out as a new object; `stage` composes any parts into a line; `focus` pushes in on one part. **Recipes and the pilot films are examples to borrow from, not templates to copy whole.**
The two proof films `lessons/softmax.js` and `lessons/parts-demo.js` show these moves.

Creative moves (one spec line each):
- Lift a column out and multiply it alone: `{ out:'w2', fn:'pick', of:'W', col:1 }`, `{ out:'x2', fn:'pick', of:'x', cell:[1,0] }` (1×1 scalar broadcasts as `b`), `{ out:'v', fn:'mul', a:'w2', b:'x2' }`, set `cellTex:'W_{#2}'` on `w2`, `shot:['stage', ['w2', '×', 'x2', '=', 'v']], do:[['calc', 'v']]`
- Compare two rows side by side: `{ out:'r1', fn:'pick', of:'M', row:0 }`, `{ out:'r2', fn:'pick', of:'M', row:1 }`, `shot: ['stage', ['r1', 'r2']]`
- Zoom into one cell, then back out: `shot: ['focus', 'W', { cell:[0, 2] }]`, next beat `shot: ['hero', 'W']`
- Show the same vector as bars: `p: { kind:'bars', of:'p', sym:'p', role:'probs', c:'c3', rowTex:'\\ca{c_#}', blank:true }`
- Run the same op on a different matrix: `{ out:'y', fn:'matvec', W:'B', x:'v' }`, `shot: ['stage', ['B', 'v', '=', 'y']], do: [['calc', 'y']]`
- Keep the whole small on a top line as context (`s` is the exact scale, `>= 0.54`): `shot: ['stage', [{ id:'W', s:0.6, a:0.45 }, '|', 'w2', '×', 'x2', '=', 'v']]`

## 3. Cuts (`shot`)

| Shot | What the viewer sees |
|---|---|
| `'wide'`, `['wide', {fan: n}]` | Architecture (`arch`); `fan` = layer as `n` neurons firing in turn |
| `['dive', 'arch.block']` | Camera flies into block; its `inner` becomes stage (`net` weights fly off edges into `W`) |
| `['rise', 'arch.block']` | Back out of block; its `out` rides a lane under arrows into next block, which glows |
| `['hero', id]` | One object big and centred (a `plot` docks its `map` op input left, output right) |
| `['dock', id, 'left'\|'right', heroId]` | `id` small and faded at the side; `heroId` is the hero |
| `['meet', A, v]` | `(n x k)` x `(k x 1)`: column picture `v_1 a_1 + ... = A v` + shape check; any matching `(n x k)(k x m)` gets shape check |
| `['close', W, row]`, `['pull', row]` | Layer dot product by hand (needs `layer`) |
| `['focus', id, part?, {zoom}?]` | Keeps object + labels in frame where possible, then pushes in (1.15–1.8×) on `{row:i}`, `{col:j}`, `{cell:[i,j]}` (`bars`: `{row:i}`, crumb `bar i`); rest dims, others 30 % |
| `['stage', items, {y, s, dock}?]` | Free line of ids & operators (`+ - = × x * / -> →` or TeX), `'|'` new line; `{id, s, a, focus}` draws at exact `s`, others share one fit scale (any `< 0.54` throws; `< 0.8` draws compact); `y` 470 with line calc else 580 |

## 4. Calc styles (`['calc', outId, {style?, cells?, plot?, slow?, hold?}]`)

| Op | Default style | What moves |
|---|---|---|
| `map` | `curve` (if matching plot in shot) else `chip` | `curve`: value drops to x-axis, rides curve to y-axis, flies to cell. `chip`: `a -> f(a) -> r` on line |
| `add` `sub` `mul` `div` | `each` | Cell by cell `a op b = r` on a line (symbols above), inputs glow, result flies into cell |
| `sum` | `sum` | Values drop into one signed line, merge into total |
| `dot` / `matvec` | `dot` / `rows` | Pair-by-pair products pop (factors small above), then add up |
| `pick` | `pick` | Part lifts out of whole: values fly from source cells into new object (starts empty; do NOT set `blank: true`) |

First cell runs slow, rest quick (`slow: true` keeps all slow); `cells: [0, [1, 2]]` limits cells; `plot` names the plot id; `hold` sets end pause; `cellTex` on tensor/bars names one cell on a calc line (`#` = index, e.g. `W_{#2}`). Line calcs lift `hero` / `dock` / `dive` by 150 px; `stage` with a line calc sits at `y` 470 (else 580). After an inner shot's last work-line calc (`each`/`chip`/`sum`/`dot`/`rows`, not `curve`/`pick`), the camera auto-glides (~0.9 s) to re-centre content and push in up to 1.3× (nothing to specify; a closing `q` waits until it settles). Other `do` verbs: `morph`, `activate`, `knob`, `wait`, `think`.

## 5. Spec fragments

Softmax (`exp`, `sum`, `div`, `bars`):
```js
data: { z: [[2.0], [1.0], [-1.0]] },
ops: [{ out:'e', fn:'map', of:'z', act:'exp' }, { out:'s', fn:'sum', of:'e' }, { out:'p', fn:'div', a:'e', b:'s' }],
objects: {
  z: { kind:'tensor', of:'z', sym:'z', role:'scores', c:'c1', rowTex:'\\ca{c_#}' },
  e: { kind:'tensor', of:'e', sym:'e', role:'lifted', c:'ink', blank:true },
  s: { kind:'tensor', of:'s', sym:'s', role:'total', c:'ink', blank:true },
  p: { kind:'bars', of:'p', sym:'p', role:'probs', c:'c3', rowTex:'\\cc{c_#}', blank:true },
},
beats: [
  { name:'exp', shot:['stage', ['z', '->', 'e']], do:[['calc', 'e']] },
  { name:'probs', shot:['stage', ['e', '/', 's', '=', 'p']], do:[['calc', 's'], ['calc', 'p']] },
  { name:'small', shot:['focus', 'p', { row:2 }], q:'Can a share ever reach zero?' },
]
```

Mean (`sum`, then `div` by a number):
```js
data: { x: [[2.0], [4.0], [1.0], [5.0]] },
ops: [{ out:'s', fn:'sum', of:'x' }, { out:'m', fn:'div', a:'s', b:4 }],
objects: {
  x: { kind:'tensor', of:'x', sym:'x', role:'samples', c:'c1' },
  s: { kind:'tensor', of:'s', sym:'s', role:'total', c:'ink', blank:true },
  m: { kind:'tensor', of:'m', sym:'m', role:'mean', c:'c3', blank:true },
},
beats: [{ name:'mean', shot:['stage', ['x', '->', 's', '->', 'm']], do:[['calc', 's'], ['calc', 'm']] }]
```

Normalising a vector (`abs`, `sum`, `div`):
```js
data: { v: [[3.0], [-1.0], [4.0]] },
ops: [{ out:'a', fn:'map', of:'v', act:'abs' }, { out:'s', fn:'sum', of:'a' }, { out:'u', fn:'div', a:'v', b:'s' }],
objects: {
  v: { kind:'tensor', of:'v', sym:'v', role:'vector', c:'c1' },
  s: { kind:'tensor', of:'s', sym:'s', role:'norm', c:'ink', blank:true },
  u: { kind:'tensor', of:'u', sym:'u', role:'unit', c:'c3', blank:true },
},
beats: [{ name:'norm', shot:['stage', ['v', '/', 's', '=', 'u']], do:[['calc', 's'], ['calc', 'u']] }]
```

One dot-product score (`dot`):
```js
data: { q: [[0.8], [0.5], [-0.4]], k: [[0.6], [0.9], [0.2]] },
ops: [{ out:'sc', fn:'dot', a:'q', b:'k' }],
objects: {
  q: { kind:'tensor', of:'q', sym:'q', role:'query', c:'c1' },
  k: { kind:'tensor', of:'k', sym:'k', role:'key', c:'c4' },
  sc: { kind:'tensor', of:'sc', sym:'s', role:'score', c:'c3', blank:true },
},
beats: [{ name:'score', shot:['stage', ['q', '*', 'k', '=', 'sc']], do:[['calc', 'sc']] }]
```

Column picture with any matrix (`meet`):
```js
data: { A: [[1.2, -0.5], [0.4, 0.9], [-0.3, 0.7]], v: [[0.8], [0.4]] },
objects: {
  A: { kind:'tensor', of:'A', sym:'A', colSym:'a', role:'basis', c:'c4', colTex:'\\ca{v_#}' },
  v: { kind:'tensor', of:'v', sym:'v', role:'weights', c:'c1', rowTex:'\\ca{v_#}' },
},
beats: [{ name:'cols', shot:['meet', 'A', 'v'], say:'Each weight scales its column of A, then columns add.' }]
```

Parts scene (`pick` + `stage` + `focus`):
```js
data: { W: [[0.8, -1.0, 0.4], [-0.6, 1.2, -0.5]], x: [[0.9], [0.2], [0.6]] },
ops: [{ out:'w2', fn:'pick', of:'W', col:1 }, { out:'x2', fn:'pick', of:'x', cell:[1,0] }, { out:'v', fn:'mul', a:'w2', b:'x2' }],
objects: {
  W:  { kind:'tensor', of:'W',  sym:'W', role:'weights', c:'c4' },
  x:  { kind:'tensor', of:'x',  sym:'x', role:'input', c:'c1' },
  w2: { kind:'tensor', of:'w2', sym:'\\mathbf{w}_2', role:'col 2', c:'c4', cellTex:'W_{#2}' },
  x2: { kind:'tensor', of:'x2', sym:'x_2', role:'pixel 2', c:'c1' },
  v:  { kind:'tensor', of:'v',  sym:'\\mathbf{v}', role:'piece', c:'c3', blank:true },
},
beats: [
  { name:'col',  shot:['focus', 'W', { col:1 }], say:'Column 2 belongs to pixel 2.' },
  { name:'lift', shot:['stage', [{ id:'W', s:0.6, a:0.45 }, { id:'x', s:0.6, a:0.45 }, '|', 'w2', 'x2']], do:[['calc', 'w2'], ['calc', 'x2']] },
  { name:'mul',  shot:['stage', ['w2', '×', 'x2', '=', 'v']], do:[['calc', 'v']], q:'What does column 1 add?' },
]
```

## 6. Rules and commands

Never type a derived number. Colour = identity (`x c1`, `W c4`, `b c2`, answer `c3`, sums `ink`). Questions (closing `q <= 8` words, held 2.6 s—use on last beat, lint warns if missing—and `think.q <= 12` words) draw in handwriting, sentence case. `qStyle` (lesson or beat; beat wins): `'bubble'` (default—thought bubble in free space with dots trailing to `think.at`, else focused part / glowing stage object / first object; auto-falls back to `'pause'` if crowded) or `'pause'` (scene fades back, question centred for a big stop-and-predict cut like `softmax`'s `what if`, lifting at reveal or beat end). Caps: `say <= 14` words, `<= 2` knobs per beat, vectors `<= 6` cells, matrices `<= 4 x 4`. Full schema: `lesson/README.md`.

```bash
ink lesson lint lessons/<id>.js
ink lesson build lessons/<id>.js --format still --out out/<id>/shots   # stills from inkpress/: node lesson/shots.mjs <id> plate rose <outDir> [--beats 1,4] [--at mid,0.995]
ink lesson build lessons/<id>.js --format video --out out/<id>
```

## 7. Under another skill (`video`, `class`, `deck`)

`ink-motion` builds the film (`--format video` MP4) or motion HTML (`--format play` / `--format page`). The host skill owns narration, words, and layout, and embeds the MP4 or HTML.
