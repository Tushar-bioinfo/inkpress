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
  function axes(S, a, p, L, g, px, py, xl, yl, bm) {
    const tkLen = Math.round(bm.lerp(6, 10)), ytGap = Math.round(bm.lerp(14, 22));
    S.line(a.x, a.y + a.h, a.x + a.w, a.y + a.h, { w: bm.w('mark'), draw: p, axis: true });
    S.line(a.x, a.y + a.h, a.x, a.y, { w: bm.w('mark'), draw: p, axis: true });
    for (const t of g.xt) {
      S.line(px(t.v), a.y + a.h - tkLen, px(t.v), a.y + a.h + tkLen, { w: bm.w('guide'), a: p });
      S.val(t.id, px(t.v), a.y + a.h + L * 0.95, { size: L, c: 'mute', a: p });
    }
    for (const t of g.yt) {
      S.line(a.x - tkLen, py(t.v), a.x + tkLen, py(t.v), { w: bm.w('guide'), a: p });
      S.val(t.id, a.x - ytGap, py(t.v), { size: L, c: 'mute', anchor: 'end', a: p });
    }
    const tipA = Math.max(0, Math.min(1, (p - 0.90) / 0.10));
    if (xl) S.label(a.x + a.w, a.y + a.h + L * 2.1, xl, { size: L, anchor: 'end', a: tipA });
    if (yl) S.label(a.x - tkLen, a.y - L * 1.1, yl, { size: L, anchor: 'start', a: tipA });
  }
  const dot = (S, x, y, r, col, q) => S.circle(x, y, r * (0.5 + 0.5 * q), { c: 'ink', fc: col, fill: 'solid', w: 3, a: Math.min(1, q * 1.6) });
  // V5: data points are riso pips (crayon body + 4B outline), never a flat disc; stand-in S without pip keeps dot().
  const has = (S, k) => S && typeof S[k] === 'function';
  const pip = (S, x, y, r, col, q, seed) => {
    if (!(q > 0)) return;
    if (has(S, 'pip')) S.pip(x, y, r * (0.6 + 0.4 * q), { c: col, a: Math.min(1, q * 1.6), seed });
    else dot(S, x, y, r, col, q);
  };
  function rrPts(x, y, w, h, r) {
    const q = Math.max(0.5, Math.min(r, w / 2, h / 2)), out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const t = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); } };
    arc(x + w - q, y + q, -90); arc(x + w - q, y + h - q, 0); arc(x + q, y + h - q, 90); arc(x + q, y + q, 180);
    return out;
  }

  const DRAW = {
    scatter(S, box, d, g, on, mark, L, main, mf, liveOf, bm) {
      const pad = { l: L * 2.4, b: L * 1.5 + (d.xl ? L * 1.3 : 0), t: d.yl ? L * 1.9 : bm.pad(24), r: bm.pad(24) };
      const a = { x: box.x + pad.l, y: box.y + pad.t, w: box.w - pad.l - pad.r, h: box.h - pad.t - pad.b };
      const k = 0.86 * Math.min(a.w / (g.xr[1] - g.xr[0] || 1), a.h / (g.yr[1] - g.yr[0] || 1)); // one scale for x and y
      const px = (v) => a.x + a.w / 2 + (v - (g.xr[0] + g.xr[1]) / 2) * k;
      const py = (v) => a.y + a.h / 2 - (v - (g.yr[0] + g.yr[1]) / 2) * k;
      on('axes', (p) => axes(S, a, p, L, g, px, py, d.xl, d.yl, bm));
      const rPt = bm.pip(17), mOffX = Math.round(bm.lerp(24, 36)), mOffY = Math.round(bm.lerp(38, 56));
      const order = d.points.map((_, i) => i).sort((i, j) => d.points[i][0] - d.points[j][0]);
      const pts = (name, sel, col) => on(name, (p) => {
        const idx = order.filter(sel);
        idx.forEach((i, r) => pip(S, px(d.points[i][0]), py(d.points[i][1]), rPt, col, Math.max(0, Math.min(1, p * idx.length - r)), 60 + i));
        if (idx.length) mark(name, px(d.points[idx[0]][0]) - mOffX, py(d.points[idx[0]][1]) - mOffY);   // by its first point
      });
      if (d.groups) { pts('g0', (i) => d.groups[i] === 0, main); pts('g1', (i) => d.groups[i] === 1, main === 'c1' ? 'c2' : 'c1'); } else pts('points', () => true, main);
      on('trend', (p) => {
        const [x0, x1] = g.xr, f = (x) => g.fit[0] + g.fit[1] * x;
        S.line(px(x0), py(f(x0)), px(x1), py(f(x1)), { c: 'c3', w: bm.w('hero'), draw: p });
        const len = Math.hypot(px(x1) - px(x0), py(f(x1)) - py(f(x0))) || 1, tipD = Math.round(bm.lerp(40, 60));   // just past the trend's end
        mark('trend', px(x1) + (px(x1) - px(x0)) * tipD / len, py(f(x1)) + (py(f(x1)) - py(f(x0))) * tipD / len);
      });
    },
    line(S, box, d, g, on, mark, L, main, mf, liveOf, bm) {
      const nameW = Math.max(...d.series.map((s) => s.name.length)) * 0.68 * L + Math.round(bm.lerp(36, 56));
      const pad = { l: L * 2.4, b: L * 1.5 + (d.xl ? L * 1.3 : 0), t: d.yl ? L * 1.9 : bm.pad(30), r: nameW + bm.pad(80) };
      const a = { x: box.x + pad.l, y: box.y + pad.t, w: box.w - pad.l - pad.r, h: box.h - pad.t - pad.b };
      const yspan = g.yr[1] - g.yr[0] || 1, y0 = g.yr[0] - 0.08 * yspan, y1 = g.yr[1] + 0.08 * yspan;
      const px = (v) => a.x + ((v - g.xr[0]) / (g.xr[1] - g.xr[0] || 1)) * a.w;
      const py = (v) => a.y + a.h - ((v - y0) / (y1 - y0)) * a.h;
      on('axes', (p) => axes(S, a, p, L, g, px, py, d.xl, d.yl, bm));
      const cols = [main, main === 'c1' ? 'c2' : 'c1', 'cat4'];   // cat4: a third series parts from c2 by lightness
      const rEnd = bm.pip(12), endGap = Math.round(bm.lerp(18, 30)), mkGap = Math.round(bm.lerp(32, 46));
      // End labels: at the line ends, pushed apart so they never touch.
      const ends = d.series.map((s, i) => ({ i, y: py(s.y[s.y.length - 1]) })).sort((u, v) => u.y - v.y);
      ends.forEach((e, j) => { e.ly = Math.max(e.y, j ? ends[j - 1].ly + L * 1.15 : a.y + L * 0.5); });
      const over = ends.length ? ends[ends.length - 1].ly - (a.y + a.h - L * 0.5) : 0;
      if (over > 0) ends.forEach((e) => { e.ly -= over; });
      ends.forEach((e) => {
        const s = d.series[e.i];
        on('s' + e.i, (p) => {
          const pts = g.x.map((xv, j) => [px(xv), py(s.y[j])]);
          S.path(pts, { c: cols[e.i], w: bm.w('hero'), draw: p });
          const q = Math.max(0, p * 4 - 3);
          if (q > 0) {
            const [ex, ey] = pts[pts.length - 1];
            pip(S, ex, ey, rEnd, cols[e.i], q, 40 + e.i);
            const lb = S.label(ex + endGap, e.ly, s.name, { size: L, c: cols[e.i], anchor: 'start', a: q });
            mark('s' + e.i, lb.x + lb.w + mkGap, e.ly);                                       // after its name
          }
        });
      });
    },
    bar(S, box, d, g, on, mark, L, main, mf, liveOf, bm) {
      const n = d.bars.length, dec = decOf(d.bars.map((b) => b.value));
      const maxC = Math.max(...d.bars.map((b) => b.name.length)), maxV = Math.max(...d.bars.map((b) => b.value.toFixed(dec).length));
      // V5 pick: vertical 4B crayon columns on a felt baseline, value above, name below. Falls back to horizontal
      // rows when a name or a value cannot sit under / over its column at >= minFont.
      const padX = Math.max(bm.pad(40), L * 1.1), slot = (box.w - 2 * padX) / n;
      // a name is ~0.7 em per capital; two neighbouring names keep >= 1.1 em between them (lint nameGap is 1.0 em)
      const BLv = Math.min(52, Math.floor(slot / (0.7 * maxC + 1.1)));
      const VLv = Math.min(60, Math.floor((slot - 12) / (0.58 * maxV)));
      if (BLv >= mf && VLv >= mf && box.h >= Math.round(bm.lerp(280, 360))) {
        const BL = Math.max(mf, BLv), VL = Math.max(mf, VLv);
        const x0 = box.x + padX, bw = Math.min(slot * 0.66, 200);
        // V5 W5 proportions: the tallest column is at most 2.6 x its width (no skyscrapers in a tall slot); the
        // value row, columns and name row are centred in the box and the card hugs them (bm.fit, from draw()).
        const rowsH = BL * 1.7 + 16 + VL * 1.5 + 24, colH = Math.min(box.h - rowsH, 2.6 * bw), y0 = box.y + (box.h - colH - rowsH) / 2;
        const top = y0 + VL * 1.5 + 24, base = top + colH;
        if (bm.fit) bm.fit({ y: y0, h: colH + rowsH });
        S.line(x0 - 14, base, x0 + n * slot + 8, base, { w: bm.w('mark'), axis: true });
        S.line(x0 - 14, top - 16, x0 - 14, base, { w: bm.w('mark'), axis: true });
        d.bars.forEach((b, i) => {
          const cx = x0 + (i + 0.5) * slot, lv = liveOf ? liveOf('b' + i) : undefined;
          S.label(cx, base + BL * 0.95, b.name, { size: BL, live: lv });
          on('b' + i, (p) => {
            const h = (base - top) * (b.value / g.max) * (1 - Math.pow(1 - p, 3));
            if (h > 3) S.rect(cx - bw / 2, base - h, bw, h, { pen: '4b', fill: 'crayon', c: 'ink', fc: main, w: bm.w('mark'), r: 6 });
            if (p > 0.6) S.val('v' + i, cx, base - h - VL * 0.78, { size: VL, a: (p - 0.6) / 0.4 });
          });
        });
        return;
      }
      if (bm.fit) bm.fit(null);   // horizontal rows fill the box: full-slot card
      const aH = box.h - bm.pad(40), rowH = Math.min(aH / n, Math.max(180, box.h * 0.34)), bh = Math.min(rowH * 0.64, Math.max(110, box.h * 0.2));
      const BL = Math.max(mf, Math.min(72, Math.round(rowH * 0.45), Math.floor((box.w * 0.36 - 36) / (0.68 * maxC))));
      const VL = Math.max(mf, Math.min(82, Math.round(rowH * 0.52), Math.floor((box.w * 0.2 - 30) / (0.56 * maxV))));
      const nameGap = Math.round(bm.lerp(16, 24)), valGap = Math.round(bm.lerp(14, 22));
      const nameW = maxC * 0.68 * BL + bm.pad(36), a = { x: box.x + nameW, w: Math.max(40, box.w - nameW - maxV * 0.56 * VL - bm.pad(34)) }, top = box.y + bm.pad(20) + (aH - rowH * n) / 2;
      S.line(a.x, top - 12, a.x, top + rowH * n + 12, { w: bm.w('mark'), axis: true });
      d.bars.forEach((b, i) => {
        const cy = top + rowH * (i + 0.5);
        S.label(a.x - nameGap, cy, b.name, { size: BL, anchor: 'end', live: liveOf ? liveOf('b' + i) : undefined });
        on('b' + i, (p) => {
          const w = a.w * (b.value / g.max) * (1 - Math.pow(1 - p, 3));
          if (w > 3) {
            if (has(S, 'bar')) S.bar(a.x + 4, cy - bh / 2, w, bh, 1, { c: main, ticks: false });
            else S.rect(a.x, cy - bh / 2, w, bh, { c: 'ink', fc: main, fill: 'shade', w: bm.w('mark'), r: 6 });
          }
          if (p > 0.6) S.val('v' + i, a.x + w + valGap, cy, { size: VL, anchor: 'start', a: (p - 0.6) / 0.4 });
        });
      });
    },
    projections(S, box, d, g, on, mark, L, main, mf, liveOf, bm) {
      // V5 pick: pip cloud, dashed drops onto the candidate axis, and a rug ruler under the plot where the feet are
      // laid flat; the +-sd spread band sits on the ruler (C1 glow while it is the live focus). Scale every glyph and
      // spacing via bm (Ink.boxMetrics) so small multi-up panels breathe without crowding or dot collisions.
      const rulerH = Math.min(Math.round(box.h * 0.20), Math.round(bm.lerp(56, 96)));
      // V5 W5 proportions: the rug ruler gets its own bottom margin and a gap above it, so it never sits on the 4B edge.
      const rulerBot = Math.round(bm.lerp(14, 30)), rulerGap = Math.round(bm.lerp(6, 14));
      const pb = { x: box.x, y: box.y, w: box.w, h: Math.max(120, box.h - rulerH - rulerBot - rulerGap) };
      const rPt = bm.pip(16), rFt = bm.pip(10);
      const plotPad = Math.round(bm.lerp(24, 54)), axisInset = Math.round(bm.lerp(10, 16));
      const wHero = bm.w('hero'), wMark = bm.w('mark'), wGuide = bm.w('guide');
      const cx = pb.x + pb.w / 2, cy = pb.y + pb.h / 2, u = g.u;
      const k = Math.min((pb.w / 2 - plotPad) / g.ext[0], (pb.h / 2 - plotPad) / g.ext[1]);
      const half = Math.min(Math.abs(u[0]) > 1e-9 ? (pb.w / 2 - axisInset) / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-9 ? (pb.h / 2 - axisInset) / Math.abs(u[1]) : 1e9) - axisInset;
      const P = (pt) => [cx + (pt[0] - g.c[0]) * k, cy - (pt[1] - g.c[1]) * k]; const U = (t) => [cx + u[0] * t, cy - u[1] * t]; // U: t px along the axis
      const sg = u[1] < -1e-9 ? -1 : 1;              // +sg = the upper end of the axis on screen
      let nx = -u[1] * sg, ny = -u[0] * sg;          // screen normal of the axis, flipped to point up
      if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
      const off = (q, s) => [q[0] + nx * s, q[1] + ny * s], feet = g.proj.map((v) => U(v * k));
      // the ruler: same scale as the plot unless the feet would run past the box
      const ry = box.y + box.h - rulerBot - rulerH / 2, maxP = Math.max(1e-9, ...g.proj.map(Math.abs));
      const rulerPadX = Math.round(bm.lerp(28, 70)), rulerTail = Math.round(bm.lerp(10, 24)), tickHalf = Math.round(bm.lerp(8, 14));
      const spreadH = Math.round(bm.lerp(24, 44)), spreadR = Math.round(spreadH * 0.42);
      const rk = Math.min(k, Math.max(10, box.w / 2 - rulerPadX) / maxP), rx0 = cx - maxP * rk - rulerTail, rx1 = cx + maxP * rk + rulerTail;
      const side = d.points.map((pt) => { const q = P(pt); return (q[0] - cx) * nx + (q[1] - cy) * ny; });
      const mkOff = Math.round(bm.lerp(36, 58)), tipOff = Math.round(bm.lerp(42, 70));
      const marks = { axis: off(U(sg * (half - tipOff)), -mkOff), spread: [cx - g.sd * rk - Math.round(bm.lerp(26, 44)), ry - Math.round(bm.lerp(26, 40))], cloud: off(P(d.points[side.indexOf(Math.max(...side))]), mkOff) };
      on('drops', (p) => d.points.forEach((pt, i) => S.line(...P(pt), ...feet[i], { c: 'mute', w: wGuide, dash: true, draw: p })));
      on('axis', (p) => {
        S.line(...U(-half), ...U(half), { c: 'c4', w: wHero, draw: p });
        // The angle sits on a compact c4 chip in open air: upper axis end -> lower axis end -> clearest box corner.
        const angVal = bm.angle != null ? bm.angle : Math.round(Math.atan2(u[1], u[0]) * 180 / Math.PI);
        const angStr = String(angVal) + '°';
        const tagPadX = bm.tagPadX, tagPadY = bm.tagPadY;
        const textW = Math.max(L * 1.3, angStr.length * 0.56 * L), textH = L * 0.92;
        const aw = textW + 2 * tagPadX, ah = textH + 2 * tagPadY;
        const pts = d.points.map((pt) => P(pt));
        const dotR = rPt + 20, footR = rFt + 12;   // V5 W5: the angle chip keeps clear air from pips
        const avoidBoxes = [
          ...pts.map((q) => ({ x: q[0] - dotR, y: q[1] - dotR, w: 2 * dotR, h: 2 * dotR })),
          ...feet.map((q) => ({ x: q[0] - footR, y: q[1] - footR, w: 2 * footR, h: 2 * footR })),
          ...(bm.showMarks ? Object.values(marks).map((q) => ({ x: q[0] - 38, y: q[1] - 38, w: 76, h: 76 })) : []),
        ];
        const axLines = [[...U(-half), ...U(half)], ...pts.map((q, i) => [q[0], q[1], feet[i][0], feet[i][1]])];
        const within = { x: pb.x + 8, y: pb.y + 8, w: Math.max(aw + 8, pb.w - 16), h: Math.max(ah + 8, pb.h - 16) };
        const rSpot = Math.round(bm.lerp(34, 56));
        const findSpot = (at) => (typeof Ink.spot === 'function' ? Ink.spot({
          at, w: aw, h: ah, dirs: [[nx, ny], [-nx, -ny]], r: rSpot, gap: 16, lines: axLines, boxes: avoidBoxes, within,
        }) : null);
        let spot = findSpot(U(sg * (half - tipOff))) || findSpot(U(-sg * (half - tipOff)));
        if (!spot) {
          const [ax0, ax1] = [U(-half), U(half)];
          const segDist = (px, py, x0, y0, x1, y1) => {
            const vx = x1 - x0, vy = y1 - y0, l2 = vx * vx + vy * vy || 1;
            const t = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / l2));
            return Math.hypot(px - (x0 + t * vx), py - (y0 + t * vy));
          };
          const corners = [
            [within.x + aw / 2 + 4, within.y + ah / 2 + 4],
            [within.x + within.w - aw / 2 - 4, within.y + ah / 2 + 4],
            [within.x + within.w - aw / 2 - 4, within.y + within.h - ah / 2 - 4],
            [within.x + aw / 2 + 4, within.y + within.h - ah / 2 - 4],
          ];
          const score = (c) => Math.min(
            ...pts.map((q) => Math.hypot(c[0] - q[0], c[1] - q[1]) - dotR - Math.min(aw, ah) * 0.45),
            segDist(c[0], c[1], ax0[0], ax0[1], ax1[0], ax1[1]) - Math.min(aw, ah) * 0.5,
          );
          spot = corners.reduce((best, c) => (score(c) > score(best) ? c : best), corners[0]);
        }
        if (has(S, 'tagBody')) S.tagBody({ x: spot[0] - textW / 2, y: spot[1] - textH / 2, w: textW, h: textH }, { c: 'c4', padX: tagPadX, padY: tagPadY, a: p, live: 0 });
        S.val('angle', spot[0], spot[1], { size: L, c: has(S, 'tagBody') ? 'ink' : 'c4', a: p });
        mark('axis', ...marks.axis);
      });
      on('spread', (p) => {
        const w = g.sd * rk * (1 - Math.pow(1 - p, 3));
        if (w > 1) {
          const bx = { x: cx - w, y: ry - spreadH / 2, w: 2 * w, h: spreadH, r: spreadR };
          if (has(S, 'crayon')) S.crayon(rrPts(bx.x, bx.y, bx.w, bx.h, spreadR), { c: 'c3', wash: true, seed: 13 });
          else S.rect(bx.x, bx.y, bx.w, bx.h, { c: 'c3', w: wMark, r: spreadR });
          const lv = liveOf ? liveOf('spread') : 0;
          if (lv > 0 && has(S, 'focusGlow')) S.focusGlow(bx, { tok: 'c3', live: lv });
        }
        mark('spread', ...marks.spread);
      });
      on('proj', (p) => {
        S.line(rx0, ry, rx1, ry, { w: wMark, draw: p, axis: true });
        S.line(cx, ry - tickHalf, cx, ry + tickHalf, { w: wGuide, a: p });
        feet.forEach((f, i) => {
          const q = Math.max(0, Math.min(1, p * feet.length - i));
          pip(S, f[0], f[1], rFt, 'c3', q, 110 + i);
          pip(S, cx + g.proj[i] * rk, ry, rFt, 'c3', q, 130 + i);
        });
      });
      on('cloud', (p) => {
        d.points.forEach((pt, i) => pip(S, ...P(pt), rPt, main, Math.max(0, Math.min(1, p * d.points.length - i)), 90 + i));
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
    // V5 W5 proportions: bars alone on the stage get a wider 1400 px solo hero (engine/story.js, Ink.slots).
    soloW: (data, variant) => (variant === 'bar' ? 1400 : null),
    params: { angle: { min: -90, max: 90, default: 0, unit: '°', dec: 0 } },
    example: { variant: 'projections', data: { points: [[-2.1, -1.6], [-1.4, -1.5], [-1.1, -0.4], [-0.5, -0.8], [-0.2, 0.3], [0.3, 0.1], [0.6, 1.0], [1.1, 0.6], [1.5, 1.6], [2.0, 1.4]] }, params: { angle: 45 } },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, items = c.items, n = items.length;
      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : {
        sc: 1, mf: fig.ctx.minFont, L: Math.max(44, fig.ctx.minFont, Math.min(58, Math.round(Math.min(box.w, box.h) * 0.066))),
        lerp: (_a, b) => b, pip: (r) => r, pad: (p) => p, w: (k) => k, tagPadX: 22, tagPadY: 10,
      };
      bm.angle = c.nums && c.nums.angle ? Math.round(Number(c.nums.angle.value)) : null;
      const L = bm.L;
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
      // V5: scatter and projections are never circled in the static frame (no 1-2-3 badges); a focused call
      // (follow-one, part boxes) still gets its spot.
      const quiet = state.variant === 'scatter' || state.variant === 'projections';
      bm.showMarks = Boolean(state.mark && (!quiet || state.focus != null));
      const mark = (name, x, y) => { if (bm.showMarks) state.mark(items.indexOf(name), x, y); };
      // V4 lock: every plot stands on Soft Pastel stock (plate shadow + stock + soft 4B edges), never bare
      // axes on the oil-pastel plate. The axes are drawn from the first frame (reveal 0), so the stock is too.
      const ground = 1;
      let drawBox = box;
      bm.fit = null;
      if (typeof S.plotBox === 'function' && ground > 0.002) {
        const safe = fig.ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
        const gx = Math.max(box.x + 10, safe + 24);
        const gy = Math.max(box.y + 10, safe + 24);
        const gx2 = Math.min(box.x + box.w - 18, Ink.tokens.stage.w - safe - 32);
        const gy2 = Math.min(box.y + box.h - 18, Ink.tokens.stage.h - safe - 32);
        if (gx2 > gx + 40 && gy2 > gy + 40) {
          const ins = Math.round(bm.lerp(10, 14));
          if (state.variant === 'bar') {
            // V5 W5 proportions: the card keeps the slot's width (form.soloW gives plot/bar a 1400 px solo hero); its
            // height is set by the columns: DRAW.bar calls bm.fit({ y, h }) before any ink, or bm.fit(null) for the
            // full-slot card of the horizontal fallback. A ~2:1 card instead of a near-square slab.
            const cw = gx2 - gx;
            drawBox = { x: gx + ins, y: gy + ins, w: cw - 2 * ins, h: gy2 - gy - 2 * ins };
            bm.fit = (q) => {
              const b = q ? { x: gx, y: q.y - ins, w: cw, h: q.h + 2 * ins } : { x: gx, y: gy, w: cw, h: gy2 - gy };
              S.plotBox(b.x, b.y, b.w, b.h, { a: ground });
            };
          } else {
            S.plotBox(gx, gy, gx2 - gx, gy2 - gy, { a: ground });
            if (state.variant === 'projections') drawBox = { x: gx + ins, y: gy + ins, w: gx2 - gx - 2 * ins, h: gy2 - gy - 2 * ins };
          }
        }
      }
      DRAW[state.variant](S, drawBox, state.data, c.geom, on, mark, L, main, fig.ctx.minFont, liveOf, bm);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
