/* J · Monograph · page 2 — softmax as a book table with spark bars, a range-frame ramp and one whole */
Fable.page({
  id: 'monograph-p2', seed: 29,
  meta: { n: 2, head: 'Softmax', title: 'A small lead in score becomes a big share',
          sub: 'Raise e to each score, then divide by the total. Read the table left to right.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, MG = F.mg, sm = D.softmax, rows = sm.rows, fmt = K.fmt;
    var wc = ['a1', 'a2', 'soft'];               /* one colour per word, everywhere on the page */
    function bar(x, y, w, h, c, seed) { S.rect(x, y, w, h, { fill: { kind: 'flat', color: c, alpha: 0.78, tex: 'riso' }, stroke: false, sharp: true, lint: false, seed: seed }); }

    /* the prompt, as an epigraph */
    S.text([{ t: '“' + sm.prompt + ' ', color: 'ink' }, { t: '____', color: 'soft' }, { t: '”', color: 'ink' }], 120, 280, { role: 'note', size: 34 });

    /* ---- the table (book rules only: top, under the head, bottom) ---- */
    var T = 306, HH = 56, RH = 86, xW = 120, xZ = 380, xE = 498, eMax = 250, xS = 900, xP = 1086, pMax = 210, R = 1392;
    var yHead = T + HH / 2, yB = T + HH + rows.length * RH;
    S.line(xW, T, R, T, { pen: 'guide', color: 'ink', lint: false });
    S.line(xW, T + HH, R, T + HH, { pen: 'hair', color: 'ink', lint: false });
    S.line(xW, yB, R, yB, { pen: 'guide', color: 'ink', lint: false });
    S.text('word', xW, yHead, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });
    S.text('score', xZ, yHead, { role: 'note', size: 28, color: 'soft', baseline: 'middle', anchor: 'end' });
    S.math('e^{z}', xE, yHead, { size: 34, color: 'soft' });
    S.text('share of the total', xS, yHead, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });
    S.text('probability', xP + 70, yHead, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });
    var cell = [];
    rows.forEach(function (r, i) {
      var cy = T + HH + i * RH + RH / 2, c = wc[i];
      S.text(r.word, xW, cy, { role: 'body', size: 34, color: 'ink', baseline: 'middle' });
      S.text(fmt(r.z, 1), xZ, cy, { role: 'mono', size: 32, color: 'ink', baseline: 'middle', anchor: 'end' });
      var nb = S.text(fmt(r.e, 2), xE + 74, cy, { role: 'mono', size: 32, color: 'ink', baseline: 'middle', anchor: 'end' });
      var bw = eMax * r.e / rows[0].e; bar(xE + 96, cy - 8, bw, 16, c, 'e' + i);
      S.math('\\dfrac{' + fmt(r.e, 2) + '}{' + fmt(sm.sum, 2) + '}', xS, cy, { size: 30, color: 'ink' });
      S.text(fmt(r.p, 2), xP + 64, cy, { role: 'mono', size: 36, color: i === 0 ? 'a1' : 'ink', baseline: 'middle', anchor: 'end' });
      var pw = pMax * r.p / rows[0].p; bar(xP + 88, cy - 8, pw, 16, c, 'p' + i);
      cell.push({ cy: cy, eEnd: xE + 96 + bw });
    });
    var fy = yB + 32;
    S.text('total', xW, fy, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });
    S.text(fmt(sm.sum, 2), xE + 74, fy, { role: 'mono', size: 32, color: 'ink', baseline: 'middle', anchor: 'end' });
    S.text(fmt(sm.psum, 2), xP + 64, fy, { role: 'mono', size: 32, color: 'ink', baseline: 'middle', anchor: 'end' });

    /* ---- the ramp, with range frames at the data ---- */
    var sx = K.scale(0, 2.1, 196, 690), sy = K.scale(0, 7.6, 960, 770);
    S.stroke(G.fn(function (z) { return sy(Math.exp(z)); }, -0.02, 2.08, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: 'ink', w: 2.6, seed: 'ramp', lint: false });
    rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e);
      S.line(px, py + 10, px, sy(0) + 8, { pen: 'hair', color: 'faint', dash: [3, 6], lint: false });
      S.line(px - 10, py, 172, py, { pen: 'hair', color: 'faint', dash: [3, 6], lint: false });
      MG.dot(S, px, py, 8, { color: wc[i], fill: wc[i], w: 1.6, seed: 'r' + i });
    });
    MG.yframe(S, sy, 164, rows.map(function (r) { return r.e; }), {});
    MG.xframe(S, sx, sy(0) + 14, rows.map(function (r) { return r.z; }), { fmt: function (v) { return fmt(v, 1); } });
    S.math('e^{z}', 122, 728, { size: 34, color: 'soft' });
    S.text('score', sx(2) + 40, sy(0) + 14, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });
    S.text('mat', sx(2) + 22, sy(rows[0].e) + 4, { role: 'body', size: 30, color: 'ink', baseline: 'middle' });
    S.text('sofa', sx(1) + 22, sy(rows[1].e) + 16, { role: 'body', size: 30, color: 'ink', baseline: 'middle' });
    S.text('moon', sx(0.1) + 22, sy(rows[2].e) + 26, { role: 'body', size: 30, color: 'ink', baseline: 'middle' });

    /* ---- one whole, cut by share ---- */
    var wx = 840, ww = 552, wy = 892, wh = 30, x = wx;
    var hb = S.text(fmt(rows[0].p, 2), wx - 6, 842, { role: 'num', size: 116, color: 'a1' });
    S.textBlock(['of one whole', 'goes to “mat”'], hb.r + 24, 776, { role: 'note', size: 30, color: 'ink', lh: 1.3 });
    rows.forEach(function (r, i) {
      var w = ww * r.p;
      bar(x + 1.5, wy, w - 3, wh, wc[i], 'w' + i);
      S.text(r.word, x + w / 2, wy + wh + 30, { role: 'body', size: 28, color: 'ink', anchor: 'middle', baseline: 'middle' });
      x += w;
    });
    S.line(wx, wy - 12, wx, wy + wh + 6, { pen: 'hair', color: 'ink', lint: false });
    S.line(wx + ww, wy - 12, wx + ww, wy + wh + 6, { pen: 'hair', color: 'ink', lint: false });
    S.text('1.00', wx + ww, wy - 30, { role: 'mono', size: 28, color: 'soft', anchor: 'end', baseline: 'middle' });

    /* ---- marks + side notes ---- */
    var ratio = rows[0].e / rows[1].e;
    MG.mark(S, 1, cell[0].eEnd + 18, cell[0].cy, 'a2', { anchor: 'start' });
    MG.mark(S, 2, xS + 120, fy, 'a2', { anchor: 'start' });
    MG.mark(S, 3, sx(1.5) + 26, sy(Math.exp(1.5)) + 4, 'a2', { anchor: 'start' });
    MG.mark(S, 4, wx - 18, wy + wh / 2, 'a1', { anchor: 'end' });
    MG.note(S, 1, cell[0].cy, ['Raise e to each score;', 'big scores grow fastest.']);
    MG.note(S, 2, fy + 16, ['Divide by the total, ' + fmt(sm.sum, 2) + ',', 'so the shares add to ' + fmt(sm.psum, 2) + '.']);
    MG.note(S, 3, 800, ['One more point of score']);
    var l2 = S.text('multiplies', MG.NX + 32, 800 + 37, { role: 'note', size: 28, color: 'ink', baseline: 'middle' });
    var m2 = S.math('e^{z}', l2.r + 8, 800 + 40, { size: 30, color: 'ink' });
    S.text('by ' + fmt(ratio, 2) + '.', m2.r + 8, 800 + 37, { role: 'note', size: 28, color: 'ink', baseline: 'middle' });
    MG.note(S, 4, 924, ['Mat leads by one point', 'and takes ' + fmt(rows[0].p, 2) + ' of the whole.'], 'a1');
  }
});
