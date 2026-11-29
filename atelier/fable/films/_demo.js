/* _demo — test film for the beat framework (FILM.md): show, a focus walk, lean and back, `set`, a wipe part,
   a q-driven part, a legacy shot (old `say` + c.show), and a cut that resets the scene state.
   Uses only kernel default pens, fills and role names (no Fable.look), so it renders under plate or any round-1 theme. */
(function () {
  var F = Fable, G = F.geo, K = F.kit;
  var PTS = [[1, 1.6], [2, 2.1], [3, 3.9], [4, 3.6], [5, 5.4], [6, 5.8]];
  var XB = 3.5, YB = PTS.reduce(function (a, p) { return a + p[1]; }, 0) / PTS.length;
  var GUESS = 0.3, BEST = (function () {
    var sxy = 0, sxx = 0;
    PTS.forEach(function (p) { sxy += (p[0] - XB) * (p[1] - YB); sxx += (p[0] - XB) * (p[0] - XB); });
    return sxy / sxx;
  })();
  var PB = G.box(470, 130, 980, 800), sx = K.scale(0, 7, PB.x, PB.r), sy = K.scale(1, 7, PB.b, PB.y);
  var PICK = 5;                                   /* the dot we lean on: (6, 5.8), the biggest miss of the guess */
  function yAt(m, x) { return YB + m * (x - XB); }
  var MISS = PTS[PICK][1] - yAt(GUESS, PTS[PICK][0]);

  /* scene "plot": one drawing function for every shot of the scene. Each part is named once; the beats decide
     what is visible, lit, and where the camera is. */
  function plot(S, c) {
    var m = c.v('m', GUESS);                                             /* `set: { m }` tilts the line */
    c.part('axes', function () {
      K.axes(S, PB, { x: { dom: [0, 7], ticks: [0, 2, 4, 6], label: 'x' }, y: { dom: [1, 7], ticks: [2, 4, 6], label: 'y' }, tickSize: 40, labelSize: 44 });
    });
    c.part('line', function () {
      S.line(sx(0.4), sy(yAt(m, 0.4)), sx(6.9), sy(yAt(m, 6.9)), { pen: 'data', color: 'a1', lint: false });
    }, { wipe: 'right', dur: 1.2 });
    var p = PTS[PICK], y0 = sy(p[1]), y1 = sy(yAt(m, p[0]));
    c.part('gap', function (q) {                                         /* q-driven: the gap drops from the dot */
      S.line(sx(p[0]), y0, sx(p[0]), y0 + (y1 - y0) * q, { pen: 'data', color: 'a2', w: 8, lint: false });
    }, { dur: 1.0 });
    /* 'num', not 'gap:num': showing 'gap' would show 'gap:num' with it (a key shows its children) */
    c.part('num', function (q) {                                         /* counts up as it arrives */
      S.text(K.fmt((p[1] - yAt(m, p[0])) * q, 2), sx(p[0]) + 30, (y0 + y1) / 2, { role: 'num', size: 60, color: 'ink', baseline: 'middle' });
    }, { dur: 0.9 });
    PTS.forEach(function (d, k) {                                        /* each dot lands a little after the last */
      c.part('dot:' + k, function (q) { K.dot(S, sx(d[0]), sy(d[1]) - 40 * (1 - q), 16, { color: 'ink', fill: 'paper' }); }, { dur: 0.5 + 0.15 * k });
    });
  }

  /* scene "square": a clean stage. The miss stands alone, then a square grows from it. */
  var SIDE = 520;
  function square(S, c) {
    var u = c.since('sq') < 0 ? 0 : F.filmEase(c.since('sq') / 1.0);     /* the side slides left as the square grows */
    var x0 = 960 - SIDE / 2 * u, top = 540 - SIDE / 2;
    c.part('gap', function () { S.line(x0, top + SIDE, x0, top, { pen: 'data', color: 'a2', w: 8, lint: false }); }, { wipe: 'up', dur: 0.8 });
    c.part('sq', function (q) {
      if (SIDE * q < 2) return;
      S.rect(x0, top, SIDE * q, SIDE, { fill: 'tint', fillColor: 'a1', pen: 'outline', color: 'a1', sharp: true, cross: 0, lint: false });
    }, { dur: 1.0 });
    c.part('area', function (q) {
      S.text(K.fmt(MISS * MISS * q, 2), 960, 540, { role: 'num', size: 150, anchor: 'middle', baseline: 'middle', color: 'ink' });
    }, { dur: 0.9 });
  }

  F.film({
    id: '_demo', name: 'Demo: beats and focus', theme: 'plate', voice: 'af_heart',
    shots: [
      /* legacy shot: old `say` + c.show (shot fractions); no parts, so everything is visible */
      { id: 'card', card: true, say: 'A test of beats, focus and the camera.',
        draw: function (S, c) {
          var b = S.text('Lines and gaps', 960, 520, { role: 'display', size: 150, anchor: 'middle', baseline: 'middle', color: 'ink' });
          c.show(0.15, 0.6, function () {
            S.line(b.x + 10, b.b + 34, b.r - 10, b.b + 30, { pen: 'accent', color: 'a1', lint: false });
          }, { wipe: 'right' });
        } },
      { id: 'dots', scene: 'plot', draw: plot,
        beats: [
          { say: 'Here are six dots.', show: ['axes', 'dot'], cam: 'wide' },
          { say: 'They climb from left to right.', focus: 'dot' }
        ] },
      { id: 'line', scene: 'plot', draw: plot, say: 'Draw a first guess through them.', show: 'line', focus: 'line' },
      { id: 'miss', scene: 'plot', draw: plot,
        beats: [
          { say: 'Take one dot.', focus: 'dot:' + PICK, cam: { on: 'dot:' + PICK, z: 2.4 }, allow: ['tooSmall'] },   /* lean */
          { say: 'Go straight down to the line.', show: 'gap', focus: 'gap', cam: { on: 'gap', fit: 0.6 } },      /* walk */
          { say: 'That gap is the miss.', show: 'num', focus: ['gap', 'num'], cam: { on: ['gap', 'num'], fit: 0.6 }, pause: 0.8 }
        ] },
      { id: 'tilt', scene: 'plot', draw: plot,
        beats: [
          { say: 'Step back and look at the line.', cam: 'wide', focus: 'line', hide: 'num' }   /* back */,
          { say: 'Tilt it until it fits the dots.', set: { m: BEST, over: 1.8 } },
          { say: 'Now every miss is small.', focus: ['line', 'dot'] }
        ] },
      { id: 'side', scene: 'square', draw: square,
        beats: [
          { say: 'Take that miss on its own.', show: 'gap' },
          { say: 'Grow it into a square.', show: 'sq', focus: 'sq' },
          { say: 'Its area is the miss times itself.', show: 'area', focus: ['sq', 'area'], cam: { on: 'area', z: 1.6 } },   /* lean */
          { say: 'Big misses make big squares.', focus: ['sq', 'area'], cam: 'wide', pause: 0.6 }                        /* back */
        ] }
    ]
  });
})();
