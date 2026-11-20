(function (global) { // equation: one short formula set large, each term's value under its symbol, the result in c3.
  'use strict';
  const Ink = global.Ink;
  const SCHEMA = {
    type: 'object',
    req: {
      terms: { type: 'array', min: 2, max: 4, of: { type: 'object', req: { sym: { type: 'string', max: 24 }, value: { type: 'number' } }, opt: { name: { type: 'string', max: 12 } } } },
      op: { enum: ['product', 'sum', 'ratio', 'power'] },
    },
    opt: { result: { type: 'object', req: { sym: { type: 'string', max: 24 } } } },
  };
  // The fewest decimals (0..max) that print v exactly, else max.
  function decFit(v, max) {
    for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d;
    return max;
  }
  // Width of a KaTeX symbol in em: main glyphs ~0.62 em, sub/superscript glyphs ~0.42 em, a command (\mu) = one glyph.
  function symEm(tex) {
    const s = tex.replace(/\\(mathrm|mathbf|text|operatorname)\{([^}]*)\}/g, '$2').replace(/\\[a-zA-Z]+/g, 'x').replace(/\\./g, 'x');
    const k = s.search(/[_^]/), main = (k < 0 ? s : s.slice(0, k)).replace(/[{}\s]/g, ''), scr = k < 0 ? '' : s.slice(k).replace(/[{}_^\s]/g, '');
    return Math.max(0.75, 0.66 * main.length + 0.42 * scr.length);
  }
  const OPS = { product: '\\times', sum: '+', ratio: '/', power: null };

  function compute(data) {
    const T = data.terms, n = T.length, op = data.op;
    if ((op === 'ratio' || op === 'power') && n !== 2) throw new Error(`data.terms: op "${op}" takes exactly 2 terms, got ${n}`);
    if (op === 'ratio' && T[1].value === 0) throw new Error('data.terms[1].value: cannot divide by 0');
    const v = T.map((t) => t.value);
    const r = op === 'product' ? v.reduce((a, b) => a * b, 1) : op === 'sum' ? v.reduce((a, b) => a + b, 0)
      : op === 'ratio' ? v[0] / v[1] : Math.pow(v[0], v[1]);
    if (!Number.isFinite(r)) throw new Error(`data.terms: ${v[0]} ^ ${v[1]} is not a finite number`);
    const nums = {};
    T.forEach((t, i) => { nums['v' + i] = { value: t.value, dec: decFit(t.value, 3), shown: true }; });
    nums.result = { value: r, dec: decFit(r, op === 'ratio' ? 2 : 3), shown: true };
    const items = [...T.map((_, i) => 't' + i), 'result'];
    return {
      nums, readout: 'result', readoutLabel: data.result ? data.result.sym : null,
      steps: [...T.map((_, i) => ({ focus: 't' + i, num: 'v' + i })), { focus: 'result', num: 'result' }],
      broken: false, items,
    };
  }

  // Pieces left to right at math size s: {kind, i, w (px), x (centre)}, and the row's extent. Value widths use the num
  // font (~0.56 em). A name may spread under the operators beside it; if two names would touch, the operator widens.
  function pieces(d, c, s, VL, NL) {
    const out = [], numW = (id) => { const x = c.nums[id]; return 0.56 * VL * (x.value.toFixed(x.dec).length + 0.2); };
    const nameW = (t) => (t.name && NL ? 0.68 * NL * t.name.length : 0);
    d.terms.forEach((t, i) => {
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

  Ink.form('equation', {
    ops: ['calc', 'part-whole'], inputs: ['expr'],
    use: 'a short formula (2-4 terms) set large: each value under its symbol, the result computed',
    not: 'a long derivation, more than 4 terms, or when the picture of the quantity matters more than the formula',
    variants: { terms: { use: 'product, sum, ratio or power of 2-4 named terms; one term lit at a time' } },
    schema: SCHEMA,
    params: {},
    example: { variant: 'terms', data: { terms: [{ sym: 'I', value: 0.5, name: 'current' }, { sym: 'R', value: 220, name: 'resistance' }], op: 'product', result: { sym: 'V' } }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const d = state.data, c = state.computed, items = c.items, n = items.length, mf = fig.ctx.minFont;
      const main = state.role === 'b' ? 'c2' : 'c1';
      // The largest math size whose row (symbols over values over names) fits the box both ways; names go first if not.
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
      let pending = null;   // an operator draws on with the term after it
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
