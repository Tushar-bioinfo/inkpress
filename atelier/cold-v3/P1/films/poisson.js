/*
question:  Rain lands on one paving stone at three drops a second on average. How often does a second bring 0, 1, 2, ... drops?
hook:      each drop leaves the cloud on its own; nothing schedules it. Only the long-run rate (three a second) is fixed.
wrong:     "three a second, so every second brings three." Six counted seconds bring 4, 1, 3, 6, 0, 4: only one holds three.
toy:       one stone, rate 3 per second, six recorded seconds (4, 1, 3, 6, 0, 4 drops; 18 in all, mean 3).
           one second cut into 10, then 100 slices: chance per slice 3/100; dry second (1 - 3/n)^n: 0.028, 0.048, 0.050 -> e^-3 = 0.0498.
           P(1) = 3 x P(0) = 0.149, P(2) = 3/2 x P(1) = 0.224, P(3) = 3/3 x P(2) = 0.224, P(4) = 0.168 ... ; 1000 simulated seconds land on the bars.
picture:   a grey paving stone in rain; each drop falls straight at its own moment, splashes a crown and leaves a wet spot.
chain:     falls on its own (drops in air, each own moment) -> lands in one thin slice (slice fills) -> rare per slice (3/100 shown)
           -> all slices miss (sweep, (1-3/n)^n settles at e^-3) -> each extra drop multiplies by 3/k (bar slides over and stretches)
           -> swapped drops look the same (two drops trade places, picture unchanged) -> hump (bars).
moments:   stone: splash crown and wet spot; count: playhead sweeps six seconds, drops land, counts drop in; fall: drops fall
           at their own moments; slice: one second cut into 10 then 100 slices, lens on one slice; limit: three rows settle;
           bars: each bar slides off the last and stretches by 3/k; check: 1000 tallies land on the bars; formula twins;
           heavy: rain doubles, hump slides right; gutter: beads on the lip fall in threes, bars jump to 0, 3, 6, 9.
terms:     independent (falls on its own), rate lambda (three a second), Poisson distribution (the hump of chances), factorial k! (orders that look the same)
breaks:    a leaky gutter over the same stone: drops fall in clumps of three, so counts are 0, 3, 6, 9 with the same mean 3; no Poisson.
remember:  many tiny, rare, independent chances add up to one shape, set by the rate alone.

anatomy:  top face* (where drops land, the counted surface), worn front edge (arris), front side (thickness, in shade),
          grit and scuffs of the stone, wet spots* (one per drop, then drying), the splash crown* (proof a drop landed now)
medium:   rain: drops fall straight down at terminal speed (steady, no speed-up), round-ish and slightly flat; they hit,
          throw a crown and droplets outward, then leave a dark wet spot that dries; in the gutter, water beads on the lip
          and lets go three at a time.
scales:   wide (stone in rain) · close (drops in the air above it, each at its own moment) · micro (one second cut into
          thin slices, a lens on one slice: one drop or none)
doubts:   "why not three each second?" -> count scene; "why would drops be random?" -> fall scene (each its own moment);
          "why slice time?" -> slice scene (a thin slice holds one or none); "where does e come from?" -> limit rows;
          "why divide by k!?" -> swap scene (two drops trade places, same pattern); "when is it wrong?" -> gutter.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, G = F.geo, K = F.kit;

  /* ---------- the toy, all numbers computed here ---------- */
  var LAM = 3;
  var TIMES = [[0.12, 0.17, 0.55, 0.83], [0.46], [0.08, 0.37, 0.71], [0.05, 0.22, 0.31, 0.58, 0.64, 0.93], [], [0.19, 0.42, 0.77, 0.88]];
  var COUNTS = TIMES.map(function (ts) { return ts.length; });
  var SECS = COUNTS.length, TOTAL = COUNTS.reduce(function (a, b) { return a + b; }, 0), MEAN = TOTAL / SECS;
  var N_THREE = COUNTS.filter(function (n) { return n === LAM; }).length;
  var DRY_SEC = COUNTS.indexOf(0);
  function fact(k) { return k < 2 ? 1 : k * fact(k - 1); }
  function pois(k, l) { return Math.pow(l, k) * Math.exp(-l) / fact(k); }
  var SLICES = [10, 100, 1000];
  var DRYN = SLICES.map(function (n) { return Math.pow(1 - LAM / n, n); });
  var E3 = Math.exp(-LAM), E6 = Math.exp(-2 * LAM);
  var PER = LAM / SLICES[1];
  var SEC0 = TIMES[0];
  function slot(t, n) { return Math.floor(t * n); }
  var DOUBLE = (function () { var seen = {}, hit = -1; SEC0.forEach(function (t) { var s = slot(t, 10); if (seen[s]) hit = s; seen[s] = 1; }); return hit; })();
  var LENS_T = SEC0[2], LENS_I = slot(LENS_T, SLICES[1]);

  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  var DROPS = [];
  TIMES.forEach(function (ts, s) { ts.forEach(function (t) { DROPS.push({ t: s + t, u: 0.12 + 0.76 * rnd(), v: 0.14 + 0.72 * rnd(), sec: s }); }); });
  var RAIN = [];                                             /* the same six seconds, repeated, for ambient rain on c.now */
  for (var rep = 0; rep < 12; rep++) DROPS.forEach(function (d) { RAIN.push({ t: d.t + 6 * rep, u: d.u, v: d.v, sec: d.sec }); });

  var simSeed = 12345;
  function u01() { simSeed = (simSeed * 16807) % 2147483647; return simSeed / 2147483647; }
  var SIMN = 1000, SIM = []; for (var z = 0; z < 16; z++) SIM.push(0);
  (function () { var t = -Math.log(u01()) / LAM; for (var s = 0; s < SIMN; s++) { var n = 0; while (t < s + 1) { n++; t += -Math.log(u01()) / LAM; } SIM[n]++; } })();

  /* clumped rain from the gutter: clumps at rate 1 a second, 3 drops each (mean still 3) */
  var CLUMP = 3, CRATE = LAM / CLUMP;
  var CLT = [0.3, 0.9, 2.6, 3.1, 4.4, 5.8];
  var GUT = [];
  for (var r2 = 0; r2 < 12; r2++) CLT.forEach(function (t, i) {
    for (var j = 0; j < CLUMP; j++) GUT.push({ t: t + 6 * r2 + 0.07 * j, u: 0.42 + 0.08 * j + 0.03 * (i % 2), v: 0.34 + 0.1 * ((i + j) % 3), j: j, c: t + 6 * r2 });
  });

  /* ---------- the stone: one hero, drawn in layers ---------- */
  var TOP = [[-260, -150], [260, -150], [320, 150], [-320, 150]];
  var FRONT = [[-320, 150], [320, 150], [320, 228], [-320, 228]];
  function uv(u, v) { var xb = -260 + 520 * u, xf = -320 + 640 * u; return [xb + (xf - xb) * v, -150 + 300 * v]; }
  function spot(pose, u, v) { var p = uv(u, v); return [pose.x + pose.k * p[0], pose.y + pose.k * p[1]]; }

  function slab(S, pose, wet) {
    var L = F.look;
    return L.figure(S, 'stone', pose, function (P) {
      var top = P(TOP), front = P(FRONT);
      L.path(S, front, { fill: { color: 'a2', tone: 0.55 }, stroke: false, wobble: 0 });
      L.texture(S, front, 'hatch', { color: 'a2', angle: 90, grade: 0.6, seed: 4 });
      L.path(S, top, { fill: { color: 'a2', tone: 0.22 }, stroke: false, wobble: 0 });
      L.texture(S, top, 'stipple', { color: 'a2', grade: 0.7, seed: 3 });
      L.within(S, top, function () {
        if (P.k > 0.7) L.texture(S, top, 'scuff', { color: 'a2', seed: 5 });
        (wet || []).forEach(function (w) {
          if (w.a < 0.05) return;
          var p = uv(w.u, w.v), rx = 30 * (0.85 + 0.3 * w.v) * w.g, ry = rx * 0.45;
          L.path(S, P(G.ellipse(p[0], p[1], rx, ry, 28)), { fill: { color: 'a1', tone: 0.75 * w.a }, stroke: false });
          L.path(S, P(G.ellipse(p[0] + rx * 0.9, p[1] - ry * 0.4, rx * 0.28, ry * 0.3, 12)), { fill: { color: 'a1', tone: 0.75 * w.a }, stroke: false });
        });
      });
      L.path(S, P([[-318, 151], [318, 151]]), { color: 'paper', w: P.len(5), cap: 'butt', wobble: 0 });   /* worn arris */
    });
  }
  /* wet spots at rain time T: grow in 0.15 s, fade over `life` s (or by second, for counting) */
  function wetAt(list, T, o) {
    o = o || {};
    return list.filter(function (d) { return d.t <= T; }).map(function (d) {
      var age = T - d.t, a;
      if (o.bySecond) a = Math.floor(d.t) === Math.floor(T) || T >= SECS ? 1 : Math.max(0, 1 - (T - Math.ceil(d.t)) / 0.35);
      else a = Math.max(0, 1 - age / (o.life || 2.2));
      if (o.keep) a = 1;
      return { u: d.u, v: d.v, a: a, g: Math.min(1, 0.3 + age / 0.15) };
    });
  }
  var FALL = 0.55, SPL = 0.4;
  /* falling drops (steady terminal speed) and splash crowns, in stage pixels above the stone */
  function rainAt(S, c, pose, T, list, o) {
    var L = F.look; o = o || {};
    var top = o.top == null ? 30 : o.top, sz = Math.max(pose.k, 0.75);
    list.forEach(function (d) {
      var dt = d.t - T, p = spot(pose, d.u, d.v);
      var fall = o.fall || FALL;
      if (dt > 0 && dt < fall) {
        var y = top + (p[1] - top) * (1 - dt / fall), r = 12 * sz;
        L.line(S, p[0], Math.max(top, y - 110 * sz), p[0], y - r * 1.2, { color: 'a1', w: 4 });
        L.path(S, G.ellipse(p[0], y, r * 1.08, r * 0.9, 16), { fill: 'a1', stroke: false });
      } else if (dt <= 0 && -dt < SPL) {
        var a = -dt / SPL, R = (14 + 46 * Math.sqrt(a)) * sz;
        c.dim(1 - a, function () {
          L.path(S, G.ellipse(p[0], p[1], R, R * 0.38, 28), { color: 'a1', w: 4, closed: true });
          for (var i = 0; i < 6; i++) {
            var ang = (i + 0.5) / 6 * Math.PI * 2, dx = Math.cos(ang) * R * 1.25, dy = Math.sin(ang) * R * 0.45;
            var h = 70 * sz * 4 * a * (1 - a);
            L.path(S, G.ellipse(p[0] + dx, p[1] + dy - h, 5 * sz, 5 * sz, 8), { fill: 'a1', stroke: false });
          }
        });
      }
    });
  }

  /* @harvest swapPair: two points trade places along mirrored arcs as q goes 0..1; returns [[x,y],[x,y]] */
  function swapPair(a, b, q, lift) {
    var e = Fable.filmEase(q), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, s = Math.sin(Math.PI * e) * lift;
    var p1 = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e - s];
    var p2 = [b[0] + (a[0] - b[0]) * e, b[1] + (a[1] - b[1]) * e + s];
    void mx; void my;
    return [p1, p2];
  }
  function drop(S, x, y, r, color) {
    var L = F.look;
    L.path(S, G.ellipse(x, y, r * 1.08, r * 0.9, 18), { fill: color || 'a1', stroke: false });
  }

  /* ---------- scenes ---------- */
  function title(S) { F.look.card(S, ['Drops', 'per second']); }
  function ending(S) { F.look.card(S, ['One rate,', 'one shape']); }

  var HERO = { x: 720, y: 500, k: 1.5 };
  function stoneScene(S, c) {
    var L = F.look, T = c.now + 0.3;
    c.part('stone', function () { slab(S, HERO, wetAt(RAIN, T)); });
    c.part('rain', function () { rainAt(S, c, HERO, T, RAIN, { top: 20 }); });
    c.part('rate', function () {
      var n = L.num(S, fmt(LAM, 0), 1560, 430, { size: 240, color: 'a1' });
      L.label(S, 'drops a second', 1560, n.b + 60, { size: 52 });
    });
  }

  var CP = { x: 960, y: 370, k: 0.9 }, TX0 = 360, TW = 1200, TY = 680, TH = 80;
  function tx(t) { return TX0 + t / SECS * TW; }
  function countScene(S, c) {
    var L = F.look, rt = c.v('rt', 0);
    c.part('stone', function () { slab(S, CP, wetAt(DROPS, rt, { bySecond: true })); });
    c.part('rain', function () { rainAt(S, c, CP, rt, DROPS, { top: 20, fall: 0.4 }); });
    c.part('tape', function () {
      for (var s = 0; s <= SECS; s++) L.line(S, tx(s), TY, tx(s), TY + TH, { color: 'a2', w: 'thin' });
      L.line(S, TX0, TY + TH, TX0 + TW, TY + TH, { color: 'a2', w: 'thin' });
      DROPS.forEach(function (d) { if (d.t <= rt) L.line(S, tx(d.t), TY + 8, tx(d.t), TY + TH - 8, { color: 'a1', w: 7 }); });
      if (rt > 0 && rt < SECS) L.line(S, tx(rt), TY - 24, tx(rt), TY + TH + 24, { color: 'a2', w: 4 });
    });
    c.part('three', function () {
      var i = COUNTS.indexOf(LAM);
      L.mark(S, { x: tx(i + 0.5) - 70, y: 800, w: 140, h: 140 }, { pad: 0 });
    });
    c.part('counts', function () {
      COUNTS.forEach(function (n, s) {
        var a = Math.max(0, Math.min(1, (rt - (s + 1)) / 0.25 + 1));
        if (a > 0) c.dim(a, function () { L.num(S, fmt(n, 0), tx(s + 0.5), 870, { size: 110 }); });
      });
    });
  }

  var FP = { x: 960, y: 900, k: 1.6 };
  function fallScene(S, c) {
    var L = F.look, T = c.now + 0.2;
    c.part('stone', function () { slab(S, FP, wetAt(RAIN, T)); });
    c.part('rain', function () { rainAt(S, c, FP, T, RAIN, { top: -40, fall: 0.8 }); });
    c.part('own', function () {                               /* each falling drop's own straight path, cloud to spot */
      RAIN.forEach(function (d) {
        var dt = d.t - T; if (dt <= 0 || dt > 0.8) return;
        var p = spot(FP, d.u, d.v);
        L.line(S, p[0], 0, p[0], p[1] - 20, { color: 'a2', w: 'guide' });
      });
    });
    c.part('term', function () { L.term(S, 'independent', 1620, 220); });
  }

  var SX0 = 260, SW = 1400, SY = 600, SH = 130, SP = { x: 800, y: 300, k: 0.5 }, DP = { x: 430, y: 300, k: 0.5 };
  function sx(t) { return SX0 + t * SW; }
  function sliceScene(S, c) {
    var L = F.look, n = Math.round(c.v('n', 1));
    c.part('tile', function () { slab(S, SP, wetAt(DROPS.filter(function (d) { return d.sec === 0; }), 1, { keep: true })); });
    c.part('cuts', function () {
      for (var i = 0; i < n; i++) {
        var hits = SEC0.filter(function (t) { return slot(t, n) === i; }).length;
        if (hits && n > 1) L.block(S, sx(i / n), SY, SW / n, SH, { color: 'a1', tone: hits > 1 ? 0.7 : 0.4, seed: 's' + n + i });
      }
      for (var k2 = 1; k2 < n; k2++) L.line(S, sx(k2 / n), SY, sx(k2 / n), SY + SH, { color: 'a2', w: n > 20 ? 2 : 'thin', wobble: 0 });
    });
    c.part('tape', function () {
      L.path(S, [[SX0, SY], [SX0 + SW, SY], [SX0 + SW, SY + SH], [SX0, SY + SH]], { color: 'a2', w: 'thin', closed: true });
      SEC0.forEach(function (t) { L.line(S, sx(t), SY + 10, sx(t), SY + SH - 10, { color: 'a1', w: 7 }); });
      L.label(S, '1 second', SX0 + SW / 2, SY + SH + 80, { size: 48 });
    });
    c.part('two', function () {
      var x = sx((DOUBLE + 0.5) / 10);
      var nb = L.num(S, '2', x, 440, { size: 120, color: 'a1' });
      L.arrow(S, x, nb.b + 10, x, SY - 14, { color: 'a1' });
    });
    c.part('lens', function () {
      var x = sx((LENS_I + 0.5) / 100);
      L.lens(S, { at: [x, SY + SH / 2], r: 40, to: [1200, 300], R: 170 }, function (Z) {
        for (var i = LENS_I - 3; i <= LENS_I + 3; i++) {
          var x0 = sx(i / 100), x1 = sx((i + 1) / 100);
          if (i === LENS_I) L.poly(S, Z([[x0, SY], [x1, SY], [x1, SY + SH], [x0, SY + SH]]), { color: 'a1', tone: 0.4, seed: 'lz' });
          L.path(S, Z([[x0, SY], [x0, SY + SH]]), { color: 'a2', w: 3, wobble: 0 });
        }
        L.path(S, Z([[sx(LENS_T), SY + 10], [sx(LENS_T), SY + SH - 10]]), { color: 'a1', w: 8 });
      });
    });
    c.part('chance', function () { L.eq(S, '\\tfrac{' + LAM + '}{' + SLICES[1] + '}', 1620, 300, { size: 130 }); });
    c.part('lam', function () {
      L.eq(S, '\\lambda = ' + LAM, 1200, 290, { size: 130 });
      L.term(S, 'rate', 1200, 430);
    });
  }

  function dryScene(S, c) {
    var L = F.look, sw = c.v('sw', 0), n = SLICES[1];
    c.part('tile', function () { slab(S, DP, []); });
    c.part('tape', function () {
      L.path(S, [[SX0, SY], [SX0 + SW, SY], [SX0 + SW, SY + SH], [SX0, SY + SH]], { color: 'a2', w: 'thin', closed: true });
      for (var k2 = 1; k2 < n; k2++) L.line(S, sx(k2 / n), SY, sx(k2 / n), SY + SH, { color: 'a2', w: 2, wobble: 0 });
    });
    c.part('miss', function () {
      var m = Math.round(sw * n);
      if (m > 0) L.block(S, SX0, SY, sx(m / n) - SX0, SH, { color: 'a2', tone: 0.3, seed: 'miss' });
      if (sw > 0 && sw < 1) L.line(S, sx(sw), SY - 24, sx(sw), SY + SH + 24, { color: 'a2', w: 4 });
    });
    c.part('each', function () { L.eq(S, '1 - \\tfrac{' + LAM + '}{' + n + '} = ' + fmt(1 - LAM / n, 2), 1220, 320, { size: 110 }); });
    c.part('all', function () { L.eq(S, '0.97^{' + n + '} = ' + fmt(DRYN[1], 3), 960, 900, { size: 110 }); });
  }

  function limitScene(S, c) {
    var L = F.look;
    SLICES.forEach(function (n, i) {
      c.part('row:' + n, function () {
        L.eq(S, '\\left(1 - \\tfrac{' + LAM + '}{' + n + '}\\right)^{' + n + '} = ' + fmt(DRYN[i], 3), 860, 200 + 190 * i, { size: 100 });
      });
    });
    c.part('e', function () { L.eq(S, 'e^{-' + LAM + '} = ' + fmt(E3, 3), 860, 820, { size: 140 }); });
    c.part('sym', function () { L.eq(S, 'e^{-\\lambda}', 1560, 820, { size: 140, color: 'a1' }); });
  }

  /* bars: plain plot on open paper */
  var AX = { x: 260, y: 190, w: 900, h: 640 }, KMAX = 8;
  function barsScene(S, c) {
    var L = F.look, m = c.v('m', 3);
    var ax = L.axes(S, AX, { x: { dom: [-0.5, KMAX + 0.5], ticks: [0, 2, 4, 6, 8], label: 'drops in a second' }, y: { dom: [0, 0.25], ticks: [0, 0.1, 0.2] }, measure: true });
    var BW = (ax.sx(1) - ax.sx(0)) * 0.7;
    function bar(k, q) {                                     /* bar k slides off bar k-1 and stretches by 3/k */
      var e = Fable.filmEase(q), from = k > 0 ? k - 1 : k;
      var x = ax.sx(from) + (ax.sx(k) - ax.sx(from)) * Math.min(1, e * 1.6);
      var p = k > 0 ? pois(k - 1, LAM) + (pois(k, LAM) - pois(k - 1, LAM)) * Math.max(0, (e - 0.35) / 0.65) : pois(0, LAM) * e;
      var top = ax.sy(p), b = ax.sy(0);
      L.block(S, x - BW / 2, top, BW, b - top, { color: 'a2', tone: 0.85, seed: 'bar' + k });
      return { x: x, top: top, e: e };
    }
    function mult(k, q) {
      if (k < 1 || q <= 0.05 || q >= 0.98) return;
      var tex = k === 1 ? '\\times ' + LAM : '\\times \\tfrac{' + LAM + '}{' + k + '}';
      c.dim(Math.sin(Math.PI * q), function () { L.eq(S, tex, ax.sx(k), ax.sy(pois(k - 1, LAM)) - 110, { size: 72, color: 'a1' }); });
    }
    c.part('axes', function () { L.axes(S, AX, { x: { dom: [-0.5, KMAX + 0.5], ticks: [0, 2, 4, 6, 8], label: 'drops in a second' }, y: { dom: [0, 0.25], ticks: [0, 0.1, 0.2] } }); });
    [0, 1, 2, 3].forEach(function (k) {
      c.part('bar:' + k, function (q) { bar(k, q); mult(k, q); }, { dur: 1.6 });
    });
    c.part('rest', function () {
      for (var k = 4; k <= KMAX; k++) { var q = Math.max(0, Math.min(1, m - (k - 1))); if (q > 0) { bar(k, q); mult(k, q); } }
    });
    c.part('sim', function (q) {
      for (var k = 0; k <= KMAX; k++) {
        var f = SIM[k] / SIMN, a = Math.max(0, Math.min(1, q * 2.2 - k * 0.12));
        if (a > 0) L.disc(S, ax.sx(k), ax.sy(f) - 40 * (1 - Fable.filmEase(a)), 18, { color: 'a1', hollow: true });
      }
    }, { dur: 1.8 });
    c.part('v:1', function () { L.eq(S, 'P(1) = ' + LAM + '\\times P(0)', 1500, 320, { size: 76 }); });
    c.part('swap', function (q) {
      var a = [1380, 380], b = [1640, 380], u = c.v('sq', 0), pp = swapPair(a, b, u, 110);
      L.line(S, a[0] - 30, a[1] + 40, a[0] + 30, a[1] + 40, { color: 'a2', w: 6 });
      L.line(S, b[0] - 30, b[1] + 40, b[0] + 30, b[1] + 40, { color: 'a2', w: 6 });
      drop(S, pp[0][0], pp[0][1], 32); drop(S, pp[1][0], pp[1][1], 32);
      void q;
    });
    c.part('v:2', function () { L.eq(S, 'P(2) = \\tfrac{' + LAM + '}{2}\\times P(1)', 1500, 560, { size: 76 }); });
    c.part('term', function () { L.term(S, 'Poisson distribution', 1460, 140); }, { tie: 'bar' });
  }

  /* the formula, each piece with its twin picture above and its name below */
  var EQ = ['P(k) =', '\\lambda^{k}', 'e^{-\\lambda}', '/\\; k!'];
  function formulaScene(S, c) {
    var L = F.look, row = L.eqRow(S, EQ, 960, 600, { size: 150, gap: 60 }), keys = ['p', 'lk', 'e', 'f'];
    row.forEach(function (it, i) { c.part('eq:' + keys[i], function () { it.draw(); }); });
    c.part('tw:lk', function () {
      var cx = row[1].box.cx;
      for (var i = 0; i < 3; i++) { var x = cx - 90 + 90 * i; L.line(S, x, 270, x, 330, { color: 'a1', w: 4 }); drop(S, x, 360, 26); }
    }, { tie: 'eq:lk' });
    c.part('tw:e', function () { slab(S, { x: row[2].box.cx, y: 350, k: 0.36 }, []); }, { tie: 'eq:e' });
    c.part('tw:f', function () {
      var cx = row[3].box.cx, u = c.v('fq', 0), pp = swapPair([cx - 90, 370], [cx + 90, 370], u, 70);
      drop(S, pp[0][0], pp[0][1], 26); drop(S, pp[1][0], pp[1][1], 26);
    }, { tie: 'eq:f' });
    c.part('tm:lk', function () { L.term(S, 'rate', row[1].box.cx, 800); }, { tie: 'eq:lk' });
    c.part('tm:f', function () { L.term(S, 'factorial', row[3].box.cx, 800); }, { tie: 'eq:f' });
  }

  var AX6 = { x: 260, y: 190, w: 1100, h: 640 }, K6 = 12;
  function heavyScene(S, c) {
    var L = F.look, lam = c.v('lam', LAM);
    var ax = L.axes(S, AX6, { x: { dom: [-0.5, K6 + 0.5], ticks: [0, 3, 6, 9, 12], label: 'drops in a second' }, y: { dom: [0, 0.25], ticks: [0, 0.1, 0.2] }, measure: true });
    var BW = (ax.sx(1) - ax.sx(0)) * 0.7;
    c.part('axes', function () { L.axes(S, AX6, { x: { dom: [-0.5, K6 + 0.5], ticks: [0, 3, 6, 9, 12], label: 'drops in a second' }, y: { dom: [0, 0.25], ticks: [0, 0.1, 0.2] } }); });
    c.part('bars', function () {
      for (var k = 0; k <= K6; k++) { var top = ax.sy(pois(k, lam)); L.block(S, ax.sx(k) - BW / 2, top, BW, ax.sy(0) - top, { color: 'a2', tone: 0.85, seed: 'h' + k }); }
    });
    c.part('lam', function () { L.eq(S, '\\lambda = ' + fmt(lam, 0), 1600, 300, { size: 120 }); });
    c.part('dry', function () {
      var b = L.eq(S, 'P(0) = ' + fmt(E6, 3), 700, 290, { size: 90 });
      L.arrow(S, b.x + 40, b.b + 14, ax.sx(0) + 4, ax.sy(0) - 30, { color: 'a1', bend: 0.15 });
    });
  }

  var GP = { x: 960, y: 760, k: 1.0 }, GX = 980, GY = 196;
  function gutterScene(S, c) {
    var L = F.look, T = c.now + 0.5;
    c.part('gutter', function () {
      var lip = [[540, 120], [1380, 120], [1380, 188], [540, 188]];
      L.path(S, [[540, 120], [580, 96], [1340, 96], [1380, 120]], { fill: { color: 'a1', tone: 0.35 }, stroke: false });  /* the water in the trough */
      L.path(S, lip, { fill: 'a2', stroke: false, wobble: 0 });
      L.texture(S, lip, 'hatch', { color: 'paper', angle: 90, gap: 280, w: 4, seed: 9 });     /* seams between gutter lengths */
      L.shine(S, lip, { kind: 'rim' });
      L.path(S, [[540, 120], [1380, 120]], { color: 'paper', w: 4, wobble: 0, cap: 'butt' });
      /* the bead on the lip: swells between clumps, lets go at each */
      var last = -1, next = 1e9;
      GUT.forEach(function (d) { if (d.j === 0) { if (d.c - 0.55 <= T && d.c - 0.55 > last) last = d.c - 0.55; if (d.c - 0.55 > T && d.c - 0.55 < next) next = d.c - 0.55; } });
      var f = last < 0 ? 0.5 : Math.max(0, Math.min(1, (T - last) / Math.max(0.2, next - last)));
      var r = 8 + 20 * f;
      L.path(S, G.ellipse(GX, GY + r * 0.9, r * 0.9, r * 1.05, 20), { fill: 'a1', stroke: false });
    });
    c.part('stone', function () { slab(S, GP, wetAt(GUT, T)); });
    c.part('tied', function () {                              /* a brace binding each falling clump: they travel as one */
      CLT.forEach(function (t0) {
        for (var r3 = 0; r3 < 12; r3++) {
          var c0 = t0 + 6 * r3, ys = [];
          GUT.forEach(function (d) {
            if (d.c !== c0) return; var dt = d.t - T, fall = 0.55;
            if (dt > 0 && dt < fall) { var p = spot(GP, d.u, d.v), e = 1 - dt / fall; ys.push([GX + (p[0] - GX) * e, GY + 30 + (p[1] - GY - 30) * e * e]); }
          });
          if (ys.length > 1) L.path(S, ys.map(function (q) { return [q[0] - 34, q[1]]; }), { color: 'a2', w: 4 });
        }
      });
    });
    c.part('clumps', function () {
      GUT.forEach(function (d) {
        var dt = d.t - T, p = spot(GP, d.u, d.v), fall = 0.55;
        if (dt > 0 && dt < fall) {
          var e = 1 - dt / fall, x = GX + (p[0] - GX) * e, y = GY + 30 + (p[1] - GY - 30) * e * e;   /* lets go from rest: speeds up */
          L.line(S, x, Math.max(GY + 30, y - 80 * e), x, y - 12, { color: 'a1', w: 3 });
          drop(S, x, y, 11);
        }
      });
      rainAt(S, c, GP, T, GUT.map(function (d) { return { t: d.t, u: d.u, v: d.v }; }), { fall: 1e-6 });
    });
  }

  var AXG = { x: 260, y: 190, w: 1100, h: 640 }, KG = 12;
  function gbarsScene(S, c) {
    var L = F.look;
    var opts = { x: { dom: [-0.5, KG + 0.5], ticks: [0, 3, 6, 9, 12], label: 'drops in a second' }, y: { dom: [0, 0.4], ticks: [0, 0.2, 0.4] } };
    var ax = L.axes(S, AXG, Object.assign({ measure: true }, opts)), BW = (ax.sx(1) - ax.sx(0)) * 0.7;
    c.part('axes', function () { L.axes(S, AXG, opts); });
    c.part('clump', function (q) {
      for (var j = 0; j * CLUMP <= KG; j++) {
        var k = j * CLUMP, top = ax.sy(pois(j, CRATE) * Fable.filmEase(q));
        L.block(S, ax.sx(k) - BW / 2, top, BW, ax.sy(0) - top, { color: 'a2', tone: 0.85, seed: 'g' + k });
      }
    }, { dur: 1.2 });
    c.part('ghost', function () {
      for (var k = 0; k <= KG; k++) {
        var top = ax.sy(pois(k, LAM)), x0 = ax.sx(k) - BW / 2, x1 = x0 + BW, b = ax.sy(0);
        if (b - top < 6) continue;
        L.line(S, x0, b, x0, top, { color: 'a2', w: 'guide' }); L.line(S, x0, top, x1, top, { color: 'a2', w: 'guide' }); L.line(S, x1, top, x1, b, { color: 'a2', w: 'guide' });
      }
    });
    c.part('mean', function () { L.eq(S, '\\text{mean} = ' + fmt(CLUMP * CRATE, 0), 1600, 300, { size: 100 }); });
  }

  var HP = { x: 600, y: 560, k: 1.05 }, AXH = { x: 1180, y: 300, w: 560, h: 460 };
  function homeScene(S, c) {
    var L = F.look, T = c.now + 1.1;
    c.part('stone', function () { slab(S, HP, wetAt(RAIN, T)); });
    c.part('rain', function () { rainAt(S, c, HP, T, RAIN, { top: 20 }); });
    c.part('shape', function () {
      var bw = AXH.w / 9 * 0.7, base = AXH.y + AXH.h;
      L.line(S, AXH.x - 10, base, AXH.x + AXH.w + 10, base, { color: 'a2', w: 'thin' });
      for (var k = 0; k <= KMAX; k++) { var h = pois(k, LAM) / 0.25 * AXH.h, x = AXH.x + (k + 0.5) / 9 * AXH.w; L.block(S, x - bw / 2, base - h, bw, h, { color: 'a2', tone: 0.85, seed: 'hm' + k }); }
      L.eq(S, '\\lambda = ' + LAM, AXH.x + AXH.w / 2, base + 110, { size: 90 });
    });
  }

  F.film({ id: 'poisson', name: 'Drops per second: the Poisson distribution', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How many raindrops hit one stone in a second?', draw: title },

    { id: 'stone', scene: 'stone', draw: stoneScene, beats: [
      { say: 'Rain is falling on one paving stone.', show: 'stone', focus: 'stone', cam: 'wide' },
      { say: 'Each drop hits, throws a crown, and leaves a wet spot.', show: 'rain', focus: ['stone', 'rain'], cam: { on: [720, 500], z: 1.5 } },
      { say: 'Over a long time, ' + words(fmt(LAM, 0)) + ' drops land each second.', show: 'rate', focus: 'rate', cam: 'wide' } ] },
    { id: 'guess', scene: 'stone', draw: stoneScene, say: 'So does every second bring exactly ' + words(fmt(LAM, 0)) + '?', focus: ['stone', 'rain'], pause: 0.6 },

    { id: 'watch', scene: 'count', draw: countScene, beats: [
      { say: 'Lay ' + words(fmt(SECS, 0)) + ' seconds out along a strip.', show: ['stone', 'tape'], focus: ['stone', 'tape'], cam: 'wide' },
      { say: 'Now count every drop that lands in each.', show: ['rain', 'counts'], focus: ['rain', 'tape'],
        set: { rt: { to: SECS, over: 6.6, as: 'linear' } }, pause: 4.4 } ] },
    { id: 'tally', scene: 'count', draw: countScene, beats: [
      { say: COUNTS.map(function (n) { return words(fmt(n, 0)); }).join(', ') + '.', hide: ['stone', 'rain'], focus: 'counts', cam: { on: 'counts', fit: 0.8 } },
      { say: 'They average ' + words(fmt(MEAN, 0)) + ', yet only ' + words(fmt(N_THREE, 0)) + ' second holds exactly ' + words(fmt(LAM, 0)) + '.', show: 'three', focus: ['three', 'counts'] },
      { say: 'So how likely is each count?', show: 'stone', focus: ['stone', 'counts'], cam: 'wide', pause: 0.5 } ] },

    { id: 'own', scene: 'fall', draw: fallScene, beats: [
      { say: 'Follow the drops down through the air.', show: ['stone', 'rain'], focus: 'rain', cam: 'wide' },
      { say: 'Each one leaves the cloud at its own moment,', show: 'own', focus: ['rain', 'own'] },
      { say: 'and lands without waiting for any other drop.', focus: ['rain', 'stone'], cam: { on: [960, 640], z: 1.4 } },
      { say: 'The books call such drops independent.', show: 'term', focus: ['term', 'rain'], cam: 'wide', pause: 0.4 } ] },

    { id: 'onesec', scene: 'slice', draw: sliceScene, beats: [
      { say: 'Take the first second and stretch it out.', show: ['tile', 'tape'], focus: 'tape', cam: 'wide' },
      { say: words(fmt(COUNTS[0], 0)) + ' drops landed somewhere inside it.', focus: ['tape', 'tile'] } ] },
    { id: 'cut10', scene: 'slice', draw: sliceScene, beats: [
      { say: 'Cut it into ' + words(fmt(SLICES[0], 0)) + ' thin slices.', show: 'cuts', set: { n: { to: SLICES[0], as: 'step' } }, focus: ['cuts', 'tape'] },
      { say: 'Most slices stay dry, but one caught two drops.', show: 'two', focus: ['two', 'cuts'], cam: { on: [560, 560], z: 1.4 } } ] },
    { id: 'cut100', scene: 'slice', draw: sliceScene, beats: [
      { say: 'Cut thinner: ' + words(fmt(SLICES[1], 0)) + ' slices.', hide: 'two', set: { n: { to: SLICES[1], as: 'step' } }, focus: ['cuts', 'tape'], cam: 'wide' },
      { say: 'Now a slice holds one drop or none.', show: 'lens', focus: 'lens' },
      { say: 'Its chance of a drop is ' + words(fmt(LAM, 0)) + ' in ' + words(fmt(SLICES[1], 0)) + '.', show: 'chance', focus: ['chance', 'lens'] } ] },
    { id: 'rate', scene: 'slice', draw: sliceScene, beats: [
      { say: words(fmt(LAM, 0)) + ' a second, shared out over the slices.', hide: 'lens', focus: ['chance', 'cuts'] },
      { say: 'The books call that number the rate, lambda.', show: 'lam', focus: ['lam', 'chance'], pause: 0.4 } ] },

    { id: 'dry', scene: 'dry', draw: dryScene, beats: [
      { say: 'How often does a second stay completely dry?', show: ['tile', 'tape'], focus: ['tile', 'tape'], cam: 'wide' },
      { say: 'Each slice must miss its drop.', show: 'each', focus: 'each' },
      { say: 'All ' + words(fmt(SLICES[1], 0)) + ' slices must miss, one after another.', show: 'miss', set: { sw: { to: 1, over: 2.6, as: 'linear' } }, focus: ['miss', 'tape'] },
      { say: 'Multiply the misses: about ' + words(fmt(DRYN[1], 3)) + '.', show: 'all', focus: 'all', pause: 0.4 } ] },
    { id: 'limit', scene: 'limit', draw: limitScene, beats: [
      { say: words(fmt(SLICES[0], 0)) + ' slices give ' + words(fmt(DRYN[0], 3)) + '.', show: 'row:' + SLICES[0], focus: 'row:' + SLICES[0] },
      { say: words(fmt(SLICES[1], 0)) + ' give ' + words(fmt(DRYN[1], 3)) + '.', show: 'row:' + SLICES[1], focus: 'row:' + SLICES[1] },
      { say: 'Thinner still, it settles at ' + words(fmt(DRYN[2], 3)) + '.', show: 'row:' + SLICES[2], focus: 'row:' + SLICES[2] },
      { say: 'That limit is e to the minus ' + words(fmt(LAM, 0)) + ',', show: 'e', focus: 'e' },
      { say: 'or e to the minus lambda.', show: 'sym', focus: ['e', 'sym'], cam: 'wide', pause: 0.5 } ] },

    { id: 'p0', scene: 'bars', draw: barsScene, beats: [
      { say: 'Stand that chance of no drops up as a bar.', show: ['axes', 'bar:0'], focus: 'bar:0', cam: 'wide' } ] },
    { id: 'p1', scene: 'bars', draw: barsScene, beats: [
      { say: 'For one drop, just one slice must catch it.', focus: 'bar:0' },
      { say: 'That slice can be any of the ' + words(fmt(SLICES[1], 0)) + ',', focus: 'bar:0' },
      { say: 'so one drop is ' + words(fmt(LAM, 0)) + ' times as likely as none.', show: ['bar:1', 'v:1'], focus: ['bar:1', 'v:1'], pause: 0.3 } ] },
    { id: 'p2', scene: 'bars', draw: barsScene, beats: [
      { say: 'A second drop brings another factor of ' + words(fmt(LAM, 0)) + '.', hide: 'v:1', focus: 'bar:1' },
      { say: 'But two drops that swap places leave the same picture,', show: 'swap', set: { sq: { to: 1, over: 1.4 } }, focus: 'swap' },
      { say: 'so we halve it: ' + words(fmt(LAM, 0)) + ' over two times the last bar.', show: ['bar:2', 'v:2'], hide: 'swap', focus: ['bar:2', 'v:2'], pause: 0.3 } ] },
    { id: 'pk', scene: 'bars', draw: barsScene, beats: [
      { say: 'Each new drop multiplies by ' + words(fmt(LAM, 0)) + ' over its count.', hide: 'v:2', show: 'bar:3', focus: 'bar:3' },
      { say: words(fmt(LAM, 0)) + ' over ' + words(fmt(LAM, 0)) + ' is one, so three ties with two.', focus: ['bar:2', 'bar:3'] },
      { say: 'Past that, every step shrinks the bar.', show: 'rest', set: { m: { to: KMAX, over: 3.2, as: 'linear' } }, focus: 'rest', cam: 'wide' },
      { say: 'The books call this the Poisson distribution.', show: 'term', focus: ['bar', 'rest'], pause: 0.5 } ] },
    { id: 'check', scene: 'bars', draw: barsScene, beats: [
      { say: 'Now let it rain for ' + words(fmt(SIMN, 0)) + ' simulated seconds.', hide: 'term', show: 'sim', focus: 'sim' },
      { say: 'The tallies land right on the bars.', focus: ['sim', 'bar'], pause: 0.5 } ] },

    { id: 'formula', scene: 'formula', draw: formulaScene, beats: [
      { say: 'Here is the whole recipe in one line.', show: 'eq', focus: 'eq', cam: 'wide' },
      { say: 'Lambda to the k: each drop arrives at the rate.', show: ['tw:lk', 'tm:lk'], focus: 'eq:lk' },
      { say: 'E to the minus lambda: every other slice stays dry.', show: 'tw:e', focus: 'eq:e' },
      { say: 'Divide by k factorial: swapped drops count once.', show: ['tw:f', 'tm:f'], set: { fq: { to: 1, over: 1.4 } }, focus: 'eq:f', pause: 0.4 } ] },

    { id: 'heavy', scene: 'heavy', draw: heavyScene, beats: [
      { say: 'Here are the bars again at ' + words(fmt(LAM, 0)) + ' a second.', show: ['axes', 'bars'], focus: 'bars', cam: 'wide' },
      { say: 'Double the rain: the hump slides right and spreads.', show: 'lam', set: { lam: { to: 2 * LAM, over: 2.6, after: 0.3 } }, focus: ['bars', 'lam'] },
      { say: 'A dry second drops to ' + words(fmt(E6, 3)) + '.', show: 'dry', focus: 'dry', pause: 0.4 } ] },

    { id: 'gutter', scene: 'gutter', draw: gutterScene, beats: [
      { say: 'Now put the stone under a leaky gutter.', show: ['gutter', 'stone'], focus: ['gutter', 'stone'], cam: 'wide' },
      { say: 'Water beads on the lip, then lets go in threes.', show: 'clumps', focus: ['gutter', 'clumps'], cam: { on: [GX, 300], z: 1.6 } },
      { say: 'One drop now drags two more along,', show: 'tied', focus: ['clumps', 'tied'], cam: 'wide' },
      { say: 'so the drops are no longer independent.', focus: ['clumps', 'stone'], pause: 0.4 } ] },
    { id: 'gbars', scene: 'gbars', draw: gbarsScene, beats: [
      { say: 'Seconds now hold zero, three, six or nine drops.', show: ['axes', 'clump'], focus: 'clump', cam: 'wide' },
      { say: 'The average is still ' + words(fmt(CLUMP * CRATE, 0)) + ', yet one or two never happen.', show: 'mean', focus: ['clump', 'mean'] },
      { say: 'The Poisson bars no longer fit.', show: 'ghost', focus: ['ghost', 'clump'], pause: 0.5 } ] },

    { id: 'home', scene: 'home', draw: homeScene, beats: [
      { say: 'Many thin slices, each a rare, independent chance,', show: ['stone', 'rain'], focus: ['stone', 'rain'], cam: { on: [600, 520], z: 1.3 } },
      { say: 'add up to one shape, set by the rate alone.', show: 'shape', focus: 'shape', cam: 'wide', pause: 0.8 } ] },
    { id: 'end', card: true, say: 'One rate, one shape: the Poisson distribution.', draw: ending }
  ] });
})();
