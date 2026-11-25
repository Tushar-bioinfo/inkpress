// V4 Set 5 shared kit (pages 2+). Copied from the approved page-01-bio-assets-sheet.html kit, which itself
// follows gemini-v1/v4-pilot/layouts.html: every stroke, fill, shadow and text is tagged for ann-check.js.
//   const K = Set5Kit();  K.pen / seg / edges / crayon / hatch / arrow / brace / shadowBox / shadowPoly / plotBox /
//   dotPatch / frame / pip / mito / txt / heroTxt / paintBg / spline / blob / walk / bar / tube ...
//   document.getElementById('fg').innerHTML = `<defs>${K.defs.join('')}</defs>` + body;
(function () {
  'use strict';
  window.Set5Kit = function () {
  const Q = new URLSearchParams(location.search);
  const PITCH = +(Q.get('pitch') || 20);
  const BG = Q.get('bg') || 'pastel';      // pastel (locked) | pastel-dots
  const PI_ = +(Q.get('pi') || 0.6);       // pastel layer strength
  const PAL = Ink.tokens.palettes.rose;
  const RP = window.RisoPens, f = RP.f, rng = RP.rng, pathD = RP.pathD;
  const TAU = Math.PI * 2;

  // =====================================================================================
  // kit (same as v4-pilot/layouts.html: every stroke, fill, shadow and text is tagged)
  // =====================================================================================
  const defs = [];
  let uid = 0, seedN = 10, CUR_PAPER = null;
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
  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    pts.forEach((p) => { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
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
  // Crayon colouring-in: flat tint + back-and-forth wax strokes (turns clipped outside) + paper flecks, 3 px off register.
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
  // Hatch: light graphite 45 deg lines, broken where the pencil skipped.
  function hatch(pts, o) {
    o = o || {};
    const d = pathD(pts, true), b = bbox(pts), R = rng(o.seed || S()), H = b.y1 - b.y0;
    let s = '';
    for (let c = b.x0 - H; c < b.x1; c += o.gap || 11) {
      s += `<path d="M${f(c)} ${f(b.y1 + 2)}L${f(c + H + 4)} ${f(b.y0 - 2)}" stroke-opacity="${(0.16 + R() * 0.12).toFixed(2)}" stroke-dasharray="${RP.dashSeq(R, H * 1.5, 18, 80, 1, 3)}"/>`;
    }
    return area(d, 'area', o.n || 'hatch') + `<g clip-path="url(#${clip(d)})" fill="none" stroke="${o.c || PAL.ink}" stroke-width="1.6" stroke-linecap="round">${s}</g>`;
  }
  // Hand arrow along a quadratic curve, head drawn as two strokes.
  function arrow(a, c, b, o) {
    o = o || {};
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    const e = pts[pts.length - 1], q = pts[pts.length - 4], ang = Math.atan2(e[1] - q[1], e[0] - q[0]), hl = o.head || 22;
    const h1 = [e[0] - hl * Math.cos(ang - 0.45), e[1] - hl * Math.sin(ang - 0.45)], h2 = [e[0] - hl * Math.cos(ang + 0.45), e[1] - hl * Math.sin(ang + 0.45)];
    const w = o.w || 4.2, c2 = o.c || PAL.ink;
    const halo = o.halo ? `<path d="${pathD(pts, false)}" fill="none" stroke="${o.haloC || PAL.paper}" stroke-opacity="0.85" stroke-width="13" stroke-linecap="round"/>` : '';
    return halo + pen(pts, { w, c: c2, overshoot: 0, n: 'arrow' }) + pen([h1, e], { w, c: c2, exact: true, overshoot: 0, n: 'arrowhead' }) + pen([e, h2], { w, c: c2, exact: true, overshoot: 0, n: 'arrowhead' });
  }
  function shadowBox(x, y, w, h) {
    const s = RP.boxShadow({ x, y, w, h }, S(), PAL);
    defs.push(s.def);
    const o2 = RP.SH_OFF;
    return area(pathD(rect(x + o2, y + o2, w, h), true), 'shadow', 'shadow') + area(pathD(rect(x, y, w, h), true), 'hole') + s.body;
  }
  function shadowPoly(pts) {
    const off = RP.SH_OFF, sh = pts.map((p) => [p[0] + off, p[1] + off]), b = bbox(sh);
    const s = RP.plateShadow(pathD(pts, true), pathD(sh, true), b, S(), PAL, 5);
    defs.push(s.def);
    return area(pathD(sh, true), 'shadow', 'shadow') + area(pathD(pts, true), 'hole') + s.body;
  }
  // Riso dot patch behind the hero number (the one place tone may sit behind digits).
  function dotPatch(x, y, w, h) {
    const R = rng(S()), pts = [];
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const k = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (h / 2)) ** 1;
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
  // The plate frame: thick hand frame, thin second line, corner ticks, registration targets.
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
  // Small bodies (ribosomes, pores, beads, heads, caps): crayon fill + soft 4B pencil outline (RisoPens.cell),
  // never a flat fill + hairline. Tiny ones (r < 8) draw at k < 1: stain-coloured pencil, stronger fill.
  function pip(cx, cy, r, color, filled, R) {
    const sd = R ? Math.floor(R() * 1e6) + 1 : S();
    return RP.cell(RP.blobPts(cx, cy, r, sd, 9), color, PAL, {
      k: Math.min(1, r / 8), hollow: !filled, clip: clip, seed: sd, lc: color, n: 'pip',
    }).body;
  }
  const paperFill = (pts) => `<path d="${pathD(pts, true)}" fill="${PAL.paper}"/>`;

  // ---------- background: paper, tooth, oil-pastel sky, cream wash band under the specimens ----------
  function noise2(seed, cell) {
    const at = (i, j) => rng(seed * 7919 + i * 374761 + j * 668265)();
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = x / cell, v = y / cell, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
      const a = at(i, j), b = at(i + 1, j), c2 = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * fu + (c2 - a) * fv + (a - b - c2 + d) * fu * fv;
    };
  }
  function pastelLayer(W, figs) {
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
    const M = (x, y) => Math.min(1, Math.max(0, (mass(x, y) * 0.8 + mass2(x, y) * 0.3 - 0.3) * 1.6));
    const calmAt = (x, y) => Math.max(0, 1 - 0.95 * W(figs, x, y));
    const flowAt = (x, y) => (-30 + (flow(x, y) - 0.5) * 50) * Math.PI / 180;
    for (let n = 0; n < 7000; n++) { // 1. sky
      const x = R() * 1920, y = R() * 1080, m = M(x, y), calm = calmAt(x, y);
      if (R() > (1 - m) * calm * 0.9) continue;
      const h = hue(x, y), col = h < 0.45 ? (R() < 0.8 ? cols.lilac : cols.sand) : h > 0.55 ? (R() < 0.8 ? cols.pink : cols.sand) : (R() < 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() < 0.18 ? 0.9 : 0), 3 + Math.floor(R() * 4), 5 + R() * 4, 50 + R() * 90, 5 + R() * 5, col, 0.42);
    }
    for (let n = 0; n < 9000; n++) { // 2. clouds
      const x = R() * 1920, y = R() * 1080, m = M(x, y), calm = calmAt(x, y);
      if (R() > m * calm) continue;
      const col = R() < 0.7 ? cols.cream : R() < 0.6 ? cols.sand : (hue(x, y) > 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() - 0.5) * 1.2, 3 + Math.floor(R() * 4), 3.5 + R() * 3, 22 + R() * 40, 3 + R() * 4, col, 0.55);
    }
    for (let n = 0; n < 6000; n++) { // 3. cloud shadows
      const x = R() * 1920, y = R() * 1080, m = M(x, y), edge = Math.max(0, 1 - Math.abs(m - 0.35) / 0.18), calm = calmAt(x, y);
      if (R() > edge * calm * 0.55) continue;
      const col = hue(x, y) > 0.5 ? (R() < 0.6 ? cols.pinkD : cols.pink) : (R() < 0.6 ? cols.lilacD : cols.lilac);
      cluster(x, y, flowAt(x, y) - 0.25, 3 + Math.floor(R() * 3), 3.5 + R() * 2, 18 + R() * 30, 2.5 + R() * 2.5, col, 0.5);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; // paper tooth
    for (let i = 0; i < 220000; i++) { c.fillStyle = `rgba(0,0,0,${(0.45 + R() * 0.55).toFixed(2)})`; const sz = 0.8 + R() * 1.6; c.fillRect(R() * 1920, R() * 1080, sz, sz * (0.6 + R() * 0.8)); }
    c.globalCompositeOperation = 'source-over';
    return off;
  }
  function paintBg(figs) {
    const c = document.getElementById('bg').getContext('2d'), R = rng(7);
    const rgb = (h) => RP.hex2rgb(h).join(',');
    c.fillStyle = PAL.paper; c.fillRect(0, 0, 1920, 1080);
    c.fillStyle = `rgba(${rgb(PAL.paper2)},0.34)`; for (let i = 0; i < 9500; i++) { const s = 1 + R() * 1.4; c.fillRect(R() * 1920, R() * 1080, s, s); }
    c.fillStyle = `rgba(${rgb(PAL.ink)},0.026)`; for (let i = 0; i < 4500; i++) { const s = 1 + R() * 1.1; c.fillRect(R() * 1920, R() * 1080, s, s); }
    const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const W = (boxes, x, y) => boxes.reduce((m, b) => {
      const dx = Math.max(b.x - x, 0, x - (b.x + b.w)), dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      return Math.max(m, 1 - sm(-30, 70, Math.hypot(dx, dy)));
    }, 0);
    if (BG.startsWith('pastel')) { c.save(); c.globalAlpha = PI_; c.drawImage(pastelLayer(W, figs), 0, 0); c.restore(); }
    if (BG === 'pastel-dots') { // optional page dot screen (off in the locked look)
      const ang = 18 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
      c.beginPath();
      for (let u = -1200; u < 1200; u += PITCH) for (let v = -1200; v < 1200; v += PITCH) {
        const x = 960 + u * ca - v * sa, y = 540 + u * sa + v * ca;
        if (x < 60 || x > 1860 || y < 60 || y > 1020 || W(figs, x, y) > 0.5) continue;
        c.moveTo(x + 2.4, y); c.arc(x, y, 2.4, 0, TAU);
      }
      c.fillStyle = `rgba(${rgb(PAL.c1)},0.27)`; c.fill();
    }
    // the band behind each specimen: the page's own cream, blurred (never pink, never white)
    c.save(); c.filter = 'blur(22px)'; c.fillStyle = `rgba(${rgb(PAL.paper)},0.7)`;
    figs.forEach((b) => { c.beginPath(); c.roundRect(b.x - 18, b.y - 18, b.w + 36, b.h + 36, 60); c.fill(); });
    c.restore();
  }

  // ---------- small geometry helpers ----------
  // Catmull-Rom through the given points, n samples per span.
  function spline(P, n) {
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(P[P.length - 1]);
    return out;
  }
  // Points along a wobbly ellipse; k(a) is an extra radius factor.
  function blob(cx, cy, rx, ry, n, k, rot) {
    const pts = [], cr = Math.cos(rot || 0), sr = Math.sin(rot || 0);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, kk = k ? k(a) : 1, x = rx * kk * Math.cos(a), y = ry * kk * Math.sin(a);
      pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return pts;
  }
  // Points of a polyline at equal arc-length steps, with unit normals.
  function walk(pts, step, from) {
    const s = RP.arcLen(pts), L = s[s.length - 1], out = [];
    let j = 0;
    for (let d = from || 0; d <= L; d += step) {
      while (j < s.length - 2 && s[j + 1] < d) j++;
      const t = (d - s[j]) / ((s[j + 1] - s[j]) || 1), a = pts[j], b = pts[j + 1];
      const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      out.push({ p: [a[0] + tx * t, a[1] + ty * t], n: [-ty / l, tx / l], d });
    }
    return out;
  }
  // A short bar (rung / tooth) from p along unit vector u, width w, as a 4-point polygon.
  function bar(p, u, len, w) {
    const nx = -u[1] * w / 2, ny = u[0] * w / 2;
    return [[p[0] + nx, p[1] + ny], [p[0] + u[0] * len + nx, p[1] + u[1] * len + ny], [p[0] + u[0] * len - nx, p[1] + u[1] * len - ny], [p[0] - nx, p[1] - ny]];
  }
  const BASE_C = { A: PAL.c1, T: PAL.c2, U: PAL.c2, G: PAL.c3, C: PAL.c4 };
  const PAIR = { A: 'T', T: 'A', G: 'C', C: 'G' }, RNA = { A: 'U', T: 'A', G: 'C', C: 'G' };

  // Hand brace from a to b, tip bulging to the left of a->b by h.
  function brace(a, b, h, o) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = dy / L, ny = -dx / L, pts = [];
    const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, s = t < 0.5 ? t * 2 : (1 - t) * 2, off = h * (0.55 * sm(0, 0.16, s) + 0.45 * sm(0.86, 1, s));
      pts.push([a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]);
    }
    return { svg: pen(pts, Object.assign({ w: 3, exact: true, overshoot: 0, n: 'brace' }, o)), tip: [a[0] + dx / 2 + nx * h, a[1] + dy / 2 + ny * h] };
  }
  // A framed specimen window: plate shadow + Soft Pastel stock (never a flat cream card). Edges go on last.
  function plotBox(x, y, w, h) { return shadowBox(x, y, w, h) + RP.plotFill(x, y, w, h, PAL, defs); }
  // A rounded tube (rod) along a polyline, half-width hw, as one closed outline.
  function tube(P, hw) {
    const pts = RP.resample(P, 4, false), nm = RP.normals(pts), L = [], Rr = [];
    pts.forEach((p, i) => { L.push([p[0] + nm[i][0] * hw, p[1] + nm[i][1] * hw]); Rr.push([p[0] - nm[i][0] * hw, p[1] - nm[i][1] * hw]); });
    const cap = (c, n, from) => { const out = []; const a0 = Math.atan2(n[1], n[0]); for (let k = 1; k < 8; k++) { const a = a0 + from * Math.PI * k / 8; out.push([c[0] + hw * Math.cos(a), c[1] + hw * Math.sin(a)]); } return out; };
    const e = pts.length - 1;
    return L.concat(cap(pts[e], [-nm[e][0], -nm[e][1]], 1).reverse(), Rr.reverse(), cap(pts[0], nm[0], 1).reverse());
  }
  function mito(cx, cy, L, W, rot, bend) {
    // A bean: an ellipse bent along its length, outer membrane + folded inner membrane (cristae).
    const cr = Math.cos(rot), sr = Math.sin(rot), T = (x, y) => [cx + x * cr - y * sr, cy + x * sr + y * cr];
    const bendAt = (x) => -bend * (1 - (2 * x / L) ** 2);
    const out = [];
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, x = L / 2 * Math.cos(a); out.push(T(x, W / 2 * Math.sin(a) + bendAt(x))); }
    const inner = [];
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, x = L / 2 * 0.86 * Math.cos(a); inner.push(T(x, W / 2 * 0.72 * Math.sin(a) + bendAt(x))); }
    const cris = [];
    for (let x = -L / 2 * 0.7, k = 0; x <= L / 2 * 0.7 + 0.1; x += L * 0.7 / 7, k++) cris.push(T(x, (k % 2 ? 1 : -1) * W / 2 * 0.62 + bendAt(x)));
    return shadowPoly(out) + paperFill(out) + crayon(out, PAL.c1, { a: 0.32, op: 0.36, ang: (rot * 180 / Math.PI) - 60, gap: 4 })
      + pen(inner, { w: 2, c: PAL.c3, closed: true, op: 0.7, n: 'mito inner' })
      + pen(RP.resample(cris, 4, false), { w: 2.4, c: PAL.c3, exact: true, overshoot: 0, n: 'cristae' })
      + pen(out, { w: 3.4, closed: true, n: 'mito' });
  }

  // Hand notes in the same Soft 4B pencil: call once the fonts are in.
  function ready() { return document.fonts.ready.then(() => { RP.pencilizeHandText(document.getElementById('fg'), PAL); return true; }); }
  return {
    PAL, RP, f, rng, pathD, TAU, defs, S, pen, area, seg, edges, rect, bbox, clip, txt, heroTxt, crayon, hatch, arrow, brace,
    shadowBox, shadowPoly, plotBox, dotPatch, frame, pip, paperFill, paintBg, spline, blob, walk, bar, tube, mito, ready,
    BASE_C, PAIR, RNA,
  };
  };
})();
