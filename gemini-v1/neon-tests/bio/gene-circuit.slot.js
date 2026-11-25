// Genetic toggle switch (V3): mutual repression with a saddle-node fold.
// Top: two gene cassettes (promoter bent-arrow + gene box + protein tank filled to its level); each
// repressor blocks the other with an Ink.micro.bluntArrow in its own colour (width/alpha = amount);
// the inducer arrow is c4 like the dial. Bottom: steady state A*(u) on registered axes: OFF branch c1,
// unstable middle dashed, ON branch c3, fold u_c dashed c2, live operating point with a c4 ring.
// Flat solid tints only (zero tone/dots/hatch/shade). Ink.micro is used when loaded (fig.html) and
// replaced by plain S pens when it is not (page bundle).
(function (global) {
  'use strict';
  const Ink = global.Ink;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // ---------- local pen kit (Ink.micro first, plain S fallback) ----------
  function kit(S, box) {
    const MI = Ink.micro || null;
    const has = (k) => Boolean(MI && typeof MI[k] === 'function');
    const PX = { fine: 2, mark: 5, guide: 3, hair: 1.25 };
    return {
      scoped(fn) {
        // engine reset() keeps S._microOcc between frames: give this slot a fresh map per draw.
        if (!has('beginFrame')) return fn();
        const saved = S._microOcc;
        MI.beginFrame(S, { within: { x: box.x, y: box.y, w: box.w, h: box.h } });
        try { return fn(); } finally { S._microOcc = saved; }
      },
      blunt(pts, o) {
        if (has('bluntArrow')) return MI.bluntArrow(S, pts, o);
        const e = pts[pts.length - 1], p = pts[pts.length - 2];
        const L = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1, nx = -(e[1] - p[1]) / L, ny = (e[0] - p[0]) / L, b = o.bar || 10;
        S.g({ reg: true }, () => {
          S.path(pts, { c: o.c, w: PX[o.w] || 2, a: o.a, wobble: 0 });
          S.line(e[0] - nx * b, e[1] - ny * b, e[0] + nx * b, e[1] + ny * b, { c: o.c, w: PX[o.barW] || 5, a: o.a, wobble: 0 });
        });
        return null;
      },
      axis(cfg) {
        if (has('axisPro')) return MI.axisPro(S, cfg);
        const { x, y, w, h, xr, yr } = cfg;
        const px = (v) => x + ((v - xr[0]) / (xr[1] - xr[0])) * w;
        const py = (v) => y + h - ((v - yr[0]) / (yr[1] - yr[0])) * h;
        S.g({ reg: true, a: cfg.a }, () => {
          S.line(x, y + h, x + w, y + h, { c: 'ink', w: 3, wobble: 0 });
          S.line(x, y + h, x, y, { c: 'ink', w: 3, wobble: 0 });
          for (const v of cfg.xt) {
            S.line(px(v), y + h - 7, px(v), y + h + 9, { c: 'ink', w: 2, wobble: 0 });
            S.label(px(v), y + h + 28, String(v), { size: cfg.tickSize, c: 'mute', font: 'num', preserveCase: true });
          }
          for (const v of cfg.yt) {
            S.line(x - 9, py(v), x + 7, py(v), { c: 'ink', w: 2, wobble: 0 });
            S.label(x - 16, py(v), String(v), { size: cfg.tickSize, c: 'mute', font: 'num', anchor: 'end', preserveCase: true });
          }
          if (cfg.xl) S.math(x + w + 22, y + h, cfg.xl, { size: cfg.tickSize, c: 'ink', anchor: 'start' });
          if (cfg.yl) S.math(x, y - 28, cfg.yl, { size: cfg.tickSize, c: 'ink' });
        });
        return { px, py };
      },
      point(x, y, o) {
        if (has('dataPoint')) return MI.dataPoint(S, x, y, o);
        S.g({ reg: true }, () => {
          S.dot(x, y, o.r, { c: 'ink', fc: o.c, fill: 'solid', w: 2, a: o.a });
          if (o.selected) S.circle(x, y, 16, { c: o.selectC || 'c3', w: 3, fill: null, a: o.a, wobble: 0, overshoot: 0 });
        });
        return null;
      },
      label(text, x, y, o) {
        if (has('label')) return MI.label(S, text, [x, y], o);
        return S.label(x, y, text, { size: o.size, c: o.c, a: o.a, anchor: o.anchor || 'middle', font: o.font, preserveCase: true });
      },
      reserveBox(b) { if (has('reserveBox')) MI.reserveBox(S, b); },
    };
  }

  Ink.slot('gene-circuit', {
    params: {
      u: { min: 0, max: 1.5, default: 0, dec: 2 },
    },
    schema: {
      type: 'object',
      req: {
        alpha: { type: 'number', min: 2.5, max: 6.0 },
        n: { type: 'number', min: 2, max: 5, int: true },
      },
    },
    compute(data, params) {
      const alpha = Number(data.alpha);
      const n = Number(data.n);
      const u = Number(params.u);
  
      // Steady-state implicit map: B(A) = alpha / (1 + A^n), u(A) = A - alpha / (1 + B(A)^n).
      const BOfA = (a) => alpha / (1 + Math.pow(Math.max(0, a), n));
      const uOfA = (a) => {
        const b = BOfA(a);
        return a - alpha / (1 + Math.pow(b, n));
      };
  
      // Locate the lower saddle-node fold (local maximum of u(A) on the lower branch)
      // and the upper saddle-node fold (local minimum of u(A) on the unstable/upper boundary).
      const aMax = alpha + 1.65;
      const N = 400;
      let aFoldLo = 0.05, uCrit = -Infinity;
      let prevU = uOfA(0.01);
      let foundLo = false;
      for (let i = 1; i <= N; i++) {
        const a = 0.01 + (aMax - 0.01) * (i / N);
        const uv = uOfA(a);
        if (!foundLo) {
          if (uv >= uCrit) {
            uCrit = uv;
            aFoldLo = a;
          } else if (uv < prevU - 1e-6) {
            foundLo = true;
          }
        }
        prevU = uv;
      }
  
      // Refine uCrit by ternary search around aFoldLo.
      let loT = Math.max(0.01, aFoldLo - 0.08);
      let hiT = Math.min(aMax, aFoldLo + 0.08);
      for (let k = 0; k < 28; k++) {
        const m1 = loT + (hiT - loT) / 3;
        const m2 = hiT - (hiT - loT) / 3;
        if (uOfA(m1) < uOfA(m2)) loT = m1;
        else hiT = m2;
      }
      aFoldLo = (loT + hiT) / 2;
      uCrit = uOfA(aFoldLo);
  
      // Find the upper fold minimum (for A > aFoldLo).
      let aFoldHi = aFoldLo + 0.1, uFoldHi = uCrit;
      for (let i = 1; i <= N; i++) {
        const a = aFoldLo + (aMax - aFoldLo) * (i / N);
        const uv = uOfA(a);
        if (uv <= uFoldHi) {
          uFoldHi = uv;
          aFoldHi = a;
        }
      }
  
      const broken = u > uCrit;
  
      // Solve u(A) = u on the active branch (lower branch while u <= uCrit, upper branch once broken).
      let aSol;
      if (!broken) {
        let lo = 0.0, hi = aFoldLo;
        for (let k = 0; k < 40; k++) {
          const mid = (lo + hi) / 2;
          if (uOfA(mid) < u) lo = mid;
          else hi = mid;
        }
        aSol = (lo + hi) / 2;
      } else {
        let lo = aFoldHi, hi = alpha + u + 0.5;
        for (let k = 0; k < 40; k++) {
          const mid = (lo + hi) / 2;
          if (uOfA(mid) < u) lo = mid;
          else hi = mid;
        }
        aSol = (lo + hi) / 2;
      }
      const bSol = BOfA(aSol);
  
      // Upper-branch landing point right at uCrit (for drawing the bifurcation jump arrow).
      let loJ = aFoldHi, hiJ = alpha + uCrit + 0.5;
      for (let k = 0; k < 36; k++) {
        const mid = (loJ + hiJ) / 2;
        if (uOfA(mid) < uCrit) loJ = mid;
        else hiJ = mid;
      }
      const aJumpHi = (loJ + hiJ) / 2;
  
      return {
        nums: {
          exprA: { value: aSol, dec: 2, unit: '', shown: true },
          exprB: { value: bSol, dec: 2, unit: '', shown: true },
        },
        readout: 'exprA',
        readoutLabel: '\\ca{A^*}',
        steps: [],
        broken,
        items: [],
        meta: { alpha, n, u, uCrit, aFoldLo, aFoldHi, aJumpHi, aSol, bSol },
      };
    },
    draw(S, box, fig, state) {
      const m = state.computed.meta;
      const broken = Boolean(state.computed.broken);
      const ctx = (fig && fig.ctx) || {};
      const fs = Math.max(36, ctx.minFont || 34);
      const rev = state.reveal != null ? state.reveal : 1;
      const compact = box.w < 640;
      const K = kit(S, box);

      const pTop = clamp01(rev * 2.2);
      const pCurve = clamp01((rev - 0.3) * 2.4);
      const pPt = clamp01((rev - 0.55) * 2.6);

      const uMaxPlot = 1.5;
      const aMaxPlot = Math.ceil(m.alpha + uMaxPlot + 0.3); // headroom: the ON point never sits on the top edge
      const lvA = clamp01(m.aSol / aMaxPlot);
      const lvB = clamp01(m.bSol / aMaxPlot);
      const colA = broken ? 'c3' : 'c1';   // LacI: c1 while OFF, c3 once flipped ON
      const colB = 'c2';                   // TetR

      // ---- Top zone: the toggle circuit (inducer -> LacI; LacI --| TetR; TetR --| LacI) ----
      const gh = compact ? 56 : 70;                  // gene box height
      const gap = compact ? 132 : 176;               // room for the two repression arcs
      const lead = compact ? 84 : 104;               // room for the inducer arrow
      const gw = Math.max(110, (box.w - lead - 18 - gap) / 2);
      const ax0 = box.x + lead, bx0 = ax0 + gw + gap;
      const labelY = box.y + fs * 0.62;
      const by = labelY + fs * 0.62 + 30;
      const valY = by + gh + fs * 0.78 + 8;

      K.scoped(() => {
        // Gene cassettes: promoter bent-arrow + gene box + protein "tank" filled to its level.
        const cassette = (x, level, col) => {
          S.g({ reg: true, a: pTop }, () => {
            S.rect(x, by, gw, gh, { c: 'ink', fc: 'paper', fill: 'solid', fillAlpha: 1, w: 2.5, r: 10, wobble: 0 });
            const inner = gw - 16;
            if (level > 0.004) {
              S.rect(x + 8, by + 8, Math.max(6, inner * level), gh - 16, { c: col, fc: col, fill: 'solid', fillAlpha: 0.55, w: 0, r: 6, wobble: 0 });
            }
            // promoter: short stem up from the box, then a right-pointing bent arrow
            const px = x + 16, pTopY = by - 22;
            S.line(px, by, px, pTopY, { c: 'ink', w: 2.5, wobble: 0 });
            S.arrow(px, pTopY, px + 30, pTopY, { c: 'ink', w: 2.5, wobble: 0 });
          });
          K.reserveBox({ x, y: by - 24, w: gw, h: gh + 24 });
        };
        cassette(ax0, lvA, colA);
        cassette(bx0, lvB, colB);

        // Repression arcs live in the gap: the repressor's colour, width + alpha = how much of it.
        const arc = (x0, y0, x1, y1, bow, strength, col) => {
          const pts = [];
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + bow;
          for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            pts.push([(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1]);
          }
          pts.push([x1 + Math.sign(x1 - x0) * 12, y1]); // flat last leg: the blunt bar stands upright
          const a = pTop * (0.3 + 0.7 * strength);
          K.blunt(pts, { c: col, w: strength > 0.45 ? 'mark' : 'fine', barW: 'mark', bar: 14, a });
        };
        const xa = ax0 + gw, xb = bx0;
        arc(xa + 8, by + gh * 0.28, xb - 22, by + gh * 0.28, -gh * 0.95, lvA, colA);   // LacI --| TetR
        arc(xb - 8, by + gh * 0.72, xa + 22, by + gh * 0.72, gh * 0.95, lvB, colB);    // TetR --| LacI

        // Inducer u (c4 = the dial) pushes LacI; thicker as u grows.
        const uK = clamp01(m.u / uMaxPlot);
        S.g({ reg: true }, () => S.arrow(box.x + 10, by + gh / 2, ax0 - 12, by + gh / 2, {
          c: 'c4', w: 2.5 + 4 * uK, a: pTop * (0.45 + 0.55 * uK), wobble: 0,
        }));

        // Names above, live levels below (S.val), each centred on its own cassette.
        K.label('LACI', ax0 + gw / 2, labelY, { size: fs, c: colA, font: 'label', fixed: true, a: pTop });
        K.label('TETR', bx0 + gw / 2, labelY, { size: fs, c: colB, font: 'label', fixed: true, a: pTop });
        S.withNums(state.computed, () => {
          S.val('exprA', ax0 + gw / 2, valY, { size: fs, c: colA, anchor: 'middle', a: pTop });
          S.val('exprB', bx0 + gw / 2, valY, { size: fs, c: colB, anchor: 'middle', a: pTop });
        });

        // ---- Bottom zone: steady state A*(u) with the fold (registered axisPro) ----
        const axX = box.x + 78;
        const axY = valY + fs * 0.6 + 64;
        const axW = box.w - 78 - 70;
        const axH = Math.max(96, box.y + box.h - axY - 62);
        const ax = K.axis({
          x: axX, y: axY, w: axW, h: axH,
          xr: [0, uMaxPlot], yr: [0, aMaxPlot],
          xt: [0, 0.5, 1, 1.5], yt: [0, 2, 4, 6, 8].filter((v) => v <= aMaxPlot), tickSize: 34, c: 'ink', a: pCurve,
          xl: 'u', xMath: true, xlAtEnd: true, yl: 'A^*', yMath: true,
        });

        const BOfA = (a) => m.alpha / (1 + Math.pow(Math.max(0, a), m.n));
        const uOfA = (a) => a - m.alpha / (1 + Math.pow(BOfA(a), m.n));
        const branch = (a0, a1, steps) => {
          // sample A, map to u, and clip the branch exactly at u = uMaxPlot (no gap before the right edge)
          const pts = [];
          let prev = null;
          for (let i = 0; i <= steps; i++) {
            const a = a0 + (a1 - a0) * (i / steps);
            const uv = uOfA(a);
            const inside = uv >= 0 && uv <= uMaxPlot && a >= 0 && a <= aMaxPlot;
            if (inside) pts.push([ax.px(uv), ax.py(a)]);
            else if (prev && prev.inside && uv > uMaxPlot) {
              const t = (uMaxPlot - prev.uv) / ((uv - prev.uv) || 1);
              pts.push([ax.px(uMaxPlot), ax.py(prev.a + (a - prev.a) * t)]);
            }
            prev = { a, uv, inside };
          }
          return pts;
        };
        const lowPts = branch(0, m.aFoldLo, 36);
        const midPts = branch(m.aFoldLo, m.aFoldHi, 28);
        const hiPts = branch(m.aFoldHi, aMaxPlot, 40);
        const xCrit = ax.px(m.uCrit);
        S.g({ reg: true, a: pCurve }, () => {
          // fold threshold u_c (c2 dashed), then OFF branch (c1), unstable middle (mute), ON branch (c3)
          S.line(xCrit, ax.py(0), xCrit, ax.py(aMaxPlot), { c: 'c2', w: 2.5, dash: '10 8', a: 0.8, wobble: 0 });
          if (lowPts.length > 1) S.path(lowPts, { c: 'c1', w: 5, wobble: 0, draw: pCurve });
          if (midPts.length > 1) S.path(midPts, { c: 'mute', w: 3, dash: '8 7', wobble: 0 });
          if (hiPts.length > 1) S.path(hiPts, { c: 'c3', w: 5, wobble: 0, draw: pCurve });
          if (broken) {
            S.arrow(xCrit, ax.py(m.aFoldLo) - 10, xCrit, ax.py(m.aJumpHi) + 14, { c: 'c3', w: 3, wobble: 0 });
          }
        });

        // Live operating point: rides the curve as the dial turns (c4 selection ring = the dial).
        if (pPt > 0.01) {
          const cx = ax.px(m.u), cy = ax.py(m.aSol);
          S.g({ reg: true }, () => S.line(cx, ax.py(0), cx, cy + 16, { c: 'c4', w: 2, dash: '6 6', a: 0.75 * pPt, wobble: 0 }));
          K.point(cx, cy, { r: 9, c: colA, selected: true, selectC: 'c4', a: pPt });
        }
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
