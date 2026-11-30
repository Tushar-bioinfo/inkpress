/* spread — "How spread out?" (standard deviation). Probe film in the new style.

   who:      a curious beginner
   knows:    school arithmetic, what an average is
   question: two classes have the same average; how do you put one number on how spread out they are?
   picture:  five quiz scores as dots on a number line; each gap from the average grows into a square of cells
   wrong:    average the gaps: left gaps are minus, right gaps plus, they cancel to zero
   remember: the standard deviation is the side of the average square

   Scenes: card · line (two classes, one average) · gaps (class A, gaps, they cancel) · sq (predict stop, gaps become
   squares) · pool (cells pool to 20, shared into five squares of 4: variance) · side (the side of 4 is 2) · band
   (2 either side of 5) · test (class B on the line) · testsq (B pools to 4, 0.8, side 0.9; beside A's 2) · rule ·
   formula (the light walks) · break (8 slides to 18, its square swells) · pile (160, 2 -> 5.7) · card.
   Colour: pink a1 = the gap, the squares, the wrong idea; violet a2 = the result (sides, numbers, words).
   Riso order: pink ink is printed before violet ink where they overlap. */
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, Geo = F.geo, E = F.filmEase;
  function Cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  function z0(v) { return Math.abs(v) < 1e-9 ? 0 : v; }
  function w0(v) { return words(fmt(v, 0)); }
  function lag(c, name, delay, dur) { var s = c.since(name); return s < 0 ? 1 : E(clamp((s - delay) / dur, 0, 1)); }

  /* ---------------------------------------------------------------- numbers (computed, never typed) */
  function stats(xs) {
    var n = xs.length, mean = sum(xs) / n, gaps = xs.map(function (x) { return z0(x - mean); });
    var sq = gaps.map(function (g) { return g * g; }), tot = sum(sq);
    return { xs: xs, n: n, mean: mean, gaps: gaps, sq: sq, tot: tot, vr: tot / n, sd: Math.sqrt(tot / n), sgn: z0(sum(gaps)) };
  }
  var A = stats([2, 4, 5, 6, 8]), B = stats([4, 4, 5, 6, 6]), X = stats([2, 4, 5, 6, 18]);
  var TOP = 10;                                       /* the quiz is out of ten */
  var GK = [0, 1, 3, 4];                              /* class A scores with a gap (score 5 has none) */

  /* ---------------------------------------------------------------- shared geometry: one unit = 120 px, mean at 960 */
  var U = 140;
  function xa(v) { return 960 + (v - A.mean) * U; }
  var P1 = { u: 140, s: 118, lane: 26, barh: 16 };     /* cells 118 px, 22 px apart; gap bars 16 px in lanes +-26 */
  var GOFF = 11;                                        /* a gap bar starts this far from the mean mark, so left and right read apart */
  function dirOf(g) { return Math.abs(g) >= 2 ? -1 : 1; }   /* big squares above the line, small ones below */

  /* the cells of the square on a gap: from the mean x (xm) toward the score (xd), side `side` units, dir -1 up / +1 down.
     Columns go out from the mean, rows out from the line; a part column or row is drawn part size. */
  function cellsOf(xm, xd, y, side, dir, P) {
    var out = [], n = Math.ceil(side - 1e-9), g = P.u - P.s, sgn = xd >= xm ? 1 : -1, yb = y + dir * (P.lane + P.barh / 2);
    for (var r = 0; r < n; r++) for (var cc = 0; cc < n; cc++) {
      var w = Math.min(1, side - cc) * P.u - g, h = Math.min(1, side - r) * P.u - g;
      if (w < 1 || h < 1) continue;
      var x = sgn > 0 ? xm + g / 2 + cc * P.u : xm - g / 2 - cc * P.u - w;
      var top = dir < 0 ? yb - g / 2 - r * P.u - h : yb + g / 2 + r * P.u;
      out.push({ x: x, y: top, w: w, h: h, r: r, n: n, dir: dir });
    }
    return out;
  }
  /* draw cells rising out of their gap: row r grows over its share of q */
  function drawCells(S, cells, q, seed, color) {
    cells.forEach(function (b, i) {
      var pr = clamp(q * b.n - b.r, 0, 1), h = b.h * pr;
      if (h < 0.5) return;
      F.look.block(S, b.x, b.dir < 0 ? b.y + b.h - h : b.y, b.w, h, { color: color || 'a1', seed: seed + i });
    });
  }
  function gapBar(S, x0, x1, y, h, seed, off) {
    var d = x1 >= x0 ? 1 : -1; x0 += d * (off == null ? GOFF : off);
    if ((x1 - x0) * d < 1) return;
    F.look.block(S, Math.min(x0, x1), y - h / 2, Math.abs(x1 - x0), h, { color: 'a1', seed: seed });
  }
  function meanMark(S, x, y0, y1, seed) { F.look.block(S, x - 4, y0, 8, y1 - y0, { color: 'a2', seed: seed || 'mk' }); }
  function ticksLine(S, y, v0, v1, sx, seed, big) {
    var L = F.look;
    L.line(S, sx(v0), y, sx(v1), y, { w: 5, seed: seed + 'l' });
    for (var v = v0; v <= v1; v++) { var t = big && v % big === 0 ? 20 : 12; L.line(S, sx(v), y - t, sx(v), y + t, { w: 4, seed: seed + 't' + v }); }
  }
  function card(lines, size) { return function (S) { F.look.card(S, lines, { size: size }); }; }

  /* ================================================================ scene "line": both classes, one average */
  var Y2 = 500, DYA = -64, DYB = 124, STK = 52;
  var BSTACK = (function () { var seen = {}; return B.xs.map(function (x) { var k = seen[x] || 0; seen[x] = k + 1; return k; }); })();
  var BMIN = Math.min.apply(null, B.xs), BMAX = Math.max.apply(null, B.xs), AMIN = Math.min.apply(null, A.xs), AMAX = Math.max.apply(null, A.xs);
  function line2(S, c) {
    var L = F.look, mx = xa(A.mean);
    c.part('mean', function () {
      meanMark(S, mx, Y2 - 150, Y2 + 14, 'm1');
      meanMark(S, mx, Y2 + 86, Y2 + DYB + STK + 44, 'm2');
    }, { wipe: 'down', dur: 0.8 });
    c.part('tmean', function () { L.term(S, 'mean', mx, Y2 - 205); });
    c.part('spread:a', function () { L.brace(S, xa(AMIN), Y2 + DYA - 34, xa(AMAX), Y2 + DYA - 34, { color: 'a1', side: 1, seed: 'sa' }); }, { wipe: 'right', dur: 0.9 });
    c.part('spread:b', function () { L.brace(S, xa(BMIN), Y2 + DYB + STK + 34, xa(BMAX), Y2 + DYB + STK + 34, { color: 'a1', side: -1, seed: 'sb' }); }, { wipe: 'right', dur: 0.7 });
    c.part('axis', function () {
      L.line(S, xa(0), Y2, xa(TOP), Y2, { w: 5, seed: 'ax' });
      for (var v = 0; v <= TOP; v++) {
        L.line(S, xa(v), Y2 - 14, xa(v), Y2 + 14, { w: 4, seed: 'at' + v });
        L.label(S, fmt(v, 0), xa(v), Y2 + 52, { size: 44, caps: false });
      }
    });
    c.part('dot:a', function (q) {
      A.xs.forEach(function (x, k) {
        var u = E(clamp(q * 1.8 - 0.16 * k, 0, 1));
        if (u > 0.02) L.disc(S, xa(x), Y2 + DYA - 40 * (1 - u), 22 * u, { color: 'a2', seed: 'da' + k });
      });
    }, { dur: 1.2 });
    c.part('dot:b', function (q) {
      B.xs.forEach(function (x, k) {
        var u = E(clamp(q * 1.8 - 0.16 * k, 0, 1));
        if (u > 0.02) L.disc(S, xa(x), Y2 + DYB + BSTACK[k] * STK + 40 * (1 - u), 22 * u, { color: 'a2', seed: 'db' + k });
      });
    }, { dur: 1.2 });
  }

  /* ================================================================ scene "gaps": class A alone, its gaps cancel */
  var GY = 680, ZY = GY - 330, LSZ = 110;
  function labPos(k) { var g = A.gaps[k]; return [(xa(A.xs[k]) + xa(A.mean)) / 2, GY + dirOf(g) * 100]; }
  function baseA(S) {
    var L = F.look;
    meanMark(S, xa(A.mean), GY - 70, GY + 70);
    ticksLine(S, GY, 1, 9, xa, 'gl');
    A.xs.forEach(function (x, k) { L.disc(S, xa(x), GY, 22, { color: 'a2', seed: 'ga' + k }); });
  }
  function gaps(S, c) {
    var L = F.look, sg = c.v('sgn', 0), mg = c.v('merge', 0), mx = xa(A.mean);
    GK.forEach(function (k) {
      c.part('gap:' + k, function (q) { gapBar(S, mx, mx + (xa(A.xs[k]) - mx) * q, GY + dirOf(A.gaps[k]) * P1.lane, P1.barh, 'g' + k); }, { dur: 0.9 });
    });
    c.part('base', function () { baseA(S); });
    GK.forEach(function (k) {
      c.part('lab:' + k, function () {
        if (mg > 0.999) return;
        var g = A.gaps[k], num = fmt(Math.abs(g), 0), sign = g < 0 ? '−' : '+', p0 = labPos(k);
        var p = Geo.along(p0[0], p0[1], 960, ZY, E(mg));
        var wf = S.measure(sign + num, { role: 'num', size: LSZ }).w, wn = S.measure(num, { role: 'num', size: LSZ }).w, ws = wf - wn;
        var keep = 1 - mg;
        function nm() { L.num(S, num, p[0] + sg * ws / 2, p[1], { size: LSZ }); }
        function sn() { L.num(S, sign, p[0] - wf / 2 + ws / 2, p[1], { size: LSZ }); }
        if (sg * keep > 0.01) c.dim(sg * keep, sn);
        if (keep > 0.999) nm(); else c.dim(keep, nm);
      });
    });
    c.part('tdev', function () { L.term(S, 'deviation', 960, ZY + 30, { size: 64 }); });
    c.part('zero', function () {
      var a = clamp(mg * 2 - 1, 0, 1);
      if (a > 0.999) L.num(S, fmt(A.sgn, 0), 960, ZY, { size: 280 });
      else if (a > 0.01) c.dim(a, function () { L.num(S, fmt(A.sgn, 0), 960, ZY, { size: 280 }); });
    });
  }

  /* ================================================================ scene "sq": the predict stop, then gaps become squares */
  var SQC = {};                                          /* the full cells of each class-A square (also where pooling starts) */
  GK.forEach(function (k) { SQC[k] = cellsOf(xa(A.mean), xa(A.xs[k]), GY, Math.abs(A.gaps[k]), dirOf(A.gaps[k]), P1); });
  function sqLabPos(k) {
    var g = A.gaps[k], cs = SQC[k], bb = Geo.bbox([].concat.apply([], cs.map(function (b) { return [[b.x, b.y], [b.x + b.w, b.y + b.h]]; })));
    var side = g < 0 ? -1 : 1, x = side < 0 ? bb.x - 80 : bb.x + bb.w + 80;
    return [x, bb.y + bb.h / 2];
  }
  var SQRISE = { 0: [0, 1.2], 1: [0, 0.6], 3: [0, 0.6], 4: [0.8, 1.2] };       /* delay, duration of each rise (s) */
  var SQLAB = { 0: 0, 1: 0.6, 3: 0.6, 4: 2.0 };                                 /* delay of each count */
  function squares(S, c) {
    var L = F.look, mx = xa(A.mean);
    GK.forEach(function (k) {
      c.part('sq:' + k, function () { drawCells(S, SQC[k], lag(c, 'sq:' + k, SQRISE[k][0], SQRISE[k][1]), 's' + k); });
    });
    /* the stop's picture, always on: gaps (pink) first, then the line and dots */
    GK.forEach(function (k) { gapBar(S, mx, xa(A.xs[k]), GY + dirOf(A.gaps[k]) * P1.lane, P1.barh, 'g' + k); });
    baseA(S);
    GK.forEach(function (k) {
      c.part('n:' + k, function () {
        var a = lag(c, 'n:' + k, SQLAB[k], 0.4), p = sqLabPos(k);
        if (a > 0.999) L.num(S, fmt(A.sq[k], 0), p[0], p[1], { size: LSZ });
        else if (a > 0.01) c.dim(a, function () { L.num(S, fmt(A.sq[k], 0), p[0], p[1], { size: LSZ }); });
      });
    });
  }

  /* ================================================================ scene "pool": the cells pool into one strip, then share */
  var POOL = [];                                         /* nine and one and one and nine, in that order */
  GK.forEach(function (k) { SQC[k].forEach(function (b) { POOL.push(b); }); });
  /* left cells take the left slots (no crossing paths); within a column, the higher cell takes the top row */
  POOL.sort(function (a, b) { return Math.abs(a.x - b.x) > 1 ? a.x - b.x : a.y - b.y; });
  var NP = POOL.length;                                  /* 20 */
  var COLS = NP / 2, SX0 = 960 - (COLS * U - (U - P1.s)) / 2, SY0 = 300, SHARE = 50;
  function stripCell(i, share) {
    var col = Math.floor(i / 2), row = i % 2, j = Math.floor(col / 2);
    return { x: SX0 + col * U + (j - 2) * SHARE * share, y: SY0 + row * U, w: P1.s, h: P1.s };
  }
  function groupX(j) { return SX0 + 2 * j * U + (2 * U - (U - P1.s)) / 2 + (j - 2) * SHARE; }
  function pool(S, c) {
    var L = F.look, pv = c.v('pool', 0), sh = c.v('share', 0);
    POOL.forEach(function (b, i) {
      var u = E(clamp((pv - 0.35 * i / (NP - 1)) / 0.65, 0, 1)), t = stripCell(i, sh);
      var x = b.x + (t.x - b.x) * u, y = b.y + (t.y - b.y) * u - Math.sin(u * Math.PI) * 40;
      L.block(S, x, y, b.w + (t.w - b.w) * u, b.h + (t.h - b.h) * u, { color: 'a1', seed: 'p' + i });
    });
    c.part('n:total', function (q) { L.num(S, fmt(Math.round(A.tot * q), 0), 960, 740, { size: 260 }); }, { dur: 1.4 });
    c.part('n:four', function () {
      for (var j = 0; j < N(); j++) L.num(S, fmt(A.vr, 0), groupX(j), 670, { size: LSZ });
    });
    c.part('n:ss', function () { L.term(S, 'sum of squares', 960, 935, { size: 60 }); });
    c.part('n:name', function () { L.term(S, 'variance', 960, 820, { size: 64 }); });
  }
  function N() { return A.n; }

  /* ================================================================ scene "side": one average square and its side */
  var SP = 280, SC = 260, SQX = 400, SQY = 170, SIDE = A.sd * SP - (SP - SC);
  function bigSquare(S, x0, y0, q, seed) {
    var cs = [];
    for (var r = 0; r < A.sd; r++) for (var cc = 0; cc < A.sd; cc++) cs.push({ x: x0 + cc * SP, y: y0 + (A.sd - 1 - r) * SP, w: SC, h: SC, r: r, n: A.sd, dir: -1 });
    drawCells(S, cs, q, seed);
  }
  function side(S, c) {
    var L = F.look;
    c.part('sq', function (q) { bigSquare(S, SQX, SQY, q, 'b'); }, { dur: 1.0 });
    c.part('side', function () { L.block(S, SQX, SQY + SIDE + 28, SIDE, 18, { color: 'a2', seed: 'sd' }); }, { wipe: 'right', dur: 0.9 });
    c.part('hero', function () {
      L.num(S, fmt(A.sd, 0), 1330, 400, { size: 320 });
      L.term(S, 'standard deviation', 1330, 640, { size: 56 });
    });
  }

  /* ================================================================ scene "band": two steps either side of the average */
  var BY = 600;
  function band(S, c) {
    var L = F.look, mx = xa(A.mean);
    meanMark(S, mx, BY - 150, BY + 2, 'bm');
    c.part('band', function (q) {
      var h = A.sd * U * q;
      L.block(S, mx - h, BY - 110, 2 * h, 110, { color: 'a2', tone: 0.22, seed: 'band' });
      var a = clamp((q - 0.7) / 0.3, 0, 1);
      function br() {
        L.brace(S, xa(A.mean - A.sd), BY - 118, mx - 8, BY - 118, { label: fmt(A.sd, 0), size: 80, seed: 'bl' });
        L.brace(S, mx + 8, BY - 118, xa(A.mean + A.sd), BY - 118, { label: fmt(A.sd, 0), size: 80, seed: 'br' });
      }
      if (a > 0.999) br(); else if (a > 0.01) c.dim(a, br);
    }, { dur: 1.4 });
    L.axes(S, Geo.box(xa(0), BY - 100, xa(TOP) - xa(0), 100), { x: { dom: [0, TOP], ticks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } });
    A.xs.forEach(function (x, k) { L.disc(S, xa(x), BY, 22, { color: 'a2', seed: 'bd' + k }); });
  }

  /* ================================================================ scene "test": class B on the line, its tiny squares */
  var BDIR = (function () {          /* a repeated score: the first sits just above the line, the second just below */
    var cnt = {}; B.xs.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; });
    return B.xs.map(function (x, k) { return B.gaps[k] === 0 ? 0 : cnt[x] > 1 ? (BSTACK[k] === 0 ? -1 : 1) : dirOf(B.gaps[k]); });
  })();
  var BK = B.xs.map(function (x, k) { return k; }).filter(function (k) { return B.gaps[k] !== 0; });
  var BSQ = {};
  BK.forEach(function (k) { BSQ[k] = cellsOf(xa(B.mean), xa(B.xs[k]), GY, Math.abs(B.gaps[k]), BDIR[k], P1); });
  function test(S, c) {
    var L = F.look, mx = xa(B.mean);
    c.part('sq', function (q) {
      var g1 = E(clamp(q * 2.2, 0, 1)), q2 = clamp(q * 2.2 - 1.2, 0, 1);
      BK.forEach(function (k) {
        gapBar(S, mx, mx + (xa(B.xs[k]) - mx) * g1, GY + BDIR[k] * P1.lane, P1.barh, 'bg' + k);
        drawCells(S, BSQ[k], q2, 'bs' + k);
      });
    }, { dur: 1.8 });
    meanMark(S, mx, GY - 70, GY + 70, 'tm');
    ticksLine(S, GY, 1, 9, xa, 'tl');
    B.xs.forEach(function (x, k) { L.disc(S, xa(x), GY + BDIR[k] * 18, 20, { color: 'a2', seed: 'tb' + k }); });
  }

  /* ================================================================ scene "testsq": B pools to 4, shared 0.8, side 0.9; A beside */
  var TU = 240, TC = 220, TBOT = 660, TBX = 960, PAIRDX = 360, AX0 = 460;
  var BSIDE = Math.sqrt(B.vr) * TU, ASIDE = A.sd * TU - (TU - TC);
  var BCELLS = [];                                       /* start: B's four cells where they sat on the line */
  BK.forEach(function (k) { BSQ[k].forEach(function (b) { BCELLS.push({ b: b, c: B.xs[k] > B.mean ? 1 : 0, r: BDIR[k] < 0 ? 0 : 1 }); }); });
  function testsq(S, c) {
    var L = F.look, v = c.v('pool', 0), pr = c.v('pair', 0);
    var p1 = E(clamp(v / 0.5, 0, 1)), p2 = E(clamp((v - 0.6) / 0.4, 0, 1));
    var cx = TBX + PAIRDX * pr, full = 2 * TU - (TU - TC), sd = full + (BSIDE - full) * p2, gp = (TU - TC) * (1 - p2), cell = (sd - gp) / 2;
    c.part('a', function (q) {
      bigSquareAt(S, AX0, TBOT, TU, TC, q, 'ta');
      L.block(S, AX0, TBOT + 30, ASIDE, 18, { color: 'a2', seed: 'tas' });
      L.num(S, fmt(A.sd, 0), AX0 + ASIDE / 2, TBOT + 140, { size: 140 });
    }, { dur: 1.0 });
    BCELLS.forEach(function (o, i) {
      var tx = cx - sd / 2 + o.c * (cell + gp), ty = TBOT - sd + o.r * (cell + gp);
      var x = o.b.x + (tx - o.b.x) * p1, y = o.b.y + (ty - o.b.y) * p1 - Math.sin(p1 * Math.PI) * 60, w = o.b.w + (cell - o.b.w) * p1;
      L.block(S, x, y, w, w, { color: 'a1', seed: 'tc' + i });
    });
    c.part('b:val', function () {
      var a = clamp((p2 - 0.6) / 0.4, 0, 1);
      function d() { L.num(S, fmt(B.vr, 1), cx + BSIDE / 2 + 40, TBOT - BSIDE / 2, { size: 130, anchor: 'start' }); }
      if (a > 0.999) d(); else if (a > 0.01) c.dim(a, d);
    });
    c.part('b:side', function (q) {
      L.block(S, cx - BSIDE / 2, TBOT + 30, BSIDE * q, 18, { color: 'a2', seed: 'tbs' });
      if (q > 0.5) c.dim(Math.min(1, (q - 0.5) * 2), function () { L.num(S, fmt(B.sd, 1), cx, TBOT + 140, { size: 140 }); });
    }, { dur: 0.9 });
  }
  function bigSquareAt(S, x0, bot, pitch, cs, q, seed) {
    var n = A.sd, out = [];
    for (var r = 0; r < n; r++) for (var cc = 0; cc < n; cc++) out.push({ x: x0 + cc * pitch, y: bot - cs - r * pitch, w: cs, h: cs, r: r, n: n, dir: -1 });
    drawCells(S, out, q, seed);
  }

  /* ================================================================ scene "rule": the average square, its side */
  var RX = 960 - (A.sd * SP - (SP - SC)) / 2, RY = 200;
  function rule(S, c) {
    bigSquare(S, RX, RY, 1, 'r');
    c.part('side', function () { F.look.block(S, RX, RY + SIDE + 28, SIDE, 18, { color: 'a2', seed: 'rs' }); }, { wipe: 'right', dur: 1.0 });
  }

  /* ================================================================ scene "formula": alone; the light walks.
     Each symbol gets its twin picture above it and its textbook term under it: symbol = picture = word. */
  var FS = 140, FY = 520, PICY = 200;
  var FL = ['\\sigma', '='], FR = ['\\sum', '(x-\\mu)', '^{2}', '/\\,n'];
  var FKEY = ['sum', 'gap', 'sq', 'n'];
  var FTERM = { gap: 'deviation', sq: 'squared deviation', sum: 'sum of squares', n: 'variance', sd: 'standard deviation' };
  function grid(S, x, y, cols, rows, pitch, cell, seed) {      /* pink cells centred on (x, y) */
    var w = (cols - 1) * pitch + cell, h = (rows - 1) * pitch + cell;
    for (var r = 0; r < rows; r++) for (var cc = 0; cc < cols; cc++) F.look.block(S, x - w / 2 + cc * pitch, y - h / 2 + r * pitch, cell, cell, { color: 'a1', seed: seed + r + '-' + cc });
    return Geo.box(x - w / 2, y - h / 2, w, h);
  }
  function mini(S, k, x, y) {                                  /* the picture each symbol stands for, small */
    var L = F.look, u = 80, g = -A.gaps[0];
    if (k === 'gap') {
      L.block(S, x - g * u / 2 + 10, y - 10, g * u - 20, 20, { color: 'a1', seed: 'mg' });
      L.block(S, x + g * u / 2 - 5, y - 70, 10, 140, { color: 'a2', seed: 'mm' });
      L.disc(S, x - g * u / 2, y, 24, { color: 'a2', seed: 'md' });
    } else if (k === 'sq') grid(S, x, y, g, g, 64, 56, 'ms');
    else if (k === 'sum') grid(S, x, y, A.tot / 2, 2, 56, 48, 'mp');
    else if (k === 'n') { for (var j = 0; j < A.n; j++) grid(S, x + (j - (A.n - 1) / 2) * 130, y, A.sd, A.sd, 50, 43, 'mn' + j); }
    else {
      var b = grid(S, x, y - 12, A.sd, A.sd, u, 70, 'mr');
      L.block(S, b.x, b.b + 14, b.w, 16, { color: 'a2', seed: 'mrs' });
    }
  }
  function formula(S, c) {
    var L = F.look;
    var l0 = L.eqRow(S, FL, 0, FY, { size: FS }), r0 = L.eqRow(S, FR, 0, FY, { size: FS });
    var wl = l0[l0.length - 1].box.r - l0[0].box.x, wr = r0[r0.length - 1].box.r - r0[0].box.x;
    var g1 = FS * 0.3, rw = FS * 0.62, pad = FS * 0.16, tot = wl + g1 + rw + wr + pad, x0 = 960 - tot / 2;
    var lr = L.eqRow(S, FL, x0 + wl / 2, FY, { size: FS }), rr = L.eqRow(S, FR, x0 + wl + g1 + rw + wr / 2, FY, { size: FS });
    var yt = Math.min.apply(null, rr.map(function (t) { return t.box.y; })) - FS * 0.12, yb = Math.max.apply(null, rr.map(function (t) { return t.box.b; })) + FS * 0.06;
    var rx = x0 + wl + g1, xe = x0 + tot, h = yb - yt;
    var root = [[rx, yt + 0.6 * h], [rx + 0.2 * rw, yt + 0.5 * h], [rx + 0.52 * rw, yb], [rx + rw, yt], [xe, yt]];
    var rootBox = Geo.box(rx - 6, yt - 6, rw + 12, h + 12);
    var bot = Math.max(yb, Math.max.apply(null, lr.map(function (t) { return t.box.b; })));
    var boxes = { root: rootBox, sig: lr[0].box };
    FKEY.forEach(function (k, i) { boxes[k] = rr[i].box; });
    /* where each picture and term sits: over and under the symbols it speaks for */
    var at = { gap: boxes.gap.cx, sq: L.union(boxes.gap, boxes.sq).cx, sum: L.union(boxes.sum, boxes.sq).cx, n: L.union(boxes.sum, boxes.n).cx, root: rootBox.cx, sd: 960 };
    /* marks first (pink plate under the violet math) */
    ['gap', 'sq', 'sum', 'n', 'root', 'sig'].forEach(function (k) {
      c.part('eq:m:' + k, function () { L.mark(S, boxes[k], { pad: 12, seed: 'fm' + k }); });
    });
    ['gap', 'sq', 'sum', 'n', 'root'].forEach(function (k) { c.part('eq:p:' + k, function () { mini(S, k, at[k], PICY); }); });
    c.part('eq:t:sig', function () { lr[0].draw(); });
    c.part('eq:t:eq', function () { lr[1].draw(); });
    /* lint: false: the root sign is part of the formula; it sits close to its terms on purpose */
    c.part('eq:t:root', function () { L.path(S, root, { color: 'a2', w: 10, smooth: false, seed: 'root', lint: false }); });
    FKEY.forEach(function (k, i) { c.part('eq:t:' + k, function () { rr[i].draw(); }); });
    ['gap', 'sq', 'sum', 'n', 'sd'].forEach(function (k) {
      c.part('eq:n:' + k, function () { L.term(S, FTERM[k], at[k], bot + 110, { size: 60 }); });
    });
  }
  function trio(k) { return ['eq:m:' + k, 'eq:p:' + k, 'eq:n:' + k]; }
  function lit(k, syms) { return syms.map(function (t) { return 'eq:t:' + t; }).concat(trio(k)); }

  /* ================================================================ scene "break": the top score slides out to 18 */
  var U2 = 60, BY2 = 840, P2 = { u: 60, s: 50, lane: 18, barh: 10 };
  function x2(v) { return 360 + v * U2; }
  var OUTK = A.xs.indexOf(AMAX), XO0 = A.xs[OUTK], XO1 = X.xs[OUTK];
  var REST = GK.filter(function (k) { return k !== OUTK; });
  var OTHERS = sum(A.xs) - XO0;
  var RESTC = {};
  REST.forEach(function (k) { RESTC[k] = cellsOf(x2(A.mean), x2(A.xs[k]), BY2, Math.abs(A.gaps[k]), dirOf(A.gaps[k]), P2); });
  function brk(S, c) {
    var L = F.look, o = c.v('out', 0), xo = XO0 + (XO1 - XO0) * o, m = (OTHERS + xo) / A.n, g = xo - m;
    c.part('rest', function () {
      REST.forEach(function (k) {
        gapBar(S, x2(A.mean), x2(A.xs[k]), BY2 + dirOf(A.gaps[k]) * P2.lane, P2.barh, 'rg' + k);
        drawCells(S, RESTC[k], 1, 'rc' + k);
      });
    });
    drawCells(S, cellsOf(x2(m), x2(xo), BY2, g, -1, P2), 1, 'oc');
    gapBar(S, x2(m), x2(xo), BY2 - P2.lane, P2.barh, 'og');
    meanMark(S, x2(m), BY2 - 50, BY2 + 50, 'om');
    ticksLine(S, BY2, 0, 20, x2, 'kl', 5);
    A.xs.forEach(function (x, k) { L.disc(S, x2(k === OUTK ? xo : x), BY2, 18, { color: 'a2', seed: 'kd' + k }); });
    L.num(S, fmt(Math.round(xo), 0), x2(xo), BY2 + 80, { size: 80 });
    c.part('n121', function () { L.num(S, fmt(X.sq[OUTK], 0), 560, 440, { size: 200 }); });
  }

  /* ================================================================ scene "pile": all five squares, biggest first */
  var U3 = 50, C3 = 42, PB = 700, PG = 60;
  var PSIDES = X.gaps.map(function (g) { return Math.abs(g); }).sort(function (a, b) { return b - a; });
  var PW = sum(PSIDES.map(function (s) { return s * U3 - (U3 - C3); })) + PG * (PSIDES.length - 1), PX0 = 960 - PW / 2;
  var PXS = (function () { var x = PX0; return PSIDES.map(function (s) { var r = x; x += s * U3 - (U3 - C3) + PG; return r; }); })();
  function pile(S, c) {
    var L = F.look, sdv = c.v('sd', A.sd);
    PSIDES.forEach(function (s, i) {
      c.part('pile:' + i, function () {
        for (var r = 0; r < s; r++) for (var cc = 0; cc < s; cc++) L.block(S, PXS[i] + cc * U3, PB - C3 - r * U3, C3, C3, { color: 'a1', seed: 'pl' + i + '-' + r + '-' + cc });
      });
    });
    c.part('v:total', function (q) { L.num(S, fmt(Math.round(X.tot * q), 0), 960, 850, { size: 220 }); }, { dur: 1.4 });
    c.part('v:sd', function () {
      var t = Math.abs(sdv - A.sd) < 0.02 ? fmt(A.sd, 0) : fmt(sdv, 1);
      L.num(S, t, 880, 850, { size: 200, anchor: 'end' });
      L.block(S, 940, 841, sdv * 100, 18, { color: 'a2', seed: 'psd' });
    });
  }

  /* ================================================================ voice pieces */
  var SQW = GK.map(function (k) { return w0(A.sq[k]); });                       /* nine, one, one, nine */
  var BSQW = B.sq.map(function (v) { return v === 0 ? 'nothing' : w0(v); }).join(', ');

  F.film({ id: 'spread', name: 'How spread out?', voice: 'af_heart', shots: [
    { id: 'title', card: true, draw: card(['Same', 'average'], 300),
      say: 'Two classes took the same quiz, and both averaged ' + w0(A.mean) + ' out of ' + w0(TOP) + '.' },

    /* ---- line: two classes, one average ---- */
    { id: 'dots', scene: 'line', draw: line2, beats: [
      { say: 'Here are the ' + w0(A.n) + ' scores of the first class.', show: ['axis', 'dot:a'], focus: 'dot:a', cam: 'wide' },
      { say: 'And here is the second class.', show: 'dot:b', focus: 'dot:b' },
      { say: 'Each class balances at ' + w0(A.mean) + ', so the average cannot tell them apart.', show: 'mean', focus: ['mean', 'dot'] },
      { say: 'The books call that balance point the mean.', show: 'tmean', focus: ['mean', 'tmean'], cam: { on: ['mean', 'tmean'], z: 1.3 } } ] },
    { id: 'spread', scene: 'line', draw: line2, beats: [
      { say: 'But the first class strays much further from it.', show: 'spread:a', focus: ['dot:a', 'spread:a'], cam: { on: ['dot:a', 'spread:a'], z: 1.3 } },
      { say: 'So how do you put one number on that spread?', show: 'spread:b', focus: ['dot', 'spread'], cam: 'wide', pause: 0.8 } ] },

    /* ---- gaps: class A alone; the easy idea cancels ---- */
    { id: 'gaps', scene: 'gaps', draw: gaps, beats: [
      { say: 'Take the first class on its own.', show: 'base', focus: 'base', cam: { on: [960, GY], z: 1.3 } },
      { say: 'For every score, measure its gap from the average.', show: 'gap', focus: 'gap' },
      { say: 'On the left the gaps are ' + w0(-A.gaps[0]) + ' and ' + w0(-A.gaps[1]) + '.', show: ['lab:0', 'lab:1'], focus: ['gap:0', 'gap:1', 'lab:0', 'lab:1'], cam: { on: [800, 640], z: 1.2 } },   /* the whole line stays in frame */
      { say: 'On the right, ' + w0(A.gaps[3]) + ' and ' + w0(A.gaps[4]) + '.', show: ['lab:3', 'lab:4'], focus: ['gap:3', 'gap:4', 'lab:3', 'lab:4'], cam: { on: [1120, 640], z: 1.2 } } ] },
    { id: 'deviation', scene: 'gaps', draw: gaps,
      say: 'The books call each of these gaps a deviation.', show: 'tdev', focus: ['gap', 'tdev'], cam: { on: [960, 560], z: 1.2 }, pause: 0.5 },
    { id: 'cancel', scene: 'gaps', draw: gaps, beats: [
      { say: 'The easy idea is to average the gaps.', hide: 'tdev', focus: ['gap', 'lab'], cam: { on: [960, GY], z: 1.3 } },
      { say: 'But left gaps count as minus and right gaps as plus,', set: { sgn: 1, over: 1.0 }, focus: 'lab' },
      { say: 'So they cancel, and the total is ' + w0(A.sgn) + '.', set: { merge: 1, over: 1.4 }, show: 'zero', focus: 'zero', cam: { on: [960, 440], z: 1.3 } },
      { say: Cap(w0(A.sgn)) + ' spread? You can see that is wrong.', focus: ['gap', 'zero'], cam: 'wide', pause: 0.6 } ] },

    /* ---- sq: predict stop, then every gap becomes a square ---- */
    { id: 'stop', scene: 'sq', draw: squares, min: 7,
      say: 'Before I fix it, think: how could you stop the gaps cancelling?', cam: { on: [960, GY], z: 1.3 }, pause: 1.3 },
    { id: 'squares', scene: 'sq', draw: squares, beats: [
      { say: 'Here is the trick: turn every gap into a square.', show: 'sq:0', focus: 'sq:0', cam: { on: [800, 500], z: 1.2 } },   /* line and the far dot stay whole */
      { say: 'A gap of ' + w0(-A.gaps[0]) + ' makes a square of ' + SQW[0] + '.', show: 'n:0', focus: ['sq:0', 'n:0'] },
      { say: 'A gap of ' + w0(-A.gaps[1]) + ' makes a square of ' + SQW[1] + '.', show: ['sq:1', 'n:1'], focus: ['sq:1', 'n:1'] } ] },
    { id: 'squares2', scene: 'sq', draw: squares, beats: [
      { say: 'The right side does the same: ' + SQW[2] + ', and ' + SQW[3] + '.', show: ['sq:3', 'sq:4', 'n:3', 'n:4'], focus: ['sq:3', 'sq:4', 'n:3', 'n:4'], cam: { on: [1100, 500], z: 1.25 } },   /* the left 9 stays wholly in frame */
      { say: 'A square is never negative, so now nothing can cancel.', focus: 'sq', cam: 'wide', pause: 0.6 } ] },

    /* ---- pool: one block of area, then shared ---- */
    { id: 'pool', scene: 'pool', draw: pool, beats: [
      { say: 'Now pool all of that area together.', set: { pool: 1, over: 2.2 }, cam: 'wide' },
      { say: Cap(SQW.join(' and ')) + ' make ' + w0(A.tot) + '.', show: 'n:total', focus: 'n:total', cam: { on: [960, 560], z: 1.3 } },
      { say: 'That pooled total is the sum of squares.', show: 'n:ss', focus: ['n:total', 'n:ss'], cam: { on: [960, 610], z: 1.2 }, pause: 0.5 } ] },
    { id: 'share', scene: 'pool', draw: pool, beats: [
      { say: 'Share it evenly between the ' + w0(A.n) + ' scores.', hide: ['n:total', 'n:ss'], set: { share: 1, over: 1.4 }, focus: null, cam: 'wide' },
      { say: 'Each one gets a square of ' + w0(A.vr) + '.', show: 'n:four', focus: 'n:four' },
      { say: 'That average square has a name: the variance.', show: 'n:name', focus: 'n:name', pause: 0.6 } ] },

    /* ---- side: from an area to a distance ---- */
    { id: 'side', scene: 'side', draw: side, beats: [
      { say: 'But ' + w0(A.vr) + ' is an area, and you asked for a distance.', show: 'sq', focus: 'sq', cam: { on: 'sq', z: 1.3 } },
      { say: 'So take the side of that square.', show: 'side', focus: 'side', cam: { on: ['sq', 'side'], z: 1.3 } },
      { say: Cap(w0(A.sd)) + '. That is the standard deviation.', show: 'hero', focus: ['side', 'hero'], cam: 'wide', pause: 0.8 } ] },

    /* ---- band: back on the scores ---- */
    { id: 'band', scene: 'band', draw: band, beats: [
      { say: 'Lay it back on the scores: ' + w0(A.sd) + ' steps either side of the average.', show: 'band', focus: 'band', cam: { on: [960, 500], z: 1.2 } },   /* 0 and 10 stay inside the margin */
      { say: 'A typical score in this class sits about that far away.', focus: 'band', cam: 'wide', pause: 0.6 } ] },

    /* ---- test: the second class ---- */
    { id: 'test', scene: 'test', draw: test, beats: [
      { say: 'Now test it on the second class.', cam: { on: [960, GY], z: 1.3 } },
      { say: 'Its squares are tiny: ' + BSQW + '.', show: 'sq', focus: 'sq', cam: { on: [960, GY], z: 1.6 } } ] },
    { id: 'testsq', scene: 'testsq', draw: testsq, beats: [
      { say: 'They pool to ' + w0(B.tot) + ', and shared by ' + w0(B.n) + ' that is ' + words(fmt(B.vr, 1)) + '.', set: { pool: 1, over: 3.0 }, show: 'b:val', focus: 'b:val', cam: { on: [1000, 500], z: 1.4 } },
      { say: 'The side of that square is about ' + words(fmt(B.sd, 1)) + '.', show: 'b:side', focus: 'b:side', cam: { on: [960, 600], z: 1.5 } },
      { say: 'Same average, but less than half the spread.', hide: 'b:val', show: 'a', set: { pair: 1, over: 1.4 }, focus: ['a', 'b:side'], cam: 'wide', pause: 0.8 } ] },

    /* ---- rule ---- */
    { id: 'rule', scene: 'rule', draw: rule,
      say: 'So the standard deviation is the side of the average square.', show: 'side', focus: 'side' },

    /* ---- formula: alone; the light walks ---- */
    { id: 'formula', scene: 'formula', draw: formula, beats: [
      { say: 'Here is the same thing in symbols.', show: 'eq:t', focus: 'eq:t' },
      { say: 'x is one score, and mu is the mean.', show: ['eq:m:gap', 'eq:p:gap'], focus: ['eq:t:gap', 'eq:m:gap', 'eq:p:gap'] },
      { say: 'So this piece is the gap: the deviation.', show: 'eq:n:gap', focus: lit('gap', ['gap']) } ] },
    { id: 'formula2', scene: 'formula', draw: formula, beats: [
      { say: 'Squaring it makes the square: a squared deviation.', hide: trio('gap'), show: trio('sq'), focus: lit('sq', ['gap', 'sq']) },
      { say: 'The sum pools them: the sum of squares.', hide: trio('sq'), show: trio('sum'), focus: lit('sum', ['sum', 'gap', 'sq']) },
      { say: 'Dividing by n, the count of scores, shares it out: the variance.', hide: trio('sum'), show: trio('n'), focus: lit('n', ['sum', 'gap', 'sq', 'n']) } ] },
    { id: 'formula3', scene: 'formula', draw: formula, beats: [
      { say: 'And the root takes the side.', hide: trio('n'), show: ['eq:m:root', 'eq:p:root'], focus: ['eq:t:root', 'eq:m:root', 'eq:p:root'] },
      { say: 'That is sigma: the standard deviation.', hide: 'eq:m:root', show: ['eq:m:sig', 'eq:n:sd'], focus: ['eq:t', 'eq:m:sig', 'eq:p:root', 'eq:n:sd'], pause: 0.8 } ] },

    /* ---- break: one far score ---- */
    { id: 'break', scene: 'break', draw: brk, beats: [
      { say: 'One warning before you use it.', show: 'rest', cam: { on: [900, 640], z: 1.3 } },
      { say: 'Move the top score from ' + w0(XO0) + ' out to ' + w0(XO1) + '.', hide: 'rest', set: { out: 1, over: 2.4 }, cam: 'wide' },
      { say: 'Its square swells to ' + w0(X.sq[OUTK]) + ',', show: 'n121', focus: 'n121' } ] },
    { id: 'pile', scene: 'pile', draw: pile, beats: [
      { say: 'Out of a total of ' + w0(X.tot) + '.', show: ['pile', 'v:total'], focus: ['pile', 'v:total'] },
      { say: 'The standard deviation jumps from ' + w0(A.sd) + ' to about ' + words(fmt(X.sd, 1)) + '.', hide: 'v:total', show: 'v:sd', set: { sd: X.sd, over: 1.6 }, focus: 'v:sd' },
      { say: 'Squaring lets one far value shout over all the others.', focus: 'pile:0', pause: 0.8 } ] },

    { id: 'end', card: true, draw: card(['Standard', 'deviation'], 260), say: 'That is the standard deviation: the side of the average square.' }
  ] });
})();
