// SNAPSHOT copy of ../w5-glow-crayon/proto.js (W5-P1, read-only reuse; do not edit here).
// W5-P1 Stage 1 prototype layer (NOT engine code). Three focus-glow directions per palette (rose, night) and three
// night crayon recipes, swapped per tile IN MEMORY over the live engine: Ink.riso.glowRungs / glowLadder / chalk
// (glow hue only; ink.js reads it for nothing else) / crayon are replaced by dispatchers that consult the active
// variant, which each tile's scene draw() activates before it draws (flush + KaTeX sync run in the same seek).
// Containers (plotBox rim, S.tag pill, closed cue.glow / spotlight box) are restyled right after each render by a
// guarded innerHTML hook on the stage's fg group. No CSS filter, no SVG <filter>, no Math.random (seeded riso rng).
(function (global) {
  'use strict';
  const R = Ink.riso;
  const P = (global.W5 = {});
  const ORIG = { glowRungs: R.glowRungs, glowLadder: R.glowLadder, chalk: R.chalk, crayon: R.crayon };
  const mix = R.mixHex, f = R.f, DEEP = R.DEEP, CREAM = R.CREAM;
  const NS = 'http://www.w3.org/2000/svg';
  let CUR = null, CUR_PAL = null, inPost = false;
  P.errors = [];

  // ------------------------------------------------------------------ dispatchers (in memory only)
  R.glowRungs = (pal) => (CUR && CUR.rungs ? CUR.rungs(pal) : ORIG.glowRungs(pal));
  R.chalk = (pal, h, t) => (t == null && CUR && CUR.glowHue ? CUR.glowHue(pal, h) : ORIG.chalk(pal, h, t));
  R.glowLadder = (shape, hex, pal, o) => (CUR && CUR.ladder ? CUR.ladder(typeof shape === 'string' ? { d: shape } : shape, hex, pal, o || {}) : ORIG.glowLadder(shape, hex, pal, o));
  R.crayon = (pts, hue0, pal, o) => (CUR && CUR.crayon && pal && pal.dark ? crayonV(pts, hue0, pal, o || {}, CUR.crayon) : ORIG.crayon(pts, hue0, pal, o));
  P.activate = (V, pal) => { CUR = V; CUR_PAL = pal; global.__W5_SUMFIX = Boolean(V && V.sumFix); };

  // Re-style each freshly rendered frame (fg group innerHTML) for the variant that drew it; KaTeX styles land in a
  // microtask, after syncMathNodes of the same seek.
  const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true,
    get: desc.get,
    set(v) {
      desc.set.call(this, v);
      if (inPost || !CUR || typeof v !== 'string' || v.indexOf('data-ink-glow') < 0 && v.indexOf('data-riso="glow"') < 0) return;
      const V = CUR, pal = CUR_PAL, el = this;
      if (V.post) { inPost = true; try { V.post(el, pal); } catch (e) { P.errors.push('post ' + V.id + ': ' + (e.message || e)); } finally { inPost = false; } }
      if (V.postMath) queueMicrotask(() => { try { const tile = el.closest('.vp'); if (tile) V.postMath(tile, pal); } catch (e) { P.errors.push('postMath ' + V.id + ': ' + (e.message || e)); } });
    },
  });
  const setHTML = (el, html) => { const was = inPost; inPost = true; try { desc.set.call(el, html); } finally { inPost = was; } };
  const svgG = (html, attrs) => { const g = document.createElementNS(NS, 'g'); Object.entries(attrs || {}).forEach(([k, v]) => g.setAttribute(k, v)); setHTML(g, html); return g; };

  // ------------------------------------------------------------------ shared drawing helpers
  function ladderBody(d, hex, rungs, k, base, fill) {
    let body = '';
    for (let i = rungs.length - 1; i >= 0; i--) {
      const op = Math.min(1, rungs[i][1] * k).toFixed(3);
      body += '<path d="' + d + '" fill="' + (fill ? hex + '" fill-opacity="' + op : 'none') + '" stroke="' + hex + '" stroke-opacity="' + op
        + '" stroke-width="' + f(rungs[i][0] + (base || 0)) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    return body;
  }
  // Every variant ladder group carries its hue / strength / shape class so the container pass can rebuild it.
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
  const pen4b = (pal, b, grow, r, c, w, seed, op) => {
    const pts = R.rrectPts(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow, Math.max(0, Math.min(r + grow, (b.h + 2 * grow) / 2)), 6);
    const s = R.draw('sketch', 'soft', pts, { paper: pal.paper, c, w, closed: true, exact: true, seed });
    return op != null && op < 0.999 ? '<g opacity="' + op.toFixed(3) + '">' + s + '</g>' : s;
  };
  const rgba = (hex, a) => { const c = R.hex2rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; };
  const rgbToHex = (s) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(s || ''); return m ? { hex: '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join(''), a: m[4] != null ? +m[4] : 1 } : null; };
  const litOf = (pal, hex) => mix(hex, pal.ink, 0.5);   // hex is already the (chalk-lifted) glow hue

  // Container pass: rim (plotBox live), tag (S.tag live pill), box (closed, unfilled cue.glow / spotlight frame).
  function eachContainer(root, fn) {
    root.querySelectorAll('[data-ink-glow="rim"], [data-ink-glow="tag"], [data-ink-glow="glow"], [data-ink-glow="mark"]').forEach((g) => {
      const lg = g.querySelector('g[data-w5hex]');
      if (!lg) return;
      let kind = g.getAttribute('data-ink-glow');
      if (kind === 'glow' || kind === 'mark') { if (lg.getAttribute('data-w5closed') !== '1' || lg.getAttribute('data-w5fill') !== '0') return; kind = 'box'; }
      const ref = lg.querySelector('path[data-w5ref]');
      const b = ref.getBBox();
      if (!(b.width > 2 && b.height > 2)) return;
      const box = { x: b.x, y: b.y, w: b.width, h: b.height };
      const r = kind === 'tag' ? box.h / 2 : 6;
      fn(g, kind, box, r, lg.getAttribute('data-w5hex'), +lg.getAttribute('data-w5k'), lg.getAttribute('transform') || '');
    });
  }
  // Behind / front placement: tag glows sit behind the pill, so "front" parts go right after the pill item.
  function place(g, kind, tr, behind, front, under) {
    const trA = tr ? { transform: tr } : {};
    setHTML(g, behind ? '<g' + (tr ? ' transform="' + tr + '"' : '') + '>' + behind + '</g>' : '');
    if (front) {
      const anchor = kind === 'tag' ? g.nextElementSibling : g;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(svgG(front, Object.assign({ 'data-w5': 'front' }, trA)), anchor.nextSibling);
    }
    if (under && kind === 'rim') {
      const ground = g.previousElementSibling;
      if (ground && ground.parentNode) ground.parentNode.insertBefore(svgG(under, Object.assign({ 'data-w5': 'under' }, trA)), ground);
    }
  }
  function mathGlowInfo(node) {
    const ts = node.style.textShadow;
    if (ts && ts !== 'none') { const c = rgbToHex(ts); if (c) { node.dataset.w5hex = c.hex; node.dataset.w5a = String(c.a); } return c; }
    if (ts === 'none' && node.dataset.w5hex) return { hex: node.dataset.w5hex, a: +node.dataset.w5a };
    node.style.backgroundColor = ''; node.style.borderRadius = ''; node.style.padding = '';
    return null;
  }

  // ------------------------------------------------------------------ rungs
  const CUR_DARK = [[3, 0.55], [7, 0.30], [12, 0.18], [19, 0.11], [28, 0.07], [38, 0.045]];
  const RA = [[3, 0.30], [7, 0.15], [12, 0.075], [18, 0.035]];
  const RC = [[2, 0.32], [4.5, 0.16], [7.5, 0.08], [11, 0.04], [16, 0.02]];
  const NA = [[2, 0.50], [4.5, 0.30], [8, 0.17], [13, 0.095], [19, 0.05], [26, 0.025]];
  const NA_RIM = [[3, 0.50], [7, 0.26], [12, 0.12]];
  const NB = [[2, 0.60], [5, 0.32], [10, 0.15]].concat(Array.from({ length: 10 }, (_, i) => [16 + 4 * i, 0.005]));
  const B_TEXT = [[0.1, 0.5]];   // rose B: a single invisible rung that carries hue + strength to the backing pass

  // ------------------------------------------------------------------ ROSE variants
  const ROSE = {
    cur: { id: 'rose-cur', name: 'CURRENT', dim: 0.45 },
    A: {
      id: 'rose-A', name: 'OPTION A · Warm Editorial Halo', dim: 0.42,
      rungs: (pal) => (pal.dark ? CUR_DARK : RA),
      glowHue: (pal, h) => (pal.dark ? ORIG.chalk(pal, h) : mix(h, CREAM, 0.30)),
      ladder: rungLadder(() => RA),
      post(root, pal) {
        eachContainer(root, (g, kind, b, r, hex, k, tr) => {
          const ink2 = mix(hex, pal.ink, 0.30);
          const rim = '<path d="' + rr(b, 1.5, r) + '" fill="none" stroke="' + hex + '" stroke-opacity="' + (0.95 * k).toFixed(3) + '" stroke-width="3" stroke-linejoin="round"/>'
            + '<path d="' + rr(b, 1.5, r) + '" transform="translate(2,2)" fill="none" stroke="' + ink2 + '" stroke-opacity="' + (0.55 * k).toFixed(3) + '" stroke-width="1.5" stroke-linejoin="round"/>';
          const lift = kind === 'tag'
            ? '<path d="' + rr(b, -3.5, r) + '" fill="none" stroke="' + CREAM + '" stroke-opacity="' + (0.55 * k).toFixed(3) + '" stroke-width="3"/>'
            : '<path d="' + rr(b, -7, r) + '" fill="none" stroke="' + CREAM + '" stroke-opacity="' + (0.55 * k).toFixed(3) + '" stroke-width="10" stroke-linejoin="round"/>';
          place(g, kind, tr, kind === 'tag' ? '' : lift + rim, kind === 'tag' ? lift + rim : '');
        });
      },
      postMath(tile) {
        tile.querySelectorAll('.ink-math-item').forEach((node) => {
          const c = mathGlowInfo(node); if (!c) return;
          node.style.textShadow = '0 0 1.5px ' + rgba(c.hex, 0.35) + ', 0 0 4px ' + rgba(c.hex, 0.16);
          node.style.backgroundImage = 'none';
          node.style.backgroundColor = rgba(mix(CREAM, c.hex, 0.16), 0.92);
          node.style.borderRadius = '999px'; node.style.padding = '0.04em 0.42em';
        });
      },
    },
    B: {
      id: 'rose-B', name: 'OPTION B · Print-Native Spot Lift', dim: 0.38,
      rungs: (pal) => (pal.dark ? CUR_DARK : B_TEXT),
      ladder(sh, hex, pal, o) {
        const k = o.k == null ? 1 : o.k, base = sh.w || 0, closed = /z\s*$/i.test(sh.d), gapC = R.stockBase(pal);
        let body = '';
        if (closed && sh.fill) {   // body: 3 px spot keyline 2.5 px off the edge (stock gap), drawn behind the body
          body = '<path d="' + sh.d + '" fill="none" stroke="' + hex + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="' + f(base + 11) + '" stroke-linejoin="round"/>'
            + '<path d="' + sh.d + '" fill="' + gapC + '" stroke="' + gapC + '" stroke-width="' + f(base + 5) + '" stroke-linejoin="round"/>';
        } else if (!closed) {      // wire: one flat, hard-edged highlighter pass (no gradient)
          body = '<path d="' + sh.d + '" fill="none" stroke="' + hex + '" stroke-opacity="' + (0.24 * k).toFixed(3) + '" stroke-width="' + f(base + 14) + '" stroke-linecap="round" stroke-linejoin="round"/>';
        }
        return glowGroup(sh, hex, k, body);
      },
      post(root, pal) {
        eachContainer(root, (g, kind, b, r, hex, k, tr) => {
          const key = '<path d="' + rr(b, kind === 'tag' ? 4.5 : 6, r) + '" fill="none" stroke="' + hex + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="' + (kind === 'tag' ? 3 : 3.5) + '" stroke-linejoin="round"/>';
          place(g, kind, tr, kind === 'tag' ? '' : key, kind === 'tag' ? key : '');
        });
        // focused SVG text: warm sunlit paper backing instead of a halo
        root.querySelectorAll('g[data-riso="glow"][aria-hidden="true"]').forEach((g) => {
          const t = g.querySelector('text'); if (!t) return;
          const prev = g.previousElementSibling;   // text on a live pill: the pill + keyline already lift it
          if (prev && (prev.getAttribute('data-w5') === 'front' || prev.getAttribute('data-riso-item') === 'tag')) { setHTML(g, ''); return; }
          const hex = t.getAttribute('fill'), k = Math.min(1, (+t.getAttribute('fill-opacity') || 0.5) / 0.5);
          const bb = t.getBBox(); if (!(bb.width > 1)) return;
          const px = 12, py = 4;
          const tr = t.getAttribute('transform');
          setHTML(g, '<rect x="' + f(bb.x - px) + '" y="' + f(bb.y - py) + '" width="' + f(bb.width + 2 * px) + '" height="' + f(bb.height + 2 * py) + '" rx="' + f(Math.min(14, (bb.height + 2 * py) / 2)) + '" fill="' + mix(CREAM, hex, 0.10) + '" fill-opacity="' + (0.95 * k).toFixed(3) + '"' + (tr ? ' transform="' + tr + '"' : '') + '/>');
        });
      },
      postMath(tile) {
        tile.querySelectorAll('.ink-math-item').forEach((node) => {
          const c = mathGlowInfo(node); if (!c) return;
          node.style.textShadow = 'none';
          node.style.backgroundImage = 'none';
          node.style.backgroundColor = rgba(mix(CREAM, c.hex, 0.10), 0.95);
          node.style.borderRadius = '12px'; node.style.padding = '0.06em 0.30em';
        });
      },
    },
    C: {
      id: 'rose-C', name: 'OPTION C · Whisper Luminous Rim', dim: 0.42,
      rungs: (pal) => (pal.dark ? CUR_DARK : RC),
      ladder: rungLadder(() => RC),
      post(root, pal) {
        eachContainer(root, (g, kind, b, r, hex, k, tr) => {
          const seed = (Math.round(b.x * 7 + b.y * 13) % 997) + 3;
          const rims = pen4b(pal, b, kind === 'tag' ? 2 : 0, r, hex, 3.5, seed, k)
            + pen4b(pal, b, kind === 'tag' ? 6.5 : -5, r, mix(hex, pal.paper, 0.35), 2, seed + 7, k);
          const under = '<path d="' + rr(b, 0, r) + '" transform="translate(8,10)" fill="' + pal.ink + '" fill-opacity="' + (0.07 * k).toFixed(3) + '"/>'
            + '<path d="' + rr(b, 0, r) + '" transform="translate(4,5)" fill="' + pal.ink + '" fill-opacity="' + (0.06 * k).toFixed(3) + '"/>';
          place(g, kind, tr, '', rims, under);
        });
      },
      postMath(tile) {
        tile.querySelectorAll('.ink-math-item').forEach((node) => {
          const c = mathGlowInfo(node); if (!c) return;
          node.style.backgroundImage = 'radial-gradient(closest-side, ' + rgba(c.hex, 0.13) + ', ' + rgba(c.hex, 0.05) + ' 60%, ' + rgba(c.hex, 0) + ')';
        });
      },
    },
  };

  // ------------------------------------------------------------------ NIGHT variants
  const NIGHT = {
    cur: { id: 'night-cur', name: 'CURRENT', dim: 0.45 },
    A: {
      id: 'night-A', name: 'OPTION A · Smooth Tight Neon + Crisp Rim', dim: 0.45,
      rungs: (pal) => (pal.dark ? NA : RA),
      ladder: rungLadder(() => NA),
      post(root, pal) {
        eachContainer(root, (g, kind, b, r, hex, k, tr) => {
          const glow = ladderBody(rr(b, 0, r), hex, NA_RIM, 0.45 * k, 0, false);
          const hair = '<path d="' + rr(b, kind === 'tag' ? 0.5 : 0, r) + '" fill="none" stroke="' + litOf(pal, hex) + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="2" stroke-linejoin="round"/>';
          place(g, kind, tr, glow + (kind === 'tag' ? '' : hair), kind === 'tag' ? hair : '');
        });
      },
    },
    B: {
      id: 'night-B', name: 'OPTION B · Luminous Core + Ambient Pool', dim: 0.40,
      rungs: (pal) => (pal.dark ? NB : RA),
      ladder: rungLadder(() => NB),
      post(root, pal) {
        eachContainer(root, (g, kind, b, r, hex, k, tr) => {
          const lit = litOf(pal, hex);
          const inset = kind === 'tag' ? 3 : 4;
          let front = '<path d="' + rr(b, -inset, Math.max(0, r - inset)) + '" fill="none" stroke="' + lit + '" stroke-opacity="' + (0.16 * k).toFixed(3) + '" stroke-width="' + (kind === 'tag' ? 2.5 : 3) + '" stroke-linejoin="round"/>'
            + '<path d="' + rr(b, 0, r) + '" fill="none" stroke="' + lit + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="2.5" stroke-linejoin="round"/>';
          if (kind !== 'tag') {
            const y = b.y + 7, x0 = b.x + b.w * 0.12, x1 = b.x + b.w * 0.88;
            front += '<path d="M' + f(x0) + ' ' + f(y) + 'L' + f(x1) + ' ' + f(y) + '" stroke="' + lit + '" stroke-opacity="' + (0.30 * k).toFixed(3) + '" stroke-width="2" stroke-linecap="round"/>';
          }
          place(g, kind, tr, kind === 'tag' ? '' : front, kind === 'tag' ? front : '');
        });
      },
    },
    C: {
      id: 'night-C', name: 'OPTION C · Split Hierarchy', dim: 0.42,
      rungs: (pal) => (pal.dark ? CUR_DARK : RA),
      ladder: rungLadder(() => CUR_DARK),
      post(root, pal) {
        eachContainer(root, (g, kind, b, r, hex, k, tr) => {
          const lit = litOf(pal, hex), seed = (Math.round(b.x * 7 + b.y * 13) % 997) + 3;
          const bright = '<path d="' + rr(b, 0, r) + '" fill="' + pal.ink + '" fill-opacity="' + ((kind === 'tag' ? 0.06 : 0.04) * k).toFixed(3) + '"/>';
          const border = pen4b(pal, b, kind === 'tag' ? 1 : 0, r, lit, 4, seed, k);
          let corners = '';
          if (kind !== 'tag') {
            const L = Math.min(30, b.w * 0.12, b.h * 0.12), o = 9;
            const cs = [[b.x - o, b.y - o, 1, 1], [b.x + b.w + o, b.y - o, -1, 1], [b.x + b.w + o, b.y + b.h + o, -1, -1], [b.x - o, b.y + b.h + o, 1, -1]];
            cs.forEach(([x, y, sx, sy]) => {
              const d = 'M' + f(x) + ' ' + f(y + sy * L) + 'L' + f(x) + ' ' + f(y) + 'L' + f(x + sx * L) + ' ' + f(y);
              corners += ladderBody(d, hex, CUR_DARK, 0.8 * k, 4, false) + '<path d="' + d + '" fill="none" stroke="' + lit + '" stroke-opacity="' + Math.min(1, k).toFixed(3) + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
            });
          }
          place(g, kind, tr, kind === 'tag' ? '' : bright + border + corners, kind === 'tag' ? bright + border : '');
        });
      },
    },
  };

  // ------------------------------------------------------------------ NIGHT crayon recipes
  // Same structure as Ink.riso.crayon (tint + clipped -24 deg wax zig-zag + short flecks); only the recipe changes.
  // Explicit caller fa / op (e.g. rocLinked FP fa .5 op .45, attentionScores raw wash fa .28 op .3) are scaled by the
  // recipe's ratio to the current default, so each comp keeps its own emphasis.
  const DEF = { body: { a: 0.26, op: 0.375 }, wash: { a: 0.16, op: 0.21 } };
  const CRAYON = {
    A: {
      label: 'Match S.bar Rich Wax',
      body: { hue: (pal, h) => mix(h, pal.mute, 0.04), a: 0.34, gap: 4.0, op: 0.52, fleckArea: 220, maxFlecks: 150,
        flecks: [{ p: 0.7, col: (pal, hue) => mix(hue, DEEP, 0.28), op: [0.10, 0.18], L: [5, 14], w: [1, 2.2] },
          { p: 0.3, col: (pal) => pal.paper2, op: [0.10, 0.16], L: [2, 5], w: [1, 1.8] }] },
      wash: { hue: (pal, h) => h, a: 0.16, op: 0.22, flecks: [], edge: { w: 1.5, op: 0.42 } },
    },
    B: {
      label: 'Chalk-Pastel Lift',
      body: { hue: (pal, h) => mix(h, pal.ink, 0.10), a: 0.34, gap: 4.2, op: 0.48, fleckArea: 260, maxFlecks: 130,
        flecks: [{ p: 0.6, col: (pal) => pal.ink, op: [0.08, 0.16], L: [3, 8], w: [1, 1.6] },
          { p: 0.4, col: (pal) => pal.paper2, op: [0.10, 0.18], L: [2, 6], w: [1, 1.8] }] },
      wash: { hue: (pal, h) => mix(h, pal.ink, 0.10), a: 0.14, op: 0.20, flecks: [], edge: { w: 1.5, op: 0.40 } },
    },
    C: {
      label: 'Jewel-Tone Dense Wax',
      body: { hue: (pal, h) => h, a: 0.36, gap: 3.7, op: 0.60, fleckArea: 240, maxFlecks: 120,
        flecks: [{ p: 1, col: (pal, hue) => mix(hue, DEEP, 0.35), op: [0.14, 0.22], L: [6, 14], w: [1, 2] }],
        sheen: { n: 5, op: 0.16, w: 2 } },
      wash: { hue: (pal, h) => h, a: 0.15, op: 0.22, flecks: [], edge: { w: 2.5, op: 0.70 } },
    },
  };
  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    pts.forEach((p) => { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  let clipUid = 0;
  function crayonV(pts, hue0, pal, o, rec) {
    const wash = Boolean(o.wash), W = wash ? rec.wash : rec.body, D = wash ? DEF.wash : DEF.body;
    const hue = W.hue(pal, hue0);
    const mis = o.mis == null ? (wash ? 1.5 : 3) : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = R.pathD(sp, true), b = bbox(sp), Rn = R.rng(o.seed || 17);
    const ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const gap = o.gap || W.gap || 5.5, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const callerOp = o.op != null ? (wash ? o.op : o.op * 1.25) : null;
    const wop = Math.min(0.95, callerOp != null ? callerOp * (W.op / D.op) : W.op);
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * Rn())) {
      const a0 = -rad - 8 + Rn() * 10, z = rad + 8 - Rn() * 10;
      run.push(X(dir > 0 ? a0 : z, v), X(dir > 0 ? z : a0, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { zig += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f(3 + Rn() * 1.6) + '" stroke-opacity="' + (wop * (0.75 + 0.5 * Rn())).toFixed(2) + '"/>'; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) zig += '<path d="' + R.pathD(run, false) + '" stroke-width="3.5" stroke-opacity="' + wop.toFixed(2) + '"/>';
    let fl = '';
    if (W.flecks && W.flecks.length) {
      const n = Math.min(W.maxFlecks, Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / W.fleckArea));
      for (let i = 0; i < n; i++) {
        const x = b.x0 + Rn() * (b.x1 - b.x0), y = b.y0 + Rn() * (b.y1 - b.y0), u = Rn();
        let acc = 0, F = W.flecks[W.flecks.length - 1];
        for (const q of W.flecks) { acc += q.p; if (u < acc) { F = q; break; } }
        const L = F.L[0] + Rn() * (F.L[1] - F.L[0]), op = F.op[0] + Rn() * (F.op[1] - F.op[0]);
        fl += '<path d="M' + f(x) + ' ' + f(y) + 'l' + f(ca * L) + ' ' + f(sa * L) + '" stroke="' + F.col(pal, hue) + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(F.w[0] + Rn() * (F.w[1] - F.w[0])) + '"/>';
      }
    }
    if (W.sheen) {   // a few long lit wax strokes (litInk of the hue) for a satin sheen
      const lit = mix(hue, pal.ink, 0.5);
      for (let i = 0; i < W.sheen.n; i++) {
        const v = -rad * 0.6 + Rn() * rad * 1.2, u0 = -rad * (0.2 + 0.5 * Rn()), u1 = u0 + rad * (0.35 + 0.4 * Rn());
        const p0 = X(u0, v), p1 = X(u1, v);
        fl += '<path d="M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]) + '" stroke="' + lit + '" stroke-opacity="' + W.sheen.op.toFixed(2) + '" stroke-width="' + W.sheen.w + '"/>';
      }
    }
    const defs = [];
    let cid;
    if (typeof o.clip === 'function') cid = o.clip(d);
    else if (o.clipId) { cid = o.clipId; defs.push('<clipPath id="' + o.clipId + '"><path d="' + d + '"/></clipPath>'); }
    else { cid = 'w5pc' + (++clipUid); defs.push('<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>'); }
    const a = Math.min(0.98, o.a == null ? W.a : o.a * (W.a / D.a));
    let body = (o.area === false ? '' : '<path data-k="area" data-n="' + (o.n || 'fill') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + a.toFixed(3) + '"/>'
      + '<g clip-path="url(#' + cid + ')" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="' + hue + '">' + zig + '</g>' + fl + '</g>';
    if (wash && o.edge !== false && W.edge) {
      body += R.draw('sketch', 'soft', pts, { w: W.edge.w, c: hue, closed: true, exact: true, op: W.edge.op, paper: pal.paper, seed: (o.seed || 17) + 5 });
    }
    return { def: defs.join(''), body };
  }
  const CRAYON_V = {
    cur: { id: 'cray-cur', name: 'CURRENT', dim: 0.45 },
    A: { id: 'cray-A', name: 'OPTION A · ' + CRAYON.A.label, dim: 0.45, crayon: CRAYON.A, sumFix: true },
    B: { id: 'cray-B', name: 'OPTION B · ' + CRAYON.B.label, dim: 0.45, crayon: CRAYON.B, sumFix: true },
    C: { id: 'cray-C', name: 'OPTION C · ' + CRAYON.C.label, dim: 0.45, crayon: CRAYON.C, sumFix: true },
  };

  // Approximate wash read-out for the sheet caption (tint alpha + ~50 % stroke coverage over night paper).
  const lum = (hex) => { const c = R.hex2rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  P.washReadout = function (pal, key) {
    const tok = 'c3', h0 = pal[tok];
    let hue, a, op;
    if (key === 'cur') { hue = ORIG.chalk(pal, h0, 0.25); a = DEF.wash.a; op = DEF.wash.op; }
    else { const W = CRAYON[key].wash; hue = W.hue(pal, h0); a = W.a; op = W.op; }
    const comp = mix(mix(pal.paper, hue, a), hue, op * 0.5);
    const pipFill = mix(mix(pal.paper, ORIG.chalk(pal, h0), 0.5), ORIG.chalk(pal, h0), 0.3);
    return { comp, ink: ratio(pal.ink, comp).toFixed(1), pipRim: ratio(pal.ink, comp).toFixed(1), pipFill: ratio(pipFill, comp).toFixed(2) };
  };

  P.ROSE = ROSE; P.NIGHT = NIGHT; P.CRAYON_V = CRAYON_V; P.CRAYON = CRAYON;
  P.RUNGS = { CUR_DARK, RA, RC, NA, NA_RIM, NB };

  // ------------------------------------------------------------------ scenes (1920 x 1080 stage, frozen frames)
  const hdr = (S, txt) => S.label(110, 108, txt, { size: 40, c: 'ink', anchor: 'start', preserveCase: true });
  const note = (S, x, y, txt, o) => S.label(x, y, txt, Object.assign({ size: 34, c: 'mute', anchor: 'middle', preserveCase: true }, o || {}));
  const keep = (S, fn) => S.dim(false, fn);
  const scene = (id, draw) => ({ id: 'w5-' + id, dur: 2, seed: 41, layout: 'solo', static: true, draw });

  P.glowScenes = function (atlasLive) {
    return [
      { key: 'live', title: '1 · { live: 1 } trio — s-dim-live-clip (disc + LIVE LABEL + KaTeX f(x) + g(x) + dimmed cell)', scene: atlasLive },
      { key: 'tag', title: '2 · S.tag({ live: 1 }) + attentionMap y chip (live 0.35) + vector', scene: scene('tag', (S) => {
        hdr(S, 'S.tag({ live: 1 }) · attentionMap y chip');
        Ink.comp.render(S, 'attentionMap', { x: 80, y: 160, w: 1260, h: 850 }, { size: 'l', state: { q1: 1.2, q2: 0.45, parts: ['plane', 'blend'] } });
        S.plotBox(1410, 160, 420, 850);
        keep(S, () => note(S, 1620, 230, 'S.tag'));
        S.tag(1620, 380, 'LIVE TAG', { c: 'c3', live: 1, size: 44 });
        S.tag(1620, 560, 'sibling', { c: 'c1', size: 44, preserveCase: true });
        S.tag(1620, 740, 'focus', { c: 'c4', live: 1, size: 44, preserveCase: true });
        note(S, 1620, 920, 'dim sibling');
      }) },
      { key: 'box', title: '3 · S.plotBox({ live: 1 }) focused card · dimmed card with cue.glow on one row', scene: scene('box', (S) => {
        hdr(S, 'S.plotBox({ live: 1 }) · cue.glow');
        S.plotBox(110, 180, 800, 800, { live: 1 });
        keep(S, () => {
          note(S, 510, 250, 'focused card', { c: 'ink', size: 38 });
          const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push([180 + u * 660, 820 - 470 * (0.5 - 0.5 * Math.cos(Math.PI * u)) + 40 * Math.sin(u * 9)]); }
          S.path(pts, { c: 'c1', w: 'mark' });
          [[260, 790], [420, 640], [560, 520], [700, 420], [800, 380]].forEach(([x, y], i) => S.pip(x, y, 11, { c: 'c2', seed: 300 + i }));
        });
        S.plotBox(1010, 180, 800, 800);
        note(S, 1410, 250, 'dimmed card', { c: 'ink', size: 38 });
        const rows = [['crow', 0.45, 'c1'], ['fox', 0.82, 'c3'], ['owl', 0.60, 'c2'], ['hare', 0.30, 'c4']];
        rows.forEach(([nm, v, c], j) => {
          const y = 380 + j * 150, fn = () => { S.label(1060, y, nm, { size: 38, c: 'ink', anchor: 'start', preserveCase: true }); S.bar(1200, y - 22, 560, 44, v, { c, ticks: false }); };
          if (j === 1) keep(S, fn); else fn();
        });
        const plan = Ink.cue.compile([['glow', 'row', { c: 'c3' }]]);
        Ink.cue.overlay(S, plan, 1.0, { row: { x: 1040, y: 380 + 150 - 50, w: 740, h: 100 } }, {});
      }) },
      { key: 'travel', title: '4 · cue.travel — lit wire + crayon bead + paper flag (mid-flight)', scene: scene('travel', (S) => {
        hdr(S, 'cue.travel · lit wire + paper flag');
        const A = { x: 140, y: 400, w: 440, h: 440 }, B = { x: 1340, y: 400, w: 440, h: 440 };
        S.plotBox(A.x, A.y, A.w, A.h); S.plotBox(B.x, B.y, B.w, B.h);
        keep(S, () => { note(S, A.x + A.w / 2, A.y + 70, 'logits', { c: 'ink', size: 40 }); note(S, B.x + B.w / 2, B.y + 70, 'softmax', { c: 'ink', size: 40 }); });
        [[0.62, 'c3'], [0.24, 'c1'], [0.14, 'c2']].forEach(([v, c], j) => {
          S.bar(A.x + 50, A.y + 170 + j * 90, A.w - 100, 40, v + 0.2, { c, ticks: false });
          S.bar(B.x + 50, B.y + 170 + j * 90, B.w - 100, 40, v, { c, ticks: false });
        });
        const plan = Ink.cue.compile([['travel', 'a', 'b', { carry: { from: 'r.p', dec: 2, prefix: 'p = ' } }]]);
        Ink.cue.overlay(S, plan, 0.85, { a: A, b: B }, { readouts: { r: { p: 0.62 } } });
      }) },
      { key: 'barpip', title: '5 · focused data bar (live: 1) + focused scatter pip (live: 1) beside dimmed siblings', scene: scene('barpip', (S) => {
        hdr(S, 'focused bar + scatter pip');
        S.plotBox(110, 180, 820, 800);
        const rows = [['crow', 0.45, 'c1'], ['fox', 0.82, 'c3'], ['owl', 0.60, 'c2'], ['hare', 0.30, 'c4']];
        rows.forEach(([nm, v, c], j) => {
          const y = 330 + j * 170, win = j === 1;
          const lab = () => S.label(160, y, nm, { size: 40, c: 'ink', anchor: 'start', preserveCase: true });
          if (win) keep(S, lab); else lab();
          S.bar(320, y - 24, 560, 48, v, { c, ticks: false, live: win ? 1 : undefined });
        });
        S.plotBox(1010, 180, 800, 800);
        S.g({ reg: true }, () => { S.line(1090, 900, 1760, 900, { c: 'mute', w: 'guide' }); S.line(1090, 900, 1090, 250, { c: 'mute', w: 'guide' }); });
        const P2 = [[1160, 820], [1220, 760], [1300, 790], [1340, 700], [1410, 660], [1470, 690], [1520, 600], [1580, 560], [1630, 520], [1690, 470], [1240, 640], [1380, 560], [1560, 700], [1700, 600]];
        P2.forEach(([x, y], i) => S.pip(x, y, 11, { c: 'c1', seed: 500 + i }));
        S.pip(1480, 420, 15, { c: 'c3', live: 1, seed: 599 });
        keep(S, () => note(S, 1480, 360, 'outlier', { c: 'ink', size: 36 }));
      }) },
    ];
  };

  P.crayonScenes = function (story) {
    const comp = (id, title, fn) => scene(id, (S) => { hdr(S, title); fn(S); });
    return [
      { key: 'blocks', title: '1 · blocks kind "bars": RAW (S.bar wax) → SHARE (S.crayon whole) · Σ = 1.00 under SHARE', scene: story('blocks') },
      { key: 'whole', title: '2a · whole / bar — solid crayon slices in all four hues', scene: story('whole') },
      { key: 'pbar', title: '2b · plot / bar — solid crayon columns', scene: story('pbar') },
      { key: 'proj', title: '3a · plot / projections — c3 wash spread band under S.pip dots + labels', scene: story('proj') },
      { key: 'ascore', title: '3b · attentionScores — raw q·k wash (fa .28, op .3) under scaled wax bodies + labels', scene: comp('ascore', 'attentionScores', (S) => Ink.comp.render(S, 'attentionScores', { x: 150, y: 160, w: 1620, h: 840 }, { size: 'l', state: { q1: 1.2, q2: 0.45, parts: ['raw', 'scaled', 'weights'] } })) },
      { key: 'roc', title: '4 · rocLinked — dense FP crayon (fa .5, op .45) over TP wash, τ = 0.90', scene: comp('roc', 'rocLinked', (S) => Ink.comp.render(S, 'rocLinked', { x: 150, y: 150, w: 1620, h: 850 }, { size: 'l', state: { tau: 0.9, showAuc: true, parts: ['dist', 'roc'] } })) },
    ];
  };
})(window);
