(function (global) { // table: a small table as a chart. Each cell is drawn by its column type; no cell boxes.
  'use strict';
  const Ink = global.Ink;
  const ANY = {};
  const TYPES = ['number', 'category', 'bool', 'text', 'series'];
  const COLS = { type: 'array', min: 1, max: 5, of: { type: 'object', req: { name: { type: 'string', max: 14 }, type: { enum: TYPES } } } };
  const ROWS = { type: 'array', min: 1, max: 6, of: { type: 'array', min: 1, max: 5, of: ANY } };
  const CALC = { type: 'object', req: { col: { type: 'number', int: true, min: 0, max: 4 }, op: { enum: ['sum', 'mean', 'max', 'min'] } } };
  const schema = (variant) => variant === 'calc'
    ? { type: 'object', req: { cols: COLS, rows: ROWS, calc: CALC } }
    : { type: 'object', req: { cols: COLS, rows: ROWS } };
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  const show = (v) => JSON.stringify(v);

  // Each cell must match its column's type; the message names the cell and the column.
  function checkCell(v, col, p) {
    const want = { number: 'a number', category: 'a string (at most 12 characters)', bool: 'true or false', text: 'a string (at most 16 characters)', series: 'an array of 2 to 12 numbers' }[col.type];
    const ok = col.type === 'number' ? typeof v === 'number' && Number.isFinite(v)
      : col.type === 'category' ? typeof v === 'string' && v.length <= 12
        : col.type === 'text' ? typeof v === 'string' && v.length <= 16
          : col.type === 'bool' ? typeof v === 'boolean'
            : Array.isArray(v) && v.length >= 2 && v.length <= 12 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
    if (!ok) throw new Error(`${p}: expected ${want} (column "${col.name}" is ${col.type}), got ${v && typeof v === 'object' ? 'an object' : show(v)}`);
  }

  function compute(data, params, variant) {
    const { cols, rows } = data, nums = {}, nc = cols.length;
    rows.forEach((r, i) => {
      if (r.length !== nc) throw new Error(`data.rows[${i}]: expected ${nc} cells (one per column), got ${r.length}`);
      r.forEach((v, j) => checkCell(v, cols[j], `data.rows[${i}][${j}]`));
    });
    const geom = { cols: cols.map((c, j) => {
      const g = { type: c.type };
      if (c.type === 'number') {
        const vs = rows.map((r) => r[j]);
        g.dec = decOf(vs);
        g.max = Math.max(1e-9, ...vs.map(Math.abs));
        vs.forEach((v, i) => { nums[`n${i}${j}`] = { value: v, dec: g.dec, shown: true }; });
      } else if (c.type === 'category') {
        g.cat = {};
        rows.forEach((r) => { if (!(r[j] in g.cat)) g.cat[r[j]] = Object.keys(g.cat).length; });
      } else if (c.type === 'series') {
        const all = rows.flatMap((r) => r[j]);
        g.lo = Math.min(...all); g.hi = Math.max(...all);
      }
      return g;
    }) };
    const out = { nums, readout: null, readoutLabel: null, steps: [], broken: false, items: rows.map((_, i) => 'r' + i), geom };
    if (variant === 'lookup') {
      for (const k of ['row', 'col']) {
        const lim = k === 'row' ? rows.length - 1 : nc - 1;
        if (!Number.isInteger(params[k])) throw new Error(`params.${k}: expected a whole number, got ${params[k]}`);
        if (params[k] > lim) throw new Error(`params.${k}: expected a number <= ${lim} (the last ${k}), got ${params[k]}`);
      }
      geom.hit = [params.row, params.col];
      if (cols[params.col].type === 'number') { out.readout = `n${params.row}${params.col}`; out.readoutLabel = 'x_{' + (params.row + 1) + (params.col + 1) + '}'; }
    }
    if (variant === 'calc') {
      const { col, op } = data.calc;
      if (col >= nc) throw new Error(`data.calc.col: expected a number <= ${nc - 1} (the last column), got ${col}`);
      if (cols[col].type !== 'number') throw new Error(`data.calc.col: column ${col} ("${cols[col].name}") is ${cols[col].type}; calc needs a number column`);
      const vs = rows.map((r) => r[col]), dec = geom.cols[col].dec;
      const value = op === 'sum' ? vs.reduce((s, v) => s + v, 0) : op === 'mean' ? vs.reduce((s, v) => s + v, 0) / vs.length
        : op === 'max' ? Math.max(...vs) : Math.min(...vs);
      nums.result = { value, dec: op === 'mean' ? Math.min(2, dec + 1) : dec, shown: true };
      out.readout = 'result';
      out.readoutLabel = { sum: '\\Sigma', mean: '\\bar{x}', max: '\\max', min: '\\min' }[op];
      out.steps = rows.map((_, i) => ({ focus: i, num: `n${i}${col}` }));
      geom.hit = [null, col];
    }
    return out;
  }

  // Column widths from widest cell or header + >= 1.2 x font gap; table uses box width inside safe padding.
  function layoutFor(box, d, g, L, H) {
    const padX = box.x <= 126 ? 20 : 12, padY = 14, innerW = box.w - 2 * padX, innerH = box.h - 2 * padY;
    const n = d.rows.length, headH = H * 1.65, rowH = Math.min(L * 4.2, (innerH - headH) / n);
    const chipS = Math.min(L * 0.78, rowH * 0.28), gapMin = Math.max(1.22 * H, 1.22 * L);
    const need = d.cols.map((c, j) => {
      const head = c.name.length * 0.695 * H;
      const body = c.type === 'number' ? Math.max(L * 1.5, Math.max(...d.rows.map((r) => String(r[j]).length)) * 0.56 * Math.min(72, Math.round(L * 1.15)) + 10)
        : c.type === 'category' ? Math.max(...d.rows.map((r) => r[j].length)) * 0.69 * L + chipS + 12
          : c.type === 'text' ? Math.max(...d.rows.map((r) => r[j].length)) * 0.67 * L
            : c.type === 'bool' ? L * 1.4 : L * 2.5;
      return Math.max(head, body);
    });
    const nc = d.cols.length, minTot = need.reduce((s, v) => s + v, 0) + Math.max(0, nc - 1) * gapMin;
    const extra = Math.max(0, innerW - minTot), sumNeed = need.reduce((s, v) => s + v, 0) || 1;
    const w = need.map((v, j) => v + (j < nc - 1 ? gapMin : 0) + (extra * v) / sumNeed);
    const used = Math.min(innerW, w.reduce((s, v) => s + v, 0));
    const xs = []; let x = box.x + padX + Math.max(0, (innerW - used) / 2);
    w.forEach((v) => { xs.push(x); x += v; });
    const top = box.y + padY + (innerH - headH - rowH * n) / 2;
    return { H, L, chipS, need, gapMin, xs, w, headH, rowH, top, x0: xs[0], x1: x, fits: minTot <= innerW + 0.5 && rowH >= L * 1.9 };
  }
  function layout(box, d, g, mf) {
    let best = null;
    for (let L = Math.max(72, mf); L >= mf; L -= 1) {
      for (const H of [Math.min(80, Math.round(L * 1.15)), L]) {
        const Lo = layoutFor(box, d, g, L, H);
        best = Lo;
        if (Lo.fits) return Lo;
      }
    }
    return best;
  }

  const CHIP = ['cat1', 'cat2', 'cat3', 'cat4'];   // category shades
  function cell(S, type, v, id, x, y, w, h, L, cg, o) {
    const a = o.a, live = o.live;
    if (type === 'number') {
      const VL = Math.min(72, Math.round(L * 1.15)), bh = Math.max(10, h * 0.09);
      S.val(id, x, y - h * 0.1, { size: VL, anchor: 'start', a, live, c: o.c || 'ink' });
      const bw = Math.max(0, w - L * 0.6) * Math.abs(v) / cg.max;
      if (bw > 2) S.rect(x, y + h * 0.26 - bh / 2, bw, bh, { c: 'ink', fc: o.c || 'c1', fill: v < 0 ? 'hatch' : 'solid', w: 'guide', r: 4, a: a * o.p });
    } else if (type === 'category') {
      const k = cg.cat[v], s = o.chipS != null ? o.chipS : Math.min(L * 0.78, h * 0.28);
      S.rect(x, y - s / 2, s, s, { c: 'ink', fc: k < 4 ? CHIP[k] : 'ink', fill: k < 4 ? 'solid' : 'hatch', w: 3, r: 6, a, id: `chip${k}-${id}` });
      if (o.catName(id, v) && o.fit(v, w - s - 12 - L * 0.4)) S.label(x + s + 12, y, v, { size: L, anchor: 'start', a, live, _kind: 'cell' });
    } else if (type === 'text') {
      if (o.fit(v, w - L * 0.4)) S.label(x, y, v, { size: L, anchor: 'start', a, live, font: 'hand', _kind: 'cell' });
    } else if (type === 'bool') {
      const r = Math.min(L * 0.65, h * 0.22), cx = x + r;
      if (v) S.path([[cx - r, y], [cx - r * 0.25, y + r * 0.7], [cx + r, y - r * 0.85]], { c: 'c3', w: 'hero', a, draw: o.p, live });
      else S.poly([[-1, -0.6], [-0.6, -1], [0, -0.4], [0.6, -1], [1, -0.6], [0.4, 0], [1, 0.6], [0.6, 1], [0, 0.4], [-0.6, 1], [-1, 0.6], [-0.4, 0]]
        .map(([px, py]) => [cx + px * r, y + py * r]), { c: 'ink', fc: 'mute', fill: 'hatch', w: 3, sharp: true, closed: true, a, live });
    } else {
      const sw = Math.min(w - L * 0.6, L * 3.4), sh = h * 0.5, span = cg.hi - cg.lo || 1;
      const pts = v.map((u, i) => [x + (sw * i) / (v.length - 1), y + sh / 2 - ((u - cg.lo) / span) * sh]);
      S.path(pts, { c: o.c || 'c1', w: 'mark', draw: o.p, a, live });
      const e = pts[pts.length - 1];
      if (o.p > 0.9) S.circle(e[0], e[1], Math.max(7, h * 0.05), { c: 'ink', fc: o.c || 'c1', fill: 'solid', w: 2, a });
    }
  }

  Ink.form('table', {
    ops: ['lookup', 'calc', 'compare'], inputs: ['table'],
    use: 'up to 6 rows and 5 typed columns where the table itself is the point; each cell drawn by its type',
    not: 'more than 6 rows or 5 columns, or a trend you could show as a line',
    variants: {
      typed: { use: 'the plain table: numbers with their bars, chips, ticks, little lines' },
      lookup: { use: 'find one cell: its row and column light up, the crossing is the answer' },
      calc: { use: 'one number from a column (sum, mean, max, min), walked row by row' },
    },
    schema,
    params: { row: { min: 0, max: 5, default: 0, dec: 0 }, col: { min: 0, max: 4, default: 1, dec: 0 } },
    example: { variant: 'calc', data: { cols: [{ name: 'fruit', type: 'category' }, { name: 'kcal', type: 'number' }, { name: 'ripe', type: 'bool' }],
      rows: [['apple', 52, true], ['banana', 89, true], ['cherry', 50, false], ['apple', 61, true]], calc: { col: 1, op: 'mean' } }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, g = c.geom, d = state.data, n = c.items.length, mf = fig.ctx.minFont;
      const Lo = layout(box, d, g, mf), L = Lo.L;
      if (!Lo.fits) {
        let used = 0, maxCols = 0;
        for (let j = 0; j < Lo.need.length; j++) {
          const add = Lo.need[j] + (j > 0 ? Lo.gapMin : 0);
          if (used + add <= box.w - 32) { used += add; maxCols++; } else break;
        }
        S.issue(`table: ${d.cols.length} columns do not fit with room at this width`, `at most ${Math.max(1, maxCols)} columns at this width, or shorten headers and cells`);
      }
      const main = state.role === 'b' ? 'c2' : 'c1', hit = g.hit || [null, null];
      const fit = (str, w) => String(str).length * 0.68 * L <= w + 2;
      const focusRow = typeof state.focus === 'number' ? state.focus : typeof state.focus === 'string' ? c.items.indexOf(state.focus) : -1;
      const yRow = (i) => Lo.top + Lo.headH + Lo.rowH * (i + 0.5);
      const head = Math.min(1, state.reveal * n * 2);
      let rowsReach = 0;
      for (let i = 0; i < n; i++) {
        const p = Ink.itemP(state.reveal, i, n);
        if (p > 0.002) rowsReach = i + p;
      }
      // Pale bands (no outline, no offset) under the looked-up row and column; stay inside box safe padding.
      const band = (x, y, w, h, id, a) => S.rect(x, y, w, h, { c: 'c3', fc: 'c3', fill: 'solid', w: 0, off: false, a, id, wobble: 0.3 });
      const bPad = 4;
      if (hit[1] != null && rowsReach > 0 && head > 0.002) {
        band(Lo.xs[hit[1]] - bPad, Lo.top + 4, Math.max(12, Lo.w[hit[1]] - (hit[1] < d.cols.length - 1 ? Lo.gapMin * 0.45 : 0)), Lo.headH + Lo.rowH * rowsReach - 4, 'band-col', 0.16 * head);
      }
      const pHit = hit[0] != null ? Ink.itemP(state.reveal, hit[0], n) : 0;
      if (hit[0] != null && pHit > 0.002) {
        band(Lo.x0 - bPad, yRow(hit[0]) - Lo.rowH * 0.46, Lo.x1 - Lo.x0 + 2 * bPad, Lo.rowH * 0.92, 'band-row', 0.16 * Math.min(1, pHit * 1.6));
      }
      const lit = (i, j) => hit[0] === i || hit[1] === j;
      // A category is named on its first row only (the chip colour carries it after). Cells are data, not prose:
      // they are marked _kind 'cell' so the word budget counts the headers only.
      const first = {};
      d.cols.forEach((col, j) => { if (col.type === 'category') d.rows.forEach((r, i) => { if (!((j + ':' + r[j]) in first)) first[j + ':' + r[j]] = `n${i}${j}`; }); });
      const catName = (id) => Object.values(first).includes(id);
      const span = Math.max(1, Lo.x1 - Lo.x0);
      d.cols.forEach((col, j) => {
        if (head <= 0) return;
        const u = (Lo.xs[j] - Lo.x0) / span;
        const hj = head >= 0.999 ? 1 : Math.max(0, Math.min(1, (head - u) / Math.max(0.05, Math.min(0.15, 1 - u))));
        if (hj <= 0.002) return;
        const hy = Lo.top + Lo.headH * 0.45, dimH = hit[1] != null && hit[1] !== j && state.variant === 'lookup';
        if (String(col.name).length * 0.68 * Lo.H <= Lo.w[j]) S.label(Lo.xs[j], hy, col.name, { size: Lo.H, font: 'display', anchor: 'start', a: hj * (dimH ? 0.4 : 1), c: hit[1] === j ? 'c3' : 'ink' });
      });
      if (head > 0.002) S.line(Lo.x0, Lo.top + Lo.headH - 6, Lo.x1, Lo.top + Lo.headH - 6, { w: 'mark', draw: head });
      d.rows.forEach((r, i) => {
        const p = Ink.itemP(state.reveal, i, n);
        if (p <= 0.002) return;
        const y = yRow(i), focused = focusRow === i, lp = focused ? (state.liveP != null ? state.liveP : 1) : undefined;
        const drawRow = () => {
          r.forEach((v, j) => {
            const a = Math.min(1, p * 1.6) * (state.variant === 'lookup' && !lit(i, j) ? 0.35 : 1);
            const isHit = hit[0] === i && hit[1] === j;
            cell(S, d.cols[j].type, v, `n${i}${j}`, Lo.xs[j], y, Lo.w[j], Lo.rowH, L, g.cols[j],
              { a, p, fit, catName, chipS: Lo.chipS, live: j === 0 ? lp : undefined, c: isHit ? 'c3' : (d.cols[j].type === 'number' || d.cols[j].type === 'series') && hit[1] === j ? 'c3' : (d.cols[j].type === 'series' ? main : undefined) });
          });
          if (i < n - 1) S.line(Lo.x0, y + Lo.rowH / 2, Lo.x0 + (Lo.x1 - Lo.x0) * p, y + Lo.rowH / 2, { c: 'mute', w: 'guide', a: 0.55 });
        };
        if (focused) S.dim(false, drawRow); else drawRow();
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
