# Inkpress source engine: anatomy and build proof

Root of everything below: the source engine (`reference/source-engine/`, call it E). All paths are relative to E unless they start with `reference/`. VERSION file says 2.0.0; SNAPSHOT_SHA says 7237ab3. No engine file was edited. Line numbers were read this session.

## 1. Pipeline, hop by hop

Flow in one line: recipe or spec JSON -> `bin/ink` -> `cli/main.mjs` -> `cli/build.mjs runBuild` -> `<id>.fig.js` written to a run folder -> headless Chrome opens `fig.html?scene=..&dir=..&look=..&pal=..` -> `Ink.story` -> `Ink.scene` -> `Ink.mount` -> `seek(t)` -> lint probe -> `Page.captureScreenshot` -> PNG.

Hop by hop:

1. Spec input. A recipe id (`recipes/<id>.json`, 32 files) or a spec file (`examples/*.json`). A recipe holds `id, op, in, use, pattern, form, variant, data, params, question, answer, topic, look, pal, seed, vary, motion` (seen in `recipes/pca-axis.json`). `loadSpecInput` (`cli/kit.mjs:424`) reads it; a `.js` argument is treated as a raw scene file instead.
2. Entry. `bin/ink` imports `runCli` (`cli/main.mjs:115`). `parseArgs` is at `cli/main.mjs:23`. Crashes go to `<stateDir>/crash.log`.
3. Kit in Node. `runBuild` (`cli/build.mjs:344`) calls `loadKit` (`cli/kit.mjs:269`). It runs `engine/tokens.js`, `riso.js`, `story.js`, `tour.js`, `kit.index.js`, every `forms/*.js` and `patterns/*.js`, tiles, micro/cue/comp/fx and comps inside a Node `vm` context. This is only for schema, defaults and the recipe registry. Nothing is drawn here.
4. Defaults. `applyDefaults` (`cli/kit.mjs:558`) fills `look`, `pal`, `motion` in this order: CLI flag, spec value, recipe value, `~/.inkpress/profile.json` (path overridable with `INKPRESS_PROFILE`). Mode defaults to `standard`.
5. Fig script. `writeFigScript` (`cli/kit.mjs:585`) writes `<runDir>/<id>.fig.js`. Its body is one line: `Ink.story(<spec JSON>, {comp, target})`. `runDir` is `<stateDir>/run/r<pid><time>/` (`cli/build.mjs:733`).
6. Page URL. `cli/build.mjs:933-941` builds `file://E/fig.html` with query params `scene, dir (file:// URL of runDir), look, pal, comp (static for still/slide), target, ui=0, t=0`. For still format `comp=static`.
7. Browser. `withBrowser` (`tools/chrome.mjs:545`) launches headless Chrome (`launchChrome`, `tools/chrome.mjs:407`) and drives it over CDP (DevTools protocol on a websocket). `browser.page(url)` sets a 1920x1080 viewport, navigates, and waits for `window.__ink.ready` (`tools/chrome.mjs:637-690`).
8. In-page boot. `fig.html` loads fonts.css, katex, type.css, then scripts in this order: katex, tokens.js, riso.js, ink.js, looks.js, parts, stickers, tiles, details, micro, cue, comp, fx, comps, story, tour, kit.index.js (`fig.html:23-60`). `kit.index.js` lists forms and patterns, which `fig.html` adds with `document.write`. Then it writes a script tag for `<dir><id>.fig.js`. The bottom script (`fig.html:77+`) resolves `Ink.look(look)` and `Ink.palette(pal)` and calls `Ink.mount(#stage-root, {scene, look, pal, t, ui})`.
9. Spec to scene. `Ink.story` (`engine/story.js:678`) calls `Ink.resolve` (`story.js:186`: validate spec, compute `data` and `params` through the form's `compute`, resolve layout slots via `Ink.slots` `story.js:353`). It then calls the pattern's `build(fig)` (e.g. `patterns/compare-two.js:23`), which returns `{dur, layout, title, draw(S,t)}`. Finally `Ink.scene({...})` (`engine/ink.js:66`) registers the scene. The pattern's `draw` calls `form.draw(S, box, fig, state)` for each slot box.
10. Draw. `Ink.mount` (`engine/ink.js:8662`) makes the layers (section 2) and `seek(t)` (`ink.js:9505`) runs `scene.draw(S, t)`. Every `S.*` call pushes an item; `flushToSvg` turns the items into SVG strings; math and text islands go into an HTML layer.
11. Lint, then shot. `runLint` (`tools/lint.mjs:6000`) calls `page.probe(t)` (which is `Ink.probe`, `ink.js:11077`) and runs `evaluate` (`lint.mjs:3962`). A lint failure makes the build fail with no PNG (`cli/build.mjs:957-960`). Then `page.seek(finalT)` and `page.png()` (`chrome.mjs:712`, `Page.captureScreenshot`, `fromSurface:true`) and the bytes are written to the `--out` path and to `<stateDir>/cache/<key>.png` (`build.mjs:963-975`).
12. Other formats. `--format html` calls `buildHtmlBundle` (`cli/bundle.mjs`), which inlines fonts as base64 `data:` URIs (`bundle.mjs:26`) and the KaTeX css/js into one HTML file. `video` encodes frames with ffmpeg (not used here). `page` and `slide` also exist.

## 2. Render tech

Mixed: canvas for the background, SVG for everything drawn, HTML/DOM for math and some text, plus a CSS clip. One fixed stage 1920x1080 (`STAGE_W/H` at `ink.js:29-30`), scaled to the window by a CSS transform (`fitStage`, `ink.js:8774`).

Layers inside `.ink-stage`, bottom to top (`ink.js:8697-8747`):
- `canvas.ink-layer-bg`: paper, tooth, pastel wash. Painted by `paintBackground` (`ink.js:8812`) which calls `lookObj.bg(ctx, pal, rnd, opts)`. Cached in `paperBgCache` for plate (`ink.js:8819-8845`).
- `svg.ink-layer-orn`: the look's frame/ornament. `rebuildStatic` (`ink.js:9008`) calls `lookObj.ornament(S)` at `ink.js:9022` and puts the result in the svg.
- `div.ink-layer-content` holding up to two panes (`makePane`, `ink.js:8720`), each with `svg.ink-layer-fg` (shapes, crayon fills, SVG `<text>` for labels/numbers) and `div.ink-layer-math` (KaTeX HTML for `S.math` and Greek/math "islands").
- Optional UI scrub bar (`ui=1` only).

Where each thing happens:
- Background: `plate.bg` (`engine/looks.js:339`) -> `Ink.riso.paintPastelBg` (`engine/riso.js:1463`, paper + tooth + pastel layer at `pi=0.42`). `poster.bg` (`looks.js:414`) -> `paintPaperAndGrain` (`looks.js:67`) plus one halftone disc.
- Frame: `plate.ornament` (`looks.js:350-382`): outer rect inset 36 px (w 6.5), inner rect inset 50 px, 4 corner double-hatch ticks, 2 registration targets at (18,22) and (18,1058). `poster.ornament` is empty (`looks.js:454`). The plate also clips content with `inset(56px ... round 6px)` when a scene asks (`ink.js:9509`; the constant `PLATE_CLIP_PATH` is at `ink.js:8664`).
- Textures/filters: crayon SVG filters `#crayon-c1-0` and `#crayon-c1-sm` (feTurbulence + displacement + alpha holes) are injected by `ensureCrayonFilter` (`ink.js:2576-2619`). Pen strokes (wobbled, multi-pass) come from `Ink.riso` (`riso.js`): `VARIANTS` at `riso.js:236`, `draw` at `riso.js:345`, `crayon` fill at `riso.js:645`, `plateShadow` `riso.js:364`. Shape wobble is `wobblePoints` (`ink.js:439`, applied around `ink.js:2950-3090`). Halftone/screen dot helpers: `paintHalftoneGrid` `looks.js:101`.
- Fonts: files in `engine/vendor/fonts/*.woff2` (8 files) declared in `engine/vendor/fonts.css` (`@font-face`, relative `url('fonts/..')`). `fig.html` links it (`fig.html:10`). Locked-look families: Big Shoulders Display 900, Shantell Sans 600, Space Grotesk 600, Space Mono 700. The others (Bricolage, Fraunces, Inter Tight, JetBrains Mono 600) are for parked looks and the tabular font. KaTeX fonts are in `engine/vendor/katex/fonts`. Which font a label uses comes from `look.fonts[fontKey]` (`ink.js:3237-3239`). `Ink.mount` waits for `document.fonts.ready` and preloads KaTeX_Math italics before `ready` resolves (`ink.js:10982-10999`).
- Math skin: `engine/type.css` (260 lines) restyles KaTeX; hard-codes `--ink-warm: #2B1A4F` for Rose and `#F5EAD3` for Night (`type.css:8,15`).

## 3. Look layer seam

What the code calls things:
- Palette = a plain object of colour tokens. Source of truth `engine/tokens.json` (`palettes.rose`, `palettes.night`). `engine/tokens.js` is generated from it by `node tools/index.mjs` (header says "Do not edit"; the script only reads `tokens.json` and writes `tokens.js` and `kit.index.js`, no installs). `looks.js:13-56` keeps a fallback copy and overwrites it from `Ink.tokens` when present (`looks.js:54-56`). Required keys seen: `id, kind, dark, paper, paper2, ink, mathInk, mute, c1..c4, cat1..cat4`. Rose: paper #F4ECDD, ink #2B1A4F, c1 #6A4BA8, c2 #FF5FA2, c3 #C9A0FF, c4 #D9C2FF. Night: paper #15122B, ink #F5EAD3, c1 #6880F1, c2 #4CC9F0, c3 #F8348D, c4 #B95AF7. Register another one at runtime with `Ink.palette({id,...})` (`looks.js:488`).
- Look = an object in `LOOKS` (`looks.js:302`). Fields on `plate`/`poster`: `id, defaultPalettes, fonts{display,label,labelVideo,tabular,num,hand,mono + *Weight + *Tracking + *PreserveCase}, caps, capsLabel, capsDisplay, safeMargin, usesInkBox, screen{pitch,angle}, pastel, calmBand, bg(ctx,pal,rnd,opts), ornament(S), title(S,text,opts), num, tag`. `Ink.look({id, fonts, bg, ...})` registers one (`looks.js:494`; it throws unless `id` and `bg` exist).
- Tokens beyond palettes: `type` size bands and floor 34, `targets`, `limits` for lint, `motion` timings, `safe{margin:70, plate:110}` in `tokens.json`.

What a look controls (all seen in code): page background (canvas); static frame/ornament; font families, weights, tracking and upper-casing of labels (`ink.js:4230`, `4617`); optional `title`, `num`, `tag` builders (`ink.js:4380`, `4609`; both null in both locked looks); dot-screen pitch/angle for stickers and discs (`ink.js:2626`, `5444`).

What a look does not control: pen style, stroke width tiers, wobble, fill style, crayon texture, focus/dim colours, shadows, motion. Those live in `ink.js` and `riso.js`.

Can a new look be added without touching forms? Yes for the page, frame and fonts. Call `Ink.look({id:'x', defaultPalettes:['rose'], fonts:{...}, bg(){...}, ornament(S){...}})` after `looks.js` loads; `fig.html` then accepts `?look=x`. Forms check `ctx.look === 'plate'` only to pick `safe.plate` (110) vs `safe.margin` (70): `forms/matrix.js:428`, `forms/whole.js:45`, `forms/tree.js:110`, `forms/plot.js:362`, `forms/table.js:209`, `patterns/compare-two.js:51`, `patterns/one-driver.js:56`, `patterns/break-it.js:94`, `engine/story.js:355`, plus `ink.js:9987`. A new id gets the 70 px margin. Caveat: `ink build` knows looks only from `--look` text and `fig.html`; `loadKit` loads `looks.js` only when `includeLooks` is set, and `looks.js` is a fixed script tag in `fig.html:27`, so a new look must be registered by a new script tag in a copy of `fig.html` (or by editing `looks.js`). I did not test registering a look.

Verdict: swapping background, frame, fonts and palette colours is easy and needs zero form edits. Changing how lines and fills feel is hard. Reasons seen:
- Pen and fill are global. `defaultPen='4b'` (`ink.js:2732`) maps to riso `sketch/soft`; default fill is crayon. Every `S.line/rect/circle/poly/path/brace/wedge` goes through `buildStrokeAndFill` (`ink.js:2917`), which calls `Ink.riso.draw`. To change it you edit `riso.js` (1899 lines) or pass `pen:'felt'` / `S.g({pen})` per call.
- Stroke widths: tiers are hard-coded in `strokeWidthPx` (`ink.js:558-562`): default/`mark` 6, `guide` 3, `hero` 9, else the number. Forms also pass numeric `w:` in 56 places (counted by grep: blocks 18, flow 9, plot 5, table 5, whole 5, matrix 4, dist 3, equation/scale/tree/vectors 1 each).
- Wobble: default amplitude 1.4 (`ink.js:2950`); forms pass explicit `wobble:` numbers in 22 places. In `reg:true` groups wobble is forced to 0 (`ink.js:3029-3039` flags `wobble-in-reg`). Forms use no `reg:true` calls themselves (grep count 0 in forms/); tiles and micro do.
- Colour roles are token names (`ink mute paper c1..c4 cat1..cat4 deep rubber`); forms use only tokens. Raw hex is banned (`ink.js:218` throws "raw colours banned") except 4 hex literals in `forms/scale.js`. That makes palette swaps safe. But Rose-specific behaviour keys on the palette id: any id equal to or starting with `rose` gets the Rose focus spec (`ink.js:205`, `1187`, `5911`; `riso.js:930-932`; `lint.mjs:2208`, `2267`, `2580`). Non-rose light palettes skip those branches. Dark behaviour keys on `pal.dark` (`riso.js:3`).
- Hard-coded fonts outside the look: `riso.js` hero number family `'Big Shoulders Display'` at lines 803, 999, 1042, 1046, 1049, 1092, 1093; pencil hand text `Shantell Sans` at `riso.js:1096`, `1212`; `fx.js:1025`; base css `ink.js:2524` and fallbacks `ink.js:9104`, `9254` use Space Mono; hex colours in `riso.js` (21 hits) and `ink.js` (24 hits), mostly `ROSE_FOCUS` (`riso.js:953`) and `ROSE_FOCUS_FALLBACK` (`ink.js:151`).
- Lint is tuned to the current look: text floor 34 px, word cap 12, `rosePensOnly`, `labelContainer`, `textBackdrop` ("nothing behind text"), crayon filter allow-list (section 6). A different look has to pass these to build through `ink build`.
- Text rules in `S.label` are enforced at call time: size under 34 throws (`ink.js:3235`).

## 4. Pens API (stage object S)

Source: `ENGINE.md` "S: the drawing API" plus the method list in `ink.js` (object `S` starts at `ink.js:3470`). Scene function: `Ink.scene({id, dur, seed, layout, title, heroBox, pen, draw(S,t)})`.

Time and random:
- `S.tw(t,a,b,ease)` 0..1 ramp; `S.mix`, `S.clamp`, `S.pulse(t,a,b)` 0-1-0; `S.enter(t,t0,dur)`; `S.key(t,[[t0,v0],..])` keyframes; `S.rnd(key)` seeded random (`ink.js:3477`).
- Easings: `lin io out in back`.

Style object `st` (all optional): `c` colour token, `fill` (`null crayon solid shade tone1..4 dots1..4 hatch`), `fc` fill colour, `w` (`hair fine guide mark hero` or px), `pen` (`4b sketch hb crayon colour felt none`), `wash`, `edge`, `mis`, `a` alpha, `draw` 0..1 progress, `dash`, `live`, `off` (shadow), `reg`, `id`, `wobble`.

Shapes:
- `S.line(x1,y1,x2,y2,st)` straight stroke (`ink.js:3664`); `S.arrow` line with head (`head:'fill'`); `S.path(pts|d,st)` open/closed polyline or SVG path; `S.poly(pts,st)`; `S.circle(cx,cy,r,st)`; `S.ring` dashed felt ring; `S.rect(x,y,w,h,st)` with `r` corner; `S.wedge(cx,cy,r,a0,a1,st)`; `S.arc`; `S.dot(x,y,r,st)`; `S.wave(x1,y1,x2,y2,{amp,len,phase,packet})`; `S.brace(x1,x2,y,st)` returns the tip point.
- Groups: `S.g({x,y,scale,rot,a,live,dim,pen,reg,wobble}, fn)` transform and defaults for children; `S.dim(flag, fn)`; `S.hero(fn)`; `S.clip(box, fn)`.

Text:
- `S.label(x,y,str,{size,c,anchor,font,preserveCase,...})` prose label, returns `{x,y,w,h}`. Font keys `label labelVideo tabular display num hand`. Greek/math inside is split into KaTeX islands.
- `S.text` shorthand of label (`ink.js:4361`); `S.num(x,y,value,{dec,unit,sign,size,c,...})` big hero number with wax band; `S.focusNum`; `S.val(id,x,y,opts)` draws a number computed by the form (lint checks every shown number was drawn with it); `S.tag(x,y,str,{c,size,underline,leader})` coloured name with underline or leader; `S.tagBody(box,opts)` thin accent bar; `S.math(x,y,latex,{size,c,focus,...})` KaTeX; `S.note(x,y,str,{c,size,to})` hand note with arrow.

Data and objects:
- `S.axes({x,y,w,h,xr,yr,xt,yt,xl,yl,tickSize})` returns `{px,py,curve,area,dot}`; `S.plotBox(x,y,w,h)` invisible layout/lint region; `S.bar(x,y,w,h,frac|segs,opts)`; `S.table({x,y,colW,rowH,rows,cols,...})` returns `{box,cellBox}`; `S.crayon(pts,opts)` crayon-filled polygon; `S.pip(x,y,r,opts)` small riso cell; `S.cell(pts,opts)`.
- `S.sticker(name,x,y,size,opts)` (4 sticker names); `S.part(name,x,y,size,params)` 18 named props in `cards/index.md` (`medallion lamp photon atom dial gauge cuvette wheel ladder rubberBand spring seesaw balance fence gate jar tokenCards peopleGrid`); ENGINE.md says 15 props, so the two lists differ.
- Focus and lint helpers: `S.focus`, `S.focusGlow`, `S.rejectMark`, `S.issue(what,fix)`, `S.transition`, `S.withNums(computed, fn)`.
- Add-on kits (not on S itself): `Ink.micro.*` (`engine/micro.js`, 2192 lines: cell, label, leader, marker, dimLine, scaleBar, vector, quiver...), `Ink.fx.*` (`fx.js`), `Ink.cue`, `Ink.motion`, `Ink.comp.render(S,id,box,opts)` (10 composite comps), `Ink.detail.*`, `Ink.tile(...)`.

## 5. Forms: data shape and variants

A form is `Ink.form(name, {ops, inputs, use, variants, schema, params, example, compute, draw(S,box,fig,state)})` (`forms/plot.js:314`). Eleven files in `forms/`. Examples below are copied in shape from `examples/*.json` and recipes (spec level: `{"form":..,"variant":..,"data":{..},"params":{..}}`).

- `plot` (388 lines). Variants `scatter line bar projections`. scatter: `data:{points:[[1,2.1],..],xl,yl}`. line: `data:{x:[..],series:[{name,y:[..]}],xl,yl}` (up to 3 lines). bar: `data:{bars:[{name,value}]}` (up to 8). projections: `data:{points:[[x,y],..]}`, `params:{angle:-90..90}`.
- `dist` (304). Variants `dots hist curve`. dots: `data:{values:[..],b:[..]}` (b optional second group). hist: `data:{values:[..]}`, `params:{bins:8}`. curve: `data:{}`, `params:{mean,sd,cut}`.
- `whole` (322). Variants `bar grid`. `data:{parts:[{name,value}]}`; grid also `focus:"ice"`.
- `table` (330). Variants `typed lookup calc`. `data:{cols:[{name,type:text|category|number|bool|series}],rows:[[..]]}`; lookup `params:{row,col}`; calc adds `data.calc`.
- `matrix` (777). Variants `grid multiply heat`. grid and heat: `data:{a:[[..],..]}`; grid `params:{row,col}`; multiply: `data:{a,b}`. Optional `data.readout:'det'`.
- `vectors` (253). Variants `plane add project transform`. `data:{vectors:[{name,v:[x,y]}]}`; transform adds `data.m:[[..],[..]]` and `params:{k}`.
- `tree` (335). Variants `topdown dendrogram`. topdown: `data:{root:{name,children:[{name,p,children}]},path}`. dendrogram: `data:{leaves:[..],merges:[[i,j,height],..]}`, `params:{cut}`.
- `flow` (996). Variants `row snake cycle`. `data:{steps:[{name, value?, tile?:{kind:'table|cell|helix|...'}, part?:'gauge', via?:<=14 chars}]}`; recipe `central-dogma` also has `data.subject:{dna:"ATGGCCTGG"}`.
- `scale` (401). Variant `line`. `data:{min,max,marks:[{name,value}],thresholds:[{name,value}],sym}`, `params:{value}`.
- `equation` (382). Variant `terms`. `data:{terms:[{sym,value,name}],op:'product|sum|power|ratio',result:{sym}}`.
- `blocks` (1465, the biggest form). No variants. `data:{scene:'cells',blocks:[{kind:'image|unet|map|field|mask..',name},[parallel pair..],..]}`; `bars` and `op` discs also exist (ENGINE.md).
- Patterns that wrap a form into a timed or static figure (`patterns/`, 6 files): `build-up`, `compare-two` (needs spec `b:{params}`), `follow-one`, `one-driver` (needs `driver:{param,from,to}`), `worked-calc`, `break-it`. A `tour` spec chains up to 4 stops.

Recipes used in the build proof: `pca-axis` = `plot/projections` in `compare-two`; `softmax-share` = `whole/bar` in `build-up`; `central-dogma` = `flow/row` in `follow-one`; `normal-tail` = `dist/curve` in `one-driver`.

## 6. Stage size and text rules enforced by lint (`tools/lint.mjs`)

Limits come from `DEFAULT_LIMITS` (`lint.mjs:10`) overlaid with `tokens.json` (`resolveConfig`, `lint.mjs:185`).
1. Stage 1920x1080; safe margin 70 px (`tokens.safe.margin`); anything outside the margin counts as `outOfSafe` and must be 0 (`lint.mjs:4246`). The plate look uses 110.
2. `minFont`: no text under 34 px (floor is `max(34, ceil(15 / targetScale))`, from `resolveConfig`; computed from `tokens.json` this session: 34 for slide, still, video, html, page; 40 for column). Also `S.label` throws under 34 (`ink.js:3235`).
3. `maxWords`: at most 12 words on stage at once (labels plus math words; structural role labels exempt).
4. `textOverlap` must be 0; also `textOnLine` (a line through a label), `labelFloat`, `nameGap` (two labels on a row need a gap of at least 1x the font size).
5. Hero number: centre inside x 0.40-0.60 and y 0.36-0.64 of the stage, min width 0.5 of stage.
6. Contrast: `restingContrast` needs WCAG 3.5 (3.0 for text of 36 px or more); `paletteCollision` needs a CIEDE2000 distance of at least 18 between key colour pairs (`ink/paper`, `mathInk/paper`, `c1/c2`, `c2/c3`).
7. Nothing behind text: `boxedText`, `labelContainer` (no capsules or pills around labels), `textBackdrop`, `wireframeTextBoxes` all 0; wax band under a number at most 0.8 of the text height.
8. Math: no raw Greek letters outside KaTeX (`greekOutsideKatex`, `greekFallback` 0); no raw TeX shown (`rawLatexInText`); inline slash fractions are rejected (use stacked fractions).
9. Colour: `rawColour` 0 (tokens only); filters allow-list only `#crayon-c1-0`, `#crayon-c1-sm` and the Rose blur filters (`checkLightPaletteFilters`).
10. Canvas use: drawn content must fill at least 42 percent of the area (warn under 55 percent) with top/bottom/side empty bands at most 22/24/22 percent. Also `consoleErrors` 0, motion and liveness checks, and Night rules (fill strength, no shimmer, no breathe). Lint also enforces at most 6 pictured parts through the catalog budget check (`ink catalog --budget-check`), per `plugin/SKILL.md`.

## 7. Size facts (from `wc -l`)

- `engine/ink.js` 11081 lines; `engine/riso.js` 1899; `engine/looks.js` 508; `engine/tokens.json` 74; `engine/tokens.js` 140 (generated); `engine/type.css` 260.
- `tools/lint.mjs` 6246; `tools/chrome.mjs` 748; `cli/build.mjs` 1131; `cli/kit.mjs` 787; `cli/bundle.mjs` 882; `fig.html` 142.
- Other engine files: `video-stage.js` 5535, `fx.js` 3152, `lesson.js` 3171, `micro.js` 2192, `cue.js` 1523, `tiles-bio.js` 1925, `tiles-core.js` 1206, `detail-net.js` 1380, `detail-tissue.js` 1250, `parts.js` 1092, `comp.js` 880, `story.js` 705, `tour.js` 919.
- Forms by size: `blocks.js` 1465, `flow.js` 996, `matrix.js` 777, `plot.js` 388, `equation.js` 382, `scale.js` 401, `tree.js` 335, `table.js` 330, `whole.js` 322, `dist.js` 304, `vectors.js` 253. Total of those 11: 5953 lines.
- Docs: `ENGINE.md` 119, `DESIGN.md` 176, `plugin/SKILL.md` 61. Counts: 32 recipes, 27 example specs plus subfolders, 20 files in `cards/`, 8 font files.

## 8. Build proof

Environment: Linux 6.8, Node v24.22.3, Chrome at `/usr/bin/google-chrome` (symlink to `/etc/alternatives/google-chrome`), env `INKPRESS_CHROME` and `CHROME_PATH` both `/usr/bin/google-chrome`, uid 1001, `/proc/sys/kernel/apparmor_restrict_unprivileged_userns` = 1.

Result: all 6 builds worked on the first attempt. 0 fix attempts used. No error text appeared.

Setup used (state and library in fresh scratch dirs; profile also redirected so nothing is read from or written to home):
```
cd /home/tusharsingh/.t3/worktrees/inkpress/t3-4b8cd8fb-1cbfa1742480a263/reference/source-engine
SP=/tmp/claude-1001/-home-tusharsingh--t3-worktrees-inkpress-t3-4b8cd8fb-1cbfa1742480a263/6f9cf43e-5aac-4a94-813f-c9968d6690fd/scratchpad
mkdir -p $SP/ink-state/state $SP/ink-state/lib $SP/ink-state/profile
export INKPRESS_STATE_DIR=$SP/ink-state/state INKPRESS_LIBRARY=$SP/ink-state/lib INKPRESS_PROFILE=$SP/ink-state/profile/profile.json
B=/home/tusharsingh/.t3/worktrees/inkpress/t3-4b8cd8fb-1cbfa1742480a263/reference/baseline
node bin/ink build pca-axis --format still --look plate --pal rose --out $B/pca-axis.plate-rose.png
```
The same command with other recipe ids and `--look/--pal` produced the rest. I checked that `~/.inkpress/state/cache.json` kept its old timestamp (2026-11-27), so the home state dir was not touched.

Outputs (all PNG 1920 x 1080, 8-bit RGB), in `reference/baseline/`:

| file | recipe | look / pal | CLI-reported time | wall time |
|---|---|---|---|---|
| `pca-axis.plate-rose.png` | pca-axis | plate / rose | 7.5 s | 11.85 s (first run, cold) |
| `softmax-share.plate-rose.png` | softmax-share | plate / rose | 5.3 s | 6.33 s |
| `central-dogma.plate-rose.png` | central-dogma | plate / rose | 6.4 s | 7.28 s |
| `normal-tail.plate-rose.png` | normal-tail | plate / rose | 7.8 s | 8.97 s |
| `pca-axis.plate-night.png` | pca-axis | plate / night | 6.9 s | 7.97 s |
| `pca-axis.poster-rose.png` | pca-axis | poster / rose | 4.2 s | 5.28 s |

CLI output per build is one line, e.g. `OK   pca-axis still <path> | hero ok | numbers 5/5 | 7.5 s`. I opened `pca-axis.plate-rose`, `pca-axis.poster-rose`, `pca-axis.plate-night` and `central-dogma.plate-rose` and saw: cream textured paper with a purple hand-drawn double frame, corner ticks and two registration marks (plate); flat paper with an edge halftone disc and no frame (poster); dark navy chalk look with cream frame (night). The other two PNGs I did not open.

Chrome flags the repo actually uses (`tools/chrome.mjs:411-427`): `--headless=new`, plus on Linux `--disable-dev-shm-usage` and `--no-sandbox` when `apparmor_restrict_unprivileged_userns` is 1 or uid is 0 (`chromeSandboxArgs`, `chrome.mjs:29-43`), `--disable-gpu` (Linux), `--user-data-dir=<tmp>`, `--window-size=1920,1080`, `--hide-scrollbars`, `--force-device-scale-factor=1`, `--mute-audio`, `--allow-file-access-from-files`, `--run-all-compositor-stages-before-draw`, `--disable-background-timer-throttling`, `--disable-backgrounding-occluded-windows`, `--disable-renderer-backgrounding`, `--remote-debugging-port=0`. The page viewport is then forced with `Emulation.setDeviceMetricsOverride` 1920x1080 scale 1 (`chrome.mjs:637`). A lock dir `/tmp/inkpress-chrome-locks` is used to cap concurrent browsers (`chrome.mjs:116`). Chrome profile dirs are `/tmp/inkpress-chrome-*`: 2 new ones remained after my runs and 624 exist in total (most from earlier sessions, not mine); I did not delete any.

Side effects to know: lint runs before the shot, so a new look that breaks a rule fails the build with no PNG. The build also needs `node:sqlite` (Node 24 has it).

## 9. Minimal recipe: your own standalone 1920x1080 HTML to PNG

Works and was tested. Command (one line):
```
/usr/bin/google-chrome --headless=new --disable-dev-shm-usage --no-sandbox --disable-gpu --user-data-dir=/path/to/fresh/profile-dir --window-size=1920,1080 --hide-scrollbars --force-device-scale-factor=1 --mute-audio --allow-file-access-from-files --run-all-compositor-stages-before-draw --virtual-time-budget=3000 --screenshot=/abs/out.png file:///abs/page.html
```
Tests (files in `/tmp/claude-1001/-home-tusharsingh--t3-worktrees-inkpress-t3-4b8cd8fb-1cbfa1742480a263/6f9cf43e-5aac-4a94-813f-c9968d6690fd/scratchpad/hello/`):
- `hello.html` (div and inline SVG, 1920x1080 body, no fonts): the command without `--virtual-time-budget` wrote `hello.png` (19249 bytes, PNG 1920x1080) in 1.2 s wall.
- Same page without `--no-sandbox` also wrote a PNG (identical 19249 bytes). So on this VM `--no-sandbox` is not required, but the repo adds it automatically, so keep it for parity.
- `font.html` loads `engine/vendor/fonts/space-mono-700.woff2` through `@font-face` with an absolute file path and with `--virtual-time-budget=3000`: `font.png` (22125 bytes) rendered the text "font 0123" in Space Mono 700 (checked by viewing the image). Use `--allow-file-access-from-files` for file fonts and keep `--virtual-time-budget` so web fonts finish loading before the shot. Without that flag I did not test font loading.
- Chrome prints a harmless dbus line (`Failed to call method: org.freedesktop.DBus.Properties.GetAll ... UPower`); ignore it.

Page rules for a correct 1920x1080 shot: `html,body{margin:0;width:1920px;height:1080px;overflow:hidden}` and an explicit background colour on body.

Alternative that reuses the repo's own Chrome driver (also tested, 1.17 s, wrote a 1920x1080 PNG): `withBrowser` from `tools/chrome.mjs` needs the page to expose `window.__ink = {ready: <Promise>}` before it will screenshot (`chrome.mjs:656-677`), otherwise it throws `Page never exposed window.__ink within 60 s`. Script used (kept outside the engine): `scratchpad/hello/shot.mjs`:
```
import fs from 'node:fs';
import { withBrowser } from '<E>/tools/chrome.mjs';
const [,, html, out] = process.argv;
await withBrowser(async (b) => { const p = await b.page(html, { width: 1920, height: 1080 }); fs.writeFileSync(out, await p.png()); });
```
with `<script>window.__ink={ready:document.fonts.ready.then(()=>1)}</script>` in the page. Run: `node shot.mjs /abs/page.html /abs/out.png`. Use this when you want the repo's tmpdir, lock and retry handling; use the plain `--screenshot` command when you want fewer moving parts.

## Not checked

- Registering a brand new look through `Ink.look()` and building it with `ink build`: not tested (only read from code).
- Video, html, slide and page formats: not built. `--format html` output and the fonts inlined there: read, not run.
- Which lint rules a new look would trip: read, not run.
- `ENGINE.md` says 15 parts, `cards/index.md` lists 18; I did not resolve which is current.
- I did not open `softmax-share.plate-rose.png` or `normal-tail.plate-rose.png`; the CLI said `OK`, `hero ok`, numbers 3/3 and 2/2.
