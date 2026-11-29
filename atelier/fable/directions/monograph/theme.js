/* J · MONOGRAPH — a quiet editorial page in the Tufte tradition. Hairlines, range-frame axes, direct labels,
   numbered side notes in a right column. One pink accent, one quiet violet. Signature: small multiples that line up.
   Type: the brief asks for Bitstream Charter, but the installed Charter is Type1 (.pfb), which Chrome does not load;
   KaTeX_Main (a classical book serif with regular, italic and bold faces) stands in for it. */
(function () {
  var SERIF = "'KaTeX_Main'";
  Fable.theme({
    id: 'monograph', name: 'Monograph', kind: 'light',
    paper: { color: '#FBF8F1', tooth: { freq: 0.85, depth: 0.32 } },
    ink: { ink: '#1C1830', soft: '#5C5670', faint: '#CFC9D6', paper: '#FBF8F1', a1: '#D81B72', a2: '#6B55B5', math: '#1C1830',
           a1t: '#F4C6DA', a2t: '#DCD4F0' },
    fonts: {
      display: { family: SERIF, weight: 700, size: 54 },
      label: { family: SERIF, weight: 400, size: 30 },
      body: { family: SERIF, weight: 400, size: 30 },
      note: { family: SERIF, weight: 400, style: 'italic', size: 28 },
      num: { family: SERIF, weight: 400, size: 116 },
      mono: { family: SERIF, weight: 400, size: 30 },
      hand: { family: SERIF, weight: 400, style: 'italic', size: 28 },
      mark: { family: SERIF, weight: 700, size: 28 },
      math: { size: 38, bold: false }
    },
    blend: 'multiply',
    tex: { mg: { freq: 0.7, oct: 2, disp: 0.7, gain: 0.9, bias: 1.25 } },
    pens: {
      outline: { w: 2.2, amp: 0.25, freq: 0.8, tex: 'mg', over: 0 },
      data: { w: 3.2, amp: 0.25, freq: 0.7, tex: 'mg' },
      guide: { w: 1.6, amp: 0.22, freq: 0.8 },
      hair: { w: 1.15, amp: 0.15, freq: 0.8 },
      hand: { w: 1.6, amp: 0.3, freq: 0.9 },
      accent: { w: 3.2, amp: 0.25, tex: 'mg' }
    },
    fills: {
      tint: function (c) { return { kind: 'flat', color: c || 'a2', alpha: 0.18, tex: 'riso' }; },
      body: function (c) { return { kind: 'flat', color: c || 'a2', alpha: 0.22 }; },
      hatch: function (c) { return { kind: 'hatch', color: c || 'a2', gap: 6, lw: 1.1, angle: -50, jit: 0.3, alpha: 0.8 }; },
      part: function (c) { return { kind: 'flat', color: c || 'a2', alpha: 0.85 }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 7, lw: 1.1, angle: 40 }; }
    },
    bases: { A: 'faint', T: 'faint', U: 'faint', G: 'faint', C: 'faint' },  /* letters name the bases; rungs stay quiet */
    shadow: null,
    safe: 56, floor: 28,
    furniture: function (S, m) {
      /* running head + folio only; no frame */
      S.text(m.head || '', 120, 86, { role: 'note', size: 28, color: 'soft' });
      S.text(String(m.n || 1), 1860, 86, { role: 'label', size: 28, color: 'soft', anchor: 'end' });
      if (m.title) S.text(m.title, 120, 170, { role: 'display', size: 54, color: 'ink' });
      if (m.sub) S.text(m.sub, 122, 222, { role: 'note', size: 30, color: 'soft' });
    }
  });

  var MG = (Fable.mg = {}), G = Fable.geo;
  MG.NX = 1484; /* side-note column */

  /* numbered side note: bold numeral + up to two italic lines, top line centred on y */
  MG.note = function (S, n, y, lines, color) {
    S.text(String(n), MG.NX, y, { role: 'mark', size: 30, color: color || 'a2', baseline: 'middle' });
    S.textBlock(lines, MG.NX + 32, y, { role: 'note', size: 28, color: 'ink', baseline: 'middle', lh: 1.32 });
  };
  /* small numbered mark inside the figure */
  MG.mark = function (S, n, x, y, color, o) {
    o = o || {};
    S.text(String(n), x, y, { role: 'mark', size: 28, color: color || 'a2', anchor: o.anchor || 'middle', baseline: 'middle' });
  };

  /* range-frame axis: the line spans only the data range; ticks at given values; labels outside */
  MG.xframe = function (S, sx, y, vals, o) {
    o = o || {};
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    S.line(sx(lo), y, sx(hi), y, { pen: 'hair', color: o.color || 'soft', w: 1.4, lint: false });
    vals.forEach(function (v, i) {
      S.line(sx(v), y, sx(v), y + 7, { pen: 'hair', color: o.color || 'soft', w: 1.4, lint: false });
      if (o.labels !== false) S.text(o.fmt ? o.fmt(v, i) : Fable.kit.fmt(v, 2), sx(v), y + 16, { role: 'mono', size: o.size || 28, color: (o.colors && o.colors[i]) || o.textColor || 'soft', anchor: 'middle', baseline: 'top' });
    });
  };
  MG.yframe = function (S, sy, x, vals, o) {
    o = o || {};
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    S.line(x, sy(lo), x, sy(hi), { pen: 'hair', color: o.color || 'soft', w: 1.4, lint: false });
    vals.forEach(function (v, i) {
      S.line(x - 7, sy(v), x, sy(v), { pen: 'hair', color: o.color || 'soft', w: 1.4, lint: false });
      if (o.labels !== false) S.text(o.fmt ? o.fmt(v, i) : Fable.kit.fmt(v, 2), x - 14, sy(v), { role: 'mono', size: o.size || 28, color: (o.colors && o.colors[i]) || o.textColor || 'soft', anchor: 'end', baseline: 'middle' });
    });
  };

  /* data point: small paper-knockout disc with a hairline rim */
  MG.dot = function (S, x, y, r, o) {
    o = o || {};
    S.raw('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" fill="' + S.col(o.fill || 'paper') + '" stroke="' + S.col(o.color || 'ink') + '" stroke-width="' + (o.w || 1.8) + '"/>', { tex: 'mg', bb: G.box(x - r, y - r, 2 * r, 2 * r) });
  };

  /* one small fit plot: equal aspect, data domain dom x dom, clipped line, tinted squares */
  MG.fit = function (S, box, m, o) {
    o = o || {};
    var D = Fable.data, K = Fable.kit, fit = D.fit, dom = o.dom || [-0.6, 7.6];
    var sx = K.scale(dom[0], dom[1], box.x, box.r), sy = K.scale(dom[0], dom[1], box.b, box.y), u = box.w / (dom[1] - dom[0]);
    var ln = fit.line(m), res = fit.res(m), out = { sx: sx, sy: sy, sq: [], pts: [] };
    fit.pts.forEach(function (p, i) {
      var r = res[i], px = sx(p[0]), py = sy(p[1]), ly = sy(ln.m * p[0] + ln.b), s = Math.abs(r) * u;
      var left = (r > 0) === (ln.m >= 0), x0 = left ? px - s : px, y0 = Math.min(py, ly);
      out.sq.push(G.box(x0, y0, s, s)); out.pts.push([px, py, ly]);
      if (s > 1.5) S.rect(x0, y0, s, s, { fill: 'tint', fillColor: o.sqColor || 'a2', pen: 'hair', color: o.sqColor || 'a2', w: 1.2, sharp: true, cross: 0, lint: false, seed: 'q' + i + m });
    });
    /* line: clip to the box in y */
    var xa = 0.2, xb = 6.8, ya = ln.m * xa + ln.b, yb2 = ln.m * xb + ln.b;
    function clipX(yv) { return (yv - ln.b) / ln.m; }
    if (ya < dom[0]) xa = clipX(dom[0]); if (yb2 > dom[1]) xb = clipX(dom[1]);
    S.line(sx(xa), sy(ln.m * xa + ln.b), sx(xb), sy(ln.m * xb + ln.b), { pen: 'data', color: o.lineColor || 'ink', w: o.lineW || 2.6, lint: false, seed: 'l' + m });
    out.pts.forEach(function (p, i) { MG.dot(S, p[0], p[1], 5.5, { seed: 'd' + i }); });
    return out;
  };
})();
