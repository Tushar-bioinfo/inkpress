/* brief
question:  how do you find the lowest point of a valley you cannot see?
wrong:     take equal steps downhill. On the plot the ball hops 7 -> 4 -> 1 -> 4 -> 1: it jumps past the bottom and
           bounces forever, never settling.
toy:       the valley L(w) = (w - 3)^2, start at w = 7. Slope there 2(w - 3) = 8. Step = 0.25 x slope:
           7 -> 5 -> 4 -> 3.5 -> 3.25 (steps 2, 1, 0.5, 0.25). Second case from the other side: w = -1, slope -8,
           step +2: -1 -> 1 -> 2 -> 2.5 -> 2.75.
picture:   a pink ball hopping down a violet valley, each hop shorter than the one before, dashed arcs behind it.
moments:   fog: only the ground under the ball is drawn, then the whole valley appears.
           fixed: the ball overshoots and bounces between 4 and 1 forever.
           slope: the slope triangle (one across, eight down), then the ball slides and the tangent flattens to 0.
           rule: the hops shrink, 2, 1, half, quarter, and the ball settles near the bottom.
           formula: each symbol lit with its small picture above and its term below.
           other side: the same line walks the ball in from the left.
           break: learning rate 1.1, every hop lands higher, the loss under each mark grows 16, 23, 33, 48.
terms:     parameter (the setting, w), loss (the height, L), gradient (the slope, nabla L), learning rate (the share
           of the slope you step, eta)
breaks:    a learning rate too big: steps overshoot more each time and the loss climbs.
remember:  feel the slope, step against it, a small share at a time.
inks:      violet = the valley and the axes; pink = you (ball, tangent, steps, trail).
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, K = F.kit, G = F.geo;

  function f(w) { return (w - 3) * (w - 3); }
  function g(w) { return 2 * (w - 3); }
  function dec(v) { for (var d = 0; d < 4; d++) { if (Math.abs(Math.round(v * Math.pow(10, d)) / Math.pow(10, d) - v) < 1e-9) return d; } return 3; }
  function nf(v) { return fmt(v, dec(v)); }
  function sp(v) { return words(nf(v)); }

  var W0 = 7, ETA = 0.25, FIX = 3, WL = -1, ETA_BIG = 1.1;
  var PATH = K.sim(W0, function (w) { return w - ETA * g(w); }, 4);              // 7, 5, 4, 3.5, 3.25
  var FIXP = K.sim(W0, function (w) { return w - FIX * Math.sign(g(w)); }, 4);   // 7, 4, 1, 4, 1
  var LEFT = K.sim(WL, function (w) { return w - ETA * g(w); }, 4);              // -1, 1, 2, 2.5, 2.75
  var BIG = K.sim(W0, function (w) { return w - ETA_BIG * g(w); }, 3);           // 7, -1.8, 8.76, -3.912
  var STEP0 = ETA * g(W0), STEP1 = ETA * g(PATH[1]);
  var SL = g(WL), SLSTEP = -ETA * SL;
  var R = 24;

  var BOX = G.box(200, 160, 1520, 760);
  var AXO = { x: { dom: [-1.5, 9], ticks: [0, 3, 6], label: 'w' }, y: { dom: [0, 20], ticks: [0, 10, 20], label: 'L' } };
  var AXW = { x: { dom: [-5, 10.5], ticks: [-3, 3, 9], label: 'w' }, y: { dom: [0, 50], ticks: [0, 20, 40], label: 'L' } };

  function curvePts(ax, w0, w1) { return G.fn(f, w0, w1, 90).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; }); }
  function frame(ax) { return { kx: ax.sx(1) - ax.sx(0), ky: ax.sy(0) - ax.sy(1) }; }
  function normal(ax, w) {
    var k = frame(ax), tx = k.kx, ty = -k.ky * g(w), l = Math.sqrt(tx * tx + ty * ty);
    return [ty / l, -tx / l];
  }
  function contact(ax, w) { return [ax.sx(w), ax.sy(f(w))]; }
  function ballAt(ax, w) { var p = contact(ax, w), n = normal(ax, w); return [p[0] + n[0] * R, p[1] + n[1] * R]; }
  function hopPt(ax, path, k, e, lift) {
    var a = ballAt(ax, path[k]), b = ballAt(ax, path[k + 1]);
    var h = lift[0] + lift[1] * Math.abs(b[0] - a[0]);
    return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e - h * 4 * e * (1 - e)];
  }
  function state(path, n) {
    var last = path.length - 1, i = Math.floor(n), u = n - i;
    if (i >= last) { i = last; u = 0; }
    return { i: i, e: F.filmEase(u), last: last };
  }
  /* the mover and what it leaves behind: dashed arcs of the hops done, a small mark at each landing */
  function walker(S, c, ax, path, n, lift, pre, opts) {
    var L = F.look, st = state(path, n);
    c.part(pre + ':trail', function () {
      for (var k = 0; k < st.i; k++) {
        var pts = [];
        for (var j = 0; j <= 24; j++) pts.push(hopPt(ax, path, k, j / 24, lift));
        L.path(S, pts, { color: 'a1', w: 5, seed: 'arc' + k });
      }
      if (st.i < st.last && st.e > 0.01) {
        var cur = [];
        for (var m = 0; m <= 24; m++) cur.push(hopPt(ax, path, st.i, st.e * m / 24, lift));
        L.path(S, cur, { color: 'a1', w: 5, seed: 'arc' + st.i });
      }
      for (var q = 0; q <= st.i; q++) {
        var p = contact(ax, path[q]);
        L.disc(S, p[0], p[1], 12, { color: 'a1', seed: 'lm' + q });
      }
      if (opts && opts.labels) {
        for (var r = 1; r <= st.i; r++) {
          var pc = contact(ax, path[r]), nn = normal(ax, path[r]);
          var lx = pc[0] - nn[0] * 90, ly = pc[1] - nn[1] * 90;
          if (lx < BOX.x + 120) { lx = pc[0] + 110; ly = pc[1] + 40; }
          L.label(S, fmt(f(path[r]), 0), lx, ly, { size: 52 });
        }
        var p0 = contact(ax, path[0]), n0 = normal(ax, path[0]);
        L.label(S, fmt(f(path[0]), 0), p0[0] - n0[0] * 90, p0[1] - n0[1] * 90, { size: 52 });
      }
    });
    c.part(pre + ':ball', function () {
      var b = st.i < st.last ? hopPt(ax, path, st.i, st.e, lift) : ballAt(ax, path[st.i]);
      L.disc(S, b[0], b[1], R, { color: 'a1', seed: 'ball' });
    });
  }
  function eqStep(w) { return fmt(ETA, 2) + ' \\times ' + nf(g(w)) + ' = ' + nf(ETA * g(w)); }

  /* scene fog: the ball and only the ground under it, then the whole valley */
  function fog(S, c) {
    var L = F.look, ax = L.axes(S, BOX, Object.assign({ measure: true }, AXO));
    c.part('axes', function () { L.axes(S, BOX, AXO); });
    c.part('curve', function () { L.path(S, curvePts(ax, -1.2, 7.4), { color: 'a2', w: 'data', seed: 'valley' }); }, { wipe: 'right', dur: 1.4 });
    c.part('patch', function () { L.path(S, curvePts(ax, 6.55, 7.4), { color: 'a2', w: 'data', seed: 'patch' }); });
    c.part('q', function () { L.num(S, '?', ax.sx(3), ax.sy(4), { size: 220 }); });
    c.part('me', function () { var b = ballAt(ax, W0); L.disc(S, b[0], b[1], R, { color: 'a1', seed: 'ball' }); });
    c.part('tw', function () { L.term(S, 'parameter', ax.sx(3), ax.sy(15)); });
    c.part('tl', function () { L.term(S, 'loss', ax.sx(3), ax.sy(15)); });
  }

  /* scene fixed: equal steps of three, the ball bounces between 4 and 1 */
  function fixed(S, c) {
    var L = F.look, ax = L.axes(S, BOX, Object.assign({ measure: true }, AXO)), n = c.v('n', 0);
    c.part('axes', function () { L.axes(S, BOX, AXO); });
    c.part('curve', function () { L.path(S, curvePts(ax, -1.2, 7.4), { color: 'a2', w: 'data', seed: 'valley' }); });
    c.part('size', function () {
      L.dim(S, ax.sx(FIXP[0]), ax.sy(19), ax.sx(FIXP[1]), ax.sy(19), fmt(FIX, 0), { side: -1, size: 64 });
    }, { wipe: 'left', dur: 0.8 });
    walker(S, c, ax, FIXP, n, [40, 0.2], 'me');
  }

  /* scene slope: the tangent under the ball, the slope triangle, the ball slides and the slope goes to zero */
  function slope(S, c) {
    var L = F.look, ax = L.axes(S, BOX, Object.assign({ measure: true }, AXO)), u = c.v('u', W0), k = frame(ax);
    var s = g(u), dw = 200 / Math.sqrt(k.kx * k.kx + k.ky * k.ky * s * s);
    c.part('curve', function () { L.path(S, curvePts(ax, -1.2, 7.4), { color: 'a2', w: 'data', seed: 'valley' }); });
    c.part('tri', function () {
      var x0 = ax.sx(u - 1), x1 = ax.sx(u), yb = ax.sy(f(u) - s), yt = ax.sy(f(u));
      L.poly(S, [[x0, yb], [x1, yb], [x1, yt]], { color: 'a1', tone: 0.35, seed: 'tri' });
      L.dim(S, x0, yb, x1, yb, '1', { side: -1, size: 56 });
      L.dim(S, x1, yb, x1, yt, fmt(s, 0), { side: -1, size: 56, off: 60 });
    }, { wipe: 'down', dur: 0.8 });
    c.part('me:tan', function () {
      L.line(S, ax.sx(u - dw), ax.sy(f(u) - s * dw), ax.sx(u + dw), ax.sy(f(u) + s * dw), { color: 'a1', w: 'thin', seed: 'tan' });
    });
    c.part('me:ball', function () { var b = ballAt(ax, u); L.disc(S, b[0], b[1], R, { color: 'a1', seed: 'ball' }); });
    c.part('snum', function () {
      var nb = L.num(S, fmt(s, 0), ax.sx(3), ax.sy(16.5), { size: 220 });
      L.label(S, 'slope', ax.sx(3), nb.b + 50, { size: 48 });
    });
    c.part('tg', function () { L.term(S, 'gradient', ax.sx(3), ax.sy(10)); });
  }

  /* scene rule: step = 0.25 x slope, the hops shrink and the ball settles */
  function rule(S, c) {
    var L = F.look, ax = L.axes(S, BOX, Object.assign({ measure: true }, AXO)), n = c.v('n', 0);
    var st = state(PATH, n), wk = PATH[Math.min(st.i, PATH.length - 1)];
    c.part('axes', function () { L.axes(S, BOX, AXO); });
    c.part('curve', function () { L.path(S, curvePts(ax, -1.2, 7.4), { color: 'a2', w: 'data', seed: 'valley' }); });
    c.part('calc', function () { L.eq(S, eqStep(wk), ax.sx(2.6), ax.sy(17.6), { size: 90 }); });
    c.part('tlr', function () { L.term(S, 'learning rate', ax.sx(2.6), ax.sy(14.2)); });
    walker(S, c, ax, PATH, n, [40, 0.2], 'me');
  }

  /* scene formula: each symbol with its small picture above and its term below */
  function formula(S, c) {
    var L = F.look, Y = 520;
    var row = L.eqRow(S, ['w', '\\leftarrow', 'w', '-', '\\eta', '\\nabla L(w)'], 960, Y, { size: 140, gap: 34 });
    var PY = Y - 230, TY = Y + 190;
    c.part('lhs:sym', function () { row[0].draw(); row[1].draw(); });
    c.part('w:sym', function () { row[2].draw(); });
    c.part('w:pic', function () {
      var x = row[2].box.cx;
      L.line(S, x - 90, PY + 30, x + 90, PY + 30, { color: 'a2', w: 'thin', seed: 'wl' });
      L.disc(S, x, PY + 6, 20, { color: 'a1', seed: 'wd' });
    });
    c.part('w:term', function () { L.term(S, 'parameter', row[2].box.cx, TY); });
    c.part('minus:sym', function () { row[3].draw(); });
    c.part('minus:pic', function () { var x = row[3].box.cx; L.arrow(S, x + 70, PY, x - 70, PY, { color: 'a1' }); });
    c.part('eta:sym', function () { row[4].draw(); });
    c.part('eta:pic', function () {
      var x = row[4].box.cx;
      L.cells(S, x - 98, PY - 22, 4, 1, 44, { gap: 6, color: 'a1', fill: function (cc) { return cc === 0 ? null : { tone: 0.3 }; } });
    });
    c.part('eta:term', function () { L.term(S, 'learning rate', row[4].box.cx, TY + 110); });
    c.part('grad:sym', function () { row[5].draw(); });
    c.part('grad:pic', function () {
      var x = row[5].box.cx;
      L.poly(S, [[x - 50, PY + 40], [x + 50, PY + 40], [x + 50, PY - 60]], { color: 'a1', tone: 0.35, seed: 'gp' });
      L.line(S, x - 90, PY + 80, x + 90, PY - 100, { color: 'a1', w: 'thin', seed: 'gl' });
    });
    c.part('grad:term', function () { L.term(S, 'gradient', row[5].box.cx, TY); });
    c.part('lhs:nums', function () {
      L.eq(S, nf(PATH[1]) + ' = ' + nf(W0) + ' - ' + fmt(ETA, 2) + ' \\times ' + nf(g(W0)), 960, Y + 230, { size: 110 });
    });
  }

  /* scene other: the same rule from the left side of the valley */
  function other(S, c) {
    var L = F.look, ax = L.axes(S, BOX, Object.assign({ measure: true }, AXO)), n = c.v('n', 0);
    c.part('axes', function () { L.axes(S, BOX, AXO); });
    c.part('curve', function () { L.path(S, curvePts(ax, -1.2, 7.4), { color: 'a2', w: 'data', seed: 'valley' }); });
    c.part('calc:g', function () { L.eq(S, '\\nabla L = ' + nf(SL), ax.sx(3.4), ax.sy(18.6), { size: 90 }); });
    c.part('calc:s', function () {
      L.eq(S, '-' + fmt(ETA, 2) + ' \\times (' + nf(SL) + ') = +' + nf(SLSTEP), ax.sx(3.4), ax.sy(15), { size: 90 });
    });
    walker(S, c, ax, LEFT, n, [25, 0.15], 'me');
  }

  /* scene break: learning rate 1.1, each hop lands higher, the loss under each mark grows */
  function brk(S, c) {
    var L = F.look, ax = L.axes(S, BOX, Object.assign({ measure: true }, AXW)), n = c.v('n', 0);
    c.part('axes', function () { L.axes(S, BOX, AXW); });
    c.part('curve', function () { L.path(S, curvePts(ax, -4, 10), { color: 'a2', w: 'data', seed: 'valley2' }); });
    c.part('eta', function () { L.eq(S, '\\eta = ' + fmt(ETA_BIG, 1), ax.sx(3), ax.sy(11.5), { size: 90 }); });
    walker(S, c, ax, BIG, n, [30, 0.12], 'me', { labels: true });
  }

  F.film({ id: 'descent', name: 'Gradient descent', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How do you find the bottom of a valley you cannot see?',
      draw: function (S) { F.look.card(S, ['Finding', 'the bottom']); } },

    { id: 'fog', scene: 'valley', draw: fog, beats: [
      { say: 'Picture yourself on a hillside in thick fog.', show: ['me', 'patch'], focus: ['me', 'patch'], cam: { on: ['me', 'patch'], z: 1.8 } },
      { say: 'You can feel only the ground under your feet.', focus: 'patch' },
      { say: 'Somewhere below is the lowest point, but you cannot see it.', show: 'q', focus: 'q', cam: 'wide', pause: 0.4 } ] },
    { id: 'reveal', scene: 'valley', draw: fog, beats: [
      { say: 'Lift the fog, and this is the valley.', hide: ['q', 'patch'], show: 'curve', focus: ['curve', 'me'] },
      { say: 'Across is a setting you can turn, called w.', show: 'axes', focus: 'axes' },
      { say: 'The books call such a setting a parameter.', show: 'tw', focus: 'tw' } ] },
    { id: 'loss', scene: 'valley', draw: fog, beats: [
      { say: 'Up is how wrong that setting makes you.', hide: 'tw', focus: ['axes', 'curve'] },
      { say: 'The books call this height the loss.', show: 'tl', focus: 'tl', pause: 0.6 } ] },

    { id: 'equal', scene: 'fixed', draw: fixed, beats: [
      { say: 'A first guess: take equal steps downhill.', show: ['axes', 'curve', 'me'], focus: 'me', cam: 'wide' },
      { say: 'Say each step is ' + words(fmt(FIX, 0)) + ' across.', show: 'size', focus: 'size' },
      { say: 'Step once, and you are lower.', set: { n: { to: 1, over: 1.2 } }, focus: 'me' },
      { say: 'Step again, and you fly past the bottom.', set: { n: { to: 2, over: 1.2 } }, pause: 0.3 } ] },
    { id: 'bounce', scene: 'fixed', draw: fixed, beats: [
      { say: 'Now downhill points back, so you step back.', hide: 'size', set: { n: { to: 3, over: 1.2 } } },
      { say: 'And past the bottom again, the other way.', set: { n: { to: 4, over: 1.2 } } },
      { say: 'Equal steps never settle. They bounce forever.', focus: 'me:trail', pause: 0.8 } ] },

    { id: 'feel', scene: 'slope', draw: slope, beats: [
      { say: 'What your feet can feel is how steep it is.', show: ['curve', 'me'], focus: 'me', cam: 'wide' },
      { say: 'Go one across, and the ground drops ' + words(fmt(g(W0), 0)) + '.', show: 'tri', focus: 'tri', cam: { on: ['tri', 'me'], fit: 0.6 } },
      { say: 'That drop for each step across is the slope.', show: 'snum', focus: ['snum', 'tri'], cam: 'wide', pause: 0.4 } ] },
    { id: 'flatter', scene: 'slope', draw: slope, beats: [
      { say: 'Slide lower, and the ground gets flatter.', hide: 'tri', focus: ['me', 'snum'], set: { u: { to: 4.5, over: 2.2 } } },
      { say: 'At the bottom it is flat: the slope is zero.', set: { u: { to: 3, over: 1.6 } }, pause: 0.5 },
      { say: 'The books call this slope the gradient.', show: 'tg', focus: ['snum', 'tg'], pause: 0.6 } ] },

    { id: 'scale', scene: 'rule', draw: rule, beats: [
      { say: 'A better idea: let the slope set the step.', show: ['axes', 'curve', 'me'], focus: 'me', cam: 'wide' },
      { say: 'Take ' + sp(ETA) + ' of the slope, a quarter of it.', show: 'calc', focus: 'calc' },
      { say: 'A quarter of ' + sp(g(W0)) + ' is ' + sp(STEP0) + ', so step ' + sp(STEP0) + ' across.', focus: ['me', 'calc'], set: { n: { to: 1, over: 1.4, after: 0.4 } } } ] },
    { id: 'predict', scene: 'rule', draw: rule, min: 6, beats: [
      { say: 'The ground is flatter now. Will the next step be bigger, or smaller?', hide: 'calc', focus: 'me' } ] },
    { id: 'shrink', scene: 'rule', draw: rule, beats: [
      { say: 'Smaller: the slope is ' + sp(g(PATH[1])) + ', so the step is ' + sp(STEP1) + '.', show: 'calc', focus: ['me', 'calc'], set: { n: { to: 2, over: 1.2, after: 0.6 } } },
      { say: 'Then a half, then a quarter.', set: { n: { to: 4, as: 'linear', over: 2.2 } } },
      { say: 'The steps shrink as the ground flattens, and you settle.', focus: 'me', pause: 0.6 } ] },
    { id: 'rate', scene: 'rule', draw: rule, beats: [
      { say: 'That share of the slope is the learning rate.', show: 'tlr', focus: ['calc', 'tlr'], pause: 0.6 } ] },

    { id: 'write', scene: 'formula', draw: formula, beats: [
      { say: 'Now write each step as one line.', show: ['lhs:sym', 'w:sym', 'minus:sym', 'eta:sym', 'grad:sym'], focus: 'lhs:sym' },
      { say: 'w is where you stand: the parameter.', show: ['w:pic', 'w:term'], focus: 'w' },
      { say: 'Nabla L is the slope there: the gradient.', hide: ['w:pic', 'w:term'], show: ['grad:pic', 'grad:term'], focus: 'grad' } ] },
    { id: 'write2', scene: 'formula', draw: formula, beats: [
      { say: 'Eta is the share you take: the learning rate.', hide: ['grad:pic', 'grad:term'], show: ['eta:pic', 'eta:term'], focus: 'eta' },
      { say: 'The minus sign sends you against the slope, downhill.', hide: ['eta:pic', 'eta:term'], show: 'minus:pic', focus: 'minus' },
      { say: sp(W0) + ' minus a quarter of ' + sp(g(W0)) + ' gives ' + sp(PATH[1]) + '.', hide: 'minus:pic', show: 'lhs:nums', focus: 'lhs:nums', pause: 0.6 } ] },

    { id: 'left', scene: 'other', draw: other, beats: [
      { say: 'Now test it from the other side of the valley.', show: ['axes', 'curve', 'me'], focus: 'me', cam: 'wide' },
      { say: 'Here the slope is ' + sp(SL) + '.', show: 'calc:g', focus: 'calc:g' },
      { say: 'Minus a quarter of that is plus ' + sp(SLSTEP) + '.', show: 'calc:s', focus: 'calc:s' },
      { say: 'So you step right, which is downhill again.', focus: ['me', 'calc'], set: { n: { to: 1, over: 1.4 } } } ] },
    { id: 'left2', scene: 'other', draw: other, beats: [
      { say: 'The same line walks you in toward the bottom.', focus: 'me', set: { n: { to: 4, as: 'linear', over: 2.4 } }, pause: 0.6 } ] },

    { id: 'big', scene: 'break', draw: brk, beats: [
      { say: 'But what if the learning rate is too big?', show: ['axes', 'curve', 'me'], focus: 'me', cam: 'wide' },
      { say: 'Try ' + sp(ETA_BIG) + ' in place of a quarter.', show: 'eta', focus: 'eta' },
      { say: 'The first step flies right over the bottom.', focus: 'me', set: { n: { to: 1, over: 1.4 } } },
      { say: 'It lands higher than where it started.', focus: 'me:trail', pause: 0.4 } ] },
    { id: 'blowup', scene: 'break', draw: brk, beats: [
      { say: 'Each step overshoots more, and the loss grows.', focus: 'me', set: { n: { to: 3, as: 'linear', over: 2.6 } } },
      { say: 'Too big a share, and you climb out of the valley.', focus: 'me:trail', pause: 0.8 } ] },

    { id: 'end', card: true, say: 'Feel the slope, step against it, a small share at a time. That is gradient descent.',
      draw: function (S) { F.look.card(S, ['Gradient', 'descent']); } }
  ] });
})();
