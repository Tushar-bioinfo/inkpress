(function (global) {
  'use strict';
  // compare-two: state A (role a, c1) and state B (role b, c2) of one form at the same scale, on one drafting
  // plate (W3-C pick C): a dashed centre guide and a dashed shared baseline, A / B header pills naming the
  // parameters that differ, A and B bars on one scale, the stacked fraction B over A and the ratio as the hero.
  // timed: A alone -> its bar lands -> B slides in -> its bar lands -> the fraction and the ratio land.
  // static overlay forms (still: 'overlay'): one full-width draw with A as the trail.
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
      const ctx = fig.ctx, M = Ink.tokens.motion[ctx.motion];
      const cA = fig.computed, cB = fig.computedB, cL = fig.computedLink, r = cA.readout;
      const state = (role, c, d, reveal) => ({ data: d.data, params: d.params, variant: fig.variant, computed: c, reveal, focus: null, t: 0, live: false, role });
      const A = { data: fig.data, params: fig.params }, B = fig.b;

      // Timeline from the motion tokens (calm or step).
      let tt = 0.2;
      const T = {};
      const seg = (name, len, gap) => { T[name] = [tt, tt + len]; tt += len + gap; };
      seg('aDraw', 2 * M.move, 0.1); seg('aRead', M.enter, M.hold); seg('slide', M.move, M.hold * 0.5);
      seg('bRead', M.enter, M.hold); seg('link', M.move, 0); seg('ratio', M.enter, M.hold);
      const dur = tt + M.end;

      // ---- W3-C pick C: the drafting plate ----
      // One plate holds A (left) and B (right) at the same scale, split by a dashed centre guide and tied by a dashed
      // shared baseline. Under it, A and B stand as bars on one scale with their numbers; then the stacked fraction
      // B over A and the hero ratio.
      const W = Ink.tokens.stage.w, m = ctx.look === 'plate' ? Ink.tokens.safe.plate : Ink.tokens.safe.margin;
      // The header row (A / B pills) clears the plate safe line by >= 12 px; the plate starts under it.
      const HY = 158, plate = { x: m + 30, y: 196, w: W - 2 * (m + 30), h: 454 };
      const half = plate.w / 2;
      const fA = { x: plate.x + 30, y: plate.y + 25, w: half - 50, h: plate.h - 50 };
      const fB = { x: plate.x + half + 20, y: plate.y + 25, w: half - 50, h: plate.h - 50 };
      const aName = fig.spec.aLabel || 'A', bName = fig.spec.bLabel || 'B';
      const SYM = { sd: '\\sigma', angle: '\\theta', cut: 'c', lambda: '\\lambda', alpha: '\\alpha', beta: '\\beta', k: 'k', n: 'n', p: 'p' };
      const pf = fig.form && fig.form.params ? fig.form.params : {};
      const pv = (k, v) => { const d = pf[k] && pf[k].dec != null ? pf[k].dec : 2; return String(+Number(v).toFixed(d)); };
      // The parameters that differ between A and B (the only ones worth naming).
      const diffKeys = Object.keys({ ...(A.params || {}), ...((B && B.params) || {}) })
        .filter((k) => B && B.params && B.params[k] != null && A.params && A.params[k] != null && Number(A.params[k]) !== Number(B.params[k])).slice(0, 3);
      const parmTex = (P) => diffKeys.map((k) => `${SYM[k] || `\\mathrm{${k}}`} = ${pv(k, P[k])}`).join('\\quad ');
      // The shared baseline: the bottom most parts of the form stand on (the mode of their bottoms).
      // Drawn only when B's parts stand on it too (within 8 px): two different floors (e.g. vectors with their
      // origins at different heights) are not one baseline, and the line would only cross B's names.
      const baseOf = (f, box) => {
        try {
          const bs = Ink.partBoxes(f, box).map((q) => q.box && Math.round((q.box.y + q.box.h) / 4) * 4).filter((v) => v != null);
          const cnt = {}; bs.forEach((v) => { cnt[v] = (cnt[v] || 0) + 1; });
          const best = Object.keys(cnt).sort((u, v) => cnt[v] - cnt[u])[0];
          return best != null && cnt[best] >= 2 ? Number(best) : null;
        } catch (e) { return null; }
      };
      const baseY = (() => {
        const yA = baseOf(fig, fA);
        if (yA == null || !B || !cB) return yA;
        const yB = baseOf({ ...fig, data: B.data || fig.data, params: B.params || fig.params, computed: cB }, fB);
        return yB != null && Math.abs(yB - yA) > 8 ? null : yA;
      })();
      const vA = r && cA.nums[r] ? Number(cA.nums[r].value) : null, vB = r && cB.nums[r] ? Number(cB.nums[r].value) : null;
      const unitScale = vA != null && vB != null && vA >= 0 && vB >= 0 && vA <= 1 && vB <= 1;
      const vMax = vA != null && vB != null ? Math.max(Math.abs(vA), Math.abs(vB)) || 1 : 1;
      const BX = plate.x + 110, BW = 700, YA = 735, YB = 845;
      const rl = cA.readoutLabel || (r ? `\\mathrm{${r}}` : '');
      const frac = `\\dfrac{{${rl}}_{\\mathrm{${bName}}}}{{${rl}}_{\\mathrm{${aName}}}}`;

      function plateGround(S, a) {
        if (typeof S.plotBox === 'function') S.plotBox(plate.x, plate.y, plate.w, plate.h, { seed: 31, a });
        S.line(plate.x + half, plate.y + 30, plate.x + half, plate.y + plate.h - 30, { c: 'mute', w: 'guide', dash: '14 12', a });
      }
      function headers(S, aA, aB) {
        const pt = (x, name, c, P, a) => {
          if (a <= 0.01) return;
          S.tag(x, HY, name, { c, size: 44, a });
          if (diffKeys.length) S.math(x + 60, HY, parmTex(P), { size: 40, c: 'mute', anchor: 'start', a });
        };
        pt(plate.x + 50, aName, 'c1', A.params || {}, aA);
        pt(plate.x + half + 40, bName, 'c2', (B && B.params) || {}, aB);
      }
      function barRow(S, name, c, cc, v, y, a, live) {
        if (a <= 0.01 || v == null) return;
        S.tag(plate.x + 50, y, name, { c, size: 44, a });
        const f = Math.max(0, Math.min(1, unitScale ? v : Math.abs(v) / vMax));
        const liveOpts = live > 0.002 ? { live, _focusGroup: 'id:ct-bar-' + name } : {};
        S.bar(BX, y - 24, BW, 48, f * Math.min(1, a * 1.25), { c, ticks: false, a, ...liveOpts });
        S.withNums(cc, () => S.val(r, BX + BW * f + 24, y, { size: 52, c, anchor: 'start', a, ...liveOpts }));
      }
      function scaleEnds(S, a) {
        if (a <= 0.01 || vA == null) return;
        S.label(BX, 930, '0', { size: 40, c: 'mute', font: 'num', a });
        const top = unitScale ? '1' : String(+vMax.toFixed(2));
        S.label(BX + BW, 930, top, { size: 40, c: 'mute', font: 'num', a, preserveCase: true });
      }
      function ratioBlock(S, aF, aR, liveR) {
        if (!r) return;
        // The fraction sits between the bar values (right end ~1080) and the hero ratio (left end ~1470); a long
        // readout name (e.g. \mathrm{pct:water}) shrinks it to fit that ~390 px span instead of running into both.
        const rlN = String(rl).replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}\\]/g, '').length;
        const fSize = Math.max(44, Math.min(72, Math.floor(340 / (0.58 * rlN + 1.75))));
        if (aF > 0.01) S.math(1248, 790, `${frac} =`, { size: fSize, a: aF, id: 'link-label' });
        if (aR > 0.01 && cL.nums.ratio) {
          S.g({ x: 1580, y: 790, scale: S.mix(0.82, 1, aR), a: Math.min(1, aR) }, () => {
            S.withNums(cL, () => S.val('ratio', 0, 0, { hero: true, size: 150, c: 'c3', ...(liveR > 0.002 ? { live: liveR, _focusGroup: 'id:ct-ratio' } : {}) }));
          });
        }
      }
      function baseline(S, a) {
        if (baseY == null || a <= 0.01) return;
        S.line(plate.x + 24, baseY, plate.x + plate.w - 24, baseY, { c: 'mute', w: 'guide', dash: '14 12', a });
      }

      return {
        dur, layout: 'pair',
        title: fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null,
        draw(S, t) {
          if (fig.comp === 'static') {
            const ov = Boolean(fig.form && (fig.form.still === 'overlay' || (fig.form.variants && fig.form.variants[fig.variant] && fig.form.variants[fig.variant].still === 'overlay')));
            if (ov && (!fig.form.canOverlay || fig.form.canOverlay(fig))) {
              const mIn = m + 18, fullBox = { x: mIn, y: 186, w: W - 2 * mIn, h: 470 };   // clear of the title band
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
            plateGround(S, 1);
            Ink.formIn(S, fig, fA, state('a', cA, A, 1));
            Ink.formIn(S, fig, fB, state('b', cB, B, 1));
            baseline(S, 1);
            headers(S, 1, 1);
            barRow(S, aName, 'c1', cA, vA, YA, 1, 0);
            barRow(S, bName, 'c2', cB, vB, YB, 1, 0);
            scaleEnds(S, 1);
            S.hero(() => ratioBlock(S, 1, 1, 0));
            return;
          }
          const slide = S.tw(t, T.slide[0], T.slide[1]);
          // A focus mark that draws on smoothly through a hold and lifts before the next move.
          const glow = (s0, e) => smoothPulse(t, s0, e);
          const aIn = S.enter(t, T.aDraw[0], M.move), bIn = t >= T.slide[0] ? S.enter(t, T.slide[0], M.move) : 0;
          plateGround(S, aIn);
          const dxA = (960 - (fA.x + fA.w / 2)) * (1 - slide);   // A starts centred on the plate, alone
          S.g({ x: dxA }, () => Ink.formIn(S, fig, fA, state('a', cA, A, S.tw(t, T.aDraw[0], T.aDraw[1], 'lin'))));
          if (bIn > 0) S.g({ x: S.mix(36, 0, slide), a: bIn }, () => Ink.formIn(S, fig, fB, state('b', cB, B, 1)));
          baseline(S, bIn);
          headers(S, aIn, bIn);
          barRow(S, aName, 'c1', cA, vA, YA, S.enter(t, T.aRead[0], M.enter), glow(T.aRead[1], T.slide[0]));
          barRow(S, bName, 'c2', cB, vB, YB, S.enter(t, T.bRead[0], M.enter), glow(T.bRead[1], T.link[0]));
          scaleEnds(S, S.enter(t, T.aRead[0], M.enter));
          ratioBlock(S, S.enter(t, T.link[0], M.move), S.tw(t, T.ratio[0], T.ratio[1], 'back'), glow(T.ratio[1], T.ratio[1] + M.hold));
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
