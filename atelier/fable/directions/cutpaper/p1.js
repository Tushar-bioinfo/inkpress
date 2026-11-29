/* I · Cut Paper · page 1 — least squares: cut every miss as a square, then pile the squares up */
Fable.page({
  id: 'cutpaper-p1', seed: 14,
  meta: { n: 1, title: 'Best line, least paper', sub: 'Every miss is cut as a square. Lay the squares side by side: the best line leaves the smallest pile.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, C = F.cp, fit = D.fit, fmt = D.fmt;

    /* ---- the plot ---------------------------------------------------------------------------------- */
    var pb = G.box(176, 300, 620, 620), u = pb.w / 7;
    var sx = K.scale(0, 7, pb.x, pb.r), sy = K.scale(0, 7, pb.b, pb.y);
    C.strip(S, [[pb.x - 3, pb.b], [pb.r + 22, pb.b]], 6, 'ind', { seed: 'axx' });
    C.strip(S, [[pb.x, pb.b + 3], [pb.x, pb.y - 22]], 6, 'ind', { seed: 'axy' });
    [0, 2, 4, 6].forEach(function (v) { if (v) C.rect(S, sx(v) - 2.5, pb.b + 4, 5, 12, 'ind', { jit: 0.5, shadow: false }); S.text(String(v), sx(v), pb.b + 28, { role: 'mono', size: 30, anchor: 'middle', baseline: 'top', color: 'a2' }); });
    [2, 4, 6].forEach(function (v) { C.rect(S, pb.x - 16, sy(v) - 2.5, 12, 5, 'ind', { jit: 0.5, shadow: false }); S.text(String(v), pb.x - 28, sy(v), { role: 'mono', size: 30, anchor: 'end', baseline: 'middle', color: 'a2' }); });
    S.text('x', pb.r + 38, pb.b, { role: 'label', size: 34, baseline: 'middle', color: 'ind' });
    S.text('y', pb.x + 22, pb.y - 12, { role: 'label', size: 34, baseline: 'middle', color: 'ind' });

    function squares(m, c) {
      var ln = fit.line(m), res = fit.res(m), out = [];
      fit.pts.forEach(function (p, i) {
        var r = res[i], s = Math.abs(r) * u, left = (r > 0) === (m >= 0), x0 = left ? sx(p[0]) - s : sx(p[0]), y0 = Math.min(sy(p[1]), sy(ln.m * p[0] + ln.b));
        out.push({ s: s, r: r });
        if (s > 2) C.rect(S, x0, y0, s, s, c, { seed: c + 'q' + i, shadow: s < 14 ? { off: [2, 3], fill: C.SHADOW.fill } : null });
      });
      return out;
    }
    function line(m, c) {
      var ln = fit.line(m), a = 0.2, b = 6.8;
      C.strip(S, [[sx(a), sy(ln.m * a + ln.b)], [sx(b), sy(ln.m * b + ln.b)]], 9, c, { seed: 'ln' + c });
      return [sx(b), sy(ln.m * b + ln.b)];
    }
    var sqBad = squares(fit.bad, 'a1');
    var eBad = line(fit.bad, 'a1');
    var sqBest = squares(fit.best, 'a2');
    var eBest = line(fit.best, 'a2');
    fit.pts.forEach(function (p, i) { C.dot(S, sx(p[0]), sy(p[1]), 12, 'ind', { seed: 'pt' + i }); });
    S.text('best line', eBest[0] - 30, eBest[1] - 4, { role: 'label', size: 32, baseline: 'middle', anchor: 'end', color: 'a2' });
    S.text('poor line', eBad[0], eBad[1] + 78, { role: 'label', size: 32, baseline: 'middle', anchor: 'end', color: 'ind' });
    K.callout(S, ['side = the miss', 'area = miss × miss'], [pb.x + pb.w * 0.5, pb.b - 110], [sx(1) + sqBad[0].s + 6, sy(1.6) - 10], { role: 'label', size: 30, color: 'ind', bend: -0.22, pen: { w: 4, amp: 0.6, cap: 'round' } });

    /* ---- the piles: same squares, same scale, side by side ------------------------------------------ */
    var px0 = 900, numX = 1508;
    function pile(list, c, base, labelY, label, total, numColor) {
      var x = px0, rr = F.rng(F.hash('pile' + c)), sorted = list.map(function (q) { return q.s; }).sort(function (a, b) { return b - a; });
      sorted.forEach(function (s, i) {
        if (s > 2) C.rect(S, x, base - s, s, s, c, { seed: 'pile' + c + i, rot: (rr() - 0.5) * 7, shadow: s < 14 ? { off: [2, 3], fill: C.SHADOW.fill } : null });
        x += Math.max(s, 3) + 12;
      });
      S.text(label, px0, labelY, { role: 'label', size: 30, color: 'ind' });
      C.ctext(S, fmt(total, 2), numX, base + 2, { role: 'num', size: 150, color: numColor });
      return x;
    }
    pile(sqBad, 'a1', 440, 292, 'poor line: its 6 squares', fit.sse(fit.bad), 'ind');
    pile(sqBest, 'a2', 612, 530, 'best line: its 6 squares', fit.sse(fit.best), 'a2');
    S.text('total paper', numX + 4, 292, { role: 'label', size: 30, color: 'ind' });

    /* ---- the bowl: total paper for every slope ------------------------------------------------------- */
    var bb = G.box(1010, 728, 800, 214), dom = [0.15, 1.6], ymax = 11;
    var bx = K.scale(dom[0], dom[1], bb.x, bb.r), by = K.scale(0, ymax, bb.b, bb.y);
    C.strip(S, [[bb.x - 3, bb.b], [bb.r + 18, bb.b]], 5, 'ind', { seed: 'bx' });
    C.strip(S, [[bb.x, bb.b + 3], [bb.x, bb.y - 18]], 5, 'ind', { seed: 'by' });
    [0.5, 1, 1.5].forEach(function (v) { S.text(K.fmt(v, 1), bx(v), bb.b + 22, { role: 'mono', size: 30, anchor: 'middle', baseline: 'top', color: 'a2' }); });
    S.text('slope', bb.x - 16, bb.b + 22, { role: 'label', size: 30, anchor: 'end', baseline: 'top', color: 'ind' });
    S.text('total paper, every slope', bb.x + 20, bb.y - 26, { role: 'label', size: 30, baseline: 'middle', color: 'ind' });
    var curve = G.fn(function (m) { return by(fit.sse(m)); }, dom[0], dom[1], 60).map(function (p) { return [bx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= bb.y - 6; });
    var mk = [[bx(fit.bad), by(fit.sse(fit.bad)), 'a1'], [bx(fit.best), by(fit.sse(fit.best)), 'a2']];
    mk.forEach(function (k, i) { C.bits(S, [k[0], bb.b - 4], [k[0], k[1] + 16], k[2], { seed: 'bd' + i, w: 5, len: 12, gap: 9 }); });
    C.strip(S, curve, 7, 'ind', { seed: 'bowl' });
    mk.forEach(function (k, i) { C.dot(S, k[0], k[1], 14, k[2], { seed: 'bm' + i }); });
    /* the answer, in mustard */
    var tip = [mk[1][0], mk[1][1] - 22];
    C.arrow(S, [tip[0], bb.y + 8], tip, 'a4', { w: 9, head: 28, seed: 'ans' });
    S.textBlock(['lowest point:', 'best slope ' + fmt(fit.best, 2)], tip[0] + 24, bb.y + 22, { role: 'label', size: 30, color: 'ind', baseline: 'middle', lh: 1.2 });
  }
});
