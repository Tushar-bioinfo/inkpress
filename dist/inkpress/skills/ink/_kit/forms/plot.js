(function (global) { // plot: points, series, bars in the felt pens. No legend, no frame box, few big ticks.
  'use strict';
  const Ink = global.Ink;
  const NUM = { type: 'number' };
  const PT = { type: 'array', of: NUM, min: 2, max: 2 };
  const NAME = { type: 'string', max: 18 };
  const SCHEMA = {
    scatter: { type: 'object', req: { points: { type: 'array', of: PT, min: 3, max: 200 } },
      opt: { xl: NAME, yl: NAME, groups: { type: 'array', of: { enum: [0, 1] }, sameLen: 'points' } } },
    line: { type: 'object', req: { series: { type: 'array', min: 1, max: 3,
      of: { type: 'object', req: { name: NAME, y: { type: 'array', of: NUM, min: 2, max: 200 } } } } },
    opt: { x: { type: 'array', of: NUM, min: 2, max: 200 }, xl: NAME, yl: NAME } },
    bar: { type: 'object', req: { bars: { type: 'array', min: 1, max: 8,
      of: { type: 'object', req: { name: NAME, value: { type: 'number', min: 0 } } } } } },
    projections: { type: 'object', req: { points: { type: 'array', of: PT, min: 3, max: 60 } } },
  };
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length))); const range = (a) => [Math.min(...a), Math.max(...a)];
  // 2-3 round ticks inside [lo, hi]: the smallest 1-2-5 step that gives at most 3.
  function ticks(lo, hi) {
    if (hi - lo < 1e-9) return { vals: [lo], dec: decOf([lo]) };
    for (let e = Math.floor(Math.log10(hi - lo)) - 1; ; e++) {
      for (const m of [1, 2, 5]) {
        const s = m * Math.pow(10, e), a = Math.ceil(lo / s - 1e-9), b = Math.floor(hi / s + 1e-9);
        if (b - a + 1 <= 3) {
          const vals = [];
          for (let k = a; k <= b; k++) vals.push(+(k * s).toFixed(10));
          return { vals, dec: Math.max(0, -Math.floor(Math.log10(s) + 1e-9)) };
        }
      }
    }
  }

  function compute(data, params, variant) {
    const nums = {}, geom = {};
    const tick = (ax, lo, hi) => { const t = ticks(lo, hi); return t.vals.map((v, i) => { nums[ax + i] = { value: v, dec: t.dec, shown: false }; return { id: ax + i, v }; }); };
    const out = (items, readout, readoutLabel) => ({ nums, readout, readoutLabel, steps: [], broken: false, items, geom });
    if (variant === 'scatter' || variant === 'projections') {
      const P = data.points, xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), mx = mean(xs), my = mean(ys);
      if (variant === 'projections') {
        const th = (params.angle * Math.PI) / 180, u = [Math.cos(th), Math.sin(th)];
        const proj = P.map((p) => (p[0] - mx) * u[0] + (p[1] - my) * u[1]);
        const variance = mean(proj.map((v) => v * v)); // population variance (the mean of proj is 0)
        nums.variance = { value: variance, dec: 2, shown: true };
        nums.angle = { value: params.angle, dec: 0, unit: '°', shown: true };
        const ext = [Math.max(1e-9, ...xs.map((x) => Math.abs(x - mx))), Math.max(1e-9, ...ys.map((y) => Math.abs(y - my)))];
        Object.assign(geom, { c: [mx, my], u, proj, sd: Math.sqrt(variance), ext });
        return out(['cloud', 'axis', 'drops', 'proj', 'spread'], 'variance', '\\sigma^2');
      }
      let sxx = 0, syy = 0, sxy = 0;
      P.forEach((p) => { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); });
      nums.r = { value: sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, dec: 2, shown: true };
      const slope = sxx ? sxy / sxx : 0;
      Object.assign(geom, { xr: range(xs), yr: range(ys), fit: [my - slope * mx, slope] });
      geom.xt = tick('xt', ...geom.xr);
      geom.yt = tick('yt', ...geom.yr);
      return out(['axes', ...(data.groups ? ['g0', 'g1'] : ['points']), 'trend'], 'r', 'r');
    }
    if (variant === 'line') {
      const x = data.x || data.series[0].y.map((_, i) => i);
      data.series.forEach((s, i) => {
        if (s.y.length !== x.length) throw new Error(`data.series[${i}].y: expected ${x.length} numbers (one per x), got ${s.y.length}`);
        nums['end' + i] = { value: s.y[s.y.length - 1], dec: decOf(s.y), shown: false };
      });
      const all = data.series.flatMap((s) => s.y);
      Object.assign(geom, { x, xr: range(x), yr: range(all) });
      const xd = decOf(x);
      nums.xt0 = { value: x[0], dec: xd, shown: false };
      nums.xt1 = { value: x[x.length - 1], dec: xd, shown: false };
      geom.xt = [{ id: 'xt0', v: x[0] }, { id: 'xt1', v: x[x.length - 1] }];
      geom.yt = tick('yt', ...geom.yr);
      return out(['axes', ...data.series.map((_, i) => 's' + i)], null, null);
    }
    const vals = data.bars.map((b) => b.value), dec = decOf(vals);
    vals.forEach((v, i) => { nums['v' + i] = { value: v, dec, shown: true }; });
    geom.max = Math.max(...vals) || 1;
    return out(vals.map((_, i) => 'b' + i), null, null);
  }

  // Felt axes on the left and bottom of area a, tick labels from computed (S.val).
  function axes(S, a, p, L, g, px, py, xl, yl) {
    S.line(a.x, a.y + a.h, a.x + a.w, a.y + a.h, { w: 'mark', draw: p });
    S.line(a.x, a.y + a.h, a.x, a.y, { w: 'mark', draw: p });
    for (const t of g.xt) {
      S.line(px(t.v), a.y + a.h - 10, px(t.v), a.y + a.h + 10, { w: 'guide', a: p });
      S.val(t.id, px(t.v), a.y + a.h + L * 0.95, { size: L, c: 'mute', a: p });
    }
    for (const t of g.yt) {
      S.line(a.x - 10, py(t.v), a.x + 10, py(t.v), { w: 'guide', a: p });
      S.val(t.id, a.x - 22, py(t.v), { size: L, c: 'mute', anchor: 'end', a: p });
    }
    const tipA = Math.max(0, Math.min(1, (p - 0.90) / 0.10));
    if (xl) S.label(a.x + a.w, a.y + a.h + L * 2.1, xl, { size: L, anchor: 'end', a: tipA });
    if (yl) S.label(a.x - 10, a.y - L * 1.1, yl, { size: L, anchor: 'start', a: tipA });
  }
  const dot = (S, x, y, r, col, q) => S.circle(x, y, r * (0.5 + 0.5 * q), { c: 'ink', fc: col, fill: 'solid', w: 3, a: Math.min(1, q * 1.6) });

  const DRAW = {
    scatter(S, box, d, g, on, mark, L, main) {
      const pad = { l: L * 2.4, b: L * 1.5 + (d.xl ? L * 1.3 : 0), t: d.yl ? L * 1.9 : 24, r: 24 };
      const a = { x: box.x + pad.l, y: box.y + pad.t, w: box.w - pad.l - pad.r, h: box.h - pad.t - pad.b };
      const k = 0.86 * Math.min(a.w / (g.xr[1] - g.xr[0] || 1), a.h / (g.yr[1] - g.yr[0] || 1)); // one scale for x and y
      const px = (v) => a.x + a.w / 2 + (v - (g.xr[0] + g.xr[1]) / 2) * k;
      const py = (v) => a.y + a.h / 2 - (v - (g.yr[0] + g.yr[1]) / 2) * k;
      on('axes', (p) => axes(S, a, p, L, g, px, py, d.xl, d.yl));
      const order = d.points.map((_, i) => i).sort((i, j) => d.points[i][0] - d.points[j][0]);
      const pts = (name, sel, col) => on(name, (p) => {
        const idx = order.filter(sel);
        idx.forEach((i, r) => dot(S, px(d.points[i][0]), py(d.points[i][1]), 18, col, Math.max(0, Math.min(1, p * idx.length - r))));
        if (idx.length) mark(name, px(d.points[idx[0]][0]) - 36, py(d.points[idx[0]][1]) - 56);   // by its first point
      });
      if (d.groups) { pts('g0', (i) => d.groups[i] === 0, main); pts('g1', (i) => d.groups[i] === 1, main === 'c1' ? 'c2' : 'c1'); } else pts('points', () => true, main);
      on('trend', (p) => {
        const [x0, x1] = g.xr, f = (x) => g.fit[0] + g.fit[1] * x;
        S.line(px(x0), py(f(x0)), px(x1), py(f(x1)), { c: 'c3', w: 'hero', draw: p });
        const len = Math.hypot(px(x1) - px(x0), py(f(x1)) - py(f(x0))) || 1;   // just past the trend's end
        mark('trend', px(x1) + (px(x1) - px(x0)) * 60 / len, py(f(x1)) + (py(f(x1)) - py(f(x0))) * 60 / len);
      });
    },
    line(S, box, d, g, on, mark, L, main) {
      const nameW = Math.max(...d.series.map((s) => s.name.length)) * 0.68 * L + 56;
      const pad = { l: L * 2.4, b: L * 1.5 + (d.xl ? L * 1.3 : 0), t: d.yl ? L * 1.9 : 30, r: nameW + 80 };
      const a = { x: box.x + pad.l, y: box.y + pad.t, w: box.w - pad.l - pad.r, h: box.h - pad.t - pad.b };
      const yspan = g.yr[1] - g.yr[0] || 1, y0 = g.yr[0] - 0.08 * yspan, y1 = g.yr[1] + 0.08 * yspan;
      const px = (v) => a.x + ((v - g.xr[0]) / (g.xr[1] - g.xr[0] || 1)) * a.w;
      const py = (v) => a.y + a.h - ((v - y0) / (y1 - y0)) * a.h;
      on('axes', (p) => axes(S, a, p, L, g, px, py, d.xl, d.yl));
      const cols = [main, main === 'c1' ? 'c2' : 'c1', 'cat4'];   // cat4: a third series parts from c2 by lightness
      // End labels: at the line ends, pushed apart so they never touch.
      const ends = d.series.map((s, i) => ({ i, y: py(s.y[s.y.length - 1]) })).sort((u, v) => u.y - v.y);
      ends.forEach((e, j) => { e.ly = Math.max(e.y, j ? ends[j - 1].ly + L * 1.15 : a.y + L * 0.5); });
      const over = ends.length ? ends[ends.length - 1].ly - (a.y + a.h - L * 0.5) : 0;
      if (over > 0) ends.forEach((e) => { e.ly -= over; });
      ends.forEach((e) => {
        const s = d.series[e.i];
        on('s' + e.i, (p) => {
          const pts = g.x.map((xv, j) => [px(xv), py(s.y[j])]);
          S.path(pts, { c: cols[e.i], w: 'hero', draw: p });
          const q = Math.max(0, p * 4 - 3);
          if (q > 0) {
            const [ex, ey] = pts[pts.length - 1];
            dot(S, ex, ey, 12, cols[e.i], q);
            const lb = S.label(ex + 30, e.ly, s.name, { size: L, c: cols[e.i], anchor: 'start', a: q });
            mark('s' + e.i, lb.x + lb.w + 46, e.ly);                                       // after its name
          }
        });
      });
    },
    bar(S, box, d, g, on, mark, L, main, mf, liveOf) {
      const n = d.bars.length, aH = box.h - 40, rowH = Math.min(aH / n, Math.max(180, box.h * 0.34)), bh = Math.min(rowH * 0.64, Math.max(110, box.h * 0.2));
      const maxC = Math.max(...d.bars.map((b) => b.name.length)), dec = decOf(d.bars.map((b) => b.value)), maxV = Math.max(...d.bars.map((b) => b.value.toFixed(dec).length));
      const BL = Math.max(mf, Math.min(72, Math.round(rowH * 0.45), Math.floor((box.w * 0.36 - 36) / (0.68 * maxC))));
      const VL = Math.max(mf, Math.min(82, Math.round(rowH * 0.52), Math.floor((box.w * 0.2 - 30) / (0.56 * maxV))));
      const nameW = maxC * 0.68 * BL + 36, a = { x: box.x + nameW, w: Math.max(40, box.w - nameW - maxV * 0.56 * VL - 34) }, top = box.y + 20 + (aH - rowH * n) / 2;
      S.line(a.x, top - 12, a.x, top + rowH * n + 12, { w: 'mark' });
      d.bars.forEach((b, i) => {
        const cy = top + rowH * (i + 0.5);
        S.label(a.x - 24, cy, b.name, { size: BL, anchor: 'end', live: liveOf ? liveOf('b' + i) : undefined });
        on('b' + i, (p) => {
          const w = a.w * (b.value / g.max) * (1 - Math.pow(1 - p, 3));
          if (w > 3) S.rect(a.x, cy - bh / 2, w, bh, { c: 'ink', fc: main, fill: 'shade', w: 'mark', r: 6 });
          if (p > 0.6) S.val('v' + i, a.x + w + 22, cy, { size: VL, anchor: 'start', a: (p - 0.6) / 0.4 });
        });
      });
    },
    projections(S, box, d, g, on, mark, L, main) {
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2, u = g.u;
      const k = Math.min((box.w / 2 - 54) / g.ext[0], (box.h / 2 - 54) / g.ext[1]);   // one scale, fills the box inside >= 16 px margin
      const half = Math.min(Math.abs(u[0]) > 1e-9 ? (box.w / 2 - 16) / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-9 ? (box.h / 2 - 16) / Math.abs(u[1]) : 1e9) - 16;
      const P = (pt) => [cx + (pt[0] - g.c[0]) * k, cy - (pt[1] - g.c[1]) * k]; const U = (t) => [cx + u[0] * t, cy - u[1] * t]; // U: t px along the axis
      const sg = u[1] < -1e-9 ? -1 : 1;              // +sg = the upper end of the axis on screen
      let nx = -u[1] * sg, ny = -u[0] * sg;          // screen normal of the axis, flipped to point up
      if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
      const off = (q, s) => [q[0] + nx * s, q[1] + ny * s], feet = g.proj.map((v) => U(v * k));
      const side = d.points.map((pt) => { const q = P(pt); return (q[0] - cx) * nx + (q[1] - cy) * ny; });
      const marks = { axis: off(U(sg * (half - 70)), -58), spread: off(U(-sg * g.sd * k), -62), cloud: off(P(d.points[side.indexOf(Math.max(...side))]), 58) };
      on('drops', (p) => d.points.forEach((pt, i) => S.line(...P(pt), ...feet[i], { c: 'mute', w: 'guide', dash: true, draw: p })));
      on('axis', (p) => {
        S.line(...U(-half), ...U(half), { c: 'c4', w: 'hero', draw: p });
        // The angle sits beside the upper end of the axis, in the nearest place clear of the axis, the drop
        // lines, the points and their feet.
        const aw = L * 2.4, pts = d.points.map((pt) => P(pt));
        const spot = Ink.spot({ at: U(sg * (half - 70)), w: aw, h: L, dirs: [[nx, ny], [-nx, -ny]], r: 56,
          lines: [[...U(-half), ...U(half)], ...pts.map((q, i) => [q[0], q[1], feet[i][0], feet[i][1]])],
          boxes: [...pts.map((q) => ({ x: q[0] - 20, y: q[1] - 20, w: 40, h: 40 })), ...feet.map((q) => ({ x: q[0] - 14, y: q[1] - 14, w: 28, h: 28 })),
            ...Object.values(marks).map((q) => ({ x: q[0] - 38, y: q[1] - 38, w: 76, h: 76 }))], within: { x: box.x + 16, y: box.y + 16, w: box.w - 32, h: box.h - 32 } }) || off(U(sg * (half - 70)), 56);
        S.val('angle', spot[0], spot[1], { size: L, c: 'c4', a: p });
        mark('axis', ...marks.axis);
      });
      on('spread', (p) => {
        const w = g.sd * k * (1 - Math.pow(1 - p, 3));
        if (w > 1) S.g({ x: cx, y: cy, rot: -Math.atan2(u[1], u[0]) * 180 / Math.PI }, () => S.rect(-w, -16, 2 * w, 32, { c: 'c3', fc: 'c3', fill: 'shade', w: 'mark', r: 8 }));
        mark('spread', ...marks.spread);
      });
      on('proj', (p) => feet.forEach((f, i) => dot(S, f[0], f[1], 12, 'c3', Math.max(0, Math.min(1, p * feet.length - i)))));
      on('cloud', (p) => {
        d.points.forEach((pt, i) => dot(S, ...P(pt), 18, main, Math.max(0, Math.min(1, p * d.points.length - i))));
        mark('cloud', ...marks.cloud);   // beyond the point farthest up
      });
    },
  };

  Ink.form('plot', {
    ops: ['relate', 'compare', 'distribute', 'sequence'], inputs: ['points', 'series', 'groups'],
    use: 'points, lines or bars on felt axes, the numbers taken from the data',
    not: 'more than 3 lines, more than 8 bars, or when the table itself is the point',
    variants: {
      scatter: { use: 'two measures per thing: is there a trend (r)' },
      line: { use: 'up to 3 values changing along x; names sit at the line ends' },
      bar: { use: 'up to 8 named amounts; length is the quantity' },
      projections: { use: 'points dropped onto a candidate axis: how much spread it keeps' },
    },
    schema: (variant) => SCHEMA[variant],
    params: { angle: { min: -90, max: 90, default: 0, unit: '°', dec: 0 } },
    example: { variant: 'projections', data: { points: [[-2.1, -1.6], [-1.4, -1.5], [-1.1, -0.4], [-0.5, -0.8], [-0.2, 0.3], [0.3, 0.1], [0.6, 1.0], [1.1, 0.6], [1.5, 1.6], [2.0, 1.4]] }, params: { angle: 45 } },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, items = c.items, n = items.length;
      const L = Math.max(44, fig.ctx.minFont, Math.min(58, Math.round(Math.min(box.w, box.h) * 0.066)));
      const main = state.role === 'b' ? 'c2' : 'c1';
      const liveOf = (name) => {
        const i = items.indexOf(name);
        if (i < 0) return undefined;
        const hit = state.focus != null && (state.focus === name || state.focus === i);
        return hit ? (state.liveP != null ? state.liveP : 1) : undefined;
      };
      const on = (name, fn) => {
        const i = items.indexOf(name), p = Ink.itemP(state.reveal, i, n);
        if (i < 0 || p <= 0) return;
        S.g({ live: liveOf(name) }, () => fn(p));
      };
      const mark = (name, x, y) => { if (state.mark) state.mark(items.indexOf(name), x, y); };
      DRAW[state.variant](S, box, state.data, c.geom, on, mark, L, main, fig.ctx.minFont, liveOf);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
