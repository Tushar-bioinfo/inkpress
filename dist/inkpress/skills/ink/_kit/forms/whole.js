(function (global) { // whole: parts of one whole as a stacked bar or a 10 x 10 dot grid; shares in whole percent.
  'use strict';
  const Ink = global.Ink;
  const SCHEMA = {
    type: 'object',
    req: { parts: { type: 'array', min: 2, max: 6, of: { type: 'object', req: { name: { type: 'string', max: 12 }, value: { type: 'number', min: 0 } } } } },
    opt: { focus: { type: 'string', max: 12 } },
  };
  // Whole percents that add up to 100: floor each share, then give the leftover units to the largest remainders.
  function lrr(vals) {
    const tot = vals.reduce((a, b) => a + b, 0), raw = vals.map((v) => (v * 100) / tot), out = raw.map(Math.floor);
    let left = 100 - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => i).sort((a, b) => (raw[b] - out[b]) - (raw[a] - out[a]) || a - b);
    for (let k = 0; left > 0; k++, left--) out[order[k % order.length]]++;
    return out;
  }

  function compute(data) {
    const P = data.parts, seen = {};
    P.forEach((p, i) => { if (seen[p.name] != null) throw new Error(`data.parts[${i}].name: "${p.name}" is used twice`); seen[p.name] = i; });
    const total = P.reduce((a, p) => a + p.value, 0);
    if (!(total > 0)) throw new Error('data.parts: the values add up to 0; at least one must be above 0');
    if (data.focus != null && seen[data.focus] == null) throw new Error(`data.focus: "${data.focus}" is not a part; known: ${P.map((p) => p.name).join(', ')}`);
    const pct = lrr(P.map((p) => p.value)), nums = {};
    P.forEach((p, i) => { nums['pct:' + p.name] = { value: pct[i], dec: 0, unit: '%', shown: true }; });
    const dec = Math.min(2, Math.max(0, ...P.map((p) => (String(p.value).split('.')[1] || '').length)));
    nums.total = { value: total, dec, shown: false };
    let top = 0;
    P.forEach((p, i) => { if (p.value > P[top].value) top = i; });
    const ri = data.focus != null ? seen[data.focus] : top;
    return { nums, readout: 'pct:' + P[ri].name, readoutLabel: null, steps: [], broken: false, items: P.map((_, i) => 'p' + i), geom: { pct, ri, total } };
  }

  // Colour of part i: the answer part in c3, the rest c1, c2, c4 flat, then the same hues in a second fill.
  function paint(g, n, role, alt) {
    const hues = role === 'b' ? ['c1', 'c2', 'cat4'] : ['c2', 'c1', 'cat4'];   // c2 first: on rose c1 is close to c3; cat4 (not c4) parts from c2 by lightness
    let k = 0;
    return Array.from({ length: n }, (_, i) => (i === g.ri ? { c: 'c3', fill: 'crayon' } : { c: hues[k % 3], fill: k++ < 3 ? 'crayon' : alt }));
  }
  const tw = (str, L) => 0.68 * L * String(str).length;   // plate sets labels in capitals
  const pw = (v, L) => 0.56 * L * (String(v).length + 1);  // a whole percent in the num font
  const has = (S, k) => S && typeof S[k] === 'function';
  // The Soft Pastel ground: the form box kept inside the plate's safe area; insetBox shrinks a box on every side.
  const groundBox = (box, fig) => {
    const safe = fig.ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
    const x = Math.max(box.x, safe + 24), y = Math.max(box.y, safe + 24);
    const x2 = Math.min(box.x + box.w, Ink.tokens.stage.w - safe - 32), y2 = Math.min(box.y + box.h, Ink.tokens.stage.h - safe - 32);
    return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
  };
  const insetBox = (b, m) => ({ x: b.x + m, y: b.y + m, w: Math.max(160, b.w - 2 * m), h: Math.max(160, b.h - 2 * m) });
  // One bar segment: V4 crayon colouring-in inside a crisp 4B ink outline (registered rect without riso);
  // the live part also gets the W1 C1 glow along its outline.
  function seg(S, x, y, w, h, cl, lv) {
    const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    if (has(S, 'crayon')) {
      S.crayon(pts, { c: cl.c, seed: 17 + Math.round(x) });
      S.path([...pts, pts[0]], { sharp: true, c: 'ink', w: 'mark' });
    } else S.rect(x, y, w, h, { c: 'ink', fc: cl.c, fill: cl.fill, w: 'mark', off: false });
    if (lv > 0 && has(S, 'focusGlow')) S.focusGlow({ x, y, w, h, r: 4 }, { tok: 'c3', live: lv });
  }
  // One waffle dot: an organic S.pip (crayon + soft 4B rim); a registered circle without riso. Parts past the
  // third hue repeat a hue as hollow pips (the riso stand-in for the old hatch).
  function dot(S, x, y, r, cl, a, seed) {
    if (has(S, 'pip')) S.pip(x, y, r, { c: cl.c, filled: cl.fill !== 'hatch', a, seed });
    else S.circle(x, y, r, { c: 'ink', fc: cl.c, fill: cl.fill, w: 2.5, a, off: false });
  }

  const DRAW = {
    bar(S, box, d, g, on, L0, mf, col, fit) {
      const P = d.parts, n = P.length, pad = 16;
      const xMin = box.x + pad, xMax = box.x + box.w - pad - 8, W = Math.max(40, xMax - xMin);
      const availH = Math.max(120, box.h - 2 * pad);
      // All labels sit on ONE horizontal baseline above the bar (`>= 1.13 x L` apart); name and percent have a clear line gap.
      function solveLine(L) {
        const gap = 1.13 * L, bws = P.map((p, i) => Math.max(tw(p.name, L), pw(g.pct[i], L)));
        let x = xMin;
        const targets = P.map((_, i) => { const w = (W * g.pct[i]) / 100, c = x + w / 2; x += w; return c; });
        const fitsAll = bws.reduce((s, v) => s + v, 0) + Math.max(0, n - 1) * gap <= W + 0.5;
        let show = P.map((_, i) => i);
        if (!fitsAll) {
          // Keep largest shares (and g.ri) that fit on one line with `gap`.
          const byShare = P.map((_, i) => i).sort((a, b) => (b === g.ri) - (a === g.ri) || g.pct[b] - g.pct[a]);
          const kept = [];
          for (const idx of byShare) {
            const cand = [...kept, idx].sort((a, b) => a - b);
            const need = cand.reduce((s, j) => s + bws[j], 0) + Math.max(0, cand.length - 1) * gap;
            if (need <= W + 0.5) kept.push(idx);
          }
          show = kept.sort((a, b) => a - b);
        }
        const cx = new Map();
        if (show.length) {
          const xs = show.map((i) => targets[i]);
          for (let k = 0; k < show.length; k++) {
            const hw = bws[show[k]] / 2;
            const minC = k === 0 ? xMin + hw : xs[k - 1] + bws[show[k - 1]] / 2 + gap + hw;
            xs[k] = Math.max(xs[k], minC);
          }
          for (let k = show.length - 1; k >= 0; k--) {
            const hw = bws[show[k]] / 2;
            const maxC = k === show.length - 1 ? xMax - hw : xs[k + 1] - bws[show[k + 1]] / 2 - gap - hw;
            xs[k] = Math.min(xs[k], maxC);
          }
          for (let pass = 0; pass < 2; pass++) {
            for (let k = 0; k < show.length; k++) {
              const hw = bws[show[k]] / 2;
              const lo = k === 0 ? xMin + hw : xs[k - 1] + bws[show[k - 1]] / 2 + gap + hw;
              const hi = k === show.length - 1 ? xMax - hw : xs[k + 1] - bws[show[k + 1]] / 2 - gap - hw;
              xs[k] = Math.min(hi, Math.max(lo, targets[show[k]]));
            }
          }
          show.forEach((i, k) => cx.set(i, xs[k]));
        }
        const labelH = 2.65 * L, leaderH = Math.max(44, Math.min(84, n * 16 + 22));
        // V5 W5 proportions: a band, not a slab. The bar is at most 130 px and 0.24 x the free height.
        const barH = Math.min(130, availH * 0.24, availH - labelH - leaderH);
        return { L, cx, bws, targets, fitsAll, showCount: show.length, labelH, leaderH, barH, ok: fitsAll && barH >= L * 1.4 };
      }
      let sol = solveLine(mf);
      for (let L = Math.max(mf, L0); L >= mf; L -= 1) {
        const s = solveLine(L);
        if (s.ok) { sol = s; break; }
      }
      if (!sol.fitsAll) {
        // Horizontal line didn't fit all labels at >= mf: stack the bar vertically with labels to the right.
        const bw = Math.max(80, box.w - 2 * pad), bh = availH;
        let vSol = null;
        for (const vTwo of [false, true]) {
          for (let Lv = Math.max(mf, L0); Lv >= mf; Lv -= 1) {
            const gap = Math.max(30, Math.round(Lv * 0.72));
            const labelW = vTwo
              ? Math.max(...P.map((p, i) => Math.max(tw(p.name, Lv), pw(g.pct[i], Lv))))
              : Math.max(...P.map((p, i) => tw(p.name, Lv) + Lv * 0.55 + pw(g.pct[i], Lv)));
            const barW = Math.min(190, Math.max(0, bw - labelW - gap - 8));
            const step = vTwo ? Lv * 3.25 : Lv * 1.9;
            const barH = Math.min(bh * 0.88, Math.max(bh * 0.66, (n - 1) * step + Lv * (vTwo ? 2.2 : 1.2)));
            if (barW >= 90 && barH <= bh && (n - 1) * step + Lv * (vTwo ? 2.2 : 1.2) <= barH + 1) {
              vSol = { Lv, vTwo, gap, labelW, barW, barH, step };
              break;
            }
          }
          if (vSol) break;
        }
        if (vSol) {
          if (fit) fit(null);   // the vertical stack fills the slot height: full-slot card
          const { Lv, vTwo, gap, labelW, barW, barH, step } = vSol;
          const bx0 = box.x + pad + (bw - barW - gap - labelW) / 2, by0 = box.y + pad + (bh - barH) / 2;
          const lx = bx0 + barW + gap;
          let sy = by0;
          const vSegs = P.map((_, i) => { const h = (barH * g.pct[i]) / 100, r = { y0: sy, h, mid: sy + h / 2 }; sy += h; return r; });
          const loY = by0 + Lv * (vTwo ? 1.05 : 0.6), hiY = by0 + barH - Lv * (vTwo ? 1.05 : 0.6);
          const lys = vSegs.map((s) => s.mid);
          for (let i = 0; i < n; i++) lys[i] = Math.max(lys[i], i ? lys[i - 1] + step : loY);
          if (lys[n - 1] > hiY) {
            lys[n - 1] = hiY;
            for (let i = n - 2; i >= 0; i--) lys[i] = Math.min(lys[i], lys[i + 1] - step);
          }
          P.forEach((p, i) => on('p' + i, (q, lv) => {
            const sg = vSegs[i], h = sg.h * (1 - Math.pow(1 - q, 3)), a = Math.min(1, q * 1.6);
            if (h > 2) seg(S, bx0, sg.y0, barW, h, col[i], lv);
            S.path([[bx0 + barW + 8, sg.mid], [bx0 + barW + 8 + gap * 0.35, sg.mid], [lx - 10, lys[i]]], { sharp: true, c: col[i].c === 'c3' ? 'c3' : 'mute', w: 3, a });
            const pc = col[i].c === 'c3' ? 'c3' : 'ink';
            if (vTwo) {
              S.label(lx, lys[i] - Lv * 0.56, p.name, { size: Lv, anchor: 'start', a });
              S.val('pct:' + p.name, lx, lys[i] + Lv * 0.56, { size: Lv, anchor: 'start', c: pc, a });
            } else {
              const lb = S.label(lx, lys[i], p.name, { size: Lv, anchor: 'start', a });
              S.val('pct:' + p.name, (lb ? lb.x + lb.w : lx + tw(p.name, Lv)) + Lv * 0.55, lys[i], { size: Lv, anchor: 'start', c: pc, a });
            }
          }));
          return;
        }
        S.issue(`whole: ${n} part names do not fit on one baseline`, `at most ${sol.showCount} parts fit at this width, or shorten part names`);
      }
      const L = sol.L, BH = Math.max(L * 1.4, sol.barH), blockH = sol.labelH + sol.leaderH + BH;
      const top = box.y + pad + Math.max(0, (availH - blockH) / 2);
      if (fit) fit({ top, blockH, pad });
      const yName = top + L * 0.52, yPct = yName + L * 1.42, yb = top + sol.labelH + sol.leaderH;
      let sx = xMin;
      const segs = P.map((_, i) => { const w = (W * g.pct[i]) / 100; const r = { x0: sx, w }; sx += w; return r; });
      // Assign non-crossing elbow heights for labels outside their own segment.
      const overOwn = (i) => {
        if (!sol.cx.has(i)) return false;
        const cx = sol.cx.get(i), sg = segs[i];
        return cx >= sg.x0 + 16 && cx <= sg.x0 + sg.w - 16 && sol.bws[i] <= sg.w;
      };
      const shifted = P.map((_, i) => i).filter((i) => sol.cx.has(i) && !overOwn(i) && (Math.abs(sol.cx.get(i) - sol.targets[i]) > 6 || sol.bws[i] > segs[i].w));
      const yBends = new Map();
      const lTop = yPct + L * 0.62, lSpan = Math.max(18, yb - 6 - lTop);
      const rShift = shifted.filter((i) => sol.targets[i] >= sol.cx.get(i)).reverse();
      const lShift = shifted.filter((i) => sol.targets[i] < sol.cx.get(i));
      for (const grp of [rShift, lShift]) {
        grp.forEach((i, idx) => {
          const frac = grp.length > 1 ? 0.25 + (0.55 * idx) / (grp.length - 1) : 0.5;
          yBends.set(i, lTop + lSpan * frac);
        });
      }
      P.forEach((p, i) => on('p' + i, (q, lv) => {
        const sg = segs[i], w = sg.w * (1 - Math.pow(1 - q, 3)), a = Math.min(1, q * 1.6);
        if (w > 2) seg(S, sg.x0, yb, w, BH, col[i], lv);
        if (!sol.cx.has(i)) return;
        const cx = sol.cx.get(i), tx = sol.targets[i];
        const lc = col[i].c === 'c3' ? 'c3' : 'mute';
        if (yBends.has(i)) {
          const yB = yBends.get(i);
          S.path([[cx, lTop], [cx, yB], [tx, yB], [tx, yb - 5]], { sharp: true, c: lc, w: 3, a });
        } else if (overOwn(i) && Math.abs(cx - tx) > 6) {
          S.path([[cx, lTop], [cx, yb - 5]], { sharp: true, c: lc, w: 3, a });
        }
        S.label(cx, yName, p.name, { size: L, a });
        S.val('pct:' + p.name, cx, yPct, { size: L, c: col[i].c === 'c3' ? 'c3' : 'ink', a });
      }));
    },
    grid(S, box, d, g, on, L0, mf, col) {
      const P = d.parts, n = P.length, pad = 16;
      const bx = box.x + pad, by = box.y + pad, bw = Math.max(120, box.w - 2 * pad), bh = Math.max(120, box.h - 2 * pad);
      // Draw the grid as large as the box height allows; prefer one clean line (`name  44%`),
      // else keep each name+percent pair tight (`±0.56 L`) with >= 1 line height between pairs.
      const gTarget = Math.min(bh * 0.88, bw * 0.66);
      const calcGrid = (l, isTwo) => {
        const gp = Math.max(36, Math.round(l * 0.72));
        const cw = isTwo
          ? Math.max(...P.map((p, i) => Math.max(tw(p.name, l), pw(g.pct[i], l)))) + gp
          : Math.max(...P.map((p, i) => tw(p.name, l) + pw(g.pct[i], l))) + l * 0.55 + gp;
        const gs = Math.min(bh * 0.90, bw - cw - 12);
        return { L: l, G: gs, colW: cw, two: isTwo, gap: gp };
      };
      let best = null;
      for (let l = Math.max(mf, L0); l >= Math.max(mf, 44); l -= 1) {
        const s = calcGrid(l, false);
        if (s.G >= gTarget && s.G >= n * l * 1.95) { best = s; break; }
      }
      if (!best) {
        for (let l = Math.max(mf, L0); l >= mf; l -= 1) {
          const s = calcGrid(l, true);
          if (s.G >= gTarget && s.G >= (n - 1) * l * 3.30 + l * 2.2) { best = s; break; }
        }
      }
      if (!best) {
        for (let l = Math.max(mf, L0); l >= mf; l -= 1) {
          const s = calcGrid(l, true);
          if (s.G >= bw * 0.45 && s.G >= (n - 1) * l * 2.75 + l * 2.1) { best = s; break; }
        }
      }
      if (!best) best = calcGrid(mf, true);
      const { L, G, colW, two, gap } = best;
      const cell = G / 10, gx = bx + (bw - G - colW) / 2, gy = by + (bh - G) / 2, lx = gx + G + gap;
      let k = 0;
      const blocks = P.map((p, i) => { const b = { from: k, to: k + g.pct[i] }; k = b.to; return b; });
      const rowY = (j) => gy + cell * (Math.floor(j / 10) + 0.5);
      const ends = blocks.map((b, i) => ({ i, y: b.to > b.from ? (rowY(b.from) + rowY(b.to - 1)) / 2 : rowY(Math.min(99, b.from)) }));
      const step = two ? Math.min(L * 3.30, Math.max(L * 2.4, (G - L * 2.1) / Math.max(1, n - 1))) : L * 1.95;
      const loY = gy + L * (two ? 1.05 : 0.6), hiY = gy + G - L * (two ? 1.05 : 0.6);
      ends.forEach((e, j) => { e.ly = Math.max(e.y, j ? ends[j - 1].ly + step : loY); });
      if (ends[n - 1].ly > hiY) {
        ends[n - 1].ly = hiY;
        for (let j = n - 2; j >= 0; j--) ends[j].ly = Math.min(ends[j].ly, ends[j + 1].ly - step);
      }
      P.forEach((p, i) => on('p' + i, (q) => {
        const b = blocks[i], cnt = b.to - b.from, a = Math.min(1, q * 1.6);
        for (let j = b.from; j < b.to; j++) {
          const r = Math.max(0, Math.min(1, q * cnt - (j - b.from)));
          if (r > 0) dot(S, gx + cell * ((j % 10) + 0.5), rowY(j), cell * 0.35 * (0.5 + 0.5 * r), col[i], Math.min(1, r * 1.6), j + 1);
        }
        const e = ends[i], ex = b.to > b.from ? gx + cell * ((Math.max(...Array.from({ length: cnt }, (_, m) => (b.from + m) % 10)) + 1)) : gx + G;
        // Leader from the part's last dot to its plain label: c3 for the answer part, mute otherwise. No rings.
        S.line(Math.min(ex, gx + G) + 10, e.y, lx - Math.min(14, gap * 0.3), e.ly, { c: col[i].c === 'c3' ? 'c3' : 'mute', w: 3, a });
        const pc = col[i].c === 'c3' ? 'c3' : 'ink';
        if (two) {
          S.label(lx, e.ly - L * 0.56, p.name, { size: L, anchor: 'start', a });
          S.val('pct:' + p.name, lx, e.ly + L * 0.56, { size: L, anchor: 'start', c: pc, a });
        } else {
          const lb = S.label(lx, e.ly, p.name, { size: L, anchor: 'start', a });
          S.val('pct:' + p.name, (lb ? lb.x + lb.w : lx + tw(p.name, L)) + L * 0.55, e.ly, { size: L, anchor: 'start', c: pc, a });
        }
      }));
    },
  };

  Ink.form('whole', {
    ops: ['part-whole', 'compare'], inputs: ['parts'],
    use: '2-6 parts of one whole: how big each share is (whole percents that add to 100)',
    not: 'parts that do not add up to a whole, more than 6 parts, or values over time (use plot line)',
    variants: {
      bar: { use: 'one long stacked bar, each part named above or below its segment' },
      grid: { use: '100 dots coloured by part: shares as counts out of 100' },
    },
    schema: SCHEMA,
    params: {},
    example: { variant: 'bar', data: { parts: [{ name: 'water', value: 62 }, { name: 'protein', value: 16 }, { name: 'fat', value: 16 }, { name: 'minerals', value: 6 }] }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, items = c.items, n = items.length, mf = fig.ctx.minFont;
      const col = paint(c.geom, state.data.parts.length, state.role, state.variant === 'grid' ? 'hatch' : 'tone2');
      // W1 focus: only a live state.focus (timed focus frames) glows; the engine fades the rest to 0.45. Static
      // frames never go live (a docked hero readout must not dim); the answer part stays crisp c3 instead.
      const on = (name, fn) => {
        const i = items.indexOf(name), p = Ink.itemP(state.reveal, i, n);
        if (i < 0 || p <= 0) return;
        const hit = state.focus != null && (state.focus === name || state.focus === i);
        const lv = hit ? (state.liveP != null ? state.liveP : 1) : 0;
        S.g({ live: hit ? lv : undefined }, () => fn(p, lv));
      };
      // V4 lock: the whole stands on Soft Pastel stock (S.plotBox), arriving with the first part.
      // The content sits 18 px inside the ground on every side.
      const ground = Math.min(1, Math.max(0, state.reveal) * n * 2), gb = groundBox(box, fig), inner = insetBox(gb, 18);
      const card = (b) => { if (has(S, 'plotBox') && ground > 0.002 && b.w > 40 && b.h > 40) S.plotBox(b.x, b.y, b.w, b.h, { a: ground }); };
      // V5 W5 proportions: the horizontal bar's card hugs the label header + leaders + bar with 46 px of breathing
      // room above and below, centred in the slot (DRAW.bar calls fit before any ink). Other variants fill the slot.
      let fit = null;
      if (state.variant === 'bar') {
        fit = (q) => {
          if (!q) { card(gb); return; }
          const breath = 46, h = Math.min(gb.h, q.blockH + 2 * (q.pad + 18 + breath));
          const y = Math.max(gb.y, Math.min(gb.y + gb.h - h, q.top - q.pad - 18 - breath));
          card({ x: gb.x, y, w: gb.w, h });
        };
      } else card(gb);
      DRAW[state.variant](S, inner, state.data, c.geom, on, Math.min(84, Math.round(inner.h / 8)), mf, col, fit);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
