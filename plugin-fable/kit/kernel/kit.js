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
  /* m points -> n > m points on the same polyline: every original point is kept, the extra ones sit on its segments,
     spread by length. The shape drawn from the result is the same shape. */
  function upsample(P, n) {
    var m = P.length, cum = [0], i, k, out = new Array(n);
    for (i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    var total = cum[m - 1], idx = [0];
    if (m < 2 || !(total > 0)) { for (k = 0; k < n; k++) out[k] = [P[0][0], P[0][1]]; return out; }
    for (i = 1; i < m; i++) idx.push(Math.min(n - (m - i), Math.max(idx[i - 1] + 1, Math.round(cum[i] / total * (n - 1)))));
    for (i = 0; i < m - 1; i++) for (k = idx[i]; k < idx[i + 1]; k++) {
      var t = (k - idx[i]) / (idx[i + 1] - idx[i]);
      out[k] = [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
    }
    out[n - 1] = [P[m - 1][0], P[m - 1][1]];
    return out;
  }
  /* pointwise mix of two shapes: q = 0 gives A, q = 1 gives B. Unequal point counts: the shorter one gets extra points
     on its own outline first, so both ends still draw the exact shapes. */
  addGeo('tween', function (A, B, q) {
    if (!A.length || !B.length) throw new Error('Fable.geo.tween: a shape has no points');
    if (A.length < B.length) A = upsample(A, B.length); else if (B.length < A.length) B = upsample(B, A.length);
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

  /* ---- motion maps (pure: numbers in, numbers out, nothing drawn). What moves is a scene number (c.v) driven by a
     beat's `set`; these say where a thing is for a given value. Angles in degrees, counter-clockwise on screen. */
  function xy(p) { return Array.isArray(p) ? p : [p.x, p.y]; }
  var DEG = 180 / Math.PI;
  /* K.onCurve(pts, u, even) — riding a path. u = 0..1 along the point list (for points from Fable.geo.fn: along its x
     range); even = true makes u the share of the path's length (even speed). Gives the point (x, y), the unit tangent
     (tx, ty), the unit normal on the upper side (nx, ny), the tangent's angle ang, the length travelled s and the
     whole length len (a wheel of radius r has turned s / r radians). */
  K.onCurve = function (pts, u, even) {
    var n = pts.length, cum = [0], i;
    if (!n) throw new Error('Fable.kit.onCurve: the path has no points');
    for (i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var len = cum[n - 1];
    u = Math.max(0, Math.min(1, +u || 0));
    function at(f) {                                   /* f = 0..1 -> [x, y, s] */
      f = Math.max(0, Math.min(1, f));
      if (n < 2) return [pts[0][0], pts[0][1], 0];
      var k, t;
      if (even) {
        var tg = f * len; k = 0;
        while (k < n - 2 && cum[k + 1] < tg) k++;
        t = cum[k + 1] > cum[k] ? (tg - cum[k]) / (cum[k + 1] - cum[k]) : 0;
      } else { var g = f * (n - 1); k = Math.min(n - 2, Math.floor(g)); t = g - k; }
      return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t, cum[k] + (cum[k + 1] - cum[k]) * t];
    }
    var p = at(u), e = n > 1 ? 0.5 / (n - 1) : 0, a = at(u - e), b = at(u + e), tx = b[0] - a[0], ty = b[1] - a[1], h = Math.hypot(tx, ty);
    if (h > 0) { tx /= h; ty /= h; } else { tx = 1; ty = 0; }
    var nx = ty, ny = -tx;
    if (ny > 0) { nx = -nx; ny = -ny; }
    return { x: p[0], y: p[1], tx: tx, ty: ty, nx: nx, ny: ny, ang: Math.atan2(-ty, tx) * DEG, s: p[2], len: len };
  };
  /* K.hop(a, b, u, height) — one thrown hop from point a to point b, u = 0..1. The first 0.8 of u is the flight (x even,
     y a parabola `height` px above the straight line; default from the distance), the rest is the landing.
     Gives the point (x, y), the direction of travel (vx, vy, and its angle ang), air = 0..1 height on the arc (0 on
     the ground), and squash: draw the mover (1 + squash) long along ang and (1 - squash) across; it is a little
     long in the air and pressed flat on landing (negative), round again at u = 1. */
  K.hop = function (a, b, u, height) {
    a = xy(a); b = xy(b); u = Math.max(0, Math.min(1, +u || 0));
    var dx = b[0] - a[0], dy = b[1] - a[1], h = height == null ? 40 + 0.18 * Math.hypot(dx, dy) : +height, FLY = 0.8;
    var f = Math.min(1, u / FLY), vx = dx, vy = dy - 4 * h * (1 - 2 * f), air = 4 * f * (1 - f), sq;
    if (u < FLY) sq = 0.1 * Math.sin(Math.PI * f);
    else sq = -0.3 * Math.sin(Math.PI * (u - FLY) / (1 - FLY));
    if (Math.abs(sq) < 1e-9) sq = 0;
    return { x: a[0] + dx * f, y: a[1] + dy * f - h * air, vx: vx, vy: vy, ang: Math.atan2(-vy, vx) * DEG, squash: sq, air: air };
  };
  /* K.steps(v, n) — a number that runs 0..n as a step counter: i = the step it is in (0..n-1), u = 0..1 inside that
     step, done = whole steps finished (0..n). Move v with `as: 'linear'` and every step takes the same time. */
  K.steps = function (v, n) {
    n = Math.max(1, Math.round(n)); v = Math.max(0, Math.min(n, +v || 0));
    var i = Math.min(n - 1, Math.floor(v + 1e-9));
    return { i: i, u: Math.max(0, Math.min(1, v - i)), done: Math.min(n, Math.floor(v + 1e-9)) };
  };
  /* K.sim(start, next, count) — a process with memory, worked out once: [s0, s1, ..., s_count], s[k + 1] = next(s[k], k).
     Call it at the top of the film file; each frame then looks up the states around the current step. */
  K.sim = function (start, next, count) {
    var out = [start];
    for (var k = 0; k < count; k++) out.push(next(out[k], k));
    return out;
  };
  /* K.trail(map, uMax, samples) — where a mover has been: the points map(u) for u from 0 up to uMax, `samples` (24) to
     each unit of u, at fixed u values plus the end, so the drawn trail grows and never swims. map gives [x, y] or
     { x, y }. Always 2+ points, ready for L.path. */
  K.trail = function (map, uMax, samples) {
    var n = Math.max(1, Math.round(samples || 24)), out = [], last = null;
    uMax = Math.max(0, +uMax || 0);
    function add(u) { var p = xy(map(u)); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) { last = [p[0], p[1]]; out.push(last); } }
    for (var k = 0; k / n < uMax - 1e-9; k++) add(k / n);
    add(uMax);
    if (out.length < 2) out.push([out[0][0], out[0][1]]);
    return out;
  };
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
