/* H · Lab Notebook · page 1 — least squares as a lab report. Both plots use 1 unit = 2 grid squares,
   so every square of miss can be counted on the paper. Pink = the poor line, lilac = the best line,
   yellow = how to count. */
Fable.page({
  id: 'notebook-p1', seed: 41,
  meta: { n: 1, exp: 'EXP. 01 — LEAST SQUARES', title: 'Best line covers fewest squares', sub: 'Each miss is drawn as a square. 1 unit = 2 grid squares, so 1 unit² = 4 squares: count them.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, NB = F.nb, U = 80;
    var runs = [
      { m: D.fit.bad, ox: 240, c: 'a1', t: 'a1t', seed: 'p' },
      { m: D.fit.best, ox: 880, c: 'a2', t: 'a2t', seed: 'b' }
    ];
    runs.forEach(function (R, i) {
      R.f = NB.fit(S, { ox: R.ox, oy: 840, u: U, xd: [0, 7], yd: [0, 6.5], m: R.m, color: R.c, seed: R.seed });
      /* figure caption, typed, on the line above the plot */
      S.text('Fig. 1' + 'ab'[i] + '  slope ' + D.fmt(R.m, 2), R.ox + 40, 320, { role: 'label', size: 30, color: R.t });
      /* result line: count, divide by 4, the total */
      var sq = 4 * R.f.sse, rb = S.textBlock([K.fmt(sq, 2) + ' squares', '÷ 4 ≈'], R.ox, 960, { role: 'hand', size: 30, color: 'soft', lh: 1.33 });
      var hx = R.ox + 232, ht = D.fmt(R.f.sse, 2);
      NB.hl(S, ht, hx, 1000, R.c, { role: 'num', size: 116, tracking: -0.12, h: 30, lift: 4, seed: 'hero' + i });
    });

    /* a counted square, worked out */
    var p = runs[0].f, q = p.sq[0], side = Math.abs(p.res[0]);
    var nt = S.textBlock([K.fmt(4 * side * side, 2) + ' squares', '÷ 4 ≈ ' + K.fmt(side * side, 3)], 548, 712, { role: 'hand', size: 30, color: 'a1t', lh: 1.3 });
    NB.arrow(S, [nt.x - 12, nt.y + 14], [q.r + 8, q.b - 14], { color: 'a1t', bend: 0.2 });
    var b2 = runs[1].f;
    var n2 = S.textBlock(['same rule,', 'tiny squares'], b2.box.x + 30, 406, { role: 'hand', size: 30, color: 'a2t', lh: 1.3 });
    NB.arrow(S, [n2.x + 90, n2.b + 8], [b2.sq[2].x + 6, b2.sq[2].y - 8], { color: 'a2t', bend: 0.2 });

    /* ---- right margin: how to count, then the bowl ---- */
    var mx = 1520;
    NB.hl(S, 'COUNT THE SQUARES', mx, 320, 'a3', { role: 'label', size: 30, seed: 'cts' });
    var blk = G.box(mx, 360, 80, 80);
    NB.fill(S, blk, 'a3', { w: 40, seed: 'blk' });
    S.rect(blk.x, blk.y, blk.w, blk.h, { sharp: true, pen: 'outline', w: 2.4, cross: 0, lint: false, seed: 'blko' });
    S.line(blk.cx, blk.y, blk.cx, blk.b, { pen: 'hair', lint: false }); S.line(blk.x, blk.cy, blk.r, blk.cy, { pen: 'hair', lint: false });
    S.textBlock(['1 unit × 1 unit', '= 4 squares'], blk.r + 20, 392, { role: 'hand', size: 30, color: 'ink', lh: 1.33 });

    var bo = { ox: 1560, oy: 800 }, sx = function (v) { return bo.ox + v * 160; }, sy = function (v) { return bo.oy - v * 40; };
    var bb = G.box(bo.ox, sy(7), 240, 280);
    NB.axes(S, { sx: sx, sy: sy, box: bb, xt: [0, 0.5, 1, 1.5], yt: [0, 2, 4, 6], xf: function (v) { return v ? K.fmt(v, 1) : '0'; }, seed: 'bw' });
    S.text('total area', bb.x - 40, bb.y - 40, { role: 'label', size: 30, color: 'ink' });
    S.text('slope', bb.cx, bb.b + 62, { role: 'label', size: 30, color: 'ink', anchor: 'middle', baseline: 'top' });
    var pts = G.fn(function (m) { return D.fit.sse(m); }, 0, 1.5, 90).filter(function (pt) { return pt[1] <= 7.05; }).map(function (pt) { return [sx(pt[0]), sy(pt[1])]; });
    S.stroke(pts, { pen: 'data', seed: 'bowl' });
    var dots = runs.map(function (R, i) {
      var x = sx(R.m), y = sy(D.fit.sse(R.m));
      S.line(x, bb.b, x, y + 10, { pen: 'hair', color: R.t, dash: [7, 6], lint: false, seed: 'dl' + i });
      S.circle(x, y, 11, { fill: { kind: 'flat', color: R.c, alpha: 0.8, tex: 'marker' }, stroke: false, seed: 'dm' + i });
      S.circle(x, y, 10, { pen: 'outline', w: 2.6, lint: false, seed: 'dr' + i });
      return [x, y];
    });
    var nb = S.textBlock(['lowest point:'], mx, 960, { role: 'hand', size: 30, color: 'ink' });
    S.text('best slope', mx, 1000, { role: 'hand', size: 30, color: 'ink' });
    NB.hl(S, D.fmt(D.fit.best, 2), mx + 172, 1000, 'a2', { role: 'hand', size: 30, seed: 'bs' });
  }
});
