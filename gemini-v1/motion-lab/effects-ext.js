(function (global) {
  'use strict';

  // Ink.motion: makes every Ink.fx motion transferable. Render any assets with
  // Ink.comp.render, bind their results under short prefixes, then point a motion at a
  // whole asset or one named part of it:
  //
  //   const fit = Ink.comp.render(S, 'fitScatter', boxA, { q: 2 });
  //   const roc = Ink.comp.render(S, 'rocDial', boxB, { q: 2 });
  //   const B = Ink.motion.bind({ fit, roc });
  //   Ink.motion.run(S, B, 'residualSquare', { from: 'fit.pt3', to: 'fit.hat3' }, p);
  //   Ink.motion.run(S, B, 'pulseCascade', 'gene.edge01', p);
  //   Ink.motion.run(S, B, 'condCrop', { keep: ['bayes.tp', 'bayes.fp'], drop: ['bayes.fn', 'bayes.tn'] }, p);
  //
  // The motions themselves live in engine/fx.js (Ink.fx); this file never replaces them.
  // Ink.fxLegacy.* and Ink.cuts.* keep the old motion-lab call forms working on top.
  const Ink = (global.Ink = global.Ink || {});
  Ink._fxMeta = Ink._fxMeta || {};
  Ink._cutsMeta = Ink._cutsMeta || {};

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const core = () => (Ink.fx && typeof Ink.fx.run === 'function' ? Ink.fx : null);

  function boxOf(a) {
    if (!a) return null;
    if (a.box && a.box.w != null) return a.box;
    if (a.x != null && a.y != null && a.w != null && a.h != null) return { x: a.x, y: a.y, w: a.w, h: a.h };
    if (a.cx != null && a.cy != null) { const r = a.r != null ? a.r : 12; return { x: a.cx - r, y: a.cy - r, w: 2 * r, h: 2 * r }; }
    if (Array.isArray(a) && typeof a[0] === 'number') return { x: a[0] - 8, y: a[1] - 8, w: 16, h: 16 };
    return null;
  }
  function pointOf(a) {
    if (!a) return null;
    if (Array.isArray(a) && typeof a[0] === 'number') return [a[0], a[1]];
    if (a.cx != null && a.cy != null) return [a.cx, a.cy];
    const b = boxOf(a);
    return b ? [b.x + b.w / 2, b.y + b.h / 2] : null;
  }
  function alongPts(pts, u) {
    if (Ink.extLib && typeof Ink.extLib.alongPts === 'function') return Ink.extLib.alongPts(pts, u);
    if (!pts || !pts.length) return null;
    const i = clamp(Math.round(clamp(u, 0, 1) * (pts.length - 1)), 0, pts.length - 1);
    return pts[i].slice();
  }

  // bind({ prefix: compResult, ... }) or bind([[prefix, compResult], ...]) ->
  // { anchors: { 'prefix': whole, 'prefix.part': part }, readouts: { prefix: {...} } }
  function bind(map, into) {
    const out = into || { anchors: {}, readouts: {} };
    const entries = Array.isArray(map) ? map : Object.entries(map || {});
    for (const [prefix, res] of entries) {
      if (!res) continue;
      const parts = res.anchors || res.parts || {};
      for (const [k, v] of Object.entries(parts)) out.anchors[`${prefix}.${k}`] = v;
      if (res.box) {
        const b = res.box.box || res.box;
        out.anchors[prefix] = { id: prefix, box: { x: b.x, y: b.y, w: b.w, h: b.h }, x: b.x, y: b.y, w: b.w, h: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
      }
      out.readouts[prefix] = res.readouts || {};
    }
    return out;
  }

  // One anchor by reference: 'prefix.part', a bare part name (first match), a point or an anchor.
  function resolve(bound, ref) {
    if (ref == null) return null;
    if (typeof ref !== 'string') return ref;
    const A = (bound && bound.anchors) || bound || {};
    if (A[ref]) return A[ref];
    const hit = Object.keys(A).find((k) => k.endsWith(`.${ref}`));
    return hit ? A[hit] : null;
  }

  // Build the anchor object an Ink.fx motion reads, from a short target spec.
  function target(bound, spec) {
    const R = (r) => resolve(bound, r);
    const A = {};
    if (typeof spec === 'function') { A.drawFn = spec; return A; }
    const isAnchor = (o) => Boolean(o) && typeof o === 'object' && (
      (Array.isArray(o) && typeof o[0] === 'number') || typeof o.cx === 'number'
      || (o.box && typeof o.box === 'object') || (typeof o.x === 'number' && typeof o.w === 'number'));
    if (typeof spec === 'string' || isAnchor(spec)) {
      const a = R(spec);
      if (a) {
        A.target = a;
        A.from = a;
        const b = boxOf(a);
        if (b) A.box = b;
        if (a.pts) A.pts = a.pts;
        if (a.rows) A.rows = a.rows;
        if (a.cols) A.cols = a.cols;
      }
      return A;
    }
    const s = spec || {};
    if (s.from != null) A.from = R(s.from);
    if (s.to != null) A.to = R(s.to);
    if (s.target != null) { A.target = R(s.target); if (!A.from) A.from = A.target; }
    if (s.box != null) A.box = boxOf(R(s.box)) || s.box;
    if (s.pts != null) {
      if (Array.isArray(s.pts) && Array.isArray(s.pts[0])) A.pts = s.pts;
      else { const a = R(s.pts); if (a && a.pts) A.pts = a.pts; }
    }
    const boxList = (refs) => (refs || []).map((r) => {
      const a = R(r);
      const b = boxOf(a);
      return b ? Object.assign({}, b, { c: a.c, weight: a.weight }) : null;
    }).filter(Boolean);
    if (s.keep) A.keepBoxes = boxList(s.keep);
    if (s.drop) A.dropBoxes = boxList(s.drop);
    if (typeof s.drawFn === 'function') A.drawFn = s.drawFn;
    for (const k of ['texA', 'texB', 'prompt']) if (s[k] != null) A[k] = s[k];
    if (!A.box && A.target) A.box = boxOf(A.target);
    return A;
  }

  // run(S, bound, fxId, targetSpec, p, opts): one motion on any asset or part.
  function run(S, bound, fxId, spec, p, opts) {
    const F = core();
    if (!F) return null;
    const A = target(bound, spec);
    const o = Object.assign({}, opts || {});
    A.readouts = o.readouts || (bound && bound.readouts) || {};
    if (A.rows && o.rows == null) o.rows = A.rows;
    if (A.cols && o.cols == null) o.cols = A.cols;
    return F.run(S, fxId, A, p, o);
  }

  // Local progress of item i of n when n copies of a motion overlap (0 = in sequence, 1 = together).
  function stagger(p, i, n, overlap) {
    const ov = clamp(overlap != null ? overlap : 0.5, 0, 1);
    const N = Math.max(1, n);
    const span = 1 / (N - (N - 1) * ov);
    const t0 = i * span * (1 - ov);
    return clamp((p - t0) / span, 0, 1);
  }

  // What each motion reads, in Ink.motion target-spec form.
  const SPEC_HELP = {
    residualSquare: "{ from: 'a.pt0', to: 'a.hat0' }",
    dualSync: "{ from: 'a.handle', to: 'b.point' } + opts.carry { from: 'a.fpr' }",
    pulseCascade: "'a.edge01' (a part with pts) or { from, to }",
    sweep: "'a.grid' (a part with rows/cols) + opts.window [kr, kc]",
    basisShear: "{ box: 'a.input', drawFn(S, { mapPt }) } + opts.mat",
    condCrop: "{ keep: ['a.tp', 'a.fp'], drop: ['a.fn', 'a.tn'] }",
    ghostTrail: "(u, k, info) => draw the moving part at progress u",
    ponder: "'a.plot' + opts.prompt",
    texMorph: "{ from: 'a.square', texA, texB }",
    bluntArrow: "{ from: 'a.node0', to: 'a.node1' } or { pts }",
  };
  function needs(fxId) {
    const F = core();
    if (F && typeof F.has === 'function' && F.has(fxId)) return F.get(fxId).needs.slice();
    return (Ink._fxMeta[fxId] && Ink._fxMeta[fxId].needs) || [];
  }
  function list() {
    const F = core();
    const base = F && typeof F.list === 'function' ? F.list() : Object.values(Ink._fxMeta);
    return base.map((m) => Object.assign({}, m, { spec: SPEC_HELP[m.id] || '' }));
  }

  Ink.motion = { bind, resolve, target, run, stagger, needs, list, alongPts, boxOf, pointOf };

  // ---------- catalogue metadata (read by tools-prototype/ink-catalog.mjs) ----------
  const FX_META = [
    ['residualSquare', ['from', 'to'], 'solid residual square between a point and its fit, on the free side'],
    ['dualSync', ['from', 'to'], 'dashed tether and travelling marker linking two parts, carrying a live value'],
    ['pulseCascade', ['pts'], 'weighted pulse along any part path or edge, with wake and arrival ring'],
    ['sweep', ['box'], 'sliding window over any part with rows and cols, optional elimination'],
    ['basisShear', ['box'], '2x2 matrix carrying a grid and any drawing through mapPt'],
    ['condCrop', ['keepBoxes', 'dropBoxes'], 'drop parts fade to hatch, kept parts morph into one ratio bar'],
    ['ghostTrail', ['drawFn'], 'fading echoes of any moving part'],
    ['ponder', ['box'], 'paper scrim and a ? medallion over any part, with a short prompt'],
    ['texMorph', ['box'], 'term-by-term formula morph beside any part'],
    ['bluntArrow', ['pts'], 'flat-bar repression arrow between any two parts'],
  ];
  for (const [id, nd, use] of FX_META) {
    Ink._fxMeta[id] = {
      id, use, needs: nd, api: 'Ink.motion', sig: `Ink.motion.run(S, bound, '${id}', ${SPEC_HELP[id]}, p, opts)`,
      transferable: true, source: 'engine/fx.js',
    };
  }

  // ---------- legacy call forms ----------
  const legacy = {
    texMorph(S, x, y, texA, texB, p, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'texMorph', { from: [x, y] }, p, Object.assign({}, o || {}, { texA, texB }));
    },
    pulseCascade(S, pts, p, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'pulseCascade', { pts }, p, o || {});
    },
    basisShear(S, cx, cy, size, mat, p, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'basisShear', { box: { x: cx - size / 2, y: cy - size / 2, w: size, h: size } }, p, Object.assign({}, o || {}, { mat }));
    },
    residualSquare(S, px, py, pyHat, p, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'residualSquare', { from: [px, py], to: [px, pyHat] }, p, o || {});
    },
    ghostTrail(S, fn, p, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'ghostTrail', { drawFn: (u, k, info) => fn(S, u, k, info) }, p, o || {});
    },
    bluntArrow(S, x0, y0, x1, y1, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'bluntArrow', { pts: [[x0, y0], [x1, y1]] }, 1, o || {});
    },
  };
  Ink.fxLegacy = legacy;

  const cuts = {
    // Two panels drawn by callbacks, linked. A callback may return an anchor (or a comp result).
    dualSync(S, box, leftDraw, rightDraw, p, o) {
      const oo = o || {};
      const gap = oo.gap != null ? oo.gap : 56;
      const wHalf = (box.w - gap) / 2;
      const lb = { x: box.x, y: box.y, w: wHalf, h: box.h };
      const rb = { x: box.x + wHalf + gap, y: box.y, w: wHalf, h: box.h };
      const la = typeof leftDraw === 'function' ? leftDraw(S, lb, p) : null;
      const ra = typeof rightDraw === 'function' ? rightDraw(S, rb, p) : null;
      const pick = (r, b) => (r && (r.cx != null || r.box) ? r : (r && r.parts && oo.part && r.parts[oo.part]) || { box: b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 });
      const F = core(); if (!F) return null;
      return F.run(S, 'dualSync', { from: pick(la, lb), to: pick(ra, rb) }, p, oo);
    },
    sweep(S, box, data, p, o) {
      const F = core(); if (!F) return null;
      const rows = Array.isArray(data) ? data.length : (data && data.rows) || 1;
      const cols = Array.isArray(data) ? (Array.isArray(data[0]) ? data[0].length : data.length) : (data && data.cols) || 1;
      return F.run(S, 'sweep', { box, rows, cols }, p, Object.assign({ rows, cols }, o || {}));
    },
    condCrop(S, box, spec, p, o) {
      const F = core(); if (!F) return null;
      return F.run(S, 'condCrop', { box }, p, Object.assign({}, spec || {}, o || {}));
    },
    ponder(S, prompt, p, o) {
      const F = core(); if (!F) return null;
      const oo = o || {};
      return F.run(S, 'ponder', { box: oo.box || { x: 360, y: 310, w: 1200, h: 460 } }, p, Object.assign({}, oo, { prompt }));
    },
  };
  Ink.cuts = Object.assign(Ink.cuts || {}, cuts);
  for (const id of Object.keys(cuts)) {
    Ink._cutsMeta[id] = {
      id, api: 'Ink.cuts', use: `legacy ${id} cut; delegates to Ink.fx.${id}`,
      sig: id === 'dualSync' ? 'Ink.cuts.dualSync(S, box, leftDraw, rightDraw, p, o)' : `Ink.cuts.${id}(S, ...)`,
      delegates: `Ink.fx.${id}`,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
