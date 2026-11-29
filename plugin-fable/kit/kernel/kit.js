/* Fable kit — chart and annotation helpers built only from kernel pens. Topic-neutral. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, K = (F.kit = {});

  /* Fable.geo, shape moves (pure: new arrays, nothing drawn). Points are [[x, y], ...], as L.path and geo.fn give.
     Angles in degrees, positive = counter-clockwise as seen on screen (y grows down), same as L.arc and L.angle.
     Never shadows a kernel name. */
  function addGeo(name, fn) { if (G[name]) throw new Error('Fable.geo.' + name + ' exists already'); G[name] = fn; }
  addGeo('move', function (pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); });
  addGeo('turn', function (pts, cx, cy, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return pts.map(function (p) { var x = p[0] - cx, y = p[1] - cy; return [cx + x * c + y * s, cy - x * s + y * c]; });
  });
  addGeo('scale', function (pts, cx, cy, k) { return pts.map(function (p) { return [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]; }); });
  /* pointwise mix of two shapes with the same point count: q = 0 gives A, q = 1 gives B */
  addGeo('tween', function (A, B, q) {
    if (A.length !== B.length) throw new Error('Fable.geo.tween: ' + A.length + ' points against ' + B.length + ' (need the same count)');
    return A.map(function (p, i) { return [p[0] + (B[i][0] - p[0]) * q, p[1] + (B[i][1] - p[1]) * q]; });
  });
  /* area centroid of a closed polygon; the mean of the points when it has no area (a line, one point) */
  addGeo('centroid', function (pts) {
    var n = pts.length, a = 0, x = 0, y = 0, i;
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n], k = p[0] * q[1] - q[0] * p[1];
      a += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k;
    }
    if (Math.abs(a) > 1e-9) return [x / (3 * a), y / (3 * a)];
    x = 0; y = 0; for (i = 0; i < n; i++) { x += pts[i][0] / n; y += pts[i][1] / n; }
    return [x, y];
  });
  /* n corners on a circle; deg0 = the first corner's angle (default: a flat side at the bottom) */
  addGeo('regular', function (n, cx, cy, r, deg0) {
    var a0 = deg0 == null ? -90 + 180 / n : deg0, out = [];
    for (var i = 0; i < n; i++) { var a = (a0 + 360 * i / n) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy - r * Math.sin(a)]); }
    return out;
  });
  /* the point a part t (0..1) of the way from (x1, y1) to (x2, y2) */
  addGeo('along', function (x1, y1, x2, y2, t) { return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]; });

  K.scale = function (d0, d1, r0, r1) {
    var f = function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
    f.inv = function (p) { return d0 + (p - r0) / (r1 - r0) * (d1 - d0); };
    f.dom = [d0, d1]; f.range = [r0, r1];
    return f;
  };
  K.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('-', '−'); };
  /* K.words(v, d) — a number as spoken English, for a beat's `say`. v: a number (formatted with K.fmt(v, d) first)
     or an already formatted string. words(-1.22, 2) = 'minus one point two two'; words('64') = 'sixty-four';
     words('105') = 'one hundred and five'; words('24%') = 'twenty-four percent'; words('×3') = 'times three'.
     Whole part in words up to the trillions (words('1,000,000') = 'one million'), decimals digit by digit. A string that is not a number comes back unchanged. */
  K.words = function (v, d) {
    var s = typeof v === 'number' ? K.fmt(v, d) : String(v).trim(), pre = '', post = '';
    var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
      'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    if (s.charAt(0) === '×') { pre += 'times '; s = s.slice(1).trim(); }
    if (s.charAt(0) === '−' || s.charAt(0) === '-') { pre += 'minus '; s = s.slice(1).trim(); }
    if (s.charAt(s.length - 1) === '%') { post = ' percent'; s = s.slice(0, -1).trim(); }
    var m = s.replace(/,(?=\d{3}\b)/g, '').match(/^(\d*)(?:\.(\d+))?$/);
    if (!m || (!m[1] && !m[2])) return String(v);
    function digits(t) { return t.split('').map(function (c) { return ONES[+c]; }).join(' '); }
    function small(n) {   /* 0 < n < 1000 */
      var h = Math.floor(n / 100), r = n % 100, out = [];
      if (h) out.push(ONES[h] + ' hundred');
      if (r) out.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''));
      return out.join(' and ');
    }
    function whole(t) {
      t = (t || '0').replace(/^0+(?=\d)/, '');
      if (t.length > 15) return digits(t);
      if (+t === 0) return 'zero';
      var NAMES = ['', ' thousand', ' million', ' billion', ' trillion'], out = [], g = [], i;
      for (i = t.length; i > 0; i -= 3) g.push(+t.slice(Math.max(0, i - 3), i));   /* groups of three, smallest first */
      for (i = g.length - 1; i >= 0; i--) {
        if (!g[i]) continue;
        out.push((i === 0 && out.length && g[i] < 100 ? 'and ' : '') + small(g[i]) + NAMES[i]);
      }
      return out.join(' ');
    }
    return pre + whole(m[1]) + (m[2] ? ' point ' + digits(m[2]) : '') + post;
  };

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
