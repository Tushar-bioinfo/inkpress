/* Fable Press · page 1 — least squares.
   Print: the dots, both lines, every miss as a square, the two piles, the bowl, the two totals.
   Pencil: what a square is, the dimension of one miss, the unit key, the written sums, where each total lands.
   Layout: plot left; one row per line on the right where pile, written total and giant total share a baseline;
   the bowl sits between the two rows and joins them. Pink = the poor line (before), violet = the best (after). */
Fable.press.page({
  n: 1, seed: 31,
  meta: { lesson: 'Least squares', title: 'Smallest pile, best line', how: 'Every miss becomes a square. Lay the squares side by side: the smaller pile wins.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, P = F.press, fit = D.fit, f = P.f;
    var lines = [{ m: fit.bad, c: 'a1', t: 'a1t', key: 'poor' }, { m: fit.best, c: 'a2', t: 'a2', key: 'best' }];
    lines.forEach(function (L) { L.res = fit.res(L.m); L.sse = fit.sse(L.m); L.ln = fit.line(L.m); });

    /* ---------- the plot (print) ---------- */
    var u = 80, pb = G.box(130, 372, 7 * u, 7 * u), sx = K.scale(0, 7, pb.x, pb.r), sy = K.scale(0, 7, pb.b, pb.y);
    P.construct(S, pb.x, pb.b, pb.r, pb.b, { ext: 26, seed: 'gx' });
    P.plateLine(S, [[pb.x - 6, pb.b], [pb.r + 24, pb.b]], { w: 4, seed: 'ax' });
    P.plateLine(S, [[pb.x, pb.b + 6], [pb.x, pb.y - 24]], { w: 4, seed: 'ay' });
    [0, 2, 4, 6].forEach(function (v) {
      if (v) P.plateLine(S, [[sx(v), pb.b], [sx(v), pb.b + 12]], { w: 3, seed: 'tx' + v });
      S.text(String(v), sx(v), pb.b + 24, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: 'soft' });
    });
    [2, 4, 6].forEach(function (v) {
      P.plateLine(S, [[pb.x - 12, sy(v)], [pb.x, sy(v)]], { w: 3, seed: 'ty' + v });
      S.text(String(v), pb.x - 24, sy(v), { role: 'mono', size: 28, anchor: 'end', baseline: 'middle', color: 'soft' });
    });
    P.label(S, 'x', pb.r + 34, pb.b - 30, { baseline: 'middle', size: 30 });
    P.label(S, 'y', pb.x + 20, pb.y - 30, { baseline: 'middle', size: 30 });

    /* squares: the side is the miss, so the area is the miss squared */
    lines.forEach(function (L) {
      L.sq = fit.pts.map(function (p, i) {
        var r = L.res[i], s = Math.abs(r) * u, left = (r > 0) === (L.m >= 0), x0 = left ? sx(p[0]) - s : sx(p[0]), y0 = Math.min(sy(p[1]), sy(L.ln.m * p[0] + L.ln.b));
        return P.block(S, x0, y0, s, s, { color: L.c, seed: L.key + 'sq' + i });
      });
    });
    lines.forEach(function (L) {
      var a = 0.25, b = 6.75;
      L.end = [sx(b), sy(L.ln.m * b + L.ln.b)];
      P.plateLine(S, [[sx(a), sy(L.ln.m * a + L.ln.b)], L.end], { color: L.c, w: 9, seed: L.key + 'ln' });
    });
    fit.pts.forEach(function (p, i) { P.dot(S, sx(p[0]), sy(p[1]), 11, { color: 'a2', under: 'a1', seed: 'pt' + i }); });
    P.label(S, 'best line', L1end(lines[1].end), lines[1].end[1] - 28, { anchor: 'end', color: 'a2' });
    function L1end(e) { return e[0] - 18; }
    P.label(S, 'poor line', lines[0].end[0] + 6, lines[0].end[1] + 76, { anchor: 'end', color: 'a1t' });

    /* pencil: what a miss is, one miss measured, what a square is */
    P.gloss(S, 'miss', 'gap from dot to line', pb.x + 30, pb.y + 58, { size: 30 });
    var q1 = lines[0].sq[1];
    P.dim(S, [q1.x, q1.b], [q1.r, q1.b], f(Math.abs(lines[0].res[1]), 3), { off: 20, side: 1, seed: 'dm1' });
    P.circled(S, 1, 486, 708);
    var n1 = P.note(S, ['a miss becomes', 'a square'], 522, 720, { size: 32 });
    var n2 = P.note(S, ['side = miss', 'area = miss × miss'], 470, n1.b + 42, { size: 30, color: 'pencilSoft' });
    P.arrow(S, [n1.x - 4, n1.b - 8], [q1.r + 12, q1.cy + 6], { bend: -0.2, seed: 'a1' });

    /* ---------- right: one row per line (pile · written sum · giant total on one baseline) ---------- */
    var sc = 70, pileX = 772, sumR = 1392, numX = 1452, rowY = [593, 960];
    /* unit key + step 2 */
    P.circled(S, 2, pileX + 18, 334);
    P.note(S, 'lay them side by side', pileX + 56, 346, { size: 32 });
    P.unitKey(S, pileX, 474, sc, '1 × 1 = 1', { color: 'a3' });
    P.note(S, 'count squares', pileX + sc + 16, 474 - sc / 2 + 42, { size: 30, color: 'pencilSoft' });

    lines.forEach(function (L, k) {
      var y = rowY[k];
      L.pile = P.pile(S, pileX + (k ? 28 : 0), y, L.res.map(Math.abs), { scale: sc, color: L.c, gap: 10, seed: L.key + 'pile' });
      var areas = L.res.map(function (r) { return r * r; });
      var lh = 32 * 1.22, first = y - 54 - 5 * lh;
      L.sum = P.sum(S, areas, L.sse, sumR, first, { size: 32, colors: L.t, approx: 'sign' });
      var sz = Math.min(240, 400 / S.measure(f(L.sse, 2), { role: 'num', size: 100 }).w * 100);
      L.num = P.num(S, f(L.sse, 2), numX, L.sum.ty, { size: sz, color: L.c });
    });
    P.circled(S, 3, sumR - 128, lines[0].sum.terms[0].cy, {});
    P.swoosh(S, lines[1].num, { color: 'cr2', dy: 10, seed: 'swb' });

    /* ---------- the bowl: every tilt at once (between the two rows) ---------- */
    var bb = G.box(812, 660, 340, 180), dom = [0.1, 1.65], ymax = 12;
    var bx = K.scale(dom[0], dom[1], bb.x, bb.r), by = K.scale(0, ymax, bb.b, bb.y);
    var curve = G.fn(function (m) { return by(fit.sse(m)); }, dom[0], dom[1], 90).map(function (p) { return [bx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= bb.y - 2; });
    var under = curve.concat([[curve[curve.length - 1][0], bb.b], [curve[0][0], bb.b]]);
    S.fill({ d: G.poly(under, true), bb: G.bbox(under) }, 'tone', { color: 'a3' });
    P.plateLine(S, [[bb.x - 4, bb.b], [bb.r + 18, bb.b]], { w: 4, seed: 'bax' });
    P.plateLine(S, [[bb.x, bb.b + 4], [bb.x, bb.y - 14]], { w: 4, seed: 'bay' });
    P.plateLine(S, curve, { color: 'a2', w: 7, seed: 'bowl' });
    P.label(S, 'slope', bb.r + 18, bb.b + 16, { baseline: 'top', anchor: 'end', size: 28 });
    var mk = [];
    lines.forEach(function (L, k) {
      var px = bx(L.m), py = by(L.sse);
      P.construct(S, px, bb.b, px, py + 14, { ext: 0, seed: 'bd' + k, dash: [8, 7] });
      P.dot(S, px, py, 13, { color: L.c, under: 'a3', seed: 'bm' + k });
      S.text(f(L.m, 2), px, bb.b + 16, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: L.t });
      mk.push([px, py]);
    });
    P.circled(S, 4, bb.x + 6, bb.y - 34);
    P.note(S, 'each tilt, one total', bb.x + 44, bb.y - 22, { size: 30 });
    /* pencil: carry each written total to its point on the bowl */
    var t0 = lines[0].sum.total, t1 = lines[1].sum.total;
    P.arrow(S, [t0.x - 12, t0.b + 14], [mk[0][0] + 20, mk[0][1] - 14], { bend: -0.1, dash: [9, 8], color: 'pencilSoft', seed: 'c0' });
    P.arrow(S, [t1.x - 14, t1.cy], [mk[1][0] + 22, mk[1][1] + 8], { bend: -0.12, dash: [9, 8], color: 'pencilSoft', seed: 'c1' });
    var tn = P.note(S, ['tilt the line:', 'the pile shrinks'], numX + 52, 690, { size: 32 });
    P.arrow(S, [numX + 22, 640], [numX + 18, 770], { bend: 0.2, seed: 'tilt' });
    P.note(S, 'same scale', lines[1].pile.r + 30, rowY[1] - 6, { size: 30, color: 'pencilSoft' });
  }
});
