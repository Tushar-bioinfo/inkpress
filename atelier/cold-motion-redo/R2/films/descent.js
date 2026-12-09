/* descent — "Gradient descent".

   who:      a curious beginner
   knows:    arithmetic, slope as rise over run
   question: every setting gives an error; how do you find the lowest one blind?
   wrong:    take a fixed step size toward the bottom: stride 3 leaps right past the floor at 2 and bounces 0 <-> 3 forever
   toy:      bowl L(w) = 0.5*(w - 2)^2 + 2 (minimum at w = 2, L = 2; gradient g(w) = w - 2); start at w = 6 (L = 10, g = 4) with learning rate alpha = 0.5: steps 6 -> 4 -> 3 -> 2.5 -> ... -> 2; test from left wall w = 0 (g = -2) -> 1 -> 1.5 -> ... -> 2
   picture:  a pink ball riding a violet error bowl with a local pink tangent line and inward steps that shrink as the bowl flattens
   moments:  valley: sliding along the bowl then zooming in on the tiny local tangent patch; fixed: hopping 6 -> 3 -> 0 past the bottom; slope: rotating tangent flattening to 0 as the ball glides down; steps: hand-computed hops shrinking 2 -> 1 -> 0.5 with a glowing trail; left: minus slope reversing into a rightward step; formula: light walking symbol by symbol with twin pictures and terms; explode: alpha springing to 2.5 and hopping 6 -> -4 -> 11; trap: rolling into a flat shallow pocket and missing the deeper valley across the ridge
   terms:    loss (L, error height), gradient (nabla L, local steepness), learning rate (alpha, step fraction), local minimum (flat pocket that traps local steps)
   breaks:   (1) learning rate too large (alpha = 2.5) overshoots and diverges 6 -> -4 -> 11; (2) bumpy landscape traps descent in a shallow local minimum (w = 4.9, L = 6.09) away from the global valley (w = 0.5, L = 1.40)
   remember: step opposite the slope, scaled by how steep it is.

   Colour: pink a1 = ball, local tangent, slope triangle, steps, trails, term plates; violet a2 = loss bowl, axes, floor mark, numbers, words.
   Riso order: pink prints before violet where they overlap. */
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, Geo = F.geo, E = F.filmEase, K = F.kit;
  function Cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function w0(v) { return words(fmt(v, 0)); }
  function w1(v) { return words(fmt(v, 1)); }

  /* ---------------------------------------------------------------- toy bowl & simulations (computed, never typed) */
  var WMIN = 2, LMIN = 2, W0 = 6, LR = 0.5, STRIDE = 3, WLEFT = 0, LR_BIG = 2.5;
  function loss(w) { return 0.5 * (w - WMIN) * (w - WMIN) + LMIN; }
  function grad(w) { return w - WMIN; }

  var FIXED = K.sim(W0, function (w) { return w - (grad(w) >= 0 ? STRIDE : -STRIDE); }, 4);
  var DESCENT = K.sim(W0, function (w) { return w - LR * grad(w); }, 7);
  var LEFT_RUN = K.sim(WLEFT, function (w) { return w - LR * grad(w); }, 6);
  var BOOM = K.sim(W0, function (w) { return w - LR_BIG * grad(w); }, 2);

  /* ---------------------------------------------------------------- double-well trap (for the break scene) */
  var TR1 = 0.5, TR2 = 3.3, TR3 = 4.9, TK = 0.55, TYMIN = 1.4, TRAP_W0 = 6.0, TRAP_LR = 0.055;
  function trapGrad(w) { return TK * (w - TR1) * (w - TR2) * (w - TR3); }
  function trapPoly(w) {
    var a = TR1 + TR2 + TR3, b = TR1 * TR2 + TR2 * TR3 + TR1 * TR3, c = TR1 * TR2 * TR3;
    return TK * (Math.pow(w, 4) / 4 - a * Math.pow(w, 3) / 3 + b * w * w / 2 - c * w);
  }
  var TP0 = trapPoly(TR1);
  function trapLoss(w) { return TYMIN + (trapPoly(w) - TP0); }
  var TRAP_RUN = K.sim(TRAP_W0, function (w) { return w - TRAP_LR * trapGrad(w); }, 8);
  var TRAP_END = TRAP_RUN[TRAP_RUN.length - 1];

  function card(lines, size) { return function (S) { F.look.card(S, lines, { size: size }); }; }

  /* ---------------------------------------------------------------- shared drawing helpers */
  var PBOX = Geo.box(260, 160, 1400, 720);
  var MAIN_AX = { x: { dom: [-3, 7], ticks: [0, 2, 4, 6], label: 'w' }, y: { dom: [0, 12], ticks: [0, 4, 8, 12] } };
  var EXPL_AX = { x: { dom: [-6, 13], ticks: [-4, 2, 6, 11], label: 'w' }, y: { dom: [0, 60], ticks: [0, 20, 40, 60] } };
  var TRAP_AX = { x: { dom: [-1, 7], ticks: [0, 2, 4, 6], label: 'w' }, y: { dom: [0, 12], ticks: [0, 4, 8, 12] } };
  var BR = 22;

  function curvePts(fn, w0v, w1v, ax, n) {
    return Geo.fn(fn, w0v, w1v, n || 90).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; });
  }
  function ballAt(pts, w, w0v, w1v, r) {
    var oc = K.onCurve(pts, clamp((w - w0v) / (w1v - w0v), 0, 1));
    var rr = r == null ? BR : r;
    return { x: oc.x, y: oc.y, bx: oc.x + oc.nx * rr, by: oc.y + oc.ny * rr, tx: oc.tx, ty: oc.ty, nx: oc.nx, ny: oc.ny, ang: oc.ang };
  }
  function drawTangent(S, pt, half, seed, opts) {
    var o = opts || {};
    F.look.line(S, pt.x - pt.tx * half, pt.y - pt.ty * half, pt.x + pt.tx * half, pt.y + pt.ty * half,
      { color: o.color || 'a1', w: o.w || 'data', seed: seed });
  }
  function drawHopper(S, states, kVal, pts, w0v, w1v, hopH, seed, opts) {
    var L = F.look, o = opts || {}, n = states.length - 1, st = K.steps(kVal, n);
    var i = Math.min(n - 1, st.i), u = st.i >= n ? 1 : st.u;
    var pA = ballAt(pts, states[i], w0v, w1v, BR), pB = ballAt(pts, states[i + 1], w0v, w1v, BR);
    var cur = u <= 0.001 ? pA : u >= 0.999 ? pB : null;
    if (!cur) {
      var h = K.hop([pA.bx, pA.by], [pB.bx, pB.by], u, hopH), sq = h.squash;
      L.path(S, Geo.turn(Geo.ellipse(h.x, h.y, BR * (1 + sq), BR * (1 - sq)), h.x, h.y, h.ang),
        { fill: 'a1', w: 0, closed: true, seed: seed + 'b' });
    } else {
      L.disc(S, cur.bx, cur.by, BR, { color: 'a1', seed: seed + 'b' });
    }
    return { i: i, u: u, done: st.done, cur: cur || pB, pos: st.i >= n ? states[n] : states[i] + (states[i + 1] - states[i]) * u };
  }
  function drawHopTrail(S, states, kVal, pts, w0v, w1v, hopH, seed) {
    var L = F.look, n = states.length - 1, st = K.steps(kVal, n);
    for (var j = 0; j < Math.min(st.done + 1, n); j++) {
      var p0 = ballAt(pts, states[j], w0v, w1v, BR), p1 = ballAt(pts, states[j + 1], w0v, w1v, BR);
      var uMax = j < st.done ? 1 : st.u;
      if (uMax > 0.02) {
        var tr = K.trail(function (t) { var hp = K.hop([p0.bx, p0.by], [p1.bx, p1.by], t, hopH); return [hp.x, hp.y]; }, uMax, 24);
        L.path(S, tr, { color: 'a1', w: 'thin', dash: [10, 10], seed: seed + 't' + j });
      }
      if (j < st.done || (j === st.done && uMax > 0.05)) {
        L.disc(S, p0.bx, p0.by, 10, { color: 'a1', hollow: true, seed: seed + 'r' + j });
      }
    }
  }
  function drawFloorMark(S, ax, w, yVal, seed) {
    var L = F.look, fx = ax.sx(w), fy = ax.sy(yVal);
    L.line(S, fx, fy + 26, fx, ax.sy(0) - 10, { color: 'a2', w: 'guide', seed: seed + 'g' });
    L.disc(S, fx, fy, 26, { color: 'a2', hollow: true, seed: seed + 'd' });
  }

  /* ---------------------------------------------------------------- scene "valley": bowl + loss + local blind feel */
  function valley(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, MAIN_AX));
    var pts = curvePts(loss, -2.4, 6.4, ax, 96);
    var w = c.v('w', -1.2), pt = ballAt(pts, w, -2.4, 6.4, BR), lv = loss(w);
    c.part('plot:axes', function () { L.axes(S, PBOX, MAIN_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'vc' }); }, { wipe: 'right', dur: 0.9 });
    c.part('floor', function () {
      drawFloorMark(S, ax, WMIN, LMIN, 'vf');
      L.num(S, fmt(WMIN, 0), ax.sx(WMIN), ax.sy(LMIN) - 142, { size: 108 });
      L.arrow(S, ax.sx(WMIN), ax.sy(LMIN) - 82, ax.sx(WMIN), ax.sy(LMIN) - 34, { color: 'a2', w: 6, seed: 'vfa' });
    });
    c.part('patch', function () {
      L.disc(S, pt.x, pt.y, 110, { color: 'a1', tone: 0.2, seed: 'vpt' });
      drawTangent(S, pt, 200, 'vt');
    }, { wipe: 'right', dur: 0.7 });
    c.part('ball:bar', function () {
      L.block(S, pt.x - 10, pt.y, 20, ax.sy(0) - pt.y, { color: 'a1', seed: 'vb' });
    });
    c.part('ball:dot', function () {
      L.disc(S, pt.bx, pt.by, BR, { color: 'a1', seed: 'vd' });
    });
    c.part('ball:num', function () {
      L.num(S, fmt(lv, 1), 960, 290, { size: 190 });
    });
    c.part('tloss', function () {
      L.term(S, 'loss', 960, 470, { size: 64 });
    });
  }

  /* ---------------------------------------------------------------- scene "fixed": wrong guess with constant stride 3 */
  function fixed(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, MAIN_AX));
    var pts = curvePts(loss, -2.4, 6.4, ax, 96), kv = c.v('k', 0);
    c.part('plot:axes', function () { L.axes(S, PBOX, MAIN_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'fc' }); });
    c.part('plot:floor', function () {
      drawFloorMark(S, ax, WMIN, LMIN, 'ff');
      L.label(S, 'floor', ax.sx(WMIN), ax.sy(LMIN) - 66, { size: 52, caps: false });
    });
    c.part('hop:trail', function () { drawHopTrail(S, FIXED, kv, pts, -2.4, 6.4, 165, 'ft'); });
    c.part('hop:ball', function () { drawHopper(S, FIXED, kv, pts, -2.4, 6.4, 165, 'fb'); });
    c.part('hop:stride', function () {
      L.label(S, 'stride = ' + fmt(STRIDE, 0), 960, 260, { size: 84, caps: false });
      L.dim(S, ax.sx(FIXED[1]), 820, ax.sx(FIXED[0]), 820, fmt(STRIDE, 0), { side: 1, off: 28, size: 50, seed: 'fsd' });
    });
  }

  /* ---------------------------------------------------------------- scene "slope": predict -> rise/run -> gradient */
  function slope(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, MAIN_AX));
    var pts = curvePts(loss, -2.4, 6.4, ax, 96), w = c.v('w', W0);
    var pt = ballAt(pts, w, -2.4, 6.4, BR), g = grad(w);
    c.part('plot:axes', function () { L.axes(S, PBOX, MAIN_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'sc' }); });
    c.part('tri', function () {
      var x0 = ax.sx(W0 - 1), y0 = ax.sy(loss(W0) - grad(W0)), x1 = ax.sx(W0), y1 = ax.sy(loss(W0));
      L.line(S, x0, y0, x1, y0, { color: 'a1', w: 'thin', seed: 'sth' });
      L.line(S, x1, y0, x1, y1, { color: 'a1', w: 'thin', seed: 'stv' });
      L.angle(S, x1, y0, 90, 180, { r: 28, right: true, color: 'a1', seed: 'sta' });
      L.num(S, fmt(1, 0), (x0 + x1) / 2, y0 + 54, { size: 54 });
      L.num(S, fmt(grad(W0), 0), x1 + 44, (y0 + y1) / 2, { size: 54, anchor: 'start' });
    }, { wipe: 'right', dur: 0.7 });
    c.part('ball:bar', function () {
      L.block(S, pt.x - 10, pt.y, 20, ax.sy(0) - pt.y, { color: 'a1', seed: 'sbb' });
    });
    c.part('ball:tan', function () { drawTangent(S, pt, 185, 'sbt'); }, { wipe: 'right', dur: 0.7 });
    c.part('ball:dot', function () { L.disc(S, pt.bx, pt.by, BR, { color: 'a1', seed: 'sbd' }); });
    c.part('ball:num', function () {
      var gs = Math.abs(g) < 0.05 ? fmt(0, 0) : fmt(g, 1);
      L.label(S, 'gradient', 960, 210, { size: 52, caps: false });
      L.num(S, gs, 960, 340, { size: 190 });
    });
    c.part('tgrad', function () { L.term(S, 'gradient', 960, 310, { size: 68 }); });
  }

  /* ---------------------------------------------------------------- scene "steps": learning rate + 3 hand steps + settle */
  function steps(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, MAIN_AX));
    var pts = curvePts(loss, -2.4, 6.4, ax, 96), kv = c.v('k', 0);
    var idx = kv <= 1 ? 0 : kv <= 2 ? 1 : 2;
    var wFrom = DESCENT[idx], wTo = DESCENT[idx + 1], g = grad(wFrom), stp = LR * g;
    c.part('plot:axes', function () { L.axes(S, PBOX, MAIN_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'stc' }); });
    c.part('hop:trail', function () { drawHopTrail(S, DESCENT, kv, pts, -2.4, 6.4, 85, 'stt'); });
    c.part('hop:arrow', function () {
      var yLane = 816;
      L.arrow(S, ax.sx(wFrom), yLane, ax.sx(wTo) + 10, yLane, { color: 'a1', w: 8, seed: 'sta' });
    });
    c.part('hop:ball', function () { drawHopper(S, DESCENT, kv, pts, -2.4, 6.4, 85, 'stb'); });
    c.part('rate:val', function () {
      L.label(S, 'α = ' + fmt(LR, 1), 960, 195, { size: 74, caps: false });
    });
    c.part('rate:term', function () {
      L.term(S, 'learning rate', 960, 340, { size: 66 });
    });
    c.part('calc', function () {
      var stStr = stp < 1 ? fmt(stp, 1) : fmt(stp, 0);
      L.label(S, fmt(g, 0) + ' × ' + fmt(LR, 1) + ' = ' + stStr, 960, 315, { size: 86, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "left": second case from left wall (w = 0) */
  function left(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, MAIN_AX));
    var pts = curvePts(loss, -2.4, 6.4, ax, 96), kv = c.v('k', 0);
    c.part('plot:axes', function () { L.axes(S, PBOX, MAIN_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'lc' }); });
    c.part('tri', function () {
      var x0 = ax.sx(WLEFT), y0 = ax.sy(loss(WLEFT)), x1 = ax.sx(WLEFT + 1), y1 = ax.sy(loss(WLEFT) + grad(WLEFT));
      L.line(S, x0, y0, x1, y1, { color: 'a1', w: 'data', seed: 'ltg' });
      L.line(S, x0, y0, x0, y1, { color: 'a1', w: 'thin', seed: 'ltv' });
      L.line(S, x0, y1, x1, y1, { color: 'a1', w: 'thin', seed: 'lth' });
      L.angle(S, x0, y1, 0, 90, { r: 28, right: true, color: 'a1', seed: 'lta' });
      L.num(S, fmt(grad(WLEFT), 0), x0 - 38, (y0 + y1) / 2, { size: 54, anchor: 'end' });
      L.num(S, fmt(1, 0), (x0 + x1) / 2, y1 + 52, { size: 54 });
    }, { wipe: 'right', dur: 0.7 });
    c.part('hop:trail', function () { drawHopTrail(S, LEFT_RUN, kv, pts, -2.4, 6.4, 140, 'lt'); });
    c.part('hop:arrow', function () {
      L.arrow(S, ax.sx(LEFT_RUN[0]), 816, ax.sx(LEFT_RUN[1]) - 10, 816, { color: 'a1', w: 8, seed: 'la' });
    });
    c.part('hop:ball', function () { drawHopper(S, LEFT_RUN, kv, pts, -2.4, 6.4, 140, 'lb'); });
    c.part('calc', function () {
      var st = LEFT_RUN[1] - LEFT_RUN[0];
      L.label(S, '−' + fmt(LR, 1) + ' × (' + fmt(grad(WLEFT), 0) + ') = +' + fmt(st, 0), 960, 300, { size: 92, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "rule": clean poster statement */
  function rule(S, c) {
    var L = F.look;
    function rx(w) { return 960 + (w - WMIN) * 165; }
    function ry(l) { return 760 - (l - LMIN) * 58; }
    var pts = Geo.fn(loss, -1.6, 5.6, 90).map(function (p) { return [rx(p[0]), ry(p[1])]; });
    var pt = ballAt(pts, 5, -1.6, 5.6, 28);
    var pTo = ballAt(pts, 3.5, -1.6, 5.6, 28);
    c.part('curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'rc' }); });
    c.part('step:tan', function () { drawTangent(S, pt, 200, 'rt'); }, { wipe: 'right', dur: 0.7 });
    c.part('step:arrow', function () {
      L.arrow(S, pt.bx - 20, pt.by + 160, pTo.bx + 20, pt.by + 160, { color: 'a1', w: 12, seed: 'ra' });
    }, { wipe: 'left', dur: 0.7 });
    c.part('step:ball', function () { L.disc(S, pt.bx, pt.by, 28, { color: 'a1', seed: 'rb' }); });
  }

  /* ---------------------------------------------------------------- scene "formula": symbol = picture = word */
  var FS = 146, FY = 540, PICY = 245, TERMY = 775;
  var FTOK = ['w_{\\text{new}}', '=', 'w', '-', '\\alpha', '\\nabla', 'L'];
  var FKEY = ['new', 'eq', 'w', 'minus', 'alpha', 'nabla', 'L'];
  function miniBowl(S, x, y, wVal, showBar, showTri, showHop) {
    var L = F.look;
    function mx(w) { return x + (w - 2) * 44; }
    function my(l) { return y + 86 - (l - 2) * 18; }
    var pts = Geo.fn(loss, -1.2, 5.2, 48).map(function (p) { return [mx(p[0]), my(p[1])]; });
    var pt = ballAt(pts, wVal, -1.2, 5.2, 16);
    if (showBar) L.block(S, pt.x - 8, pt.y, 16, my(0) - pt.y, { color: 'a1', seed: 'mb' });
    if (showTri) {
      var x0 = mx(wVal - 1.2), y0 = my(loss(wVal) - grad(wVal) * 1.2), x1 = mx(wVal), y1 = my(loss(wVal));
      L.line(S, x0, y0, x1, y0, { color: 'a1', w: 5, seed: 'mth' });
      L.line(S, x1, y0, x1, y1, { color: 'a1', w: 5, seed: 'mtv' });
      drawTangent(S, pt, 95, 'mt');
    }
    if (showHop) {
      var p1 = ballAt(pts, 3.0, -1.2, 5.2, 16);
      var tr = K.trail(function (t) { var hp = K.hop([pt.bx, pt.by], [p1.bx, p1.by], t, 65); return [hp.x, hp.y]; }, 1, 22);
      L.path(S, tr, { color: 'a1', w: 5, dash: [10, 8], seed: 'mht' });
      L.disc(S, p1.bx, p1.by, 16, { color: 'a1', seed: 'mhb' });
    }
    L.path(S, pts, { color: 'a2', w: 6, seed: 'mc' });
    L.disc(S, pt.bx, pt.by, 16, { color: 'a1', hollow: !!showHop, seed: 'md' });
  }
  function miniFormula(S, k, x, y) {
    var L = F.look;
    if (k === 'loss') miniBowl(S, x, y, 4.6, true, false, false);
    else if (k === 'grad') miniBowl(S, x, y, 4.6, false, true, false);
    else if (k === 'alpha') {
      L.arrow(S, x + 130, y - 30, x - 130, y - 30, { color: 'a2', w: 8, seed: 'maf' });
      L.arrow(S, x + 65, y + 32, x - 65, y + 32, { color: 'a1', w: 12, seed: 'mas' });
    } else if (k === 'minus') {
      L.disc(S, x, y, 16, { color: 'a2', seed: 'mmd' });
      L.arrow(S, x - 140, y, x - 36, y, { color: 'a1', w: 10, seed: 'mml' });
      L.arrow(S, x + 140, y, x + 36, y, { color: 'a1', w: 10, seed: 'mmr' });
    } else if (k === 'new') miniBowl(S, x, y, 4.6, false, false, true);
  }
  function formula(S, c) {
    var L = F.look, row = L.eqRow(S, FTOK, 960, FY, { size: FS }), boxes = {};
    FKEY.forEach(function (k, i) { boxes[k] = row[i].box; });
    var gradBox = L.union(boxes.nabla, boxes.L);
    var mBoxes = { loss: boxes.L, grad: gradBox, alpha: boxes.alpha, minus: boxes.minus, new: boxes.new };
    var at = {
      loss: clamp(boxes.L.cx, 380, 1460),
      grad: clamp(gradBox.cx, 380, 1460),
      alpha: clamp(boxes.alpha.cx, 380, 1540),
      minus: clamp(boxes.minus.cx, 380, 1540),
      new: clamp(boxes.new.cx, 400, 1540)
    };
    var fTerms = { loss: 'loss', grad: 'gradient', alpha: 'learning rate' };
    ['loss', 'grad', 'alpha', 'minus', 'new'].forEach(function (k) {
      c.part('eq:m:' + k, function () { L.mark(S, mBoxes[k], { pad: 14, seed: 'fm' + k }); });
      c.part('eq:p:' + k, function () { miniFormula(S, k, at[k], PICY); });
    });
    c.part('eq:t:new', function () { row[0].draw(); });
    c.part('eq:t:eq', function () { row[1].draw(); });
    c.part('eq:t:w', function () { row[2].draw(); });
    c.part('eq:t:minus', function () { row[3].draw(); });
    c.part('eq:t:alpha', function () { row[4].draw(); });
    c.part('eq:t:grad', function () { row[5].draw(); });
    c.part('eq:t:loss', function () { row[6].draw(); });
    ['loss', 'grad', 'alpha'].forEach(function (k) {
      c.part('eq:n:' + k, function () { L.term(S, fTerms[k], at[k], TERMY, { size: 58 }); });
    });
  }

  /* ---------------------------------------------------------------- scene "explode": alpha = 2.5 diverges */
  function explode(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, EXPL_AX));
    var pts = curvePts(loss, -6, 11.5, ax, 100), kv = c.v('k', 0), lrv = c.v('lr', LR);
    var n = BOOM.length - 1, st = K.steps(kv, n);
    var curW = kv >= n ? BOOM[n] : BOOM[st.i] + (BOOM[st.i + 1] - BOOM[st.i]) * Math.min(1, st.u / 0.8);
    var curLoss = loss(curW);
    c.part('plot:axes', function () { L.axes(S, PBOX, EXPL_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'ec' }); });
    c.part('hop:trail', function () { drawHopTrail(S, BOOM, kv, pts, -6, 11.5, 48, 'et'); });
    c.part('hop:ball', function () { drawHopper(S, BOOM, kv, pts, -6, 11.5, 48, 'eb'); });
    c.part('rate', function () {
      L.label(S, 'α = ' + fmt(lrv, 1), 860, 175, { size: 68, caps: false });
    });
    c.part('lossnum', function () {
      var lStr = Math.abs(curLoss - Math.round(curLoss)) < 0.05 ? fmt(curLoss, 0) : fmt(curLoss, 1);
      L.label(S, 'loss', 860, 236, { size: 44, caps: false });
      L.num(S, lStr, 860, 305, { size: 112 });
    });
  }

  /* ---------------------------------------------------------------- scene "trap": local minimum vs deeper global minimum */
  function trap(S, c) {
    var L = F.look, ax = L.axes(S, PBOX, Object.assign({ measure: true }, TRAP_AX));
    var pts = curvePts(trapLoss, -0.7, 6.15, ax, 100), kv = c.v('k', 0);
    var n = TRAP_RUN.length - 1, st = K.steps(kv, n);
    var curW = kv >= n ? TRAP_RUN[n] : TRAP_RUN[st.i] + (TRAP_RUN[st.i + 1] - TRAP_RUN[st.i]) * st.u;
    var pt = ballAt(pts, curW, -0.7, 6.15, BR);
    c.part('plot:axes', function () { L.axes(S, PBOX, TRAP_AX); });
    c.part('plot:curve', function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'tc' }); });
    c.part('deep', function () {
      var gx = ax.sx(TR1), gy = ax.sy(trapLoss(TR1)), lx = ax.sx(TRAP_END), ly = ax.sy(trapLoss(TRAP_END));
      L.disc(S, gx, gy, 28, { color: 'a1', hollow: true, seed: 'tgd' });
      L.line(S, gx + 32, gy, lx, gy, { color: 'a1', w: 'guide', seed: 'tgg' });
      L.gap(S, lx, ly, gy, { color: 'a1', side: 1, label: fmt(trapLoss(TRAP_END) - trapLoss(TR1), 1), seed: 'tgp' });
    });
    c.part('hop:trail', function () { drawHopTrail(S, TRAP_RUN, kv, pts, -0.7, 6.15, 44, 'tt'); });
    c.part('hop:tan', function () { drawTangent(S, pt, 160, 'ttg'); });
    c.part('hop:ball', function () { drawHopper(S, TRAP_RUN, kv, pts, -0.7, 6.15, 44, 'tb'); });
    c.part('tlocal', function () {
      L.term(S, 'local minimum', ax.sx(TRAP_END), 690, { size: 58 });
    });
  }

  F.film({ id: 'descent', name: 'Gradient descent', voice: 'af_heart', shots: [
    { id: 'title', card: true, draw: card(['Finding', 'the bottom'], 270),
      say: 'Every setting gives an error; how do you find the lowest one blind?' },

    /* ---- valley: loss curve + blind local feel ---- */
    { id: 'curve', scene: 'valley', draw: valley, beats: [
      { say: 'Every setting gives a different error.', show: ['plot:axes', 'plot:curve'], focus: 'plot:curve', cam: 'wide' },
      { say: 'Slide across, and watch that error change.', show: ['ball:dot', 'ball:bar', 'ball:num'], set: { w: W0, over: 2.2, as: 'linear' }, focus: ['plot:curve', 'ball'] },
      { say: 'The books call that error height the loss.', show: 'tloss', focus: ['ball', 'tloss'], pause: 0.3 } ] },
    { id: 'blind', scene: 'valley', draw: valley, beats: [
      { say: 'You want the valley floor, at ' + w0(WMIN) + '.', hide: ['plot:axes', 'tloss', 'ball:num'], show: 'floor', focus: 'floor', cam: { on: 'floor', z: 1.55 } },
      { say: 'In the dark, you only feel the tilt under your feet.', hide: ['floor', 'ball:bar'], show: 'patch', focus: ['ball:dot', 'patch'], cam: { on: 'patch', z: 2.2 } } ] },

    /* ---- fixed: wrong guess (constant stride overshoots) ---- */
    { id: 'tryfixed', scene: 'fixed', draw: fixed, beats: [
      { say: 'Suppose you pick a fixed stride of ' + w0(STRIDE) + '.', show: ['plot:axes', 'plot:curve', 'plot:floor', 'hop:ball', 'hop:stride'], focus: ['plot:curve', 'hop'], cam: 'wide' },
      { say: 'From ' + w0(FIXED[0]) + ', one hop lands at ' + w0(FIXED[1]) + ' and drops fast.', show: 'hop:trail', set: { k: 1, over: 1.5, as: 'linear' }, focus: 'hop' } ] },
    { id: 'bounce', scene: 'fixed', draw: fixed, beats: [
      { say: 'Take that stride again, and you jump to ' + w0(FIXED[2]) + '.', set: { k: 2, over: 1.6, as: 'linear' }, focus: 'hop' },
      { say: 'You leaped straight over the bottom.', hide: ['plot:axes', 'hop:stride'], focus: ['hop:ball', 'plot:floor'], cam: { on: ['hop:ball', 'plot:floor'], z: 1.55 }, pause: 0.3 },
      { say: 'Now you just bounce back and forth forever.', show: ['plot:axes', 'hop:stride'], set: { k: 4, over: 2.2, as: 'linear' }, focus: 'hop', cam: 'wide', pause: 0.5 } ] },

    /* ---- slope: predict stop -> measure rise/run -> gradient ---- */
    { id: 'predict', scene: 'slope', draw: slope, min: 7,
      say: 'Before we fix it, what local clue tells you how big to step?',
      show: ['plot:axes', 'plot:curve', 'ball:dot'], focus: ['plot:curve', 'ball:dot'], cam: 'wide', pause: 1.4 },
    { id: 'measure', scene: 'slope', draw: slope, beats: [
      { say: 'Feel the tilt right under the ball.', hide: 'plot:axes', show: 'ball:tan', focus: ['ball:dot', 'ball:tan'], cam: { on: ['ball:dot', 'ball:tan'], z: 1.55 } },
      { say: 'Step ' + w0(1) + ' across, and the height climbs ' + w0(grad(W0)) + '.', show: 'tri', focus: ['ball:dot', 'tri'], cam: { on: ['ball:dot', 'tri'], z: 1.6 } } ] },
    { id: 'glide', scene: 'slope', draw: slope, beats: [
      { say: 'The books call that steepness the gradient.', hide: 'tri', show: ['plot:axes', 'tgrad'], focus: ['ball:tan', 'tgrad'], cam: 'wide' },
      { say: 'The loss is how high you are; the gradient is how steep it is.', show: 'ball:bar', focus: ['ball:bar', 'ball:tan'], pause: 0.3 },
      { say: 'Slide to the floor, and the slope flattens to ' + w0(grad(WMIN)) + '.', hide: ['tgrad', 'ball:bar'], show: 'ball:num', set: { w: WMIN, over: 2.4, as: 'linear' }, focus: ['ball:dot', 'ball:tan', 'ball:num'], pause: 0.5 } ] },

    /* ---- steps: learning rate + hand steps + settle ---- */
    { id: 'rate', scene: 'steps', draw: steps, beats: [
      { say: 'Shrink each step by a fraction of the slope.', show: ['plot:axes', 'plot:curve', 'hop:ball', 'rate:val'], focus: ['plot:curve', 'rate:val'], cam: 'wide' },
      { say: 'The books call that fraction the learning rate.', hide: 'plot:axes', show: 'rate:term', focus: 'rate', cam: { on: 'rate', z: 1.55 } } ] },
    { id: 'hand', scene: 'steps', draw: steps, beats: [
      { say: 'At ' + w0(DESCENT[0]) + ', slope ' + w0(grad(DESCENT[0])) + ' times a half steps ' + w0(LR * grad(DESCENT[0])) + ' to ' + w0(DESCENT[1]) + '.', hide: 'rate:term', show: ['plot:axes', 'calc', 'hop:arrow', 'hop:trail'], set: { k: 1, over: 1.6, as: 'linear' }, focus: ['hop', 'calc'], cam: 'wide' },
      { say: 'At ' + w0(DESCENT[1]) + ', slope ' + w0(grad(DESCENT[1])) + ' times a half steps ' + w0(LR * grad(DESCENT[1])) + ' to ' + w0(DESCENT[2]) + '.', set: { k: 2, over: 1.5, as: 'linear' }, focus: ['hop', 'calc'] },
      { say: 'At ' + w0(DESCENT[2]) + ', slope ' + w0(grad(DESCENT[2])) + ' times a half lands on ' + w1(DESCENT[3]) + '.', set: { k: 3, over: 1.5, as: 'linear' }, focus: ['hop', 'calc'] } ] },
    { id: 'settle', scene: 'steps', draw: steps, beats: [
      { say: 'Each hop gets smaller as the ground flattens.', hide: 'calc', set: { k: 7, over: 2.0, as: 'linear' }, focus: 'hop' },
      { say: 'So it brakes gently into the bottom at ' + w0(WMIN) + '.', hide: ['plot:axes', 'rate:val'], focus: 'hop', cam: { on: ['hop:ball', 'hop:trail'], z: 1.4 }, pause: 0.5 } ] },

    /* ---- left: second case from left wall (negative gradient) ---- */
    { id: 'leftslope', scene: 'left', draw: left, beats: [
      { say: 'What if you start on the left wall at ' + w0(WLEFT) + '?', show: ['plot:axes', 'plot:curve', 'hop:ball'], focus: ['plot:curve', 'hop:ball'], cam: 'wide' },
      { say: 'Going ' + w0(1) + ' right drops ' + w0(-grad(WLEFT)) + ', so the gradient is ' + w0(grad(WLEFT)) + '.', hide: 'plot:axes', show: 'tri', focus: ['hop:ball', 'tri'], cam: { on: ['hop:ball', 'tri'], z: 1.85 } } ] },
    { id: 'leftstep', scene: 'left', draw: left, beats: [
      { say: 'Subtracting that minus slope flips the step to plus ' + w0(LEFT_RUN[1] - LEFT_RUN[0]) + '.', hide: 'tri', show: ['plot:axes', 'calc'], focus: ['hop:ball', 'calc'], cam: 'wide' },
      { say: 'So from ' + w0(LEFT_RUN[0]) + ' you hop right to ' + w0(LEFT_RUN[1]) + '.', show: ['hop:arrow', 'hop:trail'], set: { k: 1, over: 1.5, as: 'linear' }, focus: ['hop', 'calc'] },
      { say: 'Either side walks straight downhill toward ' + w0(WMIN) + '.', hide: 'calc', set: { k: 6, over: 2.0, as: 'linear' }, focus: 'hop', pause: 0.5 } ] },

    /* ---- rule ---- */
    { id: 'rule', scene: 'rule', draw: rule,
      say: 'So gradient descent steps opposite the slope, scaled by how steep it is.',
      show: ['curve', 'step:ball', 'step:tan', 'step:arrow'], focus: ['curve', 'step'], cam: 'wide', pause: 0.4 },

    /* ---- formula: symbol = picture = word ---- */
    { id: 'formula1', scene: 'formula', draw: formula, beats: [
      { say: 'Here is the same rule in symbols.', show: 'eq:t', focus: 'eq:t', cam: 'wide' },
      { say: 'w is where you stand, and L is the height: the loss.', show: ['eq:m:loss', 'eq:p:loss', 'eq:n:loss'], focus: ['eq:t:w', 'eq:t:loss', 'eq:m:loss', 'eq:p:loss', 'eq:n:loss'] } ] },
    { id: 'formula2', scene: 'formula', draw: formula, beats: [
      { say: 'Nabla L is how steep the bowl is: the gradient.', hide: ['eq:m:loss', 'eq:p:loss', 'eq:n:loss'], show: ['eq:m:grad', 'eq:p:grad', 'eq:n:grad'], focus: ['eq:t:grad', 'eq:t:loss', 'eq:m:grad', 'eq:p:grad', 'eq:n:grad'] },
      { say: 'Alpha is the step fraction: the learning rate.', hide: ['eq:m:grad', 'eq:p:grad', 'eq:n:grad'], show: ['eq:m:alpha', 'eq:p:alpha', 'eq:n:alpha'], focus: ['eq:t:alpha', 'eq:m:alpha', 'eq:p:alpha', 'eq:n:alpha'] } ] },
    { id: 'formula3', scene: 'formula', draw: formula, beats: [
      { say: 'The minus sign aims every step downhill.', hide: ['eq:m:alpha', 'eq:p:alpha', 'eq:n:alpha'], show: ['eq:m:minus', 'eq:p:minus'], focus: ['eq:t:minus', 'eq:m:minus', 'eq:p:minus'] },
      { say: 'Subtract that from w, and you land on w new.', hide: ['eq:m:minus', 'eq:p:minus'], show: ['eq:m:new', 'eq:p:new'], focus: ['eq:t', 'eq:m:new', 'eq:p:new'], pause: 0.6 } ] },

    /* ---- break 1: learning rate too large ---- */
    { id: 'bigrate', scene: 'explode', draw: explode, beats: [
      { say: 'Now push the learning rate too high.', show: ['plot:axes', 'plot:curve', 'hop:ball', 'rate'], focus: ['plot:curve', 'rate'], cam: 'wide' },
      { say: 'Turn alpha up from ' + w1(LR) + ' to ' + w1(LR_BIG) + '.', hide: 'plot:axes', set: { lr: LR_BIG, over: 1.3, as: 'spring' }, focus: 'rate', cam: { on: 'rate', z: 1.65 } } ] },
    { id: 'diverge', scene: 'explode', draw: explode, beats: [
      { say: 'At ' + w0(BOOM[0]) + ', one giant leap overshoots to ' + w0(BOOM[1]) + '.', show: ['plot:axes', 'hop:trail', 'lossnum'], set: { k: 1, over: 1.6, as: 'linear' }, focus: ['hop', 'lossnum'], cam: 'wide' },
      { say: 'The next leaps wider still, to ' + w0(BOOM[2]) + '.', set: { k: 2, over: 1.7, as: 'linear' }, focus: ['hop', 'lossnum'] },
      { say: 'Instead of settling, the loss explodes.', hide: 'plot:axes', focus: ['hop:ball', 'lossnum'], cam: { on: ['hop:ball', 'lossnum', 'rate'], z: 1.35 }, pause: 0.5 } ] },

    /* ---- break 2: local minimum trap ---- */
    { id: 'stuck', scene: 'trap', draw: trap, beats: [
      { say: 'Real landscapes are not always one smooth bowl.', show: ['plot:axes', 'plot:curve', 'hop:ball'], focus: 'plot:curve', cam: 'wide' },
      { say: 'Start on the right, and descent walks neatly down.', show: ['hop:trail', 'hop:tan'], set: { k: TRAP_RUN.length - 1, over: 2.2, as: 'linear' }, focus: 'hop' },
      { say: 'When the ground goes flat, the steps stop.', hide: 'plot:axes', show: 'tlocal', focus: ['hop:ball', 'hop:tan', 'tlocal'], cam: { on: ['hop:ball', 'hop:tan', 'tlocal'], z: 1.65 } } ] },
    { id: 'missed', scene: 'trap', draw: trap, beats: [
      { say: 'You found a local minimum, where the slope is ' + w0(0) + '.', show: 'plot:axes', focus: ['hop:ball', 'tlocal'], cam: 'wide' },
      { say: 'So you miss the deeper valley across the ridge.', hide: 'tlocal', show: 'deep', focus: ['deep', 'plot:curve'], pause: 0.6 } ] },

    { id: 'end', card: true, draw: card(['Gradient', 'descent'], 260),
      say: 'That is gradient descent: step opposite the slope, scaled by how steep it is.' }
  ] });
})();
