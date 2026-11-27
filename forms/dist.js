(function (global) { // dist: a population on a felt number line: stacked dots, shaded bars, or the normal curve.
  'use strict';
  const Ink = global.Ink;
  const VALS = { type: 'array', of: { type: 'number' }, min: 2, max: 60 };
  const GROUPS = { type: 'object', req: { values: VALS }, opt: { b: VALS } };
  const SCHEMA = { dots: GROUPS, hist: GROUPS, curve: { type: 'object', opt: {} } };
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  function ticks(lo, hi) {   // 2-3 round ticks inside [lo, hi] (as forms/plot.js)
    if (hi - lo < 1e-9) return { vals: [lo], dec: decOf([lo]) };
    for (let e = Math.floor(Math.log10(hi - lo)) - 1; ; e++) {
      for (const m of [1, 2, 5]) {
        const s = m * Math.pow(10, e), a = Math.ceil(lo / s - 1e-9), b = Math.floor(hi / s + 1e-9);
        if (b - a + 1 <= 3) {
          const vals = [];
          for (let k = a; k <= b; k++) vals.push(+(k * s).toFixed(10));
          return { vals, dec: Math.max(0, -Math.floor(Math.log10(s) + 1e-9)) };
        }
      }
    }
  }
  // erfc by Abramowitz & Stegun 7.1.26 (absolute error < 1.5e-7).
  function erfc(x) {
    const z = Math.abs(x), t = 1 / (1 + 0.3275911 * z);
    const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
    return x >= 0 ? y : 2 - y;
  }
  const stats = (a) => {
    const n = a.length, m = a.reduce((s, v) => s + v, 0) / n;
    return { n, mean: m, sd: Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1)) };   // sample sd (n - 1)
  };

  function compute(data, params, variant) {
    const nums = {}, geom = {};
    const out = (items, readout, readoutLabel) => ({ nums, readout, readoutLabel, steps: [], broken: false, items, geom });
    if (variant === 'curve') {
      const { mean: mu, sd, cut } = params;
      nums.tail = { value: 0.5 * erfc((cut - mu) / (sd * Math.SQRT2)), dec: 4, shown: true };
      nums.mu = { value: mu, dec: decOf([mu]), shown: true };
      nums.cut = { value: cut, dec: decOf([cut]), shown: false };
      Object.assign(geom, { mu, sd, cut, lo: Math.min(mu - 3.6 * sd, cut - 0.4 * sd), hi: Math.max(mu + 3.6 * sd, cut + 0.4 * sd) });
      return out(['line', 'curve', 'cut', 'tail'], 'tail', 'P');
    }
    const groups = [data.values, ...(data.b ? [data.b] : [])], all = groups.flat(), dec = Math.min(2, decOf(all) + 1);
    const S = groups.map(stats);
    nums.mean = { value: S[0].mean, dec, shown: true };   // one group: the pattern draws it (readout), the form does not
    nums.sd = { value: S[0].sd, dec, shown: false };
    nums.n = { value: S[0].n, dec: 0, shown: false };
    if (S[1]) {
      nums.meanB = { value: S[1].mean, dec, shown: true };
      nums.sdB = { value: S[1].sd, dec, shown: false };
      nums.diff = { value: S[1].mean - S[0].mean, dec, shown: true };
    }
    const dlo = Math.min(...all), dhi = Math.max(...all), t = ticks(dlo, dhi);
    geom.xt = t.vals.map((v, i) => { nums['xt' + i] = { value: v, dec: t.dec, shown: false }; return { id: 'xt' + i, v }; });
    const span = Math.max(dhi, ...t.vals) - Math.min(dlo, ...t.vals) || 1;
    Object.assign(geom, { dlo, dhi, lo: Math.min(dlo, ...t.vals) - 0.04 * span, hi: Math.max(dhi, ...t.vals) + 0.04 * span, means: S.map((s) => s.mean) });
    if (variant === 'dots') {
      geom.dots = groups.flatMap((vs, g) => vs.map((v) => ({ g, v }))).sort((p, q) => p.v - q.v || p.g - q.g).map((d, i) => ({ id: 'd' + i, ...d }));
    } else {
      const bins = params.bins;
      if (!Number.isInteger(bins)) throw new Error(`params.bins: expected a whole number, got ${bins}`);
      const w = (dhi - dlo) / bins || 1, counts = groups.map((vs) => {
        const c = new Array(bins).fill(0);
        vs.forEach((v) => { c[Math.min(bins - 1, Math.floor((v - dlo) / w))]++; });
        return c;
      });
      geom.bars = [];
      for (let k = 0; k < bins; k++) counts.forEach((c, g) => { if (c[k]) geom.bars.push({ id: 'ab'[g] + k, g, k, count: c[k], x0: dlo + k * w, x1: dlo + (k + 1) * w }); });
      geom.tops = counts.map((c) => Math.max(...c));
      geom.top = Math.max(...geom.tops);
    }
    geom.groups = groups.length;
    return out((geom.dots || geom.bars).map((d) => d.id), S[1] ? 'diff' : 'mean', S[1] ? '\\bar{x}_2-\\bar{x}_1' : '\\bar{x}');
  }

  // One lane per group, sharing one x scale; round ticks under the last lane.
  function lanes(box, g, L) {
    const two = g.groups === 2, gap = two ? L * 1.7 : 0, x0 = box.x + L * 1.2, x1 = box.x + box.w - L * 1.2;
    const h = (box.h - L * 2.2 - 16 - gap) / (two ? 2 : 1);
    const px = (v) => x0 + ((v - g.lo) / (g.hi - g.lo || 1)) * (x1 - x0);
    return { x0, x1, px, h, gap, ax: [0, 1].slice(0, g.groups).map((k) => box.y + 16 + h + k * (h + gap)) };
  }
  function axis(S, g, Ln, L, p, bm) {
    const tkHalf = Math.round(bm.lerp(7, 10));
    Ln.ax.forEach((y) => S.line(Ln.x0, y, Ln.x1, y, { w: bm.w('mark'), draw: p }));
    const yb = Ln.ax[Ln.ax.length - 1];
    for (const t of g.xt) {
      S.line(Ln.px(t.v), yb - tkHalf, Ln.px(t.v), yb + tkHalf, { w: bm.w('guide'), a: p });
      S.val(t.id, Ln.px(t.v), yb + L * 1.25, { size: L, c: 'mute', a: p });
    }
  }
  // The balance point of each group: a fulcrum under its line, a dashed riser just past its pile (rise[k] px).
  function means(S, g, Ln, L, cols, pm, rise, bm) {
    if (pm <= 0) return;
    const two = g.groups === 2, y2 = Ln.ax[0] + Ln.gap * 0.62;
    const riser = Math.round(bm.lerp(18, 30)), fw = Math.round(bm.lerp(12, 19)), fh = Math.round(bm.lerp(20, 30));
    g.means.forEach((m, k) => {
      const x = Ln.px(m), y = Ln.ax[k], top = y - rise[k] - riser;
      S.line(x, y, x, k && two ? y2 : top, { c: cols[k], w: bm.w('guide'), dash: true, draw: pm });
      S.poly([[x, y + 3], [x - fw, y + 3 + fh], [x + fw, y + 3 + fh]], { sharp: true, c: 'ink', fc: cols[k], fill: 'crayon', w: 3, a: pm });
      if (two) {
        const right = m >= g.means[1 - k];
        S.val(k ? 'meanB' : 'mean', x + (right ? Math.round(bm.lerp(10, 16)) : -Math.round(bm.lerp(10, 16))), top + L * 0.1, { size: L, c: cols[k], anchor: right ? 'start' : 'end', a: pm });
      }
    });
    if (two && Math.abs(Ln.px(g.means[1]) - Ln.px(g.means[0])) > 40) S.arrow(Ln.px(g.means[0]), y2, Ln.px(g.means[1]), y2, { c: 'c3', w: bm.w('mark'), draw: pm });   // A travels to B
  }

  const DRAW = {
    dots(S, box, g, L, cols, P, live, _on, _fig, _st, bm) {
      const Ln = lanes(box, g, L), n = g.dots.length, span = Ln.px(g.dhi) - Ln.px(g.dlo);
      // Stack into the column count that gives the largest dots that fit the lane both ways.
      const stackFor = (nc) => { const step = (g.dhi - g.dlo) / (nc - 1) || 1, h = [{}, {}];
        const at = g.dots.map((d) => { const col = Math.round((d.v - g.dlo) / step); return { x: g.dlo + col * step, stack: (h[d.g][col] = (h[d.g][col] || 0) + 1) }; });
        const tops = [0, 1].slice(0, g.groups).map((k) => Math.max(0, ...at.filter((_, i) => g.dots[i].g === k).map((a) => a.stack)));
        return { at, tops, r: Math.min(span ? (span / (nc - 1)) * 0.5 : 60, 60, (Ln.h - L * 1.9) / (2 * Math.max(...tops))) }; };
      let best = stackFor(6);
      for (let nc = 7; nc <= 30; nc++) { const s2 = stackFor(nc); if (s2.r > best.r * 1.03) best = s2; }
      const r = Math.max(5, best.r * 0.97);
      axis(S, g, Ln, L, Math.min(1, P(0) * 3), bm);
      g.dots.forEach((d, i) => {
        const q = P(i);
        if (q <= 0) return;
        const x = Ln.px(best.at[i].x), y = Ln.ax[d.g] - r - 5 - (best.at[i].stack - 1) * 2 * r * 0.98;
        S.g({ live: live(i) }, () => {
          const rr = r * (0.5 + 0.5 * q), aa = Math.min(1, q * 1.6);
          if (typeof S.pip === 'function') S.pip(x, y, rr, { c: cols[d.g], a: aa, seed: 20 + i });
          else S.circle(x, y, rr, { c: 'ink', fc: cols[d.g], fill: 'crayon', w: 3, a: aa });
        });
      });
      means(S, g, Ln, L, cols, P(n - 1), best.tops.map((t) => t * 2 * r * 0.98 + 5), bm);
    },
    hist(S, box, g, L, cols, P, live, _on, _fig, _st, bm) {
      // V5 W5 proportions: the tallest bin is at most 0.46 x the axis span (no tower in a tall slot).
      const Ln = lanes(box, g, L), n = g.bars.length, hMax = Math.min(Ln.h - L * 1.8, 0.46 * (Ln.x1 - Ln.x0)), hPad = Math.round(bm.lerp(2.5, 5));
      axis(S, g, Ln, L, Math.min(1, P(0) * 3), bm);
      g.bars.forEach((b, i) => {
        const q = P(i);
        if (q <= 0) return;
        const x0 = Ln.px(b.x0) + hPad, w = Ln.px(b.x1) - Ln.px(b.x0) - 2 * hPad, h = hMax * (b.count / g.top) * (1 - Math.pow(1 - q, 3));
        if (h > 3) S.g({ live: live(i) }, () => S.rect(x0, Ln.ax[b.g] - h, w, h, { c: 'ink', fc: cols[b.g], fill: 'crayon', w: bm.w('mark'), r: 5 }));
      });
      means(S, g, Ln, L, cols, P(n - 1), g.tops.map((t) => hMax * (t / g.top)), bm);
    },
    curve(S, box, g, L, cols, P, live, on, fig, state, bm) {
      const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const mixRgb = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));
      const apcaAbs = (txt, bg) => {
        const lum = (rgb) => 0.2126729 * Math.pow(rgb[0] / 255, 2.4) + 0.7151522 * Math.pow(rgb[1] / 255, 2.4) + 0.0721750 * Math.pow(rgb[2] / 255, 2.4);
        const cl = (y) => (y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414));
        const yt = cl(lum(txt)), yb = cl(lum(bg));
        const s = yb > yt ? (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14 : (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
        return Math.max(0, (Math.abs(s) - 0.027) * 100);
      };
      const palObj = fig && Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes[fig.ctx.pal];
      const refPal = Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes.rose;
      const trailAlpha = (tok, baseA) => {
        if (!palObj || !palObj.dark || !refPal || !palObj[tok] || !refPal[tok]) return baseA;
        const rBg = hexRgb(refPal.paper), target = apcaAbs(mixRgb(hexRgb(refPal[tok]), rBg, baseA), rBg);
        const nFg = hexRgb(palObj[tok]), nBg = hexRgb(palObj.paper);
        let lo = baseA, hi = 0.90;
        for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (apcaAbs(mixRgb(nFg, nBg, m), nBg) < target) lo = m; else hi = m; }
        return +((lo + hi) / 2).toFixed(2);
      };

      const trail = Array.isArray(state && state.trail) ? state.trail : [];
      const trStates = trail.map((tr, ti) => {
        const gm = tr.computed && tr.computed.geom;
        const pr = tr.params || (fig && fig.params) || {};
        const mu = gm ? gm.mu : (pr.mean != null ? pr.mean : 0);
        const sd = gm ? gm.sd : (pr.sd != null ? pr.sd : 1);
        const cut = gm ? gm.cut : (pr.cut != null ? pr.cut : g.cut);
        const lo = gm ? gm.lo : Math.min(mu - 3.6 * sd, cut - 0.4 * sd);
        const hi = gm ? gm.hi : Math.max(mu + 3.6 * sd, cut + 0.4 * sd);
        const c = tr.label ? (tr.c || 'c1') : cols[0];
        const a = trailAlpha(c, tr.a != null ? tr.a : 0.45);
        return { id: 'tr' + ti, mu, sd, cut, lo, hi, c, a, cutA: trailAlpha('c4', tr.a != null ? tr.a : 0.45), label: tr.label || null, computed: tr.computed || null };
      });
      const lo = Math.min(g.lo, ...trStates.map((s) => s.lo)), hi = Math.max(g.hi, ...trStates.map((s) => s.hi));
      const maxPeak = Math.max(1 / g.sd, ...trStates.map((s) => 1 / s.sd));

      const x0 = box.x + L * 0.8, x1 = box.x + box.w - L * 0.8;
      // V5 W5 proportions: the bell is at most 0.46 x the axis span tall; height it does not use is split above and
      // below, so the cut label, bell and axis row stay centred in the slot.
      const free0 = box.h - L * 3.7 - 30, free = Math.max(0, free0 - Math.min(free0, 0.46 * (x1 - x0))) / 2;
      const ay = box.y + box.h - L * 2 - free, top = box.y + L * 1.7 + free;
      const px = (v) => x0 + ((v - lo) / (hi - lo || 1)) * (x1 - x0);
      const pyOf = (mu, sd) => (v) => ay - ((1 / sd) / maxPeak) * Math.exp(-0.5 * ((v - mu) / sd) ** 2) * (ay - top - 30);
      const ptsOf = (a, b, k, mu, sd) => {
        const py = pyOf(mu, sd);
        return Array.from({ length: k + 1 }, (_, i) => { const v = a + ((b - a) * i) / k; return [px(v), py(v)]; });
      };

      on('tail', 3, (p) => {
        const c = Math.max(g.cut, lo);
        if (c < hi) S.poly([...ptsOf(c, hi, 60, g.mu, g.sd), [px(hi), ay], [px(c), ay]], { c: 'c3', fc: 'c3', fill: 'crayon', w: bm.w('guide'), a: p });
        trStates.forEach((tr) => {
          if (Math.abs(tr.mu - g.mu) <= 1e-6 && Math.abs(tr.sd - g.sd) <= 1e-6) return;
          S.path(ptsOf(lo, hi, 120, tr.mu, tr.sd), { c: tr.c, w: bm.w('mark'), a: tr.a * p });
        });
      });
      on('curve', 1, (p) => {
        S.poly([...ptsOf(lo, hi, 120, g.mu, g.sd), [px(hi), ay], [px(lo), ay]], { c: cols[0], fc: cols[0], fill: 'crayon', wash: true, edge: false, w: 0, off: false, a: 0.7 * p });
        S.path(ptsOf(lo, hi, 120, g.mu, g.sd), { c: cols[0], w: bm.w('hero'), draw: p });
      });
      on('line', 0, (p) => {
        S.line(x0, ay, x1, ay, { w: bm.w('mark'), draw: p });
        const muEntries = [];
        const addMu = (val, id, isHero, col, a, label, computed) => {
          if (muEntries.some((m) => Math.abs(m.val - val) <= 1e-6)) return;
          muEntries.push({ val, id, isHero, col, a, label, computed });
        };
        addMu(g.mu, 'mu', true, state && state.arrowLabel ? cols[0] : 'mute', p, state && state.arrowLabel ? state.arrowLabel : null, null);
        trStates.forEach((tr) => addMu(tr.mu, tr.id + '_mu', false, tr.label ? tr.c : 'mute', (tr.label ? tr.a : trailAlpha('mute', 0.65)) * p, tr.label, tr.computed));
        muEntries.sort((a, b) => a.val - b.val);
        muEntries.forEach((m) => {
          const mx = px(m.val);
          const sd = !m.isHero ? { spotDimmed: true } : null;
          S.line(mx, ay - 10, mx, ay + 10, { c: m.isHero && !m.label ? undefined : m.col, w: 'guide', a: m.a });
          if (m.label) {
            const dec = decOf([m.val]);
            const lw = 0.69 * L * m.label.length, vw = 0.56 * L * m.val.toFixed(dec).length, gap = L * 0.35;
            const xStart = mx - (lw + gap + vw) / 2;
            const lb = S.label(xStart, ay + L * 1.2, m.label, { size: L, anchor: 'start', c: m.col, a: m.a, ...sd });
            const vx = (lb ? lb.x + lb.w : xStart + lw) + gap + vw / 2;
            if (m.isHero) S.val('mu', vx, ay + L * 1.2, { size: L, c: m.col, a: m.a });
            else if (m.computed && m.computed.nums && m.computed.nums.mu) S.withNums(m.computed, () => S.val('mu', vx, ay + L * 1.2, { size: L, c: m.col, a: m.a, ...sd }));
            else S.withNums({ ns: m.id, nums: { v: { value: m.val, dec } } }, () => S.val('v', vx, ay + L * 1.2, { size: L, c: m.col, a: m.a, ...sd }));
          } else if (m.isHero) {
            S.val('mu', mx, ay + L * 1.2, { size: L, c: 'mute', a: m.a });
          } else {
            S.withNums({ ns: m.id, nums: { v: { value: m.val, dec: decOf([m.val]) } } }, () => S.val('v', mx, ay + L * 1.2, { size: L, c: 'mute', a: m.a, ...sd }));
          }
        });
      });
      on('cut', 2, (p) => {
        const cutEntries = [];
        const addCut = (val, id, isHero, a, computed) => {
          const hit = cutEntries.find((c) => Math.abs(c.val - val) <= 1e-6);
          if (hit) { if (!hit.computed && computed) hit.computed = computed; return; }
          cutEntries.push({ val, id, isHero, a, computed });
        };
        addCut(g.cut, 'cut', true, p, null);
        trStates.forEach((tr) => addCut(tr.cut, tr.id + '_cut', false, tr.cutA * p, tr.label ? tr.computed : null));
        cutEntries.forEach((c) => {
          const cx = px(c.val);
          const sd = !c.isHero ? { spotDimmed: true } : null;
          S.line(cx, ay, cx, top, { c: 'c4', w: c.isHero ? 'mark' : 'guide', dash: !c.isHero, a: c.a });
          if (c.isHero && c.computed && c.computed.nums && c.computed.nums.cut) {
            S.withNums(c.computed, () => S.val('cut', cx, top - L * 0.96, { size: L, c: 'c4', a: c.a }));
          } else if (c.isHero) {
            S.val('cut', cx, top - L * 0.96, { size: L, c: 'c4', a: c.a });
          } else if (c.computed && c.computed.nums && c.computed.nums.cut) {
            S.withNums(c.computed, () => S.val('cut', cx, top - L * 0.96, { size: L, c: 'c4', a: c.a, ...sd }));
          } else {
            S.withNums({ ns: c.id, nums: { v: { value: c.val, dec: decOf([c.val]) } } }, () => S.val('v', cx, top - L * 0.96, { size: L, c: 'c4', a: c.a, ...sd }));
          }
        });
      });
    },
  };

  Ink.form('dist', {
    ops: ['distribute', 'compare'], inputs: ['groups', 'points'],
    use: 'how values spread on a number line, where they balance, or how much of a bell lies past a cut',
    not: 'two measures per thing (use plot scatter) or more than two groups',
    variants: {
      dots: { use: 'up to 60 values (and an optional second group b) as stacked dots; the mean is the balance point' },
      hist: { use: 'the same values binned into shaded bars (param bins 4-12)' },
      curve: { still: 'overlay', use: 'the normal curve (params mean, sd): how much lies right of cut' },
    },
    canOverlay(fig) {
      if (fig.variant !== 'curve') return false;
      if (!fig.b) return true;
      const a = fig.params || {}, b = fig.b.params || {};
      const muA = a.mean != null ? a.mean : 0, sdA = a.sd != null ? a.sd : 1;
      const muB = b.mean != null ? b.mean : muA, sdB = b.sd != null ? b.sd : sdA;
      return Math.max(sdA, sdB) / Math.min(sdA, sdB) <= 5 && Math.abs(muB - muA) <= 10 * Math.max(sdA, sdB);
    },
    schema: (variant) => SCHEMA[variant],
    params: {
      bins: { min: 4, max: 12, default: 8, dec: 0 },
      mean: { min: -1000, max: 1000, default: 0, dec: 2, try: [-1, 1.5] },   // try: the sweep `ink init` starts from
      sd: { min: 0.2, max: 1000, default: 1, dec: 2, try: [0.6, 2] },
      cut: { min: -1000, max: 1000, default: 1, dec: 2, try: [0, 2.5] },
    },
    example: { variant: 'dots', data: { values: [3.1, 4.2, 4.4, 5.0, 5.1, 5.3, 5.9, 6.0, 6.2, 6.8, 7.4], b: [5.2, 6.1, 6.6, 7.0, 7.1, 7.5, 7.9, 8.3, 8.4, 9.6] }, params: {} },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, items = c.items, n = items.length;
      const compScale = (state && state.compScale) || (fig && fig.spec && fig.spec.fit && fig.spec.fit.scale);
      const bm = Ink.boxMetrics ? Ink.boxMetrics(box, fig.ctx, { scale: compScale }) : {
        sc: 1, L: Math.max(44, fig.ctx.minFont, Math.min(64, box.h * 0.066)),
        lerp: (_a, b) => b, w: (k) => k,
      };
      const L = bm.sc >= 0.9 && compScale == null ? Math.max(bm.L, Math.min(64, box.h * 0.066)) : bm.L;   // the floor is a floor: grow with the box
      const main = state.role === 'b' ? 'c2' : 'c1', cols = [main, main === 'c1' ? 'c2' : 'c1'];
      const P = (i) => Ink.itemP(state.reveal, i, n);
      const live = (i) => (state.focus != null && (state.focus === items[i] || state.focus === i) ? (state.liveP != null ? state.liveP : 1) : undefined);
      const on = (name, i, fn) => { const p = P(i); if (p > 0) S.g({ live: live(i) }, () => fn(p)); };
      DRAW[state.variant](S, box, c.geom, L, cols, P, live, on, fig, state, bm);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
