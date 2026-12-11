/* RISO — Overprint, polished. The film look the owner liked most (round 1 "B · Overprint").

   Two inks on warm paper, nothing else: fluorescent pink #FF4F8B and violet-blue #3D2DA8 on Soft Cream #EFE4CC (night: cyan #5CCBF2 on Pitch Black #08080B).
   No outlines, no black. Inks multiply, so plum appears only where a pink thing and a violet thing truly share
   space. Tints are thin washes of the two inks (or halftones, when asked), never a third flat colour.

   PLATES   every pink draw goes on the pink plate (textures inkP / inkBigP / dotP), everything else on the violet
            plate (inkV / inkBigV / dotV). Separate texture names keep the plates in separate groups, so the multiply
            happens BETWEEN plates and never inside one plate (same ink over same ink prints once).
            A pale fill (tone < 1) is a wash of the ink through the plate's fine grain (washV / washP); a coarse dot or
            line screen is printed only when a call asks for it (screen: 'dot' | 'line').
   OFFSET   one misregistration everywhere: the pink plate sits MIS = [6, 5] px right and down of the violet plate
            (two-plate numerals, two-plate tiles, the mark, the registration marks).
   TYPE     numerals / cards: 'Big Shoulders Display' 900 on both plates. Words: 'Space Grotesk' 600 caps, violet
            plate only, no texture (crisp). Math: bold KaTeX, violet. Pink is never used for words (2.6:1 on paper).
   ROLES    ink soft faint paper a1 a1t a2 a3 hi mix (+ plum = mix, math)
            a1 pink · a1t violet (a1 words print violet) · a2 violet · a3 violet halftone · hi pink (the mark) ·
            mix plum (pink over violet) · faint = light violet, for hairlines of kernel helpers only

   KIT  Fable.themes.riso.look (films call it L). Same names, arguments, options and return shapes as the lab look;
        the full reference for film authors is KIT.md. Every call takes S first and returns the drawn box
        { x, y, w, h, cx, cy, r, b } unless noted. Colours are role names. An option this look does not need is
        accepted and ignored (swipe, textColor, outline, passes, rise, labelColor, smooth).
     L.G = 40, L.snap(v), L.union(box...)
     L.card(S, lines, { x=960, y=540, size, maxW=1560, color })          chapter card, centred, two plates
     L.num(S, text, x, y, { size=220, color='a2', anchor='middle', baseline='middle', maxW, on })   hero number, two plates;
                                                                          color 'a1' = pink face, dark outline; color 'paper' =
                                                                          one knock-out plate (pass on: the ink under it)
     L.label(S, text, x, y, { size=44, color='ink', anchor='middle', baseline='middle', caps=true, hand, on })
     L.tag(S, text, x, y, o)                                              short pointer word (label face, lower case, 46)
     L.eq(S, tex, x, y, { size=72, color='a2', anchor='middle', baseline='middle' })   bold KaTeX, centred on y
     L.eqRow(S, [tex...], cx, cy, { size=72, gap=size*0.1 })               -> [{ tex, box, draw(o) }], draws nothing;
                                                                          a term starting with ^ or _ hangs on the one before
     L.block(S, x, y, w, h, { color='a2', tone, screen, seed })           flat plate, or a wash when tone < 1
     L.disc(S, x, y, r=14, { color='a2', hollow, tone })
     L.line(S, x1, y1, x2, y2, { color='a2', w='data'|'thin'|'guide'|px, dash, lint })
     L.path(S, pts, { color='a2', w='data', closed, fill, stroke, lint, cap })  fill: role, true (a2) or { color, tone, screen };
                                                                          cap 'butt' = square ends (two runs that meet)
     L.axes(S, box, { x: { dom, ticks, label, fmt, at }, y: {...}, xAxis, yAxis })   -> { sx, sy, box }
                                                                          x.at 'end' (default: name right of the axis) or
                                                                          'under' (name centred below the tick numbers)
                                                                          lines, curves, axis lines, arrow shafts
                                                                          and arcs count for the textOnLine check (a
                                                                          text or formula they cross fails); lint: false
                                                                          on the call takes that stroke out
     L.gap(S, x, y1, y2, { color='a1', label, side='right', w=12, tick=40, size=48 })
     L.arrow(S, x1, y1, x2, y2, { color='a2', bend=0, w='data'|'thin'|px, head })
     L.mark(S, boxOrCircle, { color='hi', pad, tone })                    pink plate under the subject: call FIRST
     L.under(S, box, { color='a1', k=0.24 })                              plate bar under a number or word
     L.unit(S, x, y, s, { color='a2', tone })                             one unit square (top-left x, y)
     L.whole(S, x, y, size, counts, { colors=['a1','a2','a3'] })          10 x 10 cells, row by row (top-left x, y);
                                                                          box.parts[i] = { count, first, last, box }, box.cell
     L.letter(S, ch, x, y, { size=160, color, tone })                     tile centred on (x, y), size x 1.2 size
     geometry (angles in degrees, 0 = right, + = counter-clockwise on screen; points [[x, y], ...]):
     L.poly(S, pts, { color='a2', tone, seed })                           flat filled polygon, no outline
     L.cells(S, x, y, cols, rows, s, { gap=max(4, 0.12 s), color='a2', tone, fill(c, r) -> null | {color, tone} | false, seed })
                                                                          -> box + cell(c, r), cols, rows, s, gap, pitch
     L.arc(S, cx, cy, r, a0, a1, { color='ink', w='data', dash, seed })   stroked arc; circle when a1 - a0 >= 360
     L.angle(S, cx, cy, a0, a1, { r=90, color='a1', tone, right, label, size=56, gap=16, seed })   wedge or square corner
     L.dim(S, x1, y1, x2, y2, text, { side=1, off=46, size=56, color='ink', ticks=true, seed })   a length's name
     L.brace(S, x1, y1, x2, y2, { side=1, depth=28, w=8, color='ink', tone, label, size=56, gap=14, seed })   flat bracket
     L.row(S, items, cx, cy, { size=110, maxW=1680, gap, h, color, caps=false })   -> [{ text, box, draw({ color, tone, dx, dy }) }], draws nothing;
                                                                          chips shrink together until the row fits maxW
     L.axes(S, box, { x, measure: true }) = scales only, draws nothing; no y (or y: false) = a number line at box.b
     tone everywhere = ink coverage: 0.04 palest .. 0.9; 1 or left out = flat full ink (a3 alone: 0.32). A pale fill
                       is a WASH: the ink laid thin through its plate's fine grain (no dots, no shimmer on video).
                       screen: 'dot' | 'line' | { kind, pitch } on any fill = a coarse halftone instead, only when asked
     L.table(S, { cols, rows, x, y, colW, rowH, index, header, size, align, pad, seed })   -> a measured table, draws
                                                                          nothing; .draw(o), .drawHeader(o), .row(r),
                                                                          .col(c), .cell(r, c) each draw(o) with kind
                                                                          plain | key | wash | ghost | missing (see its code);
                                                                          set as a page of a book: open head, weighted
                                                                          rules, hairlines, numbers on the decimal point
     real things and the medium round them (each call has its full comment above its code, below):
     L.figure(S, name, { x, y, k, turn }, fn(P))                          one real thing in its own units; stable grain
     L.within(S, pts, fn, { smooth })                                     drawing cut to an outline
     L.shade(S, pts, { light=135, depth=0.16, color='a2', kind='flat'|'lines', tone })   the side away from the light, overprinted
     L.shine(S, pts, { light=135, kind='glint'|'rim', size, at })         light on a glossy surface: a slim sliver or a rim hairline, in paper
     L.texture(S, pts, 'grain'|'hatch'|'stipple'|'weave'|'contour'|'rays'|'scuff', { color='paper', gap, w, size, n, angle, grade, light })
                                                                          engraved marks, fine and even; grade = the light models the form
     L.along(S, pts, { pitch=40, mark='tick'|'slant'|'dash'|'dot'|fn, len, w=5, slant, side, shift, color })
     L.lens(S, { at, r=36, to, R=250, color }, fn(Z))                     a magnifier window
     L.flow(S, lines, { t, dash=0.22, every=0.9, w=6, color, base=0.22, dots, speed, via })   a medium that moves
     L.eddies(S, path, { t, n=4, r=[10, 44], life=2.4, turns, rate, spin, wander, w=5, color })
     colour 'paper' on a fill or a line = a knock-out (the paper as printed, laid over the ink)
*/
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, C = F.color;

  var PAPER = '#EFE4CC', PINK = '#FF4F8B', VIO = '#3D2DA8';
  var PLUM = C.multiply(PINK, VIO);
  var FAINT = C.mix(VIO, PAPER, 0.55);
  var MIS = [6, 5];
  var SANS = "'Space Grotesk'", COND = "'Big Shoulders Display'";
  var PINKS = [PINK.toLowerCase()];
  /* NIGHT (theme id `riso-night`): the same two plates on dark paper. Pink stays; the second ink is cyan. Light adds
     where ink used to multiply: cyan screens, pink lightens, and the overlap of the two prints pale instead of plum.
     Words on a flat plate are knocked out in the paper colour (cyan on pink cannot be read). */
  var N_PAPER = '#08080B', N_INK = '#5CCBF2', N_HI = '#7A2452';
  function scr(a, b) { var A = C.parse(a), B = C.parse(b); return C.hex([0, 1, 2].map(function (i) { return 255 - (255 - A[i]) * (255 - B[i]) / 255; })); }
  var PALS = {
    'riso': { paper: PAPER, pink: PINK, ink: VIO, plum: PLUM, mul: 'multiply', dk: 'darken', night: false },
    'riso-night': { paper: N_PAPER, pink: PINK, ink: N_INK, plum: scr(PINK, N_INK), mul: 'screen', dk: 'lighten', night: true }
  };
  function pal(S) { return PALS[S.theme.id] || PALS.riso; }

  /* ink speckle: alpha = bias - gain * noise. Fine (high freq) and calm (only the top of the noise opens holes).
     disp = edge roughness in px; kept under 1 so type edges stay clean. P = pink plate, same recipe, other seed. */
  var INK = { freq: 1.35, oct: 2, gain: 3.2, bias: 2.95, disp: 0.55 };
  var INKBIG = { freq: 1.2, oct: 2, gain: 3.0, bias: 2.78, disp: 0.7 };
  var DOT = { freq: 1.1, oct: 1, gain: 2.2, bias: 2.2, disp: 0.45 };
  /* WASH: the grain of a pale tint (tone < 1). Fine (no blotches that could swim on video) and soft: the noise only
     thins the ink (alpha about 0.55 .. 1), it opens few holes. The run's opacity gives the tone. */
  var WASH = { freq: 1.05, oct: 2, gain: 2.1, bias: 1.95, disp: 0.5 };
  /* KNOCK: a mark cut out of the ink in paper (a scuff, a glint), as it prints: ragged edge, ink still showing
     through here and there */
  var KNOCK = { freq: 1.0, oct: 2, gain: 2.4, bias: 2.25, disp: 0.9 };
  function plate(t, seed) { return Object.assign({}, t, seed ? { seed: seed } : {}); }

  var penB = function (mul) { return function (w, extra) { return Object.assign({ w: w, amp: 0.3, freq: 0.45, tex: 'inkV', blend: mul, cap: 'butt', color: 'a2' }, extra || {}); }; };
  var pen = penB('multiply'), penN = penB('screen');

  function make(id, name, kind, P, pn) { return F.theme({
    id: id, name: name, kind: kind,
    paper: { color: P.paper, tooth: { freq: 1.05, depth: 0.22, k: 1.1 } },
    ink: { ink: P.ink, soft: P.ink, faint: C.mix(P.ink, P.paper, 0.55), paper: P.paper, a1: PINK, a1t: P.ink, a2: P.ink, a3: P.ink, a4: PINK,
      hi: P.night ? N_HI : PINK, mix: P.plum, plum: P.plum, math: P.ink },
    fonts: {
      display: { family: COND, weight: 900, caps: true, tracking: 0.015, size: 180 },
      num: { family: COND, weight: 900, size: 220 },
      label: { family: SANS, weight: 600, caps: true, tracking: 0.05, size: 44 },
      body: { family: SANS, weight: 600, size: 44 },
      mono: { family: SANS, weight: 600, size: 42 },
      hand: { family: SANS, weight: 600, size: 44 },
      math: { size: 72, bold: true }
    },
    blend: P.mul,
    tex: {
      inkV: plate(INK), inkP: plate(INK, 11),
      inkBigV: plate(INKBIG), inkBigP: plate(INKBIG, 11),
      dotV: plate(DOT), dotP: plate(DOT, 11),
      washV: plate(WASH), washP: plate(WASH, 11), knock: plate(KNOCK, 5)
    },
    texText: null, texDisplay: 'inkBigV',
    pens: {
      outline: pn(8), data: pn(12), guide: pn(4), hair: pn(3), hand: pn(5, { cap: 'round' }), accent: pn(14, { color: 'a1', tex: 'inkP' })
    },
    shadow: null,
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'mix' },
    safe: 56, floor: 28,
    film: { dim: 0.3 },
    furniture: function (S) { reg(S, 40, 40); reg(S, S.W - 46, S.H - 45); },
    filmFurniture: function (S) { reg(S, 40, 40); reg(S, S.W - 46, S.H - 45); }
  }); }
  var T = make('riso', 'Riso', 'light', PALS.riso, pen);
  var TN = make('riso-night', 'Riso Night', 'dark', PALS['riso-night'], penN);

  /* ------------------------------------------------------------------ plates */
  function hexOf(S, c) { var h = S.col(c || 'a2'); return String(h).toLowerCase(); }
  function isPink(S, c) { return PINKS.indexOf(hexOf(S, c)) >= 0; }
  function tex(S, c, big) { return (big ? 'inkBig' : 'ink') + (isPink(S, c) ? 'P' : 'V'); }
  /* the pink plate prints with `darken`: over paper it is pink, over pink it stays one pink (same plate), and a violet
     thing printed after it multiplies to plum. The violet plate multiplies. So: draw pink things before violet ones
     where they overlap (light ink first, as a riso does). */
  function blendOf(S, c) { return isPink(S, c) ? pal(S).dk : pal(S).mul; }
  function flat(S, c) {
    if (isKo(c)) return { kind: 'flat', color: koOf(S), tex: null, blend: 'normal' };   /* 'paper' = cut out of the ink */
    return { kind: 'flat', color: isPink(S, c) ? 'a1' : (c === 'mix' || c === 'plum' ? 'a2' : (c || 'a2')), tex: tex(S, c), blend: blendOf(S, c) };
  }
  function penFor(S, c, w, extra) {
    if (isKo(c)) return pen(w, Object.assign({ tex: null, blend: 'normal', color: koOf(S) }, extra || {}));
    return pen(w, Object.assign({ tex: tex(S, c), blend: blendOf(S, c) }, extra || {}));
  }
  function penCol(S, c) { return isKo(c) ? koOf(S) : isPink(S, c) ? 'a1' : 'a2'; }
  /* a pale fill (tone < 1). Default: a WASH, the ink laid thin (coverage = tone) through the fine grain of its plate,
     no dots: it reads as printed, stays clean behind words and does not shimmer on video. A dot or line screen only
     when asked: o.screen = 'dot' | 'line' | { kind: 'dot' | 'line', pitch } (pitch in px, default 12). */
  function screen(S, c, tone, how) {
    var pink = isPink(S, c), t = Math.max(0.04, Math.min(0.9, tone)), kind = how && (how.kind || how);
    var base = { color: pink ? 'a1' : 'a2', blend: pink ? pal(S).dk : pal(S).mul };
    if (kind === 'dot' || kind === 'line') {
      var pitch = (how && how.pitch) || 12, ang = pink ? 67 : 22;
      if (kind === 'line') return Object.assign(base, { kind: 'hatch', gap: pitch, lw: Math.max(1, pitch * t), angle: ang, jit: 0, tex: 'dot' + (pink ? 'P' : 'V'), pitch: pitch });
      return Object.assign(base, { kind: 'halftone', pitch: pitch, r: pitch * Math.sqrt(t / Math.PI), angle: ang, tex: 'dot' + (pink ? 'P' : 'V') });
    }
    return Object.assign(base, { kind: 'tint', tone: washTone(t), tex: 'wash' + (pink ? 'P' : 'V') });
  }
  /* the wash grain thins the ink a little (about 0.85 of it on average): print the opacity a touch higher, so a wash
     of tone t weighs what a halftone of coverage t weighed */
  function washTone(t) { return Math.min(1, t * 1.12); }
  /* what a wash of tone t looks like on paper, on average (for the contrast of a word laid on it) */
  function washOn(S, c, t) { var P = pal(S), ink = isPink(S, c) ? PINK : P.ink; return C.mix(P.paper, P.night ? scr(P.paper, ink) : C.multiply(P.paper, ink), Math.min(1, t)); }
  /* the palest tone at or under t that keeps a violet word on it legible (contrast 3 for a big word, 4.5 for a small
     one, with a little room) */
  function legible(S, c, t, size) {
    var need = (size >= 60 ? 3 : 4.5) + 0.3, ink = pal(S).ink;
    while (t > 0.06 && C.contrast(ink, washOn(S, c, washTone(t))) < need) t -= 0.02;
    return t;
  }
  /* one screen per plate across the whole page: the kernel lays halftone dots around the centre of the box it is
     given, so hand it a box whose centre sits on the page-wide screen lattice (grown so it still covers the shape) */
  function onLattice(bb, sp) {
    var a = sp.angle * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), p = sp.pitch;
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, u = Math.round((cx * cs + cy * sn) / p) * p, v = Math.round((-cx * sn + cy * cs) / p) * p;
    var nx = u * cs - v * sn, ny = u * sn + v * cs, gx = Math.abs(nx - cx) + p, gy = Math.abs(ny - cy) + p;
    return { x: nx - bb.w / 2 - gx, y: ny - bb.h / 2 - gy, w: bb.w + 2 * gx, h: bb.h + 2 * gy };
  }
  /* inside L.figure a shape's default seed is its place in the figure's draw order, not its place on the stage: the
     grain and the hand-cut edge of a figure stay the same while it moves, turns or is drawn at another size */
  var FIGS = [], WITHIN = 0;
  function seedOf(pre, x, y) {
    var f = FIGS[FIGS.length - 1];
    return f ? f.id + '/' + pre + (f.n++) : pre + Math.round(x) + ':' + Math.round(y);
  }
  /* the paper as it prints (paper colour x the light of its tooth): a knock-out is this colour, laid over the ink */
  function koOf(S) { return C.mix(pal(S).paper, '#000000', 0.029); }
  function isKo(c) { return c === 'paper'; }
  /* DOM tags for the fitted-plate walker in film.js; guarded for Node-only mock stages (table.test.mjs) */
  var PLATE_SEL = 'path,circle,rect,line,polygon,polyline,ellipse,text,foreignObject';
  function tagNew(S, fn, attr, val, sel) {
    if (!S || !S.svg || !S.svg.querySelectorAll) return fn();
    var before = new Set(S.svg.querySelectorAll(sel || PLATE_SEL));
    try { return fn(); }
    finally {
      Array.prototype.forEach.call(S.svg.querySelectorAll(sel || PLATE_SEL), function (n) {
        if (!before.has(n) && (!n.closest || !n.closest('defs'))) n.setAttribute(attr, val);
      });
    }
  }
  function skipGroup(g) { if (g && g.setAttribute) g.setAttribute('data-plate-skip', '1'); return g; }
  /* a filled outline of a figure: the film lint keeps text off it (textOnFigure) */
  function solid(S, pts) {
    var f = FIGS[FIGS.length - 1];
    if (f && !WITHIN && S.solids && pts.length > 2) S.solids.push({ pts: pts, fig: f.id });
  }
  function rngOf(s) { return F.rng(F.hash(String(s))); }
  /* a block with hand-cut corners (about a pixel off square) */
  function cut(x, y, w, h, seed) {
    var r = rngOf(seed), j = Math.min(1.4, Math.min(w, h) * 0.04);
    return [[x + (r() - 0.5) * j, y + (r() - 0.5) * j], [x + w + (r() - 0.5) * j, y + (r() - 0.5) * j], [x + w + (r() - 0.5) * j, y + h + (r() - 0.5) * j], [x + (r() - 0.5) * j, y + h + (r() - 0.5) * j]];
  }
  /* paint a polygon in a colour state: flat plate, halftone (tone < 1), a3 = violet halftone, mix = both plates.
     rect: the plate is a block a word may sit on (the textSpill check compares the two) */
  function paint(S, pts, c, tone, seed, smooth, how, rect) {
    var o = { stroke: false, smooth: !!smooth, seed: seed, rect: !!rect };
    c = c || 'a2';
    solid(S, pts);
    if (isKo(c)) { S.shape(pts, Object.assign({}, o, { fill: flat(S, c) })); return; }
    if (c === 'a3' && tone == null) tone = 0.32;
    if (c === 'mix' || c === 'plum') {
      S.shape(pts.map(function (p) { return [p[0] + MIS[0], p[1] + MIS[1]]; }), Object.assign({}, o, { fill: flat(S, 'a1'), seed: seed + 'p', rect: false }));
      S.shape(pts, Object.assign({}, o, { fill: flat(S, 'a2') }));
      return;
    }
    if (tone != null && tone < 1) {
      var sp = screen(S, c, tone, how), d = smooth ? G.smooth(pts, true) : G.poly(pts, true);
      /* the dots sit on the screen's lattice (a grown box); the plate a word sits on is still the polygon's own box */
      S.fill({ d: d, bb: sp.pitch ? onLattice(G.bbox(pts), sp) : G.bbox(pts) }, sp, { seed: seed, rect: !!rect, rectBox: rect ? G.bbox(pts) : null });
      return;
    }
    S.shape(pts, Object.assign({}, o, { fill: flat(S, c) }));
  }

  /* registration target on both plates: violet at (x, y), pink at + MIS */
  function reg(S, x, y) {
    [['a1', MIS[0], MIS[1], pal(S).dk], ['a2', 0, 0, pal(S).mul]].forEach(function (p) {
      var cx = x + p[1], cy = y + p[2], so = { pen: pen(2, { tex: null, blend: p[3] }), color: p[0], w: 2, lint: false, tex: null, wobble: 0, blend: p[3] };
      S.circle(cx, cy, 7, Object.assign({ smooth: true, stroke: true }, so));
      S.line(cx - 12, cy, cx + 12, cy, so);
      S.line(cx, cy - 12, cx, cy + 12, so);
    });
  }

  /* ------------------------------------------------------------------ the kit */
  var L = { G: 40, MIS: MIS, ink: { paper: PAPER, pink: PINK, violet: VIO, plum: PLUM } };
  L.snap = function (v) { return Math.round(v / 40) * 40; };
  /* accept a plain { x, y, w, h } wherever a box is taken (fills in r, b, cx, cy) */
  function boxIn(b) { return b && (b.r == null || b.b == null) && b.w != null ? G.box(b.x, b.y, b.w, b.h) : b; }
  function W(w) { return w === 'thin' ? 5 : w === 'guide' ? 4 : w === 'hair' ? 3 : typeof w === 'number' ? w : 12; }

  /* hero number. a2 (default): violet plate, pink plate under it at MIS -> plum core, a violet and a pink edge.
     a1: a pink face with a dark edge, as a colour plate and a line plate print it: the pink plate flat, set off by
     MIS x clamp(size / 200, 1/3, 1) (a small numeral reads as one numeral slightly off register, not a double image);
     the violet plate (cyan by night) prints the same numeral as an outline only, clamp(0.03 x size, 3, 7) px. The
     outline carries the contrast (pink alone is 2.6:1 on day paper), so it is not optional. */
  L.num = function (S, text, x, y, o) {
    if (o && o.measure) return num0(S, text, x, y, o);
    var t0 = S.texts.length, before = S && S.svg && S.svg.querySelectorAll ? new Set(S.svg.querySelectorAll('text')) : null;
    var b = num0(S, text, x, y, o);
    if (before) {
      Array.prototype.forEach.call(S.svg.querySelectorAll('text'), function (n) {
        if (!before.has(n) && (!n.closest || !n.closest('defs'))) n._fbHero = true;
      });
    }
    for (var k = t0; k < S.texts.length; k++) S.texts[k].hero = true;
    if (b && typeof b === 'object') b.hero = true;
    return b;
  };
  function num0(S, text, x, y, o) {
    o = o || {};
    var size = o.size || 220, c = o.color || 'a2', pinkLead = isPink(S, c);
    if (o.maxW) { var mw = S.measure(String(text), { role: o.role || 'num', size: size, caps: o.caps, tracking: o.tracking }).w; if (mw > o.maxW) size = size * o.maxW / mw; }
    var base = { role: o.role || 'num', size: size, anchor: o.anchor || 'middle', baseline: o.baseline || 'middle', blend: pal(S).mul, caps: o.caps, tracking: o.tracking };
    var b, ow = pinkLead ? Math.max(3, Math.min(7, 0.03 * size)) : 0;
    if (o.measure) return S.text(text, x, y, Object.assign({}, base, { measure: true, outline: ow || undefined }));
    if (c === 'paper') {   /* knock-out: the paper as printed, one plate, no pink under it; pass on: the ink behind it */
      b = S.text(text, x, y, Object.assign({}, base, { color: koOf(S), tex: null, blend: null, on: o.on }));
      b.plates = 1;
      return b;
    }
    if (pinkLead) {
      var k = Math.max(1 / 3, Math.min(1, size / 200));
      S.text(text, x + MIS[0] * k, y + MIS[1] * k, Object.assign({}, base, { color: 'a1', tex: 'inkBigP', lint: false, blend: pal(S).dk }));
      b = S.text(text, x, y, Object.assign({}, base, { color: 'a2', outline: ow, tex: 'inkBigV' }));
    } else {
      S.text(text, x + MIS[0], y + MIS[1], Object.assign({}, base, { color: 'a1', tex: 'inkBigP', lint: false, blend: pal(S).dk }));
      b = S.text(text, x, y, Object.assign({}, base, { color: c === 'mix' ? 'a2' : c, tex: 'inkBigV' }));
    }
    b.plates = 2;
    return b;
  }

  /* chapter card: 1 to 3 short lines, centred on (x, y), each line two plates */
  L.card = function (S, lines, o) {
    o = o || {};
    lines = Array.isArray(lines) ? lines : [lines];
    var maxW = o.maxW || 1560, size = o.size;
    if (!size) {
      var w1 = Math.max.apply(null, lines.map(function (l) { return S.measure(l, { role: 'display', size: 100 }).w; }));
      size = Math.min(lines.length > 2 ? 170 : 200, Math.floor(maxW / w1 * 100));
    }
    var tall = lines.some(function (l, i) { return /[,;]/.test(l) || (i < lines.length - 1 && /[Q()\[\]{}@]/.test(String(l).toUpperCase())); });
    var lh = size * (tall ? 1.1 : 0.98), x = o.x == null ? 960 : o.x,   /* room for a comma's tail, or a Q's tail over the next line */
     y0 = (o.y == null ? 540 : o.y) - lh * (lines.length - 1) / 2, bb = null;
    lines.forEach(function (l, i) {
      var b = L.num(S, l, x, y0 + i * lh, { role: 'display', size: size, color: o.color || 'a2', on: o.on });
      bb = bb ? union(bb, b) : b;
    });
    return bb;
  };
  function union(a, b) { var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return G.box(x, y, Math.max(a.r, b.r) - x, Math.max(a.b, b.b) - y); }
  L.union = function () { return [].slice.call(arguments).filter(Boolean).reduce(function (a, b) { return a ? union(a, b) : b; }, null); };

  /* a name: caps label, violet plate only, crisp. Pink is never used for words. */
  L.label = function (S, text, x, y, o) {
    o = o || {};
    if (o.hand) o = Object.assign({ size: 46, caps: false, tracking: 0 }, o, { hand: false });   /* = L.tag */
    var c = o.color || 'ink', knock = c === 'paper';
    if (!knock) c = 'a2';
    return S.text(text, x, y, { role: o.role || 'label', size: o.size || 44, color: c, anchor: o.anchor || 'middle', baseline: o.baseline || 'middle',
      caps: o.caps, tracking: o.tracking, tex: null, blend: knock ? null : pal(S).mul, on: o.on, lint: o.lint, alpha: o.alpha, measure: o.measure });
  };

  /* a short pointer word (same call as the lab look's handwritten tag): label face, lower case, 46 px */
  L.tag = function (S, text, x, y, o) { return L.label(S, text, x, y, Object.assign({ size: 46, caps: false, tracking: 0 }, o || {})); };

  /* a textbook term: the caps word on a pink bar. One look for every term in every film, so the viewer learns
     "this is the book's word for that thing". Centred on (x, y); returns the box of word + bar. */
  L.term = function (S, text, x, y, o) {
    o = o || {};
    var size = o.size || 56, m = S.measure(String(text), { role: 'label', size: size, caps: true });
    var pad = size * 0.22, bh = Math.max(10, size * 0.2);                       /* the bar sits under the letters, not through them */
    if (o.measure) return union(L.label(S, text, x, y, { size: size, caps: true, measure: true }), G.box(x - m.w / 2 - pad, y + m.h / 2 + size * 0.1, m.w + 2 * pad, bh));
    var t0 = S.texts.length;
    var bar = tagNew(S, function () { return L.block(S, x - m.w / 2 - pad, y + m.h / 2 + size * 0.1, m.w + 2 * pad, bh, { color: 'a1', seed: o.seed || seedOf('tm', x, y) }); }, 'data-plate-skip', 'term');
    var word = tagNew(S, function () { return L.label(S, text, x, y, { size: size, caps: true }); }, 'data-plate-skip', 'term');
    for (var k = t0; k < S.texts.length; k++) S.texts[k].term = true;
    return union(word, bar);
  };

  /* a named box: a word on a plate, for a stage, a place or an actor in a process. Centred on (cx, cy).
     color 'a1' = pink plate with a violet word; 'a2' = violet plate with a paper word. tone < 0.6 = pale plate, violet word. */
  L.chip = function (S, text, cx, cy, o) {
    o = o || {};
    /* the default is bold: a chip is an actor, not a caption (about 370 x 170 px or wider) */
    var size = o.size || 68, c = o.color || 'a1', m = S.measure(String(text), { role: 'label', size: size, caps: o.caps });
    /* a plate is never narrower or lower than its word (as a column of L.table is never narrower than its words) */
    var w = o.w ? Math.max(o.w, m.w + size * 0.6) : Math.max(m.w + size * 1.6, size * 5.5), h = o.h ? Math.max(o.h, m.h + size * 0.5) : size * 2.5;
    var pale = o.tone < 0.6, dots = pale && o.screen && (o.screen.kind || o.screen) !== 'wash', tone = o.tone;
    /* a pale chip is a wash: never so dark that its violet word goes muddy (the tone is eased down if it would) */
    if (pale && !dots && String(text).length) tone = legible(S, c, tone, size);
    var b = L.block(S, cx - w / 2, cy - h / 2, w, h, { color: c, tone: tone, screen: o.screen, seed: o.seed || seedOf('ch', cx, cy) });
    var knock = (c === 'a2' || (pal(S).night && isPink(S, c))) && !pale;
    /* a dot screen (asked for): behind the word the dots fade out softly (a blurred paper patch, no hard window), so
       the letters do not merge with the dots */
    if (dots && String(text).length) {
      var sd = Math.round(size * 0.16), pw = Math.min(w - sd * 3, m.w + size * 0.3), ph = Math.min(h - sd * 3, size);
      if (pw > 0 && ph > 0) S.shape(cut(cx - pw / 2, cy - ph / 2, pw, ph, (o.seed || seedOf('ch', cx, cy)) + 'w'), { stroke: false, fill: { kind: 'flat', color: 'paper', tex: { freq: 0.5, oct: 1, blur: sd }, blend: null }, lint: false });
    }
    L.label(S, text, cx, cy, { size: size, caps: o.caps, color: knock ? 'paper' : 'ink', on: knock ? c : pale && !dots ? washOn(S, c, washTone(tone)) : undefined });
    return b;
  };

  /* a row of chips that sizes itself to fill the frame: the words of a sentence, stages in order, tokens in a queue.
     Draws nothing; returns [{ text, box, draw(o) }], one per item, so each can be its own part (as L.eqRow does).
     draw({ color, tone, dx, dy }) : dx, dy move that chip (a word changing places); the returned box moves with it. */
  L.row = function (S, items, cx, cy, o) {
    o = o || {};
    var n = items.length, maxW = o.maxW || 1680, caps = o.caps == null ? false : o.caps, size = o.size || 110;
    function lay(sz) {
      var w = items.map(function (t) { return S.measure(String(t), { role: 'label', size: sz, caps: caps }).w + sz * 1.0; });
      var gap = o.gap == null ? sz * 0.28 : o.gap;
      return { w: w, gap: gap, tot: w.reduce(function (a, v) { return a + v; }, 0) + gap * (n - 1) };
    }
    var q = lay(size);
    if (q.tot > maxW) { size = Math.max(44, Math.floor(size * maxW / q.tot)); q = lay(size); }
    var h = o.h || size * 2, x = cx - q.tot / 2;
    return items.map(function (t, i) {
      var bx = G.box(x, cy - h / 2, q.w[i], h); x += q.w[i] + q.gap;
      return { text: t, box: bx, size: size,
        draw: function (oo) {
          oo = oo || {};
          return L.chip(S, t, bx.cx + (oo.dx || 0), bx.cy + (oo.dy || 0), { size: size, w: bx.w, h: h, caps: caps, color: oo.color || o.color, tone: oo.tone, screen: oo.screen || o.screen, seed: 'rw' + i + ':' + Math.round(cx) + ':' + Math.round(cy) });
        } };
    });
  };

  /* L.table(S, { cols, rows, x, y, cx, cy, colW, rowH, index, header, size: 48, align, pad, maxW: 1680, fmt, seed }) :
     a table of data, laid out and measured; it draws nothing (as L.row and L.eqRow), so every row and every cell can
     be its own part, fly, split or light up.
       cols    the column names (strings or { tex }), or a count when there is no header (then the top rule sits over row 0)
       rows    [[value, ...], ...]; a value is a string, a number, { tex } or missing (null, undefined, NaN, '')
       x, y    the top-left corner; or cx, cy = the centre (default: the centre of the stage)
       colW    a width for every column, or a list (null = measured); a column is never narrower than its words
       rowH    the row height (default 1.8 x size); index: true (0, 1, 2 ...) or a list = an index column (c = -1)
       header  false = no header row (default: one when cols are names); align 'left' | 'center' | 'right' or a list
               (default: numbers right, words left); pad = the space inside a cell (0.5 x size); fmt(v, r, c) -> text
     The whole table shrinks (as L.row does, never under 40 px type) until it fits maxW. Returns
       { box, cols, rows, size, headSize, pad, rowH, headH, colW, colX, rowY, headerBox, names, data,
         drawHeader(o), row(r), col(c), cell(r, c), draw(o) }
     cell(r, c) = { box, text, value, missing, r, c, draw(o) }: r = -1 is the header, c = -1 the index column.
     row(r) and col(c) = { box, cells, draw(o) } (a whole row drawn as a ghost is one dashed slot). draw(o) takes
       kind   'plain' (default: open paper, a hairline of pale ink under the row) | 'key' (a tag: a pale wash of the
              key's ink with a sharp bar of it at the left, the word in ink; color 'a2' default, 'a1' = pink; the tags
              of a column share their edges) | 'wash' (a soft wash of ink behind it; color 'a1' default, tone 0.24;
              the cells of a row join into one band) | 'ghost' (a fine dashed empty slot: where a row was) | 'missing'
              (a muted NaN on a whisper of wash, crop marks at its four corners: nothing printed here) | 'head' (the
              header's default: tracked small caps on open paper, a weighted rule on both plates above them, a thin
              rule under them; drawHeader({ kind: 'plain' }) = caps over the thin rule only) | 'band' (the solid
              header plate, the words knocked out, a pink bar under it: only when asked for)
       The page is set as a book sets a table: no boxes, no vertical rules; a firm rule closes the last row. Words
       print in the label face, numbers in the numeral face (condensed display) and line up on the decimal point
       (decimal: false = flush right); the header and the index column (the stub) in small tracked caps.
       dx, dy (move it: a row that flies), color, tone, text (another text; '' = none), rule (true | false | 'top' |
       'both'), align, seed. row, col and table draw(o) also take each(r, c) -> false (skip it) | { more options for
       that cell } (r = -1 is a header cell); table.draw(o) takes header: false and skip: [r, ...] (rows drawn apart). Rules are cut plates, not lines: the text check never tests a cell against them.
     A cell is data, not prose: the film check does not count its words (tooManyWords); it counts lit word cells, and
     fails only past 30 of them (then draw the rows as parts and light a few). A cell of 4 or more words is prose. */
  L.table = function (S, spec) {
    spec = spec || {};
    var data = (spec.rows || []).map(function (rw) { return Array.isArray(rw) ? rw : [rw]; });
    var names = Array.isArray(spec.cols) ? spec.cols : null, nr = data.length;
    var nc = names ? names.length : Math.max(+spec.cols || 0, data.reduce(function (m, rw) { return Math.max(m, rw.length); }, 0));
    var head = !!names && spec.header !== false, sd0 = spec.seed || 'tb';
    var idx = spec.index ? (Array.isArray(spec.index) ? spec.index : data.map(function (q, i) { return i; })) : null;
    function isTex(v) { return !!v && typeof v === 'object' && v.tex != null; }
    function isMiss(v) { return v == null || v === '' || (typeof v === 'number' && isNaN(v)); }
    function show(v, r, c) {
      if (isTex(v)) return v;
      if (v == null) return '';
      if (typeof v === 'number' && isNaN(v)) return 'NaN';
      return spec.fmt && r >= 0 && c >= 0 ? String(spec.fmt(v, r, c)) : String(v);
    }
    /* words in the label face; numbers in the numeral face (condensed display, as every number in the look); the
       header and the index column (the stub) in small tracked caps */
    function isNum(v) { return typeof v === 'number' && !isNaN(v); }
    function face(sz, hd, num) { return hd ? { role: 'label', size: sz, caps: true, tracking: 0.09 } : num ? { role: 'num', size: Math.round(sz * 1.12), caps: false, tracking: 0 } : { role: 'label', size: sz, caps: false, tracking: 0 }; }
    function textM(t, sz, hd, num) {
      if (isTex(t)) { var m = measureTex(t.tex, sz * 1.1, true); return { w: m.w, h: m.h }; }
      if (t === '') return { w: 0, h: 0 };
      var q = S.measure(t, face(sz, hd, num));
      return { w: q.w, h: q.h * 1.35 };
    }
    function valsOf(c) { return c < 0 ? idx : data.map(function (rw) { return rw[c]; }); }
    function alignOf(c) {
      var a = Array.isArray(spec.align) ? spec.align[c < 0 ? 0 : c] : spec.align;
      if (a) return a;
      var vs = valsOf(c).filter(function (v) { return !isMiss(v); });
      return vs.length && vs.every(function (v) { return typeof v === 'number'; }) ? 'right' : 'left';
    }
    function small(sz) { return Math.max(40, Math.round(sz * 0.8)); }   /* header, stub and NaN type: never under the film's 40 px floor */
    /* a column of numbers lines up on the decimal point: the whole part ends where the point is, for every row */
    function split(t) { var i = t.indexOf('.'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i)]; }
    var decs = {};
    function decOf(c, sz) {
      var key = c + '|' + sz;
      if (key in decs) return decs[key];
      var vs = c < 0 || spec.decimal === false ? [] : valsOf(c).map(function (v, r) { return isNum(v) ? show(v, r, c) : isMiss(v) ? null : false; });
      if (!vs.length || vs.indexOf(false) >= 0 || !vs.some(Boolean) || alignOf(c) !== 'right') return (decs[key] = null);
      var q = { whole: 0, frac: 0 };
      vs.forEach(function (t) { if (!t || isTex(t)) return; var p = split(t); q.whole = Math.max(q.whole, textM(p[0], sz, false, true).w); q.frac = Math.max(q.frac, p[1] ? textM(p[1], sz, false, true).w : 0); });
      return (decs[key] = q);
    }
    function lay(sz) {
      var pad = spec.pad == null ? Math.round(sz * 0.5) : spec.pad, hs = small(sz), th = 0, ws = [], tw = [];
      for (var c = idx ? -1 : 0; c < nc; c++) {
        var m = 0, given = c < 0 ? null : Array.isArray(spec.colW) ? spec.colW[c] : spec.colW, body = 0, dec = decOf(c, sz);
        if (head) m = textM(show(c < 0 ? (spec.indexName || '') : names[c], -1, c), hs, true).w;
        valsOf(c).forEach(function (v, r) {
          var q = c < 0 ? textM(show(v, r, c), hs, true) : textM(show(v, r, c), sz, false, isNum(v));
          body = Math.max(body, q.w, isMiss(v) ? textM('NaN', small(sz)).w : 0);
          if (isTex(v)) th = Math.max(th, q.h);
        });
        if (dec) body = Math.max(body, dec.whole + dec.frac);
        tw.push(body);
        ws.push(Math.max(+given || 0, Math.ceil(Math.max(m, body) + 2 * pad)));
      }
      return { sz: sz, pad: pad, hs: hs, th: th, ws: ws, tw: tw, tot: ws.reduce(function (a, v) { return a + v; }, 0) };
    }
    var size = spec.size || 48, maxW = spec.maxW || 1680, Lq = lay(size);
    if (Lq.tot > maxW) { size = Math.max(40, Math.floor(size * maxW / Lq.tot)); Lq = lay(size); }
    var sz = Lq.sz, pad = Lq.pad, hs = Lq.hs, total = Lq.tot;
    var rowH = spec.rowH || Math.max(Math.round(sz * 1.8), Math.ceil(Lq.th + sz * 0.6)), headH = head ? (spec.headH || rowH) : 0, totalH = headH + nr * rowH;
    var x0 = spec.x != null ? +spec.x : (spec.cx == null ? 960 : +spec.cx) - total / 2, y0 = spec.y != null ? +spec.y : (spec.cy == null ? 540 : +spec.cy) - totalH / 2;
    var colX = [], colW = [], rowY = [], ixX = null, ixW = 0, at = x0, k0 = 0;
    if (idx) { ixX = at; ixW = Lq.ws[0]; at += ixW; k0 = 1; }
    for (var c = 0; c < nc; c++) { colX.push(at); colW.push(Lq.ws[c + k0]); at += Lq.ws[c + k0]; }
    for (var r = 0; r < nr; r++) rowY.push(y0 + headH + r * rowH);
    var aligns = {}, cache = {};
    function cell(r, c) {
      var key = r + ',' + c;
      if (cache[key]) return cache[key];
      if (r < (head ? -1 : 0) || r >= nr || c < (idx ? -1 : 0) || c >= nc || r !== Math.floor(r) || c !== Math.floor(c))
        throw new Error('L.table: no cell (' + r + ', ' + c + '); rows 0..' + (nr - 1) + (head ? ' (the header is row -1)' : '') + ', columns 0..' + (nc - 1) + (idx ? ' (the index is column -1)' : ''));
      var hd = r < 0, v = hd ? (c < 0 ? (spec.indexName || '') : names[c]) : c < 0 ? idx[r] : data[r][c];
      if (!(c in aligns)) aligns[c] = alignOf(c);
      var q = { r: r, c: c, header: hd, value: v, text: show(v, hd ? -1 : r, c), missing: !hd && isMiss(v), align: aligns[c],
        box: G.box(c < 0 ? ixX : colX[c], hd ? y0 : rowY[r], c < 0 ? ixW : colW[c], hd ? headH : rowH) };
      q.draw = function (o) { return drawList([{ q: q, o: o || {} }]); };
      return (cache[key] = q);
    }
    /* the rules of the table, as a printed page sets them: a weighted rule on both plates over the head (the pink
       plate under the violet one, set off by MIS), a thin full rule under the head, a hairline of pale ink between
       rows, a firm rule under the last row. No vertical rules, no boxes. */
    var RULE = { top: { h: Math.max(5, Math.round(sz * 0.12)), c: 'a2' }, mid: { h: 3, c: 'a2' }, hair: { h: 2, c: 'faint' }, end: { h: Math.max(4, Math.round(sz * 0.08)), c: 'a2' } };
    /* one cell, ready to print in three passes: fills (pink plate first), rules and frames, words */
    function prep(q, o) {
      var b = G.box(q.box.x + (o.dx || 0), q.box.y + (o.dy || 0), q.box.w, q.box.h), hd = q.header, stub = q.c < 0 && !hd;
      var kind = o.kind || (hd ? 'head' : 'plain'), moved = !!(o.dx || o.dy);
      var sd = sd0 + ':' + q.r + ',' + q.c + (o.seed ? ':' + o.seed : ''), tsz = kind === 'missing' ? Math.min(sz, small(sz)) : hd || stub ? hs : sz;
      var t = o.text !== undefined ? show(o.text, -1, q.c) : kind === 'ghost' ? '' : kind === 'missing' && q.text === '' ? 'NaN' : q.text;
      var num = !hd && !stub && kind !== 'missing' && isNum(o.text !== undefined ? o.text : q.value), caps = hd || stub;
      var al = o.align || q.align, tm = textM(t, tsz, caps, num);
      /* a text wider than its cell (another text drawn in it): its type scales down to fit, never under 0.7 x the
         table's size (nor under the 40 px floor); past that it is left as it is and the textSpill check names it */
      if (!isTex(t) && t !== '' && tm.w > b.w - 2 * pad) {
        var fl = Math.max(sz * 0.7, Math.min(tsz, 40)), k = Math.max(fl / tsz, (b.w - 2 * pad) / tm.w);
        if (k < 1) { tsz = tsz * k; tm = textM(t, tsz, caps, num); }
      }
      var dec = num && al === 'right' && !isTex(t) ? decOf(q.c, sz) : null;
      var shift = dec ? Math.max(0, dec.frac - (split(t)[1] ? textM(split(t)[1], tsz, false, true).w : 0)) : 0;
      var tx = al === 'right' ? b.r - pad - shift : al === 'center' ? b.cx : b.x + pad;
      /* the slot of a tag (a key, a missing value): as wide as the widest word of its column, so the tags of a column
         share their edges; kp of air round the word */
      var kp = Math.round(sz * 0.36), cw = hd ? tm.w : Math.max(tm.w + shift, Lq.tw[q.c + k0] || 0), hh = Math.min(b.h - 14, Math.round(sz * 1.24));
      var sx = Math.max(b.x + 2, al === 'right' ? b.r - pad - cw - kp : al === 'center' ? b.cx - cw / 2 - kp : b.x + pad - kp), slot = G.box(sx, b.cy - hh / 2, Math.min(b.r - 2, sx + cw + 2 * kp) - sx, hh);
      var z = { box: b, fills: [], rules: [] }, on, knock = false, color = o.color, alpha;
      function fill(c, fn) { z.fills.push({ pink: isPink(S, c), fn: fn }); }
      if (kind === 'wash') {                               /* a thin wash of ink behind the cell; neighbours join into one plate */
        color = color || 'a1';
        var tone = legible(S, color, o.tone == null ? 0.24 : o.tone, tsz);
        on = washOn(S, color, washTone(tone));
        z.wash = { color: color, tone: tone, box: G.box(b.x, b.y + 2, b.w, b.h - 5), key: [color, tone, o.dx || 0, o.dy || 0].join('|'), seed: sd0 + ':w' };
      } else if (kind === 'key') {                         /* a tag: a pale wash of the key's ink with a sharp bar of it at the left, the word in ink */
        color = color || 'a2';
        var bw = Math.max(5, Math.round(sz * 0.11)), kt = legible(S, color, o.tone == null ? (isPink(S, color) ? 0.3 : 0.17) : o.tone, tsz);
        on = washOn(S, color, washTone(kt));
        fill(color, function () {
          L.block(S, slot.x + bw, slot.y, slot.w - bw, slot.h, { color: color, tone: kt, seed: sd + 'k' });
          paint(S, cut(slot.x, slot.y, bw, slot.h, sd + 'kb'), color, null, sd + 'kb', false);
        });
      } else if (kind === 'band') {                        /* one plate across the row (drawList joins the cells); a pink bar under it */
        color = color || 'a2';
        knock = !isPink(S, color) || pal(S).night;
        on = knock ? color : undefined;
        z.band = { color: color, key: color + '|' + Math.round(b.y) + '|' + Math.round(b.h), box: b, seed: sd0 + ':band' + Math.round(b.y) };
      } else if (kind === 'missing') {                     /* nothing was printed here: a whisper of wash, crop marks at its corners, a muted NaN */
        color = color || 'a2';
        alpha = 0.62;
        fill(color, function () { L.block(S, slot.x, slot.y, slot.w, slot.h, { color: color, tone: 0.08, seed: sd + 'm' }); });
      }
      var rule = o.rule === undefined ? kind !== 'ghost' && kind !== 'band' : o.rule;
      function add(lv, top) {
        var R = RULE[lv], y = top ? b.y : b.b - R.h;
        if (lv === 'top') z.rules.push({ c: 'a1', x: b.x + MIS[0], y: y + R.h + 3 + (MIS[1] - 5), w: b.w, h: Math.max(3, R.h - 2) });   /* the pink plate, under the violet rule */
        z.rules.push({ c: R.c, x: b.x, y: y, w: b.w, h: R.h });
      }
      var natural = hd ? 'mid' : q.r === nr - 1 && !moved ? 'end' : 'hair';
      if (rule === true || rule === 'bottom' || rule === 'both') add(natural, false);
      if (rule === 'top' || rule === 'both') add(hd ? 'mid' : 'hair', true);
      else if (rule && !moved && (hd ? kind !== 'plain' : !head && q.r === 0)) add('top', true);          /* the head of the table */
      z.line = function () {
        if (kind === 'ghost') L.path(S, [[b.x + 6, b.y + 6], [b.r - 6, b.y + 6], [b.r - 6, b.b - 6], [b.x + 6, b.b - 6]], { closed: true, color: color || 'a2', w: 3, dash: [10, 8], lint: false, wobble: 0.1, seed: sd + 'f' });
        if (kind === 'missing') {                          /* crop marks: four small corners, one path */
          var tl = Math.max(7, Math.round(sz * 0.16)), dd = '';
          [[slot.x, slot.y, 1, 1], [slot.r, slot.y, -1, 1], [slot.r, slot.b, -1, -1], [slot.x, slot.b, 1, -1]].forEach(function (k) {
            dd += 'M' + n1(k[0] + k[2] * tl) + ' ' + n1(k[1]) + 'L' + n1(k[0]) + ' ' + n1(k[1]) + 'L' + n1(k[0]) + ' ' + n1(k[1] + k[3] * tl);
          });
          S.push({ alpha: 0.7 });
          try { strokeRaw(S, dd, color, 2.5, slot, 'butt'); } finally { S.pop(); }
        }
      };
      z.text = function () {
        if (t === '') return;
        var anchor = al === 'right' ? 'end' : al === 'center' ? 'middle' : 'start', k0 = S.texts ? S.texts.length : 0;
        if (isTex(t)) L.eq(S, t.tex, tx, b.cy, { size: tsz * 1.1, anchor: anchor, color: knock ? 'paper' : undefined, on: on });
        else L.label(S, t, tx, b.cy, Object.assign(face(tsz, caps, num), { anchor: anchor, color: knock ? 'paper' : 'ink', on: on, alpha: alpha }));
        /* a cell is data, not prose: the film check counts it as one cell of a table, not as words (tooManyWords) */
        for (var k = k0; S.texts && k < S.texts.length; k++) S.texts[k].cell = sd0;
      };
      return z;
    }
    /* neighbours in a row print as ONE plate, so no seam shows at a column join: band cells (a full plate, inset a
       tenth top and bottom, a thin bar of the other ink under it set off by MIS), wash cells (each row keeps its own
       band; the hairline runs in the gap between two bands) and the pieces of a rule */
    function joined(zs) {
      var runs = {}, fills = [];
      zs.forEach(function (z) { if (!z.band) return; var k = z.band.key, u = runs[k]; runs[k] = u ? { color: u.color, seed: u.seed, box: union(u.box, z.band.box) } : z.band; });
      Object.keys(runs).forEach(function (k) {
        var u = runs[k], b = u.box, bi = Math.round(b.h * 0.1), other = isPink(S, u.color) ? 'a2' : 'a1', bh = Math.max(5, Math.round(b.h * 0.08));
        fills.push({ pink: isPink(S, other), fn: function () { L.block(S, b.x + MIS[0] * 2, b.b - bi - bh / 2 + MIS[1], b.w, bh, { color: other, seed: u.seed + 'p' }); } });
        fills.push({ pink: isPink(S, u.color), fn: function () { L.block(S, b.x, b.y + bi, b.w, b.h - 2 * bi, { color: u.color, seed: u.seed }); } });
      });
      function merge(list) {                               /* join the boxes of one row that touch, left to right */
        var out = [];
        list.slice().sort(function (p, q) { return p.key < q.key ? -1 : p.key > q.key ? 1 : (p.box.y - q.box.y) || (p.box.x - q.box.x); }).forEach(function (w) {
          var l = out[out.length - 1], b = w.box;
          if (l && l.key === w.key && Math.abs(l.box.y - b.y) < 0.6 && Math.abs(l.box.h - b.h) < 0.6 && b.x <= l.box.r + 0.6) l.box = union(l.box, b);
          else out.push({ key: w.key, box: b, src: w });
        });
        return out;
      }
      merge(zs.map(function (z) { return z.wash; }).filter(Boolean)).forEach(function (w) {
        var u = w.src, b = w.box;
        fills.push({ pink: isPink(S, u.color), fn: function () { L.block(S, b.x, b.y, b.w, b.h, { color: u.color, tone: u.tone, seed: u.seed + Math.round(b.x) + ':' + Math.round(b.y) }); } });
      });
      var rules = [];
      zs.forEach(function (z) { z.rules.forEach(function (r) { rules.push({ key: r.c, c: r.c, box: G.box(r.x, r.y, r.w, r.h) }); }); });
      rules = merge(rules);
      return { fills: fills, rules: ['a1', 'faint', 'a2'].reduce(function (a, c) { return a.concat(rules.filter(function (r) { return r.key === c; })); }, []) };
    }
    function drawList(list) { return tagNew(S, function () { return drawList0(list); }, 'data-plate-skip', 'table'); }
    function drawList0(list) {
      var zs = list.map(function (it) { return prep(it.q, it.o); }), out = null, J = joined(zs);
      [true, false].forEach(function (pk) {
        J.fills.forEach(function (f) { if (f.pink === pk) f.fn(); });
        zs.forEach(function (z) { z.fills.forEach(function (f) { if (f.pink === pk) f.fn(); }); });
      });
      J.rules.forEach(function (r) {                       /* rules are cut plates, not strokes: light pink first, then the pale hairlines, then violet */
        var b = r.box, sd = sd0 + ':r' + Math.round(b.x) + ':' + Math.round(b.y);
        S.shape(cut(b.x, b.y, b.w, b.h, sd), { fill: r.key === 'faint' ? { kind: 'flat', color: 'faint', tex: null, blend: pal(S).mul } : flat(S, r.key), stroke: false, smooth: false, seed: sd });
      });
      zs.forEach(function (z) { z.line(); });
      zs.forEach(function (z) { z.text(); out = out ? union(out, z.box) : z.box; });
      return out;
    }
    function opts(o, q) {
      var e = o.each ? o.each(q.r, q.c) : null;
      if (e === false) return null;
      var m = Object.assign({}, o, e || {});
      if (typeof m.kind === 'function') m.kind = m.kind(q.r, q.c);
      return m;
    }
    function group(cells, box) {
      var data_ = cells.filter(function (q) { return q.c >= 0 && q.r >= 0; });
      return { box: box, cells: data_, draw: function (o) {
        o = o || {};
        return drawList(cells.map(function (q) { var m = opts(o, q); return m && { q: q, o: m }; }).filter(Boolean));
      } };
    }
    function rowCells(r) { var cs = []; for (var c = idx ? -1 : 0; c < nc; c++) cs.push(cell(r, c)); return cs; }
    var out = G.box(x0, y0, total, totalH);
    out.box = G.box(x0, y0, total, totalH); out.cols = nc; out.rows = nr; out.size = sz; out.headSize = hs; out.pad = pad; out.rowH = rowH; out.headH = headH;
    out.colW = colW; out.colX = colX; out.rowY = rowY; out.names = names; out.data = data;
    out.indexBox = idx ? G.box(ixX, y0, ixW, totalH) : null;
    out.headerBox = head ? G.box(x0, y0, total, headH) : null;
    out.cell = cell;
    out.row = function (r) {
      if (r < (head ? -1 : 0) || r >= nr) throw new Error('L.table: no row ' + r + ' (rows 0..' + (nr - 1) + ')');
      var g = group(rowCells(r), G.box(x0, r < 0 ? y0 : rowY[r], total, r < 0 ? headH : rowH)), cellDraw = g.draw; g.r = r;
      /* a whole row as a ghost is ONE dashed slot: the place a row left */
      g.draw = function (o) {
        o = o || {};
        if (o.kind !== 'ghost' || o.each || o.text !== undefined) return cellDraw(o);
        var b = G.box(g.box.x + (o.dx || 0), g.box.y + (o.dy || 0), g.box.w, g.box.h);
        L.path(S, [[b.x + 6, b.y + 6], [b.r - 6, b.y + 6], [b.r - 6, b.b - 6], [b.x + 6, b.b - 6]], { closed: true, color: o.color || 'a2', w: 3, dash: [10, 8], lint: false, wobble: 0.1, seed: sd0 + ':g' + r });
        return b;
      };
      return g;
    };
    out.col = function (c) {
      if (c < (idx ? -1 : 0) || c >= nc) throw new Error('L.table: no column ' + c + ' (columns 0..' + (nc - 1) + ')');
      var cs = []; for (var r = head ? -1 : 0; r < nr; r++) cs.push(cell(r, c));
      var g = group(cs, G.box(c < 0 ? ixX : colX[c], y0, c < 0 ? ixW : colW[c], totalH)); g.c = c; return g;
    };
    out.drawHeader = function (o) { return head ? out.row(-1).draw(o) : null; };
    out.draw = function (o) {
      o = o || {};
      var cs = [];
      if (head && o.header !== false) cs = cs.concat(rowCells(-1));
      for (var r = 0; r < nr; r++) if (!(o.skip && o.skip.indexOf(r) >= 0)) cs = cs.concat(rowCells(r));
      var bb = group(cs, out).draw(o);
      /* inside c.part('tb', ...) the table's places are cue places (washes): tb:col:<c> (c = -1 the index), tb:row:<r>,
         tb:cell:<r>,<c>, tb:head */
      if (S.partName && S.spot) {
        var nm = S.partName, dx = o.dx || 0, dy = o.dy || 0, sk = o.skip || [], mv = function (b) { return G.box(b.x + dx, b.y + dy, b.w, b.h); }, so = { as: 'region', size: sz };
        for (var c = idx ? -1 : 0; c < nc; c++) S.spot(nm + ':col:' + c, mv(out.col(c).box), so);
        for (var r2 = 0; r2 < nr; r2++) {
          if (sk.indexOf(r2) >= 0) continue;
          S.spot(nm + ':row:' + r2, mv(out.row(r2).box), so);
          for (var c2 = idx ? -1 : 0; c2 < nc; c2++) S.spot(nm + ':cell:' + r2 + ',' + c2, mv(cell(r2, c2).box), so);
        }
        if (head && o.header !== false) S.spot(nm + ':head', mv(out.headerBox), so);
      }
      return bb;
    };
    return out;
  };

  /* an arrow from box a to box b, edge to edge along the line between their centres (boxes as returned by any call) */
  L.link = function (S, a, b, o) {
    o = o || {};
    var pad = o.pad == null ? 16 : o.pad;
    function edge(bx, tx, ty) {
      var dx = tx - bx.cx, dy = ty - bx.cy, hw = bx.w / 2 + pad, hh = bx.h / 2 + pad;
      if (!dx && !dy) return [bx.cx, bx.cy];
      var k = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
      return [bx.cx + dx * k, bx.cy + dy * k];
    }
    a = boxIn(a); b = boxIn(b);
    var p = edge(a, b.cx, b.cy), q = edge(b, a.cx, a.cy);
    return L.arrow(S, p[0], p[1], q[0], q[1], o);
  };

  /* math: bold KaTeX, violet, centred on y */
  function prepTex(tex, bold) { return bold ? String(tex).replace(/\\(sum|prod|int)(?![a-zA-Z])/g, '\\pmb{\\$1}') : tex; }
  L.eq = function (S, tex, x, y, o) {
    o = o || {};
    var bold = o.bold == null ? true : o.bold;
    var b = S.math(prepTex(tex, bold), x, y, { size: o.size || 72, color: isPink(S, o.color) ? 'a2' : (o.color || 'a2'), anchor: o.anchor || 'middle', baseline: o.baseline || 'middle', bold: bold, on: o.on, lint: o.lint, measure: o.measure });
    if (o.measure) return b;
    /* violet ink overprints: the math group multiplies, so math on a pink mark prints plum */
    var fos = S.svg.querySelectorAll('foreignObject'), fo = fos[fos.length - 1];
    if (fo && fo.parentNode) fo.parentNode.style.mixBlendMode = pal(S).mul;
    return b;
  };
  /* measure KaTeX the way the kernel does (same probe styles), without drawing */
  var probe = null;
  function measureTex(tex, size, bold) {
    if (bold) tex = '\\boldsymbol{' + prepTex(tex, true) + '}';
    var html = window.katex ? window.katex.renderToString(tex, { throwOnError: false, displayMode: false, output: 'html', trust: true }) : tex;
    if (!probe) { probe = document.createElement('div'); probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;line-height:1.2'; document.body.appendChild(probe); }
    probe.style.fontSize = size + 'px';
    probe.innerHTML = '<span style="display:inline-block">' + html + '<span class="fb-b" style="display:inline-block;width:0;height:0"></span></span>';
    var r = probe.firstChild.getBoundingClientRect(), b = probe.querySelector('.fb-b').getBoundingClientRect();
    return { w: r.width, h: r.height, asc: b.bottom - r.top };
  }
  /* terms sit on one shared baseline (so a lone superscript stays raised); the row is centred on (cx, cy).
     A term that starts with ^ or _ hangs on the term before it (drawn as {}^..., no gap), same as the lab look. */
  L.eqRow = function (S, terms, cx, cy, o) {
    o = o || {};
    var size = o.size || 72, gap = o.gap == null ? size * 0.1 : o.gap, bold = o.bold == null ? true : o.bold;
    var hang = terms.map(function (t, i) { return i > 0 && /^[\^_]/.test(t); });
    var src = terms.map(function (t, i) { return hang[i] ? '{}' + t : t; });
    var m = src.map(function (t) { return measureTex(t, size, bold); });
    var asc = Math.max.apply(null, m.map(function (q) { return q.asc; })), desc = Math.max.apply(null, m.map(function (q) { return q.h - q.asc; }));
    var base = cy + (asc - desc) / 2;
    var total = m.reduce(function (a, q, i) { return a + q.w + (i && !hang[i] ? gap : 0); }, 0), x = cx - total / 2;
    var list = terms.map(function (t, i) {
      if (i && !hang[i]) x += gap;
      var x0 = x, q = m[i], tx = src[i]; x += q.w;
      return { tex: t, box: G.box(x0, base - q.asc, q.w, q.h),
        draw: function (oo) {
          oo = oo || {};
          var tt0 = S.texts.length, b = L.eq(S, tx, x0, base, { size: size, anchor: 'start', baseline: 'alphabetic', color: oo.color || o.color, bold: bold, on: oo.on });
          if (terms.length > 1) {
            for (var k = tt0; k < S.texts.length; k++) S.texts[k].eqPart = true;
            if (S.svg && S.svg.querySelectorAll) {
              var fos = S.svg.querySelectorAll('foreignObject'), fo = fos[fos.length - 1];
              if (fo) fo.setAttribute('data-eq-part', '1');
            }
          }
          return b;
        } };
    });
    /* list.draw(o): every term; inside c.part('eq', ...) the terms are cue places eq:0 .. eq:n-1 */
    list.draw = function (oo) {
      var bb = null;
      list.forEach(function (it, i) {
        var b = it.draw(oo);
        bb = bb ? union(bb, b) : b;
        if (S.partName && S.spot) S.spot(S.partName + ':' + i, b, { as: 'text', size: size, math: true, eqPart: terms.length > 1, tex: it.tex });
        if (S.partName && S.svg && S.svg.querySelectorAll) {
          var fos = S.svg.querySelectorAll('foreignObject'), fo = fos[fos.length - 1];
          if (fo) fo.setAttribute('data-spot', S.partName + ':' + i);
        }
      });
      return bb;
    };
    return list;
  };

  /* a filled area: flat plate, or a halftone of the ink when tone < 1 */
  L.block = function (S, x, y, w, h, o) {
    o = o || {};
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }   /* a negative size grows the other way (as in lab) */
    if (w < 0.5 || h < 0.5) return G.box(x, y, Math.max(0, w), Math.max(0, h));
    var sd = o.seed || seedOf('bk', x, y);
    paint(S, cut(x, y, w, h, sd), o.color || 'a2', o.tone, sd, false, o.screen, true);
    return G.box(x, y, w, h);
  };
  L.unit = function (S, x, y, s, o) { o = o || {}; return L.block(S, x, y, s, s, { color: o.color || 'a2', tone: o.tone, screen: o.screen, seed: o.seed || seedOf('un', x, y) }); };

  /* a data point: one plate (a pink+violet dot would be overlap as decoration) */
  L.disc = function (S, x, y, r, o) {
    o = o || {};
    r = r || 14;
    var c = o.color || 'a2', sd = o.seed || seedOf('dc', x, y);
    if (o.hollow) {
      var w = Math.max(5, r * 0.32);
      S.circle(x, y, r - w / 2, { stroke: true, pen: penFor(S, c, w), color: isPink(S, c) ? 'a1' : 'a2', smooth: true, seed: sd, lint: false, wobble: 0.3 });
    } else paint(S, G.ellipse(x, y, r, r, Math.max(24, Math.round(r))), c, o.tone, sd, true, o.screen);
    return G.box(x - r, y - r, 2 * r, 2 * r);
  };

  /* lines: 'data' 12 px, 'thin' 5, 'guide' 4 dashed, or a number */
  L.line = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var c = o.color || 'a2', w = W(o.w), dash = o.dash || (o.w === 'guide' ? [14, 11] : null);
    var P = S.line(x1, y1, x2, y2, { pen: penFor(S, c, w, o.cap ? { cap: o.cap } : null), color: penCol(S, c), dash: dash, seed: o.seed, lint: o.lint, cue: o.cue });
    var bb = G.bbox(P);
    return G.box(bb.x - w / 2, bb.y - w / 2, bb.w + w, bb.h + w);
  };
  L.path = function (S, pts, o) {
    o = o || {};
    var c = o.color || 'a2', w = o.w === 0 || o.stroke === false ? 0 : W(o.w || 'data'), sd = o.seed || seedOf('pa', pts[0][0], pts[0][1]);
    if (o.fill) {
      var f = typeof o.fill === 'object' ? o.fill : { color: o.fill === true ? 'a2' : o.fill };
      paint(S, pts, f.color || c, f.tone, sd + 'f', o.smooth !== false, f.screen || o.screen);
    }
    if (w) S.stroke(pts, { pen: penFor(S, c, w, { cap: o.cap || 'round' }), color: penCol(S, c), close: !!o.closed, dash: o.dash || (o.w === 'guide' ? [14, 11] : null), seed: sd, lint: o.lint, wobble: o.wobble });
    var bb = G.bbox(pts);
    return G.box(bb.x - w / 2, bb.y - w / 2, bb.w + w, bb.h + w);
  };

  /* quiet axes: thin violet lines, at most 4 ticks, numbers 42 px, names 44 px (or math 60+) */
  L.axes = function (S, box, o) {
    if (o && o.measure) return axes0(S, box, o);
    return tagNew(S, function () { return axes0(S, box, o); }, 'data-plate-skip', 'axis');
  };
  function axes0(S, box, o) {
    o = o || {};
    box = boxIn(box);
    var line1 = !o.y, x = o.x || { dom: [0, 1] }, y = o.y || { dom: [0, 1] }, K = F.kit;   /* no y (or y: false) = a number line */
    if (x.at !== undefined && x.at !== 'end' && x.at !== 'under') throw new Error("L.axes: x.at is 'end' or 'under'");
    var sx = K.scale(x.dom[0], x.dom[1], box.x, box.r), sy = K.scale(y.dom[0], y.dom[1], box.b, box.y);
    if (o.measure) return { sx: sx, sy: sy, box: box };   /* scales only: draws nothing, no ink, no text */
    var aw = o.w || 5, ov = o.over == null ? 22 : o.over, tl = 14, ts = o.tickSize || 42;
    /* the axis names and tick numbers are placed by this call: they are not tested against its own axis lines */
    var s0 = S.strokes.length, tx0 = S.texts.length;
    function own() { for (var k = tx0; k < S.texts.length; k++) { S.texts[k].ownS = [s0, S.strokes.length]; S.texts[k].axis = true; } }
    /* x.at 'under': the x name centred on the box, its top 18 px below the lowest tick number (or tick mark) */
    var low = box.b + tl;
    function lowest(b) { if (b && b.b > low) low = b.b; return b; }
    function under(l) {
      var top = low + 18;
      if (l.tex) return L.eq(S, l.tex, box.cx, top, { size: l.size || 64, baseline: 'top' });
      var cap = S.measure(l, { role: 'label', size: 44, caps: false }).h;   /* a label's box starts 0.06 cap above its top */
      return L.label(S, l, box.cx, top + cap * 0.06, { size: 44, caps: false, baseline: 'top' });
    }
    function fmt(ax, v) { return ax.fmt ? ax.fmt(v) : Math.abs(v - Math.round(v)) < 1e-9 ? K.fmt(v, 0) : K.fmt(v, 1); }
    if (line1) {   /* number line: the x axis at box.b, overshooting both ends; ticks cross it; up to 11 ticks */
      if (o.xAxis !== false) L.line(S, box.x - ov, box.b, box.r + ov, box.b, { w: aw, seed: 'axx', lint: o.lint, cue: false });
      (x.ticks || []).slice(0, 11).forEach(function (v, i) {
        var px = sx(v);
        L.line(S, px, box.b - tl, px, box.b + tl, { w: 4, seed: 'tx' + i, lint: false, cue: false });
        lowest(S.text(fmt(x, v), px, box.b + tl + 14, { role: 'mono', size: ts, anchor: 'middle', baseline: 'top', color: 'a2', tex: null, blend: pal(S).mul }));
      });
      if (x.label && x.at === 'under') under(x.label);
      else if (x.label) { if (x.label.tex) L.eq(S, x.label.tex, box.r + ov + 18, box.b, { size: x.label.size || 64, anchor: 'start' }); else L.label(S, x.label, box.r + ov + 18, box.b, { size: 44, anchor: 'start', caps: false }); }
      own(); S.cueRegion();   /* the part is a figure to the cue: no mark of its own */
      return { sx: sx, sy: sy, box: box };
    }
    if (o.xAxis !== false) L.line(S, box.x - aw / 2, box.b, box.r + ov, box.b, { w: aw, seed: 'axx', lint: o.lint, cue: false });
    if (o.yAxis !== false) L.line(S, box.x, box.b + aw / 2, box.x, box.y - ov, { w: aw, seed: 'axy', lint: o.lint, cue: false });
    (x.ticks || []).slice(0, 4).forEach(function (v, i) {
      var px = sx(v);
      L.line(S, px, box.b, px, box.b + tl, { w: 3, seed: 'tx' + i, lint: false, cue: false });
      lowest(S.text(fmt(x, v), px, box.b + tl + 14, { role: 'mono', size: ts, anchor: 'middle', baseline: 'top', color: 'a2', tex: null, blend: pal(S).mul }));
    });
    (y.ticks || []).slice(0, 4).forEach(function (v, i) {
      var py = sy(v);
      L.line(S, box.x - tl, py, box.x, py, { w: 3, seed: 'ty' + i, lint: false, cue: false });
      S.text(fmt(y, v), box.x - tl - 14, py, { role: 'mono', size: ts, anchor: 'end', baseline: 'middle', color: 'a2', tex: null, blend: pal(S).mul });
    });
    function name(l, px, py, anchor) {
      if (l && l.tex) return L.eq(S, l.tex, px, py, { size: l.size || 64, anchor: anchor });
      return L.label(S, l, px, py, { size: 44, anchor: anchor, caps: false });
    }
    if (x.label && x.at === 'under') under(x.label);
    else if (x.label) name(x.label, box.r + ov + 18, box.b, 'start');
    if (y.label) name(y.label, box.x - 12, box.y - ov - 40, 'start');
    own(); S.cueRegion();   /* the part is a figure to the cue: no mark of its own (not a bundle of lines and numbers) */
    return { sx: sx, sy: sy, box: box };
  }

  /* a measured gap: a thick plate stroke with flat end bars, the name in violet beside it */
  L.gap = function (S, x, y1, y2, o) {
    o = o || {};
    var c = o.color || 'a1', w = o.w || 12, t = o.tick || 40, a = Math.min(y1, y2), b = Math.max(y1, y2), sd = o.seed || seedOf('gp', x, a);
    var bb = G.box(x - t / 2, a - 3, t, b - a + 6);
    if (b - a < 1) return bb;
    L.block(S, x - w / 2, a, w, b - a, { color: c, seed: sd });
    if (b - a > 14) { L.block(S, x - t / 2, a, t, 6, { color: c, seed: sd + 't' }); L.block(S, x - t / 2, b - 6, t, 6, { color: c, seed: sd + 'b' }); }
    if (o.label != null) {
      var left = o.side === 'left';
      var lb = L.label(S, o.label, left ? x - t / 2 - 22 : x + t / 2 + 22, (a + b) / 2, { anchor: left ? 'end' : 'start', size: o.size || 48 });
      bb = union(bb, lb);
    }
    return bb;
  };

  /* a pointer: flat plate shaft and a solid head on the same plate. w: 'data' (10), 'thin' (5) or px */
  L.arrow = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var c = o.color || 'a2', w = o.w === 'thin' ? 5 : typeof o.w === 'number' ? o.w : 10, hs = o.head || o.headSize || Math.max(34, w * 3.6), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, bend = o.bend || 0;
    if (!isFinite(x1 + y1 + x2 + y2)) throw new Error('L.arrow: a coordinate is not a number (' + [x1, y1, x2, y2].join(', ') + ')');
    var cx = (x1 + x2) / 2 - dy / len * bend * len, cy = (y1 + y2) / 2 + dx / len * bend * len, pts = [];
    for (var i = 0; i <= 32; i++) { var t = i / 32, m = 1 - t; pts.push([m * m * x1 + 2 * m * t * cx + t * t * x2, m * m * y1 + 2 * m * t * cy + t * t * y2]); }
    var shaft = G.slice(pts, 0, Math.max(1, G.len(pts) - hs * 0.8)), end = pts[pts.length - 1], pre = pts[pts.length - 4];
    var ang = Math.atan2(end[1] - pre[1], end[0] - pre[0]), sp = 0.42, sd = o.seed || seedOf('ar', x1, y1);
    var col = isPink(S, c) ? 'a1' : 'a2';
    if (shaft.length > 1) S.stroke(shaft, { pen: penFor(S, c, w), color: col, seed: sd, lint: o.lint });
    if (S.cuePaths) S.cuePaths.push({ pts: pts, w: w });   /* the film cue follows the whole arrow, tail to tip */
    var drawHead = function () {
      S.shape([end, [end[0] - hs * Math.cos(ang - sp), end[1] - hs * Math.sin(ang - sp)], [end[0] - hs * 0.78 * Math.cos(ang), end[1] - hs * 0.78 * Math.sin(ang)], [end[0] - hs * Math.cos(ang + sp), end[1] - hs * Math.sin(ang + sp)]],
        { fill: flat(S, c), stroke: false, smooth: false, seed: sd + 'h', cue: false });
    };
    if (w < 8) tagNew(S, drawHead, 'data-plate-skip', 'thin-head'); else drawHead();
    var bb = G.bbox(pts.concat([[end[0] - hs, end[1] - hs], [end[0] + hs * 0.2, end[1] + hs * 0.2]]));
    return G.box(bb.x, bb.y, bb.w, bb.h);
  };

  /* "look here": a pink plate under the subject, drifted by MIS like every pink plate. Call it before the subject. */
  L.mark = function (S, b, o) {
    return tagNew(S, function () { return mark0(S, b, o); }, 'data-plate-skip', 'mark');
  };
  function mark0(S, b, o) {
    o = o || {};
    var c = o.color || 'hi', sd = o.seed || 'mk';
    if (b.w == null) {   /* circle { cx, cy, r } or { x, y, r } */
      var cx = b.cx != null ? b.cx : b.x, cy = b.cy != null ? b.cy : b.y, r = b.r + (o.pad == null ? Math.max(12, b.r * 0.55) : o.pad);
      paint(S, G.ellipse(cx + MIS[0], cy + MIS[1], r, r, 48), c, o.tone, sd + Math.round(cx), true, o.screen);
      return G.box(cx - r + MIS[0], cy - r + MIS[1], 2 * r, 2 * r);
    }
    var p = o.pad == null ? 18 : o.pad;
    b = boxIn(b);
    return L.block(S, b.x - p + MIS[0], b.y - p + MIS[1], b.w + 2 * p, b.h + 2 * p, { color: c, tone: o.tone, screen: o.screen, seed: sd + Math.round(b.x) });
  }

  /* a plate bar under the lower part of a number or word (pink plate: where it meets the numeral's own pink plate it
     stays one pink; the violet numeral multiplies over it to plum) */
  L.under = function (S, b, o) {
    return tagNew(S, function () { return under0(S, b, o); }, 'data-plate-skip', 'under');
  };
  function under0(S, b, o) {
    o = o || {};
    b = boxIn(b);
    var c = o.color || 'a1', padX = Math.max(14, b.w * 0.05), h = Math.max(16, b.h * (o.k || 0.24));
    var x = b.x - padX, y = b.b - h * 0.62, w = b.w + 2 * padX, sd = o.seed || seedOf('ud', b.x, b.b);
    var pts = cut(x, y, w, h, sd);
    S.shape(pts, { fill: flat(S, c), stroke: false, smooth: false, seed: sd });
    return G.box(x, y, w, h);
  }

  /* one whole = 10 x 10 cells, filled row by row; each cell one ink state, so the counts can be counted.
     A wider gutter after every fifth row and column. */
  /* square cells, shared by L.whole and L.cells: items [{ x, y, s, color, tone, seed, key }], drawn group by group in
     the order of `keys` (each group one ink state, so its cells share one plate group; pink groups come first) */
  function drawCells(S, items, keys) {
    keys.forEach(function (key) {
      items.forEach(function (it) { if (it.key === key) L.block(S, it.x, it.y, it.s, it.s, it.tone == null ? { color: it.color, seed: it.seed } : { color: it.color, tone: it.tone, screen: it.screen, seed: it.seed }); });
    });
  }
  L.whole = function (S, x, y, size, counts, o) {
    o = o || {};
    var cols = o.colors || ['a1', 'a2', 'a3'], g = o.gap || Math.max(4, size * 0.011), g5 = g * 2.6;
    var cell = (size - 8 * g - g5) / 10, state = [], k = 0, i, j, items = [], keys = [-1];
    var parts = [];
    counts.forEach(function (n, s) { n = Math.max(0, Math.round(n)); var first = k; for (var q = 0; q < n && k < 100; q++) state[k++] = s; parts.push({ count: n, first: first, last: k - 1, box: null }); keys.push(s); });
    function at(i) { return i * (cell + g) + (i >= 5 ? g5 - g : 0); }
    for (k = 0; k < 100; k++) {
      var st = state[k] == null ? -1 : state[k];
      i = Math.floor(k / 10); j = k % 10;
      var cx = x + at(j), cy = y + at(i);
      items.push(st < 0 ? { x: cx, y: cy, s: cell, color: 'a2', tone: 0.13, seed: 'wh' + k, key: -1 } : { x: cx, y: cy, s: cell, color: cols[st] || 'a2', seed: 'wh' + k, key: st });
      if (st >= 0) parts[st].box = L.union(parts[st].box, G.box(cx, cy, cell, cell));
    }
    drawCells(S, items, keys);   /* by state: each plate's cells share one group */
    var out = G.box(x, y, size, size);
    out.parts = parts; out.cell = cell;   /* same return shape as the lab look */
    return out;
  };

  /* a letter tile (a base, a token): centred on (x, y), size wide, 1.2 * size high */
  L.letter = function (S, ch, x, y, o) {
    o = o || {};
    var size = o.size || 160, c = o.color || (S.theme.bases && S.theme.bases[ch]) || 'a2', tone = o.tone;
    if (c === 'a3' && tone == null) tone = 0.3;
    var w = size, h = size * 1.2, bx = x - w / 2, by = y - h / 2, sd = o.seed || ('lt' + ch + Math.round(x));
    paint(S, cut(bx, by, w, h, sd), c, tone, sd, false, o.screen);
    var fs = size * 0.98, lo = { role: 'num', size: fs, anchor: 'middle', baseline: 'middle', caps: true };
    if (tone != null && tone < 1) S.text(ch, x, y, Object.assign(lo, { color: 'a2', tex: 'inkBigV', blend: null, on: o.screen ? C.mix(pal(S).paper, pal(S).ink, Math.min(0.9, tone)) : washOn(S, c, washTone(Math.min(0.9, tone))) }));
    else if (isPink(S, c) && !pal(S).night) S.text(ch, x, y, Object.assign(lo, { color: 'a2', tex: 'inkBigV', blend: 'multiply', on: PINK }));
    else S.text(ch, x, y, Object.assign(lo, { color: 'paper', tex: null, blend: null, on: isPink(S, c) ? PINK : c === 'mix' || c === 'plum' ? pal(S).plum : pal(S).ink }));
    return G.box(bx, by, w, h);
  };

  /* ------------------------------------------------------------------ geometry calls
     Angles in degrees, 0 = to the right, positive = counter-clockwise as seen on screen (same as Fable.geo.turn).
     Points are [[x, y], ...], as L.path takes. Fills are plates with hand-cut corners, never outlined. */
  function dirOf(deg) { var a = deg * Math.PI / 180; return [Math.cos(a), -Math.sin(a)]; }
  function arcPts(cx, cy, r, a0, a1, step) {
    var n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (step || 2))), out = [];
    for (var i = 0; i <= n; i++) { var d = dirOf(a0 + (a1 - a0) * i / n); out.push([cx + r * d[0], cy + r * d[1]]); }
    return out;
  }
  /* corners a little off true (about a pixel), seeded, like the cut of a block */
  function rough(pts, seed) {
    var bb = G.bbox(pts), r = rngOf(seed), j = Math.min(1.4, Math.min(bb.w, bb.h) * 0.04);
    return pts.map(function (p) { return [p[0] + (r() - 0.5) * j, p[1] + (r() - 0.5) * j]; });
  }
  function padBox(bb, p) { return G.box(bb.x - p, bb.y - p, bb.w + 2 * p, bb.h + 2 * p); }
  /* a name for a length or an angle: a string = violet label (caps off), { tex } = bold math */
  function nameSize(S, text, size) {
    if (text && text.tex) { var m = measureTex(text.tex, size, true); return { w: m.w, h: m.h }; }
    var q = S.measure(String(text), { role: 'label', size: size, caps: false, tracking: 0 }); return { w: q.w, h: q.h * 1.1 };
  }
  function nameAt(S, text, x, y, size, o) {
    if (text && text.tex) return L.eq(S, text.tex, x, y, { size: size, on: o && o.on });
    return L.label(S, String(text), x, y, { size: size, caps: false, tracking: 0, on: o && o.on });
  }
  /* centre a name of size m at distance d beyond point (px, py) along unit (ux, uy), so its near edge is d away */
  function beyond(px, py, ux, uy, d, m) { var k = d + m.w / 2 * Math.abs(ux) + m.h / 2 * Math.abs(uy); return [px + ux * k, py + uy * k]; }

  /* a flat filled polygon, no outline: triangles, tilted squares, parallelograms. mix = both plates (plum). */
  L.poly = function (S, pts, o) {
    o = o || {};
    if (!pts || pts.length < 3) return pts && pts.length ? G.box(pts[0][0], pts[0][1], 0, 0) : G.box(0, 0, 0, 0);
    var sd = o.seed || seedOf('po', pts[0][0], pts[0][1]), bb = G.bbox(pts);
    if (bb.w < 0.5 && bb.h < 0.5) return G.box(bb.x, bb.y, bb.w, bb.h);
    paint(S, rough(pts, sd), o.color || 'a2', o.tone, sd, false, o.screen);
    return G.box(bb.x, bb.y, bb.w, bb.h);
  };

  /* a grid of square cells of side s from the top-left (x, y), cols x rows. fill(c, r) -> null (default colour and
     tone), { color, tone } or false (no cell). Returns the grid box plus cell(c, r), cols, rows, s, gap, pitch. */
  L.cells = function (S, x, y, cols, rows, s, o) {
    o = o || {};
    var gap = o.gap == null ? Math.max(4, Math.round(s * 0.12)) : o.gap, pitch = s + gap, items = [], keys = [], pre = o.seed || seedOf('ce', x, y);
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var f = o.fill ? o.fill(c, r) : null;
      if (f === false) continue;
      var col = (f && f.color) || o.color || 'a2', tone = f && f.tone !== undefined ? f.tone : o.tone, scn = (f && f.screen) || o.screen, key = col + '|' + (tone == null ? 1 : tone) + '|' + (scn ? JSON.stringify(scn) : '');
      if (keys.indexOf(key) < 0) keys.push(key);
      items.push({ x: x + c * pitch, y: y + r * pitch, s: s, color: col, tone: tone == null ? undefined : tone, screen: scn, seed: pre + ':' + c + ',' + r, key: key });
    }
    /* pink groups first (light ink first), then the rest in the order they appear */
    keys.sort(function (a, b) { return (isPink(S, b.split('|')[0]) ? 1 : 0) - (isPink(S, a.split('|')[0]) ? 1 : 0); });
    drawCells(S, items, keys);
    var out = G.box(x, y, cols * pitch - gap, rows * pitch - gap);
    out.cols = cols; out.rows = rows; out.s = s; out.gap = gap; out.pitch = pitch;
    out.cell = function (c, r) { return G.box(x + c * pitch, y + r * pitch, s, s); };
    return out;
  };

  /* a stroked arc (a circle when a1 - a0 >= 360). w: 'data' 12, 'thin' 5, 'guide' 4 dashed, or px */
  L.arc = function (S, cx, cy, r, a0, a1, o) {
    o = o || {};
    var c = o.color || 'ink', w = W(o.w || 'data'), full = Math.abs(a1 - a0) >= 360, dash = o.dash || (o.w === 'guide' ? [14, 11] : null);
    if (Math.abs(a1 - a0) < 0.5 || r < 1) return G.box(cx + r * Math.cos(a0 * Math.PI / 180), cy - r * Math.sin(a0 * Math.PI / 180), 0, 0);
    var pts = full ? arcPts(cx, cy, r, a0, a0 + 360).slice(0, -1) : arcPts(cx, cy, r, a0, a1);
    var sd = o.seed || seedOf('ac', cx + r, cy);
    S.stroke(pts, { pen: penFor(S, c, w), color: penCol(S, c), close: full, dash: dash, seed: sd, lint: o.lint, wobble: o.wobble });
    return padBox(G.bbox(pts), w / 2);
  };

  /* a filled wedge between two directions at (cx, cy), from a0 to a1 (degrees). right: a small square corner mark.
     label: a number string (or { tex }) on the bisector, just outside the wedge. Returns the union box. */
  L.angle = function (S, cx, cy, a0, a1, o) {
    o = o || {};
    var r = o.r || 90, c = o.color || 'a1', sd = o.seed || seedOf('an', cx, cy), pts, reach;
    if (o.right) {
      var k = r * 0.5, u = dirOf(a0), v = dirOf(a1);
      pts = [[cx, cy], [cx + u[0] * k, cy + u[1] * k], [cx + (u[0] + v[0]) * k, cy + (u[1] + v[1]) * k], [cx + v[0] * k, cy + v[1] * k]];
      reach = k * Math.hypot(u[0] + v[0], u[1] + v[1]);
      paint(S, rough(pts, sd), c, o.tone, sd, false, o.screen);
    } else {
      reach = r;
      if (Math.abs(a1 - a0) < 0.5) pts = [[cx, cy]];
      else { pts = [[cx, cy]].concat(arcPts(cx, cy, r, a0, a1)); paint(S, pts, c, o.tone, sd, false, o.screen); }
    }
    var bb = pts.length > 1 ? G.bbox(pts) : G.box(cx, cy, 0, 0), out = G.box(bb.x, bb.y, bb.w, bb.h);
    if (o.label != null && o.label !== '') {
      var size = o.size || 56, m = nameSize(S, o.label, size), b = dirOf((a0 + a1) / 2), at = beyond(cx, cy, b[0], b[1], reach + (o.gap == null ? 16 : o.gap), m);
      out = union(out, nameAt(S, o.label, at[0], at[1], size));
    }
    return out;
  };

  /* names a length: short end ticks and a thin line beside the segment, the text centred beyond them (never rotated).
     side 1 = left of the direction (x1, y1) -> (x2, y2), -1 = right. off = gap from the segment to the text's near edge. */
  L.dim = function (S, x1, y1, x2, y2, text, o) {
    o = o || {};
    var side = o.side === -1 ? -1 : 1, off = o.off == null ? 46 : o.off, size = o.size || 56, c = o.color || 'ink';
    var dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = uy * side, ny = -ux * side;
    var sd = o.seed || seedOf('dm', x1, y1), out = G.box(Math.min(x1, x2), Math.min(y1, y2), Math.abs(dx), Math.abs(dy));
    var ds0 = S.strokes.length;
    if (o.ticks !== false && len > 8) {
      var t0 = 8, t1 = Math.max(t0 + 10, Math.min(34, off - 10)), lm = (t0 + t1) / 2, tw = 5;
      [[x1, y1], [x2, y2]].forEach(function (p, i) {
        out = union(out, L.line(S, p[0] + nx * t0, p[1] + ny * t0, p[0] + nx * t1, p[1] + ny * t1, { color: c, w: tw, seed: sd + 't' + i }));
      });
      out = union(out, L.line(S, x1 + nx * lm + ux * tw / 2, y1 + ny * lm + uy * tw / 2, x2 + nx * lm - ux * tw / 2, y2 + ny * lm - uy * tw / 2, { color: c, w: 4, seed: sd + 'l' }));
    }
    if (text != null && text !== '') {
      var m = nameSize(S, text, size), at = beyond((x1 + x2) / 2, (y1 + y2) / 2, nx, ny, off, m), dt0 = S.texts.length;
      out = union(out, nameAt(S, text, at[0], at[1], size));
      for (var dk = dt0; dk < S.texts.length; dk++) S.texts[dk].ownS = [ds0, S.strokes.length];   /* the name sits by its own line on purpose */
    }
    return out;
  };

  /* a flat bracket from (x1, y1) to (x2, y2): two short legs, a bar and a small point at its middle; the label beyond
     the point. side 1 = left of the direction (above a left-to-right number line), -1 = right. */
  L.brace = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var side = o.side === -1 ? -1 : 1, D = o.depth || 28, th = o.w || 8, c = o.color || 'ink', g0 = 6, tip = Math.min(16, D * 0.6), tw = 18;
    var dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = uy * side, ny = -ux * side, m = len / 2;
    function P(u, n) { return [x1 + ux * u + nx * n, y1 + uy * u + ny * n]; }
    var sd = o.seed || seedOf('br', x1, y1), pts;
    if (len > 2 * th + 2 * tw) pts = [P(0, g0), P(0, D + th), P(m - tw, D + th), P(m, D + th + tip), P(m + tw, D + th), P(len, D + th), P(len, g0), P(len - th, g0), P(len - th, D), P(th, D), P(th, g0)];
    else pts = [P(0, g0), P(0, D + th), P(len, D + th), P(len, g0), P(len - th, g0), P(len - th, D), P(th, D), P(th, g0)];
    paint(S, rough(pts, sd), c, o.tone, sd, false, o.screen);
    var bb = G.bbox(pts), out = G.box(bb.x, bb.y, bb.w, bb.h);
    if (o.label != null && o.label !== '') {
      var size = o.size || 56, ms = nameSize(S, o.label, size), mid = P(m, D + th + tip), at = beyond(mid[0], mid[1], nx, ny, o.gap == null ? 14 : o.gap, ms);
      out = union(out, nameAt(S, o.label, at[0], at[1], size));
    }
    return out;
  };

  /* ------------------------------------------------------------------ real things and the medium around them
     A figure is a real thing drawn as itself: plates of the two inks, cuts in paper, a shaded side, a surface. A
     medium is what moves around or through it: air, water, blood, a current, a signal. Both are pure functions of
     their arguments (pass c.now, the scene clock, as t), so any frame renders alone. */
  function outlineD(pts, smooth) { return smooth === false ? G.poly(pts, true) : G.smooth(G.resample(pts, 14, true), true); }
  function inPoly(pts, x, y) {
    var c = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function boxOf(pts) { var bb = G.bbox(pts); return G.box(bb.x, bb.y, bb.w, bb.h); }
  function curFrame() { var f = FIGS[FIGS.length - 1]; return f ? f.P : G.frame(0, 0, 1, 0); }
  var n1 = function (v) { return Math.round(v * 10) / 10; };
  function polyD(pts) { return 'M' + pts.map(function (p) { return n1(p[0]) + ' ' + n1(p[1]); }).join('L'); }
  /* many strokes as ONE path element (one group, one grain filter): d = path data, c = role, w = px */
  function strokeRaw(S, d, c, w, bb, cap) {
    if (!d) return;
    var ko = isKo(c), col = ko ? koOf(S) : S.col(isPink(S, c) ? 'a1' : 'a2');
    S.raw('<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + n1(w) + '" stroke-linecap="' + (cap || 'round') + '" stroke-linejoin="round"/>',
      { tex: ko ? null : tex(S, c), blend: ko ? 'normal' : blendOf(S, c), bb: { x: bb.x - w, y: bb.y - w, w: bb.w + 2 * w, h: bb.h + 2 * w } });
  }
  function fillRaw(S, d, c, bb) {
    if (!d) return;
    var ko = isKo(c), col = ko ? koOf(S) : S.col(isPink(S, c) ? 'a1' : 'a2');
    S.raw('<path d="' + d + '" fill="' + col + '"/>', { tex: ko ? null : tex(S, c), blend: ko ? 'normal' : blendOf(S, c), bb: bb });
  }
  function circleD(x, y, r) { return 'M' + n1(x - r) + ' ' + n1(y) + 'a' + n1(r) + ' ' + n1(r) + ' 0 1 0 ' + n1(2 * r) + ' 0a' + n1(r) + ' ' + n1(r) + ' 0 1 0 ' + n1(-2 * r) + ' 0'; }

  /* L.figure(S, name, { x, y, k, turn }, function (P) {...}) : one real thing, drawn in its own units and placed by a
     pose. P = Fable.geo.frame of the pose: L.path(S, P(pts), ...), widths as P.len(v). Inside it every shape takes its
     grain and cut from its place in the draw order, so the thing looks the same in every scene, at every size, while
     it moves and turns. Its filled shapes are kept clear of text by the check (textOnFigure); a name drawn inside
     the function is the figure's own. Returns the box of everything drawn. */
  L.figure = function (S, name, pose, fn) {
    if (typeof pose === 'function') { fn = pose; pose = null; }
    if (typeof name !== 'string' || !name) throw new Error("L.figure: give the figure a name: L.figure(S, 'ball', { x, y, k, turn }, function (P) {...})");
    if (typeof fn !== 'function') throw new Error('L.figure("' + name + '"): the last argument is the function that draws it');
    pose = pose || {};
    var P = G.frame(pose.x || 0, pose.y || 0, pose.k == null ? 1 : pose.k, pose.turn || 0), t0 = S.texts.length, stop = S.track(), bb;
    FIGS.push({ id: name, n: 0, P: P });
    try { fn(P); } finally { FIGS.pop(); bb = stop(); }
    for (var k = t0; k < S.texts.length; k++) if (!S.texts[k].fig) S.texts[k].fig = name;
    return bb || G.box(P.x, P.y, 0, 0);
  };

  /* L.within(S, pts, function () {...}, { smooth }) : everything drawn in the function is cut to the outline pts: the
     seam that stops at the edge of the ball, the grain of a plank, the shade of a form, the view through a window.
     smooth: false for an outline of straight cuts. Lines drawn inside belong to the surface (not tested against
     text); the outline itself is kept clear of text. */
  var withinN = 0;
  L.within = function (S, pts, fn, o) {
    o = o || {};
    if (!pts || pts.length < 3) return G.box(0, 0, 0, 0);
    var f = FIGS[FIGS.length - 1], id = f ? f.id : 'within' + (++withinN), s0 = S.strokes.length, t0 = S.texts.length, bb = boxOf(pts);
    if (!f && !WITHIN && S.solids) S.solids.push({ pts: pts, fig: id });
    skipGroup(S.push({ clip: outlineD(pts, o.smooth) }));
    WITHIN++;
    try { S.quiet(fn, bb); } finally { WITHIN--; S.pop(); }
    S.strokes.length = Math.min(S.strokes.length, s0);
    for (var k = t0; k < S.texts.length; k++) if (!S.texts[k].fig) S.texts[k].fig = id;
    return bb;
  };

  /* ---- surfaces: the engraver's marks.
     A surface is told by LINE, as on an engraved plate or a woodcut: fine, even marks of one weight, laid in a
     pattern that belongs to the material (the flow of wood grain, the stipple of stone, the weave of cloth, the lines
     that follow a form). Light is told the same way: with `grade` the marks swell on the dark side of the form and
     die out towards the light, so a sphere reads as round with no cartoon highlight. Nothing is scribbled, nothing is
     scattered: every mark sits in a rhythm. All marks of one call print as ONE filled path through the grain of
     their plate (inkP / inkV), or, cut out in paper, through the ragged knock-out grain. */
  var MINW = 0.9;                                           /* px: a mark thinner than this is not printed */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  /* a ribbon along pts (stage px), w wide at its fullest, thin at both ends. sharp: 0.1 = blunt .. 0.8 = a needle */
  function taperD(pts, w, sharp) {
    var n = pts.length;
    if (n < 2 || !(w > 0)) return '';
    var N = G.normals(pts), lf = [], rt = [];
    for (var i = 0; i < n; i++) {
      var u = i / (n - 1), hw = Math.max(0.3, w / 2 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.03 + 0.94 * u))), sharp));
      lf.push([pts[i][0] + N[i][0] * hw, pts[i][1] + N[i][1] * hw]);
      rt.push([pts[i][0] - N[i][0] * hw, pts[i][1] - N[i][1] * hw]);
    }
    return G.smooth(lf) + G.smooth(rt.reverse(), false, 'L') + 'Z';
  }
  /* a ribbon along pts whose width at point i is ws[i] px: the engraved line. It is cut wherever the width falls
     under MINW (a line that dies out towards the light) */
  function ribbonD(pts, ws) {
    var d = '', i0 = -1, n = pts.length;
    function run(a, b) {
      if (b - a < 1) return;
      var seg = pts.slice(a, b + 1), N = G.normals(seg), lf = [], rt = [];
      for (var j = 0; j < seg.length; j++) {
        var hw = ws[a + j] / 2;
        lf.push([seg[j][0] + N[j][0] * hw, seg[j][1] + N[j][1] * hw]);
        rt.push([seg[j][0] - N[j][0] * hw, seg[j][1] - N[j][1] * hw]);
      }
      d += polyD(lf) + 'L' + polyD(rt.reverse()).slice(1) + 'Z';
    }
    for (var i = 0; i < n; i++) {
      if (ws[i] >= MINW) { if (i0 < 0) i0 = i; }
      else if (i0 >= 0) { run(i0, i - 1); i0 = -1; }
    }
    if (i0 >= 0) run(i0, n - 1);
    return d;
  }
  /* one stipple dot: a small six-sided grain, never a vector circle */
  function dotD(x, y, rad, rnd) {
    var a0 = rnd() * 6.283, out = [];
    for (var i = 0; i < 6; i++) { var a = a0 + 1.0472 * i, q = rad * (0.88 + rnd() * 0.24); out.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
    return polyD(out) + 'Z';
  }
  /* one grain of grit: an irregular polygon of 4 to 6 corners round (x, y) (the fleck of a glint) */
  function gritD(x, y, rad, rnd) {
    var k = 4 + Math.floor(rnd() * 3), a0 = rnd() * 6.283, out = [];
    for (var i = 0; i < k; i++) { var a = a0 + 6.283 * (i + (rnd() - 0.5) * 0.5) / k, q = rad * (0.6 + rnd() * 0.6); out.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
    return polyD(out) + 'Z';
  }
  /* all the marks of one surface as ONE filled path, on its plate's grain; 'paper' = cut out of the ink */
  function markRaw(S, d, c, bb) {
    if (!d) return;
    var ko = isKo(c);
    S.raw('<path d="' + d + '" fill="' + (ko ? koOf(S) : S.col(isPink(S, c) ? 'a1' : 'a2')) + '"/>', { tex: ko ? 'knock' : tex(S, c), blend: ko ? 'normal' : blendOf(S, c), bb: bb });
  }
  /* how dark a point of a form is: 0 on the edge that faces the light, 1 on the edge away from it (stage points) */
  function darkOf(pts, light) {
    var d = dirOf(light == null ? 135 : light), lo = Infinity, hi = -Infinity;
    pts.forEach(function (p) { var q = p[0] * d[0] + p[1] * d[1]; if (q < lo) lo = q; if (q > hi) hi = q; });
    var span = (hi - lo) || 1;
    return function (x, y) { var u = clamp((hi - (x * d[0] + y * d[1])) / span, 0, 1); return u * u * (3 - 2 * u); };
  }
  /* how far the outline reaches from (cx, cy) along the angle a (radians, screen: y down) */
  function reach(pts, cx, cy, a) {
    var dx = Math.cos(a), dy = Math.sin(a), best = 0;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var ax = pts[j][0] - cx, ay = pts[j][1] - cy, ex = pts[i][0] - pts[j][0], ey = pts[i][1] - pts[j][1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      var t = (ax * ey - ay * ex) / den, s = (ax * dy - ay * dx) / den;
      if (t > best && s >= 0 && s <= 1) best = t;
    }
    return best;
  }

  /* L.shade(S, pts, { light: 135, depth: 0.16, color: 'a2', kind: 'flat' | 'lines', tone, gap, w, smooth }) : the side of a
     form that faces away from the light, printed in the OTHER ink over the form's plate, so it comes out plum: a2 on
     a pink form (default), a1 on a violet one. light = the direction the light comes from, in degrees (135 = upper
     left). depth = how wide the dark side is, as a share of the form's smaller side.
       'flat'  (default) a hard edge, like cut paper; tone < 1 prints it as a thin wash
       'lines' engraved: fine lines that follow the form, heavy at the dark edge and dying out towards the light
               (gap = their spacing in px, w = their weight). Quieter; use it on a form that carries no L.texture */
  L.shade = function (S, pts, o) {
    o = o || {};
    if (!pts || pts.length < 3) return G.box(0, 0, 0, 0);
    var bb = boxOf(pts), side = Math.min(bb.w, bb.h), m = side * (o.depth == null ? 0.16 : o.depth), d = dirOf(o.light == null ? 135 : o.light), c = o.color || 'a2';
    var sd = o.seed || seedOf('sh', bb.x, bb.y);
    if (o.kind === 'lines') {
      var gap = o.gap == null ? clamp(side * 0.035, 6.5, 12) : Math.max(4, o.gap), w = o.w == null ? Math.max(2.4, gap * 0.36) : o.w;
      var cen = G.centroid(pts), ring = G.resample(pts, Math.max(4, side * 0.03), true), n = Math.max(1, Math.floor(m * 1.9 / gap)), dd = '', dk = darkOf(pts, o.light);
      ring.push(ring[0]);
      for (var i = 0; i < n; i++) {
        var f = 1 - (i + 0.5) * gap / (side / 2), fall = 1 - i / n;
        if (f < 0.1) break;
        var rp = ring.map(function (p) { return [cen[0] + (p[0] - cen[0]) * f, cen[1] + (p[1] - cen[1]) * f]; });
        /* each line lives where the form is darker than its own threshold: the inner lines are shorter and finer */
        dd += ribbonD(rp, rp.map(function (p) { var s = dk(p[0], p[1]), lim = 0.5 + 0.4 * (i / n); return w * (0.45 + 0.55 * fall) * clamp((s - lim) / 0.22, 0, 1); }));
      }
      skipGroup(S.push({ clip: outlineD(pts, o.smooth) }));
      try { S.quiet(function () { S.raw('<path d="' + dd + '" fill="' + S.col(isPink(S, c) ? 'a1' : 'a2') + '"/>', { tex: tex(S, c), blend: pal(S).mul, bb: bb }); }, bb); } finally { S.pop(); }
      return bb;
    }
    var lit = pts.map(function (p) { return [p[0] + d[0] * m, p[1] + d[1] * m]; }), pad = 6;
    var frame = 'M' + n1(bb.x - pad) + ' ' + n1(bb.y - pad) + 'h' + n1(bb.w + 2 * pad) + 'v' + n1(bb.h + 2 * pad) + 'h' + n1(-bb.w - 2 * pad) + 'Z';
    var spec = o.tone != null && o.tone < 1 ? screen(S, c, o.tone, o.screen) : { kind: 'flat', color: isPink(S, c) ? 'a1' : 'a2', tex: tex(S, c) };
    spec.blend = pal(S).mul; spec.rule = 'evenodd';
    skipGroup(S.push({ clip: outlineD(pts, o.smooth) }));
    try { S.quiet(function () { S.fill({ d: frame + outlineD(lit, o.smooth), bb: { x: bb.x - pad, y: bb.y - pad, w: bb.w + 2 * pad, h: bb.h + 2 * pad } }, spec, { seed: sd }); }, bb); }
    finally { S.pop(); }
    return bb;
  };

  /* L.shine(S, pts, { light: 135, kind: 'glint' | 'rim', size: 0.18, at: 0.55, fleck: false }) : light caught by a smooth
     surface, cut out of the ink in paper, as a printer would leave it: ragged at the edge, a little ink still showing.
     glint = ONE slim sliver that follows the form on the side towards the light (polished leather, glass, a wet
     leaf, an eye); at = how far out from the middle (0..1); fleck: true adds a small grain beyond its end. rim = a
     hairline of light just inside the lit edge (metal, a bubble). Only for a surface that is truly glossy, wet or
     metal: a matte or rough surface (stone, wood, cloth, a cell) gets no shine; give it L.texture instead. */
  L.shine = function (S, pts, o) {
    o = o || {};
    if (!pts || pts.length < 3) return G.box(0, 0, 0, 0);
    var bb = boxOf(pts), side = Math.min(bb.w, bb.h), d = dirOf(o.light == null ? 135 : o.light), size = o.size == null ? 0.18 : o.size, sd = o.seed || seedOf('sn', bb.x, bb.y);
    var cen = G.centroid(pts), rnd = rngOf(sd), la = Math.atan2(d[1], d[0]), rim = o.kind === 'rim';
    function off(p) { var a = Math.atan2(p[1] - cen[1], p[0] - cen[0]) - la; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); }
    /* the run of the outline, scaled by f about the middle, that lies within `half` radians of the light */
    function arcOf(f, half) {
      var ring = G.resample(G.scale(pts, cen[0], cen[1], f), Math.max(1.5, side * 0.012), true), n = ring.length, i0 = 0, i, best = 9;
      for (i = 0; i < n; i++) { var q = off(ring[i]); if (q < best) { best = q; i0 = i; } }
      var lo = i0, hi = i0, arc = [];
      while (hi - lo < n - 1 && off(ring[(hi + 1) % n]) < half) hi++;
      while (hi - lo < n - 1 && off(ring[(lo - 1 + n) % n]) < half) lo--;
      for (i = lo; i <= hi; i++) arc.push(ring[(i + n) % n]);
      return arc.length > 2 ? arc : [ring[i0], ring[(i0 + 1) % n], ring[(i0 + 2) % n]];
    }
    skipGroup(S.push({ clip: outlineD(pts, o.smooth) }));
    try {
      S.quiet(function () {
        var dd = '';
        if (rim) dd = taperD(arcOf(0.9, clamp(size * 5.2, 0.4, 1.5)), Math.max(2.6, side * size * 0.13), 0.5);
        else {
          var at = clamp(o.at == null ? 0.55 : o.at, 0.15, 0.95), th = Math.max(3, side * size * 0.2), arc = arcOf(at, clamp(size * 1.25 / at, 0.15, 1.2));
          dd = taperD(arc, th, 0.6);
          if (o.fleck) { var e = arc[arc.length - 1], f = arc[arc.length - 2], tx = e[0] - f[0], ty = e[1] - f[1], tl = Math.hypot(tx, ty) || 1; dd += gritD(e[0] + tx / tl * th * 2.2, e[1] + ty / tl * th * 2.2, th * 0.5, rnd); }
        }
        markRaw(S, dd, 'paper', bb);
      }, bb);
    } finally { S.pop(); }
    return bb;
  };

  /* L.texture(S, pts, kind, { color: 'paper', gap, w, size, n, angle, grade, light: 135, seed, ... }) : what a surface is
     like to the touch, engraved inside the outline pts and fixed to it (it moves and turns with its figure).
       'grain'   long lines along `angle` that flow together, a heavier one now and then; knots: n | [[fx, fy], ...]
                 bends them round an eye (wood). No knot: muscle, hair, brushed metal, water
       'hatch'   even parallel lines along `angle`, `gap` apart; cross: true | degrees adds a second set: a shaded face,
                 layers, slate, a ploughed field
       'stipple' fine dots in an even scatter (n = how many, size = their radius): stone, sand, skin, pores, granules
       'weave'   short over-and-under dashes on a grid of `gap`: cloth, canvas, a basket; folds: n = soft folds across it
       'contour' lines that follow the outline inward, each finer than the last (n = how many, default 3; a large n
                 fills the form): the inner edge of a membrane, the rings of a shell, the turned face of a metal ball
       'rays'    ticks that point at the middle (n, from: 0.5, to: 0.86 of the way out): a cut fruit, an iris, a cell
       'scuff'   short fine creases that turn together (size = their length, spread = how far they turn): worn
                 leather, bark, rust, wrinkled skin
     grade: 0..1 (default 0) lets the light model the form: ink marks swell towards the dark side and die out towards
     the light (paper marks the other way round); light = where it comes from. Marks are fine and even: about 2 to 4
     px wide, 7 px or more apart, nothing finer (that would shimmer on video). color 'paper' cuts them out of the ink;
     'a1' / 'a2' prints them. Sizes in px; the defaults follow the size of the outline. */
  L.texture = function (S, pts, kind, o) {
    o = o || {};
    if (!pts || pts.length < 3) return G.box(0, 0, 0, 0);
    var P = curFrame(), loc = pts.map(function (p) { return P.inv(p[0], p[1]); }), lb = boxOf(loc), bb = boxOf(pts), k = P.k;
    var side = Math.min(lb.w, lb.h), sidePx = side * k, c = o.color || 'paper', ko = isKo(c), r = rngOf(o.seed || seedOf('tx', lb.x, lb.y)), ang = (o.angle || 0) * Math.PI / 180, d = '';
    if (!(side > 1e-6)) return bb;
    var grade = clamp(o.grade == null ? 0 : +o.grade, 0, 1), dk = grade ? darkOf(pts, o.light) : null;
    function at(x, y) { return P.pt(x, y); }
    /* the weight of a mark at the stage point q: 1 with no grade; with it, 0 .. 2 across the form */
    function wt(q) { if (!grade) return 1; var s = dk(q[0], q[1]); return Math.max(0, 1 + grade * (2 * (ko ? 1 - s : s) - 1)); }
    function inB(x, y, pad) { return x > lb.x - pad && x < lb.r + pad && y > lb.y - pad && y < lb.b + pad; }
    var ux = Math.cos(ang), uy = -Math.sin(ang), vx = -uy, vy = ux, R = Math.hypot(lb.w, lb.h) / 2;
    kind = kind || 'scuff';

    if (kind === 'stipple') {
      var sp = o.n ? Math.sqrt(lb.w * lb.h / (Math.max(1, o.n) * 1.15)) : clamp(sidePx * 0.036, 7, 13) / k;
      var rad = (o.size == null ? clamp(sidePx * 0.009, 1.5, 2.4) : Math.max(1, o.size)) / k, row = 0;
      for (var gy = lb.y + sp * 0.5; gy < lb.b; gy += sp * 0.866, row++) for (var gx = lb.x + (row % 2 ? sp : sp * 0.5); gx < lb.r; gx += sp) {
        var x = gx + (r() - 0.5) * sp * 0.55, y = gy + (r() - 0.5) * sp * 0.55, v = r(), v2 = r(), g = at(x, y), f = wt(g) / 2;
        if (!inPoly(loc, x, y) || (grade && v > 1 - grade + grade * Math.pow(f * 1.15, 1.4))) continue;
        d += dotD(g[0], g[1], rad * k * (0.85 + 0.3 * v2) * (grade ? 0.8 + 0.45 * f : 1), r);
      }
    } else if (kind === 'scuff') {
      var size = (o.size == null ? clamp(sidePx * 0.06, 11, 26) : Math.max(4, o.size)) / k, cell = o.n ? Math.sqrt(lb.w * lb.h / (Math.max(1, o.n) * 1.2)) : size * 1.7;
      var wl = (o.w == null ? Math.max(2.2, size * k * 0.13) : o.w), spread = o.spread == null ? 1.5 : o.spread, p1 = r() * 6.283, p2 = r() * 6.283, fq = 5.2 / Math.max(lb.w, lb.h);
      for (var sy = lb.y + cell / 2; sy < lb.b; sy += cell) for (var sx = lb.x + cell / 2; sx < lb.r; sx += cell) {
        var cx = sx + (r() - 0.5) * cell * 0.7, cy = sy + (r() - 0.5) * cell * 0.7, l = size * (0.7 + r() * 0.6), bow = (r() - 0.5) * l * 0.5, w0 = wl * (0.8 + r() * 0.4);
        if (!inPoly(loc, cx, cy)) continue;
        /* the creases turn together: their angle follows a slow wave across the surface */
        var a = ang + spread * 0.5 * (Math.sin(cx * fq + p1) + Math.sin(cy * fq * 1.3 + cx * fq * 0.4 + p2)), cu = Math.cos(a), cv = -Math.sin(a), out = [], f2 = wt(at(cx, cy));
        if (w0 * f2 < MINW) continue;
        for (var j = 0; j <= 5; j++) { var t = j / 5 - 0.5, b = bow * (1 - 4 * t * t); out.push(at(cx + cu * t * l - cv * b, cy + cv * t * l + cu * b)); }
        d += taperD(out, w0 * f2, 0.7);
      }
    } else if (kind === 'weave') {
      var wg = (o.gap == null ? clamp(sidePx * 0.055, 9, 18) : Math.max(5, o.gap)) / k, ww = o.w == null ? Math.max(2.4, wg * k * 0.3) : o.w, N = Math.ceil((R + wg) / wg);
      var folds = +o.folds || 0, eu = Math.abs(ux) * lb.w + Math.abs(uy) * lb.h, fp = r() * 6.283, half = wg * 0.4;
      for (var wi = -N; wi <= N; wi++) for (var wj = -N; wj <= N; wj++) {
        var lx = lb.cx + ux * wi * wg + vx * wj * wg, ly = lb.cy + uy * wi * wg + vy * wj * wg;
        if (!inB(lx, ly, wg)) continue;
        var along = ((wi + wj) & 1) === 0, ex = along ? ux : vx, ey = along ? uy : vy, q0 = at(lx - ex * half, ly - ey * half), q1 = at(lx + ex * half, ly + ey * half);
        var wd = ww * wt(at(lx, ly)) * (folds ? 0.74 + 0.26 * Math.cos(6.283 * folds * (wi * wg) / eu + fp) : 1);
        if (wd < MINW) continue;
        var nx = -(q1[1] - q0[1]), ny = q1[0] - q0[0], nl = Math.hypot(nx, ny) || 1; nx = nx / nl * wd / 2; ny = ny / nl * wd / 2;
        d += 'M' + n1(q0[0] + nx) + ' ' + n1(q0[1] + ny) + 'L' + n1(q1[0] + nx) + ' ' + n1(q1[1] + ny) + 'L' + n1(q1[0] - nx) + ' ' + n1(q1[1] - ny) + 'L' + n1(q0[0] - nx) + ' ' + n1(q0[1] - ny) + 'Z';
      }
    } else if (kind === 'contour' || kind === 'rays') {
      var cen = G.centroid(loc), rays = kind === 'rays';
      if (rays) {
        var rn = Math.max(3, Math.round(o.n || 24)), r0 = o.from == null ? 0.5 : o.from, r1 = o.to == null ? 0.86 : o.to, rw = o.w == null ? clamp(sidePx * 0.016, 2.6, 6) : o.w;
        for (var ri = 0; ri < rn; ri++) {
          var ra = ang + 6.283 * (ri + (r() - 0.5) * 0.2) / rn, rr = reach(loc, cen[0], cen[1], ra), e0 = at(cen[0] + Math.cos(ra) * rr * r0, cen[1] + Math.sin(ra) * rr * r0), e1 = at(cen[0] + Math.cos(ra) * rr * r1, cen[1] + Math.sin(ra) * rr * r1);
          var em = [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2], f3 = rw * wt(em);
          d += ribbonD([e0, em, e1], [Math.max(MINW, f3 * 0.4), f3 * 0.8, f3]);       /* a wedge: fine at the middle end */
        }
      } else {
        var cg = (o.gap == null ? clamp(sidePx * 0.05, 7, 16) : Math.max(4, o.gap)) / k, cw = o.w == null ? Math.max(2.4, cg * k * 0.3) : o.w, cn = Math.max(1, Math.round(o.n || 3));
        var fade = o.fade == null ? (cn <= 6 ? 0.5 : 0) : o.fade, ring = G.resample(loc, Math.max(4 / k, side * 0.03), true), inset = 0;
        /* lean: the lines gather towards the light (0..0.8), as the tone lines of an engraved ball do */
        var lean = o.lean == null ? grade * 0.42 : +o.lean;
        if (lean) { var ld = dirOf(o.light == null ? 135 : o.light), cs = at(cen[0], cen[1]); cen = P.inv(cs[0] + ld[0] * sidePx / 2 * lean, cs[1] + ld[1] * sidePx / 2 * lean); }
        ring.push(ring[0]);
        var prev = ring.map(function (p) { return at(p[0], p[1]); });
        for (var ci = 0; ci < cn; ci++) {
          inset += cg * (ci ? 1 + (fade ? 0.22 * ci : 0) : 0.75);                    /* the lines open up as they leave the edge */
          var f4 = 1 - inset / (side / 2 * (1 + lean)), wr = cw * (1 - fade * ci / cn);
          if (f4 < 0.17) {                                                          /* the point nearest the light: left clear in paper */
            if (ko && lean) d += polyD(ring.map(function (p) { return at(cen[0] + (p[0] - cen[0]) * 0.14, cen[1] + (p[1] - cen[1]) * 0.14); })) + 'Z';
            break;
          }
          var rp = ring.map(function (p) { return at(cen[0] + (p[0] - cen[0]) * f4, cen[1] + (p[1] - cen[1]) * f4); });
          /* never wider than 0.62 of the room to the line before it: the plate always shows between two lines */
          d += ribbonD(rp, rp.map(function (q, j) { return Math.min(wr * wt(q), 0.62 * Math.hypot(q[0] - prev[j][0], q[1] - prev[j][1])); }));
          prev = rp;
        }
      }
    } else {
      /* grain, hatch: lines along `angle`, laid across the outline */
      var hatch = kind === 'hatch', gap = (o.gap == null ? clamp(sidePx * (hatch ? 0.05 : 0.06), hatch ? 7 : 8, hatch ? 18 : 20) : Math.max(4, o.gap)) / k;
      var lw = o.w == null ? Math.max(2.3, gap * k * (hatch ? 0.28 : 0.24)) : o.w, step = Math.max(gap * 1.2, 9 / k), Rg = R + gap;
      var knots = [], A = gap * 1.7, sv = gap * 2.6, su = gap * 6.5, ev = Math.abs(vx) * lb.w + Math.abs(vy) * lb.h, eu2 = Math.abs(ux) * lb.w + Math.abs(uy) * lb.h;
      if (!hatch && o.knots) {
        (Array.isArray(o.knots) ? o.knots : Array.from({ length: Math.round(o.knots) }, function (q, i) { return null; })).forEach(function (kn, i, all) {
          var px0, py0;
          if (kn) { px0 = lb.x + kn[0] * lb.w - lb.cx; py0 = lb.y + kn[1] * lb.h - lb.cy; knots.push({ u: px0 * ux + py0 * uy, v: px0 * vx + py0 * vy }); }
          else knots.push({ u: eu2 * ((i + 0.5) / all.length - 0.5 + (r() - 0.5) * 0.3 / all.length) * 0.7, v: ev * (r() - 0.5) * 0.36 });
        });
      }
      var w1 = r() * 6.283, w2 = r() * 6.283;
      var wave = function (tt, off) { return hatch ? 0 : gap * 0.34 * Math.sin(tt / (gap * 9) + w1 + off / (gap * 14)) + gap * 0.16 * Math.sin(tt / (gap * 4.3) + w2 + off / (gap * 6)); };
      var bend = function (tt, off) {
        var s = 0;
        knots.forEach(function (kn) { var du = (tt - kn.u) / su, dv = off - kn.v, g = A * Math.exp(-du * du); s += dv >= 0 ? g * Math.exp(-dv / sv) : -g * Math.exp(dv / sv); });
        return s;
      };
      var lay = function (a2, wmul, lim) {
        var cu = Math.cos(a2), cv = -Math.sin(a2), du = -cv, dv = cu;
        for (var off = -Rg + gap * (0.25 + r() * 0.5); off < Rg; off += gap) {
          var bold = hatch ? 0.92 + r() * 0.16 : (r() < 0.28 ? 1.6 : 0.85 + r() * 0.3), ph = r() * 6.283, o2 = off + (hatch ? (r() - 0.5) * gap * 0.08 : 0);
          var brk = !hatch && r() < 0.4 ? -Rg + r() * 2 * Rg : null, bl = gap * (1.2 + r() * 2.2), pp = [], ws = [];
          for (var tt = -Rg; tt <= Rg + 1e-9; tt += step) {
            var o3 = o2 + wave(tt, off) + bend(tt, off), lx = lb.cx + cu * tt + du * o3, ly = lb.cy + cv * tt + dv * o3, q = at(lx, ly), wv = 0;
            if (inB(lx, ly, step)) {
              wv = lw * bold * wmul * wt(q) * (hatch ? 1 : 0.85 + 0.15 * Math.sin(tt / (gap * 5) + ph));
              if (brk != null) wv *= clamp(Math.abs(tt - brk) / bl - 0.5, 0, 1);                      /* a fibre that ends and starts again */
              if (lim && grade) { var s = dk(q[0], q[1]); wv *= clamp(((ko ? 1 - s : s) - lim) / 0.2, 0, 1); }
            }
            pp.push(q); ws.push(wv);
          }
          d += ribbonD(pp, ws);
        }
      };
      lay(ang, 1, 0);
      if (hatch && o.cross) lay(ang + (o.cross === true ? 62 : +o.cross) * Math.PI / 180, 0.9, 0.5);    /* the second set: on the dark half only, when graded */
      knots.forEach(function (kn) {                                                               /* the eye of each knot: two rings and a heart */
        [0.8, 0.5, 0.2].forEach(function (f, fi) {
          var el = [], m = 22;
          for (var j = 0; j <= m; j++) { var a = 6.283 * j / m, tu = kn.u + su * 0.5 * f * Math.cos(a), tv = kn.v + A * 0.8 * f * Math.sin(a) + wave(tu, kn.v); el.push(at(lb.cx + ux * tu + vx * tv, lb.cy + uy * tu + vy * tv)); }
          if (fi === 2) d += polyD(el) + 'Z';
          else d += ribbonD(el, el.map(function (q) { return lw * 0.95 * wt(q); }));
        });
      });
    }
    skipGroup(S.push({ clip: outlineD(pts, o.smooth) }));
    try { S.quiet(function () { markRaw(S, d, c, bb); }, bb); } finally { S.pop(); }
    return bb;
  };

  /* L.along(S, pts, { pitch: 40, mark: 'tick' | 'slant' | 'dash' | 'dot' | function (m, i) {...}, len, w: 5, slant: 55,
     side: 0, shift: 0, color: 'a2' }) : the same small mark again and again along a path: the stitches of a seam, the
     rungs of a ladder, sleepers, teeth, cilia, rivets, the turns of a coil. tick = across the path, slant = across at
     an angle, dash = along it, dot = a disc. side 1 / -1 puts the mark on the left / right of the path only. shift
     (px) slides them along the path: a belt that runs, a chain that is pulled. A function draws its own mark at
     m = { x, y, tx, ty, nx, ny, ang, s }. Returns the box. */
  L.along = function (S, pts, o) {
    o = o || {};
    if (!pts || pts.length < 2) return G.box(0, 0, 0, 0);
    var pitch = o.pitch || 40, ms = F.kit.marks(pts, pitch, o.shift), len = o.len == null ? pitch * 0.5 : o.len, w = o.w == null ? 5 : o.w, c = o.color || 'a2';
    var kind = o.mark || 'tick', side = o.side || 0, bb0 = G.bbox(pts), bb = G.box(bb0.x - len, bb0.y - len, bb0.w + 2 * len, bb0.h + 2 * len), d = '';
    if (typeof kind === 'function') { ms.forEach(function (m, i) { kind(m, i); }); return bb; }
    var sl = (o.slant == null ? 55 : o.slant) * Math.PI / 180;
    ms.forEach(function (m) {
      if (kind === 'dot') { d += circleD(m.x + m.nx * side * len / 2, m.y + m.ny * side * len / 2, Math.max(1.5, len / 2)); return; }
      var ax, ay;
      if (kind === 'dash') { ax = m.tx; ay = m.ty; }
      else if (kind === 'slant') { ax = m.nx * Math.sin(sl) + m.tx * Math.cos(sl); ay = m.ny * Math.sin(sl) + m.ty * Math.cos(sl); }
      else { ax = m.nx; ay = m.ny; }
      var lo = side > 0 ? 0 : side < 0 ? -1 : -0.5, hi = lo + 1;
      d += 'M' + n1(m.x + ax * len * lo) + ' ' + n1(m.y + ay * len * lo) + 'L' + n1(m.x + ax * len * hi) + ' ' + n1(m.y + ay * len * hi);
    });
    if (kind === 'dot') fillRaw(S, d, c, bb); else strokeRaw(S, d, c, w, bb, o.cap || 'round');
    if (o.lint !== false && !WITHIN && !FIGS.length) S.strokes.push({ pts: pts, w: len + w, dash: false });
    return bb;
  };

  /* L.lens(S, { at: [x, y], r: 36, to: [X, Y], R: 250, color: 'a2' }, function (Z) {...}) : a magnifier. A small ring at
     the spot, a large round window elsewhere, two tie lines between them; the function draws what is seen there,
     R / r times larger, cut to the window. Z = Fable.geo.frame that carries a stage point to its place in the
     window (Z(pts), Z.pose({ x, y, k, turn }) for a figure, Z.len(d) for a length or a line width). The thing stays whole on the stage while the lens shows
     the skin of air on it, the pores of the leaf, the gap in the synapse. What fn draws is sealed in the window: only
     the window's box counts for the boxes around it. Returns the box of the window. */
  L.lens = function (S, o, fn) {
    o = o || {};
    var at = o.at || [960, 540], to = o.to || [1400, 400], r = o.r || 36, R = o.R || 250, k = R / r, c = o.color || 'a2', w = o.w || 8;
    var Z = G.frame(to[0] - at[0] * k, to[1] - at[1] * k, k, 0), dx = to[0] - at[0], dy = to[1] - at[1], D = Math.hypot(dx, dy) || 1;
    var win = G.ellipse(to[0], to[1], R, R, 72), id = 'lens' + Math.round(to[0]) + ':' + Math.round(to[1]), t0 = S.texts.length, s0;
    var ph = Math.asin(Math.max(-1, Math.min(1, (R - r) / D))), base = Math.atan2(dy, dx);
    [1, -1].forEach(function (sg, i) {
      var a = base + sg * (Math.PI / 2 + ph), ux = Math.cos(a), uy = Math.sin(a);
      L.line(S, at[0] + ux * r, at[1] + uy * r, to[0] + ux * R, to[1] + uy * R, { color: c, w: 4, seed: id + 't' + i });
    });
    S.circle(at[0], at[1], r, { stroke: true, pen: penFor(S, c, 5), color: penCol(S, c), smooth: true, seed: id + 's', wobble: 0.2 });
    S.shape(win, { fill: flat(S, 'paper'), stroke: false, seed: id + 'w' });
    if (S.solids && !WITHIN) S.solids.push({ pts: win, fig: id });
    s0 = S.strokes.length;
    S.push({ clip: outlineD(win) });
    WITHIN++;
    try { if (fn) S.quiet(function () { fn(Z); }, boxOf(win), true); } finally { WITHIN--; S.pop(); }
    S.strokes.length = Math.min(S.strokes.length, s0);
    for (var q = t0; q < S.texts.length; q++) if (!S.texts[q].fig) S.texts[q].fig = id;
    S.circle(to[0], to[1], R, { stroke: true, pen: penFor(S, c, w), color: penCol(S, c), smooth: true, seed: id + 'r', wobble: 0.2 });
    return G.box(to[0] - R - w / 2, to[1] - R - w / 2, 2 * R + w, 2 * R + w);
  };

  /* L.flow(S, lines, { t, dash: 0.22, every: 0.9, w: 6, color: 'a2', base: 0.22, dots, via, phase, seed }) : a medium that
     moves. lines = stream lines ([[x, y], ...] each): from K.stream / K.streams (the real paths of a K.field), or
     drawn by hand (then give speed: px per second). Each line shows faint and whole (base = its strength, 0 = none)
     and bright streaks ride along it at the medium's own speed: a streak is the way the medium goes in `dash`
     seconds, so it is long where the flow is fast and short where it is slow, and one is born every `every` seconds.
     t = seconds (pass c.now). dots: true rides discs instead (blood cells, cars, charges). via: a Fable.geo.frame
     (the Z of an L.lens) shows the same lines through that frame. The whole lines count for
     the text check, so a name never sits in the flow. Returns the box. */
  L.flow = function (S, lines, o) {
    o = o || {};
    if (!lines || !lines.length) return G.box(0, 0, 0, 0);
    if (typeof lines[0][0] === 'number') lines = [lines];
    var K = F.kit, c = o.color || 'a2', w = o.w == null ? 6 : o.w, t = +o.t || 0, base = o.base == null ? 0.22 : o.base, sd = o.seed || 'flow', all = null, d = '', dd = '';
    lines = lines.filter(function (l) { return l && l.length > 1; }).map(function (l) {
      var e = l;
      if (!l.dt && o.speed) { e = K.evenly(l, 10); e.dt = 10 / Math.max(1, o.speed); }        /* a hand-drawn path: even speed */
      if (o.via) { var dt = e.dt; e = o.via(e); e.dt = dt; }                                   /* seen through a frame (an L.lens) */
      return e;
    });
    if (!lines.length) return G.box(0, 0, 0, 0);
    lines.forEach(function (l) { var b = G.bbox(l); all = all ? union(all, G.box(b.x, b.y, b.w, b.h)) : G.box(b.x, b.y, b.w, b.h); });
    if (base > 0) {
      S.push({ alpha: base });
      try { strokeRaw(S, lines.map(polyD).join(''), c, o.baseW || Math.max(3, w * 0.55), all); } finally { S.pop(); }
    }
    lines.forEach(function (l, i) {
      var ph = o.phase != null ? o.phase : rngOf(sd + ':' + i)();
      K.flowAt(l, t, { dash: o.dash, every: o.every, phase: ph, dt: o.dt }).forEach(function (s) {
        var seg = K.cut(l, s[0], s[1]);
        if (o.dots) { var h = seg[seg.length - 1]; dd += circleD(h[0], h[1], w); }
        else if (seg.length > 1) d += polyD(seg);
      });
      if (o.lint !== false && !WITHIN) S.strokes.push({ pts: l.filter(function (p, j) { return j % 3 === 0 || j === l.length - 1; }), w: w, dash: false });
    });
    if (o.dots) fillRaw(S, dd, c, all); else strokeRaw(S, d, c, w, all);
    return G.box(all.x - w, all.y - w, all.w + 2 * w, all.h + 2 * w);
  };

  /* L.eddies(S, path, { t, n: 4, r: [10, 44], life: 2.4, turns: 1.4, rate: 0.8, spin: 0, w: 5, color: 'a2', wander: 0 })
     : curls that are born at the start of `path`, drift along it, grow and unwind: the churn behind a ball, smoke,
     foam, two liquids mixing. n alive at once; each takes `life` seconds for the path and turns `rate` times a
     second. spin 1 = all counter-clockwise, -1 = clockwise, 0 = they alternate (a wake). t = seconds (c.now). */
  L.eddies = function (S, path, o) {
    o = o || {};
    if (!path || path.length < 2) return G.box(0, 0, 0, 0);
    var n = Math.max(1, Math.round(o.n || 4)), rr = Array.isArray(o.r) ? o.r : [o.r ? o.r * 0.3 : 10, o.r || 44], life = o.life || 2.4, turns = o.turns == null ? 1.4 : o.turns;
    var rate = o.rate == null ? 0.8 : o.rate, t = +o.t || 0, w = o.w == null ? 5 : o.w, c = o.color || 'a2', wander = o.wander || 0, P = F.kit.evenly(path, 12), N = P.length, d = '';
    var rnd = rngOf(o.seed || 'eddies'), bb0 = G.bbox(path), pad = rr[1] + wander + w, bb = G.box(bb0.x - pad, bb0.y - pad, bb0.w + 2 * pad, bb0.h + 2 * pad);
    for (var k = 0; k < n; k++) {
      var off = (rnd() - 0.5) * 2 * wander, u = ((t / life + k / n) % 1 + 1) % 1, f = u * (N - 1), i = Math.min(N - 2, Math.floor(f)), q = f - i;
      var x = P[i][0] + (P[i + 1][0] - P[i][0]) * q, y = P[i][1] + (P[i + 1][1] - P[i][1]) * q, tx = P[i + 1][0] - P[i][0], ty = P[i + 1][1] - P[i][1], h = Math.hypot(tx, ty) || 1;
      var dir = o.spin ? (o.spin > 0 ? 1 : -1) : (k % 2 ? -1 : 1), rad = (rr[0] + (rr[1] - rr[0]) * u) * Math.min(1, u / 0.1), tn = turns * Math.min(1, (1 - u) / 0.22);
      if (rad < 3 || tn < 0.15) continue;
      d += G.smooth(G.spiral(x + ty / h * off, y - tx / h * off, rad, dir * tn, dir * 360 * rate * t + k * 137));
    }
    strokeRaw(S, d, c, w, bb);
    if (o.lint !== false && !WITHIN) S.strokes.push({ pts: P.filter(function (p, j) { return j % 3 === 0 || j === N - 1; }), w: 2 * rr[1] + w, dash: false });
    return bb;
  };

  /* kernel fill names (Fable.kit, Fable.figs, Fable.bio call these): plate-aware flat ink and ink halftones */
  function fillFn(kind) {
    return function (c, S) {
      c = c || (kind === 'absent' ? 'a2' : 'a1');
      if (!S) return { kind: 'flat', color: c };
      if (kind === 'flat') return flat(S, c);
      if (kind === 'shade') { var sp = screen(S, c, 0.5, 'dot'); sp.ramp = { dir: 0, from: 0.2, to: 1 }; return sp; }   /* a ramp of dots: the one place a screen is the point */
      return screen(S, c, kind === 'tint' ? 0.3 : 0.12);
    };
  }
  T.fills = Object.assign({}, T.fills, { body: fillFn('flat'), part: fillFn('flat'), block: fillFn('flat'), tint: fillFn('tint'), tone: fillFn('tint'), shade: fillFn('shade'), absent: fillFn('absent') });

  /* ------------------------------------------------------------------ the cue
     Th.film.cue(S, state): the kernel says where and when (state.mode appear | glide | fade | out; state.to / state.from
     = footprints { cls, shapes: [{ type: 'box', box } | { type: 'line', pts, w, lw }], box, single, size }; state.box =
     the travelling box; state.t = s since this cue event, state.u = travel 0..1, state.land = s since landing); this
     look says how it prints. Each shape picks its own mark (a part with words on a line prints both):
       rule    a box with rule: true (words, math): an underline, a thin flat bar of the pink plate on the text's own
               box, 6 to 10 px (4.5 % of its height)
       box     a box without rule (a spot only): a wash of the hi ink through the pink plate's grain on the box: lands
               at 0.22, rests at 0.14
       line    the same wash along the line (w + 28, round caps)
     A glide moves one box of one class (cls text = an underline, region = a wash). Underline and wash never morph
     into each other: the old mark fades in place while the new one enters its own way.
     Every wash tone is capped so the words on it keep contrast 4.5 (3 for words of 60 px and over). It draws no text
     and no linted line. */
  var CUET = { slideRest: 0.14, slideMid: 0.10, slideLand: 0.22, slideSettle: 0.8, fadeOut: 0.25, fadeIn: 0.30,
    ruleK: 0.045, ruleMin: 6, ruleMax: 10, ruleIn: 0.3, ruleOut: 0.40, ruleGap: 0.5, nightGain: 2.2 };
  L.cueTune = CUET;
  function ez(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
  function sm(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function blendC(a, b, mode) {
    var A = C.parse(a), B = C.parse(b);
    return C.hex([0, 1, 2].map(function (i) {
      var x = A[i], y = B[i];
      return mode === 'darken' ? Math.min(x, y) : mode === 'lighten' ? Math.max(x, y) : mode === 'screen' ? 255 - (255 - x) * (255 - y) / 255 : x * y / 255;
    }));
  }
  function cueCol(S) { return pal(S).night ? N_HI : PINK; }
  /* the palest-or-equal tone that keeps the look's word ink legible on the wash (as legible() does for the table) */
  function cueCap(S, t, size) {
    var P = pal(S), need = (size != null && size >= 60 ? 3 : 4.5) + 0.3, on = blendC(P.paper, cueCol(S), P.dk);
    while (t > 0.02 && C.contrast(P.ink, C.mix(P.paper, on, Math.min(1, washTone(t)))) < need) t -= 0.01;
    return t;
  }
  function n1c(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function bbOf(shapes) {
    var bb = null;
    shapes.forEach(function (sh) {
      var q = sh.type === 'box' ? sh.box : (function () { var r = G.bbox(sh.pts); return G.box(r.x - sh.w / 2, r.y - sh.w / 2, r.w + sh.w, r.h + sh.w); })();
      bb = bb ? union(bb, G.box(q.x, q.y, q.w, q.h)) : G.box(q.x, q.y, q.w, q.h);
    });
    return bb;
  }
  function markup(shapes, color, seed) {
    return shapes.map(function (sh, j) {
      if (sh.type === 'box') return sh.box.w > 0.5 && sh.box.h > 0.5 ? '<path d="' + G.poly(cut(sh.box.x, sh.box.y, sh.box.w, sh.box.h, seed + j), true) + '" fill="' + color + '"/>' : '';
      return sh.pts.length > 1 ? '<path d="' + G.smooth(sh.pts) + '" fill="none" stroke="' + color + '" stroke-width="' + n1c(sh.w) + '" stroke-linecap="round" stroke-linejoin="round"/>' : '';
    }).join('');
  }
  /* one wash: every shape in ONE run, so where two shapes meet the ink prints once */
  function wash(S, shapes, tone, size, seed) {
    if (!shapes || !shapes.length) return;
    var t = cueCap(S, tone * (pal(S).night ? CUET.nightGain : 1), size);
    if (!(t >= 0.008)) return;
    var mk = markup(shapes, cueCol(S), seed);
    if (mk) S.raw(mk, { tex: 'washP', blend: pal(S).dk, alpha: Math.round(Math.min(1, washTone(t)) * 1000) / 1000, bb: bbOf(shapes) });
  }
  /* the underline of each text box: flat pink plate, on the text's own box, half its height under it */
  function ruleShapes(shapes) {
    return shapes.filter(function (sh) { return sh.type === 'box'; }).map(function (sh) {
      var b = sh.box, h = Math.max(CUET.ruleMin, Math.min(CUET.ruleMax, b.h * CUET.ruleK));
      return { type: 'box', box: G.box(b.x, b.y + b.h + h * CUET.ruleGap, b.w, h) };
    });
  }
  function drawIn(shapes, k) {
    if (k >= 0.999) return shapes;
    return shapes.map(function (sh) { return { type: 'box', box: G.box(sh.box.x, sh.box.y, sh.box.w * k, sh.box.h) }; });
  }
  function rule(S, shapes, alpha, seed) {
    if (!shapes.length || !(alpha >= 0.01)) return;
    var mk = markup(shapes, PINK, seed);
    if (mk) S.raw(mk, { tex: 'inkP', blend: pal(S).dk, alpha: alpha < 0.999 ? Math.round(alpha * 1000) / 1000 : undefined, bb: bbOf(shapes) });
  }
  function isRule(sh) { return !!sh.rule; }
  function notRule(sh) { return !sh.rule; }
  function shapesOf(f, box) { return f.single && box ? [{ type: 'box', box: box, rule: f.cls === 'text' }] : f.shapes; }
  function slideRestAt(land) { return land < 0 ? CUET.slideLand : lerp(CUET.slideLand, CUET.slideRest, sm(land / CUET.slideSettle)); }
  /* a mark leaving (fades in place) and a mark arriving (rules draw in, washes fade in), each shape its own way */
  function leave(S, f, shapes, age, t, size) {
    var rk = 1 - ez(t / CUET.ruleOut), wk = 1 - ez(t / CUET.fadeOut);
    rule(S, ruleShapes(shapes.filter(isRule)), rk, 'cr0');
    wash(S, shapes.filter(notRule), slideRestAt(age - CUET.fadeIn) * wk, size, 'cw0');
  }
  function arrive(S, f, shapes, t, size) {
    rule(S, drawIn(ruleShapes(shapes.filter(isRule)), ez(t / CUET.ruleIn)), 1, 'cr1');
    wash(S, shapes.filter(notRule), t < CUET.fadeIn ? CUET.slideLand * ez(t / CUET.fadeIn) : slideRestAt(t - CUET.fadeIn), size, 'cw1');
  }
  function cueDraw(S, st) {
    var f1 = st.to, fr = st.from;
    if (st.mode === 'glide') {
      var sh1 = shapesOf(f1, st.box);
      if (f1.cls === 'text') { rule(S, ruleShapes(sh1), 1, 'cr'); return; }
      var d0 = slideRestAt(fr.age - st.travel), tone = st.u < 1 ? (st.u < 0.5 ? lerp(d0, CUET.slideMid, st.u / 0.5) : lerp(CUET.slideMid, CUET.slideLand, (st.u - 0.5) / 0.5)) : slideRestAt(st.land);
      wash(S, sh1, tone, Math.min(st.size || 1e9, fr.foot.size || 1e9), 'cs');
      return;
    }
    /* strict 1-underline handoff: two underlines never share a frame; the old one fades out first */
    if (fr && fr.foot && fr.foot.cls === 'text' && f1 && f1.cls === 'text') {
      var half = 0.20;
      if (st.t < half) leave(S, fr.foot, shapesOf(fr.foot, fr.box), fr.age, st.t * 2, fr.foot.size);
      else arrive(S, f1, shapesOf(f1, st.box), st.t - half, st.size);
      return;
    }
    if (fr && fr.foot) leave(S, fr.foot, shapesOf(fr.foot, fr.box), fr.age, st.t, fr.foot.size);
    if (f1) arrive(S, f1, shapesOf(f1, st.box), st.t, st.size);
  }
  T.film = Object.assign({}, T.film, { cue: cueDraw });
  TN.film = Object.assign({}, TN.film, { cue: cueDraw });

  T.look = L;
  TN.look = L;
  TN.fills = T.fills;
  F.riso = L;
})();
