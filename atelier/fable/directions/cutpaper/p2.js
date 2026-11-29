/* I · Cut Paper · page 2 — softmax: a table of paper strips, the e^z ramp, and one strip cut in three */
Fable.page({
  id: 'cutpaper-p2', seed: 26,
  meta: { n: 2, title: 'Bigger score, much bigger share', sub: 'Grow each score with e to the z, then cut one strip in proportion. The three pieces make 1.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, C = F.cp, sm = D.softmax, rows = sm.rows, fmt = D.fmt;
    var cols = ['a1', 'a2', 'a3'];

    /* ---- the table ---------------------------------------------------------------------------------- */
    var X = { word: 104, z: 352, bar: 452, frac: 900, share: 1010 }, right = 1150, barMax = 260;
    S.text('“the cat sat on the ____”', X.word, 300, { role: 'label', size: 34, color: 'ind' });
    var hy = 352;
    [['word', X.word, 'start'], ['score', X.z, 'middle'], ['grow', X.bar, 'start'], ['divide', X.frac, 'middle'], ['share', X.share, 'start']].forEach(function (h) {
      S.text(h[0], h[1], hy, { role: 'label', size: 30, color: 'a2', baseline: 'middle', anchor: h[2] });
    });
    S.math('z', X.z, hy + 40, { size: 34, anchor: 'middle', color: 'a2' });
    S.math('e^{z}', X.bar, hy + 40, { size: 34, color: 'a2' });
    S.math('\\div \\textstyle\\sum e^{z}', X.frac, hy + 40, { size: 34, anchor: 'middle', color: 'a2' });
    var top = hy + 72, rh = 100;
    C.strip(S, [[X.word, top], [right, top]], 6, 'ind', { seed: 'h0' });
    rows.forEach(function (r, i) {
      var cy = top + rh * (i + 0.5);
      if (i === 0) { var mw = S.measure(r.word, { role: 'num', size: 62 }); C.rect(S, X.word - 4, cy + mw.h / 2 - 8, mw.w + 10, 22, 'a4', { seed: 'swipe', jit: 1.5, shadow: { off: [2, 3], fill: C.SHADOW.fill } }); }
      S.text(r.word, X.word, cy, { role: 'num', size: 62, baseline: 'middle', color: 'ind' });
      S.text(fmt(r.z, 1), X.z, cy, { role: 'label', size: 40, baseline: 'middle', anchor: 'middle', color: 'ind' });
      var bw = barMax * r.e / rows[0].e;
      C.rect(S, X.bar, cy - 22, bw, 44, cols[i], { seed: 'eb' + i });
      S.text(fmt(r.e, 2), X.bar + bw + 18, cy, { role: 'label', size: 40, baseline: 'middle', color: 'ind' });
      S.math('\\dfrac{' + fmt(r.e, 2) + '}{' + fmt(sm.sum, 2) + '}', X.frac, cy, { size: 38, anchor: 'middle', color: 'ind' });
      S.text(fmt(r.p, 2), X.share, cy, { role: 'num', size: 62, baseline: 'middle', color: 'ind' });
    });
    var bot = top + rh * 3;
    C.strip(S, [[X.word, bot], [right, bot]], 6, 'ind', { seed: 'h1' });
    S.text('sum ' + fmt(sm.sum, 2), X.bar, bot + 40, { role: 'label', size: 32, baseline: 'middle', color: 'a2' });
    S.text('sum ' + fmt(sm.psum, 2), X.share, bot + 40, { role: 'label', size: 32, baseline: 'middle', color: 'a2' });

    /* ---- the ramp ----------------------------------------------------------------------------------- */
    var pb = G.box(1300, 330, 470, 330), sx = K.scale(-0.2, 2.25, pb.x, pb.r), sy = K.scale(0, 8.4, pb.b, pb.y);
    C.strip(S, [[pb.x - 3, pb.b], [pb.r + 18, pb.b]], 5, 'ind', { seed: 'rx' });
    C.strip(S, [[pb.x, pb.b + 3], [pb.x, pb.y - 18]], 5, 'ind', { seed: 'ry' });
    [0, 1, 2].forEach(function (v) { S.text(String(v), sx(v), pb.b + 20, { role: 'mono', size: 30, anchor: 'middle', baseline: 'top', color: 'a2' }); });
    [4, 8].forEach(function (v) { S.text(String(v), pb.x - 22, sy(v), { role: 'mono', size: 30, anchor: 'end', baseline: 'middle', color: 'a2' }); });
    S.math('z', pb.r + 34, pb.b, { size: 36, color: 'ind' });
    S.math('e^{z}', pb.x + 22, pb.y - 14, { size: 36, color: 'ind' });
    rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e);
      C.bits(S, [px, pb.b - 6], [px, py + 18], cols[i], { seed: 'rv' + i, w: 5, len: 12, gap: 9 });
      C.bits(S, [pb.x + 6, py], [px - 18, py], cols[i], { seed: 'rh' + i, w: 5, len: 12, gap: 9 });
    });
    C.strip(S, G.fn(function (z) { return sy(Math.exp(z)); }, -0.2, 2.13, 40).map(function (p) { return [sx(p[0]), p[1]]; }), 7, 'ind', { seed: 'ramp' });
    rows.forEach(function (r, i) { C.dot(S, sx(r.z), sy(r.e), 14, cols[i], { seed: 'rm' + i }); });
    S.textBlock(['+1 score', '= ×2.72'], pb.x + 40, sy(6.2), { role: 'label', size: 30, color: 'ind', lh: 1.25 });

    /* ---- one strip, cut in three --------------------------------------------------------------------- */
    var wb = G.box(560, 872, 1256, 88), x = wb.x, rr = F.rng(F.hash('whole'));
    rows.forEach(function (r, i) {
      var w = wb.w * r.p, g = i ? 7 : 0;
      C.rect(S, x + g, wb.y, w - g - (i < 2 ? 7 : 0), wb.h, cols[i], { seed: 'wh' + i, rot: (rr() - 0.5) * 2.4, jit: 2.5 });
      S.text(r.word, x + w / 2, wb.b + 22, { role: 'label', size: 30, anchor: 'middle', baseline: 'top', color: 'ind' });
      x += w;
    });
    S.text('one strip = 1.00, cut by share', wb.x, wb.y - 26, { role: 'label', size: 30, color: 'a2' });
    var hb = C.ctext(S, fmt(rows[0].p, 2), 98, 986, { role: 'num', size: 180, color: 'ind', shadowOff: [6, 9] });
    S.text('mat’s piece', 106, hb.y - 24, { role: 'label', size: 30, color: 'ind' });
    C.arrow(S, [hb.r + 12, wb.cy], [wb.x - 16, wb.cy], 'a4', { w: 9, head: 26, seed: 'ma' });
  }
});
