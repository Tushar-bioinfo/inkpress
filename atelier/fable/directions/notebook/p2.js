/* H · Lab Notebook · page 2 — softmax as a data table on the grid. Each e^z is a highlighter bar
   1 grid square per unit; the sum is the three bars end to end; the whole is a 20 x 5 block of 100 squares.
   Pink = mat, lilac = sofa, yellow = moon. */
Fable.page({
  id: 'notebook-p2', seed: 52,
  meta: { n: 2, exp: 'EXP. 02 — SOFTMAX', title: 'Small lead, big share', sub: 'Raise e to each score, add them up, divide. Then count: 100 squares = one whole.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, NB = F.nb, sm = D.softmax, rows = sm.rows;
    var C = [{ c: 'a1', t: 'a1t' }, { c: 'a2', t: 'a2t' }, { c: 'a3', t: 'a3t' }];
    var f3 = function (v) { return v.toFixed(3); };
    /* the written sum adds the written (3-place) numbers exactly; it still rounds to the data's 11.21 */
    var sumW = rows.reduce(function (a, r) { return a + Math.round(r.e * 1000); }, 0) / 1000;
    if (K.fmt(sumW, 2) !== K.fmt(sm.sum, 2)) throw new Error('written sum drifts from data');

    S.text([{ t: 'input: ', color: 'soft' }, { t: '"' + sm.prompt + ' ____"', color: 'ink' }], 200, 320, { role: 'mono', size: 30 });

    /* ---- the table: every row 2 squares tall, every rule on a grid line ---- */
    var X = { word: 200, z: 420, ez: 600, bar: 640, fr: 1160, eq: 1306, p: 1340 }, top = 400, rh = 80;
    S.text('word', X.word, 380, { role: 'label', size: 30, color: 'soft' });
    S.text([{ t: 'score ' }, { t: 'z', role: 'vr', size: 34 }], X.z, 380, { role: 'label', size: 30, color: 'soft', anchor: 'middle' });
    S.text([{ t: 'e' }, { t: 'z', role: 'vr', size: 30, dy: -14 }], X.ez, 380, { role: 'label', size: 34, color: 'soft', anchor: 'end' });
    S.text([{ t: 'e' }, { t: 'z', role: 'vr', size: 30, dy: -14 }, { t: ' as squares', dy: 14 }], X.bar, 380, { role: 'label', size: 30, color: 'soft' });
    S.text('share', X.fr, 380, { role: 'label', size: 30, color: 'soft' });
    S.line(180, top, 1480, top, { pen: 'outline', lint: false, seed: 'r0' });
    rows.forEach(function (r, i) {
      var cy = top + i * rh + rh / 2, base = cy + 12, c = C[i];
      NB.hl(S, r.word, X.word, base, c.c, { role: 'label', size: 38, seed: 'w' + i });
      S.text(K.fmt(r.z, 1), X.z, base, { role: 'mono', size: 36, anchor: 'middle' });
      S.text(f3(r.e), X.ez, base, { role: 'mono', size: 36, anchor: 'end' });
      NB.fill(S, G.box(X.bar, cy - 13, r.e * 40, 26), c.c, { seed: 'eb' + i });
      NB.frac(S, f3(r.e), f3(sumW), X.fr, cy, { size: 30 });
      S.text('≈', X.eq, base - 2, { role: 'mono', size: 36, anchor: 'middle', color: 'soft' });
      S.text(K.fmt(r.p, 2), X.p, base, { role: 'mono', size: 40 });
      if (i < 2) S.line(180, top + (i + 1) * rh, 1480, top + (i + 1) * rh, { pen: 'hair', color: 'faint', lint: false, seed: 'rr' + i });
    });
    var sy0 = top + 3 * rh;
    S.line(180, sy0, 1480, sy0, { pen: 'outline', lint: false, seed: 'r3' });
    var scy = sy0 + rh / 2, sb = scy + 12, x = X.bar;
    S.text('sum', X.word, sb, { role: 'label', size: 34, color: 'ink' });
    S.text(f3(sumW), X.ez, sb, { role: 'mono', size: 36, anchor: 'end' });
    rows.forEach(function (r, i) { NB.fill(S, G.box(x, scy - 13, r.e * 40, 26), C[i].c, { seed: 'sb' + i }); x += r.e * 40; });
    S.line(x, scy - 22, x, scy + 22, { pen: 'outline', w: 2.6, lint: false, seed: 'sbe' });
    S.text(K.fmt(sumW, 2) + ' squares', x + 18, sb, { role: 'hand', size: 30, color: 'soft' });
    S.text(K.fmt(sm.psum, 2), X.p, sb, { role: 'mono', size: 40 });
    S.line(180, sy0 + rh, 1480, sy0 + rh, { pen: 'outline', lint: false, seed: 'r4' });
    S.line(X.bar - 20, 350, X.bar - 20, sy0 + rh, { pen: 'hair', color: 'faint', lint: false, seed: 'v1' });
    S.line(X.fr - 20, 350, X.fr - 20, sy0 + rh, { pen: 'hair', color: 'faint', lint: false, seed: 'v2' });

    /* ---- one whole: a 20 x 5 block, filled column by column ---- */
    var bx = 200, by = 760, cnt = rows.map(function (r) { return Math.round(r.p * 100); });
    if (cnt[0] + cnt[1] + cnt[2] !== 100) throw new Error('counts do not make 100');
    var k = 0, starts = [];
    cnt.forEach(function (nq, i) {
      starts.push(k);
      /* fill runs of squares down each column with one vertical marker stroke per run */
      var left = nq;
      while (left > 0) {
        var col = Math.floor(k / 5), row = k % 5, run = Math.min(left, 5 - row);
        NB.fill(S, G.box(bx + col * 40 + 1, by + row * 40 + 1, 38, run * 40 - 2), C[i].c, { dir: 'y', w: 38, seed: 'wq' + i + ':' + k });
        k += run; left -= run;
      }
    });
    /* rule the 100 cells so they can be counted */
    for (var gx = 1; gx < 20; gx++) S.line(bx + gx * 40, by, bx + gx * 40, by + 200, { pen: 'hair', w: 1.3, color: 'soft', lint: false, seed: 'gx' + gx });
    for (var gy = 1; gy < 5; gy++) S.line(bx, by + gy * 40, bx + 800, by + gy * 40, { pen: 'hair', w: 1.3, color: 'soft', lint: false, seed: 'gy' + gy });
    S.rect(bx, by, 800, 200, { sharp: true, pen: 'outline', w: 2.6, cross: 0, lint: false, seed: 'blk' });
    cnt.forEach(function (nq, i) {
      var c0 = Math.floor(starts[i] / 5), c1 = Math.floor((starts[i] + nq - 1) / 5), mid = bx + ((c0 + c1 + 1) / 2) * 40;
      S.text(String(nq), mid, by + 200 + 38, { role: 'label', size: 30, anchor: 'middle', color: C[i].t });
    });

    /* ---- the result, right of the block ---- */
    S.text('100 squares = 1 whole', 1040, 800, { role: 'hand', size: 30, color: 'soft' });
    var ar = [];
    cnt.forEach(function (nq, i) { ar.push({ t: String(nq), color: C[i].t }); ar.push({ t: i < 2 ? ' + ' : ' = ', color: 'soft' }); });
    ar.push({ t: '100', color: 'ink' });
    S.text(ar, 1040, 840, { role: 'hand', size: 30 });
    S.text('mat gets ' + cnt[0] + ' of 100', 1040, 880, { role: 'hand', size: 30, color: 'a1t' });
    NB.hl(S, K.fmt(rows[0].p, 2), 1040, 1000, 'a1', { role: 'num', size: 116, tracking: -0.12, h: 30, lift: 4, seed: 'hero' });

    /* ---- right margin: why the lead grows ---- */
    var ox = 1600, oy = 680, sx = function (v) { return ox + v * 80; }, sy = function (v) { return oy - v * 40; };
    var rb = G.box(ox, sy(8), 200, 320);
    NB.axes(S, { sx: sx, sy: sy, box: rb, xt: [0, 1, 2], yt: [0, 4, 8], seed: 'ra' });
    S.text([{ t: 'e' }, { t: 'z', role: 'vr', size: 28, dy: -13 }], rb.x + 16, rb.y + 22, { role: 'label', size: 32, color: 'ink' });
    S.text('z', rb.r + 34, rb.b, { role: 'vr', size: 36, baseline: 'middle', color: 'ink' });
    S.stroke(G.fn(function (z) { return sy(Math.exp(z)); }, 0, Math.log(8.1), 50).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', seed: 'ramp' });
    rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e);
      S.line(px, rb.b, px, py + 11, { pen: 'hair', color: C[i].t, dash: [7, 6], lint: false, seed: 'rd' + i });
      S.circle(px, py, 11, { fill: { kind: 'flat', color: C[i].c, alpha: 0.85, tex: 'marker' }, stroke: false, seed: 'rm' + i });
      S.circle(px, py, 11, { pen: 'outline', w: 2.6, lint: false, seed: 'rmr' + i });
    });
    S.text('WHY MAT WINS', 1520, 320, { role: 'label', size: 30, color: 'ink' });
    S.textBlock(['+1 in score', [{ t: 'multiplies e' }, { t: 'z', role: 'vr', size: 30, dy: -12 }], 'by ' + K.fmt(Math.E, 3)], 1520, 790, { role: 'hand', size: 30, color: 'ink', lh: 1.33 });
    S.textBlock(['so 2.0 vs 1.0', 'becomes 0.66 vs 0.24'], 1520, 950, { role: 'hand', size: 30, color: 'soft', lh: 1.33 });
  }
});
