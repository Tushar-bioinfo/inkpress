// W4-A Stage 1 prototype layer (NOT engine code). Three candidate V5 treatments (A / B / C) for the bio
// flagship comps tissueSpecimen, toggleSwitch and phasePortrait, drawn through the live engine (S.* + Ink.micro.*):
// palette tokens and S.data(rose.*) stain colours only, seeded LCG (no random calls), no filters, no domain text inside
// the drawers (every name / unit / label comes from the PARAMS objects below, as an agent would pass them).
(function (global) {
  'use strict';
  const P = (global.W4A = {});
  const M = () => Ink.micro;
  const WITHIN = { x: 74, y: 74, w: 1772, h: 932 };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const dark = (S) => Boolean(S.pal && S.pal.dark);
  const REG = { wobble: 0, off: false, reg: true };
  const frame = (S) => { M().beginFrame(S, { within: WITHIN }); S.focus({ style: 'neon', dim: 0.45 }); };
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const fmt = (v, d) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d);

  function lcg(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }
  function ell(cx, cy, rx, ry, ang, n) {
    const c = Math.cos(ang), s = Math.sin(ang), out = [];
    for (let i = 0; i < (n || 14); i++) {
      const t = (2 * Math.PI * i) / (n || 14), x = rx * Math.cos(t), y = ry * Math.sin(t);
      out.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return out;
  }
  function kidney(cx, cy, r, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (let i = 0; i < 16; i++) {
      const th = (2 * Math.PI * i) / 16, ind = Math.cos(th) > 0.2 ? 0.4 * Math.cos(th) : 0, q = r * (1 - ind);
      const x = q * Math.cos(th) * 0.95, y = q * Math.sin(th) * 1.15;
      pts.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return pts;
  }
  function spindle(cx, cy, rx, ry, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (let i = 0; i < 12; i++) {
      const th = (2 * Math.PI * i) / 12, tp = Math.pow(Math.abs(Math.sin(th)), 0.7);
      const x = rx * Math.cos(th), y = ry * Math.sin(th) * (0.45 + 0.55 * tp);
      pts.push([cx + x * c - y * s, cy + x * s + y * c]);
    }
    return pts;
  }
  const hex = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

  // ======================================================================================
  // PARAMS (what an agent would pass). Drawers read names / units / labels from here only.
  // ======================================================================================
  const TISSUE = {
    radiusUm: 105, maxUm: 120, seed: 7, unit: 'µm', scaleUm: 50,
    labels: {
      tcell: 'T cell', mac: 'macrophage', fibro: 'fibroblast', epi: 'epithelium', lumen: 'lumen', goblet: 'goblet cell',
      nucleus: 'nucleus', lymph: 'lymphocyte', rbc: 'red cell', slide: 'H&E slide', niche: 'inside niche', radius: 'r',
    },
    parts: ['specimen', 'niche', 'network', 'scale', 'pips', 'annotations'],
  };
  const TOGGLE = {
    u: 1.0, dir: 'down', genes: ['lacI', 'tetR'], proteins: null, inducerLabel: 'IPTG', driverSym: 'u',
    parts: ['circuit', 'bifurcation', 'phaseInset'],
  };
  const PHASE = {
    I: 0.55, labels: { x: 'v', y: 'w', t: 't', driver: 'I', vNull: '\\dot{v}=0', wNull: '\\dot{w}=0' },
    parts: ['plane', 'quiver', 'nullclines', 'trajectory', 'trace'],
  };
  P.PARAMS = { TISSUE, TOGGLE, PHASE };
  const has = (p, k) => !p.parts || p.parts.indexOf(k) !== -1;

  // ======================================================================================
  // TISSUE · multi-crypt riso H&E slide
  // Port of gemini-v1/v4-sets/set2-pathology/page-01-slide-to-stains.html: its seeded colon-mucosa specimen
  // (section 1) and its 'he' plate (tissue()), rebuilt on engine primitives. The slide keeps the rose H&E print on
  // every theme: each stain is a data token of the rose palette (S.data(Ink.tokens.palettes.rose.*)), and the big
  // washes / lumen hatch are proto-side strokes (no palette chalking), so night shows the same lit slide on a deep mat.
  // ======================================================================================
  const TAU = Math.PI * 2;
  const SPX = 600; // canonical specimen px (set2 scale); every stored coordinate is 0..1 of this square
  function mixHex(a, b, t) {
    const pa = parseInt(String(a).slice(1), 16), pb = parseInt(String(b).slice(1), 16);
    return '#' + [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t).toString(16).padStart(2, '0')).join('');
  }
  // On a dark palette the engine's riso cell / pip "chalks" every fill and rim (16 % toward pal.mute); the cell
  // tokens below pre-compensate that mix so a night nucleus lands on the same rose stain colour as on rose.
  function unchalk(S, h) {
    if (!dark(S) || !S.pal || !S.pal.mute) return h;
    const a = parseInt(String(h).slice(1), 16), b = parseInt(String(S.pal.mute).slice(1), 16);
    return '#' + [16, 8, 0].map((s) => clamp(Math.round((((a >> s) & 255) - 0.16 * ((b >> s) & 255)) / 0.84), 0, 255).toString(16).padStart(2, '0')).join('');
  }
  function heTok(S) {
    const r = Ink.tokens.palettes.rose, d = (h) => S.data(h), u = (h) => S.data(unchalk(S, h));
    return {
      paper: d(r.paper), ink: d(r.ink), c1: d(r.c1), c2: d(r.c2), c3: d(r.c3), c4: d(r.c4), c1dk: d(mixHex(r.c1, r.ink, 0.4)),
      cell: { ink: u(r.ink), c2: u(r.c2), c3: u(r.c3), c4: u(r.c4) },
    };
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
  // set2 lobed(): an elongated, slightly lobed nucleus / mucin body on a radial (er) / tangential (et) frame
  function lobed(c, er, et, A, B, Rr) {
    const ph = Rr() * TAU, ph2 = Rr() * TAU, amp = 0.07 + Rr() * 0.07, out = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU, q = 1 + amp * Math.sin(2 * a + ph) + 0.05 * Math.sin(3 * a + ph2);
      out.push([c[0] + er[0] * A * Math.cos(a) * q + et[0] * B * Math.sin(a) * q, c[1] + er[1] * A * Math.cos(a) * q + et[1] * B * Math.sin(a) * q]);
    }
    return out;
  }

  // The specimen (set2 section 1, seeded LCG): a big central crypt, then 6-8 smaller neighbours by rejection
  // (wavy membrane rM + lumen rL contours); per crypt one columnar cell per ~14 px of ring (lobed basal nucleus +
  // two chromatin specks, ~24 % goblet mucin, a radial cell border); stroma: a capillary with 4 red cells in the
  // widest gap (obstacle recorded), fibroblast spindles laid round the crypts, lymphocytes, wavy collagen fibres.
  // Built once per seed in 600 px space, stored in 0..1 (s / m / l share it, so every count is LOD-invariant).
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
        g.nuclei.push({ pts, spots, c: g.T(cC), goblet });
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
    // capillary in the widest stroma gap, along the nearest crypt; obstacle covers walls + red cells + clearance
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
    // fibroblasts: thin spindles laid round the crypts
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
    // lymphocytes: small dark round nuclei crowding the lamina propria (never touching a fibroblast or each other)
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
    // collagen fibres: faint wavy lines running with the stroma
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

  // ---------- niche morphology (canonical 0..1, once per (seed, radius, span): s / m / l share one result) ----------
  //   centre  the lumen centroid of the central crypt, clamped to [rNorm + 0.035, 1 - rNorm - 0.035]
  //   macs    seeded free stroma seats inside the ring (mac-mac >= mm), clear of crypts, capillary, fibroblasts
  //   T cells every lymphocyte inside the ring, settled (<= settle) to the nearest seat that clears crypts, the
  //           capillary obstacle, fibroblasts, macrophages (mt), the ring (tRing), the guides and each other (tt);
  //           an in-ring lymphocyte with no such seat is not drawn at all (no ghost under a pip)
  //   stroma  out-of-ring lymphocytes / fibroblasts are kept only when clear of the ring band and the guides
  const NICHE = {
    tR: 0.0135, tRing: 0.026, macRing: 0.042, tt: 0.040, mm: 0.080, mt: 0.056, fl: 0.032,
    tGap: 0.027, macGap: 0.038, tFib: 0.023, macFibC: 0.062, macFib: 0.036, macR: 0.028,
    tGuide: 0.024, macGuide: 0.04, lGuide: 0.014, lRing: 0.026, fibRing: 0.03, fibGuide: 0.03,
    edge: 0.014, settle: 0.03, nMac: 2, macSpread: 0.18, lipMin: 0.02,
  };
  // guide lines drawn over the patch: the radius rule and the two dashed projections up to the top band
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
  // nearest free spot to (x0, y0) on a deterministic spiral (step 0.004, out to maxR)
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
    // macrophages: seeded order over the free in-ring stroma grid, spread apart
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
    // T cells (in ring) and stromal lymphocytes (out of ring)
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
  P.morphOf = (p) => morphOf(spec(p.seed), p.radiusUm, p.maxUm);
  // Overlap audit in canonical space: every clearance the placement promises, re-checked on the final result.
  P.nicheAudit = (p) => {
    const sp = spec(p.seed), mo = P.morphOf(p), N = NICHE, out = [], ob = sp.cap.obst, g0 = sp.crypts[0];
    const G = guidesOf(mo.qx, mo.qy, mo.rNorm), dq = (c) => Math.hypot(c.cx - mo.qx, c.cy - mo.qy);
    const hyp = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy), e = 1e-9;
    if (!inPoly(mo.qx, mo.qy, g0.lumen) || polyEdgeDist(mo.qx, mo.qy, g0.lumen) < N.lipMin) out.push('centre on lumen lip');
    mo.tCells.forEach((a, i) => {
      if (sp.gap(a.cx, a.cy) < N.tGap - e) out.push(`T${a.id} crypt`);
      if (Math.hypot(a.cx - ob.x, a.cy - ob.y) < ob.r - e) out.push(`T${a.id} capillary`);
      if (Math.abs(dq(a) - mo.rNorm) < N.tRing - e) out.push(`T${a.id} ring`);
      if (guideDist(G, a.cx, a.cy) < N.tGuide - e) out.push(`T${a.id} guide`);
      sp.fibro.forEach((f) => { if (hyp(a, f) < N.fl - e || polyEdgeDist(a.cx, a.cy, f.pts) < N.tFib - e) out.push(`T${a.id}/F${f.id}`); });
      mo.tCells.slice(i + 1).forEach((b) => { if (hyp(a, b) < N.tt - e) out.push(`T${a.id}/T${b.id}`); });
      mo.macs.forEach((m, k) => { if (hyp(a, m) < N.mt - e) out.push(`T${a.id}/M${k}`); });
      mo.lymphOut.forEach((l) => { if (hyp(a, l) < N.tt - e) out.push(`T${a.id}/L${l.id}`); });
    });
    mo.macs.forEach((a, i) => {
      if (sp.gap(a.cx, a.cy) < N.macGap - e) out.push(`M${i} crypt`);
      if (Math.hypot(a.cx - ob.x, a.cy - ob.y) < ob.r - e) out.push(`M${i} capillary`);
      if (Math.abs(dq(a) - mo.rNorm) < N.macRing - e) out.push(`M${i} ring`);
      sp.fibro.forEach((f) => { if (hyp(a, f) < N.macFibC - e) out.push(`M${i}/F${f.id}`); });
      mo.macs.slice(i + 1).forEach((b, k) => { if (hyp(a, b) < N.mm - e) out.push(`M${i}/M${i + 1 + k}`); });
      mo.lymphOut.forEach((l) => { if (hyp(a, l) < N.mt - e) out.push(`M${i}/L${l.id}`); });
    });
    mo.lymphOut.forEach((l) => {
      if (Math.abs(dq(l) - mo.rNorm) < N.lRing - e) out.push(`L${l.id} ring`);
      if (Math.hypot(l.cx - ob.x, l.cy - ob.y) < ob.r - e) out.push(`L${l.id} capillary`);
      mo.fibroKeep.forEach((f) => { if (hyp(l, f) < N.fl * 0.59 - e) out.push(`L${l.id}/F${f.id}`); });
    });
    return out;
  };
  P.nicheStats = (p) => {
    const sp = spec(p.seed), mo = P.morphOf(p), g0 = sp.crypts[0];
    return {
      crypts: sp.crypts.length, radii: sp.crypts.map((g) => Math.round(g.R * SPX)), nuclei: sp.crypts.reduce((s, g) => s + g.nuclei.length, 0),
      goblet: sp.crypts.reduce((s, g) => s + g.mucin.length, 0), lymph: sp.lymph.length, fibro: sp.fibro.length, rbc: sp.cap.rbc.length,
      centre: [+mo.qx.toFixed(3), +mo.qy.toFixed(3)], lumenLip: +polyEdgeDist(mo.qx, mo.qy, g0.lumen).toFixed(3), rNorm: +mo.rNorm.toFixed(3),
      nT: mo.nT, nMac: mo.nMac, nFibro: mo.nFibro, nEpi: mo.nEpi, nTotal: mo.nTotal, lymphOut: mo.lymphOut.length, fibroKeep: mo.fibroKeep.length,
      inRingLymphDropped: sp.lymph.filter((c) => Math.hypot(c.cx - mo.qx, c.cy - mo.qy) <= mo.rNorm).length - mo.nT,
    };
  };

  // ---------- print helpers (palette-independent strokes, one shape item per batch) ----------
  const f1 = (v) => String(Math.round(v * 10) / 10);
  const dOf = (pts, closed) => pts.map((q, i) => (i ? 'L' : 'M') + f1(q[0]) + ' ' + f1(q[1])).join('') + (closed ? 'Z' : '');
  // inside spans of the lines v = const (u runs along angle ang) through a closed polygon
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
  // set2 crayon(): tint + -24 deg wax rows (7 rows per stroke batch) + paper / dark flecks, all inside the outline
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
  // set2 hatch(): -45 deg dashed ink lines inside an open lumen (no pattern fill, so no tone cover anywhere)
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

  // The H&E plate (set2 tissue(..., 'he')): glass -> c1 stroma wax -> c3 collagen + capillary walls -> per crypt
  // (c1 epithelium wax, c3 radial borders, paper goblet mucin, paper lumen + ink hatch, c2 nuclei + ink specks,
  // c3 4B lumen rim, ink 4B membrane) -> c2 fibroblasts -> c4 lymphocytes -> c3 red cells. o: { hd, mo }.
  // With a niche (o.mo) only the kept stroma cells are drawn; in-ring T cells are drawn once, as niche() pips.
  function drawPatch(S, tBox, sp, o) {
    const H = heTok(S), hd = o.hd !== false, minS = Math.min(tBox.w, tBox.h), k = minS / SPX, kk = Math.max(0.7, k);
    const ck = clamp(k * 1.1, 0.4, 1.2);
    const mx = (u) => tBox.x + u * minS, my = (v) => tBox.y + v * minS, mp = (pts) => pts.map(([u, v]) => [mx(u), my(v)]);
    const mo = o.mo || null, lymph = mo ? mo.lymphOut : sp.lymph, fibro = mo ? mo.fibroKeep : sp.fibro;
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
        if (hd) for (const q of g.nuclei) S.cell(mp(q.pts), { c: H.cell.c2, fillAlpha: q.goblet ? 0.34 : 0.42, k: ck, lc: H.cell.ink, seed: sd() });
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
          // small patch: the 4B pencil (>= 2.5 px) would swamp the plate, so thin crisp rims scaled with the patch
          S.path(dOf(lum, true), { c: H.c3, w: Math.max(0.8, 2.4 * k), a: 0.8 });
          S.path(dOf(mem, true), { c: H.ink, w: Math.max(0.9, 3 * k), a: 0.7 });
        }
      });
      if (hd) {
        for (const f of fibro) S.cell(mp(f.pts), { c: H.cell.c2, fillAlpha: 0.36, k: ck, lc: H.cell.ink, seed: sd() });
        for (const c of lymph) S.cell(mp(c.pts), { c: H.cell.c4, fillAlpha: 0.5, k: ck, lc: H.cell.ink, seed: sd() });
        for (const rb of cp.rbc) S.cell(mp(rb), { c: H.cell.c3, fillAlpha: 0.45, k: ck, lc: H.cell.c3, seed: sd() });
      } else {
        // thumbnail: one batched fill per body kind, no per-cell rims
        const batch = (arr, tok, a) => { const d = arr.map((pts) => dOf(mp(pts), true)).join(''); if (d) S.path(d, { c: tok, fc: tok, fill: 'solid', fillAlpha: a, w: 0 }); };
        batch(fibro.map((f) => f.pts), H.c2, 0.5);
        batch(lymph.map((c) => c.pts), H.c4, 0.62);
        batch(cp.rbc, H.c3, 0.7);
      }
    });
  }

  // Mount: the lit slide on a deep mat (night) with a crisp 4B frame (both themes), so it reads as a mounted plate.
  function mount(S, tBox) {
    if (dark(S)) M().withReg(S, () => M().rectSharp(S, tBox.x - 10, tBox.y - 10, tBox.w + 20, tBox.h + 20, { c: 'deep', fc: 'deep', fill: 'solid', fillAlpha: 1, w: 0 }));
    S.rect(tBox.x - 1.5, tBox.y - 1.5, tBox.w + 3, tBox.h + 3, { c: 'ink', fill: null, w: 4.6, pen: '4b', a: 0.95 });
  }

  const roleT = (S) => ({ t: dark(S) ? 'c1' : 'c4', mac: dark(S) ? 'c2' : 'c1', ring: 'c3' });

  // Niche overlay inside the patch. o: { veil: 'outside' | null, veilA, pips, ringW }
  // A light warm-glass veil (rose paper, 0.30-0.36) outside the ring; rose-paper halos under each body; one pip per
  // in-ring T cell; the ring over a soft rose-ink under-stroke; the centre pip on the central lumen.
  function niche(S, tBox, mo, p, o) {
    const m = M(), R = roleT(S), H = heTok(S), minS = Math.min(tBox.w, tBox.h);
    const mx = (u) => tBox.x + u * minS, my = (v) => tBox.y + v * minS;
    const qcx = mx(mo.qx), qcy = my(mo.qy), Rr = mo.rNorm * minS;
    const small = minS < 260, tiny = minS < 200;
    const tR = Math.max(2.6, NICHE.tR * minS), macR = minS * 0.024;
    S.clip(tBox, () => {
      m.withReg(S, () => {
        if (o.veil === 'outside') {
          const pts = [[tBox.x - 2, qcy], [tBox.x - 2, tBox.y + tBox.h + 2], [tBox.x + tBox.w + 2, tBox.y + tBox.h + 2], [tBox.x + tBox.w + 2, tBox.y - 2], [tBox.x - 2, tBox.y - 2], [tBox.x - 2, qcy], [qcx - Rr, qcy]];
          // the hole runs opposite to the outer loop, so under the default nonzero fill rule the ring interior stays clear
          for (let i = 1; i <= 64; i++) { const t = Math.PI + (i / 64) * TAU; pts.push([qcx + Rr * Math.cos(t), qcy + Rr * Math.sin(t)]); }
          S.poly(pts, Object.assign({ c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: clamp(o.veilA || 0.33, 0.3, 0.36), w: 0, sharp: true }, REG));
        }
        S.line(qcx, qcy, qcx + Rr, qcy, Object.assign({ c: R.ring, w: small ? 1.6 : 2.4, a: 0.72, dash: [7, 6], noCut: true }, REG));
        if (!tiny) {
          for (const mc of mo.macs) S.dot(mx(mc.cx), my(mc.cy), macR * 1.32, { c: H.paper, fc: H.paper, fill: 'solid', w: 0, a: 0.92 });
          for (const tc of mo.tCells) S.dot(mx(tc.cx), my(tc.cy), tR + (small ? 1.4 : 3.5), { c: H.paper, fc: H.paper, fill: 'solid', w: 0, a: 0.92 });
        }
      });
      mo.macs.forEach((mc, i) => S.cell(kidney(mx(mc.cx), my(mc.cy), macR, mc.ang), { c: R.mac, fillAlpha: 0.85, lc: H.cell.ink, seed: 300 + i }));
      if (o.pips !== false) for (const tc of mo.tCells) S.pip(mx(tc.cx), my(tc.cy), tR, { c: R.t, lc: H.cell.ink, seed: 200 + tc.id });
      m.withReg(S, () => {
        S.circle(qcx, qcy, Rr, Object.assign({ c: H.ink, fill: null, w: small ? 4 : 8, a: 0.36, overshoot: 0 }, REG));
        S.circle(qcx, qcy, Rr, Object.assign({ c: R.ring, fill: null, w: small ? 2.6 : (o.ringW || 4.6), dash: small ? [8, 6] : [14, 9], overshoot: 0 }, REG));
      });
      S.pip(qcx, qcy, small ? 4 : 7.5, { c: R.ring, lc: H.cell.ink, seed: 99 });
    });
    return { qcx, qcy, R: Rr };
  }

  const umPerPx = (mo, tBox) => mo.spanUm / Math.min(tBox.w, tBox.h);

  P.tissueScene = (key) => ({
    id: 'w4a-tissue-' + key, dur: 1, seed: 51, static: true,
    draw(S) {
      frame(S);
      // sheet 1: A = H&E + niche (ruler + composition layout); B = the pure H&E slide (no niche, no veil)
      if (key === 'B') tissueSlide(S, { x: 200, y: 90, w: 1520, h: 900 }, TISSUE);
      else tissueC(S, { x: 200, y: 90, w: 1520, h: 900 }, 'l', TISSUE);
    },
  });

  // ---------- Pure H&E slide (histo mode) ----------
  // The mounted plate alone (no veil, no ring), a 50 µm scale bar under it and a key column of the stain bodies.
  function tissueSlide(S, box, p) {
    const m = M(), H = heTok(S), sp = spec(p.seed), mo = morphOf(sp, p.radiusUm, p.maxUm), L = p.labels;
    S.plotBox(box.x, box.y, box.w, box.h, { seed: 24 });
    const pad = 44, botH = 92, side = box.h - pad * 2 - botH;
    const tBox = { x: box.x + 96, y: box.y + pad, w: side, h: side };
    mount(S, tBox);
    drawPatch(S, tBox, sp, { hd: true, mo: null });
    const upp = umPerPx(mo, tBox);
    if (has(p, 'scale')) keep(S, () => m.scaleBar(S, tBox.x, tBox.y + side + 30, p.scaleUm / upp, { value: p.scaleUm, unit: p.unit, labelDy: 35, size: 34 }));
    if (!has(p, 'annotations')) return { mo, tBox };
    const kx = tBox.x + side + 96, ky = tBox.y + 24, step = 92;
    const rows = [
      { name: L.nucleus, draw: (x, y) => S.cell(lobed([x, y], [0, 1], [1, 0], 14, 5.4, lcg(3)), { c: H.cell.c2, fillAlpha: 0.42, k: 1, lc: H.cell.ink, seed: 801 }) },
      { name: L.goblet, draw: (x, y) => S.path(dOf(lobed([x, y], [0, 1], [1, 0], 12, 7, lcg(5)), true), { c: H.c2, fc: H.paper, fill: 'solid', fillAlpha: 0.9, w: 1.2, a: 0.7 }) },
      { name: L.lymph, draw: (x, y) => S.cell(ell(x, y, 7.5, 7, 0.4, 10), { c: H.cell.c4, fillAlpha: 0.5, k: 1, lc: H.cell.ink, seed: 802 }) },
      { name: L.fibro, draw: (x, y) => S.cell(spindle(x, y, 17, 4.6, 0.5), { c: H.cell.c2, fillAlpha: 0.36, k: 1, lc: H.cell.ink, seed: 803 }) },
      { name: L.rbc, draw: (x, y) => S.cell(ell(x, y, 8.5, 7, 0.5, 12), { c: H.cell.c3, fillAlpha: 0.45, k: 1, lc: H.cell.c3, seed: 804 }) },
      { name: L.lumen, draw: (x, y) => { const lp = ell(x, y, 15, 13, 0.3, 24); S.path(dOf(lp, true), { c: H.paper, fc: H.paper, fill: 'solid', fillAlpha: 1, w: 0 }); hatch(S, lp, H.ink, 805, 6); S.poly(lp, { c: H.c3, fill: null, w: 3.5, pen: '4b', a: 0.8 }); } },
    ];
    keep(S, () => {
      S.label(kx, ky, L.slide, { size: 38, c: 'ink', font: 'display', anchor: 'start', preserveCase: true });
      rows.forEach((rw, i) => {
        const y = ky + 96 + i * step, x = kx + 26;
        m.withReg(S, () => S.circle(x, y, 27, Object.assign({ c: H.c1, fc: H.paper, fill: 'solid', fillAlpha: 1, w: 2.2, a: 0.9 }, REG)));
        S.crayon(ell(x, y, 25, 25, 0, 20), { c: H.c1, fa: 0.16, op: 0.22, gap: 4.5, seed: 820 + i });
        rw.draw(x, y);
        S.label(kx + 72, y, rw.name, { size: 36, c: 'ink', font: 'label', anchor: 'start', preserveCase: true });
      });
    });
    return { mo, tBox };
  }

  // ---------- Option C · stage-micrometer rulers + composition (generic over LOD and box) ----------
  // Every annotation sits in a dedicated band outside the patch:
  //   top band      radius dimLine + radius tag (separate from rulers so nothing overlaps or skips ticks)
  //   left/bottom   unbroken L-shaped µm stage-micrometer rulers + µm corner unit
  //   right column  composition panel (header + total on row 1, wax bar, aligned rows, scale bar at ryB)
  // m centers the patch with radius above and scale bar + T-cell pip count below; s is patch + ring only.
  function tissueC(S, box, lod, p) {
    const m = M(), R = roleT(S), sp = spec(p.seed), mo = morphOf(sp, p.radiusUm, p.maxUm), L = p.labels;
    const nicheOn = has(p, 'niche');
    S.plotBox(box.x, box.y, box.w, box.h, { seed: 23 });
    if (lod === 's') {
      const side = Math.min(box.w, box.h) - 32, tBox = { x: box.x + (box.w - side) / 2, y: box.y + (box.h - side) / 2, w: side, h: side };
      mount(S, tBox);
      drawPatch(S, tBox, sp, { hd: false, mo: nicheOn ? mo : null });
      if (nicheOn) niche(S, tBox, mo, p, { veil: null, pips: has(p, 'pips') });
      return { mo, tBox };
    }
    if (lod === 'm') {
      const pad = 22, topH = 78, botH = 76;
      const side = Math.floor(Math.min(box.h - pad * 2 - topH - botH, box.w - pad * 2));
      const tBox = { x: box.x + (box.w - side) / 2, y: box.y + pad + topH, w: side, h: side };
      mount(S, tBox);
      drawPatch(S, tBox, sp, { hd: true, mo: nicheOn ? mo : null });
      if (!nicheOn) return { mo, tBox };
      const g = niche(S, tBox, mo, p, { veil: 'outside', veilA: 0.33, pips: has(p, 'pips'), ringW: 4 });
      const upp = umPerPx(mo, tBox), dimY = tBox.y - 22;
      keep(S, () => {
        if (has(p, 'annotations')) {
          m.withReg(S, () => {
            for (const xx of [g.qcx, g.qcx + g.R]) {
              S.line(xx, g.qcy, xx, tBox.y, Object.assign({ c: R.ring, w: 1.6, a: 0.35, dash: [6, 6], noCut: true }, REG));
              S.line(xx, tBox.y - 3, xx, dimY - 7, Object.assign({ c: R.ring, w: 2, a: 0.85, noCut: true }, REG));
            }
          });
          m.dimLine(S, g.qcx, dimY, g.qcx + g.R, dimY, { c: R.ring, w: 'guide', witness: false, label: null });
          S.label(g.qcx + g.R * 0.5, dimY - 32, `${Math.round(p.radiusUm)} ${p.unit}`, { size: 34, c: dark(S) ? 'ink' : 'c3', font: 'num', preserveCase: true });
        }
        const by = tBox.y + side + 20, sx = box.x + pad + 32, sLen = p.scaleUm / upp;
        const tw = (str) => { const v = m.measuredWidth && m.measuredWidth(S, str, 34, 'label'); return v != null ? v : str.length * 34 * 0.62; };
        if (has(p, 'scale')) {
          m.scaleBar(S, sx, by, sLen, { value: p.scaleUm, unit: p.unit, labelDy: 34, size: 34 });
        }
        if (has(p, 'pips')) {
          // pip keeps >= 16 px from the label glyphs and >= 16 px from the scale label; short text if it would not
          const rx = box.x + box.w - pad - 10, pipR = 9, gap = 16;
          const scaleR = has(p, 'scale') ? sx + sLen / 2 + tw(`${p.scaleUm} ${p.unit}`) / 2 : box.x + pad;
          const fits = (str) => rx - tw(str) - gap - 2 * pipR - gap >= scaleR;
          const cellTxt = box.w >= 460 && fits(`${L.tcell} × ${mo.nT}`) ? `${L.tcell} × ${mo.nT}` : `T × ${mo.nT}`;
          const lblBox = S.label(rx, by + 34, cellTxt, { size: 34, c: 'ink', font: 'label', anchor: 'end', preserveCase: true });
          const txtL = Math.min(rx - tw(cellTxt), (lblBox && lblBox.x != null) ? lblBox.x : Infinity);
          S.pip(txtL - gap - pipR, by + 34, pipR, { c: R.t, seed: 410 });
        }
      });
      return { mo, tBox };
    }
    const compact = box.w < 1100;
    const pad = compact ? 24 : 34, topH = 124, botH = 98;
    const leftW = compact ? 114 : 128, gapP = compact ? 38 : 64;
    const minPW = compact ? 368 : 460, maxSide = compact ? 440 : 580;
    const side = Math.floor(Math.min(maxSide, box.h - pad * 2 - topH - botH, box.w - pad * 2 - leftW - gapP - minPW));
    const pw = Math.min(compact ? 380 : 520, box.w - pad * 2 - leftW - side - gapP);
    const totalW = leftW + side + gapP + pw, totalH = topH + side + botH;
    const xOrigin = box.x + Math.round((box.w - totalW) * 0.5);
    const yOrigin = box.y + Math.round((box.h - totalH) * 0.5);
    const tBox = { x: xOrigin + leftW, y: yOrigin + topH, w: side, h: side }, T = tBox.y;
    mount(S, tBox);
    drawPatch(S, tBox, sp, { hd: true, mo: nicheOn ? mo : null });
    if (!nicheOn) return { mo, tBox };
    const g = niche(S, tBox, mo, p, { veil: 'outside', veilA: 0.33, pips: has(p, 'pips'), ringW: 5 });
    const upp = umPerPx(mo, tBox), rxL = tBox.x - 18, ryB = T + side + 18, dimY = T - 34;
    if (has(p, 'annotations')) keep(S, () => {
      // top band: niche radius bracket + tag (cleanly separate from bottom/left µm rulers)
      m.withReg(S, () => {
        for (const xx of [g.qcx, g.qcx + g.R]) {
          S.line(xx, g.qcy, xx, T, Object.assign({ c: R.ring, w: 1.6, a: 0.35, dash: [6, 6], noCut: true }, REG));
          S.line(xx, T - 4, xx, dimY - 8, Object.assign({ c: R.ring, w: 2, a: 0.85, noCut: true }, REG));
        }
      });
      m.dimLine(S, g.qcx, dimY, g.qcx + g.R, dimY, { c: R.ring, w: 'guide', witness: false, label: null });
      const tagCx = clamp(g.qcx + g.R * 0.5, tBox.x + 115, tBox.x + side - 50);
      S.tag(tagCx, dimY - 48, `${L.radius} = ${Math.round(p.radiusUm)} ${p.unit}`, { c: 'c3', size: 36, preserveCase: true });
      // unbroken L-shaped µm rulers along left and bottom edges
      const labelStep = (50 / upp >= 92) ? 50 : 100;
      m.withReg(S, () => {
        S.line(rxL, T, rxL, T + side, Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
        S.line(tBox.x, ryB, tBox.x + side, ryB, Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
        for (let um = 0; um <= mo.spanUm + 0.01; um += 10) {
          const isMaj = um % labelStep === 0, isMed = um % 50 === 0;
          const tkLen = isMaj ? 18 : (isMed ? 14 : 8);
          const x = tBox.x + um / upp, y = T + um / upp;
          S.line(x, ryB, x, ryB + tkLen, Object.assign({ c: isMaj ? 'ink' : 'mute', w: isMaj ? 2.4 : 1.6 }, REG));
          S.line(rxL, y, rxL - tkLen, y, Object.assign({ c: isMaj ? 'ink' : 'mute', w: isMaj ? 2.4 : 1.6 }, REG));
        }
      });
      for (let um = 0; um <= mo.spanUm + 0.01; um += labelStep) {
        const x = tBox.x + um / upp, y = T + um / upp;
        S.label(x, ryB + 44, String(um), { size: 34, c: 'mute', font: 'num' });
        S.label(rxL - 24, y, String(um), { size: 34, c: 'mute', font: 'num', anchor: 'end' });
      }
      S.label(rxL - 24, ryB + 44, p.unit, { size: 34, c: 'mute', font: 'num', anchor: 'end', preserveCase: true });
    });
    const px0 = tBox.x + side + gapP;
    if (has(p, 'scale')) keep(S, () => m.scaleBar(S, px0, ryB + 9, p.scaleUm / upp, { value: p.scaleUm, unit: p.unit, labelDy: 35, size: 34 }));
    if (!has(p, 'annotations')) return { mo, tBox };
    // composition panel (right column, top-aligned with the patch)
    const rows = [
      { kind: 'pip', tok: R.t, name: L.tcell, n: mo.nT },
      { kind: 'mac', tok: R.mac, name: L.mac, n: mo.nMac },
      { kind: 'fibro', tok: 'c2', name: L.fibro, n: mo.nFibro },
      { kind: 'epi', tok: 'mute', name: L.epi, n: mo.nEpi },
    ];
    const tot = Math.max(1, mo.nTotal), step = clamp((side - 145) / 4, 54, 84);
    keep(S, () => {
      S.label(px0, T + 18, L.niche, { size: compact ? 34 : 38, c: 'ink', font: 'display', anchor: 'start' });
      S.label(px0 + pw, T + 18, String(mo.nTotal), { size: compact ? 36 : 40, c: 'ink', font: 'num', anchor: 'end' });
      S.bar(px0, T + 54, pw, 34, rows.map((r) => ({ frac: r.n / tot, c: r.tok })), { ticks: false });
      rows.forEach((rw, i) => {
        const y = T + 132 + i * step;
        if (rw.kind === 'pip') S.pip(px0 + 16, y, 12, { c: rw.tok, seed: 700 });
        else if (rw.kind === 'mac') S.cell(kidney(px0 + 16, y, 15, 0.6), { c: rw.tok, fillAlpha: 0.85, seed: 701 });
        else if (rw.kind === 'fibro') S.cell(spindle(px0 + 16, y, 20, 7, 0.3), { c: rw.tok, fillAlpha: 0.85, seed: 702 });
        else S.cell(ell(px0 + 16, y, 12, 16, 0.3, 12), { c: rw.tok, fillAlpha: 0.7, seed: 703 });
        S.label(px0 + 48, y, rw.name, { size: compact ? 34 : 36, c: 'ink', font: 'label', anchor: 'start', preserveCase: true });
        S.label(px0 + pw, y, String(rw.n), { size: compact ? 36 : 38, c: rw.tok === 'mute' ? 'ink' : rw.tok, font: 'num', anchor: 'end' });
      });
    });
    return { mo, tBox };
  }

  // LOD comparison scene: s / m / l of the H&E + niche component (C layout), LOD-invariant counts.
  P.lodScene = () => ({
    id: 'w4a-tissue-lod', dur: 1, seed: 52, static: true,
    draw(S) {
      frame(S);
      const p = TISSUE;
      const s = tissueC(S, { x: 110, y: 190, w: 180, h: 180 }, 's', p);
      const mm = tissueC(S, { x: 340, y: 190, w: 480, h: 440 }, 'm', p);
      const l = tissueC(S, { x: 880, y: 190, w: 900, h: 760 }, 'l', p);
      keep(S, () => {
        S.tag(200, 136, 's', { c: 'c4', size: 36 });
        S.tag(580, 136, 'm', { c: 'c4', size: 36 });
        S.tag(1330, 136, 'l', { c: 'c4', size: 36 });
        S.label(110, 720, `${p.labels.tcell} × ${s.mo.nT} · ${mm.mo.nT} · ${l.mo.nT}`, { size: 36, c: 'mute', font: 'label', anchor: 'start', preserveCase: true });
      });
      P.lodCounts = [s.mo.nT, mm.mo.nT, l.mo.nT];
    },
  });

  // ======================================================================================
  // TOGGLE SWITCH
  // ======================================================================================
  const H = { b0: 0.2, a1: 5.2, a2: 2.2, n: 3 };
  function evalU(y) {
    const x = H.b0 + H.a1 / (1 + Math.pow(y, H.n)), r = H.a2 / (y - H.b0) - 1;
    return r <= 0 ? Infinity : x / Math.pow(r, 1 / H.n) - 1;
  }
  function solveY(uT, yLo, yHi) {
    const fLo = evalU(yLo) - uT; let lo = yLo, hi = yHi;
    for (let k = 0; k < 36; k++) { const mid = (lo + hi) / 2; if (fLo * (evalU(mid) - uT) <= 0) hi = mid; else lo = mid; }
    const y = (lo + hi) / 2; return { u: uT, y, x: H.b0 + H.a1 / (1 + Math.pow(y, H.n)) };
  }
  const CURVE = (() => {
    let yUp = 0.645, uUp = -Infinity, yDn = 1.99, uDn = Infinity;
    for (let y = 0.3; y <= 2.25; y += 0.002) { const u = evalU(y); if (y < 1.3 && u > uUp) { uUp = u; yUp = y; } if (y > 1.3 && u < uDn) { uDn = u; yDn = y; } }
    const X = (y) => H.b0 + H.a1 / (1 + Math.pow(y, H.n));
    const low = []; for (let i = 0; i <= 40; i++) { const y = 0.205 + ((yUp - 0.205) * i) / 40, u = evalU(y); if (u >= 0 && u <= uUp + 1e-4) low.push({ u, y, x: X(y) }); }
    low.push({ u: uUp, y: yUp, x: X(yUp) });
    const mid = []; for (let i = 0; i <= 32; i++) { const y = yUp + ((yDn - yUp) * i) / 32; mid.push({ u: evalU(y), y, x: X(y) }); }
    const high = [{ u: uDn, y: yDn, x: X(yDn) }]; for (let i = 1; i <= 48; i++) high.push(solveY(uDn + ((2.2 - uDn) * i) / 48, yDn, 2.3998));
    return { low, mid, high, foldUp: low[low.length - 1], foldDown: high[0] };
  })();
  function atU(br, u) {
    for (let i = 0; i < br.length - 1; i++) { const a = br[i], b = br[i + 1]; if ((u >= a.u && u <= b.u) || (u <= a.u && u >= b.u)) { const f = Math.abs(b.u - a.u) > 1e-6 ? (u - a.u) / (b.u - a.u) : 0; return { u, y: a.y + (b.y - a.y) * f, x: a.x + (b.x - a.x) * f }; } }
    return null;
  }
  function toggleState(p) {
    const u = clamp(p.u, 0, 2.2), dir = p.dir || 'up';
    const high = dir === 'down' ? u >= CURVE.foldDown.u : u > CURVE.foldUp.u;
    const pt = high ? (atU(CURVE.high, u) || CURVE.high[CURVE.high.length - 1]) : (atU(CURVE.low, u) || CURVE.low[0]);
    return { u, dir, branch: high ? 'high' : 'low', y: pt.y, x: pt.x, lacIBound: !high, tetRBound: high };
  }
  function toggleEq(u) {
    const f = (y) => { const x = H.b0 + H.a1 / (1 + Math.pow(y, H.n)); return H.b0 + H.a2 / (1 + Math.pow(x / (1 + u), H.n)) - y; };
    const roots = []; let py = 0.05, pf = f(py);
    for (let y = 0.08; y <= 3.0; y += 0.03) {
      const v = f(y);
      if (pf * v <= 0) {
        let lo = py, hi = y; for (let k = 0; k < 30; k++) { const md = (lo + hi) / 2; if (f(lo) * f(md) <= 0) hi = md; else lo = md; }
        const yr = (lo + hi) / 2, sl = (f(yr + 1e-4) - f(yr - 1e-4)) / 2e-4;
        roots.push({ x: H.b0 + H.a1 / (1 + Math.pow(yr, H.n)), y: yr, kind: sl < 0 ? 'stable' : 'saddle' });
      }
      py = y; pf = v;
    }
    return roots;
  }
  const toggleRhs = (x, y, u) => [H.b0 + H.a1 / (1 + Math.pow(Math.max(0, y), H.n)) - x, H.b0 + H.a2 / (1 + Math.pow(Math.max(0, x) / (1 + Math.max(0, u)), H.n)) - y];
  const protNames = (p) => p.proteins || p.genes.map((g) => g.charAt(0).toUpperCase() + g.slice(1));
  const TOK = { lac: 'c2', tet: 'c1', ans: 'c3', ctrl: 'c4' };

  // one cassette on a DNA line: [promoter | operator | gene]
  function cassette(S, x0, yD, w, k, siteTok, geneTok, name, on) {
    const m = M();
    const prH = 30 * k, prL = 24 * k, opW = 52 * k, opH = 26 * k, gH = 52 * k;
    const prX = x0 + w * 0.03, opX = prX + prL + 26 * k, gX = opX + opW + 18 * k, gW = x0 + w * 0.97 - gX, tip = Math.min(gH * 0.6, gW * 0.2);
    m.withReg(S, () => {
      S.path([[prX, yD], [prX, yD - prH], [prX + prL, yD - prH]], Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
      const hs = Math.max(6, prH * 0.28);
      S.poly([[prX + prL - hs, yD - prH - hs], [prX + prL + hs * 0.8, yD - prH], [prX + prL - hs, yD - prH + hs]], Object.assign({ sharp: true, c: 'ink', fc: 'ink', fill: 'solid', w: 0 }, REG));
    });
    S.cell(rr(opX, yD - opH / 2, opW, opH, 6), { c: siteTok, fillAlpha: 0.38, seed: Math.round(opX) });
    const gpts = [[gX, yD - gH / 2], [gX + gW - tip, yD - gH / 2], [gX + gW, yD], [gX + gW - tip, yD + gH / 2], [gX, yD + gH / 2]];
    if (on) S.cell(gpts, { c: geneTok, fillAlpha: 0.9, seed: Math.round(gX) });
    else {
      S.crayon(gpts, { c: geneTok, wash: true, seed: Math.round(gX) });
      m.withReg(S, () => S.poly(gpts, Object.assign({ sharp: true, c: geneTok, fill: null, w: 2.4, dash: [9, 7] }, REG)));
    }
    S.label(gX + (gW - tip) / 2, yD, name, { size: Math.max(34, Math.round(36 * Math.min(1.1, k))), c: on ? (dark(S) ? 'deep' : 'paper') : 'ink', font: 'label', preserveCase: true });
    return { op: { x: opX, y: yD - opH / 2, w: opW, h: opH, cx: opX + opW / 2 }, gene: { x: gX, y: yD - gH / 2, w: gW, h: gH, cx: gX + (gW - tip) / 2 } };
  }
  // DNA backbone drawn in pieces so it never runs under a gene body (or its name)
  function dna(S, x0, x1, y, genes) {
    let x = x0;
    M().withReg(S, () => {
      for (const g of genes.slice().sort((a, b) => a.x - b.x)) { if (g.x - 2 > x) S.line(x, y, g.x - 2, y, Object.assign({ c: 'ink', w: M().w(S, 'guide') }, REG)); x = g.x + g.w + 2; }
      if (x1 > x) S.line(x, y, x1, y, Object.assign({ c: 'ink', w: M().w(S, 'guide') }, REG));
    });
  }
  const dimer = (S, cx, cy, r, tok, seed) => { S.pip(cx - r * 0.72, cy, r, { c: tok, seed }); S.pip(cx + r * 0.72, cy, r, { c: tok, seed: seed + 1 }); };
  const inducer = (S, cx, cy, r, seed) => S.cell(hex(cx, cy, r), { c: TOK.ctrl, fillAlpha: 0.9, seed });

  // circuit, layout 'row' (one DNA line, two cassettes) or 'stack' (two DNA lines)
  function circuit(S, band, st, p, layout) {
    const m = M(), [gA, gB] = p.genes;
    const k = layout === 'row' ? clamp(band.w / 1050, 0.8, 1.4) : clamp(band.w / 520, 0.8, 1.1);
    const rD = 19 * k;
    if (layout === 'row') {
      const yD = band.y + band.h * 0.56, casW = band.w * 0.5;
      const cA = cassette(S, band.x, yD, casW, k, TOK.tet, TOK.lac, gA, !st.tetRBound);
      const cB = cassette(S, band.x + casW, yD, casW, k, TOK.lac, TOK.tet, gB, !st.lacIBound);
      dna(S, band.x, band.x + band.w, yD, [cA.gene, cB.gene]);
      const dy = cA.op.y - rD + 3;
      if (st.tetRBound) dimer(S, cA.op.cx, dy, rD, TOK.tet, 11);
      const fx = cB.op.cx + rD * 4.2, fy = band.y + 62 * k;
      if (st.lacIBound) dimer(S, cB.op.cx, dy, rD, TOK.lac, 13);
      else { dimer(S, fx, fy, rD, TOK.lac, 13); inducer(S, fx - rD * 0.72, fy - rD * 1.15, 9 * k, 21); inducer(S, fx + rD * 0.72, fy - rD * 1.15, 9 * k, 22); }
      const yTop = band.y + 20 * k, yBot = band.y + band.h - 14 * k;
      m.bluntArrow(S, [[cA.gene.cx, cA.gene.y - 4], [cA.gene.cx, yTop], [cB.op.cx, yTop], [cB.op.cx, st.lacIBound ? dy - rD - 8 : cB.op.y - 12]], { c: TOK.lac, w: st.lacIBound ? 4 : 3, a: st.lacIBound ? 1 : 0.4, dash: st.lacIBound ? null : [8, 7], bar: 14 });
      m.bluntArrow(S, [[cB.gene.cx, cB.gene.y + cB.gene.h + 4], [cB.gene.cx, yBot], [cA.op.cx, yBot], [cA.op.cx, cA.op.y + cA.op.h + 12]], { c: TOK.tet, w: st.tetRBound ? 4 : 3, a: st.tetRBound ? 1 : 0.4, dash: st.tetRBound ? null : [8, 7], bar: 14 });
      const nInd = Math.round(clamp(st.u / 2.2, 0, 1) * 8), px0 = fx + rD * 3.2;
      for (let i = 0; i < nInd; i++) inducer(S, px0 + (i % 4) * 30 * k, fy - 18 * k + Math.floor(i / 4) * 28 * k, 9 * k, 40 + i);
      return { cA, cB };
    }
    // stack: cassette A on top DNA line, cassette B below; arms run in the right gutter (lacI) and left gutter (tetR)
    const y1 = band.y + band.h * 0.33, y2 = band.y + band.h * 0.8, x0 = band.x + 54, w = band.w - 108;
    const cA = cassette(S, x0, y1, w, k, TOK.tet, TOK.lac, gA, !st.tetRBound);
    const cB = cassette(S, x0, y2, w, k, TOK.lac, TOK.tet, gB, !st.lacIBound);
    dna(S, x0, x0 + w, y1, [cA.gene]); dna(S, x0, x0 + w, y2, [cB.gene]);
    if (st.tetRBound) dimer(S, cA.op.cx, cA.op.y - rD + 3, rD, TOK.tet, 11);
    if (st.lacIBound) dimer(S, cB.op.cx, cB.op.y - rD + 3, rD, TOK.lac, 13);
    else {
      const fx = cB.op.cx + 120 * k, fy = cB.op.y - 50 * k;
      dimer(S, fx, fy, rD, TOK.lac, 13); inducer(S, fx - rD * 0.72, fy - rD * 1.15, 9 * k, 21); inducer(S, fx + rD * 0.72, fy - rD * 1.15, 9 * k, 22);
    }
    const gR = x0 + w + 28, gL = x0 - 30;
    m.bluntArrow(S, [[cA.gene.x + cA.gene.w - 4, y1 + 30 * k], [gR, y1 + 30 * k], [gR, (y1 + y2) / 2 + 10], [cB.op.cx - 44 * k, (y1 + y2) / 2 + 10], [cB.op.cx - 44 * k, cB.op.y - 8]], { c: TOK.lac, w: st.lacIBound ? 4 : 3, a: st.lacIBound ? 1 : 0.4, dash: st.lacIBound ? null : [8, 7], bar: 13 });
    m.bluntArrow(S, [[cB.gene.cx, y2 + 30 * k], [cB.gene.cx, y2 + 52 * k], [gL, y2 + 52 * k], [gL, y1 + 34 * k], [cA.op.cx, y1 + 34 * k], [cA.op.cx, cA.op.y + cA.op.h + 10]], { c: TOK.tet, w: st.tetRBound ? 4 : 3, a: st.tetRBound ? 1 : 0.4, dash: st.tetRBound ? null : [8, 7], bar: 13 });
    return { cA, cB };
  }

  // S-curve: dimmed crayon wash bistable band, low / unstable / high branches, fold jumps, glowing state pip
  function scurve(S, b, st, p, o) {
    const m = M(), prot = protNames(p);
    S.plotBox(b.x, b.y, b.w, b.h, { seed: o.seed || 24 });
    const ax = m.axisPro(S, {
      x: b.x + 120, y: b.y + 70, w: b.w - 190, h: b.h - 190, xr: [0, 2.2], yr: [0, 2.6],
      xt: [0, 1, 2], yt: [0, 1, 2], xl: `${p.inducerLabel} ${p.driverSym}`, yl: prot[1], xlOffset: 72, ylDx: -10, ylDy: 34, ylAnchor: 'start',
    });
    const xa = ax.px(CURVE.foldDown.u), xb = ax.px(CURVE.foldUp.u);
    S.crayon(rr(xa, ax.y, xb - xa, ax.h, 4), { c: TOK.ctrl, wash: true, seed: 33 });
    m.withReg(S, () => {
      S.path(CURVE.low.map((q) => [ax.px(q.u), ax.py(q.y)]), Object.assign({ c: TOK.lac, w: 5 }, REG));
      S.path(CURVE.mid.map((q) => [ax.px(q.u), ax.py(q.y)]), Object.assign({ c: 'mute', w: 2.4, dash: [8, 7] }, REG));
      S.path(CURVE.high.map((q) => [ax.px(q.u), ax.py(q.y)]), Object.assign({ c: TOK.tet, w: 5 }, REG));
    });
    const fuH = atU(CURVE.high, CURVE.foldUp.u), fdL = atU(CURVE.low, CURVE.foldDown.u);
    if (fuH) m.vector(S, xb, ax.py(CURVE.foldUp.y) - 12, xb, ax.py(fuH.y) + 14, { c: TOK.tet, w: 'fine', dash: [6, 5] });
    if (fdL) m.vector(S, xa, ax.py(CURVE.foldDown.y) + 12, xa, ax.py(fdL.y) - 14, { c: TOK.lac, w: 'fine', dash: [6, 5] });
    S.pip(xb, ax.py(CURVE.foldUp.y), 8, { c: TOK.ctrl, filled: false, seed: 50 });
    S.pip(xa, ax.py(CURVE.foldDown.y), 8, { c: TOK.ctrl, filled: false, seed: 51 });
    const sx = ax.px(st.u), sy = ax.py(st.y);
    S.g({ live: 1 }, () => { S.pip(sx, sy, 14, { c: TOK.ans, seed: 52, live: 1 }); S.focusGlow({ x: sx - 20, y: sy - 20, w: 40, h: 40, r: 20 }, { tok: 'c3' }); });
    if (o.tag !== false) keep(S, () => S.tag(ax.px(2.0), ax.py(0.3), `${p.driverSym} = ${st.u.toFixed(2)}`, { math: true, c: TOK.ctrl, size: 38 }));
    return ax;
  }

  // phase inset (toggle mode): two nullclines, sparse calm quiver, stable / saddle fixed points, current state lit
  function toggleInset(S, b, st, p, o) {
    const m = M(), prot = protNames(p), u = st.u, eqs = toggleEq(u);
    S.plotBox(b.x, b.y, b.w, b.h, { seed: (o && o.seed) || 25 });
    const ax = m.axisPro(S, { x: b.x + 96, y: b.y + 70, w: b.w - 150, h: b.h - 180, xr: [0, 5.6], yr: [0, 2.8], xl: prot[0], yl: prot[1], xlOffset: 50, ylDx: -6, ylDy: 34, ylAnchor: 'start' });
    const pxX = ax.w / 5.6, pxY = ax.h / 2.8;
    m.quiver(S, { x: ax.x, y: ax.y, w: ax.w, h: ax.h }, (uu, vv) => {
      const [dx, dy] = toggleRhs(uu * 5.6, (1 - vv) * 2.8, u), X = dx * pxX, Y = -dy * pxY, mg = Math.hypot(X, Y);
      return mg > 1e-9 ? [X / mg, Y / mg] : [0, 0];
    }, { cols: 6, rows: 4, maxSpeed: 1, maxFrac: 0.5, a: 0.55, w: 2 });
    const n1 = [], n2 = [];
    for (let i = 0; i <= 64; i++) {
      const yv = 0.05 + (2.7 * i) / 64; n1.push([ax.px(0.2 + 5.2 / (1 + Math.pow(yv, 3))), ax.py(yv)]);
      const x2 = (5.5 * i) / 64; n2.push([ax.px(x2), ax.py(0.2 + 2.2 / (1 + Math.pow(x2 / (1 + u), 3)))]);
    }
    S.clip({ x: ax.x, y: ax.y, w: ax.w, h: ax.h }, () => m.withReg(S, () => {
      S.path(n1, Object.assign({ c: TOK.lac, w: 3.6 }, REG));
      S.path(n2, Object.assign({ c: TOK.tet, w: 3.6, dash: [10, 6] }, REG));
    }));
    const stable = eqs.filter((e) => e.kind === 'stable').sort((a, b2) => a.y - b2.y);
    const sel = st.branch === 'high' ? stable[stable.length - 1] : stable[0];
    eqs.forEach((e) => m.fixedPoint(S, ax.px(e.x), ax.py(e.y), e.kind, { c: e.kind === 'stable' ? (e === sel ? TOK.ans : 'mute') : TOK.ctrl, r: 8 }));
    if (sel) S.focusGlow({ x: ax.px(sel.x) - 18, y: ax.py(sel.y) - 18, w: 36, h: 36, r: 18 }, { tok: 'c3', live: 1 });
    return { ax, eqs };
  }

  P.toggleScene = (key) => ({
    id: 'w4a-toggle-' + key, dur: 1, seed: 53, static: true,
    draw(S) {
      frame(S);
      const p = TOGGLE, st = toggleState(p);
      if (key === 'A') {
        // stacked: circuit band on top, S-curve (left) + phase inset (right) below
        S.plotBox(200, 90, 1520, 330, { seed: 26 });
        keep(S, () => circuit(S, { x: 250, y: 104, w: 1420, h: 300 }, st, p, 'row'));
        scurve(S, { x: 200, y: 460, w: 900, h: 530 }, st, p, { seed: 27 });
        toggleInset(S, { x: 1140, y: 460, w: 580, h: 530 }, st, p, { seed: 28 });
      } else if (key === 'B') {
        // S-curve hero on the left; compact stacked circuit + phase inset in a right column
        scurve(S, { x: 200, y: 90, w: 940, h: 900 }, st, p, { seed: 29 });
        S.plotBox(1180, 90, 540, 430, { seed: 30 });
        keep(S, () => circuit(S, { x: 1190, y: 110, w: 520, h: 390 }, st, p, 'stack'));
        toggleInset(S, { x: 1180, y: 560, w: 540, h: 430 }, st, p, { seed: 31 });
      } else {
        // linked strip: circuit | S-curve | phase plane, joined by an inducer dose gauge along the bottom
        S.plotBox(200, 90, 1520, 300, { seed: 32 });
        keep(S, () => circuit(S, { x: 250, y: 104, w: 1420, h: 270 }, st, p, 'row'));
        const ax = scurve(S, { x: 200, y: 420, w: 740, h: 440 }, st, p, { seed: 33, tag: false });
        toggleInset(S, { x: 980, y: 420, w: 740, h: 440 }, st, p, { seed: 34 });
        keep(S, () => {
          const gx = 330, gw = 1240, gy = 912;
          S.bar(gx, gy - 18, gw, 36, st.u / 2.2, { c: TOK.ctrl, ticks: false });
          M().withReg(S, () => {
            for (const f of [CURVE.foldDown.u, CURVE.foldUp.u]) S.line(gx + gw * f / 2.2, gy - 30, gx + gw * f / 2.2, gy + 30, Object.assign({ c: 'ink', w: 2.4 }, REG));
          });
          S.label(gx - 20, gy, p.inducerLabel, { size: 36, c: TOK.ctrl, font: 'label', anchor: 'end', preserveCase: true });
          S.tag(gx + gw + 80, gy, `${p.driverSym} = ${st.u.toFixed(2)}`, { math: true, c: TOK.ctrl, size: 36 });
          void ax;
        });
      }
    },
  });

  // ======================================================================================
  // PHASE PORTRAIT (FitzHugh-Nagumo)
  // ======================================================================================
  const FHN = { a: 0.7, b: 0.8, tau: 12.5 };
  const fhn = (v, w, I) => [v - (v * v * v) / 3 - w + I, (v + FHN.a - FHN.b * w) / FHN.tau];
  function fhnFixed(I) {
    const f = (v) => v - (v * v * v) / 3 + I - (v + FHN.a) / FHN.b; let lo = -2.5, hi = 2.5;
    for (let k = 0; k < 60; k++) { const md = (lo + hi) / 2; if (f(md) > 0) lo = md; else hi = md; }
    const v = (lo + hi) / 2, tr = 1 - v * v - FHN.b / FHN.tau;
    return { v, w: (v + FHN.a) / FHN.b, kind: tr > 0 ? 'unstable' : 'stable' };
  }
  P.fhnFixed = fhnFixed;
  function fhnSim(I, v0, w0, n, dt) {
    const out = []; let v = v0, w = w0;
    for (let i = 0; i <= n; i++) {
      out.push({ t: i * dt, v, w });
      const k1 = fhn(v, w, I), k2 = fhn(v + dt * k1[0] / 2, w + dt * k1[1] / 2, I), k3 = fhn(v + dt * k2[0] / 2, w + dt * k2[1] / 2, I), k4 = fhn(v + dt * k3[0], w + dt * k3[1], I);
      v += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); w += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    }
    return out;
  }
  function chevron(S, pts, idx, size, c) {
    const i0 = Math.max(0, idx - 2), i1 = Math.min(pts.length - 1, idx + 2);
    const dx = pts[i1][0] - pts[i0][0], dy = pts[i1][1] - pts[i0][1], len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len, [x, y] = pts[idx];
    M().withReg(S, () => S.poly([[x + ux * size, y + uy * size], [x - ux * size * 0.6 - uy * size * 0.75, y - uy * size * 0.6 + ux * size * 0.75], [x - ux * size * 0.2, y - uy * size * 0.2], [x - ux * size * 0.6 + uy * size * 0.75, y - uy * size * 0.6 - ux * size * 0.75]], Object.assign({ sharp: true, c, fc: c, fill: 'solid', w: 0 }, REG)));
  }
  const XR = [-2.2, 2.2], YR = [-0.8, 1.8];
  const COL = { v: 'c1', w: 'c4', ans: 'c3', drv: 'c2' };
  function calm(S, b, padL, padB) {
    M().withReg(S, () => M().rectSharp(S, b.x - (padL || 70), b.y - 26, b.w + (padL || 70) + 60, b.h + 26 + (padB || 70), { c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: dark(S) ? 0.78 : 0.9, w: 0 }));
  }

  // shared plane: nullclines (v solid hero, w dashed), I=0 ghost, orbit + chevrons, fixed point
  function plane(S, b, p, o) {
    const m = M(), I = p.I, L = p.labels, fp = fhnFixed(I);
    if (!o.noCalm) calm(S, b);
    const ax = m.axisPro(S, { tickC: 'ink', axisW: 3,
      x: b.x, y: b.y, w: b.w, h: b.h, xr: XR, yr: YR, xt: [-2, -1, 0, 1, 2], yt: [0, 1], xFmt: (v) => fmt(v, 0),
      xl: L.x, yl: L.y, xlAtEnd: true, xlEndGap: 20, ylLeftOfAxis: true, ylLeftGap: 54, yAxisAt: o.yAt, xAxisAt: o.xAt,
    });
    const traj = fhnSim(I, -1.0, -0.35, 360, 0.25), orbit = traj.slice(o.skip || 40).map((q) => [ax.px(q.v), ax.py(q.w)]);
    const vNull = (v) => v - (v * v * v) / 3 + I, wNull = (v) => (v + FHN.a) / FHN.b;
    S.clip({ x: ax.x, y: ax.y, w: ax.w, h: ax.h }, () => {
      if (o.under) o.under(ax, vNull, wNull);
      if (o.ghost !== false) ax.curve((v) => v - (v * v * v) / 3, { c: 'mute', w: 3, dash: [5, 8], a: 0.75 });
      // hero lines never dim under the scene focus (the field and the ghost stay quiet behind them)
      keep(S, () => {
        ax.curve(wNull, { c: 'paper', w: 10, a: 0.85 });
        ax.curve(wNull, { c: COL.w, w: 5.5, dash: [14, 8] });
        ax.curve(vNull, { c: 'paper', w: 13, a: 0.85 });
        ax.curve(vNull, { c: COL.v, w: 7.5 });
        if (has(p, 'trajectory')) {
          M().withReg(S, () => S.path(orbit, Object.assign({ c: 'ink', w: 5 }, REG)));
          for (const k of (o.chev || [14, 60, 118])) if (k < orbit.length) chevron(S, orbit, k, 17, 'ink');
        }
      });
    });
    keep(S, () => m.fixedPoint(S, ax.px(fp.v), ax.py(fp.w), fp.kind, { c: COL.ans, r: 13 }));
    return { ax, traj, orbit, fp, vNull, wNull };
  }

  function trace(S, b, pl, p, o) {
    const m = M(), L = p.labels, traj = pl.traj, T = traj[traj.length - 1].t;
    calm(S, b, 70, 60);
    const ax = m.axisPro(S, { tickC: 'ink', axisW: 3,
      x: b.x, y: b.y, w: b.w, h: b.h, xr: [0, T], yr: [-2.2, 2.2], xt: (o && o.xt) || [0, 30, 60], yt: [-2, 2], yFmt: (v) => fmt(v, 0),
      xl: L.t, yl: L.x, xlAtEnd: true, xlEndGap: 20, ylLeftOfAxis: true, ylLeftGap: 54,
    });
    keep(S, () => M().withReg(S, () => S.path(traj.map((q) => [ax.px(q.t), ax.py(q.v)]), Object.assign({ c: COL.v, w: 6 }, REG))));
    const e = traj[traj.length - 1];
    S.g({ live: 1 }, () => {
      S.pip(ax.px(e.t), ax.py(e.v), 13, { c: COL.ans, seed: 61, live: 1 });
      S.pip(pl.ax.px(e.v), pl.ax.py(e.w), 13, { c: COL.ans, seed: 62, live: 1 });
    });
    return ax;
  }

  P.phaseScene = (key) => ({
    id: 'w4a-phase-' + key, dur: 1, seed: 54, static: true,
    draw(S) {
      frame(S);
      const p = PHASE, L = p.labels, m = M();
      if (key === 'A') {
        // calm low-density quiver, header key row, trace card under the plane
        S.plotBox(200, 90, 1520, 600, { seed: 41 });
        const pb = { x: 360, y: 190, w: 1180, h: 430 };
        const pxV = pb.w / 4.4, pxW = pb.h / 2.6;
        calm(S, pb);
        m.quiver(S, pb, (uu, vv) => {
          const [dv, dw] = fhn(-2.2 + uu * 4.4, -0.8 + (1 - vv) * 2.6, p.I), X = dv * pxV, Y = -dw * pxW, mg = Math.hypot(X, Y);
          return mg > 1e-9 ? [X / mg * (0.45 + 0.55 * Math.tanh(mg / (pxV * 0.6))), Y / mg * (0.45 + 0.55 * Math.tanh(mg / (pxV * 0.6)))] : [0, 0];
        }, { cols: 10, rows: 4, maxSpeed: 1, maxFrac: 0.5, a: 0.6, w: 2.6 });
        const pl = plane(S, pb, p, { noCalm: true });
        keep(S, () => {
          const hy = 134;
          m.withReg(S, () => {
            S.line(360, hy, 410, hy, Object.assign({ c: COL.v, w: 7.5 }, REG));
            S.line(640, hy, 690, hy, Object.assign({ c: COL.w, w: 5.5, dash: [14, 8] }, REG));
            S.line(920, hy, 970, hy, Object.assign({ c: 'mute', w: 3, dash: [5, 8], a: 0.8 }, REG));
          });
          S.math(424, hy, L.vNull, { size: 40, c: COL.v, anchor: 'start' });
          S.math(704, hy, L.wNull, { size: 40, c: COL.w, anchor: 'start' });
          S.math(984, hy, `${L.driver}=0`, { size: 38, c: 'mute', anchor: 'start' });
          S.tag(1460, hy, `${L.driver} = ${p.I.toFixed(2)}`, { math: true, c: COL.drv, size: 40 });
        });
        S.plotBox(200, 730, 1520, 260, { seed: 42 });
        trace(S, { x: 360, y: 770, w: 1180, h: 150 }, pl, p);
      } else if (key === 'B') {
        // streamlets on a crayon-washed v'>0 region, direct curve labels, trace card on the right
        S.plotBox(200, 90, 1040, 900, { seed: 43 });
        const pb = { x: 340, y: 170, w: 820, h: 640 };
        const pl = plane(S, pb, p, {
          under: (ax, vNull) => {
            const pts = [];
            for (let i = 0; i <= 60; i++) { const v = -2.2 + 4.4 * i / 60; pts.push([ax.px(v), Math.min(ax.y + ax.h + 4, Math.max(ax.y - 4, ax.py(vNull(v))))]); }
            pts.push([ax.x + ax.w + 4, ax.y + ax.h + 4], [ax.x - 4, ax.y + ax.h + 4]);
            S.crayon(pts, { c: COL.v, wash: true, seed: 44 });
            // streamlets: uniform-length pixel-space flow segments from a sparse seed grid
            M().withReg(S, () => {
              for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
                let x = ax.x + (i + 0.5) * ax.w / 6, y = ax.y + (j + 0.5) * ax.h / 4;
                const pts2 = [[x, y]];
                for (let s = 0; s < 9; s++) {
                  const v = XR[0] + (x - ax.x) / ax.w * 4.4, w = YR[1] - (y - ax.y) / ax.h * 2.6;
                  const [dv, dw] = fhn(v, w, p.I), X = dv * ax.w / 4.4, Y = -dw * ax.h / 2.6, mg = Math.hypot(X, Y) || 1;
                  x += X / mg * 9; y += Y / mg * 9; pts2.push([x, y]);
                }
                // keep the v-nullcline tag (inside the loop, above the left branch) clear of streamlets
                const tx = ax.px(-1.25), ty = ax.py(0.75);
                if (pts2.some(([qx, qy]) => Math.abs(qx - tx) < 78 && Math.abs(qy - ty) < 40)) continue;
                S.path(pts2, Object.assign({ c: 'mute', w: 3, a: 0.75 }, REG));
                chevron(S, pts2, pts2.length - 1, 9, 'mute');
              }
            });
          },
        });
        const ax = pl.ax;
        keep(S, () => {
          S.tag(ax.px(-1.25), ax.py(0.75), L.vNull, { math: true, c: COL.v, size: 40 });
          S.tag(ax.px(0.15), ax.py(1.66), L.wNull, { math: true, c: COL.w, size: 40 });
          S.tag(ax.px(1.45), ax.py(-0.55), '\\dot{v}>0', { math: true, c: COL.v, size: 36 });
          S.tag(ax.x + ax.w - 70, ax.y + 34, `${L.driver} = ${p.I.toFixed(2)}`, { math: true, c: COL.drv, size: 40 });
        });
        S.plotBox(1280, 330, 440, 420, { seed: 45 });
        trace(S, { x: 1380, y: 400, w: 280, h: 250 }, pl, p, { xt: [0, 60] });
      } else {
        // no field: direction ticks on the nullclines only; one card, trace under a rule
        S.plotBox(200, 90, 1520, 900, { seed: 46 });
        const pb = { x: 360, y: 160, w: 1180, h: 470 };
        const pl = plane(S, pb, p, { chev: [20, 70] });
        const ax = pl.ax;
        keep(S, () => {
          for (const v of [-1.9, -1.35, 0.25, 0.9, 1.55]) {
            const w = pl.vNull(v); if (w < YR[0] + 0.15 || w > YR[1] - 0.15) continue;
            const s = Math.sign(fhn(v, w, p.I)[1]) || 1;
            m.vector(S, ax.px(v), ax.py(w) + s * 10, ax.px(v), ax.py(w) - s * 50, { c: COL.v, w: 'guide' });
          }
          for (const v of [-1.2, -0.55, 0.1, 0.55]) {
            const w = pl.wNull(v); if (w < YR[0] + 0.15 || w > YR[1] - 0.15) continue;
            const s = Math.sign(fhn(v, w, p.I)[0]) || 1;
            m.vector(S, ax.px(v) - s * 10, ax.py(w), ax.px(v) + s * 50, ax.py(w), { c: COL.w, w: 'guide' });
          }
          m.leader(S, [ax.px(-1.9), ax.py(pl.vNull(-1.9))], [470, 205], { label: L.vNull, c: COL.v, size: 40, within: { x: 380, y: 168, w: 360, h: 160 } });
          m.leader(S, [ax.px(0.6), ax.py(pl.wNull(0.6))], [1030, 205], { label: L.wNull, c: COL.w, size: 40, within: { x: 880, y: 168, w: 320, h: 120 } });
          S.tag(ax.x + ax.w - 80, ax.y + 40, `${L.driver} = ${p.I.toFixed(2)}`, { math: true, c: COL.drv, size: 40 });
          M().withReg(S, () => S.line(300, 712, 1620, 712, Object.assign({ c: 'mute', w: 2, a: 0.6 }, REG)));
        });
        trace(S, { x: 360, y: 760, w: 1180, h: 150 }, pl, p);
      }
    },
  });
})(window);
