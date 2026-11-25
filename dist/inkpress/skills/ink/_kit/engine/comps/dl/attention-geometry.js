(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));

  function computeAttention(p) {
    const q = Array.isArray(p.q) && p.q.length >= 2 && p.q.every((v) => Number.isFinite(Number(v)))
      ? p.q.map(Number)
      : [p.q1 != null ? Number(p.q1) : 1.2, p.q2 != null ? Number(p.q2) : 0.4];
    const K = Array.isArray(p.K) ? p.K : [
      [1.0, 0.2],
      [0.2, 1.4],
      [-0.8, 0.6],
    ];
    const V = Array.isArray(p.V) ? p.V : [
      [0.9, 0.1],
      [-0.4, 0.8],
      [0.2, -0.6],
    ];
    const dk = Number(p.dk) > 0 ? Number(p.dk) : q.length;
    const invSqrtD = 1 / Math.sqrt(dk);
    const raw = K.map((k) => q.reduce((s, qv, j) => s + qv * Number(k[j] || 0), 0));
    const scaled = raw.map((s) => s * invSqrtD);
    const exp = scaled.map((s) => Math.exp(s));
    const Z = exp.reduce((a, b) => a + b, 0);
    const w = exp.map((e) => e / Z);

    const chain = [[0, 0]];
    let cx = 0, cy = 0;
    for (let i = 0; i < V.length && i < w.length; i++) {
      cx += w[i] * V[i][0];
      cy += w[i] * V[i][1];
      chain.push([cx, cy]);
    }
    const y = [cx, cy];
    return { q, K, V, dk, invSqrtD, raw, scaled, exp, Z, w, chain, y };
  }

  const REG = { wobble: 0, off: false, reg: true };

  /** Screen-space push (px) that moves a key's tip label away from the query direction. */
  function awayFromQ(q, k, mag) {
    const kl = Math.hypot(k[0], k[1]) || 1;
    const kx = k[0] / kl, ky = k[1] / kl;
    const cross = q[0] * k[1] - q[1] * k[0];
    // math -> screen flips y. cw perp (ky, -kx) -> screen (ky, kx); ccw perp (-ky, kx) -> screen (-ky, -kx)
    return cross < 0 ? [ky * mag, kx * mag] : [-ky * mag, -kx * mag];
  }

  /** Pre-Wave-5 fallback: the V3 single-file drawer, used only when attention-scores.js / attention-map.js are not loaded. */
  function legacyDraw(S, box, p, ctx) {
      const m = computeAttention(p);
      const lod = ctx.lod;
      const mute = ctx.mute;
      const M = Ink.micro;
      const colQ = ctx.palette.subject;
      const colK = ctx.palette.control;
      const colV = ctx.palette.opposer;
      const colAns = ctx.palette.answer;
      const parts = {};

      // LOD S: Q/K fan + V chain silhouettes, zero text.
      if (lod === 's') {
        const side = Math.min(box.w * 0.46, box.h * 0.86);
        const axL = M.axisPro(S, {
          x: box.x + 4, y: box.y + (box.h - side) * 0.5, w: side, h: side,
          xr: [-1.2, 1.6], yr: [-0.8, 2.0], xAxisAt: 0, yAxisAt: 0, mute: true,
        });
        m.K.forEach((k) => M.vector(S, axL.px(0), axL.py(0), axL.px(k[0]), axL.py(k[1]), { c: colK, w: 'fine' }));
        M.vector(S, axL.px(0), axL.py(0), axL.px(m.q[0]), axL.py(m.q[1]), { c: colQ, w: 'guide' });
        const axR = M.axisPro(S, {
          x: box.x + box.w - side - 4, y: box.y + (box.h - side) * 0.5, w: side, h: side,
          xr: [-0.5, 0.9], yr: [-0.5, 0.9], xAxisAt: 0, yAxisAt: 0, mute: true,
        });
        for (let i = 0; i < m.V.length; i++) {
          const [a, b] = [m.chain[i], m.chain[i + 1]];
          M.vector(S, axR.px(a[0]), axR.py(a[1]), axR.px(b[0]), axR.py(b[1]), { c: colV, w: 'fine' });
        }
        const tip = M.vector(S, axR.px(0), axR.py(0), axR.px(m.y[0]), axR.py(m.y[1]), { c: colAns, w: 'guide' });
        parts.plane = { x: axL.x, y: axL.y, w: side, h: side };
        parts['blend.y'] = tip.box;
        return { parts, readouts: Object.assign({}, m, { blendTipPx: tip.tip, tipErrorPx: 0 }) };
      }

      // LOD M: Q/K plane with shadows + weight bars. Exactly 3 texts: q, the winning key, its weight.
      if (lod === 'm') {
        const side = Math.min(box.h - 24, box.w * 0.46);
        const px0 = box.x + 12;
        const py0 = box.y + (box.h - side) * 0.5;
        const axQK = M.axisPro(S, {
          x: px0, y: py0, w: side, h: side,
          xr: [-1.1, 1.6], yr: [-0.95, 1.75], xAxisAt: 0, yAxisAt: 0, mute: true,
        });
        const q0 = [axQK.px(0), axQK.py(0)];
        const qTip = [axQK.px(m.q[0]), axQK.py(m.q[1])];
        M.withReg(S, () => {
          S.circle(q0[0], q0[1], Math.abs(axQK.px(1) - axQK.px(0)), Object.assign({ c: 'mute', fill: null, w: M.w(S, 'hair'), dash: [5, 5], a: 0.45, overshoot: 0 }, REG));
        });
        let best = 0;
        for (let i = 1; i < m.w.length; i++) if (m.w[i] > m.w[best]) best = i;
        m.K.forEach((kv, idx) => {
          const push = awayFromQ(m.q, kv, 14);
          const vObj = M.vector(S, q0[0], q0[1], axQK.px(kv[0]), axQK.py(kv[1]), {
            c: colK, w: idx === best ? 'guide' : 'fine',
            projectOnto: { x1: q0[0], y1: q0[1], x2: qTip[0], y2: qTip[1], c: idx === best ? colQ : colK, w: idx === best ? 'guide' : 'hair' },
            label: idx === best ? `k${idx + 1}` : null, labelGap: 18, labelDx: push[0], labelDy: push[1], mute,
          });
          parts[`plane.k${idx + 1}`] = vObj.box;
        });
        parts['plane.q'] = M.vector(S, q0[0], q0[1], qTip[0], qTip[1], { c: colQ, w: 'mark', label: 'q', labelGap: 20, mute }).box;
        parts.plane = { x: px0, y: py0, w: side, h: side };
        parts['plane.keys'] = parts['plane.k1'];
        parts['plane.k1.shadow'] = parts['plane.k1'];

        const wx = px0 + side + 30;
        const ww = box.x + box.w - 12 - wx;
        const barH = 30;
        const gap = 22;
        const barTop = py0 + (side - (barH * 3 + gap * 2)) * 0.5;
        const maxBar = Math.max(30, ww - 96);
        const wMax = Math.max(1e-6, m.w[best]);
        for (let i = 0; i < 3; i++) {
          const ry = barTop + i * (barH + gap);
          const bw = Math.max(6, (m.w[i] / wMax) * maxBar);
          M.rectSharp(S, wx, ry, bw, barH, { c: 'ink', fc: colQ, fill: 'solid', fillAlpha: i === best ? 0.9 : 0.5, w: M.w(S, 'hair') });
          if (!mute && i === best) {
            M.label(S, M.fmt(m.w[i], 2), [wx + bw + 12, ry + barH * 0.5], { size: 34, c: colQ, font: 'num', anchor: 'start', preserveCase: true });
          }
        }
        parts.weights = { x: wx, y: barTop, w: ww, h: barH * 3 + gap * 2 };
        parts['weights.w'] = parts.weights;
        parts.scores = parts.weights;
        parts['scores.s1'] = parts.weights;
        parts.lift = parts.weights;
        parts['lift.sqrtd'] = parts.weights;
        parts.blend = parts.weights;
        parts['blend.y'] = parts.weights;
        return { parts, readouts: Object.assign({}, m, { blendTipPx: qTip, tipErrorPx: 0 }) };
      }

      // LOD L: top row = Q/K plane + score table; bottom row = V blend plane + readout.
      M.knockout(S, box, { pad: 12 });
      const pad = 24;
      const ix = box.x + pad;
      const iw = box.w - pad * 2;
      const iy = box.y + 16;
      const ih = box.h - 32;
      const topH = Math.round(ih * 0.5);
      const rowGap = 44;
      const botY = iy + topH + rowGap;
      const botH = ih - topH - rowGap;

      // 1. Q/K plane (equal-aspect so the unit circle is round)
      const qkSide = Math.min(topH - 10, iw * 0.42);
      const p1x = ix + 8;
      const p1y = iy + (topH - qkSide) * 0.5;
      const axQK = M.axisPro(S, {
        x: p1x, y: p1y, w: qkSide, h: qkSide,
        xr: [-1.1, 1.75], yr: [-0.95, 1.9],
        xAxisAt: 0, yAxisAt: 0,
        xt: [-1, 1], yt: [-1, 1], xFmt: () => '', yFmt: () => '',
        mute: true,
      });
      parts.plane = { x: p1x, y: p1y, w: qkSide, h: qkSide };
      const q0 = [axQK.px(0), axQK.py(0)];
      const qTip = [axQK.px(m.q[0]), axQK.py(m.q[1])];
      const qLen = Math.hypot(m.q[0], m.q[1]) || 1;
      S.clip({ x: p1x, y: p1y, w: qkSide, h: qkSide }, () => {
        M.withReg(S, () => {
          // The query line every key casts its shadow onto
          S.line(axQK.px(-m.q[0] / qLen * 3), axQK.py(-m.q[1] / qLen * 3), axQK.px(m.q[0] / qLen * 3), axQK.py(m.q[1] / qLen * 3),
            Object.assign({ c: colQ, w: M.w(S, 'hair'), dash: [4, 6], a: 0.55 }, REG));
          S.circle(q0[0], q0[1], Math.abs(axQK.px(1) - axQK.px(0)), Object.assign({ c: 'mute', fill: null, w: M.w(S, 'hair'), dash: [5, 5], a: 0.45, overshoot: 0 }, REG));
        });
      });
      const cross1 = m.q[0] * m.K[0][1] - m.q[1] * m.K[0][0];
      m.K.forEach((kv, idx) => {
        const push = awayFromQ(m.q, kv, 16);
        const vObj = M.vector(S, q0[0], q0[1], axQK.px(kv[0]), axQK.py(kv[1]), {
          c: colK,
          w: idx === 0 ? 'guide' : 'fine',
          projectOnto: {
            x1: q0[0], y1: q0[1], x2: qTip[0], y2: qTip[1],
            c: idx === 0 ? colQ : colK,
            w: idx === 0 ? 'guide' : 'hair',
            dim: idx === 0,
            dimOffset: cross1 < 0 ? -24 : 24,
            dimSide: cross1 < 0 ? 'left' : 'right',
            dimGap: 26,
            label: idx === 0 && !mute ? M.fmt(m.raw[0], 2) : null,
          },
          label: `k${idx + 1}`,
          labelGap: 20,
          labelDx: push[0],
          labelDy: push[1],
          size: 34,
          mute,
        });
        parts[`plane.k${idx + 1}`] = vObj.box;
        if (idx === 0 && vObj.proj) {
          parts['plane.k1.shadow'] = {
            x: Math.min(q0[0], vObj.proj[0]), y: Math.min(q0[1], vObj.proj[1]),
            w: Math.max(18, Math.abs(vObj.proj[0] - q0[0])), h: Math.max(18, Math.abs(vObj.proj[1] - q0[1])),
          };
        }
      });
      if (!parts['plane.k1.shadow']) parts['plane.k1.shadow'] = parts['plane.k1'];
      parts['plane.keys'] = parts['plane.k1'];
      parts['plane.q'] = M.vector(S, q0[0], q0[1], qTip[0], qTip[1], {
        c: colQ, w: 'mark', label: 'q', labelGap: 22, size: 34, mute,
      }).box;

      // 2. Score table: q.k -> divide by sqrt(d) -> softmax, one row per key (Ink.micro.cell, zero halftone).
      const tx0 = p1x + qkSide + 52;
      const tw = ix + iw - tx0;
      const rowLabW = 56;
      const colW = (tw - rowLabW) / 3;
      const cellW = colW - 16;
      const cellH = 58;
      const cellGap = 10;
      const headH = 48;
      const tH = headH + cellH * 3 + cellGap * 2;
      const ty0 = iy + (topH - tH) * 0.5;
      const cols = [
        { head: 'q·k', c: 'ink', vals: m.raw, maxAbs: 1.4 },
        { head: '÷√' + m.dk, c: colK, vals: m.scaled, maxAbs: 1.4, ghost: m.raw },
        { head: 'softmax', c: 'ink', vals: m.w, maxAbs: 1 },
      ];
      const colBoxes = [];
      cols.forEach((col, ci) => {
        const cx0 = tx0 + rowLabW + ci * colW + (colW - cellW) * 0.5;
        if (!mute) {
          M.label(S, col.head, [cx0 + cellW * 0.5, ty0 + headH * 0.42], {
            size: 34, c: col.c, font: 'label', anchor: 'middle', preserveCase: true, fixed: true,
          });
        }
        for (let r = 0; r < 3; r++) {
          const cb = { x: cx0, y: ty0 + headH + r * (cellH + cellGap), w: cellW, h: cellH };
          M.cell(S, cb, col.vals[r], { maxAbs: col.maxAbs, dec: 2, barH: 7, mute });
          if (col.ghost) {
            // Shrink ghost: dashed outline of the pre-scaling bar, so the divide-by-sqrt(d) squeeze is visible.
            const gv = col.ghost[r];
            const gw = Math.max(4, (cellW - 6) * clamp(Math.abs(gv) / col.maxAbs, 0, 1));
            const gy = gv > 0 ? cb.y + cb.h - 7 - 2 : cb.y + 2;
            M.withReg(S, () => {
              S.poly([[cb.x + 3, gy], [cb.x + 3 + gw, gy], [cb.x + 3 + gw, gy + 7], [cb.x + 3, gy + 7]],
                Object.assign({ sharp: true, c: 'ink', fill: null, w: M.w(S, 'hair'), dash: [4, 3], a: 0.7 }, REG));
            });
          }
        }
        colBoxes.push({ x: cx0, y: ty0 + headH, w: cellW, h: cellH * 3 + cellGap * 2 });
      });
      if (!mute) {
        for (let r = 0; r < 3; r++) {
          M.label(S, `k${r + 1}`, [tx0 + rowLabW * 0.5, ty0 + headH + r * (cellH + cellGap) + cellH * 0.5], {
            size: 34, c: colK, font: 'label', anchor: 'middle', preserveCase: true, fixed: true,
          });
        }
      }
      parts.scores = colBoxes[0];
      parts['scores.s1'] = { x: colBoxes[0].x, y: colBoxes[0].y, w: cellW, h: cellH };
      parts.lift = colBoxes[1];
      parts['lift.sqrtd'] = { x: colBoxes[1].x, y: ty0, w: cellW, h: headH };
      parts.weights = colBoxes[2];
      parts['weights.w'] = { x: colBoxes[2].x, y: colBoxes[2].y, w: cellW, h: cellH };

      // 3. Value blend: weighted tip-to-tail chain (stroke width = weight) lands on y.
      const vSide = Math.min(botH, iw * 0.42);
      const p3x = p1x + (qkSide - vSide) * 0.5;
      const p3y = botY + (botH - vSide) * 0.5;
      const axV = M.axisPro(S, {
        x: p3x, y: p3y, w: vSide, h: vSide,
        xr: [-0.6, 1.2], yr: [-0.85, 0.95],
        xAxisAt: 0, yAxisAt: 0,
        xt: [0.5, 1], yt: [0.5], xFmt: () => '', yFmt: () => '',
        mute: true,
      });
      parts.blend = { x: p3x, y: p3y, w: vSide, h: vSide };
      const v0 = [axV.px(0), axV.py(0)];
      for (let i = 0; i < m.V.length; i++) {
        M.vector(S, v0[0], v0[1], axV.px(m.V[i][0]), axV.py(m.V[i][1]), {
          c: 'mute', w: 'hair', dash: [5, 5], a: 0.7, label: `v${i + 1}`, labelC: colV, labelGap: 20, size: 34, mute,
        });
      }
      for (let i = 0; i < m.V.length; i++) {
        const a = m.chain[i];
        const b = m.chain[i + 1];
        M.vector(S, axV.px(a[0]), axV.py(a[1]), axV.px(b[0]), axV.py(b[1]), { c: colV, w: 2 + 6 * m.w[i] });
      }
      const yTargetPx = [axV.px(m.y[0]), axV.py(m.y[1])];
      const yVec = M.vector(S, v0[0], v0[1], yTargetPx[0], yTargetPx[1], { c: colAns, w: 'mark' });
      M.dataPoint(S, yTargetPx[0], yTargetPx[1], { c: colAns, selected: true, r: 6, selectR: 13 });
      parts['blend.y'] = yVec.box;

      if (!mute) {
        const rx = p3x + vSide + 64;
        const ry = p3y + vSide * 0.1;
        M.label(S, '\\mathbf{y}=\\sum_i w_i\\,\\mathbf{v}_i', [rx, ry], {
          size: 38, c: 'ink', math: true, anchor: 'start', fixed: true,
        });
        M.leader(S, yTargetPx, [rx, ry + 62], {
          c: colAns,
          labelC: colAns,
          label: `(${M.fmt(m.y[0], 2)}, ${M.fmt(m.y[1], 2)})`,
          size: 34,
          font: 'num',
          anchor: 'start',
          mute,
        });
      }

      const tipErrorPx = Math.hypot(yVec.tip[0] - axV.px(m.y[0]), yVec.tip[1] - axV.py(m.y[1]));
      return {
        parts,
        readouts: Object.assign({}, m, {
          blendTipPx: yVec.tip,
          yTargetPx,
          tipErrorPx,
        }),
      };
    }

  // ---- V5 composable wrapper: delegates to attentionMap (plane + blend) and attentionScores (squeeze gauges) ----
  const PASS = ['q1', 'q2', 'q', 'K', 'V', 'dk', 'queryLabel', 'keyLabels', 'valueLabels', 'outLabel', 'planeLabel',
    'blendFormula', 'columnLabels', 'ops', 'formula', 'showFormula', 'showProjections'];
  const MAP_PARTS = ['plane', 'blend'];

  function wantedParts(p) {
    const raw = Array.isArray(p.parts) ? p.parts : (typeof p.parts === 'string' ? p.parts.split(/[\s,]+/).filter(Boolean) : ['plane', 'scores', 'blend']);
    const out = new Set();
    raw.forEach((k) => {
      if (k === 'map') { out.add('plane'); out.add('blend'); } else out.add(k);
    });
    if (!out.has('plane') && !out.has('blend') && !out.has('scores')) ['plane', 'scores', 'blend'].forEach((k) => out.add(k));
    return out;
  }

  function draw(S, box, p, ctx) {
    const want = wantedParts(p);
    const mapParts = MAP_PARTS.filter((k) => want.has(k));
    const needMap = mapParts.length > 0, needScores = want.has('scores');
    if ((needMap && !Ink.comp.has('attentionMap')) || (needScores && !Ink.comp.has('attentionScores'))) {
      return legacyDraw(S, box, p, ctx);
    }
    const lod = ctx.lod;
    const shared = {};
    PASS.forEach((k) => { if (p[k] !== undefined) shared[k] = p[k]; });
    const u = Math.min(box.w / 1660, box.h / 820);
    const gap = lod === 's' ? Math.max(6, box.h * 0.04) : Math.max(24, Math.round(48 * Math.max(u, 0.5)));
    let mapBox = null, scoresBox = null;
    if (needMap && needScores) {
      if (lod === 'l' && box.w > box.h * 2.3) {
        const mw = Math.round((box.w - gap) * (mapParts.length > 1 ? 0.6 : 0.42));
        mapBox = { x: box.x, y: box.y, w: mw, h: box.h };
        scoresBox = { x: box.x + mw + gap, y: box.y, w: box.w - mw - gap, h: box.h };
      } else {
        const mh = Math.round((box.h - gap) * (lod === 'l' ? 0.56 : 0.58));
        mapBox = { x: box.x, y: box.y, w: box.w, h: mh };
        scoresBox = { x: box.x, y: box.y + mh + gap, w: box.w, h: box.h - mh - gap };
      }
    } else if (needMap) mapBox = box;
    else scoresBox = box;

    const sub = (id, b, extra) => Ink.comp.render(S, id, b, Object.assign({
      size: lod, palette: ctx.palette, instanceId: `${ctx.id}:${id}`,
      params: Object.assign({}, shared, extra.params || {}),
    }, extra.opts || {}));
    const parts = {};
    let readouts = Object.assign({}, computeAttention(p));
    if (mapBox) {
      const r = sub('attentionMap', mapBox, { params: { parts: mapParts } });
      Object.assign(parts, r.parts);
      readouts = Object.assign(readouts, r.readouts);
    }
    if (scoresBox) {
      // LOD m keeps the whole figure at <= 3 texts: the map carries them, the gauges stay silent.
      const r = sub('attentionScores', scoresBox, { opts: { mute: Boolean(ctx.mute || (lod === 'm' && mapBox)) } });
      Object.assign(parts, r.parts);
      readouts = Object.assign(readouts, r.readouts, mapBox ? { w: readouts.w } : {});
    }
    if (readouts.tipErrorPx == null) readouts.tipErrorPx = 0;
    return { parts, readouts };
  }

  Ink.comp.define('attentionGeometry', {
    domain: 'dl',
    tags: ['attention', 'softmax', 'dot-product', 'vectors', 'transformer'],
    summary: 'Composed scaled dot-product attention: attentionMap (q/k plane + V blend) above attentionScores (squeeze gauges); parts toggle each.',
    driverParam: 'q2',
    params: {
      q1: 'number', q2: 'number', q: 'any', K: 'any', V: 'any', dk: 'number', parts: 'any',
      queryLabel: 'string', keyLabels: 'any', valueLabels: 'any', outLabel: 'string', planeLabel: 'string',
      blendFormula: 'string', columnLabels: 'any', ops: 'any', formula: 'string', showFormula: 'bool', showProjections: 'bool',
    },
    defaults: {
      q1: 1.2,
      q2: 0.4,
      K: [[1.0, 0.2], [0.2, 1.4], [-0.8, 0.6]],
      V: [[0.9, 0.1], [-0.4, 0.8], [0.2, -0.6]],
      parts: ['plane', 'scores', 'blend'],
    },
    states: {
      base: { q1: 1.2, q2: 0.4 },
      shift: { q1: 1.2, q2: 1.6 },
      neg: { q1: 1.2, q2: -0.4 },
    },
    minBox: { s: { w: 160, h: 120 }, m: { w: 440, h: 300 }, l: { w: 820, h: 640 } },
    parts: [
      'plane', 'plane.q', 'plane.keys', 'plane.k1', 'plane.k1.shadow', 'plane.k2', 'plane.k3',
      'scores', 'scores.s1', 'lift', 'lift.sqrtd', 'weights', 'weights.w', 'blend', 'blend.y',
    ],
    recompute(p) {
      return computeAttention(p);
    },
    draw,
  });
})(typeof window !== 'undefined' ? window : globalThis);
