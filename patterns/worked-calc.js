(function (global) {
  'use strict';
  // worked-calc: for each step of computed.steps the part it uses goes live in the form, then the
  // step's result travels to a column in the read slot and lands; at the end the form's readout lands
  // as the hero number. A form with no steps is walked by its items (nothing lands until the readout).
  // static: the finished calculation: every step result in its column, the readout as the hero.
  const Ink = global.Ink;

  Ink.pattern('worked-calc', {
    ops: ['calc', 'sequence'],
    use: 'work a number out step by step on the figure; each partial result lands, then the answer',
    needs: ['items'], comps: ['timed', 'static'], dur: 12,
    build(fig) {
      const ctx = fig.ctx, c = fig.computed, M = Ink.tokens.motion[ctx.motion];
      const items = c.items || [];
      const walk = c.steps && c.steps.length
        ? c.steps.map((s) => ({ item: typeof s.focus === 'number' ? s.focus : items.indexOf(s.focus), focus: s.focus, num: s.num != null && c.nums[s.num] ? s.num : null }))
        : items.map((id, i) => ({ item: i, focus: i, num: null }));
      const n = walk.length, R = c.readout || null;
      // The column: one row per step result, the final readout excluded (it lands as the hero).
      let row = 0;
      walk.forEach((w) => { w.row = w.num && w.num !== R ? row++ : -1; });
      const layout = R ? 'hero+read' : 'solo', sl = Ink.slots(layout, ctx);
      const rd = sl.read || sl.hero, cx = rd.x + rd.w / 2, RS = Math.max(64, ctx.minFont);
      const yLabel = rd.y + rd.h * 0.27, yHero = rd.y + rd.h * 0.53;
      const hc = { x: sl.hero.x + sl.hero.w / 2, y: sl.hero.y + sl.hero.h / 2 };
      const st = (reveal, focus, liveP, mark) => ({ data: fig.data, params: fig.params, variant: fig.variant, computed: c, reveal, focus, liveP, t: 0, live: focus != null, role: null, mark });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;

      function hero(S, a, live) {
        if (!R || a <= 0.01) return;
        S.hero(() => {
          if (c.readoutLabel) S.math(cx, yLabel, c.readoutLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: yHero, scale: S.mix(0.82, 1, a), a, live: live > 0.01 ? live : undefined }, () => S.withNums(c, () => S.val(R, 0, 0, { hero: true, size: 210, c: 'c3' })));
        });
      }

      if (fig.comp === 'static') {
        return {
          dur: 1, layout, title, heroT: null,
          draw(S) {
            Ink.formIn(S, fig, sl.hero, st(1, null, 1, null));
            hero(S, 1, 0);
          },
        };
      }

      // ---- timed ----
      // Step k: focus [tk, tk+move], its result (if it has a row) flies into the readout and vanishes on landing, then a hold.
      const tDraw = [0.2, 0.2 + 2 * M.move], starts = [tDraw[1] + 0.3];
      walk.forEach((w, k) => starts.push(starts[k] + M.move + (w.row >= 0 ? M.enter : 0) + M.hold));
      const tW = starts[0], tk = (k) => starts[Math.min(k, n)];
      const tF = tk(n), dur = tF + (R ? M.enter + M.hold : 0) + M.end;
      return {
        dur, layout, title, heroT: null,
        draw(S, t) {
          let k = -1;
          while (k < n - 1 && t >= tk(k + 1)) k++;
          const walking = k >= 0 && t < tF;
          const liveP = walking ? Math.min(S.tw(t, tk(k), tk(k) + M.move), 1 - S.tw(t, tk(k + 1) - 0.25, tk(k + 1))) : 0;
          const marks = {};
          Ink.formIn(S, fig, sl.hero, st(S.tw(t, tDraw[0], tDraw[1], 'lin'), liveP > 0.01 ? walk[k].focus : null, liveP, (i, x, y) => { marks[i] = { x, y }; }));
          let flyK = -1, flyP = 1;
          walk.forEach((w, j) => {
            if (w.row < 0 || t < tk(j) + M.move) return;
            const p = S.tw(t, tk(j) + M.move, tk(j) + M.move + M.enter, 'io');
            if (p < 1) { flyK = j; flyP = p; }
          });
          if (flyK >= 0 && flyP > 0 && flyP < 1) {
            const w = walk[flyK], from = marks[w.item] || hc;
            const a = Math.min(1, flyP * 3) * (1 - S.tw(flyP, 0.72, 1));
            if (a > 0.01) S.withNums(c, () => S.val(w.num, S.mix(from.x, cx, flyP), S.mix(from.y, yHero, flyP), { size: RS, c: 'c1', a }));
          }
          hero(S, S.tw(t, tF, tF + M.enter, 'back'), Math.max(0, Math.min(S.tw(t, tF + M.enter, tF + M.enter + 0.45), 1 - S.tw(t, tF + M.enter + M.hold - 0.3, tF + M.enter + M.hold))));
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
