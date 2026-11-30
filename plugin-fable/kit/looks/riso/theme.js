/* RISO — Overprint, polished. The film look the owner liked most (round 1 "B · Overprint").

   Two inks on warm paper, nothing else: fluorescent pink #FF4F8B and violet-blue #3D2DA8 on #F1EBDD.
   No outlines, no black. Inks multiply, so plum appears only where a pink thing and a violet thing truly share
   space. Tints are halftones of the two inks, never a third flat colour.

   PLATES   every pink draw goes on the pink plate (textures inkP / inkBigP / dotP), everything else on the violet
            plate (inkV / inkBigV / dotV). Separate texture names keep the plates in separate groups, so the multiply
            happens BETWEEN plates and never inside one plate (same ink over same ink prints once).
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
     L.num(S, text, x, y, { size=220, color='a2', anchor='middle', baseline='middle', maxW })   hero number, two plates
     L.label(S, text, x, y, { size=44, color='ink', anchor='middle', baseline='middle', caps=true, hand, on })
     L.tag(S, text, x, y, o)                                              short pointer word (label face, lower case, 46)
     L.eq(S, tex, x, y, { size=72, color='a2', anchor='middle', baseline='middle' })   bold KaTeX, centred on y
     L.eqRow(S, [tex...], cx, cy, { size=72, gap=size*0.1 })               -> [{ tex, box, draw(o) }], draws nothing;
                                                                          a term starting with ^ or _ hangs on the one before
     L.block(S, x, y, w, h, { color='a2', tone, seed })                   flat plate, or halftone when tone < 1
     L.disc(S, x, y, r=14, { color='a2', hollow, tone })
     L.line(S, x1, y1, x2, y2, { color='a2', w='data'|'thin'|'guide'|px, dash, lint })
     L.path(S, pts, { color='a2', w='data', closed, fill, stroke, lint })  fill: role, true (a2) or { color, tone }
     L.axes(S, box, { x: { dom, ticks, label, fmt }, y: {...}, xAxis, yAxis })   -> { sx, sy, box }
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
     tone everywhere = ink coverage of a halftone: 0.04 palest .. 0.9; 1 or left out = flat full ink (a3 alone: 0.32)
*/
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, C = F.color;

  var PAPER = '#F1EBDD', PINK = '#FF4F8B', VIO = '#3D2DA8';
  var PLUM = C.multiply(PINK, VIO);
  var FAINT = C.mix(VIO, PAPER, 0.55);
  var MIS = [6, 5];
  var SANS = "'Space Grotesk'", COND = "'Big Shoulders Display'";
  var PINKS = [PINK.toLowerCase()];
  /* NIGHT (theme id `riso-night`): the same two plates on dark paper. Pink stays; the second ink is cyan. Light adds
     where ink used to multiply: cyan screens, pink lightens, and the overlap of the two prints pale instead of plum.
     Words on a flat plate are knocked out in the paper colour (cyan on pink cannot be read). */
  var N_PAPER = '#15122E', N_INK = '#5CCBF2', N_HI = '#7A2452';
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
      dotV: plate(DOT), dotP: plate(DOT, 11)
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
  function flat(S, c) { return { kind: 'flat', color: isPink(S, c) ? 'a1' : (c === 'mix' || c === 'plum' ? 'a2' : (c || 'a2')), tex: tex(S, c), blend: blendOf(S, c) }; }
  function penFor(S, c, w, extra) { return pen(w, Object.assign({ tex: tex(S, c), blend: blendOf(S, c) }, extra || {})); }
  function screen(S, c, tone, o) {
    o = o || {};
    var pink = isPink(S, c), pitch = o.pitch || 12, t = Math.max(0.04, Math.min(0.9, tone));
    return { kind: 'halftone', color: pink ? 'a1' : 'a2', pitch: pitch, r: pitch * Math.sqrt(t / Math.PI), angle: pink ? 67 : 22, tex: 'dot' + (pink ? 'P' : 'V'), blend: pink ? pal(S).dk : pal(S).mul };
  }
  /* one screen per plate across the whole page: the kernel lays halftone dots around the centre of the box it is
     given, so hand it a box whose centre sits on the page-wide screen lattice (grown so it still covers the shape) */
  function onLattice(bb, sp) {
    var a = sp.angle * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), p = sp.pitch;
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, u = Math.round((cx * cs + cy * sn) / p) * p, v = Math.round((-cx * sn + cy * cs) / p) * p;
    var nx = u * cs - v * sn, ny = u * sn + v * cs, gx = Math.abs(nx - cx) + p, gy = Math.abs(ny - cy) + p;
    return { x: nx - bb.w / 2 - gx, y: ny - bb.h / 2 - gy, w: bb.w + 2 * gx, h: bb.h + 2 * gy };
  }
  function seedOf(pre, x, y) { return pre + Math.round(x) + ':' + Math.round(y); }
  function rngOf(s) { return F.rng(F.hash(String(s))); }
  /* a block with hand-cut corners (about a pixel off square) */
  function cut(x, y, w, h, seed) {
    var r = rngOf(seed), j = Math.min(1.4, Math.min(w, h) * 0.04);
    return [[x + (r() - 0.5) * j, y + (r() - 0.5) * j], [x + w + (r() - 0.5) * j, y + (r() - 0.5) * j], [x + w + (r() - 0.5) * j, y + h + (r() - 0.5) * j], [x + (r() - 0.5) * j, y + h + (r() - 0.5) * j]];
  }
  /* paint a polygon in a colour state: flat plate, halftone (tone < 1), a3 = violet halftone, mix = both plates */
  function paint(S, pts, c, tone, seed, smooth) {
    var o = { stroke: false, smooth: !!smooth, seed: seed };
    c = c || 'a2';
    if (c === 'a3' && tone == null) tone = 0.32;
    if (c === 'mix' || c === 'plum') {
      S.shape(pts.map(function (p) { return [p[0] + MIS[0], p[1] + MIS[1]]; }), Object.assign({}, o, { fill: flat(S, 'a1'), seed: seed + 'p' }));
      S.shape(pts, Object.assign({}, o, { fill: flat(S, 'a2') }));
      return;
    }
    if (tone != null && tone < 1) {
      var sp = screen(S, c, tone);
      S.fill({ d: smooth ? G.smooth(pts, true) : G.poly(pts, true), bb: onLattice(G.bbox(pts), sp) }, sp, { seed: seed });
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
     a1: the pink plate leads (flat) and the violet plate prints as a fine halftone of the same numeral. */
  L.num = function (S, text, x, y, o) {
    o = o || {};
    var size = o.size || 220, c = o.color || 'a2', pinkLead = isPink(S, c);
    if (o.maxW) { var mw = S.measure(String(text), { role: o.role || 'num', size: size, caps: o.caps, tracking: o.tracking }).w; if (mw > o.maxW) size = size * o.maxW / mw; }
    var base = { role: o.role || 'num', size: size, anchor: o.anchor || 'middle', baseline: o.baseline || 'middle', blend: pal(S).mul, caps: o.caps, tracking: o.tracking };
    var b;
    if (pinkLead) {
      S.text(text, x + MIS[0], y + MIS[1], Object.assign({}, base, { color: 'a1', tex: 'inkBigP', lint: false, blend: pal(S).dk }));
      b = S.text(text, x, y, Object.assign({}, base, { color: 'url(#' + htPattern(S, 0.42) + ')', tex: 'inkBigV' }));
    } else {
      S.text(text, x + MIS[0], y + MIS[1], Object.assign({}, base, { color: 'a1', tex: 'inkBigP', lint: false, blend: pal(S).dk }));
      b = S.text(text, x, y, Object.assign({}, base, { color: c === 'mix' ? 'a2' : c, tex: 'inkBigV' }));
    }
    b.plates = 2;
    return b;
  };
  /* a violet dot screen usable as a text fill (one per stage and tone) */
  function htPattern(S, tone) {
    var id = 'riso-ht' + (pal(S).night ? 'n' : '') + Math.round(tone * 100);
    if (!S.defs.querySelector('#' + id)) {
      var p = 8, r = p * Math.sqrt(tone / Math.PI);
      S.defs.insertAdjacentHTML('beforeend', '<pattern id="' + id + '" width="' + p + '" height="' + p + '" patternUnits="userSpaceOnUse" patternTransform="rotate(22)"><circle cx="' + p / 2 + '" cy="' + p / 2 + '" r="' + r.toFixed(2) + '" fill="' + pal(S).ink + '"/></pattern>');
    }
    return id;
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
    var lh = size * (lines.some(function (l) { return /[,;]/.test(l); }) ? 1.1 : 0.98), x = o.x == null ? 960 : o.x,   /* room for a comma's tail */
     y0 = (o.y == null ? 540 : o.y) - lh * (lines.length - 1) / 2, bb = null;
    lines.forEach(function (l, i) {
      var b = L.num(S, l, x, y0 + i * lh, { role: 'display', size: size, color: o.color || 'a2' });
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
      caps: o.caps, tracking: o.tracking, tex: null, blend: knock ? null : pal(S).mul, on: o.on, lint: o.lint });
  };

  /* a short pointer word (same call as the lab look's handwritten tag): label face, lower case, 46 px */
  L.tag = function (S, text, x, y, o) { return L.label(S, text, x, y, Object.assign({ size: 46, caps: false, tracking: 0 }, o || {})); };

  /* a textbook term: the caps word on a pink bar. One look for every term in every film, so the viewer learns
     "this is the book's word for that thing". Centred on (x, y); returns the box of word + bar. */
  L.term = function (S, text, x, y, o) {
    o = o || {};
    var size = o.size || 56, m = S.measure(String(text), { role: 'label', size: size, caps: true });
    var pad = size * 0.22, bh = Math.max(10, size * 0.2);                       /* the bar sits under the letters, not through them */
    var bar = L.block(S, x - m.w / 2 - pad, y + m.h / 2 + size * 0.1, m.w + 2 * pad, bh, { color: 'a1', seed: o.seed || seedOf('tm', x, y) });
    return union(L.label(S, text, x, y, { size: size, caps: true }), bar);
  };

  /* a named box: a word on a plate, for a stage, a place or an actor in a process. Centred on (cx, cy).
     color 'a1' = pink plate with a violet word; 'a2' = violet plate with a paper word. tone < 0.6 = pale plate, violet word. */
  L.chip = function (S, text, cx, cy, o) {
    o = o || {};
    /* the default is bold: a chip is an actor, not a caption (about 370 x 170 px or wider) */
    var size = o.size || 68, c = o.color || 'a1', m = S.measure(String(text), { role: 'label', size: size, caps: o.caps });
    var w = o.w || Math.max(m.w + size * 1.6, size * 5.5), h = o.h || size * 2.5;
    var b = L.block(S, cx - w / 2, cy - h / 2, w, h, { color: c, tone: o.tone, seed: o.seed || seedOf('ch', cx, cy) });
    var knock = (c === 'a2' || (pal(S).night && isPink(S, c))) && !(o.tone < 0.6);
    /* a pale plate is a dot screen: behind the word the dots fade out softly (a blurred paper patch, no hard
       window), so the letters do not merge with the dots and no box shows inside the chip */
    if (o.tone < 0.6 && String(text).length) {
      var sd = Math.round(size * 0.16), pw = Math.min(w - sd * 3, m.w + size * 0.3), ph = Math.min(h - sd * 3, size);
      if (pw > 0 && ph > 0) S.shape(cut(cx - pw / 2, cy - ph / 2, pw, ph, (o.seed || seedOf('ch', cx, cy)) + 'w'), { stroke: false, fill: { kind: 'flat', color: 'paper', tex: { freq: 0.5, oct: 1, blur: sd }, blend: null }, lint: false });
    }
    L.label(S, text, cx, cy, { size: size, caps: o.caps, color: knock ? 'paper' : 'ink', on: knock ? c : undefined });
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
          return L.chip(S, t, bx.cx + (oo.dx || 0), bx.cy + (oo.dy || 0), { size: size, w: bx.w, h: h, caps: caps, color: oo.color || o.color, tone: oo.tone, seed: 'rw' + i + ':' + Math.round(cx) + ':' + Math.round(cy) });
        } };
    });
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
    var b = S.math(prepTex(tex, bold), x, y, { size: o.size || 72, color: isPink(S, o.color) ? 'a2' : (o.color || 'a2'), anchor: o.anchor || 'middle', baseline: o.baseline || 'middle', bold: bold, on: o.on, lint: o.lint });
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
    return terms.map(function (t, i) {
      if (i && !hang[i]) x += gap;
      var x0 = x, q = m[i], tx = src[i]; x += q.w;
      return { tex: t, box: G.box(x0, base - q.asc, q.w, q.h),
        draw: function (oo) { oo = oo || {}; return L.eq(S, tx, x0, base, { size: size, anchor: 'start', baseline: 'alphabetic', color: oo.color || o.color, bold: bold, on: oo.on }); } };
    });
  };

  /* a filled area: flat plate, or a halftone of the ink when tone < 1 */
  L.block = function (S, x, y, w, h, o) {
    o = o || {};
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }   /* a negative size grows the other way (as in lab) */
    if (w < 0.5 || h < 0.5) return G.box(x, y, Math.max(0, w), Math.max(0, h));
    var sd = o.seed || seedOf('bk', x, y);
    paint(S, cut(x, y, w, h, sd), o.color || 'a2', o.tone, sd, false);
    return G.box(x, y, w, h);
  };
  L.unit = function (S, x, y, s, o) { o = o || {}; return L.block(S, x, y, s, s, { color: o.color || 'a2', tone: o.tone, seed: o.seed || seedOf('un', x, y) }); };

  /* a data point: one plate (a pink+violet dot would be overlap as decoration) */
  L.disc = function (S, x, y, r, o) {
    o = o || {};
    r = r || 14;
    var c = o.color || 'a2', sd = o.seed || seedOf('dc', x, y);
    if (o.hollow) {
      var w = Math.max(5, r * 0.32);
      S.circle(x, y, r - w / 2, { stroke: true, pen: penFor(S, c, w), color: isPink(S, c) ? 'a1' : 'a2', smooth: true, seed: sd, lint: false, wobble: 0.3 });
    } else paint(S, G.ellipse(x, y, r, r, Math.max(24, Math.round(r))), c, o.tone, sd, true);
    return G.box(x - r, y - r, 2 * r, 2 * r);
  };

  /* lines: 'data' 12 px, 'thin' 5, 'guide' 4 dashed, or a number */
  L.line = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var c = o.color || 'a2', w = W(o.w), dash = o.dash || (o.w === 'guide' ? [14, 11] : null);
    var P = S.line(x1, y1, x2, y2, { pen: penFor(S, c, w), color: isPink(S, c) ? 'a1' : 'a2', dash: dash, seed: o.seed, lint: o.lint });
    var bb = G.bbox(P);
    return G.box(bb.x - w / 2, bb.y - w / 2, bb.w + w, bb.h + w);
  };
  L.path = function (S, pts, o) {
    o = o || {};
    var c = o.color || 'a2', w = o.w === 0 || o.stroke === false ? 0 : W(o.w || 'data'), sd = o.seed || seedOf('pa', pts[0][0], pts[0][1]);
    if (o.fill) {
      var f = typeof o.fill === 'object' ? o.fill : { color: o.fill === true ? 'a2' : o.fill };
      paint(S, pts, f.color || c, f.tone, sd + 'f', o.smooth !== false);
    }
    if (w) S.stroke(pts, { pen: penFor(S, c, w, { cap: 'round' }), color: isPink(S, c) ? 'a1' : 'a2', close: !!o.closed, dash: o.dash || (o.w === 'guide' ? [14, 11] : null), seed: sd, lint: o.lint, wobble: o.wobble });
    var bb = G.bbox(pts);
    return G.box(bb.x - w / 2, bb.y - w / 2, bb.w + w, bb.h + w);
  };

  /* quiet axes: thin violet lines, at most 4 ticks, numbers 42 px, names 44 px (or math 60+) */
  L.axes = function (S, box, o) {
    o = o || {};
    box = boxIn(box);
    var line1 = !o.y, x = o.x || { dom: [0, 1] }, y = o.y || { dom: [0, 1] }, K = F.kit;   /* no y (or y: false) = a number line */
    var sx = K.scale(x.dom[0], x.dom[1], box.x, box.r), sy = K.scale(y.dom[0], y.dom[1], box.b, box.y);
    if (o.measure) return { sx: sx, sy: sy, box: box };   /* scales only: draws nothing, no ink, no text */
    var aw = o.w || 5, ov = o.over == null ? 22 : o.over, tl = 14, ts = o.tickSize || 42;
    /* the axis names and tick numbers are placed by this call: they are not tested against its own axis lines */
    var s0 = S.strokes.length, tx0 = S.texts.length;
    function own() { for (var k = tx0; k < S.texts.length; k++) S.texts[k].ownS = [s0, S.strokes.length]; }
    function fmt(ax, v) { return ax.fmt ? ax.fmt(v) : Math.abs(v - Math.round(v)) < 1e-9 ? K.fmt(v, 0) : K.fmt(v, 1); }
    if (line1) {   /* number line: the x axis at box.b, overshooting both ends; ticks cross it; up to 11 ticks */
      if (o.xAxis !== false) L.line(S, box.x - ov, box.b, box.r + ov, box.b, { w: aw, seed: 'axx', lint: o.lint });
      (x.ticks || []).slice(0, 11).forEach(function (v, i) {
        var px = sx(v);
        L.line(S, px, box.b - tl, px, box.b + tl, { w: 4, seed: 'tx' + i, lint: false });
        S.text(fmt(x, v), px, box.b + tl + 14, { role: 'mono', size: ts, anchor: 'middle', baseline: 'top', color: 'a2', tex: null, blend: pal(S).mul });
      });
      if (x.label) { if (x.label.tex) L.eq(S, x.label.tex, box.r + ov + 18, box.b, { size: x.label.size || 64, anchor: 'start' }); else L.label(S, x.label, box.r + ov + 18, box.b, { size: 44, anchor: 'start', caps: false }); }
      own();
      return { sx: sx, sy: sy, box: box };
    }
    if (o.xAxis !== false) L.line(S, box.x - aw / 2, box.b, box.r + ov, box.b, { w: aw, seed: 'axx', lint: o.lint });
    if (o.yAxis !== false) L.line(S, box.x, box.b + aw / 2, box.x, box.y - ov, { w: aw, seed: 'axy', lint: o.lint });
    (x.ticks || []).slice(0, 4).forEach(function (v, i) {
      var px = sx(v);
      L.line(S, px, box.b, px, box.b + tl, { w: 3, seed: 'tx' + i, lint: false });
      S.text(fmt(x, v), px, box.b + tl + 14, { role: 'mono', size: ts, anchor: 'middle', baseline: 'top', color: 'a2', tex: null, blend: pal(S).mul });
    });
    (y.ticks || []).slice(0, 4).forEach(function (v, i) {
      var py = sy(v);
      L.line(S, box.x - tl, py, box.x, py, { w: 3, seed: 'ty' + i, lint: false });
      S.text(fmt(y, v), box.x - tl - 14, py, { role: 'mono', size: ts, anchor: 'end', baseline: 'middle', color: 'a2', tex: null, blend: pal(S).mul });
    });
    function name(l, px, py, anchor) {
      if (l && l.tex) return L.eq(S, l.tex, px, py, { size: l.size || 64, anchor: anchor });
      return L.label(S, l, px, py, { size: 44, anchor: anchor, caps: false });
    }
    if (x.label) name(x.label, box.r + ov + 18, box.b, 'start');
    if (y.label) name(y.label, box.x - 12, box.y - ov - 40, 'start');
    own();
    return { sx: sx, sy: sy, box: box };
  };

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
    S.shape([end, [end[0] - hs * Math.cos(ang - sp), end[1] - hs * Math.sin(ang - sp)], [end[0] - hs * 0.78 * Math.cos(ang), end[1] - hs * 0.78 * Math.sin(ang)], [end[0] - hs * Math.cos(ang + sp), end[1] - hs * Math.sin(ang + sp)]],
      { fill: flat(S, c), stroke: false, smooth: false, seed: sd + 'h' });
    var bb = G.bbox(pts.concat([[end[0] - hs, end[1] - hs], [end[0] + hs * 0.2, end[1] + hs * 0.2]]));
    return G.box(bb.x, bb.y, bb.w, bb.h);
  };

  /* "look here": a pink plate under the subject, drifted by MIS like every pink plate. Call it before the subject. */
  L.mark = function (S, b, o) {
    o = o || {};
    var c = o.color || 'hi', sd = o.seed || 'mk';
    if (b.w == null) {   /* circle { cx, cy, r } or { x, y, r } */
      var cx = b.cx != null ? b.cx : b.x, cy = b.cy != null ? b.cy : b.y, r = b.r + (o.pad == null ? Math.max(12, b.r * 0.55) : o.pad);
      paint(S, G.ellipse(cx + MIS[0], cy + MIS[1], r, r, 48), c, o.tone, sd + Math.round(cx), true);
      return G.box(cx - r + MIS[0], cy - r + MIS[1], 2 * r, 2 * r);
    }
    var p = o.pad == null ? 18 : o.pad;
    b = boxIn(b);
    return L.block(S, b.x - p + MIS[0], b.y - p + MIS[1], b.w + 2 * p, b.h + 2 * p, { color: c, tone: o.tone, seed: sd + Math.round(b.x) });
  };

  /* a plate bar under the lower part of a number or word (pink plate: where it meets the numeral's own pink plate it
     stays one pink; the violet numeral multiplies over it to plum) */
  L.under = function (S, b, o) {
    o = o || {};
    b = boxIn(b);
    var c = o.color || 'a1', padX = Math.max(14, b.w * 0.05), h = Math.max(16, b.h * (o.k || 0.24));
    var x = b.x - padX, y = b.b - h * 0.62, w = b.w + 2 * padX, sd = o.seed || seedOf('ud', b.x, b.b);
    var pts = cut(x, y, w, h, sd);
    S.shape(pts, { fill: flat(S, c), stroke: false, smooth: false, seed: sd });
    return G.box(x, y, w, h);
  };

  /* one whole = 10 x 10 cells, filled row by row; each cell one ink state, so the counts can be counted.
     A wider gutter after every fifth row and column. */
  /* square cells, shared by L.whole and L.cells: items [{ x, y, s, color, tone, seed, key }], drawn group by group in
     the order of `keys` (each group one ink state, so its cells share one plate group; pink groups come first) */
  function drawCells(S, items, keys) {
    keys.forEach(function (key) {
      items.forEach(function (it) { if (it.key === key) L.block(S, it.x, it.y, it.s, it.s, it.tone == null ? { color: it.color, seed: it.seed } : { color: it.color, tone: it.tone, seed: it.seed }); });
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
    paint(S, cut(bx, by, w, h, sd), c, tone, sd, false);
    var fs = size * 0.98, lo = { role: 'num', size: fs, anchor: 'middle', baseline: 'middle', caps: true };
    if (tone != null && tone < 1) S.text(ch, x, y, Object.assign(lo, { color: 'a2', tex: 'inkBigV', blend: null, on: C.mix(pal(S).paper, pal(S).ink, Math.min(0.9, tone)) }));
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
    paint(S, rough(pts, sd), o.color || 'a2', o.tone, sd, false);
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
      var col = (f && f.color) || o.color || 'a2', tone = f && f.tone !== undefined ? f.tone : o.tone, key = col + '|' + (tone == null ? 1 : tone);
      if (keys.indexOf(key) < 0) keys.push(key);
      items.push({ x: x + c * pitch, y: y + r * pitch, s: s, color: col, tone: tone == null ? undefined : tone, seed: pre + ':' + c + ',' + r, key: key });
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
    S.stroke(pts, { pen: penFor(S, c, w), color: isPink(S, c) ? 'a1' : 'a2', close: full, dash: dash, seed: sd, lint: o.lint, wobble: o.wobble });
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
      paint(S, rough(pts, sd), c, o.tone, sd, false);
    } else {
      reach = r;
      if (Math.abs(a1 - a0) < 0.5) pts = [[cx, cy]];
      else { pts = [[cx, cy]].concat(arcPts(cx, cy, r, a0, a1)); paint(S, pts, c, o.tone, sd, false); }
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
    paint(S, rough(pts, sd), c, o.tone, sd, false);
    var bb = G.bbox(pts), out = G.box(bb.x, bb.y, bb.w, bb.h);
    if (o.label != null && o.label !== '') {
      var size = o.size || 56, ms = nameSize(S, o.label, size), mid = P(m, D + th + tip), at = beyond(mid[0], mid[1], nx, ny, o.gap == null ? 14 : o.gap, ms);
      out = union(out, nameAt(S, o.label, at[0], at[1], size));
    }
    return out;
  };

  /* kernel fill names (Fable.kit, Fable.figs, Fable.bio call these): plate-aware flat ink and ink halftones */
  function fillFn(kind) {
    return function (c, S) {
      c = c || (kind === 'absent' ? 'a2' : 'a1');
      if (!S) return { kind: 'flat', color: c };
      if (kind === 'flat') return flat(S, c);
      var sp = screen(S, c, kind === 'tint' ? 0.3 : kind === 'absent' ? 0.12 : 0.5);
      if (kind === 'shade') sp.ramp = { dir: 0, from: 0.2, to: 1 };
      return sp;
    };
  }
  T.fills = Object.assign({}, T.fills, { body: fillFn('flat'), part: fillFn('flat'), block: fillFn('flat'), tint: fillFn('tint'), tone: fillFn('tint'), shade: fillFn('shade'), absent: fillFn('absent') });

  T.look = L;
  TN.look = L;
  TN.fills = T.fills;
  F.riso = L;
})();
