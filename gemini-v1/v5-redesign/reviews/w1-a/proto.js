// W1-A Stage 1 prototype layer (NOT engine code). Draws the candidate V5 treatments as SVG built only from
// Ink.riso primitives (draw / plateShadow / plotGround / crayon / blobPts / chalk) and palette tokens, then
// injects them into each mounted stage's fg SVG right after the last S.plotBox ground, so every proto mark
// sits above the stock and below engine shapes, text and KaTeX. Seeded everywhere; no Math.random; no filters.
(function (global) {
  'use strict';
  const R = Ink.riso;
  const DEEP = '#070512', CREAM = '#FBF7EE', SH_OFF = 12;
  const P = (global.W1A = {});
  let uid = 0;

  // ---------- small math ----------
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f = (v) => Math.round(v * 10) / 10;
  function hex2rgb(h) { const n = parseInt(String(h).slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
  function seedOf() { let h = 2166136261; for (const v of arguments) { h ^= Math.round(v * 10); h = Math.imul(h, 16777619); } return (h >>> 0) % 99991 + 1; }
  const tok = (pal, t) => Ink.resolveColor(pal, t);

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
  function circlePts(cx, cy, r, step) { const n = Math.max(28, Math.round(2 * Math.PI * r / (step || 8))); const o = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }
  // closed-loop wobble along the outward normal (integer harmonics, so the loop closes seamlessly)
  function wobble(pts, amp, seed, hi) {
    const Rr = rng(seed), p1 = Rr() * 6.283, p2 = Rr() * 6.283, p3 = Rr() * 6.283, k1 = 2 + Math.floor(Rr() * 2), k2 = 5 + Math.floor(Rr() * 3), k3 = hi ? 17 : 11, N = pts.length;
    return pts.map((p, i) => {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
      const u = i / N * 6.2832, d = amp * (0.55 * Math.sin(k1 * u + p1) + 0.3 * Math.sin(k2 * u + p2) + (hi ? 0.35 : 0.15) * Math.sin(k3 * u + p3));
      return [p[0] + ty / L * d, p[1] - tx / L * d];
    });
  }
  function pathD(p, closed) {
    const n = p.length; if (n < 2) return '';
    const g = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
    let d = 'M' + f(p[0][0]) + ' ' + f(p[0][1]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d + (closed ? 'Z' : '');
  }
  const shift = (pts, dx, dy) => pts.map((q) => [q[0] + dx, q[1] + dy]);
  function bboxOf(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; }

  // shape: {kind:'round',cx,cy,r} | {kind:'box',x,y,w,h,r?} (text / math / small bodies) | {kind:'rim',x,y,w,h} (containers)
  function shapePts(sh, pad) {
    if (sh.kind === 'round') return circlePts(sh.cx, sh.cy, sh.r + pad);
    const r = sh.kind === 'rim' ? 10 + pad * 0.5 : (sh.r != null ? sh.r + pad : (sh.h + 2 * pad) / 2);
    return rrectPts(sh.x - pad, sh.y - pad, sh.w + 2 * pad, sh.h + 2 * pad, r);
  }
  const fill = (d, c, op, extra) => `<path d="${d}" fill="${c}" fill-opacity="${op.toFixed(3)}"${extra || ''}/>`;
  // palette-derived roles (no baked hexes except the locked riso stocks)
  const hueOf = (pal, t) => (pal.dark ? R.chalk(pal, tok(pal, t)) : tok(pal, t));
  const lineCol = (pal) => (pal.dark ? mix(pal.ink, pal.mute, 0.25) : pal.ink);
  const softLine = (pal) => pal.mute;
  const edgeOf = (pal, hex) => (pal.dark ? R.chalk(pal, hex, 0.1) : mix(hex, pal.ink, 0.35));
  const pen = (pal, pts, o) => R.draw('sketch', 'soft', pts, Object.assign({ paper: pal.paper, c: lineCol(pal), w: 3, seed: 11, exact: true }, o));

  // ======================================================================================
  // 1. FOCUS GLOW + DIM (replaces focusMark felt rings / underlines and the dark CSS drop-shadow glow)
  // ======================================================================================
  // A: soft multi-pass tinted watercolour halo (3 pooled washes + one tide line)
  function haloA(pal, t, sh, defs) {
    const h = hueOf(pal, t), k = pal.dark ? 1.35 : 1, sd = seedOf(sh.x || sh.cx, sh.y || sh.cy, 1);
    let s = '';
    if (sh.kind === 'rim') {
      [[26, 3, 0.10], [17, 1, 0.12]].forEach(([po, pi, op], j) => {
        const o = wobble(shapePts(sh, po), 4.5, sd + j * 7), inn = shapePts(sh, pi);
        s += fill(pathD(o, true) + pathD(inn, true), h, op * k, ' fill-rule="evenodd"');
      });
      s += `<path d="${pathD(wobble(shapePts(sh, 25), 4.5, sd), true)}" fill="none" stroke="${h}" stroke-opacity="${(0.30 * k).toFixed(2)}" stroke-width="2.4"/>`;
      return s;
    }
    const passes = [[26, 7, 0.11], [17, 5, 0.12], [9, 3.5, 0.10]];
    passes.forEach(([pad, amp, op], j) => { s += fill(pathD(wobble(shapePts(sh, pad), amp, sd + j * 13), true), h, op * k); });
    s += `<path d="${pathD(wobble(shapePts(sh, 26), 7, sd), true)}" fill="none" stroke="${h}" stroke-opacity="${(0.26 * k).toFixed(2)}" stroke-width="2.2"/>`;
    return s;
  }
  // B: crisp soft-focus luminous bloom (radial gradient fill, never a filter) + crisp registered rim on bodies
  function haloB(pal, t, sh, defs) {
    const h = hueOf(pal, t), id = 'w1a-bl' + (++uid);
    const stops = pal.dark ? [[0, h, 0.38], [0.55, h, 0.16], [1, h, 0]] : [[0, CREAM, 0.95], [0.42, h, 0.22], [1, h, 0]];
    defs.push(`<radialGradient id="${id}" cx="50%" cy="50%" r="50%">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`);
    let s = '';
    if (sh.kind === 'rim') {
      [[24, 0.07, 10], [17, 0.13, 8], [11, 0.22, 6]].forEach(([pad, op, w]) => { s += `<path d="${pathD(shapePts(sh, pad), true)}" fill="none" stroke="${h}" stroke-opacity="${(op * (pal.dark ? 1.3 : 1)).toFixed(3)}" stroke-width="${w}"/>`; });
      s += `<path d="${pathD(shapePts(sh, 5), true)}" fill="none" stroke="${h}" stroke-opacity="0.9" stroke-width="3"/>`;
      return s;
    }
    const pad = sh.kind === 'round' ? 40 : 34;
    if (sh.kind === 'round') s += `<circle cx="${f(sh.cx)}" cy="${f(sh.cy)}" r="${f(sh.r + pad)}" fill="url(#${id})"/>`;
    else s += `<rect x="${f(sh.x - pad * 1.4)}" y="${f(sh.y - pad)}" width="${f(sh.w + pad * 2.8)}" height="${f(sh.h + pad * 2)}" fill="url(#${id})"/>`;
    if (sh.kind === 'round') s += `<path d="${pathD(shapePts(sh, 10), true)}" fill="none" stroke="${h}" stroke-opacity="0.88" stroke-width="3"/>`;
    else s += `<path d="M${f(sh.x + 6)} ${f(sh.y + sh.h + 10)}H${f(sh.x + sh.w - 6)}" stroke="${h}" stroke-opacity="0.9" stroke-width="3.5" stroke-linecap="round"/>`;
    return s;
  }
  // C: subtle ink-bleed aura (diluted hue core + 2 feathered fringes) + faint soft shadow lift (DEEP in night)
  function haloC(pal, t, sh, defs) {
    const h = hueOf(pal, t), sd = seedOf(sh.x || sh.cx, sh.y || sh.cy, 3);
    const shc = pal.dark ? DEEP : pal.c4, sop = pal.dark ? 0.40 : 0.12;
    const aura = pal.dark ? mix(h, pal.paper, 0.30) : mix(h, pal.paper, 0.45);
    let s = '';
    if (sh.kind === 'rim') {
      const inn = shapePts(sh, 1);
      s += fill(pathD(shift(shapePts(sh, 4), 8, 10), true) + pathD(inn, true), shc, sop, ' fill-rule="evenodd"');
      [[24, 0.07], [19, 0.13], [13, 0.30]].forEach(([po, op], j) => { s += fill(pathD(wobble(shapePts(sh, po), 3.5, sd + j * 5, true), true) + pathD(inn, true), j === 2 ? aura : h, op * (pal.dark ? 1.2 : 1), ' fill-rule="evenodd"'); });
      return s;
    }
    s += fill(pathD(wobble(shift(shapePts(sh, 6), 9, 11), 2, sd + 1), true), shc, sop);
    s += fill(pathD(wobble(shift(shapePts(sh, 6), 5, 6), 2, sd + 2), true), shc, sop * 0.6);
    [[24, 4, 0.07], [19, 4, 0.13], [13, 3.5, 0.42]].forEach(([pad, amp, op], j) => { s += fill(pathD(wobble(shapePts(sh, pad), amp, sd + j * 5, true), true), j === 2 ? aura : h, op * (pal.dark ? 1.15 : 1)); });
    return s;
  }
  P.HALO = { A: haloA, B: haloB, C: haloC };

  // ======================================================================================
  // 2. TAG BODIES (replace highlightBlock's ragged flat + dot spill) and title / num accents
  // ======================================================================================
  // A: Soft Pastel pill: half-SH_OFF plate shadow + pastel tint + light crayon tooth + 4B pencil edge
  function tagA(pal, t, b, o) {
    o = o || {};
    const hex = tok(pal, t), h = hueOf(pal, t), px = o.padX != null ? o.padX : 24, py = o.padY != null ? o.padY : 10;
    const x = b.x - px, y = b.y - py, w = b.w + 2 * px, hh = b.h + 2 * py, r = o.r != null ? o.r : hh / 2, so = SH_OFF / 2;
    const pts = rrectPts(x, y, w, hh, r, 6), sd = seedOf(x, y, 7);
    const ps = R.plateShadow(pathD(pts, true), pathD(shift(pts, so, so), true), { x0: x + so, y0: y + so, x1: x + w + so, y1: y + hh + so }, sd, pal, 4);
    const base = pal.dark ? mix(h, pal.paper, 0.62) : mix(hex, pal.paper, 0.66);
    const cr = R.crayon(pts, h, pal, { a: 0, op: 0.2, seed: sd + 3, mis: 0, maxFlecks: 60 });
    return `<defs>${ps.def}${cr.def}</defs>${ps.body}${fill(pathD(pts, true), base, 1)}${cr.body}${pen(pal, pts, { c: edgeOf(pal, hex), w: 3, closed: true, seed: sd + 5 })}`;
  }
  // B: crayon marker wash on the lower ~60 % of the text (no outline, no dots) + one 4B underline stroke
  function tagB(pal, t, b, o) {
    o = o || {};
    const hex = tok(pal, t), h = hueOf(pal, t), ex = o.padX != null ? o.padX : 18;
    const x0 = b.x - ex, x1 = b.x + b.w + ex, y0 = b.y + b.h * (o.top != null ? o.top : 0.36), y1 = b.y + b.h + 6, sk = 7;
    const pts = wobble(rrectPts(x0, y0, x1 - x0, y1 - y0, 4, 6).map(([px, py]) => [px + (py - y0) / (y1 - y0) * -sk + sk / 2, py - (px - x0) * 0.02]), 1.6, seedOf(x0, y0, 9));
    const cr = R.crayon(pts, h, pal, { a: pal.dark ? 0.30 : 0.34, op: 0.36, gap: 4.6, seed: seedOf(x0, y1, 2), mis: 0, maxFlecks: 90 });
    const under = pen(pal, [[x0 + 4, y1 + 3], [x1 - 2, y1 - 1 - (x1 - x0) * 0.02]], { c: edgeOf(pal, hex), w: 3.5, seed: seedOf(x1, y1, 4), exact: false, overshoot: 6 });
    return `<defs>${cr.def}</defs>${cr.body}${under}`;
  }
  // C: bracketed tab card: stock + 12 px plate (plotGround, no full edges) + crayon left accent bar + 4B brackets
  function tagC(pal, t, b, o) {
    o = o || {};
    const hex = tok(pal, t), h = hueOf(pal, t), px = o.padX != null ? o.padX : 20, py = o.padY != null ? o.padY : 10, acc = 12;
    const x = b.x - px - acc, y = b.y - py, w = b.w + 2 * px + acc, hh = b.h + 2 * py;
    const g = R.plotGround(x, y, w, hh, pal, { seed: seedOf(x, y, 5), edges: false, maxGrain: 90 });
    const bar = rrectPts(x + 3, y + 4, acc, hh - 8, 3, 5), cr = R.crayon(bar, h, pal, { a: 0.85, op: 0.5, seed: seedOf(x, y, 6), mis: 0, maxFlecks: 20 });
    const lc = edgeOf(pal, hex), bx = x + w, k = 12;
    const br = pen(pal, [[bx - k, y], [bx, y], [bx, y + hh], [bx - k, y + hh]], { c: lc, w: 3, seed: seedOf(bx, y, 1), overshoot: 2 })
      + pen(pal, [[x + acc + 8, y], [x + acc + 8 + k, y]], { c: lc, w: 3, seed: seedOf(x, y, 8), overshoot: 2 })
      + pen(pal, [[x + acc + 8, y + hh], [x + acc + 8 + k, y + hh]], { c: lc, w: 3, seed: seedOf(x, y + hh, 8), overshoot: 2 });
    return `<defs>${g.defs.join('')}${cr.def}</defs>${g.plate}${g.stock}${cr.body}${br}`;
  }
  P.TAG = { A: tagA, B: tagB, C: tagC };
  // title accents, one per family
  P.TITLE = {
    A(pal, b) { const cx = b.x + b.w / 2; return tagA(pal, 'c3', { x: cx - 110, y: b.y + b.h + 22, w: 220, h: 0 }, { padX: 0, padY: 7 }); },
    B(pal, b) { return tagB(pal, 'c3', b, { padX: 22, top: 0.58 }); },
    C(pal, b) {
      const h = hueOf(pal, 'c3'), x = b.x - 40, pts = rrectPts(x, b.y + 4, 14, b.h - 8, 3, 5);
      const cr = R.crayon(pts, h, pal, { a: 0.85, op: 0.5, seed: 77, mis: 0, maxFlecks: 20 });
      return `<defs>${cr.def}</defs>${cr.body}${pen(pal, [[x, b.y + b.h + 20], [b.x + b.w + 10, b.y + b.h + 20]], { c: softLine(pal), w: 3, seed: 78 })}`;
    },
  };

  // ======================================================================================
  // 3. BARS + TABLE + PRINT PRIMITIVES
  // ======================================================================================
  // segs: [{f, t}] (fractions 0..1, token per segment)
  function barA(pal, x, y, w, h, segs) {
    let s = pen(pal, rrectPts(x, y, w, h, 8, 8), { c: softLine(pal), w: 2.5, closed: true, seed: seedOf(x, y, 1) });
    let acc = 0;
    segs.forEach((sg, i) => {
      const pw = w * sg.f; if (pw < 2) { acc += sg.f; return; }
      const pts = rrectPts(x + w * acc, y, pw, h, 6, 6), hex = tok(pal, sg.t), sd = seedOf(x + w * acc, y, i + 3);
      const cr = R.crayon(pts, hueOf(pal, sg.t), pal, { a: pal.dark ? 0.42 : 0.46, op: 0.34, seed: sd, mis: 3, maxFlecks: 120 });
      s += `<defs>${cr.def}</defs>${cr.body}${pen(pal, pts, { c: edgeOf(pal, hex), w: 3, closed: true, seed: sd + 1 })}`;
      acc += sg.f;
    });
    return s;
  }
  function barB(pal, x, y, w, h, segs) {
    const tot = Math.min(1, segs.reduce((a, b) => a + b.f, 0)), so = SH_OFF / 2;
    const all = rrectPts(x, y, w * tot, h, 6, 6), sd = seedOf(x, y, 2);
    const ps = R.plateShadow(pathD(all, true), pathD(shift(all, so, so), true), { x0: x + so, y0: y + so, x1: x + w * tot + so, y1: y + h + so }, sd, pal, 3);
    let s = `<defs>${ps.def}</defs>${ps.body}`, acc = 0;
    segs.forEach((sg, i) => {
      const gapL = i ? 2 : 0, gapR = i < segs.length - 1 ? 2 : 0, pw = w * sg.f - gapL - gapR;
      if (pw > 2) s += fill(pathD(rrectPts(x + w * acc + gapL, y, pw, h, 5, 6), true), pal.dark ? R.chalk(pal, tok(pal, sg.t), 0.12) : tok(pal, sg.t), 0.94);
      acc += sg.f;
    });
    const by = y + h + 14;
    s += pen(pal, [[x, by], [x + w, by]], { c: softLine(pal), w: 2.5, seed: sd + 4 }) + pen(pal, [[x, by - 8], [x, by + 8]], { c: softLine(pal), w: 2.5, seed: sd + 5 }) + pen(pal, [[x + w, by - 8], [x + w, by + 8]], { c: softLine(pal), w: 2.5, seed: sd + 6 });
    return s;
  }
  function barC(pal, x, y, w, h, segs) {
    const sd = seedOf(x, y, 3), rest = R.crayon(rrectPts(x, y, w, h, 6, 8), pal.mute, pal, { a: 0.10, op: 0.12, seed: sd, mis: 0, maxFlecks: 40 });
    let s = `<defs>${rest.def}</defs>${rest.body}`, acc = 0;
    segs.forEach((sg, i) => {
      const pw = w * sg.f; if (pw < 2) { acc += sg.f; return; }
      const cr = R.crayon(rrectPts(x + w * acc, y, pw + (i < segs.length - 1 ? 3 : 0), h, 6, 6), hueOf(pal, sg.t), pal, { a: pal.dark ? 0.32 : 0.30, op: 0.66, gap: 3.6, seed: sd + i * 9 + 1, mis: 2, maxFlecks: 140 });
      s += `<defs>${cr.def}</defs>${cr.body}`; acc += sg.f;
    });
    [0, 0.5, 1].forEach((q, j) => { s += pen(pal, [[x + w * q, y + h + 6], [x + w * q, y + h + 18]], { c: softLine(pal), w: 2.5, seed: sd + 20 + j }); });
    return s;
  }
  P.BAR = { A: barA, B: barB, C: barC };

  // table: {x, y, colW[], rowH, rows (incl. header) } -> rules / bands only; text comes from the engine
  P.TABLE = {
    A(pal, T) { // ruled ledger: crayon header band + 4B horizontal rules only
      const W = T.colW.reduce((a, b) => a + b, 0);
      const cr = R.crayon(rrectPts(T.x + 6, T.y + 8, W - 12, T.rowH - 16, 6, 8), hueOf(pal, 'c2'), pal, { a: 0.26, op: 0.28, seed: 401, mis: 0, maxFlecks: 120 });
      let s = `<defs>${cr.def}</defs>${cr.body}`;
      for (let r = 1; r < T.rows; r++) s += pen(pal, [[T.x + 10, T.y + r * T.rowH], [T.x + W - 10, T.y + r * T.rowH]], { c: softLine(pal), w: r === 1 ? 3.5 : 2.4, seed: 410 + r });
      return s;
    },
    B(pal, T) { // soft grid: 4B rules both ways + crayon zebra + marker underline on header
      const W = T.colW.reduce((a, b) => a + b, 0), H = T.rows * T.rowH;
      let s = '';
      for (let r = 2; r < T.rows; r += 2) { const cr = R.crayon(rrectPts(T.x + 4, T.y + r * T.rowH + 4, W - 8, T.rowH - 8, 4, 8), pal.mute, pal, { a: 0.12, op: 0.14, seed: 420 + r, mis: 0, maxFlecks: 40 }); s += `<defs>${cr.def}</defs>${cr.body}`; }
      for (let r = 1; r < T.rows; r++) s += pen(pal, [[T.x, T.y + r * T.rowH], [T.x + W, T.y + r * T.rowH]], { c: softLine(pal), w: 2.4, seed: 430 + r });
      let cx = T.x; for (let c = 0; c < T.colW.length - 1; c++) { cx += T.colW[c]; s += pen(pal, [[cx, T.y + 6], [cx, T.y + H - 6]], { c: softLine(pal), w: 2.4, seed: 440 + c }); }
      return s;
    },
    C(pal, T) { // tab rows: per-row category accent bar + heavier header rule
      const W = T.colW.reduce((a, b) => a + b, 0);
      let s = pen(pal, [[T.x + 6, T.y + T.rowH - 4], [T.x + W - 6, T.y + T.rowH - 4]], { c: lineCol(pal), w: 4, seed: 450 });
      for (let r = 1; r < T.rows; r++) {
        const t = T.rowTok ? T.rowTok[r] : 'c2', bar = rrectPts(T.x + 8, T.y + r * T.rowH + 14, 12, T.rowH - 28, 3, 5);
        const cr = R.crayon(bar, hueOf(pal, t), pal, { a: 0.85, op: 0.5, seed: 460 + r, mis: 0, maxFlecks: 16 });
        s += `<defs>${cr.def}</defs>${cr.body}`;
        if (r < T.rows - 1) s += pen(pal, [[T.x + 34, T.y + (r + 1) * T.rowH], [T.x + W - 12, T.y + (r + 1) * T.rowH]], { c: softLine(pal), w: 2, seed: 470 + r });
      }
      return s;
    },
  };

  // V4 Print-register primitives preview: 4B outline + crayon fill (S.ring / S.arc deliberately absent)
  function crayonShape(pal, pts, t, sd) {
    const cr = R.crayon(pts, hueOf(pal, t), pal, { seed: sd, maxFlecks: 260 });
    return `<defs>${cr.def}</defs>${cr.body}${pen(pal, pts, { closed: true, w: 3.5, seed: sd + 1, exact: false })}`;
  }
  P.primitives = function (pal, L) {
    let s = '';
    s += crayonShape(pal, rrectPts(L.rect.x, L.rect.y, L.rect.w, L.rect.h, 10, 8), 'c1', 501);
    s += crayonShape(pal, L.poly, 'c2', 511);
    s += crayonShape(pal, circlePts(L.circle.cx, L.circle.cy, L.circle.r, 6), 'c3', 521);
    const W = L.wedge, wp = [[W.cx, W.cy]];
    for (let a = W.a0; a <= W.a1 + 0.01; a += 4) wp.push([W.cx + W.r * Math.cos(a * Math.PI / 180), W.cy + W.r * Math.sin(a * Math.PI / 180)]);
    s += crayonShape(pal, wp, 'c4', 531);
    // brace: same bezier skeleton as S.brace, drawn with the 4B pencil
    const B = L.brace, xa = B.x1, xb = B.x2, y = B.y, d = 34, q = Math.min(d * 1.1, (xb - xa) * 0.22), hh = d / 2, xm = (xa + xb) / 2, pts = [];
    const bez = (p0, p1, p2, p3, n) => { for (let i = pts.length ? 1 : 0; i <= n; i++) { const u = i / n, v = 1 - u; pts.push([v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]]); } };
    bez([xa, y], [xa, y + hh], [xa + q * 0.4, y + hh], [xa + q, y + hh], 8); bez([xa + q, y + hh], [xm - q * 0.6, y + hh], [xm - q * 0.2, y + hh], [xm, y + d], 10);
    bez([xm, y + d], [xm + q * 0.2, y + hh], [xm + q * 0.6, y + hh], [xb - q, y + hh], 10); bez([xb - q, y + hh], [xb - q * 0.4, y + hh], [xb, y + hh], [xb, y], 8);
    s += pen(pal, pts, { w: 3.5, seed: 541, exact: false, overshoot: 2 });
    return s;
  };

  // connectors for the tree demo
  P.link = (pal, a, b) => pen(pal, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 6], b], { c: softLine(pal), w: 3, seed: seedOf(a[0], b[0], 6), exact: false, overshoot: 2 });

  // ======================================================================================
  // 1 (round 2). TEXT GLOW + PALETTE UNDERGLOW: glyph-level focus in the hero-number language
  // ======================================================================================
  // Every glow is duotone from the palette: the item's hue inside, its partner hue outside.
  const PARTNER = { c1: 'c2', c2: 'c1', c3: 'c4', c4: 'c3', cat1: 'cat2', cat2: 'cat1', cat3: 'cat4', cat4: 'cat3' };
  const SVGNS = 'http://www.w3.org/2000/svg';
  function rgba(hex, a) { const [r, g, b] = hex2rgb(hex); return `rgba(${r},${g},${b},${a.toFixed(3)})`; }
  // underglow: two radial pools below the item's centre (hue core, wider partner skirt). Gradient fills, no filter.
  function pool(pal, t, box, defs, o) {
    o = o || {};
    const h = hueOf(pal, t), p = hueOf(pal, PARTNER[t] || 'c4'), a0 = (pal.dark ? 0.52 : 0.36) * (o.k || 1);
    const i1 = 'w1a-ug' + (++uid), i2 = 'w1a-ug' + (++uid);
    defs.push(`<radialGradient id="${i1}"><stop offset="0" stop-color="${h}" stop-opacity="${a0}"/><stop offset="0.55" stop-color="${h}" stop-opacity="${(a0 * 0.45).toFixed(3)}"/><stop offset="1" stop-color="${h}" stop-opacity="0"/></radialGradient>`
      + `<radialGradient id="${i2}"><stop offset="0" stop-color="${p}" stop-opacity="${(a0 * 0.6).toFixed(3)}"/><stop offset="1" stop-color="${p}" stop-opacity="0"/></radialGradient>`);
    const cx = box.x + box.w / 2, cy = box.y + box.h * (o.cyK != null ? o.cyK : 0.78);
    const rx = box.w / 2 + (o.px != null ? o.px : 36), ry = box.h * (o.ryK != null ? o.ryK : 0.42) + (o.py != null ? o.py : 14);
    return `<ellipse cx="${f(cx)}" cy="${f(cy + ry * 0.35)}" rx="${f(rx * 1.22)}" ry="${f(ry * 1.1)}" fill="url(#${i2})"/><ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#${i1})"/>`;
  }
  function textClone(node, attrs, dx, dy) {
    const c = node.cloneNode(true);
    ['data-ink-text', 'data-kind', 'data-size', 'opacity'].forEach((k) => c.removeAttribute(k));
    c.style.filter = '';
    Object.keys(attrs).forEach((k) => c.setAttribute(k, attrs[k]));
    if (!dx && !dy) return c;
    const g = document.createElementNS(SVGNS, 'g'); g.setAttribute('transform', `translate(${f(dx)},${f(dy)})`); g.appendChild(c); return g;
  }
  const blobD = (pts) => pathD(pts, true);
  const ringShadows = (r, col, n) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; o.push(`${f(r * Math.cos(a))}px ${f(r * Math.sin(a))}px 0 ${col}`); } return o; };

  // A: HERO ECHO + UNDERGLOW: the hero number's offset tint copy (0.08 em down-right, hue mixed 50 % to paper)
  // on every focused item, sitting in a duotone underglow pool. No blur, no dots.
  function glowA(pal, t, tg, defs) {
    const hex = tok(pal, t), tint = mix(hueOf(pal, t), pal.paper, 0.5), nodes = [];
    let svg = '';
    if (tg.type === 'rim') {
      const b = tg.box;
      svg += pool(pal, t, { x: b.x, y: b.y + b.h - 40, w: b.w, h: 80 }, defs, { cyK: 0.75, px: 20, ryK: 0.5, py: 6, k: 1.1 });
      svg += `<path d="M${f(b.x + 30)} ${f(b.y + b.h + 22)}H${f(b.x + b.w - 30)}" stroke="${hueOf(pal, t)}" stroke-width="5" stroke-linecap="round" stroke-opacity="0.9"/>`;
      return { svg, nodes };
    }
    svg += pool(pal, t, tg.box, defs);
    if (tg.type === 'text' && tg.node) { const o = Math.max(4, parseFloat(tg.node.style.fontSize) * 0.08); nodes.push(textClone(tg.node, { fill: tint }, o, o)); }
    if (tg.type === 'math' && tg.node) {
      const o = 5; tg.node.style.textShadow = `${o}px ${o}px 0 ${tint}`;
      tg.node.querySelectorAll('.frac-line').forEach((s) => { s.style.boxShadow = `${o}px ${o}px 0 ${tint}`; });
    }
    if (tg.type === 'cell') svg += `<path d="${blobD(shift(tg.pts, 8, 8))}" fill="${tint}" fill-opacity="0.95"/>`;
    return { svg, nodes };
  }
  // B: DUOTONE INK GLOW: crisp layered halo, no blur: a wide partner-hue band outside a narrower item-hue band,
  // drawn as fat round-joined strokes of the glyph / outline itself (SVG text clones, KaTeX text-shadow rings).
  function glowB(pal, t, tg, defs) {
    const h = hueOf(pal, t), p = hueOf(pal, PARTNER[t] || 'c4'), nodes = [];
    const ao = pal.dark ? 0.30 : 0.22, ai = pal.dark ? 0.62 : 0.46;
    let svg = '';
    const strokes = (d, wo, wi) => `<path d="${d}" fill="none" stroke="${p}" stroke-opacity="${ao}" stroke-width="${wo}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${h}" stroke-opacity="${ai}" stroke-width="${wi}" stroke-linejoin="round"/>`;
    if (tg.type === 'rim') return { svg: strokes(pathD(rrectPts(tg.box.x, tg.box.y, tg.box.w, tg.box.h, 6, 8), true), 26, 11), nodes };
    if (tg.type === 'cell') svg += strokes(blobD(tg.pts), 30, 14);
    if (tg.type === 'text' && tg.node) {
      nodes.push(textClone(tg.node, { fill: 'none', stroke: p, 'stroke-opacity': ao, 'stroke-width': 20, 'stroke-linejoin': 'round' }));
      nodes.push(textClone(tg.node, { fill: 'none', stroke: h, 'stroke-opacity': ai, 'stroke-width': 9, 'stroke-linejoin': 'round' }));
    }
    if (tg.type === 'math' && tg.node) {
      tg.node.style.textShadow = ringShadows(3.5, rgba(h, ai), 12).concat(ringShadows(8, rgba(p, ao), 16)).join(',');
      tg.node.querySelectorAll('.frac-line').forEach((s) => { s.style.boxShadow = `0 0 0 3.5px ${rgba(h, ai)}, 0 0 0 8px ${rgba(p, ao)}`; });
    }
    return { svg, nodes };
  }
  // C: SOFT GLOW + UNDERGLOW: a true soft glow on the glyphs (two drop-shadows: tight hue, wide partner hue,
  // the engine's glowCss path extended to light palettes) over the same duotone underglow pool.
  function glowC(pal, t, tg, defs) {
    const h = hueOf(pal, t), p = hueOf(pal, PARTNER[t] || 'c4'), nodes = [];
    const a1 = pal.dark ? 0.85 : 0.6, a2 = pal.dark ? 0.5 : 0.38;
    const css = `drop-shadow(0 0 3px ${rgba(h, a1)}) drop-shadow(0 0 12px ${rgba(p, a2)})`;
    let svg = '';
    if (tg.type === 'rim') {
      const d = pathD(rrectPts(tg.box.x, tg.box.y, tg.box.w, tg.box.h, 6, 8), true);
      svg += `<path d="${d}" fill="none" stroke="${p}" stroke-opacity="${a2}" stroke-width="16" style="filter:blur(9px)"/><path d="${d}" fill="none" stroke="${h}" stroke-opacity="${a1}" stroke-width="5" style="filter:blur(3px)"/>`;
      return { svg, nodes };
    }
    svg += pool(pal, t, tg.box, defs, { k: 0.8 });
    if (tg.node) tg.node.style.filter = css;
    return { svg, nodes };
  }
  P.GLOW = { A: glowA, B: glowB, C: glowC };

  // ======================================================================================
  // 1 (round 3). IMPROVED C: one-hue glows (no muddy partner mix), lit glyphs, real underglow, spotlight
  // ======================================================================================
  // Colour rules: the glow is the item's OWN hue only. Night: the focused glyph itself turns "lit" (hue mixed
  // toward the cream ink), so it reads as light, not as a coloured smudge. Rose: glyphs stay ink; the hue glow is
  // stronger and tighter, because a wide pale glow vanishes on cream paper.
  const lit = (pal, t) => mix(hueOf(pal, t), pal.ink, 0.5);
  // Filter-free glow: a "ladder" of widening, fading copies of the glyph / outline (round joins). Layers stack
  // into a soft falloff that follows the shape exactly, with no blur, so nothing can leak past the last rung.
  // rungs: [[strokeWidth, opacity, dy]]
  const LADDER = {
    neon: { D: [[3, 0.55, 0], [7, 0.30, 0], [12, 0.18, 0], [19, 0.11, 0], [28, 0.07, 0], [38, 0.045, 0]], L: [[3, 0.45, 0], [7, 0.24, 0], [12, 0.14, 0], [19, 0.09, 0], [28, 0.055, 0], [38, 0.035, 0]] },
    under: { D: [[3, 0.6, 0], [7, 0.28, 3], [12, 0.18, 7], [19, 0.12, 11], [28, 0.08, 16], [38, 0.05, 21]], L: [[3, 0.5, 0], [7, 0.24, 3], [12, 0.15, 7], [19, 0.1, 11], [28, 0.065, 16], [38, 0.04, 21]] },
    halo: { D: [[3, 0.6, 0], [8, 0.26, 0], [14, 0.12, 0]], L: [[3, 0.5, 0], [8, 0.22, 0], [14, 0.1, 0]] },
  };
  const rungsOf = (pal, kind) => LADDER[kind][pal.dark ? 'D' : 'L'];
  function ladderText(node, col, rungs) {
    return rungs.slice().reverse().map(([w, a, dy]) => textClone(node, { fill: col, 'fill-opacity': a, stroke: col, 'stroke-opacity': a, 'stroke-width': w, 'stroke-linejoin': 'round' }, 0, dy));
  }
  const ladderPath = (d, col, rungs, fillIt) => rungs.slice().reverse().map(([w, a, dy]) =>
    `<path d="${d}"${dy ? ` transform="translate(0,${dy})"` : ''} fill="${fillIt ? col : 'none'}" fill-opacity="${fillIt ? a : 0}" stroke="${col}" stroke-opacity="${a}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  // KaTeX is HTML: the same ladder as text-shadows (per glyph, cheap) + box-shadows on fraction rules
  function ladderMath(node, col, rungs, k) {
    // per-glyph shadows are thinner than a stroked clone, so they get a gain (k): more on cream paper
    node.style.textShadow = rungs.map(([w, a, dy]) => `0 ${dy}px ${f(w * 0.5)}px ${rgba(col, Math.min(1, a * k))}`).join(',');
    node.querySelectorAll('.frac-line').forEach((sp) => { sp.style.boxShadow = rungs.map(([w, a, dy]) => `0 ${dy}px ${f(w * 0.5)}px ${rgba(col, Math.min(1, a * k))}`).join(','); });
  }
  function glowLadder(pal, t, tg, kind) {
    const h = hueOf(pal, t), rungs = rungsOf(pal, kind), nodes = [];
    let svg = '';
    if (tg.type === 'rim') {
      const b = tg.box;
      if (kind === 'under') {
        const d = `M${f(b.x + 24)} ${f(b.y + b.h + 4)}H${f(b.x + b.w - 24)}`;
        return { svg: `<path d="${pathD(rrectPts(b.x, b.y, b.w, b.h, 6, 8), true)}" fill="none" stroke="${h}" stroke-opacity="0.8" stroke-width="3"/>` + ladderPath(d, h, rungs.map(([w, a, dy]) => [w * 1.2, a * 1.3, dy + 6]), false), nodes };
      }
      return { svg: ladderPath(pathD(rrectPts(b.x, b.y, b.w, b.h, 6, 8), true), h, rungs, false) + `<path d="${pathD(rrectPts(b.x, b.y, b.w, b.h, 6, 8), true)}" fill="none" stroke="${pal.dark ? lit(pal, t) : h}" stroke-opacity="0.95" stroke-width="3"/>`, nodes };
    }
    if (tg.type === 'cell') svg += ladderPath(pathD(tg.pts, true), h, rungs, true);
    if (tg.type === 'text' && tg.node) { nodes.push(...ladderText(tg.node, h, rungs)); if (pal.dark) tg.node.setAttribute('fill', lit(pal, t)); }
    if (tg.type === 'math' && tg.node) { ladderMath(tg.node, h, rungs, pal.dark ? 1.6 : 2.6); if (pal.dark) tg.node.style.color = lit(pal, t); }
    return { svg, nodes };
  }
  // C1 NEON LIT: lit glyph (night) + 6-rung same-hue ladder all round, like a neon tube on paper
  const glowC1 = (pal, t, tg) => glowLadder(pal, t, tg, 'neon');
  // C2 UNDERGLOW BACKLIGHT: crisp first rung, outer rungs slide down so light pools under the glyphs
  const glowC2 = (pal, t, tg) => glowLadder(pal, t, tg, 'under');
  // C3 SPOTLIGHT + HALO: a paper-light spotlight (night: paper2 lifted toward the cream ink; rose: CREAM) lifts the
  // item off the dimmed field, then a short 3-rung hue halo. Light, not colour, does most of the work.
  function glowC3(pal, t, tg, defs) {
    const D = pal.dark, id = 'w1a-sp' + (++uid), spot = D ? mix(pal.paper2, pal.ink, 0.16) : CREAM, b = tg.box;
    defs.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${spot}" stop-opacity="${D ? 0.85 : 0.95}"/><stop offset="0.6" stop-color="${spot}" stop-opacity="${D ? 0.4 : 0.6}"/><stop offset="1" stop-color="${spot}" stop-opacity="0"/></radialGradient>`);
    const r = glowLadder(pal, t, tg, 'halo');
    const spotSvg = tg.type === 'rim'
      ? `<rect x="${f(b.x + 8)}" y="${f(b.y + 8)}" width="${f(b.w - 16)}" height="${f(b.h - 16)}" fill="url(#${id})"/>`
      : `<ellipse cx="${f(b.x + b.w / 2)}" cy="${f(b.y + b.h / 2)}" rx="${f(b.w / 2 + Math.max(40, b.w * 0.35))}" ry="${f(b.h / 2 + Math.max(30, b.h * 0.45))}" fill="url(#${id})"/>`;
    return { svg: spotSvg + r.svg, nodes: r.nodes };
  }
  P.GLOW2 = { C1: glowC1, C2: glowC2, C3: glowC3 };

  // hero number background -> engine tone3 (dots + their own 24 % base tint) at full strength, replacing the
  // dots3-at-0.22/0.29 layer and the separate 8-10 % flat hue layer (tone3 carries its own base)
  P.heroTone3 = function (el) {
    const fg = P.fgOf(el); let n = 0;
    fg.querySelectorAll('path[fill*="-dots3)"]').forEach((p) => {
      const flat = p.parentNode && p.parentNode.previousElementSibling && p.parentNode.previousElementSibling.querySelector('path');
      p.setAttribute('fill', p.getAttribute('fill').replace('-dots3)', '-tone3)'));
      p.removeAttribute('fill-opacity');
      if (flat && /^#/.test(flat.getAttribute('fill') || '') && parseFloat(flat.getAttribute('fill-opacity') || '1') < 0.15) flat.setAttribute('fill-opacity', '0');
      n++;
    });
    return n;
  };

  P.fgOf = function (el) {
    const panes = Array.from(el.querySelectorAll('.ink-layer-pane')).filter((pn) => pn.style.display !== 'none');
    return (panes.map((pn) => pn.querySelector('svg.ink-layer-fg')).find((sv) => sv && sv.querySelector('[data-riso-item]'))) || (panes[0] && panes[0].querySelector('svg.ink-layer-fg'));
  };
  P.mathNode = function (el, needle) { return Array.from(el.querySelectorAll('.ink-math-item')).find((n) => n.textContent.includes(needle)) || null; };

  // ---------- injection: after the last S.plotBox ground (above stock, below engine shapes / text / KaTeX) ----------
  P.inject = function (el, markup, defsArr, extraNodes) {
    // the stage has an under-pane (display:none) and an over-pane; draw into the visible one
    const fg = P.fgOf(el);
    if (!fg) return 0;
    const grounds = fg.querySelectorAll('[data-riso-item="plotBox"]');
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('data-proto', 'w1a');
    g.innerHTML = (defsArr && defsArr.length ? `<defs>${defsArr.join('')}</defs>` : '') + markup;
    (extraNodes || []).forEach((n) => g.appendChild(n));
    if (grounds.length) { const last = grounds[grounds.length - 1]; last.parentNode.insertBefore(g, last.nextSibling); }
    else { const t = fg.querySelector('[data-ink-text]'); (t ? t.parentNode : fg).insertBefore(g, t || null); }
    return 1;
  };
  // stage-space box of a KaTeX item, found by a substring of its text
  P.mathBox = function (el, needle) {
    const host = el.getBoundingClientRect(), k = host.width / 1920;
    for (const n of el.querySelectorAll('.ink-math-item')) {
      if (!n.textContent.includes(needle)) continue;
      // union of every rendered glyph box (a display fraction overflows the item's own line box)
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const c of n.querySelectorAll('.katex-html *')) {
        if (c.children.length) continue;
        const r = c.getBoundingClientRect();
        if (r.width < 0.5 || r.height < 0.5 || !c.textContent.trim()) continue;
        x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
      }
      for (const c of n.querySelectorAll('.frac-line')) { const r = c.getBoundingClientRect(); x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); }
      if (x1 < x0) { const r = n.getBoundingClientRect(); x0 = r.left; y0 = r.top; x1 = r.right; y1 = r.bottom; }
      return { x: (x0 - host.left) / k, y: (y0 - host.top) / k, w: (x1 - x0) / k, h: (y1 - y0) / k };
    }
    return null;
  };
  P.util = { rrectPts, circlePts, pathD, mix, hueOf };
})(window);
