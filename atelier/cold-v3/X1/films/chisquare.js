/* chisquare — "Is this die loaded, or was it just luck?"  (adv)

question:  a die shows six 20 times in 60 throws: loaded, or just luck?
hook:      the six-face column towering over the fair level of ten; kept to the end, where the lens finds lead under the one
wrong:     "add up the misses" — stacked end to end the ups and downs land exactly back on zero, for any die
toy:       60 throws, counts 5 8 9 8 10 20, fair level 60/6 = 10; misses −5 −2 −1 −2 0 +10; squares 25 4 1 4 0 100;
           each square / 10 -> 2.5 0.4 0.1 0.4 0 10; total 13.4.  Second case: fair die 9 11 10 8 12 10 -> 1.0
picture:   the six columns of throws against the dashed fair level, and the square of a miss cut into ten strips
chain:     throws pile up (bricks fly into columns) -> miss the fair level (pink gaps grow) -> square (gap swings out
           into a square) -> scale (square cut into E strips, one kept) -> pile (six pieces stack to 13.4) -> compare
           with luck (400 fair dice drop into a pile; ours falls past the 95 % line)
moments:   die tumbles edge over edge and stops six up · 60 bricks fly into columns · misses stack back to zero ·
           gap swings into a square · one strip slides out of ten · pieces stack · 400 fair scores rain into a pile ·
           five columns wander and the sixth follows · lens finds the lead
terms:     observed O (your count) · expected E (fair level) · chi-square χ² (the stacked total) ·
           degrees of freedom (counts free to wander) · p-value (share of fair dice that score as high)
breaks:    six throws only (E = 1): just nine scores are possible, spikes the smooth curve cannot describe; rule E >= 5
remember:  square each miss, scale it by what you expected, and compare the total with what luck alone builds

anatomy:  cube body* (the thing thrown) · six faces with pips, opposite faces summing to seven · edges it tips over* ·
          top face (the result) · bottom face, the one* · hidden lead slug under the one* (the cause)
medium:   no fluid; the "medium" is chance: many throws pile into columns, many fair experiments pile into a curve
scales:   wide: the die tumbling on the table · close: sixty throws as bricks in six columns · micro: lens inside the die
doubts:   "miss from what?" -> fair level scene · "why not just add?" -> cancel scene · "why divide?" -> two-bar scene
          (+10 on 10 vs +10 on 1000) · "how big is big?" -> luck pile · "why five?" -> wandering columns ·
          "loaded how?" -> lens on the lead
*/
(function () {
  var F = Fable, K = F.kit, fmt = K.fmt, words = K.words, E = F.filmEase;
  function must(ok, msg) { if (!ok) throw new Error('chisquare film: ' + msg); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  /* @harvest rng32: seeded uniform [0,1) generator, rng32(seed)() — deterministic stand-in for Math.random */
  function rng32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /* @harvest rot3: rotate a 3D point [x,y,z] about axis 'x'|'y'|'z' by deg (right-handed, y up, z toward viewer) */
  function rot3(p, axis, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = p[0], y = p[1], z = p[2];
    if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
    if (axis === 'y') return [x * c + z * s, y, -x * s + z * c];
    return [x * c - y * s, x * s + y * c, z];
  }
  /* @harvest cubeRoll: centre [x,y] and spin (deg, CW) of a cube of edge s rolling right edge over edge on y=0, from centre x0, after rolling alpha deg (quarter-turn pivots, n <= maxQ-1) */
  function cubeRoll(x0, s, alpha, maxQ) {
    var n = Math.min(Math.floor(alpha / 90), maxQ - 1), ph = (alpha - 90 * n) * Math.PI / 180, h = s / 2;
    var px = x0 + h + n * s;
    return { x: px - h * Math.cos(ph) + h * Math.sin(ph), y: h * Math.sin(ph) + h * Math.cos(ph) };
  }

  /* ---------------------------------------------------------------- numbers */
  var NF = 6, NR = 60, EXP = NR / NF;
  var OBS = [5, 8, 9, 8, 10, 20], FAIR = [9, 11, 10, 8, 12, 10];
  must(sum(OBS) === NR && sum(FAIR) === NR, 'counts total sixty');
  function chiOf(o, e) { return sum(o.map(function (v) { return (v - e) * (v - e) / e; })); }
  var GAP = OBS.map(function (v) { return v - EXP; }), SQ = GAP.map(function (g) { return g * g; });
  var PIECE = SQ.map(function (q) { return q / EXP; }), CHI = chiOf(OBS, EXP), CHI_FAIR = chiOf(FAIR, EXP);
  must(sum(GAP) === 0, 'misses cancel');
  must(Math.abs(CHI - 13.4) < 1e-9 && Math.abs(CHI_FAIR - 1) < 1e-9, 'chi 13.4 and 1.0');
  var SIX = 5, ONE = 0;
  function seqFor(counts, seed) {
    var a = []; counts.forEach(function (n, k) { for (var j = 0; j < n; j++) a.push(k); });
    var r = rng32(seed);
    for (var i = a.length - 1; i > 0; i--) { var j2 = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j2]; a[j2] = t; }
    return a;
  }
  var SEQ = seqFor(OBS, 11), SEQ_FAIR = seqFor(FAIR, 23);

  /* chi-square with k = 5 degrees of freedom: density, area to the left (Simpson), the 95 % line, our tail */
  var DF = NF - 1;
  function gam(z) { if (Math.abs(z - 0.5) < 1e-9) return Math.sqrt(Math.PI); if (Math.abs(z - 1) < 1e-9) return 1; return (z - 1) * gam(z - 1); }
  var GK = Math.pow(2, DF / 2) * gam(DF / 2);
  function pdf(x) { return x <= 0 ? 0 : Math.pow(x, DF / 2 - 1) * Math.exp(-x / 2) / GK; }
  function cdf(x) { var n = 2000, h = x / n, s = pdf(0) + pdf(x); for (var i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * pdf(i * h); return s * h / 3; }
  var lo = 0, hi = 40; for (var it = 0; it < 60; it++) { var md = (lo + hi) / 2; if (cdf(md) < 0.95) lo = md; else hi = md; }
  var CRIT = (lo + hi) / 2, PV = 1 - cdf(CHI);
  must(Math.abs(CRIT - 11.07) < 0.01, 'the 95 % line is 11.07, got ' + CRIT);
  must(Math.abs(PV - 0.0199) < 0.001, 'p is about 0.02, got ' + PV);
  var PIN100 = Math.round(PV * 100);

  /* four hundred fair dice, sixty throws each */
  var NS = 400, SIMS = (function () {
    var r = rng32(2026), out = [];
    for (var s = 0; s < NS; s++) { var c = [0, 0, 0, 0, 0, 0]; for (var t = 0; t < NR; t++) c[Math.floor(r() * 6)]++; out.push(chiOf(c, EXP)); }
    return out;
  })();
  var EDGES = [0]; for (var e0 = 0.4; e0 <= 20.41; e0 += 1) EDGES.push(Math.round(e0 * 10) / 10);
  var NB = EDGES.length - 1, XMAX = EDGES[NB];
  must(EDGES.indexOf(13.4) > 0, 'a bin edge sits on 13.4');
  function binOf(v) { for (var b = 0; b < NB; b++) if (v >= EDGES[b] - 1e-9 && v < EDGES[b + 1] - 1e-9) return b; return -1; }
  var SBIN = SIMS.map(binOf);
  var CNTS = range(NB).map(function (b) { return SBIN.filter(function (x) { return x === b; }).length; });
  var DENS = CNTS.map(function (n, b) { return n / (NS * (EDGES[b + 1] - EDGES[b])); });
  var YMAX = Math.max(0.18, Math.max.apply(null, DENS) * 1.08, pdf(3) * 1.15);
  var SIM_TAIL = SIMS.filter(function (v) { return v >= CHI - 1e-9; }).length;
  var SIM_UNDER5 = SIMS.filter(function (v) { return v < CRIT; }).length / NS;
  must(SIM_UNDER5 > 0.9 && SIM_UNDER5 < 0.99, 'simulated pile agrees with the curve at the 95 % line, got ' + SIM_UNDER5);

  /* the break: six throws, E = 1, exact scores by listing every way six throws split over six faces */
  var BR = (function () {
    var n = 6, e = n / 6, res = {}, fct = [1]; for (var i = 1; i <= n; i++) fct[i] = fct[i - 1] * i;
    function go(k, left, prob, acc) {
      if (k === 5) { var a = acc + (left - e) * (left - e) / e, p = prob / fct[left] * Math.pow(1 / 6, left); res[a] = (res[a] || 0) + p; return; }
      for (var o = 0; o <= left; o++) go(k + 1, left - o, prob / fct[o] * Math.pow(1 / 6, o), acc + (o - e) * (o - e) / e);
    }
    go(0, n, fct[n], 0);
    var vals = Object.keys(res).map(Number).sort(function (a, b) { return a - b; });
    return { n: n, e: e, vals: vals, p: vals.map(function (v) { return res[v]; }) };
  })();
  must(BR.vals.length === 9, 'six throws give nine possible scores, got ' + BR.vals.length);
  must(Math.abs(sum(BR.p) - 1) < 1e-9, 'six-throw scores sum to one');
  var BR_SHOWN = BR.vals.map(function (v, i) { return { v: v, d: BR.p[i] / 2 }; }).filter(function (o) { return o.v <= XMAX; });
  var YMAXB = Math.max(YMAX, Math.max.apply(null, BR_SHOWN.map(function (o) { return o.d; })) * 1.08);

  /* ---------------------------------------------------------------- the die (hero): one function, every scene */
  var DIEF = [
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], k: 6 }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1], k: 1 },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0], k: 2 }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0], k: 5 },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0], k: 4 }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0], k: 3 }];
  DIEF.forEach(function (a) { DIEF.forEach(function (b) { if (a.n[0] + b.n[0] === 0 && a.n[1] + b.n[1] === 0 && a.n[2] + b.n[2] === 0) must(a.k + b.k === 7, 'opposite faces sum to seven'); }); });
  var PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    5: [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
  var LIGHT = (function () { var l = [-0.45, 0.75, 0.5], m = Math.hypot(l[0], l[1], l[2]); return l.map(function (v) { return v / m; }); })();
  var YAW = -28, PITCH = 22;
  /* die pose: ox, oy = screen point of the world origin on the table; s = edge; x0 = start centre; Q = quarter turns; r = 0..1 rolled */
  function dieXf(o) {
    var alpha = o.r * o.Q * 90, cen = cubeRoll(o.x0, o.s, alpha, o.Q), psi = o.Q * 90 - alpha;
    function orient(p) { return rot3(rot3(rot3(p, 'z', psi), 'y', YAW), 'x', PITCH); }
    function view(p) { return rot3(rot3(p, 'y', YAW), 'x', PITCH); }
    function world(p) { return view([p[0], p[1], p[2]]); }
    function pt(p) {                         /* local die point -> screen */
      var q = rot3(p, 'z', psi), w = view([q[0] + cen.x, q[1] + cen.y, q[2]]);
      return [o.ox + w[0], o.oy - w[1]];
    }
    function wpt(p) { var w = world(p); return [o.ox + w[0], o.oy - w[1]]; }
    return { pt: pt, wpt: wpt, orient: orient, cen: cen };
  }
  function die(S, o) {
    var L = F.look, X = dieXf(o), h = o.s / 2;
    function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
    return L.figure(S, 'die', { x: 0, y: 0, k: 1 }, function (P) {
      DIEF.forEach(function (f) {
        var nn = X.orient(f.n); if (nn[2] <= 0.02) return;
        var c0 = [f.n[0] * h, f.n[1] * h, f.n[2] * h], ins = 0.965;
        var quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (sv) { return X.pt(add(add(c0, f.u, sv[0] * h * ins), f.v, sv[1] * h * ins)); });
        var lit = Math.max(0, nn[0] * LIGHT[0] + nn[1] * LIGHT[1] + nn[2] * LIGHT[2]);
        L.path(S, P(quad), { fill: 'paper', stroke: false, closed: true, wobble: 0 });
        L.path(S, P(quad), { fill: { color: 'a2', tone: 0.16 + 0.5 * (1 - lit) }, stroke: false, closed: true, wobble: 0 });
        PIPS[f.k].forEach(function (pp) {
          var pc = add(add(c0, f.u, pp[0] * h * 0.52), f.v, pp[1] * h * 0.52), ring = [];
          for (var i = 0; i < 18; i++) { var a = 2 * Math.PI * i / 18; ring.push(X.pt(add(add(pc, f.u, Math.cos(a) * h * 0.15), f.v, Math.sin(a) * h * 0.15))); }
          L.path(S, P(ring), { fill: 'ink', stroke: false, closed: true, wobble: 0 });
        });
      });
    });
  }
  /* a die face seen straight on (column heads) */
  function faceIcon(S, k, cx, cy, s) {
    var L = F.look;
    L.block(S, cx - s / 2, cy - s / 2, s, s, { color: 'a2', tone: 0.25, seed: 'fi' + k });
    PIPS[k + 1].forEach(function (pp) { L.disc(S, cx + pp[0] * s * 0.27, cy + pp[1] * s * 0.27, s * 0.085, { color: 'ink' }); });
  }

  /* ---------------------------------------------------------------- scene table: the die tumbles */
  var TB = { ox: 960, oy: 780, s: 330, Q: 3 }; TB.x0 = -TB.Q * TB.s / 2;
  function table(S, c) {
    var L = F.look, r = c.v('r', 0), o = { ox: TB.ox, oy: TB.oy, s: TB.s, Q: TB.Q, x0: TB.x0, r: r }, X = dieXf(o);
    var a = X.wpt([TB.x0 - TB.s * 1.3, 0, TB.s * 0.85]), b = X.wpt([-TB.x0 + TB.s * 1.3, 0, TB.s * 0.85]);
    L.line(S, a[0], a[1], b[0], b[1], { color: 'soft', w: 'thin', seed: 'tbl' });
    c.part('die', function () { die(S, o); });
  }

  /* ---------------------------------------------------------------- scene count: sixty throws as bricks */
  var COLW = 150, STEP = 230, BY = 820, U = 26, FLY = 4;
  function cx(k) { return 960 + (k - 2.5) * STEP; }
  var LV = BY - EXP * U;
  function countDraw(counts, seq) {
    var slot = [], seen = [0, 0, 0, 0, 0, 0];
    seq.forEach(function (f) { slot.push(seen[f]++); });
    var score = chiOf(counts, EXP);
    return function (S, c) {
      var L = F.look, n = c.v('n', 0);
      range(NF).forEach(function (k) { faceIcon(S, k, cx(k), 880, 70); });
      range(NF).forEach(function (k) {
        c.part('gap:' + k, function (q) {
          var g = counts[k] - EXP, yt = BY - counts[k] * U;
          if (g !== 0) L.gap(S, cx(k), LV, lerp(LV, yt, q), { color: 'a1', seed: 'gp' + k });
          L.label(S, (g > 0 ? '+' : '') + fmt(g, 0), cx(k), (g > 0 ? yt : LV) - 50, { size: 52, caps: false });
        }, { dur: 0.8 });
      });
      range(NF).forEach(function (k) {
        c.part('col:' + k, function () {
          seq.forEach(function (f, i) {
            if (f !== k) return;
            var u = clamp((n - i) / FLY, 0, 1); if (u <= 0) return;
            var b = { x: cx(k) - COLW / 2, y: BY - (slot[i] + 1) * U + 2, w: COLW, h: U - 4 };
            var bx = u >= 1 ? b : K.tweenBox({ x: 930, y: 60, w: 60, h: 14 }, b, E(u), [0, -90]);
            L.block(S, bx.x, bx.y, bx.w, bx.h, { color: 'a2', tone: 0.8, seed: 't' + i });
          });
        });
      });
      range(NF).forEach(function (k) {
        c.part('cnt:' + k, function () { L.label(S, fmt(counts[k], 0), cx(k), BY - counts[k] * U - 50, { size: 56 }); });
      });
      c.part('lvl', function () {
        L.line(S, cx(0) - COLW / 2 - 30, LV, cx(5) + COLW / 2 + 20, LV, { color: 'ink', w: 'guide', seed: 'lv' });
        L.label(S, fmt(EXP, 0), cx(5) + COLW / 2 + 56, LV, { size: 60, anchor: 'start' });
      }, { wipe: 'right', dur: 1.0 });
      c.part('term:o', function () { L.term(S, 'observed  O', cx(5), 225); });
      c.part('term:e', function () { L.term(S, 'expected  E', cx(1) + 30, 480); });
      c.part('score', function () { L.num(S, fmt(score, 1), 960, 250, { size: 200, color: 'a1' }); });
    };
  }
  var countLoaded = countDraw(OBS, SEQ), countFair = countDraw(FAIR, SEQ_FAIR);

  /* ---------------------------------------------------------------- scene cancel: misses stacked end to end */
  var Y0 = 600, UPX = 36, ORDER = [5, 0, 1, 2, 3, 4];
  var RUN = []; (function () { var s = 0; ORDER.forEach(function (k) { RUN[k] = s; s += GAP[k]; }); must(s === 0, 'chain ends on zero'); })();
  function chx(k) { return 1000 + 100 * ORDER.indexOf(k); }
  function cancel(S, c) {
    var L = F.look, add = c.v('add', 0);
    range(NF).forEach(function (k) {
      c.part('stk:' + k, function () {
        var g = GAP[k]; if (g === 0) return;
        var u = E(clamp(add * NF - ORDER.indexOf(k), 0, 1));
        var x = lerp(cx(k), chx(k), u), from = lerp(0, RUN[k], u), to = from + g;
        var ya = Y0 - Math.max(from, to) * UPX, yb = Y0 - Math.min(from, to) * UPX;
        L.block(S, x - 17, ya, 34, yb - ya, { color: 'a1', seed: 'sk' + k });
      });
    });
    c.part('base', function () {
      L.line(S, 240, Y0, 1640, Y0, { color: 'ink', w: 'guide', seed: 'b0' });
      L.label(S, '0', 200, Y0, { size: 56, anchor: 'end' });
    }, { wipe: 'right', dur: 0.8 });
    c.part('zero', function () { L.num(S, fmt(sum(GAP), 0), 1720, 320, { size: 220, color: 'a1' }); });
  }

  /* ---------------------------------------------------------------- scene square: each miss swings into a square */
  var SQU = 46, B2 = 800, SPACE = 90, SXS = (function () {
    var w = sum(GAP.map(function (g) { return Math.abs(g) * SQU; })) + SPACE * (NF - 1), x = 960 - w / 2, a = [];
    GAP.forEach(function (g) { a.push(x); x += Math.abs(g) * SQU + SPACE; }); return a;
  })();
  function squares(S, c) {
    var L = F.look, sq = c.v('sq', 0);
    range(NF).forEach(function (k) { faceIcon(S, k, SXS[k] + Math.abs(GAP[k]) * SQU / 2, 880, 66); });
    range(NF).forEach(function (k) {
      c.part('sq:' + k, function () {
        var s = Math.abs(GAP[k]) * SQU; if (s === 0) return;
        var e = E(clamp(sq * 1.6 - k * 0.12, 0, 1));
        L.block(S, SXS[k], B2 - s, Math.max(10, s * e), s, { color: 'a1', tone: e > 0 ? 0.85 : 1, seed: 'sq' + k });
      });
    });
    range(NF).forEach(function (k) {
      c.part('area:' + k, function () {
        var s = Math.abs(GAP[k]) * SQU;
        L.label(S, fmt(SQ[k], 0), SXS[k] + s / 2, B2 - s - 50, { size: 56 });
      });
    });
  }

  /* ---------------------------------------------------------------- scene much: the same +10 on 10 and on 1000 */
  var BIGE = 1000, BH = 260, BW = 260;
  function much(S, c) {
    var L = F.look;
    c.part('a:top', function (q) {
      var h = BH * (EXP / EXP) * q;
      L.block(S, 380, BY - BH - h, BW, h, { color: 'a1', seed: 'at' });
      L.label(S, '+' + fmt(EXP, 0), 380 + BW + 30, BY - BH - BH / 2, { size: 56, anchor: 'start', caps: false });
    }, { dur: 1.2 });
    c.part('b:top', function (q) {
      var h = Math.max(2, BH * (EXP / BIGE)) * q;
      L.block(S, 1180, BY - BH - h, BW, h, { color: 'a1', seed: 'bt' });
      L.label(S, '+' + fmt(EXP, 0), 1180 + BW + 30, BY - BH - 40, { size: 56, anchor: 'start', caps: false });
    }, { dur: 1.2 });
    c.part('a:bar', function () {
      L.block(S, 380, BY - BH, BW, BH, { color: 'a2', tone: 0.45, seed: 'ab' });
      L.label(S, fmt(EXP, 0) + ' → ' + fmt(2 * EXP, 0), 380 + BW / 2, 900, { size: 60, caps: false });
    });
    c.part('b:bar', function () {
      L.block(S, 1180, BY - BH, BW, BH, { color: 'a2', tone: 0.45, seed: 'bb' });
      L.label(S, fmt(BIGE, 0) + ' → ' + fmt(BIGE + EXP, 0), 1180 + BW / 2, 900, { size: 60, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene slice: the square cut into E strips */
  var SL = { x: 300, y: 300, s: Math.abs(GAP[SIX]) * SQU }, STW = SL.s / EXP;
  must(PIECE[SIX] === SQ[SIX] / EXP && PIECE[SIX] === 10, 'six keeps one strip of ten');
  function slice(S, c) {
    var L = F.look, pull = c.v('pull', 0);
    c.part('sq', function () { L.block(S, SL.x, SL.y, SL.s - STW, SL.s, { color: 'a1', seed: 'sl' }); });
    c.part('one', function () { L.block(S, SL.x + SL.s - STW + pull * (1100 - (SL.x + SL.s - STW)), SL.y, STW, SL.s, { color: 'a1', seed: 'one' }); });
    c.part('cut', function () {
      for (var i = 1; i < EXP; i++) L.line(S, SL.x + i * STW, SL.y - 2, SL.x + i * STW, SL.y + SL.s + 2, { color: 'paper', w: 5, wobble: 0, lint: false });
    }, { wipe: 'down', dur: 1.0 });
    c.part('div', function () { L.label(S, '÷ ' + fmt(EXP, 0), SL.x + SL.s / 2, SL.y - 70, { size: 64, caps: false }); });
    c.part('num', function () { L.num(S, fmt(PIECE[SIX], 0), 1420, SL.y + SL.s / 2, { size: 240, color: 'a1' }); });
  }

  /* ---------------------------------------------------------------- scene pile: six pieces stack to chi-square */
  var PU = 44, PW = 120, PSX = 1000, PORD = [5, 0, 1, 3, 2, 4];
  var PCUM = []; (function () { var s = 0; PORD.forEach(function (k) { PCUM[k] = s; s += PIECE[k]; }); must(Math.abs(s - CHI) < 1e-9, 'stack is chi'); })();
  function pile(S, c) {
    var L = F.look, st = c.v('st', 0);
    range(NF).forEach(function (k) {
      c.part('pc:' + k, function () {
        var h = PIECE[k] * PU; if (h === 0) return;
        var a = { x: cx(k) - PW / 2, y: BY - h, w: PW, h: h }, b = { x: PSX - PW / 2, y: BY - (PCUM[k] + PIECE[k]) * PU, w: PW, h: h };
        var u = E(clamp(st * 1.5 - PORD.indexOf(k) * 0.1, 0, 1)), bx = K.tweenBox(a, b, u, [0, -60]);
        L.block(S, bx.x, bx.y, bx.w, Math.max(3, bx.h), { color: 'a1', seed: 'pc' + k });
      });
    });
    range(NF).forEach(function (k) {
      c.part('pl:' + k, function () { L.label(S, fmt(PIECE[k], PIECE[k] % 1 ? 1 : 0), cx(k), BY - PIECE[k] * PU - 46, { size: 52 }); });
    });
    c.part('tot', function () { L.num(S, fmt(CHI, 1), 1480, 400, { size: 220, color: 'a1' }); });
    c.part('term', function () { L.term(S, 'chi-square', 1480, 610); L.eq(S, '\\chi^2', 1480, 760, { size: 120 }); });
  }

  /* ---------------------------------------------------------------- scene luck: four hundred fair dice */
  var PB = F.geo.box(220, 220, 1400, 600);
  function luckDraw(k0, tail0) {
    return function (S, c) {
      var L = F.look, k = c.v('k', k0), tail = c.v('tail', tail0);
      var ax = L.axes(S, PB, { measure: true, x: { dom: [0, XMAX], ticks: [0, 10, 20], label: 'score' }, y: { dom: [0, YMAX], ticks: [] } });
      var landed = Math.floor(k), cnt = range(NB).map(function () { return 0; });
      for (var i = 0; i < Math.min(landed, NS); i++) if (SBIN[i] >= 0) cnt[SBIN[i]]++;
      c.part('hist', function () {
        range(NB).forEach(function (b) {
          var d = cnt[b] / (NS * (EDGES[b + 1] - EDGES[b])); if (d <= 0) return;
          var x0 = ax.sx(EDGES[b]) + 3, x1 = ax.sx(EDGES[b + 1]) - 3, y = ax.sy(d), isT = EDGES[b] >= CHI - 1e-9;
          var t = isT ? tail : 0;
          if (t > 0) L.block(S, x0, y, x1 - x0, PB.b - y, { color: 'a1', tone: 0.8 * t, seed: 'ht' + b });
          if (t < 1) L.block(S, x0, y, x1 - x0, PB.b - y, { color: 'a2', tone: 0.45 * (1 - t), seed: 'h' + b });
        });
        if (landed < NS && SBIN[landed] >= 0) {
          var bb = SBIN[landed], u = k - landed, d2 = (cnt[bb] + 1) / (NS * (EDGES[bb + 1] - EDGES[bb]));
          L.disc(S, ax.sx((EDGES[bb] + EDGES[bb + 1]) / 2), lerp(170, ax.sy(d2) - 18, E(u)), 18, { color: 'a2' });
        }
      });
      c.part('axes', function () { L.axes(S, PB, { x: { dom: [0, XMAX], ticks: [0, 10, 20], label: 'score' }, y: { dom: [0, YMAX], ticks: [] } }); });
      c.part('curve', function () {
        L.path(S, F.geo.fn(pdf, 0.05, XMAX, 160).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; }), { color: 'ink', w: 'data', seed: 'cv' });
      }, { wipe: 'right', dur: 1.4 });
      c.part('mark:cut', function () {
        L.line(S, ax.sx(CRIT), PB.b, ax.sx(CRIT), 250, { color: 'ink', w: 'guide', seed: 'ct' });
        L.label(S, fmt(CRIT, 1), ax.sx(CRIT) + 36, 270, { size: 60, anchor: 'start' });
      }, { wipe: 'up', dur: 0.8 });
      c.part('mark:ours', function (q) {
        L.disc(S, ax.sx(CHI), lerp(200, PB.b - 22, E(q)), 22, { color: 'a1' });
        if (q > 0.98) L.label(S, fmt(CHI, 1), ax.sx(CHI), 700, { size: 60 });
      }, { dur: 1.0 });
      c.part('mark:fair', function (q) {
        L.disc(S, ax.sx(CHI_FAIR), lerp(200, PB.b - 22, E(q)), 22, { color: 'ink' });
        if (q > 0.98) { L.label(S, fmt(CHI_FAIR, 1), ax.sx(CHI_FAIR) + 30, 200, { size: 60, anchor: 'start' }); L.arrow(S, ax.sx(CHI_FAIR) + 40, 236, ax.sx(CHI_FAIR) + 4, PB.b - 52, { color: 'ink', w: 4 }); }
      }, { dur: 1.0 });
      c.part('p:num', function () { L.num(S, fmt(PV, 2), 1520, 400, { size: 170, color: 'a1' }); });
      c.part('p:term', function () { L.term(S, 'p-value', 1520, 560); });
    };
  }
  var luckFresh = luckDraw(0, 0), luckFull = luckDraw(NS, 0);

  /* ---------------------------------------------------------------- scene free: five wander, the sixth follows */
  var WA = [12, 6, 11, 9, 13], WB = [7, 10, 14, 6, 9];
  function freeCounts(w) {
    var a = w <= 1 ? OBS.slice(0, 5).map(function (v, i) { return lerp(v, WA[i], w); }) : WA.map(function (v, i) { return lerp(v, WB[i], w - 1); });
    return a.concat([NR - sum(a)]);
  }
  must(NR - sum(WA) >= 0 && NR - sum(WB) >= 0, 'the sixth stays non-negative');
  function free(S, c) {
    var L = F.look, h = freeCounts(c.v('w', 0));
    range(5).forEach(function (k) {
      c.part('col:' + k, function () {
        L.block(S, cx(k) - COLW / 2, BY - h[k] * U, COLW, h[k] * U, { color: 'a2', tone: 0.8, seed: 'fc' + k });
        L.label(S, fmt(Math.round(h[k]), 0), cx(k), BY - h[k] * U - 50, { size: 56 });
      });
    });
    c.part('last', function () {
      L.block(S, cx(5) - COLW / 2, BY - h[5] * U, COLW, h[5] * U, { color: 'a1', seed: 'fl' });
      L.label(S, fmt(Math.round(h[5]), 0), cx(5), BY - h[5] * U - 50, { size: 56 });
    });
    c.part('brace', function () { L.brace(S, cx(0) - COLW / 2, BY + 30, cx(4) + COLW / 2, BY + 30, { side: -1, label: fmt(DF, 0) + ' free', size: 56 }); });
    c.part('tot', function () { L.num(S, fmt(NR, 0), 1760, 600, { size: 130 }); });
    c.part('term', function () { L.term(S, 'degrees of freedom', cx(2), 200); });
  }

  /* ---------------------------------------------------------------- scene formula: the light walks the symbols */
  var EQ = ['\\chi^2', '=', '\\sum', '(O', '-\\,E)', '^2', '/\\,E'];
  var TWN = { 3: 'observed', 4: 'expected', 5: 'square', 6: 'scale', 2: 'add up', 0: 'chi-square' };
  function formula(S, c) {
    var L = F.look, row = L.eqRow(S, EQ, 960, 600, { size: 130, gap: 14 });
    row.forEach(function (it, i) { c.part('eq:' + i, function () { it.draw(); }); });
    function twin(i, fn) { c.part('tw:' + i, function () { fn(row[i].box.cx, 360); }, { tie: 'eq:' + i }); }
    twin(3, function (x, y) { L.block(S, x - 30, y - 60, 60, 120, { color: 'a2', tone: 0.8, seed: 'w3' }); });
    twin(4, function (x, y) {
      L.block(S, x - 30, y - 10, 60, 70, { color: 'a2', tone: 0.8, seed: 'w4' });
      L.line(S, x - 55, y - 60, x + 55, y - 60, { color: 'ink', w: 'guide', seed: 'w4l' });
      L.block(S, x - 5, y - 60, 10, 50, { color: 'a1', seed: 'w4g' });
    });
    twin(5, function (x, y) { L.block(S, x - 55, y - 55, 110, 110, { color: 'a1', seed: 'w5' }); });
    twin(6, function (x, y) { L.block(S, x - 6, y - 55, 12, 110, { color: 'a1', seed: 'w6' }); });
    twin(2, function (x, y) { [0, 1, 2].forEach(function (j) { L.block(S, x - 30, y + 60 - (j + 1) * 38, 60, 32, { color: 'a1', seed: 'w2' + j }); }); });
    twin(0, function (x, y) { L.label(S, fmt(CHI, 1), x, y, { size: 80 }); });
    [3, 4, 5, 6, 2, 0].forEach(function (i) {
      c.part('tm:' + i, function () {
        var w = TWN[i];
        if (w === 'observed' || w === 'expected' || w === 'chi-square') L.term(S, w, row[i].box.cx, 800);
        else L.tag(S, w, row[i].box.cx, 800);
      }, { tie: 'eq:' + i });
    });
  }

  /* ---------------------------------------------------------------- scene break: six throws, nine scores */
  function brk(S, c) {
    var L = F.look, g = c.v('g', 0);
    var ax = L.axes(S, PB, { measure: true, x: { dom: [0, XMAX], ticks: [0, 10, 20], label: 'score' }, y: { dom: [0, YMAXB], ticks: [] } });
    c.part('lab', function () {
      L.label(S, fmt(BR.n, 0) + ' throws', 1480, 280, { size: 60, caps: false });
      L.eq(S, 'E = ' + fmt(BR.e, 0), 1480, 400, { size: 90 });
    });
    c.part('spk', function () {
      BR_SHOWN.forEach(function (o, i) {
        var e = E(clamp(g * 1.5 - i * 0.06, 0, 1)), y = ax.sy(o.d * e);
        if (e > 0) L.block(S, ax.sx(o.v) - 16, y, 32, PB.b - y, { color: 'a2', tone: 0.8, seed: 'sp' + i });
      });
    });
    c.part('axes', function () { L.axes(S, PB, { x: { dom: [0, XMAX], ticks: [0, 10, 20], label: 'score' }, y: { dom: [0, YMAXB], ticks: [] } }); });
    c.part('curve', function () {
      L.path(S, F.geo.fn(pdf, 0.05, XMAX, 160).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; }), { color: 'ink', w: 'data', seed: 'cvb' });
    }, { wipe: 'right', dur: 1.4 });
    c.part('rule', function () { L.chip(S, 'E ≥ 5', 1480, 580, { caps: false, tone: 0.3 }); });
  }

  /* ---------------------------------------------------------------- scene home: inside the die */
  var HM = { ox: 640, oy: 800, s: 300, Q: 2 }; HM.x0 = -HM.Q * HM.s / 2;
  var LENS_TO = [1400, 500], LENS_R = 230, LENS_r = 34;
  function home(S, c) {
    var L = F.look, r = c.v('r', 0), pull = c.v('pull', 0);
    var o = { ox: HM.ox, oy: HM.oy, s: HM.s, Q: HM.Q, x0: HM.x0, r: r }, X = dieXf(o);
    var a = X.wpt([HM.x0 - HM.s, 0, HM.s * 0.85]), b = X.wpt([-HM.x0 + HM.s * 1.2, 0, HM.s * 0.85]);
    L.line(S, a[0], a[1], b[0], b[1], { color: 'soft', w: 'thin', seed: 'tbl2' });
    c.part('die', function () { die(S, o); });
    /* at rest: the bottom face centre and a point just above it, inside the die */
    var fin = dieXf({ ox: HM.ox, oy: HM.oy, s: HM.s, Q: HM.Q, x0: HM.x0, r: 1 });
    var bot = fin.pt([0, -HM.s / 2, 0]), at = [bot[0], bot[1] - 12];
    c.part('lens', function () {
      L.lens(S, { at: at, r: LENS_r, to: LENS_TO, R: LENS_R }, function (Z) {
        var yb = bot[1], x = at[0];
        L.path(S, Z([[x - 80, yb - 80], [x + 80, yb - 80], [x + 80, yb], [x - 80, yb]]), { fill: { color: 'a2', tone: 0.3 }, stroke: false, closed: true, wobble: 0 });
        L.texture(S, Z([[x - 80, yb - 80], [x + 80, yb - 80], [x + 80, yb], [x - 80, yb]]), 'stipple', { color: 'a2', seed: 'ins' });
        var slug = Z([[x - 20, yb - 15], [x + 20, yb - 15], [x + 20, yb - 4], [x - 20, yb - 4]]);
        L.path(S, slug, { fill: 'a1', stroke: false, closed: true, wobble: 0 });
        L.texture(S, slug, 'hatch', { color: 'paper', angle: 40, seed: 'lead' });
        var ln = Z([[x - 80, yb + 1], [x + 80, yb + 1]]);
        L.line(S, ln[0][0], ln[0][1], ln[1][0], ln[1][1], { color: 'ink', w: 'thin', seed: 'lb' });
        if (pull > 0.01) {
          var p0 = Z([[x, yb - 9]])[0], p1 = Z([[x, yb - 9 + 20 * pull]])[0];
          L.arrow(S, p0[0], p0[1], p1[0], p1[1], { color: 'a1', w: 12 });
        }
      });
    });
    c.part('lead', function () { L.label(S, 'lead', LENS_TO[0], LENS_TO[1] - LENS_R - 70, { size: 60 }); });
  }

  /* ---------------------------------------------------------------- scene rule: three verbs */
  function rule(S, c) {
    var L = F.look, row = L.row(S, ['square', 'scale', 'compare'], 960, 540, { size: 110 });
    row.forEach(function (it, i) { c.part('r:' + i, function () { it.draw({ color: i === 2 ? 'a2' : 'a1', tone: 0.3 }); }); });
  }

  var W60 = words(fmt(NR, 0)), W10 = words(fmt(EXP, 0));

  F.film({ id: 'chisquare', name: 'Loaded or lucky? The chi-square test', voice: 'af_heart', seed: 7, shots: [
    { id: 'title', card: true, say: 'A die shows six again and again. Loaded, or just lucky?', draw: function (S) { F.look.card(S, ['Loaded', 'or lucky?']); } },

    { id: 'die', scene: 'table', draw: table, beats: [
      { say: 'Take an ordinary die with six faces.', show: 'die', focus: 'die', cam: 'wide' },
      { say: 'Throw it, and it tips over edge after edge.', set: { r: { to: 1, over: 2.6, as: 'out' } } },
      { say: 'It settles with six on top.', cam: { on: 'die', fit: 0.6 }, pause: 0.5 } ] },

    { id: 'tally', scene: 'count', draw: countLoaded, beats: [
      { say: 'Throw it ' + W60 + ' times and stack each face.', show: 'col', focus: 'col', set: { n: { to: NR + FLY, over: 5.5, as: 'linear' } }, pause: 2.2 },
      { say: 'Six comes up ' + words(fmt(OBS[SIX], 0)) + ' times,', show: 'cnt', focus: ['col:5', 'cnt:5'] },
      { say: 'while one comes up only ' + words(fmt(OBS[ONE], 0)) + '.', focus: ['col:0', 'cnt:0'] } ] },
    { id: 'fair', scene: 'count', draw: countLoaded, beats: [
      { say: 'A fair die would give each face ' + W10 + ',', show: 'lvl', hide: 'cnt', focus: 'lvl' },
      { say: 'because ' + W60 + ' shared by six is ' + W10 + '.', focus: 'lvl', pause: 0.4 } ] },
    { id: 'names', scene: 'count', draw: countLoaded, beats: [
      { say: 'The books call your counts observed, written O,', show: 'term:o', focus: ['col', 'term:o'] },
      { say: 'and the fair level expected, written E.', show: 'term:e', focus: ['lvl', 'term:e'] } ] },
    { id: 'gaps', scene: 'count', draw: countLoaded, beats: [
      { say: 'Now measure how far each face misses ' + W10 + '.', show: 'gap', hide: 'term', focus: 'gap' },
      { say: 'Six overshoots by ' + words(fmt(GAP[SIX], 0)) + ',', focus: ['gap:5', 'col:5'], cam: { on: ['gap:5', 'col:5'], fit: 0.6 } },
      { say: 'and one sits short by ' + words(fmt(-GAP[ONE], 0)) + '.', focus: ['gap:0', 'col:0'], cam: 'wide' } ] },

    { id: 'guess', scene: 'cancel', draw: cancel, beats: [
      { say: 'A natural guess is to add up the misses.', show: ['stk', 'base'], focus: 'stk' },
      { say: 'Stack them end to end, ups then downs,', set: { add: { to: 1, over: 3.6, as: 'linear' } }, pause: 1.2 } ] },
    { id: 'zero', scene: 'cancel', draw: cancel, beats: [
      { say: 'and they land right back on zero.', show: 'zero', focus: ['stk', 'zero'], cam: { on: ['stk', 'zero'], fit: 0.7 }, pause: 0.6 },
      { say: 'They always will, since both sides total ' + W60 + '.', focus: 'zero', cam: 'wide', pause: 0.4 } ] },

    { id: 'square', scene: 'square', draw: squares, beats: [
      { say: 'So square each miss instead.', show: 'sq', focus: 'sq' },
      { say: 'Each miss swings out into a square,', set: { sq: { to: 1, over: 2.4 } }, pause: 0.6 },
      { say: 'and a square is never negative.', focus: 'sq' } ] },
    { id: 'areas', scene: 'square', draw: squares, beats: [
      { say: 'Six misses by ' + W10 + ', a square of ' + words(fmt(SQ[SIX], 0)) + '.', show: 'area:5', focus: ['sq:5', 'area:5'], cam: { on: ['sq:5', 'area:5'], fit: 0.6 } },
      { say: 'One misses by ' + words(fmt(-GAP[ONE], 0)) + ', a square of ' + words(fmt(SQ[ONE], 0)) + '.', show: 'area', focus: ['sq:0', 'area:0'], cam: 'wide' } ] },

    { id: 'much', scene: 'much', draw: much, beats: [
      { say: 'But is ' + W10 + ' too many really a lot?', show: ['a:bar', 'b:bar'], focus: ['a', 'b'] },
      { say: 'Expect ' + W10 + ' and get ' + words(fmt(2 * EXP, 0)) + ': the count doubles.', show: 'a:top', focus: 'a' },
      { say: 'Expect a thousand and get ' + W10 + ' more: it barely moves.', show: 'b:top', focus: 'b', pause: 0.4 } ] },

    { id: 'slice', scene: 'slice', draw: slice, beats: [
      { say: 'So divide each square by what you expected.', show: ['sq', 'one'], focus: ['sq', 'one'] },
      { say: 'Cut six\'s square into ' + W10 + ' equal strips,', show: ['cut', 'div'], focus: ['sq', 'cut'] },
      { say: 'and keep just one of them.', set: { pull: { to: 1, over: 1.4 } }, focus: 'one' },
      { say: 'That leaves ' + words(fmt(PIECE[SIX], 0)) + '.', show: 'num', focus: ['one', 'num'], cam: { on: ['one', 'num'], fit: 0.6 }, pause: 0.6 } ] },

    { id: 'pieces', scene: 'pile', draw: pile, beats: [
      { say: 'Do the same for every face.', show: ['pc', 'pl'], focus: ['pc', 'pl'] },
      { say: 'Then pile the six pieces into one stack.', hide: 'pl', focus: 'pc', set: { st: { to: 1, over: 2.2 } }, pause: 0.6 } ] },
    { id: 'total', scene: 'pile', draw: pile, beats: [
      { say: 'The stack stands ' + words(fmt(CHI, 1)) + ' tall.', show: 'tot', focus: ['pc', 'tot'], cam: { on: ['pc', 'tot'], fit: 0.7 }, pause: 0.4 },
      { say: 'That total is called chi-square, after the Greek letter.', show: 'term', focus: ['tot', 'term'], cam: 'wide', pause: 0.6 } ] },

    { id: 'sim', scene: 'luck', draw: luckFresh, beats: [
      { say: 'Is ' + words(fmt(CHI, 1)) + ' big? Ask fair dice.', show: 'axes', focus: 'axes' },
      { say: 'Throw a fair die ' + W60 + ' times and score it.', show: 'hist', focus: 'hist', set: { k: { to: 1, over: 1.4 } } },
      { say: 'Then do that ' + words(fmt(NS, 0)) + ' times over.', set: { k: { to: NS, over: 6, as: 'linear' } }, pause: 2.6 } ] },
    { id: 'curve', scene: 'luck', draw: luckFresh, beats: [
      { say: 'Its smooth outline is the chi-square curve.', show: 'curve', focus: 'curve' },
      { say: 'Ninety five in a hundred fair dice score under ' + words(fmt(CRIT, 1)) + '.', show: 'mark:cut', focus: 'mark:cut', pause: 0.4 } ] },
    { id: 'ours', scene: 'luck', draw: luckFresh, beats: [
      { say: 'Our die scored ' + words(fmt(CHI, 1)) + ', past that line.', show: 'mark:ours', focus: 'mark:ours' },
      { say: 'Only ' + words(fmt(PIN100, 0)) + ' fair dice in a hundred go that far.', show: 'p:num', set: { tail: { to: 1, over: 1.2 } }, focus: ['hist', 'p:num'] },
      { say: 'The books call that share the p-value.', show: 'p:term', focus: 'p' },
      { say: 'So luck is a poor excuse here.', focus: ['mark:ours', 'p'], pause: 0.6 } ] },

    { id: 'free', scene: 'free', draw: free, beats: [
      { say: 'Why that curve? Count what is free to move.', show: ['col', 'last'], focus: ['col', 'last'] },
      { say: 'Five counts can wander anywhere,', show: 'brace', focus: ['col', 'brace'], set: { w: { to: 1, over: 2 } } },
      { say: 'but the sixth must fill the total to ' + W60 + '.', show: 'tot', focus: ['last', 'tot'], cam: { on: ['last', 'tot'], fit: 0.6 }, set: { w: { to: 2, over: 2 } } },
      { say: 'The books call that ' + words(fmt(DF, 0)) + ' degrees of freedom.', show: 'term', focus: ['brace', 'term'], cam: 'wide', pause: 0.6 } ] },

    { id: 'eq', scene: 'formula', draw: formula, beats: [
      { say: 'Now the same steps, written the book way.', show: 'eq', focus: 'eq', cam: 'wide' },
      { say: 'Start with the observed count, O,', show: ['tw:3', 'tm:3'], focus: 'eq:3' },
      { say: 'take away the expected count, E,', show: ['tw:4', 'tm:4'], hide: 'tm:3', focus: 'eq:4' },
      { say: 'and square what is left.', show: ['tw:5', 'tm:5'], hide: 'tm:4', focus: 'eq:5' } ] },
    { id: 'eq2', scene: 'formula', draw: formula, beats: [
      { say: 'Divide by E again,', show: ['tw:6', 'tm:6'], hide: 'tm:5', focus: 'eq:6' },
      { say: 'and add that up over all six faces.', show: ['tw:2', 'tm:2'], hide: 'tm:6', focus: 'eq:2' },
      { say: 'The sum is chi-square.', show: ['tw:0', 'tm:0'], hide: 'tm:2', focus: 'eq:0', pause: 0.6 } ] },

    { id: 'fairdie', scene: 'fair', draw: countFair, beats: [
      { say: 'Now test an honest die the same way.', show: ['col', 'lvl'], focus: 'col', set: { n: { to: NR + FLY, over: 3.5, as: 'linear' } }, pause: 1.2 },
      { say: 'Its misses are tiny, and it scores ' + words(fmt(CHI_FAIR, 1)) + '.', show: ['gap', 'score'], focus: ['gap', 'score'], pause: 0.4 } ] },
    { id: 'deep', scene: 'luck2', draw: luckFull, beats: [
      { say: 'That sits deep inside the pile of luck.', show: ['axes', 'hist', 'curve', 'mark:fair'], focus: 'mark:fair', pause: 0.6 } ] },

    { id: 'break', scene: 'break', draw: brk, beats: [
      { say: 'It breaks when you throw only six times.', show: ['axes', 'lab'], focus: 'lab' },
      { say: 'Then just nine scores are possible.', show: 'spk', focus: 'spk', set: { g: { to: 1, over: 1.8 } } },
      { say: 'The smooth curve cannot describe these spikes.', show: 'curve', focus: ['spk', 'curve'], pause: 0.4 },
      { say: 'So keep every expected count at five or more.', show: 'rule', focus: 'rule', pause: 0.6 } ] },

    { id: 'home', scene: 'home', draw: home, beats: [
      { say: 'Back to our die, thrown once more.', show: 'die', focus: 'die', set: { r: { to: 1, over: 2.2, as: 'out' } }, pause: 0.4 },
      { say: 'Look inside, just under the one.', show: 'lens', focus: 'lens' },
      { say: 'A lump of lead pulls that face down,', show: 'lead', focus: ['lens', 'lead'], set: { pull: { to: 1, over: 1.2 } } },
      { say: 'so the six lands on top far more often.', hide: ['lens', 'lead'], focus: 'die', cam: { on: 'die', fit: 0.6 } },
      { say: 'The test never saw the lead; it only heard the counts.', show: ['lens', 'lead'], cam: 'wide', focus: ['die', 'lens'], pause: 0.6 } ] },

    { id: 'rule', scene: 'rule', draw: rule, beats: [
      { say: 'Square each miss,', show: 'r:0', focus: 'r:0' },
      { say: 'scale it by what you expected,', show: 'r:1', focus: 'r:1' },
      { say: 'and compare the total with what luck builds.', show: 'r:2', focus: 'r:2', pause: 0.6 } ] },

    { id: 'end', card: true, say: 'Square, scale, compare.', draw: function (S) { F.look.card(S, ['Square,', 'scale,', 'compare.']); } }
  ] });
})();
