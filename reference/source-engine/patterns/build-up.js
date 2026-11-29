(function (global) {
  'use strict';
  // build-up: the form draws on item by item (computed.items), then the readout lands.
  // static: the finished state, the order marked 1-2-3 where the form marks it, the readout docked.
  // Focus is the frame's neon glow + 0.45 dim of the rest (W3-C pick A): no ring or circling marks.
  const Ink = global.Ink;

  const badge = Ink.badge;

  const ss = (u) => {
    const c = Math.max(0, Math.min(1, u));
    return c * c * c * (c * (c * 6 - 15) + 10);
  };
  const blendRamp = (u, b0, b1 = b0) => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    const m = 1 / (1 - 0.5 * (b0 + b1));
    if (b0 > 0 && u < b0) return (m * u * u) / (2 * b0);
    if (b1 > 0 && u > 1 - b1) return 1 - (m * (1 - u) * (1 - u)) / (2 * b1);
    return m * (u - 0.5 * b0);
  };
  function smoothPulse(t, s0, e0, maxAmp = 1) {
    const L = e0 - s0;
    if (!(L > 0) || t <= s0 || t >= e0) return 0;
    if (L < 2.8) {
      const MAX_SLOPE = 1.39;
      if (L >= 1.54) {
        const dIn = Math.min(1.05, L >= 1.70 ? L * 0.5 : 0.80);
        const dOut = Math.min(1.05, Math.min(L - dIn - 0.01, L * 0.5));
        const sumIn = Math.max(0.04, Math.min(0.90, 2 * (1 - 1 / (MAX_SLOPE * dIn))));
        const b0In = Math.min(0.45, Math.max(sumIn * 0.5, sumIn - 0.03));
        const b1In = Math.max(0.02, sumIn - b0In);
        const bOut = Math.max(0.02, Math.min(0.45, 1 - 1 / (MAX_SLOPE * dOut)));
        const amp = Math.min(maxAmp, MAX_SLOPE * dIn * (1 - 0.5 * (b0In + b1In)), MAX_SLOPE * dOut * (1 - bOut));
        return amp * Math.min(blendRamp((t - s0) / dIn, b0In, b1In), 1 - blendRamp((t - (e0 - dOut)) / dOut, bOut, bOut));
      }
      const d = L * 0.5;
      const b = 0.08;
      const amp = Math.min(maxAmp, MAX_SLOPE * d * (1 - b));
      return amp * Math.min(blendRamp((t - s0) / d, b, b), 1 - blendRamp((t - (e0 - d)) / d, b, b));
    }
    const dIn = Math.min(1.8, L * 0.5);
    const dOut = L >= 3.2 ? Math.min(2.4, L - dIn) : Math.min(1.4, L * 0.5);
    return maxAmp * Math.min(ss((t - s0) / dIn), 1 - ss((t - (e0 - dOut)) / dOut));
  }

  Ink.pattern('build-up', {
    ops: ['sequence', 'part-whole', 'relate', 'distribute', 'compare'],
    use: 'draw the figure on in its reading order, then land the one number it adds up to',
    needs: ['items'], comps: ['timed', 'static'], dur: 10,
    build(fig) {
      const ctx = fig.ctx, c = fig.computed, M = Ink.tokens.motion[ctx.motion];
      const hasRead = Boolean(c.readout);
      const layout = hasRead ? 'hero+read' : (fig.form && fig.form.stage === 'wide' ? 'wide' : 'solo');
      const sl = Ink.slots(layout, ctx);
      const n = c.items.length, t0 = 0.3, step = M.move + M.hold;
      const tk = (k) => t0 + k * step;            // item k draws on over [tk, tk + move], then holds
      const tRead = tk(n);
      const dur = tRead + (hasRead ? M.enter + M.hold : 0) + M.end;
      const keys = [[t0, 0]];
      for (let k = 0; k < n; k++) keys.push([tk(k) + M.move, (k + 1) / n, 'io'], [tk(k + 1), (k + 1) / n]);
      const fs = Math.max(40, ctx.minFont);
      const state = (reveal, focus, liveP, t, mark) => ({
        data: fig.data, params: fig.params, variant: fig.variant, computed: c,
        reveal, focus, liveP, t, live: focus != null, role: null, mark,
      });

      // The readout: its KaTeX label and the hero number, centred in the read slot.
      function readout(S, a) {
        if (!hasRead || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.hero(() => {
          if (c.readoutLabel) S.math(cx, box.y + box.h * 0.27, c.readoutLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.53, scale: S.mix(0.82, 1, a), a }, () => {
            S.withNums(c, () => S.val(c.readout, 0, 0, { hero: true, size: 210, c: 'c3' }));
          });
        });
      }

      return {
        dur, layout,
        title: fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null,
        draw(S, t) {
          if (fig.comp === 'static') {
            const marks = [];
            const top = fig.spec.title ? Math.max(sl.hero.y, 192) : sl.hero.y;
            const hBox = top === sl.hero.y ? sl.hero : { x: sl.hero.x, y: top, w: sl.hero.w, h: sl.hero.y + sl.hero.h - top };
            Ink.formIn(S, fig, hBox, state(1, null, 1, 0, (i, x, y) => marks.push({ i, x, y })));
            // the badge disc is a small registered shape: inside a reg group it never trips small-shape-offset
            if (marks.length >= 2) marks.sort((p, q) => p.i - q.i).forEach((m, k) => S.g({ reg: true }, () => badge(S, k + 1, m.x, m.y, fs)));
            readout(S, 1);
            return;
          }
          const reveal = S.key(t, keys);
          const k = Math.floor((t - t0) / step);
          const focus = t >= t0 && k < n ? k : null;
          // The live mark draws on smoothly while the item settles and lifts before the next one.
          const liveP = focus == null ? 0 : smoothPulse(t, tk(k), tk(k + 1));
          Ink.formIn(S, fig, sl.hero, state(reveal, liveP > 0.002 ? focus : null, liveP, t, null));
          readout(S, S.tw(t, tRead, tRead + M.enter, 'back'));
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
