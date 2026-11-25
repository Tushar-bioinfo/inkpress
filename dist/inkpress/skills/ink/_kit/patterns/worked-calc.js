(function (global) {
  'use strict';
  // worked-calc: for each step of computed.steps the part it uses goes live in the form, then the
  // step's result travels to its destination and lands. When steps carry `terms` (matrix multiply),
  // each cell's products appear term by term on a line under the operands, then the sum (and optional
  // bias), then the value flies into its output cell. `motion: "teach"` slows moves and extends holds;
  // duration follows the number of steps.
  // Colour roles on the calc line (W3-C pick C): A factors c1, B factors c4, bias c2, the result c3; each
  // coloured number also stands on a coloured underline bar. The result flies to its cell on a lit c3 pill.
  const Ink = global.Ink;
  // A coloured factor on its own underline bar of the same colour (the macro wraps the underline, so the rule
  // takes the colour too).
  const bar = (mac, s) => `${mac}{\\underline{${mac}{${s}}}}`;

  function fmtPlain(v, dec) {
    const d = dec != null ? dec : 2;
    const n = Number(v);
    if (!Number.isFinite(n)) return String(v);
    const eps = 0.5 * Math.pow(10, -d);
    const fixed = Math.abs(n) < eps ? (0).toFixed(d) : Math.abs(n).toFixed(d);
    return (n <= -eps ? '-' : '') + fixed;
  }

  function fmtFactor(v, dec) {
    const s = fmtPlain(v, dec);
    return s.startsWith('-') ? `(${s})` : s;
  }

  function drawCalcLine(S, step, box, minFont, opts) {
    const { termsShown, showDot, showBias, showTotal, a } = opts;
    if (a <= 0.01) return null;
    const terms = step.terms || [];
    const biasActive = step.biasId != null;

    // Build fixed-slot LaTeX where unrevealed suffixes use \phantom{...} so terms never jump horizontally.
    const visParts = [];
    const hidParts = [];
    let totalChars = 0;

    terms.forEach((tm, j) => {
      const aStr = fmtFactor(tm.aVal, tm.aDec);
      const bStr = fmtFactor(tm.bVal, tm.bDec);
      const raw = `${j > 0 ? '+ ' : ''}${aStr}\\cdot ${bStr}`;
      const col = `${j > 0 ? '\\mu{+} ' : ''}${bar('\\ca', aStr)}\\mu{\\cdot}${bar('\\cd', bStr)}`;
      totalChars += (j > 0 ? 3 : 0) + aStr.length + bStr.length + 3;
      if (j < termsShown) visParts.push(col);
      else hidParts.push(raw);
    });

    if (biasActive) {
      const dotStr = fmtPlain(step.dot, step.dotDec);
      const bStr = fmtFactor(step.biasVal, step.biasDec);
      const totStr = fmtPlain(step.total, step.dec);
      totalChars += 3 + dotStr.length + 3 + bStr.length + 3 + totStr.length;

      if (showDot) visParts.push(`\\mu{=} ${dotStr}`);
      else hidParts.push(`= ${dotStr}`);

      if (showBias) visParts.push(`\\mu{+} ${bar('\\cb', bStr)}`);
      else hidParts.push(`+ ${bStr}`);

      if (showTotal) visParts.push(`\\mu{=} ${bar('\\cc', totStr)}`);
      else hidParts.push(`= ${totStr}`);
    } else {
      const totStr = fmtPlain(step.total, step.dec);
      totalChars += 3 + totStr.length;
      if (showTotal) visParts.push(`\\mu{=} ${bar('\\cc', totStr)}`);
      else hidParts.push(`= ${totStr}`);
    }

    const eqS = Math.max(minFont, Math.min(54, Math.floor((box.w * 0.88) / Math.max(8, totalChars * 0.62))));
    // the underline strut keeps the line's depth fixed as parts reveal (no vertical jump)
    const latex = visParts.join(' ') + (hidParts.length ? ` \\phantom{${hidParts.join(' ')}}` : '') + ' \\vphantom{\\underline{(0)}}';
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h - Math.max(46, Math.round(eqS * 0.96));
    S.dim(false, () => S.hero(() => {
      S.math(cx, cy, latex, { size: eqS, a, id: 'calc-line' });
    }));

    // Approximate launch coordinates at the right end (where the final sum appears).
    const estW = totalChars * 0.56 * eqS;
    const totLen = fmtPlain(step.total, step.dec).length;
    const resX = cx + estW / 2 - totLen * 0.30 * eqS;
    return { resX, resY: cy, eqS };
  }

  Ink.pattern('worked-calc', {
    ops: ['calc', 'sequence'],
    use: 'work a number out step by step (terms, sum, optional bias); set "motion":"teach" for teach pace (duration follows steps)',
    needs: ['items'], comps: ['timed', 'static'], dur: 12,
    build(fig) {
      const ctx = fig.ctx, c = fig.computed, M = Ink.tokens.motion[ctx.motion] || Ink.tokens.motion.calm;
      const items = c.items || [];
      const walk = c.steps && c.steps.length
        ? c.steps.map((s) => {
          const byFocus = typeof s.focus === 'number' ? s.focus : items.indexOf(s.focus);
          const item = byFocus >= 0 ? byFocus : (s.num != null ? items.indexOf(s.num) : -1);
          return {
            item,
            focus: s.focus,
            num: s.num != null && c.nums[s.num] ? s.num : null,
            terms: Array.isArray(s.terms) && s.terms.length ? s.terms : null,
            dot: s.dot,
            dotDec: s.dotDec,
            biasId: s.biasId || null,
            biasVal: s.biasVal,
            biasDec: s.biasDec,
            total: s.total,
            dec: s.dec,
          };
        })
        : items.map((id, i) => ({ item: i, focus: i, num: null, terms: null }));
      const n = walk.length, R = c.readout || null;
      const hasTerms = walk.some((w) => w.terms);
      const resHold = M.resultHold != null ? M.resultHold : M.hold;

      // The column: one row per step result, the final readout excluded (it lands as the hero).
      let row = 0;
      walk.forEach((w) => { w.row = w.num && w.num !== R ? row++ : -1; });
      const layout = R ? 'hero+read' : (fig.form && fig.form.stage === 'wide' ? 'wide' : 'solo');
      const sl = Ink.slots(layout, ctx);
      const rd = sl.read || sl.hero, cx = rd.x + rd.w / 2, RS = Math.max(64, ctx.minFont);
      const yLabel = rd.y + rd.h * 0.27, yHero = rd.y + rd.h * 0.53;
      const hc = { x: sl.hero.x + sl.hero.w / 2, y: sl.hero.y + sl.hero.h / 2 };
      const st = (reveal, focus, liveP, mark, extra) => ({
        data: fig.data, params: fig.params, variant: fig.variant, computed: c,
        reveal, focus, liveP, t: 0, live: focus != null, role: null, mark,
        ...(extra || {}),
      });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;

      function hero(S, a, live) {
        if (!R || a <= 0.01) return;
        S.hero(() => {
          if (c.readoutLabel) S.math(cx, yLabel, c.readoutLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: yHero, scale: S.mix(0.82, 1, a), a, live: live > 0.01 ? live : undefined }, () => S.withNums(c, () => S.val(R, 0, 0, { hero: true, size: 210, c: 'c3' })));
        });
      }

      if (fig.comp === 'static') {
        if (hasTerms) {
          const matBox = { x: sl.hero.x, y: sl.hero.y, w: sl.hero.w, h: sl.hero.h - 104 };
          return {
            dur: 1, layout, title, heroT: null, holds: [],
            draw(S) {
              Ink.formIn(S, fig, matBox, st(1, walk[0].focus, 0, null, { cellReveal: n }));
              drawCalcLine(S, walk[0], sl.hero, ctx.minFont, {
                termsShown: walk[0].terms.length,
                showDot: true,
                showBias: true,
                showTotal: true,
                a: 1,
              });
            },
          };
        }
        return {
          dur: 1, layout, title, heroT: null, holds: [],
          draw(S) {
            Ink.formIn(S, fig, sl.hero, st(1, null, 1, null));
            hero(S, 1, 0);
          },
        };
      }

      // ---- timed (term-by-term matrix multiply + optional bias) ----
      if (hasTerms) {
        const matBox = { x: sl.hero.x, y: sl.hero.y, w: sl.hero.w, h: sl.hero.h - 104 };
        const tDraw = [0.2, 0.2 + M.move];
        const termEnter = Math.max(0.2, M.enter);
        const termStep = termEnter + (ctx.motion === 'teach' ? 0.30 : 0.20);
        const preFlyHold = Math.min(0.9, M.hold * 0.55);
        const holds = [];
        const sched = [];
        let curT = tDraw[1] + 0.05;

        for (let k = 0; k < n; k++) {
          const w = walk[k];
          const nT = w.terms ? w.terms.length : 0;
          const t0 = curT;
          const tDot = t0 + nT * termStep;
          let tBias = null;
          let tAfterSum = tDot + termEnter;
          if (w.biasId) {
            const bPause = Math.max(0.35, M.hold * 0.45);
            holds.push([tAfterSum, tAfterSum + bPause]);
            tBias = tAfterSum + bPause;
            tAfterSum = tBias + termEnter;
          }
          if (preFlyHold >= 0.35) holds.push([tAfterSum, tAfterSum + preFlyHold]);
          const tFly = tAfterSum + preFlyHold;
          const tLand = tFly + M.move;
          const postHold = k === n - 1 ? resHold : M.hold;
          holds.push([tLand, tLand + postHold]);
          const tEnd = tLand + postHold;
          sched.push({ t0, tDot, tBias, tAfterSum, tFly, tLand, tEnd, nT });
          curT = tEnd;
        }
        const dur = curT + Math.max(0, M.end - resHold);
        if (dur > curT + 0.05) holds.push([curT, dur]);

        Ink._holds = Ink._holds || {};
        Ink._holds[fig.id] = holds;

        return {
          dur, layout, title, heroT: null, holds,
          draw(S, t) {
            const reveal = S.tw(t, tDraw[0], tDraw[1], 'lin');
            let k = -1;
            for (let i = 0; i < n; i++) {
              if (t >= sched[i].t0 && t < sched[i].tEnd) { k = i; break; }
            }
            const finishedAll = t >= curT;
            let cellReveal = 0;
            for (let i = 0; i < n; i++) {
              if (t >= sched[i].tLand) cellReveal = i + 1;
            }
            if (finishedAll) cellReveal = n;

            let termK = null, biasActive = false, liveP = 0;
            let activeFocus = finishedAll ? walk[n - 1].focus : null;

            if (k >= 0) {
              const sc = sched[k];
              activeFocus = walk[k].focus;
              if (t < sc.tDot) {
                const j = Math.min(sc.nT - 1, Math.floor((t - sc.t0) / termStep));
                termK = j;
                const lt = t - (sc.t0 + j * termStep);
                liveP = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, lt / termStep));
              } else if (sc.tBias != null && t >= sc.tBias && t < sc.tFly) {
                biasActive = true;
                liveP = Math.min(1, S.tw(t, sc.tBias, sc.tBias + termEnter));
              } else if (t < sc.tFly) {
                liveP = 0.55 + 0.45 * S.tw(t, sc.tDot, sc.tDot + termEnter);
              } else if (t < sc.tLand) {
                liveP = 1 - 0.35 * S.tw(t, sc.tFly, sc.tLand);
              } else {
                liveP = Math.max(0, 1 - S.tw(t, sc.tEnd - 0.25, sc.tEnd));
              }
            }

            const cellPositions = {};
            let rightEdgeX = null;
            Ink.formIn(S, fig, matBox, st(reveal, activeFocus, liveP, null, {
              termK,
              biasActive,
              cellReveal,
              cellPos: (idx, x, y, rEdge) => {
                cellPositions[idx] = { x, y };
                if (rEdge != null) rightEdgeX = rEdge;
              },
            }));

            const activeStepIdx = k >= 0 ? k : (finishedAll ? n - 1 : -1);
            if (activeStepIdx >= 0) {
              const sc = sched[activeStepIdx];
              const w = walk[activeStepIdx];
              const termsShown = k < 0 ? sc.nT : Math.min(sc.nT, Math.floor((t - sc.t0) / termStep) + 1);
              const showDot = k < 0 || t >= sc.tDot;
              const showBias = k < 0 || (sc.tBias != null && t >= sc.tBias);
              const showTotal = k < 0 || (w.biasId ? t >= sc.tBias : t >= sc.tDot);
              const flying = k >= 0 && t >= sc.tFly && t < sc.tLand;
              const landed = k < 0 || t >= sc.tLand;

              const lineInfo = drawCalcLine(S, w, sl.hero, ctx.minFont, {
                termsShown,
                showDot,
                showBias,
                showTotal: showTotal && !flying,
                a: 1,
              });

              if (flying && lineInfo && w.num) {
                const p = S.tw(t, sc.tFly, sc.tLand, 'io');
                const target = cellPositions[w.item] || hc;
                const p0 = { x: lineInfo.resX, y: lineInfo.resY };
                const arcX = Math.min(sl.hero.x + sl.hero.w - 78, Math.max(p0.x + 20, (rightEdgeX || target.x + 80) + 64));
                const p1 = { x: arcX, y: p0.y - 24 };
                const p2 = { x: arcX, y: target.y };
                const p3 = { x: target.x, y: target.y };
                const u = 1 - p;
                const fx = u * u * u * p0.x + 3 * u * u * p * p1.x + 3 * u * p * p * p2.x + p * p * p * p3.x;
                const fy = u * u * u * p0.y + 3 * u * u * p * p1.y + 3 * u * p * p * p2.y + p * p * p * p3.y;
                const flyS = Math.max(ctx.minFont, Math.min(54, Math.round(lineInfo.eqS)));
                const str = fmtPlain(c.nums[w.num].value, c.nums[w.num].dec);
                const pillW = Math.max(flyS * 1.35, str.length * 0.60 * flyS + 26);
                const pillH = Math.round(flyS * 1.24);
                const pillA = p < 0.06 ? S.tw(p, 0, 0.06) : p > 0.94 ? 1 - S.tw(p, 0.94, 1) : 1;
                if (pillA > 0.05) {
                  // a lit c3 Soft Pastel pill (no flat solid card) carrying the result in ink
                  const pb = { x: fx - pillW / 2 + 12, y: fy - pillH / 2 + 4, w: pillW - 24, h: pillH - 8 };
                  if (typeof S.tagBody === 'function') S.tagBody(pb, { c: 'c3', a: pillA, live: pillA, id: 'wc-fly' });
                  else S.rect(pb.x, pb.y, pb.w, pb.h, { c: 'c3', fill: null, w: 3, r: 10, a: pillA });
                  S.withNums(c, () => S.val(w.num, fx, fy, { size: flyS, c: 'ink', a: pillA }));
                }
              }
            }
          },
        };
      }

      // ---- timed (general steps, e.g. equation, table/calc, plot/projections) ----
      const tDraw = [0.2, 0.2 + 2 * M.move], starts = [tDraw[1] + 0.3];
      walk.forEach((w, k) => starts.push(starts[k] + M.move + (w.row >= 0 ? M.enter : 0) + M.hold));
      const tk = (k) => starts[Math.min(k, n)];
      const tF = tk(n), dur = tF + (R ? M.enter + resHold : 0) + M.end;

      const holds = [];
      walk.forEach((w, k) => {
        const hs = starts[k] + M.move + (w.row >= 0 ? M.enter : 0);
        const he = starts[k + 1];
        if (he - hs >= 0.4) holds.push([hs, he]);
      });
      if (R && resHold >= 0.4) holds.push([tF + M.enter, tF + M.enter + resHold]);
      Ink._holds = Ink._holds || {};
      Ink._holds[fig.id] = holds;

      return {
        dur, layout, title, heroT: null, holds,
        draw(S, t) {
          let k = -1;
          while (k < n - 1 && t >= tk(k + 1)) k++;
          const walking = k >= 0 && t < tF;
          const liveP = walking ? Math.min(S.tw(t, tk(k), tk(k) + M.move), 1 - S.tw(t, tk(k + 1) - 0.25, tk(k + 1))) : 0;
          const marks = {};
          const markFn = (i, x, y) => { marks[i] = { x, y }; };
          Ink.formIn(S, fig, sl.hero, st(S.tw(t, tDraw[0], tDraw[1], 'lin'), liveP > 0.01 ? walk[k].focus : null, liveP, markFn, { stepMark: markFn }));
          let flyK = -1, flyP = 1;
          walk.forEach((w, j) => {
            if (w.row < 0 || t < tk(j) + M.move) return;
            const p = S.tw(t, tk(j) + M.move, tk(j) + M.move + M.enter, 'io');
            if (p < 1) { flyK = j; flyP = p; }
          });
          if (flyK >= 0 && flyP > 0 && flyP < 1) {
            const w = walk[flyK], from = marks[w.item] || hc;
            const a = Math.min(1, flyP * 3) * (1 - S.tw(flyP, 0.72, 1));
            const ctrlX = S.mix(from.x, cx, 0.55), ctrlY = from.y;
            const u = 1 - flyP;
            const fx = u * u * from.x + 2 * u * flyP * ctrlX + flyP * flyP * cx;
            const fy = u * u * from.y + 2 * u * flyP * ctrlY + flyP * flyP * yHero;
            if (a > 0.01) S.withNums(c, () => S.val(w.num, fx, fy, { size: RS, c: 'c1', a }));
          }
          hero(S, S.tw(t, tF, tF + M.enter, 'back'), Math.max(0, Math.min(S.tw(t, tF + M.enter, tF + M.enter + 0.45), 1 - S.tw(t, tF + M.enter + resHold - 0.3, tF + M.enter + resHold))));
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
