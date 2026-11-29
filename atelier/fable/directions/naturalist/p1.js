/* G · Naturalist Plate · page 1 — two specimens of a line flank the curve that ranks every slope */
Fable.page({
  id: 'naturalist-p1', seed: 14,
  meta: { plate: 'I', head: 'Least squares', title: 'Less square area, better line',
    sub: 'Each miss is drawn as a square whose side is the miss. Compare the total area.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, Figs = F.figs, N = F.nk, fmt = D.fmt;

    function specimen(x, m, colr, n, cap, seed) {
      var f = Figs.fit(S, G.box(x, 250, 470, 486), { m: m, sqColor: colr, sqFill: 'body', ptR: 9, ml: 64, mr: 26, mt: 50, mb: 56, missW: 1.6, xlabel: 'x', ylabel: 'y', axes: { labelRole: 'caption' } });
      var u = f.pb.w / 7;
      /* scale key: one unit square, as in a field guide */
      var kx = f.ax.sx(6.0), ky = f.ax.sy(1.3);
      S.rect(kx, ky, u, u, { fill: 'tint', fillColor: 'a4', pen: 'hair', color: 'ink', sharp: true, cross: 3, seed: seed + 'k', lint: false });
      S.text('1 unit²', kx - 12, ky + u / 2, { role: 'caption', size: 28, anchor: 'end', baseline: 'middle', color: 'ink' });
      var nw = S.measure(fmt(f.sse, 2), { role: 'num', size: 124 }).w, lw = S.measure('of the squares', { role: 'caption', size: 30 }).w, x0 = f.pb.cx - (nw + 22 + lw) / 2;
      var nb = S.text(fmt(f.sse, 2), x0, 870, { role: 'num', size: 124, color: 'ink' });
      S.textBlock(['total area', 'of the squares'], nb.r + 22, 816, { role: 'caption', size: 30, color: 'ink', lh: 1.3 });
      N.caption(S, n, cap, f.pb.cx, 934);
      return f;
    }
    var f1 = specimen(96, D.fit.bad, 'a1', 1, ['A poor line, slope ' + fmt(D.fit.bad, 2) + ':', 'the squares are large.'], 'a');
    var f3 = specimen(1344, D.fit.best, 'a3', 3, ['The best line, slope ' + fmt(D.fit.best, 2) + ':', 'the squares are small.'], 'b');
    N.label(S, ['side = the miss'], [f1.pb.x + 14, f1.pb.y + 26], [f1.sq[4].x - 2, f1.sq[4].y + f1.sq[4].h * 0.5], { from: [f1.pb.x + 120, f1.pb.y + 44] });

    /* Fig. 2, centre: the bowl, with both specimens marked on it */
    var bw = Figs.bowl(S, G.box(650, 250, 640, 610), { ml: 76, mr: 104, mt: 50, mb: 56, ylabel: 'total area', curveColor: 'ink', axes: { labelRole: 'caption' },
      marks: [{ m: D.fit.bad, color: 'a1d', fill: 'a1', r: 12 }, { m: D.fit.best, color: 'a3d', fill: 'a3', r: 12 }] });
    N.label(S, ['Fig. 1'], [bw.marks[0][0] + 66, bw.marks[0][1] - 2], [bw.marks[0][0] + 16, bw.marks[0][1]], { role: 'caption', from: [bw.marks[0][0] + 56, bw.marks[0][1]] });
    N.label(S, ['Fig. 3,', 'lowest point'], [bw.marks[1][0], bw.marks[1][1] - 196], [bw.marks[1][0], bw.marks[1][1] - 18], { role: 'caption', anchor: 'middle', from: [bw.marks[1][0], bw.marks[1][1] - 132] });
    N.caption(S, 2, ['Total area for every slope.', 'Walk down the curve from 1 to 3.'], bw.pb.cx + 20, 934);
  }
});
