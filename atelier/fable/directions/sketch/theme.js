/* C · 4B SKETCHBOOK — graphite on toned paper, crayon accents, a tutor's notebook page.
   Graphite = structure and data. Crayon (pink, lavender) = meaning, laid down as visible wax strokes.
   Faint construction lines stay visible under the drawing, the way a real sketch is built. */
(function () {
  var F = window.Fable, G = F.geo;

  F.theme({
    id: 'sketch', name: '4B Sketchbook', kind: 'light',
    paper: {
      color: '#E8E0CF', tooth: { freq: 0.62, depth: 1.25, k: 1.16 },
      blotch: [{ color: '#C9BCA3', alpha: 0.22, freq: 0.0026, gain: 4, bias: -1.9, seed: 8 },
        { color: '#F4EEDF', alpha: 0.35, freq: 0.0034, gain: 4, bias: -2.0, seed: 21 }]
    },
    ink: { ink: '#2E2A33', soft: '#6E6873', softt: '#5E5864', faint: '#978F82', paper: '#E8E0CF',
      a1: '#E8457F', a2: '#8F74DC', a1t: '#B8245E', a2t: '#6A4FC0', a3: '#6E6873', a4: '#D9CFBB', math: '#2E2A33', hole: '#3A3640' },
    fonts: {
      display: { family: "'Shantell Sans'", weight: 600, size: 72 },
      label: { family: "'Shantell Sans'", weight: 600, size: 34 },
      body: { family: "'Shantell Sans'", weight: 600, size: 32 },
      num: { family: "'Shantell Sans'", weight: 600, size: 140 },
      mono: { family: "'Shantell Sans'", weight: 600, size: 30 },
      hand: { family: "'Shantell Sans'", weight: 600, size: 32 },
      /* Shantell's z reads like a 2, so math letters use KaTeX's italic */
      vr: { family: "'KaTeX_Math'", style: 'italic', weight: 400, size: 34 },
      math: { size: 44, bold: false }
    },
    blend: 'multiply',
    tex: {
      /* crayon wax: grain stretched along the stroke so it reads as drag marks, not dots */
      wax: { freq: 0.42, oct: 3, disp: 2.6, gain: 2.3, bias: 1.95, stretch: [0.22, 1.9] },
      lead: { freq: 0.95, oct: 2, disp: 0.5, gain: 1.15, bias: 1.5 },
      leadBig: { freq: 0.7, oct: 2, disp: 0.9, gain: 1.5, bias: 1.62 }
    },
    texText: 'lead', texDisplay: 'leadBig',
    pens: {
      outline: { w: 3.2, amp: 1.5, freq: 1.2, passes: 2, jitter: 1.6, tex: 'graphite', ribbon: true, pressure: 0.5, taper: 0.8, taperLen: 26, over: 18 },
      data: { w: 4.4, amp: 1.0, freq: 0.9, passes: 2, jitter: 1.1, tex: 'graphite', ribbon: true, pressure: 0.45, taper: 0.7, taperLen: 34 },
      guide: { w: 2.0, amp: 0.7, freq: 0.5, passes: 1, tex: 'pencil', ribbon: true, pressure: 0.55, taper: 0.9, taperLen: 80 },
      hair: { w: 2.0, amp: 0.6, freq: 1, passes: 1, tex: 'pencil', ribbon: true, pressure: 0.4, taper: 0.6 },
      hand: { w: 2.9, amp: 1.3, freq: 1.4, passes: 1, tex: 'graphite', ribbon: true, pressure: 0.45, taper: 0.8, taperLen: 22 },
      accent: { w: 15, amp: 1.8, freq: 0.7, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.85, taperLen: 70, blend: 'multiply' },
      wax: { w: 6.5, amp: 0.9, freq: 1.6, step: 9, tex: 'wax', ribbon: true, pressure: 0.6, taper: 0.55, taperLen: 12, blend: 'multiply' },
      lead: { w: 1.6, amp: 0.5, freq: 1.4, step: 10, tex: 'pencil', ribbon: true, pressure: 0.5, taper: 0.7, taperLen: 16 }
    },
    fills: {
      part: function (c) { return { kind: 'crayon', color: c || 'a1', gap: 7, lw: 6, angle: -22, under: 0.14, tex: 'wax' }; },
      body: function (c) { return { kind: 'crayon', color: c || 'a1', gap: 7, lw: 6, angle: -22, under: 0.14, tex: 'wax' }; },
      tint: function (c) { return { kind: 'crayon', color: c || 'a1', gap: 8, lw: 5, angle: -22, under: 0.1, tex: 'wax' }; },
      shade: function (c) { return { kind: 'cross', color: c || 'ink', gap: 10, lw: 1.4, angle: -40, cross: 74, jit: 1.2, alpha: 0.55, tex: 'pencil' }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 11, lw: 1.6, angle: -40, jit: 1.2, tex: 'pencil' }; }
    },
    shadow: null,
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'soft', C: 'ink' },
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var W = S.W, H = S.H, SK = F.sk;
      /* binder holes down the left edge: quiet, punched through to a dark desk */
      for (var y = 96; y < H - 60; y += 74) {
        S.circle(38, y, 9, { fill: { kind: 'flat', color: 'hole', alpha: 0.78, blend: 'normal' }, stroke: false, seed: 'h' + y });
        S.stroke(G.arc(38, y, 11, 0.3, 2.5, 10), { pen: 'hair', color: '#F6F1E4', w: 2, lint: false, seed: 'hh' + y });
      }
      /* page tab */
      if (m.n) {
        var tb = S.text('p. ' + m.n, W - 104, 104, { role: 'hand', size: 30, color: 'softt', anchor: 'end' });
        S.line(tb.x - 6, tb.b + 4, tb.r + 10, tb.b + 1, { pen: 'hand', color: 'soft', w: 2.2, lint: false, seed: 'tab' });
      }
      if (m.title) {
        var t = S.text(m.title, 150, 128, { role: 'display', size: m.titleSize || 72, color: 'ink' });
        SK.dbl(S, t.x - 4, t.baseline + 22, t.w + 14);
      }
      if (m.sub) S.text(m.sub, 152, 212, { role: 'body', size: 32, color: 'softt' });
    }
  });

  /* ------------------------------------------------------------ sketchbook kit */
  var SK = (F.sk = {});
  function rngOf(seed) { return F.rng(F.hash(String(seed))); }
  SK.rng = rngOf;

  /* where a line o + t*d enters and leaves a convex polygon */
  function hits(poly, ox, oy, dx, dy) {
    var ts = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      var wx = a[0] - ox, wy = a[1] - oy, t = (wx * ey - wy * ex) / den, s = (wx * dy - wy * dx) / den;
      if (s >= -1e-6 && s <= 1 + 1e-6) ts.push(t);
    }
    if (ts.length < 2) return null;
    return [Math.min.apply(null, ts), Math.max.apply(null, ts)];
  }
  SK.hits = hits;

  /* crayon: real wax strokes laid side by side across a convex shape, ends ragged, no clip edge */
  SK.crayon = function (S, poly, color, o) {
    o = o || {};
    var bb = G.bbox(poly), cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, R = Math.hypot(bb.w, bb.h) / 2 + 4;
    var rnd = rngOf(o.seed || ('cr' + cx + ':' + cy)), base = S.theme.pens.wax;
    var layers = o.layers || [{ angle: o.angle != null ? o.angle : -24, gap: o.gap || 7, w: o.w || base.w, a: o.alpha || 0.9 },
      { angle: (o.angle != null ? o.angle : -24) + 14, gap: (o.gap || 7) * 2.1, w: (o.w || base.w) * 0.8, a: (o.alpha || 0.9) * 0.6 }];
    if (o.under !== 0) S.fill({ d: G.poly(poly, true), bb: bb }, { kind: 'flat', color: color, alpha: o.under || 0.1, tex: 'wax', blend: 'multiply' });
    layers.forEach(function (L, li) {
      var an = L.angle * Math.PI / 180, dx = Math.cos(an), dy = Math.sin(an), nx = -dy, ny = dx;
      for (var k = -R; k <= R; k += L.gap) {
        var off = k + (rnd() - 0.5) * L.gap * 0.45, ox = cx + nx * off, oy = cy + ny * off, h = hits(poly, ox, oy, dx, dy);
        if (!h) continue;
        var t0 = h[0] + (o.inset != null ? o.inset : 1.5) + (rnd() - 0.35) * 5, t1 = h[1] - (o.inset != null ? o.inset : 1.5) - (rnd() - 0.35) * 5;
        if (t1 - t0 < 5) continue;
        var bow = (rnd() - 0.5) * 3, tm = (t0 + t1) / 2;
        var pts = [[ox + dx * t0, oy + dy * t0], [ox + dx * tm + nx * bow, oy + dy * tm + ny * bow], [ox + dx * t1, oy + dy * t1]];
        var pen = Object.assign({}, base, { w: L.w * (0.72 + rnd() * 0.5), alpha: L.a * (0.62 + rnd() * 0.38) });
        S.stroke(pts, { pen: pen, color: color, seed: (o.seed || 'cr') + ':' + li + ':' + Math.round(k), lint: false });
      }
    });
  };
  SK.crayonRect = function (S, b, color, o) { SK.crayon(S, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], color, o); };
  SK.crayonCircle = function (S, cx, cy, r, color, o) { SK.crayon(S, G.ellipse(cx, cy, r, r, 40), color, o); };

  /* pencil hatching across a convex shape: single strokes, ends free */
  SK.hatch = function (S, poly, o) {
    o = o || {};
    var bb = G.bbox(poly), cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, R = Math.hypot(bb.w, bb.h) / 2 + 4, rnd = rngOf(o.seed || 'ht' + cx + cy);
    var angs = o.cross ? [o.angle || -40, (o.angle || -40) + 72] : [o.angle || -40];
    angs.forEach(function (A, li) {
      var an = A * Math.PI / 180, dx = Math.cos(an), dy = Math.sin(an), nx = -dy, ny = dx, gap = (o.gap || 9) * (li ? 1.25 : 1);
      for (var k = -R; k <= R; k += gap) {
        var off = k + (rnd() - 0.5) * gap * 0.3, ox = cx + nx * off, oy = cy + ny * off, h = hits(poly, ox, oy, dx, dy);
        if (!h) continue;
        var t0 = h[0] + 2 + rnd() * 3, t1 = h[1] - 2 - rnd() * 3;
        if (t1 - t0 < 4) continue;
        S.stroke([[ox + dx * t0, oy + dy * t0], [ox + dx * t1, oy + dy * t1]], { pen: Object.assign({}, S.theme.pens.lead, { w: o.w || 1.6, alpha: 0.55 + rnd() * 0.35 }), color: o.color || 'ink', lint: false, seed: (o.seed || 'ht') + li + ':' + Math.round(k) });
      }
    });
  };

  /* faint construction line, extended past both ends */
  SK.guide = function (S, x1, y1, x2, y2, ext, o) {
    var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, e0 = ext == null ? 40 : ext, e1 = (o && o.ext1 != null) ? o.ext1 : e0;
    return S.line(x1 - dx / L * e0, y1 - dy / L * e0, x2 + dx / L * e1, y2 + dy / L * e1, Object.assign({ pen: 'guide', color: 'faint' }, o || {}));
  };
  /* a light guide box whose sides overshoot the corners */
  SK.guideBox = function (S, b, ext, o) {
    ext = ext == null ? 26 : ext;
    SK.guide(S, b.x, b.y, b.r, b.y, ext, o); SK.guide(S, b.x, b.b, b.r, b.b, ext, o);
    SK.guide(S, b.x, b.y, b.x, b.b, ext, o); SK.guide(S, b.r, b.y, b.r, b.b, ext, o);
  };

  /* double pencil underline (title) */
  SK.dbl = function (S, x, y, w) {
    S.stroke([[x, y], [x + w * 0.5, y + 1.5], [x + w, y - 3]], { pen: 'hand', w: 3.4, lint: false, seed: 'u1' });
    S.stroke([[x + 18, y + 11], [x + w * 0.45, y + 12], [x + w * 0.78, y + 8]], { pen: 'hand', w: 2.8, lint: false, seed: 'u2' });
  };

  /* crayon swoosh under a word box (stays <= 30 px tall, below the letters) */
  SK.swoosh = function (S, b, color, o) {
    o = o || {};
    var y = b.b + (o.dy != null ? o.dy : 6), x0 = b.x - 10, x1 = b.r + 18;
    S.stroke([[x0, y + 6], [x0 + (x1 - x0) * 0.35, y + 9], [x0 + (x1 - x0) * 0.7, y + 4], [x1, y - 4]], { pen: 'accent', color: color, w: o.w || 15, lint: false, seed: o.seed || 'sw' + b.x });
    if (o.second !== false) S.stroke([[x0 + 30, y + 20], [x0 + (x1 - x0) * 0.5, y + 19], [x1 - 40, y + 13]], { pen: 'accent', color: color, w: (o.w || 15) * 0.6, lint: false, seed: (o.seed || 'sw') + 'b' });
  };

  /* hand-circled step number */
  SK.step = function (S, n, x, y, o) {
    o = o || {};
    var r = o.r || 27, rnd = rngOf('st' + n + x), pts = [];
    S.text(String(n), x, y + 1, { role: 'label', size: o.size || 34, anchor: 'middle', baseline: 'middle', color: o.color || 'ink' });
    var a0 = -2.0 + rnd() * 0.3, N = 30;
    for (var i = 0; i <= N; i++) { var a = a0 + (2 * Math.PI + 0.55) * i / N, rr = r * (1 + 0.06 * Math.sin(a * 2 + rnd())) + i * 0.12; pts.push([x + rr * Math.cos(a) * 1.08, y + rr * Math.sin(a)]); }
    S.stroke(pts, { pen: 'hand', color: o.ring || 'ink', w: 2.8, lint: false, seed: 'ring' + n + x, anchor: false });
  };

  /* small doodles that point at something */
  SK.star = function (S, x, y, r, color) {
    var pts = [];
    for (var i = 0; i <= 5; i++) { var a = -Math.PI / 2 + i * 4 * Math.PI / 5; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
    S.stroke(pts, { pen: 'hand', color: color || 'a1', w: 3.2, lint: false, seed: 'star' + x, wobble: 0.8 });
  };
  SK.bang = function (S, x, y, h, color) {
    S.stroke([[x + 2, y - h / 2], [x, y], [x - 1, y + h * 0.2]], { pen: Object.assign({}, S.theme.pens.wax, { w: 8, taper: 0.8, taperLen: 30 }), color: color || 'a1', lint: false, seed: 'bang' + x });
    S.circle(x - 1.5, y + h * 0.43, 5, { fill: { kind: 'flat', color: color || 'a1', blend: 'multiply' }, pen: 'hand', color: color || 'a1', w: 2, lint: false });
  };

  /* hand arrow (pencil) */
  SK.arrow = function (S, a, b, o) {
    o = o || {};
    return S.arrow(a, b, Object.assign({ pen: 'hand', color: 'soft', bend: 0.18, headSize: 16 }, o));
  };

  /* axes drawn like a sketch: construction lines first, then pencil axes with ticks */
  SK.axes = function (S, b, o) {
    var K = F.kit;
    SK.guide(S, b.x, b.b, b.r, b.b, 60, { ext1: 90, lint: false });
    SK.guide(S, b.x, b.b, b.x, b.y, 60, { ext1: 70, lint: false });
    return K.axes(S, b, Object.assign({ pen: 'outline', color: 'ink', tickColor: 'softt', tickSize: 28, tickLen: 12, tickRole: 'mono', labelRole: 'label', labelSize: 32, over: 26 }, o));
  };

  /* least-squares plot at a fixed px-per-unit, so two plots can share one scale.
     o: {ox, oy (px of data-box bottom-left), u, xd, yd, m, color, txtColor, seed, xLabels} */
  SK.fit = function (S, o) {
    var D = F.data, K = F.kit, u = o.u, xd = o.xd || [0, 7], yd = o.yd || [0, 7];
    var box = G.box(o.ox, o.oy - (yd[1] - yd[0]) * u, (xd[1] - xd[0]) * u, (yd[1] - yd[0]) * u);
    var sx = function (v) { return o.ox + (v - xd[0]) * u; }, sy = function (v) { return o.oy - (v - yd[0]) * u; };
    var ln = D.fit.line(o.m), res = D.fit.res(o.m), out = { box: box, sx: sx, sy: sy, pts: [], sq: [], res: res, sse: D.fit.sse(o.m) };
    /* axes: construction first, then pencil */
    SK.guide(S, box.x, box.b, box.r, box.b, 46, { ext1: 60, lint: false, seed: o.seed + 'gx' });
    SK.guide(S, box.x, box.b, box.x, box.y, 46, { ext1: 40, lint: false, seed: o.seed + 'gy' });
    S.line(box.x, box.b, box.r + 22, box.b, { pen: 'outline', lint: false, seed: o.seed + 'ax' });
    S.line(box.x, box.b, box.x, box.y - 18, { pen: 'outline', lint: false, seed: o.seed + 'ay' });
    [2, 4, 6].forEach(function (v) {
      S.line(sx(v), box.b, sx(v), box.b + 11, { pen: 'hair', lint: false, seed: o.seed + 'tx' + v });
      if (o.xLabels) S.text(String(v), sx(v), box.b + 22, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: 'softt' });
      if (v >= yd[0] && v <= yd[1]) {
        S.line(box.x - 11, sy(v), box.x, sy(v), { pen: 'hair', lint: false, seed: o.seed + 'ty' + v });
        S.text(String(v), box.x - 20, sy(v), { role: 'mono', size: 28, anchor: 'end', baseline: 'middle', color: 'softt' });
      }
    });
    /* squares: crayon first, graphite edge on top */
    D.fit.pts.forEach(function (p, i) {
      var r = res[i], px = sx(p[0]), py = sy(p[1]), ly = sy(ln.m * p[0] + ln.b), s = Math.abs(r) * u;
      var left = (r > 0) === (ln.m >= 0), x0 = left ? px - s : px, y0 = Math.min(py, ly);
      out.pts.push([px, py]); out.sq.push(G.box(x0, y0, s, s));
      if (s > 4) SK.crayonRect(S, G.box(x0, y0, s, s), o.color, { seed: o.seed + 'sq' + i, gap: s < 30 ? 5 : 6.5, w: s < 30 ? 4.5 : 6 });
    });
    out.sq.forEach(function (b, i) { if (b.w > 4) S.rect(b.x, b.y, b.w, b.h, { sharp: true, pen: 'hand', w: 2, color: 'ink', cross: Math.min(8, b.w * 0.25), lint: false, seed: o.seed + 'so' + i }); });
    /* the line, in coloured pencil */
    var xa = xd[0] + 0.3, xb = xd[1] - 0.3;
    out.line = [[sx(xa), sy(ln.m * xa + ln.b)], [sx(xb), sy(ln.m * xb + ln.b)]];
    S.line(out.line[0][0], out.line[0][1], out.line[1][0], out.line[1][1], { pen: 'data', color: o.color, w: 5, seed: o.seed + 'ln' });
    /* misses */
    D.fit.pts.forEach(function (p, i) { S.line(sx(p[0]), sy(p[1]), sx(p[0]), sy(ln.m * p[0] + ln.b), { pen: 'hand', w: 2.6, lint: false, seed: o.seed + 'ms' + i }); });
    /* points: open pencil rings */
    out.pts.forEach(function (p, i) { S.circle(p[0], p[1], 9, { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, pen: 'outline', w: 3, lint: false, seed: o.seed + 'pt' + i }); });
    return out;
  };

  /* numbers written to 3 places, and whether a written sum really adds up at d places */
  SK.f3 = function (v) { return v.toFixed(3); };
  SK.addsUp = function (vals, total, d) {
    var k = Math.pow(10, d == null ? 3 : d), s = vals.reduce(function (a, v) { return a + Math.round(v * k); }, 0);
    return s === Math.round(total * k);
  };
  /* a stacked fraction written by hand: numerator, pencil bar, denominator */
  SK.frac = function (S, num, den, x, cy, o) {
    o = o || {};
    var sz = o.size || 32, wN = S.measure(num, { role: 'hand', size: sz }).w, wD = S.measure(den, { role: 'hand', size: sz }).w, w = Math.max(wN, wD) + 14, cx = x + w / 2;
    var a = S.text(num, cx, cy - 14, { role: 'hand', size: sz, color: o.numColor || o.color || 'ink', anchor: 'middle' });
    S.line(x, cy, x + w, cy - 1.5, { pen: 'hand', w: 2.6, lint: false, seed: 'fr' + x + cy });
    var b = S.text(den, cx, cy + 12, { role: 'hand', size: sz, color: o.color || 'ink', anchor: 'middle', baseline: 'top' });
    return G.box(x, a.y, w, b.b - a.y);
  };
  /* "e to the z" written with a real raised z (z stays >= 28 px) */
  SK.z = function (sz) { return { t: 'z', role: 'vr', size: sz * 1.12 }; };
  SK.ez = function (S, x, y, o) {
    o = o || {};
    var sz = o.size || 44;
    return S.text([{ t: 'e' }, { t: 'z', role: 'vr', size: Math.max(30, sz * 0.66), dy: -sz * 0.42 }].concat(o.tail ? [{ t: o.tail, dy: sz * 0.42 }] : []), x, y, { role: 'hand', size: sz, color: o.color || 'ink', anchor: o.anchor, baseline: o.baseline });
  };
})();
