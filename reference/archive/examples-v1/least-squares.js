/* least-squares — "Which line fits best?" A narrated film for the round-3 film engine (FILM.md, ROUND3.md §4).

   One lit thing per beat; the light walks, the camera leans and comes back. Kit calls only (Fable.look = L), role
   names only, so the film renders unchanged in the `riso` and `lab` looks. Every number on screen and in the
   voice is computed here from DATA.fit; nothing is typed in.

   Scenes, in order: card · plot (dots, two guesses, one miss read off, every miss) · cancel (the easy score adds to
   zero) · square (one miss swings into a square) · double (miss 1 -> 1, miss 2 -> 4) · plot (six squares) · pile
   (the six squares, total 6.71) · plot (turn the line, squares shrink) · bowl (score against tilt; the bottom) ·
   compare (6.71 beside 0.94) · formula (the light walks over the terms) · card.

   Colour code: a1 pink = the first try, the thing judged; a2 violet = the better one, the result; L.mark = look here.
   Riso draw order: pink parts are declared before violet parts where they overlap; L.mark before its subject. */
(function () {
  /* ---------------------------------------------------------------- DATA (inlined from the studio's content/data.js
     by kit/tools/sync-examples.mjs: the code that computes the numbers, so nothing is typed in) */
  var DATA = (function () {
    var D = {};
    /* 1. Least squares: six points, the line through the mean with slope m, and its squared misses. */
    (function () {
      var pts = [[1, 1.6], [2, 2.1], [3, 3.9], [4, 3.6], [5, 5.4], [6, 5.8]], n = pts.length, xb = 0, yb = 0, sxy = 0, sxx = 0;
      pts.forEach(function (p) { xb += p[0] / n; yb += p[1] / n; });
      pts.forEach(function (p) { sxy += (p[0] - xb) * (p[1] - yb); sxx += (p[0] - xb) * (p[0] - xb); });
      var best = sxy / sxx;
      function line(m) { return { m: m, b: yb - m * xb }; }
      function res(m) { var l = line(m); return pts.map(function (p) { return p[1] - (l.m * p[0] + l.b); }); }
      function sse(m) { return res(m).reduce(function (a, r) { return a + r * r; }, 0); }
      D.fit = { pts: pts, xbar: xb, ybar: yb, sxx: sxx, best: best, bad: 0.3, line: line, res: res, sse: sse, dom: [0, 7] };
    })();
    D.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('-', '−'); };
    return D;
  })();
  var F = Fable, D = DATA, fit = D.fit, fmt = D.fmt;
  var E = F.filmEase;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  function r2(v) { return Math.round(v * 100) / 100 + 0; }          /* so a tiny -1e-16 prints as 0.00, not -0.00 */

  /* ---------------------------------------------------------------- numbers (all from DATA.fit) */
  var PTS = fit.pts, BAD = fit.bad, BEST = fit.best, STEEP = 1.2;     /* STEEP: the second guess's slope (an input) */
  var RB = fit.res(BAD), SSE_BAD = fit.sse(BAD), SSE_BEST = fit.sse(BEST);
  var K = 4;                                                         /* the dot we lean on: (5, 5.4) */
  var LB = fit.line(BAD), YLINE = LB.m * PTS[K][0] + LB.b, MISS = RB[K], AREA = MISS * MISS;
  var UPK = [], DNK = [];
  RB.forEach(function (r, k) { (r > 0 ? UPK : DNK).push(k); });
  var UPS = sum(UPK.map(function (k) { return RB[k]; })), DNS = sum(DNK.map(function (k) { return RB[k]; }));
  var ZERO = r2(UPS + DNS);
  var ORDER = PTS.map(function (p, k) { return k; }).sort(function (a, b) { return Math.abs(RB[b]) - Math.abs(RB[a]); });
  var BIG = ORDER[0];                                                /* the dot with the biggest miss */
  /* the area, printed so a viewer who multiplies the shown miss by itself gets the shown area: the most places
     (2, then 1) at which round(miss, 2)^2 and the true area agree. At slope 0.30 dot 4 needs 1 place (1.22^2 = 1.4884,
     true area 1.4803: both 1.5); only the tiny misses (dots 2, 3) agree at 2 places. */
  var MISS_S = fmt(MISS, 2), AD = 2;
  while (AD > 0 && fmt(Math.pow(+MISS_S, 2), AD) !== fmt(AREA, AD)) AD--;
  var AREA_S = fmt(AREA, AD);
  /* a printed number, spoken: "1.5" -> "one point five", "−2.85" -> "minus two point eight five" (voice = screen) */
  var DIG = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  function words(s) {
    return s.split('').map(function (ch) { return ch === '−' || ch === '-' ? 'minus' : ch === '.' ? 'point' : DIG[+ch]; }).join(' ');
  }

  /* ---------------------------------------------------------------- the plot: 1400 x 720, on the 40 px grid in both looks */
  var PBOX = F.geo.box(280, 180, 1400, 720);
  function sx(x) { return PBOX.x + x * PBOX.w / 7; }                  /* x: 0..7 */
  function sy(y) { return PBOX.b - (y - 1) * PBOX.h / 6; }            /* y: 1..7 */
  var R = 18;                                                        /* dot radius */
  /* which way each square grows from its gap (layout only: away from the neighbour it would touch) */
  var DIR = [-1, 1, 1, 1, -1, 1];
  /* the line y = m x + b, cut to the plot */
  function seg(m) {
    var l = fit.line(m), xa = 0.15, xb = 6.85;
    if (l.m > 0) { xa = Math.max(xa, (1 - l.b) / l.m); xb = Math.min(xb, (7 - l.b) / l.m); }
    return [xa, l.m * xa + l.b, xb, l.m * xb + l.b];
  }
  /* staggered arrival inside a part: 0..1, from `delay` s after the part appeared, over `dur` s.
     since < 0 only happens while measuring or fading out: draw in full then. */
  function lag(c, name, delay, dur) {
    var s = c.since(name);
    if (s < 0) return 1;
    return E(clamp((s - delay) / dur, 0, 1));
  }
  /* the same, read from another part: 0 while that part is not shown */
  function after(c, name, dur) {
    var s = c.since(name);
    return s < 0 ? 0 : E(clamp(s / dur, 0, 1));
  }

  /* scene "plot": axes, six dots, the pink line (and a steeper violet one), one miss read off, six misses, six squares.
     Part order = print order: pink (line, squares, gaps, the mark) before violet (axes, line2, dots, readings). */
  function plot(S, c) {
    var L = F.look, m = c.v('m', BAD), ln = fit.line(m);
    function yl(x) { return ln.m * x + ln.b; }
    c.part('line', function () {
      var s = seg(m);
      L.line(S, sx(s[0]), sy(s[1]), sx(s[2]), sy(s[3]), { color: 'a1', w: 'data', seed: 'line' });
    }, { wipe: 'right', dur: 1.2 });
    PTS.forEach(function (p, k) {
      c.part('sq:' + k, function () {
        var u = lag(c, 'sq:' + k, 0.12 * k, 0.8), y0 = sy(p[1]), y1 = sy(yl(p[0])), side = Math.abs(y1 - y0), x = sx(p[0]), w = side * u;
        L.block(S, DIR[k] > 0 ? x : x - w, Math.min(y0, y1), w, side, { color: 'a1', seed: 'sq' + k });
      });
    });
    PTS.forEach(function (p, k) {
      c.part('gap:' + k, function () {
        var u = lag(c, 'gap:' + k, k === K ? 0 : 0.1 * k, 0.8), x = sx(p[0]), y0 = sy(p[1]), y1 = sy(yl(p[0]));
        if (k === K && c.since('gap:0') < 0) L.mark(S, { cx: x, cy: y0, r: R }, { seed: 'mk' });    /* look here: the one dot */
        L.gap(S, x, y0, y0 + (y1 - y0) * u, { color: 'a1', seed: 'gap' + k });
      });
    });
    c.part('axes', function () {
      L.axes(S, PBOX, { x: { dom: [0, 7], ticks: [0, 2, 4, 6], label: 'x' }, y: { dom: [1, 7], ticks: [2, 4, 6], label: 'y' } });
    });
    c.part('line2', function () {
      var s = seg(STEEP);
      L.line(S, sx(s[0]), sy(s[1]), sx(s[2]), sy(s[3]), { color: 'a2', w: 'data', seed: 'line2' });
    }, { wipe: 'right', dur: 1.2 });
    PTS.forEach(function (p, k) {
      c.part('dot:' + k, function () {
        var u = lag(c, 'dot:' + k, 0.16 * k, 0.5);
        if (u < 0.02) return;
        L.disc(S, sx(p[0]), sy(p[1]) - 40 * (1 - u), R * u, { color: 'ink', seed: 'dot' + k });
      });
    });
    /* the one miss, read off: across to the side for the dot and for the line, then the difference */
    var gx = sx(PTS[K][0]), gy0 = sy(PTS[K][1]), gy1 = sy(YLINE), gm = (gy0 + gy1) / 2;
    c.part('read:dot', function () {
      L.line(S, gx - R - 8, gy0, PBOX.x, gy0, { color: 'a2', w: 'guide', seed: 'rd' });
      L.label(S, fmt(PTS[K][1], 1), PBOX.x + 22, gy0 - 46, { anchor: 'start', size: 60 });
    }, { wipe: 'left', dur: 0.9 });
    c.part('read:line', function () {
      L.line(S, gx - 8, gy1, PBOX.x, gy1, { color: 'a2', w: 'guide', seed: 'rl' });
      L.label(S, fmt(YLINE, 2), PBOX.x + 22, gy1 - 46, { anchor: 'start', size: 60 });
    }, { wipe: 'left', dur: 0.9 });
    c.part('read:name', function () {
      L.label(S, 'miss', gx + 46, gm - 34, { anchor: 'start', size: 46 });
    });
    c.part('read:num', function (q) {
      L.num(S, fmt(MISS * q, 2), gx - 46, gm, { size: 80, anchor: 'end', color: 'a1' });
    }, { dur: 1.0 });
  }

  /* scene "cancel": the pink line laid flat, its six misses as arrows from the line to the dot (up ones stand
     above it, down ones hang below it). su: the up arrows slide together and stack. sd: the down arrows slide up
     and stack tip to tail from the top of the up stack, back down; they end on the line. add: the two stacks
     cancel and shrink into the line while 0.00 counts down. Same scale as the plot (120 px a unit). */
  var BASEY = 430, UC = 120, BX0 = 480, BX1 = 1440, UPX = 915, DNX = 1005, BASEX = (UPX + DNX) / 2, ZY = BASEY + 300;
  var UPH = UPS * UC;
  function spx(k) { return 520 + k * 176; }
  function arrowV(S, x, y0, y1, seed) {           /* one miss: an upright arrow from y0 to y1 (no bend) */
    var len = Math.abs(y1 - y0);
    if (len < 3) return;
    F.look.arrow(S, x, y0, x, y1, { color: 'a1', w: 12, bend: 0, head: Math.min(40, len * 0.7), seed: seed });
  }
  function cancel(S, c) {
    var L = F.look, su = c.v('su', 0), sd = c.v('sd', 0), add = c.v('add', 0), keep = 1 - add;
    c.part('base', function () {
      L.line(S, BX0, BASEY, BX1, BASEY, { color: 'a1', w: 'data', seed: 'base' });
    });
    c.part('miss:up', function () {
      var y = BASEY;
      UPK.forEach(function (k, j) {
        var h = RB[k] * UC * keep, g = lag(c, 'miss:up', 0.1 * j, 0.6);
        var x = spx(k) + (UPX - spx(k)) * su, yb = BASEY + (y - BASEY) * su;
        arrowV(S, x, yb, yb - h * g, 'u' + k);
        y -= h;
      });
      if (su > 0.02 && keep > 0.02) c.dim(Math.min(su, keep), function () {
        L.num(S, fmt(UPS * su, 2), UPX - 64, BASEY - UPH / 2, { size: 130, anchor: 'end', color: 'a1', maxW: 250 });     /* maxW: lab numerals are wider; keeps the lean centred in both looks */
      });
    });
    c.part('miss:dn', function () {
      var y = BASEY - UPH * keep;                 /* stacked: start at the tip of the up stack */
      DNK.forEach(function (k, j) {
        var h = -RB[k] * UC * keep, g = lag(c, 'miss:dn', 0.1 * j, 0.6);
        var x = spx(k) + (DNX - spx(k)) * sd, yt = BASEY + (y - BASEY) * sd;
        arrowV(S, x, yt, yt + h * g, 'd' + k);
        y += h;
      });
      if (sd > 0.02 && keep > 0.02) c.dim(Math.min(sd, keep), function () {
        L.num(S, fmt(DNS * sd, 2), DNX + 64, BASEY - UPH / 2, { size: 130, anchor: 'start', color: 'a1', maxW: 310 });
      });
    });
    c.part('zero', function (q) {
      L.num(S, fmt(UPS + (ZERO - UPS) * q, 2), 960, ZY, { size: 290, color: 'a1' });
    }, { dur: 1.2 });
  }

  /* scene "square": one miss, huge and centred; it swings out into a square; its area */
  var SQU = 480, SIDE = Math.abs(MISS) * SQU;
  function square(S, c) {
    var L = F.look, u = after(c, 'sq', 1.0), x0 = 960 - SIDE / 2 * u, top = 540 - SIDE / 2;
    c.part('sq', function (q) {
      L.block(S, x0, top, SIDE * q, SIDE, { color: 'a1', seed: 'bigsq' });
    }, { dur: 1.0 });
    c.part('gap', function () {
      L.gap(S, x0, top + SIDE, top, { color: 'a1', seed: 'biggap' });
    }, { wipe: 'up', dur: 0.8 });
    c.part('side', function () {
      L.label(S, 'miss', x0 - 50, 540, { anchor: 'end', size: 52 });
    });
    c.part('area', function (q) {
      L.num(S, fmt(AREA * q, AD), x0 + SIDE / 2, 540, { size: 200, color: 'a2' });
    }, { dur: 1.0 });
  }

  /* scene "double": a miss of 1 makes 1 unit square; a miss of 2 makes 4 */
  var DU = 200, DBASE = 660;                    /* the wide view (both groups and their numbers) centred on y = 540 */
  function dbl(S, c) {
    var L = F.look;
    [['one', 1, 560], ['two', 2, 1000]].forEach(function (g) {
      var name = g[0], n = g[1], gx = g[2];
      c.part(name, function () {
        var ug = lag(c, name, 0, 0.6), us = lag(c, name, 0.6, 1.0), W = n * DU * us;
        for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
          var w = clamp(W - j * DU, 0, DU);
          if (w > 10) L.block(S, gx + j * DU + 5, DBASE - (i + 1) * DU + 5, w - 10, DU - 10, { color: 'a1', seed: name + i + j });
        }
        L.gap(S, gx, DBASE, DBASE - n * DU * ug, { color: 'a1', seed: 'g' + name });
        L.num(S, String(n), gx - 50, DBASE - n * DU / 2, { size: 120, anchor: 'end', color: 'a2' });
        if (us > 0) L.num(S, String(Math.round(n * n * us)), gx + n * DU / 2, DBASE + 110, { size: 120, color: 'a2' });
      });
    });
  }

  /* scene "pile": the six squares in a row, biggest first; their total */
  var PU = 200, PGAP = 40, PBOT = 500;
  var PW = sum(ORDER.map(function (k) { return Math.abs(RB[k]) * PU; })) + PGAP * (ORDER.length - 1);
  function pile(S, c) {
    var L = F.look;
    c.part('sqs', function () {
      var x = 960 - PW / 2;
      ORDER.forEach(function (k, j) {
        var s = Math.abs(RB[k]) * PU, u = lag(c, 'sqs', 0.18 * j, 0.6);
        L.block(S, x, PBOT - s, s * u, s, { color: 'a1', seed: 'p' + k });
        x += s + PGAP;
      });
    });
    c.part('total', function (q) {
      L.num(S, fmt(SSE_BAD * q, 2), 960, 780, { size: 320, color: 'a1' });
    }, { dur: 1.4 });
  }

  /* scene "bowl": the score of every tilt; the pink line rides down to the bottom */
  var BX = [0, 1.75], BY = [0, 18];
  function bx(m) { return PBOX.x + (m - BX[0]) / (BX[1] - BX[0]) * PBOX.w; }
  function by(v) { return PBOX.b - (v - BY[0]) / (BY[1] - BY[0]) * PBOX.h; }
  var CURVE = []; for (var i = 0; i <= 70; i++) { var mm = BX[0] + (BX[1] - BX[0]) * i / 70; CURVE.push([bx(mm), by(fit.sse(mm))]); }
  function bowl(S, c) {
    var L = F.look, m = c.v('m', BAD), v = fit.sse(m), x = bx(m), y = by(v);
    c.part('rider:guide', function () {           /* pink: printed before the violet curve */
      L.line(S, x, y + R + 6, x, PBOX.b, { color: 'a1', w: 'guide', seed: 'rv' });
      L.line(S, x - R - 6, y, PBOX.x, y, { color: 'a1', w: 'guide', seed: 'rh' });
    });
    c.part('rider:pt', function () {              /* the dot and its score, apart so a lean can light them alone */
      L.disc(S, x, y, 22, { color: 'a1', seed: 'rider' });
      /* the score rises a little as the dot nears the bottom, where the curve turns up under it */
      L.num(S, fmt(v, 2), x + 40, y - 110 - 35 * Math.max(0, Math.min(1, (m - BAD) / (BEST - BAD))), { size: 90, anchor: 'start', color: 'a1' });
    });
    c.part('axes', function () {
      L.axes(S, PBOX, { x: { dom: BX, ticks: [0, 0.5, 1, 1.5], label: 'tilt' }, y: { dom: BY, ticks: [5, 10, 15], label: 'score' } });
    });
    c.part('curve', function () { L.path(S, CURVE, { color: 'a2', w: 'data', seed: 'bowl' }); }, { wipe: 'right', dur: 1.4 });
    c.part('low', function () {
      var lx = bx(BEST);
      L.line(S, lx, by(15.4), lx, PBOX.b, { color: 'a2', w: 'guide', seed: 'low' });
      L.num(S, fmt(BEST, 2), lx, by(17.1), { size: 130, color: 'a2' });
    }, { wipe: 'down', dur: 0.9 });
  }

  /* scene "compare": the pink line's total as one square of that area, beside the best line's */
  /* layout: each square with its number below is one group, and both groups are centred on y = 540, so when the
     camera leans on the small one (z 1.34, centred 120 px left of it) the big one stays whole in the frame. */
  var CU = 170, CNUM = 130, SA = Math.sqrt(SSE_BAD) * CU, SB = Math.sqrt(SSE_BEST) * CU;
  var BOTA = 540 + (SA - CNUM - 84) / 2, BOTB = 540 + (SB - CNUM - 84) / 2;   /* 84: about half the number's height */
  var AX0 = 960, AX1 = 740, BXC = 1240, CZ = 1.34;
  function compare(S, c) {
    var L = F.look, u = after(c, 'pb', 1.0), ax = AX0 + (AX1 - AX0) * u;
    c.part('pa', function (q) {
      L.block(S, ax - SA / 2, BOTA - SA * q, SA, SA * q, { color: 'a1', seed: 'pa' });
      L.num(S, fmt(SSE_BAD, 2), ax, BOTA + CNUM, { size: 190, color: 'a1' });
    }, { dur: 1.0 });
    c.part('pb', function (q) {
      L.block(S, BXC - SB / 2, BOTB - SB * q, SB, SB * q, { color: 'a2', seed: 'pb' });
      L.num(S, fmt(SSE_BEST, 2), BXC, BOTB + CNUM, { size: 190, color: 'a2' });
    }, { dur: 1.0 });
  }

  /* scene "formula": the rule alone; the light walks over its terms */
  var TERMS = ['\\sum', '(y - \\hat{y})', '^{2}'], TN = ['sum', 'miss', 'sq'], NAMES = ['add up', 'miss', 'square'];
  /* The walk keeps the whole rule in frame (a lean on one term would cut its neighbours at the frame edge). The
     terms stay one lit part; the light that walks is the mark under one term plus a scene number per term
     (l0..l2) that fades the other two to the film's dim, 0.3. */
  var DIMV = 0.3;
  function lights(a, b, d) { return { l0: a, l1: b, l2: d, over: 0.6 }; }
  function formula(S, c) {
    var L = F.look, row = L.eqRow(S, TERMS, 960, 470, { size: 230 });
    var lt = [c.v('l0', 1), c.v('l1', 1), c.v('l2', 1)];
    var bot = Math.max.apply(null, row.map(function (t) { return t.box.b; }));
    row.forEach(function (t, i) {                 /* a raised term (^2) gets a mark on its upper part only */
      var up = t.tex.charAt(0) === '^', y0 = up ? 0.04 : 0.12, hk = up ? 0.46 : 0.76;
      c.part('eq:mk' + i, function () { L.mark(S, F.geo.box(t.box.x, t.box.y + t.box.h * y0, t.box.w, t.box.h * hk), { pad: 14, seed: 'tm' + i }); });
    });
    row.forEach(function (t, i) { c.part('eq:' + TN[i], function () { if (lt[i] > 0.999) t.draw(); else c.dim(lt[i], function () { t.draw(); }); }); });
    row.forEach(function (t, i) { c.part('nm:' + TN[i], function () { L.label(S, NAMES[i], t.box.cx, bot + 90, { size: 56 }); }); });
  }

  function card(lines) { return function (S, c) { var L = F.look; c.show(0, 0.3, function () { L.card(S, lines); }); }; }

  var UP3 = ['gap:' + UPK[0], 'gap:' + UPK[1], 'gap:' + UPK[2]], DN3 = ['gap:' + DNK[0], 'gap:' + DNK[1], 'gap:' + DNK[2]];
  var ALL = ['axes', 'dot', 'line', 'gap'];
  /* the lean on the biggest square: its centre, moved 90 px toward the plot so the empty paper left of the axis
     stays small (the square sits 160 px left of the frame centre, inside the 170 px the lint allows) */
  var BIGCAM = (function () {
    var p = PTS[BIG], side = Math.abs(RB[BIG]) * PBOX.h / 6, cx = sx(p[0]) + DIR[BIG] * side / 2, cy = (sy(p[1]) + sy(LB.m * p[0] + LB.b)) / 2;
    return { on: [cx + (cx < PBOX.x + PBOX.w / 2 ? 90 : -90), cy], z: 1.8 };
  })();
  /* reading the one miss: one camera for both readings and the "miss" name, so nothing is cut at the frame edge */
  var READCAM = { on: [870, 425], z: 1.2 };       /* low enough that the bottom dot stays whole */
  var EQ = ['eq:sum', 'eq:miss', 'eq:sq'];     /* the terms only: a focus on 'eq' would also show the marks (eq:mk*) */

  F.film({
    id: 'least-squares', name: 'Which line fits best?', theme: 'riso', voice: 'af_heart',
    shots: [
      { id: 'title', card: true, say: 'Which straight line fits these dots best?', draw: card(['Which line', 'fits?']) },

      /* ---- plot: the dots, two guesses ---- */
      { id: 'dots', scene: 'plot', draw: plot, beats: [
        { say: 'Start with six dots.', show: 'dot', focus: 'dot', cam: 'wide' },
        { say: 'Across is x, and up is y.', show: 'axes', focus: 'axes' },
        { say: 'They climb, but not in a perfect row.', focus: ['dot:2', 'dot:3', 'dot:4'], cam: { on: ['dot:2', 'dot:3', 'dot:4'], fit: 0.6 } }
      ] },
      { id: 'guess', scene: 'plot', draw: plot, beats: [
        { say: 'So draw a first guess through them.', show: 'line', focus: 'line', cam: 'wide' },
        { say: 'Or try a steeper one.', show: 'line2', focus: 'line2' },
        { say: 'Which of the two fits better?', focus: ['line', 'line2'], pause: 0.8 },
        { say: 'To choose, you need a score for each line.', hide: 'line2', focus: 'line' }
      ] },

      /* ---- plot, lean: one dot's miss ---- */
      { id: 'one', scene: 'plot', draw: plot, beats: [
        { say: 'Take one dot.', focus: 'dot:' + K, cam: { on: 'dot:' + K, z: 2.8 }, allow: ['tooSmall'] },
        { say: 'Go straight down to the line.', show: 'gap:' + K, focus: 'gap:' + K, cam: { on: 'gap:' + K, z: 3 } },
        { say: 'That gap is the miss.', show: 'read:name', focus: ['gap:' + K, 'read:name'], cam: { on: ['gap:' + K, 'read:name'], z: 3 }, pause: 0.9 }
      ] },
      { id: 'read', scene: 'plot', draw: plot, beats: [
        { say: 'Read across: the dot sits at ' + words(fmt(PTS[K][1], 1)) + '.', show: 'read:dot', focus: 'read:dot', cam: READCAM },
        { say: 'The line, right under it, is at ' + words(fmt(YLINE, 2)) + '.', show: 'read:line', focus: 'read:line' },
        { say: 'Take the small one from the big one.', focus: ['read:dot', 'read:line'] },
        { say: 'That leaves ' + words(MISS_S) + ': the miss.', show: 'read:num', focus: ['gap:' + K, 'read:num', 'read:name'], cam: { on: ['gap:' + K, 'read:num', 'read:name'], z: 2.66 }, pause: 0.8 }
      ] },

      /* ---- plot, back: every dot has a miss ---- */
      { id: 'every', scene: 'plot', draw: plot, beats: [
        { say: 'Every dot has its own miss.', hide: 'read', show: 'gap', focus: 'gap', cam: 'wide' },
        { say: 'Some dots sit above the line.', focus: UP3, cam: { on: [1200, 448], z: 1.95 } },     /* framed so the next gap to the left is wholly out */
        { say: 'Others sit below it.', focus: DN3, cam: { on: [780, 677], z: 1.65 } },      /* framed (in both looks) so every axis number and the gap at x = 5 are whole, the 6s wholly out */
        { say: 'Six misses: three up, three down.', focus: 'gap', cam: 'wide' }
      ] },

      /* ---- cancel: the easy score hides a bad line ---- */
      { id: 'easy', scene: 'cancel', draw: cancel, beats: [
        { say: 'Try the easy score: add the misses up.', show: ['base', 'miss'], focus: 'miss', cam: { on: [960, BASEY], z: 1.25 } },
        { say: 'The three up misses stack to ' + words(fmt(UPS, 2)) + '.', set: { su: 1, over: 1.2 }, focus: 'miss:up', cam: { on: [BASEX - 150, BASEY - UPH / 2], z: 1.45 } },
        { say: 'The three down misses stack to ' + words(fmt(DNS, 2)) + '.', set: { sd: 1, over: 1.3 }, focus: 'miss:dn', cam: { on: [BASEX + 150, BASEY - UPH / 2], z: 1.45 } }
      ] },
      { id: 'zero', scene: 'cancel', draw: cancel, beats: [
        { say: 'Put them together, and you land back on zero.', set: { add: 1, over: 1.2 }, show: 'zero', focus: 'zero', cam: { on: [960, ZY], z: 1.92 } },   /* the number alone: the base line goes wholly out of frame */
        { say: 'A score of zero, for a line that misses.', set: { su: 0, sd: 0, add: 0, over: 1.4 }, focus: 'miss', cam: 'wide' },
        { say: 'Ups and downs cancel, so a bad line can hide.', focus: ['base', 'zero'], pause: 0.6 }
      ] },

      /* ---- square: one miss becomes a square ---- */
      { id: 'swing', scene: 'square', draw: square, beats: [
        { say: 'You need misses that cannot cancel.', show: 'gap', focus: 'gap' },
        { say: 'Swing the miss out into a square.', show: 'sq', focus: 'sq' },
        { say: 'Its side is the miss.', show: 'side', focus: ['gap', 'side'], cam: { on: ['gap', 'side'], fit: 0.7 } }
      ] },
      { id: 'area', scene: 'square', draw: square, beats: [
        { say: 'Its area is the miss times itself: ' + words(AREA_S) + '.', show: 'area', focus: ['sq', 'area'], cam: { on: 'sq', fit: 0.8 } },
        { say: 'Up or down, a square is never below zero.', focus: 'sq', cam: 'wide', pause: 0.6 }
      ] },

      /* ---- double: big misses cost much more ---- */
      { id: 'double', scene: 'double', draw: dbl, beats: [
        { say: 'A miss of one makes one square.', show: 'one', focus: 'one', cam: { on: 'one', fit: 0.6 } },
        { say: 'A miss of two makes four.', show: 'two', focus: 'two', cam: { on: 'two', fit: 0.6 } },
        { say: 'Twice the miss costs four times as much.', focus: ['one', 'two'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- plot again: six squares on the pink line ---- */
      { id: 'squares', scene: 'plot', draw: plot, beats: [
        { say: 'Back to the pink line and its six misses.', show: ALL, focus: 'gap' },
        { say: 'Swing every miss into its own square.', show: 'sq', focus: 'sq' },
        /* a gentle lean: the square, its dot and the line beside it stay whole and in their place on the plot */
        { say: 'The biggest miss makes the biggest square.', focus: 'sq:' + BIG, cam: BIGCAM,
          allow: ['tooSmall'] },
        { say: 'Six squares, one for each dot.', focus: 'sq', cam: 'wide' }
      ] },

      /* ---- pile: the total ---- */
      { id: 'pile', scene: 'pile', draw: pile, beats: [
        { say: 'Line the six squares up, biggest first.', show: 'sqs', focus: 'sqs', cam: { on: 'sqs', fit: 0.75 } },
        { say: 'Add their areas: ' + words(fmt(SSE_BAD, 2)) + '.', show: 'total', focus: 'total', cam: { on: [960, 780], z: 2.1 } },   /* fixed zoom: the squares above stay wholly out in both looks */
        { say: "That is the pink line's score; lower is better.", focus: ['sqs', 'total'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- plot: turn the line ---- */
      { id: 'tilt', scene: 'plot', draw: plot, beats: [
        { say: 'Back to the plot, with all six squares.', show: ALL.concat('sq'), focus: 'sq' },
        { say: 'Turn the line, and every square shrinks.', set: { m: BEST, over: 2.2 }, focus: 'sq' },
        { say: 'Now the line runs right through the dots.', focus: 'line', cam: { on: [1045, 585], z: 1.3 } },   /* the y axis, its numbers and the x = 0 label wholly out; the other labels whole */
        { say: 'Its squares are all small now.', focus: 'sq', cam: 'wide', pause: 0.6 }
      ] },

      /* ---- bowl: the score of every tilt ---- */
      { id: 'bowl', scene: 'bowl', draw: bowl, beats: [
        { say: 'Across is the tilt. Up is the score.', show: 'axes', focus: 'axes' },
        { say: 'Every tilt gets a score; together they make a bowl.', show: 'curve', focus: 'curve' },
        { say: 'The pink line scores ' + words(fmt(SSE_BAD, 2)) + '.', show: 'rider', focus: 'rider', cam: { on: 'rider', fit: 0.6 } }
      ] },
      { id: 'ride', scene: 'bowl', draw: bowl, beats: [
        { say: 'Turn the line, and the dot rides down.', set: { m: BEST, over: 2.2 }, focus: ['curve', 'rider'], cam: 'wide' },
        { say: 'The bottom is the best tilt: ' + words(fmt(BEST, 2)) + '.', show: 'low', focus: 'low' },
        { say: 'Its score: ' + words(fmt(SSE_BEST, 2)) + '.', focus: 'rider:pt', cam: { on: 'rider:pt', z: 2.85 } },   /* tick labels 0.5 and 1.5 wholly out, 1 wholly in */
        { say: 'No tilt scores lower than that.', focus: 'curve', cam: 'wide', pause: 0.6 }
      ] },

      /* ---- compare: two totals ---- */
      { id: 'compare', scene: 'compare', draw: compare, beats: [
        { say: 'The pink line scored ' + words(fmt(SSE_BAD, 2)) + '.', show: 'pa', focus: 'pa' },
        { say: 'The best line scores ' + words(fmt(SSE_BEST, 2)) + '.', show: 'pb', focus: 'pb', cam: { on: [BXC - 120, 540], z: CZ } },
        { say: 'Same six dots, a far smaller pile of squares.', focus: ['pa', 'pb'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- formula: alone, the light walks ---- */
      { id: 'rule', scene: 'formula', draw: formula,
        say: 'The whole rule fits in one line.', show: EQ, focus: EQ },
      { id: 'walk', scene: 'formula', draw: formula, beats: [
        { say: 'y minus y hat: the dot minus the line, the miss.', show: ['eq:mk1', 'nm:miss'], focus: EQ.concat(['eq:mk1', 'nm:miss']), set: lights(DIMV, 1, DIMV), cam: { on: ['eq', 'nm'], fit: 0.85 } },
        { say: 'The little two squares each miss.', hide: 'eq:mk1', show: ['eq:mk2', 'nm:sq'], focus: EQ.concat(['eq:mk2', 'nm:sq']), set: lights(DIMV, DIMV, 1) },
        { say: 'The tall sign in front adds them all up.', hide: 'eq:mk2', show: ['eq:mk0', 'nm:sum'], focus: EQ.concat(['eq:mk0', 'nm:sum']), set: lights(1, DIMV, DIMV) },
        { say: 'Pick the line that makes this total smallest.', hide: 'eq:mk0', focus: EQ, set: lights(1, 1, 1), cam: 'wide', pause: 0.6 }
      ] },

      { id: 'end', card: true, say: 'That is called least squares.', draw: card(['Least squares']) }
    ]
  });
})();
