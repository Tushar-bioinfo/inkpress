/* Shared figure composers. Each draws ONE teaching figure into a box with the active theme's pens and fills,
   and returns anchor points so a page can add its own notes. A direction may use these or draw its own. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, K = F.kit, B = F.bio, D = F.data, Figs = (F.figs = {});
  function def(o, d) { return Object.assign({}, d, o || {}); }

  /* ---- 1a. scatter + line through the mean with slope m + one square per miss -------------------------
     The square's side IS the miss, so its area IS the squared error. Plot is equal-aspect so squares are square. */
  Figs.fit = function (S, box, o) {
    o = def(o, { m: D.fit.best, squares: true, sqColor: 'a1', sqFill: 'tint', lineColor: 'ink', ptR: 12, ml: 64, mb: 56, mt: 56, mr: 56, misses: true, tickSize: 28, xlabel: 'x', ylabel: 'y', labels: true });
    var side = Math.min(box.w - o.ml - o.mr, box.h - o.mt - o.mb);
    var pb = G.box(box.x + o.ml + (box.w - o.ml - o.mr - side) / 2, box.y + o.mt + (box.h - o.mt - o.mb - side) / 2, side, side);
    var ax = K.axes(S, pb, Object.assign({ x: { dom: [0, 7], ticks: [0, 2, 4, 6], label: o.labels ? o.xlabel : null }, y: { dom: [0, 7], ticks: [2, 4, 6], label: o.labels ? o.ylabel : null }, tickSize: o.tickSize, grid: o.grid }, o.axes || {}));
    var sx = ax.sx, sy = ax.sy, ln = D.fit.line(o.m), res = D.fit.res(o.m), u = side / 7, out = { ax: ax, pb: pb, pts: [], sq: [], m: o.m, sse: D.fit.sse(o.m) };
    D.fit.pts.forEach(function (p, i) {
      var r = res[i], px = sx(p[0]), py = sy(p[1]), ly = sy(ln.m * p[0] + ln.b), s = Math.abs(r) * u;
      var left = (r > 0) === (ln.m >= 0), x0 = left ? px - s : px, y0 = Math.min(py, ly);
      out.pts.push([px, py]); out.sq.push(G.box(x0, y0, s, s));
      if (o.squares && s > 3) S.rect(x0, y0, s, s, { fill: o.sqFill, fillColor: o.sqColor, pen: 'guide', color: o.sqColor, sharp: true, cross: 0, seed: 'sq' + i, lint: false });
    });
    if (o.misses) D.fit.pts.forEach(function (p, i) { S.line(sx(p[0]), sy(p[1]), sx(p[0]), sy(ln.m * p[0] + ln.b), { pen: 'data', color: o.sqColor, w: o.missW || 5, lint: false, seed: 'ms' + i }); });
    var xa = 0.25, xb = 6.75;
    out.line = [[sx(xa), sy(ln.m * xa + ln.b)], [sx(xb), sy(ln.m * xb + ln.b)]];
    S.line(out.line[0][0], out.line[0][1], out.line[1][0], out.line[1][1], { pen: 'data', color: o.lineColor, w: o.lineW, seed: 'ln', lint: false });
    out.pts.forEach(function (p, i) { K.dot(S, p[0], p[1], o.ptR, { color: o.ptColor || 'ink', fill: o.ptFill || 'paper', seed: 'pt' + i }); });
    return out;
  };

  /* ---- 1b. the bowl: total squared miss for every slope. marks = [{m, color}] --------------------------- */
  Figs.bowl = function (S, box, o) {
    o = def(o, { ml: 76, mb: 56, mt: 56, mr: 110, tickSize: 28, marks: [], curveColor: 'ink', xlabel: 'slope', ylabel: 'total square area', dom: [0.1, 1.65], ymax: 12 });
    var pb = G.box(box.x + o.ml, box.y + o.mt, box.w - o.ml - o.mr, box.h - o.mt - o.mb);
    var ax = K.axes(S, pb, Object.assign({ x: { dom: o.dom, ticks: [0.5, 1, 1.5], fmt: function (v) { return K.fmt(v, 1); }, label: o.xlabel }, y: { dom: [0, o.ymax], ticks: [0, 4, 8, 12].filter(function (t) { return t <= o.ymax; }), label: o.ylabel }, tickSize: o.tickSize, grid: o.grid }, o.axes || {}));
    var sx = ax.sx, sy = ax.sy, out = { ax: ax, pb: pb, marks: [] };
    o.marks.forEach(function (mk, i) {
      var px = sx(mk.m), py = sy(D.fit.sse(mk.m));
      S.line(px, pb.b, px, py, { pen: 'guide', color: mk.color, dash: [10, 9], lint: false, seed: 'bd' + i });
      S.line(pb.x, py, px, py, { pen: 'guide', color: mk.color, dash: [10, 9], lint: false, seed: 'bh' + i });
      out.marks.push([px, py]);
    });
    S.stroke(G.fn(function (m) { return sy(D.fit.sse(m)); }, o.dom[0], o.dom[1], 70).map(function (p) { return [sx(p[0]), p[1]]; }).filter(function (p) { return p[1] >= pb.y - 4; }), { pen: 'data', color: o.curveColor, seed: 'bowl', lint: false });
    o.marks.forEach(function (mk, i) { K.dot(S, out.marks[i][0], out.marks[i][1], mk.r || 13, { color: mk.color, fill: mk.fill || 'paper', seed: 'bm' + i }); });
    return out;
  };

  /* ---- 2a. softmax as a table that is also a chart ------------------------------------------------------
     word | score z | e^z (bar) | share = e^z / sum (stacked fraction) | probability (bar + big number) */
  Figs.softmax = function (S, box, o) {
    o = def(o, { colors: ['a1', 'a2', 'a3'], colW: [1.3, 1.0, 2.3, 1.7, 2.7], headH: 86, footH: 78, wordSize: 44, numSize: 38, pSize: 84, headSize: 28, barFill: 'tint', pFill: 'body', rules: true, barH: 0.34, headColor: 'soft', fracSize: 40 });
    var sm = D.softmax, rows = sm.rows, body = G.box(box.x, box.y + o.headH, box.w, box.h - o.headH - o.footH);
    var cols = G.split(G.box(box.x, box.y, box.w, o.headH), 5, 'x', 0, o.colW), cells = K.grid(body, rows.length, 5, { colW: o.colW });
    var emax = rows[0].e, out = { cols: cols, cells: cells, body: body, rowY: [] };
    var heads = o.heads || ['word', 'score', 'grow', 'share', 'probability'];
    heads.forEach(function (h, i) { S.text(h, cols[i].x + (i === 1 ? cols[i].w / 2 : 0), cols[i].y + o.headH * 0.36, { role: o.headRole || 'label', size: o.headSize, color: o.headColor, anchor: i === 1 ? 'middle' : 'start', baseline: 'middle' }); });
    if (o.headMath !== false) {
      S.math('z', cols[1].cx, cols[1].y + o.headH * 0.76, { size: o.headSize * 1.15, anchor: 'middle', color: o.headColor });
      S.math('e^{z}', cols[2].x + 2, cols[2].y + o.headH * 0.76, { size: o.headSize * 1.15, color: o.headColor });
      S.math('e^{z} \\div \\textstyle\\sum e^{z}', cols[3].x + 2, cols[3].y + o.headH * 0.76, { size: o.headSize * 1.15, color: o.headColor });
    }
    if (o.rules) S.line(box.x, body.y, box.r, body.y, { pen: 'guide', color: 'ink', lint: false, seed: 'hr' });
    rows.forEach(function (r, i) {
      var c = cells[i], cy = c[0].cy, colr = o.colors[i], bh = c[0].h * o.barH;
      out.rowY.push(cy);
      S.text(r.word, c[0].x, cy, { role: o.wordRole || 'label', size: o.wordSize, baseline: 'middle', color: 'ink' });
      S.text(K.fmt(r.z, 1), c[1].cx, cy, { role: 'mono', size: o.numSize, anchor: 'middle', baseline: 'middle', color: 'ink' });
      var nw = S.measure(K.fmt(emax, 2), { role: 'mono', size: o.numSize }).w + 18, bw = (c[2].w - nw - 36) * r.e / emax;
      S.rect(c[2].x, cy - bh / 2, bw, bh, { fill: o.barFill, fillColor: colr, pen: 'guide', color: 'ink', sharp: true, cross: 0, seed: 'eb' + i, lint: false });
      S.text(K.fmt(r.e, 2), c[2].x + bw + 16, cy, { role: 'mono', size: o.numSize, baseline: 'middle', color: 'ink' });
      S.math('\\dfrac{' + K.fmt(r.e, 2) + '}{' + K.fmt(sm.sum, 2) + '}', c[3].x + 6, cy, { size: o.fracSize, color: 'ink' });
      var pw = (c[4].w - 220) * r.p / rows[0].p;
      S.rect(c[4].x, cy - bh * 0.72, pw, bh * 1.44, { fill: o.pFill, fillColor: colr, pen: 'outline', color: 'ink', sharp: true, cross: 0, seed: 'pb' + i, lint: false });
      S.text(K.fmt(r.p, 2), c[4].x + pw + 22, cy, { role: 'num', size: o.pSize, baseline: 'middle', color: 'ink', under: o.pUnder ? { color: colr, dx: 5, dy: 5 } : null });
      if (o.rules && i < rows.length - 1) S.line(box.x, c[0].b, box.r, c[0].b, { pen: 'hair', color: 'faint', lint: false, seed: 'rr' + i });
    });
    if (o.rules) S.line(box.x, body.b, box.r, body.b, { pen: 'guide', color: 'ink', lint: false, seed: 'fr' });
    var fy = body.b + o.footH * 0.55;
    S.text([{ t: 'sum  ', color: 'soft' }, { t: K.fmt(sm.sum, 2), color: 'ink' }], cols[2].x, fy, { role: 'mono', size: o.numSize, baseline: 'middle', caps: false });
    S.text([{ t: 'sum  ', color: 'soft' }, { t: K.fmt(sm.psum, 2), color: 'ink' }], cols[4].x, fy, { role: 'mono', size: o.numSize, baseline: 'middle', caps: false });
    out.footY = fy;
    return out;
  };

  /* ---- 2b. the e^x ramp: why a bigger score gets MUCH more ------------------------------------------- */
  Figs.ramp = function (S, box, o) {
    o = def(o, { colors: ['a1', 'a2', 'a3'], ml: 70, mb: 56, mt: 60, mr: 60, tickSize: 28, curveColor: 'ink', xlabel: { tex: 'z' }, ylabel: { tex: 'e^{z}' } });
    var pb = G.box(box.x + o.ml, box.y + o.mt, box.w - o.ml - o.mr, box.h - o.mt - o.mb);
    var ax = K.axes(S, pb, Object.assign({ x: { dom: [-0.3, 2.3], ticks: [0, 1, 2], label: o.xlabel }, y: { dom: [0, 9], ticks: [0, 4, 8], label: o.ylabel }, tickSize: o.tickSize }, o.axes || {}));
    var sx = ax.sx, sy = ax.sy, out = { ax: ax, pb: pb, marks: [] };
    D.softmax.rows.forEach(function (r, i) {
      var px = sx(r.z), py = sy(r.e);
      S.line(px, pb.b, px, py, { pen: 'guide', color: o.colors[i], dash: [10, 8], lint: false, seed: 'rv' + i });
      S.line(pb.x, py, px, py, { pen: 'guide', color: o.colors[i], dash: [10, 8], lint: false, seed: 'rh' + i });
      out.marks.push([px, py]);
    });
    S.stroke(G.fn(function (x) { return sy(Math.exp(x)); }, -0.3, 2.19, 60).map(function (p) { return [sx(p[0]), p[1]]; }), { pen: 'data', color: o.curveColor, seed: 'ramp', lint: false });
    D.softmax.rows.forEach(function (r, i) { K.dot(S, out.marks[i][0], out.marks[i][1], 12, { color: 'ink', fill: o.colors[i], seed: 'rm' + i }); });
    return out;
  };

  /* ---- 2c. one whole bar cut into the three shares -------------------------------------------------- */
  Figs.whole = function (S, box, o) {
    o = def(o, { colors: ['a1', 'a2', 'a3'], fill: 'body', labelSize: 30, labels: true });
    var x = box.x, out = [];
    D.softmax.rows.forEach(function (r, i) {
      var w = box.w * r.p;
      S.rect(x, box.y, w, box.h, { fill: o.fill, fillColor: o.colors[i], pen: 'outline', color: 'ink', sharp: true, cross: 0, seed: 'wh' + i, lint: false });
      out.push(G.box(x, box.y, w, box.h));
      if (o.labels) S.text(r.word, x + w / 2, box.b + 18, { role: 'label', size: o.labelSize, anchor: 'middle', baseline: 'top', color: 'ink' });
      x += w;
    });
    return out;
  };

  /* ---- 3. central dogma in three aligned lanes ------------------------------------------------------
     DNA helix / mRNA strand / protein beads share the SAME x slots, so each codon sits over its amino acid. */
  Figs.dogma = function (S, box, o) {
    o = def(o, { lanes: [0.34, 0.26, 0.22], gap: 0.09, letterSize: 36, beadColors: ['a1', 'a3', 'a2'], pad: 30, brace: true, links: true, beadR: 0 });
    var dg = D.dogma, n = dg.coding.length, xs = B.slots(box.x + o.pad, box.r - o.pad, n, 3, 0.95), H = box.h, y = box.y, ls = o.letterSize, out = { xs: xs };
    var hA = H * o.lanes[0], hB = H * o.lanes[1], hC = H * o.lanes[2], gp = H * o.gap;
    /* lane 1: DNA */
    B.letters(S, dg.coding, xs, y + ls * 0.55, { size: ls });
    var hx = G.box(box.x, y + ls * 1.35, box.w, hA - ls * 1.35);
    out.helix = B.helix(S, hx, { seq: dg.coding, xs: xs }); out.laneA = G.box(box.x, y, box.w, hA);
    /* lane 2: mRNA */
    var yB = y + hA + gp, sb = G.box(box.x, yB, box.w, hB - ls * 1.6);
    out.strand = B.strand(S, sb, { seq: dg.mrna, xs: xs }); out.laneB = G.box(box.x, yB, box.w, hB);
    var ly = out.strand.toothEnd + ls * 0.75;
    B.letters(S, dg.mrna, xs, ly, { size: ls });
    out.codons = [];
    for (var c = 0; c < n / 3; c++) {
      var a = xs[c * 3] - xs.step * 0.3, b = xs[c * 3 + 2] + xs.step * 0.3, by = ly + ls * 0.75, tip = [(a + b) / 2, by + 22];
      if (o.brace) tip = K.brace(S, [a, by], [b, by], { depth: 22, side: 1, pen: 'hand', color: 'soft' });
      out.codons.push({ x0: a, x1: b, cx: (a + b) / 2, tip: tip });
    }
    /* lane 3: protein */
    var yC = y + hA + gp + hB + gp, r = o.beadR || Math.min(hC / 2 - 4, xs.step * 1.25), cyC = yC + hC / 2;
    out.beads = out.codons.map(function (cd) { return [cd.cx, cyC]; }); out.laneC = G.box(box.x, yC, box.w, hC); out.beadR = r;
    for (var i = 0; i < 2; i++) B.bond(S, out.beads[i], out.beads[i + 1], { r: r });
    out.codons.forEach(function (cd, i) {
      if (o.links) S.arrow([cd.tip[0], cd.tip[1] + 10], [cd.cx, cyC - r - 14], { pen: 'guide', color: 'soft', headSize: 16, lint: false });
      if (dg.protein[i] === 'Stop') {
        S.shape(G.ellipse(cd.cx, cyC, r * 0.82, r * 0.82, 8), { fill: 'absent', fillColor: 'soft', pen: 'outline', color: 'ink', smooth: false, seed: 'stop', lint: false });
      } else B.bead(S, cd.cx, cyC, r, dg.protein[i], o.beadColors[i], { size: r * 0.56, textColor: o.beadText });
    });
    return out;
  };
})();
