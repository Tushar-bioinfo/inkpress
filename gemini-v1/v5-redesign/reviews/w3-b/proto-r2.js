// W3-B Stage 1, round 2 (NOT engine code). User feedback on round 1: too much in one scene, glows look poor,
// hard to tell what each figure teaches. Round 2 rules:
//   - one figure per scene (blocks split into pipeline / op / bars), big pictures, lots of air
//   - the figure's question (data.question) is the title; a numbered reading order where there is an order
//   - every stage says its result in plain words or a number derived from its own data (no domain words here)
//   - NO glow anywhere (S.focus style 'none'); emphasis = c3 ink + size; a fade is only used for "one step in focus"
// Optional caller text the forms would gain in Stage 2: flow steps[i].via (verb on the hop), blocks[i].note (what
// the block holds). Both are shown here with example values; the figure still reads without them.
(function (global) {
  'use strict';
  const P = (global.W3B2 = {});
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const fmt = (v, d) => Number(v).toFixed(d);
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const noGlow = (S) => S.focus({ style: 'none', dim: 0.4 });

  // ---------------- atlas data (+ optional caller text: via / note) ----------------
  const FLOW = {
    question: 'How do raw rows become a score?',
    steps: [
      { name: 'data', tile: { kind: 'table', cols: ['id', 'x', 'y'], rows: [[1, 12, 4.1], [2, -9, 0], [3, 18, 6.2], [4, 99, 0]] } },
      { name: 'clean', via: 'drop bad', tile: { kind: 'table', cols: ['id', 'x', 'y'], rows: [[1, 12, 4.1], [2, -9, 0], [3, 18, 6.2], [4, 99, 0]], cut: [1, 3] } },
      { name: 'split', via: '80 : 20', tile: { kind: 'tally', total: 10, lit: 2 } },
      { name: 'fit', via: 'train', tile: { kind: 'curve', y: [0.88, 0.62, 0.44, 0.31, 0.24, 0.19, 0.17, 0.16], y2: [0.91, 0.68, 0.50, 0.38, 0.32, 0.28, 0.27, 0.28], mark: 6 } },
      { name: 'score', via: 'eval', tile: { kind: 'line', min: 0, max: 1, marks: [0.86] } },
    ],
  };
  const BLOCKS = {
    question: 'How does a network find each cell?',
    blocks: [
      { kind: 'image', name: 'image', note: 'the input' },
      { kind: 'unet', name: 'U-Net', note: 'pixels in, maps out' },
      [{ kind: 'map', name: 'seeds', peaks: true, note: 'a peak per cell' }, { kind: 'field', name: 'embed', note: 'arrows to the peak' }],
      { kind: 'mask', name: 'mask', note: 'one colour per cell' },
    ],
  };
  const OPS = [{ kind: 'op', name: 'add', text: '+' }, { kind: 'op', name: 'mul', text: 'x' }, { kind: 'op', name: 'act', text: 'ReLU' }, { kind: 'op', name: 'norm', text: 'softmax' }];
  const BARS = [
    { kind: 'bars', name: 'logits', names: ['crow', 'fox', 'owl', 'hare'], values: [0.35, 0.88, 0.52, 0.19] },
    { kind: 'bars', name: 'probs', names: ['crow', 'fox', 'owl', 'hare'], values: [0.14, 0.58, 0.21, 0.07] },
  ];

  // ---------------- shared bits ----------------
  function title(S, text) {
    keep(S, () => S.label(110, 118, text, { size: 50, font: 'display', anchor: 'start', preserveCase: true }));
  }
  function inkArrow(S, pts, st) {
    S.g({ pen: '4b' }, () => {
      if (pts.length > 2) S.path(pts.slice(0, -1), st);
      S.arrow(...pts[pts.length - 2], ...pts[pts.length - 1], st);
    });
  }
  function uturn(ax, ay, bx, by, xTurn) {
    const r = Math.min(56, Math.abs(by - ay) * 0.25);
    const pts = [[ax, ay], [xTurn - r, ay]];
    for (let k = 1; k <= 6; k++) { const t = -Math.PI / 2 + (k / 6) * (Math.PI / 2); pts.push([xTurn - r + r * Math.cos(t), ay + r + r * Math.sin(t)]); }
    pts.push([xTurn, by - r]);
    for (let k = 1; k <= 6; k++) { const t = (k / 6) * (Math.PI / 2); pts.push([xTurn - r + r * Math.cos(t), by - r + r * Math.sin(t)]); }
    pts.push([bx, by]);
    return pts;
  }

  // engine tiles for table / curve; tally + line redrawn from the same fields (the engine tiles carry 11
  // small-shape-offset reg violations: engine/tiles-core.js, outside W3-B's files).
  function tile(S, t, cx, cy, T, o) {
    o = o || {};
    if (t.kind === 'tally') return tallyPic(S, t, cx, cy, T);
    if (t.kind === 'line') return linePic(S, t, cx, cy, T);
    const def = Ink.tile(t.kind);
    const f = {}; Object.keys(t).forEach((k) => { if (k !== 'kind') f[k] = t[k]; });
    const fields = def.preset ? Object.assign({}, def.preset, f) : f;
    const nums = def.nums ? def.nums(fields) : {};
    const ctx = {
      subject: null, main: 'c1', minFont: 36, index: o.i || 0,
      val: (id, vx, vy, vo) => {
        const n = nums[id]; if (!n) return null;
        const v = vo || {}, dec = v.dec != null ? v.dec : (n.dec != null ? n.dec : 2);
        const raw = Number(n.value), s = (raw < 0 ? '−' : '') + fmt(Math.abs(raw), dec);
        return S.label(vx, vy, s, Object.assign({ font: 'num', preserveCase: true }, v));
      },
    };
    S.g({ x: cx, y: cy }, () => def.draw(S, fields, T, 1, ctx));
  }
  function tallyPic(S, f, cx, cy, T) {
    const n = f.total, lit = f.lit || 0, cols = Math.min(5, n), rows = Math.ceil(n / cols), r = T * 0.08, gap = T * 0.2;
    const y0 = cy - T / 2 + T * 0.2;
    for (let k = 0; k < n; k++) {
      const c = k % cols, rr = Math.floor(k / cols);
      S.pip(cx + (c - (cols - 1) / 2) * gap, y0 + rr * gap, r, { c: k >= n - lit ? 'c3' : 'c4', filled: k >= n - lit, seed: 700 + k });
    }
    void rows;
  }
  function linePic(S, f, cx, cy, T) {
    const W = 1.5 * T, x0 = cx - W / 2 + 24, x1 = cx + W / 2 - 24, y = cy + 20, d = decOf([f.min, f.max]);
    const X = (v) => x0 + ((v - f.min) / (f.max - f.min || 1)) * (x1 - x0);
    S.g({ pen: '4b' }, () => {
      S.line(x0, y, x1, y, { c: 'ink', w: 6 });
      [x0, x1].forEach((x) => S.line(x, y - 14, x, y + 14, { c: 'ink', w: 4 }));
      S.label(x0, y + 46, fmt(f.min, d), { size: 38, font: 'num' });
      S.label(x1, y + 46, fmt(f.max, d), { size: 38, font: 'num' });
      (f.marks || []).forEach((m, i) => {
        const mx = X(m);
        S.line(mx, y, mx, y - 52, { c: 'ink', w: 4 });
        S.pip(mx, y - 66, 16, { c: 'c3', seed: 760 + i });
      });
    });
  }

  // =====================================================================================
  // GROUP 1 · flow / snake
  // =====================================================================================
  // Every stage: "n · name" above, picture, its RESULT under it (derived from its own fields).
  //   A · VERB ON THE ARROW   caller verb in a Soft Pastel pill on each hop; result line under each stage
  //   B · CAPTION UNDER STAGE no text on arrows; under each stage the verb (hand, c2) then the result
  //   C · ONE HOP IN FOCUS    A's layout, one hop at full strength with its before -> after, the rest fades 0.4
  const FT = 210;
  const ROWY = [330, 770];
  const AT = [{ x: 270, r: 0 }, { x: 850, r: 0 }, { x: 1410, r: 0 }, { x: 1410, r: 1 }, { x: 780, r: 1 }];
  function result(step, i, steps) {
    const t = step.tile;
    if (t.kind === 'table') {
      const n = t.rows.length, cut = Array.isArray(t.cut) ? t.cut.length : 0;
      return { text: cut ? `${n - cut} rows kept` : `${n} rows` };
    }
    if (t.kind === 'tally') return { text: `${t.lit || 0} of ${t.total}` };
    if (t.kind === 'curve') { const d = decOf(t.y); return { math: `${fmt(t.y[0], d)} \\to ${fmt(t.y[t.y.length - 1], d)}` }; }
    if (t.kind === 'line') { const m = (t.marks || [])[0]; return { num: m, last: i === steps.length - 1 }; }
    return { text: '' };
  }
  function drawResult(S, r, x, y, o) {
    o = o || {};
    if (r.math) return S.math(x, y, r.math, { size: 40, c: 'ink' });
    if (r.num != null) return S.label(x, y + (r.last ? 4 : 0), fmt(r.num, decOf([r.num])), { size: r.big || (r.last ? 60 : 40), font: 'num', c: r.last ? 'c3' : 'ink' });
    return S.label(x, y, r.text, { size: 40, font: 'hand', preserveCase: true, c: o.c || 'ink' });
  }
  function flowGeom(dy) {
    const st = FLOW.steps;
    const at = AT.map((a, i) => {
      const def = Ink.tile(st[i].tile.kind);
      return { x: a.x, y: ROWY[a.r] + (dy || 0), row: a.r, w: (def.w || 1) * FT, h: (def.h || 1) * FT };
    });
    const hops = [];
    for (let i = 1; i < st.length; i++) {
      const a = at[i - 1], b = at[i], pad = 26;
      if (a.row === b.row) {
        const d = Math.sign(b.x - a.x);
        hops.push({ i, straight: true, pts: [[a.x + d * (a.w / 2 + pad), a.y], [b.x - d * (b.w / 2 + pad), b.y]] });
      } else {
        const xT = Math.max(a.x + a.w / 2, b.x + b.w / 2) + 84;
        hops.push({ i, straight: false, xTurn: xT, pts: uturn(a.x + a.w / 2 + pad, a.y, b.x + b.w / 2 + pad, b.y, xT) });
      }
    }
    return { st, at, hops };
  }

  P.flowScene = function (key) {
    return {
      id: 'w3b2-flow-' + key, dur: 1, seed: 41, static: true,
      draw(S) {
        noGlow(S);
        const DY = key === 'B' ? 0 : 24, G = flowGeom(DY), st = G.st, ACTIVE = 1;   // C: the hop into stage 1 (data -> clean)
        const lit = (i) => key === 'C' && (i === ACTIVE || i === ACTIVE - 1);
        if (key === 'C') keep(S, () => S.label(1810, 118, `step ${ACTIVE} of ${G.hops.length}`, { size: 38, anchor: 'end', c: 'mute', font: 'hand', preserveCase: true }));
        G.at.forEach((g, i) => {
          const s = st[i], live = lit(i) ? 1 : undefined;
          const rowTop = g.y - FT / 2, rowBot = g.y + FT / 2;
          S.g({ live }, () => {
            S.label(g.x, rowTop - 40, `${i + 1} · ${s.name}`, { size: 42 });
            if (s.tile.kind === 'curve') S.plotBox(g.x - g.w / 2 - 14, g.y - g.h / 2 - 14, g.w + 28, g.h + 28, { seed: 60 + i });
            tile(S, s.tile, g.x, g.y, FT, { i });
            const r = result(s, i, st);
            if (key === 'B' && s.via) {
              S.label(g.x, rowBot + (r.last ? 34 : 40), s.via, { size: 38, font: 'hand', c: 'c2', preserveCase: true });
              drawResult(S, Object.assign({}, r, { big: r.last ? 52 : undefined }), g.x, rowBot + (r.last ? 96 : 92));
            } else {
              drawResult(S, r, g.x, rowBot + (key === 'B' ? 64 : 48));
            }
          });
        });
        G.hops.forEach((h) => {
          const dst = st[h.i], live = key === 'C' && h.i === ACTIVE ? 1 : undefined;
          const mid = h.straight ? { x: (h.pts[0][0] + h.pts[1][0]) / 2, y: h.pts[0][1] } : { x: h.xTurn, y: (h.pts[0][1] + h.pts[h.pts.length - 1][1]) / 2 };
          S.g({ live }, () => {
            inkArrow(S, h.pts, { c: live ? 'c3' : 'ink', w: live ? 7 : 5 });
            if (key === 'B' || !dst.via) return;
            if (h.straight) S.tag(mid.x, mid.y - 58, dst.via, { c: live ? 'c3' : 'c1', size: 38, preserveCase: true });
            else S.tag(h.xTurn + 28 + (dst.via.length * 0.62 * 38 + 48) / 2, mid.y, dst.via, { c: 'c1', size: 38, preserveCase: true });
            if (live) {
              // before -> after of the focused hop, from the two stages' own data
              const a = st[h.i - 1].tile, b = dst.tile;
              if (a.kind === 'table' && b.kind === 'table') {
                const na = a.rows.length - (a.cut || []).length, nb = b.rows.length - (b.cut || []).length;
                S.math(mid.x, mid.y + 64, `${na} \\to ${nb}`, { size: 46, c: 'c3' });
              }
            }
          });
        });
      },
    };
  };

  // =====================================================================================
  // GROUP 2 · blocks pipeline (form-blocks)
  // =====================================================================================
  //   A · PICTURES + NAMES      the detail pictures large, name under each, plain 4B arrows (fork + join)
  //   B · NUMBERED + NOTES      A + reading order (1..4, the fork's two outputs share a step) + the caller note
  //   C · FOLLOW ONE CELL       B + the same c3 pointer above one object in image, seeds, embed and mask
  const BX0 = {
    image: { x: 100, y: 300, w: 300, h: 300 },
    unet: { x: 500, y: 300, w: 440, h: 300 },
    seeds: { x: 1070, y: 180, w: 220, h: 220 },
    embed: { x: 1070, y: 560, w: 220, h: 220 },
    mask: { x: 1460, y: 300, w: 300, h: 300 },
  };
  const KIND = { image: 'image', unet: 'unet', seeds: 'map', embed: 'field', mask: 'mask' };
  function blockOf(id) {
    const flat = []; BLOCKS.blocks.forEach((b) => (Array.isArray(b) ? b.forEach((c) => flat.push(c)) : flat.push(b)));
    return flat.find((b) => b.kind === KIND[id]);
  }
  P.pipeScene = function (key) {
    return {
      id: 'w3b2-pipe-' + key, dur: 1, seed: 42, static: true,
      draw(S) {
        noGlow(S);
        const dx = 960 - (100 + 1760) / 2, dy = 540 - (180 + (key === 'A' ? 843 : 909)) / 2;
        const BX = {}; Object.keys(BX0).forEach((id) => { const b = BX0[id]; BX[id] = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }; });
        const parts = {};
        Object.keys(BX).forEach((id) => {
          const b = BX[id];
          if (id === 'unet') parts[id] = Ink.detail.unet(S, b, { q: 1, main: 'c1', seed: 3 });
          else parts[id] = Ink.detail[KIND[id]](S, b, { subject: 'cells', seed: 3, qb: 1, qin: 1, peaks: id === 'seeds', main: 'c1', frameW: 'mark' });
        });
        // arrows: image -> U-Net -> fork -> seeds / embed -> join -> mask
        const pad = 22, c = (b) => [b.x + b.w / 2, b.y + b.h / 2];
        const [, iy] = c(BX.image), [, uy] = c(BX.unet), [, sy] = c(BX.seeds), [, ey] = c(BX.embed), [, my] = c(BX.mask);
        inkArrow(S, [[BX.image.x + BX.image.w + pad, iy], [BX.unet.x - pad, uy]], { c: 'ink', w: 5 });
        const fx = BX.unet.x + BX.unet.w + pad, gx = BX.seeds.x - pad;
        inkArrow(S, [[fx, uy - 16], [fx + 30, uy - 16], [gx - 34, sy], [gx, sy]], { c: 'ink', w: 5 });
        inkArrow(S, [[fx, uy + 16], [fx + 30, uy + 16], [gx - 34, ey], [gx, ey]], { c: 'ink', w: 5 });
        const jx = BX.seeds.x + BX.seeds.w + pad, kx = BX.mask.x - pad;
        inkArrow(S, [[jx, sy], [jx + 34, sy], [kx - 30, my - 16], [kx, my - 16]], { c: 'ink', w: 5 });
        inkArrow(S, [[jx, ey], [jx + 34, ey], [kx - 30, my + 16], [kx, my + 16]], { c: 'ink', w: 5 });
        // names (+ step numbers and notes)
        const step = { image: 1, unet: 2, seeds: 3, embed: 3, mask: 4 };
        Object.keys(BX).forEach((id) => {
          const b = BX[id], blk = blockOf(id), x = b.x + b.w / 2, y = b.y + b.h + 42;
          S.label(x, y, key === 'A' ? blk.name : `${step[id]} · ${blk.name}`, { size: 42, preserveCase: true });
          if (key !== 'A' && blk.note) S.label(x, y + 48, blk.note, { size: 36, font: 'hand', c: 'c2', preserveCase: true });
        });
        if (key === 'C') {
          // one object, same pointer in every picture that shows it (parts share ids across the specimen)
          const ids = ['image', 'seeds', 'embed', 'mask'].map((id) => parts[id] && parts[id].parts ? parts[id].parts : {});
          const common = Object.keys(ids[0]).filter((k) => ids.every((p) => p[k] && Number.isFinite(p[k].cx)) && /cell|obj|\d/.test(k));
          const pick = common.sort((a, b) => ids[3][a].cy - ids[3][b].cy)[0];
          if (pick) keep(S, () => ['image', 'seeds', 'embed', 'mask'].forEach((id, j) => {
            const p = ids[j][pick], x = p.cx, y = p.cy - (p.r || 18) - 6;
            S.poly([[x - 15, y - 26], [x + 15, y - 26], [x, y]], { c: 'ink', fc: 'c3', fill: 'crayon', pen: '4b', w: 3 });
          }));
        }
      },
    };
  };

  // =====================================================================================
  // GROUP 3 · blocks kind "op"
  // =====================================================================================
  // A chain in -> + -> x -> ReLU -> softmax -> out; the symbol is the node, the caller's name sits under it.
  //   A · PASTEL DISC     Soft Pastel round body (tag stock), ink symbol
  //   B · GROUNDED CHIP   small S.plotBox square per op, ink symbol, name inside under the symbol
  //   C · PICTOGRAM DISC  pastel disc with a 4B picture of what the op does; the symbol text under it
  const opTex = (t) => (t === 'x' ? '\\times' : t === '+' ? '+' : `\\mathrm{${t}}`);
  const HUES = ['c1', 'c2', 'c4', 'c3'];
  // the symbol itself, drawn large: 4B strokes for + and x, KaTeX for named functions
  function opSymbol(S, sym, cx, cy, r, size) {
    const s = r * 0.36, w = 8;
    if (sym === '+') return S.g({ pen: '4b' }, () => { S.line(cx - s, cy, cx + s, cy, { c: 'ink', w }); S.line(cx, cy - s, cx, cy + s, { c: 'ink', w }); });
    if (sym === 'x') { const d = s * 0.74; return S.g({ pen: '4b' }, () => { S.line(cx - d, cy - d, cx + d, cy + d, { c: 'ink', w }); S.line(cx - d, cy + d, cx + d, cy - d, { c: 'ink', w }); }); }
    return S.math(cx, cy, opTex(sym), { size });
  }
  function opGlyph(S, sym, cx, cy, r) {
    const w = 7, s = r * 0.42;
    S.g({ pen: '4b' }, () => {
      if (sym === '+') { S.line(cx - s, cy, cx + s, cy, { c: 'ink', w }); S.line(cx, cy - s, cx, cy + s, { c: 'ink', w }); return; }
      if (sym === 'x') { const d = s * 0.75; S.line(cx - d, cy - d, cx + d, cy + d, { c: 'ink', w }); S.line(cx - d, cy + d, cx + d, cy - d, { c: 'ink', w }); return; }
      if (/relu/i.test(sym)) { S.path([[cx - s * 1.15, cy + s * 0.5], [cx, cy + s * 0.5], [cx + s * 1.0, cy - s * 0.85]], { c: 'ink', w }); S.line(cx - s * 1.2, cy + s * 0.5 + 12, cx + s * 1.1, cy + s * 0.5 + 12, { c: 'mute', w: 3 }); return; }
      if (/softmax/i.test(sym)) {
        [0.3, 1, 0.5].forEach((v, j) => { const bw = s * 0.48, bx = cx - s * 1.05 + j * s * 0.78, bh = v * s * 1.5; S.rect(bx, cy + s * 0.7 - bh, bw, bh, { c: 'ink', w: 3, pen: '4b', fill: 'crayon', fc: 'c3' }); });
        return;
      }
      S.math(cx, cy, opTex(sym), { size: 44 });
    });
  }
  P.opScene = function (key) {
    return {
      id: 'w3b2-op-' + key, dur: 1, seed: 43, static: true,
      draw(S) {
        noGlow(S);
        const n = OPS.length, cy = 500, x0 = 380, dx = 390, r = 128;
        const xs = OPS.map((_, j) => x0 + j * dx);
        // in / out stubs + links
        inkArrow(S, [[110, cy], [xs[0] - r - 22, cy]], { c: 'ink', w: 5 });
        for (let j = 1; j < n; j++) inkArrow(S, [[xs[j - 1] + r + 22, cy], [xs[j] - r - 22, cy]], { c: 'ink', w: 5 });
        inkArrow(S, [[xs[n - 1] + r + 22, cy], [1820, cy]], { c: 'ink', w: 5 });
        OPS.forEach((o, j) => {
          const cx = xs[j];
          if (key === 'A') {
            S.tagBody({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, { c: HUES[j], padX: 0, padY: 0, r });
            opSymbol(S, o.text, cx, cy, r, o.text.length > 5 ? 44 : 54);
            S.label(cx, cy + r + 60, o.name, { size: 44 });
          } else if (key === 'B') {
            S.plotBox(cx - r, cy - r, 2 * r, 2 * r, { seed: 50 + j });
            opSymbol(S, o.text, cx, cy - 26, r * 0.9, o.text.length > 5 ? 40 : 50);
            S.label(cx, cy + 74, o.name, { size: 38, c: 'mute' });
          } else {
            S.tagBody({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, { c: HUES[j], padX: 0, padY: 0, r });
            opGlyph(S, o.text, cx, cy, r);
            S.math(cx, cy + r + 58, opTex(o.text), { size: 48 });
            S.label(cx, cy + r + 122, o.name, { size: 38, c: 'mute' });
          }
        });
      },
    };
  };

  // =====================================================================================
  // GROUP 4 · blocks kind "bars" (logits -> probs)
  // =====================================================================================
  //   A · SIDE BY SIDE    two grounded plates, same rows and same 0..1 scale, the top row in c3, the sum under each
  //   B · BACK TO BACK    one plate, names down the middle, inputs grow left and outputs grow right, sums under
  //   C · ROWS -> WHOLE   input rows in class colours on the left; the outputs as ONE stacked whole on the right
  //                       (same colours), its total printed at the top
  const sumOf = (vs) => vs.reduce((a, b) => a + b, 0);
  P.barsScene = function (key) {
    return {
      id: 'w3b2-bars-' + key, dur: 1, seed: 44, static: true,
      draw(S) {
        noGlow(S);
        const [lg, pr] = BARS, k = lg.names.length, best = pr.values.indexOf(Math.max(...pr.values));
        const dec = decOf(lg.values.concat(pr.values));
        if (key === 'A') {
          const panel = (bk, x) => {
            S.label(x + 330, 200, bk.name, { size: 46 });
            S.plotBox(x, 250, 660, 560, { seed: x });
            bk.names.forEach((nm, j) => {
              const ry = 330 + j * 132, b = j === best;
              S.label(x + 36, ry, nm, { size: 42, anchor: 'start', c: b ? 'c3' : 'ink' });
              S.bar(x + 190, ry - 22, 320, 44, bk.values[j], { c: b ? 'c3' : 'c1', ticks: false });
              S.label(x + 628, ry, fmt(bk.values[j], dec), { size: 42, anchor: 'end', font: 'num', c: b ? 'c3' : 'ink' });
            });
            S.math(x + 330, 880, `\\textstyle\\sum = ${fmt(sumOf(bk.values), 2)}`, { size: 44 });
          };
          panel(lg, 160);
          panel(pr, 1100);
          inkArrow(S, [[846, 530], [1074, 530]], { c: 'ink', w: 6 });
        } else if (key === 'B') {
          S.plotBox(150, 250, 1620, 580, { seed: 61 });
          const cx = 960, half = 520, nameW = 120;
          S.label(cx - nameW - half / 2, 200, lg.name, { size: 46 });
          S.label(cx + nameW + half / 2, 200, pr.name, { size: 46 });
          lg.names.forEach((nm, j) => {
            const ry = 340 + j * 130, b = j === best;
            S.label(cx, ry, nm, { size: 42, c: b ? 'c3' : 'ink' });
            const vl = lg.values[j], vr = pr.values[j];
            // S.bar only grows left -> right: the mirrored input bar is a faint track + a crayon fill anchored at the names
            { const xr = cx - nameW, xl = xr - vl * half;
              S.rect(xr - half, ry - 22, half, 44, { c: 'mute', fc: 'mute', fill: 'solid', fillAlpha: 0.1, w: 0, off: false });
              S.crayon([[xl, ry - 22], [xr, ry - 22], [xr, ry + 22], [xl, ry + 22]], { c: b ? 'c3' : 'c4', seed: 820 + j, op: 1 }); }
            S.bar(cx + nameW, ry - 22, half, 44, vr, { c: b ? 'c3' : 'c1', ticks: false });
            S.label(cx - nameW - vl * half - 18, ry, fmt(vl, dec), { size: 40, anchor: 'end', font: 'num', c: b ? 'c3' : 'ink' });
            S.label(cx + nameW + vr * half + 18, ry, fmt(vr, dec), { size: 40, anchor: 'start', font: 'num', c: b ? 'c3' : 'ink' });
          });
          S.math(cx - nameW - half / 2, 900, `\\textstyle\\sum = ${fmt(sumOf(lg.values), 2)}`, { size: 44 });
          S.math(cx + nameW + half / 2, 900, `\\textstyle\\sum = ${fmt(sumOf(pr.values), 2)}`, { size: 44 });
        } else {
          const cat = ['cat1', 'cat2', 'cat3', 'cat4'];
          S.label(500, 200, lg.name, { size: 46 });
          S.plotBox(160, 250, 680, 580, { seed: 71 });
          lg.names.forEach((nm, j) => {
            const ry = 330 + j * 132;
            S.label(196, ry, nm, { size: 42, anchor: 'start' });
            S.bar(350, ry - 22, 320, 44, lg.values[j], { c: cat[j], ticks: false });
            S.label(808, ry, fmt(lg.values[j], dec), { size: 42, anchor: 'end', font: 'num' });
          });
          inkArrow(S, [[866, 540], [1090, 540]], { c: 'ink', w: 6 });
          // one whole: a vertical stack, bottom -> top in row order, 600 px = 1
          const bx = 1170, bw = 110, yb = 850, H = 600;
          S.label(bx + bw / 2 + 150, 200, pr.name, { size: 46 });
          S.plotBox(bx - 40, 230, 650, 660, { seed: 72 });
          let a0 = 0;
          pr.values.forEach((v, j) => {
            const y1 = yb - a0 * H, y0 = yb - (a0 + v) * H; a0 += v;
            S.crayon([[bx, y0], [bx + bw, y0], [bx + bw, y1], [bx, y1]], { c: cat[j], seed: 780 + j });
            if (j) S.line(bx, y1, bx + bw, y1, { c: 'ink', w: 3, wobble: 0 });
          });
          S.rect(bx, yb - H, bw, H, { c: 'ink', w: 5, pen: '4b' });
          let acc = 0;
          pr.names.forEach((nm, j) => {
            const v = pr.values[j], yc = yb - (acc + v / 2) * H; acc += v;
            S.line(bx + bw + 8, yc, bx + bw + 40, yc, { c: 'mute', w: 3 });
            S.label(bx + bw + 52, yc, nm, { size: 40, anchor: 'start' });
            S.label(bx + bw + 370, yc, fmt(v, dec), { size: 40, anchor: 'end', font: 'num', c: j === best ? 'c3' : 'ink' });
          });
          S.math(bx + bw / 2 + 150, 940, `\\textstyle\\sum = ${fmt(sumOf(pr.values), 2)}`, { size: 44 });
        }
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
