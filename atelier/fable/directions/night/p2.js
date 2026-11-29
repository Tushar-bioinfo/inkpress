/* E · Night Inks · page 2 — softmax: e^z ramp at left, the table in the middle, one whole bar standing at right.
   Only the row "mat" is lit; sofa and moon are the same drawing, dimmed. */
Fable.page({
  id: 'night-p2', seed: 23,
  meta: { n: 2, tag: '02 · softmax', title: 'Small lead, big share',
    sub: 'Grow each score with e to the z, then split the total. Lit: the winner.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, NK = F.nightKit, sm = D.softmax, rows = sm.rows;
    var COL = ['a2', 'a3', 'a4'];
    function lit(i) { return i === 0; }
    function layer(i, fn) { if (lit(i)) fn(); else NK.dim(S, fn, 0.5); }

    /* prompt */
    var pr = S.text([{ t: '"' + sm.prompt + ' ', color: 'soft' }, { t: '___', color: 'a2' }, { t: '"', color: 'soft' }], 104, 282, { role: 'mono', size: 36, caps: false });

    /* ---- left: the e^z ramp ---- */
    var pb = G.box(178, 400, 330, 500);
    var ax = K.axes(S, pb, { x: { dom: [-0.3, 2.3], ticks: [0, 1, 2], label: { tex: 'z' } }, y: { dom: [0, 9], ticks: [0, 4, 8], label: { tex: 'e^{z}' } }, color: 'soft', tickSize: 28 });
    var sx = ax.sx, sy = ax.sy;
    S.stroke(G.fn(function (x) { return sy(Math.exp(x)); }, -0.3, 2.19, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: 'ink', w: 5, seed: 'ramp', lint: false });
    rows.forEach(function (r, i) {
      layer(i, function () {
        var px = sx(r.z), py = sy(r.e);
        S.line(px, pb.b, px, py, { pen: 'guide', color: COL[i], dash: [10, 8], lint: false, seed: 'rv' + i });
        S.line(pb.x, py, px, py, { pen: 'guide', color: COL[i], dash: [10, 8], lint: false, seed: 'rh' + i });
        K.dot(S, px, py, lit(i) ? 13 : 11, { color: COL[i], fill: COL[i], seed: 'rm' + i });
      });
    });
    S.text('+1 score = ×2.72', pb.x + 22, pb.y + 22, { role: 'hand', size: 30, color: 'ink', baseline: 'middle' });

    /* ---- middle: the table ---- */
    var tb = G.box(640, 318, 840, 640), colW = [150, 110, 290, 140, 150];
    var hh = 104, fh = 70, body = G.box(tb.x, tb.y + hh, tb.w, tb.h - hh - fh);
    var cols = G.split(G.box(tb.x, tb.y, tb.w, hh), 5, 'x', 0, colW), cells = K.grid(body, 3, 5, { colW: colW });
    ['word', 'score', 'grow', 'share', 'chance'].forEach(function (h, i) {
      S.text(h, cols[i].x, cols[i].y + 26, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    });
    S.math('z', cols[1].cx, cols[1].y + 74, { size: 34, anchor: 'middle', color: 'soft' });
    S.math('e^{z}', cols[2].x + 2, cols[2].y + 74, { size: 34, color: 'soft' });
    S.math('e^{z} \\div \\textstyle\\sum e^{z}', cols[3].x + 2, cols[3].y + 74, { size: 34, color: 'soft' });
    S.line(tb.x, body.y, tb.r, body.y, { pen: 'guide', color: 'soft', lint: false, seed: 'hr' });
    var emax = rows[0].e;
    rows.forEach(function (r, i) {
      var c = cells[i], cy = c[0].cy, L = lit(i), tc = L ? 'ink' : 'dimInk';
      S.text(r.word, c[0].x, cy, { role: 'label', size: L ? 46 : 40, baseline: 'middle', color: L ? COL[0] : 'dimInk' });
      S.text(K.fmt(r.z, 1), c[1].cx, cy, { role: 'mono', size: 36, anchor: 'middle', baseline: 'middle', color: tc });
      var bw = 150 * r.e / emax, bh = 46;
      layer(i, function () { S.rect(c[2].x, cy - bh / 2, bw, bh, { fill: 'tint', fillColor: COL[i], pen: 'guide', color: COL[i], sharp: true, cross: 0, seed: 'eb' + i, lint: false }); });
      S.text(K.fmt(r.e, 2), c[2].x + bw + 16, cy, { role: 'mono', size: 36, baseline: 'middle', color: tc });
      S.math('\\dfrac{' + K.fmt(r.e, 2) + '}{' + K.fmt(sm.sum, 2) + '}', c[3].x + 4, cy, { size: 36, color: L ? 'ink' : F.themes.night.ink.dimInk });
      S.text(K.fmt(r.p, 2), c[4].x, cy + (L ? 44 : 30), { role: 'num', size: L ? 124 : 84, color: L ? COL[0] : 'dimInk' });
      if (i < 2) S.line(tb.x, c[0].b, tb.r, c[0].b, { pen: 'hair', color: 'faint', lint: false, seed: 'rr' + i });
    });
    S.line(tb.x, body.b, tb.r, body.b, { pen: 'guide', color: 'soft', lint: false, seed: 'fr' });
    var fy = body.b + fh * 0.55;
    S.text([{ t: 'sum ', color: 'soft' }, { t: K.fmt(sm.sum, 2), color: 'ink' }], cols[2].x, fy, { role: 'mono', size: 34, baseline: 'middle', caps: false });
    S.text([{ t: 'sum ', color: 'soft' }, { t: K.fmt(sm.psum, 2), color: 'ink' }], cols[4].x - 20, fy, { role: 'mono', size: 34, baseline: 'middle', caps: false });

    /* ---- right: one whole, standing ---- */
    var wb = G.box(1604, 360, 72, 560), y = wb.y;
    S.text('one whole', wb.x - 8, 318, { role: 'label', size: 28, color: 'soft' });
    rows.forEach(function (r, i) {
      var h = wb.h * r.p, seg = G.box(wb.x, y, wb.w, h);
      layer(i, function () { S.rect(seg.x, seg.y, seg.w, seg.h, { fill: 'shade', fillColor: COL[i], pen: 'outline', color: COL[i], sharp: true, cross: 0, seed: 'wh' + i, lint: false }); });
      S.text([{ t: r.word + ' ', color: lit(i) ? COL[0] : 'dimInk' }, { t: D.fmt(r.p * 100, 0) + '%', color: lit(i) ? 'ink' : 'dimInk', role: 'mono' }], wb.r + 22, seg.cy, { role: 'label', size: 28, baseline: 'middle' });
      y += h;
    });
    S.text([{ t: '= ', color: 'soft' }, { t: K.fmt(sm.psum, 2), color: 'ink' }], wb.x - 8, wb.b + 46, { role: 'mono', size: 34, caps: false });
  }
});
