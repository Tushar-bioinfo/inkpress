(function (global) { // scale: one thick felt number line, named pins, optional thresholds, a c4 pointer (param value).
  'use strict';
  const Ink = global.Ink;
  const NAMED = { type: 'object', req: { name: { type: 'string', max: 12 }, value: { type: 'number' } } };
  const SCHEMA = {
    type: 'object',
    req: { min: { type: 'number' }, max: { type: 'number' }, marks: { type: 'array', of: NAMED, min: 1, max: 6 } },
    opt: { thresholds: { type: 'array', of: NAMED, min: 1, max: 3 }, log: { type: 'bool' }, sym: { type: 'string', max: 32 } },
  };
  const decOf = (v, max) => { for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d; return max; };
  // Up to 5 round ticks inside [lo, hi]: the smallest 1-2-5 step that gives at most 5.
  function ticks(lo, hi) {
    for (let e = Math.floor(Math.log10(hi - lo)) - 1; ; e++) {
      for (const m of [1, 2, 5]) {
        const s = m * Math.pow(10, e), a = Math.ceil(lo / s - 1e-9), b = Math.floor(hi / s + 1e-9);
        if (b - a + 1 <= 5) { const vals = []; for (let k = a; k <= b; k++) vals.push(+(k * s).toFixed(10)); return { vals, dec: Math.max(0, -Math.floor(Math.log10(s) + 1e-9)) }; }
      }
    }
  }

  function compute(data, params) {
    const log = Boolean(data.log);
    if (!(data.max > data.min)) throw new Error(`data.max: expected more than data.min (${data.min}), got ${data.max}`);
    if (log && data.min <= 0) throw new Error(`data.min: a log scale needs values above 0, got ${data.min}`);
    const pos = (v) => (log ? Math.log10(v) : v), lo = pos(data.min), hi = pos(data.max);
    const inside = (list, key) => (list || []).forEach((m, i) => {
      if (m.value < data.min || m.value > data.max) throw new Error(`data.${key}[${i}].value: ${m.value} is outside min..max (${data.min}..${data.max})`);
      if (key === 'thresholds' && i && m.value <= list[i - 1].value) throw new Error(`data.thresholds[${i}].value: thresholds must rise left to right`);
    });
    inside(data.marks, 'marks'); inside(data.thresholds, 'thresholds');
    const v = params.value;
    if (v < lo - 1e-9 || v > hi + 1e-9) throw new Error(`params.value: ${v} is outside the scale (${+lo.toFixed(4)}..${+hi.toFixed(4)})${log ? '; on a log scale value is the power of ten' : ''}`);
    const th = (data.thresholds || []).map((t) => pos(t.value));
    const zone = th.filter((p) => p <= v).length;
    const nums = { value: { value: v, dec: decOf(v, 2), shown: true }, zone: { value: zone, dec: 0, shown: false } };
    let tk;
    if (log) {
      const e0 = Math.ceil(lo - 1e-9), e1 = Math.floor(hi + 1e-9), st = Math.max(1, Math.ceil((e1 - e0 + 1) / 5)), vals = [];
      for (let e = e0; e <= e1; e += st) vals.push(e);
      tk = { vals, dec: 0 };
    } else tk = ticks(lo, hi);
    const geom = { lo, hi, log, tick: tk.vals.map((p, i) => { nums['tk' + i] = { value: p, dec: tk.dec, shown: false }; return { id: 'tk' + i, p }; }) };
    const order = data.marks.map((m, i) => i).sort((a, b) => data.marks[a].value - data.marks[b].value || a - b);
    geom.order = order; geom.mp = data.marks.map((m) => pos(m.value)); geom.th = th;
    return {
      nums, readout: 'value', readoutLabel: data.sym || (log ? '\\log_{10}' : null), steps: [],
      broken: th.length > 0 && v > th[th.length - 1] + 1e-9, items: order.map((i) => 'm' + i), geom,
    };
  }

  // Labels are set in capitals on plate: 0.695 em upper bound for horizontal fit checks.
  const tw = (str, L) => 0.695 * L * String(str).length;

  Ink.form('scale', {
    ops: ['compare', 'lookup', 'distribute'], inputs: ['points', 'groups'],
    still: 'overlay',
    use: 'up to 6 named values on one number line (log10 if they span powers of ten), a pointer reads one off',
    not: 'two measures per thing (use plot scatter), or many values (use dist)',
    variants: { line: { use: 'a thick number line with named pins, thresholds that split it into zones, a c4 pointer at param value (with log:true, value is the power of ten)' } },
    schema: SCHEMA,
    params: { value: { min: -1000, max: 1000, default: 0, dec: 1 } },
    example: { variant: 'line', data: { min: 32, max: 43, marks: [{ name: 'cold', value: 34 }, { name: 'normal', value: 37 }, { name: 'flu', value: 39.5 }], thresholds: [{ name: 'fever', value: 38 }, { name: 'danger', value: 41 }], sym: 'T' }, params: { value: 37 } , driver: { param: 'value', from: 34, to: 41 } },
    compute,
    draw(S, box, fig, state) {
      const d = state.data, c = state.computed, g = c.geom, items = c.items, n = items.length, mf = fig.ctx.minFont;
      const main = state.role === 'b' ? 'c2' : 'c1', hasTh = g.th.length > 0;
      const supS = (L) => Math.max(mf, Math.round(L * 0.7));
      const numStr = (x) => x.value.toFixed(x.dec);
      const sciW = (valObj, L) => {
        const s = numStr(valObj);
        if (!g.log) return 0.56 * L * s.length;
        return 0.56 * L * 2.1 + 0.56 * supS(L) * s.length;
      };
      const numW = (id, L) => sciW(c.nums[id], L);

      const padEdgeL = box.x <= 126 ? 16 : 12, padEdgeR = box.x + box.w >= 1790 ? 16 : 12, padEdgeB = box.y + box.h >= 930 ? 16 : 12;
      const xMin = box.x + padEdgeL, xMax = box.x + box.w - padEdgeR, rowW = Math.max(40, xMax - xMin);
      const sorted = [...g.order].sort((a, b) => g.mp[a] - g.mp[b]);
      const tickHalfW = (id, l) => sciW(c.nums[id], l) / 2;

      const relaxRow = (indices, ws, targets, gap) => {
        if (!indices.length) return [];
        const cxs = indices.map((k) => targets[k]);
        for (let m = 0; m < indices.length; m++) {
          const hw = ws[indices[m]] / 2;
          const minC = m === 0 ? xMin + hw : cxs[m - 1] + ws[indices[m - 1]] / 2 + gap + hw;
          cxs[m] = Math.max(cxs[m], minC);
        }
        for (let m = indices.length - 1; m >= 0; m--) {
          const hw = ws[indices[m]] / 2;
          const maxC = m === indices.length - 1 ? xMax - hw : cxs[m + 1] - ws[indices[m + 1]] / 2 - gap - hw;
          cxs[m] = Math.min(cxs[m], maxC);
        }
        for (let pass = 0; pass < 2; pass++) {
          for (let m = 0; m < indices.length; m++) {
            const hw = ws[indices[m]] / 2;
            const lo = m === 0 ? xMin + hw : cxs[m - 1] + ws[indices[m - 1]] / 2 + gap + hw;
            const hi = m === indices.length - 1 ? xMax - hw : cxs[m + 1] - ws[indices[m + 1]] / 2 - gap - hw;
            cxs[m] = Math.min(hi, Math.max(lo, targets[indices[m]]));
          }
        }
        return indices.map((k, m) => ({ k, cx: cxs[m] }));
      };
      const solveRow = (names, xs, lMax) => {
        for (let q = lMax; q >= mf; q -= 1) {
          const ws = names.map((nm) => tw(nm, q)), gap = 1.06 * q;
          const need = ws.reduce((s, v) => s + v, 0) + Math.max(0, names.length - 1) * gap;
          if (need <= rowW + 0.5) {
            return { size: q, placed: relaxRow(names.map((_, k) => k), ws, xs, gap), all: true };
          }
        }
        const ws = names.map((nm) => tw(nm, mf)), gap = 1.06 * mf;
        const placed = [];
        let end = xMin - gap;
        for (let k = 0; k < names.length; k++) {
          const cx = Math.max(xs[k], end + gap + ws[k] / 2);
          if (cx + ws[k] / 2 <= xMax + 0.5) { placed.push(k); end = cx + ws[k] / 2; }
        }
        return { size: mf, placed: relaxRow(placed, ws, xs, gap), all: placed.length === names.length };
      };

      // Three clean tiers under the axis: (1) tick numbers, (2) arrow values, (3) threshold names.
      const kTick = g.log ? 1.72 : 1.38;
      const kVal = g.log ? 5.25 : 4.25;
      const kTh = kVal + 1.85;
      const maxL = box.w >= 1200 ? 50 : box.w >= 800 ? 54 : Math.max(mf, Math.round(box.w / 12));
      let L, lv, X0, X1, px;
      for (L = Math.max(mf, maxL); ; L = Math.max(mf, L - 2)) {
        const spanEst = Math.max(80, box.w - padEdgeL - padEdgeR - 40), spanD = (g.hi - g.lo) || 1;
        const t0 = g.tick[0], tN = g.tick[g.tick.length - 1];
        const leftOver = t0 ? Math.max(18, (g.log ? 1.35 * L : numW(t0.id, L) / 2) + 8 - ((t0.p - g.lo) / spanD) * spanEst) : 18;
        const rightOver = tN ? Math.max(18, tickHalfW(tN.id, L) + 8 - ((g.hi - tN.p) / spanD) * spanEst) : 18;
        X0 = box.x + padEdgeL + leftOver;
        X1 = box.x + box.w - padEdgeR - rightOver;
        px = (p) => X0 + ((p - g.lo) / (g.hi - g.lo)) * (X1 - X0);
        const xs = sorted.map((i) => px(g.mp[i])), pinRes = solveRow(sorted.map((i) => d.marks[i].name), xs, L);
        const tx = g.th.map(px), thRes = hasTh ? solveRow(d.thresholds.map((t) => t.name), tx, L) : { size: L, placed: [], all: true };
        const nameH = pinRes.size * 1.55, thH = !hasTh ? 0 : thRes.size * 1.1;
        const belowH = (hasTh ? kTh * L + thH * 0.5 : kVal * L + L * 0.65) + padEdgeB;
        lv = { Ln: pinRes.size, pinRes, Lt: thRes.size, thRes, nameH, belowH };
        lv.textH = nameH + Math.max(16, L * 0.42) + belowH + 14;
        if (lv.textH + L * 2.35 <= box.h || L <= mf) break;
      }

      const pinPos = new Map();
      lv.pinRes.placed.forEach(({ k, cx }) => pinPos.set(sorted[k], cx));
      const thPos = new Map();
      lv.thRes.placed.forEach(({ k, cx }) => thPos.set(k, cx));
      if (!lv.pinRes.all) {
        const fitN = lv.pinRes.placed.length;
        S.issue(`scale: only ${fitN} of ${d.marks.length} pin names fit horizontally on one line`, `use at most ${Math.max(1, fitN)} marks at this width, or shorten names`);
      }
      if (hasTh && !lv.thRes.all) {
        const fitT = lv.thRes.placed.length;
        S.issue(`scale: only ${fitT} of ${d.thresholds.length} threshold names fit horizontally on one line`, `use at most ${Math.max(1, fitT)} thresholds at this width, or shorten names`);
      }

      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : { lerp: (_a, b) => b };
      const R = Math.max(Math.round(bm.lerp(11, 16)), L * 0.42), stem = Math.max(L * 1.15, Math.min(box.h * 0.28, box.h - lv.textH - 4));
      const H = lv.textH - padEdgeB + stem, top = box.y + Math.max(12, (box.h - padEdgeB - H) / 2);
      const yLine = top + lv.nameH + R + stem;
      const yTick = yLine + kTick * L, yVal = yLine + kVal * L, yTh = yLine + kTh * L;
      const yArrowBot = yVal - (g.log ? 1.48 : 1.12) * L;

      const sciBounds = (valObj, x, sz) => {
        if (!g.log) { const hw = sciW(valObj, sz) / 2; return { x0: x - hw, x1: x + hw }; }
        const es = supS(sz), ew = 0.56 * es * numStr(valObj).length;
        return { x0: x - ew / 2 - 2 - 0.56 * sz * 2.1, x1: x + ew / 2 + 2 };
      };
      const sciAt = (id, valObj, x, y, size, col, a, spotDimmed) => {
        const sd = spotDimmed ? { spotDimmed: true } : null;
        if (!g.log) return S.val(id, x, y, { size, c: col, a, ...sd });
        const es = supS(size), ew = 0.56 * es * numStr(valObj).length;
        S.label(x - ew / 2 - 2, y, '10', { size, c: col, a, font: 'num', anchor: 'end', preserveCase: true, ...sd });
        S.val(id, x - ew / 2 + 2, y - size * 0.42, { size: es, c: col, a, anchor: 'start', ...sd });
      };
      const r0 = Math.min(1, state.reveal * 4);

      const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const mixRgb = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));
      const apcaAbs = (txt, bg) => {
        const lum = (rgb) => 0.2126729 * Math.pow(rgb[0] / 255, 2.4) + 0.7151522 * Math.pow(rgb[1] / 255, 2.4) + 0.0721750 * Math.pow(rgb[2] / 255, 2.4);
        const cl = (y) => (y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414));
        const yt = cl(lum(txt)), yb = cl(lum(bg));
        const s = yb > yt ? (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14 : (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
        return Math.max(0, (Math.abs(s) - 0.027) * 100);
      };
      const palObj = Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes[fig.ctx.pal];
      const refPal = Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes.rose;
      const ROSE_REF_IDX = { c1: 0, cat1: 0, c2: 1, cat2: 1, c3: 2, cat3: 2, c4: 3, cat4: 3 };
      const ROSE_REF_FALLBACK = {
        c1: '#6A4BA8', cat1: '#6A4BA8',
        c2: '#6B0F2E', cat2: '#6B0F2E',
        c3: '#3D1E7A', cat3: '#3D1E7A',
        c4: '#C2187E', cat4: '#C2187E',
      };
      const roseRefHex = (tok) => {
        const idx = ROSE_REF_IDX[tok];
        if (idx != null) {
          const pens = Ink.riso && (Ink.riso.ROSE_PENS || (Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.pens));
          if (pens && pens[idx] && pens[idx].under) return pens[idx].under;
          return ROSE_REF_FALLBACK[tok];
        }
        return refPal && refPal[tok];
      };
      const trailAlpha = (tok, baseA) => {
        if (!palObj || !palObj.dark || !refPal) return baseA;
        const nHex = palObj[tok] || (typeof tok === 'string' && tok.startsWith('cat') ? palObj['c' + tok.slice(3)] : null);
        const rHex = roseRefHex(tok);
        if (!nHex || !rHex) return baseA;
        const rBg = hexRgb(refPal.paper), target = apcaAbs(mixRgb(hexRgb(rHex), rBg, baseA), rBg);
        const nFg = hexRgb(nHex), nBg = hexRgb(palObj.paper);
        let lo = baseA, hi = 0.90;
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2;
          if (apcaAbs(mixRgb(nFg, nBg, mid), nBg) < target) lo = mid; else hi = mid;
        }
        return +((lo + hi) / 2).toFixed(2);
      };

      // The zone past the last threshold: hatch along the line (blocked).
      if (hasTh) S.rect(px(g.th[g.th.length - 1]), yLine - L * 0.26, X1 + 12 - px(g.th[g.th.length - 1]), L * 0.52, { c: 'c2', fc: 'c2', fill: 'hatch', w: 'guide', a: r0 });
      S.line(X0 - 12, yLine, X1 + 12, yLine, { w: 'hero', draw: r0, isAxis: true });

      // Light dial-stop marks accumulated during timed playback.
      if (Array.isArray(state.stops)) {
        const stopA = trailAlpha('c4', 0.40) * r0;
        state.stops.forEach((sv) => {
          const sx = px(sv);
          if (Number.isFinite(sx)) S.dot(sx, yLine, 5, { c: 'c4', a: stopA });
        });
      }

      const pa = Math.min(1, state.reveal * 2);
      const trail = Array.isArray(state.trail) ? state.trail : [];
      const arrowList = [
        ...trail.map((tr, ti) => {
          const tok = tr.c || 'c4';
          const baseA = tr.a != null ? tr.a : 0.45;
          return {
            val: tr.value,
            valObj: { value: tr.value, dec: tr.dec != null ? tr.dec : c.nums.value.dec, unit: '' },
            id: 'tr' + ti,
            isMain: false,
            c: tok,
            a: trailAlpha(tok, baseA) * pa,
            label: tr.label || null,
          };
        }),
        {
          val: c.nums.value.value,
          valObj: c.nums.value,
          id: 'value',
          isMain: true,
          c: state.arrowC || 'c4',
          a: pa,
          label: state.arrowLabel || null,
        },
      ].sort((a, b) => a.val - b.val);

      const arrowLabelW = (ar) => {
        const vw = sciW(ar.valObj, L);
        return ar.label ? tw(ar.label, L) + L * 0.45 + vw : vw;
      };
      const arrowTargetXs = arrowList.map((ar) => px(ar.val));
      const arrowWs = arrowList.map(arrowLabelW);
      const thOnArrow = g.th.map((p) => arrowTargetXs.some((ax) => Math.abs(ax - px(p)) < Math.max(18, L * 0.45)));
      const downThXs = g.th.map((p, i) => (thOnArrow[i] ? null : px(p))).filter((x) => x != null);
      // Threshold names: the solved row, except a name under the arrow stays on the arrow's vertical and its
      // neighbours step aside to keep the gap (else the two names read as one phrase).
      const thX = g.th.map((p, i) => (thOnArrow[i] ? px(p) : thPos.has(i) ? thPos.get(i) : null));
      {
        const wT = (i) => tw(d.thresholds[i].name, lv.Lt), gapT = 1.06 * lv.Lt;
        const on = g.th.map((_, i) => i).filter((i) => thX[i] != null).sort((a, b) => thX[a] - thX[b]);
        on.forEach((i, m) => {
          if (!thOnArrow[i]) return;
          for (let j = m + 1; j < on.length && !thOnArrow[on[j]]; j++) {
            const a = on[j - 1], b = on[j];
            thX[b] = Math.min(xMax - wT(b) / 2, Math.max(thX[b], thX[a] + wT(a) / 2 + gapT + wT(b) / 2));
          }
          for (let j = m - 1; j >= 0 && !thOnArrow[on[j]]; j--) {
            const a = on[j + 1], b = on[j];
            thX[b] = Math.max(xMin + wT(b) / 2, Math.min(thX[b], thX[a] - wT(a) / 2 - gapT - wT(b) / 2));
          }
        });
      }

      // Tier 1: tick numbers — always draw tick marks; omit tick number where an arrow or downward threshold lands on it.
      let lastR = -1e9;
      g.tick.forEach((t) => {
        const x = px(t.p), w = sciW(c.nums[t.id], L), hw = w / 2, tb = sciBounds(c.nums[t.id], x, L);
        S.line(x, yLine - L * 0.28, x, yLine + L * 0.28, { w: 'mark', a: r0 });
        if (x - hw < lastR + L * 0.6) return;
        const hitArrow = arrowTargetXs.some((ax) => ax >= tb.x0 - L * 0.58 && ax <= tb.x1 + L * 0.58);
        const hitTh = downThXs.some((tx) => tx >= tb.x0 - L * 0.58 && tx <= tb.x1 + L * 0.58);
        if (hitArrow || hitTh) return;
        sciAt(t.id, c.nums[t.id], x, yTick, L, 'mute', r0);
        lastR = x + hw;
      });

      // Arrows & Tier 2: all arrows draw full length; nudge obstructing value labels sideways from downward threshold lines.
      const clearX = L * 0.62;
      const arrowLabelTargets = arrowList.map((_, k) => {
        const ax = arrowTargetXs[k], hw = arrowWs[k] / 2;
        let txHit = null, bestD = Infinity;
        for (const tx of downThXs) {
          const d = Math.abs(ax - tx);
          if (d < hw + clearX && d < bestD) { bestD = d; txHit = tx; }
        }
        if (txHit == null) return ax;
        const leftCandidate = txHit - clearX - hw;
        const rightCandidate = txHit + clearX + hw;
        if (ax <= txHit && leftCandidate - hw >= xMin) return leftCandidate;
        if (rightCandidate + hw <= xMax) return rightCandidate;
        return leftCandidate;
      });
      const placedArrowVs = relaxRow(arrowList.map((_, k) => k), arrowWs, arrowLabelTargets, L * 0.85);
      placedArrowVs.forEach((pl, k) => {
        const hw = arrowWs[k] / 2;
        for (const tx of downThXs) {
          if (Math.abs(pl.cx - tx) < hw + clearX) {
            const leftX = Math.max(xMin + hw, tx - clearX - hw);
            const rightX = Math.min(xMax - hw, tx + clearX + hw);
            pl.cx = pl.cx <= tx ? leftX : rightX;
          }
        }
      });

      arrowList.forEach((ar, k) => {
        const ax = arrowTargetXs[k], vx = placedArrowVs[k] ? placedArrowVs[k].cx : ax;
        S.arrow(ax, yArrowBot, ax, yLine + 8, { c: ar.c, w: ar.isMain ? 'hero' : 'mark', head: 'fill', a: ar.a });

        const totalW = arrowWs[k];
        const isTrail = !ar.isMain;
        if (ar.label) {
          const lb = S.label(vx - totalW / 2, yVal, ar.label, { size: L, anchor: 'start', c: ar.c, a: ar.a, ...(isTrail ? { spotDimmed: true } : {}) });
          const valX = (lb ? lb.x + lb.w : vx - totalW / 2 + tw(ar.label, L)) + L * 0.45 + sciW(ar.valObj, L) / 2;
          if (ar.isMain) sciAt('value', ar.valObj, valX, yVal, L, ar.c, ar.a, false);
          else S.withNums({ ns: ar.id, nums: { v: ar.valObj } }, () => sciAt('v', ar.valObj, valX, yVal, L, ar.c, ar.a, true));
        } else {
          if (ar.isMain) sciAt('value', ar.valObj, vx, yVal, L, ar.c, ar.a, false);
          else S.withNums({ ns: ar.id, nums: { v: ar.valObj } }, () => sciAt('v', ar.valObj, vx, yVal, L, ar.c, ar.a, true));
        }
      });

      // Pin stems & Tier above axis: vertical stems, leaning <= 30 deg only when needed; elbows only in narrow panels.
      const hy = yLine - stem, maxLean = Math.max(0, yLine - (hy + R)) * Math.tan(Math.PI / 6);
      const pinElbows = sorted.filter((i) => pinPos.has(i) && Math.abs(pinPos.get(i) - px(g.mp[i])) > maxLean && Math.abs(pinPos.get(i) - px(g.mp[i])) > 2);
      const pR = pinElbows.filter((i) => pinPos.get(i) >= px(g.mp[i]));
      const pL = pinElbows.filter((i) => pinPos.get(i) < px(g.mp[i])).reverse();
      const pinYBand = new Map(), pbTop = hy + R + 12, pbBot = Math.max(pbTop + 8, yLine - 12);
      for (const grp of [pR, pL]) grp.forEach((i, idx) => pinYBand.set(i, pbTop + (pbBot - pbTop) * (grp.length > 1 ? 0.25 + (0.55 * idx) / (grp.length - 1) : 0.5)));

      g.order.forEach((i) => {
        const id = 'm' + i, k = items.indexOf(id), p = Ink.itemP(state.reveal, k, n);
        if (p <= 0) return;
        const hit = state.focus != null && (state.focus === id || state.focus === k);
        S.g({ live: hit ? (state.liveP != null ? state.liveP : 1) : undefined }, () => {
          const xp = px(g.mp[i]), cx = pinPos.has(i) ? pinPos.get(i) : xp, dx = cx - xp, a = Math.min(1, p * 1.6), draw = Math.min(1, p * 2);
          if (Math.abs(dx) <= 2) S.line(xp, yLine, xp, hy + R, { w: 'mark', draw });
          else if (Math.abs(dx) <= maxLean) {
            const len = Math.hypot(dx, hy - yLine) || 1;
            S.line(xp, yLine, cx - (dx / len) * R, hy - ((hy - yLine) / len) * R, { w: 'mark', draw });
          } else {
            const yB = pinYBand.get(i) ?? (pbTop + pbBot) / 2;
            S.path([[xp, yLine], [xp, yB], [cx, yB], [cx, hy + R]], { sharp: true, w: 'mark', draw });
          }
          if (typeof S.pip === 'function') S.pip(cx, hy, R, { c: main, a, seed: 30 + i });
          else S.circle(cx, hy, R, { c: 'ink', fc: main, fill: 'crayon', w: 3, a });
          if (pinPos.has(i)) S.label(cx, hy - R - lv.Ln * 1.05, d.marks[i].name, { size: lv.Ln, a });
        });
      });

      // Tier 3: threshold names & dashed threshold lines. Downward line always joins its name; upward-only only when an arrow lands directly on it.
      const thTop = Math.max(hy + R + L * 0.65, yLine - stem * 0.55);
      const thLowerTop = yLine + L * 0.34;
      const thBends = new Map();
      const thShifted = g.th.map((_, i) => i).filter((i) => !thOnArrow[i] && thX[i] != null && Math.abs(thX[i] - px(g.th[i])) > 6);
      const thR = thShifted.filter((i) => thX[i] >= px(g.th[i])).reverse(), thL = thShifted.filter((i) => thX[i] < px(g.th[i]));
      const thBand0 = yVal + L * 0.72, thBand1 = Math.max(thBand0 + 6, yTh - lv.Lt * 0.92);
      for (const grp of [thR, thL]) grp.forEach((i, idx) => thBends.set(i, thBand0 + (thBand1 - thBand0) * (grp.length > 1 ? 0.25 + (0.5 * idx) / (grp.length - 1) : 0.5)));

      g.th.forEach((p, i) => {
        const xp = px(p), cx = thX[i] != null ? thX[i] : xp, yEnd = yTh - lv.Lt * 0.92;
        if (thOnArrow[i]) {
          // Arrow lands on this threshold: dashed line above axis only; name directly beneath arrow value on the same vertical.
          if (yLine - thTop >= 12) S.line(xp, thTop, xp, yLine, { c: 'c2', w: 'mark', dash: true, a: r0 });
        } else if (thBends.has(i)) {
          const yB = thBends.get(i);
          if (yLine - thTop >= 12) S.line(xp, thTop, xp, yLine, { c: 'c2', w: 'mark', dash: true, a: r0 });
          S.path([[xp, thLowerTop], [xp, yB], [cx, yB], [cx, yEnd]], { sharp: true, c: 'c2', w: 'mark', dash: true, a: r0 });
        } else {
          if (yLine - thTop >= 12) S.line(xp, thTop, xp, yLine, { c: 'c2', w: 'mark', dash: true, a: r0 });
          S.line(xp, thLowerTop, xp, yEnd, { c: 'c2', w: 'mark', dash: true, a: r0 });
        }
        if (thX[i] != null) S.label(cx, yTh, d.thresholds[i].name, { size: lv.Lt, c: 'c2', a: r0 });
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
