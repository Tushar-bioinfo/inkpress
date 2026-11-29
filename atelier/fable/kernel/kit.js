/* Fable kit — chart and annotation helpers built only from kernel pens. Topic-neutral. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, K = (F.kit = {});

  K.scale = function (d0, d1, r0, r1) {
    var f = function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
    f.inv = function (p) { return d0 + (p - r0) / (r1 - r0) * (d1 - d0); };
    f.dom = [d0, d1]; f.range = [r0, r1];
    return f;
  };
  K.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('-', '−'); };

  /* K.axes(S, box, {x:{dom,ticks,label,fmt}, y:{...}, grid, pen, color, tickSize, tickLen, tickRole, labelRole, labelSize, over})
     box is the DATA rectangle. Tick numbers go outside it. y label sits horizontally above the y axis (never rotated). */
  K.axes = function (S, box, o) {
    o = o || {};
    var x = o.x || { dom: [0, 1] }, y = o.y || { dom: [0, 1] };
    var sx = K.scale(x.dom[0], x.dom[1], box.x, box.r), sy = K.scale(y.dom[0], y.dom[1], box.b, box.y);
    var pen = o.pen || 'guide', ts = o.tickSize || 28, tl = o.tickLen == null ? 10 : o.tickLen, col = o.color || 'ink', tcol = o.tickColor || 'soft', ov = o.over == null ? 14 : o.over;
    var xf = x.fmt || function (v) { return K.fmt(v, 0); }, yf = y.fmt || function (v) { return K.fmt(v, 0); };
    if (o.grid) {
      (x.ticks || []).forEach(function (v) { if (v !== x.dom[0]) S.line(sx(v), box.b, sx(v), box.y, { pen: 'hair', color: o.gridColor || 'faint', lint: false }); });
      (y.ticks || []).forEach(function (v) { if (v !== y.dom[0]) S.line(box.x, sy(v), box.r, sy(v), { pen: 'hair', color: o.gridColor || 'faint', lint: false }); });
    }
    if (o.xAxis !== false) S.line(box.x - (o.cross || 0), box.b, box.r + ov, box.b, { pen: pen, color: col, lint: false });
    if (o.yAxis !== false) S.line(box.x, box.b + (o.cross || 0), box.x, box.y - ov, { pen: pen, color: col, lint: false });
    (x.ticks || []).forEach(function (v) {
      var px = sx(v);
      if (tl) S.line(px, box.b, px, box.b + tl, { pen: 'hair', color: col, w: o.tickW, lint: false });
      S.text(xf(v), px, box.b + tl + 10, { role: o.tickRole || 'mono', size: ts, anchor: 'middle', baseline: 'top', color: tcol });
    });
    (y.ticks || []).forEach(function (v) {
      var py = sy(v);
      if (tl) S.line(box.x - tl, py, box.x, py, { pen: 'hair', color: col, w: o.tickW, lint: false });
      S.text(yf(v), box.x - tl - 10, py, { role: o.tickRole || 'mono', size: ts, anchor: 'end', baseline: 'middle', color: tcol });
    });
    var ls = o.labelSize || 30, lr = o.labelRole || 'label';
    function lab(l, px, py, anchor, colr) {
      if (l && l.tex) S.math(l.tex, px, py, { size: ls * 1.15, anchor: anchor, baseline: 'middle', color: colr });
      else S.text(l, px, py, { role: lr, size: ls, anchor: anchor, baseline: 'middle', color: colr });
    }
    /* x label: at the tip of the x axis (default) or centred under the tick numbers */
    if (x.label) { if (x.labelAt === 'under') lab(x.label, box.cx, box.b + tl + 10 + ts + 30, 'middle', x.color || col); else lab(x.label, box.r + ov + 14, box.b, 'start', x.color || col); }
    /* y label: horizontal, above the top of the y axis */
    if (y.label) lab(y.label, box.x - (y.labelDx == null ? 18 : y.labelDx), box.y - ov - 24, 'start', y.color || col);
    return { sx: sx, sy: sy, box: box };
  };

  /* K.callout(S, text, at, to, {...}) — a note and a leader that stops short of both ends. at = text anchor. */
  K.callout = function (S, text, at, to, o) {
    o = o || {};
    var b = S.textBlock(text, at[0], at[1], { role: o.role || 'hand', size: o.size || 32, color: o.color, anchor: o.anchor || 'start', baseline: 'middle', lh: o.lh, maxW: o.maxW });
    if (to) {
      var px = to[0] < b.x ? b.x - 12 : to[0] > b.r ? b.r + 12 : b.cx, py = to[1] < b.y ? b.y - 10 : to[1] > b.b ? b.b + 10 : b.cy;
      if (o.from) { px = o.from[0]; py = o.from[1]; }
      var dx = to[0] - px, dy = to[1] - py, L = Math.hypot(dx, dy) || 1, g = o.gap == null ? 12 : o.gap;
      S.arrow([px, py], [to[0] - dx / L * g, to[1] - dy / L * g], { pen: o.pen || 'hand', color: o.lineColor || o.color, bend: o.bend == null ? 0.14 : o.bend, head: o.head || 'open', headSize: o.headSize || 15, w: o.w });
    }
    return b;
  };

  /* K.brace(S, [x,y], [x,y], {depth, side:1|-1, pen, color}) — a curly brace; returns the tip point */
  K.brace = function (S, a, b, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, sd = o.side || 1, nx = -uy * sd, ny = ux * sd;
    var h = (o.depth || 20) / 2, q = Math.min(L * 0.14, 24), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    var pts = [a, [a[0] + ux * q * 0.5 + nx * h * 0.8, a[1] + uy * q * 0.5 + ny * h * 0.8], [a[0] + ux * q + nx * h, a[1] + uy * q + ny * h],
      [mx - ux * q + nx * h, my - uy * q + ny * h], [mx - ux * q * 0.35 + nx * h * 1.25, my - uy * q * 0.35 + ny * h * 1.25], [mx + nx * h * 2, my + ny * h * 2],
      [mx + ux * q * 0.35 + nx * h * 1.25, my + uy * q * 0.35 + ny * h * 1.25], [mx + ux * q + nx * h, my + uy * q + ny * h],
      [b[0] - ux * q + nx * h, b[1] - uy * q + ny * h], [b[0] - ux * q * 0.5 + nx * h * 0.8, b[1] - uy * q * 0.5 + ny * h * 0.8], b];
    var path = G.smooth(pts);
    var pen = S.pen(o.pen || 'hand');
    S.raw('<path d="' + path + '" fill="none" stroke="' + S.col(o.color || 'ink') + '" stroke-width="' + (o.w || pen.w) + '" stroke-linecap="round" stroke-linejoin="round"/>', { tex: pen.tex || null, bb: G.bbox(pts) });
    return [mx + nx * h * 2, my + ny * h * 2];
  };

  /* K.dim(S, [x,y], [x,y], 'label', {off, pen, color, size, role, side}) — a dimension line (drafting style):
     a thin line with a tick at each end, moved `off` px sideways from a-b, and the label beside its middle. */
  K.dim = function (S, a, b, label, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, off = o.off || 0, t = o.tick || 9;
    var p = [a[0] + nx * off, a[1] + ny * off], q = [b[0] + nx * off, b[1] + ny * off], so = { pen: o.pen || 'hair', color: o.color, w: o.w, lint: false };
    S.line(p[0], p[1], q[0], q[1], so);
    S.line(p[0] - nx * t, p[1] - ny * t, p[0] + nx * t, p[1] + ny * t, so); S.line(q[0] - nx * t, q[1] - ny * t, q[0] + nx * t, q[1] + ny * t, so);
    if (off) { S.line(a[0], a[1], p[0], p[1], Object.assign({}, so, { dash: [5, 6] })); S.line(b[0], b[1], q[0], q[1], Object.assign({}, so, { dash: [5, 6] })); }
    if (label != null) {
      var sd = o.side || (off >= 0 ? 1 : -1), g = o.gap || 14, mx = (p[0] + q[0]) / 2 + nx * g * sd, my = (p[1] + q[1]) / 2 + ny * g * sd;
      var horiz = Math.abs(ux) > Math.abs(uy);
      return S.text(label, mx, my, { role: o.role || 'mono', size: o.size || 28, color: o.textColor || o.color, anchor: horiz ? 'middle' : (nx * sd > 0 ? 'start' : 'end'), baseline: horiz ? (ny * sd > 0 ? 'top' : 'alphabetic') : 'middle' });
    }
  };

  /* K.grid(box, rows, cols, {rowW:[..], colW:[..], gapX, gapY}) -> cells[r][c] boxes */
  K.grid = function (box, rows, cols, o) {
    o = o || {};
    var rs = G.split(box, rows, 'y', o.gapY || 0, o.rowW);
    return rs.map(function (rb) { return G.split(rb, cols, 'x', o.gapX || 0, o.colW); });
  };

  /* K.badge(S, 'n', x, y, {r, color, textColor, role}) — a small numbered marker for reading order */
  K.badge = function (S, n, x, y, o) {
    o = o || {};
    var r = o.r || 22;
    S.circle(x, y, r, { fill: { kind: 'flat', color: o.color || 'ink', blend: 'normal' }, stroke: false });
    S.text(String(n), x, y, { role: o.role || 'mono', size: o.size || r * 1.15, anchor: 'middle', baseline: 'middle', color: o.textColor || 'paper', on: o.color || 'ink' });
  };

  /* K.dot(S, x, y, r, {color, ring}) — a data point: paper-knockout disc with an ink rim, or solid */
  K.dot = function (S, x, y, r, o) {
    o = o || {};
    S.circle(x, y, r, { fill: { kind: 'flat', color: o.fill || 'paper', blend: 'normal' }, pen: o.pen || 'outline', color: o.color || 'ink', w: o.w, seed: o.seed, lint: false });
  };
})();
