# Inkpress plugin: frozen contracts

Every worker builds against this file. If something here cannot work, stop and report; do not improvise
a different interface. Background: `PLAN.md` (why), `DESIGN.md` (the look's laws), `ENGINE.md` (pens).

Hard rules for all code: plain JavaScript, node built-ins only, no npm, no network, nothing installed.
Browser code = classic `<script>` files on the global `Ink`, must open from `file://`. Node code = ESM
`.mjs`, node 24. Never change what existing scenes render: `node tools/golden.mjs check` must stay green
(it compares 40 reference frames byte for byte; a red result means the look changed).

## 1. Layout of the tree

```
engine/ink.js looks.js parts.js   existing pens, looks, parts
engine/tokens.json                 single source: palettes, type floor, targets, limits, motion
engine/story.js                    registries + pure resolver + browser runtime (section 3)
forms/<name>.js                    one form per file            patterns/<name>.js   one pattern per file
recipes/<id>.json                  shipped recipes              kit.index.js         generated script list
fig.html                           page for one built figure    <state>/run/<tag>/<id>.fig.js by `ink build` (dir=)
bin/ink  cli/*.mjs                 the command                  tools/*.mjs          chrome, lint, numbers, zip, pptx
cards/<name>.md                    generated, one per form and pattern (what an agent reads)
test/*.test.mjs                    each prints `PASS <name> (n/n)` and exits 0, or exits 1
```

`kit.index.js` is written by `node tools/index.mjs` (scans `forms/` and `patterns/`): it sets
`Ink.kitFiles = ['forms/plot.js', ...]`. Run it after adding a file. Never hand-edit it.

## 2. The figure spec (the only thing an agent writes on rungs 1 and 2)

```jsonc
{ "id": "pca-axis",                 // [a-z0-9-]+
  "recipe": "pca-axis",             // rung 1: a recipe id; any other key here overrides the recipe
  "pattern": "compare-two", "form": "plot", "variant": "projections",
  "data":   { },                    // RAW inputs per the form's schema. Derived numbers are rejected.
  "params": { },                    // the form's drivable numbers; defaults come from the form
  "b":      { "params": {"angle": 45} },   // compare-two only: the second state; missing keys inherit
  "driver": { "param": "angle", "from": -45, "to": 45 },   // one-driver, break-it
  "slot": "pca.slot.js",            // rung 3: a file that calls Ink.slot(...); replaces "form"
  "title": null,                    // drawn, optional, at most 4 words
  "question": "Which line keeps more spread?",  // NOT drawn: host text (slide title, alt text)
  "answer": null,                   // NOT drawn: host text (speaker notes); may use {num:id} placeholders
  "topic": "pca", "tags": ["statistics"],
  "look": "plate", "pal": "rose", "seed": 3, "vary": 0, "motion": "calm" }
```

A recipe file is a complete spec plus `"op"`, `"in"` (picker facets, section 6) and `"use"` (one line).

## 3. engine/story.js

No DOM access at load time: the file must also run inside node's `vm` with only `globalThis.Ink = {}`
present (the command validates there before Chrome starts). In the browser it loads after `parts.js`.

```js
Ink.form(id, def) / Ink.form(id) / Ink.forms()            // register, get, list ids
Ink.pattern(id, def) / Ink.pattern(id) / Ink.patterns()
Ink.slot(id, {params, compute, draw}) / Ink.slot(id)       // rung 3: same compute/draw shape as a form
Ink.recipe(obj) / Ink.recipe(id) / Ink.recipes()           // browser gets recipes inlined by the build
Ink.validate(schema, value, path='data') -> null | 'data.points[3].y: expected a number, got "a"'
Ink.resolve(spec, {comp, target}) -> { ok, errors:[string], fig }       // PURE, no drawing
Ink.story(spec, {comp, target}) -> scene id   // browser: resolve, pattern.build, Ink.scene(...)
Ink.slots(layout, ctx) -> { hero:{x,y,w,h}, read:{...}, ctrl:{...} }   // boxes per DESIGN.md section 7
```

`fig` (what `resolve` returns and patterns receive):
`{ id, spec (recipe expanded, defaults filled), form (the def, or the slot), variant, data, params,
   b:{data,params}|null, driver|null, computed, computedB|null, assertions:[{id, value, dec, unit}],
   comp:'timed'|'static', target, ctx }`.
`ctx = { comp, target, scale, minFont, seed, vary, mirror:bool, swap:bool, motion:'calm'|'step', look, pal }`
(`swap` exchanges the two data accents c1 and c2 for the drawing; vary 1 = swap, 2 = mirror, 3 = both, then repeats with a new grain.)
with `scale = tokens.targets[target]`, `minFont = max(tokens.type.floor, ceil(tokens.type.minRenderedPx / scale))`.
`vary` and `seed` choose the non-meaning options only (mirror, entrance order, which sticker, background
seed) through `Ink.hash01`; the same spec always resolves to the same `fig`.
`assertions` = every entry of `computed.nums` that the form marks `shown` (and of `computedB`).

Schema grammar for `Ink.validate` (keep it this small):
`{type:'object', req:{k:schema}, opt:{k:schema}}`, `{type:'array', of:schema, min, max, sameLen:'otherKey'}`,
`{type:'number', min, max, int}`, `{type:'string', max}`, `{type:'bool'}`, `{enum:[...]}`.
An unknown key is an error that names the allowed keys. The first error wins; one line.

## 4. A form

```js
Ink.form('plot', {
  ops: ['relate', 'compare'], inputs: ['points', 'series'],      // picker facets (section 6)
  use: 'one line: when to use it', not: 'one line: when not to',
  variants: { scatter: {use: '...'}, line: {use: '...'}, bar: {use: '...'}, projections: {use: '...'} },
  schema(variant) -> schema,                 // or a plain schema object when all variants share it
  params: { angle: {min: -90, max: 90, default: 0, unit: '°', dec: 0} },
  example: { variant, data, params },        // the fixture, the card's example and `ink init` output
  compute(data, params, variant) -> {
    nums: { varA: {value: 4.5, dec: 2, unit: '', shown: true}, ... },   // every derived number
    readout: 'varA' | null,                  // which num is the hero number
    readoutLabel: '\\sigma^2',               // KaTeX, optional
    steps: [{focus: id|index, num: id|null}],    // for follow-one / worked-calc; [] when none
    broken: false,                           // break-it: true once the method fails at these params
    items: [ids]                             // focusable things in reveal order (build-up, follow-one)
  },
  draw(S, box, fig, state) -> void
});
```

`state = { data, params, variant, computed, reveal:0..1, focus:null|id|index, t, live:bool, role:'a'|'b'|null }`
(patterns pass their own data/params/computed in `state`; a form never reads `fig.data` directly).

Rules for `draw`:
- Stay inside `box` (the pattern clips to it). Lay out from `box`, never from stage constants.
- No text under `fig.ctx.minFont`. If labels cannot fit at that size, show fewer labels (the form picks
  which), never smaller ones. No sentences, no legend, no title, no outlined boxes around text.
- Every number shown comes from `state.computed` and is drawn with `S.val(id, x, y, opts)` (section 5),
  never typed, never recomputed in `draw`.
- Do not draw the hero number: the pattern does, from `computed.readout`.
- Colour is identity (c1 subject, c2 opposer, c3 answer, c4 control); `role:'b'` swaps c1 for c2 where the
  form shows "the other state". Fills follow DESIGN.md law 5 (`tone*` only where density is the quantity).
- `reveal` draws things on in `items` order; `focus` makes one item live (`live:true`), the rest dim.
- Pure: same inputs, same output. `S.rnd` / `Ink.hash01` only.
- Uses pens, `S.part`, `S.sticker`. Under 220 lines per form file; one form per file.

## 5. Engine hooks (engine/ink.js)

```js
S.hero(fn)                      // marks what fn draws as the hero; probe reports the union as heroBox
S.clip(box, fn)                 // clips what fn draws to box (SVG clipPath; math layer clipped too)
S.val(id, x, y, opts)           // draws fig number `id` from the current computed set via S.label
                                //   (or S.num when opts.hero); records the rendered string in probe.nums[id]
S.withNums(computed, fn)        // sets the computed set S.val reads (patterns call it around form.draw)
Ink.scene({..., static:true})   // a one-frame scene: dur ignored, draw(S, 0); lint skips motion
Ink.probe(t) -> adds { heroBox:{x,y,w,h}|null, nums:{id:'4.50'}, onLine:[...], floats:[{i,kind,str,box,gap}], boxedText:n, mathWords:n }
window.__ink.meta               // set by Ink.story: {id, comp, target, pattern, form, variant, assertions}
```
`boxedText` = text items whose box lies inside a stroked, unfilled-or-paper `S.rect` drawn by the same
scene (the "text card" slop). `mathWords` = runs of 3+ letters inside `\text{}`, `\mathrm{}`,
`\operatorname{}` in visible math.

## 6. A pattern

```js
Ink.pattern('compare-two', {
  ops: ['compare'], use: 'one line', needs: ['b'],            // 'b' | 'driver' | 'steps' | 'items'
  comps: ['timed', 'static'], dur: 12,
  build(fig) -> { dur, layout, title, heroT, draw(S, t) }     // story.js wraps it into Ink.scene
});
```
- The pattern owns time, slots (from `Ink.slots`), the hero number (`S.val(readout, ..., {hero:true})`,
  one per frame) and the hero mark: it calls `S.hero(() => S.clip(slot, () => S.withNums(c, () => form.draw(...))))`.
- `timed`: obeys DESIGN.md section 8 (0.6-0.9 s moves, 0.8 s holds, 1.5 s final hold; `motion:'step'`
  snaps between held states). One driver; every number follows it in the same frame.
- `static` (slides, print, stills): one frame, nothing depends on `t`. The centre of the stage is never
  empty: compare-two puts A left, B right at the SAME scale and a centre link (the two readouts with the
  ratio or difference between them, on the hero patch); one-driver shows 3 states as a strip or ghosts;
  build-up and follow-one show the finished state with the path or order marked 1-2-3.
- The six patterns: `build-up` (reveal 0->1), `follow-one` (focus walks `computed.steps` or `items`, a
  token travels), `one-driver` (a `dial`/slider part in c4 turns `driver.param`, the form answers),
  `compare-two`, `worked-calc` (steps of `computed.steps`: the numbers involved go live, the result
  lands in the readout), `break-it` (one-driver past the point where `computed.broken` flips: hatch
  and c2 on the broken part).

Picker facets. `op`: `compare relate distribute sequence hierarchy part-whole transform calc lookup`.
`in`: `points series groups tree steps table matrix vectors expr parts`.

## 7. Checks (tools/lint.mjs, tools/numbers.mjs), limits from tokens.json

`runLint(page, {comp, target}) -> {pass, fails:[{check, at, msg, fix}]}`; each fail is ONE line that names
the element, its box, the gap and the fix. Checks: `minFont` (>= ctx.minFont), `maxWords` (<= 12, now
including `mathWords`), `textOverlap` 0, `layout` 0 (word labels side by side closer than 0.3 x their size, word
labels staggered onto alternating heights, and anything a form reported with `S.issue(what, fix)`: a form whose
names cannot sit on one line shrinks them to the floor size, then stands them all upright, then raises an issue;
it never staggers them and never drops only some), `textOnLine` 0 (no visible stroke may pass through the box of
a label, a number or a math symbol, and no text may touch a small solid shape, a dot or a step badge, unless the
text sits wholly on that shape; a form finds a clear place with `Ink.spot`, see below), `labelFloat` 0 (no word label more than `labelGap` (2) x its size from the nearest drawn shape, number or math), `textCut` 0, `outOfSafe` 0, `hero` (heroBox centre x 0.40-0.60, y 0.34-0.66,
width >= 0.50 of the stage; falls back to the ink box when a scene has no `S.hero`), `motion` >= 0.7
(timed only), `boxedText` 0, `rawColour` 0, `consoleErrors` 0.
`checkNumbers(probes, assertions)`: for each assertion the rendered string at the final frame must
equal the value formatted to its `dec` (true minus accepted); a missing or different string fails.

## 8. The command (bin/ink -> cli/*.mjs)

```
ink pick  --op <op> --in <in> [--format still|html|slide|page|video] [--q "words"] [--mode eco|standard|premium]
ink init  --form <id> [--variant v] [--pattern p] --out figs/<id>.json [--force]   (or --recipe <id>)
ink build <spec.json | recipe-id>... --format <f> [--target slide|still|html|page|column|video]
          [--comp static|timed] [--look plate|poster] [--pal rose|night] [--out <path or dir>] [--mode m]
ink card  <form | pattern>          ink parts           ink tokens --as css|json
ink keep  <spec.json> [--tags a,b]  ink check <spec.json>   (resolve + validate only, no Chrome)
```
`build` prints one line per figure and nothing else:
`OK   pca-axis slide out/pca-axis.pptx | hero ok | numbers 2/2 | 3.1 s`
`FAIL pca-axis | data.points[3].y: expected a number, got "a" | fix: make every y a number`
Exit 0 all OK, 1 any FAIL, 3 `STOP` (this failure follows a failure of the same spec file or recipe id, same kit,
under 30 minutes ago, whatever was changed in between; an OK resets it). `ERR <what> | fix: <what>` (exit 1) =
the tool itself broke; the stack goes to `<state>/crash.log`.
Defaults: `still`/`slide` -> comp static; `html`/`page`/`video` -> timed. One Chrome start per `build`
call, whatever the number of figures. Results cached by a hash of (resolved fig, kit fingerprint, format); the
fingerprint covers every file under cli, tools, engine, forms, patterns, stickers plus fig.html, kit.index.js,
kit.pairs.json and VERSION. `--out`: a folder, or one file of the format's extension (several figures only for
slide and page). Two specs with the same id in one call: the second fails.
State (cache.json, runs.jsonl, crash.log, run/): `$INKPRESS_STATE_DIR`, else `~/.inkpress/state`, else
`<tmp>/inkpress-state`; never inside the kit. Library: `$INKPRESS_LIBRARY`, else profile `library`, else
`~/.inkpress/library`; `ink keep` copies a custom slot to `<library>/slots/<slot id>.slot.js`.

