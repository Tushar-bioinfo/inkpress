/* real — proof film for the "real thing, real motion" kit (L.figure, L.within, L.shade, L.shine, L.texture, L.along,
   L.lens, L.flow, L.eddies, K.field, K.stream, K.wave, c.now). Not a lesson: each scene proves one promise.

   BRIEF
   question: why does a cricket ball curve in the air?
   hook:     one half of the ball is polished, the other is left rough, and the seam is held at an angle
   wrong:    the bowler's hand puts the curve on it
   chain:    air meets the ball -> a thin skin of air rides the surface -> on the polished half the skin lets go early
             -> the seam churns the skin on the other half, so it holds on further round -> the wake leaves tilted
             -> the ball is shoved the other way
   scenes:   thing (the ball, close) · air (the same ball in moving air) · skin (two lenses on the skin of air) ·
             flight (the same ball, small, on its path) · stuff (other surfaces and another medium: the kit is general)

   Run: fable check real -> fable strip real air skin flight */
(function () {
  var F = Fable, G = F.geo, K = F.kit;

  /* ---------------------------------------------------------------- NUMBERS */
  var WIND = 420;                                   /* px per second, left to right */
  var EARLY = 80, LATE = 126;                       /* degrees round from the front where the skin of air lets go */
  var SEAM = 70;                                    /* turn of the ball in the top view: the seam sits 20 degrees off the wind */
  var A = { x: 700, y: 560, r: 150 };               /* the ball in the air scene */
  var B = { x: 400, y: 540, r: 150 };
  var TOP = { light: 180 };                         /* seen from above, the light comes from the front */               /* the ball in the skin scene */

  /* ---------------------------------------------------------------- THE THING: drawn once, used in every scene
     Local units: radius 100, the seam runs top to bottom, the polished half is on the left, the rough half on the
     right. bulge 0 = the seam seen edge-on (a straight band, the view from above); 30 = seen from the side. */
  function seamLine(bulge, d) {
    var rho = Math.sqrt(Math.max(0, 1 - d * d / 1e4)), pts = [];
    for (var th = -90; th <= 90; th += 5) { var a = th * Math.PI / 180; pts.push([bulge * rho * Math.cos(a) + d, 100 * rho * Math.sin(a)]); }
    return pts;
  }
  function halves(bulge) {
    var seam = seamLine(bulge, 0), left = seam.slice(), right = seam.slice(), a;
    for (a = 95; a <= 265; a += 5) left.push([100 * Math.cos(a * Math.PI / 180), 100 * Math.sin(a * Math.PI / 180)]);        /* bottom, round the left, to the top */
    for (a = 85; a >= -85; a -= 5) right.push([100 * Math.cos(a * Math.PI / 180), 100 * Math.sin(a * Math.PI / 180)]);
    return { left: left, right: right };
  }
  function ball(S, pose, o) {
    var L = F.look, bulge = (o && o.bulge) || 0, light = (o && o.light) || 135;
    return L.figure(S, 'ball', pose, function (P) {
      var body = P(G.ellipse(0, 0, 100, 100, 72)), h = halves(bulge), fine = P.k >= 1, tiny = P.k < 0.6;
      L.path(S, body, { fill: 'a1', stroke: false });                                  /* the leather: one pink plate */
      L.within(S, body, function () {
        if (!tiny) {
          L.texture(S, P(h.right), 'scuff', { n: 30, size: P.len(13), w: Math.max(3, P.len(2.6)), color: 'paper', smooth: false });   /* the rough half: worn */
          if (fine) L.texture(S, P(h.right), 'stipple', { n: 46, size: P.len(1.5), color: 'a2', smooth: false });
        }
        L.path(S, P(seamLine(bulge, 0)), { color: 'a2', w: Math.max(4, P.len(8)) });   /* the seam: a raised ridge */
        if (!tiny) [-21, -11, 11, 21].forEach(function (d) {                           /* four rows of stitches */
          if (!fine && Math.abs(d) > 15) return;
          L.along(S, P(seamLine(bulge, d)), { mark: 'slant', slant: d < 0 ? 62 : 118, pitch: P.len(fine ? 12 : 17), len: P.len(8.5), w: Math.max(3, P.len(2.7)), color: 'a2' });
        });
      });
      if (!(o && o.near)) L.shade(S, body, { light: light, depth: 0.13 });        /* under a lens the form is too large to read: leave it out */                                    /* the side away from the light */
      if (!tiny) L.shine(S, P(h.left), { light: light, size: 0.2, at: 0.5, smooth: false });       /* polish catches the light */
    });
  }

  /* ---------------------------------------------------------------- THE MEDIUM: one field, used by two scenes */
  function air(b, late) {                            /* late 0 = both sides let go together, 1 = the seam side holds on */
    return K.field({ wind: [WIND, 0], body: { x: b.x, y: b.y, r: b.r, skin: 22, leave: [EARLY, EARLY + (LATE - EARLY) * late] } });
  }
  /* the point on the ball `deg` round from the front: side 1 = the upper (seam) side, -1 = the lower (polished) side */
  function onBall(b, deg, side, k) {
    var a = deg * Math.PI / 180;
    return [b.x - Math.cos(a) * b.r * (k || 1), b.y - side * Math.sin(a) * b.r * (k || 1)];
  }

  /* ---------------------------------------------------------------- SCENES */
  function thing(S, c) {
    var L = F.look;
    c.part('ball', function () { ball(S, { x: 960, y: 560, k: 3.5, turn: 0 }, { bulge: 30 }); });
    c.part('name:seam', function () {
      var n = L.label(S, 'seam', 1100, 108, { size: 50 });
      L.link(S, n, G.box(1052, 300, 16, 16), { w: 'thin', color: 'a2' });
    });
    c.part('name:shiny', function () {
      var n = L.label(S, 'polished', 300, 330, { size: 50 });
      L.link(S, n, G.box(650, 440, 10, 10), { w: 'thin', color: 'a2' });
    });
    c.part('name:rough', function () {
      var n = L.label(S, 'rough', 1640, 800, { size: 50 });
      L.link(S, n, G.box(1300, 640, 10, 10), { w: 'thin', color: 'a2' });
    });
  }

  function airScene(S, c) {
    var L = F.look, late = c.v('late', 0), f = air(A, late), b = f.bodies[0];
    c.part('air:flow', function () {
      L.flow(S, K.streams(f, K.rake(-200, 250, -200, 870, 12), { n: 420 }), { t: c.now, w: 7, dash: 0.26, every: 0.95, seed: 'air' });
    });
    c.part('air:wake', function () {
      L.eddies(S, b.trail.slice(0, 30), { t: c.now, n: 5, r: [16, 58], life: 3.6, wander: 22, w: 6, color: 'a2', seed: 'wake' });
    });
    c.part('air:ball', function () { ball(S, { x: A.x, y: A.y, k: A.r / 100, turn: SEAM }, TOP); });
    c.part('name:early', function () {
      var n = L.label(S, 'lets go early', 420, 990, { size: 46 });
      L.link(S, n, G.box(b.sa[0] - 12, b.sa[1] + 4, 12, 12), { w: 'thin', color: 'a2' });
    });
    c.part('name:late', function () {
      var n = L.label(S, 'holds on', 1200, 112, { size: 46 });
      L.link(S, n, G.box(b.sb[0] + 4, b.sb[1] - 22, 12, 12), { w: 'thin', color: 'a2' });
    });
    c.part('name:push', function (q) {
      L.arrow(S, A.x - 30, A.y - A.r - 26, A.x - 30, A.y - A.r - 26 - 170 * q, { color: 'a1', w: 18, head: 64 });
      L.label(S, 'push', A.x - 30, 112, { size: 46 });
    });
  }

  function skin(S, c) {
    var L = F.look, f = air(B, 1), t = c.now;
    var up = K.streams(f, K.rake(B.x - 330, B.y - 34, B.x - 330, B.y - 3, 5), { n: 900 });       /* the air that passes closest */
    var dn = K.streams(f, K.rake(B.x - 330, B.y + 3, B.x - 330, B.y + 34, 5), { n: 900 });
    var far = K.streams(f, K.rake(B.x - 330, B.y - 300, B.x - 330, B.y + 300, 8), { n: 300, box: [0, 0, 800, 1080] });
    var sU = onBall(B, 96, 1), sD = onBall(B, 96, -1);
    c.part('ball', function () {
      L.flow(S, far, { t: t, w: 5, base: 0.2, seed: 'skin' });
      ball(S, { x: B.x, y: B.y, k: B.r / 100, turn: SEAM }, TOP);
    });
    function lensOf(name, spot, to, lines, churn) {
      c.part(name, function () {
        L.lens(S, { at: spot, r: 32, to: to, R: 222 }, function (Z) {
          L.flow(S, lines, { t: t, via: Z, w: 9, dash: 0.5, every: 1.1, base: 0.2, seed: name, lint: false });
          if (churn) {
            var arc = [];
            for (var a = 86; a <= 112; a += 2) arc.push(onBall(B, a, 1, 1.05));
            L.eddies(S, Z(arc), { t: t, n: 4, r: [14, 40], life: 2.6, rate: 1.1, spin: -1, w: 6, seed: name });
          }
          ball(S, Z.pose({ x: B.x, y: B.y, k: B.r / 100, turn: SEAM }), { light: 180, near: true });
        });
      });
    }
    lensOf('up:lens', sU, [1120, 296], up, true);
    lensOf('down:lens', sD, [1120, 784], dn, false);
    c.part('up:name', function () { L.label(S, 'churned:', 1640, 250, { size: 46 }); L.label(S, 'it holds on', 1640, 322, { size: 46 }); });
    c.part('down:name', function () { L.label(S, 'smooth:', 1640, 758, { size: 46 }); L.label(S, 'it lets go', 1640, 830, { size: 46 }); });
  }

  function flight(S, c) {
    var L = F.look, go = c.v('go', 0), X0 = 220, X1 = 1560, Y0 = 640;
    function at(u) { return [X0 + (X1 - X0) * u, Y0 - 250 * Math.pow(u, 2.6)]; }
    var path = G.fn(function (u) { return at(u)[1]; }, 0, 1, 60).map(function (p) { return [X0 + (X1 - X0) * p[0], p[1]]; });
    c.part('pitch:aim', function () { L.line(S, X0, Y0, X1 + 130, Y0, { w: 'guide', color: 'a2' }); });
    c.part('pitch:stumps', function () { [-46, 0, 46].forEach(function (d) { L.block(S, X1 + 150, Y0 + d - 13, 70, 26, { color: 'a2' }); }); });
    c.part('ball:trail', function () { if (go > 0.01) L.path(S, G.slice(path, 0, G.len(path) * go), { color: 'a1', w: 10, seed: 'trail' }); });
    c.part('ball:it', function () { var p = at(go); ball(S, { x: p[0], y: p[1], k: 0.62, turn: SEAM }, TOP); });
    c.part('ball:name', function () { L.label(S, 'late swing', 1180, 250, { size: 50 }); });
  }

  function stuff(S, c) {
    var L = F.look, t = c.now;
    c.part('made:wood', function () {
      L.figure(S, 'wood', { x: 330, y: 330, k: 1 }, function (P) {
        var pl = P([[-170, -110], [170, -110], [170, 110], [-170, 110]]);
        L.path(S, pl, { fill: 'a1', stroke: false, smooth: false });
        L.texture(S, pl, 'grain', { angle: 4, gap: 26, w: 5, color: 'a2', smooth: false });
        L.shade(S, pl, { light: 135, depth: 0.14, smooth: false });
      });
      L.label(S, 'wood', 330, 510, { size: 44 });
    });
    c.part('made:stone', function () {
      L.figure(S, 'stone', { x: 760, y: 330, k: 1 }, function (P) {
        var st = P([[-150, 20], [-110, -80], [-10, -120], [110, -90], [160, 10], [100, 100], [-60, 110]]);
        L.path(S, st, { fill: 'a2', stroke: false });
        L.texture(S, st, 'stipple', { n: 70, size: 5, color: 'paper' });
        L.shade(S, st, { light: 135, depth: 0.2, color: 'a1' });
      });
      L.label(S, 'stone', 760, 510, { size: 44 });
    });
    c.part('made:steel', function () {
      L.figure(S, 'steel', { x: 1170, y: 330, k: 1 }, function (P) {
        var sp = P(G.ellipse(0, 0, 125, 125, 60));
        L.path(S, sp, { fill: 'a2', stroke: false });
        L.shine(S, sp, { light: 135, kind: 'rim', size: 0.2 });
        L.shine(S, sp, { light: 135, size: 0.2, at: 0.5 });
      });
      L.label(S, 'steel', 1170, 510, { size: 44 });
    });
    c.part('made:cloth', function () {
      L.figure(S, 'cloth', { x: 1590, y: 330, k: 1 }, function (P) {
        var top = K.wave([[-160, -100], [160, -100]], { amp: 12, len: 150, t: t, speed: 90 }), bot = K.wave([[-160, 100], [160, 100]], { amp: 12, len: 150, t: t, speed: 90 });
        var cl = P(top.concat(bot.reverse()));
        L.path(S, cl, { fill: 'a1', stroke: false, smooth: false });
        L.texture(S, cl, 'hatch', { angle: 90, gap: 22, w: 6, color: 'paper', smooth: false });
      });
      L.label(S, 'cloth', 1590, 510, { size: 44 });
    });
    c.part('blood:vessel', function () {
      var cy = 800, half = function (x) { return 120 - 66 * Math.exp(-Math.pow((x - 960) / 230, 2)); };
      var f = K.field(function (x, y) {
        var h = half(x), dh = (half(x + 1) - half(x - 1)) / 2, vx = 150 * 120 / h;
        return [vx, vx * (y - cy) / h * dh];
      });
      var lines = K.streams(f, K.rake(170, cy - 84, 170, cy + 84, 5), { n: 400, box: [160, 0, 1760, 1080] });
      var wallT = G.fn(function (x) { return cy - half(x) - 12; }, 170, 1750, 80), wallB = G.fn(function (x) { return cy + half(x) + 12; }, 170, 1750, 80);
      L.path(S, wallT, { color: 'a2', w: 14, seed: 'wt' });
      L.path(S, wallB, { color: 'a2', w: 14, seed: 'wb' });
      L.flow(S, lines, { t: t, dots: true, w: 15, every: 0.62, base: 0, color: 'a1', seed: 'cells' });
    });
    c.part('blood:name', function () { L.label(S, 'narrow: faster', 960, 1000, { size: 44 }); });
  }

  function card(lines) { return function (S) { F.look.card(S, lines); }; }

  /* ---------------------------------------------------------------- SHOTS AND BEATS */
  F.film({
    id: 'real', name: 'A real thing, in real motion', theme: 'riso', voice: 'af_heart',
    shots: [
      { id: 'card', card: true, say: 'Why does a cricket ball curve in the air?', draw: card(['Why does', 'the ball', 'curve?']) },
      { id: 'thing', scene: 'thing', draw: thing, beats: [
        { say: 'This is the ball, with a raised seam stitched round its middle.', show: ['ball', 'name:seam'], focus: ['ball', 'name:seam'] },
        { say: 'One half is kept polished, and the other half is left rough.', show: ['name:shiny', 'name:rough'], focus: ['ball', 'name:shiny', 'name:rough'] } ] },
      { id: 'air', scene: 'air', draw: airScene, beats: [
        { say: 'Air streams round the ball and lets go of it at the back.', show: 'air', focus: 'air' },
        { say: 'On the polished half the air lets go early.', show: 'name:early', focus: ['air', 'name:early'] },
        { say: 'The seam churns the air on the other half, so it holds on further round.', show: 'name:late', focus: ['air', 'name:late'], set: { late: 1, over: 2.4 } },
        { say: 'The wake leaves tilted, and the ball is pushed the other way.', show: 'name:push', focus: ['air', 'name:push'] } ] },
      { id: 'skin', scene: 'skin', draw: skin, beats: [
        { say: 'Look closely at the thin skin of air that rides on the ball.', show: 'ball', focus: 'ball' },
        { say: 'Behind the seam it is churned, and fast air keeps it pressed to the leather.', show: 'up', focus: ['ball', 'up'] },
        { say: 'On the polished half it slides smoothly, runs out of speed, and peels away.', show: 'down', focus: ['ball', 'down'] } ] },
      { id: 'flight', scene: 'flight', draw: flight, beats: [
        { say: 'So the same ball, sent straight, drifts off its line late in its flight.', show: ['pitch', 'ball'], focus: 'ball', set: { go: 1, over: 3.2 } } ] },
      { id: 'stuff', scene: 'stuff', draw: stuff, beats: [
        { say: 'The same tools draw wood, stone, steel and cloth.', show: 'made', focus: 'made' },
        { say: 'And they carry any medium, such as blood that speeds up where its vessel narrows.', show: 'blood', focus: 'blood' } ] },
      { id: 'end', card: true, say: 'Draw the real thing, and let it move.', draw: card(['Real thing', 'real motion']) }
    ]
  });
})();
