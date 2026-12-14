/* Fable kit — chart and annotation helpers built only from kernel pens. Topic-neutral. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, K = (F.kit = {});

  /* Fable.geo, shape moves (pure: new arrays, nothing drawn). Points are [[x, y], ...], as L.path and geo.fn give.
     Angles in degrees, positive = counter-clockwise as seen on screen (y grows down), same as L.arc and L.angle.
     Never shadows a kernel name. */
  function addGeo(name, fn) { if (G[name]) throw new Error('Fable.geo.' + name + ' exists already'); G[name] = fn; }
  addGeo('move', function (pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); });
  addGeo('turn', function (pts, cx, cy, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return pts.map(function (p) { var x = p[0] - cx, y = p[1] - cy; return [cx + x * c + y * s, cy - x * s + y * c]; });
  });
  addGeo('scale', function (pts, cx, cy, k) { return pts.map(function (p) { return [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]; }); });
  /* m points -> n > m points on the same polyline: every original point is kept, the extra ones sit on its segments,
     spread by length. The shape drawn from the result is the same shape. */
  function upsample(P, n) {
    var m = P.length, cum = [0], i, k, out = new Array(n);
    for (i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    var total = cum[m - 1], idx = [0];
    if (m < 2 || !(total > 0)) { for (k = 0; k < n; k++) out[k] = [P[0][0], P[0][1]]; return out; }
    for (i = 1; i < m; i++) idx.push(Math.min(n - (m - i), Math.max(idx[i - 1] + 1, Math.round(cum[i] / total * (n - 1)))));
    for (i = 0; i < m - 1; i++) for (k = idx[i]; k < idx[i + 1]; k++) {
      var t = (k - idx[i]) / (idx[i + 1] - idx[i]);
      out[k] = [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
    }
    out[n - 1] = [P[m - 1][0], P[m - 1][1]];
    return out;
  }
  /* pointwise mix of two shapes: q = 0 gives A, q = 1 gives B. Unequal point counts: the shorter one gets extra points
     on its own outline first, so both ends still draw the exact shapes. */
  addGeo('tween', function (A, B, q) {
    if (!A.length || !B.length) throw new Error('Fable.geo.tween: a shape has no points');
    if (A.length < B.length) A = upsample(A, B.length); else if (B.length < A.length) B = upsample(B, A.length);
    return A.map(function (p, i) { return [p[0] + (B[i][0] - p[0]) * q, p[1] + (B[i][1] - p[1]) * q]; });
  });
  /* area centroid of a closed polygon; the mean of the points when it has no area (a line, one point) */
  addGeo('centroid', function (pts) {
    var n = pts.length, a = 0, x = 0, y = 0, i;
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n], k = p[0] * q[1] - q[0] * p[1];
      a += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k;
    }
    if (Math.abs(a) > 1e-9) return [x / (3 * a), y / (3 * a)];
    x = 0; y = 0; for (i = 0; i < n; i++) { x += pts[i][0] / n; y += pts[i][1] / n; }
    return [x, y];
  });
  /* n corners on a circle; deg0 = the first corner's angle (default: a flat side at the bottom) */
  addGeo('regular', function (n, cx, cy, r, deg0) {
    var a0 = deg0 == null ? -90 + 180 / n : deg0, out = [];
    for (var i = 0; i < n; i++) { var a = (a0 + 360 * i / n) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy - r * Math.sin(a)]); }
    return out;
  });
  /* the point a part t (0..1) of the way from (x1, y1) to (x2, y2) */
  addGeo('along', function (x1, y1, x2, y2, t) { return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]; });

  K.scale = function (d0, d1, r0, r1) {
    var f = function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
    f.inv = function (p) { return d0 + (p - r0) / (r1 - r0) * (d1 - d0); };
    f.dom = [d0, d1]; f.range = [r0, r1];
    return f;
  };
  K.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('-', '−'); };

  /* ---- motion maps (pure: numbers in, numbers out, nothing drawn). What moves is a scene number (c.v) driven by a
     beat's `set`; these say where a thing is for a given value. Angles in degrees, counter-clockwise on screen. */
  function xy(p) { return Array.isArray(p) ? p : [p.x, p.y]; }
  var DEG = 180 / Math.PI;
  /* K.onCurve(pts, u, even) — riding a path. u = 0..1 along the point list (for points from Fable.geo.fn: along its x
     range); even = true makes u the share of the path's length (even speed). Gives the point (x, y), the unit tangent
     (tx, ty), the unit normal on the upper side (nx, ny), the tangent's angle ang, the length travelled s and the
     whole length len (a wheel of radius r has turned s / r radians). */
  K.onCurve = function (pts, u, even) {
    var n = pts.length, cum = [0], i;
    if (!n) throw new Error('Fable.kit.onCurve: the path has no points');
    for (i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var len = cum[n - 1];
    u = Math.max(0, Math.min(1, +u || 0));
    function at(f) {                                   /* f = 0..1 -> [x, y, s] */
      f = Math.max(0, Math.min(1, f));
      if (n < 2) return [pts[0][0], pts[0][1], 0];
      var k, t;
      if (even) {
        var tg = f * len; k = 0;
        while (k < n - 2 && cum[k + 1] < tg) k++;
        t = cum[k + 1] > cum[k] ? (tg - cum[k]) / (cum[k + 1] - cum[k]) : 0;
      } else { var g = f * (n - 1); k = Math.min(n - 2, Math.floor(g)); t = g - k; }
      return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t, cum[k] + (cum[k + 1] - cum[k]) * t];
    }
    var p = at(u), e = n > 1 ? 0.5 / (n - 1) : 0, a = at(u - e), b = at(u + e), tx = b[0] - a[0], ty = b[1] - a[1], h = Math.hypot(tx, ty);
    if (h > 0) { tx /= h; ty /= h; } else { tx = 1; ty = 0; }
    var nx = ty, ny = -tx;
    if (ny > 0) { nx = -nx; ny = -ny; }
    return { x: p[0], y: p[1], tx: tx, ty: ty, nx: nx, ny: ny, ang: Math.atan2(-ty, tx) * DEG, s: p[2], len: len };
  };
  /* K.hop(a, b, u, height) — one thrown hop from point a to point b, u = 0..1. The first 0.8 of u is the flight (x even,
     y a parabola `height` px above the straight line; default from the distance), the rest is the landing.
     Gives the point (x, y), the direction of travel (vx, vy, and its angle ang), air = 0..1 height on the arc (0 on
     the ground), and squash: draw the mover (1 + squash) long along ang and (1 - squash) across; it is a little
     long in the air and pressed flat on landing (negative), round again at u = 1. */
  K.hop = function (a, b, u, height) {
    a = xy(a); b = xy(b); u = Math.max(0, Math.min(1, +u || 0));
    var dx = b[0] - a[0], dy = b[1] - a[1], h = height == null ? 40 + 0.18 * Math.hypot(dx, dy) : +height, FLY = 0.8;
    var f = Math.min(1, u / FLY), vx = dx, vy = dy - 4 * h * (1 - 2 * f), air = 4 * f * (1 - f), sq;
    if (u < FLY) sq = 0.1 * Math.sin(Math.PI * f);
    else sq = -0.3 * Math.sin(Math.PI * (u - FLY) / (1 - FLY));
    if (Math.abs(sq) < 1e-9) sq = 0;
    return { x: a[0] + dx * f, y: a[1] + dy * f - h * air, vx: vx, vy: vy, ang: Math.atan2(-vy, vx) * DEG, squash: sq, air: air };
  };
  /* K.steps(v, n) — a number that runs 0..n as a step counter: i = the step it is in (0..n-1), u = 0..1 inside that
     step, done = whole steps finished (0..n). Move v with `as: 'linear'` and every step takes the same time. */
  K.steps = function (v, n) {
    n = Math.max(1, Math.round(n)); v = Math.max(0, Math.min(n, +v || 0));
    var i = Math.min(n - 1, Math.floor(v + 1e-9));
    return { i: i, u: Math.max(0, Math.min(1, v - i)), done: Math.min(n, Math.floor(v + 1e-9)) };
  };
  /* K.sim(start, next, count) — a process with memory, worked out once: [s0, s1, ..., s_count], s[k + 1] = next(s[k], k).
     Call it at the top of the film file; each frame then looks up the states around the current step. */
  K.sim = function (start, next, count) {
    var out = [start];
    for (var k = 0; k < count; k++) out.push(next(out[k], k));
    return out;
  };
  /* K.trail(map, uMax, samples) — where a mover has been: the points map(u) for u from 0 up to uMax, `samples` (24) to
     each unit of u, at fixed u values plus the end, so the drawn trail grows and never swims. map gives [x, y] or
     { x, y }. Always 2+ points, ready for L.path. */
  K.trail = function (map, uMax, samples) {
    var n = Math.max(1, Math.round(samples || 24)), out = [], last = null;
    uMax = Math.max(0, +uMax || 0);
    function add(u) { var p = xy(map(u)); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) { last = [p[0], p[1]]; out.push(last); } }
    for (var k = 0; k / n < uMax - 1e-9; k++) add(k / n);
    add(uMax);
    if (out.length < 2) out.push([out[0][0], out[0][1]]);
    return out;
  };
  /* K.tweenBox(a, b, u, lift) — a box on its way from box a to box b, u = 0..1 (drive u with a scene number: the
     beat's `as` gives the easing). Size moves evenly; the centre goes along an arc that bulges `lift` px at u = 0.5,
     to the left of the way it travels as seen on screen (up for left to right, to the right for top to bottom;
     negative = the other side), or along the vector lift = [lx, ly]. Boxes are { x, y, w, h } (cx, cy, r, b are
     filled in). Gives { x, y, w, h, cx, cy, r, b, u, air }, air = 0..1..0 how high on the arc (for a shadow or a
     lean). A row of a table that flies to its group, a card that is dealt, a patch of an image that becomes a token. */
  K.tweenBox = function (a, b, u, lift) {
    function full(q) { return { x: +q.x, y: +q.y, w: +q.w || 0, h: +q.h || 0 }; }
    if (!a || !b) throw new Error('Fable.kit.tweenBox: give two boxes { x, y, w, h }');
    a = full(a); b = full(b); u = Math.max(0, Math.min(1, +u || 0));
    var acx = a.x + a.w / 2, acy = a.y + a.h / 2, bcx = b.x + b.w / 2, bcy = b.y + b.h / 2, dx = bcx - acx, dy = bcy - acy, d = Math.hypot(dx, dy);
    var air = 4 * u * (1 - u), lx = 0, ly = 0;
    if (Array.isArray(lift)) { lx = +lift[0] || 0; ly = +lift[1] || 0; }
    else if (lift && d > 1e-9) { lx = dy / d * lift; ly = -dx / d * lift; }
    var w = a.w + (b.w - a.w) * u, h = a.h + (b.h - a.h) * u, cx = acx + dx * u + lx * air, cy = acy + dy * u + ly * air;
    return { x: cx - w / 2, y: cy - h / 2, w: w, h: h, cx: cx, cy: cy, r: cx + w / 2, b: cy + h / 2, u: u, air: air };
  };
  /* ---- a real thing and the medium around it (pure: nothing drawn; L.figure, L.flow, L.eddies and L.along draw).
     All of it is a pure function of its arguments: the same numbers give the same picture, in any frame order. */

  /* Fable.geo.frame(x, y, k, deg) — a pose: local points -> stage points. Draw a thing once in its own units (centre
     0, 0; size about 1; y down) and place it anywhere, at any size, turned by deg (counter-clockwise on screen).
     P(pts) maps a point list; P.pt(x, y) one point (P.inv(X, Y) back again); P.len(v) a length; P.ang(a) an angle; P.pose(q) a pose given in
     local units (q = { x, y, k, turn }) as a stage pose, so a part can carry its own parts. */
  addGeo('frame', function (x, y, k, deg) {
    x = +x || 0; y = +y || 0; k = k == null ? 1 : +k; deg = +deg || 0;
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    function pt(px, py) { return [x + k * (px * c + py * s), y + k * (-px * s + py * c)]; }
    function P(pts) { return pts.map(function (p) { return pt(p[0], p[1]); }); }
    P.pt = pt; P.x = x; P.y = y; P.k = k; P.turn = deg;
    P.inv = function (X, Y) { var dx = (X - x) / k, dy = (Y - y) / k; return [dx * c - dy * s, dx * s + dy * c]; };
    P.len = function (v) { return v * k; };
    P.ang = function (v) { return v + deg; };
    P.pose = function (q) { q = q || {}; var o = pt(q.x || 0, q.y || 0); return { x: o[0], y: o[1], k: k * (q.k == null ? 1 : q.k), turn: deg + (q.turn || 0) }; };
    return P;
  });
  /* Fable.geo.spiral(cx, cy, r, turns, deg0, n) — a curl from near the centre out to radius r, `turns` times round
     (negative = clockwise), starting at angle deg0. */
  addGeo('spiral', function (cx, cy, r, turns, deg0, n) {
    turns = turns == null ? 1.5 : +turns; deg0 = +deg0 || 0;
    n = n || Math.max(8, Math.round(Math.abs(turns) * 22));
    var out = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n, a = (deg0 + 360 * turns * u) * Math.PI / 180, q = r * (0.12 + 0.88 * u);
      out.push([cx + q * Math.cos(a), cy - q * Math.sin(a)]);
    }
    return out;
  });

  /* Fable.geo.cam3d({ yaw, pitch, roll, cx, cy, k, persp }) — a still camera on a small 3D world (pure, nothing drawn).
     World axes: x to the right, y up, z towards the viewer; angles in degrees, right-handed (positive = counter-
     clockwise when the axis points at you). The camera turns the world by yaw (about y: + turns it counter-clockwise
     seen from above, its right side swings away from you), then pitch (about x: + looks down from above, so the near
     side drops on screen), then roll (about z: + turns the picture counter-clockwise on screen). cx, cy = the screen point
     of the world origin; k = px per world unit; persp = the camera's distance in world units (0 = no perspective).
       rot(p, axis, deg)   p = [x, y, z] turned about axis ('x' | 'y' | 'z' | [ax, ay, az] through the origin)
       turn(p)             p as the camera sees it (yaw, pitch, roll applied) -> [x, y, z]
       project(p)          -> [sx, sy, depth]: the screen point, depth = the turned z (larger = nearer the viewer)
       splitDepth(pts, { at: 0, closed })   a 3D polyline cut where its depth crosses `at` -> { front: [run, ...],
                           back: [run, ...] }, each run [[sx, sy], ...] ready for L.path; the cut points are shared.
                           closed: true (or first point = last) joins the runs across the start.
     Inks overprint, they do not cover: only paper hides what is behind. A ring that passes behind and in front of a
     body: draw the ring whole (one closed L.path of the projected points: no seam), then the body knocked out of it
     (its outline filled 'paper', then filled in its ink), then the front runs inside L.within(S, bodyOutline, fn), so
     they print over the body. Give those L.path calls wobble: 0 and cap: 'butt', so the whole ring and its runs lie
     on the same line. */
  addGeo('cam3d', function (o) {
    o = o || {};
    var R = Math.PI / 180, cx = o.cx == null ? 960 : +o.cx, cy = o.cy == null ? 540 : +o.cy, k = o.k == null ? 1 : +o.k, D = +o.persp || 0;
    function axisOf(a) {
      var v = a === 'x' ? [1, 0, 0] : a === 'y' ? [0, 1, 0] : a === 'z' ? [0, 0, 1] : a, h = Math.hypot(v[0], v[1], v[2]);
      if (!h) throw new Error('Fable.geo.cam3d: rot needs an axis: x, y, z or [ax, ay, az]');
      return [v[0] / h, v[1] / h, v[2] / h];
    }
    /* Rodrigues: p cos + (u x p) sin + u (u . p)(1 - cos) */
    function rot(p, axis, deg) {
      var u = axisOf(axis), a = (+deg || 0) * R, c = Math.cos(a), s = Math.sin(a), d = u[0] * p[0] + u[1] * p[1] + u[2] * p[2];
      return [p[0] * c + (u[1] * p[2] - u[2] * p[1]) * s + u[0] * d * (1 - c),
        p[1] * c + (u[2] * p[0] - u[0] * p[2]) * s + u[1] * d * (1 - c),
        p[2] * c + (u[0] * p[1] - u[1] * p[0]) * s + u[2] * d * (1 - c)];
    }
    var yaw = +o.yaw || 0, pitch = +o.pitch || 0, roll = +o.roll || 0;
    function turn(p) { return rot(rot(rot([+p[0] || 0, +p[1] || 0, +p[2] || 0], 'y', yaw), 'x', pitch), 'z', roll); }
    function project(p) {
      var q = turn(p), f = D > 0 ? D / Math.max(1e-6, D - q[2]) : 1;
      return [cx + k * q[0] * f, cy - k * q[1] * f, q[2]];
    }
    function splitDepth(pts, so) {
      so = so || {};
      var at = +so.at || 0, front = [], back = [], R = pts.slice(), P = pts.map(project), n = P.length, run = null, side = null, i;
      if (!n) return { front: front, back: back };
      var closed = so.closed != null ? !!so.closed : n > 2 && pts[0][0] === pts[n - 1][0] && pts[0][1] === pts[n - 1][1] && pts[0][2] === pts[n - 1][2];
      if (closed && !(P[0][0] === P[n - 1][0] && P[0][1] === P[n - 1][1])) { P.push(P[0]); R.push(R[0]); n++; }
      function put(p) { run.push([p[0], p[1]]); }
      for (i = 0; i < n; i++) {
        var p = P[i], sd = p[2] >= at;
        if (run && sd !== side) {
          /* the depth crosses `at` between i - 1 and i: cut there. The cut point is found on the 3D segment (depth is
             linear along it, turned or not) and then projected. Mixing the two projected ends is right only without
             perspective: with persp > 0 the screen point does not move evenly with depth, and the cut slides along
             the line (a foreground piece would end up behind its subject). */
          var a = P[i - 1], ra = R[i - 1], rb = R[i], t = (at - a[2]) / (p[2] - a[2]);
          var m = project([(+ra[0] || 0) + ((+rb[0] || 0) - (+ra[0] || 0)) * t, (+ra[1] || 0) + ((+rb[1] || 0) - (+ra[1] || 0)) * t, (+ra[2] || 0) + ((+rb[2] || 0) - (+ra[2] || 0)) * t]);
          put(m); (side ? front : back).push(run); run = [[m[0], m[1]]];
        }
        if (!run) run = [];
        side = sd; put(p);
      }
      (side ? front : back).push(run);
      /* closed: the last run and the first are one run if they are on the same side */
      var all = side ? front : back;
      if (closed && all.length > 1 && (P[0][2] >= at) === side) { var last = all.pop(); all[0] = last.concat(all[0].slice(1)); }
      return { front: front.filter(function (r) { return r.length > 1; }), back: back.filter(function (r) { return r.length > 1; }) };
    }
    return { rot: rot, turn: turn, project: project, splitDepth: splitDepth, yaw: yaw, pitch: pitch, roll: roll, cx: cx, cy: cy, k: k, persp: D };
  });

  function lens(pts) { var c = [0]; for (var i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
  /* the point at length s along pts (cum = lens(pts)), with the unit tangent there */
  function atLen(pts, cum, s) {
    var n = pts.length, k = 0;
    s = Math.max(0, Math.min(cum[n - 1], s));
    while (k < n - 2 && cum[k + 1] < s) k++;
    var d = cum[k + 1] - cum[k], t = d > 0 ? (s - cum[k]) / d : 0, tx = pts[k + 1][0] - pts[k][0], ty = pts[k + 1][1] - pts[k][1], h = Math.hypot(tx, ty) || 1;
    return [pts[k][0] + tx * t, pts[k][1] + ty * t, tx / h, ty / h];
  }
  /* even steps of about `step` px along a polyline; both ends kept */
  function evenly(pts, step) {
    var cum = lens(pts), L = cum[cum.length - 1], n = Math.max(1, Math.round(L / Math.max(0.5, step))), out = [];
    for (var i = 0; i <= n; i++) { var p = atLen(pts, cum, L * i / n); out.push([p[0], p[1]]); }
    return out;
  }
  K.evenly = evenly;

  /* K.marks(pts, pitch, shift) — places along a path, one every `pitch` px: [{ x, y, tx, ty, nx, ny, ang, s }].
     (tx, ty) = the way the path runs, (nx, ny) = its left side, ang in degrees. shift (px) slides them all along the
     path and wraps: stitches on a seam, rungs, sleepers, cilia, teeth, a belt that runs. */
  K.marks = function (pts, pitch, shift) {
    if (!pts || pts.length < 2) return [];
    pitch = Math.max(1, +pitch || 40);
    var cum = lens(pts), L = cum[cum.length - 1], out = [], s0 = ((pitch / 2 + (+shift || 0)) % pitch + pitch) % pitch;
    for (var s = s0; s <= L + 1e-6; s += pitch) {
      var p = atLen(pts, cum, s);
      out.push({ x: p[0], y: p[1], tx: p[2], ty: p[3], nx: p[3], ny: -p[2], ang: Math.atan2(-p[3], p[2]) * DEG, s: s });
    }
    return out;
  };
  /* K.rake(x1, y1, x2, y2, n) — n start points spread evenly on a segment (ends included): where streamlines begin */
  K.rake = function (x1, y1, x2, y2, n) {
    n = Math.max(1, Math.round(n || 7));
    var out = [];
    for (var i = 0; i < n; i++) { var t = n > 1 ? i / (n - 1) : 0.5; out.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]); }
    return out;
  };

  /* K.field(spec) — the velocity of a medium (air, water, a current, heat, charge) at every point of the stage, in px
     per second: f(x, y) -> [vx, vy]. spec is a function (x, y) -> [vx, vy], or the sum of:
       wind:   [vx, vy]                     the same everywhere
       body:   { x, y, r, skin, leave }     a round thing the wind goes round (one or a list). Nothing flows inside it.
               skin (px): the medium is slowed to rest at the surface over this depth (the boundary layer).
               leave: [a, b] degrees round from the front (the point facing the wind), a counter-clockwise on screen,
               b clockwise: where the flow lets go of each side. Behind those points lies a slow wake, as wide as the
               gap between them, bent towards the side that let go first. No leave = the flow closes smoothly behind
               the body.
       swirl:  { x, y, v, r }               a vortex: speed v at radius r, counter-clockwise on screen (v < 0: clockwise)
       source: { x, y, v, r }               flow out of a point: speed v at radius r (v < 0: a sink)
     The flow round the bodies comes from one stream function, so its stream lines never cross and never pile up.
     f.inside(x, y) is true in a body; f.wake(x, y) is true in a wake; f.bodies lists { x, y, r, sa, sb, w, trail }:
     the two points where the flow leaves (sa, sb), the unit direction of the wake just behind the body (w) and the
     middle line of the wake (trail: [[x, y], ...], the path for L.eddies). */
  K.field = function (spec) {
    if (typeof spec === 'function') {
      var g = function (x, y) { var v = spec(x, y); return [+v[0] || 0, +v[1] || 0]; };
      g.inside = function () { return false; }; g.wake = function () { return false; }; g.bodies = []; g.wind = [0, 0];
      return g;
    }
    spec = spec || {};
    function list(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }
    var U = spec.wind || [0, 0], Um = Math.hypot(U[0], U[1]), ux = Um ? U[0] / Um : 1, uy = Um ? U[1] / Um : 0, ex = -uy, ey = ux;
    /* per body: d = distance downwind of its centre, l = distance to the side (the `a` side is l > 0) */
    var bodies = list(spec.body).map(function (b) {
      var o = { x: +b.x, y: +b.y, r: +b.r, skin: +b.skin || 0, open: false };
      if (b.leave && Um) {
        var a = Math.max(20, Math.min(170, +b.leave[0])), c = Math.max(20, Math.min(170, +b.leave[1])), R = o.r;
        o.open = true;
        o.dsa = -R * Math.cos(a * Math.PI / 180); o.dsb = -R * Math.cos(c * Math.PI / 180);       /* where each side lets go */
        o.ha = Math.sqrt(Math.max(0, R * R - o.dsa * o.dsa)); o.hb = Math.sqrt(Math.max(0, R * R - o.dsb * o.dsb));
        o.d0 = Math.max(o.dsa, o.dsb); o.Ld = 1.5 * R; o.k = 0.12 * R;
        o.A = Math.tan(0.25 * (c - a) * Math.PI / 180) * o.Ld / 0.368;                              /* how far the wake ends up to the side */
      }
      return o;
    });
    function bend(b, d, l) {             /* the sideways shift of the flow behind an open body */
      var x = (d - b.d0) / b.Ld;
      return x <= 0 ? 0 : b.A * (1 - (1 + x) * Math.exp(-x)) * Math.exp(-Math.abs(l) / (3 * b.r));
    }
    /* the body in its own flow frame: [squared distance from the (warped) centre, sideways distance]; inside the
       obstacle (the body plus its wake) when the first is under r squared */
    function warp(b, d, l) {
      if (!b.open) return [d * d + l * l, l];
      var lam = l - bend(b, d, l), ds = lam >= 0 ? b.dsa : b.dsb, z = (d - ds) / b.k, de = d - b.k * (z > 30 ? z : Math.log(1 + Math.exp(z)));
      return [de * de + lam * lam, lam];
    }
    function psi(x, y) {                 /* the stream function of the wind round every body, per unit of wind speed */
      var out = x * ex + y * ey;
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i], rx = x - b.x, ry = y - b.y, d = rx * ux + ry * uy, l = rx * ex + ry * ey, w = warp(b, d, l);
        out += w[1] * (1 - b.r * b.r / Math.max(w[0], b.r * b.r * 0.25)) - l;
      }
      return out;
    }
    function inBody(x, y) { for (var i = 0; i < bodies.length; i++) if (Math.hypot(x - bodies[i].x, y - bodies[i].y) < bodies[i].r) return true; return false; }
    function inWake(x, y) {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (!b.open) continue;
        var rx = x - b.x, ry = y - b.y, d = rx * ux + ry * uy;
        if (d > Math.min(b.dsa, b.dsb) && warp(b, d, rx * ex + ry * ey)[0] < b.r * b.r) return b;
      }
      return null;
    }
    function slope(b, d) { var h = 2; return (bend(b, d + h, 0) - bend(b, d - h, 0)) / (2 * h); }
    var swirls = list(spec.swirl), sources = list(spec.source), H = 0.5;
    function f(x, y) {
      var vx = 0, vy = 0, i, slow = 1;
      if (inBody(x, y)) return [0, 0];
      if (Um) {
        var wk = bodies.length ? inWake(x, y) : null;
        if (wk) {                        /* dead medium behind the body: it drifts slowly along the wake */
          var sl = slope(wk, (x - wk.x) * ux + (y - wk.y) * uy), n = Math.hypot(1, sl);
          vx = Um * 0.2 * (ux + ex * sl) / n; vy = Um * 0.2 * (uy + ey * sl) / n;
        } else if (!bodies.length) { vx = U[0]; vy = U[1]; }
        else {
          var pd = (psi(x + ux * H, y + uy * H) - psi(x - ux * H, y - uy * H)) / (2 * H), pl = (psi(x + ex * H, y + ey * H) - psi(x - ex * H, y - ey * H)) / (2 * H);
          vx = Um * (pl * ux - pd * ex); vy = Um * (pl * uy - pd * ey);
        }
      }
      for (i = 0; i < bodies.length; i++) if (bodies[i].skin > 0) slow *= 1 - Math.exp(-Math.max(0, Math.hypot(x - bodies[i].x, y - bodies[i].y) - bodies[i].r) / bodies[i].skin);
      for (i = 0; i < swirls.length; i++) {
        var s = swirls[i], sx = x - s.x, sy = y - s.y, sr = Math.hypot(sx, sy), R = s.r || 100, sp = sr < R ? s.v * sr / R : s.v * R / sr;
        if (sr > 1e-6) { vx += sp * sy / sr; vy -= sp * sx / sr; }
      }
      for (i = 0; i < sources.length; i++) {
        var o = sources[i], ox = x - o.x, oy = y - o.y, or = Math.hypot(ox, oy), R2 = o.r || 100, op = or < R2 ? o.v * or / R2 : o.v * R2 / or;
        if (or > 1e-6) { vx += op * ox / or; vy += op * oy / or; }
      }
      return [vx * slow, vy * slow];
    }
    f.inside = inBody;
    f.wake = function (x, y) { return !inBody(x, y) && !!inWake(x, y); };
    f.bodies = bodies.map(function (b) {
      var o = { x: b.x, y: b.y, r: b.r, sa: null, sb: null, w: null, trail: null };
      if (!b.open) return o;
      function at(d, l) { return [b.x + ux * d + ex * l, b.y + uy * d + ey * l]; }
      var mid = (b.ha - b.hb) / 2, sl = slope(b, b.d0 + b.Ld), n = Math.hypot(1, sl);
      o.sa = at(b.dsa, b.ha); o.sb = at(b.dsb, -b.hb);
      o.w = [(ux + ex * sl) / n, (uy + ey * sl) / n];
      o.trail = [];
      for (var d = b.r * 1.15; d <= b.r * 1.15 + 2400; d += 40) o.trail.push(at(d, mid + bend(b, d, 0)));
      return o;
    });
    f.wind = [U[0], U[1]];
    return f;
  };
  /* K.stream(field, x, y, { n: 240, dt: 1 / 30, back, box }) — the path a speck of the medium takes from (x, y): one
     point every dt seconds, so the points lie far apart where the flow is fast. back: true traces where it came from
     and puts the start point last. It stops in still medium, in a body, or outside box ([x0, y0, x1, y1], default the
     stage plus 240 px). The list carries its dt (pts.dt), which L.flow reads. */
  K.stream = function (field, x, y, o) {
    o = o || {};
    var n = Math.max(1, Math.round(o.n || 240)), dt = o.dt || 1 / 30, h = o.back ? -dt : dt, box = o.box || [-240, -240, 2160, 1320];
    var f = typeof field === 'function' ? field : K.field(field), out = [[+x, +y]], px = +x, py = +y;
    for (var i = 0; i < n; i++) {
      var a = f(px, py), mx = px + a[0] * h / 2, my = py + a[1] * h / 2, b = f(mx, my);
      if (Math.hypot(b[0], b[1]) < 1.5) break;
      px += b[0] * h; py += b[1] * h;
      if (px < box[0] || py < box[1] || px > box[2] || py > box[3]) break;
      if (f.inside && f.inside(px, py)) break;
      out.push([px, py]);
    }
    if (o.back) out.reverse();
    out.dt = dt;
    return out;
  };
  /* K.streams(field, seeds, o) — one K.stream from each seed point ([[x, y], ...], for example a K.rake) */
  K.streams = function (field, seeds, o) {
    var f = typeof field === 'function' ? field : K.field(field);
    return seeds.map(function (p) { p = xy(p); return K.stream(f, p[0], p[1], o); });
  };
  /* K.wave(pts, { amp: 8, len: 60, t: 0, speed: 120, from: 0, ramp, rough: 0, seed }) — the path with a wave on it
     that travels along it: a churning layer, a ripple, a shaken rope, a pulse. amp and len in px, t in seconds (pass
     c.now), speed in px per second along the path. from = the share of the path (0..1) that stays calm before the
     wave starts; it grows to full size over `ramp` px (default one wavelength). rough 0..1 makes it irregular. */
  K.wave = function (pts, o) {
    o = o || {};
    if (!pts || pts.length < 2) return (pts || []).slice();
    var amp = o.amp == null ? 8 : +o.amp, wl = Math.max(4, o.len || 60), t = +o.t || 0, speed = o.speed == null ? 120 : +o.speed;
    var P = evenly(pts, Math.min(8, wl / 10)), cum = lens(P), L = cum[cum.length - 1] || 1, s0 = (o.from || 0) * L, ramp = Math.max(1, o.ramp == null ? wl : o.ramp);
    var rough = Math.max(0, Math.min(1, +o.rough || 0)), r = F.rng ? F.rng(F.hash ? F.hash('wave' + (o.seed == null ? '' : o.seed)) : 7) : function () { return 0.5; };
    var p1 = r() * 6.283, p2 = r() * 6.283, n = P.length;
    return P.map(function (p, i) {
      var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], h = Math.hypot(tx, ty) || 1;
      var env = Math.max(0, Math.min(1, (cum[i] - s0) / ramp)), ph = 6.283185307 * (cum[i] - speed * t) / wl;
      var d = amp * env * (Math.sin(ph) + rough * (0.55 * Math.sin(2.3 * ph + p1) + 0.35 * Math.sin(3.7 * ph + p2))) / (1 + 0.5 * rough);
      return [p[0] + ty / h * d, p[1] - tx / h * d];
    });
  };
  /* K.flowAt(line, t, { dash: 0.22, every: 0.9, phase: 0 }) — where the streaks of one stream line are at second t:
     [[i0, i1], ...] in point index (fractions allowed), each streak `dash` seconds long, one born every `every`
     seconds, all riding the line at the medium's own speed (the line's dt). Used by L.flow. */
  K.flowAt = function (line, t, o) {
    o = o || {};
    var n = line.length, dt = line.dt || o.dt || 1 / 30, dash = (o.dash == null ? 0.22 : o.dash) / dt, every = Math.max(1e-3, (o.every == null ? 0.9 : o.every)) / dt, out = [];
    if (n < 2) return out;
    var head = ((((+t || 0) / dt + (o.phase || 0) * every) % every) + every) % every;
    for (var i1 = head; i1 - dash < n - 1; i1 += every) {
      var a = Math.max(0, i1 - dash), b = Math.min(n - 1, i1);
      if (b - a > 0.05) out.push([a, b]);
    }
    return out;
  };
  /* the points of a line between two (fractional) point indexes */
  K.cut = function (line, i0, i1) {
    var n = line.length, out = [];
    function at(i) { var k = Math.max(0, Math.min(n - 2, Math.floor(i))), u = i - k; return [line[k][0] + (line[k + 1][0] - line[k][0]) * u, line[k][1] + (line[k + 1][1] - line[k][1]) * u]; }
    if (n < 2) return out;
    i0 = Math.max(0, i0); i1 = Math.min(n - 1, i1);
    out.push(at(i0));
    for (var k = Math.floor(i0) + 1; k < i1; k++) out.push([line[k][0], line[k][1]]);
    out.push(at(i1));
    return out;
  };
  /* K.says(text) — the action words in a spoken clause (clings, pushes, mixes, flows ...): what the screen owes it.
     ACT counts in any form; ACT2 (words that are also everyday nouns or adjectives) only as a verb form: "holds",
     "falling", "slowed", never "hold", "fall", "slow". */
  var ACT = ('push pull cling stick grip grab hug drag squeeze flow stream rush pour spill leak drain spin swirl churn stir mix tumble ' +
    'bend curve swerve swing trip peel slide glide slip roll bounce sink float drift pump stretch shrink swell merge bind ' +
    'release collide knock slam absorb emit melt freeze boil burn vibrate shake wobble pulse spread diffuse accelerate twist ' +
    'tilt lift carry deflect scatter reflect fold unfold wrap shove throw tear suck blow ' +
    'climb jump leap hop fly travel bump rub scrape thicken detach attach').split(' ');
  var ACT2 = 'hold fall rise grow split hit move enter reach open fill slow speed cool heat trap let press join catch strike snap thin cross separate'.split(' ');
  var ACT_SET = {}, ACT2_SET = {};
  ACT.forEach(function (w) { ACT_SET[w] = true; }); ACT2.forEach(function (w) { ACT2_SET[w] = true; });
  var IRR = { clung: 'cling', stuck: 'stick', spun: 'spin', swung: 'swing', sank: 'sink', sunk: 'sink', flew: 'fly', flown: 'fly', threw: 'throw', thrown: 'throw',
    tore: 'tear', torn: 'tear', blew: 'blow', blown: 'blow', bent: 'bend', bound: 'bind', shook: 'shake', froze: 'freeze', frozen: 'freeze', held: 'hold',
    fell: 'fall', rose: 'rise', grew: 'grow', caught: 'catch', struck: 'strike' };
  function stem(w) {
    if (ACT_SET[w]) return w;
    if (IRR[w]) return IRR[w];
    var c = [];
    if (/ies$/.test(w)) c.push(w.slice(0, -3) + 'y');
    if (/es$/.test(w)) c.push(w.slice(0, -2));
    if (/s$/.test(w)) c.push(w.slice(0, -1));
    if (/ed$/.test(w)) { c.push(w.slice(0, -2)); c.push(w.slice(0, -1)); if (/(.)\1ed$/.test(w)) c.push(w.slice(0, -3)); }
    if (/ing$/.test(w)) { c.push(w.slice(0, -3)); c.push(w.slice(0, -3) + 'e'); if (/(.)\1ing$/.test(w)) c.push(w.slice(0, -4)); }
    for (var i = 0; i < c.length; i++) if (ACT_SET[c[i]] || ACT2_SET[c[i]]) return c[i];
    return null;
  }
  K.says = function (text) {
    var out = [];
    String(text || '').toLowerCase().replace(/[a-z]+/g, function (w) { if (stem(w) && out.indexOf(w) < 0) out.push(w); return w; });
    return out;
  };

  /* K.words(v, d) — a number as spoken English, for a beat's `say`. v: a number (formatted with K.fmt(v, d) first)
     or an already formatted string. words(-1.22, 2) = 'minus one point two two'; words('64') = 'sixty-four';
     words('105') = 'one hundred and five'; words('24%') = 'twenty-four percent'; words('×3') = 'times three'.
     Whole part in words up to the trillions (words('1,000,000') = 'one million'), decimals digit by digit. A string that is not a number comes back unchanged. */
  K.words = function (v, d) {
    var s = typeof v === 'number' ? K.fmt(v, d) : String(v).trim(), pre = '', post = '';
    var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
      'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    if (s.charAt(0) === '×') { pre += 'times '; s = s.slice(1).trim(); }
    if (s.charAt(0) === '−' || s.charAt(0) === '-') { pre += 'minus '; s = s.slice(1).trim(); }
    if (s.charAt(s.length - 1) === '%') { post = ' percent'; s = s.slice(0, -1).trim(); }
    var m = s.replace(/,(?=\d{3}\b)/g, '').match(/^(\d*)(?:\.(\d+))?$/);
    if (!m || (!m[1] && !m[2])) return String(v);
    function digits(t) { return t.split('').map(function (c) { return ONES[+c]; }).join(' '); }
    function small(n) {   /* 0 < n < 1000 */
      var h = Math.floor(n / 100), r = n % 100, out = [];
      if (h) out.push(ONES[h] + ' hundred');
      if (r) out.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''));
      return out.join(' and ');
    }
    function whole(t) {
      t = (t || '0').replace(/^0+(?=\d)/, '');
      if (t.length > 15) return digits(t);
      if (+t === 0) return 'zero';
      var NAMES = ['', ' thousand', ' million', ' billion', ' trillion'], out = [], g = [], i;
      for (i = t.length; i > 0; i -= 3) g.push(+t.slice(Math.max(0, i - 3), i));   /* groups of three, smallest first */
      for (i = g.length - 1; i >= 0; i--) {
        if (!g[i]) continue;
        out.push((i === 0 && out.length && g[i] < 100 ? 'and ' : '') + small(g[i]) + NAMES[i]);
      }
      return out.join(' ');
    }
    return pre + whole(m[1]) + (m[2] ? ' point ' + digits(m[2]) : '') + post;
  };

  /* K.axes(S, box, {x:{dom,ticks,label,fmt}, y:{...}, grid, pen, color, tickSize, tickLen, tickRole, labelRole, labelSize, over})
     box is the DATA rectangle. Tick numbers go outside it. y label sits horizontally above the y axis (never rotated). */
  K.axes = function (S, box, o) {
    o = o || {};
    var x = o.x || { dom: [0, 1] }, y = o.y || { dom: [0, 1] };
    var sx = K.scale(x.dom[0], x.dom[1], box.x, box.r), sy = K.scale(y.dom[0], y.dom[1], box.b, box.y);
    var pen = o.pen || 'guide', ts = o.tickSize || 28, tl = o.tickLen == null ? 10 : o.tickLen, col = o.color || 'ink', tcol = o.tickColor || 'soft', ov = o.over == null ? 14 : o.over;
    var xf = x.fmt || function (v) { return K.fmt(v, 0); }, yf = y.fmt || function (v) { return K.fmt(v, 0); };
    if (o.grid) {
      (x.ticks || []).forEach(function (v) { if (v !== x.dom[0]) S.line(sx(v), box.b, sx(v), box.y, { pen: 'hair', color: o.gridColor || 'faint', lint: false }); });
      (y.ticks || []).forEach(function (v) { if (v !== y.dom[0]) S.line(box.x, sy(v), box.r, sy(v), { pen: 'hair', color: o.gridColor || 'faint', lint: false }); });
    }
    if (o.xAxis !== false) S.line(box.x - (o.cross || 0), box.b, box.r + ov, box.b, { pen: pen, color: col, lint: false });
    if (o.yAxis !== false) S.line(box.x, box.b + (o.cross || 0), box.x, box.y - ov, { pen: pen, color: col, lint: false });
    (x.ticks || []).forEach(function (v) {
      var px = sx(v);
      if (tl) S.line(px, box.b, px, box.b + tl, { pen: 'hair', color: col, w: o.tickW, lint: false });
      S.text(xf(v), px, box.b + tl + 10, { role: o.tickRole || 'mono', size: ts, anchor: 'middle', baseline: 'top', color: tcol });
    });
    (y.ticks || []).forEach(function (v) {
      var py = sy(v);
      if (tl) S.line(box.x - tl, py, box.x, py, { pen: 'hair', color: col, w: o.tickW, lint: false });
      S.text(yf(v), box.x - tl - 10, py, { role: o.tickRole || 'mono', size: ts, anchor: 'end', baseline: 'middle', color: tcol });
    });
    var ls = o.labelSize || 30, lr = o.labelRole || 'label';
    function lab(l, px, py, anchor, colr) {
      if (l && l.tex) S.math(l.tex, px, py, { size: ls * 1.15, anchor: anchor, baseline: 'middle', color: colr });
      else S.text(l, px, py, { role: lr, size: ls, anchor: anchor, baseline: 'middle', color: colr });
    }
    /* x label: at the tip of the x axis (default) or centred under the tick numbers */
    if (x.label) { if (x.labelAt === 'under') lab(x.label, box.cx, box.b + tl + 10 + ts + 30, 'middle', x.color || col); else lab(x.label, box.r + ov + 14, box.b, 'start', x.color || col); }
    /* y label: horizontal, above the top of the y axis */
    if (y.label) lab(y.label, box.x - (y.labelDx == null ? 18 : y.labelDx), box.y - ov - 24, 'start', y.color || col);
    return { sx: sx, sy: sy, box: box };
  };

  /* K.callout(S, text, at, to, {...}) — a note and a leader that stops short of both ends. at = text anchor. */
  K.callout = function (S, text, at, to, o) {
    o = o || {};
    var b = S.textBlock(text, at[0], at[1], { role: o.role || 'hand', size: o.size || 32, color: o.color, anchor: o.anchor || 'start', baseline: 'middle', lh: o.lh, maxW: o.maxW });
    if (to) {
      var px = to[0] < b.x ? b.x - 12 : to[0] > b.r ? b.r + 12 : b.cx, py = to[1] < b.y ? b.y - 10 : to[1] > b.b ? b.b + 10 : b.cy;
      if (o.from) { px = o.from[0]; py = o.from[1]; }
      var dx = to[0] - px, dy = to[1] - py, L = Math.hypot(dx, dy) || 1, g = o.gap == null ? 12 : o.gap;
      S.arrow([px, py], [to[0] - dx / L * g, to[1] - dy / L * g], { pen: o.pen || 'hand', color: o.lineColor || o.color, bend: o.bend == null ? 0.14 : o.bend, head: o.head || 'open', headSize: o.headSize || 15, w: o.w });
    }
    return b;
  };

  /* K.brace(S, [x,y], [x,y], {depth, side:1|-1, pen, color}) — a curly brace; returns the tip point */
  K.brace = function (S, a, b, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, sd = o.side || 1, nx = -uy * sd, ny = ux * sd;
    var h = (o.depth || 20) / 2, q = Math.min(L * 0.14, 24), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    var pts = [a, [a[0] + ux * q * 0.5 + nx * h * 0.8, a[1] + uy * q * 0.5 + ny * h * 0.8], [a[0] + ux * q + nx * h, a[1] + uy * q + ny * h],
      [mx - ux * q + nx * h, my - uy * q + ny * h], [mx - ux * q * 0.35 + nx * h * 1.25, my - uy * q * 0.35 + ny * h * 1.25], [mx + nx * h * 2, my + ny * h * 2],
      [mx + ux * q * 0.35 + nx * h * 1.25, my + uy * q * 0.35 + ny * h * 1.25], [mx + ux * q + nx * h, my + uy * q + ny * h],
      [b[0] - ux * q + nx * h, b[1] - uy * q + ny * h], [b[0] - ux * q * 0.5 + nx * h * 0.8, b[1] - uy * q * 0.5 + ny * h * 0.8], b];
    var path = G.smooth(pts);
    var pen = S.pen(o.pen || 'hand');
    S.raw('<path d="' + path + '" fill="none" stroke="' + S.col(o.color || 'ink') + '" stroke-width="' + (o.w || pen.w) + '" stroke-linecap="round" stroke-linejoin="round"/>', { tex: pen.tex || null, bb: G.bbox(pts) });
    return [mx + nx * h * 2, my + ny * h * 2];
  };

  /* K.dim(S, [x,y], [x,y], 'label', {off, pen, color, size, role, side}) — a dimension line (drafting style):
     a thin line with a tick at each end, moved `off` px sideways from a-b, and the label beside its middle. */
  K.dim = function (S, a, b, label, o) {
    o = o || {};
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, off = o.off || 0, t = o.tick || 9;
    var p = [a[0] + nx * off, a[1] + ny * off], q = [b[0] + nx * off, b[1] + ny * off], so = { pen: o.pen || 'hair', color: o.color, w: o.w, lint: false };
    S.line(p[0], p[1], q[0], q[1], so);
    S.line(p[0] - nx * t, p[1] - ny * t, p[0] + nx * t, p[1] + ny * t, so); S.line(q[0] - nx * t, q[1] - ny * t, q[0] + nx * t, q[1] + ny * t, so);
    if (off) { S.line(a[0], a[1], p[0], p[1], Object.assign({}, so, { dash: [5, 6] })); S.line(b[0], b[1], q[0], q[1], Object.assign({}, so, { dash: [5, 6] })); }
    if (label != null) {
      var sd = o.side || (off >= 0 ? 1 : -1), g = o.gap || 14, mx = (p[0] + q[0]) / 2 + nx * g * sd, my = (p[1] + q[1]) / 2 + ny * g * sd;
      var horiz = Math.abs(ux) > Math.abs(uy);
      return S.text(label, mx, my, { role: o.role || 'mono', size: o.size || 28, color: o.textColor || o.color, anchor: horiz ? 'middle' : (nx * sd > 0 ? 'start' : 'end'), baseline: horiz ? (ny * sd > 0 ? 'top' : 'alphabetic') : 'middle' });
    }
  };

  /* K.grid(box, rows, cols, {rowW:[..], colW:[..], gapX, gapY}) -> cells[r][c] boxes */
  K.grid = function (box, rows, cols, o) {
    o = o || {};
    var rs = G.split(box, rows, 'y', o.gapY || 0, o.rowW);
    return rs.map(function (rb) { return G.split(rb, cols, 'x', o.gapX || 0, o.colW); });
  };

  /* K.badge(S, 'n', x, y, {r, color, textColor, role}) — a small numbered marker for reading order */
  K.badge = function (S, n, x, y, o) {
    o = o || {};
    var r = o.r || 22;
    S.circle(x, y, r, { fill: { kind: 'flat', color: o.color || 'ink', blend: 'normal' }, stroke: false });
    S.text(String(n), x, y, { role: o.role || 'mono', size: o.size || r * 1.15, anchor: 'middle', baseline: 'middle', color: o.textColor || 'paper', on: o.color || 'ink' });
  };

  /* K.dot(S, x, y, r, {color, ring}) — a data point: paper-knockout disc with an ink rim, or solid */
  K.dot = function (S, x, y, r, o) {
    o = o || {};
    S.circle(x, y, r, { fill: { kind: 'flat', color: o.fill || 'paper', blend: 'normal' }, pen: o.pen || 'outline', color: o.color || 'ink', w: o.w, seed: o.seed, lint: false });
  };

  /* K.rng(seed) — seeded PRNG returning [0, 1). Numbers match Fable.rng(seed) exactly; strings hash via Fable.hash. */
  K.rng = function (seed) {
    if (typeof seed === 'string') return F.rng(F.hash(seed));
    return F.rng(seed == null ? 1 : seed);
  };

  /* K.stat — pure statistical functions (zero DOM deps). Lower-tail quantiles on *Inv; upper critical = Inv(1 - alpha). */
  K.stat = (function () {
    var LG_P = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    var SQRT2PI = Math.sqrt(2 * Math.PI);
    var LOG_SQRT2PI = 0.5 * Math.log(2 * Math.PI);
    var INV_SQRT_PI = 1 / Math.sqrt(Math.PI);

    function logGamma(z) {
      if (z < 0.5) return logGamma(z + 1) - Math.log(z);
      z -= 1;
      var x = LG_P[0], i;
      for (i = 1; i < 9; i++) x += LG_P[i] / (z + i);
      var t = z + 7.5;
      return LOG_SQRT2PI + (z + 0.5) * Math.log(t) - t + Math.log(x);
    }

    function stirling(z) {
      var iz = 1 / z, iz2 = iz * iz;
      return iz * (1 / 12 + iz2 * (-1 / 360 + iz2 * (1 / 1260 + iz2 * (-1 / 1680 + iz2 / 1188))));
    }

    function uMinusLog1p(u) {
      if (Math.abs(u) >= 0.1) return u - Math.log1p(u);
      var term = u * u, sum = term * 0.5;
      for (var k = 3; k <= 30; k++) {
        term *= -u;
        var add = term / k;
        sum += add;
        if (Math.abs(add) <= Math.abs(sum) * 1e-16) break;
      }
      return sum;
    }

    function logGammaTerm(a, x) {
      if (a < 20) return -x + a * Math.log(x) - logGamma(a);
      return -a * uMinusLog1p((x - a) / a) + 0.5 * Math.log(a) - LOG_SQRT2PI - stirling(a);
    }

    function logGammaRatioHalf(a) {
      if (a < 50) return logGamma(a + 0.5) - logGamma(a) - 0.5 * Math.log(a);
      var ia = 1 / a, ia2 = ia * ia;
      return ia * (-1 / 8 + ia2 * (1 / 192 + ia2 * (-1 / 640 + ia2 * 17 / 14336)));
    }

    function gammaSeries(a, x) {
      var ap = a, sum = 1 / a, del = sum;
      for (var n = 1; n <= 20000; n++) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) <= Math.abs(sum) * 1e-15) break;
      }
      return sum * Math.exp(logGammaTerm(a, x));
    }

    function gammaCF(a, x) {
      var FPMIN = 1e-300, b = x + 1 - a, c = 1 / FPMIN, d = 1 / b, h = d;
      for (var i = 1; i <= 20000; i++) {
        var an = -i * (i - a);
        b += 2;
        d = an * d + b; if (Math.abs(d) < FPMIN) d = FPMIN;
        c = b + an / c; if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d;
        var del = d * c;
        h *= del;
        if (Math.abs(del - 1) <= 1e-15) break;
      }
      return Math.exp(logGammaTerm(a, x)) * h;
    }

    function gammaTemme(a, x, upper) {
      var lam = x / a, u = uMinusLog1p((x - a) / a);
      var eta = (x >= a ? 1 : -1) * Math.sqrt(2 * u);
      var c0, c1, ae = Math.abs(eta);
      if (ae < 0.06) {
        var e2 = eta * eta, e3 = e2 * eta, e4 = e2 * e2, e5 = e4 * eta, e6 = e4 * e2;
        c0 = -1 / 3 + eta / 12 - 2 * e2 / 135 + e3 / 864 + e4 / 2835 - 139 * e5 / 777600 + e6 / 25515;
        c1 = -1 / 540 - eta / 288 + e2 / 378 - 77 * e3 / 77760 + e4 / 4860;
      } else {
        var d = lam - 1, d2 = d * d;
        c0 = 1 / d - 1 / eta;
        c1 = 1 / (eta * eta * eta) - 1 / (d2 * d) - 1 / d2 - 1 / (12 * d);
      }
      var corr = Math.exp(-0.5 * a * eta * eta) / Math.sqrt(2 * Math.PI * a) * (c0 + c1 / a);
      var s0 = 0.5 * erfc((upper ? eta : -eta) * Math.sqrt(0.5 * a));
      return Math.min(1, Math.max(0, upper ? (s0 + corr) : (s0 - corr)));
    }

    function gammaP(a, x) {
      if (x <= 0) return 0;
      if (a >= 1e4) return gammaTemme(a, x, false);
      if (x < a + 1) return Math.min(1, Math.max(0, gammaSeries(a, x)));
      return Math.min(1, Math.max(0, 1 - gammaCF(a, x)));
    }

    function gammaQ(a, x) {
      if (x <= 0) return 1;
      if (a >= 1e4) return gammaTemme(a, x, true);
      if (x < a + 1) return Math.min(1, Math.max(0, 1 - gammaSeries(a, x)));
      return Math.min(1, Math.max(0, gammaCF(a, x)));
    }

    function erf(x) {
      x = +x;
      if (x === 0) return 0;
      if (isNaN(x)) return NaN;
      var ax = Math.abs(x), s = x < 0 ? -1 : 1;
      if (ax < 1e-8) return s * 2 * INV_SQRT_PI * ax * (1 - ax * ax / 3);
      if (ax >= 6.5) return s;
      return s * gammaP(0.5, ax * ax);
    }

    function erfc(x) {
      x = +x;
      if (x === 0) return 1;
      if (isNaN(x)) return NaN;
      if (x < 0) return 2 - erfc(-x);
      if (x < 1e-8) return 1 - 2 * INV_SQRT_PI * x * (1 - x * x / 3);
      if (x > 27.5) return 0;
      return gammaQ(0.5, x * x);
    }

    function checkSd(name, sd) {
      if (typeof sd !== 'number' || !(sd > 0) || !isFinite(sd)) {
        throw new Error('Fable.kit.stat.' + name + ': sd must be a finite number > 0');
      }
    }

    function checkDf(name, df) {
      if (typeof df !== 'number' || !(df > 0) || !isFinite(df)) {
        throw new Error('Fable.kit.stat.' + name + ': df must be a finite number > 0');
      }
    }

    function checkProb(name, p) {
      if (typeof p !== 'number' || !(p > 0 && p < 1)) {
        throw new Error('Fable.kit.stat.' + name + ': p must be in (0, 1)');
      }
    }

    function normPdf(x, mu, sd) {
      mu = mu == null ? 0 : mu; sd = sd == null ? 1 : sd;
      checkSd('normPdf', sd);
      x = +x;
      if (isNaN(x)) return NaN;
      var z = (x - mu) / sd;
      return Math.exp(-0.5 * z * z) / (sd * SQRT2PI);
    }

    function normCdf(x, mu, sd) {
      mu = mu == null ? 0 : mu; sd = sd == null ? 1 : sd;
      checkSd('normCdf', sd);
      x = +x;
      if (isNaN(x)) return NaN;
      var z = (x - mu) / sd;
      if (z === 0) return 0.5;
      return z < 0 ? 0.5 * erfc(-z * Math.SQRT1_2) : 0.5 + 0.5 * erf(z * Math.SQRT1_2);
    }

    function stdNormInv(p) {
      if (p === 0.5) return 0;
      var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02,
                1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
      var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02,
                6.680131188771972e+01, -1.328068155288572e+01];
      var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00,
               -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
      var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
      var pl = 0.02425, ph = 1 - pl, q, r, x;
      if (p < pl) {
        q = Math.sqrt(-2 * Math.log(p));
        x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
            ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
      } else if (p <= ph) {
        q = p - 0.5; r = q * q;
        x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
            (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
      } else {
        q = Math.sqrt(-2 * Math.log(1 - p));
        x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
             ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
      }
      var ex = Math.exp(0.5 * x * x);
      if (isFinite(ex)) {
        var err = p <= 0.5 ? (0.5 * erfc(-x * Math.SQRT1_2) - p) : ((1 - p) - 0.5 * erfc(x * Math.SQRT1_2));
        var u = err * SQRT2PI * ex, dx = u / (1 + 0.5 * x * u);
        if (isFinite(dx)) x -= dx;
      } else {
        /* deep-tail log-space Newton refinement when exp(x^2/2) overflows (> ~37.5) */
        var lp = Math.log(p <= 0.5 ? p : 1 - p), z = Math.abs(x);
        for (var it = 0; it < 4; it++) {
          var z2 = z * z, asym = 1 - 1 / z2 + 3 / (z2 * z2) - 15 / (z2 * z2 * z2);
          var f = -0.5 * z2 - LOG_SQRT2PI - Math.log(z) + Math.log(asym) - lp;
          var fp = -z - 1 / z + (2 / (z2 * z)) / asym;
          var dz = f / fp;
          if (!isFinite(dz)) break;
          z -= dz;
          if (Math.abs(dz) <= 1e-14 * z) break;
        }
        x = p <= 0.5 ? -z : z;
      }
      return x;
    }

    function normInv(p, mu, sd) {
      mu = mu == null ? 0 : mu; sd = sd == null ? 1 : sd;
      checkSd('normInv', sd);
      checkProb('normInv', p);
      return mu + sd * stdNormInv(p);
    }

    function logTPdf(x, df) {
      return logGammaRatioHalf(0.5 * df) - LOG_SQRT2PI - 0.5 * (df + 1) * Math.log1p(x * x / df);
    }

    function tPdf(x, df) {
      checkDf('tPdf', df);
      x = +x;
      if (isNaN(x)) return NaN;
      if (!isFinite(x)) return 0;
      return Math.exp(logTPdf(x, df));
    }

    function betaCF(x, a, b) {
      var FPMIN = 1e-300, qab = a + b, qap = a + 1, qam = a - 1;
      var c = 1, d = 1 - qab * x / qap;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      d = 1 / d;
      var h = d;
      for (var m = 1; m <= 2000; m++) {
        var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
        c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d;
        h *= d * c;
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
        d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
        c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d;
        var del = d * c;
        h *= del;
        if (Math.abs(del - 1) <= 1e-15) break;
      }
      return h;
    }

    function tUpperTail(ax, df) {
      if (ax === 0) return 0.5;
      if (!isFinite(ax)) return 0;
      var x2 = ax * ax, t = df / (df + x2), s = x2 / (df + x2), a = 0.5 * df;
      var front = Math.exp(Math.log(ax) + logTPdf(ax, df));
      if (t < (a + 1) / (a + 2.5)) {
        return Math.min(0.5, Math.max(0, front * betaCF(t, a, 0.5) / df));
      }
      return Math.min(0.5, Math.max(0, 0.5 - front * betaCF(s, 0.5, a)));
    }

    function tCdf(x, df) {
      checkDf('tCdf', df);
      x = +x;
      if (isNaN(x)) return NaN;
      if (x === 0) return 0.5;
      return x < 0 ? tUpperTail(-x, df) : 1 - tUpperTail(x, df);
    }

    function solveIncPos(x0, evalFn) {
      var x = x0 > 0 && isFinite(x0) ? x0 : 1, lo = 0, hi = Infinity, prevAbsF = Infinity;
      for (var iter = 0; iter < 100; iter++) {
        var ev = evalFn(x), f = ev[0], fp = ev[1], r2 = ev[2];
        if (f === 0) return x;
        if (f < 0) lo = Math.max(lo, x); else hi = Math.min(hi, x);
        if (isFinite(hi) && hi - lo <= Math.max(1e-300, 1e-13 * x)) return x;
        var next = NaN, usedNewton = false;
        if (fp > 0) {
          var u = f / fp;
          var step = Math.abs(u * r2) < 1 ? u / (1 - 0.5 * u * r2) : u;
          next = x - step;
          if (isFinite(next) && next > lo && next < hi && (iter < 3 || Math.abs(f) < 0.9 * prevAbsF)) {
            usedNewton = true;
          }
        }
        if (!usedNewton) {
          if (isFinite(hi)) {
            next = lo > 0 && hi / lo > 10 ? Math.sqrt(lo * hi) : 0.5 * (lo + hi);
          } else {
            next = isFinite(next) && next > lo ? Math.min(next, x * 16 + 1) : x * 2 + 1;
          }
        }
        prevAbsF = Math.abs(f);
        var dx = Math.abs(next - x);
        x = next;
        if (usedNewton && dx <= Math.max(1e-300, 1e-13 * x)) return x;
      }
      return x;
    }

    function tInv(p, df) {
      checkDf('tInv', df);
      checkProb('tInv', p);
      if (p === 0.5) return 0;
      if (df === 1) return p < 0.5 ? -1 / Math.tan(Math.PI * p) : 1 / Math.tan(Math.PI * (1 - p));
      if (df === 2) return (2 * p - 1) / Math.sqrt(2 * p * (1 - p));
      var neg = p < 0.5, q = neg ? p : 1 - p, x0;
      if (df >= 2) {
        var z = -stdNormInv(q), z2 = z * z;
        var g1 = (z2 + 1) * z / 4;
        var g2 = ((5 * z2 + 16) * z2 + 3) * z / 96;
        var g3 = (((3 * z2 + 19) * z2 + 17) * z2 - 15) * z / 384;
        var g4 = ((((79 * z2 + 776) * z2 + 1482) * z2 - 1920) * z2 - 945) * z / 92160;
        x0 = z + (g1 + (g2 + (g3 + g4 / df) / df) / df) / df;
        if (!(x0 > 0) || !isFinite(x0)) x0 = z;
      } else {
        var logC = logGammaRatioHalf(0.5 * df) - LOG_SQRT2PI + (0.5 * df - 1) * Math.log(df) - Math.log(q);
        x0 = Math.exp(logC / df);
      }
      var x = solveIncPos(x0, function (v) {
        return [q - tUpperTail(v, df), Math.exp(logTPdf(v, df)), -(df + 1) * v / (df + v * v)];
      });
      return neg ? -x : x;
    }

    function chi2Pdf(x, df) {
      checkDf('chi2Pdf', df);
      x = +x;
      if (isNaN(x)) return NaN;
      if (x < 0 || x === Infinity) return 0;
      if (x === 0) return df < 2 ? Infinity : df === 2 ? 0.5 : 0;
      return Math.exp(logGammaTerm(0.5 * df, 0.5 * x)) / x;
    }

    function chi2Cdf(x, df) {
      checkDf('chi2Cdf', df);
      x = +x;
      if (isNaN(x)) return NaN;
      if (x <= 0) return 0;
      if (x === Infinity) return 1;
      return gammaP(0.5 * df, 0.5 * x);
    }

    function chi2Inv(p, df) {
      checkDf('chi2Inv', df);
      checkProb('chi2Inv', p);
      if (df === 2) return -2 * Math.log1p(-p);
      if (df === 1) {
        var z1 = p < 0.5 ? stdNormInv(0.5 + 0.5 * p) : -stdNormInv(0.5 * (1 - p));
        return z1 * z1;
      }
      var a = 0.5 * df, upper = p > 0.5, q = upper ? 1 - p : p, t0;
      if (df >= 1) {
        var z = stdNormInv(p), h = 2 / (9 * df), w = 1 - h + z * Math.sqrt(h);
        t0 = w > 0.05 ? 0.5 * df * w * w * w : Math.exp((Math.log(p * a) + logGamma(a)) / a);
      } else {
        t0 = p < 0.5 ? Math.exp((Math.log(p * a) + logGamma(a)) / a) : Math.max(a, -Math.log(q));
      }
      return 2 * solveIncPos(t0, function (v) {
        var f = upper ? (q - gammaQ(a, v)) : (gammaP(a, v) - p);
        var fp = Math.exp(logGammaTerm(a, v)) / v;
        return [f, fp, (a - 1) / v - 1];
      });
    }

    function binomPmf(k, n, p) {
      if (typeof n !== 'number' || !isFinite(n) || n < 0 || Math.floor(n) !== n) {
        throw new Error('Fable.kit.stat.binomPmf: n must be a non-negative integer');
      }
      if (typeof p !== 'number' || !(p >= 0 && p <= 1)) {
        throw new Error('Fable.kit.stat.binomPmf: p must be in [0, 1]');
      }
      if (typeof k !== 'number' || !isFinite(k) || Math.floor(k) !== k || k < 0 || k > n) return 0;
      if (p === 0) return k === 0 ? 1 : 0;
      if (p === 1) return k === n ? 1 : 0;
      if (n === 0) return 1;
      var m = Math.min(k, n - k), lc;
      if (m <= 128) {
        lc = 0;
        for (var j = 0; j < m; j++) lc += Math.log((n - j) / (j + 1));
      } else if (n >= 20 && k >= 20 && n - k >= 20) {
        lc = -0.5 * Math.log(2 * Math.PI * k * (n - k) / n) - k * Math.log(k / n) - (n - k) * Math.log((n - k) / n)
           + stirling(n) - stirling(k) - stirling(n - k);
      } else {
        lc = logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
      }
      return Math.exp(lc + k * Math.log(p) + (n - k) * Math.log1p(-p));
    }

    return {
      erf: erf,
      normPdf: normPdf,
      normCdf: normCdf,
      normInv: normInv,
      tPdf: tPdf,
      tCdf: tCdf,
      tInv: tInv,
      chi2Pdf: chi2Pdf,
      chi2Cdf: chi2Cdf,
      chi2Inv: chi2Inv,
      binomPmf: binomPmf
    };
  })();
})();
