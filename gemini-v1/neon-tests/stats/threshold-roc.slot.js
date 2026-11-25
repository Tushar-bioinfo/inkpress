// Threshold -> ROC (V3). Top: two score bells (WELL c2, SICK c1); everything right of the c4 threshold
// bar is called positive, shown as flat solid tail tints. Bottom: the ROC square; the live cursor is a
// c3 point with a c4 ring (same c4 as the bar and the dial), so no cross-pane tether is needed.
// Flat solid tints only (zero tone/dots/hatch/shade); no drop guides.
// Ink.micro is used when loaded (fig.html) and replaced by plain S pens when it is not (page bundle).
(function (global) {
  'use strict';
  const Ink = global.Ink;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // Complementary error function (Abramowitz & Stegun 7.1.26)
  function erfc(x) {
    const z = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * z);
    const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
    return x >= 0 ? y : 2 - y;
  }

  function normTail(cut, mu, sd) {
    return 0.5 * erfc((cut - mu) / (sd * Math.SQRT2));
  }

  function normPdf(x, mu, sd) {
    const z = (x - mu) / sd;
    return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
  }

  function kit(S, box) {
    const MI = Ink.micro || null;
    const has = (k) => Boolean(MI && typeof MI[k] === 'function');
    return {
      scoped(fn) {
        // engine reset() keeps S._microOcc between frames: give this slot a fresh map per draw.
        if (!has('beginFrame')) return fn();
        const saved = S._microOcc;
        MI.beginFrame(S, { within: { x: box.x, y: box.y, w: box.w, h: box.h } });
        try { return fn(); } finally { S._microOcc = saved; }
      },
      axis(cfg) {
        if (has('axisPro')) return MI.axisPro(S, cfg);
        const { x, y, w, h, xr, yr } = cfg;
        const px = (v) => x + ((v - xr[0]) / (xr[1] - xr[0])) * w;
        const py = (v) => y + h - ((v - yr[0]) / (yr[1] - yr[0])) * h;
        S.g({ reg: true, a: cfg.a }, () => {
          S.line(x, y + h, x + w, y + h, { c: cfg.c || 'ink', w: 3, wobble: 0 });
          S.line(x, y + h, x, y, { c: cfg.c || 'ink', w: 3, wobble: 0 });
          if (cfg.xl) S.label(x + w + (cfg.xlEndGap != null ? cfg.xlEndGap : 22), y + h, cfg.xl, { size: cfg.tickSize, c: cfg.c || 'ink', font: 'label', anchor: 'start', preserveCase: true });
          if (cfg.yl) S.label(x, y - (cfg.ylDy || 28), cfg.yl, { size: cfg.tickSize, c: cfg.c || 'ink', font: 'label', preserveCase: true });
        });
        return { px, py };
      },
      point(x, y, o) {
        if (has('dataPoint')) return MI.dataPoint(S, x, y, o);
        S.g({ reg: true }, () => {
          S.dot(x, y, o.r, { c: 'ink', fc: o.c, fill: 'solid', w: 2, a: o.a });
          if (o.selected) S.circle(x, y, o.r + 7, { c: o.selectC || 'c3', w: 3, fill: null, a: o.a, wobble: 0, overshoot: 0 });
        });
        return null;
      },
      label(text, x, y, o) {
        if (has('label')) return MI.label(S, text, [x, y], o);
        return S.label(x, y, text, { size: o.size, c: o.c, a: o.a, anchor: o.anchor || 'middle', font: o.font, preserveCase: true });
      },
      reserveBox(b) { if (has('reserveBox')) MI.reserveBox(S, b); },
    };
  }

  Ink.slot('threshold-roc', {
    params: {
      tau: { min: -1.0, max: 3.0, default: 0.0, dec: 2 },
    },
    schema: {
      type: 'object',
      req: {
        muNeg: { type: 'number', min: -3, max: 3 },
        muPos: { type: 'number', min: -2, max: 5 },
        sd: { type: 'number', min: 0.3, max: 2.5 },
      },
    },
    compute(data, params) {
      const { muNeg, muPos, sd } = data;
      const tau = params.tau;
      const fpr = normTail(tau, muNeg, sd);
      const tpr = normTail(tau, muPos, sd);
      // Analytic AUC for equal-variance Gaussians: Phi((muPos - muNeg) / (sd * sqrt(2)))
      const dPrime = (muPos - muNeg) / sd;
      const auc = 1 - normTail(dPrime / Math.SQRT2, 0, 1);

      const xLo = muNeg - 2.9 * sd;
      const xHi = muPos + 2.9 * sd;

      // Precompute ROC curve points from strict (high tau -> 0,0) to loose (low tau -> 1,1)
      const rocPts = [];
      const steps = 64;
      const tLo = xLo - sd;
      const tHi = xHi + sd;
      for (let i = 0; i <= steps; i++) {
        const tv = tHi - ((tHi - tLo) * i) / steps;
        rocPts.push([normTail(tv, muNeg, sd), normTail(tv, muPos, sd), tv]);
      }

      return {
        nums: {
          tpr: { value: tpr * 100, dec: 1, unit: '%', shown: true },
          fpr: { value: fpr * 100, dec: 1, unit: '%', shown: true },
          auc: { value: auc, dec: 2, unit: '', shown: true },
        },
        readout: 'tpr',
        readoutLabel: '\\mathrm{TPR}',
        steps: [],
        broken: false,
        items: ['bells', 'cut', 'tether', 'roc'],
        geom: { muNeg, muPos, sd, tau, fpr, tpr, auc, xLo, xHi, rocPts },
      };
    },
    draw(S, box, fig, state) {
      const g = state.computed.geom;
      const rev = state.reveal != null ? state.reveal : 1;
      const F = Math.max(34, (fig && fig.ctx && fig.ctx.minFont) || 34);
      const compact = box.w < 640;
      const lblF = Math.max(F, compact ? 36 : 40);
      const numF = Math.max(F, compact ? 36 : 42);
      const K = kit(S, box);

      const swap = Boolean((fig && fig.ctx && fig.ctx.swap) || state.role === 'b');
      const posC = swap ? 'c2' : 'c1';
      const negC = swap ? 'c1' : 'c2';
      const ansC = state.role === 'b' ? 'c2' : 'c3';

      const pBase = clamp01(rev * 2.8);
      const pTails = clamp01((rev - 0.15) * 2.5);
      const pRoc = clamp01((rev - 0.3) * 2.4);
      const pNums = clamp01((rev - 0.5) * 2.5);

      // ---- Top pane: the two score bells ----
      const nameY = box.y + lblF * 0.6;
      const distTop = nameY + lblF * 0.6 + 18;
      const distH = Math.round(box.h * (compact ? 0.26 : 0.3));
      const distBot = distTop + distH;
      const distX = box.x + 24;
      const distW = box.w - 48;
      const pxD = (v) => distX + ((v - g.xLo) / (g.xHi - g.xLo)) * distW;
      const peakPdf = normPdf(0, 0, g.sd);
      const pyD = (pdf) => distBot - (pdf / peakPdf) * distH;
      const bell = (mu, x0, x1, n) => {
        const pts = [];
        for (let i = 0; i <= n; i++) {
          const xv = x0 + ((x1 - x0) * i) / n;
          pts.push([pxD(xv), pyD(normPdf(xv, mu, g.sd))]);
        }
        return pts;
      };
      const tauC = Math.max(g.xLo, Math.min(g.xHi, g.tau));
      const xTau = pxD(tauC);

      // ---- Bottom pane: ROC square, values to its right ----
      const rocX = box.x + 52;
      const rocY = distBot + 48 + lblF;
      const valW = 9 * numF * 0.56;
      const R = Math.max(150, Math.min(box.y + box.h - rocY - 24, box.w - (rocX - box.x) - valW - 44));
      const valX = rocX + R + 36;

      K.scoped(() => {
        // Flat tails right of the threshold (called positive): SICK caught = TPR, WELL caught = FPR.
        if (pTails > 0.01 && tauC < g.xHi - 1e-4) {
          S.g({ reg: true }, () => {
            S.poly([...bell(g.muPos, tauC, g.xHi, 40), [pxD(g.xHi), distBot], [xTau, distBot]], {
              c: posC, fc: posC, fill: 'solid', fillAlpha: 0.3, w: 0, wobble: 0, a: pTails,
            });
            S.poly([...bell(g.muNeg, tauC, g.xHi, 40), [pxD(g.xHi), distBot], [xTau, distBot]], {
              c: negC, fc: negC, fill: 'solid', fillAlpha: 0.3, w: 0, wobble: 0, a: pTails,
            });
          });
        }
        S.g({ reg: true }, () => {
          S.line(distX, distBot, distX + distW, distBot, { c: 'ink', w: 3, wobble: 0, draw: pBase });
          S.path(bell(g.muNeg, g.xLo, g.xHi, 56), { c: negC, w: 5, wobble: 0, draw: pBase });
          S.path(bell(g.muPos, g.xLo, g.xHi, 56), { c: posC, w: 5, wobble: 0, draw: pBase });
          // threshold bar = the dial (c4)
          S.line(xTau, distBot + 8, xTau, distTop - 4, { c: 'c4', w: 4, wobble: 0, draw: pBase });
          if (pBase > 0.5) S.dot(xTau, distTop - 4, compact ? 7 : 8, { c: 'c4', fc: 'c4', fill: 'solid', a: pBase });
        });
        K.reserveBox({ x: distX, y: distTop - 14, w: distW, h: distH + 22 });
        K.label('WELL', pxD(g.muNeg), nameY, { size: lblF, c: negC, font: 'label', prefer: 'top', a: pBase });
        K.label('SICK', pxD(g.muPos), nameY, { size: lblF, c: posC, font: 'label', prefer: 'top', a: pBase });

        // ROC square: AUC flat tint, chance diagonal, full curve, active part up to the cursor.
        const ax = K.axis({
          x: rocX, y: rocY, w: R, h: R, xr: [0, 1], yr: [0, 1], xt: [], yt: [],
          tickSize: lblF, c: 'ink', a: pRoc, xl: 'FPR', xlAtEnd: true, xlEndGap: 18, yl: 'TPR', ylDy: lblF * 0.62 + 6,
        });
        const pxR = ax.px, pyR = ax.py;
        const roc = g.rocPts.map((pt) => [pxR(pt[0]), pyR(pt[1])]);
        S.g({ reg: true }, () => {
          if (pRoc > 0.01) {
            S.poly([...roc, [pxR(1), pyR(0)], [pxR(0), pyR(0)]], { c: posC, fc: posC, fill: 'solid', fillAlpha: 0.07, w: 0, wobble: 0, a: pRoc });
          }
          S.line(pxR(0), pyR(1), pxR(1), pyR(1), { c: 'mute', w: 1.5, wobble: 0, a: 0.6 * pRoc });
          S.line(pxR(1), pyR(0), pxR(1), pyR(1), { c: 'mute', w: 1.5, wobble: 0, a: 0.6 * pRoc });
          S.line(pxR(0), pyR(0), pxR(1), pyR(1), { c: 'mute', w: 2, dash: '8 7', wobble: 0, a: pRoc });
          S.path(roc, { c: 'ink', w: 3, wobble: 0, draw: pRoc });
          const active = g.rocPts.filter((pt) => pt[2] >= g.tau).map((pt) => [pxR(pt[0]), pyR(pt[1])]);
          active.push([pxR(g.fpr), pyR(g.tpr)]);
          if (active.length >= 2 && pTails > 0.01) S.path(active, { c: ansC, w: 5, wobble: 0, a: Math.min(pTails, pRoc) });
        });
        if (pRoc > 0.01) K.point(pxR(g.fpr), pyR(g.tpr), { r: 9, c: ansC, selected: true, selectC: 'c4', a: pRoc });

        // Values to the right of the ROC square, on plain paper.
        if (pNums > 0.01) {
          S.withNums(state.computed, () => {
            S.val('fpr', valX, rocY + R * 0.22, { size: numF, c: negC, anchor: 'start', pre: 'FPR ', a: pNums });
            S.val('auc', valX, rocY + R * 0.22 + numF * 1.5, { size: numF, c: posC, anchor: 'start', pre: 'AUC ', a: pNums });
          });
        }
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
