/*
question:  How can a ball find the bottom of a valley it cannot see?
wrong:     "Always take the same size step downhill." On the valley the fixed step jumps past the bottom,
           back and past again, and never settles (2.5 <-> 3.5 forever).
toy:       the valley f(x) = (x - 3)^2, ball starts at x = 0 (height 9). Slope f'(x) = 2(x - 3): -6 at the start.
           Step = a quarter of the slope, against it: 0 -> 1.5 -> 2.25 -> 2.625 -> 2.8125.
           The distance left halves: 3, 1.5, 0.75, 0.375 (because slope = 2 x distance, and 1/4 x 2 = 1/2).
           Formula check: 1.5 = 0 - 0.25 x (-6).
           Second case: two directions, f = x^2 + 4y^2 seen from above as rings, start (-3.6, 1.2), rate 0.2: zigzags in.
picture:   a pink ball hopping down a violet valley, each hop shorter than the last.
terms:     loss (the height of the ground), gradient f'(x) / nabla f (the slope), learning rate eta (the fraction),
           minimum (the floor), local minimum (a shallow dip that is not the deepest).
breaks:    (1) learning rate 1.1 on the same valley: each leap is longer, the ball is thrown out.
           (2) a bumpy hill: the ball settles in the nearest dip, a local minimum, and never finds the deeper one.
remember:  Feel the slope, and step against it, a little at a time.
*/
(function () {
  var F = Fable, K = F.kit, G = F.geo, fmt = K.fmt, words = K.words;

  // ---------- the toy, computed ----------
  var B = 3;                                             // the bottom of the valley
  function f(x) { return (x - B) * (x - B); }
  function df(x) { return 2 * (x - B); }
  var X0 = 0, ETA = 0.25;
  var PATH = K.sim(X0, function (x) { return x - ETA * df(x); }, 5);        // 0, 1.5, 2.25, 2.625, 2.8125, 2.90625
  var F0 = f(X0), SL0 = df(X0), STEP0 = -ETA * SL0;                           // 9, -6, 1.5
  var SL1 = df(PATH[1]), STEP1 = -ETA * SL1;                                  // -3, 0.75
  var GAPS = PATH.slice(0, 4).map(function (x) { return B - x; });            // 3, 1.5, 0.75, 0.375
  var FIXED = [0.5, 1.5, 2.5, 3.5, 2.5, 3.5, 2.5];                            // the wrong guess: steps of one
  var BIG = 1.1;
  var PATHBIG = K.sim(X0, function (x) { return x - BIG * df(x); }, 3);      // 0, 6.6, -1.32, 8.184
  var FBIG1 = f(PATHBIG[1]);

  // two directions: f = x^2 + 4 y^2
  var ETA2 = 0.2;
  var PATH2 = K.sim([-3.6, 1.2], function (p) { return [p[0] - ETA2 * 2 * p[0], p[1] - ETA2 * 8 * p[1]]; }, 7);

  // a bumpy hill
  function g(x) { return 0.2 * (x - 0.7) * (x - 0.7) * (x - 5.5) * (x - 5.5) - 1.5 * x + 10; }
  function dg(x) { return (g(x + 1e-4) - g(x - 1e-4)) / 2e-4; }
  var PATHB = K.sim(-0.3, function (x) { return x - 0.04 * dg(x); }, 10);
  var DEEP = (function () { var bx = 4, by = 1e9; for (var x = 4; x < 7; x += 0.001) { if (g(x) < by) { by = g(x); bx = x; } } return bx; })();

  // ---------- stage maps ----------
  var KX = 150, KY = 30;
  function sx(x) { return 210 + (x + 2) * KX; }           // x -2..8 -> 210..1710
  function sy(y) { return 900 - y * KY; }                 // y 0..25 -> 900..150
  function bxs(x) { return 160 + (x + 0.6) * 205; }       // bumpy hill map
  function bys(y) { return 920 - y * 34; }
  var R = 42;

  function valley(fn, mx, my) { return { f: fn, mx: mx, my: my }; }
  var V = valley(f, sx, sy), VB = valley(g, bxs, bys);

  function contact(v, x) { return [v.mx(x), v.my(v.f(x))]; }
  function screenSlope(v, x) {                            // dY/dX on screen
    var e = 1e-3; return (v.my(v.f(x + e)) - v.my(v.f(x - e))) / (v.mx(x + e) - v.mx(x - e));
  }
  function rest(v, x, r) {                                // ball centre resting on the ground at x
    var p = contact(v, x), s = screenSlope(v, x), n = Math.sqrt(1 + s * s);
    return [p[0] + s / n * r, p[1] - 1 / n * r];
  }
  function ground(S, v, a, b, opt) {
    var L = F.look, pts = G.fn(v.f, a, b, 90).map(function (p) { return [v.mx(p[0]), v.my(p[1])]; });
    var poly = pts.concat([[pts[pts.length - 1][0], 1080], [pts[0][0], 1080]]);
    L.poly(S, poly, { color: 'a2', tone: opt.tone, seed: opt.seed || 'ground' });
    L.path(S, pts, { color: 'a2', w: 'data' });
  }
  function ballAt(S, x, y, r, h) {                         // a ball, squashed along its flight when h is given
    var L = F.look, q = h ? h.squash : 0, ang = h ? h.ang : 0;
    if (Math.abs(q) < 0.01) { L.disc(S, x, y, r, { color: 'a1' }); return; }
    L.path(S, G.turn(G.ellipse(x, y, r * (1 + q), r * (1 - q)), x, y, ang), { fill: 'a1', w: 0, closed: true, seed: 'ball' });
  }
  function hopH(a, b) { return Math.min(50 + 0.35 * Math.abs(b[0] - a[0]), 220); }
  function walk(P, v) {                                   // P: ball centres; v: 0..n hops done
    var n = P.length - 1, i = Math.max(0, Math.min(n - 1, Math.floor(v))), u = Math.max(0, Math.min(1, v - i));
    var h = K.hop(P[i], P[i + 1], u, hopH(P[i], P[i + 1]));
    return { i: i, u: u, at: u >= 1 ? i + 1 : i, h: h };
  }
  function trail(S, P, v) {                               // the hops already made, as faint arcs
    var L = F.look, w = walk(P, v);
    c_dim(S, function () {
      for (var k = 0; k <= w.i; k++) {
        var top = k < w.i ? 1 : w.u, pts = [];
        if (top <= 0) continue;
        for (var s = 0; s <= 24; s++) { var hh = K.hop(P[k], P[k + 1], top * s / 24, hopH(P[k], P[k + 1])); pts.push([hh.x, hh.y]); }
        L.path(S, pts, { color: 'a1', w: 5 });
      }
    });
    return w;
  }
  function exact(v) { for (var d = 0; d < 6; d++) { if (Math.abs(Math.round(v * Math.pow(10, d)) - v * Math.pow(10, d)) < 1e-9) return fmt(v, d); } return fmt(v, 6); }
  var c_dim = function (S, fn) { fn(); };                 // replaced per frame with c.dim
  function walker(S, c, P, v) {
    c_dim = function (S2, fn) { c.dim(0.45, fn); };
    var w = trail(S, P, v);
    ballAt(S, w.h.x, w.h.y, R, w.h);
    return w;
  }
  function tangent(S, v, x, len) {                        // the tilt under the ball
    var c0 = contact(v, x), s = screenSlope(v, x), n = Math.sqrt(1 + s * s), dx = len / n, dy = s * len / n;
    var p = [c0[0] + s / n * 16, c0[1] - 16 / n];          // lifted just off the ground, so it reads on the paper
    F.look.line(S, p[0] - dx, p[1] - dy, p[0] + dx, p[1] + dy, { color: 'a1', w: 10 });
  }
  function centres(v, xs) { return xs.map(function (x) { return rest(v, x, R); }); }
  var PC = centres(V, PATH), PF = centres(V, FIXED), PBIG = centres(V, PATHBIG), PB = centres(VB, PATHB);

  // ---------- scenes ----------
  function fog(S, c) {
    var L = F.look, win = c.v('win', 0.55);
    c.dim(0.14, function () { ground(S, V, -2, 8, { tone: 1 }); });
    var a0 = Math.max(-2, X0 - win), a1 = Math.min(8, X0 + win), depth = 90 + Math.min(1, (win - 0.55) / 3) * 1000;
    var top = G.fn(V.f, a0, a1, 60).map(function (p) { return [sx(p[0]), sy(p[1])]; });
    var bot = top.slice().reverse().map(function (p) { return [p[0], Math.min(1080, p[1] + depth)]; });
    L.poly(S, top.concat(bot), { color: 'a2', seed: 'ground' });
    L.path(S, top, { color: 'a2', w: 'data' });
    var p = rest(V, X0, R), q0 = contact(V, X0);
    c.part('feel', function (q) {
      var s = screenSlope(V, X0), n = Math.sqrt(1 + s * s), len = 200 * q;
      L.arrow(S, q0[0] + 50 / n, q0[1] + 50 * s / n - 70, q0[0] + (50 + len) / n, q0[1] + (50 + len) * s / n - 70, { color: 'a1', w: 10 });
    }, { dur: 0.8 });
    c.part('loss', function (q) {                          // the height, measured in the open air above the floor
      var top = q0[1], bot = sy(0), xb = sx(B), y = bot - (bot - top) * F.filmEase(q);
      L.line(S, q0[0] + R, top, q0[0] + R + (xb + 60 - q0[0] - R) * Math.min(1, q * 2), top, { color: 'ink', w: 'guide' });
      L.block(S, xb - 26, y, 52, bot - y, { color: 'a1', seed: 'lossbar' });
    }, { dur: 1.1 });
    c.part('lossnum', function (q) { L.num(S, fmt(F0 * q, 0), sx(B) + 200, 560, { size: 240 }); }, { dur: 0.8 });
    c.part('lossterm', function () { L.term(S, 'loss', sx(B) + 200, 360); });
    c.part('ball', function (q) { ballAt(S, p[0], p[1] - 300 * (1 - F.filmEase(q)), R); }, { dur: 0.7 });
  }

  function wrong(S, c) {
    var L = F.look, v = c.v('h', 0);
    ground(S, V, -2, 8, { tone: 1 });
    c.part('fixed', function () {
      var w = walk(PF, v), a = contact(V, FIXED[w.at]), nx = FIXED[w.at] + (FIXED[w.at + 1] !== undefined ? FIXED[w.at + 1] - FIXED[w.at] : 1);
      var b = contact(V, nx), y = Math.min(a[1], b[1]) - 150;
      L.dim(S, Math.min(a[0], b[0]), y, Math.max(a[0], b[0]), y, fmt(1, 0), { side: 1, size: 60 });
    });
    c.part('stuck', function () { L.label(S, 'never settles', 960, 300, { size: 64 }); });
    c.part('ball', function () { walker(S, c, PF, v); });
  }

  function slope(S, c) {
    var L = F.look, bx = c.v('bx', X0);
    ground(S, V, -2, 8, { tone: 1 });
    c.part('tri', function (q) {
      var a = [sx(X0), sy(F0)], b = [sx(X0 + 1), sy(F0)], d = [sx(X0 + 1), sy(F0 + SL0)];
      L.poly(S, [a, b, [b[0], b[1] + (d[1] - b[1]) * q]], { color: 'a1', tone: 0.55, seed: 'tri' });
      L.dim(S, a[0], a[1], b[0], b[1], fmt(1, 0), { side: 1, size: 60 });
      if (q > 0.6) L.dim(S, b[0], b[1], d[0], d[1], fmt(-SL0, 0), { side: 1, size: 60, off: 50 });
    }, { dur: 0.9 });
    c.part('tan', function (q) { tangent(S, V, bx, 230 * q); }, { dur: 0.7 });
    c.part('snum', function () { L.num(S, fmt(Math.round(df(bx)), 0), 1180, 440, { size: 260 }); });
    c.part('sterm', function () { L.term(S, 'gradient', 1180, 230); });
    c.part('ball', function () { var p = rest(V, bx, R); ballAt(S, p[0], p[1], R); });
  }

  function rule(S, c) {
    var L = F.look, v = c.v('it', 0);
    ground(S, V, -2, 8, { tone: 1 });
    var w = walk(PC, v), at = w.at, x = PATH[at];
    c.part('tan', function (q) {
      tangent(S, V, x, 230 * q);
      L.label(S, 'slope ' + fmt(df(x), 0), 960, 190, { size: 60, caps: false });
    }, { dur: 0.7 });
    c.part('arrow', function (q) {
      if (at >= 3) return;                                 // label only the steps the voice speaks of
      var a = contact(V, PATH[at]), b = contact(V, PATH[at + 1]), y = Math.min(a[1], b[1]) - 130;
      var x2 = a[0] + (b[0] - a[0]) * F.filmEase(q);
      L.dim(S, a[0], y, x2, y, exact(PATH[at + 1] - PATH[at]), { side: 1, size: 60 });
    }, { dur: 0.8 });
    c.part('lr', function () { L.term(S, 'learning rate', 960, 260); });
    c.part('min', function () { L.term(S, 'minimum', 960, 690); });
    c.part('ball', function () { walker(S, c, PC, v); });
  }

  var GU = 360, GX = 470, GY = [250, 430, 610, 790], GH = 110;
  function gaps(S, c) {
    var L = F.look;
    c.part('ghost', function (q) {
      for (var k = 1; k < GAPS.length; k++) L.block(S, GX, GY[k], GAPS[k - 1] * GU * q, GH, { color: 'a2', tone: 0.3, seed: 'gh' + k });
    }, { dur: 0.8 });
    GAPS.forEach(function (gp, k) {
      c.part('gap:' + k, function (q) {
        var len = gp * GU * F.filmEase(q);
        L.block(S, GX, GY[k], len, GH, { color: 'a2', seed: 'gp' + k });
        L.label(S, gapText(k), GX - 40, GY[k] + GH / 2, { size: 72, anchor: 'end', caps: false });
      }, { wipe: 'right', dur: 0.7 });
    });
    c.part('why', function () { L.eq(S, '\\tfrac{1}{4} \\times 2 = \\tfrac{1}{2}', 1380, 700, { size: 130 }); });
  }
  function gapText(k) { return exact(GAPS[k]); }

  var EQ = ['x_{\\text{new}}', '=', 'x', '-', '\\eta', "f'(x)"];
  var GROUP = ['xn', null, 'x', 'minus', 'eta', 'grad'];
  function formula(S, c) {
    var L = F.look, row = L.eqRow(S, EQ, 960, 560, { size: 140, gap: 90 });
    row.forEach(function (t, k) {
      if (!GROUP[k]) { t.draw(); return; }
      var gname = GROUP[k], cx = t.box.cx, py = 330, ty = (gname === 'grad' || gname === 'minus') ? 880 : 770;
      c.part(gname + ':sym', function () { t.draw(); });
      c.part(gname + ':pic', function (q) { pic(S, gname, cx, py, q); }, { dur: 0.7 });
      c.part(gname + ':tw', function () {
        if (gname === 'grad') L.term(S, 'gradient', cx, ty);
        else if (gname === 'eta') L.term(S, 'learning rate', cx, ty);
        else L.tag(S, { xn: 'next', x: 'now', minus: 'downhill' }[gname], cx, ty);
      });
    });
  }
  function pic(S, name, cx, cy, q) {
    var L = F.look, k = F.filmEase(q);
    var arc = G.fn(function (x) { return 0.35 * x * x; }, -1.6, 1.6, 30).map(function (p) { return [cx + p[0] * 85, cy + 50 - p[1] * 85]; });
    if (name === 'x' || name === 'xn') {
      L.path(S, arc, { color: 'a2', w: 6 });
      var xx = name === 'x' ? -1.3 : -0.4, p = [cx + xx * 85, cy + 50 - 0.35 * xx * xx * 85 - 24];
      if (name === 'xn') { L.disc(S, cx - 1.3 * 85, cy + 50 - 0.35 * 1.69 * 85 - 24, 22, { color: 'a1', tone: 0.35 }); L.arrow(S, cx - 1.3 * 85, cy - 70, cx - 1.3 * 85 + 75 * k, cy - 70, { color: 'a1', w: 7 }); }
      L.disc(S, p[0], p[1], 22, { color: 'a1' });
    } else if (name === 'grad') {
      L.path(S, arc, { color: 'a2', w: 6 });
      var tx = -1.1, ty = cy + 50 - 0.35 * tx * tx * 85, s = -2 * 0.35 * tx;
      L.line(S, cx + (tx - 0.7) * 85, ty - s * (-0.7) * 85 * k, cx + (tx + 0.7) * 85, ty - s * 0.7 * 85 * k, { color: 'a1', w: 8 });
    } else if (name === 'eta') {
      L.line(S, cx - 120, cy + 20, cx + 120, cy + 20, { color: 'a2', w: 8 });
      L.arrow(S, cx - 120, cy - 30, cx - 120 + 60 * k, cy - 30, { color: 'a1', w: 10 });
    } else if (name === 'minus') {
      L.arrow(S, cx + 60, cy - 60, cx + 60 - 120 * k, cy - 60 + 110 * k, { color: 'a1', w: 10 });
    }
  }

  function texNum(v, d) { return fmt(v, d).replace(/−/g, '-'); }
  var PLUG = texNum(PATH[1], 1) + ' = ' + texNum(X0, 0) + ' - ' + texNum(ETA, 2) + ' \\times (' + texNum(SL0, 0) + ')';
  function plug(S, c) {
    var L = F.look;
    L.eq(S, "x_{\\text{new}} = x - \\eta\\, f'(x)", 960, 330, { size: 110 });
    c.part('num', function () { L.eq(S, PLUG, 960, 640, { size: 130 }); }, { wipe: 'right', dur: 1.2 });
    c.part('res', function (q) { L.block(S, 600, 730, 210 * q, 22, { color: 'a1', seed: 'u' }); }, { dur: 0.6 });
  }

  var BC = [960, 560], BK = 160, LEVELS = [18, 12.5, 8, 4.5, 2, 0.5];
  function b2(p) { return [BC[0] + p[0] * BK, BC[1] - p[1] * BK]; }
  var P2 = PATH2.map(b2);
  function ellipse(cx, cy, rx, ry) { var o = []; for (var k = 0; k < 72; k++) { var a = k / 72 * Math.PI * 2; o.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return o; }
  function bowl(S, c) {
    var L = F.look, v = c.v('it2', 0);
    c.part('rings', function (q) {
      LEVELS.forEach(function (lv, k) {
        var s = Math.sqrt(lv) * BK * (0.6 + 0.4 * F.filmEase(Math.min(1, q * 1.4 - k * 0.08)));
        L.poly(S, ellipse(BC[0], BC[1], s, s / 2), { color: 'a2', tone: 0.18 + k * 0.15, seed: 'ring' + k });
      });
    }, { dur: 1.2 });
    c.part('grad', function (q) {
      var p = P2[0], d = PATH2[0], gx = 2 * d[0], gy = -8 * d[1], n = Math.sqrt(gx * gx + gy * gy), len = 210 * F.filmEase(q);
      L.arrow(S, p[0], p[1], p[0] + gx / n * len, p[1] + gy / n * len, { color: 'a1', w: 10 });
      if (q > 0.7) L.label(S, '∇f', p[0] + gx / n * 250 - 40, p[1] + gy / n * 250 - 40, { size: 72, caps: false });
    }, { dur: 0.8 });
    c.part('ball', function () {
      var n = P2.length - 1, i = Math.max(0, Math.min(n - 1, Math.floor(v))), u = Math.max(0, Math.min(1, v - i)), e = F.filmEase(u);
      c.dim(0.6, function () {
        for (var k = 0; k <= i; k++) {
          var t = k < i ? 1 : e; if (t <= 0) continue;
          L.line(S, P2[k][0], P2[k][1], P2[k][0] + (P2[k + 1][0] - P2[k][0]) * t, P2[k][1] + (P2[k + 1][1] - P2[k][1]) * t, { color: 'a1', w: 6 });
          L.disc(S, P2[k][0], P2[k][1], 9, { color: 'a1' });
        }
      });
      var x = P2[i][0] + (P2[i + 1][0] - P2[i][0]) * e, y = P2[i][1] + (P2[i + 1][1] - P2[i][1]) * e;
      L.disc(S, x, y, 28, { color: 'a1' });
    });
  }

  function big(S, c) {
    var L = F.look, v = c.v('ib', 0);
    ground(S, V, -2, 8, { tone: 1 });
    c.part('lvl', function (q) {
      var y = sy(F0); L.line(S, sx(0), y, sx(0) + (sx(6) - sx(0)) * q, y, { color: 'ink', w: 'guide' });
      if (q > 0.8) L.tag(S, 'start height', 960, y - 60);
    }, { dur: 0.8 });
    c.part('ball', function () { walker(S, c, PBIG, v); });
  }

  function bumps(S, c) {
    var L = F.look, v = c.v('ibb', 0);
    ground(S, VB, -0.6, 7.2, { tone: 1, seed: 'bump' });
    var dp = rest(VB, DEEP, R);
    c.part('deep', function (q) {
      L.disc(S, dp[0], dp[1], R, { color: 'a1', tone: 0.35 });
      if (q > 0.5) L.tag(S, 'deeper', dp[0], dp[1] - 140);
    }, { dur: 0.7 });
    c.part('lterm', function () { L.term(S, 'local minimum', 620, 230); });
    c.part('ball', function () { walker(S, c, PB, v); });
  }

  var card = function (lines) { return function (S) { F.look.card(S, lines); }; };

  F.film({ id: 'descent', name: 'Gradient descent', voice: 'af_heart', seed: 7, shots: [
    { id: 'title', card: true, min: 4, say: 'How can a ball find the bottom of a valley it cannot see?', draw: card(['Find the', 'bottom']) },

    // ---- the concrete case: a ball in fog ----
    { id: 'fog', scene: 'fog', draw: fog, beats: [
      { say: 'Picture a ball on a hillside, in thick fog.', show: 'ball', focus: 'ball', cam: 'wide' } ] },
    { id: 'feel', scene: 'fog', draw: fog, beats: [
      { say: 'It cannot see the bottom, only the ground under it.', focus: 'ball', cam: { on: 'ball', z: 1.6 } },
      { say: 'Here, that ground tilts down to the right.', show: 'feel', focus: 'feel', cam: { on: ['ball', 'feel'], z: 1.8 } } ] },
    { id: 'lift', scene: 'fog', draw: fog, beats: [
      { say: 'Lift the fog, and the whole valley appears.', hide: 'feel', focus: 'ball', cam: 'wide', set: { win: { to: 11, over: 2.2, as: 'in' } } } ] },
    { id: 'loss', scene: 'fog', draw: fog, beats: [
      { say: 'The ground under the ball stands ' + words(fmt(F0, 0)) + ' high.', show: ['loss', 'lossnum'], focus: ['loss', 'lossnum'] },
      { say: 'In machine learning, that height is the error.', focus: 'loss' },
      { say: 'The books call it the loss.', show: 'lossterm', focus: ['loss', 'lossterm'], pause: 0.6 } ] },

    // ---- the wrong guess ----
    { id: 'wrong', scene: 'wrong', draw: wrong, beats: [
      { say: 'A first guess: the same size step downhill, again and again.', show: ['ball', 'fixed'], focus: ['ball', 'fixed'], cam: 'wide', set: { h: { to: 2, over: 2.2, as: 'linear', after: 1.2 } } } ] },
    { id: 'past', scene: 'wrong', draw: wrong, beats: [
      { say: 'But near the bottom, one step jumps right past it.', set: { h: { to: 3, over: 1.2 } }, cam: { on: [sx(B), sy(0) - 170], z: 1.5 } },
      { say: 'So it steps back, and then past again.', set: { h: { to: 6, over: 2.8, as: 'linear' } } },
      { say: 'Every step is the same size, so it never settles.', show: 'stuck', focus: ['ball', 'stuck'], cam: 'wide', pause: 0.6 } ] },

    // ---- the slope ----
    { id: 'tilt', scene: 'slope', draw: slope, beats: [
      { say: 'Go back to what the ball can feel: the tilt.', show: ['ball', 'tan'], focus: ['ball', 'tan'], cam: { on: ['ball', 'tan'], fit: 0.5 } },
      { say: 'One step to the right, the ground drops ' + words(fmt(-SL0, 0)) + '.', show: 'tri', focus: 'tri', cam: { on: 'tri', fit: 0.45 } },
      { say: 'So the slope here is ' + words(fmt(SL0, 0)) + '.', show: 'snum', focus: ['tan', 'snum'], cam: 'wide' },
      { say: 'The books call this slope the gradient.', show: 'sterm', focus: ['snum', 'sterm'], pause: 0.5 } ] },
    { id: 'shrink', scene: 'slope', draw: slope, beats: [
      { say: 'Slide the ball down, and watch the slope shrink.', hide: ['tri', 'sterm'], focus: ['tan', 'snum'], set: { bx: { to: B, over: 2.6 } } },
      { say: 'At the very bottom, the gradient is zero.', focus: 'snum', pause: 0.6 } ] },

    // ---- the rule, by hand ----
    { id: 'rule', scene: 'rule', draw: rule, beats: [
      { say: 'So let the slope decide how far to step.', show: ['ball', 'tan'], focus: 'tan', cam: 'wide' },
      { say: 'Take a quarter of it: ' + words(fmt(STEP0, 1)) + '.', show: 'arrow', focus: 'arrow' },
      { say: 'And step that far downhill, against the slope.', set: { it: { to: 1, over: 1.4 } }, focus: ['ball', 'arrow'] } ] },
    { id: 'second', scene: 'rule', draw: rule, beats: [
      { say: 'Here the slope is gentler: ' + words(fmt(SL1, 0)) + '.', focus: 'tan' },
      { say: 'So the next step is only ' + words(exact(STEP1)) + '.', focus: 'arrow', cam: { on: ['ball', 'arrow'], fit: 0.5 } },
      { say: 'Shorter, because the ground is flatter.', set: { it: { to: 2, over: 1.3 } }, focus: ['ball', 'arrow'] } ] },
    { id: 'repeat', scene: 'rule', draw: rule, beats: [
      { say: 'Repeat, and every step is smaller than the last.', hide: 'tan', focus: ['ball', 'arrow'], cam: { on: [sx(2.75), sy(0) - 150], z: 2 }, set: { it: { to: 5, over: 3, as: 'linear' } } },
      { say: 'The ball eases in, and settles at the bottom.', focus: 'ball', pause: 0.8 } ] },
    { id: 'terms', scene: 'rule', draw: rule, beats: [
      { say: 'That fraction, a quarter, is the learning rate.', hide: 'arrow', show: 'lr', focus: 'lr', cam: 'wide' },
      { say: 'And the floor it settles on is the minimum.', show: 'min', focus: ['ball', 'min'], pause: 0.6 } ] },

    // ---- why it halves ----
    { id: 'gaps', scene: 'gaps', draw: gaps, beats: [
      { say: 'The distance left: ' + words(gapText(0)) + ', then ' + words(gapText(1)) + '.', show: ['gap:0', 'gap:1'], focus: 'gap', cam: 'wide' },
      { say: 'Then ' + words(gapText(2)) + ', then ' + words(gapText(3)) + '.', show: ['gap:2', 'gap:3'] } ] },
    { id: 'half', scene: 'gaps', draw: gaps, beats: [
      { say: 'Each one is half the one before.', show: 'ghost', focus: ['ghost', 'gap'] },
      { say: 'Why? Here the slope is twice the distance left.', show: 'why', focus: 'why' },
      { say: 'And a quarter of twice the distance is half of it.', focus: 'why', pause: 0.4 },
      { say: 'So the distance halves, step after step, toward zero.', focus: 'gap', pause: 0.6 } ] },

    { id: 'rulecard', card: true, min: 4, say: 'The rule: feel the slope, and step against it, a little at a time.', draw: card(['Step', 'against', 'the slope']) },

    // ---- the formula ----
    { id: 'formula', scene: 'formula', draw: formula, beats: [
      { say: 'Written as a formula, x is where the ball stands now.', show: ['xn:sym', 'x:sym', 'minus:sym', 'eta:sym', 'grad:sym', 'x:pic', 'x:tw'], focus: 'x', cam: 'wide', allow: ['manyNew'] },
      { say: 'f prime of x is the slope there: the gradient.', show: ['grad:pic', 'grad:tw'], focus: 'grad' },
      { say: 'Eta is the learning rate, our quarter.', show: ['eta:pic', 'eta:tw'], focus: 'eta' } ] },
    { id: 'formula2', scene: 'formula', draw: formula, beats: [
      { say: 'The minus sends the ball downhill, against the slope.', show: ['minus:pic', 'minus:tw'], focus: 'minus' },
      { say: 'And x new is where the ball lands.', show: ['xn:pic', 'xn:tw'], focus: 'xn', pause: 0.5 } ] },
    { id: 'plug', scene: 'plug', draw: plug, beats: [
      { say: words(fmt(X0, 0)) + ', minus ' + words(fmt(ETA, 2)) + ' times ' + words(fmt(SL0, 0)) + '.', show: 'num', focus: 'num', cam: 'wide' },
      { say: 'That gives ' + words(fmt(PATH[1], 1)) + ', just where the ball landed.', show: 'res', focus: ['num', 'res'], pause: 0.6 } ] },

    // ---- a second case: two directions ----
    { id: 'bowl', scene: 'bowl', draw: bowl, beats: [
      { say: 'In two directions, seen from above, the valley is rings.', show: 'rings', focus: 'rings', cam: 'wide' },
      { say: 'The gradient becomes an arrow uphill, written nabla f.', show: ['ball', 'grad'], focus: ['ball', 'grad'], pause: 0.4 } ] },
    { id: 'roam', scene: 'bowl', draw: bowl, beats: [
      { say: 'Step against the arrow, and repeat.', hide: 'grad', focus: 'ball', set: { it2: { to: 7, over: 4.2, as: 'linear' } } },
      { say: 'It zigzags across the narrow valley, into the middle.', focus: 'ball', cam: { on: [BC[0], BC[1]], z: 1.6 }, pause: 0.6 } ] },

    // ---- where it breaks: too big a rate ----
    { id: 'guess', scene: 'big', draw: big, min: 5, beats: [
      { say: 'Now guess: what if the fraction were bigger than one?', show: 'ball', focus: 'ball', cam: 'wide', pause: 1.2 } ] },
    { id: 'big', scene: 'big', draw: big, beats: [
      { say: 'Take ' + words(fmt(BIG, 1)) + ', and the ball leaps past the bottom.', set: { ib: { to: 1, over: 1.6 } } },
      { say: 'It lands higher than where it started.', show: 'lvl', focus: ['ball', 'lvl'] },
      { say: 'Each leap is longer, until it flies right out.', hide: 'lvl', focus: 'ball', set: { ib: { to: 3, over: 2.6, as: 'in' } }, pause: 0.6 } ] },

    // ---- where it breaks: bumpy ground ----
    { id: 'bumps', scene: 'bumps', draw: bumps, beats: [
      { say: 'It also breaks on bumpy ground.', show: 'ball', focus: 'ball', cam: 'wide' },
      { say: 'The ball rolls into the nearest dip.', set: { ibb: { to: 10, over: 2.6, as: 'out' } } },
      { say: 'The slope there is zero, so it stops.', cam: { on: 'ball', z: 1.6 } } ] },
    { id: 'local', scene: 'bumps', draw: bumps, beats: [
      { say: 'But a deeper valley sits just over the hill.', show: 'deep', focus: 'deep', cam: 'wide' },
      { say: 'The books call the shallow dip a local minimum.', show: 'lterm', focus: ['ball', 'lterm'] },
      { say: 'The ball only ever feels the ground under it.', focus: 'ball', pause: 0.6 } ] },

    { id: 'end', card: true, min: 4, say: 'Feel the slope, step against it, a little at a time: gradient descent.', draw: card(['Gradient', 'descent']) }
  ] });
})();
