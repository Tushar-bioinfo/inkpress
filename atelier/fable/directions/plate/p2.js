/* A · Plate Reborn · page 2 — softmax as a table that is also a chart */
Fable.page({
  id: 'plate-p2', seed: 23,
  meta: { n: 2, foot: 'softmax', title: 'Scores become shares', sub: 'Grow every score with e to the z, then split the total. Shares always add to 1.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, Figs = F.figs, cols = ['a1', 'a2', 'a3'];
    S.text([{ t: '"' + D.softmax.prompt + ' ', color: 'soft' }, { t: '____', color: 'a1t' }, { t: '"', color: 'soft' }], 104, 272, { role: 'mono', size: 32, caps: false });
    var t = Figs.softmax(S, G.box(104, 296, 1150, 500), { colors: cols, pUnder: true });
    var r = Figs.ramp(S, G.box(1330, 268, 486, 520), { colors: cols });
    S.text('+1 score = ×2.72', r.pb.x + 22, r.pb.y + 26, { role: 'label', size: 28, color: 'a2' });
    K.callout(S, ['small lead in score,', 'big lead after e'], [r.pb.x + 22, r.pb.y + 150], [r.marks[0][0] - 14, r.marks[0][1] + 22], { color: 'a2', size: 28, bend: 0.18 });
    /* the whole */
    var wb = G.box(104, 858, 1712, 64);
    S.text('one whole = 1.00', wb.x, wb.y - 20, { role: 'label', size: 28, color: 'soft' });
    var segs = Figs.whole(S, wb, { colors: cols, labels: false });
    D.softmax.rows.forEach(function (row, i) { S.text([{ t: row.word + ' ', color: 'ink' }, { t: D.fmt(row.p * 100, 0) + '%', color: 'soft' }], segs[i].cx, wb.b + 24, { role: 'label', size: 28, anchor: 'middle', baseline: 'top' }); });
  }
});
