/* B · Overprint · page 2 — softmax: the table, the e^z ramp, and one giant share */
Fable.page({
  id: 'overprint-p2', seed: 24,
  meta: { n: 2, foot: 'softmax', title: 'A small lead wins big', sub: 'Grow each score with e to the z, then split the total. Shares add to 1.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, O = F.op, sm = D.softmax, rows = sm.rows, fmt = D.fmt;
    var flat = O.flat;
    /* one code per word: mat = pink, sofa = violet, moon = violet screen */
    function ink(i) { return i === 0 ? flat('a1') : i === 1 ? flat('a2') : { kind: 'halftone', color: 'a2', pitch: 14, r: 4.4, angle: 22, tex: 'dotgrain', blend: 'multiply' }; }

    O.sun(S, 1935, -45, 410, { from: 0.15, to: 1 });

    /* ---- the table ------------------------------------------------------------------------------- */
    var X = { word: 104, z: 338, bar: 438, frac: 870, share: 1000 }, barMax = 250, right = 1150;
    S.text([{ t: '\u201C' + sm.prompt + ' ' }, { t: '____' }, { t: '\u201D' }], X.word, 318, { role: 'label', size: 34, color: 'a2' });
    var hy = 384;
    S.text('word', X.word, hy, { role: 'label', size: 30, color: 'a2', baseline: 'middle' });
    S.text('score', X.z, hy, { role: 'label', size: 30, color: 'a2', baseline: 'middle', anchor: 'middle' });
    S.text('grow', X.bar, hy, { role: 'label', size: 30, color: 'a2', baseline: 'middle' });
    S.text('divide', X.frac, hy, { role: 'label', size: 30, color: 'a2', baseline: 'middle', anchor: 'middle' });
    S.text('share', X.share, hy, { role: 'label', size: 30, color: 'a2', baseline: 'middle' });
    S.math('z', X.z, hy + 42, { size: 36, anchor: 'middle', color: 'a2' });
    S.math('e^{z}', X.bar, hy + 42, { size: 36, color: 'a2' });
    S.math('\\div \\textstyle\\sum e^{z}', X.frac, hy + 42, { size: 36, anchor: 'middle', color: 'a2' });
    var top = hy + 78, rh = 100;
    S.line(X.word, top, right, top, { pen: 'guide', lint: false, seed: 'r0' });
    rows.forEach(function (r, i) {
      var cy = top + rh * (i + 0.5);
      S.text(r.word, X.word, cy, { role: 'num', size: 72, baseline: 'middle', color: 'a2' });
      S.text(fmt(r.z, 1), X.z, cy, { role: 'label', size: 40, baseline: 'middle', anchor: 'middle', color: 'a2' });
      var bw = barMax * r.e / rows[0].e;
      S.rect(X.bar, cy - 22, bw, 44, { fill: ink(i), stroke: false, sharp: true, seed: 'eb' + i });
      S.text(fmt(r.e, 2), X.bar + bw + 16, cy, { role: 'label', size: 40, baseline: 'middle', color: 'a2' });
      S.math('\\dfrac{' + fmt(r.e, 2) + '}{' + fmt(sm.sum, 2) + '}', X.frac, cy, { size: 38, anchor: 'middle', color: 'a2' });
      S.text(fmt(r.p, 2), X.share, cy, { role: 'num', size: 72, baseline: 'middle', color: 'a2' });
      S.line(X.word, top + rh * (i + 1), right, top + rh * (i + 1), { pen: i === 2 ? 'guide' : 'hair', lint: false, seed: 'r' + (i + 1) });
    });
    var sy0 = top + rh * 3 + 38;
    S.text([{ t: 'sum ' }, { t: fmt(sm.sum, 2) }], X.bar, sy0, { role: 'label', size: 34, baseline: 'middle', color: 'a2' });
    S.text([{ t: 'sum ' }, { t: fmt(sm.psum, 2) }], X.share, sy0, { role: 'label', size: 34, baseline: 'middle', color: 'a2' });

    /* ---- one whole, cut into the three shares ------------------------------------------------------ */
    var wb = G.box(104, 892, right - 104, 60), x = wb.x;
    rows.forEach(function (r, i) {
      var w = wb.w * r.p;
      S.rect(x + (i ? 3 : 0), wb.y, w - (i ? 3 : 0), wb.h, { fill: ink(i), stroke: false, sharp: true, seed: 'wh' + i });
      S.text(r.word, x + (i === 2 ? w : 0), wb.b + 22, { role: 'label', size: 30, baseline: 'top', color: 'a2', anchor: i === 2 ? 'end' : 'start' });
      x += w;
    });
    S.text('one whole = 1.00', wb.x, wb.y - 20, { role: 'label', size: 30, color: 'a2' });

    /* ---- the ramp: why a small lead becomes a big one --------------------------------------------- */
    var pb = G.box(1330, 318, 440, 262), sx = K.scale(-0.2, 2.25, pb.x, pb.r), sy = K.scale(0, 8.4, pb.b, pb.y);
    O.axes(S, pb, { over: 16 });
    [0, 1, 2].forEach(function (v) { S.line(sx(v), pb.b, sx(v), pb.b + 12, { pen: 'hair', lint: false }); S.text(String(v), sx(v), pb.b + 22, { role: 'mono', size: 30, anchor: 'middle', baseline: 'top', color: 'a2' }); });
    [4, 8].forEach(function (v) { S.line(pb.x - 12, sy(v), pb.x, sy(v), { pen: 'hair', lint: false }); S.text(String(v), pb.x - 22, sy(v), { role: 'mono', size: 30, anchor: 'end', baseline: 'middle', color: 'a2' }); });
    S.math('z', pb.r + 30, pb.b, { size: 38, color: 'a2' });
    S.math('e^{z}', pb.x + 20, pb.y - 14, { size: 38, color: 'a2' });
    rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e), c = i === 0 ? 'a1' : 'a2';
      S.line(px, pb.b, px, py + 16, { pen: 'guide', color: c, dash: [10, 8], lint: false, seed: 'rv' + i });
      S.line(pb.x, py, px - 16, py, { pen: 'guide', color: c, dash: [10, 8], lint: false, seed: 'rh' + i });
    });
    S.stroke(G.fn(function (z) { return sy(Math.exp(z)); }, -0.2, 2.12, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: 'a2', w: 9, seed: 'ramp', lint: false });
    rows.forEach(function (r, i) { var px = sx(r.z), py = sy(r.e); if (i === 2) { S.circle(px, py, 12, { pen: 'guide', color: 'a2', w: 6, lint: false, seed: 'moonring' }); } else O.disc(S, px, py, 14, i === 0 ? 'a1' : 'a2'); });
    S.textBlock(['+1 score', '= ×2.72'], pb.x + 36, sy(5.6), { role: 'label', size: 30, color: 'a2', lh: 1.25 });

    /* ---- the hero: mat's share -------------------------------------------------------------------- */
    var hb = O.big(S, fmt(rows[0].p, 2), 1836, 1004, { size: 340, anchor: 'end' });
    S.text('mat\u2019s share of the whole', 1836, hb.y - 22, { role: 'label', size: 32, color: 'a2', anchor: 'end' });
  }
});
