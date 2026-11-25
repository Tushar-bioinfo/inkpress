// Least squares (V3): one point is pulled down; its residual square grows and drags the line flat.
// Equal x/y scale so every residual square is a true square; squares are flat c3 tints (they add up to
// the c3 SSE readout) placed on their least-crowded side; the pull arrow is c4 like the dial; the outlier
// gets a riso marker + one word; b and R^2 sit below the plot (never on a fill). No hatch, no halftone.
// Ink.micro / Ink.fx are used when loaded (fig.html) and replaced by plain S pens when not (page bundle).
(function (global) {
  'use strict';
  const Ink = global.Ink;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function fitOLS(pts) {
    const n = pts.length;
    let sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { sx += pts[i][0]; sy += pts[i][1]; }
    const mx = sx / n, my = sy / n;
    let sxx = 0, sxy = 0, sst = 0;
    for (let i = 0; i < n; i++) {
      const dx = pts[i][0] - mx;
      const dy = pts[i][1] - my;
      sxx += dx * dx;
      sxy += dx * dy;
      sst += dy * dy;
    }
    const slope = sxx > 1e-9 ? sxy / sxx : 0;
    const intercept = my - slope * mx;
    let sse = 0;
    const resids = [];
    for (let i = 0; i < n; i++) {
      const yhat = intercept + slope * pts[i][0];
      const e = pts[i][1] - yhat;
      sse += e * e;
      resids.push({ x: pts[i][0], y: pts[i][1], yhat, e, sq: e * e });
    }
    const r2 = sst > 1e-9 ? Math.max(0, 1 - sse / sst) : 1;
    return { slope, intercept, sse, r2, resids };
  }

  // ---------- local pen kit (Ink.micro first, plain S fallback) ----------
  function kit(S, box) {
    const MI = Ink.micro || null;
    const has = (k) => Boolean(MI && typeof MI[k] === 'function');
    const FX = Ink.fx && typeof Ink.fx.run === 'function' && (typeof Ink.fx.has !== 'function' || Ink.fx.has('residualSquare')) ? Ink.fx : null;
    return {
      FX,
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
          S.line(x, y + h, x + w, y + h, { c: 'ink', w: 3, wobble: 0 });
          S.line(x, y + h, x, y, { c: 'ink', w: 3, wobble: 0 });
          for (const v of cfg.xt) {
            S.line(px(v), y + h - 7, px(v), y + h + 9, { c: 'ink', w: 2, wobble: 0 });
            S.label(px(v), y + h + 28, String(v), { size: cfg.tickSize, c: 'mute', font: 'num', preserveCase: true });
          }
          for (const v of cfg.yt) {
            S.line(x - 9, py(v), x + 7, py(v), { c: 'ink', w: 2, wobble: 0 });
            S.label(x - 16, py(v), String(v), { size: cfg.tickSize, c: 'mute', font: 'num', anchor: 'end', preserveCase: true });
          }
        });
        return { px, py };
      },
      point(x, y, o) {
        if (has('dataPoint')) return MI.dataPoint(S, x, y, o);
        S.g({ reg: true }, () => S.dot(x, y, o.r, { c: o.open ? (o.ringC || o.c) : 'ink', fc: o.open ? 'paper' : o.c, fill: 'solid', w: 2, a: o.a }));
        return null;
      },
      marker(cx, cy, r, o) {
        if (has('marker')) return MI.marker(S, { cx, cy, r }, o);
        S.g({ reg: true }, () => S.circle(cx, cy, r + 8, { c: o.c, w: 2.25, a: o.a, fill: null, wobble: 0, overshoot: 0 }));
        return null;
      },
      frame(b, o) {
        // thin two-pass riso bracket frame around a label box (V3 §3.1 'box' marker)
        if (has('marker')) return MI.marker(S, b, { kind: 'box', c: o.c, a: o.a, outset: 12 });
        S.g({ reg: true }, () => S.path([[b.x - 12, b.y - 12], [b.x + b.w + 12, b.y - 12], [b.x + b.w + 12, b.y + b.h + 12], [b.x - 12, b.y + b.h + 12]], {
          closed: true, c: o.c, w: 2.25, a: o.a, wobble: 0,
        }));
        return null;
      },
      label(text, x, y, o) {
        if (has('label')) return MI.label(S, text, [x, y], o);
        if (o.knockoutPill) {
          const wEst = String(text).length * o.size * 0.62, hEst = o.size * 0.94;
          const x0 = o.anchor === 'start' ? x : o.anchor === 'end' ? x - wEst : x - wEst / 2;
          S.g({ reg: true }, () => S.poly([[x0 - 10, y - hEst / 2 - 4], [x0 + wEst + 10, y - hEst / 2 - 4], [x0 + wEst + 10, y + hEst / 2 + 4], [x0 - 10, y + hEst / 2 + 4]], {
            c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 0.92, w: 0, a: o.a, sharp: true, wobble: 0,
          }));
        }
        return S.label(x, y, text, { size: o.size, c: o.c, a: o.a, anchor: o.anchor || 'middle', font: o.font, preserveCase: true });
      },
      reserveBox(b) { if (has('reserveBox')) MI.reserveBox(S, b); },
      reserveLine(x1, y1, x2, y2) { if (has('reserveLine')) MI.reserveLine(S, x1, y1, x2, y2); },
    };
  }

  Ink.slot('least-squares', {
    params: {
      pull: { min: 0.0, max: 4.8, default: 0.0, dec: 1 },
    },
    schema: {
      type: 'object',
      req: {
        points: {
          type: 'array',
          min: 6,
          max: 6,
          of: { type: 'array', min: 2, max: 2, of: { type: 'number' } },
        },
        breakSse: { type: 'number', min: 1.0, max: 20.0 },
      },
    },
    compute(data, params) {
      const pull = params.pull;
      const basePts = data.points.map((p) => [p[0], p[1]]);
      const baseFit = fitOLS(basePts);
      const pts = basePts.map((p, idx) => (
        idx === basePts.length - 1 ? [p[0], p[1] - pull] : [p[0], p[1]]
      ));
      const fit = fitOLS(pts);
      const broken = fit.sse > data.breakSse;
      return {
        nums: {
          sse: { value: fit.sse, dec: 2, unit: '', shown: true },
          slope: { value: fit.slope, dec: 2, unit: '', shown: true },
          r2: { value: fit.r2, dec: 2, unit: '', shown: true },
        },
        readout: 'sse',
        readoutLabel: '\\mathrm{SSE}',
        steps: [],
        broken,
        items: ['axes', 'points', 'line', 'squares'],
        // x runs to 8.6 so the outlier's square has free room on the right; y/x share one scale.
        geom: { pts, basePts, baseFit, fit, pull, broken, xr: [0, 8.6], yr: [0, 6] },
      };
    },
    draw(S, box, fig, state) {
      const g = state.computed.geom;
      const ctx = (fig && fig.ctx) || {};
      const rev = state.reveal != null ? state.reveal : 1;
      const F = Math.max(34, ctx.minFont || 34);
      const compact = box.w < 640;
      const broken = Boolean(state.computed.broken);
      const K = kit(S, box);

      const pAxes = clamp01(rev * 3.0);
      const pPts = clamp01((rev - 0.12) * 2.8);
      const pLine = clamp01((rev - 0.25) * 2.5);
      const pSq = clamp01((rev - 0.42) * 2.3);
      const pMk = clamp01((rev - 0.6) * 2.5);

      // ---- Equal-scale plot: one px-per-unit for x and y so squares are true squares ----
      const padL = 64, padR = 14;
      const padT = F * 1.7;              // status band (BROKEN pill) above the plot
      const padB = 48 + F * 1.9;         // x tick labels + the b / R^2 row
      const xr = g.xr, yr = g.yr;
      const unit = Math.max(20, Math.min((box.w - padL - padR) / (xr[1] - xr[0]), (box.h - padT - padB) / (yr[1] - yr[0])));
      const plotW = unit * (xr[1] - xr[0]);
      const plotH = unit * (yr[1] - yr[0]);
      const px0 = box.x + padL + Math.max(0, (box.w - padL - padR - plotW) / 2);
      const py0 = box.y + padT + Math.max(0, (box.h - padT - padB - plotH) / 2);
      const px = (v) => px0 + ((v - xr[0]) / (xr[1] - xr[0])) * plotW;
      const py = (v) => py0 + plotH - ((v - yr[0]) / (yr[1] - yr[0])) * plotH;

      const lineC = broken ? 'c2' : 'ink';
      const n = g.pts.length;
      const oi = n - 1;                   // the outlier index
      const pulled = g.pull > 0.15;

      K.scoped(() => {
        // 1. Registered axes (instrument register; tick labels mute, >= 34 px).
        K.axis({
          x: px0, y: py0, w: plotW, h: plotH, xr, yr,
          xt: [0, 2, 4, 6, 8], yt: [0, 2, 4, 6], tickSize: 34, c: 'ink', a: pAxes,
        });

        // 2. Ghost of the clean fit (pull = 0): where the line belonged.
        const lx0 = 0.4, lx1 = 6.6;
        const yAt = (f, xv) => Math.max(yr[0], Math.min(yr[1], f.intercept + f.slope * xv));
        if (pulled && pLine > 0.01) {
          S.g({ reg: true }, () => S.line(px(lx0), py(yAt(g.baseFit, lx0)), px(lx1), py(yAt(g.baseFit, lx1)), {
            c: 'mute', w: 2.5, dash: '10 8', a: 0.7 * pLine, wobble: 0,
          }));
        }

        // 3. Residual squares: largest first, each on its least-crowded side (zero hatch / tone).
        const rs = g.fit.resids.map((r, i) => ({ ...r, i, x: px(r.x), yPt: py(r.y), yHat: py(r.yhat) }));
        const ghostX = px(g.basePts[oi][0]);
        const ghostY = py(g.basePts[oi][1]);
        const segs = rs.map((r) => ({ i: r.i, x: r.x, y0: Math.min(r.yPt, r.yHat), y1: Math.max(r.yPt, r.yHat) }));
        if (pulled) segs.push({ i: -1, x: ghostX, y0: ghostY - 14, y1: ghostY + 14 }); // keep squares off the ghost point
        const labelZone = { x: rs[oi].x + 22, y: rs[oi].yPt - F * 0.6, w: F * 4.6, h: F * 1.2 };
        const placed = [];
        const order = rs.slice().sort((a, b) => Math.abs(b.yPt - b.yHat) - Math.abs(a.yPt - a.yHat));
        const ovl = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        for (const r of order) {
          const side = Math.abs(r.yPt - r.yHat);
          if (side < 2.5) continue;
          const top = Math.min(r.yPt, r.yHat);
          let best = null;
          for (const dir of [1, -1]) {
            const R = { x: dir > 0 ? r.x : r.x - side, y: top, w: side, h: side };
            let pen = 0;
            pen += 1e6 * (Math.max(0, px0 + 2 - R.x) + Math.max(0, R.x + R.w - (px0 + plotW - 2)));
            for (const q of placed) pen += ovl(R, q.R);
            for (const sg of segs) {
              if (sg.i === r.i) continue;
              if (sg.x > R.x + 2 && sg.x < R.x + R.w - 2) pen += 40 * Math.max(0, Math.min(R.y + R.h, sg.y1) - Math.max(R.y, sg.y0));
            }
            for (const q of rs) {
              if (q.i !== r.i && q.x > R.x - 8 && q.x < R.x + R.w + 8 && q.yPt > R.y - 8 && q.yPt < R.y + R.h + 8) pen += 3000;
            }
            if (r.i === oi && pulled) pen += 2 * ovl(R, labelZone);
            if (!best || pen < best.pen) best = { dir, R, pen };
          }
          placed.push({ r, ...best });
        }
        if (pSq > 0.01) {
          for (const q of placed) {
            const r = q.r;
            const isOut = r.i === oi && pulled;
            const c = 'c3';
            const fa = isOut ? 0.22 : 0.16;
            if (K.FX) {
              // fx side is relative to the from->to direction: 'right' normal = [uy, -ux].
              const uy = Math.sign(r.yHat - r.yPt) || 1;
              K.FX.run(S, 'residualSquare', { from: [r.x, r.yPt], to: [r.x, r.yHat] }, pSq, {
                c, fillAlpha: fa, side: uy === q.dir ? 'right' : 'left', pointC: 'c1', pointR: 0.01,
              });
            } else {
              S.g({ reg: true }, () => {
                const R = q.R;
                const ext = R.w * pSq;
                const x0 = q.dir > 0 ? R.x : R.x + R.w - ext;
                S.poly([[x0, R.y], [x0 + ext, R.y], [x0 + ext, R.y + R.h], [x0, R.y + R.h]], {
                  c, fc: c, fill: 'solid', fillAlpha: fa, w: 2, sharp: true, wobble: 0,
                });
                S.line(r.x, r.yPt, r.x, r.yHat, { c, w: 3, wobble: 0 });
              });
            }
            K.reserveBox(q.R);
          }
        }

        // 4. Fitted line (ink; c2 once the fit is broken).
        if (pLine > 0.01) {
          const ax = px(lx0), ay = py(yAt(g.fit, lx0)), bx = px(lx1), by = py(yAt(g.fit, lx1));
          S.g({ reg: true }, () => S.line(ax, ay, bx, by, { c: lineC, w: 5, draw: pLine, wobble: 0 }));
          K.reserveLine(ax, ay, bx, by);
        }

        // 5. The pull: a hollow c4 ghost (dial colour) where the point started, on the dashed clean fit.
        //    No arrow down the column: it would cut through the neighbours' residual squares.
        if (pulled && pPts > 0.01) {
          K.point(ghostX, ghostY, { r: compact ? 9 : 11, c: 'c4', open: true, ringC: 'c4', ringW: 'guide', a: 0.9 * pPts });
        }

        // 6. Six data points (crisp registered discs).
        if (pPts > 0.01) {
          for (let i = 0; i < n; i++) {
            const isOut = i === oi && pulled;
            K.point(px(g.pts[i][0]), py(g.pts[i][1]), { r: isOut ? (compact ? 10 : 12) : (compact ? 8 : 9), c: isOut ? 'c2' : 'c1', a: pPts });
          }
        }

        // 7. Outlier call-out: two-pass riso marker + one word, placed clear of squares and lines.
        if (pulled && pMk > 0.01) {
          const ox = rs[oi].x, oy = rs[oi].yPt;
          K.marker(ox, oy, compact ? 12 : 14, { kind: 'circle', c: broken ? 'c2' : 'c3', a: pMk });
          K.label('OUTLIER', ox + 30, oy, {
            size: compact ? 34 : 36, c: broken ? 'c2' : 'c3', anchor: 'start', font: 'label', prefer: 'right', knockoutPill: true, a: pMk,
          });
        }

        // 8. Status band above the plot: BROKEN on a paper pill with a thin riso bracket frame.
        if (broken && pSq > 0.3) {
          const bx = px0 + 6, by = box.y + padT * 0.45;
          const lb = K.label('BROKEN', bx, by, { size: Math.max(F, 38), c: 'c2', anchor: 'start', font: 'label', fixed: true, knockoutPill: true, a: pSq });
          if (lb && lb.w > 0) K.frame(lb, { c: 'c2', a: pSq });
        }

        // 9. Slope b and R^2 below the axis ticks (outside the plot, never on a fill).
        if (pLine > 0.01) {
          const rowY = py0 + plotH + 48 + F * 0.95;
          const cols = [px0 + plotW * 0.27, px0 + plotW * 0.73];
          S.math(cols[0] - 8, rowY, 'b\\,=', { size: F + 4, c: 'ink', anchor: 'end', a: pLine });
          S.math(cols[1] - 8, rowY, 'R^2\\,=', { size: F + 4, c: 'ink', anchor: 'end', a: pLine });
          S.withNums(state.computed, () => {
            S.val('slope', cols[0] + 4, rowY, { size: F + 6, c: lineC, anchor: 'start', a: pLine });
            S.val('r2', cols[1] + 4, rowY, { size: F + 6, c: lineC, anchor: 'start', a: pLine });
          });
        }
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
