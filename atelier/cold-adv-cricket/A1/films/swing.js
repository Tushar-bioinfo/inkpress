/*
question:  why does a cricket ball bend sideways in the air, with nothing touching it?
wrong:     "it is spin, like a curling free kick". On screen: the seam stays upright, side spin is 0, and the
           path still bends, so spin cannot be the push.
toy:       a ball bowled 20 m at 30 m/s (flight 0.67 s), seam turned 20 degrees. Top skin lets go at 120 degrees,
           bottom at 80; sideways push a = 1.8 m/s^2, so drift d = 1/2 a t^2 = 0.40 m (40 cm). Halfway: 10 cm.
picture:   the ball from above in a stream of air, a thin skin hugging each side, letting go at two different
           places, the messy trail behind it thrown to one side and the ball pushed to the other.
moments:   path - the ball rides down the pitch and bends off the aim line.
           spin - the spin arrows vanish, the side spin reads 0.
           air - the skin wraps the ball and lets go at the same place on both sides; the trail points straight back.
           seam - the seam turns, the top skin starts to tumble, its let-go point slides back and the trail swings down.
           math - the formula, then the toy numbers fill it in to 0.40 m.
           late - the ball stops halfway at 10 cm; the second half adds the other 30.
           names - the labelled picture, each piece with its plain word and its book word.
           reverse - at high speed the bottom tumbles too, the let-go points swap, the push arrow flips.
terms:     boundary layer (the skin of air), separation point (where the skin lets go), turbulent (tumbling),
           laminar (smooth), reverse swing (the bend the other way).
breaks:    "it bends toward the seam" fails at high speed: the bottom turns turbulent too, the top lets go first,
           and the ball goes the other way (reverse swing). The deeper rule still holds.
remember:  the ball bends toward the side where the air grips it longer.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  // ---- the toy, computed ----
  var LEN_M = 20, V = 30, ACC = 1.8;            // metres, metres a second, sideways push in m/s^2
  var T = LEN_M / V;                            // 0.67 s in the air
  var D = 0.5 * ACC * T * T;                    // 0.40 m drift
  var D_CM = D * 100, DH_CM = 0.5 * ACC * (T / 2) * (T / 2) * 100;   // 40 cm, 10 cm at halfway
  var SA = 20, LAM = 80, TUR = 120, REV_TOP = 100, FAST = 40;        // seam angle, let-go angles, fast ball m/s

  // ---- pitch from above ----
  var X0 = 200, X1 = 1500, Y0 = 700, DPX = D * 600;   // 600 px per metre sideways (the bend is drawn large)
  function bpos(u) { return [X0 + u * (X1 - X0), Y0 - DPX * u * u]; }

  function pitch(S, c) {
    var L = F.look, K = F.kit, u = c.v('u', 0);
    [-26, 0, 26].forEach(function (dy) { L.disc(S, X1 + 20, Y0 + dy, 11, { color: 'ink' }); });  // stumps
    c.part('aim', function () {
      L.line(S, X0, Y0, X1, Y0, { color: 'a2', w: 'guide' });
    }, { wipe: 'right', dur: 1.0 });
    c.part('ball', function () {
      var tr = K.trail(bpos, u);
      if (tr.length > 1) L.path(S, tr, { color: 'a1', w: 'data' });
      var p = bpos(u);
      L.disc(S, p[0], p[1], 28, { color: 'a2' });
    });
    c.part('half', function () {
      var p = bpos(0.5);
      L.gap(S, p[0], p[1], Y0, { color: 'a1' });
      L.num(S, fmt(DH_CM, 0) + ' cm', p[0], 430, { size: 150 });
    });
    c.part('gap', function () {
      L.dim(S, X1 + 70, Y0, X1 + 70, Y0 - DPX, fmt(D_CM, 0) + ' cm', { side: -1, size: 60 });
    });
  }

  // ---- wrong guess: spin ----
  function spin(S, c) {
    var L = F.look, bx = 720, by = 560, r = 210;
    c.part('spin', function () {
      L.arrow(S, bx - 300, by - 120, bx + 300, by - 120, { color: 'a1', bend: -0.35, w: 'data' });
      L.arrow(S, bx + 300, by + 120, bx - 300, by + 120, { color: 'a1', bend: -0.35, w: 'data' });
    });
    L.disc(S, bx, by, r, { color: 'a2' });
    c.part('seam', function (q) {
      L.line(S, bx - r + 8, by, bx + r - 8, by, { color: 'paper', w: 14 });
      L.line(S, bx - r + 20, by - 18, bx + r - 20, by - 18, { color: 'paper', w: 'thin', dash: true });
      L.line(S, bx - r + 20, by + 18, bx + r - 20, by + 18, { color: 'paper', w: 'thin', dash: true });
    }, { wipe: 'right' });
    c.part('zero', function () {
      L.label(S, 'side spin', 1420, 330, { size: 60 });
      L.num(S, '0', 1420, 600, { size: 300 });
    });
  }

  // ---- the ball in a stream of air (one factory, three scenes) ----
  var CX = 900, CY = 560, R = 220;
  function rad(d) { return d * Math.PI / 180; }
  function pt(phi, r) { return [CX + r * Math.cos(rad(phi)), CY - r * Math.sin(rad(phi))]; }

  function airScene(init) {
    return function (S, c) {
      var L = F.look;
      var sa = c.v('sa', init.sa), tt = c.v('tt', init.tt), tb = c.v('tb', init.tb);
      var tw = c.v('tw', init.tw), bw = c.v('bw', init.bw);
      var push = (tt - tb) / 40;                  // +1 = up, toward the top side
      var del = (tt - tb) * 0.5;                  // wake tilt in degrees, + = down on screen
      var dir = [Math.cos(rad(del)), Math.sin(rad(del))], nrm = [-dir[1], dir[0]];
      var P = pt(180 - tt, R), Q = pt(tb - 180, R);

      // pink wedges print first, under the violet ball
      c.part('note:ang:t', function () {
        L.angle(S, CX, CY, 180 - tt, 180, { r: 150, color: 'a1' });
        L.num(S, fmt(tt, 0) + '°', 330, 300, { size: 130 });
      });
      c.part('note:ang:b', function () {
        L.angle(S, CX, CY, 180, 180 + tb, { r: 150, color: 'a1' });
        L.num(S, fmt(tb, 0) + '°', 330, 820, { size: 130 });
      });

      c.part('wake', function (q) {
        var pts = [], n = 28, a0 = 180 - tt, a1 = tb - 180, Lw = 380 * q, sp = 30 * q;
        for (var i = 0; i <= n; i++) pts.push(pt(a0 + (a1 - a0) * i / n, R));
        pts.push([Q[0] + Lw * dir[0] + sp * nrm[0], Q[1] + Lw * dir[1] + sp * nrm[1]]);
        pts.push([P[0] + Lw * dir[0] - sp * nrm[0], P[1] + Lw * dir[1] - sp * nrm[1]]);
        L.poly(S, pts, { color: 'a1', tone: 0.35, seed: 'wake' });
        var M = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2];
        [190, 300, 400].forEach(function (d, k) {
          if (d > Lw + 40) return;
          var cx = M[0] + d * dir[0], cy = M[1] + d * dir[1];
          L.arc(S, cx, cy, 26 + 6 * k, 40 + 70 * k, 300 + 70 * k, { color: 'a1', w: 'thin' });
        });
      }, { dur: 0.9 });

      // the ball and its seam: fixed ground
      L.disc(S, CX, CY, R, { color: 'a2' });
      var s0 = pt(180 - sa, R - 8), s1 = pt(-sa, R - 8);
      L.line(S, s0[0], s0[1], s1[0], s1[1], { color: 'paper', w: 14 });

      c.part('air', function () {
        [1, -1].forEach(function (s) {
          [60, 130].forEach(function (off) {
            var pts = [];
            for (var x = 80; x <= 1840; x += 20) {
              var y;
              if (x < CX) y = CY - s * (off + R * Math.exp(-Math.pow((x - CX) / (R * 1.1), 2)));
              else y = CY - s * (off + R) + (x - CX) * Math.tan(rad(del)) * 0.8;
              pts.push([x, y]);
            }
            L.path(S, pts, { color: 'a1', w: 'thin' });
          });
        });
      }, { wipe: 'right', dur: 1.2 });

      function layer(side, th, wob, q) {
        var pts = [], n = 60, end = 4 + (th - 4) * q;
        for (var i = 0; i <= n; i++) {
          var a = 4 + (end - 4) * i / n;           // degrees round from the front
          var on = side > 0 ? Math.min(1, Math.max(0, (a - sa - 4) / 8)) : 1;   // top tumbles only past the seam
          var r = R + 18 + wob * on * 11 * Math.sin(a * 0.42);
          pts.push(pt(side * (180 - a), r));
        }
        L.path(S, pts, { color: 'a1', w: 'data' });
      }
      c.part('lay:top', function (q) { layer(1, tt, tw, q); }, { dur: 0.9 });
      c.part('lay:bot', function (q) { layer(-1, tb, bw, q); }, { dur: 0.9 });
      c.part('lay:sep:t', function () { var p = pt(180 - tt, R + 20); L.disc(S, p[0], p[1], 20, { color: 'a2' }); });
      c.part('lay:sep:b', function () { var p = pt(tb - 180, R + 20); L.disc(S, p[0], p[1], 20, { color: 'a2' }); });

      c.part('push', function (q) {
        if (Math.abs(push * q) < 0.15) return;          // no stub arrowhead while the push passes through zero
        var sg = push >= 0 ? 1 : -1, y0 = CY - sg * (R + 40);
        L.arrow(S, CX, y0, CX, y0 - 230 * push * q, { color: 'a2', w: 16 });
      }, { dur: 0.8 });

      c.part('note:bl', function () { L.term(S, 'boundary layer', 400, 140); });
      c.part('note:sp', function () { L.term(S, 'separation point', 420, 140); });
      c.part('note:turb', function () { L.term(S, 'turbulent', 360, 140); });
      c.part('note:lam', function () { L.term(S, 'laminar', 360, 960); });
      c.part('note:rev', function () { L.term(S, 'reverse swing', 400, 140); });
    };
  }
  var smooth = airScene({ sa: 0, tt: LAM, tb: LAM, tw: 0, bw: 0 });
  var tilted = airScene({ sa: 0, tt: LAM, tb: LAM, tw: 0, bw: 0 });
  var labelled = airScene({ sa: SA, tt: TUR, tb: LAM, tw: 1, bw: 0 });
  var fast = airScene({ sa: SA, tt: TUR, tb: LAM, tw: 1, bw: 0 });

  // ---- the formula ----
  var EQ = ['d', '=', '\\tfrac{1}{2}', 'a', 't', '^{2}'];
  function math(S, c) {
    var L = F.look;
    var row = L.eqRow(S, EQ, 960, 280, { size: 170 });
    c.part('eq:d', function () { row[0].draw(); });
    c.part('eq:rest', function () { row[1].draw(); row[2].draw(); });
    c.part('eq:a', function () { row[3].draw(); });
    c.part('eq:t', function () { row[4].draw(); row[5].draw(); });
    c.part('lab:d', function () { L.label(S, 'drift', row[0].box.cx, 460, { size: 56 }); });
    c.part('lab:a', function () { L.label(S, 'push', row[3].box.cx, 460, { size: 56 }); });
    c.part('lab:t', function () { L.label(S, 'time', row[4].box.cx + 20, 460, { size: 56 }); });
    c.part('val:t', function () {
      L.eq(S, 't = \\tfrac{' + fmt(LEN_M, 0) + '}{' + fmt(V, 0) + '} = ' + fmt(T, 2) + '\\,\\text{s}', 960, 640, { size: 110 });
    });
    c.part('val:d', function () {
      L.eq(S, 'd = \\tfrac{1}{2} \\times ' + fmt(ACC, 1) + ' \\times ' + fmt(T, 2) + '^{2} = ' + fmt(D, 1) + '\\,\\text{m}', 960, 860, { size: 110 });
    });
  }

  var w0 = words(fmt(D_CM, 0));
  F.film({ id: 'swing', name: 'How a cricket ball swings', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'Why does a cricket ball bend in the air?',
      draw: function (S) { F.look.card(S, ['Why does it', 'swing?']); } },

    { id: 'path', scene: 'path', draw: pitch, beats: [
      { say: 'A bowler aims the ball straight at the stumps.', show: 'aim', focus: 'aim', cam: 'wide' },
      { say: 'But on its way down, it bends to one side.', show: 'ball', focus: 'ball', set: { u: { to: 1, over: 2.4, as: 'linear' } } },
      { say: 'It misses the stumps by ' + w0 + ' centimetres.', show: 'gap', focus: 'gap', cam: { on: 'gap', fit: 0.5 }, pause: 0.6 } ] },
    { id: 'ask', scene: 'path', draw: pitch, min: 6, beats: [
      { say: 'Nothing touched it, so what pushed it sideways?', focus: ['ball', 'aim'], cam: 'wide', pause: 1.2 } ] },

    { id: 'guess', scene: 'spin', draw: spin, beats: [
      { say: 'The usual guess is spin, like a curling free kick.', show: 'spin', focus: 'spin', cam: 'wide' },
      { say: 'But a swing bowler keeps the seam bolt upright.', hide: 'spin', show: 'seam', focus: 'seam', cam: { on: 'seam', fit: 0.5 } },
      { say: 'There is no side spin at all, and still it bends.', show: 'zero', focus: 'zero', cam: 'wide' },
      { say: 'So the push must come from the air itself.', focus: null, pause: 0.5 } ] },

    { id: 'skin', scene: 'air', draw: smooth, beats: [
      { say: 'Sit on the ball and let the air rush past.', show: 'air', focus: 'air', cam: 'wide' },
      { say: 'A thin skin of air clings to the leather.', show: ['lay:top', 'lay:bot'], focus: ['lay:top', 'lay:bot'] },
      { say: 'The books call this skin the boundary layer.', show: 'note:bl', focus: ['lay:top', 'lay:bot', 'note:bl'] } ] },
    { id: 'letgo', scene: 'air', draw: smooth, beats: [
      { say: 'Round the back, the skin cannot hold on.', hide: 'note:bl', show: ['lay:sep:t', 'lay:sep:b'], focus: 'lay' , cam: { on: 'lay', fit: 0.6 } },
      { say: 'Where it lets go is the separation point.', show: 'note:sp', focus: ['lay', 'note:sp'], cam: 'wide' },
      { say: 'Behind it, the air churns in a messy trail.', hide: 'note:sp', show: 'wake', focus: 'wake', cam: { on: 'wake', fit: 0.55 } } ] },
    { id: 'even', scene: 'air', draw: smooth, beats: [
      { say: 'On this ball, both sides let go at ' + words(fmt(LAM, 0)) + ' degrees.', show: 'note:ang', focus: 'note:ang', cam: 'wide' },
      { say: 'So the trail points straight back, and nothing pushes sideways.', hide: 'note', focus: 'wake', pause: 0.6 } ] },

    { id: 'tilt', scene: 'seam', draw: tilted, beats: [
      { say: 'Now turn the seam ' + words(fmt(SA, 0)) + ' degrees to one side.', show: ['air', 'lay'], focus: 'lay', cam: 'wide',
        set: { sa: { to: SA, over: 1.4, as: 'spring' } } },
      { say: 'On the top, the air trips over the seam.', focus: 'lay:top', cam: { on: 'lay:top', fit: 0.6 }, set: { tw: { to: 1, over: 1.2 } } },
      { say: 'It tumbles and mixes: the books call it turbulent.', show: 'note:turb', focus: ['lay:top', 'note:turb'], cam: 'wide' },
      { say: 'The bottom stays smooth and orderly: laminar.', hide: 'note:turb', show: 'note:lam', focus: ['lay:bot', 'note:lam'] } ] },
    { id: 'grip', scene: 'seam', draw: tilted, beats: [
      { say: 'A tumbling skin grips longer before it lets go.', hide: 'note:lam', show: 'wake', focus: ['lay:top', 'wake'],
        set: { tt: { to: TUR, over: 2.0 } } },
      { say: 'The top lets go at ' + words(fmt(TUR, 0)) + ', the bottom still at ' + words(fmt(LAM, 0)) + '.', show: 'note:ang', focus: 'note:ang' } ] },
    { id: 'predict', scene: 'seam', draw: tilted, min: 7, beats: [
      { say: 'The trail is thrown downward. Which way goes the ball?', hide: 'note', focus: 'wake', cam: { on: 'wake', fit: 0.6 }, pause: 1.5 } ] },
    { id: 'push', scene: 'seam', draw: tilted, beats: [
      { say: 'Throw air down, and the ball is pushed up.', show: 'push', focus: 'push', cam: 'wide' },
      { say: 'Toward where the seam points: that is swing.', focus: ['push', 'lay'], pause: 0.8 } ] },

    { id: 'formula', scene: 'math', draw: math, beats: [
      { say: 'How far does a steady push carry it?', show: 'eq', focus: 'eq' },
      { say: 'd is the drift, how far it bends.', show: 'lab:d', focus: ['eq:d', 'lab:d'] },
      { say: 'a is the push, the speed it gains sideways each second.', hide: 'lab:d', show: 'lab:a', focus: ['eq:a', 'lab:a'] },
      { say: 'And t is the time in the air, squared.', hide: 'lab:a', show: 'lab:t', focus: ['eq:t', 'lab:t'] } ] },
    { id: 'numbers', scene: 'math', draw: math, beats: [
      { say: words(fmt(LEN_M, 0)) + ' metres at ' + words(fmt(V, 0)) + ' a second takes ' + words(fmt(T, 2)) + ' seconds.', hide: 'lab', show: 'val:t', focus: 'val:t' },
      { say: 'With a push of ' + words(fmt(ACC, 1)) + ', the drift is ' + words(fmt(D, 1)) + ' metres.', show: 'val:d', focus: 'val:d' },
      { say: 'That is the ' + w0 + ' centimetres we saw.', focus: ['val:d', 'eq'], pause: 0.6 } ] },

    { id: 'half', scene: 'late', draw: pitch, beats: [
      { say: 'Bowl it again, and stop it halfway down.', show: ['aim', 'ball'], focus: 'ball', cam: 'wide', set: { u: { to: 0.5, over: 1.6, as: 'out' } } },
      { say: 'Half the time gives only ' + words(fmt(DH_CM, 0)) + ' centimetres.', show: 'half', focus: 'half', cam: { on: ['half', 'ball'], fit: 0.6 } },
      { say: 'Because time is squared, half the time is a quarter of the drift.', focus: ['half', 'ball'], cam: 'wide' } ] },
    { id: 'late', scene: 'late', draw: pitch, beats: [
      { say: 'The second half adds the other ' + words(fmt(D_CM - DH_CM, 0)) + '.', focus: 'ball', set: { u: { to: 1, over: 1.6, as: 'in' } } },
      { say: 'So the ball bends late, right at the batter.', show: 'gap', focus: ['gap', 'ball'], pause: 0.6 } ] },

    { id: 'names', scene: 'names', draw: labelled, beats: [
      { say: 'The tumbling side, the turbulent one, grips longer.', show: ['air', 'lay:top', 'note:turb'], focus: ['lay:top', 'note:turb'], cam: 'wide' },
      { say: 'The smooth side, the laminar one, lets go early.', show: ['lay:bot', 'note:lam'], hide: 'note:turb', focus: ['lay:bot', 'note:lam'] },
      { say: 'Uneven separation points throw the trail to one side.', hide: 'note:lam', show: ['lay:sep', 'wake'], focus: ['lay:sep', 'wake'] },
      { say: 'And the ball moves toward the side that grips longer.', show: 'push', focus: 'push', pause: 0.8 } ] },

    { id: 'faster', scene: 'reverse', draw: fast, beats: [
      { say: 'Now bowl it much faster, at ' + words(fmt(FAST, 0)) + ' metres a second.', show: ['air', 'lay', 'wake', 'push'], focus: 'push', cam: 'wide' },
      { say: 'At that speed, the smooth side tumbles too.', focus: 'lay:bot', set: { bw: { to: 1, over: 1.0 }, tb: { to: TUR, over: 1.8, after: 0.4 } } },
      { say: 'And now the seam makes the top let go first.', focus: 'lay:top', set: { tt: { to: REV_TOP, over: 1.6 } } } ] },
    { id: 'flip', scene: 'reverse', draw: fast, beats: [
      { say: 'The trail swings up, and the ball goes the other way.', focus: ['push', 'wake'] },
      { say: 'Bowlers call this reverse swing.', show: 'note:rev', focus: ['push', 'note:rev'] },
      { say: 'Still, it moves toward the side that grips longer.', hide: 'note:rev', focus: ['lay:bot', 'push'], pause: 0.8 } ] },

    { id: 'end', card: true, say: 'The ball always bends toward the side where the air grips it longer.',
      draw: function (S) { F.look.card(S, ['Air grips,', 'ball follows']); } }
  ] });
})();
