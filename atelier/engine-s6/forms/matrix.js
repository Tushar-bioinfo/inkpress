(function (global) { // matrix: up to 4 x 4 in big felt brackets. grid (look up), multiply (row times column + optional bias), heat (tone = value).
  'use strict';
  const Ink = global.Ink;
  const NUM = { type: 'number' };
  const MAT = { type: 'array', min: 1, max: 4, of: { type: 'array', min: 1, max: 4, of: NUM }, desc: '[[num]]{1..4} or {values, name?, role?, rows?, cols?}' };
  const VEC = { type: 'array', min: 1, max: 4, of: NUM, desc: '[num]{1..4} or {values, name?, role?, rows?, cols?}' };
  const OP_ANY = { desc: 'array or { values, name?, role?, rows?, cols? }' };
  const AXIS_META = { desc: 'role string or [names] or { role?, names? }' };
  const ROLE = { type: 'string', max: 16, desc: 'role of every row / column, e.g. "feature" (alias of rows.role / cols.role)' };
  const OUT_META = {
    type: 'object',
    opt: {
      name: { type: 'string', max: 12 },
      role: { type: 'string', max: 20 },
      rows: AXIS_META,
      cols: AXIS_META,
    },
    desc: '{ name?, role?, rows?, cols? } (output is computed)',
  };
  const schema = (variant) => variant === 'multiply'
    ? {
      type: 'object',
      req: { a: OP_ANY },
      opt: {
        b: OP_ANY,
        x: OP_ANY,
        bias: OP_ANY,
        out: OUT_META,
      },
    }
    : {
      type: 'object',
      req: { a: OP_ANY },
      opt: {
        name: { type: 'string', max: 12 },
        role: { type: 'string', max: 20 },
        rows: AXIS_META,
        cols: AXIS_META,
        rowRole: ROLE,
        colRole: ROLE,
        readout: { enum: ['det'], desc: "heat only: 'det' docks det A (2 x 2 or 3 x 3); default no readout" },
      },
    };

  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));

  function checkWords(str, maxWords, p, kindLabel) {
    const t = String(str).trim();
    if (!t) throw new Error(`${p}: must not be empty`);
    const parts = t.split(/\s+/);
    if (parts.length > maxWords) {
      throw new Error(`${p}: expected at most ${maxWords} ${maxWords === 1 ? 'word' : 'words'}${kindLabel ? ` (${kindLabel})` : ''}, got ${JSON.stringify(str)}`);
    }
    return t;
  }

  function normalizeAxis(raw, expectedLen, axisName, p) {
    if (raw == null) return null;
    if (typeof raw === 'string') {
      const err = Ink.validate({ type: 'string', max: 16 }, raw, p);
      if (err) throw new Error(err);
      return { role: checkWords(raw, 2, p, 'axis role'), names: null };
    }
    if (Array.isArray(raw)) {
      const err = Ink.validate({ type: 'array', min: 1, max: 4, of: { type: 'string', max: 10 } }, raw, p);
      if (err) throw new Error(err);
      if (raw.length !== expectedLen) throw new Error(`${p}: expected ${expectedLen} names (one per ${axisName}), got ${raw.length}`);
      return { role: null, names: raw.map((s, i) => checkWords(s, 1, `${p}[${i}]`, '1 word')) };
    }
    if (typeof raw === 'object') {
      const err = Ink.validate({
        type: 'object',
        opt: { role: { type: 'string', max: 16 }, names: { type: 'array', min: 1, max: 4, of: { type: 'string', max: 10 } } },
      }, raw, p);
      if (err) throw new Error(err);
      const role = raw.role != null ? checkWords(raw.role, 2, `${p}.role`, 'axis role') : null;
      let names = null;
      if (raw.names != null) {
        if (raw.names.length !== expectedLen) throw new Error(`${p}.names: expected ${expectedLen} names (one per ${axisName}), got ${raw.names.length}`);
        names = raw.names.map((s, i) => checkWords(s, 1, `${p}.names[${i}]`, '1 word'));
      }
      return role || names ? { role, names } : null;
    }
    throw new Error(`${p}: expected a role string, an array of names, or { role?, names? }`);
  }

  // rowRole / colRole: a short alias for rows.role / cols.role, merged into the axis meta before it is checked.
  function withRole(axis, role, p, which) {
    if (role == null) return axis;
    const err = Ink.validate(ROLE, role, p);
    if (err) throw new Error(err);
    if (axis == null) return role;
    if (typeof axis === 'string' || (axis && typeof axis === 'object' && !Array.isArray(axis) && axis.role != null)) {
      throw new Error(`${p}: the ${which} role is given twice (in ${which}s and in ${which}Role); give it once`);
    }
    if (Array.isArray(axis)) return { role, names: axis };
    return typeof axis === 'object' ? { ...axis, role } : axis;
  }

  function parseOperand(raw, isVec, p, topMeta) {
    let values = raw;
    let metaSrc = topMeta || {};
    let valPath = p;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const err = Ink.validate({
        type: 'object',
        req: { values: isVec ? VEC : MAT },
        opt: {
          name: { type: 'string', max: 12 },
          role: { type: 'string', max: 20 },
          rows: AXIS_META,
          cols: AXIS_META,
          rowRole: ROLE,
          colRole: ROLE,
        },
      }, raw, p);
      if (err) throw new Error(err);
      values = raw.values;
      metaSrc = raw;
      valPath = `${p}.values`;
    } else {
      const err = Ink.validate(isVec ? VEC : MAT, raw, p);
      if (err) throw new Error(err);
    }
    let rows, cols, mat;
    if (isVec) {
      rows = values.length;
      cols = 1;
      mat = values.map((v) => [v]);
    } else {
      mat = values;
      mat.forEach((r, i) => {
        if (r.length !== mat[0].length) {
          throw new Error(`${valPath}[${i}]: expected ${mat[0].length} numbers (one per column of ${p.split('.').pop()}), got ${r.length}`);
        }
      });
      rows = mat.length;
      cols = mat[0].length;
    }
    let name = null;
    if (metaSrc.name != null) {
      const err = Ink.validate({ type: 'string', max: 12 }, metaSrc.name, `${p}.name`);
      if (err) throw new Error(err);
      name = metaSrc.name.trim();
      if (!name) throw new Error(`${p}.name: must not be empty`);
    }
    let role = null;
    if (metaSrc.role != null) {
      const err = Ink.validate({ type: 'string', max: 20 }, metaSrc.role, `${p}.role`);
      if (err) throw new Error(err);
      role = checkWords(metaSrc.role, 2, `${p}.role`, '1-2 words');
    }
    const own = metaSrc !== topMeta;
    const rowsRaw = own ? withRole(metaSrc.rows, metaSrc.rowRole, `${p}.rowRole`, 'row') : metaSrc.rows;
    const colsRaw = own ? withRole(metaSrc.cols, metaSrc.colRole, `${p}.colRole`, 'col') : metaSrc.cols;
    const rowMeta = normalizeAxis(rowsRaw, rows, 'row', `${p}.rows`);
    const colMeta = normalizeAxis(colsRaw, cols, 'col', `${p}.cols`);
    return { mat, vec: isVec ? values : null, rows, cols, meta: { name, role, rows: rowMeta, cols: colMeta } };
  }

  function parseOutMeta(raw, rows, cols, p) {
    if (!raw) return { name: null, role: null, rows: null, cols: null };
    const name = raw.name != null ? raw.name.trim() : null;
    if (raw.name != null && !name) throw new Error(`${p}.name: must not be empty`);
    const role = raw.role != null ? checkWords(raw.role, 2, `${p}.role`, '1-2 words') : null;
    const rowMeta = normalizeAxis(raw.rows, rows, 'row', `${p}.rows`);
    const colMeta = normalizeAxis(raw.cols, cols, 'col', `${p}.cols`);
    return { name, role, rows: rowMeta, cols: colMeta };
  }

  function det(M) {
    if (M.length === 2) return M[0][0] * M[1][1] - M[0][1] * M[1][0];
    const [a, b, c] = M;
    return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }

  function compute(data, params, variant) {
    const nums = {};
    const topMeta = variant === 'multiply' ? null : {
      name: data.name, role: data.role,
      rows: withRole(data.rows, data.rowRole, 'data.rowRole', 'row'),
      cols: withRole(data.cols, data.colRole, 'data.colRole', 'col'),
    };
    const opA = parseOperand(data.a, false, 'data.a', topMeta);
    const A = opA.mat, m = opA.rows, n = opA.cols;
    const geom = { m, n, metaA: opA.meta };
    const put = (M, p, dec) => M.forEach((r, i) => r.forEach((v, j) => { nums[`${p}${i}${j}`] = { value: v, dec, shown: true }; }));
    const da = decOf(A.flat());
    put(A, 'a', da);
    const out = { nums, readout: null, readoutLabel: null, steps: [], broken: false, items: [], geom };
    if (m === n && (m === 2 || m === 3)) nums.det = { value: det(A), dec: 2, shown: false };

    if (variant === 'multiply') {
      if (data.b == null && data.x == null) throw new Error('data: give b (a matrix) or x (a column vector)');
      const hasX = data.x != null;
      const opB = hasX
        ? parseOperand(data.x, true, 'data.x')
        : parseOperand(data.b, false, 'data.b');
      const B = opB.mat, bm = opB.rows, bn = opB.cols, bName = hasX ? 'x' : 'b';
      if (bm !== n) throw new Error(`data.${bName}: expected ${n} ${hasX ? 'numbers' : 'rows'} (one per column of a), got ${bm}`);
      const db = decOf(B.flat());
      put(B, 'b', db);

      // Optional bias vector: either data.b (when x is present) or data.bias.
      if (hasX && data.b != null && data.bias != null) throw new Error('data.bias: pass either b or bias with x, not both');
      const rawBias = hasX && data.b != null ? data.b : data.bias;
      const biasKey = hasX && data.b != null ? 'data.b' : 'data.bias';
      let bias = null, dbias = 0, metaBias = null;
      if (rawBias != null) {
        const opBias = parseOperand(rawBias, true, biasKey);
        if (opBias.rows !== m) throw new Error(`${biasKey}: expected ${m} numbers (one per row of a), got ${opBias.rows}`);
        bias = opBias.vec;
        metaBias = opBias.meta;
        dbias = decOf(bias);
        bias.forEach((v, i) => { nums[`bias${i}`] = { value: v, dec: dbias, shown: true }; });
      }
      const hasBias = bias != null;
      const metaOut = parseOutMeta(data.out, m, bn, 'data.out');
      const dDot = Math.min(2, da + db);
      const dc = Math.min(2, Math.max(dDot, dbias));

      for (let i = 0; i < m; i++) for (let j = 0; j < bn; j++) {
        let s = 0;
        const terms = [];
        for (let k = 0; k < n; k++) {
          const prod = A[i][k] * B[k][j];
          s += prod;
          terms.push({
            aId: `a${i}${k}`,
            bId: `b${k}${j}`,
            aVal: A[i][k],
            bVal: B[k][j],
            aDec: da,
            bDec: db,
            prod,
            k,
          });
        }
        const total = s + (hasBias ? bias[i] : 0);
        if (hasBias) nums[`dot${i}${j}`] = { value: s, dec: dDot, shown: false };
        nums[`c${i}${j}`] = { value: total, dec: dc, shown: true };
        out.items.push(`c${i}${j}`);
        out.steps.push({
          focus: [i, j],
          num: `c${i}${j}`,
          terms,
          dot: s,
          dotDec: dDot,
          biasId: hasBias ? `bias${i}` : null,
          biasVal: hasBias ? bias[i] : null,
          biasDec: dbias,
          total,
          dec: dc,
        });
      }
      Object.assign(geom, { bm, bn, B, hasBias, bias, metaB: opB.meta, metaBias, metaOut });
      // Do not duplicate the last output cell as a giant c_mn side readout: the active cell is the hero.
      out.readout = null;
      out.readoutLabel = null;
      return out;
    }

    for (const k of ['row', 'col']) {
      const lim = (k === 'row' ? m : n) - 1;
      if (!Number.isInteger(params[k])) throw new Error(`params.${k}: expected a whole number, got ${params[k]}`);
      if (variant === 'grid' && params[k] > lim) throw new Error(`params.${k}: expected a number <= ${lim} (the last ${k} of a), got ${params[k]}`);
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) out.items.push(`a${i}${j}`);
    if (data.readout != null && variant !== 'heat') throw new Error('data.readout: only matrix/heat takes a readout (grid reads out its crossing)');
    if (variant === 'grid') {
      geom.hit = [params.row, params.col];
      out.readout = `a${params.row}${params.col}`;
      out.readoutLabel = `a_{${params.row + 1}${params.col + 1}}`;
    } else {
      const flat = A.flat();
      Object.assign(geom, { lo: Math.min(...flat), hi: Math.max(...flat), amax: Math.max(1e-9, ...flat.map(Math.abs)) });
      // V5: no readout by default (a heat map is about the pattern). data.readout: 'det' opts in for 2 x 2 / 3 x 3.
      if (data.readout === 'det') {
        if (!nums.det) throw new Error(`data.readout: det needs a 2 x 2 or 3 x 3 matrix, got ${m} x ${n}`);
        nums.det.shown = true; out.readout = 'det'; out.readoutLabel = '\\det A';
      }
    }
    return out;
  }

  // Big square brackets in felt line around a block of rows x cols cells of size sw x sh at (x, y).
  function brackets(S, x, y, w, h, s, p, a) {
    const lip = Math.max(16, s * 0.17), pad = s * 0.11;
    for (const [x0, d] of [[x - pad, 1], [x + w + pad, -1]]) {
      S.path([[x0 + d * lip, y - pad], [x0, y - pad], [x0, y + h + pad], [x0 + d * lip, y + h + pad]], { w: 'hero', draw: p, a, sharp: true });
    }
  }
  const fits = (str, size, w) => String(str).length * 0.52 * size <= w;
  const approxTextW = (str, size) => String(str || '').length * 0.68 * size;
  const approxDispW = (str, size) => String(str || '').length * 0.5 * size + size * 0.4;
  const approxMathW = (tex, size) => {
    const s = String(tex || '').replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}\s^_]/g, '');
    return Math.max(0.8, s.length * 0.72) * size;
  };

  // ---- V5 drawing helpers (every V4 primitive is guarded so recording stand-ins for S still draw) ----
  const has = (S, k) => S && typeof S[k] === 'function';
  // rounded-rect outline points for S.crayon / S.cell / S.focusGlow
  function rrPts(x, y, w, h, r) {
    const q = Math.max(0.5, Math.min(r, w / 2, h / 2)), out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const t = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); } };
    arc(x + w - q, y + q, -90); arc(x + w - q, y + h - q, 0); arc(x + q, y + h - q, 90); arc(x + q, y + q, 180);
    return out;
  }
  // Crayon wash (borderless tint + wax tooth); stand-in S without crayon gets an outline rect with the same id.
  function wash(S, x, y, w, h, o) {
    if (!(o.a > 0.002) || w <= 1 || h <= 1) return;
    if (has(S, 'crayon')) {
      const crOpts = { c: o.c, fa: o.fa, op: o.op, mis: o.mis != null ? o.mis : 2, seed: o.seed, a: o.a };
      if (o.role) crOpts.role = o.role;
      S.crayon(rrPts(x, y, w, h, o.r != null ? o.r : 12), crOpts);
    } else S.rect(x, y, w, h, { c: o.c, w: 1, r: o.r != null ? o.r : 12, a: o.a, id: o.id });
  }
  // Paper-stock tile (Ink.micro.cell, no digits: the value is drawn by S.val so it is recorded as a shown number).
  function tile(S, box, o) {
    if (Ink.micro && typeof Ink.micro.cell === 'function' && has(S, 'cell')) {
      Ink.micro.cell(S, box, 0, { signed: false, showVal: false, active: Boolean(o.active), borderC: o.borderC, a: o.a });
    } else {
      S.rect(box.x, box.y, box.w, box.h, { c: o.borderC || 'mute', w: 1, r: 12, a: o.a });
    }
  }
  // C1 neon glow on a box; only when the item is the live focus (a static frame has no live items, so the readout never dims).
  function glow(S, box, lp, r) {
    if (lp > 0 && has(S, 'focusGlow')) S.focusGlow({ ...box, r: r != null ? r : 14 }, { tok: 'c3', live: lp });
  }
  // Wax underline under a label box (micro.marker 'underline' shape, drawn directly so no frame state is needed).
  function underline(S, b, c, a) {
    if (!b || !(a > 0.002)) return;
    if (has(S, 'cell')) {
      const run = () => S.cell(rrPts(b.x - 6, b.y + b.h + 6, b.w + 12, 8, 4), { c, fillAlpha: 0.9, lc: c, w: 1.1, a, live: 0 });
      if (has(S, 'g')) S.g({ reg: false, live: 0 }, run); else run();
    } else {
      S.line(b.x - 6, b.y + b.h + 10, b.x + b.w + 6, b.y + b.h + 10, { c, w: 'mark', a });
    }
  }
  const boxOr = (lb, est) => (lb && Number.isFinite(lb.x) && Number.isFinite(lb.w) && lb.w > 0 ? lb : est);

  // V6 L3 open shape label: bare hue crayon type with optional partial underline (capsule pill retired).
  function drawShapeChip(S, cx, cy, rows, cols, cTok, capS, a) {
    const label = `${rows}×${cols}`;
    S.label(cx, cy, label, { size: capS, font: 'num', c: cTok, a, preserveCase: true, _kind: 'struct', struct: true });
  }

  // Row / column labels (V5 pick): names in plain mute beside the brackets (the focused one in the hue), and the role
  // as a display-font label: column role above with a c4 wax underline, row role rotated with a c4 crayon bar.
  // No ROWS / COLS keys. axisTop / axisLeft are the space these need, shared with the layout code.
  const roleSize = (capS) => capS + 4;
  const axisTop = (meta, capS) => (meta?.cols?.names ? capS * 1.38 : 0) + (meta?.cols?.role ? roleSize(capS) * 1.55 : 0);
  const rowNamesW = (meta, capS) => (meta?.rows?.names ? Math.max(...meta.rows.names.map((nm) => approxTextW(nm, capS))) + 18 : 0);
  const axisLeft = (meta, capS) => (meta?.rows?.names ? rowNamesW(meta, capS) + Math.max(14, capS * 0.35) : 0) + (meta?.rows?.role ? roleSize(capS) * 1.7 + 8 : 0);

  function drawAxisLabels(S, x, y, rows, cols, sw, sh, sPad, meta, cTok, focusRow, focusCol, capS, a) {
    if (!meta) return;
    const w = cols * sw, h = rows * sh, brkPad = sPad * 0.11, rs = roleSize(capS);
    if (meta.cols?.names) {
      const yCol = y - brkPad - capS * 0.72;
      meta.cols.names.forEach((nm, j) => {
        S.label(x + (j + 0.5) * sw, yCol, nm, { size: capS, c: focusCol === j ? cTok : 'mute', a, _kind: 'struct', struct: true });
      });
    }
    if (meta.cols?.role) {
      const yRole = y - brkPad - (meta.cols.names ? capS * 1.38 + rs * 0.95 : rs * 0.95);
      const lb = S.label(x + w / 2, yRole, meta.cols.role, { size: rs, font: 'display', c: 'ink', a, _kind: 'struct', struct: true });
      const ew = approxDispW(meta.cols.role, rs);
      underline(S, boxOr(lb, { x: x + w / 2 - ew / 2, y: yRole - rs * 0.5, w: ew, h: rs }), 'c4', a);
    }
    const xRow = x - brkPad - Math.max(14, capS * 0.35);
    if (meta.rows?.names) {
      meta.rows.names.forEach((nm, i) => {
        S.label(xRow, y + (i + 0.5) * sh, nm, { size: capS, anchor: 'end', c: focusRow === i ? cTok : 'mute', a, _kind: 'struct', struct: true });
      });
    }
    if (meta.rows?.role && approxDispW(meta.rows.role, rs) <= h + 28) {
      const rx = xRow - rowNamesW(meta, capS) - rs * 1.05;
      S.g({ x: rx, y: y + h / 2, rot: -90 }, () => {
        S.label(0, 0, meta.rows.role, { size: rs, font: 'display', c: 'ink', a, _kind: 'struct', struct: true });
      });
      const bh = Math.min(160, h * 0.7);
      wash(S, rx + rs * 0.62, y + h / 2 - bh / 2, 8, bh, { c: 'c4', fa: 0.9, op: 0.6, mis: 0, r: 4, a, seed: 17 });
    }
  }

  function drawCaptionStack(S, cx, yStart, symS, capS, hasSym, hasRole, meta, rows, cols, cTok, a) {
    let curY = yStart;
    if (hasSym) {
      if (meta?.name) S.math(cx, curY + symS * 0.50, meta.name, { size: symS, c: cTok, a });
      curY += symS * 1.24;
    }
    if (hasRole) {
      if (meta?.role) S.label(cx, curY + capS * 0.50, meta.role, { size: capS, c: 'mute', a: a * 0.88, _kind: 'struct', struct: true });
      curY += capS * 1.24;
    }
    const chipH = Math.round(capS * 1.24) + 10;
    drawShapeChip(S, cx, curY + chipH * 0.52, rows, cols, cTok, capS, a);
  }

  Ink.form('matrix', {
    ops: ['transform', 'calc', 'lookup'], inputs: ['matrix'],
    stage: 'wide',
    use: 'a small matrix (up to 4 x 4) in brackets with names, roles, shape chips, row/col labels, and optional +b bias',
    not: 'bigger than 4 x 4, or when the rows are records with named columns (use table)',
    variants: {
      grid: { use: 'one matrix; one row and one column light up and their crossing is read out' },
      multiply: { use: 'a times b (or a times column vector x, plus optional bias b): each result cell is one row times one column' },
      heat: { use: 'cells shaded by value so the pattern shows; figures only where they fit' },
    },
    schema,
    params: { row: { min: 0, max: 3, default: 0, dec: 0 }, col: { min: 0, max: 3, default: 0, dec: 0 } },
    example: { variant: 'multiply', data: { a: [[1, 2], [3, 4]], b: [[2, 0], [1, 3]] }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, g = c.geom, items = c.items, ni = items.length, v = state.variant;
      const mf = fig.ctx.minFont, main = state.role === 'b' ? 'c2' : 'c1';
      const head = Math.min(1, state.reveal * 1.15);
      // V5: emphasis is a crayon wash kept out of the focus dim (never a flat 0.16 band).
      const band = (x, y, w, h, id, c, fa, op, role) => {
        const run = () => wash(S, x, y, w, h, { c, fa, op, r: 14, a: head, id, seed: 31 + id.length, role });
        has(S, 'dim') ? S.dim(false, run) : run();
      };
      // V4 lock: the matrix box stands on Soft Pastel stock (plate shadow + stock + soft 4B edges).
      const drawGround = (gx0, gy0, gx1, gy1) => {
        if (typeof S.plotBox !== 'function' || !(head > 0.002)) return;
        const safe = fig.ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
        const minX = Math.max(box.x + 10, safe + 24);
        const minY = Math.max(box.y + 10, safe + 24);
        const maxX = Math.min(box.x + box.w - 18, Ink.tokens.stage.w - safe - 32);
        const maxY = Math.min(box.y + box.h - 18, Ink.tokens.stage.h - safe - 32);
        const x0 = Math.max(minX, gx0), y0 = Math.max(minY, gy0);
        const x1 = Math.min(maxX, gx1), y1 = Math.min(maxY, gy1);
        if (x1 > x0 + 40 && y1 > y0 + 40) S.plotBox(x0, y0, x1 - x0, y1 - y0, { a: head });
      };

      if (v === 'multiply') {
        const capS = Math.max(mf, 36), symS = Math.max(mf, 40);
        const ops = [
          { rows: g.m, cols: g.n, meta: g.metaA, cTok: main },
          { rows: g.bm, cols: g.bn, meta: g.metaB, cTok: 'c4' },
          ...(g.hasBias ? [{ rows: g.m, cols: 1, meta: g.metaBias, cTok: 'c2' }] : []),
          { rows: g.m, cols: g.bn, meta: g.metaOut, cTok: 'c3' },
        ];
        const anySym = ops.some((o) => o.meta?.name);
        const anyRole = ops.some((o) => o.meta?.role);
        const chipH = Math.round(capS * 1.24) + 10;
        const capStackH = (anySym ? symS * 1.24 : 0) + (anyRole ? capS * 1.24 : 0) + chipH + 8;

        const maxR = Math.max(...ops.map((o) => o.rows));
        const padX = 16, padY = 12;
        const availW = box.w - 2 * padX, availH = box.h - 2 * padY;

        // Left margin needed by row names / rotated row role for each operand.
        const leftW = ops.map((o) => axisLeft(o.meta, capS));

        // Vertical height above each operand's top bracket.
        const topAboveBracket = ops.map((o) => axisTop(o.meta, capS));

        // Compact cell height: leave room for top labels, bottom caption stack, and breathing air.
        const maxTopExtra = Math.max(...topAboveBracket);
        const botReserve = 24 + capStackH;
        let sh = Math.min((availH - maxTopExtra - botReserve - 24) / (maxR + 0.24), maxR <= 2 ? 144 : maxR === 3 ? 126 : 100);
        sh = Math.max(Math.round(mf * 1.45), sh);

        // Minimum cell width required for column names (per operand with col names, shared sw for uniformity).
        let minSwCols = 66;
        ops.forEach((o) => {
          if (o.meta?.cols?.names) {
            const mw = Math.max(...o.meta.cols.names.map((nm) => approxTextW(nm, capS)));
            minSwCols = Math.max(minSwCols, mw + Math.ceil(0.45 * capS));
          }
          if (o.meta?.cols?.role && o.cols === 1) {
            minSwCols = Math.max(minSwCols, approxTextW(o.meta.cols.role, capS) * 0.72);
          }
        });

        // Minimum caption width for each operand (so adjacent captions never crowd/overlap).
        const capWFor = (o, swCur) => Math.max(
          o.cols * swCur,
          o.meta?.name ? approxMathW(o.meta.name, symS) : 0,
          o.meta?.role ? approxTextW(o.meta.role, capS) : 0,
          approxTextW(`${o.rows}\u00d7${o.cols}`, capS) + 30,
          o.meta?.cols?.role ? approxTextW(o.meta.cols.role, capS) : 0,
        );

        const totalCols = ops.reduce((s, o) => s + o.cols, 0);
        const numGaps = ops.length - 1;
        let sw = Math.min(sh * 1.24, Math.max(minSwCols, 84));
        let opW = 92;

        // Solve compact sw + gap widths that fit availW without colliding captions or left row labels.
        const computeGaps = (swCur, opWCur) => {
          const sPadCur = Math.min(swCur, sh);
          const gaps = [];
          for (let p = 0; p < numGaps; p++) {
            const cL = capWFor(ops[p], swCur), wL = ops[p].cols * swCur;
            const cR = capWFor(ops[p + 1], swCur), wR = ops[p + 1].cols * swCur;
            const overL = Math.max(0, (cL - wL) / 2);
            const overR = Math.max(0, (cR - wR) / 2);
            const gOp = sPadCur * 0.24 + opWCur + leftW[p + 1];
            const gCap = overL + overR + Math.max(capS * 1.15, 42);
            gaps.push(Math.max(gOp, gCap));
          }
          return gaps;
        };

        for (let iter = 0; iter < 6; iter++) {
          const gaps = computeGaps(sw, opW);
          const sumGaps = gaps.reduce((a, b) => a + b, 0);
          const needW = leftW[0] + totalCols * sw + sumGaps + Math.min(sw, sh) * 0.24;
          if (needW <= availW) break;
          const excess = needW - availW;
          sw = Math.max(minSwCols * 0.85, sw - excess / (totalCols + 0.5));
          opW = Math.max(58, opW - 6);
        }

        // Keep wide-stage hero width >= 0.50 of 1920px stage (960px) while keeping cells compact vertically.
        let gaps = computeGaps(sw, opW);
        let sumGaps = gaps.reduce((a, b) => a + b, 0);
        let sPad = Math.min(sw, sh);
        let coreW = leftW[0] + totalCols * sw + sumGaps + sPad * 0.24;
        if (box.w >= 1200 && coreW < 1240) {
          const boost = Math.min(availW - coreW, 1240 - coreW);
          opW = Math.min(170, opW + (boost * 0.4) / numGaps);
          sw = Math.min(172, sw + (boost * 0.6) / totalCols);
          gaps = computeGaps(sw, opW);
          sumGaps = gaps.reduce((a, b) => a + b, 0);
          sPad = Math.min(sw, sh);
          coreW = leftW[0] + totalCols * sw + sumGaps + sPad * 0.24;
        }

        // Align vertical centerline cleanly within box so both top labels and bottom captions fit inside box.
        const maxTopFromCy = Math.max(...ops.map((o) => (o.rows * sh) / 2 + sPad * 0.14 + topAboveBracket[ops.indexOf(o)]));
        const maxMatBotFromCy = (maxR * sh) / 2 + sPad * 0.14;
        const botTotalFromCy = maxMatBotFromCy + 20 + capStackH;
        const slack = Math.max(0, availH - maxTopFromCy - botTotalFromCy);
        const cy = box.y + padY + maxTopFromCy + slack * 0.48;
        const yCapStart = cy + maxMatBotFromCy + 20;

        // Horizontal positions of each operand's left bracket interior.
        const xOps = [];
        let curX = box.x + Math.max(padX, (box.w - coreW) / 2) + leftW[0] + sPad * 0.12;
        for (let p = 0; p < ops.length; p++) {
          xOps.push(curX);
          if (p < numGaps) curX += ops[p].cols * sw + gaps[p];
        }

        // Focus state: index or [i, j]; static defaults to last cell unless focus supplied.
        let k = typeof state.focus === 'number'
          ? state.focus
          : Array.isArray(state.focus)
            ? state.focus[0] * g.bn + state.focus[1]
            : typeof state.focus === 'string'
              ? items.indexOf(state.focus)
              : -1;
        const stat = k < 0 && state.reveal >= 1;
        if (stat) k = ni - 1;
        const fi = k >= 0 ? Math.floor(k / g.bn) : -1;
        const fj = k >= 0 ? k % g.bn : -1;
        const lp = !stat && k >= 0 ? (state.liveP != null ? state.liveP : 1) : 0;
        const termK = state.termK != null ? state.termK : null;
        const biasActive = Boolean(state.biasActive);

        const xA = xOps[0], xB = xOps[1], xBias = g.hasBias ? xOps[2] : null, xC = xOps[ops.length - 1];
        const wA = g.n * sw, wB = g.bn * sw, wBias = sw, wC = g.bn * sw;
        const yA = cy - (g.m * sh) / 2, yB = cy - (g.bm * sh) / 2, yBias = yA, yC = yA;
        drawGround(xA - sPad * 0.14 - leftW[0] - 28, cy - maxTopFromCy - 18, xC + wC + sPad * 0.14 + 28, cy + botTotalFromCy + 14);

        // Crayon row of a (main hue) and column of b (c4); the current term k gets a c3 wash that grows with the live
        // mark; the output cell is a lit paper tile (C1 glow while it is the live focus).
        const hitBox = k >= 0 ? { x: xC + fj * sw + sw * 0.08, y: yC + fi * sh + sh * 0.08, w: sw * 0.84, h: sh * 0.84 } : null;
        if (k >= 0) {
          band(xA - sPad * 0.06, yA + fi * sh + sh * 0.06, wA + sPad * 0.12, sh * 0.88, 'band-a', main, 0.16, 0.24, 'row-highlight');
          if (termK != null && termK >= 0 && termK < g.n) {
            band(xA + termK * sw + sw * 0.08, yA + fi * sh + sh * 0.1, sw * 0.84, sh * 0.8, 'band-ak', 'c3', 0.16 + 0.16 * lp, 0.22 + 0.2 * lp, 'cell-highlight');
          }
          band(xB + fj * sw + sw * 0.06, yB - sPad * 0.06, sw * 0.88, g.bm * sh + sPad * 0.12, 'band-b', 'c4', 0.16, 0.24, 'col-highlight');
          if (termK != null && termK >= 0 && termK < g.bm) {
            band(xB + fj * sw + sw * 0.1, yB + termK * sh + sh * 0.08, sw * 0.8, sh * 0.84, 'band-bk', 'c3', 0.16 + 0.16 * lp, 0.22 + 0.2 * lp, 'cell-highlight');
          }
          if (g.hasBias && biasActive) {
            band(xBias + sw * 0.08, yBias + fi * sh + sh * 0.08, sw * 0.84, sh * 0.84, 'band-bias', 'c2', 0.16 + 0.16 * lp, 0.22 + 0.2 * lp, 'cell-highlight');
          }
        }

        const size = Math.max(mf, Math.min(Math.round(Math.min(sw, sh * 0.8) * 0.62), 80));
        const opS = Math.max(mf, Math.min(80, Math.round(size * 0.98)));
        const mat = (x, y, rows, cn, cellFn) => {
          brackets(S, x, y, cn * sw, rows * sh, sPad, head, 1);
          for (let i = 0; i < rows; i++) for (let j = 0; j < cn; j++) cellFn(i, j, x + (j + 0.5) * sw, y + (i + 0.5) * sh);
        };
        const inLit = (on) => (fn) => (on && lp > 0 ? S.dim(false, fn) : fn());

        // Operand A
        mat(xA, yA, g.m, g.n, (i, j, x, y) => {
          const hot = i === fi && (termK == null || j === termK);
          const cellLive = termK != null && i === fi && j === termK && lp > 0 ? lp : undefined;
          inLit(hot)(() => S.val(`a${i}${j}`, x, y, { size, a: head, c: 'ink', live: cellLive }));
        });
        drawAxisLabels(S, xA, yA, g.m, g.n, sw, sh, sPad, g.metaA, main, fi, termK, capS, head);
        drawCaptionStack(S, xA + wA / 2, yCapStart, symS, capS, anySym, anyRole, g.metaA, g.m, g.n, main, head);

        // Operator ×
        const midAB = (xA + wA + sPad * 0.12 + (xB - sPad * 0.12 - leftW[1])) / 2;
        S.math(midAB, cy, '\\times', { size: opS, a: head, c: 'mute' });

        // Operand B / x
        mat(xB, yB, g.bm, g.bn, (i, j, x, y) => {
          const hot = j === fj && (termK == null || i === termK);
          const cellLive = termK != null && j === fj && i === termK && lp > 0 ? lp : undefined;
          inLit(hot)(() => S.val(`b${i}${j}`, x, y, { size, a: head, c: 'ink', live: cellLive }));
        });
        drawAxisLabels(S, xB, yB, g.bm, g.bn, sw, sh, sPad, g.metaB, 'c4', termK, fj, capS, head);
        drawCaptionStack(S, xB + wB / 2, yCapStart, symS, capS, anySym, anyRole, g.metaB, g.bm, g.bn, 'c4', head);

        // Optional bias + b
        if (g.hasBias) {
          const midBBias = (xB + wB + sPad * 0.12 + (xBias - sPad * 0.12 - leftW[2])) / 2;
          S.math(midBBias, cy, '+', { size: opS, a: head, c: 'mute' });
          mat(xBias, yBias, g.m, 1, (i, _j, x, y) => {
            const cellLive = biasActive && i === fi && lp > 0 ? lp : undefined;
            inLit(i === fi && biasActive)(() => S.val(`bias${i}`, x, y, { size, a: head, c: 'ink', live: cellLive }));
          });
          drawAxisLabels(S, xBias, yBias, g.m, 1, sw, sh, sPad, g.metaBias, 'c2', biasActive ? fi : -1, -1, capS, head);
          drawCaptionStack(S, xBias + wBias / 2, yCapStart, symS, capS, anySym, anyRole, g.metaBias, g.m, 1, 'c2', head);
        }

        // Operator =
        const prevIdx = ops.length - 2;
        const xPrev = xOps[prevIdx], wPrev = ops[prevIdx].cols * sw;
        const midEq = (xPrev + wPrev + sPad * 0.12 + (xC - sPad * 0.12 - leftW[ops.length - 1])) / 2;
        S.math(midEq, cy, '=', { size: opS, a: head, c: 'mute' });

        // Output C
        const rightEdge = xC + wC + sPad * 0.14;
        mat(xC, yC, g.m, g.bn, (i, j, x, y) => {
          const idx = i * g.bn + j;
          if (state.cellPos) state.cellPos(idx, x, y, rightEdge);
          const p = state.cellReveal != null ? (idx < state.cellReveal ? 1 : 0) : Ink.itemP(state.reveal, idx, ni);
          if (p <= 0) return;
          const hit = idx === k, pa = Math.min(1, p * 1.5);
          const num = () => {
            if (hit) { tile(S, hitBox, { active: true, a: pa }); glow(S, hitBox, lp, 16); }
            S.val(`c${i}${j}`, x, y, { size, a: pa, c: 'ink', live: hit && lp > 0 ? lp : undefined });
          };
          hit && lp > 0 && has(S, 'dim') ? S.dim(false, num) : num();
        });
        drawAxisLabels(S, xC, yC, g.m, g.bn, sw, sh, sPad, g.metaOut, 'c3', fi, fj, capS, head);
        drawCaptionStack(S, xC + wC / 2, yCapStart, symS, capS, anySym, anyRole, g.metaOut, g.m, g.bn, 'c3', head);
        return;
      }

      // grid and heat: one matrix, centred, with optional caption stack & row/col labels.
      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : {
        sc: 1, L: Math.max(44, mf), lerp: (_a, b) => b, pip: (r) => r, pad: (p) => p, tagPadX: 22, tagPadY: 10,
      };
      const capS = Math.max(mf, Math.round(bm.lerp(34, 38))), symS = Math.max(mf, Math.round(bm.lerp(36, 40)));
      const mA = g.metaA || {};
      const hasCap = Boolean(mA.name || mA.role);
      const chipH = Math.round(capS * 1.24) + 10;
      const botReserve = hasCap ? (mA.name ? symS * 1.24 : 0) + (mA.role ? capS * 1.24 : 0) + chipH + bm.pad(26) : 0;
      const topReserve = axisTop(mA, capS);
      const leftReserve = axisLeft(mA, capS);
      const signed = v === 'heat' && g.lo < 0 && g.hi > 0;
      const keyS = Math.max(mf, Math.round(bm.lerp(38, 52))), keyW = signed ? Math.round(bm.lerp(36, 60)) + keyS * 2.6 : 0;   // +/- key to the right of a signed heat map
      const L = bm.L;
      const availW = Math.max(120, box.w - leftReserve - keyW - L * 1.6);
      const availH = Math.max(120, box.h - topReserve - botReserve - L * 1.1);
      const s = Math.min(availW / g.n, availH / g.m);
      const sw = v === 'heat' ? Math.min(availW / g.n, s * 1.7) : s;
      const w = g.n * sw, h = g.m * s;
      const x = box.x + leftReserve + (box.w - leftReserve - keyW - w) / 2;
      const y = box.y + topReserve + (box.h - topReserve - botReserve - h) / 2;
      drawGround(x - leftReserve - s * 0.16 - bm.pad(24), y - topReserve - s * 0.14 - bm.pad(18), x + w + keyW + s * 0.16 + bm.pad(24), y + h + botReserve + s * 0.14 + bm.pad(18));
      brackets(S, x, y, w, h, s, head, 1);
      const hit = g.hit || [null, null];
      const focusOf = (idx, id) => (state.focus === idx || state.focus === id ? (state.liveP != null ? state.liveP : 1) : 0);

      if (v === 'heat') {
        // Crayon wash per cell: strength = |value| (diverging c1 + / c2 - when the values change sign, else one
        // sequential hue), a polarity pip in the corner, crisp ink digits where they fit. No flat tone, no paper pill.
        const size = Math.max(mf, Math.min(Math.round(s * 0.45), 110));
        const e = Math.min(8, s * 0.05), rPol = bm.pip(7);
        for (let i = 0; i < g.m; i++) for (let j = 0; j < g.n; j++) {
          const idx = i * g.n + j, p = Ink.itemP(state.reveal, idx, ni);
          if (p <= 0) continue;
          const cx = x + (j + 0.5) * sw, cy = y + (i + 0.5) * s, id = `a${i}${j}`, val = c.nums[id].value;
          const lp = focusOf(idx, id), a = Math.min(1, p * 1.6);
          const q = Math.max(0, Math.min(1, signed ? Math.abs(val) / g.amax : (val - g.lo) / (g.hi - g.lo || 1)));
          const hue = signed ? (val >= 0 ? 'c1' : 'c2') : main;
          const cb = { x: cx - sw / 2 + e, y: cy - s / 2 + e, w: sw - 2 * e, h: s - 2 * e };
          wash(S, cb.x, cb.y, cb.w, cb.h, { c: hue, fa: 0.06 + 0.26 * q, op: 0.10 + 0.40 * q, r: 12, a, seed: 100 + idx * 7, id: 'heat-' + id, role: 'data-cell' });
          if (signed && Math.abs(val) > 1e-9 && Math.min(cb.w, cb.h) >= 48 && has(S, 'pip')) {
            S.pip(cb.x + 16, cb.y + 16, rPol, { c: hue, filled: val > 0, a });
          }
          glow(S, cb, lp, 12);
          const str = val.toFixed(c.nums[id].dec);
          if (fits(str, mf, sw * 0.8)) {
            const fs = Math.max(mf, Math.min(size, Math.floor((sw * 0.8) / (0.52 * str.length))));
            S.val(id, cx, cy, { size: fs, a, c: 'ink', live: lp > 0 ? lp : undefined });
          }
        }
        if (signed) {
          // +/- key: a filled pip on a c1 wash is +, a hollow pip on a c2 wash is -.
          const kx = x + w + s * 0.11 + Math.round(bm.lerp(28, 48)), kw = keyS * 2.3, kh = keyS * 1.7;
          [[1, -1], [-1, 1]].forEach(([sg, dy]) => {
            const hue = sg > 0 ? 'c1' : 'c2', ky = y + h / 2 + dy * (kh * 0.5 + 10) - kh / 2;
            wash(S, kx, ky, kw, kh, { c: hue, fa: 0.3, op: 0.5, r: 12, a: head, seed: 7 + sg, role: 'swatch' });
            if (has(S, 'pip')) S.pip(kx + 16, ky + 16, rPol, { c: hue, filled: sg > 0, a: head });
            S.label(kx + kw / 2 + 6, ky + kh / 2, sg > 0 ? '+' : '−', { size: keyS, font: 'num', c: 'ink', a: head, preserveCase: true, _kind: 'struct', struct: true });
          });
        }
      } else {
        // grid: paper-stock tiles inside the brackets, a thin 4B c4 frame on the hit column, and the crossing as a
        // c3 pill (C1 glow while it is the live focus). Tiles off the hit row and column sit at 0.45.
        const size = Math.max(mf, Math.min(Math.round(s * 0.42), 76));
        const ins = Math.max(Math.round(bm.lerp(6, 10)), s * 0.07);
        if (hit[1] != null && head > 0.002) {
          // thin 4B c4 frame as a hollow S.cell (an unfilled stroked S.rect would count the digits as boxed text)
          const fx = x + hit[1] * sw + ins * 0.55, fw = sw - ins * 1.1;
          if (has(S, 'cell')) S.cell(rrPts(fx, y + 4, fw, h - 8, 16), { hollow: true, fillAlpha: 0, lc: 'c4', w: 2.4, a: head, live: 0 });
          else S.rect(fx, y + 4, fw, h - 8, { c: 'c4', w: 'mark', r: 16, a: head, id: 'band-col' });
        }
        const focusCfg = has(S, 'focus') ? S.focus() : null;
        const defaultDim = (S && S.pal && S.pal.dark)
          ? 0.42
          : ((Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.dim != null) ? Ink.riso.ROSE_FOCUS.dim : 0.20);
        const targetDim = focusCfg && focusCfg.dim != null && Number.isFinite(Number(focusCfg.dim))
          ? Math.max(0, Math.min(1, Number(focusCfg.dim)))
          : defaultDim;
        let formSpot = 0;
        for (let i = 0; i < g.m; i++) for (let j = 0; j < g.n; j++) {
          const idx = i * g.n + j;
          if (Ink.itemP(state.reveal, idx, ni) <= 0) continue;
          const on = hit[0] === i || hit[1] === j;
          const lp = focusOf(idx, `a${i}${j}`);
          const effLive = on || lp > 0.05 ? lp : 0;
          if (effLive > formSpot) formSpot = effLive;
        }
        const spot = Math.max(0, Math.min(1, Math.max(formSpot, focusCfg && focusCfg.spotActive ? 1 : 0)));
        for (let i = 0; i < g.m; i++) for (let j = 0; j < g.n; j++) {
          const idx = i * g.n + j, p = Ink.itemP(state.reveal, idx, ni);
          if (p <= 0) continue;
          const cx = x + (j + 0.5) * sw, cy = y + (i + 0.5) * s, id = `a${i}${j}`;
          const on = hit[0] === i || hit[1] === j, both = hit[0] === i && hit[1] === j;
          const lp = focusOf(idx, id), a = Math.min(1, p * 1.6);
          if (both) {
            tile(S, { x: cx - sw / 2 + ins, y: cy - s / 2 + ins, w: sw - 2 * ins, h: s - 2 * ins }, { active: true, a });
            glow(S, { x: cx - sw / 2 + ins, y: cy - s / 2 + ins, w: sw - 2 * ins, h: s - 2 * ins }, lp);
            S.val(id, cx, cy, { size, a, c: 'c3', live: lp > 0 ? lp : undefined });
            continue;
          }
          const liveOff = !on && lp > 0.05;
          const k = lp <= 0.05 ? 0 : Math.min(1, (lp - 0.05) / 0.95);
          const cellLp = on || liveOff ? lp : 0;
          const peerRestAlpha = on ? 1 : 0.45 + 0.55 * Math.pow(k, 0.7);
          const spotDimFactor = spot > 0 ? 1 - Math.max(0, spot - cellLp) * (1 - targetDim) : 1;
          const ta = a * (on ? 1 : Math.min(peerRestAlpha, spotDimFactor));
          const isDimPeer = !on && !liveOff;
          const drawCell = () => {
            tile(S, { x: cx - sw / 2 + ins, y: cy - s / 2 + ins, w: sw - 2 * ins, h: s - 2 * ins }, { a: ta });
            glow(S, { x: cx - sw / 2 + ins, y: cy - s / 2 + ins, w: sw - 2 * ins, h: s - 2 * ins }, cellLp);
            S.val(id, cx, cy, { size, a: ta, c: 'ink', live: cellLp > 0 ? cellLp : undefined, ...(isDimPeer ? { spotDimmed: true } : {}) });
          };
          if (!on && has(S, 'dim')) S.dim(false, drawCell); else drawCell();
        }
      }
      drawAxisLabels(S, x, y, g.m, g.n, sw, s, s, mA, main, hit[0], hit[1], capS, head);
      if (hasCap) {
        drawCaptionStack(S, x + w / 2, y + h + s * 0.14 + 18, symS, capS, Boolean(mA.name), Boolean(mA.role), mA, g.m, g.n, main, head);
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
