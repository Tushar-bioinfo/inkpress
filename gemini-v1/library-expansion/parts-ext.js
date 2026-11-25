(function (global) {
  'use strict';

  // Inkpress V3 detailed library assets (parts). Each asset is a registered Ink.comp
  // (instrument register: reg true, wobble 0, no print offset, flat solid tints only)
  // with three detail levels q = 0 | 1 | 2 (default 2) and named sub-parts, so every
  // Ink.fx motion can target the whole asset or one of its parts.
  //
  //   Ink.comp.render(S, 'bayesSquare', box, { q: 2, params: { prior: 0.3 } })
  //     -> { parts: { tp, fp, fn, tn, ratioBar, ... }, readouts: { ppv, ..., tex: [...] } }
  //
  // The legacy S.part(name, x, y, size, params) form keeps working: it draws the same
  // asset centred on (x, y), `size` tall. Ink.extLib is the shared kit; tiles-ext.js
  // builds the tile assets on it. Digits and pips never sit on a halftone: every fill
  // behind text is a flat solid tint (Ink.micro.cell for number cells).
  const Ink = (global.Ink = global.Ink || {});
  Ink._partsExtMeta = Ink._partsExtMeta || {};
  Ink._extAssets = Ink._extAssets || {};

  // ---------- small maths ----------
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const seg = (d, a, b) => clamp((d - a) / (b - a), 0, 1);
  const easeIO = (p) => { const x = clamp(p, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const easeOut = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
  const hash01 = (k, seed) => {
    if (typeof Ink.hash01 === 'function') return Ink.hash01(String(k), seed || 1);
    let h = (2166136261 ^ (seed | 0)) >>> 0;
    const s = String(k);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  };
  const fmt = (v, dec) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return String(v);
    const d = dec != null ? dec : 2;
    const eps = 0.5 * Math.pow(10, -d);
    const s = Math.abs(n) < eps ? (0).toFixed(d) : Math.abs(n).toFixed(d);
    return (n <= -eps ? '−' : '') + s;
  };
  const texNum = (v, dec) => fmt(v, dec).replace('−', '-');
  const bboxOf = (pts) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) {
      if (x < x0) x0 = x; if (y < y0) y0 = y;
      if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const ptsPart = (pts, extra) => Object.assign({ pts, box: bboxOf(pts), from: pts[0], to: pts[pts.length - 1] }, extra || {});
  const boxPart = (x, y, w, h, extra) => Object.assign({ x, y, w, h }, extra || {});
  const discPart = (cx, cy, r, extra) => Object.assign({ cx, cy, r, box: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r } }, extra || {});
  const padBox = (b, pad) => ({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 });
  const inBox = (x, y, b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

  function segHitsBox(x0, y0, x1, y1, b) {
    if (inBox(x0, y0, b) || inBox(x1, y1, b)) return true;
    const edges = [
      [b.x, b.y, b.x + b.w, b.y], [b.x + b.w, b.y, b.x + b.w, b.y + b.h],
      [b.x, b.y + b.h, b.x + b.w, b.y + b.h], [b.x, b.y, b.x, b.y + b.h],
    ];
    for (const [ax, ay, bx, by] of edges) {
      const d = (x1 - x0) * (by - ay) - (y1 - y0) * (bx - ax);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((ax - x0) * (by - ay) - (ay - y0) * (bx - ax)) / d;
      const v = ((ax - x0) * (y1 - y0) - (ay - y0) * (x1 - x0)) / d;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return true;
    }
    return false;
  }
  // Liang-Barsky: the piece of segment (x0,y0)-(x1,y1) inside box b, or null. Lines are cut here, not by
  // S.clip, because the lint reads a clipped line at its full length.
  function clipSeg(x0, y0, x1, y1, b) {
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dy = y1 - y0;
    const tests = [[-dx, x0 - b.x], [dx, b.x + b.w - x0], [-dy, y0 - b.y], [dy, b.y + b.h - y0]];
    for (const [pp, qq] of tests) {
      if (pp === 0) { if (qq < 0) return null; continue; }
      const r = qq / pp;
      if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    if (t1 - t0 < 1e-6) return null;
    return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1];
  }
  function polyHitsBox(pts, b) {
    if (!pts) return false;
    for (let i = 1; i < pts.length; i++) {
      if (segHitsBox(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], b)) return true;
    }
    return false;
  }
  // Text box estimate (centre anchor), matching Ink.micro.label's estimate.
  function textBox(cx, cy, str, size, anchor, isMath) {
    const clean = isMath ? String(str).replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}]/g, '') : String(str);
    const w = Math.max(size * 0.85, clean.length * size * (isMath ? 0.56 : 0.6));
    const h = size * 0.94;
    const x = anchor === 'start' ? cx : anchor === 'end' ? cx - w : cx - w * 0.5;
    return { x, y: cy - h * 0.5, w, h };
  }
  // Point at fraction u along a polyline.
  function alongPts(pts, u) {
    if (!pts || !pts.length) return [0, 0];
    if (pts.length === 1) return pts[0].slice();
    let total = 0;
    const L = [0];
    for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(total); }
    const target = clamp(u, 0, 1) * total;
    for (let i = 1; i < pts.length; i++) {
      if (L[i] >= target) {
        const f = (target - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]);
        return [mix(pts[i - 1][0], pts[i][0], f), mix(pts[i - 1][1], pts[i][1], f)];
      }
    }
    return pts[pts.length - 1].slice();
  }
  function slicePts(pts, u) {
    if (!pts || pts.length < 2 || u >= 1) return pts ? pts.slice() : [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const target = clamp(u, 0, 1) * total;
    const out = [pts[0]];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc + d >= target) {
        const f = (target - acc) / Math.max(1e-9, d);
        out.push([mix(pts[i - 1][0], pts[i][0], f), mix(pts[i - 1][1], pts[i][1], f)]);
        return out;
      }
      acc += d;
      out.push(pts[i]);
    }
    return out;
  }
  function bezier(p0, p1, p2, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, v = 1 - t;
      out.push([v * v * p0[0] + 2 * v * t * p1[0] + t * t * p2[0], v * v * p0[1] + 2 * v * t * p1[1] + t * t * p2[1]]);
    }
    return out;
  }

  const erf = (x) => {
    const sg = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
    return sg * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
  };
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

  const STROKE = { hair: 1.25, fine: 2, guide: 3, mark: 5, hero: 7 };

  // ---------- the environment each asset draws with ----------
  // lim: the smallest short side (px) for q = 1 and q = 2; an asset with dense labels asks for more.
  function makeEnv(S, box, p, ctx, lim) {
    const M = Ink.micro || null;
    const c = ctx || {};
    const pal = c.palette || { subject: 'c1', opposer: 'c2', answer: 'c3', control: 'c4' };
    const dark = Boolean(c.dark || (S && S.pal && S.pal.dark));
    const mute = Boolean(c.mute || (S && S._inkMute) || global.__inkMute);
    const short = Math.min(box.w, box.h);
    const q1Min = (lim && lim.q1) || 220, q2Min = Math.max(q1Min, (lim && lim.q2) || 340);
    const qCap = short < q1Min ? 0 : short < q2Min ? 1 : 2;
    const qReq = p && p.q != null ? clamp(Math.round(Number(p.q)), 0, 2) : 2;
    const prog = p && p.draw != null ? clamp(Number(p.draw), 0, 1) : 1;
    const E = {
      S, box, p: p || {}, ctx: c, M, dark, mute,
      q: Math.min(qReq, p && p.qForce ? 2 : qCap),
      prog,
      c1: (p && p.c) || pal.subject || 'c1',
      c2: (p && p.altC) || pal.opposer || 'c2',
      c3: (p && p.ansC) || pal.answer || 'c3',
      c4: (p && p.ctrlC) || pal.control || 'c4',
      clamp, mix, seg, easeIO, easeOut, hash01, fmt, texNum, bboxOf, rectPts, ptsPart, boxPart, discPart,
      alongPts, slicePts, bezier, textBox, polyHitsBox, segHitsBox, padBox,
    };
    E.cx = box.x + box.w * 0.5;
    E.cy = box.y + box.h * 0.5;
    E.w = (tok) => {
      if (M && typeof M.w === 'function') return M.w(S, tok);
      const px = typeof tok === 'number' ? tok : (STROKE[tok] || 2);
      return dark && px < 1.5 ? 1.5 : px;
    };
    // Flat tint strength, a little stronger on night paper so tints still read.
    E.tint = (a) => (dark ? Math.min(0.9, a * 1.4) : a);
    // Draw-on staging for the legacy tile form (prog < 1): frame, then structure, then marks.
    E.stage = (k) => {
      if (prog >= 1) return 1;
      const win = k <= 0 ? [0, 0.45] : k === 1 ? [0.22, 0.85] : [0.55, 1];
      return easeOut(seg(prog, win[0], win[1]));
    };
    const base = (o, defW) => Object.assign({ c: 'ink', w: E.w(defW || 'fine'), wobble: 0, off: false, reg: true }, o || {});
    E.line = (x1, y1, x2, y2, o) => { S.line(x1, y1, x2, y2, base(o)); };
    E.path = (pts, o) => { if (pts && pts.length >= 2) S.path(pts, base(o)); };
    E.poly = (pts, o) => { if (pts && pts.length >= 3) S.poly(pts, Object.assign({ sharp: true }, base(o))); };
    E.rect = (x, y, w, h, o) => {
      const st = base(Object.assign({ fill: null }, o || {}));
      if (M && typeof M.rectSharp === 'function') M.rectSharp(S, x, y, w, h, st);
      else S.poly(rectPts(x, y, w, h), Object.assign({ sharp: true }, st));
    };
    E.fillRect = (x, y, w, h, col, alpha, o) => {
      if (w <= 0.5 || h <= 0.5) return;
      E.rect(x, y, w, h, Object.assign({ c: col, fc: col, fill: 'solid', fillAlpha: alpha, w: 0 }, o || {}));
    };
    E.dot = (x, y, r, o) => { S.dot(x, y, r, Object.assign({ c: 'ink', wobble: 0, off: false, reg: true }, o || {})); };
    E.disc = (x, y, r, col, o) => {
      const oo = o || {};
      E.dot(x, y, r, { c: oo.ring || 'ink', fc: col, fill: 'solid', fillAlpha: oo.fillAlpha != null ? oo.fillAlpha : 1, w: oo.ringW != null ? oo.ringW : E.w('fine'), a: oo.a });
    };
    E.hollow = (x, y, r, col, o) => {
      const oo = o || {};
      E.dot(x, y, r, { c: col, fc: 'paper', fill: 'solid', fillAlpha: 1, w: oo.w || E.w('fine'), a: oo.a });
    };
    E.circle = (cx, cy, r, o) => { S.circle(cx, cy, r, Object.assign({ fill: null, overshoot: 0 }, base(o))); };
    E.arc = (cx, cy, r, a0, a1, o) => {
      const pts = [];
      const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 6));
      for (let i = 0; i <= n; i++) {
        const t = ((a0 + (a1 - a0) * (i / n)) * Math.PI) / 180;
        pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
      }
      E.path(pts, o);
      return pts;
    };
    E.head = (x, y, ang, len, col, o) => {
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const spread = len * 0.55;
      const pts = [
        [x, y],
        [x - ux * len - uy * spread, y - uy * len + ux * spread],
        [x - ux * len * 0.72, y - uy * len * 0.72],
        [x - ux * len + uy * spread, y - uy * len - ux * spread],
      ];
      S.poly(pts, Object.assign({ sharp: true, c: col, fc: col, fill: 'solid', fillAlpha: 1, w: 0, wobble: 0, off: false, reg: true }, o || {}));
    };
    // Text: >= 34 px, placed where asked (fixed) unless free is set; returns the box drawn.
    E.text = (str, x, y, o) => {
      const oo = o || {};
      if (mute || str == null || str === '') return null;
      if (oo.minQ != null && E.q < oo.minQ) return null;
      const size = Math.max(34, Number(oo.size) || 36);
      const isMath = Boolean(oo.math);
      if (M && typeof M.label === 'function') {
        return M.label(S, String(str), [x, y], {
          size, c: oo.c || 'ink', a: oo.a, anchor: oo.anchor || 'middle', math: isMath,
          font: oo.font || 'num', fixed: !oo.free, avoidObstacles: Boolean(oo.free),
          knockoutPill: oo.pill || false, prefer: oo.prefer, clear: oo.clear,
        });
      }
      if (isMath && typeof S.math === 'function') S.math(x, y, String(str), { size, c: oo.c || 'ink', a: oo.a, anchor: oo.anchor || 'middle' });
      else if (typeof S.label === 'function') S.label(x, y, String(str), { size, c: oo.c || 'ink', a: oo.a, anchor: oo.anchor || 'middle', font: oo.font || 'num', preserveCase: true });
      return textBox(x, y, str, size, oo.anchor, isMath);
    };
    E.tex = (str, x, y, o) => E.text(str, x, y, Object.assign({}, o || {}, { math: true }));
    // Multi-line math (a matrix) drawn straight through S.math: its estimate is not a line of text.
    E.texBlock = (str, x, y, o) => {
      const oo = o || {};
      if (mute || (oo.minQ != null && E.q < oo.minQ) || typeof S.math !== 'function') return;
      S.math(x, y, String(str), { size: Math.max(34, Number(oo.size) || 36), c: oo.c || 'ink', a: oo.a, anchor: oo.anchor || 'middle' });
    };
    E.cell = (b, val, o) => {
      const oo = Object.assign({}, o || {});
      if (E.q < 2 || mute) oo.showVal = false;
      if (M && typeof M.cell === 'function') return M.cell(S, b, val, oo);
      E.fillRect(b.x, b.y, b.w, b.h, 'paper', 1);
      E.rect(b.x, b.y, b.w, b.h, { w: E.w('hair'), a: 0.5 });
      if (oo.showVal !== false) E.text(oo.text != null ? oo.text : fmt(val, oo.dec != null ? oo.dec : 1), b.x + b.w / 2, b.y + b.h / 2, { size: oo.size || 36 });
      return { box: b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
    };
    E.vector = (x1, y1, x2, y2, o) => {
      if (M && typeof M.vector === 'function') return M.vector(S, x1, y1, x2, y2, o || {});
      E.line(x1, y1, x2, y2, { c: (o && o.c) || 'c1', w: E.w('mark') });
      E.head(x2, y2, Math.atan2(y2 - y1, x2 - x1), 16, (o && o.c) || 'c1');
      return { from: [x1, y1], to: [x2, y2], tip: [x2, y2], box: bboxOf([[x1, y1], [x2, y2]]) };
    };
    E.quiver = (b, fn, o) => {
      if (M && typeof M.quiver === 'function') return M.quiver(S, b, fn, o || {});
      return null;
    };
    E.fixedPoint = (x, y, kind, o) => {
      if (M && typeof M.fixedPoint === 'function') return M.fixedPoint(S, x, y, kind, o || {});
      if (kind === 'stable') E.disc(x, y, 8, 'c1'); else E.hollow(x, y, 8, 'c2');
      return { cx: x, cy: y, r: 12 };
    };
    E.brace = (x1, y1, x2, y2, o) => {
      if (M && typeof M.brace === 'function') return M.brace(S, x1, y1, x2, y2, o || {});
      E.line(x1, y1, x2, y2, { w: E.w('fine') });
      return { apex: [(x1 + x2) / 2, (y1 + y2) / 2 - 16] };
    };
    E.blunt = (pts, o) => {
      if (M && typeof M.bluntArrow === 'function') return M.bluntArrow(S, pts, o || {});
      E.path(pts, { c: (o && o.c) || 'ink', w: E.w('guide') });
      return null;
    };
    E.clip = (b, fn) => { if (typeof S.clip === 'function') S.clip(b, fn); else fn(); };
    return E;
  }

  // A light ctx for the legacy S.part / Ink.tile forms (no Ink.comp around them).
  function liteCtx(S) {
    return {
      palette: { subject: 'c1', opposer: 'c2', answer: 'c3', control: 'c4' },
      dark: Boolean(S && S.pal && S.pal.dark),
      mute: Boolean((S && S._inkMute) || global.__inkMute),
    };
  }

  const COMMON_PARAMS = { q: 'int', draw: 'number', c: 'string', altC: 'string', ansC: 'string', ctrlC: 'string', qForce: 'bool' };

  // defineAsset registers one asset three ways: Ink.comp (primary), the legacy part or
  // tile (kind), and the catalogue metadata (Ink._extAssets, Ink._partsExtMeta).
  function defineAsset(id, spec) {
    const ar = spec.ar || 1;
    const kind = spec.kind || 'part';
    const drawComp = (S, box, p, ctx) => {
      const E = makeEnv(S, box, p || {}, ctx || liteCtx(S), spec.qMin);
      const out = spec.draw(E, E.p) || {};
      out.parts = out.parts || {};
      out.readouts = out.readouts || {};
      out.readouts.q = E.q;
      return out;
    };
    const lodMin = spec.minBox || {
      s: { w: Math.round(160 * ar), h: 160 },
      m: { w: Math.round(380 * ar), h: 380 },
      l: { w: Math.round(620 * ar), h: 620 },
    };
    if (Ink.comp && typeof Ink.comp.define === 'function') {
      Ink.comp.define(id, {
        domain: spec.domain,
        tags: (spec.tags || []).concat(['ext', 'detailed', kind]),
        summary: spec.use,
        params: Object.assign({}, COMMON_PARAMS, spec.params || {}),
        defaults: spec.defaults || {},
        states: spec.states || {},
        driverParam: spec.driverParam || null,
        lod: { s: Math.round(240 * ar), m: Math.round(680 * ar), l: Math.round(820 * ar) },
        minBox: lodMin,
        parts: spec.parts || [],
        draw: drawComp,
      });
    }
    const meta = {
      id, use: spec.use, pack: 'ext', kind, domain: spec.domain, ar,
      opts: Object.keys(spec.params || {}), parts: (spec.parts || []).slice(),
      driverParam: spec.driverParam || null, words: spec.words || 0, comp: true,
    };
    Ink._extAssets[id] = Object.assign({}, meta, { defaults: spec.defaults || {}, drive: spec.drive || null });
    if (kind === 'part') {
      const legacy = function (S, p, size) {
        const h = size || 260;
        const w = h * ar;
        const params = Object.assign({}, spec.defaults || {}, p || {});
        let res = null;
        const run = () => { res = drawComp(S, { x: -w / 2, y: -h / 2, w, h }, params, liteCtx(S)); };
        if (S && typeof S.g === 'function') S.g({ reg: true }, run); else run();
        return res;
      };
      legacy.use = spec.use;
      legacy.opts = meta.opts;
      legacy.pack = 'ext';
      Ink._partsExtMeta[id] = meta;
      if (typeof Ink.part === 'function') Ink.part(id, legacy);
    }
    return { id, drawComp, meta };
  }

  // Shared plot frame: L axes with optional end ticks; returns the mapping.
  function plotFrame(E, b, o) {
    const oo = o || {};
    const xr = oo.xr || [0, 1], yr = oo.yr || [0, 1];
    const px = (v) => b.x + ((v - xr[0]) / (xr[1] - xr[0])) * b.w;
    const py = (v) => b.y + b.h - ((v - yr[0]) / (yr[1] - yr[0])) * b.h;
    const a = oo.a != null ? oo.a : 1;
    if (oo.frame) {
      E.poly(rectPts(b.x, b.y, b.w, b.h), { c: 'ink', w: E.w('hair'), a: 0.45 * a });
    } else {
      E.path([[b.x, b.y - 6], [b.x, b.y + b.h], [b.x + b.w + 6, b.y + b.h]], { c: 'ink', w: E.w('fine'), a });
    }
    return { px, py, xr, yr, b };
  }

  Ink.extLib = {
    version: 3,
    clamp, mix, seg, easeIO, easeOut, hash01, fmt, texNum, bboxOf, rectPts, ptsPart, boxPart, discPart,
    padBox, inBox, segHitsBox, clipSeg, polyHitsBox, textBox, alongPts, slicePts, bezier,
    makeEnv, liteCtx, defineAsset, plotFrame, STROKE, erf, Phi,
    data: {},
  };

  // ======================================================================
  // 1. bayesSquare: 100 people split by prior, then by test result.
  // ======================================================================
  function pipStep(regions, maxStep) {
    for (let s = maxStep; s >= 6; s -= 0.5) {
      let ok = true;
      for (const r of regions) {
        if (r.n <= 0) continue;
        const cols = Math.floor((r.w - 4) / s), rows = Math.floor((r.h - 4) / s);
        if (cols < 1 || rows < 1 || cols * rows < r.n) { ok = false; break; }
      }
      if (ok) return s;
    }
    return 0;
  }
  function pipGrid(r, step) {
    const cols = Math.max(1, Math.floor((r.w - 4) / step));
    const rows = Math.ceil(r.n / cols);
    const gw = cols * step, gh = rows * step;
    const x0 = r.x + (r.w - gw) / 2 + step / 2;
    const y0 = r.y + (r.h - gh) / 2 + step / 2;
    const out = [];
    for (let i = 0; i < r.n; i++) out.push([x0 + (i % cols) * step, y0 + Math.floor(i / cols) * step]);
    return out;
  }

  defineAsset('bayesSquare', {
    domain: 'stats',
    tags: ['bayes', 'conditional', 'icon-array'],
    use: 'Bayes square: 100 people split by prior, then by test; TP/FP/FN/TN pips and PPV bar',
    ar: 1.15,
    params: { prior: 'number', tpr: 'number', fpr: 'number', n: 'int', cond: 'number' },
    defaults: { prior: 0.28, tpr: 0.86, fpr: 0.18, n: 100, cond: 0 },
    driverParam: 'cond',
    drive: { param: 'cond', from: 0, to: 1 },
    parts: ['square', 'sickCol', 'wellCol', 'tp', 'fp', 'fn', 'tn', 'split', 'ratioBar', 'evidence', 'brace'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const prior = clamp(Number(p.prior), 0.05, 0.95);
      const tpr = clamp(Number(p.tpr), 0.05, 0.98);
      const fpr = clamp(Number(p.fpr), 0.02, 0.95);
      const n = Math.max(10, Math.round(Number(p.n) || 100));
      const cond = clamp(Number(p.cond) || 0, 0, 1);
      const nSick = Math.round(n * prior);
      const nTP = Math.round(nSick * tpr), nFN = nSick - nTP;
      const nWell = n - nSick;
      const nFP = Math.round(nWell * fpr), nTN = nWell - nFP;
      const ppv = nTP / Math.max(1, nTP + nFP);
      const npv = nTN / Math.max(1, nTN + nFN);

      const gut = q >= 1 ? 74 : 8;
      const top = q >= 1 ? 76 : 8;
      const bot = q >= 1 ? 44 : 8;
      const side = Math.max(60, Math.min(box.h - top - bot, box.w - gut * 2));
      const x0 = box.x + (box.w - side) / 2;
      const y0 = box.y + top + (box.h - top - bot - side) / 2;
      const sw = side * (nSick / n);
      const tpH = side * (nTP / Math.max(1, nSick));
      const fpH = side * (nFP / Math.max(1, nWell));
      const xs = x0 + sw;
      const R = {
        tp: { x: x0, y: y0, w: sw, h: tpH, n: nTP, c: E.c1 },
        fn: { x: x0, y: y0 + tpH, w: sw, h: side - tpH, n: nFN, c: E.c1 },
        fp: { x: xs, y: y0, w: side - sw, h: fpH, n: nFP, c: E.c2 },
        tn: { x: xs, y: y0 + fpH, w: side - sw, h: side - fpH, n: nTN, c: 'mute' },
      };
      const negA = 1 - 0.72 * cond;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);

      // Flat tints: test-positive cells stronger, test-negative cells faint.
      E.fillRect(R.tp.x, R.tp.y, R.tp.w, R.tp.h, E.c1, E.tint(0.17), { a: a1 });
      E.fillRect(R.fp.x, R.fp.y, R.fp.w, R.fp.h, E.c2, E.tint(0.17), { a: a1 });
      E.fillRect(R.fn.x, R.fn.y, R.fn.w, R.fn.h, E.c1, E.tint(0.06), { a: a1 * negA });
      E.fillRect(R.tn.x, R.tn.y, R.tn.w, R.tn.h, 'mute', E.tint(0.05), { a: a1 * negA });

      // Splits: prior (column) then the test inside each column.
      E.line(xs, y0, xs, y0 + side, { w: E.w('fine'), a: a1 });
      E.line(x0, y0 + tpH, xs, y0 + tpH, { w: E.w('hair'), a: a1 * 0.8 });
      E.line(xs, y0 + fpH, x0 + side, y0 + fpH, { w: E.w('hair'), a: a1 * 0.8 });
      E.poly(rectPts(x0, y0, side, side), { w: E.w('fine'), a: a0 });

      // 100 people: filled pips test positive, hollow pips test negative.
      const step = pipStep([R.tp, R.fn, R.fp, R.tn], Math.min(34, side / 8));
      const pr = step * 0.31;
      if (step > 0 && pr >= 3.5 && q >= 1) {
        for (const key of ['tp', 'fp', 'fn', 'tn']) {
          const r = R[key];
          const pos = pipGrid(r, step);
          for (const [px, py] of pos) {
            if (key === 'tp' || key === 'fp') E.dot(px, py, pr, { c: r.c, fc: r.c, fill: 'solid', a: a2 });
            else E.hollow(px, py, pr, r.c, { a: a2 * negA, w: E.w('hair') });
          }
        }
      }

      // Evidence outline: the people who tested positive.
      const evPts = [[x0, y0], [x0 + side, y0], [x0 + side, y0 + fpH], [xs, y0 + fpH], [xs, y0 + tpH], [x0, y0 + tpH]];
      if (cond > 0.01) E.poly(evPts, { c: E.c3, w: E.w('mark'), a: cond * a2 });

      // Ratio bar: share of positives who are sick (PPV).
      const barY = y0 + side + 16, barH = 18;
      if (q >= 1) {
        E.fillRect(x0, barY, side * ppv, barH, E.c1, 0.85, { a: a1 });
        E.fillRect(x0 + side * ppv, barY, side * (1 - ppv), barH, E.c2, 0.5, { a: a1 });
        E.poly(rectPts(x0, barY, side, barH), { w: E.w('hair'), a: a1 * 0.7 });
      }

      // Tags: gutters left (sick column) and right (well column); brace above the sick column.
      if (q >= 1) {
        const tl = x0 - 38, tr = x0 + side + 38;
        const tagY = (r) => r.y + r.h / 2;
        const placeL = [['TP', R.tp], ['FN', R.fn]].filter(([, r]) => r.h > 0);
        const placeR = [['FP', R.fp], ['TN', R.tn]].filter(([, r]) => r.h > 0);
        let yLast = -1e9;
        for (const [t, r] of placeL) {
          const yy = Math.max(tagY(r), yLast + 48);
          E.tex(`\\mathrm{${t}}`, tl, Math.min(yy, y0 + side - 10), { size: 34, c: r.c === 'mute' ? 'ink' : r.c, a: a2 });
          yLast = yy;
        }
        yLast = -1e9;
        for (const [t, r] of placeR) {
          const yy = Math.max(tagY(r), yLast + 48);
          E.tex(`\\mathrm{${t}}`, tr, Math.min(yy, y0 + side - 10), { size: 34, c: r.c === 'mute' ? 'ink' : r.c, a: a2 });
          yLast = yy;
        }
        const br = E.brace(x0 + 2, y0 - 8, xs - 2, y0 - 8, { dir: 'up', depth: 16, c: 'ink' });
        const apex = (br && br.apex) || [(x0 + xs) / 2, y0 - 24];
        E.tex(q >= 2 ? `P(D)=${texNum(nSick / n, 2)}` : 'P(D)', Math.max(box.x + 90, apex[0]), apex[1] - 24, { size: 34, a: a2 });
      }

      return {
        parts: {
          square: boxPart(x0, y0, side, side),
          sickCol: boxPart(x0, y0, sw, side, { c: E.c1, weight: nSick / n }),
          wellCol: boxPart(xs, y0, side - sw, side, { c: 'mute', weight: nWell / n }),
          tp: boxPart(R.tp.x, R.tp.y, R.tp.w, R.tp.h, { c: E.c1, weight: nTP / n, n: nTP }),
          fp: boxPart(R.fp.x, R.fp.y, R.fp.w, R.fp.h, { c: E.c2, weight: nFP / n, n: nFP }),
          fn: boxPart(R.fn.x, R.fn.y, R.fn.w, R.fn.h, { c: E.c1, weight: nFN / n, n: nFN }),
          tn: boxPart(R.tn.x, R.tn.y, R.tn.w, R.tn.h, { c: 'mute', weight: nTN / n, n: nTN }),
          split: ptsPart([[xs, y0], [xs, y0 + side]]),
          ratioBar: boxPart(x0, barY, side, barH, { weight: ppv }),
          evidence: ptsPart(evPts.concat([evPts[0]])),
          brace: boxPart(x0, y0 - 40, sw, 40),
        },
        readouts: {
          prior: nSick / n, tpr, fpr, ppv, npv, tp: nTP, fp: nFP, fn: nFN, tn: nTN, n,
          tex: [`P(D\\mid +)=${texNum(ppv, 2)}`, `\\frac{${nTP}}{${nTP}+${nFP}}`],
        },
      };
    },
  });

  // ======================================================================
  // 2. phasePlane: vector field, nullclines, fixed points and one trajectory.
  // ======================================================================
  const PHASE_MODELS = {
    fhn: {
      xr: [-2.4, 2.4], yr: [-1.2, 2.2],
      f: (u, v) => [u - (u * u * u) / 3 - v + 0.5, 0.08 * (u + 0.7 - 0.8 * v)],
      uNull: () => { const o = []; for (let i = 0; i <= 96; i++) { const u = -2.4 + (4.8 * i) / 96; o.push([u, u - (u * u * u) / 3 + 0.5]); } return o; },
      vNull: () => [[-2.4, (-2.4 + 0.7) / 0.8], [2.4, (2.4 + 0.7) / 0.8]],
      fixed: [{ x: -0.805, y: -0.131, kind: 'unstable' }],
      start: [-0.4, -0.5], T: 64, dt: 0.08,
    },
    toggle: {
      xr: [0, 3.4], yr: [0, 3.4],
      f: (u, v) => [2.6 / (1 + v * v * v) - u, 2.6 / (1 + u * u * u) - v],
      uNull: () => { const o = []; for (let i = 0; i <= 80; i++) { const v = (3.4 * i) / 80; o.push([2.6 / (1 + v * v * v), v]); } return o; },
      vNull: () => { const o = []; for (let i = 0; i <= 80; i++) { const u = (3.4 * i) / 80; o.push([u, 2.6 / (1 + u * u * u)]); } return o; },
      fixed: [{ x: 2.59, y: 0.137, kind: 'stable' }, { x: 0.137, y: 2.59, kind: 'stable' }, { x: 1.106, y: 1.106, kind: 'saddle' }],
      start: [0.35, 0.22], T: 22, dt: 0.05,
    },
  };
  PHASE_MODELS.saddle = PHASE_MODELS.toggle;
  function integrate(m) {
    const out = [];
    let [u, v] = m.start;
    const steps = Math.round(m.T / m.dt);
    for (let i = 0; i <= steps; i++) {
      out.push([u, v]);
      const k1 = m.f(u, v);
      const k2 = m.f(u + k1[0] * m.dt * 0.5, v + k1[1] * m.dt * 0.5);
      u += k2[0] * m.dt;
      v += k2[1] * m.dt;
    }
    return out;
  }
  const phaseCache = {};
  const tagCache = {};

  defineAsset('phasePlane', {
    domain: 'bio',
    tags: ['dynamics', 'phase-plane', 'nullcline'],
    use: 'Phase plane: quiver field, two nullclines, fixed points and a traced trajectory with its state',
    ar: 1.2,
    params: { model: 'string', t: 'number' },
    defaults: { model: 'fhn', t: 0.62 },
    states: { fhn: { model: 'fhn' }, toggle: { model: 'toggle' } },
    driverParam: 't',
    drive: { param: 't', from: 0.05, to: 1 },
    parts: ['plane', 'quiver', 'uNullcline', 'vNullcline', 'fixed', 'trajectory', 'state', 'start'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const key = PHASE_MODELS[p.model] ? p.model : 'fhn';
      const m = PHASE_MODELS[key];
      const traj = phaseCache[key] || (phaseCache[key] = integrate(m));
      const mL = q >= 1 ? 58 : 6, mB = q >= 1 ? 56 : 6, mT = 8, mR = 8;
      const pb = { x: box.x + mL, y: box.y + mT, w: box.w - mL - mR, h: box.h - mT - mB };
      const px = (x) => pb.x + ((x - m.xr[0]) / (m.xr[1] - m.xr[0])) * pb.w;
      const py = (y) => pb.y + pb.h - ((y - m.yr[0]) / (m.yr[1] - m.yr[0])) * pb.h;
      const toPx = (pts) => pts.map(([x, y]) => [px(x), py(y)]);
      const inside = (pt) => inBox(pt[0], pt[1], pb);
      const runs = (pts) => {
        const out = [];
        let cur = [];
        for (const pt of pts) {
          if (inside(pt)) cur.push(pt);
          else if (cur.length) { out.push(cur); cur = []; }
        }
        if (cur.length) out.push(cur);
        return out.filter((r) => r.length >= 2);
      };
      const uN = runs(toPx(m.uNull()));
      const vN = runs(toPx(m.vNull()).length === 2 ? (() => {
        const a = toPx(m.vNull()); const o = [];
        for (let i = 0; i <= 40; i++) o.push([mix(a[0][0], a[1][0], i / 40), mix(a[0][1], a[1][1], i / 40)]);
        return o;
      })() : toPx(m.vNull()));
      const trajPx = toPx(traj).filter(inside);
      const t = clamp(Number(p.t), 0, 1);
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);

      // Tag places: walk each nullcline and take the first spot beside it that is clear of
      // every curve, fixed point and other tag (cached per model and plot box).
      const fixedPx = m.fixed.map((f) => [px(f.x), py(f.y)]);
      const avoid = uN.concat(vN, [trajPx]);
      const ck = `${key}|${Math.round(pb.x)}|${Math.round(pb.y)}|${Math.round(pb.w)}|${Math.round(pb.h)}|${q}`;
      let tags = tagCache[ck];
      if (!tags) {
        const tagBoxes = [];
        const free = (b) => b.x >= pb.x + 4 && b.x + b.w <= pb.x + pb.w - 4 && b.y >= pb.y + 4 && b.y + b.h <= pb.y + pb.h - 4
          && !avoid.some((r) => polyHitsBox(r, b))
          && !fixedPx.some(([fx, fy]) => inBox(fx, fy, padBox(b, 18)))
          && !tagBoxes.some((o) => !(o.x > b.x + b.w || o.x + o.w < b.x || o.y > b.y + b.h || o.y + o.h < b.y));
        const place = (runsList, str) => {
          const tb0 = textBox(0, 0, str, 36, 'middle', true);
          for (const run of runsList) {
            const n = run.length;
            const order = [];
            for (let f = 0.8; f >= 0.15; f -= 0.05) order.push(Math.round(f * (n - 1)));
            for (const i of order) {
              const a = run[Math.max(0, i - 1)], b = run[Math.min(n - 1, i + 1)];
              let tx = b[0] - a[0], ty = b[1] - a[1];
              const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
              for (const sgn of [1, -1]) {
                const nx = -ty * sgn, ny = tx * sgn;
                const d = Math.abs(nx) * tb0.w * 0.5 + Math.abs(ny) * tb0.h * 0.5 + 20;
                const x = run[i][0] + nx * d, y = run[i][1] + ny * d;
                const bx = padBox(textBox(x, y, str, 36, 'middle', true), 8);
                if (free(bx)) { tagBoxes.push(bx); return [x, y]; }
              }
            }
          }
          return null;
        };
        tags = { u: q >= 1 ? place(uN, '\\dot u=0') : null, v: q >= 1 ? place(vN, '\\dot v=0') : null, boxes: tagBoxes };
        tagCache[ck] = tags;
      }
      const tagU = tags.u, tagV = tags.v, tagBoxes = tags.boxes;

      E.poly(rectPts(pb.x, pb.y, pb.w, pb.h), { c: 'ink', w: E.w('hair'), a: 0.4 * a0 });
      // Quiver: skip arrows under a tag.
      const sx = pb.w / (m.xr[1] - m.xr[0]), sy = pb.h / (m.yr[1] - m.yr[0]);
      const cols = q >= 2 ? 11 : 8, rows = q >= 2 ? 9 : 7;
      const cw = pb.w / cols, ch = pb.h / rows;
      E.quiver(pb, (u, v, qx, qy) => {
        if (tagBoxes.some((b) => inBox(qx, qy, padBox(b, Math.max(cw, ch) * 0.55)))) return null;
        const mx = m.xr[0] + u * (m.xr[1] - m.xr[0]);
        const my = m.yr[1] - v * (m.yr[1] - m.yr[0]);
        const [du, dv] = m.f(mx, my);
        const vx = du * sx, vy = -dv * sy;
        const mag = Math.hypot(vx, vy);
        if (mag < 1e-6) return null;
        const g = Math.pow(mag, 0.45) / mag;
        return [vx * g, vy * g];
      }, { cols, rows, c: 'mute', a: (E.dark ? 0.6 : 0.55) * a1, maxFrac: 0.72 });

      for (const r of uN) E.path(r, { c: E.c1, w: E.w('guide'), a: a1 });
      for (const r of vN) E.path(r, { c: E.c4, w: E.w('guide'), dash: [10, 8], a: a1 });

      // Trajectory: the whole orbit faint, the part already run strong.
      if (q >= 1) E.path(trajPx, { c: 'ink', w: E.w('hair'), a: 0.32 * a2 });
      const done = slicePts(trajPx, t);
      E.path(done, { c: E.c3, w: E.w('guide'), a: a2 });
      const st = alongPts(trajPx, t);
      const r0 = trajPx[0] || [pb.x, pb.y];
      E.hollow(r0[0], r0[1], 7, 'ink', { a: a2 * 0.8 });

      const fixedParts = {};
      m.fixed.forEach((f, i) => {
        const fp = E.fixedPoint(px(f.x), py(f.y), f.kind, { r: 9, a: a2 });
        fixedParts[i === 0 ? 'fixed' : `fixed${i}`] = discPart(px(f.x), py(f.y), 14, { kind: f.kind, fp });
      });
      E.disc(st[0], st[1], 11, E.c3, { a: a2 });

      if (tagU) E.tex('\\dot u=0', tagU[0], tagU[1], { size: 36, c: E.c1, a: a2 });
      if (tagV) E.tex('\\dot v=0', tagV[0], tagV[1], { size: 36, c: E.c4, a: a2 });
      if (q >= 1) {
        E.tex('u', pb.x + pb.w - 14, pb.y + pb.h + 30, { size: 36, a: a1 });
        E.tex('v', pb.x - 30, pb.y + 22, { size: 36, a: a1 });
      }
      const sv = traj[Math.min(traj.length - 1, Math.round(t * (traj.length - 1)))] || [0, 0];
      const allU = uN.reduce((acc, r) => acc.concat(r), []);
      const allV = vN.reduce((acc, r) => acc.concat(r), []);
      return {
        parts: Object.assign({
          plane: boxPart(pb.x, pb.y, pb.w, pb.h),
          quiver: boxPart(pb.x, pb.y, pb.w, pb.h, { rows, cols }),
          uNullcline: ptsPart(allU.length ? allU : [[pb.x, pb.y], [pb.x + 1, pb.y]], { c: E.c1 }),
          vNullcline: ptsPart(allV.length ? allV : [[pb.x, pb.y], [pb.x + 1, pb.y]], { c: E.c4 }),
          trajectory: ptsPart(trajPx.length ? trajPx : [[pb.x, pb.y], [pb.x + 1, pb.y]]),
          state: discPart(st[0], st[1], 16, { c: E.c3 }),
          start: discPart(r0[0], r0[1], 10),
        }, fixedParts),
        readouts: {
          model: key, t, u: sv[0], v: sv[1],
          tex: [`(u,v)=(${texNum(sv[0], 2)},${texNum(sv[1], 2)})`],
        },
      };
    },
  });

  // ======================================================================
  // 3. geneCircuit: repressilator / toggle / feed-forward loop with levels.
  // ======================================================================
  const smooth = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
  const CIRCUITS = {
    repressilator: {
      nodes: [[0.5, 0.16], [0.82, 0.8], [0.18, 0.8]], letters: ['A', 'B', 'C'],
      edges: [[0, 1, 'rep'], [1, 2, 'rep'], [2, 0, 'rep']],
      level: (i, t) => 0.5 + 0.42 * Math.sin(TAU * (t - i / 3)),
    },
    toggle: {
      nodes: [[0.2, 0.5], [0.8, 0.5]], letters: ['U', 'V'],
      edges: [[0, 1, 'rep', 0.26], [1, 0, 'rep', 0.26]],
      level: (i, t) => { const s = smooth((t - 0.3) / 0.4); return i === 0 ? mix(0.9, 0.12, s) : mix(0.12, 0.9, s); },
    },
    ffl: {
      nodes: [[0.16, 0.62], [0.5, 0.18], [0.84, 0.62]], letters: ['X', 'Y', 'Z'],
      edges: [[0, 1, 'act'], [1, 2, 'act'], [0, 2, 'act']],
      level: (i, t) => {
        const x = smooth((t - 0.08) / 0.08) * (1 - smooth((t - 0.66) / 0.08));
        if (i === 0) return 0.08 + 0.84 * x;
        const y = smooth((t - 0.2) / 0.16) * (1 - smooth((t - 0.76) / 0.12));
        if (i === 1) return 0.08 + 0.84 * y;
        return 0.08 + 0.84 * Math.min(x, smooth((t - 0.32) / 0.14) * (1 - smooth((t - 0.7) / 0.1)));
      },
    },
  };

  defineAsset('geneCircuit', {
    domain: 'bio',
    tags: ['gene', 'network', 'repression', 'oscillator'],
    use: 'Gene circuit: nodes with level gauges, repression and activation edges, a time trace with cursor',
    ar: 1.2,
    params: { motif: 'string', t: 'number' },
    defaults: { motif: 'repressilator', t: 0.18 },
    states: { repressilator: { motif: 'repressilator' }, toggle: { motif: 'toggle' }, ffl: { motif: 'ffl' } },
    driverParam: 't',
    drive: { param: 't', from: 0, to: 1 },
    parts: ['net', 'node0', 'node1', 'node2', 'edge01', 'edge12', 'edge20', 'trace', 'cursor'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const key = CIRCUITS[p.motif] ? p.motif : 'repressilator';
      const C = CIRCUITS[key];
      const t = clamp(Number(p.t), 0, 1);
      const cols = [E.c1, E.c2, E.c4];
      const traceH = q >= 2 ? Math.max(96, box.h * 0.24) : 0;
      const net = { x: box.x + 6, y: box.y + 6, w: box.w - 12, h: box.h - 12 - (traceH ? traceH + 22 : 0) };
      const R = clamp(Math.min(net.w, net.h) * 0.12, 22, 66);
      const ring = R + 9;
      const lv = C.nodes.map((_, i) => clamp(C.level(i, t), 0, 1));
      const pos = C.nodes.map(([u, v]) => [net.x + R + 30 + u * (net.w - 2 * R - 60), net.y + R + 30 + v * (net.h - 2 * R - 60)]);
      const gx = pos.reduce((s, v) => s + v[0], 0) / pos.length;
      const gy = pos.reduce((s, v) => s + v[1], 0) / pos.length;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const parts = { net: boxPart(net.x, net.y, net.w, net.h) };

      // Edges first so nodes sit on top of their ends.
      C.edges.forEach(([i, j, kind, bend], k) => {
        const [x1, y1] = pos[i], [x2, y2] = pos[j];
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
        const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
        const b = (bend != null ? bend : 0.12) * L;
        const mxp = [(x1 + x2) / 2 + nx * b, (y1 + y2) / 2 + ny * b];
        const s0 = [x1 + ux * (ring + 8), y1 + uy * (ring + 8)];
        const s1 = [x2 - ux * (ring + 14), y2 - uy * (ring + 14)];
        const pts = bezier(s0, mxp, s1, 18);
        const ea = (0.38 + 0.62 * lv[i]) * a1;
        const col = kind === 'rep' ? E.c2 : E.c1;
        if (kind === 'rep') {
          E.blunt(pts, { c: col, w: 'guide', a: ea, bar: 13, barW: 'mark' });
        } else {
          const end = pts[pts.length - 1], pre = pts[pts.length - 3];
          E.path(pts.slice(0, -1), { c: col, w: E.w('guide'), a: ea });
          E.head(end[0], end[1], Math.atan2(end[1] - pre[1], end[0] - pre[0]), 18, col, { a: ea });
        }
        parts[`edge${i}${j}`] = ptsPart(pts, { c: col, kind, weight: lv[i] });
      });

      // Nodes: paper disc, level tint, outline, gauge ring, letter.
      pos.forEach(([x, y], i) => {
        const col = cols[i % cols.length];
        E.dot(x, y, R, { c: 'paper', fc: E.dark ? 'paper2' : 'paper', fill: 'solid', fillAlpha: 1, w: 0, a: a0 });
        E.dot(x, y, R, { c: col, fc: col, fill: 'solid', fillAlpha: E.tint(0.1 + 0.5 * lv[i]), w: 0, a: a1 });
        E.circle(x, y, R, { c: 'ink', w: E.w('fine'), a: a0 });
        if (q >= 1) {
          E.circle(x, y, ring, { c: col, w: E.w('hair'), a: 0.35 * a1 });
          if (lv[i] > 0.01) E.arc(x, y, ring, -90, -90 + 360 * lv[i], { c: col, w: E.w('mark'), a: a2 });
        }
        if (R >= 30) E.tex(C.letters[i], x, y, { size: Math.max(36, Math.round(R * 0.72)), a: a2 });
        if (q >= 2) {
          let ux = x - gx, uy = y - gy;
          const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
          const off = ring + 10 + Math.abs(ux) * 44 + Math.abs(uy) * 20;
          E.text(fmt(lv[i], 2), x + ux * off, y + uy * off, { size: 34, c: col, a: a2 });
        }
        parts[`node${i}`] = discPart(x, y, R, { c: col, weight: lv[i] });
      });

      // Time trace with a cursor at t.
      if (traceH) {
        const tb = { x: box.x + 30, y: box.y + box.h - traceH - 6, w: box.w - 60, h: traceH };
        E.path([[tb.x, tb.y], [tb.x, tb.y + tb.h], [tb.x + tb.w, tb.y + tb.h]], { w: E.w('fine'), a: a0 });
        C.nodes.forEach((_, i) => {
          const pts = [];
          for (let s = 0; s <= 80; s++) {
            const u = s / 80;
            pts.push([tb.x + u * tb.w, tb.y + tb.h - 6 - clamp(C.level(i, u), 0, 1) * (tb.h - 14)]);
          }
          E.path(pts, { c: cols[i % cols.length], w: E.w('guide'), a: a1 });
        });
        const cx = tb.x + t * tb.w;
        E.line(cx, tb.y - 4, cx, tb.y + tb.h, { c: E.c3, w: E.w('guide'), a: a2 });
        C.nodes.forEach((_, i) => {
          E.disc(cx, tb.y + tb.h - 6 - lv[i] * (tb.h - 14), 6, cols[i % cols.length], { a: a2, ringW: E.w('hair') });
        });
        parts.trace = boxPart(tb.x, tb.y, tb.w, tb.h);
        parts.cursor = ptsPart([[cx, tb.y], [cx, tb.y + tb.h]]);
      }
      const ro = { motif: key, t };
      lv.forEach((v, i) => { ro[`L${i}`] = v; });
      ro.tex = [`${C.letters[0]}=${texNum(lv[0], 2)}`];
      return { parts, readouts: ro };
    },
  });

  // ======================================================================
  // 4. receptivePatch: input X, kernel K, output Y; one window lit.
  // ======================================================================
  const SOBEL = [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]];
  function patchInput(n) {
    const I = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) {
        const edge = 1 / (1 + Math.exp(-(c - r * 0.55 - n * 0.32) * 1.6));
        row.push(clamp(0.1 + 0.78 * edge + (hash01(`rp${r}:${c}`, 5) - 0.5) * 0.14, 0, 1));
      }
      I.push(row);
    }
    return I;
  }
  function conv(I, K) {
    const n = I.length, k = K.length, m = n - k + 1;
    const out = [];
    for (let r = 0; r < m; r++) {
      const row = [];
      for (let c = 0; c < m; c++) {
        let s = 0;
        for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) s += K[i][j] * I[r + i][c + j];
        row.push(s);
      }
      out.push(row);
    }
    return out;
  }

  Ink.extLib.data.patchInput = patchInput;
  Ink.extLib.data.conv = conv;
  Ink.extLib.data.SOBEL = SOBEL;

  defineAsset('receptivePatch', {
    domain: 'dl',
    tags: ['convolution', 'receptive-field', 'kernel'],
    use: 'Receptive patch: input X with a lit window, signed kernel K, output map Y with the one cell it makes',
    ar: 1.55,
    params: { n: 'int', pos: 'number', r: 'int', col: 'int' },
    defaults: { n: 6, pos: 0.4 },
    driverParam: 'pos',
    drive: { param: 'pos', from: 0, to: 1 },
    parts: ['input', 'window', 'kernel', 'output', 'outCell', 'rays'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const n = clamp(Math.round(Number(p.n) || 6), 4, 9);
      const K = SOBEL, k = 3, m = n - k + 1;
      const I = patchInput(n), Y = conv(I, K);
      let maxY = 0;
      for (const row of Y) for (const v of row) maxY = Math.max(maxY, Math.abs(v));
      let rr, cc;
      if (p.r != null && p.col != null) { rr = clamp(p.r, 0, m - 1); cc = clamp(p.col, 0, m - 1); } else {
        const idx = clamp(Math.floor(clamp(Number(p.pos), 0, 0.9999) * m * m), 0, m * m - 1);
        rr = Math.floor(idx / m); cc = idx % m;
      }
      const lab = q >= 1 ? 52 : 0;
      const baseW = n * 34 + k * 62 + m * 64 + 2 * 30, baseH = Math.max(n * 34, k * 62, m * 64);
      const s = Math.min(box.w / baseW, (box.h - lab) / baseH, 1.7);
      const cI = 34 * s, cK = 62 * s, cO = 64 * s, g = 30 * s;
      // Digits print only where they fit their cell (about 0.52 em per digit at 34 px).
      const fitsK = 2 * 34 * 0.52 + 8 <= cK, fitsO = 3 * 34 * 0.52 + 8 <= cO;
      const totalW = n * cI + k * cK + m * cO + 2 * g;
      const x0 = box.x + (box.w - totalW) / 2;
      const midY = box.y + (box.h - lab) / 2;
      const inB = { x: x0, y: midY - (n * cI) / 2, w: n * cI, h: n * cI };
      const kB = { x: inB.x + inB.w + g, y: midY - (k * cK) / 2, w: k * cK, h: k * cK };
      const oB = { x: kB.x + kB.w + g, y: midY - (m * cO) / 2, w: m * cO, h: m * cO };
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);

      // Input: intensity as a flat tint per cell (no digits on the input).
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        E.fillRect(inB.x + c * cI, inB.y + r * cI, cI, cI, E.c4, E.tint(0.06 + 0.62 * I[r][c]), { a: a1 });
      }
      const grid = (b, rows, cols, cs) => {
        for (let i = 1; i < rows; i++) E.line(b.x, b.y + i * cs, b.x + b.w, b.y + i * cs, { w: E.w('hair'), a: 0.35 * a1 });
        for (let j = 1; j < cols; j++) E.line(b.x + j * cs, b.y, b.x + j * cs, b.y + b.h, { w: E.w('hair'), a: 0.35 * a1 });
        E.poly(rectPts(b.x, b.y, b.w, b.h), { w: E.w('fine'), a: a0 });
      };
      grid(inB, n, n, cI);

      // Kernel: signed number cells.
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
        E.cell({ x: kB.x + j * cK, y: kB.y + i * cK, w: cK, h: cK }, K[i][j], {
          maxAbs: 2, posC: E.c1, negC: E.c2, size: 36, a: a1, showVal: fitsK,
        });
      }
      E.poly(rectPts(kB.x, kB.y, kB.w, kB.h), { w: E.w('fine'), a: a0 });

      // Output: signed tints, only the lit cell carries its number.
      for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
        const v = Y[r][c];
        const col = v >= 0 ? E.c1 : E.c2;
        if (r === rr && c === cc) continue;
        E.fillRect(oB.x + c * cO, oB.y + r * cO, cO, cO, col, E.tint(0.05 + 0.32 * Math.abs(v) / Math.max(1e-6, maxY)), { a: a1 });
      }
      grid(oB, m, m, cO);
      const lit = { x: oB.x + cc * cO, y: oB.y + rr * cO, w: cO, h: cO };
      E.cell(lit, Y[rr][cc], { maxAbs: maxY, posC: E.c1, negC: E.c2, active: true, dec: 1, size: 34, a: a2, showVal: fitsO });

      // Window and the dashed path it takes to the kernel and the output.
      const win = { x: inB.x + cc * cI, y: inB.y + rr * cI, w: k * cI, h: k * cI };
      E.poly(rectPts(win.x, win.y, win.w, win.h), { c: E.c3, w: E.w('mark'), a: a2 });
      const r1 = [[win.x + win.w, win.y + win.h / 2], [kB.x - 6, kB.y + kB.h / 2]];
      const r2 = [[kB.x + kB.w + 6, kB.y + kB.h / 2], [lit.x, lit.y + lit.h / 2]];
      if (q >= 1) {
        E.path(r1, { c: E.c3, w: E.w('guide'), dash: [9, 7], a: a2 });
        E.path(r2, { c: E.c3, w: E.w('guide'), dash: [9, 7], a: a2 });
        E.head(r2[1][0], r2[1][1], Math.atan2(r2[1][1] - r2[0][1], r2[1][0] - r2[0][0]), 14, E.c3, { a: a2 });
        const ly = Math.max(inB.y + inB.h, kB.y + kB.h, oB.y + oB.h) + 32;
        E.tex('X', inB.x + inB.w / 2, ly, { size: 38, a: a1 });
        E.tex('K', kB.x + kB.w / 2, ly, { size: 38, a: a1 });
        E.tex('Y', oB.x + oB.w / 2, ly, { size: 38, a: a1 });
      }
      return {
        parts: {
          input: boxPart(inB.x, inB.y, inB.w, inB.h, { rows: n, cols: n, window: [k, k] }),
          window: boxPart(win.x, win.y, win.w, win.h, { c: E.c3 }),
          kernel: boxPart(kB.x, kB.y, kB.w, kB.h, { rows: k, cols: k }),
          output: boxPart(oB.x, oB.y, oB.w, oB.h, { rows: m, cols: m }),
          outCell: boxPart(lit.x, lit.y, lit.w, lit.h, { c: E.c3 }),
          rays: ptsPart(r1.concat(r2)),
        },
        readouts: { r: rr, col: cc, y: Y[rr][cc], n, k, m, input: I, output: Y, tex: [`y_{${rr}${cc}}=${texNum(Y[rr][cc], 1)}`] },
      };
    },
  });

  // ======================================================================
  // 5. urn: glass urn of coloured balls, one drawn, with a tally.
  // ======================================================================
  defineAsset('urn', {
    domain: 'stats',
    tags: ['probability', 'sampling', 'urn'],
    use: 'Urn: hex-packed coloured balls in a glass urn, one drawn out, with or without replacement, tally',
    ar: 1.1,
    params: { nA: 'int', nB: 'int', nC: 'int', pick: 'number', replace: 'bool' },
    defaults: { nA: 6, nB: 4, nC: 2, pick: 0.62, replace: false },
    driverParam: 'pick',
    drive: { param: 'pick', from: 0, to: 1 },
    parts: ['urn', 'mouth', 'picked', 'tally', 'returnArc'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const counts = [Math.max(0, p.nA | 0), Math.max(0, p.nB | 0), Math.max(0, p.nC | 0)];
      const cols = [E.c1, E.c2, E.c4];
      const total = counts.reduce((s, v) => s + v, 0) || 1;
      const pick = clamp(Number(p.pick), 0, 1);
      const tallyW = q >= 2 ? Math.min(150, box.w * 0.26) : 0;
      // Height leaves room above the rim for the drawn ball and its ring (about 3.1 ball radii).
      const uw = Math.min(box.w - tallyW - 40, (box.h - 24) / 1.19);
      const uh = uw * 0.98;
      const ux = box.x + (box.w - tallyW - uw) / 2;
      const uy = box.y + box.h - uh - 10;
      const rimY = uy + uh * 0.08;
      const br = clamp(uw * 0.09, 14, 48);
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);

      // Body: shoulders in from the rim, round bottom.
      const neck = uw * 0.16;
      const body = [];
      body.push([ux + neck, rimY]);
      body.push([ux + neck * 0.4, rimY + uh * 0.14]);
      body.push([ux, rimY + uh * 0.32]);
      for (let i = 0; i <= 18; i++) {
        const th = Math.PI - (Math.PI * i) / 18;
        body.push([ux + uw / 2 + (uw / 2) * Math.cos(th), uy + uh - uw * 0.36 + uw * 0.36 * Math.sin(th) * 0.95]);
      }
      body.push([ux + uw, rimY + uh * 0.32]);
      body.push([ux + uw - neck * 0.4, rimY + uh * 0.14]);
      body.push([ux + uw - neck, rimY]);
      E.poly(body, { c: 'ink', fc: 'mute', fill: 'solid', fillAlpha: E.tint(0.07), w: E.w('fine'), a: a0 });
      const inner = body.map(([x, y]) => [mix(x, ux + uw / 2, 0.06), y + (y > rimY + 4 ? -8 : 6)]);
      E.path(inner, { c: 'ink', w: E.w('hair'), a: 0.4 * a0 });
      E.line(ux + neck - 14, rimY, ux + neck + 10, rimY, { c: 'ink', w: E.w('mark'), a: a0 });
      E.line(ux + uw - neck - 10, rimY, ux + uw - neck + 14, rimY, { c: 'ink', w: E.w('mark'), a: a0 });
      E.path([[ux + uw * 0.12, rimY + uh * 0.4], [ux + uw * 0.1, rimY + uh * 0.6]], { c: 'paper', w: E.w('guide'), a: 0.75 * a1 });

      // Balls hex-packed from the bottom; colour order mixed by hash.
      const order = [];
      counts.forEach((nc, ci) => { for (let i = 0; i < nc; i++) order.push({ ci, h: hash01(`urn${ci}:${i}`, 3) }); });
      order.sort((a, b) => a.h - b.h);
      const step = br * 2.12;
      const floorY = uy + uh - br - 14;
      const slots = [];
      for (let row = 0; slots.length < order.length && row < 40; row++) {
        const y = floorY - row * step * 0.87;
        const halfW = row < 2 ? uw * (0.3 + row * 0.08) : uw * 0.44;
        const off = row % 2 ? step / 2 : 0;
        for (let x = ux + uw / 2 - halfW + br + off; x <= ux + uw / 2 + halfW - br + 0.1 && slots.length < order.length; x += step) slots.push([x, y]);
      }
      const pickIdx = slots.length ? slots.reduce((bi, s, i) => (s[1] < slots[bi][1] ? i : bi), 0) : -1;
      const parts = {};
      order.forEach((b, i) => {
        if (!slots[i] || i === pickIdx) return;
        const [x, y] = slots[i];
        E.disc(x, y, br, cols[b.ci], { a: a1, fillAlpha: 0.92 });
        parts[`ball${i}`] = discPart(x, y, br, { c: cols[b.ci] });
      });

      // Drawn ball: up through the mouth to a landing spot; back down if replaced.
      const pc = pickIdx >= 0 ? order[pickIdx].ci : 0;
      const start = pickIdx >= 0 ? slots[pickIdx] : [ux + uw / 2, floorY];
      const land = [ux + uw / 2 + uw * 0.36, rimY - br * 2.0];
      const apex = [ux + uw / 2, rimY - br * 2.8];
      const up = bezier(start, [start[0], apex[1] - br], land, 24);
      const out = pick <= 0.55 ? easeIO(pick / 0.55) : 1;
      const back = p.replace && pick > 0.7 ? easeIO((pick - 0.7) / 0.3) : 0;
      let bp = alongPts(up, out);
      const ret = bezier(land, [ux + uw * 0.7, rimY - br * 0.5], [ux + uw / 2 + br, floorY - step * 1.5], 18);
      if (back > 0) bp = alongPts(ret, back);
      if (pickIdx >= 0) {
        E.disc(bp[0], bp[1], br, cols[pc], { a: a2, ringW: E.w('guide') });
        if (q >= 1 && out > 0.05 && back < 0.02) E.circle(bp[0], bp[1], br + 7, { c: E.c3, w: E.w('guide'), a: a2 });
      }
      if (p.replace && q >= 1) {
        E.path(ret.slice(0, -1), { c: 'ink', w: E.w('hair'), dash: [8, 7], a: 0.6 * a2 });
        const e1 = ret[ret.length - 1], e0 = ret[ret.length - 3];
        E.head(e1[0], e1[1], Math.atan2(e1[1] - e0[1], e1[0] - e0[0]), 12, 'ink', { a: 0.6 * a2 });
      }

      // Tally: one swatch and count per colour (left in the urn).
      const left = counts.slice();
      if (pickIdx >= 0 && out >= 1 && back < 1) left[pc] -= 1;
      if (tallyW) {
        const tx = box.x + box.w - tallyW + 24;
        const rows = counts.map((c, i) => i).filter((i) => counts[i] > 0);
        const ty0 = uy + uh * 0.36;
        rows.forEach((ci, k) => {
          const y = ty0 + k * 58;
          E.disc(tx, y, 15, cols[ci], { a: a1 });
          E.text(String(left[ci]), tx + 48, y, { size: 38, anchor: 'start', a: a2 });
        });
        parts.tally = boxPart(tx - 18, ty0 - 24, tallyW - 10, rows.length * 58);
      }
      Object.assign(parts, {
        urn: boxPart(ux, rimY, uw, uy + uh - rimY),
        mouth: boxPart(ux + neck, rimY - 10, uw - 2 * neck, 20),
        picked: discPart(bp[0], bp[1], br, { c: cols[pc] }),
        returnArc: ptsPart(ret),
      });
      const leftTotal = left.reduce((s, v) => s + v, 0) || 1;
      return {
        parts,
        readouts: {
          nA: left[0], nB: left[1], nC: left[2], total: leftTotal, pickedColour: cols[pc], pick,
          pA: counts[pc] / total,
          tex: [`P=\\frac{${counts[pc]}}{${total}}`],
        },
      };
    },
  });

  // ======================================================================
  // 6. rocDial: ROC curve, AUC tint, operating point and a threshold dial.
  // ======================================================================
  defineAsset('rocDial', {
    domain: 'stats',
    tags: ['roc', 'auc', 'threshold', 'classifier'],
    use: 'ROC dial: curve with AUC tint, chance line, operating point with drop lines, threshold dial',
    ar: 1.3,
    params: { tau: 'number', k: 'number', mu1: 'number', mu2: 'number', sd: 'number' },
    defaults: { tau: 0.55, k: 0.28 },
    driverParam: 'tau',
    drive: { param: 'tau', from: 0.15, to: 0.9 },
    parts: ['plot', 'curve', 'auc', 'diag', 'point', 'fprProj', 'tprProj', 'dial', 'needle'],
    words: 3,
    draw(E, p) {
      const { box, q } = E;
      const k = clamp(Number(p.k) || 0.28, 0.05, 1);
      const tau = clamp(Number(p.tau), 0, 1);
      // Power curve TPR = FPR^k, or (with mu1, mu2, sd) the binormal curve of the dist asset,
      // where tau is the cut on the score axis.
      const bi = p.mu1 != null && p.mu2 != null;
      const sd = clamp(Number(p.sd) || 0.12, 0.04, 0.3);
      const fprAt = (c) => 1 - Phi((c - p.mu1) / sd), tprAt = (c) => 1 - Phi((c - p.mu2) / sd);
      const fpr = bi ? fprAt(tau) : clamp(1 - tau, 0.02, 0.98);
      const tpr = bi ? tprAt(tau) : Math.pow(fpr, k);
      const auc = bi ? Phi((p.mu2 - p.mu1) / (sd * Math.SQRT2)) : 1 / (1 + k);
      const mL = q >= 2 ? 96 : q >= 1 ? 40 : 8, mB = q >= 1 ? (q >= 2 ? 96 : 60) : 8, mT = q >= 1 ? 52 : 8;
      const dialW = q >= 2 ? Math.min(170, box.w * 0.26) : 0;
      const L = Math.max(60, Math.min(box.h - mB - mT, box.w - mL - dialW - 16));
      const pb = { x: box.x + mL + (box.w - mL - dialW - 16 - L) / 2, y: box.y + mT, w: L, h: L };
      const P = plotFrame(E, pb, { a: E.stage(0) });
      const a1 = E.stage(1), a2 = E.stage(2);
      const curve = [];
      if (bi) {
        curve.push([P.px(0), P.py(0)]);
        for (let i = 0; i <= 80; i++) { const c = mix(1.25, -0.25, i / 80); curve.push([P.px(fprAt(c)), P.py(tprAt(c))]); }
        curve.push([P.px(1), P.py(1)]);
      } else {
        for (let i = 0; i <= 64; i++) { const x = Math.pow(i / 64, 1.6); curve.push([P.px(x), P.py(Math.pow(x, k))]); }
      }
      E.poly(curve.concat([[P.px(1), P.py(0)], [P.px(0), P.py(0)]]), { c: E.c1, fc: E.c1, fill: 'solid', fillAlpha: E.tint(0.13), w: 0, a: a1 });
      E.line(P.px(0), P.py(0), P.px(1), P.py(1), { c: 'mute', w: E.w('fine'), dash: [9, 8], a: a1 });
      E.path(curve, { c: E.c1, w: E.w('mark'), a: a1 });
      const ox = P.px(fpr), oy = P.py(tpr);
      E.line(ox, oy, ox, P.py(0), { c: E.c3, w: E.w('fine'), dash: [7, 6], a: a2 });
      E.line(ox, oy, P.px(0), oy, { c: E.c3, w: E.w('fine'), dash: [7, 6], a: a2 });
      E.disc(ox, oy, 12, E.c3, { a: a2 });

      if (q >= 1) {
        E.tex('\\mathrm{FPR}', pb.x + pb.w / 2, pb.y + pb.h + (q >= 2 ? 72 : 34), { size: 34, a: a1 });
        E.tex('\\mathrm{TPR}', pb.x + 48, pb.y - 32, { size: 34, a: a1 });
      }
      if (q >= 2) {
        const yv = P.py(0) + 28;
        E.text(fmt(fpr, 2), ox, yv, { size: 34, c: E.c3, a: a2 });
        E.text(fmt(tpr, 2), pb.x - 10, oy, { size: 34, c: E.c3, anchor: 'end', a: a2 });
        if (Math.abs(ox - pb.x) > 90) E.text('0', pb.x, yv, { size: 34, a: a1 });
        if (Math.abs(P.px(1) - ox) > 80) E.text('1', P.px(1), yv, { size: 34, a: a1 });
        if (Math.abs(oy - pb.y) > 46 && pb.y - 30 > 0) E.text('1', pb.x - 10, P.py(1), { size: 34, anchor: 'end', a: a1 });
      }

      // Threshold dial: half gauge, needle at tau.
      let dial = null, needle = null;
      if (dialW) {
        const dr = Math.min(dialW * 0.42, 66);
        const dcx = pb.x + pb.w + 16 + dialW / 2 + 6, dcy = pb.y + pb.h - 40;
        const ang = 180 + 180 * tau;
        const fan = [[dcx, dcy]];
        for (let i = 0; i <= 24; i++) { const th = ((180 + (ang - 180) * (i / 24)) * Math.PI) / 180; fan.push([dcx + dr * Math.cos(th), dcy + dr * Math.sin(th)]); }
        if (tau > 0.01) E.poly(fan, { c: E.c3, fc: E.c3, fill: 'solid', fillAlpha: E.tint(0.18), w: 0, a: a2 });
        E.arc(dcx, dcy, dr, 180, 360, { c: 'ink', w: E.w('fine'), a: a1 });
        E.line(dcx - dr - 6, dcy, dcx + dr + 6, dcy, { c: 'ink', w: E.w('fine'), a: a1 });
        for (const tk of [0, 0.5, 1]) {
          const th = ((180 + 180 * tk) * Math.PI) / 180;
          E.line(dcx + (dr - 10) * Math.cos(th), dcy + (dr - 10) * Math.sin(th), dcx + dr * Math.cos(th), dcy + dr * Math.sin(th), { w: E.w('fine'), a: a1 });
        }
        const th = (ang * Math.PI) / 180;
        const tip = [dcx + (dr - 6) * Math.cos(th), dcy + (dr - 6) * Math.sin(th)];
        E.line(dcx, dcy, tip[0], tip[1], { c: E.c3, w: E.w('mark'), a: a2 });
        E.disc(dcx, dcy, 7, 'ink', { a: a2, ringW: 0 });
        E.tex(`\\tau=${texNum(tau, 2)}`, dcx, dcy + 40, { size: 34, a: a2 });
        dial = discPart(dcx, dcy - dr / 2, dr, { box: { x: dcx - dr, y: dcy - dr, w: 2 * dr, h: dr } });
        needle = ptsPart([[dcx, dcy], tip]);
      }
      return {
        parts: {
          plot: boxPart(pb.x, pb.y, pb.w, pb.h),
          curve: ptsPart(curve, { c: E.c1 }),
          auc: boxPart(pb.x, pb.y, pb.w, pb.h, { weight: auc, c: E.c1 }),
          diag: ptsPart([[P.px(0), P.py(0)], [P.px(1), P.py(1)]]),
          point: discPart(ox, oy, 14, { c: E.c3 }),
          fprProj: ptsPart([[ox, oy], [ox, P.py(0)]]),
          tprProj: ptsPart([[ox, oy], [P.px(0), oy]]),
          dial: dial || discPart(pb.x + pb.w, pb.y + pb.h, 10),
          needle: needle || ptsPart([[ox, oy], [ox, oy + 1]]),
        },
        readouts: { tau, fpr, tpr, auc, tex: [`\\mathrm{AUC}=${texNum(auc, 2)}`] },
      };
    },
  });

  // ======================================================================
  // 7. basisFrame: a 2x2 matrix acting on the plane (through Ink.fx basisShear).
  // ======================================================================
  const F_GLYPH = [[0.2, 0.1], [0.38, 0.1], [0.38, 0.42], [0.66, 0.42], [0.66, 0.57], [0.38, 0.57], [0.38, 0.74], [0.8, 0.74], [0.8, 0.9], [0.2, 0.9]];

  defineAsset('basisFrame', {
    domain: 'math',
    tags: ['linear-algebra', 'basis', 'determinant'],
    use: 'Basis frame: grid, i-hat and j-hat, unit area and an F glyph carried by a 2x2 matrix',
    ar: 1.05,
    params: { m00: 'number', m01: 'number', m10: 'number', m11: 'number', t: 'number' },
    defaults: { m00: 1.35, m01: 0.55, m10: -0.25, m11: 1.05, t: 1 },
    states: { shear: { m00: 1, m01: 0.9, m10: 0, m11: 1 }, flip: { m00: -1, m01: 0.3, m10: 0.2, m11: 1 }, rotate: { m00: 0.8, m01: -0.6, m10: 0.6, m11: 0.8 } },
    driverParam: 't',
    drive: { param: 't', from: 0, to: 1 },
    parts: ['plane', 'iHat', 'jHat', 'unitArea', 'glyph', 'origin'],
    words: 0,
    draw(E, p) {
      const { box, q, S } = E;
      const L = Math.min(box.w, box.h) - 8;
      const pb = { x: box.x + (box.w - L) / 2, y: box.y + (box.h - L) / 2, w: L, h: L };
      const mat = [[Number(p.m00), Number(p.m01)], [Number(p.m10), Number(p.m11)]];
      const t = clamp(Number(p.t), 0, 1);
      const unit = L * 0.2;
      const cx = pb.x + pb.w / 2, cy = pb.y + pb.h / 2;
      const tt = easeIO(t);
      const cur = [[mix(1, mat[0][0], tt), mix(0, mat[0][1], tt)], [mix(0, mat[1][0], tt), mix(1, mat[1][1], tt)]];
      const det = cur[0][0] * cur[1][1] - cur[0][1] * cur[1][0];
      const mapPt = (x, y) => [cx + (cur[0][0] * x + cur[0][1] * y) * unit, cy - (cur[1][0] * x + cur[1][1] * y) * unit];
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const box2 = { x: pb.x, y: pb.y, w: pb.w, h: pb.h };
      E.poly(rectPts(pb.x, pb.y, pb.w, pb.h), { w: E.w('hair'), a: 0.4 * a0 });

      // Ghost of the starting glyph (the fx draws the dashed starting unit square).
      if (q >= 2) E.poly(F_GLYPH.map(([x, y]) => [cx + x * unit, cy - y * unit]), { c: 'mute', w: E.w('fine'), dash: [6, 6], a: 0.5 * a1 });
      const glyphPts = F_GLYPH.map(([x, y]) => mapPt(x, y));
      // Grid lines of the warped plane, cut to the plane box (the fx grid is turned off).
      const drawGrid = (mp) => {
        for (let kk = -6; kk <= 6; kk++) {
          for (const [a, b] of [[mp(kk, -6), mp(kk, 6)], [mp(-6, kk), mp(6, kk)]]) {
            const cs = clipSeg(a[0], a[1], b[0], b[1], pb);
            if (cs) E.line(cs[0], cs[1], cs[2], cs[3], { c: kk ? 'mute' : 'ink', w: E.w('hair'), a: (kk ? 0.3 : 0.5) * a1 });
          }
        }
      };
      const drawGlyph = (S2, info) => {
        drawGrid(info.mapPt);
        const gp = F_GLYPH.map(([x, y]) => info.mapPt(x, y));
        S2.poly(gp, { sharp: true, c: 'ink', fc: E.c2, fill: 'solid', fillAlpha: E.tint(0.55), w: E.w('fine'), wobble: 0, off: false, reg: true, a: a2 });
      };
      let ran = false;
      if (Ink.fx && typeof Ink.fx.run === 'function' && typeof Ink.fx.has === 'function' && Ink.fx.has('basisShear')) {
        try {
          Ink.fx.run(S, 'basisShear', { box: box2, drawFn: drawGlyph }, t, {
            mat, unit, grid: false, c1: E.c1, c2: E.c4, a: a1, mute: E.mute,
          });
          ran = true;
        } catch (err) { ran = false; }
      }
      if (!ran) {
        drawGlyph(S, { mapPt });
        E.poly([mapPt(0, 0), mapPt(1, 0), mapPt(1, 1), mapPt(0, 1)], { c: E.c3, fc: E.c3, fill: 'solid', fillAlpha: 0.16, w: E.w('fine'), a: a1 });
        E.vector(cx, cy, ...mapPt(1, 0), { c: E.c1, w: 'mark' });
        E.vector(cx, cy, ...mapPt(0, 1), { c: E.c4, w: 'mark' });
      }
      // Basis names at the middle of grid cells beside the tips (clear of grid lines).
      if (q >= 1) {
        const inner = padBox(pb, -34);
        const iPos = mapPt(1.5, -0.5), jPos = mapPt(-0.5, 1.5);
        if (inBox(iPos[0], iPos[1], inner)) E.tex('\\hat\\imath', iPos[0], iPos[1], { size: 40, c: E.c1, a: a2 });
        if (inBox(jPos[0], jPos[1], inner)) E.tex('\\hat\\jmath', jPos[0], jPos[1], { size: 40, c: E.c4, a: a2 });
      }
      const i1 = mapPt(1, 0), j1 = mapPt(0, 1);
      const pm = `A=\\begin{pmatrix}${texNum(cur[0][0], 2)}&${texNum(cur[0][1], 2)}\\\\${texNum(cur[1][0], 2)}&${texNum(cur[1][1], 2)}\\end{pmatrix}`;
      return {
        parts: {
          plane: boxPart(pb.x, pb.y, pb.w, pb.h),
          iHat: ptsPart([[cx, cy], i1], { c: E.c1 }),
          jHat: ptsPart([[cx, cy], j1], { c: E.c4 }),
          unitArea: ptsPart([mapPt(0, 0), mapPt(1, 0), mapPt(1, 1), mapPt(0, 1)], { weight: det }),
          glyph: ptsPart(glyphPts, { c: E.c2 }),
          origin: discPart(cx, cy, 10),
        },
        readouts: { det, mat: cur, t, unit, center: [cx, cy], tex: [`\\det A=${texNum(det, 2)}`, pm] },
      };
    },
  });

  // ======================================================================
  // 8. splitTree: one split with tally pips, purity bars and Gini.
  // ======================================================================
  const TREE_DATA = (() => {
    const out = [];
    for (let i = 0; i < 20; i++) {
      const x = (i + 0.5) / 20;
      const pPos = 1 / (1 + Math.exp(-(x - 0.5) * 9));
      out.push({ x, cls: hash01(`tree${i}`, 11) < pPos ? 1 : 0 });
    }
    return out;
  })();
  const gini = (a, b) => { const n = a + b; if (!n) return 0; const pa = a / n, pb = b / n; return 1 - pa * pa - pb * pb; };

  defineAsset('splitTree', {
    domain: 'stats',
    qMin: { q1: 260 },
    tags: ['decision-tree', 'gini', 'split'],
    use: 'Split tree: one threshold on a number line, root and leaves with class pips, purity bars, Gini',
    ar: 1.2,
    params: { thr: 'number' },
    defaults: { thr: 0.42 },
    driverParam: 'thr',
    drive: { param: 'thr', from: 0.2, to: 0.75 },
    parts: ['strip', 'cut', 'root', 'left', 'right', 'edgeL', 'edgeR', 'barRoot', 'barL', 'barR'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const thr = clamp(Number(p.thr), 0.05, 0.95);
      const data = TREE_DATA;
      const L = data.filter((d) => d.x <= thr), Rr = data.filter((d) => d.x > thr);
      const cnt = (arr) => [arr.filter((d) => d.cls === 0).length, arr.filter((d) => d.cls === 1).length];
      const cR = cnt(data), cL = cnt(L), cRt = cnt(Rr);
      const gR = gini(cR[0], cR[1]), gL = gini(cL[0], cL[1]), gRt = gini(cRt[0], cRt[1]);
      const gain = gR - (L.length / data.length) * gL - (Rr.length / data.length) * gRt;
      const cols = [E.c2, E.c1];
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const stripH = q >= 2 ? 62 : 0;
      const parts = {};

      // Number line of x1 with the threshold (q2).
      if (stripH) {
        const sx0 = box.x + 30, sx1 = box.x + box.w - 64, sy = box.y + 30;
        E.line(sx0, sy, sx1, sy, { w: E.w('fine'), a: a0 });
        data.forEach((d) => E.dot(mix(sx0, sx1, d.x), sy, 6.5, { c: cols[d.cls], fc: cols[d.cls], fill: 'solid', a: a1 }));
        const tx = mix(sx0, sx1, thr);
        E.line(tx, sy - 22, tx, sy + 22, { c: E.c3, w: E.w('mark'), a: a2 });
        E.tex('x_1', box.x + box.w - 30, sy, { size: 36, a: a1 });
        parts.strip = boxPart(sx0, sy - 22, sx1 - sx0, 44);
        parts.cut = ptsPart([[tx, sy - 22], [tx, sy + 22]], { c: E.c3 });
      }

      // Tree on its side: root on the left, the two leaves stacked on the right.
      const top = box.y + stripH + 4, bottom = box.y + box.h - 4;
      const cardW = clamp((box.w - 60) / 2.35, 130, 300);
      const pad = 13;
      const step = Math.min(20, (cardW - 2 * pad) / 10);
      const pipR = step * 0.32;
      const headH = q >= 1 ? 42 : 0;
      const leafH = pad + 2 * step + 8 + 14 + (q >= 2 ? 48 : 0) + pad;
      const rootH = leafH + headH;
      const rootX = box.x + 4, rootY = top + (bottom - top - rootH) / 2;
      const leafX = box.x + box.w - cardW - 4;
      const upY = top, loY = bottom - leafH;

      const card = (x, y, h, c, g, name, head) => {
        E.poly(rectPts(x, y, cardW, h), { c: 'ink', fc: E.dark ? 'paper2' : 'paper', fill: 'solid', fillAlpha: 1, w: E.w('fine'), a: a0 });
        if (head) E.tex(head, x + cardW / 2, y + pad + 16, { size: 34, a: a2 });
        const y0 = y + (head ? headH : 0);
        const n = c[0] + c[1];
        let k = 0;
        for (let cls = 0; cls < 2; cls++) for (let i = 0; i < c[cls]; i++, k++) {
          E.dot(x + pad + step / 2 + (k % 10) * step, y0 + pad + step / 2 + Math.floor(k / 10) * step, pipR, { c: cols[cls], fc: cols[cls], fill: 'solid', a: a1 });
        }
        const barY = y0 + pad + 2 * step + 8;
        const bw = cardW - 2 * pad;
        if (n > 0) {
          E.fillRect(x + pad, barY, bw * (c[1] / n), 14, cols[1], 0.85, { a: a1 });
          E.fillRect(x + pad + bw * (c[1] / n), barY, bw * (c[0] / n), 14, cols[0], 0.55, { a: a1 });
        }
        E.poly(rectPts(x + pad, barY, bw, 14), { w: E.w('hair'), a: 0.6 * a1 });
        if (q >= 2) E.tex(`G=${texNum(g, 2)}`, x + cardW / 2, barY + 14 + 25, { size: 34, a: a2 });
        parts[name] = boxPart(x, y, cardW, h, { n, weight: n / data.length });
        parts[`bar${name === 'root' ? 'Root' : name === 'left' ? 'L' : 'R'}`] = boxPart(x + pad, barY, bw, 14);
      };

      const rm = rootY + rootH / 2;
      const eL = [[rootX + cardW, rm - 14], [leafX, upY + leafH / 2]];
      const eR = [[rootX + cardW, rm + 14], [leafX, loY + leafH / 2]];
      E.path(eL, { w: E.w('guide'), a: a1 });
      E.path(eR, { w: E.w('guide'), a: a1 });
      card(rootX, rootY, rootH, cR, gR, 'root', q >= 1 ? `x_1\\le ${texNum(thr, 2)}` : null);
      card(leafX, upY, leafH, cL, gL, 'left', null);
      card(leafX, loY, leafH, cRt, gRt, 'right', null);
      // Branch symbols inside the wedge, a half letter clear of each edge.
      if (q >= 1) {
        const sym = (e, str, sgn) => {
          const mx = (e[0][0] + e[1][0]) / 2, my = (e[0][1] + e[1][1]) / 2;
          let dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1];
          const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          let nx = -dy * sgn, ny = dx * sgn;
          if (nx < 0) { nx = -nx; ny = -ny; }
          const tb = textBox(0, 0, str, 34, 'middle', true);
          const d = Math.abs(nx) * tb.w / 2 + Math.abs(ny) * tb.h / 2 + 18;
          E.tex(str, mx + nx * d, my + ny * d, { size: 34, a: a2 });
        };
        sym(eL, '\\le', 1);
        sym(eR, '>', -1);
      }
      parts.edgeL = ptsPart(eL);
      parts.edgeR = ptsPart(eR);
      return {
        parts,
        readouts: { thr, giniRoot: gR, giniL: gL, giniR: gRt, gain, nL: L.length, nR: Rr.length, tex: [`\\Delta G=${texNum(gain, 3)}`] },
      };
    },
  });

  // ======================================================================
  // 9. fitScatter: points, least-squares line, fitted points and residuals.
  // ======================================================================
  defineAsset('fitScatter', {
    domain: 'stats',
    tags: ['regression', 'residual', 'least-squares'],
    use: 'Fit scatter: points, least-squares line, fitted points and dashed residual tethers',
    ar: 1.25,
    params: { n: 'int', noise: 'number', t: 'number' },
    defaults: { n: 8, noise: 0.2, t: 1 },
    driverParam: 't',
    drive: { param: 't', from: 0, to: 1 },
    parts: ['plot', 'line'],
    words: 1,
    draw(E, p) {
      const { box, q } = E;
      const n = clamp(Math.round(Number(p.n) || 8), 4, 14);
      const noise = clamp(Number(p.noise), 0, 0.5);
      const t = clamp(Number(p.t), 0, 1);
      const xs = [], ys = [];
      for (let i = 0; i < n; i++) {
        const x = 0.08 + (0.84 * (i + 0.5)) / n;
        xs.push(x);
        ys.push(clamp(0.18 + 0.62 * x + (hash01(`fit${i}`, 7) - 0.5) * 2 * noise, 0.04, 0.96));
      }
      const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
      let sxy = 0, sxx = 0;
      for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
      const b1 = sxy / Math.max(1e-9, sxx), b0 = my - b1 * mx;
      // t eases the line in from the flat mean line to the fit.
      const slope = mix(0, b1, easeIO(t)), icpt = mix(my, b0, easeIO(t));
      const hat = (x) => icpt + slope * x;
      let sse = 0;
      for (let i = 0; i < n; i++) sse += (ys[i] - hat(xs[i])) ** 2;
      const mL = q >= 1 ? 48 : 6, mB = q >= 1 ? 50 : 6;
      const pb = { x: box.x + mL, y: box.y + 10, w: box.w - mL - 10, h: box.h - mB - 10 };
      const P = plotFrame(E, pb, { a: E.stage(0) });
      const a1 = E.stage(1), a2 = E.stage(2);
      const l0 = [P.px(0), P.py(hat(0))], l1 = [P.px(1), P.py(hat(1))];
      E.line(l0[0], l0[1], l1[0], l1[1], { c: E.c1, w: E.w('mark'), a: a1 });
      const parts = { plot: boxPart(pb.x, pb.y, pb.w, pb.h), line: ptsPart([l0, l1], { c: E.c1, slope, intercept: icpt }) };
      const res = [];
      for (let i = 0; i < n; i++) {
        const X = P.px(xs[i]), Y = P.py(ys[i]), H = P.py(hat(xs[i]));
        res.push(ys[i] - hat(xs[i]));
        if (q >= 1 && Math.abs(Y - H) > 3) E.line(X, Y, X, H, { c: E.c2, w: E.w('fine'), dash: [6, 5], a: a2 });
        if (q >= 1) E.hollow(X, H, 6, E.c3, { a: a2 });
        E.disc(X, Y, q >= 1 ? 10 : 8, E.c1, { a: a1 });
        parts[`pt${i}`] = discPart(X, Y, 10, { c: E.c1, value: ys[i] });
        parts[`hat${i}`] = discPart(X, H, 6, { c: E.c3, value: hat(xs[i]) });
        parts[`res${i}`] = ptsPart([[X, Y], [X, H]], { weight: ys[i] - hat(xs[i]) });
      }
      if (q >= 1) {
        E.tex('x', pb.x + pb.w - 12, pb.y + pb.h + 30, { size: 36, a: a1 });
        E.tex('y', pb.x - 26, pb.y + 18, { size: 36, a: a1 });
      }
      return {
        parts,
        readouts: {
          slope, intercept: icpt, sse, residuals: res, n,
          tex: [`\\hat y=${texNum(icpt, 2)}+${texNum(slope, 2)}x`, `\\mathrm{SSE}=${texNum(sse, 3)}`],
        },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
