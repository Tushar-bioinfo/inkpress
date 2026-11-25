(function (global) {
  'use strict';

  // rocLinked (W4-C V5, locked B2 "focus tag + rejected-side shade"): two overlaid class score densities on one
  // grounded panel cut by a c4 wax threshold blade (accepted side: TP wash + denser FP crayon; rejected side: faint
  // FN / TN hatch), a c3 focus-hue tau tag tethered to the lit ROC pip, and a grounded ROC panel with rate gauges
  // along both axes and a c4 AUC pill. parts: ['dist', 'roc'] (either half renders alone and fills the box).
  // Every word comes from `labels`; palette tokens only; seeded bodies.
  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const LABELS = {
    positive: 'positive', negative: 'negative', score: 'score',
    tp: 'TP', fp: 'FP', fn: 'FN', tn: 'TN', tpr: 'TPR', fpr: 'FPR', auc: 'AUC', tau: '\\tau',
  };

  function erf(x) {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
    return sign * y;
  }
  const normCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const bump = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) * ((x - mu) / sd));   // peak-normalised density

  function computeMetrics(p) {
    const muNeg = p.muNeg != null ? Number(p.muNeg) : 0;
    const muPos = p.muPos != null ? Number(p.muPos) : 1.5;
    const sd = Math.max(0.05, p.sd != null ? Number(p.sd) : 0.85);
    const tau = p.tau != null ? Number(p.tau) : 0.9;
    const fpr = 1 - normCdf((tau - muNeg) / sd);
    const tpr = 1 - normCdf((tau - muPos) / sd);
    const auc = normCdf((muPos - muNeg) / sd / Math.SQRT2);
    return { muNeg, muPos, sd, tau, fpr, tpr, tnr: 1 - fpr, fnr: 1 - tpr, auc };
  }

  const tw = (str, size) => String(str).length * size * 0.68;   // label (mono) font measures ~0.66 em per glyph
  const tagW = (str, size) => tw(str, size) + 54;
  const tagH = (size) => size + 22;
  const f2 = (v) => Number(v).toFixed(2);
  const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const inset = (b, d) => ({ x: b.x + d, y: b.y + d, w: Math.max(8, b.w - 2 * d), h: Math.max(8, b.h - 2 * d) });
  const texText = (s) => String(s).replace(/([{}%&#_$])/g, '\\$1');
  const tauTex = (lab) => (String(lab).indexOf('\\') !== -1 ? String(lab) : `\\text{${texText(lab)}}`);

  function labelsOf(p) {
    const o = Object.assign({}, LABELS);
    const src = p.labels && typeof p.labels === 'object' ? p.labels : {};
    for (const k of Object.keys(LABELS)) if (src[k] != null && src[k] !== '') o[k] = String(src[k]);
    return o;
  }
  function partsOf(p) {
    const list = Array.isArray(p.parts) && p.parts.length ? p.parts.map(String) : ['dist', 'roc'];
    const has = { dist: list.indexOf('dist') !== -1, roc: list.indexOf('roc') !== -1 };
    if (!has.dist && !has.roc) { has.dist = true; has.roc = true; }
    return has;
  }

  // ---------- geometry ----------
  function rocGeom(box, m, T, lod, has) {
    // full annotation needs vertical room; a short 'l' box falls back to the compact (m) layout
    const L = lod === 'l' && box.h >= 420;
    const B = inset(box, L ? 12 : 8);
    const wide = B.w >= 1300;
    const fs = L && wide ? 38 : 34;
    const tagFs = L ? (wide ? 46 : 40) : 36;
    const aucFs = L ? (wide ? 40 : 36) : 34;
    // V5 W5 proportions (full l layout): a wider gutter between the cards, more air above the tag / ROC square and
    // under the axis names, more lead between tag, names and bell top.
    const gap = L ? 64 : 14;
    const gT = L ? 24 : 14;              // rate-gauge thickness
    const valW = L ? tw('0.00', fs) : 0;
    const mXL = L ? 18 + valW + 10 + gT + 14 : 10 + gT + 10;
    const mXR = L ? 24 : 12;
    const mYT = L ? 104 : 30;
    const rowY = gT + 14 + (L ? 10 + fs * 0.55 : 0);   // FPR value / name row centre, below the x gauge
    let mYB = L ? rowY + fs * 0.55 + 44 : gT + 14 + 10;
    const aW = tagW(`${T.auc} ${f2(m.auc)}`, aucFs), aH = tagH(aucFs);

    let dc = null, rc = null;
    const fitS = (w, h) => Math.max(40, Math.min(w - mXL - mXR, h - mYT - mYB, L ? 600 : 320));
    if (has.dist && has.roc) {
      const rcW = Math.min(B.w * (L ? 0.44 : 0.46), (B.h - mYT - mYB) + mXL + mXR);
      rc = { x: B.x + B.w - rcW, y: B.y, w: rcW, h: B.h };
      dc = { x: B.x, y: B.y, w: B.w - rcW - gap, h: B.h };
    } else if (has.dist) {
      dc = { x: B.x, y: B.y, w: B.w, h: B.h };
    } else {
      const rcW = Math.min(B.w, (B.h - mYT - mYB) + mXL + mXR + 80);
      rc = { x: B.x + (B.w - rcW) / 2, y: B.y, w: rcW, h: B.h };
    }

    // ROC square; the AUC pill sits in the below-diagonal corner when it fits clear of both projections
    let roc = null;
    if (rc) {
      let s = fitS(rc.w, rc.h);
      const fl = 1 - (aW + 10) / s, ft = (aH + 10) / s;
      let aucInside = has.roc && ft + 0.04 < fl && m.fpr < fl - 0.03 && m.tpr > ft + 0.03;
      if (!aucInside) { mYB += aH + 12; s = fitS(rc.w, rc.h); }
      const x = rc.x + mXL + (rc.w - mXL - mXR - s) / 2;
      const y = rc.y + mYT + (rc.h - mYT - mYB - s) / 2;
      const pr = (v) => x + v * s, pyr = (v) => y + s - v * s;
      const aucC = aucInside
        ? [x + s - aW / 2 - 10, y + s - aH / 2 - 10]
        : [clamp(x + s / 2, B.x + aW / 2, B.x + B.w - aW / 2), y + s + rowY + (L ? fs * 0.55 + 12 : 10) + aH / 2];
      roc = { s, x, y, pr, pyr, opX: pr(m.fpr), opY: pyr(m.tpr), aucC, aW, aH, aucInside };
    }

    // V5 W5 proportions: in the full layout both cards hug the ROC square and its margins (centred on the old
    // band) instead of stretching to the full box height. The square keeps its place: it was centred in rc.
    if (L && rc && roc) {
      const hh = Math.min(rc.h, roc.s + mYT + mYB + 16), yy = rc.y + (rc.h - hh) / 2;
      rc.y = yy; rc.h = hh;
      if (dc) { dc.y = yy; dc.h = hh; }
    }

    // distribution panel
    let dist = null;
    if (dc) {
      const lo = Math.min(m.muNeg, m.muPos) - 2.6 * m.sd;
      const hi = Math.max(m.muNeg, m.muPos) + 2.6 * m.sd;
      const x0 = dc.x + (L ? 76 : 24), x1 = dc.x + dc.w - (L ? 56 : 16);
      const px = (v) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
      const tH = tagH(tagFs);
      const tY = dc.y + (L ? 14 : 7);                 // tether rail
      const tagCY = dc.y + (L ? 48 : 16) + tH / 2;
      const nameY = tagCY + tH / 2 + (L ? 24 : 14) + fs / 2;
      const peakY = L ? nameY + fs / 2 + 16 : tagCY + tH / 2 + 10;
      const base = dc.y + dc.h - (L ? 144 : 52);
      const H = Math.max(20, L ? Math.min(base - peakY, (x1 - x0) * 0.40) : base - peakY);   // l: bell <= 0.40 x span
      const tauC = clamp(m.tau, lo + 0.02, hi - 0.02);
      const bx = px(tauC);
      const tagWm = (String(T.tau).length > 4 ? tw(T.tau, tagFs) : tagFs * 1.2) + tagFs * 2.6 + 54;
      const tagX = clamp(bx, dc.x + tagWm / 2 + 8, dc.x + dc.w - tagWm / 2 - 8);
      dist = { lo, hi, x0, x1, px, tY, tagCY, tagX, tagWm, tH, nameY, peakY, base, H, tauC, bx, bladeTop: tagCY + tH / 2 + 4, bladeBot: base + 12 };
    }

    // named parts
    const parts = {};
    if (dist) {
      const d = dist;
      const span = (mu) => ({ a: Math.max(d.x0, d.px(mu - 2.6 * m.sd)), b: Math.min(d.x1, d.px(mu + 2.6 * m.sd)) });
      const sp = span(m.muPos), sn = span(m.muNeg);
      const hAt = (mu, a, b) => {   // tallest density height over [a, b] in score units
        const v = clamp(mu, a, b);
        return Math.max(6, bump(v, mu, m.sd) * d.H);
      };
      parts.distPos = { x: sp.a, y: d.peakY, w: sp.b - sp.a, h: d.H };
      parts.distNeg = { x: sn.a, y: d.peakY, w: sn.b - sn.a, h: d.H };
      const rW = Math.max(18, d.x1 - d.bx), lW = Math.max(18, d.bx - d.x0);
      const hTP = hAt(m.muPos, d.tauC, d.hi), hFN = hAt(m.muPos, d.lo, d.tauC);
      const hFP = hAt(m.muNeg, d.tauC, d.hi), hTN = hAt(m.muNeg, d.lo, d.tauC);
      parts.tp = { x: d.bx, y: d.base - hTP, w: rW, h: hTP };
      parts.fn = { x: d.bx - lW, y: d.base - hFN, w: lW, h: hFN };
      parts.fp = { x: d.bx, y: d.base - hFP, w: rW, h: hFP };
      parts.tn = { x: d.bx - lW, y: d.base - hTN, w: lW, h: hTN };
      parts.blade = { x: d.bx - 8, y: d.bladeTop, w: 16, h: d.bladeBot - d.bladeTop };
      parts.axis = { x: d.x0, y: d.base - 10, w: d.x1 - d.x0, h: 50 };
    }
    if (roc) {
      const r = roc;
      parts.rocPlot = { x: r.x, y: r.y, w: r.s, h: r.s };
      parts.rocCurve = { x: r.x, y: r.y, w: r.s, h: r.s, pts: [] };
      parts.point = { x: r.opX - 15, y: r.opY - 15, w: 30, h: 30, cx: r.opX, cy: r.opY, r: 15 };
      parts.fprProj = { x: r.opX - 4, y: r.opY, w: 8, h: Math.max(4, r.pyr(0) - r.opY) };
      parts.tprProj = { x: r.pr(0), y: r.opY - 4, w: Math.max(4, r.opX - r.pr(0)), h: 8 };
      parts.auc = { x: r.aucC[0] - r.aW / 2, y: r.aucC[1] - r.aH / 2, w: r.aW, h: r.aH };
    }
    return { L, B, fs, tagFs, aucFs, gT, rowY, dc, rc, dist, roc, parts };
  }

  // ---------- mock-safe V4 kit ----------
  function kit(S, mute) {
    const M = Ink.micro;
    const reg = { wobble: 0, off: false, reg: true };
    return {
      ground(b, seed) {
        if (!b) return;
        if (typeof S.plotBox === 'function') S.plotBox(b.x, b.y, b.w, b.h, { seed });
        else S.poly(rectPts(b.x, b.y, b.w, b.h), Object.assign({ c: 'mute', fill: null, w: M.w(S, 'hair'), a: 0.55, sharp: true }, reg));
      },
      wash(pts, c, seed) {
        if (!pts || pts.length < 3) return;
        if (typeof S.crayon === 'function') S.crayon(pts, { c, wash: true, seed });
        else S.poly(pts, Object.assign({ c, fc: c, fill: 'solid', fillAlpha: 0.14, w: 0 }, reg));
      },
      crayon(pts, c, seed) {
        if (!pts || pts.length < 3) return;
        if (typeof S.crayon === 'function') S.crayon(pts, { c, fa: 0.5, op: 0.45, mis: 1.5, seed });
        else S.poly(pts, Object.assign({ c, fc: c, fill: 'solid', fillAlpha: 0.42, w: 0 }, reg));
      },
      hatch(pts, fc, a) {
        if (!pts || pts.length < 3) return;
        S.poly(pts, Object.assign({ c: 'mute', fc, fill: 'hatch', w: 0, a }, reg));
      },
      gauge(x, y, len, thick, frac, tok, vertical, id) {
        // vertical: (x, y) is the bottom-left corner and the gauge grows upward
        if (typeof S.bar === 'function' && Ink.riso) {
          if (vertical) S.g({ x, y, rot: -90 }, () => S.bar(0, 0, len, thick, frac, { c: tok, ticks: false, id }));
          else S.bar(x, y, len, thick, frac, { c: tok, ticks: false, id });
          return;
        }
        const f = clamp(frac, 0, 1);
        const b = vertical ? { x, y: y - len, w: thick, h: len } : { x, y, w: len, h: thick };
        const fillB = vertical ? rectPts(x, y - len * f, thick, len * f) : rectPts(x, y, len * f, thick);
        if (f > 0.002) S.poly(fillB, Object.assign({ c: tok, fc: tok, fill: 'solid', fillAlpha: 0.6, w: 0 }, reg));
        S.poly(rectPts(b.x, b.y, b.w, b.h), Object.assign({ c: 'mute', fill: null, w: M.w(S, 'fine'), sharp: true }, reg));
      },
      tag(x, y, str, o) {
        if (mute || str == null || str === '') return null;
        const bx = S.tag(x, y, String(str), Object.assign({ preserveCase: true }, o));
        if (bx && M.reserveBox) M.reserveBox(S, bx);
        return bx;
      },
      label(x, y, str, o) {
        if (mute || str == null || str === '') return null;
        return M.label(S, String(str), [x, y], Object.assign({ size: 34, font: 'label', preserveCase: true, anchor: 'middle' }, o));
      },
    };
  }

  function densPts(d, mu, sd, a, b) {
    const n = 48, out = [[d.px(a), d.base]];
    for (let i = 0; i <= n; i++) { const v = a + ((b - a) * i) / n; out.push([d.px(v), d.base - bump(v, mu, sd) * d.H]); }
    out.push([d.px(b), d.base]);
    return out;
  }
  function densCurve(d, mu, sd) {
    const out = [];
    for (let i = 0; i <= 80; i++) { const v = d.lo + ((d.hi - d.lo) * i) / 80; out.push([d.px(v), d.base - bump(v, mu, sd) * d.H]); }
    return out;
  }
  function intTicks(lo, hi, L) {
    const all = [];
    for (let v = Math.ceil(lo); v <= Math.floor(hi); v++) all.push(v);
    if (!all.length) return { xt: [], minor: [] };
    if (!L) return { xt: all.length > 1 ? [all[0], all[all.length - 1]] : all, minor: [] };
    const even = all.filter((v) => v % 2 === 0);
    return { xt: even.length >= 2 ? even : all, minor: all.filter((v) => even.length < 2 || v % 2 !== 0) };
  }

  function drawDist(S, G, m, T, ctx, K) {
    const d = G.dist, L = G.L, M = Ink.micro;
    const cP = ctx.palette.subject, cN = ctx.palette.opposer, cC = ctx.palette.control;
    K.ground(G.dc, 81);
    // rejected side (test-negative): faint hatch FN (positive class) / TN (negative class)
    if (d.tauC > d.lo + 0.02) {
      K.hatch(densPts(d, m.muPos, m.sd, d.lo, d.tauC), cP, 0.32);
      K.hatch(densPts(d, m.muNeg, m.sd, d.lo, d.tauC), 'mute', 0.38);
    }
    // accepted side: TP = dimmed wash; FP = denser crayon laid on top so the error sliver reads in both palettes
    K.wash(densPts(d, m.muPos, m.sd, d.tauC, d.hi), cP, 83);
    K.crayon(densPts(d, m.muNeg, m.sd, d.tauC, d.hi), cN, 82);
    const tk = intTicks(d.lo, d.hi, L);
    if (L) {
      // V5 W5: tick numbers and the axis name are pinned (fixed: true) under the axis; the name sits at the right
      // end, clear of tick 0 and of the FP leader foot that lands just above the axis at the blade.
      M.axisPro(S, {
        x: d.x0, y: d.base - 200, w: d.x1 - d.x0, h: 200, xr: [d.lo, d.hi], yr: [0, 1], drawY: false,
        xt: [], xMinor: tk.minor, xl: '', tickSize: 36, labelSize: G.fs, mute: ctx.mute,
      });
      tk.xt.forEach((v) => {
        S.line(d.px(v), d.base - 7, d.px(v), d.base + 9, { c: 'ink', w: M.w(S, 'fine'), wobble: 0, reg: true });
        K.label(d.px(v), d.base + 30, String(v).replace('-', '−'), { size: 36, font: 'num', c: 'mute', fixed: true });
      });
      K.label(d.x1, d.base + 80, T.score, { anchor: 'end', size: G.fs, c: 'ink', fixed: true });
    } else {
      M.axisPro(S, {
        x: d.x0, y: d.base - 200, w: d.x1 - d.x0, h: 200, xr: [d.lo, d.hi], yr: [0, 1], drawY: false,
        xt: tk.xt, xMinor: tk.minor, xl: '', xlOffset: 72, tickSize: 34, labelSize: G.fs, mute: ctx.mute,
      });
    }
    S.path(densCurve(d, m.muNeg, m.sd), { c: cN, w: M.w(S, 'mark'), wobble: 0 });
    S.path(densCurve(d, m.muPos, m.sd), { c: cP, w: M.w(S, 'mark'), wobble: 0 });

    if (L) {
      const nW = tw(T.negative, G.fs), pW = tw(T.positive, G.fs);
      const nx = clamp(d.px(m.muNeg) - 20, G.dc.x + 16 + nW, G.dc.x + G.dc.w - 16);
      const pxs = clamp(d.px(m.muPos) + 40, G.dc.x + 16, G.dc.x + G.dc.w - 16 - pW);
      if (nx + 24 <= pxs) {   // class names share one row or are left to the leaders/legend of the host
        // V5 W5: class names pinned (fixed) one line above the capped bell tops, never pushed off by the slot search.
        const ny = Math.max(d.nameY, d.base - d.H - G.fs * 1.2);
        K.label(nx, ny, T.negative, { c: cN, anchor: 'end', size: G.fs, fixed: true });
        K.label(pxs, ny, T.positive, { c: cP, anchor: 'start', size: G.fs, fixed: true });
      }
      if (!ctx.mute) {
        const lw = Math.max(tw(T.tp, G.fs), tw(T.fp, G.fs));
        const lx = d.x1 - lw / 2 - 8;
        const tpY = d.base - d.H * 0.8, fpY = tpY + G.fs * 1.6;
        const within = { x: G.dc.x + 10, y: G.dc.y + 10, w: G.dc.w - 20, h: G.dc.h - 20 };   // leader labels stay on the card
        if (fpY < d.base - G.fs * 0.6) {   // two leader rows only when the density is tall enough to hold them apart
          M.leader(S, [d.px(Math.max(m.tau, m.muPos) + 0.45 * m.sd), d.base - d.H * 0.4], [lx, tpY], { label: T.tp, c: 'ink', size: G.fs, knockout: false, within });
          M.leader(S, [d.px(m.tau + 0.25 * m.sd), d.base - d.H * 0.05], [lx, fpY], { label: T.fp, c: 'ink', size: G.fs, knockout: false, within });
        }
      }
    }
    // c4 wax threshold blade
    if (typeof S.crayon === 'function' && M.rrPts) {
      S.crayon(M.rrPts(d.bx - 5, d.bladeTop, 10, d.bladeBot - d.bladeTop, 4), { c: cC, fa: 0.95, op: 0.6, mis: 0, seed: 71 });
    } else {
      S.line(d.bx, d.bladeTop, d.bx, d.bladeBot, { c: cC, w: M.w(S, 'mark'), wobble: 0 });
    }
  }

  function drawRoc(S, G, m, T, p, ctx, K) {
    const r = G.roc, L = G.L, M = Ink.micro;
    const cP = ctx.palette.subject, cN = ctx.palette.opposer, cA = ctx.palette.answer, cC = ctx.palette.control;
    const { x, y, s, pr, pyr } = r;
    K.ground(G.rc, 73);
    const tHi = Math.max(m.muNeg, m.muPos) + 6 * m.sd, tLo = Math.min(m.muNeg, m.muPos) - 6 * m.sd;
    const curve = [];
    for (let i = 0; i <= 80; i++) {
      const t = tHi - ((tHi - tLo) * i) / 80;
      curve.push([pr(1 - normCdf((t - m.muNeg) / m.sd)), pyr(1 - normCdf((t - m.muPos) / m.sd))]);
    }
    K.wash(curve.concat([[pr(1), pyr(0)]]), cP, 74);
    M.axisPro(S, { x, y, w: s, h: s, xr: [0, 1], yr: [0, 1], xt: [], yt: [], xMinor: [0.25, 0.5, 0.75], yMinor: [0.25, 0.5, 0.75], mute: true });
    S.line(pr(0), pyr(1), pr(1), pyr(1), { c: 'mute', w: M.w(S, 'hair'), a: 0.55, wobble: 0 });
    S.line(pr(1), pyr(1), pr(1), pyr(0), { c: 'mute', w: M.w(S, 'hair'), a: 0.55, wobble: 0 });
    S.line(pr(0), pyr(0), pr(1), pyr(1), { c: 'mute', w: M.w(S, 'fine'), dash: [8, 7], a: 0.6, wobble: 0 });
    S.path(curve, { c: 'ink', w: M.w(S, 'mark'), wobble: 0 });
    G.parts.rocCurve.pts = curve;

    // ghost thresholds (trail) as faint hollow c4 pips on the curve
    const trail = Array.isArray(p.trail) ? p.trail : [];
    trail.forEach((tv, i) => {
      const t = Number(tv);
      if (!Number.isFinite(t) || Math.abs(t - m.tau) < 0.04) return;
      const gx = pr(1 - normCdf((t - m.muNeg) / m.sd)), gy = pyr(1 - normCdf((t - m.muPos) / m.sd));
      if (typeof S.pip === 'function' && Ink.riso) S.pip(gx, gy, L ? 8 : 6, { c: cC, filled: false, seed: 80 + i, a: 0.75 });
      else S.dot(gx, gy, L ? 6 : 4, { c: cC, fc: 'paper', fill: 'solid', w: M.w(S, 'hair'), a: 0.7 });
    });

    // orthogonal projections onto the rate gauges (c2 FPR down, c1 TPR left)
    S.line(r.opX, r.opY, r.opX, pyr(0), { c: cN, w: M.w(S, 'guide'), dash: [7, 6], wobble: 0 });
    S.line(r.opX, r.opY, pr(0), r.opY, { c: cP, w: M.w(S, 'guide'), dash: [7, 6], wobble: 0 });
    K.gauge(pr(0), pyr(0) + 14, s, G.gT, m.fpr, cN, false, 'rl-gx');
    K.gauge(pr(0) - 14 - G.gT, pyr(0), s, G.gT, m.tpr, cP, true, 'rl-gy');

    if (L) {
      const vw = tw('0.00', G.fs), nW = tw(T.fpr, G.fs);
      const ry = pyr(0) + G.rowY;
      K.label(pr(0) - 4, pyr(1) - 30, T.tpr, { anchor: 'end', size: G.fs, fixed: true });
      K.label(pr(1), ry, T.fpr, { anchor: 'end', size: G.fs, fixed: true });
      K.label(pr(0) - 14 - G.gT - 10, clamp(r.opY, pyr(1) + G.fs * 0.6, pyr(0) - G.fs * 0.3), f2(m.tpr), { anchor: 'end', c: cP, font: 'num', size: G.fs, fixed: true });
      const fxHi = pr(1) - nW - 18 - vw / 2;
      if (fxHi >= pr(0) + vw / 2) K.label(clamp(r.opX, pr(0) + vw / 2, fxHi), ry, f2(m.fpr), { c: cN, font: 'num', size: G.fs, fixed: true });
    }
    if (p.showAuc !== false) K.tag(r.aucC[0], r.aucC[1], `${T.auc} ${f2(m.auc)}`, { c: cC, size: G.aucFs });
    // the lit operating point (c3 focus hue = tau tag = tether)
    if (typeof S.pip === 'function' && Ink.riso) S.pip(r.opX, r.opY, L ? 15 : 10, { c: cA, live: 1, seed: 79 });
    else M.dataPoint(S, r.opX, r.opY, { c: cA, r: L ? 9 : 6 });
  }

  function drawSmall(S, box, m, ctx) {
    const M = Ink.micro;
    const K = kit(S, true);
    const cP = ctx.palette.subject, cN = ctx.palette.opposer, cA = ctx.palette.answer, cC = ctx.palette.control;
    const lw = box.w * 0.5, rx = box.x + box.w * 0.56, rw = box.w * 0.4;
    const lo = Math.min(m.muNeg, m.muPos) - 2.4 * m.sd, hi = Math.max(m.muNeg, m.muPos) + 2.4 * m.sd;
    const d = { lo, hi, base: box.y + box.h * 0.8, H: box.h * 0.55, px: (v) => box.x + 4 + ((v - lo) / (hi - lo)) * (lw - 8) };
    const tauC = clamp(m.tau, lo + 0.02, hi - 0.02);
    K.wash(densPts(d, m.muPos, m.sd, tauC, hi), cP, 83);
    K.crayon(densPts(d, m.muNeg, m.sd, tauC, hi), cN, 82);
    S.line(box.x + 4, d.base, box.x + lw - 4, d.base, { c: 'ink', w: M.w(S, 'fine'), wobble: 0 });
    S.path(densCurve(d, m.muNeg, m.sd), { c: cN, w: M.w(S, 'guide'), wobble: 0 });
    S.path(densCurve(d, m.muPos, m.sd), { c: cP, w: M.w(S, 'guide'), wobble: 0 });
    const bx = d.px(tauC);
    S.line(bx, box.y + box.h * 0.12, bx, d.base + 4, { c: cC, w: M.w(S, 'mark'), wobble: 0 });
    const s = Math.min(rw, box.h * 0.6), ry = box.y + (box.h - s) / 2;
    const pr = (v) => rx + v * s, pyr = (v) => ry + s - v * s;
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const t = hi + 3 * m.sd - ((hi - lo + 6 * m.sd) * i) / 32;
      pts.push([pr(1 - normCdf((t - m.muNeg) / m.sd)), pyr(1 - normCdf((t - m.muPos) / m.sd))]);
    }
    K.wash(pts.concat([[pr(1), pyr(0)]]), cP, 74);
    S.poly(rectPts(rx, ry, s, s), { c: 'ink', fill: null, w: M.w(S, 'fine'), sharp: true, wobble: 0, off: false, reg: true });
    S.path(pts, { c: 'ink', w: M.w(S, 'guide'), wobble: 0 });
    const ox = pr(m.fpr), oy = pyr(m.tpr);
    if (typeof S.pip === 'function' && Ink.riso) S.pip(ox, oy, 6, { c: cA, live: 1, seed: 79 });
    else M.dataPoint(S, ox, oy, { c: cA, r: 5 });
    return {
      blade: { x: bx - 4, y: box.y + box.h * 0.12, w: 8, h: box.h * 0.7 },
      rocPlot: { x: rx, y: ry, w: s, h: s },
      point: { x: ox - 6, y: oy - 6, w: 12, h: 12, cx: ox, cy: oy, r: 6 },
    };
  }

  const spec = Ink.comp.define('rocLinked', {
    domain: 'stats',
    tags: ['roc', 'threshold', 'distributions', 'auc', 'classification'],
    summary: 'Overlaid class score densities cut by a c4 wax threshold blade (TP wash + FP crayon accepted, FN/TN hatch rejected), c3 tau tag tethered to the lit ROC pip, grounded ROC with rate gauges and c4 AUC pill. parts dist / roc stand alone.',
    driverParam: 'tau',
    params: {
      muNeg: 'number', muPos: 'number', sd: 'number', tau: 'number', trail: 'list', showAuc: 'bool',
      parts: 'list', labels: 'object', pen: 'string',
    },
    defaults: {
      muNeg: 0.0,
      muPos: 1.5,
      sd: 0.85,
      tau: 0.9,
      trail: [0.2, 0.9, 1.5],
      showAuc: true,
      parts: ['dist', 'roc'],
      labels: Object.assign({}, LABELS),
    },
    states: {
      low: { tau: 0.2 },
      mid: { tau: 0.9 },
      high: { tau: 1.5 },
    },
    parts: ['distPos', 'distNeg', 'tp', 'fn', 'fp', 'tn', 'blade', 'axis', 'rocPlot', 'rocCurve', 'point', 'fprProj', 'tprProj', 'auc'],
    recompute(p) {
      return computeMetrics(p);
    },
    draw(S, box, p, ctx) {
      const m = computeMetrics(p);
      if (ctx.lod === 's') return { parts: drawSmall(S, box, m, ctx), readouts: m };
      const T = labelsOf(p);
      const has = partsOf(p);
      const G = rocGeom(box, m, T, ctx.lod, has);
      const K = kit(S, ctx.mute);
      const M = Ink.micro;
      const cA = ctx.palette.answer;
      // V5 dim: the lit tau tag / ROC pip are this comp's own accents; they must not fade the rest of it
      const keep = (fn) => (typeof S.g === 'function' ? S.g({ dim: false }, fn) : fn());
      keep(() => {
        if (G.dist) drawDist(S, G, m, T, ctx, K);
        if (G.roc) drawRoc(S, G, m, T, p, ctx, K);
        if (G.dist) {
          const d = G.dist;
          // tau tag in the focus hue c3 (same hue as the lit ROC pip): one visual link, crisp ink text
          const tb = K.tag(d.tagX, d.tagCY, `${tauTex(T.tau)} = ${f2(m.tau)}`, { math: true, c: cA, size: G.tagFs, live: 1 });
          if (G.roc) {
            const sx = tb ? d.tagX : d.bx;
            const sy = tb ? d.tagCY - d.tH / 2 - 4 : d.bladeTop;
            S.path([[sx, sy], [sx, d.tY], [G.roc.opX, d.tY], [G.roc.opX, G.roc.opY - (G.L ? 22 : 14)]],
              { c: cA, w: M.w(S, 'guide'), dash: [9, 7], a: 0.8, wobble: 0 });
          }
        }
      });
      return { parts: G.parts, readouts: m };
    },
  });

  if (spec) {
    spec.geom = function (box, state, size) {
      const p = Object.assign({}, spec.defaults, state || {});
      if ((size || 'l') === 's') return {};
      return rocGeom(box, computeMetrics(p), labelsOf(p), size || 'l', partsOf(p)).parts;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
