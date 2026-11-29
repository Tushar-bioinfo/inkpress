/* Fable bio — biology parts that look like the thing they are. Built only from kernel pens and fills. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, B = (F.bio = {});
  var COMP = { A: 'T', T: 'A', G: 'C', C: 'G', U: 'A' };

  /* theme may set theme.bases = {A,T,U,G,C} colour roles */
  B.colors = function (S) { return S.theme.bases || { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'ink' }; };

  /* x positions for n bases, with a wider gap after every `group` bases (reading frame) */
  B.slots = function (x0, x1, n, group, gapK) {
    group = group || 0; gapK = gapK == null ? 0.9 : gapK;
    var gaps = group ? Math.ceil(n / group) - 1 : 0, s = (x1 - x0) / ((n - 1) + gaps * gapK), xs = [], x = x0;
    for (var i = 0; i < n; i++) { xs.push(x); x += s + (group && (i + 1) % group === 0 ? s * gapK : 0); }
    xs.step = s;
    return xs;
  };
  function part(S, x, y, w, h, color, o) {
    o = o || {};
    S.rect(x, y, w, h, { fill: o.fill || 'part', fillColor: color, pen: o.pen || 'guide', color: o.rim || 'ink', w: o.w, r: Math.min(w, h) / 2, lint: false, seed: o.seed });
  }

  /* B.helix(S, box, {seq, xs, turns, phase, rung, colors}) — double helix, side view.
     Back strand drawn lighter, rungs are base pairs split in two colours, front strand on top. */
  B.helix = function (S, box, o) {
    o = o || {};
    var seq = o.seq, n = seq.length, col = o.colors || B.colors(S), xs = o.xs || B.slots(box.x, box.r, n);
    var x0 = xs[0] - xs.step * 0.7, x1 = xs[n - 1] + xs.step * 0.7, cy = box.cy, A = box.h / 2 - 8;
    var turns = o.turns || n / 7.2, ph0 = o.phase == null ? 1.1 : o.phase;
    function ph(x) { return ph0 + 2 * Math.PI * turns * (x - x0) / (x1 - x0); }
    function ya(x) { return cy - A * Math.sin(ph(x)); }
    function yb(x) { return cy + A * Math.sin(ph(x)); }
    function pieces(yf, wantFront, sign) {
      var out = [], cur = null;
      for (var x = x0; x <= x1 + 0.1; x += 4) {
        var front = Math.cos(ph(x)) * sign > 0;
        if (front === wantFront) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 2; });
    }
    var bw = o.backW || 6, fw = o.frontW || 9;
    pieces(ya, false, 1).concat(pieces(yb, false, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', color: o.backColor || 'soft', w: bw, lint: false, seed: 'hb' + i, anchor: false }); });
    var rw = o.rung || Math.min(18, xs.step * 0.36);
    for (var i = 0; i < n; i++) {
      var x = xs[i], a = ya(x), b = yb(x), top = Math.min(a, b), bot = Math.max(a, b), len = bot - top;
      if (len < rw * 2.6) continue;
      var upper = a < b ? seq[i] : COMP[seq[i]], lower = a < b ? COMP[seq[i]] : seq[i], gap = 5, half = (len - gap) / 2 - bw / 2;
      part(S, x - rw / 2, top + bw / 2, rw, half, col[upper], { seed: 'ru' + i });
      part(S, x - rw / 2, cy + gap / 2, rw, half, col[lower], { seed: 'rl' + i });
    }
    pieces(ya, true, 1).concat(pieces(yb, true, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', color: o.color || 'ink', w: fw, lint: false, seed: 'hf' + i, anchor: false }); });
    return { xs: xs, top: cy - A, bottom: cy + A };
  };

  /* B.strand(S, box, {seq, xs, colors, tooth}) — single strand: a backbone along the top with one coloured tooth per base */
  B.strand = function (S, box, o) {
    o = o || {};
    var seq = o.seq, n = seq.length, col = o.colors || B.colors(S), xs = o.xs || B.slots(box.x, box.r, n);
    var x0 = xs[0] - xs.step * 0.7, x1 = xs[n - 1] + xs.step * 0.7, yT = box.y + 8, amp = o.wave == null ? 5 : o.wave, bw = o.backW || 9;
    function yy(x) { return yT + amp * Math.sin((x - x0) / (x1 - x0) * Math.PI * 3); }
    var rw = o.rung || Math.min(18, xs.step * 0.36), tl = o.tooth || box.h - 16;
    for (var i = 0; i < n; i++) part(S, xs[i] - rw / 2, yy(xs[i]) + bw / 2 - 1, rw, tl, col[seq[i]], { seed: 'st' + i });
    S.stroke(G.fn(yy, x0, x1, 60), { pen: 'data', color: o.color || 'ink', w: bw, lint: false, seed: 'sb', anchor: false });
    return { xs: xs, toothEnd: yT + bw / 2 + tl + amp, x0: x0, x1: x1 };
  };

  /* B.letters(S, seq, xs, y, {role,size,color,colors}) — one letter per base, centred on its slot */
  B.letters = function (S, seq, xs, y, o) {
    o = o || {};
    for (var i = 0; i < seq.length; i++) S.text(seq[i], xs[i], y, { role: o.role || 'mono', size: o.size || 34, anchor: 'middle', baseline: 'middle', color: o.colors ? o.colors[seq[i]] : (o.color || 'ink'), caps: false });
  };

  /* B.bead(S, cx, cy, r, name, color, {...}) — one amino acid */
  B.bead = function (S, cx, cy, r, name, color, o) {
    o = o || {};
    S.circle(cx, cy, r, { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, stroke: false, seed: 'bk' + name });
    S.circle(cx, cy, r, { fill: o.fill || 'body', fillColor: color, pen: 'outline', color: o.rim || 'ink', seed: 'bd' + name, lint: false });
    if (name) {
      var C = F.color, fillHex = S.col(color), tc = o.textColor || (C.contrast(S.col('ink'), fillHex) >= 4.5 ? 'ink' : 'paper');
      S.text(name, cx, cy, { role: o.role || 'label', size: o.size || r * 0.62, anchor: 'middle', baseline: 'middle', color: tc, on: fillHex, caps: false, lint: o.lint });
    }
  };
  /* B.bond(S, a, b, {r}) — peptide bond between two beads, edge to edge (r = bead radius) */
  B.bond = function (S, a, b, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, r = (o.r || 0) + 2;
    S.line(a[0] + dx / L * r, a[1] + dy / L * r, b[0] - dx / L * r, b[1] - dy / L * r, { pen: 'data', color: o.color || 'ink', w: o.w || 8, lint: false });
  };
})();
