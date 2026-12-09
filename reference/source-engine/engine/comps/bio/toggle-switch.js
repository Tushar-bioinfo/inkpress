(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  // toggleSwitch (W4-A V5 · Option A "stacked"): a Soft Pastel circuit band (one DNA line, two cassettes
  // [promoter | operator | gene] with 4B blunt repression arms via Ink.micro.bluntArrow, inducer sequestering
  // repressor A) above an S-curve card (crayon-wash bistable band, low / unstable / high branches, fold jumps,
  // glowing state pip) and a phasePortrait toggle-mode inset. Gene, protein and inducer names are all params.

  const M = () => Ink.micro;
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const REG = { wobble: 0, off: false, reg: true };
  const DEFAULT_PARTS = ['circuit', 'bifurcation', 'phaseInset'];

  // Asymmetric Hill-kinetics mutual repression:
  // dx/dt = b0 + a1/(1 + y^n) - x (repressor A), dy/dt = b0 + a2/(1 + (x/(1+u))^n) - y (repressor B)
  // folds: foldDown (u=0.284, y=1.99), foldUp (u=1.722, y=0.645)
  const H = { b0: 0.2, a1: 5.2, a2: 2.2, n: 3 };
  const Xof = (y) => H.b0 + H.a1 / (1 + Math.pow(y, H.n));
  function evalU(y) {
    const r = H.a2 / (y - H.b0) - 1;
    return r <= 0 ? Infinity : Xof(y) / Math.pow(r, 1 / H.n) - 1;
  }
  function solveY(uT, yLo, yHi) {
    const fLo = evalU(yLo) - uT;
    let lo = yLo, hi = yHi;
    for (let k = 0; k < 36; k++) { const mid = (lo + hi) * 0.5; if (fLo * (evalU(mid) - uT) <= 0) hi = mid; else lo = mid; }
    const y = (lo + hi) * 0.5;
    return { u: uT, y, x: Xof(y) };
  }
  const CURVE = (() => {
    let yUp = 0.645, uUp = -Infinity, yDn = 1.99, uDn = Infinity;
    for (let y = 0.30; y <= 2.25; y += 0.002) {
      const u = evalU(y);
      if (y < 1.3 && u > uUp) { uUp = u; yUp = y; }
      if (y > 1.3 && u < uDn) { uDn = u; yDn = y; }
    }
    const low = [];
    for (let i = 0; i <= 40; i++) { const y = 0.205 + ((yUp - 0.205) * i) / 40, u = evalU(y); if (u >= 0 && u <= uUp + 1e-4) low.push({ u, y, x: Xof(y) }); }
    low.push({ u: uUp, y: yUp, x: Xof(yUp) });
    const mid = [];
    for (let i = 0; i <= 32; i++) { const y = yUp + ((yDn - yUp) * i) / 32; mid.push({ u: evalU(y), y, x: Xof(y) }); }
    const high = [{ u: uDn, y: yDn, x: Xof(yDn) }];
    for (let i = 1; i <= 48; i++) high.push(solveY(uDn + ((2.20 - uDn) * i) / 48, yDn, 2.3998));
    return { low, mid, high, foldUp: low[low.length - 1], foldDown: high[0] };
  })();
  function atU(br, u) {
    for (let i = 0; i < br.length - 1; i++) {
      const a = br[i], b = br[i + 1];
      if ((u >= a.u && u <= b.u) || (u <= a.u && u >= b.u)) {
        const f = Math.abs(b.u - a.u) > 1e-6 ? (u - a.u) / (b.u - a.u) : 0;
        return { u, y: a.y + (b.y - a.y) * f, x: a.x + (b.x - a.x) * f };
      }
    }
    return null;
  }
  function computeToggleState(p) {
    const u = clamp(p.u != null ? Number(p.u) : 1.0, 0, 2.2);
    const dir = p.dir || 'up';
    const high = dir === 'down' ? u >= CURVE.foldDown.u : u > CURVE.foldUp.u;
    const pt = high ? (atU(CURVE.high, u) || CURVE.high[CURVE.high.length - 1]) : (atU(CURVE.low, u) || CURVE.low[0]);
    const branch = high ? 'high' : 'low';
    return {
      u, dir, branch, tetR: pt.y, lacI: pt.x, lacIBound: !high, tetRBound: high,
      foldUp: CURVE.foldUp, foldDown: CURVE.foldDown, highMaxU: CURVE.high[CURVE.high.length - 1].u,
    };
  }

  // ---------- stage-safe wrappers (the Node mock recorder has no riso primitives) ----------
  const fnOf = (S, k) => S && typeof S[k] === 'function';
  const dark = (S) => Boolean(S && S.pal && S.pal.dark);
  const deepTok = (S) => (M().isRiso(S) ? 'deep' : 'ink');
  const keep = (S, fn) => S.g({ dim: false }, fn);
  function cellX(S, pts, o) {
    if (fnOf(S, 'cell')) return S.cell(pts, o);
    S.poly(pts, Object.assign({ c: o.lc || 'ink', fc: o.c, fill: 'solid', fillAlpha: o.fillAlpha != null ? o.fillAlpha : 0.45, w: 1.5, a: o.a }, REG));
  }
  function pipX(S, x, y, r, o) {
    if (fnOf(S, 'pip')) return S.pip(x, y, r, o);
    S.dot(x, y, r, { c: o.lc || 'ink', fc: o.filled === false ? 'paper' : (o.c || 'ink'), fill: 'solid', w: 1.5, a: o.a });
  }
  function plotBoxX(S, x, y, w, h, o) {
    if (fnOf(S, 'plotBox')) return S.plotBox(x, y, w, h, o);
    M().withReg(S, () => M().rectSharp(S, x, y, w, h, { c: 'ink', fc: 'paper', fill: 'solid', fillAlpha: 1, w: M().w(S, 'guide') }));
    return { x, y, w, h };
  }
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }
  const hexPts = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  // one cassette on the DNA line: [promoter | operator | gene]
  function cassette(S, x0, yD, w, k, siteTok, geneTok, name, on, mute) {
    const m = M();
    const prH = 30 * k, prL = 24 * k, opW = 52 * k, opH = 26 * k, gH = Math.max(52 * k, 52); // gene body always clears its 34px name
    const prX = x0 + w * 0.03, opX = prX + prL + 26 * k, gX = opX + opW + 18 * k;
    // the gene body (arrow minus its tip) must hold the name with 18px air each side; grow toward the cassette end if needed
    const fs = Math.max(34, Math.round(36 * Math.min(1.1, k)));
    const mw = m.measuredWidth ? m.measuredWidth(S, String(name), fs, 'label') : null, lw = mw != null ? mw : String(name).length * fs * 0.62;
    let gW = x0 + w * 0.97 - gX, tip = Math.min(gH * 0.6, gW * 0.2);
    if (gW - tip < lw + 36) { gW = Math.min(x0 + w - 6 - gX, (lw + 36) / 0.8); tip = Math.min(gH * 0.6, gW * 0.2); }
    m.withReg(S, () => {
      S.path([[prX, yD], [prX, yD - prH], [prX + prL, yD - prH]], Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
      const hs = Math.max(6, prH * 0.28);
      S.poly([[prX + prL - hs, yD - prH - hs], [prX + prL + hs * 0.8, yD - prH], [prX + prL - hs, yD - prH + hs]], Object.assign({ sharp: true, c: 'ink', fc: 'ink', fill: 'solid', w: 0 }, REG));
    });
    cellX(S, rr(opX, yD - opH / 2, opW, opH, 6), { c: siteTok, fillAlpha: 0.38, seed: Math.round(opX) });
    const gpts = [[gX, yD - gH / 2], [gX + gW - tip, yD - gH / 2], [gX + gW, yD], [gX + gW - tip, yD + gH / 2], [gX, yD + gH / 2]];
    if (on) cellX(S, gpts, { c: geneTok, fillAlpha: 0.9, seed: Math.round(gX) });
    else {
      if (fnOf(S, 'crayon')) S.crayon(gpts, { c: geneTok, wash: true, seed: Math.round(gX) });
      m.withReg(S, () => S.poly(gpts, Object.assign({ sharp: true, c: geneTok, fill: null, w: 2.4, dash: [9, 7] }, REG)));
    }
    if (!mute) S.label(gX + (gW - tip) / 2, yD, name, { size: fs, c: on ? (dark(S) ? deepTok(S) : 'paper') : 'ink', font: 'label', preserveCase: true });
    return {
      op: { x: opX, y: yD - opH / 2, w: opW, h: opH, cx: opX + opW / 2 },
      gene: { x: gX, y: yD - gH / 2, w: gW, h: gH, cx: gX + (gW - tip) / 2 },
      box: { x: prX, y: yD - Math.max(prH + prL * 0.3, gH / 2), w: gX + gW - prX, h: Math.max(prH + prL * 0.3, gH / 2) + gH / 2 },
    };
  }
  // DNA backbone in pieces so it never runs under a gene body (or its name)
  function dna(S, x0, x1, y, genes) {
    const m = M();
    let x = x0;
    m.withReg(S, () => {
      for (const g of genes.slice().sort((a, b) => a.x - b.x)) { if (g.x - 2 > x) S.line(x, y, g.x - 2, y, Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG)); x = g.x + g.w + 2; }
      if (x1 > x) S.line(x, y, x1, y, Object.assign({ c: 'ink', w: m.w(S, 'guide') }, REG));
    });
  }
  function dimer(S, cx, cy, r, tok, seed) {
    pipX(S, cx - r * 0.72, cy, r, { c: tok, seed });
    pipX(S, cx + r * 0.72, cy, r, { c: tok, seed: seed + 1 });
    return { x: cx - r * 1.72, y: cy - r, w: r * 3.44, h: r * 2 };
  }
  const inducer = (S, cx, cy, r, tok, seed) => cellX(S, hexPts(cx, cy, r), { c: tok, fillAlpha: 0.9, seed });

  // circuit band: one DNA line, cassette A expresses gene A (repressed at its operator by protein B) and vice versa
  function circuit(S, band, st, T, names, mute) {
    const m = M(), [gA, gB] = names;
    const k = clamp(band.w / 1050, 0.62, 1.4), rD = 19 * k;
    const yD = band.y + band.h * 0.56, casW = band.w * 0.5;
    const cA = cassette(S, band.x, yD, casW, k, T.tet, T.lac, gA, !st.tetRBound, mute);
    const cB = cassette(S, band.x + casW, yD, casW, k, T.lac, T.tet, gB, !st.lacIBound, mute);
    dna(S, band.x, band.x + band.w, yD, [cA.gene, cB.gene]);
    const dy = cA.op.y - rD + 3, out = { dnaA: cA.box, dnaB: cB.box };
    out.repressorB = st.tetRBound ? dimer(S, cA.op.cx, dy, rD, T.tet, 11) : { x: cA.op.cx - rD * 1.72, y: dy - rD, w: rD * 3.44, h: rD * 2 };
    const fx = cB.op.cx + rD * 4.2, fy = band.y + 62 * k;
    if (st.lacIBound) out.repressorA = dimer(S, cB.op.cx, dy, rD, T.lac, 13);
    else {
      out.repressorA = dimer(S, fx, fy, rD, T.lac, 13);
      inducer(S, fx - rD * 0.72, fy - rD * 1.15, 9 * k, T.ctrl, 21);
      inducer(S, fx + rD * 0.72, fy - rD * 1.15, 9 * k, T.ctrl, 22);
    }
    const yTop = band.y + 20 * k, yBot = band.y + band.h - 14 * k;
    m.bluntArrow(S, [[cA.gene.cx, cA.gene.y - 4], [cA.gene.cx, yTop], [cB.op.cx, yTop], [cB.op.cx, st.lacIBound ? dy - rD - 8 : cB.op.y - 12]],
      { c: T.lac, w: st.lacIBound ? 4 : 3, a: st.lacIBound ? 1 : 0.4, dash: st.lacIBound ? null : [8, 7], bar: 14 * Math.max(0.8, k) });
    m.bluntArrow(S, [[cB.gene.cx, cB.gene.y + cB.gene.h + 4], [cB.gene.cx, yBot], [cA.op.cx, yBot], [cA.op.cx, cA.op.y + cA.op.h + 12]],
      { c: T.tet, w: st.tetRBound ? 4 : 3, a: st.tetRBound ? 1 : 0.4, dash: st.tetRBound ? null : [8, 7], bar: 14 * Math.max(0.8, k) });
    out.repression = { x: cA.op.cx, y: yTop, w: cB.op.cx - cA.op.cx, h: yBot - yTop };
    const nInd = Math.round(clamp(st.u / 2.2, 0, 1) * 8), px0 = fx + rD * 3.2, ir = 9 * k;
    for (let i = 0; i < nInd; i++) inducer(S, px0 + (i % 4) * 30 * k, fy - 18 * k + Math.floor(i / 4) * 28 * k, ir, T.ctrl, 40 + i);
    out.inducers = { x: px0 - ir * 1.2, y: fy - 18 * k - ir * 1.2, w: 90 * k + ir * 2.4, h: 28 * k + ir * 2.4 };
    return out;
  }

  // S-curve: crayon-wash bistable band, low / unstable / high branches, fold jumps, glowing state pip
  function scurve(S, ax, st, T, o) {
    const m = M(), isS = o.lod === 's';
    const xa = ax.px(CURVE.foldDown.u), xb = ax.px(CURVE.foldUp.u);
    if (fnOf(S, 'crayon')) S.crayon(rr(xa, ax.y, xb - xa, ax.h, 4), { c: T.ctrl, wash: true, seed: 33 });
    else m.withReg(S, () => m.rectSharp(S, xa, ax.y, xb - xa, ax.h, { c: T.ctrl, fc: T.ctrl, fill: 'solid', fillAlpha: 0.08, w: 0 }));
    const wB = isS ? 3 : 5;
    m.withReg(S, () => {
      S.path(CURVE.low.map((q) => [ax.px(q.u), ax.py(q.y)]), Object.assign({ c: T.lac, w: wB }, REG));
      S.path(CURVE.mid.map((q) => [ax.px(q.u), ax.py(q.y)]), Object.assign({ c: 'mute', w: isS ? 1.8 : 2.4, dash: [8, 7] }, REG));
      S.path(CURVE.high.map((q) => [ax.px(q.u), ax.py(q.y)]), Object.assign({ c: T.tet, w: wB }, REG));
    });
    if (!isS) {
      const fuH = atU(CURVE.high, CURVE.foldUp.u), fdL = atU(CURVE.low, CURVE.foldDown.u);
      if (fuH) m.vector(S, xb, ax.py(CURVE.foldUp.y) - 12, xb, ax.py(fuH.y) + 14, { c: T.tet, w: 'fine', dash: [6, 5] });
      if (fdL) m.vector(S, xa, ax.py(CURVE.foldDown.y) + 12, xa, ax.py(fdL.y) - 14, { c: T.lac, w: 'fine', dash: [6, 5] });
      pipX(S, xb, ax.py(CURVE.foldUp.y), 8, { c: T.ctrl, filled: false, seed: 50 });
      pipX(S, xa, ax.py(CURVE.foldDown.y), 8, { c: T.ctrl, filled: false, seed: 51 });
    }
    const sx = ax.px(st.u), sy = ax.py(st.tetR), sr = isS ? 8 : 14;
    S.g({ live: 1 }, () => {
      pipX(S, sx, sy, sr, { c: T.ans, seed: 52, live: 1 });
      if (fnOf(S, 'focusGlow')) S.focusGlow({ x: sx - sr - 6, y: sy - sr - 6, w: 2 * sr + 12, h: 2 * sr + 12, r: sr + 6 }, { tok: T.ans });
    });
    return { cx: sx, cy: sy, r: sr, x: sx - sr, y: sy - sr, w: 2 * sr, h: 2 * sr };
  }

  Ink.comp.define('toggleSwitch', {
    domain: 'bio',
    tags: ['gene-circuit', 'bistable', 'hysteresis', 'bifurcation', 'toggle'],
    summary: 'Genetic toggle switch, V5 stacked: pastel circuit band with 4B blunt repression arms and an inducer pulling repressor A off its operator, S-curve with crayon-wash bistable band + fold jumps, linked phase-plane inset.',
    driverParam: 'u',
    params: {
      u: 'number', dir: 'string', showPhaseInset: 'bool', genes: 'array', proteins: 'array',
      inducerLabel: 'string', driverSym: 'string', parts: 'array', card: 'bool',
    },
    defaults: { u: 1.0, dir: 'up', showPhaseInset: true, genes: ['lacI', 'tetR'], inducerLabel: 'IPTG', driverSym: 'u', card: true },
    states: {
      low: { u: 1.0, dir: 'up' },
      jumped: { u: 1.9, dir: 'up' },
      hysteresisHigh: { u: 1.0, dir: 'down' },
      resetLow: { u: 0.15, dir: 'down' },
    },
    minBox: { s: { w: 140, h: 140 }, m: { w: 440, h: 380 }, l: { w: 820, h: 620 } },
    parts: ['inducers', 'dnaA', 'dnaB', 'repressorA', 'repressorB', 'repression', 'bifurcation', 'stateDot', 'phaseInset'],
    recompute(p) {
      return computeToggleState(p);
    },
    draw(S, box, p, ctx) {
      const st = computeToggleState(p);
      const m = M(), lod = ctx.lod, mute = ctx.mute, isL = lod === 'l';
      const pal = ctx.palette;
      const T = { lac: pal.opposer, tet: pal.subject, ans: pal.answer, ctrl: pal.control };
      const genes = Array.isArray(p.genes) && p.genes.length >= 2 ? p.genes.map(String) : ['lacI', 'tetR'];
      const prot = Array.isArray(p.proteins) && p.proteins.length >= 2 ? p.proteins.map(String) : genes.map((g) => g.charAt(0).toUpperCase() + g.slice(1));
      const inducerLabel = p.inducerLabel != null ? String(p.inducerLabel) : 'IPTG';
      const sym = p.driverSym != null ? String(p.driverSym) : 'u';
      const on = new Set(Array.isArray(p.parts) ? p.parts : DEFAULT_PARTS);
      if (p.showPhaseInset === false) on.delete('phaseInset');
      const cardOn = p.card !== false;
      const parts = {};
      const fill = (keys, b) => keys.forEach((k) => { if (!parts[k]) parts[k] = b; });

      // LOD S: S-curve silhouette + state pip, zero text
      if (lod === 's') {
        if (cardOn) plotBoxX(S, box.x, box.y, box.w, box.h, { seed: 24 });
        const ax = m.axisPro(S, { x: box.x + 16, y: box.y + 16, w: box.w - 32, h: box.h - 32, xr: [0, 2.2], yr: [0, 2.6], mute: true });
        parts.bifurcation = { x: ax.x, y: ax.y, w: ax.w, h: ax.h };
        parts.stateDot = scurve(S, ax, st, T, { lod });
        fill(['inducers', 'dnaA', 'dnaB', 'repressorA', 'repressorB', 'repression', 'phaseInset'], parts.bifurcation);
        return { parts, readouts: st };
      }

      const gap = isL ? 30 : 26;
      const circuitOn = on.has('circuit'), curveOn = on.has('bifurcation');
      const bandH = circuitOn ? (curveOn || (isL && on.has('phaseInset')) ? (isL ? clamp(box.h * 0.36, 220, 340) : box.h * 0.46) : box.h) : 0;
      if (circuitOn) {
        const card = { x: box.x, y: box.y, w: box.w, h: bandH };
        if (cardOn) plotBoxX(S, card.x, card.y, card.w, card.h, { seed: 26 });
        const padX = isL ? 50 : 26;
        keep(S, () => Object.assign(parts, circuit(S, { x: card.x + padX, y: card.y + 14, w: card.w - padX * 2, h: card.h - 30 }, st, T, genes, mute)));
      }
      const lowY = box.y + (circuitOn ? bandH + gap : 0), lowH = box.y + box.h - lowY;
      const insetOn = isL && on.has('phaseInset');
      const curveW = curveOn ? (insetOn ? Math.round((box.w - gap) * 0.6) : box.w) : 0;
      if (curveOn && lowH > 80) {
        const b = { x: box.x, y: lowY, w: curveW, h: lowH };
        if (cardOn) plotBoxX(S, b.x, b.y, b.w, b.h, { seed: 27 });
        const ax = isL
          ? m.axisPro(S, {
            x: b.x + 120, y: b.y + 76, w: b.w - 190, h: b.h - 196, xr: [0, 2.2], yr: [0, 2.6], xt: [0, 1, 2], yt: [0, 1, 2],
            xl: `${inducerLabel} ${sym}`, yl: prot[1], xlOffset: 72, ylDx: -10, ylDy: 34, ylAnchor: 'start', mute,
          })
          : m.axisPro(S, { x: b.x + 24, y: b.y + 66, w: b.w - 48, h: b.h - 86, xr: [0, 2.2], yr: [0, 2.6], mute: true });
        parts.bifurcation = { x: ax.x, y: ax.y, w: ax.w, h: ax.h };
        parts.stateDot = scurve(S, ax, st, T, { lod });
        if (!mute) {
          // driver tag in the header strip above the axes (never on the low branch or a fold)
          const tagX = ax.x + ax.w - (isL ? 90 : 80), tagY = b.y + (isL ? 40 : 36);
          keep(S, () => S.tag(tagX, tagY, `${sym} = ${st.u.toFixed(2)}`, { math: true, c: T.ctrl, size: isL ? 38 : 34 }));
        }
      }
      if (insetOn && lowH > 80) {
        const ib = curveOn ? { x: box.x + curveW + gap, y: lowY, w: box.w - curveW - gap, h: lowH } : { x: box.x, y: lowY, w: box.w, h: lowH };
        Ink.comp.render(S, 'phasePortrait', ib, {
          size: 'm', mute, palette: pal,
          state: { mode: 'toggle', u: st.u, branch: st.branch, showTrace: false, labels: { x: prot[0], y: prot[1] }, card: cardOn },
        });
        parts.phaseInset = ib;
      }
      const fb = parts.bifurcation || parts.dnaA || { x: box.x, y: box.y, w: box.w, h: box.h };
      if (!parts.stateDot) parts.stateDot = { x: fb.x, y: fb.y, w: 20, h: 20 };
      fill(['inducers', 'dnaA', 'dnaB', 'repressorA', 'repressorB', 'repression', 'bifurcation', 'phaseInset'], fb);
      return { parts, readouts: st };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
