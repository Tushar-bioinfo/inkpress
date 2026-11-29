(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const mix = Ink.mix || ((a, b, t) => a + (b - a) * t);

  // Opus Task #8: Defined in math y-up coordinates (top arm at y=0.84, mid arm at y=0.56, spine down to y=0.16)
  // so det > 0 renders an upright F and det < 0 flips it horizontally/vertically!
  const F_GLYPH = [
    [0.24, 0.84], [0.76, 0.84], [0.76, 0.70], [0.40, 0.70],
    [0.40, 0.56], [0.64, 0.56], [0.64, 0.42], [0.40, 0.42],
    [0.40, 0.16], [0.24, 0.16],
  ];

  function computeBasis(p) {
    const mode = p.mode || 'warp';
    const u = clamp(p.u != null ? Number(p.u) : 1.0, 0, 1);
    const m11 = mix(1, p.m11 != null ? Number(p.m11) : 1.35, u);
    const m12 = mix(0, p.m12 != null ? Number(p.m12) : 0.45, u);
    const m21 = mix(0, p.m21 != null ? Number(p.m21) : 0.15, u);
    const m22 = mix(1, p.m22 != null ? Number(p.m22) : 1.05, u);

    const od = Array.isArray(p.od) ? p.od : [0.52, 0.88];
    const vH = Array.isArray(p.basisH) ? p.basisH : [0.65, 0.70];
    const vE = Array.isArray(p.basisE) ? p.basisE : [0.07, 0.99];
    const detHE = vH[0] * vE[1] - vE[0] * vH[1];
    let cH = 0, cE = 0;
    if (Math.abs(detHE) > 1e-6) {
      cH = Math.max(0, (od[0] * vE[1] - vE[0] * od[1]) / detHE);
      cE = Math.max(0, (vH[0] * od[1] - od[0] * vH[1]) / detHE);
    }

    // Sol P2 #10: export true H/E basis determinant in projection mode!
    const det = mode === 'projection' ? detHE : (m11 * m22 - m12 * m21);
    const flipped = det < 0;

    const tr = m11 + m22;
    const disc = tr * tr - 4 * (m11 * m22 - m12 * m21);
    const eigen = [];
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const lam of [(tr + sq) * 0.5, (tr - sq) * 0.5]) {
        let vx = m12, vy = lam - m11;
        if (Math.hypot(vx, vy) < 1e-5) { vx = lam - m22; vy = m21; }
        if (Math.hypot(vx, vy) < 1e-5) { vx = 1; vy = 0; }
        const n = Math.hypot(vx, vy) || 1;
        eigen.push({ lambda: lam, dir: [vx / n, vy / n] });
      }
    }

    return {
      mode, u, m11, m12, m21, m22, det, detHE, flipped, eigen,
      od, vH, vE, cH, cE,
    };
  }

  const REG = { wobble: 0, off: false, reg: true };

  Ink.comp.define('basisWarp', {
    domain: 'math',
    tags: ['linear-algebra', 'matrix', 'determinant', 'eigen', 'projection'],
    summary: 'Linear map of the plane: warped grid, flat-tint unit-square area (det), y-up F glyph that mirrors when det<0, i-hat/j-hat, eigen lines with stretch pills, and H&E OD projection.',
    driverParam: 'u',
    params: {
      mode: 'string',
      m11: 'number',
      m12: 'number',
      m21: 'number',
      m22: 'number',
      u: 'number',
      showEigen: 'bool',
      showF: 'bool',
    },
    defaults: {
      mode: 'warp',
      m11: 1.35,
      m12: 0.45,
      m21: 0.15,
      m22: 1.05,
      u: 1.0,
      showEigen: true,
      showF: true,
      od: [0.52, 0.88],
      basisH: [0.65, 0.70],
      basisE: [0.07, 0.99],
    },
    states: {
      identity: { u: 0 },
      shear: { m11: 1.2, m12: 0.65, m21: 0.1, m22: 1.0, u: 1 },
      flip: { m11: -1.1, m12: 0.3, m21: 0.25, m22: 0.95, u: 1 },
      projection: { mode: 'projection', od: [0.52, 0.88] },
    },
    minBox: { s: { w: 140, h: 140 }, m: { w: 400, h: 400 }, l: { w: 620, h: 620 } },
    parts: ['grid', 'unitArea', 'iHat', 'jHat', 'glyphF', 'eigen1', 'detBadge'],
    recompute(p) {
      return computeBasis(p);
    },
    draw(S, box, p, ctx) {
      const m = computeBasis(p);
      const lod = ctx.lod;
      const mute = ctx.mute;
      const M = Ink.micro;
      const colI = ctx.palette.subject;
      const colJ = ctx.palette.opposer;
      const colAns = ctx.palette.answer;
      const colCtrl = ctx.palette.control;
      const isS = lod === 's';
      const isL = lod === 'l';
      const parts = {};

      // ---------- H&E optical-density projection mode ----------
      if (m.mode === 'projection') {
        if (isL) M.knockout(S, box, { pad: 12 });
        // Explicit internal padding: y-title sits ABOVE the y-axis and x-title at the x-axis END,
        // so neither OD_G nor OD_R can ever leave `box` (no protrusion into neighbouring panels).
        const padL = isS ? 8 : (isL ? 60 : 20);
        const padR = isS ? 8 : (isL ? 112 : 20);
        const padT = isS ? 8 : (isL ? 60 : 22);
        const padB = isS ? 8 : (isL ? 58 : 20);
        const availW = box.w - padL - padR;
        const availH = box.h - padT - padB;
        const pW = Math.max(40, Math.min(availW, availH));
        const px0 = box.x + padL + (availW - pW) * 0.5;
        const py0 = box.y + padT + (availH - pW) * 0.5;
        const ax = M.axisPro(S, {
          x: px0, y: py0, w: pW, h: pW,
          xr: [0, 1.2], yr: [0, 1.2],
          xt: isL ? [0, 1] : [],
          yt: isL ? [1] : [],
          xMinor: isS ? [] : [0.5],
          yMinor: isS ? [] : [0.5],
          xl: isL ? 'OD_R' : '',
          yl: isL ? 'OD_G' : '',
          xlAtEnd: true,
          xlEndGap: 18,
          ylDx: -6,
          ylDy: 32,
          ylAnchor: 'start',
          mute: mute || isS,
        });

        const ox = ax.px(0), oy = ax.py(0);
        const hTip = [ax.px(m.vH[0]), ax.py(m.vH[1])];
        const eTip = [ax.px(m.vE[0]), ax.py(m.vE[1])];
        const dTip = [ax.px(m.od[0]), ax.py(m.od[1])];
        const pH = [ax.px(m.cH * m.vH[0]), ax.py(m.cH * m.vH[1])];
        const pE = [ax.px(m.cE * m.vE[0]), ax.py(m.cE * m.vE[1])];
        const pSum = [ax.px(m.cH * m.vH[0] + m.cE * m.vE[0]), ax.py(m.cH * m.vH[1] + m.cE * m.vE[1])];

        M.withReg(S, () => {
          // Basis rays (context)
          S.line(ox, oy, ax.px(m.vH[0] * 1.35), ax.py(m.vH[1] * 1.35), Object.assign({ c: colJ, w: M.w(S, 'hair'), dash: [6, 5], a: 0.45 }, REG));
          S.line(ox, oy, ax.px(m.vE[0] * 1.15), ax.py(m.vE[1] * 1.15), Object.assign({ c: colI, w: M.w(S, 'hair'), dash: [6, 5], a: 0.45 }, REG));
          // Decomposition parallelogram: flat solid tint (zero halftone dots), dashed completion sides
          S.poly([[ox, oy], pH, pSum, pE], Object.assign({ c: colAns, fc: colAns, fill: 'solid', fillAlpha: 0.10, w: 0 }, REG));
          S.line(pH[0], pH[1], pSum[0], pSum[1], Object.assign({ c: colI, w: M.w(S, 'fine'), dash: [6, 5] }, REG));
          S.line(pE[0], pE[1], pSum[0], pSum[1], Object.assign({ c: colJ, w: M.w(S, 'fine'), dash: [6, 5] }, REG));
        });

        parts.iHat = M.vector(S, ox, oy, hTip[0], hTip[1], {
          c: colJ, w: 'guide', label: isS ? null : 'H', labelGap: 22, mute,
        });
        parts.jHat = M.vector(S, ox, oy, eTip[0], eTip[1], {
          c: colI, w: 'guide', label: isS ? null : 'E', labelGap: 22, labelDx: -14, mute,
        });
        const odVec = M.vector(S, ox, oy, dTip[0], dTip[1], {
          c: colAns, w: 'mark', label: isS ? null : 'OD', labelGap: 24, mute,
        });
        M.dataPoint(S, pH[0], pH[1], { c: colJ, r: isS ? 4 : 6 });
        M.dataPoint(S, pE[0], pE[1], { c: colI, r: isS ? 4 : 6 });

        // L: stain amounts read out in the empty top-right corner of the plot (OD = cH*H + cE*E).
        parts.detBadge = { x: px0 + pW - 150, y: ax.py(1.16) - 20, w: 144, h: 84 };
        if (isL && !mute) {
          M.label(S, `${M.fmt(m.cH, 2)} H`, [px0 + pW - 8, ax.py(1.14)], {
            size: 34, c: colJ, font: 'label', anchor: 'end', preserveCase: true, knockoutPill: true,
          });
          M.label(S, `${M.fmt(m.cE, 2)} E`, [px0 + pW - 8, ax.py(1.14) + 46], {
            size: 34, c: colI, font: 'label', anchor: 'end', preserveCase: true, knockoutPill: true,
          });
        }

        parts.grid = { x: px0, y: py0, w: pW, h: pW };
        parts.unitArea = odVec.box;
        parts.glyphF = { x: pH[0] - 10, y: pH[1] - 10, w: 20, h: 20 };
        parts.eigen1 = { x: pE[0] - 10, y: pE[1] - 10, w: 20, h: 20 };
        return { parts, readouts: m };
      }

      // ---------- Standard basis-warp mode ----------
      if (isL) M.knockout(S, box, { pad: 12 });

      const pad = isS ? 6 : (isL ? 24 : 14);
      const side = Math.max(40, Math.min(box.w - pad * 2, box.h - pad * 2));
      const gx = box.x + (box.w - side) * 0.5;
      const gy = box.y + (box.h - side) * 0.5;
      const span = 2.2;
      const ax = M.axisPro(S, {
        x: gx, y: gy, w: side, h: side,
        xr: [-span, span], yr: [-span, span],
        xAxisAt: 0, yAxisAt: 0,
        xt: isS ? [] : [-2, -1, 1, 2],
        yt: isS ? [] : [-2, -1, 1, 2],
        xFmt: () => '',
        yFmt: () => '',
        mute: true,
      });
      parts.grid = { x: gx, y: gy, w: side, h: side };

      const warp = (x, y) => [m.m11 * x + m.m12 * y, m.m21 * x + m.m22 * y];
      const mapW = (x, y) => {
        const [wx, wy] = warp(x, y);
        return [ax.px(wx), ax.py(wy)];
      };

      S.clip({ x: gx, y: gy, w: side, h: side }, () => {
        M.withReg(S, () => {
          // Context: unwarped grid (faint)
          for (let k = -2; k <= 2; k++) {
            S.line(ax.px(k), gy, ax.px(k), gy + side, Object.assign({ c: 'mute', w: M.w(S, 'hair'), a: 0.26 }, REG));
            S.line(gx, ax.py(k), gx + side, ax.py(k), Object.assign({ c: 'mute', w: M.w(S, 'hair'), a: 0.26 }, REG));
          }
          // Mechanism: warped grid
          for (let k = -3; k <= 3; k++) {
            const [vx0, vy0] = mapW(k, -3);
            const [vx1, vy1] = mapW(k, 3);
            S.line(vx0, vy0, vx1, vy1, Object.assign({ c: 'ink', w: M.w(S, 'hair'), a: 0.5 }, REG));
            const [hx0, hy0] = mapW(-3, k);
            const [hx1, hy1] = mapW(3, k);
            S.line(hx0, hy0, hx1, hy1, Object.assign({ c: 'ink', w: M.w(S, 'hair'), a: 0.5 }, REG));
          }
          // "Before": original unit square, dashed
          if (!isS) {
            S.path([[ax.px(0), ax.py(0)], [ax.px(1), ax.py(0)], [ax.px(1), ax.py(1)], [ax.px(0), ax.py(1)], [ax.px(0), ax.py(0)]],
              Object.assign({ c: 'mute', w: M.w(S, 'fine'), dash: [6, 5], a: 0.8 }, REG));
          }
          // Invariant eigen-directions (L only)
          if (isL && p.showEigen !== false && m.eigen.length > 0) {
            for (const eg of m.eigen) {
              S.line(ax.px(-eg.dir[0] * 3), ax.py(-eg.dir[1] * 3), ax.px(eg.dir[0] * 3), ax.py(eg.dir[1] * 3),
                Object.assign({ c: colCtrl, w: M.w(S, 'fine'), dash: [10, 7], a: 0.8 }, REG));
            }
          }
          // "After": unit square image as a flat tint (area = |det|); mirrored maps switch to c2 + dashed edge
          const sqPts = [mapW(0, 0), mapW(1, 0), mapW(1, 1), mapW(0, 1)];
          const areaCol = m.flipped ? colJ : colI;
          S.poly(sqPts, Object.assign({
            sharp: true, c: areaCol, fc: areaCol, fill: 'solid', fillAlpha: m.flipped ? 0.2 : 0.16,
            w: M.w(S, 'fine'), dash: m.flipped ? [8, 5] : null,
          }, REG));
          // Upright y-up F glyph (mirrors cleanly when det < 0)
          if (p.showF !== false) {
            const fPts = F_GLYPH.map(([fx, fy]) => mapW(fx, fy));
            S.poly(fPts, Object.assign({ sharp: true, c: 'ink', fc: colAns, fill: 'solid', fillAlpha: 0.92, w: M.w(S, 'fine') }, REG));
            const fxs = fPts.map((pt) => pt[0]), fys = fPts.map((pt) => pt[1]);
            parts.glyphF = {
              x: Math.min(...fxs), y: Math.min(...fys),
              w: Math.max(...fxs) - Math.min(...fxs), h: Math.max(...fys) - Math.min(...fys),
              pts: fPts,
            };
          }
        });
      });

      if (!parts.glyphF) parts.glyphF = { x: ax.px(0.25), y: ax.py(0.8), w: 30, h: 40 };
      const ox = ax.px(0), oy = ax.py(0);
      const [ix, iy] = mapW(1, 0);
      const [jx, jy] = mapW(0, 1);
      parts.iHat = M.vector(S, ox, oy, ix, iy, { c: colI, w: isS ? 'guide' : 'mark', label: isL ? 'î' : null, labelGap: 24, mute });
      parts.jHat = M.vector(S, ox, oy, jx, jy, { c: colJ, w: isS ? 'guide' : 'mark', label: isL ? 'ĵ' : null, labelGap: 24, labelDx: -16, mute });
      parts.unitArea = {
        x: Math.min(ox, ix, jx, mapW(1, 1)[0]),
        y: Math.min(oy, iy, jy, mapW(1, 1)[1]),
        w: Math.max(20, Math.abs(ix - ox) + Math.abs(jx - ox)),
        h: Math.max(20, Math.abs(iy - oy) + Math.abs(jy - oy)),
      };
      parts.eigen1 = { x: ox - 16, y: oy - 16, w: 32, h: 32 };

      // det readout (M + L): crisp paper pill, top-right inside the grid, far from the unit area.
      parts.detBadge = { x: gx + side - 220, y: gy + 6, w: 214, h: 44 };
      if (!mute && !isS) {
        M.label(S, `det = ${M.fmt(m.det, 2)}`, [gx + side - 12, gy + 28], {
          size: 34, c: m.flipped ? colJ : colAns, font: 'label', anchor: 'end', preserveCase: true, knockoutPill: true,
        });
      }

      // Eigen stretch factors (L): one pill per eigen-line, on its right-hand end.
      if (!mute && isL && p.showEigen !== false && m.eigen.length > 0) {
        for (const eg of m.eigen) {
          let dx = eg.dir[0], dy = eg.dir[1];
          if (dx < -0.05 || (Math.abs(dx) <= 0.05 && dy < 0)) { dx = -dx; dy = -dy; }
          const ex = clamp(ax.px(dx * 1.8), gx + 56, gx + side - 56);
          const ey = clamp(ax.py(dy * 1.8), gy + 70, gy + side - 28);
          M.label(S, `×${M.fmt(eg.lambda, 2)}`, [ex, ey], {
            size: 34, c: colCtrl, font: 'label', anchor: 'middle', preserveCase: true, knockoutPill: true,
          });
        }
      }

      return { parts, readouts: m };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
