/* A · Plate Reborn · page 1 — least squares as three numbered steps */
Fable.page({
  id: 'plate-p1', seed: 11,
  meta: { n: 1, foot: 'least squares', title: 'Smallest squares win', sub: 'Tilt the line. Every miss draws a square. The best line has the least ink.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, Figs = F.figs, fmt = D.fmt;
    var cols = G.split(G.box(104, 250, 1712, 730), 3, 'x', 56);
    function head(b, n, t) { S.text([{ t: n + ' / ', color: 'a2' }, { t: t, color: 'ink' }], b.x, b.y + 22, { role: 'label', size: 31 }); }
    function total(b, v, label, color) {
      var nb = S.text(fmt(v, 2), b.x + 8, b.b - 18, { role: 'num', size: 132, color: 'ink', under: { color: color, dx: 7, dy: 7 } });
      S.textBlock(label, nb.r + 26, b.b - 84, { role: 'label', size: 28, color: 'soft', lh: 1.4 });
    }
    var pbx = function (b) { return G.box(b.x, b.y + 44, b.w, 520); };

    head(cols[0], '01', 'a poor line');
    var f1 = Figs.fit(S, pbx(cols[0]), { m: D.fit.bad, sqColor: 'a1', sqFill: 'tint' });
    total(cols[0], f1.sse, 'total\nsquare area', 'a1');
    var q = f1.sq[5];
    K.callout(S, ['side = the miss', 'area = miss × miss'], [f1.pb.x + f1.pb.w * 0.5, f1.pb.b - 96], [q.x + q.w * 0.3, q.b - 2], { color: 'a2', size: 30, bend: 0.25, from: [f1.pb.x + f1.pb.w * 0.72, f1.pb.b - 132] });

    head(cols[1], '02', 'the best line');
    var f2 = Figs.fit(S, pbx(cols[1]), { m: D.fit.best, sqColor: 'a2', sqFill: 'tint' });
    total(cols[1], f2.sse, 'total\nsquare area', 'a3');

    head(cols[2], '03', 'every slope at once');
    var bw = Figs.bowl(S, pbx(cols[2]), { marks: [{ m: D.fit.bad, color: 'a1', fill: 'a1' }, { m: D.fit.best, color: 'a2', fill: 'a2' }] });
    S.text('01', bw.marks[0][0] + 22, bw.marks[0][1] - 20, { role: 'label', size: 28, color: 'a1t' });
    S.text('02', bw.marks[1][0] + 4, bw.marks[1][1] - 26, { role: 'label', size: 28, color: 'a2', anchor: 'middle' });
    var nb = S.text(fmt(D.fit.best, 2), cols[2].x + 8, cols[2].b - 18, { role: 'num', size: 132, color: 'ink', under: { color: 'a3', dx: 7, dy: 7 } });
    S.textBlock('best slope:\nlowest point', nb.r + 26, cols[2].b - 84, { role: 'label', size: 28, color: 'soft', lh: 1.4 });
  }
});
