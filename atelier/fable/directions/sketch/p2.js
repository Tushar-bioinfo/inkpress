/* C · 4B Sketchbook · page 2 — softmax worked by hand: grow (curve), add (written sum), divide (ruled table),
   one whole (a crayon stick). Pink = mat, lavender = sofa, graphite = moon. */
Fable.page({
  id: 'sketch-p2', seed: 26,
  meta: { n: 2, title: 'Small lead, big share', sub: 'Raise e to each score, add them up, then divide. The shares fill one whole.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, SK = F.sk, f3 = SK.f3, sm = D.softmax, rows = sm.rows;
    /* the written sum adds the written (3-place) numbers exactly; it still rounds to the data's 11.21 */
    var sumW = rows.reduce(function (a, r) { return a + Math.round(r.e * 1000); }, 0) / 1000;
    if (K.fmt(sumW, 2) !== K.fmt(sm.sum, 2)) throw new Error('written sum drifts from data');
    var C = [{ c: 'a1', t: 'a1t' }, { c: 'a2', t: 'a2t' }, { c: 'soft', t: 'softt' }];

    /* ---- 1 · grow: the e^z curve ---- */
    SK.step(S, 1, 196, 292);
    SK.ez(S, 240, 304, { size: 40, tail: '  grows fast' });
    var rb = G.box(250, 460, 320, 390);
    var ax = SK.axes(S, rb, { x: { dom: [0, 2.3], ticks: [0, 1, 2], label: null }, y: { dom: [0, 8], ticks: [0, 4, 8] } });
    SK.ez(S, rb.x - 16, rb.y - 50, { size: 40, color: 'softt' });
    S.text([{ t: 'score ' }, SK.z(32)], rb.cx, rb.b + 100, { role: 'hand', size: 32, color: 'ink', anchor: 'middle' });
    var sx = ax.sx, sy = ax.sy, dots = [];
    rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e);
      S.line(px, rb.b, px, py, { pen: 'hand', color: C[i].c, w: 2.4, dash: [9, 8], lint: false, seed: 'rv' + i });
      S.line(rb.x, py, px, py, { pen: 'hand', color: C[i].c, w: 2.4, dash: [9, 8], lint: false, seed: 'rh' + i });
      dots.push([px, py]);
    });
    S.stroke(G.fn(function (x) { return sy(Math.exp(x)); }, 0, Math.log(8.2), 50).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', seed: 'ramp' });
    dots.forEach(function (d, i) {
      SK.crayonCircle(S, d[0], d[1], 13, C[i].c, { seed: 'rd' + i, gap: 4, w: 4, under: 0.35 });
      S.circle(d[0], d[1], 13, { pen: 'outline', w: 2.6, lint: false, seed: 'rdr' + i });
    });
    /* one more point of score multiplies by e: a little step triangle */
    var hx0 = dots[1][0] + 20, hx1 = dots[0][0] - 6, vy = dots[1][1], vx = dots[0][0] + 24;
    SK.arrow(S, [hx0, vy], [hx1, vy], { color: 'ink', bend: 0.0, headSize: 13, w: 3 });
    S.text('+1', (hx0 + hx1) / 2, vy + 18, { role: 'hand', size: 30, color: 'ink', anchor: 'middle', baseline: 'top' });
    SK.arrow(S, [vx, vy - 4], [vx, dots[0][1] + 14], { color: 'ink', bend: 0.0, headSize: 13, w: 3 });
    S.text('× ' + K.fmt(Math.E, 3), vx + 14, (vy + dots[0][1]) / 2, { role: 'hand', size: 30, color: 'ink', baseline: 'middle' });

    /* ---- the prompt ---- */
    S.text([{ t: 'the cat sat on the ', color: 'ink' }, { t: '______', color: 'a1t' }, { t: ' ?', color: 'ink' }], 724, 300, { role: 'hand', size: 38 });

    /* ---- the hand-ruled table ---- */
    var T = { x: 704, r: 1548, hy: 330, h0: 400, rowH: 130 }, cx = { word: 726, z: 934, ez: 1134, fr: 1176, eq: 1310, p: 1336 };
    T.b = T.h0 + rowH(3);
    function rowH(n) { return n * T.rowH; }
    S.text('word', cx.word, 372, { role: 'hand', size: 34, color: 'softt' });
    S.text([{ t: 'score ' }, SK.z(34)], cx.z, 372, { role: 'hand', size: 34, color: 'softt', anchor: 'middle' });
    SK.ez(S, cx.ez, 372, { size: 44, color: 'softt', anchor: 'end' });
    SK.step(S, 3, cx.fr + 26, 360, { r: 24, size: 30 });
    S.text('share', cx.fr + 66, 372, { role: 'hand', size: 34, color: 'softt' });
    /* rules: strong under the header and at the foot, faint between rows, light verticals; all overshoot a little */
    S.line(T.x - 14, T.h0, T.r + 18, T.h0 - 3, { pen: 'outline', lint: false, seed: 'th' });
    S.line(T.x - 10, T.b, T.r + 14, T.b + 2, { pen: 'outline', lint: false, seed: 'tb' });
    for (var k = 1; k < 3; k++) SK.guide(S, T.x, T.h0 + rowH(k), T.r, T.h0 + rowH(k), 12, { seed: 'tr' + k, color: 'soft', w: 1.8 });
    [866, 1008, 1154].forEach(function (x, i) { S.line(x, T.hy + 6, x + 2, T.b + 16, { pen: 'hair', color: 'soft', seed: 'tv' + i }); });

    rows.forEach(function (r, i) {
      var cy = T.h0 + rowH(i) + T.rowH / 2, c = C[i];
      var wb = S.text(r.word, cx.word, cy + 14, { role: 'hand', size: 42, color: 'ink' });
      SK.swoosh(S, wb, c.c, { seed: 'ws' + i, w: 11, second: false, dy: 2 });
      S.text(K.fmt(r.z, 1), cx.z, cy + 14, { role: 'hand', size: 40, color: 'ink', anchor: 'middle' });
      S.text(f3(r.e), cx.ez, cy + 14, { role: 'hand', size: 38, color: c.t, anchor: 'end' });
      SK.frac(S, f3(r.e), f3(sumW), cx.fr, cy, { size: 30, numColor: c.t });
      S.text('≈', cx.eq, cy + 14, { role: 'hand', size: 40, color: 'softt', anchor: 'middle' });
      var big = i === 0, pb = S.text(K.fmt(r.p, 2), cx.p, cy + (big ? 40 : 30), { role: 'num', size: big ? 112 : 84, color: 'ink' });
      if (big) SK.swoosh(S, pb, c.c, { seed: 'ps', dy: -2, w: 13 });
    });

    /* ---- 2 · add: the sum written out ---- */
    var sy0 = 882;
    SK.step(S, 2, 716, sy0 - 12);
    var runs = [];
    rows.forEach(function (r, i) { runs.push({ t: f3(r.e), color: C[i].t }); runs.push({ t: i < 2 ? '  +  ' : '  =  ', color: 'softt' }); });
    runs.push({ t: f3(sumW), color: 'ink' });
    var sumB = S.text(runs, 760, sy0, { role: 'hand', size: 40 });
    SK.guide(S, sumB.x, sumB.baseline + 16, sumB.r, sumB.baseline + 16, 30, { seed: 'sg' });
    var tot = S.measure(f3(sumW), { role: 'hand', size: 40 });
    SK.arrow(S, [sumB.r - tot.w / 2 + 6, sumB.y - 12], [cx.fr + 50, T.b + 8], { color: 'soft', bend: 0.18, headSize: 14 });
    S.text('every share divides by this', sumB.r - 520, sy0 + 66, { role: 'hand', size: 30, color: 'softt' });

    /* ---- 4 · one whole: a crayon stick cut into the three shares ---- */
    var bx = 1644, bw = 92, by = 350, bh = 560, y = by;
    SK.step(S, 4, 1622, 292);
    S.text('one whole', 1662, 304, { role: 'hand', size: 34, color: 'ink' });
    SK.guide(S, bx, by, bx, by + bh, 26, { seed: 'bg1' }); SK.guide(S, bx + bw, by, bx + bw, by + bh, 26, { seed: 'bg2' });
    var segs = [];
    rows.forEach(function (r, i) {
      var h = bh * r.p, b = G.box(bx, y, bw, h);
      if (i < 2) SK.crayonRect(S, b, C[i].c, { seed: 'wb' + i, angle: -28 });
      else SK.hatch(S, [[b.x, b.y], [b.r, b.y], [b.r, b.b], [b.x, b.b]], { cross: true, gap: 7, seed: 'wbh' });
      segs.push(b); y += h;
    });
    S.rect(bx, by, bw, bh, { sharp: true, pen: 'outline', cross: 10, lint: false, seed: 'wbo' });
    segs.forEach(function (b, i) {
      if (i) S.line(b.x - 6, b.y, b.r + 6, b.y + 1, { pen: 'outline', lint: false, seed: 'wcut' + i });
      S.text(rows[i].word, b.r + 22, b.cy, { role: 'hand', size: 32, color: C[i].t, baseline: 'middle' });
    });
    var pr = rows.map(function (r) { return Number(K.fmt(r.p, 2)); }), okP = SK.addsUp(pr, sm.psum, 2);
    var pRuns = [];
    rows.forEach(function (r, i) { pRuns.push({ t: K.fmt(r.p, 2), color: C[i].t }); pRuns.push({ t: i < 2 ? ' + ' : (okP ? ' = ' : ' ≈ '), color: 'softt' }); });
    pRuns.push({ t: K.fmt(sm.psum, 2), color: 'ink' });
    S.text(pRuns, 1858, 990, { role: 'hand', size: 32, anchor: 'end' });
  }
});
