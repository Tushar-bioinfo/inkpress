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
  function relLuminance(hex) {
    const rgb = hex2rgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }
  function wcagContrast(hexA, hexB) {
    const la = relLuminance(hexA), lb = relLuminance(hexB);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  // Effective digit/band contrast when a wax band (bandHex, group opacity bandOp, wax coverage ~0.68) sits on paperHex.
  function bandContrast(fgHex, bandHex, paperHex, bandOp, coverage) {
    const cov = coverage != null ? Number(coverage) : 0.68;
    const effAlpha = Math.max(0, Math.min(1, (bandOp == null ? 1 : Number(bandOp)) * cov));
    const blended = mixHex(paperHex, bandHex, effAlpha);
    return { contrast: wcagContrast(fgHex, blended), blended, effAlpha };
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
  function totalArcLen(pts, closed) {
    if (!Array.isArray(pts) || pts.length < 2) return 0;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (closed && pts.length > 2) len += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
    return len;
  }
  function parseDashSpec(dashSpec) {
    if (!dashSpec) return null;
    const raw = Array.isArray(dashSpec)
      ? dashSpec
      : (typeof dashSpec === 'string' ? dashSpec.trim().split(/[\s,]+/).filter(Boolean) : null);
    if (!raw || !raw.length) return null;
    const nums = raw.map(Number).filter((v) => Number.isFinite(v) && v > 0);
    if (!nums.length) return null;
    return nums.length % 2 === 1 ? nums.concat(nums) : nums;
  }
  function splitPolylineByDash(pts, dashSpec, closed) {
    if (!Array.isArray(pts) || pts.length < 2) return [];
    const pat = parseDashSpec(dashSpec);
    const src = closed ? pts.concat([pts[0]]) : pts;
    if (!pat) return [src.slice()];
    const pushPt = (arr, pt) => {
      if (!arr.length) { arr.push([pt[0], pt[1]]); return; }
      const last = arr[arr.length - 1];
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 1e-4) arr.push([pt[0], pt[1]]);
    };
    const segs = [];
    let patIdx = 0;
    let on = true;
    let rem = pat[0];
    let cur = [];
    pushPt(cur, src[0]);
    for (let i = 0; i < src.length - 1; i++) {
      const ax = src[i][0], ay = src[i][1];
      const bx = src[i + 1][0], by = src[i + 1][1];
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen <= 1e-6) continue;
      let pos = 0;
      while (pos < segLen - 1e-6) {
        const take = Math.min(rem, segLen - pos);
        const nextPos = pos + take;
        const u = nextPos / segLen;
        const mx = ax + (bx - ax) * u;
        const my = ay + (by - ay) * u;
        if (on) {
          if (cur.length === 0) {
            const u0 = pos / segLen;
            pushPt(cur, [ax + (bx - ax) * u0, ay + (by - ay) * u0]);
          }
          pushPt(cur, [mx, my]);
        }
        pos = nextPos;
        rem -= take;
        if (rem <= 1e-6) {
          if (on) {
            if (cur.length >= 2) segs.push(cur);
            cur = [];
          }
          on = !on;
          patIdx = (patIdx + 1) % pat.length;
          rem = pat[patIdx];
          if (on && pos < segLen - 1e-6) {
            pushPt(cur, [mx, my]);
          }
        }
      }
    }
    if (on && cur.length >= 2) segs.push(cur);
    return segs;
  }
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
    const lim = Math.min(L + 40, 260);
    while (s < lim) { const d = dLo + R() * (dHi - dLo), g = gLo + R() * (gHi - gLo); seq.push(f(d), f(g)); s += d + g; }
    return seq.join(' ');
  }
  function strands(p, o, R, s, color) {
    const nm = normals(p), L = arcLen(p).pop() || 0, sw = Math.max(s.hw < 1.2 ? 0.55 : 0.8, 2 * s.hw / s.n * (s.sw || 0.7) * 1.6);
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
  function strandsMulti(subPolys, o, R, s, color) {
    if (!subPolys || !subPolys.length) return '';
    const sw = Math.max(s.hw < 1.2 ? 0.55 : 0.8, 2 * s.hw / s.n * (s.sw || 0.7) * 1.6);
    let maxL = 0;
    for (let si = 0; si < subPolys.length; si++) {
      const l = arcLen(subPolys[si]).pop() || 0;
      if (l > maxL) maxL = l;
    }
    const dashLen = Math.max(maxL, 80);
    let out = '';
    for (let j = 0; j < s.n; j++) {
      const u = s.n === 1 ? 0 : -1 + 2 * (j + 0.5) / s.n, off = u * s.hw + (R() - 0.5) * 0.5, e = Math.abs(u);
      const g = 1 + ((s.edge || 1) - 1) * e;
      const op = s.op * (o.op == null ? 1 : o.op) * (1 - 0.45 * e) * (0.85 + 0.15 * R());
      const parts = [];
      for (let si = 0; si < subPolys.length; si++) {
        const sp = subPolys[si];
        if (!sp || sp.length < 2) continue;
        const nm = normals(sp);
        const q = displace(sp.map((v, i) => [v[0] + nm[i][0] * off, v[1] + nm[i][1] * off]), s.amp, o.seed + 100 + j + si * 31);
        parts.push(pathD(q, false));
      }
      if (!parts.length) continue;
      out += '<path d="' + parts.join(' ') + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(sw * (1 - 0.25 * e))
        + '" stroke-dasharray="' + dashSeq(R, dashLen, s.dash[0] / g, s.dash[1] / g, s.gap[0] * g, s.gap[1] * g) + '" stroke-dashoffset="' + f(R() * 30) + '"/>';
    }
    return out ? '<g fill="none" stroke="' + (color || o.c) + '" stroke-linecap="round" stroke-linejoin="round">' + out + '</g>' : '';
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
    },
    felt: { base: { name: 'FELT' } },
    colour: { base: { name: 'COLOURED PENCIL' } },
    crayon: { base: { name: 'WAX CRAYON' } },
  };
  const FAMS = {
    felt(pts, o) {
      if (!pts || pts.length < 2 || totalArcLen(pts, o && o.closed) < 0.5) return '';
      let p = resample(pts, 4, o.closed);
      p = displace(p, o.exact ? 0 : 1.4, o.seed);
      if (o.closed) p = openLoop(p, 6, 0.1);
      return '<path d="' + pathD(p, false) + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + (o.op == null ? 1 : o.op) + '" stroke-width="' + f(o.w) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    },
    sketch(pts, o, v) {
      if (!pts || pts.length < 2 || totalArcLen(pts, o && o.closed) < 0.5) return '';
      const R = rng(o.seed + 7), p0 = resample(pts, o.exact ? 7 : 5, o.closed), dashArr = parseDashSpec(o.dash);
      let out = '';
      v.passes.forEach((ps, k) => {
        let p = displace(p0, o.exact ? 0.3 : v.body, o.seed + k * 13);
        const sh = ps[0] * (o.exact ? v.shift * 0.45 : v.shift);
        if (dashArr) {
          const nm = normals(p);
          p = p.map((q, i) => [q[0] + nm[i][0] * sh, q[1] + nm[i][1] * sh]);
          const subPolys = splitPolylineByDash(p, dashArr, Boolean(o.closed));
          if (subPolys.length) out += strandsMulti(subPolys, o, R, { n: v.n, hw: o.w * v.hw, sw: v.sw, op: ps[1], dash: v.dash, gap: v.gap, amp: 0.35, edge: v.edge });
          return;
        }
        if (o.closed) p = openLoop(p, v.loop[0] + R() * (v.loop[1] - v.loop[0]), k ? 0.45 + R() * 0.3 : R() * 0.3);
        else {
          const L = arcLen(p).pop() || 0;
          const over = o.overshoot != null ? o.overshoot : (o.exact ? (L <= 36 ? 0 : Math.min(2.5, L * 0.04)) : v.over);
          p = extendEnds(p, over);
        }
        const nm = normals(p);
        p = p.map((q, i) => [q[0] + nm[i][0] * sh, q[1] + nm[i][1] * sh]);
        out += strands(p, o, R, { n: v.n, hw: o.w * v.hw, sw: v.sw, op: ps[1], dash: v.dash, gap: v.gap, amp: 0.35, edge: v.edge });
      });
      return out;
    },
    colour(pts, o) {
      if (!pts || pts.length < 2 || totalArcLen(pts, o && o.closed) < 0.5) return '';
      const R = rng(o.seed + 3), dashArr = parseDashSpec(o.dash);
      let p = resample(pts, 3, o.closed);
      p = displace(p, o.exact ? 0 : 1.1, o.seed);
      const spec = { n: 5, hw: o.w * 0.52, sw: 0.95, op: 1, dash: [4, 26], gap: [0.6, 2.2], amp: 0.45, edge: 1.8 };
      if (dashArr) {
        const subPolys = splitPolylineByDash(p, dashArr, Boolean(o.closed));
        return subPolys.length ? strandsMulti(subPolys, o, R, spec) : '';
      }
      if (o.closed) p = openLoop(p, 10, R());
      else {
        const L = arcLen(p).pop() || 0;
        const over = o.overshoot != null ? o.overshoot : (o.exact ? (L <= 36 ? 0 : Math.min(2, L * 0.04)) : 5);
        p = extendEnds(p, over);
      }
      return strands(p, o, R, spec);
    },
    crayon(pts, o) {
      if (!pts || pts.length < 2 || totalArcLen(pts, o && o.closed) < 0.5) return '';
      const R = rng(o.seed + 5), dashArr = parseDashSpec(o.dash);
      let p = resample(pts, 2.5, o.closed);
      p = displace(p, o.exact ? 0 : 1.2, o.seed);
      const coreOp = f(0.7 * (o.op == null ? 1 : o.op) * 100) / 100;
      const spec = { n: 7, hw: o.w * 0.64, sw: 0.85, op: 0.95, dash: [2, 14], gap: [0.8, 3.6], amp: 0.6, edge: 2.4 };
      if (dashArr) {
        const subPolys = splitPolylineByDash(p, dashArr, Boolean(o.closed));
        if (!subPolys.length) return '';
        const coreD = subPolys.map((sp) => pathD(sp, false)).join(' ');
        const core = '<path d="' + coreD + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + coreOp
          + '" stroke-width="' + f(o.w * 0.55) + '" stroke-linecap="round" stroke-linejoin="round"/>';
        return core + strandsMulti(subPolys, o, R, spec);
      }
      if (o.closed) p = openLoop(p, 8, R());
      else {
        const L = arcLen(p).pop() || 0;
        const over = o.overshoot != null ? o.overshoot : (o.exact ? (L <= 36 ? 0 : Math.min(1, L * 0.04)) : 3);
        p = extendEnds(p, over);
      }
      const core = '<path d="' + pathD(p, false) + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + coreOp
        + '" stroke-width="' + f(o.w * 0.55) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      return core + strands(p, o, R, spec);
    },
    brush(pts, o, v) {
      if (!pts || pts.length < 2 || totalArcLen(pts, o && o.closed) < 0.5) return '';
      const N = noiseFn(o.seed + 11), R = rng(o.seed + 19);
      let p = resample(pts, 2.5, o.closed);
      p = displace(p, o.exact ? 0 : 1.0, o.seed);
      if (o.closed) p = openLoop(p, v.loop * 2, 0.15 + R() * 0.2); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 2 : v.over));
      const hw = o.w * v.hw;
      const body = ribbon(p, (t, s) => {
        const taper = Math.pow(Math.max(0, Math.min(1, t / v.tIn, (1 - t) / v.tOut)), 0.7);
        const a = hw * (v.min + (1 - v.min) * taper) * (1 + v.press * N(s, v.pwl));
        return [Math.max(0.35, a), Math.max(0.35, a)];
      });
      return '<path d="' + body + '" fill="' + o.c + '" fill-opacity="' + (o.op == null ? 1 : o.op) + '"/>';
    },
  };
  // V5: brush 'bold' and 'dry' are retired; a legacy caller that still asks for them gets the locked soft 4B pencil.
  const RETIRED = { brush: { bold: 1, dry: 1 } };
  function draw(fam, variant, pts, o) {
    o = o || {};
    if (!pts || pts.length < 2 || totalArcLen(pts, o.closed) < 0.5) return '';
    if (RETIRED[fam] && RETIRED[fam][variant]) { fam = 'sketch'; variant = 'soft'; }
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
    // dark: deep indigo-black at 0.43 (V6 v3 Night card-shadow dimming), never the bright c4 plate
    const fill = dark ? DEEP : pal.c4, fop = dark ? 0.43 : 0.30;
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
  // Dark crayon (V5 W5-P2B pick "C1 · Velvet Cross-Grain Oil-Pastel", gemini-v1/v5-redesign/reviews/w5-p2-crayon-scale/
  // proto.js): pure hue tint + two clipped wax passes (-24 deg main, +12 deg cross-weave) + paper2 pin-tooth flecks +
  // six litInk sheen strokes; zero DEEP flecks. Wash: pure hue tint + one -24 deg pass + soft 4B edge, zero flecks.
  // Explicit caller a / op keep their emphasis: scaled by the recipe's ratio to the old dark default (body a .26,
  // op .3 x 1.25 = .375; wash a .16, op .21). o.rawA: use o.a as given.
  const CRAYON_DARK = {
    body: { a: 0.44, passes: [{ ang: -24, gap: 3.3, op: 0.64, w: [3, 4.4], jit: 0.22 }, { ang: 12, gap: 7.5, op: 0.14, w: [2.2, 3.2], jit: 0.2 }],
      fleckArea: 260, maxFlecks: 110, flecks: [{ p: 1, col: (pal) => pal.paper2, op: [0.10, 0.18], L: [2, 5], w: [1, 1.8] }],
      sheen: { n: 6, op: 0.15, w: 2 } },
    wash: { a: 0.16, op: 0.22, edge: { w: 2.2, op: 0.65 } },
    def: { body: { a: 0.26, op: 0.375 }, wash: { a: 0.16, op: 0.21 } },
  };
  // One clipped zig-zag wax pass (runs of 7 rows per path), b: bbox, Pp: { gap, w: [lo, hi], jit, cross? }.
  function waxPassBody(b, Pp, angDeg, wop, R) {
    const ang = angDeg * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const gap = Pp.gap, jit = Pp.jit == null ? 0.25 : Pp.jit, w = Pp.w || [3, 4.6];
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.7 + 0.6 * R())) {
      const a0 = -rad - 8 + R() * 10, z = rad + 8 - R() * 10;
      run.push(X(dir > 0 ? a0 : z, v), X(dir > 0 ? z : a0, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) {
        zig += '<path d="' + pathD(run, false) + '" stroke-width="' + f(w[0] + R() * (w[1] - w[0])) + '" stroke-opacity="' + Math.min(0.95, wop * (1 - jit + 2 * jit * R())).toFixed(2) + '"/>';
        run = [run[run.length - 1]];
      }
    }
    if (run.length > 1) zig += '<path d="' + pathD(run, false) + '" stroke-width="' + f((w[0] + w[1]) / 2) + '" stroke-opacity="' + Math.min(0.95, wop).toFixed(2) + '"/>';
    return zig;
  }
  function waxPass(b, Pp, angDeg, wop, R, col) {
    let zig = waxPassBody(b, Pp, angDeg, wop, R);
    if (Pp.cross) {
      zig += waxPassBody(b, Pp.cross, Pp.cross.ang + (angDeg - (-24)), Math.min(0.95, wop * (Pp.cross.opScale || 0.42)), R);
    }
    return '<g data-wax="' + angDeg + '" stroke="' + col + '">' + zig + '</g>';
  }
  function crayonDark(pts, hue, pal, o) {
    const wash = Boolean(o.wash), W = wash ? CRAYON_DARK.wash : CRAYON_DARK.body, D = wash ? CRAYON_DARK.def.wash : CRAYON_DARK.def.body;
    const mis = o.mis == null ? (wash ? 1.5 : 3) : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = pathD(sp, true), b = bbox(sp), R = rng(o.seed || 17);
    const passes = W.passes || [{ ang: -24, gap: 6.0, op: W.op, w: [2.6, 4.2], jit: 0.42, cross: { ang: 42, gap: 11.5, opScale: 0.45, w: [1.8, 3.0], jit: 0.38 } }];
    const baseOp = W.passes ? passes[0].op : W.op;
    const callerOp = o.op != null ? (wash ? o.op : o.op * 1.25) : null;
    const k = callerOp != null ? callerOp / D.op : 1;
    const angOff = o.ang == null ? 0 : o.ang - (-24);
    let body = '';
    passes.forEach((Pp, i) => {
      const gp = i === 0 && o.gap ? Object.assign({}, Pp, { gap: o.gap }) : Pp;
      body += waxPass(b, gp, Pp.ang + angOff, Math.min(0.95, (i === 0 ? baseOp : Pp.op) * k), R, hue);
    });
    let fl = '';
    const ang = (-24 + angOff) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    if (W.flecks && W.flecks.length) {
      const n = Math.min(W.maxFlecks, Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / W.fleckArea));
      for (let i = 0; i < n; i++) {
        const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), u = R();
        let acc = 0, F = W.flecks[W.flecks.length - 1];
        for (const q of W.flecks) { acc += q.p; if (u < acc) { F = q; break; } }
        const L = F.L[0] + R() * (F.L[1] - F.L[0]), op = F.op[0] + R() * (F.op[1] - F.op[0]);
        fl += '<path data-fleck="tooth" d="M' + f(x) + ' ' + f(y) + 'l' + f(ca * L) + ' ' + f(sa * L) + '" stroke="' + F.col(pal, hue) + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(F.w[0] + R() * (F.w[1] - F.w[0])) + '"/>';
      }
    }
    if (W.sheen) {   // a few long lit wax strokes along the grain (litInk of the hue) for a satin sheen
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
      const X = (u2, v2) => [cx + u2 * ca - v2 * sa, cy + u2 * sa + v2 * ca], lit = mixHex(hue, pal.ink, 0.5);
      for (let i = 0; i < W.sheen.n; i++) {
        const v = -rad * 0.6 + R() * rad * 1.2, u0 = -rad * (0.2 + 0.5 * R()), u1 = u0 + rad * (0.35 + 0.4 * R());
        const p0 = X(u0, v), p1 = X(u1, v);
        fl += '<path data-sheen="1" d="M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]) + '" stroke="' + lit + '" stroke-opacity="' + W.sheen.op.toFixed(2) + '" stroke-width="' + W.sheen.w + '"/>';
      }
    }
    const defs = [], cid = typeof o.clip === 'function' ? o.clip(d) : (o.clipId || ownClip(d, defs));
    if (o.clipId) defs.push('<clipPath id="' + o.clipId + '"><path d="' + d + '"/></clipPath>');
    // V6 v3 Night palette fill rule: non-wash solid crayon bodies use 0.5x Rose fill strength at ~0.72 opacity
    // (card plate shadows go lower at ~0.43). Washes, rawA overrides, and waxBand (noNightDim: true) are exempt.
    const applyNightDim = !wash && !o.rawA && !o.noNightDim;
    const fillScale = applyNightDim ? 0.5 : 1.0;
    const nightGroupOp = applyNightDim
      ? (o.nightOp != null ? Number(o.nightOp) : (o.shadow ? 0.43 : 0.72))
      : 1.0;
    const a = o.a == null
      ? W.a * fillScale
      : (o.rawA || o.a === 0 ? o.a : Math.min(0.98, (o.a * fillScale) * (W.a / D.a)));
    let out = (o.area === false ? '' : '<path data-k="area" data-n="' + (o.n || 'fill') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + (+a).toFixed(3) + '"/>'
      + '<g clip-path="url(#' + cid + ')" fill="none" stroke-linecap="round" stroke-linejoin="round">' + body + fl + '</g>';
    if (wash && o.edge !== false && W.edge) {
      out += draw('sketch', 'soft', pts, { w: W.edge.w, c: hue, closed: true, exact: true, op: W.edge.op, paper: pal.paper, seed: (o.seed || 17) + 5 });
    }
    if (applyNightDim && nightGroupOp < 0.999) {
      out = '<g data-riso="crayon-dark" data-night-fill-scale="' + fillScale.toFixed(2)
        + '" data-night-fill-op="' + nightGroupOp.toFixed(2)
        + '" opacity="' + nightGroupOp.toFixed(3) + '">' + out + '</g>';
    }
    return {
      def: defs.join(''),
      body: out,
      nightFillScale: fillScale,
      nightFillOp: nightGroupOp,
      effFillAlpha: Number((+a * nightGroupOp).toFixed(3)),
    };
  }
  function crayon(pts, hue0, pal, o) {
    o = o || {};
    if (isDark(pal)) return crayonDark(pts, hue0, pal, o);
    const dark = isDark(pal), wash = Boolean(o.wash);
    const hue = wash ? (dark ? chalk(pal, hue0, 0.25) : mixHex(hue0, pal.paper, 0.50)) : chalk(pal, hue0);
    const mis = o.mis == null ? (wash ? 1.5 : 3) : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = pathD(sp, true), b = bbox(sp), R = rng(o.seed || 17);
    const ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const gap = o.gap || 5.5, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const wop = wash ? (o.op != null ? o.op : (dark ? 0.21 : 0.22)) : (o.op || 0.3) * (dark ? 1.25 : 1);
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
    const a = o.a == null ? (wash ? (dark ? 0.16 : 0.36) : (dark ? 0.26 : 0.2)) : o.a;
    let body = (o.area === false ? '' : '<path data-k="area" data-n="' + (o.n || 'fill') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + a + '"/>'
      + '<g clip-path="url(#' + cid + ')" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="' + hue + '">' + zig + '</g>' + fl + '</g>';
    if (wash && o.edge !== false) {
      const eCol = dark ? chalk(pal, hue0) : hue0;
      body += draw('sketch', 'soft', pts, { w: 1.5, c: eCol, closed: true, exact: true, op: dark ? 0.42 : 0.45, paper: pal.paper, seed: (o.seed || 17) + 5 });
    }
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
      const isKnockout = o.knockout === true || (o.n !== 'pip' && (o.a == null || o.a >= 0.85));
      return { def: '', body: isKnockout ? '<g data-riso="knockout">' + hb + '</g>' : hb };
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
    const filled = o.filled !== false, dark = isDark(pal);
    const sd = o.seed || (hashStr([f(cx), f(cy), f(r), color].join('|')) % 99991) + 1;
    const rim = o.lc || (filled ? (dark ? DEEP : mixHex(color, pal.ink, 0.58)) : color);
    const baseCell = filled
      ? { k: Math.min(1, r / 8), hollow: false, seed: sd, lc: rim, a: dark ? 0.68 : 0.62, w: Math.max(1.4, Math.min(2.2, r * 0.18)), op: 0.92, n: 'pip' }
      : { k: Math.min(1, r / 8), hollow: true, seed: sd, lc: rim, n: 'pip' };
    return cell(blobPts(cx, cy, r, sd, 9), color, pal, Object.assign(baseCell, o.cell || {}, o.clipId ? { clipId: o.clipId } : {}));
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
  // V6 F4-C ragged partial-height wax band behind a focused hero number:
  // vertical span: -0.07*H below baseline to +0.72*H above baseline (hard cap <= 0.80*H unless uncapped:true),
  // horizontal span: ink bounds + 18 px left / + 26 px right, ±3 px long edges, ±5 px ends, rotated -1 deg.
  function waxBandPts(left, right, baseY, H, o) {
    o = o || {};
    const rawFrac = o.heightFrac != null ? Number(o.heightFrac) : 0.72;
    const heightFrac = o.uncapped ? rawFrac : Math.min(0.80, Math.max(0.15, rawFrac));
    const belowFrac = o.belowFrac != null ? Number(o.belowFrac) : 0.07;
    const padL = o.padL != null ? Number(o.padL) : 18;
    const padR = o.padR != null ? Number(o.padR) : 26;
    const L = left - padL, Rt = right + padR;
    const yT = baseY - heightFrac * H, yB = baseY + belowFrac * H;
    const Rr = rng(o.seed || 90);
    const pts = [];
    for (let i = 0; i <= 10; i++) pts.push([L + (Rt - L) * i / 10, yT + (Rr() - 0.5) * 6]);
    for (let i = 1; i < 7; i++) pts.push([Rt + (Rr() - 0.5) * 10, yT + (yB - yT) * i / 7]);
    for (let i = 10; i >= 0; i--) pts.push([L + (Rt - L) * i / 10, yB + (Rr() - 0.5) * 6]);
    for (let i = 6; i >= 1; i--) pts.push([L + (Rr() - 0.5) * 10, yT + (yB - yT) * i / 7]);
    const cx = (L + Rt) / 2, cy = (yT + yB) / 2;
    const deg = o.rot != null ? Number(o.rot) : -1;
    const th = deg * Math.PI / 180, ca = Math.cos(th), sa = Math.sin(th);
    const rp = pts.map(([px, py]) => [cx + (px - cx) * ca - (py - cy) * sa, cy + (px - cx) * sa + (py - cy) * ca]);
    return { pts: rp, box: { x: L, y: yT, w: Rt - L, h: yB - yT }, heightFrac, belowFrac, digitH: H, aboveBaselineH: heightFrac * H };
  }
  function waxBand(bounds, pal, o) {
    o = o || {};
    const dark = isDark(pal);
    const k = o.k == null ? 1 : Math.max(0, Math.min(1, Number(o.k)));
    const left = bounds.left != null ? bounds.left : bounds.x;
    const right = bounds.right != null ? bounds.right : (bounds.x + bounds.w);
    const H = Math.max(1, bounds.H != null ? bounds.H : bounds.h);
    const baseY = bounds.baseY != null ? bounds.baseY : (bounds.y + bounds.h);
    const seed = o.seed || (dark ? 91 : 90);
    const wb = waxBandPts(left, right, baseY, H, {
      heightFrac: o.heightFrac,
      belowFrac: o.belowFrac,
      padL: o.padL,
      padR: o.padR,
      rot: o.rot,
      seed,
      uncapped: o.uncapped,
    });
    const bandHex = o.bandHex || (dark ? '#303078' : pal.c1);
    const fgHex = o.fgHex || pal.c3;
    // Sprint 3 N3b: Night defaults to navy #303078 at op 1.0 (WCAG large >= 3.0); custom bright Night bandHex auto-clamps unless opted out.
    let bandOp = o.bandOp != null ? Number(o.bandOp) : 1.0;
    const doAutoContrast = o.autoContrast != null ? o.autoContrast !== false : Boolean(dark && o.bandHex);
    let contrastInfo = bandContrast(fgHex, bandHex, pal.paper, bandOp);
    if (dark && doAutoContrast && contrastInfo.contrast < 3.0 && bandOp > 0.2) {
      let lo = 0.2, hi = bandOp;
      for (let it = 0; it < 10; it++) {
        const mid = (lo + hi) * 0.5;
        if (bandContrast(fgHex, bandHex, pal.paper, mid).contrast >= 3.0) lo = mid;
        else hi = mid;
      }
      bandOp = Math.round(lo * 100) / 100;
      contrastInfo = bandContrast(fgHex, bandHex, pal.paper, bandOp);
    }
    const effOp = Math.max(0, Math.min(1, bandOp * k));
    const cr = dark
      ? crayon(wb.pts, bandHex, pal, { a: 0.22, op: 0.47, mis: 0, seed: seed + 310, clipId: o.clipId, noNightDim: true })
      : crayon(wb.pts, bandHex, pal, { a: 0.22, op: 0.55, mis: 0, seed: seed + 310, clipId: o.clipId });
    const blendAttr = dark ? '' : ' style="mix-blend-mode:multiply"';
    const opAttr = effOp < 0.999 ? ' opacity="' + effOp.toFixed(3) + '"' : '';
    const filtAttr = o.filter === false ? '' : ' filter="url(#crayon-c1-0)"';
    const body = '<g data-riso="wax-band" data-band-frac="' + wb.heightFrac.toFixed(3)
      + '" data-band-h="' + f(wb.aboveBaselineH) + '" data-digit-h="' + f(wb.digitH)
      + '" data-band-op="' + bandOp.toFixed(3) + '" data-band-hex="' + bandHex
      + '" data-fg-hex="' + fgHex + '" data-contrast="' + contrastInfo.contrast.toFixed(2) + '"'
      + filtAttr + opAttr + blendAttr + '>' + cr.body + '</g>';
    return {
      def: cr.def,
      body,
      box: wb.box,
      heightFrac: wb.heightFrac,
      aboveBaselineH: wb.aboveBaselineH,
      digitH: wb.digitH,
      bandHex,
      fgHex,
      bandOp,
      contrast: contrastInfo.contrast,
    };
  }
  // V6 L3 partial editorial 4B underline: tapers over the last 20 % from w0 (3.5) to w1 (1.5).
  function taperLine(x0, x1, y, w0, w1, c, pal, o) {
    o = o || {};
    const sd = o.seed || 71;
    const xs = x0 + (x1 - x0) * 0.8;
    const penSeg = (pts, w, k) => draw('sketch', 'soft', pts, { paper: pal.paper, c, w, exact: true, overshoot: 0, op: o.op, seed: sd + k * 7 });
    let s = penSeg([[x0, y], [xs + 2, y + 0.4]], w0, 0);
    const steps = [[0.8, 0.88, w0 - (w0 - w1) * 0.33], [0.87, 0.94, w0 - (w0 - w1) * 0.66], [0.93, 1.0, w1]];
    steps.forEach(([a, b, w], idx) => {
      s += penSeg([[x0 + (x1 - x0) * a, y + 0.4], [x0 + (x1 - x0) * b, y + 0.7]], w, idx + 1);
    });
    return s;
  }
  const ROSE_PENS = Object.freeze([
    Object.freeze({ name: 'oldpurple-indigo', top: '#6A4BA8', under: '#2B1A4F' }),
    Object.freeze({ name: 'hotpink-oxblood', top: '#FF5FA2', under: '#6B0F2E' }),
    Object.freeze({ name: 'lilac-deepviolet', top: '#C9A0FF', under: '#3D1E7A' }),
    Object.freeze({ name: 'lavender-magenta', top: '#D9C2FF', under: '#C2187E' }),
  ]);
  const ROSE_SLOT_OF = Object.freeze({
    ink: 0, mathInk: 0, mute: 0, c1: 0, cat1: 0,
    c2: 1, cat2: 1,
    c3: 2, cat3: 2,
    c4: 3, cat4: 3,
  });
  const ROSE_EQ_ACCENTS = Object.freeze({
    c1: '#6A4BA8',
    c2: '#C2187E',
    c3: '#6A4BA8',
    c4: '#C2187E',
    none: '#6A4BA8',
  });
  function isRosePalette(pal) {
    if (!pal || isDark(pal)) return false;
    const id = pal.id != null ? String(pal.id).trim().toLowerCase() : '';
    const name = pal.name != null ? String(pal.name).trim().toLowerCase() : '';
    if (id === 'rose' || id.startsWith('rose') || name === 'rose' || name.startsWith('rose')) return true;
    if (!id && !name) {
      return String(pal.paper || '').toLowerCase() === '#f4ecdd'
        && String(pal.c1 || '').toLowerCase() === '#6a4ba8'
        && String(pal.ink || '').toLowerCase() === '#2b1a4f';
    }
    return false;
  }
  function eqAccentFor(pal, twinTok) {
    if (!pal || isDark(pal)) return null;
    const raw = twinTok != null ? String(twinTok).trim() : '';
    const key = raw.startsWith('cat') ? ('c' + raw.slice(3)) : raw;
    const table = (pal.eqAccents && typeof pal.eqAccents === 'object' && !Array.isArray(pal.eqAccents))
      ? pal.eqAccents
      : (isRosePalette(pal) ? ROSE_EQ_ACCENTS : null);
    if (!table) return null;
    if (key && Object.prototype.hasOwnProperty.call(table, key)) {
      return table[key];
    }
    return Object.prototype.hasOwnProperty.call(table, 'none') ? table.none : null;
  }
  const ROSE_FOCUS = Object.freeze({
    rest: Object.freeze({ op: 0.85, inkUnder: '#2B1A4F', inkOp: 0.85 }),
    focusUnderOp: 1.00,
    pens: ROSE_PENS,
    pals: ROSE_PENS,
    slotOf: ROSE_SLOT_OF,
    eqAccents: ROSE_EQ_ACCENTS,
    dim: 0.35,
    blurPx: 1.2,
    inSec: 1.8,
    outSec: 2.4,
    handoffSec: 1.4,
    fadeSec: 2.1,
    offsetScale: 0.75,
  });
  function rosePenFor(tokOrHex) {
    if (tokOrHex != null) {
      const key = String(tokOrHex).trim();
      if (key in ROSE_SLOT_OF) {
        const slot = ROSE_SLOT_OF[key];
        return { ...ROSE_PENS[slot], slot };
      }
      const clean = key.replace(/^data:/i, '').toLowerCase();
      if (/^#[0-9a-f]{6}$/.test(clean)) {
        const a = hex2rgb(clean);
        let best = 0;
        let bestDist = Infinity;
        for (let i = 0; i < ROSE_PENS.length; i++) {
          const b = hex2rgb(ROSE_PENS[i].top);
          const d = (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        return { ...ROSE_PENS[best], slot: best };
      }
    }
    return { ...ROSE_PENS[0], slot: 0 };
  }
  function shadowPink(pal) {
    return rosePenFor((pal && pal.c3) || 'c3').under;
  }
  function focusHeroTxt(x, y, s, size, pal, o) {
    o = o || {};
    const dark = isDark(pal), anchor = o.anchor || 'middle';
    const k = o.focus == null ? 1 : Math.max(0, Math.min(1, Number(o.focus)));
    const sz = o.maxW ? fitHero(s, size, o.maxW) : size;
    const sc = 1.0;
    const wRaw = o.inkWidth != null ? Number(o.inkWidth) : textWidth(s, sz, "'Big Shoulders Display', sans-serif", 900);
    const cx = anchor === 'start' ? x + wRaw * 0.5 : anchor === 'end' ? x - wRaw * 0.5 : x;
    const inkL = cx - wRaw * 0.5, inkR = cx + wRaw * 0.5;
    const H = o.capH != null ? Number(o.capH) : 0.81 * sz;
    const rosePen = !dark ? rosePenFor(o.c || 'c3') : null;
    const topHex = dark ? (o.c || pal.c3) : rosePen.top;
    const secondHex = dark
      ? (o.secondHex || '#5059C8')
      : (o.secondHex ? rosePenFor(o.secondHex).under : rosePen.under);
    const dx2 = 6 + 4 * k, dy2 = 5 + 3 * k;
    const op2 = o.secondOp != null ? Number(o.secondOp) : (dark ? 0.45 : (0.85 + 0.15 * k));
    const blend2 = dark ? 'screen' : 'multiply';
    const wb = waxBand({ left: inkL, right: inkR, baseY: y, H }, pal, {
      k,
      bandHex: o.bandHex,
      fgHex: topHex,
      bandOp: o.bandOp,
      heightFrac: o.heightFrac,
      seed: o.seed,
      clipId: o.clipId,
      uncapped: o.uncapped,
      autoContrast: o.autoContrast,
    });
    let glowDef = '';
    let glowSvg = '';
    if (dark && k > 0.05) {
      const gHue = chalk(pal, topHex);
      const nSc = CLASS_SCALE.num;
      const gDefsSeen = new Set();
      for (const L of GLOW_RECIPES.G4.layers) {
        const c = L.col(gHue, pal);
        const opL = Math.min(1, L.op * k);
        const sd = L.blur ? (L.blur * nSc) : 0;
        let filt = '';
        if (sd > 0) {
          const fid = glowFilterId(sd);
          if (typeof o.onFilter === 'function') o.onFilter(sd);
          else if (!gDefsSeen.has(fid)) { gDefsSeen.add(fid); glowDef += glowFilterDef(sd); }
          filt = ' filter="url(#' + fid + ')"';
        }
        const trG = (L.dx || L.dy) ? ' transform="translate(' + f((L.dx || 0) * nSc) + ' ' + f((L.dy || 0) * nSc) + ')"' : '';
        const blG = L.blend && L.blend !== 'normal' ? ' style="mix-blend-mode:' + L.blend + '"' : '';
        glowSvg += '<g data-riso="glow" data-glow="num" data-glow-recipe="G4" opacity="' + opL.toFixed(3) + '"' + filt + trG + blG + '>'
          + '<text x="' + f(x) + '" y="' + f(y) + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz) + '" fill="' + c + '" stroke="' + c + '" stroke-width="' + f(L.w * nSc) + '" stroke-linejoin="round">' + s + '</text></g>';
      }
    }
    const under = '<g filter="url(#crayon-c1-0)" style="mix-blend-mode:' + blend2 + '"><text x="' + f(x + dx2) + '" y="' + f(y + dy2)
      + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz)
      + '" fill="' + secondHex + '" fill-opacity="' + op2.toFixed(3) + '">' + s + '</text></g>';
    const topP = '<g filter="url(#crayon-c1-0)"><text data-k="hero" data-font="num" x="' + f(x) + '" y="' + f(y)
      + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz)
      + '" fill="' + topHex + '">' + s + '</text></g>';
    let arrowSvg = '';
    if (Array.isArray(o.to) && o.to.length >= 2) {
      const ay0 = y + (o.arrowGap != null ? Number(o.arrowGap) : 26);
      const ax1 = Number(o.to[0]), ay1 = Number(o.to[1]);
      const midY1 = ay0 + (ay1 - ay0) * 0.34, midY2 = ay0 + (ay1 - ay0) * 0.67;
      const shaft = [[cx, ay0], [cx + (ax1 - cx) * 0.34 - 4, midY1], [cx + (ax1 - cx) * 0.67 + 4, midY2], [ax1, ay1]];
      const ang = Math.atan2(ay1 - midY2, ax1 - (cx + (ax1 - cx) * 0.67 + 4));
      const hl = 24;
      const h1 = [[ax1, ay1], [ax1 - hl * Math.cos(ang - 0.55), ay1 - hl * Math.sin(ang - 0.55)]];
      const h2 = [[ax1, ay1], [ax1 - hl * Math.cos(ang + 0.55), ay1 - hl * Math.sin(ang + 0.55)]];
      const aCol = dark ? litInk(pal, pal.c3) : pal.c3;
      const aSeed = (o.seed || 51) + 20;
      arrowSvg = '<g data-riso="focus-arrow" filter="url(#crayon-c1-0)">'
        + draw('sketch', 'soft', shaft, { paper: pal.paper, c: aCol, w: 5, exact: true, seed: aSeed })
        + draw('sketch', 'soft', h1, { paper: pal.paper, c: aCol, w: 5, exact: true, seed: aSeed + 1 })
        + draw('sketch', 'soft', h2, { paper: pal.paper, c: aCol, w: 5, exact: true, seed: aSeed + 2 })
        + '</g>';
    }
    const reservedW = wRaw, reservedH = H;
    const body = '<g data-riso="focus-num" data-focus-style="F4-C" data-focus-scale="1.000">'
      + wb.body + '<g>' + glowSvg + under + topP + '</g>' + arrowSvg + '</g>';
    return {
      def: wb.def + glowDef,
      body,
      waxBand: wb,
      scale: sc,
      box: { x: cx - reservedW * 0.5, y: y - reservedH, w: reservedW, h: reservedH },
    };
  }
  function heroTxt(x, y, s, size, pal, o) {
    o = o || {};
    if (o.focus != null && Number(o.focus) > 0) {
      const fh = focusHeroTxt(x, y, s, size, pal, o);
      return o.withDef ? fh : (fh.def ? '<defs>' + fh.def + '</defs>' : '') + fh.body;
    }
    const dark = isDark(pal), anchor = o.anchor || 'middle';
    const sz = o.maxW ? fitHero(s, size, o.maxW) : size;
    const rosePen = !dark ? rosePenFor(o.c || 'c3') : null;
    const under = dark ? chalk(pal, pal.c1, 0.1) : rosePen.under;
    const top = dark ? mixHex(pal.c3, pal.ink, 0.12) : rosePen.top;
    const uop = dark ? 0.5 : 0.85;
    return '<g filter="url(#crayon-c1-0)"><text x="' + f(x + 6) + '" y="' + f(y + 5) + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz) + '" fill="' + under + '" fill-opacity="' + uop + '">' + s + '</text>'
      + '<text data-k="hero" data-font="num" x="' + f(x) + '" y="' + f(y) + '" text-anchor="' + anchor + '" font-family="\'Big Shoulders Display\', sans-serif" font-weight="900" font-size="' + f(sz) + '" fill="' + top + '">' + s + '</text></g>';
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
    ctx.save(); ctx.globalAlpha = o.pi != null ? o.pi : 0.42; ctx.drawImage(layer, 0, 0); ctx.restore();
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

  // ---------- V5 builders (W1-A, gemini-v1/v5-redesign/reviews/w1-a/DECISION.md): pure, seeded, no filters ----------
  // Each returns { def, body } (SVG strings). Pass o.id to get stable def ids (the engine passes its stage prefix).
  function rrectPts(x, y, w, h, r, step) {
    step = step || 8; r = Math.max(0, Math.min(r, w / 2, h / 2));
    const pts = [];
    const seg = (x0, y0, x1, y1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)); for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
    const arc = (cx, cy, a0) => { if (r <= 0.5) return; const n = Math.max(2, Math.round(r * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    seg(x + r, y, x + w - r, y); arc(x + w - r, y + r, -90);
    seg(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0);
    seg(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, 90);
    seg(x, y + h - r, x, y + r); arc(x + r, y + r, 180);
    return pts;
  }
  const seedOfBox = (x, y, w, h) => (hashStr([f(x), f(y), f(w), f(h)].join(',')) % 9973) + 1;

  // Focus glow (C1 "neon lit"): a ladder of widening, fading copies of one shape, widest first, in ONE hue.
  // No blur, so the glow ends at the widest rung: GLOW_REACH px past the shape's own edge.
  const GLOW_RUNGS = {
    dark: [[3, 0.55], [7, 0.30], [12, 0.18], [19, 0.11], [28, 0.07], [38, 0.045]],
    light: [[3, 0.45], [7, 0.24], [12, 0.14], [19, 0.09], [28, 0.055], [38, 0.035]],
  };
  const GLOW_REACH = 19;
  // glowRungs(pal): the V5 hybrid text rungs, defined with focusMark below. GLOW_RUNGS stays for old callers.
  // Night lit glyph: the focused glyph's own fill, the hue lifted halfway to the cream ink (reads as light).
  function litInk(pal, hex) { return mixHex(chalk(pal, hex), pal.ink, 0.5); }
  // shape: a path d, or { d, fill (glow the inside too), w (the shape's own stroke px), transform }.
  // o: { k (0..1 strength, e.g. live x alpha), rungs }
  function glowLadder(shape, hex, pal, o) {
    o = o || {};
    const sh = typeof shape === 'string' ? { d: shape } : shape;
    const k = o.k == null ? 1 : o.k, base = sh.w || 0, rungs = o.rungs || (isDark(pal) ? GLOW_RUNGS.dark : GLOW_RUNGS.light);
    let body = '';
    for (let i = rungs.length - 1; i >= 0; i--) {
      const op = (rungs[i][1] * k).toFixed(3);
      body += '<path d="' + sh.d + '" fill="' + (sh.fill ? hex + '" fill-opacity="' + op : 'none') + '" stroke="' + hex + '" stroke-opacity="' + op
        + '" stroke-width="' + f(rungs[i][0] + base) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    return { def: '', body: '<g data-riso="glow"' + (sh.transform ? ' transform="' + sh.transform + '"' : '') + '>' + body + '</g>' };
  }

  // ---------- V5 hybrid focus glow (W5-P2A pick, gemini-v1/v5-redesign/reviews/w5-p2-palettes-glow/p2.js) ----------
  // One glow per element class, chosen per palette. No blur, no filter, no randomness.
  //   class      rose (light)                                       night (dark)
  //   disc       B: 2.5 px stock gap + 3 px spot keyline            B: core NB 2/5/10 + 10-rung ambient pool (filled)
  //   text       B: warm sunlit paper backing (textBacking)         B: NB rungs (glowRungs) + litInk glyph
  //   container  B: crisp offset spot keyline (tag 3 px @ 4.5 px,   A: NA_RIM x .45 ladder + 2 px litInk hairline
  //                 box 3.5 px @ 6 px)
  //   wire       CURRENT 6-rung light ladder                        A: tight 6-rung NA
  //   body       A: tight 4-rung RA, hue mix(hue, CREAM, .30)       A: NA (filled)
  //   outline    A: RA on the hue (closed, unfilled hue shape)      A: NA
  const GLOW_HYBRID = {
    CUR_LIGHT: GLOW_RUNGS.light,
    RA: [[3, 0.30], [7, 0.15], [12, 0.075], [18, 0.035]],
    NA: [[2, 0.50], [4.5, 0.30], [8, 0.17], [13, 0.095], [19, 0.05], [26, 0.025]],
    NA_RIM: [[3, 0.50], [7, 0.26], [12, 0.12]],
    NB: [[2, 0.60], [5, 0.32], [10, 0.15]].concat(Array.from({ length: 10 }, (_, i) => [16 + 4 * i, 0.005])),
  };
  // Sprint 3 locked Night glow blur filters & recipes (G4 editorial, G2 motion, G3 data) + Rose zero-glow.
  const GLOW_FILTER_REGION = 'filterUnits="userSpaceOnUse" x="-400" y="-400" width="2720" height="1880" color-interpolation-filters="sRGB"';
  function glowFilterId(sd) {
    const v = Math.round(Number(sd) * 2) / 2;
    return 'ink-glow-b' + String(v).replace('.', '_');
  }
  function glowFilterDef(sd) {
    const v = Math.round(Number(sd) * 2) / 2;
    return '<filter id="' + glowFilterId(v) + '" data-ink-glow-filter="1" ' + GLOW_FILTER_REGION + '><feGaussianBlur stdDeviation="' + v + '"/></filter>';
  }
  const CLASS_SCALE = { num: 1.5, motion: 1.0, data: 0.9 };
  const textGlowScale = (size) => Math.max(0.6, Math.min(1, Number(size || 44) / 80));
  const textGlowOp = (size) => (Number(size || 44) < 56 ? 0.75 : 1);
  const GLOW_RECIPES = {
    G4: {
      layers: [
        { w: 6, blur: 5, op: 0.42, col: (h) => h, blend: 'screen' },
      ],
      core: 'hue',
      shimmer: false,
    },
    G2: {
      layers: [
        { w: 10, blur: 8, op: 0.30, col: (h) => h, blend: 'screen' },
        { w: 3, blur: 2, op: 0.5, col: (h) => h, blend: 'screen' },
      ],
      core: 'lit',
    },
    G3: {
      layers: [
        { w: 6, blur: 5, op: 0.36, col: (h) => h, blend: 'screen' },
        { w: 2, op: 0.5, col: (h) => h, blend: 'screen' },
      ],
      core: 'lit',
      wireCore: true,
    },
  };
  function shimmerSvg(x0, x1, y, hue, pal, o) {
    if (isDark(pal)) return '';
    o = o || {};
    if (typeof o.onFilter === 'function') o.onFilter(3.5);
    const def = o.withDef ? '<defs>' + glowFilterDef(3.5) + '</defs>' : '';
    const opK = o.op != null ? Math.max(0, Math.min(1, Number(o.op))) : 1;
    const opAttr = opK < 0.999 ? ' opacity="' + opK.toFixed(3) + '"' : '';
    const soft = '<g opacity="0.55" filter="url(#' + glowFilterId(3.5) + ')" style="mix-blend-mode:screen"><path d="M'
      + f(x0) + ',' + f(y + 1) + 'L' + f(x1) + ',' + f(y + 1.6) + '" stroke="' + hue + '" stroke-width="9" stroke-linecap="round" fill="none"/></g>';
    const core = '<g opacity="0.9" filter="url(#crayon-c1-0)">' + taperLine(x0, x1, y, 3.4, 1.5, hue, pal, { seed: o.seed || 77 }) + '</g>';
    return def + '<g data-riso="shimmer"' + opAttr + '>' + soft + core + '</g>';
  }
  const GLOW_REACH_OF = {
    light: { disc: 0, text: 0, container: 0, wire: 0, body: 0, outline: 0 },
    dark: { disc: 10, text: 6, container: 6, wire: 10, body: 6, outline: 6 },
  };
  function glowReach(pal, cls) { const t = GLOW_REACH_OF[isDark(pal) ? 'dark' : 'light']; return t[cls] != null ? t[cls] : GLOW_REACH; }
  function glowRungs(pal) { return isDark(pal) ? GLOW_HYBRID.NB : GLOW_HYBRID.RA; }
  function ladderBody(d, hex, rungs, k, base, fill) {
    let body = '';
    for (let i = rungs.length - 1; i >= 0; i--) {
      const op = Math.min(1, rungs[i][1] * k).toFixed(3);
      body += '<path d="' + d + '" fill="' + (fill ? hex + '" fill-opacity="' + op : 'none') + '" stroke="' + hex + '" stroke-opacity="' + op
        + '" stroke-width="' + f(rungs[i][0] + (base || 0)) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    return body;
  }
  const growRect = (b, grow, r) => rrectD(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow,
    Math.max(0, Math.min(r + grow, (b.h + 2 * grow) / 2, (b.w + 2 * grow) / 2)));
  // cls: 'disc' | 'body' | 'outline' | 'wire' | 'container'. Rose (!dark): always empty (flipped duotone handles Rose).
  // Night (dark): routes to G2 (motion: curves, arrows, dots, S.pip r >= 22) or G3 (data: bars, cells, cards, small pips).
  function focusMark(cls, shape, hex, pal, o) {
    o = o || {};
    const dark = isDark(pal);
    const sh = typeof shape === 'string' ? { d: shape } : (shape || {});
    if (!dark) {
      return { def: '', behind: '', front: '', body: '', reach: 0 };
    }
    const k = o.k == null ? 1 : Math.max(0, Math.min(1, Number(o.k)));
    const base = sh.w || 0;
    const defsSeen = new Set();
    let defHtml = '';
    const regFilter = (sd) => {
      if (typeof o.onFilter === 'function') o.onFilter(sd);
      else {
        const fid = glowFilterId(sd);
        if (!defsSeen.has(fid)) { defsSeen.add(fid); defHtml += glowFilterDef(sd); }
      }
    };
    const b = sh.box, r = sh.r == null ? 6 : sh.r;
    const d = sh.d || (b ? rrectD(b.x, b.y, b.w, b.h, r) : '');
    if ((cls === 'container' && sh.tag) || !d || k <= 0.002) {
      return { def: '', behind: '', front: '', body: '', reach: glowReach(pal, cls) };
    }
    let group = o.group || null;
    if (!group) {
      if (cls === 'wire' || cls === 'disc') group = 'motion';
      else if (cls === 'body') {
        const rad = sh.radius != null ? Number(sh.radius) : (() => { const m = /A\s*([\d.]+)[ ,]/.exec(d); return m ? Number(m[1]) : 0; })();
        group = rad >= 22 ? 'motion' : 'data';
      } else {
        group = 'data';
      }
    }
    const recName = group === 'motion' ? 'G2' : ((group === 'num' || group === 'text') ? 'G4' : 'G3');
    const rec = GLOW_RECIPES[recName];
    const sc = o.scale != null ? Number(o.scale) : (CLASS_SCALE[group] || 1);
    const fill = cls === 'disc' ? true : cls === 'body' ? sh.fill !== false : false;
    let behindBody = '';
    for (const L of rec.layers) {
      const c = L.col(hex, pal);
      const opL = Math.min(1, L.op * k);
      const sd = L.blur ? L.blur * sc : 0;
      let filtAttr = '';
      if (sd > 0) {
        regFilter(sd);
        filtAttr = ' filter="url(#' + glowFilterId(sd) + ')"';
      }
      const trAttr = (L.dx || L.dy) ? ' transform="translate(' + f((L.dx || 0) * sc) + ' ' + f((L.dy || 0) * sc) + ')"' : '';
      const blendAttr = L.blend && L.blend !== 'normal' ? ' style="mix-blend-mode:' + L.blend + '"' : '';
      behindBody += '<g opacity="' + opL.toFixed(3) + '"' + filtAttr + trAttr + blendAttr + '>'
        + '<path d="' + d + '" fill="' + (fill ? c : 'none') + '" stroke="' + c + '" stroke-width="' + f(base + L.w * sc)
        + '" stroke-linejoin="round" stroke-linecap="round"/></g>';
    }
    let frontBody = '';
    if (rec.wireCore && cls === 'wire' && base > 0) {
      frontBody = '<path d="' + d + '" fill="none" stroke="' + litInk(pal, hex) + '" stroke-opacity="' + Math.min(1, 0.9 * k).toFixed(3)
        + '" stroke-width="' + f(base * 0.42) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    const wrap = (inner) => (inner ? '<g data-riso="glow" data-glow="' + cls + '" data-glow-recipe="' + recName + '"'
      + (sh.transform ? ' transform="' + sh.transform + '"' : '') + '>' + inner + '</g>' : '');
    const behind = wrap(behindBody);
    const front = wrap(frontBody);
    return { def: defHtml, behind, front, body: behind + front, reach: glowReach(pal, cls) };
  }
  // V6 F4-C lock: retired rounded cream pill behind focused text; emits a ragged partial-height wax band (<= 0.72*H,
  // zero rx, zero stroked border, zero blur) so no legacy caller can produce a boxed/blurred text container.
  function textBacking(box, hex, pal, o) {
    o = o || {};
    const k = o.k == null ? 1 : o.k;
    const wb = waxBand({ left: box.x, right: box.x + box.w, baseY: box.y + box.h * 0.88, H: Math.max(12, box.h * 0.82) }, pal, {
      k,
      bandHex: o.bandHex,
      fgHex: hex || pal.c3,
      padL: 12,
      padR: 16,
      heightFrac: 0.72,
      belowFrac: 0.07,
      seed: o.seed,
      clipId: o.clipId,
    });
    const tr = o.transform ? ' transform="' + o.transform + '"' : '';
    return (wb.def ? '<defs>' + wb.def + '</defs>' : '') + '<g data-riso="glow" data-glow="text" aria-hidden="true"' + tr + '>' + wb.body + '</g>';
  }

  // Tag (2-A "Soft Pastel pill"): half-SH_OFF plate shadow (deep indigo on dark) + pastel tint + light crayon tooth
  // + soft 4B edge. box: the text box; o: { padX 24, padY 10, r (default pill), shOff (SH_OFF / 2), seed, id, edge }
  //
  // Dark pill tags (V5 W5-P2C pick "Tag O · Wax Underswoosh", gemini-v1/v5-redesign/reviews/w5-p2-tags/proto.js): a pale
  // ground fill mix(hue, paper2, .84), no outline, no strokes behind the text, and a pressure-tapered crayon swoosh
  // (7.4 -> 1 px) straddling the pill's bottom edge, its tail flicking up <= 6 px past the right end. Only real pills
  // get it (o.swoosh !== false, o.edge !== false, w >= 28, h >= 24, some padding): thin accent bars (S.tagBody h 0 /
  // w 2) and padless coins keep the Soft Pastel body below, so nothing sticks out under them.
  function tagSwooshOk(o, px, py, w, hh) {
    return o.swoosh !== false && o.edge !== false && w >= 28 && hh >= 24 && !(px === 0 && py === 0);
  }
  let tagUid = 0;
  function tagBodyDark(box, hex, pal, o, px, py) {
    const x = box.x - px, y = box.y - py, w = box.w + 2 * px, hh = box.h + 2 * py;
    const r = Math.min(o.r == null ? hh / 2 : o.r, hh / 2, w / 2);
    const seed = o.seed || seedOfBox(x, y, w, hh), pts = rrectPts(x, y, w, hh, r, 6), d = pathD(pts, true);
    const fillC = mixHex(hex, pal.paper2, 0.84), c = chalk(pal, hex, 0.08);
    const base = y + hh + 2, N = 40, top = [], bot = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, sx = x + w * (0.10 + 0.88 * u) + (u > 0.9 ? (u - 0.9) * 50 : 0);
      const sy = base - 1.2 * Math.sin(Math.PI * u) - (u > 0.9 ? Math.pow((u - 0.9) / 0.1, 2) * 6 : 0);
      const hw = 0.5 + 3.2 * Math.pow(1 - u, 0.6) * Math.min(1, u * 8 + 0.3);
      top.push([sx, sy - hw]); bot.push([sx, sy + hw]);
    }
    const sd = pathD(top.concat(bot.reverse()), true), cid = (o.id || 'rtg' + (++tagUid)) + '-sw';
    // Wax zig-zag over the pill box grown by 8 px, -60 deg, gap 2.0, op .9, stroke 2.4 (+ up to 1.2), clipped to the swoosh.
    const bx = x - 8, by = y - 8, bw = w + 16, bh = hh + 16, R = rng(seed + 51), ang = -60 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = bx + bw / 2, cy = by + bh / 2, rad = Math.hypot(bw, bh) / 2 + 10, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const gap = 2.0, wop = 0.9, sw = 2.4;
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * R())) {
      const a0 = -rad - 8 + R() * 10, z = rad + 8 - R() * 10;
      run.push(X(dir > 0 ? a0 : z, v), X(dir > 0 ? z : a0, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { zig += '<path d="' + pathD(run, false) + '" stroke-width="' + f(sw + R() * 1.2) + '" stroke-opacity="' + (wop * (0.8 + 0.4 * R())).toFixed(3) + '"/>'; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) zig += '<path d="' + pathD(run, false) + '" stroke-width="' + f(sw) + '" stroke-opacity="' + wop.toFixed(3) + '"/>';
    const swoosh = '<path d="' + sd + '" fill="' + c + '" fill-opacity="0.55"/><g data-tag-edge="swoosh" clip-path="url(#' + cid + ')" fill="none" stroke="' + c
      + '" stroke-linecap="round" stroke-linejoin="round">' + zig + '</g>';
    return { def: '<clipPath id="' + cid + '"><path d="' + sd + '"/></clipPath>',
      body: '<g data-riso="tag" data-tag="O">' + '<path d="' + d + '" fill="' + fillC + '"/>' + swoosh + '</g>', box: { x, y, w, h: hh }, fill: fillC };
  }
  function tagBody(box, hex, pal, o) {
    o = o || {};
    const dark = isDark(pal), h = chalk(pal, hex);
    const px = o.padX == null ? 24 : o.padX, py = o.padY == null ? 10 : o.padY;
    const x = box.x - px, y = box.y - py, w = box.w + 2 * px, hh = box.h + 2 * py;
    if (dark && tagSwooshOk(o, px, py, w, hh)) return tagBodyDark(box, hex, pal, o, px, py);
    const r = o.r == null ? hh / 2 : o.r, so = o.shOff == null ? SH_OFF / 2 : o.shOff;
    const seed = o.seed || seedOfBox(x, y, w, hh), pts = rrectPts(x, y, w, hh, r, 6), d = pathD(pts, true);
    const ps = plateShadow(d, pathD(pts.map((p) => [p[0] + so, p[1] + so]), true), { x0: x + so, y0: y + so, x1: x + w + so, y1: y + hh + so }, seed, pal, 4,
      { id: o.id ? o.id + '-sh' : undefined, maxGrain: o.maxGrain || 160 });
    const fillC = dark ? mixHex(h, pal.paper, 0.62) : mixHex(hex, pal.paper, 0.66);
    const cr = crayon(pts, hex, pal, { a: 0, op: 0.2, seed: seed + 3, mis: 0, maxFlecks: 60, clipId: o.id ? o.id + '-cr' : undefined });
    const edge = o.edge === false ? '' : draw('sketch', 'soft', pts, { paper: pal.paper, c: dark ? chalk(pal, hex, 0.1) : mixHex(hex, pal.ink, 0.35), w: 3, closed: true, exact: true, seed: seed + 5 });
    return { def: ps.def + cr.def, body: '<g data-riso="tag">' + ps.body + '<path d="' + d + '" fill="' + fillC + '"/>' + cr.body + edge + '</g>', box: { x, y, w, h: hh }, fill: fillC };
  }

  // Bar (3-C "wax strokes"): faint mute remainder + heavy wax per segment (3 px overlap) + 4B ticks under the bar.
  // segs: [{ f (0..1), hex }]; o: { ticks ([0, .5, 1] | false), seed, id }
  function barBody(x, y, w, h, segs, pal, o) {
    o = o || {};
    const dark = isDark(pal), seed = o.seed || seedOfBox(x, y, w, h), cid = (k) => (o.id ? o.id + '-' + k : undefined), rr = Math.min(6, h / 2);
    const rest = crayon(rrectPts(x, y, w, h, rr, 8), pal.mute, pal, { a: 0.10, op: 0.12, seed, mis: 0, maxFlecks: 40, clipId: cid('r') });
    let def = rest.def, body = rest.body, acc = 0;
    segs.forEach((sg, i) => {
      const fr = Math.max(0, Math.min(sg.f, 1 - acc)), pw = w * fr;
      if (pw >= 2) {
        const cr = crayon(rrectPts(x + w * acc, y, pw + (i < segs.length - 1 ? 3 : 0), h, rr, 6), sg.hex, pal,
          { a: dark ? 0.32 : 0.30, op: 0.66, gap: 3.6, seed: seed + i * 9 + 1, mis: 2, maxFlecks: 140, clipId: cid('s' + i) });
        def += cr.def; body += cr.body;
      }
      acc += fr;
    });
    const ticks = o.ticks === false ? [] : (o.ticks || [0, 0.5, 1]);
    ticks.forEach((q, j) => { body += draw('sketch', 'soft', [[x + w * q, y + h + 6], [x + w * q, y + h + 18]], { paper: pal.paper, c: pal.mute, w: 2.5, exact: true, seed: seed + 20 + j }); });
    return { def, body: '<g data-riso="bar">' + body + '</g>', box: { x, y, w, h: h + (ticks.length ? 18 : 0) } };
  }

  // Table rules (3-C "tab rows"): heavier 4B rule under the header + a crayon accent bar per data row + 4B row rules.
  // T: { x, y, colW: number[], rowH, rows (incl. header row), header (bool), rowHex: [hex | null per row] }
  function tableRules(T, pal, o) {
    o = o || {};
    const W = T.colW.reduce((a, b) => a + b, 0), seed = o.seed || 450, cid = (k) => (o.id ? o.id + '-' + k : undefined);
    const ruleC = isDark(pal) ? mixHex(pal.ink, pal.mute, 0.25) : pal.ink;
    const pen4b = (pts, c, w, sd) => draw('sketch', 'soft', pts, { paper: pal.paper, c, w, exact: true, seed: sd });
    let def = '', body = '';
    const r0 = T.header ? 1 : 0;
    if (T.header) body += pen4b([[T.x + 6, T.y + T.rowH - 4], [T.x + W - 6, T.y + T.rowH - 4]], ruleC, 4, seed);
    const barH = Math.max(10, T.rowH - 28), barY = (T.rowH - barH) / 2;
    for (let r = r0; r < T.rows; r++) {
      const hex = T.rowHex && T.rowHex[r];
      if (hex) {
        const cr = crayon(rrectPts(T.x + 8, T.y + r * T.rowH + barY, 12, barH, 3, 5), hex, pal, { a: 0.85, op: 0.5, seed: seed + 10 + r, mis: 0, maxFlecks: 16, clipId: cid('a' + r), noNightDim: true });
        def += cr.def; body += cr.body;
      }
      if (r < T.rows - 1) body += pen4b([[T.x + (hex ? 34 : 12), T.y + (r + 1) * T.rowH], [T.x + W - 12, T.y + (r + 1) * T.rowH]], pal.mute, 2, seed + 20 + r);
    }
    return { def, body: '<g data-riso="table">' + body + '</g>' };
  }

  const API = {
    DEEP, CREAM, SH_OFF, VARIANTS, ROSE_FOCUS, ROSE_EQ_ACCENTS,
    rng, f, hex2rgb, mixHex, relLuminance, wcagContrast, bandContrast, smooth, hashStr, noiseFn, resample, arcLen, splitPolylineByDash, normals, displace, pathD, openLoop, extendEnds, ribbon, dashSeq, strands,
    draw, chalk, deepPaper, handPal, plateShadow, boxShadow, rrectD, plotFill, stockBase, stockTexture, stockPattern, stockRects, plotGround, edges,
    blobPts, cell, pip, crayon, dotPatch, rrectPts, GLOW_RUNGS, GLOW_REACH, GLOW_HYBRID, GLOW_REACH_OF, GLOW_RECIPES, CLASS_SCALE, textGlowScale, textGlowOp, glowFilterId, glowFilterDef, shimmerSvg, rosePenFor, shadowPink, eqAccentFor, glowReach, glowRungs, litInk, glowLadder, focusMark, textBacking, tagBody, barBody, tableRules, waxBandPts, waxBand, taperLine, focusHeroTxt, heroTxt, fitHero, textWidth, pencilizeHandText, paintPastelBg, figWeight, spreadTicks, placeLabel,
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
