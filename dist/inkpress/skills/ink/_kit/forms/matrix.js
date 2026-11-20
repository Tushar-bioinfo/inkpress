(function (global) { // matrix: up to 4 x 4 in big felt brackets. grid (look up), multiply (row times column), heat (tone = value).
  'use strict';
  const Ink = global.Ink;
  const NUM = { type: 'number' };
  const MAT = { type: 'array', min: 1, max: 4, of: { type: 'array', min: 1, max: 4, of: NUM } };
  const schema = (variant) => variant === 'multiply'
    ? { type: 'object', req: { a: MAT }, opt: { b: MAT, x: { type: 'array', min: 1, max: 4, of: NUM } } }
    : { type: 'object', req: { a: MAT } };
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));

  function rect(M, name) {
    M.forEach((r, i) => { if (r.length !== M[0].length) throw new Error(`data.${name}[${i}]: expected ${M[0].length} numbers (one per column of ${name}), got ${r.length}`); });
    return [M.length, M[0].length];
  }
  function det(M) {
    if (M.length === 2) return M[0][0] * M[1][1] - M[0][1] * M[1][0];
    const [a, b, c] = M;
    return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }

  function compute(data, params, variant) {
    const nums = {}, A = data.a, [m, n] = rect(A, 'a'), geom = { m, n };
    const put = (M, p, dec) => M.forEach((r, i) => r.forEach((v, j) => { nums[`${p}${i}${j}`] = { value: v, dec, shown: true }; }));
    const da = decOf(A.flat());
    put(A, 'a', da);
    const out = { nums, readout: null, readoutLabel: null, steps: [], broken: false, items: [], geom };
    if (m === n && (m === 2 || m === 3)) nums.det = { value: det(A), dec: 2, shown: false };
    if (variant === 'multiply') {
      if ((data.b == null) === (data.x == null)) throw new Error('data: give exactly one of b (a matrix) or x (a column vector)');
      const B = data.b || data.x.map((v) => [v]), name = data.b ? 'b' : 'x';
      const [bm, bn] = data.b ? rect(B, 'b') : [B.length, 1];
      if (bm !== n) throw new Error(`data.${name}: expected ${n} ${data.b ? 'rows' : 'numbers'} (one per column of a), got ${bm}`);
      put(B, 'b', decOf(B.flat()));
      const dc = Math.min(2, da + decOf(B.flat()));
      for (let i = 0; i < m; i++) for (let j = 0; j < bn; j++) {
        let s = 0;
        for (let k = 0; k < n; k++) s += A[i][k] * B[k][j];
        nums[`c${i}${j}`] = { value: s, dec: dc, shown: true };
        out.items.push(`c${i}${j}`);
        out.steps.push({ focus: [i, j], num: `c${i}${j}` });
      }
      Object.assign(geom, { bm, bn, B });
      const last = out.items[out.items.length - 1];
      out.readout = last;
      out.readoutLabel = `c_{${m}${bn}}`;
      return out;
    }
    for (const k of ['row', 'col']) {
      const lim = (k === 'row' ? m : n) - 1;
      if (!Number.isInteger(params[k])) throw new Error(`params.${k}: expected a whole number, got ${params[k]}`);
      if (variant === 'grid' && params[k] > lim) throw new Error(`params.${k}: expected a number <= ${lim} (the last ${k} of a), got ${params[k]}`);
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) out.items.push(`a${i}${j}`);
    if (variant === 'grid') {
      geom.hit = [params.row, params.col];
      out.readout = `a${params.row}${params.col}`;
      out.readoutLabel = `a_{${params.row + 1}${params.col + 1}}`;
    } else {
      const flat = A.flat();
      Object.assign(geom, { lo: Math.min(...flat), hi: Math.max(...flat), amax: Math.max(1e-9, ...flat.map(Math.abs)) });
      if (nums.det) { nums.det.shown = true; out.readout = 'det'; out.readoutLabel = '\\det A'; }
    }
    return out;
  }

  // Big square brackets in felt line around a block of rows x cols cells of size s at (x, y).
  function brackets(S, x, y, w, h, s, p, a) {
    const lip = Math.max(18, s * 0.18), pad = s * 0.12;
    for (const [x0, d] of [[x - pad, 1], [x + w + pad, -1]]) {
      S.path([[x0 + d * lip, y - pad], [x0, y - pad], [x0, y + h + pad], [x0 + d * lip, y + h + pad]], { w: 'hero', draw: p, a, sharp: true });
    }
  }
  const fits = (str, size, w) => String(str).length * 0.52 * size <= w;

  Ink.form('matrix', {
    ops: ['transform', 'calc', 'lookup'], inputs: ['matrix'],
    use: 'a small matrix (up to 4 x 4) in brackets: find an entry, multiply row by column, or see its values as tone',
    not: 'bigger than 4 x 4, or when the rows are records with named columns (use table)',
    variants: {
      grid: { use: 'one matrix; one row and one column light up and their crossing is read out' },
      multiply: { use: 'a times b (or a times a column x): each result cell is one row times one column' },
      heat: { use: 'cells shaded by value so the pattern shows; figures only where they fit' },
    },
    schema,
    params: { row: { min: 0, max: 3, default: 0, dec: 0 }, col: { min: 0, max: 3, default: 0, dec: 0 } },
    example: { variant: 'multiply', data: { a: [[1, 2], [3, 4]], b: [[2, 0], [1, 3]] }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, g = c.geom, items = c.items, ni = items.length, v = state.variant;
      const L = Math.max(44, fig.ctx.minFont), main = state.role === 'b' ? 'c2' : 'c1', mf = fig.ctx.minFont;
      const head = Math.min(1, state.reveal * ni * 2);
      const band = (x, y, w, h, id, a) => S.rect(x, y, w, h, { c: 'c3', fc: 'c3', fill: 'solid', w: 0, off: false, a: (a || 0.16) * head, id, wobble: 0.3 });
      if (v === 'multiply') {
        // Cell size (sw x sh) fills >= 0.85 of box width or 0.60 of height inside 18 px padding; opW keeps operators clear of brackets.
        const cols = g.n + g.bn + g.bn, maxR = Math.max(g.m, g.bm);
        const padX = 18, padY = 18, availW = box.w - 2 * padX, availH = box.h - 2 * padY;
        let sw = availW / (cols + 0.72), opS = mf, opW = L * 1.2;
        for (let q = 0; q < 4; q++) {
          opS = Math.max(mf, Math.min(96, Math.round(sw * 0.55)));
          opW = opS * 0.72 + 24;
          sw = Math.max(20, (availW - 2 * opW) / (cols + 0.72));
        }
        let sh = Math.min(availH / (maxR + 0.24), sw * 1.5);
        sw = Math.min(sw, sh * 1.35);
        const sPad = Math.min(sw, sh);
        const wA = g.n * sw, wB = g.bn * sw, wC = g.bn * sw;
        const totW = wA + wB + wC + 2 * opW + 6 * sPad * 0.12;
        const x0 = box.x + (box.w - totW) / 2 + sPad * 0.12;
        const xA = x0, xB = xA + wA + sPad * 0.24 + opW, xC = xB + wB + sPad * 0.24 + opW, cy = box.y + box.h / 2;
        const yA = cy - (g.m * sh) / 2, yB = cy - (g.bm * sh) / 2;
        // focus (index or [i, j]) -> the cell whose row and column are live; static shows the readout's.
        let k = typeof state.focus === 'number' ? state.focus : Array.isArray(state.focus) ? state.focus[0] * g.bn + state.focus[1] : typeof state.focus === 'string' ? items.indexOf(state.focus) : -1;
        const stat = k < 0 && state.reveal >= 1;
        if (stat) k = ni - 1;
        const fi = k >= 0 ? Math.floor(k / g.bn) : -1, fj = k >= 0 ? k % g.bn : -1;
        const lp = !stat && k >= 0 ? (state.liveP != null ? state.liveP : 1) : 0;
        if (k >= 0) {
          band(xA - sPad * 0.06, yA + fi * sh + sh * 0.06, wA + sPad * 0.12, sh * 0.88, 'band-a');
          band(xB + fj * sw + sw * 0.06, yB - sPad * 0.06, sw * 0.88, g.bm * sh + sPad * 0.12, 'band-b');
          band(xC + fj * sw + sw * 0.06, yA + fi * sh + sh * 0.06, sw * 0.88, sh * 0.88, 'band-c', 0.3);
        }
        const size = Math.max(mf, Math.min(Math.round(Math.min(sw, sh * 0.72) * 0.64), 110));
        const mat = (x, y, rows, cn, p, cellFn) => {
          brackets(S, x, y, cn * sw, rows * sh, sPad, head, 1);
          for (let i = 0; i < rows; i++) for (let j = 0; j < cn; j++) cellFn(i, j, x + (j + 0.5) * sw, y + (i + 0.5) * sh);
        };
        const inLit = (on) => (fn) => (on && lp > 0 ? S.dim(false, fn) : fn());
        mat(xA, yA, g.m, g.n, head, (i, j, x, y) => inLit(i === fi)(() => S.val(`a${i}${j}`, x, y, { size, a: head, c: i === fi ? main : 'ink' })));
        S.math(xA + wA + sPad * 0.12 + opW / 2, cy, '\\times', { size: opS, a: head, c: 'mute' });
        mat(xB, yB, g.bm, g.bn, head, (i, j, x, y) => inLit(j === fj)(() => S.val(`b${i}${j}`, x, y, { size, a: head, c: j === fj ? 'c4' : 'ink' })));
        S.math(xB + wB + sPad * 0.12 + opW / 2, cy, '=', { size: opS, a: head, c: 'mute' });
        mat(xC, yA, g.m, g.bn, head, (i, j, x, y) => {
          const idx = i * g.bn + j, p = Ink.itemP(state.reveal, idx, ni);
          if (p <= 0) return;                                  // not reached yet: the cell stays empty
          const hit = idx === k;
          const num = () => S.val(`c${i}${j}`, x, y, { size, a: Math.min(1, p * 1.5), c: hit ? 'c3' : 'ink', live: hit && lp > 0 ? lp : undefined });
          hit && lp > 0 ? S.dim(false, num) : num();
        });
        return;
      }
      // grid and heat: one matrix, centred, as big as fits.
      const s = Math.min((box.w - L * 2) / g.n, (box.h - L * 1.2) / g.m);   // as big as fits both ways, centred
      const sw = v === 'heat' ? Math.min((box.w - L * 2) / g.n, s * 1.7) : s;   // heat: wide cells so the hero spans the stage
      const w = g.n * sw, h = g.m * s, x = box.x + (box.w - w) / 2, y = box.y + (box.h - h) / 2;
      brackets(S, x, y, w, h, s, head, 1);
      const hit = g.hit || [null, null];
      if (v === 'grid') {
        if (hit[0] != null) band(x + s * 0.04, y + hit[0] * s + s * 0.06, w - s * 0.08, s * 0.88, 'band-row');
        if (hit[1] != null) band(x + hit[1] * sw + s * 0.06, y + s * 0.04, s * 0.88, h - s * 0.08, 'band-col');
      }
      const size = Math.max(mf, Math.min(Math.round(s * 0.45), 110));
      for (let i = 0; i < g.m; i++) for (let j = 0; j < g.n; j++) {
        const idx = i * g.n + j, p = Ink.itemP(state.reveal, idx, ni);
        if (p <= 0) continue;
        const cx = x + (j + 0.5) * sw, cy = y + (i + 0.5) * s, id = `a${i}${j}`, val = c.nums[id].value;
        const focused = state.focus === idx || state.focus === id, lp = focused ? (state.liveP != null ? state.liveP : 1) : undefined;
        const a = Math.min(1, p * 1.6);
        if (v === 'heat') {
          const neg = g.lo < 0 && g.hi > 0, q = neg ? Math.abs(val) / g.amax : (val - g.lo) / (g.hi - g.lo || 1);
          const tone = 'tone' + Math.max(1, Math.min(4, 1 + Math.round(q * 3)));
          const e = s * 0.05;
          S.rect(cx - sw / 2 + e, cy - s / 2 + e, sw - 2 * e, s - 2 * e, { c: neg && val < 0 ? 'c2' : main, fc: neg && val < 0 ? 'c2' : main, fill: tone, w: 0, r: 6, a, live: lp, id: 'heat-' + id });
          const str = c.nums[id].value.toFixed(c.nums[id].dec);
          if (fits(str, mf, sw * 0.8)) S.val(id, cx, cy, { size: Math.max(mf, Math.min(size, Math.floor((sw * 0.8) / (0.52 * str.length)))), a, c: 'ink' });
        } else {
          const on = hit[0] === i || hit[1] === j, both = hit[0] === i && hit[1] === j;
          S.val(id, cx, cy, { size, a: a * (on ? 1 : 0.4), c: both ? 'c3' : on ? main : 'ink', live: lp });
        }
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
