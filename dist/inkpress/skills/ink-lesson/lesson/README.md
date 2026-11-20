# Lessons: a motion film from one spec

A lesson = toy data + optional `ops` + named objects + SHOTS. It plays as a film: one focus at a time, big, a camera that travels. Cells are pale felt tiles (object-colour outline, flat shade) with ink numbers; the ACTIVE cell gets a stronger tint. Focus = a soft glow in the object's colour behind it; everything else fades to ~30 %.
You name shots; the runtime places every object, moves the camera and adds the effects. Copy `lessons/dense-layer.js` or compose from parts.
Open: `lesson.html?lesson=<id>&look=plate|poster&pal=rose|night&mode=play|step` (`&beat=N` = start shot in step mode, `&t=SEC` = one still).
Stills: `node lesson/shots.mjs <id> plate rose <outDir> [--beats 1,4] [--at mid,0.995]` (from `inkpress/`).
Video: `bin/ink lesson build lessons/<id>.js --format video`. Lint: `bin/ink lesson lint lessons/<id>.js`.

## Spec (file `lessons/<id>.js`)
```js
Ink.lesson({ id, seed, qStyle?,
  data:   { x: [[0.9],[0.2],[0.6]], W: [[..],[..]], b: [[..],[..]] }, // toy INPUTS only; rows of arrays
  layer:  { x:'x', W:'W', b:'b', z:'z', h:'h', act:'relu' },            // optional; runs first, z = W x + b, h = act(z)
  ops:    [{ out:'e', fn:'map', of:'z', act:'exp' }, ...],              // optional dataflow; each op makes ONE new key
  knobs:  [{ id:'x2', bind:'x[1]', min:0, max:1, tex:'x_2' }],          // sliders, off stage in step mode
  objects:{ <id>: { kind, ... } },
  beats:  [{ name, shot, title?, q?, qStyle?, say, think?, do? }],                   // one beat = one shot = one step in step mode
});
```
Never type a derived number. Every derived tensor, product, sum, and shape chip (`2×3`) comes from `engine/lmath.js`.

## Ops (dataflow)
Each op makes ONE new data key from `data` keys or earlier ops. `lmath.runOps` throws a readable Error on missing inputs, shape mismatch, unknown `fn` or `act`, or out-of-range `pick` index.
| fn | fields | result |
|---|---|---|
| `matvec` | `W`, `x` | `W x` (`n x 1`); per-row terms stored as `_rows:<out>` |
| `add` `sub` `mul` `div` | `a`, `b` | elementwise; `a` sets the result shape; `b` may be a same-shape key, a `1x1` key or a plain number (broadcast, e.g. column × `1x1` pick) |
| `map` | `of`, `act` | `act` in `relu`, `sigmoid`, `tanh`, `identity`, `exp`, `square`, `abs` |
| `sum` | `of` | `1 x 1` |
| `dot` | `a`, `b` | `1 x 1`; terms stored as `_rows:<out>` |
| `pick` | `of` + `row` \| `col` \| `cell:[i,j]` | part of a bigger key as its own key (`row` -> `1 x m`, `col` -> `n x 1`, `cell` -> `1 x 1`) |

## Objects (colour = identity: x c1, W c4, b c2, answer c3, sums ink; `block` = breadcrumb)
- `tensor {of, sym, role, c, rowTex?, colTex?, colSym?, cellTex?, blank?, block?}`: pale felt tiles, ink numbers, identity-colour brackets. Labels: TOP = `ROLE` alone (one word, centred); UNDER = shape (`2×3`, muted); LEFT = symbol; RIGHT = `rowTex:'\\ca{p_#}'`; over columns = `colTex:'\\ca{x_#}'` (use `rowTex`/`colTex`, not `rows`/`rowRole`). `cellTex` names ONE cell on a `calc` line (`#` = its index, e.g. `cellTex:'W_{#2}'` on a lifted column 2 so the line reads `W_{12} × x_2 = v_1`). `blank:true` shows `?` until a calc lands. A `pick` output that some beat `calc`s starts empty (no `?`) and fills as values fly out of the whole; do NOT set `blank:true` on a `pick` output (that would show `?`). `colSym` names columns in the column picture (default: lowercase `sym`).
- `bars {of, c, role, sym, rowTex?, cellTex?, max?, h?, bw?, blank?}`: vector as bars (value over bar, index under, role on top, symbol left). Negative values hang under baseline. Blank bars grow when their value lands.
- `plot {fn, w, h, xr, yr, xl, tex, label?, block?}`: any `act` above (`relu` keeps two strokes; others are sampled curves).
- `plane {w, h, xr, yr, xl, yl, block?}`; `pixels {of, n:12, strip:[row, col], role, block?}` (picture drawn from code; boxed strip holds `of`).
- `arch {blocks:[{id, label, icon, inner?, in?, out?, of?, fn?}]}`: wide shot. Icons: `image`, `net`, `hinge`, `vector`, `curve` (draws `fn`), `bars` (draws `of`), `sum` (big Sigma). `inner` = object id or list of ids after a dive; `in` = object docked left inside; `out` = object that travels on after a rise.

