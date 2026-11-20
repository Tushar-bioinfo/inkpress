(function (global) { // equation: short formula set large; ratio renders as a stacked KaTeX fraction with compound num/den support.
  'use strict';
  const Ink = global.Ink;
  const TERM = {
    type: 'object',
    req: { sym: { type: 'string', max: 24 }, value: { type: 'number' } },
    opt: { name: { type: 'string', max: 14 } },
  };
  const SIDE = { desc: 'term | [terms]{1..3} | { terms, op?: "product"|"sum" }' };
  const SCHEMA = {
    type: 'object',
    req: {
      op: { enum: ['product', 'sum', 'ratio', 'power'] },
    },
    opt: {
      terms: { type: 'array', min: 2, max: 4, of: TERM },
      num: SIDE,
      den: SIDE,
      result: { type: 'object', req: { sym: { type: 'string', max: 24 } } },
    },
  };

  // The fewest decimals (0..max) that print v exactly, else max.
  function decFit(v, max) {
    for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d;
    return max;
  }
  // Width of a KaTeX symbol in em: main glyphs ~0.62 em, sub/superscript glyphs ~0.42 em, a command (\mu) = one glyph.
  function symEm(tex) {
    const s = String(tex || '')
      .replace(/\\(mathrm|mathbf|text|operatorname)\{([^}]*)\}/g, '$2')
      .replace(/\\(cos|sin|tan|sec|csc|cot|log|ln|exp|max|min|det|lim|arg|dim|var|cov|ReLU|relu)\b/g, '$1')
      .replace(/\\(cdot|times|div|pm|approx|sim|equiv|neq|leq|geq)/g, 'x')
      .replace(/\\[a-zA-Z]+/g, 'x')
      .replace(/\\./g, 'x');
    const k = s.search(/[_^]/), main = (k < 0 ? s : s.slice(0, k)).replace(/[{}\s]/g, ''), scr = k < 0 ? '' : s.slice(k).replace(/[{}_^\s]/g, '');
    let mw = 0;
    for (const ch of main) mw += /[|()\[\].,]/.test(ch) ? 0.34 : 0.68;
    return Math.max(0.75, mw + 0.44 * scr.length);
  }
  const OPS = { product: '\\times', sum: '+', ratio: '/', power: null };

  function parseSide(raw, p) {
    if (Array.isArray(raw)) {
      const err = Ink.validate({ type: 'array', min: 1, max: 3, of: TERM }, raw, p);
      if (err) throw new Error(err);
      return { terms: raw, op: 'product' };
    }
    if (raw && typeof raw === 'object' && Array.isArray(raw.terms)) {
      const err = Ink.validate({
        type: 'object',
        req: { terms: { type: 'array', min: 1, max: 3, of: TERM } },
        opt: { op: { enum: ['product', 'sum'] } },
      }, raw, p);
      if (err) throw new Error(err);
      return { terms: raw.terms, op: raw.op || 'product' };
    }
    const err = Ink.validate(TERM, raw, p);
    if (err) throw new Error(err);
    return { terms: [raw], op: 'product' };
  }

  function sideVal(side) {
    const vs = side.terms.map((t) => t.value);
    return side.op === 'sum' ? vs.reduce((a, b) => a + b, 0) : vs.reduce((a, b) => a * b, 1);
  }

  function compute(data) {
    const op = data.op;
    let allTerms = null;
    let geom = { isRatio: op === 'ratio' };
    let r;

    if (op === 'ratio' && (data.num != null || data.den != null)) {
      if (data.terms != null) throw new Error('data.terms: pass either terms or num/den, not both');
      if (data.num == null) throw new Error('data.num: required when den is given');
      if (data.den == null) throw new Error('data.den: required when num is given');
      const numSide = parseSide(data.num, 'data.num');
      const denSide = parseSide(data.den, 'data.den');
      if (numSide.terms.length + denSide.terms.length > 5) {
        throw new Error('data: ratio supports at most 5 terms total across num and den');
      }
      const nv = sideVal(numSide);
      const dv = sideVal(denSide);
      if (dv === 0) throw new Error('data.den: cannot divide by 0');
      r = nv / dv;
      if (!Number.isFinite(r)) throw new Error('data: ratio is not a finite number');
      allTerms = [...numSide.terms, ...denSide.terms];
      geom = {
        isRatio: true,
        numCount: numSide.terms.length,
        denCount: denSide.terms.length,
        numOp: numSide.op,
        denOp: denSide.op,
      };
    } else {
      if (data.terms == null) throw new Error('data.terms: required');
      const T = data.terms, n = T.length;
      if ((op === 'ratio' || op === 'power') && n !== 2) {
        throw new Error(`data.terms: op "${op}" takes exactly 2 terms, got ${n}`);
      }
      if (op === 'ratio' && T[1].value === 0) throw new Error('data.terms[1].value: cannot divide by 0');
      const v = T.map((t) => t.value);
      r = op === 'product' ? v.reduce((a, b) => a * b, 1)
        : op === 'sum' ? v.reduce((a, b) => a + b, 0)
          : op === 'ratio' ? v[0] / v[1]
            : Math.pow(v[0], v[1]);
      if (!Number.isFinite(r)) throw new Error(`data.terms: ${v[0]} ^ ${v[1]} is not a finite number`);
      allTerms = T;
      if (op === 'ratio') {
        geom = { isRatio: true, numCount: 1, denCount: 1, numOp: 'product', denOp: 'product' };
      }
    }

    const nums = {};
    allTerms.forEach((t, i) => { nums['v' + i] = { value: t.value, dec: decFit(t.value, 3), shown: true }; });
    nums.result = { value: r, dec: decFit(r, op === 'ratio' ? 2 : 3), shown: true };
    const items = [...allTerms.map((_, i) => 't' + i), 'result'];
    return {
      nums,
      readout: 'result',
      readoutLabel: data.result ? data.result.sym : null,
      steps: [...allTerms.map((_, i) => ({ focus: 't' + i, num: 'v' + i })), { focus: 'result', num: 'result' }],
      broken: false,
      items,
      geom,
    };
  }

  // Pieces left to right at math size s for inline ops (product, sum, power).
  function pieces(d, c, s, VL, NL) {
    const T = d.terms;
    const out = [], numW = (id) => { const x = c.nums[id]; return 0.56 * VL * (x.value.toFixed(x.dec).length + 0.2); };
    const nameW = (t) => (t.name && NL ? 0.68 * NL * t.name.length : 0);
    T.forEach((t, i) => {
      const sup = d.op === 'power' && i === 1, ss = sup ? s * 0.62 : s;
      if (i > 0 && !sup) out.push({ kind: 'op', w: s * 0.88, tex: OPS[d.op] });
      out.push({ kind: 'term', i, sup, ss, sym: t.sym, nw: nameW(t), w: Math.max(symEm(t.sym) * ss, numW('v' + i)) + s * (d.op === 'power' ? 0.18 : 0.12) });
    });
    out.push({ kind: 'op', w: s * 0.96, tex: '=' });
    const rs = d.result ? d.result.sym : null;
    out.push({ kind: 'result', sym: rs, nw: 0, w: rs ? Math.max(symEm(rs) * s + s * 0.16, numW('result')) : 0.56 * s * (c.nums.result.value.toFixed(c.nums.result.dec).length + 0.2) });
    const place = () => { let x = 0; out.forEach((p) => { p.x = x + p.w / 2; x += p.w; }); };
    place();
    const named = out.filter((p) => p.nw);
    for (let k = 1; k < named.length; k++) {
      const a = named[k - 1], b = named[k], need = (a.nw + b.nw) / 2 + NL * 0.65 - (b.x - a.x);
      if (need > 0) { out[out.indexOf(b) - 1].w += need; place(); }
    }
    const lo = Math.min(0, ...named.map((p) => p.x - p.nw / 2)), hi = Math.max(out[out.length - 1].x + out[out.length - 1].w / 2, ...named.map((p) => p.x + p.nw / 2));
    return { P: out, lo, W: hi - lo };
  }

  function sideSlotLayout(sideTerms, startIdx, sideOp, c, VL, NL, hasName) {
    const slots = [];
    const numW = (id) => { const x = c.nums[id]; return 0.58 * VL * (x.value.toFixed(x.dec).length + 0.35); };
    const nameW = (t) => (hasName && t.name && NL ? 0.70 * NL * t.name.length : 0);
    const joinTex = sideOp === 'sum' ? '+' : '\\cdot';
    const joinW = Math.max(VL * 0.72, hasName ? NL * 1.15 : 0);

    let x = 0;
    sideTerms.forEach((t, idx) => {
      const gi = startIdx + idx;
      if (idx > 0) {
        slots.push({ kind: 'join', tex: joinTex, x: x + joinW / 2, w: joinW });
        x += joinW;
      }
      const w = Math.max(numW('v' + gi), nameW(t)) + VL * 0.14;
      slots.push({ kind: 'term', gi, term: t, x: x + w / 2, w });
      x += w;
    });
    // Ensure adjacent names never come closer than 1.05 * NL.
    const termSlots = slots.filter((q) => q.kind === 'term');
    for (let k = 1; k < termSlots.length; k++) {
      const prev = termSlots[k - 1], cur = termSlots[k];
      const pw = nameW(prev.term), cw = nameW(cur.term);
      if (pw > 0 && cw > 0) {
        const edgeDist = (cur.x - cw / 2) - (prev.x + pw / 2);
        const minNeed = NL * 1.1;
        if (edgeDist < minNeed) {
          const shift = minNeed - edgeDist;
          const idxCur = slots.indexOf(cur);
          for (let q = idxCur; q < slots.length; q++) slots[q].x += shift;
          if (idxCur > 0 && slots[idxCur - 1].kind === 'join') slots[idxCur - 1].x += shift * 0.5;
          x += shift;
        }
      }
    }
    return { slots, w: x };
  }

  Ink.form('equation', {
    ops: ['calc', 'part-whole'], inputs: ['expr'],
    use: 'a short formula set large: product/sum (2-4 terms), power (2 terms), or ratio as stacked fraction (terms or num/den)',
    not: 'a long derivation, more than 4 terms in a row, or when the picture of the quantity matters more than the formula',
    variants: { terms: { use: 'product/sum (2-4 terms), power (2 terms), or ratio (stacked fraction via 2 terms or compound num/den)' } },
    schema: SCHEMA,
    params: {},
    example: { variant: 'terms', data: { terms: [{ sym: 'I', value: 0.5, name: 'current' }, { sym: 'R', value: 220, name: 'resistance' }], op: 'product', result: { sym: 'V' } }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const d = state.data, c = state.computed, items = c.items, n = items.length, mf = fig.ctx.minFont;
      const main = state.role === 'b' ? 'c2' : 'c1';
      const altCol = state.role === 'b' ? 'c1' : 'c2';
      const colToks = [main, 'c4', altCol, main, 'c4'];
      const colMacs = [state.role === 'b' ? '\\cb' : '\\ca', '\\cd', state.role === 'b' ? '\\ca' : '\\cb', state.role === 'b' ? '\\cb' : '\\ca', '\\cd'];

      if (c.geom && c.geom.isRatio) {
        const g = c.geom;
        const allTerms = d.terms ? d.terms : [...parseSide(d.num, 'data.num').terms, ...parseSide(d.den, 'data.den').terms];
        const numTerms = allTerms.slice(0, g.numCount);
        const denTerms = allTerms.slice(g.numCount);
        const anyName = allTerms.some((t) => Boolean(t.name));

        const symSideEm = (arr, sideOp) => {
          const sum = arr.reduce((acc, t) => acc + symEm(t.sym), 0);
          return sum + Math.max(0, arr.length - 1) * (sideOp === 'sum' ? 0.78 : 0.56);
        };
        const fracEmW = Math.max(symSideEm(numTerms, g.numOp), symSideEm(denTerms, g.denOp)) + 0.25;
        const rs = d.result ? d.result.sym : null;
        const resValStr = c.nums.result.value.toFixed(c.nums.result.dec);

        let s, VL, NL, hasName, lay;
        const measureRatio = (sz, useName) => {
          const vl = Math.max(mf, Math.min(128, Math.round(sz * 0.56)));
          const nl = useName ? Math.max(mf, Math.min(54, Math.round(sz * 0.36))) : 0;
          const numLay = sideSlotLayout(numTerms, 0, g.numOp, c, vl, nl, useName);
          const denLay = sideSlotLayout(denTerms, g.numCount, g.denOp, c, vl, nl, useName);
          const fracW = fracEmW * sz + sz * 0.28;
          const eqW = sz * 0.98;
          const barW = Math.max(numLay.w, denLay.w) + vl * 0.44;
          // The result is a plain number on the bar's midline; its symbol lives in the hero readout.
          const resW = 0.58 * vl * 1.15 * (resValStr.length + 0.35);
          const totalW = fracW + eqW + barW + eqW + resW;

          // Numbers sit close to the bar, like a printed fraction (not floating a line away).
          const valOff = vl * 0.8 + 22;
          const nameOff = useName ? valOff + vl * 0.72 + nl * 0.85 + 16 : valOff;
          const numNameHit = useName && numTerms.some((t) => t.name);
          const denNameHit = useName && denTerms.some((t) => t.name);
          const topHalf = Math.max(sz * 1.24, numNameHit ? nameOff + nl * 0.58 : valOff + vl * 0.54);
          const botHalf = Math.max(sz * 1.24, denNameHit ? nameOff + nl * 0.58 : valOff + vl * 0.54);
          const resHalf = vl * 0.6;
          const totalH = Math.max(topHalf, resHalf) + Math.max(botHalf, resHalf);
          return { vl, nl, numLay, denLay, fracW, eqW, barW, resW, totalW, valOff, nameOff, topHalf, botHalf, totalH };
        };

        for (hasName of anyName ? [true, false] : [false]) {
          for (s = 188; s >= mf; s -= 4) {
            lay = measureRatio(s, hasName);
            if (lay.totalW <= box.w * 0.93 && lay.totalH <= box.h * 0.88) break;
          }
          if (s >= mf) break;
        }
        s = Math.max(s, mf);
        if (!lay) lay = measureRatio(s, false);
        VL = lay.vl;
        NL = lay.nl;

        const yMid = box.y + (box.h - (lay.topHalf + lay.botHalf)) / 2 + lay.topHalf;
        const left = box.x + (box.w - lay.totalW) / 2;
        const xFrac = left + lay.fracW / 2;
        const xEq1 = left + lay.fracW + lay.eqW / 2;
        const barX0 = left + lay.fracW + lay.eqW;
        const barX1 = barX0 + lay.barW;
        const barCx = (barX0 + barX1) / 2;
        const xEq2 = barX1 + lay.eqW / 2;
        const xRes = barX1 + lay.eqW + lay.resW / 2;

        const on = (name, fn) => {
          const i = items.indexOf(name), p = Ink.itemP(state.reveal, i, n);
          if (i < 0 || p <= 0) return;
          const hit = state.focus != null && (state.focus === name || state.focus === i);
          S.g({ live: hit ? (state.liveP != null ? state.liveP : 1) : undefined }, () => fn(Math.min(1, p * 1.5)));
        };

        const buildSideTex = (arr, startIdx, sideOp) => {
          const joiner = sideOp === 'sum' ? ' \\mu{+} ' : ' \\mu{\\cdot} ';
          return arr.map((t, idx) => {
            const gi = startIdx + idx;
            const mac = colMacs[gi % colMacs.length];
            const hit = state.focus != null && (state.focus === 't' + gi || state.focus === gi);
            const inner = `${mac}{${t.sym}}`;
            return hit ? `\\lv{${inner}}` : inner;
          }).join(joiner);
        };

        const p0 = Ink.itemP(state.reveal, 0, n);
        if (p0 > 0) {
          const a0 = Math.min(1, p0 * 1.5);
          const fracTex = `\\displaystyle\\frac{${buildSideTex(numTerms, 0, g.numOp)}}{${buildSideTex(denTerms, g.numCount, g.denOp)}}`;
          S.math(xFrac, yMid, fracTex, { size: s, a: a0, id: 'ratio-frac' });
          S.math(xEq1, yMid, '=', { size: s, c: 'mute', a: a0 });
          S.line(barX0 + 4, yMid, barX1 - 4, yMid, { c: 'ink', w: 'mark', wobble: 0.25, a: a0 });
        }

        const drawSideVals = (sideLay, yVal, yName, isNum) => {
          const xStart = barCx - sideLay.w / 2;
          sideLay.slots.forEach((sl, idx) => {
            if (sl.kind === 'join') {
              const prevTerm = sideLay.slots[idx - 1], nextTerm = sideLay.slots[idx + 1];
              const pPrev = prevTerm ? Ink.itemP(state.reveal, prevTerm.gi, n) : 0;
              const pNext = nextTerm ? Ink.itemP(state.reveal, nextTerm.gi, n) : 0;
              const ap = Math.min(1, Math.min(pPrev, pNext) * 1.5);
              if (ap > 0.01) S.math(xStart + sl.x, yVal, sl.tex, { size: Math.max(mf, Math.round(VL * 0.82)), c: 'mute', a: ap });
              return;
            }
            const gi = sl.gi, t = sl.term, cTok = colToks[gi % colToks.length];
            if (state.stepMark) {
              const flyY = isNum ? (yMid - lay.topHalf - 54) : (yMid + lay.botHalf + 54);
              state.stepMark(gi, xStart + sl.x, flyY);
            }
            on('t' + gi, (a) => {
              S.val('v' + gi, xStart + sl.x, yVal, { size: VL, c: cTok, a });
              if (t.name && hasName) {
                S.label(xStart + sl.x, isNum ? yName : yName, t.name, { size: NL, c: 'mute', a });
              }
            });
          });
        };

        drawSideVals(lay.numLay, yMid - lay.valOff, yMid - lay.nameOff, true);
        drawSideVals(lay.denLay, yMid + lay.valOff, yMid + lay.nameOff, false);

        const resIdx = items.indexOf('result');
        const pRes = Ink.itemP(state.reveal, resIdx, n);
        if (pRes > 0) {
          S.math(xEq2, yMid, '=', { size: s, c: 'mute', a: Math.min(1, pRes * 1.5) });
        }
        on('result', (a) => {
          S.val('result', xRes, yMid, { size: Math.round(VL * 1.15), c: 'c3', a });
        });
        return;
      }

      // Inline row layout for product, sum, power.
      const topH = (sz) => (d.op === 'power' ? sz * 0.75 : sz * 0.55);
      let s, VL, NL, P, W, H, X0, hasName;
      for (hasName of d.terms.some((t) => t.name) ? [true, false] : [false]) {
        for (s = 260; s >= mf; s -= 4) {
          VL = Math.max(mf, Math.min(144, Math.round(s * 0.56)));
          const nl0 = hasName ? Math.max(mf, Math.min(78, Math.round(s * 0.36))) : 0;
          if (hasName && pieces(d, c, s, VL, 0).W <= box.w * 0.94) {
            for (NL = nl0; NL > mf && pieces(d, c, s, VL, NL).W > box.w * 0.94; NL -= 2);
          } else NL = nl0;
          ({ P, lo: X0, W } = pieces(d, c, s, VL, NL));
          H = topH(s) + s * 0.68 + VL * 1.5 + (hasName ? NL * 1.45 : 0);
          if (W <= box.w * 0.94 && H <= box.h * 0.92) break;
        }
        if (s >= mf) break;
      }
      s = Math.max(s, mf);
      const top = box.y + (box.h - H) / 2, ySym = top + topH(s), yVal = ySym + s * 0.68 + VL * 0.6, yName = yVal + VL * 0.78 + NL * 0.75;
      const left = box.x + (box.w - W) / 2 - X0, P2 = P.map((p) => ({ ...p, x: left + p.x }));
      const on = (name, fn) => {
        const i = items.indexOf(name), p = Ink.itemP(state.reveal, i, n);
        if (i < 0 || p <= 0) return;
        const hit = state.focus != null && (state.focus === name || state.focus === i);
        S.g({ live: hit ? (state.liveP != null ? state.liveP : 1) : undefined }, () => fn(Math.min(1, p * 1.5)));
      };
      let pending = null;
      P2.forEach((p) => {
        if (p.kind === 'op') { pending = p; return; }
        const id = p.kind === 'term' ? 't' + p.i : 'result', opP = pending;
        pending = null;
        if (opP) { const ip = Ink.itemP(state.reveal, items.indexOf(id), n); if (ip > 0) S.math(opP.x, ySym, opP.tex, { size: s, c: 'mute', a: Math.min(1, ip * 1.5) }); }
        on(id, (a) => {
          if (p.kind === 'term') {
            const t = d.terms[p.i];
            const sx = p.sup ? p.x - p.w / 2 + symEm(t.sym) * p.ss / 2 : p.x;
            S.math(sx, p.sup ? ySym - s * 0.42 : ySym, t.sym, { size: Math.max(mf, Math.round(p.ss)), c: main, a });
            S.val('v' + p.i, p.x, yVal, { size: VL, a });
            if (t.name && hasName) S.label(p.x, yName, t.name, { size: NL, c: 'mute', a });
          } else if (p.sym) {
            S.math(p.x, ySym, p.sym, { size: s, c: 'c3', a });
            S.val('result', p.x, yVal, { size: VL, c: 'c3', a });
          } else S.val('result', p.x, ySym, { size: s, c: 'c3', a });
        });
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
