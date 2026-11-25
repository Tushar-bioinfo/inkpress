// Gradient descent on a quadratic bowl L = (a w1^2 + b w2^2) / 2 (V3).
// The bowl is stacked flat tints (deeper = more tint, zero tone/dots/hatch/shade). Each step is a thin
// arrow between data points; a step that leaves the view ends in an exit arrow and the path stops.
// The verdict CONVERGES / DIVERGES sits in the top band on a paper pill; the stability limit
// eta_max = 2 / max(a, b) is a live number in the bottom row.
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
      point(x, y, o) {
        if (has('dataPoint')) return MI.dataPoint(S, x, y, o);
        S.g({ reg: true }, () => {
          if (o.open) S.circle(x, y, o.r, { c: o.ringC || o.c, fc: 'paper', fill: 'solid', w: 2.5, a: o.a, wobble: 0, overshoot: 0 });
          else S.dot(x, y, o.r, { c: 'ink', fc: o.c, fill: 'solid', w: 2, a: o.a });
          if (o.selected) S.circle(x, y, o.r + 7, { c: o.selectC || 'c3', w: 3, fill: null, a: o.a, wobble: 0, overshoot: 0 });
        });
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

  // Clip segment p0 -> p1 to the world view [-xMax, xMax] x [-yMax, yMax] (Liang-Barsky).
  function clipWorld(p0, p1, xMax, yMax) {
    let t0 = 0, t1 = 1;
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const edges = [[-dx, p0[0] + xMax], [dx, xMax - p0[0]], [-dy, p0[1] + yMax], [dy, yMax - p0[1]]];
    for (const [p, q] of edges) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
      else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return { a: [p0[0] + dx * t0, p0[1] + dy * t0], b: [p0[0] + dx * t1, p0[1] + dy * t1], exits: t1 < 0.999 };
  }

  Ink.slot('grad-descent', {
    params: {
      eta: { min: 0.05, max: 0.50, default: 0.15, dec: 2 },
    },
    schema: {
      type: 'object',
      req: {
        a: { type: 'number', min: 0.2, max: 5 },
        b: { type: 'number', min: 1, max: 12 },
        start: { type: 'array', min: 2, max: 2, of: { type: 'number', min: -5, max: 5 } },
        steps: { type: 'number', min: 3, max: 10, int: true },
      },
    },
    compute(data, params) {
      const a = data.a;
      const b = data.b;
      const steps = data.steps;
      const eta = params.eta;
      const etaMax = 2 / Math.max(a, b);
  
      const path = [[data.start[0], data.start[1]]];
      const losses = [0.5 * (a * data.start[0] * data.start[0] + b * data.start[1] * data.start[1])];
      let w1 = data.start[0];
      let w2 = data.start[1];
      for (let k = 0; k < steps; k++) {
        const g1 = a * w1;
        const g2 = b * w2;
        w1 = w1 - eta * g1;
        w2 = w2 - eta * g2;
        path.push([w1, w2]);
        losses.push(0.5 * (a * w1 * w1 + b * w2 * w2));
      }
  
      const loss0 = losses[0];
      const lossEnd = losses[losses.length - 1];
      const broken = eta >= etaMax - 1e-9 || lossEnd > loss0 * 1.05;
  
      return {
        nums: {
          loss: { value: lossEnd, dec: 2, unit: '', shown: true },
          etaCrit: { value: etaMax, dec: 2, unit: '', shown: true },
        },
        readout: 'loss',
        readoutLabel: 'L',
        steps: [],
        broken,
        items: ['contours', 'path', 'minimum'],
        geom: { a, b, eta, etaMax, path, losses, loss0, lossEnd, broken },
      };
    },
    draw(S, box, fig, state) {
      const rev = state.reveal != null ? state.reveal : 1;
      if (rev <= 0.01) return;
      const g = state.computed.geom;
      const broken = state.role === 'b' || g.broken;
      const main = state.role === 'b' ? 'c2' : 'c1';
      const pathC = broken ? 'c2' : main;
      const ctx = (fig && fig.ctx) || {};
      const fs = Math.max(34, ctx.minFont || 34, Math.min(44, Math.round(Math.min(box.w, box.h) * 0.068)));
      const compact = box.w < 640;
      const K = kit(S, box);

      const pBowl = clamp01(rev * 2.5);
      const pPath = clamp01((rev - 0.2) * 1.6);
      const pText = clamp01((rev - 0.5) * 2.5);

      // Bands: verdict on top, eta_max row at the bottom, bowl in between.
      const padX = 24;
      const padT = fs + 34;
      const padB = fs + 40;
      const pw = box.w - 2 * padX;
      const ph = box.h - padT - padB;
      const cx = box.x + padX + pw / 2;
      const cy = box.y + padT + ph / 2;
      const xMax = 3.0, yMax = 2.2;
      const scale = Math.min((pw * 0.48) / xMax, (ph * 0.48) / yMax);
      const px = (w1) => cx + w1 * scale;
      const py = (w2) => cy - w2 * scale;
      const halfH = yMax * scale;

      K.scoped(() => {
        // 1. Bowl: stacked flat tints, outer first; thin ink level lines; the inner level in c3.
        const levels = [4.3, 2.9, 1.7, 0.8, 0.22];
        S.g({ reg: true }, () => {
          for (let li = 0; li < levels.length; li++) {
            const rx = Math.min(xMax, Math.sqrt((2 * levels[li]) / g.a));
            const ry = Math.min(yMax, Math.sqrt((2 * levels[li]) / g.b));
            const pts = [];
            for (let j = 0; j < 56; j++) {
              const t = (j / 56) * Math.PI * 2;
              pts.push([px(rx * Math.cos(t)), py(ry * Math.sin(t))]);
            }
            const inner = li === levels.length - 1;
            S.poly(pts, {
              c: inner ? 'c3' : 'ink', fc: 'mute', fill: 'solid', fillAlpha: 0.08, // c4 stays reserved for the dial
              w: inner ? 2.5 : 1.5, a: (inner ? 0.95 : 0.45) * pBowl, wobble: 0,
            });
          }
          // minimum: small ink cross
          S.line(cx - 9, cy, cx + 9, cy, { c: 'ink', w: 2.5, wobble: 0, a: pBowl });
          S.line(cx, cy - 9, cx, cy + 9, { c: 'ink', w: 2.5, wobble: 0, a: pBowl });
        });

        // 2. Path: thin step arrows between points; stop after the first step that leaves the view.
        const pts = [g.path[0]];
        const segs = [];
        for (let k = 0; k < g.path.length - 1; k++) {
          const cl = clipWorld(g.path[k], g.path[k + 1], xMax, yMax);
          if (!cl) break;
          segs.push(cl);
          if (cl.exits) break;
          pts.push(g.path[k + 1]);
        }
        const rDot = compact ? 6 : 7;
        segs.forEach((cl, k) => {
          const segP = clamp01(pPath * segs.length - k);
          if (segP <= 0.01) return;
          let x0 = px(cl.a[0]), y0 = py(cl.a[1]), x1 = px(cl.b[0]), y1 = py(cl.b[1]);
          const L = Math.hypot(x1 - x0, y1 - y0);
          if (L < 4) return;
          const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
          x0 += ux * (rDot + 3); y0 += uy * (rDot + 3);
          if (!cl.exits) { x1 -= ux * (rDot + 4); y1 -= uy * (rDot + 4); }
          const head = L > 34 || cl.exits;
          S.g({ reg: true }, () => (head ? S.arrow : S.line)(x0, y0, x1, y1, {
            c: pathC, w: cl.exits ? 3.5 : 2.5, wobble: 0, draw: segP,
          }));
          K.reserveLine(x0, y0, x1, y1);
        });
        pts.forEach((pt, k) => {
          const shownAt = clamp01(pPath * segs.length - (k - 1));
          if (k > 0 && shownAt <= 0.6) return;
          const x = px(pt[0]), y = py(pt[1]);
          if (k === 0) K.point(x, y, { r: rDot + 2, c: 'ink', open: true, ringC: 'ink', ringW: 'guide', a: pBowl });
          else if (k === pts.length - 1 && !segs[segs.length - 1].exits) K.point(x, y, { r: rDot + 2, c: pathC, selected: true, selectC: broken ? 'c2' : 'c3', a: pPath });
          else K.point(x, y, { r: rDot, c: pathC, a: pPath });
        });

        // 3. Verdict in the top band (paper pill so nothing reads through it).
        const topY = Math.max(box.y + fs * 0.56 + 6, cy - halfH - fs * 0.56 - 12);
        K.label(broken ? 'DIVERGES' : 'CONVERGES', cx, topY, {
          size: fs, c: pathC, font: 'label', fixed: true, knockoutPill: true, a: pText,
        });

        // 4. Stability limit row: eta_max = 2 / max(a, b).
        const rowY = Math.min(box.y + box.h - fs * 0.56 - 6, cy + halfH + fs * 0.56 + 18);
        S.math(cx - 6, rowY, '\\eta_{\\max}\\,=', { size: fs, c: 'ink', anchor: 'end', a: pText });
        S.withNums(state.computed, () => {
          S.val('etaCrit', cx + 6, rowY, { size: fs, c: 'c4', anchor: 'start', a: pText });
        });
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
