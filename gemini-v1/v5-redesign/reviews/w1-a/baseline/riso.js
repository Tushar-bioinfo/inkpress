// Inkpress V4 riso core (locked style, gemini-v1/v4-pilot/HANDOFF-v4-style.md), shared by the engine and pages.
// Merges the V4 pilot pens (gemini-v1/v4-pilot/riso-pens.js) with the Set 10 dark-aware fixes
// (gemini-v1/v4-sets/set10-night-dark/set10-night-kit.js). Every dark branch keys on pal.dark; light palettes
// fall straight through to the pilot rules. Seeded (mulberry32) everywhere, no Math.random, no SVG filters.
// Loads right after engine/tokens.js. Exposes Ink.riso and window.RisoPens (the same object).
//   draw(fam, variant, pts, o)                      soft 4B pencil and the other pilot pens -> SVG string
//   plateShadow(dIn, dOut, b, seed, pal, cutW)      the one 12 px down-right plate shadow -> { def, body }
//   plotFill(x, y, w, h, pal, defs, o)              Soft Pastel stock -> '<g data-riso="stock">...'
//   plotGround(x, y, w, h, pal, o)                  shadow + stock + edges for one plot box -> { defs, stock, plate, edges }
//   crayon / cell / pip / dotPatch / heroTxt        dark-aware fills, small bodies and the dual-plate hero
//   pencilizeHandText(svg, pal, o)                  Shantell Sans 600 text -> cached graphite image
//   paintPastelBg(ctx, pal, opts)                   paper + tooth + oil-pastel sky + cream calm band behind opts.figs
//   spreadTicks(items, minGap, lo, hi) / placeLabel(o)   tick spreading and label avoidance
// Node VM (no document / canvas): canvas-only parts fall back to flat stock and skip the pastel and pencil passes.
(function (global) {
  'use strict';
  const Ink = (global.Ink = global.Ink || {});

  // Fixed riso stock colours (not palette inks): night plate shadow / deep stock, and the light cream highlight.
  const DEEP = '#070512';
  const CREAM = '#FBF7EE';
  const TAU = Math.PI * 2;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function f(v) { return Math.round(v * 10) / 10; }
  function hex2rgb(h) { const n = parseInt(String(h).slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixHex(a, b, t) {
    const A = hex2rgb(a), B = hex2rgb(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  function smooth(e0, e1, x) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h || 1;
  }
  function noiseFn(seed) {
    const R = rng(seed), p = [R() * 6.28, R() * 6.28, R() * 6.28];
    return function (s, wl) {
      wl = wl || 90;
      return 0.6 * Math.sin(s / wl * 6.28 + p[0]) + 0.3 * Math.sin(s / (wl * 0.41) * 6.28 + p[1]) + 0.1 * Math.sin(s / (wl * 0.14) * 6.28 + p[2]);
    };
  }
  function resample(pts, step, closed) {
    const out = [], n = pts.length, segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(L / step));
      for (let j = 0; j < k; j++) out.push([p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k]);
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  }
  function arcLen(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; }
  function normals(pts) {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
      return [-ty / L, tx / L];
    });
  }
  function displace(pts, amp, seed) {
    if (!amp) return pts.slice();
    const N = noiseFn(seed), s = arcLen(pts), nm = normals(pts);
    return pts.map((p, i) => { const d = amp * N(s[i]); return [p[0] + nm[i][0] * d, p[1] + nm[i][1] * d]; });
  }
  function pathD(pts, closed) { return 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + (closed ? 'Z' : ''); }
  function openLoop(pts, overlapPx, startFrac) {
    const n = pts.length, k0 = Math.floor((startFrac || 0) * n) % n, out = [];
    for (let i = 0; i < n; i++) out.push(pts[(k0 + i) % n]);
    const s = arcLen(out), step = s[s.length - 1] / n || 3, extra = Math.round(overlapPx / step);
    for (let j = 0; j < extra; j++) out.push(pts[(k0 + j) % n]);
    return out;
  }
  function extendEnds(pts, d) {
    if (pts.length < 2 || !d) return pts;
    const a = pts[0], b = pts[1], y = pts[pts.length - 1], z = pts[pts.length - 2];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lz = Math.hypot(y[0] - z[0], y[1] - z[1]) || 1;
    return [[a[0] + (a[0] - b[0]) / la * d, a[1] + (a[1] - b[1]) / la * d]].concat(pts, [[y[0] + (y[0] - z[0]) / lz * d, y[1] + (y[1] - z[1]) / lz * d]]);
  }
  function ribbon(pts, hwFn) {
    const nm = normals(pts), s = arcLen(pts), L = s[s.length - 1] || 1, left = [], right = [];
    pts.forEach((p, i) => {
      const hw = hwFn(s[i] / L, s[i], i);
      left.push([p[0] + nm[i][0] * hw[0], p[1] + nm[i][1] * hw[0]]);
      right.push([p[0] - nm[i][0] * hw[1], p[1] - nm[i][1] * hw[1]]);
    });
    return pathD(left.concat(right.reverse()), true);
  }
  function dashSeq(R, L, dLo, dHi, gLo, gHi) {
    const seq = []; let s = 0;
    while (s < L + 40) { const d = dLo + R() * (dHi - dLo), g = gLo + R() * (gHi - gLo); seq.push(f(d), f(g)); s += d + g; }
    return seq.join(' ');
  }
  function strands(p, o, R, s, color) {
    const nm = normals(p), L = arcLen(p).pop(), sw = Math.max(0.8, 2 * s.hw / s.n * (s.sw || 0.7) * 1.6);
    let out = '';
    for (let j = 0; j < s.n; j++) {
      const u = s.n === 1 ? 0 : -1 + 2 * (j + 0.5) / s.n, off = u * s.hw + (R() - 0.5) * 0.5, e = Math.abs(u);
      const q = displace(p.map((v, i) => [v[0] + nm[i][0] * off, v[1] + nm[i][1] * off]), s.amp, o.seed + 100 + j);
      const g = 1 + ((s.edge || 1) - 1) * e;
      const op = s.op * (o.op == null ? 1 : o.op) * (1 - 0.45 * e) * (0.85 + 0.15 * R());
      out += '<path d="' + pathD(q, false) + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(sw * (1 - 0.25 * e))
        + '" stroke-dasharray="' + dashSeq(R, L, s.dash[0] / g, s.dash[1] / g, s.gap[0] * g, s.gap[1] * g) + '" stroke-dashoffset="' + f(R() * 30) + '"/>';
    }
    return '<g fill="none" stroke="' + (color || o.c) + '" stroke-linecap="round" stroke-linejoin="round">' + out + '</g>';
  }

  // ---------- pen families and variants (pilot, unchanged) ----------
  const VARIANTS = {
    sketch: {
      base: { name: 'SKETCH · AS SHOWN', passes: [[1, 1], [-1, 0.75]], shift: 0.8, body: 1.3, n: 4, hw: 0.4, sw: 0.9, dash: [10, 60], gap: [0.6, 2.2], edge: 1.4, over: 9, loop: [6, 16] },
      hb: { name: 'FINE HB', passes: [[1, 0.95], [-1, 0.55]], shift: 0.45, body: 1.0, n: 3, hw: 0.3, sw: 0.85, dash: [14, 70], gap: [0.5, 1.8], edge: 1.3, over: 6, loop: [4, 10] },
      loose: { name: 'LOOSE SKETCH', passes: [[1, 1], [-1, 0.7], [0.4, 0.45]], shift: 1.5, body: 1.9, n: 3, hw: 0.34, sw: 0.9, dash: [12, 60], gap: [0.6, 2.4], edge: 1.4, over: 15, loop: [14, 30] },
      soft: { name: 'SOFT 4B', passes: [[1, 1], [-1, 0.85]], shift: 0.6, body: 1.2, n: 6, hw: 0.55, sw: 1.0, dash: [3, 24], gap: [0.7, 2.6], edge: 2.2, over: 7, loop: [5, 12] },
    },
    brush: {
      base: { name: 'BRUSH · AS SHOWN', hw: 0.62, min: 0.22, tIn: 0.12, tOut: 0.2, press: 0.16, pwl: 140, over: 7, loop: 8 },
      fine: { name: 'FINE LINER', hw: 0.44, min: 0.4, tIn: 0.05, tOut: 0.08, press: 0.08, pwl: 200, over: 3, loop: 4 },
      bold: { name: 'INK BRUSH', hw: 0.9, min: 0.12, tIn: 0.2, tOut: 0.3, press: 0.3, pwl: 90, over: 10, loop: 14, nib: 0.6 },
      dry: { name: 'DRY BRUSH', hw: 0.72, min: 0.2, tIn: 0.1, tOut: 0.25, press: 0.25, pwl: 120, over: 8, loop: 10, dry: true },
    },
    felt: { base: { name: 'FELT' } },
    colour: { base: { name: 'COLOURED PENCIL' } },
    crayon: { base: { name: 'WAX CRAYON' } },
  };
  const FAMS = {
    felt(pts, o) {
      let p = resample(pts, 4, o.closed);
      p = displace(p, o.exact ? 0 : 1.4, o.seed);
      if (o.closed) p = openLoop(p, 6, 0.1);
      return '<path d="' + pathD(p, false) + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + (o.op == null ? 1 : o.op) + '" stroke-width="' + f(o.w) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    },
    sketch(pts, o, v) {
      const R = rng(o.seed + 7), p0 = resample(pts, 3, o.closed);
      let out = '';
      v.passes.forEach((ps, k) => {
        let p = displace(p0, o.exact ? 0.3 : v.body, o.seed + k * 13);
        if (o.closed) p = openLoop(p, v.loop[0] + R() * (v.loop[1] - v.loop[0]), k ? 0.45 + R() * 0.3 : R() * 0.3);
        else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? Math.min(4, v.over * 0.35) : v.over));
        const nm = normals(p), sh = ps[0] * (o.exact ? v.shift * 0.45 : v.shift);
        p = p.map((q, i) => [q[0] + nm[i][0] * sh, q[1] + nm[i][1] * sh]);
        out += strands(p, o, R, { n: v.n, hw: o.w * v.hw, sw: v.sw, op: ps[1], dash: v.dash, gap: v.gap, amp: 0.35, edge: v.edge });
      });
      return out;
    },
    colour(pts, o) {
      const R = rng(o.seed + 3);
      let p = resample(pts, 3, o.closed);
      p = displace(p, o.exact ? 0 : 1.1, o.seed);
      if (o.closed) p = openLoop(p, 10, R()); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 2 : 5));
      return strands(p, o, R, { n: 5, hw: o.w * 0.52, sw: 0.95, op: 1, dash: [4, 26], gap: [0.6, 2.2], amp: 0.45, edge: 1.8 });
    },
    crayon(pts, o) {
      const R = rng(o.seed + 5);
      let p = resample(pts, 2.5, o.closed);
      p = displace(p, o.exact ? 0 : 1.2, o.seed);
      if (o.closed) p = openLoop(p, 8, R()); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 1 : 3));
      const core = '<path d="' + pathD(p, false) + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + f(0.7 * (o.op == null ? 1 : o.op) * 100) / 100
        + '" stroke-width="' + f(o.w * 0.55) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      return core + strands(p, o, R, { n: 7, hw: o.w * 0.64, sw: 0.85, op: 0.95, dash: [2, 14], gap: [0.8, 3.6], amp: 0.6, edge: 2.4 });
    },
    brush(pts, o, v) {
      const N = noiseFn(o.seed + 11), R = rng(o.seed + 19);
      let p = resample(pts, 2.5, o.closed);
      p = displace(p, o.exact ? 0 : 1.0, o.seed);
      if (o.closed) p = openLoop(p, v.loop * 2, 0.15 + R() * 0.2); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 2 : v.over));
      const hw = o.w * v.hw, nm = v.nib ? normals(p) : null;
      const body = ribbon(p, (t, s, i) => {
        const taper = Math.pow(Math.max(0, Math.min(1, t / v.tIn, (1 - t) / v.tOut)), 0.7);
        let a = hw * (v.min + (1 - v.min) * taper) * (1 + v.press * N(s, v.pwl));
        if (nm) a *= (1 - v.nib) + v.nib * 1.35 * Math.abs(nm[i][0] * 0.7071 - nm[i][1] * 0.7071);
        return [Math.max(0.35, a), Math.max(0.35, a)];
      });
      let out = '<path d="' + body + '" fill="' + o.c + '" fill-opacity="' + (o.op == null ? 1 : o.op) + '"/>';
      if (v.dry && hw > 1.2) out += strands(p, o, R, { n: 4, hw: hw * 0.7, sw: 0.35, op: 0.6, dash: [2, 11], gap: [9, 38], amp: 0.5, edge: 1.4 }, o.paper || '#F4ECDD');
      return out;
    },
  };
  function draw(fam, variant, pts, o) {
    const vs = VARIANTS[fam] || VARIANTS.felt, v = vs[variant] || vs.base;
    return FAMS[fam] ? FAMS[fam](pts, o, v) : FAMS.felt(pts, o);
  }

  // ---------- dark helpers (Set 10) ----------
  const isDark = (pal) => Boolean(pal && pal.dark);
  // chalk: pull a hue a little toward mute so bright inks read as matte pigment, not neon (dark only)
  function chalk(pal, h, t) { return isDark(pal) ? mixHex(h, pal.mute, t == null ? 0.16 : t) : h; }
  function deepPaper(pal) { return isDark(pal) ? mixHex(pal.paper, DEEP, 0.35) : pal.paper; }
  // Hand-lettering lead tone: dark plates drift toward mute so cream reads as chalk, not as a glow.
  function handPal(pal) { return isDark(pal) ? Object.assign({}, pal, { ink: mixHex(pal.ink, pal.mute, 0.45) }) : pal; }

  // ---------- the locked shadow: riso plate (12 px down-right, cut at the casting outline) ----------
  const SH_OFF = 12;
  let shUid = 0;
  function plateShadow(dIn, dOut, b, seed, pal, cutW, o) {
    o = o || {};
    const dark = isDark(pal), R = rng(seed), id = o.id || ('rp' + (shUid++) + '_' + seed);
    const n = Math.min(o.maxGrain || 1e9, Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 40));
    const grainB = dark ? mixHex(pal.paper2, DEEP, 0.3) : null;
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 10 + R() * 26, a = (-9 + (R() - 0.5) * 7) * Math.PI / 180;
      let col, op;
      if (dark) { const useA = R() < 0.6; col = useA ? DEEP : grainB; op = useA ? 0.16 + R() * 0.2 : 0.10 + R() * 0.14; }
      else { col = R() < 0.5 ? pal.paper : pal.c4; op = 0.12 + R() * 0.2; }
      const sw = 1.2 + R() * 1.2;
      // strip: the mask only shows the L-shaped band past the body, so grain fully inside the body is dropped
      // (the random stream is consumed the same way, so the visible grain is the same as without it)
      if (o.strip && x + 40 < b.x1 - o.strip && y + 8 < b.y1 - o.strip && x > b.x0 + 4 && y > b.y0 + 4) continue;
      s += '<path d="M' + f(x) + ' ' + f(y) + 'L' + f(x + Math.cos(a) * L) + ' ' + f(y + Math.sin(a) * L) + '" stroke="' + col
        + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(sw) + '"/>';
    }
    const da = o.defAttr ? ' ' + o.defAttr : '';
    const def = '<mask id="' + id + '"' + da + ' maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080"><path d="' + dOut + '" fill="#fff"/>'
      + '<path d="' + dIn + '" fill="#000" stroke="#000" stroke-width="' + (cutW || 4) + '" stroke-linejoin="round"/></mask>';
    // dark: deep indigo-black at 0.52, never the bright c4 plate
    const fill = dark ? DEEP : pal.c4, fop = dark ? 0.52 : 0.30;
    const body = '<g mask="url(#' + id + ')" data-riso="plate"><rect x="' + f(b.x0 - 4) + '" y="' + f(b.y0 - 4) + '" width="' + f(b.x1 - b.x0 + 8) + '" height="' + f(b.y1 - b.y0 + 8)
      + '" fill="' + fill + '" fill-opacity="' + fop + '"/><g fill="none" stroke-linecap="round">' + s + '</g></g>';
    return { def, body, id };
  }
  function rrectD(x, y, w, h, r) {
    return 'M' + f(x + r) + ' ' + f(y) + 'H' + f(x + w - r) + 'Q' + f(x + w) + ' ' + f(y) + ' ' + f(x + w) + ' ' + f(y + r) + 'V' + f(y + h - r)
      + 'Q' + f(x + w) + ' ' + f(y + h) + ' ' + f(x + w - r) + ' ' + f(y + h) + 'H' + f(x + r) + 'Q' + f(x) + ' ' + f(y + h) + ' ' + f(x) + ' ' + f(y + h - r)
      + 'V' + f(y + r) + 'Q' + f(x) + ' ' + f(y) + ' ' + f(x + r) + ' ' + f(y) + 'Z';
  }
  function boxShadow(box, seed, pal, o) {
    const dIn = rrectD(box.x, box.y, box.w, box.h, 6), dOut = rrectD(box.x + SH_OFF, box.y + SH_OFF, box.w, box.h, 6);
    return plateShadow(dIn, dOut, { x0: box.x + SH_OFF, y0: box.y + SH_OFF, x1: box.x + box.w + SH_OFF, y1: box.y + box.h + SH_OFF }, seed, pal, 5, o);
  }

  // ---------- canvas helpers (absent in Node VM) ----------
  function makeCanvas(w, h) {
    if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') return null;
    try {
      const cv = document.createElement('canvas');
      if (!cv || typeof cv.getContext !== 'function') return null;
      cv.width = w; cv.height = h;
      return cv.getContext('2d') ? cv : null;
    } catch (e) { return null; }
  }

  // ---------- Soft Pastel plot stock (light: pilot; dark: Set 10 deep stock, never milky) ----------
  // The 512 px tile is rendered once per (palette, seed) and kept as a data URL (TEX), so every later
  // defs list and every frame reuses it.
  const TEX = new Map();
  function stockBase(pal) {
    return isDark(pal) ? mixHex(mixHex(pal.paper2, DEEP, 0.18), pal.c4, 0.03) : mixHex(pal.paper, CREAM, 0.5);
  }
  function stockTexture(pal, seed) {
    const key = [pal.id || '', pal.paper, pal.paper2 || '', pal.c1, pal.c2, pal.c4 || '', pal.ink, pal.mute || '', isDark(pal) ? 1 : 0, seed].join('|');
    if (TEX.has(key)) return { key, url: TEX.get(key) };
    const N = 512, cv = makeCanvas(N, N);
    if (!cv) return { key, url: null };
    const R = rng(seed), c = cv.getContext('2d'), base = stockBase(pal), dark = isDark(pal);
    c.fillStyle = base; c.fillRect(0, 0, N, N);
    c.lineCap = 'round';
    const tints = dark ? [
      mixHex(base, chalk(pal, pal.c1, 0.3), 0.20),
      mixHex(base, chalk(pal, pal.c2, 0.3), 0.18),
      mixHex(base, chalk(pal, pal.c4, 0.3), 0.20),
      mixHex(base, pal.ink, 0.10),
      mixHex(base, DEEP, 0.45),
    ] : [
      mixHex(pal.paper, pal.c1, 0.22),
      mixHex(pal.paper, pal.c2, 0.20),
      CREAM,
      mixHex(pal.paper2 || pal.paper, pal.ink, 0.04),
    ];
    const rgbOf = (h2) => hex2rgb(h2).join(',');
    const wrap = (fn) => { for (let dx = -N; dx <= N; dx += N) for (let dy = -N; dy <= N; dy += N) fn(dx, dy); };
    for (let n = 0; n < 700; n++) {
      const sx0 = R() * N, sy0 = R() * N, ang = (-30 + (R() - 0.5) * 30) * Math.PI / 180;
      const k = 3 + Math.floor(R() * 3), gap = 5 + R() * 3, L = 30 + R() * 60;
      const col = tints[Math.floor(R() * tints.length)], al = 0.10 + R() * (dark ? 0.14 : 0.12);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < k; i++) {
        const off = (i - k / 2) * gap, sx = sx0 - sa * off, sy = sy0 + ca * off, l = L * (0.6 + R() * 0.6);
        c.strokeStyle = 'rgba(' + rgbOf(col) + ',' + al.toFixed(3) + ')';
        c.lineWidth = 3 + R() * 4;
        wrap((dx, dy) => { c.beginPath(); c.moveTo(sx + dx, sy + dy); c.lineTo(sx + dx + ca * l, sy + dy + sa * l); c.stroke(); });
      }
    }
    for (let t = 0; t < 11000; t++) {
      const sz = 0.8 + R() * 1.2;
      if (dark) {
        // tooth: mostly dark pits (the stock showing through), a few faint chalk-dust grains; no white flecks
        const pit = R() < 0.78;
        c.fillStyle = pit ? 'rgba(' + rgbOf(DEEP) + ',' + (0.10 + R() * 0.16).toFixed(3) + ')' : 'rgba(' + rgbOf(pal.ink) + ',' + (0.025 + R() * 0.04).toFixed(3) + ')';
      } else {
        const dk = R() < 0.5;
        c.fillStyle = dk ? 'rgba(' + rgbOf(pal.ink) + ',' + (0.03 + R() * 0.05).toFixed(3) + ')' : 'rgba(255,255,255,' + (0.25 + R() * 0.35).toFixed(2) + ')';
      }
      c.fillRect(R() * N, R() * N, sz, sz);
    }
    for (let s2 = 0; s2 < 90; s2++) {
      c.fillStyle = dark ? 'rgba(' + rgbOf(DEEP) + ',' + (0.25 + R() * 0.3).toFixed(2) + ')' : 'rgba(' + rgbOf(pal.ink) + ',' + (0.18 + R() * 0.25).toFixed(2) + ')';
      c.beginPath(); c.arc(R() * N, R() * N, 0.5 + R() * 0.8, 0, TAU); c.fill();
    }
    let url = null;
    try { url = cv.toDataURL('image/png'); } catch (e) { url = null; }
    TEX.set(key, url);
    return { key, url };
  }
  function stockPattern(pal, seed, id, defAttr) {
    const tx = stockTexture(pal, seed);
    if (!tx.url) return null;
    return '<pattern id="' + id + '"' + (defAttr ? ' ' + defAttr : '') + ' patternUnits="userSpaceOnUse" width="512" height="512"><image href="' + tx.url + '" width="512" height="512"/></pattern>';
  }
  function stockRects(x, y, w, h, pal, patId) {
    return '<g data-riso="stock">'
      + '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" fill="' + stockBase(pal) + '"/>'
      + (patId ? '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" fill="url(#' + patId + ')"/>' : '')
      + '</g>';
  }
  let plotUid = 0;
  function plotFill(x, y, w, h, pal, defs, o) {
    o = o || {};
    pal = pal || (Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes.rose);
    const seed = o.seed || 701;
    const cache = Array.isArray(defs) ? (defs._rpPlotPats = defs._rpPlotPats || {}) : null;
    const key = stockTexture(pal, seed).key;
    let id = cache && cache[key], inlineDef = '';
    if (!id) {
      id = 'rp_plot_' + (++plotUid) + '_' + seed;
      const pat = stockPattern(pal, seed, id);
      if (!pat) id = null;
      else if (cache) { defs.push(pat); cache[key] = id; } else inlineDef = '<defs>' + pat + '</defs>';
    }
    const g = stockRects(x, y, w, h, pal, id);
    return inlineDef ? g.replace('<g data-riso="stock">', '<g data-riso="stock">' + inlineDef) : g;
  }

  // Box edges: soft 4B pencil segments with an 8 px overshoot.
  function pen(pts, pal, o) {
    o = o || {};
    return draw('sketch', 'soft', pts, Object.assign({ paper: pal.paper, c: pal.ink, w: 4, seed: 11 }, o));
  }
  function edges(x, y, w, h, pal, o) {
    o = o || {};
    const sd = o.seed || 31, base = Object.assign({ exact: true, overshoot: 8 }, o);
    const seg = (a, b, k) => pen([a, b], pal, Object.assign({}, base, { seed: sd + k * 7 }));
    return seg([x, y], [x + w, y], 0) + seg([x + w, y], [x + w, y + h], 1) + seg([x + w, y + h], [x, y + h], 2) + seg([x, y + h], [x, y], 3);
  }
  // One plot box ground (the lock: shadowBox + plotFill + edges). o.id: def id root; o.defAttr: tag for every def.
  // Returns separate parts so the engine can keep the heavy grain in persistent defs.
  function plotGround(x, y, w, h, pal, o) {
    o = o || {};
    const id = o.id || ('rpg' + (++plotUid));
    const seed = o.seed || (hashStr([f(x), f(y), f(w), f(h)].join(',')) % 9973) + 1;
    const sh = boxShadow({ x, y, w, h }, seed, pal, { id: id + '-m', defAttr: o.defAttr, maxGrain: o.maxGrain || 1e9, strip: SH_OFF + 6 });
    const patId = o.patId || (id + '-p');
    const pat = o.patId ? null : stockPattern(pal, o.stockSeed || 701, patId, o.defAttr);
    const edgeSvg = o.edges === false ? '' : edges(x, y, w, h, pal, { seed: seed + 3, w: o.edgeW || 4 });
    return {
      defs: [sh.def].concat(pat ? [pat] : []),
      plate: sh.body,
      stock: stockRects(x, y, w, h, pal, (o.patId || pat) ? patId : null),
      edges: edgeSvg,
      patId,
      box: { x, y, w, h },
    };
  }

  // ---------- crayon colouring-in (dark: chalked wax, deep-stock flecks, dark-mix toward indigo-black) ----------
  let clipUid = 0;
  function ownClip(d, defs) { const id = 'rpc' + (++clipUid); defs.push('<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>'); return id; }
  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    pts.forEach((p) => { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  function crayon(pts, hue0, pal, o) {
    o = o || {};
    const dark = isDark(pal), hue = chalk(pal, hue0);
    const mis = o.mis == null ? 3 : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = pathD(sp, true), b = bbox(sp), R = rng(o.seed || 17);
    const ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const gap = o.gap || 5.5, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const wop = (o.op || 0.3) * (dark ? 1.25 : 1);
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * R())) {
      const a = -rad - 8 + R() * 10, z = rad + 8 - R() * 10;
      run.push(X(dir > 0 ? a : z, v), X(dir > 0 ? z : a, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { zig += '<path d="' + pathD(run, false) + '" stroke-width="' + f(3 + R() * 1.6) + '" stroke-opacity="' + (wop * (0.75 + 0.5 * R())).toFixed(2) + '"/>'; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) zig += '<path d="' + pathD(run, false) + '" stroke-width="3.5" stroke-opacity="' + wop.toFixed(2) + '"/>';
    let fl = '';
    const n = Math.min(o.maxFlecks || 400, Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 110));
    const dk = dark ? mixHex(hue, DEEP, 0.45) : mixHex(hue, pal.ink, 0.4), flk = deepPaper(pal);
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 6 + R() * 16, far = ((x - b.x0) / (b.x1 - b.x0 + 1) + (y - b.y0) / (b.y1 - b.y0 + 1)) / 2;
      const isDk = R() < 0.08 + 0.45 * far;
      const op = isDk ? 0.12 + 0.2 * R() : (dark ? 0.18 + 0.22 * R() : 0.25 + 0.3 * R());
      fl += '<path d="M' + f(x) + ' ' + f(y) + 'l' + f(ca * L) + ' ' + f(sa * L) + '" stroke="' + (isDk ? dk : flk) + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(1 + R() * 1.3) + '"/>';
    }
    const defs = [], cid = typeof o.clip === 'function' ? o.clip(d) : (o.clipId || ownClip(d, defs));
    if (o.clipId) defs.push('<clipPath id="' + o.clipId + '"><path d="' + d + '"/></clipPath>');
    const a = o.a == null ? (dark ? 0.26 : 0.2) : o.a;
    const body = (o.area === false ? '' : '<path data-k="area" data-n="' + (o.n || 'fill') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + a + '"/>'
      + '<g clip-path="url(#' + cid + ')" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="' + hue + '">' + zig + '</g>' + fl + '</g>';
    return { def: defs.join(''), body };
  }

  // ---------- small bodies: crayon colouring-in + soft 4B pencil outline ----------
  let cellUid = 0;
  function blobPts(cx, cy, r, seed, n) {
    const R = rng(seed || 101), k = n || 10, ph = R() * TAU, ph2 = R() * TAU;
    const amp = 0.08 + R() * 0.08, out = [];
    for (let i = 0; i < k; i++) {
      const a = i / k * TAU + ph;
      const rr = r * (1 + amp * Math.sin(2 * a + ph) + 0.05 * Math.sin(3 * a + ph2));
      out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
    return out;
  }
  function cellLight(pts, hue, pal, o) {
    if (!pts || pts.length < 3) return { def: '', body: '' };
    o = o || {};
    const k = o.k || 1, seed = o.seed || (101 + (++cellUid) * 7), R = rng(seed);
    const paper = o.paper || pal.paper;
    if (o.hollow) {
      const hd = pathD(pts, true);
      let hb = '<path d="' + hd + '" fill="' + paper + '" fill-opacity="' + (o.a == null ? 0.72 : o.a) + '"/>';
      if (o.line !== false) {
        const htag = 'data-k="line" data-n="' + (o.n || 'ring') + '" data-pts="' + pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ') + '" data-closed="1"';
        hb += '<g ' + htag + '>' + draw('sketch', 'soft', pts, {
          w: o.w || (k < 1 ? 1.1 : 1.7 * k + 0.4), c: o.lc || hue, closed: true, exact: true, op: o.op == null ? 0.85 : o.op, paper, seed: seed + 3,
        }) + '</g>';
      }
      return { def: '', body: hb };
    }
    const mis = o.mis != null ? o.mis : (1.4 * k + 0.4);
    const sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = pathD(sp, true), b = bbox(sp);
    const ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 2;
    const X = (u, v) => f(cx + u * ca - v * sa) + ' ' + f(cy + u * sa + v * ca);
    let waxA = '', waxB = '', idx = 0;
    const step = 1.8 * k + 0.6;
    for (let v = -rad; v < rad; v += step * (0.8 + 0.45 * R()), idx++) {
      const seg = 'M' + X(-rad - 1 + R() * 2.5, v) + 'L' + X(rad + 1 - R() * 2.5, v + 0.6);
      if (idx % 3 === 1) waxB += seg; else waxA += seg;
    }
    let fl = '';
    const nf = Math.max(1, Math.min(10, Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / (36 * k * k))));
    for (let j = 0; j < nf; j++) {
      const fx = b.x0 + R() * (b.x1 - b.x0), fy = b.y0 + R() * (b.y1 - b.y0), L = (1.6 + R() * 2.6) * k;
      fl += 'M' + f(fx) + ' ' + f(fy) + 'l' + f(ca * L) + ' ' + f(sa * L);
    }
    let cid, def = '';
    if (typeof o.clip === 'function') cid = o.clip(d);
    else { cid = o.clipId || ('rc_' + (++cellUid) + '_' + seed); def = '<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>'; }
    const dark = mixHex(hue, pal.ink, 0.35), small = k < 1;
    const baseOp = Math.min(0.8, (o.a == null ? 0.4 : o.a) * (small ? 1.45 : 1));
    let body = (o.area ? '<path data-k="area" data-n="' + (o.n || 'body') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>' : '')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + baseOp.toFixed(2) + '"/>'
      + '<g clip-path="url(#' + cid + ')" data-k="crayon" fill="none" stroke-linecap="round">'
      + '<path d="' + waxA + '" stroke="' + hue + '" stroke-opacity="0.78" stroke-width="' + f(1.5 * k + 0.5) + '"/>'
      + '<path d="' + waxB + '" stroke="' + dark + '" stroke-opacity="0.50" stroke-width="' + f(1.2 * k + 0.4) + '"/>'
      + '<path d="' + fl + '" stroke="' + paper + '" stroke-opacity="0.55" stroke-width="' + f(0.7 * k + 0.4) + '"/></g>';
    if (o.line !== false) {
      const ltag = 'data-k="line" data-n="' + (o.n || 'body') + '" data-pts="' + pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ') + '" data-closed="1"';
      body += '<g ' + ltag + '>' + draw('sketch', 'soft', pts, {
        w: o.w || (small ? 0.95 : 1.5 * k + 0.4), c: o.lc || (small ? pal.c4 : pal.ink), closed: true, exact: true,
        op: o.op == null ? (small ? 0.7 : 0.78) : o.op, paper, seed: seed + 3,
      }) + '</g>';
    }
    return { def, body };
  }
  // Dark: hue chalked; the dark-mix (hue -> ink) points at indigo-black (a palette whose ink is DEEP);
  // flecks are deep stock; the outline stays cream (lc) or the chalked hue for tiny bodies.
  function cell(pts, hue0, pal, o) {
    o = Object.assign({}, o || {});
    if (!isDark(pal)) return cellLight(pts, hue0, pal, o);
    const hue = o.raw ? hue0 : chalk(pal, hue0), small = (o.k || 1) < 1;
    const cpal = Object.assign({}, pal, { ink: DEEP, c4: chalk(pal, pal.c4, 0.2) });
    if (!o.hollow) o.paper = deepPaper(pal);
    if (o.lc == null) o.lc = small ? chalk(pal, hue0, 0.05) : pal.ink;
    else o.lc = o.lc === pal.ink ? pal.ink : chalk(pal, o.lc);
    if (o.a == null) o.a = 0.5;
    return cellLight(pts, hue, cpal, o);
  }
  function pip(cx, cy, r, color, pal, o) {
    o = o || {};
    const sd = o.seed || (hashStr([f(cx), f(cy), f(r), color].join('|')) % 99991) + 1;
    return cell(blobPts(cx, cy, r, sd, 9), color, pal, Object.assign({ k: Math.min(1, r / 8), hollow: !o.filled, seed: sd, lc: color, n: 'pip' }, o.cell || {}, o.clipId ? { clipId: o.clipId } : {}));
  }

  // ---------- hero: c1 dot patch + dual plate (c1 +6,+5 under c3) ----------
  function dotPatch(x, y, w, h, pal, o) {
    o = o || {};
    const dark = isDark(pal), R = rng(o.seed || 23), pts = [];
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * TAU, c = Math.cos(a), s = Math.sin(a);
      const k = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (h / 2));
      const r = Math.min(k, Math.hypot(w, h)) * (0.96 + R() * 0.06);
      pts.push([x + w / 2 + c * Math.min(r, w / 2 + 2), y + h / 2 + s * Math.min(r, h / 2 + 2)]);
    }
    const d = pathD(pts, true);
    let dots = '';
    const pitch = 9, ang = 18 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), Rr = Math.hypot(w, h) / 2 + 10;
    for (let u = -Rr; u <= Rr; u += pitch) for (let v = -Rr; v <= Rr; v += pitch) {
      const px = x + w / 2 + u * ca - v * sa, py = y + h / 2 + u * sa + v * ca;
      dots += 'M' + f(px + 2.5) + ' ' + f(py) + 'a2.5 2.5 0 1 0 -5 0a2.5 2.5 0 1 0 5 0';
    }
    const col = dark ? chalk(pal, pal.c1, 0.22) : pal.c1, fo = dark ? 0.12 : 0.10, dop = dark ? 0.30 : 0.42;
    const cid = o.clipId || ('rpd' + (++clipUid));
    const def = '<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>';
    return { def, body: '<path data-k="patch" data-n="hero patch" d="' + d + '" fill="none" stroke="none"/><path d="' + d + '" fill="' + col + '" fill-opacity="' + fo + '"/><g clip-path="url(#' + cid + ')"><path d="' + dots + '" fill="' + col + '" fill-opacity="' + dop + '"/></g>' };
  }
  // Long hero digits auto-fit inside their patch: the size that keeps the digits maxW wide at most.
  let measureCv = null;
  function textWidth(str, size, family, weight) {
    if (!measureCv) measureCv = makeCanvas(4, 4) || false;
    if (measureCv) {
      const c = measureCv.getContext('2d');
      c.font = (weight || 900) + ' ' + size + 'px ' + (family || "'Big Shoulders Display', sans-serif");
      return c.measureText(String(str)).width;
    }
    return String(str).length * size * 0.5;   // Big Shoulders digits run about half an em
  }
  function fitHero(str, size, maxW, family, weight) {
    if (!(maxW > 0)) return size;
    const w = textWidth(str, size, family, weight);
    return w > maxW ? size * maxW / w : size;
  }
  function heroTxt(x, y, s, size, pal, o) {
    o = o || {};
    const dark = isDark(pal), anchor = o.anchor || 'middle';
    const sz = o.maxW ? fitHero(s, size, o.maxW) : size;
    const under = dark ? chalk(pal, pal.c1, 0.1) : pal.c1, top = dark ? mixHex(pal.c3, pal.ink, 0.12) : pal.c3, uop = dark ? 0.5 : 0.6;
    return '<text x="' + f(x + 6) + '" y="' + f(y + 5) + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz) + '" fill="' + under + '" fill-opacity="' + uop + '">' + s + '</text>'
      + '<text data-k="hero" data-font="num" x="' + f(x) + '" y="' + f(y) + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz) + '" fill="' + top + '">' + s + '</text>';
  }

  // ---------- Soft 4B pencil hand-lettering (Shantell Sans 600 -> textured graphite) ----------
  function vn2(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const h = (ix, iy) => {
      let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function boxBlur2D(src, W, H, r) {
    const tmp = new Float32Array(W * H), out = new Float32Array(W * H), dia = 2 * r + 1;
    for (let y = 0; y < H; y++) {
      const row = y * W; let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[row + Math.max(0, Math.min(W - 1, k))];
      for (let x = 0; x < W; x++) {
        tmp[row + x] = acc / dia;
        acc += src[row + Math.min(W - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (let x2 = 0; x2 < W; x2++) {
      let acc2 = 0;
      for (let k2 = -r; k2 <= r; k2++) acc2 += tmp[Math.max(0, Math.min(H - 1, k2)) * W + x2];
      for (let y2 = 0; y2 < H; y2++) {
        out[y2 * W + x2] = acc2 / dia;
        acc2 += tmp[Math.min(H - 1, y2 + r + 1) * W + x2] - tmp[Math.max(0, y2 - r) * W + x2];
      }
    }
    return out;
  }
  function bilerp(buf, W, H, x, y) {
    if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) {
      const cx = Math.max(0, Math.min(W - 1, Math.round(x))), cy = Math.max(0, Math.min(H - 1, Math.round(y)));
      return (x < -1 || y < -1 || x > W || y > H) ? 0 : buf[cy * W + cx];
    }
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, row = iy * W + ix;
    const a = buf[row], b = buf[row + 1], c = buf[row + W], d = buf[row + W + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function synthesizePencilLayer(srcAlpha, W, H, S, seed, baseRgb, inkRgb, baseOp, outData) {
    const A0 = new Float32Array(W * H), A1 = new Float32Array(W * H);
    const inv34 = 1 / (34 * S), inv14 = 1 / (14 * S), amp0 = 0.6 * S, amp1 = 0.75 * S;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const n0x = (vn2(x * inv34, y * inv34, seed + 1) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 2) - 0.5) * 0.3;
        const n0y = (vn2(x * inv34, y * inv34, seed + 3) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 4) - 0.5) * 0.3;
        A0[idx] = bilerp(srcAlpha, W, H, x + n0x * amp0 * 2, y + n0y * amp0 * 2);
        const n1x = (vn2(x * inv34, y * inv34, seed + 11) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 12) - 0.5) * 0.3;
        const n1y = (vn2(x * inv34, y * inv34, seed + 13) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 14) - 0.5) * 0.3;
        A1[idx] = bilerp(srcAlpha, W, H, x - 0.55 * S + n1x * amp1 * 2, y - 0.40 * S + n1y * amp1 * 2);
      }
    }
    const C = boxBlur2D(A0, W, H, 2), C1 = boxBlur2D(A1, W, H, 2);
    const Jxx = new Float32Array(W * H), Jyy = new Float32Array(W * H), Jxy = new Float32Array(W * H);
    for (let y2 = 1; y2 < H - 1; y2++) {
      const r0 = (y2 - 1) * W, r1 = y2 * W, r2 = (y2 + 1) * W;
      for (let x2 = 1; x2 < W - 1; x2++) {
        const gx = (C[r0 + x2 + 1] + 2 * C[r1 + x2 + 1] + C[r2 + x2 + 1] - C[r0 + x2 - 1] - 2 * C[r1 + x2 - 1] - C[r2 + x2 - 1]) * 0.25;
        const gy = (C[r2 + x2 - 1] + 2 * C[r2 + x2] + C[r2 + x2 + 1] - C[r0 + x2 - 1] - 2 * C[r0 + x2] - C[r0 + x2 + 1]) * 0.25;
        const id2 = r1 + x2;
        Jxx[id2] = gx * gx; Jyy[id2] = gy * gy; Jxy[id2] = gx * gy;
      }
    }
    const Bxx = boxBlur2D(Jxx, W, H, 3), Byy = boxBlur2D(Jyy, W, H, 3), Bxy = boxBlur2D(Jxy, W, H, 3);
    const wx = -0.47, wy = 0.88, invT1 = 1 / (1.45 * S), invT2 = 1 / (8.5 * S), invD1 = 1 / (6.0 * S), invD2 = 1 / (1.7 * S), stF = 2.5 / S;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = py * W + px, a0 = A0[i], a1 = A1[i], c0 = C[i];
        if (a0 <= 0.01 && a1 <= 0.01 && c0 <= 0.08) continue;
        const jxx = Bxx[i], jyy = Byy[i], jxy = Bxy[i];
        let nx = wx, ny = wy;
        if (jxx + jyy > 1e-5) {
          const ang = 0.5 * Math.atan2(2 * jxy, jxx - jyy);
          let tnx = Math.cos(ang), tny = Math.sin(ang);
          if (tnx * wx + tny * wy < 0) { tnx = -tnx; tny = -tny; }
          const bx = 0.6 * tnx + 0.4 * wx, by = 0.6 * tny + 0.4 * wy, bl = Math.hypot(bx, by) || 1;
          nx = bx / bl; ny = by / bl;
        }
        const tx = -ny, ty = nx, e = Math.max(0, 1 - c0);
        const tooth = vn2(px * invT1, py * invT1, seed + 31);
        const strand = 0.5 + 0.5 * Math.sin((px * nx + py * ny) * stF + 2.4 * vn2(px * invT2, py * invT2, seed + 53));
        const dash = vn2((px * tx + py * ty) * invD1, (px * nx + py * ny) * invD2, seed + 71);
        const grain = dash * 0.58 + tooth * 0.42;
        const lo0 = 0.14 + 0.46 * e, hi0 = lo0 + 0.24;
        const cov0 = a0 * (0.72 + 0.28 * strand) * smooth(lo0, hi0, grain);
        const e1 = Math.max(0, 1 - C1[i]), lo1 = 0.28 + 0.42 * e1;
        const cov1 = a1 * 0.58 * smooth(lo1, lo1 + 0.26, tooth * 0.55 + dash * 0.45);
        const dust = (c0 > 0.06 && c0 < 0.28 && tooth > 0.78 && strand > 0.65) ? 0.22 * (tooth - 0.78) / 0.22 : 0;
        const al = Math.min(1, (cov0 + cov1 * (1 - cov0 * 0.65) + dust) * baseOp);
        if (al <= 0.004) continue;
        const mixLead = 0.14 * (1 - e) * strand;
        const rC = Math.round(baseRgb[0] + (inkRgb[0] - baseRgb[0]) * mixLead);
        const gC = Math.round(baseRgb[1] + (inkRgb[1] - baseRgb[1]) * mixLead);
        const bC = Math.round(baseRgb[2] + (inkRgb[2] - baseRgb[2]) * mixLead);
        const p4 = i * 4, srcA = outData[p4 + 3] / 255;
        if (srcA <= 0.001) {
          outData[p4] = rC; outData[p4 + 1] = gC; outData[p4 + 2] = bC; outData[p4 + 3] = Math.round(al * 255);
        } else {
          const outA = al + srcA * (1 - al);
          outData[p4] = Math.round((rC * al + outData[p4] * srcA * (1 - al)) / outA);
          outData[p4 + 1] = Math.round((gC * al + outData[p4 + 1] * srcA * (1 - al)) / outA);
          outData[p4 + 2] = Math.round((bC * al + outData[p4 + 2] * srcA * (1 - al)) / outA);
          outData[p4 + 3] = Math.round(outA * 255);
        }
      }
    }
  }
  // Hand-text cache: one graphite image per (text, size bucket, colour, lead, font); position, anchor, opacity
  // and transform are applied per use, so a note that moves, fades or zooms is synthesised once (twice at most).
  const HAND = new Map();
  const HAND_MAX = 400;
  function handFamily(el) {
    const st = el.style && el.style.fontFamily;
    return st || el.getAttribute('font-family') || "'Shantell Sans', cursive";
  }
  function synthHand(el, size, pal, family, S, scl) {
    const baseCol = (el.getAttribute('fill') || pal.ink || '#1E1A22').trim();
    const inkRgb = hex2rgb(pal.ink || '#1E1A22');
    const runs = [];
    let curDx = 0, curDy = 0;
    const baseSize = size;
    Array.prototype.slice.call(el.childNodes).forEach((node) => {
      if (node.nodeType === 3) {
        if (node.nodeValue) runs.push({ text: node.nodeValue, size: baseSize, dx: 0, dy: curDy, color: baseCol });
      } else if (node.nodeType === 1 && node.tagName.toLowerCase() === 'tspan') {
        curDx += parseFloat(node.getAttribute('dx') || '0') * scl;
        curDy += parseFloat(node.getAttribute('dy') || '0') * scl;
        runs.push({ text: node.textContent || '', size: node.getAttribute('font-size') ? parseFloat(node.getAttribute('font-size')) * scl : baseSize, dx: curDx, dy: curDy, color: (node.getAttribute('fill') || baseCol).trim() });
        curDx = 0;
      }
    });
    if (!runs.length) return null;
    const mCv = makeCanvas(4, 4);
    if (!mCv) return null;
    const mCtx = mCv.getContext('2d');
    const glyphs = [];
    let curX = 0, maxSz = baseSize, maxDy = 0;
    runs.forEach((r) => {
      if (r.size > maxSz) maxSz = r.size;
      if (r.dy > maxDy) maxDy = r.dy;
      curX += r.dx;
      mCtx.font = '600 ' + (r.size * S) + 'px ' + family;
      let prefix = '';
      for (let ci = 0; ci < r.text.length; ci++) {
        const ch = r.text[ci], next = prefix + ch;
        const adv = (mCtx.measureText(next).width - mCtx.measureText(prefix).width) / S;
        glyphs.push({ ch, size: r.size, x: curX, y: r.dy, color: r.color });
        curX += adv;
        prefix = next;
      }
    });
    // dominant-baseline="central" sits halfway between the font's ascent and descent above the alphabetic baseline
    mCtx.font = '600 ' + (baseSize * S) + 'px ' + family;
    const fm = mCtx.measureText('Hg');
    const centralOff = fm && fm.fontBoundingBoxAscent > 0 ? (fm.fontBoundingBoxAscent - fm.fontBoundingBoxDescent) / 2 / S : baseSize * 0.26;
    return { glyphs, totalW: curX, maxSz, maxDy, inkRgb, centralOff };
  }
  function renderHand(spec, pal, S, seed) {
    const { glyphs, maxSz, maxDy, inkRgb } = spec, baseSize = spec.size, totalW = spec.totalW, family = spec.family;
    const pad = Math.ceil(baseSize * 0.36), topPad = Math.ceil(pad * 0.5), botPad = Math.ceil(pad * 0.5);
    const asc = Math.ceil(maxSz * 0.96), desc = Math.ceil(maxSz * 0.44 + Math.max(0, maxDy));
    const cw = Math.max(4, Math.ceil(totalW + pad * 2)), ch = Math.max(4, topPad + asc + desc + botPad);
    const W = cw * S, H = ch * S;
    const R = rng(seed), colorList = [];
    glyphs.forEach((g) => {
      g.jitterY = (R() - 0.5) * g.size * 0.035;
      g.jitterRot = (R() - 0.5) * 0.045;
      g.jitterSx = 1 + (R() - 0.5) * 0.035;
      if (colorList.indexOf(g.color) === -1) colorList.push(g.color);
    });
    const outCv = makeCanvas(W, H), srcCv = makeCanvas(W, H);
    if (!outCv || !srcCv) return null;
    const outCtx = outCv.getContext('2d'), outImg = outCtx.createImageData(W, H), outData = outImg.data;
    const srcCtx = srcCv.getContext('2d');
    colorList.forEach((colHex, colIdx) => {
      srcCtx.clearRect(0, 0, W, H);
      srcCtx.fillStyle = '#000';
      srcCtx.textBaseline = 'alphabetic';
      srcCtx.textAlign = 'left';
      glyphs.forEach((g) => {
        if (g.color !== colHex || !g.ch || g.ch === ' ') return;
        srcCtx.save();
        srcCtx.font = '600 ' + (g.size * S) + 'px ' + family;
        srcCtx.translate((pad + g.x) * S, (topPad + asc + g.y + g.jitterY) * S);
        srcCtx.rotate(g.jitterRot);
        srcCtx.scale(g.jitterSx, 1);
        srcCtx.fillText(g.ch, 0, 0);
        srcCtx.restore();
      });
      const rawBytes = srcCtx.getImageData(0, 0, W, H).data;
      const srcAlpha = new Float32Array(W * H);
      for (let p = 0; p < W * H; p++) srcAlpha[p] = rawBytes[p * 4 + 3] / 255;
      const cRgb = /^#[0-9a-fA-F]{6}$/.test(colHex) ? hex2rgb(colHex) : inkRgb;
      synthesizePencilLayer(srcAlpha, W, H, S, seed + colIdx * 97, cRgb, inkRgb, 1, outData);
    });
    outCtx.putImageData(outImg, 0, 0);
    let href = null;
    try { href = outCv.toDataURL('image/png'); } catch (e) { href = null; }
    if (!href) return null;
    return { href, cw, ch, pad, asc, desc, topPad, totalW, centralOff: spec.centralOff };
  }
  // Converts every text[data-font="hand"] (or o.selector) under svg into a pencil image placed under it; the text
  // stays (fill-opacity 0) for measuring and gets data-pencilized="1". Handles dominant-baseline="central" (engine
  // text), font-size in the style or the attribute, opacity on the element, and rotate() transforms.
  function pencilizeHandText(svg, pal, o) {
    if (!svg || typeof svg.querySelectorAll !== 'function') return 0;
    pal = pal || { paper: '#F4ECDD', ink: '#1E1A22' };
    o = o || {};
    if (!makeCanvas(4, 4)) return 0;
    const S = o.scale || 2, NS = 'http://www.w3.org/2000/svg';
    const bucket = o.bucket || 0;
    const list = Array.prototype.slice.call(svg.querySelectorAll(o.selector || 'text[data-font="hand"]'));
    let count = 0;
    list.forEach((el) => {
      if (el.getAttribute('data-pencilized') === '1') return;
      try {
        const styleSize = el.style && el.style.fontSize ? parseFloat(el.style.fontSize) : NaN;
        const size = Number.isFinite(styleSize) ? styleSize : parseFloat(el.getAttribute('font-size') || '42');
        // Size bucket: a zooming note re-uses one synthesis per bucket, scaled to its exact size.
        const synthSize = bucket > 0 ? Math.max(bucket, Math.round(size / bucket) * bucket) : size;
        const tx = parseFloat(el.getAttribute('x') || '0'), ty = parseFloat(el.getAttribute('y') || '0');
        const anchor = el.getAttribute('text-anchor') || 'start';
        const central = /central|middle/.test(el.getAttribute('dominant-baseline') || '');
        const fill = (el.getAttribute('fill') || pal.ink || '').trim();
        const op = parseFloat(el.getAttribute('fill-opacity') || '1') * parseFloat(el.getAttribute('opacity') || '1');
        const tr = el.getAttribute('transform') || '';
        const family = handFamily(el);
        const text = el.textContent || '';
        if (!text.trim()) return;
        const key = [text, synthSize, fill, pal.ink, family, el.childElementCount].join('|');
        let rec = HAND.get(key);
        if (!rec) {
          const spec = synthHand(el, synthSize, pal, family, S, synthSize / size);
          if (!spec) return;
          spec.size = synthSize; spec.family = family;
          // match the browser's own advance (letter-spacing, kerning) when it is close
          let svgW = 0;
          try { svgW = el.getComputedTextLength() * synthSize / size; } catch (e) { svgW = 0; }
          if (svgW > 0 && spec.totalW > 0) {
            const ratio = svgW / spec.totalW;
            if (ratio >= 0.85 && ratio <= 1.15) { spec.glyphs.forEach((g) => { g.x *= ratio; }); spec.totalW = svgW; }
          }
          rec = renderHand(spec, pal, S, hashStr(text + '|' + synthSize));
          if (!rec) return;
          if (HAND.size >= HAND_MAX) HAND.delete(HAND.keys().next().value);
          HAND.set(key, rec);
        }
        const k = size / synthSize;
        const totalW = rec.totalW * k;
        const x0 = anchor === 'middle' ? tx - totalW / 2 : anchor === 'end' ? tx - totalW : tx;
        // central: the em box is centred on y; alphabetic: y is the baseline
        const baseY = central ? ty + rec.centralOff * k : ty;
        const img = document.createElementNS(NS, 'image');
        img.setAttribute('data-riso', 'hand');
        img.setAttribute('x', f(x0 - rec.pad * k));
        img.setAttribute('y', f(baseY - (rec.asc + rec.topPad) * k));
        img.setAttribute('width', f(rec.cw * k));
        img.setAttribute('height', f(rec.ch * k));
        img.setAttribute('preserveAspectRatio', 'none');
        img.setAttribute('href', rec.href);
        if (op < 0.999) img.setAttribute('opacity', op.toFixed(3));
        if (tr) img.setAttribute('transform', tr);
        el.parentNode.insertBefore(img, el);
        el.setAttribute('fill-opacity', '0');
        el.setAttribute('data-pencilized', '1');
        count++;
      } catch (e) { /* leave this text as plain type; the probe reports it as unpenciled */ }
    });
    return count;
  }

  // ---------- background: paper, tooth, oil-pastel sky, cream calm band behind figure boxes only ----------
  function noise2(seed, cell2) {
    const at = (i, j) => rng(seed * 7919 + i * 374761 + j * 668265)();
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = x / cell2, v = y / cell2, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
      const a = at(i, j), b = at(i + 1, j), c2 = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * fu + (c2 - a) * fv + (a - b - c2 + d) * fu * fv;
    };
  }
  // Weight of the nearest figure box at (x, y): 1 inside, easing to 0 by 70 px out.
  function figWeight(boxes, x, y) {
    let m = 0;
    for (const b of boxes) {
      const dx = Math.max(b.x - x, 0, x - (b.x + b.w)), dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      const v = 1 - smooth(-30, 70, Math.hypot(dx, dy));
      if (v > m) m = v;
    }
    return m;
  }
  const PASTEL = new Map();
  function pastelLayer(pal, figs, seed, W0, H0) {
    const key = [pal.id || '', pal.paper, pal.c1, pal.c2, pal.c4, seed, W0, H0, JSON.stringify(figs.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)]))].join('|');
    if (PASTEL.has(key)) return PASTEL.get(key);
    const off = makeCanvas(W0, H0);
    if (!off) return null;
    const dark = isDark(pal), c = off.getContext('2d'), sd = (seed | 0) * 131;
    const R = rng(4242 + sd);
    const mass = noise2(11 + sd, 340), mass2 = noise2(12 + sd, 130), hue = noise2(13 + sd, 420), flow = noise2(14 + sd, 520);
    const cols = dark ? {
      // dark: pastel inks barely into the paper; "cream" clouds become a dim chalk haze, sand a deep indigo
      pink: mixHex(pal.paper, chalk(pal, pal.c2, 0.3), 0.22), pinkD: mixHex(pal.paper, chalk(pal, pal.c2, 0.3), 0.34),
      lilac: mixHex(pal.paper, chalk(pal, pal.c4, 0.3), 0.22), lilacD: mixHex(pal.paper, chalk(pal, pal.c1, 0.3), 0.24),
      cream: mixHex(pal.paper2, pal.ink, 0.12), sand: mixHex(pal.paper2, DEEP, 0.35),
    } : {
      pink: mixHex(pal.paper, pal.c1, 0.26), pinkD: mixHex(pal.paper, pal.c1, 0.42),
      lilac: mixHex(pal.paper, pal.c2, 0.2), lilacD: mixHex(pal.paper, pal.c4, 0.34),
      cream: CREAM, sand: mixHex(pal.paper2, pal.ink, 0.05),
    };
    const kA = dark ? 0.85 : 1;
    c.lineCap = 'round';
    const cluster = (x, y, ang, k, gap, L, wd, col, al) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      c.strokeStyle = col;
      for (let i = 0; i < k; i++) {
        const o2 = (i - k / 2) * gap, sx = x - sa * o2 + ca * (R() - 0.5) * L * 0.3, sy = y + ca * o2 + sa * (R() - 0.5) * L * 0.3;
        const l = L * (0.6 + R() * 0.6), bend = (R() - 0.5) * l * 0.12;
        c.globalAlpha = al * kA * (0.6 + R() * 0.5); c.lineWidth = wd * (0.7 + R() * 0.6);
        c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + ca * l / 2 - sa * bend, sy + sa * l / 2 + ca * bend, sx + ca * l, sy + sa * l); c.stroke();
      }
    };
    const M = (x, y) => Math.min(1, Math.max(0, (mass(x, y) * 0.8 + mass2(x, y) * 0.3 - 0.3) * 1.6));
    const calmAt = (x, y) => Math.max(0, 1 - 0.95 * figWeight(figs, x, y));
    const flowAt = (x, y) => (-30 + (flow(x, y) - 0.5) * 50) * Math.PI / 180;
    for (let n = 0; n < 7000; n++) {
      const x = R() * W0, y = R() * H0, m = M(x, y), calm = calmAt(x, y);
      if (R() > (1 - m) * calm * 0.9) continue;
      const h = hue(x, y), col = h < 0.45 ? (R() < 0.8 ? cols.lilac : cols.sand) : h > 0.55 ? (R() < 0.8 ? cols.pink : cols.sand) : (R() < 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() < 0.18 ? 0.9 : 0), 3 + Math.floor(R() * 4), 5 + R() * 4, 50 + R() * 90, 5 + R() * 5, col, 0.42);
    }
    for (let n = 0; n < 9000; n++) {
      const x = R() * W0, y = R() * H0, m = M(x, y), calm = calmAt(x, y);
      if (R() > m * calm) continue;
      const col = R() < (dark ? 0.45 : 0.7) ? cols.cream : R() < 0.6 ? cols.sand : (hue(x, y) > 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() - 0.5) * 1.2, 3 + Math.floor(R() * 4), 3.5 + R() * 3, 22 + R() * 40, 3 + R() * 4, col, dark ? 0.4 : 0.55);
    }
    for (let n = 0; n < 6000; n++) {
      const x = R() * W0, y = R() * H0, m = M(x, y), edge = Math.max(0, 1 - Math.abs(m - 0.35) / 0.18), calm = calmAt(x, y);
      if (R() > edge * calm * 0.55) continue;
      const col = hue(x, y) > 0.5 ? (R() < 0.6 ? cols.pinkD : cols.pink) : (R() < 0.6 ? cols.lilacD : cols.lilac);
      cluster(x, y, flowAt(x, y) - 0.25, 3 + Math.floor(R() * 3), 3.5 + R() * 2, 18 + R() * 30, 2.5 + R() * 2.5, col, 0.5);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 220000; i++) { c.fillStyle = 'rgba(0,0,0,' + (0.45 + R() * 0.55).toFixed(2) + ')'; const sz = 0.8 + R() * 1.6; c.fillRect(R() * W0, R() * H0, sz, sz * (0.6 + R() * 0.8)); }
    c.globalCompositeOperation = 'source-over';
    if (PASTEL.size >= 6) PASTEL.delete(PASTEL.keys().next().value);
    PASTEL.set(key, off);
    return off;
  }
  function paperAndTooth(ctx, pal, W0, H0, seed) {
    const R = rng(7 + (seed | 0) * 17), rgb = (h) => hex2rgb(h).join(',');
    ctx.fillStyle = pal.paper; ctx.fillRect(0, 0, W0, H0);
    ctx.fillStyle = 'rgba(' + rgb(pal.paper2) + ',0.34)'; for (let i = 0; i < 9500; i++) { const s = 1 + R() * 1.4; ctx.fillRect(R() * W0, R() * H0, s, s); }
    if (isDark(pal)) {
      // tooth: dark paper gets deep pits plus a whisper of chalk dust
      ctx.fillStyle = 'rgba(' + rgb(DEEP) + ',0.22)'; for (let i = 0; i < 6000; i++) { const s = 1 + R() * 1.2; ctx.fillRect(R() * W0, R() * H0, s, s); }
      ctx.fillStyle = 'rgba(' + rgb(pal.ink) + ',0.016)'; for (let i = 0; i < 3000; i++) { const s = 1 + R() * 1.1; ctx.fillRect(R() * W0, R() * H0, s, s); }
    } else {
      ctx.fillStyle = 'rgba(' + rgb(pal.ink) + ',0.026)'; for (let i = 0; i < 4500; i++) { const s = 1 + R() * 1.1; ctx.fillRect(R() * W0, R() * H0, s, s); }
    }
  }
  // opts: { figs: [{x,y,w,h}] figure/plot boxes (cream band + calm sky), seed, pi (pastel intensity, 0.6),
  //         w, h (stage), quiet (paper + tooth only) }. Returns true when the oil-pastel layer was painted.
  function paintPastelBg(ctx, pal, opts) {
    const o = opts || {};
    if (!ctx || typeof ctx.fillRect !== 'function') return false;
    const W0 = o.w || 1920, H0 = o.h || 1080, figs = Array.isArray(o.figs) ? o.figs.filter((b) => b && b.w > 0 && b.h > 0) : [];
    ctx.save();
    paperAndTooth(ctx, pal, W0, H0, o.seed || 0);
    if (o.quiet || typeof ctx.drawImage !== 'function') { ctx.restore(); return false; }
    const layer = pastelLayer(pal, figs, o.seed || 0, W0, H0);
    if (!layer) { ctx.restore(); return false; }
    ctx.save(); ctx.globalAlpha = o.pi != null ? o.pi : 0.6; ctx.drawImage(layer, 0, 0); ctx.restore();
    // cream calm band behind each figure box only: the page's own paper, blurred (dark: a hair deeper)
    if (figs.length) {
      const rgb = hex2rgb(isDark(pal) ? mixHex(pal.paper, DEEP, 0.12) : pal.paper).join(',');
      ctx.save();
      try { ctx.filter = 'blur(22px)'; } catch (e) { /* no filter support: an unblurred band */ }
      ctx.fillStyle = 'rgba(' + rgb + ',0.7)';
      figs.forEach((b) => {
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(b.x - 18, b.y - 18, b.w + 36, b.h + 36, 60);
        else ctx.rect(b.x - 18, b.y - 18, b.w + 36, b.h + 36);
        ctx.fill();
      });
      ctx.restore();
    }
    ctx.restore();
    return true;
  }

  // ---------- placement helpers (live sliders: ticks spread apart, value labels step clear) ----------
  // items: [{pos, ...}] sorted or not; returns copies with .at (pos pushed apart by >= minGap, kept in [lo, hi]).
  function spreadTicks(items, minGap, lo, hi) {
    const L = items.map((it, i) => Object.assign({}, it, { _i: i, at: it.pos })).sort((a, b) => a.pos - b.pos);
    if (L.length < 2 || !(minGap > 0)) return L.sort((a, b) => a._i - b._i);
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (let i = 1; i < L.length; i++) {
        const gap = L[i].at - L[i - 1].at;
        if (gap < minGap - 1e-6) {
          const push = (minGap - gap) / 2;
          L[i - 1].at -= push; L[i].at += push; moved = true;
        }
      }
      if (lo != null && L[0].at < lo) { const d = lo - L[0].at; L.forEach((t) => { t.at += d; }); }
      if (hi != null && L[L.length - 1].at > hi) { const d = L[L.length - 1].at - hi; L.forEach((t) => { t.at -= d; }); }
      if (!moved) break;
    }
    return L.sort((a, b) => a._i - b._i);
  }
  // A label of size w x h near `at`: the first spot along dirs (then rings of growing radius) clear of avoid.boxes,
  // avoid.pts (radius avoid.r) and avoid.lines ([x0,y0,x1,y1]), inside `within`. Returns [cx, cy].
  function placeLabel(o) {
    const at = o.at, w = o.w, h = o.h, pad = o.pad == null ? 6 : o.pad;
    const av = o.avoid || {}, boxes = av.boxes || [], pts = av.pts || [], lines = av.lines || [], pr = av.r || 10;
    const dirs = o.dirs || [[1, -1], [1, 1], [-1, -1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]];
    const r0 = o.r || Math.max(w, h) * 0.7;
    const segHit = (x0, y0, x1, y1, r) => {
      let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
      for (const [pp, qq] of [[-dx, x0 - r.x], [dx, r.x + r.w - x0], [-dy, y0 - r.y], [dy, r.y + r.h - y0]]) {
        if (pp === 0) { if (qq < 0) return false; } else { const tt = qq / pp; if (pp < 0) { if (tt > t1) return false; if (tt > t0) t0 = tt; } else { if (tt < t0) return false; if (tt < t1) t1 = tt; } }
      }
      return true;
    };
    const clear = (cx, cy) => {
      const r = { x: cx - w / 2 - pad, y: cy - h / 2 - pad, w: w + 2 * pad, h: h + 2 * pad };
      if (o.within) { const W = o.within; if (r.x < W.x || r.y < W.y || r.x + r.w > W.x + W.w || r.y + r.h > W.y + W.h) return false; }
      for (const b of boxes) if (r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y) return false;
      for (const p of pts) if (p[0] > r.x - pr && p[0] < r.x + r.w + pr && p[1] > r.y - pr && p[1] < r.y + r.h + pr) return false;
      for (const l of lines) if (segHit(l[0], l[1], l[2], l[3], r)) return false;
      return true;
    };
    for (let ring = 0; ring < 6; ring++) {
      const rr = r0 * (1 + ring * 0.5);
      for (const d of dirs) {
        const L = Math.hypot(d[0], d[1]) || 1, cx = at[0] + d[0] / L * rr, cy = at[1] + d[1] / L * rr;
        if (clear(cx, cy)) return [cx, cy];
      }
    }
    const d = dirs[0], L = Math.hypot(d[0], d[1]) || 1;
    return [at[0] + d[0] / L * r0, at[1] + d[1] / L * r0];
  }

  const API = {
    DEEP, CREAM, SH_OFF, VARIANTS,
    rng, f, hex2rgb, mixHex, smooth, hashStr, noiseFn, resample, arcLen, normals, displace, pathD, openLoop, extendEnds, ribbon, dashSeq, strands,
    draw, chalk, deepPaper, handPal, plateShadow, boxShadow, rrectD, plotFill, stockBase, stockTexture, stockPattern, stockRects, plotGround, edges,
    blobPts, cell, pip, crayon, dotPatch, heroTxt, fitHero, textWidth, pencilizeHandText, paintPastelBg, figWeight, spreadTicks, placeLabel,
    get canvas() { return Boolean(makeCanvas(4, 4)); },
  };
  // restroke (pilot-only re-stroking of a rendered frame) is kept for pages that call it.
  API.restroke = function (svg, fam, variant, pal) {
    if (!svg || typeof document === 'undefined') return 0;
    const NS = 'http://www.w3.org/2000/svg', step = fam === 'brush' ? 2.5 : 3;
    let n = 0;
    Array.prototype.slice.call(svg.querySelectorAll('path')).forEach((el, idx) => {
      if (el.closest('defs, pattern, mask, clipPath, [data-riso], [data-pen]')) return;
      const fl = el.getAttribute('fill'), st = el.getAttribute('stroke'), w = parseFloat(el.getAttribute('stroke-width') || '0');
      if (fl !== 'none' || !st || st === 'none' || /^url/.test(st) || !(w >= 1.0)) return;
      const d = el.getAttribute('d') || '';
      if (/[a-z]/.test(d.replace(/e-?\d/g, ''))) return;
      const tmp = document.createElementNS(NS, 'path');
      let html = '';
      d.split(/(?=M)/).filter((x) => x.trim()).forEach((sd, j) => {
        tmp.setAttribute('d', sd);
        const L = tmp.getTotalLength();
        if (!(L > 4)) return;
        const k = Math.max(2, Math.ceil(L / step)), pts = [];
        for (let i = 0; i <= k; i++) { const q = tmp.getPointAtLength(L * i / k); pts.push([q.x, q.y]); }
        const closed = /Z\s*$/i.test(sd);
        if (closed) pts.pop();
        html += draw(fam, variant, pts, { w, c: st, closed, exact: !closed, seed: 1000 + idx * 17 + j * 5, paper: pal.paper });
      });
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('data-pen', fam);
      g.innerHTML = html;
      el.replaceWith(g);
      n++;
    });
    return n;
  };

  Ink.riso = API;
  if (typeof global.window !== 'undefined' || typeof window !== 'undefined') {
    try { (typeof window !== 'undefined' ? window : global).RisoPens = API; } catch (e) { /* read-only global */ }
  } else {
    global.RisoPens = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
