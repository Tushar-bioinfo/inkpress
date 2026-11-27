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
  function layoutFor(box, d, g, L, H, bm) {
    const pFn = bm ? bm.pad : (v) => v;
    const padX = box.x <= 146 ? pFn(42) : pFn(20), padY = box.y + box.h >= 930 ? pFn(22) : pFn(16), innerW = box.w - 2 * padX, innerH = box.h - 2 * padY;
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
  function layout(box, d, g, mf, bm) {
    let best = null;
    for (let L = Math.max(72, mf); L >= mf; L -= 1) {
      for (const H of [Math.min(80, Math.round(L * 1.15)), L]) {
        const Lo = layoutFor(box, d, g, L, H, bm);
        best = Lo;
        if (Lo.fits) return Lo;
      }
    }
    return best;
  }

  const CHIP = ['cat1', 'cat2', 'cat3', 'cat4'];   // category shades
  // V5 helpers; every V4 primitive is guarded so recording stand-ins for S still draw.
  const has = (S, k) => S && typeof S[k] === 'function';
  function rrPts(x, y, w, h, r) {
    const q = Math.max(0.5, Math.min(r, w / 2, h / 2)), out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const t = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); } };
    arc(x + w - q, y + q, -90); arc(x + w - q, y + h - q, 0); arc(x + q, y + h - q, 90); arc(x + q, y + q, 180);
    return out;
  }
  function cell(S, type, v, id, x, y, w, h, L, cg, o) {
    const a = o.a, live = o.live, _focusGroup = o._focusGroup, sd = o.spotDimmed ? { spotDimmed: true } : null;
    if (type === 'number') {
      const VL = Math.min(72, Math.round(L * 1.15)), bh = Math.max(10, h * 0.09);
      S.val(id, x, y - h * 0.1, { size: VL, anchor: 'start', a, live, _focusGroup, c: o.c || 'ink', _kind: 'cell', ...sd });
      const bw = Math.max(0, w - L * 0.6) * Math.abs(v) / cg.max;
      // V5: a wax bar sized by the value (no track); a negative value is a c2 bar.
      if (bw > 2 && has(S, 'bar')) S.bar(x, y + h * 0.26 - bh / 2, Math.max(8, bw), Math.max(14, Math.min(20, h * 0.14)), 1, { c: v < 0 ? 'c2' : (o.c || 'c1'), ticks: false, a: a * o.p, live, _focusGroup });
      else if (bw > 2) S.rect(x, y + h * 0.26 - bh / 2, bw, bh, { c: 'ink', fc: o.c || 'c1', fill: v < 0 ? 'hatch' : 'crayon', w: 'guide', r: 4, a: a * o.p, live, _focusGroup });
    } else if (type === 'category') {
      const k = cg.cat[v], s = o.chipS != null ? o.chipS : Math.min(L * 0.78, h * 0.28);
      // V5: the category chip is a riso pip (hollow ink past the 4 shades), never a flat square.
      if (has(S, 'pip')) S.pip(x + s / 2, y, s * 0.46, { c: k < 4 ? CHIP[k] : 'ink', filled: k < 4, a, live, _focusGroup, seed: 200 + k });
      else S.rect(x, y - s / 2, s, s, { c: 'ink', fc: k < 4 ? CHIP[k] : 'ink', fill: k < 4 ? 'crayon' : 'hatch', w: 3, r: 6, a, live, _focusGroup, id: `chip${k}-${id}` });
      if (o.catName(id, v) && o.fit(v, w - s - 12 - L * 0.4)) S.label(x + s + 12, y, v, { size: L, anchor: 'start', a, live, _focusGroup, _kind: 'cell', ...sd });
    } else if (type === 'text') {
      // V4 lock: never an inline slash fraction; "3/4" is stacked as \dfrac{3}{4}.
      const fr = /^\s*(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(v);
      if (fr && typeof S.math === 'function') S.math(x, y, `\\dfrac{${fr[1]}}{${fr[2]}}`, { size: Math.round(L * 0.9), anchor: 'start', a, live, _focusGroup, isCell: true, ...sd });
      else if (o.fit(v, w - L * 0.4)) S.label(x, y, v, { size: L, anchor: 'start', a, live, _focusGroup, font: 'hand', _kind: 'cell', ...sd });
    } else if (type === 'bool') {
      const r = Math.min(L * 0.65, h * 0.22), cx = x + r;
      if (v) S.path([[cx - r, y], [cx - r * 0.25, y + r * 0.7], [cx + r, y - r * 0.85]], { c: 'c3', w: 'hero', a, draw: o.p, live, _focusGroup });
      else {
        // Sprint 5 W2: false is a quiet mute hollow pip (zero crossing lines).
        const pr = Math.max(6, r * 0.62);
        if (has(S, 'pip')) S.pip(cx, y, pr, { c: 'mute', filled: false, a, live, _focusGroup });
        else S.circle(cx, y, pr, { c: 'mute', fill: null, w: 'mark', overshoot: 0, a, live, _focusGroup });
      }
    } else {
      // V4 series (Set 8 PRICE): each row's sparkline is centred on its own start value v0 on a dashed start
      // baseline; the change from v0 is coloured in crayon by direction (up c4, down c3, flat mute), a hollow pip
      // marks the start, a filled pip the end, and a cue (up / down chevron, flat =) sits past the end.
      const all = cg.hi - cg.lo || 1, v0 = v[0], dev = Math.max(...v.map((u) => Math.abs(u - v0)));
      const span = Math.max(2 * dev, 0.25 * all), SPH = h * 0.62;
      const sw = Math.max(L * 0.8, Math.min(w - L * 1.4, L * 3.4));
      const pts = v.map((u, i) => [x + (sw * i) / (v.length - 1), y - ((u - v0) / span) * SPH]);
      const dl = v[v.length - 1] - v0, thr = 0.04 * all;
      const dir = dl > thr ? 'up' : dl < -thr ? 'down' : 'flat';
      const hue = o.hit ? 'c3' : { up: 'c4', down: 'c3', flat: 'mute' }[dir];
      const r0 = Math.max(6, h * 0.045), e = pts[pts.length - 1];
      S.line(x - 10, y, x + sw + 10, y, { c: 'ink', w: 'guide', dash: true, wobble: 0, a: a * 0.4 });
      if (o.p > 0.6 && dev > 1e-9 && typeof S.crayon === 'function') {
        S.crayon(pts.concat([[x + sw, y], [x, y]]), { c: hue, fa: 0.24, op: 0.34, gap: 4, mis: 2, a: a * Math.min(1, (o.p - 0.6) / 0.4), live, _focusGroup, n: 'delta' });
      }
      S.path(pts, { c: hue, w: 'mark', draw: o.p, a, live, _focusGroup });
      const pip = (px, py, r, filled) => (typeof S.pip === 'function'
        ? S.pip(px, py, r, { c: hue, filled, a, live, _focusGroup })
        : S.circle(px, py, r, { c: 'ink', fc: filled ? hue : 'paper', fill: filled ? 'crayon' : 'solid', w: 2, a, live, _focusGroup }));
      pip(pts[0][0], pts[0][1], r0, false);
      if (o.p > 0.9) {
        pip(e[0], e[1], r0 * 1.2, true);
        const cx = x + sw + L * 0.55, cw = L * 0.22, ch = L * 0.13;
        if (dir === 'up') S.path([[cx - cw, e[1] + ch], [cx, e[1] - ch], [cx + cw, e[1] + ch]], { c: hue, w: 'mark', a, live, _focusGroup, wobble: 0 });
        else if (dir === 'down') S.path([[cx - cw, e[1] - ch], [cx, e[1] + ch], [cx + cw, e[1] - ch]], { c: hue, w: 'mark', a, live, _focusGroup, wobble: 0 });
        else { S.line(cx - cw, e[1] - ch * 0.7, cx + cw, e[1] - ch * 0.7, { c: hue, w: 'mark', a, live, _focusGroup, wobble: 0 }); S.line(cx - cw, e[1] + ch * 0.7, cx + cw, e[1] + ch * 0.7, { c: hue, w: 'mark', a, live, _focusGroup, wobble: 0 }); }
      }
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
      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : null;
      const Lo = layout(box, d, g, mf, bm), L = Lo.L;
      if (!Lo.fits) {
        let used = 0, maxCols = 0;
        for (let j = 0; j < Lo.need.length; j++) {
          const add = Lo.need[j] + (j > 0 ? Lo.gapMin : 0);
          if (used + add <= box.w - 32) { used += add; maxCols++; } else break;
        }
        S.issue(`table: ${d.cols.length} columns do not fit with room at this width`, `at most ${Math.max(1, maxCols)} columns at this width, or shorten headers and cells`);
      }
      const main = state.role === 'b' ? 'c2' : 'c1', hit = g.hit || [null, null];
      // V4 lock: the table stands on Soft Pastel stock (plate shadow + stock + soft 4B edges).
      const ground = Math.min(1, Math.max(0, state.reveal) * n * 2);
      if (typeof S.plotBox === 'function' && ground > 0.002) {
        const safe = fig.ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
        const minX = Math.max(box.x + 14, safe + 24);
        const minY = Math.max(box.y + 12, safe + 24);
        const maxX = Math.min(box.x + box.w - 18, Ink.tokens.stage.w - safe - 32);
        const maxY = Math.min(box.y + box.h - 18, Ink.tokens.stage.h - safe - 32);
        const gx = Math.max(minX, Lo.x0 - 18);
        const gy = Math.max(minY, Lo.top - 12);
        const gx2 = Math.min(maxX, Lo.x1 + 20);
        const gy2 = Math.min(maxY, Lo.top + Lo.headH + Lo.rowH * n + (state.variant === 'calc' ? 34 : 14));
        if (gx2 > gx + 20 && gy2 > gy + 20) S.plotBox(gx, gy, gx2 - gx, gy2 - gy, { a: ground });
      }
      const fit = (str, w) => String(str).length * 0.68 * L <= w + 2;
      const focusRow = typeof state.focus === 'number' ? state.focus : typeof state.focus === 'string' ? c.items.indexOf(state.focus) : -1;
      const yRow = (i) => Lo.top + Lo.headH + Lo.rowH * (i + 0.5);
      const head = Math.min(1, state.reveal * n * 2);
      let rowsReach = 0;
      for (let i = 0; i < n; i++) {
        const p = Ink.itemP(state.reveal, i, n);
        if (p > 0.002) rowsReach = i + p;
      }
      // V5 (no flat 0.16 bands): the ledger rules come from S.table (4B header rule + mute row rules, only between
      // rows already drawn). calc lays a very light c3 crayon wash on its column; lookup frames the looked-up row in
      // a thin mute 4B pencil and underlines the column header in c4 wax. Ids band-col / band-row are kept.
      const keepLit = (fn) => (has(S, 'dim') ? S.dim(false, fn) : fn());
      const drawn = d.rows.reduce((k, _r, i) => k + (Ink.itemP(state.reveal, i, n) > 0.002 ? 1 : 0), 0);
      const tx = Lo.x0 - 12, tw = Lo.x1 - Lo.x0 + 24;
      if (head > 0.002) {
        if (has(S, 'table')) S.table({ x: tx, y: Lo.top + Lo.headH - Lo.rowH, rows: 1 + drawn, cols: 1, colW: tw, rowH: Lo.rowH, header: true, rowTok: false, ground: false, a: head, seed: 77 });
        else S.line(Lo.x0, Lo.top + Lo.headH - 6, Lo.x1, Lo.top + Lo.headH - 6, { w: 'mark', draw: head });
      }
      const bPad = 4;
      if (state.variant === 'calc' && hit[1] != null && rowsReach > 0 && head > 0.002) {
        const bx = Lo.xs[hit[1]] - 14, bw = Math.max(12, Lo.w[hit[1]] - (hit[1] < d.cols.length - 1 ? Lo.gapMin * 0.45 : 0)) + 20;
        const by = Lo.top + 4, bh = Lo.headH + Lo.rowH * rowsReach - 4;
        keepLit(() => {
          if (has(S, 'crayon')) S.crayon(rrPts(bx, by, bw, bh, 16), { c: 'c3', fa: 0.05, op: 0.07, seed: 501, a: head, role: 'col-highlight' });
          else S.rect(bx, by, bw, bh, { c: 'c3', w: 1, r: 16, a: head, id: 'band-col' });
        });
      }
      const pHit = hit[0] != null ? Ink.itemP(state.reveal, hit[0], n) : 0;
      if (state.variant === 'lookup' && hit[0] != null && pHit > 0.002) {
        // a hollow 4B outline (S.cell), not a stroked S.rect: the engine counts text inside an unfilled rect as boxed
        const fx = Lo.x0 - 14, fy = yRow(hit[0]) - Lo.rowH * 0.46, fw = Lo.x1 - Lo.x0 + 28, fh = Lo.rowH * 0.92, fa = Math.min(1, pHit * 1.6);
        keepLit(() => (has(S, 'cell')
          ? S.cell(rrPts(fx, fy, fw, fh, 14), { hollow: true, fillAlpha: 0, lc: 'mute', w: 1.8, a: fa, live: 0 })
          : S.rect(fx, fy, fw, fh, { c: 'mute', w: 'guide', r: 14, a: fa, id: 'band-row' })));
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
        const hy = Lo.top + Lo.headH * 0.45;
        if (String(col.name).length * 0.68 * Lo.H <= Lo.w[j]) {
          const lb = S.label(Lo.xs[j], hy, col.name, { size: Lo.H, font: 'display', anchor: 'start', a: hj, c: 'ink' });
          if (state.variant === 'lookup' && hit[1] === j) {
            // c4 wax underline laid on the header rule under the looked-up column's name
            const uw = (lb && lb.w > 0 ? lb.w : String(col.name).length * 0.5 * Lo.H) + 12, uy = Lo.top + Lo.headH - 8;
            keepLit(() => {
              if (has(S, 'cell')) S.cell(rrPts(Lo.xs[j] - 6, uy - 4, uw, 9, 4), { c: 'c4', fillAlpha: 0.9, lc: 'c4', w: 1.1, a: hj, live: 0 });
              else S.line(Lo.xs[j] - 6, uy, Lo.xs[j] - 6 + uw, uy, { c: 'c4', w: 'mark', a: hj });
            });
          }
        }
      });
      const focusCfg = has(S, 'focus') ? S.focus() : null;
      const defaultDim = (S && S.pal && S.pal.dark)
        ? 0.42
        : ((Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.dim != null) ? Ink.riso.ROSE_FOCUS.dim : 0.20);
      const targetDim = focusCfg && focusCfg.dim != null && Number.isFinite(Number(focusCfg.dim))
        ? Math.max(0, Math.min(1, Number(focusCfg.dim)))
        : defaultDim;
      let formSpot = 0;
      if (focusRow >= 0 && focusRow < n && Ink.itemP(state.reveal, focusRow, n) > 0.002) {
        const flp = state.liveP != null ? state.liveP : 1;
        if (flp > 0) {
          const hasLitCell = state.variant !== 'lookup' || d.rows[focusRow].some((_, j) => lit(focusRow, j));
          if (hasLitCell) formSpot = Math.max(0, Math.min(1, flp));
        }
      }
      const spot = Math.max(0, Math.min(1, Math.max(formSpot, focusCfg && focusCfg.spotActive ? 1 : 0)));
      const dimPeerAlpha = Math.min(0.45, spot > 0 ? 1 - spot * (1 - targetDim) : 1);
      d.rows.forEach((r, i) => {
        const p = Ink.itemP(state.reveal, i, n);
        if (p <= 0.002) return;
        const y = yRow(i), focused = focusRow === i, lp = focused ? (state.liveP != null ? state.liveP : 1) : undefined;
        const drawRow = () => {
          r.forEach((v, j) => {
            const isDimPeer = state.variant === 'lookup' && !lit(i, j);
            const a = Math.min(1, p * 1.6) * (isDimPeer ? dimPeerAlpha : 1);
            const isHit = hit[0] === i && hit[1] === j && state.variant === 'lookup';
            const drawCell = () => {
              if (isHit) {
                // the crossing: one paper-stock tile with a c3 rim (C1 glow while its row is the live focus)
                const tb = { x: Lo.xs[j] - 14, y: y - Lo.rowH * 0.4, w: Math.max(40, Lo.w[j] - Lo.gapMin * 0.3 + 8), h: Lo.rowH * 0.8 };
                if (Ink.micro && typeof Ink.micro.cell === 'function' && has(S, 'cell')) Ink.micro.cell(S, tb, 0, { signed: false, showVal: false, borderC: 'c3', a });
                if (lp > 0 && has(S, 'focusGlow')) S.focusGlow({ ...tb, r: 14 }, { tok: 'c3', live: lp });
              }
              cell(S, d.cols[j].type, v, `n${i}${j}`, Lo.xs[j], y, Lo.w[j], Lo.rowH, L, g.cols[j],
                { a, p, fit, catName, chipS: Lo.chipS, live: isDimPeer ? undefined : lp, spotDimmed: isDimPeer, _focusGroup: focused && !isDimPeer ? ('tbl#' + i + '_' + j) : undefined, hit: d.cols[j].type === 'series' && hit[1] === j && state.variant === 'lookup', c: d.cols[j].type === 'series' ? main : 'c1' });
            };
            if (isDimPeer) keepLit(drawCell); else drawCell();
          });
          if (i < n - 1 && !has(S, 'table')) S.line(Lo.x0, y + Lo.rowH / 2, Lo.x0 + (Lo.x1 - Lo.x0) * p, y + Lo.rowH / 2, { c: 'mute', w: 'guide', a: 0.55 });
        };
        if (focused && has(S, 'dim')) S.dim(false, drawRow); else drawRow();
      });
      if (state.variant === 'calc' && hit[1] != null && rowsReach >= n - 0.02) {
        // ledger double rule under the column: the total is drawn under it by the pattern's readout
        const yb = Lo.top + Lo.headH + Lo.rowH * n, x0 = Lo.xs[hit[1]] - 6, x1 = x0 + Math.max(40, Lo.w[hit[1]] - Lo.gapMin * 0.3);
        if (yb + 22 <= box.y + box.h) keepLit(() => { S.line(x0, yb + 8, x1, yb + 8, { w: 'mark' }); S.line(x0, yb + 18, x1, yb + 18, { w: 'mark' }); });
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
