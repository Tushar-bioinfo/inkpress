/* F · Blueprint · sheet 2 — softmax as a drafting schedule; every bar, segment and step dimensioned */
Fable.page({
  id: 'blueprint-p2', seed: 52,
  meta: { n: 2, title: 'Grow each score, then split', block: 'SOFTMAX', scale: 'NTS',
          sub: 'Raise e to each score. Each share = its size over the sum.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, BP = F.bp, sm = D.softmax, rows = sm.rows, fmt = K.fmt;
    /* one pattern per word, used everywhere on the sheet */
    var pat = [{ kind: 'hatch', color: 'ink', gap: 8, lw: 1.6, angle: -45, jit: 0.3 },
               { kind: 'halftone', color: 'ink', pitch: 8, r: 2.1, angle: 45 },
               { kind: 'cross', color: 'ink', gap: 10, lw: 1.3, angle: 45, cross: 90, jit: 0.3 }];
    function box(x, y, w, h, i, o) { o = o || {}; S.rect(x, y, w, h, { fill: pat[i], pen: o.pen || 'guide', color: 'ink', sharp: true, cross: 0, lint: false, seed: 'bx' + i + x }); }

    /* ---- SCHEDULE 1: the table ---- */
    S.text([{ t: 'PROMPT  ', color: 'soft' }, { t: sm.prompt + ' ', color: 'ink' }, { t: '____', color: 'ink' }], 120, 268, { role: 'label', size: 28 });
    var X = [120, 196, 346, 456, 856, 1056, 1216], top = 292, hh = 70, rh = 100, fh = 64;
    var yb = top + hh + rows.length * rh, yf = yb + fh;
    /* grid */
    S.rect(X[0], top, X[6] - X[0], yf - top, { pen: 'outline', sharp: true, cross: 0, lint: false, seed: 'tab' });
    S.line(X[0], top + hh, X[6], top + hh, { pen: 'guide', lint: false });
    S.line(X[0], yb, X[6], yb, { pen: 'guide', lint: false });
    for (var r = 1; r < rows.length; r++) S.line(X[0], top + hh + r * rh, X[6], top + hh + r * rh, { pen: 'hair', color: 'soft', lint: false });
    for (var c = 1; c < 6; c++) S.line(X[c], top, X[c], yf, { pen: 'hair', color: 'soft', lint: false });
    /* head */
    var hy = top + hh / 2;
    S.text('KEY', X[0] + 14, hy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.text('WORD', X[1] + 16, hy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.text('SCORE', X[2] + 14, hy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.text('GROW', X[3] + 16, hy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.math('e^{z}', X[3] + 116, hy, { size: 36, color: 'soft' });
    S.text('SHARE', X[4] + 16, hy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.text('P', X[5] + 16, hy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    /* rows */
    var emax = rows[0].e, bw = 290;
    rows.forEach(function (row, i) {
      var y0 = top + hh + i * rh, cy = y0 + rh / 2;
      box(X[0] + 20, cy - 18, 36, 36, i);
      S.text(row.word, X[1] + 16, cy, { role: 'label', size: 34, color: 'ink', baseline: 'middle' });
      S.text(fmt(row.z, 1), X[2] + 30, cy, { role: 'mono', size: 32, color: 'ink', baseline: 'middle' });
      var L = bw * row.e / emax, bx = X[3] + 26, by = cy + 4;
      box(bx, by, L, 26, i);
      BP.dim(S, [bx, by], [bx + L, by], fmt(row.e, 2), { off: 16, color: 'soft', textColor: 'ink', head: 10, size: 28 });
      S.math('\\dfrac{' + fmt(row.e, 2) + '}{' + fmt(sm.sum, 2) + '}', X[4] + 22, cy, { size: 32, color: 'ink' });
      S.text(fmt(row.p, 2), X[5] + 20, cy, { role: 'mono', size: 40, color: 'a2', baseline: 'middle' });
    });
    /* foot: the sums */
    var fy = yb + fh / 2;
    S.text('SUM', X[1] + 16, fy, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.text([{ t: 'Σ ', color: 'soft' }, { t: fmt(sm.sum, 2), color: 'ink' }], X[3] + 26, fy, { role: 'mono', size: 30, baseline: 'middle' });
    S.text([{ t: 'Σ ', color: 'soft' }, { t: fmt(sm.psum, 2), color: 'a2' }], X[5] + 20, fy, { role: 'mono', size: 30, baseline: 'middle' });
    S.text('SCHEDULE 1', X[6], top - 24, { role: 'label', size: 28, color: 'soft', anchor: 'end' });

    /* ---- VIEW B: one whole, cut by share — chain dimensions under, overall dimension over ---- */
    var wx = 330, ww = 880, wy = 820, wh = 46, x = wx;
    BP.balloon(S, 'B', 150, wy + wh / 2, { color: 'ink' });
    S.text('ONE', 186, wy + 6, { role: 'label', size: 28, color: 'ink', baseline: 'middle' });
    S.text('WHOLE', 186, wy + 42, { role: 'label', size: 28, color: 'ink', baseline: 'middle' });
    BP.dim(S, [wx, wy], [wx + ww, wy], fmt(sm.psum, 2), { off: 26, color: 'soft', textColor: 'a2', size: 30 });
    rows.forEach(function (row, i) {
      var w = ww * row.p;
      box(x, wy, w, wh, i, { pen: 'outline' });
      BP.dim(S, [x, wy + wh], [x + w, wy + wh], fmt(row.p, 2), { off: -22, color: 'soft', textColor: 'a2', size: 28 });
      S.text(row.word, x + w / 2, wy + wh + 100, { role: 'label', size: 28, color: 'ink', anchor: 'middle', baseline: 'middle' });
      x += w;
    });

    /* ---- VIEW A: the e^z ramp, each height dimensioned at its point ---- */
    var pb = G.box(1440, 292, 280, 272);
    var ax = K.axes(S, pb, { x: { dom: [-0.2, 2.2], ticks: [0, 1, 2], label: { tex: 'z' } }, y: { dom: [0, 8.2], ticks: [], label: { tex: 'e^{z}' } }, tickSize: 28, color: 'soft', tickColor: 'soft', pen: 'guide', labelSize: 30, tickLen: 8 });
    var sx = ax.sx, sy = ax.sy;
    BP.balloon(S, 'A', 1300, 300, { color: 'ink' });
    S.text('VIEW A', 1276, 368, { role: 'label', size: 28, color: 'ink' });
    S.stroke(G.fn(function (z) { return sy(Math.exp(z)); }, -0.2, 2.1, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: 'ink', seed: 'ramp', lint: false });
    rows.forEach(function (row, i) {
      var px = sx(row.z), py = sy(row.e);
      BP.dim(S, [px, sy(0)], [px, py], fmt(row.e, 2), { off: -14, color: 'soft', textColor: 'ink', ext: false, size: 28, head: 10 });
      BP.point(S, px, py, 7, { seed: 'rp' + i });
    });
    /* +1 in score: the step that multiplies */
    var dy = pb.b + 74;
    BP.dim(S, [sx(1), pb.b + 8], [sx(2), pb.b + 8], '+1', { off: -58, color: 'a1', textColor: 'a1t', size: 30, ext: true });
    var ratio = rows[0].e / rows[1].e;
    var hb = S.text('×' + fmt(ratio, 2), 1262, 790, { role: 'num', size: 112, color: 'a1t' });
    S.textBlock(['FOR EVERY', '+1 OF SCORE'], hb.r + 22, 738, { role: 'body', size: 28, color: 'a1t', lh: 1.4 });
  }
});
