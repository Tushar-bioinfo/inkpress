/* descent — "How do you find the bottom of a hill you cannot see?" (Gradient descent).

   who:      a curious beginner
   knows:    school arithmetic, what steepness (slope) means on a curve
   question: how do you reach the bottom of a valley when you can only feel the slope under your feet?
   wrong:    take one fixed step size of 3 every time: from 7 -> 4 -> 1 -> 4 -> 1, bouncing past the bottom forever
   toy:      L(w) = 0.5 * (w - 3)^2 + 1 (bottom at w = 3, loss = 1; slope g(w) = w - 3), starting at w = 7 (loss = 9, slope = 4)
             with learning rate eta = 0.5: 7 -> 5 -> 4 -> 3.5 -> 3.25 -> 3.125 -> 3.0625
   picture:  a pink ball resting on a violet valley curve with a straight tangent plank under its feet
   terms:    loss (L), gradient (nabla L), learning rate (eta), parameter (w), local minimum
   breaks:   (1) eta = 0.1 crawls slowly; (2) eta = 2.5 overshoots and explodes (7 -> -3 -> 12); (3) a shallow dip traps you at slope 0
   remember: step downhill in proportion to the gradient, so steps shrink as you arrive

   moment: valley:  fog rolls over the whole valley, leaving only the small circle of ground beneath the ball lit
   moment: wrong:   a fixed step of 3 leaps cleanly across the bottom and ping-pongs forever between 4 and 1
   moment: slope:   the tangent plank tilts from steep to dead flat as the ball rides to the floor, then zooms onto the plank
   moment: rise:    macro cutaway of the plank shows run 1 / rise 4 shrinking smoothly to 2 then 0 as the ball glides down
   moment: hand:    each hop scales by half the slope (2, 1, 0.5, ...) leaving a shrinking trail into w = 3
   moment: rule:    one clean trough with shrinking downhill arrows capturing the whole rule
   moment: formula: the light walks symbol by symbol with its twin mini picture above and textbook term below
   moment: left:    starting on the left at w = 1 (slope -2), minus flips direction and the ball hops right into 3
   moment: slow:    with eta = 0.1, five tiny shuffles barely dent the slope
   moment: explode: pulled back to show the full bowl, eta = 2.5 launches the ball higher each bounce (7 -> -3 -> 12)
   moment: trap:    on a two-valley hill, eta = 0.5 settles cleanly at slope 0 in a shallow dip while a deeper bowl sits unseen

   Ink grammar:
   - a1 (pink): mover/ball, tangent plank, step hops/arrows, wrong/broken leaps, term highlights
   - a2 (violet): valley curve, axes, settled markers, words/numbers/math
   Pink prints before violet where they overlap. */
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, K = F.kit, Geo = F.geo, E = F.filmEase;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function w0(v) { return words(fmt(v, 0)); }
  function w1(v) { return words(fmt(v, 1)); }

  /* ---------------------------------------------------------------- toy math (computed, never typed) */
  var WSTAR = 3, LMIN = 1, W0 = 7;
  function loss(w) { return 0.5 * (w - WSTAR) * (w - WSTAR) + LMIN; }
  function grad(w) { return w - WSTAR; }

  var WRONG_STEP = 3;
  var SIM_WRONG = K.sim(W0, function (w) {
    var s = grad(w);
    return w - (s > 0 ? WRONG_STEP : -WRONG_STEP);
  }, 4);

  var ETA = 0.5;
  var SIM_GOOD = K.sim(W0, function (w) { return w - ETA * grad(w); }, 6);

  var W_LEFT = 1;
  var SIM_LEFT = K.sim(W_LEFT, function (w) { return w - ETA * grad(w); }, 5);

  var ETA_SLOW = 0.1;
  var SIM_SLOW = K.sim(W0, function (w) { return w - ETA_SLOW * grad(w); }, 5);

  var ETA_FAST = 2.5;
  var SIM_FAST = K.sim(W0, function (w) { return w - ETA_FAST * grad(w); }, 2);

  /* Two-valley curve: global dip near w = 1 (L ~ 1.2), ridge near w = 3.4, shallow local dip near w = 5.3 (L ~ 4.1) */
  var TR = { a1: 5.6, c1: 1.0, s1: 1.0, a2: 2.7, c2: 5.7, s2: 1.25, base: 6.0, k: 0.16, c0: 3.3 };
  function trapL(w) {
    var d0 = w - TR.c0, d1 = w - TR.c1, d2 = w - TR.c2;
    return TR.base + TR.k * d0 * d0
      - TR.a1 * Math.exp(-(d1 * d1) / (2 * TR.s1 * TR.s1))
      - TR.a2 * Math.exp(-(d2 * d2) / (2 * TR.s2 * TR.s2));
  }
  function trapG(w) {
    var d0 = w - TR.c0, d1 = w - TR.c1, d2 = w - TR.c2;
    return 2 * TR.k * d0
      + TR.a1 * (d1 / (TR.s1 * TR.s1)) * Math.exp(-(d1 * d1) / (2 * TR.s1 * TR.s1))
      + TR.a2 * (d2 / (TR.s2 * TR.s2)) * Math.exp(-(d2 * d2) / (2 * TR.s2 * TR.s2));
  }
  var W_TRAP0 = 6.8;
  var SIM_TRAP = K.sim(W_TRAP0, function (w) { return w - ETA * trapG(w); }, 5);
  var TRAP_DEEP = 1.05;

  /* ---------------------------------------------------------------- shared plot geometry */
  var PLOT_BOX = Geo.box(240, 130, 1440, 690);
  var STD_OPT = { x: { dom: [-1.5, 7.5], ticks: [1, 3, 5, 7], label: 'w' }, y: { dom: [0, 11], ticks: [0, 3, 6, 9], label: 'loss' } };
  var EXP_BOX = Geo.box(220, 130, 1480, 690);
  var EXP_OPT = { x: { dom: [-7.5, 13.5], ticks: [-3, 3, 7, 12], label: 'w' }, y: { dom: [0, 48], ticks: [0, 15, 30, 45], label: 'loss' } };
  var TRAP_OPT = { x: { dom: [-1.5, 7.5], ticks: [1, 3, 5, 7], label: 'w' }, y: { dom: [0, 10], ticks: [0, 3, 6, 9], label: 'loss' } };

  var R_BALL = 24;
  function card(lines, size) { return function (S) { F.look.card(S, lines, { size: size }); }; }

  function mapCurve(ax, fn, wMin, wMax, steps) {
    return Geo.fn(fn, wMin, wMax, steps || 90).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; });
  }

  /* Analytical surface position, tangent (tx, ty) and upper normal (nx, ny) */
  function curveState(fn, gfn, ax, w) {
    var px = ax.sx(w), py = ax.sy(fn(w));
    var dx = ax.sx(1) - ax.sx(0), dy = gfn(w) * (ax.sy(1) - ax.sy(0));
    var len = Math.hypot(dx, dy) || 1;
    var tx = dx / len, ty = dy / len;
    var nx = ty, ny = -tx;
    return { px: px, py: py, tx: tx, ty: ty, nx: nx, ny: ny };
  }

  function ballCenter(fn, gfn, ax, w, r) {
    var st = curveState(fn, gfn, ax, w);
    return [st.px + st.nx * (r || R_BALL), st.py + st.ny * (r || R_BALL)];
  }

  function drawPlank(S, fn, gfn, ax, w, halfLen, q, seed) {
    var L = F.look, st = curveState(fn, gfn, ax, w), hl = halfLen * (q == null ? 1 : q);
    if (hl < 2) return;
    var cx = st.px - st.nx * 5, cy = st.py - st.ny * 5;
    L.line(S, cx - st.tx * hl, cy - st.ty * hl, cx + st.tx * hl, cy + st.ty * hl, { color: 'a1', w: 12, seed: seed || 'plk' });
  }

  function drawBallShape(S, x, y, r, ang, sq, seed) {
    var q = sq || 0;
    var pts = Geo.turn(Geo.ellipse(x, y, r * (1 + q), r * (1 - q)), x, y, ang || 0);
    F.look.path(S, pts, { fill: 'a1', w: 0, closed: true, seed: seed || 'ball' });
  }

  function hopHeight(a, b, idx, customHeights) {
    if (customHeights && customHeights[idx] != null) return customHeights[idx];
    return clamp(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.34, 18, 150);
  }

  /* Draws completed hop trails + departure rings for a simulation path */
  function drawSimTrail(S, fn, gfn, ax, sim, stVal, r, seed, customHeights) {
    var L = F.look, n = sim.length - 1, st = clamp(stVal, 0, n);
    if (st <= 0.005) return;
    var sp = K.steps(st, n), idx = Math.min(n - 1, sp.i), u = st >= n ? 1 : sp.u;
    var limit = st >= n ? n : idx + 1;
    for (var j = 0; j < limit; j++) {
      var a = ballCenter(fn, gfn, ax, sim[j], r);
      var b = ballCenter(fn, gfn, ax, sim[j + 1], r);
      var h = hopHeight(a, b, j, customHeights);
      var uMax = j < idx || st >= n ? 0.8 : Math.min(0.8, u);
      L.disc(S, a[0], a[1], 10, { color: 'a1', hollow: true, seed: seed + 'd' + j });
      if (uMax > 0.01) {
        var arc = K.trail(function (t) {
          var hp = K.hop(a, b, t, h);
          return [hp.x, hp.y];
        }, uMax, 24);
        L.path(S, arc, { color: 'a1', w: 5, seed: seed + 'a' + j });
      }
    }
  }

  /* Draws the active ball at simulation progress stVal */
  function drawSimBall(S, fn, gfn, ax, sim, stVal, r, seed, customHeights) {
    var n = sim.length - 1, st = clamp(stVal, 0, n);
    if (st <= 0.0001) {
      var p0 = ballCenter(fn, gfn, ax, sim[0], r);
      drawBallShape(S, p0[0], p0[1], r, 0, 0, seed);
      return;
    }
    if (st >= n) {
      var pf = ballCenter(fn, gfn, ax, sim[n], r);
      drawBallShape(S, pf[0], pf[1], r, 0, 0, seed);
      return;
    }
    var sp = K.steps(st, n), idx = Math.min(n - 1, sp.i), u = sp.u;
    var a = ballCenter(fn, gfn, ax, sim[idx], r), b = ballCenter(fn, gfn, ax, sim[idx + 1], r);
    var hp = K.hop(a, b, u, hopHeight(a, b, idx, customHeights));
    drawBallShape(S, hp.x, hp.y, r, hp.ang, hp.squash, seed);
  }

  /* ================================================================ scene: valley + fog */
  function valley(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var b0 = ballCenter(loss, grad, ax, W0, R_BALL), g0 = [ax.sx(WSTAR), ax.sy(LMIN)];
    var fv = c.v('fog', 0), pts = mapCurve(ax, loss, -1.4, 7.4, 100);

    c.part('axes', function () { L.axes(S, PLOT_BOX, STD_OPT); });
    c.part('curve', function () {
      if (fv < 0.01) {
        L.path(S, pts, { color: 'a2', w: 'data', seed: 'vc' });
        return;
      }
      /* As fog rolls in, the curve outside a small radius around the ball fades away */
      var near = pts.filter(function (p) { return Math.hypot(p[0] - b0[0], p[1] - b0[1]) <= 260; });
      if (fv < 0.99) {
        c.dim(1 - fv * 0.9, function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'vc' }); });
      }
      if (near.length >= 2) L.path(S, near, { color: 'a2', w: 'data', seed: 'vcn' });
    });
    c.part('goal', function () {
      L.line(S, g0[0], g0[1] + 18, g0[0], ax.sy(0), { color: 'a2', w: 'guide', seed: 'vgg' });
      L.disc(S, g0[0], g0[1], 18, { color: 'a2', seed: 'vg' });
      L.label(S, 'loss ' + fmt(LMIN, 0), g0[0], g0[1] - 74, { size: 46, caps: false });
    });
    c.part('fog', function () {
      if (fv < 0.01) return;
      /* Organic undulating mist bank covering the hidden left/center valley */
      var fogPoly = [
        [200, 380], [420, 330], [700, 360], [960, 325], [1190, 375], [1230, 520],
        [1160, 680], [1190, 815], [200, 815]
      ];
      c.dim(0.14 * fv, function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'vcg' }); });
      c.dim(fv, function () { L.poly(S, fogPoly, { color: 'a2', tone: 0.14, seed: 'fgbank' }); });
    });
    c.part('ball', function () {
      if (fv < 0.1) {
        c.dim(1 - fv * 10, function () {
          L.line(S, ax.sx(W0), ax.sy(loss(W0)), ax.sx(W0), ax.sy(0), { color: 'a1', w: 'guide', seed: 'vbg' });
        });
      }
      drawBallShape(S, b0[0], b0[1], R_BALL, 0, 0, 'vb');
      L.label(S, 'loss ' + fmt(loss(W0), 0), b0[0] - 75, b0[1] - 4, { size: 46, anchor: 'end', caps: false });
    });
    c.part('tloss', function () { L.term(S, 'loss', ax.sx(3), 250, { size: 58 }); });
  }

  /* ================================================================ scene: wrong (fixed step = 3) */
  function wrong(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var st = c.v('st', 0);
    var g0 = [ax.sx(WSTAR), ax.sy(LMIN)];
    /* Slightly staggered arc heights on the return bounce so ping-pong arches stay cleanly readable */
    var H_WRONG = [110, 110, 165, 95];

    c.part('bg', function () {
      L.axes(S, PLOT_BOX, STD_OPT);
      L.path(S, mapCurve(ax, loss, -1.4, 7.4), { color: 'a2', w: 'data', seed: 'wc' });
      L.disc(S, g0[0], g0[1], 14, { color: 'a2', hollow: true, seed: 'wg' });
    });
    c.part('trail', function () {
      drawSimTrail(S, loss, grad, ax, SIM_WRONG, st, R_BALL, 'wt', H_WRONG);
      if (st >= 0.05) L.eq(S, '\\text{step} = ' + fmt(WRONG_STEP, 0), 960, 225, { size: 74 });
      if (st >= 0.8) L.label(S, '−' + fmt(WRONG_STEP, 0), ax.sx(5.5), ax.sy(5.0) - 115, { size: 46, caps: false });
    });
    c.part('ball', function () {
      drawSimBall(S, loss, grad, ax, SIM_WRONG, st, R_BALL, 'wb', H_WRONG);
    });
  }

  /* ================================================================ scene: slope (tangent plank ride) */
  function slope(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var w = c.v('w', W0), bc = ballCenter(loss, grad, ax, w, R_BALL);

    c.part('bg', function () { L.axes(S, PLOT_BOX, STD_OPT); });
    L.path(S, mapCurve(ax, loss, -1.4, 7.4), { color: 'a2', w: 'data', seed: 'sc' });
    c.part('plank', function (q) { drawPlank(S, loss, grad, ax, w, 240, q, 'spl'); }, { dur: 0.7 });
    c.part('ball', function () { drawBallShape(S, bc[0], bc[1], R_BALL, 0, 0, 'sb'); });
  }

  /* ================================================================ scene: rise (macro cutaway) */
  var RISE_BOX = Geo.box(220, 140, 1400, 740);
  var RISE_OPT = { x: { dom: [1.5, 8.5], ticks: [] }, y: { dom: [1, 13], ticks: [] } };
  function rise(S, c) {
    var L = F.look, ax = L.axes(S, RISE_BOX, Object.assign({ measure: true }, RISE_OPT));
    var w = c.v('w', W0), g = grad(w), r = 34;
    var st = curveState(loss, grad, ax, w), bc = [st.px + st.nx * r, st.py + st.ny * r];
    var runPx = ax.sx(w + 1) - ax.sx(w), risePx = st.py - ax.sy(loss(w) + g);

    L.path(S, mapCurve(ax, loss, 2.0, 8.3, 90), { color: 'a2', w: 9, seed: 'rc' });
    c.part('rig:plank', function () { drawPlank(S, loss, grad, ax, w, 320, 1, 'rpl'); });
    c.part('tri', function () {
      var x0 = st.px, y0 = st.py, x1 = x0 + runPx, y1 = y0 - risePx;
      L.line(S, x0, y0, x1, y0, { color: 'a1', w: 'guide', seed: 'rhr' });
      if (risePx > 3) L.line(S, x1, y0, x1, y1, { color: 'a1', w: 7, seed: 'rvr' });
      L.label(S, fmt(1, 0), (x0 + x1) / 2, y0 + 50, { size: 54, caps: false });
      if (g >= 0.25) {
        L.label(S, fmt(g, 0), x1 + 48, (y0 + y1) / 2, { size: 58, caps: false });
      } else {
        L.label(S, fmt(0, 0), x1, y0 - 105, { size: 58, caps: false });
      }
    });
    c.part('rig:ball', function () { drawBallShape(S, bc[0], bc[1], r, 0, 0, 'rb'); });
    c.part('tgrad', function () { L.term(S, 'gradient', 1410, 740, { size: 56 }); });
  }

  /* ================================================================ scene: hand (worked toy steps) */
  function hand(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var st = c.v('st', 0);
    var stepIdx = st < 0.99 ? 0 : 1, wi = SIM_GOOD[stepIdx], gi = grad(wi), step = ETA * gi;

    c.part('bg', function () {
      L.axes(S, PLOT_BOX, STD_OPT);
      L.path(S, mapCurve(ax, loss, -1.4, 7.4), { color: 'a2', w: 'data', seed: 'hc' });
    });
    c.part('eta', function () { L.eq(S, '\\eta = ' + fmt(ETA, 1), 960, 195, { size: 76 }); });
    c.part('teta', function () { L.term(S, 'learning rate', 960, 300, { size: 54 }); });
    c.part('calc', function () {
      L.eq(S, fmt(ETA, 1) + ' \\times ' + fmt(gi, 0) + ' = ' + fmt(step, 0), 960, 305, { size: 84 });
    });
    c.part('trail', function () { drawSimTrail(S, loss, grad, ax, SIM_GOOD, st, R_BALL, 'ht'); });
    c.part('ball', function () { drawSimBall(S, loss, grad, ax, SIM_GOOD, st, R_BALL, 'hb'); });
  }

  /* ================================================================ scene: rule */
  function rule(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var arRight = [7.0, 5.1, 4.0, 3.45], arLeft = [-1.0, 0.9, 2.0, 2.55];

    c.part('bg', function () {
      L.path(S, mapCurve(ax, loss, -1.4, 7.4), { color: 'a2', w: 'data', seed: 'ruc' });
      L.disc(S, ax.sx(WSTAR), ax.sy(LMIN), 20, { color: 'a2', seed: 'rud' });
    });
    c.part('arrows', function (q) {
      function drawPair(arr, tag, bend) {
        for (var i = 0; i < arr.length - 1; i++) {
          var p = clamp(q * 2.2 - 0.4 * i, 0, 1);
          if (p < 0.02) continue;
          var a = ballCenter(loss, grad, ax, arr[i], 28), b = ballCenter(loss, grad, ax, arr[i + 1], 28);
          var tip = Geo.along(a[0], a[1], b[0], b[1], E(p));
          L.arrow(S, a[0], a[1], tip[0], tip[1], { color: 'a1', bend: bend, w: 9, seed: tag + i });
        }
      }
      drawPair(arRight, 'rar', -0.15);
      drawPair(arLeft, 'lar', 0.15);
    }, { dur: 1.4 });
  }

  /* ================================================================ scene: formula (all under eq:) */
  var FS = 128, FY = 510, PICY = 215;
  var FTOKENS = ['w_{\\text{new}}', '=', 'w', '-', '\\eta', '\\nabla L'];
  var FKEYS = ['wnew', 'eq', 'w', 'minus', 'eta', 'grad'];
  var FTERM = {
    w: { text: 'parameter', isTerm: true },
    grad: { text: 'gradient', isTerm: true },
    eta: { text: 'learning rate', isTerm: true },
    step: { text: 'step size', isTerm: false },
    minus: { text: 'downhill', isTerm: false },
    wnew: { text: 'new guess', isTerm: false },
    gd: { text: 'gradient descent', isTerm: true }
  };

  function miniPic(S, k, x, y, c) {
    var L = F.look;
    if (k === 'w') {
      var bx = Geo.box(x - 130, y - 80, 260, 160), ax = L.axes(S, bx, { x: { dom: [-1, 7], ticks: [] }, y: { dom: [0, 10], ticks: [] }, measure: true });
      L.path(S, mapCurve(ax, loss, -0.6, 6.8, 30), { color: 'a2', w: 6, seed: 'mpw' });
      var bc = ballCenter(loss, grad, ax, 5.6, 14);
      L.disc(S, bc[0], bc[1], 14, { color: 'a1', seed: 'mpwb' });
    } else if (k === 'grad') {
      L.line(S, x - 90, y + 60, x + 90, y - 60, { color: 'a1', w: 9, seed: 'mpg1' });
      L.line(S, x - 60, y + 40, x + 60, y + 40, { color: 'a2', w: 4, dash: [8, 8], seed: 'mpg2' });
      L.line(S, x + 60, y + 40, x + 60, y - 40, { color: 'a2', w: 5, seed: 'mpg3' });
    } else if (k === 'eta') {
      L.block(S, x - 110, y - 24, 220, 48, { color: 'a2', tone: 0.25, seed: 'mpe1' });
      L.block(S, x - 110, y - 24, 110, 48, { color: 'a1', seed: 'mpe2' });
    } else if (k === 'step') {
      c.dim(0.4, function () { L.arrow(S, x - 95, y - 24, x + 95, y - 24, { color: 'a2', w: 6, seed: 'mps2' }); });
      L.arrow(S, x - 95, y + 26, x, y + 26, { color: 'a1', w: 9, seed: 'mps1' });
    } else if (k === 'minus') {
      L.arrow(S, x + 90, y, x - 90, y, { color: 'a1', w: 10, seed: 'mpm' });
    } else if (k === 'wnew') {
      var bx2 = Geo.box(x - 130, y - 80, 260, 160), ax2 = L.axes(S, bx2, { x: { dom: [-1, 7], ticks: [] }, y: { dom: [0, 10], ticks: [] }, measure: true });
      L.path(S, mapCurve(ax2, loss, -0.6, 6.8, 30), { color: 'a2', w: 6, seed: 'mpn1' });
      var a = ballCenter(loss, grad, ax2, 6.2, 13), b = ballCenter(loss, grad, ax2, 4.4, 13);
      L.disc(S, a[0], a[1], 11, { color: 'a1', hollow: true, seed: 'mpn2' });
      L.arrow(S, a[0], a[1] - 28, b[0], b[1] - 28, { color: 'a1', bend: -0.25, w: 6, seed: 'mpn3' });
      L.disc(S, b[0], b[1], 14, { color: 'a1', seed: 'mpn4' });
    }
  }

  function formula(S, c) {
    var L = F.look;
    var row = L.eqRow(S, FTOKENS, 960, FY, { size: FS, gap: 58 });
    var boxes = {};
    FKEYS.forEach(function (k, i) { boxes[k] = row[i].box; });
    boxes.step = L.union(boxes.eta, boxes.grad);
    var bot = Math.max.apply(null, row.map(function (t) { return t.box.b; }));
    var atPic = { wnew: boxes.wnew.cx, w: boxes.w.cx, minus: boxes.minus.cx, eta: boxes.eta.cx, grad: boxes.grad.cx, step: boxes.step.cx };
    /* Offset eta & grad term bars slightly apart so when lit together in formula2.3 they never overlap */
    var atTerm = { wnew: boxes.wnew.cx, w: boxes.w.cx, minus: boxes.minus.cx, eta: boxes.eta.cx - 110, grad: boxes.grad.cx + 120, step: boxes.step.cx, gd: 960 };

    ['wnew', 'w', 'minus', 'eta', 'grad', 'step'].forEach(function (k) {
      c.part('eq:m:' + k, function () { L.mark(S, boxes[k], { pad: 14, seed: 'fm' + k }); });
    });
    ['wnew', 'w', 'minus', 'eta', 'grad', 'step'].forEach(function (k) {
      c.part('eq:p:' + k, function () { miniPic(S, k, atPic[k], PICY, c); });
    });
    FKEYS.forEach(function (k, i) {
      c.part('eq:t:' + k, function () { row[i].draw(); });
    });
    Object.keys(FTERM).forEach(function (k) {
      var spec = FTERM[k];
      c.part('eq:n:' + k, function () {
        if (spec.isTerm) L.term(S, spec.text, atTerm[k], bot + 115, { size: 52 });
        else L.label(S, spec.text, atTerm[k], bot + 115, { size: 48, caps: false });
      });
    });
  }

  /* ================================================================ scene: left (second case w0 = 1) */
  function left(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var st = c.v('st', 0);

    c.part('bg', function () {
      L.axes(S, PLOT_BOX, STD_OPT);
      L.path(S, mapCurve(ax, loss, -1.4, 7.4), { color: 'a2', w: 'data', seed: 'lc' });
    });
    c.part('plank', function (q) { drawPlank(S, loss, grad, ax, W_LEFT, 190, q, 'lpl'); }, { dur: 0.7 });
    c.part('calc', function () {
      L.eq(S, fmt(ETA, 1) + ' \\times (' + fmt(grad(W_LEFT), 0) + ') = ' + fmt(ETA * grad(W_LEFT), 0), 960, 230, { size: 80 });
    });
    c.part('trail', function () { drawSimTrail(S, loss, grad, ax, SIM_LEFT, st, R_BALL, 'lt'); });
    c.part('ball', function () { drawSimBall(S, loss, grad, ax, SIM_LEFT, st, R_BALL, 'lb'); });
  }

  /* ================================================================ scene: slow (eta = 0.1) */
  function slow(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, STD_OPT));
    var st = c.v('st', 0);

    c.part('bg', function () {
      L.axes(S, PLOT_BOX, STD_OPT);
      L.path(S, mapCurve(ax, loss, -1.4, 7.4), { color: 'a2', w: 'data', seed: 'slc' });
    });
    c.part('eta', function () { L.eq(S, '\\eta = ' + fmt(ETA_SLOW, 1), 960, 225, { size: 80 }); });
    c.part('trail', function () { drawSimTrail(S, loss, grad, ax, SIM_SLOW, st, R_BALL, 'slt'); });
    c.part('ball', function () { drawSimBall(S, loss, grad, ax, SIM_SLOW, st, R_BALL, 'slb'); });
  }

  /* ================================================================ scene: explode (eta = 2.5) */
  function explode(S, c) {
    var L = F.look, ax = L.axes(S, EXP_BOX, Object.assign({ measure: true }, EXP_OPT));
    var st = c.v('st', 0), H_EXP = [105, 115];

    c.part('bg', function () {
      L.axes(S, EXP_BOX, EXP_OPT);
      L.path(S, mapCurve(ax, loss, -6.5, 12.6), { color: 'a2', w: 'data', seed: 'exc' });
    });
    c.part('eta', function () { L.eq(S, '\\eta = ' + fmt(ETA_FAST, 1), 960, 680, { size: 80 }); });
    c.part('trail', function () {
      drawSimTrail(S, loss, grad, ax, SIM_FAST, st, R_BALL, 'ext', H_EXP);
      if (st >= 0.85) L.label(S, fmt(loss(SIM_FAST[1]), 0), ax.sx(SIM_FAST[1]) - 56, ax.sy(loss(SIM_FAST[1])) + 54, { size: 46, anchor: 'end', caps: false });
    });
    c.part('ball', function () { drawSimBall(S, loss, grad, ax, SIM_FAST, st, R_BALL, 'exb', H_EXP); });
  }

  /* ================================================================ scene: trap (local minimum) */
  function trap(S, c) {
    var L = F.look, ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, TRAP_OPT));
    var st = c.v('st', 0), deepPt = [ax.sx(TRAP_DEEP), ax.sy(trapL(TRAP_DEEP))];

    c.part('axes', function () { L.axes(S, PLOT_BOX, TRAP_OPT); });
    L.path(S, mapCurve(ax, trapL, -1.4, 7.4, 110), { color: 'a2', w: 'data', seed: 'trc' });
    c.part('trail', function () { drawSimTrail(S, trapL, trapG, ax, SIM_TRAP, st, R_BALL, 'trt'); });
    c.part('ball', function () { drawSimBall(S, trapL, trapG, ax, SIM_TRAP, st, R_BALL, 'trb'); });
    c.part('tlocal', function () { L.term(S, 'local minimum', ax.sx(5.3), ax.sy(trapL(5.3)) + 115, { size: 54 }); });
    c.part('deep', function () {
      L.disc(S, deepPt[0], deepPt[1], 22, { color: 'a1', seed: 'trd' });
      L.arrow(S, deepPt[0], deepPt[1] - 135, deepPt[0], deepPt[1] - 32, { color: 'a1', w: 9, seed: 'tra' });
      L.label(S, 'loss ' + fmt(trapL(TRAP_DEEP), 1), deepPt[0], deepPt[1] - 175, { size: 48, caps: false });
    });
  }

  /* ---------------------------------------------------------------- film script */
  F.film({ id: 'descent', name: 'Gradient descent', voice: 'af_heart', shots: [
    { id: 'title', card: true, draw: card(['Finding', 'the bottom'], 280),
      say: 'How do you find the bottom of a hill you cannot see?' },

    /* ---- scene: valley ---- */
    { id: 'valley', scene: 'valley', draw: valley, beats: [
      { say: 'This curve scores how wrong each guess is.', show: ['axes', 'curve'], focus: 'curve', cam: 'wide' },
      { say: 'The books call that error score the loss.', show: 'tloss', focus: ['curve', 'tloss'] },
      { say: 'Start at ' + w0(W0) + ', loss ' + w0(loss(W0)) + '.', hide: 'tloss', show: ['ball', 'goal'], focus: 'ball' }
    ] },
    { id: 'fog', scene: 'valley', draw: valley, beats: [
      { say: 'The true bottom sits at ' + w0(WSTAR) + ', loss ' + w0(LMIN) + '.', focus: ['curve', 'goal'], cam: 'wide' },
      { say: 'But a thick fog hides the valley ahead.', hide: ['axes', 'goal'], show: 'fog', set: { fog: 1, over: 1.4 }, focus: 'fog', cam: 'wide' },
      { say: 'You only feel the ground under your feet.', hide: 'fog', focus: ['curve', 'ball'], cam: { on: 'ball', z: 1.65 }, pause: 0.4 }
    ] },

    /* ---- scene: wrong ---- */
    { id: 'wrong1', scene: 'wrong', draw: wrong, beats: [
      { say: 'Suppose you pick one fixed step of ' + w0(WRONG_STEP) + '.', show: ['bg', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'From ' + w0(SIM_WRONG[0]) + ', one step lands at ' + w0(SIM_WRONG[1]) + '.', show: 'trail', set: { st: 1, over: 1.2 }, focus: ['ball', 'trail'] },
      { say: 'Step again, and you leap past bottom to ' + w0(SIM_WRONG[2]) + '.', set: { st: 2, over: 1.4 }, focus: ['ball', 'trail'], pause: 0.4 }
    ] },
    { id: 'wrong2', scene: 'wrong', draw: wrong, beats: [
      { say: 'Now it climbs left, so you jump back to ' + w0(SIM_WRONG[3]) + '.', set: { st: 3, over: 1.3 }, focus: ['ball', 'trail'] },
      { say: 'A fixed step bounces across the bowl forever.', set: { st: 4, over: 1.2 }, focus: ['ball', 'trail'], pause: 0.5 }
    ] },

    /* ---- scene: slope ---- */
    { id: 'predict', scene: 'slope', draw: slope, min: 7,
      say: 'Think: what under your feet could size each step?',
      show: ['bg', 'ball'], focus: 'ball', cam: 'wide', pause: 1.3 },
    { id: 'ride', scene: 'slope', draw: slope, beats: [
      { say: 'Lay a straight board against the curve.', show: 'plank', focus: ['ball', 'plank'], cam: 'wide' },
      { say: 'It tilts flat as the ball slides down.', set: { w: WSTAR, over: 2.2, as: 'linear' }, focus: ['ball', 'plank'], pause: 0.4 },
      { say: 'Steep up high, dead flat at bottom.', focus: ['ball', 'plank'], pause: 0.4 },
      { say: 'Climb back to ' + w0(W0) + ', and zoom onto that plank.', hide: 'bg', set: { w: W0, over: 1.1 }, focus: ['ball', 'plank'], cam: { on: ['ball', 'plank'], z: 2.0 } }
    ] },

    /* ---- scene: rise (macro cutaway) ---- */
    { id: 'rise', scene: 'rise', draw: rise, beats: [
      { say: 'Here is that plank up close.', show: 'rig', focus: 'rig', cam: { on: 'rig', fit: 0.55 } },
      { say: 'Step ' + w0(1) + ' right, and the plank climbs ' + w0(grad(W0)) + '.', show: 'tri', focus: ['rig', 'tri'], cam: { on: ['rig:ball', 'tri'], fit: 0.62 } },
      { say: 'That steepness is the gradient, written nabla L.', show: 'tgrad', focus: ['tri', 'tgrad'], cam: { on: ['rig:ball', 'tri', 'tgrad'], fit: 0.68 }, pause: 0.4 }
    ] },
    { id: 'shrink', scene: 'rise', draw: rise, beats: [
      { say: 'Slide to ' + w0(SIM_GOOD[1]) + ', and the climb halves to ' + w0(grad(SIM_GOOD[1])) + '.', hide: 'tgrad', set: { w: SIM_GOOD[1], over: 1.4 }, focus: ['rig', 'tri'], cam: { on: ['rig:ball', 'tri'], fit: 0.62 }, pause: 0.3 },
      { say: 'At the bottom, the gradient vanishes to ' + w0(0) + '.', set: { w: WSTAR, over: 1.4 }, focus: ['rig', 'tri'], cam: { on: ['rig', 'tri'], fit: 0.55 }, pause: 0.5 }
    ] },

    /* ---- scene: hand (worked toy steps) ---- */
    { id: 'eta', scene: 'hand', draw: hand, beats: [
      { say: 'Back on the valley, shrink each gradient first.', show: ['bg', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'Take half of it: ' + w1(ETA) + '.', show: 'eta', focus: 'eta' },
      { say: 'The books call that fraction the learning rate, eta.', show: 'teta', focus: ['eta', 'teta'], pause: 0.4 }
    ] },
    { id: 'step12', scene: 'hand', draw: hand, beats: [
      { say: 'At ' + w0(SIM_GOOD[0]) + ', gradient ' + w0(grad(SIM_GOOD[0])) + ' times half gives ' + w0(ETA * grad(SIM_GOOD[0])) + '.', hide: 'teta', show: 'calc', focus: ['ball', 'calc'] },
      { say: 'Subtract that step, and land at ' + w0(SIM_GOOD[1]) + '.', show: 'trail', set: { st: 1, over: 1.2 }, focus: ['ball', 'trail'], pause: 0.3 },
      { say: 'Now gradient ' + w0(grad(SIM_GOOD[1])) + ' times half gives ' + w0(ETA * grad(SIM_GOOD[1])) + '.', focus: ['ball', 'calc'] },
      { say: 'That lands smoothly at ' + w0(SIM_GOOD[2]) + '.', set: { st: 2, over: 1.2 }, focus: ['ball', 'trail'], pause: 0.3 }
    ] },
    { id: 'settle', scene: 'hand', draw: hand, beats: [
      { say: 'Next comes a half step to ' + w1(SIM_GOOD[3]) + '.', hide: ['eta', 'calc'], set: { st: 3, over: 1.1 }, focus: ['ball', 'trail'] },
      { say: 'Each hop shrinks until you rest at bottom.', set: { st: 6, over: 2.0, as: 'linear' }, focus: ['ball', 'trail'], pause: 0.6 }
    ] },

    /* ---- scene: rule ---- */
    { id: 'rule', scene: 'rule', draw: rule,
      say: 'Step downhill in proportion to the gradient, so steps shrink as you arrive.',
      show: ['bg', 'arrows'], focus: 'arrows', cam: 'wide', pause: 0.6 },

    /* ---- scene: formula ---- */
    { id: 'formula1', scene: 'formula', draw: formula, beats: [
      { say: 'Here is that rule in symbols.', show: 'eq:t', focus: 'eq:t', cam: 'wide' },
      { say: 'w is your guess, called a parameter.', show: ['eq:m:w', 'eq:p:w', 'eq:n:w'], focus: ['eq:t:w', 'eq:m:w', 'eq:p:w', 'eq:n:w'] },
      { say: 'Nabla L is the gradient: how steep it is.', hide: ['eq:m:w', 'eq:p:w', 'eq:n:w'], show: ['eq:m:grad', 'eq:p:grad', 'eq:n:grad'], focus: ['eq:t:grad', 'eq:m:grad', 'eq:p:grad', 'eq:n:grad'] }
    ] },
    { id: 'formula2', scene: 'formula', draw: formula, beats: [
      { say: 'Eta is the learning rate, your step share.', hide: ['eq:m:grad', 'eq:p:grad', 'eq:n:grad'], show: ['eq:m:eta', 'eq:p:eta', 'eq:n:eta'], focus: ['eq:t:eta', 'eq:m:eta', 'eq:p:eta', 'eq:n:eta'] },
      { say: 'Multiply them to set your step size.', hide: ['eq:m:eta', 'eq:p:eta', 'eq:n:eta'], show: ['eq:m:step', 'eq:p:step', 'eq:n:step'], focus: ['eq:t:eta', 'eq:t:grad', 'eq:m:step', 'eq:p:step', 'eq:n:step'] },
      { say: 'Gradient says how steep; learning rate says how bold.', hide: ['eq:m:step', 'eq:p:step', 'eq:n:step'], show: ['eq:m:eta', 'eq:m:grad', 'eq:n:eta', 'eq:n:grad'], focus: ['eq:t:eta', 'eq:t:grad', 'eq:m:eta', 'eq:m:grad', 'eq:n:eta', 'eq:n:grad'], pause: 0.3 }
    ] },
    { id: 'formula3', scene: 'formula', draw: formula, beats: [
      { say: 'Minus flips the slope so you go downhill.', hide: ['eq:m:eta', 'eq:m:grad', 'eq:n:eta', 'eq:n:grad'], show: ['eq:m:minus', 'eq:p:minus', 'eq:n:minus'], focus: ['eq:t:minus', 'eq:m:minus', 'eq:p:minus', 'eq:n:minus'] },
      { say: 'Subtract it from w for your new guess.', hide: ['eq:m:minus', 'eq:p:minus', 'eq:n:minus'], show: ['eq:m:wnew', 'eq:p:wnew', 'eq:n:wnew'], focus: ['eq:t:wnew', 'eq:m:wnew', 'eq:p:wnew', 'eq:n:wnew'] },
      { say: 'Repeat that update, and that is gradient descent.', hide: ['eq:m:wnew', 'eq:p:wnew', 'eq:n:wnew'], show: 'eq:n:gd', focus: ['eq:t', 'eq:n:gd'], pause: 0.6 }
    ] },

    /* ---- scene: left (second case) ---- */
    { id: 'left1', scene: 'left', draw: left, beats: [
      { say: 'Now test from the left, at ' + w0(W_LEFT) + '.', show: ['bg', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'The plank tilts down right, gradient ' + w0(grad(W_LEFT)) + '.', show: ['plank', 'calc'], focus: ['plank', 'calc'] }
    ] },
    { id: 'left2', scene: 'left', draw: left, beats: [
      { say: 'Minus a negative flips sign, hopping right to ' + w0(SIM_LEFT[1]) + '.', show: 'trail', set: { st: 1, over: 1.4 }, focus: ['ball', 'trail'], pause: 0.3 },
      { say: 'The same rule walks into ' + w0(WSTAR) + ' too.', hide: 'calc', set: { st: 5, over: 1.8, as: 'linear' }, focus: ['ball', 'trail'], pause: 0.5 }
    ] },

    /* ---- scene: slow ---- */
    { id: 'slow', scene: 'slow', draw: slow, beats: [
      { say: 'Now see where the learning rate breaks.', show: ['bg', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'At ' + w1(ETA_SLOW) + ', five tiny hops barely crawl down.', show: ['eta', 'trail'], set: { st: 5, over: 2.2, as: 'linear' }, focus: ['ball', 'trail'], pause: 0.5 }
    ] },

    /* ---- scene: explode ---- */
    { id: 'explode', scene: 'explode', draw: explode, beats: [
      { say: 'Now push the learning rate too high.', show: ['bg', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'Set eta up to ' + w1(ETA_FAST) + '.', show: 'eta', focus: 'eta' },
      { say: 'One leap overshoots bottom to loss ' + w0(loss(SIM_FAST[1])) + '.', show: 'trail', set: { st: 1, over: 1.4 }, focus: ['ball', 'trail'], pause: 0.3 },
      { say: 'Steeper slope fires it higher still, out of control.', set: { st: 2, over: 1.5 }, focus: ['ball', 'trail'], pause: 0.5 }
    ] },

    /* ---- scene: trap ---- */
    { id: 'trap', scene: 'trap', draw: trap, beats: [
      { say: 'Even a good rate can be fooled.', show: ['axes', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'Slide down from the right into a shallow dip.', show: 'trail', set: { st: 5, over: 2.0, as: 'linear' }, focus: ['ball', 'trail'], pause: 0.3 },
      { say: 'Gradient hits ' + w0(0) + ': a local minimum.', hide: 'axes', show: 'tlocal', focus: ['ball', 'tlocal'], cam: { on: ['ball', 'tlocal'], z: 1.4 } },
      { say: 'The deeper bottom sits across the ridge, unseen.', hide: 'tlocal', show: ['axes', 'deep'], focus: ['ball', 'deep'], cam: 'wide', pause: 0.6 }
    ] },

    { id: 'end', card: true, draw: card(['Gradient', 'descent'], 260),
      say: 'Step downhill in proportion to the gradient: that is gradient descent.' }
  ] });
})();
