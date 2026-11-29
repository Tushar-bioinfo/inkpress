/* _look-riso — test film for the `riso` look (Overprint, polished). Exercises every kit call once or more:
   card; axes + discs + line; gap + label; mark; block + unit; num + under; whole; path; arrow; eq; eqRow;
   letter tiles; and faded context (c.dim) around one full-strength subject.
   Old shot API only (say + draw(S, c), c.show, c.dim). Every number comes from Fable.data. */
(function () {
  var F = Fable, G = F.geo, D = F.data, fit = D.fit, sm = D.softmax, fmt = D.fmt;
  function kit() { return F.look || F.themes.riso.look; }

  /* ---- least-squares numbers ---- */
  var M = fit.bad, LN = fit.line(M), RES = fit.res(M), SSE = fit.sse(M);
  var K = 4;                                             /* the dot we lean on */
  var MISS = RES[K];
  var PB = G.box(640, 190, 660, 660);                    /* the plot, centred */
  var DOM = [0, 7];
  function yAt(x) { return LN.m * x + LN.b; }

  /* ---- softmax numbers: shares of one whole, largest remainder so the cells add to 100 ---- */
  var SHARES = (function () {
    var raw = sm.rows.map(function (r) { return r.p * 100; }), fl = raw.map(Math.floor), left = 100 - fl.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (v, i) { return [v - fl[i], i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, left).forEach(function (q) { fl[q[1]]++; });
    return fl;
  })();
  var Z = sm.rows[0].z, EZ = sm.rows[0].e;

  /* scene "plot": the same calls in the same order in every shot; every block has an explicit seed */
  function axes(S) {
    return kit().axes(S, PB, { x: { dom: DOM, ticks: [0, 2, 4, 6], label: 'x' }, y: { dom: DOM, ticks: [2, 4, 6], label: 'y' } });
  }
  function line(S, ax) {
    var xa = 0.3, xb = 6.7;
    return kit().line(S, ax.sx(xa), ax.sy(yAt(xa)), ax.sx(xb), ax.sy(yAt(xb)), { color: 'a1', w: 'data', seed: 'guess' });
  }
  function dot(S, ax, k) { var p = fit.pts[k]; return kit().disc(S, ax.sx(p[0]), ax.sy(p[1]), 19, { color: 'a2', seed: 'dot' + k }); }

  F.film({
    id: '_look-riso', name: 'Look test: riso', theme: 'riso', voice: 'af_heart',
    shots: [
      { id: 'card', card: true, say: 'Which straight line fits a handful of dots best?',
        draw: function (S, c) {
          var L = kit();
          c.show(0, 0.35, function () { L.card(S, ['Which line', 'fits?']); });
        } },

      { id: 'plot', scene: 'plot', say: 'Six dots, and a first guess at a line through them.',
        draw: function (S, c) {
          var ax = axes(S);
          c.show(0.1, 0.55, function () { line(S, ax); }, { wipe: 'right', seed: 'line' });
          fit.pts.forEach(function (p, k) { c.show(0.05 + k * 0.06, 0.12 + k * 0.06, function () { dot(S, ax, k); }, { seed: 'dot' + k }); });
        } },

      { id: 'miss', scene: 'plot', say: 'Take one dot. Drop straight down to the line. That gap is the miss.',
        draw: function (S, c) {
          var L = kit(), ax = null, p = fit.pts[K];
          c.dim(0.3, function () {
            ax = axes(S);
            line(S, ax);
            fit.pts.forEach(function (q, k) { if (k !== K) dot(S, ax, k); });
          });
          var x = ax.sx(p[0]), y0 = ax.sy(p[1]), y1 = ax.sy(yAt(p[0]));
          L.mark(S, { cx: x, cy: y0, r: 19 }, { seed: 'mk' });
          dot(S, ax, K);
          var ye = c.mix(y0, y1, 0.15, 0.55);
          L.gap(S, x, y0, ye, { color: 'a1', seed: 'gap' });
          c.show(0.55, 0.7, function () { L.label(S, 'miss', x - 50, (y0 + y1) / 2, { anchor: 'end', size: 52 }); });
        } },

      { id: 'square', scene: 'square', say: 'Turn the miss into a square. One unit square is the key for counting.',
        draw: function (S, c) {
          var L = kit(), U = 340, s = Math.abs(MISS) * U, gap = 150, w = U + gap + s, x0 = 960 - w / 2, base = 760;
          c.show(0, 0.3, function () {
            var ub = L.unit(S, x0, base - U, U, { color: 'a2', seed: 'unit' });     /* lab snaps the unit: use its box */
            L.label(S, '1', ub.cx, ub.b + 64, { size: 56 });
          });
          var k = c.at(0.2, 0.65);
          var sb = L.block(S, x0 + U + gap, base - s * k, s, s * k, { color: 'a1', seed: 'sq' });
          c.show(0.6, 0.75, function () { L.label(S, fmt(MISS * MISS, 2), sb.cx, base + 64, { size: 56 }); });
        } },

      { id: 'total', scene: 'total', say: 'Add up all six squares. The first guess misses by six point seven one.',
        draw: function (S, c) {
          var L = kit();
          var b = L.num(S, c.count(0, SSE, 0.1, 0.6, 2), 960, 470, { size: 480 });
          c.show(0.55, 0.7, function () { L.under(S, b); });
          c.show(0.6, 0.75, function () { L.label(S, 'all six squares', 960, 820); });
        } },

      { id: 'whole', scene: 'whole', say: 'One whole, split in three shares: sixty six, twenty four, and ten.',
        draw: function (S, c) {
          var L = kit(), n = [0, 1, 2].map(function (i) { return Math.round(SHARES.slice(0, i + 1).reduce(function (a, b) { return a + b; }, 0) * c.at(0.05 + i * 0.2, 0.25 + i * 0.2)); });
          var counts = [n[0], n[1] - SHARES[0] > 0 ? n[1] - SHARES[0] : 0, n[2] - SHARES[0] - SHARES[1] > 0 ? n[2] - SHARES[0] - SHARES[1] : 0];
          L.whole(S, 960 - 310, 540 - 310, 620, counts);
        } },

      { id: 'ramp', scene: 'ramp', say: 'This curve is e to the z. It climbs faster and faster, and never touches zero.',
        draw: function (S, c) {
          var L = kit(), pb = G.box(700, 200, 560, 620);
          var ax = L.axes(S, pb, { x: { dom: [-1.6, 2.2], ticks: [-1, 0, 1, 2], label: { tex: 'z' } }, y: { dom: [0, 9], ticks: [4, 8], label: { tex: 'e^{z}' } } });
          var pts = G.fn(function (z) { return Math.exp(z); }, -1.45, 2.16, 80).map(function (q) { return [ax.sx(q[0]), ax.sy(q[1])]; });
          c.show(0.1, 0.6, function () { L.path(S, pts, { color: 'a2', w: 'data', seed: 'ez' }); }, { wipe: 'right', seed: 'ez' });
        } },

      { id: 'grow', scene: 'grow', say: 'A score of two grows into seven point three nine.',
        draw: function (S, c) {
          var L = kit(), sa = fmt(Z, 1), sb = fmt(EZ, 2), size = 300, gap = 70, aw = 260;
          var wa = S.measure(sa, { role: 'num', size: size }).w, wb = S.measure(sb, { role: 'num', size: size }).w;
          var x0 = 960 - (wa + wb + aw + 2 * gap) / 2, ax0 = x0 + wa + gap, bx0 = ax0 + aw + gap, y = 540;
          L.num(S, sa, x0, y, { size: size, color: 'a1', anchor: 'start' });
          c.show(0.15, 0.45, function () { L.arrow(S, ax0, y, ax0 + aw, y, { color: 'a2', w: 14, seed: 'grow' }); }, { wipe: 'right' });
          c.show(0.1, 0.3, function () { L.eq(S, 'e^{z}', ax0 + aw / 2, y - 120, { size: 84 }); });
          c.show(0.45, 0.65, function () { L.num(S, sb, bx0, y, { size: size, anchor: 'start' }); });
        } },

      { id: 'formula', scene: 'formula', say: 'Here is the whole rule in one line.',
        draw: function (S, c) {
          var L = kit();
          c.show(0, 0.35, function () { L.eq(S, '\\sum (y - \\hat{y})^2', 960, 540, { size: 200 }); });
        } },

      { id: 'terms', scene: 'formula', say: 'This middle part is the miss, one dot at a time.',
        draw: function (S, c) {
          var L = kit(), row = L.eqRow(S, ['\\sum', '(y - \\hat{y})', '{}^{2}'], 960, 540, { size: 200 });
          var t = row[1].box;
          L.mark(S, G.box(t.x, t.y + t.h * 0.1, t.w, t.h * 0.8), { seed: 'term', pad: 14 });
          c.dim(0.3, function () { row[0].draw(); row[2].draw(); });
          row[1].draw();
          c.show(0.3, 0.5, function () { L.label(S, 'miss', row[1].box.cx, row[1].box.b + 110, { size: 56 }); });
        } },

      { id: 'bases', scene: 'bases', say: 'DNA has four letters: A, T, G and C.',
        draw: function (S, c) {
          var L = kit();
          ['A', 'T', 'G', 'C'].forEach(function (ch, i) {
            c.show(0.05 + i * 0.12, 0.2 + i * 0.12, function () { L.letter(S, ch, 960 + (i - 1.5) * 250, 540, { size: 200 }); }, { seed: 'base' + i });
          });
        } }
    ]
  });
})();
