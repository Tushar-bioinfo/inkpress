(function (global) {
  'use strict';
  // one-driver: driver.param moves from `from` to `to`; the form is recomputed and redrawn at that value in the
  // same frame, and the readout follows. No knob (W3-C pick C): the figure fills the hero box, and the answer
  // column holds the hero number over a small answer chart whose x axis is the driver: the readout traced
  // against the driver so far, a lit bead at now. A figure with no readout gets a rail under it instead.
  // timed: draw on at `from` -> readout lands -> hold -> one continuous turn (step: from, middle, to
  // snapped) -> hold -> final hold. static: three states (from, middle, to) at the same scale across
  // the stage, each with its readout; a c4 arrow under the strip gives the direction of change.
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
        const gap = 36, ctrl = Ink.slots('solo', ctx).ctrl;
        const topY = fig.spec.title ? 186 : 136, boxH = fig.spec.title ? 490 : 534;
        const boxes = Ink.layoutBoxes({ x: mIn, y: topY, w: W - 2 * mIn, h: boxH }, 3, { cols: 3, gap });
        const RY = 758, AY = showsDriver ? Math.min(yB - 46, 884) : Math.min(ctrl.y + ctrl.h, yB) - 82;
        const vs = [D.from, mid, D.to];
        return {
          dur: 1, layout: 'solo', title, heroT: null,
          draw(S) {
            // The direction of change: an arrow in c4 under the strip, a tick per state (no knob).
            const cx = boxes.map((b) => b.x + b.w / 2);
            const x0 = Math.max(mIn + 8, cx[0] - 120), x1 = Math.min(xR - 8, cx[2] + 60);
            S.arrow(x0, AY, x1, AY, { c: 'c4', w: 'mark' });
            cx.forEach((x, i) => {
              // noCut: a state tick on the arrow is not a line piece; under the hero readout it can line up with the
              // form's own line at `to` (a cut, a mean) and must not read as that line cut around the number.
              S.line(x, AY - 16, x, AY + 16, { c: 'c4', w: 'mark', noCut: true });
              if (!showsDriver) S.withNums(drv(vs[i]), () => S.val(D.param, x, AY + 46, { size: fs, c: 'c4' }));
            });
            if (r && rLabel) S.math(mIn, RY, rLabel, { size: 72, anchor: 'start', id: 'od-label' });
            if (overlay) {
              const sFrom = at(D.from), sMid = at(mid), sEnd = at(D.to);
              const decFor = (s) => (s.c.nums[D.param] ? s.c.nums[D.param].dec : (s.c.nums.value ? s.c.nums.value.dec : decOf(s.v, dec)));
              Ink.formIn(S, fig, { x: mIn, y: topY, w: W - 2 * mIn, h: boxH }, {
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
      const sl = Ink.slots(r ? 'hero+read' : 'solo', ctx);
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
      let tTrace0 = T.turn0;
      const vStart = snap(D.from);
      for (let i = 1; i < keys.length; i++) {
        const [tA, vA] = keys[i - 1], [tB, vB] = keys[i];
        if (vA === vB || !(tB > tA)) continue;
        if (snap(vB) !== vStart) {
          let lo = tA, hi = tB;
          for (let b = 0; b < 32; b++) {
            const midT = (lo + hi) * 0.5;
            if (snap(keyValAt(midT)) !== vStart) hi = midT;
            else lo = midT;
          }
          tTrace0 = hi;
          break;
        }
      }
      const dur = tt + M.end;
      // A focus mark that draws on smoothly through a hold and lifts before the next move.
      const glow = (_S, t, s, e) => smoothPulse(t, s, e);
      const hero = r ? sl.hero : { ...sl.hero, h: sl.hero.h - 170 };
      const SYM = { angle: '\\theta', cut: 'c', sd: '\\sigma', lambda: '\\lambda', alpha: '\\alpha', beta: '\\beta' };
      const sym = SYM[D.param] || `\\mathrm{${D.param}}`;
      const unit = pd.unit || '';
      const fr = (v) => Math.max(0, Math.min(1, (v - D.from) / ((D.to - D.from) || 1)));
      // The readout sampled over [from, to] once (the chart's fixed y scale, so the trace never rescales).
      const NS = 48;
      const samples = [];
      if (r) {
        for (let i = 0; i <= NS; i++) {
          const v = D.from + (D.to - D.from) * i / NS, n = at(v).c.nums[r];
          samples.push(n && Number.isFinite(Number(n.value)) ? Number(n.value) : null);
        }
      }
      const fin = samples.filter((y) => y != null);
      const yLo = fin.length ? Math.min(...fin) : 0, yHi = fin.length ? Math.max(...fin) : 1;

      function readout(S, s, a, live) {
        if (!r || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.hero(() => {
          if (rLabel) S.math(cx, box.y + box.h * 0.14, rLabel, { size: 92, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.33, scale: S.mix(0.82, 1, a), a, ...(live > 0.002 ? { live, _focusGroup: 'id:od-readout' } : {}) }, () => {
            S.withNums(s.c, () => S.val(r, 0, 0, { hero: true, size: 170, c: 'c3' }));
          });
        });
      }
      // The x-axis ends and the driver's name (or value, when the form does not print it) under a track.
      function ends(S, x0, x1, y, v, a) {
        S.label(x0, y, String(D.from) + unit, { size: 40, c: 'mute', font: 'num', anchor: 'start', a, preserveCase: true });
        S.label(x1, y, String(D.to) + unit, { size: 40, c: 'mute', font: 'num', anchor: 'end', a, preserveCase: true });
        if (showsDriver) S.math((x0 + x1) / 2, y, sym, { size: 44, c: 'c4', a });
        else S.withNums(drv(v), () => S.val(D.param, (x0 + x1) / 2, y, { size: Math.max(40, ctx.minFont), c: 'c4', a }));
      }
      // The answer chart: the readout against the driver, traced from `from` up to now; a lit bead at now.
      function chart(S, s, a, live, traceLive) {
        if (!r || a <= 0.01) return;
        const box = sl.read, cb = { x: box.x + 40, y: box.y + box.h * 0.53, w: box.w - 80, h: box.h * 0.4 };
        const px0 = cb.x + 50, px1 = cb.x + cb.w - 50, py0 = cb.y + 40, py1 = cb.y + cb.h - 100;
        const X = (u) => S.mix(px0, px1, u), Y = (y) => S.mix(py1, py0, (y - yLo) / ((yHi - yLo) || 1));
        const u = fr(s.v), nNow = s.c.nums[r], yNow = nNow ? Number(nNow.value) : null;
        S.g({ reg: true, a }, () => {
          if (typeof S.plotBox === 'function') S.plotBox(cb.x, cb.y, cb.w, cb.h, { seed: 74 });
          S.line(px0, py1 + 14, px1, py1 + 14, { c: 'mute', w: 'guide' });
          const pts = [];
          samples.forEach((y, i) => { if (y != null && i / NS <= u + 1e-9) pts.push([X(i / NS), Y(y)]); });
          if (yNow != null && Number.isFinite(yNow)) pts.push([X(u), Y(yNow)]);
          if (pts.length >= 2) S.g(traceLive > 0.002 ? { live: traceLive, _focusGroup: 'id:od-trace' } : {}, () => S.path(pts, { c: 'c3', w: 'mark', wobble: 0, id: 'od-trace' }));
          if (yNow != null && Number.isFinite(yNow)) {
            S.line(X(u), Y(yNow) + 22, X(u), py1 + 14, { c: 'c4', w: 'guide', dash: '8 10' });
            const bead = () => S.pip(X(u), Y(yNow), 20, { c: 'c3', seed: 75, id: 'od-bead' });
            if (typeof S.pip === 'function') S.g(live > 0.002 ? { live, _focusGroup: 'id:od-bead' } : {}, bead);
          }
          ends(S, px0, px1, py1 + 62, s.v, 1);
        });
      }
      // No readout: a rail under the figure carries the driver (fill from `from` to now, a lit bead at now).
      function rail(S, s, a, live) {
        if (r || a <= 0.01) return;
        const x0 = sl.hero.x + 60, x1 = sl.hero.x + sl.hero.w - 60, y = sl.hero.y + sl.hero.h - 105, u = fr(s.v);
        S.g({ reg: true, a }, () => {
          if (typeof S.bar === 'function') S.bar(x0, y - 13, x1 - x0, 26, [{ frac: u, c: 'c4' }, { frac: 1 - u, c: 'mute', a: 0.3 }], { ticks: false });
          else S.line(x0, y, x1, y, { c: 'c4', w: 'mark' });
          if (typeof S.pip === 'function') S.g(live > 0.002 ? { live, _focusGroup: 'id:od-bead' } : {}, () => S.pip(S.mix(x0, x1, u), y, 22, { c: 'c4', seed: 71, id: 'od-bead' }));
          ends(S, x0, x1, y + 62, s.v, 1);
        });
      }

      return {
        dur, layout: r ? 'hero+read' : 'solo', title, heroT: null,
        draw(S, t) {
          const s = at(S.key(t, keys));
          const extra = overlay ? { stops: stopMarks.filter((sm) => sm.v !== s.v && t >= sm.t).map((sm) => sm.v) } : {};
          // the lit bead must not dim the figure, the answer or its chart: they are what the turn is about
          S.dim(false, () => Ink.formIn(S, fig, hero, { ...st(s, S.tw(t, T.draw[0], T.draw[1], 'lin')), ...extra }));
          // the bead lights while the driver turns (and through the hold that shows the turn has landed)
          const turning = smoothPulse(t, T.turn0, T.last + 0.3, 0.55);
          const traceLive = smoothStepIn(t, tTrace0, 0.45);
          const ra = S.tw(t, T.read[0], T.read[1], 'back');
          S.dim(false, () => readout(S, s, ra, glow(S, t, T.last, T.last + M.hold)));
          S.dim(false, () => chart(S, s, Math.min(1, ra), turning, traceLive));
          rail(S, s, S.enter(t, 0.2, 1.0), turning);
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
