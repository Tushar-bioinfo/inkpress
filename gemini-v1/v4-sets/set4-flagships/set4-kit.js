// Set 4 shared kit (pages 2+). A verbatim copy of the V4 pilot kit in gemini-v1/v4-pilot/layouts.html
// (pen, seg, edges, area, rect, bbox, clip, txt, heroTxt, crayon, hatch, brace, arrow, shadowBox,
// shadowPoly, dotPatch, frame, pastelLayer, paintBg), wrapped as a factory, plus a few Set 4 helpers:
// ring (point marker), polyArrow (exact polyline + hand head), dashed (dashes as separate strokes),
// clipLine (segment to box). Page 1 keeps its own inline copy (approved as is).
//   const K = Set4Kit({ pal: Ink.tokens.palettes.rose, bg: 'pastel', pi: 0.6 });
//   ... build svg with K.*; then K.mount(svgString) writes <defs> + body + frame into #fg.
(function () {
  'use strict';
  window.Set4Kit = function (opt) {
  const PAL = opt.pal, BG = opt.bg || 'pastel', PI_ = opt.pi == null ? 0.6 : opt.pi, PITCH = opt.pitch || 20;
  const RP = window.RisoPens, f = RP.f, rng = RP.rng, pathD = RP.pathD;
  let CUR_PAPER = null;
  // ---------- kit ----------
  const defs = [];
  let uid = 0, seedN = 10;
  const S = () => (seedN += 7);
  function pen(pts, o) {
    o = o || {};
    const tag = `data-k="line" data-n="${o.n || 'stroke'}" data-pts="${pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ')}"${o.closed ? ' data-closed="1"' : ''}`;
    return `<g ${tag}>` + RP.draw('sketch', 'soft', pts, Object.assign({ paper: PAL.paper, c: PAL.ink, w: 4, seed: S() }, o)) + '</g>';
  }
  // An invisible outline the annotation check tests text against (fills, shadows, pip fields).
  function area(d, k, n) { return `<path data-k="${k || 'area'}" data-n="${n || ''}" d="${d}" fill="none" fill-rule="evenodd" stroke="none"/>`; }
  // A straight data edge: exact geometry, drawn as its own stroke that runs past the corner.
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
    // hand: Shantell Sans 600 (fonts.css ships 600; 700 would be faux-bold)
    const wt = o.font === 'num' ? 900 : o.font === 'hand' ? 600 : 700, ls = o.font === 'mono' || !o.font ? 2 : 0;
    const t = `<text data-k="text" data-font="${o.font || 'mono'}" x="${f(x)}" y="${f(y)}" text-anchor="${o.anchor || 'middle'}" font-family="${fam}" font-weight="${o.wt || wt}" font-size="${o.size || 44}" letter-spacing="${ls}" fill="${o.c || PAL.ink}"${o.op ? ` fill-opacity="${o.op}"` : ''}${o.rot ? ` transform="rotate(${o.rot} ${f(x)} ${f(y)})"` : ''}>${s}</text>`;
    return t;
  }
  // Hero type: printed twice, the c1 plate a few px off register under the main ink.
  function heroTxt(x, y, s, size, anchor) {
    return `<text x="${f(x + 6)}" y="${f(y + 5)}" text-anchor="${anchor || 'middle'}" font-family="'Big Shoulders Display', sans-serif" font-weight="900" font-size="${size}" fill="${PAL.c1}" fill-opacity="0.6">${s}</text>`
      + `<text data-k="hero" data-font="num" x="${f(x)}" y="${f(y)}" text-anchor="${anchor || 'middle'}" font-family="'Big Shoulders Display', sans-serif" font-weight="900" font-size="${size}" fill="${PAL.c3}">${s}</text>`;
  }

  // Crayon colouring-in: a light flat tint, then back-and-forth wax strokes (the turns fall outside the
  // shape, so only the parallel strokes show), then paper flecks where the wax skipped. Printed 3 px off.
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
    return area(d, 'area', 'fill') + `<path d="${d}" fill="${hue}" fill-opacity="${o.a == null ? 0.2 : o.a}"/>`
      + `<g clip-path="url(#${cid})" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${hue}">${zig}</g>${fl}</g>`;
  }
  // Hatch = negative (DESIGN law 5): light graphite 45 deg lines, broken where the pencil skipped.
  function hatch(pts, o) {
    o = o || {};
    const d = pathD(pts, true), b = bbox(pts), R = rng(o.seed || S()), H = b.y1 - b.y0;
    let s = '';
    for (let c = b.x0 - H; c < b.x1; c += o.gap || 11) {
      s += `<path d="M${f(c)} ${f(b.y1 + 2)}L${f(c + H + 4)} ${f(b.y0 - 2)}" stroke-opacity="${(0.16 + R() * 0.12).toFixed(2)}" stroke-dasharray="${RP.dashSeq(R, H * 1.5, 18, 80, 1, 3)}"/>`;
    }
    return area(d, 'area', 'hatch') + `<g clip-path="url(#${clip(d)})" fill="none" stroke="${o.c || PAL.ink}" stroke-width="1.6" stroke-linecap="round">${s}</g>`;
  }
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

  // ---------- the plate frame (thick hand frame, thin second line, corner ticks, registration targets) ----------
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


  // ---------- background: paper, tooth, page dot screen, wash band under figures, fine screen under plots ----------
  // Seeded 2D value noise, 0..1, smooth between grid points (for the pastel masses, hues and stroke flow).
  function noise2(seed, cell) {
    const R = rng(seed), G = {}, at = (i, j) => { const k = i + ',' + j; if (!(k in G)) G[k] = rng(seed * 7919 + i * 374761 + j * 668265)(); return G[k]; };
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = x / cell, v = y / cell, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
      const a = at(i, j), b = at(i + 1, j), c2 = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * fu + (c2 - a) * fv + (a - b - c2 + d) * fu * fv;
    };
  }
  // Oil-pastel page: masses of short parallel crayon strokes (like a pastel sky), grainy where the paper
  // tooth shows through, in tints of the palette. Strokes thin out near figures so data stays calm.
  function pastelLayer(W, figs, plots) {
    const off = document.createElement('canvas'); off.width = 1920; off.height = 1080;
    const c = off.getContext('2d'), R = rng(4242);
    const mass = noise2(11, 340), mass2 = noise2(12, 130), hue = noise2(13, 420), flow = noise2(14, 520);
    const mix = RP.mixHex;
    const cols = {
      pink: mix(PAL.paper, PAL.c1, 0.26), pinkD: mix(PAL.paper, PAL.c1, 0.42),
      lilac: mix(PAL.paper, PAL.c2, 0.2), lilacD: mix(PAL.paper, PAL.c4, 0.34),
      cream: '#FBF7EE', sand: mix(PAL.paper2, PAL.ink, 0.05),
    };
    const pick = (h) => {
      const r = R();
      if (h < 0.38) return r < 0.12 ? cols.lilacD : r < 0.72 ? cols.lilac : r < 0.88 ? cols.cream : cols.sand;
      if (h > 0.62) return r < 0.12 ? cols.pinkD : r < 0.72 ? cols.pink : r < 0.88 ? cols.cream : cols.sand;
      return r < 0.4 ? cols.cream : r < 0.7 ? cols.sand : r < 0.85 ? cols.pink : cols.lilac;
    };
    c.lineCap = 'round';
    // one hatch cluster: k parallel strokes along angle ang, each a slightly bent pastel line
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
    const M = (x, y) => Math.min(1, Math.max(0, (mass(x, y) * 0.8 + mass2(x, y) * 0.3 - 0.3) * 1.6)); // cloud mass 0..1
    const calmAt = (x, y) => Math.max(0, 1 - 0.95 * W(figs, x, y));
    const flowAt = (x, y) => (-30 + (flow(x, y) - 0.5) * 50) * Math.PI / 180;
    // 1. sky: long, wide, low strokes in pink / lilac tints wherever there is no cloud
    for (let n = 0; n < 7000; n++) {
      const x = R() * 1920, y = R() * 1080, m = M(x, y), calm = calmAt(x, y);
      if (R() > (1 - m) * calm * 0.9) continue;
      const h = hue(x, y), col = h < 0.45 ? (R() < 0.8 ? cols.lilac : cols.sand) : h > 0.55 ? (R() < 0.8 ? cols.pink : cols.sand) : (R() < 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() < 0.18 ? 0.9 : 0), 3 + Math.floor(R() * 4), 5 + R() * 4, 50 + R() * 90, 5 + R() * 5, col, 0.42);
    }
    // 2. clouds: shorter, denser, lighter strokes (cream above the page colour, a little sand for body)
    for (let n = 0; n < 9000; n++) {
      const x = R() * 1920, y = R() * 1080, m = M(x, y), calm = calmAt(x, y);
      if (R() > m * calm) continue;
      const col = R() < 0.7 ? cols.cream : R() < 0.6 ? cols.sand : (hue(x, y) > 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() - 0.5) * 1.2, 3 + Math.floor(R() * 4), 3.5 + R() * 3, 22 + R() * 40, 3 + R() * 4, col, 0.55);
    }
    // 3. cloud shadows: deeper tints where cloud meets sky, short firm hatching
    for (let n = 0; n < 6000; n++) {
      const x = R() * 1920, y = R() * 1080, m = M(x, y), edge = Math.max(0, 1 - Math.abs(m - 0.35) / 0.18), calm = calmAt(x, y);
      if (R() > edge * calm * 0.55) continue;
      const col = hue(x, y) > 0.5 ? (R() < 0.6 ? cols.pinkD : cols.pink) : (R() < 0.6 ? cols.lilacD : cols.lilac);
      cluster(x, y, flowAt(x, y) - 0.25, 3 + Math.floor(R() * 3), 3.5 + R() * 2, 18 + R() * 30, 2.5 + R() * 2.5, col, 0.5);
    }
    // the paper tooth breaks every stroke: knock small holes out of the whole layer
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
    const W = (boxes, x, y) => boxes.reduce((m, b) => {
      const dx = Math.max(b.x - x, 0, x - (b.x + b.w)), dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      return Math.max(m, 1 - sm(-30, 70, Math.hypot(dx, dy)));
    }, 0);
    if (BG.startsWith('pastel')) { c.save(); c.globalAlpha = PI_; c.drawImage(pastelLayer(W, figs, plots), 0, 0); c.restore(); }
    const ang = 18 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), groups = {};
    for (let u = -1200; u < 1200; u += PITCH) for (let v = -1200; v < 1200; v += PITCH) {
      const x = 960 + u * ca - v * sa, y = 540 + u * sa + v * ca;
      if (x < 60 || x > 1860 || y < 60 || y > 1020) continue;
      const wf = W(figs, x, y), wp = W(plots, x, y);
      const a = 0.36 * (1 - 0.9 * Math.max(0, wf - wp) - 0.25 * wp), r = 2.4 * (1 - 0.42 * wp);
      const k = Math.round(a * 40) + '|' + r.toFixed(1);
      (groups[k] = groups[k] || []).push([x, y, r]);
    }
    Object.keys(groups).forEach((k) => {
      const a = +k.split('|')[0] / 40 * (BG === 'pastel' ? 0 : BG === 'pastel-dots' ? 0.75 : 1); if (a <= 0.004) return;
      c.fillStyle = `rgba(${rgb(PAL.c1)},${a.toFixed(3)})`; c.beginPath();
      groups[k].forEach(([x, y, r]) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832); });
      c.fill();
    });
    c.save(); c.filter = 'blur(22px)'; c.fillStyle = `rgba(${rgb(PAL.paper)},0.7)`;
    figs.forEach((b) => { c.beginPath(); c.roundRect(b.x - 18, b.y - 18, b.w + 36, b.h + 36, 60); c.fill(); });
    c.restore();
  }

  // ---------- Set 4 helpers ----------
  function ring(cx, cy, r, o) {
    o = o || {};
    const c = []; for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; c.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    // filled markers are small bodies: crayon colouring-in + soft 4B outline (RisoPens.cell), never a flat fill
    if (o.fill) { const cl = RP.cell(c, o.fill, PAL, { k: 2, a: 0.7, w: o.w || 3.6, lc: o.c || PAL.ink, op: 1, clip, paper: CUR_PAPER || PAL.paper, n: o.n || 'point' }); return cl.body; }
    return `<path d="${pathD(c, true)}" fill="${PAL.paper}"/>` + pen(c, { w: o.w || 3.6, c: o.c || PAL.ink, closed: true, exact: true, n: o.n || 'point' });
  }
  // Exact polyline with a hand arrowhead at its end (o.mid: also a head at that fraction of the length).
  function headAt(pts, k, o) {
    const e = pts[k], q = pts[Math.max(0, k - 3)], ang = Math.atan2(e[1] - q[1], e[0] - q[0]), hl = o.head || 20, w = o.w || 3.6, c = o.c || PAL.ink;
    const h1 = [e[0] - hl * Math.cos(ang - 0.45), e[1] - hl * Math.sin(ang - 0.45)], h2 = [e[0] - hl * Math.cos(ang + 0.45), e[1] - hl * Math.sin(ang + 0.45)];
    return pen([h1, e], { w, c, op: o.op, exact: true, overshoot: 0, n: 'arrowhead' }) + pen([e, h2], { w, c, op: o.op, exact: true, overshoot: 0, n: 'arrowhead' });
  }
  function polyArrow(pts, o) {
    o = o || {};
    let s = o.halo ? `<path d="${pathD(pts, false)}" fill="none" stroke="${PAL.paper}" stroke-opacity="0.75" stroke-width="${(o.w || 3.6) + 7}" stroke-linecap="round" stroke-linejoin="round"/>` : '';
    s += pen(pts, { w: o.w || 3.6, c: o.c || PAL.ink, op: o.op, exact: true, overshoot: 0, closed: !!o.closed, n: o.n || 'trajectory' });
    if (o.end !== false) s += headAt(pts, pts.length - 1, o);
    (o.mids || []).forEach((fr) => { s += headAt(pts, Math.max(3, Math.round((pts.length - 1) * fr)), o); });
    return s;
  }
  // A straight vector from a to b with a hand head (exact geometry).
  function vec(a, b, o) { return polyArrow(RP.resample([a, b], 6, false), Object.assign({ n: 'vector' }, o)); }
  function dashed(a, b, o) {
    o = o || {};
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), on = o.on || 13, step = o.step || 22;
    let s = '';
    for (let d = 0; d < L - 2; d += step) {
      const t0 = d / L, t1 = Math.min(1, (d + on) / L);
      s += seg([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1], { w: o.w || 3, c: o.c || PAL.c4, op: o.op, overshoot: 0, n: o.n || 'guide' });
    }
    return s;
  }
  // Clip segment a-b to box (Liang-Barsky); null when outside.
  function clipLine(a, b, bx) {
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const P = [-dx, dx, -dy, dy], Qv = [a[0] - bx.x0, bx.x1 - a[0], a[1] - bx.y0, bx.y1 - a[1]];
    for (let i = 0; i < 4; i++) {
      if (P[i] === 0) { if (Qv[i] < 0) return null; continue; }
      const r = Qv[i] / P[i];
      if (P[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]];
  }
  // Split a polyline into runs that stay inside box (for curves leaving a plot).
  function inside(pts, bx) {
    const runs = []; let cur = [];
    pts.forEach((p) => { if (p[0] >= bx.x0 && p[0] <= bx.x1 && p[1] >= bx.y0 && p[1] <= bx.y1) cur.push(p); else { if (cur.length > 1) runs.push(cur); cur = []; } });
    if (cur.length > 1) runs.push(cur);
    return runs;
  }
  // ---------- plot backgrounds (what sits inside a plot box instead of flat paper) ----------
  // Each style is a seeded 512 px canvas tile used as an SVG pattern (drawn wrapped, so it repeats without seams).
  //   paper  : flat page cream (the original)
  //   sand   : warm sand stock with tooth, fibres and riso speckle
  //   lilac  : pale lilac with c2 crayon grain
  //   blush  : pale blush with c1 crayon grain
  //   grid   : warm stock with a faint hand-ruled c2 grid
  //   pastel : the page's oil-pastel strokes, much softer and lighter
  const mix = RP.mixHex, rgbOf = (h) => RP.hex2rgb(h).join(',');
  const PLOT_BASE = {
    paper: PAL.paper, sand: mix(PAL.paper, PAL.paper2, 0.75), lilac: mix(PAL.paper, PAL.c2, 0.10),
    blush: mix(PAL.paper, PAL.c1, 0.08), grid: mix(PAL.paper, PAL.paper2, 0.45), pastel: mix(PAL.paper, '#FBF7EE', 0.5),
  };
  const plotPat = {};
  function plotTile(style) {
    if (plotPat[style]) return plotPat[style];
    const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const c = cv.getContext('2d'), R = rng(5150 + style.length * 31);
    const wrap = (fn) => [-N, 0, N].forEach((dx) => [-N, 0, N].forEach((dy) => fn(dx, dy)));
    c.fillStyle = PLOT_BASE[style]; c.fillRect(0, 0, N, N);
    c.lineCap = 'round';
    const strokes = (n, col, aLo, aHi, wLo, wHi, Llo, Lhi, ang, jit) => {
      for (let i = 0; i < n; i++) {
        const x = R() * N, y = R() * N, L = Llo + R() * (Lhi - Llo), a = (ang + (R() - 0.5) * jit) * Math.PI / 180, bend = (R() - 0.5) * L * 0.15;
        const x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L, mx = (x + x2) / 2 - Math.sin(a) * bend, my = (y + y2) / 2 + Math.cos(a) * bend;
        c.strokeStyle = `rgba(${rgbOf(typeof col === 'function' ? col() : col)},${(aLo + R() * (aHi - aLo)).toFixed(3)})`; c.lineWidth = wLo + R() * (wHi - wLo);
        wrap((dx, dy) => { c.beginPath(); c.moveTo(x + dx, y + dy); c.quadraticCurveTo(mx + dx, my + dy, x2 + dx, y2 + dy); c.stroke(); });
      }
    };
    if (style === 'sand') {
      strokes(900, PAL.ink, 0.03, 0.07, 0.5, 1.2, 8, 30, 0, 360); // fibres
      strokes(500, '#FFFFFF', 0.25, 0.5, 0.6, 1.2, 8, 26, 0, 360);
    }
    if (style === 'lilac' || style === 'blush') {
      const hue = style === 'lilac' ? PAL.c2 : PAL.c1;
      strokes(2600, hue, 0.04, 0.10, 2, 3.6, 14, 42, -24, 14); // crayon grain
      strokes(900, PAL.paper, 0.25, 0.5, 1, 2.2, 8, 24, -24, 14); // wax skips
    }
    if (style === 'grid') {
      const pitch = 32;
      c.strokeStyle = `rgba(${rgbOf(PAL.c2)},0.16)`; c.lineWidth = 1.3;
      for (let k = 0; k < N; k += pitch) for (const vert of [0, 1]) {
        c.beginPath();
        for (let t = 0; t <= N; t += 16) { const o = Math.sin((t + k * 3) * 0.05) * 0.7 + (R() - 0.5) * 0.5, x = vert ? k + 0.5 + o : t, y = vert ? t : k + 0.5 + o; if (t === 0 || R() < 0.06) c.moveTo(x, y); else c.lineTo(x, y); }
        c.stroke();
      }
    }
    if (style === 'pastel') {
      const tints = [mix(PAL.paper, PAL.c1, 0.22), mix(PAL.paper, PAL.c2, 0.2), '#FBF7EE', mix(PAL.paper2, PAL.ink, 0.04)];
      for (let n = 0; n < 700; n++) {
        const x = R() * N, y = R() * N, ang = (-30 + (R() - 0.5) * 30) * Math.PI / 180, k = 3 + Math.floor(R() * 3), gap = 5 + R() * 3, L = 30 + R() * 60, col = tints[Math.floor(R() * tints.length)], al = 0.10 + R() * 0.12;
        for (let i = 0; i < k; i++) {
          const o = (i - k / 2) * gap, sx = x - Math.sin(ang) * o, sy = y + Math.cos(ang) * o, l = L * (0.6 + R() * 0.6);
          c.strokeStyle = `rgba(${rgbOf(col)},${al.toFixed(3)})`; c.lineWidth = 3 + R() * 4;
          wrap((dx, dy) => { c.beginPath(); c.moveTo(sx + dx, sy + dy); c.lineTo(sx + dx + Math.cos(ang) * l, sy + dy + Math.sin(ang) * l); c.stroke(); });
        }
      }
    }
    if (style !== 'paper') {
      // paper tooth: fine dark and light grain, a few riso speckles
      for (let i = 0; i < 11000; i++) { const d = R() < 0.5, sz = 0.8 + R() * 1.2; c.fillStyle = d ? `rgba(${rgbOf(PAL.ink)},${(0.03 + R() * 0.05).toFixed(3)})` : `rgba(255,255,255,${(0.25 + R() * 0.35).toFixed(2)})`; c.fillRect(R() * N, R() * N, sz, sz); }
      for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${rgbOf(PAL.ink)},${(0.18 + R() * 0.25).toFixed(2)})`; c.beginPath(); c.arc(R() * N, R() * N, 0.5 + R() * 0.8, 0, 6.283); c.fill(); }
    }
    const id = 'plot_' + style;
    defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${N}" height="${N}"><image href="${cv.toDataURL('image/png')}" width="${N}" height="${N}"/></pattern>`);
    return (plotPat[style] = id);
  }
  // LOCKED (User, Set 4): plot ground = soft pastel. Other styles stay available only for comparison renders.
  function plotFill(x, y, w, h, style) {
    style = PLOT_BASE[style] ? style : 'pastel';
    CUR_PAPER = PLOT_BASE[style];
    if (style === 'paper') return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAL.paper}"/>`;
    // the plot ground is riso paper stock (like the page paper), not a drawn body: tagged data-riso="stock"
    return `<g data-riso="stock"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PLOT_BASE[style]}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${plotTile(style)})"/></g>`;
  }

  function mount(body) {
    const all = body + frame();
    document.getElementById('fg').innerHTML = `<defs>${defs.join('')}</defs>` + all;
  }
  return { PAL, RP, f, rng, pathD, S, pen, area, seg, edges, rect, bbox, clip, txt, heroTxt, crayon, hatch, brace, arrow, shadowBox, shadowPoly,
    dotPatch, frame, paintBg, ring, polyArrow, vec, dashed, clipLine, inside, headAt, mount, plotFill, PLOT_STYLES: Object.keys(PLOT_BASE), setPaper: (p) => { CUR_PAPER = p; } };
  };
})();
