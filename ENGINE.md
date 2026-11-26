# Inkpress — engine contract

Plain browser JavaScript, classic `<script>` tags, one global `Ink`. No modules, no build step, no runtime npm packages: every page opens directly from `file://`. Fonts and KaTeX are vendored under `engine/vendor/` with relative URLs; headless Chrome runs via `tools/chrome.mjs` (`INKPRESS_MAX_BROWSERS`). Visual laws, hex tables, and layout proportions live in `DESIGN.md`.

## Files

```
inkpress/
  engine/tokens.json, tokens.js   single source for rose/night palettes, type & lint limits
  engine/riso.js                  Ink.riso / RisoPens: 4B/crayon pens, waxBand, crayonDark, pastel bg
  engine/looks.js                 looks (plate, poster) + palettes (rose, night) (DESIGN.md §§3, 5, 6)
  engine/parked.js                optional parked looks (medallion, sheet, board) & palettes
  engine/ink.js                   stage, clock, S API, KaTeX & symbol islands, player, lint probes
  engine/type.css                 warm wax-crayon KaTeX skin (1B + C1-0 + S1 islands, rose & night)
  engine/micro.js, fx.js, cue.js  instrument micro-kit, anchor-bound FX, pure declarative cues
  engine/story.js, comp.js        story slot/form resolver & 3-LOD component registry (engine/comps/)
  engine/parts.js                 reusable parts: Ink.part(name, draw)
  engine/tiles*.js, detail-*.js   table/bio tiles & net/tissue details
  engine/lesson.js, lmath.js, tour.js, class-shell.{js,css}   lesson step-player & L3+ Class Shell
  engine/video-stage.js           Ink.video storyboard runtime & createClassAdapter
  engine/vendor/                  fonts/*.woff2, fonts.css, katex/
  forms/, patterns/, stickers/    declarative visual forms, teaching patterns, 2-layer sticker masks
  scene.html, video-stage.html, strip.html, parts.html, gallery.html, lesson.html, fig.html
  tools/chrome.mjs, lint.mjs, lint.sh, shot.sh, render.mjs, bundle.mjs, sticker.py
```

## A scene is a pure function of time

```js
Ink.scene({
  id: 'cosine', dur: 12, seed: 7, layout: 'solo',
  title: null,                       // or { text:'Shadow = similarity', hold:'solo'|'stay' }
  heroBox: null,                     // optional {x,y,w,h}: box edge-disc looks (poster) hug
  heroT: null,                       // optional: time whose ink box is measured (default: dur)
  shadeDir: null,                    // optional light angle in screen deg clockwise from +x
  clipToPlate: false,                // true: inset(56px round 6px) keeps Riso frame static under zoom
  pen: '4b',                         // '4b' default when riso.js is loaded; 'felt' opts out
  draw(S, t) { ... }                 // called every frame; pure, no kept state between calls
});
```

`draw` rebuilds foreground immediate-mode calls into one `1920x1080` SVG plus an HTML KaTeX/island layer scaled to fit the window (`seek(t)` is deterministic). Layers back to front: background canvas -> look ornament -> scene SVG -> math/island HTML layer.

## S: the drawing API

**Pure time & seeded randomness:**
- `S.tw(t, a, b, ease='io')` -> 0..1 (`lin`, `io`, `out`, `in`, `back`); `S.mix(a, b, p)`, `S.clamp(v, lo, hi)`, `S.pulse(t, a, b)` (0->1->0), `S.enter(t, t0, dur=0.4)` (`out` ease).
- `S.rnd(key)` seeded 0..1 from scene seed + key; `Ink.hash01(key, seed)` outside scenes.
- `S.key(t, [[t0, v0], [t1, v1, 'io'], ...])` piecewise keyframes (numbers or equal-length arrays).

