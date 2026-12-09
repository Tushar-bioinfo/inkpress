(function (global) {
  'use strict';

  // attentionMap (W4-B, locked R2 option C1 "map + blend, soft glow 0.35"): a query/key plane (origin + unit
  // circle centred in its card, key stroke = winner) beside the tip-to-tail value blend y = sum_i w_i v_i whose
  // output arrow and y chip glow softly (live 0.35). Standalone or composed by attentionGeometry.
  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const M = Ink.micro;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const SOFT = 0.35;
  const has = (S, k) => Boolean(S && typeof S[k] === 'function');
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const glow = (S, live, fn) => S.g({ live }, fn);
  const REG = { wobble: 0, off: false, reg: true };
  const MINUS = '−';
  const fmt = (v, d) => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d);

  function computeAttention(p) {
    const q = Array.isArray(p.q) && p.q.length >= 2 && p.q.every((v) => Number.isFinite(Number(v)))
      ? p.q.map(Number)
      : [p.q1 != null ? Number(p.q1) : 1.2, p.q2 != null ? Number(p.q2) : 0.4];
    const K = Array.isArray(p.K) && p.K.length ? p.K : [[1.0, 0.2], [0.2, 1.4], [-0.8, 0.6]];
    const V = Array.isArray(p.V) && p.V.length ? p.V : [[0.9, 0.1], [-0.4, 0.8], [0.2, -0.6]];
    const dk = Number(p.dk) > 0 ? Number(p.dk) : q.length;
    const invSqrtD = 1 / Math.sqrt(dk);
    const raw = K.map((k) => q.reduce((s, qv, j) => s + qv * Number(k[j] || 0), 0));
    const scaled = raw.map((s) => s * invSqrtD);
    const exp = scaled.map((s) => Math.exp(s));
    const Z = exp.reduce((a, b) => a + b, 0);
    const w = exp.map((e) => e / Z);
    let best = 0;
    w.forEach((v, i) => { if (v > w[best]) best = i; });
    const chain = [[0, 0]];
    let cx = 0, cy = 0;
    for (let i = 0; i < V.length && i < w.length; i++) {
      cx += w[i] * Number(V[i][0]); cy += w[i] * Number(V[i][1]);
      chain.push([cx, cy]);
    }
    return { q, K, V, dk, invSqrtD, raw, scaled, exp, Z, w, best, chain, y: [cx, cy] };
  }

  function texW(tex, size) {
    let s = String(tex == null ? '' : tex);
    const strip = (t) => t.replace(/\\(mathbf|mathrm|text|boldsymbol|operatorname|left|right)\b/g, '').replace(/\\[a-zA-Z]+/g, 'x').replace(/\\./g, '').replace(/[{}^]/g, '').replace(/_(\w)/g, '');
    s = s.replace(/\\d?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, a, b) => (strip(a).length >= strip(b).length ? strip(a) : strip(b)));
    return Math.max(size * 0.8, strip(s).length * size * 0.56 + size * 0.2);
  }

  function ground(S, b, seed) {
    if (has(S, 'plotBox')) { S.plotBox(b.x, b.y, b.w, b.h, { seed }); return; }
    M.withReg(S, () => S.rect(b.x, b.y, b.w, b.h, Object.assign({ c: 'mute', fill: null, w: M.w(S, 'guide') }, REG)));
  }
  function pip(S, x, y, r, c, seed) {
    if (has(S, 'pip')) { S.pip(x, y, r, { c, seed }); return; }
    M.withReg(S, () => S.dot(x, y, r, Object.assign({ c: 'ink', fc: c, fill: 'solid', w: M.w(S, 'hair') }, REG)));
  }
  // Soft Pastel chip with math text; the pill glows at `live` (V4 stage), plain S.tag on bare recorders.
  function chip(S, x, y, tex, o) {
    if (!has(S, 'tagBody')) return S.tag(x, y, tex, { math: true, c: o.c, size: o.size, live: o.live });
    const b = S.tag(x, y, tex, { math: true, c: o.c, size: o.size, a: 0 });
    const pad = { x: 24, y: 10 };
    if (b && b.w > 0) {
      S.tagBody({ x: b.x + pad.x, y: b.y + pad.y, w: b.w - 2 * pad.x, h: b.h - 2 * pad.y }, { c: o.c, a: o.dark ? 1 : 0.6, live: o.live || 0 });
    }
    keep(S, () => S.math(x, y, tex, { size: o.size, c: 'ink' }));
    return b;
  }

  function plane(b, R, pad) {
    const s = Math.min((b.w - 2 * pad) / (2 * R), (b.h - 2 * pad) / (2 * R));
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const px = (v) => cx + v * s, py = (v) => cy - v * s;
    return { s, px, py, P: (v) => [px(v[0]), py(v[1])], R, cx, cy };
  }
  function crossAxes(S, G) {
    keep(S, () => M.withReg(S, () => {
      const r = G.R * G.s;
      S.line(G.cx - r, G.cy, G.cx + r, G.cy, Object.assign({ c: 'mute', w: M.w(S, 'guide'), a: 0.8, noCut: true }, REG));
      S.line(G.cx, G.cy - r, G.cx, G.cy + r, Object.assign({ c: 'mute', w: M.w(S, 'guide'), a: 0.8, noCut: true }, REG));
    }));
  }
  function unitCircle(S, G) {
    keep(S, () => M.withReg(S, () => S.circle(G.cx, G.cy, G.s, Object.assign({ c: 'mute', fill: null, w: M.w(S, 'guide'), dash: [6, 8], a: 0.7, overshoot: 0 }, REG))));
  }
  // Tip labels are placed against the lines actually drawn on the plane: candidates ring the tip (nearest the
  // vector's own direction first) and the first box that clears every segment, arrow tip, pip and earlier label wins.
  function obstacles(G, b) {
    const segs = [], pts = [], boxes = [];
    const r = G.R * G.s;
    segs.push([G.cx - r, G.cy, G.cx + r, G.cy], [G.cx, G.cy - r, G.cx, G.cy + r]);
    for (let k = 0; k < 48; k++) {
      const a0 = (k / 48) * 2 * Math.PI, a1 = ((k + 1) / 48) * 2 * Math.PI;
      segs.push([G.cx + G.s * Math.cos(a0), G.cy + G.s * Math.sin(a0), G.cx + G.s * Math.cos(a1), G.cy + G.s * Math.sin(a1)]);
    }
    return { segs, pts, boxes, b };
  }
  function segBoxDist(s, r) {
    const [x0, y0, x1, y1] = s;
    let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
    let inside = true;
    for (const [pp, qq] of [[-dx, x0 - r.x], [dx, r.x + r.w - x0], [-dy, y0 - r.y], [dy, r.y + r.h - y0]]) {
      if (pp === 0) { if (qq < 0) { inside = false; break; } } else {
        const tt = qq / pp;
        if (pp < 0) { if (tt > t1) { inside = false; break; } if (tt > t0) t0 = tt; } else { if (tt < t0) { inside = false; break; } if (tt < t1) t1 = tt; }
      }
    }
    if (inside) return 0;
    const ptSeg = (px, py) => {
      const L2 = dx * dx + dy * dy || 1, t = clamp(((px - x0) * dx + (py - y0) * dy) / L2, 0, 1);
      return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
    };
    const ptBox = (px, py) => Math.hypot(Math.max(r.x - px, 0, px - r.x - r.w), Math.max(r.y - py, 0, py - r.y - r.h));
    return Math.min(ptBox(x0, y0), ptBox(x1, y1), ptSeg(r.x, r.y), ptSeg(r.x + r.w, r.y), ptSeg(r.x, r.y + r.h), ptSeg(r.x + r.w, r.y + r.h));
  }
  function clearance(r, obs) {
    let d = Infinity;
    for (const s of obs.segs) { d = Math.min(d, segBoxDist(s, r)); if (d <= 0) return 0; }
    for (const pt of obs.pts) d = Math.min(d, Math.hypot(Math.max(r.x - pt[0], 0, pt[0] - r.x - r.w), Math.max(r.y - pt[1], 0, pt[1] - r.y - r.h)) - pt[2]);
    for (const o of obs.boxes) d = Math.min(d, Math.max(o.x - r.x - r.w, r.x - o.x - o.w, o.y - r.y - r.h, r.y - o.y - o.h));
    return d;
  }
  function placeLabel(S, obs, tip, dir, tex, size, c, u) {
    const w = texW(tex, size) * 1.3 + 8, h = size * 1.15;
    const L = Math.hypot(dir[0], dir[1]) || 1, base = Math.atan2(-dir[1] / L, dir[0] / L);
    const pad = 8, need = Math.max(8, 12 * u), b = obs.b;
    let best = null;
    for (const g of [10, 22, 38, 60, 90]) {
      for (let k = 0; k < 24; k++) {
        const ang = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
        const cx = tip[0] + Math.cos(ang) * (w / 2 + g), cy = tip[1] + Math.sin(ang) * (h / 2 + g);
        const r = { x: cx - w / 2, y: cy - h / 2, w, h };
        if (r.x < b.x + pad || r.y < b.y + pad || r.x + r.w > b.x + b.w - pad || r.y + r.h > b.y + b.h - pad) continue;
        const cl = clearance(r, obs);
        if (!best || Math.min(cl, need) > Math.min(best.cl, need) + 1e-6) best = { cx, cy, r, cl };
        if (cl >= need) break;
      }
      if (best && best.cl >= need) break;
    }
    if (!best) best = { cx: tip[0], cy: tip[1] - h, r: { x: tip[0] - w / 2, y: tip[1] - 1.5 * h, w, h }, cl: 0 };
    obs.boxes.push(best.r);
    S.math(best.cx, best.cy, tex, { size, c });
    return best;
  }
  const boxOf = (a, b, min) => {
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
    const w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
    const mw = Math.max(min, w), mh = Math.max(min, h);
    return { x: x - (mw - w) / 2, y: y - (mh - h) / 2, w: mw, h: mh };
  };
  const union = (bs) => {
    const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
    return { x: x0, y: y0, w: Math.max(...bs.map((b) => b.x + b.w)) - x0, h: Math.max(...bs.map((b) => b.y + b.h)) - y0 };
  };
  const asList = (v, d) => (Array.isArray(v) ? v : (typeof v === 'string' ? v.split(/[\s,]+/).filter(Boolean) : d));
  const lbl = (arr, i, def) => (Array.isArray(arr) && arr[i] != null ? arr[i] : def);

  function qkPlane(S, b, m, p, o) {
    const ext = Math.max(1, Math.hypot(m.q[0], m.q[1]), ...m.K.map((k) => Math.hypot(Number(k[0]), Number(k[1]))));
    const G = plane(b, ext * (o.text ? 1.22 : 1.08), o.pad);
    const o0 = G.P([0, 0]);
    crossAxes(S, G);
    unitCircle(S, G);
    const qn = Math.hypot(m.q[0], m.q[1]) || 1, qh = [m.q[0] / qn, m.q[1] / qn];
    const reach = G.R * 0.94;
    keep(S, () => M.withReg(S, () => S.line(...G.P([-qh[0] * reach, -qh[1] * reach]), ...G.P([qh[0] * reach, qh[1] * reach]),
      Object.assign({ c: o.colQ, w: M.w(S, 'guide'), dash: [10, 9], a: 0.6, noCut: true }, REG))));
    const parts = {};
    const kBoxes = [];
    const shadow = m.K.map((k) => Number(k[0]) * qh[0] + Number(k[1]) * qh[1]);
    if (p.showProjections) {
      keep(S, () => m.K.forEach((k, i) => {
        const f = G.P([qh[0] * shadow[i], qh[1] * shadow[i]]);
        M.withReg(S, () => S.line(...G.P(k), ...f, Object.assign({ c: 'mute', w: M.w(S, 'guide'), dash: [6, 6] }, REG)));
        pip(S, f[0], f[1], Math.max(5, 10 * o.u), i === m.best ? o.colOut : o.colK, 40 + i);
      }));
    }
    m.K.forEach((k, i) => {
      const win = i === m.best;
      const tip = G.P(k);
      const drawK = () => M.vector(S, o0[0], o0[1], tip[0], tip[1], { c: o.colK, w: win ? 'hero' : 'mark' });
      win ? keep(S, drawK) : drawK();
      const kb = boxOf(o0, tip, 24);
      parts[`plane.k${i + 1}`] = kb;
      kBoxes.push(kb);
    });
    const qTip = G.P(m.q);
    keep(S, () => M.vector(S, o0[0], o0[1], qTip[0], qTip[1], { c: o.colQ, w: 'hero' }));
    parts['plane.q'] = boxOf(o0, qTip, 24);
    parts['plane.keys'] = union(kBoxes);
    const f1 = G.P([qh[0] * shadow[0], qh[1] * shadow[0]]);
    parts['plane.k1.shadow'] = boxOf(o0, f1, 24);
    if (o.text) {
      const obs = obstacles(G, b);
      const head = Math.max(14, 22 * o.u);
      obs.segs.push([...G.P([-qh[0] * reach, -qh[1] * reach]), ...G.P([qh[0] * reach, qh[1] * reach])]);
      m.K.forEach((k) => { const t = G.P(k); obs.segs.push([o0[0], o0[1], t[0], t[1]]); obs.pts.push([t[0], t[1], head]); });
      obs.segs.push([o0[0], o0[1], qTip[0], qTip[1]]); obs.pts.push([qTip[0], qTip[1], head]);
      if (p.showProjections) m.K.forEach((k, i) => { const f = G.P([qh[0] * shadow[i], qh[1] * shadow[i]]); obs.segs.push([...G.P(k), ...f]); obs.pts.push([f[0], f[1], 12]); });
      keep(S, () => {
        placeLabel(S, obs, qTip, m.q, p.queryLabel || '\\mathbf{q}', o.fLbl, o.colQ, o.u);
        m.K.forEach((k, i) => {
          if (o.lod === 'm' && i !== m.best) return;
          const kk = [Number(k[0]), Number(k[1])];
          placeLabel(S, obs, G.P(kk), kk, lbl(p.keyLabels, i, `\\mathbf{k}_{${i + 1}}`), o.fLbl, o.colK, o.u);
        });
      });
    }
    return { G, parts, shadow };
  }

  function blendPlane(S, b, m, p, o) {
    const ext = Math.max(1, ...m.V.map((v) => Math.hypot(Number(v[0]), Number(v[1]))), ...m.chain.map((c) => Math.hypot(c[0], c[1])));
    const G = plane(b, ext * (o.text ? 1.24 : 1.08), o.pad);
    const o0 = G.P([0, 0]);
    crossAxes(S, G);
    unitCircle(S, G);
    keep(S, () => m.V.forEach((v) => {
      const t = G.P(v);
      M.vector(S, o0[0], o0[1], t[0], t[1], { c: 'mute', w: 'guide', dash: [7, 7] });
    }));
    keep(S, () => m.V.forEach((v, i) => {
      if (i + 1 >= m.chain.length) return;
      const a = G.P(m.chain[i]), c = G.P(m.chain[i + 1]);
      if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 2) return;
      M.vector(S, a[0], a[1], c[0], c[1], { c: o.colV, w: Math.max(2.5, (3 + 9 * m.w[i]) * clamp(o.u * 1.2, 0.6, 1)) });
    }));
    const yp = G.P(m.y);
    let tip = yp;
    keep(S, () => glow(S, SOFT, () => { tip = M.vector(S, o0[0], o0[1], yp[0], yp[1], { c: o.colOut, w: 'hero' }).tip; }));
    keep(S, () => pip(S, yp[0], yp[1], Math.max(6, 11 * o.u), o.colOut, 77));
    if (o.text) {
      const obs = obstacles(G, b);
      const head = Math.max(14, 22 * o.u);
      m.V.forEach((v) => { const t = G.P(v); obs.segs.push([o0[0], o0[1], t[0], t[1]]); obs.pts.push([t[0], t[1], head]); });
      for (let i = 0; i + 1 < m.chain.length; i++) obs.segs.push([...G.P(m.chain[i]), ...G.P(m.chain[i + 1])]);
      obs.segs.push([o0[0], o0[1], yp[0], yp[1]]); obs.pts.push([yp[0], yp[1], head]);
      keep(S, () => {
        if (o.lod === 'm') placeLabel(S, obs, yp, m.y, p.outLabel || '\\mathbf{y}', o.fLbl, o.colOut, o.u);
        if (o.lod === 'l') {
          const fs = Math.max(34, Math.round(o.fLbl * 0.92));
          m.V.forEach((v, i) => {
            const vv = [Number(v[0]), Number(v[1])];
            placeLabel(S, obs, G.P(vv), vv, lbl(p.valueLabels, i, `\\mathbf{v}_{${i + 1}}`), fs, o.colV, o.u);
          });
        }
      });
    }
    return { G, tip, yTargetPx: yp, yBox: boxOf(o0, yp, 24) };
  }

  function draw(S, box, p, ctx) {
    const m = computeAttention(p);
    const lod = ctx.lod;
    const text = !ctx.mute && lod !== 's';
    const show = asList(p.parts, ['plane', 'blend']);
    const showPlane = show.includes('plane') || !show.includes('blend');
    const showBlend = show.includes('blend');
    const u = clamp(Math.min(box.w / 1660, box.h / 820), lod === 'l' ? 0.5 : 0.25, 1.2);
    const ft = (v) => Math.max(34, Math.round(v * clamp(u, 0.72, 1.15)));
    const o = {
      lod, text, u,
      colQ: ctx.palette.subject, colV: ctx.palette.opposer, colOut: ctx.palette.answer, colK: ctx.palette.control,
      fLbl: lod === 'l' ? ft(52) : 34,
      pad: lod === 's' ? 6 : Math.max(12, Math.round(30 * u)),
    };
    const planeHead = p.planeLabel || `${p.queryLabel || '\\mathbf{q}'}\\cdot ${String(lbl(p.keyLabels, 0, '\\mathbf{k}_1')).replace(/_\{?1\}?$/, '_i')}`;
    const blendHead = p.blendFormula || '\\mathbf{y}=\\sum_i w_i\\,\\mathbf{v}_i';
    const yTex = `${p.outLabel || '\\mathbf{y}'}=(${fmt(m.y[0], 2)},\\,${fmt(m.y[1], 2)})`;
    const fHead = ft(50), fChip = ft(46);

    // Header rows (LOD l): plane title | blend formula + y chip; stacks onto two rows when one row is too tight.
    const nCards = (showPlane ? 1 : 0) + (showBlend ? 1 : 0);
    const gap = lod === 's' ? Math.max(6, box.w * 0.04) : Math.max(20, Math.round(60 * u));
    const cardW0 = (box.w - gap * (nCards - 1)) / nCards;
    const chipW = texW(yTex, fChip) + 60;
    const oneRow = texW(blendHead, fHead) + chipW + 40 <= cardW0;
    const rowH = Math.round(Math.max(fHead, fChip) * 1.7);
    const headH = lod !== 'l' ? 0 : (showBlend && !oneRow ? rowH * 2 : rowH) + Math.round(12 * u);
    const cardH = box.h - headH;
    const cardW = Math.min(cardW0, Math.max(cardH * 1.35, lod === 'l' && showBlend ? chipW + 20 : 0));
    const total = cardW * nCards + gap * (nCards - 1);
    let cx = box.x + (box.w - total) / 2;
    const A = showPlane ? { x: cx, y: box.y + headH, w: cardW, h: cardH } : null;
    if (showPlane) cx += cardW + gap;
    const B = showBlend ? { x: cx, y: box.y + headH, w: cardW, h: cardH } : null;

    const parts = {};
    let blendRes = null;
    if (A) {
      ground(S, A, 104);
      const R = qkPlane(S, A, m, p, o);
      parts.plane = A;
      Object.assign(parts, R.parts);
    }
    if (B) {
      ground(S, B, 105);
      blendRes = blendPlane(S, B, m, p, o);
      parts.blend = B;
      parts['blend.y'] = blendRes.yBox;
    }
    if (lod === 'l' && text) {
      const hy1 = box.y + rowH / 2;
      keep(S, () => {
        if (A) S.math(A.x + A.w / 2, hy1, planeHead, { size: fHead, c: 'ink' });
        if (B) {
          if (oneRow) {
            const tw = texW(blendHead, fHead), gw = tw + 40 + chipW;
            const x0 = B.x + (B.w - gw) / 2;
            S.math(x0 + tw / 2, hy1, blendHead, { size: fHead, c: 'ink' });
            chip(S, x0 + tw + 40 + chipW / 2, hy1, yTex, { c: o.colOut, size: fChip, live: SOFT, dark: ctx.dark });
          } else {
            S.math(B.x + B.w / 2, hy1, blendHead, { size: fHead, c: 'ink' });
            chip(S, B.x + B.w / 2, hy1 + rowH, yTex, { c: o.colOut, size: fChip, live: SOFT, dark: ctx.dark });
          }
        }
      });
    }

    const readouts = Object.assign({}, m);
    if (blendRes) {
      readouts.blendTipPx = blendRes.tip;
      readouts.yTargetPx = blendRes.yTargetPx;
      readouts.tipErrorPx = Math.hypot(blendRes.tip[0] - blendRes.yTargetPx[0], blendRes.tip[1] - blendRes.yTargetPx[1]);
    } else {
      readouts.blendTipPx = null;
      readouts.tipErrorPx = 0;
    }
    return { parts, readouts };
  }

  Ink.comp.define('attentionMap', {
    domain: 'dl',
    tags: ['attention', 'vectors', 'dot-product', 'blend', 'transformer'],
    summary: 'Attention geometry: query/key plane with unit circle beside the tip-to-tail value blend y = sum w_i v_i (output soft-lit).',
    driverParam: 'q2',
    params: {
      q1: 'number', q2: 'number', q: 'any', K: 'any', V: 'any', dk: 'number',
      queryLabel: 'string', keyLabels: 'any', valueLabels: 'any', outLabel: 'string',
      planeLabel: 'string', blendFormula: 'string', showProjections: 'bool', parts: 'any',
    },
    defaults: {
      q1: 1.2,
      q2: 0.4,
      K: [[1.0, 0.2], [0.2, 1.4], [-0.8, 0.6]],
      V: [[0.9, 0.1], [-0.4, 0.8], [0.2, -0.6]],
      queryLabel: '\\mathbf{q}',
      keyLabels: ['\\mathbf{k}_1', '\\mathbf{k}_2', '\\mathbf{k}_3'],
      valueLabels: ['\\mathbf{v}_1', '\\mathbf{v}_2', '\\mathbf{v}_3'],
      outLabel: '\\mathbf{y}',
      blendFormula: '\\mathbf{y}=\\sum_i w_i\\,\\mathbf{v}_i',
      showProjections: false,
      parts: ['plane', 'blend'],
    },
    states: {
      base: { q1: 1.2, q2: 0.4 },
      shift: { q1: 1.2, q2: 1.6 },
      neg: { q1: 1.2, q2: -0.4 },
    },
    minBox: { s: { w: 160, h: 90 }, m: { w: 420, h: 220 }, l: { w: 900, h: 460 } },
    parts: ['plane', 'plane.q', 'plane.keys', 'plane.k1', 'plane.k1.shadow', 'plane.k2', 'plane.k3', 'blend', 'blend.y'],
    recompute(p) { return computeAttention(p); },
    draw,
  });
})(typeof window !== 'undefined' ? window : globalThis);
