// W4-B Stage 1 prototype layer (NOT engine code). Three candidate V5 treatments (A / B / C) for the
// split attention flagships (attentionScores, attentionMap, composed attentionGeometry) and for convWindow.
// Every drawer is box-driven (draw(S, box, data, opts)) so the composed wrapper is a real delegation, the same
// shape Stage 2 will use inside Ink.comp. Palette tokens only, seeded, no filters, no domain text inside the
// drawers: every name / header / label comes from the DATA objects below, as an agent would pass them.
(function (global) {
  'use strict';
  const P = (global.W4B = {});
  const M = () => Ink.micro;
  const WITHIN = { x: 74, y: 74, w: 1772, h: 932 };
  const STAGE_BOX = { x: 130, y: 130, w: 1660, h: 820 };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const MINUS = '−';
  const fmt = (v, d) => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d);
  const sgn = (v, d) => (v > 0 ? '+' : '') + fmt(v, d);
  const dark = (S) => Boolean(S.pal && S.pal.dark);
  const frame = (S) => { M().beginFrame(S, { within: WITHIN }); S.focus({ style: 'neon', dim: 0.45 }); };
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const lit = (S, fn) => S.g({ live: 1 }, fn);
  // round 2: softer C1 glow (ladder strength 0.35 instead of 1) and lighter tag pills
  const SOFT = 0.35;
  const soft = (S, fn) => S.g({ live: SOFT }, fn);
  function softTag(S, x, y, str, o) {
    const b = S.tag(x, y, str, Object.assign({}, o, { a: 0, live: undefined }));   // measure only
    const pad = { x: o.padX != null ? o.padX : 24, y: o.padY != null ? o.padY : 10 };
    S.tagBody({ x: b.x + pad.x, y: b.y + pad.y, w: b.w - 2 * pad.x, h: b.h - 2 * pad.y }, { c: o.c, a: dark(S) ? 1 : (o.fillA != null ? o.fillA : 0.6), live: o.live || 0 });
    keep(S, () => (o.math ? S.math(x, y, str, { size: o.size, c: 'ink' }) : S.label(x, y, str, { size: o.size, font: 'label', c: 'ink', preserveCase: o.preserveCase })));
    return b;
  }
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }
  const inset = (b, p) => ({ x: b.x + p, y: b.y + p, w: b.w - 2 * p, h: b.h - 2 * p });
  // card = grounded Soft Pastel stock (never a flat paper card); returns the inner content box
  const card = (S, b, seed, o) => { S.plotBox(b.x, b.y, b.w, b.h, Object.assign({ seed }, o || {})); return inset(b, 28); };
  const arrowR = (S, x0, x1, y, c) => M().bluntArrow(S, [[x0, y], [x1, y]], { c: c || 'mute', w: 'mark' });

  // ======================================================================================
  // DEMO DATA (agent-facing parameters; drawers read names / headers only from here)
  // ======================================================================================
  const ATT = {
    q: [1.2, 0.4],
    K: [[1.0, 0.2], [0.2, 1.4], [-0.8, 0.6]],
    V: [[0.9, 0.1], [-0.4, 0.8], [0.2, -0.6]],
    queryLabel: '\\mathbf{q}',
    keyLabels: ['\\mathbf{k}_1', '\\mathbf{k}_2', '\\mathbf{k}_3'],
    valueLabels: ['\\mathbf{v}_1', '\\mathbf{v}_2', '\\mathbf{v}_3'],
    outLabel: '\\mathbf{y}',
    columnLabels: {
      raw: '\\mathbf{q}\\cdot\\mathbf{k}_i',
      scaled: '\\dfrac{\\mathbf{q}\\cdot\\mathbf{k}_i}{\\sqrt{d}}',
      weights: 'w_i',
    },
    ops: { scale: '\\times\\dfrac{1}{\\sqrt{d}}', softmax: '\\mathrm{softmax}' },
    formula: 'w_i=\\mathrm{softmax}_i\\!\\left(\\dfrac{\\mathbf{q}\\cdot\\mathbf{k}_i}{\\sqrt{d}}\\right)',
    blendFormula: '\\mathbf{y}=\\sum_i w_i\\,\\mathbf{v}_i',
    shadowLabel: '\\mathbf{k}_i\\cdot\\hat{\\mathbf{q}}',
  };
  const ROLE = { q: 'c1', k: 'c4', v: 'c2', out: 'c3' };

  function attn(D) {
    const q = D.q, dk = D.dk || q.length, inv = 1 / Math.sqrt(dk);
    const raw = D.K.map((k) => k.reduce((s, kv, j) => s + kv * q[j], 0));
    const scaled = raw.map((s) => s * inv);
    const mx = Math.max(...scaled), ex = scaled.map((s) => Math.exp(s - mx)), Z = ex.reduce((a, b) => a + b, 0);
    const w = ex.map((e) => e / Z);
    const chain = [[0, 0]];
    let cx = 0, cy = 0;
    D.V.forEach((v, i) => { cx += w[i] * v[0]; cy += w[i] * v[1]; chain.push([cx, cy]); });
    let best = 0;
    w.forEach((v, i) => { if (v > w[best]) best = i; });
    const qn = Math.hypot(q[0], q[1]) || 1, qh = [q[0] / qn, q[1] / qn];
    const shadow = D.K.map((k) => k[0] * qh[0] + k[1] * qh[1]);
    return { q, K: D.K, V: D.V, dk, raw, scaled, w, chain, y: [cx, cy], best, qh, shadow };
  }
  P.attn = attn;

  // ======================================================================================
  // attentionScores  ·  draw(S, box, D, { parts: ['raw','scaled','weights'], showFormula, key })
  // ======================================================================================
  function scoresLedger(S, box, D, o) {
    // A · LEDGER: one S.table (tab-row rules on its own ground), math headers, plain numbers, weight gauges
    const m = attn(D), n = m.raw.length, parts = o.parts || ['raw', 'scaled', 'weights'];
    const big = box.h > 600;
    const fH = o.showFormula !== false ? (big ? 150 : 0) : 0;
    const rowH = clamp((box.h - fH) / (n + 1), 104, 130), headH = rowH;
    const keyW = big ? 170 : 130;
    const numW = big ? 290 : 190;
    const cols = [{ k: 'key', w: keyW }];
    if (parts.includes('raw')) cols.push({ k: 'raw', w: numW });
    if (parts.includes('scaled')) cols.push({ k: 'scaled', w: numW });
    if (parts.includes('weights')) cols.push({ k: 'weights', w: Math.max(260, box.w - keyW - numW * (cols.length - 1)) });
    const W = cols.reduce((s, c) => s + c.w, 0), H = headH + rowH * n;
    const x0 = Math.round(box.x + (box.w - W) / 2), y0 = Math.round(box.y + fH + (box.h - fH - H) / 2);
    if (fH) keep(S, () => {
      S.math(box.x + box.w / 2 - 70, box.y + fH / 2 - 6, D.formula, { size: 54, c: 'ink' });
      S.tag(box.x + box.w / 2 + 330, box.y + fH / 2 - 6, `d=${m.dk}`, { math: true, c: ROLE.k, size: 48 });
    });
    // header row = its own taller band: draw the table on the body rows and the header above it
    const T = S.table({ x: x0, y: y0 + headH - rowH, rows: n + 1, cols: cols.length, colW: cols.map((c) => c.w), rowH, header: true, rowTok: false, seed: 81, cell: () => null });
    const xs = []; cols.reduce((acc, c, j) => { xs[j] = acc; return acc + c.w; }, x0);
    keep(S, () => cols.forEach((c, j) => {
      if (c.k === 'key') return;
      S.math(xs[j] + c.w / 2, y0 + headH / 2, D.columnLabels[c.k], { size: big ? 48 : 44, c: 'ink' });
    }));
    const wMax = Math.max(...m.w);
    for (let i = 0; i < n; i++) {
      const y = y0 + headH + rowH * (i + 0.5), win = i === m.best;
      const row = () => cols.forEach((c, j) => {
        const x = xs[j];
        if (c.k === 'key') {
          S.pip(x + 34, y, 11, { c: ROLE.k, filled: win, seed: 300 + i });
          S.math(x + 60, y, D.keyLabels[i], { size: 50, c: 'ink', anchor: 'start' });
        } else if (c.k === 'weights') {
          const bw = c.w - 170;
          S.bar(x + 26, y - 17, bw, 34, m.w[i], { c: win ? ROLE.out : ROLE.q, ticks: false, live: win ? 1 : undefined });
          S.label(x + 26 + bw + 22, y, m.w[i].toFixed(2), { size: 42, font: 'num', anchor: 'start', preserveCase: true, c: 'ink', live: win ? 1 : undefined });
        } else {
          S.label(x + c.w - 40, y, fmt(c.k === 'raw' ? m.raw[i] : m.scaled[i], 2), { size: 42, font: 'num', anchor: 'end', preserveCase: true, c: 'ink' });
        }
      });
      win ? keep(S, row) : row();
    }
    return { box: T.box, best: m.best };
  }

  function scoresStages(S, box, D, o) {
    // B · STAGE CARDS: raw -> scaled -> weights as three grounded cards joined by operator arrows
    const m = attn(D), n = m.raw.length;
    const keyW = 120, gap = 210;
    const cw = [250, 250, box.w - keyW - 250 * 2 - gap * 2];
    const titleH = 120, rowH = clamp((box.h - titleH - 56) / n, 90, 140), cardH = rowH * n + 56;
    const y0 = box.y + titleH + Math.max(0, (box.h - titleH - cardH) / 2);
    let x = box.x + keyW;
    const cards = cw.map((w) => { const c = { x, y: y0, w, h: cardH }; x += w + gap; return c; });
    const rowY = (i) => y0 + 28 + rowH * (i + 0.5);
    const maxAbs = Math.max(...m.raw.map(Math.abs));
    keep(S, () => {
      D.keyLabels.forEach((kl, i) => S.math(box.x + keyW / 2 - 12, rowY(i), kl, { size: 50, c: ROLE.k }));
      ['raw', 'scaled', 'weights'].forEach((k, j) => S.math(cards[j].x + cards[j].w / 2, box.y + titleH / 2 + 4, D.columnLabels[k], { size: 48, c: 'ink' }));
    });
    cards.forEach((c, j) => S.plotBox(c.x, c.y, c.w, c.h, { seed: 90 + j }));
    keep(S, () => {
      [D.ops.scale, D.ops.softmax].forEach((op, j) => {
        const xa = cards[j].x + cards[j].w + 22, xb = cards[j + 1].x - 22, ym = y0 + cardH / 2;
        arrowR(S, xa, xb, ym + 40, 'mute');
        S.math((xa + xb) / 2, ym - 26, op, { size: 44, c: 'ink' });
      });
    });
    for (let i = 0; i < n; i++) {
      const win = i === m.best;
      const draw = () => {
        [m.raw, m.scaled].forEach((vals, j) => {
          const c = cards[j], b = { x: c.x + 30, y: rowY(i) - rowH / 2 + 10, w: c.w - 60, h: rowH - 20 };
          M().cell(S, b, vals[i], { maxAbs, posC: ROLE.q, negC: ROLE.v, size: 40, text: fmt(vals[i], 2) });
        });
        const c = cards[2], bw = c.w - 200;
        S.bar(c.x + 32, rowY(i) - 18, bw, 36, m.w[i], { c: win ? ROLE.out : ROLE.q, ticks: false, live: win ? 1 : undefined });
        S.label(c.x + 32 + bw + 24, rowY(i), m.w[i].toFixed(2), { size: 42, font: 'num', anchor: 'start', preserveCase: true, live: win ? 1 : undefined });
      };
      win ? keep(S, draw) : draw();
    }
    return { best: m.best };
  }

  function scoresSqueeze(S, box, D, o) {
    // C · SQUEEZE GAUGES: one zero-centred track per key; the raw score is a faint wash, the scaled score the
    // solid wax body on top (the divide-by-sqrt(d) shrink is visible without dashed ghosts); weights as gauges
    const m = attn(D), n = m.raw.length;
    const keyW = 150, gaugeW = 540, gap = 230;
    const trackW = box.w - keyW - gaugeW - gap - 40;
    const titleH = 130, rowH = clamp((box.h - titleH - 40) / n, 120, 216);
    const L = { x: box.x + keyW, y: box.y + titleH, w: trackW, h: rowH * n + 40 };
    const G = { x: L.x + trackW + gap, y: L.y, w: gaugeW, h: L.h };
    S.plotBox(L.x, L.y, L.w, L.h, { seed: 95 });
    S.plotBox(G.x, G.y, G.w, G.h, { seed: 96 });
    const maxAbs = Math.max(...m.raw.map(Math.abs)) * 1.05, x0 = L.x + L.w / 2, half = L.w / 2 - 175;
    const rowY = (i) => L.y + 20 + rowH * (i + 0.5);
    keep(S, () => {
      S.line(x0, L.y + 16, x0, L.y + L.h - 16, { c: 'mute', w: 'guide', wobble: 0 });
      D.keyLabels.forEach((kl, i) => S.math(box.x + keyW / 2 - 12, rowY(i), kl, { size: 62, c: ROLE.k }));
      // header: key (wash) vs body (scaled), weights over the gauge card
      const hy = box.y + titleH / 2;
      S.crayon(rr(L.x + 20, hy - 24, 76, 48, 10), { c: ROLE.q, wash: true, fa: 0.3, op: 0.3, seed: 7 });
      S.math(L.x + 112, hy, D.columnLabels.raw, { size: 54, c: 'ink', anchor: 'start' });
      S.bar(L.x + L.w / 2 + 10, hy - 20, 76, 40, 1, { c: ROLE.q, ticks: false });
      S.math(L.x + L.w / 2 + 102, hy, D.columnLabels.scaled, { size: 50, c: 'ink', anchor: 'start' });
      S.math(G.x + G.w / 2, hy, D.columnLabels.weights, { size: 60, c: 'ink' });
      arrowR(S, L.x + L.w + 22, G.x - 22, L.y + L.h / 2 + 40, 'mute');
      S.math(L.x + L.w + gap / 2, L.y + L.h / 2 - 30, D.ops.softmax, { size: 52, c: 'ink' });
    });
    for (let i = 0; i < n; i++) {
      const y = rowY(i), win = i === m.best, r = m.raw[i], s = m.scaled[i];
      const draw = () => {
        const rl = Math.abs(r) / maxAbs * half, sl = Math.abs(s) / maxAbs * half, hue = r >= 0 ? ROLE.q : ROLE.v;
        const rx = r >= 0 ? x0 : x0 - rl, sx = s >= 0 ? x0 : x0 - sl;
        S.crayon(rr(rx, y - 40, rl, 80, 12), { c: hue, wash: true, fa: 0.28, op: 0.3, seed: 500 + i });
        S.bar(sx, y - 24, sl, 48, 1, { c: hue, ticks: false });
        const tx = r >= 0 ? x0 + rl + 24 : x0 - rl - 24;
        S.label(tx, y, fmt(s, 2), { size: 52, font: 'num', anchor: r >= 0 ? 'start' : 'end', preserveCase: true });
        S.bar(G.x + 32, y - 25, G.w - 210, 50, m.w[i], { c: win ? ROLE.out : ROLE.k, ticks: false, live: win ? SOFT : undefined });
        S.label(G.x + G.w - 32, y, m.w[i].toFixed(2), { size: 54, font: 'num', anchor: 'end', preserveCase: true, live: win ? SOFT : undefined });
      };
      win ? keep(S, draw) : draw();
    }
    return { best: m.best };
  }
  const SCORES = { A: scoresLedger, B: scoresStages, C: scoresSqueeze };
  P.SCORES = SCORES;

  // ======================================================================================
  // attentionMap  ·  draw(S, box, D, { parts: ['qk','blend'], showProjections, showUnitCircle, ruler })
  // ======================================================================================
  function plane(b, xr, yr, pad) {
    const s = Math.min((b.w - 2 * pad) / (xr[1] - xr[0]), (b.h - 2 * pad) / (yr[1] - yr[0]));
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, mx = (xr[0] + xr[1]) / 2, my = (yr[0] + yr[1]) / 2;
    const px = (v) => cx + (v - mx) * s, py = (v) => cy - (v - my) * s;
    return { s, px, py, P: (p) => [px(p[0]), py(p[1])], x0: px(xr[0]), x1: px(xr[1]), y0: py(yr[1]), y1: py(yr[0]) };
  }
  function crossAxes(S, G) {
    keep(S, () => {
      S.line(G.x0, G.py(0), G.x1, G.py(0), { c: 'mute', w: 'guide', a: 0.8, wobble: 0 });
      S.line(G.px(0), G.y0, G.px(0), G.y1, { c: 'mute', w: 'guide', a: 0.8, wobble: 0 });
    });
  }
  // label at a vector tip, pushed along the vector and off to one side (n: +1 ccw / -1 cw)
  function tipLabel(S, G, v, tex, c, side, size) {
    const L = Math.hypot(v[0], v[1]) || 1, u = [v[0] / L, -v[1] / L], nrm = [u[1] * side, -u[0] * side];
    const [tx, ty] = G.P(v);
    S.math(tx + u[0] * 40 + nrm[0] * 26, ty + u[1] * 40 + nrm[1] * 26, tex, { size: size || 52, c });
  }
  function qkPlane(S, b, D, o) {
    const m = attn(D);
    const G = plane(b, [-1.68, 1.68], [-1.68, 1.68], 30);
    const o0 = G.P([0, 0]);
    crossAxes(S, G);
    if (o.showUnitCircle !== false) keep(S, () => S.circle(o0[0], o0[1], G.s, { c: 'mute', fill: null, w: 'guide', dash: [6, 8], a: 0.7, overshoot: 0, wobble: 0 }));
    // the query line every key casts its shadow onto, clipped to the plane
    const qa = G.P([-m.qh[0] * 1.6, -m.qh[1] * 1.6]), qb = G.P([m.qh[0] * 1.6, m.qh[1] * 1.6]);
    keep(S, () => S.line(...qa, ...qb, { c: ROLE.q, w: 'guide', dash: [10, 9], a: 0.6, wobble: 0 }));
    const feet = m.shadow.map((s) => G.P([m.qh[0] * s, m.qh[1] * s]));
    if (o.showProjections !== false) {
      keep(S, () => m.K.forEach((k, i) => S.line(...G.P(k), ...feet[i], { c: 'mute', w: 'guide', dash: [6, 6], wobble: 0 })));
      // the winner's shadow: a lit wax strip along the query line from the origin to its foot
      const f = feet[m.best], L = Math.hypot(f[0] - o0[0], f[1] - o0[1]), ux = (f[0] - o0[0]) / L, uy = (f[1] - o0[1]) / L;
      const off = 30, ox = uy * off, oy = -ux * off, nx = -uy * 6, ny = ux * 6;   // screen normal pointing up-left
      const A0 = [o0[0] + ox, o0[1] + oy], A1 = [f[0] + ox, f[1] + oy];
      keep(S, () => [[o0, A0], [f, A1]].forEach(([p, q]) => S.line(p[0], p[1], q[0] + ox * 0.25, q[1] + oy * 0.25, { c: ROLE.out, w: 'guide', wobble: 0 })));
      lit(S, () => S.cell([[A0[0] + nx, A0[1] + ny], [A1[0] + nx, A1[1] + ny], [A1[0] - nx, A1[1] - ny], [A0[0] - nx, A0[1] - ny]], { c: ROLE.out, fillAlpha: 0.85, lc: ROLE.out, w: 1.4 }));
    }
    m.K.forEach((k, i) => {
      const win = i === m.best;
      const draw = () => M().vector(S, o0[0], o0[1], ...G.P(k), { c: ROLE.k, w: win ? 'hero' : 'mark' });
      win ? keep(S, draw) : draw();
    });
    keep(S, () => M().vector(S, o0[0], o0[1], ...G.P(m.q), { c: ROLE.q, w: 'hero' }));
    if (o.showProjections !== false) keep(S, () => feet.forEach((f, i) => S.pip(f[0], f[1], 10, { c: i === m.best ? ROLE.out : ROLE.k, seed: 40 + i })));
    // labels: query below its tip (keys sit on the far side), keys pushed away from the query line
    keep(S, () => {
      m.K.forEach((k, i) => {
        const cross = m.q[0] * k[1] - m.q[1] * k[0];
        const side = Math.abs(k[0]) < 0.35 * Math.hypot(k[0], k[1]) ? -Math.sign(k[0] || 1) * Math.sign(k[1] || 1) : (cross >= 0 ? 1 : -1);
        tipLabel(S, G, k, D.keyLabels[i], ROLE.k, side);
      });
      tipLabel(S, G, m.q, D.queryLabel, ROLE.q, 1);
    });
    return { G, m, feet, o0 };
  }
  function blendPlane(S, b, D, o) {
    const m = attn(D);
    const G = plane(b, [-1.08, 1.08], [-1.08, 1.08], 30);
    const o0 = G.P([0, 0]);
    crossAxes(S, G);
    keep(S, () => m.V.forEach((v, i) => {
      M().vector(S, o0[0], o0[1], ...G.P(v), { c: 'mute', w: 'guide', dash: [7, 7] });
    }));
    keep(S, () => m.V.forEach((v, i) => tipLabel(S, G, v, D.valueLabels[i], ROLE.v, i === 2 ? -1 : 1, 48)));
    keep(S, () => m.V.forEach((v, i) => {
      M().vector(S, ...G.P(m.chain[i]), ...G.P(m.chain[i + 1]), { c: ROLE.v, w: 3 + 9 * m.w[i] });
    }));
    const yp = G.P(m.y);
    if (o.focusStyle === 'shade') {
      // light under-shadow: a soft wash capsule offset down-right under the output arrow, no glow
      const L = Math.hypot(yp[0] - o0[0], yp[1] - o0[1]) || 1, ux = (yp[0] - o0[0]) / L, uy = (yp[1] - o0[1]) / L, h = 11, d = [5, 6];
      const cap = [];
      for (let k = 0; k <= 8; k++) { const t = -Math.PI / 2 + Math.PI * k / 8; cap.push([yp[0] + (ux * Math.cos(t) - uy * Math.sin(t)) * h, yp[1] + (uy * Math.cos(t) + ux * Math.sin(t)) * h]); }
      for (let k = 0; k <= 8; k++) { const t = Math.PI / 2 + Math.PI * k / 8; cap.push([o0[0] + (ux * Math.cos(t) - uy * Math.sin(t)) * h, o0[1] + (uy * Math.cos(t) + ux * Math.sin(t)) * h]); }
      cap.forEach((q) => { q[0] += d[0]; q[1] += d[1]; });
      keep(S, () => S.crayon(cap, { c: ROLE.out, wash: true, fa: 0.2, op: 0.18, mis: 0, seed: 88 }));
      keep(S, () => M().vector(S, o0[0], o0[1], ...yp, { c: ROLE.out, w: 'hero' }));
    } else soft(S, () => M().vector(S, o0[0], o0[1], ...yp, { c: ROLE.out, w: 'hero' }));
    keep(S, () => S.pip(yp[0], yp[1], 11, { c: ROLE.out, seed: 77 }));
    return { G, m, yp, o0 };
  }
  function mapShadows(S, box, D, o) {
    // A · SHADOWS ON THE QUERY LINE: one plane, keys drop dashed shadows; the winner's shadow is lit
    const pb = { x: box.x + (box.w - 1020) / 2 - 170, y: box.y, w: 1020, h: box.h };
    const inner = card(S, pb, 101);
    const R = qkPlane(S, inner, D, o);
    const f = R.feet[R.m.best];
    keep(S, () => S.tag(pb.x + pb.w + 230, box.y + box.h / 2, `${D.columnLabels.raw.replace(/_i/g, '_' + (R.m.best + 1))}=${R.m.raw[R.m.best].toFixed(2)}`, { math: true, c: ROLE.out, size: 52 }));
    return R;
  }
  function mapRuler(S, box, D, o) {
    // B · SHADOW RULER: clean plane (drops + feet only) + a separate ruler card where the shadows are read off
    const pb = { x: box.x, y: box.y, w: 940, h: box.h };
    const R = qkPlane(S, card(S, pb, 102), D, Object.assign({}, o));
    const rb = { x: pb.x + pb.w + 70, y: box.y + 150, w: box.w - pb.w - 70, h: box.h - 300 };
    S.plotBox(rb.x, rb.y, rb.w, rb.h, { seed: 103 });
    const m = R.m, lo = -1, hi = 1.5, rx0 = rb.x + 60, rx1 = rb.x + rb.w - 60, ry = rb.y + rb.h / 2 + 10;
    const X = (v) => rx0 + (v - lo) / (hi - lo) * (rx1 - rx0);
    keep(S, () => {
      S.math(rb.x + rb.w / 2, rb.y - 56, D.shadowLabel, { size: 50, c: 'ink' });
      S.line(rx0 - 10, ry, rx1 + 10, ry, { c: ROLE.q, w: 'mark', wobble: 0 });
      [-1, 0, 1].forEach((v) => { S.line(X(v), ry - 12, X(v), ry + 12, { c: 'mute', w: 'guide', wobble: 0 }); S.label(X(v), ry + 52, fmt(v, 0), { size: 36, font: 'num', c: 'mute', preserveCase: true }); });
    });
    m.shadow.forEach((s, i) => {
      const win = i === m.best;
      const draw = () => {
        S.pip(X(s), ry, win ? 15 : 12, { c: win ? ROLE.out : ROLE.k, seed: 60 + i });
        S.math(X(s), ry - 64, D.keyLabels[i], { size: 48, c: win ? ROLE.out : ROLE.k });
      };
      win ? lit(S, draw) : keep(S, draw);
    });
    lit(S, () => S.cell(rr(X(0), ry - 8, X(m.shadow[m.best]) - X(0), 16, 6), { c: ROLE.out, fillAlpha: 0.8, lc: ROLE.out, w: 1.4 }));
    return R;
  }
  function mapBlend(S, box, D, o) {
    // C · MAP + BLEND: query/key plane without drops (key stroke = weight) and the tip-to-tail value blend
    const w2 = (box.w - 60) / 2;
    const a = { x: box.x, y: box.y + 90, w: w2, h: box.h - 90 }, b = { x: box.x + w2 + 60, y: box.y + 90, w: w2, h: box.h - 90 };
    qkPlane(S, card(S, a, 104), D, Object.assign({}, o, { showProjections: false }));
    const B = blendPlane(S, card(S, b, 105), D, o);
    const shade = o.focusStyle === 'shade';
    keep(S, () => {
      S.math(a.x + a.w / 2, box.y + 34, `${D.queryLabel}\\cdot ${D.keyLabels[0].replace(/_1/, '_i')}`, { size: 50, c: 'ink' });
      S.math(b.x + b.w / 2 - 120, box.y + 34, D.blendFormula, { size: 50, c: 'ink' });
    });
    softTag(S, b.x + b.w / 2 + 230, box.y + 34, `${D.outLabel}=(${B.m.y[0].toFixed(2)},\\,${B.m.y[1].toFixed(2)})`, { math: true, c: ROLE.out, size: 46, live: shade ? 0 : SOFT, fillA: shade ? 0.7 : 0.6 });
    return B;
  }
  const MAPS = { A: mapShadows, B: mapRuler, C: mapBlend };

  // composed attentionGeometry: a thin wrapper delegating to attentionMap (qk) + attentionScores (ledger) + blend
  function geometry(S, box, D, o) {
    const parts = (o && o.parts) || ['map', 'scores', 'blend'];
    const gap = 60, lw = 760;
    const L = { x: box.x, y: box.y, w: lw, h: box.h };
    const Rx = box.x + lw + gap, Rw = box.w - lw - gap;
    if (parts.includes('map')) qkPlane(S, card(S, L, 111), D, {});
    if (parts.includes('scores')) scoresLedger(S, { x: Rx, y: box.y - 6, w: Rw, h: 420 }, D, { showFormula: false });
    if (parts.includes('blend')) {
      const bb = { x: Rx, y: box.y + 420, w: 460, h: box.h - 420 };
      blendPlane(S, card(S, bb, 112), D, {});
      const m = attn(D);
      keep(S, () => S.math(Rx + 460 + (Rw - 460) / 2, bb.y + bb.h / 2 - 50, D.blendFormula, { size: 52, c: 'ink' }));
      S.tag(Rx + 460 + (Rw - 460) / 2, bb.y + bb.h / 2 + 60, `${D.outLabel}=(${m.y[0].toFixed(2)},\\,${m.y[1].toFixed(2)})`, { math: true, c: ROLE.out, size: 48, live: 1 });
    }
  }

  P.scoresScene = (key) => ({
    id: 'w4b-scores-' + key, dur: 1, seed: 71, static: true,
    draw(S) { frame(S); SCORES[key](S, STAGE_BOX, ATT, {}); },
  });
  P.mapScene = (key, style) => ({
    id: 'w4b-map-' + key + (style || ''), dur: 1, seed: 72, static: true,
    draw(S) { frame(S); MAPS[key](S, STAGE_BOX, ATT, { focusStyle: style }); },
  });
  P.geoScene = () => ({
    id: 'w4b-geo', dur: 1, seed: 73, static: true,
    draw(S) { frame(S); geometry(S, STAGE_BOX, ATT, {}); },
  });

  // ======================================================================================
  // convWindow  ·  draw(S, box, D, { parts: ['input','kernel','products','map'], labels, at, showAllMap })
  // ======================================================================================
  const CONV = {
    image: [
      [0, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 1, 1, 0],
      [0, 0, 0, 1, 1, 0, 0],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0],
    ],
    kernel: [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]],
    labels: { input: 'INPUT', patch: 'PATCH', kernel: 'KERNEL', products: 'PATCH × KERNEL', map: 'FEATURE MAP', sum: '\\Sigma' },
  };
  function conv(D, at, showAll) {
    const I = D.image, K = D.kernel, kh = K.length, kw = K[0].length;
    const oR = I.length - kh + 1, oC = I[0].length - kw + 1, total = oR * oC;
    const idx = clamp(Math.round(at), 0, total - 1), wr = Math.floor(idx / oC), wc = idx % oC;
    const map = [];
    let maxAbs = 1e-6;
    for (let r = 0; r < oR; r++) {
      const row = [];
      for (let c = 0; c < oC; c++) {
        let s = 0;
        for (let a = 0; a < kh; a++) for (let b = 0; b < kw; b++) s += I[r + a][c + b] * K[a][b];
        row.push(s); maxAbs = Math.max(maxAbs, Math.abs(s));
      }
      map.push(row);
    }
    const patch = K.map((kr, a) => kr.map((_, b) => I[wr + a][wc + b]));
    const prod = K.map((kr, a) => kr.map((kv, b) => kv * patch[a][b]));
    const sum = prod.flat().reduce((s, v) => s + v, 0);
    const maxIn = Math.max(1, ...I.flat().map(Math.abs));
    const kMax = Math.max(1, ...K.flat().map(Math.abs));
    return { I, K, kh, kw, oR, oC, idx, wr, wc, map, maxAbs, patch, prod, sum, maxIn, kMax, filled: showAll ? total : idx + 1 };
  }
  const isInt = (v) => Math.abs(v - Math.round(v)) < 1e-9;
  const sstr = (v) => (isInt(v) ? (v > 0 ? '+' + v : v < 0 ? MINUS + Math.abs(v) : '0') : sgn(v, 1));
  const title = (S, x, y, str) => keep(S, () => S.label(x, y, str, { size: 38, font: 'display', c: 'ink' }));

  // input grid: wax pixel bodies outside the window, numbered stock tiles inside it (the patch opens up)
  function drawInput(S, g, m, cs, o) {
    const rows = m.I.length, cols = m.I[0].length;
    keep(S, () => {
      for (let r = 1; r < rows; r++) S.line(g.x, g.y + r * cs, g.x + cols * cs, g.y + r * cs, { c: 'mute', w: 'hair', a: 0.45, wobble: 0 });
      for (let c = 1; c < cols; c++) S.line(g.x + c * cs, g.y, g.x + c * cs, g.y + rows * cs, { c: 'mute', w: 'hair', a: 0.45, wobble: 0 });
    });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const inWin = r >= m.wr && r < m.wr + m.kh && c >= m.wc && c < m.wc + m.kw;
      const v = m.I[r][c], f = Math.abs(v) / m.maxIn;
      const b = { x: g.x + c * cs + 4, y: g.y + r * cs + 4, w: cs - 8, h: cs - 8 };
      if (inWin) {
        keep(S, () => M().cell(S, b, v, { signed: false, size: 36, text: isInt(v) ? String(v) : v.toFixed(1), textC: 'ink' }));
      } else if (f > 0.02) {
        keep(S, () => S.cell(rr(b.x + 2, b.y + 2, b.w - 4, b.h - 4, 8), { c: ROLE.k, fillAlpha: 0.2 + 0.6 * f, lc: ROLE.k, w: 1.4, live: 0 }));
      }
    }
    const win = { x: g.x + m.wc * cs, y: g.y + m.wr * cs, w: m.kw * cs, h: m.kh * cs };
    lit(S, () => S.rect(win.x, win.y, win.w, win.h, { pen: '4b', w: 'mark', c: ROLE.out, r: 10 }));
    return win;
  }
  function drawSigned(S, g, vals, cs, maxAbs, o) {
    keep(S, () => vals.forEach((row, r) => row.forEach((v, c) => {
      M().cell(S, { x: g.x + c * cs + 5, y: g.y + r * cs + 5, w: cs - 10, h: cs - 10 }, v, { maxAbs, posC: ROLE.q, negC: ROLE.v, size: o.size || 38, text: sstr(v) });
    })));
  }
  // feature map: wax bodies (sign = hue, |v| = strength) in A/B; numbered stock tiles in C (o.tiles)
  function drawMap(S, g, m, cs, o) {
    keep(S, () => {
      for (let r = 1; r < m.oR; r++) S.line(g.x, g.y + r * cs, g.x + m.oC * cs, g.y + r * cs, { c: 'mute', w: 'hair', a: 0.4, wobble: 0 });
      for (let c = 1; c < m.oC; c++) S.line(g.x + c * cs, g.y, g.x + c * cs, g.y + m.oR * cs, { c: 'mute', w: 'hair', a: 0.4, wobble: 0 });
    });
    for (let r = 0; r < m.oR; r++) for (let c = 0; c < m.oC; c++) {
      if (r * m.oC + c >= m.filled) continue;
      const v = m.map[r][c], f = Math.abs(v) / m.maxAbs, act = r === m.wr && c === m.wc;
      const b = { x: g.x + c * cs + 5, y: g.y + r * cs + 5, w: cs - 10, h: cs - 10 };
      const draw = () => {
        if (o.tiles) M().cell(S, b, v, { maxAbs: m.maxAbs, posC: ROLE.q, negC: ROLE.v, size: 36, text: sstr(v), bar: false });
        else if (f > 0.04) S.cell(rr(b.x + 2, b.y + 2, b.w - 4, b.h - 4, 8), { c: v > 0 ? ROLE.q : ROLE.v, fillAlpha: 0.15 + 0.7 * f, lc: v > 0 ? ROLE.q : ROLE.v, w: 1.4, live: 0 });
      };
      keep(S, draw);
    }
    const cell = { x: g.x + m.wc * cs, y: g.y + m.wr * cs, w: cs, h: cs };
    lit(S, () => S.rect(cell.x + 2, cell.y + 2, cell.w - 4, cell.h - 4, { pen: '4b', w: 'mark', c: ROLE.out, r: 10 }));
    return cell;
  }
  // a gutter-routed elbow link (never crosses a block): horizontal - vertical - horizontal, blunt arrow head
  const link = (S, pts, c) => keep(S, () => M().bluntArrow(S, pts, { c: c || ROLE.out, w: 'mark' }));

  function convRow(S, box, D, o) {
    // A · EQUATION ROW: INPUT  ⊙ KERNEL = PATCH × KERNEL -> Σ -> FEATURE MAP, every block its own card
    const m = conv(D, o.at, o.showAllMap), L = D.labels;
    const ics = 58, kcs = 88, mcs = 58, pad = 26, gap = 70;
    const blocks = [
      { k: 'input', w: m.I[0].length * ics, h: m.I.length * ics },
      { k: 'kernel', w: m.kw * kcs, h: m.kh * kcs },
      { k: 'products', w: m.kw * kcs, h: m.kh * kcs },
      { k: 'map', w: m.oC * mcs, h: m.oR * mcs },
    ];
    const total = blocks.reduce((s, b) => s + b.w + 2 * pad, 0) + gap * (blocks.length - 1);
    let x = box.x + (box.w - total) / 2;
    const cy = box.y + box.h / 2 - 20;
    blocks.forEach((b) => { b.cx = x; b.cy = cy - b.h / 2 - pad; b.cw = b.w + 2 * pad; b.ch = b.h + 2 * pad; b.gx = x + pad; b.gy = cy - b.h / 2; x += b.cw + gap; });
    blocks.forEach((b, j) => S.plotBox(b.cx, b.cy, b.cw, b.ch, { seed: 120 + j }));
    const [BI, BK, BP, BM] = blocks;
    const win = drawInput(S, { x: BI.gx, y: BI.gy }, m, ics, o);
    drawSigned(S, { x: BK.gx, y: BK.gy }, m.K, kcs, m.kMax, o);
    drawSigned(S, { x: BP.gx, y: BP.gy }, m.prod, kcs, Math.max(1, ...m.prod.flat().map(Math.abs)), o);
    const mc = drawMap(S, { x: BM.gx, y: BM.gy }, m, mcs, o);
    blocks.forEach((b) => title(S, b.cx + b.cw / 2, b.cy - 44, L[b.k]));
    keep(S, () => {
      S.math(BI.cx + BI.cw + gap / 2, cy, '\\odot', { size: 64, c: 'mute' });
      S.math(BK.cx + BK.cw + gap / 2, cy, '=', { size: 64, c: 'mute' });
      softTag(S, win.x + win.w / 2, BI.cy + BI.ch + 50, L.patch, { c: ROLE.out, size: 38 });
      M().brace(S, BP.gx + 6, BP.cy + BP.ch + 18, BP.gx + BP.w - 6, BP.cy + BP.ch + 18, { dir: 'down', depth: 22, c: ROLE.out, w: 'mark' });
    });
    const sumY = BP.cy + BP.ch + 92;
    const tg = softTag(S, BP.cx + BP.cw / 2, sumY, `${L.sum}=${sstr(m.sum)}`, { math: true, c: ROLE.out, size: 52, live: SOFT });
    const gx = BM.cx - gap / 2;
    link(S, [[tg.x + tg.w + 14, sumY], [gx, sumY], [gx, mc.y + mc.h / 2], [BM.cx - 12, mc.y + mc.h / 2]]);
    return m;
  }

  function convStack(S, box, D, o) {
    // B · KERNEL OVER PRODUCTS: INPUT | (KERNEL above PATCH × KERNEL, Σ brace) | FEATURE MAP — the legacy layout,
    // but every block titled and carded, and the products block may be toggled off by parts
    const m = conv(D, o.at, o.showAllMap), L = D.labels;
    const parts = o.parts || ['input', 'kernel', 'products', 'map'];
    const ics = 58, kcs = 76, mcs = 68, pad = 26, gapL = 170, gapR = 330;
    const IW = m.I[0].length * ics, KW = m.kw * kcs, MW = m.oC * mcs;
    const total = IW + KW + MW + 6 * pad + gapL + gapR;
    const x0 = box.x + (box.w - total) / 2;
    const BI = { cx: x0, cy: box.y + (box.h - IW - 2 * pad) / 2 + 20, cw: IW + 2 * pad, ch: IW + 2 * pad };
    const colX = BI.cx + BI.cw + gapL;
    const BK = { cx: colX, cy: box.y + 50, cw: KW + 2 * pad, ch: KW + 2 * pad };
    const BP = { cx: colX, cy: BK.cy + BK.ch + 110, cw: KW + 2 * pad, ch: KW + 2 * pad };
    const BM = { cx: colX + BK.cw + gapR, cy: box.y + (box.h - MW - 2 * pad) / 2 + 20, cw: MW + 2 * pad, ch: MW + 2 * pad };
    const show = (k) => parts.includes(k);
    const cards = [[BI, 'input'], [BK, 'kernel'], [BP, 'products'], [BM, 'map']].filter(([, k]) => show(k));
    cards.forEach(([b], j) => S.plotBox(b.cx, b.cy, b.cw, b.ch, { seed: 130 + j }));
    const win = drawInput(S, { x: BI.cx + pad, y: BI.cy + pad }, m, ics, o);
    drawSigned(S, { x: BK.cx + pad, y: BK.cy + pad }, m.K, kcs, m.kMax, o);
    if (show('products')) drawSigned(S, { x: BP.cx + pad, y: BP.cy + pad }, m.prod, kcs, Math.max(1, ...m.prod.flat().map(Math.abs)), o);
    const mc = drawMap(S, { x: BM.cx + pad, y: BM.cy + pad }, m, mcs, o);
    cards.forEach(([b, k]) => title(S, b.cx + b.cw / 2, b.cy - 40, L[k]));
    keep(S, () => softTag(S, win.x + win.w / 2, BI.cy + BI.ch + 50, L.patch, { c: ROLE.out, size: 38 }));
    // window -> kernel link through the left gutter
    const gL = BI.cx + BI.cw + gapL * 0.45;
    link(S, [[BI.cx + BI.cw + 14, win.y + win.h / 2], [gL, win.y + win.h / 2], [gL, BK.cy + BK.ch / 2], [BK.cx - 14, BK.cy + BK.ch / 2]], ROLE.out);
    // Σ brace on the products' right edge -> map cell through the right gutter
    const src = show('products') ? BP : BK;
    const sx = src.cx + src.cw + 18;
    keep(S, () => M().brace(S, sx, src.cy + 10, sx, src.cy + src.ch - 10, { dir: 'right', depth: 22, c: ROLE.out, w: 'mark' }));
    const sumY = src.cy + src.ch / 2;
    const tg = softTag(S, sx + 136, sumY, `${L.sum}=${sstr(m.sum)}`, { math: true, c: ROLE.out, size: 50, live: SOFT });
    const gR = BM.cx - 44, cyM = mc.y + mc.h / 2;
    link(S, [[tg.x + tg.w + 12, sumY], [gR, sumY], [gR, cyM], [BM.cx - 12, cyM]]);
    return m;
  }

  function convCompact(S, box, D, o) {
    // C · COMPACT (parts: input, kernel, map — products toggled off): the full map as numbered stock tiles,
    // the dot product spelled as one Σ chip; shows how agents isolate sub-blocks
    const m = conv(D, o.at, o.showAllMap), L = D.labels;
    const ics = 64, kcs = 90, mcs = 84, pad = 26, gap = 130;
    const IW = m.I[0].length * ics, KW = m.kw * kcs, MW = m.oC * mcs;
    const total = IW + KW + MW + 6 * pad + 2 * gap;
    const x0 = box.x + (box.w - total) / 2, cy = box.y + box.h / 2 - 30;
    const BI = { cx: x0, cy: cy - IW / 2 - pad, cw: IW + 2 * pad, ch: IW + 2 * pad };
    const BK = { cx: BI.cx + BI.cw + gap, cy: cy - KW / 2 - pad, cw: KW + 2 * pad, ch: KW + 2 * pad };
    const BM = { cx: BK.cx + BK.cw + gap, cy: cy - MW / 2 - pad, cw: MW + 2 * pad, ch: MW + 2 * pad };
    [BI, BK, BM].forEach((b, j) => S.plotBox(b.cx, b.cy, b.cw, b.ch, { seed: 140 + j }));
    const win = drawInput(S, { x: BI.cx + pad, y: BI.cy + pad }, m, ics, o);
    drawSigned(S, { x: BK.cx + pad, y: BK.cy + pad }, m.K, kcs, m.kMax, o);
    const mc = drawMap(S, { x: BM.cx + pad, y: BM.cy + pad }, m, mcs, Object.assign({}, o, { tiles: true }));
    [[BI, 'input'], [BK, 'kernel'], [BM, 'map']].forEach(([b, k]) => title(S, b.cx + b.cw / 2, b.cy - 40, L[k]));
    keep(S, () => {
      S.math(BI.cx + BI.cw + gap / 2, cy, '\\ast', { size: 64, c: 'mute' });
      arrowR(S, BK.cx + BK.cw + 24, BM.cx - 24, cy, 'mute');
      softTag(S, win.x + win.w / 2, BI.cy + BI.ch + 50, L.patch, { c: ROLE.out, size: 38 });
    });
    const terms = m.prod.flat().filter((v) => Math.abs(v) > 1e-9);
    const tex = `${L.sum}(\\text{${L.patch.toLowerCase()}}\\odot\\text{${L.kernel.toLowerCase()}})=${terms.map((v) => (v < 0 ? `(-${Math.abs(v)})` : v)).join('+')}=${sstr(m.sum)}`;
    softTag(S, box.x + box.w / 2, box.y + box.h - 40, tex, { math: true, c: ROLE.out, size: 48, live: SOFT });
    return m;
  }
  const CONVS = { A: convRow, B: convStack, C: convCompact };
  const CONV_STATE = { A: { at: 2 }, B: { at: 2 }, C: { at: 12, showAllMap: true } };
  P.convScene = (key) => ({
    id: 'w4b-conv-' + key, dur: 1, seed: 74, static: true,
    draw(S) { frame(S); CONVS[key](S, STAGE_BOX, CONV, CONV_STATE[key]); },
  });
  P.DATA = { ATT, CONV };
})(typeof window !== 'undefined' ? window : globalThis);
