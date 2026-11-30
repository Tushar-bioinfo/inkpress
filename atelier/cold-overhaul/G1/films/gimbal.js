/*
question:  Why can three rings that each turn freely still lose one way to turn?
hook:      a gimbal: three nested rings holding a model plane (Apollo's guidance platform hung in rings like
           these, and its crew kept the middle ring away from ninety degrees). It stays in the picture to the end.
wrong:     "three rings = three free turns, always" and "lock means a ring jams". On screen: at the lock every
           ring still spins freely, yet the outer and inner ring make the very same turn of the plane.
toy:       yaw 20, pitch 40, roll 60 degrees. Pitch goes 40 -> 90: the angle between the yaw line and the roll
           line is 90 - pitch = 50 -> 0. At pitch 90: (yaw 30, roll 20) and (yaw 50, roll 0) give the same pose.
           Near the lock the outer ring must spin 1 / cos(pitch) times the wanted turn: 11.5 at 85 degrees.
picture:   the gimbal with the middle ring lying flat inside the outer one, the plane's nose pointing up, and the
           roll line lying on the yaw line.
chain:     each ring turns about the line through its pins          -> each ring spins on its pins, its line drawn
           each ring carries the next ring's pins                    -> turn the outer ring, the inner two ride along
           tip the middle ring up                                    -> the middle ring swings; the angle counts down
           the roll line swings onto the yaw line                    -> two dashed lines meet, print plum
           outer and inner ring now make the same turn               -> each spins the plane round the upright; trail
           one turn forward, one back: nothing moves                 -> two rings turn, the plane stays still
           the sideways tip has no ring                              -> a pink line with no pins on it, a ghost plane
           near the lock the rings must race                         -> the 1 / cos curve, a dot riding up it
moments:   whole: the plane swings every way. rings: each ring spins on its line. lock: the middle ring folds flat
           and the roll line lands on the yaw line. same: two rings turn, the plane holds still. lost: the
           ghost plane tipped where no ring can take it. near: the dot shoots up the curve.
terms:     gimbal (the ring mount), Euler angles (the three ring numbers), degree of freedom (one free turn),
           gimbal lock (two ring lines falling into one), quaternion (one turn about one line).
breaks:    the lock is not only at ninety: near it, a small sideways tip needs the outer ring to spin
           1 / cos(pitch) times as fast (the plot). Software avoids it with quaternions.
remember:  Gimbal lock is two pin lines falling into one, so one way to turn is lost.

anatomy:   stand and post; *outer ring* (violet) on upright pins; *middle ring* (ink) on pins in the outer ring;
           *inner ring* (pink) on pins in the middle ring, at the plane's nose and tail; the plane (fuselage,
           swept wings, tailplane, fin, canopy); *the three pin lines* (yaw, pitch, roll axes).
medium:    none: the motion is rigid turns of nested rings. Each ring turns only about its own pin line; that
           line is carried by the ring outside it.
scales:    wide: the whole gimbal on its stand. close: one ring and its pin line. micro: the top pins, where the
           inner ring's pins come to sit on the outer ring's upright line.
doubts:    "turns about what?" -> rings scene draws each pin line as the ring spins.
           "why does tipping the middle ring matter?" -> nest shot: it carries the inner ring's pins.
           "what lines up with what?" -> lock scene: the angle number and the two lines meeting; pins shot.
           "is something jammed?" -> jam shot: every ring still spins freely.
           "which turn is lost?" -> lost scene: the pink line no ring has pins on, and the ghost plane.
           "is ninety the only bad angle?" -> near scene: the 1 / cos curve.
           "how does software escape?" -> quat scene: one line, one turn.

helpers (ADV 5): a 3D gimbal: nested rotations yaw (about up), pitch (about the outer ring's side pins), roll
(about the plane's nose), drawn with a fixed oblique view; each ring is a tube split into its back and front arc
so the rings pass behind and in front of each other; pins, stand, the plane and the three pin lines follow the
same rotations. Rodrigues turn for the ghost plane and the quaternion scene.
*/
(function () {
  var F = Fable, K = F.kit, fmt = K.fmt, words = K.words;
  var D2R = Math.PI / 180;

  /* ---------- 3D maths ---------- */
  function rx(p, a) { a *= D2R; var c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; }
  function ry(p, a) { a *= D2R; var c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
  function rz(p, a) { a *= D2R; var c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function scl(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function unit(a) { var n = Math.sqrt(dot(a, a)); return scl(a, 1 / n); }
  function rot(p, u, a) {                                   /* Rodrigues: turn p by a degrees about unit u */
    a *= D2R; var c = Math.cos(a), s = Math.sin(a);
    return add(add(scl(p, c), scl(cross(u, p), s)), scl(u, dot(u, p) * (1 - c)));
  }
  var VA = -38, VB = 22;                                    /* one fixed view: from the front right, a little above */
  function view(p) { return rx(ry(p, VA), VB); }
  function scr(p, k) { var v = view(p); return [v[0] * k, -v[1] * k, v[2]]; }

  function frames(o) {
    return {
      outer: function (p) { return ry(p, o.yaw); },
      mid: function (p) { return ry(rz(p, o.pitch), o.yaw); },
      inner: function (p) { return ry(rz(rx(p, o.roll), o.pitch), o.yaw); }
    };
  }
  var X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  function rollAxis(o) { return frames(o).inner(X); }
  function lockAngle(o) { return Math.acos(Math.max(-1, Math.min(1, dot(Y, rollAxis(o))))) / D2R; }

  /* ---------- the gimbal ---------- */
  var R = { outer: 1, mid: 0.86, inner: 0.72 }, COL = { outer: 'a2', mid: 'a2', inner: 'a1' }, NS = 120;
  function circ(kind, r, t) {
    var a = Math.cos(t) * r, b = Math.sin(t) * r;
    return kind === 'outer' ? [0, a, b] : kind === 'mid' ? [a, 0, b] : [a, b, 0];
  }
  function arcs(samples, front) {                           /* contiguous runs of the circle on one side of depth 0 */
    var n = samples.length, cls = samples.map(function (s) { return s[2] >= 0; }), i0 = -1, i, j, out = [], cur = null;
    function xy(s) { return [s[0], s[1]]; }
    for (i = 0; i < n; i++) if (cls[i] !== cls[(i + n - 1) % n]) { i0 = i; break; }
    if (i0 < 0) return cls[0] === front ? [samples.concat([samples[0]]).map(xy)] : [];
    for (j = 0; j < n; j++) {
      i = (i0 + j) % n;
      if (cls[i] === front) { if (!cur) cur = [xy(samples[(i + n - 1) % n])]; cur.push(xy(samples[i])); }
      else if (cur) { cur.push(xy(samples[i])); out.push(cur); cur = null; }
    }
    if (cur) { cur.push(xy(samples[i0])); out.push(cur); }
    return out;
  }
  function tube(S, P, pts, col, w, hollow) {
    var L = F.look;
    L.path(S, P(pts), { color: 'paper', w: w + 14 });
    L.path(S, P(pts), { color: col, w: w });
    if (hollow) L.path(S, P(pts), { color: 'paper', w: w * 0.45 });
    else if (w > 14) L.path(S, P(pts.map(function (p) { return [p[0] - w * 0.12, p[1] - w * 0.18]; })), { color: 'paper', w: Math.max(3, w * 0.12) });
  }
  function pinsOf(kind, fr) {                               /* [from, to] in world units for each pin of a ring */
    if (kind === 'outer') return [[fr.outer([0, R.outer, 0]), fr.outer([0, R.outer + 0.09, 0])], [fr.outer([0, -R.outer, 0]), fr.outer([0, -R.outer - 0.09, 0])]];
    if (kind === 'mid') return [[fr.mid([0, 0, R.mid]), fr.mid([0, 0, R.outer])], [fr.mid([0, 0, -R.mid]), fr.mid([0, 0, -R.outer])]];
    return [[fr.inner([R.inner, 0, 0]), fr.inner([R.mid, 0, 0])], [fr.inner([-R.inner, 0, 0]), fr.inner([-R.mid, 0, 0])]];
  }
  function ringHalf(S, P, kind, fr, k, front) {
    var L = F.look, f = fr[kind], i, samples = [];
    for (i = 0; i < NS; i++) samples.push(scr(f(circ(kind, R[kind], i / NS * 2 * Math.PI)), k));
    var w = Math.max(8, 0.075 * k);
    arcs(samples, front).forEach(function (pts) { tube(S, P, pts, COL[kind], w, kind === 'mid'); });
    pinsOf(kind, fr).forEach(function (pin) {
      var a = scr(pin[0], k), b = scr(pin[1], k);
      if (((a[2] + b[2]) / 2 >= 0) !== front) return;
      L.path(S, P([[a[0], a[1]], [b[0], b[1]]]), { color: 'ink', w: Math.max(6, 0.05 * k) });
      var q = P([[a[0], a[1]]])[0];
      L.disc(S, q[0], q[1], Math.max(7, 0.042 * k), { color: 'ink' });
      if (P.k > 0 && k > 200) L.disc(S, q[0], q[1], Math.max(3, 0.014 * k), { color: 'paper' });
    });
  }

  /* the plane, in body units: nose +x, up +y, right wing +z */
  var PLANE = [
    { id: 'wing', pts: [[0.16, 0, 0.05], [-0.1, 0, 0.47], [-0.21, 0, 0.47], [-0.12, 0, 0.05], [-0.12, 0, -0.05], [-0.21, 0, -0.47], [-0.1, 0, -0.47], [0.16, 0, -0.05]] },
    { id: 'tail', pts: [[-0.4, 0, 0.03], [-0.53, 0, 0.19], [-0.6, 0, 0.19], [-0.56, 0, 0.03], [-0.56, 0, -0.03], [-0.6, 0, -0.19], [-0.53, 0, -0.19], [-0.4, 0, -0.03]] },
    { id: 'top', pts: [[0.58, 0, 0], [0.44, 0, 0.06], [0.1, 0, 0.075], [-0.45, 0, 0.045], [-0.58, 0, 0.02], [-0.58, 0, -0.02], [-0.45, 0, -0.045], [0.1, 0, -0.075], [0.44, 0, -0.06]] },
    { id: 'side', pts: [[0.58, 0, 0], [0.44, 0.065, 0], [0.1, 0.08, 0], [-0.45, 0.05, 0], [-0.58, 0.04, 0], [-0.58, -0.02, 0], [-0.45, -0.035, 0], [0.1, -0.065, 0], [0.44, -0.05, 0]] },
    { id: 'fin', pts: [[-0.38, 0.06, 0], [-0.54, 0.27, 0], [-0.61, 0.27, 0], [-0.58, 0.04, 0]] }
  ];
  var CANOPY = [[0.42, 0.06, 0.001], [0.32, 0.105, 0.001], [0.2, 0.085, 0.001], [0.3, 0.06, 0.001]];
  function planeDraw(S, P, toWorld, k, opt) {
    var L = F.look, col = (opt && opt.color) || 'soft', tone = opt && opt.tone;
    var polys = PLANE.map(function (pl) {
      var s = pl.pts.map(function (p) { return scr(toWorld(p), k); });
      return { id: pl.id, s: s, d: s.reduce(function (a, b) { return a + b[2]; }, 0) / s.length };
    }).sort(function (a, b) { return a.d - b.d; });
    polys.forEach(function (pl) {
      var o = { color: col, seed: 'pl-' + pl.id }; if (tone != null) o.tone = tone;
      L.poly(S, P(pl.s.map(function (p) { return [p[0], p[1]]; })), o);
      if (pl.id === 'side' && tone == null) L.poly(S, P(CANOPY.map(function (p) { var q = scr(toWorld(p), k); return [q[0], q[1]]; })), { color: 'paper', seed: 'canopy' });
    });
  }

  function axisLine(S, P, dir, k, col, len) {
    var a = scr(scl(dir, len), k), b = scr(scl(dir, -len), k);
    var p = P([[a[0], a[1]], [b[0], b[1]]]);
    F.look.line(S, p[0][0], p[0][1], p[1][0], p[1][1], { color: col, w: 'guide' });
  }

  /* defines the gimbal's parts: pre:stand, pre:outer, pre:mid, pre:inner, pre:plane, pre:ax:yaw|pitch|roll */
  function gimbal(S, c, o, g) {
    var L = F.look, pre = g.pre || 'g', k = g.k, fr = frames(o), pose = { x: g.x, y: g.y, k: 1 };
    function fig(name, fn) { L.figure(S, pre + '-' + name, pose, fn); }
    c.part(pre + ':stand', function () {
      fig('stand', function (P) {
        var top = scr([0, -R.outer - 0.09, 0], k), bot = scr([0, -1.34, 0], k), base = [];
        for (var i = 0; i < 48; i++) { var t = i / 48 * 2 * Math.PI; var q = scr([0.36 * Math.cos(t), -1.34, 0.36 * Math.sin(t)], k); base.push([q[0], q[1]]); }
        L.poly(S, P(base), { color: 'ink', tone: 0.45, seed: pre + 'base' });
        L.path(S, P([[top[0], top[1]], [bot[0], bot[1]]]), { color: 'ink', w: Math.max(8, 0.06 * k) });
      });
    });
    ['outer', 'mid', 'inner'].forEach(function (kind) {
      c.part(pre + ':' + kind + ':back', function () { fig(kind + 'b', function (P) { ringHalf(S, P, kind, fr, k, false); }); });
    });
    c.part(pre + ':plane', function () { fig('plane', function (P) { planeDraw(S, P, fr.inner, k); }); });
    ['inner', 'mid', 'outer'].forEach(function (kind) {
      c.part(pre + ':' + kind + ':front', function () { fig(kind + 'f', function (P) { ringHalf(S, P, kind, fr, k, true); }); });
    });
    var P0 = function (pts) { return pts.map(function (p) { return [p[0] + g.x, p[1] + g.y]; }); };
    c.part(pre + ':ax:yaw', function () { axisLine(S, P0, Y, k, 'a2', 1.3); }, { dur: 0.7 });
    c.part(pre + ':ax:pitch', function () { axisLine(S, P0, fr.outer(Z), k, 'ink', 1.3); }, { dur: 0.7 });
    c.part(pre + ':ax:roll', function () { axisLine(S, P0, fr.inner(X), k, 'a1', 1.3); }, { dur: 0.7 });
    return { fr: fr, P0: P0 };
  }
  var GALL = ['g:stand', 'g:outer', 'g:mid', 'g:inner', 'g:plane'];
  var GX = 700, GY = 500, GK = 330;
  function pose(c, y0, p0, r0) { return { yaw: c.v('yaw', y0), pitch: c.v('pitch', p0), roll: c.v('roll', r0) }; }

  /* ---------- numbers ---------- */
  var P_START = 40, Y_START = -15, R_START = 60;
  var A0 = lockAngle({ yaw: Y_START, pitch: P_START, roll: R_START });           /* 50 */
  var A1 = lockAngle({ yaw: Y_START, pitch: 90, roll: R_START });                /* 0 */
  var TW = [{ yaw: 100, roll: 30 }, { yaw: 130, roll: 0 }];                        /* the twins at pitch 90 */
  (function () {                                                                  /* they must be the same pose */
    var a = frames({ yaw: TW[0].yaw, pitch: 90, roll: TW[0].roll }), b = frames({ yaw: TW[1].yaw, pitch: 90, roll: TW[1].roll });
    [X, Y, Z].forEach(function (e) { var d = add(a.inner(e), scl(b.inner(e), -1)); if (Math.sqrt(dot(d, d)) > 1e-9) throw new Error('twins differ'); });
  })();
  var TH_NEAR = 85, SPEED = 1 / Math.cos(TH_NEAR * D2R);                          /* 11.47 */
  var SPEED_S = fmt(SPEED, 1);

  /* ---------- scenes ---------- */
  function whole(S, c) {
    var L = F.look, o = pose(c, 0, 0, 0);
    gimbal(S, c, o, { x: GX, y: GY, k: GK });
    c.part('term', function () { L.term(S, 'gimbal', 1500, 540); });
  }

  var CH = [{ k: 'yaw', t: 'YAW', col: 'a2', y: 330 }, { k: 'pitch', t: 'PITCH', col: 'a2', tone: 0.4, y: 540 }, { k: 'roll', t: 'ROLL', col: 'a1', y: 750 }];
  function rings(S, c) {
    var L = F.look, o = pose(c, 35, 20, 25);
    gimbal(S, c, o, { x: GX, y: GY, k: GK });
    CH.forEach(function (h) { c.part('ch:' + h.k, function () { var o2 = { color: h.col, size: 54, w: 300, h: 120 }; if (h.tone) o2.tone = h.tone; L.chip(S, h.t, 1440, h.y, o2); }); });
    CH.forEach(function (h) { c.part('num:' + h.k, function () { L.label(S, fmt(o[h.k], 0) + '°', 1630, h.y, { caps: false, size: 60, anchor: 'start' }); }); });
    c.part('term', function () { L.term(S, 'Euler angles', 1520, 940); });
  }

  function lock(S, c) {
    var L = F.look, o = pose(c, Y_START, P_START, R_START);
    gimbal(S, c, o, { x: GX, y: GY, k: GK });
    var a = lockAngle(o);
    c.part('ang', function () {
      L.num(S, fmt(a, 0) + '°', 1530, 450, { size: 230, color: 'a1' });
      L.label(S, 'yaw to roll', 1530, 640, { caps: false, size: 52 });
    });
  }

  function same(S, c) {
    var L = F.look, o = pose(c, Y_START, 90, R_START), s0 = Y_START + R_START, s = o.yaw + o.roll;
    gimbal(S, c, o, { x: GX, y: GY, k: GK });
    c.part('trail', function () {
      var pts = [], n = Math.max(2, Math.ceil(Math.abs(s - s0) / 2) + 1), i;
      for (i = 0; i < n; i++) {
        var si = s0 + (s - s0) * i / (n - 1), q = scr(frames({ yaw: si, pitch: 90, roll: 0 }).inner([-0.16, 0, 0.47]), GK);
        pts.push([q[0] + GX, q[1] + GY]);
      }
      L.path(S, pts, { color: 'a2', w: 9 });
    });
    c.part('two', function () { L.chip(S, 'SAME TURN', 1530, 540, { color: 'a1', size: 56, w: 420, h: 130 }); });
  }

  function lost(S, c) {
    var L = F.look, o = pose(c, Y_START - 40 + 30, 90, R_START - 40 - 30), g = gimbal(S, c, o, { x: GX, y: GY, k: GK });
    var m = ry(X, o.yaw), tip = c.v('tip', 0);
    c.part('miss:line', function () { axisLine(S, g.P0, m, GK, 'a1', 1.35); });
    c.part('miss:ghost', function () {
      L.figure(S, 'ghost', { x: GX, y: GY, k: 1 }, function (P) {
        planeDraw(S, P, function (p) { return rot(g.fr.inner(p), m, 40 * tip); }, GK, { color: 'a1', tone: 0.5 });
      });
      var n0 = scr(g.fr.inner([0.62, 0, 0]), GK), n1 = scr(rot(g.fr.inner([0.62, 0, 0]), m, 40 * Math.max(tip, 0.05)), GK);
      if (tip > 0.2) L.arrow(S, n0[0] + GX, n0[1] + GY, n1[0] + GX, n1[1] + GY, { color: 'a1', bend: 0.25 });
    });
    var dof = Math.round(c.v('dof', 3));
    c.part('dof', function () {
      L.num(S, fmt(dof, 0), 1540, 430, { size: 260, color: 'a2' });
      L.label(S, 'free turns', 1540, 640, { size: 52 });
    });
    c.part('term', function () { L.term(S, 'degree of freedom', 1520, 860, { size: 50 }); });
    c.part('lock', function () { L.term(S, 'gimbal lock', 1530, 860); });
  }

  /* small ring picture above each symbol */
  function icon(S, kind, cx, cy, k) {
    var L = F.look, fr = frames({ yaw: 0, pitch: 0, roll: 0 }), pts = [], i;
    for (i = 0; i <= 72; i++) { var q = scr(fr[kind](circ(kind, R[kind] / R[kind], i / 72 * 2 * Math.PI)), k); pts.push([q[0] + cx, q[1] + cy]); }
    var ax = kind === 'outer' ? Y : kind === 'mid' ? Z : X, a = scr(scl(ax, 1.3), k), b = scr(scl(ax, -1.3), k);
    L.line(S, a[0] + cx, a[1] + cy, b[0] + cx, b[1] + cy, { color: COL[kind], w: 'guide' });
    L.path(S, pts, { color: COL[kind], w: 14 });
    if (kind === 'mid') L.path(S, pts, { color: 'paper', w: 6 });
  }
  var EQ = ['R', '=', 'R_z(\\psi)', 'R_y(\\theta)', 'R_x(\\phi)'];
  function formula(S, c) {
    var L = F.look, row = L.eqRow(S, EQ, 960, 560, { size: 130, gap: 40 });
    c.part('lhs', function () { row[0].draw(); row[1].draw(); });
    [['yaw', 'outer', 2], ['pitch', 'mid', 3], ['roll', 'inner', 4]].forEach(function (d) {
      var b = row[d[2]].box;
      c.part(d[0] + ':icon', function () { icon(S, d[1], b.cx, 300, 80); });
      c.part(d[0] + ':eq', function () { row[d[2]].draw(); });
      c.part(d[0] + ':lab', function () { L.label(S, d[0], b.cx, b.y + b.h + 90, { size: 52 }); });
    });
  }
  var EQ2 = ['R', '=', 'R_z(\\psi+\\phi)', 'R_y(90^\\circ)'];
  var TOY = fmt(TW[0].yaw, 0) + '^\\circ + ' + fmt(TW[0].roll, 0) + '^\\circ = ' + fmt(TW[1].yaw, 0) + '^\\circ + ' + fmt(TW[1].roll, 0) + '^\\circ';
  function sumScene(S, c) {
    var L = F.look, row = L.eqRow(S, EQ2, 960, 440, { size: 130, gap: 40 });
    c.part('lhs', function () { row[0].draw(); row[1].draw(); });
    c.part('p90', function () { row[3].draw(); });
    c.part('sum', function () { row[2].draw(); });
    c.part('toy', function () { L.eq(S, TOY, 960, 760, { size: 110 }); });
  }

  function twins(S, c) {
    var L = F.look;
    TW.forEach(function (t, i) {
      var pre = i ? 'b' : 'a', x = i ? 1400 : 520;
      gimbal(S, c, { yaw: t.yaw, pitch: 90, roll: t.roll }, { pre: pre, x: x, y: 460, k: 250 });
      c.part('l' + pre, function () { L.eq(S, '\\psi = ' + fmt(t.yaw, 0) + '^\\circ,\\ \\phi = ' + fmt(t.roll, 0) + '^\\circ', x, 930, { size: 80 }); });
    });
  }

  function near(S, c) {
    var L = F.look, G = F.geo, th = c.v('th', 30);
    var ax = L.axes(S, G.box(340, 170, 1260, 680), { measure: true, x: { dom: [0, 90], ticks: [0, 45, 90], label: 'pitch' }, y: { dom: [0, 12], ticks: [0, 6, 12], label: 'ring speed' } });
    c.part('axes', function () { L.axes(S, G.box(340, 170, 1260, 680), { x: { dom: [0, 90], ticks: [0, 45, 90], label: 'pitch' }, y: { dom: [0, 12], ticks: [0, 6, 12], label: 'ring speed' } }); });
    var f = function (t) { return 1 / Math.cos(t * D2R); };
    c.part('curve', function (q) {
      L.path(S, G.fn(f, 0, 85.2 * q + 0.01, 90).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; }), { color: 'a2', w: 'data' });
    }, { dur: 1.2 });
    c.part('dot', function () {
      var x = ax.sx(th), y = ax.sy(f(th));
      L.line(S, x, y, x, ax.sy(0), { w: 'guide', color: 'a1' });
      L.disc(S, x, y, 22, { color: 'a1' });
    });
    c.part('read', function () { L.num(S, '×' + fmt(f(th), 1), ax.sx(24), ax.sy(9), { size: 200, color: 'a1' }); });
  }

  var QU = unit([0.45, 1, 0.35]);
  function quat(S, c) {
    var L = F.look, qa = c.v('qa', 0), k = 820, cx = 860, cy = 540;
    var base = function (p) { return ry(rz(p, 15), 25); };
    c.part('plane', function () {
      L.figure(S, 'qplane', { x: cx, y: cy, k: 1 }, function (P) { planeDraw(S, P, function (p) { return rot(base(p), QU, qa); }, k); });
    });
    c.part('line:axis', function () { axisLine(S, function (pts) { return pts.map(function (p) { return [p[0] + cx, p[1] + cy]; }); }, QU, k, 'a2', 0.95); });
    c.part('line:trail', function () {
      var pts = [], i, n = Math.max(2, Math.ceil(qa / 3) + 1);
      for (i = 0; i < n; i++) { var q = scr(rot(base([0.58, 0, 0]), QU, qa * i / (n - 1)), k); pts.push([q[0] + cx, q[1] + cy]); }
      L.path(S, pts, { color: 'a1', w: 9 });
    });
    c.part('term', function () { L.term(S, 'quaternion', 1560, 900); });
  }

  function home(S, c) {
    var o = pose(c, Y_START - 70, 90, R_START - 70);
    gimbal(S, c, o, { x: GX, y: GY, k: GK });
  }

  F.film({ id: 'gimbal', name: 'Why gimbal lock happens', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'Three rings can point a plane any way, so how does one turn go missing?',
      draw: function (S) { F.look.card(S, ['Gimbal', 'lock']); } },

    { id: 'hook', scene: 'whole', draw: whole, beats: [
      { say: 'Here are three rings, one inside the next.', show: GALL.slice(0, 4), focus: GALL.slice(0, 4), cam: 'wide' },
      { say: 'A model plane sits in the middle of them.', show: 'g:plane', focus: 'g:plane', cam: { on: 'g:plane', fit: 0.55 } },
      { say: 'Each ring swings on two pins, so the plane can face any way.', focus: GALL, cam: 'wide',
        set: { yaw: { to: 35, over: 1.6 }, pitch: { to: 20, over: 1.4, after: 0.5 }, roll: { to: 25, over: 1.4, after: 1 } }, pause: 0.4 },
      { say: 'Apollo steadied its guidance in a mount like this, a gimbal.', show: 'term', focus: ['g', 'term'], pause: 0.5 } ] },

    { id: 'yaw', scene: 'rings', draw: rings, beats: [
      { say: 'Start with the outer ring.', show: GALL, focus: 'g:outer', cam: 'wide' },
      { say: 'It spins about the upright line through its pins.', show: 'g:ax:yaw', focus: ['g:outer', 'g:ax:yaw'],
        set: { yaw: { to: 80, over: 2 } } },
      { say: 'Pilots call that turn yaw.', show: 'ch:yaw', focus: ['g:outer', 'ch:yaw'] } ] },
    { id: 'pitch', scene: 'rings', draw: rings, beats: [
      { say: 'The middle ring hangs on side pins in the outer ring.', focus: 'g:mid' },
      { say: 'It tips the nose up and down.', show: 'g:ax:pitch', focus: ['g:mid', 'g:ax:pitch'], set: { pitch: { to: 40, over: 1.8 } } },
      { say: 'That turn is pitch.', show: 'ch:pitch', focus: ['g:mid', 'ch:pitch'] } ] },
    { id: 'roll', scene: 'rings', draw: rings, beats: [
      { say: 'The inner ring hangs on pins at the nose and tail.', focus: 'g:inner' },
      { say: 'It rolls the plane about its own nose.', show: 'g:ax:roll', focus: ['g:inner', 'g:ax:roll'], set: { roll: { to: 60, over: 1.8 } } },
      { say: 'That turn is roll.', show: 'ch:roll', focus: ['g:inner', 'ch:roll'] } ] },
    { id: 'nest', scene: 'rings', draw: rings, beats: [
      { say: 'Each ring carries the pins of the ring inside it,', focus: 'g' },
      { say: 'so when the outer ring turns, both inner rings ride along.', focus: 'g', set: { yaw: { to: Y_START, over: 2.4 } }, pause: 0.3 } ] },
    { id: 'euler', scene: 'rings', draw: rings, beats: [
      { say: 'Three numbers, one per ring, fix the pose of the plane.', show: 'num', focus: ['ch', 'num'] },
      { say: 'The books call them Euler angles.', show: 'term', focus: ['num', 'term'], pause: 0.5 } ] },
    { id: 'guess', scene: 'rings', draw: rings, beats: [
      { say: 'Three rings, three free turns, so every turn seems possible.', hide: ['term', 'num'], focus: 'g' },
      { say: 'Now tip the middle ring until the nose points straight up.', focus: ['g:mid', 'ch:pitch'] } ] },
    { id: 'predict', scene: 'rings', draw: rings, min: 5,
      say: 'What do you think happens to the three turns?', focus: 'g' },

    { id: 'lock', scene: 'lock', draw: lock, beats: [
      { say: 'Watch the yaw line and the roll line.', show: GALL.concat(['g:ax:yaw', 'g:ax:roll']), focus: 'g:ax', cam: 'wide' },
      { say: 'Right now they are ' + words(fmt(A0, 0)) + ' degrees apart.', show: 'ang', focus: ['g:ax', 'ang'] },
      { say: 'As the nose comes up, the gap closes.', focus: ['g:mid', 'ang'], set: { pitch: { to: 75, over: 2.2 } } },
      { say: 'The middle ring folds flat into the outer ring,', focus: ['g:mid', 'g:outer'], set: { pitch: { to: 90, over: 1.6, as: 'out' } } },
      { say: 'and the roll line lies on the yaw line: ' + words(fmt(A1, 0)) + ' degrees.', focus: ['g:ax', 'ang'], pause: 0.8 } ] },
    { id: 'pins', scene: 'lock', draw: lock, beats: [
      { say: 'Up close, the inner ring now turns on the outer ring\'s upright line.', hide: 'ang', focus: ['g:inner', 'g:ax'], cam: { on: [GX, 235], z: 2.1 }, pause: 0.6 } ] },

    { id: 'outerturn', scene: 'same', draw: same, beats: [
      { say: 'Turn the outer ring, and the plane spins round the upright.', show: GALL.concat(['g:ax:yaw', 'trail']), focus: ['g:outer', 'trail'], cam: 'wide',
        set: { yaw: { to: Y_START - 40, over: 2 } } } ] },
    { id: 'innerturn', scene: 'same', draw: same, beats: [
      { say: 'Turn the inner ring instead, and it spins the very same way.', focus: ['g:inner', 'trail'], set: { roll: { to: R_START - 40, over: 2 } } },
      { say: 'Two rings, one turn.', show: 'two', focus: ['g:plane', 'two'], pause: 0.5 } ] },
    { id: 'cancel', scene: 'same', draw: same, beats: [
      { say: 'Turn one forward and the other back at once,', hide: 'two', focus: ['g:outer', 'g:inner'],
        set: { yaw: { to: Y_START - 10, over: 2 }, roll: { to: R_START - 70, over: 2 } } },
      { say: 'and the plane does not move at all.', focus: 'g:plane', pause: 0.6 } ] },

    { id: 'lost', scene: 'lost', draw: lost, beats: [
      { say: 'So which turn is gone?', show: GALL.concat(['g:ax:yaw', 'g:ax:pitch']), focus: 'g', cam: 'wide' },
      { say: 'Tipping the nose sideways, along this pink line.', show: 'miss', focus: ['miss', 'g:plane'], cam: { on: 'g:plane', fit: 0.6 }, set: { tip: { to: 1, over: 1.6 } } },
      { say: 'No ring has its pins on that line.', focus: ['miss', 'g:ax'], cam: 'wide' },
      { say: 'Three free turns have become two.', show: 'dof', focus: ['dof', 'miss'], set: { dof: { to: 2, over: 0.6, as: 'step', after: 0.6 } } },
      { say: 'The books call each free turn a degree of freedom.', show: 'term', focus: ['dof', 'term'], pause: 0.4 } ] },
    { id: 'jam', scene: 'lost', draw: lost, beats: [
      { say: 'Yet nothing is jammed: every ring still spins freely.', hide: ['term', 'dof'], focus: 'g',
        set: { yaw: { to: Y_START - 70, over: 2.4 } } },
      { say: 'That is gimbal lock.', show: 'lock', focus: ['g', 'lock'], pause: 0.7 } ] },

    { id: 'formula', scene: 'formula', draw: formula, beats: [
      { say: 'In symbols, the pose is three turns in a row.', show: ['lhs', 'yaw:eq', 'pitch:eq', 'roll:eq'], focus: ['lhs', 'yaw:eq', 'pitch:eq', 'roll:eq'], allow: ['crowded'] },
      { say: 'First yaw by psi, the outer ring,', show: ['yaw:icon', 'yaw:lab'], focus: 'yaw' },
      { say: 'then pitch by theta, the middle ring,', show: ['pitch:icon', 'pitch:lab'], focus: 'pitch' },
      { say: 'then roll by phi, the inner ring.', show: ['roll:icon', 'roll:lab'], focus: 'roll' } ] },
    { id: 'sum', scene: 'sum', draw: sumScene, beats: [
      { say: 'Set theta to ninety degrees,', show: ['lhs', 'p90'], focus: 'p90' },
      { say: 'and yaw and roll fold into one turn, psi plus phi.', show: 'sum', focus: 'sum' },
      { say: words(fmt(TW[0].yaw, 0)) + ' plus ' + words(fmt(TW[0].roll, 0)) + ' is the same as ' + words(fmt(TW[1].yaw, 0)) + ' plus ' + words(fmt(TW[1].roll, 0)) + '.', show: 'toy', focus: 'toy', pause: 0.4 } ] },
    { id: 'twins', scene: 'twins', draw: twins, beats: [
      { say: 'Side by side, the outer rings point different ways,', show: ['a:stand', 'a:outer', 'a:mid', 'a:inner', 'a:plane', 'b:stand', 'b:outer', 'b:mid', 'b:inner', 'b:plane', 'la', 'lb'], focus: ['a:outer', 'b:outer'], cam: 'wide', allow: ['manyNew'] },
      { say: 'but the two planes sit exactly alike.', focus: ['a:plane', 'b:plane'], pause: 0.6 } ] },

    { id: 'near', scene: 'near', draw: near, beats: [
      { say: 'Near ninety degrees it already goes wrong.', show: ['axes', 'curve'], focus: ['axes', 'curve'] },
      { say: 'To tip the nose sideways, the outer ring must race.', show: ['dot', 'read'], focus: ['dot', 'read'],
        set: { th: { to: TH_NEAR, over: 3, as: 'in' } } },
      { say: 'At ' + words(fmt(TH_NEAR, 0)) + ' degrees it spins ' + words(SPEED_S) + ' times as fast as the plane turns.', focus: ['read', 'dot'], pause: 0.6 },
      { say: 'So Apollo kept its middle ring well short of ninety.', focus: ['curve', 'dot'], set: { th: { to: 60, over: 1.6 } } } ] },

    { id: 'quat', scene: 'quat', draw: quat, beats: [
      { say: 'Software skips the rings: it stores one turn, about one line.', show: ['plane', 'line'], focus: ['plane', 'line'], set: { qa: { to: 70, over: 2.4 } } },
      { say: 'The books call that stored turn a quaternion.', show: 'term', focus: ['plane', 'term'], pause: 0.5 } ] },

    { id: 'home', scene: 'home', draw: home, beats: [
      { say: 'Tip the locked middle ring back down, and the roll line swings free.', show: GALL.concat(['g:ax:yaw', 'g:ax:roll']), focus: ['g:mid', 'g:ax'], cam: 'wide', set: { pitch: { to: 30, over: 2.4, after: 0.6 } } },
      { say: 'Gimbal lock is two pin lines falling into one, so a turn is lost.', focus: 'g', pause: 0.8 } ] },
    { id: 'end', card: true, say: 'Two lines become one, and a turn is gone.',
      draw: function (S) { F.look.card(S, ['Gimbal', 'lock']); } }
  ] });
})();
