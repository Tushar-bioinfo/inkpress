(function (global) {
  'use strict';
  // follow-one: the focus walks computed.steps (or, when a form gives none, its items); a lit c3 bead travels
  // from stop to stop over a wire that lights as it fills (glow x 0.55), a step pill riding above it carries the
  // new number, and broken ripple rings mark the landing. The readout shows the focused step's number; before any
  // stop has one it shows a "?" cloud (the answer is not given away at stop 1).
  // static: the finished state with big numerals 1-2-3 at the stops (no joining line: it cut across cycles and trees).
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
  // Where item i sits: the form's own mark (state.mark) when it gives one, else beside the box of what
  // the item draws while focused, via shared Ink.partBoxes(fig, box).
  // An item that draws only thin lines (an axis, a guide) is not a stop.
  function edgeOut(b, from, to, pad) {
    const x0 = b.x - pad, x1 = b.x + b.w + pad, y0 = b.y - pad, y1 = b.y + b.h + pad;
    const dx = to[0] - from[0], dy = to[1] - from[1];
    let t = 1;
    if (dx > 1e-9) t = Math.min(t, (x1 - from[0]) / dx); else if (dx < -1e-9) t = Math.min(t, (x0 - from[0]) / dx);
    if (dy > 1e-9) t = Math.min(t, (y1 - from[1]) / dy); else if (dy < -1e-9) t = Math.min(t, (y0 - from[1]) / dy);
    t = Math.max(0, Math.min(1, t));
    return [from[0] + dx * t, from[1] + dy * t];
  }
  const boxMid = (b) => [b.x + b.w * 0.5, b.y + b.h * 0.5];
  function spots(fig, box) {
    const ordered = Ink.ordered(fig);
    const stageH = (Ink.tokens && Ink.tokens.stage && Ink.tokens.stage.h) || 1080;
    return Ink.partBoxes(fig, box).map((p) => {
      const lb = p.liveBox;
      const nodeBox = (lb && lb.w > 12 && lb.h > 12) ? lb : (p.box && p.box.w > 12 && p.box.h > 12 ? p.box : null);
      if (p.mark) return { x: p.mark.x, y: p.mark.y, form: true, mark: p.mark, nodeBox };
      if (lb && lb.w > 24 && lb.h > 24) {
        if (ordered && p.box) {
          return { x: p.box.x + p.box.w / 2, y: Math.min(stageH - 80, p.box.y + p.box.h + 28), form: false, mark: null, nodeBox };
        }
        const right = lb.x + lb.w + 70 < Ink.tokens.stage.w - 180;
        return { x: right ? lb.x + lb.w + 70 : lb.x - 70, y: lb.y + lb.h / 2, form: false, mark: null, nodeBox };
      }
      if (nodeBox) return { x: nodeBox.x + nodeBox.w / 2, y: nodeBox.y + nodeBox.h / 2, form: false, mark: null, nodeBox };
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
      const allNodeBoxes = sp.filter((s) => s && s.nodeBox).map((s) => ({
        x: s.nodeBox.x - 16, y: s.nodeBox.y - 16, w: s.nodeBox.w + 32, h: s.nodeBox.h + 32,
      }));
      walk.forEach((w) => { w.spot = w.item >= 0 ? sp[w.item] : null; });
      if (!useSteps && walk.some((w) => w.spot)) walk = walk.filter((w) => w.spot);   // items: only the ones that can be pointed at
      const n = walk.length;
      // The number the readout shows at stop k: the step's own, else the form's readout, else the last one shown.
      const numAt = [];
      walk.forEach((w, k) => { numAt.push(w.num || (k ? numAt[k - 1] : null)); });
      const finalNum = c.readout || numAt[n - 1] || null;
      const st = (reveal, focus, liveP, mark) => ({ data: fig.data, params: fig.params, variant: fig.variant, computed: c, reveal, focus, liveP, t: 0, live: focus != null, role: null, mark });
      const title = fig.spec.title ? { text: fig.spec.title, hold: fig.comp === 'static' ? 'stay' : 'intro' } : null;

      function readout(S, id, a, pop) {
        if (!id || a <= 0.01) return;
        const box = sl.read, cx = box.x + box.w / 2;
        S.dim(false, () => S.hero(() => {
          if (c.readoutLabel && id === c.readout) S.math(cx, box.y + box.h * 0.27, c.readoutLabel, { size: 110, a, id: 'ro-label' });
          S.g({ x: cx, y: box.y + box.h * 0.53, scale: S.mix(0.82, 1, a) * pop, a }, () => S.withNums(c, () => S.val(id, 0, 0, { hero: true, size: 210, c: 'c3' })));
        }));
      }
      const GLOW = 0.55;   // follow-one B at a softer glow (W3-C round 2 pick)
      const fmtNum = (id) => { const nn = c.nums[id]; return nn ? Number(nn.value).toFixed(nn.dec != null ? nn.dec : 2) + (nn.unit || '') : ''; };
      // A stop with no number yet: a "?" cloud where the number will land.
      function ponder(S, a) {
        if (a <= 0.01) return;
        const box = sl.read;
        if (!box || !(Ink.fx && typeof Ink.fx.qMark === 'function')) return;
        S.dim(false, () => Ink.fx.qMark(S, box.x + box.w / 2, box.y + box.h * 0.45, 84, { style: 'cloud', c: 'c3', a }));
      }
      // The traveller: the lit wire along the real node-to-node route, a centered bead, and a clean step pill.
      function traveller(S, prevStop, currStop, nextStop, p, k, landed, timing) {
        let tail = null, head = null;
        if (prevStop) {
          if (prevStop.mark && currStop.mark) {
            tail = [prevStop.mark.x, prevStop.mark.y];
            head = [currStop.mark.x, currStop.mark.y];
          } else if (prevStop.nodeBox && currStop.nodeBox) {
            const cB = boxMid(prevStop.nodeBox), cA = boxMid(currStop.nodeBox);
            const tPt = edgeOut(prevStop.nodeBox, cB, cA, 0);
            const hPt = edgeOut(currStop.nodeBox, cA, cB, 8);
            if (Math.hypot(hPt[0] - tPt[0], hPt[1] - tPt[1]) >= 16) {
              tail = tPt; head = hPt;
            } else {
              tail = [prevStop.x, prevStop.y]; head = [currStop.x, currStop.y];
            }
          } else {
            tail = [prevStop.x, prevStop.y];
            head = [currStop.x, currStop.y];
          }
        } else if (currStop.mark) {
          head = [currStop.mark.x, currStop.mark.y];
        } else if (currStop.nodeBox) {
          const cA = boxMid(currStop.nodeBox);
          if (nextStop && nextStop.nodeBox) {
            const cN = boxMid(nextStop.nodeBox);
            head = Math.abs(cN[1] - cA[1]) > Math.abs(cN[0] - cA[0]) * 0.65
              ? [cA[0], cN[1] >= cA[1] ? currStop.nodeBox.y + currStop.nodeBox.h + 10 : currStop.nodeBox.y - 10]
              : edgeOut(currStop.nodeBox, cA, cN, 12);
          } else {
            head = [cA[0], currStop.nodeBox.y + currStop.nodeBox.h + 10];
          }
        } else {
          head = [currStop.x, currStop.y];
        }
        const x = tail ? S.mix(tail[0], head[0], p) : head[0];
        const y = tail ? S.mix(tail[1], head[1], p) : head[1];
        const moveLen = timing ? (timing.e0 - timing.s0) : 0;
        const wireLive = tail && timing ? smoothPulse(timing.t, timing.s0 + 0.1357 * moveLen, timing.e0, GLOW) : 0;
        const tokenBase = timing ? smoothStepIn(timing.t, timing.t0, 0.6 * GLOW) : 0;
        const tokenBoost = tail && timing && timing.t >= timing.t0 + 1.4 ? smoothPulse(timing.t, timing.s0, timing.e0, 0.4 * GLOW) : 0;
        const tokenLive = Math.min(GLOW, tokenBase + tokenBoost);
        const tagLive = tail && timing ? smoothPulse(timing.t, timing.s0 + 0.2321 * moveLen, timing.e0, 0.6 * GLOW) : 0;
        S.dim(false, () => S.g({ reg: true }, () => {
          if (tail && p > 0.01 && p < 1) {
            S.g(wireLive > 0.002 ? { live: wireLive, _focusGroup: 'id:wire' } : {}, () => S.path([tail, [x, y]], { c: 'c3', w: 'hero', wobble: 0, id: 'wire' }));
          }
          if (typeof S.pip === 'function') {
            S.g(tokenLive > 0.002 ? { live: tokenLive, _focusGroup: 'id:token' } : {}, () => S.pip(x, y, 14, { c: 'c3', seed: 52, id: 'token' }));
          } else {
            S.circle(x, y, 14, { c: 'c3', fc: 'c3', fill: 'crayon', w: 3, id: 'token' });
          }
          const id = walk[k].num;
          const txt = id ? fmtNum(id) : `${k + 1}/${n}`;
          if (typeof S.tag === 'function' && (tail ? p > 0.05 : true)) {
            const sz = Math.max(40, ctx.minFont);
            const pillW = Math.max(sz * 1.6, txt.length * 0.62 * sz + 44), pillH = sz + 22;
            const within = { x: sl.hero.x + 16, y: sl.hero.y + 8, w: sl.hero.w - 32, h: sl.hero.h - 24 };
            let px, py, drawLeader = true;
            if (!tail && currStop.nodeBox && currStop.nodeBox.y - pillH - 10 >= within.y) {
              px = S.clamp(boxMid(currStop.nodeBox)[0], within.x + pillW / 2, within.x + within.w - pillW / 2);
              py = currStop.nodeBox.y - pillH / 2 - 10;
              drawLeader = false;
            } else {
              const vec = tail
                ? [head[0] - tail[0], head[1] - tail[1]]
                : (nextStop && nextStop.nodeBox && currStop.nodeBox ? [boxMid(nextStop.nodeBox)[0] - boxMid(currStop.nodeBox)[0], boxMid(nextStop.nodeBox)[1] - boxMid(currStop.nodeBox)[1]] : [1, 0]);
              const dirs = Math.abs(vec[1]) > Math.abs(vec[0]) * 0.45
                ? (vec[0] < 0 ? [[0.94, 0.34], [1, 0], [0.7, 0.7], [-1, 0], [0, -1]] : [[-0.94, 0.34], [-1, 0], [-0.7, 0.7], [1, 0], [0, -1]])
                : [[0, -1], [0, 1], [1, 0], [-1, 0]];
              const found = typeof Ink.spot === 'function' ? Ink.spot({
                at: [x, y], w: pillW, h: pillH, dirs, r: Math.max(pillW * 0.52 + 28, 66), gap: 10,
                lines: tail ? [[tail[0], tail[1], head[0], head[1]]] : [],
                boxes: allNodeBoxes, within,
              }) : null;
              px = found ? found[0] : S.clamp(x + dirs[0][0] * 72, within.x + pillW / 2, within.x + within.w - pillW / 2);
              py = found ? found[1] : S.clamp(y + dirs[0][1] * 60, within.y + pillH / 2, within.y + within.h - pillH / 2);
            }
            if (drawLeader) {
              const lx = S.clamp(x + (px - x) * 0.5, px - pillW * 0.48, px + pillW * 0.48);
              const ly = S.clamp(y + (py - y) * 0.5, py - pillH * 0.48, py + pillH * 0.48);
              if (Math.hypot(lx - x, ly - y) > 20) S.line(x, y, lx, ly, { c: 'c3', w: 'guide' });
            }
            S.tag(px, py, txt, {
              c: 'c3',
              size: sz,
              ...(tagLive > 0.002 ? { live: tagLive, _focusGroup: 'id:fo-tag' } : {}),
              preserveCase: true,
              _kind: id ? 'tag' : 'counter',
            });
          }
          if (landed > 0.01 && landed < 1 && tail && Ink.fx && typeof Ink.fx.run === 'function') Ink.fx.run(S, 'pulse', { at: [x, y] }, landed, { c: 'c3', r: 30, a: 0.8 });
        }));
      }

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
                if (w.spot.form) S.g({ reg: true }, () => Ink.badge(S, k + 1, w.spot.x, w.spot.y, Math.max(40, ctx.minFont)));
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
          const liveP = walking ? smoothPulse(t, tk(k), tk(k + 1)) : 0;
          Ink.formIn(S, fig, sl.hero, st(S.tw(t, tDraw[0], tDraw[1], 'lin'), liveP > 0.002 ? walk[k].focus : null, liveP, null));
          if (k >= 0) {
            // The token: fades in at the first stop, then travels; it waits where a stop has no place. A figure whose
            // arrows already show the order gets none: the focused part's highlight is the stop.
            const at = (j) => { for (let i = j; i >= 0; i--) if (walk[i].spot) return walk[i].spot; return null; };
            const atNext = (j) => { for (let i = j; i < n; i++) if (walk[i].spot) return walk[i].spot; return null; };
            const a = ordered ? null : at(k), b = k ? at(k - 1) : null, nxS = k + 1 < n ? atNext(k + 1) : null;
            if (a) S.g({ a: b ? 1 : S.enter(t, tk(0), M.move) }, () => traveller(S, b, a, nxS, S.tw(t, tk(k), tk(k) + M.move, 'io'), k, S.tw(t, tk(k) + M.move, tk(k) + M.move + 0.8), { t, t0: tk(0), s0: tk(k), e0: tk(k) + M.move }));
          }
          const done = t >= tk(n);                      // walk over: show the result (e.g. the yield), not the last stop's value
          // The readout holds the old stop's number while the bead travels and swaps on arrival.
          const arriving = !done && k > 0 && t < tk(k) + M.move;
          const id = done ? finalNum : k < 0 ? numAt[0] : arriving ? numAt[k - 1] : numAt[k];
          const changed = done ? finalNum !== numAt[n - 1] : k > 0 && !arriving && numAt[k] !== numAt[k - 1] && Boolean(numAt[k]);
          const t0 = done ? tk(n) : tk(k) + M.move;
          const pop = changed ? 1 + 0.06 * Math.sin(Math.PI * S.tw(t, t0, t0 + 0.35)) : 1;
          const ra = S.tw(t, tDraw[1], tDraw[1] + M.enter, 'back');
          if (id) readout(S, id, ra, pop); else if (hasNum) ponder(S, Math.min(1, ra));
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
