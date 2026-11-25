// W4-C Stage 1 prototype layer (NOT engine code). Three architectural overhauls (A / B / C) for the stats
// flagships bayesPopulation and rocLinked, drawn only through the live engine (S.* V4 riso primitives +
// Ink.micro.* W1 helpers). Palette tokens only, seeded bodies (no random calls), no filters, no inline slash
// fractions (stacked \dfrac only). Every name / unit / class header comes from the DATA objects below (what an
// agent would pass); the drawers hold no domain copy. Each scene is a frozen frame so A / B / C compare like
// for like in rose and night.
(function (global) {
  'use strict';
  const P = (global.W4C = {});
  const M = () => Ink.micro;
  const WITHIN = { x: 74, y: 74, w: 1772, h: 932 };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const frame = (S) => { M().beginFrame(S, { within: WITHIN }); S.focus({ style: 'neon', dim: 0.45 }); };
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const tex = (s) => String(s).replace(/([{}%&#_$])/g, '\\$1');
  const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }
  const hatch = (S, pts, c, a) => S.poly(pts, { c: c || 'mute', fc: c || 'mute', fill: 'hatch', w: 0, a: a != null ? a : 0.5, wobble: 0, off: false, reg: true });
  const wash = (S, pts, c, seed) => S.crayon(pts, { c, wash: true, seed });
  const lbl = (S, x, y, str, o) => S.label(x, y, str, Object.assign({ size: 40, preserveCase: true, font: 'label' }, o || {}));

  // ======================================================================================
  // BAYES · params (every name / unit is data; aliases p / sens / spec accepted)
  // ======================================================================================
  const BAYES_DEFAULTS = {
    prior: 0.02, tpr: 0.90, fpr: 0.15, popCount: 1000, crop: 0,
    conditionLabel: 'condition', positiveLabel: 'has it', negativeLabel: 'clear',
    testLabel: 'test +', testNegLabel: 'test −',
    tpLabel: 'TP', fpLabel: 'FP', fnLabel: 'FN', tnLabel: 'TN', unitLabel: 'people',
    parts: ['population', 'loupe', 'posterior', 'formula'],
  };
  // Integer-count Bayes (same rounding as engine/comps/stats/bayes-population.js computeBayes).
  function computeBayes(D) {
    const prev = clamp(Number(D.prior != null ? D.prior : D.p != null ? D.p : 0.02), 0.002, 0.98);
    const sens = clamp(Number(D.tpr != null ? D.tpr : D.sens != null ? D.sens : 0.9), 0.01, 0.999);
    const spec = clamp(D.spec != null ? Number(D.spec) : 1 - Number(D.fpr != null ? D.fpr : 0.15), 0.01, 0.999);
    const N = Math.max(100, Math.round(D.popCount != null ? D.popCount : D.totalCount != null ? D.totalCount : 1000));
    const nSick = Math.max(1, Math.round(prev * N));
    const nWell = N - nSick;
    const nTP = Math.round(nSick * sens);
    const nFN = nSick - nTP;
    const nFP = Math.round(nWell * (1 - spec));
    const nTN = nWell - nFP;
    const nPos = nTP + nFP;
    const ppv = nPos > 0 ? nTP / nPos : 0;
    return { p: prev, sens, spec, N, nSick, nWell, nTP, nFN, nFP, nTN, nPos, ppv, ppvPct: ppv * 100 };
  }
  const RARE = { prior: 0.02 };
  const COMMON = {
    prior: 0.30, conditionLabel: 'mail', positiveLabel: 'spam', negativeLabel: 'ham',
    testLabel: 'flagged', testNegLabel: 'passed', unitLabel: 'emails',
  };
  P.computeBayes = computeBayes;
  P.BAYES = { RARE, COMMON, DEFAULTS: BAYES_DEFAULTS };

  // Lay `count` positions row-major into region r, centred; returns { pts, r }.
  function gridIn(region, count, maxR) {
    if (count <= 0) return { pts: [], r: 0 };
    const cols = Math.max(1, Math.min(count, Math.round(Math.sqrt(count * region.w / region.h)) || 1));
    const rows = Math.ceil(count / cols);
    const pitch = Math.min(region.w / cols, region.h / rows);
    const ox = region.x + (region.w - cols * pitch) / 2, oy = region.y + (region.h - rows * pitch) / 2;
    const pts = [];
    for (let i = 0; i < count; i++) pts.push([ox + ((i % cols) + 0.5) * pitch, oy + (Math.floor(i / cols) + 0.5) * pitch]);
    return { pts, r: Math.min(maxR || 22, pitch * 0.36), pitch, cols, rows, ox, oy };
  }
  // Column-major staircase outline (cell units -> px) around the contiguous index range [a, b).
  function stair(a, b, R, X, Y, pitch, pad) {
    const ca = Math.floor(a / R), ra = a % R, cb = Math.floor((b - 1) / R), rb = (b - 1) % R;
    const px = (c) => X + c * pitch, py = (r) => Y + r * pitch;
    const q = pad || 0;
    if (ca === cb) return rectPts(px(ca) - q, py(ra) - q, pitch + 2 * q, (rb - ra + 1) * pitch + 2 * q);
    return [
      [px(ca) - q, py(ra) - q], [px(ca + 1) - q, py(ra) - q], [px(ca + 1) - q, py(0) - q], [px(cb + 1) + q, py(0) - q],
      [px(cb + 1) + q, py(rb + 1) + q], [px(cb) + q, py(rb + 1) + q], [px(cb) + q, py(R) + q], [px(ca) - q, py(R) + q],
    ];
  }

  // Shared posterior pieces --------------------------------------------------------------
  function postBar(S, x, y, w, h, m, crop) {
    return S.bar(x, y, w, h, [{ frac: m.ppv, c: 'c1', live: crop ? 1 : undefined }, { frac: 1 - m.ppv, c: 'c2' }], { ticks: false, id: 'post' });
  }
  const ratioTex = (m) => `\\dfrac{${m.nTP}}{${m.nPos}}`;
  const pct = (m) => `${m.ppvPct.toFixed(1)}%`;
  const chip = (S, x, y, name, n, c, o) => S.tag(x, y, `${name} ${n}`, Object.assign({ c, size: 38, preserveCase: true }, o || {}));

  // ======================================================================================
  // BAYES A · POPULATION TRAY: every person is a riso pip in a grounded tray (TN = mute hatch context),
  // positives cropped by a c3 4B staircase -> split posterior wax bar + stacked Bayes ratio callout.
  // ======================================================================================
  function bayesA(S, D, m, crop) {
    const has = (k) => D.parts.indexOf(k) !== -1;
    const R = 25, cols = Math.ceil(m.N / R), pitch = Math.min(960 / cols, 600 / R);
    const T = { x: 96, y: 112, w: 1060, h: 856 };
    const gx = T.x + (T.w - cols * pitch) / 2, gy = 196;
    const at = (i) => [gx + (Math.floor(i / R) + 0.5) * pitch, gy + ((i % R) + 0.5) * pitch];
    const rP = pitch * 0.36;
    // order: TN | FN | TP | FP  -> condition block (FN,TP) and positive block (TP,FP) are both contiguous
    const iFN = m.nTN, iTP = iFN + m.nFN, iFP = iTP + m.nTP;
    if (has('population')) {
      S.plotBox(T.x, T.y, T.w, T.h, { seed: 31 });
      lbl(S, T.x + T.w / 2, 150, `${m.N} ${D.unitLabel}`, { size: 40 });
      hatch(S, stair(0, m.nTN, R, gx, gy, pitch, -3), 'mute', 0.5);
      for (let i = iFN; i < iTP; i++) S.pip(...at(i), rP, { c: 'c1', filled: false, seed: 300 + i });
      const pos = () => {
        for (let i = iTP; i < iFP; i++) S.pip(...at(i), rP, { c: 'c1', seed: 300 + i });
        for (let i = iFP; i < m.N; i++) S.pip(...at(i), rP, { c: 'c2', seed: 300 + i });
      };
      crop ? keep(S, pos) : pos();
      keep(S, () => {
        const outline = stair(iTP, m.N, R, gx, gy, pitch, 4);
        S.poly(outline, { c: crop ? 'c3' : 'mute', fill: null, w: crop ? 'mark' : 'guide', sharp: true, wobble: 0, off: false, reg: true, pen: '4b', dash: crop ? null : [10, 8] });
      });
      // count chips under the tray: negatives always; positives only when no posterior panel names them
      const cy = 880, solo = !has('posterior');
      const xs = solo ? [236, 466, 696, 926] : [gx + 150, gx + cols * pitch - 330];
      chip(S, xs[0], cy, D.tnLabel, m.nTN, 'mute');
      chip(S, xs[1], cy, D.fnLabel, m.nFN, 'c1');
      if (solo) keep(S, () => { chip(S, xs[2], cy, D.tpLabel, m.nTP, 'c1'); chip(S, xs[3], cy, D.fpLabel, m.nFP, 'c2'); });
    }
    const Q = { x: 1200, y: 112, w: 626, h: 856 }, qx = Q.x + Q.w / 2;
    if (has('posterior') || has('formula')) S.plotBox(Q.x, Q.y, Q.w, Q.h, { seed: 32 });
    if (has('posterior')) {
      keep(S, () => {
        lbl(S, qx, 170, `${m.nPos} ${D.testLabel}`, { size: 40 });
        postBar(S, 1253, 236, 520, 80, m, crop);
        chip(S, 1338, 384, D.tpLabel, m.nTP, 'c1');
        chip(S, 1690, 384, D.fpLabel, m.nFP, 'c2');
        if (has('population')) M().bluntArrow(S, [[gx + cols * pitch + 14, 276], [1238, 276]], { c: crop ? 'c3' : 'mute', w: 'mark' });
        S.math(qx, 708, `P(\\text{${tex(D.positiveLabel)}} \\mid \\text{${tex(D.testLabel)}})`, { size: 44, c: 'ink' });
        S.tag(qx, 822, pct(m), { c: 'c1', size: 64, live: crop ? 1 : undefined });
      });
    }
    if (has('formula')) {
      keep(S, () => S.math(qx, 556, `\\dfrac{\\text{${tex(D.tpLabel)}}}{\\text{${tex(D.tpLabel)}}+\\text{${tex(D.fpLabel)}}} = ${ratioTex(m)}`, { size: 54, c: 'ink' }));
    }
  }

  // ======================================================================================
  // BAYES B · UNIT-SQUARE MOSAIC: condition columns x test rows; TP / FP as dimmed crayon WASH under dark-rimmed
  // pips, TN = mute hatch only, FN = paper + hollow pips; c3 crop staircase -> blunt arrow into the posterior
  // strip; fixed-slot loupe (S.plotBox lens) on the thin condition column with its stacked count ratio.
  // ======================================================================================
  function bayesB(S, D, m, crop) {
    const has = (k) => D.parts.indexOf(k) !== -1;
    const sq = 640, sx = 160, sy = 250;
    const sickW = Math.max(18, sq * m.nSick / m.N), wellW = sq - sickW, sickX = sx + wellW;
    const tpH = sq * m.nTP / m.nSick, fpH = sq * m.nFP / Math.max(1, m.nWell);
    if (has('population')) {
      S.plotBox(96, 112, 840, 856, { seed: 41 });
      hatch(S, rectPts(sx, sy + fpH, wellW, sq - fpH), 'mute', 0.5);
      const pos = () => {
        wash(S, rectPts(sx, sy, wellW, fpH), 'c2', 43);
        wash(S, rectPts(sickX, sy, sickW, tpH), 'c1', 44);
        const fp = gridIn({ x: sx + 4, y: sy + 4, w: wellW - 8, h: fpH - 8 }, m.nFP, 9);
        fp.pts.forEach((q, i) => S.pip(q[0], q[1], fp.r, { c: 'c2', seed: 500 + i }));
        const tp = gridIn({ x: sickX + 1, y: sy + 4, w: sickW - 2, h: tpH - 8 }, m.nTP, 9);
        tp.pts.forEach((q, i) => S.pip(q[0], q[1], tp.r, { c: 'c1', seed: 700 + i }));
      };
      crop ? keep(S, pos) : pos();
      const fn = gridIn({ x: sickX + 1, y: sy + tpH + 3, w: sickW - 2, h: sq - tpH - 6 }, m.nFN, 9);
      fn.pts.forEach((q, i) => S.pip(q[0], q[1], fn.r, { c: 'c1', filled: false, seed: 900 + i }));
      keep(S, () => {
        S.rect(sx, sy, sq, sq, { pen: '4b', w: 'guide', c: 'ink' });
        S.line(sickX, sy, sickX, sy + sq, { c: 'c4', w: 'guide', wobble: 0 });
        const contour = [[sx, sy], [sx + sq, sy], [sx + sq, sy + tpH], [sickX, sy + tpH], [sickX, sy + fpH], [sx, sy + fpH]];
        S.poly(contour, { c: crop ? 'c3' : 'mute', fill: null, w: crop ? 'mark' : 'guide', sharp: true, wobble: 0, off: false, reg: true, pen: '4b', dash: crop ? null : [10, 8] });
        // prevalence: c4 tag over the condition column
        S.tag(sx + sq - 96, 192, `p = ${m.p.toFixed(2)}`, { math: true, c: 'c4', size: 40 });
        lbl(S, sx + wellW / 2, sy + sq + 44, D.negativeLabel, { c: 'c2' });
        if (sickW > 160) lbl(S, sickX + sickW / 2, sy + sq + 44, D.positiveLabel, { c: 'c1' });
        else lbl(S, sx + sq + 4, sy + sq + 44, D.positiveLabel, { c: 'c1', anchor: 'end' });
      });
    }
    if (has('loupe')) {
      const L = { x: 980, y: 460, w: 846, h: 508 };
      keep(S, () => {
        S.plotBox(L.x, L.y, L.w, L.h, { seed: 45 });
        if (has('population')) {
          M().rectSharp(S, sickX - 4, sy - 4, sickW + 8, sq + 8, { c: 'c4', fill: null, w: M().w(S, 'fine'), dash: [8, 6] });
          S.line(sickX + sickW + 4, sy + sq * 0.5, L.x + 2, L.y + 10, { c: 'c4', w: 'fine', dash: [8, 6], wobble: 0, a: 0.8 });
          S.line(sickX + sickW + 4, sy + sq + 4, L.x + 2, L.y + L.h - 10, { c: 'c4', w: 'fine', dash: [8, 6], wobble: 0, a: 0.8 });
        }
        const g = gridIn({ x: L.x + 40, y: L.y + 40, w: 380, h: L.h - 80 }, m.nSick, 22);
        g.pts.forEach((q, i) => S.pip(q[0], q[1], g.r, i < m.nTP ? { c: 'c1', seed: 1100 + i } : { c: 'c1', filled: false, seed: 1100 + i }));
        const rx = L.x + 640;
        chip(S, rx, L.y + 92, m.nSick, D.positiveLabel, 'c1');
        S.math(rx, L.y + 262, `\\dfrac{${m.nTP}}{${m.nSick}}`, { size: 64, c: 'ink' });
        lbl(S, rx, L.y + 396, `${D.tpLabel} ${m.nTP}`, { size: 38, c: 'c1' });
        lbl(S, rx, L.y + 448, `${D.fnLabel} ${m.nFN}`, { size: 38, c: 'mute' });
      });
    }
    if (has('posterior') || has('formula')) {
      keep(S, () => {
        S.plotBox(980, 112, 846, 300, { seed: 46 });
        lbl(S, 1030, 170, D.testLabel, { anchor: 'start', size: 40 });
        if (has('posterior')) {
          postBar(S, 1030, 245, 420, 70, m, crop);
          chip(S, 1104, 366, D.tpLabel, m.nTP, 'c1');
          chip(S, 1376, 366, D.fpLabel, m.nFP, 'c2');
        }
        if (has('formula')) S.math(1536, 268, ratioTex(m), { size: 60, c: 'ink' });
        if (has('posterior')) S.tag(1708, 268, pct(m), { c: 'c1', size: 52, live: crop ? 1 : undefined });
        if (has('population')) M().bluntArrow(S, [[sx + sq + 22, 280], [1016, 280]], { c: crop ? 'c3' : 'mute', w: 'mark' });
      });
    }
  }

  // ======================================================================================
  // BAYES C · PRIOR -> POSTERIOR STORY: prior condition column (left card) fans into directional ribbons;
  // the positive ribbons widen into the posterior pip tray (right card), the negative ribbons sink into a
  // hatched test-negative card. S.tag count chips at both ends; stacked ratio + result tag beside the tray.
  // ======================================================================================
  function ribbon(y0a, y0b, y1a, y1b, x0, x1) {
    const n = 28, s = (t) => t * t * (3 - 2 * t), top = [], bot = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t;
      top.push([x, y0a + (y1a - y0a) * s(t)]);
      bot.push([x, y0b + (y1b - y0b) * s(t)]);
    }
    return top.concat(bot.reverse());
  }
  function bayesC(S, D, m, crop) {
    const has = (k) => D.parts.indexOf(k) !== -1;
    const col = { x: 440, y: 232, w: 80, h: 676 };
    const gap = 12, unit = (col.h - gap) / m.N;
    const hTP = Math.max(8, m.nTP * unit), hFN = Math.max(4, m.nFN * unit), hFP = Math.max(8, m.nFP * unit);
    const hTN = col.h - gap - hTP - hFN - hFP;
    const yTP = col.y, yFN = yTP + hTP, yFP = yFN + hFN + gap, yTN = yFP + hFP;
    const Q = { x: 1150, y: 112, w: 676, h: 640 }, NEG = { x: 1150, y: 800, w: 676, h: 168 };
    const tray = { x: 1186, y: 208, w: 340, h: 392 };
    const g = gridIn(tray, m.nPos, 13);
    const dTP = [g.oy, g.oy + Math.max(10, (m.nTP / m.nPos) * g.rows * g.pitch)];
    const dFP = [dTP[1], g.oy + g.rows * g.pitch];
    const nNeg = m.nFN + m.nTN;
    const dFN = [834, 834 + Math.max(4, 104 * m.nFN / nNeg)], dTN = [dFN[1], 938];
    if (has('population')) {
      S.plotBox(96, 112, 504, 856, { seed: 51 });
      keep(S, () => lbl(S, 348, 168, `${m.N} ${D.unitLabel}`));
      // ribbons first (under the column and the cards' content)
      const x0 = col.x + col.w, x1 = Q.x;
      const neg = () => {
        S.crayon(ribbon(yFN, yFN + hFN, dFN[0], dFN[1], x0, x1), { c: 'mute', wash: true, seed: 53 });
        S.crayon(ribbon(yTN, yTN + hTN, dTN[0], dTN[1], x0, x1), { c: 'mute', wash: true, seed: 54 });
      };
      neg();
      const posR = () => {
        S.crayon(ribbon(yTP, yTP + hTP, dTP[0], dTP[1], x0, x1), { c: 'c1', wash: true, seed: 55 });
        S.crayon(ribbon(yFP, yFP + hFP, dFP[0], dFP[1], x0, x1), { c: 'c2', wash: true, seed: 56 });
      };
      crop ? keep(S, posR) : posR();
      // prior condition column: TP / FP crayon, FN / TN hatch (test-negative)
      keep(S, () => {
        S.crayon(rectPts(col.x, yTP, col.w, hTP), { c: 'c1', seed: 57 });
        S.crayon(rectPts(col.x, yFP, col.w, hFP), { c: 'c2', seed: 58 });
      });
      hatch(S, rectPts(col.x, yFN, col.w, hFN), 'c1', 0.7);
      hatch(S, rectPts(col.x, yTN, col.w, hTN), 'mute', 0.55);
      keep(S, () => {
        S.rect(col.x, col.y, col.w, hTP + hFN, { pen: '4b', w: 'guide', c: 'c1' });
        S.rect(col.x, yFP, col.w, hFP + hTN, { pen: '4b', w: 'guide', c: 'c2' });
        chip(S, 262, col.y + (hTP + hFN) / 2 + 6, m.nSick, D.positiveLabel, 'c1');
        chip(S, 262, yFP + (hFP + hTN) / 2, m.nWell, D.negativeLabel, 'c2');
      });
    }
    if (has('posterior')) {
      S.plotBox(Q.x, Q.y, Q.w, Q.h, { seed: 59 });
      keep(S, () => {
        lbl(S, tray.x + tray.w / 2, 160, `${m.nPos} ${D.testLabel}`);
        g.pts.forEach((q, i) => S.pip(q[0], q[1], g.r, { c: i < m.nTP ? 'c1' : 'c2', seed: 1300 + i }));
        postBar(S, tray.x, 640, tray.w, 56, m, crop);
        chip(S, 1680, 232, D.tpLabel, m.nTP, 'c1');
        chip(S, 1680, 318, D.fpLabel, m.nFP, 'c2');
        if (has('formula')) S.math(1680, 470, ratioTex(m), { size: 64, c: 'ink' });
        S.tag(1680, 620, pct(m), { c: 'c1', size: 56, live: crop ? 1 : undefined });
      });
    }
    if (has('population') || has('posterior')) {
      S.plotBox(NEG.x, NEG.y, NEG.w, NEG.h, { seed: 60 });
      const hx = 1186, hw = 220;
      const fw = Math.max(6, hw * m.nFN / nNeg);
      hatch(S, rectPts(hx, 834, fw, 104), 'c1', 0.7);
      hatch(S, rectPts(hx + fw + 4, 834, hw - fw - 4, 104), 'mute', 0.55);
      chip(S, 1500, 886, D.fnLabel, m.nFN, 'c1');
      chip(S, 1714, 886, D.tnLabel, m.nTN, 'mute');
    }
  }

  P.bayesScene = (key, D0, crop) => ({
    id: `w4c-bayes-${key}-${crop ? 'crop' : 'open'}`, dur: 1, seed: 61, static: true,
    draw(S) {
      frame(S);
      const D = Object.assign({}, BAYES_DEFAULTS, D0);
      const m = computeBayes(D);
      ({ A: bayesA, B: bayesB, C: bayesC })[key](S, D, m, crop);
    },
  });

  // ======================================================================================
  // ROC · params
  // ======================================================================================
  const ROC_DEFAULTS = {
    muNeg: 0, muPos: 1.5, sd: 0.85, tau: 0.9, trail: [0.2, 0.9, 1.5],
    posLabel: 'positive', negLabel: 'negative', scoreLabel: 'score',
    tprLabel: 'TPR', fprLabel: 'FPR', tpLabel: 'TP', fpLabel: 'FP', aucLabel: 'AUC',
    parts: ['dist', 'roc'],
  };
  function erf(x) {
    const s = x < 0 ? -1 : 1, ax = Math.abs(x), t = 1 / (1 + 0.3275911 * ax);
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax));
  }
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const pdf = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2);   // peak-normalised density (peak 1)
  function computeRoc(D) {
    const sd = Math.max(0.05, D.sd);
    const fpr = 1 - Phi((D.tau - D.muNeg) / sd), tpr = 1 - Phi((D.tau - D.muPos) / sd);
    const auc = Phi((D.muPos - D.muNeg) / sd / Math.SQRT2);
    return { muNeg: D.muNeg, muPos: D.muPos, sd, tau: D.tau, fpr, tpr, tnr: 1 - fpr, fnr: 1 - tpr, auc };
  }
  P.computeRoc = computeRoc;
  const f2 = (v) => v.toFixed(2);

  // density helpers on a plot frame { x0, x1, lo, hi }
  const xMap = (F) => (v) => F.x0 + ((v - F.lo) / (F.hi - F.lo)) * (F.x1 - F.x0);
  function densPts(F, mu, sd, base, H, a, b) {
    const px = xMap(F), n = 48, out = [[px(a), base]];
    for (let i = 0; i <= n; i++) { const v = a + (b - a) * i / n; out.push([px(v), base - pdf(v, mu, sd) * H]); }
    out.push([px(b), base]);
    return out;
  }
  function densCurve(F, mu, sd, base, H) {
    const px = xMap(F), out = [];
    for (let i = 0; i <= 80; i++) { const v = F.lo + (F.hi - F.lo) * i / 80; out.push([px(v), base - pdf(v, mu, sd) * H]); }
    return out;
  }
  // wax threshold blade: c4 crayon strip; returns x
  function blade(S, F, tau, y0, y1) {
    const bx = xMap(F)(tau);
    keep(S, () => S.crayon(rr(bx - 5, y0, 10, y1 - y0, 4), { c: 'c4', fa: 0.95, op: 0.6, mis: 0, seed: 71 }));
    return bx;
  }

  // ROC card content inside box b. o: { readouts: 'axis' | 'gauge' | 'none', trail }
  function rocCard(S, b, D, m, o) {
    S.plotBox(b.x, b.y, b.w, b.h, { seed: 73 });
    const gauge = o.readouts === 'gauge';
    const s = Math.min(b.w - (gauge ? 256 : 216), b.h - 396, 520);
    const x = b.x + (b.w - s) / 2 + (gauge ? 40 : o.readouts === 'none' ? 20 : 33);
    const y = b.y + (b.h - s) / 2 - (gauge ? 40 : o.readouts === 'none' ? 0 : 30);
    const pr = (v) => x + v * s, pyr = (v) => y + s - v * s;
    const tHi = m.muPos + 6 * m.sd, tLo = m.muNeg - 6 * m.sd, curve = [];
    for (let i = 0; i <= 80; i++) {
      const t = tHi - (tHi - tLo) * i / 80;
      curve.push([pr(1 - Phi((t - m.muNeg) / m.sd)), pyr(1 - Phi((t - m.muPos) / m.sd))]);
    }
    const opX = pr(m.fpr), opY = pyr(m.tpr);
    keep(S, () => {
      wash(S, curve.concat([[pr(1), pyr(0)]]), 'c1', 74);
      M().axisPro(S, {
        x, y, w: s, h: s, xr: [0, 1], yr: [0, 1], xt: gauge ? [] : [1], yt: [],
        xMinor: [0.25, 0.5, 0.75], yMinor: [0.25, 0.5, 0.75],
        xl: D.fprLabel, xlOffset: gauge ? 96 : 70, tickSize: 36, labelSize: 38,
      });
      lbl(S, pr(0) - (gauge ? 62 : 20), pyr(1) + 16, D.tprLabel, { size: 38, anchor: 'end' });
      S.line(pr(0), pyr(1), pr(1), pyr(1), { c: 'mute', w: 'hair', a: 0.55, wobble: 0 });
      S.line(pr(1), pyr(1), pr(1), pyr(0), { c: 'mute', w: 'hair', a: 0.55, wobble: 0 });
      S.line(pr(0), pyr(0), pr(1), pyr(1), { c: 'mute', w: 'fine', dash: [8, 7], a: 0.6, wobble: 0 });
      S.path(curve, { c: 'ink', w: 'mark', wobble: 0 });
      (o.trail ? D.trail : []).forEach((tv, i) => {
        if (Math.abs(tv - m.tau) < 0.04) return;
        S.pip(pr(1 - Phi((tv - m.muNeg) / m.sd)), pyr(1 - Phi((tv - m.muPos) / m.sd)), 9, { c: 'c4', filled: false, seed: 80 + i });
      });
      S.line(opX, opY, opX, pyr(0), { c: 'c2', w: 'guide', dash: [7, 6], wobble: 0 });
      S.line(opX, opY, pr(0), opY, { c: 'c1', w: 'guide', dash: [7, 6], wobble: 0 });
      S.tag(pr(0.68), pyr(0.28), `${D.aucLabel} ${f2(m.auc)}`, { c: o.aucC || 'c1', size: 40, preserveCase: true });
      if (o.readouts === 'axis') {
        S.label(pr(0) - 20, opY, f2(m.tpr), { size: 38, font: 'num', c: 'c1', anchor: 'end', preserveCase: true });
        S.label(opX, pyr(0) + 30, f2(m.fpr), { size: 38, font: 'num', c: 'c2', preserveCase: true });
      } else if (gauge) {
        // rate gauges laid along the axes: the projections land on the gauge fills
        S.bar(pr(0), pyr(0) + 18, s, 28, m.fpr, { c: 'c2', ticks: false, id: 'gx' });
        S.g({ x: pr(0) - 46, y: pyr(0), rot: -90 }, () => S.bar(0, 0, s, 28, m.tpr, { c: 'c1', ticks: false, id: 'gy' }));
        if (!o.chips) {
          S.label(pr(0) - 62, opY, f2(m.tpr), { size: 38, font: 'num', c: 'c1', anchor: 'end', preserveCase: true });
          S.label(opX, pyr(0) + 96, f2(m.fpr), { size: 38, font: 'num', c: 'c2', preserveCase: true });
        }
      }
    });
    if (gauge && o.chips) {
      // r2: the two tau-driven readouts become lit chips at the gauge ends
      S.tag(pr(0) - 100, opY, f2(m.tpr), { c: 'c1', size: 40, preserveCase: true, live: 1 });
      S.tag(Math.max(opX, pr(0) + 40), pyr(0) + 98, f2(m.fpr), { c: 'c2', size: 40, preserveCase: true, live: 1 });
    }
    S.pip(opX, opY, 15, { c: 'c3', live: 1, seed: 79 });
    return { opX, opY, x, y, s };
  }

  // A · TWIN TRACKS: each class on its own baseline (TP / FP crayon wash right of tau, FN / TN hatch left)
  function distA(S, b, D, m) {
    S.plotBox(b.x, b.y, b.w, b.h, { seed: 75 });
    const F = { x0: b.x + 70, x1: b.x + b.w - 50, lo: Math.min(m.muNeg - 2.6 * m.sd, -2), hi: Math.max(m.muPos + 2.6 * m.sd, 3.6) };
    const px = xMap(F), H = 0.29 * b.h * 0.92;
    const bP = b.y + 0.45 * b.h, bN = b.y + 0.835 * b.h;
    hatch(S, densPts(F, m.muPos, m.sd, bP, H, F.lo, m.tau), 'c1', 0.45);
    hatch(S, densPts(F, m.muNeg, m.sd, bN, H, F.lo, m.tau), 'mute', 0.5);
    keep(S, () => {
      wash(S, densPts(F, m.muPos, m.sd, bP, H, m.tau, F.hi), 'c1', 76);
      wash(S, densPts(F, m.muNeg, m.sd, bN, H, m.tau, F.hi), 'c2', 77);
      S.line(F.x0, bP, F.x1, bP, { c: 'ink', w: 'fine', a: 0.6, wobble: 0 });
      M().axisPro(S, { x: F.x0, y: bN - 200, w: F.x1 - F.x0, h: 200, xr: [F.lo, F.hi], yr: [0, 1], drawY: false, xt: [-2, 0, 2], xMinor: [-1, 1, 3], xl: D.scoreLabel, xlOffset: 72, tickSize: 36, labelSize: 38 });
      S.path(densCurve(F, m.muPos, m.sd, bP, H), { c: 'c1', w: 'mark', wobble: 0 });
      S.path(densCurve(F, m.muNeg, m.sd, bN, H), { c: 'c2', w: 'mark', wobble: 0 });
      lbl(S, F.x0 + 6, bP - H - 36, D.posLabel, { c: 'c1', anchor: 'start' });
      lbl(S, F.x0 + 6, bN - H - 36, D.negLabel, { c: 'c2', anchor: 'start' });
      lbl(S, px(m.tau) + 30, bP - H * 0.16, D.tpLabel, { size: 40, anchor: 'start' });
      const fw = String(D.fpLabel).length * 25;
      M().leader(S, [px(m.tau + 0.35 * m.sd), bN - H * 0.12], [Math.min(px(m.muNeg + 3.1 * m.sd), F.x1 - fw / 2 - 10), bN - H * 0.62], { label: D.fpLabel, c: 'ink', size: 40, knockout: false });
    });
    const bx = blade(S, F, m.tau, b.y + 100, bN + 12);
    return { bx, tagY: b.y + 66 };
  }
  // B · OVERLAID: both classes on one baseline, washes right of tau only (no hatch), names over the peaks
  function distB(S, b, D, m) {
    S.plotBox(b.x, b.y, b.w, b.h, { seed: 81 });
    const F = { x0: b.x + 70, x1: b.x + b.w - 50, lo: Math.min(m.muNeg - 2.6 * m.sd, -2), hi: Math.max(m.muPos + 2.6 * m.sd, 3.6) };
    const px = xMap(F), base = b.y + 0.758 * b.h, H = 0.584 * b.h * 0.9;
    keep(S, () => {
      wash(S, densPts(F, m.muNeg, m.sd, base, H, m.tau, F.hi), 'c2', 82);
      wash(S, densPts(F, m.muPos, m.sd, base, H, m.tau, F.hi), 'c1', 83);
      M().axisPro(S, { x: F.x0, y: base - 200, w: F.x1 - F.x0, h: 200, xr: [F.lo, F.hi], yr: [0, 1], drawY: false, xt: [-2, 0, 2], xMinor: [-1, 1, 3], xl: D.scoreLabel, xlOffset: 72, tickSize: 36, labelSize: 38 });
      S.path(densCurve(F, m.muNeg, m.sd, base, H), { c: 'c2', w: 'mark', wobble: 0 });
      S.path(densCurve(F, m.muPos, m.sd, base, H), { c: 'c1', w: 'mark', wobble: 0 });
      lbl(S, px(m.muNeg) - 20, base - H - 46, D.negLabel, { c: 'c2', anchor: 'end' });
      lbl(S, px(m.muPos) + 40, base - H - 46, D.posLabel, { c: 'c1', anchor: 'start' });
      const lw = Math.max(String(D.tpLabel).length, String(D.fpLabel).length) * 25;
      const lx = F.x1 - lw / 2 - 16;
      M().leader(S, [px(Math.max(m.tau, m.muPos) + 0.45 * m.sd), base - H * 0.4], [lx, base - H * 0.8], { label: D.tpLabel, c: 'ink', size: 40, knockout: false });
      M().leader(S, [px(m.tau + 0.25 * m.sd), base - H * 0.05], [lx, base - H * 0.62], { label: D.fpLabel, c: 'ink', size: 40, knockout: false });
    });
    const bx = blade(S, F, m.tau, b.y + 100, base + 12);
    return { bx, tagY: b.y + 66 };
  }
  // C · AREA = RATE CARDS: one card per class sharing the score axis; the accepted wash IS the rate (tag)
  function distC(S, b, D, m) {
    const ch = b.h * 0.477, cP = { x: b.x, y: b.y, w: b.w, h: ch }, cN = { x: b.x, y: b.y + b.h - ch, w: b.w, h: ch };
    S.plotBox(cP.x, cP.y, cP.w, cP.h, { seed: 85 });
    S.plotBox(cN.x, cN.y, cN.w, cN.h, { seed: 86 });
    const F = { x0: b.x + 60, x1: b.x + b.w - 300, lo: Math.min(m.muNeg - 2.6 * m.sd, -2), hi: Math.max(m.muPos + 2.6 * m.sd, 3.6) };
    const H = ch * 0.56, bP = cP.y + cP.h - 44, bN = cN.y + cN.h - 64;
    hatch(S, densPts(F, m.muPos, m.sd, bP, H, F.lo, m.tau), 'c1', 0.45);
    hatch(S, densPts(F, m.muNeg, m.sd, bN, H, F.lo, m.tau), 'mute', 0.5);
    const tx = F.x1 + 150;
    keep(S, () => {
      wash(S, densPts(F, m.muPos, m.sd, bP, H, m.tau, F.hi), 'c1', 87);
      wash(S, densPts(F, m.muNeg, m.sd, bN, H, m.tau, F.hi), 'c2', 88);
      S.line(F.x0, bP, F.x1, bP, { c: 'ink', w: 'fine', a: 0.6, wobble: 0 });
      M().axisPro(S, { x: F.x0, y: bN - 150, w: F.x1 - F.x0, h: 150, xr: [F.lo, F.hi], yr: [0, 1], drawY: false, xt: [-2, 0, 2], xMinor: [-1, 1, 3], tickSize: 34 });
      S.path(densCurve(F, m.muPos, m.sd, bP, H), { c: 'c1', w: 'mark', wobble: 0 });
      S.path(densCurve(F, m.muNeg, m.sd, bN, H), { c: 'c2', w: 'mark', wobble: 0 });
      lbl(S, tx, cP.y + cP.h * 0.5 - 74, D.posLabel, { c: 'c1' });
      lbl(S, tx, cN.y + cN.h * 0.42 - 74, D.negLabel, { c: 'c2' });
      S.tag(tx, cP.y + cP.h * 0.5, `${D.tprLabel} ${f2(m.tpr)}`, { c: 'c1', size: 44, preserveCase: true });
      S.tag(tx, cN.y + cN.h * 0.42, `${D.fprLabel} ${f2(m.fpr)}`, { c: 'c2', size: 44, preserveCase: true });
      lbl(S, tx, bN, D.scoreLabel, { size: 38, c: 'ink' });
    });
    const bx = blade(S, F, m.tau, cP.y + 92, bN + 12);
    return { bx, tagY: cP.y + 52 };
  }

  const ROC_LAYOUT = {
    A: { dist: { x: 96, y: 112, w: 1000, h: 856 }, roc: { x: 1150, y: 112, w: 676, h: 856 }, draw: distA, readouts: 'axis', trail: false },
    B: { dist: { x: 96, y: 112, w: 1000, h: 856 }, roc: { x: 1150, y: 112, w: 676, h: 856 }, draw: distB, readouts: 'gauge', trail: false },
    C: { dist: { x: 830, y: 112, w: 996, h: 856 }, roc: { x: 96, y: 112, w: 660, h: 856 }, draw: distC, readouts: 'none', trail: true },
  };
  const SOLO = { dist: { x: 96, y: 112, w: 1730, h: 856 }, roc: { x: 530, y: 112, w: 860, h: 856 } };

  P.rocScene = (key, D0) => ({
    id: `w4c-roc-${key}`, dur: 1, seed: 91, static: true,
    draw(S) {
      frame(S);
      const D = Object.assign({}, ROC_DEFAULTS, D0);
      const m = computeRoc(D);
      const Lk = ROC_LAYOUT[key];
      const both = D.parts.indexOf('dist') !== -1 && D.parts.indexOf('roc') !== -1;
      let bl = null, op = null;
      if (D.parts.indexOf('dist') !== -1) bl = Lk.draw(S, both ? Lk.dist : SOLO.dist, D, m);
      if (D.parts.indexOf('roc') !== -1) op = rocCard(S, both ? Lk.roc : SOLO.roc, D, m, Lk);
      if (bl) {
        const tb = S.tag(bl.bx, bl.tagY + (key === 'C' ? 0 : 20), `\\tau = ${f2(m.tau)}`, { math: true, c: 'c4', size: 44, live: 1 });
        if (op) {
          // causal tether: blade head -> live ROC operating point (c4 dashed, routed above the cards)
          const pts = key === 'C'
            ? [[tb.x - 6, bl.tagY], [op.opX, bl.tagY], [op.opX, op.opY - 26]]
            : [[bl.bx, tb.y - 6], [bl.bx, 132], [op.opX, 132], [op.opX, op.opY - 26]];
          keep(S, () => S.path(pts, { c: 'c4', w: 'guide', dash: [9, 7], wobble: 0, a: 0.85 }));
        }
      }
    },
  });

  // ======================================================================================
  // ROUND 2 · picks: rare -> C (recoloured, three intensity hierarchies) · ROC -> B (tag glow / colour / shading)
  // ======================================================================================
  const ribbonEdges = (y0a, y0b, y1a, y1b, x0, x1) => {
    const pts = ribbon(y0a, y0b, y1a, y1b, x0, x1), n = pts.length / 2;
    return [pts.slice(0, n), pts.slice(n)];
  };
  // v: 1 HERO TP · 2 CONDITION HUES · 3 BANDED TRAY
  function bayesC2(S, D, m, crop, v) {
    const col = { x: 436, y: 232, w: 96, h: 676 };
    const gap = 12, unit = (col.h - gap) / m.N;
    const hTP = Math.max(10, m.nTP * unit), hFN = Math.max(5, m.nFN * unit), hFP = Math.max(10, m.nFP * unit);
    const hTN = col.h - gap - hTP - hFN - hFP;
    const yTP = col.y, yFN = yTP + hTP, yFP = yFN + hFN + gap, yTN = yFP + hFP;
    const Q = { x: 1150, y: 112, w: 676, h: 640 }, NEG = { x: 1150, y: 800, w: 676, h: 168 };
    const tray = { x: 1186, y: 208, w: 340, h: 392 };
    const g = gridIn(tray, m.nPos, 13);
    const tpRows = Math.ceil(m.nTP / g.cols);
    const yCut = g.oy + (m.nTP / m.nPos) * g.rows * g.pitch;
    const dTP = [g.oy, Math.max(g.oy + 12, yCut)], dFP = [dTP[1], g.oy + g.rows * g.pitch];
    const nNeg = m.nFN + m.nTN;
    const dFN = [834, 834 + Math.max(5, 104 * m.nFN / nNeg)], dTN = [dFN[1], 938];
    const x0 = col.x + col.w, x1 = Q.x;
    const strong = { fa: 0.55, op: 0.5, mis: 1.5 };
    const medium = { fa: 0.34, op: 0.34, mis: 1.5 };
    const edge = (pts, c, a, dash) => S.path(pts, { c, w: 'guide', a: a != null ? a : 0.85, wobble: 0, dash });
    const ribFill = (pts, c, k, seed) => (k === 'wash' ? S.crayon(pts, { c, wash: true, seed }) : S.crayon(pts, Object.assign({ c, seed }, k)));
    S.plotBox(96, 112, 504, 856, { seed: 51 });
    S.plotBox(Q.x, Q.y, Q.w, Q.h, { seed: 59 });
    S.plotBox(NEG.x, NEG.y, NEG.w, NEG.h, { seed: 60 });
    keep(S, () => lbl(S, 348, 168, `${m.N} ${D.unitLabel}`));
    // ---- negative ribbons (recede) ----
    const rFN = ribbon(yFN, yFN + hFN, dFN[0], dFN[1], x0, x1), eFN = ribbonEdges(yFN, yFN + hFN, dFN[0], dFN[1], x0, x1);
    const rTN = ribbon(yTN, yTN + hTN, dTN[0], dTN[1], x0, x1), eTN = ribbonEdges(yTN, yTN + hTN, dTN[0], dTN[1], x0, x1);
    // FN carries 2..30 cases: one fine centreline, never a bold double edge
    const fnLine = (a, dash) => S.path(eFN[0].map((q, i) => [q[0], (q[1] + eFN[1][i][1]) / 2]), { c: 'c1', w: 'fine', a, dash, wobble: 0 });
    if (v === 1) {            // TN = faint mute hatch + mute edges, FN = c1 hatch + c1 edges
      hatch(S, rTN, 'mute', 0.24);
      eTN.forEach((e) => edge(e, 'mute', 0.9));
      hatch(S, rFN, 'c1', 0.5);
      fnLine(0.6);
    } else if (v === 2) {     // condition hue, test-negative = hatch in that hue
      hatch(S, rTN, 'c2', 0.3);
      eTN.forEach((e) => edge(e, 'c2', 0.75));
      hatch(S, rFN, 'c1', 0.5);
      fnLine(0.6);
    } else {                  // paper ribbons: dashed edges only
      eTN.forEach((e) => edge(e, 'mute', 0.85, [10, 8]));
      fnLine(0.7, [10, 8]);
    }
    // ---- positive ribbons (carry the answer) ----
    const posR = () => {
      const rTP = ribbon(yTP, yTP + hTP, dTP[0], dTP[1], x0, x1), eTP = ribbonEdges(yTP, yTP + hTP, dTP[0], dTP[1], x0, x1);
      const rFP = ribbon(yFP, yFP + hFP, dFP[0], dFP[1], x0, x1), eFP = ribbonEdges(yFP, yFP + hFP, dFP[0], dFP[1], x0, x1);
      if (v === 1) { ribFill(rFP, 'c2', 'wash', 56); ribFill(rTP, 'c1', strong, 55); eTP.forEach((e) => edge(e, 'c1', 0.9)); }
      else if (v === 2) { ribFill(rFP, 'c2', 'wash', 56); ribFill(rTP, 'c1', 'wash', 55); }
      else { ribFill(rFP, 'c2', medium, 56); ribFill(rTP, 'c1', medium, 55); eFP.forEach((e) => edge(e, 'c2', 0.7)); eTP.forEach((e) => edge(e, 'c1', 0.9)); }
    };
    crop ? keep(S, posR) : posR();
    // ---- prior column: condition blocks, test-negative parts hatched ----
    keep(S, () => {
      S.crayon(rectPts(col.x, yTP, col.w, hTP), Object.assign({ c: 'c1', seed: 57 }, strong));
      S.crayon(rectPts(col.x, yFP, col.w, hFP), Object.assign({ c: 'c2', seed: 58 }, v === 1 ? medium : strong));
    });
    hatch(S, rectPts(col.x, yFN, col.w, hFN), 'c1', 0.7);
    hatch(S, rectPts(col.x, yTN, col.w, hTN), v === 2 ? 'c2' : 'mute', v === 2 ? 0.4 : 0.5);
    keep(S, () => {
      S.rect(col.x, col.y, col.w, hTP + hFN, { pen: '4b', w: 'guide', c: 'c1' });
      S.rect(col.x, yFP, col.w, hFP + hTN, { pen: '4b', w: 'guide', c: 'c2' });
      chip(S, 262, col.y + (hTP + hFN) / 2 + 6, m.nSick, D.positiveLabel, 'c1');
      chip(S, 262, yFP + (hFP + hTN) / 2, m.nWell, D.negativeLabel, 'c2');
    });
    // ---- posterior tray ----
    keep(S, () => {
      lbl(S, tray.x + tray.w / 2, 160, `${m.nPos} ${D.testLabel}`);
      if (v === 3) {
        // the ribbons continue as wash bands behind their pips (dimmed wash: dark-rimmed pips stay on top)
        // exact row-major staircases: a band never sits under a pip of the other class
        const p = g.pitch, X0 = g.ox, X1 = g.ox + g.cols * p, Y0 = g.oy;
        const full = Math.floor(m.nTP / g.cols), r = m.nTP % g.cols, yF = Y0 + full * p;
        const lastN = m.nPos - (g.rows - 1) * g.cols, yL = Y0 + (g.rows - 1) * p, yE = Y0 + g.rows * p;
        const tpBand = r ? [[X0, Y0], [X1, Y0], [X1, yF], [X0 + r * p, yF], [X0 + r * p, yF + p], [X0, yF + p]] : rectPts(X0, Y0, X1 - X0, yF - Y0);
        const fpBand = [r ? [X0 + r * p, yF] : [X0, yF], [X1, yF], [X1, yL], [X0 + lastN * p, yL], [X0 + lastN * p, yE], [X0, yE]].concat(r ? [[X0, yF + p], [X0 + r * p, yF + p]] : []);
        if (tpRows > 0) wash(S, tpBand, 'c1', 61);
        wash(S, fpBand, 'c2', 62);
      }
      g.pts.forEach((q, i) => S.pip(q[0], q[1], g.r, { c: i < m.nTP ? 'c1' : 'c2', seed: 1300 + i }));
      postBar(S, tray.x, 640, tray.w, 56, m, crop);
      chip(S, 1680, 232, D.tpLabel, m.nTP, 'c1');
      chip(S, 1680, 318, D.fpLabel, m.nFP, 'c2');
      S.math(1680, 470, ratioTex(m), { size: 64, c: 'ink' });
      S.tag(1680, 620, pct(m), { c: crop ? 'c3' : 'c1', size: 56, live: crop ? 1 : undefined });
    });
    // ---- test-negative card ----
    const hx = 1186, hw = 220, fw = Math.max(8, hw * m.nFN / nNeg);
    hatch(S, rectPts(hx, 834, fw, 104), 'c1', 0.75);
    hatch(S, rectPts(hx + fw + 4, 834, hw - fw - 4, 104), v === 2 ? 'c2' : 'mute', v === 2 ? 0.45 : 0.6);
    S.rect(hx, 834, hw, 104, { pen: '4b', w: 'fine', c: 'mute' });
    chip(S, 1500, 886, D.fnLabel, m.nFN, 'c1');
    chip(S, 1714, 886, D.tnLabel, m.nTN, v === 2 ? 'c2' : 'mute');
  }
  P.bayesC2Scene = (v, D0, crop) => ({
    id: `w4c-r2-bayesC${v}-${crop ? 'crop' : 'open'}`, dur: 1, seed: 61, static: true,
    draw(S) {
      frame(S);
      const D = Object.assign({}, BAYES_DEFAULTS, D0);
      bayesC2(S, D, computeBayes(D), crop, v);
    },
  });

  // ROC B r2. v: 1 FOCUS TAG · 2 FOCUS TAG + REJECT SHADE · 3 LIT READOUTS
  function distB2(S, b, D, m, v) {
    S.plotBox(b.x, b.y, b.w, b.h, { seed: 81 });
    const F = { x0: b.x + 70, x1: b.x + b.w - 50, lo: Math.min(m.muNeg - 2.6 * m.sd, -2), hi: Math.max(m.muPos + 2.6 * m.sd, 3.6) };
    const px = xMap(F), base = b.y + 0.758 * b.h, H = 0.584 * b.h * 0.9;
    if (v === 2) {
      // rejected side: FN (positive class) and TN (negative class) as faint hatch, test-negative only
      hatch(S, densPts(F, m.muPos, m.sd, base, H, F.lo, m.tau), 'c1', 0.32);
      hatch(S, densPts(F, m.muNeg, m.sd, base, H, F.lo, m.tau), 'mute', 0.38);
    }
    keep(S, () => {
      // accepted side: TP = dimmed wash; FP = denser crayon laid on top so the error sliver reads in both palettes
      wash(S, densPts(F, m.muPos, m.sd, base, H, m.tau, F.hi), 'c1', 83);
      S.crayon(densPts(F, m.muNeg, m.sd, base, H, m.tau, F.hi), { c: 'c2', fa: 0.5, op: 0.45, mis: 1.5, seed: 82 });
      M().axisPro(S, { x: F.x0, y: base - 200, w: F.x1 - F.x0, h: 200, xr: [F.lo, F.hi], yr: [0, 1], drawY: false, xt: [-2, 0, 2], xMinor: [-1, 1, 3], xl: D.scoreLabel, xlOffset: 72, tickSize: 36, labelSize: 38 });
      S.path(densCurve(F, m.muNeg, m.sd, base, H), { c: 'c2', w: 'mark', wobble: 0 });
      S.path(densCurve(F, m.muPos, m.sd, base, H), { c: 'c1', w: 'mark', wobble: 0 });
      lbl(S, px(m.muNeg) - 20, base - H - 46, D.negLabel, { c: 'c2', anchor: 'end' });
      lbl(S, px(m.muPos) + 40, base - H - 46, D.posLabel, { c: 'c1', anchor: 'start' });
      const lw = Math.max(String(D.tpLabel).length, String(D.fpLabel).length) * 25;
      const lx = F.x1 - lw / 2 - 16;
      M().leader(S, [px(Math.max(m.tau, m.muPos) + 0.45 * m.sd), base - H * 0.4], [lx, base - H * 0.8], { label: D.tpLabel, c: 'ink', size: 40, knockout: false });
      M().leader(S, [px(m.tau + 0.25 * m.sd), base - H * 0.05], [lx, base - H * 0.62], { label: D.fpLabel, c: 'ink', size: 40, knockout: false });
    });
    const bx = blade(S, F, m.tau, b.y + 100, base + 12);
    return { bx, tagY: b.y + 66 };
  }
  P.rocB2Scene = (v, D0) => ({
    id: `w4c-r2-rocB${v}`, dur: 1, seed: 91, static: true,
    draw(S) {
      frame(S);
      const D = Object.assign({}, ROC_DEFAULTS, D0);
      const m = computeRoc(D);
      const Lk = ROC_LAYOUT.B;
      const hasD = D.parts.indexOf('dist') !== -1, hasR = D.parts.indexOf('roc') !== -1, both = hasD && hasR;
      const bl = hasD ? distB2(S, both ? Lk.dist : SOLO.dist, D, m, v) : null;
      const op = hasR ? rocCard(S, both ? Lk.roc : SOLO.roc, D, m, { readouts: 'gauge', aucC: 'c4', chips: v === 3 }) : null;
      if (bl) {
        // tau tag in the focus hue c3 (same hue as the lit ROC pip) -> one visual link, crisp ink text
        const tb = S.tag(bl.bx, bl.tagY + 20, `\\tau = ${f2(m.tau)}`, { math: true, c: 'c3', size: 46, live: 1 });
        if (op) keep(S, () => S.path([[bl.bx, tb.y - 6], [bl.bx, 132], [op.opX, 132], [op.opX, op.opY - 26]], { c: 'c3', w: 'guide', dash: [9, 7], wobble: 0, a: 0.8 }));
      }
    },
  });
  P.ROC = { DEFAULTS: ROC_DEFAULTS, ALT: { posLabel: 'fraud', negLabel: 'legit', scoreLabel: 'risk score', tpLabel: 'catch', fpLabel: 'alarm', aucLabel: 'AUC' } };
})(typeof window !== 'undefined' ? window : globalThis);
