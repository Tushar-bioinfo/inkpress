(function (global) { // vectors: arrows from the origin on a felt plane (equal x and y scale, few big ticks).
  'use strict';
  const Ink = global.Ink;
  const NUM = { type: 'number', min: -100, max: 100 };
  const VEC = { type: 'object', req: { name: { type: 'string', max: 8 }, v: { type: 'array', of: NUM, min: 2, max: 2 } } };
  const M2 = { type: 'array', min: 2, max: 2, of: { type: 'array', of: { type: 'number', min: -10, max: 10 }, min: 2, max: 2 } };
  const schema = (variant) => ({
    type: 'object',
    req: { vectors: { type: 'array', of: VEC, min: variant === 'add' || variant === 'project' ? 2 : 1, max: 4 }, ...(variant === 'transform' ? { m: M2 } : {}) },
  });
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  const blend = (m, k) => [[1 - k + k * m[0][0], k * m[0][1]], [k * m[1][0], 1 - k + k * m[1][1]]];
  const apply = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
  // A round tick step: the smallest 1-2-5 step giving at most 3 ticks on the longer positive half-axis.
  function step(ext) {
    for (let e = Math.floor(Math.log10(Math.max(ext, 1e-6))) - 1; ; e++) for (const q of [1, 2, 5]) { const s = q * 10 ** e; if (ext / s <= 3) return s; }
  }

  function compute(data, params, variant) {
    const V = data.vectors.map((o) => o.v), nums = {}, geom = {};
    const out = { nums, readout: null, readoutLabel: null, steps: [], broken: false, items: V.map((_, i) => 'v' + i), geom };
    let pts = V.slice();
    if (variant === 'add') {
      const s = [V[0][0] + V[1][0], V[0][1] + V[1][1]], dec = decOf([...V[0], ...V[1]]);
      nums.sumx = { value: s[0], dec, shown: true };
      nums.sumy = { value: s[1], dec, shown: true };
      geom.sum = s; pts.push(s); out.items.push('sum');
    } else if (variant === 'project') {
      const [a, b] = V, bb = b[0] * b[0] + b[1] * b[1], aa = a[0] * a[0] + a[1] * a[1];
      if (bb === 0) throw new Error('data.vectors[1].v: must not be zero (nothing to project onto)');
      if (aa === 0) throw new Error('data.vectors[0].v: must not be zero (no angle to measure)');
      const dot = a[0] * b[0] + a[1] * b[1];
      nums.dot = { value: dot, dec: 2, shown: false };
      nums.cos = { value: dot / Math.sqrt(aa * bb), dec: 2, shown: true };
      geom.proj = [(dot / bb) * b[0], (dot / bb) * b[1]];
      pts.push(geom.proj); out.items.push('proj');
      out.readout = 'cos'; out.readoutLabel = '\\cos\\theta';
    } else if (variant === 'transform') {
      const k = params.k, M = blend(data.m, k), d = M[0][0] * M[1][1] - M[0][1] * M[1][0];
      nums.det = { value: d, dec: 2, shown: true };
      out.readout = 'det'; out.readoutLabel = '\\det';
      out.broken = Math.abs(d) < 0.05;
      geom.M = M;
      geom.moved = V.map((v) => apply(M, v));
      // The scale must not move with k: bound by both ends (I and m) and the unit square.
      const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
      pts = [...V, ...V.map((v) => apply(data.m, v)), ...sq, ...sq.map((v) => apply(data.m, v))];
      out.items.push('square');
    }
    const xs = pts.map((p) => p[0]).concat(0), ys = pts.map((p) => p[1]).concat(0);
    geom.xr = [Math.min(...xs), Math.max(...xs)]; geom.yr = [Math.min(...ys), Math.max(...ys)];
    const ext = Math.max(1e-6, ...xs.map(Math.abs), ...ys.map(Math.abs));
    geom.step = step(ext);
    const sd = Math.max(0, -Math.floor(Math.log10(geom.step) + 1e-9));
    nums.tick = { value: geom.step, dec: sd, shown: false };
    return out;
  }

  const isMath = (s) => /^[A-Za-z](_?[0-9])?$/.test(s);

  Ink.form('vectors', {
    ops: ['transform', 'relate', 'compare'], inputs: ['vectors', 'matrix'],
    ordered: (_data, variant) => variant === 'add',
    use: 'up to 4 arrows from the origin: add them, project one on another, or let a 2 x 2 matrix move the plane',
    not: 'more than 4 vectors, more than 2 dimensions, or values with no direction',
    variants: {
      plane: { use: 'just the arrows, named at the tip' },
      add: { use: 'the first two tip to tail; their sum lands in c3' },
      project: { use: 'the first dropped onto the second; how much of it points the same way (cos)' },
      transform: { use: 'a 2 x 2 matrix bends the grid and the arrows; det = how much area it keeps' },
    },
    schema,
    params: { k: { min: 0, max: 1, default: 1, dec: 2 } },
    example: { variant: 'add', data: { vectors: [{ name: 'a', v: [3, 1] }, { name: 'b', v: [1, 2] }] }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, g = c.geom, items = c.items, ni = items.length, d = state.data, v = state.variant;
      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : {
        sc: 1, L: Math.max(44, fig.ctx.minFont, Math.min(58, Math.round(Math.min(box.w, box.h) * 0.066))),
        lerp: (_a, b) => b, pad: (p) => p, w: (k) => k,
      };
      const L = bm.L, main = state.role === 'b' ? 'c2' : 'c1';
      const wHero = bm.w('hero'), wMark = bm.w('mark'), wGuide = bm.w('guide');
      const pad = L * bm.lerp(1.25, 2.0), aw = box.w - 2 * pad, ah = box.h - 2 * pad;
      const xs = g.xr[1] - g.xr[0] || 1, ys = g.yr[1] - g.yr[0] || 1, k = Math.min(aw / xs, ah / ys);   // one scale for x and y
      const ox = box.x + box.w / 2 - ((g.xr[0] + g.xr[1]) / 2) * k, oy = box.y + box.h / 2 + ((g.yr[0] + g.yr[1]) / 2) * k;
      const P = (p) => [ox + p[0] * k, oy - p[1] * k];
      const head = Math.min(1, state.reveal * ni * 2);
      const on = (name, fn) => {
        const i = items.indexOf(name), p = Ink.itemP(state.reveal, i, ni);
        if (i < 0 || p <= 0) return;
        const hit = state.focus != null && (state.focus === name || state.focus === i);
        S.g({ live: hit ? (state.liveP != null ? state.liveP : 1) : undefined }, () => fn(p));
      };
      const mark = (name, x, y) => { if (state.mark && !Ink.ordered(fig) && v === 'add') state.mark(items.indexOf(name), x, y); };
      const inBox = (x, y, m) => [Math.max(box.x + m, Math.min(box.x + box.w - m, x)), Math.max(box.y + m, Math.min(box.y + box.h - m, y))];
      // Names: each one goes to the nearest clear place by its arrow (Ink.spot), off every arrow, axis and edge of
      // the FINAL picture and off the names placed before it, so no name ever sits on a line.
      const MS = Math.max(fig.ctx.minFont, Math.round(L * bm.lerp(1.22, 1.45))), segs = [], taken = [], spots = {};
      const seg = (a, b) => segs.push([a[0], a[1], b[0], b[1]]);
      const sizeOf = (s) => (isMath(s) ? [MS * (/[0-9]/.test(s) ? 1.25 : 0.8), MS * 1.4] : [s.length * 0.68 * L, L]);
      const place = (key, s, at, dirs, r) => {
        const [w, h] = sizeOf(s), q = Ink.spot({ at, w, h, dirs, r, lines: segs, boxes: taken, within: box });
        spots[key] = q || inBox(at[0] + dirs[0][0] * L * 0.9, at[1] + dirs[0][1] * L * 0.9, L * 0.7);
        taken.push({ x: spots[key][0] - w / 2, y: spots[key][1] - h / 2, w, h });
      };
      const tipDirs = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [u[1], -u[0]], k = Math.SQRT1_2; return [u, n, [-n[0], -n[1]], [(u[0] + n[0]) * k, (u[1] + n[1]) * k], [(u[0] - n[0]) * k, (u[1] - n[1]) * k]]; };
      const knock = (cx, cy, w, h, a) => {
        if (!state.hatched || !(a > 0.02)) return;
        S.rect(cx - w / 2, cy - h / 2, w, h, {
          c: 'paper', fc: 'paper', fill: 'solid', w: 0, r: 10, off: false, wobble: 0,
          a: Math.max(0.95, a),
        });
      };
      const name = (key, s, col, a) => {
        const [x, y] = spots[key];
        const [w, h] = sizeOf(s);
        if (isMath(s)) {
          knock(x, y, Math.max(w, MS * 1.15) + 20, Math.max(h, MS * 1.55) + 16, a);
          S.math(x, y, '\\vec{' + s.replace(/_?([0-9])/, '_$1') + '}', { size: MS, c: col, a });
        } else {
          knock(x, y, w + 24, h + 16, a);
          S.label(x, y, s, { size: L, c: col, a });
        }
      };
      const arrow = (from, to, col, p, st) => {
        const a = P(from), b = P(to);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 4) S.arrow(a[0], a[1], b[0], b[1], { c: col, w: wHero, draw: p, ...st });
        return [a, b];
      };
      // The plane: two felt axes through the origin, a few big ticks, the last tick on each axis labelled.
      const X0 = box.x + L * 0.4, X1 = box.x + box.w - L * 0.4, Y0 = box.y + L * 0.4, Y1 = box.y + box.h - L * 0.4;
      if (v === 'transform') {
        const M = g.M, lo = Math.floor(Math.min(g.xr[0], g.yr[0])) - 1, hi = Math.ceil(Math.max(g.xr[1], g.yr[1])) + 1;
        const u = Math.max(1, Math.ceil(30 / k));
        // Each grid line is cut to the box by geometry (not only by a clip), so the measured picture stays in the box.
        const cut = (a, b) => {
          let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
          for (const [pp, q] of [[-dx, a[0] - box.x], [dx, box.x + box.w - a[0]], [-dy, a[1] - box.y], [dy, box.y + box.h - a[1]]]) {
            if (Math.abs(pp) < 1e-9) { if (q < 0) return; continue; }
            const r = q / pp;
            if (pp < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
          }
          if (t1 - t0 < 1e-6) return;
          S.line(a[0] + dx * t0, a[1] + dy * t0, a[0] + dx * t1, a[1] + dy * t1, { c: 'mute', w: wGuide, a: 0.32 * head, wobble: 0.2, isGrid: true });
        };
        S.clip(box, () => {
          for (let t = lo; t <= hi; t += u) {
            cut(P([M[0][0] * t + M[0][1] * lo, M[1][0] * t + M[1][1] * lo]), P([M[0][0] * t + M[0][1] * hi, M[1][0] * t + M[1][1] * hi]));
            cut(P([M[0][0] * lo + M[0][1] * t, M[1][0] * lo + M[1][1] * t]), P([M[0][0] * hi + M[0][1] * t, M[1][0] * hi + M[1][1] * t]));
          }
        });
      }
      S.line(X0, oy, X1, oy, { w: wMark, draw: head, c: 'ink', isAxis: true });
      S.line(ox, Y1, ox, Y0, { w: wMark, draw: head, c: 'ink', isAxis: true });
      {   // the final geometry, then a clear place for every name
        const O = P([0, 0]);
        seg([X0, oy], [X1, oy]); seg([ox, Y1], [ox, Y0]);
        if (ox + g.step * k < X1 - L) taken.push({ x: ox + g.step * k - L, y: oy + L * 0.45, w: L * 2, h: L });   // the tick's number
        if (v === 'transform') {
          const sq = [[0, 0], [1, 0], [1, 1], [0, 1]].map((q) => P(apply(g.M, q)));
          sq.forEach((q, i) => seg(q, sq[(i + 1) % 4]));
          d.vectors.forEach((o, i) => { seg(O, P(g.moved[i])); seg(O, P(o.v)); });
          d.vectors.forEach((o, i) => place('v' + i, o.name, P(g.moved[i]), tipDirs(O, P(g.moved[i]))));
        } else {
          const ends = d.vectors.map((o, i) => { const from = v === 'add' && i === 1 ? d.vectors[0].v : [0, 0]; return [P(from), P([from[0] + o.v[0], from[1] + o.v[1]])]; });
          ends.forEach(([a, b]) => seg(a, b));
          if (v === 'add') { seg(O, P(d.vectors[1].v)); seg(O, P(g.sum)); }
          if (v === 'project') { seg(P(d.vectors[0].v), P(g.proj)); seg(O, P(g.proj)); }
          ends.forEach(([a, b], i) => {
            if (v === 'add' && i === 1) { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; place('v' + i, d.vectors[i].name, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [[(a[1] - b[1]) / l, (b[0] - a[0]) / l]]); } else place('v' + i, d.vectors[i].name, b, tipDirs(a, b));
          });
        }
      }
      const st = g.step, tkLen = Math.round(bm.lerp(8, 12));
      const tk = (x1, y1, x2, y2) => S.line(x1, y1, x2, y2, { w: wMark, a: head });
      for (let t = st; t <= 40 * st; t += st) {
        const d = t * k, xs4 = [ox + d, ox - d].filter((x) => x > X0 + 10 && x < X1 - 10), ys4 = [oy - d, oy + d].filter((y) => y > Y0 + 10 && y < Y1 - 10);
        if (!xs4.length && !ys4.length) break;
        xs4.forEach((x) => tk(x, oy - tkLen, x, oy + tkLen));
        ys4.forEach((y) => tk(ox - tkLen, y, ox + tkLen, y));
      }
      if (ox + st * k < X1 - L) {
        const tickN = c.nums && c.nums.tick;
        const tickStr = tickN ? Number(tickN.value).toFixed(tickN.dec || 0) : '0.5';
        knock(ox + st * k, oy + L * 0.95, Math.max(2, tickStr.length) * L * 0.72 + 24, L * 1.12 + 8, head);
        S.val('tick', ox + st * k, oy + L * 0.95, { size: L, c: 'mute', a: head });
      }
      if (v === 'transform') {
        const sq = [[0, 0], [1, 0], [1, 1], [0, 1]].map((q) => P(apply(g.M, q)));
        // det ~ 0: the square has collapsed to a line, so there is no area left to hatch; a hatch fill there only
        // laid its pattern box behind the names and the tick value. Collapsed: the outline alone, in c2.
        on('square', (p) => {
          const a = Math.min(1, p * 1.5);
          if (c.broken) {
            for (let k = 0; k < 4; k++) {
              const p0 = sq[k], p1 = sq[(k + 1) % 4];
              if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.5) S.line(p0[0], p0[1], p1[0], p1[1], { c: 'c2', w: wMark, wobble: 0, a });
            }
          } else {
            S.poly(sq, { c: 'c3', fc: 'c3', fill: 'crayon', w: wMark, sharp: true, a });
          }
        });
        d.vectors.forEach((o, i) => on('v' + i, (p) => {
          if (Math.hypot(o.v[0] - g.moved[i][0], o.v[1] - g.moved[i][1]) > 0.05) arrow([0, 0], o.v, 'mute', p, { w: wGuide, dash: true, a: 0.7 });
          const [a, b] = arrow([0, 0], g.moved[i], i ? 'c4' : main, p);
          if (p > 0.85) name('v' + i, o.name, i ? 'c4' : main, (p - 0.85) / 0.15);
        }));
        return;
      }
      const cols = [main, main === 'c1' ? 'c2' : 'c1', 'cat4', 'ink'];   // cat4: darker than c2, so a third vector parts from the second
      d.vectors.forEach((o, i) => on('v' + i, (p) => {
        const from = v === 'add' && i === 1 ? d.vectors[0].v : [0, 0];
        const to = [from[0] + o.v[0], from[1] + o.v[1]];
        if (v === 'add' && i === 1) arrow([0, 0], o.v, 'mute', p, { w: wGuide, dash: true, a: 0.6 });
        const [a, b] = arrow(from, to, cols[i], p);
        const len = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, nx = (a[1] - b[1]) / len, ny = (b[0] - a[0]) / len, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const side = v === 'add' && i === 1 ? -1 : 1;   // add: b's badge goes inside the triangle, its name outside
        if (p > 0.85) name('v' + i, o.name, cols[i], (p - 0.85) / 0.15);
        mark('v' + i, ...inBox(mx + side * nx * L * 1.1, my + side * ny * L * 1.1, L));
      }));
      if (v === 'add') on('sum', (p) => {
        const [a, b] = arrow([0, 0], g.sum, 'c3', p);
        if (p > 0.85) {
          const q = (p - 0.85) / 0.15, [x, y] = inBox(b[0] - L * 0.5, b[1] - L * 0.55, L * 0.6);   // up-left of the tip: free of a and b
          knock(x - L * 2.2, y, L * 4.8, L * 1.25 + 10, q);
          const by = S.val('sumy', x, y, { size: L, c: 'c3', anchor: 'end', post: ')', a: q });
          S.val('sumx', by.x - L * 0.3, y, { size: L, c: 'c3', anchor: 'end', pre: '(', post: ',', a: q });
        }
        const slen = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        mark('sum', ...inBox((a[0] + b[0]) / 2 - (a[1] - b[1]) / slen * L * 1.1, (a[1] + b[1]) / 2 - (b[0] - a[0]) / slen * L * 1.1, L));
      });
      if (v === 'project') on('proj', (p) => {
        const A = P(d.vectors[0].v), F = P(g.proj), O = P([0, 0]);
        S.line(A[0], A[1], F[0], F[1], { c: 'mute', w: wMark, dash: true, draw: p });
        const ux = (F[0] - O[0]), uy = (F[1] - O[1]), ul = Math.hypot(ux, uy) || 1, vx = A[0] - F[0], vy = A[1] - F[1], vl = Math.hypot(vx, vy) || 1, r = Math.round(bm.lerp(13, 22));
        if (ul > 30 && vl > 30) S.path([[F[0] - ux / ul * r, F[1] - uy / ul * r], [F[0] - ux / ul * r + vx / vl * r, F[1] - uy / ul * r + vy / vl * r], [F[0] + vx / vl * r, F[1] + vy / vl * r]], { c: 'mute', w: wGuide, a: p });
        arrow([0, 0], g.proj, 'c3', p, { w: wHero });
        const a0 = Math.atan2(d.vectors[1].v[1], d.vectors[1].v[0]) * 180 / Math.PI, a1 = Math.atan2(d.vectors[0].v[1], d.vectors[0].v[0]) * 180 / Math.PI;
        let da = a1 - a0; if (da > 180) da -= 360; if (da < -180) da += 360;
        const R = Math.min(L * 2.2, ul * 0.6 || L * 2);
        if (Math.abs(da) > 4) {
          S.arc(O[0], O[1], R, a0, a0 + da, { c: 'c3', w: wMark, draw: p });
          const am = (a0 + da / 2) * Math.PI / 180;
          const ts = Math.max(fig.ctx.minFont, Math.round(L * 1.25)), tq = Ink.spot({ at: O, w: ts * 0.6, h: ts * 1.2, dirs: [[Math.cos(am), -Math.sin(am)]], r: R + L * 0.7, lines: segs, boxes: taken, within: box }) || [O[0] + Math.cos(am) * (R + L * 0.7), O[1] - Math.sin(am) * (R + L * 0.7)];
          knock(tq[0], tq[1], ts * 1.2 + 16, ts * 1.4 + 14, p);
          S.math(tq[0], tq[1], '\\theta', { size: ts, c: 'c3', a: p });
        }
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
