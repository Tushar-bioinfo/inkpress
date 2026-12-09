/*
question:  how does a model find the setting of its knob that makes it least wrong?
wrong:     "just try every setting": ten tries for one knob, a hundred for two, a thousand for three;
           drawn as a growing pile of cells, it never ends for millions of knobs
toy:       one knob w, error E(w) = (w - 3)^2 (bars 9 4 1 0 1 4 9 at w = 0..6).
           slope g(w) = 2(w - 3). rate 0.25. w: 0 -> 1.5 -> 2.25 -> 2.625
           (slope -6 -> -3 -> -1.5, error 9 -> 2.25 -> 0.5625).
           second case: start at 6, slope 6, step left to 4.5.
picture:   a ball on a bowl, feeling the tilt under it and stepping downhill
terms:     knob = weight (w), error = loss (L), tilt = gradient (dL/dw),
           step size = learning rate (eta), the whole rule = gradient descent
breaks:    rate 1 on the same bowl: from 0 it leaps to 6, then back to 0, forever
remember:  feel the slope, step against it, repeat; the steps shrink as the ground flattens
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  function E(w) { return (w - 3) * (w - 3); }
  function G(w) { return 2 * (w - 3); }
  var RATE = 0.25, BIG = 1;
  var W = [0];
  for (var i = 0; i < 3; i++) W.push(W[i] - RATE * G(W[i]));          // 0, 1.5, 2.25, 2.625
  var V0 = 6, V1 = V0 - RATE * G(V0);                                  // 6 -> 4.5
  var B1 = 0 - BIG * G(0), B2 = B1 - BIG * G(B1);                      // 0 -> 6 -> 0
  var BARS = [0, 1, 2, 3, 4, 5, 6];

  function dec(v) {
    for (var d = 0; d < 2; d++) { var s = v * Math.pow(10, d); if (Math.abs(Math.round(s) - s) < 1e-6) return d; }
    return 2;
  }
  function f(v) { return fmt(v, dec(v)); }
  function sp(v) { return words(f(v)); }

  var AX = { x: 300, y: 180, w: 1320, h: 680 };
  function axes(S, draw) {
    return F.look.axes(S, AX, {
      x: { dom: [-1, 7], ticks: [0, 3, 6], label: 'w' },
      y: { dom: [0, 10], ticks: [0, 5, 10], label: 'error' },
      measure: !draw
    });
  }
  function curvePts(A) {
    var r = Math.sqrt(10);
    return F.geo.fn(function (w) { return E(w); }, 3 - r, 3 + r, 80).map(function (p) { return [A.sx(p[0]), A.sy(p[1])]; });
  }

  // ---- intro bowl: bars become a curve ----
  function intro(S, c) {
    var L = F.look, A = axes(S, false);
    c.part('axes', function () { axes(S, true); }, { wipe: 'right', dur: 0.8 });
    BARS.forEach(function (k) {
      c.part('bar:' + k, function (q) {
        var h = (A.sy(0) - A.sy(E(k))) * F.filmEase(q * 1.4 - k * 0.06);
        L.block(S, A.sx(k) - 34, A.sy(0) - h, 68, h, { color: 'a2', seed: 'b' + k });
      }, { dur: 1.2 });
    });
    BARS.forEach(function (k) {
      c.part('bv:' + k, function () { L.num(S, fmt(E(k), 0), A.sx(k), A.sy(E(k)) - 60, { size: 72 }); });
    });
    c.part('curve', function () { L.path(S, curvePts(A), { color: 'a2', w: 'data' }); }, { wipe: 'right', dur: 1.2 });
    c.part('bottom', function (q) {
      L.disc(S, A.sx(3), A.sy(0), 20 * q, { color: 'a1' });
      L.tag(S, 'bottom', A.sx(3), A.sy(0) - 70);
    });
    c.part('term:loss', function () { L.term(S, 'loss', A.sx(-1) + 150, A.sy(10) - 20); });
    c.part('term:w', function () { L.term(S, 'weight', A.sx(7) - 80, A.sy(0) - 70); });
    c.part('ball', function (q) { L.disc(S, A.sx(0), A.sy(E(0)), 22 * q, { color: 'a1' }); });
  }

  // ---- the walking bowl, used for the toy and the second case ----
  function walker(w0, arrowTo) {
    return function (S, c) {
      var L = F.look, A = axes(S, false), w = c.v('w', w0), e = E(w), g = G(w);
      c.part('axes', function () { axes(S, true); });
      var bx = A.sx(w), by = A.sy(e);
      c.part('trail', function () {
        W.forEach(function (v) { if (v < w - 0.01) L.disc(S, A.sx(v), A.sy(E(v)), 13, { color: 'a1', tone: 0.5 }); });
      });
      c.part('arrow', function (q) {
        var x1 = A.sx(w0), y1 = A.sy(E(w0)) - 40, x2 = A.sx(arrowTo), y2 = A.sy(E(arrowTo)) - 50;
        var p = F.geo.along(x1, y1, x2, y2, Math.max(0.05, q));
        L.arrow(S, x1, y1, p[0], p[1], { color: 'a1', bend: w0 < arrowTo ? -0.2 : 0.2 });
      }, { dur: 0.8 });
      c.part('ball', function (q) { L.disc(S, bx, by, 22 * Math.min(1, q * 2), { color: 'a1' }); });
      c.part('curve', function () { L.path(S, curvePts(A), { color: 'a2', w: 'data' }); }, { wipe: 'right', dur: 1.2 });
      c.part('tan', function (q) {
        var dx = A.sx(1) - A.sx(0), dy = A.sy(g) - A.sy(0), n = Math.sqrt(dx * dx + dy * dy), k = 230 * q / n;
        L.line(S, bx - dx * k, by - dy * k, bx + dx * k, by + dy * k, { color: 'a2', w: 'data' });
      }, { dur: 0.6 });
      c.part('tri', function (q) {
        var x0 = A.sx(0), y0 = A.sy(E(0)), x1 = A.sx(1), y1 = A.sy(E(0) + G(0));
        L.poly(S, [[x0, y0], [x1, y0], [x1, y0 + (y1 - y0) * q]], { color: 'a2', tone: 0.35, seed: 'tri' });
        L.dim(S, x0, y0, x1, y0, '1', { side: 1, off: 46, size: 56 });
        L.dim(S, x1, y0, x1, y1, fmt(-G(0), 0), { side: 1, off: 46, size: 56 });
      }, { wipe: 'down', dur: 0.8 });
      c.part('term:g', function () { L.term(S, 'gradient', 960, 540); });
      c.part('read', function () {
        var rows = [['w', f(w), false], ['error', f(e), true], ['slope', f(g), true]];
        rows.forEach(function (r, j) {
          var y = 250 + j * 80;
          L.label(S, r[0], 790, y, { size: 48, anchor: 'start', caps: r[2] });
          L.num(S, r[1], 1130, y, { size: 64, anchor: 'end' });
        });
      });
    };
  }

  // ---- the wrong guess: try every setting ----
  function tries(S, c) {
    var L = F.look;
    c.part('g:1', function (q) {
      var n = Math.round(10 * F.filmEase(q));
      L.cells(S, 222, 522, 10, 1, 36, { gap: 4, color: 'a1', fill: function (x) { return x < n ? null : false; } });
      L.label(S, '1 knob', 420, 300);
      L.num(S, fmt(n, 0), 420, 820, { size: 150 });
    }, { dur: 1.0 });
    c.part('g:2', function (q) {
      var n = Math.round(100 * F.filmEase(q));
      L.cells(S, 762, 342, 10, 10, 36, { gap: 4, color: 'a2', fill: function (x, y) { return y * 10 + x < n ? null : false; } });
      L.label(S, '2 knobs', 960, 300 - 30);
      L.num(S, fmt(n, 0), 960, 820, { size: 150 });
    }, { dur: 1.4 });
    c.part('g:3', function (q) {
      var n = Math.round(1000 * F.filmEase(q));
      for (var k = 0; k < 10; k++) {
        var left = n - k * 100; if (left <= 0) continue;
        var x = 1290 + (k % 5) * 86, y = 459 + Math.floor(k / 5) * 86;
        L.whole(S, x, y, 76, [Math.min(100, left)], { colors: ['a2'] });
      }
      L.label(S, '3 knobs', 1500, 300);
      L.num(S, fmt(n, 0), 1500, 820, { size: 150 });
    }, { dur: 1.8 });
  }

  // ---- formula with twins ----
  function formula(S, c) {
    var L = F.look;
    var row = L.eqRow(S, ['w_{\\text{new}}', '=', 'w', '-', '\\eta', '\\dfrac{dL}{dw}'], 960, 430, { size: 130, gap: 44 });
    var B = Math.max.apply(null, row.map(function (r) { return r.box.b; }));
    var T = Math.min.apply(null, row.map(function (r) { return r.box.y; }));
    function mini(k) { return [row[k].box.cx, T - 70]; }
    c.part('f:w', function () {
      var m = mini(2); row[2].draw();
      L.line(S, m[0] - 60, m[1], m[0] + 60, m[1], { color: 'ink', w: 'thin' });
      L.disc(S, m[0] - 20, m[1], 14, { color: 'a1' });
      L.term(S, 'weight', row[2].box.cx, B + 70);
    });
    c.part('f:eta', function () {
      var m = mini(4); row[4].draw();
      L.arrow(S, m[0] - 50, m[1], m[0] + 50, m[1], { color: 'a1' });
      L.term(S, 'learning rate', row[4].box.cx, B + 180);
    });
    c.part('f:grad', function () {
      var m = mini(5); row[5].draw();
      L.poly(S, [[m[0] - 50, m[1] - 40], [m[0] + 50, m[1] - 40], [m[0] + 50, m[1] + 40]], { color: 'a2', tone: 0.35, seed: 'mt' });
      L.line(S, m[0] - 60, m[1] - 48, m[0] + 60, m[1] + 48, { color: 'a2', w: 'data' });
      L.term(S, 'gradient', row[5].box.cx, B + 70);
    });
    c.part('f:minus', function () { row[3].draw(); });
    c.part('f:new', function () {
      var m = mini(0); row[0].draw(); row[1].draw();
      L.line(S, m[0] - 60, m[1], m[0] + 60, m[1], { color: 'ink', w: 'thin' });
      L.disc(S, m[0] - 20, m[1], 10, { color: 'a1', tone: 0.5 });
      L.disc(S, m[0] + 30, m[1], 14, { color: 'a1' });
    });
    c.part('nums', function () { L.eq(S, NUMS_TEX, 960, 900, { size: 96 }); });
  }
  var S_W1 = f(W[1]), S_W0 = f(W[0]), S_R = fmt(RATE, 2), S_G0 = f(G(W[0]));
  var NUMS_TEX = S_W1 + ' = ' + S_W0 + ' - ' + S_R + ' \\cdot (' + S_G0.replace('−', '-') + ')';

  // ---- the break: rate too big ----
  function breaks(S, c) {
    var L = F.look, A = axes(S, false);
    axes(S, true);
    c.part('ball', function () { L.disc(S, A.sx(0), A.sy(E(0)), 22, { color: 'a1' }); });
    c.part('curve', function () { L.path(S, curvePts(A), { color: 'a2', w: 'data' }); }, { wipe: 'right', dur: 1.2 });
    c.part('rate', function () { L.eq(S, '\\eta = ' + fmt(BIG, 0), 960, 560, { size: 120 }); });
    c.part('hop:0', function (q) {
      var x1 = A.sx(0) + 30, y = A.sy(E(0)) - 30, x2 = A.sx(B1) - 30;
      var p = F.geo.along(x1, y, x2, y, Math.max(0.05, F.filmEase(q)));
      L.arrow(S, x1, y, p[0], p[1], { color: 'a1', bend: -0.12 });
      if (q > 0.95) L.disc(S, A.sx(B1), A.sy(E(B1)), 22, { color: 'a1' });
    }, { dur: 1.0 });
    c.part('hop:1', function (q) {
      var x1 = A.sx(B1) - 30, y = A.sy(E(B1)) + 30, x2 = A.sx(B2) + 30;
      var p = F.geo.along(x1, y, x2, y, Math.max(0.05, F.filmEase(q)));
      L.arrow(S, x1, y, p[0], p[1], { color: 'a1', bend: -0.12 });
    }, { dur: 1.0 });
  }

  var walk = walker(W[0], W[1]), other = walker(V0, V1);

  F.film({ id: 'descent', name: 'Walking downhill on error', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How does a model learn from its own mistakes?',
      draw: function (S) { F.look.card(S, ['How a model', 'learns']); } },

    { id: 'knob', scene: 'intro', draw: intro, beats: [
      { say: 'A model has a knob: one number, called w.', show: 'axes', focus: 'axes', cam: 'wide' },
      { say: 'Every setting leaves the model wrong by some amount.', show: 'bar', focus: 'bar' },
      { say: 'Set to zero, it is wrong by ' + words(fmt(E(0), 0)) + '.', show: 'bv:0', focus: ['bar:0', 'bv:0'] },
      { say: 'Set to three, it is not wrong at all.', show: 'bv:3', focus: ['bar:3', 'bv:3'] } ] },

    { id: 'bowl', scene: 'intro', draw: intro, beats: [
      { say: 'Try every setting in between, and the tops make a bowl.', hide: ['bar', 'bv'], show: 'curve', focus: 'curve', cam: 'wide' },
      { say: 'The books call this error the loss.', show: 'term:loss', focus: ['curve', 'term:loss'] },
      { say: 'And the knob itself is called a weight.', show: 'term:w', focus: ['axes', 'term:w'] },
      { say: 'Learning means finding the bottom of the bowl.', show: 'bottom', focus: ['curve', 'bottom'], pause: 0.4 } ] },

    { id: 'blind', scene: 'intro', draw: intro, beats: [
      { say: 'But the model cannot see the bowl.', hide: ['curve', 'term', 'bottom'], show: 'ball', focus: 'ball' },
      { say: 'It only knows its own error, where it stands.', focus: 'ball', cam: { on: 'ball', z: 1.6 } } ] },

    { id: 'ask', scene: 'intro', draw: intro, min: 7,
      say: 'So which way should it turn the knob, and how far?', focus: 'ball', cam: 'wide' },

    { id: 'try1', scene: 'tries', draw: tries, beats: [
      { say: 'One idea is to try every setting.', show: 'g:1', focus: 'g:1' },
      { say: 'Ten settings of one knob is ten tries.', focus: 'g:1' } ] },

    { id: 'try2', scene: 'tries', draw: tries, beats: [
      { say: 'Two knobs make ten times ten: a hundred tries.', show: 'g:2', focus: 'g:2' },
      { say: 'Three knobs make a thousand.', show: 'g:3', focus: 'g:3' },
      { say: 'Real models have millions of knobs, so this never ends.', focus: 'g:3', pause: 0.6 } ] },

    { id: 'feel', scene: 'walk', draw: walk, beats: [
      { say: 'Instead, the model feels the ground under its feet.', show: ['ball', 'tan'], focus: ['ball', 'tan'], cam: { on: ['ball', 'tan'], fit: 0.55 } },
      { say: 'Here the ground tilts down toward the right.', focus: 'tan' },
      { say: 'One step right, and the error falls by ' + words(fmt(-G(0), 0)) + '.', show: 'tri', focus: 'tri', cam: { on: ['tri', 'tan'], fit: 0.6 } } ] },

    { id: 'grad', scene: 'walk', draw: walk, beats: [
      { say: 'The books call this tilt the gradient.', show: ['term:g', 'axes'], focus: ['tan', 'term:g'], cam: 'wide' },
      { say: 'Here the tilt, the gradient, is ' + sp(G(W[0])) + '.', hide: 'tri', show: 'read', focus: 'read', pause: 0.4 } ] },

    { id: 'step', scene: 'walk', draw: walk, beats: [
      { say: 'Downhill is the other way from the slope, so go right.', hide: 'term', show: 'arrow', focus: 'arrow' },
      { say: 'Step a quarter of six: to ' + sp(W[1]) + '.', set: { w: W[1], over: 1.6 }, focus: ['ball', 'read'] },
      { say: 'The error drops from ' + sp(E(W[0])) + ' to ' + sp(E(W[1])) + '.', focus: 'read', pause: 0.5 } ] },

    { id: 'again', scene: 'walk', draw: walk, beats: [
      { say: 'Feel again: the slope is now ' + sp(G(W[1])) + '.', hide: 'arrow', show: 'tan', focus: ['tan', 'read'] },
      { say: 'A quarter of that is a smaller step.', set: { w: W[2], over: 1.4 }, focus: ['ball', 'read'] },
      { say: 'Then ' + sp(G(W[2])) + ', a smaller step still.', set: { w: W[3], over: 1.2 }, focus: ['ball', 'read'] } ] },

    { id: 'flat', scene: 'walk', draw: walk, beats: [
      { say: 'Near the bottom the ground goes flat,', hide: ['read', 'axes'], focus: ['ball', 'tan'], cam: { on: ['ball', 'tan'], z: 1.8 } },
      { say: 'so the steps shrink all by themselves.', show: 'trail', focus: ['trail', 'ball'], cam: { on: ['trail', 'ball'], fit: 0.6 }, pause: 0.6 },
      { say: 'And here is the bowl it never saw.', show: ['curve', 'axes'], focus: ['curve', 'trail'], cam: 'wide', pause: 0.6 } ] },

    { id: 'rule', card: true, say: 'That is the whole rule: feel the slope, step the other way, repeat.',
      draw: function (S) { F.look.card(S, ['Feel the slope', 'step downhill'], { size: 150 }); } },

    { id: 'eq1', scene: 'formula', draw: formula, beats: [
      { say: 'Start from the weight you have now, w.', show: 'f:w', focus: 'f:w' },
      { say: 'Eta is the step size: the learning rate.', show: 'f:eta', focus: 'f:eta' },
      { say: 'And this is the gradient, the slope of the loss.', show: 'f:grad', focus: 'f:grad' } ] },

    { id: 'eq2', scene: 'formula', draw: formula, beats: [
      { say: 'Subtract it, because downhill is against the slope.', show: 'f:minus', focus: 'f:minus' },
      { say: 'What comes out is the new weight.', show: 'f:new', focus: 'f:new' },
      { say: 'With our numbers: ' + words(S_W1) + ' equals ' + words(S_W0) + ',', show: 'nums', focus: 'nums' },
      { say: 'minus ' + words(S_R) + ' times ' + words(S_G0) + '.', focus: 'nums', pause: 0.6 } ] },

    { id: 'other', scene: 'other', draw: other, beats: [
      { say: 'Now start on the other side, at ' + sp(V0) + '.', show: ['axes', 'curve', 'ball'], focus: 'ball' },
      { say: 'The slope here is ' + sp(G(V0)) + ', uphill to the right.', show: ['tan', 'read'], focus: ['tan', 'read'] },
      { say: 'The rule subtracts it, so the step goes left,', hide: 'tan', show: 'arrow', focus: 'arrow' },
      { say: 'down to ' + sp(V1) + '.', set: { w: V1, over: 1.4 }, focus: ['ball', 'read'] } ] },

    { id: 'either', scene: 'other', draw: other,
      say: 'From either side, the rule points downhill.', focus: ['ball', 'curve'], pause: 0.6 },

    { id: 'big', scene: 'break', draw: breaks, beats: [
      { say: 'But what if the learning rate is too big?', show: ['curve', 'rate'], focus: 'rate' },
      { say: 'With a rate of ' + words(fmt(BIG, 0)) + ', the step is the whole slope.', show: 'ball', focus: ['rate', 'ball'] },
      { say: 'From zero it leaps six, right past the bottom.', show: 'hop:0', focus: 'hop:0' } ] },

    { id: 'bounce', scene: 'break', draw: breaks, beats: [
      { say: 'There the slope is six, so it leaps back to zero.', show: 'hop:1', focus: 'hop:1' },
      { say: 'It bounces forever and never settles.', focus: 'hop', pause: 0.6 },
      { say: 'So the rate must be small enough to settle.', focus: ['rate', 'hop'], pause: 0.4 } ] },

    { id: 'end', card: true, say: 'Feel the slope, step against it, and repeat: that is gradient descent.',
      draw: function (S) { F.look.card(S, ['Gradient', 'descent']); } }
  ] });
})();
