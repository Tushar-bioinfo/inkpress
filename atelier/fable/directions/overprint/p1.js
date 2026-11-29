/* B · Overprint · page 1 — least squares as a poster: one big plot, giant totals hung on the bowl */
Fable.page({
  id: 'overprint-p1', seed: 12,
  meta: { n: 1, foot: 'least squares', title: 'Least ink, best line', sub: 'Every miss is printed as a square. Tilt the line until the ink is smallest.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, O = F.op, fit = D.fit, fmt = D.fmt;
    var flat = O.flat;

    /* the sun: huge pink halftone disc, top right, off the page */
    O.sun(S, 1890, 40, 430, { from: 0.1, to: 1 });

    /* ---- hero: one plot, both lines ------------------------------------------------------------- */
    var pb = G.box(165, 282, 670, 670), u = pb.w / 7;
    var sx = K.scale(0, 7, pb.x, pb.r), sy = K.scale(0, 7, pb.b, pb.y);
    O.axes(S, pb);
    [0, 2, 4, 6].forEach(function (v) { S.line(sx(v), pb.b, sx(v), pb.b + 12, { pen: 'hair', lint: false }); S.text(String(v), sx(v), pb.b + 24, { role: 'mono', size: 30, anchor: 'middle', baseline: 'top', color: 'a2' }); });
    [2, 4, 6].forEach(function (v) { S.line(pb.x - 12, sy(v), pb.x, sy(v), { pen: 'hair', lint: false }); S.text(String(v), pb.x - 24, sy(v), { role: 'mono', size: 30, anchor: 'end', baseline: 'middle', color: 'a2' }); });
    S.text('x', pb.r + 32, pb.b, { role: 'label', size: 34, baseline: 'middle', color: 'a2' });
    S.text('y', pb.x + 22, pb.y - 8, { role: 'label', size: 34, baseline: 'middle', color: 'a2' });

    function squares(m, c) {
      var ln = fit.line(m), res = fit.res(m), out = [];
      fit.pts.forEach(function (p, i) {
        var r = res[i], s = Math.abs(r) * u, left = (r > 0) === (m >= 0), x0 = left ? sx(p[0]) - s : sx(p[0]), y0 = Math.min(sy(p[1]), sy(ln.m * p[0] + ln.b));
        out.push(G.box(x0, y0, s, s));
        if (s > 2) S.rect(x0, y0, s, s, { fill: flat(c), stroke: false, sharp: true, seed: c + 'q' + i });
      });
      return out;
    }
    function line(m, c, sd) {
      var ln = fit.line(m), a = 0.25, b = 6.75;
      S.line(sx(a), sy(ln.m * a + ln.b), sx(b), sy(ln.m * b + ln.b), { pen: 'data', color: c, seed: sd, lint: false, tex: c === 'a1' ? 'grainP' : 'grain' });
      return [sx(b), sy(ln.m * b + ln.b)];
    }
    var qBad = squares(fit.bad, 'a1');
    var endBad = line(fit.bad, 'a1', 'lb');
    var qBest = squares(fit.best, 'a2');
    var endBest = line(fit.best, 'a2', 'lg');
    fit.pts.forEach(function (p) { O.dot(S, sx(p[0]), sy(p[1]), 13); });
    S.text('best line', endBest[0] + 18, endBest[1], { role: 'label', size: 32, baseline: 'middle', color: 'a2' });
    S.text('poor line', endBad[0] + 18, endBad[1] + 4, { role: 'label', size: 32, baseline: 'middle', color: 'a2' });

    /* note: what a square is */
    var q = qBad[0];
    K.callout(S, ['side = the miss', 'area = miss × miss'], [pb.x + pb.w * 0.5, pb.b - 120], [q.r + 4, q.b - q.h * 0.25], { role: 'label', size: 30, color: 'a2', bend: -0.2, pen: 'hand' });

    /* ---- the bowl: total area for every slope ---------------------------------------------------- */
    var bb = G.box(1536, 330, 300, pb.b - 330), dom = [0.15, 1.6], ymax = 10;
    var bx = K.scale(dom[0], dom[1], bb.x, bb.r), by = K.scale(0, ymax, bb.b, bb.y);
    var curve = G.fn(function (m) { return by(fit.sse(m)); }, dom[0], dom[1], 90).map(function (p) { return [bx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= bb.y; });
    O.screen(S, curve.concat([[curve[curve.length - 1][0], bb.y], [curve[0][0], bb.y]]), { color: 'a2', pitch: 15, dot: 6.2, ramp: { dir: 90, from: 0.05, to: 0.95 } });
    O.axes(S, bb, { over: 14 });
    S.stroke(curve, { pen: 'data', color: 'a2', w: 9, seed: 'bowl', lint: false });

    var mk = [{ m: fit.bad, v: fit.sse(fit.bad), c: 'a1' }, { m: fit.best, v: fit.sse(fit.best), c: 'a2' }];
    var numX = 1452;
    S.text('total square area', numX, 372, { role: 'label', size: 32, anchor: 'end', color: 'a2' });
    mk.forEach(function (k, i) {
      var px = bx(k.m), py = by(k.v);
      S.line(numX + 16, py, px - 20, py, { pen: 'guide', color: k.c, dash: [12, 9], lint: false, seed: 'lead' + i });
      S.line(px, bb.b, px, py + 20, { pen: 'guide', color: k.c, dash: [12, 9], lint: false, seed: 'drop' + i });
      O.disc(S, px, py, 15, k.c);
      S.text(fmt(k.m, 2), px, bb.b + 24, { role: 'mono', size: 30, anchor: 'middle', baseline: 'top', color: 'a2' });
      O.big(S, fmt(k.v, 2), numX, py, { size: 250, anchor: 'end', baseline: 'middle', pink: k.c === 'a1' });
    });
    /* tilt: from the poor total down to the best */
    S.arrow([1036, by(fit.sse(fit.bad)) - 40], [1036, by(fit.sse(fit.best)) - 150], { pen: 'data', color: 'a2', w: 9, head: 'solid', headSize: 30, lint: false, seed: 'tilt' });
    S.text('tilt', 1010, (by(fit.sse(fit.bad)) + by(fit.sse(fit.best))) / 2 - 90, { role: 'label', size: 32, anchor: 'end', baseline: 'middle', color: 'a2' });
    S.text('slope', bb.r + 2, bb.b + 24, { role: 'label', size: 30, anchor: 'end', baseline: 'top', color: 'a2' });
  }
});
