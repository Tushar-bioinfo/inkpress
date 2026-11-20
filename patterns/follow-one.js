(function (global) {
  'use strict';
  // follow-one: the focus walks computed.steps (or, when a form gives none, its items); one c3 token
  // travels from stop to stop; the readout shows the focused step's number when it has one.
  // static: the finished state with big numerals 1-2-3 at the stops (no joining line: it cut across cycles and trees).
  const Ink = global.Ink;
  // Where item i sits: the form's own mark (state.mark) when it gives one, else beside the box of what
  // the item draws while focused, via shared Ink.partBoxes(fig, box).
  // An item that draws only thin lines (an axis, a guide) is not a stop.
  function spots(fig, box) {
    const ordered = Ink.ordered(fig);
    const stageH = (Ink.tokens && Ink.tokens.stage && Ink.tokens.stage.h) || 1080;
    return Ink.partBoxes(fig, box).map((p) => {
      if (p.mark) return { x: p.mark.x, y: p.mark.y, form: true };
      const lb = p.liveBox;
      if (lb && lb.w > 24 && lb.h > 24) {
        if (ordered && p.box) {
          return { x: p.box.x + p.box.w / 2, y: Math.min(stageH - 80, p.box.y + p.box.h + 28), form: false };
        }
        const right = lb.x + lb.w + 70 < Ink.tokens.stage.w - 180;
        return { x: right ? lb.x + lb.w + 70 : lb.x - 70, y: lb.y + lb.h / 2, form: false };
      }
      return null;
    });
  }

  Ink.pattern('follow-one', {
    ops: ['sequence', 'transform', 'lookup'],
    use: 'walk the figure one stop at a time while a token travels; the readout follows the stop',
    needs: ['items'], comps: ['timed', 'static'], dur: 10,
    build(fig) {
      const ctx = fig.ctx, c = fig.computed, M = Ink.tokens.motion[ctx.motion];
      const items = c.items || [];
      const useSteps = Boolean(c.steps && c.steps.length);
      let walk = useSteps
        ? c.steps.map((s) => ({ item: typeof s.focus === 'number' ? s.focus : items.indexOf(s.focus), focus: s.focus, num: s.num != null && c.nums[s.num] ? s.num : null }))
        : items.map((id, i) => ({ item: i, focus: i, num: null }));
      const hasNum = Boolean(c.readout) || walk.some((w) => w.num);
      const layout = hasNum ? 'hero+read' : (fig.form && fig.form.stage === 'wide' ? 'wide' : 'solo'), sl = Ink.slots(layout, ctx);
      const sp = spots(fig, sl.hero, c, items.length), ordered = Ink.ordered(fig);
      walk.forEach((w) => { w.spot = w.item >= 0 ? sp[w.item] : null; });
      if (!useSteps && walk.some((w) => w.spot)) walk = walk.filter((w) => w.spot);   // items: only the ones that can be pointed at
      const n = walk.length;
      // The number the readout shows at stop k: the step's own, else the form's readout, else the last one shown.
      const numAt = [];
      walk.forEach((w, k) => { numAt.push(w.num || (k ? numAt[k - 1] : null) || c.readout || null); });
      const finalNum = c.readout || numAt[n - 1] || null;
      const st = (reveal, focus, liveP, mark) => ({ data: fig.data, params: fig.params, variant: fig.variant, computed: c, reveal, focus, liveP, t: 0, live: focus != null, role: null, mark });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;

      function readout(S, id, a, pop) {
        if (!id || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.hero(() => {
          if (c.readoutLabel && id === c.readout) S.math(cx, box.y + box.h * 0.27, c.readoutLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.53, scale: S.mix(0.82, 1, a) * pop, a }, () => S.withNums(c, () => S.val(id, 0, 0, { hero: true, size: 210, c: 'c3' })));
        });
      }
      const token = (S, x, y, a) => S.dim(false, () => S.circle(x, y, 22, { c: 'ink', fc: 'c3', fill: 'solid', w: 3, a, id: 'token' }));

      if (fig.comp === 'static') {
        const pts = walk.map((w) => w.spot).filter(Boolean);
        return {
          dur: 1, layout, title, heroT: null,
          draw(S) {
            Ink.formIn(S, fig, sl.hero, st(1, null, 1, null));
            // A stop the form placed itself sits on the thing's outline: a small badge. A stop beside the thing's box: a big numeral.
            if (!Ink.ordered(fig)) {
              walk.forEach((w, k) => {
                if (!w.spot) return;
                if (w.spot.form) Ink.badge(S, k + 1, w.spot.x, w.spot.y, Math.max(40, ctx.minFont));
                else S.label(w.spot.x, w.spot.y, String(k + 1), { font: 'num', size: 104, c: 'c3', preserveCase: true });
              });
            }
            readout(S, finalNum, 1, 1);
          },
        };
      }

      // ---- timed ----
      const tDraw = [0.2, 0.2 + 2 * M.move], tW = tDraw[1] + M.enter + 0.2, stepT = M.move + M.hold;
      const tk = (k) => tW + k * stepT;                 // stop k: the token travels over [tk, tk + move], then holds
      const dur = tk(n) + M.enter + M.end;              // after the last stop the form's own readout lands
      return {
        dur, layout, title, heroT: null,
        draw(S, t) {
          const k = t < tW ? -1 : Math.min(n - 1, Math.floor((t - tW) / stepT));
          const walking = t >= tW && t < tk(n);
          const liveP = walking ? Math.min(S.tw(t, tk(k), tk(k) + M.move), 1 - S.tw(t, tk(k + 1) - 0.25, tk(k + 1))) : 0;
          Ink.formIn(S, fig, sl.hero, st(S.tw(t, tDraw[0], tDraw[1], 'lin'), liveP > 0.01 ? walk[k].focus : null, liveP, null));
          if (k >= 0) {
            // The token: fades in at the first stop, then travels; it waits where a stop has no place. A figure whose
            // arrows already show the order gets none: the focused part's highlight is the stop.
            const at = (j) => { for (let i = j; i >= 0; i--) if (walk[i].spot) return walk[i].spot; return null; };
            const p = S.tw(t, tk(k), tk(k) + M.move), a = ordered ? null : at(k), b = k ? at(k - 1) : null;
            if (a) token(S, b ? S.mix(b.x, a.x, p) : a.x, b ? S.mix(b.y, a.y, p) : a.y, b ? 1 : S.enter(t, tk(0), M.move));
          }
          const done = t >= tk(n);                      // walk over: show the result (e.g. the yield), not the last stop's value
          const id = done ? finalNum : k < 0 ? (numAt[0] || finalNum) : numAt[k];
          const changed = done ? finalNum !== numAt[n - 1] : k > 0 && numAt[k] !== numAt[k - 1];
          const t0 = done ? tk(n) : tk(k);
          const pop = changed ? 1 + 0.06 * Math.sin(Math.PI * S.tw(t, t0, t0 + 0.35)) : 1;
          readout(S, id, S.tw(t, tDraw[1], tDraw[1] + M.enter, 'back'), pop);
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
