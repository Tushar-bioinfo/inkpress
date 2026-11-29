/* F · Blueprint · sheet 1 — least squares, every miss and every square dimensioned */
Fable.page({
  id: 'blueprint-p1', seed: 41,
  meta: { n: 1, title: 'Least area, best line', block: 'LEAST SQUARES', scale: '1 : 1',
          sub: 'Each miss becomes a square. Measure every square, add the areas.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, BP = F.bp, fit = D.fit, fmt = K.fmt;
    var side = 343, u = side / 7;
    var cols = [G.box(120, 250, 530, 700), G.box(676, 250, 530, 700)];
    var views = [{ m: fit.bad, L: 'A', scale: 1, dsc: '1:1', c: 'ink', x0: 120, step: 100 }, { m: fit.best, L: 'B', scale: 2, dsc: '2:1', c: 'a2', x0: 744, step: 80 }];
    var base = 836, hot = 0; /* the square we follow in pink: point 1 of the poor line */

    views.forEach(function (v, k) {
      var c = cols[k], pb = G.box(c.x + 66, 268, side, side);
      var f = BP.fit(S, pb, v.m, {});
      /* caption to the right of the plot */
      var cx = pb.r + 26;
      BP.balloon(S, v.L, cx + 22, pb.y + 22, { color: v.c });
      S.text('VIEW ' + v.L, cx, pb.y + 92, { role: 'label', size: 28, color: 'ink' });
      S.text('SLOPE', cx, pb.y + 138, { role: 'body', size: 28, color: 'soft' });
      S.text(fmt(v.m, 2), cx, pb.y + 180, { role: 'mono', size: 32, color: v.c });
      /* the followed square, in pink: its side IS the miss */
      if (k === 0) {
        var q = f.sq[hot], p = f.pts[hot];
        S.rect(q.x, q.y, q.w, q.h, { pen: 'guide', color: 'a1', w: 2.6, sharp: true, cross: 0, lint: false, seed: 'hot' });
        S.line(p[0], p[1], p[0], p[2], { pen: 'data', color: 'a1', w: 3.6, lint: false });
        BP.dim(S, [q.x, q.b], [q.r, q.b], null, { off: -20, color: 'a1' });
        S.text([{ t: 'SIDE = MISS = ', color: 'a1t' }, { t: BP.d(Math.abs(f.res[hot])), color: 'a1t', role: 'mono' }], q.x, q.b + 68, { role: 'body', size: 28 });
      }
      /* detail strip: the same six squares, lifted out onto one baseline and dimensioned */
      var xs = [0, 1, 2, 3, 4, 5].map(function (i) { return v.x0 + 46 + i * v.step; }), sr = xs[5] + 50;
      var st = BP.strip(S, xs, base, f.res, u * v.scale, { seed: v.L });
      if (k === 0) { var h = st[hot]; S.rect(h.x0, h.top, h.s, h.s, { pen: 'guide', color: 'a1', w: 2.6, sharp: true, cross: 0, lint: false, seed: 'hot2' }); }
      S.line(v.x0, base, sr, base, { pen: 'guide', color: 'soft', lint: false });
      /* strip caption + total */
      S.text('DETAIL ' + v.L + '  SCALE ' + v.dsc, v.x0, 922, { role: 'label', size: 28, color: 'ink' });
      if (k === 0) S.text('AREA = SIDE × SIDE', v.x0, 964, { role: 'body', size: 28, color: 'soft' });
      var tot = f.res.reduce(function (a, r) { return a + r * r; }, 0);
      S.text([{ t: 'Σ ', color: 'soft' }, { t: fmt(tot, 3), color: v.c }], sr, 966, { role: 'mono', size: 40, anchor: 'end' });
    });

    /* VIEW C: the bowl — total area for every slope, dimensioned off the axis (ordinate dimensions) */
    var bb = G.box(1452, 300, 250, 300), dom = [0.1, 1.65], ymax = 12;
    var ax = K.axes(S, bb, { x: { dom: dom, ticks: [0.5, 1, 1.5], fmt: function (v) { return fmt(v, 1); }, label: 'SLOPE' }, y: { dom: [0, ymax], ticks: [] }, tickSize: 28, color: 'soft', tickColor: 'soft', pen: 'guide', labelSize: 28, tickLen: 8 });
    var sx = ax.sx, sy = ax.sy;
    S.text('TOTAL AREA', 1262, 262, { role: 'body', size: 28, color: 'soft' });
    var curve = G.fn(function (m) { return sy(fit.sse(m)); }, dom[0], dom[1], 80).map(function (p) { return [sx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= bb.y - 2; });
    S.stroke(curve, { pen: 'data', color: 'ink', seed: 'bowl', lint: false });
    [{ m: fit.bad, c: 'ink', off: 34 }, { m: fit.best, c: 'a2', off: 120 }].forEach(function (o) {
      var px = sx(o.m), py = sy(fit.sse(o.m));
      S.line(bb.x - o.off - 8, py, px - 10, py, { pen: 'hair', color: o.c, dash: [7, 6], lint: false });
      BP.dim(S, [bb.x, sy(0)], [bb.x, py], fmt(fit.sse(o.m), 2), { off: o.off, color: o.c, ext: false, size: 30 });
      S.circle(px, py, 9, { fill: { kind: 'flat', color: o.c, blend: 'normal' }, pen: 'guide', color: o.c, lint: false });
    });
    S.line(bb.x - 128, sy(0), bb.x, sy(0), { pen: 'hair', color: 'soft', lint: false });
    BP.balloon(S, 'A', sx(fit.bad) + 46, sy(fit.sse(fit.bad)) + 2, { color: 'ink' });
    BP.balloon(S, 'B', sx(fit.best), sy(fit.sse(fit.best)) - 48, { color: 'a2' });
    /* the result */
    var hb = S.text(fmt(fit.sse(fit.best), 2), 1262, 790, { role: 'num', size: 112, color: 'a2' });
    S.textBlock(['LEAST AREA', 'AT SLOPE ' + fmt(fit.best, 2)], hb.r + 24, 738, { role: 'body', size: 28, color: 'a2', lh: 1.4 });
  }
});
