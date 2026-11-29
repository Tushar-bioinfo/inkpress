/* D · Oil Pastel · page 1 — two lines hang like kites over the valley of total area */
Fable.page({
  id: 'pastel-p1', seed: 12,
  meta: { n: 1, foot: 'least squares', title: 'The best line leaves less paint', swipe: 'less paint', swipeColor: '#8FD0C6',
    sub: 'Each miss is painted as a square. Add the squares: less paint is a better line.',
    clouds: [[1420, 36, 420, 210, 4]] },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, Figs = F.figs, P = F.pk, fmt = D.fmt;
    var side = 350, u = side / 7;

    /* the valley: total square area for every slope */
    var bw = Figs.bowl(S, G.box(114, 714, 1696, 306), { ml: 76, mr: 110, mt: 56, mb: 56, ylabel: 'total area', curveColor: 'a4',
      marks: [{ m: D.fit.bad, color: 'a1', fill: 'a1', r: 20 }, { m: D.fit.best, color: 'a2', fill: 'a2', r: 20 }] });

    function plot(cx, m, colr, name, seed) {
      var box = G.box(cx - side / 2 - 64, 280 - 56, side + 128, side + 112);
      var f = Figs.fit(S, box, { m: m, sqColor: colr, sqFill: 'tint', ptR: 15, labels: false, lineColor: 'ink', missW: 6 });
      S.text(name, f.pb.x, f.pb.y - 26, { role: 'label', size: 34, color: 'ink' });
      return f;
    }
    var f1 = plot(330, D.fit.bad, 'a1', 'a poor line', 'p'), f2 = plot(1045, D.fit.best, 'a2', 'the best line', 'b');

    /* kite strings: each plot hangs from its own point in the valley */
    [[f1, bw.marks[0], 'a1'], [f2, bw.marks[1], 'a2']].forEach(function (k, i) {
      S.line(k[0].pb.cx, k[0].pb.b + 62, k[1][0], k[1][1] - 30, { pen: 'hand', color: k[2], dash: [16, 12], lint: false, seed: 'ks' + i });
    });
    S.text('slope ' + fmt(D.fit.bad, 2) + ':  ' + fmt(f1.sse, 2), bw.marks[0][0] + 36, bw.marks[0][1] - 26, { role: 'label', size: 30, color: 'ink' });
    S.text('slope ' + fmt(D.fit.best, 2) + ':  ' + fmt(f2.sse, 2), bw.marks[1][0] + 40, bw.marks[1][1] - 40, { role: 'label', size: 30, color: 'ink' });

    /* note between the plots */
    K.callout(S, ['side = miss', 'area = miss²'], [f1.pb.r + 66, 300], [f1.sq[5].x + f1.sq[5].w * 0.45, f1.sq[5].y + 6], { size: 30, color: 'ink', lineColor: 'a1', bend: 0.3, from: [f1.pb.r + 56, 300] });

    /* the pile: all squares of each line pushed into one, same scale as the plots */
    var cx = 1290, rows = [[f1.sse, 'a1', 'poor line, all squares'], [f2.sse, 'a2', 'best line, all squares']];
    var baseY = [470, 690];
    rows.forEach(function (r, i) {
      var s = Math.sqrt(r[0]) * u, y = baseY[i];
      S.rect(cx + 130 - s, y - s, s, s, { fill: 'body', fillColor: r[1], pen: 'outline', color: 'ink', shadow: true, seed: 'pile' + i });
      P.shine(S, G.box(cx + 130 - s, y - s, s, s), { seed: 'ps' + i, n: s > 80 ? 3 : 1 });
      var nb = S.text(fmt(r[0], 2), cx + 160, y, { role: 'num', size: 150, color: 'ink' });
      S.text(r[2], cx + 166, y + 40, { role: 'hand', size: 30, color: 'ink', baseline: 'top' });
    });
  }
});
