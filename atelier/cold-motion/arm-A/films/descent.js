/*
question:  how do you find the bottom of a valley you cannot see?
wrong:     "take a fixed step downhill each time": a step of 3 from w = 7 lands on 4, 1, 4, 1 ... it bounces over
           the bottom forever (the ball is seen hopping back and forth).
toy:       the loss L(w) = (w - 3)^2, slope L'(w) = 2(w - 3). Start at w = 7 (loss 16, slope 8). Learning rate 0.25:
           steps 2, 1, 0.5 -> w = 7, 5, 4, 3.5, 3.25. Distance to the bottom 4, 2, 1, 0.5, 0.25 (halves each step).
           Second case: start at 0, slope -6, step -1.5 -> 1.5, then 2.25.
picture:   a ball hopping down a valley curve, each hop shorter than the last.
terms:     height = loss L(w); slope = gradient L'(w); share of the slope = learning rate eta; the whole = gradient descent.
breaks:    learning rate 1.25 on the same valley: 7 -> -3 -> 12, every jump lands higher.
remember:  feel the slope, and step downhill by a share of it.
*/
(function () {
  var F = Fable, K = F.kit, G = F.geo, fmt = K.fmt, words = K.words;

  function f(w) { return (w - 3) * (w - 3); }          // the loss (height of the valley)
  function d(w) { return 2 * (w - 3); }                // its slope
  function nice(v) {                                   // as few decimals as the value needs
    for (var k = 0; k < 4; k++) if (Math.abs(Math.round(v * Math.pow(10, k)) - v * Math.pow(10, k)) < 1e-9) return fmt(v, k);
    return fmt(v, 3);
  }
  function WN(v) { return words(nice(v)); }
  function paren(s) { return s.charAt(0) === '−' ? '(' + s + ')' : s; }

  var W0 = 7, ETA = 0.25, FIX = 3, BIG = 1.25, W2 = 0;
  var S1 = K.sim(W0, function (w) { return w - ETA * d(w); }, 4);                 // 7, 5, 4, 3.5, 3.25
  var SF = K.sim(W0, function (w) { return w - FIX * Math.sign(d(w)); }, 6);      // 7, 4, 1, 4, 1, 4, 1
  var S2 = K.sim(W2, function (w) { return w - ETA * d(w); }, 2);                 // 0, 1.5, 2.25
  var SB = K.sim(W0, function (w) { return w - BIG * d(w); }, 2);                 // 7, -3, 12
  var GAP = S1.map(function (w) { return w - 3; });                                  // 4, 2, 1, 0.5, 0.25

  var BOX = { x: 240, y: 140, w: 1440, h: 780 };
  var MAIN = { x: { dom: [-2, 8], ticks: [0, 3, 6], label: 'position' }, y: { dom: [0, 20], ticks: [0, 10, 20], label: 'height' } };
  var WIDE = { x: { dom: [-7, 13], ticks: [-3, 3, 7, 12], label: 'position' }, y: { dom: [0, 90], ticks: [0, 40, 80], label: 'height' } };
  var R = 32;

  function measureAx(S, spec) { return F.look.axes(S, BOX, { x: spec.x, y: spec.y, measure: true }); }
  function curvePts(ax, spec) {
    var top = spec.y.dom[1], lo = Math.max(spec.x.dom[0], 3 - Math.sqrt(top)), hi = Math.min(spec.x.dom[1], 3 + Math.sqrt(top));
    return G.fn(f, lo, hi, 90).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; });
  }
  function frame(ax) {                                  // the point on the curve and its upper unit normal, on screen
    var kx = ax.sx(1) - ax.sx(0), ky = ax.sy(1) - ax.sy(0);
    return function (w) {
      var x = ax.sx(w), y = ax.sy(f(w)), m = ky * d(w) / kx, n = Math.sqrt(1 + m * m);
      return { x: x, y: y, nx: m / n, ny: -1 / n, tx: 1 / n, ty: m / n, bx: x + m / n * R, by: y - R / n };
    };
  }
  function ball(S, x, y, sq, ang) {
    var L = F.look;
    if (G.ellipse) L.path(S, G.turn(G.ellipse(x, y, R * (1 + (sq || 0)), R * (1 - (sq || 0))), x, y, ang || 0), { fill: 'a1', w: 0, closed: true, seed: 'ball' });
    else L.disc(S, x, y, R, { color: 'a1' });
  }

  /* ---------- the valley, standing still at w0 ---------- */
  function valley(w0, o) {
    return function (S, c) {
      var L = F.look, ax = measureAx(S, MAIN), at = frame(ax), p = at(w0);
      var t0 = o.tan[0], t1 = o.tan[1];
      function tl(w) { return [ax.sx(w), ax.sy(f(w0) + d(w0) * (w - w0))]; }
      c.part('ax', function () { L.axes(S, BOX, MAIN); });
      c.part('low', function () { L.mark(S, { cx: ax.sx(3), cy: ax.sy(0), r: 44 }, { seed: 'low', tone: 0.35 }); L.tag(S, 'lowest', ax.sx(3), ax.sy(0) - 120); });
      c.part('curve', function () { L.path(S, curvePts(ax, MAIN), { color: 'a2', w: 'data' }); }, { wipe: 'right', dur: 1.0 });
      c.part('h', function (q) {
        L.gap(S, p.x + 60, ax.sy(0), ax.sy(0) + (p.y - ax.sy(0)) * q, { color: 'a1', seed: 'h' });
        L.label(S, nice(f(w0)), p.x + 110, (ax.sy(0) + p.y) / 2, { size: 64, anchor: 'start', caps: false });
      }, { dur: 0.8 });
      c.part('term:loss', function () { L.term(S, 'loss', o.lossAt[0], o.lossAt[1]); });
      c.part('tan', function (q) {
        var a = tl(w0 + (t0 - w0) * q), b = tl(w0 + (t1 - w0) * q);
        L.line(S, a[0], a[1], b[0], b[1], { color: 'a2', w: 'data' });
      }, { dur: 0.8 });
      c.part('run', function () { var a = tl(w0 - 1); L.dim(S, a[0], a[1], ax.sx(w0), a[1], nice(1), { side: -1 }); });
      c.part('rise', function () { var a = tl(w0 - 1); L.dim(S, ax.sx(w0), a[1], ax.sx(w0), p.y, nice(d(w0)), { side: -1 }); });
      c.part('slope', function () { L.num(S, nice(d(w0)), o.slopeAt[0], o.slopeAt[1], { size: 220 }); });
      c.part('term:grad', function () { L.term(S, 'gradient', o.slopeAt[0], o.slopeAt[1] + 190); });
      c.part('dir', function (q) {
        var tx = -p.tx, ty = -p.ty, off = 110, x0 = p.x + p.nx * off + tx * 30, y0 = p.y + p.ny * off + ty * 30;
        L.arrow(S, x0, y0, x0 + tx * 320 * q, y0 + ty * 320 * q, { color: 'a1' });
        L.tag(S, 'downhill', x0 + tx * 200 + p.nx * 70 - 60, y0 + ty * 200 + p.ny * 70);
      }, { dur: 0.7 });
      c.part('calc', function () { L.eq(S, o.calc || '', o.calcAt[0], o.calcAt[1], { size: 110 }); });
      c.part('ball', function () { ball(S, p.bx, p.by); });
    };
  }

  /* ---------- the walk: a ball that hops along a list of stops ---------- */
  function walker(seq, spec, o) {
    var n = seq.length - 1;
    return function (S, c) {
      var L = F.look, ax = measureAx(S, spec), at = frame(ax);
      var st = K.steps(c.v('k', 0), n), j = Math.round(c.v('j', 0));
      function pt(w) { var p = at(w); return [p.bx, p.by]; }
      c.part('ax', function () { L.axes(S, BOX, spec); });
      c.part('low', function () { L.mark(S, { cx: ax.sx(3), cy: ax.sy(0), r: 44 }, { seed: 'low', tone: 0.35 }); L.tag(S, 'bottom', ax.sx(3), ax.sy(0) - 120); });
      c.part('curve', function () { L.path(S, curvePts(ax, spec), { color: 'a2', w: 'data' }); }, { wipe: 'right', dur: 1.0 });
      c.part('ball:trail', function () {
        for (var m = 0; m < Math.min(st.done, n); m++) {
          var a = pt(seq[m]), b = pt(seq[m + 1]);
          L.arrow(S, a[0], a[1] - R - 6, b[0], b[1] - R - 6, { color: 'a1', w: 'thin', bend: b[0] < a[0] ? 0.22 : -0.22 });
        }
      });
      c.part('ball:me', function () {
        if (st.done >= n) { var e = pt(seq[n]); ball(S, e[0], e[1]); return; }
        var a = pt(seq[st.i]), b = pt(seq[st.i + 1]), dist = Math.abs(b[0] - a[0]);
        var h = K.hop(a, b, st.u, Math.min(180, 50 + 0.3 * dist));
        ball(S, h.x, h.y, h.squash * 0.6, h.ang);
      });
      c.part('w', function () {
        L.label(S, 'w =', o.heroAt[0] - 24, o.heroAt[1], { size: 72, anchor: 'end', caps: false });
        L.num(S, nice(seq[Math.min(st.done, n)]), o.heroAt[0], o.heroAt[1], { size: 180, anchor: 'start' });
      });
      c.part('calc', function () { L.eq(S, o.calc ? o.calc(Math.min(j, n - 1)) : '', o.calcAt[0], o.calcAt[1], { size: o.calcSize || 100 }); });
      c.part('term:lr', function () { L.term(S, 'learning rate', o.calcAt[0], o.calcAt[1] + 130); });
    };
  }
  function stepTex(seq) {
    return function (j) { var g = d(seq[j]); return fmt(ETA, 2) + ' \\times ' + paren(fmt(g, 0)) + ' = ' + nice(ETA * g); };
  }

  /* ---------- distance to the bottom after each step ---------- */
  var BU = 140, BW = 180, BSTEP = 260, BBASE = 880, BX0 = 960 - (GAP.length * BSTEP - (BSTEP - BW)) / 2;
  function shrink(S, c) {
    var L = F.look;
    L.line(S, BX0 - 60, BBASE, BX0 + GAP.length * BSTEP - (BSTEP - BW) + 60, BBASE, { color: 'ink', w: 'thin' });
    GAP.forEach(function (g, k) {
      c.part('bar:' + k, function (q) {
        var x = BX0 + k * BSTEP, h = g * BU * F.filmEase(q);
        L.block(S, x, BBASE - h, BW, h, { color: 'a1', seed: 'bar' + k });
        L.label(S, nice(g), x + BW / 2, BBASE - g * BU - 60, { size: 72, caps: false });
      }, { dur: 0.8 });
    });
    c.part('why:a', function () { L.eq(S, nice(d(S1[0])) + ' = 2 \\times ' + nice(GAP[0]), 1260, 300, { size: 110 }); });
    c.part('why:b', function () { L.eq(S, fmt(ETA, 2) + ' \\times ' + nice(d(S1[0])) + ' = ' + nice(GAP[1]), 1260, 470, { size: 110 }); });
  }

  /* ---------- the formula, symbol = picture = word ---------- */
  var TEX = ['w_{\\text{new}}', '=', 'w', '-', '\\eta', '\\cdot', "L'(w)"];
  function formula(S, c) {
    var L = F.look, row = L.eqRow(S, TEX, 960, 470, { size: 140, gap: 46 });
    var plug = L.eqRow(S, [nice(S1[1]), '=', nice(S1[0]), '-', fmt(ETA, 2), '\\cdot', nice(d(S1[0]))], 960, 900, { size: 110, gap: 40 });
    function b(i) { return row[i].box; }
    var top = b(2).y - 110, low = b(2).b + 80;
    c.part('w:sym', function () { row[2].draw(); });
    c.part('w:pic', function () { L.line(S, b(2).cx - 70, top + 26, b(2).cx + 70, top + 26, { color: 'a2', w: 'thin' }); L.disc(S, b(2).cx, top, 22, { color: 'a1' }); });
    c.part('w:nm', function () { L.label(S, 'now', b(2).cx, low, { size: 52 }); });
    c.part('g:sym', function () { row[6].draw(); });
    c.part('g:pic', function () { L.line(S, b(6).cx - 70, top + 40, b(6).cx + 70, top - 40, { color: 'a2', w: 'data' }); });
    c.part('g:nm', function () { L.term(S, 'gradient', b(6).cx, low + 120); });
    c.part('eta:sym', function () { row[3].draw(); row[4].draw(); row[5].draw(); });
    c.part('eta:pic', function () {
      L.block(S, b(4).cx - 80, top - 20, 160, 40, { color: 'a2', tone: 0.3, seed: 'e1' });
      L.block(S, b(4).cx - 80, top - 20, 40, 40, { color: 'a1', seed: 'e2' });
    });
    c.part('eta:nm', function () { L.term(S, 'learning rate', b(4).cx, low); });
    c.part('new:sym', function () { row[0].draw(); row[1].draw(); });
    c.part('new:pic', function () { L.disc(S, b(0).cx + 50, top, 22, { color: 'a1' }); L.arrow(S, b(0).cx + 10, top, b(0).cx - 80, top, { color: 'a1', w: 'thin' }); });
    c.part('new:nm', function () { L.label(S, 'next', b(0).cx, low, { size: 52 }); });
    c.part('plug', function () { plug.forEach(function (t) { t.draw(); }); });
  }

  var VAL = valley(W0, { tan: [5.8, 7.5], lossAt: [1440, 700], slopeAt: [1120, 430], calcAt: [960, 400] });
  var FLAT = valley(3, { tan: [2, 4], lossAt: [0, 0], slopeAt: [960, 640], calc: fmt(ETA, 2) + ' \\times 0 = 0', calcAt: [960, 400] });
  var WALK = walker(SF, MAIN, { heroAt: [900, 250], calcAt: [960, 470] });
  var DESC = walker(S1, MAIN, { heroAt: [900, 250], calcAt: [960, 470], calc: stepTex(S1) });
  var OTHER = walker(S2, MAIN, { heroAt: [900, 250], calcAt: [960, 430], calcSize: 80, calc: stepTex(S2) });
  var BREAK = walker(SB, WIDE, { heroAt: [600, 240], calcAt: [640, 400], calc: function () { return '\\eta = ' + fmt(BIG, 2); } });
  var HOP = { over: 1.2, as: 'linear' };
  function hop(to, over) { return { k: { to: to, over: over || 1.2, as: 'linear' } }; }

  F.film({ id: 'descent', name: 'Gradient descent', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How do you find the bottom of a valley in the dark?', draw: function (S) { F.look.card(S, ['Downhill', 'in the dark']); } },

    { id: 'valley', scene: 'valley', draw: VAL, beats: [
      { say: 'Picture a valley, drawn as one curve.', show: ['ax', 'curve'], focus: 'curve', cam: 'wide' },
      { say: 'You stand on it at ' + WN(W0) + ',', show: 'ball', focus: 'ball' },
      { say: 'and your height there is ' + WN(f(W0)) + '.', show: 'h', focus: 'h' } ] },
    { id: 'loss', scene: 'valley', draw: VAL, beats: [
      { say: 'The books call this height the loss.', show: 'term:loss', focus: ['h', 'term:loss'] },
      { say: 'You want the lowest loss, down at the bottom.', hide: ['h', 'term:loss'], show: 'low', focus: 'low', pause: 0.4 } ] },
    { id: 'dark', scene: 'valley', draw: VAL, beats: [
      { say: 'But in the dark, you cannot see the curve.', hide: ['curve', 'low'], focus: 'ball' },
      { say: 'You only feel the ground under your feet.', show: 'tan', focus: 'tan' } ] },
    { id: 'tilt', scene: 'valley', draw: VAL, beats: [
      { say: 'It tilts: high on the right, low on the left.', hide: 'ax', focus: 'tan', cam: { on: ['ball', 'tan'], fit: 0.6 } },
      { say: 'Go back one step along it,', show: 'run', focus: 'run' },
      { say: 'and it drops by ' + WN(d(W0)) + '.', show: 'rise', focus: 'rise' } ] },
    { id: 'grad', scene: 'valley', draw: VAL, beats: [
      { say: 'A drop of ' + WN(d(W0)) + ' per step: the slope is ' + WN(d(W0)) + '.', hide: 'run', show: 'slope', focus: 'slope', cam: { on: ['tan', 'slope'], fit: 0.7 } },
      { say: 'The books call this slope the gradient.', hide: 'rise', show: 'term:grad', focus: ['slope', 'term:grad'] },
      { say: 'It climbs to the right, so downhill is left.', hide: ['slope', 'term:grad'], show: 'dir', focus: 'dir', cam: { on: ['ball', 'tan', 'dir'], fit: 0.6 }, pause: 0.4 } ] },

    { id: 'fixed', scene: 'fixed', draw: WALK, beats: [
      { say: 'A first guess: always take a step of ' + WN(FIX) + '.', show: ['ax', 'curve', 'ball', 'w'], focus: 'ball', cam: 'wide' },
      { say: 'From ' + WN(SF[0]) + ', downhill is left, so you land on ' + WN(SF[1]) + '.', set: hop(1), focus: ['ball', 'w'] },
      { say: 'Downhill is still left, so on to ' + WN(SF[2]) + '.', set: hop(2), focus: ['ball', 'w'] } ] },
    { id: 'bounce', scene: 'fixed', draw: WALK, beats: [
      { say: 'Now downhill is right: back to ' + WN(SF[3]) + '.', set: hop(3), focus: ['ball', 'w'] },
      { say: 'Then ' + WN(SF[4]) + ', then ' + WN(SF[5]) + ', again and again.', set: hop(6, 2.4), focus: ['ball', 'w'] },
      { say: 'A fixed step keeps jumping over the bottom.', show: 'low', focus: ['low', 'ball'], pause: 0.6 } ] },

    { id: 'share', scene: 'descent', draw: DESC, beats: [
      { say: 'Better: let the slope set the size of the step.', show: ['ax', 'curve', 'ball', 'w'], focus: 'ball', cam: 'wide' },
      { say: 'Take ' + words(fmt(ETA, 2)) + ' of it, a quarter.', show: 'calc', focus: 'calc' },
      { say: 'Slope ' + WN(d(S1[0])) + ' gives a step of ' + WN(S1[0] - S1[1]) + ', so you land on ' + WN(S1[1]) + '.', set: hop(1), focus: ['ball', 'w'] } ] },
    { id: 'second', scene: 'descent', draw: DESC, beats: [
      { say: 'At ' + WN(S1[1]) + ' the slope is ' + WN(d(S1[1])) + ': a step of ' + WN(S1[1] - S1[2]) + '.', set: { j: { to: 1, as: 'step' } }, focus: 'calc' },
      { say: 'So you land on ' + WN(S1[2]) + '.', set: hop(2), focus: ['ball', 'w'] } ] },
    { id: 'guess', scene: 'descent', draw: DESC, min: 7, say: 'At ' + WN(S1[2]) + ' the slope is ' + WN(d(S1[2])) + '. Where do you land next?', set: { j: { to: 2, as: 'step' } }, focus: 'calc' },
    { id: 'third', scene: 'descent', draw: DESC, beats: [
      { say: 'A step of ' + WN(S1[2] - S1[3]) + ' puts you at ' + WN(S1[3]) + '.', set: hop(3), focus: ['ball', 'w'] },
      { say: 'The ground flattens, so every step gets shorter.', set: hop(4, 1.0), focus: 'ball', pause: 0.4 } ] },
    { id: 'rate', scene: 'descent', draw: DESC, beats: [
      { say: 'That quarter has a name: the learning rate.', hide: ['ax', 'w'], show: 'term:lr', focus: ['calc', 'term:lr'] },
      { say: 'It says how much of the slope, the gradient, you take.', focus: 'calc' } ] },

    { id: 'measure', scene: 'shrink', draw: shrink, beats: [
      { say: 'Measure how far you are from the bottom: ' + WN(GAP[0]) + '.', show: 'bar:0', focus: 'bar:0' },
      { say: 'After one step, ' + WN(GAP[1]) + ', then ' + WN(GAP[2]) + ',', show: ['bar:1', 'bar:2'], focus: ['bar:1', 'bar:2'] },
      { say: 'then a half, then a quarter.', show: ['bar:3', 'bar:4'], focus: ['bar:3', 'bar:4'] } ] },
    { id: 'halves', scene: 'shrink', draw: shrink, beats: [
      { say: 'Every step cuts the distance in half.', focus: 'bar' },
      { say: 'At ' + WN(S1[0]) + ' the slope is ' + WN(d(S1[0])) + ', twice the distance,', show: 'why:a', focus: ['why:a', 'bar:0'] },
      { say: 'so a quarter of it is ' + WN(GAP[1]) + ': half the distance.', show: 'why:b', focus: ['why:b', 'bar:1'], pause: 0.6 } ] },

    { id: 'flat', scene: 'flat', draw: FLAT, beats: [
      { say: 'And why do you stop at the bottom?', show: ['ax', 'curve', 'ball'], focus: 'ball', cam: 'wide' },
      { say: 'There the ground is flat: the slope is zero.', hide: 'ax', show: ['tan', 'slope'], focus: ['tan', 'slope'] },
      { say: 'A quarter of zero is zero, so you stay.', show: 'calc', focus: 'calc', pause: 0.6 } ] },

    { id: 'rule', card: true, say: 'So the rule: feel the slope, and step downhill by a share of it.', draw: function (S) { F.look.card(S, ['Step by', 'the slope']); } },

    { id: 'symbols', scene: 'formula', draw: formula, beats: [
      { say: 'In symbols, w is where you stand now,', show: ['w:sym', 'w:pic', 'w:nm'], focus: 'w' },
      { say: 'and L prime of w is the slope there, the gradient.', show: ['g:sym', 'g:pic', 'g:nm'], focus: 'g' },
      { say: 'Eta is the learning rate, the share you take.', show: ['eta:sym', 'eta:pic', 'eta:nm'], focus: 'eta' } ] },
    { id: 'update', scene: 'formula', draw: formula, beats: [
      { say: 'Take that share of the slope away from w,', focus: ['eta', 'g'] },
      { say: 'and you get w new, the next place to stand.', show: ['new:sym', 'new:pic', 'new:nm'], focus: 'new' },
      { say: WN(S1[0]) + ' minus a quarter of ' + WN(d(S1[0])) + ' gives ' + WN(S1[1]) + '.', show: 'plug', focus: 'plug', pause: 0.6 } ] },

    { id: 'other', scene: 'other', draw: OTHER, beats: [
      { say: 'Now test it from the other side, at ' + WN(S2[0]) + '.', show: ['ax', 'curve', 'ball', 'w'], focus: 'ball', cam: 'wide' },
      { say: 'Here the slope is ' + WN(d(S2[0])) + ', so the step is ' + WN(ETA * d(S2[0])) + '.', show: 'calc', focus: 'calc' } ] },
    { id: 'right', scene: 'other', draw: OTHER, beats: [
      { say: 'Taking away a minus moves you right, to ' + WN(S2[1]) + ',', set: hop(1), focus: ['ball', 'w'] },
      { say: 'then ' + WN(S2[2]) + ', closing in on the bottom.', hide: 'calc', set: hop(2), focus: ['ball', 'w'], pause: 0.4 } ] },

    { id: 'toobig', scene: 'break', draw: BREAK, beats: [
      { say: 'But what if the learning rate is too big?', show: ['ax', 'curve', 'ball', 'w'], focus: 'ball', cam: 'wide' },
      { say: 'Take ' + words(fmt(BIG, 2)) + ' of the slope instead.', show: 'calc', focus: 'calc' } ] },
    { id: 'blowup', scene: 'break', draw: BREAK, beats: [
      { say: 'A step of ' + WN(SB[0] - SB[1]) + ' throws you to ' + WN(SB[1]) + ',', set: hop(1), focus: ['ball', 'w'] },
      { say: 'then ' + WN(SB[2] - SB[1]) + ' the other way, to ' + WN(SB[2]) + '.', set: hop(2, 1.4), focus: ['ball', 'w'] },
      { say: 'Too big a rate, and every jump lands higher.', focus: 'ball', pause: 0.6 } ] },

    { id: 'end', card: true, say: 'Feel the slope, step downhill by a share of it: that is gradient descent.', draw: function (S) { F.look.card(S, ['Gradient', 'descent']); } }
  ] });
})();
