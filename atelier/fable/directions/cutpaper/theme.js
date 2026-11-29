/* I · CUT PAPER — everything is cut from coloured paper and laid on a table.
   No outlines. Each piece = flat paper + grain + a soft shadow + scissor edges (straight cuts, jittered corners).
   Pink = the poor / first thing, violet = the best / second, lilac = third, indigo = text and dark paper,
   mustard = the answer (used once or twice a page). */
(function () {
  var TABLE = '#EDE3D2', PINK = '#EE4B8B', VIO = '#6B4BB0', LIL = '#C8AEF4', IND = '#2A1B52', MUS = '#F1B338';
  var SHADOW = { off: [6, 8], fill: { kind: 'flat', color: IND, alpha: 0.3, tex: 'soft', blend: 'normal' } };

  Fable.theme({
    id: 'cutpaper', name: 'Cut Paper', kind: 'light',
    paper: { color: TABLE, tooth: { freq: 0.42, depth: 0.55 } },
    ink: { ink: IND, soft: VIO, faint: LIL, paper: TABLE, a1: PINK, a2: VIO, a3: LIL, a4: MUS, ind: IND, math: IND },
    fonts: {
      display: { family: "'Bricolage Grotesque'", weight: 800, size: 84, tracking: -0.01 },
      num: { family: "'Bricolage Grotesque'", weight: 800, size: 150, tracking: -0.02 },
      label: { family: "'Inter Tight'", weight: 650, size: 32 },
      body: { family: "'Inter Tight'", weight: 600, size: 32 },
      mono: { family: "'Inter Tight'", weight: 600, size: 30 },
      hand: { family: "'Inter Tight'", weight: 650, size: 32 },
      math: { size: 40, bold: false }
    },
    blend: null,
    tex: {
      soft: { blur: 4.6 },
      paperT: { freq: 0.75, oct: 3, gain: 0.3, bias: 1.14, disp: 0.6 },
      fleck: { freq: 0.42, oct: 4, gain: 6, bias: 2.9, stretch: [1, 3.4] },
      fleckD: { freq: 0.9, oct: 3, gain: 8, bias: 3.1 }
    },
    texText: null, texDisplay: null,
    pens: {
      outline: { w: 6, amp: 0, cap: 'butt' }, data: { w: 8, amp: 0, cap: 'butt' }, guide: { w: 5, amp: 0, cap: 'butt' },
      hair: { w: 3, amp: 0, cap: 'butt' }, hand: { w: 5, amp: 0.6, cap: 'round' }, accent: { w: 8, amp: 0, cap: 'butt' }
    },
    fills: {},
    shadow: SHADOW,
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var C = Fable.cp;
      if (m.title) C.ctext(S, m.title, m.tx || 104, m.ty || 150, { role: 'display', size: m.titleSize || 84, color: 'ind' });
      if (m.sub) S.text(m.sub, (m.tx || 104) + 2, (m.ty || 150) + 64, { role: 'label', size: 32, color: 'a2' });
    }
  });

  /* ---- direction helpers: scissors, strips, bits, punched dots, cut letters ------------------------ */
  var G = Fable.geo, C = Fable.cp = { TABLE: TABLE, PINK: PINK, VIO: VIO, LIL: LIL, IND: IND, MUS: MUS, SHADOW: SHADOW };
  function rngOf(seed) { return Fable.rng(Fable.hash('cut:' + seed)); }
  /* scissor edge: corners move up to `amt` px, long edges get 1-2 extra cut points that move a little */
  C.scissor = function (pts, amt, seed) {
    var r = rngOf(seed), out = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      out.push([a[0] + (r() - 0.5) * 2 * amt, a[1] + (r() - 0.5) * 2 * amt]);
      var k = L > 260 ? 2 : L > 110 ? 1 : 0;
      for (var j = 1; j <= k; j++) {
        var t = j / (k + 1) + (r() - 0.5) * 0.12, nx = -(b[1] - a[1]) / (L || 1), ny = (b[0] - a[0]) / (L || 1), d = (r() - 0.5) * amt * 0.9;
        out.push([a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + ny * d]);
      }
    }
    return out;
  };
  function fills(color) {
    var hex = Fable.color.mix(color.charAt(0) === '#' ? color : ({ a1: PINK, a2: VIO, a3: LIL, a4: MUS, ind: IND })[color] || color, '#FFFFFF', 0.3);
    var dk = Fable.color.mix(hex, IND, 0.55);
    return [{ kind: 'flat', color: color, tex: 'paperT', blend: 'normal' }, { kind: 'flat', color: hex, alpha: 0.4, tex: 'fleck', blend: 'normal' }, { kind: 'flat', color: dk, alpha: 0.16, tex: 'fleckD', blend: 'normal' }];
  }
  C.fills = fills;
  /* one paper piece from a polygon */
  C.piece = function (S, pts, color, o) {
    o = o || {};
    var size = G.bbox(pts), amt = o.jit != null ? o.jit : Math.min(3, Math.min(size.w, size.h) * 0.05);
    var p = o.exact ? pts : C.scissor(pts, amt, o.seed || (pts[0][0] + ':' + pts[0][1]));
    if (o.rot) { var cx = size.x + size.w / 2, cy = size.y + size.h / 2, ca = Math.cos(o.rot * Math.PI / 180), sa = Math.sin(o.rot * Math.PI / 180); p = p.map(function (q) { var dx = q[0] - cx, dy = q[1] - cy; return [cx + dx * ca - dy * sa, cy + dx * sa + dy * ca]; }); }
    return S.shape(p, { fill: fills(color), stroke: false, smooth: false, shadow: o.shadow === false ? null : (o.shadow || SHADOW), seed: o.seed });
  };
  C.rect = function (S, x, y, w, h, color, o) { return C.piece(S, G.rect(x, y, w, h), color, o); };
  /* round things are cut as 10-14-gons */
  C.disc = function (S, cx, cy, r, color, o) {
    o = o || {};
    var n = o.n || (r > 40 ? 14 : r > 18 ? 12 : 10), rr = rngOf((o.seed || '') + 'd' + cx + ':' + cy), ph = rr() * Math.PI;
    var pts = []; for (var i = 0; i < n; i++) { var a = ph + i * 2 * Math.PI / n, k = r * (1 + (rr() - 0.5) * 0.05); pts.push([cx + k * Math.cos(a), cy + k * Math.sin(a)]); }
    return C.piece(S, pts, color, Object.assign({}, o, { exact: true }));
  };
  /* a paper strip along a polyline (lines are strips) */
  C.strip = function (S, line, w, color, o) {
    o = o || {};
    var P = line.length > 2 ? line : G.resample(line, o.step || 140), N = G.normals(P), L = [], R = [], r = rngOf((o.seed || 'st') + P[0][0]);
    for (var i = 0; i < P.length; i++) {
      var j = (i === 0 || i === P.length - 1) ? 0 : (r() - 0.5) * 1.2, hw = w / 2 + (r() - 0.5) * 0.8;
      L.push([P[i][0] + N[i][0] * (hw + j), P[i][1] + N[i][1] * (hw + j)]);
      R.push([P[i][0] - N[i][0] * (hw - j), P[i][1] - N[i][1] * (hw - j)]);
    }
    return C.piece(S, L.concat(R.reverse()), color, Object.assign({}, o, { exact: true }));
  };
  /* a dashed line = a row of small paper bits */
  C.bits = function (S, a, b, color, o) {
    o = o || {};
    var len = o.len || 16, gap = o.gap || 11, w = o.w || 6, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy, ny = ux;
    for (var s = 0; s + len <= L + 0.5; s += len + gap) {
      var p = [a[0] + ux * s, a[1] + uy * s], q = [a[0] + ux * (s + len), a[1] + uy * (s + len)];
      C.piece(S, [[p[0] + nx * w / 2, p[1] + ny * w / 2], [q[0] + nx * w / 2, q[1] + ny * w / 2], [q[0] - nx * w / 2, q[1] - ny * w / 2], [p[0] - nx * w / 2, p[1] - ny * w / 2]], color, { jit: 0.8, seed: (o.seed || 'bt') + s, shadow: { off: [2, 3], fill: SHADOW.fill } });
    }
  };
  /* punched paper dot */
  C.dot = function (S, x, y, r, color, o) { return C.disc(S, x, y, r, color || 'ind', Object.assign({ n: 12, shadow: { off: [3, 5], fill: SHADOW.fill } }, o || {})); };
  /* cut letters: soft shadow under, then the letters (only the letters are linted) */
  C.ctext = function (S, str, x, y, o) {
    o = o || {};
    var base = Object.assign({}, o); delete base.shadowOff;
    var so = o.shadowOff || [4, 6];
    S.text(str, x + so[0], y + so[1], Object.assign({}, base, { color: 'ind', alpha: 0.24, tex: 'soft', lint: false }));
    return S.text(str, x, y, Object.assign({}, base, { tex: null }));
  };
  /* a paper arrow: strip + cut triangle head */
  C.arrow = function (S, a, b, color, o) {
    o = o || {};
    var w = o.w || 8, hs = o.head || 26, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy, ny = ux;
    var e = [b[0] - ux * hs * 0.8, b[1] - uy * hs * 0.8];
    C.strip(S, [a, e], w, color, { seed: o.seed });
    C.piece(S, [b, [e[0] + nx * hs * 0.62 - ux * hs * 0.2, e[1] + ny * hs * 0.62 - uy * hs * 0.2], [e[0] - nx * hs * 0.62 - ux * hs * 0.2, e[1] - ny * hs * 0.62 - uy * hs * 0.2]], color, { jit: 1, seed: (o.seed || 'ah') + 'h' });
  };
})();