**Style object `st` (accepted by every shape, all optional):**
`{ c:'ink', fill:null|'crayon'|'solid'|'shade'|'tone1'..'tone4'|'dots1'..'dots4'|'hatch', fc:<token, default c>, w:'hair'|'fine'|'guide'|'mark'|'hero'|px, pen:'4b'|'sketch'|'hb'|'crayon'|'colour'|'felt'|'none'|false, wash:false, edge:true, mis:null, a:1, draw:1, dash:false, live:false, off:true, reg:false, id:null, shadeDir, shadeStart:0.6, shadeFlat }`
- **Default `'4b'` pen:** `pen` defaults to `'4b'` across all geometry primitives (`line`, `path`, `arrow`, `axes`, `rect`, `poly`, `circle`, `wedge`, `brace`, `arc`, `wave`) whenever `engine/riso.js` is loaded. Inside `S.g({ reg: true })`, strokes use `exact: true` (`wobble: 0`, `mis: 0`) and scale inversely with `S._cameraScale` (`√s` in print register). Dashed strokes use `Ink.riso.splitPolylineByDash` (`<= 24` `<path>` elements). `S.ring` stays felt dashed; `S.strike` uses `pen: 'crayon'` (`c:'c2'`, `w:6.5`, `reg:true`, `data-role="strike"`).
- **`fill: 'crayon'`:** Default area/body fill in both print register (`mis: 3`, `1.5` wash) and `reg: true` (`mis: 0`), dark-aware via Night `C1` Velvet Cross-Grain Oil-Pastel (`crayonDark`, `0.5×` Rose strength at `0.72` opacity for large non-wash fills; `0.43` shadows). Falls back to `'shade'` only if `Ink.riso.crayon` is absent. Reserve `solid` for `paper`/`paper2` knockouts, tiny pixel cells, and faint tracks (`<= 0.14`); `tone1..4` / `dots1..4` for unlabelled density data only; `shade` for legacy far-side directional halftone; `hatch` for absent/blocked/negative.
- **Tokens & true colors:** `c` / `fc` take `ink mute paper paper2 mathInk c1 c2 c3 c4 cat1..cat4` or derived `'deep'` / `'rubber'` (`Ink.resolveColor(pal, tok)`); raw hex throws. `S.data('#rrggbb')` returns a legal specimen token (counted as `dataColours`, never `rawColour`).
- **Focus & glow:** `live: true` (or `0..1`) focuses one element and dims siblings to `0.38` (`rose`) / `0.42` (`night`) (`Ink.cue` `spotlight` uses `0.45`; `S.dim(false)` / `S.g({ dim: false })` exempts a group). Non-text shapes get filter-free Hybrid glow via `Ink.riso.focusMark(cls, shape, hex, pal, { k })` (`cls: 'disc'|'text'|'container'|'wire'|'body'|'outline'`). Per V6 v3 (`DESIGN.md §§4, 9`), `focusMark('container', { tag: true })` returns empty strings and `focusMark('wire')` is empty on Rose (at most 2 tight rungs on Night). Controls: `S.focus({ style:'neon'|'none', dim })`, `S.g({ live, dim, pen, reg }, fn)`, `S.focusGlow(target, { tok, live, fill, a })`.

**Shapes & groups:**
- `S.line(x1,y1,x2,y2,st)` (`{ noCut: true }` skips `textOnLine` gap check), `S.arrow(x1,y1,x2,y2,st)` (`st.head:'fill'` for filled triangle), `S.path(points|d,st)` (`st.closed`), `S.poly(points,st)` (`st.sharp:true`), `S.circle(cx,cy,r,st)`, `S.ring(cx,cy,r,st)`, `S.rect(x,y,w,h,st)` (`st.r`), `S.wedge(cx,cy,r,a0,a1,st)` (CCW deg from +x), `S.arc(cx,cy,r,a0,a1,st)`, `S.dot(x,y,r,st)` (no wobble), `S.wave(x1,y1,x2,y2,{amp,len,phase,packet,...st})`.
- `S.brace(x1,x2,y,{dir:'down'|'up',c,w,draw,depth})` -> tip `[x, y]`.
- `S.g({x,y,scale,rot,a,live,dim,pen,reg}, fn)` group transform (alpha multiplies recursively).

