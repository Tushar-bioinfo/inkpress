(function (global) { // matrix: up to 4 x 4 in big felt brackets. grid (look up), multiply (row times column + optional bias), heat (tone = value).
  'use strict';
  const Ink = global.Ink;
  const NUM = { type: 'number' };
  const MAT = { type: 'array', min: 1, max: 4, of: { type: 'array', min: 1, max: 4, of: NUM }, desc: '[[num]]{1..4} or {values, name?, role?, rows?, cols?}' };
  const VEC = { type: 'array', min: 1, max: 4, of: NUM, desc: '[num]{1..4} or {values, name?, role?, rows?, cols?}' };
  const OP_ANY = { desc: 'array or { values, name?, role?, rows?, cols? }' };
  const AXIS_META = { desc: 'role string or [names] or { role?, names? }' };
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
    const rowMeta = normalizeAxis(metaSrc.rows, rows, 'row', `${p}.rows`);
    const colMeta = normalizeAxis(metaSrc.cols, cols, 'col', `${p}.cols`);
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
    const topMeta = variant === 'multiply' ? null : { name: data.name, role: data.role, rows: data.rows, cols: data.cols };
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

  // Big square brackets in felt line around a block of rows x cols cells of size sw x sh at (x, y).
  function brackets(S, x, y, w, h, s, p, a) {
    const lip = Math.max(16, s * 0.17), pad = s * 0.11;
    for (const [x0, d] of [[x - pad, 1], [x + w + pad, -1]]) {
      S.path([[x0 + d * lip, y - pad], [x0, y - pad], [x0, y + h + pad], [x0 + d * lip, y + h + pad]], { w: 'hero', draw: p, a, sharp: true });
    }
  }
  const fits = (str, size, w) => String(str).length * 0.52 * size <= w;
  const approxTextW = (str, size) => String(str || '').length * 0.68 * size;
  const approxMathW = (tex, size) => {
    const s = String(tex || '').replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}\s^_]/g, '');
    return Math.max(0.8, s.length * 0.72) * size;
  };

  function drawShapeChip(S, cx, cy, rows, cols, cTok, capS, a) {
    const label = `${rows}\u00d7${cols}`;
    const chipW = Math.max(84, Math.round(approxTextW(label, capS) + 28));
    const chipH = Math.round(capS * 1.24);
    S.rect(cx - chipW / 2, cy - chipH / 2, chipW, chipH, { c: cTok, fc: cTok, fill: 'solid', w: 0, off: false, r: 8, a: a * 0.16 });
    S.label(cx, cy, label, { size: capS, font: 'num', c: 'ink', a, preserveCase: true, _kind: 'struct', struct: true });
  }

  function drawAxisLabels(S, x, y, rows, cols, sw, sh, sPad, meta, cTok, focusRow, focusCol, capS, a, isDark) {
    if (!meta) return;
    const w = cols * sw, h = rows * sh, brkPad = sPad * 0.11;
    const dimA = a * (isDark ? 0.45 : 0.42);
    if (meta.cols?.names) {
      const yCol = y - brkPad - capS * 0.72;
      meta.cols.names.forEach((nm, j) => {
        const lit = focusCol === j;
        S.label(x + (j + 0.5) * sw, yCol, nm, {
          size: capS, c: lit ? cTok : 'mute', a: lit ? a : dimA, _kind: 'struct', struct: true,
        });
      });
    }
    if (meta.cols?.role) {
      const yRole = y - brkPad - (meta.cols.names ? capS * 2.02 : capS * 0.78);
      S.label(x + w / 2, yRole, meta.cols.role, {
        size: capS, c: 'mute', a: a * 0.78, _kind: 'struct', struct: true,
      });
    }
    if (meta.rows?.names) {
      const xRow = x - brkPad - Math.max(14, capS * 0.35);
      meta.rows.names.forEach((nm, i) => {
        const lit = focusRow === i;
        S.label(xRow, y + (i + 0.5) * sh, nm, {
          size: capS, anchor: 'end', c: lit ? cTok : 'mute', a: lit ? a : dimA, _kind: 'struct', struct: true,
        });
      });
    }
    if (meta.rows?.role) {
      const maxRowW = meta.rows.names ? Math.max(...meta.rows.names.map((nm) => approxTextW(nm, capS))) + 18 : 0;
      const roleW = approxTextW(meta.rows.role, capS);
      if (roleW <= h + 28) {
        const rx = x - brkPad - Math.max(14, capS * 0.35) - maxRowW - capS * 0.65;
        S.g({ x: rx, y: y + h / 2, rot: -90 }, () => {
          S.label(0, 0, meta.rows.role, {
            size: capS, c: 'mute', a: a * 0.78, _kind: 'struct', struct: true,
          });
        });
      }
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
    const chipH = Math.round(capS * 1.24);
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
      const isDark = Boolean(S.pal && S.pal.dark);
      const head = Math.min(1, state.reveal * 1.15);
      const band = (x, y, w, h, id, a) => S.rect(x, y, w, h, { c: 'c3', fc: 'c3', fill: 'solid', w: 0, off: false, a: (a || 0.16) * head, id, wobble: 0.3 });

      if (v === 'multiply') {
        const capS = Math.max(mf, 34), symS = Math.max(mf, 40);
        const ops = [
          { rows: g.m, cols: g.n, meta: g.metaA, cTok: main },
          { rows: g.bm, cols: g.bn, meta: g.metaB, cTok: 'c4' },
          ...(g.hasBias ? [{ rows: g.m, cols: 1, meta: g.metaBias, cTok: 'c2' }] : []),
          { rows: g.m, cols: g.bn, meta: g.metaOut, cTok: 'c3' },
        ];
        const anySym = ops.some((o) => o.meta?.name);
        const anyRole = ops.some((o) => o.meta?.role);
        const chipH = Math.round(capS * 1.24);
        const capStackH = (anySym ? symS * 1.24 : 0) + (anyRole ? capS * 1.24 : 0) + chipH + 8;

        const maxR = Math.max(...ops.map((o) => o.rows));
        const padX = 16, padY = 12;
        const availW = box.w - 2 * padX, availH = box.h - 2 * padY;

        // Left margin needed by row names / rotated row role for each operand.
        const leftW = ops.map((o) => {
          const nw = o.meta?.rows?.names ? Math.max(...o.meta.rows.names.map((nm) => approxTextW(nm, capS))) + Math.max(18, capS * 0.45) : 0;
          const rw = o.meta?.rows?.role ? capS * 1.35 + 8 : 0;
          return nw + rw;
        });

        // Vertical height above each operand's top bracket.
        const topAboveBracket = ops.map((o) => (o.meta?.cols?.names ? capS * 1.38 : 0) + (o.meta?.cols?.role ? capS * 1.24 : 0));

        // Compact cell height: leave room for top labels, bottom caption stack, and breathing air.
        const maxTopExtra = Math.max(...topAboveBracket);
        const botReserve = 24 + capStackH;
        let sh = Math.min((availH - maxTopExtra - botReserve - 24) / (maxR + 0.24), maxR <= 2 ? 114 : maxR === 3 ? 98 : 82);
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
        if (box.w >= 1200 && coreW < 990) {
          const boost = Math.min(availW - coreW, 990 - coreW);
          opW = Math.min(165, opW + (boost * 0.45) / numGaps);
          sw = Math.min(142, sw + (boost * 0.55) / totalCols);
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

        if (k >= 0) {
          band(xA - sPad * 0.06, yA + fi * sh + sh * 0.06, wA + sPad * 0.12, sh * 0.88, 'band-a');
          if (termK != null && termK >= 0 && termK < g.n) {
            band(xA + termK * sw + sw * 0.06, yA + fi * sh + sh * 0.06, sw * 0.88, sh * 0.88, 'band-ak', 0.14 + 0.18 * lp);
          }
          band(xB + fj * sw + sw * 0.06, yB - sPad * 0.06, sw * 0.88, g.bm * sh + sPad * 0.12, 'band-b');
          if (termK != null && termK >= 0 && termK < g.bm) {
            band(xB + fj * sw + sw * 0.06, yB + termK * sh + sh * 0.06, sw * 0.88, sh * 0.88, 'band-bk', 0.14 + 0.18 * lp);
          }
          if (g.hasBias && biasActive) {
            band(xBias + sw * 0.06, yBias + fi * sh + sh * 0.06, sw * 0.88, sh * 0.88, 'band-bias', 0.14 + 0.18 * lp);
          }
          band(xC + fj * sw + sw * 0.06, yC + fi * sh + sh * 0.06, sw * 0.88, sh * 0.88, 'band-c', 0.30);
        }

        const size = Math.max(mf, Math.min(Math.round(Math.min(sw, sh * 0.76) * 0.56), 68));
        const opS = Math.max(mf, Math.min(68, Math.round(size * 0.96)));
        const mat = (x, y, rows, cn, cellFn) => {
          brackets(S, x, y, cn * sw, rows * sh, sPad, head, 1);
          for (let i = 0; i < rows; i++) for (let j = 0; j < cn; j++) cellFn(i, j, x + (j + 0.5) * sw, y + (i + 0.5) * sh);
        };
        const inLit = (on) => (fn) => (on && lp > 0 ? S.dim(false, fn) : fn());

        // Operand A
        mat(xA, yA, g.m, g.n, (i, j, x, y) => {
          const hot = i === fi && (termK == null || j === termK);
          const cellLive = termK != null && i === fi && j === termK && lp > 0 ? lp : undefined;
          inLit(hot)(() => S.val(`a${i}${j}`, x, y, { size, a: head, c: i === fi ? main : 'ink', live: cellLive }));
        });
        drawAxisLabels(S, xA, yA, g.m, g.n, sw, sh, sPad, g.metaA, main, fi, termK, capS, head, isDark);
        drawCaptionStack(S, xA + wA / 2, yCapStart, symS, capS, anySym, anyRole, g.metaA, g.m, g.n, main, head);

        // Operator ×
        const midAB = (xA + wA + sPad * 0.12 + (xB - sPad * 0.12 - leftW[1])) / 2;
        S.math(midAB, cy, '\\times', { size: opS, a: head, c: 'mute' });

        // Operand B / x
        mat(xB, yB, g.bm, g.bn, (i, j, x, y) => {
          const hot = j === fj && (termK == null || i === termK);
          const cellLive = termK != null && j === fj && i === termK && lp > 0 ? lp : undefined;
          inLit(hot)(() => S.val(`b${i}${j}`, x, y, { size, a: head, c: j === fj ? 'c4' : 'ink', live: cellLive }));
        });
        drawAxisLabels(S, xB, yB, g.bm, g.bn, sw, sh, sPad, g.metaB, 'c4', termK, fj, capS, head, isDark);
        drawCaptionStack(S, xB + wB / 2, yCapStart, symS, capS, anySym, anyRole, g.metaB, g.bm, g.bn, 'c4', head);

        // Optional bias + b
        if (g.hasBias) {
          const midBBias = (xB + wB + sPad * 0.12 + (xBias - sPad * 0.12 - leftW[2])) / 2;
          S.math(midBBias, cy, '+', { size: opS, a: head, c: 'mute' });
          mat(xBias, yBias, g.m, 1, (i, _j, x, y) => {
            const cellLive = biasActive && i === fi && lp > 0 ? lp : undefined;
            inLit(i === fi && biasActive)(() => S.val(`bias${i}`, x, y, { size, a: head, c: i === fi ? 'c2' : 'ink', live: cellLive }));
          });
          drawAxisLabels(S, xBias, yBias, g.m, 1, sw, sh, sPad, g.metaBias, 'c2', biasActive ? fi : -1, -1, capS, head, isDark);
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
          const hit = idx === k;
          const num = () => S.val(`c${i}${j}`, x, y, { size, a: Math.min(1, p * 1.5), c: hit ? 'c3' : 'ink', live: hit && lp > 0 ? lp : undefined });
          hit && lp > 0 ? S.dim(false, num) : num();
        });
        drawAxisLabels(S, xC, yC, g.m, g.bn, sw, sh, sPad, g.metaOut, 'c3', fi, fj, capS, head, isDark);
        drawCaptionStack(S, xC + wC / 2, yCapStart, symS, capS, anySym, anyRole, g.metaOut, g.m, g.bn, 'c3', head);
        return;
      }

      // grid and heat: one matrix, centred, with optional caption stack & row/col labels.
      const capS = Math.max(mf, 34), symS = Math.max(mf, 40);
      const mA = g.metaA || {};
      const hasCap = Boolean(mA.name || mA.role);
      const chipH = Math.round(capS * 1.24);
      const botReserve = hasCap ? (mA.name ? symS * 1.24 : 0) + (mA.role ? capS * 1.24 : 0) + chipH + 26 : 0;
      const topReserve = (mA.cols?.names ? capS * 1.38 : 0) + (mA.cols?.role ? capS * 1.24 : 0);
      const leftReserve = (mA.rows?.names ? Math.max(...mA.rows.names.map((nm) => approxTextW(nm, capS))) + 24 : 0) + (mA.rows?.role ? capS * 1.35 + 8 : 0);
      const L = Math.max(44, mf);
      const availW = Math.max(120, box.w - leftReserve - L * 1.6);
      const availH = Math.max(120, box.h - topReserve - botReserve - L * 1.1);
      const s = Math.min(availW / g.n, availH / g.m);
      const sw = v === 'heat' ? Math.min(availW / g.n, s * 1.7) : s;
      const w = g.n * sw, h = g.m * s;
      const x = box.x + leftReserve + (box.w - leftReserve - w) / 2;
      const y = box.y + topReserve + (box.h - topReserve - botReserve - h) / 2;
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
      drawAxisLabels(S, x, y, g.m, g.n, sw, s, s, mA, main, hit[0], hit[1], capS, head, isDark);
      if (hasCap) {
        drawCaptionStack(S, x + w / 2, y + h + s * 0.14 + 18, symS, capS, Boolean(mA.name), Boolean(mA.role), mA, g.m, g.n, main, head);
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
