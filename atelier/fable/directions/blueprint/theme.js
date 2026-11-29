/* F · BLUEPRINT — a drafting sheet on Prussian blue. Chalk-white line, one pink "look here", pale yellow only for
   final results. Signature: everything is dimensioned (arrowed dimension lines carry every length and area). */
(function () {
  var PAPER = '#1D3C78';
  Fable.theme({
    id: 'blueprint', name: 'Blueprint', kind: 'dark',
    paper: {
      color: PAPER, tooth: { freq: 0.7, depth: 0.45 },
      blotch: [{ color: '#3A63A8', alpha: 0.25, freq: 0.0026, gain: 5, bias: -2.0, seed: 7 },
               { color: '#3A63A8', alpha: 0.14, freq: 0.006, gain: 4, bias: -1.9, seed: 31 }],
      grid: { color: '#7FA6E0', alpha: 0.18, size: 40, major: 5, w: 1, x: 12, y: 12, area: [92, 92, 1736, 896] }
    },
    ink: { ink: '#EEF4FF', soft: '#A9C2EC', faint: '#5F86C4', paper: PAPER, a1: '#FF7DB5', a1t: '#FF92C4', a2: '#FFE08A', math: '#EEF4FF',
           bA: 'bA', bT: 'bT', bG: 'bG', bC: 'bC' },
    fonts: {
      display: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.08, size: 52 },
      label: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.05, size: 30 },
      body: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.04, size: 28 },
      num: { family: "'JetBrains Mono'", weight: 600, size: 112 },
      mono: { family: "'JetBrains Mono'", weight: 600, size: 30 },
      hand: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.05, size: 28 },
      math: { size: 44, bold: false }
    },
    blend: 'screen',
    tex: { bpchalk: { freq: 0.95, oct: 2, disp: 0.9, gain: 1.5, bias: 1.72 } },
    pens: {
      outline: { w: 3, amp: 0.35, freq: 0.9, tex: 'bpchalk', over: 0 },
      data: { w: 3.6, amp: 0.35, freq: 0.8, tex: 'bpchalk' },
      guide: { w: 2, amp: 0.3, freq: 0.9, tex: 'bpchalk' },
      hair: { w: 1.4, amp: 0.2, freq: 0.9 },
      hand: { w: 2.2, amp: 0.4, freq: 1.0, tex: 'bpchalk' },
      accent: { w: 3.4, amp: 0.35, tex: 'bpchalk' }
    },
    fills: {
      hatch: function (c) { return { kind: 'hatch', color: c || 'ink', gap: 8, lw: 1.5, angle: -45, jit: 0.4, alpha: 0.8 }; },
      tint: function (c) { return { kind: 'halftone', color: c || 'ink', pitch: 9, r: 1.9, angle: 45, alpha: 0.85 }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 10, lw: 1.4, angle: 45 }; },
      /* base parts: identity by pattern, not by colour (one chalk ink) */
      part: function (c) {
        if (c === 'bA') return { kind: 'flat', color: 'ink', alpha: 0.92 };
        if (c === 'bT') return { kind: 'hatch', color: 'ink', gap: 5, lw: 1.6, angle: -45, jit: 0.2 };
        if (c === 'bG') return { kind: 'halftone', color: 'ink', pitch: 5.5, r: 1.6, angle: 45 };
        if (c === 'bC') return { kind: 'none' };
        return { kind: 'hatch', color: c || 'ink', gap: 6, lw: 1.4, angle: -45 };
      }
    },
    bases: { A: 'bA', T: 'bT', U: 'bT', G: 'bG', C: 'bC' },
    shadow: null,
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var W = S.W, H = S.H, B = 92, T = 22, BP = Fable.bp;
      /* trim line, heavy border, zone marks (1-6 along top/bottom, A-D down the sides) */
      S.rect(T, T, W - 2 * T, H - 2 * T, { pen: 'hair', color: 'soft', sharp: true, cross: 0, lint: false, seed: 'trim' });
      S.rect(B, B, W - 2 * B, H - 2 * B, { pen: 'outline', w: 4, sharp: true, cross: 0, lint: false, seed: 'border' });
      var zw = (W - 2 * B) / 6, zh = (H - 2 * B) / 4, k;
      for (k = 0; k <= 6; k++) {
        var x = B + k * zw;
        if (k > 0 && k < 6) { S.line(x, T, x, B, { pen: 'hair', color: 'soft', lint: false }); S.line(x, H - B, x, H - T, { pen: 'hair', color: 'soft', lint: false }); }
        if (k < 6) {
          S.text(String(k + 1), x + zw / 2, 70, { role: 'label', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
          S.text(String(k + 1), x + zw / 2, H - 70, { role: 'label', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
        }
      }
      for (k = 0; k <= 4; k++) {
        var y = B + k * zh;
        if (k > 0 && k < 4) { S.line(T, y, B, y, { pen: 'hair', color: 'soft', lint: false }); S.line(W - B, y, W - T, y, { pen: 'hair', color: 'soft', lint: false }); }
        if (k < 4) {
          S.text('ABCD'[k], 70, y + zh / 2, { role: 'label', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
          S.text('ABCD'[k], W - 70, y + zh / 2, { role: 'label', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
        }
      }
      /* centring marks: small solid triangles at the middle of each side */
      [[W / 2, B, 0, -1], [W / 2, H - B, 0, 1], [B, H / 2, -1, 0], [W - B, H / 2, 1, 0]].forEach(function (c, i) {
        var s = 12, px = -c[3], py = c[2];
        S.shape([[c[0], c[1]], [c[0] + c[2] * 26 + px * s, c[1] + c[3] * 26 + py * s], [c[0] + c[2] * 26 - px * s, c[1] + c[3] * 26 - py * s]], { fill: { kind: 'flat', color: 'soft', blend: 'normal' }, stroke: false, smooth: false, lint: false });
      });
      /* title + how to read */
      if (m.title) S.text(m.title, 132, 160, { role: 'display', size: m.titleSize || 52, color: 'ink' });
      if (m.sub) S.text(m.sub, 134, 210, { role: 'body', size: 28, color: 'soft' });
      /* title block, bottom right, touching the border */
      var tb = BP.titleBlock = Fable.geo.box(W - B - 520, H - B - 176, 520, 176);
      S.rect(tb.x, tb.y, tb.w, tb.h, { pen: 'outline', w: 3, sharp: true, cross: 0, lint: false, seed: 'tb' });
      S.line(tb.x, tb.y + 88, tb.r, tb.y + 88, { pen: 'guide', lint: false });
      var cw = tb.w / 3;
      S.line(tb.x + cw, tb.y + 88, tb.x + cw, tb.b, { pen: 'guide', lint: false });
      S.line(tb.x + 2 * cw, tb.y + 88, tb.x + 2 * cw, tb.b, { pen: 'guide', lint: false });
      function cell(x, y, cap, val, vs) {
        S.text(cap, x + 16, y + 26, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
        S.text(val, x + 16, y + 64, { role: 'label', size: vs || 30, color: 'ink', baseline: 'middle' });
      }
      cell(tb.x, tb.y, 'TITLE', m.block || '', 32);
      cell(tb.x, tb.y + 88, 'SHEET', (m.n || 1) + ' OF 3');
      cell(tb.x + cw, tb.y + 88, 'SCALE', m.scale || '1 : 1');
      cell(tb.x + 2 * cw, tb.y + 88, 'DRAWN', 'FABLE');
    }
  });

  /* ---------------- drafting helpers ---------------- */
  var BP = (Fable.bp = {}), G = Fable.geo;

  /* arrowhead: small solid triangle with its tip at p, pointing along (ux,uy) */
  BP.head = function (S, p, ux, uy, color, size) {
    var s = size || 13, w = s * 0.36, nx = -uy, ny = ux;
    S.shape([[p[0], p[1]], [p[0] - ux * s + nx * w, p[1] - uy * s + ny * w], [p[0] - ux * s - nx * w, p[1] - uy * s - ny * w]],
      { fill: { kind: 'flat', color: color || 'ink', blend: 'normal' }, stroke: false, smooth: false, lint: false });
  };

  /* BP.dim(S, a, b, label, {off, color, size, role, side, ext, textColor, at}) — a drafting dimension.
     a, b: the two ends of the measured edge. The dimension line runs `off` px to one side, with extension lines,
     arrowheads inside (or outside, pointing in, when the span is short). Label sits beside the middle. */
  BP.dim = function (S, a, b, label, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
    var off = o.off == null ? 22 : o.off, col = o.color || 'ink', hs = o.head || 12, pen = { pen: 'hair', color: col, w: o.w || 1.6, lint: false };
    var p = [a[0] + nx * off, a[1] + ny * off], q = [b[0] + nx * off, b[1] + ny * off], sg = off >= 0 ? 1 : -1;
    if (o.ext !== false && Math.abs(off) > 2) {
      var g0 = 5, g1 = 8;
      S.line(a[0] + nx * g0 * sg, a[1] + ny * g0 * sg, p[0] + nx * g1 * sg, p[1] + ny * g1 * sg, pen);
      S.line(b[0] + nx * g0 * sg, b[1] + ny * g0 * sg, q[0] + nx * g1 * sg, q[1] + ny * g1 * sg, pen);
    }
    if (L > hs * 2 + 6) {
      S.line(p[0], p[1], q[0], q[1], pen);
      BP.head(S, p, -ux, -uy, col, hs); BP.head(S, q, ux, uy, col, hs);
    } else { /* short span: arrows outside pointing in */
      var t = hs + 14;
      S.line(p[0] - ux * t, p[1] - uy * t, q[0] + ux * t, q[1] + uy * t, pen);
      BP.head(S, p, ux, uy, col, hs); BP.head(S, q, -ux, -uy, col, hs);
    }
    if (label == null) return null;
    var side = o.side || sg, gap = o.gap || 10, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (o.at) { mx = o.at[0]; my = o.at[1]; }
    var horiz = Math.abs(ux) >= Math.abs(uy), to = { role: o.role || 'mono', size: o.size || 28, color: o.textColor || col };
    if (horiz) return S.text(label, mx, my + ny * side * gap + (ny * side < 0 ? -2 : 8), Object.assign(to, { anchor: 'middle', baseline: ny * side < 0 ? 'alphabetic' : 'top' }));
    return S.text(label, mx + nx * side * gap, my, Object.assign(to, { anchor: nx * side > 0 ? 'start' : 'end', baseline: 'middle' }));
  };

  /* drafting decimals: inch-drawing style, no leading zero (.317) */
  BP.d = function (v, n) { return Fable.kit.fmt(v, n == null ? 3 : n).replace(/^0\./, '.'); };

  /* balloon: circled reference letter or number */
  BP.balloon = function (S, t, x, y, o) {
    o = o || {};
    var r = o.r || 22;
    S.circle(x, y, r, { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, pen: 'guide', color: o.color || 'ink', w: 2.2, lint: false, seed: 'bl' + t });
    S.text(String(t), x, y + 1, { role: 'label', size: o.size || 28, color: o.textColor || o.color || 'ink', anchor: 'middle', baseline: 'middle', tracking: 0 });
  };

  /* view caption, drafting style: big name, rule under, small scale line */
  BP.caption = function (S, name, sub, x, y, o) {
    o = o || {};
    var b = S.text(name, x, y, { role: 'label', size: o.size || 32, color: o.color || 'ink', anchor: o.anchor || 'start' });
    S.line(b.x, b.b + 8, b.r, b.b + 8, { pen: 'guide', color: o.color || 'ink', lint: false });
    S.line(b.x, b.b + 14, b.r, b.b + 14, { pen: 'hair', color: o.color || 'ink', lint: false });
    if (sub) S.text(sub, o.anchor === 'middle' ? b.cx : o.anchor === 'end' ? b.r : b.x, b.b + 50, { role: 'body', size: 28, color: 'soft', anchor: o.anchor || 'start' });
    return b;
  };

  /* point mark: open circle with a centre cross (drafting datum) */
  BP.point = function (S, x, y, r, o) {
    o = o || {};
    S.circle(x, y, r, { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, pen: 'guide', color: o.color || 'ink', w: 2.4, lint: false, seed: o.seed });
    S.line(x - r - 5, y, x + r + 5, y, { pen: 'hair', color: o.color || 'ink', w: 1.3, lint: false });
    S.line(x, y - r - 5, x, y + r + 5, { pen: 'hair', color: o.color || 'ink', w: 1.3, lint: false });
  };

  /* fit view: equal-aspect plot of the six points, a line of slope m through the mean, misses, hatched squares */
  BP.fit = function (S, pb, m, o) {
    o = o || {};
    var D = Fable.data, K = Fable.kit, fit = D.fit, ln = fit.line(m), res = fit.res(m), u = pb.w / 7;
    var ax = K.axes(S, pb, { x: { dom: [0, 7], ticks: [0, 2, 4, 6] }, y: { dom: [0, 7], ticks: [2, 4, 6] }, tickSize: 28, color: 'soft', tickColor: 'soft', pen: 'guide', tickLen: 8 });
    var sx = ax.sx, sy = ax.sy, out = { sx: sx, sy: sy, u: u, sq: [], pts: [], res: res };
    fit.pts.forEach(function (p, i) {
      var r = res[i], px = sx(p[0]), py = sy(p[1]), ly = sy(ln.m * p[0] + ln.b), s = Math.abs(r) * u;
      var left = (r > 0) === (ln.m >= 0), x0 = left ? px - s : px, y0 = Math.min(py, ly);
      out.pts.push([px, py, ly]); out.sq.push(G.box(x0, y0, s, s));
      if (s > 2) S.rect(x0, y0, s, s, { fill: o.sqFill || 'hatch', fillColor: o.sqColor || 'ink', pen: 'hair', color: o.sqColor || 'ink', w: 1.6, sharp: true, cross: 0, seed: 'sq' + i, lint: false });
    });
    fit.pts.forEach(function (p, i) { S.line(out.pts[i][0], out.pts[i][1], out.pts[i][0], out.pts[i][2], { pen: 'data', color: o.missColor || 'ink', w: 3.2, lint: false, seed: 'ms' + i }); });
    var xa = 0.3, xb = 6.7;
    out.line = [[sx(xa), sy(ln.m * xa + ln.b)], [sx(xb), sy(ln.m * xb + ln.b)]];
    S.line(out.line[0][0], out.line[0][1], out.line[1][0], out.line[1][1], { pen: 'data', color: o.lineColor || 'ink', w: 3.6, seed: 'ln' + m, lint: false });
    out.pts.forEach(function (p, i) { BP.point(S, p[0], p[1], 7, { seed: 'pt' + i }); });
    return out;
  };

  /* detail strip: the six squares lifted out of a view, standing on one baseline, each dimensioned.
     side dim above (= the miss), area below (= side x side). */
  BP.strip = function (S, xs, base, res, u, o) {
    o = o || {}; var K = Fable.kit, out = [];
    res.forEach(function (r, i) {
      var s = Math.abs(r) * u, x0 = xs[i] - s / 2, top = base - s;
      S.rect(x0, top, s, s, { fill: 'hatch', fillColor: o.color || 'ink', pen: 'guide', color: o.color || 'ink', w: 2, sharp: true, cross: 0, seed: 'ds' + i + (o.seed || ''), lint: false });
      var lb = BP.dim(S, [x0, top], [x0 + s, top], BP.d(Math.abs(r)), { off: o.dimOff || 16, color: 'soft', textColor: 'ink', head: 10 });
      var ab = S.text(BP.d(r * r), xs[i], base + 14, { role: 'mono', size: 28, color: 'ink', anchor: 'middle', baseline: 'top' });
      out.push({ x0: x0, top: top, s: s, lab: lb, area: ab });
    });
    return out;
  };
})();