**Text, open labels & math (sizes `< 34` throw; SVG text gets `#crayon-c1-0` / `#crayon-c1-sm` automatically):**
- `S.label(x,y,str,{size:44,c:'ink',anchor:'middle'|'start'|'end',font:'label'|'labelVideo'|'tabular'|'display'|'num'|'hand',preserveCase,qual:false,islands:true,hero:false,shadow:false})` -> `{x,y,w,h}`. Automatically routes Greek/macron/math symbols via `Ink.splitSymbolIslands` into `.ink-lab-item` KaTeX islands (`KaTeX_Math-BoldItalic` `700 italic`, `k = 1.12`, `+0.027 em` stem, NBSP run-edge padding); combining macrons (`[A-Za-z]\u0304`) in non-hand SVG text emit `<line data-ink-macron="1">`. `hero: true` / `shadow: true` add crisp 2-pass offset without containers.
- `S.text(x,y,str,opts)` shorthand for `S.label` with `{ font: 'labelVideo', preserveCase: true }`.
- `S.num(x,y,value,{dec:2,unit:'',sign:false,size:180,c:'c3',live,maxW,bandC,bandOp,bandHeightFrac,uncappedBand,autoContrast,to})` -> reserved layout box (`1.08×` when F4-C live). **At rest:** plain 2-pass print (`heroPatch` retired). **When live (`focusStyle !== 'legacy'`):** F4-C spotlight (`<= 1.08×` baseline-anchored scale, `(+10,+8) px @ 0.45` second pass, partial-height wax band `-0.07·H..+0.72·H` capped `<= 0.80·H`, optional 4B pointer `to: [tx, ty]`). Unit signs (`%`) match digits; unit words (`eV`) stay smaller in `label` font; true minus `U+2212` (`0.06 em` gap).
- `S.focusNum(x,y,value,opts)` F4-C hero number spotlight shorthand (`size:180, c:'c3', live:1, hl:false, focusStyle:'f4c'`).
- `S.tag(x,y,str,{c:'c2',size:44,rot:0,textC,forceInk,math:false,preserveCase,font,anchor,live,qual:false,islands,underline,to,leader})` -> `{x,y,w,h,clearPad:28,clearZone,anchors}`. L3 open editorial label: bare hue crayon type + default partial 4B underline (`~62%` width, `3.4 -> 1.5 px` taper unless `underline: false` or `to`/`leader` given) or 4B leader with `7/10 px` crayon dot. Zero capsule/pill/box.
- `S.tagBody(box,opts)` non-text accent bar primitive only (e.g. thin title underline bar `h: 0, padY: 7`); retired for label containers.
- `S.math(x,y,latex,{size:96,anchor:'middle',a:1,c:'mathInk',qual:false,rejected:false,rejectTok:'c2'})` KaTeX with `\ca..\cd` (`c1..c4`), `\mu{..}` (disambiguated from native `\mu`), `\lv{..}` (dims non-live glyphs to 34% across fractions/scripts/roots). `rejected: true` overlays `.ink-math-strike` (`data-role="strike"`). Zero blur/drop-shadow on Night (`--ink-glow`).
- `S.note(x,y,str,{c:'ink',size:46,to:[x,y]})` 1–3 Shantell 600 words + optional drawn arrow; Greek Unicode routes via KaTeX islands.

**Data, drawn objects, stickers & parts:**
- `S.plotBox(x,y,w,h,opts)` invisible layout/lint region (emits zero edges/stock/shadow/rim glow; registers `plotBoxes` for `graphicFill`/`qualifyPlotBox`/`ungroundedPlots`).
- `S.crayon(pts,{c,fa,op,gap,mis,ang,wash,edge,rawA,shadow,noNightDim,nightOp,seed,n,role})` where optional semantic `role` in `DATA_OBJECT_CRAYON_ROLES` (`'data-cell'|'cell-highlight'|'row-highlight'|'col-highlight'|'swatch'`) marks real drawn data objects preserved by `textBackdrop`.
- `S.pip(x,y,r,{c,filled,lc,a,seed})` riso cell body + dark 4B outline (`flatBodies: 0`).
- `const P = S.axes({x,y,w,h,xr,yr,xt,yt,xl,yl})` -> `{px(x), py(y), curve(fn,st,[x0,x1]), area(fn,st,[x0,x1]), dot(x,y,st)}`.
- `S.bar(x,y,w,h,frac|segs,{c,ticks,live})` wax bar (`segs: [{frac, c, fill, live}]`, sum `<= 1`).
- `S.table({x,y,colW,rowH,rows,cols,header,rowTok,ground,cell})` -> `{box, cellBox(r,c)}`, tab-row table (`cell(r,c) -> {text|math, c, bar, a, live}`).
- `S.sticker(name,x,y,size,{c:'c1',a:1,flip:false,off:true,lineC:'ink',toneA:1,live,shade:false})` -> box (2-layer SVG `<mask>` + `<image>`, `file://`-safe); `Ink.sticker(name, {line, tone})` / `Ink.stickers()` (`fox_anchor`, `fox_positive`, `owl_negative`, `crow_negative`); `python3 tools/sticker.py art1.png ... [--index-only]`.
- `S.part(name, x, y, size, params)` / `Ink.part(name, (S, p, size) => ...)` in `engine/parts.js` (see `parts.html`): `lamp`, `photon`, `atom`, `dial`, `gauge`, `cuvette`, `wheel` (uses `tyre: 'rubber'`), `ladder`, `medallion`. Every part accepts `{c, a, draw, live}`.

