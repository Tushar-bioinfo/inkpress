/* motion-probe: can the untouched Fable engine show things that move like things? A probe, not kit code.

   Two shots, drawn every frame as a pure function of the shot time `c.t` (no state is kept between frames, so any
   frame renders alone, which is the engine's own rule):

     ball   gradient descent on L(w) = w * w, twice, in step with each other.
            Left, rate 0.15: the ball rolls down the wall and its steps shrink by themselves.
            Right, rate 0.92: every step overshoots the bottom, so the ball leaps from wall to wall.
            The landing points are the real iterates w[k+1] = w[k] - rate * L'(w[k]), computed here.
            Only the in-between (the roll, the arc, the squash) is drawn motion.
     walk   the register B figure walks across the stage: 7 steps, from standing to standing.
            The foot on the ground stays where it was put down; the body moves over it.

   Nothing in plugin-fable/ is changed. The drawing helpers are copies from films/specimen.js. The walker is drawn
   the redesigned register B way (cut paper in light): it is painted again for every frame and printed through
   the same fixed grain, so the figure moves and the grain stays on the paper. The three motion helpers at the bottom (`onCurve`, `hop`, `gait`) are sketches of what an `adv` kit could
   own. Every random choice is seeded (Fable.rng / Fable.hash only). */
(function () {
  'use strict';
  var F = Fable, G = F.geo, C = F.color, fmt = F.kit.fmt;
  var PINK = '#FF4F8B', VIO = '#3D2DA8', KO = '#EAE4D6', MISB = [4, 3], DROP = 0.6;
  var TAU = Math.PI * 2, RAD = Math.PI / 180;

  /* ================================================================ drawing helpers (copies from films/specimen.js) */
  function R(seed) { return F.rng(F.hash(String(seed))); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function mv(pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
  function place(pts, x, y, s, rot, flip) {
    var c = Math.cos((rot || 0) * RAD), n = Math.sin((rot || 0) * RAD), f = flip ? -1 : 1;
    return pts.map(function (p) { var px = p[0] * f * s, py = p[1] * s; return [x + px * c - py * n, y + px * n + py * c]; });
  }
  function ell(cx, cy, rx, ry, rot, n) {
    n = n || 28; var o = [], c = Math.cos((rot || 0) * RAD), s = Math.sin((rot || 0) * RAD);
    for (var i = 0; i < n; i++) { var a = TAU * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a); o.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return o;
  }
  function arcP(cx, cy, r, a0, a1, n) { var o = []; n = n || 24; for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }
  function blob(cx, cy, r, seed, o) {
    o = o || {};
    var n = o.n || 14, jit = o.jit == null ? 0.16 : o.jit, rr = R(seed), out = [], rot = (o.rot || 0) * RAD, sx = o.sx || 1, sy = o.sy || 1;
    for (var i = 0; i < n; i++) {
      var a = TAU * i / n, k = r * (1 + jit * (rr() * 2 - 1)), x = k * sx * Math.cos(a), y = k * sy * Math.sin(a);
      out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
    }
    return out;
  }
  function bez(p0, p1, p2, p3, n) {
    var o = []; n = n || 16;
    for (var i = 0; i <= n; i++) { var t = i / n, m = 1 - t; o.push([m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0], m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]]); }
    return o;
  }
  function capsule(a, b, ra, rb, n) {
    n = n || 8; var th = Math.atan2(b[1] - a[1], b[0] - a[0]), o = [], i, t;
    for (i = 0; i <= n; i++) { t = th + Math.PI / 2 + Math.PI * i / n; o.push([a[0] + ra * Math.cos(t), a[1] + ra * Math.sin(t)]); }
    for (i = 0; i <= n; i++) { t = th - Math.PI / 2 + Math.PI * i / n; o.push([b[0] + rb * Math.cos(t), b[1] + rb * Math.sin(t)]); }
    return o;
  }
  function dOf(pts, smooth) { return smooth === false ? G.poly(pts, true) : G.smooth(pts, true); }
  var PAL = {
    p: { color: PINK, tex: 'inkP', dot: 'dotP', blend: 'darken', angle: 67 },
    v: { color: VIO, tex: 'inkV', dot: 'dotV', blend: 'multiply', angle: 22 }
  };
  var LAYER = 0;
  function spec(ink, o) {
    o = o || {};
    if (ink === 'k') return { kind: 'flat', color: KO, tex: null, blend: 'normal', alpha: o.alpha };
    var k = PAL[ink], blend = LAYER ? 'normal' : k.blend;
    if (o.tone != null && o.tone < 1) {
      var p = o.pitch || 12, t = clamp(o.tone, 0.03, 0.92);
      return { kind: 'halftone', color: k.color, pitch: p, r: p * Math.sqrt(t / Math.PI), angle: k.angle, tex: o.tex === null ? null : k.dot, blend: blend, ramp: o.ramp };
    }
    return { kind: 'flat', color: k.color, tex: o.tex === null ? null : k.tex, blend: blend };
  }
  function onLattice(bb, sp) {
    var a = sp.angle * RAD, cs = Math.cos(a), sn = Math.sin(a), p = sp.pitch;
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, u = Math.round((cx * cs + cy * sn) / p) * p, v = Math.round((-cx * sn + cy * cs) / p) * p;
    var nx = u * cs - v * sn, ny = u * sn + v * cs, gx = Math.abs(nx - cx) + p, gy = Math.abs(ny - cy) + p;
    return { x: nx - bb.w / 2 - gx, y: ny - bb.h / 2 - gy, w: bb.w + 2 * gx, h: bb.h + 2 * gy };
  }
  function sh(S, pts, ink, o) {
    o = o || {};
    var shape = pts.d ? pts : { d: dOf(pts, o.smooth), bb: G.bbox(pts) }, sp = spec(ink, o);
    S.fill({ d: shape.d, bb: sp.kind === 'halftone' ? onLattice(shape.bb, sp) : shape.bb }, sp, { seed: o.seed });
    return shape;
  }
  function ko(S, pts, o) { return sh(S, pts, 'k', o); }
  function ln(S, pts, ink, w, o) {
    o = o || {};
    var k = ink === 'k' ? { color: KO, tex: null, blend: 'normal' } : PAL[ink];
    S.stroke(pts, { pen: { w: w, amp: o.amp == null ? 0.3 : o.amp, freq: 0.45, tex: o.tex === null ? null : k.tex, blend: LAYER ? 'normal' : k.blend, cap: o.cap || 'round', color: k.color,
      ribbon: !!o.ribbon, taper: o.taper == null ? 0.85 : o.taper, taperLen: o.taperLen || 40, pressure: o.pressure || 0, step: o.step || 10 },
      color: k.color, close: !!o.close, dash: o.dash, seed: o.seed, lint: false, anchor: o.anchor });
  }
  function shapeOf(pts, smooth) { return { d: dOf(pts, smooth), bb: G.bbox(pts) }; }
  function ringShape(cx, cy, r0, r1, n) { var o = ell(cx, cy, r1, r1, 0, n || 72); return { d: G.poly(o, true) + G.poly(ell(cx, cy, r0, r0, 0, n || 72).reverse(), true), bb: G.bbox(o) }; }
  function many(list, smooth) { var all = []; return { d: list.map(function (q) { all = all.concat(q); return dOf(q, smooth); }).join(''), bb: G.bbox(all) }; }
  function area2(q) { var a = 0; for (var i = 0, j = q.length - 1; i < q.length; j = i++) a += q[j][0] * q[i][1] - q[i][0] * q[j][1]; return a; }
  function uni(list, smooth) { return many(list.map(function (q) { return area2(q) < 0 ? q.slice().reverse() : q; }), smooth); }
  var HEADP = [[0.02, -0.5], [0.2, -0.47], [0.33, -0.38], [0.39, -0.25], [0.4, -0.14], [0.385, -0.07], [0.44, 0.02], [0.515, 0.115], [0.47, 0.16], [0.4, 0.165],
    [0.415, 0.215], [0.425, 0.25], [0.385, 0.275], [0.41, 0.31], [0.395, 0.355], [0.36, 0.385], [0.375, 0.45], [0.33, 0.5], [0.22, 0.52], [0.06, 0.47], [-0.08, 0.38],
    [-0.14, 0.26], [-0.2, 0.3], [-0.3, 0.24], [-0.42, 0.1], [-0.48, -0.1], [-0.44, -0.3], [-0.3, -0.44], [-0.14, -0.5]];
  var HAIR = {
    crop: [[[0.36, -0.3], [0.3, -0.46], [0.14, -0.56], [-0.1, -0.58], [-0.34, -0.5], [-0.5, -0.32], [-0.54, -0.08], [-0.47, 0.14], [-0.34, 0.24], [-0.27, 0.12], [-0.2, 0.02], [-0.14, -0.12], [-0.02, -0.2], [0.02, -0.3], [0.2, -0.31]]],
    bob: [[[0.38, -0.26], [0.33, -0.46], [0.15, -0.58], [-0.12, -0.61], [-0.38, -0.52], [-0.55, -0.3], [-0.6, 0], [-0.58, 0.3], [-0.46, 0.46], [-0.24, 0.46], [-0.12, 0.36], [-0.1, 0.14], [-0.06, -0.04], [0.06, -0.16], [0.22, -0.2], [0.34, -0.18]]],
    long: [[[0.38, -0.26], [0.33, -0.46], [0.15, -0.58], [-0.12, -0.61], [-0.38, -0.52], [-0.56, -0.3], [-0.63, 0], [-0.66, 0.5], [-0.76, 1.0], [-0.4, 1.06], [-0.26, 0.7], [-0.16, 0.36], [-0.1, 0.14], [-0.06, -0.04], [0.06, -0.16], [0.22, -0.2], [0.34, -0.18]]],
    beanie: [[[0.42, -0.2], [0.4, -0.38], [0.26, -0.56], [0, -0.66], [-0.26, -0.62], [-0.46, -0.46], [-0.55, -0.22], [-0.55, -0.06], [-0.2, -0.14], [0.1, -0.2]]],
    hat: [[[0.3, -0.34], [0.27, -0.64], [0.0, -0.73], [-0.32, -0.67], [-0.44, -0.34]]]
  };
  HAIR.bun = [HAIR.crop[0], ell(-0.52, -0.5, 0.17, 0.17, 0, 14)];
  HAIR.beanie.push(ell(-0.04, -0.74, 0.1, 0.1, 0, 12));
  HAIR.hat.push(ell(-0.05, -0.34, 0.8, 0.075, -5, 24));
  HAIR.afro = [blob(-0.1, -0.2, 0.58, 'afro', { n: 16, jit: 0.07 })];
  function figure(o) {
    var H = o.h, dir = o.dir || 1, lean = (o.lean || 0) * RAD, up = [Math.sin(lean), -Math.cos(lean)], fw = [Math.cos(lean), Math.sin(lean)];
    function dv(a) { a *= RAD; return [Math.sin(a), Math.cos(a)]; }
    function add(p, v, l) { return [p[0] + v[0] * l, p[1] + v[1] * l]; }
    function limb(from, a, l1, l2) { var j = add(from, dv(a[0]), l1); return [from, j, add(j, dv(a[0] + a[1]), l2)]; }
    var legF = limb([0.014, 0], o.legF || [5, -2], 0.245, 0.235), legB = limb([-0.014, 0], o.legB || [-5, -2], 0.245, 0.235);
    var low = Math.max(legF[2][1], legB[2][1]) + 0.036;
    var sho = add([0, 0], up, 0.31), nk = add(sho, up, 0.012), ha = lean + (o.head || 0) * RAD, hc = [nk[0] + Math.sin(ha) * 0.088, nk[1] - Math.cos(ha) * 0.088];
    var as = add(sho, up, -0.03), armF = limb(as, o.armF || [6, 12], 0.165, 0.15), armB = limb(as, o.armB || [-8, 10], 0.165, 0.15);
    function P(u) { return [o.x + dir * u[0] * H, o.y + (u[1] - low) * H]; }
    function cap(a, b, ra, rb) { return capsule(a, b, ra, rb, 6).map(P); }
    function tp(t, off) { return [up[0] * t * 0.31 + fw[0] * off, up[1] * t * 0.31 + fw[1] * off]; }
    function shoe(a) { return [[-0.034, -0.012], [0.02, -0.03], [0.072, -0.002], [0.1, 0.02], [0.098, 0.036], [-0.038, 0.036]].map(function (q) { return P([a[0] + q[0], a[1] + q[1]]); }); }
    var hem = o.hem == null ? 0.2 : o.hem, sway = -Math.sin(lean) * 0.03, wd = o.wide || 1;
    var coat = [tp(1.03, 0.045), tp(0.78, 0.082 * wd), tp(0.4, 0.08 * wd), tp(0.05, 0.085 * wd), [0.098 * wd + sway, hem - 0.035], [0.094 * wd + sway, hem - 0.004], [0.05 * wd + sway, hem + 0.003], [-0.05 * wd + sway, hem + 0.003], [-0.1 * wd + sway, hem - 0.004], [-0.104 * wd + sway, hem - 0.035], tp(0.05, -0.09 * wd), tp(0.4, -0.07 * wd), tp(0.78, -0.085 * wd), tp(1.03, -0.06), tp(1.1, -0.005)].map(P);
    var hs = 0.135 * H * (o.headS || 1), hp = P(hc), rot = ((o.lean || 0) * 0.5 + (o.head || 0)) * dir;
    function T(pts) { return place(pts, hp[0], hp[1], hs, rot, dir < 0); }
    return {
      o: o, P: P, T: T, hs: hs, hp: hp, dir: dir, H: H,
      legF: [cap(legF[0], legF[1], 0.05, 0.04), cap(legF[1], legF[2], 0.04, 0.027)], legB: [cap(legB[0], legB[1], 0.05, 0.04), cap(legB[1], legB[2], 0.04, 0.027)],
      shoeF: shoe(legF[2]), shoeB: shoe(legB[2]), coat: coat,
      armF: [cap(armF[0], armF[1], 0.041, 0.034), cap(armF[1], armF[2], 0.034, 0.028)], armB: [cap(armB[0], armB[1], 0.041, 0.034), cap(armB[1], armB[2], 0.034, 0.028)],
      handF: P(add(armF[2], dv((o.armF || [6, 12])[0] + (o.armF || [6, 12])[1]), 0.018)), handB: P(add(armB[2], dv((o.armB || [-8, 10])[0] + (o.armB || [-8, 10])[1]), 0.018)),
      neck: cap(add(nk, up, -0.03), hc, 0.03, 0.03), head: T(HEADP), hair: (HAIR[o.hair] || []).map(T),
      sho: P(sho), feet: [P(legB[2]), P(legF[2])]
    };
  }
  function figPolys(f) {
    var a = [f.coat, f.neck, f.head, f.shoeF, f.shoeB].concat(f.legF, f.legB, f.hair);
    if (!f.o.pocketB) a = a.concat(f.armB, [ell(f.handB[0], f.handB[1], f.H * 0.027, f.H * 0.03, 0, 10)]);
    if (!f.o.pocketF) a = a.concat(f.armF, [ell(f.handF[0], f.handF[1], f.H * 0.027, f.H * 0.03, 0, 10)]);
    return a.concat(f.extra || []);
  }
  /* ---- register B, redesigned: cut paper in light (copies from films/specimen.js) */
  var CV = {};
  function canvasOnce(key, w, h, fn) {
    if (!CV[key]) { var c = document.createElement('canvas'); c.width = w; c.height = h; var out = fn(c.getContext('2d', { willReadFrequently: true }), w, h, c); CV[key] = { url: c.toDataURL('image/png'), data: out || null }; }
    return CV[key];
  }
  function image(S, url, x, y, w, h, o) {
    o = o || {};
    S.raw('<image href="' + url + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" preserveAspectRatio="none"' + (o.clip ? ' clip-path="url(#' + o.clip + ')"' : '') + '/>', { blend: o.blend || 'multiply', bb: { x: x, y: y, w: w, h: h } });
  }
  var NOISE = {}, LIGHT = 52;            /* LIGHT: shade grows along this angle (degrees, clockwise from +x): light from the upper left */
  function noiseMap(seed, n) { var k = seed + ':' + n; if (!NOISE[k]) { var r = R(seed), a = new Float32Array(n); for (var i = 0; i < n; i++) a[i] = r(); NOISE[k] = a; } return NOISE[k]; }
  function litOpen(w, h) {
    function mk() { var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.lineCap = x.lineJoin = 'round'; return x; }
    return { P: mk(), V: mk(), w: w, h: h };
  }
  function litPrint(B, ctx, o) {
    o = o || {};
    var w = B.w, h = B.h, n = w * h, cp = B.P.getImageData(0, 0, w, h).data, cv = B.V.getImageData(0, 0, w, h).data, img = ctx.createImageData(w, h), d = img.data;
    var np = noiseMap('lit-p', n), nv = noiseMap('lit-v', n), K = o.hard || 3, lo = 0.5 / K, span = 1 - 1 / K, P = C.parse(PINK), V = C.parse(VIO);
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      var a = clamp((1 - cp[j] / 255 - lo - np[i] * span) * K + 0.5, 0, 1), b = clamp((1 - cv[j] / 255 - lo - nv[i] * span) * K + 0.5, 0, 1);
      d[j] = 255 * (1 - a + a * P[0] / 255) * (1 - b + b * V[0] / 255);
      d[j + 1] = 255 * (1 - a + a * P[1] / 255) * (1 - b + b * V[1] / 255);
      d[j + 2] = 255 * (1 - a + a * P[2] / 255) * (1 - b + b * V[2] / 255);
      d[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function litStage(S, key, paint, o) {
    function make(ctx, W, H) { var B = litOpen(W, H); paint(B); litPrint(B, ctx, o); }
    var url;
    if (key) url = canvasOnce(key, F.W, F.H, make).url;
    else { var c = document.createElement('canvas'); c.width = F.W; c.height = F.H; make(c.getContext('2d'), F.W, F.H); url = c.toDataURL('image/png'); }
    image(S, url, 0, 0, F.W, F.H);
  }
  function inkOf(ctx, bb, sp, ang) {
    if (typeof sp === 'number') return 'rgba(0,0,0,' + sp + ')';
    var g, st = sp;
    if (sp.r) { g = ctx.createRadialGradient(sp.r[0], sp.r[1], sp.r[2], sp.r[0], sp.r[1], sp.r[3]); st = sp.c; }
    else { var a = (ang == null ? LIGHT : ang) * RAD, lx = Math.cos(a), ly = Math.sin(a), k = (Math.abs(bb.w * lx) + Math.abs(bb.h * ly)) / 2, cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2; g = ctx.createLinearGradient(cx - lx * k, cy - ly * k, cx + lx * k, cy + ly * k); }
    st.forEach(function (c, i) { g.addColorStop(i / (st.length - 1), 'rgba(0,0,0,' + c + ')'); });
    return g;
  }
  function piece(B, pts, o) {
    o = o || {};
    var shape = pts.d ? pts : shapeOf(pts, o.smooth), path = new Path2D(shape.d), d = o.drop === false ? null : Object.assign({ dx: 4, dy: 6, blur: 10, a: 0.36 }, o.drop || {});
    B.V.save();
    if (d) { B.V.shadowColor = 'rgba(0,0,0,' + d.a + ')'; B.V.shadowBlur = d.blur; B.V.shadowOffsetX = d.dx; B.V.shadowOffsetY = d.dy; }
    B.V.fillStyle = '#fff'; B.V.fill(path); B.V.restore();
    B.P.fillStyle = '#fff'; B.P.fill(path);
    if (o.p) { B.P.fillStyle = inkOf(B.P, shape.bb, o.p, o.ang); B.P.fill(path); }
    if (o.v) { B.V.fillStyle = inkOf(B.V, shape.bb, o.v, o.ang); B.V.fill(path); }
    return shape;
  }
  function tint(B, plate, pts, sp, o) {
    o = o || {};
    var shape = pts.d ? pts : shapeOf(pts, o.smooth), x = B[plate];
    x.save(); if (o.blur) x.filter = 'blur(' + o.blur + 'px)';
    x.fillStyle = o.white ? 'rgba(255,255,255,' + sp + ')' : inkOf(x, shape.bb, sp, o.ang); x.fill(new Path2D(shape.d)); x.restore();
  }
  function wipe(B, pts, a, o) { tint(B, 'P', pts, a == null ? 1 : a, Object.assign({ white: true }, o || {})); tint(B, 'V', pts, a == null ? 1 : a, Object.assign({ white: true }, o || {})); }
  function stroke(B, plate, pts, w, a, o) {
    o = o || {}; var x = B[plate];
    x.save(); x.strokeStyle = o.white ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')'; x.lineWidth = w; x.lineCap = o.cap || 'round';
    x.stroke(new Path2D(o.smooth ? G.smooth(pts, !!o.close) : G.poly(pts, !!o.close))); x.restore();
  }
  function litPerson(B, o) {
    var f = o.fig || figure(o), H = f.H, hd = !!o.heard, sm = { dx: 3, dy: 5, blur: 6, a: 0.62 };
    var coat = hd ? { p: [0.86, 1], v: [0, 0.04, 0.42] } : { v: [0.76, 1], p: [0, 0.15, 0.65] };
    var arm = hd ? { p: [0.7, 0.94], v: [0, 0, 0.2] } : { v: [0.6, 0.9], p: [0, 0, 0.3] };          /* the near arm catches the light */
    var far = hd ? { p: 1, v: [0.28, 0.55] } : { v: 1, p: [0.45, 0.8] };
    var leg = hd ? { v: [0.7, 1], p: [0, 0.35] } : { v: [0.82, 1], p: [0.55, 1] }, legFar = hd ? { v: 1, p: [0.45, 0.75] } : { v: 1, p: 1 };
    var skin = { p: [0.42, 0.6] }, dark = { v: 1, p: [0.5, 1] };
    function pc(q, ink, extra) { return piece(B, q, Object.assign({ drop: sm }, ink, extra || {})); }
    function hand(c) { pc(ell(c[0], c[1], H * 0.027, H * 0.03, 0, 10), skin); }
    if (o.under) o.under(f, pc);
    if (!o.pocketB) { f.armB.forEach(function (q) { pc(q, far); }); hand(f.handB); }
    f.legB.forEach(function (q) { pc(q, legFar); }); pc(f.shoeB, dark, { smooth: false });
    f.legF.forEach(function (q) { pc(q, leg); }); pc(f.shoeF, dark, { smooth: false });
    pc(f.coat, coat); pc(f.neck, skin); pc(f.head, skin);
    f.hair.forEach(function (q) { pc(q, { v: [0.76, 1], p: [0, 0.6] }); });
    var er = f.hs * 0.045, ep = f.T([[0.23, -0.07]])[0];
    if (o.eye === 'shut') stroke(B, 'V', f.T(bez([0.15, -0.08], [0.19, -0.04], [0.25, -0.04], [0.29, -0.08], 6)), Math.max(2, f.hs * 0.03), 1);
    else { if (o.eye === 'wide') wipe(B, ell(ep[0], ep[1], er * 2.2, er * 2.2, 0, 12)); tint(B, 'V', ell(ep[0], ep[1], er * (o.eye === 'wide' ? 1.1 : 1), er * 1.15, 0, 10), 1); }
    if (o.scarf) { pc(f.T(capsule([-0.3, 0.5], [0.24, 0.6], 0.14, 0.13, 6)), dark); pc(capsule(f.T([[-0.26, 0.6]])[0], f.T([[-0.42 - (o.scarfSwing || 0), 1.7]])[0], H * 0.02, H * 0.024, 4), dark); }
    if (o.mid) o.mid(f, pc);
    if (!o.pocketF) { f.armF.forEach(function (q) { pc(q, arm); }); hand(f.handF); }
    else stroke(B, 'V', [f.P([0.05, -0.02]), f.P([0.085, 0.06])], 3.5, 0.7, { white: true });
    if (o.over) o.over(f, pc);
    return f;
  }
  function litGround(B, f, gy, kx, ky, a) {
    tint(B, 'V', uni(figPolys(f).map(function (q) { return q.map(function (p) { var h = gy - p[1]; return [p[0] + h * kx, gy + h * ky]; }); })), a, { blur: 6 });
  }
  function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }

  /* ================================================================ motion helper 1: a thing that rides a curve
     A curve given as a function, in stage units: at(u) -> [x, y]. onCurve gives the point, the unit tangent, the
     unit normal on the upper side, and the length of curve from u0 (so a wheel or a ball can turn by the right amount). */
  function onCurve(at, u, u0) {
    var e = 1e-3, a = at(u - e), b = at(u + e), tx = b[0] - a[0], ty = b[1] - a[1], n = Math.hypot(tx, ty) || 1, len = 0, N = 48, p = at(u0 == null ? u : u0), i, q;
    tx /= n; ty /= n;
    if (u0 != null) for (i = 1; i <= N; i++) { q = at(lerp(u0, u, i / N)); len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
    var nx = ty, ny = -tx; if (ny > 0) { nx = -nx; ny = -ny; }
    return { p: at(u), t: [tx, ty], n: [nx, ny], len: u0 != null && u < u0 ? -len : len };
  }
  /* motion helper 2: one thrown hop from A to B. f = 0..1 in the air. Gives the point and the direction of travel.
     x moves evenly and y follows a parabola, which is how a thrown thing moves, so it never looks eased. */
  function hop(A, B, f, lift) {
    var h = lift == null ? 40 + 0.18 * Math.hypot(B[0] - A[0], B[1] - A[1]) : lift;
    return { p: [lerp(A[0], B[0], f), lerp(A[1], B[1], f) - h * 4 * f * (1 - f)], v: [B[0] - A[0], B[1] - A[1] - h * 4 * (1 - 2 * f)] };
  }
  function hopPath(A, B, f1, lift, n) { var o = []; n = n || 20; for (var i = 0; i <= n; i++) o.push(hop(A, B, f1 * i / n, lift).p); return o; }

  /* ================================================================ shot 1: the loss ball
     L(w) = w * w, so L'(w) = 2w and one step is w - rate * 2w. Both balls start at W0 and take STEPS steps. */
  var W0 = -2.4, STEPS = 9, STEP_T = 0.8, T0 = 0.5, LOW = 0.15, HIGH = 0.92, BALL_R = 30;
  function iterates(rate) { var w = [W0]; for (var k = 0; k < STEPS; k++) w.push(w[k] - rate * 2 * w[k]); return w; }
  var WL = iterates(LOW), WH = iterates(HIGH);
  function valley(cx) {
    var by = 790, sx = 140, sy = 70;
    function at(w) { return [cx + w * sx, by - w * w * sy]; }
    /* where the centre of a ball of radius r sits when it rests on the curve at w */
    function rest(w, r) { var c = onCurve(at, w); return [c.p[0] + c.n[0] * (r + 9), c.p[1] + c.n[1] * (r + 9)]; }
    return { at: at, rest: rest, pts: G.fn(function (w) { return w * w; }, -2.72, 2.72, 64).map(function (q) { return at(q[0]); }) };
  }
  function ball(S, c, rx, ry, rot, spin, id) {
    ko(S, ell(c[0], c[1], rx + 5, ry + 5, rot, 30));
    sh(S, ell(c[0], c[1], rx, ry, rot, 30), 'p', { seed: id });
    var a = spin, k = 0.52;                                          /* a paper mark that turns with the ball */
    ko(S, ell(c[0] + rx * k * Math.cos(a), c[1] + ry * k * Math.sin(a), rx * 0.2, ry * 0.2, 0, 12));
  }
  function ghost(S, p) { sh(S, ell(p[0], p[1], 8, 8, 0, 12), 'p', { tex: null }); }
  function ballShot(S, c) {
    var L = F.look, t = (c.t - T0) / STEP_T, k = clamp(Math.floor(t), 0, STEPS - 1), u = t < 0 ? 0 : clamp(t - k, 0, 1), i;
    [[500, LOW, WL], [1420, HIGH, WH]].forEach(function (q, side) {
      var V = valley(q[0]), W = q[2], calm = side === 0, done = t < 0 ? 0 : k + (u >= 1 ? 1 : 0);
      ln(S, V.pts, 'v', 18, { amp: 0, seed: 'valley' + side });
      /* the trail: every place the ball has stood, and the way it came */
      if (calm) {
        var wNow = lerp(W[k], W[k + 1], F.filmEase(u / 0.85));
        if (t > 0) ln(S, G.fn(function (w) { return 0; }, W0, wNow, 24).map(function (z) { return V.rest(z[0], BALL_R); }), 'p', 5, { amp: 0, tex: null });
        for (i = 0; i <= done; i++) ghost(S, V.rest(W[i], BALL_R));
        var o = onCurve(V.at, wNow, W0), cc = V.rest(wNow, BALL_R);
        ball(S, cc, BALL_R, BALL_R, 0, o.len / BALL_R - 1.2, 'ball0');
      } else {
        var A = V.rest(W[k], BALL_R), B = V.rest(W[k + 1], BALL_R), FLY = 0.78, f = clamp(u / FLY, 0, 1);
        for (i = 0; i < k; i++) ln(S, hopPath(V.rest(W[i], BALL_R), V.rest(W[i + 1], BALL_R), 1), 'p', 4, { amp: 0, tex: null });
        if (t > 0) ln(S, hopPath(A, B, f), 'p', 4, { amp: 0, tex: null });
        for (i = 0; i <= done; i++) ghost(S, V.rest(W[i], BALL_R));
        if (t <= 0) ball(S, A, BALL_R, BALL_R, 0, -1.2, 'ball1');
        else if (f < 1) {                                            /* in the air: a little long in the direction of travel */
          var h = hop(A, B, f), st = 0.1 * Math.sin(Math.PI * f);
          ball(S, h.p, BALL_R * (1 + st), BALL_R * (1 - st), Math.atan2(h.v[1], h.v[0]) / RAD, t * 5, 'ball1');
        } else {                                                     /* landed: pressed flat against the wall, then round again */
          var d = (u - FLY) / (1 - FLY), sq = 0.3 * Math.sin(Math.PI * Math.min(1, d * 1.15)), on = onCurve(V.at, W[k + 1]);
          ball(S, [B[0] - on.n[0] * BALL_R * sq, B[1] - on.n[1] * BALL_R * sq], BALL_R * (1 + sq), BALL_R * (1 - sq), Math.atan2(on.t[1], on.t[0]) / RAD, (k + 1) * 5 * FLY, 'ball1');
        }
      }
      L.label(S, 'rate', q[0] - 150, 935, { size: 50 });
      L.num(S, fmt(q[1], 2), q[0] + 70, 935, { size: 130, color: calm ? 'a2' : 'a1' });
    });
  }

  /* ================================================================ motion helper 3: a walk
     gait(n, u) = the pose in step n (0-based) at u = 0..1 of that step. A step starts when a foot is put down.
     The leg on the ground swings from +a (ahead) to -a (behind); the other leg swings forward with a bent knee.
     Arms swing against the legs. The first step starts from standing and the last one ends standing (a = 0 there),
     and the pose at the end of a step is the pose at the start of the next, with the legs swapped. */
  var WALK = { H: 520, N: 7, A: 25, STEP_T: 0.56, T0: 0.4, X0: 330, GY: 850 };
  function gait(n, u) {
    var Wk = WALK, a0 = n <= 0 ? 0 : Wk.A, a1 = n >= Wk.N - 1 ? 0 : Wk.A, e = (1 - Math.cos(Math.PI * u)) / 2, amp = (a0 + a1) / (2 * Wk.A);
    var st = [lerp(a0, -a1, e), -(4 + 15 * (a1 / Wk.A) * u * u * u)];
    var sw = [lerp(-a0, a1, e), -(4 + 15 * (a0 / Wk.A) * Math.pow(1 - u, 3) + 52 * amp * Math.pow(Math.sin(Math.PI * u), 1.3))];
    var nearDown = n % 2 === 0, legF = nearDown ? st : sw, legB = nearDown ? sw : st;
    return { legF: legF, legB: legB, armF: [-0.8 * legF[0] + 3, 14 + 0.5 * Math.abs(legF[0])], armB: [-0.8 * legB[0] - 3, 12 + 0.5 * Math.abs(legB[0])],
      lean: 1.5 + 2.5 * amp, head: -1.5 * amp, down: nearDown ? 1 : 0, scarfSwing: 0.1 * amp * Math.sin(Math.PI * u) };
  }
  function walker(n, u, x) { return figure(Object.assign({ x: x, y: WALK.GY, h: WALK.H, hair: 'bob', hem: 0.19 }, gait(n, u))); }
  /* where each foot is put down: the stance foot of step n stands at PLANT[n] for the whole step */
  var PLANT = (function () {
    var X = [WALK.X0];
    for (var n = 0; n < WALK.N; n++) { var g = gait(n, 1), f = walker(n, 1, 0); X.push(X[n] + f.feet[1 - g.down][0] - f.feet[g.down][0]); }
    return X;
  })();
  function walkShot(S, c) {
    var Wk = WALK, t = (c.t - Wk.T0) / Wk.STEP_T, n = clamp(Math.floor(t), 0, Wk.N - 1), u = clamp(t - n, 0, 1), GY = Wk.GY, i;
    if (t < 0) { n = 0; u = 0; }
    litStage(S, null, function (B) {
      var solid = { v: [0.74, 1], p: [0, 0.35] }, soft = { dx: 6, dy: 9, blur: 14, a: 0.34 };
      /* the fixed ground: a lamp behind with its light, the stop ahead */
      tint(B, 'P', [[236, 196], [290, 200], [700, GY], [-10, GY]], [0.3, 0.12, 0.03], { ang: 90, blur: 22, smooth: false });
      tint(B, 'P', ell(350, GY + 30, 400, 34, 0, 40), 0.26, { blur: 16 });
      piece(B, rect(144, 250, 12, GY - 250), Object.assign({ smooth: false, drop: soft }, solid));
      piece(B, rect(137, GY - 70, 26, 70), Object.assign({ smooth: false, drop: soft }, solid));
      stroke(B, 'V', bez([150, 256], [150, 180], [190, 168], [246, 176], 14), 11, 1);
      piece(B, [[234, 170], [300, 178], [290, 200], [234, 196]], Object.assign({ smooth: false, drop: false }, solid));
      tint(B, 'P', [[240, 197], [290, 201], [288, 208], [240, 204]], 1, { smooth: false });
      piece(B, rect(1765, 262, 10, GY - 262), Object.assign({ smooth: false, drop: soft }, solid));
      piece(B, ringShape(1770, 232, 38, 52, 40), Object.assign({ drop: soft }, solid));
      piece(B, rect(1744, 224, 52, 16), Object.assign({ smooth: false, drop: false }, solid));
      piece(B, rect(80, GY, 1760, 7), { v: 1, drop: false, smooth: false });
      /* the foot marks: one for every foot already put down. They do not move, and neither does the foot on them. */
      for (i = 0; i <= n; i++) tint(B, 'P', rect(PLANT[i] - 6, GY + 22, 62, 9), 1, { smooth: false });
      var g = gait(n, u), x = PLANT[n] - walker(n, u, 0).feet[g.down][0], f = walker(n, u, x);
      litGround(B, f, GY + 5, 0.26, 0.1, 0.32);
      litPerson(B, { fig: f, heard: 1, scarf: 1, scarfSwing: g.scarfSwing });
    });
  }

  F.film({ id: 'motion-probe', name: 'motion probe', voice: 'af_heart', allow: ['noLean', 'filmSize', 'firstCard', 'offCentre', 'tooSmall', 'noFocus'],
    shots: [
      { id: 'ball', min: T0 + STEPS * STEP_T + 0.5, say: 'A small rate rolls down. A big rate bounces.', draw: ballShot },
      { id: 'walk', min: WALK.T0 + WALK.N * WALK.STEP_T + 0.6, say: 'One foot stays put while the other swings.', draw: walkShot }
    ] });
})();
