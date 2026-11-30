/*
question:  Why does a new cricket ball bend sideways in the air?
wrong:     "Air slams into the raised seam and knocks the ball away from it." On the pitch the ball bends the other
           way: toward the side the seam points.
toy:       seam tilted 20 degrees. Smooth side: thin laminar layer lets go 80 degrees round from the front. Seam side:
           the seam trips the layer turbulent, it clings to 120 degrees. Wake tilts (120 - 80) / 2 = 20 degrees toward
           the smooth side, so the ball is pushed toward the seam. Pitch 20 m, flight 0.6 s (120 km/h), push 4 m/s^2:
           drift d = 1/2 a t^2 = 0.72 m at the batter, 0.18 m at halfway.
picture:   the ball from above, seam tilted, a thin skin of air on the smooth side and a churning one on the seam
           side, the wake thrown off at a slant.
moments:   ball: the seam turns off the line of flight. pitch: the ball rides and bends up, against the guess.
           flow: the seam tips, the top layer churns and its let-go point slides back, the wake swings.
           late: the halfway gap is a quarter of the end gap. eq: halve t, d falls to a quarter.
           break: speed counts up, both layers churn, the wake swings the other way.
terms:     boundary layer (the thin skin of slowed air), laminar (smooth sheets), turbulent (churning),
           separation (where the air lets go), wake (the trail of air behind). Break: reverse swing.
breaks:    near 150 km/h the smooth side turns turbulent by itself; the seam side now lets go first (100 vs 120),
           the wake tilts up and the ball swings away from the seam.
remember:  The seam makes one side's air cling longer, so the wake is thrown the other way and the ball follows the seam.
adv:       the ball scene is a Poster figure (a real ball, seam and stitches). Pitch, flow and formula stay plain.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, G = F.geo, K = F.kit;

  // ---- the toy, computed ----
  var SEAM = 20;                 // seam tilt, degrees off the line of flight
  var SLAM = 80, STURB = 120;    // let-go angle from the front: laminar, turbulent
  var TILT = (STURB - SLAM) / 2; // wake tilt, degrees
  var PITCH = 20, T = 0.6, A = 4;               // metres, seconds, m/s^2
  var KMH = PITCH / T * 3.6;                    // 120
  var D = 0.5 * A * T * T;                      // 0.72 m
  var DHALF = 0.5 * A * (T / 2) * (T / 2);      // 0.18 m
  var DCM = D * 100, DHCM = DHALF * 100;        // 72, 18
  var FAST = 150, SREV = 100;                   // fast speed, seam-side let-go when fast
  var TILTREV = (SREV - STURB) / 2;             // -10

  function rad(a) { return a * Math.PI / 180; }
  function at(cx, cy, a, r) { return [cx + r * Math.cos(rad(a)), cy - r * Math.sin(rad(a))]; }

  // ---- scene: the ball (a Poster figure, seen from above) ----
  var BX = 760, BY = 540, BR = 330;
  function seamBand(cx, cy, r, ang, h) {
    var c = Math.sqrt(r * r - h * h) - 4, ux = Math.cos(rad(ang)), uy = -Math.sin(rad(ang)), nx = -uy, ny = ux;
    return [[cx - ux * c + nx * h, cy - uy * c + ny * h], [cx + ux * c + nx * h, cy + uy * c + ny * h],
            [cx + ux * c - nx * h, cy + uy * c - ny * h], [cx - ux * c - nx * h, cy - uy * c - ny * h]];
  }
  function stitches(S, cx, cy, r, ang, off, sign) {
    var L = F.look, ux = Math.cos(rad(ang)), uy = -Math.sin(rad(ang)), nx = -uy, ny = ux;
    var c = Math.sqrt(r * r - off * off) - 26, s;
    for (s = -c; s <= c; s += 30) {
      var x = cx + ux * s + nx * off * sign, y = cy + uy * s + ny * off * sign;
      L.line(S, x - ux * 7 - nx * 9 * sign, y - uy * 7 - ny * 9 * sign, x + ux * 7 + nx * 9 * sign, y + uy * 7 + ny * 9 * sign,
        { color: 'paper', w: 5 });
    }
  }
  function ball(S, c) {
    var L = F.look, turn = c.v('turn', 0);
    L.disc(S, BX, BY, BR, { color: 'a1' });
    L.path(S, G.turn(G.ellipse(BX - 150, BY - 170, 78, 34), BX - 150, BY - 170, 35), { fill: 'paper', w: 0, closed: true, seed: 'shine' });
    c.part('seam', function () {
      L.poly(S, seamBand(BX, BY, BR, turn, 24), { color: 'a2', seed: 'seam' });
      stitches(S, BX, BY, BR, turn, 44, 1);
      stitches(S, BX, BY, BR, turn, 44, -1);
    });
    c.part('dir', function (q) {
      L.arrow(S, BX + BR + 40, BY, BX + BR + 40 + 290 * q, BY, { color: 'a2' });
      L.tag(S, 'flight', BX + BR + 190, BY + 70);
    }, { dur: 0.8 });
    c.part('ang', function () {
      var p0 = at(BX, BY, turn, BR + 40), p1 = at(BX, BY, turn, BR + 290);
      L.line(S, p0[0], p0[1], p1[0], p1[1], { color: 'a1', w: 'guide' });
      L.arc(S, BX, BY, BR + 230, 0, turn, { color: 'a1', w: 'thin' });
      var lp = at(BX, BY, turn / 2, BR + 400);
      L.label(S, fmt(SEAM, 0) + '°', lp[0], lp[1], { size: 64 });
    });
  }

  // ---- scene: the pitch, from above (plain diagram; sideways drawn larger than life) ----
  var X0 = 200, X1 = 1480, XS = 250, XE = 1430, YL = 620, DPX = 300;
  function bpos(f) { return [XS + (XE - XS) * f, YL - DPX * f * f]; }
  function pitch(S, c) {
    var L = F.look, f = c.v('f', 0);
    c.part('ends', function () {
      [X0, X1].forEach(function (x, k) {
        [-34, 0, 34].forEach(function (dy) { L.disc(S, x, YL + dy, 12, { color: 'a2' }); });
        L.label(S, k ? 'batter' : 'bowler', x, YL + 150, { size: 48 });
      });
    });
    c.part('line', function (q) {
      L.line(S, XS, YL, XS + (XE - XS) * q, YL, { color: 'soft', w: 'guide' });
    }, { wipe: 'right', dur: 0.9 });
    c.part('guess', function (q) {
      L.arrow(S, 1300, YL + 40, 1300, YL + 40 + 220 * q, { color: 'a2' });
      L.tag(S, 'guess', 1180, YL + 150);
    }, { dur: 0.7 });
    c.part('ball', function () {
      if (f > 0.005) L.path(S, K.trail(bpos, f), { color: 'a1', w: 'thin' });
      var p = bpos(f);
      L.disc(S, p[0], p[1], 36, { color: 'a1' });
      var a = at(p[0], p[1], SEAM, 34), b = at(p[0], p[1], SEAM + 180, 34);
      L.line(S, a[0], a[1], b[0], b[1], { color: 'a2', w: 8 });
    });
    c.part('gap:end', function () {
      L.gap(S, XE + 90, YL - DPX, YL, { color: 'a1', label: fmt(DCM, 0) + ' cm' });
    });
    c.part('gap:half', function () {
      var p = bpos(0.5);
      L.gap(S, p[0], p[1], YL, { color: 'a1' });
      L.label(S, fmt(DHCM, 0) + ' cm', p[0] - 120, p[1] - 70, { size: 52, caps: false });
    });
  }

  // ---- scene: the air past the ball, from above, riding with the ball (plain diagram) ----
  var CX = 960, CY = 540, R = 240;
  function layer(S, sign, sEnd, ampFn, color) {
    var F2 = F.look, pts = [], a;
    for (a = 0; a <= sEnd; a += 1.5) {
      var r = R + 15 + ampFn(a) * 9 * Math.sin(a * 0.9);
      pts.push(at(CX, CY, sign * a, r));
    }
    F2.path(S, pts, { color: color || 'a2', w: 9 });
  }
  function flow(S, c) {
    var L = F.look, seam = c.v('seam', 0), trip = c.v('trip', 0), fast = c.v('fast', 0);
    var sTop = SLAM + (STURB - SLAM) * trip + (SREV - STURB) * fast;
    var sBot = SLAM + (STURB - SLAM) * fast;
    var tilt = (sTop - sBot) / 2, om = 180 + tilt;
    var pT = at(CX, CY, sTop, R), pB = at(CX, CY, -sBot, R);

    // ground: the ball (hollow), its seam, the air coming at it
    L.path(S, G.regular(90, CX, CY, R, 0), { color: 'a1', w: 'data', closed: true });
    var s0 = at(CX, CY, seam, R - 6), s1 = at(CX, CY, seam + 180, R - 6);
    L.line(S, s0[0], s0[1], s1[0], s1[1], { color: 'a1', w: 16 });
    [-120, 0, 120].forEach(function (dy) { L.arrow(S, CX + R + 420, CY + dy, CX + R + 150, CY + dy, { color: 'a2', w: 'thin' }); });

    c.part('skin:top', function () {
      layer(S, 1, sTop, function (a) { return a > seam + 4 ? trip : 0; });
    });
    c.part('skin:bot', function () {
      layer(S, -1, sBot, function () { return fast; });
    });
    c.part('let:top', function () {
      L.arc(S, CX, CY, R + 55, 0, sTop, { color: 'a1', w: 'thin' });
      L.disc(S, pT[0], pT[1], 16, { color: 'a2' });
      var lp = at(CX, CY, sTop / 2, R + 150);
      L.label(S, fmt(sTop, 0) + '°', lp[0], lp[1], { size: 56 });
    });
    c.part('let:bot', function () {
      L.arc(S, CX, CY, R + 55, -sBot, 0, { color: 'a1', w: 'thin' });
      L.disc(S, pB[0], pB[1], 16, { color: 'a2' });
      var lp = at(CX, CY, -sBot / 2, R + 150);
      L.label(S, fmt(sBot, 0) + '°', lp[0], lp[1], { size: 56 });
    });
    c.part('wake', function (q) {
      var e1 = at(pT[0], pT[1], om - 10, 440 * q), e2 = at(pB[0], pB[1], om + 10, 440 * q);
      L.line(S, pT[0], pT[1], e1[0], e1[1], { color: 'a2', w: 'thin' });
      L.line(S, pB[0], pB[1], e2[0], e2[1], { color: 'a2', w: 'thin' });
      var a0 = at(CX, CY, om, R + 50), a1 = at(CX, CY, om, R + 50 + 330 * q);
      L.arrow(S, a0[0], a0[1], a1[0], a1[1], { color: 'a2' });
    }, { dur: 0.9 });
    c.part('push', function (q) {
      var len = 11 * tilt * q;
      if (Math.abs(len) > 8) L.arrow(S, CX, CY + 0.15 * len, CX, CY - len, { color: 'a1', w: 14 });
    }, { dur: 0.8 });
    c.part('speed', function () {
      var b = L.num(S, fmt(KMH + (FAST - KMH) * fast, 0), 1480, 170, { size: 150 });
      L.label(S, 'km/h', b.r + 20, 190, { size: 52, caps: false, anchor: 'start' });
    });
    c.part('term:bl', function () { L.term(S, 'boundary layer', 480, 150); });
    c.part('term:lam', function () { L.term(S, 'laminar', 480, 150); });
    c.part('term:sep', function () { L.term(S, 'separation', 480, 150); });
    c.part('term:turb', function () { L.term(S, 'turbulent', 480, 150); });
    c.part('term:wake', function () { L.term(S, 'wake', 480, 150); });
    c.part('term:rev', function () { L.term(S, 'reverse swing', 480, 940); });
  }

  // ---- scene: the formula (plain) ----
  function eqScene(S, c) {
    var L = F.look, tt = c.v('tt', T);
    var row = L.eqRow(S, ['d', '=', '\\tfrac{1}{2}', 'a', 't', '^{2}'], 960, 500, { size: 150, gap: 90 });
    var bd = row[0].box, ba = row[3].box, bt = row[4].box;
    c.part('eq', function () { row[1].draw(); row[2].draw(); row[5].draw(); });
    c.part('d', function () {
      row[0].draw();
      L.gap(S, bd.cx, 170, 330, { color: 'a1' });
      L.label(S, 'drift', bd.cx, bd.b + 90, { size: 52 });
    });
    c.part('a', function () {
      row[3].draw();
      L.arrow(S, ba.cx, 340, ba.cx, 170, { color: 'a1', w: 12 });
      L.label(S, 'push', ba.cx, ba.b + 90, { size: 52 });
    });
    c.part('t', function () {
      row[4].draw();
      L.path(S, G.regular(48, bt.cx, 255, 75, 0), { color: 'a2', w: 'data', closed: true });
      L.line(S, bt.cx, 255, bt.cx + 40, 205, { color: 'a2', w: 8 });
      L.label(S, 'time', bt.cx, bt.b + 90, { size: 52 });
    });
    c.part('num', function () {
      var d = 0.5 * A * tt * tt;
      L.eq(S, 'd = \\tfrac{1}{2} \\times ' + fmt(A, 0) + ' \\times ' + fmt(tt, 1) + '^{2} = ' + fmt(d, 2) + '\\,\\text{m}', 960, 880, { size: 96 });
    });
  }

  F.film({ id: 'swing', name: 'How a cricket ball swings', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'Why does a cricket ball bend sideways in the air?',
      draw: function (S) { F.look.card(S, ['How does', 'a ball swing?']); } },

    { id: 'ball', scene: 'ball', draw: ball, beats: [
      { say: 'Start with a new cricket ball, seen from above.', cam: 'wide' },
      { say: 'Round its middle runs a raised seam of stitches.', show: 'seam', focus: 'seam', cam: { on: 'seam', z: 1.3 } } ] },
    { id: 'aim', scene: 'ball', draw: ball, beats: [
      { say: 'It flies along this line,', show: 'dir', focus: 'dir', cam: 'wide' },
      { say: 'and the bowler tips the seam a little to one side,', set: { turn: { to: SEAM, over: 1.6 } }, focus: 'seam', pause: 0.3 },
      { say: 'about ' + words(fmt(SEAM, 0)) + ' degrees off the line.', show: 'ang', focus: 'ang', pause: 0.6 } ] },

    { id: 'pitch', scene: 'pitch', draw: pitch, beats: [
      { say: 'From bowler to batter is ' + words(fmt(PITCH, 0)) + ' metres.', show: ['ends', 'line'], focus: 'line', cam: 'wide' },
      { say: 'The ball leaves with its seam tipped toward the top.', show: 'ball', focus: 'ball', cam: { on: 'ball', z: 1.8 } } ] },
    { id: 'guess', scene: 'pitch', draw: pitch, beats: [
      { say: 'A fair guess: air hits the seam and knocks the ball away, down.', show: 'guess', focus: 'guess', cam: 'wide' },
      { say: 'Which way will it really bend?', focus: 'ball', pause: 1.2 } ] },
    { id: 'ride', scene: 'pitch', draw: pitch, beats: [
      { say: 'Let it fly.', set: { f: { to: 1, over: 2.6, as: 'linear' } }, focus: 'ball', pause: 1.6 },
      { say: 'It bends up, toward the side the seam points.', focus: 'ball' },
      { say: 'So the guess fails: the push is toward the seam.', focus: ['ball', 'guess'], pause: 0.4 } ] },
    { id: 'drift', scene: 'pitch', draw: pitch, beats: [
      { say: 'By the batter it has moved ' + words(fmt(DCM, 0)) + ' centimetres sideways.', show: 'gap:end', hide: 'guess', focus: 'gap:end', pause: 0.6 } ] },

    { id: 'air', scene: 'flow', draw: flow, beats: [
      { say: 'Now ride along with the ball, and let the air stream past.', cam: 'wide' },
      { say: 'Right against the ball, the air is slowed into a thin skin.', show: 'skin', focus: 'skin' },
      { say: 'The books call this skin the boundary layer.', show: 'term:bl', focus: ['skin', 'term:bl'], pause: 0.6 } ] },
    { id: 'lam', scene: 'flow', draw: flow, beats: [
      { say: 'With the seam straight, it slides by in smooth sheets,', hide: 'term:bl', focus: 'skin' },
      { say: 'and smooth sheets are called laminar.', show: 'term:lam', focus: ['skin', 'term:lam'] },
      { say: 'A laminar skin is weak, so it lets go early.', hide: 'term:lam', show: 'let', focus: 'let' } ] },
    { id: 'sep', scene: 'flow', draw: flow, beats: [
      { say: 'Each side lets go ' + words(fmt(SLAM, 0)) + ' degrees round from the front.', focus: 'let' },
      { say: 'That letting go is called separation.', show: 'term:sep', focus: ['let', 'term:sep'] },
      { say: 'Both sides match, so the air behind goes straight back.', hide: 'term:sep', show: 'wake', focus: 'wake', pause: 0.5 } ] },
    { id: 'trip', scene: 'flow', draw: flow, beats: [
      { say: 'Now tip the seam, the way the bowler did.', set: { seam: { to: SEAM, over: 1.4 } }, focus: 'skin:top', pause: 0.3 },
      { say: 'Its ridge trips the top skin into a churning mess,', set: { trip: { to: 1, over: 1.8 } }, hide: 'let:bot', focus: 'skin:top', cam: { on: 'skin:top', z: 1.4 }, pause: 0.4 },
      { say: 'and churning air is called turbulent.', show: 'term:turb', focus: ['skin:top', 'term:turb'], cam: 'wide' } ] },
    { id: 'cling', scene: 'flow', draw: flow, beats: [
      { say: 'Turbulent air hugs the ball harder, so it clings longer.', hide: 'term:turb', focus: 'skin:top' },
      { say: 'The top side now lets go at ' + words(fmt(STURB, 0)) + ' degrees,', focus: 'let:top' },
      { say: 'while the smooth side still lets go at ' + words(fmt(SLAM, 0)) + '.', show: 'let:bot', focus: 'let:bot', pause: 0.5 } ] },
    { id: 'slant', scene: 'flow', draw: flow, beats: [
      { say: 'So the air behind leaves on a slant,', focus: 'wake', cam: 'wide' },
      { say: 'tipped ' + words(fmt(TILT, 0)) + ' degrees toward the smooth side.', focus: 'wake', pause: 0.4 },
      { say: 'This trail of air is called the wake.', show: 'term:wake', focus: ['wake', 'term:wake'], pause: 0.5 } ] },
    { id: 'push', scene: 'flow', draw: flow, beats: [
      { say: 'The ball throws the wake down, so the air shoves the ball up.', hide: 'term:wake', show: 'push', focus: 'push', pause: 0.6 },
      { say: 'That sideways shove is the swing.', focus: 'push', pause: 0.6 } ] },

    { id: 'late', scene: 'pitch', draw: pitch, beats: [
      { say: 'That shove keeps on for the whole flight.', show: ['ends', 'line', 'ball'], set: { f: { to: 1, over: 2.4, as: 'linear' } }, focus: 'ball', cam: 'wide', pause: 1.2 },
      { say: 'At halfway the ball has moved only ' + words(fmt(DHCM, 0)) + ' centimetres,', show: 'gap:half', hide: 'ends', focus: 'gap:half', cam: { on: 'gap:half', z: 1.8 } },
      { say: 'a quarter of the ' + words(fmt(DCM, 0)) + ' at the end.', show: ['gap:end', 'ends'], focus: 'gap', cam: 'wide', pause: 0.6 },
      { say: 'So most of the bend comes late.', focus: 'ball', pause: 0.5 } ] },

    { id: 'eq', scene: 'eq', draw: eqScene, beats: [
      { say: 'Written down, the drift takes one line.', show: 'eq', focus: 'eq', cam: 'wide' },
      { say: 'd is the drift, the gap at the batter.', show: 'd', focus: 'd' },
      { say: 'a is the push, how fast it adds sideways speed.', show: 'a', focus: 'a' },
      { say: 't is the time in flight, and it is squared.', show: 't', focus: 't' } ] },
    { id: 'nums', scene: 'eq', draw: eqScene, beats: [
      { say: 'At ' + words(fmt(KMH, 0)) + ' kilometres an hour, the flight takes ' + words(fmt(T, 1)) + ' seconds.', focus: 't' },
      { say: 'With a push of ' + words(fmt(A, 0)) + ', the drift is ' + words(fmt(D, 2)) + ' metres.', show: 'num', focus: 'num', pause: 0.5 },
      { say: 'Halve the time, and the drift falls to a quarter.', set: { tt: { to: T / 2, over: 1.6 } }, focus: 'num', pause: 0.8 } ] },

    { id: 'back', scene: 'flow', draw: flow, beats: [
      { say: 'Back to the tipped seam at ' + words(fmt(KMH, 0)) + '.', show: ['skin', 'let', 'wake', 'push'], set: { seam: SEAM, trip: 1, over: 0.4 }, focus: 'push', cam: 'wide' },
      { say: 'Now bowl it much faster, near ' + words(fmt(FAST, 0)) + '.', show: 'speed', hide: 'let', set: { fast: { to: 1, over: 2.4 } }, focus: 'speed', pause: 0.6 } ] },
    { id: 'fast', scene: 'flow', draw: flow, beats: [
      { say: 'The smooth side turns turbulent on its own,', show: 'let:bot', focus: 'skin:bot' },
      { say: 'and now the seam side lets go first.', show: 'let:top', focus: 'let:top', pause: 0.4 },
      { say: 'The wake tips up, so the shove points down.', hide: 'speed', focus: 'push', pause: 0.5 } ] },
    { id: 'rev', scene: 'flow', draw: flow, beats: [
      { say: 'The ball swings away from the seam.', hide: 'let', focus: 'push' },
      { say: 'Players call this reverse swing.', show: 'term:rev', focus: ['push', 'term:rev'], pause: 0.8 } ] },

    { id: 'keep', scene: 'ball', draw: ball, beats: [
      { say: 'So below that speed, tip the seam,', show: ['seam', 'dir'], set: { turn: { to: SEAM, over: 1.6 } }, focus: 'seam', cam: 'wide' },
      { say: 'one side of air clings longer, and the ball follows the seam.', focus: 'seam', pause: 1.0 } ] },
    { id: 'end', card: true, say: 'The seam steers the air, and the air steers the ball.',
      draw: function (S) { F.look.card(S, ['The seam', 'steers', 'the air']); } }
  ] });
})();
