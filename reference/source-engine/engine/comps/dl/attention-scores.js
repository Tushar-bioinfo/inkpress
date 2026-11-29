(function (global) {
  'use strict';

  // attentionScores (W4-B, locked R2 option C "squeeze gauges"): one zero-centred track per key where the raw
  // score q.k_i is a faint wash and the scaled score q.k_i / sqrt(d) the solid wax body on top (the shrink is
  // visible), joined by a softmax op to weight gauges; the winner gauge glows softly (live 0.35).
  // Standalone or composed by attentionGeometry. Every label / header / op comes from params (zero domain text).
  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const M = Ink.micro;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const MINUS = '−';
  const SOFT = 0.35;
  const fmt = (v, d) => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d);
  const has = (S, k) => Boolean(S && typeof S[k] === 'function');
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const glow = (S, live, fn) => S.g({ live }, fn);
  const REG = { wobble: 0, off: false, reg: true };

  function computeAttention(p) {
    const q = Array.isArray(p.q) && p.q.length >= 2 && p.q.every((v) => Number.isFinite(Number(v)))
      ? p.q.map(Number)
      : [p.q1 != null ? Number(p.q1) : 1.2, p.q2 != null ? Number(p.q2) : 0.4];
    const K = Array.isArray(p.K) && p.K.length ? p.K : [[1.0, 0.2], [0.2, 1.4], [-0.8, 0.6]];
    const dk = Number(p.dk) > 0 ? Number(p.dk) : q.length;
    const invSqrtD = 1 / Math.sqrt(dk);
    const raw = K.map((k) => q.reduce((s, qv, j) => s + qv * Number(k[j] || 0), 0));
    const scaled = raw.map((s) => s * invSqrtD);
    const exp = scaled.map((s) => Math.exp(s));
    const Z = exp.reduce((a, b) => a + b, 0);
    const w = exp.map((e) => e / Z);
    let best = 0;
    w.forEach((v, i) => { if (v > w[best]) best = i; });
    return { q, K, dk, invSqrtD, raw, scaled, exp, Z, w, best };
  }

  // Rounded-rect outline (proto rr): 5 points per corner.
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }

  // Rough rendered width of a TeX string (KaTeX), used only for layout spacing.
  function texW(tex, size) {
    let s = String(tex == null ? '' : tex);
    const strip = (t) => t.replace(/\\(mathbf|mathrm|text|boldsymbol|operatorname|left|right)\b/g, '').replace(/\\[a-zA-Z]+/g, 'x').replace(/\\./g, '').replace(/[{}^]/g, '').replace(/_(\w)/g, '');
    s = s.replace(/\\d?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, a, b) => (strip(a).length >= strip(b).length ? strip(a) : strip(b)));
    return Math.max(size * 0.8, strip(s).length * size * 0.56 + size * 0.2);
  }
  const numW = (str, size) => String(str).length * size * 0.58;

  function ground(S, b, seed) {
    if (has(S, 'plotBox')) { S.plotBox(b.x, b.y, b.w, b.h, { seed }); return; }
    M.withReg(S, () => S.rect(b.x, b.y, b.w, b.h, Object.assign({ c: 'mute', fill: null, w: M.w(S, 'guide') }, REG)));
  }
  function wash(S, pts, c, seed) {
    if (has(S, 'crayon')) { S.crayon(pts, { c, wash: true, fa: 0.28, op: 0.3, seed }); return; }
    M.withReg(S, () => S.poly(pts, Object.assign({ c, fc: c, fill: 'solid', fillAlpha: 0.22, w: 0, sharp: true }, REG)));
  }
  function wax(S, x, y, w, h, frac, o) {
    if (w <= 0.5 || h <= 0.5) return;
    if (has(S, 'bar')) { S.bar(x, y, w, h, frac, { c: o.c, ticks: false, live: o.live }); return; }
    M.withReg(S, () => {
      if (o.track !== false) S.rect(x, y, w, h, Object.assign({ c: 'mute', fill: null, w: M.w(S, 'hair') }, REG));
      const f = clamp(frac, 0, 1);
      if (f > 0.003) S.rect(x, y, w * f, h, Object.assign({ c: o.c, fc: o.c, fill: 'solid', fillAlpha: 0.85, w: 0, live: o.live }, REG));
    });
  }
  function opArrow(S, x0, x1, y) {
    if (x1 - x0 < 12) return;
    M.bluntArrow(S, [[x0, y], [x1, y]], { c: 'mute', w: 'mark' });
  }

  const asList = (v, d) => (Array.isArray(v) ? v : (typeof v === 'string' ? v.split(/[\s,]+/).filter(Boolean) : d));
  const keyLabel = (p, i) => (Array.isArray(p.keyLabels) && p.keyLabels[i] != null ? p.keyLabels[i] : `\\mathbf{k}_{${i + 1}}`);

  function draw(S, box, p, ctx) {
    const m = computeAttention(p);
    const n = m.raw.length;
    const lod = ctx.lod;
    const mute = ctx.mute;
    const colQ = ctx.palette.subject;
    const colV = ctx.palette.opposer;
    const colK = ctx.palette.control;
    const colOut = ctx.palette.answer;
    const show = asList(p.parts, ['raw', 'scaled', 'weights']);
    const showRaw = show.includes('raw');
    const showScaled = show.includes('scaled') || !showRaw;
    const showW = show.includes('weights');
    const cl = Object.assign({ raw: '\\mathbf{q}\\cdot\\mathbf{k}_i', scaled: '\\dfrac{\\mathbf{q}\\cdot\\mathbf{k}_i}{\\sqrt{d}}', weights: 'w_i' }, p.columnLabels || {});
    const ops = Object.assign({ softmax: '\\mathrm{softmax}' }, p.ops || {});
    const text = !mute;
    const small = lod !== 'l';

    // Scale: the locked prototype was drawn in a 1660 x 820 stage box.
    const u = clamp(Math.min(box.w / 1660, box.h / 820), small ? 0.3 : 0.5, 1.2);
    const ft = (v) => Math.max(34, Math.round(v * clamp(u, 0.72, 1.15)));
    const fKey = ft(62), fNum = ft(52), fHead = ft(50), fOp = ft(50), fW = ft(54);

    const fH = !small && p.showFormula && p.formula ? Math.round(ft(54) * 2.2) : 0;
    const headH = small ? 0 : Math.max(Math.round(130 * u), Math.round(fHead * 2.5));
    const keyW = lod === 's' ? Math.round(box.w * 0.04) : (lod === 'm' ? Math.max(70, Math.round(fKey * 1.5)) : Math.max(Math.round(150 * u), Math.round(fKey * 1.6 + 20)));
    const numSlotW = Math.round(numW('0.00', fW) + 40 * u);
    // V5 W5 proportions (lod l): slimmer gauges (400u) and a tighter softmax gap (texW + 30) give the score track the width.
    let gaugeW = !showW ? 0 : (lod === 's' ? box.w * 0.42 : lod === 'm' ? box.w * 0.44 : Math.max(Math.round(400 * u), numSlotW + 200));
    let gap = !showW ? 0 : (lod === 's' ? box.w * 0.06 : lod === 'm' ? Math.max(40, box.w * 0.08) : Math.max(Math.round(170 * u), Math.round(texW(ops.softmax, fOp) + 30)));
    const valW = lod === 'l' && text ? numW(`${MINUS}0.00`, fNum) + 34 * u + 12 : 0;
    const side = small ? 8 : 40 * u;
    let trackW = Math.max(80, box.w - keyW - gaugeW - gap - side);
    // A narrow l box: the zero-centred track keeps room for a readable bar plus its value on each side, taking
    // the width from the gauges and the softmax gap first.
    const trackMin = lod === 'l' ? 2 * (valW + Math.max(70, 130 * u)) : 0;
    if (trackW < trackMin && showW) {
      const gaugeMin = numSlotW + 110, gapMin = Math.round(texW(ops.softmax, fOp) + 36);
      let need = trackMin - trackW;
      const g1 = Math.min(need, Math.max(0, gaugeW - gaugeMin)); gaugeW -= g1; need -= g1;
      const g2 = Math.min(need, Math.max(0, gap - gapMin)); gap -= g2;
      trackW = Math.max(80, box.w - keyW - gaugeW - gap - side);
    }
    const innerTop = box.y + fH + headH;
    const availH = box.y + box.h - innerTop - (small ? 4 : 10);
    const cardPad = small ? 10 : Math.round(20 * u);
    // V5 W5 proportions (lod l): a row is at most 144 px, so a tall box gives a centred card, not squat slabs.
    const rowH = clamp((availH - 2 * cardPad) / n, small ? 18 : 64, small ? 216 * Math.max(u, 0.6) : Math.min(144, 216 * Math.max(u, 0.6)));
    const cardH = rowH * n + 2 * cardPad;
    const x0 = box.x + (box.w - (keyW + trackW + gap + gaugeW)) / 2;
    const dy = Math.max(0, (availH - cardH) / 2);   // header, formula and cards move as one centred block
    const L = { x: x0 + keyW, y: innerTop + dy, w: trackW, h: cardH };
    const G = { x: L.x + trackW + gap, y: L.y, w: gaugeW, h: cardH };
    const rowY = (i) => L.y + cardPad + rowH * (i + 0.5);

    ground(S, L, 95);
    if (showW) ground(S, G, 96);

    // Zero-centred track: wash = raw, wax = scaled. Values sit at the end of the wash.
    const maxAbs = Math.max(1e-6, ...(showRaw ? m.raw.map(Math.abs) : []), ...m.scaled.map(Math.abs)) * 1.05;
    const cx0 = L.x + L.w / 2;
    const half = Math.max(20, L.w / 2 - (lod === 'l' ? Math.max(valW, 40 * u) : 10));
    // lod l caps: scaled bar <= 48 px, raw wash <= 76 px, weight gauge <= 52 px tall.
    const barHalf = small ? Math.max(6, rowH * 0.2) : Math.min(24, Math.max(6, rowH * 0.22));
    const washHalf = small ? Math.max(9, rowH * 0.32) : Math.min(38, Math.max(9, rowH * 0.37));
    keep(S, () => M.withReg(S, () => S.line(cx0, L.y + 12, cx0, L.y + L.h - 12, Object.assign({ c: 'mute', w: M.w(S, 'guide') }, REG))));

    const parts = {};
    const wBox = (i) => ({ x: G.x, y: rowY(i) - rowH / 2, w: G.w, h: rowH });
    for (let i = 0; i < n; i++) {
      const y = rowY(i), win = i === m.best, r = m.raw[i], s = m.scaled[i];
      const hue = r >= 0 ? colQ : colV;
      const rl = Math.abs(r) / maxAbs * half, sl = Math.abs(s) / maxAbs * half;
      const drawRow = () => {
        if (showRaw && rl > 1) wash(S, rr(r >= 0 ? cx0 : cx0 - rl, y - washHalf, rl, washHalf * 2, Math.min(12, washHalf * 0.4)), hue, 500 + i);
        if (showScaled && sl > 1) wax(S, s >= 0 ? cx0 : cx0 - sl, y - barHalf, sl, barHalf * 2, 1, { c: hue, track: false });
        if (lod === 'l' && text) {
          const reach = showRaw ? rl : sl;
          const tx = r >= 0 ? cx0 + reach + 22 * u + 4 : cx0 - reach - 22 * u - 4;
          S.label(tx, y, fmt(showScaled ? s : r, 2), { size: fNum, font: 'num', anchor: r >= 0 ? 'start' : 'end', preserveCase: true, c: 'ink' });
        }
        if (showW) {
          const gx = G.x + cardPad + 6, gw = Math.max(20, G.w - 2 * cardPad - 12 - (lod === 'l' ? numSlotW : (lod === 'm' && win ? numSlotW : 0)));
          const gh = small ? Math.max(10, rowH * 0.42) : Math.min(52, Math.max(10, rowH * 0.46));
          const live = win ? SOFT : undefined;
          wax(S, gx, y - gh / 2, gw, gh, m.w[i], { c: win ? colOut : colK, live });
          if (text && (lod === 'l' || (lod === 'm' && win))) {
            const lbl = () => S.label(G.x + G.w - cardPad - 6, y, m.w[i].toFixed(2), { size: fW, font: 'num', anchor: 'end', preserveCase: true, c: 'ink' });
            win ? glow(S, SOFT, lbl) : lbl();
          }
        }
      };
      win ? keep(S, drawRow) : drawRow();
      if (text && (lod === 'l' || (lod === 'm' && win))) {
        keep(S, () => S.math(x0 + keyW / 2 - 6 * u, y, keyLabel(p, i), { size: lod === 'l' ? fKey : 34, c: colK }));
      }
    }
    parts.scores = { x: L.x, y: L.y, w: L.w, h: L.h };
    parts['scores.s1'] = { x: L.x, y: rowY(0) - rowH / 2, w: L.w, h: rowH };
    parts.lift = parts.scores;
    parts['lift.sqrtd'] = parts.scores;
    parts.weights = showW ? { x: G.x, y: G.y, w: G.w, h: G.h } : parts.scores;
    parts['weights.w'] = showW ? wBox(m.best) : parts['scores.s1'];

    if (lod === 'l') {
      // Header: wash swatch + raw label, wax swatch + stacked scaled label, weights label over the gauges.
      const hy = box.y + dy + fH + headH / 2;
      const sw = Math.round(clamp(76 * u, 44, 88)), shh = Math.round(clamp(48 * u, 28, 56)), sg = Math.round(14 * u + 4);
      const items = [];
      if (showRaw) items.push({ k: 'raw', w: sw + sg + texW(cl.raw, fHead) });
      if (showScaled) items.push({ k: 'scaled', w: sw + sg + texW(cl.scaled, fHead) });
      const between = Math.round(40 * u + 16);
      const total = items.reduce((a, it) => a + it.w, 0) + between * Math.max(0, items.length - 1);
      let hx = clamp(L.x + (L.w - total) / 2, x0, L.x + L.w - total);
      keep(S, () => items.forEach((it) => {
        const bx = hx, by = hy - shh / 2;
        if (it.k === 'raw') wash(S, rr(bx, by, sw, shh, 10), colQ, 7);
        else wax(S, bx, by + 4, sw, shh - 8, 1, { c: colQ, track: false });
        if (text) S.math(bx + sw + sg, hy, cl[it.k], { size: fHead, c: 'ink', anchor: 'start' });
        if (it.k === 'scaled') {
          parts.lift = { x: bx, y: hy - fHead, w: it.w, h: fHead * 2 };
          parts['lift.sqrtd'] = { x: bx + sw + sg, y: hy - fHead, w: it.w - sw - sg, h: fHead * 2 };
        }
        hx += it.w + between;
      }));
      if (showW) {
        keep(S, () => {
          if (text) S.math(G.x + G.w / 2, hy, cl.weights, { size: ft(60), c: 'ink' });
          const ay = L.y + L.h / 2 + fOp * 0.55;
          opArrow(S, L.x + L.w + 22 * u, G.x - 22 * u, ay);
          if (text) S.math(L.x + L.w + gap / 2, L.y + L.h / 2 - fOp * 0.45, ops.softmax, { size: fOp, c: 'ink' });
        });
      }
      if (fH && text) keep(S, () => S.math(box.x + box.w / 2, box.y + dy + fH / 2, p.formula, { size: ft(54), c: 'ink' }));
    } else if (showW && lod === 'm') {
      keep(S, () => opArrow(S, L.x + L.w + 8, G.x - 8, L.y + L.h / 2));
    }

    return { parts, readouts: Object.assign({}, m) };
  }

  Ink.comp.define('attentionScores', {
    domain: 'dl',
    tags: ['attention', 'softmax', 'dot-product', 'scores', 'transformer'],
    summary: 'Attention scores as squeeze gauges: raw q.k wash vs scaled wax per key, softmax into weight gauges (winner soft-lit).',
    driverParam: 'q2',
    params: {
      q1: 'number', q2: 'number', q: 'any', K: 'any', dk: 'number',
      queryLabel: 'string', keyLabels: 'any', columnLabels: 'any', ops: 'any',
      formula: 'string', showFormula: 'bool', parts: 'any',
    },
    defaults: {
      q1: 1.2,
      q2: 0.4,
      K: [[1.0, 0.2], [0.2, 1.4], [-0.8, 0.6]],
      queryLabel: '\\mathbf{q}',
      keyLabels: ['\\mathbf{k}_1', '\\mathbf{k}_2', '\\mathbf{k}_3'],
      columnLabels: { raw: '\\mathbf{q}\\cdot\\mathbf{k}_i', scaled: '\\dfrac{\\mathbf{q}\\cdot\\mathbf{k}_i}{\\sqrt{d}}', weights: 'w_i' },
      ops: { softmax: '\\mathrm{softmax}' },
      formula: 'w_i=\\mathrm{softmax}_i\\!\\left(\\dfrac{\\mathbf{q}\\cdot\\mathbf{k}_i}{\\sqrt{d}}\\right)',
      showFormula: false,
      parts: ['raw', 'scaled', 'weights'],
    },
    states: {
      base: { q1: 1.2, q2: 0.4 },
      shift: { q1: 1.2, q2: 1.6 },
      neg: { q1: 1.2, q2: -0.4 },
    },
    minBox: { s: { w: 160, h: 100 }, m: { w: 420, h: 240 }, l: { w: 900, h: 420 } },
    parts: ['scores', 'scores.s1', 'lift', 'lift.sqrtd', 'weights', 'weights.w'],
    recompute(p) { return computeAttention(p); },
    draw,
  });
  Ink.comp.attentionCompute = Ink.comp.attentionCompute || computeAttention;
})(typeof window !== 'undefined' ? window : globalThis);
