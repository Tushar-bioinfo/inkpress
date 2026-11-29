/* _look-lab — test film for the `lab` look (Lab Notebook). One centred thing per shot; every kit call is used
   at least once. Old shot API only (say + draw(S, c), c.show, c.dim). Numbers come from Fable.data. */
(function () {
  var F = Fable, D = F.data, FIT = D.fit, SM = D.softmax, DG = D.dogma;
  var LN = FIT.line(FIT.bad), RES = FIT.res(FIT.bad), K = 4;              /* the dot at x = 5 */
  var MISS = RES[K], AREA = MISS * MISS;
  var COUNTS = SM.rows.map(function (r) { return Math.round(r.p * 100); });
  if (COUNTS.reduce(function (a, n) { return a + n; }, 0) !== 100) throw new Error('_look-lab: shares do not make 100');
  var LETTERS = DG.coding.split('').filter(function (ch, i, a) { return a.indexOf(ch) === i; });   /* A T G C */
  function look() { return Fable.look || Fable.themes.lab.look; }
  function yAt(x) { return LN.m * x + LN.b; }

  /* scene "plot": the same calls in every shot; each block has its own seed so nothing re-wobbles.
     o.dots [a, b, step], o.line [a, b], o.focus: the dot index kept full while the rest fades to 0.3 */
  function plot(S, c, o) {
    var L = look(), ax = null, fade = o.focus != null;
    function ctx(fn) { return fade ? c.dim(0.3, fn) : fn(); }
    ctx(function () {
      ax = L.axes(S, { x: 680, y: 280, w: 560, h: 560 }, { x: { dom: [0, 7], ticks: [0, 2, 4, 6], label: 'x' }, y: { dom: [0, 7], ticks: [2, 4, 6], label: 'y' } });
    });
    var sx = ax.sx, sy = ax.sy;
    ctx(function () {
      if (o.line) c.show(o.line[0], o.line[1], function () {
        L.line(S, sx(0.25), sy(yAt(0.25)), sx(6.75), sy(yAt(6.75)), { color: 'a1', w: 'data', seed: 'line', lint: false });
      }, { seed: 'line', wipe: 'right' });
    });
    FIT.pts.forEach(function (p, k) {
      var a = o.dots ? o.dots[0] + k * o.dots[2] : 0, b = o.dots ? o.dots[1] + k * o.dots[2] : 0;
      var draw = function () { c.show(a, b, function () { L.disc(S, sx(p[0]), sy(p[1]), 16); }, { seed: 'dot' + k }); };
      if (fade && k !== o.focus) c.dim(0.3, draw); else if (k !== o.focus) draw();
    });
    return ax;
  }

  F.film({
    id: '_look-lab', name: 'Look test: lab', theme: 'lab', voice: 'af_heart',
    shots: [
      { id: 'card', card: true, say: 'Which straight line fits six dots best?',
        draw: function (S, c) { look().card(S, ['WHICH LINE', 'FITS?']); } },

      { id: 'dots', scene: 'plot', say: 'Six dots land on the grid, one at a time. They climb, but not in a perfect row.',
        draw: function (S, c) { plot(S, c, { dots: [0.05, 0.12, 0.1] }); } },

      { id: 'line', scene: 'plot', say: 'Here is a first guess: a pink line through them.',
        draw: function (S, c) { plot(S, c, { line: [0.1, 0.65] }); } },

      { id: 'gap', scene: 'plot', say: 'Take one dot. Go straight down to the line. That gap is the miss.',
        draw: function (S, c) {
          var L = look(), ax = plot(S, c, { line: [0, 0], focus: K }), p = FIT.pts[K];
          var x = ax.sx(p[0]), yd = ax.sy(p[1]), yl = ax.sy(yAt(p[0]));
          c.show(0.02, 0.2, function () { L.mark(S, { cx: x, cy: yd, r: 16 }); }, { seed: 'mark' });
          c.show(0.2, 0.22, function () {
            L.gap(S, x, yd + 18, c.mix(yd + 18, yl, 0.2, 0.55), { color: 'a1', label: c.at(0.55, 0.6) > 0 ? 'MISS' : null, side: 'left', seed: 'gap' });
          }, { seed: 'gap' });
          c.show(0, 0, function () { L.disc(S, x, yd, 16); }, { seed: 'dot' + K });
        } },

      { id: 'miss', scene: 'miss', say: 'The dot sits at five point four. The line says four point one eight. The miss is one point two two.',
        draw: function (S, c) {
          var L = look();
          /* riso numerals are condensed (about 0.65 x the lab width): the label sits low enough that the pair is
             tall enough in both looks, not only wide enough in lab */
          var nb = L.num(S, c.count(0, MISS, 0.1, 0.6, 2), 960, 470, { size: 380, color: 'a1', seed: 'hero' });
          c.show(0.6, 0.7, function () { L.label(S, 'MISS', 960, nb.b + 160, { size: 60, color: 'a1', anchor: 'middle', baseline: 'middle' }); });
        } },

      { id: 'square', scene: 'square', say: 'Swing the miss out into a square. Ten grid squares make one unit, so you can count its area.',
        draw: function (S, c) {
          var L = look(), U = 10 * L.G, side = MISS * U, gap = 2 * L.G, x0 = L.snap(960 - (side + gap + U) / 2), base = L.snap(540 + side / 2);
          var s = side * c.at(0.1, 0.55), kx = L.snap(x0 + side + gap);
          L.block(S, x0, base - s, s, s, { color: 'a1', seed: 'sq' });
          c.show(0.55, 0.7, function () {
            L.unit(S, kx, base - U, U);
            L.label(S, D.fmt(AREA, 2), x0 + side / 2, base + 60, { color: 'a1', anchor: 'middle', baseline: 'middle' });
            L.label(S, '1', kx + U / 2, base + 60, { anchor: 'middle', baseline: 'middle' });
          });
        } },

      { id: 'whole', scene: 'whole', say: 'A hundred squares make one whole. Mat gets sixty six, sofa twenty four, moon ten.',
        draw: function (S, c) {
          var L = look(), size = 800, x0 = L.snap(960 - (size + 160) / 2), y0 = L.snap(540 - size / 2);
          var n = COUNTS.map(function (v, i) { return Math.round(v * c.at(0.08 + i * 0.22, 0.26 + i * 0.22)); });
          var b = L.whole(S, x0, y0, size, n);
          var tc = ['a1', 'a2', 'ink'];
          b.parts.forEach(function (pt, i) {
            c.show(0.26 + i * 0.22, 0.3 + i * 0.22, function () {
              if (pt.box) L.label(S, String(COUNTS[i]), b.r + 40, pt.box.cy, { size: 56, color: tc[i], anchor: 'start', baseline: 'middle' });
            }, { seed: 'wl' + i });
          });
        } },

      { id: 'formula', scene: 'formula', say: 'Now the rule. Each miss, y minus y hat, is squared, then all of them are added.',
        draw: function (S, c) {
          var L = look(), terms = L.eqRow(S, ['\\displaystyle\\sum', '(y-\\hat{y})', '^{2}'], 960, 540, { size: 190 });
          var lit = 1;
          L.under(S, terms[lit].box, { color: 'a1', seed: 'eqU' });
          terms.forEach(function (t, i) { if (i === lit) t.draw(); else c.dim(0.3, function () { t.draw(); }); });
        } },

      { id: 'ramp', scene: 'ramp', say: 'The curve e to the z climbs fast to the right, and on the left it never touches zero.',
        draw: function (S, c) {
          var L = look(), ax = L.axes(S, { x: 640, y: 220, w: 640, h: 640 }, { x: { dom: [-2, 2], ticks: [-2, 0, 2], label: 'z' }, y: { dom: [0, 8], ticks: [4, 8] } });
          var pts = Fable.geo.fn(Math.exp, -2, 2, 90).map(function (q) { return [ax.sx(q[0]), ax.sy(q[1])]; });
          c.show(0.05, 0.55, function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'ramp' }); }, { wipe: 'right', seed: 'ramp' });
          c.show(0.5, 0.6, function () { L.eq(S, 'e^{z}', ax.sx(0.95), ax.sy(6.4), { size: 80, anchor: 'end' }); }, { seed: 'eqz' });
          c.show(0.65, 0.8, function () {
            var tb = L.tag(S, 'never zero', ax.sx(-1.0), ax.sy(3.3), { anchor: 'middle', baseline: 'middle' });
            L.arrow(S, tb.x + 30, tb.b + 14, ax.sx(-1.55) + 6, ax.sy(Math.exp(-1.55)) - 22, { bend: -0.2 });
          }, { seed: 'tag' });
        } },

      { id: 'letters', scene: 'letters', say: 'DNA has four letters: A, T, G and C. The light walks along them.',
        draw: function (S, c) {
          var L = look(), size = 300, gap = L.G, pitch = size + gap, total = LETTERS.length * pitch - gap;
          var left = L.snap(960 - total / 2), top = L.snap(540 - size * 0.6), lit = Math.min(LETTERS.length - 1, Math.floor(c.mix(0, LETTERS.length, 0.1, 0.9)));
          LETTERS.forEach(function (ch, i) {
            L.letter(S, ch, left + i * pitch + size / 2, top + size * 0.6, { size: size, tone: i === lit ? null : 0.35 });
          });
        } }
    ]
  });
})();
