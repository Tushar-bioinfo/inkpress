(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  // tissueSpecimen (W4-A V5): seeded multi-crypt riso H&E slide (rose stain inks on every theme, a lit slide on a
  // deep mat at night) + optional immune niche (warm-glass veil, one pip per in-ring T cell, dashed ring) with every
  // readout outside the patch: radius tag + dimLine in a top band, L-shaped stage-micrometer rulers, a scale bar and
  // an INSIDE NICHE composition panel (LOD l) or a stain key column (histo, LOD l).
  // The specimen is built once per seed in canonical 600 px space and stored 0..1, so every count is LOD-invariant.

  const M = () => Ink.micro;
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const TAU = Math.PI * 2;
  const SPX = 600;
  const REG = { wobble: 0, off: false, reg: true };
  const H_VEC = [0.65, 0.70, 0.29];
  const E_VEC = [0.07, 0.99, 0.11];
  const DEFAULT_PARTS = ['specimen', 'niche', 'network', 'scale', 'pips', 'annotations'];
  const DEFAULT_LABELS = {
    tcell: 'T cell', mac: 'macrophage', fibro: 'fibroblast', epi: 'epithelium', lumen: 'lumen', goblet: 'goblet cell',
    nucleus: 'nucleus', lymph: 'lymphocyte', rbc: 'red cell', slide: 'H&E slide', niche: 'inside niche', radius: 'r',
  };

  // ---------- geometry helpers ----------
  function lcg(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function ell(cx, cy, rx, ry, ang, n) {
    const c = Math.cos(ang), s = Math.sin(ang), out = [], k = n || 14;
    for (let i = 0; i < k; i++) {
      const t = (TAU * i) / k, x = rx * Math.cos(t), y = ry * Math.sin(t);
      out.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return out;
  }
  function kidney(cx, cy, r, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (let i = 0; i < 16; i++) {
      const th = (TAU * i) / 16, ind = Math.cos(th) > 0.2 ? 0.4 * Math.cos(th) : 0, q = r * (1 - ind);
      const x = q * Math.cos(th) * 0.95, y = q * Math.sin(th) * 1.15;
      pts.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return pts;
  }
  function spindle(cx, cy, rx, ry, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (let i = 0; i < 12; i++) {
      const th = (TAU * i) / 12, tp = Math.pow(Math.abs(Math.sin(th)), 0.7);
      const x = rx * Math.cos(th), y = ry * Math.sin(th) * (0.45 + 0.55 * tp);
      pts.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return pts;
  }
  function mixHex(a, b, t) {
    const pa = parseInt(String(a).slice(1), 16), pb = parseInt(String(b).slice(1), 16);
    return '#' + [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t).toString(16).padStart(2, '0')).join('');
  }
  const centroid = (pts) => pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length], [0, 0]);
  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (const q of pts) { b.x0 = Math.min(b.x0, q[0]); b.y0 = Math.min(b.y0, q[1]); b.x1 = Math.max(b.x1, q[0]); b.y1 = Math.max(b.y1, q[1]); }
    return b;
  }
  function segDist(x, y, A, B) {
    const bx = B[0] - A[0], by = B[1] - A[1], l2 = bx * bx + by * by;
    const t = l2 > 0 ? clamp(((x - A[0]) * bx + (y - A[1]) * by) / l2, 0, 1) : 0;
    return Math.hypot(x - A[0] - t * bx, y - A[1] - t * by);
  }
  function inPoly(x, y, pts) {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }
  const polyEdgeDist = (x, y, pts) => pts.reduce((d, q, i) => Math.min(d, segDist(x, y, q, pts[(i + 1) % pts.length])), Infinity);
  function lobed(c, er, et, A, B, Rr) {
    const ph = Rr() * TAU, ph2 = Rr() * TAU, amp = 0.07 + Rr() * 0.07, out = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU, q = 1 + amp * Math.sin(2 * a + ph) + 0.05 * Math.sin(3 * a + ph2);
      out.push([c[0] + er[0] * A * Math.cos(a) * q + et[0] * B * Math.sin(a) * q, c[1] + er[1] * A * Math.cos(a) * q + et[1] * B * Math.sin(a) * q]);
    }
    return out;
  }

  // ---------- canonical specimen (seeded; built once per seed in 600 px space, stored 0..1) ----------
  const SP = {};
  function spec(seed) {
    if (SP[seed]) return SP[seed];
    const W = SPX, H = SPX, R = lcg(seed * 2207 + 101);
    const crypts = [];
    function makeCrypt(cx, cy, R0, asp, rot) {
      const g = { cx, cy, R: R0, asp, rot, er: R0 * asp * 1.08, p1: R() * TAU, p2: R() * TAU, p3: R() * TAU, lf: 0.3 + R() * 0.07 };
      const cr = Math.cos(rot), sr = Math.sin(rot);
      g.rM = (t) => g.R * (1 + 0.045 * Math.sin(3 * t + g.p1) + 0.03 * Math.sin(5 * t + g.p2));
      g.rL = (t) => g.R * g.lf * (1 + 0.14 * Math.sin(4 * t + g.p3) + 0.07 * Math.sin(7 * t + g.p1));
      g.T = (q) => { const x = q[0] * asp, y = q[1]; return [cx + x * cr - y * sr, cy + x * sr + y * cr]; };
      g.inv = (x, y) => { const dx = x - cx, dy = y - cy, u = (dx * cr + dy * sr) / asp, v = -dx * sr + dy * cr; return { rho: Math.hypot(u, v), th: Math.atan2(v, u) }; };
      g.polar = (rho, t) => g.T([rho * Math.cos(t), rho * Math.sin(t)]);
      const ring = (fn) => { const out = []; for (let i = 0; i < 96; i++) { const t = (i / 96) * TAU; out.push(g.polar(fn(t), t)); } return out; };
      g.membrane = ring(g.rM);
      g.lumen = ring(g.rL);
      return g;
    }
    crypts.push(makeCrypt(W * 0.5 + (R() - 0.5) * 16, H * 0.5 + (R() - 0.5) * 16, 122, 1.06, R() * Math.PI));
    for (const r0 of [98, 94, 90, 86, 82, 78, 76, 72, 70, 66, 64, 60, 58, 54, 50, 46, 44, 40]) {
      if (crypts.length >= 9) break;
      for (let t = 0; t < 6000; t++) {
        const asp = 1 + R() * 0.3, R0 = r0 * (0.95 + R() * 0.1), er = R0 * asp * 1.08;
        const cx = er + 9 + R() * (W - 2 * (er + 9)), cy = er + 9 + R() * (H - 2 * (er + 9));
        if (crypts.every((g) => Math.hypot(cx - g.cx, cy - g.cy) > er + g.er + 15)) { crypts.push(makeCrypt(cx, cy, R0, asp, R() * Math.PI)); break; }
      }
    }
    for (const g of crypts) {
      g.nuclei = []; g.mucin = []; g.borders = [];
      const n = Math.max(18, Math.round((TAU * g.R * 0.68) / 14));
      for (let i = 0; i < n; i++) {
        const t = ((i + (R() - 0.5) * 0.3) / n) * TAU, rl = g.rL(t), rm = g.rM(t), dep = rm - rl;
        const erv = [Math.cos(t), Math.sin(t)], etv = [-Math.sin(t), Math.cos(t)];
        const goblet = R() < 0.24;
        const fr = goblet ? 0.84 : 0.7 + (R() - 0.5) * 0.12, A = Math.min(14, Math.max(7.5, dep * 0.21)) * (goblet ? 0.72 : 1), B = 4.3 + R() * 1.2;
        const cC = [(rl + dep * fr) * erv[0], (rl + dep * fr) * erv[1]];
        const pts = lobed(cC, erv, etv, A, B, R).map(g.T);
        const spots = [[cC[0] + erv[0] * A * 0.35, cC[1] + erv[1] * A * 0.35], [cC[0] - erv[0] * A * 0.3, cC[1] - erv[1] * A * 0.3]].map(g.T);
        g.nuclei.push({ pts, spots, c: g.T(cC), goblet, t });
        if (goblet) {
          const mc = [(rl + dep * 0.4) * erv[0], (rl + dep * 0.4) * erv[1]];
          g.mucin.push(lobed(mc, erv, etv, Math.max(7, dep * 0.17), 5.6, R).map(g.T));
        }
        const tb = ((i + 0.5) / n) * TAU;
        g.borders.push([g.polar(g.rL(tb) + 2, tb), g.polar(g.rM(tb) - 2, tb)]);
      }
    }
    const cryptGap = (x, y) => crypts.reduce((m, g) => { const q = g.inv(x, y); return Math.min(m, q.rho - g.rM(q.th)); }, 1e9);
    const nearest = (x, y) => crypts.reduce((best, g) => { const d = Math.hypot(x - g.cx, y - g.cy) - g.er; return d < best.d ? { d, g } : best; }, { d: 1e9, g: null }).g;
    const tangent = (x, y) => { const g = nearest(x, y); return Math.atan2(y - g.cy, x - g.cx) + Math.PI / 2; };
    const inSlide = (x, y, m) => x > m && x < W - m && y > m && y < H - m;
    let cap = { x: W / 2, y: 20, c: -1 };
    for (let y = 30; y < H - 30; y += 6) for (let x = 30; x < W - 30; x += 6) {
      const c = Math.min(cryptGap(x, y), x - 10, W - 10 - x, y - 10, H - 10 - y);
      if (c > cap.c) cap = { x, y, c };
    }
    const ca = tangent(cap.x, cap.y), cL = Math.min(34, cap.c * 1.2);
    const rbc = [];
    for (let k = -1.5; k <= 1.5; k += 1) {
      const x = cap.x + (Math.cos(ca) * k * cL) / 2.1, y = cap.y + (Math.sin(ca) * k * cL) / 2.1, pts = [];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; pts.push([x + Math.cos(ca) * 5.6 * Math.cos(a) - Math.sin(ca) * 4.6 * Math.sin(a), y + Math.sin(ca) * 5.6 * Math.cos(a) + Math.cos(ca) * 4.6 * Math.sin(a)]); }
      rbc.push(pts);
    }
    const ob = { x: cap.x, y: cap.y, r: cL / 2 + 22 };
    const inOb = (x, y, pad) => Math.hypot(x - ob.x, y - ob.y) < ob.r + (pad || 0);
    const fibro = [];
    for (let t = 0; t < 6000 && fibro.length < 40; t++) {
      const x = R() * W, y = R() * H;
      if (!inSlide(x, y, 22) || cryptGap(x, y) < 10 || inOb(x, y, 8)) continue;
      if (fibro.some((s) => Math.hypot(x - s.x, y - s.y) < 26)) continue;
      const a = tangent(x, y) + (R() - 0.5) * 0.6, L = 24 + R() * 10, Wd = 4.6 + R() * 1.2, c2 = Math.cos(a), s2 = Math.sin(a), pts = [];
      for (let i = 0; i < 14; i++) { const u = (i / 14) * TAU, lx = (L / 2) * Math.cos(u), ly = (Wd / 2) * Math.sin(u) * (0.55 + 0.45 * Math.abs(Math.sin(u))); pts.push([x + lx * c2 - ly * s2, y + lx * s2 + ly * c2]); }
      if (pts.some((q) => cryptGap(q[0], q[1]) < 5)) continue;
      fibro.push({ x, y, pts });
    }
    const lymph = [];
    for (let t = 0; t < 9000 && lymph.length < 150; t++) {
      const x = R() * W, y = R() * H, r = 4.4 + R() * 1.6;
      if (!inSlide(x, y, 12) || cryptGap(x, y) < 8 || inOb(x, y)) continue;
      if (lymph.some((s) => Math.hypot(x - s.x, y - s.y) < Math.max(13, r + s.r + 3))) continue;
      if (fibro.some((s) => Math.hypot(x - s.x, y - s.y) < 19 || (Math.hypot(x - s.x, y - s.y) < 30 && (inPoly(x, y, s.pts) || polyEdgeDist(x, y, s.pts) < r + 2.5)))) continue;
      const ph = R() * TAU, amp = 0.08 + R() * 0.08, pts = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + ph, q = r * (1 + amp * Math.sin(2 * a + ph)); pts.push([x + q * Math.cos(a), y + q * Math.sin(a)]); }
      lymph.push({ x, y, r, pts });
    }
    const fibres = [];
    for (let t = 0; t < 3000 && fibres.length < 44; t++) {
      const x = R() * W, y = R() * H;
      if (!inSlide(x, y, 10) || cryptGap(x, y) < 6) continue;
      const a = tangent(x, y) + (R() - 0.5) * 0.4, L = 34 + R() * 40, ph = R() * TAU, pts = [];
      for (let i = 0; i <= 12; i++) { const s = (i / 12) * L - L / 2, w = 2.4 * Math.sin(s / 9 + ph); pts.push([x + Math.cos(a) * s - Math.sin(a) * w, y + Math.sin(a) * s + Math.cos(a) * w]); }
      if (pts.some((q) => !inSlide(q[0], q[1], 5) || cryptGap(q[0], q[1]) < 4)) continue;
      fibres.push({ pts, op: 0.18 + R() * 0.16, w: 1 + R() * 0.6 });
    }
    const nz = (q) => [q[0] / W, q[1] / H], nzA = (a) => a.map(nz);
    return (SP[seed] = {
      seed,
      crypts: crypts.map((g) => ({
        cx: g.cx / W, cy: g.cy / H, R: g.R / W, er: g.er / W, membrane: nzA(g.membrane), lumen: nzA(g.lumen), lc: nz(centroid(g.lumen)),
        nuclei: g.nuclei.map((q) => ({ pts: nzA(q.pts), spots: nzA(q.spots), c: nz(q.c), goblet: q.goblet })),
        mucin: g.mucin.map(nzA), borders: g.borders.map(nzA),
      })),
      gap: (x, y) => cryptGap(x * W, y * H) / W,
      cap: { x: cap.x / W, y: cap.y / H, a: ca, L: cL / W, wall: 8 / W, rbc: rbc.map(nzA), obst: { x: ob.x / W, y: ob.y / H, r: ob.r / W } },
      fibro: fibro.map((q, i) => ({ id: i, cx: q.x / W, cy: q.y / H, pts: nzA(q.pts) })),
      lymph: lymph.map((q, i) => ({ id: i, cx: q.x / W, cy: q.y / H, r: q.r / W, pts: nzA(q.pts) })),
      fibres: fibres.map((q) => ({ pts: nzA(q.pts), op: q.op, w: q.w })),
    });
  }

  // ---------- niche morphology (once per (seed, radius, span); s / m / l share one result) ----------
  const NICHE = {
    tR: 0.0135, tRing: 0.026, macRing: 0.042, tt: 0.040, mm: 0.080, mt: 0.056, fl: 0.032,
    tGap: 0.027, macGap: 0.038, tFib: 0.023, macFibC: 0.062, macFib: 0.036, macR: 0.028,
    tGuide: 0.024, macGuide: 0.04, lGuide: 0.014, lRing: 0.026, fibRing: 0.03, fibGuide: 0.03,
    edge: 0.014, settle: 0.03, nMac: 2, macSpread: 0.18,
  };
  const guidesOf = (qx, qy, rN) => [[[qx, qy], [qx + rN, qy]], [[qx, 0], [qx, qy]], [[qx + rN, 0], [qx + rN, qy]]];
  const guideDist = (G, x, y) => G.reduce((d, s) => Math.min(d, segDist(x, y, s[0], s[1])), Infinity);
  function cellFree(sp, x, y, r, gapMin, fibC, fibE, obPad) {
    if (x < r + NICHE.edge || x > 1 - r - NICHE.edge || y < r + NICHE.edge || y > 1 - r - NICHE.edge) return false;
    if (sp.gap(x, y) < gapMin) return false;
    const ob = sp.cap.obst;
    if (Math.hypot(x - ob.x, y - ob.y) < ob.r + obPad) return false;
    for (const f of sp.fibro) {
      const d = Math.hypot(x - f.cx, y - f.cy);
      if (d < fibC) return false;
      if (d < 0.08 && (inPoly(x, y, f.pts) || polyEdgeDist(x, y, f.pts) < fibE)) return false;
    }
    return true;
  }
  function settle(x0, y0, ok, maxR) {
    if (ok(x0, y0)) return [x0, y0];
    for (let rho = 0.004; rho <= maxR + 1e-9; rho += 0.004) {
      const n = Math.max(8, Math.ceil((TAU * rho) / 0.004));
      for (let k = 0; k < n; k++) {
        const a = -Math.PI / 2 + (TAU * k) / n, x = x0 + rho * Math.cos(a), y = y0 + rho * Math.sin(a);
        if (ok(x, y)) return [x, y];
      }
    }
    return null;
  }
  const MO = {};
  function morphOf(sp, radiusUm, maxUm) {
    const key = [sp.seed, radiusUm, maxUm].join('|');
    if (MO[key]) return MO[key];
    const N = NICHE, spanUm = maxUm * 2.27;
    const rNorm = clamp(radiusUm / spanUm, 0.06, 0.46), lo = rNorm + 0.035, hi = 1 - rNorm - 0.035;
    const g0 = sp.crypts[0];
    const qx = clamp(g0.lc[0], lo, hi), qy = clamp(g0.lc[1], lo, hi);
    const dq = (x, y) => Math.hypot(x - qx, y - qy);
    const G = guidesOf(qx, qy, rNorm);
    const rm = lcg(sp.seed * 131 + 7), cand = [];
    for (let u = 0.005; u < 1; u += 0.01) for (let v = 0.005; v < 1; v += 0.01) {
      if (dq(u, v) > rNorm - N.macRing || guideDist(G, u, v) < N.macGuide) continue;
      if (cellFree(sp, u, v, N.macR, N.macGap, N.macFibC, N.macFib, 0.012)) cand.push([u, v, rm()]);
    }
    cand.sort((a, b) => a[2] - b[2]);
    const macs = [];
    for (const sep of [N.macSpread, N.mm]) for (const [u, v, h] of cand) {
      if (macs.length >= N.nMac) break;
      if (macs.every((o) => Math.hypot(u - o.cx, v - o.cy) >= sep)) macs.push({ cx: u, cy: v, ang: h * TAU, inRing: true });
    }
    const tCells = [], lymphOut = [];
    for (const c of sp.lymph) {
      const d = dq(c.cx, c.cy);
      if (d <= rNorm) {
        const ok = (x, y) => dq(x, y) <= rNorm - N.tRing && guideDist(G, x, y) >= N.tGuide &&
          cellFree(sp, x, y, N.tR, N.tGap, N.fl, N.tFib, 0) &&
          macs.every((o) => Math.hypot(x - o.cx, y - o.cy) >= N.mt) && tCells.every((o) => Math.hypot(x - o.cx, y - o.cy) >= N.tt);
        const at = settle(c.cx, c.cy, ok, N.settle);
        if (at) tCells.push({ id: c.id, cx: at[0], cy: at[1], r: N.tR, dist: dq(at[0], at[1]), inRing: true });
      } else if (d >= rNorm + N.lRing && guideDist(G, c.cx, c.cy) >= N.lGuide && macs.every((o) => Math.hypot(c.cx - o.cx, c.cy - o.cy) >= N.mt)) {
        lymphOut.push(c);
      }
    }
    const fibroKeep = sp.fibro.filter((f) => Math.abs(dq(f.cx, f.cy) - rNorm) >= N.fibRing && guideDist(G, f.cx, f.cy) >= N.fibGuide);
    const nT = tCells.length, nMac = macs.length, nFibro = fibroKeep.filter((f) => dq(f.cx, f.cy) <= rNorm).length;
    const nEpi = sp.crypts.reduce((s, g) => s + g.nuclei.filter((q) => dq(q.c[0], q.c[1]) <= rNorm).length, 0);
    return (MO[key] = { qx, qy, rNorm, spanUm, tCells, macs, lymphOut, fibroKeep, nT, nMac, nFibro, nEpi, nTotal: nT + nMac + nFibro + nEpi });
  }

  // ---------- H / E channels (48x48 rasters of the same canonical specimen that is drawn) ----------
  const CH_CACHE = {};
  function tissueChannels(opts) {
    const o = opts || {};
    const N = o.gridSize || 48;
    const seed = o.seed != null ? o.seed : 7;
    const stain = o.stain || 'he';
    const cacheKey = `${seed}|${stain}|${N}`;
    if (CH_CACHE[cacheKey]) return CH_CACHE[cacheKey];
    const sp = spec(seed);
    const mixOd = (h, e) => [0, 1, 2].map((i) => Number((h * H_VEC[i] + e * E_VEC[i]).toFixed(3)));
    const hit = (h, e, region) => ({ hConc: h, eConc: e, region, od: mixOd(h, e) });
    const inB = (b, u, v) => u >= b.x0 && u <= b.x1 && v >= b.y0 && v <= b.y1;
    const nucB = sp.crypts.map((g) => g.nuclei.map((q) => bbox(q.pts)));
    const mucB = sp.crypts.map((g) => g.mucin.map((q) => bbox(q)));
    const BK = 20, bucket = [];
    for (const c of sp.lymph) {
      const rr = c.r * 1.35;
      for (let by = Math.floor((c.cy - rr) * BK); by <= Math.floor((c.cy + rr) * BK); by++) for (let bx = Math.floor((c.cx - rr) * BK); bx <= Math.floor((c.cx + rr) * BK); bx++) {
        const key = by * 64 + bx;
        (bucket[key] || (bucket[key] = [])).push(c);
      }
    }
    const samplePixel = (u, v) => {
      for (const c of bucket[Math.floor(v * BK) * 64 + Math.floor(u * BK)] || []) {
        const rr = c.r * 1.35;
        if (Math.abs(u - c.cx) <= rr && Math.abs(v - c.cy) <= rr && Math.hypot(u - c.cx, v - c.cy) <= rr) return hit(0.94, 0.12, 'lymphocyte');
      }
      for (let gi = 0; gi < sp.crypts.length; gi++) {
        const g = sp.crypts[gi];
        if (Math.hypot(u - g.cx, v - g.cy) > g.er * 1.15) continue;
        if (inPoly(u, v, g.lumen)) return { hConc: 0, eConc: 0.02, region: 'lumen', od: [0.01, 0.02, 0.01] };
        if (inPoly(u, v, g.membrane)) {
          for (let i = 0; i < g.nuclei.length; i++) if (inB(nucB[gi][i], u, v) && inPoly(u, v, g.nuclei[i].pts)) return hit(0.88, 0.22, 'nucleus');
          for (let i = 0; i < g.mucin.length; i++) if (inB(mucB[gi][i], u, v) && inPoly(u, v, g.mucin[i])) return hit(0.08, 0.14, 'goblet');
          return hit(0.08, 0.66, 'epithelium');
        }
      }
      for (const f of sp.fibro) {
        if (Math.hypot(u - f.cx, v - f.cy) < 0.04 && inPoly(u, v, f.pts)) return hit(0.72, 0.28, 'fibroblast');
      }
      for (const rb of sp.cap.rbc) if (inPoly(u, v, rb)) return hit(0.05, 0.82, 'rbc');
      return hit(0.04, 0.28, 'stroma');
    };
    const hGrid = [], eGrid = [], step = 1 / N;
    for (let r = 0; r < N; r++) {
      const hr = [], er = [];
      for (let c = 0; c < N; c++) {
        let hSum = 0, eSum = 0;
        for (const dy of [-0.22, 0.22]) for (const dx of [-0.22, 0.22]) {
          const s = samplePixel(clamp((c + 0.5 + dx) * step, 0.001, 0.999), clamp((r + 0.5 + dy) * step, 0.001, 0.999));
          hSum += s.hConc; eSum += s.eConc;
        }
        hr.push(Number((hSum / 4).toFixed(2)));
        er.push(Number((eSum / 4).toFixed(2)));
      }
      hGrid.push(hr); eGrid.push(er);
    }
    return (CH_CACHE[cacheKey] = { specimen: sp, hGrid, eGrid, samplePixel, H_VEC, E_VEC, N });
  }

  /** Flat 5-step H or E concentration raster on a solid paper base, optional c3 active-cell frame. */
  const MAP_STEPS = [0, 0.16, 0.34, 0.56, 0.80];
  function drawRasterMap(S, box, grid, cTok, opts) {
    const o = opts || {};
    const prog = o.prog != null ? clamp(o.prog, 0, 1) : 1;
    const a = o.a != null ? clamp(o.a, 0, 1) : 1;
    const N = grid.length, cw = box.w / N, ch = box.h / N;
    const buckets = [[], [], [], [], []];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const k = clamp(Math.round(grid[r][c] * prog * 4), 0, 4);
      if (k === 0) continue;
      const x0 = (box.x + c * cw).toFixed(1), y0 = (box.y + r * ch).toFixed(1), wS = (cw + 0.3).toFixed(1), hS = (ch + 0.3).toFixed(1);
      buckets[k].push(`M${x0},${y0}h${wS}v${hS}h-${wS}Z`);
    }
    let activeBox = null;
    const m = M();
    m.withReg(S, () => {
      const base = m.isDark(S) ? 'paper2' : 'paper';
      m.rectSharp(S, box.x, box.y, box.w, box.h, { c: base, fc: base, fill: 'solid', fillAlpha: 1, w: 0, a });
      for (let k = 1; k < 5; k++) if (buckets[k].length) S.path(buckets[k].join(''), { c: cTok, fc: cTok, fill: 'solid', fillAlpha: MAP_STEPS[k], w: 0, a });
      m.rectSharp(S, box.x, box.y, box.w, box.h, { c: 'ink', fill: null, w: m.w(S, 'guide'), a });
      if (o.active && a > 0.01) {
        const ac = clamp(Math.floor(o.active[0] * N), 0, N - 1), ar = clamp(Math.floor(o.active[1] * N), 0, N - 1);
        const side = Math.max(cw * 3, 20), fx = box.x + (ac + 0.5) * cw - side * 0.5, fy = box.y + (ar + 0.5) * ch - side * 0.5;
        activeBox = { x: fx, y: fy, w: side, h: side };
        m.rectSharp(S, fx, fy, side, side, { c: o.activeC || 'c3', fill: null, w: m.w(S, 3), a });
      }
    });
    return { box, active: activeBox };
  }

  /** 12x12 crop of the 48x48 H raster centred on a prominent nucleus, quantized to 1 decimal. */
  function findNucleusCrop(ch, cropSize) {
    const size = cropSize || 12, h = ch.hGrid, N = h.length, half = Math.floor(size / 2);
    let bestR = Math.floor(N * 0.25), bestC = Math.floor(N * 0.25), bestScore = -1;
    for (let r = half + 1; r < N - half - 1; r++) for (let c = half + 1; c < N - half - 1; c++) {
      const v = h[r][c], sc = v * 2 + (h[r][c - 1] + h[r][c + 1]) * 0.5 - (h[r][c - 3] + h[r][c + 3]) * 0.75;
      if (v > 0.65 && sc > bestScore) { bestScore = sc; bestR = r; bestC = c; }
    }
    const r0 = clamp(bestR - half, 0, N - size), c0 = clamp(bestC - half, 0, N - size), crop = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) row.push(Number(h[r0 + r][c0 + c].toFixed(1)));
      crop.push(row);
    }
    return { crop, r0, c0, size, normBox: { x: c0 / N, y: r0 / N, w: size / N, h: size / N } };
  }

  // ---------- central-crypt anatomy (epithelium window, one columnar nucleus, three teaching spots) ----------
  const ANAT = {};
  function anatomy(seed) {
    if (ANAT[seed]) return ANAT[seed];
    const sp = spec(seed), ch = tissueChannels({ seed, gridSize: 48 }), g = sp.crypts[0];
    const [lx, ly] = g.lc, ang = (q) => Math.atan2(q[1] - g.cy, q[0] - g.cx);
    const win = (pts) => pts.filter((q) => Math.abs(ang(q)) <= 0.34);
    const eb = bbox(win(g.lumen).concat(win(g.membrane)));
    let best = null, bestA = Infinity;
    for (const q of g.nuclei) {
      if (q.goblet) continue;
      const a = Math.abs(ang(q.c));
      if (a < bestA && ch.samplePixel(q.c[0], q.c[1]).region === 'nucleus') { bestA = a; best = q; }
    }
    if (!best) best = g.nuclei[0];
    const nb = bbox(best.pts), nc = best.c;
    const dx = nc[0] - lx, dy = nc[1] - ly;
    // cytoplasm: walk from the lumen rim toward the nucleus until the raster says epithelium
    let cyto = [lx + dx * 0.55, ly + dy * 0.55];
    for (const f of [0.55, 0.5, 0.6, 0.45, 0.65, 0.4, 0.7]) {
      const q = [lx + dx * f, ly + dy * f];
      if (ch.samplePixel(q[0], q[1]).region === 'epithelium') { cyto = q; break; }
    }
    const side = Math.max(0.2, (eb.x1 + 0.07) - (lx - 0.01));
    const u0 = clamp(lx - 0.01, 0, 1 - side), v0 = clamp(ly - side / 2, 0, 1 - side);
    return (ANAT[seed] = {
      epi: { u0: eb.x0, v0: eb.y0, u1: eb.x1, v1: eb.y1 },
      nucleus: { u0: nb.x0, v0: nb.y0, u1: nb.x1, v1: nb.y1 },
      spots: { lumen: [lx + dx * 0.12, ly + dy * 0.12], cyto, nucleus: [nc[0], nc[1]] },
      patch: { u0, v0, u1: u0 + side, v1: v0 + side },
    });
  }

  // ---------- options ----------
  function resolveParts(p) {
    const set = new Set(Array.isArray(p.parts) ? p.parts : DEFAULT_PARTS);
    if (p.niche === false) set.delete('niche');
    if (p.pips === false) set.delete('pips');
    if (p.showNetwork === false) set.delete('network');
    if (p.showScale === false) set.delete('scale');
    if (p.showAnnotations === false) set.delete('annotations');
    return set;
  }

  // ---------- layout (pure; shared by draw and tissueFrame so camera anchors match the drawing) ----------
  function layoutOf(box, lod, nicheOn) {
    if (lod === 's') {
      const side = Math.max(10, Math.min(box.w, box.h) - 32);
      return { kind: 's', tBox: { x: box.x + (box.w - side) / 2, y: box.y + (box.h - side) / 2, w: side, h: side } };
    }
    if (lod === 'm') {
      const pad = 22, topH = 78, botH = 76;
      const side = Math.max(40, Math.floor(Math.min(box.h - pad * 2 - topH - botH, box.w - pad * 2)));
      return { kind: 'm', pad, tBox: { x: box.x + (box.w - side) / 2, y: box.y + pad + topH, w: side, h: side } };
    }
    if (!nicheOn) {
      const pad = 44, botH = 92, gap = 64, keyW = Math.min(330, Math.max(260, box.w * 0.3));
      const side = Math.max(60, Math.floor(Math.min(box.h - pad * 2 - botH, box.w - pad * 2 - gap - keyW)));
      const totalW = side + gap + keyW, x0 = box.x + Math.round((box.w - totalW) / 2);
      const y0 = box.y + Math.round((box.h - side - botH) / 2);
      return { kind: 'slide', gap, keyW, tBox: { x: x0, y: y0, w: side, h: side } };
    }
    const compact = box.w < 1100;
    const pad = compact ? 24 : 34, topH = 124, botH = 98;
    const leftW = compact ? 114 : 128, gapP = compact ? 38 : 64;
    const minPW = compact ? 368 : 460, maxSide = compact ? 440 : 580;
    const side = Math.max(60, Math.floor(Math.min(maxSide, box.h - pad * 2 - topH - botH, box.w - pad * 2 - leftW - gapP - minPW)));
    const pw = Math.min(compact ? 380 : 520, box.w - pad * 2 - leftW - side - gapP);
    const totalW = leftW + side + gapP + pw, totalH = topH + side + botH;
    const xO = box.x + Math.round((box.w - totalW) * 0.5), yO = box.y + Math.round((box.h - totalH) * 0.5);
    return { kind: 'niche', compact, gapP, pw, tBox: { x: xO + leftW, y: yO + topH, w: side, h: side } };
  }

  function tissueFrame(box, opts) {
    const o = opts || {};
    const lod = o.lod || 'm';
    const seed = o.seed != null ? Number(o.seed) : 7;
    const L = layoutOf(box, lod, o.niche !== false);
    const tBox = L.tBox, an = anatomy(seed);
    const toXY = (u, v) => [tBox.x + u * tBox.w, tBox.y + v * tBox.h];
    const uvBox = (b) => ({ x: tBox.x + b.u0 * tBox.w, y: tBox.y + b.v0 * tBox.h, w: (b.u1 - b.u0) * tBox.w, h: (b.v1 - b.v0) * tBox.h });
    const spot = (uv) => { const [x, y] = toXY(uv[0], uv[1]); return { u: uv[0], v: uv[1], x, y, cx: x, cy: y, r: 6 }; };
    return {
      lod, layout: L.kind, tBox,
      specimen: { x: tBox.x, y: tBox.y, w: tBox.w, h: tBox.h },
      patch: uvBox(an.patch), patchUV: Object.assign({}, an.patch),
      epithelium: uvBox(an.epi), nucleus: uvBox(an.nucleus),
      spots: { lumen: spot(an.spots.lumen), cyto: spot(an.spots.cyto), nucleus: spot(an.spots.nucleus) },
      toXY,
    };
  }

  // ---------- stage-safe primitive wrappers (the Node mock recorder has no riso primitives) ----------
  const fnOf = (S, k) => S && typeof S[k] === 'function';
  const dark = (S) => Boolean(S && S.pal && S.pal.dark);
  const deepTok = (S) => (M().isRiso(S) ? 'deep' : 'ink');
  function cellX(S, pts, o) {
    if (fnOf(S, 'cell')) return S.cell(pts, o);
    S.poly(pts, Object.assign({ c: o.lc || o.c, fc: o.c, fill: 'solid', fillAlpha: o.fillAlpha != null ? o.fillAlpha : 0.45, w: 1.5, a: o.a }, REG));
  }
  function pipX(S, x, y, r, o) {
    if (fnOf(S, 'pip')) return S.pip(x, y, r, o);
    S.dot(x, y, r, { c: o.lc || 'ink', fc: o.filled === false ? 'paper' : (o.c || 'ink'), fill: 'solid', w: 1.5, a: o.a });
  }
  function plotBoxX(S, x, y, w, h, o) {
    if (fnOf(S, 'plotBox')) return S.plotBox(x, y, w, h, o);
    M().withReg(S, () => M().rectSharp(S, x, y, w, h, { c: 'ink', fc: 'paper', fill: 'solid', fillAlpha: 1, w: M().w(S, 'guide') }));
    return { x, y, w, h };
  }
  function barX(S, x, y, w, h, segs, o) {
    if (fnOf(S, 'bar')) return S.bar(x, y, w, h, segs, o);
    M().withReg(S, () => {
      let acc = 0;
      for (const sg of segs) {
        const fr = clamp(Math.min(sg.frac || 0, 1 - acc), 0, 1);
        if (fr > 0.003) S.rect(x + w * acc, y, w * fr, h, Object.assign({ c: 'ink', fc: sg.c, fill: 'solid', fillAlpha: 0.85, w: 1.5 }, REG));
        acc += fr;
      }
      S.rect(x, y, w, h, Object.assign({ c: 'ink', fill: null, w: 2 }, REG));
    });
    return { x, y, w, h };
  }
  const keep = (S, fn) => S.g({ dim: false }, fn);

  // ---------- stain inks (data tokens; the slide keeps its real stain colours on every theme) ----------
  function stainHex(stain) {
    const rose = (Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes.rose) || {};
    const T = Ink.TRUE || {};
    if (stain === 'dab' && T.dab) {
      const d = T.dab;
      return { paper: d.glass, ink: mixHex(d.hema, rose.ink, 0.55), c1: d.light, c2: d.hema, c3: mixHex(d.light, d.brown, 0.4), c4: d.brown };
    }
    if (stain === 'fluo' && T.fluo) {
      const f = T.fluo;
      return { paper: f.dark, ink: mixHex(f.dapi, f.dark, 0.35), c1: f.gfp, c2: f.dapi, c3: f.far, c4: f.rfp };
    }
    return { paper: rose.paper, ink: rose.ink, c1: rose.c1, c2: rose.c2, c3: rose.c3, c4: rose.c4 };
  }
  // On dark palettes the riso cell / pip chalks fills toward pal.mute (16 %); pre-compensate so the stain lands true.
  function unchalk(S, h) {
    if (!dark(S) || !S.pal || !S.pal.mute || !M().isRiso(S)) return h;
    const a = parseInt(String(h).slice(1), 16), b = parseInt(String(S.pal.mute).slice(1), 16);
    return '#' + [16, 8, 0].map((s) => clamp(Math.round((((a >> s) & 255) - 0.16 * ((b >> s) & 255)) / 0.84), 0, 255).toString(16).padStart(2, '0')).join('');
  }
  function heTok(S, stain) {
    const X = stainHex(stain), d = (h) => S.data(h), u = (h) => S.data(unchalk(S, h));
    return {
      hex: X,
      paper: d(X.paper), ink: d(X.ink), c1: d(X.c1), c2: d(X.c2), c3: d(X.c3), c4: d(X.c4), c1dk: d(mixHex(X.c1, X.ink, 0.4)),
      cell: { ink: u(X.ink), c2: u(X.c2), c3: u(X.c3), c4: u(X.c4) },
    };
  }

  // ---------- print helpers ----------
  const f1 = (v) => String(Math.round(v * 10) / 10);
  const dOf = (pts, closed) => pts.map((q, i) => (i ? 'L' : 'M') + f1(q[0]) + ' ' + f1(q[1])).join('') + (closed ? 'Z' : '');
  function spans(pts, ang) {
    const b = bbox(pts), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, ca = Math.cos(ang), sa = Math.sin(ang);
    const uv = pts.map(([x, y]) => [(x - cx) * ca + (y - cy) * sa, -(x - cx) * sa + (y - cy) * ca]);
    const vs = uv.map((q) => q[1]);
    return {
      v0: Math.min(...vs), v1: Math.max(...vs), b,
      X: (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca],
      at(v0) {
        const xs = [];
        for (let i = 0, j = uv.length - 1; i < uv.length; j = i++) {
          const [ui, vi] = uv[i], [uj, vj] = uv[j];
          if ((vi > v0) !== (vj > v0)) xs.push(ui + ((v0 - vi) * (uj - ui)) / (vj - vi));
        }
        xs.sort((a, c) => a - c);
        const out = [];
        for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]]);
        return out;
      },
    };
  }
  const seg = (p, q) => 'M' + f1(p[0]) + ' ' + f1(p[1]) + 'L' + f1(q[0]) + ' ' + f1(q[1]);
  const put = (S, d, st) => { if (d) S.path(d, st); };
  function wax(S, pts, o) {
    const R = lcg(o.seed || 17), mis = o.mis == null ? 3 : o.mis, sp = pts.map(([x, y]) => [x + mis, y + mis]);
    S.path(dOf(sp, true), { c: o.c, fc: o.c, fill: 'solid', fillAlpha: o.a, w: 0 });
    const ang = ((o.ang == null ? -24 : o.ang) * Math.PI) / 180, sw = spans(sp, ang), gap = o.gap || 5.5;
    let d = '', rows = 0;
    const flush = () => { put(S, d, { c: o.c, w: 3 + R() * 1.6, a: o.op * (0.75 + 0.5 * R()) }); d = ''; };
    for (let v = sw.v0 + gap * 0.4; v < sw.v1; v += gap * (0.75 + 0.5 * R())) {
      for (const [u0, u1] of sw.at(v)) {
        const a0 = u0 + 2.2 + R() * 3, a1 = u1 - 2.2 - R() * 3;
        if (a1 - a0 > 2) d += seg(sw.X(a0, v), sw.X(a1, v));
      }
      if (++rows % 7 === 0) flush();
    }
    flush();
    const b = sw.b, n = Math.min(o.maxF == null ? 900 : o.maxF, Math.round(((b.x1 - b.x0) * (b.y1 - b.y0)) / 110));
    const ca = Math.cos(ang), sa = Math.sin(ang), fl = { d0: '', d1: '', p0: '', p1: '' };
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 6 + R() * 16;
      const far = ((x - b.x0) / (b.x1 - b.x0 + 1) + (y - b.y0) / (b.y1 - b.y0 + 1)) / 2, dk = R() < 0.08 + 0.45 * far, hi = R() < 0.5;
      if (!inPoly(x, y, sp) || !inPoly(x + ca * L, y + sa * L, sp)) continue;
      fl[(dk ? 'd' : 'p') + (hi ? 1 : 0)] += seg([x, y], [x + ca * L, y + sa * L]);
    }
    put(S, fl.d0, { c: o.dk, w: 1.5, a: 0.16 }); put(S, fl.d1, { c: o.dk, w: 1.8, a: 0.28 });
    put(S, fl.p0, { c: o.paper, w: 1.5, a: 0.3 }); put(S, fl.p1, { c: o.paper, w: 1.9, a: 0.5 });
  }
  function hatch(S, pts, tok, seed, gap) {
    const R = lcg(seed), sw = spans(pts, -Math.PI / 4), dd = ['', ''];
    for (let v = sw.v0 + gap * 0.5; v < sw.v1; v += gap) {
      for (const [u0, u1] of sw.at(v)) {
        let u = u0 + 1.6;
        while (u < u1 - 1.6) {
          const e2 = Math.min(u1 - 1.6, u + 18 + R() * 62);
          dd[R() < 0.5 ? 0 : 1] += seg(sw.X(u, v), sw.X(e2, v));
          u = e2 + 1.5 + R() * 2.5;
        }
      }
    }
    put(S, dd[0], { c: tok, w: 1.6, a: 0.19 }); put(S, dd[1], { c: tok, w: 1.6, a: 0.27 });
  }
  const dotsD = (pts, r) => pts.map(([x, y]) => `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0`).join('');

  // The plate: glass -> stroma wax -> collagen + capillary walls -> per crypt (epithelium wax, radial borders, goblet
  // mucin, hatched lumen, nuclei + chromatin specks, lumen rim, membrane) -> fibroblasts -> lymphocytes -> red cells.
  function drawPatch(S, tBox, sp, o) {
    const H = o.H, hd = o.hd !== false, minS = Math.min(tBox.w, tBox.h), k = minS / SPX, kk = Math.max(0.7, k);
    const ck = clamp(k * 1.1, 0.4, 1.2);
    const mx = (u) => tBox.x + u * minS, my = (v) => tBox.y + v * minS, mp = (pts) => pts.map(([u, v]) => [mx(u), my(v)]);
    const mo = o.mo || null;
    let lymph = mo ? mo.lymphOut : sp.lymph;
    if (mo && o.pips === false) lymph = lymph.concat(mo.tCells.map((t) => sp.lymph[t.id]));
    const fibro = mo ? mo.fibroKeep : sp.fibro;
    let si = 0;
    const sd = () => 1000 + si++;
    S.clip(tBox, () => {
      const x0 = tBox.x, y0 = tBox.y, x1 = tBox.x + tBox.w, y1 = tBox.y + tBox.h;
      S.path(dOf([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true), { c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: 1, w: 0 });
      wax(S, [[x0 - 4, y0 - 4], [x1 + 4, y0 - 4], [x1 + 4, y1 + 4], [x0 - 4, y1 + 4]], { c: H.c1, dk: H.c1dk, paper: H.paper, a: 0.13, op: 0.2, ang: -24, gap: 5.5, seed: 17 + sp.seed, maxF: hd ? 1400 : 300 });
      if (hd) for (const fb of sp.fibres) S.path(dOf(mp(fb.pts), false), { c: H.c3, w: fb.w * kk, a: fb.op });
      const cp = sp.cap, ca = Math.cos(cp.a), sa = Math.sin(cp.a), Lh = cp.L / 2 + cp.wall;
      for (const off of [-cp.wall, cp.wall]) {
        S.path(dOf(mp([[cp.x - ca * Lh - sa * off, cp.y - sa * Lh + ca * off], [cp.x + ca * Lh - sa * off, cp.y + sa * Lh + ca * off]]), false), { c: H.c3, w: 1.4 * kk, a: 0.45 });
      }
      sp.crypts.forEach((g, gi) => {
        const mem = mp(g.membrane), lum = mp(g.lumen);
        wax(S, mem, { c: H.c1, dk: H.c1dk, paper: H.paper, a: 0.3, op: 0.38, ang: -40 + gi * 23, gap: 5.5 * Math.max(0.6, k), seed: 40 + gi, maxF: hd ? 500 : 0 });
        if (hd) S.path(g.borders.map((bd) => dOf(mp(bd), false)).join(''), { c: H.c3, w: kk, a: 0.28 });
        if (g.mucin.length) {
          const dm = g.mucin.map((mu) => dOf(mp(mu), true)).join('');
          S.path(dm, { c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: 0.9, w: 0 });
          if (hd) S.path(dm, { c: H.c2, w: Math.max(0.6, k), a: 0.45 });
        }
        S.path(dOf(lum, true), { c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: 1, w: 0 });
        if (hd) hatch(S, lum, H.ink, 60 + gi, 9);
        if (hd) for (const q of g.nuclei) cellX(S, mp(q.pts), { c: H.cell.c2, fillAlpha: q.goblet ? 0.34 : 0.42, k: ck, lc: H.cell.ink, seed: sd() });
        else S.path(g.nuclei.map((q) => dOf(mp(q.pts), true)).join(''), { c: H.c2, fc: H.c2, fill: 'solid', fillAlpha: 0.62, w: 0 });
        if (hd) {
          const spots = [];
          for (const q of g.nuclei) if (!q.goblet) for (const s of q.spots) spots.push([mx(s[0]), my(s[1])]);
          if (spots.length) S.path(dotsD(spots, 1.1 * Math.min(1, kk)), { c: H.ink, fc: H.ink, fill: 'solid', fillAlpha: 0.5, w: 0 });
        }
        if (k >= 0.5) {
          S.poly(lum, { c: H.c3, fill: null, w: 3.5, pen: '4b', a: 0.8 });
          S.poly(mem, { c: H.ink, fill: null, w: 4.3, pen: '4b', a: 0.75 });
        } else {
          S.path(dOf(lum, true), { c: H.c3, w: Math.max(0.8, 2.4 * k), a: 0.8 });
          S.path(dOf(mem, true), { c: H.ink, w: Math.max(0.9, 3 * k), a: 0.7 });
        }
      });
      if (hd) {
        for (const f of fibro) cellX(S, mp(f.pts), { c: H.cell.c2, fillAlpha: 0.36, k: ck, lc: H.cell.ink, seed: sd() });
        for (const c of lymph) cellX(S, mp(c.pts), { c: H.cell.c4, fillAlpha: 0.5, k: ck, lc: H.cell.ink, seed: sd() });
        for (const rb of cp.rbc) cellX(S, mp(rb), { c: H.cell.c3, fillAlpha: 0.45, k: ck, lc: H.cell.c3, seed: sd() });
      } else {
        const batch = (arr, tok, a) => { const d = arr.map((pts) => dOf(mp(pts), true)).join(''); if (d) S.path(d, { c: tok, fc: tok, fill: 'solid', fillAlpha: a, w: 0 }); };
        batch(fibro.map((f) => f.pts), H.c2, 0.5);
        batch(lymph.map((c) => c.pts), H.c4, 0.62);
        batch(cp.rbc, H.c3, 0.7);
      }
    });
  }

  // Mount: the lit slide on a deep mat (night) with a crisp 4B frame on every theme.
  function mount(S, tBox) {
    const m = M();
    if (dark(S)) m.withReg(S, () => m.rectSharp(S, tBox.x - 10, tBox.y - 10, tBox.w + 20, tBox.h + 20, { c: deepTok(S), fc: deepTok(S), fill: 'solid', fillAlpha: 1, w: 0 }));
    m.withReg(S, () => S.rect(tBox.x - 1.5, tBox.y - 1.5, tBox.w + 3, tBox.h + 3, Object.assign({ c: 'ink', fill: null, w: 4.6, pen: '4b', a: 0.95 }, REG)));
  }

  function roles(S, pal) {
    const dk = dark(S);
    return { t: dk ? pal.subject : pal.control, mac: dk ? pal.opposer : pal.subject, ring: pal.answer, fibro: dk ? pal.control : pal.opposer };
  }

  // Niche overlay: warm-glass veil outside the ring, paper halos, one pip per in-ring T cell, the dashed ring, centre pip.
  function niche(S, tBox, mo, o) {
    const m = M(), R = o.R, H = o.H, minS = Math.min(tBox.w, tBox.h);
    const mx = (u) => tBox.x + u * minS, my = (v) => tBox.y + v * minS;
    const qcx = mx(mo.qx), qcy = my(mo.qy), Rr = mo.rNorm * minS;
    const small = minS < 260, tiny = minS < 200;
    const tR = Math.max(2.6, NICHE.tR * minS), macR = minS * 0.024;
    S.clip(tBox, () => {
      m.withReg(S, () => {
        if (o.veil) {
          const pts = [[tBox.x - 2, qcy], [tBox.x - 2, tBox.y + tBox.h + 2], [tBox.x + tBox.w + 2, tBox.y + tBox.h + 2], [tBox.x + tBox.w + 2, tBox.y - 2], [tBox.x - 2, tBox.y - 2], [tBox.x - 2, qcy], [qcx - Rr, qcy]];
          for (let i = 1; i <= 64; i++) { const t = Math.PI + (i / 64) * TAU; pts.push([qcx + Rr * Math.cos(t), qcy + Rr * Math.sin(t)]); }
          S.poly(pts, Object.assign({ c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: 0.33, w: 0, sharp: true }, REG));
        }
        if (o.network) S.line(qcx, qcy, qcx + Rr, qcy, Object.assign({ c: R.ring, w: small ? 1.6 : 2.4, a: 0.72, dash: [7, 6], noCut: true }, REG));
        if (!tiny) {
          for (const mc of mo.macs) S.dot(mx(mc.cx), my(mc.cy), macR * 1.32, { c: H.paper, fc: H.paper, fill: 'solid', w: 0, a: 0.92 });
          if (o.pips) for (const tc of mo.tCells) S.dot(mx(tc.cx), my(tc.cy), tR + (small ? 1.4 : 3.5), { c: H.paper, fc: H.paper, fill: 'solid', w: 0, a: 0.92 });
        }
      });
      mo.macs.forEach((mc, i) => cellX(S, kidney(mx(mc.cx), my(mc.cy), macR, mc.ang), { c: R.mac, fillAlpha: 0.85, lc: H.cell.ink, seed: 300 + i }));
      if (o.pips) {
        // a thumbnail pip is a few px wide: a dark stain rim would swallow it, so tiny pips are rimmed in their own hue
        if (tiny) for (const tc of mo.tCells) pipX(S, mx(tc.cx), my(tc.cy), tR + 0.6, { c: R.t, lc: R.t, seed: 200 + tc.id });
        else for (const tc of mo.tCells) pipX(S, mx(tc.cx), my(tc.cy), tR, { c: R.t, lc: H.cell.ink, seed: 200 + tc.id });
      }
      m.withReg(S, () => {
        S.circle(qcx, qcy, Rr, Object.assign({ c: H.ink, fill: null, w: small ? 4 : 8, a: 0.36, overshoot: 0 }, REG));
        S.circle(qcx, qcy, Rr, Object.assign({ c: R.ring, fill: null, w: small ? 2.6 : (o.ringW || 4.6), dash: small ? [8, 6] : [14, 9], overshoot: 0 }, REG));
      });
      pipX(S, qcx, qcy, small ? 4 : 7.5, { c: R.ring, lc: H.cell.ink, seed: 99 });
    });
    return { qcx, qcy, R: Rr };
  }

  // Stain key glyphs (histo LOD l)
  function keyGlyph(S, H, kind, x, y) {
    if (kind === 'nucleus') return cellX(S, lobed([x, y], [0, 1], [1, 0], 14, 5.4, lcg(3)), { c: H.cell.c2, fillAlpha: 0.42, k: 1, lc: H.cell.ink, seed: 801 });
    if (kind === 'goblet') return S.path(dOf(lobed([x, y], [0, 1], [1, 0], 12, 7, lcg(5)), true), { c: H.c2, fc: H.paper, fill: 'solid', fillAlpha: 0.9, w: 1.2, a: 0.7 });
    if (kind === 'lymph') return cellX(S, ell(x, y, 7.5, 7, 0.4, 10), { c: H.cell.c4, fillAlpha: 0.5, k: 1, lc: H.cell.ink, seed: 802 });
    if (kind === 'fibro') return cellX(S, spindle(x, y, 17, 4.6, 0.5), { c: H.cell.c2, fillAlpha: 0.36, k: 1, lc: H.cell.ink, seed: 803 });
    if (kind === 'rbc') return cellX(S, ell(x, y, 8.5, 7, 0.5, 12), { c: H.cell.c3, fillAlpha: 0.45, k: 1, lc: H.cell.c3, seed: 804 });
    const lp = ell(x, y, 15, 13, 0.3, 24);
    S.path(dOf(lp, true), { c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: 1, w: 0 });
    hatch(S, lp, H.ink, 805, 6);
    S.poly(lp, { c: H.c3, fill: null, w: 3.5, pen: '4b', a: 0.8 });
  }

  const umPerPx = (mo, tBox) => mo.spanUm / Math.min(tBox.w, tBox.h);

  Ink.comp.tissueChannels = tissueChannels;
  Ink.comp.drawRasterMap = drawRasterMap;
  Ink.comp.findNucleusCrop = findNucleusCrop;
  Ink.comp.tissueFrame = tissueFrame;

  Ink.comp.define('tissueSpecimen', {
    domain: 'bio',
    tags: ['tissue', 'crypt', 'histology', 'niche', 'spatial', 'pathology', 'he-stain', 'zoom'],
    summary: 'Seeded multi-crypt riso H&E slide (true stain inks on every theme) + optional immune niche ring with one pip per T cell; scale bar, rulers and composition panel sit outside the patch; 48x48 H/E rasters.',
    driverParam: 'radiusUm',
    params: {
      radiusUm: 'number', maxUm: 'number', stain: 'string', seed: 'int', unit: 'string', scaleUm: 'number',
      labels: 'object', parts: 'array', niche: 'bool', pips: 'bool', showNetwork: 'bool', showScale: 'bool', showAnnotations: 'bool', card: 'bool',
    },
    defaults: {
      radiusUm: 105, maxUm: 120, stain: 'he', seed: 7, unit: 'µm', scaleUm: 50, gridSize: 48,
      niche: true, pips: true, showNetwork: true, showScale: true, showAnnotations: true, card: true,
    },
    states: {
      tight: { radiusUm: 45 },
      mid: { radiusUm: 75 },
      wide: { radiusUm: 105 },
      histo: { niche: false, pips: false, showNetwork: false },
    },
    minBox: { s: { w: 140, h: 140 }, m: { w: 300, h: 300 }, l: { w: 820, h: 620 } },
    parts: ['specimen', 'patch', 'epithelium', 'nucleus', 'spotLumen', 'spotCyto', 'spotNucleus', 'lumen', 'crypt-1', 'crypt-2', 'crypt-3', 'nicheRing', 'dimRadius', 'scaleBar', 'pips', 'vessel'],
    recompute(p) {
      const seed = p.seed != null ? p.seed : 7, maxUm = Number(p.maxUm) || 120;
      const radiusUm = clamp(Number(p.radiusUm != null ? p.radiusUm : 105), 25, maxUm);
      const mo = morphOf(spec(seed), radiusUm, maxUm);
      const ch = tissueChannels({ seed, stain: p.stain || 'he', gridSize: p.gridSize || 48 });
      return { radiusUm, nT: mo.nT, nMac: mo.nMac, nFibro: mo.nFibro, nEpithelial: mo.nEpi, nTotal: mo.nTotal, hGrid: ch.hGrid, eGrid: ch.eGrid };
    },
    draw(S, box, p, ctx) {
      const m = M(), lod = ctx.lod, mute = ctx.mute;
      const seed = p.seed != null ? Number(p.seed) : 7;
      const stain = ['he', 'dab', 'fluo'].indexOf(p.stain) >= 0 ? p.stain : 'he';
      const maxUm = Number(p.maxUm) || 120;
      const radiusUm = clamp(Number(p.radiusUm != null ? p.radiusUm : 105), 25, maxUm);
      const unit = p.unit != null ? String(p.unit) : 'µm';
      const scaleUm = Number(p.scaleUm) > 0 ? Number(p.scaleUm) : 50;
      const L = Object.assign({}, DEFAULT_LABELS, p.labels && typeof p.labels === 'object' ? p.labels : {});
      const on = resolveParts(p), has = (k) => on.has(k);
      const nicheOn = has('niche');
      const sp = spec(seed), mo = morphOf(sp, radiusUm, maxUm);
      const lay = layoutOf(box, lod, nicheOn), tBox = lay.tBox, side = tBox.w;
      const H = heTok(S, stain), R = roles(S, ctx.palette);
      const frame = tissueFrame(box, { lod, seed, niche: nicheOn });
      const text = !mute && lod !== 's';
      const parts = {};

      if (p.card !== false) plotBoxX(S, box.x, box.y, box.w, box.h, { seed: 23 });
      mount(S, tBox);
      S.g({ a: ctx.focus === 'tcells' ? 0.7 : 1 }, () => drawPatch(S, tBox, sp, { H, hd: lod !== 's', mo: nicheOn ? mo : null, pips: has('pips') }));
      const g = nicheOn
        ? niche(S, tBox, mo, { H, R, veil: lod !== 's', pips: has('pips'), network: has('network'), ringW: lod === 'm' ? 4 : 5 })
        : { qcx: tBox.x + mo.qx * side, qcy: tBox.y + mo.qy * side, R: mo.rNorm * side };
      const upp = umPerPx(mo, tBox);
      parts.scaleBar = { x: tBox.x, y: tBox.y + side + 8, w: 60, h: 16 };
      parts.pips = { x: tBox.x + side * 0.4, y: tBox.y + side + 8, w: 40, h: 16 };
      parts.dimRadius = { x: g.qcx, y: g.qcy - 6, w: g.R, h: 12 };

      if (lod === 'm') {
        const by = tBox.y + side + 20, sx = box.x + lay.pad + 32, sLen = scaleUm / upp;
        const tw = (str) => { const v = m.measuredWidth && m.measuredWidth(S, str, 34, 'label'); return v != null ? v : str.length * 34 * 0.62; };
        keep(S, () => {
          if (nicheOn && has('annotations')) {
            const dimY = tBox.y - 22;
            if (has('network')) m.withReg(S, () => {
              for (const xx of [g.qcx, g.qcx + g.R]) {
                S.line(xx, g.qcy, xx, tBox.y, Object.assign({ c: R.ring, w: 1.6, a: 0.35, dash: [6, 6], noCut: true }, REG));
                S.line(xx, tBox.y - 3, xx, dimY - 7, Object.assign({ c: R.ring, w: 2, a: 0.85, noCut: true }, REG));
              }
            });
            m.dimLine(S, g.qcx, dimY, g.qcx + g.R, dimY, { c: R.ring, w: 'guide', witness: false, label: null, mute });
            parts.dimRadius = { x: g.qcx, y: dimY - 50, w: g.R, h: 56 };
            if (text) S.label(g.qcx + g.R * 0.5, dimY - 32, `${Math.round(radiusUm)} ${unit}`, { size: 34, c: dark(S) ? 'ink' : R.ring, font: 'num', preserveCase: true });
          }
          if (has('scale')) {
            const sb = m.scaleBar(S, sx, by, sLen, { value: scaleUm, unit, labelDy: 34, size: 34, mute: !text });
            parts.scaleBar = sb && sb.w ? sb : { x: sx, y: by - 8, w: sLen, h: 16 };
          }
          if (nicheOn && has('pips')) {
            const rx = box.x + box.w - lay.pad - 10, pipR = 9, gap = 16;
            const scaleR = has('scale') ? sx + sLen / 2 + tw(`${scaleUm} ${unit}`) / 2 : box.x + lay.pad;
            const full = `${L.tcell} × ${mo.nT}`;
            const cellTxt = box.w >= 460 && rx - tw(full) - gap - 2 * pipR - gap >= scaleR ? full : `T × ${mo.nT}`;
            let txtL = rx - tw(cellTxt);
            if (text) {
              const lb = S.label(rx, by + 34, cellTxt, { size: 34, c: 'ink', font: 'label', anchor: 'end', preserveCase: true });
              if (lb && lb.x != null) txtL = Math.min(txtL, lb.x);
            }
            pipX(S, txtL - gap - pipR, by + 34, pipR, { c: R.t, seed: 410 });
            parts.pips = { x: txtL - gap - 2 * pipR, y: by + 34 - 20, w: rx - txtL + gap + 2 * pipR, h: 40 };
          }
        });
      } else if (lod === 'l' && !nicheOn) {
        // histo plate: scale bar under the slide, stain key column on the right
        if (has('scale')) keep(S, () => {
          const sb = m.scaleBar(S, tBox.x, tBox.y + side + 30, scaleUm / upp, { value: scaleUm, unit, labelDy: 35, size: 34, mute });
          parts.scaleBar = sb && sb.w ? sb : { x: tBox.x, y: tBox.y + side + 22, w: scaleUm / upp, h: 16 };
        });
        if (has('annotations')) keep(S, () => {
          const kx = tBox.x + side + lay.gap, ky = tBox.y + 24, step = clamp((side - 110) / 5, 60, 92);
          const rows = [['nucleus', L.nucleus], ['goblet', L.goblet], ['lymph', L.lymph], ['fibro', L.fibro], ['rbc', L.rbc], ['lumen', L.lumen]];
          if (!mute) S.label(kx, ky, L.slide, { size: 38, c: 'ink', font: 'display', anchor: 'start', preserveCase: true });
          rows.forEach(([kind, name], i) => {
            const y = ky + 84 + i * step, x = kx + 26;
            m.withReg(S, () => S.circle(x, y, 27, Object.assign({ c: H.c1, fc: H.paper, fill: 'solid', fillAlpha: 1, w: 2.2, a: 0.9 }, REG)));
            if (fnOf(S, 'crayon')) S.crayon(ell(x, y, 25, 25, 0, 20), { c: H.c1, fa: 0.16, op: 0.22, gap: 4.5, seed: 820 + i });
            keyGlyph(S, H, kind, x, y);
            if (!mute) S.label(kx + 72, y, name, { size: 36, c: 'ink', font: 'label', anchor: 'start', preserveCase: true });
          });
        });
      } else if (lod === 'l') {
        const T = tBox.y, rxL = tBox.x - 18, ryB = T + side + 18, dimY = T - 34;
        if (has('annotations')) keep(S, () => {
          if (has('network')) m.withReg(S, () => {
            for (const xx of [g.qcx, g.qcx + g.R]) {
              S.line(xx, g.qcy, xx, T, Object.assign({ c: R.ring, w: 1.6, a: 0.35, dash: [6, 6], noCut: true }, REG));
              S.line(xx, T - 4, xx, dimY - 8, Object.assign({ c: R.ring, w: 2, a: 0.85, noCut: true }, REG));
            }
          });
          m.dimLine(S, g.qcx, dimY, g.qcx + g.R, dimY, { c: R.ring, w: 'guide', witness: false, label: null, mute });
          const tagCx = clamp(g.qcx + g.R * 0.5, tBox.x + 115, tBox.x + side - 50);
          parts.dimRadius = { x: g.qcx, y: dimY - 76, w: g.R, h: 84 };
          if (!mute) S.tag(tagCx, dimY - 48, `${L.radius} = ${Math.round(radiusUm)} ${unit}`, { c: R.ring, size: 36, preserveCase: true });
          const labelStep = (50 / upp >= 92) ? 50 : 100;
          m.withReg(S, () => {
            S.line(rxL, T, rxL, T + side, Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
            S.line(tBox.x, ryB, tBox.x + side, ryB, Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
            for (let um = 0; um <= mo.spanUm + 0.01; um += 10) {
              const isMaj = um % labelStep === 0, tk = isMaj ? 18 : (um % 50 === 0 ? 14 : 8);
              const x = tBox.x + um / upp, y = T + um / upp;
              S.line(x, ryB, x, ryB + tk, Object.assign({ c: isMaj ? 'ink' : 'mute', w: isMaj ? 2.4 : 1.6 }, REG));
              S.line(rxL, y, rxL - tk, y, Object.assign({ c: isMaj ? 'ink' : 'mute', w: isMaj ? 2.4 : 1.6 }, REG));
            }
          });
          if (!mute) {
            for (let um = 0; um <= mo.spanUm + 0.01; um += labelStep) {
              S.label(tBox.x + um / upp, ryB + 44, String(um), { size: 34, c: 'mute', font: 'num' });
              S.label(rxL - 24, T + um / upp, String(um), { size: 34, c: 'mute', font: 'num', anchor: 'end' });
            }
            S.label(rxL - 24, ryB + 44, unit, { size: 34, c: 'mute', font: 'num', anchor: 'end', preserveCase: true });
          }
        });
        const px0 = tBox.x + side + lay.gapP, pw = lay.pw;
        if (has('scale')) keep(S, () => {
          const sb = m.scaleBar(S, px0, ryB + 9, scaleUm / upp, { value: scaleUm, unit, labelDy: 35, size: 34, mute });
          parts.scaleBar = sb && sb.w ? sb : { x: px0, y: ryB, w: scaleUm / upp, h: 16 };
        });
        if (has('annotations')) {
          // INSIDE NICHE composition: header + total, stacked wax bar, one row per body kind (swatch matches the slide)
          const fibroSw = dark(S) ? S.data(unchalk(S, H.hex.c2)) : R.fibro;
          const rows = [
            { kind: 'pip', tok: R.t, txt: R.t, name: L.tcell, n: mo.nT },
            { kind: 'mac', tok: R.mac, txt: R.mac, name: L.mac, n: mo.nMac },
            { kind: 'fibro', tok: fibroSw, txt: R.fibro, name: L.fibro, n: mo.nFibro },
            { kind: 'epi', tok: 'mute', txt: 'ink', name: L.epi, n: mo.nEpi },
          ];
          const tot = Math.max(1, mo.nTotal), step = clamp((side - 145) / 4, 54, 84), cmp = lay.compact;
          keep(S, () => {
            if (!mute) {
              S.label(px0, T + 18, L.niche, { size: cmp ? 34 : 38, c: 'ink', font: 'display', anchor: 'start' });
              S.label(px0 + pw, T + 18, String(mo.nTotal), { size: cmp ? 36 : 40, c: 'ink', font: 'num', anchor: 'end' });
            }
            barX(S, px0, T + 54, pw, 34, rows.map((r) => ({ frac: r.n / tot, c: r.tok })), { ticks: false });
            rows.forEach((rw, i) => {
              const y = T + 132 + i * step;
              if (rw.kind === 'pip') pipX(S, px0 + 16, y, 12, { c: rw.tok, seed: 700 });
              else if (rw.kind === 'mac') cellX(S, kidney(px0 + 16, y, 15, 0.6), { c: rw.tok, fillAlpha: 0.85, seed: 701 });
              else if (rw.kind === 'fibro') cellX(S, spindle(px0 + 16, y, 20, 7, 0.3), { c: rw.tok, fillAlpha: 0.9, lc: dark(S) ? R.fibro : undefined, seed: 702 });
              else cellX(S, ell(px0 + 16, y, 12, 16, 0.3, 12), { c: rw.tok, fillAlpha: 0.7, seed: 703 });
              if (!mute) {
                S.label(px0 + 48, y, rw.name, { size: cmp ? 34 : 36, c: 'ink', font: 'label', anchor: 'start', preserveCase: true });
                S.label(px0 + pw, y, String(rw.n), { size: cmp ? 36 : 38, c: rw.txt, font: 'num', anchor: 'end' });
              }
            });
          });
          parts.pips = { x: px0, y: T + 110, w: pw, h: 44 };
        }
      }

      // crypt / anatomy anchors (canonical specimen -> stage)
      const mapX = (u) => tBox.x + u * side, mapY = (v) => tBox.y + v * side;
      sp.crypts.slice(0, 3).forEach((cr, i) => {
        const b = bbox(cr.membrane);
        parts[`crypt-${i + 1}`] = { x: mapX(clamp(b.x0, 0, 1)), y: mapY(clamp(b.y0, 0, 1)), w: (clamp(b.x1, 0, 1) - clamp(b.x0, 0, 1)) * side, h: (clamp(b.y1, 0, 1) - clamp(b.y0, 0, 1)) * side };
      });
      for (let i = sp.crypts.length; i < 3; i++) parts[`crypt-${i + 1}`] = { x: tBox.x, y: tBox.y, w: side * 0.35, h: side * 0.35 };
      parts.specimen = frame.specimen;
      parts.patch = frame.patch;
      parts.epithelium = frame.epithelium;
      parts.nucleus = frame.nucleus;
      parts.spotLumen = frame.spots.lumen;
      parts.spotCyto = frame.spots.cyto;
      parts.spotNucleus = frame.spots.nucleus;
      const lb = bbox(sp.crypts[0].lumen);
      parts.lumen = { x: mapX(lb.x0), y: mapY(lb.y0), w: (lb.x1 - lb.x0) * side, h: (lb.y1 - lb.y0) * side };
      parts.vessel = { x: mapX(sp.cap.x) - sp.cap.L * side * 0.7, y: mapY(sp.cap.y) - sp.cap.L * side * 0.7, w: sp.cap.L * side * 1.4, h: sp.cap.L * side * 1.4 };
      parts.nicheRing = { cx: g.qcx, cy: g.qcy, r: g.R, x: g.qcx - g.R, y: g.qcy - g.R, w: g.R * 2, h: g.R * 2 };

      const ch = tissueChannels({ seed, stain, gridSize: p.gridSize || 48 });
      const spotRd = (s) => {
        const r = ch.samplePixel(s.u, s.v), odMean = (r.od[0] + r.od[1] + r.od[2]) / 3;
        return { u: s.u, v: s.v, region: r.region, hConc: r.hConc, eConc: r.eConc, od: r.od, odMean, T: Math.pow(10, -odMean) };
      };
      return {
        parts,
        readouts: {
          radiusUm, unit, nT: mo.nT, nMac: mo.nMac, nFibro: mo.nFibro, nEpithelial: mo.nEpi, nTotal: mo.nTotal,
          hGrid: ch.hGrid, eGrid: ch.eGrid,
          spots: { lumen: spotRd(frame.spots.lumen), cyto: spotRd(frame.spots.cyto), nucleus: spotRd(frame.spots.nucleus) },
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