## Looks, palettes & typography helpers

Locked looks: `plate` (default) and `poster`; locked palettes: `rose` (default) and `night` (`DESIGN.md §§3, 5, 6`). `Ink.looks()` / `Ink.palettes()` list loaded IDs; `Ink.look(id)` / `Ink.palette(id)` warn once and fall back to `plate` / `rose` for unknown/parked IDs, or register new definitions via object argument (`Ink._lookKit` exports shared canvas/title builders).
- `plate.pastel = true`, `plate.calmBand = false`, `plate.usesInkBox = false`: `plate.bg` calls `Ink.riso.paintPastelBg(ctx, pal, { figs: [], seed, pi: 0.42, quiet })`; `plate.ornament` redraws the original plate frame in `pen: 'crayon'`.
- `poster.usesInkBox = true`: edge halftone disc stops 36 px clear of `heroBox` / ink box (`120–340 px` visible); seeds divisible by 4 are quiet.
- `Ink.ensureCrayonFilter(doc)` injects `#crayon-c1-0` and `#crayon-c1-sm`; `Ink.crayonFilterFor(size, alpha)` returns `crayon-c1-sm` for `<= 30 px` or muted `<= 36 px`, else `crayon-c1-0`; `Ink.splitSymbolIslands(str)` tokenizes prose vs KaTeX islands; `Ink.mount` preloads `italic 400` and `italic 700` `KaTeX_Math` before `ready` resolves.

## Player, probes & lint

- `Ink.mount(el, {scene, look, pal, t, ui, clipToPlate})` -> `{seek(t), play(), pause(), set({look, pal}), probe(t), destroy()}`.
- `window.__ink = {ready: Promise, seek(t), dur, holds, keyframes}`; `Ink.probe(t)` reports items (`str`, `size`, `box`, `hasKatexIslands`), `inkBox`, `heroBox`, `plotBoxes`, `waxBands`, `labelContainers`, `focusContainers`, `focusBlurs`, `focusItems`, `textBackdrops`, `greekOutsideKatex`, `nightCrayonFills`, `graphicBoxes`, `knockoutRects`, `strikes`, `coverRects`, `wireframeTextBoxes`, `hash`.
- `window.__annCheck()` (`ann-check.js` V4 check) maps boxes via `svg.getScreenCTM().inverse()` into `1920x1080` stage space.
- `tools/lint.sh <scene> [look] [pal]` / `tools/lint.mjs` -> JSON, exit 1 on fail (`DESIGN.md §10` lists all gates and thresholds). Exported API from `tools/lint.mjs`:
  `DEFAULT_LIMITS`, `QUALIFIED_SYMBOL_RE`, `SAFE_BOX_TEACHING`, `CONTRASTING_PALETTE_PAIRS`, `isQualifiedSymbolItem`, `computeGraphicGrid`, `ciede2000`, `checkPaletteCollision`, `isAllowedLightFilter`, `checkLightPaletteFilters`, `wcagContrast`, `checkFocusRules`, `checkWaxBandHeight`, `checkLabelContainers`, `findGreekOutsideKatex`, `checkGreekFallback`, `checkTextBackdrop`, `checkNightFillStrength`, `checkNightBandContrast`, `resolveKeyframes`, `findInlineSlashFractions`, `evaluate` (`lintSamples`), `runLint`.
