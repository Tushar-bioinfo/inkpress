/* _demo — a 4-step test lesson for the lesson framework (player, render, bundle, seed stability).
   Uses only kernel default pen, fill and role names, so it renders under any round-1 theme (e.g. plate). */
Fable.lesson({
  id: '_demo', name: 'Demo: fit a line',
  steps: [
    { id: 'dots', title: 'Where should the line go?', how: 'Six measured dots. No line yet.', draw: draw },
    { id: 'miss', title: 'How far off is a guess?', how: 'Pink strokes: the gap from each dot down to the line.', draw: draw },
    { id: 'square', title: 'Make each miss a square', how: 'Side = miss, so the area is miss × miss.', draw: draw },
    { id: 'tilt', title: 'Tilt the line', how: 'Drag the slope until the total is smallest.', draw: draw,
      live: { name: 'm', min: 0.1, max: 1.6, step: 0.01, value: 0.3, label: 'slope' } }
  ]
});

function draw(S, ctx) {
  var F = Fable, G = F.geo, K = F.kit, D = F.data, fit = D.fit, fmt = D.fmt;
  var m = ctx.step >= 4 ? ctx.v : fit.bad, ln = fit.line(m), res = fit.res(m);
  var pb = G.box(190, 330, 580, 580), u = pb.w / 7, ax = null;
  var sx = K.scale(0, 7, pb.x, pb.r), sy = K.scale(0, 7, pb.b, pb.y);

  /* 1 · axes (dots are drawn last, on top) */
  ctx.part(1, function () {
    ax = K.axes(S, pb, { x: { dom: [0, 7], ticks: [0, 2, 4, 6], label: 'x' }, y: { dom: [0, 7], ticks: [2, 4, 6], label: 'y' }, tickSize: 28 });
  }, { keep: true });

  /* 3 · one square per miss: its side is the miss (painted under the line and the dots) */
  ctx.part(3, function () {
    fit.pts.forEach(function (p, i) {
      var r = res[i], px = sx(p[0]), ly = sy(ln.m * p[0] + ln.b), s = Math.abs(r) * u;
      var left = (r > 0) === (ln.m >= 0), x0 = left ? px - s : px, y0 = Math.min(sy(p[1]), ly);
      if (s > 3) S.rect(x0, y0, s, s, { fill: 'tint', fillColor: 'a1', pen: 'guide', color: 'a1', sharp: true, cross: 0, lint: false });
    });
  }, { keep: true });

  /* 2 · the guess line and its misses; the line is cut where it leaves the 0..7 box */
  ctx.part(2, function () {
    fit.pts.forEach(function (p) { S.line(sx(p[0]), sy(p[1]), sx(p[0]), sy(ln.m * p[0] + ln.b), { pen: 'data', color: 'a1', w: 5, lint: false }); });
    var xa = Math.max(0.25, (0 - ln.b) / ln.m), xb = Math.min(6.75, (7 - ln.b) / ln.m);
    S.line(sx(xa), sy(ln.m * xa + ln.b), sx(xb), sy(ln.m * xb + ln.b), { pen: 'data', color: 'ink', lint: false });
  }, { keep: true });

  ctx.part(1, function () { fit.pts.forEach(function (p) { K.dot(S, sx(p[0]), sy(p[1]), 12, { color: 'ink', fill: 'paper' }); }); }, { keep: true });

  /* 2 · the pencil note (fades on later steps) */
  ctx.part(2, function () {
    S.textBlock(['A pink stroke is a miss:', 'the gap from a dot straight', 'down to the line.'], 960, 350, { role: 'hand', size: 34, color: 'soft', lh: 1.3 });
  });

  /* 3 · the total, written big; it follows the slope on the live step */
  ctx.part(3, function () {
    var nb = S.text(fmt(fit.sse(m), 2), 960, 620, { role: 'num', size: 132, color: 'ink', under: { color: 'a1', dx: 7, dy: 7 } });
    S.textBlock(['total area of', 'the pink squares'], nb.r + 30, 554, { role: 'label', size: 28, color: 'soft', lh: 1.4 });
  }, { keep: true });

  /* 4 · every slope's total, with a dot at the current slope */
  ctx.part(4, function () {
    var bw = F.figs.bowl(S, G.box(960, 680, 860, 330), { marks: [{ m: m, color: 'a2', fill: 'a2' }], ymax: 12, mr: 150, tickSize: 28, ylabel: 'total', xlabel: 'slope' });
    S.text('slope ' + fmt(m, 2), 1560, 590, { role: 'label', size: 34, color: 'a2' });
    return bw;
  });
}
