/* E · Night Inks · page 1 — one big plot, both lines overlaid: the best line is lit, the poor line is a ghost.
   Right: the bowl (every slope), and the same six squares laid side by side so their total area is plain. */
Fable.page({
  id: 'night-p1', seed: 11,
  meta: { n: 1, tag: '01 · least squares', title: 'Smallest squares, best line',
    sub: 'Each miss is the side of a square. Lit: the best line. Ghost: a poor one.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, NK = F.nightKit, fmt = D.fmt, fit = D.fit;
    var LIT = 'a2', POOR = 'a1';

    /* ---- the big plot (equal aspect, so squares are square) ---- */
    var side = 650, pb = G.box(176, 296, side, side), u = side / 7;
    var ax = K.axes(S, pb, { x: { dom: [0, 7], ticks: [0, 2, 4, 6], label: 'x' }, y: { dom: [0, 7], ticks: [2, 4, 6], label: 'y' }, color: 'soft', tickSize: 28 });
    var sx = ax.sx, sy = ax.sy;
    var resP = fit.res(fit.bad), resB = fit.res(fit.best), lnP = fit.line(fit.bad), lnB = fit.line(fit.best);
    /* square for miss r at point i; left = square sits left of the miss segment */
    function sq(i, r, ln, left) {
      var p = fit.pts[i], px = sx(p[0]), s = Math.abs(r) * u, y0 = Math.min(sy(p[1]), sy(ln.m * p[0] + ln.b));
      return G.box(left ? px - s : px, y0, s, s);
    }
    var leftB = resB.map(function (r) { return r > 0; }), sqP = [], sqB = [];
    resB.forEach(function (r, i) { sqB.push(sq(i, r, lnB, leftB[i])); });
    resP.forEach(function (r, i) { sqP.push(sq(i, r, lnP, !leftB[i])); });   /* ghost squares on the other side of each miss */
    function lineEnds(ln) { return [[sx(0.25), sy(ln.m * 0.25 + ln.b)], [sx(6.75), sy(ln.m * 6.75 + ln.b)]]; }

    /* ghost: the poor line, its misses and squares, dimmed */
    NK.dim(S, function () {
      sqP.forEach(function (b, i) { S.rect(b.x, b.y, b.w, b.h, { fill: 'hatch', fillColor: POOR, pen: 'guide', color: POOR, sharp: true, cross: 0, seed: 'sp' + i, lint: false }); });
      fit.pts.forEach(function (p, i) { S.line(sx(p[0]), sy(p[1]), sx(p[0]), sy(lnP.m * p[0] + lnP.b), { pen: 'data', color: POOR, w: 4, lint: false, seed: 'mp' + i }); });
      var e = lineEnds(lnP); S.line(e[0][0], e[0][1], e[1][0], e[1][1], { pen: 'data', color: POOR, seed: 'lp', lint: false });
    });
    /* lit: the best line, its misses and squares */
    sqB.forEach(function (b, i) { if (b.w > 3) S.rect(b.x, b.y, b.w, b.h, { fill: 'tint', fillColor: LIT, pen: 'guide', color: LIT, sharp: true, cross: 0, seed: 'sb' + i, lint: false }); });
    fit.pts.forEach(function (p, i) { S.line(sx(p[0]), sy(p[1]), sx(p[0]), sy(lnB.m * p[0] + lnB.b), { pen: 'data', color: LIT, w: 4, lint: false, seed: 'mb' + i }); });
    var eb = lineEnds(lnB);
    NK.glowLine(S, eb, LIT, 20, 0.16);
    S.line(eb[0][0], eb[0][1], eb[1][0], eb[1][1], { pen: 'data', color: LIT, seed: 'lb', lint: false });
    fit.pts.forEach(function (p, i) { K.dot(S, sx(p[0]), sy(p[1]), 11, { color: 'ink', fill: 'paper', seed: 'pt' + i }); });

    /* line names at the line ends */
    var ep = lineEnds(lnP)[1];
    S.text('best', eb[1][0] + 34, eb[1][1] - 4, { role: 'label', size: 30, color: LIT, baseline: 'middle' });
    S.text('slope ' + fmt(fit.best, 2), eb[1][0] + 34, eb[1][1] + 38, { role: 'mono', size: 28, color: 'ink', baseline: 'middle' });
    S.text('poor', ep[0] + 34, ep[1] - 4, { role: 'label', size: 30, color: POOR, baseline: 'middle' });
    S.text('slope ' + fmt(fit.bad, 2), ep[0] + 34, ep[1] + 38, { role: 'mono', size: 28, color: 'dimInk', baseline: 'middle' });

    /* how to read a square */
    var tq = sqB[2];
    K.callout(S, ['side = the miss', 'area = miss × miss'], [sx(0.35), sy(6.35)], [tq.x + 4, tq.y - 4], { color: 'ink', size: 30, bend: -0.18, lineColor: 'soft', lh: 1.35 });

    /* ---- the bowl: total square area for every slope ---- */
    var bp = G.box(1190, 318, 540, 236), dom = [0.1, 1.65], ymax = 10;
    var bx = K.axes(S, bp, { x: { dom: dom, ticks: [0.5, 1, 1.5], fmt: function (v) { return K.fmt(v, 1); }, label: 'slope' }, y: { dom: [0, ymax], ticks: [0, 5, 10], label: 'total square area' }, color: 'soft', tickSize: 28 });
    var mP = [bx.sx(fit.bad), bx.sy(fit.sse(fit.bad))], mB = [bx.sx(fit.best), bx.sy(fit.sse(fit.best))];
    S.stroke(G.fn(function (m) { return bx.sy(fit.sse(m)); }, dom[0], dom[1], 80).map(function (p) { return [bx.sx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= bp.y - 6; }), { pen: 'data', color: 'ink', w: 5, seed: 'bowl', lint: false });
    NK.dim(S, function () {
      S.line(bp.x, mP[1], mP[0], mP[1], { pen: 'guide', color: POOR, dash: [10, 9], lint: false, seed: 'bh0' });
      S.line(mP[0], bp.b, mP[0], mP[1], { pen: 'guide', color: POOR, dash: [10, 9], lint: false, seed: 'bv0' });
      K.dot(S, mP[0], mP[1], 12, { color: POOR, fill: POOR, seed: 'bm0' });
    });
    S.line(mB[0], bp.b, mB[0], mB[1], { pen: 'guide', color: LIT, dash: [10, 9], lint: false, seed: 'bv1' });
    K.dot(S, mB[0], mB[1], 13, { color: LIT, fill: LIT, seed: 'bm1' });
    S.text('lowest', mB[0], mB[1] - 34, { role: 'label', size: 28, color: LIT, anchor: 'middle' });

    /* ---- the same squares, side by side (same scale as the plot) ---- */
    function row(list, x, yb, gap, fill, color, seed) {
      list.forEach(function (b, i) { if (b.w > 3) S.rect(x, yb - b.h, b.w, b.h, { fill: fill, fillColor: color, pen: 'guide', color: color, sharp: true, cross: 0, seed: seed + i, lint: false }); x += b.w + gap; });
      return x - gap;
    }
    var rx0 = 1060, y1 = 806, y2 = 980;
    S.text([{ t: 'total square area  ', color: 'soft' }, { t: '= six squares, side by side', color: 'soft', role: 'hand', caps: false }], rx0, 652, { role: 'label', size: 28 });
    var e1;
    NK.dim(S, function () { e1 = row(sqP, rx0, y1, 10, 'hatch', POOR, 'rp'); });
    S.text([{ t: '= ', color: 'dimInk' }, { t: fmt(fit.sse(fit.bad), 2), color: 'dimPink' }], e1 + 22, y1, { role: 'num', size: 84 });
    var e2 = row(sqB, rx0, y2, 12, 'tint', LIT, 'rb');
    S.text([{ t: '= ', color: 'ink', scale: 0.6 }, { t: fmt(fit.sse(fit.best), 2), color: LIT }], e2 + 24, y2, { role: 'num', size: 170 });
  }
});
