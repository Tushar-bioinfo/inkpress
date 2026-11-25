// W5-P2C Stage 1 prototype layer (NOT engine code). Six tag-pill bodies (CURRENT + Tag A..E) swapped per tile IN
// MEMORY over the live engine: Ink.riso.tagBody is replaced by a dispatcher that consults the active variant. The
// live-tag rim is the LOCKED W5-P1 pick (Rose Option B 3 px spot keyline 4.5 px out / Night Option A 2 px litInk
// hairline + tight rim ladder), copied from ../w5-glow-crayon/proto.js and applied to EVERY column, so the only thing
// that differs between columns is the pill body. Night uses the Cyan-primary P1 palette (mutated in memory).
// No CSS filter, no SVG filter element, no unseeded randomness (all grain uses Ink.riso.rng).
(function (global) {
  'use strict';
  const R = Ink.riso;
  const P = (global.W5T = {});
  const ORIG = { glowRungs: R.glowRungs, glowLadder: R.glowLadder, tagBody: R.tagBody };
  const mix = R.mixHex, f = R.f, CREAM = R.CREAM;
  const NS = 'http://www.w3.org/2000/svg';
  let GLOW = null, GLOW_PAL = null, TAG = 'cur', inPost = false;
  P.errors = [];

  // ------------------------------------------------------------------ Night P1 (Cyan-primary) palette, in memory
  P.applyNightP1 = function () {
    const n = Ink.palette('night');
    Object.assign(n, { c1: '#FF5C9A', c2: '#FFD23F', c3: '#3EE8DC', c4: '#A58BFF', cat1: '#3EE8DC', cat2: '#FF5C9A', cat3: '#FFD23F', cat4: '#A58BFF' });
    return n;
  };

  // ------------------------------------------------------------------ dispatchers (in memory only)
  R.glowRungs = (pal) => (GLOW && GLOW.rungs ? GLOW.rungs(pal) : ORIG.glowRungs(pal));
  R.glowLadder = (shape, hex, pal, o) => (GLOW && GLOW.ladder ? GLOW.ladder(typeof shape === 'string' ? { d: shape } : shape, hex, pal, o || {}) : ORIG.glowLadder(shape, hex, pal, o));
  R.tagBody = (box, hex, pal, o) => (TAG !== 'cur' && TAGV[TAG] ? TAGV[TAG].body(box, hex, pal, o || {}) : ORIG.tagBody(box, hex, pal, o));
  P.activate = (V, pal) => { TAG = V.tag; GLOW = pal && pal.dark ? NIGHT_A : ROSE_B; GLOW_PAL = pal; };

  const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true,
    get: desc.get,
    set(v) {
      desc.set.call(this, v);
      if (inPost || !GLOW || typeof v !== 'string' || v.indexOf('data-ink-glow') < 0 && v.indexOf('data-riso="glow"') < 0) return;
      const G = GLOW, pal = GLOW_PAL, el = this;
      if (G.post) { inPost = true; try { G.post(el, pal); } catch (e) { P.errors.push('post ' + G.id + ': ' + (e.message || e)); } finally { inPost = false; } }
      if (G.postMath) queueMicrotask(() => { try { const tile = el.closest('.vp'); if (tile) G.postMath(tile, pal); } catch (e) { P.errors.push('postMath ' + G.id + ': ' + (e.message || e)); } });
    },
  });
  const setHTML = (el, html) => { const was = inPost; inPost = true; try { desc.set.call(el, html); } finally { inPost = was; } };
  const svgG = (html, attrs) => { const g = document.createElementNS(NS, 'g'); Object.entries(attrs || {}).forEach(([k, v]) => g.setAttribute(k, v)); setHTML(g, html); return g; };

  // ------------------------------------------------------------------ locked glow helpers (copied from W5-P1)
  function ladderBody(d, hex, rungs, k, base, fill) {
    let body = '';
    for (let i = rungs.length - 1; i >= 0; i--) {
      const op = Math.min(1, rungs[i][1] * k).toFixed(3);
      body += '<path d="' + d + '" fill="' + (fill ? hex + '" fill-opacity="' + op : 'none') + '" stroke="' + hex + '" stroke-opacity="' + op
        + '" stroke-width="' + f(rungs[i][0] + (base || 0)) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    return body;
  }
  function glowGroup(sh, hex, k, body) {
    const closed = /z\s*$/i.test(sh.d) ? 1 : 0;
    return { def: '', body: '<g data-riso="glow" data-w5hex="' + hex + '" data-w5k="' + (+k).toFixed(3) + '" data-w5closed="' + closed + '" data-w5fill="' + (sh.fill ? 1 : 0)
      + '"' + (sh.transform ? ' transform="' + sh.transform + '"' : '') + '><path data-w5ref="1" d="' + sh.d + '" fill="none" stroke="none"/>' + body + '</g>' };
  }
  const rungLadder = (rungsOf) => (sh, hex, pal, o) => {
    const k = o.k == null ? 1 : o.k;
    return glowGroup(sh, hex, k, ladderBody(sh.d, hex, o.rungs || rungsOf(pal), k, sh.w || 0, sh.fill));
  };
  const rr = (b, grow, r) => R.rrectD(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow, Math.max(0, Math.min(r + grow, (b.h + 2 * grow) / 2, (b.w + 2 * grow) / 2)));
  const rgba = (hex, a) => { const c = R.hex2rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; };
  const rgbToHex = (s) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(s || ''); return m ? { hex: '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join(''), a: m[4] != null ? +m[4] : 1 } : null; };
  const litOf = (pal, hex) => mix(hex, pal.ink, 0.5);

  // The drawn pill box of a tag item (Tag C extends its pill left for the accent dot, so the rim follows the pill).
  function pillBoxOf(item) {
    if (!item) return null;
    let el = item.querySelector('[data-w5pill]');
    if (!el) {
      const u = item.querySelector('use');
      const id = u && (u.getAttribute('href') || u.getAttribute('xlink:href'));
      const svg = item.ownerSVGElement || item.closest('svg');
      const def = id && svg ? svg.querySelector(id) : null;
      el = def ? def.querySelector('[data-w5pill]') : null;
    }
    if (!el) return null;
    const q = el.getAttribute('data-w5pill').split(',').map(Number);
    const sh = (el.getAttribute('data-w5shape') || '').split(':');
    return { x: q[0], y: q[1], w: q[2], h: q[3], shape: sh[0] || null, ch: +sh[1] || 0 };
  }
  // Outline of a container grown by `grow`: the stadium rrect, or a chamfered hex for Tag N (shape-aware live rim).
  const hexPts = (x, y, w, h, ch) => [[x + ch, y], [x + w - ch, y], [x + w, y + h / 2], [x + w - ch, y + h], [x + ch, y + h], [x, y + h / 2]];
  const rrT = (b, grow, r) => (b.shape === 'hex'
    ? R.pathD(hexPts(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow, b.ch + grow * 0.41), true)
    : rr(b, grow, r));
  function eachContainer(root, fn) {
    root.querySelectorAll('[data-ink-glow="rim"], [data-ink-glow="tag"], [data-ink-glow="glow"], [data-ink-glow="mark"]').forEach((g) => {
      const lg = g.querySelector('g[data-w5hex]');
      if (!lg) return;
      let kind = g.getAttribute('data-ink-glow');
      if (kind === 'glow' || kind === 'mark') { if (lg.getAttribute('data-w5closed') !== '1' || lg.getAttribute('data-w5fill') !== '0') return; kind = 'box'; }
      const ref = lg.querySelector('path[data-w5ref]');
      const b = ref.getBBox();
      if (!(b.width > 2 && b.height > 2)) return;
      let box = { x: b.x, y: b.y, w: b.width, h: b.height };
      if (kind === 'tag') { const pb = pillBoxOf(g.nextElementSibling); if (pb) box = pb; }
      const r = kind === 'tag' ? box.h / 2 : 6;
      fn(g, kind, box, r, lg.getAttribute('data-w5hex'), +lg.getAttribute('data-w5k'), lg.getAttribute('transform') || '');
    });
  }
  function place(g, kind, tr, behind, front) {
    const trA = tr ? { transform: tr } : {};
    setHTML(g, behind ? '<g' + (tr ? ' transform="' + tr + '"' : '') + '>' + behind + '</g>' : '');
    if (front) {
      const anchor = kind === 'tag' ? g.nextElementSibling : g;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(svgG(front, Object.assign({ 'data-w5': 'front' }, trA)), anchor.nextSibling);
    }
  }
  function mathGlowInfo(node) {
    const ts = node.style.textShadow;
    if (ts && ts !== 'none') { const c = rgbToHex(ts); if (c) { node.dataset.w5hex = c.hex; node.dataset.w5a = String(c.a); } return c; }
    if (ts === 'none' && node.dataset.w5hex) return { hex: node.dataset.w5hex, a: +node.dataset.w5a };
    node.style.backgroundColor = ''; node.style.borderRadius = ''; node.style.padding = '';
    return null;
  }
  const CUR_DARK = [[3, 0.55], [7, 0.30], [12, 0.18], [19, 0.11], [28, 0.07], [38, 0.045]];
  const NA = [[2, 0.50], [4.5, 0.30], [8, 0.17], [13, 0.095], [19, 0.05], [26, 0.025]];
  const NA_RIM = [[3, 0.50], [7, 0.26], [12, 0.12]];
  const B_TEXT = [[0.1, 0.5]];

  // LOCKED Rose Option B · Print-Native Spot Lift (verbatim from W5-P1).
  const ROSE_B = {
    id: 'rose-B', dim: 0.38,
    rungs: (pal) => (pal.dark ? CUR_DARK : B_TEXT),
    ladder(sh, hex, pal, o) {
      const k = o.k == null ? 1 : o.k, base = sh.w || 0, closed = /z\s*$/i.test(sh.d), gapC = R.stockBase(pal);
      let body = '';
      if (closed && sh.fill) {
        body = '<path d="' + sh.d + '" fill="none" stroke="' + hex + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="' + f(base + 11) + '" stroke-linejoin="round"/>'
          + '<path d="' + sh.d + '" fill="' + gapC + '" stroke="' + gapC + '" stroke-width="' + f(base + 5) + '" stroke-linejoin="round"/>';
      } else if (!closed) {
        body = '<path d="' + sh.d + '" fill="none" stroke="' + hex + '" stroke-opacity="' + (0.24 * k).toFixed(3) + '" stroke-width="' + f(base + 14) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      }
      return glowGroup(sh, hex, k, body);
    },
    post(root) {
      eachContainer(root, (g, kind, b, r, hex, k, tr) => {
        const key = '<path d="' + rrT(b, kind === 'tag' ? 4.5 : 6, r) + '" fill="none" stroke="' + hex + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="' + (kind === 'tag' ? 3 : 3.5) + '" stroke-linejoin="round"/>';
        place(g, kind, tr, kind === 'tag' ? '' : key, kind === 'tag' ? key : '');
      });
      root.querySelectorAll('g[data-riso="glow"][aria-hidden="true"]').forEach((g) => {
        const t = g.querySelector('text'); if (!t) return;
        const prev = g.previousElementSibling;
        if (prev && (prev.getAttribute('data-w5') === 'front' || prev.getAttribute('data-riso-item') === 'tag')) { setHTML(g, ''); return; }
        const hex = t.getAttribute('fill'), k = Math.min(1, (+t.getAttribute('fill-opacity') || 0.5) / 0.5);
        const bb = t.getBBox(); if (!(bb.width > 1)) return;
        const px = 12, py = 4, trn = t.getAttribute('transform');
        setHTML(g, '<rect x="' + f(bb.x - px) + '" y="' + f(bb.y - py) + '" width="' + f(bb.width + 2 * px) + '" height="' + f(bb.height + 2 * py) + '" rx="' + f(Math.min(14, (bb.height + 2 * py) / 2)) + '" fill="' + mix(CREAM, hex, 0.10) + '" fill-opacity="' + (0.95 * k).toFixed(3) + '"' + (trn ? ' transform="' + trn + '"' : '') + '/>');
      });
    },
    postMath(tile) {
      tile.querySelectorAll('.ink-math-item').forEach((node) => {
        const c = mathGlowInfo(node); if (!c) return;
        node.style.textShadow = 'none'; node.style.backgroundImage = 'none';
        node.style.backgroundColor = rgba(mix(CREAM, c.hex, 0.10), 0.95);
        node.style.borderRadius = '12px'; node.style.padding = '0.06em 0.30em';
      });
    },
  };
  // LOCKED Night Option A · Smooth Tight Neon + Crisp Rim (verbatim from W5-P1).
  const NIGHT_A = {
    id: 'night-A', dim: 0.45,
    rungs: (pal) => (pal.dark ? NA : B_TEXT),
    ladder: rungLadder(() => NA),
    post(root, pal) {
      eachContainer(root, (g, kind, b, r, hex, k, tr) => {
        const glow = ladderBody(rrT(b, 0, r), hex, NA_RIM, 0.45 * k, 0, false);
        const hair = '<path d="' + rrT(b, kind === 'tag' ? 0.5 : 0, r) + '" fill="none" stroke="' + litOf(pal, hex) + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="2" stroke-linejoin="round"/>';
        place(g, kind, tr, glow + (kind === 'tag' ? '' : hair), kind === 'tag' ? hair : '');
      });
    },
  };

  // ------------------------------------------------------------------ tag bodies
  let clipUid = 0;
  const geom = (box, o, extL) => {
    const px = o.padX == null ? 24 : o.padX, py = o.padY == null ? 10 : o.padY, L = extL || 0;
    const x = box.x - px - L, y = box.y - py, w = box.w + 2 * px + L, hh = box.h + 2 * py;
    const r = Math.min(o.r == null ? hh / 2 : o.r, hh / 2, w / 2);
    const seed = o.seed || (R.hashStr([f(x), f(y), f(w), f(hh)].join('|')) % 9973) + 1;
    const pts = R.rrectPts(x, y, w, hh, r, 6);
    return { px, py, x, y, w, hh, r, seed, pts, d: R.pathD(pts, true) };
  };
  // Light plate shadow: the engine plateShadow at a 4 px offset, drawn at reduced opacity.
  function shadow(G, pal, o, off, op) {
    const s = G.pts.map((p) => [p[0] + off, p[1] + off]);
    const ps = R.plateShadow(G.d, R.pathD(s, true), { x0: G.x + off, y0: G.y + off, x1: G.x + G.w + off, y1: G.y + G.hh + off }, G.seed, pal, 3,
      { id: o.id ? o.id + '-sh' : 'w5tsh' + (++clipUid), maxGrain: 60 });
    return { def: ps.def, body: '<g opacity="' + op + '">' + ps.body + '</g>' };
  }
  // Hue wax zig-zag (+ optional hue-tinted tooth flecks), clipped to the pill; seeded Ink.riso.rng.
  function wax(G, col, o, w) {
    const Rn = R.rng(G.seed + 3), ang = -24 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = G.x + G.w / 2, cy = G.y + G.hh / 2, rad = Math.hypot(G.w, G.hh) / 2 + 10, gap = w.gap, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * Rn())) {
      const a0 = -rad - 8 + Rn() * 10, z = rad + 8 - Rn() * 10;
      run.push(X(dir > 0 ? a0 : z, v), X(dir > 0 ? z : a0, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { zig += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f(w.sw + Rn() * 1.2) + '" stroke-opacity="' + (w.op * (0.8 + 0.4 * Rn())).toFixed(3) + '"/>'; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) zig += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f(w.sw) + '" stroke-opacity="' + w.op.toFixed(3) + '"/>';
    let fl = '';
    for (let i = 0; i < (w.flecks || 0); i++) {
      const x = G.x + Rn() * G.w, y = G.y + Rn() * G.hh, L = 3 + Rn() * 6;
      fl += '<path d="M' + f(x) + ' ' + f(y) + 'l' + f(ca * L) + ' ' + f(sa * L) + '" stroke="' + w.fleckC + '" stroke-opacity="' + (w.fleckOp * (0.7 + 0.6 * Rn())).toFixed(3) + '" stroke-width="' + f(1 + Rn()) + '"/>';
    }
    const cid = (o.id ? o.id : 'w5t' + (++clipUid)) + '-cr';
    return { def: '<clipPath id="' + cid + '"><path d="' + G.d + '"/></clipPath>',
      body: '<g data-w5wax="' + w.op + '" clip-path="url(#' + cid + ')" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="' + col + '">' + zig + '</g>' + fl + '</g>' };
  }
  const edge4b = (G, pal, c, w, seed) => R.draw('sketch', 'soft', G.pts, { paper: pal.paper, c, w, closed: true, exact: true, seed });
  const hueEdge = (pal, hex) => (pal.dark ? R.chalk(pal, hex, 0.1) : hex);
  const wrap = (G, parts, fillC, extra) => {
    const def = parts.map((p) => p.def || '').join('');
    const shp = extra && extra.shape ? ' data-w5shape="' + extra.shape + '"' : '';
    return { def, body: '<g data-riso="tag" data-w5pill="' + [f(G.x), f(G.y), f(G.w), f(G.hh)].join(',') + '"' + shp + '>' + parts.map((p) => p.body || '').join('') + '</g>', box: { x: G.x, y: G.y, w: G.w, h: G.hh }, fill: fillC, extra };
  };


  // ---- sketch helpers (round 2): strokes are seeded (Ink.riso.rng) and confined by a clipPath / mask that never
  // reaches the text box (every band is narrower than the 10 px default padY; the pill ends keep the 24 px padX).
  function strokesOver(b, seed, w) {
    const Rn = R.rng(seed), ang = (w.ang == null ? -24 : w.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rad = Math.hypot(b.w, b.h) / 2 + 10, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    let s = '';
    if (w.mode === 'hatch') {
      for (let v = -rad; v < rad; v += w.gap * (0.85 + 0.3 * Rn())) {
        const p0 = X(-rad + Rn() * 8, v), p1 = X(rad - Rn() * 8, v + (Rn() - 0.5) * 1.4);
        s += '<path d="M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]) + '" stroke-width="' + f(w.sw * (0.8 + 0.4 * Rn())) + '" stroke-opacity="' + (w.op * (0.75 + 0.5 * Rn())).toFixed(3) + '"/>';
      }
      return s;
    }
    let run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += w.gap * (0.75 + 0.5 * Rn())) {
      const a0 = -rad - 8 + Rn() * 10, z = rad + 8 - Rn() * 10;
      run.push(X(dir > 0 ? a0 : z, v), X(dir > 0 ? z : a0, v + w.gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { s += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f(w.sw + Rn() * 1.2) + '" stroke-opacity="' + (w.op * (0.8 + 0.4 * Rn())).toFixed(3) + '"/>'; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) s += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f(w.sw) + '" stroke-opacity="' + w.op.toFixed(3) + '"/>';
    return s;
  }
  let kUid = 0;
  const nid = (o, sfx) => (o.id || 'w5k' + (++kUid)) + sfx;
  const insetD = (G, k) => R.rrectD(G.x + k, G.y + k, G.w - 2 * k, G.hh - 2 * k, Math.max(0, Math.min(G.r - k, (G.hh - 2 * k) / 2)));
  const shiftD = (G, dx, dy) => R.pathD(G.pts.map((p) => [p[0] + dx, p[1] + dy]), true);
  const bigBox = (G, pad) => ({ x: G.x - pad, y: G.y - pad, w: G.w + 2 * pad, h: G.hh + 2 * pad });
  // strokes in an even-odd ring between outer d and inner d
  function inRing(id, outerD, innerD, col, b, seed, w) {
    return { def: '<clipPath id="' + id + '"><path d="' + outerD + innerD + '" clip-rule="evenodd"/></clipPath>',
      body: '<g data-w5edge="ring" clip-path="url(#' + id + ')" fill="none" stroke="' + col + '" stroke-linecap="round" stroke-linejoin="round">' + strokesOver(b, seed, w) + '</g>' };
  }
  // content shown where white shape is and black shape is not (mask, not a filter)
  function inMask(id, whiteD, blackD, b, inner) {
    return { def: '<mask id="' + id + '" maskUnits="userSpaceOnUse" x="' + f(b.x) + '" y="' + f(b.y) + '" width="' + f(b.w) + '" height="' + f(b.h) + '"><path d="' + whiteD + '" fill="#fff"/><path d="' + blackD + '" fill="#000" stroke="#000" stroke-width="2"/></mask>',
      body: '<g data-w5edge="mask" mask="url(#' + id + ')">' + inner + '</g>' };
  }
  const paleFill = (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.80) : mix(hex, CREAM, 0.84));
  const shadeC = (pal, hex) => (pal.dark ? R.chalk(pal, hex, 0.1) : hex);


  // ---- committee round (K..O) helpers
  // Seeded, smoothed normal jitter of a closed outline (torn paper edge); amp px, outward positive.
  function tornPts(pts, seed, amp) {
    const Rn = R.rng(seed), n = pts.length;
    let v = pts.map(() => Rn() * 2 - 1);
    for (let k = 0; k < 2; k++) v = v.map((_, i) => (v[(i - 1 + n) % n] + 2 * v[i] + v[(i + 1) % n]) / 4);
    const m = Math.max(...v.map(Math.abs)) || 1;
    const cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n;
    return pts.map((p, i) => {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = -(b[0] - a[0]);
      const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) { nx = -nx; ny = -ny; }
      const d = (v[i] / m) * amp;
      return [p[0] + nx * d, p[1] + ny * d];
    });
  }
  const growPts = (G, g) => R.rrectPts(G.x - g, G.y - g, G.w + 2 * g, G.hh + 2 * g, Math.min(G.r + g, (G.hh + 2 * g) / 2), 6);

  // fill(pal, hex): the colour the text sits on; strokeBehind(pal, hex): [strokeHex, opacity] of the strongest hue pass under the text.
  const TAGV = {
    cur: {
      name: 'CURRENT · Soft Pastel (live engine)',
      fill: (pal, hex) => (pal.dark ? mix(R.chalk(pal, hex), pal.paper, 0.62) : mix(hex, pal.paper, 0.66)),
      under: (pal, hex) => [pal.dark ? R.chalk(pal, hex) : hex, pal.dark ? 0.25 : 0.20],
      params: (dk) => (dk ? 'fill mix(chalk(hue), paper, .62) · crayon op .20×1.25 + ≤60 DEEP/paper flecks · 3 px 4B chalk(hue,.1) edge · 6 px plate' : 'fill mix(hue, paper, .66) · crayon op .20 + ≤60 ink/paper flecks · 3 px 4B mix(hue, ink, .35) edge · 6 px plate'),
    },
    A: {
      name: 'TAG A · Whisper Pastel Tint',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.80) : mix(hex, CREAM, 0.84)),
      under: (pal, hex) => [hex, 0.06],
      params: (dk) => (dk ? 'fill mix(hue, paper2, .80) · hue tooth op .06 gap 6.5 · 20 hue flecks · 2.2 px 4B chalk(hue,.1) rim · 4 px plate ×.6' : 'fill mix(hue, CREAM, .84) · hue tooth op .06 gap 6.5 · 20 hue flecks · 2.2 px 4B hue rim · 4 px plate ×.6'),
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const sh = shadow(G, pal, o, 4, 0.6);
        const wx = wax(G, hex, o, { gap: 6.5, op: 0.06, sw: 2.6, flecks: 20, fleckC: pal.dark ? mix(hex, pal.ink, 0.3) : mix(hex, pal.paper, 0.3), fleckOp: 0.10 });
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.2, G.seed + 5);
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, wx, { body: e }], fillC);
      },
    },
    B: {
      name: 'TAG B · Soft Chalk Wash',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.84) : mix(hex, CREAM, 0.86)),
      under: (pal, hex) => [mix(hex, pal.paper, 0.45), 0.12],
      params: (dk) => (dk ? 'fill mix(hue, paper2, .84) · −24° shading mix(hue, paper, .45) op .12 · 0 flecks · 2.0 px 4B mix(hue, mute, .35) · no plate' : 'fill mix(hue, CREAM, .86) · −24° shading mix(hue, paper, .45) op .12 · 0 flecks · 2.0 px 4B mix(hue, mute, .35) · no plate'),
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const wx = wax(G, mix(hex, pal.paper, 0.45), o, { gap: 5.5, op: 0.12, sw: 3.2, flecks: 0 });
        const e = o.edge === false ? '' : edge4b(G, pal, mix(hex, pal.mute, 0.35), 2.0, G.seed + 5);
        return wrap(G, [{ body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, wx, { body: e }], fillC);
      },
    },
    C: {
      name: 'TAG C · Editorial Chip + Accent Dot',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.88) : mix(hex, CREAM, 0.91)),
      under: () => null,
      params: (dk) => (dk ? 'fill mix(hue, paper2, .88) · 0 strokes behind text · hue dot r 7 (14 px) · left pad 16 + 14 dot + 18 gap = 48 · 2.2 px 4B chalk(hue,.1) border · no plate' : 'fill mix(hue, CREAM, .91) · 0 strokes behind text · hue dot r 7 (14 px) · left pad 16 + 14 dot + 18 gap = 48 · 2.2 px 4B hue border · no plate'),
      body(box, hex, pal, o) {
        const px = o.padX == null ? 24 : o.padX, dotR = 7, m = 16, gapT = 18, need = m + 2 * dotR + gapT;
        const G = geom(box, o, Math.max(0, need - px)), fillC = this.fill(pal, hex);
        const dcx = box.x - gapT - dotR, dcy = G.y + G.hh / 2;
        const dot = '<circle cx="' + f(dcx) + '" cy="' + f(dcy) + '" r="' + dotR + '" fill="' + (pal.dark ? R.chalk(pal, hex, 0.06) : hex) + '"/>';
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.2, G.seed + 5);
        return wrap(G, [{ body: '<path d="' + G.d + '" fill="' + fillC + '"/>' + dot }, { body: e }], fillC);
      },
    },
    D: {
      name: 'TAG D · Clean Frosted Outline',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper, 0.82) : mix(hex, pal.paper, 0.83)),
      under: () => null,
      params: (dk) => (dk ? 'fill mix(hue, paper, .82) · 0 strokes behind text · 2.6 px 4B chalk(hue,.1) outline · 4 px plate ×.6' : 'fill mix(hue, paper, .83) · 0 strokes behind text · 2.6 px 4B hue outline · 4 px plate ×.6'),
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const sh = shadow(G, pal, o, 4, 0.6);
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.6, G.seed + 5);
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, { body: e }], fillC);
      },
    },
    E: {
      name: 'TAG E · Soft Ticket Stamp (double rim)',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.80) : mix(hex, CREAM, 0.82)),
      under: (pal, hex) => [hex, 0.05],
      params: (dk) => (dk ? 'fill mix(hue, paper2, .80) · 1.5 px inset litInk α .28 · grain op .05 · 2.2 px 4B chalk(hue,.1) edge · 4 px plate ×.6' : 'fill mix(hue, CREAM, .82) · 1.5 px inset CREAM α .28 · grain op .05 · 2.2 px 4B hue edge · 4 px plate ×.6'),
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const sh = shadow(G, pal, o, 4, 0.6);
        const wx = wax(G, hex, o, { gap: 6.5, op: 0.05, sw: 2.4, flecks: 0 });
        const ins = 3.5, hiC = pal.dark ? R.litInk(pal, hex) : CREAM;
        const hi = '<path d="' + R.rrectD(G.x + ins, G.y + ins, G.w - 2 * ins, G.hh - 2 * ins, Math.max(0, G.r - ins)) + '" fill="none" stroke="' + hiC + '" stroke-opacity="0.28" stroke-width="1.5"/>';
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.2, G.seed + 5);
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, wx, { body: hi + e }], fillC);
      },
    },
    F: {
      name: 'TAG F · Crayon Rim Band',
      fill: paleFill, under: () => null,
      params: () => 'fill = Tag A · hue crayon zig-zag op .75 gap 2.2 in an 11 px band straddling the edge (6 out, 5 in) · 1.8 px 4B mix(hue, ink, .2) line on top · 4 px plate ×.6 · text box clear',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex), c = shadeC(pal, hex);
        const sh = shadow(G, pal, o, 4, 0.6);
        const outer = R.rrectD(G.x - 6, G.y - 6, G.w + 12, G.hh + 12, Math.min(G.r + 6, (G.hh + 12) / 2));
        const band = inRing(nid(o, '-rb'), outer, insetD(G, 5), c, bigBox(G, 8), G.seed + 7, { mode: 'zig', gap: 2.2, op: 0.75, sw: 2.8 });
        const e = o.edge === false ? '' : edge4b(G, pal, pal.dark ? R.litInk(pal, hex) : mix(hex, pal.ink, 0.2), 1.8, G.seed + 5);
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, band, { body: e }], fillC);
      },
    },
    G: {
      name: 'TAG G · Inner Edge Pencil Shading',
      fill: paleFill, under: () => null,
      params: () => 'fill = Tag A · hue pencil hatch −35° op .60 in a 9 px inner ring + cross-hatch +30° op .50 in the outer 4.5 px (denser at the edge) · 2.2 px 4B hue edge · no plate · text box clear',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex), c = shadeC(pal, hex);
        const r1 = inRing(nid(o, '-g1'), G.d, insetD(G, 9), c, bigBox(G, 2), G.seed + 7, { mode: 'hatch', ang: -35, gap: 3.0, op: 0.60, sw: 2.0 });
        const r2 = inRing(nid(o, '-g2'), G.d, insetD(G, 4.5), c, bigBox(G, 2), G.seed + 9, { mode: 'hatch', ang: 30, gap: 3.0, op: 0.50, sw: 1.6 });
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.2, G.seed + 5);
        return wrap(G, [{ body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, r1, r2, { body: e }], fillC);
      },
    },
    H: {
      name: 'TAG H · Pen-Hatched Shadow',
      fill: paleFill, under: () => null,
      params: (dk) => 'fill = Tag A · shadow offset (10, 11) drawn as 45° pen hatch gap 3.0 op .95 in ' + (dk ? 'chalk(hue, .1)' : 'mix(hue, ink, .45)') + ' (mask: shadow minus pill) · 2.4 px 4B hue edge · nothing inside the pill',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const c = pal.dark ? R.chalk(pal, hex, 0.1) : mix(hex, pal.ink, 0.45), b = bigBox(G, 12);
        const sh = inMask(nid(o, '-hs'), shiftD(G, 10, 11), G.d, b,
          '<g fill="none" stroke="' + c + '" stroke-linecap="round">' + strokesOver(b, G.seed + 11, { mode: 'hatch', ang: 45, gap: 3.0, op: 0.95, sw: 1.9 }) + '</g>');
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.4, G.seed + 5);
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, { body: e }], fillC);
      },
    },
    I: {
      name: 'TAG I · Sketchy Double Outline',
      fill: paleFill, under: () => null,
      params: (dk) => 'fill = Tag A · 2.4 px 4B hue outline + 2nd loose pass 2.0 px ' + (dk ? 'litInk' : 'mix(hue, ink, .3)') + ' α .9, misregistered (+4, +3.5), ends overlap ~4 % on the upper-left · 4 px plate ×.6 · text box clear',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const sh = shadow(G, pal, o, 4, 0.6);
        const e1 = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.4, G.seed + 5);
        const n = G.pts.length;
        const k1 = Math.round(n * 0.12);   // start on the upper-left, overshoot ~4 % along the edge (no drift off the pill)
        const loop = G.pts.slice(k1).concat(G.pts.slice(0, k1)).concat(G.pts.slice(k1, k1 + Math.max(2, Math.round(n * 0.04))));
        const p2 = loop.map((p) => [p[0] + 4, p[1] + 3.5]);
        const e2 = o.edge === false ? '' : R.draw('sketch', 'soft', p2, { paper: pal.paper, c: pal.dark ? R.litInk(pal, hex) : mix(hex, pal.ink, 0.3), w: 2.0, closed: false, exact: true, op: 0.9, seed: G.seed + 13 });
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, { body: e1 + e2 }], fillC);
      },
    },
    J: {
      name: 'TAG J · Lit Volume Crayon',
      fill: paleFill, under: () => null,
      params: (dk) => 'fill = Tag A · hue crayon op .80 in the lower-right crescent (pill minus pill shifted −5, −8) · ' + (dk ? 'litInk α .30' : 'CREAM α .75') + ' highlight in the upper-left crescent (+4, +5) · 2.2 px 4B hue edge · 4 px plate ×.6 · text box clear',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex), c = shadeC(pal, hex), b = bigBox(G, 4);
        const sh = shadow(G, pal, o, 4, 0.6);
        const shade = inMask(nid(o, '-js'), G.d, shiftD(G, -5, -8), b,
          '<g fill="none" stroke="' + c + '" stroke-linecap="round" stroke-linejoin="round">' + strokesOver(b, G.seed + 7, { mode: 'zig', gap: 2.2, op: 0.80, sw: 2.8 }) + '</g>');
        const hi = inMask(nid(o, '-jh'), G.d, shiftD(G, 4, 5), b,
          '<path d="' + G.d + '" fill="' + (pal.dark ? R.litInk(pal, hex) : CREAM) + '" fill-opacity="' + (pal.dark ? 0.30 : 0.75) + '"/>');
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 2.2, G.seed + 5);
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, shade, hi, { body: e }], fillC);
      },
    },
    K: {
      name: 'TAG K · Torn Deckle Chip',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.84) : mix(hex, CREAM, 0.88)),
      under: () => null,
      params: (dk) => 'pill torn from paper: outline jittered ±3 px (seeded, smoothed) · fibre rim 3.5 px out, own tear, ' + (dk ? 'mix(ink, paper2, .75)' : 'CREAM') + ' · fill ' + (dk ? 'mix(hue, paper2, .84)' : 'mix(hue, CREAM, .88)') + ' · 2 px 4B hue edge · 3 px plate ×.5 · seats: Opus #1',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const sh = shadow(G, pal, o, 3, 0.5);
        const fibre = tornPts(growPts(G, 3.5), G.seed + 21, 3.2);
        const body = tornPts(G.pts, G.seed + 17, 3);
        const e = o.edge === false ? '' : R.draw('sketch', 'soft', body, { paper: pal.paper, c: hueEdge(pal, hex), w: 2, closed: true, exact: true, seed: G.seed + 5 });
        return wrap(G, [sh, { body: '<path d="' + R.pathD(fibre, true) + '" fill="' + (pal.dark ? mix(pal.ink, pal.paper2, 0.75) : CREAM) + '"/>'
          + '<path d="' + R.pathD(body, true) + '" fill="' + fillC + '"/>' }, { body: e }], fillC);
      },
    },
    L: {
      name: 'TAG L · Halftone Far-Side Shade',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.86) : mix(hex, CREAM, 0.90)),
      under: () => null,
      params: (dk) => 'DESIGN.md halftone pen: light top-left, hue dots only on the far side (t > .55), dot SIZE ramps r .8 → 2.6 · pitch 6 px at 15° · masked out of text box +2 px · ' + (dk ? 'chalk(hue, .12) α .75' : 'hue α .80') + ' · 1.8 px 4B hue edge · seats: Opus #2, Neon #2',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex);
        const dc = pal.dark ? R.chalk(pal, hex, 0.12) : hex, da = pal.dark ? 0.75 : 0.80;
        const ang = 15 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), pitch = 6, Rn = R.rng(G.seed + 31);
        const cx = G.x + G.w / 2, cy = G.y + G.hh / 2, rad = Math.hypot(G.w, G.hh) / 2 + 6;
        let dots = '';
        for (let u = -rad; u <= rad; u += pitch) for (let v = -rad; v <= rad; v += pitch) {
          const px = cx + u * ca - v * sa, py = cy + u * sa + v * ca;
          if (px < G.x - 2 || px > G.x + G.w + 2 || py < G.y - 2 || py > G.y + G.hh + 2) continue;
          const t = 0.78 * (px - G.x) / G.w + 0.22 * (py - G.y) / G.hh;
          if (t <= 0.55) continue;
          const r = 0.8 + 1.8 * Math.min(1, (t - 0.55) / 0.40);
          dots += '<circle cx="' + f(px + (Rn() - 0.5) * 0.6) + '" cy="' + f(py + (Rn() - 0.5) * 0.6) + '" r="' + f(r) + '"/>';
        }
        const tb = R.rrectD(box.x - 2, box.y - 2, box.w + 4, box.h + 4, 4);
        const mid = nid(o, '-ht'), cid = nid(o, '-hc'), b = bigBox(G, 4);
        const half = { def: '<clipPath id="' + cid + '"><path d="' + G.d + '"/></clipPath><mask id="' + mid + '" maskUnits="userSpaceOnUse" x="' + f(b.x) + '" y="' + f(b.y) + '" width="' + f(b.w) + '" height="' + f(b.h) + '"><rect x="' + f(b.x) + '" y="' + f(b.y) + '" width="' + f(b.w) + '" height="' + f(b.h) + '" fill="#fff"/><path d="' + tb + '" fill="#000"/></mask>',
          body: '<g data-w5edge="halftone" clip-path="url(#' + cid + ')"><g mask="url(#' + mid + ')" fill="' + dc + '" fill-opacity="' + da + '">' + dots + '</g></g>' };
        const e = o.edge === false ? '' : edge4b(G, pal, hueEdge(pal, hex), 1.8, G.seed + 5);
        return wrap(G, [{ body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, half, { body: e }], fillC);
      },
    },
    M: {
      name: 'TAG M · Crop-Mark Proof Chip',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.84) : mix(hex, CREAM, 0.90)),
      under: () => null,
      params: (dk) => 'press proof: no outline · 4 corner crop marks 4 px out, arms 10 px, 2 px ' + (dk ? 'chalk(hue, .1)' : 'mix(hue, ink, .4)') + ' · registration target (r 5 ring + 14 px cross, 1.6 px hue) in a 36 px left pad · 3 px plate ×.5 · seats: Opus #3, Sol #4',
      body(box, hex, pal, o) {
        const px = o.padX == null ? 24 : o.padX, need = 36;
        const G = geom(box, o, Math.max(0, need - px)), fillC = this.fill(pal, hex);
        const sh = shadow(G, pal, o, 3, 0.5);
        const mc = pal.dark ? R.chalk(pal, hex, 0.1) : mix(hex, pal.ink, 0.4), A = 10, gap = 4;
        const x0 = G.x - gap, y0 = G.y - gap, x1 = G.x + G.w + gap, y1 = G.y + G.hh + gap;
        const L = (x, y, sx, sy) => 'M' + f(x + sx * A) + ' ' + f(y) + 'L' + f(x) + ' ' + f(y) + 'L' + f(x) + ' ' + f(y + sy * A);
        const marks = '<path d="' + L(x0, y0, 1, 1) + L(x1, y0, -1, 1) + L(x1, y1, -1, -1) + L(x0, y1, 1, -1) + '" fill="none" stroke="' + mc + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
        const tx = box.x - 20, ty = G.y + G.hh / 2, tc = pal.dark ? R.chalk(pal, hex, 0.06) : hex;
        const target = '<circle cx="' + f(tx) + '" cy="' + f(ty) + '" r="5" fill="none" stroke="' + tc + '" stroke-width="1.6"/>'
          + '<path d="M' + f(tx - 7) + ' ' + f(ty) + 'H' + f(tx + 7) + 'M' + f(tx) + ' ' + f(ty - 7) + 'V' + f(ty + 7) + '" stroke="' + tc + '" stroke-width="1.6" stroke-linecap="round"/>';
        return wrap(G, [sh, { body: '<path d="' + G.d + '" fill="' + fillC + '"/>' + target + marks }], fillC);
      },
    },
    N: {
      name: 'TAG N · Misregistered Hex Plate',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper, 0.85) : mix(hex, CREAM, 0.88)),
      under: () => null,
      params: (dk) => 'specimen hex (chamfer min(22, h×.36), ±0.8 px seeded jitter) · second colour plate under it, offset (+4, +4) as DESIGN.md offset fill: ' + (dk ? 'chalk(hue, .1) α .75' : 'hue α .85') + ' · front fill ' + (dk ? 'mix(hue, paper, .85)' : 'mix(hue, CREAM, .88)') + ' · 2 px 4B ' + (dk ? 'litInk' : 'mix(hue, ink, .35)') + ' edge · live rim follows the hex · seats: Neon #1, Sol #5',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex), ch = Math.min(22, G.hh * 0.36), Rn = R.rng(G.seed + 41);
        const H = hexPts(G.x, G.y, G.w, G.hh, ch).map((p) => [p[0] + (Rn() - 0.5) * 1.6, p[1] + (Rn() - 0.5) * 1.6]);
        const dense = []; H.forEach((p, i) => { const q = H[(i + 1) % H.length]; for (let k = 0; k < 6; k++) dense.push([p[0] + (q[0] - p[0]) * k / 6, p[1] + (q[1] - p[1]) * k / 6]); });
        const back = H.map((p) => [p[0] + 4, p[1] + 4]);
        const plate = '<path d="' + R.pathD(back, true) + '" fill="' + (pal.dark ? R.chalk(pal, hex, 0.1) : hex) + '" fill-opacity="' + (pal.dark ? 0.75 : 0.85) + '"/>';
        const e = o.edge === false ? '' : R.draw('sketch', 'soft', dense, { paper: pal.paper, c: pal.dark ? R.litInk(pal, hex) : mix(hex, pal.ink, 0.35), w: 2, closed: true, exact: true, seed: G.seed + 5 });
        return wrap(G, [{ body: plate + '<path d="' + R.pathD(H, true) + '" fill="' + fillC + '"/>' }, { body: e }], fillC, { shape: 'hex:' + f(ch) });
      },
    },
    O: {
      name: 'TAG O · Wax Underswoosh',
      fill: (pal, hex) => (pal.dark ? mix(hex, pal.paper2, 0.84) : mix(hex, CREAM, 0.90)),
      under: () => null,
      params: (dk) => 'no outline · pale fill · pressure-tapered crayon swoosh 7.4 → 1 px straddling the pill bottom edge (clear of descenders), tail flicks up ≤ 6 px past the right end · ' + (dk ? 'chalk(hue, .08)' : 'hue') + ' base α .55 + wax zig-zag α .9 · seats: Opus #5, Sol #3',
      body(box, hex, pal, o) {
        const G = geom(box, o), fillC = this.fill(pal, hex), c = pal.dark ? R.chalk(pal, hex, 0.08) : hex;
        const base = G.y + G.hh + 2, N = 40, top = [], bot = [];   // straddles the pill's bottom edge: clear of descenders
        for (let i = 0; i <= N; i++) {
          const u = i / N, x = G.x + G.w * (0.10 + 0.88 * u) + (u > 0.9 ? (u - 0.9) * 50 : 0);
          const y = base - 1.2 * Math.sin(Math.PI * u) - (u > 0.9 ? Math.pow((u - 0.9) / 0.1, 2) * 6 : 0);
          const hw = 0.5 + 3.2 * Math.pow(1 - u, 0.6) * Math.min(1, u * 8 + 0.3);
          top.push([x, y - hw]); bot.push([x, y + hw]);
        }
        const sw = top.concat(bot.reverse()), d = R.pathD(sw, true), cid = nid(o, '-sw'), b = bigBox(G, 8);
        const wx = '<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>';
        const body = '<path d="' + d + '" fill="' + c + '" fill-opacity="0.55"/><g data-w5edge="swoosh" clip-path="url(#' + cid + ')" fill="none" stroke="' + c + '" stroke-linecap="round" stroke-linejoin="round">' + strokesOver(b, G.seed + 51, { mode: 'zig', gap: 2.0, op: 0.9, sw: 2.4, ang: -60 }) + '</g>';
        return wrap(G, [{ body: '<path d="' + G.d + '" fill="' + fillC + '"/>' }, { def: wx, body }], fillC);
      },
    },
  };
  P.TAGV = TAGV;
  P.KEYS = ['cur', 'A', 'B', 'C', 'D', 'E'];
  P.KEYS4 = ['D', 'F', 'G', 'H', 'I', 'J'];
  P.KEYS5 = ['D', 'K', 'L', 'M', 'N', 'O'];

  // ------------------------------------------------------------------ WCAG (ink on the pill fill)
  const lum = (hex) => { const c = R.hex2rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  P.wcag = function (pal, key) {
    const V = TAGV[key];
    return ['c1', 'c2', 'c3', 'c4'].map((tok) => {
      const hex = pal[tok], fillC = V.fill(pal, hex), u = V.under(pal, hex);
      const out = { tok, hex, fill: fillC, ink: +ratio(pal.ink, fillC).toFixed(2) };
      if (u) { const under = mix(fillC, u[0], Math.min(1, u[1])); out.underWax = +ratio(pal.ink, under).toFixed(2); out.underHex = under; }
      return out;
    });
  };

  // ------------------------------------------------------------------ scenes (1920 x 1080 stage, frozen frames)
  const hdr = (S, txt) => S.label(110, 100, txt, { size: 40, c: 'ink', anchor: 'start', preserveCase: true });
  const note = (S, x, y, txt, o) => S.label(x, y, txt, Object.assign({ size: 34, c: 'mute', anchor: 'middle', preserveCase: true }, o || {}));
  const keep = (S, fn) => S.dim(false, fn);
  const scene = (id, draw) => ({ id: 'w5t-' + id, dur: 2, seed: 41, layout: 'solo', static: true, draw });
  const XS = [340, 780, 1210, 1640];

  function tagStack(S, size, capY, opts) {
    const o = opts || {};
    const y1 = o.y1, y2 = o.y2;
    // band 1: on S.plotBox stock (Image 4 context)
    if (o.ground !== false) S.plotBox(80, y1 - (o.groundPad || 130), 1760, (o.groundPad || 130) * 2 + 40);
    S.tag(XS[0], y1, 'LIVE TAG', { c: 'c3', live: 1, size });
    keep(S, () => S.tag(XS[1], y1, 'sibling', { c: 'c1', size, preserveCase: true }));
    S.tag(XS[2], y1, 'sibling', { c: 'c1', size, preserveCase: true, id: 'sib-dim' });
    S.tag(XS[3], y1, 'focus', { c: 'c4', live: 1, size, preserveCase: true });
    keep(S, () => ['live: 1 (c3)', 'sibling (c1)', 'dimmed (c1)', 'focus live (c4)'].forEach((t, i) => note(S, XS[i], y1 + capY, t)));
    // band 2: four hues on bare paper
    keep(S, () => {
      ['tumor', 'stroma', 'immune', 'normal'].forEach((w, i) => S.tag(XS[i], y2, w, { c: 'c' + (i + 1), size, preserveCase: true }));
      ['c1', 'c2', 'c3', 'c4'].forEach((t, i) => note(S, XS[i], y2 + capY, t));
    });
  }

  P.rows = function (projScene) {
    return [
      { key: 'tags', title: '1 · S.tag stack — LIVE TAG (c3 live) · sibling (c1 normal / dimmed) · focus (c4 live) — top on S.plotBox stock, bottom four hues c1..c4 on bare paper', scene: scene('tags', (S) => {
        hdr(S, 'S.tag · live / sibling / dimmed / focus · c1–c4');
        tagStack(S, 44, 78, { y1: 330, y2: 760, groundPad: 120 });
      }) },
      { key: 'table', title: '2 · S.table with inline class / status S.tag pills (status "live" = live: 1) + Ink.detail.tokens column-header pills (focused "cat")', scene: scene('table', (S) => {
        hdr(S, 'S.table + S.tag pills · Ink.detail.tokens');
        const CLS = [['tumor', 'c1'], ['stroma', 'c2'], ['immune', 'c3'], ['normal', 'c4']];
        const ST = [['done', 'c1'], ['live', 'c3'], ['hold', 'c4'], ['flag', 'c2']];
        const SCORE = [0.91, 0.42, 0.77, 0.18];
        const t = S.table({ x: 70, y: 170, rows: 5, cols: 4, colW: [200, 270, 190, 250], rowH: 150, header: true,
          cell: (r, c) => {
            if (r === 0) return { text: ['cell', 'class', 'score', 'status'][c], size: 40, align: c === 0 ? 'start' : 'middle' };
            if (c === 0) return { text: ['A1', 'B2', 'C3', 'D4'][r - 1], size: 40, align: 'start' };
            if (c === 2) return { num: SCORE[r - 1], dec: 2, size: 40 };
            return null;
          } });
        for (let r = 1; r < 5; r++) {
          const b1 = t.cellBox(r, 1), b3 = t.cellBox(r, 3);
          S.tag(b1.x + b1.w / 2, b1.y + b1.h / 2, CLS[r - 1][0], { c: CLS[r - 1][1], size: 38, preserveCase: true });
          S.tag(b3.x + b3.w / 2, b3.y + b3.h / 2, ST[r - 1][0], { c: ST[r - 1][1], size: 38, preserveCase: true, live: r === 2 ? 1 : undefined });
        }
        Ink.detail.tokens(S, { x: 1120, y: 230, w: 740, h: 740 }, { names: ['the', 'cat', 'sat'], dims: 4, live: true, focused: 1, seed: 3 });
      }) },
      { key: 'attn', title: '3a · attentionMap y chip — engine value y = (0.33, 0.27) at q1 1.2 / q2 0.45 (live 0.35) + cue.annotate callout tag (c3)', scene: scene('attn', (S) => {
        hdr(S, 'attentionMap y chip · cue.annotate');
        Ink.comp.render(S, 'attentionMap', { x: 70, y: 160, w: 1250, h: 860 }, { size: 'l', state: { q1: 1.2, q2: 0.45, parts: ['plane', 'blend'] } });
        S.plotBox(1380, 200, 480, 800);
        keep(S, () => note(S, 1620, 270, 'cue.annotate'));
        const rows = [['crow', 0.45, 'c1'], ['fox', 0.82, 'c3'], ['owl', 0.30, 'c4']];
        rows.forEach(([nm, v, c], j) => { const y = 640 + j * 110; S.label(1410, y, nm, { size: 36, c: 'ink', anchor: 'start', preserveCase: true }); S.bar(1510, y - 20, 320, 40, v, { c, ticks: false }); });
        const plan = Ink.cue.compile([['annotate', 'fox', 'peak 0.82', { c: 'c3', pos: [1620, 430] }]]);
        Ink.cue.overlay(S, plan, 1.0, { fox: { x: 1510, y: 730, w: 320 * 0.82, h: 40 } }, {});
      }) },
      { key: 'roc', title: '3b · rocLinked — τ = 0.90 tag (c3, live: 1) + AUC pill (c4, engine value 0.89)', scene: scene('roc', (S) => {
        Ink.comp.render(S, 'rocLinked', { x: 150, y: 150, w: 1620, h: 850 }, { size: 'l', state: { tau: 0.9, showAuc: true, parts: ['dist', 'roc'] } });
      }) },
      { key: 'proj', title: '3c · plot / projections — 30° angle tag (c4, S.tagBody + S.val)', scene: projScene },
    ];
  };
  P.zoomScene = scene('zoom', (S) => {
    hdr(S, 'close-up · S.tag at size 66');
    tagStack(S, 66, 92, { y1: 340, y2: 780, groundPad: 140 });
  });
})(window);
