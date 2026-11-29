(function (global) {
  'use strict';

  // Ink.fx: Transferable anchor-bound instrument-register motion effects (V3 §4).
  // Pure immediate-mode (S, anchors, p, opts) running in reg:true, off:false, deterministic,
  // palette-token-only, and >= 34 px text. Integrates with Ink.cue ['fx', id, target, opts].
  const Ink = (global.Ink = global.Ink || {});
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const mix = Ink.mix || ((a, b, t) => a + (b - a) * t);
  const seg = (q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1);

  const easeIO = (p) => {
    const t = clamp(p, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const easeOut = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
  const easeBack = (p) => {
    const t = clamp(p, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  const REGISTRY = Object.create(null);
  const ALIASES = Object.create(null);

  function withReg(S, fn, extra) {
    if (Ink.micro && typeof Ink.micro.withReg === 'function') {
      Ink.micro.withReg(S, fn, extra);
    } else if (S && typeof S.g === 'function') {
      S.g(Object.assign({ reg: true }, extra || {}), fn);
    } else if (fn) {
      fn();
    }
  }

  function sw(S, token, scale) {
    if (Ink.micro && typeof Ink.micro.w === 'function') return Ink.micro.w(S, token, scale);
    const tbl = { hair: 1.25, fine: 2, guide: 3, mark: 5, hero: 7 };
    const px = typeof token === 'number' ? token : (tbl[token] || 2);
    return px / Math.max(0.05, Number(scale) || 1);
  }

  function rectReg(S, x, y, w, h, st) {
    const s = st || {};
    if (Ink.micro && typeof Ink.micro.rectSharp === 'function') {
      Ink.micro.rectSharp(S, x, y, w, h, s);
      return;
    }
    S.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], Object.assign({}, s, {
      sharp: true, wobble: 0, off: false, reg: true,
    }));
  }

  function anchorBox(a) {
    if (!a) return null;
    if (a.box && a.box.w != null) return a.box;
    if (a.w != null && a.h != null && a.x != null && a.y != null) {
      return { x: a.x, y: a.y, w: a.w, h: a.h };
    }
    if (a.cx != null && a.cy != null) {
      const r = a.r != null ? a.r : 12;
      return { x: a.cx - r, y: a.cy - r, w: r * 2, h: r * 2 };
    }
    if (Array.isArray(a) && a.length >= 2) {
      return { x: a[0] - 8, y: a[1] - 8, w: 16, h: 16 };
    }
    if (a.x != null && a.y != null) {
      return { x: a.x - 8, y: a.y - 8, w: 16, h: 16 };
    }
    return null;
  }

  function anchorPoint(a) {
    if (!a) return null;
    if (Array.isArray(a) && a.length >= 2 && typeof a[0] === 'number') return [a[0], a[1]];
    if (a.cx != null && a.cy != null) return [a.cx, a.cy];
    if (a.box && a.box.w != null) return [a.box.x + a.box.w * 0.5, a.box.y + a.box.h * 0.5];
    if (a.x != null && a.y != null && a.w != null && a.h != null) return [a.x + a.w * 0.5, a.y + a.h * 0.5];
    if (a.x != null && a.y != null) return [a.x, a.y];
    return null;
  }

  function edgePointToward(a, targetPt) {
    const b = anchorBox(a);
    const c = anchorPoint(a);
    if (!c || !targetPt) return c;
    if (!b || (b.w <= 16 && b.h <= 16)) return c;
    const dx = targetPt[0] - c[0];
    const dy = targetPt[1] - c[1];
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return c;
    const tx = Math.abs(dx) > 1e-6 ? (b.w * 0.5) / Math.abs(dx) : Infinity;
    const ty = Math.abs(dy) > 1e-6 ? (b.h * 0.5) / Math.abs(dy) : Infinity;
    const tEdge = Math.min(tx, ty);
    return [c[0] + dx * tEdge, c[1] + dy * tEdge];
  }

  function quadPts(p0, cp, p1, steps) {
    const n = steps || 18;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const omt = 1 - t;
      out.push([
        omt * omt * p0[0] + 2 * omt * t * cp[0] + t * t * p1[0],
        omt * omt * p0[1] + 2 * omt * t * cp[1] + t * t * p1[1],
      ]);
    }
    return out;
  }

  function boxesHit(a, b, pad) {
    const p = pad || 0;
    return a.x - p < b.x + b.w && a.x + a.w + p > b.x && a.y - p < b.y + b.h && a.y + a.h + p > b.y;
  }

  function resolvePath(root, dotPath) {
    if (!root || !dotPath) return undefined;
    const parts = String(dotPath).split('.');
    let cur = root;
    for (const key of parts) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[key];
    }
    return cur;
  }

  function resolveCarry(carrySpec, readouts) {
    if (carrySpec == null) return null;
    if (typeof carrySpec === 'function') {
      const v = carrySpec(readouts || {});
      return v == null ? null : String(v);
    }
    if (typeof carrySpec === 'object' && carrySpec.from) {
      let val = resolvePath(readouts, carrySpec.from);
      if (val === undefined) return carrySpec.fallback != null ? String(carrySpec.fallback) : null;
      if (typeof val === 'number' && Number.isFinite(val)) {
        const dec = carrySpec.dec != null ? carrySpec.dec : 2;
        const eps = 0.5 * Math.pow(10, -dec);
        const absStr = Math.abs(val) < eps ? (0).toFixed(dec) : Math.abs(val).toFixed(dec);
        const sgn = val <= -eps ? '\u2212' : (carrySpec.sign && val > eps ? '+' : '');
        val = sgn + absStr;
      }
      return (carrySpec.prefix || '') + String(val) + (carrySpec.unit || '') + (carrySpec.suffix || '');
    }
    return String(carrySpec);
  }

  function isMuted(S, opts) {
    return Boolean((opts && opts.mute) || (S && S._inkMute) || global.__inkMute);
  }

  // ---------- V5 drawing helpers (riso-aware; registered fallbacks for headless recorders) ----------
  // The V4 riso primitives (S.cell / S.pip / S.plotBox / S.bar / S.tag / S.focus / S.focusGlow) exist only on
  // a mounted stage. Recorders and test mocks lack them, so every call below has a registered V3 fallback.
  const FX_TAU = Math.PI * 2;
  function isRiso(S) {
    if (Ink.micro && typeof Ink.micro.isRiso === 'function') return Ink.micro.isRiso(S);
    return Boolean(S && typeof S.cell === 'function' && typeof S.pip === 'function' && Ink.riso && typeof Ink.riso.cell === 'function');
  }
  const hasFn = (S, k) => Boolean(S && typeof S[k] === 'function');
  const isDark = (S) => Boolean((S && S.pal && S.pal.dark) || (S && S._pal && S._pal.dark));
  function cumLen(pts) {
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return s;
  }
  // first fraction t (by arc length) of a polyline
  function headOf(pts, t) {
    if (!pts || !pts.length) return [];
    const s = cumLen(pts), L = s[s.length - 1] * clamp(t, 0, 1), out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (s[i] <= L) { out.push(pts[i]); continue; }
      const k = (L - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1]);
      if (k > 0) out.push([mix(pts[i - 1][0], pts[i][0], k), mix(pts[i - 1][1], pts[i][1], k)]);
      break;
    }
    return out;
  }
  function trimEnd(pts, d) {
    const s = cumLen(pts), L = s[s.length - 1];
    return d > 0 ? headOf(pts, Math.max(0, (L - d) / Math.max(1e-6, L))) : pts.slice();
  }
  function trimStart(pts, d) { return trimEnd(pts.slice().reverse(), d).reverse(); }
  // the part of a polyline after fraction t (by arc length)
  function tailOf(pts, t) {
    const s = cumLen(pts);
    return trimStart(pts, s[s.length - 1] * clamp(t, 0, 1));
  }
  function tanEnd(pts) {
    const a = pts[pts.length - 2], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  }
  function circPts(cx, cy, r, n) {
    const k = n || Math.max(28, Math.round(FX_TAU * r / 8)), out = [];
    for (let i = 0; i < k; i++) { const a = i / k * FX_TAU; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return out;
  }
  // rounded-rectangle outline (closed, clockwise from the top-left corner arc)
  function roundRectPts(x, y, w, h, r, step) {
    if (Ink.riso && typeof Ink.riso.rrectPts === 'function') return Ink.riso.rrectPts(x, y, w, h, r, step || 6);
    const q = Math.max(0.5, Math.min(r, w / 2, h / 2)), n = 6, out = [];
    const arc = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * i / n; out.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); } };
    arc(x + q, y + q, Math.PI); arc(x + w - q, y + q, -Math.PI / 2); arc(x + w - q, y + h - q, 0); arc(x + q, y + h - q, Math.PI / 2);
    return out;
  }
  // a thought cloud: |sin| scallops (bumps) on a circle, 84 points
  function cloudPts(cx, cy, r, bumps) {
    const k = bumps || 7, n = 84, out = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * FX_TAU, q = r * (0.84 + 0.2 * Math.abs(Math.sin(k / 2 * a + 0.35)));
      out.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]);
    }
    return out;
  }
  // outline of an anchor grown by pad: rounded box for a box anchor, circle for a point anchor
  function outlineAt(at, pad) {
    if (at.w != null) {
      const h = at.h + 2 * pad;
      return roundRectPts(at.x - pad, at.y - pad, at.w + 2 * pad, h, Math.min(22 + pad * 0.7, h / 2), 6);
    }
    return circPts(at.cx, at.cy, at.r + pad);
  }
  // pieces of a closed outline: n windows per loop, each `fill` of its window long, rotated by `phase` (0..1)
  function brokenPieces(pts, n, fill, phase) {
    const P = pts.concat([pts[0]]), s = cumLen(P), per = s[s.length - 1] || 1, out = [];
    let cur = null;
    for (let i = 0; i < P.length; i++) {
      const u = ((s[i] / per + phase) * n) % 1;
      if (u < fill) (cur = cur || []).push(P[i]);
      else if (cur) { if (cur.length > 1) out.push(cur); cur = null; }
    }
    if (cur && cur.length > 1) out.push(cur);
    return out;
  }
  // broken ripple rings (V5 pulse): ring 0 hugs the item, rings 1-2 spread with k and fade outward
  function rippleRings(S, at, k, st) {
    const s = st || {}, c = s.c || 'c3', a = s.a != null ? s.a : 1, sc = s.scale || 1;
    let reach = 0;
    [[12, 4.6, 1, 0], [30, 3.4, 0.6, 0.17], [48, 2.6, 0.32, 0.33]].forEach(([pad, w, al, ph], j) => {
      const pp = (j === 0 ? pad : pad * (0.55 + 0.45 * k)) * sc;
      const ka = j === 0 ? 1 : al * k;
      if (ka * a > 0.01) {
        brokenPieces(outlineAt(at, pp), at.w != null ? 6 : 4, j === 0 ? 1.01 : 0.62, ph).forEach((pc) => {
          S.path(pc, { c, w: w * sc, a: a * ka, wobble: 0, off: false, reg: true });
        });
      }
      reach = pp + 4;
    });
    return reach;
  }
  // a riso cell (crayon fill + 4B rim); registered solid poly fallback
  function cellReg(S, pts, st) {
    const s = st || {};
    if (isRiso(S)) { S.cell(pts, s); return; }
    S.poly(pts, { c: s.lc || 'ink', fc: s.c || 'c1', fill: 'solid', fillAlpha: s.fillAlpha != null ? s.fillAlpha : 0.5, w: 2, a: s.a, wobble: 0, off: false, reg: true });
  }
  // a riso pip (small body); registered dot fallback
  function pipReg(S, x, y, r, st) {
    const s = st || {};
    if (isRiso(S)) { S.pip(x, y, r, s); return; }
    S.dot(x, y, r, { c: 'ink', fc: s.c || 'ink', fill: 'solid', w: 2, a: s.a, off: false, reg: true });
  }
  // a wax trail: wide translucent band under a crisp core
  function waxPath(S, pts, st) {
    const s = st || {};
    if (!pts || pts.length < 2) return;
    const w = s.w || 4, a = s.a != null ? s.a : 1;
    const fOpts = pickFocusOpts(s);
    S.path(pts, Object.assign({ c: s.c || 'c3', w: w * 4, a: a * 0.24, wobble: 0, off: false, reg: true }, fOpts));
    S.path(pts, Object.assign({ c: s.c || 'c3', w, a, wobble: 0, off: false, reg: true }, fOpts));
  }
  function pickFocusOpts(o, fallbackGroup) {
    const out = {};
    if (!o) return out;
    if (o.live !== undefined) out.live = o.live;
    if (o.duotone !== undefined) out.duotone = o.duotone;
    if (o.dimExempt !== undefined) out.dimExempt = o.dimExempt;
    if (o._spotDimmed !== undefined || o.spotDimmed !== undefined) out._spotDimmed = Boolean(o._spotDimmed || o.spotDimmed);
    if (o._focusGroup !== undefined) out._focusGroup = o._focusGroup;
    else if (fallbackGroup && o.live !== undefined && o.live !== false && o.live !== null && Number(o.live) !== 0) {
      out._focusGroup = fallbackGroup;
    }
    if (o._focusRank !== undefined) out._focusRank = o._focusRank;
    if (o.id !== undefined) out.id = o.id;
    return out;
  }

  // a crisp open chevron arrowhead at pts' end
  function chevron(S, pts, st) {
    const s = st || {}, [ux, uy] = tanEnd(pts), e = pts[pts.length - 1], hl = s.hl || 20, k = s.k || 0.6;
    const chSt = Object.assign({ c: s.c || 'c3', w: s.w || 4, a: s.a != null ? s.a : 1, wobble: 0, off: false, reg: true }, pickFocusOpts(s));
    S.path([[e[0] - ux * hl - uy * hl * k, e[1] - uy * hl + ux * hl * k], e, [e[0] - ux * hl + uy * hl * k, e[1] - uy * hl - ux * hl * k]], chSt);
  }
  // a readout on a knockout pill (Ink.micro.label); plain registered label fallback
  function pillLabel(S, text, at, st) {
    const s = st || {}, size = Math.max(34, Number(s.size) || 36);
    if (Ink.micro && typeof Ink.micro.label === 'function') {
      return Ink.micro.label(S, text, at, Object.assign({ font: 'num', anchor: 'middle', knockoutPill: true, fixed: true }, s, { size }));
    }
    S.label(at[0], at[1], text, { size, c: s.c || 'ink', font: s.font || 'num', anchor: 'middle', a: s.a, preserveCase: true });
    return null;
  }
  // a riso stock card; registered paper rect fallback
  function cardReg(S, x, y, w, h, st) {
    const s = st || {};
    if (hasFn(S, 'plotBox') && isRiso(S)) return S.plotBox(x, y, w, h, s);
    rectReg(S, x, y, w, h, { c: 'mute', fc: 'paper', fill: 'solid', fillAlpha: 0.96, w: sw(S, 'fine'), a: s.a });
    return { x, y, w, h };
  }
  // a riso wax gauge; registered outline + solid fill fallback
  function barReg(S, x, y, w, h, frac, st) {
    const s = st || {}, f = clamp(Number(frac) || 0, 0, 1);
    if (hasFn(S, 'bar') && isRiso(S)) { S.bar(x, y, w, h, f, s); return; }
    rectReg(S, x, y, w, h, { c: 'mute', fill: null, w: sw(S, 'fine'), a: s.a });
    if (f > 0.002) rectReg(S, x, y, w * f, h, { c: s.c || 'c3', fc: s.fc || s.c || 'c3', fill: 'solid', fillAlpha: 0.8, w: 0, a: s.a });
  }

  // ---------- Ink.fx.qMark: the shared V5 "?" mark (ponder, lesson think-stops) ----------
  // qMark(S, cx, cy, r, { style: 'cloud' | 'coin' | 'neon', a, c, pips, live })
  //   cloud (alias 'C', default): scalloped crayon thought-cloud + 2 trailing pips + a drawn "?" (hook + dot)
  //   coin  (alias 'A')         : pastel tag-body disc + hand "?"
  //   neon  (alias 'B')         : paper disc, crisp rim + C1 glow, lit "?"
  // Returns { cx, cy, r, box }.
  function qMark(S, cx, cy, r, opts) {
    const o = opts || {};
    const R = Number(r) > 0 ? Number(r) : 44;
    const out = { cx, cy, r: R, box: { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R } };
    const a = o.a != null ? clamp(o.a, 0, 1) : 1;
    if (!S || !(a > 0.002)) return out;
    const raw = String(o.style || 'cloud').toLowerCase();
    const style = raw === 'a' || raw === 'coin' ? 'coin' : (raw === 'b' || raw === 'neon' ? 'neon' : 'cloud');
    const c = o.c || o.badgeC || 'c3';
    const glyph = isRiso(S) && isDark(S) ? 'deep' : 'ink';
    const size = Math.max(34, Math.round(R * 1.45));
    withReg(S, () => {
      if (style === 'coin') {
        if (hasFn(S, 'tagBody') && isRiso(S)) S.tagBody(out.box, { c, padX: 0, padY: 0, r: R, a, id: `fxq${Math.round(cx)}-${Math.round(cy)}` });
        else S.circle(cx, cy, R, { c, fc: c, fill: 'solid', fillAlpha: 0.5, w: 2, a, overshoot: 0, wobble: 0, off: false, reg: true });
        S.label(cx, cy, '?', { font: 'hand', size, c: 'ink', anchor: 'middle', preserveCase: true, a });
        return;
      }
      if (style === 'neon') {
        const live = o.live != null ? o.live : 1;
        S.circle(cx, cy, R, { c, fc: 'paper', fill: 'solid', fillAlpha: 0.96, w: Math.max(3, R * 0.08), overshoot: 0, wobble: 0, a, live, off: false, reg: true });
        if (hasFn(S, 'focusGlow')) S.focusGlow(Object.assign({ r: R }, out.box), { tok: c, live, a });
        S.label(cx, cy, '?', { font: 'hand', size, c, anchor: 'middle', preserveCase: true, a, live });
        return;
      }
      cellReg(S, cloudPts(cx, cy, R, 7), { c, a, seed: 300 + Math.round(R) });
      if (o.pips !== false) {
        pipReg(S, cx - R * 0.98, cy + R * 0.9, Math.max(3, R * 0.17), { c, a, seed: 311 });
        pipReg(S, cx - R * 1.28, cy + R * 1.2, Math.max(2.4, R * 0.1), { c, a, seed: 312 });
      }
      // the drawn "?": hook over the top -> neck -> stem, then a separate dot
      const hc = [cx, cy - R * 0.2], R0 = R * 0.27, hook = [];
      for (let i = 0; i <= 18; i++) {
        const t = (195 + (415 - 195) * i / 18) * Math.PI / 180;
        hook.push([hc[0] + R0 * Math.cos(t), hc[1] + R0 * Math.sin(t)]);
      }
      hook.push([cx + R * 0.02, cy + R * 0.12], [cx, cy + R * 0.24]);
      const w = Math.max(4, R * 0.15);
      S.path(hook, { c: glyph, w, wobble: 0, a, off: false, reg: true });
      S.dot(cx, cy + R * 0.48, Math.max(2.6, w * 0.62), { c: glyph, fc: glyph, fill: 'solid', w: 0, a, off: false, reg: true });
    });
    return out;
  }

  // ---------- Registry API ----------

  function define(id, spec) {
    if (!id || typeof id !== 'string') throw new Error('Ink.fx.define requires string id');
    if (!spec || typeof spec.draw !== 'function') throw new Error(`Ink.fx.define(${id}) requires draw(S, A, p, o)`);
    const entry = Object.freeze({
      id,
      use: spec.use || '',
      needs: Array.isArray(spec.needs) ? Object.freeze(spec.needs.slice()) : Object.freeze([]),
      moving: spec.moving !== false,
      focus: Boolean(spec.focus),
      dur: Number(spec.dur) || 0.9,
      aliases: Array.isArray(spec.aliases) ? Object.freeze(spec.aliases.slice()) : Object.freeze([]),
      draw: spec.draw,
    });
    REGISTRY[id] = entry;
    const directFn = function (S, anchors, p, opts) {
      return run(S, id, anchors, p, opts);
    };
    fxApi[id] = directFn;
    for (const al of entry.aliases) {
      ALIASES[al] = id;
      fxApi[al] = directFn;
    }
    return entry;
  }

  function get(id) {
    const key = ALIASES[id] || id;
    const entry = REGISTRY[key];
    if (!entry) throw new Error(`Unknown fx: ${id}`);
    return entry;
  }

  function has(id) {
    const key = ALIASES[id] || id;
    return Boolean(REGISTRY[key]);
  }

  function list() {
    return Object.values(REGISTRY).map((e) => ({
      id: e.id,
      use: e.use,
      needs: e.needs.slice(),
      moving: e.moving,
      focus: e.focus,
      dur: e.dur,
      aliases: e.aliases.slice(),
    }));
  }

  function run(S, id, anchors, p, opts) {
    const entry = get(id);
    const u = p != null ? clamp(Number(p), 0, 1) : 1;
    return entry.draw(S, anchors || {}, u, opts || {});
  }

  const fxApi = {
    define,
    get,
    has,
    list,
    run,
    qMark,
  };

  // ---------- 1. residualSquare ----------
  define('residualSquare', {
    use: 'solid-tint residual square between from and to on free side',
    needs: ['from', 'to'],
    moving: true,
    focus: false,
    dur: 0.9,
    draw(S, A, p, o) {
      const pFrom = anchorPoint(A.from || A.target);
      const pTo = anchorPoint(A.to || o.to);
      if (!pFrom || !pTo) return null;
      const c = o.c || 'c2';
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const fillAlpha = o.fillAlpha != null ? o.fillAlpha : 0.18;
      const dx = pTo[0] - pFrom[0];
      const dy = pTo[1] - pFrom[1];
      const sideLen = Math.hypot(dx, dy);
      if (sideLen < 1.5) return null;

      // Unit tangent along residual & two perpendicular normals
      const ux = dx / sideLen;
      const uy = dy / sideLen;
      const nRight = [uy, -ux];
      const nLeft = [-uy, ux];

      // Pick obstacle-free side (or honor explicit o.side)
      let normal = nRight;
      if (o.side === 'left') {
        normal = nLeft;
      } else if (o.side === 'right') {
        normal = nRight;
      } else {
        const occ = S && S._microOcc;
        const scoreSide = (n) => {
          const pts = [
            pFrom,
            pTo,
            [pTo[0] + n[0] * sideLen, pTo[1] + n[1] * sideLen],
            [pFrom[0] + n[0] * sideLen, pFrom[1] + n[1] * sideLen],
          ];
          const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
          const cand = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
          let hits = 0;
          if (cand.x < 74 || cand.y < 74 || cand.x + cand.w > 1846 || cand.y + cand.h > 1006) hits += 5;
          if (occ) {
            for (const lb of occ.labels || []) if (boxesHit(cand, lb.box, 4)) hits += 3;
            for (const bx of occ.boxes || []) if (boxesHit(cand, bx, 2)) hits += 1;
          }
          return hits;
        };
        if (scoreSide(nLeft) < scoreSide(nRight)) normal = nLeft;
      }

      const tetherP = easeOut(seg(p, 0, 0.45));
      const sqP = easeIO(seg(p, 0.25, 1.0));
      let sqBox = null;

      withReg(S, () => {
        if (sqP > 0.01) {
          const ext = sideLen * sqP;
          const poly = [
            pFrom,
            pTo,
            [pTo[0] + normal[0] * ext, pTo[1] + normal[1] * ext],
            [pFrom[0] + normal[0] * ext, pFrom[1] + normal[1] * ext],
          ];
          S.poly(poly, {
            c, fc: c, fill: 'solid', fillAlpha: fillAlpha * baseA, w: sw(S, 'fine', o.scale),
            sharp: true, wobble: 0, off: false, reg: true, a: baseA,
          });
          const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
          sqBox = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        }
        if (tetherP > 0.01) {
          S.line(pTo[0], pTo[1], mix(pTo[0], pFrom[0], tetherP), mix(pTo[1], pFrom[1], tetherP), {
            c, w: sw(S, 'guide', o.scale), wobble: 0, off: false, reg: true, a: baseA,
          });
        }
        const ptR = o.pointR != null ? o.pointR : 6;
        S.dot(pFrom[0], pFrom[1], ptR, { c: 'ink', fc: o.pointC || 'c1', fill: 'solid', w: sw(S, 'fine', o.scale), a: baseA });
        S.dot(pTo[0], pTo[1], Math.max(3.5, ptR * 0.6), { c, fc: c, fill: 'solid', w: 0, a: baseA });
      });
      return { from: pFrom, to: pTo, sideLen, box: sqBox };
    },
  });

  // ---------- 2. dualSync (alias: link) ----------
  // V5: an edge-trimmed lifted arc. A wax trail grows behind a riso bead, a dashed guide waits ahead, and a crisp
  // chevron lands at the destination (mute until arrival). opts: { c, arcLift, arcDir: 'up'|'down', r, w, gap,
  // carry (string | fn | { from, dec, unit, ... }), size, gauges (bool), value (0..1 source level), centerToCenter }.
  // Twin gauges (o.gauges or o.value) sit inside the from / to boxes: the destination fills to the source level
  // on arrival. Returns { start, end, marker, pts, fillFrac }.
  define('dualSync', {
    use: 'wax causal arc + riso bead between two anchors, dashed guide ahead, optional carry pill + twin gauges',
    needs: ['from', 'to'],
    aliases: ['link'],
    moving: true,
    focus: false,
    dur: 0.9,
    draw(S, A, p, o) {
      const fromAnc = A.from || A.target;
      const toAnc = A.to || o.to;
      const c0 = anchorPoint(fromAnc);
      const c1 = anchorPoint(toAnc);
      if (!c0 || !c1) return null;

      const e0 = o.centerToCenter ? c0 : edgePointToward(fromAnc, c1);
      const e1 = o.centerToCenter ? c1 : edgePointToward(toAnc, c0);
      const dx = e1[0] - e0[0];
      const dy = e1[1] - e0[1];
      const dist = Math.hypot(dx, dy);
      if (dist < 2) return null;
      const ux = dx / dist;
      const uy = dy / dist;
      // trim off the edges so the arc never touches either body (start gap, end gap leaves room for the chevron)
      const g0 = Math.min(dist * 0.15, o.gap != null ? o.gap : 14);
      const g1 = Math.min(dist * 0.2, o.gap != null ? o.gap + 8 : 22);
      const p0 = [e0[0] + ux * g0, e0[1] + uy * g0];
      const p1 = [e1[0] - ux * g1, e1[1] - uy * g1];

      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const c = o.c || o.tetherC || 'c3';
      const lift = o.arcLift != null ? o.arcLift : clamp(dist * 0.18, 18, 86);
      const nx = -uy;
      const ny = ux;
      const side = o.arcDir === 'down' ? 1 : -1;
      const cp = [(p0[0] + p1[0]) * 0.5 + nx * lift * side, (p0[1] + p1[1]) * 0.5 + ny * lift * side];
      const arcPts = quadPts(p0, cp, p1, 48);
      const tp = easeIO(p);
      const done = headOf(arcPts, tp);
      const ahead = tailOf(arcPts, tp);
      const bead = done[done.length - 1];
      const carryStr = resolveCarry(o.carry, A.readouts || o.readouts);
      const w = sw(S, o.w || 4, o.scale);
      const arrived = tp >= 0.98;
      const r = clamp(o.r != null ? o.r : 13, 6, 20);

      // twin gauges (B): source shows its level, destination fills to it on arrival
      const val = clamp(o.value != null ? Number(o.value) : 0.74, 0, 1);
      const fillFrac = val * easeOut(seg(p, 0.78, 1));
      const gauges = Boolean(o.gauges || o.value != null);
      const gaugeIn = (box) => {
        if (!box || !(box.w >= 80 && box.h >= 60)) return null;
        const pad = Math.min(40, box.w * 0.12), h = clamp(box.h * 0.18, 16, 28);
        return { x: box.x + pad, y: box.y + box.h - h - Math.min(36, box.h * 0.16), w: box.w - 2 * pad, h };
      };

      withReg(S, () => {
        if (gauges) {
          const ga = gaugeIn(anchorBox(fromAnc));
          const gb = gaugeIn(anchorBox(toAnc));
          if (ga) barReg(S, ga.x, ga.y, ga.w, ga.h, val, { c, fc: c, a: baseA });
          if (gb) barReg(S, gb.x, gb.y, gb.w, gb.h, fillFrac, { c, fc: c, a: baseA });
        }
        if (ahead.length >= 2 && !arrived) {
          S.path(ahead, { c: 'mute', w: Math.max(2, w * 0.75), dash: [8, 10], a: baseA * 0.6, wobble: 0, off: false, reg: true });
        }
        if (done.length >= 2) waxPath(S, done, { c, w, a: baseA });
        chevron(S, arcPts, { c: arrived ? c : 'mute', w, hl: clamp(dist * 0.08, 12, 20), a: baseA * (arrived ? 1 : 0.6) });
        pipReg(S, bead[0], bead[1], r, { c, a: baseA, seed: 502 });

        if (carryStr != null && !isMuted(S, o)) {
          const off = r + 40;
          pillLabel(S, carryStr, [bead[0] + nx * off * side, bead[1] + ny * off * side], {
            size: Math.max(34, Number(o.size) || 36), c, font: 'num', a: baseA,
          });
        }
      });
      return { start: p0, end: p1, marker: bead.slice(), pts: arcPts, fillFrac };
    },
  });

  // ---------- 3. pulseCascade ----------
  define('pulseCascade', {
    use: 'directional weighted signal pulse along any anchor path or edge list with tapering wake and arrival ring',
    needs: ['pts'],
    moving: true,
    focus: false,
    dur: 0.9,
    draw(S, A, p, o) {
      let pts = null;
      if (Array.isArray(A.pts) && A.pts.length >= 2) {
        pts = A.pts;
      } else if (Array.isArray(o.pts) && o.pts.length >= 2) {
        pts = o.pts;
      } else if (A.target && Array.isArray(A.target.pts) && A.target.pts.length >= 2) {
        pts = A.target.pts;
      } else {
        const p0 = anchorPoint(A.from || A.target);
        const p1 = anchorPoint(A.to || o.to);
        if (p0 && p1) pts = [p0, p1];
      }
      if (!pts || pts.length < 2) return null;

      const weight = o.weight != null ? Number(o.weight) : 0.8;
      const isNeg = weight < 0;
      const col = o.c || (isNeg ? (o.negativeC || 'c2') : (o.positiveC || 'c1'));
      const mag = clamp(Math.abs(weight), 0.25, 1.4);
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;

      const cum = [0];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        cum.push(total);
      }
      if (total < 1) return null;

      const sampleAt = (frac) => {
        const target = clamp(frac, 0, 1) * total;
        for (let i = 1; i < cum.length; i++) {
          if (cum[i] >= target || i === cum.length - 1) {
            const segLen = Math.max(1e-4, cum[i] - cum[i - 1]);
            const k = clamp((target - cum[i - 1]) / segLen, 0, 1);
            return [mix(pts[i - 1][0], pts[i][0], k), mix(pts[i - 1][1], pts[i][1], k)];
          }
        }
        return pts[0];
      };

      const u = easeIO(p);
      const headR = clamp(7 + 6 * mag, 8, 16);
      const headPt = sampleAt(u);
      const edgeW = sw(S, mix(2.4, 5, mag / 1.4), o.scale);

      withReg(S, () => {
        if (o.drawEdge !== false) {
          S.path(pts, {
            c: col, w: edgeW, dash: isNeg ? [10, 8] : false,
            a: baseA * 0.4, wobble: 0, off: false, reg: true,
          });
        }
        // tapered wake: the travelled stretch just behind the head, widening toward it (V5: no dotted beads)
        const wakeLen = clamp(o.wake != null ? o.wake : 0.22, 0.04, 0.6);
        const steps = 4;
        for (let k = steps; k >= 1; k--) {
          const t0 = Math.max(0, u - wakeLen * (k / steps));
          const t1 = Math.max(0, u - wakeLen * ((k - 1) / steps));
          if (t1 - t0 < 1e-3) continue;
          const piece = tailOf(headOf(pts, t1), t0 / Math.max(1e-6, t1));
          if (piece.length < 2) continue;
          const f = 1 - (k - 1) / steps;
          S.path(piece, {
            c: col, w: edgeW + headR * 1.1 * f, a: baseA * (0.12 + 0.3 * f),
            dash: isNeg ? [10, 8] : false, wobble: 0, off: false, reg: true,
          });
        }
        if (u > 0.002) pipReg(S, headPt[0], headPt[1], headR, { c: col, a: baseA, seed: 431 });
        if (o.ripple !== false && u > 0.72) {
          const rp = easeOut(seg(u, 0.72, 1.0));
          const endPt = pts[pts.length - 1];
          rippleRings(S, { cx: endPt[0], cy: endPt[1], r: headR }, rp, { c: col, a: baseA * (1 - 0.6 * rp), scale: 0.7 });
        }
      });
      return { head: headPt, end: pts[pts.length - 1] };
    },
  });

  // ---------- 4. sweep ----------
  define('sweep', {
    use: 'sliding registered highlight window + optional hatch elimination overlaid onto any grid or array anchor',
    needs: ['box'],
    moving: true,
    focus: false,
    dur: 1.2,
    draw(S, A, p, o) {
      const target = A.target || A;
      const b = anchorBox(A.box || target);
      if (!b || !(b.w > 0 && b.h > 0)) return null;

      const rows = Math.max(1, Math.round(Number(o.rows || target.rows || 1)));
      const cols = Math.max(1, Math.round(Number(o.cols || target.cols || 1)));
      let kr = 1, kc = 1;
      if (Array.isArray(o.window)) {
        kr = clamp(Math.round(o.window[0]) || 1, 1, rows);
        kc = clamp(Math.round(o.window[1]) || 1, 1, cols);
      } else if (typeof o.window === 'number') {
        kc = clamp(Math.round(o.window), 1, cols);
        kr = rows > 1 ? clamp(Math.round(o.window), 1, rows) : 1;
      } else if (rows > 1 && cols > 1) {
        kr = Math.min(3, rows);
        kc = Math.min(3, cols);
      }

      const maxR = Math.max(0, rows - kr);
      const maxC = Math.max(0, cols - kc);
      const positions = [];
      for (let rr = 0; rr <= maxR; rr++) {
        for (let cc = 0; cc <= maxC; cc++) positions.push([rr, cc]);
      }
      const posF = clamp(p, 0, 1) * Math.max(0, positions.length - 1);
      const i0 = Math.floor(posF);
      const i1 = Math.min(positions.length - 1, i0 + 1);
      const f = easeIO(posF - i0);
      const wr = mix(positions[i0][0], positions[i1][0], f);
      const wc = mix(positions[i0][1], positions[i1][1], f);

      const cw = b.w / cols;
      const ch = b.h / rows;
      const winBox = { x: b.x + wc * cw, y: b.y + wr * ch, w: kc * cw, h: kr * ch };
      const winC = o.winC || 'c3';
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;

      const glowLive = o.glow === false ? 0 : clamp(o.glow != null && o.glow !== true ? Number(o.glow) : 0.3, 0, 1);
      const rr = Math.min(12, winBox.w * 0.2, winBox.h * 0.2);

      withReg(S, () => {
        // Eliminated stretch for binary-search / pruning sweeps: a paper wash (never hatch behind text) and a
        // dashed cut line at its edge
        if (o.eliminate || o.mode === 'binarySearch') {
          const elimCols = Math.floor(wc + 0.01);
          if (elimCols > 0) {
            rectReg(S, b.x, b.y, elimCols * cw, b.h, {
              c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 0.62 * baseA, w: 0, a: 1,
            });
            S.line(b.x + elimCols * cw, b.y - 8, b.x + elimCols * cw, b.y + b.h + 8, {
              c: 'mute', w: sw(S, 'guide', o.scale), dash: [8, 8], a: baseA * 0.8, wobble: 0, off: false, reg: true, noCut: true,
            });
          }
        }
        S.g({ dim: false }, () => {
          // Subtle solid tint inside the active window (zero halftone)
          if (o.tint !== false) {
            rectReg(S, winBox.x, winBox.y, winBox.w, winBox.h, {
              c: winC, fc: winC, fill: 'solid', fillAlpha: 0.12 * baseA, w: 0, a: baseA,
            });
          }
          // V4 window frame: crisp rounded registered rim (unreserved poly: text inside is never displaced)
          S.poly(roundRectPts(winBox.x, winBox.y, winBox.w, winBox.h, rr, 4), {
            c: winC, fill: null, w: sw(S, o.w || 'mark', o.scale), wobble: 0, off: false, reg: true, a: baseA,
          });
          if (glowLive > 0 && hasFn(S, 'focusGlow') && isRiso(S)) {
            S.focusGlow(Object.assign({ r: rr }, winBox), { tok: winC, live: glowLive, a: baseA });
          }
        });
      });
      return { windowBox: winBox, row: wr, col: wc };
    },
  });

  // ---------- 5. basisShear ----------
  // V5: identity ghost grid under the warped grid, crayon area cell (hatch when det < 0), bold basis vectors,
  // pinned tip labels, pastel det tag, optional carried body. opts: { mat, unit (default 0.36 x short side),
  // origin ([x, y] px; default 0.30 w, 0.66 h of the box), ghost, grid, gridRange, showDet, shape: 'F' | 'house' |
  // 'unit', shapeScale (0.55: the shape in units), labels (true | [iText, jText]), showDetTag, detTagAt: [x, y],
  // c1, c2, drawFn }.
  const SHEAR_SHAPES = {
    F: [[0, 0], [0.38, 0], [0.38, 0.62], [0.95, 0.62], [0.95, 0.95], [0.38, 0.95], [0.38, 1.22], [1.15, 1.22], [1.15, 1.58], [0, 1.58]],
    house: [[0.3, 0], [1.5, 0], [1.5, 1], [0.9, 1.6], [0.3, 1]],
    unit: [[0, 0], [1, 0], [1, 1], [0, 1]],
  };
  function basisVector(S, x1, y1, x2, y2, st) {
    if (Ink.micro && typeof Ink.micro.vector === 'function') { Ink.micro.vector(S, x1, y1, x2, y2, st); return; }
    const w = sw(S, 'hero', st.scale);
    S.line(x1, y1, x2, y2, { c: st.c, w, a: st.a, wobble: 0, off: false, reg: true });
    chevron(S, [[x1, y1], [x2, y2]], { c: st.c, w, hl: 18, a: st.a });
  }
  define('basisShear', {
    use: 'registered 2x2 affine shear: identity ghost grid, crayon det area, bold basis vectors, det tag, carried body',
    needs: ['box'],
    moving: true,
    focus: false,
    dur: 1.1,
    draw(S, A, p, o) {
      const b = anchorBox(A.box || A.target) || { x: 660, y: 240, w: 600, h: 600 };
      const org = Array.isArray(o.origin) ? o.origin : [b.x + b.w * 0.3, b.y + b.h * 0.66];
      const cx = org[0];
      const cy = org[1];
      const unit = o.unit || Math.min(b.w, b.h) * 0.36;
      const t = easeIO(p);
      const M = Array.isArray(o.mat) && o.mat.length === 2 ? o.mat : [[1.35, 0.55], [-0.25, 1.05]];
      const m00 = mix(1, M[0][0], t);
      const m01 = mix(0, M[0][1], t);
      const m10 = mix(0, M[1][0], t);
      const m11 = mix(1, M[1][1], t);
      const det = m00 * m11 - m01 * m10;
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const mapPt = (x, y) => [cx + (m00 * x + m01 * y) * unit, cy - (m10 * x + m11 * y) * unit];
      const idPt = (x, y) => [cx + x * unit, cy - y * unit];
      const drawFn = A.drawFn || o.drawFn;
      const ris = isRiso(S);
      const shapeKey = typeof o.shape === 'string' && SHEAR_SHAPES[o.shape] ? o.shape : null;
      const showPar = o.showDet === true || (o.showDet !== false && (!shapeKey || shapeKey === 'unit'));
      const [ix, iy] = mapPt(1, 0);
      const [jx, jy] = mapPt(0, 1);

      withReg(S, () => {
        if (o.grid !== false) {
          const gR = o.gridRange || Math.ceil(Math.max(b.w, b.h) / unit) + 1;
          const lineSt = (c, w, a, extra) => Object.assign({ c, w: sw(S, w, o.scale), a: a * baseA, wobble: 0, off: false, reg: true, noCut: true }, extra || {});
          const drawLines = () => {
            if (o.ghost !== false) {
              for (let k = -gR; k <= gR; k++) {
                S.line(...idPt(k, -gR), ...idPt(k, gR), lineSt('mute', 1.6, 0.35, { dash: [6, 8] }));
                S.line(...idPt(-gR, k), ...idPt(gR, k), lineSt('mute', 1.6, 0.35, { dash: [6, 8] }));
              }
            }
            for (let k = -gR; k <= gR; k++) {
              const ax = k === 0;
              const st = ax ? lineSt('ink', 3, 0.75) : lineSt('c4', 2, 0.42);
              S.line(...mapPt(k, -gR), ...mapPt(k, gR), st);
              S.line(...mapPt(-gR, k), ...mapPt(gR, k), st);
            }
          };
          if (typeof S.clip === 'function') S.clip(b, drawLines);
          else drawLines();
        }

        if (typeof drawFn === 'function') {
          const prevCam = S._cameraScale;
          S._cameraScale = clamp(Math.sqrt(Math.max(0.04, Math.abs(det))), 0.45, 2.5);
          try {
            drawFn(S, { mapPt, idPt, mat: [[m00, m01], [m10, m11]], det, cx, cy, unit, p: t });
          } finally {
            S._cameraScale = prevCam;
          }
        }

        if (showPar) {
          const ref = SHEAR_SHAPES.unit.map(([x, y]) => idPt(x, y));
          const par = SHEAR_SHAPES.unit.map(([x, y]) => mapPt(x, y));
          const dc = det >= 0 ? 'c3' : 'c2';
          S.poly(ref, { sharp: true, c: 'mute', fill: null, w: sw(S, 2.4, o.scale), dash: [8, 7], wobble: 0, off: false, reg: true, a: baseA * 0.8 });
          if (det < 0) {
            S.poly(par, { sharp: true, c: dc, fc: dc, fill: 'hatch', fillAlpha: 0.72 * baseA, w: sw(S, 3.4, o.scale), wobble: 0, off: false, reg: true, a: baseA });
          } else {
            if (ris && hasFn(S, 'crayon')) S.crayon(par, { c: dc, a: baseA, seed: 612 });
            else S.poly(par, { sharp: true, c: dc, fc: dc, fill: 'solid', fillAlpha: 0.16 * baseA, w: 0, wobble: 0, off: false, reg: true, a: baseA });
            S.poly(par, { sharp: true, c: dc, fill: null, w: sw(S, 3.4, o.scale), wobble: 0, off: false, reg: true, a: baseA, pen: ris ? '4b' : undefined });
          }
        }

        if (shapeKey && shapeKey !== 'unit') {
          const k = o.shapeScale != null ? Number(o.shapeScale) : 0.55;
          const P = SHEAR_SHAPES[shapeKey].map(([x, y]) => [x * k, y * k]);
          S.poly(P.map(([x, y]) => idPt(x, y)), { sharp: true, c: 'mute', fill: null, w: sw(S, 2.4, o.scale), dash: [8, 7], wobble: 0, off: false, reg: true, a: baseA * 0.8 });
          cellReg(S, P.map(([x, y]) => mapPt(x, y)), { c: o.shapeC || 'c1', a: baseA, seed: 611 });
        }

        if (o.vectors !== false) {
          basisVector(S, cx, cy, ix, iy, { c: o.c1 || 'c1', w: 'hero', a: baseA, scale: o.scale });
          basisVector(S, cx, cy, jx, jy, { c: o.c2 || 'c4', w: 'hero', a: baseA, scale: o.scale });
        }

        if (o.labels && !isMuted(S, o)) {
          const names = Array.isArray(o.labels) ? o.labels : ['i', 'j'];
          // pinned to the tips (fixed): i just past its tip, j on its outer side
          const tip = (tx, ty, sideK) => {
            const dx = tx - cx, dy = ty - cy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
            return sideK ? [tx + uy * sideK * 44 + ux * 8, ty - ux * sideK * 44 + uy * 8] : [tx + ux * 40, ty + uy * 40 + 8];
          };
          pillLabel(S, String(names[0]), tip(ix, iy, 0), { font: 'hand', size: 44, c: o.c1 || 'c1', a: baseA });
          pillLabel(S, String(names[1]), tip(jx, jy, 1), { font: 'hand', size: 44, c: o.c2 || 'c4', a: baseA });
        }

        if (o.showDetTag !== false && ris && hasFn(S, 'tag') && !isMuted(S, o)) {
          const at = Array.isArray(o.detTagAt) ? o.detTagAt : [b.x + b.w - 150, b.y + 60];
          const sgn = det < -0.005 ? '\u2212' : '';
          S.tag(at[0], at[1], `det ${sgn}${Math.abs(det).toFixed(2)}`, { c: det >= 0 ? 'c3' : 'c2', size: 36, rot: 0, preserveCase: true, a: baseA });
        }
      });
      return { det, mat: [[m00, m01], [m10, m11]], mapPt, origin: [cx, cy], unit };
    },
  });

  // ---------- 6. condCrop ----------
  define('condCrop', {
    use: 'hatches/dims dropBoxes and morphs keepBoxes into a centered normalized proportion bar',
    needs: ['keepBoxes', 'dropBoxes'],
    moving: true,
    focus: false,
    dur: 1.2,
    draw(S, A, p, o) {
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const hatchP = seg(p, 0.15, 0.55);
      const cropP = easeIO(seg(p, 0.50, 1.0));

      let keepBoxes = Array.isArray(A.keepBoxes) ? A.keepBoxes : (Array.isArray(o.keepBoxes) ? o.keepBoxes : null);
      let dropBoxes = Array.isArray(A.dropBoxes) ? A.dropBoxes : (Array.isArray(o.dropBoxes) ? o.dropBoxes : []);
      const refBox = anchorBox(A.box || A.target) || { x: 640, y: 240, w: 640, h: 520 };

      if (!keepBoxes) {
        // Auto-derive conditional split from box + prior/tpr/fpr when explicit boxes aren't passed
        const prior = clamp(o.prior != null ? o.prior : 0.28, 0.08, 0.86);
        const tpr = clamp(o.tpr != null ? o.tpr : 0.85, 0.15, 0.94);
        const fpr = clamp(o.fpr != null ? o.fpr : 0.16, 0.06, 0.86);
        const wPos = refBox.w * prior;
        const wNeg = refBox.w - wPos;
        const hTP = refBox.h * tpr;
        const hFP = refBox.h * fpr;
        keepBoxes = [
          { x: refBox.x, y: refBox.y, w: wPos, h: hTP, c: o.ansC || 'c3', weight: prior * tpr },
          { x: refBox.x + wPos, y: refBox.y, w: wNeg, h: hFP, c: o.negC || 'c2', weight: (1 - prior) * fpr },
        ];
        dropBoxes = [
          { x: refBox.x, y: refBox.y + hTP, w: wPos, h: refBox.h - hTP },
          { x: refBox.x + wPos, y: refBox.y + hFP, w: wNeg, h: refBox.h - hFP },
        ];
      }

      const dropAlpha = baseA * (1 - cropP);
      const totalWeight = keepBoxes.reduce((acc, kb) => acc + (kb.weight != null ? kb.weight : Math.max(1, kb.w * kb.h)), 0) || 1;
      const barW = o.barW != null ? o.barW : refBox.w;
      const barH = o.barH != null ? o.barH : Math.min(120, refBox.h * 0.28);
      const barX = o.barX != null ? o.barX : refBox.x + (refBox.w - barW) * 0.5;
      const barY = o.barY != null ? o.barY : refBox.y + (refBox.h - barH) * 0.5;

      const morphed = [];
      const ris = isRiso(S);
      withReg(S, () => {
        // dropped stretches: crisp dashed outline + faint mute wash (never hatch: labels may sit on them)
        if (dropAlpha > 0.02 && hatchP > 0.02) {
          for (const db of dropBoxes) {
            if (!db || !(db.w > 0 && db.h > 0)) continue;
            const k = dropAlpha * hatchP;
            rectReg(S, db.x, db.y, db.w, db.h, { c: 'mute', fc: 'mute', fill: 'solid', fillAlpha: 0.1 * k, w: 0, a: 1 });
            S.poly([[db.x, db.y], [db.x + db.w, db.y], [db.x + db.w, db.y + db.h], [db.x, db.y + db.h]], {
              sharp: true, c: 'mute', fill: null, w: sw(S, 'guide', o.scale), dash: [8, 7], wobble: 0, off: false, reg: true, a: k,
            });
          }
        }

        let accX = barX;
        for (let i = 0; i < keepBoxes.length; i++) {
          const kb = keepBoxes[i];
          const wt = kb.weight != null ? kb.weight : Math.max(1, kb.w * kb.h);
          const frac = wt / totalWeight;
          const targetW = barW * frac;
          const curX = mix(kb.x, accX, cropP);
          const curY = mix(kb.y, barY, cropP);
          const curW = mix(kb.w, targetW, cropP);
          const curH = mix(kb.h, barH, cropP);
          const col = kb.c || (i === 0 ? 'c3' : 'c2');
          // wax segment (riso S.bar body), registered solid fallback
          if (ris && hasFn(S, 'bar')) {
            S.bar(curX, curY, curW, curH, 1, { c: col, fc: col, a: baseA });
          } else {
            rectReg(S, curX, curY, curW, curH, { c: 'ink', fc: col, fill: 'solid', fillAlpha: 0.84, w: sw(S, 'fine', o.scale), a: baseA });
          }
          morphed.push({ x: curX, y: curY, w: curW, h: curH, frac, c: col });
          accX += targetW;
        }

        if (cropP > 0.65 && !isMuted(S, o) && morphed.length > 0 && o.showRatio !== false) {
          const pct = `${Math.round(morphed[0].frac * 100)}%`;
          pillLabel(S, pct, [barX + barW * 0.5, barY + barH + 40], {
            size: 36, c: morphed[0].c, font: 'num', a: baseA * seg(cropP, 0.65, 1),
          });
        }
      });
      return { bar: { x: barX, y: barY, w: barW, h: barH }, segments: morphed };
    },
  });

  // ---------- 7. ghostTrail ----------
  define('ghostTrail', {
    use: 'pure callback afterimage echoes forcing mute:true on echoes k >= 1',
    needs: ['drawFn'],
    moving: true,
    focus: false,
    dur: 0.9,
    draw(S, A, p, o) {
      const fn = typeof A === 'function' ? A : (A.drawFn || o.drawFn);
      if (typeof fn !== 'function') return null;
      const count = clamp(Math.round(o.count != null ? o.count : 4), 1, 8);
      const span = clamp(o.span != null ? o.span : 0.22, 0.02, 0.8);
      const minA = o.minAlpha != null ? o.minAlpha : 0.12;
      const maxA = o.maxAlpha != null ? o.maxAlpha : 0.40;

      const prevMute = S ? S._inkMute : false;
      for (let k = count; k >= 1; k--) {
        const u = p - (k / count) * span;
        if (u < 0) continue;
        const alpha = mix(maxA, minA, (k - 1) / Math.max(1, count - 1));
        if (S) S._inkMute = true;
        try {
          S.g({ a: alpha, reg: true }, () => fn(u, k, { mute: true, a: alpha }));
        } finally {
          if (S) S._inkMute = prevMute;
        }
      }
      fn(p, 0, { mute: Boolean(prevMute), a: 1 });
      return { count, p };
    },
  });

  // ---------- 8. ponder (Sprint 6 §1 Q-B Index Card) ----------
  const Q_ENTER_SEC = 0.6;
  const Q_EXIT_SEC = 0.5;
  const Q_HOLD_MIN_SEC = 3.5;
  const HAND_FONT = "'Shantell Sans', cursive";

  function lcgRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function handTextWidth(str, size) {
    if (Ink.riso && typeof Ink.riso.textWidth === 'function') {
      return Ink.riso.textWidth(String(str), size, HAND_FONT, 600);
    }
    return String(str).length * size * 0.52;
  }

  function dpWrapIntoLines(words, size, maxW, nLines, enforceMaxW) {
    const W = words.length;
    const memo = Object.create(null);
    const solve = (i, k) => {
      const key = `${i}:${k}`;
      if (memo[key]) return memo[key];
      if (k === 1) {
        const s = words.slice(i).join(' ');
        const r = { cost: handTextWidth(s, size), lines: [s] };
        memo[key] = r;
        return r;
      }
      let bestR = null;
      for (let j = i + 1; j <= W - (k - 1); j++) {
        const line = words.slice(i, j).join(' ');
        const w = handTextWidth(line, size);
        if (enforceMaxW && w > maxW) break;
        const rest = solve(j, k - 1);
        const cost = Math.max(w, rest.cost);
        if (!bestR || cost < bestR.cost) bestR = { cost, lines: [line].concat(rest.lines) };
      }
      memo[key] = bestR || { cost: Infinity, lines: [] };
      return memo[key];
    };
    return solve(0, nLines);
  }

  function hyphenSplitWord(word, size, maxW) {
    const w = String(word || '');
    if (!w || w.length <= 1 || handTextWidth(w, size) <= maxW) return w ? [w] : [];
    const parts = [];
    let rem = w;
    while (rem.length > 0) {
      if (handTextWidth(rem, size) <= maxW) {
        parts.push(rem);
        break;
      }
      let bestCut = 0;
      for (let cut = rem.length - 1; cut >= 1; cut--) {
        if (handTextWidth(`${rem.slice(0, cut)}-`, size) <= maxW) {
          bestCut = cut;
          break;
        }
      }
      if (bestCut >= 1) {
        parts.push(`${rem.slice(0, bestCut)}-`);
        rem = rem.slice(bestCut);
      } else {
        parts.push(rem[0]);
        rem = rem.slice(1);
      }
    }
    return parts;
  }

  function wrapWordsStrict(words, size, maxW, prefMaxLines) {
    const tokens = [];
    for (const w of words) {
      if (handTextWidth(w, size) <= maxW) tokens.push(w);
      else tokens.push(...hyphenSplitWord(w, size, maxW));
    }
    if (!tokens.length) return ['What happens next?'];
    if (tokens.length === 1) return [tokens[0]];
    const maxTry = Math.max(2, tokens.length);
    for (let n = 2; n <= maxTry; n++) {
      const r = dpWrapIntoLines(tokens, size, maxW, n, true);
      if (r.cost <= maxW && r.lines.length && r.lines.every((l) => handTextWidth(l, size) <= maxW)) {
        return r.lines;
      }
    }
    const greedy = [];
    let cur = tokens[0];
    for (let i = 1; i < tokens.length; i++) {
      const cand = `${cur} ${tokens[i]}`;
      if (handTextWidth(cand, size) <= maxW) {
        cur = cand;
      } else {
        greedy.push(cur);
        cur = tokens[i];
      }
    }
    if (cur) greedy.push(cur);
    return greedy;
  }

  // Balanced wrap: fewest lines that fit maxW, then minimize the longest line.
  function wrapPrompt(text, size, maxW, maxLines) {
    const words = String(text == null ? '' : text).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return ['What happens next?'];
    const one = words.join(' ');
    if (words.length === 1 || (one.length <= 34 && handTextWidth(one, size) <= maxW)) {
      return [one];
    }
    const lineCap = Math.min(Math.max(1, maxLines || 3), words.length);
    for (let n = 2; n <= lineCap; n++) {
      const r = dpWrapIntoLines(words, size, maxW, n, true);
      if (r.cost <= maxW && r.lines.length) return r.lines;
    }
    const fallback = dpWrapIntoLines(words, size, maxW, lineCap, false);
    return fallback.lines.length ? fallback.lines : [one];
  }

  function interpEdgeCross(a, b, axis, val) {
    const da = a[axis];
    const db = b[axis];
    const denom = db - da;
    const t = Math.abs(denom) > 1e-9 ? clamp((val - da) / denom, 0, 1) : 0;
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  }

  function raggedCardPts(x, y, w, h, seed, jit, rot) {
    const R = lcgRng(seed);
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push([x + (w * i) / 12, y + (R() - 0.5) * jit]);
    for (let i = 1; i < 6; i++) pts.push([x + w + (R() - 0.5) * jit * 1.6, y + (h * i) / 6]);
    for (let i = 12; i >= 0; i--) pts.push([x + (w * i) / 12, y + h + (R() - 0.5) * jit]);
    for (let i = 5; i >= 1; i--) pts.push([x + (R() - 0.5) * jit * 1.6, y + (h * i) / 6]);
    if (!rot) return pts;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const th = (rot * Math.PI) / 180;
    const ca = Math.cos(th);
    const sa = Math.sin(th);
    return pts.map((pt) => [
      cx + (pt[0] - cx) * ca - (pt[1] - cy) * sa,
      cy + (pt[0] - cx) * sa + (pt[1] - cy) * ca,
    ]);
  }

  function dwellDots(S, x, y, k, A, tok) {
    for (let i = 0; i < 3; i++) {
      const on = k >= (i + 1) / 3 - 0.02;
      S.circle(x + i * 30, y, 8, {
        c: tok, fc: tok, fill: on ? 'solid' : null, fillAlpha: 0.9, w: 3, a: A, wobble: 0, off: false, reg: true,
      });
    }
  }

  fxApi.wrapPrompt = wrapPrompt;

  define('ponder', {
    use: 'tactile Q-B index card with outer L-shadow, gutter ? cloud mark, balanced DP wrap, and 3-dot dwell timer',
    needs: ['box'],
    moving: false,
    focus: true,
    dur: 1.0,
    draw(S, A, p, o) {
      const b = anchorBox(A.box || A.target) || { x: 140, y: 120, w: 1640, h: 840 };
      const full = b.w >= 1200 && b.h >= 600;
      const dark = isDark(S);
      const baseSize = o.size != null ? Math.max(34, Number(o.size)) : (dark ? 58 : 60);
      const hold = Math.max(0.1, Number(o.hold != null ? o.hold : 4.5));
      const enterSec = Math.min(Q_ENTER_SEC, hold * 0.4);
      const exitSec = Math.min(Q_EXIT_SEC, hold * 0.4);
      const popScale = Math.min(1, enterSec / Q_ENTER_SEC);
      const dwellStart = Math.min(0.7, enterSec + Math.min(0.1, Math.max(0, hold - enterSec - exitSec) * 0.2));
      const dimInSec = Math.min(0.45, enterSec * 0.75);
      const u = (o.u != null && Number.isFinite(Number(o.u)))
        ? Number(o.u)
        : clamp(Number(p != null ? p : 1), 0, 1) * Math.max(enterSec, hold - exitSec);
      const enter = easeOut(seg(u, 0, enterSec));
      const exit = easeIO(seg(u, hold - exitSec, hold));
      const baseA = o.a != null ? clamp(Number(o.a), 0, 1) : 1;
      const aA = enter * (1 - exit) * baseA;
      const dy = 18 * (1 - enter) - 10 * exit;
      const pop = 0.88 + 0.12 * easeBack(seg(u, 0.12 * popScale, 0.62 * popScale));
      const dwell = seg(u, dwellStart, hold - exitSec);
      const dimK = easeOut(seg(u, 0, dimInSec)) * (1 - exit);
      const cx0 = b.x + b.w * 0.5;
      const cy0 = b.y + b.h * 0.5;

      if (!(aA > 0.01)) {
        return { cx: cx0, cy: cy0, box: b, lines: [], size: baseSize, fitSize: baseSize, maxW: 0, u, hold, A: aA, dy, pop, dwell, dimK };
      }

      const prompt = String(o.prompt != null ? o.prompt : (A.prompt || 'What happens next?')).trim() || 'What happens next?';
      const R = clamp(o.r != null ? Number(o.r) : 40, 24, 64);
      const maxW = Math.max(80, Math.min(b.w - 2 * R - 200, full ? 1040 : 520));
      const ladder = [[1, 3], [0.87, 3], [0.77, 3], [0.77, 4]];
      let lines = null;
      let size = baseSize;
      for (let li = 0; li < ladder.length && !lines; li++) {
        const sz = Math.max(34, Math.round(baseSize * ladder[li][0]));
        const tryL = wrapPrompt(prompt, sz, maxW, ladder[li][1]);
        if (tryL.every((l) => handTextWidth(l, sz) <= maxW)) {
          lines = tryL;
          size = sz;
        }
      }
      if (!lines) {
        const words = prompt.split(/\s+/).filter(Boolean);
        const curSz = Math.max(34, Math.round(baseSize * 0.77));
        const curLines = wrapPrompt(prompt, curSz, maxW, 4);
        const curMax = Math.max(...curLines.map((l) => handTextWidth(l, curSz)));
        const targetSz = Math.max(22, Math.floor(curSz * (maxW / Math.max(1, curMax))));
        const candSizes = [];
        for (let sz = Math.min(curSz - 1, targetSz); sz >= 22; sz -= 2) candSizes.push(sz);
        if (candSizes[candSizes.length - 1] !== 22) candSizes.push(22);
        for (let si = 0; si < candSizes.length && !lines; si++) {
          const sz = candSizes[si];
          const tryL = wrapPrompt(prompt, sz, maxW, 4);
          if (tryL.every((l) => handTextWidth(l, sz) <= maxW)) {
            lines = tryL;
            size = sz;
          }
        }
        if (!lines) {
          size = 22;
          lines = wrapWordsStrict(words, size, maxW, 4);
        }
      }

      const lineH = size * 1.22;
      const wMax = Math.max(...lines.map((l) => handTextWidth(l, size)));
      const padX = 46;
      const gut = 2 * R + 34;
      const cw = Math.max(wMax + gut + 2 * padX, Math.min(520, Math.max(240, b.w)));
      const ch = lines.length * lineH + 2 * 52 + 26;
      const stageW = (S && Number(S.W) > 0) ? Number(S.W) : 1920;
      const stageH = (S && Number(S.H) > 0) ? Number(S.H) : 1080;
      const safeX0 = 96;
      const safeX1 = stageW - 96;
      const safeY0 = 92;
      const safeY1 = stageH - 96;
      const rawX0 = cx0 - cw * 0.5;
      const rawY0 = cy0 - ch * 0.5;
      const x0 = clamp(rawX0, safeX0, Math.max(safeX0, safeX1 - cw - 16));
      const y0 = clamp(rawY0, safeY0, Math.max(safeY0, safeY1 - ch - 20));
      const cx = x0 === rawX0 ? cx0 : x0 + cw * 0.5;
      const cy = y0 === rawY0 ? cy0 : y0 + ch * 0.5;
      const targetDim = dark
        ? 0.42
        : Number((Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.dim) || 0.35);
      if (hasFn(S, 'focus')) {
        S.focus({
          style: 'none',
          dim: 1 - (1 - targetDim) * dimK,
          thinkFocus: true,
          thinkDimK: dimK,
          thinkCardA: aA,
          thinkCardBox: { x: x0, y: y0, w: cw, h: ch },
        });
      }
      const shadowTok = dark ? 'paper' : 'ink';
      const th = (-1.0 * Math.PI) / 180;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      const rotPt = (pt) => [
        cx + (pt[0] - cx) * ca - (pt[1] - cy) * sa,
        cy + (pt[0] - cx) * sa + (pt[1] - cy) * ca,
      ];
      // L-shaped sliver built along the ragged card's actual right/bottom polygon seam (zero interior bleed).
      const rawCard = raggedCardPts(x0, y0, cw, ch, 912, 3, 0);
      const cardPts = rawCard.map(rotPt);
      const rightSeq = rawCard.slice(12, 19);
      let pRightTop = [rawCard[12][0], y0 + 16];
      const rightInterior = [];
      for (let i = 0; i < rightSeq.length - 1; i++) {
        const a = rightSeq[i], bPt = rightSeq[i + 1];
        if (a[1] <= y0 + 16 && bPt[1] >= y0 + 16) {
          pRightTop = interpEdgeCross(a, bPt, 1, y0 + 16);
          for (let j = i + 1; j < rightSeq.length; j++) {
            if (rightSeq[j][1] > y0 + 16) rightInterior.push(rightSeq[j]);
          }
          break;
        }
      }
      const botLR = rawCard.slice(18, 31).reverse();
      let pBotLeft = [x0 + 12, rawCard[30][1]];
      const botInterior = [];
      for (let i = 0; i < botLR.length - 1; i++) {
        const a = botLR[i], bPt = botLR[i + 1];
        if (a[0] <= x0 + 12 && bPt[0] >= x0 + 12) {
          pBotLeft = interpEdgeCross(a, bPt, 0, x0 + 12);
          for (let j = i + 1; j < botLR.length - 1; j++) {
            if (botLR[j][0] > x0 + 12) botInterior.push(botLR[j]);
          }
          break;
        }
      }
      const lShadow = [
        pRightTop,
        [x0 + cw + 12, y0 + 16],
        [x0 + cw + 12, y0 + ch + 16],
        [x0 + 12, y0 + ch + 16],
        pBotLeft,
        ...botInterior,
        ...rightInterior.reverse(),
      ].map(rotPt);
      const tx = x0 + padX + gut;
      const ty = y0 + 52 + lineH * 0.5;
      const badgeC = o.badgeC || 'c3';
      let mark = null;

      withReg(S, () => {
        S.g({ y: dy, dim: false, live: false, isThinkCard: true }, () => {
          S.poly(lShadow, {
            c: shadowTok, fc: shadowTok, fill: 'solid', fillAlpha: 1, w: 0,
            a: (dark ? 0.9 : 0.35) * aA, sharp: true, wobble: 0, off: false, reg: true, duotone: false,
          });
          S.poly(cardPts, {
            c: 'c1', fc: dark ? 'paper2' : 'paper', fill: 'solid', fillAlpha: 0.97 * aA,
            w: 4, pen: '4b', a: aA, sharp: true, wobble: 0, off: false, reg: true,
          });
          mark = qMark(S, x0 + padX + R, ty + 4, R * pop, { style: 'cloud', a: aA, c: badgeC, pips: false });
          if (!isMuted(S, o)) {
            lines.forEach((l, i) => {
              S.label(tx, ty + i * lineH, l, {
                size, font: 'hand', c: 'ink', anchor: 'start', preserveCase: true, a: aA, transientFade: aA < 0.99,
              });
            });
          }
          dwellDots(S, x0 + cw - padX - 60, y0 + ch - 30, dwell, aA, dark ? 'c4' : 'c1');
        });
      }, { live: false, dim: false, isThinkCard: true });

      return { cx, cy, box: b, card: { x: x0, y: y0, w: cw, h: ch }, mark, lines, size, fitSize: size, maxW, u, hold, A: aA, dy, pop, dwell, dimK };
    },
  });

  // ---------- 9. texMorph ----------
  function readBalanced(str, idx) {
    if (str[idx] !== '{') return { content: str[idx] || '', next: idx + 1 };
    let depth = 1;
    let i = idx + 1;
    while (i < str.length && depth > 0) {
      if (str[i] === '{') depth += 1;
      else if (str[i] === '}') depth -= 1;
      i += 1;
    }
    return { content: str.slice(idx + 1, i - 1), next: i };
  }

  function parseTexExpr(tex) {
    const s = String(tex || '').trim();
    const out = [];
    let i = 0;
    while (i < s.length) {
      if (/\s/.test(s[i])) { i += 1; continue; }
      if (s.startsWith('\\frac', i)) {
        i += 5;
        while (i < s.length && /\s/.test(s[i])) i += 1;
        const num = readBalanced(s, i);
        i = num.next;
        while (i < s.length && /\s/.test(s[i])) i += 1;
        const den = readBalanced(s, i);
        i = den.next;
        out.push({ kind: 'frac', num: parseTexExpr(num.content), den: parseTexExpr(den.content) });
        continue;
      }
      const cm = /^\\(ca|cb|cc|cd|mu)\s*\{/.exec(s.slice(i));
      if (cm) {
        const macro = cm[1];
        const arg = readBalanced(s, i + cm[0].length - 1);
        i = arg.next;
        out.push({ kind: 'atom', tex: `\\${macro}{${arg.content}}`, key: `${macro}:${arg.content}`, raw: arg.content });
        continue;
      }
      if (s[i] === '\\') {
        const cmd = /^\\[A-Za-z]+/.exec(s.slice(i));
        const tok = cmd ? cmd[0] : s.slice(i, i + 2);
        i += tok.length;
        out.push({ kind: 'atom', tex: tok, key: tok, raw: tok });
        continue;
      }
      if (s[i] === '=' || s[i] === '+' || s[i] === '-' || s[i] === '(' || s[i] === ')') {
        out.push({ kind: 'atom', tex: s[i], key: s[i], raw: s[i] });
        i += 1;
        continue;
      }
      let j = i;
      while (j < s.length && !/[\s\\=+\-{}]/.test(s[j])) j += 1;
      const chunk = s.slice(i, j);
      out.push({ kind: 'atom', tex: chunk, key: chunk, raw: chunk });
      i = j;
    }
    return out;
  }

  function layoutTexAst(ast, cx, cy, size) {
    const gapW = size * 0.24;
    const atomGap = size * 0.20;
    const isOp = (raw) => /^[=+\-\u00d7\u00b7,]$/.test(String(raw || '').trim()) || /^\\(?:cdot|times|to|le|ge|approx)$/.test(String(raw || '').trim());
    const atomW = (raw, sc) => {
      const eff = Math.max(34, Math.round(size * sc));
      if (isOp(raw)) return eff * 0.92;
      return Math.max(0.95, String(raw || '').length * 0.56 + 0.22) * eff;
    };
    const measureList = (list, sc) => {
      let w = 0;
      const items = list.map((node) => {
        if (node.kind === 'frac') {
          const nm = measureList(node.num, sc * 0.88);
          const dm = measureList(node.den, sc * 0.88);
          const fw = Math.max(nm.w, dm.w) + size * 0.26;
          w += fw + gapW;
          return { node, w: fw, nm, dm };
        }
        const aw = atomW(node.raw, sc);
        w += aw + atomGap;
        return { node, w: aw };
      });
      return { w: Math.max(size * 0.6, w - atomGap), items };
    };
    const root = measureList(ast, 1);
    const flat = [];
    const bars = [];
    const place = (m, x0, yMid, sc) => {
      let x = x0;
      m.items.forEach((it) => {
        if (it.node.kind === 'frac') {
          const midX = x + it.w * 0.5;
          const subSize = Math.max(34, Math.round(size * sc * 0.88));
          const fracV = Math.max(subSize * 0.86, size * 0.74 * sc);
          bars.push({ x0: x, x1: x + it.w, y: yMid });
          place(it.nm, midX - it.nm.w * 0.5, yMid - fracV, sc * 0.88);
          place(it.dm, midX - it.dm.w * 0.5, yMid + fracV, sc * 0.88);
          x += it.w + gapW;
        } else {
          flat.push({
            key: it.node.key,
            raw: it.node.raw,
            tex: it.node.tex,
            x: x + it.w * 0.5,
            y: yMid,
            size: Math.max(34, Math.round(size * sc)),
          });
          x += it.w + atomGap;
        }
      });
    };
    place(root, cx - root.w * 0.5, cy, 1);
    return { tokens: flat, bars };
  }

  define('texMorph', {
    use: 'term-by-term KaTeX symbolic morphing along arcs preserving colour tokens',
    needs: ['box'],
    moving: true,
    focus: false,
    dur: 1.0,
    draw(S, A, p, o) {
      if (isMuted(S, o)) return null;
      const pt = anchorPoint(A.box || A.target || A.from) || [o.x != null ? o.x : 960, o.y != null ? o.y : 540];
      const texA = o.texA != null ? o.texA : (A.texA || '');
      const texB = o.texB != null ? o.texB : (A.texB || '');
      if (!texA && !texB) return null;
      const size = Math.max(34, Number(o.size != null ? o.size : 72));
      const lift = o.lift != null ? o.lift : size * 0.58;
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const idPre = o.id || 'tm';

      if (p <= 0.05 || !texB) {
        S.math(pt[0], pt[1], texA || texB, { size, a: baseA, id: `${idPre}-a` });
        return { x: pt[0], y: pt[1] };
      }
      if (p >= 0.95 || !texA) {
        S.math(pt[0], pt[1], texB || texA, { size, a: baseA, id: `${idPre}-b` });
        return { x: pt[0], y: pt[1] };
      }

      const layA = layoutTexAst(parseTexExpr(texA), pt[0], pt[1], size);
      const layB = layoutTexAst(parseTexExpr(texB), pt[0], pt[1], size);
      const k = easeIO(seg(p, 0.05, 0.95));

      withReg(S, () => {
        const nBars = Math.max(layA.bars.length, layB.bars.length);
        for (let bi = 0; bi < nBars; bi++) {
          const ba = layA.bars[bi] || layB.bars[bi];
          const bb = layB.bars[bi] || layA.bars[bi];
          if (!ba || !bb) continue;
          S.line(mix(ba.x0, bb.x0, k), mix(ba.y, bb.y, k), mix(ba.x1, bb.x1, k), mix(ba.y, bb.y, k), {
            c: 'ink', w: sw(S, Math.max(2.5, size * 0.05), o.scale), a: baseA, wobble: 0, off: false, reg: true,
          });
        }

        const usedB = new Set();
        const pairs = [];
        const unmatchedA = [];

        layA.tokens.forEach((ta, ia) => {
          let matchIdx = layB.tokens.findIndex((tb, ib) => !usedB.has(ib) && tb.key === ta.key);
          if (matchIdx < 0) {
            const prefixA = ta.key.split(':')[0];
            if (/^(ca|cb|cc|cd)$/.test(prefixA)) {
              matchIdx = layB.tokens.findIndex((tb, ib) => !usedB.has(ib) && tb.key.startsWith(prefixA + ':'));
            }
          }
          if (matchIdx >= 0) {
            usedB.add(matchIdx);
            pairs.push({ a: ta, b: layB.tokens[matchIdx], idx: ia });
          } else {
            unmatchedA.push({ a: ta, idx: ia });
          }
        });
        const unmatchedB = layB.tokens.map((tb, ib) => ({ b: tb, idx: ib })).filter((e) => !usedB.has(e.idx));

        pairs.forEach((pr, pi) => {
          const dist = Math.hypot(pr.b.x - pr.a.x, pr.b.y - pr.a.y);
          const isOperator = /^[=+\-\u00d7\u00b7,]$/.test(String(pr.a.raw || '').trim());
          const arcDir = pi % 2 === 0 ? -1 : 1;
          const shouldArc = !isOperator && (dist > 12 || pr.a.tex !== pr.b.tex);
          const arcLift = shouldArc ? arcDir * lift * Math.sin(Math.PI * k) : 0;
          const px = mix(pr.a.x, pr.b.x, k);
          const py = mix(pr.a.y, pr.b.y, k) + arcLift;
          if (shouldArc && dist > 14 && Math.sin(Math.PI * k) > 0.15) {
            const cp = [(pr.a.x + pr.b.x) * 0.5, (pr.a.y + pr.b.y) * 0.5 + arcDir * lift];
            S.path(quadPts([pr.a.x, pr.a.y], cp, [pr.b.x, pr.b.y], 12), {
              c: o.arcC || 'c3', w: sw(S, 'hair', o.scale), dash: [6, 5],
              a: baseA * 0.45 * Math.sin(Math.PI * k), wobble: 0, off: false, reg: true,
            });
          }
          const useTex = k < 0.5 ? pr.a.tex : pr.b.tex;
          const pop = pr.a.tex !== pr.b.tex ? (1 + 0.08 * Math.sin(Math.PI * k)) : 1;
          S.math(px, py, useTex, {
            size: Math.max(34, Math.round(mix(pr.a.size, pr.b.size, k) * pop)),
            a: baseA,
            id: `${idPre}-m-${pi}-${k < 0.5 ? 'a' : 'b'}`,
          });
        });

        unmatchedA.forEach(({ a: ta, idx }) => {
          const fa = 1 - seg(k, 0, 0.45);
          if (fa > 0.02) {
            S.math(ta.x, ta.y - 14 * (1 - fa), ta.tex, { size: ta.size, a: baseA * fa, id: `${idPre}-ua-${idx}` });
          }
        });

        unmatchedB.forEach(({ b: tb, idx }) => {
          const fb = seg(k, 0.45, 1.0);
          if (fb > 0.02) {
            const sc = mix(0.85, 1, easeBack(fb));
            S.math(tb.x, tb.y + 12 * (1 - fb), tb.tex, {
              size: Math.max(34, Math.round(tb.size * sc)),
              a: baseA * fb,
              id: `${idPre}-ub-${idx}`,
            });
          }
        });
      });
      return { x: pt[0], y: pt[1], p: k };
    },
  });

  // ---------- 10. bluntArrow (repression / inhibition, built on Ink.micro.bluntArrow) ----------
  // V5 timing: the shaft draws on (0..0.55) behind a leading dot, the capsule T-bar snaps in with easeBack
  // (0.50..0.70), the shaft end recoils ~17 px and settles (0.60..1.0). Inputs: pts, or { from, to } anchors
  // (auto edge-trimmed) with opts.route 'straight' (default) | 'elbow'. opts: { c ('c2'), w (6.4), bar (50),
  // gap (12), r (elbow corner 36), recoil (17) }. Returns { pts, done (bar landed), quiet (0..1 silencing) }.
  function elbowRoute(p0, p1, r) {
    const sx = Math.sign(p1[0] - p0[0]) || 1, sy = Math.sign(p1[1] - p0[1]) || 1;
    const rr = Math.max(0, Math.min(r, Math.abs(p1[0] - p0[0]) * 0.9, Math.abs(p1[1] - p0[1]) * 0.9));
    const out = [p0, [p1[0] - sx * rr, p0[1]]];
    for (let i = 1; i <= 10; i++) {
      const t = i / 10 * Math.PI / 2;
      out.push([p1[0] - sx * rr + sx * rr * Math.sin(t), p0[1] + sy * rr - sy * rr * Math.cos(t)]);
    }
    out.push(p1);
    return out;
  }
  define('bluntArrow', {
    use: 'repression connector: shaft draws on, capsule T-bar snaps in, recoils and settles (Ink.micro.bluntArrow)',
    needs: ['pts'],
    moving: true,
    focus: false,
    dur: 0.9,
    draw(S, A, p, o) {
      let pts = Array.isArray(A.pts) ? A.pts : (Array.isArray(o.pts) ? o.pts : null);
      if (!pts) {
        const fromAnc = A.from || A.target;
        const toAnc = A.to || o.to;
        const c0 = anchorPoint(fromAnc);
        const c1 = anchorPoint(toAnc);
        if (!c0 || !c1) return null;
        const elbow = o.route === 'elbow' && Math.abs(c1[0] - c0[0]) > 8 && Math.abs(c1[1] - c0[1]) > 8;
        const corner = [c1[0], c0[1]];
        const e0 = edgePointToward(fromAnc, elbow ? corner : c1);
        const e1 = edgePointToward(toAnc, elbow ? corner : c0);
        const gap = o.gap != null ? o.gap : 12;
        const step = (from, to, d) => {
          const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy) || 1;
          return [from[0] + dx / L * d, from[1] + dy / L * d];
        };
        const p0 = step(e0, elbow ? corner : e1, gap * 0.8);
        const p1 = step(e1, elbow ? corner : e0, gap);
        pts = elbow ? elbowRoute(p0, p1, o.r != null ? o.r : 36) : [p0, p1];
      }
      if (!pts || pts.length < 2) return null;
      const c = o.c || 'c2';
      const w = o.w != null ? o.w : 6.4;
      const bar = o.bar != null ? o.bar : 50;
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const tDraw = easeIO(seg(p, 0, 0.55));
      const tBar = seg(p, 0.5, 0.7);
      const tRec = seg(p, 0.6, 1.0);
      const recoil = Math.sin(Math.PI * tRec) * (o.recoil != null ? o.recoil : 17);
      const quiet = easeOut(seg(p, 0.66, 1));
      const done = tBar >= 1;

      if (tBar <= 0) {
        const sh = headOf(pts, tDraw);
        if (sh.length >= 2) {
          withReg(S, () => {
            S.path(sh, { c, w, a: baseA, wobble: 0, off: false, reg: true });
            const e = sh[sh.length - 1];
            S.dot(e[0], e[1], w * 0.95, { c, fc: c, fill: 'solid', w: 0, a: baseA, off: false, reg: true });
          });
        }
        return { pts: sh, done: false, quiet: 0 };
      }
      const shaft = recoil > 0.3 ? trimEnd(pts, recoil) : pts.slice();
      const barLen = bar * easeBack(tBar);
      if (Ink.micro && typeof Ink.micro.bluntArrow === 'function') {
        Ink.micro.bluntArrow(S, shaft, Object.assign({}, o, { c, w, bar: barLen, a: baseA }));
      } else {
        withReg(S, () => {
          S.path(shaft, { c, w, a: baseA, wobble: 0, off: false, reg: true });
          const [ux, uy] = tanEnd(shaft), e = shaft[shaft.length - 1], h = barLen;
          S.line(e[0] + uy * h, e[1] - ux * h, e[0] - uy * h, e[1] + ux * h, { c, w: w * 1.4, a: baseA, wobble: 0, off: false, reg: true });
        });
      }
      return { pts: shaft, done, quiet };
    },
  });

  // =====================================================================================
  // Ink.motion: V4 transferable motion kit (Set 5 + Set 9), ported to immediate mode.
  // A motion never draws a body. It returns a pose { x, y, s, r, o } (or a progress value) that a part applies,
  // or it reveals a stroke that was built ONCE from a fixed seed. Zero frame jitter: every geometry is a pure
  // function of (anchors, p, seed); a partial trace only cuts the same polyline at a longer arc length.
  // Hidden parts are emptied (part.vis(false)), never made transparent.
  // =====================================================================================
  const M_TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  // spring(t, { damp, freq }): a damped spring settle 0 -> 1 with a soft overshoot. A linear correction term makes
  // it land exactly: spring(0) = 0 and spring(1) = 1 for every damp / freq. damp = decay rate (default 6),
  // freq = oscillations over the move (default 1.25).
  function spring(t, o) {
    const oo = o || {};
    const u = clamp(Number(t) || 0, 0, 1);
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    const d = oo.damp != null ? Number(oo.damp) : 6;
    const w = FX_TAU * (oo.freq != null ? Number(oo.freq) : 1.25);
    const g = (x) => 1 - Math.exp(-d * x) * Math.cos(w * x);
    return g(u) + u * (1 - g(1));
  }
  const E = Object.freeze({
    lin: (t) => t,
    io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    spring: (t) => spring(t),
  });
  // progress of t inside [t0, t1], clamped and eased
  function span(t, t0, t1, ease) {
    const fn = E[ease || 'io'] || E.io;
    if (!(t1 > t0)) return t >= t1 ? fn(1) : fn(0);
    return fn(clamp((t - t0) / (t1 - t0), 0, 1));
  }
  function qbez(a, c, b, t) {
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  }
  // seeded PRNG (mulberry32): the only source of variation in Ink.motion
  function mrng(seed) {
    let a = ((seed == null ? 901 : seed) >>> 0) || 1;
    return function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Catmull-Rom through P, n samples per span
  function cr(P, n) {
    if (!P || P.length < 2) return (P || []).slice();
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(P[P.length - 1].slice());
    return out;
  }
  function arcLen(pts) {
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return s;
  }
  // first `want` px of a polyline whose cumulative arc lengths are s
  function prefix(pts, s, want) {
    if (!pts.length) return [];
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (s[i] <= want) { out.push(pts[i]); continue; }
      const u = (want - s[i - 1]) / ((s[i] - s[i - 1]) || 1);
      if (u > 0) out.push([lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]);
      break;
    }
    return out;
  }
  // point at arc-length fraction p along a polyline
  function along(pts, p) {
    if (!pts || !pts.length) return null;
    const s = arcLen(pts), q = prefix(pts, s, clamp(p, 0, 1) * s[s.length - 1]);
    return q[q.length - 1].slice();
  }
  // the first fraction p of a polyline (by arc length): a strand growing out of its source
  function grow(pts, p) {
    if (!pts || !pts.length) return [];
    const s = arcLen(pts);
    return prefix(pts, s, clamp(p, 0, 1) * s[s.length - 1]);
  }
  function normals(pts) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      out.push([-ty / l, tx / l]);
    }
    return out;
  }
  function arcPts(cx, cy, r, a0, a1, n) {
    const out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return out;
  }
  const anchorOf = (a) => anchorPoint(a) || [0, 0];
  // option bag without undefined keys, so caller holes never overwrite defaults
  function defined(o) {
    const out = {};
    if (o) for (const k of Object.keys(o)) if (o[k] !== undefined) out[k] = o[k];
    return out;
  }

  // A named part. pose({x, y, s, r, o}) places the part's home point at (x, y), scaled by s and turned by r
  // (radians) about it; o is its opacity. vis(on) puts its markup in or empties it. root may be an SVG/DOM node
  // holding g[data-part=name]; without a DOM (Node VM) a virtual part keeps the same state machine.
  function part(root, name, home, html) {
    let g = null;
    if (root && typeof root.querySelector === 'function') g = root.querySelector(`g[data-part="${name}"]`);
    if (!g && root && typeof root.querySelector === 'function') throw new Error('Ink.motion: no part ' + name);
    if (!g) {
      const attrs = Object.create(null);
      g = {
        virtual: true, innerHTML: '', attrs,
        setAttribute(k, v) { attrs[k] = String(v); },
        removeAttribute(k) { delete attrs[k]; },
        getAttribute(k) { return k in attrs ? attrs[k] : null; },
      };
    }
    const r2 = (v) => Math.round(v * 100) / 100;
    let shown = null, last = null, lastA = null, lastT = null;
    return {
      name, g, home: home || [0, 0], html: html == null ? null : html, state: { x: null, y: null, s: 1, r: 0, o: 1, shown: null },
      pose(o) {
        o = o || {};
        const h = this.home, x = o.x == null ? h[0] : o.x, y = o.y == null ? h[1] : o.y, s = o.s == null ? 1 : o.s, r = o.r || 0;
        const id = Math.abs(x - h[0]) < 1e-3 && Math.abs(y - h[1]) < 1e-3 && Math.abs(s - 1) < 1e-4 && Math.abs(r) < 1e-4;
        const tr = id ? null : `translate(${r2(x)} ${r2(y)}) rotate(${r2(r * 180 / Math.PI)}) scale(${Math.round(s * 1e4) / 1e4}) translate(${r2(-h[0])} ${r2(-h[1])})`;
        if (tr !== lastT) { if (tr) g.setAttribute('transform', tr); else g.removeAttribute('transform'); lastT = tr; }
        Object.assign(this.state, { x, y, s, r });
        return this.alpha(o.o == null ? 1 : o.o);
      },
      alpha(a) {
        const v = a >= 0.999 ? null : Math.max(0, a).toFixed(3);
        if (v !== lastA) { if (v == null) g.removeAttribute('opacity'); else g.setAttribute('opacity', v); lastA = v; }
        this.state.o = a >= 0.999 ? 1 : Math.max(0, a);
        return this;
      },
      // hidden = emptied markup (never opacity 0), so a checker only ever sees what the frame shows
      vis(on) {
        on = !!on && this.html != null;
        if (on === shown) return this;
        shown = on; last = null; this.state.shown = on;
        g.innerHTML = on ? this.html : '';
        return this;
      },
      set(s) { if (s === last) return this; last = s; shown = null; this.state.shown = Boolean(s); g.innerHTML = s; return this; },
      cache(s) { this.html = s; shown = true; last = null; this.state.shown = true; return this; },
    };
  }

  // dock: fly from `from` to `to` on an arc lifted by `lift` px, growing s0 -> s1 and turning r0 -> r1, then settle:
  // overshoot `settle` px past the target along the approach and spring back. Flight is the first 80 %.
  // via = waypoints (smooth curve through them), grow = [q0, q1] stretch of the flight in which s0 -> s1,
  // turn = q by which the turn r0 -> r1 is done. p = 1 lands exactly on `to`.
  function dock(p, o) {
    o = o || {};
    const a = anchorOf(o.from), b = anchorOf(o.to), lift = o.lift == null ? 60 : o.lift, st = o.settle == null ? 7 : o.settle, cut = 0.8;
    const c = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - lift];
    const s0 = o.s0 == null ? 1 : o.s0, s1 = o.s1 == null ? 1 : o.s1, r0 = o.r0 || 0, r1 = o.r1 || 0;
    const gr = o.grow || [0, 1], tn = o.turn || 1;
    const path = o.via ? cr([a].concat(o.via.map(anchorOf), [b]), 16) : null;
    const u = clamp(p == null ? 1 : p, 0, 1);
    if (u <= cut) {
      const q = E.io(u / cut), pt = path ? along(path, q) : qbez(a, c, b, q);
      return { x: pt[0], y: pt[1], s: lerp(s0, s1, span(q, gr[0], gr[1], 'io')), r: lerp(r0, r1, span(q, 0, tn, 'io')), o: 1, docked: false };
    }
    const pe = path ? path[Math.max(0, path.length - 4)] : c;
    const dx = b[0] - pe[0], dy = b[1] - pe[1], L = Math.hypot(dx, dy) || 1;
    const k = u >= 1 ? 0 : Math.sin(Math.PI * (u - cut) / (1 - cut)) * st;
    return { x: b[0] + dx / L * k, y: b[1] + dy / L * k, s: s1, r: r1, o: 1, docked: true };
  }

  // lens: a ring on one asset travels along a curve (via) and opens into a detail box. Returns the lens circle
  // (centre, radius, opacity) and the pose of the box's content part (home = box centre), which grows out of the
  // ring: scale from ring size to 1, faded in over the first quarter.
  function lens(p, o) {
    o = o || {};
    const R = o.ring && o.ring.r != null && o.ring.x != null && o.ring.w == null ? o.ring : (() => {
      const c = anchorOf(o.ring); return { x: c[0], y: c[1], r: (o.ring && o.ring.r) || 40 };
    })();
    const B = anchorBox(o.box) || { x: R.x, y: R.y, w: 2 * R.r, h: 2 * R.r };
    const bc = [B.x + B.w / 2, B.y + B.h / 2], via = o.via ? anchorOf(o.via) : [(R.x + bc[0]) / 2, Math.max(R.y, bc[1]) + 120];
    const u = clamp(p == null ? 1 : p, 0, 1);
    const q = E.io(u), c = qbez([R.x, R.y], via, bc, q), s0 = (2 * R.r) / Math.max(1, Math.max(B.w, B.h));
    const s = lerp(s0, 1, q), rad = Math.max(R.r, 0.5 * Math.hypot(B.w, B.h) * s + 8);
    return {
      c, r: rad, o: u < 0.78 ? 1 : 1 - span(u, 0.78, 1, 'lin'),
      content: { x: c[0], y: c[1], s, o: span(u, 0, 0.25, 'out') },
    };
  }

  // slide: a redraw parameter from a to b (the part redraws itself at that value)
  function slide(p, a, b) { return lerp(a == null ? 0 : a, b == null ? 1 : b, clamp(p == null ? 1 : p, 0, 1)); }

  // pop: a small marker lands: scale s0 -> peak -> 1 with a quick fade in (ease: 'back' = V5 overshoot)
  function pop(p, o) {
    o = o || {};
    const q = clamp(p == null ? 1 : p, 0, 1);
    if (o.ease === 'back') return { s: q <= 0 ? 0.001 : Math.max(0.001, E.back(q)), o: span(q, 0, 0.3, 'out') };
    const s0 = o.s0 == null ? 0.6 : o.s0, peak = o.peak == null ? 1.04 : o.peak;
    const s = q < 0.7 ? lerp(s0, peak, E.out(q / 0.7)) : lerp(peak, 1, E.io((q - 0.7) / 0.3));
    return { s, o: span(q, 0, 0.35, 'out') };
  }

  // pulse: a part breathes n times (1 -> 1 + amp -> 1): "this one". o may be a bare amp number (V5 form).
  function pulse(p, o) {
    const oo = typeof o === 'number' ? { amp: o } : (o || {});
    const amp = oo.amp == null ? 0.16 : oo.amp, n = oo.n || 1;
    return { s: 1 + amp * Math.abs(Math.sin(Math.PI * n * clamp(p == null ? 1 : p, 0, 1))) };
  }

  // focus / timeline: beats [{ id, d, live }]; parts outside `live` dim to 0.22, cross-faded over 0.4 s
  function focus(beats, o) {
    o = o || {};
    const DIM = o.dim == null ? 0.22 : o.dim, X = o.cross == null ? 0.4 : o.cross;
    let t0 = 0;
    const B = (beats || []).map((b) => {
      const d = Math.max(1e-6, Number(b.d) || 0);
      const r = Object.assign({}, b, { d, t0, t1: t0 + d });
      t0 += d;
      return r;
    });
    if (!B.length) B.push({ id: 'all', d: 1, t0: 0, t1: 1 });
    const dur = t0 || 1;
    const idx = (t) => { let i = 0; while (i < B.length - 1 && t >= B[i].t1) i++; return i; };
    const dimOf = (b, name) => (b.live && !b.live.includes(name) ? 1 : 0);
    return {
      beats: B, dur, DIM,
      at(t) { const i = idx(t), b = B[i]; return { id: b.id, i, t0: b.t0, t1: b.t1, p: clamp((t - b.t0) / b.d, 0, 1), local: t - b.t0 }; },
      alpha(t, name) {
        const i = idx(t), b = B[i], prev = i ? B[i - 1] : b;
        return 1 - (1 - DIM) * lerp(dimOf(prev, name), dimOf(b, name), span(t, b.t0, b.t0 + X, 'io'));
      },
      live(t, name) { return this.alpha(t, name) >= 0.999; },
    };
  }
  const timeline = focus;

  // travel: ride a smooth route between anchors, then settle. Flight is the first 84 %, eased; the part fades in
  // over the first 12 % and swells slightly mid-flight (lift); the last 16 % is a small spring back.
  function travel(p, o) {
    o = o || {};
    const a = anchorOf(o.from), b = anchorOf(o.to), path = cr([a].concat((o.via || []).map(anchorOf), [b]), 18);
    const cut = 0.84, lift = o.lift == null ? 0.08 : o.lift, st = o.settle == null ? 5 : o.settle;
    const u = clamp(p == null ? 1 : p, 0, 1);
    const fade = span(u, 0, 0.12, 'out');
    if (u <= cut) {
      const q = E.io(u / cut), pt = along(path, q);
      return { x: pt[0], y: pt[1], s: 1 + lift * Math.sin(Math.PI * q), o: fade, path };
    }
    const pe = path[Math.max(0, path.length - 4)], dx = b[0] - pe[0], dy = b[1] - pe[1], L = Math.hypot(dx, dy) || 1;
    const k = u >= 1 ? 0 : Math.sin(Math.PI * (u - cut) / (1 - cut)) * st;
    return { x: b[0] + dx / L * k, y: b[1] + dy / L * k, s: 1, o: 1, path };
  }

  // stroke: a polyline resampled ONCE; at(p) is its first fraction p by arc length (quantised to 1/600 so a seek
  // never re-cuts by a hair), draw(S, p) emits it registered (off:false, wobble 0) so frame k+1 = frame k + more ink.
  function resample(pts, step) {
    const s = arcLen(pts), L = s[s.length - 1];
    if (!(L > 0)) return pts.map((q) => q.slice());
    const n = Math.max(2, Math.ceil(L / Math.max(0.5, step || 3)) + 1), out = [];
    let j = 1;
    for (let i = 0; i < n; i++) {
      const want = L * i / (n - 1);
      while (j < s.length - 1 && s[j] < want) j++;
      const u = (want - s[j - 1]) / ((s[j] - s[j - 1]) || 1);
      out.push([lerp(pts[j - 1][0], pts[j][0], u), lerp(pts[j - 1][1], pts[j][1], u)]);
    }
    return out;
  }
  function stroke(pts, o) {
    o = Object.assign({ w: 4, c: 'ink', a: 1, step: 3 }, defined(o));
    const base = resample((pts || []).map(anchorOf), o.step), s = arcLen(base), len = s[s.length - 1] || 0;
    const memo = new Map();
    const baseFocus = pickFocusOpts(o);
    const at = (p) => {
      const k = Math.round(clamp(p == null ? 1 : p, 0, 1) * 600);
      if (k <= 0) return [];
      if (!memo.has(k)) memo.set(k, prefix(base, s, (k / 600) * len));
      return memo.get(k);
    };
    return {
      pts: base, len, o, at,
      draw(S, p, st) {
        const q = at(p);
        if (q.length < 2) return null;
        const so = Object.assign({ c: o.c, w: o.w, a: o.a }, baseFocus, st || {}, { wobble: 0, off: false, reg: true });
        withReg(S, () => { S.path(q, so); }, pickFocusOpts(so));
        return { pts: q, end: q[q.length - 1].slice() };
      },
    };
  }
  // trace(S, ptsOrStroke, p, st): a stroke revealed by arc length (vectors, legs, underlines, curves)
  function trace(S, src, p, st) {
    const sk = src && !Array.isArray(src) && typeof src.at === 'function' ? src : stroke(src, st);
    const q = sk.at(p);
    if (S && q.length >= 2) sk.draw(S, p, st);
    return { pts: q, len: sk.len, end: q.length ? q[q.length - 1].slice() : null, stroke: sk };
  }

  // sweep: a capsule drawn round a box from its leading side, both halves at once.
  // dir 'x': left middle -> over the top and under the bottom to the right. dir 'y': top middle -> down both sides.
  function sweep(box, o) {
    o = Object.assign({ dir: 'x', r: 18, w: 3.4, c: 'c1' }, defined(o));
    const b = anchorBox(box) || { x: 0, y: 0, w: 2, h: 2 };
    const { x, y, w, h } = b, r = Math.max(0, Math.min(o.r, w / 2 - 1, h / 2 - 1)), H = Math.PI / 2, N = 8;
    let a, c;
    if (o.dir === 'x') {
      a = [[x, y + h / 2], [x, y + r]].concat(arcPts(x + r, y + r, r, Math.PI, 3 * H, N), [[x + w - r, y]], arcPts(x + w - r, y + r, r, 3 * H, M_TAU, N), [[x + w, y + h / 2]]);
      c = [[x, y + h / 2], [x, y + h - r]].concat(arcPts(x + r, y + h - r, r, Math.PI, H, N), [[x + w - r, y + h]], arcPts(x + w - r, y + h - r, r, H, 0, N), [[x + w, y + h / 2]]);
    } else {
      a = [[x + w / 2, y], [x + r, y]].concat(arcPts(x + r, y + r, r, 3 * H, Math.PI, N), [[x, y + h - r]], arcPts(x + r, y + h - r, r, Math.PI, H, N), [[x + w / 2, y + h]]);
      c = [[x + w / 2, y], [x + w - r, y]].concat(arcPts(x + w - r, y + r, r, 3 * H, M_TAU, N), [[x + w, y + h - r]], arcPts(x + w - r, y + h - r, r, 0, H, N), [[x + w / 2, y + h]]);
    }
    const A = stroke(a, { w: o.w, c: o.c, a: o.a == null ? 1 : o.a });
    const C = stroke(c, { w: o.w, c: o.c, a: o.a == null ? 1 : o.a });
    return {
      box: b, halves: [A, C],
      at: (p) => [A.at(p), C.at(p)],
      draw(S, p, st) { const ra = A.draw(S, p, st), rc = C.draw(S, p, st); return ra || rc ? { a: ra, b: rc } : null; },
    };
  }

  // warpStroke: a stroke stored as (base point, normal offset) pairs in world units, never as screen pixels.
  // ws.pieces(map, { p, iv }) maps the base through any affine `map` and re-offsets each strand along the mapped
  // normal, so widths never stretch and the strands never re-roll. iv = visible [t0, t1] pieces of the base.
  function warpStroke(pts, o) {
    o = Object.assign({ w: 4, c: 'ink', a: 1, seed: 931, unit: 1, step: 3, closed: false, strands: 2, amp: 0.32 }, defined(o));
    const R = mrng(o.seed + 7), P = o.closed ? pts.concat([pts[0]]) : pts.slice();
    const scr = P.map((q) => [q[0] * o.unit, q[1] * o.unit]), S0 = arcLen(scr), L0 = S0[S0.length - 1] || 0;
    const N = Math.max(2, Math.ceil(L0 / Math.max(0.5, o.step)) + 1), base = [], s0 = [];
    let j = 1;
    for (let i = 0; i < N; i++) {
      const want = L0 * i / (N - 1);
      while (j < S0.length - 1 && S0[j] < want) j++;
      const u = (want - S0[j - 1]) / ((S0[j] - S0[j - 1]) || 1);
      base.push([lerp(P[j - 1][0], P[j][0], u), lerp(P[j - 1][1], P[j][1], u)]);
      s0.push(want);
    }
    const n = Math.max(1, o.strands | 0), hw = o.w * 0.32, strands = [];
    for (let k = 0; k < n; k++) {
      const uu = n === 1 ? 0 : -1 + 2 * (k + 0.5) / n, e = Math.abs(uu);
      const f1 = 1 / (28 + 30 * R()), ph = R() * M_TAU, ofs = uu * hw;
      strands.push({
        d: s0.map((sv) => ofs + o.amp * Math.sin(sv * f1 + ph)),
        w: Math.max(0.8, (o.w / n) * (n === 1 ? 1 : 1.25) * (1 - 0.2 * e)),
        a: clamp(o.a * (1 - 0.3 * e) * (0.9 + 0.1 * R()), 0, 1),
      });
    }
    const M1 = N - 1;
    function pieces(map, q) {
      q = q || {};
      const p = q.p == null ? 1 : clamp(q.p, 0, 1);
      if (p <= 0) return [];
      const B = base.map(map), nm = normals(B);
      const ivs = (q.iv || [[0, 1]]).map(([a, b]) => [a, Math.min(b, p)]).filter(([a, b]) => b - a > 1e-4);
      const out = [];
      const at = (arr, x) => { const i = Math.min(M1 - 1, Math.floor(x)), u = x - i; return [lerp(arr[i][0], arr[i + 1][0], u), lerp(arr[i][1], arr[i + 1][1], u)]; };
      ivs.forEach(([ta, tb]) => {
        const ia = ta * M1, ib = tb * M1, i0 = Math.ceil(ia + 1e-9), i1 = Math.floor(ib - 1e-9);
        const idx = [ia]; for (let i = i0; i <= i1; i++) idx.push(i); idx.push(ib);
        const cl = idx.map((x) => at(B, x));
        const lines = strands.map((st) => ({
          w: st.w, a: st.a,
          pts: idx.map((x, k) => {
            const i = Math.min(M1 - 1, Math.floor(x)), u = x - i, nn = nm[Math.min(M1, Math.round(x))], dd = lerp(st.d[i], st.d[i + 1], u);
            return [cl[k][0] + nn[0] * dd, cl[k][1] + nn[1] * dd];
          }),
        }));
        out.push({ t0: ta, t1: tb, center: cl, strands: lines });
      });
      return out;
    }
    return {
      base, n: N, o, pieces,
      draw(S, map, q) {
        q = q || {};
        const pc = pieces(map, q);
        if (!pc.length) return pc;
        withReg(S, () => {
          pc.forEach((piece) => piece.strands.forEach((st) => {
            if (st.pts.length >= 2) S.path(st.pts, { c: q.c || o.c, w: st.w, a: st.a * (q.a == null ? 1 : q.a), wobble: 0, off: false, reg: true });
          }));
        });
        return pc;
      },
    };
  }

  // clipIv: visible pieces of segment a->b inside box, minus keep-out boxes (screen px); returns [[t0, t1], ...]
  function clipIv(a, b, box, keep, minPx) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const lb = (r) => {
      let t0 = 0, t1 = 1;
      const P = [-dx, dx, -dy, dy], Qv = [a[0] - r.x, r.x + r.w - a[0], a[1] - r.y, r.y + r.h - a[1]];
      for (let i = 0; i < 4; i++) {
        if (Math.abs(P[i]) < 1e-12) { if (Qv[i] < 0) return null; continue; }
        const t = Qv[i] / P[i];
        if (P[i] < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      }
      return t0 < t1 ? [t0, t1] : null;
    };
    const w = box ? lb(box) : [0, 1];
    if (!w) return [];
    let iv = [w];
    (keep || []).forEach((r) => {
      const c = lb(r);
      if (!c) return;
      const nx = [];
      iv.forEach(([s, e]) => {
        if (c[1] <= s || c[0] >= e) { nx.push([s, e]); return; }
        if (c[0] > s) nx.push([s, c[0]]);
        if (c[1] < e) nx.push([c[1], e]);
      });
      iv = nx;
    });
    const mn = (minPx == null ? 6 : minPx) / L;
    return iv.filter(([s, e]) => e - s > mn);
  }

  // gridWarp: a whole plot grid carried by a 2x2 matrix M; lerp identity -> A with mat(s, A) and every line
  // follows. Lines are cut analytically to the plot window and broken round keep-out boxes (labels).
  // o: { O: [x, y] origin px, U: px per unit, box: plot window px, u: [k0, k1], v: [k0, k1], ext: [lo, hi] }
  function gridWarp(o) {
    o = Object.assign({ u: [-3, 5], v: [-1, 4], ext: [-4, 7], seed: 9700, step: 14 }, defined(o));
    o.grid = Object.assign({ w: 1.7, c: 'c4', a: 0.42, strands: 2 }, defined(o.grid));
    o.axis = Object.assign({ w: 3, c: 'ink', a: 0.85, strands: 3 }, defined(o.axis));
    const box = o.box ? anchorBox(o.box) : null;
    const U = o.U != null ? o.U : (box ? box.w / Math.max(1, o.u[1] - o.u[0] + 2) : 60);
    const O = o.O ? anchorOf(o.O) : (box ? [box.x + box.w / 2, box.y + box.h / 2] : [0, 0]);
    const toScr = (w) => [O[0] + U * w[0], O[1] - U * w[1]];
    const mat = (s, A) => [[1 + s * (A[0][0] - 1), s * A[0][1]], [s * A[1][0], 1 + s * (A[1][1] - 1)]];
    const app = (Mx, p) => [Mx[0][0] * p[0] + Mx[0][1] * p[1], Mx[1][0] * p[0] + Mx[1][1] * p[1]];
    const map = (Mx) => (p) => toScr(app(Mx, p));
    const lines = [];
    let sd = o.seed;
    for (let k = o.u[0]; k <= o.u[1]; k++) {
      const sty = k === 0 ? o.axis : o.grid;
      lines.push({ k, dir: 'u', axis: k === 0, st: warpStroke([[k, o.ext[0]], [k, o.ext[1]]], Object.assign({ unit: U, step: o.step, seed: sd += 17 }, sty)) });
    }
    for (let k = o.v[0]; k <= o.v[1]; k++) {
      const sty = k === 0 ? o.axis : o.grid;
      lines.push({ k, dir: 'v', axis: k === 0, st: warpStroke([[o.ext[0], k], [o.ext[1], k]], Object.assign({ unit: U, step: o.step, seed: sd += 17 }, sty)) });
    }
    function visible(Mx, q) {
      q = q || {};
      const mp = map(Mx), out = [];
      lines.forEach((ln) => {
        const B = ln.st.base, a = mp(B[0]), b = mp(B[B.length - 1]);
        let iv = clipIv(a, b, box, q.keep);
        if (q.p != null && q.p < 1) iv = iv.map(([s, e]) => [s, s + (e - s) * clamp(q.p, 0, 1)]).filter(([s, e]) => e - s > 1e-4);
        if (iv.length) out.push({ ln, iv });
      });
      return { mp, out };
    }
    return {
      U, O, box, toScr, mat, app, map, lines,
      pieces(Mx, q) { const v = visible(Mx, q); return v.out.map(({ ln, iv }) => ({ k: ln.k, dir: ln.dir, axis: ln.axis, pieces: ln.st.pieces(v.mp, { iv }) })); },
      draw(S, Mx, q) {
        const v = visible(Mx, q);
        withReg(S, () => { v.out.forEach(({ ln, iv }) => ln.st.draw(S, v.mp, { iv, a: q && q.a })); });
        return v.out.length;
      },
    };
  }

  function resolveEase(ease, fallback) {
    if (typeof ease === 'function') return ease;
    const key = String(ease || fallback || 'io');
    if (key === 'linear') return E.lin;
    return E[key] || E[fallback || 'io'] || E.io;
  }

  function toMotionPt(item, anchorsMap) {
    if (!item) return null;
    if (typeof item === 'string' && anchorsMap && anchorsMap[item]) {
      return anchorPoint(anchorsMap[item]);
    }
    if (Array.isArray(item) && item.length >= 2) {
      const x = Number(item[0]);
      const y = Number(item[1]);
      return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
    }
    if (typeof item === 'object') {
      // Check explicit point coordinates first so waypoint objects with extra fields (e.g. { x, y, w, loss }) stay points.
      if (item.x != null && item.y != null) {
        const x = Number(item.x);
        const y = Number(item.y);
        if (Number.isFinite(x) && Number.isFinite(y)) return [x, y];
      }
      return anchorPoint(item);
    }
    return null;
  }

  function resampleOpenOrClosed(pts, count, closed) {
    if (!pts || !pts.length) return [];
    const n = Math.max(2, Math.round(Number(count) || pts.length));
    const ring = closed ? pts.concat([pts[0]]) : pts.slice();
    if (ring.length < 2) return Array.from({ length: n }, () => pts[0].slice());
    const s = arcLen(ring);
    const total = s[s.length - 1];
    if (!(total > 1e-6)) return Array.from({ length: n }, () => pts[0].slice());
    const out = [];
    let j = 1;
    for (let i = 0; i < n; i++) {
      const want = closed ? (total * i) / n : (total * i) / (n - 1);
      while (j < s.length - 1 && s[j] < want) j++;
      const segLen = s[j] - s[j - 1];
      const u = segLen > 1e-6 ? clamp((want - s[j - 1]) / segLen, 0, 1) : 0;
      out.push([lerp(ring[j - 1][0], ring[j][0], u), lerp(ring[j - 1][1], ring[j][1], u)]);
    }
    if (!closed) {
      out[0] = pts[0].slice();
      out[n - 1] = pts[pts.length - 1].slice();
    }
    return out;
  }

  function ellipsePts(cx, cy, rx, ry, n) {
    const k = n || 24;
    const out = [];
    for (let i = 0; i < k; i++) {
      const a = (i / k) * M_TAU;
      out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    return out;
  }

  function concatSegPts(segs) {
    const out = [];
    for (let i = 0; i < segs.length; i++) {
      const segPts = segs[i];
      if (!segPts || !segPts.length) continue;
      for (let j = 0; j < segPts.length; j++) {
        const pt = segPts[j];
        const last = out[out.length - 1];
        if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 1e-4) {
          out.push(pt.slice());
        }
      }
    }
    return out;
  }

  // subSpan(p, idx, count, opts): maps global 0..1 progress to local 0..1 progress for step idx of count.
  function subSpan(p, idx, count, opts) {
    const o = opts || {};
    const n = Math.max(1, Math.floor(Number(count) || 1));
    const i = Math.floor(Number(idx) || 0);
    const q = clamp(Number(p) || 0, 0, 1);
    if (i < 0) return q > 0 ? 1 : 0;
    if (i >= n) return 0;
    const ov = clamp(Number(o.overlap || 0), 0, 0.9);
    const dwell = clamp(Number(o.dwell || 0), 0, 0.85);
    const slot = 1 / (1 + (n - 1) * (1 - ov));
    const stride = slot * (1 - ov);
    const start = i * stride;
    const moveDur = Math.max(1e-6, slot * (1 - dwell));
    const end = start + moveDur;
    const raw = q <= start ? 0 : q >= end ? 1 : (q - start) / moveDur;
    return resolveEase(o.ease, 'io')(clamp(raw, 0, 1));
  }

  // tweenValue(from, to, p, opts): smooth numeric interpolation + formatted text with true minus U+2212.
  function tweenValue(from, to, p, opts) {
    const o = opts || {};
    const a = Number(from) || 0;
    const b = Number(to) || 0;
    const u = clamp(Number(p) || 0, 0, 1);
    const ep = resolveEase(o.ease, 'io')(u);
    const value = lerp(a, b, ep);
    const dec = o.dec != null ? Math.max(0, Math.min(10, Math.round(Number(o.dec)))) : 2;
    const eps = 0.5 * Math.pow(10, -dec);
    const absStr = Math.abs(value) < eps ? (0).toFixed(dec) : Math.abs(value).toFixed(dec);
    const sgn = value <= -eps ? '\u2212' : (o.sign && value > eps ? '+' : '');
    const text = (o.prefix || '') + sgn + absStr + (o.unit || '') + (o.suffix || '');
    return { value, text, p: ep };
  }

  // followCurve(curveOrPts, p, opts): sample polyline or fn(u)->[x,y] at arc-length fraction p.
  function followCurve(curveOrPts, p, opts) {
    const o = opts || {};
    const steps = Math.max(2, Math.round(Number(o.steps) || 64));
    let pts = [];
    if (typeof curveOrPts === 'function') {
      for (let i = 0; i <= steps; i++) {
        const pt = toMotionPt(curveOrPts(i / steps));
        if (pt) pts.push(pt);
      }
    } else if (Array.isArray(curveOrPts)) {
      pts = curveOrPts.map((q) => toMotionPt(q)).filter(Boolean);
    }
    if (!pts.length) {
      return { x: 0, y: 0, dx: 1, dy: 0, angle: 0, u: 0, pts: [], headPts: [] };
    }
    if (pts.length === 1) {
      return { x: pts[0][0], y: pts[0][1], dx: 1, dy: 0, angle: 0, u: 0, pts: [pts[0].slice()], headPts: [pts[0].slice()] };
    }
    const rawP = Number(p) || 0;
    const shouldClamp = o.clamp !== false;
    const pIn = shouldClamp ? clamp(rawP, 0, 1) : rawP;
    const easeFn = resolveEase(o.ease, 'io');
    const eased = easeFn(clamp(pIn, 0, 1));
    const u = shouldClamp ? clamp(eased, 0, 1) : eased;
    const s = arcLen(pts);
    const total = s[s.length - 1];
    const want = clamp(u, 0, 1) * total;
    const headPts = total < 1e-6 ? [pts[0].slice()] : prefix(pts, s, want);
    const endPt = headPts[headPts.length - 1] || pts[0];
    let segIdx = 1;
    while (segIdx < s.length - 1 && s[segIdx] < want) segIdx++;
    let dx = pts[segIdx][0] - pts[segIdx - 1][0];
    let dy = pts[segIdx][1] - pts[segIdx - 1][1];
    let segL = Math.hypot(dx, dy);
    if (segL < 1e-6) {
      for (let off = 1; off < pts.length; off++) {
        const f = segIdx + off;
        const b = segIdx - off;
        if (f < pts.length) {
          const fx = pts[f][0] - pts[f - 1][0];
          const fy = pts[f][1] - pts[f - 1][1];
          const fl = Math.hypot(fx, fy);
          if (fl >= 1e-6) { dx = fx; dy = fy; segL = fl; break; }
        }
        if (b >= 1) {
          const bx = pts[b][0] - pts[b - 1][0];
          const by = pts[b][1] - pts[b - 1][1];
          const bl = Math.hypot(bx, by);
          if (bl >= 1e-6) { dx = bx; dy = by; segL = bl; break; }
        }
      }
    }
    const ux = segL >= 1e-6 ? dx / segL : 1;
    const uy = segL >= 1e-6 ? dy / segL : 0;
    return {
      x: endPt[0],
      y: endPt[1],
      dx: ux,
      dy: uy,
      angle: Math.atan2(uy, ux),
      u,
      pts,
      headPts,
    };
  }

  function buildStepSegs(wps, mode, curveFn, arcHeight) {
    const nSegs = wps.length - 1;
    const segs = [];
    const heights = [];

    if (mode === 'roll') {
      if (curveFn) {
        if (curveFn.length >= 2) {
          for (let i = 0; i < nSegs; i++) {
            const a = wps[i];
            const b = wps[i + 1];
            const segPts = [];
            for (let k = 0; k <= 24; k++) {
              const pt = toMotionPt(curveFn(k / 24, i, a, b));
              if (pt) segPts.push(pt);
            }
            segs.push(segPts.length >= 2 ? segPts : [a.slice(), b.slice()]);
            heights.push(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25);
          }
          return { segs, heights };
        }
        const probe = curveFn(0.5);
        if (typeof probe === 'number') {
          for (let i = 0; i < nSegs; i++) {
            const a = wps[i];
            const b = wps[i + 1];
            const segPts = [];
            for (let k = 0; k <= 24; k++) {
              const x = lerp(a[0], b[0], k / 24);
              const y = Number(curveFn(x));
              segPts.push([x, Number.isFinite(y) ? y : lerp(a[1], b[1], k / 24)]);
            }
            segs.push(segPts);
            heights.push(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25);
          }
          return { segs, heights };
        }
        // Parametric fn(u) -> [x, y] with u in [0, 1]
        const samples = 96;
        const sampled = [];
        for (let m = 0; m <= samples; m++) {
          const u = m / samples;
          const pt = toMotionPt(curveFn(u));
          if (pt) sampled.push({ u, pt });
        }
        const wpU = wps.map((wp) => {
          let bestU = 0;
          let bestD = Infinity;
          for (let m = 0; m < sampled.length; m++) {
            const d = Math.hypot(sampled[m].pt[0] - wp[0], sampled[m].pt[1] - wp[1]);
            if (d < bestD) { bestD = d; bestU = sampled[m].u; }
          }
          return { u: bestU, d: bestD };
        });
        for (let i = 0; i < nSegs; i++) {
          const a = wps[i];
          const b = wps[i + 1];
          const u0 = wpU[i].u;
          const u1 = wpU[i + 1].u;
          const segPts = [];
          for (let k = 0; k <= 24; k++) {
            const pt = toMotionPt(curveFn(lerp(u0, u1, k / 24)));
            if (pt) segPts.push(pt);
          }
          if (segPts.length >= 2) {
            if (wpU[i].d <= 2.5) segPts[0] = a.slice();
            if (wpU[i + 1].d <= 2.5) segPts[segPts.length - 1] = b.slice();
          }
          segs.push(segPts.length >= 2 ? segPts : [a.slice(), b.slice()]);
          heights.push(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25);
        }
        return { segs, heights };
      }

      if (wps.length >= 3) {
        const nSub = 16;
        const smooth = cr(wps, nSub);
        for (let i = 0; i < nSegs; i++) {
          const a = wps[i];
          const b = wps[i + 1];
          const slicePts = smooth.slice(i * nSub, (i + 1) * nSub + 1).map((q) => q.slice());
          segs.push(slicePts.length >= 2 ? slicePts : [a.slice(), b.slice()]);
          heights.push(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25);
        }
        return { segs, heights };
      }
      segs.push([wps[0].slice(), wps[1].slice()]);
      heights.push(Math.hypot(wps[1][0] - wps[0][0], wps[1][1] - wps[0][1]) * 0.25);
      return { segs, heights };
    }

    if (mode === 'hop' || mode === 'bounce') {
      for (let i = 0; i < nSegs; i++) {
        const a = wps[i];
        const b = wps[i + 1];
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const h = typeof arcHeight === 'function'
          ? Number(arcHeight(i, dist, a, b))
          : (arcHeight != null ? Number(arcHeight) : clamp(0.28 * dist, 28, 170));
        const segPts = [];
        for (let k = 0; k <= 24; k++) {
          const u = k / 24;
          segPts.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u) - 4 * h * u * (1 - u)]);
        }
        segs.push(segPts);
        heights.push(h);
      }
      return { segs, heights };
    }

    // "slide" (or fallback)
    for (let i = 0; i < nSegs; i++) {
      const a = wps[i];
      const b = wps[i + 1];
      segs.push([a.slice(), b.slice()]);
      heights.push(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25);
    }
    return { segs, heights };
  }

  // stepPath(waypoints, p, opts): multi-step trajectory evaluator ("roll" | "hop" | "bounce" | "slide").
  function stepPath(waypoints, p, opts) {
    const o = opts || {};
    const wps = Array.isArray(waypoints) ? waypoints.map((q) => toMotionPt(q)).filter(Boolean) : [];
    if (!wps.length) {
      return {
        x: 0, y: 0, stepIdx: 0, stepP: 0, completedCount: 0, totalSteps: 0,
        trailPts: [], activeSegPts: [], visitedPts: [], completedSegs: [],
        scaleX: 1, scaleY: 1, settled: false,
      };
    }
    if (wps.length === 1) {
      const pt = wps[0].slice();
      return {
        x: pt[0], y: pt[1], stepIdx: 0, stepP: 1, completedCount: 0, totalSteps: 0,
        trailPts: [pt], activeSegPts: [pt], visitedPts: [pt], completedSegs: [],
        scaleX: 1, scaleY: 1, settled: (Number(p) || 0) >= 1,
      };
    }

    const mode = String(o.mode || 'roll').toLowerCase();
    const curveFn = typeof o.curveFn === 'function' ? o.curveFn : null;
    const dwell = clamp(o.dwell != null ? Number(o.dwell) : 0.14, 0, 0.8);
    const ease = o.ease || 'io';
    const easeFn = resolveEase(ease, 'io');
    const speedScale = Math.max(0.05, Number(o.speedScale != null ? o.speedScale : 1));
    const squash = o.squash !== false;
    const totalSteps = wps.length - 1;
    const pEff = clamp((Number(p) || 0) * speedScale, 0, 1);

    const { segs, heights } = buildStepSegs(wps, mode, curveFn, o.arcHeight);

    if (pEff <= 0) {
      return {
        x: wps[0][0], y: wps[0][1],
        stepIdx: 0, stepP: 0, completedCount: 0, totalSteps,
        trailPts: [wps[0].slice()], activeSegPts: [wps[0].slice()], visitedPts: [wps[0].slice()],
        completedSegs: [], scaleX: 1, scaleY: 1, settled: false,
      };
    }
    if (pEff >= 1) {
      const last = wps[wps.length - 1];
      return {
        x: last[0], y: last[1],
        stepIdx: totalSteps - 1, stepP: 1, completedCount: totalSteps, totalSteps,
        trailPts: concatSegPts(segs), activeSegPts: segs[totalSteps - 1].slice(),
        visitedPts: wps.map((q) => q.slice()), completedSegs: segs.map((sg) => sg.slice()),
        scaleX: 1, scaleY: 1, settled: true,
      };
    }

    const scaled = pEff * totalSteps;
    const stepIdx = Math.min(totalSteps - 1, Math.floor(scaled));
    const slotP = scaled - stepIdx;
    const completedCount = stepIdx;
    const completedSegs = segs.slice(0, stepIdx).map((sg) => sg.slice());
    const visitedPts = wps.slice(0, stepIdx + 1).map((q) => q.slice());
    let stepP = 0;
    let activeSegPts = [wps[stepIdx].slice()];
    let x = wps[stepIdx][0];
    let y = wps[stepIdx][1];
    let scaleX = 1;
    let scaleY = 1;

    if (mode === 'bounce') {
      const landFrac = Math.max(0.20, dwell);
      const moveFrac = 1 - landFrac;
      if (slotP < moveFrac) {
        const uMove = clamp(easeFn(slotP / Math.max(1e-6, moveFrac)), 0, 1);
        stepP = uMove;
        activeSegPts = grow(segs[stepIdx], uMove);
        const endPt = activeSegPts[activeSegPts.length - 1] || wps[stepIdx];
        x = endPt[0];
        y = endPt[1];
        if (squash) {
          const stretch = Math.sin(Math.PI * uMove);
          scaleX = 1 - 0.08 * stretch;
          scaleY = 1 + 0.08 * stretch;
        }
      } else {
        const landP = clamp((slotP - moveFrac) / Math.max(1e-6, landFrac), 0, 1);
        const sVal = spring(landP, { damp: 5, freq: 1.5 });
        const dev = 1 - sVal;
        stepP = 1;
        activeSegPts = segs[stepIdx].slice();
        x = wps[stepIdx + 1][0];
        y = wps[stepIdx + 1][1] - Math.max(0, sVal - 1) * Math.min(90, heights[stepIdx] * 0.8);
        if (squash) {
          scaleX = 1 + 0.22 * dev;
          scaleY = 1 - 0.20 * dev;
        }
      }
    } else {
      const moveFrac = Math.max(0.15, 1 - dwell);
      const rawMove = clamp(slotP / moveFrac, 0, 1);
      stepP = clamp(easeFn(rawMove), 0, 1);
      activeSegPts = grow(segs[stepIdx], stepP);
      const endPt = activeSegPts[activeSegPts.length - 1] || wps[stepIdx];
      x = endPt[0];
      y = endPt[1];
    }

    const trailPts = concatSegPts(completedSegs.concat([activeSegPts]));
    return {
      x, y, stepIdx, stepP, completedCount, totalSteps,
      trailPts, activeSegPts, visitedPts, completedSegs,
      scaleX, scaleY, settled: false,
    };
  }

  // drawStepPath(S, waypoints, p, opts): one-call progressive stepPath renderer.
  function drawStepPath(S, waypoints, p, opts) {
    const o = opts || {};
    const st = stepPath(waypoints, p, o);
    if (!S || !st.visitedPts.length) return st;

    const c = o.c || 'c1';
    const trailC = o.trailC || c;
    const markerC = o.markerC || c;
    const a = o.a != null ? clamp(Number(o.a), 0, 1) : 1;
    if (a <= 0.002) return st;

    const w = o.w != null ? o.w : sw(S, 'mark', o.scale);
    const r = o.r != null ? Number(o.r) : 14;
    const dash = o.dash === true ? [12, 8] : (o.dash || false);
    const head = Boolean(o.head);
    const headLen = o.headLen != null ? Number(o.headLen) : 18;
    const w0 = st.visitedPts[0];
    const fallbackGrp = o.id ? `fx:${o.id}` : `fx:step:${Math.round(w0[0])},${Math.round(w0[1])}:${c}`;
    const fOpts = pickFocusOpts(o, fallbackGrp);
    const regExtra = {};
    if (fOpts.live !== undefined) regExtra.live = fOpts.live;
    if (fOpts.duotone !== undefined) regExtra.duotone = fOpts.duotone;
    if (fOpts.dimExempt !== undefined) regExtra.dimExempt = fOpts.dimExempt;
    if (fOpts._spotDimmed !== undefined) regExtra.spotDimmed = fOpts._spotDimmed;
    if (fOpts._focusGroup !== undefined) regExtra._focusGroup = fOpts._focusGroup;
    if (fOpts._focusRank !== undefined) regExtra._focusRank = fOpts._focusRank;

    withReg(S, () => {
      // Only completed & active trail segments up to p (zero full-trajectory dump at p = 0).
      for (let i = 0; i < st.completedSegs.length; i++) {
        const segPts = st.completedSegs[i];
        if (segPts.length < 2) continue;
        S.path(segPts, Object.assign({ c: trailC, w, dash, a: a * 0.9, wobble: 0, off: false, reg: true }, fOpts));
        if (head) chevron(S, segPts, Object.assign({ c: trailC, w, hl: headLen, a }, fOpts));
      }
      if (!st.settled && st.activeSegPts.length >= 2) {
        S.path(st.activeSegPts, Object.assign({ c: trailC, w, dash, a: a * 0.9, wobble: 0, off: false, reg: true }, fOpts));
        const segL = arcLen(st.activeSegPts);
        if (head && segL[segL.length - 1] >= Math.max(12, headLen * 0.7)) {
          chevron(S, st.activeSegPts, Object.assign({ c: trailC, w, hl: headLen, a }, fOpts));
        }
      }

      if (o.breadcrumbs !== false) {
        const crumbR = o.crumbR != null ? Number(o.crumbR) : Math.max(5, r * 0.58);
        for (let i = 0; i < st.visitedPts.length; i++) {
          const pt = st.visitedPts[i];
          if (Math.hypot(pt[0] - st.x, pt[1] - st.y) > 2) {
            S.dot(pt[0], pt[1], crumbR, Object.assign({ c: markerC, fc: markerC, fill: 'solid', w: 0, a: a * 0.55, off: false, reg: true }, fOpts));
          }
        }
      }

      if (typeof o.drawMarker === 'function') {
        o.drawMarker(S, st);
      } else {
        const rimW = Math.max(2.2, sw(S, 'guide', o.scale));
        if (Math.abs(st.scaleX - 1) > 0.015 || Math.abs(st.scaleY - 1) > 0.015) {
          S.poly(ellipsePts(st.x, st.y, r * st.scaleX, r * st.scaleY, 24), Object.assign({
            c: 'ink', fc: markerC, fill: 'solid', w: rimW, a, wobble: 0, off: false, reg: true,
          }, fOpts));
        } else {
          S.dot(st.x, st.y, r, Object.assign({ c: 'ink', fc: markerC, fill: 'solid', w: rimW, a, off: false, reg: true }, fOpts));
        }
        if (o.velocityTick !== false && !st.settled && st.activeSegPts.length >= 2) {
          const [ux, uy] = tanEnd(st.activeSegPts);
          S.line(st.x + ux * (r + 3), st.y + uy * (r + 3), st.x + ux * (r + 13), st.y + uy * (r + 13), Object.assign({
            c: markerC, w: sw(S, 'guide', o.scale), a: a * 0.85, wobble: 0, off: false, reg: true,
          }, fOpts));
        }
      }

      if (o.label != null && !isMuted(S, o)) {
        const txt = typeof o.label === 'function' ? o.label(st) : String(o.label);
        if (txt) {
          const lOff = Array.isArray(o.labelOffset) ? o.labelOffset : [0, -(r + 36)];
          const sz = Math.max(34, Number(o.labelSize != null ? o.labelSize : (o.size != null ? o.size : 42)));
          S.label(st.x + lOff[0], st.y + lOff[1], txt, Object.assign({
            size: sz, c: o.labelC || markerC, font: o.labelFont || 'tabular', anchor: 'middle', preserveCase: true, a,
          }, fOpts));
        }
      }

      if (typeof o.onStep === 'function') o.onStep(S, st);
    }, regExtra);
    return st;
  }

  // drawRollAlong(S, curveOrPts, p, opts): one-call progressive curve-roll renderer built on followCurve.
  function drawRollAlong(S, curveOrPts, p, opts) {
    const o = opts || {};
    const st = followCurve(curveOrPts, p, o);
    if (!S || !st.pts.length) return st;

    const c = o.c || 'c1';
    const trailC = o.trailC || c;
    const markerC = o.markerC || c;
    const a = o.a != null ? clamp(Number(o.a), 0, 1) : 1;
    if (a <= 0.002) return st;

    const w = o.w != null ? o.w : sw(S, 'mark', o.scale);
    const r = o.r != null ? Number(o.r) : 14;
    const dash = o.dash === true ? [12, 8] : (o.dash || false);
    const p0 = st.pts[0];
    const fallbackGrp = o.id ? `fx:${o.id}` : `fx:roll:${Math.round(p0[0])},${Math.round(p0[1])}:${c}`;
    const fOpts = pickFocusOpts(o, fallbackGrp);
    const regExtra = {};
    if (fOpts.live !== undefined) regExtra.live = fOpts.live;
    if (fOpts.duotone !== undefined) regExtra.duotone = fOpts.duotone;
    if (fOpts.dimExempt !== undefined) regExtra.dimExempt = fOpts.dimExempt;
    if (fOpts._spotDimmed !== undefined) regExtra.spotDimmed = fOpts._spotDimmed;
    if (fOpts._focusGroup !== undefined) regExtra._focusGroup = fOpts._focusGroup;
    if (fOpts._focusRank !== undefined) regExtra._focusRank = fOpts._focusRank;

    withReg(S, () => {
      if (o.guide && st.pts.length >= 2) {
        S.path(st.pts, { c: 'mute', w: sw(S, 'guide', o.scale), dash: [8, 8], a: a * 0.35, wobble: 0, off: false, reg: true, live: 0, duotone: false });
      }
      if (o.trail !== false && st.headPts.length >= 2) {
        S.path(st.headPts, Object.assign({ c: trailC, w, dash, a: a * 0.9, wobble: 0, off: false, reg: true }, fOpts));
        if (o.head) chevron(S, st.headPts, Object.assign({ c: trailC, w, hl: o.headLen || 18, a }, fOpts));
      }
      if (o.tangent || o.arrow) {
        const tLen = Number(o.tangentLen) || 56;
        const t0 = [st.x + st.dx * (r + 4), st.y + st.dy * (r + 4)];
        const t1 = [st.x + st.dx * (r + 4 + tLen), st.y + st.dy * (r + 4 + tLen)];
        const tw = sw(S, 'guide', o.scale);
        S.path([t0, t1], Object.assign({ c: o.tangentC || markerC, w: tw, a, wobble: 0, off: false, reg: true }, fOpts));
        chevron(S, [t0, t1], Object.assign({ c: o.tangentC || markerC, w: tw, hl: 16, a }, fOpts));
      }
      if (typeof o.drawMarker === 'function') {
        o.drawMarker(S, st);
      } else {
        S.dot(st.x, st.y, r, Object.assign({
          c: 'ink', fc: markerC, fill: 'solid', w: Math.max(2.2, sw(S, 'guide', o.scale)), a, off: false, reg: true,
        }, fOpts));
      }
      if (o.label != null && !isMuted(S, o)) {
        const txt = typeof o.label === 'function' ? o.label(st) : String(o.label);
        if (txt) {
          const lOff = Array.isArray(o.labelOffset) ? o.labelOffset : [0, -(r + 36)];
          const sz = Math.max(34, Number(o.labelSize != null ? o.labelSize : (o.size != null ? o.size : 42)));
          S.label(st.x + lOff[0], st.y + lOff[1], txt, Object.assign({
            size: sz, c: o.labelC || markerC, font: o.labelFont || 'tabular', anchor: 'middle', preserveCase: true, a,
          }, fOpts));
        }
      }
    }, regExtra);
    return st;
  }

  // morphPts(ptsA, ptsB, p, opts): arc-length resample & smoothly interpolate polylines/polygons.
  function morphPts(ptsA, ptsB, p, opts) {
    const o = opts || {};
    const A = Array.isArray(ptsA) ? ptsA.map((q) => toMotionPt(q)).filter(Boolean) : [];
    const B = Array.isArray(ptsB) ? ptsB.map((q) => toMotionPt(q)).filter(Boolean) : [];
    if (!A.length || !B.length) return [];
    const closed = Boolean(o.closed);
    const n = Math.max(2, Math.round(Number(o.count || o.samples) || Math.max(A.length, B.length, 32)));
    const rA = resampleOpenOrClosed(A, n, closed);
    const rB = resampleOpenOrClosed(B, n, closed);
    let shift = 0;
    if (closed && o.align !== false) {
      let cxA = 0, cyA = 0, cxB = 0, cyB = 0;
      for (let i = 0; i < n; i++) { cxA += rA[i][0]; cyA += rA[i][1]; cxB += rB[i][0]; cyB += rB[i][1]; }
      const angA = Math.atan2(rA[0][1] - cyA / n, rA[0][0] - cxA / n);
      let bestDiff = Infinity;
      for (let sIdx = 0; sIdx < n; sIdx++) {
        const angB = Math.atan2(rB[sIdx][1] - cyB / n, rB[sIdx][0] - cxB / n);
        let d = Math.abs(angB - angA);
        if (d > Math.PI) d = M_TAU - d;
        if (d < bestDiff) { bestDiff = d; shift = sIdx; }
      }
    }
    const ep = resolveEase(o.ease, 'io')(clamp(Number(p) || 0, 0, 1));
    const out = [];
    for (let i = 0; i < n; i++) {
      const aPt = rA[i];
      const bPt = rB[(i + shift) % n];
      out.push([lerp(aPt[0], bPt[0], ep), lerp(aPt[1], bPt[1], ep)]);
    }
    return out;
  }

  Ink.motion = Object.freeze({
    E, span, subSpan, tweenValue, followCurve, stepPath, drawStepPath, drawRollAlong, morphPts,
    qbez, clamp, lerp, part, dock, lens, slide, along, grow, pop, pulse, focus, timeline, travel,
    sweep, trace, warpStroke, clipIv, gridWarp, stroke, prefix, arcLen, cr, rng: mrng, spring,
  });

  // ---------- V4 anchor-bound FX on top of Ink.motion ----------
  function dotReg(S, x, y, r, st) {
    S.dot(x, y, r, Object.assign({ c: 'ink', fc: 'c1', fill: 'solid', w: sw(S, 'fine') }, st || {}, { off: false, reg: true }));
  }
  function ringReg(S, x, y, r, st) {
    S.circle(x, y, r, Object.assign({ c: 'c3', w: sw(S, 'guide') }, st || {}, { wobble: 0, off: false, reg: true }));
  }

  define('trace', {
    use: 'registered stroke revealed by arc length along pts (vector, leg, underline, curve); zero re-roll',
    needs: ['pts'],
    moving: true,
    focus: false,
    dur: 0.9,
    draw(S, A, p, o) {
      let pts = Array.isArray(A.pts) ? A.pts : (Array.isArray(o.pts) ? o.pts : null);
      if (!pts) {
        const p0 = anchorPoint(A.from || A.target), p1 = anchorPoint(A.to || o.to);
        if (p0 && p1) pts = o.via ? cr([p0].concat(o.via.map(anchorOf), [p1]), 12) : [p0, p1];
      }
      if (!pts || pts.length < 2) return null;
      const fOpts = pickFocusOpts(o);
      const res = trace(null, pts, p, Object.assign({ c: o.c || 'ink', w: o.w != null ? o.w : sw(S, 'mark', o.scale), a: o.a != null ? clamp(o.a, 0, 1) : 1 }, fOpts));
      if (res.pts.length >= 2) {
        withReg(S, () => {
          res.stroke.draw(S, p);
          if (o.head && p >= 0.97 && res.pts.length >= 2) {
            const e = res.end, q = res.pts[Math.max(0, res.pts.length - 4)];
            const ang = Math.atan2(e[1] - q[1], e[0] - q[0]), hl = o.headLen || 22, c = o.c || 'ink', w = o.w != null ? o.w : sw(S, 'mark', o.scale);
            [-0.45, 0.45].forEach((da) => S.line(e[0] - hl * Math.cos(ang + da), e[1] - hl * Math.sin(ang + da), e[0], e[1], Object.assign({ c, w, wobble: 0, off: false, reg: true }, fOpts)));
          }
        }, fOpts);
      }
      return { pts: res.pts, len: res.len, end: res.end };
    },
  });

  // travel (V5): the route starts and ends off the anchors' edges (edgePointToward + padFrom / padTo), so the bead
  // and trail never sit on the source / target text. A wax trail grows behind a riso bead (dashed when
  // o.trail === 'dash'); o.carry / o.label rides above the bead on a knockout pill.
  // opts: { c, r (bead 12), padFrom (14), padTo (14), via, lift, settle, trail (true | 'dash' | false), carry,
  // label, size, drawFn }.
  define('travel', {
    use: 'part rides a smooth edge-trimmed route between anchors on a wax trail, fades in and settles',
    needs: ['from', 'to'],
    moving: true,
    focus: true,
    dur: 1.2,
    draw(S, A, p, o) {
      const fromAnc = A.from || A.target, toAnc = A.to || o.to;
      const c0 = anchorPoint(fromAnc), c1 = anchorPoint(toAnc);
      if (!c0 || !c1) return null;
      const via = A.via || o.via;
      const r = o.r != null ? o.r : 12;
      const firstHop = via && via.length ? anchorOf(via[0]) : c1;
      const lastHop = via && via.length ? anchorOf(via[via.length - 1]) : c0;
      const nudge = (pt, toward, d) => {
        const dx = toward[0] - pt[0], dy = toward[1] - pt[1], L = Math.hypot(dx, dy) || 1;
        return [pt[0] + dx / L * d, pt[1] + dy / L * d];
      };
      const s0 = nudge(edgePointToward(fromAnc, firstHop), firstHop, (o.padFrom != null ? o.padFrom : 14) + r);
      const s1 = nudge(edgePointToward(toAnc, lastHop), lastHop, (o.padTo != null ? o.padTo : 14) + r);
      const pose = travel(p, { from: s0, to: s1, via, lift: o.lift, settle: o.settle });
      const c = o.c || 'c3';
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const carryStr = resolveCarry(o.carry != null ? o.carry : o.label, A.readouts || o.readouts);
      const fOpts = pickFocusOpts(o);
      withReg(S, () => {
        if (o.trail !== false && pose.path && p > 0.02) {
          const tr = grow(pose.path, p <= 0.84 ? E.io(p / 0.84) : 1);
          if (tr.length >= 2) {
            if (o.trail === 'dash') S.path(tr, Object.assign({ c, w: sw(S, 'guide', o.scale), a: 0.6 * pose.o * baseA, dash: [6, 10], wobble: 0, off: false, reg: true }, fOpts));
            else waxPath(S, tr, Object.assign({ c, w: sw(S, 3.4, o.scale), a: 0.8 * pose.o * baseA }, fOpts));
          }
        }
        if (typeof o.drawFn === 'function') o.drawFn(pose, S);
        else if (pose.o > 0.002) pipReg(S, pose.x, pose.y, r * pose.s, Object.assign({ c: o.beadC || c, a: pose.o * baseA, seed: 521 }, fOpts));
        if (carryStr != null && pose.o > 0.3 && !isMuted(S, o)) {
          pillLabel(S, carryStr, [pose.x, pose.y - r * pose.s - 40], Object.assign({ size: Math.max(34, Number(o.size) || 36), c, a: pose.o * baseA }, fOpts));
        }
      }, fOpts);
      return { x: pose.x, y: pose.y, s: pose.s, o: pose.o, start: s0, end: s1 };
    },
  });

  // dock (V5): an organic ligand (riso cell from Ink.riso.blobPts; registered poly fallback) flies on a lifted
  // arc into the target, with a dashed approach guide while in flight and a broken ripple lock-in once docked.
  // opts: { c, size (40), lift, settle, s0, s1, r0, r1, grow, turn, guide (true), ripple (true), seed, drawFn }.
  define('dock', {
    use: 'organic part flies on a lifted arc into a target cleft, overshoots, springs back and locks in with a ripple',
    needs: ['from', 'to'],
    moving: true,
    focus: true,
    dur: 1.4,
    draw(S, A, p, o) {
      const from = A.from || A.target, to = A.to || o.to;
      const a0 = anchorPoint(from), b0 = anchorPoint(to);
      if (!a0 || !b0) return null;
      const pose = dock(p, Object.assign({}, o, { from, to, via: A.via || o.via }));
      const c = o.c || 'c1';
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const fOpts = pickFocusOpts(o);
      withReg(S, () => {
        if (o.guide !== false && !pose.docked && p > 0.01) {
          // the rest of the real flight path (same curve dock() flies), so the guide never disagrees with the body
          const via = A.via || o.via;
          const lift = o.lift == null ? 60 : o.lift;
          const q = E.io(clamp(p / 0.8, 0, 1));
          let ahead;
          if (via) {
            ahead = tailOf(cr([a0].concat(via.map(anchorOf), [b0]), 16), q);
          } else {
            const cp = [(a0[0] + b0[0]) / 2, Math.min(a0[1], b0[1]) - lift];
            ahead = [];
            for (let i = 0; i <= 24; i++) ahead.push(qbez(a0, cp, b0, q + (1 - q) * i / 24));
          }
          if (ahead.length >= 2) S.path(ahead, { c: 'mute', w: sw(S, 'guide', o.scale), dash: [8, 10], a: 0.55 * baseA, wobble: 0, off: false, reg: true, live: 0, duotone: false });
        }
        if (typeof o.drawFn === 'function') { o.drawFn(pose, S); return; }
        const rad = (o.size || 40) * 0.5 * pose.s;
        const cr0 = Math.cos(pose.r), sr0 = Math.sin(pose.r);
        let body;
        if (Ink.riso && typeof Ink.riso.blobPts === 'function') {
          body = Ink.riso.blobPts(0, 0, rad, o.seed || 733, 40);
        } else {
          body = [];
          for (let i = 0; i < 40; i++) {
            const t = i / 40 * FX_TAU, q = rad * (0.9 + 0.1 * Math.sin(3 * t + 0.6));
            body.push([q * Math.cos(t) * 1.12, q * Math.sin(t) * 0.88]);
          }
        }
        const T = ([x, y]) => [pose.x + x * cr0 - y * sr0, pose.y + x * sr0 + y * cr0];
        cellReg(S, body.map(T), Object.assign({ c, a: baseA, seed: o.seed || 733 }, fOpts));
        if (pose.docked && o.ripple !== false) {
          const k = seg(p, 0.8, 1);
          rippleRings(S, { cx: pose.x, cy: pose.y, r: rad }, Math.sin(Math.PI * k), Object.assign({ c: o.rippleC || 'c3', a: baseA * (1 - 0.5 * k), scale: 0.8 }, fOpts));
        }
      }, fOpts);
      return pose;
    },
  });

  // lens (V5): a double-rim loupe travels from the asset; tangent zoom rays join the loupe to the arrival box,
  // which gets a crisp rounded highlight as the content grows out of the ring. Without drawFn the box shows a
  // registered fallback detail (a magnified pip). opts: { c, via, rays (true), frame (true), drawFn }.
  define('lens', {
    use: 'double-rim loupe travels from an asset; tangent zoom rays open it into a highlighted detail box',
    needs: ['ring', 'box'],
    moving: true,
    focus: true,
    dur: 1.2,
    draw(S, A, p, o) {
      const ring = A.ring || A.from || A.target, box = A.box || A.to;
      if (!anchorPoint(ring) || !anchorBox(box)) return null;
      const L = lens(p, { ring, box, via: A.via || o.via });
      const B = anchorBox(box);
      const c = o.c || 'c3';
      const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
      const src = anchorPoint(ring);
      const srcR = (ring && ring.r) || 40;
      const arrive = easeOut(seg(p, 0.55, 1));
      withReg(S, () => {
        // tangent zoom rays: from the source ring's tangents to the arrival box's near corners
        if (o.rays !== false && arrive > 0.01) {
          const bc = [B.x + B.w / 2, B.y + B.h / 2];
          const ang = Math.atan2(bc[1] - src[1], bc[0] - src[0]);
          const corners = [[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]];
          [1, -1].forEach((sg) => {
            const t = [src[0] + srcR * Math.cos(ang + sg * Math.PI / 2), src[1] + srcR * Math.sin(ang + sg * Math.PI / 2)];
            const nrm = [Math.cos(ang + sg * Math.PI / 2), Math.sin(ang + sg * Math.PI / 2)];
            let best = corners[0], bv = -Infinity;
            corners.forEach((q) => { const v = (q[0] - bc[0]) * nrm[0] + (q[1] - bc[1]) * nrm[1] - 0.2 * Math.hypot(q[0] - t[0], q[1] - t[1]); if (v > bv) { bv = v; best = q; } });
            const ray = headOf([t, best], arrive);
            if (ray.length >= 2) S.path(ray, { c, w: sw(S, 'guide', o.scale), dash: [6, 8], a: 0.6 * baseA, wobble: 0, off: false, reg: true });
          });
        }
        if (L.o > 0.002) {
          S.circle(L.c[0], L.c[1], L.r, { c, fill: null, w: sw(S, 'mark', o.scale), a: L.o * baseA, overshoot: 0, wobble: 0, off: false, reg: true });
          S.circle(L.c[0], L.c[1], L.r + 9, { c, fill: null, w: sw(S, 'fine', o.scale), a: 0.6 * L.o * baseA, overshoot: 0, wobble: 0, off: false, reg: true });
        }
        if (o.frame !== false && arrive > 0.01) {
          S.poly(roundRectPts(B.x - 8, B.y - 8, B.w + 16, B.h + 16, 14, 4), { c, fill: null, w: sw(S, 'mark', o.scale), a: arrive * baseA, wobble: 0, off: false, reg: true });
        }
        if (L.content.o > 0.002) {
          if (typeof o.drawFn === 'function') o.drawFn(L.content, S);
          else pipReg(S, L.content.x, L.content.y, Math.max(6, Math.min(B.w, B.h) * 0.22 * L.content.s), { c: o.detailC || 'c1', a: L.content.o * baseA, seed: 541 });
        }
      });
      return L;
    },
  });

  define('pop', {
    use: 'small state marker lands: scale up with soft overshoot and quick fade in (bound dot, ion, count)',
    needs: ['at'],
    moving: true,
    focus: false,
    dur: 0.5,
    draw(S, A, p, o) {
      const at = anchorPoint(A.at || A.target || A.to || A);
      if (!at) return null;
      const pose = pop(p, o);
      const fOpts = pickFocusOpts(o);
      withReg(S, () => {
        if (typeof o.drawFn === 'function') o.drawFn(Object.assign({ x: at[0], y: at[1] }, pose), S);
        else if (pose.o > 0.002) dotReg(S, at[0], at[1], (o.r || 9) * pose.s, Object.assign({ fc: o.c || 'c1', a: pose.o }, fOpts));
      }, fOpts);
      return { x: at[0], y: at[1], s: pose.s, o: pose.o };
    },
  });

  // pulse (V5): broken ripple rings breathe round the anchor: a box gets its own rounded outline, a point gets
  // circular rings. Ring 0 hugs the item; rings 1-2 spread with the breath and fade outward. Driven by
  // Ink.motion.pulse(p, { amp, n }). opts: { c, a, amp, n, r (point radius), pad, drawFn }.
  define('pulse', {
    use: 'broken ripple rings breathe n times round an anchor (its own outline) before it moves: "this one"',
    needs: ['at'],
    moving: true,
    focus: true,
    dur: 0.8,
    draw(S, A, p, o) {
      const src = A.at || A.target || A.to || A;
      const at = anchorPoint(src);
      if (!at) return null;
      const b = anchorBox(src);
      const isBox = Boolean(b && b.w > 24 && b.h > 24 && !(src && src.cx != null && src.w == null));
      const r0 = o.r || (b && !isBox ? Math.max(12, 0.5 * Math.max(b.w, b.h)) : 24);
      const amp = o.amp == null ? 0.16 : o.amp;
      const pose = pulse(p, { amp, n: o.n });
      const k = amp > 0 ? clamp((pose.s - 1) / amp, 0, 1) : 0;
      const shape = isBox ? { x: b.x, y: b.y, w: b.w, h: b.h } : { cx: at[0], cy: at[1], r: r0 };
      let reach = 0;
      withReg(S, () => {
        if (typeof o.drawFn === 'function') o.drawFn(Object.assign({ x: at[0], y: at[1] }, pose), S);
        else reach = rippleRings(S, shape, k, { c: o.c || 'c3', a: o.a != null ? clamp(o.a, 0, 1) : 1 });
      });
      return { x: at[0], y: at[1], s: pose.s, r: r0 * pose.s, reach };
    },
  });

  // gridWarp (V5): zoomed plot grid (U = 0.27 x short side, about four cells across) carried by a 2x2 matrix
  // lerped from identity, over an identity ghost grid; lines cut to the window and round keep-out boxes.
  // opts: { mat, U, O, u ([-3, 3]), v ([-2, 2]), ext, ghost (true), keep, reveal, unitCell (false | token),
  // vectors (false), seed, grid, axis, step, drawFn(map, S, Mx) }.
  define('gridWarp', {
    use: 'zoomed plot grid over an identity ghost, carried by a 2x2 matrix lerped from identity; cut to the window',
    needs: ['box'],
    moving: true,
    focus: false,
    dur: 1.6,
    draw(S, A, p, o) {
      const box = anchorBox(A.box || A.target || A);
      if (!box) return null;
      const target = Array.isArray(o.mat) ? o.mat : [[1, 0.6], [0, 1]];
      const U = o.U != null ? o.U : Math.min(box.w, box.h) * 0.27;
      const O = o.O || [box.x + box.w * 0.36, box.y + box.h * 0.64];
      const u = o.u || [-3, 3];
      const v = o.v || [-2, 2];
      const ext = o.ext || [Math.min(u[0], v[0]) - 2, Math.max(u[1], v[1]) + 2];
      const base = { box, O, U, u, v, ext, step: o.step };
      const G = gridWarp(Object.assign({}, base, { seed: o.seed, grid: o.grid, axis: o.axis }));
      const s = E.io(clamp(p, 0, 1));
      const Mx = G.mat(s, target);
      if (o.ghost !== false) {
        const G0 = gridWarp(Object.assign({}, base, {
          seed: (o.seed || 9700) + 100, grid: { c: 'mute', w: 1.6, a: 0.28 }, axis: { c: 'mute', w: 2, a: 0.4 },
        }));
        G0.draw(S, G0.mat(0, target), { keep: o.keep });
      }
      const n = G.draw(S, Mx, { keep: o.keep, p: o.reveal });
      const mp = G.map(Mx);
      withReg(S, () => {
        if (o.unitCell) {
          const cc = typeof o.unitCell === 'string' ? o.unitCell : 'c1';
          const cell = [[0, 0], [1, 0], [1, 1], [0, 1]].map(mp);
          if (isRiso(S) && hasFn(S, 'crayon')) S.crayon(cell, { c: cc, seed: 712 });
          else S.poly(cell, { sharp: true, c: cc, fc: cc, fill: 'solid', fillAlpha: 0.2, w: 0, wobble: 0, off: false, reg: true });
        }
        if (typeof o.drawFn === 'function') o.drawFn(mp, S, Mx);
        if (o.vectors) {
          const [ix, iy] = mp([1, 0]), [jx, jy] = mp([0, 1]);
          basisVector(S, O[0], O[1], ix, iy, { c: o.c1 || 'c1', w: 'hero', scale: o.scale });
          basisVector(S, O[0], O[1], jx, jy, { c: o.c2 || 'c4', w: 'hero', scale: o.scale });
        }
      });
      return { mat: Mx, lines: n, O: G.O, U: G.U, map: mp };
    },
  });

  // ---------- V7 First-Class Motion FX (forwarding to Ink.motion) ----------
  function resolveFxWaypoints(A, o) {
    const anchorsMap = A && A.anchors ? A.anchors : o.anchors;
    const raw = Array.isArray(A)
      ? A
      : (A.waypoints || o.waypoints || A.pts || o.pts || (A.target && (A.target.waypoints || A.target.pts)) || null);
    if (Array.isArray(raw)) {
      return raw.map((item) => toMotionPt(item, anchorsMap)).filter(Boolean);
    }
    const p0 = toMotionPt(A.from || A.target, anchorsMap);
    const p1 = toMotionPt(A.to || o.to, anchorsMap);
    return p0 && p1 ? [p0, p1] : [];
  }

  function resolveFxShapePts(spec) {
    if (!spec) return [];
    if (Array.isArray(spec)) return spec.map((q) => toMotionPt(q)).filter(Boolean);
    const b = anchorBox(spec);
    if (b) return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
    return [];
  }

  define('stepPath', {
    use: 'progressive multi-step path along waypoints (roll, hop, bounce, slide) via Ink.motion.drawStepPath',
    needs: ['waypoints'],
    moving: true,
    focus: false,
    dur: 1.2,
    draw(S, A, p, o) {
      const wps = resolveFxWaypoints(A, o);
      if (!wps.length) return null;
      return drawStepPath(S, wps, p, o);
    },
  });

  define('bouncePath', {
    use: 'parabolic hop/bounce path with spring landing squash across waypoints via Ink.motion.drawStepPath',
    needs: ['waypoints'],
    moving: true,
    focus: false,
    dur: 1.2,
    draw(S, A, p, o) {
      const wps = resolveFxWaypoints(A, o);
      if (!wps.length) return null;
      const mode = o.mode === 'hop' ? 'hop' : 'bounce';
      return drawStepPath(S, wps, p, Object.assign({}, o, { mode }));
    },
  });

  define('rollAlong', {
    use: 'progressive curve reveal and moving bead with tangent marker via Ink.motion.drawRollAlong',
    needs: ['pts'],
    moving: true,
    focus: false,
    dur: 1.1,
    draw(S, A, p, o) {
      let curve = null;
      if (typeof A === 'function' || Array.isArray(A)) curve = A;
      else curve = A.curve || o.curve || A.curveFn || o.curveFn || A.pts || o.pts || (A.target && (A.target.curve || A.target.pts)) || null;
      if (!curve) {
        const wps = resolveFxWaypoints(A, o);
        if (wps.length >= 2) curve = wps;
      } else if (Array.isArray(curve)) {
        const anchorsMap = A && A.anchors ? A.anchors : o.anchors;
        curve = curve.map((item) => toMotionPt(item, anchorsMap)).filter(Boolean);
      }
      if (!curve || (Array.isArray(curve) && !curve.length)) return null;
      return drawRollAlong(S, curve, p, o);
    },
  });

  define('morphShape', {
    use: 'arc-length resampled smooth morph between two polygons or polylines via Ink.motion.morphPts',
    needs: ['ptsA', 'ptsB'],
    moving: true,
    focus: false,
    dur: 1.0,
    draw(S, A, p, o) {
      const ptsA = resolveFxShapePts(A.ptsA || o.ptsA || A.from || A.target);
      const ptsB = resolveFxShapePts(A.ptsB || o.ptsB || A.to || o.to);
      if (!ptsA.length || !ptsB.length) return null;
      const closed = o.closed !== false;
      const pts = morphPts(ptsA, ptsB, p, Object.assign({}, o, { closed }));
      if (!pts.length) return null;
      const c = o.c || 'c1';
      const a = o.a != null ? clamp(Number(o.a), 0, 1) : 1;
      const w = o.w != null ? o.w : sw(S, 'mark', o.scale);
      const fOpts = pickFocusOpts(o);
      if (a > 0.002 && pts.length >= 2) {
        withReg(S, () => {
          if (closed) {
            if (o.fill === 'crayon') {
              if (isRiso(S) && hasFn(S, 'crayon')) {
                S.crayon(pts, Object.assign({ c: o.fc || c, a, seed: o.seed || 701, wash: Boolean(o.wash) }, fOpts));
                S.poly(pts, Object.assign({ c, fill: null, w, a, sharp: Boolean(o.sharp), wobble: 0, off: false, reg: true }, fOpts));
              } else {
                S.poly(pts, Object.assign({ c, fc: o.fc || c, fill: 'crayon', wash: Boolean(o.wash), w, a, sharp: Boolean(o.sharp), wobble: 0, off: false, reg: true }, fOpts));
              }
            } else {
              S.poly(pts, Object.assign({
                c, fc: o.fc || c, fill: o.fill || null, fillAlpha: o.fillAlpha,
                w, a, sharp: Boolean(o.sharp), wobble: 0, off: false, reg: true,
              }, fOpts));
            }
          } else {
            S.path(pts, Object.assign({ c, w, a, dash: o.dash || false, wobble: 0, off: false, reg: true }, fOpts));
          }
        }, fOpts);
      }
      return { pts, closed, p: resolveEase(o.ease, 'io')(clamp(Number(p) || 0, 0, 1)) };
    },
  });

  Ink.fx = fxApi;
})(typeof window !== 'undefined' ? window : globalThis);
