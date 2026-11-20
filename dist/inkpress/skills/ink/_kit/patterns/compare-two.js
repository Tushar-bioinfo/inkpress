(function (global) {
  'use strict';
  // compare-two: state A (role a, c1) and state B (role b, c2) of one form at the same scale.
  // The centre link holds both readouts (B over A) and their ratio as the hero number.
  // timed: A alone -> its readout lands -> B slides in -> its readout lands -> the link draws.
  const Ink = global.Ink;

  Ink.pattern('compare-two', {
    ops: ['compare'], use: 'one form in two states side by side; the centre says how many times more',
    needs: ['b'], comps: ['timed', 'static'], dur: 10,
    // The link number, computed from the two readout values (resolve stores it as computedLink).
    nums({ computed, computedB }) {
      const r = computed.readout;
      if (!r || !computedB.nums[r] || !computed.nums[r].value) return {};
      const v = computedB.nums[r].value / computed.nums[r].value;
      return { ratio: { value: v, dec: v < 1 ? 2 : v < 10 ? 1 : 0, unit: '×', shown: true } };
    },
    build(fig) {
      const ctx = fig.ctx, M = Ink.tokens.motion[ctx.motion], sl = Ink.slots('pair', ctx);
      const cA = fig.computed, cB = fig.computedB, cL = fig.computedLink, r = cA.readout;
      const X = sl.link.x + sl.link.w / 2, NS = Math.max(84, ctx.minFont);
      const Y = { label: 290, b: 420, bar: 492, a: 566, ratio: 770 };
      const state = (role, c, d, reveal) => ({ data: d.data, params: d.params, variant: fig.variant, computed: c, reveal, focus: null, t: 0, live: false, role });
      const A = { data: fig.data, params: fig.params }, B = fig.b;
      const dxA0 = 960 - (sl.a.x + sl.a.w / 2);   // A starts centred, alone
      const aloneRead = [960 + sl.a.w / 2 + 170, 540];

      // Timeline from the motion tokens (calm or step).
      let tt = 0.2;
      const T = {};
      const seg = (name, len, gap) => { T[name] = [tt, tt + len]; tt += len + gap; };
      seg('aDraw', 2 * M.move, 0.1); seg('aRead', M.enter, M.hold); seg('slide', M.move, M.hold * 0.5);
      seg('bRead', M.enter, M.hold); seg('link', M.move, 0); seg('ratio', M.enter, M.hold);
      const dur = tt + M.end;

      function link(S, p) {
        if (!r) return;
        if (p.label > 0.01 && cA.readoutLabel) S.math(X, Y.label, cA.readoutLabel, { size: 96, a: p.label, id: 'link-label' });
        if (p.b > 0.01) S.withNums(cB, () => S.val(r, X, Y.b, { size: NS, c: 'c2', a: p.b, live: p.liveB }));
        if (p.bar > 0.01) S.line(X - 120, Y.bar, X + 120, Y.bar, { w: 'mark', draw: p.bar });
        if (p.a > 0.01) S.withNums(cA, () => S.val(r, p.ax, p.ay, { size: NS, c: 'c1', a: p.a, live: p.liveA }));
        if (p.ratio > 0.01 && cL.nums.ratio) {
          S.g({ x: X, y: Y.ratio, scale: S.mix(0.82, 1, p.ratio), a: Math.min(1, p.ratio) }, () => {
            S.withNums(cL, () => S.val('ratio', 0, 0, { hero: true, size: 180, c: 'c3', live: p.liveR }));
          });
        }
      }

      return {
        dur, layout: 'pair',
        title: fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null,
        draw(S, t) {
          if (fig.comp === 'static') {
            const ov = Boolean(fig.form && (fig.form.still === 'overlay' || (fig.form.variants && fig.form.variants[fig.variant] && fig.form.variants[fig.variant].still === 'overlay')));
            if (ov && (!fig.form.canOverlay || fig.form.canOverlay(fig))) {
              const W = Ink.tokens.stage.w, m = ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
              const mIn = m + 18, fullBox = { x: mIn, y: 136, w: W - 2 * mIn, h: 495 };
              const aLabel = fig.spec.aLabel || 'A', bLabel = fig.spec.bLabel || 'B';
              const aVal = r && cA.nums[r] ? cA.nums[r].value : fig.params.value;
              const aDec = r && cA.nums[r] ? cA.nums[r].dec : 1;
              Ink.formIn(S, fig, fullBox, {
                ...state('b', cB, B, 1),
                arrowC: 'c3',
                arrowLabel: bLabel,
                trail: [{ value: aVal, dec: aDec, params: A.params, computed: cA, a: 0.45, c: 'c1', label: aLabel }],
              });
              if (!r) return;
              const yMid = 795, fx = 790;
              if (cA.readoutLabel) S.math(560, yMid, cA.readoutLabel, { size: 96, a: 1, id: 'link-label' });
              S.withNums(cB, () => S.val(r, fx, yMid - 78, { size: 76, c: 'c2' }));
              S.line(fx - 120, yMid, fx + 120, yMid, { w: 'mark' });
              S.withNums(cA, () => S.val(r, fx, yMid + 78, { size: 76, c: 'c1' }));
              if (cL.nums.ratio) {
                S.hero(() => S.withNums(cL, () => S.val('ratio', 1160, yMid + 4, { hero: true, size: 165, c: 'c3' })));
              }
              return;
            }
            Ink.formIn(S, fig, sl.a, state('a', cA, A, 1));
            Ink.formIn(S, fig, sl.b, state('b', cB, B, 1));
            link(S, { label: 1, b: 1, bar: 1, a: 1, ax: X, ay: Y.a, ratio: 1 });
            return;
          }
          const slide = S.tw(t, T.slide[0], T.slide[1]);
          // A focus mark that draws on through a hold and lifts before the next move.
          const glow = (s, e) => Math.max(0, Math.min(S.tw(t, s, s + 0.45), 1 - S.tw(t, e - 0.3, e)));
          S.g({ x: S.mix(dxA0, 0, slide) }, () => Ink.formIn(S, fig, sl.a, state('a', cA, A, S.tw(t, T.aDraw[0], T.aDraw[1], 'lin'))));
          if (t >= T.slide[0]) {
            S.g({ x: S.mix(36, 0, slide), a: S.enter(t, T.slide[0], M.move) }, () => Ink.formIn(S, fig, sl.b, state('b', cB, B, 1)));
          }
          link(S, {
            label: S.enter(t, T.link[0], M.move), bar: S.tw(t, T.link[0], T.link[1]),
            b: S.enter(t, T.bRead[0], M.enter), liveB: glow(T.bRead[1], T.link[0]),
            a: S.enter(t, T.aRead[0], M.enter), liveA: glow(T.aRead[1], T.slide[0]),
            ax: S.mix(aloneRead[0], X, slide), ay: S.mix(aloneRead[1], Y.a, slide),
            ratio: S.tw(t, T.ratio[0], T.ratio[1], 'back'), liveR: glow(T.ratio[1], T.ratio[1] + M.hold),
          });
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
