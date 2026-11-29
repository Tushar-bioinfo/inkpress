/* J · Monograph · page 1 — five small multiples standing exactly over their own points on the bowl */
Fable.page({
  id: 'monograph-p1', seed: 17,
  meta: { n: 1, head: 'Least squares', title: 'The best line leaves the least area',
          sub: 'Five tilts of one line. Under each, its total square area; below, every tilt at once.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, MG = F.mg, fit = D.fit, fmt = K.fmt;
    var step = (fit.best - fit.bad) / 2, ms = [0, 1, 2, 3, 4].map(function (k) { return fit.bad + k * step; });
    var P = 270, w = 246, c0 = 236, cx = ms.map(function (m, k) { return c0 + k * P; });
    /* slope -> x: the same map for the bowl, so plot k sits over its own point */
    var sxm = K.scale(ms[0], ms[4], cx[0], cx[4]);
    var top = 292, best = 2;

    var plots = ms.map(function (m, k) {
      var hot = k === best, box = G.box(cx[k] - w / 2, top, w, w);
      S.text([{ t: 'slope ', color: 'soft' }, { t: fmt(m, 2), color: hot ? 'a1' : 'ink', role: 'mono' }], cx[k], top - 22, { role: 'note', size: 28, anchor: 'middle' });
      var f = MG.fit(S, box, m, { lineColor: hot ? 'a1' : 'ink', lineW: hot ? 3.2 : 2.4 });
      /* range frame under each plot: x spans the data 1..6 */
      S.line(f.sx(1), box.b + 6, f.sx(6), box.b + 6, { pen: 'hair', color: 'faint', w: 1.4, lint: false });
      return f;
    });
    /* totals: each is the bowl height for that plot */
    var ty = 600;
    ms.forEach(function (m, k) {
      var hot = k === best, v = fit.sse(m);
      if (hot) S.text(fmt(v, 2), cx[k], ty + 14, { role: 'num', size: 116, color: 'a1', anchor: 'middle' });
      else S.text(fmt(v, 2), cx[k], ty, { role: 'mono', size: 44, color: 'ink', anchor: 'middle' });
    });

    /* the bowl, wide, with the same slope axis */
    var by0 = 966, sy = K.scale(0, 7.2, by0, 680), dom = [0.28, 1.47];
    var curve = G.fn(function (m) { return sy(fit.sse(m)); }, dom[0], dom[1], 90).map(function (p) { return [sxm(p[0]), p[1]]; });
    /* drop lines: each total straight down to its point */
    ms.forEach(function (m, k) {
      var py = sy(fit.sse(m));
      S.line(cx[k], k === best ? ty + 34 : ty + 22, cx[k], py - 14, { pen: 'hair', color: k === best ? 'a1' : 'faint', w: 1.4, dash: [3, 6], lint: false });
    });
    S.stroke(curve, { pen: 'data', color: 'ink', w: 2.8, seed: 'bowl', lint: false });
    ms.forEach(function (m, k) { MG.dot(S, cx[k], sy(fit.sse(m)), k === best ? 9 : 7, { color: k === best ? 'a1' : 'ink', fill: k === best ? 'a1' : 'paper', w: 2, seed: 'b' + k }); });
    /* range frames for the bowl */
    var tot = [fit.sse(ms[2]), fit.sse(ms[1]), fit.sse(ms[0])];
    MG.yframe(S, sy, 120, tot, { colors: ['a1', 'soft', 'soft'] });
    S.text('total area', 60, sy(tot[2]) - 42, { role: 'note', size: 28, color: 'soft' });
    MG.xframe(S, sxm, by0 + 20, ms, { labels: false });
    S.text('slope', cx[4] + 64, by0 + 20, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });

    /* marks and side notes */
    var q = plots[0].sq[0];
    MG.mark(S, 1, q.x - 14, q.y - 12, 'a2');
    MG.mark(S, 2, cx[0] + 72, ty - 14, 'a2', { anchor: 'start' });
    MG.mark(S, 3, cx[0] - 18, sy(fit.sse(ms[0])) + 26, 'a2', { anchor: 'end' });
    MG.mark(S, 4, cx[best] + 28, sy(fit.sse(fit.best)) + 4, 'a1', { anchor: 'start' });
    MG.note(S, 1, 392, ['Each miss is a square;', 'its area is miss × miss.']);
    MG.note(S, 2, 580, ['Six squares added: the', 'total for this tilt.']);
    MG.note(S, 3, 730, ['Each total drops straight', 'down to its own point.']);
    MG.note(S, 4, 880, ['Lowest point: slope ' + fmt(fit.best, 2) + ',', 'area ' + fmt(fit.sse(fit.best), 2) + '. The best line.'], 'a1');
  }
});
