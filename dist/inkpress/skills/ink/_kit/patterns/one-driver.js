(function (global) {
  'use strict';
  // one-driver: a dial (c4, in the ctrl slot) turns driver.param from `from` to `to`; the form is
  // recomputed and redrawn at the dial's value in the same frame, and the readout follows.
  // timed: draw on at `from` -> readout lands -> hold -> one continuous turn (step: from, middle, to
  // snapped) -> hold -> final hold. static: three states (from, middle, to) at the same scale across
  // the stage, each with its readout; the dial drawn once with an arrow for the direction of turn.
  const Ink = global.Ink;

  // The hero box with the ctrl slot cut away on the side where it sits: the dial never covers the form.
  function besideCtrl(hero, ctrl) {
    if (ctrl.x >= hero.x + hero.w || ctrl.x + ctrl.w <= hero.x) return hero;
    if (ctrl.x + ctrl.w / 2 < hero.x + hero.w / 2) { const x = ctrl.x + ctrl.w + 20; return { ...hero, x, w: hero.x + hero.w - x }; }
    return { ...hero, w: ctrl.x - 20 - hero.x };
  }

  Ink.pattern('one-driver', {
    ops: ['relate', 'transform', 'compare'],
    use: 'turn one number on a dial and watch the figure and its readout answer in the same frame',
    needs: ['driver'], comps: ['timed', 'static'], dur: 8,
    build(fig) {
      const ctx = fig.ctx, M = Ink.tokens.motion[ctx.motion], F = fig.form, D = fig.driver;
      const pd = F.params[D.param], dec = pd.dec != null ? pd.dec : 2, q = Math.pow(10, dec);
      const snap = (v) => Math.round(v * q) / q;
      const memo = new Map();
      // The form's numbers at driver value v (the value snapped to the param's decimals, so the
      // picture and every number show the same value).
      const at = (v) => {
        v = snap(v);
        if (!memo.has(v)) { const params = { ...fig.params, [D.param]: v }; memo.set(v, { v, params, c: F.compute(fig.data, params, fig.variant) }); }
        return memo.get(v);
      };
      const mid = snap((D.from + D.to) / 2);
      const dialV = (v) => (v - pd.min) / ((pd.max - pd.min) || 1);
      const decOf = (v, max) => { for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d; return max; };
      const r = fig.computed.readout, rLabel = fig.computed.readoutLabel;
      const showsDriver = Boolean(fig.computed.nums[D.param]);   // the form already prints the driver
      const drv = (v) => ({ ns: 'drv', nums: { [D.param]: { value: v, dec: decOf(v, dec), unit: pd.unit || '' } } });
      const st = (s, reveal) => ({ data: fig.data, params: s.params, variant: fig.variant, computed: s.c, reveal, focus: null, t: 0, live: false, role: null });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;
      const fs = Math.max(44, ctx.minFont);

      const overlay = Boolean(F && (F.still === 'overlay' || (F.variants && F.variants[fig.variant] && F.variants[fig.variant].still === 'overlay')));
      const W = Ink.tokens.stage.w, H = Ink.tokens.stage.h, m = ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
      const pad = 18, mIn = m + pad, xR = W - mIn, yB = H - mIn;

      if (fig.comp === 'static') {
        const gap = 36, bw = (W - 2 * mIn - 2 * gap) / 3, ctrl = Ink.slots('solo', ctx).ctrl;
        const boxes = [0, 1, 2].map((i) => ({ x: mIn + i * (bw + gap), y: 136, w: bw, h: 514 }));
        const RY = 726, DS = 160;
        const dialX = ctrl.x > W / 2 ? Math.min(ctrl.x + ctrl.w, xR) - DS / 2 - 4 : Math.max(ctrl.x, mIn) + DS / 2 + 4;
        const dial = { x: dialX, y: Math.min(ctrl.y + ctrl.h, yB) - DS / 2 - 6 };
        const vs = [D.from, mid, D.to];
        return {
          dur: 1, layout: 'solo', title, heroT: null,
          draw(S) {
            // The direction of turn: the dial at `to`, an arrow in c4 under the strip, a tick per state.
            const cx = boxes.map((b) => b.x + b.w / 2), AY = dial.y;
            const x0 = dial.x < W / 2 ? dial.x + DS / 2 + 24 : cx[0], x1 = dial.x < W / 2 ? Math.min(xR - 8, cx[2] + 60) : dial.x - DS / 2 - 24;
            S.part('dial', dial.x, dial.y, DS, { v: dialV(D.to), c: 'c4' });
            S.arrow(x0, AY, x1, AY, { c: 'c4', w: 'mark' });
            cx.forEach((x, i) => {
              S.line(x, AY - 16, x, AY + 16, { c: 'c4', w: 'mark' });
              if (!showsDriver) S.withNums(drv(vs[i]), () => S.val(D.param, x, AY + 46, { size: fs, c: 'c4' }));
            });
            if (r && rLabel) S.math(mIn, RY, rLabel, { size: 72, anchor: 'start', id: 'od-label' });
            if (overlay) {
              const sFrom = at(D.from), sMid = at(mid), sEnd = at(D.to);
              const decFor = (s) => (s.c.nums[D.param] ? s.c.nums[D.param].dec : (s.c.nums.value ? s.c.nums.value.dec : decOf(s.v, dec)));
              Ink.formIn(S, fig, { x: mIn, y: 136, w: W - 2 * mIn, h: 514 }, {
                ...st(sEnd, 1),
                arrowC: 'c3',
                driverParam: D.param,
                trail: [
                  { value: D.from, dec: decFor(sFrom), params: sFrom.params, computed: sFrom.c, a: 0.45, c: 'c4' },
                  { value: mid, dec: decFor(sMid), params: sMid.params, computed: sMid.c, a: 0.45, c: 'c4' },
                ],
              });
              if (r) {
                vs.forEach((v, i) => {
                  const s = at(v);
                  if (i < 2) S.withNums(s.c, () => S.val(r, cx[i], RY, { size: 84, c: 'c3' }));
                  else S.hero(() => S.withNums(s.c, () => S.val(r, cx[i], RY + 16, { hero: true, size: 150, c: 'c3' })));
                });
              }
              return;
            }
            // `to` is drawn last: its numbers are the spec's (params[driver.param] = driver.to).
            vs.forEach((v, i) => {
              const s = at(v);
              Ink.formIn(S, fig, boxes[i], st(s, 1));
              if (!r) return;
              if (i < 2) S.withNums(s.c, () => S.val(r, cx[i], RY, { size: 84, c: 'c3' }));
              else S.hero(() => S.withNums(s.c, () => S.val(r, cx[i], RY + 16, { hero: true, size: 150, c: 'c3' })));
            });
          },
        };
      }

      // ---- timed ----
      const sl = Ink.slots(r ? 'hero+read' : 'solo', ctx), ctrl = sl.ctrl;
      const stops = ctx.motion === 'step' ? [mid, D.to] : [D.to];
      const span = (pd.max - pd.min) || 1;
      let tt = 0.2;
      const T = { draw: [tt, tt + 2 * M.move] };
      tt += 2 * M.move;
      T.read = [tt, tt + M.enter]; tt += M.enter + M.hold;
      T.turn0 = tt;
      const keys = [[tt, D.from]], stopMarks = [{ t: tt, v: D.from }];
      let prev = D.from;
      for (const v of stops) {
        const len = ctx.motion === 'step' ? M.move : Math.max(M.move, Math.min(2.4, 3 * Math.abs(v - prev) / span));
        keys.push([tt + len, v, 'io']); stopMarks.push({ t: tt + len, v }); tt += len + M.hold; keys.push([tt, v]); prev = v;
      }
      T.last = tt - M.hold;                     // the end of the last turn
      const dur = tt + M.end;
      // A focus mark that draws on through a hold and lifts before the next move.
      const glow = (S, t, s, e) => Math.max(0, Math.min(S.tw(t, s, s + 0.45), 1 - S.tw(t, e - 0.3, e)));
      const dialOnLeft = ctrl.x + ctrl.w / 2 < sl.hero.x + sl.hero.w / 2;
      const dc = {
        x: dialOnLeft ? Math.max(mIn + 115, Math.min(xR - 115, ctrl.x + 115)) : Math.min(xR - 115, Math.max(mIn + 115, ctrl.x + ctrl.w - 115)),
        y: Math.min(yB - (showsDriver ? 115 : 152 + fs * 0.5), ctrl.y + ctrl.h / 2 - (showsDriver ? 0 : 26)),
      };
      const hero = besideCtrl(sl.hero, { x: dc.x - 115, y: ctrl.y, w: 230, h: ctrl.h });

      function readout(S, s, a, live) {
        if (!r || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.hero(() => {
          if (rLabel) S.math(cx, box.y + box.h * 0.27, rLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.53, scale: S.mix(0.82, 1, a), a, live: live > 0.01 ? live : undefined }, () => {
            S.withNums(s.c, () => S.val(r, 0, 0, { hero: true, size: 210, c: 'c3' }));
          });
        });
      }

      return {
        dur, layout: r ? 'hero+read' : 'solo', title, heroT: null,
        draw(S, t) {
          const s = at(S.key(t, keys));
          const extra = overlay ? { stops: stopMarks.filter((sm) => sm.v !== s.v && t >= sm.t).map((sm) => sm.v) } : {};
          Ink.formIn(S, fig, hero, { ...st(s, S.tw(t, T.draw[0], T.draw[1], 'lin')), ...extra });
          const dLive = glow(S, t, T.read[1], T.turn0);
          S.g({ live: dLive > 0.01 ? dLive : undefined }, () => S.part('dial', dc.x, dc.y, 230, { v: dialV(s.v), c: 'c4', draw: S.tw(t, 0.2, 1.2) }));
          if (!showsDriver) S.withNums(drv(s.v), () => S.val(D.param, dc.x, dc.y + 150, { size: fs, c: 'c4', a: S.enter(t, 1.0) }));
          readout(S, s, S.tw(t, T.read[0], T.read[1], 'back'), glow(S, t, T.last, T.last + M.hold));
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
