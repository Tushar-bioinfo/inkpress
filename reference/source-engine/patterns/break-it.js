(function (global) {
  'use strict';
  // break-it: one-driver pushed past the value where compute().broken flips. From that frame the form
  // draws in c2 (role 'b') on a plate whose rim lights c2, and the readout takes c2 (W3-C body C). No knob:
  // a short driver track sits under the hero number (control B); the part of the track past the flip turns
  // to a c2 hatch once broken (DESIGN.md law 5: hatch = blocked). Hatch never sits behind text.
  // timed: turn to the last working value, hold on the edge, push to `to`, hold. static: the last working
  // state | the centre link (the two driver values over a hatched track) | the broken state at `to`.
  // A form that never sets `broken` in [from, to] degrades to from | to with no hatch.
  const Ink = global.Ink;

  const ss = (u) => {
    const c = Math.max(0, Math.min(1, u));
    return c * c * c * (c * (c * 6 - 15) + 10);
  };
  function smoothPulse(t, s0, e0, maxAmp = 1) {
    const L = e0 - s0;
    if (!(L > 0) || t <= s0 || t >= e0) return 0;
    const dIn = Math.min(1.8, L * 0.5);
    const dOut = L >= 3.2 ? Math.min(2.4, L - dIn) : Math.min(1.4, L * 0.5);
    const amp = Math.min(maxAmp, (1.35 * Math.min(dIn, dOut)) / 1.875);
    return amp * Math.min(ss((t - s0) / dIn), 1 - ss((t - (e0 - dOut)) / dOut));
  }
  function smoothStepIn(t, tStart, maxAmp = 1) {
    if (t <= tStart) return 0;
    const d = Math.max(1.4, (1.875 * maxAmp) / 1.35);
    return maxAmp * ss((t - tStart) / d);
  }

  const inset = (b, d) => ({ x: b.x + d, y: b.y + d, w: b.w - 2 * d, h: b.h - 2 * d });
  // The form's stock: a plate whose rim lights c2 once broken (mock S without plotBox: no plate).
  function plate(S, b, brokenLive, seed) {
    if (typeof S.plotBox !== 'function') return;
    const lv = typeof brokenLive === 'number' ? brokenLive : (brokenLive ? 1 : 0);
    S.plotBox(b.x, b.y, b.w, b.h, { seed, live: lv > 0.002 ? lv : undefined, focusTok: 'c2' });
  }
  // The driver track: [from .. flip] plain, [flip .. to] c2 + hatch once broken; a bead at u; no text on it.
  function track(S, o) {
    const { x0, x1, y, u, flip, broken, live } = o, w = x1 - x0, th = o.th || 26;
    S.g({ reg: true }, () => {
      if (flip != null) {
        const segs = [{ frac: flip, c: 'mute', a: 0.4 }, { frac: 1 - flip, c: broken ? 'c2' : 'mute', a: broken ? 0.9 : 0.25 }];
        if (typeof S.bar === 'function') S.bar(x0, y - th / 2, w, th, segs, { ticks: false });
        else S.line(x0, y, x1, y, { c: 'mute', w: 'mark' });
        if (broken) S.rect(x0 + w * flip, y - th / 2 + 3, w * (1 - flip), th - 6, { c: 'c2', fc: 'c2', fill: 'hatch', w: 0, r: 4, id: 'broken-hatch' });
        S.line(x0 + w * flip, y - th / 2 - 14, x0 + w * flip, y + th / 2 + 14, { c: 'c2', w: 'mark' });
      } else if (typeof S.bar === 'function') {
        S.bar(x0, y - th / 2, w, th, [{ frac: u, c: 'c4' }, { frac: 1 - u, c: 'mute', a: 0.3 }], { ticks: false });
      } else S.line(x0, y, x1, y, { c: 'c4', w: 'mark' });
      if (o.bead !== false && typeof S.pip === 'function') {
        S.g(live > 0.002 ? { live, _focusGroup: 'id:bk-bead' } : {}, () => S.pip(x0 + w * u, y, 22, { c: broken ? 'c2' : 'c4', seed: 71, id: 'bk-bead' }));
      }
    });
  }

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
      const fr = (v) => Math.max(0, Math.min(1, (v - D.from) / ((D.to - D.from) || 1)));
      const flipU = breaks ? fr(vBad) : null;   // where the track turns broken
      const decOf = (v, max) => { for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d; return max; };
      const r = fig.computed.readout, rLabel = fig.computed.readoutLabel;
      const drv = (a, b) => ({ ns: 'drv', nums: { ok: { value: a, dec: decOf(a, dec), unit: pd.unit || '' }, bad: { value: b, dec: decOf(b, dec), unit: pd.unit || '' } } });
      const st = (s, reveal, role) => ({ data: fig.data, params: s.params, variant: fig.variant, computed: s.c, reveal, focus: null, t: 0, live: false, role });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;
      const fs = Math.max(44, ctx.minFont);

      const W = Ink.tokens.stage.w, m = ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
      const pad = 18, mIn = m + pad;
      const isOverlay = Boolean(F && (F.still === 'overlay' || (F.variants && F.variants[fig.variant] && F.variants[fig.variant].still === 'overlay')));

      if (fig.comp === 'static') {
        const sl = Ink.slots('pair', ctx), X = sl.link.x + sl.link.w / 2;
        const sA = at(vLeft), sB = at(D.to), brokenB = Boolean(sB.c.broken);
        if (isOverlay) {
          const fullBox = { x: mIn, y: 180, w: W - 2 * mIn, h: 470 };   // clear of the title band
          const RY = 810;
          return {
            dur: 1, layout: 'pair', title, heroT: null,
            draw(S) {
              S.g({ reg: true }, () => Ink.formIn(S, fig, fullBox, {
                ...st(sB, 1, brokenB ? 'b' : 'a'),
                arrowC: brokenB ? 'c2' : 'c3',
                trail: [{ value: vLeft, dec: sA.c.nums.value ? sA.c.nums.value.dec : decOf(vLeft, dec), params: sA.params, computed: sA.c, a: 0.45, c: 'c4' }],
              }));
              if (!r) return;
              // the label sits left of the hero number's estimated width (165 px digits are ~0.55 em wide)
              const nB = sB.c.nums[r], hw = nB ? Number(nB.value).toFixed(nB.dec != null ? nB.dec : 2).length * 0.55 * 165 / 2 : 120;
              if (rLabel) S.math(990 - hw - 40, RY, rLabel, { size: 96, anchor: 'end', id: 'ro-label' });
              S.hero(() => S.withNums(sB.c, () => S.val(r, 990, RY + 6, { hero: true, size: 165, c: brokenB ? 'c2' : 'c3' })));
              // a form that draws no thresholds of its own: a short track under the readout shows where it broke
              if (brokenB && !((fig.data.thresholds || []).length)) track(S, { x0: 830, x1: 1150, y: 925, u: 1, flip: flipU, broken: true, th: 22, bead: false });
            },
          };
        }
        const A = { x: mIn, y: 136, w: sl.a.w - pad, h: 580 }, B = { x: sl.b.x, y: 136, w: sl.b.w - pad, h: 580 }, RY = 805;
        const fA = inset(A, 26), fB = inset(B, 26);
        return {
          dur: 1, layout: 'pair', title, heroT: null,
          draw(S) {
            plate(S, A, false, 55);
            plate(S, B, brokenB, 56);
            // the form's small marks (scale pips, its hatched zone) are registered shapes: draw it in a reg group
            S.g({ reg: true }, () => {
              Ink.formIn(S, fig, fA, st(sA, 1, 'a'));
              Ink.formIn(S, fig, fB, { ...st(sB, 1, brokenB ? 'b' : 'a'), hatched: brokenB });
            });
            // The centre link: which number moved, from where it worked to where it broke.
            S.label(X, 300, D.param, { size: fs, c: 'c4' });
            S.withNums(drv(vLeft, D.to), () => {
              S.val('ok', X, 420, { size: 96, c: 'c1' });
              S.arrow(X, 480, X, 610, { c: 'c4', w: 'mark' });
              S.val('bad', X, 680, { size: 96, c: brokenB ? 'c2' : 'c1' });
            });
            // the driver's track from `from` to `to`: plain up to the flip, hatched c2 past it (no text on it)
            if (brokenB) track(S, { x0: X - 150, x1: X + 150, y: 742, u: 1, flip: flipU, broken: true, th: 22, bead: false });
            if (!r) return;
            if (rLabel) S.math(X, RY, rLabel, { size: 72, id: 'ro-label' });
            S.withNums(sA.c, () => S.val(r, A.x + A.w / 2, RY, { size: 96, c: 'c3' }));
            S.hero(() => S.withNums(sB.c, () => S.val(r, B.x + B.w / 2, RY + 16, { hero: true, size: 150, c: brokenB ? 'c2' : 'c3' })));
          },
        };
      }

      // ---- timed ----
      const sl = Ink.slots(r ? 'hero+read' : 'solo', ctx);
      const hero = r ? sl.hero : { ...sl.hero, h: sl.hero.h - 170 };   // no readout: the track goes under the figure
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
      const keyValAt = (t) => {
        if (t <= keys[0][0]) return keys[0][1];
        for (let i = 1; i < keys.length; i++) {
          const [tA, vA] = keys[i - 1], [tB, vB, ease] = keys[i];
          if (t <= tB) {
            const u = tB > tA ? Math.max(0, Math.min(1, (t - tA) / (tB - tA))) : 1;
            const p = ease === 'lin' ? u : (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
            return vA + (vB - vA) * p;
          }
        }
        return keys[keys.length - 1][1];
      };
      let tBroken = null;
      if (breaks) {
        if (bad(D.from)) {
          tBroken = T.draw[0];
        } else {
          for (let i = 1; i < keys.length && tBroken == null; i++) {
            const [tA, vA] = keys[i - 1], [tB, vB] = keys[i];
            if (vA === vB || !(tB > tA)) continue;
            const N = 64;
            let prevT = tA;
            for (let j = 1; j <= N; j++) {
              const curT = tA + ((tB - tA) * j) / N;
              if (bad(keyValAt(curT))) {
                let lo = prevT, hi = curT;
                for (let b = 0; b < 32; b++) {
                  const midT = (lo + hi) * 0.5;
                  if (bad(keyValAt(midT))) hi = midT;
                  else lo = midT;
                }
                tBroken = hi;
                break;
              }
              prevT = curT;
            }
          }
        }
      }
      const dur = tt + M.end;
      const glow = (_S, t, s, e) => smoothPulse(t, s, e);
      const SYM = { angle: '\\theta', cut: 'c', sd: '\\sigma', lambda: '\\lambda', value: (fig.data && fig.data.sym) || 'v' };
      const symTex = SYM[D.param] || `\\mathrm{${D.param}}`;

      function readout(S, s, a, live, broken) {
        if (!r || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.hero(() => {
          if (rLabel) S.math(cx, box.y + box.h * 0.2, rLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.44, scale: S.mix(0.82, 1, a), a, ...(live > 0.002 ? { live, _focusGroup: 'id:bk-readout' } : {}) }, () => {
            S.withNums(s.c, () => S.val(r, 0, 0, { hero: true, size: 200, c: broken ? 'c2' : 'c3' }));
          });
        });
      }

      return {
        dur, layout: r ? 'hero+read' : 'solo', title, heroT: null,
        draw(S, t) {
          const s = at(S.key(t, keys)), broken = Boolean(s.c.broken);
          const extra = isOverlay ? { stops: stopMarks.filter((sm) => sm.v !== s.v && t >= sm.t).map((sm) => sm.v) } : {};
          const brokenLive = tBroken != null ? smoothStepIn(t, tBroken, 1) : 0;
          S.g({ a: S.enter(t, T.draw[0], M.move) }, () => plate(S, inset(hero, 6), brokenLive, 57));
          S.g({ reg: true }, () => Ink.formIn(S, fig, inset(hero, 40), { ...st(s, S.tw(t, T.draw[0], T.draw[1], 'lin'), broken ? 'b' : null), hatched: broken, ...extra }));
          // The readout lights on the edge (last working value) and again once broken.
          const live = Math.max(0, ...holds.map((h) => glow(S, t, h, h + M.hold)));
          const ra = S.tw(t, T.read[0], T.read[1], 'back');
          S.dim(false, () => readout(S, s, ra, live, broken));   // the lit rim must not dim the answer
          // The driver's track (control B): under the hero number, or under the figure when there is no readout.
          const turning = smoothPulse(t, T.turn0, holds[holds.length - 1] + 0.3, 0.55);
          const box = r ? sl.read : null;
          const tx0 = box ? box.x + 130 : hero.x + 60, tx1 = box ? box.x + box.w - 60 : hero.x + hero.w - 60;
          const ty = box ? box.y + box.h * 0.8 : sl.hero.y + sl.hero.h - 105;
          const ta = r ? Math.min(1, ra) : S.enter(t, 0.2, 1.0);
          if (ta > 0.01) {
            S.g({ a: ta, dim: false }, () => {
              track(S, { x0: tx0, x1: tx1, y: ty, u: fr(s.v), flip: flipU, broken, live: turning });
              S.g({ reg: true }, () => {
                S.label(tx0, ty + 62, String(D.from) + (pd.unit || ''), { size: 40, c: 'mute', font: 'num', anchor: 'start', preserveCase: true });
                S.label(tx1, ty + 62, String(D.to) + (pd.unit || ''), { size: 40, c: 'mute', font: 'num', anchor: 'end', preserveCase: true });
                S.tag(tx0 - 56, ty, symTex, { c: broken ? 'c2' : 'c4', math: true, size: 44 });
              });
            });
          }
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
