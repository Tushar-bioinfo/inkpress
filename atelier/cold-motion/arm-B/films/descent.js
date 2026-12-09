/*
question:  How does a computer find the lowest point of a valley it cannot see?
wrong:     "Take the same size step downhill each time": with a fixed step of 1.5 from w = 8 the ball lands
           6.5, 5, 3.5, then hops 5, 3.5, 5, 3.5 over the bottom forever; the trail shows it never settles.
toy:       loss L(w) = (w - 4)^2, start w = 8. Slope L'(w) = 2(w - 4) = 8. Step = 0.25 x slope:
           8 -> 6 (step 2) -> 5 (step 1) -> 4.5 (step 0.5) -> 4.25 ... settles at 4. From w = 0: slope -8, step +2.
picture:   a pink ball hopping down a violet bowl, its hops shrinking by themselves.
terms:     loss (the height, how wrong), parameter w (the setting sideways), gradient (the slope, nabla L),
           learning rate (eta, the 0.25), minimum (the flat bottom).
breaks:    learning rate 1: the first step is 8, the ball leaps 8 -> 0 -> 8 -> 0 and never comes down.
remember:  Feel the slope, step against it, in steps sized by the slope, and you reach the bottom.

moment: night: the whole valley appears under the lone ball that only felt a patch of ground.
moment: equal: the ball ping-pongs over the bottom, 5, 3.5, 5, 3.5, its trail piling up.
moment: slope: the ball slides to the bottom while its tangent flattens and the slope counts down to 0.
moment: shrink: the hops shrink by themselves, 2, 1, 0.5, and the ball settles at the bottom.
moment: rule: the symbols turn into the first step's numbers, 8 - 0.25 x 8 = 6.
moment: left: from the other side the slope is -8, the minus flips it, and the ball hops right.
moment: break: with rate 1 the ball leaps the whole valley and back, again and again.
moment: recap: the shrink picture comes back exactly as it was left.
*/
(function () {
  var F = Fable, K = F.kit, G = F.geo, fmt = K.fmt, words = K.words;

  function loss(w) { return (w - 4) * (w - 4); }
  function slope(w) { return 2 * (w - 4); }

  var W0 = 8, ETA = 0.25, FIX = 1.5, BIG = 1;
  var EQUAL = K.sim(W0, function (w) { return w - FIX * Math.sign(slope(w)); }, 7);
  var GOOD = K.sim(W0, function (w) { return w - ETA * slope(w); }, 8);
  var LEFT = K.sim(0, function (w) { return w - ETA * slope(w); }, 6);
  var WILD = K.sim(W0, function (w) { return w - BIG * slope(w); }, 4);
  var G0 = slope(W0), W1 = W0 - ETA * G0;                 // 8 and 6
  var STEPS = [0, 1, 2].map(function (k) { return GOOD[k] - GOOD[k + 1]; });   // 2, 1, 0.5
  var SLOPES = [0, 1, 2].map(function (k) { return slope(GOOD[k]); });         // 8, 4, 2

  var BOX = { x: 240, y: 140, w: 1440, h: 780 };
  var AXO = { x: { dom: [-0.6, 8.6], ticks: [0, 4, 8], label: 'w' }, y: { dom: [0, 20], ticks: [0, 10, 20] } };
  var R = 40;

  function axes(S) { var a = {}; for (var k in AXO) a[k] = AXO[k]; a.measure = true; return F.look.axes(S, BOX, a); }
  function pt(A, w) { return [A.sx(w), A.sy(loss(w))]; }
  function rest(A, w) {                                   // ball centre resting on the curve at w
    var e = 0.01, a = pt(A, w - e), b = pt(A, w + e), tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty);
    var p = pt(A, w);
    return [p[0] + ty / l * R, p[1] - tx / l * R];
  }
  function ball(S, x, y, sq, ang) {
    sq = sq || 0;
    F.look.path(S, G.turn(G.ellipse(x, y, R * (1 + sq), R * (1 - sq)), x, y, ang || 0), { fill: 'a1', w: 0, closed: true, seed: 'ball' });
  }
  function hopH(A, a, b, hi) { return hi || 40 + 0.35 * Math.abs(A.sx(a) - A.sx(b)); }
  function hopAt(A, P, v, hi) {                            // where the hopping ball is at step counter v
    var n = P.length - 1, i = Math.max(0, Math.min(n - 1, Math.floor(v))), u = Math.max(0, Math.min(1, v - i));
    var a = rest(A, P[i]), b = rest(A, P[i + 1]);
    return K.hop(a, b, u, hopH(A, P[i], P[i + 1], hi));
  }
  function trailPts(A, P, v, hi) {
    var pts = [], n = Math.ceil(v * 24);
    for (var j = 0; j <= n; j++) { var h = hopAt(A, P, Math.min(v, j / 24), hi); pts.push([h.x, h.y]); }
    return pts;
  }

  function ground(S, c, A) {
    var L = F.look;
    c.part('axes', function () { L.axes(S, BOX, AXO); });
    c.part('curve', function () {
      L.path(S, G.fn(loss, -0.4, 8.4, 90).map(function (p) { return [A.sx(p[0]), A.sy(p[1])]; }), { color: 'a2', w: 'data' });
    }, { wipe: 'left', dur: 1.6 });
  }

  // a scene where the ball hops through the states P, driven by the step counter k
  function hopper(P, opt) {
    return function (S, c) {
      var L = F.look, A = axes(S), k = c.v('k', opt.k0 || 0), hi = opt.hi;
      ground(S, c, A);
      c.part('trail', function () {
        if (k > 0.02) L.path(S, trailPts(A, P, k, hi), { color: 'a1', w: 6 });
        for (var j = 1; j <= Math.min(P.length - 1, Math.floor(k + 0.001)); j++) {
          var r = rest(A, P[j]); L.disc(S, r[0], r[1], 13, { color: 'a1' });
        }
      });
      c.part('ball', function () {
        var h = hopAt(A, P, k, hi); ball(S, h.x, h.y, h.squash, h.ang);
      });
      if (opt.extra) opt.extra(S, c, A, k);
    };
  }

  var equal = hopper(EQUAL, { extra: function (S, c) {
    c.part('rule', function () { F.look.eq(S, '\\text{step} = ' + fmt(FIX, 1), 520, 240, { size: 90 }); });
  } });

  function shrinkExtra(S, c, A) {
    var L = F.look, y = A.sy(18.6);
    c.part('stp:rule', function () { L.eq(S, '\\text{step} = ' + fmt(ETA, 2) + ' \\times \\text{slope}', 560, 240, { size: 80 }); });
    c.part('stp:term', function () { L.term(S, 'learning rate', 560, 360); });
    [0, 1, 2].forEach(function (j) {
      c.part('stp:' + j, function () {
        L.dim(S, A.sx(GOOD[j + 1]), y, A.sx(GOOD[j]), y, fmt(STEPS[j], j === 2 ? 1 : 0), { side: 1, off: 40, size: 56 });
      });
    });
  }
  var shrink = hopper(GOOD, { extra: shrinkExtra });
  var shrinkBack = hopper(GOOD, { k0: 8, extra: shrinkExtra });

  var left = hopper(LEFT, { extra: function (S, c, A, k) {
    var L = F.look;
    c.part('tan', function () {
      var p = pt(A, 0), q = pt(A, 0.01), dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), s = 230;
      L.line(S, p[0] - dx / l * s, p[1] - dy / l * s, p[0] + dx / l * s, p[1] + dy / l * s, { color: 'a1', w: 'data' });
    });
    c.part('sl', function () { L.num(S, fmt(slope(0), 0), A.sx(6.2), A.sy(14), { size: 200 }); });
  } });

  var wild = hopper(WILD, { hi: 200, extra: function (S, c) {
    c.part('rule', function () { F.look.eq(S, '\\eta = ' + fmt(BIG, 0), 960, 560, { size: 120 }); });
  } });

  function night(S, c) {
    var L = F.look, A = axes(S), b = rest(A, W0);
    c.part('patch', function () {
      L.path(S, G.fn(loss, 7.55, 8.4, 20).map(function (p) { return [A.sx(p[0]), A.sy(p[1])]; }), { color: 'a2', w: 'data' });
    });
    ground(S, c, A);
    c.part('ball', function () { ball(S, b[0], b[1]); });
    c.part('tm:loss', function () { L.term(S, 'loss', A.sx(4), A.sy(16)); });
    c.part('tm:par', function () { L.term(S, 'parameter', A.sx(4), A.sy(16)); });
  }

  function slopeScene(S, c) {
    var L = F.look, A = axes(S), w = c.v('w', W0), p = pt(A, w), q = pt(A, w + 0.01);
    var dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), s = 230, b = rest(A, w);
    ground(S, c, A);
    c.part('tri', function () {
      var a = [A.sx(W0 - 1), A.sy(loss(W0) - G0)], c0 = [A.sx(W0), A.sy(loss(W0) - G0)], t = pt(A, W0);
      L.poly(S, [a, c0, t], { color: 'a1', tone: 0.35, seed: 'tri' });
      L.dim(S, a[0], a[1], c0[0], c0[1], fmt(1, 0), { side: -1, off: 46, size: 56 });
      L.dim(S, c0[0], c0[1], t[0], t[1], fmt(G0, 0), { side: -1, off: 46, size: 56 });
    }, { dur: 0.8 });
    c.part('ball:tan', function () {
      L.line(S, p[0] - dx / l * s, p[1] - dy / l * s, p[0] + dx / l * s, p[1] + dy / l * s, { color: 'a1', w: 'data' });
    });
    c.part('ball:disc', function () { ball(S, b[0], b[1]); });
    c.part('sl:num', function () { L.num(S, fmt(Math.abs(slope(w)) < 0.05 ? 0 : slope(w), 0), A.sx(5.4), A.sy(14), { size: 200 }); });
    c.part('sl:term', function () { L.term(S, 'gradient', A.sx(5.4), A.sy(10.2)); });
    c.part('mn', function () { L.term(S, 'minimum', A.sx(4), A.sy(6)); });
  }

  // formula: w_new = w - eta nabla L, each symbol with a small picture above and its name below
  var TEX = ['w_{\\text{new}}', '=', 'w', '-', '\\eta', '\\nabla L'];
  var KEY = ['new', 'eq', 'w', 'mi', 'eta', 'g'];
  var NAME = { new: ['tag', 'next'], w: ['term', 'parameter'], mi: ['tag', 'against'], eta: ['term', 'learning rate'], g: ['term', 'gradient'] };
  var NUMS = [fmt(W1, 0), '=', fmt(W0, 0), '-', fmt(ETA, 2) + ' \\times ' + fmt(G0, 0)];
  function pic(S, key, cx, cy) {
    var L = F.look;
    if (key === 'w') { L.arc(S, cx, cy - 200, 200, 230, 310, { color: 'a2', w: 'data' }); L.disc(S, cx, cy - 26, 26, { color: 'a1' }); }
    if (key === 'g') { L.poly(S, [[cx - 80, cy + 70], [cx + 80, cy + 70], [cx + 80, cy - 90]], { color: 'a1', tone: 0.35, seed: 'gp' });
                       L.line(S, cx - 110, cy + 100, cx + 110, cy - 120, { color: 'a1', w: 'data' }); }
    if (key === 'eta') { L.arrow(S, cx + 110, cy, cx - 110, cy, { color: 'a1', w: 10 }); }
    if (key === 'mi') { L.line(S, cx - 130, cy + 80, cx + 130, cy - 80, { color: 'a2', w: 'data' }); L.arrow(S, cx + 40, cy - 60, cx - 90, cy + 20, { color: 'a1', w: 10 }); }
    if (key === 'new') { L.arrow(S, cx + 140, cy - 50, cx - 10, cy + 20, { color: 'a1', bend: 0.3, w: 8 }); L.disc(S, cx - 50, cy + 30, 28, { color: 'a1' }); }
  }
  function rule(S, c) {
    var L = F.look, E = L.eqRow(S, TEX, 960, 520, { size: 130 }), N = L.eqRow(S, NUMS, 960, 790, { size: 110 });
    E.forEach(function (t, k) {
      var key = KEY[k];
      c.part('e:' + key + ':s', function () { t.draw(); });
      if (NAME[key]) {
        c.part('e:' + key + ':p', function () { pic(S, key, t.box.cx, 300); });
        c.part('e:' + key + ':t', function () {
          if (NAME[key][0] === 'term') L.term(S, NAME[key][1], t.box.cx, 700); else L.label(S, NAME[key][1], t.box.cx, 700, { size: 56, caps: false });
        });
      }
    });
    N.forEach(function (t, k) { c.part('n:' + k, function () { t.draw(); }); });
  }
  var SYM = KEY.map(function (k) { return 'e:' + k + ':s'; });

  F.film({ id: 'descent', name: 'Gradient descent', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How does a computer find the bottom of a valley it cannot see?',
      draw: function (S) { F.look.card(S, ['Finding', 'the bottom']); } },

    { id: 'dark', scene: 'night', draw: night, beats: [
      { say: 'Picture a ball resting on a dark hillside.', show: ['ball', 'patch'], focus: 'ball', cam: { on: ['ball', 'patch'], fit: 0.55 } },
      { say: 'It can only feel the ground right under it.', focus: 'patch' } ] },
    { id: 'valley', scene: 'night', draw: night, beats: [
      { say: 'Somewhere below lies the lowest point of the valley.', show: 'curve', hide: 'patch', focus: 'curve', cam: 'wide', pause: 0.6 },
      { say: 'How can it get there without seeing it?', focus: 'ball', pause: 2.5 } ] },
    { id: 'loss', scene: 'night', draw: night, beats: [
      { say: 'Think of the height as how wrong a computer is.', focus: 'curve' },
      { say: 'The books call this height the loss.', show: 'tm:loss', focus: 'tm:loss', pause: 0.5 } ] },
    { id: 'param', scene: 'night', draw: night, beats: [
      { say: 'Sideways is a setting the computer can turn.', show: 'axes', focus: 'axes' },
      { say: 'The books call that setting a parameter, double-u.', hide: 'tm:loss', show: 'tm:par', focus: 'tm:par', pause: 0.5 } ] },

    { id: 'guess', scene: 'equal', draw: equal, beats: [
      { say: 'A first guess: always take the same size step.', show: ['axes', 'curve', 'ball', 'rule'], focus: 'rule' },
      { say: 'Step ' + words(fmt(FIX, 1)) + ', whichever way is down.', focus: 'ball', set: { k: { to: 1, over: 1.4 } } } ] },
    { id: 'pingpong', scene: 'equal', draw: equal, beats: [
      { say: 'It gets close fast,', show: 'trail', focus: ['ball', 'trail'], set: { k: { to: 3, over: 1.6, as: 'linear' } } },
      { say: 'then hops over the bottom, back and forth, back and forth.', hide: 'rule', cam: { on: [999, 760], z: 1.7 }, set: { k: { to: 7, over: 3.2, as: 'linear' } } } ] },
    { id: 'stuck', scene: 'equal', draw: equal, beats: [
      { say: 'It never settles, because the step never shrinks.', focus: 'trail', pause: 0.8 } ] },

    { id: 'feel', scene: 'slope', draw: slopeScene, beats: [
      { say: 'What the ball can feel is how steep the ground is.', show: ['axes', 'curve', 'ball:disc', 'ball:tan'], focus: 'ball', cam: { on: 'ball', fit: 0.45 } },
      { say: 'Move one to the left along this line, and it drops ' + words(fmt(G0, 0)) + '.', show: 'tri', focus: 'tri', cam: { on: 'tri', fit: 0.55 } } ] },
    { id: 'grad', scene: 'slope', draw: slopeScene, beats: [
      { say: 'So the slope here is ' + words(fmt(G0, 0)) + '.', show: 'sl:num', focus: ['tri', 'sl:num'], cam: { on: ['tri', 'sl:num'], fit: 0.7 } },
      { say: 'The books call this slope the gradient.', show: 'sl:term', focus: 'sl', pause: 0.5 } ] },
    { id: 'flat', scene: 'slope', draw: slopeScene, beats: [
      { say: 'Slide the ball down, and the gradient shrinks to zero.', hide: 'tri', focus: ['ball', 'sl'], cam: 'wide', set: { w: { to: 4, over: 2.6 } }, pause: 0.6 },
      { say: 'Flat ground is the lowest point: the minimum.', show: 'mn', focus: 'mn', pause: 0.6 } ] },

    { id: 'better', scene: 'shrink', draw: shrink, beats: [
      { say: 'A better rule: let the slope set the step.', show: ['axes', 'curve', 'ball', 'stp:rule'], focus: 'stp:rule' },
      { say: 'Steep ground, big step; flat ground, small step.', focus: 'ball' } ] },
    { id: 'hops', scene: 'shrink', draw: shrink, beats: [
      { say: 'Slope ' + words(fmt(SLOPES[0], 0)) + ', the gradient, so it steps ' + words(fmt(STEPS[0], 0)) + '.', show: ['stp:0', 'trail'], focus: ['ball', 'stp:0'], set: { k: { to: 1, over: 1.5 } } },
      { say: 'Slope ' + words(fmt(SLOPES[1], 0)) + ', so it steps ' + words(fmt(STEPS[1], 0)) + '.', show: 'stp:1', focus: ['ball', 'stp:1'], set: { k: { to: 2, over: 1.3 } } },
      { say: 'Slope ' + words(fmt(SLOPES[2], 0)) + ', so it steps ' + words(fmt(STEPS[2], 1)) + '.', show: 'stp:2', focus: ['ball', 'stp:2'], set: { k: { to: 3, over: 1.2 } } } ] },
    { id: 'settle', scene: 'shrink', draw: shrink, beats: [
      { say: 'Each step shrinks by itself, because the slope does,', show: 'trail', focus: ['ball', 'trail'], set: { k: { to: 8, over: 2.6, as: 'out' } } },
      { say: 'so it settles right at the bottom.', focus: ['ball', 'trail'], cam: { on: [960, 780], z: 1.7 }, pause: 0.6 } ] },
    { id: 'rate', scene: 'shrink', draw: shrink, beats: [
      { say: 'That ' + words(fmt(ETA, 2)) + ' sets how big each step is.', focus: 'stp:rule', cam: 'wide' },
      { say: 'The books call it the learning rate.', show: 'stp:term', focus: ['stp:rule', 'stp:term'], pause: 0.5 } ] },

    { id: 'write', scene: 'rule', draw: rule, beats: [
      { say: 'Now write that rule in symbols.', show: SYM, focus: SYM },
      { say: 'Double-u is where the ball stands: the parameter.', show: 'e:w', focus: 'e:w' } ] },
    { id: 'symbols', scene: 'rule', draw: rule, beats: [
      { say: 'Nabla L is the slope it feels: the gradient.', hide: ['e:w:p', 'e:w:t'], show: 'e:g', focus: 'e:g' },
      { say: 'Eta is the learning rate, how big a step.', hide: ['e:g:p', 'e:g:t'], show: 'e:eta', focus: 'e:eta' } ] },
    { id: 'minus', scene: 'rule', draw: rule, beats: [
      { say: 'The minus sends it against the slope, so downhill.', hide: ['e:eta:p', 'e:eta:t'], show: 'e:mi', focus: 'e:mi' },
      { say: 'And double-u new is where it lands.', hide: ['e:mi:p', 'e:mi:t'], show: 'e:new', focus: 'e:new' } ] },
    { id: 'numbers', scene: 'rule', draw: rule, beats: [
      { say: 'First step: ' + words(fmt(W0, 0)) + ' minus ' + words(fmt(ETA, 2)) + ' times ' + words(fmt(G0, 0)) + ',', hide: ['e:new:p', 'e:new:t'], show: 'n', focus: 'n' },
      { say: 'gives ' + words(fmt(W1, 0)) + ', just where the ball landed.', focus: 'n:0', pause: 0.8 } ] },

    { id: 'other', scene: 'left', draw: left, beats: [
      { say: 'Now start on the other side, at zero.', show: ['axes', 'curve', 'ball', 'tan'], focus: 'ball' },
      { say: 'Here the slope is ' + words(fmt(slope(0), 0)) + '.', show: 'sl', focus: ['tan', 'sl'] } ] },
    { id: 'flip', scene: 'left', draw: left, beats: [
      { say: 'Minus a minus is a plus, so it steps right.', hide: 'tan', focus: 'ball', set: { k: { to: 1, over: 1.4 } } },
      { say: 'And again it settles at the bottom.', show: 'trail', focus: ['ball', 'trail'], set: { k: { to: 6, over: 2.2, as: 'out' } }, pause: 0.5 } ] },

    { id: 'toobig', scene: 'break', draw: wild, beats: [
      { say: 'But turn the learning rate up to ' + words(fmt(BIG, 0)) + '.', show: ['axes', 'curve', 'ball', 'rule'], focus: 'rule' },
      { say: 'Now the first step is ' + words(fmt(BIG * G0, 0)) + ', the whole valley wide.', show: 'trail', focus: ['ball', 'trail'], set: { k: { to: 1, over: 1.8 } }, pause: 0.4 } ] },
    { id: 'forever', scene: 'break', draw: wild, beats: [
      { say: 'It lands just as high, and leaps straight back,', set: { k: { to: 2, over: 1.8 } } },
      { say: 'again and again, and never comes down.', set: { k: { to: 4, over: 2.6, as: 'linear' } }, pause: 0.6 } ] },

    { id: 'recap', scene: 'shrink', draw: shrinkBack, beats: [
      { say: 'So feel the slope of the loss, and step against it,', show: ['axes', 'curve', 'ball', 'trail', 'stp'], focus: 'ball' },
      { say: 'with steps sized by the slope, and you reach the bottom.', focus: ['trail', 'stp:0', 'stp:1', 'stp:2'], pause: 0.8 } ] },

    { id: 'end', card: true, say: 'That is gradient descent.', draw: function (S) { F.look.card(S, ['Gradient', 'descent']); } }
  ] });
})();
