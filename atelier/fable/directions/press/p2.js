/* Fable Press · page 2 — softmax.
   Signature: each score is lifted up to the e^z curve and carried ACROSS into the table, so every table row sits
   at the height of its grown number. The table's e^z column is then summed by hand, each row divided by the sum,
   and the shares fill one whole bar. Pink = the raw scores (before), violet = what they become (after). */
Fable.press.page({
  n: 2, seed: 47,
  meta: { lesson: 'Softmax', title: 'A lead of one wins two thirds', how: 'Grow each score with e, add the grown heights, divide: the shares fill one whole.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, P = F.press, sm = D.softmax, rows = sm.rows, f = P.f;
    var sumW = rows.reduce(function (a, r) { return a + Math.round(r.e * 1000); }, 0) / 1000;
    if (f(sumW, 2) !== f(sm.sum, 2)) throw new Error('written sum drifts from data');

    /* ---------- the prompt (print) ---------- */
    P.say(S, 'the cat sat on the ____ ?', 104, 336, { size: 34 });

    /* ---------- 1 · grow: the e^z ramp ---------- */
    var pb = G.box(170, 420, 2.2 * 168, 520), sx = K.scale(0, 2.2, pb.x, pb.r), sy = K.scale(0, 8, pb.b, pb.y);
    var under = G.fn(function (z) { return sy(Math.exp(z)); }, 0, Math.log(8), 60).map(function (p) { return [sx(p[0]), p[1]]; });
    var shade = under.concat([[under[under.length - 1][0], pb.b], [pb.x, pb.b]]);
    S.fill({ d: G.poly(shade, true), bb: G.bbox(shade) }, 'ramp', { color: 'a3' });
    P.plateLine(S, [[pb.x - 6, pb.b], [pb.r + 20, pb.b]], { w: 4, seed: 'ax' });
    P.plateLine(S, [[pb.x, pb.b + 6], [pb.x, pb.y - 20]], { w: 4, seed: 'ay' });
    [0, 4, 8].forEach(function (v) {
      P.plateLine(S, [[pb.x - 12, sy(v)], [pb.x, sy(v)]], { w: 3, seed: 'ty' + v });
      S.text(String(v), pb.x - 22, sy(v), { role: 'mono', size: 28, anchor: 'end', baseline: 'middle', color: 'soft' });
    });
    S.math('e^{z}', pb.x + 18, pb.y - 18, { size: 40, color: 'a2' });
    P.label(S, 'score', pb.r + 18, pb.b - 30, { baseline: 'middle' });
    P.plateLine(S, under, { color: 'a2', w: 8, seed: 'curve' });

    /* columns of the table */
    var X = { word: 704, z: 874, e: 1062, fr: 1090, eq: 1226, p: 1252 }, rowY = rows.map(function (r) { return sy(r.e); });
    rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e);
      P.plateLine(S, [[px, pb.b - 4], [px, py + 16]], { color: 'a1', w: 5, dash: [12, 9], seed: 'up' + i });
      P.plateLine(S, [[px + 16, py], [X.word - 22, py]], { color: 'a2', w: 5, dash: [12, 9], seed: 'across' + i });
      P.label(S, r.word, px, pb.b + 26, { anchor: 'middle', baseline: 'top', color: 'a1t' });
    });
    rows.forEach(function (r, i) { P.dot(S, sx(r.z), sy(r.e), 13, { color: 'a2', under: 'a1', seed: 'rd' + i }); });

    /* pencil: one more point of score multiplies the height by e */
    var s1 = [sx(1), sy(Math.E)], s2 = [sx(2), sy(Math.exp(2))], ty = s1[1] + 20, vx = s2[0] + 26;
    P.arrow(S, [s1[0] + 8, ty], [vx - 4, ty], { bend: 0, headSize: 14, seed: 'p1' });
    P.note(S, '+1', (s1[0] + vx) / 2, ty + 40, { size: 30, anchor: 'middle' });
    P.arrow(S, [vx, ty - 6], [vx, s2[1] + 22], { bend: 0, headSize: 14, seed: 'x2' });
    P.note(S, ['× ' + f(Math.E, 3)], vx + 14, (ty + s2[1]) / 2 + 10, { size: 30 });
    P.circled(S, 1, pb.x + 52, pb.y + 52);
    P.note(S, ['grow each', 'score'], pb.x + 88, pb.y + 64, { size: 32 });
    P.gloss(S, 'e', '2.718', pb.x + 30, pb.y + 170, { size: 30 });
    P.note(S, ['a fixed', 'number'], pb.x + 30, pb.y + 212, { size: 30, color: 'pencilSoft' });

    /* ---------- the table (print data, pencil arithmetic) ---------- */
    var hy = 378;
    P.label(S, 'word', X.word, hy);
    S.text([{ t: 'SCORE ' }, { t: 'z', role: 'vr', size: 34 }], X.z, hy, { role: 'label', size: 28, color: 'ink', anchor: 'middle' });
    S.math('e^{z}', X.e, hy - 10, { size: 36, color: 'a2', anchor: 'end' });
    P.label(S, 'share', X.p, hy);
    P.plateLine(S, [[X.word - 8, hy + 22], [1372, hy + 22]], { w: 4, seed: 'th' });
    rows.forEach(function (r, i) {
      var y = rowY[i];
      P.say(S, r.word, X.word, y, { size: 40, baseline: 'middle' });
      S.text(f(r.z, 1), X.z, y, { role: 'mono', size: 34, anchor: 'middle', baseline: 'middle', color: 'a1t' });
      S.text(f(r.e, 3), X.e, y, { role: 'mono', size: 34, anchor: 'end', baseline: 'middle', color: 'a2' });
      P.frac(S, f(r.e, 3), f(sumW, 3), X.fr, y, { size: 30 });
      S.text('≈', X.eq, y, { role: 'hand', size: 38, color: 'pencilSoft', anchor: 'middle', baseline: 'middle' });
      S.text(f(r.p, 2), X.p, y, { role: 'num', size: 64, baseline: 'middle', color: 'a2' });
    });
    var fy = rowY[2] + 44;
    P.plateLine(S, [[X.word - 8, fy], [1372, fy]], { w: 4, seed: 'tf' });
    /* pencil in the gap the tall mat row leaves: how to read the rows, and what the fractions do */
    var gy = (rowY[0] + rowY[1]) / 2;
    var gn = P.note(S, ['each row sits at', 'its grown height'], X.word, gy - 40, { size: 30, color: 'pencilSoft' });
    P.arrow(S, [gn.x + 70, gn.y - 12], [X.word - 60, rowY[0] + 14], { bend: -0.25, headSize: 13, color: 'pencilSoft', seed: 'gh' });
    P.circled(S, 3, X.fr + 20, gy - 52, { r: 24, size: 30 });
    P.note(S, ['divide each', 'by the sum'], X.fr + 56, gy - 40, { size: 30 });

    /* 2 · add: the e^z column, summed by hand under the table */
    var ew = S.measure(f(rows[0].e, 3), { role: 'mono', size: 34 }).w;
    /* no '+' beside the last row: next to the score column it read as "0.1 + 1.105" */
    S.line(X.e - ew - 14, fy + 14, X.e + 8, fy + 12, { pen: 'pencil', w: 2.6, lint: false, seed: 'sr' });
    var tot = S.text(f(sumW, 3), X.e, fy + 54, { role: 'hand', size: 34, anchor: 'end', color: 'pencil' });
    S.text([{ t: '≈ ', color: 'pencilSoft' }, { t: f(sm.sum, 2), color: 'pencil' }], X.e + 16, fy + 54, { role: 'hand', size: 34 });
    P.circled(S, 2, X.e - ew - 78, fy + 40, { r: 24, size: 30 });
    P.note(S, 'add them up', X.z - 90, fy + 54, { size: 30, color: 'pencilSoft', anchor: 'end' });
    P.arrow(S, [X.e + 150, fy + 34], [X.fr + 70, rowY[2] + 50], { bend: 0.3, headSize: 13, color: 'pencilSoft', seed: 'dv' });

    /* ---------- 4 · one whole: one bar cut into the three shares ---------- */
    var bx = 1412, bw = 84, by = pb.y, bh = pb.h, y = by, segs = [];
    var looks = [{ kind: 'block' }, { kind: 'tone' }, { kind: 'hatch' }];
    rows.forEach(function (r, i) {
      var h = bh * r.p;
      if (i === 0) P.block(S, bx, y, bw, h, { color: 'a2', off: true, seed: 'w0' });
      else if (i === 1) P.tone(S, bx, y, bw, h, { color: 'a2', pitch: 11, r: 4.2, seed: 'w1' });
      else S.rect(bx, y, bw, h, { sharp: true, fill: 'hatch', fillColor: 'a2', stroke: false, seed: 'w2' });
      segs.push(G.box(bx, y, bw, h)); y += h;
    });
    segs.forEach(function (b, i) { if (i) P.plateLine(S, [[b.x - 10, b.y], [b.r + 10, b.y]], { w: 4, seed: 'cut' + i }); });
    P.construct(S, bx - 8, by, bx - 8, by + bh, { ext: 24, seed: 'bg1' });
    P.construct(S, bx + bw + 8, by, bx + bw + 8, by + bh, { ext: 24, seed: 'bg2' });
    P.circled(S, 4, bx + 6, by - 42, { r: 24, size: 30 });
    P.note(S, 'one whole', bx + 42, by - 30, { size: 30 });

    var nx = bx + bw + 36, sz = Math.min(250, (1858 - nx) / S.measure(f(rows[0].p, 2), { role: 'num', size: 100 }).w * 100);
    P.label(S, rows[0].word, nx + 6, segs[0].y + 64, {});
    var big = P.num(S, f(rows[0].p, 2), nx, segs[0].b - 30, { size: sz, color: 'a2' });
    P.swoosh(S, big, { color: 'cr2', dy: 8, seed: 'swm' });
    [1, 2].forEach(function (i) {
      S.text([{ t: f(rows[i].p, 2) + '  ', role: 'num', size: 52, color: 'a2' }, { t: rows[i].word.toUpperCase(), role: 'label', size: 28, color: 'a2' }], nx, segs[i].cy + (i === 1 ? 14 : 22), { role: 'num', size: 52, baseline: 'middle' });
    });
    var pr = rows.map(function (r) { return Math.round(r.p * 100); }), ok = pr.reduce(function (a, v) { return a + v; }, 0) === 100;
    P.note(S, rows.map(function (r) { return f(r.p, 2); }).join(' + ') + (ok ? ' = ' : ' ≈ ') + f(sm.psum, 2), 1858, 1006, { size: 30, anchor: 'end', color: 'pencilSoft' });
  }
});
