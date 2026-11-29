/* D · Oil Pastel · page 2 — grow each score into a pastel column, then stack the columns into one whole */
Fable.page({
  id: 'pastel-p2', seed: 24,
  meta: { n: 2, foot: 'softmax', title: 'Small lead, big share', swipe: 'big share', swipeColor: '#F6A2B4',
    sub: '“the cat sat on the ___”  Grow each score with eᶻ, then cut one whole by size.',
    clouds: [[1000, 34, 330, 170, 3]] },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, P = F.pk, sm = D.softmax, rows = sm.rows, fmt = D.fmt;
    var cols = ['a1', 'a3', 'a2'];

    /* 1. the ramp: each column is e^z tall, standing at its score z */
    var pb = G.box(200, 318, 760, 330);
    var ax = K.axes(S, pb, { x: { dom: [-0.25, 2.35], ticks: [], label: null }, y: { dom: [0, 8], ticks: [0, 4, 8], label: { tex: 'e^{z}' } }, tickSize: 30, labelSize: 32 });
    var sx = ax.sx, sy = ax.sy, cw = 74;
    rows.forEach(function (r, i) {
      var x = sx(r.z), top = sy(r.e);
      S.rect(x - cw / 2, top, cw, pb.b - top, { fill: 'body', fillColor: cols[i], pen: 'outline', color: 'ink', shadow: true, seed: 'col' + i });
      P.shine(S, G.box(x - cw / 2, top, cw, Math.min(160, pb.b - top)), { seed: 'cs' + i, n: 2 });
      S.text(fmt(r.e, 2), x + cw / 2 + 16, top + 22, { role: 'label', size: 36, baseline: 'middle', color: 'ink' });
      S.line(x, pb.b, x, pb.b + 12, { pen: 'hair', color: 'ink', lint: false });
      S.text([{ t: r.word + '  ' }, { t: 'z = ' + fmt(r.z, 1), role: 'hand' }], x, pb.b + 26, { role: 'label', size: 30, anchor: 'middle', baseline: 'top', color: 'ink' });
    });
    S.stroke(G.fn(function (z) { return sy(Math.exp(z)); }, -0.25, 2.12, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: 'a4', seed: 'ramp', lint: false });
    K.callout(S, ['+1 score', '= ×2.72 taller'], [sx(0.15) - 30, pb.y + 40], [sx(1.0) - 4, sy(Math.E) - 26], { size: 30, color: 'ink', lineColor: 'a4', bend: -0.25 });

    /* 2. the table */
    var tx = 112, ty = 772, cwid = [190, 180, 200, 300], hx = [tx], rh = 54;
    for (var c = 1; c < 4; c++) hx.push(hx[c - 1] + cwid[c - 1]);
    ['word', 'score z', 'grow eᶻ', 'share of 11.21'].forEach(function (h, c) { S.text(h, hx[c], ty, { role: 'hand', size: 30, color: 'ink' }); });
    S.line(tx - 8, ty + 16, hx[3] + cwid[3], ty + 14, { pen: 'guide', color: 'ink', lint: false, seed: 'th' });
    rows.forEach(function (r, i) {
      var y = ty + 16 + rh * (i + 0.5) + 6;
      S.rect(tx, y - 13, 26, 26, { fill: 'part', fillColor: cols[i], pen: 'guide', color: 'ink', seed: 'tc' + i, lint: false });
      S.text(r.word, tx + 40, y, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });
      S.text(fmt(r.z, 1), hx[1], y, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });
      S.text(fmt(r.e, 2), hx[2], y, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });
      S.text(fmt(r.p, 2), hx[3], y, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });
    });
    var sy0 = ty + 16 + rh * 3 + 4;
    S.line(tx - 8, sy0, hx[3] + cwid[3], sy0 + 2, { pen: 'guide', color: 'ink', lint: false, seed: 'tf' });
    S.text('sum', tx, sy0 + 36, { role: 'hand', size: 30, color: 'ink', baseline: 'middle' });
    S.text(fmt(sm.sum, 2), hx[2], sy0 + 36, { role: 'label', size: 32, color: 'ink', baseline: 'middle' });
    S.text(fmt(sm.psum, 2), hx[3], sy0 + 36, { role: 'label', size: 32, color: 'ink', baseline: 'middle' });

    /* 3. one whole: the three columns stacked, rescaled so the stack is 1.00 */
    var wx = 1200, wy = 268, ww = 150, wh = 724, y = wy, segs = [];
    rows.forEach(function (r, i) {
      var h = wh * r.p;
      S.rect(wx, y, ww, h, { fill: 'body', fillColor: cols[i], pen: 'outline', color: 'ink', shadow: true, seed: 'wh' + i });
      segs.push(G.box(wx, y, ww, h)); y += h;
    });
    P.shine(S, G.box(wx, wy, ww, 240), { seed: 'ws', n: 3 });
    S.text('one whole', wx + ww / 2, wy - 30, { role: 'label', size: 32, anchor: 'middle', color: 'ink' });
    var lx = wx + ww + 44;
    var nb = S.text(fmt(rows[0].p, 2), lx, segs[0].cy + 30, { role: 'num', size: 170, color: 'ink' });
    S.text('of the whole', lx + 8, segs[0].cy + 82, { role: 'hand', size: 30, color: 'ink', baseline: 'top' });
    /* the share as a hand-drawn stacked fraction */
    var fx = lx + 250, fy = segs[0].cy - 150;
    S.text(fmt(rows[0].e, 2), fx, fy - 14, { role: 'label', size: 44, anchor: 'middle', color: 'ink' });
    S.line(fx - 84, fy, fx + 84, fy - 2, { pen: 'guide', color: 'ink', lint: false, seed: 'fr' });
    S.text(fmt(sm.sum, 2), fx, fy + 18, { role: 'label', size: 44, anchor: 'middle', baseline: 'top', color: 'ink' });
    S.text('=', lx + 112, fy, { role: 'label', size: 44, anchor: 'middle', baseline: 'middle', color: 'ink' });
    S.text('mat', lx + 6, fy, { role: 'label', size: 40, anchor: 'start', baseline: 'middle', color: 'ink' });
    S.text([{ t: fmt(rows[1].p, 2) + '  ', role: 'num', size: 64 }, { t: 'sofa', size: 32 }], lx, segs[1].cy, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });
    S.text([{ t: fmt(rows[2].p, 2) + '  ', role: 'num', size: 64 }, { t: 'moon', size: 32 }], lx, segs[2].cy + 20, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });

    /* stack arrow: the columns on the left pile up into the whole */
    S.arrow([985, 440], [1160, 400], { pen: 'hand', color: 'a4', bend: -0.2, headSize: 22 });
    S.textBlock(['stack the', 'columns'], 1004, 492, { role: 'hand', size: 30, color: 'ink' });
  }
});
