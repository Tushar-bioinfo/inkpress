(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  // phasePortrait (W4-A V5 · Option A "calm quiver"): grounded S.plotBox cards, a sparse 10x4 tanh-balanced quiver
  // on a calm paper wash, nullcline key row (stacked KaTeX \dot{v}=0 / \dot{w}=0 + I=0 ghost) above the plane,
  // v-nullcline solid hero / w-nullcline dashed, orbit + chevrons, fixed point, and a v(t) trace card below linked
  // by lit end pips. mode 'toggle' draws the LacI/TetR plane used as the toggleSwitch inset.

  const M = () => Ink.micro;
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const REG = { wobble: 0, off: false, reg: true };
  const FHN = { a: 0.7, b: 0.8, tau: 12.5 };
  const XR = [-2.2, 2.2], YR = [-0.8, 1.8];
  const DEFAULT_PARTS = ['plane', 'quiver', 'nullclines', 'trajectory', 'trace'];
  const FHN_LABELS = { x: 'v', y: 'w', t: 't', driver: 'I', vNull: '\\dot{v}=0', wNull: '\\dot{w}=0' };
  const TOGGLE_LABELS = { x: 'LacI', y: 'TetR', t: 't', driver: 'u', vNull: '\\dot{x}=0', wNull: '\\dot{y}=0' };

  const fhnRhs = (v, w, I) => [v - (v * v * v) / 3 - w + I, (v + FHN.a - FHN.b * w) / FHN.tau];

  function findFhnFixedPoint(I) {
    const fn = (v) => v - (v * v * v) / 3 + I - (v + FHN.a) / FHN.b;
    let lo = -2.5, hi = 2.5;
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) * 0.5; if (fn(mid) > 0) lo = mid; else hi = mid; }
    const v = (lo + hi) * 0.5, trace = (1 - v * v) - FHN.b / FHN.tau;
    return { v, w: (v + FHN.a) / FHN.b, trace, kind: trace > 0 ? 'unstable' : 'stable', bistableOsc: trace > 0 };
  }

  function simulateFhn(I, v0, w0, steps, dt) {
    const pts = [];
    let v = v0, w = w0;
    for (let i = 0; i <= steps; i++) {
      pts.push({ t: i * dt, v, w });
      const k1 = fhnRhs(v, w, I), k2 = fhnRhs(v + 0.5 * dt * k1[0], w + 0.5 * dt * k1[1], I);
      const k3 = fhnRhs(v + 0.5 * dt * k2[0], w + 0.5 * dt * k2[1], I), k4 = fhnRhs(v + dt * k3[0], w + dt * k3[1], I);
      v += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      w += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    }
    return pts;
  }

  const TG = { b0: 0.2, a1: 5.2, a2: 2.2, n: 3 };
  const toggleRhs = (x, y, u) => [
    TG.b0 + TG.a1 / (1 + Math.pow(Math.max(0, y), TG.n)) - x,
    TG.b0 + TG.a2 / (1 + Math.pow(Math.max(0, x) / (1 + Math.max(0, u)), TG.n)) - y,
  ];
  function findToggleEquilibria(u) {
    const f = (y) => { const x = TG.b0 + TG.a1 / (1 + Math.pow(y, TG.n)); return TG.b0 + TG.a2 / (1 + Math.pow(x / (1 + u), TG.n)) - y; };
    const roots = [];
    let py = 0.05, pf = f(py);
    for (let y = 0.08; y <= 3.0; y += 0.03) {
      const val = f(y);
      if (pf * val <= 0) {
        let lo = py, hi = y;
        for (let k = 0; k < 30; k++) { const mid = (lo + hi) * 0.5; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; }
        const yr = (lo + hi) * 0.5, slope = (f(yr + 1e-4) - f(yr - 1e-4)) / 2e-4;
        roots.push({ x: TG.b0 + TG.a1 / (1 + Math.pow(yr, TG.n)), y: yr, kind: slope < 0 ? 'stable' : 'saddle' });
      }
      py = y; pf = val;
    }
    return roots;
  }

  // ---------- stage-safe wrappers (the Node mock recorder has no riso primitives) ----------
  const fnOf = (S, k) => S && typeof S[k] === 'function';
  const dark = (S) => Boolean(S && S.pal && S.pal.dark);
  const keep = (S, fn) => S.g({ dim: false }, fn);
  function plotBoxX(S, x, y, w, h, o) {
    if (fnOf(S, 'plotBox')) return S.plotBox(x, y, w, h, o);
    M().withReg(S, () => M().rectSharp(S, x, y, w, h, { c: 'ink', fc: 'paper', fill: 'solid', fillAlpha: 1, w: M().w(S, 'guide') }));
    return { x, y, w, h };
  }
  function pipX(S, x, y, r, o) {
    if (fnOf(S, 'pip')) return S.pip(x, y, r, o);
    S.dot(x, y, r, { c: o.lc || 'ink', fc: o.filled === false ? 'paper' : (o.c || 'ink'), fill: 'solid', w: 1.5, a: o.a });
  }
  function glow(S, cx, cy, r, tok) {
    if (fnOf(S, 'focusGlow')) S.focusGlow({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, r }, { tok, live: 1 });
  }
  // calm paper wash behind a plane so the card texture never competes with the field
  function calm(S, b, padL, padB) {
    M().withReg(S, () => M().rectSharp(S, b.x - padL, b.y - 26, b.w + padL + 60, b.h + 26 + padB, { c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: dark(S) ? 0.78 : 0.9, w: 0 }));
  }
  function chevron(S, pts, idx, size, c) {
    const i0 = Math.max(0, idx - 2), i1 = Math.min(pts.length - 1, idx + 2);
    const dx = pts[i1][0] - pts[i0][0], dy = pts[i1][1] - pts[i0][1], len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len, [x, y] = pts[idx];
    M().withReg(S, () => S.poly([[x + ux * size, y + uy * size], [x - ux * size * 0.6 - uy * size * 0.75, y - uy * size * 0.6 + ux * size * 0.75], [x - ux * size * 0.2, y - uy * size * 0.2], [x - ux * size * 0.6 + uy * size * 0.75, y - uy * size * 0.6 - ux * size * 0.75]], Object.assign({ sharp: true, c, fc: c, fill: 'solid', w: 0 }, REG)));
  }
  // tanh-balanced unit field: true direction, length 0.45..1 so slow regions still read and fast ones never shout
  function balanced(rhsPx, ref) {
    return (uu, vv) => {
      const [X, Y] = rhsPx(uu, vv), mg = Math.hypot(X, Y);
      if (!(mg > 1e-9)) return [0, 0];
      const g = 0.45 + 0.55 * Math.tanh(mg / Math.max(1e-6, ref));
      return [(X / mg) * g, (Y / mg) * g];
    };
  }
  function resolveParts(p) {
    const set = new Set(Array.isArray(p.parts) ? p.parts : DEFAULT_PARTS);
    if (p.showTrace === false) set.delete('trace');
    if (p.showQuiver === false) set.delete('quiver');
    return set;
  }

  // ---------- toggle mode: LacI vs TetR plane (toggleSwitch inset) ----------
  function drawToggle(S, box, p, ctx, L, has) {
    const m = M(), lod = ctx.lod, isS = lod === 's', mute = ctx.mute;
    const colLac = ctx.palette.opposer, colTet = ctx.palette.subject, colAns = ctx.palette.answer, colCtrl = ctx.palette.control;
    const u = clamp(p.u != null ? Number(p.u) : 1.0, 0, 2.5), eqs = findToggleEquilibria(u);
    if (has('plane') && p.card !== false) plotBoxX(S, box.x, box.y, box.w, box.h, { seed: 25 });
    const padL = isS ? 12 : 96, padT = isS ? 12 : 70, padR = isS ? 12 : 54, padB = isS ? 12 : 110;
    const ax = m.axisPro(S, {
      x: box.x + padL, y: box.y + padT, w: box.w - padL - padR, h: box.h - padT - padB, xr: [0, 5.6], yr: [0, 2.8], xt: [], yt: [],
      xl: isS ? '' : L.x, yl: isS ? '' : L.y, xlOffset: 50, ylDx: -6, ylDy: 34, ylAnchor: 'start', mute: mute || isS,
    });
    const plane = { x: ax.x, y: ax.y, w: ax.w, h: ax.h };
    if (has('quiver') && !isS) {
      const pxX = ax.w / 5.6, pxY = ax.h / 2.8;
      m.quiver(S, plane, balanced((uu, vv) => { const [dx, dy] = toggleRhs(uu * 5.6, (1 - vv) * 2.8, u); return [dx * pxX, -dy * pxY]; }, Math.min(pxX, pxY)), { cols: 6, rows: 4, maxSpeed: 1, maxFrac: 0.5, a: 0.55, w: 2 });
    }
    if (has('nullclines')) {
      const n1 = [], n2 = [];
      for (let i = 0; i <= 64; i++) {
        const yv = 0.05 + (2.7 * i) / 64;
        n1.push([ax.px(0.2 + 5.2 / (1 + Math.pow(yv, 3))), ax.py(yv)]);
        const x2 = (5.5 * i) / 64;
        n2.push([ax.px(x2), ax.py(0.2 + 2.2 / (1 + Math.pow(x2 / (1 + u), 3)))]);
      }
      S.clip(plane, () => m.withReg(S, () => {
        S.path(n1, Object.assign({ c: colLac, w: isS ? 2.6 : 3.6 }, REG));
        S.path(n2, Object.assign({ c: colTet, w: isS ? 2.6 : 3.6, dash: [10, 6] }, REG));
      }));
    }
    const stable = eqs.filter((e) => e.kind === 'stable').sort((a, b) => a.y - b.y);
    const sel = p.branch === 'high' ? stable[stable.length - 1] : (p.branch === 'low' ? stable[0] : null);
    const r = isS ? 5 : 8;
    eqs.forEach((e) => m.fixedPoint(S, ax.px(e.x), ax.py(e.y), e.kind, { c: e.kind === 'stable' ? (sel && e !== sel ? 'mute' : colAns) : colCtrl, r }));
    if (sel) glow(S, ax.px(sel.x), ax.py(sel.y), 18, colAns);
    const fpEq = sel || eqs[0];
    const parts = {
      plane, vNullcline: plane, wNullcline: plane, quiver: plane, trajectory: plane, trace: plane, driver: plane,
      fixedPoint: fpEq ? { cx: ax.px(fpEq.x), cy: ax.py(fpEq.y), r: 16, x: ax.px(fpEq.x) - 16, y: ax.py(fpEq.y) - 16, w: 32, h: 32 } : plane,
    };
    return { parts, readouts: { mode: 'toggle', u, equilibria: eqs, selected: sel } };
  }

  // ---------- FitzHugh-Nagumo plane ----------
  function fhnPlane(S, b, I, ctx, has, o) {
    const m = M(), L = o.L, fp = findFhnFixedPoint(I), colV = ctx.palette.subject, colW = ctx.palette.control, colAns = ctx.palette.answer;
    const isL = ctx.lod === 'l', isS = ctx.lod === 's';
    const ax = m.axisPro(S, {
      tickC: 'ink', axisW: isS ? 'guide' : 3, x: b.x, y: b.y, w: b.w, h: b.h, xr: XR, yr: YR,
      xt: isL ? [-2, -1, 0, 1, 2] : [], yt: isL ? [0, 1] : [], xFmt: (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(0),
      xl: isS ? '' : L.x, yl: isS ? '' : L.y, xlAtEnd: true, xlEndGap: 20, ylLeftOfAxis: true, ylLeftGap: isL ? 54 : 30, mute: ctx.mute || isS,
    });
    const plane = { x: ax.x, y: ax.y, w: ax.w, h: ax.h };
    if (has('quiver') && !isS) {
      const pxV = ax.w / 4.4, pxW = ax.h / 2.6;
      m.quiver(S, plane, balanced((uu, vv) => { const [dv, dw] = fhnRhs(XR[0] + uu * 4.4, YR[0] + (1 - vv) * 2.6, I); return [dv * pxV, -dw * pxW]; }, pxV * 0.6),
        { cols: isL ? 10 : 7, rows: isL ? 4 : 3, maxSpeed: 1, maxFrac: 0.5, a: 0.6, w: 2.6 });
    }
    const traj = simulateFhn(I, -1.0, -0.35, 360, 0.25), orbit = traj.slice(40).map((q) => [ax.px(q.v), ax.py(q.w)]);
    const vNull = (v) => v - (v * v * v) / 3 + I, wNull = (v) => (v + FHN.a) / FHN.b;
    const hw = isS ? 0.55 : 1;
    S.clip(plane, () => {
      if (has('nullclines') && !isS) ax.curve((v) => v - (v * v * v) / 3, { c: 'mute', w: 3, dash: [5, 8], a: 0.75 });
      keep(S, () => {
        if (has('nullclines')) {
          if (!isS) ax.curve(wNull, { c: 'paper', w: 10, a: 0.85 });
          ax.curve(wNull, { c: colW, w: 5.5 * hw, dash: isS ? [8, 6] : [14, 8] });
          if (!isS) ax.curve(vNull, { c: 'paper', w: 13, a: 0.85 });
          ax.curve(vNull, { c: colV, w: 7.5 * hw });
        }
        if (has('trajectory')) {
          M().withReg(S, () => S.path(isS ? orbit.slice(80) : orbit, Object.assign({ c: 'ink', w: isS ? 3 : 5 }, REG)));
          if (!isS) for (const k of [14, 60, 118]) if (k < orbit.length) chevron(S, orbit, k, isL ? 17 : 13, 'ink');
        }
      });
    });
    keep(S, () => m.fixedPoint(S, ax.px(fp.v), ax.py(fp.w), fp.kind, { c: colAns, r: isS ? 6 : (isL ? 13 : 10) }));
    return { ax, plane, traj, orbit, fp, vNull, wNull };
  }

  Ink.comp.define('phasePortrait', {
    domain: 'bio',
    tags: ['dynamical-systems', 'ode', 'phase-plane', 'fitzhugh-nagumo', 'bifurcation'],
    summary: 'FitzHugh-Nagumo phase plane, calm V5 card: sparse balanced quiver, nullcline key row, I=0 ghost, orbit with chevrons, fixed point, v(t) trace card linked by lit end pips; toggle mode for gene switches.',
    driverParam: 'I',
    params: {
      mode: 'string', I: 'number', u: 'number', branch: 'string', showTrace: 'bool', showQuiver: 'bool',
      labels: 'object', parts: 'array', card: 'bool',
    },
    defaults: { mode: 'fhn', I: 0.45, u: 1.0, showTrace: true, showQuiver: true, card: true },
    states: {
      rest: { I: 0.12 },
      bifurcation: { I: 0.34 },
      spiking: { I: 0.55 },
      toggle: { mode: 'toggle', u: 1.0, showTrace: false },
    },
    minBox: { s: { w: 140, h: 140 }, m: { w: 300, h: 300 }, l: { w: 820, h: 620 } },
    parts: ['plane', 'vNullcline', 'wNullcline', 'quiver', 'fixedPoint', 'trajectory', 'trace', 'driver'],
    recompute(p) {
      if (p.mode === 'toggle') {
        const u = clamp(p.u != null ? Number(p.u) : 1.0, 0, 2.5);
        return { mode: 'toggle', u, equilibria: findToggleEquilibria(u) };
      }
      const I = p.I != null ? Number(p.I) : 0.45, fp = findFhnFixedPoint(I), traj = simulateFhn(I, -1.0, -0.35, 360, 0.25);
      return { mode: 'fhn', I, fixedPoint: fp, oscillating: fp.kind === 'unstable', vEnd: traj[traj.length - 1].v, wEnd: traj[traj.length - 1].w };
    },
    draw(S, box, p, ctx) {
      const on = resolveParts(p), has = (k) => on.has(k);
      const userL = p.labels && typeof p.labels === 'object' ? p.labels : {};
      if (p.mode === 'toggle') return drawToggle(S, box, p, ctx, Object.assign({}, TOGGLE_LABELS, userL), has);

      const m = M(), lod = ctx.lod, mute = ctx.mute, isL = lod === 'l', isS = lod === 's';
      const L = Object.assign({}, FHN_LABELS, userL);
      const I = clamp(p.I != null ? Number(p.I) : 0.45, -0.2, 1.4);
      const colV = ctx.palette.subject, colW = ctx.palette.control, colAns = ctx.palette.answer, colDrv = ctx.palette.opposer;
      const showTrace = has('trace') && isL;
      const cardOn = has('plane') && p.card !== false;
      const parts = {};

      // cards: plane card (key row on top) + optional trace card below
      const gapC = 24;
      const traceCardH = showTrace ? clamp(box.h * 0.3, 190, 280) : 0;
      const planeCard = { x: box.x, y: box.y, w: box.w, h: box.h - (showTrace ? traceCardH + gapC : 0) };
      if (cardOn) plotBoxX(S, planeCard.x, planeCard.y, planeCard.w, planeCard.h, { seed: 41 });
      const padL = isS ? 12 : (isL ? 130 : 84), padR = isS ? 12 : (isL ? 90 : 64);
      const padT = isS ? 12 : (isL ? 100 : 70), padB = isS ? 12 : (isL ? 70 : 64);
      const pb = { x: planeCard.x + padL, y: planeCard.y + padT, w: planeCard.w - padL - padR, h: planeCard.h - padT - padB };
      if (!isS) calm(S, pb, isL ? 70 : 50, isL ? 70 : 50);
      const pl = fhnPlane(S, pb, I, ctx, has, { L });
      const ax = pl.ax;
      parts.plane = pl.plane;
      parts.quiver = pl.plane;
      parts.trajectory = pl.plane;
      parts.vNullcline = { x: ax.x + ax.w * 0.2, y: ax.py(clamp(I + 0.5, YR[0], YR[1])) - 18, w: ax.w * 0.6, h: 36 };
      parts.wNullcline = { x: ax.x + ax.w * 0.4, y: ax.py(0.8) - 18, w: 60, h: 36 };
      const fpx = ax.px(pl.fp.v), fpy = ax.py(pl.fp.w);
      parts.fixedPoint = { x: fpx - 15, y: fpy - 15, w: 30, h: 30, cx: fpx, cy: fpy };

      const drvTxt = `${L.driver} = ${I.toFixed(2)}`;
      if (isL) {
        // key row: v-nullcline · w-nullcline · I=0 ghost (when there is room) · driver tag on the right
        const hy = planeCard.y + 44, kx = pb.x, kw = pb.w, roomy = kw >= 860;
        const step = roomy ? kw * 0.237 : kw * 0.3;
        keep(S, () => {
          if (has('nullclines')) {
            m.withReg(S, () => {
              S.line(kx, hy, kx + 50, hy, Object.assign({ c: colV, w: 7.5 }, REG));
              S.line(kx + step, hy, kx + step + 50, hy, Object.assign({ c: colW, w: 5.5, dash: [14, 8] }, REG));
              if (roomy) S.line(kx + 2 * step, hy, kx + 2 * step + 50, hy, Object.assign({ c: 'mute', w: 3, dash: [5, 8], a: 0.8 }, REG));
            });
            if (!mute) {
              S.math(kx + 64, hy, L.vNull, { size: 40, c: colV, anchor: 'start' });
              S.math(kx + step + 64, hy, L.wNull, { size: 40, c: colW, anchor: 'start' });
              if (roomy) S.math(kx + 2 * step + 64, hy, `${L.driver}=0`, { size: 38, c: 'mute', anchor: 'start' });
            }
          }
          if (!mute) S.tag(pb.x + pb.w - 80, hy, drvTxt, { math: true, c: colDrv, size: 40 });
        });
        parts.driver = { x: pb.x + pb.w - 170, y: hy - 24, w: 180, h: 48 };
      } else if (!isS) {
        // driver pill in the header strip above the plane (never on the orbit or the cubic's peak)
        const ty = planeCard.y + 36;
        parts.driver = { x: pb.x + pb.w - 180, y: ty - 24, w: 176, h: 48 };
        if (!mute) keep(S, () => S.tag(pb.x + pb.w - 92, ty, drvTxt, { math: true, c: colDrv, size: 36 }));
      } else {
        parts.driver = pl.plane;
      }

      const e = pl.traj[pl.traj.length - 1];
      if (showTrace) {
        const tc = { x: box.x, y: planeCard.y + planeCard.h + gapC, w: box.w, h: traceCardH };
        if (cardOn) plotBoxX(S, tc.x, tc.y, tc.w, tc.h, { seed: 42 });
        const tb = { x: pb.x, y: tc.y + 40, w: pb.w, h: tc.h - 40 - 70 };
        calm(S, tb, 70, 60);
        const T = pl.traj[pl.traj.length - 1].t;
        const axT = m.axisPro(S, {
          tickC: 'ink', axisW: 3, x: tb.x, y: tb.y, w: tb.w, h: tb.h, xr: [0, T], yr: [-2.2, 2.2], xt: [0, 30, 60], yt: [-2, 2],
          yFmt: (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(0), xl: L.t, yl: L.x, xlAtEnd: true, xlEndGap: 20, ylLeftOfAxis: true, ylLeftGap: 54, mute,
        });
        keep(S, () => m.withReg(S, () => S.path(pl.traj.map((q) => [axT.px(q.t), axT.py(q.v)]), Object.assign({ c: colV, w: 6 }, REG))));
        S.g({ live: 1 }, () => {
          pipX(S, axT.px(e.t), axT.py(e.v), 13, { c: colAns, seed: 61, live: 1 });
          if (has('trajectory')) pipX(S, ax.px(e.v), ax.py(e.w), 13, { c: colAns, seed: 62, live: 1 });
        });
        parts.trace = { x: axT.x, y: axT.y, w: axT.w, h: axT.h };
      } else {
        if (has('trajectory') && !isS) S.g({ live: 1 }, () => pipX(S, ax.px(e.v), ax.py(e.w), isL ? 13 : 10, { c: colAns, seed: 62, live: 1 }));
        parts.trace = pl.plane;
      }

      return {
        parts,
        readouts: { mode: 'fhn', I, fixedPoint: pl.fp, oscillating: pl.fp.kind === 'unstable', vEnd: e.v, wEnd: e.w },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
