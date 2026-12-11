/* Fable kernel — a from-scratch hand-drawn figure engine.
 *
 * One fixed stage (1920 x 1080), pure SVG, seeded (no Math.random), theme-driven.
 * A theme decides HOW things are drawn (pens, fills, paper, type). A page decides WHAT is drawn.
 * Nothing here knows about any topic.
 *
 *   Fable.theme({...})            register a look
 *   Fable.page({id, draw(S)})     register a page
 *   Fable.run(pageId, themeId)    draw it, lint it, mount it
 *
 * Drawing surface S (see API.md):
 *   S.stroke / S.line / S.shape / S.rect / S.circle / S.ellipse / S.arrow / S.fill
 *   S.text / S.textBlock / S.wrap / S.math / S.measure
 *   S.push / S.pop (groups: dimming, transforms, clip), S.lint()
 *   S.solids: filled outlines a text must keep off (pushed by the look's figures; read by the film lint)
 */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', XH = 'http://www.w3.org/1999/xhtml';
  var F = (window.Fable = { W: 1920, H: 1080, themes: {}, pages: {} });

  /* ------------------------------------------------------------------ 1. numbers */
  F.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  F.hash = function (s) {
    var h = 2166136261; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  F.noise = function (seed) {
    var r = F.rng(seed), tab = [];
    for (var i = 0; i < 256; i++) tab.push(r() * 2 - 1);
    return function (x) {
      var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return tab[i & 255] * (1 - u) + tab[(i + 1) & 255] * u;
    };
  };
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function f1(x) { return Math.round(x * 10) / 10; }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  F.clamp = clamp;
  F.lerp = function (a, b, t) { return a + (b - a) * t; };

  /* ------------------------------------------------------------------ 2. geometry */
  var G = (F.geo = {});
  G.bbox = function (pts) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  G.len = function (pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += dist(pts[i], pts[i - 1]); return L; };
  /* equal-step points along a polyline; keeps both ends */
  G.resample = function (pts, step, closed, minN) {
    var src = closed ? pts.concat([pts[0]]) : pts, seg = [], total = 0, i;
    for (i = 1; i < src.length; i++) { var d = dist(src[i], src[i - 1]); seg.push(d); total += d; }
    if (total < 1e-6) return [src[0].slice(), src[0].slice()];
    var n = Math.max(2, minN || 0, Math.round(total / step)), out = [], si = 0, acc = 0;
    for (var k = 0; k <= n; k++) {
      var target = total * k / n;
      while (si < seg.length - 1 && acc + seg[si] < target) { acc += seg[si]; si++; }
      var t = seg[si] ? clamp((target - acc) / seg[si], 0, 1) : 0, a = src[si], b = src[si + 1];
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    if (closed) out.pop();
    return out;
  };
  /* part of a polyline between two arc lengths */
  G.slice = function (pts, s0, s1) {
    var out = [], acc = 0;
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], d = dist(a, b), e = acc + d;
      if (e >= s0 && acc <= s1 && d > 0) {
        var t0 = clamp((s0 - acc) / d, 0, 1), t1 = clamp((s1 - acc) / d, 0, 1);
        if (!out.length) out.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
        out.push([a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]);
      }
      acc = e;
    }
    return out;
  };
  /* Catmull-Rom spline through the points, as an SVG cubic path */
  G.smooth = function (pts, closed, cmd) {
    var n = pts.length; if (n < 2) return '';
    function P(i) { return closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]; }
    var d = (cmd || 'M') + f1(pts[0][0]) + ' ' + f1(pts[0][1]), m = closed ? n : n - 1;
    for (var i = 0; i < m; i++) {
      var p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      d += 'C' + f1(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        f1(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f1(p2[0]) + ' ' + f1(p2[1]);
    }
    return d + (closed ? 'Z' : '');
  };
  G.poly = function (pts, closed) {
    return 'M' + pts.map(function (p) { return f1(p[0]) + ' ' + f1(p[1]); }).join('L') + (closed ? 'Z' : '');
  };
  G.rect = function (x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    if (!r) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    var out = [];
    function corner(cx, cy, a0) { for (var k = 0; k <= 5; k++) { var a = a0 + Math.PI / 2 * k / 5; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } }
    corner(x + w - r, y + r, -Math.PI / 2); corner(x + w - r, y + h - r, 0);
    corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI);
    return out;
  };
  G.ellipse = function (cx, cy, rx, ry, n) {
    n = n || Math.max(18, Math.round((rx + ry) / 5)); var o = [];
    for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; o.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
    return o;
  };
  G.arc = function (cx, cy, r, a0, a1, n) {
    n = n || Math.max(8, Math.round(Math.abs(a1 - a0) * r / 10)); var o = [];
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return o;
  };
  G.fn = function (f, x0, x1, n) {
    n = n || 80; var o = [];
    for (var i = 0; i <= n; i++) { var x = x0 + (x1 - x0) * i / n; o.push([x, f(x)]); }
    return o;
  };
  G.normals = function (pts) {
    var n = pts.length, out = [];
    for (var i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      out.push([-dy / L, dx / L]);
    }
    return out;
  };
  G.box = function (x, y, w, h) { return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h }; };
  /* inset a box; pad may be a number or [top,right,bottom,left] */
  G.inset = function (b, pad) {
    var p = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
    return G.box(b.x + p[3], b.y + p[0], b.w - p[1] - p[3], b.h - p[0] - p[2]);
  };
  /* split a box into n cells along x or y with a gap; weights optional */
  G.split = function (b, n, dir, gap, weights) {
    gap = gap || 0; var out = [], tot = 0, i;
    weights = weights || []; for (i = 0; i < n; i++) tot += (weights[i] || 1);
    var span = (dir === 'y' ? b.h : b.w) - gap * (n - 1), at = dir === 'y' ? b.y : b.x;
    for (i = 0; i < n; i++) {
      var s = span * (weights[i] || 1) / tot;
      out.push(dir === 'y' ? G.box(b.x, at, b.w, s) : G.box(at, b.y, s, b.h));
      at += s + gap;
    }
    return out;
  };

  /* ------------------------------------------------------------------ 3. colour */
  var C = (F.color = {});
  C.parse = function (hex) {
    hex = String(hex).replace('#', '');
    if (hex.length === 3) hex = hex.replace(/(.)/g, '$1$1');
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  };
  C.hex = function (rgb) { return '#' + rgb.map(function (v) { return ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2); }).join(''); };
  C.mix = function (a, b, t) { var A = C.parse(a), B = C.parse(b); return C.hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); };
  C.lum = function (hex) {
    var v = C.parse(hex).map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  C.contrast = function (a, b) { var la = C.lum(a), lb = C.lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  /* what a multiply overprint of ink a on ink b looks like */
  C.multiply = function (a, b) { var A = C.parse(a), B = C.parse(b); return C.hex([A[0] * B[0] / 255, A[1] * B[1] / 255, A[2] * B[2] / 255]); };

  /* ------------------------------------------------------------------ 4. textures (SVG filter recipes) */
  /* alpha' = bias - gain * noise : grain holes.  disp : rough edge.  blur : soft chalk. */
  F.TEX = {
    pencil: { freq: 0.85, oct: 2, disp: 1.6, gain: 1.9, bias: 1.75 },
    graphite: { freq: 1.1, oct: 2, disp: 1.2, gain: 2.6, bias: 2.0 },
    crayon: { freq: 0.5, oct: 3, disp: 3, gain: 3.4, bias: 2.45 },
    pastel: { freq: 0.36, oct: 3, disp: 4.5, gain: 3.0, bias: 2.3, stretch: [1, 2.4] },
    chalk: { freq: 0.7, oct: 3, disp: 2.4, gain: 3.2, bias: 2.3, blur: 0.35 },
    ink: { freq: 0.05, oct: 2, disp: 1.8 },
    rough: { freq: 0.8, oct: 1, disp: 1.5 },
    riso: { freq: 1.3, oct: 2, gain: 2.6, bias: 2.25 },
    wash: { freq: 0.016, oct: 3, disp: 12, gain: 1.3, bias: 1.5 }
  };
  function texPrims(t) {
    var bf = t.stretch ? (t.freq * t.stretch[0]) + ' ' + (t.freq * t.stretch[1]) : t.freq;
    var s = '<feTurbulence type="fractalNoise" baseFrequency="' + bf + '" numOctaves="' + (t.oct || 2) + '" seed="' + (t.seed || 7) + '" result="n"/>';
    var src = 'SourceGraphic';
    if (t.blur) { s += '<feGaussianBlur in="SourceGraphic" stdDeviation="' + t.blur + '" result="b"/>'; src = 'b'; }
    if (t.disp) { s += '<feDisplacementMap in="' + src + '" in2="n" scale="' + t.disp + '" xChannelSelector="R" yChannelSelector="G" result="d"/>'; src = 'd'; }
    if (t.gain) {
      s += '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 ' + (-t.gain) + ' 0 ' + t.bias + '" result="m"/>' +
        '<feComposite in="' + src + '" in2="m" operator="in"/>';
    }
    return s;
  }

  /* ------------------------------------------------------------------ 5. themes */
  var PEN0 = { w: 4, amp: 1.2, freq: 1.1, passes: 1, alpha: 1, step: 12, over: 10 };
  F.theme = function (def) {
    def.tex = Object.assign({}, F.TEX, def.tex || {});
    def.pens = def.pens || {};
    if (!def.pens.outline) def.pens.outline = { w: 5 };
    ['data', 'guide', 'hair', 'hand', 'accent'].forEach(function (k) { if (!def.pens[k]) def.pens[k] = Object.assign({}, def.pens.outline); });
    def.fills = Object.assign({
      part: function (c) { return { kind: 'flat', color: c || 'a1' }; },
      body: function (c) { return { kind: 'flat', color: c || 'a1' }; },
      tint: function (c) { return { kind: 'tint', color: c || 'a1', tone: 0.3 }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 12, lw: 2 }; }
    }, def.fills || {});
    def.safe = def.safe == null ? 56 : def.safe;
    def.floor = def.floor || 28;
    F.themes[def.id] = def;
    return def;
  };
  F.page = function (def) { F.pages[def.id] = def; return def; };

  /* ------------------------------------------------------------------ 6. the stage */
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var cv = null, capCache = {};
  function ctx2d() { return cv || (cv = document.createElement('canvas').getContext('2d')); }
  /* F.fontsReady(): forget cap heights measured before the faces loaded (film.html calls it once fonts are in) */
  F.fontsReady = function () { capCache = {}; };
  /* F.fontMissing(theme) -> the families the theme names that the page has not loaded ([] = all in) */
  F.fontMissing = function (T) {
    var miss = [];
    Object.keys((T && T.fonts) || {}).forEach(function (k) {
      var f = T.fonts[k];
      if (!f || !f.family || miss.indexOf(f.family) >= 0) return;
      if (!document.fonts.check((f.style || 'normal') + ' ' + (f.weight || 400) + ' 44px ' + f.family)) miss.push(f.family);
    });
    return miss;
  };
  /* F.spill(t, p): how far a word's box t passes the edge of the plate p under it, in px (0 = it fits, or p is not
     its plate). Both boxes { x, y, w, h } in the same space. A plate is the word's when it covers the word's height
     (15 % grace each way) and more than half of the narrower of the two widths (or the same with the axes swapped),
     and is word-scale (p.h <= 4 t.h or p.w <= 3 t.w): a panel or a tall bar under a word is not its plate, nor is a
     thin bar (sideways: p.w < t.h; up and down: p.h < t.h / 2, a term's rule). Grace: max(2, 0.04 t.h). */
  F.spill = function (t, p) {
    if (!t || !p || !(t.w > 0 && t.h > 0 && p.w > 0 && p.h > 0)) return 0;
    if (!(p.h <= 4 * t.h || p.w <= 3 * t.w)) return 0;
    var tr = t.x + t.w, tb = t.y + t.h, pr = p.x + p.w, pb = p.y + p.h, tol = Math.max(2, 0.04 * t.h), out = 0, ov, d;
    if (p.w >= t.h && p.y <= t.y + 0.15 * t.h && pb >= tb - 0.15 * t.h) {
      ov = Math.min(tr, pr) - Math.max(t.x, p.x);
      d = Math.max(p.x - t.x, tr - pr);
      if (ov > 0.5 * Math.min(t.w, p.w) && d > tol) out = Math.max(out, d);
    }
    if (p.h >= 0.5 * t.h && p.x <= t.x + 0.15 * t.w && pr >= tr - 0.15 * t.w) {
      ov = Math.min(tb, pb) - Math.max(t.y, p.y);
      d = Math.max(p.y - t.y, tb - pb);
      if (ov > 0.5 * Math.min(t.h, p.h) && d > tol) out = Math.max(out, d);
    }
    return Math.round(out * 10) / 10;
  };
  /* F.spillAll(t, plates): the worst F.spill of a word over every plate, or 0 when one plate holds the whole word
     (2 px grace): a label inside a long track is fine though a shorter fill sits under part of it */
  F.spillAll = function (t, plates) {
    var worst = 0, k, p;
    for (k = 0; k < plates.length; k++) {
      p = plates[k];
      if (p && t.x >= p.x - 2 && t.y >= p.y - 2 && t.x + t.w <= p.x + p.w + 2 && t.y + t.h <= p.y + p.h + 2) return 0;
    }
    for (k = 0; k < plates.length; k++) worst = Math.max(worst, F.spill(t, plates[k]));
    return worst;
  };

  F.stage = function (opts) {
    var T = opts.theme, S = { theme: T, seed: opts.seed || 1, W: F.W, H: F.H, texts: [], strokes: [], solids: [], fills: [], cuePaths: [], spots: {}, partName: null, geo: G, meta: opts.meta || {}, draft: !!opts.draft };
    var svg = el('svg', { xmlns: NS, viewBox: '0 0 ' + F.W + ' ' + F.H, width: F.W, height: F.H });
    var defs = el('defs', {}, svg);
    var parent = svg, run = null, runs = [], uid = 0, autoSeed = 0, stack = [];
    S.svg = svg; S.defs = defs;
    /* S.spot(name, box | [[x, y], ...] | { pts, w }, { as: 'text' | 'stroke' | 'region', size, math }): a named place
       the film cue can aim at; kit calls register theirs under the part they are drawn in (S.partName) */
    /* S.cueRegion(): the part being drawn is a figure to the film cue: no mark of its own, whatever its lines and words */
    S.cueRegion = function () { S.cuePaths.push({ region: true, pts: [], w: 0 }); };
    S.spot = function (name, v, o) {
      o = o || {};
      var sp = { v: v, as: o.as, size: o.size, math: !!o.math, part: S.partName };
      if (o.eqPart) { sp.eqPart = true; sp.tex = o.tex; }
      S.spots[String(name)] = sp;
      return v;
    };

    function col(c) { if (!c) return T.ink.ink; return c.charAt(0) === '#' || c.indexOf('rgb') === 0 || c === 'none' ? c : (T.ink[c] || c); }
    S.col = col;
    function penOf(p) {
      if (p && typeof p === 'object') return Object.assign({}, PEN0, p);
      return Object.assign({}, PEN0, T.pens[p || 'outline'] || T.pens.outline);
    }
    S.pen = penOf;
    /* auto seeds count calls inside the current seed scope ('' = page). An explicit o.seed ignores the scope. */
    var scope = '';
    function nextSeed(s) { return F.hash((s != null ? s : scope + 'a' + (autoSeed++)) + ':' + S.seed); }
    /* S.seedScope(name) -> restore(): auto seeds restart inside a named scope, so a block draws the same
       wobble whatever was drawn (or skipped) before it. Used by lesson parts. */
    S.seedScope = function (name) {
      var prev = [scope, autoSeed];
      scope = String(name) + '/'; autoSeed = 0;
      return function () { scope = prev[0]; autoSeed = prev[1]; };
    };

    /* runs: consecutive draws with the same texture / blend share one <g>, so one filter covers them.
       Painter's order is kept exactly. */
    function into(key) {
      var k = JSON.stringify(key);
      if (!run || run.k !== k || run.parent !== parent) {
        var out = el('g', {}, parent), g = out;
        if (key.blend && key.blend !== 'normal') out.style.mixBlendMode = key.blend;
        if (key.alpha != null && key.alpha < 1) out.setAttribute('opacity', key.alpha);
        /* inside S.push({ clip }) the cut sits on the run itself, never on a group around it: a group with a clip
           is isolated, and the two plates could no longer print over what lies under it */
        if (cut) { out.setAttribute('clip-path', 'url(#' + cut + ')'); if (key.clip || key.off) g = el('g', {}, out); }
        if (key.clip) g.setAttribute('clip-path', 'url(#' + key.clip + ')');
        if (key.off) g.setAttribute('transform', 'translate(' + key.off[0] + ' ' + key.off[1] + ')');
        run = { k: k, g: g, tex: key.tex, parent: parent, bb: null };
        runs.push(run);
      }
      return run;
    }
    /* S.track() -> stop(): union of the raw boxes of everything drawn until stop() (null if nothing).
       Used by films for the content box (offCentre / tooSmall lint) and clip wipes. Trackers nest. */
    var tracks = [];
    function note(bb) {
      for (var i = 0; i < tracks.length; i++) {
        var t = tracks[i], x1 = bb.x + bb.w, y1 = bb.y + bb.h;
        if (!t.bb) t.bb = [bb.x, bb.y, x1, y1];
        else { t.bb[0] = Math.min(t.bb[0], bb.x); t.bb[1] = Math.min(t.bb[1], bb.y); t.bb[2] = Math.max(t.bb[2], x1); t.bb[3] = Math.max(t.bb[3], y1); }
      }
    }
    S.track = function () {
      var t = { bb: null }; tracks.push(t);
      return function () {
        var k = tracks.indexOf(t); if (k >= 0) tracks.splice(k, 1);
        return t.bb ? G.box(t.bb[0], t.bb[1], t.bb[2] - t.bb[0], t.bb[3] - t.bb[1]) : null;
      };
    };
    /* S.quiet(fn, bb, seal): what fn draws is left out of the tracked boxes (it is cut to a shape); bb is noted instead.
       seal: true also seals nested S.quiet calls so only the outer bb is noted */
    var muted = 0, sealed = 0;
    S.quiet = function (fn, bb, seal) {
      muted++; if (seal) sealed++;
      try { return fn(); } finally { muted--; if (seal) sealed--; if (bb && tracks.length && !sealed) note(bb); }
    };
    function grow(r, bb, pad) {
      if (tracks.length && !muted) note(bb);
      var x0 = bb.x - pad, y0 = bb.y - pad, x1 = bb.x + bb.w + pad, y1 = bb.y + bb.h + pad;
      if (!r.bb) r.bb = [x0, y0, x1, y1];
      else { r.bb[0] = Math.min(r.bb[0], x0); r.bb[1] = Math.min(r.bb[1], y0); r.bb[2] = Math.max(r.bb[2], x1); r.bb[3] = Math.max(r.bb[3], y1); }
    }
    /* groups: S.push({alpha:0.3}) ... S.pop() dims context; also takes transform, blend */
    var cut = null, cuts = [];
    S.push = function (o) {
      o = o || {};
      var g = el('g', {}, parent);
      if (o.alpha != null) g.setAttribute('opacity', o.alpha);
      if (o.transform) g.setAttribute('transform', o.transform);
      if (o.blend) g.style.mixBlendMode = o.blend;
      if (o.id) g.setAttribute('id', o.id);
      if (o.cls) g.setAttribute('class', o.cls);
      cuts.push(cut);
      if (o.clip) {                                   /* o.clip = an SVG path: every shape and line drawn in the group is cut to it (and to the cut around it) */
        var cid = 'cl' + (uid++);
        el('path', { d: o.clip }, el('clipPath', { id: cid, clipPathUnits: 'userSpaceOnUse', 'clip-path': cut ? 'url(#' + cut + ')' : null }, defs));
        cut = cid;
      }
      stack.push(parent); parent = g; run = null;
      return g;
    };
    S.pop = function () { parent = stack.pop() || svg; cut = cuts.length ? cuts.pop() : null; run = null; };
    /* raw escape hatch: put any SVG markup into the current group */
    S.raw = function (markup, o) {
      o = o || {};
      var r = into({ tex: o.tex || null, blend: o.blend || null, alpha: o.alpha, raw: uid++ });
      r.g.insertAdjacentHTML('beforeend', markup);
      if (o.bb) grow(r, o.bb, 12);
      return r.g;
    };

    /* ---------------- strokes ---------------- */
    function wob(P, amp, freq, seed, anchor) {
      if (!amp) return P;
      var n1 = F.noise(seed), n2 = F.noise(seed ^ 0x9e3779), N = G.normals(P), total = G.len(P) || 1, s = 0;
      return P.map(function (p, i) {
        if (i) s += dist(P[i], P[i - 1]);
        var u = s / total, k = amp * (n1(s / 100 * freq) + 0.4 * n2(s / 100 * freq * 2.7 + 9));
        if (anchor) k *= Math.min(1, Math.min(u, 1 - u) * 8);
        return [p[0] + N[i][0] * k, p[1] + N[i][1] * k];
      });
    }
    function ribbon(P, w, pen, seed) {
      var N = G.normals(P), nz = F.noise(seed ^ 0x51ed27), L = [], R = [], total = G.len(P) || 1, s = 0;
      var tl = Math.min(0.5, (pen.taperLen || 30) / total);
      for (var i = 0; i < P.length; i++) {
        if (i) s += dist(P[i], P[i - 1]);
        var u = s / total, env = clamp(Math.min(u / tl, (1 - u) / tl), 0, 1);
        env = 1 - (pen.taper || 0) * (1 - Math.pow(env, 0.7));
        var pr = 1 - (pen.pressure || 0) * (0.5 + 0.5 * nz(s / 60));
        var hw = Math.max(0.35, w / 2 * env * pr);
        L.push([P[i][0] + N[i][0] * hw, P[i][1] + N[i][1] * hw]);
        R.push([P[i][0] - N[i][0] * hw, P[i][1] - N[i][1] * hw]);
      }
      R.reverse();
      return G.smooth(L) + G.smooth(R, false, 'L') + 'Z';
    }
    function dashSplit(P, dash) {
      var total = G.len(P), out = [], s = 0, on = true, i = 0;
      while (s < total) {
        var d = dash[i % dash.length];
        if (on) { var sg = G.slice(P, s, Math.min(total, s + d)); if (sg.length > 1) out.push(sg); }
        s += d; on = !on; i++;
      }
      return out;
    }
    /* S.stroke(points, {pen, color, w, close, dash:[on,off], wobble, seed, tex, blend, alpha, lint:false}) */
    S.stroke = function (pts, o) {
      o = o || {};
      var pen = penOf(o.pen), w = o.w != null ? o.w : pen.w, color = col(o.color || pen.color || 'ink');
      var seed = nextSeed(o.seed), amp = o.wobble != null ? o.wobble : pen.amp;
      var step = o.dash ? Math.min(pen.step, 4) : pen.step;
      var P = G.resample(pts, step, o.close, o.minPts);
      if (o.close) P = P.concat(P.slice(0, Math.max(1, Math.round(pen.over / step)) + 1));
      P = wob(P, amp, pen.freq, seed, !o.close && o.anchor !== false);
      var segs = o.dash ? dashSplit(P, o.dash) : [P];
      var r = into({ tex: o.tex !== undefined ? o.tex : (pen.tex || null), blend: o.blend || pen.blend || null, alpha: o.alpha });
      var passes = o.passes || pen.passes || 1;
      for (var pass = 0; pass < passes; pass++) {
        for (var si = 0; si < segs.length; si++) {
          var Q = segs[si];
          if (pass > 0) Q = wob(Q, pen.jitter || 1.3, pen.freq * 1.4, seed + pass * 7919 + si, false);
          var nd = pen.ribbon
            ? el('path', { d: ribbon(Q, w, pen, seed + pass + si * 13), fill: color, 'fill-opacity': pen.alpha < 1 ? pen.alpha : null }, r.g)
            : el('path', { d: G.smooth(Q), fill: 'none', stroke: color, 'stroke-width': f1(w), 'stroke-linecap': pen.cap || 'round', 'stroke-linejoin': 'round', 'stroke-opacity': pen.alpha < 1 ? pen.alpha : null }, r.g);
          if (o.dash) nd._fbDash = true;
        }
      }
      grow(r, G.bbox(P), w + amp * 2 + 6);
      if (o.lint !== false && w >= 1.5) S.strokes.push({ pts: P, w: w, dash: !!o.dash });
      if (w >= 1.5 && o.cue !== false) S.cuePaths.push({ pts: P, w: w, closed: !!o.close });   /* the shape a film cue follows (any line, linted or not) */
      return P;
    };
    S.line = function (x1, y1, x2, y2, o) { return S.stroke([[x1, y1], [x2, y2]], o); };

    /* ---------------- fills ---------------- */
    function fillOf(spec, color) {
      if (typeof spec === 'string') {
        var f = T.fills[spec];
        if (!f) return { kind: 'flat', color: spec };
        spec = typeof f === 'function' ? f(color, S) : f;
      }
      if (!spec) return null;
      if (Array.isArray(spec)) return spec.map(function (s) { return fillOf(s, color); });
      if (color && !spec.color) spec = Object.assign({}, spec, { color: color });
      return spec;
    }
    function hatchLines(g, bb, spec, color, seed) {
      var ang = (spec.angle != null ? spec.angle : -32) * Math.PI / 180, gap = spec.gap || 9, lw = spec.lw || 2.2;
      var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, R = Math.hypot(bb.w, bb.h) / 2 + gap;
      var dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, rnd = F.rng(seed), jit = spec.jit != null ? spec.jit : lw * 0.5;
      var d = '';
      for (var k = -R; k <= R; k += gap) {
        var off = k + (rnd() - 0.5) * gap * 0.35, tilt = (rnd() - 0.5) * 0.03, a0 = -R - rnd() * 6, a1 = R + rnd() * 6;
        var ox = cx + nx * off, oy = cy + ny * off, pts = [];
        for (var j = 0; j <= 3; j++) {
          var t = a0 + (a1 - a0) * j / 3, q = (rnd() - 0.5) * 2 * jit + t * tilt;
          pts.push([ox + dx * t + nx * q, oy + dy * t + ny * q]);
        }
        if (spec.vary) { el('path', { d: G.smooth(pts), fill: 'none', stroke: color, 'stroke-width': f1(lw * (0.8 + rnd() * 0.4)), 'stroke-linecap': 'round', 'stroke-opacity': f1(0.7 + rnd() * 0.3) }, g); }
        else d += G.smooth(pts);
      }
      if (d) el('path', { d: d, fill: 'none', stroke: color, 'stroke-width': lw, 'stroke-linecap': 'round' }, g);
    }
    function dots(g, bb, spec, color) {
      var p = spec.pitch || 12, ang = (spec.angle != null ? spec.angle : 30) * Math.PI / 180, r0 = spec.r || p * 0.3;
      var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, R = Math.hypot(bb.w, bb.h) / 2 + p, c = Math.cos(ang), s = Math.sin(ang), d = '';
      var ramp = spec.ramp, rd = ramp ? (ramp.dir || 0) * Math.PI / 180 : 0, rx = Math.cos(rd), ry = Math.sin(rd);
      var span = ramp ? (Math.abs(bb.w * rx) + Math.abs(bb.h * ry)) / 2 || 1 : 1;
      for (var i = -R; i <= R; i += p) for (var j = -R; j <= R; j += p) {
        var x = cx + i * c - j * s, y = cy + i * s + j * c;
        if (x < bb.x - p || x > bb.x + bb.w + p || y < bb.y - p || y > bb.y + bb.h + p) continue;
        var r = r0;
        if (ramp) { var u = clamp((((x - cx) * rx + (y - cy) * ry) / span + 1) / 2, 0, 1); r = r0 * (ramp.from + (ramp.to - ramp.from) * u); }
        if (r < 0.4) continue;
        d += 'M' + f1(x - r) + ' ' + f1(y) + 'a' + f1(r) + ' ' + f1(r) + ' 0 1 0 ' + f1(2 * r) + ' 0a' + f1(r) + ' ' + f1(r) + ' 0 1 0 ' + f1(-2 * r) + ' 0';
      }
      el('path', { d: d, fill: color }, g);
    }
    /* S.fill({d, bb}, spec, {color, seed})
       spec.kind: flat | tint | hatch | cross | crayon | halftone | wash
         tint = flat ink at coverage spec.tone (0..1), one group opacity per run: overlapping tints of one run print
                once (one plate), the run's texture (spec.tex) gives it the grain of the ink. No dots: it does not
                alias or shimmer on video the way a coarse halftone does.
       common: color, alpha, off:[dx,dy] (misregistration), tex, blend */
    S.fill = function (shape, spec, o) {
      o = o || {};
      spec = fillOf(spec, o.color);
      if (!spec) return;
      if (Array.isArray(spec)) { spec.forEach(function (s) { S.fill(shape, s, o); }); return; }
      if (spec.kind === 'none') return;
      var color = col(spec.color), bb = shape.bb, seed = nextSeed(o.seed), clipId = null;
      /* o.rectBox: the plate's own box when bb is grown (a screen laid on its lattice): the one textSpill compares */
      var fb = o.rect && o.rectBox ? o.rectBox : bb;
      if (bb && bb.w > 0 && bb.h > 0 && (spec.alpha == null || spec.alpha >= 0.05)) S.fills.push({ color: String(color).toLowerCase(), area: fb.w * fb.h, w: fb.w, h: fb.h, x: fb.x, y: fb.y, rect: !!o.rect, cue: o.cue === false ? false : undefined });
      var blend = spec.blend !== undefined ? spec.blend : (T.blend || null);
      var plain = spec.kind === 'flat' || spec.kind === 'tint', alpha = spec.alpha;
      if (spec.kind === 'tint') alpha = Math.round(clamp(spec.tone == null ? 0.3 : +spec.tone, 0.02, 1) * (alpha == null ? 1 : alpha) * 1000) / 1000;
      if (!plain) { clipId = 'fc' + (uid++); el('path', { d: shape.d, 'clip-rule': spec.rule || null }, el('clipPath', { id: clipId }, defs)); }
      var r = into({ tex: spec.tex || null, blend: blend, alpha: alpha, clip: clipId, off: spec.off || null, u: clipId ? null : undefined });
      if (plain) el('path', { d: shape.d, fill: color, 'fill-rule': spec.rule || null }, r.g);   /* rule: 'evenodd' = a shape with holes */
      else if (spec.kind === 'hatch') hatchLines(r.g, bb, spec, color, seed);
      else if (spec.kind === 'cross') { hatchLines(r.g, bb, spec, color, seed); hatchLines(r.g, bb, Object.assign({}, spec, { angle: (spec.angle != null ? spec.angle : -32) + (spec.cross || 68) }), color, seed + 5); }
      else if (spec.kind === 'crayon') {
        if (spec.under !== 0) el('path', { d: shape.d, fill: color, 'fill-opacity': spec.under != null ? spec.under : 0.3 }, r.g);
        var gap = spec.gap || 7;
        hatchLines(r.g, bb, { angle: spec.angle != null ? spec.angle : -24, gap: gap, lw: spec.lw || gap * 1.3, jit: gap * 0.3, vary: true }, color, seed);
      }
      else if (spec.kind === 'halftone') dots(r.g, bb, spec, color);
      else if (spec.kind === 'wash') {
        el('path', { d: shape.d, fill: color, 'fill-opacity': spec.body != null ? spec.body : 0.55 }, r.g);
        el('path', { d: shape.d, fill: 'none', stroke: color, 'stroke-width': spec.edge || 5, 'stroke-opacity': 0.35 }, r.g);
      }
      grow(r, bb, 18 + Math.abs((spec.off || [0])[0]));
    };

    /* ---------------- shapes ---------------- */
    /* S.shape(points, {fill, fillColor, pen, color, w, close, smooth, stroke:false, dash, seed, shadow}) */
    S.shape = function (pts, o) {
      o = o || {};
      var closed = o.close !== false, bb = G.bbox(pts);
      var d = o.smooth === false ? G.poly(pts, closed) : G.smooth(G.resample(pts, 14, closed, o.minPts), closed);
      if (o.shadow) {
        var sh = o.shadow === true ? (T.shadow || { off: [10, 10], fill: { kind: 'flat', color: 'faint' } }) : o.shadow;
        var so = sh.off || [10, 10];
        S.push({ transform: 'translate(' + so[0] + ' ' + so[1] + ')' });
        S.fill({ d: d, bb: bb }, sh.fill, { seed: o.seed != null ? o.seed + 'sh' : null });
        S.pop();
      }
      if (o.fill) S.fill({ d: d, bb: bb }, o.fill, { color: o.fillColor, seed: o.seed != null ? o.seed + 'f' : null, rect: o.rect, cue: o.cue });
      if (o.stroke !== false) S.stroke(pts, { pen: o.pen || 'outline', color: o.color, w: o.w, close: closed, seed: o.seed, dash: o.dash, wobble: o.wobble, lint: o.lint, alpha: o.alpha, minPts: o.minPts });
      return G.box(bb.x, bb.y, bb.w, bb.h);
    };
    S.rect = function (x, y, w, h, o) {
      o = o || {};
      if (!o.sharp) return S.shape(G.rect(x, y, w, h, o.r), o);
      var bb = S.shape(G.rect(x, y, w, h), Object.assign({}, o, { stroke: false, smooth: false }));
      if (o.stroke !== false) {
        var ov = o.cross != null ? o.cross : 5, so = { pen: o.pen || 'outline', color: o.color, w: o.w, wobble: o.wobble, lint: o.lint };
        S.line(x - ov, y, x + w + ov, y, so); S.line(x + w, y - ov, x + w, y + h + ov, so);
        S.line(x + w + ov, y + h, x - ov, y + h, so); S.line(x, y + h + ov, x, y - ov, so);
      }
      return bb;
    };
    /* small circles keep at least 16 points, so r about 5 stays round (resampling alone gave a triangle) */
    function round(o) { o = Object.assign({}, o || {}); if (o.minPts == null) o.minPts = 16; return o; }
    S.circle = function (cx, cy, r, o) { return S.shape(G.ellipse(cx, cy, r, r), round(o)); };
    S.ellipse = function (cx, cy, rx, ry, o) { return S.shape(G.ellipse(cx, cy, rx, ry), round(o)); };
    /* S.arrow([x,y],[x,y],{bend, pen, color, w, head:'open'|'solid'|'none', headSize, dash}) */
    S.arrow = function (a, b, o) {
      o = o || {};
      var pen = penOf(o.pen), w = o.w != null ? o.w : pen.w, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      var c = [(a[0] + b[0]) / 2 - dy / L * (o.bend || 0) * L, (a[1] + b[1]) / 2 + dx / L * (o.bend || 0) * L], pts = [];
      for (var i = 0; i <= 24; i++) { var t = i / 24, m = 1 - t; pts.push([m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]); }
      var so = { pen: o.pen, color: o.color, w: w, dash: o.dash, seed: o.seed, lint: o.lint, wobble: o.wobble };
      var hs = o.head === 'none' ? 0 : (o.headSize || Math.max(16, w * 3.8));
      var ang = Math.atan2(b[1] - pts[21][1], b[0] - pts[21][0]), sp = o.spread || 0.46;
      var p1 = [b[0] - hs * Math.cos(ang - sp), b[1] - hs * Math.sin(ang - sp)], p2 = [b[0] - hs * Math.cos(ang + sp), b[1] - hs * Math.sin(ang + sp)];
      if (hs && o.head === 'solid') {
        /* stop the shaft inside the head so the tip stays sharp */
        var cut = G.slice(pts, 0, Math.max(1, G.len(pts) - hs * 0.7));
        S.stroke(cut, so);
        S.shape([b, p1, p2], { fill: { kind: 'flat', color: o.color || pen.color || 'ink', blend: 'normal' }, pen: o.pen, color: o.color, w: Math.min(w, 2.5), smooth: false, lint: o.lint, wobble: 0.4 });
      } else {
        S.stroke(pts, so);
        if (hs) { var ho = { pen: o.pen, color: o.color, w: w, lint: o.lint, wobble: 0.5 }; S.stroke([p1, b], ho); S.stroke([p2, b], ho); }
      }
      if (o.both && hs) { /* second open head at the start */
        var an2 = Math.atan2(a[1] - pts[3][1], a[0] - pts[3][0]), h2 = { pen: o.pen, color: o.color, w: w, lint: o.lint, wobble: 0.5 };
        S.stroke([[a[0] - hs * Math.cos(an2 - sp), a[1] - hs * Math.sin(an2 - sp)], a], h2); S.stroke([[a[0] - hs * Math.cos(an2 + sp), a[1] - hs * Math.sin(an2 + sp)], a], h2);
      }
      return pts;
    };

    /* ---------------- text ---------------- */
    function fontOf(role) { return typeof role === 'object' ? role : (T.fonts[role] || T.fonts.label); }
    function css(f, size) { return (f.style || 'normal') + ' ' + (f.weight || 400) + ' ' + size + 'px ' + f.family; }
    function capH(f, size) {
      var k = css(f, 100);
      if (capCache[k] == null) { var c = ctx2d(); c.font = k; capCache[k] = c.measureText('H').actualBoundingBoxAscent / 100; }
      return capCache[k] * size;
    }
    function runW(t, f, size) { var c = ctx2d(); c.font = css(f, size); return c.measureText(t).width + (f.tracking || 0) * size * Array.from(t).length; }
    function runsOf(str, o) {
      var base = fontOf(o.role || 'label'), size = o.size || base.size || 40;
      var list = Array.isArray(str) ? str : [{ t: String(str) }];
      return list.map(function (r) {
        if (typeof r === 'string') r = { t: r };
        var f = r.role ? fontOf(r.role) : base;
        if (o.weight || o.family || o.tracking != null || o.style) f = Object.assign({}, f, o.weight ? { weight: o.weight } : {}, o.family ? { family: o.family } : {}, o.tracking != null ? { tracking: o.tracking } : {}, o.style ? { style: o.style } : {});
        var caps = r.caps != null ? r.caps : (o.caps != null ? o.caps : f.caps);
        var t = caps ? String(r.t).toUpperCase() : String(r.t), sz = r.size || size * (r.scale || 1);
        return { t: t, f: f, size: sz, color: col(r.color || o.color || 'ink'), w: runW(t, f, sz), dy: r.dy || 0 };
      });
    }
    /* S.measure('text', {role, size}) -> {w, h(cap height)} */
    S.measure = function (str, o) {
      o = o || {}; var rs = runsOf(str, o), w = 0, h = 0;
      rs.forEach(function (r) { w += r.w; h = Math.max(h, capH(r.f, r.size)); });
      return { w: w, h: h };
    };
    /* S.text('str' | [{t, color, role, scale, dy}], x, y, {role, size, color, anchor:'start'|'middle'|'end',
         baseline:'alphabetic'|'middle'|'top', rotate, under:{color,dx,dy}, underline:true|{...}, outline: px, tex, alpha, on,
         lint:false, measure:true})
       measure: true = the box this call would return, nothing drawn, nothing recorded. outline: px = the letters as a
       stroke of that width (no fill); the box grows by half of it. Every returned box carries kind 'text' and size. */
    S.text = function (str, x, y, o) {
      o = o || {};
      var rs = runsOf(str, o), w = 0, cap = 0, size = 1e9, i;
      for (i = 0; i < rs.length; i++) { w += rs[i].w; cap = Math.max(cap, capH(rs[i].f, rs[i].size)); size = Math.min(size, rs[i].size); }
      var x0 = o.anchor === 'middle' ? x - w / 2 : o.anchor === 'end' ? x - w : x;
      var yb = o.baseline === 'middle' ? y + cap / 2 : o.baseline === 'top' ? y + cap : y;
      var hasDesc = rs.some(function (r) { return /[gjpqy,;()\[\]{}Q@]/.test(r.t); });
      var bb = { x: x0, y: yb - cap * 1.06, w: w, h: cap * (hasDesc ? 1.34 : 1.1) }, ow = o.outline > 0 ? +o.outline : 0;
      if (ow) bb = { x: bb.x - ow / 2, y: bb.y - ow / 2, w: bb.w + ow, h: bb.h + ow };
      if (o.rotate) {
        var a = o.rotate * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
        bb = G.bbox([[bb.x, bb.y], [bb.x + bb.w, bb.y], [bb.x + bb.w, bb.y + bb.h], [bb.x, bb.y + bb.h]].map(function (p) { return [x + (p[0] - x) * cs - (p[1] - y) * sn, y + (p[0] - x) * sn + (p[1] - y) * cs]; }));
      }
      var out = G.box(bb.x, bb.y, bb.w, bb.h); out.baseline = yb; out.kind = 'text'; out.size = size;
      var ul = o.underline && !o.rotate ? Math.max(8, cap * 0.32) : 0;
      if (ul) { out.h += ul; out.b = out.y + out.h; }
      if (o.measure) return out;
      var tex = o.tex !== undefined ? o.tex : (size >= 60 ? (T.texDisplay || null) : (T.texText || null));
      var r = into({ tex: tex, alpha: o.alpha, blend: o.blend || null });
      function put(dx, dy, colour) {
        var t = el('text', { x: f1(x0 + dx), y: f1(yb + dy), 'xml:space': 'preserve' }, r.g);
        t.style.whiteSpace = 'pre';
        rs.forEach(function (rn) {
          var ts = el('tspan', { 'font-family': rn.f.family, 'font-size': f1(rn.size), 'font-weight': rn.f.weight || 400, 'font-style': rn.f.style || null, fill: ow ? 'none' : colour || rn.color, dy: rn.dy || null }, t);
          if (ow) { ts.setAttribute('stroke', colour || rn.color); ts.setAttribute('stroke-width', f1(ow)); ts.setAttribute('stroke-linejoin', 'round'); }
          if (rn.f.tracking) ts.style.letterSpacing = f1(rn.f.tracking * rn.size) + 'px';
          ts.textContent = rn.t;
        });
        if (o.rotate) t.setAttribute('transform', 'rotate(' + o.rotate + ' ' + f1(x) + ' ' + f1(y) + ')');
        return t;
      }
      if (o.under) put(o.under.dx != null ? o.under.dx : 4, o.under.dy != null ? o.under.dy : 4, col(o.under.color));
      put(0, 0, null);
      grow(r, bb, 14);
      if (ul) {
        var u = o.underline === true ? {} : o.underline, frac = u.frac || 0.62, ux = x0 + (u.align === 'center' ? w * (1 - frac) / 2 : 0), uy = yb + ul;
        S.stroke([[ux, uy], [ux + w * frac, uy + (u.rise || -2)]], { pen: u.pen || 'hand', color: u.color || rs[0].color, w: u.w, lint: false, cue: false });   /* still a word to the cue */
      }
      if (o.lint !== false) S.texts.push({ str: rs.map(function (q) { return q.t; }).join(''), bb: out, size: size, color: rs[0].color, on: o.on ? col(o.on) : null, big: size >= 60 });
      return out;
    };
    /* greedy word wrap -> array of lines */
    S.wrap = function (str, maxW, o) {
      var words = String(str).split(/\s+/), lines = [], cur = '';
      words.forEach(function (wd) {
        var t = cur ? cur + ' ' + wd : wd;
        if (cur && S.measure(t, o).w > maxW) { lines.push(cur); cur = wd; } else cur = t;
      });
      if (cur) lines.push(cur);
      return lines;
    };
    /* several lines; o.lh = line height factor (1.3); o.maxW wraps */
    S.textBlock = function (str, x, y, o) {
      o = o || {};
      var lines = Array.isArray(str) ? str : String(str).split('\n');
      if (o.maxW) { var all = []; lines.forEach(function (l) { all = all.concat(typeof l === 'string' ? S.wrap(l, o.maxW, o) : [l]); }); lines = all; }
      var size = o.size || fontOf(o.role || 'label').size || 40, lh = size * (o.lh || 1.3), bb = null;
      lines.forEach(function (l, i) {
        var b = S.text(l, x, y + i * lh, o);
        bb = bb ? G.box(Math.min(bb.x, b.x), bb.y, Math.max(bb.r, b.r) - Math.min(bb.x, b.x), b.b - bb.y) : b;
      });
      return bb;
    };
    /* S.math('\\frac{a}{b}', x, y, {size, color, anchor, baseline:'middle'|'alphabetic'|'top', measure:true}) — KaTeX
       measure: true = the box only (kind 'text', math: true), nothing drawn */
    S.math = function (tex, x, y, o) {
      o = o || {};
      var size = o.size || (T.fonts.math && T.fonts.math.size) || 56, color = col(o.color || T.ink.math || 'ink');
      if (o.bold != null ? o.bold : (T.fonts.math && T.fonts.math.bold)) tex = '\\boldsymbol{' + tex + '}';
      var html = window.katex ? window.katex.renderToString(tex, { throwOnError: false, displayMode: false, output: 'html', trust: true }) : tex;
      var probe = F._probe;
      if (!probe) { probe = F._probe = document.createElement('div'); probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;line-height:1.2'; document.body.appendChild(probe); }
      probe.style.fontSize = size + 'px';
      probe.innerHTML = '<span class="fb-m" style="display:inline-block">' + html + '<span class="fb-b" style="display:inline-block;width:0;height:0"></span></span>';
      var box = probe.firstChild.getBoundingClientRect(), base = probe.querySelector('.fb-b').getBoundingClientRect();
      var w = box.width, h = box.height, asc = base.bottom - box.top;
      var x0 = o.anchor === 'middle' ? x - w / 2 : o.anchor === 'end' ? x - w : x;
      var y0 = o.baseline === 'alphabetic' ? y - asc : o.baseline === 'top' ? y : y - h / 2;
      var out = G.box(x0, y0, w, h); out.kind = 'text'; out.size = size; out.math = true;
      var it = Infinity, ib = -Infinity;   /* the ink: KaTeX struts (a bmatrix's hug its brackets), so a cue never cuts into it */
      Array.prototype.forEach.call(probe.querySelectorAll('.strut'), function (n) { var q = n.getBoundingClientRect(); if (q.height > 0) { it = Math.min(it, q.top); ib = Math.max(ib, q.bottom); } });
      if (ib > it) { out.inkY = y0 + it - box.top; out.inkB = y0 + ib - box.top; }
      if (o.measure) return out;
      var r = into({ tex: null, alpha: o.alpha, fo: uid++ });
      var fo = el('foreignObject', { x: f1(x0 - 4), y: f1(y0 - 4), width: Math.ceil(w + 8), height: Math.ceil(h + 8) }, r.g);
      var div = document.createElementNS(XH, 'div');
      div.setAttribute('style', 'font-size:' + size + 'px;color:' + color + ';white-space:nowrap;line-height:1.2;padding:4px;margin:0');
      div.innerHTML = html;
      fo.appendChild(div);
      if (tracks.length && !muted) note(out);
      if (o.lint !== false) S.texts.push({ str: tex, bb: out, size: size, color: color, on: o.on ? col(o.on) : null, big: size >= 60, math: true });
      return out;
    };

    /* ---------------- paper ---------------- */
    S.paper = function () {
      var p = T.paper, W = F.W, H = F.H;
      if (S.draft) p = { color: p.color, dots: p.dots, grid: p.grid };   /* draft: no tooth, no blotch filters */
      if (p.tooth) {
        defs.insertAdjacentHTML('beforeend', '<filter id="fb-paper" x="0" y="0" width="' + W + '" height="' + H + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
          '<feTurbulence type="fractalNoise" baseFrequency="' + (p.tooth.freq || 0.8) + '" numOctaves="3" seed="' + (S.seed % 97 + 3) + '" result="n"/>' +
          '<feDiffuseLighting in="n" surfaceScale="' + (p.tooth.depth || 1) + '" diffuseConstant="' + (p.tooth.k || 1.13) + '" lighting-color="#ffffff" result="l"><feDistantLight azimuth="55" elevation="62"/></feDiffuseLighting>' +
          '<feBlend in="SourceGraphic" in2="l" mode="multiply"/></filter>');
      }
      el('rect', { x: 0, y: 0, width: W, height: H, fill: p.color, filter: p.tooth ? 'url(#fb-paper)' : null }, svg);
      (p.blotch || []).forEach(function (b, i) {
        var id = 'fb-bl' + i, bf = b.stretch ? (b.freq * b.stretch[0]) + ' ' + (b.freq * b.stretch[1]) : (b.freq || 0.004);
        defs.insertAdjacentHTML('beforeend', '<filter id="' + id + '" x="-200" y="-600" width="' + (W + 800) + '" height="' + (H + 1400) + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
          '<feTurbulence type="fractalNoise" baseFrequency="' + bf + '" numOctaves="' + (b.oct || 2) + '" seed="' + ((b.seed || i * 11 + 5) + S.seed % 13) + '" result="n"/>' +
          '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 ' + (b.gain || 4) + ' 0 ' + (b.bias != null ? b.bias : -1.9) + '" result="m"/>' +
          '<feComposite in="SourceGraphic" in2="m" operator="in"/></filter>');
        var rc = el('rect', { x: -200, y: -600, width: W + 800, height: H + 1400, fill: b.color, 'fill-opacity': b.alpha != null ? b.alpha : 0.4, filter: 'url(#' + id + ')' }, svg);
        if (b.rotate) rc.setAttribute('transform', 'rotate(' + b.rotate + ' ' + W / 2 + ' ' + H / 2 + ')');
        if (b.blend) rc.style.mixBlendMode = b.blend;
      });
      if (p.dots) {
        var q = p.dots, pt = q.pitch || 26;
        defs.insertAdjacentHTML('beforeend', '<pattern id="fb-dots" width="' + pt + '" height="' + pt + '" patternUnits="userSpaceOnUse" patternTransform="rotate(' + (q.angle || 0) + ')"><circle cx="' + pt / 2 + '" cy="' + pt / 2 + '" r="' + (q.r || 3) + '" fill="' + q.color + '"/></pattern>');
        var a = q.area || [0, 0, W, H];
        el('rect', { x: a[0], y: a[1], width: a[2], height: a[3], fill: 'url(#fb-dots)', 'fill-opacity': q.alpha != null ? q.alpha : 0.5 }, svg);
      }
      if (p.grid) {
        var gq = p.grid, gs = gq.size || 40, mj = gq.major || 0;
        defs.insertAdjacentHTML('beforeend', '<pattern id="fb-grid" width="' + gs + '" height="' + gs + '" patternUnits="userSpaceOnUse" x="' + (gq.x || 0) + '" y="' + (gq.y || 0) + '"><path d="M' + gs + ' 0H0V' + gs + '" fill="none" stroke="' + gq.color + '" stroke-width="' + (gq.w || 1.2) + '"/></pattern>');
        var ga = gq.area || [0, 0, W, H];
        el('rect', { x: ga[0], y: ga[1], width: ga[2], height: ga[3], fill: 'url(#fb-grid)', 'fill-opacity': gq.alpha != null ? gq.alpha : 0.6 }, svg);
        if (mj) {
          defs.insertAdjacentHTML('beforeend', '<pattern id="fb-grid2" width="' + gs * mj + '" height="' + gs * mj + '" patternUnits="userSpaceOnUse" x="' + (gq.x || 0) + '" y="' + (gq.y || 0) + '"><path d="M' + gs * mj + ' 0H0V' + gs * mj + '" fill="none" stroke="' + gq.color + '" stroke-width="' + ((gq.w || 1.2) * 2) + '"/></pattern>');
          el('rect', { x: ga[0], y: ga[1], width: ga[2], height: ga[3], fill: 'url(#fb-grid2)', 'fill-opacity': gq.alpha != null ? gq.alpha : 0.6 }, svg);
        }
      }
      run = null;
    };

    /* ---------------- finish + lint ---------------- */
    S.finish = function () {
      if (T.flat || S.draft) return;   /* draft: same geometry, no texture filters */
      runs.forEach(function (r, i) {
        if (!r.tex || !r.bb) return;
        var t = typeof r.tex === 'string' ? T.tex[r.tex] : r.tex;
        if (!t) return;
        var id = 'fx' + i, b = r.bb;
        defs.insertAdjacentHTML('beforeend', '<filter id="' + id + '" x="' + Math.floor(b[0]) + '" y="' + Math.floor(b[1]) + '" width="' + Math.ceil(b[2] - b[0]) + '" height="' + Math.ceil(b[3] - b[1]) + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' + texPrims(t) + '</filter>');
        r.g.setAttribute('filter', 'url(#' + id + ')');
      });
    };
    S.lint = function () {
      var out = [], safe = T.safe, floor = T.floor, tx = S.texts, i, j;
      function hit(a, b, pad) { return a.x + pad < b.x + b.w && b.x + pad < a.x + a.w && a.y + pad < b.y + b.h && b.y + pad < a.y + a.h; }
      for (i = 0; i < tx.length; i++) {
        var a = tx[i], bb = a.bb;
        if (a.size < floor - 0.01) out.push({ rule: 'smallText', text: a.str, size: Math.round(a.size), floor: floor });
        if (bb.x < safe || bb.y < safe || bb.x + bb.w > F.W - safe || bb.y + bb.h > F.H - safe) out.push({ rule: 'offStage', text: a.str, box: [Math.round(bb.x), Math.round(bb.y), Math.round(bb.w), Math.round(bb.h)] });
        var bg = a.on || T.paper.color, cr = C.contrast(a.color, bg), need = a.big ? 3 : 4.5;
        if (a.color.charAt(0) === '#' && cr < need) out.push({ rule: 'lowContrast', text: a.str, ratio: Math.round(cr * 100) / 100, need: need });
        for (j = i + 1; j < tx.length; j++) if (hit(bb, tx[j].bb, 3)) out.push({ rule: 'textOverlap', text: a.str, other: tx[j].str });
        if (a.math) continue;
        var inner = { x: bb.x + 5, y: bb.y + 5, w: bb.w - 10, h: bb.h - 10 }, found = false;
        for (var s = 0; s < S.strokes.length && !found; s++) {
          var st = S.strokes[s].pts;
          for (var q = 0; q < st.length; q++) if (st[q][0] > inner.x && st[q][0] < inner.x + inner.w && st[q][1] > inner.y && st[q][1] < inner.y + inner.h) { found = true; break; }
        }
        if (found) out.push({ rule: 'textOnLine', text: a.str, box: [Math.round(bb.x), Math.round(bb.y), Math.round(bb.w), Math.round(bb.h)] });
      }
      for (i = 0; i < tx.length; i++) {
        var worst = F.spillAll(tx[i].bb, S.fills.filter(function (f) { return f.rect; }));
        if (worst) out.push({ rule: 'textSpill', text: tx[i].str, over: worst + ' px', box: [Math.round(tx[i].bb.x), Math.round(tx[i].bb.y), Math.round(tx[i].bb.w), Math.round(tx[i].bb.h)] });
      }
      return out;
    };
    return S;
  };

  /* ------------------------------------------------------------------ 7. run a page */
  F.run = function (pageId, themeId, mount, opts) {
    var page = F.pages[pageId], T = F.themes[themeId];
    if (!page) throw new Error('Fable: no page "' + pageId + '"');
    if (!T) throw new Error('Fable: no theme "' + themeId + '"');
    var S = F.stage({ theme: T, seed: page.seed || 1, meta: page.meta || {}, draft: opts && opts.draft });
    S.paper();
    if (T.furniture && page.furniture !== false) T.furniture(S, page.meta || {});
    page.draw(S);
    S.finish();
    (mount || document.body).appendChild(S.svg);
    var issues = S.lint();
    return { S: S, issues: issues };
  };
})();
