/* H · LAB NOTEBOOK — navy fineliner and fat highlighters on graph paper.
   Signature: COUNT THE SQUARES. One data unit = 2 grid squares = 80 px, and every plot, table row and
   block sits on the 40 px grid, so a learner can count area with a finger.
   Note: 'Courier 10 Pitch' on this machine is a Type 1 font that Chrome will not load, so FreeMono Bold
   (a Courier clone) stands in for it. */
(function () {
  var F = window.Fable, G = F.geo;
  var TYPE = "'Courier 10 Pitch', 'FreeMono', monospace";

  F.theme({
    id: 'notebook', name: 'Lab Notebook', kind: 'light',
    paper: {
      color: '#F6F3EA', tooth: { freq: 0.85, depth: 0.32 },
      blotch: [{ color: '#E9E2CF', alpha: 0.35, freq: 0.003, gain: 4, bias: -2.0, seed: 6 }],
      grid: { color: '#B9C3E8', size: 40, major: 5, w: 1, alpha: 0.55, x: 0, y: 0 }
    },
    ink: { ink: '#1B2759', soft: '#55608F', faint: '#9AA6D0', paper: '#F6F3EA',
      a1: '#FF86B8', a2: '#BCA8FF', a3: '#FFE066', a1t: '#C2187E', a2t: '#6B5BC4', a3t: '#8A6A00', margin: '#EC7FA5', math: '#1B2759' },
    fonts: {
      display: { family: TYPE, weight: 700, size: 58 },
      label: { family: TYPE, weight: 700, size: 32 },
      body: { family: TYPE, weight: 700, size: 30 },
      num: { family: TYPE, weight: 700, size: 116 },
      mono: { family: TYPE, weight: 700, size: 30 },
      hand: { family: "'Shantell Sans'", weight: 600, size: 32 },
      vr: { family: "'KaTeX_Math'", style: 'italic', weight: 400, size: 34 },
      math: { size: 40, bold: false }
    },
    blend: 'multiply',
    tex: {
      marker: { freq: 0.02, oct: 2, disp: 2.2 },
      nib: { freq: 0.6, oct: 1, disp: 0.6 },
      typed: { freq: 1.1, oct: 2, disp: 0.35, gain: 0.7, bias: 1.25 }
    },
    texText: 'typed', texDisplay: 'typed',
    pens: {
      outline: { w: 3, amp: 0.5, freq: 0.8, tex: 'nib' },
      data: { w: 3.6, amp: 0.45, freq: 0.7, tex: 'nib' },
      guide: { w: 2, amp: 0.4, freq: 0.7, tex: 'nib' },
      hair: { w: 1.8, amp: 0.3, tex: 'nib' },
      hand: { w: 2.6, amp: 1.0, freq: 1.2, tex: 'nib', ribbon: true, pressure: 0.2, taper: 0.45, taperLen: 18 },
      accent: { w: 26, amp: 1.2, freq: 0.5, alpha: 0.55, blend: 'multiply', cap: 'butt', tex: 'marker', step: 16 },
      marker: { w: 26, amp: 1.2, freq: 0.5, alpha: 0.55, blend: 'multiply', cap: 'butt', tex: 'marker', step: 16 }
    },
    fills: {
      part: function (c) { return { kind: 'flat', color: c || 'a1', alpha: 0.55, tex: 'marker' }; },
      body: function (c) { return { kind: 'flat', color: c || 'a1', alpha: 0.55, tex: 'marker' }; },
      tint: function (c) { return { kind: 'flat', color: c || 'a1', alpha: 0.45, tex: 'marker' }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 10, lw: 1.6, angle: -45 }; }
    },
    shadow: null,
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var W = S.W, H = S.H;
      /* the pink margin line of a lab notebook */
      S.line(150, 0, 150, H, { pen: { w: 2.4, amp: 0.2, tex: 'nib' }, color: 'margin', lint: false, seed: 'mg' });
      /* header strip, typed */
      if (m.exp) S.text(m.exp, 200, 92, { role: 'label', size: 30, color: 'ink' });
      if (m.n) S.text('p. ' + m.n + ' / 3', W - 80, 92, { role: 'label', size: 30, color: 'soft', anchor: 'end' });
      S.line(160, 120, W - 60, 120, { pen: 'outline', w: 2.4, lint: false, seed: 'hs' });
      if (m.title) S.text(m.title, 200, 200, { role: 'display', size: m.titleSize || 58, color: 'ink' });
      if (m.sub) S.text(m.sub, 202, 244, { role: 'hand', size: 31, color: 'soft' });
    }
  });

  /* ------------------------------------------------------------ notebook kit */
  var NB = (F.nb = {});
  function rngOf(seed) { return F.rng(F.hash(String(seed))); }
  function marker(w, extra) { return Object.assign({ w: w, amp: 1.1, freq: 0.5, alpha: 0.55, blend: 'multiply', cap: 'butt', tex: 'marker', step: 16 }, extra || {}); }
  NB.markerPen = marker;

  /* fill a box with back-and-forth highlighter strokes (overlaps darken, like a real marker) */
  NB.fill = function (S, b, color, o) {
    o = o || {};
    var w = Math.min(o.w || 26, b.h), rnd = rngOf(o.seed || ('mk' + b.x + ':' + b.y)), n = Math.max(1, Math.ceil((b.h - w) / (w * 0.8)) + 1);
    var vert = o.dir === 'y';
    if (vert) { w = Math.min(o.w || 26, b.w); n = Math.max(1, Math.ceil((b.w - w) / (w * 0.8)) + 1); }
    for (var k = 0; k < n; k++) {
      var t = n === 1 ? 0.5 : k / (n - 1);
      if (!vert) {
        var y = b.y + w / 2 + t * (b.h - w), x0 = b.x + (rnd() - 0.5) * 3, x1 = b.r + (rnd() - 0.5) * 3;
        S.stroke(k % 2 ? [[x1, y], [x0, y]] : [[x0, y], [x1, y]], { pen: marker(w, { amp: Math.min(1.1, b.w / 60) }), color: color, lint: false, seed: (o.seed || 'mk') + k, anchor: false });
      } else {
        var x = b.x + w / 2 + t * (b.w - w), y0 = b.y + (rnd() - 0.5) * 3, y1 = b.b + (rnd() - 0.5) * 3;
        S.stroke([[x, y0], [x, y1]], { pen: marker(w, { amp: Math.min(1.1, b.h / 60) }), color: color, lint: false, seed: (o.seed || 'mk') + k, anchor: false });
      }
    }
  };
  /* a highlighter swipe under a word: <= 30 px tall, drawn first so the ink sits on top */
  NB.swipe = function (S, x0, x1, yBase, color, o) {
    o = o || {};
    var h = o.h || 26, y = yBase - (o.lift != null ? o.lift : h * 0.28);
    S.stroke([[x0 - 8, y + 2], [x1 + 10, y - 1]], { pen: marker(h, { amp: 1.4 }), color: color, lint: false, seed: o.seed || ('sw' + x0 + yBase), anchor: false });
  };
  /* text with a swipe under it */
  NB.hl = function (S, str, x, y, color, o) {
    o = Object.assign({ role: 'label' }, o || {});
    var m = S.measure(str, o);
    var x0 = o.anchor === 'end' ? x - m.w : o.anchor === 'middle' ? x - m.w / 2 : x;
    NB.swipe(S, x0, x0 + m.w, y, color, { h: o.h || Math.min(28, m.h * 0.9), lift: o.lift, seed: o.seed });
    return S.text(str, x, y, o);
  };

  /* a data point: a fineliner cross, the lab way */
  NB.cross = function (S, x, y, r, o) {
    o = o || {};
    S.line(x - r, y - r, x + r, y + r, { pen: 'data', w: o.w || 3.4, color: o.color, lint: false, seed: 'cx' + x + y });
    S.line(x - r, y + r, x + r, y - r, { pen: 'data', w: o.w || 3.4, color: o.color, lint: false, seed: 'cy' + x + y });
  };
  /* axes ruled along grid lines; ticks every `every` units */
  NB.axes = function (S, o) {
    var sx = o.sx, sy = o.sy, b = o.box;
    S.line(b.x - 8, b.b, b.r + 24, b.b, { pen: 'outline', lint: false, seed: o.seed + 'ax' });
    S.line(b.x, b.b + 8, b.x, b.y - 24, { pen: 'outline', lint: false, seed: o.seed + 'ay' });
    (o.xt || []).forEach(function (v) {
      S.line(sx(v), b.b, sx(v), b.b + 10, { pen: 'hair', lint: false });
      S.text(o.xf ? o.xf(v) : String(v), sx(v), b.b + 20, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: 'soft' });
    });
    (o.yt || []).forEach(function (v) {
      S.line(b.x - 10, sy(v), b.x, sy(v), { pen: 'hair', lint: false });
      S.text(o.yf ? o.yf(v) : String(v), b.x - 18, sy(v), { role: 'mono', size: 28, anchor: 'end', baseline: 'middle', color: 'soft' });
    });
  };

  /* least-squares plot on the grid. o: {ox, oy (grid px of the origin), u (px per unit), xd, yd, m, color, seed} */
  NB.fit = function (S, o) {
    var D = F.data, u = o.u, xd = o.xd, yd = o.yd;
    var box = G.box(o.ox, o.oy - (yd[1] - yd[0]) * u, (xd[1] - xd[0]) * u, (yd[1] - yd[0]) * u);
    var sx = function (v) { return o.ox + (v - xd[0]) * u; }, sy = function (v) { return o.oy - (v - yd[0]) * u; };
    var ln = D.fit.line(o.m), res = D.fit.res(o.m), out = { box: box, sx: sx, sy: sy, pts: [], sq: [], res: res, sse: D.fit.sse(o.m) };
    NB.axes(S, { sx: sx, sy: sy, box: box, xt: [0, 2, 4, 6], yt: [2, 4, 6], seed: o.seed });
    S.text('x', box.r + 34, box.b, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });
    S.text('y', box.x - 18, box.y, { role: 'label', size: 32, color: 'ink', anchor: 'end', baseline: 'middle' });
    D.fit.pts.forEach(function (p, i) {
      var r = res[i], px = sx(p[0]), py = sy(p[1]), ly = sy(ln.m * p[0] + ln.b), s = Math.abs(r) * u;
      var left = (r > 0) === (ln.m >= 0), x0 = left ? px - s : px, y0 = Math.min(py, ly), b = G.box(x0, y0, s, s);
      out.pts.push([px, py]); out.sq.push(b);
      if (s > 3) NB.fill(S, b, o.color, { seed: o.seed + 'sq' + i, w: 26 });
    });
    out.sq.forEach(function (b, i) { if (b.w > 3) S.rect(b.x, b.y, b.w, b.h, { sharp: true, pen: 'hair', w: 2, cross: 0, lint: false, seed: o.seed + 'so' + i }); });
    var xa = xd[0] + 0.25, xb = xd[1] - 0.25;
    out.line = [[sx(xa), sy(ln.m * xa + ln.b)], [sx(xb), sy(ln.m * xb + ln.b)]];
    S.line(out.line[0][0], out.line[0][1], out.line[1][0], out.line[1][1], { pen: marker(12, { alpha: 0.6 }), color: o.color, lint: false, seed: o.seed + 'lh' });
    S.line(out.line[0][0], out.line[0][1], out.line[1][0], out.line[1][1], { pen: 'data', seed: o.seed + 'ln' });
    D.fit.pts.forEach(function (p, i) { S.line(sx(p[0]), sy(p[1]), sx(p[0]), sy(ln.m * p[0] + ln.b), { pen: 'outline', w: 2.6, lint: false, seed: o.seed + 'ms' + i }); });
    out.pts.forEach(function (p) { NB.cross(S, p[0], p[1], 9); });
    return out;
  };

  /* a stacked fraction in typewriter type with a ruled bar */
  NB.frac = function (S, num, den, x, cy, o) {
    o = o || {};
    var sz = o.size || 30, w = Math.max(S.measure(num, { role: 'mono', size: sz }).w, S.measure(den, { role: 'mono', size: sz }).w) + 12, cx = x + w / 2;
    var a = S.text(num, cx, cy - 10, { role: 'mono', size: sz, anchor: 'middle', color: o.numColor || 'ink' });
    S.line(x, cy, x + w, cy, { pen: 'hair', w: 2.2, lint: false });
    var b = S.text(den, cx, cy + 10, { role: 'mono', size: sz, anchor: 'middle', baseline: 'top', color: o.color || 'ink' });
    return G.box(x, a.y, w, b.b - a.y);
  };
  NB.arrow = function (S, a, b, o) { return S.arrow(a, b, Object.assign({ pen: 'hand', color: 'ink', bend: 0.18, headSize: 15 }, o || {})); };
})();
