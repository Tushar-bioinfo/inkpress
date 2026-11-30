/* specimen: the Visual Style Specimen for the opt-in `adv` style. A probe, not kit code.

   Eleven stills on the real 1920 x 1080 Overprint stage. Nothing in plugin-fable/ is changed: every drawing
   helper the stills need is written here, as a sketch of the `adv` primitives the kit could grow next.

     01..03  H&E histology and colour deconvolution      register A, B, C
     04..06  InstanSeg: touching nuclei, pixels to seeds register A, B, C
     07..09  People: word of mouth in a queue            register A, B, C
     10      palette decision plate                      2 inks | 2 inks + a spot | by topic
     11      transition decision plate                   hard cut | match cut

   Registers:  A = editorial riso poster (cut paper, flat plates, hard misregistration)
               B = layered motion graphic (props, a loupe, flat plates with a little halftone shade, short cast shadows)
               C = hybrid (a deterministic <canvas> image as a grain plate, crisp vectors on top)

   Rules kept: two inks on paper (still 10 alone tries more), names and numbers only on screen, one centred
   subject, every count computed here, every random choice seeded (Fable.rng / Fable.hash only). */
(function () {
  'use strict';
  var F = Fable, G = F.geo, C = F.color;
  var PAPER = '#F1EBDD', PINK = '#FF4F8B', VIO = '#3D2DA8', MIS = [6, 5];
  var KO = '#EAE4D6';                    /* the paper as it prints (paper colour x tooth light), for knockouts */
  /* Register B, second pass (owner: "a bit less of half tone & slight reduction on offset").
     MISB = the plate offset inside register B (the kit's is [6, 5]); DROP = how far a cast shadow falls, as a share
     of the first pass. The screen rule for B: a screen shades a form or casts a shadow. It is never the ground. */
  var MISB = [4, 3], DROP = 0.6;
  var TAU = Math.PI * 2, RAD = Math.PI / 180;

  /* ================================================================ numbers and points */
  function R(seed) { return F.rng(F.hash(String(seed))); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function mv(pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
  /* place unit-space points on the stage: scale, turn (degrees, clockwise on screen), optional mirror, move */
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
  /* an organic closed outline: radius noise by angle, seeded */
  function blob(cx, cy, r, seed, o) {
    o = o || {};
    var n = o.n || 14, jit = o.jit == null ? 0.16 : o.jit, rr = R(seed), out = [], rot = (o.rot || 0) * RAD, sx = o.sx || 1, sy = o.sy || 1;
    for (var i = 0; i < n; i++) {
      var a = TAU * i / n, k = r * (1 + jit * (rr() * 2 - 1)), x = k * sx * Math.cos(a), y = k * sy * Math.sin(a);
      out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
    }
    return out;
  }
  /* a circle cut by hand: a many-sided polygon, each corner a little off true */
  function cutCircle(cx, cy, r, seed, n, jit) {
    n = n || 40; jit = jit == null ? 0.012 : jit; var rr = R(seed), o = [];
    for (var i = 0; i < n; i++) { var a = TAU * (i + (rr() - 0.5) * 0.5) / n, k = r * (1 + (rr() - 0.5) * 2 * jit); o.push([cx + k * Math.cos(a), cy + k * Math.sin(a)]); }
    return o;
  }
  function bez(p0, p1, p2, p3, n) {
    var o = []; n = n || 16;
    for (var i = 0; i <= n; i++) { var t = i / n, m = 1 - t; o.push([m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0], m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]]); }
    return o;
  }
  /* a tapered limb: a round-ended shape from a (radius ra) to b (radius rb) */
  function capsule(a, b, ra, rb, n) {
    n = n || 8; var th = Math.atan2(b[1] - a[1], b[0] - a[0]), o = [], i, t;
    for (i = 0; i <= n; i++) { t = th + Math.PI / 2 + Math.PI * i / n; o.push([a[0] + ra * Math.cos(t), a[1] + ra * Math.sin(t)]); }
    for (i = 0; i <= n; i++) { t = th - Math.PI / 2 + Math.PI * i / n; o.push([b[0] + rb * Math.cos(t), b[1] + rb * Math.sin(t)]); }
    return o;
  }
  function inPoly(p, poly) {
    var x = p[0], y = p[1], inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function centroid(pts) { var x = 0, y = 0; pts.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / pts.length, y / pts.length]; }
  function dOf(pts, smooth) { return smooth === false ? G.poly(pts, true) : G.smooth(pts, true); }

  /* ================================================================ inks and plates
     An ink = one plate: its colour, its grain (a texture recipe per plate, so plates never merge into one group),
     its blend and its screen angle. `p` and `v` are the two Overprint inks. Still 10 adds spot inks. */
  function grain(seed) { return { flat: { freq: 1.35, oct: 2, gain: 3.2, bias: 2.95, disp: 0.55, seed: seed }, dot: { freq: 1.1, oct: 1, gain: 2.2, bias: 2.2, disp: 0.45, seed: seed } }; }
  function mkInk(hex, angle, seed, blend) { var g = grain(seed); return { color: hex, tex: g.flat, dot: g.dot, blend: blend || 'multiply', angle: angle }; }
  var OVERPRINT = {
    p: { color: PINK, tex: 'inkP', dot: 'dotP', blend: 'darken', angle: 67 },
    v: { color: VIO, tex: 'inkV', dot: 'dotV', blend: 'multiply', angle: 22 }
  };
  var PAL = OVERPRINT, LAYER = 0, UID = 0;
  function withPal(pal, fn) { var prev = PAL; PAL = pal; try { return fn(); } finally { PAL = prev; } }
  /* the fill for an ink: flat plate, or a halftone when o.tone < 1 (o.ramp = { dir, from, to } grades the dots) */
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
  /* one screen per plate across the whole page (same idea as the kit's own lattice) */
  function onLattice(bb, sp) {
    var a = sp.angle * RAD, cs = Math.cos(a), sn = Math.sin(a), p = sp.pitch;
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, u = Math.round((cx * cs + cy * sn) / p) * p, v = Math.round((-cx * sn + cy * cs) / p) * p;
    var nx = u * cs - v * sn, ny = u * sn + v * cs, gx = Math.abs(nx - cx) + p, gy = Math.abs(ny - cy) + p;
    return { x: nx - bb.w / 2 - gx, y: ny - bb.h / 2 - gy, w: bb.w + 2 * gx, h: bb.h + 2 * gy };
  }
  /* paint a closed shape (points, or { d, bb }) in an ink. o: tone, ramp, pitch, smooth: false = straight cut */
  function sh(S, pts, ink, o) {
    o = o || {};
    var shape = pts.d ? pts : { d: dOf(pts, o.smooth), bb: G.bbox(pts) }, sp = spec(ink, o);
    S.fill({ d: shape.d, bb: sp.kind === 'halftone' ? onLattice(shape.bb, sp) : shape.bb }, sp, { seed: o.seed });
    return shape;
  }
  function ko(S, pts, o) { return sh(S, pts, 'k', o); }
  /* a stroke in an ink. o.ribbon = a tapered brush stroke (taper 0..1) */
  function ln(S, pts, ink, w, o) {
    o = o || {};
    var k = ink === 'k' ? { color: KO, tex: null, blend: 'normal' } : PAL[ink];
    S.stroke(pts, { pen: { w: w, amp: o.amp == null ? 0.3 : o.amp, freq: 0.45, tex: o.tex === null ? null : k.tex, blend: LAYER ? 'normal' : k.blend, cap: o.cap || 'round', color: k.color,
      ribbon: !!o.ribbon, taper: o.taper == null ? 0.85 : o.taper, taperLen: o.taperLen || 40, pressure: o.pressure || 0, step: o.step || 10 },
      color: k.color, close: !!o.close, dash: o.dash, seed: o.seed, lint: false, anchor: o.anchor });
  }
  /* a plate group: everything drawn inside prints as one plate, cut to a clip shape */
  function clipDef(S, id, d) { S.defs.insertAdjacentHTML('beforeend', '<clipPath id="' + id + '" clipPathUnits="userSpaceOnUse"><path d="' + d + '"/></clipPath>'); return id; }
  function layer(S, ink, clipId, fn) {
    var g = S.push({ blend: ink === 'k' ? null : PAL[ink].blend });
    if (clipId) g.setAttribute('clip-path', 'url(#' + clipId + ')');
    LAYER++;
    try { fn(); } finally { LAYER--; S.pop(); }
  }
  /* a screen whose dot size follows a function: fn(x, y) -> coverage 0..1. This is how a form gets its light and
     shade in one ink: a sphere, a soft cast shadow, a glow, a photo. */
  function dots(S, shape, ink, fn, o) {
    o = o || {};
    var k = ink === 'k' ? { color: KO, angle: 45, dot: null, blend: null } : PAL[ink], p = o.pitch || 12, a = k.angle * RAD, cs = Math.cos(a), sn = Math.sin(a), bb = shape.bb, d = '';
    var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2, rad = Math.hypot(bb.w, bb.h) / 2 + p;
    var u0 = Math.round((cx * cs + cy * sn) / p), v0 = Math.round((-cx * sn + cy * cs) / p), n = Math.ceil(rad / p);
    for (var i = -n; i <= n; i++) for (var j = -n; j <= n; j++) {
      var u = (u0 + i) * p, v = (v0 + j) * p, x = u * cs - v * sn, y = u * sn + v * cs;
      if (x < bb.x - p || x > bb.x + bb.w + p || y < bb.y - p || y > bb.y + bb.h + p) continue;
      var t = fn(x, y);
      if (!(t > 0.012)) continue;
      var r = p * Math.sqrt(Math.min(0.96, t) / Math.PI);
      if (r < 0.45) continue;
      d += 'M' + (x - r).toFixed(1) + ' ' + y.toFixed(1) + 'a' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 1 0 ' + (2 * r).toFixed(2) + ' 0a' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 1 0 ' + (-2 * r).toFixed(2) + ' 0';
    }
    if (!d) return;
    var id = clipDef(S, (o.id || 'dt') + (UID++), shape.d);
    S.raw('<g clip-path="url(#' + id + ')"><path d="' + d + '" fill="' + k.color + '"/></g>', { blend: LAYER ? null : k.blend, tex: o.tex === null ? null : k.dot, bb: bb });
  }
  function shapeOf(pts, smooth) { return { d: dOf(pts, smooth), bb: G.bbox(pts) }; }
  /* a flat ring (annulus) as one shape with a hole */
  function ringShape(cx, cy, r0, r1, n) { var o = ell(cx, cy, r1, r1, 0, n || 72); return { d: G.poly(o, true) + G.poly(ell(cx, cy, r0, r0, 0, n || 72).reverse(), true), bb: G.bbox(o) }; }
  function many(list, smooth) { var all = []; return { d: list.map(function (q) { all = all.concat(q); return dOf(q, smooth); }).join(''), bb: G.bbox(all) }; }
  /* a soft cast shadow under a shape: violet dots that fade with distance from the shape's own centre line */
  function castShadow(S, pts, dx, dy, tone, o) {
    o = o || {};
    var q = mv(pts, dx, dy), bb = G.bbox(q), fade = o.fade == null ? 0 : o.fade;
    dots(S, shapeOf(q, o.smooth), 'v', function (x, y) { return tone * (1 - fade * clamp((y - bb.y) / Math.max(1, bb.h), 0, 1)); }, { pitch: o.pitch || 9, tex: null });
  }

  /* ================================================================ canvas plates (register C)
     A canvas is drawn once per page load (seeded, so it is the same picture every time) and kept as a PNG data URL. */
  var CV = {};
  function canvasOnce(key, w, h, fn) {
    if (!CV[key]) { var c = document.createElement('canvas'); c.width = w; c.height = h; var out = fn(c.getContext('2d', { willReadFrequently: true }), w, h, c); CV[key] = { url: c.toDataURL('image/png'), data: out || null }; }
    return CV[key];
  }
  function image(S, url, x, y, w, h, o) {
    o = o || {};
    S.raw('<image href="' + url + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" preserveAspectRatio="none"' + (o.clip ? ' clip-path="url(#' + o.clip + ')"' : '') + '/>', { blend: o.blend || 'multiply', bb: { x: x, y: y, w: w, h: h } });
  }
  /* seeded value noise on a grid, for canvas grain and soft variation */
  function noise2(seed) {
    var r = R(seed), N = 64, tab = new Float32Array(N * N);
    for (var i = 0; i < N * N; i++) tab[i] = r();
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      function at(a, b) { return tab[((b % N + N) % N) * N + ((a % N + N) % N)]; }
      return lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
    };
  }
  /* Two coverage maps (0..1 per pixel, one per ink) -> one RGBA image printed the Overprint way.
     Each plate is screened as riso "grain touch" (a soft stochastic screen), then the inks multiply:
     pixel = white x pink^covP x violet^covV. Beer-Lambert, with the two inks as the two stains. */
  function printPlates(ctx, w, h, covP, covV, o) {
    o = o || {};
    var img = ctx.createImageData(w, h), d = img.data, rp = R((o.seed || 'pp') + 'p'), rv = R((o.seed || 'pp') + 'v'), K = o.hard == null ? 2.6 : o.hard;
    var P = C.parse(PINK), V = C.parse(VIO), i, n = w * h;
    for (i = 0; i < n; i++) {
      var a = covP ? clamp((covP[i] - rp()) * K + 0.5, 0, 1) * Math.min(1, covP[i] * 6) : 0;
      var b = covV ? clamp((covV[i] - rv()) * K + 0.5, 0, 1) * Math.min(1, covV[i] * 6) : 0;
      for (var c = 0; c < 3; c++) d[i * 4 + c] = 255 * (1 - a + a * P[c] / 255) * (1 - b + b * V[c] / 255);
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  /* read a drawn canvas as one coverage map: 1 where it is black, 0 where it is white */
  function coverOf(ctx, w, h) {
    var d = ctx.getImageData(0, 0, w, h).data, out = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) out[i] = 1 - d[i * 4] / 255;
    return out;
  }

  var SHOTS = [];
  function shot(id, say, draw) { SHOTS.push({ id: id, say: say, draw: draw }); }

  /* ================================================================ TOPIC 1: H&E and colour deconvolution
     One toy tissue for all three registers: a gland (a ring of tall cells around a lumen, each with a nucleus
     at its base) in a bed of stroma (fibres and thin fibroblast nuclei). Unit space: gland radius about 1.
     In Overprint the lesson is already in the press: eosin is the pink plate, hematoxylin is the violet plate. */
  function glandModel(seed, n, o) {
    o = o || {};
    var r = R(seed), wts = [], tot = 0, i, ph = r() * TAU, ecc = o.ecc == null ? 0.1 : o.ecc, lum = o.lumen || 0.36, cells = [];
    for (i = 0; i < n; i++) { var w = 0.8 + r() * 0.5; wts.push(w); tot += w; }
    function rout(t) { return 1 - ecc + ecc * Math.cos(2 * (t - ph)) + 0.025 * Math.sin(5 * t + ph); }
    function rin(t) { return lum * (1 + 0.2 * Math.cos(3 * (t + ph)) + 0.08 * Math.sin(5 * t)); }
    var a = r() * TAU, gap = o.gap == null ? 0.014 : o.gap, K = 9;
    for (i = 0; i < n; i++) {
      var a0 = a, a1 = a + TAU * wts[i] / tot, poly = [], k, t, u, rad;
      a = a1;
      for (k = 0; k <= K; k++) { u = k / K; t = lerp(a0 + gap / rin(a0), a1 - gap / rin(a1), u); rad = rin(t) - 0.05 * Math.sin(Math.PI * u); poly.push([rad * Math.cos(t), rad * Math.sin(t)]); }
      for (k = K; k >= 0; k--) { u = k / K; t = lerp(a0 + gap / rout(a0), a1 - gap / rout(a1), u); rad = rout(t) + 0.03 * Math.sin(Math.PI * u); poly.push([rad * Math.cos(t), rad * Math.sin(t)]); }
      var am = (a0 + a1) / 2, hgt = rout(am) - rin(am), rc = rin(am) + (0.63 + 0.16 * (r() - 0.5)) * hgt;
      cells.push({ poly: poly, a0: a0, a1: a1, mid: am, h: hgt,
        nuc: { x: rc * Math.cos(am), y: rc * Math.sin(am), rr: 0.2 * hgt * (0.9 + 0.3 * r()), rt: Math.min(0.4 * (a1 - a0) * rc, 0.12), rot: am / RAD } });
    }
    var outer = [], lumen = [];
    for (i = 0; i < 48; i++) { t = TAU * i / 48; outer.push([(rout(t) + 0.05) * Math.cos(t), (rout(t) + 0.05) * Math.sin(t)]); lumen.push([(rin(t) - 0.03) * Math.cos(t), (rin(t) - 0.03) * Math.sin(t)]); }
    return { cells: cells, outer: outer, lumen: lumen, rin: rin, rout: rout };
  }
  /* the tissue: one hero gland at the middle, two neighbours partly in view, stroma around them */
  function makeTissue(defs, seed, ext, nFibro) {
    var glands = defs.map(function (d, i) { return { m: glandModel(seed + '-g' + i, d[3], { ecc: d[4], lumen: d[5] }), x: d[0], y: d[1], s: d[2], rot: d[6] || 0 }; });
    var r = R(seed + '-stroma'), fibro = [], fibres = [], i;
    function nearest(x, y) { return glands.reduce(function (b, g) { return Math.hypot(x - g.x, y - g.y) / g.s < Math.hypot(x - b.x, y - b.y) / b.s ? g : b; }); }
    function free(x, y, pad) { return glands.every(function (g) { return Math.hypot(x - g.x, y - g.y) > g.s * (1.06 + pad); }); }
    for (i = 0; i < 40 * nFibro && fibro.length < nFibro; i++) {
      var x = ext[0] + r() * (ext[2] - ext[0]), y = ext[1] + r() * (ext[3] - ext[1]);
      if (!free(x, y, 0.1) || fibro.some(function (f) { return Math.hypot(f.x - x, f.y - y) < 0.3; })) continue;
      var gn = nearest(x, y);                                    /* a fibroblast lies along the fibres, which wrap the nearest gland */
      fibro.push({ x: x, y: y, rot: Math.atan2(y - gn.y, x - gn.x) / RAD + 90 + (r() - 0.5) * 30, len: 0.1 + r() * 0.07 });
    }
    /* fibres: arcs that wrap each gland; only the stretches that lie in that gland's own territory are kept */
    glands.forEach(function (g0) {
      [1.2, 1.36, 1.52, 1.7, 1.9].forEach(function (k, ki) {
        var n = 3 + ki, a0 = r() * TAU;
        for (var j = 0; j < n; j++) {
          var s0 = a0 + TAU * j / n, span = TAU / n * (0.45 + r() * 0.35), run = [];
          for (var q = 0; q <= 16; q++) {
            var t = s0 + span * q / 16, pt = [g0.x + g0.s * k * Math.cos(t), g0.y + g0.s * k * Math.sin(t)];
            var own = Math.hypot(pt[0] - g0.x, pt[1] - g0.y) / g0.s, ok = glands.every(function (g) { return g === g0 || Math.hypot(pt[0] - g.x, pt[1] - g.y) / g.s > own + 0.12; });
            if (ok) run.push(pt); else { if (run.length > 5) fibres.push(run); run = []; }
          }
          if (run.length > 5) fibres.push(run);
        }
      });
    });
    return { glands: glands, fibro: fibro, fibres: fibres, nearest: nearest, free: free };
  }
  /* [x, y, size, cells, eccentricity, lumen, turn]: one hero gland at the middle, two neighbours partly in view */
  var TISSUE = makeTissue([[0, 0, 1, 15, 0.07, 0.36, 0], [-1.72, -1.18, 0.78, 12, 0.16, 0.3, 40], [1.58, 1.36, 0.7, 11, 0.14, 0.42, 200]], 'he', [-2.2, -2.2, 2.2, 2.2], 34);
  function gPts(g, pts, cx, cy, s) { return place(place(pts, g.x, g.y, g.s, g.rot), cx, cy, s, 0); }
  function nucPts(g, nu, cx, cy, s, grow) {
    var k = grow || 1, c = place([[nu.x, nu.y]], g.x, g.y, g.s, g.rot)[0];
    return ell(cx + c[0] * s, cy + c[1] * s, nu.rr * g.s * s * k, nu.rt * g.s * s * k, nu.rot + g.rot, 22);
  }
  function fibroPts(f, cx, cy, s) { return ell(cx + f.x * s, cy + f.y * s, f.len * s, f.len * s * 0.26, f.rot, 16); }
  /* the stroma as one shape: a field (its edge) with a hole for every gland, so glands sit on clean paper */
  function stromaShape(edge, cx, cy, s, smooth) {
    var d = dOf(edge, smooth);
    TISSUE.glands.forEach(function (g) { d += dOf(gPts(g, g.m.outer, cx, cy, s).slice().reverse(), true); });
    return { d: d, bb: G.bbox(edge) };
  }

  /* ---------------------------------------------------------------- 01  H&E, register A: editorial poster
     Three cut-paper discs of the same tissue: the pink plate alone, both plates in register, the violet plate alone. */
  shot('he-a', 'Two stains, so two plates: pull them apart.', function (S) {
    var L = F.look;
    function disc(id, cx, cy, rad, s, mode) {
      var edge = cutCircle(cx, cy, rad, id, 44, 0.008), clip = clipDef(S, id, G.poly(edge, true));
      ko(S, cutCircle(cx, cy, rad + 16, id + 'k', 44, 0.008), { smooth: false });
      if (mode !== 'h') layer(S, 'p', clip, function () {
        var ox = mode === 'both' ? MIS[0] : 0, oy = mode === 'both' ? MIS[1] : 0;
        sh(S, stromaShape(mv(edge, ox, oy), cx + ox, cy + oy, s, false), 'p', { tone: 0.13, pitch: 8 });
        TISSUE.fibres.forEach(function (f, i) { ln(S, mv(place(f, cx, cy, s), ox, oy), 'p', s * 0.026, { ribbon: true, taper: 1, taperLen: s * 0.45, amp: 0, seed: id + 'f' + i }); });
        TISSUE.glands.forEach(function (g) { g.m.cells.forEach(function (c) { sh(S, mv(gPts(g, c.poly, cx, cy, s), ox, oy), 'p', { smooth: false }); }); });
      });
      if (mode === 'e') layer(S, 'k', clip, function () {          /* the eosin plate has holes where the nuclei sit */
        TISSUE.glands.forEach(function (g) { g.m.cells.forEach(function (c) { ko(S, nucPts(g, c.nuc, cx, cy, s, 0.92)); }); });
      });
      if (mode === 'h') sh(S, edge, 'v', { tone: 0.07, smooth: false, pitch: 8 });
      if (mode !== 'e') layer(S, 'v', clip, function () {
        TISSUE.glands.forEach(function (g) { g.m.cells.forEach(function (c) { sh(S, nucPts(g, c.nuc, cx, cy, s), 'v'); }); });
        TISSUE.fibro.forEach(function (f) { sh(S, fibroPts(f, cx, cy, s), 'v'); });
      });
    }
    disc('hea-e', 440, 420, 290, 178, 'e');
    disc('hea-h', 1480, 660, 290, 178, 'h');
    disc('hea-c', 960, 540, 400, 246, 'both');
    L.num(S, 'E', 236, 872, { size: 250, color: 'a1' });
    L.num(S, 'H', 1690, 206, { size: 250 });
  });

  /* ---------------------------------------------------------------- 02  H&E, register B: layered motion graphic
     A loupe over a glass slide; two colour filters swing out on arms, each passing one stain. Halftone gives the
     light and shade: cast shadows, a glow behind the glass, dots that darken each cell toward its base. */
  function lensTissue(S, id, cx, cy, rad, s, mode) {
    var edge = ell(cx, cy, rad, rad, 0, 72), clip = clipDef(S, id, G.poly(edge, true)), all = [];
    TISSUE.glands.forEach(function (g) { g.m.cells.forEach(function (c) { all.push({ g: g, c: c, poly: gPts(g, c.poly, cx, cy, s) }); }); });
    ko(S, edge, { smooth: false });
    if (mode !== 'h') layer(S, 'p', clip, function () {
      var nz = noise2(id + 'n');
      dots(S, stromaShape(edge, cx, cy, s, false), 'p', function (x, y) { return 0.03 + 0.07 * nz(x / 70, y / 70); }, { pitch: 8 });
      TISSUE.fibres.forEach(function (f, i) { ln(S, place(f, cx, cy, s), 'p', s * 0.03, { ribbon: true, taper: 1, taperLen: s * 0.45, amp: 0, seed: id + 'f' + i }); });
      all.forEach(function (q) { sh(S, q.poly, 'p'); });
    });
    if (mode !== 'h') {
      /* the cell fades to paper toward the lumen (a soft apical end), and the nucleus is cut out of the pink plate */
      layer(S, 'k', clip, function () {
        all.forEach(function (q) {
          var g = q.g, o0 = place([[g.x, g.y]], cx, cy, s)[0];
          dots(S, shapeOf(q.poly), 'k', function (x, y) {
            var rr = Math.hypot(x - o0[0], y - o0[1]) / (g.s * s), t = Math.atan2(y - o0[1], x - o0[0]) - g.rot * RAD, u = (rr - g.m.rin(t)) / (g.m.rout(t) - g.m.rin(t));
            return 0.5 * (1 - smooth01(u / 0.42));
          }, { pitch: 7 });
          ko(S, nucPts(g, q.c.nuc, cx, cy, s, mode === 'e' ? 0.94 : 1.04));
        });
      });
    }
    if (mode === 'both') layer(S, 'p', clip, function () {       /* chromatin: pink clumps that the violet nucleus turns plum */
      all.forEach(function (q, i) {
        var r = R(id + 'ch' + i), c = centroid(nucPts(q.g, q.c.nuc, cx, cy, s)), k = q.c.nuc.rr * q.g.s * s;
        for (var j = 0; j < 4; j++) sh(S, blob(c[0] + (r() - 0.5) * k * 1.1, c[1] + (r() - 0.5) * k * 1.1, k * (0.2 + r() * 0.16), id + i + 'c' + j, { n: 7, jit: 0.3 }), 'p');
      });
    });
    if (mode !== 'e') layer(S, 'v', clip, function () {
      if (mode === 'both') all.forEach(function (q) {              /* shade: dots darken each cell toward its base, away from the light */
        var g = q.g, o0 = place([[g.x, g.y]], cx, cy, s)[0];
        dots(S, shapeOf(q.poly), 'v', function (x, y) {
          var rr = Math.hypot(x - o0[0], y - o0[1]) / (g.s * s), t = Math.atan2(y - o0[1], x - o0[0]) - g.rot * RAD, u = (rr - g.m.rin(t)) / (g.m.rout(t) - g.m.rin(t));
          var lit = 0.5 + 0.5 * Math.cos(Math.atan2(y - o0[1], x - o0[0]) - 0.9);
          return 0.2 * Math.pow(clamp(u, 0, 1), 1.6) * (0.35 + 0.65 * lit);
        }, { pitch: 7 });
      });
      all.forEach(function (q) { sh(S, nucPts(q.g, q.c.nuc, cx, cy, s), 'v'); });
      TISSUE.fibro.forEach(function (f) { sh(S, fibroPts(f, cx, cy, s), 'v'); });
      if (mode === 'h') dots(S, { d: G.poly(edge, true), bb: G.bbox(edge) }, 'v', function () { return 0.03; }, { pitch: 8 });
    });
    if (mode !== 'e') layer(S, 'k', clip, function () {            /* a small light on each nucleus */
      all.forEach(function (q) {
        var nu = q.c.nuc, c = centroid(nucPts(q.g, nu, cx, cy, s)), k = nu.rr * q.g.s * s;
        ko(S, ell(c[0] - k * 0.34, c[1] - k * 0.4, k * 0.2, k * 0.11, -35, 10), { alpha: 0.75 });
      });
    });
    layer(S, 'k', clip, function () {                              /* glare on the glass */
      var w = rad * 0.2;
      [[-0.5, w], [-0.2, w * 0.36]].forEach(function (q) {
        var x0 = cx + q[0] * rad;
        ko(S, [[x0 - rad, cy + rad], [x0 - rad + q[1], cy + rad], [x0 + rad + q[1], cy - rad], [x0 + rad, cy - rad]], { smooth: false, alpha: 0.14 });
      });
    });
    return clip;
  }
  function lensRing(S, cx, cy, r0, r1, ink) {
    if (ink === 'v') sh(S, ringShape(cx + MISB[0], cy + MISB[1], r0, r1), 'p');     /* the pink plate under the violet ring: a plum ring with a pink edge */
    sh(S, ringShape(cx, cy, r0, r1), ink);
    ln(S, arcP(cx, cy, (r0 + r1) / 2 - (r1 - r0) * 0.12, -2.75, -1.7, 20), 'k', Math.max(3, (r1 - r0) * 0.2), { tex: null, amp: 0 });
  }
  /* a hero letter for register B: the same two plates as the kit's L.num, set at the smaller B offset. The pink
     letter keeps the kit's violet screen: pink alone on paper is 2.6:1, and the check fails it as unreadable. */
  function numB(S, text, x, y, size, ink) {
    var base = { role: 'num', size: size, anchor: 'middle', baseline: 'middle' }, fill = 'a2';
    if (ink === 'p') {
      if (!S.defs.querySelector('#advb-ht')) S.defs.insertAdjacentHTML('beforeend', '<pattern id="advb-ht" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(22)"><circle cx="4" cy="4" r="' + (8 * Math.sqrt(0.42 / Math.PI)).toFixed(2) + '" fill="' + VIO + '"/></pattern>');
      fill = 'url(#advb-ht)';
    }
    S.text(text, x + MISB[0], y + MISB[1], Object.assign({}, base, { color: 'a1', tex: 'inkBigP', lint: false, blend: 'darken' }));
    return S.text(text, x, y, Object.assign({}, base, { color: fill, tex: 'inkBigV', blend: 'multiply' }));
  }
  shot('he-b', 'Each filter lets one stain through.', function (S) {
    var L = F.look, cx = 850, cy = 505, R0 = 338, R1 = 372;
    /* a faint glow behind the glass. (First pass: a 0.15 glow and four screened motes. The motes are gone.) */
    dots(S, { d: G.poly(ell(cx, cy, 520, 520, 0, 60), true), bb: G.box(cx - 520, cy - 520, 1040, 1040) }, 'p', function (x, y) { var q = Math.hypot(x - cx, y - cy) / 520; return 0.065 * Math.pow(1 - clamp(q, 0, 1), 1.5); }, { pitch: 10, tex: null });
    /* the slide, lying flat */
    var A = [96, 908], B = [640, 804], Cq = [694, 874], D = [150, 986], slide = [A, B, Cq, D];
    function onSlide(u, v) { return [A[0] + (B[0] - A[0]) * u + (D[0] - A[0]) * v, A[1] + (B[1] - A[1]) * u + (D[1] - A[1]) * v]; }
    castShadow(S, slide, 16 * DROP, 30 * DROP, 0.15, { smooth: false });
    ko(S, slide, { smooth: false });
    sh(S, slide, 'v', { tone: 0.045, pitch: 8, smooth: false, tex: null });
    sh(S, [D, Cq, [Cq[0], Cq[1] + 9], [D[0], D[1] + 9]], 'v', { smooth: false });
    sh(S, [onSlide(0, 0), onSlide(0.19, 0), onSlide(0.19, 1), onSlide(0, 1)], 'v', { smooth: false });
    [0.3, 0.52, 0.74].forEach(function (v) { ln(S, [onSlide(0.035, v), onSlide(0.155, v)], 'k', 5, { tex: null, amp: 0 }); });
    ko(S, [onSlide(0.3, 0), onSlide(0.36, 0), onSlide(0.3, 1), onSlide(0.24, 1)], { smooth: false, alpha: 0.55 });
    var sec = onSlide(0.62, 0.5);
    sh(S, blob(sec[0] + MISB[0], sec[1] + MISB[1], 62, 'heb-sec', { n: 12, jit: 0.14, sy: 0.4, rot: -10.8 }), 'p');
    var rs = R('heb-specks');
    for (var i = 0; i < 9; i++) { var an = rs() * TAU, rr = 12 + rs() * 40; sh(S, ell(sec[0] + rr * Math.cos(an), sec[1] + rr * 0.4 * Math.sin(an) - rr * 0.19 * Math.cos(an), 6, 3.4, -10.8, 10), 'v'); }
    ln(S, ell(sec[0], sec[1], 30, 13, -10.8, 24), 'v', 5, { close: true, amp: 0 });
    /* the cone of view from the slide up to the loupe */
    var c0 = [cx + R1 * Math.cos(2.86), cy + R1 * Math.sin(2.86)], c1 = [cx + R1 * Math.cos(1.82), cy + R1 * Math.sin(1.82)], cone = [[sec[0] - 30, sec[1] + 4], c0, c1, [sec[0] + 30, sec[1] - 4]];
    dots(S, shapeOf(cone, false), 'v', function (x, y) { return 0.02 + 0.055 * clamp((y - 560) / 330, 0, 1); }, { pitch: 8, tex: null });
    /* arms and filters */
    var HL = [1480, 292], EL = [1480, 748], LR = 168;
    [HL, EL].forEach(function (q, k) {
      var a = Math.atan2(q[1] - cy, q[0] - cx), p0 = [cx + (R1 - 14) * Math.cos(a), cy + (R1 - 14) * Math.sin(a)];
      castShadow(S, capsule(p0, q, 15, 15), 14 * DROP, 20 * DROP, 0.12);
      sh(S, capsule(p0, q, 15, 15), 'v');
      ln(S, [[p0[0] + 24 * Math.cos(a) - 5 * Math.sin(a), p0[1] + 24 * Math.sin(a) - 5], [q[0] - (LR + 30) * Math.cos(a), q[1] - (LR + 30) * Math.sin(a) - 5]], 'k', 3.5, { tex: null, amp: 0 });
    });
    [[HL, 'h', 'v'], [EL, 'e', 'p']].forEach(function (q) {
      var x = q[0][0], y = q[0][1];
      castShadow(S, ell(x, y, LR + 20, LR + 20, 0, 60), 18 * DROP, 26 * DROP, 0.15);
      lensTissue(S, 'heb-' + q[1], x, y, LR + 2, 122, q[1]);
      lensRing(S, x, y, LR, LR + 20, q[2]);
    });
    /* the loupe */
    castShadow(S, ell(cx, cy, R1, R1, 0, 72), 24 * DROP, 36 * DROP, 0.16);
    lensTissue(S, 'heb-c', cx, cy, R0 + 2, 232, 'both');
    lensRing(S, cx, cy, R0, R1, 'v');
    [HL, EL].forEach(function (q) {                                /* pivot bolts on the ring */
      var a = Math.atan2(q[1] - cy, q[0] - cx), bx = cx + (R1 - 16) * Math.cos(a), by = cy + (R1 - 16) * Math.sin(a);
      ko(S, ell(bx, by, 13, 13, 0, 20)); sh(S, ell(bx, by, 7, 7, 0, 16), 'v');
    });
    numB(S, 'H', 1752, HL[1], 210, 'v');
    numB(S, 'E', 1752, EL[1], 210, 'p');
  });

  /* ---------------------------------------------------------------- 03  H&E, register C: hybrid
     A synthetic microscope field, painted on a canvas from the same gland model: eosin and hematoxylin are two
     coverage maps, printed as two grain plates that multiply (Beer-Lambert with the inks as the stains).
     A wipe cuts the field in three: both plates, the violet plate alone, the pink plate alone. */
  var FIELD = makeTissue([[0, 0, 1, 15, 0.07, 0.36, 0], [-2.25, -0.95, 0.82, 13, 0.14, 0.32, 30], [-1.9, 1.3, 0.62, 10, 0.12, 0.4, 100], [-3.6, 0.9, 0.7, 11, 0.16, 0.34, 10],
    [2.2, -0.9, 0.8, 13, 0.12, 0.38, 60], [1.75, 1.25, 0.72, 11, 0.15, 0.3, 150], [3.9, 0.55, 0.9, 14, 0.1, 0.4, 20], [5.3, -1.1, 0.7, 11, 0.14, 0.34, 80],
    [5.4, 1.5, 0.6, 10, 0.12, 0.4, 0], [0.3, -2.25, 0.55, 9, 0.1, 0.36, 0], [3.4, -2.1, 0.5, 9, 0.12, 0.36, 0], [0.2, 2.2, 0.5, 9, 0.1, 0.4, 0]], 'field', [-3.9, -2.1, 5.8, 2.1], 90);
  var HC = { x: 150, y: 150, w: 1620, h: 700, s: 175, ox: 0.4, b1: 0.452, b2: 0.725, slant: -0.25, gap: 9 };
  function hcBand(x, y) {                    /* which band a field pixel is in: 0 both, 1 H, 2 E, -1 the paper gap */
    var q = x - (y - HC.h / 2) * HC.slant, e1 = HC.b1 * HC.w, e2 = HC.b2 * HC.w;
    if (Math.abs(q - e1) < HC.gap || Math.abs(q - e2) < HC.gap) return -1;
    return q < e1 ? 0 : q < e2 ? 1 : 2;
  }
  function hcXY(ux, uy) { return [HC.ox * HC.w + ux * HC.s, HC.h / 2 + uy * HC.s]; }
  /* draw a batch of marks sharp on a spare canvas, then lay it down once through one blur (fast: a blur per mark is not) */
  function soft(ctx, blur, fn) {
    var c = document.createElement('canvas'); c.width = ctx.canvas.width; c.height = ctx.canvas.height;
    var x = c.getContext('2d'); x.lineCap = 'round'; fn(x);
    ctx.save(); ctx.filter = blur ? 'blur(' + blur + 'px)' : 'none'; ctx.drawImage(c, 0, 0); ctx.restore();
  }
  function heField() {
    return canvasOnce('he-field', HC.w, HC.h, function (ctx, W, H) {
      var s = HC.s, r = R('he-field'), T = FIELD, i, k;
      function P(g, pts) { return place(place(pts, g.x, g.y, g.s, g.rot), HC.ox * W, H / 2, s, 0); }
      function path(x, pts) { x.beginPath(); pts.forEach(function (p, j) { if (j) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); }
      function ink(x, a) { x.fillStyle = x.strokeStyle = 'rgba(0,0,0,' + a + ')'; }
      function white(x, a) { x.fillStyle = 'rgba(255,255,255,' + a + ')'; }
      function clear() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
      /* ---- eosin: stroma (collagen bundles that wrap the glands), cytoplasm, red cells */
      clear(); ink(ctx, 0.2); ctx.fillRect(0, 0, W, H);
      [0.8, 1.5, 2.4].forEach(function (blur) {
        soft(ctx, blur, function (x) {
          for (i = 0; i < 900; i++) {
            var ux = -4 + r() * 10, uy = -2.2 + r() * 4.4, g = T.nearest(ux, uy), len = 6 + Math.floor(r() * 16), st = 0.035 + r() * 0.03, dir = r() < 0.5 ? 1 : -1;
            x.lineWidth = 1.5 + r() * r() * 9; ink(x, 0.05 + r() * 0.2); x.beginPath();
            for (k = 0; k < len; k++) { var an = Math.atan2(uy - g.y, ux - g.x) + Math.PI / 2 + Math.sin(k * 0.7 + i) * 0.35; ux += Math.cos(an) * st * dir; uy += Math.sin(an) * st * dir; var q = hcXY(ux, uy); if (k) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }
            x.stroke();
          }
        });
      });
      soft(ctx, 2, function (x) {                                /* clefts: pale gaps between bundles */
        for (i = 0; i < 60; i++) { var c0 = hcXY(-4 + r() * 10, -2.2 + r() * 4.4); white(x, 0.5 + r() * 0.4); x.beginPath(); x.ellipse(c0[0], c0[1], 10 + r() * 34, 2 + r() * 5, r() * Math.PI, 0, TAU); x.fill(); }
      });
      soft(ctx, 1.5, function (x) { white(x, 1); T.glands.forEach(function (g) { path(x, P(g, g.m.outer)); x.fill(); }); });
      soft(ctx, 1.1, function (x) { T.glands.forEach(function (g) { g.m.cells.forEach(function (c) { ink(x, 0.5 + r() * 0.16); path(x, P(g, c.poly)); x.fill(); }); }); });
      T.glands.forEach(function (g) {                            /* the cytoplasm pales toward the lumen */
        var o = hcXY(g.x, g.y), gr = ctx.createRadialGradient(o[0], o[1], g.s * s * 0.3, o[0], o[1], g.s * s * 0.72);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gr; path(ctx, P(g, g.m.outer)); ctx.fill();
      });
      soft(ctx, 1.6, function (x) { white(x, 1); T.glands.forEach(function (g) { path(x, P(g, g.m.lumen)); x.fill(); }); });
      soft(ctx, 3, function (x) {
        T.glands.forEach(function (g) { var o = hcXY(g.x, g.y); for (k = 0; k < 5; k++) { ink(x, 0.06 + r() * 0.1); x.beginPath(); x.ellipse(o[0] + (r() - 0.5) * g.s * s * 0.3, o[1] + (r() - 0.5) * g.s * s * 0.3, 6 + r() * 16, 4 + r() * 8, r() * 3, 0, TAU); x.fill(); } });
      });
      soft(ctx, 0.8, function (x) {                              /* small vessels: a few red cells, strongly eosin */
        for (i = 0; i < 9; i++) {
          var vx = -3.8 + r() * 9.5, vy = -2 + r() * 4;
          if (!T.free(vx, vy, 0.22)) continue;
          for (k = 0; k < 3 + Math.floor(r() * 5); k++) { var q = hcXY(vx + (r() - 0.5) * 0.2, vy + (r() - 0.5) * 0.12); ink(x, 0.9); x.beginPath(); x.arc(q[0], q[1], 5 + r() * 2, 0, TAU); x.fill(); }
        }
      });
      var covE = coverOf(ctx, W, H);
      /* ---- hematoxylin: nuclei with a rim, chromatin clumps and a nucleolus; fibroblasts; a few lymphocytes */
      clear();
      function nucleus(x, cx, cy, ra, rb, rot, dark) {
        x.save(); x.translate(cx, cy); x.rotate(rot);
        ink(x, 0.42 * dark); x.beginPath(); x.ellipse(0, 0, ra, rb, 0, 0, TAU); x.fill();
        x.lineWidth = Math.max(1.6, ra * 0.16); ink(x, 0.55 * dark); x.beginPath(); x.ellipse(0, 0, ra * 0.93, rb * 0.93, 0, 0, TAU); x.stroke();
        for (var j = 0; j < 4 + Math.floor(ra / 3); j++) { var a = r() * TAU, d = Math.sqrt(r()) * 0.82; ink(x, 0.4 + r() * 0.4); x.beginPath(); x.arc(ra * d * Math.cos(a), rb * d * Math.sin(a), 1 + r() * ra * 0.17, 0, TAU); x.fill(); }
        ink(x, 0.85); x.beginPath(); x.arc((r() - 0.5) * ra * 0.7, (r() - 0.5) * rb * 0.7, Math.max(1.4, ra * 0.13), 0, TAU); x.fill();
        x.restore();
      }
      soft(ctx, 2, function (x) { ink(x, 0.07); T.glands.forEach(function (g) { g.m.cells.forEach(function (c) { path(x, P(g, c.poly)); x.fill(); }); }); });
      soft(ctx, 0.9, function (x) {
        T.glands.forEach(function (g) {
          g.m.cells.forEach(function (c) {
            var o = P(g, [[c.nuc.x, c.nuc.y]])[0];
            nucleus(x, o[0], o[1], c.nuc.rr * g.s * s * (0.95 + r() * 0.2), c.nuc.rt * g.s * s * (0.95 + r() * 0.2), (c.nuc.rot + g.rot) * RAD + (r() - 0.5) * 0.3, 1);
          });
        });
        T.fibro.forEach(function (f) { var o = hcXY(f.x, f.y); nucleus(x, o[0], o[1], f.len * s * 0.95, f.len * s * 0.2, f.rot * RAD, 1.5); });
        for (i = 0; i < 70; i++) {
          var lx = -3.9 + r() * 9.7, ly = -2.05 + r() * 4.1;
          if (!T.free(lx, ly, 0.08)) continue;
          var lo = hcXY(lx, ly); nucleus(x, lo[0], lo[1], 6.5 + r() * 2, 6 + r() * 2, r() * 3, 1.9);
        }
      });
      var covH = coverOf(ctx, W, H), nz = noise2('he-field-n'), n2 = noise2('he-field-m'), px, py, b;
      for (py = 0; py < H; py++) for (px = 0; px < W; px++) {
        i = py * W + px; b = hcBand(px, py);
        var m = 0.78 + 0.5 * nz(px / 90, py / 90) * (0.6 + 0.8 * n2(px / 9, py / 9));
        covE[i] = b === 1 || b < 0 ? 0 : clamp(covE[i] * m, 0, 1);
        covH[i] = b === 2 || b < 0 ? 0 : clamp(covH[i] * (0.92 + 0.2 * nz(px / 40 + 9, py / 40)), 0, 1);
      }
      printPlates(ctx, W, H, covE, covH, { seed: 'he-field', hard: 2.2 });
    });
  }
  shot('he-c', 'Take the pink away, and only the nuclei stay.', function (S) {
    var L = F.look, f = heField(), x0 = HC.x, y0 = HC.y, W = HC.w, H = HC.h;
    var frame = G.rect(x0, y0, W, H, 30), clip = clipDef(S, 'hec-f', G.poly(frame, true));
    castShadow(S, frame, 10, 15, 0.17, { smooth: false });
    ko(S, frame, { smooth: false });
    image(S, f.url, x0, y0, W, H, { clip: clip });
    /* the wipe handles on the two cuts */
    function edgeX(b, y) { return x0 + b * W + (y - H / 2) * HC.slant; }
    [HC.b1, HC.b2].forEach(function (b) {
      [[-26, 0], [H + 26, 0]].forEach(function (q) { var hx = edgeX(b, q[0]), hy = y0 + q[0]; ko(S, ell(hx, hy, 19, 19, 0, 24)); sh(S, ringShape(hx, hy, 9, 17, 24), 'v'); });
    });
    /* callouts: a crisp ring on the picture, a leader, a name */
    function callout(ux, uy, rad, name) {
      var c = hcXY(ux, uy), cx = x0 + c[0], cy = y0 + c[1], ty = 92;
      ln(S, ell(cx, cy, rad, rad, 0, 40), 'k', 13, { close: true, tex: null, amp: 0 });
      ln(S, [[cx, cy - rad], [cx, y0 - 2]], 'k', 13, { tex: null, amp: 0, cap: 'butt' });
      ln(S, ell(cx + MIS[0] * 0.5, cy + MIS[1] * 0.5, rad, rad, 0, 40), 'p', 6, { close: true, amp: 0 });
      ln(S, [[cx, cy - rad], [cx, ty + 30]], 'v', 5, { amp: 0, cap: 'butt' });
      L.label(S, name, cx, ty, { size: 48 });
    }
    var nc = FIELD.glands[4].m.cells[6], np = place([[nc.nuc.x, nc.nuc.y]], FIELD.glands[4].x, FIELD.glands[4].y, FIELD.glands[4].s, FIELD.glands[4].rot)[0];
    callout(np[0], np[1], 34, 'nucleus');
    callout(5.0, 0.25, 46, 'stroma');
    var cxs = [HC.b1 / 2, (HC.b1 + HC.b2) / 2, (HC.b2 + 1) / 2].map(function (b) { return x0 + b * W + 44; });
    L.num(S, 'H&E', cxs[0], 950, { size: 130, color: 'mix' });
    L.num(S, 'H', cxs[1], 950, { size: 130 });
    L.num(S, 'E', cxs[2], 950, { size: 130, color: 'a1' });
  });

  /* ================================================================ TOPIC 2: InstanSeg, pixels to seeds
     One toy for all three registers: nine nuclei so crowded that they touch. Each cell is cut where it meets its
     neighbours (a power diagram of the seeds), so walls are shared. The seed of a cell is the centre of its shape. */
  var CLUSTER = (function () {
    var defs = [[-1.05, -0.55, 0.52], [-0.25, -0.85, 0.46], [0.62, -0.7, 0.5], [1.3, -0.15, 0.44], [-0.72, 0.28, 0.5], [0.12, 0.02, 0.48], [0.85, 0.42, 0.47], [-0.15, 0.88, 0.46], [-1.5, 0.3, 0.36]];
    var M = 64, GAP = 0.013;
    var cells = defs.map(function (d, i) {
      var r = R('seg-cell' + i), rot = r() * TAU, ecc = 0.08 + r() * 0.1, ph = r() * TAU, pts = [];
      for (var k = 0; k < M; k++) {
        var th = TAU * k / M, dx = Math.cos(th), dy = Math.sin(th), lim = d[2] * (1 + ecc * Math.cos(2 * (th - rot)) + 0.04 * Math.sin(3 * th + ph));
        defs.forEach(function (e, j) {
          if (j === i) return;
          var ex = e[0] - d[0], ey = e[1] - d[1], dot = dx * ex + dy * ey;
          if (dot > 1e-6) lim = Math.min(lim, (ex * ex + ey * ey + d[2] * d[2] - e[2] * e[2]) / (2 * dot) - GAP);
        });
        pts.push([d[0] + dx * lim, d[1] + dy * lim]);
      }
      return { pts: pts, seed: centroid(pts), r: d[2] };
    });
    return { cells: cells, at: function (ux, uy) { for (var i = 0; i < cells.length; i++) if (inPoly([ux, uy], cells[i].pts)) return i; return -1; } };
  })();
  var NCELLS = CLUSTER.cells.length;
  /* a dart: a narrow triangle whose tip points from p toward q */
  function dart(p, q, len, wid) {
    var a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), n = Math.sin(a);
    return [[p[0] + c * len / 2, p[1] + n * len / 2], [p[0] - c * len / 2 - n * wid / 2, p[1] - n * len / 2 + c * wid / 2], [p[0] - c * len / 2 + n * wid / 2, p[1] - n * len / 2 - c * wid / 2]];
  }
  /* an arrow as one flat shape: a shaft of width w from a, a head of width hw and length hl at b */
  function arrowPoly(a, b, w, hw, hl) {
    var an = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(an), n = Math.sin(an), len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(0, len - hl);
    function at(u, v) { return [a[0] + c * u - n * v, a[1] + n * u + c * v]; }
    return [at(0, -w / 2), at(k, -w / 2), at(k, -hw / 2), at(len, 0), at(k, hw / 2), at(k, w / 2), at(0, w / 2)];
  }
  /* the darts of one cell: from points near its wall, each pointing at the cell's own seed (unit space) */
  function cellDarts(c, n, f, len, wid, phase) {
    var out = [], m = c.pts.length;
    for (var k = 0; k < n; k++) {
      var b = c.pts[Math.round((k + (phase || 0)) * m / n) % m], p = [lerp(c.seed[0], b[0], f), lerp(c.seed[1], b[1], f)];
      out.push(dart(p, c.seed, len, wid).map(function (q) { return [q[0], q[1]]; }));
    }
    return out;
  }
  function bullseye(S, x, y, r, ink, o) {
    o = o || {};
    if (o.solid) { sh(S, ell(x + (ink === 'p' ? MIS[0] : 0), y + (ink === 'p' ? MIS[1] : 0), r, r, 0, 28), ink); ko(S, ell(x, y, r * 0.36, r * 0.36, 0, 16)); return; }
    ko(S, ell(x, y, r, r, 0, 28));
    var m = o.mis || MIS;
    sh(S, ell(x + (ink === 'p' ? m[0] * 0.6 : 0), y + (ink === 'p' ? m[1] * 0.6 : 0), r * 0.52, r * 0.52, 0, 20), ink);
  }

  /* ---------------------------------------------------------------- 04  InstanSeg, register A: editorial poster
     A mosaic: every nucleus is its own state of the two inks, cut apart by paper. Darts point at each seed. */
  shot('seg-a', 'Every pixel points at the centre of its own cell.', function (S) {
    var L = F.look, cx = 770, cy = 545, s = 292;
    /* ink state per cell: 0 violet, 1 pink, 2 plum (both plates), 3 violet screen, 4 pink screen; neighbours differ */
    var STATE = [2, 1, 3, 2, 0, 4, 0, 1, 4];
    function P(pts) { return place(pts, cx, cy, s); }
    CLUSTER.cells.forEach(function (c, i) {
      var st = STATE[i], q = mv(P(c.pts), MIS[0], MIS[1]);
      if (st === 1 || st === 2) sh(S, q, 'p', { seed: 'sga' + i });
      if (st === 4) sh(S, q, 'p', { tone: 0.4, pitch: 12 });
    });
    CLUSTER.cells.forEach(function (c, i) {
      var st = STATE[i];
      if (st === 0 || st === 2) sh(S, P(c.pts), 'v', { seed: 'sgav' + i });
      if (st === 3) sh(S, P(c.pts), 'v', { tone: 0.36, pitch: 12 });
    });
    CLUSTER.cells.forEach(function (c, i) {
      var st = STATE[i], ink = st === 0 || st === 2 ? 'k' : st === 4 ? 'p' : 'v', off = ink === 'p' ? MIS : [0, 0];
      var ds = cellDarts(c, 14, 0.76, 0.115, 0.05, 0).concat(cellDarts(c, 8, 0.44, 0.085, 0.04, 0.5)).map(function (d) { return mv(P(d), off[0], off[1]); });
      if (st === 3 || st === 4) sh(S, many(cellDarts(c, 14, 0.76, 0.15, 0.085, 0).concat(cellDarts(c, 8, 0.44, 0.115, 0.07, 0.5)).map(P), false), 'k');
      sh(S, many(ds, false), ink);
      var o = P([c.seed])[0];
      if (st === 3 || st === 4) bullseye(S, o[0], o[1], 25, st === 3 ? 'v' : 'p', { solid: true });
      else bullseye(S, o[0], o[1], 27, st === 1 ? 'v' : 'p');
    });
    var nb = L.num(S, String(NCELLS), 1585, 450, { size: 520 });
    L.term(S, 'nuclei', 1585, 762, { size: 62 });
  });

  /* ---------------------------------------------------------------- 05  InstanSeg, register B: layered motion graphic
     Behind: the nuclei as shaded domes, crowded into one mass (the problem). In front: a loupe that shows what the
     network sees: pixels, each with an arrow to its seed, each coloured by the seed it chose (the answer). */
  function dome(S, pts, seed, rad) {
    var c = centroid(pts);
    sh(S, mv(pts, MISB[0], MISB[1]), 'p', { seed: seed });
    /* shade only on the side away from the light, and no base tone: most of each dome is the flat pink plate */
    dots(S, shapeOf(pts), 'v', function (x, y) {
      var nx = (x - c[0]) / rad, ny = (y - c[1]) / rad, rr = Math.hypot(nx, ny), sidel = clamp(0.5 + 0.62 * (nx * 0.62 + ny * 0.78), 0, 1);
      return 0.36 * Math.pow(sidel, 2.6) + 0.1 * Math.pow(clamp(rr, 0, 1), 4);
    }, { pitch: 9 });
    var hx = c[0] - rad * 0.3, hy = c[1] - rad * 0.36;
    dots(S, shapeOf(pts), 'k', function (x, y) { return 0.55 * (1 - smooth01(Math.hypot(x - hx, (y - hy) * 1.25) / (rad * 0.34))); }, { pitch: 7 });
  }
  shot('seg-b', 'Under the glass, each pixel has chosen its seed.', function (S) {
    var L = F.look, cx = 800, cy = 548, s = 300, LX = 962, LY = 520, R0 = 300, R1 = 334, Z = 372, ZC = [0.53, -0.1], PIT = 40;
    function P(pts) { return place(pts, cx, cy, s); }
    dots(S, { d: G.poly(ell(cx, cy, 760, 560, 0, 60), true), bb: G.box(cx - 760, cy - 560, 1520, 1120) }, 'p', function (x, y) { var q = Math.hypot((x - cx) / 760, (y - cy) / 560); return 0.06 * Math.pow(1 - clamp(q, 0, 1), 1.4); }, { pitch: 10, tex: null });
    /* the crowded mass: cells grown a little so their walls close up */
    var big = CLUSTER.cells.map(function (c) { return P(place(mv(c.pts, -c.seed[0], -c.seed[1]), c.seed[0], c.seed[1], 1.035)); });
    big.forEach(function (q) { castShadow(S, q, 22 * DROP, 32 * DROP, 0.15); });
    big.forEach(function (q) { ko(S, q); });
    big.forEach(function (q, i) { dome(S, q, 'sgb' + i, CLUSTER.cells[i].r * s); });
    /* handle, then the loupe */
    var ha = 0.72, h0 = [LX + (R1 - 6) * Math.cos(ha), LY + (R1 - 6) * Math.sin(ha)], h1 = [LX + (R1 + 300) * Math.cos(ha), LY + (R1 + 300) * Math.sin(ha)], hm = [LX + (R1 + 54) * Math.cos(ha), LY + (R1 + 54) * Math.sin(ha)];
    castShadow(S, capsule(h0, h1, 20, 30), 20 * DROP, 30 * DROP, 0.16);
    castShadow(S, ell(LX, LY, R1, R1, 0, 72), 24 * DROP, 36 * DROP, 0.17);
    ko(S, capsule(h0, h1, 20, 30));
    sh(S, mv(capsule(hm, h1, 24, 30), MISB[0], MISB[1]), 'p');
    sh(S, capsule(h0, h1, 20, 30), 'v');
    ko(S, capsule(h0, hm, 21, 21));
    sh(S, mv(capsule(h0, hm, 15, 15), 0, 0), 'p');
    ln(S, [[hm[0] + 26 * Math.cos(ha) + 9, hm[1] + 26 * Math.sin(ha) - 12], [h1[0] - 10 * Math.cos(ha) + 12, h1[1] - 10 * Math.sin(ha) - 15]], 'k', 5, { tex: null, amp: 0, cap: 'round' });
    var edge = ell(LX, LY, R0 + 2, R0 + 2, 0, 72), clip = clipDef(S, 'sgb-lens', G.poly(edge, true));
    ko(S, edge, { smooth: false });
    /* pixels under the glass */
    var INST = { 5: 'pink', 2: 'vio', 6: 'plum', 1: 'vt', 3: 'pt', 7: 'vt', 0: 'pt', 4: 'pt', 8: 'vt' };
    var sq = { pink: [], vio: [], plum: [], vt: [], pt: [], bg: [] }, arr = { k: [], v: [] }, n = Math.ceil(R0 / PIT) + 1, i, j;
    function toPx(u) { return [LX + (u[0] - ZC[0]) * Z, LY + (u[1] - ZC[1]) * Z]; }
    for (i = -n; i <= n; i++) for (j = -n; j <= n; j++) {
      var px = LX + (i + 0.5) * PIT, py = LY + (j + 0.5) * PIT;
      if (Math.hypot(px - LX, py - LY) > R0 + PIT) continue;
      var u = [ZC[0] + (px - LX) / Z, ZC[1] + (py - LY) / Z], ci = CLUSTER.at(u[0], u[1]), key = ci < 0 ? 'bg' : INST[ci], g = 2.5;
      sq[key].push([[px - PIT / 2 + g, py - PIT / 2 + g], [px + PIT / 2 - g, py - PIT / 2 + g], [px + PIT / 2 - g, py + PIT / 2 - g], [px - PIT / 2 + g, py + PIT / 2 - g]]);
      if (ci < 0) continue;
      var sd = toPx(CLUSTER.cells[ci].seed), dd = Math.hypot(sd[0] - px, sd[1] - py);
      if (dd < PIT * 0.9) continue;
      var ux = (sd[0] - px) / dd, uy = (sd[1] - py) / dd, hl = PIT * 0.34;
      arr[key === 'pink' || key === 'pt' || key === 'vt' ? 'v' : 'k'].push(arrowPoly([px - ux * hl, py - uy * hl], [px + ux * hl, py + uy * hl], 4.5, 15, 13));
    }
    layer(S, 'p', clip, function () {
      if (sq.pink.length) sh(S, many(sq.pink.concat(sq.plum).map(function (q) { return mv(q, MISB[0] * 0.5, MISB[1] * 0.5); }), false), 'p');
      if (sq.pt.length) sh(S, many(sq.pt, false), 'p', { tone: 0.2, pitch: 8 });
    });
    layer(S, 'v', clip, function () {
      sh(S, many(sq.vio.concat(sq.plum), false), 'v');
      if (sq.vt.length) sh(S, many(sq.vt, false), 'v', { tone: 0.22, pitch: 8 });
      if (arr.v.length) sh(S, many(arr.v, false), 'v');
    });
    layer(S, 'k', clip, function () {
      if (arr.k.length) sh(S, many(arr.k, false), 'k');
      [[5, 'v'], [2, 'p'], [6, 'p']].forEach(function (q) { var o = toPx(CLUSTER.cells[q[0]].seed); bullseye(S, o[0], o[1], 34, q[1], { mis: MISB }); });
      [[-0.52, R0 * 0.2], [-0.2, R0 * 0.07]].forEach(function (q) {
        var x0 = LX + q[0] * R0;
        ko(S, [[x0 - R0, LY + R0], [x0 - R0 + q[1], LY + R0], [x0 + R0 + q[1], LY - R0], [x0 + R0, LY - R0]], { smooth: false, alpha: 0.13 });
      });
    });
    lensRing(S, LX, LY, R0, R1, 'v');
    /* one name, on the seed the light is on */
    var so = toPx(CLUSTER.cells[2].seed), tx = 1610, ty = 170, e0 = [so[0] + 30, so[1] - 16], e1 = [tx - 92, ty + 8];
    ln(S, [e0, e1], 'k', 13, { tex: null, amp: 0, cap: 'butt' });
    ln(S, [e0, e1], 'v', 5, { amp: 0 });
    L.label(S, 'seed', tx, ty, { size: 56 });
  });

  /* ---------------------------------------------------------------- 06  InstanSeg, register C: hybrid
     A synthetic microscope patch of the same nine nuclei, printed as grain plates. On top, crisp vectors: every
     cell's wall pixels point at its seed; one cell is lit (pink), the rest stay quiet (paper). */
  var SC = { x: 190, y: 152, w: 1540, h: 780, s: 272, ox: 0.5, oy: 0.5 };
  function scXY(u) { return [SC.ox * SC.w + (u[0] + 0.12) * SC.s, SC.oy * SC.h + (u[1] - 0.02) * SC.s]; }
  function segPatch() {
    return canvasOnce('seg-patch', SC.w, SC.h, function (ctx, W, H) {
      var r = R('seg-patch'), i, k;
      function path(x, pts) { x.beginPath(); pts.forEach(function (p, j) { if (j) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); }
      function ink(x, a) { x.fillStyle = x.strokeStyle = 'rgba(0,0,0,' + a + ')'; }
      function clear() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
      var polys = CLUSTER.cells.map(function (c) { return place(mv(c.pts, -c.seed[0], -c.seed[1]), c.seed[0], c.seed[1], 1.03).map(scXY); });
      /* ---- pink plate: the cytoplasm as a soft haze around the cluster, and background fluff */
      clear(); ink(ctx, 0.05); ctx.fillRect(0, 0, W, H);
      soft(ctx, 26, function (x) { ink(x, 0.5); CLUSTER.cells.forEach(function (c) { var o = scXY(c.seed); x.beginPath(); x.arc(o[0], o[1], c.r * SC.s * 1.42, 0, TAU); x.fill(); }); });
      soft(ctx, 7, function (x) { for (i = 0; i < 90; i++) { ink(x, 0.05 + r() * 0.12); x.beginPath(); x.ellipse(r() * W, r() * H, 8 + r() * 40, 5 + r() * 18, r() * 3, 0, TAU); x.fill(); } });
      soft(ctx, 3, function (x) { x.fillStyle = 'rgba(255,255,255,0.75)'; polys.forEach(function (q) { path(x, q); x.fill(); }); });
      var covP = coverOf(ctx, W, H);
      /* ---- violet plate: the nuclei (one touching mass), their chromatin, and a few cells out of focus */
      clear();
      soft(ctx, 13, function (x) { for (i = 0; i < 9; i++) { var a = r() * TAU; ink(x, 0.3 + r() * 0.2); x.beginPath(); x.ellipse(W / 2 + Math.cos(a) * W * (0.44 + r() * 0.1), H / 2 + Math.sin(a) * H * (0.46 + r() * 0.1), 50 + r() * 50, 40 + r() * 40, r() * 3, 0, TAU); x.fill(); } });
      soft(ctx, 2.4, function (x) { polys.forEach(function (q) { ink(x, 0.46 + r() * 0.1); path(x, q); x.fill(); }); });
      soft(ctx, 5, function (x) {                                /* each nucleus is a little paler where the light comes through */
        CLUSTER.cells.forEach(function (c) { var o = scXY(c.seed); x.fillStyle = 'rgba(255,255,255,0.3)'; x.beginPath(); x.ellipse(o[0] - c.r * SC.s * 0.18, o[1] - c.r * SC.s * 0.2, c.r * SC.s * 0.5, c.r * SC.s * 0.42, 0.5, 0, TAU); x.fill(); });
      });
      soft(ctx, 1.6, function (x) {
        CLUSTER.cells.forEach(function (c, ci) {
          x.save(); path(x, polys[ci]); x.clip();
          var o = scXY(c.seed), rad = c.r * SC.s;
          for (k = 0; k < 150; k++) { var a = r() * TAU, d = Math.sqrt(r()) * rad * 1.05; ink(x, 0.1 + r() * 0.34); x.beginPath(); x.ellipse(o[0] + d * Math.cos(a), o[1] + d * Math.sin(a), 2 + r() * 9, 1.5 + r() * 5, r() * 3, 0, TAU); x.fill(); }
          for (k = 0; k < 2 + Math.floor(r() * 2); k++) { var a2 = r() * TAU, d2 = r() * rad * 0.5; ink(x, 0.72); x.beginPath(); x.arc(o[0] + d2 * Math.cos(a2), o[1] + d2 * Math.sin(a2), 6 + r() * 4, 0, TAU); x.fill(); }
          x.lineWidth = 5; ink(x, 0.22); path(x, polys[ci]); x.stroke();
          x.restore();
        });
      });
      var covV = coverOf(ctx, W, H), nz = noise2('seg-n'), px, py;
      for (py = 0; py < H; py++) for (px = 0; px < W; px++) {
        i = py * W + px;
        covP[i] = clamp(covP[i] * (0.7 + 0.6 * nz(px / 60, py / 60)), 0, 1);
        covV[i] = clamp(covV[i] * (0.86 + 0.28 * nz(px / 25 + 5, py / 25)), 0, 1);
      }
      printPlates(ctx, W, H, covP, covV, { seed: 'seg-patch', hard: 2.2 });
    });
  }
  shot('seg-c', 'The pixels at the wall are pulled to the seed.', function (S) {
    var L = F.look, f = segPatch(), x0 = SC.x, y0 = SC.y, HERO = 5;
    var frame = G.rect(x0, y0, SC.w, SC.h, 30), clip = clipDef(S, 'sgc-f', G.poly(frame, true));
    function P(pts) { return pts.map(function (u) { var q = scXY(u); return [x0 + q[0], y0 + q[1]]; }); }
    castShadow(S, frame, 10, 15, 0.17, { smooth: false });
    ko(S, frame, { smooth: false });
    image(S, f.url, x0, y0, SC.w, SC.h, { clip: clip });
    ln(S, frame, 'v', 3.5, { close: true, amp: 0 });
    function flow(c, n, f0, f1, w, hw, hl) {
      var out = [], m = c.pts.length;
      for (var k = 0; k < n; k++) { var b = c.pts[Math.round(k * m / n) % m]; out.push(arrowPoly(P([[lerp(c.seed[0], b[0], f0), lerp(c.seed[1], b[1], f0)]])[0], P([[lerp(c.seed[0], b[0], f1), lerp(c.seed[1], b[1], f1)]])[0], w, hw, hl)); }
      return out;
    }
    CLUSTER.cells.forEach(function (c, i) {                      /* the quiet cells: paper arrows, a paper dot */
      if (i === HERO) return;
      sh(S, many(flow(c, 12, 0.9, 0.52, 4, 15, 15), false), 'k', { alpha: 0.92 });
      var o = P([c.seed])[0]; ko(S, ell(o[0], o[1], 11, 11, 0, 20));
    });
    var hc = CLUSTER.cells[HERO], ho = P([hc.seed])[0], wall = P(hc.pts);
    ln(S, wall, 'k', 15, { close: true, tex: null, amp: 0 });
    sh(S, many(flow(hc, 16, 0.9, 0.44, 15, 34, 26), false), 'k');
    ln(S, [[ho[0], ho[1]], [ho[0], y0 - 2]], 'k', 13, { tex: null, amp: 0, cap: 'butt' });
    ln(S, mv(wall, MIS[0] * 0.5, MIS[1] * 0.5), 'p', 6, { close: true, amp: 0 });
    sh(S, many(flow(hc, 16, 0.88, 0.47, 6, 22, 19).map(function (q) { return mv(q, MIS[0] * 0.5, MIS[1] * 0.5); }), false), 'p');
    ln(S, [[ho[0], ho[1] - 30], [ho[0], 122]], 'v', 5, { amp: 0, cap: 'butt' });
    bullseye(S, ho[0], ho[1], 30, 'p');
    L.label(S, 'seed', ho[0], 92, { size: 48 });
  });

  /* ================================================================ TOPIC 3: people. Word of mouth in a queue.
     One moment: the word passes from the third person to the fourth. Ink meaning in all three registers:
     pink = has heard it, violet = not yet.
     The figure rig. Head space: head height 1, centre (0, 0), facing +x, y down. */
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
  var BUSTP = [[0.12, 0.4], [0.1, 0.5], [0.14, 0.68], [0.42, 0.8], [0.66, 1.02], [0.78, 1.45], [0.8, 2.6], [-0.96, 2.6], [-0.96, 1.5], [-0.92, 1.05], [-0.8, 0.8], [-0.42, 0.66], [-0.27, 0.5], [-0.24, 0.18]];
  /* a smooth closed outline as many points, so it can be cut straight afterwards */
  function dense(pts, k) {
    k = k || 6; var n = pts.length, o = [];
    for (var i = 0; i < n; i++) {
      var a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
      for (var j = 0; j < k; j++) {
        var t = j / k, t2 = t * t, t3 = t2 * t;
        o.push([0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3),
          0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3)]);
      }
    }
    return o;
  }
  function area2(q) { var a = 0; for (var i = 0, j = q.length - 1; i < q.length; j = i++) a += q[j][0] * q[i][1] - q[i][0] * q[j][1]; return a; }
  /* several outlines as one shape that prints once (all wound the same way, so overlaps do not double) */
  function uni(list, smooth) { return many(list.map(function (q) { return area2(q) < 0 ? q.slice().reverse() : q; }), smooth); }
  /* head space -> stage: head centre (x, y), head height s, facing dir (+1 right), nod = tilt in degrees about the neck */
  function headT(x, y, s, dir, tilt) {
    var px = -0.06, py = 0.42, a = (tilt || 0) * RAD, c = Math.cos(a), n = Math.sin(a);
    return function (pts) { return pts.map(function (p) { var ux = p[0] - px, uy = p[1] - py; return [x + dir * (px + ux * c - uy * n) * s, y + (py + ux * n + uy * c) * s]; }); };
  }
  /* a cut-paper gap: the same shape in paper, pushed out a little all round */
  function halo(S, polys, w, smooth) {
    for (var k = 0; k < 8; k++) { var a = TAU * k / 8; sh(S, uni(polys.map(function (q) { return mv(q, w * Math.cos(a), w * Math.sin(a)); }), smooth), 'k'); }
  }
  /* the face marks, cut out of the ink: eye, brow, ear, mouth. kind: happy | shut | open | wide */
  function faceMarks(S, T, s, o) {
    var w = Math.max(3, s * 0.024), ink = o.ink;
    function cut(pts, ww) { ln(S, T(pts), 'k', ww || w, { tex: null, amp: 0 }); }
    if (o.eye === 'happy') cut(bez([0.13, -0.045], [0.17, -0.1], [0.24, -0.1], [0.28, -0.045], 10));
    else if (o.eye === 'shut') cut(bez([0.13, -0.075], [0.17, -0.03], [0.24, -0.03], [0.28, -0.075], 10));
    else {
      var big = o.eye === 'wide', er = big ? 0.075 : 0.055, ec = [0.215, big ? -0.085 : -0.07];
      ko(S, T(ell(ec[0], ec[1], er, er * (big ? 1 : 0.8), 0, 18)));
      sh(S, T(ell(ec[0] + (big ? -0.012 : 0.015), ec[1] + 0.005, er * 0.5, er * 0.5, 0, 12)), ink, { tex: null });
    }
    if (o.brow !== false) { var by = o.eye === 'wide' ? -0.235 : o.eye === 'shut' ? -0.16 : -0.19; cut(bez([0.12, by + 0.02], [0.18, by - 0.02], [0.26, by - 0.02], [0.32, by + 0.025], 8), w * 0.9); }
    if (o.ear !== false) {
      if (o.ear === 'lit') { ko(S, T(ell(-0.07, 0.03, 0.095, 0.13, -12, 18))); sh(S, T(ell(-0.07, 0.03, 0.07, 0.105, -12, 18)), 'p'); ln(S, T(arcP(-0.06, 0.03, 0.045, 100 * RAD, 255 * RAD, 8)), 'k', w * 0.8, { tex: null, amp: 0 }); }
      else { cut(arcP(-0.05, 0.03, 0.09, 95 * RAD, 262 * RAD, 12)); cut([[-0.07, 0.0], [-0.04, 0.04]], w * 0.8); }
    }
    if (o.mouth === 'smile') cut(bez([0.4, 0.268], [0.36, 0.3], [0.31, 0.295], [0.275, 0.25], 8));
    else if (o.mouth === 'flat') cut([[0.4, 0.275], [0.3, 0.278]]);
    else if (o.mouth === 'o') ko(S, T(ell(0.365, 0.285, 0.045, 0.055, 0, 12)));
  }

  /* a cut-paper bust: a profile head on shoulders, cut straight at `base`. One ink for the person, the other ink
     over it for the hair (so hair prints plum), face marks cut out. Returns its head-space placer. */
  function paperBust(S, q, id, Y, s, base, m) {
    var T = headT(q.x, Y, s, q.dir || 1, q.tilt || 0), ink = q.ink || (q.heard ? 'p' : 'v'), other = ink === 'v' ? 'p' : 'v', d = q.dir || 1;
    function cut(z) { return dense(z, 6).map(function (p) { return [p[0], Math.min(p[1], base)]; }); }
    function off(z) { return mv(z, m[0], m[1]).map(function (p) { return [p[0], Math.min(p[1], base)]; }); }
    var bust = cut(place(BUSTP, q.x, Y, s, 0, d < 0));
    var hair = HAIR[q.hair].map(T).map(function (z) { return dense(z, 5); }), polys = [bust, dense(T(HEADP), 5)].concat(hair);
    halo(S, polys, q.halo || 8, false);
    var sil = uni(polys.map(off), false), cid = clipDef(S, id, sil.d);
    function hairPlate() { layer(S, other, cid, function () { hair.forEach(function (h) { sh(S, off(h), other, { smooth: false }); }); }); }
    if (ink === 'v') hairPlate();
    sh(S, sil, ink, q.tone ? { tone: q.tone, pitch: q.pitch || 8 } : null);
    if (ink !== 'v') hairPlate();
    faceMarks(S, T, s, { ink: ink, eye: q.eye, mouth: q.tell ? null : q.mouth, ear: q.hair === 'bob' || q.hair === 'long' ? false : q.ear, brow: !(q.hair === 'long' || q.hair === 'hat' || q.hair === 'beanie' || q.hair === 'bob') });
    if (q.hair === 'beanie') ln(S, T(bez([-0.55, -0.1], [-0.3, -0.2], [0.1, -0.26], [0.42, -0.24], 10)), 'k', s * 0.03, { tex: null, amp: 0 });
    if (q.hair === 'hat') ln(S, T(bez([-0.44, -0.44], [-0.2, -0.48], [0.1, -0.47], [0.29, -0.43], 10)), 'k', s * 0.03, { tex: null, amp: 0 });
    ln(S, [[q.x + d * 0.1 * s, Y + 0.72 * s], [q.x + d * 0.34 * s, Y + 1.02 * s], [q.x + d * 0.2 * s, base]], 'k', s * 0.022, { tex: null, amp: 0 });   /* a collar, cut */
    return { T: T, cut: cut, off: off, sil: sil, clip: cid };
  }
  /* the hand beside the mouth, and the word leaving it toward an ear */
  function tellHand(S, B, q, s, base, ear) {
    var T = B.T;
    var hand = [T(capsule([0.47, 0.56], [0.52, 0.12], 0.11, 0.085, 8)), T(capsule([0.4, 0.44], [0.3, 0.2], 0.058, 0.048, 6))];
    var arm = [B.cut(capsule(T([[0.47, 0.6]])[0], [q.x + 0.34 * s, base + 60], s * 0.12, s * 0.17, 8))];
    halo(S, arm, 8, false); sh(S, uni(arm.map(B.off), false), 'p');
    halo(S, hand, 8); sh(S, uni(hand.map(B.off)), 'p');
    ln(S, T([[0.36, 0.66], [0.6, 0.62]]), 'k', s * 0.024, { tex: null, amp: 0 });
    ln(S, T([[0.468, 0.1], [0.455, 0.3]]), 'k', s * 0.016, { tex: null, amp: 0 });
    ln(S, T([[0.53, 0.13], [0.515, 0.31]]), 'k', s * 0.016, { tex: null, amp: 0 });
    var o = T([[0.6, 0.24]])[0], aim = Math.atan2(ear[1] - o[1], ear[0] - o[0]), k0 = s / 250;
    [30, 56, 82].forEach(function (r, k) {
      var arc = arcP(o[0], o[1], r * k0, aim - 0.7 + k * 0.07, aim + 0.7 - k * 0.07, 14);
      ln(S, arc, 'k', 21 * k0, { tex: null, amp: 0 });
      ln(S, arc, 'p', 10 * k0, { amp: 0 });
    });
  }

  /* ---------------------------------------------------------------- 07  People, register A: editorial poster
     A queue of cut-paper profiles. Three have heard (pink), three have not (violet); the count is computed. */
  shot('ppl-a', 'It goes from mouth to ear.', function (S) {
    var L = F.look, s = 250, Y = 446, BASE = 820, m = [MIS[0] * 0.55, MIS[1] * 0.55];
    var Q = [
      { x: 352, hair: 'bun', eye: 'happy', mouth: 'smile', heard: 1 },
      { x: 522, hair: 'beanie', eye: 'happy', mouth: 'smile', heard: 1 },
      { x: 694, hair: 'crop', eye: 'open', tilt: 10, heard: 1, tell: 1 },
      { x: 934, hair: 'bun', eye: 'wide', mouth: 'o', ear: 'lit', tilt: -5 },
      { x: 1104, hair: 'long', eye: 'shut', mouth: 'flat', ear: false },
      { x: 1274, hair: 'hat', eye: 'shut', mouth: 'flat' }
    ];
    var heard = Q.filter(function (q) { return q.heard; }).length;
    var EAR = headT(Q[3].x, Y, s, 1, Q[3].tilt)([[-0.07, 0.03]])[0];
    for (var i = Q.length - 1; i >= 0; i--) {
      var B = paperBust(S, Q[i], 'pa' + i, Y, s, BASE, m);
      if (Q[i].tell) tellHand(S, B, Q[i], s, BASE, EAR);
    }
    sh(S, [[96, BASE], [1500, BASE], [1500, BASE + 12], [96, BASE + 12]], 'k', { smooth: false });
    ln(S, [[96, BASE + 9], [1500, BASE + 9]], 'v', 7, { amp: 0, cap: 'butt' });
    L.num(S, String(heard), 1668, 440, { size: 520, color: 'a1' });
    L.term(S, 'heard', 1668, 762, { size: 62 });
  });

  /* ---------------------------------------------------------------- the full figure
     Body space: height 1, the hip at (0, 0), facing +x, y down. Angles in degrees from straight down, + = forward.
     A pose is a few angles; the feet are put on the ground whatever the legs do. */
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
  /* one part, printed once: paper first, then its ink(s). ink 'm' = both plates (plum), 's' = skin (a pink tint) */
  function part(S, pts, ink, o) {
    o = o || {};
    var shape = pts.d ? pts : shapeOf(pts, o.smooth);
    sh(S, shape, 'k');
    if (ink === 's') sh(S, shape, 'p', { tone: 0.3, pitch: 3, tex: null });
    else if (ink === 'm') { sh(S, shape, 'p'); sh(S, shape, 'v'); }
    else if (ink !== 'k') sh(S, shape, ink, o.tone ? { tone: o.tone, pitch: o.pitch || 6 } : null);
    if (o.shade) dots(S, shape, 'v', o.shade, { pitch: 6, tex: null });
  }
  /* register B figure: flat plates, a shaded side, skin as a tint, hair as the dark ink */
  function person(S, o) {
    var f = o.fig || figure(o), H = f.H, coatInk = o.heard ? 'p' : 'v', legInk = o.heard ? 'v' : 'm', bb = G.bbox(f.coat), d = f.dir;
    function side(k) { return function (x) { var t = (x - bb.x) / bb.w; if (d < 0) t = 1 - t; return k * smooth01((0.46 - t) / 0.4); }; }  /* only the back edge of the figure is in shade */
    function hand(c) { part(S, ell(c[0], c[1], H * 0.027, H * 0.03, 0, 10), 's'); }
    halo(S, figPolys(f), 3.5);
    if (o.under) o.under(f);
    if (!o.pocketB) { f.armB.forEach(function (q) { part(S, q, coatInk, { shade: function () { return 0.24; } }); }); hand(f.handB); }
    f.legB.forEach(function (q) { part(S, q, legInk, { shade: legInk === 'v' ? function () { return 0.24; } : null }); });
    part(S, f.shoeB, 'm', { smooth: false });
    f.legF.forEach(function (q) { part(S, q, legInk); });
    part(S, f.shoeF, 'm', { smooth: false });
    part(S, f.coat, coatInk, { shade: side(0.28) });
    part(S, f.neck, 's'); part(S, f.head, 's');
    f.hair.forEach(function (q) { part(S, q, o.hairInk || 'v'); });
    var er = f.hs * 0.045, ep = f.T([[0.23, -0.07]])[0];
    if (o.eye === 'wide') { ko(S, ell(ep[0], ep[1], er * 2.2, er * 2.2, 0, 12)); sh(S, ell(ep[0], ep[1], er * 1.1, er * 1.1, 0, 10), 'v', { tex: null }); }
    else if (o.eye === 'shut') ln(S, f.T(bez([0.15, -0.08], [0.19, -0.04], [0.25, -0.04], [0.29, -0.08], 6)), 'v', Math.max(2, f.hs * 0.03), { amp: 0, tex: null });
    else sh(S, ell(ep[0], ep[1], er, er * 1.15, 0, 10), 'v', { tex: null });
    if (o.scarf) { part(S, f.T(capsule([-0.3, 0.5], [0.24, 0.6], 0.14, 0.13, 6)), 'm'); part(S, capsule(f.T([[-0.26, 0.6]])[0], f.T([[-0.42, 1.7]])[0], H * 0.02, H * 0.024, 4), 'm'); }
    if (o.mid) o.mid(f);
    if (!o.pocketF) { halo(S, f.armF, 3); f.armF.forEach(function (q) { part(S, q, coatInk); }); hand(f.handF); }
    else ln(S, [f.P([0.05, -0.02]), f.P([0.085, 0.06])], 'k', 3.5, { tex: null, amp: 0 });
    if (o.over) o.over(f);
    return f;
  }
  function groundShadow(S, f, gy, kx, ky, tone) {
    var polys = figPolys(f).map(function (q) { return q.map(function (p) { var h = gy - p[1]; return [p[0] + h * kx, gy + h * ky]; }); }), sp = uni(polys);
    dots(S, sp, 'v', function (x) { return tone * (1 - 0.7 * clamp((x - sp.bb.x) / sp.bb.w, 0, 1)); }, { pitch: 7, tex: null });
  }

  /* ---------------------------------------------------------------- 08  People, register B: layered scene
     A bus stop at dusk. Seven people; the word is at the third, on its way to the fourth. */
  shot('ppl-b', 'It goes down the queue, one by one.', function (S) {
    var GY = 838, r = R('ppl-b'), i;
    function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
    function box(S2, q, ink, o) { part(S, q, ink, Object.assign({ smooth: false }, o || {})); }
    /* (First pass: a 0.24 pink glow behind the word. Gone: the pink coats and the pink arcs already say where it is.) */
    /* far: the town, one pale screen, kept below shoulder height so every head sits on clean paper */
    var bx = 330, town = [];
    while (bx < 1600) {
      var bw = 80 + Math.floor(r() * 110), bh = 150 + Math.floor(r() * 170);
      town.push(rect(bx, GY - bh, bw, bh));
      if (r() < 0.4) town.push(rect(bx + bw * 0.3, GY - bh - 26, 8, 26));
      bx += bw + (r() < 0.3 ? 30 : 0);
    }
    sh(S, uni(town, false), 'v', { tone: 0.06, pitch: 6, smooth: false, tex: null });
    /* the ground */
    ln(S, [[120, GY + 3], [1800, GY + 3]], 'v', 7, { amp: 0, cap: 'butt' });
    /* mid: the shelter, a pane of glass, a bench, the stop sign, a street lamp */
    var SX = 968, SW = 600, SY = 356;
    box(S, rect(SX, SY, SW, GY - SY - 46), 'v', { tone: 0.05, pitch: 7 });
    sh(S, many([[[SX + 90, SY], [SX + 170, SY], [SX + 20, GY - 46], [SX, GY - 46], [SX, GY - 150]], [[SX + 230, SY], [SX + 262, SY], [SX + 112, GY - 46], [SX + 80, GY - 46]], [[SX + 470, SY], [SX + 560, SY], [SX + 410, GY - 46], [SX + 320, GY - 46]]], false), 'k', { alpha: 0.6 });
    [SX, SX + SW / 2, SX + SW].forEach(function (x) { box(S, rect(x - 7, SY - 10, 14, GY - SY + 10), 'v'); });
    box(S, rect(SX, GY - 52, SW, 10), 'v');
    box(S, [[SX - 44, SY - 34], [SX + SW + 70, SY - 34], [SX + SW + 70, SY - 14], [SX + SW + 40, SY - 4], [SX - 44, SY - 4]], 'v');
    castShadow(S, rect(SX - 30, SY - 4, SW + 60, 26), 0, 0, 0.16, { fade: 1, smooth: false, pitch: 7 });
    box(S, rect(SX + 60, GY - 128, 210, 12), 'v'); box(S, rect(SX + 76, GY - 116, 9, 116), 'v'); box(S, rect(SX + 245, GY - 116, 9, 116), 'v');
    var PX = 1690;
    box(S, rect(PX - 5, 262, 10, GY - 262), 'v');
    part(S, ell(PX, 232, 52, 52, 0, 40), 'v'); ko(S, ell(PX, 232, 38, 38, 0, 36)); sh(S, rect(PX - 26, 224, 52, 16), 'v', { smooth: false });
    var LX = 262;
    box(S, rect(LX - 6, 250, 12, GY - 250), 'v'); box(S, rect(LX - 13, GY - 70, 26, 70), 'v');
    ln(S, bez([LX, 256], [LX, 180], [LX + 40, 168], [LX + 96, 176], 14), 'v', 11, { amp: 0 });
    part(S, [[LX + 84, 170], [LX + 150, 178], [LX + 140, 200], [LX + 84, 196]], 'v', { smooth: false });
    /* the people */
    var PPL = [
      { x: 400, h: 452, hair: 'hat', heard: 1, armF: [3, 8], armB: [-10, 6], legF: [6, -3], legB: [-7, -2], hem: 0.24, lean: -2, bag: 'case' },
      { x: 556, h: 404, hair: 'bob', heard: 1, armF: [10, 62], armB: [-4, 8], legF: [3, -1], legB: [-6, -2], hem: 0.19, lean: 1, head: 6, bag: 'tote', scarf: 1 },
      { x: 716, h: 426, hair: 'crop', heard: 1, lean: 15, head: -5, armF: [62, 114], armB: [-18, 22], legF: [15, -6], legB: [-17, -18], hem: 0.17, tell: 1 },
      { x: 908, h: 438, hair: 'bun', lean: -5, head: -8, eye: 'wide', armF: [-6, 22], armB: [-14, 10], legF: [2, -1], legB: [-9, -2], hem: 0.23, hear: 1 },
      { x: 1085, h: 416, hair: 'long', lean: 3, head: 20, eye: 'shut', armF: [22, 98], armB: [-2, 10], legF: [4, -2], legB: [-5, -2], hem: 0.21, phone: 1 },
      { x: 1250, h: 446, hair: 'beanie', lean: -1, head: 2, pocketF: 1, armF: [4, 16], armB: [-22, 14], legF: [7, -3], legB: [-8, -3], hem: 0.16, wide: 1.08, leash: 1, scarf: 1 },
      { x: 1470, h: 430, hair: 'afro', lean: 2, head: 4, eye: 'shut', armF: [26, 70], armB: [-6, 8], legF: [4, -2], legB: [-6, -2], hem: 0.22, brolly: 1 }
    ];
    var figs = PPL.map(function (o) { o.y = GY; o.fig = figure(o); return o.fig; });
    /* the dog, on its lead */
    var DX = 1358, dogP = [capsule([DX - 34, GY - 52], [DX + 30, GY - 56], 19, 17, 8), capsule([DX + 30, GY - 60], [DX + 54, GY - 86], 14, 13, 6), capsule([DX + 56, GY - 88], [DX + 82, GY - 82], 11, 7, 6),
      capsule([DX - 36, GY - 46], [DX - 40, GY - 4], 7, 5, 4), capsule([DX - 24, GY - 46], [DX - 22, GY - 4], 7, 5, 4), capsule([DX + 24, GY - 46], [DX + 22, GY - 4], 7, 5, 4), capsule([DX + 34, GY - 46], [DX + 38, GY - 4], 7, 5, 4),
      capsule([DX - 50, GY - 60], [DX - 70, GY - 92], 6, 3, 4)];
    figs.forEach(function (f) { groundShadow(S, f, GY + 3, 0.42 * DROP, 0.15 * DROP, 0.2); });
    dots(S, uni(dogP.map(function (q) { return q.map(function (p) { var h = GY + 3 - p[1]; return [p[0] + h * 0.42 * DROP, GY + 3 + h * 0.15 * DROP]; }); })), 'v', function () { return 0.18; }, { pitch: 7, tex: null });
    for (i = PPL.length - 1; i >= 0; i--) (function (o) {
      var H = o.h;
      o.under = function (f) {
        if (o.bag === 'case') { var c = f.handB, q = G.rect(c[0] - H * 0.085, c[1] + H * 0.035, H * 0.17, H * 0.12, 5); part(S, q, 'm', { smooth: false }); ln(S, arcP(c[0], c[1] + H * 0.04, H * 0.03, Math.PI, TAU, 8), 'v', 4, { amp: 0 }); }
        if (o.brolly) { var u = f.handF, tip = [u[0] + 26, GY]; ln(S, [[u[0] - 4, u[1] - 26], tip], 'k', 12, { tex: null, amp: 0 }); part(S, capsule([u[0] - 2, u[1] - 4], [tip[0] - 2, tip[1] - 16], 11, 5, 5), 'm'); ln(S, [[tip[0] - 2, tip[1] - 16], tip], 'v', 4, { amp: 0 }); ln(S, arcP(u[0] - 16, u[1] - 30, 12, -0.2, Math.PI + 0.3, 8), 'v', 5, { amp: 0 }); }
      };
      o.mid = function (f) {
        if (o.bag === 'tote') { var c = f.handF, q = [[c[0] - H * 0.075, c[1] + H * 0.03], [c[0] + H * 0.075, c[1] + H * 0.03], [c[0] + H * 0.09, c[1] + H * 0.2], [c[0] - H * 0.09, c[1] + H * 0.2]]; ln(S, arcP(c[0], c[1] + H * 0.035, H * 0.045, Math.PI, TAU, 8), 'v', 4, { amp: 0 }); part(S, q, 'v', { smooth: false, tone: 0.28, pitch: 5 }); ln(S, mv(q, 0, 0), 'v', 3, { amp: 0, close: true }); }
      };
      o.over = function (f) {
        if (o.phone) { var c = f.handF, d = f.dir; part(S, place(G.rect(-9, -19, 18, 38, 4), c[0] + d * 6, c[1] - 12, 1, 18 * d), 'm', { smooth: false }); }
        if (o.leash) ln(S, bez(f.handB, [f.handB[0] + 30, f.handB[1] + 60], [DX + 20, GY - 150], [DX + 40, GY - 76], 14), 'v', 3, { amp: 0 });
      };
      person(S, o);
    })(PPL[i]);
    /* the dog in front */
    halo(S, dogP, 3); part(S, uni(dogP), 'v', { tone: 0.5, pitch: 4 });
    part(S, blob(DX + 46, GY - 84, 11, 'dog-ear', { n: 8, jit: 0.1, sy: 1.5, rot: 20 }), 'v');
    sh(S, ell(DX + 84, GY - 83, 4.5, 4.5, 0, 8), 'v', { tex: null }); sh(S, ell(DX + 62, GY - 92, 2.6, 2.6, 0, 8), 'v', { tex: null });
    ln(S, [[DX + 36, GY - 70], [DX + 50, GY - 62]], 'v', 5, { amp: 0 });
    /* two pigeons on the roof */
    [[SX + 396, 1], [SX + 452, -1]].forEach(function (q) {
      var x = q[0], d = q[1], gy = SY - 34, bp = [ell(x, gy - 20, 21, 13, -14 * d, 14), ell(x + 17 * d, gy - 37, 8.5, 8.5, 0, 10), [[x - 14 * d, gy - 24], [x - 40 * d, gy - 12], [x - 16 * d, gy - 10]], [[x + 24 * d, gy - 39], [x + 34 * d, gy - 35], [x + 24 * d, gy - 33]]];
      part(S, uni(bp), 'v'); ln(S, [[x - 3, gy - 9], [x - 4, gy]], 'v', 2.5, { amp: 0 }); ln(S, [[x + 5, gy - 9], [x + 6, gy]], 'v', 2.5, { amp: 0 });
    });
    /* the word in the air: from the hand to the ear */
    var a = PPL[2].fig, b = PPL[3].fig, o1 = [a.handF[0] + 16, a.handF[1] - 6], ear = b.T([[-0.07, 0.03]])[0], aim = Math.atan2(ear[1] - o1[1], ear[0] - o1[0]);
    [16, 31, 46].forEach(function (rr, k) {
      var arc = arcP(o1[0], o1[1], rr, aim - 0.8 + k * 0.06, aim + 0.8 - k * 0.06, 12);
      ln(S, arc, 'k', 13, { tex: null, amp: 0 }); ln(S, arc, 'p', 6, { amp: 0 });
    });
  });

  /* ---------------------------------------------------------------- 09  People, register C: hybrid
     A synthetic street photograph (a crowd out of focus, shop lights) screened as a coarse two-plate halftone,
     with crisp cut-paper people and a crisp pink route on top: who told whom. */
  var PC = { x: 190, y: 152, w: 1540, h: 780 };
  /* a coverage map -> the same map as round halftone dots on a turned screen (still a coverage map) */
  function screenPlate(cov, W, H, pitch, angle, gain) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d', { willReadFrequently: true }), a = angle * RAD, cs = Math.cos(a), sn = Math.sin(a), n = Math.ceil(Math.hypot(W, H) / pitch) + 2;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000';
    for (var i = -n; i <= n; i++) for (var j = -n; j <= n; j++) {
      var px = W / 2 + (i * cs - j * sn) * pitch, py = H / 2 + (i * sn + j * cs) * pitch;
      if (px < -pitch || px > W + pitch || py < -pitch || py > H + pitch) continue;
      var t = clamp(cov[clamp(Math.round(py), 0, H - 1) * W + clamp(Math.round(px), 0, W - 1)] * (gain || 1), 0, 1);
      if (t < 0.02) continue;
      x.beginPath(); x.arc(px, py, pitch * (Math.sqrt(t / Math.PI) + Math.max(0, t - 0.7) * 0.5), 0, TAU); x.fill();
    }
    return coverOf(x, W, H);
  }
  function crowdPhoto() {
    return canvasOnce('ppl-photo', PC.w, PC.h, function (ctx, W, H) {
      var r = R('ppl-photo'), VP = [W * 0.4, H * 0.34], i;
      function path(x, pts) { x.beginPath(); pts.forEach(function (p, j) { if (j) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); }
      function ink(x, a) { x.fillStyle = 'rgba(0,0,0,' + a + ')'; }
      function clear() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
      /* the two walls of the street, running to one vanishing point: wall(u = depth 0..1, v = height 0..1) */
      function wallL(u, v) { return [lerp(-40, VP[0] - 70, u), lerp(lerp(-260, VP[1] - 120, u), lerp(H * 0.9, VP[1] + 96, u), v)]; }
      function wallR(u, v) { return [lerp(W + 40, VP[0] + 150, u), lerp(lerp(-220, VP[1] - 104, u), lerp(H * 0.86, VP[1] + 92, u), v)]; }
      function quad(fn, u0, u1, v0, v1) { return [fn(u0, v0), fn(u1, v0), fn(u1, v1), fn(u0, v1)]; }
      var lit = [];
      [wallL, wallR].forEach(function (fn) { for (var u = 0.06; u < 0.9; u += 0.085) for (var v = 0.2; v < 0.86; v += 0.2) if (r() < (v > 0.6 ? 0.85 : 0.4)) lit.push(quad(fn, u, u + 0.052, v, v + 0.12)); });
      /* the people in the photo: real poses from the figure rig, in three depths */
      var crowd = [], nodes = [];
      function add(x, z, o) {
        o = Object.assign({ x: x, y: lerp(H * 0.6, H * 1.03, z), h: lerp(120, 560, z), dir: r() < 0.5 ? 1 : -1, hair: ['crop', 'bob', 'bun', 'long', 'beanie', 'hat', 'afro'][Math.floor(r() * 7)],
          lean: r() * 6 - 2, head: r() * 14 - 4, armF: [r() * 30 - 6, 10 + r() * 50], armB: [-r() * 24, 8 + r() * 20], legF: [r() * 16, -r() * 8], legB: [-r() * 16, -r() * 14] }, o || {});
        var f = figure(o); crowd.push({ z: z, polys: figPolys(f) }); return f;
      }
      for (i = 0; i < 26; i++) add(VP[0] - 330 + r() * 900, r() * 0.2);
      for (i = 0; i < 9; i++) { var mx = r() * W; add(mx, 0.27 + r() * 0.3); }
      [[1210, 0.72], [1420, 0.8], [1500, 0.6], [40, 0.74], [690, 0.36], [960, 0.3]].forEach(function (q) { add(q[0], q[1]); });
      [[150, 0.47], [352, 0.56], [566, 0.66]].forEach(function (q) { var f = add(q[0], q[1], { dir: 1, hair: 'crop', lean: 3, head: 2 }); nodes.push({ x: f.hp[0], y: f.hp[1], r: f.hs }); });
      crowd.sort(function (a, b) { return a.z - b.z; });

      /* ---- pink plate: the warm light. Shop windows, lamps as soft discs, the glow at the end of the street */
      clear();
      var g = ctx.createRadialGradient(VP[0] + 40, VP[1], 10, VP[0] + 40, VP[1], W * 0.5);
      g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.4, 'rgba(0,0,0,0.24)'); g.addColorStop(1, 'rgba(0,0,0,0.03)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      soft(ctx, 9, function (x) { ink(x, 0.75); lit.forEach(function (q) { path(x, q); x.fill(); }); });
      soft(ctx, 4, function (x) { for (i = 0; i < 30; i++) { var u = r(), side = r() < 0.5 ? wallL : wallR, c = side(0.1 + u * 0.8, 0.1 + r() * 0.3); ink(x, 0.3 + r() * 0.5); x.beginPath(); x.arc(c[0] + (side === wallL ? 40 : -40), c[1], 34 * (1 - u * 0.75) + 6, 0, TAU); x.fill(); } });
      soft(ctx, 24, function (x) { ink(x, 0.3); x.beginPath(); x.ellipse(VP[0] + 60, H * 0.8, W * 0.3, H * 0.14, 0, 0, TAU); x.fill(); });
      var covP = coverOf(ctx, W, H);
      /* ---- violet plate: the dark. Sky to ground, the walls, the crowd */
      clear();
      g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0.2)'); g.addColorStop(0.42, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      soft(ctx, 9, function (x) {
        ink(x, 0.42); path(x, quad(wallL, 0, 1, 0, 1)); x.fill(); ink(x, 0.36); path(x, quad(wallR, 0, 1, 0, 1)); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.7)'; lit.forEach(function (q) { path(x, q); x.fill(); });
      });
      [[0, 0.22, 8, 0.36], [0.22, 0.62, 5.5, 0.54], [0.62, 1.01, 3.5, 0.7]].forEach(function (lay) {
        soft(ctx, lay[2], function (x) {
          crowd.forEach(function (c) {
            if (c.z < lay[0] || c.z >= lay[1]) return;
            ink(x, lay[3] + (c.z - lay[0]) * 0.1); c.polys.forEach(function (q) { path(x, q); x.fill(); });
          });
        });
      });
      var covV = coverOf(ctx, W, H);
      printPlates(ctx, W, H, screenPlate(covP, W, H, 10, 67, 1), screenPlate(covV, W, H, 10, 22, 0.9), { seed: 'ppl-photo', hard: 3.4 });
      return { nodes: nodes };
    });
  }
  shot('ppl-c', 'From one, to the next, to the next.', function (S) {
    var L = F.look, f = crowdPhoto(), x0 = PC.x, y0 = PC.y, BASE = y0 + PC.h, s = 250, Y = 566, m = [MIS[0] * 0.55, MIS[1] * 0.55];
    var frame = G.rect(x0, y0, PC.w, PC.h, 30), clip = clipDef(S, 'ppc-f', G.poly(frame, true));
    castShadow(S, frame, 10, 15, 0.17, { smooth: false });
    ko(S, frame, { smooth: false });
    image(S, f.url, x0, y0, PC.w, PC.h, { clip: clip });
    var A = { x: 1046, hair: 'crop', eye: 'open', tilt: 10, heard: 1, tell: 1 }, Bq = { x: 1288, hair: 'bun', eye: 'wide', mouth: 'o', ear: 'lit', tilt: -5 };
    var nodes = f.data.nodes.map(function (n) { return { x: x0 + n.x, y: y0 + n.y, r: n.r * 0.86 }; });
    var TA = headT(A.x, Y, s, 1, A.tilt), back = TA([[-0.62, -0.06]])[0];
    /* the route the word took: a ring on each head that has heard, a line from one to the next */
    var route = [];
    nodes.concat([{ x: back[0], y: back[1], r: 0 }]).forEach(function (n, i, all) {
      if (!i) return;
      var a = all[i - 1], dx = n.x - a.x, dy = n.y - a.y, d = Math.hypot(dx, dy), p0 = [a.x + dx / d * (a.r + 6), a.y + dy / d * (a.r + 6)], p1 = [n.x - dx / d * (n.r + 6), n.y - dy / d * (n.r + 6)];
      route.push(bez(p0, [lerp(p0[0], p1[0], 0.33), lerp(p0[1], p1[1], 0.33) - d * 0.16], [lerp(p0[0], p1[0], 0.66), lerp(p0[1], p1[1], 0.66) - d * 0.16], p1, 18));
    });
    route.forEach(function (q) { ln(S, q, 'k', 17, { tex: null, amp: 0 }); });
    nodes.forEach(function (n) { ln(S, ell(n.x, n.y, n.r, n.r, 0, 36), 'k', 19, { tex: null, amp: 0, close: true }); });
    route.forEach(function (q) { ln(S, q, 'p', 7, { amp: 0 }); });
    nodes.forEach(function (n) { ln(S, ell(n.x, n.y, n.r, n.r, 0, 36), 'p', 8, { amp: 0, close: true }); });
    var EAR = headT(Bq.x, Y, s, 1, Bq.tilt)([[-0.07, 0.03]])[0];
    paperBust(S, Bq, 'pc1', Y, s, BASE, m);
    var BA = paperBust(S, A, 'pc0', Y, s, BASE, m);
    tellHand(S, BA, A, s, BASE, EAR);
    ln(S, frame, 'v', 3.5, { close: true, amp: 0 });
    /* names, above the plate */
    var top = headT(Bq.x, Y, s, 1, Bq.tilt)([[-0.5, -0.66]])[0];
    [['heard', nodes[1].x, nodes[1].y - nodes[1].r - 6], ['next', top[0] + 70, top[1] + 60]].forEach(function (c) {
      ln(S, [[c[1], c[2]], [c[1], y0 - 2]], 'k', 13, { tex: null, amp: 0, cap: 'butt' });
      ln(S, [[c[1], c[2]], [c[1], 122]], 'v', 5, { amp: 0, cap: 'butt' });
      L.label(S, c[0], c[1], 92, { size: 48 });
    });
  });

  /* ---------------------------------------------------------------- 10  the palette decision
     One subject, three ways to ink it. Three roles: has heard, heard it changed, not yet.
     2 inks: the third role is a screen of pink.  3 inks: it gets a spot ink.  By topic: each topic brings its own inks. */
  shot('palette', 'Two inks, three inks, or new inks for each topic.', function (S) {
    var L = F.look, s = 150, Y = 356, BASE = 566, m = [MIS[0] * 0.5, MIS[1] * 0.5];
    var PALS = [
      { name: '2 inks', pal: { p: OVERPRINT.p, v: OVERPRINT.v }, third: { ink: 'p', tone: 0.5, pitch: 8 }, chips: ['p', 'v'] },
      { name: '3 inks', pal: { p: OVERPRINT.p, v: OVERPRINT.v, t: mkInk('#00979D', 45, 'spot-teal') }, third: { ink: 't' }, chips: ['p', 't', 'v'] },
      { name: 'by topic', pal: { p: mkInk('#E9A21B', 67, 'tp-mustard'), v: mkInk('#1E3A70', 22, 'tp-navy'), t: mkInk('#C9482E', 45, 'tp-brick') }, third: { ink: 't' }, chips: ['p', 't', 'v'] }
    ];
    PALS.forEach(function (pp, k) {
      var cx = 372 + k * 600;
      withPal(pp.pal, function () {
        [{ x: cx + 135, hair: 'hat', eye: 'shut', mouth: 'flat', ink: 'v' },
          Object.assign({ x: cx, hair: 'crop', eye: 'wide', mouth: 'o' }, pp.third),
          { x: cx - 135, hair: 'bun', eye: 'happy', mouth: 'smile', ink: 'p' }].forEach(function (q, i) { paperBust(S, q, 'pl' + k + i, Y, s, BASE, m); });
        sh(S, [[cx - 292, BASE], [cx + 268, BASE], [cx + 268, BASE + 10], [cx - 292, BASE + 10]], 'k', { smooth: false });
        ln(S, [[cx - 292, BASE + 8], [cx + 268, BASE + 8]], 'v', 6, { amp: 0, cap: 'butt' });
        var n = pp.chips.length, cy = BASE + 136;
        pp.chips.forEach(function (ink, i) { sh(S, cutCircle(cx - 12 + (i - (n - 1) / 2) * 66, cy, 50, 'chip' + k + i, 40, 0.01), ink); });
      });
      L.label(S, pp.name, cx - 12, BASE + 268, { size: 50 });
    });
  });

  /* ---------------------------------------------------------------- 11  the transition decision
     Two ways from the gland scene to the nuclei scene, as three beats each.
     Hard cut: the stage is wiped clean between the scenes.  Match cut: the nine nuclei never leave; they move and reshape. */
  shot('transition', 'Wipe the stage clean, or carry the shapes across.', function (S) {
    var L = F.look, FW = 480, FH = 270, GAP = 60, X0 = 180, NUC = CLUSTER.cells.length, K = 24;
    function frame(x, y) { var q = G.rect(x, y, FW, FH, 16); castShadow(S, q, 7, 9, 0.16, { smooth: false }); ko(S, q, { smooth: false }); ln(S, q, 'v', 3.5, { close: true, amp: 0 }); }
    /* a closed outline as K points by length, starting to the right of its middle, turning the way ell() turns */
    function resamp(pts) {
      var q = area2(pts) < 0 ? pts.slice().reverse() : pts.slice(), c = centroid(q), best = 0, bd = 1e9, i, n = q.length;
      q.forEach(function (pt, j) { var a = Math.abs(Math.atan2(pt[1] - c[1], pt[0] - c[0])); if (a < bd) { bd = a; best = j; } });
      q = q.slice(best).concat(q.slice(0, best));
      var len = [0]; for (i = 0; i < n; i++) len.push(len[i] + Math.hypot(q[(i + 1) % n][0] - q[i][0], q[(i + 1) % n][1] - q[i][1]));
      var out = [], seg = 0;
      for (i = 0; i < K; i++) { var d = len[n] * i / K; while (len[seg + 1] < d) seg++; var t = (d - len[seg]) / (len[seg + 1] - len[seg] || 1), a = q[seg], b = q[(seg + 1) % n]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
      return out;
    }
    /* the nine shapes at t = 0 (nuclei round a gland), t = 1 (the touching cluster), or between */
    var order = CLUSTER.cells.map(function (c, i) { return { i: i, a: Math.atan2(c.seed[1] - 0.02, c.seed[0] + 0.12) }; }).sort(function (u, v) { return u.a - v.a; });
    function shapes(cx, cy, t) {
      return order.map(function (o, k) {
        var a = -Math.PI + TAU * (k + 0.5) / NUC, ca = Math.cos(a), sa = Math.sin(a), A = [];
        for (var j0 = 0; j0 < K; j0++) { var ph = TAU * j0 / K - a, ex = 16 * Math.cos(ph), ey = 10.5 * Math.sin(ph); A.push([cx + 80 * ca + ex * ca - ey * sa, cy + 80 * sa + ex * sa + ey * ca]); }
        var B = resamp(CLUSTER.cells[o.i].pts.map(function (u) { return [cx + (u[0] + 0.12) * 70, cy + (u[1] - 0.02) * 70]; })), e = smooth01(t);
        return A.map(function (pt, j) { return [lerp(pt[0], B[j][0], e), lerp(pt[1], B[j][1], e)]; });
      });
    }
    function beat(x, y, t) {
      var cx = x + FW / 2, cy = y + FH / 2;
      frame(x, y);
      if (t == null) return;
      if (t < 1) sh(S, ringShape(cx, cy, lerp(46, 70, t), lerp(106, 122, t), 48), 'p', t > 0 ? { tone: 0.3, pitch: 7 } : null);
      shapes(cx, cy, t).forEach(function (q) { sh(S, q, 'v'); });
      if (t === 1) order.forEach(function (o) { var sd = CLUSTER.cells[o.i].seed, px = cx + (sd[0] + 0.12) * 70, py = cy + (sd[1] - 0.02) * 70; ko(S, ell(px, py, 7.5, 7.5, 0, 12)); sh(S, ell(px, py, 4, 4, 0, 10), 'p', { tex: null }); });
    }
    [{ y: 208, name: 'hard cut', beats: [0, null, 1] }, { y: 648, name: 'match cut', beats: [0, 0.5, 1] }].forEach(function (row, ri) {
      row.beats.forEach(function (t, k) {
        var x = X0 + k * (FW + GAP);
        beat(x, row.y, t);
        if (k < 2) {
          var gx = x + FW + GAP / 2, gy = row.y + FH / 2;
          if (ri === 0) ln(S, [[gx, gy - 62], [gx, gy + 62]], 'v', 8, { amp: 0, cap: 'butt' });
          else sh(S, arrowPoly([gx - 22, gy], [gx + 24, gy], 9, 24, 22), 'p', { smooth: false });
        }
      });
      L.label(S, row.name, 960, row.y - 48, { size: 48 });
    });
  });

  /* ================================================================ REGISTER B, REDESIGN: cut paper in light
     The owner turned down the second pass of register B (less halftone, smaller offset) on 2026-11-30 and asked for
     a different way of making it. This is that way. The old shots (he-b, seg-b, ppl-b) stay above for the record.

     Every form is a piece of cut paper that takes light. A piece has a lit side and a shaded side (a smooth
     gradient), and it drops a soft shadow on whatever lies under it. Nothing is drawn with dot screens and the two
     plates sit in register. All pieces are painted on two canvases, one per ink (black = full ink), and the pair is
     printed once through a fixed grain screen: the same grain the owner liked in register C. The grain map is fixed,
     so in a moving shot the forms move and the grain stays on the paper. */
  var NOISE = {}, LIGHT = 52;            /* LIGHT: shade grows along this angle (degrees, clockwise from +x): light from the upper left */
  function noiseMap(seed, n) { var k = seed + ':' + n; if (!NOISE[k]) { var r = R(seed), a = new Float32Array(n); for (var i = 0; i < n; i++) a[i] = r(); NOISE[k] = a; } return NOISE[k]; }
  function litOpen(w, h, o) {
    function mk() { var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.lineCap = x.lineJoin = 'round'; return x; }
    var B = { P: mk(), V: mk(), w: w, h: h };
    if (o && o.flatSkin) B.M = mk();      /* skin mask (black = skin): only with o.flatSkin */
    return B;
  }
  /* the two painted plates -> one image. Full ink prints solid, no ink leaves clean paper, everything between is grain. */
  function litPrint(B, ctx, o) {
    o = o || {};
    var w = B.w, h = B.h, n = w * h, cp = B.P.getImageData(0, 0, w, h).data, cv = B.V.getImageData(0, 0, w, h).data, img = ctx.createImageData(w, h), d = img.data;
    var np = noiseMap('lit-p', n), nv = noiseMap('lit-v', n), K = o.hard || 3, lo = 0.5 / K, span = 1 - 1 / K, P = C.parse(PINK), V = C.parse(VIO);
    var cm = B.M ? B.M.getImageData(0, 0, w, h).data : null, T = o.skinTint == null ? 0.5 : o.skinTint, SC = o.skinCut == null ? 0.9 : o.skinCut;
    for (var i = 0, j = 0; i < n; i++, j += 4) {
      var a = clamp((1 - cp[j] / 255 - lo - np[i] * span) * K + 0.5, 0, 1), b = clamp((1 - cv[j] / 255 - lo - nv[i] * span) * K + 0.5, 0, 1);
      if (cm && cm[j] < 255) {            /* skin: one flat pink, no grain. Violet: solid where at least SC (eye, lid), else none (no soft shadow) */
        var m = 1 - cm[j] / 255, vv = 1 - cv[j] / 255;
        a = a + (T - a) * m;
        b = b + ((vv >= SC ? 1 : 0) - b) * m;
      }
      d[j] = 255 * (1 - a + a * P[0] / 255) * (1 - b + b * V[0] / 255);
      d[j + 1] = 255 * (1 - a + a * P[1] / 255) * (1 - b + b * V[1] / 255);
      d[j + 2] = 255 * (1 - a + a * P[2] / 255) * (1 - b + b * V[2] / 255);
      d[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  /* paint(B) on the whole stage, print it, lay it on the paper. key = cache name; key null = paint again every frame */
  function litStage(S, key, paint, o) {
    function make(ctx, W, H) { var B = litOpen(W, H, o); paint(B); litPrint(B, ctx, o); }
    var url;
    if (key) url = canvasOnce(key, F.W, F.H, make).url;
    else { var c = document.createElement('canvas'); c.width = F.W; c.height = F.H; make(c.getContext('2d'), F.W, F.H); url = c.toDataURL('image/png'); }
    image(S, url, 0, 0, F.W, F.H);
  }
  /* how much ink: a number (flat), [lit, ..., shade] (a gradient across the shape along LIGHT), or { r: [cx, cy, r0, r1], c: [...] } (round) */
  function inkOf(ctx, bb, sp, ang) {
    if (typeof sp === 'number') return 'rgba(0,0,0,' + sp + ')';
    var g, st = sp;
    if (sp.r) { g = ctx.createRadialGradient(sp.r[0], sp.r[1], sp.r[2], sp.r[0], sp.r[1], sp.r[3]); st = sp.c; }
    else { var a = (ang == null ? LIGHT : ang) * RAD, lx = Math.cos(a), ly = Math.sin(a), k = (Math.abs(bb.w * lx) + Math.abs(bb.h * ly)) / 2, cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2; g = ctx.createLinearGradient(cx - lx * k, cy - ly * k, cx + lx * k, cy + ly * k); }
    st.forEach(function (c, i) { g.addColorStop(i / (st.length - 1), 'rgba(0,0,0,' + c + ')'); });
    return g;
  }
  /* one piece of cut paper: its soft shadow falls on what is under it, it hides what is under it, then it takes its inks.
     o: p, v (ink per plate, see inkOf), drop: { dx, dy, blur, a } or false, smooth: false = straight cut, ang */
  function piece(B, pts, o) {
    o = o || {};
    var shape = pts.d ? pts : shapeOf(pts, o.smooth), path = new Path2D(shape.d), d = o.drop === false ? null : Object.assign({ dx: 4, dy: 6, blur: 10, a: 0.36 }, o.drop || {});
    B.V.save();
    if (d) { B.V.shadowColor = 'rgba(0,0,0,' + d.a + ')'; B.V.shadowBlur = d.blur; B.V.shadowOffsetX = d.dx; B.V.shadowOffsetY = d.dy; }
    B.V.fillStyle = '#fff'; B.V.fill(path); B.V.restore();
    B.P.fillStyle = '#fff'; B.P.fill(path);
    if (B.M) { B.M.fillStyle = o.skin ? '#000' : '#fff'; B.M.fill(path); }     /* a later piece covers skin under it */
    if (o.p) { B.P.fillStyle = inkOf(B.P, shape.bb, o.p, o.ang); B.P.fill(path); }
    if (o.v) { B.V.fillStyle = inkOf(B.V, shape.bb, o.v, o.ang); B.V.fill(path); }
    return shape;
  }
  /* add ink to one plate ('P' or 'V') inside a shape, without hiding what is there. o.white = take ink away, o.blur = soft */
  function tint(B, plate, pts, sp, o) {
    o = o || {};
    var shape = pts.d ? pts : shapeOf(pts, o.smooth), x = B[plate];
    x.save(); if (o.blur) x.filter = 'blur(' + o.blur + 'px)';
    x.fillStyle = o.white ? 'rgba(255,255,255,' + sp + ')' : inkOf(x, shape.bb, sp, o.ang); x.fill(new Path2D(shape.d)); x.restore();
    if (o.white && B.M && plate === 'P') { B.M.save(); if (o.blur) B.M.filter = 'blur(' + o.blur + 'px)'; B.M.fillStyle = 'rgba(255,255,255,' + sp + ')'; B.M.fill(new Path2D(shape.d)); B.M.restore(); }
  }
  function wipe(B, pts, a, o) { tint(B, 'P', pts, a == null ? 1 : a, Object.assign({ white: true }, o || {})); tint(B, 'V', pts, a == null ? 1 : a, Object.assign({ white: true }, o || {})); }
  function stroke(B, plate, pts, w, a, o) {
    o = o || {}; var x = B[plate];
    x.save(); x.strokeStyle = o.white ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')'; x.lineWidth = w; x.lineCap = o.cap || 'round';
    x.stroke(new Path2D(o.smooth ? G.smooth(pts, !!o.close) : G.poly(pts, !!o.close))); x.restore();
  }
  function clipTo(B, shape, fn) { var p = new Path2D(shape.d); B.P.save(); B.V.save(); B.P.clip(p); B.V.clip(p); try { fn(); } finally { B.P.restore(); B.V.restore(); } }

  /* the figure as a paper puppet: every limb is its own piece, so a joint shows as a small shadow. The far arm and
     the far leg stand in shade. pink coat = has heard, violet coat = not yet (the meaning kept from the other registers). */
  function litPerson(B, o) {
    var f = o.fig || figure(o), H = f.H, hd = !!o.heard, sm = { dx: 3, dy: 5, blur: 6, a: 0.62 };
    var coat = hd ? { p: [0.86, 1], v: [0, 0.04, 0.42] } : { v: [0.76, 1], p: [0, 0.15, 0.65] };
    var arm = hd ? { p: [0.7, 0.94], v: [0, 0, 0.2] } : { v: [0.6, 0.9], p: [0, 0, 0.3] };          /* the near arm catches the light */
    var far = hd ? { p: 1, v: [0.28, 0.55] } : { v: 1, p: [0.45, 0.8] };
    var leg = hd ? { v: [0.7, 1], p: [0, 0.35] } : { v: [0.82, 1], p: [0.55, 1] }, legFar = hd ? { v: 1, p: [0.45, 0.75] } : { v: 1, p: 1 };
    var skin = { p: [0.42, 0.6], skin: 1 }, dark = { v: 1, p: [0.5, 1] };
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
  /* the figure's shadow on the ground: its outline laid down along the ground, soft */
  function litGround(B, f, gy, kx, ky, a) {
    tint(B, 'V', uni(figPolys(f).map(function (q) { return q.map(function (p) { var h = gy - p[1]; return [p[0] + h * kx, gy + h * ky]; }); })), a, { blur: 6 });
  }

  /* ---------------------------------------------------------------- 08  People, register B redesigned
     The same bus stop and the same seven people. New: every figure is a paper puppet in light, the lamp throws a
     pool of light and the shadows are soft. The town is gone: the lamp, the shelter and the people are the place. The whisper arcs stay crisp on top. */
  shot('ppl-b2', 'It goes down the queue, one by one.', function (S) { busStopB(S, 'ppl-b2'); });
  /* the bus stop scene. key = cache name, o = print options (o.flatSkin: skin as one flat pink tint) */
  function busStopB(S, key, o) {
    var GY = 838, i;
    function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
    var SX = 968, SW = 600, SY = 356, PX = 1690, LX = 262, DX = 1358;
    var PPL = [
      { x: 400, h: 452, hair: 'hat', heard: 1, armF: [3, 8], armB: [-10, 6], legF: [6, -3], legB: [-7, -2], hem: 0.24, lean: -2, bag: 'case' },
      { x: 556, h: 404, hair: 'bob', heard: 1, armF: [10, 62], armB: [-4, 8], legF: [3, -1], legB: [-6, -2], hem: 0.19, lean: 1, head: 6, bag: 'tote', scarf: 1 },
      { x: 716, h: 426, hair: 'crop', heard: 1, lean: 15, head: -5, armF: [62, 114], armB: [-18, 22], legF: [15, -6], legB: [-17, -18], hem: 0.17, tell: 1 },
      { x: 908, h: 438, hair: 'bun', lean: -5, head: -8, eye: 'wide', armF: [-6, 22], armB: [-14, 10], legF: [2, -1], legB: [-9, -2], hem: 0.23, hear: 1 },
      { x: 1085, h: 416, hair: 'long', lean: 3, head: 20, eye: 'shut', armF: [22, 98], armB: [-2, 10], legF: [4, -2], legB: [-5, -2], hem: 0.21, phone: 1 },
      { x: 1250, h: 446, hair: 'beanie', lean: -1, head: 2, pocketF: 1, armF: [4, 16], armB: [-22, 14], legF: [7, -3], legB: [-8, -3], hem: 0.16, wide: 1.08, leash: 1, scarf: 1 },
      { x: 1470, h: 430, hair: 'afro', lean: 2, head: 4, eye: 'shut', armF: [26, 70], armB: [-6, 8], legF: [4, -2], legB: [-6, -2], hem: 0.22, brolly: 1 }
    ];
    var figs = PPL.map(function (o) { o.y = GY; o.fig = figure(o); return o.fig; });
    litStage(S, key, function (B) {
      var solid = { v: [0.74, 1], p: [0, 0.35] }, soft = { dx: 6, dy: 9, blur: 14, a: 0.34 };
      /* the lamp's light: a soft cone, and a pool on the ground */
      tint(B, 'P', [[LX + 96, 196], [LX + 150, 200], [LX + 560, GY], [LX - 150, GY]], [0.3, 0.12, 0.03], { ang: 90, blur: 22, smooth: false });
      tint(B, 'P', ell(LX + 210, GY + 30, 400, 34, 0, 40), 0.26, { blur: 16 });
      /* mid: the shelter. A pane of glass, posts, a roof, a bench */
      piece(B, rect(SX, SY, SW, GY - SY - 46), { v: [0.07, 0.2], drop: false, smooth: false });
      [[90, 80], [230, 32], [470, 90]].forEach(function (q) { tint(B, 'V', [[SX + q[0], SY], [SX + q[0] + q[1], SY], [SX + q[0] + q[1] - 150, GY - 46], [SX + q[0] - 150, GY - 46]], 0.75, { white: true, blur: 3, smooth: false }); });
      tint(B, 'V', rect(SX, SY, SW, 70), [0.4, 0], { ang: 90, smooth: false });                  /* the roof's shadow on the glass */
      piece(B, rect(SX + 60, GY - 128, 210, 12), Object.assign({ smooth: false, drop: soft }, solid));
      [SX + 76, SX + 245].forEach(function (x) { piece(B, rect(x, GY - 116, 9, 116), Object.assign({ smooth: false, drop: false }, solid)); });
      piece(B, rect(SX, GY - 52, SW, 10), Object.assign({ smooth: false, drop: false }, solid));
      [SX, SX + SW / 2, SX + SW].forEach(function (x) { piece(B, rect(x - 7, SY - 10, 14, GY - SY + 10), Object.assign({ smooth: false, drop: soft }, solid)); });
      piece(B, [[SX - 44, SY - 34], [SX + SW + 70, SY - 34], [SX + SW + 70, SY - 14], [SX + SW + 40, SY - 4], [SX - 44, SY - 4]], Object.assign({ smooth: false, drop: { dx: 8, dy: 12, blur: 18, a: 0.4 } }, solid));
      /* the stop sign and the lamp */
      piece(B, rect(PX - 5, 262, 10, GY - 262), Object.assign({ smooth: false, drop: soft }, solid));
      piece(B, ringShape(PX, 232, 38, 52, 40), Object.assign({ drop: soft }, solid));
      piece(B, rect(PX - 26, 224, 52, 16), Object.assign({ smooth: false, drop: false }, solid));
      piece(B, rect(LX - 6, 250, 12, GY - 250), Object.assign({ smooth: false, drop: soft }, solid));
      piece(B, rect(LX - 13, GY - 70, 26, 70), Object.assign({ smooth: false, drop: soft }, solid));
      stroke(B, 'V', bez([LX, 256], [LX, 180], [LX + 40, 168], [LX + 96, 176], 14), 11, 1);
      piece(B, [[LX + 84, 170], [LX + 150, 178], [LX + 140, 200], [LX + 84, 196]], Object.assign({ smooth: false, drop: false }, solid));
      tint(B, 'P', [[LX + 90, 197], [LX + 140, 201], [LX + 138, 208], [LX + 90, 204]], 1, { smooth: false });   /* the lit lamp glass */
      piece(B, rect(120, GY, 1680, 7), { v: 1, drop: false, smooth: false });
      /* the dog (drawn before the people's shadows fall, in front of them later) */
      var dogP = [capsule([DX - 34, GY - 52], [DX + 30, GY - 56], 19, 17, 8), capsule([DX + 30, GY - 60], [DX + 54, GY - 86], 14, 13, 6), capsule([DX + 56, GY - 88], [DX + 82, GY - 82], 11, 7, 6),
        capsule([DX - 36, GY - 46], [DX - 40, GY - 4], 7, 5, 4), capsule([DX - 24, GY - 46], [DX - 22, GY - 4], 7, 5, 4), capsule([DX + 24, GY - 46], [DX + 22, GY - 4], 7, 5, 4), capsule([DX + 34, GY - 46], [DX + 38, GY - 4], 7, 5, 4),
        capsule([DX - 50, GY - 60], [DX - 70, GY - 92], 6, 3, 4)];
      figs.forEach(function (f) { litGround(B, f, GY + 5, 0.26, 0.1, 0.32); });
      tint(B, 'V', uni(dogP.map(function (q) { return q.map(function (p) { var h = GY + 5 - p[1]; return [p[0] + h * 0.26, GY + 5 + h * 0.1]; }); })), 0.3, { blur: 5 });
      for (i = PPL.length - 1; i >= 0; i--) (function (o) {
        var H = o.h;
        o.under = function (f, pc) {
          if (o.bag === 'case') { var c = f.handB; pc(G.rect(c[0] - H * 0.085, c[1] + H * 0.035, H * 0.17, H * 0.12, 5), { v: 1, p: [0.5, 1] }, { smooth: false }); stroke(B, 'V', arcP(c[0], c[1] + H * 0.04, H * 0.03, Math.PI, TAU, 8), 4, 1); }
          if (o.brolly) { var u = f.handF, tip = [u[0] + 26, GY]; pc(capsule([u[0] - 2, u[1] - 4], [tip[0] - 2, tip[1] - 16], 11, 5, 5), { v: 1, p: [0.5, 1] }); stroke(B, 'V', [[tip[0] - 2, tip[1] - 16], tip], 4, 1); stroke(B, 'V', arcP(u[0] - 16, u[1] - 30, 12, -0.2, Math.PI + 0.3, 8), 5, 1); }
        };
        o.mid = function (f, pc) {
          if (o.bag === 'tote') { var c = f.handF, q = [[c[0] - H * 0.075, c[1] + H * 0.03], [c[0] + H * 0.075, c[1] + H * 0.03], [c[0] + H * 0.09, c[1] + H * 0.2], [c[0] - H * 0.09, c[1] + H * 0.2]]; stroke(B, 'V', arcP(c[0], c[1] + H * 0.035, H * 0.045, Math.PI, TAU, 8), 4, 1); pc(q, { v: [0.22, 0.55] }, { smooth: false }); stroke(B, 'V', q, 3, 1, { close: true }); }
        };
        o.over = function (f, pc) {
          if (o.phone) { var c = f.handF, d = f.dir; pc(place(G.rect(-9, -19, 18, 38, 4), c[0] + d * 6, c[1] - 12, 1, 18 * d), { v: 1, p: 1 }, { smooth: false }); }
          if (o.leash) stroke(B, 'V', bez(f.handB, [f.handB[0] + 30, f.handB[1] + 60], [DX + 20, GY - 150], [DX + 40, GY - 76], 14), 3, 1);
        };
        litPerson(B, o);
      })(PPL[i]);
      piece(B, uni(dogP), { v: [0.42, 0.9], p: [0, 0.3], drop: { dx: 3, dy: 4, blur: 7, a: 0.4 } });
      piece(B, blob(DX + 46, GY - 84, 11, 'dog-ear', { n: 8, jit: 0.1, sy: 1.5, rot: 20 }), { v: 1, drop: { dx: 2, dy: 3, blur: 5, a: 0.4 } });
      tint(B, 'V', ell(DX + 84, GY - 83, 4.5, 4.5, 0, 8), 1); tint(B, 'V', ell(DX + 62, GY - 92, 2.6, 2.6, 0, 8), 1);
      stroke(B, 'V', [[DX + 36, GY - 70], [DX + 50, GY - 62]], 5, 1);
      [[SX + 396, 1], [SX + 452, -1]].forEach(function (q) {            /* two pigeons on the roof */
        var x = q[0], d = q[1], gy = SY - 34, bp = [ell(x, gy - 20, 21, 13, -14 * d, 14), ell(x + 17 * d, gy - 37, 8.5, 8.5, 0, 10), [[x - 14 * d, gy - 24], [x - 40 * d, gy - 12], [x - 16 * d, gy - 10]], [[x + 24 * d, gy - 39], [x + 34 * d, gy - 35], [x + 24 * d, gy - 33]]];
        piece(B, uni(bp), { v: [0.6, 1], drop: { dx: 3, dy: 4, blur: 6, a: 0.4 } }); stroke(B, 'V', [[x - 3, gy - 9], [x - 4, gy]], 2.5, 1); stroke(B, 'V', [[x + 5, gy - 9], [x + 6, gy]], 2.5, 1);
      });
    }, o);
    /* the word in the air, crisp: from the hand to the ear */
    var a = PPL[2].fig, b = PPL[3].fig, o1 = [a.handF[0] + 16, a.handF[1] - 6], ear = b.T([[-0.07, 0.03]])[0], aim = Math.atan2(ear[1] - o1[1], ear[0] - o1[0]);
    [16, 31, 46].forEach(function (rr, k) {
      var arc = arcP(o1[0], o1[1], rr, aim - 0.8 + k * 0.06, aim + 0.8 - k * 0.06, 12);
      ln(S, arc, 'k', 13, { tex: null, amp: 0 }); ln(S, arc, 'p', 6, { amp: 0 });
    });
  }

  /* ---------------------------------------------------------------- 05  InstanSeg, register B redesigned
     The nuclei are round forms in light, one soft mass. The loupe lies over them and throws its own shadow.
     Under the glass: flat pixels, each with an arrow to its seed, each in the ink of the seed it chose. */
  shot('seg-b2', 'Under the glass, each pixel has chosen its seed.', function (S) {
    var L = F.look, cx = 800, cy = 548, s = 300, LX = 962, LY = 520, R0 = 300, R1 = 334, Z = 372, ZC = [0.53, -0.1], PIT = 40;
    function P(pts) { return place(pts, cx, cy, s); }
    function toPx(u) { return [LX + (u[0] - ZC[0]) * Z, LY + (u[1] - ZC[1]) * Z]; }
    litStage(S, 'seg-b2', function (B) {
      var big = CLUSTER.cells.map(function (c) { return P(place(mv(c.pts, -c.seed[0], -c.seed[1]), c.seed[0], c.seed[1], 1.035)); });
      tint(B, 'V', many(big.map(function (q) { return mv(q, 20, 30); })), 0.34, { blur: 26 });
      big.forEach(function (q, i) {
        var c = centroid(q), rad = CLUSTER.cells[i].r * s, hx = c[0] - rad * 0.34, hy = c[1] - rad * 0.4;
        piece(B, q, { p: { r: [hx, hy, rad * 0.06, rad * 1.25], c: [0.34, 0.86, 1] }, v: { r: [hx, hy, rad * 0.7, rad * 1.9], c: [0, 0.7] }, drop: { dx: 6, dy: 9, blur: 18, a: 0.5 } });
      });
      /* the handle, then the glass */
      var ha = 0.72, h0 = [LX + (R1 - 6) * Math.cos(ha), LY + (R1 - 6) * Math.sin(ha)], h1 = [LX + (R1 + 300) * Math.cos(ha), LY + (R1 + 300) * Math.sin(ha)], hm = [LX + (R1 + 54) * Math.cos(ha), LY + (R1 + 54) * Math.sin(ha)];
      tint(B, 'V', mv(capsule(h0, h1, 20, 30), 16, 24), 0.36, { blur: 20 });
      tint(B, 'V', ell(LX + 18, LY + 28, R1, R1, 0, 72), 0.4, { blur: 28 });
      piece(B, capsule(h0, hm, 15, 15), { p: [0.75, 1], v: [0, 0.3], drop: false });
      piece(B, capsule(hm, h1, 24, 30), { v: [0.7, 1], p: [0.3, 1], drop: { dx: 3, dy: 4, blur: 8, a: 0.4 } });
      stroke(B, 'V', [[hm[0] + 26 * Math.cos(ha) + 9, hm[1] + 26 * Math.sin(ha) - 12], [h1[0] - 10 * Math.cos(ha) + 12, h1[1] - 10 * Math.sin(ha) - 15]], 5, 0.55, { white: true });
      var edge = shapeOf(ell(LX, LY, R0 + 2, R0 + 2, 0, 72), false);
      wipe(B, edge);
      var INST = { 5: 'pink', 2: 'vio', 6: 'plum', 1: 'vt', 3: 'pt', 7: 'vt', 0: 'pt', 4: 'pt', 8: 'vt' };
      var sq = { pink: [], vio: [], plum: [], vt: [], pt: [], bg: [] }, arr = { k: [], v: [] }, n = Math.ceil(R0 / PIT) + 1, i, j;
      for (i = -n; i <= n; i++) for (j = -n; j <= n; j++) {
        var px = LX + (i + 0.5) * PIT, py = LY + (j + 0.5) * PIT;
        if (Math.hypot(px - LX, py - LY) > R0 + PIT) continue;
        var u = [ZC[0] + (px - LX) / Z, ZC[1] + (py - LY) / Z], ci = CLUSTER.at(u[0], u[1]), key = ci < 0 ? 'bg' : INST[ci], g = 2.5;
        sq[key].push([[px - PIT / 2 + g, py - PIT / 2 + g], [px + PIT / 2 - g, py - PIT / 2 + g], [px + PIT / 2 - g, py + PIT / 2 - g], [px - PIT / 2 + g, py + PIT / 2 - g]]);
        if (ci < 0) continue;
        var sd = toPx(CLUSTER.cells[ci].seed), dd = Math.hypot(sd[0] - px, sd[1] - py);
        if (dd < PIT * 0.9) continue;
        var ux = (sd[0] - px) / dd, uy = (sd[1] - py) / dd, hl = PIT * 0.34;
        arr[key === 'pink' || key === 'pt' || key === 'vt' ? 'v' : 'k'].push(arrowPoly([px - ux * hl, py - uy * hl], [px + ux * hl, py + uy * hl], 4.5, 15, 13));
      }
      clipTo(B, edge, function () {
        tint(B, 'V', edge, 0.05);
        if (sq.bg.length) tint(B, 'V', many(sq.bg, false), 0.06);
        tint(B, 'P', many(sq.pink.concat(sq.plum), false), 1);
        if (sq.pt.length) tint(B, 'P', many(sq.pt, false), 0.3);
        tint(B, 'V', many(sq.vio.concat(sq.plum), false), 1);
        if (sq.vt.length) tint(B, 'V', many(sq.vt, false), 0.26);
        if (arr.v.length) tint(B, 'V', many(arr.v, false), 1);
        if (arr.k.length) wipe(B, many(arr.k, false));
        [[5, 'V'], [2, 'P'], [6, 'P']].forEach(function (q) { var o = toPx(CLUSTER.cells[q[0]].seed); wipe(B, ell(o[0], o[1], 34, 34, 0, 28)); tint(B, q[1], ell(o[0], o[1], 17.5, 17.5, 0, 20), 1); });
        tint(B, 'V', edge, { r: [LX, LY, R0 * 0.8, R0 + 2], c: [0, 0.22] });                       /* the glass darkens toward its rim */
        [[-0.52, R0 * 0.2], [-0.2, R0 * 0.07]].forEach(function (q) { var x0 = LX + q[0] * R0; wipe(B, [[x0 - R0, LY + R0], [x0 - R0 + q[1], LY + R0], [x0 + R0 + q[1], LY - R0], [x0 + R0, LY - R0]], 0.2, { smooth: false }); });
      });
      piece(B, ringShape(LX, LY, R0, R1), { v: [0.66, 1], p: [0, 0.2, 0.75], drop: { dx: 5, dy: 8, blur: 14, a: 0.45 } });
      stroke(B, 'V', arcP(LX, LY, (R0 + R1) / 2 - 4, -2.75, -1.7, 20), 7, 0.6, { white: true });
    });
    /* one name, on the seed the light is on */
    var so = toPx(CLUSTER.cells[2].seed), tx = 1610, ty = 170, e0 = [so[0] + 30, so[1] - 16], e1 = [tx - 92, ty + 8];
    ln(S, [e0, e1], 'k', 13, { tex: null, amp: 0, cap: 'butt' });
    ln(S, [e0, e1], 'v', 5, { amp: 0 });
    L.label(S, 'seed', tx, ty, { size: 56 });
  });

  /* ---------------------------------------------------------------- 02  H&E, register B redesigned
     The same loupe, slide and two filters, as cut paper in light: the glass darkens toward its rim, each cell is
     paler at the lumen and full pink at its base, each nucleus is a small round form. */
  function litLens(B, cx, cy, rad, s, mode) {
    var edge = shapeOf(ell(cx, cy, rad, rad, 0, 72), false), all = [];
    TISSUE.glands.forEach(function (g) { g.m.cells.forEach(function (c) { all.push({ g: g, c: c, poly: gPts(g, c.poly, cx, cy, s), o: place([[g.x, g.y]], cx, cy, s)[0] }); }); });
    wipe(B, edge);
    clipTo(B, edge, function () {
      if (mode !== 'h') {
        tint(B, 'P', stromaShape(ell(cx, cy, rad, rad, 0, 72), cx, cy, s, false), { r: [cx, cy, 0, rad], c: [0.1, 0.2] });
        TISSUE.fibres.forEach(function (f) { stroke(B, 'P', place(f, cx, cy, s), s * 0.026, 0.6, { smooth: true }); });
        all.forEach(function (q) { var k = q.g.s * s; tint(B, 'P', q.poly, { r: [q.o[0], q.o[1], k * 0.34, k * 0.98], c: [0.3, 0.8, 1] }); });
      } else tint(B, 'V', edge, 0.04);
      if (mode === 'both') all.forEach(function (q) { var k = q.g.s * s; tint(B, 'V', q.poly, { r: [q.o[0] - k * 0.3, q.o[1] - k * 0.4, k * 0.7, k * 1.6], c: [0, 0.34] }); });
      all.forEach(function (q) {
        var np = nucPts(q.g, q.c.nuc, cx, cy, s), c = centroid(np), k = q.c.nuc.rr * q.g.s * s;
        if (mode === 'e') { tint(B, 'P', nucPts(q.g, q.c.nuc, cx, cy, s, 0.94), 1, { white: true }); return; }
        tint(B, 'V', mv(np, 2, 3), 0.4, { blur: 3 });
        tint(B, 'V', np, { r: [c[0] - k * 0.35, c[1] - k * 0.4, k * 0.1, k * 1.5], c: [0.55, 1] });
      });
      if (mode !== 'e') TISSUE.fibro.forEach(function (f) { tint(B, 'V', fibroPts(f, cx, cy, s), 0.92); });
      tint(B, 'V', edge, { r: [cx, cy, rad * 0.78, rad], c: [0, 0.2] });
      [[-0.5, rad * 0.2], [-0.2, rad * 0.072]].forEach(function (q) { var x0 = cx + q[0] * rad; wipe(B, [[x0 - rad, cy + rad], [x0 - rad + q[1], cy + rad], [x0 + rad + q[1], cy - rad], [x0 + rad, cy - rad]], 0.22, { smooth: false }); });
    });
  }
  function litRing(B, cx, cy, r0, r1, ink) {
    piece(B, ringShape(cx, cy, r0, r1), Object.assign({ drop: { dx: 5, dy: 8, blur: 14, a: 0.45 } }, ink === 'v' ? { v: [0.66, 1], p: [0, 0.2, 0.75] } : { p: [0.8, 1], v: [0, 0, 0.45] }));
    stroke(B, 'V', arcP(cx, cy, (r0 + r1) / 2 - (r1 - r0) * 0.1, -2.75, -1.7, 20), Math.max(3, (r1 - r0) * 0.2), 0.6, { white: true });
    if (ink === 'p') stroke(B, 'P', arcP(cx, cy, (r0 + r1) / 2 - (r1 - r0) * 0.1, -2.75, -1.7, 20), Math.max(3, (r1 - r0) * 0.2), 0.5, { white: true });
  }
  shot('he-b2', 'Each filter lets one stain through.', function (S) {
    var cx = 850, cy = 505, R0 = 338, R1 = 372, HL = [1480, 292], EL = [1480, 748], LR = 168;
    litStage(S, 'he-b2', function (B) {
      /* the slide, lying flat */
      var A = [96, 908], Bq = [640, 804], Cq = [694, 874], D = [150, 986], slide = [A, Bq, Cq, D];
      function onSlide(u, v) { return [A[0] + (Bq[0] - A[0]) * u + (D[0] - A[0]) * v, A[1] + (Bq[1] - A[1]) * u + (D[1] - A[1]) * v]; }
      piece(B, slide, { v: [0.05, 0.16], smooth: false, drop: { dx: 8, dy: 14, blur: 18, a: 0.4 } });
      piece(B, [D, Cq, [Cq[0], Cq[1] + 9], [D[0], D[1] + 9]], { v: [0.5, 0.8], smooth: false, drop: false });
      piece(B, [onSlide(0, 0), onSlide(0.19, 0), onSlide(0.19, 1), onSlide(0, 1)], { v: [0.6, 0.86], smooth: false, drop: false });
      [0.3, 0.52, 0.74].forEach(function (v) { stroke(B, 'V', [onSlide(0.035, v), onSlide(0.155, v)], 5, 0.9, { white: true }); });
      wipe(B, [onSlide(0.3, 0), onSlide(0.36, 0), onSlide(0.3, 1), onSlide(0.24, 1)], 0.6, { smooth: false });
      var sec = onSlide(0.62, 0.5), rs = R('heb-specks');
      piece(B, blob(sec[0], sec[1], 62, 'heb-sec', { n: 12, jit: 0.14, sy: 0.4, rot: -10.8 }), { p: [0.6, 1], drop: false });
      for (var i = 0; i < 9; i++) { var an = rs() * TAU, rr = 12 + rs() * 40; tint(B, 'V', ell(sec[0] + rr * Math.cos(an), sec[1] + rr * 0.4 * Math.sin(an) - rr * 0.19 * Math.cos(an), 6, 3.4, -10.8, 10), 1); }
      stroke(B, 'V', ell(sec[0], sec[1], 30, 13, -10.8, 24), 5, 1, { close: true });
      /* the cone of view from the slide up to the loupe: light, so it is the absence of shade around it */
      var c0 = [cx + R1 * Math.cos(2.86), cy + R1 * Math.sin(2.86)], c1 = [cx + R1 * Math.cos(1.82), cy + R1 * Math.sin(1.82)];
      tint(B, 'V', [[sec[0] - 30, sec[1] + 4], c0, c1, [sec[0] + 30, sec[1] - 4]], [0.02, 0.16], { ang: 100, smooth: false, blur: 4 });
      /* arms and filters */
      [HL, EL].forEach(function (q) {
        var a = Math.atan2(q[1] - cy, q[0] - cx), p0 = [cx + (R1 - 14) * Math.cos(a), cy + (R1 - 14) * Math.sin(a)];
        piece(B, capsule(p0, q, 15, 15), { v: [0.66, 1], p: [0, 0.5], drop: { dx: 10, dy: 15, blur: 16, a: 0.36 } });
        stroke(B, 'V', [[p0[0] + 24 * Math.cos(a) - 5 * Math.sin(a), p0[1] + 24 * Math.sin(a) - 5], [q[0] - (LR + 30) * Math.cos(a), q[1] - (LR + 30) * Math.sin(a) - 5]], 3.5, 0.6, { white: true });
      });
      [[HL, 'h', 'v'], [EL, 'e', 'p']].forEach(function (q) {
        tint(B, 'V', ell(q[0][0] + 14, q[0][1] + 21, LR + 20, LR + 20, 0, 60), 0.4, { blur: 22 });
        litLens(B, q[0][0], q[0][1], LR + 2, 122, q[1]);
        litRing(B, q[0][0], q[0][1], LR, LR + 20, q[2]);
      });
      tint(B, 'V', ell(cx + 18, cy + 28, R1, R1, 0, 72), 0.42, { blur: 30 });
      litLens(B, cx, cy, R0 + 2, 232, 'both');
      litRing(B, cx, cy, R0, R1, 'v');
      [HL, EL].forEach(function (q) {
        var a = Math.atan2(q[1] - cy, q[0] - cx), bx = cx + (R1 - 16) * Math.cos(a), by = cy + (R1 - 16) * Math.sin(a);
        wipe(B, ell(bx, by, 13, 13, 0, 20)); tint(B, 'V', ell(bx, by, 7, 7, 0, 16), 1);
      });
    });
    numB(S, 'H', 1752, HL[1], 210, 'v');
    numB(S, 'E', 1752, EL[1], 210, 'p');
  });

  /* 08 again, skin as one flat pale pink tint (no grain), so small faces and hands do not print as speckle */
  shot('ppl-b3', 'It goes down the queue, one by one.', function (S) { busStopB(S, 'ppl-b3', { flatSkin: 1, skinTint: 0.5, skinCut: 0.9 }); });

  /* ==== TAIL ==== */
  F.film({ id: 'specimen', name: 'adv style specimen', voice: 'af_heart', allow: ['noLean', 'filmSize', 'firstCard', 'offCentre', 'tooSmall', 'noFocus'],
    shots: SHOTS.map(function (s) { return { id: s.id, say: s.say, draw: s.draw }; }) });
})();
