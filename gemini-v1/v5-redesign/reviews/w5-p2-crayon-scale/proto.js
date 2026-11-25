// W5-P2B Stage 1 prototype layer (NOT engine code).
// - Registers the Cyan P1 night palette ('nightc1') in memory.
// - Ink.riso.crayon is swapped for a dispatcher: on dark tiles whose variant carries a crayon recipe (C0..C4), the
//   recipe draws (tint + one or two clipped wax passes + tooth / deep flecks + sheen strokes); otherwise the engine's own
//   crayon runs unchanged. Each tile's scene draw() activates its variant (and window.__W5P2_FIX) before it draws.
// - Zero CSS / SVG filter effects and zero unseeded randomness: every random draw comes from the seeded Ink.riso.rng.
(function (global) {
  'use strict';
  const R = Ink.riso;
  const P = (global.W5P2 = {});
  const ORIG = { crayon: R.crayon, chalk: R.chalk };
  const mix = R.mixHex, f = R.f, DEEP = R.DEEP;
  let CUR = null;
  P.errors = [];

  Ink.palette({
    id: 'nightc1', kind: 'dark', dark: true,
    paper: '#15122B', paper2: '#1F1A3D', ink: '#F5EAD3', mute: '#9D94BC',
    c1: '#FF5C9A', c2: '#FFD23F', c3: '#3EE8DC', c4: '#A58BFF',
    cat1: '#3EE8DC', cat2: '#FF5C9A', cat3: '#FFD23F', cat4: '#A58BFF',
  });

  R.crayon = (pts, hue0, pal, o) => (CUR && CUR.crayon && pal && pal.dark ? crayonV(pts, hue0, pal, o || {}, CUR.crayon) : ORIG.crayon(pts, hue0, pal, o));
  P.activate = (V) => { CUR = V; global.__W5P2_FIX = Boolean(V && V.fix); };

  // ------------------------------------------------------------------ recipes
  // Engine dark defaults that explicit caller fa / op are measured against (rocLinked FP fa .5 op .45, attentionScores
  // raw wash fa .28 op .3 keep their emphasis, scaled by recipe / default).
  const DEF = { body: { a: 0.26, op: 0.375 }, wash: { a: 0.16, op: 0.21 } };
  const HUE = (pal, h) => h;
  const tooth = (n) => ({ col: (pal) => pal.paper2, op: [0.10, 0.16], L: [2, 5], w: [1, 1.8], p: n });
  const RECIPES = {
    C0: {
      label: 'Jewel-Tone Dense Wax (Option C baseline)',
      body: { hue: HUE, a: 0.36, passes: [{ ang: -24, gap: 3.7, op: 0.60, w: [3, 4.6], jit: 0.25 }], fleckArea: 240, maxFlecks: 120,
        flecks: [{ p: 1, col: (pal, hue) => mix(hue, DEEP, 0.35), op: [0.14, 0.22], L: [6, 14], w: [1, 2] }],
        sheen: { n: 5, op: 0.16, w: 2, col: (pal, hue) => mix(hue, pal.ink, 0.5) } },
      wash: { hue: HUE, a: 0.15, op: 0.22, edge: { w: 2.5, op: 0.70 } },
      text: 'body: pure hue · a .36 · −24° wax gap 3.7 · op .60\nflecks ≤120: mix(hue, DEEP, .35) α .14–.22 · 5 litInk sheen α .16\nwash: a .15 · op .22 · 0 flecks · 4B edge 2.5 px α .70',
    },
    C1: {
      label: 'Velvet Cross-Grain Oil-Pastel',
      body: { hue: HUE, a: 0.44, passes: [{ ang: -24, gap: 3.3, op: 0.64, w: [3, 4.4], jit: 0.22 }, { ang: 12, gap: 7.5, op: 0.14, w: [2.2, 3.2], jit: 0.2 }],
        fleckArea: 260, maxFlecks: 110, flecks: [Object.assign(tooth(1), { op: [0.10, 0.18] })],
        sheen: { n: 6, op: 0.15, w: 2, col: (pal, hue) => mix(hue, pal.ink, 0.5) } },
      wash: { hue: HUE, a: 0.16, op: 0.22, edge: { w: 2.2, op: 0.65 } },
      text: 'body: pure hue · a .44 · −24° wax gap 3.3 · op .64\n+ +12° cross-weave gap 7.5 · op .14 · 0 DEEP flecks\npaper2 tooth ≤110 α .10–.18 · 6 litInk sheen α .15\nwash: a .16 · op .22 · edge 2.2 px α .65',
    },
    C2: {
      label: 'Crisp Litho High-Tooth Wax',
      body: { hue: HUE, a: 0.38, passes: [{ ang: -24, gap: 3.5, op: 0.68, w: [2.4, 4.6], jit: 0.30 }], fleckArea: 200, maxFlecks: 150,
        flecks: [{ p: 0.4, col: (pal) => pal.paper, op: [0.20, 0.32], L: [1.5, 3.5], w: [1.4, 2.2] },
          { p: 0.6, col: (pal, hue) => mix(hue, DEEP, 0.30), op: [0.14, 0.22], L: [5, 12], w: [1, 2] }],
        sheen: { n: 7, op: 0.20, w: 2, col: (pal, hue) => mix(hue, pal.ink, 0.5) } },
      wash: { hue: HUE, a: 0.14, op: 0.24, edge: { w: 2.5, op: 0.75 } },
      text: 'body: pure hue · a .38 · −24° high-tooth wax gap 3.5 · op .68 · w 2.4–4.6\nflecks ≤150: 40% paper pin-hole α .20–.32 + 60% mix(hue, DEEP, .30)\n7 litInk sheen α .20\nwash: a .14 · op .24 · edge 2.5 px α .75',
    },
    C3: {
      label: 'Satin Gouache-Crayon (fuller, smoother)',
      body: { hue: HUE, a: 0.52, passes: [{ ang: -24, gap: 3.2, op: 0.52, w: [3.2, 4.0], jit: 0.10 }], fleckArea: 400, maxFlecks: 60,
        flecks: [Object.assign(tooth(1), { op: [0.10, 0.16] })],
        sheen: { n: 4, op: 0.18, w: 2.4, col: (pal, hue) => mix(hue, pal.ink, 0.16) } },
      wash: { hue: HUE, a: 0.17, op: 0.20, edge: { w: 2.2, op: 0.60 } },
      text: 'body: pure hue · a .52 · −24° smooth wax gap 3.2 · op .52 · w 3.2–4.0\n≤60 paper2 tooth flecks · 0 DEEP\n4 mix(hue, ink, .16) sheen α .18\nwash: a .17 · op .20 · edge 2.2 px α .60',
    },
    C4: {
      label: 'Two-Pass Riso Overprint Wax',
      body: { hue: HUE, a: 0.40, passes: [{ ang: -24, gap: 3.6, op: 0.62, w: [3, 4.6], jit: 0.25 },
        { ang: -28, gap: 6.8, op: 0.26, w: [2.4, 3.6], jit: 0.2, col: (pal, hue) => mix(hue, pal.ink, 0.22) }], fleckArea: 300, maxFlecks: 80,
        flecks: [tooth(1)] },
      wash: { hue: HUE, a: 0.15, op: 0.22, edge: { w: 2.4, op: 0.70 } },
      text: 'body: pure hue · a .40 · −24° wax gap 3.6 · op .62\n+ −28° highlight pass mix(hue, ink, .22) gap 6.8 · op .26\n≤80 paper2 tooth flecks\nwash: a .15 · op .22 · edge 2.4 px α .70',
    },
  };

  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    pts.forEach((p) => { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  // One clipped zig-zag wax pass (same stroke grammar as Ink.riso.crayon: runs of 7 rows per path).
  function waxPass(b, Pp, angDeg, wop, Rn, col) {
    const ang = angDeg * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const gap = Pp.gap, jit = Pp.jit == null ? 0.25 : Pp.jit, w = Pp.w || [3, 4.6];
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * Rn())) {
      const a0 = -rad - 8 + Rn() * 10, z = rad + 8 - Rn() * 10;
      run.push(X(dir > 0 ? a0 : z, v), X(dir > 0 ? z : a0, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) {
        zig += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f(w[0] + Rn() * (w[1] - w[0])) + '" stroke-opacity="' + Math.min(0.95, wop * (1 - jit + 2 * jit * Rn())).toFixed(2) + '"/>';
        run = [run[run.length - 1]];
      }
    }
    if (run.length > 1) zig += '<path d="' + R.pathD(run, false) + '" stroke-width="' + f((w[0] + w[1]) / 2) + '" stroke-opacity="' + Math.min(0.95, wop).toFixed(2) + '"/>';
    return '<g stroke="' + col + '">' + zig + '</g>';
  }
  let clipUid = 0;
  function crayonV(pts, hue0, pal, o, rec) {
    const wash = Boolean(o.wash), W = wash ? rec.wash : rec.body, D = wash ? DEF.wash : DEF.body;
    const hue = W.hue(pal, hue0);
    const mis = o.mis == null ? (wash ? 1.5 : 3) : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = R.pathD(sp, true), b = bbox(sp), Rn = R.rng(o.seed || 17);
    const passes = W.passes || [{ ang: -24, gap: 5.5, op: W.op, w: [3, 4.6], jit: 0.25 }];
    const baseOp = W.passes ? passes[0].op : W.op;
    const callerOp = o.op != null ? (wash ? o.op : o.op * 1.25) : null;
    const k = callerOp != null ? callerOp / D.op : 1;   // the caller's emphasis vs the engine default, kept per comp
    const angOff = o.ang == null ? 0 : o.ang - (-24);
    let body = '';
    passes.forEach((Pp, i) => {
      const gp = Object.assign({}, Pp, i === 0 && o.gap ? { gap: o.gap } : {});
      body += waxPass(b, gp, Pp.ang + angOff, Math.min(0.95, (i === 0 ? baseOp : Pp.op) * k), Rn, Pp.col ? Pp.col(pal, hue) : hue);
    });
    let fl = '';
    const ang = (-24 + angOff) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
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
    if (W.sheen) {   // a few long lit wax strokes along the grain for a satin sheen
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
      const X = (u2, v2) => [cx + u2 * ca - v2 * sa, cy + u2 * sa + v2 * ca], lit = W.sheen.col(pal, hue);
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
    else { cid = 'w5p2c' + (++clipUid); defs.push('<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>'); }
    const a = Math.min(0.98, o.a == null ? W.a : o.a * (W.a / D.a));
    let out = (o.area === false ? '' : '<path data-k="area" data-n="' + (o.n || 'fill') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + a.toFixed(3) + '"/>'
      + '<g clip-path="url(#' + cid + ')" fill="none" stroke-linecap="round" stroke-linejoin="round">' + body + fl + '</g>';
    if (wash && o.edge !== false && W.edge) {
      out += R.draw('sketch', 'soft', pts, { w: W.edge.w, c: hue, closed: true, exact: true, op: W.edge.op, paper: pal.paper, seed: (o.seed || 17) + 5 });
    }
    return { def: defs.join(''), body: out };
  }

  // ------------------------------------------------------------------ WCAG read-outs (approximate composites)
  // Wash composite = paper + hue tint (a) + ~50 % wax coverage (op). Pip fill ~ dark riso cell: chalk(c3) at α .68 over
  // paper; pip rim = chalk(DEEP) (the dark pip outline). Ratios are WCAG 2.x relative-luminance contrast.
  const lum = (hex) => { const c = R.hex2rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  P.readout = function (pal, key) {
    const h0 = pal.c3, Wr = RECIPES[key].wash, Br = RECIPES[key].body;
    const hue = Wr.hue(pal, h0);
    const wash = mix(mix(pal.paper, hue, Wr.a), hue, Wr.op * 0.5);
    const body = mix(mix(pal.paper, Br.hue(pal, h0), Br.a), Br.hue(pal, h0), Br.passes[0].op * 0.5);
    const pipFill = mix(pal.paper, ORIG.chalk(pal, h0), 0.68), pipRim = ORIG.chalk(pal, DEEP);
    return { wash, body, ink: +ratio(pal.ink, wash).toFixed(2), inkOnBody: +ratio(pal.ink, body).toFixed(2), pipFill: +ratio(pipFill, wash).toFixed(2), pipRim: +ratio(pipRim, wash).toFixed(2), pipFillHex: pipFill, pipRimHex: pipRim };
  };
  P.RECIPES = RECIPES;

  // ------------------------------------------------------------------ scenes (1920 x 1080 stage, frozen frames)
  const hdr = (S, txt) => S.label(110, 108, txt, { size: 40, c: 'ink', anchor: 'start', preserveCase: true });
  const scene = (id, draw) => ({ id: 'w5p2-' + id, dur: 2, seed: 41, layout: 'solo', static: true, draw });
  P.rows = function (story) {
    const comp = (id, title, fn) => scene(id, (S) => { hdr(S, title); fn(S); });
    return [
      { key: 'blocks', scene: story('blocks') },
      { key: 'whole', scene: story('whole') },
      { key: 'pbar', scene: story('pbar') },
      { key: 'proj', scene: story('proj') },
      { key: 'ascore', scene: comp('ascore', 'attentionScores', (S) => Ink.comp.render(S, 'attentionScores', { x: 150, y: 160, w: 1620, h: 840 }, { size: 'l', state: { q1: 1.2, q2: 0.45, parts: ['raw', 'scaled', 'weights'] } })) },
      { key: 'roc', scene: comp('roc', 'rocLinked', (S) => Ink.comp.render(S, 'rocLinked', { x: 150, y: 150, w: 1620, h: 850 }, { size: 'l', state: { tau: 0.9, showAuc: true, parts: ['dist', 'roc'] } })) },
    ];
  };
})(window);
