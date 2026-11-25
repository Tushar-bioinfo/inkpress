// Bayes unit square (V3): one person = one unit of area. Columns split by prevalence p (the c4 wall is
// the dial), rows split by the test. Flat solid tints only: TP strong c1, FP medium c2, FN faint c1,
// TN plain paper (no hatch, no halftone anywhere). The ratio bar below re-stacks only the positive
// tests as two flat solid segments; their numbers sit 28 px under the bar on plain paper.
// Ink.micro is used when loaded (fig.html) and replaced by plain S pens when it is not (page bundle).
(function (global) {
  'use strict';
  const Ink = global.Ink;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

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
      label(text, x, y, o) {
        if (has('label')) return MI.label(S, text, [x, y], o);
        return S.label(x, y, text, { size: o.size, c: o.c, a: o.a, anchor: o.anchor || 'middle', font: o.font, preserveCase: true });
      },
      reserveBox(b) { if (has('reserveBox')) MI.reserveBox(S, b); },
    };
  }

  Ink.slot('bayes-square', {
    params: {
      p: { min: 0.01, max: 0.50, default: 0.02, dec: 2 },
    },
    schema: {
      type: 'object',
      req: {
        sens: { type: 'number', min: 0.5, max: 0.99 },
        spec: { type: 'number', min: 0.5, max: 0.99 },
      },
    },
    compute(data, params) {
      const p = params.p;
      const sens = data.sens;
      const spec = data.spec;
      const fpr = 1 - spec;
      const tp = p * sens;
      const fn = p * (1 - sens);
      const fp = (1 - p) * fpr;
      const tn = (1 - p) * spec;
      const posTotal = tp + fp;
      const ppv = posTotal > 0 ? tp / posTotal : 0;

      return {
        nums: {
          ppv: { value: ppv * 100, dec: 1, unit: '%', shown: true },
          tp: { value: tp * 100, dec: 1, unit: '%', shown: true },
          fp: { value: fp * 100, dec: 1, unit: '%', shown: true },
        },
        readout: 'ppv',
        readoutLabel: '\\mathrm{PPV}',
        steps: [],
        broken: false,
        items: ['square', 'split', 'evidence', 'posterior'],
        geom: { p, sens, spec, fpr, tp, fn, fp, tn, ppv },
      };
    },
    draw(S, box, fig, state) {
      const g = state.computed.geom;
      const rev = state.reveal != null ? state.reveal : 1;
      const F = Math.max(34, (fig && fig.ctx && fig.ctx.minFont) || 34);
      const compact = box.w < 640;
      const lblF = Math.max(F, compact ? 36 : 40);
      const numF = Math.max(F, compact ? 36 : 42);
      const symF = Math.max(F, compact ? 40 : 46);
      const K = kit(S, box);

      const swap = Boolean((fig && fig.ctx && fig.ctx.swap) || state.role === 'b');
      const posC = swap ? 'c2' : 'c1';
      const negC = swap ? 'c1' : 'c2';
      const ansC = state.role === 'b' ? 'c2' : 'c3';

      const pBox = clamp01(rev * 3);
      const pFill = clamp01((rev - 0.15) * 2.5);
      const pPost = clamp01((rev - 0.45) * 2.2);

      // Layout: labels above, +/- tags on the right, ratio bar + numbers (28 px gap) below.
      const barGap = 24;
      const barH = compact ? 30 : 38;
      const numGap = 28;
      const topPad = lblF + 34;
      const botPad = barGap + barH + numGap + numF + 10;
      const rightPad = symF + 40;
      const leftPad = 24;
      const sq = Math.max(180, Math.min(box.w - leftPad - rightPad, box.h - topPad - botPad));
      const sx = box.x + leftPad + Math.max(0, (box.w - leftPad - rightPad - sq) / 2);
      const sy = box.y + topPad + Math.max(0, (box.h - topPad - botPad - sq) / 2);

      // Exact proportional regions.
      const wD = sq * g.p;
      const wH = sq - wD;
      const xCut = sx + wD;
      const hTP = sq * g.sens;
      const hFN = sq - hTP;
      const hFP = sq * g.fpr;

      const flat = (x, y, w, h, c, fa, edge) => {
        if (w <= 0.5 || h <= 0.5) return;
        S.rect(x, y, w, h, { c, fc: c, fill: 'solid', fillAlpha: fa, w: edge ? 2.5 : 0, wobble: 0, a: pFill });
      };

      K.scoped(() => {
        S.g({ reg: true }, () => {
          // 1. Flat tints. TN stays plain paper: nothing is drawn there.
          if (pFill > 0.01) {
            flat(sx, sy + hTP, wD, hFN, posC, 0.12, false);   // FN: sick, test negative (faint)
            flat(xCut, sy, wH, hFP, negC, 0.30, true);        // FP: well, test positive (medium)
            flat(sx, sy, wD, hTP, posC, 0.58, true);          // TP: sick, test positive (strong)
          }
          // 2. Registered test splits inside each column.
          if (pFill > 0.01) {
            if (wD > 2) S.line(sx, sy + hTP, xCut, sy + hTP, { c: 'ink', w: 3, wobble: 0, draw: pFill });
            if (wH > 2) S.line(xCut, sy + hFP, sx + sq, sy + hFP, { c: 'ink', w: 3, wobble: 0, draw: pFill });
          }
          // 3. Unit square frame (crisp, registered).
          S.rect(sx, sy, sq, sq, { c: 'ink', w: 4, fill: null, wobble: 0, draw: pBox });
          // 4. Prevalence wall = the dial (c4) with a handle dot on the top edge.
          S.line(xCut, sy - 6, xCut, sy + sq + 6, { c: 'c4', w: 3, wobble: 0, draw: pBox }); // thin: a 2% sick column stays visible
          if (pBox > 0.5) S.dot(xCut, sy - 6, compact ? 7 : 8, { c: 'c4', fc: 'c4', fill: 'solid', a: pBox });
        });
        K.reserveBox({ x: sx - 6, y: sy - 18, w: sq + 12, h: sq + 30 });

        // 5. Column names above the square, on plain paper.
        const topY = sy - lblF * 0.72 - 10;
        K.label('SICK', sx, topY, { size: lblF, c: posC, font: 'label', anchor: 'start', fixed: true, a: pBox });
        K.label('WELL', sx + sq, topY, { size: lblF, c: negC, font: 'label', anchor: 'end', fixed: true, a: pBox });

        // 6. Test tags to the right of each row (plain paper, ink / mute).
        const tagX = sx + sq + 20;
        const midFP = sy + Math.max(symF * 0.5, hFP * 0.5);
        const midTN = sy + hFP + Math.max(symF * 0.7, (sq - hFP) * 0.5);
        S.math(tagX, midFP, '+', { size: symF, c: 'ink', anchor: 'start', a: pFill });
        S.math(tagX, midTN, '-', { size: symF, c: 'mute', anchor: 'start', a: pFill });

        // 7. Ratio bar: only the positive tests, re-stacked as flat solid segments.
        const barY = sy + sq + barGap;
        if (pPost > 0.01) {
          const wPPV = sq * g.ppv;
          const wFP = sq - wPPV;
          S.g({ reg: true }, () => {
            if (wPPV > 0.5) S.rect(sx, barY, wPPV, barH, { c: posC, fc: posC, fill: 'solid', fillAlpha: 0.9, w: 0, wobble: 0, a: pPost });
            if (wFP > 0.5) S.rect(sx + wPPV, barY, wFP, barH, { c: negC, fc: negC, fill: 'solid', fillAlpha: 0.45, w: 0, wobble: 0, a: pPost });
            S.rect(sx, barY, sq, barH, { c: 'ink', w: 2.5, fill: null, wobble: 0, a: pPost });
            S.line(sx + wPPV, barY - 6, sx + wPPV, barY + barH + 6, { c: ansC, w: 3, wobble: 0, a: pPost });
          });
          S.math(tagX, barY + barH / 2, '+', { size: symF, c: 'ink', anchor: 'start', a: pPost });
          K.reserveBox({ x: sx, y: barY - 6, w: sq, h: barH + 12 });

          // Numbers 28 px below the bar, on plain paper, coloured like their segment.
          const numY = barY + barH + numGap + numF * 0.5;
          S.withNums(state.computed, () => {
            S.val('tp', sx, numY, { size: numF, c: posC, anchor: 'start', pre: 'TP ', a: pPost });
            S.val('fp', sx + sq, numY, { size: numF, c: negC, anchor: 'end', pre: 'FP ', a: pPost });
          });
        }
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
