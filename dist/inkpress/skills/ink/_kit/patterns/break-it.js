(function (global) {
  'use strict';
  // break-it: one-driver pushed past the value where compute().broken flips. From that frame the form
  // draws in c2 (role 'b') over a c2 hatch (DESIGN.md law 5: hatch = blocked) and the readout takes c2.
  // timed: turn to the last working value, hold on the edge, push to `to`, hold. static: the last working
  // state | the centre link (the two driver values) | the broken state at `to`, at the same scale.
  // A form that never sets `broken` in [from, to] degrades to from | to with no hatch.
  const Ink = global.Ink;

  function besideCtrl(hero, ctrl) {
    if (ctrl.x >= hero.x + hero.w || ctrl.x + ctrl.w <= hero.x) return hero;
    if (ctrl.x + ctrl.w / 2 < hero.x + hero.w / 2) { const x = ctrl.x + ctrl.w + 20; return { ...hero, x, w: hero.x + hero.w - x }; }
    return { ...hero, w: ctrl.x - 20 - hero.x };
  }
  const hatch = (S, b, a) => S.rect(b.x + 10, b.y + 10, b.w - 20, b.h - 20, { c: 'c2', fc: 'c2', fill: 'hatch', w: 0, r: 18, a, id: 'broken-hatch' });

  Ink.pattern('break-it', {
    ops: ['relate', 'transform'],
    use: 'push one number on a dial until the method fails, and mark the frame where it breaks',
    needs: ['driver'], comps: ['timed', 'static'], dur: 9,
    build(fig) {
      const ctx = fig.ctx, M = Ink.tokens.motion[ctx.motion], F = fig.form, D = fig.driver;
      const pd = F.params[D.param], dec = pd.dec != null ? pd.dec : 2, q = Math.pow(10, dec);
      const snap = (v) => Math.round(v * q) / q;
      const memo = new Map();
      const at = (v) => {
        v = snap(v);
        if (!memo.has(v)) { const params = { ...fig.params, [D.param]: v }; memo.set(v, { v, params, c: F.compute(fig.data, params, fig.variant) }); }
        return memo.get(v);
      };
      const bad = (v) => Boolean(at(v).c.broken);
      // The flip: scan [from, to], then bisect down to the param's last decimal.
      let vOk = null, vBad = null;
      for (let k = 0; k <= 120; k++) {
        const v = snap(D.from + (D.to - D.from) * k / 120);
        if (bad(v)) { vBad = v; break; }
        vOk = v;
      }
      if (vOk != null && vBad != null) {
        let lo = vOk, hi = vBad;
        for (let i = 0; i < 40; i++) { const m = snap((lo + hi) / 2); if (m === lo || m === hi) break; if (bad(m)) hi = m; else lo = m; }
        vOk = lo; vBad = hi;
      }
      const breaks = vBad != null;
      const vLeft = breaks && vOk != null ? vOk : D.from;   // the last working state (or `from`)
      const dialV = (v) => (v - pd.min) / ((pd.max - pd.min) || 1);
      const decOf = (v, max) => { for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d; return max; };
      const r = fig.computed.readout, rLabel = fig.computed.readoutLabel;
      const drv = (a, b) => ({ ns: 'drv', nums: { ok: { value: a, dec: decOf(a, dec), unit: pd.unit || '' }, bad: { value: b, dec: decOf(b, dec), unit: pd.unit || '' } } });
      const st = (s, reveal, role) => ({ data: fig.data, params: s.params, variant: fig.variant, computed: s.c, reveal, focus: null, t: 0, live: false, role });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;
      const fs = Math.max(44, ctx.minFont);

      const W = Ink.tokens.stage.w, H = Ink.tokens.stage.h, m = ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
      const pad = 18, mIn = m + pad, xR = W - mIn, yB = H - mIn;

      if (fig.comp === 'static') {
        const sl = Ink.slots('pair', ctx), X = sl.link.x + sl.link.w / 2;
        const sA = at(vLeft), sB = at(D.to), brokenB = Boolean(sB.c.broken);
        const ov = Boolean(F && (F.still === 'overlay' || (F.variants && F.variants[fig.variant] && F.variants[fig.variant].still === 'overlay')));
        if (ov) {
          const fullBox = { x: mIn, y: 136, w: W - 2 * mIn, h: 495 };
          const RY = 810;
          return {
            dur: 1, layout: 'pair', title, heroT: null,
            draw(S) {
              if (brokenB && !((fig.data.thresholds || []).length)) hatch(S, { x: 810, y: 710, w: 340, h: 190 }, 0.45);
              Ink.formIn(S, fig, fullBox, {
                ...st(sB, 1, brokenB ? 'b' : 'a'),
                arrowC: brokenB ? 'c2' : 'c3',
                trail: [{ value: vLeft, dec: sA.c.nums.value ? sA.c.nums.value.dec : decOf(vLeft, dec), params: sA.params, computed: sA.c, a: 0.45, c: 'c4' }],
              });
              if (!r) return;
              if (rLabel) S.math(880, RY, rLabel, { size: 96, anchor: 'end', id: 'ro-label' });
              S.hero(() => S.withNums(sB.c, () => S.val(r, 990, RY + 6, { hero: true, size: 165, c: brokenB ? 'c2' : 'c3' })));
            },
          };
        }
        const A = { x: mIn, y: 136, w: sl.a.w - pad, h: 580 }, B = { x: sl.b.x, y: 136, w: sl.b.w - pad, h: 580 }, RY = 805;
        return {
          dur: 1, layout: 'pair', title, heroT: null,
          draw(S) {
            if (brokenB) hatch(S, B, 0.55);
            Ink.formIn(S, fig, A, st(sA, 1, 'a'));
            Ink.formIn(S, fig, B, st(sB, 1, brokenB ? 'b' : 'a'));
            // The centre link: which number moved, from where it worked to where it broke.
            S.label(X, 300, D.param, { size: fs, c: 'c4' });
            S.withNums(drv(vLeft, D.to), () => {
              S.val('ok', X, 420, { size: 96, c: 'c1' });
              S.arrow(X, 480, X, 610, { c: 'c4', w: 'mark' });
              S.val('bad', X, 680, { size: 96, c: brokenB ? 'c2' : 'c1' });
            });
            if (!r) return;
            if (rLabel) S.math(X, RY, rLabel, { size: 72, id: 'ro-label' });
            S.withNums(sA.c, () => S.val(r, A.x + A.w / 2, RY, { size: 96, c: 'c3' }));
            S.hero(() => S.withNums(sB.c, () => S.val(r, B.x + B.w / 2, RY + 16, { hero: true, size: 150, c: brokenB ? 'c2' : 'c3' })));
          },
        };
      }

      // ---- timed ----
      const sl = Ink.slots(r ? 'hero+read' : 'solo', ctx), hero = besideCtrl(sl.hero, sl.ctrl), ctrl = sl.ctrl;
      const step = ctx.motion === 'step';
      const stops = breaks && vOk != null && vOk !== D.from ? [vOk, D.to] : step ? [snap((D.from + D.to) / 2), D.to] : [D.to];
      const span = (pd.max - pd.min) || 1;
      let tt = 0.2;
      const T = { draw: [tt, tt + 2 * M.move] };
      tt += 2 * M.move;
      T.read = [tt, tt + M.enter]; tt += M.enter + M.hold;
      T.turn0 = tt;
      const keys = [[tt, D.from]], holds = [], stopMarks = [{ t: tt, v: D.from }];
      let prev = D.from;
      stops.forEach((v, i) => {
        const len = step ? M.move : i ? M.move : Math.max(M.move, Math.min(2.4, 3 * Math.abs(v - prev) / span));
        keys.push([tt + len, v, 'io']); holds.push(tt + len); stopMarks.push({ t: tt + len, v }); tt += len + M.hold; keys.push([tt, v]); prev = v;
      });
      const dur = tt + M.end;
      const glow = (S, t, s, e) => Math.max(0, Math.min(S.tw(t, s, s + 0.45), 1 - S.tw(t, e - 0.3, e)));
      const dc = { x: Math.max(mIn + 115, Math.min(xR - 115, ctrl.x + ctrl.w / 2)), y: Math.min(yB - 115, ctrl.y + ctrl.h / 2) };

      function readout(S, s, a, live, broken) {
        if (!r || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.hero(() => {
          if (rLabel) S.math(cx, box.y + box.h * 0.27, rLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.53, scale: S.mix(0.82, 1, a), a, live: live > 0.01 ? live : undefined }, () => {
            S.withNums(s.c, () => S.val(r, 0, 0, { hero: true, size: 210, c: broken ? 'c2' : 'c3' }));
          });
        });
      }

      return {
        dur, layout: r ? 'hero+read' : 'solo', title, heroT: null,
        draw(S, t) {
          const s = at(S.key(t, keys)), broken = Boolean(s.c.broken);
          if (broken) hatch(S, { x: Math.max(mIn, hero.x), y: Math.max(mIn, hero.y), w: Math.min(hero.w, xR - hero.x), h: Math.min(hero.h, yB - hero.y) }, 0.55);
          const extra = F && F.still === 'overlay' ? { stops: stopMarks.filter((sm) => sm.v !== s.v && t >= sm.t).map((sm) => sm.v) } : {};
          Ink.formIn(S, fig, hero, { ...st(s, S.tw(t, T.draw[0], T.draw[1], 'lin'), broken ? 'b' : null), ...extra });
          const dLive = glow(S, t, T.read[1], T.turn0);
          S.g({ live: dLive > 0.01 ? dLive : undefined }, () => S.part('dial', dc.x, dc.y, 230, { v: dialV(s.v), c: 'c4', draw: S.tw(t, 0.2, 1.2) }));
          // The readout lights on the edge (last working value) and again once broken.
          const live = Math.max(...holds.map((h) => glow(S, t, h, h + M.hold)));
          readout(S, s, S.tw(t, T.read[0], T.read[1], 'back'), live, broken);
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
