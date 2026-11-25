# slot: custom drawing inside a pattern (rung 3)
use: only when `ink pick`/`ink catalog --intent` says rung 3; requires standard or premium mode (blocked in eco)
scaffold: `ink init --slot --name <id> [--pattern one-driver|...] --out figs/<id>.json` (or `ink catalog --scaffold slot --name <id>`)
spec: `{"id", "pattern", "slot": "<id>.slot.js", "data", "driver"|"b", "question"}` (omit "form"; `.slot.js` sits beside `.json`)
register: `Ink.slot(id, { params, schema, compute(data, params, variant), draw(S, box, fig, state) })`
compute returns: `{ nums: { k: { value, dec, unit, shown: true } }, readout: "k"|null, readoutLabel, steps: [{focus,num}], broken: bool, items: [str] }`
- if no number adds clarity, set `nums: {}, readout: null, params: {}`, fill `items`, and use `build-up` or `follow-one`
- every displayed number MUST be computed in `compute` and drawn with `S.val(id, x, y, opts)` inside `state.computed` (never draw readout yourself)
draw(S, box, fig, state):
- layout strictly from `box = {x, y, w, h}`; never hardcoded stage constants; `state.reveal` (0..1), `state.focus`, `state.role === "b"` swaps `c1`->`c2`
- text floor `>= Math.max(fig.ctx.minFont || 34, 34)`; <= 12 words total; no `Math.random` (use `S.rnd("key")` or `Ink.hash01`)
- palette tokens only: `ink`, `mute`, `paper`, `paper2`, `c1..c4` (identity), `cat1..cat4` (3-4 distinct items), `true:he.*` (stained specimens only); zero raw hex/rgb
- pens: `S.line`, `S.arrow`, `S.path`, `S.circle`, `S.rect`, `S.dot`, `S.label`, `S.tag`, `S.val`, `S.math`, `S.axes`, `S.brace`, `S.table`, `S.part`, `S.sticker`, `S.g`
- widths `w`: `hero`, `mark`, `guide`; fills: `solid`, `shade`, `tone1..tone4` (data only), `hatch` (broken); <= 6 parts (split via `S.issue`)
- detailed insides: wrap in `S.g({ reg: true }, () => ...)` (lines 1-3 px, wobble <= 0.3, feature >= 12 px); frames/dots/counts keep offset
- `Ink.detail.*(S, box, opts)`: `image`, `overlay`, `mask`, `map`, `encoder`, `decoder`, `unet`, `vector`, `tokens`, `grid`, `net`, `layer`, `field`, `attention`, `helix`, `strand`, `chain`, `cell`
- inspect helper opts: `ink catalog --inspect detail:<name>` (or `ink parts --all`); clear label spots: `Ink.spot({ at, w, h, dirs, lines, within: box })`
- focus: `S.focus({ style: "neon", dim: 0.45 })` / `S.g({ live, dim })` / `S.focusGlow(target)` (soft glow + dim fade; never circle); drafting marks: `Ink.micro.{cell, label, leader, marker, dimLine, scaleBar, bluntArrow}`; flagship comps: `Ink.comp.render(S, id, box, { size, state, focus })` (`ink catalog --list comps`)
- labels: <= 3, 1-2 short words, aligned on one baseline, >= 1/3 height gap, within 1 height of target; never touch lines/dots (`textOnLine`)
check & build: `ink check figs/<id>.json && ink catalog --budget-check figs/<id>.json && ink build figs/<id>.json --format <f> --out <dir>`