- CLI linters: `ink lesson lint` checks every math/TeX field (`tex`, `sym`, `rowTex`, `colTex`, `latex`, `katex`, `math`, `formula`, `eq`, `equation`) for inline slash fractions; `ink video <init|lint|narrate|build|audit>` compiles `episode.json` -> stills, Stop 2 clip, MP4 (`<= 19.8 MB`), `captions.vtt`, offline `class.html`, and `audit-gate6.json`.

## V5 engine contracts

Every big visual is a preset over public composable parts switchable via `parts: [...]` / `show*`, with zero hard-coded topic text, units, or raw hex (all names/units/labels via options). See `DESIGN.md §7` for exact W5 size/margin proportions.

- **Riso (`Ink.riso` / `RisoPens`):** `VARIANTS.brush.bold` / `.dry` are retired (fall back to `sketch` / `soft`). Exports: `draw`, `plateShadow`, `plotFill`, `plotGround`, `blobPts`, `cell`, `pip`, `crayon`, `crayonDark`, `dotPatch`, `rrectPts`, `GLOW_RUNGS`, `GLOW_REACH`, `GLOW_HYBRID`, `GLOW_REACH_OF`, `glowReach`, `glowRungs`, `litInk`, `glowLadder`, `focusMark`, `textBacking` (V6 fallback emits partial-height wax band, zero rounded pill), `tagBody`, `barBody`, `tableRules`, `waxBandPts`, `waxBand`, `taperLine`, `focusHeroTxt`, `heroTxt`, `fitHero`, `bandContrast`, `wcagContrast`, `textWidth`, `pencilizeHandText`, `paintPastelBg`, `figWeight`, `spreadTicks`, `placeLabel`, `splitPolylineByDash`.
- **`Ink.micro.*` (inside `S.g({ reg: true })`; call `Ink.micro.beginFrame(S)` before placing labels/leaders):** `cell(S, box, val, {maxAbs, posC, negC, active, dec, sign, fmt})`, `knockout`, `label(..., {prefer, within, clear, fixed})`, `leader(S, target, labelPos, {route, within, minLen, gap, knockout})`, `marker(S, box, {kind:'box'|'underline'|'focus'|'highlight'|'tick'})`, `dimLine(S, x1, y1, x2, y2, {label, inline, witness, noCut})`, `scaleBar(S, x, y, lenPx, label|{value, unit}, {segments, backdrop})`, `bluntArrow(S, pts, {c, w, bar, dash})`, `dataPoint`, `axisPro`, `brace`, `pips`, `loupe`, `vector`, `quiver`, `fixedPoint`, `checkOverlaps`, `w(S, tier, scale)`.
- **Tiles & details:** `Ink.tile('table')` (`hl: 'plate'|'band'|'ledger'`), `Ink.detail.receptor(S, box, {dock, active, burst, roles})`, `synapse(S, box, {release, roles})`, `tokens(S, box, {names, dims, values, focused, live, layout:'auto'|'columns'|'rows', showValues, stripW})`, `attention(S, box, {words, query, weights, showSum, prompt, top})`.
- **FX (`Ink.fx`):** `qMark(S, cx, cy, r, {style:'cloud'|'coin'|'neon', pips, c, a, live})`, `ponder`, `bluntArrow`, `travel` (`padFrom`/`padTo`, `carry`), `dualSync` (`gauges`, `value`, `carry` -> `{fillFrac}`), `basisShear` (`shape:'F'|'house'|'unit'`, `showDetTag`), `gridWarp` (`U` = 0.27x short side, 2x2 matrix lerp), `pulse`, `dock`, `lens`, `sweep`, `condCrop`, `residualSquare`, `link`, `pulseCascade`. All use `reg: true`, no hex, no `Math.random`.
- **Motion & Cues (`Ink.motion`, `Ink.cue`):** `Ink.motion.spring(t, {damp:6, freq:1.25})` / `E.spring`; `Ink.cue` supports `glow`, `spotlight` (`0.45` dim), `annotate`, `travel` (default `dur:1.4`), `mark`, `drawStrike` / `cross` (auto `data-role="strike"`), `cameraForBox`, `camera`, `lerpCamera`, `withCamera` (sets `S._cameraScale`, `sMaxFit`, `clampCameraCenter`, `detail`/`tail <= 1.65×`), `focusDimFor(dark)` (`0.38` / `0.42`).
- **Lesson helpers:** `Ink.lessonCutFrame(S, box, {name, index, total, c, a, seed, k})` -> inner box; `QDRAW.bubble`, `QDRAW.pause`; `CALCDRAW.curve`.
- **Forms & layout:** `matrix` (`rows`/`cols`: role string, `[names]`, or `{role, names}`; opt-in `data.readout: 'det'`), `flow` (`steps[i].via <= 14 chars`), `blocks` (`op` discs, `bars` `style:'auto'|'rows'|'whole'`), `plot`, `dist`, `table`, `tree`, `scale`, `vectors`, `whole`, `equation`. `form.soloW` sets `fig.ctx.soloW` for `Ink.slots('solo', ctx)` (and `Ink.partBoxes` / tours); responsive sub-windows use `Ink.boxScale`, `Ink.boxMetrics`, `Ink.fitBox`, `Ink.layoutBoxes`, `spec.fit`.
- **Comps (`Ink.comp.render(S, id, box, {size, state})`, 10 flagships, S/M/L LOD, `o.focus` uses symmetric glow):**
  `attentionScores` (`parts:['raw','scaled','weights']`, `columnLabels`, `ops`, `showFormula`), `attentionMap` (`parts:['plane','blend']`, `keyLabels`, `valueLabels`, `outLabel`, `planeLabel`, `showProjections`), `attentionGeometry` (preset composing `attentionMap` + `attentionScores`; load both first; `parts:['plane','scores','blend']`), `convWindow` (`parts`, `showProducts`, `labels`, `image`, `kernel`, `convWindowLayout`), `tissueSpecimen` (`parts`, `niche`, `unit`, `scaleUm`, `stain`, `labels`, state `histo`), `phasePortrait` (`parts`, `mode:'fhn'|'toggle'`, `labels`), `toggleSwitch` (`parts:['circuit','bifurcation','phaseInset']`, `genes`, `proteins`, `inducerLabel`, `driverSym`), `bayesPopulation` (`layout:'auto'|'flow'|'mosaic'`, `crop`, label opts, `parts`), `rocLinked` (`parts:['dist','roc']`, `labels`), `basisWarp` (`mode:'warp'|'projection'`).