## 9. Additions made while building wave 1 (binding, same weight as the sections above)

- `tools/golden.mjs check` compares a coarse colour grid per frame, not bytes; only the lead runs it.
- `Ink.formIn(S, fig, box, state)` is THE way a pattern draws a form: it applies the hero mark, the clip to the slot
  and the form's numbers. `Ink.itemP(reveal, i, n)` = progress 0..1 of item i of n under an overall reveal.
- `state.liveP` (0..1) = how far the focus mark of the focused item has drawn on; `state.mark(i, x, y)` (may be
  null) = the form tells the pattern where item i sits, so a static composition can number the order 1-2-3.
- A pattern may define `nums({computed, computedB, form, ctx}) -> {id: {value, dec, unit, shown}}` for numbers it
  derives itself (compare-two's ratio). resolve stores them as `fig.computedLink`; draw them with
  `S.withNums(fig.computedLink, () => S.val(id, ...))`. Assertion ids are prefixed by set: `b.<id>`, `link.<id>`.
- `Ink.spot({at:[x,y], w, h, dirs:[[ux,uy],...], r, gap, lines:[[x1,y1,x2,y2],...], boxes:[{x,y,w,h},...], within:box})`
  -> `[cx, cy]` or null: the nearest centre for a w x h label near `at` that is clear of every listed line and box
  and inside `within`. It tries `dirs` first (at distance `r`, then farther), then a ring of 16 directions. A form
  lists the final position of every arrow, axis and edge it draws, places each name with it, and adds the placed
  box to `boxes` for the next name. `Ink.badge(S, k, x, y, size)` draws step number k on a solid disc.
- `Ink.slots(layout, ctx)` layouts: `solo` (hero centred, small read box top right), `hero+read` (form in the left
  62 %, readout right; `ctx.mirror` flips), `pair` (a | link | b), `split` (a | b). Every layout also gives `ctrl`.
- `ctx.bgSeed` and `ctx.pick(list, salt)` carry the variety choices; forms and patterns never call Math.random.
- resolve already fails with one line when a pattern's `needs` (b, driver, items, steps) is not met.
- Validator: an optional key set to null counts as absent. Error paths for pairs look like `data.points[3][1]`.
- Render a spec while developing: `node tools/fig.mjs <spec.json> [--comp static|timed] [--target slide]`, then
  `tools/shot.sh <id> plate rose out.png --page fig.html [--t s | --n 12]`. fig.html also takes several figures as a sheet.
- Check a rendered figure: `node tools/lint.mjs fig.html --scene <id> --comp static|timed --target <t>` (JSON, exit 1 on fail).
- Facts about the pens that cost time to find: `S.axes` types its own tick numbers (draw your own axes with S.line and
  S.val, as forms/plot.js does); the `S.bar` track is a stroked unfilled rect and trips the boxedText check (use a
  shaded `S.rect`); the plate look sets labels in capitals, so allow 0.68 em per character when fitting text;
  `S.num` treats a unit with no letters (x, %, °) as a sign at digit size and puts a space before word units;
  `S.num` prints values under half a unit of the last decimal as unsigned 0; a thing that slides in must start
  inside the safe area (70 px, 110 px on the plate look), so enter by fading with a short slide, not from off stage.
