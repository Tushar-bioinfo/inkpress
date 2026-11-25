// W3-B Stage 1 prototype layer (NOT engine code). Three candidate V5 treatments (A / B / C) for
//   group 1 · form-flow-snake inter-stage clarity
//   group 2 · form-blocks + blocks-op + blocks-bars
//   group 3 · form-whole-grid (glow + fade, zero circling) + form-tree-topdown
// Everything is drawn through the live engine (S.*, Ink.tile, Ink.detail with the Wave 1-2 APIs): palette tokens
// only, seeded, no filters, no Math.random. The three option families are the same in every group:
//   A · PASTEL CUES      Soft Pastel S.tag pills + chevrons / plain grounds, no spotlight
//   B · GROUNDED + LIT   every stage on an S.plotBox plate, one active stage lit (C1 ladder), the rest dims 0.45
//   C · MEDALLIONS       numbered S.pip medallions + crayon ribbon wires + hand-lettered captions
// Text (stage names, op names, part names, probabilities) comes from the atlas data objects below; every
// connector cue is either caller metadata (`via`) or derived from the tile / block data (no domain words here).
(function (global) {
  'use strict';
  const P = (global.W3B = {});
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const fmt = (v, d) => Number(v).toFixed(d);
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));

  // ======================================================================================
  // atlas data (copied from out/asset-atlas/sections/03-*.js and 06-*.js)
  // ======================================================================================
  const FLOW = {
    question: 'How do raw rows become a score?',
    steps: [
      { name: 'data', tile: { kind: 'table', cols: ['id', 'x', 'y'], rows: [[1, 12, 4.1], [2, -9, 0], [3, 18, 6.2], [4, 99, 0]] } },
      { name: 'clean', tile: { kind: 'table', cols: ['id', 'x', 'y'], rows: [[1, 12, 4.1], [2, -9, 0], [3, 18, 6.2], [4, 99, 0]], cut: [1, 3] }, via: 'drop bad' },
      { name: 'split', tile: { kind: 'tally', total: 10, lit: 2 }, via: '80 : 20' },
      { name: 'fit', tile: { kind: 'curve', y: [0.88, 0.62, 0.44, 0.31, 0.24, 0.19, 0.17, 0.16], y2: [0.91, 0.68, 0.50, 0.38, 0.32, 0.28, 0.27, 0.28], mark: 6 }, via: 'train' },
      { name: 'score', tile: { kind: 'line', min: 0, max: 1, marks: [0.86] }, via: 'eval' },
    ],
  };
  const BLOCKS = [
    { kind: 'image', name: 'image' },
    { kind: 'unet', name: 'U-Net' },
    [{ kind: 'map', name: 'seeds', peaks: true }, { kind: 'field', name: 'embed' }],
    { kind: 'mask', name: 'mask' },
  ];
  const OPS = [{ kind: 'op', name: 'add', text: '+' }, { kind: 'op', name: 'mul', text: 'x' }, { kind: 'op', name: 'act', text: 'ReLU' }, { kind: 'op', name: 'norm', text: 'softmax' }];
  const BARS = [
    { kind: 'bars', name: 'logits', names: ['crow', 'fox', 'owl', 'hare'], values: [0.35, 0.88, 0.52, 0.19] },
    { kind: 'bars', name: 'probs', names: ['crow', 'fox', 'owl', 'hare'], values: [0.14, 0.58, 0.21, 0.07] },
  ];
  const WHOLE = { parts: [{ name: 'ocean', value: 97.5 }, { name: 'ice', value: 1.7 }, { name: 'groundwater', value: 0.8 }], focus: 'ice' };
  const TREE = {
    root: { name: 'people', children: [
      { name: 'ill', p: 0.1, children: [{ name: 'hit', p: 0.9 }, { name: 'miss', p: 0.1 }] },
      { name: 'well', p: 0.9, children: [{ name: 'alarm', p: 0.2 }, { name: 'clear', p: 0.8 }] },
    ] },
    path: ['people', 'ill', 'hit'],
  };

  // ======================================================================================
  // shared drawing bits
  // ======================================================================================
  const keep = (S, fn) => S.g({ dim: false }, fn);
  function header(S, key, name, sub) {
    S.g({ dim: false }, () => header0(S, key, name, sub));
  }
  function header0(S, key, name, sub) {
    S.label(96, 104, `${key} · ${name}`, { size: 44, font: 'display', anchor: 'start', preserveCase: true });
    if (sub) S.label(1824, 104, sub, { size: 36, c: 'mute', anchor: 'end', preserveCase: true });
  }
  // A ">" chevron pointing along angle `ang` (radians), 4B ink-weight strokes.
  function chevron(S, x, y, ang, s, c) {
    const a1 = ang + Math.PI * 0.78, a2 = ang - Math.PI * 0.78;
    S.line(x + s * Math.cos(a1), y + s * Math.sin(a1), x, y, { c, w: 5, wobble: 0.3 });
    S.line(x + s * Math.cos(a2), y + s * Math.sin(a2), x, y, { c, w: 5, wobble: 0.3 });
  }
  // polyline helpers
  const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  function pAt(pts, u) {   // point + direction at arc fraction u
    const L = plen(pts) * clamp(u, 0, 1);
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0);
      if (acc + d >= L || i === pts.length - 1) { const f = d ? (L - acc) / d : 0; return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, ang: Math.atan2(y1 - y0, x1 - x0) }; }
      acc += d;
    }
    return { x: pts[0][0], y: pts[0][1], ang: 0 };
  }
  // A ribbon (closed outline) of half-width h around a polyline: for S.crayon wax wires.
  function ribbon(pts, h) {
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      L.push([pts[i][0] + nx * h, pts[i][1] + ny * h]); R.push([pts[i][0] - nx * h, pts[i][1] - ny * h]);
    }
    return L.concat(R.reverse());
  }
  // U-turn: right from a, down at xTurn, left into b (the snake row change).
  function uturn(ax, ay, bx, by, xTurn) {
    const r = Math.min(56, Math.abs(by - ay) * 0.25);
    const pts = [[ax, ay], [xTurn - r, ay]];
    for (let k = 1; k <= 6; k++) { const t = -Math.PI / 2 + (k / 6) * (Math.PI / 2); pts.push([xTurn - r + r * Math.cos(t), ay + r + r * Math.sin(t)]); }
    pts.push([xTurn, by - r]);
    for (let k = 1; k <= 6; k++) { const t = (k / 6) * (Math.PI / 2); pts.push([xTurn - r + r * Math.cos(t), by - r + r * Math.sin(t)]); }
    pts.push([bx, by]);
    return pts;
  }
  // 4B ink connector with arrowhead along any polyline.
  function inkArrow(S, pts, st) {
    S.g({ pen: '4b' }, () => {
      if (pts.length > 2) S.path(pts.slice(0, -1), st);
      S.arrow(...pts[pts.length - 2], ...pts[pts.length - 1], st);
    });
  }
  // C wire: crayon wax ribbon + ink core + arrowhead + a riding bead pip.
  function waxWire(S, pts, o) {
    o = o || {};
    S.crayon(ribbon(pts.slice(0, -1).concat([pAt(pts, 0.985)].map((q) => [q.x, q.y])), o.h || 10), { c: o.c || 'c3', seed: o.seed || 7, op: 0.85 });
    inkArrow(S, pts, { c: 'ink', w: 4.5 });
    if (o.bead !== false) { const b = pAt(pts, o.beadAt != null ? o.beadAt : 0.5); S.pip(b.x, b.y, 13, { c: o.c || 'c3', seed: (o.seed || 7) + 3 }); }
  }

  // A tile drawn at (cx, cy) with side T; numbers routed through S.label (font num) from the tile's own nums().
  function tile(S, t, cx, cy, T, o) {
    o = o || {};
    const def = Ink.tile(t.kind);
    const f = {}; Object.keys(t).forEach((k) => { if (k !== 'kind') f[k] = t[k]; });
    const fields = def.preset ? Object.assign({}, def.preset, f) : f;
    const nums = def.nums ? def.nums(fields) : {};
    const ctx = {
      subject: null, main: o.main || 'c1', minFont: o.minFont || 36, index: o.i || 0,
      val: (id, vx, vy, vo) => {
        const n = nums[id]; if (!n) return null;
        const v = vo || {}, dec = v.dec != null ? v.dec : (n.dec != null ? n.dec : 2);
        const raw = Number(n.value), s = (raw < 0 ? '−' : '') + fmt(Math.abs(raw), dec);
        return S.label(vx, vy, (v.pre || '') + s + (v.unit || n.unit || '') + (v.post || ''), Object.assign({ font: 'num', preserveCase: true }, v));
      },
    };
    S.g({ x: cx, y: cy, live: o.live }, () => def.draw(S, fields, T, 1, ctx));
    return { w: (def.w || 1) * T, h: (def.h || 1) * T };
  }

  // tally + line: the engine tiles (engine/tiles-core.js) still give their small units a print offset (11
  // small-shape-offset reg violations per frame). Prototype-local V4 redraw from the SAME fields: S.pip units,
  // 4B rail, pip head. (Stage 2 note: the tile fix belongs to engine/tiles-core.js, outside W3-B's files.)
  function tallyPic(S, f, cx, cy, T, o) {
    o = o || {};
    const n = f.total, lit = f.lit || 0, cols = Math.min(5, n), rows = Math.ceil(n / cols), r = T * 0.075, gap = T * 0.19;
    const y0 = cy - T / 2 + T * 0.16;
    S.g({ live: o.live }, () => {
      for (let k = 0; k < n; k++) {
        const c = k % cols, rr = Math.floor(k / cols);
        S.pip(cx + (c - (cols - 1) / 2) * gap, y0 + rr * gap, r, { c: k < lit ? 'c3' : (o.main || 'c1'), filled: k < lit, seed: 700 + k });
      }
      S.label(cx, y0 + (rows - 1) * gap + r + 42, String(n), { size: 40, font: 'num' });
    });
    return { w: T, h: T };
  }
  function linePic(S, f, cx, cy, T, o) {
    o = o || {};
    const W = 1.5 * T, x0 = cx - W / 2 + 20, x1 = cx + W / 2 - 20, y = cy + 6, d = decOf([f.min, f.max]);
    const X = (v) => x0 + ((v - f.min) / (f.max - f.min || 1)) * (x1 - x0);
    S.g({ live: o.live, pen: '4b' }, () => {
      S.line(x0, y, x1, y, { c: 'ink', w: 6 });
      [x0, x1].forEach((x) => S.line(x, y - 14, x, y + 14, { c: 'ink', w: 4 }));
      S.label(x0, y + 44, fmt(f.min, d), { size: 36, font: 'num' });
      S.label(x1, y + 44, fmt(f.max, d), { size: 36, font: 'num' });
      (f.marks || []).forEach((m, i) => {
        const mx = X(m);
        S.line(mx, y, mx, y - 46, { c: 'ink', w: 4 });
        S.pip(mx, y - 58, 14, { c: o.main || 'c1', seed: 760 + i });
      });
    });
    return { w: W, h: 0.6 * T };
  }
  function stagePic(S, t, cx, cy, T, o) {
    if (t.kind === 'tally') return tallyPic(S, t, cx, cy, T, o);
    if (t.kind === 'line') return linePic(S, t, cx, cy, T, o);
    return tile(S, t, cx, cy, T, o);
  }

  // Auto cue for a hop = what the destination tile now holds, derived from its data only (LaTeX, stacked fractions).
  function autoCue(src, dst) {
    const t = dst.tile, s = src.tile;
    if (t.kind === 'table') {
      const n = t.rows.length, keepN = n - (Array.isArray(t.cut) ? t.cut.length : 0);
      const before = s && s.kind === 'table' ? s.rows.length - (Array.isArray(s.cut) ? s.cut.length : 0) : n;
      return `${before} \\to ${keepN}`;
    }
    if (t.kind === 'tally') return `\\dfrac{${t.lit || 0}}{${t.total}}`;
    if (t.kind === 'curve') { const d = decOf(t.y); return `${fmt(t.y[0], d)} \\to ${fmt(t.y[t.y.length - 1], d)}`; }
    if (t.kind === 'line') { const m = (t.marks || [])[0]; return m != null ? `${fmt(m, decOf([m]))}` : ''; }
    return '';
  }

  // ======================================================================================
  // GROUP 1 · form-flow-snake
  // ======================================================================================
  // Layout (stage px): row 1 left -> right (data, clean, split), U-turn on the right, row 2 right -> left (fit, score).
  const FT = 230;
  function flowGeom() {
    const st = FLOW.steps;
    const at = [
      { x: 236, y: 330, row: 0 }, { x: 820, y: 330, row: 0 }, { x: 1384, y: 330, row: 0 },
      { x: 1384, y: 780, row: 1 }, { x: 740, y: 780, row: 1 },
    ];
    st.forEach((s, i) => {
      const def = Ink.tile(s.tile.kind);
      at[i].w = (def.w || 1) * FT; at[i].h = (def.h || 1) * FT;
    });
    const hops = [];
    for (let i = 1; i < st.length; i++) {
      const a = at[i - 1], b = at[i], pad = 22;
      if (a.row === b.row) {
        const d = Math.sign(b.x - a.x);
        hops.push({ i, straight: true, pts: [[a.x + d * (a.w / 2 + pad), a.y], [b.x - d * (b.w / 2 + pad), b.y]] });
      } else {
        const xT = Math.max(a.x + a.w / 2, b.x + b.w / 2) + 80;
        hops.push({ i, straight: false, xTurn: xT, pts: uturn(a.x + a.w / 2 + pad, a.y, b.x + b.w / 2 + pad, b.y, xT) });
      }
    }
    return { st, at, hops };
  }
  function stageName(S, g, name, o) {
    o = o || {};
    const y = g.y + g.h / 2 + 44;
    return S.label(g.x + (o.dx || 0), y, name, { size: 44, anchor: 'middle', c: o.c || 'ink', a: o.a });
  }
  // the fit stage is a plot: always grounded (all options)
  function stageGround(S, g, i, o) {
    o = o || {};
    return S.plotBox(g.x - g.w / 2 - 18, g.y - g.h / 2 - 18, g.w + 36, g.h + 36, { seed: 60 + i, live: o.live, focusTok: 'c3' });
  }

  P.flowScene = function (key, name) {
    return {
      id: 'w3b-flow-' + key, dur: 1, seed: 41, static: true,
      draw(S) {
        S.focus({ style: 'neon', dim: 0.45 });
        header(S, key, name, FLOW.question.toUpperCase());
        const G = flowGeom(), st = G.st;
        const ACTIVE = 3;   // B spotlights one stage (the caller's focus); here: fit
        // -------- stages --------
        G.at.forEach((g, i) => {
          const s = st[i], isPlot = s.tile.kind === 'curve';
          if (key === 'B') {
            const live = i === ACTIVE ? 1 : undefined;
            stageGround(S, g, i, { live });
            stagePic(S, s.tile, g.x, g.y, FT, { i, live });
            S.g({ live }, () => stageName(S, g, s.name));
            return;
          }
          if (isPlot) stageGround(S, g, i);
          stagePic(S, s.tile, g.x, g.y, FT, { i });
          if (key === 'A') {
            // name + a subtle numbered hollow pip before it
            const nb = stageName(S, g, s.name, { dx: 24 });
            const px = (nb ? nb.x : g.x - 40) - 34, py = g.y + g.h / 2 + 44;
            S.pip(px, py, 24, { c: 'c2', filled: false, seed: 80 + i });
            S.label(px, py, String(i + 1), { size: 34, font: 'num', c: 'c2' });
          } else {
            // C: numbered medallion above the stage, name below
            const my = g.y - g.h / 2 - 50;
            S.pip(g.x, my, 31, { c: 'c2', seed: 90 + i });
            S.label(g.x, my, String(i + 1), { size: 38, font: 'num', c: 'paper' });
            stageName(S, g, s.name);
          }
        });
        // -------- connectors + inter-stage cues --------
        G.hops.forEach((h) => {
          const src = st[h.i - 1], dst = st[h.i], via = dst.via, cue = autoCue(src, dst);
          const touchesActive = key === 'B';
          const mid = h.straight ? { x: (h.pts[0][0] + h.pts[1][0]) / 2, y: h.pts[0][1] } : { x: h.xTurn, y: (h.pts[0][1] + h.pts[h.pts.length - 1][1]) / 2 };
          const drawHop = () => {
            if (key === 'A') {
              inkArrow(S, h.pts, { c: 'ink', w: 5 });
              if (!h.straight) [0.36, 0.5, 0.64].forEach((u) => { const q = pAt(h.pts, u); chevron(S, q.x - 18, q.y, q.ang, 15, 'c3'); });
              if (h.straight) {
                if (via) S.tag(mid.x, mid.y - 62, via, { c: 'c1', size: 38, preserveCase: true });
                if (cue) S.math(mid.x, mid.y + 62, cue, { size: 38, c: 'mute' });
              } else {
                if (via) S.tag(h.xTurn + 116, mid.y - 44, via, { c: 'c1', size: 38, preserveCase: true });
                if (cue) S.math(h.xTurn + 120, mid.y + 44, cue, { size: 38, c: 'mute' });
              }
            } else if (key === 'B') {
              inkArrow(S, h.pts, { c: 'ink', w: 5 });
              // mini input -> output chip on the connector (derived), the caller's verb under it
              if (h.straight) {
                if (cue) S.tag(mid.x, mid.y - 60, cue, { c: 'c4', math: true, size: 38 });
                if (via) S.label(mid.x, mid.y + 54, via, { size: 36, c: 'mute', preserveCase: true });
              } else {
                if (cue) S.tag(h.xTurn + 124, mid.y - 34, cue, { c: 'c4', math: true, size: 38 });
                if (via) S.label(h.xTurn + 124, mid.y + 52, via, { size: 36, c: 'mute', preserveCase: true });
              }
            } else {
              waxWire(S, h.pts, { seed: 120 + h.i, beadAt: h.straight ? 0.5 : 0.5, bead: !h.straight });
              if (h.straight) {
                if (via) S.label(mid.x, mid.y - 52, via, { size: 40, font: 'hand', preserveCase: true });
                if (cue) S.math(mid.x, mid.y + 58, cue, { size: 38, c: 'c3' });
              } else {
                if (via) S.label(h.xTurn + 36, mid.y - 40, via, { size: 40, font: 'hand', anchor: 'start', preserveCase: true });
                if (cue) S.math(h.xTurn + 120, mid.y + 44, cue, { size: 38, c: 'c3' });
              }
            }
          };
          if (touchesActive) keep(S, drawHop); else drawHop();
        });
      },
    };
  };

  // ======================================================================================
  // GROUP 2 · form-blocks + blocks-op + blocks-bars
  // ======================================================================================
  // Pipeline band (top): image -> U-Net -> [seeds, embed] -> mask. Bottom-left: the op row. Bottom-right: bars.
  const PIPE = {
    image: { x: 110, y: 200, w: 240, h: 240 },
    unet: { x: 470, y: 200, w: 400, h: 240 },
    seeds: { x: 1010, y: 140, w: 160, h: 160 },
    embed: { x: 1010, y: 400, w: 160, h: 160 },
    mask: { x: 1330, y: 200, w: 240, h: 240 },
  };
  const cOf = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  function detail(S, kind, box, live, o) {
    o = o || {};
    S.g({ live }, () => {
      if (kind === 'unet') Ink.detail.unet(S, box, { q: 1, main: 'c1', seed: 3 });
      else Ink.detail[kind](S, box, { subject: 'cells', seed: 3, qb: 1, qin: 1, peaks: kind === 'map', main: 'c1', live, frameW: 'mark' });
    });
  }
  function pipeLinks(S, key, o) {
    o = o || {};
    const B = PIPE, pad = 20, k = key === 'B' ? 30 : pad;
    const arrow = (pts, i) => (key === 'C' ? waxWire(S, pts, { seed: 140 + i, h: 9, bead: false }) : inkArrow(S, pts, { c: 'ink', w: 5 }));
    const g = key === 'A' ? 24 : key === 'B' ? 18 : 0;   // A cards / B rail: start outside the plate padding
    const [ix, iy] = cOf(B.image), [ux, uy] = cOf(B.unet), [mx, my] = cOf(B.mask);
    arrow([[B.image.x + B.image.w + pad + g, iy], [B.unet.x - pad - g, uy]], 1);
    // fork: U-Net -> seeds / embed
    const fx = B.unet.x + B.unet.w + pad + g, sy = cOf(B.seeds)[1], ey = cOf(B.embed)[1];
    arrow([[fx, uy - 14], [fx + 40, uy - 14], [fx + 64, sy], [B.seeds.x - pad - g, sy]], 2);
    arrow([[fx, uy + 14], [fx + 40, uy + 14], [fx + 64, ey], [B.embed.x - pad - g, ey]], 3);
    // join: seeds / embed -> mask
    const jx = B.seeds.x + B.seeds.w + pad + g;
    arrow([[jx, sy], [B.mask.x - pad - g - 64, sy], [B.mask.x - pad - g - 30, my - 14], [B.mask.x - pad - g, my - 14]], 4);
    arrow([[jx, ey], [B.mask.x - pad - g - 64, ey], [B.mask.x - pad - g - 30, my + 14], [B.mask.x - pad - g, my + 14]], 5);
    void k; void ix; void ux; void mx;
  }

  // op glyphs (C): a small 4B pictogram per op symbol; unknown symbols fall back to their text.
  function opGlyph(S, sym, cx, cy, r) {
    const w = 6, s = r * 0.42;
    if (sym === '+') { S.line(cx - s, cy, cx + s, cy, { c: 'ink', w }); S.line(cx, cy - s, cx, cy + s, { c: 'ink', w }); return true; }
    if (sym === 'x') { const d = s * 0.78; S.line(cx - d, cy - d, cx + d, cy + d, { c: 'ink', w }); S.line(cx - d, cy + d, cx + d, cy - d, { c: 'ink', w }); return true; }
    if (/relu/i.test(sym)) { S.path([[cx - s * 1.1, cy + s * 0.55], [cx, cy + s * 0.55], [cx + s * 1.0, cy - s * 0.8]], { c: 'ink', w, wobble: 0.3 }); return true; }
    if (/softmax/i.test(sym)) {
      [0.35, 0.9, 0.55].forEach((v, j) => { const bx = cx - s + j * s * 0.75, bh = v * s * 1.6; S.rect(bx, cy + s * 0.7 - bh, s * 0.5, bh, { c: 'ink', w: 3, pen: '4b', fill: 'crayon', fc: 'c3' }); });
      return true;
    }
    return false;
  }
  const opTex = (t) => (t === 'x' ? '\\times' : t === '+' ? '+' : `\\mathrm{${t}}`);

  function opsRow(S, key) {
    const n = OPS.length, x0 = 160, dx = 210, cy = 800, r = 78, LIVE = 2;
    const hues = ['c1', 'c2', 'c4', 'c3'];
    if (key === 'B') S.plotBox(70, 680, 840, 250, { seed: 77 });
    if (key === 'A') S.label(70, 660, 'op', { size: 38, c: 'mute', anchor: 'start' });
    OPS.forEach((o, j) => {
      const cx = x0 + j * dx;
      if (j > 0) {
        const ax = cx - dx + r + 10, bx = cx - r - 10;
        if (key === 'C') waxWire(S, [[ax, cy], [bx, cy]], { seed: 160 + j, h: 7, bead: false });
        else inkArrow(S, [[ax + (key === 'B' ? 14 : 0), cy], [bx - (key === 'B' ? 14 : 0), cy]], { c: 'ink', w: 4.5 });
      }
      if (key === 'A') {
        // hollow 4B ring medallion in the op hue, ink symbol
        S.pip(cx, cy, r, { c: hues[j], filled: false, seed: 170 + j });
        S.math(cx, cy, opTex(o.text), { size: o.text.length > 4 ? 34 : 54 });
      } else if (key === 'B') {
        const live = j === LIVE ? 1 : undefined;
        S.tag(cx, cy, opTex(o.text), { c: hues[j], math: true, size: o.text.length > 4 ? 36 : 52, live, padX: o.text.length > 4 ? 10 : 30, padY: 18 });
      } else {
        // organic crayon blob + pictogram, name under
        const pts = Ink.riso.blobPts(cx, cy - 18, 60, 190 + j, 12);
        S.cell(pts, { c: hues[j], hollow: true, fillAlpha: 0.9, seed: 190 + j });
        if (!opGlyph(S, o.text, cx, cy - 18, 60)) S.math(cx, cy - 18, opTex(o.text), { size: 40 });
        S.label(cx, cy + 82, o.text === 'x' ? '×' : o.text, { size: 36, font: 'hand', preserveCase: true });
      }
    });
  }

  function barsPanel(S, key, bk, x, y, w, h, o) {
    o = o || {};
    const k = bk.names.length, maxV = Math.max(...bk.values), best = bk.values.indexOf(maxV), dec = decOf(bk.values);
    S.plotBox(x, y, w, h, { seed: o.seed || 88, live: o.live });
    const padT = 26, rowH = (h - padT * 2) / k, nameW = 104, valW = 92, bx = x + 22 + nameW, bw = w - 44 - nameW - valW - 12;
    bk.names.forEach((nm, j) => {
      const ry = y + padT + (j + 0.5) * rowH, isBest = j === best;
      const live = o.lightBest && isBest ? 1 : undefined;
      S.g({ live }, () => {
        S.label(x + 22, ry, nm, { size: 36, anchor: 'start', c: 'ink' });
        S.bar(bx, ry - 15, bw, 30, bk.values[j] / (o.scaleMax || maxV), { c: isBest ? 'c3' : (o.hue || 'c1'), ticks: false, live });
        S.label(x + w - 22, ry, fmt(bk.values[j], dec), { size: 36, anchor: 'end', font: 'num', c: isBest ? 'c3' : 'ink' });
      });
    });
    return { best };
  }

  P.blocksScene = function (key, name) {
    return {
      id: 'w3b-blocks-' + key, dur: 1, seed: 42, static: true,
      draw(S) {
        S.focus({ style: 'neon', dim: 0.45 });
        header(S, key, name, 'BLOCKS · OP · BARS');
        const B = PIPE, names = { image: 'image', unet: 'U-Net', seeds: 'seeds', embed: 'embed', mask: 'mask' };
        const order = ['image', 'unet', 'seeds', 'embed', 'mask'];
        const step = { image: 1, unet: 2, seeds: 3, embed: 3, mask: 4 };
        // ---- pipeline grounds ----
        if (key === 'A') order.forEach((id, i) => { const b = B[id]; S.plotBox(b.x - 16, b.y - 16, b.w + 32, b.h + 32, { seed: 20 + i }); });
        if (key === 'B') S.plotBox(80, 128, 1560, 484, { seed: 21 });
        // ---- pipeline blocks ----
        order.forEach((id) => {
          const b = B[id], live = undefined;
          if (key === 'B' && id === 'unet') S.plotBox(b.x - 14, b.y - 14, b.w + 28, b.h + 28, { seed: 23, live: 1, focusTok: 'c3' });
          detail(S, { image: 'image', unet: 'unet', seeds: 'map', embed: 'field', mask: 'mask' }[id], b, live);
        });
        pipeLinks(S, key);
        // ---- names ----
        order.forEach((id) => {
          const b = B[id], [cx] = cOf(b), small = id === 'seeds' || id === 'embed';
          const ny = small ? b.y + b.h + (key === 'A' ? 44 : 34) : b.y + b.h + (key === 'A' ? 54 : 46);
          const live = key === 'B' && id === 'unet' ? 1 : undefined;
          if (key === 'A') S.tag(cx, ny, names[id], { c: 'c1', size: 36, preserveCase: true });
          else if (key === 'B') S.g({ live }, () => S.label(cx, ny, names[id], { size: 38, preserveCase: true }));
          else S.label(cx, ny, names[id], { size: 38, font: 'hand', preserveCase: true });
          if (key === 'C' && id !== 'embed') {
            const mx = b.x - 32, my = id === 'seeds' ? (B.seeds.y + B.seeds.h + B.embed.y) / 2 : b.y - 30;   // corner badge; the fork's shared step sits between its two outputs (the fork's two outputs share one step)
            S.pip(mx, my, 26, { c: 'c2', seed: 30 + step[id] });
            S.label(mx, my, String(step[id]), { size: 34, font: 'num', c: 'paper' });
          }
        });
        // ---- op row ----
        opsRow(S, key);
        // ---- bars ----
        const [lg, pr] = BARS;
        if (key === 'A') {
          S.label(1166, 668, lg.name, { size: 38, c: 'mute' });
          S.label(1640, 668, pr.name, { size: 38, c: 'mute' });
          barsPanel(S, key, lg, 960, 704, 410, 316, { seed: 91 });
          barsPanel(S, key, pr, 1440, 704, 400, 316, { seed: 92, scaleMax: 1 });
          inkArrow(S, [[1384, 855], [1428, 855]], { c: 'ink', w: 4.5 });
        } else if (key === 'B') {
          S.g({}, () => {
            S.label(1166, 668, lg.name, { size: 38, c: 'mute' });
            S.label(1640, 668, pr.name, { size: 38, c: 'mute' });
            barsPanel(S, key, lg, 960, 704, 410, 316, { seed: 91, hue: 'c4' });
            barsPanel(S, key, pr, 1440, 704, 400, 316, { seed: 92, lightBest: true, scaleMax: 1 });
            inkArrow(S, [[1384, 855], [1428, 855]], { c: 'ink', w: 4.5 });
          });
        } else {
          // C: one plate; each row pairs the input bar (mute) with the output bar (hue) + a split bar that sums to 1
          S.plotBox(960, 650, 880, 380, { seed: 93 });
          const k = lg.names.length, best = pr.values.indexOf(Math.max(...pr.values));
          S.label(1290, 684, lg.name, { size: 36, c: 'mute' });
          S.label(1620, 684, pr.name, { size: 36, c: 'c1' });
          lg.names.forEach((nm, j) => {
            const ry = 740 + j * 58, isB = j === best;
            S.label(986, ry, nm, { size: 36, anchor: 'start', c: isB ? 'c3' : 'ink' });
            S.bar(1110, ry - 12, 300, 24, lg.values[j] / Math.max(...lg.values), { c: 'mute', ticks: false });
            S.bar(1460, ry - 12, 240, 24, pr.values[j], { c: isB ? 'c3' : 'c1', ticks: false });
            S.label(1816, ry, fmt(pr.values[j], 2), { size: 36, anchor: 'end', font: 'num', c: isB ? 'c3' : 'ink' });
          });
          waxWire(S, [[1420, 828], [1452, 828]], { seed: 99, h: 6, bead: false });
          const segs = pr.values.map((v, j) => ({ frac: v, c: j === best ? 'c3' : ['c1', 'c2', 'c4', 'c1'][j] }));
          S.bar(1110, 962, 520, 28, segs, { ticks: false });
          S.math(1730, 976, '\\textstyle\\sum = ' + fmt(pr.values.reduce((a, b) => a + b, 0), 2), { size: 36 });
        }
      },
    };
  };

  // ======================================================================================
  // GROUP 3 · whole-grid + tree-topdown
  // ======================================================================================
  // largest-remainder whole percents -> dot counts out of 100 (same rule the form uses)
  function dotCounts(parts) {
    const tot = parts.reduce((a, p) => a + p.value, 0), raw = parts.map((p) => (p.value / tot) * 100);
    const fl = raw.map(Math.floor); let left = 100 - fl.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
    return fl;
  }
  function wholeGrid(S, key) {
    const parts = WHOLE.parts, cnt = dotCounts(parts), fi = parts.findIndex((p) => p.name === WHOLE.focus);
    const hue = ['c2', 'c1', 'c4'];
    S.plotBox(80, 150, 890, 860, { seed: 51 });
    const G = 520, cell = G / 10, gx = key === 'C' ? 104 : 120, gy = key === 'C' ? 190 : 250;
    let k = 0;
    parts.forEach((p, i) => {
      const live = i === fi ? 1 : undefined;
      S.g({ live }, () => {
        for (let j = 0; j < cnt[i]; j++, k++) {
          const x = gx + cell * ((k % 10) + 0.5), y = gy + cell * (Math.floor(k / 10) + 0.5);
          if (key === 'B') S.cell(Ink.riso.blobPts(x, y, cell * 0.36, 300 + k, 9), { c: hue[i], seed: 300 + k });
          else S.pip(x, y, cell * 0.34, { c: hue[i], seed: 300 + k });
        }
      });
    });
    const rowY = (j) => gy + cell * (Math.floor(j / 10) + 0.5);
    const lx = gx + G + 30, dec = decOf(parts.map((p) => p.value));
    // label rows (two lines each); ice + groundwater share the last row, so spread them downward
    const ys = [rowY(45), rowY(97) - 70, rowY(99) + 80];
    if (key === 'C') {
      // share bar under the grid + key pills
      const segs = parts.map((p, i) => ({ frac: p.value / 100, c: hue[i], live: i === fi ? 1 : undefined }));
      S.bar(gx, gy + G + 40, G, 34, segs, { ticks: false });
      parts.forEach((p, i) => {
        const live = i === fi ? 1 : undefined, y = 250 + i * 150;
        S.g({ live }, () => {
          S.pip(lx + 16, y, 18, { c: hue[i], seed: 400 + i });
          S.label(lx + 44, y - 26, p.name, { size: 36, anchor: 'start', preserveCase: true });
          S.label(lx + 44, y + 26, fmt(p.value, dec) + '%', { size: 36, anchor: 'start', font: 'num', c: i === fi ? 'c3' : 'ink' });
        });
      });
      S.g({ live: 1 }, () => S.label(gx + G / 2, gy + G + 120, `${cnt[fi]} of 100 dots`, { size: 38, c: 'c3' }));
      return;
    }
    parts.forEach((p, i) => {
      const live = i === fi ? 1 : undefined;
      const first = cnt.slice(0, i).reduce((a, b) => a + b, 0), last = first + cnt[i] - 1;
      const dotX = gx + cell * ((last % 10) + 0.5) + cell * 0.42, dotY = (rowY(first) + rowY(last)) / 2;
      S.g(key === 'B' ? { dim: i === fi ? false : undefined } : { live }, () => {
        if (key === 'A') {
          S.line(dotX + 4, dotY, lx - 10, ys[i], { c: i === fi ? 'c3' : 'mute', w: 3 });
          S.label(lx, ys[i] - 24, p.name, { size: 38, anchor: 'start', preserveCase: true });
          S.label(lx, ys[i] + 26, fmt(p.value, dec) + '%', { size: 38, anchor: 'start', font: 'num', c: i === fi ? 'c3' : 'ink' });
        } else {
          S.line(dotX + 4, dotY, lx - 8, ys[i] - 26, { c: i === fi ? 'c3' : 'mute', w: 3 });
          const tw = p.name.length * 0.6 * 36 + 48;
          S.tag(lx + tw / 2, ys[i] - 26, p.name, { c: i === fi ? 'c3' : hue[i], size: 36, preserveCase: true, live });
          S.label(lx + 8, ys[i] + 34, fmt(p.value, dec) + '%', { size: 38, anchor: 'start', font: 'num', c: i === fi ? 'c3' : 'ink' });
        }
      });
    });
  }

  function treeTop(S, key) {
    const nodes = [];
    const walk = (n, depth, parent, pp) => {
      const i = nodes.length;
      nodes.push({ i, name: n.name, p: n.p, depth, parent, joint: (pp == null ? 1 : pp) * (n.p == null ? 1 : n.p), kids: [] });
      if (parent >= 0) nodes[parent].kids.push(i);
      (n.children || []).forEach((c) => walk(c, depth + 1, i, nodes[i].joint));
    };
    walk(TREE.root, 0, -1, null);
    const path = new Set(TREE.path.map((nm) => nodes.find((e) => e.name === nm).i));
    // positions: leaves evenly spaced, parents centred over kids
    const leaves = nodes.filter((e) => !e.kids.length), X0 = 1130, X1 = 1730;
    leaves.forEach((e, k) => { e.x = X0 + (k / (leaves.length - 1)) * (X1 - X0); });
    for (let d = 1; d >= 0; d--) nodes.filter((e) => e.depth === d && e.kids.length).forEach((e) => { e.x = e.kids.reduce((a, j) => a + nodes[j].x, 0) / e.kids.length; });
    const Y = [250, 520, 780];
    nodes.forEach((e) => { e.y = Y[e.depth]; });
    S.plotBox(1010, 150, 840, 860, { seed: 52 });
    const lit = key === 'B';
    const hit = nodes[[...path].pop()];
    // edges
    nodes.forEach((e) => {
      if (e.parent < 0) return;
      const pa = nodes[e.parent], on = path.has(e.i), t0 = 40 / (e.y - pa.y), t1 = 1 - 40 / (e.y - pa.y);
      const a = [pa.x + (e.x - pa.x) * t0, pa.y + (e.y - pa.y) * t0], b = [pa.x + (e.x - pa.x) * t1, pa.y + (e.y - pa.y) * t1];
      const live = lit && on ? 1 : undefined;
      S.g({ live, pen: '4b' }, () => {
        if (on && key === 'C') { S.crayon(ribbon([a, b], 11), { c: 'c3', seed: 500 + e.i, op: 0.85 }); S.line(a[0], a[1], b[0], b[1], { c: 'ink', w: 4.5 }); }
        else S.line(a[0], a[1], b[0], b[1], { c: on ? 'c3' : 'ink', w: on ? 'hero' : 'mark' });
      });
      // branch probability beside the edge middle
      const mx = (pa.x + e.x) / 2, my = (pa.y + e.y) / 2, side = e.x < pa.x ? -1 : 1, d = decOf([e.p]);
      const tx = mx + side * (e.depth === 1 ? 44 : 30), ty = my - 8;
      S.g({ dim: lit && on ? false : undefined }, () => {
        if (key === 'B') S.tag(tx + side * 34, ty, fmt(e.p, d), { c: on ? 'c3' : 'c4', size: 34, padX: 14, padY: 6, preserveCase: true });
        else S.label(tx, ty, fmt(e.p, d), { size: 36, font: 'num', anchor: side < 0 ? 'end' : 'start', c: on ? 'c3' : 'mute' });
      });
    });
    // nodes: straight Soft Pastel pills
    nodes.forEach((e) => {
      const on = path.has(e.i), live = lit && on && e.depth > 0 ? 1 : undefined;
      S.g({ dim: lit && on ? false : undefined }, () => S.tag(e.x, e.y, e.name, { c: on ? 'c3' : e.depth === 0 ? 'c2' : 'c1', size: 40, rot: 0, live, preserveCase: true }));
    });
    // leaf joint values
    leaves.forEach((e) => {
      const on = path.has(e.i), d = 2;
      S.g({ dim: lit && on ? false : undefined }, () => {
        if (key === 'C') {
          S.bar(e.x - 80, 856, 160, 22, e.joint, { c: on ? 'c3' : 'c1', ticks: false });
          S.label(e.x, 916, fmt(e.joint, d), { size: 36, font: 'num', c: on ? 'c3' : 'ink' });
        } else {
          S.label(e.x, 862, fmt(e.joint, d), { size: 36, font: 'num', c: on ? 'c3' : 'mute' });
        }
      });
    });
    // joint path product readout (stacked math, no slash)
    const factors = [...path].map((i) => nodes[i]).filter((e) => e.p != null);
    const tex = factors.map((e) => fmt(e.p, decOf([e.p]))).join(' \\times ') + ' = ' + fmt(hit.joint, 2);
    keep(S, () => {
      if (key === 'A') S.math(1430, 966, tex, { size: 40, c: 'c3' });
      else if (key === 'B') S.tag(1430, 962, tex, { c: 'c3', math: true, size: 40 });
      else S.math(1430, 972, tex, { size: 40, c: 'ink' });
    });
  }

  P.wholeTreeScene = function (key, name) {
    return {
      id: 'w3b-whole-tree-' + key, dur: 1, seed: 43, static: true,
      draw(S) {
        S.focus({ style: 'neon', dim: 0.45 });
        header(S, key, name, 'WHOLE GRID · TREE TOPDOWN');
        wholeGrid(S, key);
        if (key === 'B') treeTop(S, key); else S.g({ dim: false }, () => treeTop(S, key));
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
