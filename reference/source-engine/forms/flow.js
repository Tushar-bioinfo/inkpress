(function (global) { // flow: 2-7 pictured stages joined by felt arrows, in a row (auto-wrapping past 3 when taller), snake or ring.
  'use strict';
  const Ink = global.Ink;
  const PARTS = ['lamp', 'photon', 'atom', 'dial', 'gauge', 'cuvette', 'wheel'];   // parts that read as a stage icon with no params
  const SCHEMA = {
    type: 'object',
    req: {
      steps: {
        type: 'array',
        min: 2,
        max: 7,
        of: {
          type: 'object',
          req: { name: { type: 'string', max: 14 } },
          opt: {
            value: { type: 'number' },
            part: { enum: PARTS },
            tile: { desc: '{ kind, ...fields }' },
            via: { type: 'string', max: 14 },     // optional verb on the arrow INTO this stage (row / snake)
            result: { type: 'string', max: 16 },  // optional caption under the stage (overrides the derived one)
          },
        },
      },
    },
    opt: {
      subject: { desc: '{ dna?, ... }' },
      unit: { type: 'string' },
      showSteps: { type: 'bool' },     // "1 · name" stage numbers (default: snake on, row / cycle off)
      showResults: { type: 'bool' },   // derived result under each stage (default: snake on, row / cycle off)
    },
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  const tileList = () => [
    ...(typeof Ink.tiles === 'function' ? Ink.tiles() : []),
    ...Object.keys(Ink._tileAlias || {}),
  ];

  function resolveStage(s, i, hasVal, maxVal, unit, maxAutoTally) {
    if (s.tile != null) {
      const tp = `data.steps[${i}].tile`;
      if (!s.tile || typeof s.tile !== 'object' || Array.isArray(s.tile)) {
        throw new Error(`${tp}: expected an object`);
      }
      if (s.tile.kind === undefined || s.tile.kind === null) {
        throw new Error(`${tp}.kind: required`);
      }
      if (typeof s.tile.kind !== 'string') {
        throw new Error(`${tp}.kind: expected a string, got ${JSON.stringify(s.tile.kind)}`);
      }
      let def;
      try {
        def = Ink.tile(s.tile.kind);
      } catch {
        throw new Error(`${tp}.kind: unknown tile ${JSON.stringify(s.tile.kind)}; available: ${tileList().join(', ')}`);
      }
      const rawFields = {};
      for (const k of Object.keys(s.tile)) {
        if (k !== 'kind') rawFields[k] = s.tile[k];
      }
      const fields = def.preset ? Object.assign({}, def.preset, rawFields) : rawFields;
      const err = Ink.validate(def.schema, fields, tp);
      if (err) throw new Error(err);
      return { kind: 'tile', tile: s.tile.kind, fields, part: null, wt: def.w || 1, ht: def.h || 1, printsValue: false, valMap: {}, valStr: '' };
    }
    if (s.part != null) {
      return { kind: 'part', tile: null, fields: null, part: s.part, wt: 1, ht: 1, printsValue: false, valMap: {}, valStr: '' };
    }
    if (hasVal) {
      const v = s.value;
      if (Number.isInteger(v) && v >= 1 && v <= 32) {
        const def = Ink.tile('tally');
        const fields = { total: v };
        if (maxAutoTally >= v) fields.of = maxAutoTally;
        if (unit != null) fields.unit = unit;
        const err = Ink.validate(def.schema, fields, 'data');
        if (err) throw new Error(err);
        return { kind: 'tile', tile: 'tally', fields, part: null, wt: def.w || 1, ht: def.h || 1, printsValue: false, valMap: {}, valStr: '' };
      }
      const def = Ink.tile('vessel');
      const level = maxVal > 0 ? clamp(v / maxVal, 0, 1) : 0;
      return { kind: 'tile', tile: 'vessel', fields: { level }, part: null, wt: def.w || 1, ht: def.h || 1, printsValue: false, valMap: {}, valStr: '' };
    }
    return { kind: 'none', tile: null, fields: null, part: null, wt: 1, ht: 1, printsValue: false, valMap: {}, valStr: '' };
  }

  // What each stage hands on, read from its own tile fields (no domain words): table rows kept, tally lit of
  // total, curve first -> last, line mark. A caller `result` string wins. Value stages already print their value.
  const fmtN = (v, d) => Number(v).toFixed(d);
  function stageResult(s, sg, i, nums, hasValue) {
    if (s.result != null) return { text: s.result, w: s.result };
    if (hasValue || sg.kind !== 'tile' || !sg.fields) return null;
    const f = sg.fields;
    if (sg.tile === 'table' && Array.isArray(f.rows) && f.rows.length) {
      const n = f.rows.length, k = new Set((Array.isArray(f.cut) ? f.cut : []).filter((r) => r >= 0 && r < n)).size;
      const text = k ? `${n - k} rows kept` : `${n} rows`;
      return { text, w: text };
    }
    if (sg.tile === 'tally' && f.lit > 0 && sg.valMap.total) {
      const pre = `${Math.min(f.lit, f.total)} of`;
      return { pre, num: sg.valMap.total, w: `${pre} ${f.total}` };
    }
    if (sg.tile === 'curve' && Array.isArray(f.y) && f.y.length >= 2) {
      const d = decOf(f.y), a = fmtN(f.y[0], d), b = fmtN(f.y[f.y.length - 1], d);
      return { math: `${a} \\to ${b}`, plain: `${a} \u2192 ${b}`, w: `${a} > ${b}` };
    }
    if (sg.tile === 'line' && Array.isArray(f.marks) && f.marks.length) {
      const m = f.marks[f.marks.length - 1], id = 'r' + i;
      nums[id] = { value: m, dec: decOf([m]), shown: true };
      return { num: id, w: fmtN(m, decOf([m])) };
    }
    return null;
  }

  function compute(data, params, variant) {
    if (data.subject != null && (typeof data.subject !== 'object' || Array.isArray(data.subject))) {
      throw new Error('data.subject: expected an object');
    }
    if (data.unit != null) {
      const err = Ink.validate(Ink.tile('tally').schema, { total: 1, unit: data.unit }, 'data');
      if (err) throw new Error(err);
    }
    const st = data.steps, has = st.map((s) => s.value != null), nums = {};
    if (has.some(Boolean) && !has.every(Boolean)) {
      throw new Error(`data.steps[${has.indexOf(false)}].value: required (give a value for every step or for none)`);
    }
    const items = st.map((_, i) => 's' + i);
    let readout = null, maxVal = 0, dec = 0;
    if (has[0]) {
      const vs = st.map((s) => s.value);
      dec = decOf(vs);
      if (vs[0] === 0) throw new Error('data.steps[0].value: must not be 0 (yield = last / first)');
      vs.forEach((v, i) => { nums['v' + i] = { value: v, dec, shown: true }; });
      const ratio = vs[vs.length - 1] / vs[0];
      const yieldDec = vs.every((v) => Number.isInteger(v)) && vs[vs.length - 1] % vs[0] === 0 && Number.isInteger(ratio) ? 0 : 2;
      nums.yield = { value: ratio, dec: yieldDec, shown: true };
      readout = 'yield';
      maxVal = Math.max(...vs.map((v) => Math.abs(v)));
    }
    const isAutoTally = (s) => has[0] && s.tile == null && s.part == null && Number.isInteger(s.value) && s.value >= 1 && s.value <= 32;
    const maxAutoTally = st.reduce((m, s) => (isAutoTally(s) && s.value > m ? s.value : m), 0);
    const subject = data.subject || null;
    const stages = st.map((s, i) => {
      const sg = resolveStage(s, i, has[0], maxVal, data.unit, maxAutoTally);
      if (has[i]) sg.valStr = Number(s.value).toFixed(dec);
      if (sg.kind === 'tile') {
        const def = Ink.tile(sg.tile);
        if (typeof def.nums === 'function') {
          const tNums = def.nums(sg.fields, subject) || {};
          const keys = Object.keys(tNums);
          for (const [k, spec] of Object.entries(tNums)) {
            if (!spec || typeof spec.value !== 'number') continue;
            if (has[i] && !sg.printsValue && keys.length === 1 && Math.abs(spec.value - s.value) < 1e-9) {
              sg.valMap[k] = 'v' + i;
              sg.printsValue = true;
            } else {
              const nid = `t${i}_${k}`;
              nums[nid] = {
                value: spec.value,
                dec: spec.dec != null ? spec.dec : 0,
                ...(spec.unit ? { unit: spec.unit } : {}),
                shown: true,
              };
              sg.valMap[k] = nid;
            }
          }
        }
      }
      return sg;
    });
    // Results are drawn only where they are shown (snake by default), so their numbers are registered only then.
    const showRes = data.showResults != null ? Boolean(data.showResults) : variant === 'snake';
    const results = st.map((s, i) => (showRes ? stageResult(s, stages[i], i, nums, has[i]) : null));
    return {
      nums,
      readout,
      readoutLabel: readout ? '\\frac{v_n}{v_1}' : null,
      steps: items.map((id, i) => ({ focus: id, num: has[0] ? 'v' + i : null })),
      broken: false,
      items,
      geom: { stages, results },
    };
  }

  // Geometry and typography solved inside inner (12 px horizontal, 6 px vertical inset inside box).
  // - Neighbouring stages keep >= 0.60 * T gap; arrows span edge-to-edge.
  // - Two-row figures keep >= max(0.50 * T, 2 * namePicGap) clear gap from row 1 lowest ink to row 2 stage names.
  // - Short last rows (e.g. 3+2, 4+3) brick-offset under row 1 gaps; flow draws no step badges and keeps
  //   under-stage values below each stage on one shared line per row.
  // - Stage names on a line keep >= 1.08 * L gap down to minFont (never shrink below floor, never stagger).
  // - Under-stage numbers print at max(floor, round(0.8 * L)).
  const CW = 0.72, NAME_GAP = 1.08, MIN_GAP = 0.60, MAX_GAP = 1.25;
  const NAME_OFF = 0.70, NAME_TOP = 1.18, NAME_CAP = 0.36;
  const VAL_OFF = 0.72, VAL_BOT = 1.22;
  const labelOfT = (T, mf) => Math.max(mf, Math.min(56, Math.round(0.21 * T)));
  const valSizeOf = (L, mf) => Math.max(mf, Math.round(0.8 * L));

  // Exact unit footprint for tall-unit tallies (dna / person with `of`), mirroring engine/tiles-core.js
  // so two-row flow processes (e.g. pcr-doubling) can scale tileT up for >= 70 px tall copies.
  function tallTallyBox(tileT, total, ofCount, unit, mf) {
    const pad = Math.max(6, tileT * 0.04);
    const gap = clamp(tileT * 0.05, 8, 16);
    const numSize = Math.max(mf, Math.min(48, Math.round(tileT * 0.165)));
    const numH = numSize * 0.96;
    const gridW = tileT - 2 * pad;
    const gridH = tileT - 2 * pad - numH - gap;
    const unitMetrics = (rVal) => {
      if (unit === 'dna') {
        const sw = clamp(rVal * 0.31 * 0.24, 1.8, 3.8);
        return { w: 0.62 * rVal, h: 2.00 * rVal, sw, inkW: 0.62 * rVal + sw, inkH: 2.00 * rVal + sw };
      }
      const sw = clamp(rVal * 0.12, 1.8, 4.0);
      const off = Math.min(3.0, rVal * 0.10);
      return { w: 0.68 * rVal, h: 1.80 * rVal, sw, inkW: 0.68 * rVal + sw / 2 + Math.max(sw / 2, off), inkH: 1.80 * rVal + sw / 2 + Math.max(sw / 2, off) };
    };
    let bestCols = 1, bestRows = 1, bestH = 0, met = null;
    for (let c = 1; c <= Math.min(12, ofCount); c++) {
      const rCount = Math.ceil(ofCount / c);
      let lo = 2, hi = gridH * 0.5;
      for (let it = 0; it < 22; it++) {
        const mid = (lo + hi) / 2, m = unitMetrics(mid);
        if (c * m.inkW + (c - 1) * 0.52 * m.inkW <= gridW && rCount * m.inkH + (rCount - 1) * 0.22 * m.inkH <= gridH) lo = mid; else hi = mid;
      }
      const m = unitMetrics(lo);
      if (c * m.inkW + (c - 1) * 0.52 * m.inkW <= gridW + 0.01 && rCount * m.inkH + (rCount - 1) * 0.22 * m.inkH <= gridH + 0.01 && m.h > bestH + 0.01) {
        bestH = m.h; bestCols = c; bestRows = rCount; met = m;
      }
    }
    if (!met) met = unitMetrics(2);
    const pitchX = bestCols > 1 ? Math.min(met.inkW * 1.62, (gridW - met.inkW) / (bestCols - 1)) : met.inkW;
    const pitchY = bestRows > 1 ? Math.min(met.inkH * 1.32, (gridH - met.inkH) / (bestRows - 1)) : met.inkH;
    const rowsN = Math.ceil(total / bestCols);
    const blockCols = Math.min(total, bestCols);
    const inkW = (blockCols - 1) * pitchX + met.inkW;
    const blockH = (rowsN - 1) * pitchY + met.inkH;
    const yTop = -tileT / 2 + pad + (gridH - blockH) / 2;
    const yUnitMid = yTop + blockH / 2;
    const yNum = -tileT / 2 + pad + gridH + gap + numSize * 0.46;
    const yBot = yNum + numSize * 0.52;
    return { inkW, blockH, yTop, yUnitMid, yNum, yBot };
  }

  function solveTallTally(stagesIn, inner, names, mf, stdT) {
    if (!Array.isArray(stagesIn) || stagesIn.length < 4) return null;
    const ok = stagesIn.every((s) => s && s.tile === 'tally' && s.fields && s.fields.of != null && (s.fields.unit === 'dna' || s.fields.unit === 'person'));
    if (!ok) return null;
    const n = stagesIn.length;
    const sp = Math.ceil(n / 2), m = n - sp, brick = m < sp;
    const unit = stagesIn[0].fields.unit;
    const nw = (i, L) => CW * L * (names[i] || '').length;

    const tryTileT = (tileT) => {
      const L = Math.max(mf, Math.min(48, Math.round(0.145 * tileT)));
      const VL = valSizeOf(L, mf);
      const bs = stagesIn.map((s) => tallTallyBox(tileT, s.fields.total, s.fields.of, unit, VL));
      const maxInkW = Math.max(...bs.map((b) => b.inkW));
      const r0 = Array.from({ length: sp }, (_, k) => k);
      const r1 = Array.from({ length: m }, (_, k) => n - 1 - k); // visual left -> right
      const r0Top = Math.min(...r0.map((i) => bs[i].yTop));
      const r0Bot = Math.max(...r0.map((i) => bs[i].yBot));
      const r1Top = Math.min(...r1.map((i) => bs[i].yTop));
      const r1Bot = Math.max(...r1.map((i) => bs[i].yBot));
      const r0H = r0Bot - r0Top, r1H = r1Bot - r1Top;
      const namePicGap = (NAME_OFF - NAME_CAP) * L;
      const rowClearGap = Math.max(106, 0.35 * tileT, 2 * namePicGap);
      const r0TopPad = r0H / 2 + L * NAME_TOP, r0BotPad = r0H / 2 + 6;
      const r1TopPad = r1H / 2 + L * NAME_TOP, r1BotPad = r1H / 2 + 6;
      const totalH = r0TopPad + r0BotPad + rowClearGap + r1TopPad + r1BotPad;
      if (totalH > inner.h) return null;

      const turnRoom = Math.max(58, 0.22 * tileT);
      const minPitchObj = maxInkW + Math.max(108, 0.35 * tileT);
      const minPitchNames0 = sp > 1 ? Math.max(...Array.from({ length: sp - 1 }, (_, j) => 0.5 * (nw(r0[j], L) + nw(r0[j + 1], L)) + NAME_GAP * L)) : 0;
      const minPitchNames1 = m > 1 ? Math.max(...Array.from({ length: m - 1 }, (_, j) => 0.5 * (nw(r1[j], L) + nw(r1[j + 1], L)) + NAME_GAP * L)) : 0;
      const minDx = Math.max(minPitchObj, minPitchNames0, minPitchNames1);

      const leftReach = (i, extraL) => Math.max(bs[i].inkW / 2 + 4, nw(i, L) / 2, extraL || 0);
      const rightReach = (i, isTurnEdge) => Math.max(bs[i].inkW / 2 + (isTurnEdge ? turnRoom : 4), nw(i, L) / 2 + (isTurnEdge ? 10 : 0));
      const padL0 = leftReach(r0[0], 0);
      const padR0 = rightReach(r0[sp - 1], true);
      const padL1 = leftReach(r1[0], 0);
      const padR1 = rightReach(r1[m - 1], true);

      const spanW = (dx) => {
        const x0Off = -padL0;
        const x1Off = (brick ? 0.5 * dx : 0) - padL1;
        const minOff = Math.min(x0Off, x1Off);
        const maxOff = Math.max((sp - 1) * dx + padR0, (brick ? m - 0.5 : m - 1) * dx + padR1);
        return { minOff, span: maxOff - minOff };
      };

      const loSp = spanW(minDx);
      if (loSp.span > inner.w + 0.5) return null;
      let dx = minDx;
      let curSp = loSp;
      const maxDxCap = 1.48 * tileT;
      if (maxDxCap > minDx) {
        let dLo = minDx, dHi = maxDxCap;
        for (let k = 0; k < 20; k++) {
          const mid = (dLo + dHi) / 2;
          if (spanW(mid).span <= inner.w + 0.5) dLo = mid; else dHi = mid;
        }
        dx = dLo;
        curSp = spanW(dx);
      }

      const xFirst = inner.x + (inner.w - curSp.span) / 2 - curSp.minOff;
      const topStart = inner.y + (inner.h - totalH) / 2;
      const r0Cy = topStart + r0TopPad;
      const r1Cy = r0Cy + r0BotPad + rowClearGap + r1TopPad;
      const r0Mid = (r0Top + r0Bot) / 2;
      const r1Mid = (r1Top + r1Bot) / 2;
      const r0UnitMid = (bs[r0[0]].yTop + bs[r0[0]].yTop + Math.max(...r0.map((i) => bs[i].blockH))) / 2;
      const r1UnitMid = (Math.min(...r1.map((i) => bs[i].yTop)) + Math.max(...r1.map((i) => bs[i].yTop + bs[i].blockH))) / 2;

      const at = new Array(n);
      r0.forEach((si, k) => {
        const x = xFirst + k * dx;
        at[si] = {
          i: si, x, y: r0Cy, w: maxInkW, h: r0H, inkW: bs[si].inkW, tileDy: -r0Mid, arrowY: r0Cy - r0Mid + r0UnitMid,
          row: 0, dir: 1, nameBelow: false, showVal: false,
          nameX: x, nameY: r0Cy - r0H / 2 - L * NAME_OFF, nameAnchor: 'middle',
          valX: x, valY: r0Cy + r0H / 2 + VL * VAL_OFF, valAnchor: 'middle',
        };
      });
      r1.forEach((si, k) => {
        const x = xFirst + (brick ? k + 0.5 : k) * dx;
        at[si] = {
          i: si, x, y: r1Cy, w: maxInkW, h: r1H, inkW: bs[si].inkW, tileDy: -r1Mid, arrowY: r1Cy - r1Mid + r1UnitMid,
          row: 1, dir: -1, nameBelow: false, showVal: false,
          nameX: x, nameY: r1Cy - r1H / 2 - L * NAME_OFF, nameAnchor: 'middle',
          valX: x, valY: r1Cy + r1H / 2 + VL * VAL_OFF, valAnchor: 'middle',
        };
      });

      const minGap = Math.min(dx - maxInkW, rowClearGap);
      const T = Math.max(170, Math.min(tileT, Math.floor(Math.min(minGap / MIN_GAP, rowClearGap / 0.50))));
      if (minGap < MIN_GAP * T - 0.5 || rowClearGap < 0.50 * T - 0.5) return null;

      const rows = [
        { ri: 0, ordered: r0.map((si) => ({ si, ...at[si] })) },
        { ri: 1, ordered: r1.map((si) => ({ si, ...at[si] })) },
      ];
      return {
        T, size: T, tileT, L, VL, twoRows: true, brick,
        rowGap: rowClearGap, rowGapRatio: rowClearGap / T, namePicGap,
        tight: false, cramped: false, maxLetters: Math.max(1, Math.floor((dx / mf - NAME_GAP) / CW)),
        minGap, minGapRatio: minGap / T, rows, at,
      };
    };

    let lo = Math.max(170, stdT), hi = 360, best = null;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      const cand = tryTileT(mid);
      if (cand) { lo = mid; best = cand; } else hi = mid;
    }
    return best && best.tileT > stdT + 10 ? best : null;
  }

  function normStages(stagesOrN) {
    if (typeof stagesOrN === 'number') {
      return Array.from({ length: stagesOrN }, () => ({ wt: 1, ht: 1, printsValue: false, valStr: '' }));
    }
    return stagesOrN.map((s) => ({
      wt: s && s.wt ? s.wt : 1,
      ht: s && s.ht ? s.ht : 1,
      printsValue: Boolean(s && s.printsValue),
      valStr: (s && s.valStr) || '',
    }));
  }

  // extra (optional): { hopW: [px], minVL }. hopW[i] = the width of the verb pill on the hop INTO stage i
  // (0 / missing: none): straight hops then keep a column gap that holds the pill, the U-turn hop keeps room for it
  // right of the turn. minVL: under-stage numbers never print smaller than this (captions never shrink numbers).
  function layout(variant, stagesIn, box, names, hasValIn, mf, extra) {
    const stages = normStages(stagesIn);
    const hopW = (extra && Array.isArray(extra.hopW)) ? extra.hopW : [];
    const minVL = (extra && extra.minVL) || 0;
    const valSizeOf = (L, m) => Math.max(m, Math.round(0.8 * L), minVL);
    const n = stages.length;
    const hasVal = Array.isArray(hasValIn) ? hasValIn : Array.from({ length: n }, () => Boolean(hasValIn));
    const showValUnder = hasVal.map((hv, i) => Boolean(hv && !stages[i].printsValue));
    const inner = {
      x: box.x + 12,
      y: box.y + 6,
      w: Math.max(10, box.w - 24),
      h: Math.max(10, box.h - 12),
    };
    const nw = (i, L) => CW * L * (names[i] || '').length;
    const vw = (i, VL) => (stages[i].valStr ? 0.62 * VL * stages[i].valStr.length : 1.8 * VL);

    if (variant === 'cycle') {
      const th = (i) => Math.PI / 2 - (i * 2 * Math.PI) / n;
      const checkCycleNames = (pts, L) => {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            const a = pts[i], b = pts[j];
            if (Math.abs(a.nameY - b.nameY) >= 0.7 * L) continue;
            const xRange = (pt) => {
              const w = nw(pt.i, L);
              if (pt.nameAnchor === 'start') return [pt.nameX, pt.nameX + w];
              if (pt.nameAnchor === 'end') return [pt.nameX - w, pt.nameX];
              return [pt.nameX - w / 2, pt.nameX + w / 2];
            };
            const [ax0, ax1] = xRange(a), [bx0, bx1] = xRange(b);
            if (Math.max(ax0, bx0) - Math.min(ax1, bx1) < NAME_GAP * L) return false;
          }
        }
        return true;
      };

      const tryCycle = (T, L, requireWideSpan) => {
        const VL = valSizeOf(L, mf);
        const us = Array.from({ length: n }, (_, i) => [Math.cos(th(i)), -Math.sin(th(i))]);
        const sw = stages.map((s) => s.wt * T);
        const sh = stages.map((s) => s.ht * T);
        const infos = us.map((u, i) => {
          const side = Math.abs(u[0]) > 0.5;
          const sx = Math.sign(u[0]);
          const nameBelow = !side && u[1] > 0.5;
          const nLen = nw(i, L);
          const vLen = vw(i, VL);
          let relNameX, relNameY, nameAnchor, relValX, relValY, valAnchor;
          let lE = sw[i] / 2, rE = sw[i] / 2, tE = sh[i] / 2, bE = sh[i] / 2;

          if (side) {
            nameAnchor = sx > 0 ? 'start' : 'end';
            relNameX = sx * (sw[i] / 2 + L * 0.45);
            relNameY = 0;
            valAnchor = sx > 0 ? 'end' : 'start';
            relValX = -sx * (sw[i] / 2 + L * 0.40);
            relValY = 0;
            const nExt = sw[i] / 2 + L * 0.45 + nLen;
            if (sx > 0) rE = Math.max(rE, nExt);
            else lE = Math.max(lE, nExt);
            tE = Math.max(tE, L * 0.55);
            bE = Math.max(bE, L * 0.55);
          } else {
            nameAnchor = 'middle';
            relNameX = 0;
            relNameY = nameBelow ? (sh[i] / 2 + L * 0.72) : -(sh[i] / 2 + L * 0.72);
            valAnchor = 'middle';
            relValX = 0;
            relValY = nameBelow ? -(sh[i] / 2 + VL * 0.85) : (sh[i] / 2 + VL * 0.85);
            lE = Math.max(lE, nLen / 2, showValUnder[i] ? vLen / 2 : 0);
            rE = Math.max(rE, nLen / 2, showValUnder[i] ? vLen / 2 : 0);
            if (nameBelow) {
              bE = Math.max(bE, sh[i] / 2 + L * 1.24);
              if (showValUnder[i]) tE = Math.max(tE, sh[i] / 2 + VL * 1.35);
            } else {
              tE = Math.max(tE, sh[i] / 2 + L * 1.24);
              if (showValUnder[i]) bE = Math.max(bE, sh[i] / 2 + VL * 1.35);
            }
          }
          return {
            i, u, side, sx, nameBelow, lE, rE, tE, bE,
            relNameX, relNameY, nameAnchor, relValX, relValY, valAnchor,
          };
        });

        let Ry = inner.h / 2, maxRx = inner.w / 2;
        for (const inf of infos) {
          const [ux, uy] = inf.u;
          if (uy < -1e-4) Ry = Math.min(Ry, (inner.h / 2 - inf.tE) / (-uy));
          if (uy >  1e-4) Ry = Math.min(Ry, (inner.h / 2 - inf.bE) / uy);
          if (ux < -1e-4) maxRx = Math.min(maxRx, (inner.w / 2 - inf.lE) / (-ux));
          if (ux >  1e-4) maxRx = Math.min(maxRx, (inner.w / 2 - inf.rE) / ux);
          if (inf.lE > inner.w / 2 || inf.rE > inner.w / 2 || inf.tE > inner.h / 2 || inf.bE > inner.h / 2) {
            return null;
          }
        }
        if (Ry <= 0 || maxRx <= 0) return null;
        const Rx = Math.min(maxRx, 2.2 * Ry);
        if (Rx < 0.8 * Ry || Ry < 0.56 * T) return null;

        const cx = inner.x + inner.w / 2, cy = inner.y + inner.h / 2;
        let figMinX = Infinity, figMaxX = -Infinity;
        const pts = infos.map((inf) => {
          const i = inf.i, w = sw[i], h = sh[i];
          const x = cx + Rx * inf.u[0], y = cy + Ry * inf.u[1];
          figMinX = Math.min(figMinX, x - inf.lE);
          figMaxX = Math.max(figMaxX, x + inf.rE);
          return {
            i, x, y, w, h, row: 0, dir: 1, th: th(i), u: inf.u,
            side: inf.side, nameBelow: inf.nameBelow, showVal: showValUnder[i],
            nameX: x + inf.relNameX, nameY: y + inf.relNameY, nameAnchor: inf.nameAnchor,
            valX: x + inf.relValX, valY: y + inf.relValY, valAnchor: inf.valAnchor,
          };
        });
        const span = figMaxX - figMinX;
        if (requireWideSpan && box.w >= 1200 && span < 0.65 * box.w) return null;

        let minGap = Infinity;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 1) return null;
          const ux = dx / dist, uy = dy / dist;
          const ra = 0.5 * Math.hypot(pts[i].w * ux, pts[i].h * uy);
          const rb = 0.5 * Math.hypot(pts[j].w * ux, pts[j].h * uy);
          minGap = Math.min(minGap, dist - ra - rb);
        }
        if (minGap < MIN_GAP * T - 0.5) return null;
        return {
          T, size: T, L, VL, Rx, Ry, R: (Rx + Ry) / 2, ringRatio: Rx / Ry,
          span, spanFrac: span / box.w, cx, cy, pts, minGap, minGapRatio: minGap / T,
        };
      };

      const solveCycle = (requireWideSpan) => {
        let lo = 60, hi = 330, best = null;
        if (!tryCycle(lo, labelOfT(lo, mf), requireWideSpan)) return null;
        for (let k = 0; k < 26; k++) {
          const mid = (lo + hi) / 2;
          const cand = tryCycle(mid, labelOfT(mid, mf), requireWideSpan);
          if (cand) { lo = mid; best = cand; } else { hi = mid; }
        }
        return best || tryCycle(lo, labelOfT(lo, mf), requireWideSpan);
      };

      let sol = solveCycle(true) || solveCycle(false);
      if (!sol) {
        sol = {
          T: 80, size: 80, L: mf, VL: valSizeOf(mf, mf), Rx: inner.w * 0.35, Ry: inner.h * 0.25, R: inner.h * 0.3,
          ringRatio: (inner.w * 0.35) / (inner.h * 0.25), span: inner.w * 0.7, spanFrac: 0.7,
          cx: inner.x + inner.w / 2, cy: inner.y + inner.h / 2,
          pts: stages.map((s, i) => ({
            i, x: inner.x + inner.w / 2 + Math.cos(th(i)) * inner.w * 0.28,
            y: inner.y + inner.h / 2 - Math.sin(th(i)) * inner.h * 0.24,
            w: s.wt * 80, h: s.ht * 80, row: 0, dir: 1, th: th(i),
            u: [Math.cos(th(i)), -Math.sin(th(i))], side: Math.abs(Math.cos(th(i))) > 0.5,
            nameBelow: -Math.sin(th(i)) > 0.5, showVal: showValUnder[i],
            nameX: inner.x + inner.w / 2, nameY: inner.y + 40, nameAnchor: 'middle',
            valX: inner.x + inner.w / 2, valY: inner.y + 80, valAnchor: 'middle',
          })),
          minGap: 0, minGapRatio: 0, cramped: true,
        };
      }
      let L = sol.L;
      while (L > mf && !checkCycleNames(sol.pts, L)) {
        L -= 1;
        const next = tryCycle(sol.T, L, true) || tryCycle(sol.T, L, false);
        if (next) sol = next;
      }
      const tight = !checkCycleNames(sol.pts, L);
      return {
        T: sol.T, size: sol.T, L, VL: sol.VL,
        Rx: sol.Rx, Ry: sol.Ry, R: sol.R, ringRatio: sol.ringRatio, span: sol.span, spanFrac: sol.spanFrac,
        cx: sol.cx, cy: sol.cy,
        tight, cramped: Boolean(sol.cramped) || sol.T < 120 || sol.minGapRatio < MIN_GAP - 0.01,
        maxLetters: Math.max(1, Math.floor((inner.w * 0.35) / (CW * mf))),
        minGap: sol.minGap, minGapRatio: sol.minGapRatio,
        rowGap: null, rowGapRatio: null, brick: false,
        at: sol.pts,
      };
    }

    // ---- row and snake (shared columns when equal row counts; brick-offset when last row is shorter) ----
    function buildModel(twoRows, T, L, VL, allowWideGap) {
      const sp = twoRows ? Math.ceil(n / 2) : n;
      const r0Idxs = Array.from({ length: sp }, (_, k) => k);
      const r1Idxs = twoRows ? Array.from({ length: n - sp }, (_, k) => sp + k) : [];
      const m = r1Idxs.length;
      const brick = twoRows && m < sp;
      const rowLists = twoRows ? [r0Idxs, r1Idxs] : [r0Idxs];
      const rowDirs = twoRows ? [1, -1] : [1];
      const sw = stages.map((s) => s.wt * T);
      const sh = stages.map((s) => s.ht * T);

      const itemsAll = [];
      r0Idxs.forEach((si, k) => {
        itemsAll.push({ si, col: k, row: 0, dir: 1, w: sw[si], h: sh[si] });
      });
      if (twoRows) {
        r1Idxs.forEach((si, k) => {
          const col = brick ? (sp - 1.5 - k) : (sp - 1 - k);
          itemsAll.push({ si, col, row: 1, dir: -1, w: sw[si], h: sh[si] });
        });
      }
      const byRow = rowLists.map((_, ri) => {
        const list = itemsAll.filter((it) => it.row === ri);
        const maxH = Math.max(...list.map((it) => it.h));
        list.forEach((it) => {
          it.dy = it.h < maxH ? -(maxH - it.h) * 0.45 : 0;
          it.tileBot = it.dy + it.h / 2;
        });
        const ordered = rowDirs[ri] > 0 ? list : [...list].reverse();
        const rowMaxBot = Math.max(...list.map((it) => it.tileBot));
        const hasRowVal = list.some((it) => showValUnder[it.si]);
        const topPad = maxH / 2 + L * NAME_TOP;
        const botPad = hasRowVal ? (rowMaxBot + VL * VAL_BOT) : (rowMaxBot + 6);
        return { ri, dir: rowDirs[ri], list, ordered, maxH, rowMaxBot, topPad, botPad, h: topPad + botPad };
      });

      const colW = new Array(sp).fill(0);
      if (!brick) {
        itemsAll.forEach((it) => {
          colW[it.col] = Math.max(colW[it.col], it.w);
        });
      } else {
        byRow[0].ordered.forEach((it, c) => {
          colW[c] = it.w;
        });
      }
      const turnHop = twoRows ? sp : -1;
      const viaGap = Math.max(0, ...hopW.map((w, i) => (i > 0 && i !== turnHop && w > 0 ? w + 28 : 0)));
      let minColGap = Math.max(MIN_GAP * T, viaGap);
      if (brick) {
        const r1Ord = byRow[1].ordered;
        for (let j = 1; j < r1Ord.length; j++) {
          const needGap = 0.5 * (r1Ord[j - 1].w + r1Ord[j].w) + Math.max(MIN_GAP * T, viaGap) - colW[j];
          if (needGap > minColGap) minColGap = needGap;
        }
      }
      const minColGaps = new Array(Math.max(0, sp - 1)).fill(minColGap);
      const minBodyW = colW.reduce((s, w) => s + w, 0) + minColGaps.reduce((s, g) => s + g, 0);

      const leftReach = (it) => Math.max(it.w / 2 + 4, nw(it.si, L) / 2, showValUnder[it.si] ? vw(it.si, VL) / 2 : 0);
      const rightReach = (it) => Math.max(it.w / 2, nw(it.si, L) / 2, showValUnder[it.si] ? vw(it.si, VL) / 2 : 0);
      const turnPill = twoRows && hopW[turnHop] > 0 ? (brick ? 0.40 : 0.50) * T + 22 + hopW[turnHop] : 0;
      const turnW = twoRows ? Math.max((brick ? 0.40 : 0.50) * T + 8, turnPill) : 0;
      let padL, padR;
      if (!brick) {
        padL = Math.max(4, ...byRow.map((r) => leftReach(r.ordered[0]) - colW[0] / 2));
        padR = Math.max(turnW, ...byRow.map((r) => rightReach(r.ordered[r.ordered.length - 1]) - colW[sp - 1] / 2));
      } else {
        const r0 = byRow[0], r1 = byRow[1];
        padL = Math.max(4, leftReach(r0.ordered[0]) - colW[0] / 2, leftReach(r1.ordered[0]) - (colW[0] + minColGap / 2));
        padR = Math.max(turnW, rightReach(r0.ordered[sp - 1]) - colW[sp - 1] / 2, rightReach(r1.ordered[m - 1]) - (colW[sp - 1] + minColGap / 2));
      }

      const r0 = byRow[0], r1 = byRow[1];
      const namePicGap = (NAME_OFF - NAME_CAP) * L;
      const rowClearGap = twoRows ? Math.max(0.50 * T, 2 * namePicGap) : 0;
      const totalH = twoRows ? (r0.topPad + r0.botPad + rowClearGap + r1.topPad + r1.botPad) : r0.h;
      const minTotalW = minBodyW + padL + padR;

      const fits = minTotalW <= inner.w + 0.5 && totalH <= inner.h + 0.5;
      if (allowWideGap === null) return { fits, totalW: minTotalW, totalH };

      const availBody = Math.max(minBodyW, inner.w - padL - padR);
      const extra = Math.max(0, availBody - minBodyW);
      const ng = minColGaps.length;
      const maxSingleGap = allowWideGap ? Infinity : MAX_GAP * T;
      const colGaps = minColGaps.map((g) => Math.max(g, Math.min(maxSingleGap, g + (ng ? extra / ng : 0))));
      const bodyW = colW.reduce((s, w) => s + w, 0) + colGaps.reduce((s, g) => s + g, 0);
      const x0 = inner.x + (inner.w - bodyW - padL - padR) / 2 + padL;

      const colCx = new Array(sp);
      let cxCursor = x0;
      for (let c = 0; c < sp; c++) {
        if (c > 0) cxCursor += colGaps[c - 1];
        colCx[c] = cxCursor + colW[c] / 2;
        cxCursor += colW[c];
      }
      const gapMid = [];
      for (let c = 0; c < sp - 1; c++) {
        gapMid.push(((colCx[c] + colW[c] / 2) + (colCx[c + 1] - colW[c + 1] / 2)) / 2);
      }

      const topStart = inner.y + (inner.h - totalH) / 2;
      r0.rowCy = topStart + r0.topPad;
      if (twoRows) r1.rowCy = r0.rowCy + r0.botPad + rowClearGap + r1.topPad;

      const at = new Array(n);
      byRow.forEach((r) => {
        const nameY = r.rowCy - r.maxH / 2 - L * NAME_OFF;
        const rowValY = r.rowCy + r.rowMaxBot + VL * VAL_OFF;
        r.ordered.forEach((it, idx) => {
          it.x = (r.ri === 1 && brick) ? gapMid[idx] : colCx[it.col];
          it.y = r.rowCy + it.dy;
          const showVal = showValUnder[it.si];
          at[it.si] = {
            i: it.si, x: it.x, y: it.y, w: it.w, h: it.h, row: it.row, dir: it.dir,
            nameBelow: false, showVal,
            nameX: it.x, nameY, nameAnchor: 'middle',
            valX: it.x, valY: rowValY, valAnchor: 'middle',
          };
        });
      });

      let minGap = Infinity;
      byRow.forEach((r) => {
        for (let k = 1; k < r.ordered.length; k++) {
          const a = r.ordered[k - 1], b = r.ordered[k];
          minGap = Math.min(minGap, (b.x - a.x) - a.w / 2 - b.w / 2);
        }
      });
      if (twoRows) {
        minGap = Math.min(minGap, (r1.rowCy - r1.maxH / 2) - (r0.rowCy + r0.rowMaxBot));
      }
      if (!Number.isFinite(minGap)) minGap = 0;

      return { fits, T, L, VL, twoRows, brick, rowClearGap, namePicGap, rows: byRow, at, minGap };
    }

    const solveT = (twoRows) => {
      let lo = 60, hi = 330;
      const okLo = buildModel(twoRows, lo, labelOfT(lo, mf), valSizeOf(labelOfT(lo, mf), mf), null).fits;
      if (!okLo) return 0;
      for (let k = 0; k < 26; k++) {
        const mid = (lo + hi) / 2;
        const lm = labelOfT(mid, mf);
        if (buildModel(twoRows, mid, lm, valSizeOf(lm, mf), null).fits) lo = mid; else hi = mid;
      }
      return Math.min(330, lo);
    };

    const forceTwo = variant === 'snake' && n > 4;
    const T1 = forceTwo ? 0 : solveT(false);
    const T2 = n >= 4 ? solveT(true) : 0;
    const twoRows = forceTwo || (n >= 4 && T2 >= 1.03 * Math.max(T1, 1) && T2 >= 170);
    const T = twoRows ? (T2 || 60) : (T1 || 60);
    if (twoRows) {
      const tallSol = solveTallTally(stagesIn, inner, names, mf, T);
      if (tallSol) return tallSol;
    }
    const cramped = (twoRows ? T2 === 0 : T1 === 0) || T < (twoRows ? 170 : 120);

    const namesFitRows = (rows, L) => rows.every((r) => {
      for (let k = 1; k < r.ordered.length; k++) {
        const a = r.ordered[k - 1], b = r.ordered[k];
        if (b.x - a.x < 0.5 * (nw(a.si, L) + nw(b.si, L)) + NAME_GAP * L) return false;
      }
      return true;
    });

    let L = labelOfT(T, mf);
    let sol = buildModel(twoRows, T, L, valSizeOf(L, mf), false);
    if (!namesFitRows(sol.rows, L)) {
      const wide = buildModel(twoRows, T, L, valSizeOf(L, mf), true);
      if (namesFitRows(wide.rows, L)) sol = wide;
    }
    while (L > mf && !namesFitRows(sol.rows, L)) {
      L -= 1;
      sol = buildModel(twoRows, T, L, valSizeOf(L, mf), true);
    }
    const tight = !namesFitRows(sol.rows, L);
    let minDx = Infinity;
    sol.rows.forEach((r) => {
      for (let k = 1; k < r.ordered.length; k++) minDx = Math.min(minDx, r.ordered[k].x - r.ordered[k - 1].x);
    });
    const maxLetters = Math.max(1, Math.floor((minDx / mf - NAME_GAP) / CW));

    return {
      T, size: T, L: sol.L, VL: sol.VL, twoRows, brick: sol.brick,
      rowGap: twoRows ? sol.rowClearGap : null,
      rowGapRatio: twoRows && T > 0 ? sol.rowClearGap / T : null,
      namePicGap: sol.namePicGap,
      tight, cramped, maxLetters,
      minGap: sol.minGap, minGapRatio: T > 0 ? sol.minGap / T : 0,
      rows: sol.rows, at: sol.at,
    };
  }

  function curveArrow(S, pts, st) {
    if (pts.length > 2) S.path(pts.slice(0, -1), st);
    S.arrow(...pts[pts.length - 2], ...pts[pts.length - 1], st);
  }

  function ringArrow(S, G, aIdx, bIdx, st) {
    const th0 = G.at[aIdx].th, th1 = G.at[bIdx].th;
    const padAng = (t, idx) => {
      const sp = Math.hypot(G.Rx * Math.sin(t), G.Ry * Math.cos(t)) || 1;
      const tx = (G.Rx * Math.sin(t)) / sp, ty = (G.Ry * Math.cos(t)) / sp;
      const half = 0.5 * Math.hypot(G.at[idx].w * tx, G.at[idx].h * ty);
      return (half + 0.08 * G.T) / sp;
    };
    const a0 = th0 - padAng(th0, aIdx);
    const a1 = (th1 > th0 ? th1 - 2 * Math.PI : th1) + padAng(th1, bIdx);
    const pts = Array.from({ length: 13 }, (_, k) => {
      const t = a0 + ((a1 - a0) * k) / 12;
      return [G.cx + G.Rx * Math.cos(t), G.cy - G.Ry * Math.sin(t)];
    });
    curveArrow(S, pts, st);
  }

  function linkArrow(S, G, variant, i, st) {
    if (variant === 'cycle') return ringArrow(S, G, i - 1, i, st);
    const a = G.at[i - 1], b = G.at[i];
    const pad = 0.06 * G.T;
    const ay = a.arrowY != null ? a.arrowY : a.y;
    const by = b.arrowY != null ? b.arrowY : b.y;
    if (a.row === b.row) {
      const d = Math.sign(b.x - a.x);
      const aHalf = a.inkW != null ? Math.max(a.inkW / 2, 0.16 * (G.tileT || G.T)) : a.w / 2;
      const bHalf = b.inkW != null ? Math.max(b.inkW / 2, 0.16 * (G.tileT || G.T)) : b.w / 2;
      const x0 = a.x + d * (aHalf + pad);
      const x1 = b.x - d * (bHalf + pad);
      const y = a.h === b.h ? ay : by;
      return S.arrow(x0, y, x1, y, st);
    }
    const aEdge = a.inkW != null ? a.inkW / 2 : a.w / 2;
    const bEdge = b.inkW != null ? b.inkW / 2 : b.w / 2;
    const ax = a.x + aEdge + pad;
    const bx = b.x + bEdge + pad;
    const turnOff = G.tileT ? 0.14 * G.tileT : (G.brick ? 0.34 : 0.44) * G.T;
    const xTurn = Math.max(ax, bx) + turnOff;
    const dy = by - ay;
    const radTop = Math.min(48, Math.abs(dy) * 0.25, Math.max(12, xTurn - ax));
    const radBot = Math.min(G.brick ? 88 : 48, Math.abs(dy) * 0.35, Math.max(12, (xTurn - bx) * 0.45));
    const pts = [[ax, ay], [xTurn - radTop, ay]];
    for (let k = 1; k <= 5; k++) {
      const ang = -Math.PI / 2 + (k / 5) * (Math.PI / 2);
      pts.push([xTurn - radTop + radTop * Math.cos(ang), ay + radTop + radTop * Math.sin(ang)]);
    }
    pts.push([xTurn, by - radBot]);
    for (let k = 1; k <= 5; k++) {
      const ang = (k / 5) * (Math.PI / 2);
      pts.push([xTurn - radBot + radBot * Math.cos(ang), by - radBot + radBot * Math.sin(ang)]);
    }
    pts.push([bx, by]);
    curveArrow(S, pts, st);
  }

  const words = (s) => s.trim().split(/\s+/).length;

  Ink.form('flow', {
    ops: ['sequence', 'transform'],
    inputs: ['steps'],
    stage: 'wide',
    tiles: true,
    ordered: true,
    use: 'a short process: stages as pictures or values joined by arrows, and how much survives it',
    not: 'branching choices (use tree) or more than 7 stages',
    variants: {
      row: { use: '2-7 stages left to right; wraps into two aligned rows from 4 up when larger' },
      snake: { use: '5-7 stages: splits cleanly into two aligned rows past 4' },
      cycle: { use: 'a loop that comes back to its start: stages on a wide ellipse' },
    },
    schema: SCHEMA,
    params: {},
    example: {
      variant: 'row',
      data: {
        steps: [
          { name: 'sample', value: 120 },
          { name: 'extract', value: 84 },
          { name: 'amplify', value: 60 },
          { name: 'read', value: 48, part: 'gauge' },
        ],
      },
      params: {},
    },
    layout,
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, items = c.items, n = items.length, st = state.data.steps, v = state.variant, d = state.data;
      const stages = (c.geom && c.geom.stages) || st.map((s) => resolveStage(s, 0, false, 0));
      const results = (c.geom && c.geom.results) || [];
      const main = state.role === 'b' ? 'c2' : 'c1';
      const mf = fig.ctx.minFont;
      // Stage numbers ("1 · name") and the verb pills are layout input, so the solver keeps room for them.
      const numbered = d.showSteps != null ? Boolean(d.showSteps) : (v === 'snake' && !c.readout);   // value flows read by their numbers
      const shown = st.map((s, i) => (numbered ? `${i + 1} · ${s.name}` : s.name));
      const pillSize = Math.max(mf, 38);
      const pillW = (str) => 0.64 * pillSize * String(str).length + 56;
      const hopW = v === 'cycle' ? [] : st.map((s, i) => (i > 0 && s.via ? pillW(s.via) : 0));
      const hasRes = results.map((r, i) => Boolean(r) && st[i].value == null);
      const layStages = stages.map((sg, i) => (hasRes[i] ? { ...sg, printsValue: false, valStr: results[i].w } : sg));
      const hasVal = st.map((s) => s.value != null);
      const annotated = numbered || hasRes.some(Boolean) || hopW.some((w) => w > 0);
      const minVL = annotated ? layout(v, stages, box, st.map((s) => s.name), hasVal, mf).VL : 0;
      const G = layout(v, layStages, box, shown, hasVal.map((h, i) => h || hasRes[i]), mf, { hopW, minVL });
      const L = G.L, VL = G.VL;
      const pen = Math.max(4, Math.min(10, G.T * 0.03));
      const fi = state.focus == null ? -1 : typeof state.focus === 'number' ? state.focus : items.indexOf(state.focus);
      const emitIssue = (what, fix) => { if (typeof S.issue === 'function') S.issue(what, fix); };
      const St = typeof S.issue === 'function' ? S : Object.assign(Object.create(S), { issue: () => {} });
      // Stage pictures print registered: the small filled units of a tile (tally dots, vessel liquid, line heads)
      // sit exactly in their outlines, never on the print offset that reads as a misprint at this size.
      const Sreg = Object.create(St);
      ['circle', 'dot', 'poly', 'rect', 'path', 'line', 'wedge'].forEach((k) => {
        if (typeof St[k] !== 'function') return;
        Sreg[k] = (...args) => {
          const last = args[args.length - 1];
          if (last && typeof last === 'object' && !Array.isArray(last)) {
            args[args.length - 1] = { ...last, off: false, offX: undefined, offY: undefined };
          }
          return St[k](...args);
        };
      });

      stages.forEach((sg, i) => {
        if (sg.kind === 'none') {
          emitIssue(`flow: stage "${st[i].name}" has no picture`, 'give it a tile (ink card flow lists them) or a value');
        }
      });
      if (G.tight) {
        const longest = st.reduce((m, s) => (s.name.length > m.length ? s.name : m), '');
        emitIssue(`flow: stage names do not fit on one line (longest "${longest}")`, `shorten stage names to <= ${G.maxLetters} letters, use fewer stages, or split into a second figure`);
      } else if (G.cramped) {
        emitIssue('flow: too many stages to draw with enough room', 'use fewer stages or split into a second figure');
      }

      let budget = 11;
      const cw = CW * L;
      const showName = shown.map((nm) => {
        if (v !== 'cycle') return !G.tight;
        const ok = !G.tight && nm.length * cw + 24 <= box.w * 0.4 && words(nm) <= budget;
        if (ok) budget -= words(nm);
        return ok;
      });

      // The verb pill on the hop into stage i: above the arrow in the gap, or right of the U-turn.
      const drawVia = (i, a, live) => {
        const A = G.at[i - 1], B = G.at[i], str = st[i].via;
        const ay = A.arrowY != null ? A.arrowY : A.y, by = B.arrowY != null ? B.arrowY : B.y;
        let x, y;
        if (A.row === B.row) {
          const dd = Math.sign(B.x - A.x) || 1;
          const aHalf = A.inkW != null ? Math.max(A.inkW / 2, 0.16 * (G.tileT || G.T)) : A.w / 2;
          const bHalf = B.inkW != null ? Math.max(B.inkW / 2, 0.16 * (G.tileT || G.T)) : B.w / 2;
          x = ((A.x + dd * aHalf) + (B.x - dd * bHalf)) / 2;
          y = (A.h === B.h ? ay : by) - (0.62 * pillSize + 20);
        } else {
          const pad = 0.06 * G.T, aEdge = A.inkW != null ? A.inkW / 2 : A.w / 2, bEdge = B.inkW != null ? B.inkW / 2 : B.w / 2;
          const turnOff = G.tileT ? 0.14 * G.tileT : (G.brick ? 0.34 : 0.44) * G.T;
          x = Math.max(A.x + aEdge + pad, B.x + bEdge + pad) + turnOff + 14 + pillW(str) / 2;
          y = (ay + by) / 2;
        }
        const o = { c: live ? 'c3' : main, size: pillSize, preserveCase: true, a, live };
        if (typeof S.tag === 'function') S.tag(x, y, str, o);
        else S.label(x, y, str, { size: pillSize, preserveCase: true, a, live });
      };
      // The stage's result on its row's value line: words in hand, numbers through S.val, the last stage in c3.
      const drawResult = (i, g, a, live) => {
        const r = results[i], last = i === n - 1, cTok = last ? 'c3' : 'ink';
        const o = { size: VL, anchor: 'middle', a, live };
        if (r.text != null) return S.label(g.valX, g.valY, r.text, { ...o, font: 'hand', preserveCase: true, c: cTok });
        if (r.math) {
          if (typeof S.math === 'function') return S.math(g.valX, g.valY, r.math, { size: VL, c: cTok, a, live });
          return S.label(g.valX, g.valY, r.plain, { ...o, font: 'hand', preserveCase: true, c: cTok });
        }
        if (r.pre) {
          const nv = c.nums[r.num], digits = nv ? fmtN(nv.value, nv.dec || 0).length : 2;
          const lw = 0.5 * VL * r.pre.length, vw = 0.56 * VL * digits, gap = 0.3 * VL, x0 = g.valX - (lw + gap + vw) / 2;
          S.label(x0, g.valY, r.pre, { ...o, anchor: 'start', font: 'hand', preserveCase: true, c: cTok });
          return S.val(r.num, x0 + lw + gap, g.valY, { ...o, anchor: 'start', c: cTok });
        }
        return S.val(r.num, g.valX, g.valY, { ...o, size: last ? Math.round(VL * 1.15) : VL, c: cTok });
      };

      if (v === 'cycle') {
        ringArrow(S, G, n - 1, 0, { c: 'ink', w: pen, draw: Ink.itemP(state.reveal, n - 1, n) });
      }
      G.at.forEach((g, i) => {
        const p = Ink.itemP(state.reveal, i, n);
        if (p <= 0) return;
        const pa = Math.min(1, p * 2), pn = Math.max(0, p * 2 - 1);
        const liveVal = fi === i ? (state.liveP != null ? state.liveP : 1) : undefined;
        if (i > 0) linkArrow(S, G, v, i, { c: 'ink', w: pen, draw: pa });
        if (i > 0 && hopW[i] > 0 && pa > 0.6) drawVia(i, Math.min(1, (pa - 0.6) / 0.4), liveVal);
        const q = i === 0 ? p : pn;
        const sg = stages[i];
        if (sg.kind === 'tile') {
          const def = Ink.tile(sg.tile);
          const tileMinFont = (sg.tile === 'tally' || sg.tile === 'line') ? VL : mf;
          const ownTotal = hasRes[i] && results[i].pre;   // the result line prints "lit of total" instead
          const tileCtx = {
            subject: d.subject || null,
            main,
            minFont: tileMinFont,
            index: i,
            val: (id, vx, vy, vo) => (ownTotal && id === 'total' ? null : S.val(sg.valMap[id] || `t${i}_${id}`, vx, vy, vo)),
          };
          const drawTile = () => S.g({ x: g.x, y: g.y + (g.tileDy || 0) }, () => def.draw(Sreg, sg.fields, G.tileT || G.T, q, tileCtx));
          if (liveVal) S.dim(false, drawTile);
          else drawTile();
        } else if (sg.kind === 'part') {
          // A photon's own default is a flat ray; as a stage icon it fills the stage's height like the others,
          // so its name on the shared name line sits next to it.
          const fit = sg.part === 'photon' ? { amp: G.T * 0.34, lambda: G.T / 2.6 } : {};
          const pp = { c: main, draw: q, ...fit, ...(liveVal ? { live: liveVal } : {}) };
          // A settled part prints registered too (the gauge sweep is a small offset wedge); a live part keeps
          // S.part so its glow stays one unit.
          const pfn = !liveVal && Ink._parts && Ink._parts[sg.part];
          if (pfn && typeof S.g === 'function') S.g({ x: g.x, y: g.y }, () => pfn(Sreg, pp, G.T));
          else S.part(sg.part, g.x, g.y, G.T, pp);
        }
        const na = q <= 0.65 ? 0 : Math.min(1, (q - 0.65) / 0.35);
        if (showName[i] && na > 0.01) {
          S.g({ live: liveVal }, () => S.label(g.nameX, g.nameY, shown[i], { size: L, anchor: g.nameAnchor, a: na }));
        }
        if (c.nums['v' + i] && !sg.printsValue) {
          S.val('v' + i, g.valX, g.valY, { size: VL, c: main, anchor: g.valAnchor, a: q });
        } else if (hasRes[i] && g.valY != null && na > 0.01) {
          drawResult(i, g, na, liveVal);
        }
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
