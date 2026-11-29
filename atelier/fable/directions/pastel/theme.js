/* D · OIL PASTEL — chunky oil-pastel strokes on a painted sky (after the kite-city reference).
   Paper is a sky of long diagonal peach / pink / aqua streaks. Every shape is built from two layers of
   directional wax strokes plus cream highlight strokes. Shadows are indigo hatch, never blur. All text is indigo. */
(function () {
  var INK = {
    ink: '#26306F', soft: '#3D4584', faint: '#9C93BC', paper: '#F6E3CF', cream: '#FFF4E2', math: '#26306F',
    a1: '#EE5E7E', a1u: '#F6A2B4',   /* coral pink: the poor line / mat          */
    a2: '#2FA39A', a2u: '#A9DCD3',   /* aqua-teal: the best line / moon          */
    a3: '#F4A261', a3u: '#F9CC9C',   /* peach: sofa / sum                        */
    a4: '#6C4BB8', a4u: '#B9A6E8',   /* violet: the curve / growth               */
    inku: '#7A80BE'
  };
  function under(c, S) { var k = Object.keys(INK).filter(function (q) { return INK[q] === S.col(c); })[0]; return INK[(k || c) + 'u'] || Fable.color.mix(S.col(c), INK.paper, 0.45); }

  Fable.theme({
    id: 'pastel', name: 'Oil Pastel', kind: 'light',
    paper: {
      color: '#F6E3CF', tooth: { freq: 0.42, depth: 0.32 },
      blotch: [
        { color: '#F7B58C', alpha: 0.42, freq: 0.0013, oct: 5, gain: 3.2, bias: -1.25, seed: 3, stretch: [1, 7], rotate: -22 },
        { color: '#F28FA6', alpha: 0.28, freq: 0.0012, oct: 5, gain: 3.2, bias: -1.55, seed: 17, stretch: [1, 7], rotate: -22 },
        { color: '#A9DCD3', alpha: 0.36, freq: 0.0014, oct: 5, gain: 3.2, bias: -1.6, seed: 29, stretch: [1, 7], rotate: -22 }
      ]
    },
    ink: INK,
    fonts: {
      display: { family: "'Bricolage Grotesque'", weight: 800, tracking: -0.01, size: 74 },
      label: { family: "'Bricolage Grotesque'", weight: 800, size: 32 },
      body: { family: "'Shantell Sans'", weight: 600, size: 32 },
      num: { family: "'Bricolage Grotesque'", weight: 800, tracking: -0.02, size: 150 },
      mono: { family: "'Bricolage Grotesque'", weight: 800, size: 30 },
      hand: { family: "'Shantell Sans'", weight: 600, size: 32 },
      math: { size: 46, bold: true }
    },
    blend: null,
    tex: {
      /* long wax grain: noise stretched along x so holes read as streaks, not dots */
      pastel: { freq: 0.2, oct: 3, disp: 2.6, gain: 2.3, bias: 1.95, stretch: [0.35, 1.8] },
      wax: { freq: 0.16, oct: 3, disp: 2.4, gain: 1.45, bias: 1.68, stretch: [0.5, 1.5] },
      oil: { freq: 0.16, oct: 2, disp: 2.2, gain: 1.6, bias: 1.75, stretch: [0.35, 1.8] },
      oilFine: { freq: 0.32, oct: 2, disp: 1.4, gain: 1.6, bias: 1.75, stretch: [0.4, 2.0] }
    },
    pens: {
      outline: { w: 9, amp: 2.2, freq: 0.9, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.35, over: 16 },
      data: { w: 12, amp: 1.5, freq: 0.6, tex: 'wax', ribbon: true, pressure: 0.45, taper: 0.3 },
      guide: { w: 5, amp: 1.3, freq: 0.8, tex: 'wax', ribbon: true, pressure: 0.4, taper: 0.4 },
      hair: { w: 3, amp: 0.8, tex: 'wax' },
      hand: { w: 5.5, amp: 2, freq: 1.1, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.7 },
      accent: { w: 18, amp: 2, freq: 0.7, tex: 'wax', ribbon: true, pressure: 0.5, taper: 0.5 }
    },
    fills: {
      /* two-colour wax: light underlay + strokes of the full colour + a few cream highlight strokes */
      body: function (c, S) {
        c = c || 'a1';
        return [
          { kind: 'flat', color: under(c, S), tex: 'oil' },
          { kind: 'crayon', color: c, gap: 13, lw: 10, angle: -24, under: 0, tex: 'pastel' },
          { kind: 'hatch', color: 'cream', gap: 38, lw: 5, angle: -30, jit: 3, vary: true, alpha: 0.7, tex: 'pastel' }
        ];
      },
      part: function (c, S) {
        c = c || 'a1';
        return [{ kind: 'flat', color: under(c, S), tex: 'oil' }, { kind: 'crayon', color: c, gap: 12, lw: 9, angle: -24, under: 0, tex: 'pastel' }];
      },
      tint: function (c, S) {
        c = c || 'a1';
        return [{ kind: 'flat', color: under(c, S), alpha: 0.9, tex: 'oil' }, { kind: 'crayon', color: c, gap: 14, lw: 8, angle: -24, under: 0, tex: 'pastel' }];
      },
      crayon: function (c) { return { kind: 'crayon', color: c || 'a1', gap: 9, lw: 13, angle: -24, under: 0.35, tex: 'pastel' }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 13, lw: 5, angle: -24, jit: 2, tex: 'pastel' }; }
    },
    shadow: { off: [10, 12], fill: { kind: 'hatch', color: 'ink', gap: 9, lw: 3.4, angle: -24, jit: 1.5, alpha: 0.5, tex: 'pastel' } },
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'a4' },
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var K = Fable.pk;
      K.streaks(S, m.streaks || {});
      (m.sky || []).forEach(function (c, i) { K.sky(S, c[0], c[1], c[2], c[3], c[4], { seed: 'sk' + i, alpha: c[5] }); });
      (m.clouds || []).forEach(function (c, i) { K.cloud(S, c[0], c[1], c[2], c[3], { seed: 'cl' + i, n: c[4] }); });
      if (m.title) {
        if (m.swipe) {
          var i0 = m.title.indexOf(m.swipe), sx0 = 100 + S.measure(m.title.slice(0, i0), { role: 'display', size: m.titleSize || 74 }).w, sx1 = sx0 + S.measure(m.swipe, { role: 'display', size: m.titleSize || 74 }).w;
          S.stroke([[sx0 - 6, 130], [sx1 + 8, 125]], { pen: 'accent', color: m.swipeColor || 'a3', w: 26, lint: false, seed: 'sw' });
        }
        S.text(m.title, 100, 132, { role: 'display', size: m.titleSize || 74, color: 'ink' });
      }
      if (m.sub) S.text(m.sub, 102, 196, { role: 'hand', size: 32, color: 'ink' });
      S.text((m.foot || 'fable') + '  ·  oil pastel  ·  0' + (m.n || 1), S.W / 2, S.H - 26, { role: 'hand', size: 28, color: 'soft', anchor: 'middle', lint: false });
    }
  });

  /* ---------------- direction kit ---------------- */
  var G = Fable.geo, K = (Fable.pk = {});

  /* a cumulus mass of wax strokes: cream-peach body, cream crowns on each bump, pink belly. No outline. */
  K.cloud = function (S, x, y, w, h, o) {
    o = o || {};
    var rnd = Fable.rng(Fable.hash(o.seed || 'c')), n = o.n || 4, base = y + h, bumps = [], pts = [];
    for (var i = 0; i < n; i++) {
      var t = n === 1 ? 0.5 : i / (n - 1), env = Math.sin(Math.PI * (0.1 + 0.8 * t)), r = Math.min(h * (0.26 + 0.24 * env) * (0.85 + rnd() * 0.3), w / n * 0.9);
      var bx = x + w * (0.16 + 0.68 * t) + (rnd() - 0.5) * w * 0.04, by = base - r * 0.75 - h * 0.12 * env;
      bumps.push([bx, by, r]);
    }
    pts.push([x + w * 0.02, base]);
    bumps.forEach(function (b, i) {
      var a0 = i === 0 ? Math.PI * 0.9 : Math.PI * 1.08, a1 = i === n - 1 ? Math.PI * 2.1 : Math.PI * 1.92;
      for (var k = 0; k <= 10; k++) { var a = a0 + (a1 - a0) * k / 10; pts.push([b[0] + b[2] * Math.cos(a), b[1] + b[2] * Math.sin(a)]); }
    });
    pts.push([x + w * 0.98, base]);
    var d = G.smooth(G.resample(pts, 10, true), true), bb = G.bbox(pts), sd = o.seed || 'c';
    var bx0 = bumps[0][0], bx1 = bumps[n - 1][0], byMid = bumps.reduce(function (a, b) { return a + b[1]; }, 0) / n;
    S.fill({ d: d, bb: bb }, { kind: 'flat', color: '#FBDCC2', alpha: 0.8, tex: 'oil', blend: null }, { seed: sd + 'u' });
    /* the body is built from short directional wax strokes, lit from the upper left */
    var ang = -22 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), groups = { cream: [], light: [], peach: [], pink: [] }, step = o.step || 15;
    for (var yy = bb.y; yy <= base; yy += step * 0.62) for (var xx = bb.x; xx <= bb.x + bb.w; xx += step * 1.6) {
      var px = xx + (rnd() - 0.5) * step, py = yy + (rnd() - 0.5) * step * 0.5, best = null, bd = 9;
      bumps.forEach(function (b) { var q = Math.hypot(px - b[0], py - b[1]) / b[2]; if (q < bd) { bd = q; best = b; } });
      var inRect = px > bx0 && px < bx1 && py > byMid && py < base - 4;
      if (bd > 0.98 && !inRect) continue;
      var lit = bd <= 1 ? ((px - best[0]) * -0.6 + (py - best[1]) * -0.8) / best[2] : -0.5, low = (py - (base - h * 0.17)) / (h * 0.17);
      var key = low > 0.3 + rnd() * 0.5 ? 'pink' : lit > 0.3 + rnd() * 0.3 ? 'cream' : lit > -0.25 + rnd() * 0.3 ? 'light' : 'peach';
      groups[key].push([px, py]);
    }
    var cols = { peach: '#F5A97E', light: '#F9C9A4', cream: '#FFF4E2', pink: '#F192A8' };
    ['peach', 'light', 'pink', 'cream'].forEach(function (k) {
      groups[k].forEach(function (p, i) {
        var L = 26 + rnd() * 34, wv = 8 + rnd() * 6;
        S.stroke([[p[0] - ca * L / 2, p[1] - sa * L / 2], [p[0] + ca * L / 2, p[1] + sa * L / 2]], { pen: { w: wv, amp: 1.2, freq: 1, ribbon: true, pressure: 0.5, taper: 0.75, taperLen: 14, tex: 'pastel' }, color: cols[k], alpha: k === 'pink' ? 0.6 : 0.92, lint: false, seed: sd + k + i });
      });
    });
    return bb;
  };

  /* a patch of loose sky strokes (directional wax marks) inside an organic blob */
  K.sky = function (S, x, y, w, h, color, o) {
    o = o || {};
    var rnd = Fable.rng(Fable.hash(o.seed || 'sk')), pts = [];
    for (var i = 0; i < 16; i++) { var a = 2 * Math.PI * i / 16, k = 0.75 + rnd() * 0.3; pts.push([x + w / 2 + w / 2 * k * Math.cos(a), y + h / 2 + h / 2 * k * Math.sin(a)]); }
    S.fill({ d: G.smooth(pts, true), bb: G.bbox(pts) }, { kind: 'crayon', color: color, gap: o.gap || 15, lw: o.lw || 9, angle: -22, under: 0, alpha: o.alpha || 0.45, tex: 'pastel', blend: null }, { seed: (o.seed || 'sk') + 'f' });
  };

  /* loose sky streaks: long diagonal wax strokes across the paper, faint enough to keep text calm */
  K.streaks = function (S, o) {
    var rnd = Fable.rng(Fable.hash('st' + (o.seed || S.seed))), n = o.n || 46, cols = ['#F7B58C', '#F28FA6', '#A9DCD3', '#FFF4E2', '#F7B58C', '#A9DCD3'];
    var ang = -22 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    for (var i = 0; i < n; i++) {
      var cx = -100 + rnd() * 2120, cy = -40 + rnd() * 1160, L = 160 + rnd() * 380, w = 16 + rnd() * 30;
      var c = cols[Math.floor(rnd() * cols.length)], bend = (rnd() - 0.5) * 24;
      var p0 = [cx - ca * L / 2, cy - sa * L / 2], p1 = [cx + ca * L / 2, cy + sa * L / 2], pm = [cx - sa * bend, cy + ca * bend];
      S.stroke([p0, pm, p1], { pen: { w: w, amp: 3, freq: 0.5, ribbon: true, pressure: 0.6, taper: 0.8, taperLen: 90, tex: 'pastel' }, color: c, alpha: o.alpha || 0.4, lint: false, seed: 'stk' + i });
    }
  };

  /* a few cream highlight strokes in the upper-left of a box (for blocks and beads) */
  K.shine = function (S, b, o) {
    o = o || {};
    var rnd = Fable.rng(Fable.hash(o.seed || 'sh')), n = o.n || 3;
    for (var i = 0; i < n; i++) {
      var cx = b.x + b.w * (0.3 + rnd() * 0.12) + i * b.w * 0.06, cy = b.y + b.h * (0.22 + i * 0.1), L = Math.min(b.w, b.h) * (0.28 - i * 0.05);
      S.stroke([[cx - L / 2, cy + L * 0.22], [cx + L / 2, cy - L * 0.22]], { pen: 'accent', color: 'cream', w: o.w || Math.max(6, Math.min(b.w, b.h) * 0.07), alpha: 0.9, lint: false, seed: (o.seed || 'sh') + i });
    }
  };

  /* a pastel sphere: peach underlay, cream wax lit from the upper left, pink in the lower right, indigo rim */
  K.sphere = function (S, cx, cy, r, o) {
    o = o || {};
    var rnd = Fable.rng(Fable.hash(o.seed || 'sp')), sd = o.seed || 'sp', pts = G.ellipse(cx, cy, r, r, 40);
    S.shape(pts, { fill: { kind: 'flat', color: o.base || '#F9CFA8', tex: 'oil' }, stroke: false, shadow: true, seed: sd + 'u' });
    var ang = -24 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), groups = { cream: [], peach: [], pink: [] };
    for (var y = cy - r; y <= cy + r; y += 9) for (var x = cx - r; x <= cx + r; x += 26) {
      var px = x + (rnd() - 0.5) * 12, py = y + (rnd() - 0.5) * 5, q = Math.hypot(px - cx, py - cy) / r;
      if (q > 0.9) continue;
      var lit = ((px - cx) * -0.62 + (py - cy) * -0.78) / r + (rnd() - 0.5) * 0.3;
      groups[lit > 0.25 ? 'cream' : lit > -0.35 ? 'peach' : 'pink'].push([px, py]);
    }
    var cols = { cream: '#FFF4E2', peach: o.mid || '#F7B58C', pink: o.dark || '#EE7F97' };
    ['peach', 'pink', 'cream'].forEach(function (k) {
      groups[k].forEach(function (p, i) {
        var L = 18 + rnd() * 18;
        S.stroke([[p[0] - ca * L / 2, p[1] - sa * L / 2], [p[0] + ca * L / 2, p[1] + sa * L / 2]], { pen: { w: 7 + rnd() * 4, amp: 0.8, ribbon: true, pressure: 0.5, taper: 0.7, taperLen: 10, tex: 'pastel' }, color: cols[k], alpha: k === 'cream' ? 0.95 : 0.8, lint: false, seed: sd + k + i });
      });
    });
    S.circle(cx, cy, r, { pen: 'outline', color: 'ink', seed: sd + 'o', lint: false });
  };

  /* a painterly double helix: violet back strand, chunky base-pair blocks, violet front strand with a cream sheen */
  K.helix = function (S, xs, seq, cy, A, o) {
    o = o || {};
    var COMP = { A: 'T', T: 'A', G: 'C', C: 'G' }, col = S.theme.bases, n = seq.length;
    var x0 = xs[0] - xs.step * 0.8, x1 = xs[n - 1] + xs.step * 0.8, turns = o.turns || n / 7.2, ph0 = o.phase == null ? 1.1 : o.phase;
    function ph(x) { return ph0 + 2 * Math.PI * turns * (x - x0) / (x1 - x0); }
    function ya(x) { return cy - A * Math.sin(ph(x)); }
    function yb(x) { return cy + A * Math.sin(ph(x)); }
    function pieces(yf, front, sign) {
      var out = [], cur = null;
      for (var x = x0; x <= x1 + 0.1; x += 4) {
        var f = Math.cos(ph(x)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 2; });
    }
    var fw = o.frontW || 24, bw = o.backW || 16;
    pieces(ya, false, 1).concat(pieces(yb, false, -1)).forEach(function (p, i) {
      S.stroke(p, { pen: 'data', color: '#B9A6E8', w: bw, lint: false, seed: 'hb' + i, anchor: false });
    });
    var rw = o.rung || 26;
    for (var i = 0; i < n; i++) {
      var x = xs[i], a = ya(x), b = yb(x), top = Math.min(a, b), bot = Math.max(a, b), len = bot - top;
      if (len < rw * 1.6) continue;
      var up = a < b ? seq[i] : COMP[seq[i]], lo = a < b ? COMP[seq[i]] : seq[i], half = (len - 8) / 2 - 4;
      S.rect(x - rw / 2, top + 4, rw, half, { r: rw / 2, fill: 'part', fillColor: col[up], pen: 'guide', color: 'ink', seed: 'ru' + i, lint: false });
      S.rect(x - rw / 2, cy + 4, rw, half, { r: rw / 2, fill: 'part', fillColor: col[lo], pen: 'guide', color: 'ink', seed: 'rl' + i, lint: false });
    }
    pieces(ya, true, 1).concat(pieces(yb, true, -1)).forEach(function (p, i) {
      S.stroke(p, { pen: 'data', color: '#6C4BB8', w: fw, lint: false, seed: 'hf' + i, anchor: false });
      S.stroke(p.map(function (q) { return [q[0], q[1] - fw * 0.22]; }).slice(2, -2), { pen: 'hand', color: '#FFF4E2', w: 5, alpha: 0.85, lint: false, seed: 'hs' + i, anchor: false });
    });
    return { top: cy - A, bottom: cy + A };
  };

  /* chunky data point */
  K.point = function (S, x, y, r, color, o) {
    o = o || {};
    S.circle(x, y, r, { fill: { kind: 'flat', color: o.fill || 'cream', blend: 'normal', tex: 'oil' }, pen: 'outline', color: color || 'ink', w: o.w || 7, seed: o.seed, lint: false });
  };
})();
