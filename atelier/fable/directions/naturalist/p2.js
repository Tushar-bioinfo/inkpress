/* G · Naturalist Plate · page 2 — growth curve, ledger, and the whole measured like a specimen scale */
Fable.page({
  id: 'naturalist-p2', seed: 26,
  meta: { plate: 'II', head: 'Softmax', title: 'A small lead, a large share',
    sub: '“the cat sat on the ___”: grow each score by eᶻ, then divide by the sum.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, N = F.nk, sm = D.softmax, rows = sm.rows, fmt = D.fmt;
    var cols = ['a1', 'a2', 'a3'], dark = ['a1d', 'a2d', 'a3d'];

    /* Fig. 1 — the growth curve; each rod is e^z tall */
    var pb = G.box(176, 318, 400, 440);
    var ax = K.axes(S, pb, { x: { dom: [-0.3, 2.35], ticks: rows.map(function (r) { return r.z; }), fmt: function (v) { return fmt(v, 1); }, label: { tex: 'z' } }, y: { dom: [0, 8], ticks: [0, 2, 4, 6, 8], label: { tex: 'e^{z}' } }, tickSize: 28, labelRole: 'caption', tickRole: 'label' });
    var sx = ax.sx, sy = ax.sy;
    rows.forEach(function (r, i) {
      var x = sx(r.z), top = sy(r.e), w = 26;
      S.rect(x - w / 2, top, w, pb.b - top, { fill: 'body', fillColor: cols[i], pen: 'hair', color: dark[i], sharp: true, cross: 0, seed: 'rod' + i, lint: false });
      S.line(pb.x, top, x - w / 2 - 4, top, { pen: 'hair', color: dark[i], dash: [5, 6], lint: false, seed: 'rl' + i });
    });
    S.stroke(G.fn(function (z) { return sy(Math.exp(z)); }, -0.3, 2.07, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: 'ink', seed: 'ramp', lint: false });
    rows.forEach(function (r, i) {
      var x = sx(r.z), top = sy(r.e);
      N.point(S, x, top, 7, { seed: 'rp' + i });
      S.text(fmt(r.e, 2), x + 22, top + 24, { role: 'label', size: 30, baseline: 'middle', color: 'ink' });
      S.text(r.word, x, pb.b + 76, { role: 'caption', size: 30, anchor: 'middle', baseline: 'middle', color: 'ink' });
    });
    N.caption(S, 1, ['Growth by eᶻ: one more point', 'of score is 2.72 times taller.'], pb.cx - 10, 930);

    /* Fig. 2 — the ledger */
    var lx = [690, 840, 960, 1090, 1250], ly = 330, rh = 112;
    S.line(lx[0] - 14, ly - 46, 1310, ly - 46, { pen: 'guide', lint: false, seed: 'l0' });
    S.line(lx[0] - 14, ly - 40, 1310, ly - 40, { pen: 'hair', lint: false, seed: 'l0b' });
    S.text('word', lx[0], ly, { role: 'caption', size: 30, color: 'ink' });
    S.text('score', lx[1], ly, { role: 'caption', size: 30, color: 'ink' });
    S.math('e^{z}', lx[2], ly - 10, { size: 36, color: 'ink' });
    S.text('share', lx[3], ly, { role: 'caption', size: 30, color: 'ink' });
    S.line(lx[0] - 14, ly + 22, 1310, ly + 22, { pen: 'hair', lint: false, seed: 'l1' });
    rows.forEach(function (r, i) {
      var y = ly + 22 + rh * (i + 0.5);
      S.circle(lx[0] + 8, y, 10, { fill: 'part', fillColor: cols[i], pen: 'hair', color: dark[i], seed: 'sw' + i, lint: false });
      S.text(r.word, lx[0] + 30, y, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
      S.text(fmt(r.z, 1), lx[1], y, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
      S.text(fmt(r.e, 2), lx[2], y, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
      S.math('\\dfrac{' + fmt(r.e, 2) + '}{' + fmt(sm.sum, 2) + '} =', lx[3], y, { size: 38, color: 'ink' });
      S.text(fmt(r.p, 2), lx[4], y, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
      if (i < 2) S.line(lx[0] - 14, ly + 22 + rh * (i + 1), 1310, ly + 22 + rh * (i + 1), { pen: 'hair', color: 'faint', lint: false, seed: 'lr' + i });
    });
    var fy = ly + 22 + rh * 3;
    S.line(lx[0] - 14, fy, 1310, fy, { pen: 'hair', lint: false, seed: 'l2' });
    S.line(lx[0] - 14, fy + 6, 1310, fy + 6, { pen: 'guide', lint: false, seed: 'l3' });
    S.text('sum', lx[0], fy + 52, { role: 'caption', size: 30, baseline: 'middle', color: 'ink' });
    S.text(fmt(sm.sum, 2), lx[2], fy + 52, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
    S.text(fmt(sm.psum, 2), lx[4], fy + 52, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
    N.caption(S, 2, ['The ledger: each share is its', 'eᶻ divided by the sum, 11.21.'], 1000, 930);

    /* Fig. 3 — one whole, measured like a specimen against a scale */
    var wx = 1440, wy = 300, ww = 64, wh = 500, y = wy, segs = [];
    rows.forEach(function (r, i) {
      var h = wh * r.p;
      S.rect(wx, y, ww, h, { fill: 'body', fillColor: cols[i], pen: 'outline', color: 'ink', sharp: true, cross: 4, seed: 'wh' + i, lint: false });
      segs.push(G.box(wx, y, ww, h)); y += h;
    });
    /* the scale: ticks every 0.1, labels at 0, 0.5, 1 */
    for (var t = 0; t <= 10; t++) {
      var ty = wy + wh * t / 10, L = t % 5 === 0 ? 22 : 12;
      S.line(wx - 12 - L, ty, wx - 12, ty, { pen: 'hair', lint: false, seed: 'tk' + t });
    }
    S.line(wx - 12, wy, wx - 12, wy + wh, { pen: 'hair', lint: false, seed: 'tkl' });
    [[0, '0'], [5, '0.5'], [10, '1.00']].forEach(function (q) { S.text(q[1], wx - 44, wy + wh * q[0] / 10, { role: 'label', size: 28, anchor: 'end', baseline: 'middle', color: 'soft' }); });
    var nb = S.text(fmt(rows[0].p, 2), wx + ww + 60, segs[0].cy + 40, { role: 'num', size: 124, color: 'ink' });
    N.label(S, ['mat'], [wx + ww + 64, segs[0].cy + 92], null, { role: 'caption' });
    S.line(wx + ww + 8, segs[0].cy, wx + ww + 48, segs[0].cy, { pen: 'hair', lint: false, seed: 'm0' });
    N.label(S, [fmt(rows[1].p, 2) + '  sofa'], [wx + ww + 64, segs[1].cy], [wx + ww + 8, segs[1].cy], { role: 'label', size: 34 });
    N.label(S, [fmt(rows[2].p, 2) + '  moon'], [wx + ww + 64, segs[2].cy + 4], [wx + ww + 8, segs[2].cy], { role: 'label', size: 34 });
    N.caption(S, 3, ['One whole, 1.00, cut', 'into the three shares.'], 1560, 930);
  }
});
