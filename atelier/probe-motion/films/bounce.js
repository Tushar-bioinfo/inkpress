/* bounce: the proof clip for the motion tools (set laws, delay, steps, sim, onCurve, hop, trail).
   question:  what happens when the learning rate is too big?
   toy:       L(w) = w * w, start at w = -2.4, rate 0.92. One step is w - rate * L'(w) = w - rate * 2w.
   picture:   a ball that leaps from wall to wall of a valley and leaves its path behind.
   remember:  a rate this big jumps past the bottom on every step.

   No clock is read in this file. Two scene numbers move, each by a beat's `set`:
     rate  springs from 0.15 to 0.92 (the cause, beat 1)
     k     counts the steps 0..5 at even speed (the effect, beat 2); the ball's place is a pure map of k. */
(function () {
  'use strict';
  var F = Fable, G = F.geo, K = F.kit, fmt = K.fmt;

  /* the toy, computed once: every landing point is a real iterate */
  var W0 = -2.4, LOW = 0.15, HIGH = 0.92, STEPS = 5;
  function loss(w) { return w * w; }
  var W = K.sim(W0, function (w) { return w - HIGH * 2 * w; }, STEPS);

  /* the valley on the stage */
  var WMAX = 2.7, CX = 960, BY = 905, SX = 250, SY = 76, R = 44, LINE = 18;
  var VALLEY = G.fn(loss, -WMAX, WMAX, 72).map(function (p) { return [CX + p[0] * SX, BY - p[1] * SY]; });
  /* where the curve is at w, and where the centre of the ball rests there */
  function on(w) { return K.onCurve(VALLEY, (w + WMAX) / (2 * WMAX)); }
  var ON = W.map(on);
  var REST = ON.map(function (o) { return [o.x + o.nx * (R + LINE / 2), o.y + o.ny * (R + LINE / 2)]; });
  /* the ball's centre for a step count v: a hop from one rest point to the next */
  function flight(v) { var st = K.steps(v, STEPS); return K.hop(REST[st.i], REST[st.i + 1], st.u, 150); }

  function valley(S, c) {
    var L = F.look, k = c.v('k', 0), rate = c.v('rate', LOW);
    L.path(S, VALLEY, { color: 'a2', w: LINE, seed: 'valley' });               /* the fixed ground: always lit */

    c.part('rate', function () {
      L.label(S, 'rate', 960, 96, { size: 52 });
      L.num(S, fmt(rate, 2), 960, 206, { size: 150, color: 'a1' });
    });

    c.part('ball', function () {
      var st = K.steps(k, STEPS), h = flight(k), o = ON[st.i + 1], i;
      /* the trace: the whole path so far, and a mark at every landing */
      if (k > 0) L.path(S, K.trail(flight, k, 24), { color: 'a1', w: 7, seed: 'trail' });
      for (i = 0; i <= st.done; i++) L.disc(S, REST[i][0], REST[i][1], 12, { color: 'a1', seed: 'mark' + i });
      /* the ball: a little long in the air, pressed flat against the wall when it lands */
      var a = Math.abs(h.squash), land = h.squash < 0;
      var x = h.x - (land ? o.nx * R * a : 0), y = h.y - (land ? o.ny * R * a : 0);
      L.path(S, G.turn(G.ellipse(x, y, R * (1 + a), R * (1 - a), 40), x, y, land ? o.ang : h.ang), { fill: 'a1', w: 0, closed: true, seed: 'ball' });
    });
  }

  F.film({ id: 'bounce', name: 'A rate that is too big', voice: 'af_heart', allow: ['firstCard', 'filmSize'],
    shots: [
      { id: 'leap', scene: 'valley', draw: valley, beats: [
        { say: 'Turn the rate up high.', show: ['ball', 'rate'], focus: 'rate', set: { rate: { to: HIGH, over: 0.9, as: 'spring', after: 0.5 } } },
        { say: 'Now every step jumps past the bottom.', focus: 'ball', set: { k: { to: STEPS, over: 3.0, as: 'linear', after: 0.2 } }, pause: 1.1 }
      ] }
    ] });
})();
