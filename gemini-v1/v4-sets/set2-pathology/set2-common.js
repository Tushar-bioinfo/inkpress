// Set 2 / Pathology shared code for pages 2+ (page 1 keeps its own inline copy, approved as is).
// Blocks marked COPIED are verbatim from page-01-slide-to-stains.html, so every page draws the SAME seeded
// specimen and uses the SAME Beer-Lambert model.  Exposes window.Set2.
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const BG = Q.get('bg') || 'pastel';      // pastel (locked) | pastel-dots | dots
  const PI_ = +(Q.get('pi') || 0.6);       // pastel layer strength
  const PITCH = +(Q.get('pitch') || 20);
  const PAL = Ink.tokens.palettes.rose;
  const RP = window.RisoPens, f = RP.f, rng = RP.rng, pathD = RP.pathD;
  const TAU = Math.PI * 2;

  // ======================================================================================
  // 1. THE SPECIMEN: one seeded colon mucosa section, in slide-local px (0..W, 0..H).
  //    Crypts cut in cross-section: basement membrane -> pink columnar epithelium with basal
  //    nuclei and goblet cells -> open lumen. Lamina propria between them: lymphocytes,
  //    fibroblasts wrapped round the crypts, collagen fibres and one capillary with red cells.
  // ======================================================================================
  const W = 640, H = 560;
  function pointInPoly(px, py, pts) {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }
  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    pts.forEach((p) => { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  const inBox = (b, x, y) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

  const SP = (function build() {
    const R = rng(2207);
    const crypts = [];
    function makeCrypt(cx, cy, R0, asp, rot) {
      const g = { cx, cy, R: R0, asp, rot, er: R0 * asp * 1.08, p1: R() * TAU, p2: R() * TAU, p3: R() * TAU, lf: 0.3 + R() * 0.07 };
      const cr = Math.cos(rot), sr = Math.sin(rot);
      g.rM = (t) => g.R * (1 + 0.045 * Math.sin(3 * t + g.p1) + 0.03 * Math.sin(5 * t + g.p2));
      g.rL = (t) => g.R * g.lf * (1 + 0.14 * Math.sin(4 * t + g.p3) + 0.07 * Math.sin(7 * t + g.p1));
      g.T = (p) => { const x = p[0] * asp, y = p[1]; return [cx + x * cr - y * sr, cy + x * sr + y * cr]; };
      g.inv = (x, y) => { const dx = x - cx, dy = y - cy, u = (dx * cr + dy * sr) / asp, v = -dx * sr + dy * cr; return { rho: Math.hypot(u, v), th: Math.atan2(v, u) }; };
      g.polar = (rho, t) => g.T([rho * Math.cos(t), rho * Math.sin(t)]);
      const ring = (fn) => { const out = []; for (let i = 0; i < 96; i++) { const t = i / 96 * TAU; out.push(g.polar(fn(t), t)); } return out; };
      g.membrane = ring(g.rM);
      g.lumen = ring(g.rL);
      return g;
    }
    // the big central crypt first, then smaller neighbours by seeded rejection
    crypts.push(makeCrypt(W * 0.5 + (R() - 0.5) * 30, H * 0.5 + (R() - 0.5) * 30, 122, 1.06, R() * Math.PI));
    [98, 94, 90, 86, 82, 78, 76, 72, 70, 66, 64, 60, 58, 54, 50, 46, 44, 40].forEach((r0) => {
      for (let t = 0; t < 6000; t++) {
        const asp = 1 + R() * 0.3, R0 = r0 * (0.95 + R() * 0.1), er = R0 * asp * 1.08;
        if (W - 2 * (er + 9) < 0 || H - 2 * (er + 9) < 0) break;
        const cx = er + 9 + R() * (W - 2 * (er + 9)), cy = er + 9 + R() * (H - 2 * (er + 9));
        if (crypts.every((g) => Math.hypot(cx - g.cx, cy - g.cy) > er + g.er + 15)) { crypts.push(makeCrypt(cx, cy, R0, asp, R() * Math.PI)); break; }
      }
    });
    // epithelium: one columnar cell per ~14 px of ring; basal nucleus, some goblet cells
    function lobed(c, er_, et, A, B, Rr) {
      const ph = Rr() * TAU, ph2 = Rr() * TAU, amp = 0.07 + Rr() * 0.07, out = [];
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU, rr = 1 + amp * Math.sin(2 * a + ph) + 0.05 * Math.sin(3 * a + ph2);
        out.push([c[0] + er_[0] * A * Math.cos(a) * rr + et[0] * B * Math.sin(a) * rr, c[1] + er_[1] * A * Math.cos(a) * rr + et[1] * B * Math.sin(a) * rr]);
      }
      return out;
    }
    crypts.forEach((g) => {
      g.nuclei = []; g.mucin = []; g.borders = [];
      const n = Math.max(18, Math.round(TAU * g.R * 0.68 / 14));
      for (let i = 0; i < n; i++) {
        const t = (i + (R() - 0.5) * 0.3) / n * TAU, rl = g.rL(t), rm = g.rM(t), dep = rm - rl;
        const erv = [Math.cos(t), Math.sin(t)], etv = [-Math.sin(t), Math.cos(t)];
        const goblet = R() < 0.24;
        const fr = goblet ? 0.84 : 0.7 + (R() - 0.5) * 0.12, A = Math.min(14, Math.max(7.5, dep * 0.21)) * (goblet ? 0.72 : 1), B = 4.3 + R() * 1.2;
        const cC = [(rl + dep * fr) * erv[0], (rl + dep * fr) * erv[1]];
        const local = lobed(cC, erv, etv, A, B, R);
        const pts = local.map(g.T);
        const spots = [[cC[0] + erv[0] * A * 0.35, cC[1] + erv[1] * A * 0.35], [cC[0] - erv[0] * A * 0.3, cC[1] - erv[1] * A * 0.3]].map(g.T);
        g.nuclei.push({ pts, b: bbox(pts), spots, goblet });
        if (goblet) {
          const mc = [(rl + dep * 0.4) * erv[0], (rl + dep * 0.4) * erv[1]];
          const mp = lobed(mc, erv, etv, Math.max(7, dep * 0.17), 5.6, R).map(g.T);
          g.mucin.push({ pts: mp, b: bbox(mp) });
        }
        const tb = (i + 0.5) / n * TAU;
        g.borders.push([g.polar(g.rL(tb) + 2, tb), g.polar(g.rM(tb) - 2, tb)]);
      }
    });
    // stroma helpers
    const cryptGap = (x, y) => crypts.reduce((m, g) => { const q = g.inv(x, y); return Math.min(m, q.rho - g.rM(q.th)); }, 1e9);
    const nearest = (x, y) => crypts.reduce((best, g) => { const d = Math.hypot(x - g.cx, y - g.cy) - g.er; return d < best.d ? { d, g } : best; }, { d: 1e9, g: null }).g;
    const tangent = (x, y) => { const g = nearest(x, y); return Math.atan2(y - g.cy, x - g.cx) + Math.PI / 2; };
    const inSlide = (x, y, m) => x > m && x < W - m && y > m && y < H - m;
    // capillary: in the widest stroma gap, running along the nearest crypt
    let cap = { x: W / 2, y: 20, c: -1 };
    for (let y = 30; y < H - 30; y += 6) for (let x = 30; x < W - 30; x += 6) {
      const c = Math.min(cryptGap(x, y), x - 10, W - 10 - x, y - 10, H - 10 - y);
      if (c > cap.c) cap = { x, y, c };
    }
    const ca = tangent(cap.x, cap.y), cL = Math.min(34, cap.c * 1.2);
    cap.a = ca; cap.L = cL;
    const rbc = [];
    for (let k = -1.5; k <= 1.5; k += 1) {
      const x = cap.x + Math.cos(ca) * k * cL / 2.1, y = cap.y + Math.sin(ca) * k * cL / 2.1, pts = [];
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; pts.push([x + Math.cos(ca) * 5.6 * Math.cos(a) - Math.sin(ca) * 4.6 * Math.sin(a), y + Math.sin(ca) * 5.6 * Math.cos(a) + Math.cos(ca) * 4.6 * Math.sin(a)]); }
      rbc.push({ pts, b: bbox(pts) });
    }
    const obst = [[cap.x, cap.y, cL / 2 + 14]];
    // fibroblasts: thin spindles laid round the crypts
    const fibro = [];
    for (let t = 0; t < 6000 && fibro.length < 40; t++) {
      const x = R() * W, y = R() * H;
      if (!inSlide(x, y, 22) || cryptGap(x, y) < 10 || obst.some(([ox, oy, r]) => Math.hypot(x - ox, y - oy) < r)) continue;
      if (fibro.some((s) => Math.hypot(x - s.x, y - s.y) < 26)) continue;
      const a = tangent(x, y) + (R() - 0.5) * 0.6, L = 24 + R() * 10, Wd = 4.6 + R() * 1.2, ca2 = Math.cos(a), sa2 = Math.sin(a), pts = [];
      for (let i = 0; i < 14; i++) { const u = i / 14 * TAU, lx = L / 2 * Math.cos(u), ly = Wd / 2 * Math.sin(u) * (0.55 + 0.45 * Math.abs(Math.sin(u))); pts.push([x + lx * ca2 - ly * sa2, y + lx * sa2 + ly * ca2]); }
      if (pts.some((p) => cryptGap(p[0], p[1]) < 5)) continue;
      fibro.push({ x, y, pts, b: bbox(pts) });
    }
    // lymphocytes: small dark round nuclei, crowding the lamina propria
    const lymph = [];
    for (let t = 0; t < 9000 && lymph.length < 150; t++) {
      const x = R() * W, y = R() * H, r = 4.4 + R() * 1.6;
      if (!inSlide(x, y, 12) || cryptGap(x, y) < 8 || obst.some(([ox, oy, rr]) => Math.hypot(x - ox, y - oy) < rr)) continue;
      if (lymph.some((s) => Math.hypot(x - s.x, y - s.y) < 12) || fibro.some((s) => Math.hypot(x - s.x, y - s.y) < 19)) continue;
      const ph = R() * TAU, amp = 0.08 + R() * 0.08, pts = [];
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + ph, rr = r * (1 + amp * Math.sin(2 * a + ph)); pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); }
      lymph.push({ x, y, pts, b: bbox(pts) });
    }
    // collagen fibres: faint wavy lines running with the stroma
    const fibres = [];
    for (let t = 0; t < 3000 && fibres.length < 44; t++) {
      const x = R() * W, y = R() * H;
      if (!inSlide(x, y, 10) || cryptGap(x, y) < 6) continue;
      const a = tangent(x, y) + (R() - 0.5) * 0.4, L = 34 + R() * 40, ph = R() * TAU, pts = [];
      for (let i = 0; i <= 12; i++) { const s = i / 12 * L - L / 2, w = 2.4 * Math.sin(s / 9 + ph); pts.push([x + Math.cos(a) * s - Math.sin(a) * w, y + Math.sin(a) * s + Math.cos(a) * w]); }
      if (pts.some((p) => !inSlide(p[0], p[1], 5) || cryptGap(p[0], p[1]) < 4)) continue;
      fibres.push({ pts, op: 0.18 + R() * 0.16, w: 1 + R() * 0.6 });
    }
    return { crypts, cap, rbc, fibro, lymph, fibres };
  })();

  // ======================================================================================
  // 2. THE MODEL: Beer-Lambert light through every 2 px of the drawn tissue, then unmixing.
  // ======================================================================================
  const norm = (v) => { const L = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / L); };
  const HV = norm([0.65, 0.70, 0.29]), EV = norm([0.07, 0.99, 0.11]); // Ruifrok & Johnston stain vectors (OD per unit stain)
  const CONC = { nucleus: [0.9, 0.2], lymph: [0.95, 0.12], fibro: [0.75, 0.25], epithelium: [0.06, 0.62], mucin: [0.1, 0.12], stroma: [0.04, 0.3], rbc: [0.05, 0.95], lumen: [0, 0] };
  function region(x, y) {
    for (const g of SP.crypts) {
      const q = g.inv(x, y);
      if (q.rho > g.rM(q.th)) continue;
      if (q.rho < g.rL(q.th)) return 'lumen';
      for (const n of g.nuclei) if (inBox(n.b, x, y) && pointInPoly(x, y, n.pts)) return 'nucleus';
      for (const m of g.mucin) if (inBox(m.b, x, y) && pointInPoly(x, y, m.pts)) return 'mucin';
      return 'epithelium';
    }
    for (const c of SP.lymph) if (inBox(c.b, x, y) && pointInPoly(x, y, c.pts)) return 'lymph';
    for (const c of SP.fibro) if (inBox(c.b, x, y) && pointInPoly(x, y, c.pts)) return 'fibro';
    for (const c of SP.rbc) if (inBox(c.b, x, y) && pointInPoly(x, y, c.pts)) return 'rbc';
    return 'stroma';
  }

  // ======================================================================================
  // 3. THE KIT (copied from v4-pilot/layouts.html: same tags, same pens, same shadow rule)
  // ======================================================================================
  const defs = [];
  let uid = 0, seedN = 10;
  const CUR_PAPER = null;
  const S = () => (seedN += 7);
  function pen(pts, o) {
    o = o || {};
    const tag = `data-k="line" data-n="${o.n || 'stroke'}" data-pts="${pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ')}"${o.closed ? ' data-closed="1"' : ''}`;
    return `<g ${tag}>` + RP.draw('sketch', 'soft', pts, Object.assign({ paper: PAL.paper, c: PAL.ink, w: 4, seed: S() }, o)) + '</g>';
  }
  function area(d, k, n) { return `<path data-k="${k || 'area'}" data-n="${n || ''}" d="${d}" fill="none" fill-rule="evenodd" stroke="none"/>`; }
  function seg(a, b, o) { return pen([a, b], Object.assign({ exact: true, overshoot: 8, n: 'edge' }, o)); }
  function edges(x, y, w, h, o) {
    return seg([x, y], [x + w, y], o) + seg([x + w, y], [x + w, y + h], o) + seg([x + w, y + h], [x, y + h], o) + seg([x, y + h], [x, y], o);
  }
  function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
  function clip(d) { const id = 'c' + (uid++); defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return id; }
  function txt(x, y, s, o) {
    o = o || {};
    const fam = o.font === 'num' ? "'Big Shoulders Display', sans-serif" : o.font === 'hand' ? "'Shantell Sans', cursive" : "'Space Mono', monospace";
    const wt = o.font === 'num' ? 900 : o.font === 'hand' ? 600 : 700, ls = o.font === 'mono' || !o.font ? 2 : 0;
    return `<text data-k="text" data-font="${o.font || 'mono'}" x="${f(x)}" y="${f(y)}" text-anchor="${o.anchor || 'middle'}" font-family="${fam}" font-weight="${o.wt || wt}" font-size="${o.size || 44}" letter-spacing="${ls}" fill="${o.c || PAL.ink}"${o.op ? ` fill-opacity="${o.op}"` : ''}${o.rot ? ` transform="rotate(${o.rot} ${f(x)} ${f(y)})"` : ''}>${s}</text>`;
  }
  function heroTxt(x, y, s, size, anchor) {
    return `<text x="${f(x + 6)}" y="${f(y + 5)}" text-anchor="${anchor || 'middle'}" font-family="'Big Shoulders Display', sans-serif" font-weight="900" font-size="${size}" fill="${PAL.c1}" fill-opacity="0.6">${s}</text>`
      + `<text data-k="hero" data-font="num" x="${f(x)}" y="${f(y)}" text-anchor="${anchor || 'middle'}" font-family="'Big Shoulders Display', sans-serif" font-weight="900" font-size="${size}" fill="${PAL.c3}">${s}</text>`;
  }
  function crayon(pts, hue, o) {
    o = o || {};
    const mis = o.mis == null ? 3 : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = pathD(sp, true), b = bbox(sp), R = rng(o.seed || S());
    const ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const gap = o.gap || 5.5, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * R())) {
      const a = -rad - 8 + R() * 10, z = rad + 8 - R() * 10;
      run.push(X(dir > 0 ? a : z, v), X(dir > 0 ? z : a, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { zig += `<path d="${pathD(run, false)}" stroke-width="${f(3 + R() * 1.6)}" stroke-opacity="${((o.op || 0.3) * (0.75 + 0.5 * R())).toFixed(2)}"/>`; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) zig += `<path d="${pathD(run, false)}" stroke-width="3.5" stroke-opacity="${(o.op || 0.3).toFixed(2)}"/>`;
    let fl = '';
    const n = Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 110), dark = RP.mixHex(hue, PAL.ink, 0.4);
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 6 + R() * 16, far = ((x - b.x0) / (b.x1 - b.x0 + 1) + (y - b.y0) / (b.y1 - b.y0 + 1)) / 2;
      const isDark = R() < 0.08 + 0.45 * far;
      fl += `<path d="M${f(x)} ${f(y)}l${f(ca * L)} ${f(sa * L)}" stroke="${isDark ? dark : (CUR_PAPER || PAL.paper)}" stroke-opacity="${(isDark ? 0.12 + 0.2 * R() : 0.25 + 0.3 * R()).toFixed(2)}" stroke-width="${f(1 + R() * 1.3)}"/>`;
    }
    const cid = clip(d);
    return area(d, 'area', o.n || 'fill') + `<path d="${d}" fill="${hue}" fill-opacity="${o.a == null ? 0.2 : o.a}"/>`
      + `<g clip-path="url(#${cid})" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${hue}">${zig}</g>${fl}</g>`;
  }
  function hatch(pts, o) {
    o = o || {};
    const d = pathD(pts, true), b = bbox(pts), R = rng(o.seed || S()), Hh = b.y1 - b.y0;
    let s = '';
    for (let c = b.x0 - Hh; c < b.x1; c += o.gap || 11) {
      s += `<path d="M${f(c)} ${f(b.y1 + 2)}L${f(c + Hh + 4)} ${f(b.y0 - 2)}" stroke-opacity="${(0.16 + R() * 0.12).toFixed(2)}" stroke-dasharray="${RP.dashSeq(R, Hh * 1.5, 18, 80, 1, 3)}"/>`;
    }
    return area(d, 'area', 'hatch') + `<g clip-path="url(#${clip(d)})" fill="none" stroke="${o.c || PAL.ink}" stroke-width="1.6" stroke-linecap="round">${s}</g>`;
  }
  function arrow(a, c, b, o) {
    o = o || {};
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    const e = pts[pts.length - 1], q = pts[pts.length - 4], ang = Math.atan2(e[1] - q[1], e[0] - q[0]), hl = o.head || 22;
    const h1 = [e[0] - hl * Math.cos(ang - 0.45), e[1] - hl * Math.sin(ang - 0.45)], h2 = [e[0] - hl * Math.cos(ang + 0.45), e[1] - hl * Math.sin(ang + 0.45)];
    const w = o.w || 4.2, c2 = o.c || PAL.ink;
    return pen(pts, { w, c: c2, overshoot: 0, n: 'arrow' }) + pen([h1, e], { w, c: c2, exact: true, overshoot: 0, n: 'arrowhead' }) + pen([e, h2], { w, c: c2, exact: true, overshoot: 0, n: 'arrowhead' });
  }
  function shadowBox(x, y, w, h) {
    const s = RP.boxShadow({ x, y, w, h }, S(), PAL);
    defs.push(s.def);
    const o2 = RP.SH_OFF;
    return area(pathD(rect(x + o2, y + o2, w, h), true), 'shadow', 'shadow') + area(pathD(rect(x, y, w, h), true), 'hole') + s.body;
  }
  function dotPatch(x, y, w, h) {
    const R = rng(S()), pts = [];
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const k = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (h / 2));
      const r = Math.min(k, Math.hypot(w, h)) * (0.96 + R() * 0.06);
      pts.push([x + w / 2 + c * Math.min(r, w / 2 + 2), y + h / 2 + s * Math.min(r, h / 2 + 2)]);
    }
    const d = pathD(pts, true);
    let dots = '';
    const pitch = 9, ang = 18 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), Rr = Math.hypot(w, h) / 2 + 10;
    for (let u = -Rr; u <= Rr; u += pitch) for (let v = -Rr; v <= Rr; v += pitch) {
      const px = x + w / 2 + u * ca - v * sa, py = y + h / 2 + u * sa + v * ca;
      dots += `M${f(px + 2.5)} ${f(py)}a2.5 2.5 0 1 0 -5 0a2.5 2.5 0 1 0 5 0`;
    }
    return area(d, 'patch', 'hero patch') + `<path d="${d}" fill="${PAL.c1}" fill-opacity="0.10"/><g clip-path="url(#${clip(d)})"><path d="${dots}" fill="${PAL.c1}" fill-opacity="0.42"/></g>`;
  }
  function frame() {
    let s = pen(RP.resample(rect(36, 36, 1848, 1008), 12, true), { w: 8, closed: true, n: 'frame' });
    s += pen(RP.resample(rect(52, 52, 1816, 976), 12, true), { w: 2.4, closed: true, op: 0.7, n: 'frame' });
    [[52, 52, 1, 1], [1868, 52, -1, 1], [52, 1028, 1, -1], [1868, 1028, -1, -1]].forEach(([x, y, sx, sy]) => {
      for (let k = 0; k < 2; k++) s += seg([x + sx * (14 + k * 9), y + sy * 4], [x + sx * 4, y + sy * (14 + k * 9)], { w: 2.6, overshoot: 0 });
    });
    [[18, 18], [18, 1062]].forEach(([x, y]) => {
      const c = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; c.push([x + 8 * Math.cos(a), y + 8 * Math.sin(a)]); }
      s += pen(c, { w: 2, closed: true, exact: true }) + seg([x - 13, y], [x + 13, y], { w: 2, overshoot: 0 }) + seg([x, y - 13], [x, y + 13], { w: 2, overshoot: 0 });
    });
    return s;
  }

  // ---------- page background (verbatim pilot recipe: paper, tooth, oil-pastel layer, cream band) ----------
  function noise2(seed, cell) {
    const G = {}, at = (i, j) => { const k = i + ',' + j; if (!(k in G)) G[k] = rng(seed * 7919 + i * 374761 + j * 668265)(); return G[k]; };
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = x / cell, v = y / cell, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
      const a = at(i, j), b = at(i + 1, j), c2 = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * fu + (c2 - a) * fv + (a - b - c2 + d) * fu * fv;
    };
  }
  function pastelLayer(Wf, figs) {
    const off = document.createElement('canvas'); off.width = 1920; off.height = 1080;
    const c = off.getContext('2d'), R = rng(4242);
    const mass = noise2(11, 340), mass2 = noise2(12, 130), hue = noise2(13, 420), flow = noise2(14, 520);
    const mix = RP.mixHex;
    const cols = {
      pink: mix(PAL.paper, PAL.c1, 0.26), pinkD: mix(PAL.paper, PAL.c1, 0.42),
      lilac: mix(PAL.paper, PAL.c2, 0.2), lilacD: mix(PAL.paper, PAL.c4, 0.34),
      cream: '#FBF7EE', sand: mix(PAL.paper2, PAL.ink, 0.05),
    };
    c.lineCap = 'round';
    const cluster = (x, y, ang, k, gap, L, wd, col, al) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      c.strokeStyle = col;
      for (let i = 0; i < k; i++) {
        const o = (i - k / 2) * gap, sx = x - sa * o + ca * (R() - 0.5) * L * 0.3, sy = y + ca * o + sa * (R() - 0.5) * L * 0.3;
        const l = L * (0.6 + R() * 0.6), bend = (R() - 0.5) * l * 0.12;
        c.globalAlpha = al * (0.6 + R() * 0.5); c.lineWidth = wd * (0.7 + R() * 0.6);
        c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + ca * l / 2 - sa * bend, sy + sa * l / 2 + ca * bend, sx + ca * l, sy + sa * l); c.stroke();
      }
    };
    const Mm = (x, y) => Math.min(1, Math.max(0, (mass(x, y) * 0.8 + mass2(x, y) * 0.3 - 0.3) * 1.6));
    const calmAt = (x, y) => Math.max(0, 1 - 0.95 * Wf(figs, x, y));
    const flowAt = (x, y) => (-30 + (flow(x, y) - 0.5) * 50) * Math.PI / 180;
    for (let n = 0; n < 7000; n++) {
      const x = R() * 1920, y = R() * 1080, m = Mm(x, y), calm = calmAt(x, y);
      if (R() > (1 - m) * calm * 0.9) continue;
      const h = hue(x, y), col = h < 0.45 ? (R() < 0.8 ? cols.lilac : cols.sand) : h > 0.55 ? (R() < 0.8 ? cols.pink : cols.sand) : (R() < 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() < 0.18 ? 0.9 : 0), 3 + Math.floor(R() * 4), 5 + R() * 4, 50 + R() * 90, 5 + R() * 5, col, 0.42);
    }
    for (let n = 0; n < 9000; n++) {
      const x = R() * 1920, y = R() * 1080, m = Mm(x, y), calm = calmAt(x, y);
      if (R() > m * calm) continue;
      const col = R() < 0.7 ? cols.cream : R() < 0.6 ? cols.sand : (hue(x, y) > 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() - 0.5) * 1.2, 3 + Math.floor(R() * 4), 3.5 + R() * 3, 22 + R() * 40, 3 + R() * 4, col, 0.55);
    }
    for (let n = 0; n < 6000; n++) {
      const x = R() * 1920, y = R() * 1080, m = Mm(x, y), edge = Math.max(0, 1 - Math.abs(m - 0.35) / 0.18), calm = calmAt(x, y);
      if (R() > edge * calm * 0.55) continue;
      const col = hue(x, y) > 0.5 ? (R() < 0.6 ? cols.pinkD : cols.pink) : (R() < 0.6 ? cols.lilacD : cols.lilac);
      cluster(x, y, flowAt(x, y) - 0.25, 3 + Math.floor(R() * 3), 3.5 + R() * 2, 18 + R() * 30, 2.5 + R() * 2.5, col, 0.5);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 220000; i++) { c.fillStyle = `rgba(0,0,0,${(0.45 + R() * 0.55).toFixed(2)})`; const sz = 0.8 + R() * 1.6; c.fillRect(R() * 1920, R() * 1080, sz, sz * (0.6 + R() * 0.8)); }
    c.globalCompositeOperation = 'source-over';
    return off;
  }
  function paintBg(figs, plots) {
    const c = document.getElementById('bg').getContext('2d'), R = rng(7);
    const rgb = (h) => RP.hex2rgb(h).join(',');
    c.fillStyle = PAL.paper; c.fillRect(0, 0, 1920, 1080);
    c.fillStyle = `rgba(${rgb(PAL.paper2)},0.34)`; for (let i = 0; i < 9500; i++) { const s = 1 + R() * 1.4; c.fillRect(R() * 1920, R() * 1080, s, s); }
    c.fillStyle = `rgba(${rgb(PAL.ink)},0.026)`; for (let i = 0; i < 4500; i++) { const s = 1 + R() * 1.1; c.fillRect(R() * 1920, R() * 1080, s, s); }
    const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const Wf = (boxes, x, y) => boxes.reduce((m, b) => {
      const dx = Math.max(b.x - x, 0, x - (b.x + b.w)), dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      return Math.max(m, 1 - sm(-30, 70, Math.hypot(dx, dy)));
    }, 0);
    if (BG.startsWith('pastel')) { c.save(); c.globalAlpha = PI_; c.drawImage(pastelLayer(Wf, figs), 0, 0); c.restore(); }
    if (BG !== 'pastel') { // page dot screen only for the non-locked options
      const ang = 18 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
      c.fillStyle = `rgba(${rgb(PAL.c1)},${(0.36 * (BG === 'pastel-dots' ? 0.75 : 1)).toFixed(3)})`; c.beginPath();
      for (let u = -1200; u < 1200; u += PITCH) for (let v = -1200; v < 1200; v += PITCH) {
        const x = 960 + u * ca - v * sa, y = 540 + u * sa + v * ca;
        if (x < 60 || x > 1860 || y < 60 || y > 1020 || Wf(figs, x, y) > 0.5) continue;
        c.moveTo(x + 2.4, y); c.arc(x, y, 2.4, 0, 6.2832);
      }
      c.fill();
    }
    c.save(); c.filter = 'blur(22px)'; c.fillStyle = `rgba(${rgb(PAL.paper)},0.7)`;
    figs.forEach((b) => { c.beginPath(); c.roundRect(b.x - 18, b.y - 18, b.w + 36, b.h + 36, 60); c.fill(); });
    c.restore();
  }

  // ======================================================================================
  // NEW for pages 2+: one pixel's light, its optical density, and the unmixing back to stain amounts
  // ======================================================================================
  const I0 = 255;
  // c = [cH, cE] stain amounts; t = section thickness factor (more dye in the light path); R = seeded camera noise
  function transmit(c, t, R) {
    const I = [0, 1, 2].map((k) => Math.max(1, I0 * Math.pow(10, -(t || 1) * (c[0] * HV[k] + c[1] * EV[k])) * (1 + (R ? (R() - 0.5) * 0.03 : 0))));
    return { I, od: I.map((v) => -Math.log10(v / I0)) };
  }
  const A11 = HV[0] ** 2 + HV[1] ** 2 + HV[2] ** 2, A22 = EV[0] ** 2 + EV[1] ** 2 + EV[2] ** 2, A12 = HV[0] * EV[0] + HV[1] * EV[1] + HV[2] * EV[2], DET = A11 * A22 - A12 * A12;
  function unmix(od) { // least squares of OD on the two stain vectors
    const bH = HV[0] * od[0] + HV[1] * od[1] + HV[2] * od[2], bE = EV[0] * od[0] + EV[1] * od[1] + EV[2] * od[2];
    return [(A22 * bH - A12 * bE) / DET, (A11 * bE - A12 * bH) / DET];
  }
  // a small body via the shared kit (crayon + soft 4B pencil); its clip goes into this page's defs
  function cell(pts, hue, o) { const r = RP.cell(pts, hue, PAL, Object.assign({ clip, seed: S() }, o)); return r.def + r.body; }

  // The H&E specimen seen through a window: specimen px (u0, v0) lands at box top-left, sc screen px per specimen px.
  function tissueView(box, view) {
    const sc = view.sc, P = (p) => [box.x + (p[0] - view.u0) * sc, box.y + (p[1] - view.v0) * sc], mp = (pts) => pts.map(P);
    const win = { x0: view.u0 - 12, y0: view.v0 - 12, x1: view.u0 + box.w / sc + 12, y1: view.v0 + box.h / sc + 12 };
    const seen = (b) => b.x1 >= win.x0 && b.x0 <= win.x1 && b.y1 >= win.y0 && b.y0 <= win.y1;
    const k = Math.min(sc, 1.3);
    let s = `<g clip-path="url(#${clip(pathD(rect(box.x, box.y, box.w, box.h), true))})">`;
    s += crayon(rect(box.x, box.y, box.w, box.h), PAL.c1, { a: 0.13, op: 0.2, ang: -24, n: 'stroma' });
    SP.fibres.forEach((fb) => { if (seen(bbox(fb.pts))) s += `<path d="${pathD(mp(fb.pts), false)}" fill="none" stroke="${PAL.c3}" stroke-opacity="${Math.min(0.34, fb.op).toFixed(2)}" stroke-width="1.4" stroke-linecap="round"/>`; });
    const cp = SP.cap, ca = Math.cos(cp.a), sa = Math.sin(cp.a), Lh = cp.L / 2 + 8;
    [-8, 8].forEach((o) => {
      const a = [cp.x - ca * Lh - sa * o, cp.y - sa * Lh + ca * o], b = [cp.x + ca * Lh - sa * o, cp.y + sa * Lh + ca * o];
      if (seen(bbox([a, b]))) s += `<path d="${pathD([P(a), P(b)], false)}" fill="none" stroke="${PAL.c3}" stroke-opacity="0.4" stroke-width="1.5" stroke-linecap="round"/>`;
    });
    SP.crypts.forEach((g, gi) => {
      if (!seen(bbox(g.membrane))) return;
      const mem = mp(g.membrane), lum = mp(g.lumen);
      s += crayon(mem, PAL.c1, { a: 0.3, op: 0.38, ang: -40 + gi * 23, n: 'epithelium' });
      g.borders.forEach((bd) => { s += `<path d="${pathD(mp(bd), false)}" fill="none" stroke="${PAL.c3}" stroke-opacity="0.3" stroke-width="1.2"/>`; });
      g.mucin.forEach((m) => { s += cell(mp(m.pts), PAL.c2, { hollow: true, k, a: 0.9, w: 1.3, lc: PAL.c2, op: 0.5, n: 'mucin' }); });
      s += `<path d="${pathD(lum, true)}" fill="${PAL.paper}"/>` + hatch(lum, { gap: 10 });
      g.nuclei.forEach((n) => {
        if (!seen(n.b)) return;
        s += cell(mp(n.pts), PAL.c2, { k, a: n.goblet ? 0.34 : 0.42 });
        if (!n.goblet) n.spots.forEach((p) => { const q = P(p); s += `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(1.1 * k)}" fill="${PAL.ink}" fill-opacity="0.45"/>`; });
      });
      s += pen(lum, { w: 2.6, c: PAL.c3, closed: true, op: 0.8, n: 'lumen' });
      s += pen(mem, { w: 3.4, c: PAL.ink, closed: true, op: 0.75, n: 'membrane' });
    });
    SP.fibro.forEach((c) => { if (seen(c.b)) s += cell(mp(c.pts), PAL.c2, { k, a: 0.36, n: 'fibroblast' }); });
    SP.lymph.forEach((c) => { if (seen(c.b)) s += cell(mp(c.pts), PAL.c4, { k, a: 0.5, n: 'lymphocyte' }); });
    SP.rbc.forEach((c) => { if (seen(c.b)) s += cell(mp(c.pts), PAL.c3, { k, a: 0.45, lc: PAL.c3, op: 0.7, n: 'red cell' }); });
    s += '</g>';
    return { svg: fence(s, { x0: box.x, y0: box.y, x1: box.x + box.w, y1: box.y + box.h }), P, toSpec: (x, y) => [view.u0 + (x - box.x) / sc, view.v0 + (y - box.y) / sc] };
  }
  // The tissue is clipped to its box, so its check geometry must be too: stroke centre lines keep only their
  // points inside the box (the box is convex, so joining them never leaves it), fills are clipped to the box.
  function clipPoly(pts, b) {
    const edgesR = [[(p) => p[0] >= b.x0, (p, q) => [b.x0, p[1] + (q[1] - p[1]) * (b.x0 - p[0]) / (q[0] - p[0])]],
      [(p) => p[0] <= b.x1, (p, q) => [b.x1, p[1] + (q[1] - p[1]) * (b.x1 - p[0]) / (q[0] - p[0])]],
      [(p) => p[1] >= b.y0, (p, q) => [p[0] + (q[0] - p[0]) * (b.y0 - p[1]) / (q[1] - p[1]), b.y0]],
      [(p) => p[1] <= b.y1, (p, q) => [p[0] + (q[0] - p[0]) * (b.y1 - p[1]) / (q[1] - p[1]), b.y1]]];
    let out = pts;
    for (const [inside, cut] of edgesR) {
      const src = out; out = [];
      for (let i = 0; i < src.length; i++) {
        const p = src[i], q = src[(i + 1) % src.length];
        if (inside(p)) { out.push(p); if (!inside(q)) out.push(cut(p, q)); } else if (inside(q)) out.push(cut(p, q));
      }
      if (!out.length) break;
    }
    return out;
  }
  function fence(svg, b) {
    const inB = (p) => p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1;
    svg = svg.replace(/data-pts="([^"]*)"/g, (m, str) => {
      const pts = str.split(' ').map((t) => t.split(',').map(Number)), ins = pts.filter(inB);
      const keep = ins.length ? ins : [[Math.min(b.x1, Math.max(b.x0, pts[0][0])), Math.min(b.y1, Math.max(b.y0, pts[0][1]))]];
      return `data-pts="${keep.map((p) => f(p[0]) + ',' + f(p[1])).join(' ')}"`;
    });
    return svg.replace(/(<path data-k="(?:area|hole)"[^>]*?) d="([^"]*)"/g, (m, pre, d) => {
      const pts = d.replace(/[MZ]/g, '').split('L').map((t) => t.trim().split(/\s+/).map(Number));
      const c = clipPoly(pts, b);
      return `${pre} d="${c.length >= 3 ? pathD(c, true) : `M${b.x0} ${b.y0}Z`}"`;
    });
  }
  // plot ground: Soft Pastel stock (shared kit), never a flat cream card
  function stock(x, y, w, h) { return RP.plotFill(x, y, w, h, PAL, defs); }
  function plateBox(box) { return shadowBox(box.x, box.y, box.w, box.h) + stock(box.x, box.y, box.w, box.h); }
  function finish(body) {
    document.getElementById('fg').innerHTML = `<defs>${defs.join('')}</defs>` + body + frame();
    // hand notes in the same soft 4B pencil (needs the font loaded first)
    window.__ink = { ready: document.fonts.ready.then(() => { RP.pencilizeHandText(document.getElementById('fg'), PAL); return true; }) };
  }

  window.Set2 = {
    PAL, RP, f, rng, pathD, TAU, W, H, SP, HV, EV, CONC, region, pointInPoly, bbox, transmit, unmix, I0,
    pen, area, seg, edges, rect, clip, txt, heroTxt, crayon, hatch, arrow, shadowBox, dotPatch, frame, cell, paintBg,
    tissueView, plateBox, stock, finish, S,
  };
})();