## Video runtime & Class Shell

- **Storyboard (`engine/video-stage.js` -> `Ink.video`, preserving `Ink.stage`):**
  - `Ink.video.register(episode, assets, cues, opts)` compiles `episode.json` + `assets.js` + `cues.json` (or `124 WPM` `draftBeatTiming`) into an `Ink.scene` defaulting `pen: '4b'` (opt-out `episode.pen: 'felt'`) with 6-layer z-order (`base`, `glow`, `content`, `veil`, `over`, `reject`), sequential `retire` / `replace` / `solo` / `dockChip` ops (`drawDockChipDefault` falls back to `{fill:'crayon', wash:true, fc:'paper2', c:'ink', pen:'4b'}`), active cinematography `cutaway` / `contrast` / `split` / `zoom` (`evalPartVisibility`, `evalCameraAt`), clause-synced `subCues`, and `window.__ink.holds` / `keyframes`.
  - `Ink.video.createClassAdapter(episode, assets, cues, toy, opts)` binds `Ink.video` frames, `toy.compute(knobs)`, `setActiveClause`, and `getActiveAnchorBox` to `InkClassShell`.
- **L3+ `InkClassShell` (`engine/class-shell.*`, `InkClassShell.mount({...})`):** 9-section `l3` config (`answer`, `refreshers`, `moves`, `worked`, `breaks`+`errata`, `doNotConfuse`, `examAngles`, `ruleSentence`, `symbolLedger`, `readNext`+`provenance`+`sources`), pinned left figure + boxless 3-column sliders + `Back/dots/Next`, 19 px reading column with 20 px 70/30 drag divider, `layout` variants (`standard|compact|spacious|callout|comparison|solo-hero`), `audioClips` per-move Listen + `.mk` clause highlight, strict `16:9` aspect preservation, mobile `⤢ Expand figure` (`>= 820 CSS px`), `formulaStep`, think-stop `?` masking.
- **Bundling (`cli/bundle.mjs`):** Preserves `LOCKED_LOOK_FONTS` and exports separate `VIDEO_FONT_FAMILIES` and `CLASS_FONT_FAMILIES` alongside `engine/type.css`.
