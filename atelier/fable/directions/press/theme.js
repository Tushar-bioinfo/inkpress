/* FABLE PRESS — the house look (day theme `press`; night twin `pressnight` in ../pressnight/theme.js).

   Two voices on one page.
     PRINT  = what is true (data, shapes, totals): two-ink riso. Flat grainy blocks, no outlines, halftone for
              "amount", thick flat lines, giant two-plate numerals. Print never explains.
     PENCIL = how to see it (the tutor's hand): 4B graphite writing, arrows, circled step numbers, sums written
              out, one crayon swoosh under the answer, faint construction lines. Pencil never states a fact the
              print does not show.
   Colour code (fixed): a1 pink = before / wrong / the thing compared; a2 violet = after / right / the answer;
   plum = where they overlap (day: pink and violet plates multiply); pencil graphite = the tutor.

   ROLES   ink soft faint paper a1 a1t a2 a3 plum pencil pencilSoft cr1 cr2 (+ math)
           a1 pink fill · a1t pink TEXT (the only pink allowed as text) · a2 violet fill/line/print text · a3 lilac
           quiet fill · pencil / pencilSoft graphite text and lines · cr1 / cr2 crayon pink / lavender (strokes only)
   PENS    print (thick flat line) · printThin · pencil · construct (faint guide) · crayon (wax swoosh) · wax
           kernel names kept: outline/data = print, guide = printThin, hair = thin print, hand = pencil, accent = crayon
   FILLS   block (flat riso ink) · blockOff (block + misregistered under-plate) · tone (halftone) · ramp (halftone
           that grows left to right) · crayon (wax strokes) · hatch (pencil hatching)
           kernel names kept: body/part = block, tint = tone, shade = ramp, absent = hatch
   TYPE    role display/num = Big Shoulders Display 900 · label = Space Mono 700 caps · mono = Space Mono 700 ·
           body = Space Grotesk 600 · hand = Shantell Sans 600 · vr = KaTeX italic (use for a lone z) · math bold
   FURNITURE  meta = { lesson, title, how, step, n }: two registration marks, lesson name (top left, Space Mono
           caps), two-plate title, one how-to-read line, and (only when meta.step is set) step ticks bottom left
           with "step / n". Content area: x 104..1816, y 300..1000 (y 300..960 when step ticks show).

   HELPER KIT  Fable.press  (same API under `press` and `pressnight`; colours are role names)
   -- print voice --
   num(S, str, x, y, {size=240, color='a2', anchor, baseline, under, mis})  giant two-plate numeral -> box.
        color 'a1' prints as a1t with a pink under-plate. under: role of the offset plate, or false.
   title(S, str, x, y, {size=112, color='ink', under='a1'})          two-plate title (Big Shoulders caps) -> box
   label(S, str, x, y, {size=28, color='ink', anchor, baseline})      small print label, Space Mono caps -> box
   say(S, str, x, y, {size=32, color='ink', anchor, baseline})        print sentence, Space Grotesk -> box
   block(S, x, y, w, h, {color='a2', off=false|true|[dx,dy], under, alpha, seed})  flat riso block -> box
   tone(S, x, y, w, h, {color='a2', ramp:{dir,from,to}, pitch, r})   halftone block ("amount") -> box
   plateLine(S, pts, {color='a2', w=10, dash, seed})                  thick flat print line
   dot(S, x, y, r, {color='a2', under='a1'|false})                    two-plate print point
   pile(S, x, y, sides[], {scale=80, color='a2', gap=10, maxW, base=true, off})  squares side by side, bottoms
        on baseline y -> {boxes, w, scale, x, y, r}. maxW shrinks the scale to fit; pass the returned scale to a
        second pile so both piles share one scale.
   -- pencil voice --
   note(S, lines, x, y, {size=32, color='pencil', anchor, lh=1.22, baseline}) handwriting (>= 30 px) -> box
   arrow(S, from, to, {bend=0.18, color='pencil', dash, headSize=16, w})      pencil arrow
   circled(S, n, x, y, {r=26, size=34, color='pencil'})              hand-circled step number -> box
   sum(S, terms[], total, x, y, {size=32, colors, digits=3, round=2, lh=1.22, approx='write'|'sign'|false,
        totalColor})  column sum by hand; x = right edge of the numbers, y = first baseline. Writes each term
        to 3 places, "+", a rule, the written total, then "≈ total" rounded -> {terms, rule, total, approx, r, b}
   swoosh(S, box, {color='cr1', w=15, dy=6, second=true})            crayon underline under a word or number
   dim(S, a, b, label, {side=1, off=0, color='pencil', size=30, tick=10})  pencil dimension line -> label box
   gloss(S, word, meaning, x, y, {size=30, anchor})                  "word = meaning" pencil note -> box
   unitKey(S, x, y, side, label='1 × 1 = 1', {color='a3'})          count-the-squares key, bottom-left at x,y -> box
   frac(S, num, den, x, cy, {size=32, color, numColor})              stacked fraction by hand -> box
   ez(S, x, y, {size=40, color, anchor, tail})                       "e" with a raised KaTeX-italic z -> box
   loop(S, box, {color='pencil', pad=10})                            hand loop around a box
   construct(S, x1, y1, x2, y2, {ext=30, color})                     faint construction line past both ends
   crayon(S, poly, color, {gap, w, angle, under})  crayonRect(S, box, color, o)   wax-stroke fill of a convex shape
   -- page --
   fade(S, fn, alpha=0.4)   draw fn() dimmed (focus by fading)      steps(S, step, n, x, y)   step ticks
   reg(S, x, y)             registration mark                         f(v, d)                   number -> text
   page({n, seed, meta, draw})   registers the same page as press-p<n> AND pressnight-p<n>
*/
(function () {
  'use strict';
  var F = window.Fable, G = F.geo;

  var PAPER = '#F1E9DC', PINK = '#FF4F8B', PINKT = '#C2187E', VIO = '#3D2DA8', LILAC = '#C8AEF4';
  var GRAPH = '#2E2A33', GRAPHS = '#66606B', CR1 = '#E8457F', CR2 = '#8F74DC';
  var PLUM = F.color.multiply(PINK, VIO);

  /* the plate an ink prints on: pink inks share the pink plate, everything else the violet plate.
     Separate texture names keep the plates in separate groups, so the multiply happens BETWEEN plates. */
  function plateOf(T, c) {
    var hex = String(!c ? T.ink.a2 : (c.charAt(0) === '#' ? c : (T.ink[c] || c))).toLowerCase();
    return (T.press.pinks.indexOf(hex) >= 0) ? 'P' : 'V';
  }
  function makeFills(T) {
    var B = T.blend, A = T.press.fillAlpha, k = T.press.dotK || 1;
    function block(c) { return { kind: 'flat', color: c || 'a2', tex: 'ink' + plateOf(T, c), blend: B, alpha: A }; }
    return {
      block: block,
      blockOff: function (c) {
        var u = T.press.under[c || 'a2'] || 'a3', m = T.press.mis;
        return [Object.assign(block(u), { off: [m[0], m[1]] }), block(c)];
      },
      tone: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 13, r: 4.4 * k, angle: 22, tex: 'dot' + plateOf(T, c), blend: B }; },
      ramp: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 14, r: 6.2 * k, angle: 22, ramp: { dir: 0, from: 0.15, to: 1 }, tex: 'dot' + plateOf(T, c), blend: B }; },
      crayon: function (c) { return { kind: 'crayon', color: c || 'cr1', gap: 7, lw: 6, angle: -24, under: 0.12, tex: 'wax', blend: B }; },
      hatch: function (c) { return { kind: 'hatch', color: c || 'pencil', gap: 11, lw: 1.8, angle: -40, jit: 1.2, tex: 'pencil', blend: B, alpha: T.press.hatchAlpha }; },
      body: block, part: block,
      tint: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 13, r: 4.4 * k, angle: 22, tex: 'dot' + plateOf(T, c), blend: B }; },
      shade: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 14, r: 6.2 * k, angle: 22, ramp: { dir: 0, from: 0.15, to: 1 }, tex: 'dot' + plateOf(T, c), blend: B }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'pencilSoft', gap: 11, lw: 1.8, angle: -40, jit: 1.2, tex: 'pencil', blend: B }; }
    };
  }
  F.pressFills = makeFills;
  /* a twin theme registered before this file (pressnight) asks for its fills here */
  Object.keys(F.themes).forEach(function (id) {
    var t = F.themes[id];
    if (t.press && t.press.needFills) { t.fills = Object.assign({}, t.fills, makeFills(t)); t.press.needFills = false; }
  });

  var T = {
    id: 'press', name: 'Fable Press', kind: 'light',
    paper: { color: PAPER, tooth: { freq: 0.66, depth: 0.8, k: 1.14 },
      blotch: [{ color: '#E9DCC6', alpha: 0.5, freq: 0.0024, gain: 4, bias: -1.9, seed: 5 }] },
    ink: { ink: VIO, soft: '#5A4AAE', faint: '#B4A8DA', paper: PAPER, a1: PINK, a1t: PINKT, a2: VIO, a3: LILAC, a4: LILAC,
      plum: PLUM, pencil: GRAPH, pencilSoft: GRAPHS, cr1: CR1, cr2: CR2, math: VIO },
    fonts: {
      display: { family: "'Big Shoulders Display'", weight: 900, caps: true, tracking: 0.01, size: 112 },
      num: { family: "'Big Shoulders Display'", weight: 900, size: 240 },
      label: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.04, size: 28 },
      mono: { family: "'Space Mono'", weight: 700, size: 28 },
      body: { family: "'Space Grotesk'", weight: 600, size: 32 },
      hand: { family: "'Shantell Sans'", weight: 600, size: 32 },
      vr: { family: "'KaTeX_Math'", style: 'italic', weight: 400, size: 34 },
      math: { size: 52, bold: true }
    },
    blend: 'multiply',
    tex: {
      /* riso ink: speckle holes and a soft rough edge; P = pink plate, V = violet plate (same recipe, other seed) */
      inkV: { freq: 0.95, oct: 2, gain: 1.45, bias: 1.6, disp: 0.9 },
      inkP: { freq: 0.95, oct: 2, gain: 1.45, bias: 1.6, disp: 0.9, seed: 11 },
      inkBigV: { freq: 0.8, oct: 3, gain: 1.15, bias: 1.45, disp: 1.1 },
      inkBigP: { freq: 0.8, oct: 3, gain: 1.15, bias: 1.45, disp: 1.1, seed: 11 },
      dotV: { freq: 0.8, oct: 2, gain: 1.6, bias: 1.62 },
      dotP: { freq: 0.8, oct: 2, gain: 1.6, bias: 1.62, seed: 11 },
      inkT: { freq: 1.0, oct: 2, gain: 0.9, bias: 1.35, disp: 0.5 },
      /* crayon wax: grain stretched along the stroke so it reads as drag marks, not dots */
      wax: { freq: 0.42, oct: 3, disp: 2.6, gain: 2.3, bias: 1.95, stretch: [0.22, 1.9] },
      lead: { freq: 0.95, oct: 2, disp: 0.5, gain: 1.15, bias: 1.5 }
    },
    texText: 'inkT', texDisplay: 'inkBigV',
    pens: {
      print: { w: 10, amp: 0.45, freq: 0.5, tex: 'inkV', blend: 'multiply', cap: 'butt', color: 'a2' },
      printThin: { w: 5, amp: 0.35, freq: 0.5, tex: 'inkV', blend: 'multiply', cap: 'butt', color: 'a2' },
      pencil: { w: 3, amp: 1.3, freq: 1.4, tex: 'graphite', ribbon: true, pressure: 0.45, taper: 0.8, taperLen: 22, color: 'pencil', blend: 'multiply' },
      construct: { w: 1.9, amp: 0.6, freq: 0.5, tex: 'pencil', ribbon: true, pressure: 0.55, taper: 0.9, taperLen: 80, color: 'pencilSoft', alpha: 0.75 },
      crayon: { w: 15, amp: 1.8, freq: 0.7, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.85, taperLen: 70, blend: 'multiply', color: 'cr1' },
      wax: { w: 6.5, amp: 0.9, freq: 1.6, step: 9, tex: 'wax', ribbon: true, pressure: 0.6, taper: 0.55, taperLen: 12, blend: 'multiply', color: 'cr1' },
      outline: { w: 6, amp: 0.45, freq: 0.5, tex: 'inkV', blend: 'multiply', cap: 'butt', color: 'a2' },
      data: { w: 10, amp: 0.45, freq: 0.5, tex: 'inkV', blend: 'multiply', cap: 'butt', color: 'a2' },
      guide: { w: 4, amp: 0.35, freq: 0.5, tex: 'inkV', blend: 'multiply', cap: 'butt', color: 'a2' },
      hair: { w: 2.4, amp: 0.3, freq: 0.5, tex: 'inkV', blend: 'multiply', cap: 'butt', color: 'a2' },
      hand: { w: 3, amp: 1.3, freq: 1.4, tex: 'graphite', ribbon: true, pressure: 0.45, taper: 0.8, taperLen: 22, color: 'pencil', blend: 'multiply' },
      accent: { w: 15, amp: 1.8, freq: 0.7, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.85, taperLen: 70, blend: 'multiply', color: 'cr1' }
    },
    shadow: null,
    /* four bases, two inks: A pink, T/U violet, G lilac, C plum (both plates) */
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'plum' },
    safe: 56, floor: 28,
    press: {
      pinks: [PINK, PINKT, CR1].map(function (s) { return s.toLowerCase(); }),
      under: { a2: 'a3', ink: 'a1', a1: 'a1', a1t: 'a1', a3: 'a1', plum: 'a1', soft: 'a3' },
      textSafe: { a1: 'a1t', cr1: 'a1t' },
      mis: [7, 6], fillAlpha: null, hatchAlpha: null, dim: 0.4
    },
    furniture: function (S, m) { F.press.furniture(S, m); }
  };
  T.fills = makeFills(T);
  F.theme(T);

  if (F.press) return;   /* the kit below is theme-neutral; define it once */

  /* ======================================================================= helper kit */
  var P = (F.press = {});
  function cfg(S) { return S.theme.press; }
  function rngOf(seed) { return F.rng(F.hash(String(seed))); }
  P.f = function (v, d) { return F.kit.fmt(v, d == null ? 2 : d); };
  P.tex = function (S, c, big) { return (big ? 'inkBig' : 'ink') + plateOf(S.theme, c); };
  P.under = function (S, c) { return cfg(S).under[c] || 'a1'; };
  P.safe = function (S, c) { return cfg(S).textSafe[c] || c; };
  P.mis = function (S) { return cfg(S).mis; };

  /* ---------------- print voice ---------------- */
  P.num = function (S, str, x, y, o) {
    o = o || {};
    var c = o.color || 'a2', size = o.size || 240, mis = o.mis || cfg(S).mis, u = o.under === false ? null : (o.under || P.under(S, c));
    var base = { role: o.role || 'num', size: size, anchor: o.anchor, baseline: o.baseline, blend: S.theme.blend || null, caps: o.caps, tracking: o.tracking };
    if (u) S.text(str, x + mis[0], y + mis[1], Object.assign({}, base, { color: u, lint: false, tex: P.tex(S, u, true) }));
    return S.text(str, x, y, Object.assign({}, base, { color: P.safe(S, c), tex: P.tex(S, c, true) }));
  };
  P.title = function (S, str, x, y, o) {
    o = o || {};
    return P.num(S, str, x, y, Object.assign({ role: 'display', size: 112, color: 'ink', under: 'a1', mis: [6, 5] }, o));
  };
  P.label = function (S, str, x, y, o) {
    o = o || {};
    return S.text(str, x, y, Object.assign({ role: 'label', size: 28, color: 'ink' }, o, { color: P.safe(S, o.color || 'ink') }));
  };
  P.say = function (S, str, x, y, o) {
    o = o || {};
    return S.text(str, x, y, Object.assign({ role: 'body', size: 32, color: 'ink' }, o, { color: P.safe(S, o.color || 'ink') }));
  };
  /* a block with hand-cut corners (a pixel or so off square) */
  function cut(x, y, w, h, seed) {
    var r = rngOf(seed), j = Math.min(1.6, Math.min(w, h) * 0.04);
    return [[x + (r() - 0.5) * j, y + (r() - 0.5) * j], [x + w + (r() - 0.5) * j, y + (r() - 0.5) * j], [x + w + (r() - 0.5) * j, y + h + (r() - 0.5) * j], [x + (r() - 0.5) * j, y + h + (r() - 0.5) * j]];
  }
  P.blockSpec = function (S, c, alpha) {
    return { kind: 'flat', color: c, tex: P.tex(S, c), blend: S.theme.blend || null, alpha: alpha != null ? alpha : cfg(S).fillAlpha };
  };
  P.block = function (S, x, y, w, h, o) {
    o = o || {};
    var c = o.color || 'a2', seed = o.seed || ('bk' + Math.round(x) + ':' + Math.round(y));
    if (w < 0.5 || h < 0.5) return G.box(x, y, w, h);
    if (o.off) {
      var m = o.off === true ? cfg(S).mis : o.off, u = o.under || P.under(S, c);
      S.shape(cut(x + m[0], y + m[1], w, h, seed + 'u'), { fill: P.blockSpec(S, u, o.alpha), stroke: false, smooth: false, seed: seed + 'u' });
    }
    S.shape(cut(x, y, w, h, seed), { fill: P.blockSpec(S, c, o.alpha), stroke: false, smooth: false, seed: seed });
    return G.box(x, y, w, h);
  };
  P.tone = function (S, x, y, w, h, o) {
    o = o || {};
    var c = o.color || 'a2', pts = cut(x, y, w, h, o.seed || 'tn' + x + y);
    S.fill({ d: G.poly(pts, true), bb: G.bbox(pts) }, { kind: 'halftone', color: c, pitch: o.pitch || 13, r: (o.r || 4.4) * (cfg(S).dotK || 1), angle: o.angle == null ? 22 : o.angle, ramp: o.ramp || null, tex: 'dot' + plateOf(S.theme, c), blend: S.theme.blend || null }, { seed: o.seed });
    return G.box(x, y, w, h);
  };
  P.plateLine = function (S, pts, o) {
    o = o || {};
    var c = o.color || 'a2';
    return S.stroke(pts, { pen: 'print', color: c, w: o.w, tex: P.tex(S, c), dash: o.dash, seed: o.seed, lint: o.lint === true, alpha: o.alpha });
  };
  P.dot = function (S, x, y, r, o) {
    o = o || {};
    var c = o.color || 'a2', u = o.under === false ? null : (o.under || 'a1'), m = cfg(S).mis, sd = o.seed || ('dt' + Math.round(x) + ':' + Math.round(y));
    if (u) S.circle(x + m[0] * 0.6, y + m[1] * 0.6, r, { fill: P.blockSpec(S, u, 1), stroke: false, seed: sd + 'u' });
    S.circle(x, y, r, { fill: P.blockSpec(S, c, 1), stroke: false, seed: sd });
  };
  P.pile = function (S, x, y, sides, o) {
    o = o || {};
    var gap = o.gap == null ? 10 : o.gap, sc = o.scale || 80, tot = sides.reduce(function (a, s) { return a + Math.abs(s); }, 0);
    if (o.maxW && tot * sc + gap * (sides.length - 1) > o.maxW) sc = (o.maxW - gap * (sides.length - 1)) / tot;
    var at = x, boxes = [];
    if (o.base !== false) P.construct(S, x, y, x + tot * sc + gap * (sides.length - 1), y, { ext: 34, seed: 'pb' + x + y });
    sides.forEach(function (s, i) {
      var w = Math.abs(s) * sc;
      boxes.push(P.block(S, at, y - w, w, w, { color: o.color || 'a2', off: o.off, seed: (o.seed || 'pl') + i + ':' + x }));
      at += w + (w > 0.5 ? gap : 0);
    });
    return { boxes: boxes, w: at - gap - x, scale: sc, x: x, y: y, r: at - gap };
  };

  /* ---------------- pencil voice ---------------- */
  P.note = function (S, lines, x, y, o) {
    o = o || {};
    return S.textBlock(lines, x, y, { role: 'hand', size: o.size || 32, color: o.color || 'pencil', anchor: o.anchor, baseline: o.baseline, lh: o.lh || 1.22, tex: 'lead', maxW: o.maxW });
  };
  P.arrow = function (S, a, b, o) {
    o = o || {};
    return S.arrow(a, b, { pen: 'pencil', color: o.color || 'pencil', bend: o.bend == null ? 0.18 : o.bend, headSize: o.headSize || 16, w: o.w, dash: o.dash, seed: o.seed, lint: o.lint });
  };
  P.circled = function (S, n, x, y, o) {
    o = o || {};
    var r = o.r || 26, rnd = rngOf('st' + n + x + y), pts = [];
    S.text(String(n), x, y + 1, { role: 'hand', size: o.size || 34, anchor: 'middle', baseline: 'middle', color: o.color || 'pencil', tex: 'lead' });
    var a0 = -2.0 + rnd() * 0.3, N = 30;
    for (var i = 0; i <= N; i++) { var a = a0 + (2 * Math.PI + 0.55) * i / N, rr = r * (1 + 0.06 * Math.sin(a * 2 + rnd())) + i * 0.12; pts.push([x + rr * Math.cos(a) * 1.08, y + rr * Math.sin(a)]); }
    S.stroke(pts, { pen: 'pencil', color: o.ring || o.color || 'pencil', w: 2.8, lint: false, seed: 'ring' + n + x, anchor: false });
    return G.box(x - r * 1.1, y - r, r * 2.2, r * 2);
  };
  P.sum = function (S, terms, total, x, y, o) {
    o = o || {};
    var d = o.digits == null ? 3 : o.digits, k = Math.pow(10, d), size = o.size || 32, lh = size * (o.lh || 1.22);
    var cols = Array.isArray(o.colors) ? o.colors : terms.map(function () { return o.colors || 'pencil'; });
    var tf = { role: 'hand', size: size, anchor: 'end', tex: 'lead' }, out = { terms: [] }, maxW = 0;
    var wsum = terms.reduce(function (a, v) { return a + Math.round(v * k); }, 0) / k;
    terms.forEach(function (v, i) {
      var b = S.text(P.f(v, d), x, y + i * lh, Object.assign({}, tf, { color: P.safe(S, cols[i]) }));
      out.terms.push(b); maxW = Math.max(maxW, b.w);
    });
    var yl = y + (terms.length - 1) * lh;
    S.text('+', x - maxW - 16, yl, Object.assign({}, tf, { color: 'pencilSoft' }));
    var ry = yl + size * 0.45, x0 = x - maxW - 56;
    S.line(x0, ry + 2, x + 10, ry - 1, { pen: 'pencil', w: 2.6, lint: false, seed: 'sr' + x + y });
    var ty = ry + size * 1.25;
    out.rule = [x0, ry, x + 10];
    out.total = S.text(P.f(wsum, d), x, ty, Object.assign({}, tf, { color: o.totalColor || 'pencil' }));
    out.approx = null;
    var ap = o.approx == null ? 'write' : o.approx;
    if (ap === 'sign') out.approx = S.text('≈', x + 16, ty, { role: 'hand', size: size * 1.25, color: 'pencilSoft', tex: 'lead' });
    else if (ap) out.approx = S.text([{ t: '≈ ', color: 'pencilSoft' }, { t: P.f(total, o.round == null ? 2 : o.round), color: o.totalColor || 'pencil' }], x + 16, ty, { role: 'hand', size: size, tex: 'lead' });
    out.r = out.approx ? out.approx.r : x; out.b = out.total.b; out.ty = ty; out.written = wsum;
    return out;
  };
  P.swoosh = function (S, b, o) {
    o = o || {};
    var y = b.b + (o.dy != null ? o.dy : 6), x0 = b.x - 10, x1 = b.r + 18, c = o.color || 'cr1', sd = o.seed || 'sw' + Math.round(b.x) + Math.round(b.y);
    var rnd = rngOf(sd), wax = S.theme.pens.wax, n = o.strokes || 4, W = x1 - x0;
    /* a few long wax strokes laid one under the other, each starting and lifting at its own place, rising a
       little to the right: it reads as crayon pulled across the paper, not as a smear or a pattern */
    for (var i = 0; i < n; i++) {
      var a0 = x0 + rnd() * W * 0.08 + (i % 2) * 14, a1 = x1 - rnd() * W * 0.1 - (i === n - 1 ? W * 0.18 : 0), yy = y + i * (o.gapY || 5.5), bow = (rnd() - 0.3) * 5;
      S.stroke([[a0, yy + 5], [a0 + (a1 - a0) * 0.4, yy + 6 + bow], [a0 + (a1 - a0) * 0.75, yy + 3 + bow * 0.5], [a1, yy - 4]],
        { pen: Object.assign({}, wax, { w: (o.w || 9) * (i === 0 ? 1.15 : 0.8 + rnd() * 0.35), alpha: 0.8 + rnd() * 0.2, taperLen: 40, taper: 0.8 }), color: c, lint: false, seed: sd + i });
    }
  };
  P.dim = function (S, a, b, label, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, off = o.off || 0, t = o.tick || 10;
    var p = [a[0] + nx * off, a[1] + ny * off], q = [b[0] + nx * off, b[1] + ny * off], c = o.color || 'pencil', sd = o.seed || 'dm' + Math.round(a[0]) + Math.round(a[1]);
    var so = { pen: 'pencil', color: c, w: 2.4, lint: false };
    S.line(p[0] - ux * 8, p[1] - uy * 8, q[0] + ux * 8, q[1] + uy * 8, Object.assign({ seed: sd }, so));
    /* architect ticks: short slashes at 45 degrees */
    [p, q].forEach(function (e, i) {
      var sx = (ux + nx) * 0.7071 * t, sy = (uy + ny) * 0.7071 * t;
      S.line(e[0] - sx, e[1] - sy, e[0] + sx, e[1] + sy, Object.assign({ seed: sd + 't' + i, w: 3 }, so));
    });
    if (off) { P.construct(S, a[0], a[1], p[0], p[1], { ext: 6, seed: sd + 'e0' }); P.construct(S, b[0], b[1], q[0], q[1], { ext: 6, seed: sd + 'e1' }); }
    if (label == null) return null;
    var sd2 = o.side || 1, g = o.gap || 16, mx = (p[0] + q[0]) / 2 + nx * g * sd2, my = (p[1] + q[1]) / 2 + ny * g * sd2, horiz = Math.abs(ux) > Math.abs(uy);
    return S.text(label, mx, my, { role: 'hand', size: o.size || 30, color: o.textColor || c, tex: 'lead', anchor: horiz ? 'middle' : (nx * sd2 > 0 ? 'start' : 'end'), baseline: horiz ? (ny * sd2 > 0 ? 'top' : 'alphabetic') : 'middle' });
  };
  P.gloss = function (S, word, meaning, x, y, o) {
    o = o || {};
    var size = o.size || 30;
    var b = S.text([{ t: word, color: o.color || 'pencil' }, { t: ' = ' + meaning, color: 'pencilSoft' }], x, y, { role: 'hand', size: size, anchor: o.anchor, baseline: o.baseline, tex: 'lead' });
    var ww = S.measure(word, { role: 'hand', size: size }).w;
    S.stroke([[b.x - 2, b.baseline + 9], [b.x + ww * 0.55, b.baseline + 10], [b.x + ww + 4, b.baseline + 7]], { pen: 'pencil', w: 2.2, lint: false, seed: 'gl' + x + y });
    return b;
  };
  P.unitKey = function (S, x, y, side, label, o) {
    o = o || {};
    var b = P.block(S, x, y - side, side, side, { color: o.color || 'a3', seed: 'uk' + x });
    S.rect(x, y - side, side, side, { sharp: true, pen: 'pencil', w: 2.2, cross: 7, stroke: true, lint: false, seed: 'uko' + x });
    var lb = S.text(label == null ? '1 × 1 = 1' : label, x + side + 16, y - side / 2, { role: 'hand', size: o.size || 30, color: o.textColor || 'pencil', baseline: 'middle', tex: 'lead' });
    return G.box(x, Math.min(y - side, lb.y), lb.r - x, Math.max(y, lb.b) - Math.min(y - side, lb.y));
  };
  P.frac = function (S, num, den, x, cy, o) {
    o = o || {};
    var sz = o.size || 32, wN = S.measure(num, { role: 'hand', size: sz }).w, wD = S.measure(den, { role: 'hand', size: sz }).w, w = Math.max(wN, wD) + 14, cx = x + w / 2;
    var a = S.text(num, cx, cy - 13, { role: 'hand', size: sz, color: P.safe(S, o.numColor || o.color || 'pencil'), anchor: 'middle', tex: 'lead' });
    S.line(x, cy, x + w, cy - 1.5, { pen: 'pencil', w: 2.6, lint: false, seed: 'fr' + x + cy });
    var b = S.text(den, cx, cy + 13, { role: 'hand', size: sz, color: P.safe(S, o.color || 'pencil'), anchor: 'middle', baseline: 'top', tex: 'lead' });
    return G.box(x, a.y, w, b.b - a.y);
  };
  P.ez = function (S, x, y, o) {
    o = o || {};
    var sz = o.size || 40;
    return S.text([{ t: 'e' }, { t: 'z', role: 'vr', size: Math.max(30, sz * 0.7), dy: -sz * 0.42 }].concat(o.tail ? [{ t: o.tail, dy: sz * 0.42 }] : []), x, y, { role: o.role || 'hand', size: sz, color: P.safe(S, o.color || 'pencil'), anchor: o.anchor, baseline: o.baseline, tex: o.role ? undefined : 'lead' });
  };
  P.loop = function (S, b, o) {
    o = o || {};
    var pad = o.pad == null ? 10 : o.pad, rx = b.w / 2 + pad, ry = b.h / 2 + pad, cx = b.x + b.w / 2, cy = b.y + b.h / 2, rnd = rngOf('lp' + cx + cy), pts = [];
    var a0 = -2.4 + rnd() * 0.4, N = 40;
    for (var i = 0; i <= N; i++) { var a = a0 + (2 * Math.PI + 0.5) * i / N, k = 1 + 0.05 * Math.sin(a * 3 + rnd() * 6) + i * 0.002; pts.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]); }
    S.stroke(pts, { pen: 'pencil', color: o.color || 'pencil', w: o.w || 2.8, lint: false, seed: 'loop' + cx + cy, anchor: false });
  };
  P.construct = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, e = o.ext == null ? 30 : o.ext;
    return S.line(x1 - dx / L * e, y1 - dy / L * e, x2 + dx / L * e, y2 + dy / L * e, { pen: 'construct', color: o.color, lint: false, seed: o.seed, dash: o.dash });
  };
  /* where a line o + t*d enters and leaves a convex polygon */
  function hits(poly, ox, oy, dx, dy) {
    var ts = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      var wx = a[0] - ox, wy = a[1] - oy, t = (wx * ey - wy * ex) / den, s = (wx * dy - wy * dx) / den;
      if (s >= -1e-6 && s <= 1 + 1e-6) ts.push(t);
    }
    return ts.length < 2 ? null : [Math.min.apply(null, ts), Math.max.apply(null, ts)];
  }
  P.crayon = function (S, poly, color, o) {
    o = o || {};
    var bb = G.bbox(poly), cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, R = Math.hypot(bb.w, bb.h) / 2 + 4;
    var rnd = rngOf(o.seed || ('cr' + cx + ':' + cy)), base = S.theme.pens.wax, c = color || 'cr1', ang = o.angle != null ? o.angle : -24, gap = o.gap || 7, w = o.w || base.w, al = o.alpha || 0.9;
    var layers = [{ angle: ang, gap: gap, w: w, a: al }, { angle: ang + 14, gap: gap * 2.1, w: w * 0.8, a: al * 0.6 }];
    if (o.under !== 0) S.fill({ d: G.poly(poly, true), bb: bb }, { kind: 'flat', color: c, alpha: o.under || 0.12, tex: 'wax', blend: S.theme.blend || null });
    layers.forEach(function (L, li) {
      var an = L.angle * Math.PI / 180, dx = Math.cos(an), dy = Math.sin(an), nx = -dy, ny = dx;
      for (var k = -R; k <= R; k += L.gap) {
        var off = k + (rnd() - 0.5) * L.gap * 0.45, ox = cx + nx * off, oy = cy + ny * off, h = hits(poly, ox, oy, dx, dy);
        if (!h) continue;
        var t0 = h[0] + 1.5 + (rnd() - 0.35) * 5, t1 = h[1] - 1.5 - (rnd() - 0.35) * 5;
        if (t1 - t0 < 5) continue;
        var bow = (rnd() - 0.5) * 3, tm = (t0 + t1) / 2;
        var pts = [[ox + dx * t0, oy + dy * t0], [ox + dx * tm + nx * bow, oy + dy * tm + ny * bow], [ox + dx * t1, oy + dy * t1]];
        S.stroke(pts, { pen: Object.assign({}, base, { w: L.w * (0.72 + rnd() * 0.5), alpha: L.a * (0.62 + rnd() * 0.38) }), color: c, seed: (o.seed || 'cr') + ':' + li + ':' + Math.round(k), lint: false });
      }
    });
  };
  P.crayonRect = function (S, b, color, o) { P.crayon(S, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], color, o); };

  /* ---------------- page furniture ---------------- */
  P.fade = function (S, fn, a) { S.push({ alpha: a == null ? cfg(S).dim : a }); fn(); S.pop(); };
  P.reg = function (S, x, y) {
    var m = cfg(S).mis;
    [['a2', 0, 0, 'inkV'], ['a1', m[0] * 0.6, m[1] * 0.6, 'inkP']].forEach(function (p) {
      var cx = x + p[1], cy = y + p[2], so = { pen: 'hair', color: p[0], w: 2.4, lint: false, tex: p[3] };
      S.circle(cx, cy, 10, Object.assign({ smooth: true }, so));
      S.line(cx - 17, cy, cx + 17, cy, Object.assign({ wobble: 0 }, so));
      S.line(cx, cy - 17, cx, cy + 17, Object.assign({ wobble: 0 }, so));
    });
  };
  /* step ticks: done = small violet block, current = pink block with a pencil ring, to come = pencil outline */
  P.steps = function (S, step, n, x, y) {
    var s = 26, g = 14, at = x;
    for (var i = 1; i <= n; i++) {
      if (i < step) P.block(S, at, y - s, s, s, { color: 'a2', seed: 'tk' + i });
      else if (i === step) { P.block(S, at, y - s - 8, s + 8, s + 8, { color: 'a1', off: true, under: 'a3', seed: 'tk' + i }); at += 16; }
      else S.rect(at, y - s, s, s, { sharp: true, pen: 'construct', w: 2, cross: 4, lint: false, seed: 'tq' + i });
      at += s + g;
    }
    return S.text(step + ' / ' + n, at + 10, y - s / 2, { role: 'mono', size: 30, color: 'soft', baseline: 'middle' });
  };
  P.furniture = function (S, m) {
    P.reg(S, 34, 34); P.reg(S, S.W - 40, S.H - 40);
    if (m.lesson) P.label(S, m.lesson, 104, 94, { size: 28, color: 'soft' });
    if (m.title) P.title(S, m.title, 100, 202, { size: m.titleSize || 112 });
    if (m.how) P.say(S, m.how, 104, 256, { size: 30 });
    if (m.step) P.steps(S, m.step, m.n || m.step, 104, 1012);
  };
  /* the same drawing registered for both themes: a page never forks between day and night */
  P.page = function (def) {
    ['press', 'pressnight'].forEach(function (t) { F.page(Object.assign({}, def, { id: t + '-p' + def.n })); });
  };
})();
