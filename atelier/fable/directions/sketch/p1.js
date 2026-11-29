/* C · 4B Sketchbook · page 1 — least squares worked like a tutor: draw the squares, add them up by hand,
   then carry each total over to the bowl. Pink = the poor line, lavender = the best line. */
Fable.page({
  id: 'sketch-p1', seed: 14,
  meta: { n: 1, title: 'Best line, smallest squares', sub: 'Every miss becomes a square. Add up the areas: the smaller total wins.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, SK = F.sk, f3 = SK.f3;
    var U = 56, X0 = 300, rows = [
      { m: D.fit.bad, oy: 594, c: 'a1', t: 'a1t', n: 1, name: ['poor', 'line'], seed: 'r1' },
      { m: D.fit.best, oy: 966, c: 'a2', t: 'a2t', n: 2, name: ['best', 'line'], seed: 'r2' }
    ];
    var colR = 966, heroX = 1030, marks = [];

    rows.forEach(function (R, ri) {
      var f = SK.fit(S, { ox: X0, oy: R.oy, u: U, xd: [0, 7], yd: [0.5, 6.5], m: R.m, color: R.c, seed: R.seed, xLabels: ri === 1 });
      R.f = f;
      /* step number + name in the left margin */
      SK.step(S, R.n, 206, f.box.y + 30);
      S.textBlock(R.name, 206, f.box.y + 104, { role: 'hand', size: 30, color: 'softt', anchor: 'middle', lh: 1.2 });

      /* the arithmetic, written out: six areas in a column, ruled, summed */
      var areas = f.res.map(function (r) { return r * r; }), y0 = f.box.y + 22, lh = 40;
      areas.forEach(function (a, i) {
        S.text(f3(a), colR, y0 + i * lh, { role: 'hand', size: 30, color: R.t, anchor: 'end' });
      });
      S.text('+', colR - 112, y0 + 5 * lh, { role: 'hand', size: 30, color: 'softt', anchor: 'end' });
      var ry = y0 + 5 * lh + 16;
      S.line(colR - 140, ry, colR + 6, ry - 2, { pen: 'hand', w: 2.6, lint: false, seed: R.seed + 'rule' });
      var sumY = ry + 44, ok = SK.addsUp(areas, f.sse);
      S.text(f3(f.sse), colR, sumY, { role: 'hand', size: 30, color: 'ink', anchor: 'end' });
      S.text(ok ? '≈' : '≈', colR + 34, sumY, { role: 'hand', size: 40, color: 'softt', anchor: 'middle' });

      /* the hero total on the same baseline as the written sum */
      var lab = S.textBlock([[{ t: 'slope ', color: 'softt' }, { t: D.fmt(R.m, 2), color: R.t }], 'total area'], heroX + 6, sumY - 168, { role: 'hand', size: 30, color: 'softt', lh: 1.3 });
      var hb = S.text(D.fmt(f.sse, 2), heroX, sumY, { role: 'num', size: 124, color: 'ink' });
      SK.swoosh(S, hb, R.c, { seed: R.seed + 'sw', dy: 4 });
      R.hero = hb;
    });

    /* margin notes inside the empty corners of the plots */
    var r1 = rows[0], b1 = r1.f.box, sq6 = r1.f.sq[5], sq5 = r1.f.sq[4], miss = Math.abs(r1.f.res[5]);
    var n1 = S.textBlock([f3(miss) + ' × ' + f3(miss), '= ' + f3(miss * miss)], b1.x + 22, b1.y + 32, { role: 'hand', size: 30, color: 'a1t', lh: 1.25 });
    SK.arrow(S, [n1.r + 8, n1.y + 8], [sq6.x + 10, sq6.y + 12], { color: 'a1t', bend: -0.25, headSize: 13 });
    var sq2 = r1.f.sq[1];
    var n3 = S.textBlock(['side = the miss', 'area = miss × miss'], sq2.r + 24, sq2.b + 14, { role: 'hand', size: 30, color: 'softt', lh: 1.25 });
    SK.arrow(S, [n3.x - 6, n3.y + 4], [sq2.r + 6, sq2.y + sq2.h * 0.45], { color: 'soft', bend: -0.25, headSize: 13 });
    var r2 = rows[1], q2 = r2.f.sq[2];
    var n2 = S.textBlock(['same rule,', 'tiny squares'], r2.f.box.x + 22, r2.f.box.y + 36, { role: 'hand', size: 30, color: 'a2t' });
    SK.arrow(S, [n2.x + 110, n2.b + 8], [q2.x + q2.w * 0.3, q2.y - 8], { color: 'a2t', bend: 0.25, headSize: 13 });

    /* 3 · the bowl: every slope at once */
    var bb = G.box(1410, 360, 430, 520);
    SK.step(S, 3, 1352, 258);
    S.text('every slope at once', 1398, 270, { role: 'label', size: 34, color: 'ink' });
    SK.guideBox(S, bb, 30, { lint: false, seed: 'bgb' });
    var ax = SK.axes(S, bb, { x: { dom: [0.1, 1.65], ticks: [1.5], fmt: function (v) { return K.fmt(v, 1); }, label: 'slope', labelAt: 'under' }, y: { dom: [0, 12], ticks: [0, 4, 8, 12], label: 'total area', color: 'softt' } });
    var sx = ax.sx, sy = ax.sy;
    S.stroke(G.fn(function (m) { return sy(D.fit.sse(m)); }, 0.1, 1.65, 80).map(function (p) { return [sx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= bb.y - 6; }), { pen: 'data', color: 'ink', seed: 'bowl' });
    rows.forEach(function (R, i) {
      var px = sx(R.m), py = sy(D.fit.sse(R.m));
      S.line(px, bb.b, px, py, { pen: 'hand', color: R.c, w: 2.4, dash: [9, 8], lint: false, seed: 'bd' + i });
      S.text(D.fmt(R.m, 2), px, bb.b + 22, { role: 'mono', size: 28, color: R.t, anchor: 'middle', baseline: 'top' });
      SK.crayonCircle(S, px, py, 13, R.c, { seed: 'bm' + i, gap: 4, w: 4, under: 0.3 });
      S.circle(px, py, 13, { pen: 'outline', w: 2.6, lint: false, seed: 'bmr' + i });
      marks.push([px, py]);
      /* carry the hero total over to its dot */
      var h = R.hero;
      SK.arrow(S, [h.r + 18, h.cy - 10], [px - 20, py - (i ? 0 : 12)], { color: R.c, bend: i ? -0.08 : -0.22, dash: [10, 9], headSize: 15, w: 3 });
    });
    var nb = S.textBlock(['lowest point', '= best slope'], 1540, 600, { role: 'hand', size: 30, color: 'a2t', lh: 1.25 });
    SK.arrow(S, [nb.x + 70, nb.b + 8], [marks[1][0] - 4, marks[1][1] - 22], { color: 'a2t', bend: 0.2, headSize: 13 });
    SK.star(S, nb.r + 30, nb.y + 14, 15, 'a2');
  }
});
