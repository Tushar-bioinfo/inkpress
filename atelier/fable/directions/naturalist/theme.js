/* G · NATURALIST PLATE — a field-guide plate: fine lively nib line in sepia-indigo, watercolour washes that
   spill a little past the line, fine hatching for shade, centred caps title, italic figure captions.
   Type note: 'Bitstream Charter' is installed only as Type 1 (.pfb), which Chrome does not render, so the
   plate uses 'Noto Serif Display' (title caps, hero numbers) and 'Noto Serif' (labels, italic captions). */
(function () {
  var SERIF = "'Noto Serif', 'Bitstream Charter', serif", DISPLAY = "'Noto Serif Display', 'Noto Serif', serif";
  Fable.theme({
    id: 'naturalist', name: 'Naturalist Plate', kind: 'light',
    paper: {
      color: '#F3EDDD', tooth: { freq: 0.95, depth: 0.42 },
      blotch: [
        { color: '#D9B98A', alpha: 0.12, freq: 0.0045, oct: 3, gain: 5, bias: -2.2, seed: 5 },
        { color: '#C9A06A', alpha: 0.12, freq: 0.03, oct: 2, gain: 9, bias: -6.6, seed: 41 }
      ]
    },
    ink: {
      ink: '#2B2440', soft: '#5C4F6E', faint: '#B8AE9C', paper: '#F3EDDD', math: '#2B2440',
      a1: '#E0607E', a2: '#7E5BC2', a3: '#7FA487', a4: '#D9A441',
      a1d: '#B0385A', a2d: '#5E43A0', a3d: '#3F6648', a4d: '#7A5512',
      a5: '#C2785C', a5d: '#8E4A30', dna: '#5577C8', rna: '#C49268'
    },
    fonts: {
      display: { family: DISPLAY, weight: 400, caps: true, tracking: 0.18, size: 50 },
      label: { family: SERIF, weight: 400, size: 30 },
      body: { family: SERIF, weight: 400, size: 30 },
      caption: { family: SERIF, weight: 400, style: 'italic', size: 30 },
      figlabel: { family: SERIF, weight: 700, style: 'italic', size: 30 },
      num: { family: DISPLAY, weight: 700, size: 124 },
      mono: { family: SERIF, weight: 400, size: 30 },
      hand: { family: SERIF, weight: 400, style: 'italic', size: 30 },
      head: { family: SERIF, weight: 400, caps: true, tracking: 0.22, size: 28 },
      math: { size: 40, bold: false }
    },
    blend: 'multiply',
    tex: {
      nib: { freq: 0.05, oct: 2, disp: 1.1 },
      wash: { freq: 0.012, oct: 4, disp: 10, gain: 1.7, bias: 1.55 }
    },
    pens: {
      outline: { w: 2.6, amp: 1.0, freq: 1.2, ribbon: true, taper: 0.9, pressure: 0.5, taperLen: 26, over: 8, tex: 'nib' },
      data: { w: 3.2, amp: 0.7, freq: 0.9, ribbon: true, taper: 0.6, pressure: 0.35, taperLen: 30, tex: 'nib' },
      guide: { w: 1.8, amp: 0.5, freq: 0.9, tex: 'nib' },
      hair: { w: 1.2, amp: 0.35, tex: 'nib' },
      hand: { w: 1.5, amp: 0.7, freq: 1.2, ribbon: true, taper: 0.85, pressure: 0.4, tex: 'nib' },
      accent: { w: 4, amp: 0.8, ribbon: true, taper: 0.7, pressure: 0.4, tex: 'nib' }
    },
    fills: {
      body: function (c) { return { kind: 'wash', color: c || 'a1', body: 0.5, edge: 6, off: [3, 2], tex: 'wash' }; },
      tint: function (c) { return { kind: 'wash', color: c || 'a1', body: 0.38, edge: 5, off: [3, 2], tex: 'wash' }; },
      part: function (c) { return { kind: 'wash', color: c || 'a1', body: 0.72, edge: 4, off: [2, 1], tex: 'wash' }; },
      shade: function (c) { return { kind: 'hatch', color: c || 'ink', gap: 5.5, lw: 1, angle: -45, jit: 0.6, alpha: 0.7 }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 7, lw: 1.1, angle: -45, jit: 0.5 }; }
    },
    shadow: { off: [0, 0], fill: { kind: 'none' } },
    bases: { A: 'a1', T: 'a3', U: 'a3', G: 'a4', C: 'a2' },
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var W = S.W, H = S.H;
      S.rect(40, 40, W - 80, H - 80, { pen: 'guide', w: 2.6, sharp: true, cross: 0, lint: false, seed: 'f1' });
      S.rect(50, 50, W - 100, H - 100, { pen: 'hair', w: 1.1, sharp: true, cross: 0, lint: false, seed: 'f2' });
      S.text('Plate ' + (m.plate || 'I'), 92, 100, { role: 'head', size: 28, color: 'soft' });
      S.text(m.head || 'fable', W - 92, 100, { role: 'head', size: 28, color: 'soft', anchor: 'end' });
      if (m.title) S.text(m.title, W / 2, 158, { role: 'display', size: m.titleSize || 50, anchor: 'middle', color: 'ink' });
      if (m.sub) S.text(m.sub, W / 2, 208, { role: 'caption', size: 30, anchor: 'middle', color: 'ink' });
      /* ornamental rule: two hairlines and a small lozenge */
      var cy = 238, cx = W / 2;
      S.line(cx - 150, cy, cx - 14, cy, { pen: 'hair', lint: false, seed: 'or1' }); S.line(cx + 14, cy, cx + 150, cy, { pen: 'hair', lint: false, seed: 'or2' });
      S.shape([[cx - 8, cy], [cx, cy - 6], [cx + 8, cy], [cx, cy + 6]], { fill: { kind: 'flat', color: 'ink' }, pen: 'hair', smooth: false, lint: false });
    }
  });

  var G = Fable.geo, N = (Fable.nk = {});

  /* "Fig. n." in bold italic, then the caption in italic; lines centred under the figure */
  N.caption = function (S, n, lines, cx, y, o) {
    o = o || {};
    lines = Array.isArray(lines) ? lines : [lines];
    var lh = 38;
    lines.forEach(function (l, i) {
      var runs = i === 0 ? [{ t: 'Fig. ' + n + '.  ', role: 'figlabel' }, { t: l }] : [{ t: l }];
      S.text(runs, cx, y + i * lh, { role: 'caption', size: 30, anchor: o.anchor || 'middle', color: 'ink' });
    });
  };

  /* a direct label with a fine leader that stops short of the ink */
  N.label = function (S, text, at, to, o) {
    o = o || {};
    return Fable.kit.callout(S, text, at, to, { role: o.role || 'label', size: o.size || 30, color: o.color || 'ink', pen: 'hair', head: 'none', bend: o.bend == null ? 0 : o.bend, gap: o.gap == null ? 8 : o.gap, anchor: o.anchor, from: o.from, lh: o.lh });
  };

  /* fine parallel hatching clipped to any closed outline (shade) */
  N.hatch = function (S, pts, o) {
    o = o || {};
    S.fill({ d: G.smooth(pts, true), bb: G.bbox(pts) }, { kind: 'hatch', color: o.color || 'ink', gap: o.gap || 5, lw: o.lw || 1, angle: o.angle == null ? -45 : o.angle, jit: 0.5, alpha: o.alpha || 0.75, blend: 'multiply' }, { seed: o.seed });
  };

  /* a washed sphere: wash body, darker wash crescent lower right, hatched shade, paper highlight, fine nib rim */
  N.sphere = function (S, cx, cy, r, color, o) {
    o = o || {};
    var sd = o.seed || 'sph', C = Fable.color;
    S.circle(cx, cy, r, { fill: { kind: 'wash', color: color, body: 0.42, edge: 7, off: [3, 2], tex: 'wash' }, stroke: false, seed: sd + 'w' });
    /* core shadow: a crescent on the lower right, washed darker */
    var cres = [], i;
    for (i = 0; i <= 24; i++) { var a = -0.35 + Math.PI * 1.1 * i / 24; cres.push([cx + r * 0.97 * Math.cos(a), cy + r * 0.97 * Math.sin(a)]); }
    for (i = 24; i >= 0; i--) { var b = -0.35 + Math.PI * 1.1 * i / 24; cres.push([cx - r * 0.12 + r * 0.8 * Math.cos(b), cy - r * 0.16 + r * 0.8 * Math.sin(b)]); }
    S.fill({ d: G.smooth(cres, true), bb: G.bbox(cres) }, { kind: 'wash', color: o.dark || color, body: 0.45, edge: 3, tex: 'wash' }, { seed: sd + 'c' });
    N.hatch(S, cres, { gap: 5, lw: 0.9, angle: -50, alpha: 0.55, seed: sd + 'h' });
    /* highlight: paper showing through, upper left */
    var hl = G.ellipse(cx - r * 0.36, cy - r * 0.4, r * 0.22, r * 0.15, 18).map(function (p) { var dx = p[0] - (cx - r * 0.36), dy = p[1] - (cy - r * 0.4), t = -0.6; return [cx - r * 0.36 + dx * Math.cos(t) - dy * Math.sin(t), cy - r * 0.4 + dx * Math.sin(t) + dy * Math.cos(t)]; });
    S.shape(hl, { fill: { kind: 'flat', color: '#FBF7EC', alpha: 0.9, blend: 'normal', tex: 'wash' }, stroke: false });
    /* reflected light rim and the nib outline */
    S.stroke(G.arc(cx, cy, r * 0.86, 0.3, 1.6, 20), { pen: 'hair', color: '#FBF7EC', w: 2.2, alpha: 0.8, lint: false });
    S.circle(cx, cy, r, { pen: 'outline', color: 'ink', seed: sd + 'o', lint: false });
    /* cast shadow on the paper: fine hatch ellipse */
    return { cx: cx, cy: cy, r: r };
  };

  /* a ribbon along a polyline: wash body, nib edges; front ribbons get edge hatching and a paper sheen */
  N.ribbon = function (S, P, w, color, o) {
    o = o || {};
    var Nm = G.normals(P), L = [], R = [], sd = o.seed || 'rb';
    P.forEach(function (p, i) {
      var t = i / (P.length - 1), k = o.twist ? 0.5 + 0.5 * Math.pow(Math.sin(Math.PI * t), 0.6) : 1, hw = w / 2 * k;
      L.push([p[0] + Nm[i][0] * hw, p[1] + Nm[i][1] * hw]); R.push([p[0] - Nm[i][0] * hw, p[1] - Nm[i][1] * hw]);
    });
    var poly = L.concat(R.slice().reverse());
    if (o.front) S.fill({ d: G.smooth(poly, true), bb: G.bbox(poly) }, { kind: 'flat', color: 'paper', blend: 'normal' }, { seed: sd + 'p' });
    S.fill({ d: G.smooth(poly, true), bb: G.bbox(poly) }, { kind: 'wash', color: color, body: o.front ? 0.66 : 0.3, edge: o.front ? 6 : 3, off: [2, 1], tex: 'wash' }, { seed: sd + 'w' });
    if (o.front) {
      var edge = R.concat(P.slice().reverse());
      S.fill({ d: G.smooth(edge, true), bb: G.bbox(edge) }, { kind: 'hatch', color: 'ink', gap: 4.2, lw: 0.9, angle: o.hatch == null ? 35 : o.hatch, jit: 0.4, alpha: 0.6, blend: 'multiply' }, { seed: sd + 'h' });
      S.stroke(L.map(function (q, i) { return [(q[0] * 2 + P[i][0]) / 3, (q[1] * 2 + P[i][1]) / 3]; }).slice(1, -1), { pen: 'hair', color: '#FBF7EC', w: 2.4, alpha: 0.85, lint: false, seed: sd + 's' });
    }
    S.stroke(L, { pen: o.front ? 'outline' : 'hair', color: o.front ? 'ink' : 'soft', lint: false, seed: sd + 'l', anchor: false });
    S.stroke(R, { pen: o.front ? 'outline' : 'hair', color: o.front ? 'ink' : 'soft', lint: false, seed: sd + 'r', anchor: false });
  };

  /* a vertical double helix: back ribbons, washed base-pair bars, front ribbons. ys = one y per base. */
  N.vhelix = function (S, cx, ys, seq, A, o) {
    o = o || {};
    var COMP = { A: 'T', T: 'A', G: 'C', C: 'G' }, col = S.theme.bases, n = seq.length;
    var y0 = ys[0] - ys.step * 0.75, y1 = ys[n - 1] + ys.step * 0.75, turns = o.turns || 1.7, ph0 = o.phase == null ? 0.5 : o.phase, w = o.w || 22;
    function ph(y) { return ph0 + 2 * Math.PI * turns * (y - y0) / (y1 - y0); }
    function xa(y) { return cx - A * Math.sin(ph(y)); }
    function xb(y) { return cx + A * Math.sin(ph(y)); }
    function pieces(xf, front, sign) {
      var out = [], cur = null;
      for (var y = y0; y <= y1 + 0.1; y += 3) {
        var f = Math.cos(ph(y)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([xf(y), y]); } else { if (cur) cur.push([xf(y), y]); cur = null; }
      }
      return out.filter(function (p) { return p.length > 3; });
    }
    pieces(xa, false, 1).concat(pieces(xb, false, -1)).forEach(function (p, i) { N.ribbon(S, p, w * 0.8, 'dna', { seed: 'hb' + i, twist: true }); });
    var bars = [];
    for (var i = 0; i < n; i++) {
      var y = ys[i], a = xa(y), b = xb(y), lft = Math.min(a, b), rgt = Math.max(a, b);
      if (rgt - lft < 30) { bars.push(null); continue; }
      var L = a < b ? seq[i] : COMP[seq[i]], R = a < b ? COMP[seq[i]] : seq[i], h = o.barH || 16, mid = (lft + rgt) / 2;
      S.rect(lft + 6, y - h / 2, mid - lft - 8, h, { r: h / 2, fill: 'part', fillColor: col[L], pen: 'hair', color: 'ink', seed: 'bl' + i, lint: false });
      S.rect(mid + 2, y - h / 2, rgt - mid - 8, h, { r: h / 2, fill: 'part', fillColor: col[R], pen: 'hair', color: 'ink', seed: 'br' + i, lint: false });
      bars.push([lft, rgt, y]);
    }
    pieces(xa, true, 1).concat(pieces(xb, true, -1)).forEach(function (p, i) { N.ribbon(S, p, w, 'dna', { front: true, twist: true, seed: 'hf' + i, hatch: i % 2 ? 35 : -35 }); });
    return { xa: xa, xb: xb, bars: bars, ph: ph };
  };

  /* a small plain point: paper disc, nib rim */
  N.point = function (S, x, y, r, o) {
    o = o || {};
    S.circle(x, y, r, { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, pen: 'outline', color: o.color || 'ink', w: o.w || 2.4, seed: o.seed, lint: false });
  };
})();