## Shots
| shot | what the viewer sees |
|---|---|
| `'wide'`, `['wide', {fan: n}]` | Architecture (`arch`); `fan` = the layer as `n` neurons firing in turn |
| `['dive', 'arch.block']` | Camera flies into the block; its `inner` becomes the stage (a `net`'s weights fly off its edges into `W`) |
| `['rise', 'arch.block']` | Back out of the block; its `out` value rides a lane under the arrows into the next block, which glows |
| `['hero', id]` | One object big and centred (a `plot` brings its `map` op's input docked left, output docked right) |
| `['dock', id, 'left'\|'right', heroId]` | `id` small and faded at the side; `heroId` is the hero |
| `['meet', A, v]` | Any `(n x k)` x `(k x 1)`: column picture `v_1 a_1 + ... = A v` under the pair + shape check by glow; any matching `(n x k)(k x m)` gets the shape check |
| `['close', W, row]`, `['pull', row]` | Layer's dot product by hand (needs `layer`) |
| `['focus', id, part?, {zoom}?]` | Keeps the whole object (with its labels) in frame where it can and only then pushes in on `{row:i}`, `{col:j}`, `{cell:[i,j]}` (`bars`: `{row:i}`, crumb says `bar i`); zoom between `1.15` and `zoom` (default `1.8`). Rest of object dims, other objects fade to 30 %; scene stays as the last shot left it |
| `['stage', items, {y, s, dock}?]` | Free composition: object ids and operators (`+ - = × x * / -> →` or any TeX) in a line, `'|'` starts a new line. `{id, s, a, focus}` with its own `s` draws at EXACTLY that scale (context); items without `s` share one scale that fits the lines. Any scale under `0.54` throws (34 px text floor; `s < 0.54` throws at once); items under `0.8` draw compact (no index notation). Sits at `y` 470 when a `calc` writes a line, else `y` 580 (clear of the top breadcrumb band) |

## Verbs in `do` (run after the camera move, in order)
| verb | args | what moves |
|---|---|---|
| `calc` | `outId, {style?, cells?, plot?, slow?, hold?}` | Works out an op output (see styles below) |
| `morph` | `from, to` | `image -> tensor` (strip stands up into column) or `tensor -> plane` |
| `activate` | `row i \| 'plane'` | `z_i` rides hinge and `h_i` lands / plane folds |
| `knob` | `knob id, [[sec, value], ..]` | Drives a toy input in play mode; step mode uses slider |
| `wait` | `seconds` | Hold |
| `think` | `text` | Pauses for `think` stop (usually placed via `beat.think`) |

`calc` styles (`op -> default style -> what moves`):
- `map` -> `curve` (if a plot of that `fn` is in the shot) else `chip`: `curve` drops value to x-axis, rides curve to y-axis, flies into cell; `chip` writes `a -> f(a) -> r` on a line under stage.
- `add` / `sub` / `mul` / `div` -> `each`: cell by cell `a op b = r` on a line (symbols with indices above), inputs glow, result flies into cell.
- `sum` -> `sum`: each value drops into one signed line; line merges into total.
- `dot` -> `dot`, `matvec` -> `rows`: pair by pair products pop (factors small above), then add up.
- `pick` -> `pick`: part lifts out of whole; each value flies from source cell into new object.
First cell runs slow, the rest quick (`slow: true` keeps all slow); `cells: [0, [1, 2]]` limits cells. A `calc` that writes a line lifts `hero` / `dock` / `dive` shots by 150 px; `stage` sits at `y` 470 when a `calc` writes a line, else `y` 580 (clear of the breadcrumb band). After a beat's last work-line `calc` (`each`, `chip`, `sum`, `dot`, `rows` — not `curve` or `pick`) in an inner shot (anything except `wide` or `rise`), the camera automatically glides (~0.9 s) to re-centre the content in the free frame and pushes in up to `1.3×`; nothing needs to be written in the spec. A closing `q` on such a beat waits until the camera has settled.

## Compose from parts
Every object is a standalone part, and any `data` key or `ops` output can be its own object. Use `pick` to lift a row, column, or cell out of a bigger tensor, `stage` to line up any parts with operators (and `{id, s, a}` to keep whole context small and faded on a top line), and `focus` to push in on one part without rebuilding the scene. Borrow single parts or moves from pilot films instead of copying whole recipes.

## Think stops, questions, limits, and rules
- `think: { q, reveal, at? }` stops before the first `do` step named `reveal`; optional `at` is the object id a thought bubble points at.
- Beat `q` (closing question, `<= 8` words) is drawn in films too: asked once the beat's work is done (waiting for any post-calc camera re-centre to settle), then held 2.6 s. Use it on the last beat (lint warns when the last beat has no question).
- Both beat `q` and `think.q` are drawn in handwriting, sentence case. `qStyle` picks how a question is asked, per beat (`beat.qStyle`) or per lesson (top-level `qStyle`; beat wins), with values `'bubble'` (default) or `'pause'`:
  - `'bubble'`: a thought bubble in free space next to the part the question is about, with small dots trailing toward it. Target order: `think.at` (an object id) if set, else the focused part (`focus` shot), else the glowing object (stage item with `focus: true`), else the shot's first object. If the frame has no clean spot, the engine automatically asks with `'pause'` instead.
  - `'pause'`: the whole scene fades back and the question fills the middle of the frame for a real stop to predict (a think lifts it when the reveal starts; a closing `q` lifts it at the end of the beat). Use `'pause'` for big "stop and predict" cuts (e.g. the `what if` beat in `lessons/softmax.js` has `qStyle: 'pause'`); leave the rest on default `'bubble'`.
- Caps: stage question `q <= 8` words, `say <= 14` words (throws if longer), `think` question `<= 12` words, `<= 2` knobs per beat, vectors `<= 6` cells, matrices `<= 4 x 4`.
- One idea per shot; one thing moves at a time; pick toy numbers with a turn (a sign flip or threshold crossing).
- Older board-format lessons (beats with `layout`/`show`) still run; new lessons should use shots.
