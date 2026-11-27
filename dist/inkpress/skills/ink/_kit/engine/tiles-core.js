(function (global) {
  'use strict';

  // Core picture tiles (pack 'core'): seven shapes of data that any subject can use.
  // Built strictly with S's felt pens and palette tokens; numbers only through ctx.val.
  const Ink = (global.Ink = global.Ink || {});

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, p) => a + (b - a) * p;
  const seg = (q, a, b) => clamp((q - a) / (b - a), 0, 1);
  const easeOut = (p) => {
    const t = clamp(p, 0, 1);
    return 1 - (1 - t) * (1 - t);
  };
  const easeBack = (p) => {
    const t = clamp(p, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const DEG = Math.PI / 180;
  const pol = (r, deg) => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];
  const arcPts = (r, a0, a1, cx, cy) => {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 6));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const [x, y] = pol(r, a0 + ((a1 - a0) * i) / n);
      out.push([x + (cx || 0), y + (cy || 0)]);
    }
    return out;
  };
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.filter((v) => typeof v === 'number' && Number.isFinite(v))
    .map((v) => (String(v).split('.')[1] || '').length)));
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const hash01 = (k, seed) => (typeof Ink.hash01 === 'function' ? Ink.hash01(k, seed) : 0.5);

  function envCtx(S, ctx) {
    const c = ctx || {};
    return {
      main: c.main || 'c1',
      mf: Math.max(34, c.minFont || 34),
      val: typeof c.val === 'function' ? c.val : (id, x, y, opts) => S.val(id, x, y, opts),
    };
  }

  // ---------- 1. table (w 1.3) ----------
  const TABLE_W = 1.3;
  Ink.tile('table', {
    pack: 'core',
    use: 'small data table with header rule, lit row and cut rows (cols, rows, lit, cut)',
    w: TABLE_W,
    h: 1,
    schema: {
      type: 'object',
      req: {
        cols: { type: 'array', min: 2, max: 4, of: { type: 'string', max: 8 } },
        rows: {
          type: 'array',
          min: 2,
          max: 5,
          of: { type: 'array', min: 2, max: 4, of: { desc: 'string | number' } },
        },
      },
      opt: {
        lit: { type: 'number', int: true, min: 0, max: 4 },
        cut: { type: 'array', max: 5, of: { type: 'number', int: true, min: 0, max: 4 } },
        hl: { enum: ['plate', 'band', 'ledger'] },
      },
    },
    nums(p) {
      const out = {};
      const nc = p.cols.length;
      const colDec = [];
      for (let j = 0; j < nc; j++) {
        colDec.push(decOf(p.rows.map((r) => r[j])));
      }
      p.rows.forEach((row, i) => {
        for (let j = 0; j < nc; j++) {
          if (isNum(row[j])) {
            out[`c${i}_${j}`] = { value: row[j], dec: colDec[j] };
          }
        }
      });
      return out;
    },
    draw(S, p, T, q, ctx) {
      const { main, mf, val } = envCtx(S, ctx);
      const W = TABLE_W * T;
      const H = T;
      const cols = p.cols || [];
      const rows = p.rows || [];
      const nc = cols.length;
      const nr = rows.length;
      const cutSet = new Set(Array.isArray(p.cut) ? p.cut : []);
      const litIdx = p.lit != null ? p.lit : -1;
      const hl = p.hl === 'band' || p.hl === 'ledger' ? p.hl : 'plate';

      const colDec = cols.map((_, j) => decOf(rows.map((r) => r[j])));
      const colNumeric = cols.map((_, j) => rows.every((r) => isNum(r[j])));
      const cellStr = (v, j) => (isNum(v) ? v.toFixed(colDec[j]) : String(v));

      const padX = Math.max(6, T * 0.03);
      const colGap = Math.max(10, T * 0.05);
      const ruleGap = Math.max(4, T * 0.02);
      const brGutter = cutSet.size > 0 ? Math.min(46, Math.max(30, Math.round(W * 0.145))) : 0;
      const brOff = cutSet.size > 0 ? Math.min(34, Math.max(22, brGutter - 10)) : 34;
      const tableW = W - brGutter;

      function measure(bodyL) {
        const L = Math.max(mf, bodyL);
        const Lh = Math.max(mf, Math.min(46, Math.round(L * 1.04)));
        const colNeed = cols.map((name, j) => {
          const hw = String(name).length * 0.64 * Lh;
          const bw = Math.max(
            0,
            ...rows.map((r) => {
              const v = r[j];
              return cellStr(v, j).length * (isNum(v) ? 0.50 : 0.64) * L;
            })
          );
          return Math.max(hw, bw);
        });
        const needW = colNeed.reduce((s, v) => s + v, 0) + Math.max(0, nc - 1) * colGap + 2 * padX;
        const headH = Lh * 1.04;
        const rowH = L * 1.04;
        const needH = headH + ruleGap + nr * rowH;
        return { L, Lh, colNeed, needW, needH, headH, rowH };
      }

      const startL = Math.max(mf, Math.min(44, Math.round(T * 0.145)));
      let fit = measure(startL);
      for (let L = startL; L >= mf; L -= 1) {
        const m = measure(L);
        fit = m;
        if (m.needW <= tableW + 0.5 && m.needH <= H + 0.5) break;
      }

      if (fit.needW > tableW + 0.5 || fit.needH > H + 0.5) {
        S.issue(
          `table: ${nc} cols x ${nr} rows cannot fit inside ${Math.round(tableW)}x${Math.round(H)} at minFont ${mf}`,
          `increase T to >= ${Math.ceil(Math.max((fit.needW + brGutter) / TABLE_W, fit.needH))}, shorten cells/headers, or use fewer rows/cols`
        );
      }

      const rawExtraH = Math.max(0, H - fit.needH);
      const botReserve = cutSet.has(nr - 1) ? Math.min(32, Math.max(0, rawExtraH - 12)) : 0;
      const extraH = Math.max(0, rawExtraH - botReserve);
      const headH = fit.headH + extraH * 0.16;
      const rowH = fit.rowH + (extraH * 0.84) / Math.max(1, nr);
      const totH = headH + ruleGap + nr * rowH;
      const yTop = botReserve > 0 ? (-H / 2) : (-totH / 2);
      const yHead = yTop + headH * 0.5;
      const yRule = yTop + headH + ruleGap * 0.5;

      const sumNeed = fit.colNeed.reduce((s, v) => s + v, 0) || 1;
      let xLeft, xStart, availW;
      if (cutSet.size > 0) {
        const innerPadL = Math.min(11, padX + Math.max(0, (tableW - fit.needW) * 0.5));
        xLeft = -W / 2 + brGutter;
        xStart = xLeft + innerPadL;
        availW = Math.max(sumNeed, tableW - innerPadL - padX - Math.max(0, nc - 1) * colGap);
      } else {
        availW = Math.max(sumNeed, W - 2 * padX - Math.max(0, nc - 1) * colGap);
        xStart = -Math.min(W, sumNeed + Math.max(0, availW - sumNeed) + 2 * padX + Math.max(0, nc - 1) * colGap) / 2 + padX;
        xLeft = xStart - padX * 0.5;
      }
      const extraW = Math.max(0, availW - sumNeed);
      const colW = fit.colNeed.map((w) => w + (extraW * w) / sumNeed);
      const colX = [];
      let cx = xStart;
      for (let j = 0; j < nc; j++) {
        colX.push(cx);
        cx += colW[j] + (j < nc - 1 ? colGap : 0);
      }
      const xRight = cx + padX * 0.5;

      const headP = seg(q, 0, 0.34);
      if (headP > 0.01) {
        S.rect(xLeft, yTop, xRight - xLeft, headH, {
          c: main, fc: main, fill: 'solid', fillAlpha: 0.11, w: 0, off: false, a: headP,
        });
        S.line(xLeft, yTop, xRight, yTop, { c: 'ink', w: 'guide', a: 0.55, draw: headP });
        cols.forEach((name, j) => {
          const anchor = colNumeric[j] ? 'end' : 'start';
          const lx = colNumeric[j] ? colX[j] + colW[j] : colX[j];
          S.label(lx, yHead, name, { size: fit.Lh, font: 'display', c: 'ink', anchor, a: headP });
        });
        S.line(xLeft, yRule, xRight, yRule, { c: 'ink', w: clamp(T * 0.025, 4.5, 8.5), draw: headP });
      }

      const visibleCutRows = [];
      rows.forEach((row, i) => {
        const rp = seg(q, 0.22 + (i / nr) * 0.45, 0.42 + (i / nr) * 0.45);
        if (rp <= 0.01) return;
        const ryTop = yRule + ruleGap * 0.5 + i * rowH;
        const ry = ryTop + rowH * 0.5;
        const isLit = i === litIdx;
        const isCut = cutSet.has(i);

        // Ledger: alternating paper / paper2 row tint (solid, no stroke: never a card, never a pattern).
        if (hl === 'ledger') {
          S.rect(xLeft, ryTop + 1, xRight - xLeft, rowH - 2, {
            fc: i % 2 ? 'paper2' : 'paper', fill: 'solid', fillAlpha: 0.6, w: 0, off: false, a: rp,
          });
        }
        // Lit row, V4 (no tone / dots / hatch under text): 'plate' = Soft Pastel mini-plate + solid c3 bar,
        // 'band' = crayon wash + c3 underline, 'ledger' = c3 pip + c3 underline.
        if (isLit) {
          const inset = Math.max(4, Math.min(10, rowH * 0.08));
          const by0 = ryTop + inset;
          const bh = rowH - 2 * inset;
          const barW = clamp(T * 0.03, 6, 14);
          if (hl === 'plate') {
            const px = xLeft - barW;
            const pw = xRight - xLeft + 2 * barW;
            if (typeof S.plotBox === 'function') {
              S.plotBox(px, by0, pw, bh, { seed: 41 + i, a: rp });
            } else {
              S.rect(px, by0, pw, bh, { c: 'ink', w: 'guide', off: false, a: rp });
            }
            S.rect(px, by0, barW, bh, { c: 'c3', fc: 'c3', fill: 'solid', w: 0, off: false, a: rp });
          } else if (hl === 'band') {
            const band = [[xLeft - barW, by0 + 3], [xRight + barW * 0.6, by0 - 2], [xRight + barW, by0 + bh + 2], [xLeft - barW * 0.6, by0 + bh + 4]];
            if (typeof S.crayon === 'function') S.crayon(band, { c: 'c3', fa: 0.22, op: 0.26, seed: 77 + i, a: rp, role: 'row-highlight' });
            S.line(xLeft - barW, by0 + bh + 5, xRight + barW, by0 + bh + 3, { c: 'c3', w: clamp(T * 0.012, 2.5, 4), wobble: 0.6, a: rp });
          } else {
            const pr = clamp(rowH * 0.13, 6, 15);
            if (typeof S.pip === 'function') S.pip(xLeft - pr * 0.6, ry, pr, { c: 'c3', a: rp });
            S.line(colX[0], ry + rowH * 0.3, cx, ry + rowH * 0.3, { c: 'c3', w: clamp(T * 0.012, 2.5, 4), wobble: 0.5, a: rp });
          }
        }

        const cellA = (isCut ? 0.5 : 1) * rp;
        const cellC = 'ink';
        const sd = isCut ? { spotDimmed: true } : null;
        row.forEach((v, j) => {
          if (isNum(v)) {
            const vx = colNumeric[j] ? colX[j] + colW[j] : colX[j];
            const anchor = colNumeric[j] ? 'end' : 'start';
            val(`c${i}_${j}`, vx, ry, { size: fit.L, c: cellC, anchor, a: cellA, ...sd });
          } else {
            const anchor = colNumeric[j] ? 'end' : 'start';
            const vx = colNumeric[j] ? colX[j] + colW[j] : colX[j];
            S.label(vx, ry, String(v), { size: fit.L, c: cellC, anchor, a: cellA, ...sd });
          }
        });

        if (isCut) visibleCutRows.push({ i, ryTop, rp });

        const lineY = ryTop + rowH;
        const isLast = i === nr - 1;
        S.line(xLeft, lineY, xRight, lineY, {
          c: isLast ? 'ink' : 'mute',
          w: 'guide',
          a: (isLast ? 0.55 : 0.45) * rp,
          draw: rp,
        });
      });

      const sp = seg(q, 0.72, 1.0);
      if (visibleCutRows.length > 0 && sp > 0.01) {
        const runs = [];
        let curRun = [visibleCutRows[0]];
        for (let k = 1; k < visibleCutRows.length; k++) {
          const prev = curRun[curRun.length - 1];
          const cur = visibleCutRows[k];
          if (cur.i === prev.i + 1) {
            curRun.push(cur);
          } else {
            runs.push(curRun);
            curRun = [cur];
          }
        }
        runs.push(curRun);
        for (let ri = 0; ri < runs.length; ri++) {
          const run = runs[ri];
          const first = run[0];
          const last = run[run.length - 1];
          const runA = run.reduce((m, r) => Math.min(m, r.rp), 1);
          const runId = first.i === last.i
            ? ('cut-row-' + first.i)
            : ('cut-row-' + first.i + '-' + last.i);
          const yBoxTop = first.ryTop + 2;
          const yBoxBot = last.ryTop + rowH - 2;
          const rowBox = {
            x: xLeft,
            y: yBoxTop,
            w: xRight - xLeft,
            h: Math.max(4, yBoxBot - yBoxTop),
          };
          if (typeof S.rejectMark === 'function') {
            S.rejectMark(rowBox, {
              id: runId,
              p: sp,
              a: runA,
              offset: brOff,
            });
          } else {
            const brPadY = 8;
            const brHook = 16;
            const brW = 5.5;
            const bx = rowBox.x - brOff;
            const y0 = rowBox.y - brPadY;
            const y1 = rowBox.y + rowBox.h + brPadY;
            const ym = y0 + (y1 - y0) * sp;
            const pts = sp >= 0.98
              ? [[bx + brHook, y0], [bx, y0], [bx, y1], [bx + brHook, y1]]
              : [[bx + brHook, y0], [bx, y0], [bx, ym]];
            S.path(pts, { c: 'c2', w: brW, pen: '4b', reg: true, wobble: 0, a: runA });
          }
        }
      }
    },
  });

  // ---------- 2. tally (w 1) ----------
  function checkTallyOf(p) {
    if (p && p.of != null && p.total != null && p.of < p.total) {
      throw new Error(`tally: of (${p.of}) must be >= total (${p.total})`);
    }
  }

  Ink.tile('tally', {
    pack: 'core',
    use: 'counted units (dot, person, coin, dna, cell) with lit, cut, total and of',
    w: 1,
    h: 1,
    schema: {
      type: 'object',
      req: { total: { type: 'number', int: true, min: 1, max: 40 } },
      opt: {
        of: { type: 'number', int: true, min: 1, max: 40 },
        lit: { type: 'number', int: true, min: 0, max: 40 },
        cut: { type: 'number', int: true, min: 0, max: 40 },
        unit: { enum: ['dot', 'person', 'coin', 'dna', 'cell'] },
      },
    },
    nums(p) {
      checkTallyOf(p);
      return (p.of != null || p.total > 1) ? { total: { value: p.total, dec: 0 } } : {};
    },
    draw(S, p, T, q, ctx) {
      checkTallyOf(p);
      const { main, mf, val } = envCtx(S, ctx);
      const W = T;
      const H = T;
      const hasOf = p.of != null;
      const total = clamp(Math.round(p.total || 1), 1, 40);
      const ofCount = hasOf ? clamp(Math.round(p.of), total, 40) : total;
      const lit = clamp(Math.round(p.lit || 0), 0, total);
      const cut = clamp(Math.round(p.cut || 0), 0, total - lit);
      const unit = p.unit || 'dot';
      const showNum = hasOf || total > 1;
      const gridCount = hasOf ? ofCount : total;

      const pad = Math.max(6, T * 0.04);
      const gap = clamp(T * 0.05, 8, 16);
      const numSize = Math.max(mf, Math.min(48, Math.round(T * 0.165)));
      const numH = showNum ? numSize * 0.96 : 0;
      const gridW = W - 2 * pad;
      const gridH = H - 2 * pad - (showNum ? numH + gap : 0);

      if (showNum) {
        const totalStr = String(total);
        if (gridH < 24 || totalStr.length * 0.52 * numSize > W - 6) {
          S.issue(
            `tally: total label "${totalStr}" and unit grid do not fit inside ${Math.round(W)}x${Math.round(H)} at minFont ${mf}`,
            `increase T to >= ${Math.ceil(Math.max(mf * 2.5, totalStr.length * 0.52 * mf + 16))}`
          );
        }
      }

      const tallOf = hasOf && (unit === 'dna' || unit === 'person');
      const unitMetrics = (rVal) => {
        if (tallOf && unit === 'dna') {
          const sw = clamp(rVal * 0.31 * 0.24, 1.8, 3.8);
          return { w: 0.62 * rVal, h: 2.00 * rVal, top: rVal, sw, off: 0, inkW: 0.62 * rVal + sw, inkH: 2.00 * rVal + sw };
        }
        if (tallOf && unit === 'person') {
          const sw = clamp(rVal * 0.12, 1.8, 4.0);
          const off = Math.min(3.0, rVal * 0.10);
          return { w: 0.68 * rVal, h: 1.80 * rVal, top: 0.90 * rVal, sw, off, inkW: 0.68 * rVal + sw / 2 + Math.max(sw / 2, off), inkH: 1.80 * rVal + sw / 2 + Math.max(sw / 2, off) };
        }
        const sw = clamp(rVal * 0.18, 1.8, 4.5);
        const off = Math.min(3.0, rVal * 0.16);
        return { w: 2.0 * rVal, h: 2.0 * rVal, top: rVal, sw, off, inkW: 2.0 * rVal + sw / 2 + Math.max(sw / 2, off), inkH: 2.0 * rVal + sw / 2 + Math.max(sw / 2, off) };
      };

      let bestCols = 1;
      let cellW = Math.min(gridW, gridH);
      let cellH = cellW;
      let pitchX = 0;
      let pitchY = 0;
      let r = 2;
      let met = null;

      if (hasOf) {
        const maxCols = Math.min(12, gridCount);
        let bestH = 0;
        let bestRows = 1;
        for (let c = 1; c <= maxCols; c++) {
          const rCount = Math.ceil(gridCount / c);
          let lo = 2, hi = gridH * 0.5;
          for (let it = 0; it < 22; it++) {
            const mid = (lo + hi) / 2;
            const m = unitMetrics(mid);
            const needW = c * m.inkW + (c - 1) * 0.52 * m.inkW;
            const needH = rCount * m.inkH + (rCount - 1) * 0.22 * m.inkH;
            if (needW <= gridW && needH <= gridH) lo = mid; else hi = mid;
          }
          const m = unitMetrics(lo);
          if (c * m.inkW + (c - 1) * 0.52 * m.inkW <= gridW + 0.01 && rCount * m.inkH + (rCount - 1) * 0.22 * m.inkH <= gridH + 0.01) {
            if (m.h > bestH + 0.01) {
              bestH = m.h;
              bestCols = c;
              bestRows = rCount;
              r = lo;
              met = m;
            }
          }
        }
        if (!met) met = unitMetrics(r);
        pitchX = bestCols > 1 ? Math.min(met.inkW * 1.62, (gridW - met.inkW) / (bestCols - 1)) : met.inkW;
        pitchY = bestRows > 1 ? Math.min(met.inkH * 1.32, (gridH - met.inkH) / (bestRows - 1)) : met.inkH;
      } else {
        if (gridCount <= 4) {
          bestCols = gridCount;
          cellW = Math.min(gridW / gridCount, gridH);
        } else {
          const maxCols = Math.min(8, gridCount);
          let bestCell = 0;
          for (let c = 1; c <= maxCols; c++) {
            const rCount = Math.ceil(gridCount / c);
            const candidate = Math.min(gridW / c, gridH / rCount);
            if (candidate > bestCell + 0.01) {
              bestCell = candidate;
              bestCols = c;
            }
          }
          cellW = bestCell;
        }
        cellW = Math.max(8, cellW);
        cellH = cellW;
        if (gridCount === 1) {
          r = unit === 'person' ? (0.60 * H) / 1.70 : 0.30 * Math.min(W, H);
        } else if (gridCount <= 4) {
          r = unit === 'person' ? Math.min(cellW * 0.42, (gridH * 0.88) / 1.70) : Math.min(cellW * 0.39, gridH * 0.44);
        } else {
          r = unit === 'person' ? Math.min(cellW * 0.40, gridH * 0.38) : Math.min(cellW * 0.38, gridH * 0.35);
        }
      }
      const rowsN = Math.ceil(total / bestCols);
      cellW = Math.max(8, cellW);
      cellH = Math.max(8, cellH);

      r = Math.max(2, r);
      const uw = met ? met.sw : clamp(r * 0.18, 2, 5);
      const unitW = met ? met.w : 2.0 * r;
      const unitH = met ? met.h : (unit === 'person' ? 1.70 * r : 2.0 * r);
      const blockH = hasOf ? ((rowsN - 1) * pitchY + met.inkH) : ((rowsN - 1) * cellH + unitH);
      const contentH = blockH + (showNum ? gap + numH : 0);
      const yUnitTop = hasOf ? (-H / 2 + pad + (gridH - blockH) / 2) : -contentH / 2;
      const yFirstRow = (!hasOf && total === 1)
        ? (unit === 'person' ? -0.03 * r : 0)
        : (hasOf ? (yUnitTop + met.sw / 2 + met.top) : (yUnitTop + (unit === 'person' ? 0.82 * r : r)));
      const yNum = hasOf
        ? (-H / 2 + pad + gridH + gap + numSize * 0.46)
        : (yUnitTop + blockH + gap + numSize * 0.46);
      const blockCols = Math.min(total, bestCols);

      for (let k = 0; k < total; k++) {
        const row = Math.floor(k / bestCols);
        const col = k % bestCols;
        const inRow = row === rowsN - 1 ? total - row * bestCols : bestCols;
        const rowW = inRow * cellW;
        const ux = hasOf
          ? (-((blockCols - 1) * pitchX) / 2 + col * pitchX)
          : (total === 1 ? 0 : -rowW / 2 + (col + 0.5) * cellW);
        const uy = hasOf ? (yFirstRow + row * pitchY) : (yFirstRow + row * cellH);

        const kp = seg(q, (k / total) * 0.72, 0.13 + (k / total) * 0.72);
        if (kp <= 0.01) continue;
        const sc = easeBack(kp);
        const rk = Math.max(1.5, r * sc);

        const isLit = k < lit;
        const isCut = k >= total - cut;
        const cTok = isCut ? 'mute' : 'ink';
        const fcTok = isCut ? 'mute' : (isLit ? 'c3' : main);
        const fillKind = isLit ? 'solid' : 'shade';
        const ua = isCut ? 0.45 * kp : Math.min(1, kp * 2.2);
        const uOff = met ? met.off * sc : Math.min(3.5, rk * 0.18);

        if (unit === 'person' && tallOf) {
          const hr = Math.max(1, rk * 0.24);
          const hy = uy - rk * 0.66;
          const syTop = hy + hr * 1.15;
          const syBot = uy + rk * 0.90;
          const sw = rk * 0.34;
          S.poly(
            [
              [ux - sw * 0.85, syBot],
              [ux - sw * 0.95, mix(syBot, syTop, 0.58)],
              [ux - sw * 0.52, syTop],
              [ux + sw * 0.52, syTop],
              [ux + sw * 0.95, mix(syBot, syTop, 0.58)],
              [ux + sw * 0.85, syBot],
            ],
            { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, wobble: 0.4, a: ua }
          );
          S.circle(ux, hy, hr, { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, overshoot: 0, wobble: 0.4, a: ua });
        } else if (unit === 'person') {
          const hr = Math.max(1, rk * 0.34);
          const hy = uy - rk * 0.48;
          const syTop = hy + hr * 1.15;
          const syBot = uy + rk * 0.88;
          const sw = rk * 0.86;
          S.poly(
            [
              [ux - sw, syBot],
              [ux - sw * 0.92, mix(syBot, syTop, 0.55)],
              [ux - sw * 0.42, syTop],
              [ux + sw * 0.42, syTop],
              [ux + sw * 0.92, mix(syBot, syTop, 0.55)],
              [ux + sw, syBot],
            ],
            { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, wobble: 0.4, a: ua }
          );
          S.circle(ux, hy, hr, { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, overshoot: 0, wobble: 0.4, a: ua });
        } else if (unit === 'coin') {
          const innerC = isLit ? 'paper' : 'ink';
          S.circle(ux, uy, rk, { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, overshoot: 0, wobble: 0.4, a: ua });
          S.circle(ux, uy, rk * 0.64, { c: innerC, fill: null, w: Math.max(1.4, uw * 0.58), overshoot: 0, wobble: 0.3, a: ua * 0.9 });
          S.line(ux, uy - rk * 0.34, ux, uy + rk * 0.34, { c: innerC, w: Math.max(1.6, uw * 0.72), wobble: 0.2, a: ua });
        } else if (unit === 'cell') {
          const innerC = isLit ? 'paper' : 'ink';
          S.circle(ux, uy, rk, { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, overshoot: 0, wobble: 0.4, a: ua });
          S.circle(ux + rk * 0.08, uy - rk * 0.06, Math.max(1.8, rk * 0.30), { c: innerC, fc: innerC, fill: 'solid', w: 0, off: false, overshoot: 0, a: ua });
        } else if (unit === 'dna') {
          const amp = rk * (tallOf ? 0.31 : 0.58);
          const kHelix = (tallOf ? 1.32 : 0.88) * Math.PI, uCross = 0.5 / (tallOf ? 1.32 : 0.88);
          const pockets = tallOf ? [[-0.98, -uCross], [-uCross, uCross], [uCross, 0.98]] : [[-uCross, uCross]];
          pockets.forEach(([ua0, ub0]) => {
            const eyePts = [];
            for (let j = 0; j <= 8; j++) {
              const u = mix(ua0, ub0, j / 8);
              eyePts.push([ux + amp * Math.cos(u * kHelix), uy + u * rk]);
            }
            for (let j = 8; j >= 0; j--) {
              const u = mix(ua0, ub0, j / 8);
              eyePts.push([ux - amp * Math.cos(u * kHelix), uy + u * rk]);
            }
            S.poly(eyePts, { c: false, fc: fcTok, fill: fillKind, w: 0, off: false, a: ua });
          });
          const rungW = tallOf ? clamp(amp * 0.16, 1.3, 2.8) : clamp(rk * 0.13, 1.4, 3.2);
          const rungs = tallOf ? [-0.78, -0.22, 0.22, 0.78] : [-0.82, -0.27, 0.27, 0.82];
          rungs.forEach((u) => {
            const rx = Math.abs(amp * Math.cos(u * kHelix)), ry = uy + u * rk;
            const rc = isLit && (tallOf || Math.abs(u) < uCross) ? 'paper' : cTok;
            S.line(ux - rx, ry, ux + rx, ry, { c: rc, w: rungW, wobble: 0.2, a: ua });
          });
          const s1 = [], s2 = [];
          for (let j = 0; j <= 16; j++) {
            const u = mix(-1, 1, j / 16), dx = amp * Math.cos(u * kHelix), yy = uy + u * rk;
            s1.push([ux + dx, yy]);
            s2.push([ux - dx, yy]);
          }
          const strandW = tallOf ? clamp(amp * 0.24, 1.8, 4.0) : clamp(rk * 0.20, 2.0, 4.8);
          S.path(s1, { c: cTok, w: strandW, wobble: 0.3, a: ua });
          S.path(s2, { c: cTok, w: strandW, wobble: 0.3, a: ua });
        } else {
          S.circle(ux, uy, rk, { c: cTok, fc: fcTok, fill: fillKind, w: uw, offX: uOff, offY: uOff, overshoot: 0, wobble: 0.4, a: ua });
        }
      }

      const numA = seg(q, 0.72, 1.0);
      if (showNum && numA > 0.01) {
        val('total', 0, yNum, { size: numSize, c: 'ink', anchor: 'middle', a: numA });
      }
    },
  });

  // ---------- 3. curve (w 1.2) ----------
  const CURVE_W = 1.2;
  Ink.tile('curve', {
    pack: 'core',
    use: 'small line plot with axes, optional second line and marked point (y, y2, mark)',
    w: CURVE_W,
    h: 1,
    schema: {
      type: 'object',
      req: { y: { type: 'array', min: 4, max: 12, of: { type: 'number' } } },
      opt: {
        y2: { type: 'array', min: 4, max: 12, of: { type: 'number' } },
        mark: { type: 'number', int: true, min: 0, max: 11 },
      },
    },
    draw(S, p, T, q, ctx) {
      const { main } = envCtx(S, ctx);
      const W = CURVE_W * T;
      const H = T;
      const y = p.y || [];
      const y2 = Array.isArray(p.y2) && p.y2.length >= 2 ? p.y2 : null;

      const padL = T * 0.10;
      const padR = T * 0.07;
      const padT = T * 0.08;
      const padB = T * 0.11;
      const axX0 = -W / 2 + padL;
      const axX1 = W / 2 - padR;
      const axY0 = -H / 2 + padT;
      const axY1 = H / 2 - padB;
      const pw = axX1 - axX0;
      const ph = axY1 - axY0;

      const allY = y2 ? y.concat(y2) : y;
      const rawLo = Math.min(...allY);
      const rawHi = Math.max(...allY);
      const span = rawHi - rawLo || 1;
      const yLo = rawLo - span * 0.14;
      const yHi = rawHi + span * 0.14;

      const xInset = pw * 0.06;
      const px = (i, n) => axX0 + xInset + (n > 1 ? (i / (n - 1)) * (pw - 2 * xInset) : (pw - 2 * xInset) * 0.5);
      const py = (v) => axY1 - ((v - yLo) / (yHi - yLo)) * ph;

      const axP = seg(q, 0, 0.36);
      if (axP > 0.01) {
        const axW = clamp(T * 0.02, 3.5, 6);
        S.line(axX0, axY0, axX0, axY1, { c: 'ink', w: axW, draw: axP });
        S.line(axX0, axY1, axX1, axY1, { c: 'ink', w: axW, draw: axP });
        const tickLen = clamp(T * 0.04, 6, 12);
        const tickW = clamp(T * 0.012, 2.2, 3.5);
        [0.18, 0.50, 0.82].forEach((u) => {
          const tx = axX0 + u * pw;
          S.line(tx, axY1 - tickLen * 0.35, tx, axY1 + tickLen * 0.75, { c: 'ink', w: tickW, a: axP });
          const ty = axY1 - u * ph;
          S.line(axX0 - tickLen * 0.75, ty, axX0 + tickLen * 0.35, ty, { c: 'ink', w: tickW, a: axP });
        });
      }

      const line1P = seg(q, 0.30, 0.85);
      const pts1 = y.map((v, i) => [px(i, y.length), py(v)]);
      if (line1P > 0.01 && pts1.length >= 2) {
        S.path(pts1, { c: main, w: clamp(T * 0.028, 4.8, 8.5), wobble: 0.6, draw: line1P });
      }

      if (y2) {
        const line2P = seg(q, 0.38, 0.90);
        const pts2 = y2.map((v, i) => [px(i, y2.length), py(v)]);
        if (line2P > 0.01 && pts2.length >= 2) {
          S.path(pts2, { c: 'c2', w: clamp(T * 0.02, 3.5, 6), wobble: 0.5, draw: line2P });
        }
      }

      if (p.mark != null && y.length > 0) {
        const mi = clamp(Math.round(p.mark), 0, y.length - 1);
        const [mx, my] = pts1[mi];
        const markP = seg(q, 0.76, 1.0);
        if (markP > 0.01) {
          S.line(mx, my, mx, axY1, { c: 'c3', w: clamp(T * 0.014, 2.5, 4), dash: [7, 5], draw: markP });
          const mr = clamp(T * 0.036, 5.5, 11) * easeBack(markP);
          S.circle(mx, my, Math.max(1.5, mr), {
            c: 'ink', fc: 'c3', fill: 'solid', w: clamp(T * 0.014, 2.2, 4), off: false, overshoot: 0, wobble: 0.4, a: markP,
          });
        }
      }
    },
  });

  // ---------- 4. vessel (w 0.8) ----------
  const VESSEL_W = 0.8;
  function uPath(X, top, bot, r) {
    return [
      [-X, top],
      [-X, bot - r],
      ...arcPts(r, 180, 90, -X + r, bot - r),
      [X - r, bot],
      ...arcPts(r, 90, 0, X - r, bot - r),
      [X, top],
    ];
  }
  function vesselDots(count) {
    const list = [];
    while (list.length < count) {
      const k = list.length;
      let best = [0.5, 0.5];
      let bestD = -1;
      for (let m = 0; m < 24; m++) {
        const u = hash01(`vessel:${k}:${m}:u`, 7);
        const v = hash01(`vessel:${k}:${m}:v`, 7);
        let d = Infinity;
        for (const pt of list) d = Math.min(d, Math.hypot(u - pt[0], v - pt[1]));
        if (d > bestD) { bestD = d; best = [u, v]; }
      }
      list.push(best);
    }
    return list;
  }

  Ink.tile('vessel', {
    pack: 'core',
    use: 'open vessel with liquid level and optional floating dots (level, count)',
    w: VESSEL_W,
    h: 1,
    schema: {
      type: 'object',
      req: { level: { type: 'number', min: 0, max: 1 } },
      opt: { count: { type: 'number', int: true, min: 0, max: 12 } },
    },
    draw(S, p, T, q, ctx) {
      const { main } = envCtx(S, ctx);
      const W = VESSEL_W * T;
      const H = T;
      const lip = clamp(W * 0.085, 7, 16);
      const padY = clamp(H * 0.07, 10, 20);
      const bw = W - 2 * lip;
      const bh = H - 2 * padY;
      const X = bw / 2;
      const top = -H / 2 + padY;
      const bot = H / 2 - padY;
      const t = clamp(bw * 0.085, 7, 16);
      const r = Math.min(24, bw * 0.14);
      const ri = Math.max(4, r - t);

      const outer = uPath(X, top, bot, r);
      const inner = uPath(X - t, top, bot - t, ri);

      const level = clamp(p.level != null ? p.level : 0.6, 0, 1);
      const liqP = seg(q, 0.38, 0.88);
      if (level > 0.01 && liqP > 0.01) {
        const effLevel = clamp(level * easeOut(liqP), 0.04, 0.94);
        const ys = bot - t - effLevel * (bh - t - padY * 0.4);
        const amp = clamp(bw * 0.022, 2, 4.5);
        const surf = [];
        for (let i = 0; i <= 22; i++) {
          const u = i / 22;
          surf.push([
            -X + t + u * (bw - 2 * t),
            ys + amp * Math.sin(2 * Math.PI * 1.15 * u + 0.4) + amp * 0.35 * Math.sin(2 * Math.PI * 2.7 * u - 1.2),
          ]);
        }
        const liquid = [...surf, ...uPath(X - t, ys, bot - t, ri).reverse()];
        S.poly(liquid, { w: 0, fill: 'tone2', fc: main, offX: Math.min(4, bw * 0.025), offY: Math.min(4, bw * 0.025), wobble: 0.5, a: Math.min(1, liqP * 1.8) });

        const count = clamp(Math.round(p.count || 0), 0, 12);
        if (count > 0 && level > 0.04) {
          const pr = clamp(bw * 0.04, 3.8, 8.5);
          const list = vesselDots(count);
          const x0 = -X + t + pr + 5;
          const x1 = X - t - pr - 5;
          const y0 = Math.min(bot - t - pr - 4, ys + pr + 7);
          const y1 = Math.max(y0, bot - t - pr - 4);
          list.forEach(([u, v], k) => {
            const dp = seg(q, 0.66 + (k / count) * 0.22, 0.78 + (k / count) * 0.20);
            if (dp <= 0.01) return;
            const rr = Math.max(1, pr * easeBack(dp));
            S.dot(x0 + u * (x1 - x0), y0 + v * (y1 - y0), rr, { c: 'ink', fc: 'ink', fill: 'solid', a: dp });
          });
        }

        S.path(surf, { c: 'ink', w: clamp(T * 0.018, 3.2, 6), wobble: 0.4, a: Math.min(1, liqP * 1.8) });
      }

      const wallP = seg(q, 0, 0.36);
      if (wallP > 0.01) {
        S.poly([...outer, ...inner.slice().reverse()], {
          w: 0, fill: 'shade', fc: 'mute', offX: Math.min(4, bw * 0.025), offY: Math.min(4, bw * 0.025), wobble: 0.4, a: wallP,
        });
        S.path(outer, { c: 'ink', w: clamp(T * 0.028, 5, 9), draw: wallP });
        S.path(inner, { c: 'ink', w: clamp(T * 0.016, 3, 5.5), draw: seg(q, 0.08, 0.42) });
      }

      const lipP = seg(q, 0.24, 0.45);
      if (lipP > 0.01) {
        const lipW = clamp(T * 0.025, 4.5, 8.5);
        S.line(-X - lip, top, -X + t, top, { c: 'ink', w: lipW, wobble: 0.3, draw: lipP });
        S.line(X - t, top, X + lip, top, { c: 'ink', w: lipW, wobble: 0.3, draw: lipP });
        const tickLen = clamp(bw * 0.12, 8, 20);
        [0.25, 0.5, 0.75].forEach((u) => {
          const ty = mix(bot - t, top + padY * 0.4, u);
          S.line(-X + t + 2, ty, -X + t + tickLen, ty, { c: 'ink', w: 'guide', a: 0.65 * lipP, draw: lipP });
        });
      }
    },
  });

  // ---------- 5. graph (w 1.1) + alias net ----------
  const GRAPH_W = 1.1;
  Ink.tile('graph', {
    pack: 'core',
    use: 'nodes and links (nodes, edges, directed, lit), or layered net (layers)',
    w: GRAPH_W,
    h: 1,
    schema: {
      type: 'object',
      opt: {
        nodes: {
          type: 'array',
          min: 2,
          max: 8,
          of: {
            type: 'object',
            opt: { at: { type: 'array', min: 2, max: 2, of: { type: 'number', min: 0, max: 1 } } },
          },
        },
        edges: { type: 'array', max: 32, of: { type: 'array', min: 2, max: 2, of: { type: 'number', int: true, min: 0, max: 19 } } },
        directed: { type: 'bool' },
        lit: { type: 'array', max: 20, of: { type: 'number', int: true, min: 0, max: 19 } },
        layers: { type: 'array', min: 2, max: 4, of: { type: 'number', int: true, min: 1, max: 5 } },
      },
    },
    draw(S, p, T, q, ctx) {
      const { main } = envCtx(S, ctx);
      const W = GRAPH_W * T;
      const H = T;
      const litSet = new Set(Array.isArray(p.lit) ? p.lit : []);
      const isLayered = Array.isArray(p.layers) && p.layers.length >= 2;
      if (isLayered && q <= 0.002) return;

      const netHash01 = (k, seed) => {
        if (typeof Ink.hash01 === 'function') return Ink.hash01(k, seed || 0);
        let h = (2166136261 ^ (Number(seed) || 0)) >>> 0;
        const s = String(k);
        for (let i = 0; i < s.length; i++) {
          h ^= s.charCodeAt(i);
          h = Math.imul(h, 16777619) >>> 0;
        }
        h ^= h >>> 15;
        h = Math.imul(h, 2246822507) >>> 0;
        h ^= h >>> 13;
        return (h >>> 0) / 4294967296;
      };

      let coords = [];
      let edges = [];
      let nr;

      if (isLayered) {
        const layers = p.layers;
        const L = layers.length;
        const maxCol = Math.max(...layers);
        const padX = clamp(W * 0.11, 16, 36);
        const padY = clamp(H * 0.11, 16, 36);
        const iw = W - 2 * padX;
        const ih = H - 2 * padY;
        nr = clamp(Math.min(ih / (maxCol * 2.7), iw / (L * 3.4)), 7, 20);
        const colOffsets = [];
        layers.forEach((cnt, ci) => {
          const x = mix(-iw / 2, iw / 2, ci / (L - 1));
          const spanY = maxCol > 1 ? ih * ((cnt - 1) / (maxCol - 1)) : 0;
          colOffsets.push(coords.length);
          for (let ri = 0; ri < cnt; ri++) {
            const y = cnt === 1 ? 0 : mix(-spanY / 2, spanY / 2, ri / (cnt - 1));
            coords.push([x, y]);
          }
        });
        for (let ci = 0; ci < L - 1; ci++) {
          for (let a = 0; a < layers[ci]; a++) {
            for (let b = 0; b < layers[ci + 1]; b++) {
              edges.push([colOffsets[ci] + a, colOffsets[ci + 1] + b]);
            }
          }
        }
      } else {
        const nodes = Array.isArray(p.nodes) && p.nodes.length >= 2 ? p.nodes : [{}, {}, {}];
        const N = nodes.length;
        const padX = clamp(W * 0.13, 18, 40);
        const padY = clamp(H * 0.13, 18, 40);
        const iw = W - 2 * padX;
        const ih = H - 2 * padY;
        nr = clamp(Math.min(W, H) * (N <= 4 ? 0.088 : 0.072), 8, 22);
        const rx = iw * 0.44;
        const ry = ih * 0.44;
        coords = nodes.map((nd, i) => {
          if (nd && Array.isArray(nd.at) && nd.at.length === 2) {
            return [mix(-iw / 2, iw / 2, clamp(nd.at[0], 0, 1)), mix(-ih / 2, ih / 2, clamp(nd.at[1], 0, 1))];
          }
          const ang = -90 + (360 * i) / N;
          return [rx * Math.cos(ang * DEG), ry * Math.sin(ang * DEG)];
        });
        edges = Array.isArray(p.edges) ? p.edges : [];
      }

      const directed = Boolean(p.directed);
      const seedVal = p.seed != null ? Number(p.seed) : 5;
      const seedKey = isLayered ? String(p.seed != null ? p.seed : p.layers.join('-')) : '';
      const edgeP = seg(q, 0.34, 0.96);
      if (edgeP > 0.01 && edges.length > 0) {
        edges.forEach((e, idx) => {
          if (!Array.isArray(e) || e.length < 2) return;
          const a = coords[e[0]];
          const b = coords[e[1]];
          if (!a || !b) return;
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const dist = Math.hypot(dx, dy);
          if (dist <= nr * 2 + 4) return;
          const ux = dx / dist;
          const uy = dy / dist;
          const x0 = a[0] + ux * (nr + 3);
          const y0 = a[1] + uy * (nr + 3);
          const x1 = b[0] - ux * (nr + (directed ? 6 : 3));
          const y1 = b[1] - uy * (nr + (directed ? 6 : 3));
          const u = edges.length > 1 ? idx / (edges.length - 1) : 0;
          const ep = seg(edgeP, u * 0.62, u * 0.62 + 0.38);
          if (ep <= 0.01) return;
          if (isLayered) {
            const wt = netHash01(`net-e-${seedKey}-${e[0]}-${e[1]}`, seedVal);
            const ew = mix(1.0, 2.0, wt);
            const ea = mix(0.24, 0.88, wt) * ep;
            if (directed) {
              S.arrow(x0, y0, x1, y1, { c: 'mute', w: ew, a: ea, draw: ep, wobble: 0.25 });
            } else {
              S.line(x0, y0, x1, y1, { c: 'mute', w: ew, a: ea, draw: ep, wobble: 0.25 });
            }
          } else if (directed) {
            S.arrow(x0, y0, x1, y1, { c: 'mute', w: 'guide', draw: ep });
          } else {
            S.line(x0, y0, x1, y1, { c: 'mute', w: 'guide', draw: ep });
          }
        });
      }

      if (isLayered) {
        const drawNodes = () => {
          coords.forEach(([nx, ny], i) => {
            const u = coords.length > 1 ? i / (coords.length - 1) : 0;
            const np = seg(q, u * 0.16, u * 0.16 + 0.18);
            if (np <= 0.01) return;
            const r = Math.max(2, nr * easeBack(np));
            const isLit = litSet.has(i);
            const act = netHash01(`net-n-${seedKey}-${i}`, seedVal);
            S.circle(nx, ny, r, {
              c: 'ink',
              fc: isLit ? 'c3' : main,
              fill: 'solid',
              fillAlpha: isLit ? 0.84 : mix(0.08, 0.78, act),
              w: 2.2,
              off: false,
              overshoot: 0,
              wobble: 0.3,
              a: Math.min(1, np * 1.6),
            });
          });
        };
        if (typeof S.g === 'function') S.g({ reg: true }, drawNodes);
        else drawNodes();
      } else {
        const nodeW = clamp(T * 0.02, 3.2, 6);
        const nodeOff = Math.min(4, nr * 0.22);
        coords.forEach(([nx, ny], i) => {
          const u = coords.length > 1 ? i / (coords.length - 1) : 0;
          const np = seg(q, u * 0.16, u * 0.16 + 0.18);
          if (np <= 0.01) return;
          const r = Math.max(2, nr * easeBack(np));
          const isLit = litSet.has(i);
          S.circle(nx, ny, r, {
            c: 'ink',
            fc: isLit ? 'c3' : main,
            fill: isLit ? 'solid' : 'shade',
            w: nodeW,
            offX: nodeOff,
            offY: nodeOff,
            overshoot: 0,
            wobble: 0.5,
            a: Math.min(1, np * 1.6),
          });
        });
      }
    },
  });

  // Alias `net`: `graph` with `layers: [n0, n1, ...]` (2-4 columns of 1-5 nodes, every node joined to every node of the next column).
  Ink.tileAlias('net', 'graph');

  // ---------- 6. doc (w 0.85, h 1.1) ----------
  const DOC_W = 0.85;
  const DOC_H = 1.1;
  Ink.tile('doc', {
    pack: 'core',
    use: 'folded-corner page with text strokes, lit, cut and added lines (lines, lit, cut, add)',
    w: DOC_W,
    h: DOC_H,
    schema: {
      type: 'object',
      req: { lines: { type: 'number', int: true, min: 4, max: 7 } },
      opt: {
        lit: { type: 'array', max: 7, of: { type: 'number', int: true, min: 0, max: 6 } },
        cut: { type: 'array', max: 7, of: { type: 'number', int: true, min: 0, max: 6 } },
        add: { type: 'array', max: 7, of: { type: 'number', int: true, min: 0, max: 6 } },
      },
    },
    draw(S, p, T, q, ctx) {
      const { main } = envCtx(S, ctx);
      const W = DOC_W * T;
      const H = DOC_H * T;
      const sw = W * 0.82;
      const sh = H * 0.88;
      const x0 = -sw / 2;
      const x1 = sw / 2;
      const y0 = -sh / 2;
      const y1 = sh / 2;
      const fold = sw * 0.25;

      const sheetPts = [
        [x0, y0],
        [x1 - fold, y0],
        [x1, y0 + fold],
        [x1, y1],
        [x0, y1],
      ];
      const shOff = clamp(T * 0.022, 4, 7);
      const pageP = seg(q, 0, 0.45);
      if (pageP > 0.01) {
        S.poly(
          sheetPts.map(([px, py]) => [px + shOff, py + shOff]),
          { w: 0, fill: 'shade', fc: 'mute', off: false, sharp: true, a: pageP }
        );
        S.poly(sheetPts, {
          c: 'ink', fc: 'paper2', fill: 'solid', off: false, sharp: true,
          w: clamp(T * 0.024, 4.5, 8), a: pageP,
        });
        S.poly(
          [[x1 - fold, y0], [x1 - fold, y0 + fold], [x1, y0 + fold]],
          { c: 'ink', fc: main, fill: 'shade', off: false, sharp: true, w: clamp(T * 0.016, 3, 5.5), a: seg(q, 0.16, 0.50) }
        );
      }

      const n = clamp(Math.round(p.lines || 5), 4, 7);
      const litSet = new Set(Array.isArray(p.lit) ? p.lit : []);
      const cutSet = new Set(Array.isArray(p.cut) ? p.cut : []);
      const addSet = new Set(Array.isArray(p.add) ? p.add : []);

      const padX = sw * 0.14;
      const lx0 = x0 + padX;
      const bodyMaxW = sw - 2 * padX;
      const headMaxW = Math.max(bodyMaxW * 0.45, x1 - fold - sw * 0.08 - lx0);
      const yStart = y0 + sh * 0.14;
      const yBodyStart = y0 + fold + sh * 0.10;
      const yEnd = y1 - sh * 0.12;
      const lineW = clamp(T * 0.02, 3.5, 6.5);
      const bandH = clamp(sh * 0.11, 16, 26);

      for (let i = 0; i < n; i++) {
        const lp = seg(q, 0.34 + (i / n) * 0.50, 0.48 + (i / n) * 0.50);
        if (lp <= 0.01) continue;
        const ly = i === 0 ? yStart : mix(yBodyStart, yEnd, (i - 1) / Math.max(1, n - 2));
        const lenFrac = 0.52 + 0.44 * hash01('doc:line:' + i, 11);
        const lw = i === 0 ? headMaxW * (0.68 + 0.28 * hash01('doc:line:0', 11)) : bodyMaxW * lenFrac;
        const lx1 = lx0 + lw;

        const isLit = litSet.has(i);
        const isCut = cutSet.has(i);
        const isAdd = addSet.has(i);

        if (isLit) {
          S.rect(lx0 - 5, ly - bandH / 2, lw + 10, bandH, {
            c: 'c3', fc: 'c3', fill: 'dots3', w: 0, off: false, r: 2, a: lp,
          });
        }
        if (isAdd) {
          const gx = x0 + padX * 0.48;
          S.line(gx, ly - bandH * 0.38, gx, ly + bandH * 0.38, {
            c: 'c3', w: clamp(T * 0.014, 2.5, 4), wobble: 0.2, draw: lp,
          });
        }

        if (isCut) {
          S.line(lx0, ly, lx1, ly, {
            c: 'ink', w: lineW, wobble: 0.4, a: 0.50, draw: lp,
          });
          const sp = seg(q, 0.76, 1.0);
          if (sp > 0.01) {
            const gx = x0 + padX * 0.44;
            const hook = clamp(sw * 0.045, 5, 10);
            const y0b = ly - bandH * 0.42;
            const y1b = ly + bandH * 0.42;
            const ymb = y0b + (y1b - y0b) * sp;
            const brPts = sp >= 0.98
              ? [[gx + hook, y0b], [gx, y0b], [gx, y1b], [gx + hook, y1b]]
              : [[gx + hook, y0b], [gx, y0b], [gx, ymb]];
            S.path(brPts, {
              c: 'c2', w: clamp(T * 0.014, 2.5, 4.2), pen: '4b', reg: true, wobble: 0, a: lp,
            });
          }
        } else {
          const strokeC = isAdd ? 'c3' : 'ink';
          const strokeW = i === 0 ? clamp(lineW * 1.3, 4.5, 8) : lineW;
          S.line(lx0, ly, lx1, ly, {
            c: strokeC, w: strokeW, wobble: 0.4, draw: lp,
          });
        }
      }
    },
  });

  // ---------- 7. line (w 1.5, h 0.6) ----------
  const LINE_W = 1.5;
  const LINE_H = 0.6;
  Ink.tile('line', {
    pack: 'core',
    use: 'number line with end values, lollipop marks and shaded span (min, max, marks, span)',
    w: LINE_W,
    h: LINE_H,
    schema: {
      type: 'object',
      req: { min: { type: 'number' }, max: { type: 'number' } },
      opt: {
        ticks: { type: 'number', int: true, min: 3, max: 5 },
        marks: { type: 'array', max: 8, of: { type: 'number' } },
        span: { type: 'array', min: 2, max: 2, of: { type: 'number' } },
      },
    },
    nums(p) {
      const dec = decOf([p.min, p.max]);
      return {
        min: { value: p.min, dec },
        max: { value: p.max, dec },
      };
    },
    draw(S, p, T, q, ctx) {
      const { main, mf, val } = envCtx(S, ctx);
      const W = LINE_W * T;
      const H = LINE_H * T;
      const minV = isNum(p.min) ? p.min : 0;
      const maxV = isNum(p.max) && p.max > minV ? p.max : minV + 1;
      const dec = decOf([minV, maxV]);

      const numSize = Math.max(mf, Math.min(44, Math.round(T * 0.145)));
      const padX = Math.max(8, T * 0.045);
      const x0 = -W / 2 + padX;
      const x1 = W / 2 - padX;
      const yNum = H / 2 - numSize * 0.46;
      const tickH = clamp(H * 0.085, 6, 12);
      const yLine = yNum - numSize * 0.52 - tickH - Math.max(4, H * 0.04);

      const endW = (minV.toFixed(dec).length + maxV.toFixed(dec).length) * 0.52 * numSize + 16;
      if (endW > W - 8 || yLine - (-H / 2) < 22) {
        S.issue(
          `line: end labels or lollipops cannot fit inside ${Math.round(W)}x${Math.round(H)} at minFont ${mf}`,
          `increase T to >= ${Math.ceil(Math.max(endW / LINE_W, (mf * 2.4) / LINE_H))}`
        );
      }

      const px = (v) => mix(x0, x1, clamp((v - minV) / (maxV - minV), 0, 1));
      const spanP = seg(q, 0.22, 0.62);
      if (Array.isArray(p.span) && p.span.length === 2 && spanP > 0.01) {
        const sa = px(Math.min(p.span[0], p.span[1]));
        const sb = px(Math.max(p.span[0], p.span[1]));
        const spanH = clamp(H * 0.16, 14, 24);
        if (sb > sa + 1) {
          S.rect(sa, yLine - spanH, sb - sa, spanH, {
            c: 'c3', fc: 'c3', fill: 'dots3', w: 0, off: false, a: spanP,
          });
          S.line(sa, yLine, sb, yLine, {
            c: 'c3', w: clamp(T * 0.032, 6, 10), draw: spanP,
          });
        }
        [sa, sb].forEach((sx) => {
          S.line(sx, yLine - spanH * 0.85, sx, yLine + tickH * 0.8, {
            c: 'c3', w: clamp(T * 0.015, 2.8, 4.5), draw: spanP,
          });
        });
      }

      const lineP = seg(q, 0, 0.38);
      if (lineP > 0.01) {
        S.line(x0, yLine, x1, yLine, { c: 'ink', w: clamp(T * 0.024, 4.5, 8), draw: lineP });
      }

      const tickP = seg(q, 0.16, 0.54);
      const nTicks = clamp(Math.round(p.ticks != null ? p.ticks : 5), 3, 5);
      if (tickP > 0.01) {
        for (let i = 0; i < nTicks; i++) {
          const tx = mix(x0, x1, i / (nTicks - 1));
          const isEnd = i === 0 || i === nTicks - 1;
          S.line(tx, yLine - tickH, tx, yLine + tickH, {
            c: isEnd ? 'ink' : 'mute',
            w: isEnd ? clamp(T * 0.018, 3, 5) : clamp(T * 0.012, 2.2, 3.5),
            a: tickP,
          });
        }
        val('min', x0, yNum, { size: numSize, c: 'ink', anchor: 'start', a: tickP });
        val('max', x1, yNum, { size: numSize, c: 'ink', anchor: 'end', a: tickP });
      }

      const marks = Array.isArray(p.marks) ? p.marks : [];
      const stemH = clamp(H * 0.35, 25, 54);
      const headR = clamp(H * 0.082, 6.5, 13);
      const headOff = Math.min(3, headR * 0.22);
      const stemW = clamp(T * 0.014, 2.5, 4.5);
      marks.forEach((mv, i) => {
        if (!isNum(mv)) return;
        const mp = seg(q, 0.44 + (i / Math.max(1, marks.length)) * 0.34, 0.64 + (i / Math.max(1, marks.length)) * 0.34);
        if (mp <= 0.01) return;
        const mx = px(mv);
        const yHead = yLine - stemH * easeOut(mp);
        S.line(mx, yLine, mx, yHead, { c: 'ink', w: stemW, draw: mp });
        S.circle(mx, yHead, Math.max(1.5, headR * easeBack(mp)), {
          c: 'ink', fc: main, fill: 'solid', w: stemW, offX: headOff, offY: headOff, overshoot: 0, wobble: 0.4, a: Math.min(1, mp * 2.2),
        });
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
