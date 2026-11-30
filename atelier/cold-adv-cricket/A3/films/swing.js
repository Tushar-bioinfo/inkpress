/* swing — "How a cricket ball swings".
   adv film: Poster cut-paper silhouettes for the cricket ball, stumps, and airflow scenes;
   plain geometric diagrams, plots, and formula scenes for angles, speed-vs-force curve, and swing distance.

   who:      a curious beginner
   knows:    basic pushes and motion; no fluid dynamics assumed
   question: a bowler rolls the seam backward with zero sideways spin — so what pushes the ball sideways in mid-air?
   wrong:    sideways spin (Magnus effect, like a curving football); shown to fail because a swing bowler bowls backspin with zero sidespin
   toy:      160 g (0.16 kg) cricket ball, 20 m pitch, 120 km/h (0.6 s flight), 20 deg seam angle, laminar separation 85 deg vs turbulent 120 deg (35 deg extra cling), 0.4 N side force -> 2.5 m/s^2 -> 45 cm sideways swing
   picture:  a top-down cricket ball split pink (rough) and violet (shiny) with its raised stitched seam angled 20 degrees into the air
   moments:  pitch (ball swerving 45 cm past off stump), wrong (sideways spin vs straight backspin), ball (seam angling 20 degrees), layer (laminar quits early at 85 deg vs turbulent clings to 120 deg), angles (35 deg extra cling wedge), push (downward wake steering and upward third-law push), formula (late swing from t^2), test (seam straight 0 cm vs flipped -20 deg), curve (speed vs force crossing zero), reverse (144 km/h shiny layer trips and clings to 125 deg while seam layer tires at 105 deg)
   terms:    boundary layer, laminar flow, turbulent flow, separation point, reverse swing
   breaks:   at 144 km/h (0.5 s flight) on a worn ball, even the shiny side trips early into thin turbulent flow (125 deg) while the thick seam-tripped layer quits earlier (105 deg), flipping the force to -0.32 N (-25 cm): reverse swing
   remember: a cricket ball always swings toward the side where air clings longer.

   Colour: pink a1 = rough leather, turbulent churning air, extra cling, wake deflection, sideways swing push (and false sidespin);
           violet a2 = smooth shiny leather, smooth laminar flow, stumps, straight aim line, measured values and words.
   Riso order: pink ink prints before violet ink where they overlap. */
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, Geo = F.geo, K = F.kit, E = F.filmEase;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function w0(v) { return words(fmt(v, 0)); }
  function must(ok, msg) { if (!ok) throw new Error('swing film: ' + msg); }

  /* ---------------------------------------------------------------- computed physics (never typed) */
  var BALL_MASS = 0.16;                                /* kg */
  var PITCH_M = 20;                                    /* m */
  var V_KMH = 120;                                     /* km/h */
  var V_MS = V_KMH / 3.6;                              /* 33.333... m/s */
  var T_FLIGHT = PITCH_M / V_MS;                       /* 0.6 s exact */
  var SEAM_DEG = 20;                                   /* deg */
  var THETA_L = 85;                                    /* deg laminar separation */
  var THETA_T = 120;                                   /* deg turbulent separation */
  var DTHETA = THETA_T - THETA_L;                      /* 35 deg extra cling */
  var F_SIDE = 0.4;                                    /* N */
  var A_SIDE = F_SIDE / BALL_MASS;                     /* 2.5 m/s^2 exact */
  var SWING_M = 0.5 * A_SIDE * T_FLIGHT * T_FLIGHT;    /* 0.45 m exact */
  var SWING_CM = SWING_M * 100;                        /* 45 cm exact */
  var SWING_HALF_CM = 0.5 * A_SIDE * Math.pow(T_FLIGHT / 2, 2) * 100; /* 11.25 cm (1/4 in 1st half) */

  var V_REV_KMH = 144;                                 /* km/h */
  var V_REV_MS = V_REV_KMH / 3.6;                      /* 40 m/s exact */
  var T_REV = PITCH_M / V_REV_MS;                      /* 0.5 s exact */
  var THETA_REV_TOP = 105;                             /* deg thick tired turbulent on seam side */
  var THETA_REV_BOT = 125;                             /* deg thin fresh turbulent on shiny side */
  var F_REV = -0.32;                                   /* N */
  var A_REV = F_REV / BALL_MASS;                       /* -2.0 m/s^2 exact */
  var SWING_REV_CM = 0.5 * A_REV * T_REV * T_REV * 100; /* -25 cm exact */

  var FORCE_KNOTS = [
    [80, 0.10, 0.008],
    [120, 0.40, 0.0],
    [134, 0.00, -0.042],
    [144, -0.32, -0.018],
    [160, -0.42, 0.0]
  ];
  function swingForce(v) {
    if (v <= FORCE_KNOTS[0][0]) return FORCE_KNOTS[0][1];
    var last = FORCE_KNOTS[FORCE_KNOTS.length - 1];
    if (v >= last[0]) return last[1];
    for (var i = 0; i < FORCE_KNOTS.length - 1; i++) {
      var k0 = FORCE_KNOTS[i], k1 = FORCE_KNOTS[i + 1];
      if (v >= k0[0] && v <= k1[0]) {
        var h = k1[0] - k0[0], t = (v - k0[0]) / h, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * k0[1] + (t3 - 2 * t2 + t) * h * k0[2] +
               (-2 * t3 + 3 * t2) * k1[1] + (t3 - t2) * h * k1[2];
      }
    }
    return 0;
  }

  must(Math.abs(T_FLIGHT - 0.6) < 1e-9, 'flight time is 0.6 s');
  must(Math.abs(A_SIDE - 2.5) < 1e-9, 'side acceleration is 2.5 m/s^2');
  must(Math.abs(SWING_CM - 45) < 1e-9, 'conventional swing is 45 cm');
  must(Math.abs(SWING_HALF_CM - 11.25) < 1e-9, 'half-flight swing is 1/4 of 45 cm');
  must(Math.abs(T_REV - 0.5) < 1e-9, 'reverse flight time is 0.5 s');
  must(Math.abs(SWING_REV_CM + 25) < 1e-9, 'reverse swing is -25 cm');
  must(Math.abs(swingForce(120) - 0.40) < 1e-9, 'force at 120 km/h is 0.40 N');
  must(Math.abs(swingForce(134)) < 1e-9, 'force crosses 0 at 134 km/h');
  must(Math.abs(swingForce(144) + 0.32) < 1e-9, 'force at 144 km/h is -0.32 N');

  /* ---------------------------------------------------------------- shared geometry & Poster ball */
  var CX = 960, CY = 540, R_HERO = 244;
  function ptOn(cx, cy, r, deg) {
    var a = deg * Math.PI / 180;
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  }
  function circlePts(cx, cy, r, n) {
    var out = [];
    for (var i = 0; i < (n || 64); i++) out.push(ptOn(cx, cy, r, i * 360 / (n || 64)));
    return out;
  }
  function halfPts(cx, cy, R, a0, a1, rough) {
    var n = 44, out = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n, deg = lerp(a0, a1, u);
      var edge = rough ? Math.sin(Math.PI * u) * (3.5 * Math.sin(i * 1.7) + 2.2 * Math.cos(i * 2.9)) : 0;
      out.push(ptOn(cx, cy, R + edge, deg));
    }
    return out;
  }
  function drawSeam(S, cx, cy, R, deg, seed, backPhase) {
    var L = F.look, rad = deg * Math.PI / 180;
    var ux = Math.cos(rad), uy = -Math.sin(rad), nx = -uy, ny = ux;
    var hw = Math.max(8, R * 0.082), ext = R + Math.max(5, R * 0.045), step = R * 0.19;
    var tip = ext - hw * 0.6;
    var band = [
      [cx - ux * ext - nx * hw * 0.55, cy - uy * ext - ny * hw * 0.55],
      [cx - ux * tip - nx * hw, cy - uy * tip - ny * hw],
      [cx + ux * tip - nx * hw, cy + uy * tip - ny * hw],
      [cx + ux * ext - nx * hw * 0.55, cy + uy * ext - ny * hw * 0.55],
      [cx + ux * ext + nx * hw * 0.55, cy + uy * ext + ny * hw * 0.55],
      [cx + ux * tip + nx * hw, cy + uy * tip + ny * hw],
      [cx - ux * tip + nx * hw, cy - uy * tip + ny * hw],
      [cx - ux * ext + nx * hw * 0.55, cy - uy * ext + ny * hw * 0.55]
    ];
    L.path(S, band, { fill: 'ink', w: 0, closed: true, seed: seed + 'sm', lint: false });
    if (R < 40) return;
    var count = 9, span = count * step, ph = ((backPhase || 0) % 1) * step;
    for (var k = 0; k < count; k++) {
      var s = -span / 2 + (k + 0.5) * step - ph;
      while (s < -span / 2) s += span;
      while (s > span / 2) s -= span;
      if (Math.abs(s) > R - 18) continue;
      [-1, 1].forEach(function (side, si) {
        var bx = cx + ux * s + nx * side * hw * 0.48, by = cy + uy * s + ny * side * hw * 0.48;
        var dl = Math.max(5, R * 0.045), dn = Math.max(2.5, R * 0.016) * side;
        L.line(S, bx - ux * dl - nx * dn, by - uy * dl - ny * dn, bx + ux * dl + nx * dn, by + uy * dl + ny * dn,
          { color: 'paper', w: Math.max(2.5, R * 0.018), seed: seed + 'st' + k + si, lint: false });
      });
    }
  }
  function drawBallHalves(S, cx, cy, R, deg, opts) {
    var L = F.look, roughSide = opts.roughSide == null ? 1 : opts.roughSide, seed = opts.seed || 'bl';
    var rA0 = roughSide > 0 ? deg : deg + 180;
    var sA0 = roughSide > 0 ? deg + 180 : deg;
    /* Riso order: pink rough half first, then violet shiny half */
    L.path(S, halfPts(cx, cy, R, rA0, rA0 + 180, true), { fill: 'a1', w: 0, closed: true, seed: seed + 'rh', lint: false });
    if (R >= 40) {
      var rMid = rA0 + 90;
      [-26, 4, 34].forEach(function (off, i) {
        var p0 = ptOn(cx, cy, R * (0.42 + 0.14 * (i % 2)), rMid + off - 10);
        var p1 = ptOn(cx, cy, R * (0.64 + 0.1 * i), rMid + off + 8);
        L.line(S, p0[0], p0[1], p1[0], p1[1], { color: 'paper', w: Math.max(3, R * 0.022), seed: seed + 'sc' + i, lint: false });
      });
    }
    L.path(S, halfPts(cx, cy, R, sA0, sA0 + 180, false), { fill: 'a2', w: 0, closed: true, seed: seed + 'sh', lint: false });
    if (R >= 40) {
      var sMid = sA0 + 90, gl = [];
      for (var j = 0; j <= 16; j++) gl.push(ptOn(cx, cy, R * 0.77, lerp(sMid - 34, sMid + 26, j / 16)));
      L.path(S, gl, { color: 'paper', w: Math.max(4, R * 0.038), seed: seed + 'gl', lint: false });
    }
  }
  function drawBall(S, cx, cy, R, deg, opts) {
    opts = opts || {};
    drawBallHalves(S, cx, cy, R, deg, opts);
    if (opts.showSeam !== false) drawSeam(S, cx, cy, R, deg, opts.seed || 'bl', opts.backPhase || 0);
  }

  /* ---------------------------------------------------------------- potential-flow streamlines + wake */
  function buildStream(cx, cy, R, side, sepDeg, turbMode, lane, opts) {
    opts = opts || {};
    var b = (opts.baseOff || 24) + lane * (opts.laneGap || 38);
    var rEff = R + (opts.hugPad || 10);
    var pts = [], phiMin = Math.atan2(b, 1580 - cx) * 180 / Math.PI;
    var nHug = 46;
    for (var i = 0; i <= nHug; i++) {
      var phi = lerp(phiMin, sepDeg, i / nHug), s = Math.sin(phi * Math.PI / 180);
      var r = (b + Math.sqrt(b * b + 4 * rEff * rEff * s * s)) / (2 * Math.max(s, 1e-4));
      pts.push(ptOn(cx, cy, r, side * phi));
    }
    var pSep = pts[pts.length - 1], pPrev = pts[pts.length - 2];
    var tx = pSep[0] - pPrev[0], ty = pSep[1] - pPrev[1], tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen; ty /= tLen;
    var tailLen = opts.tailLen || 420, nTail = 22, endAngle = Math.atan2(ty, tx);
    /* Wrap target wake angle to nearest 2*PI of endAngle so separation never loops */
    var wakeAim = opts.wakeAim != null ? opts.wakeAim : (sepDeg > 100 ? side * 0.22 : -side * 0.04);
    var targetAng = Math.PI - wakeAim;
    while (targetAng - endAngle > Math.PI) targetAng -= 2 * Math.PI;
    while (targetAng - endAngle < -Math.PI) targetAng += 2 * Math.PI;
    var p = [pSep[0], pSep[1]], step = tailLen / nTail;
    for (var k = 1; k <= nTail; k++) {
      var u = k / nTail, ang = lerp(endAngle, targetAng, E(clamp(u * 1.1, 0, 1)));
      p = [p[0] + Math.cos(ang) * step, p[1] + Math.sin(ang) * step];
      pts.push(p);
    }
    if (!turbMode) return pts;
    var amp = turbMode === 'thick' ? 12.0 : 6.8;
    var tripDeg = opts.tripDeg != null ? opts.tripDeg : 20;
    var freq = turbMode === 'thick' ? 0.085 : 0.125;
    var out = [], arcS = 0;
    for (var m = 0; m < pts.length; m++) {
      var pt = pts[m], prev = m > 0 ? pts[m - 1] : pt, nxt = m < pts.length - 1 ? pts[m + 1] : pt;
      if (m > 0) arcS += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      var dx = pt[0] - cx, dy = pt[1] - cy;
      var deg = Math.atan2(-side * dy, dx) * 180 / Math.PI;
      var ramp = clamp((deg - tripDeg) / 22, 0, 1);
      var vx = nxt[0] - prev[0], vy = nxt[1] - prev[1], vl = Math.hypot(vx, vy) || 1;
      var nx = -vy / vl, ny = vx / vl;
      var w = amp * ramp * Math.sin(arcS * freq + lane * 1.35);
      out.push([pt[0] + nx * w, pt[1] + ny * w]);
    }
    return out;
  }
  function slicePath(pts, u) {
    if (u <= 0.005) return [];
    if (u >= 0.999) return pts;
    var lens = [0], tot = 0;
    for (var i = 1; i < pts.length; i++) {
      tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      lens.push(tot);
    }
    var target = tot * clamp(u, 0, 1), out = [pts[0]];
    for (var k = 1; k < pts.length; k++) {
      if (lens[k] <= target) { out.push(pts[k]); continue; }
      var f = (target - lens[k - 1]) / Math.max(1e-6, lens[k] - lens[k - 1]);
      out.push([lerp(pts[k - 1][0], pts[k][0], f), lerp(pts[k - 1][1], pts[k][1], f)]);
      break;
    }
    return out;
  }
  function drawHead(S, pts, color, size, seed) {
    if (pts.length < 2) return;
    var a = pts[pts.length - 2], b = pts[pts.length - 1];
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]), sz = size || 16;
    var p1 = [b[0] - Math.cos(ang - 0.5) * sz, b[1] - Math.sin(ang - 0.5) * sz];
    var p2 = [b[0] - Math.cos(ang + 0.5) * sz, b[1] - Math.sin(ang + 0.5) * sz];
    F.look.path(S, [p1, b, p2], { fill: color, w: 0, closed: true, seed: seed, lint: false });
  }
  function drawStreamSet(S, cx, cy, R, side, sepDeg, turbMode, lanes, u, color, opts) {
    opts = opts || {};
    var w = opts.w || (turbMode === 'thick' ? 10.5 : 8);
    for (var l = 0; l < lanes; l++) {
      var full = buildStream(cx, cy, R, side, sepDeg, turbMode, l, opts);
      var sub = slicePath(full, u);
      if (sub.length < 2) continue;
      F.look.path(S, sub, { color: color, w: w, seed: (opts.seed || 'st') + l, lint: false });
      if (u > 0.08) drawHead(S, sub, color, opts.headSize || 18, (opts.seed || 'st') + 'h' + l);
    }
  }

  /* ---------------------------------------------------------------- scene "pitch": stumps, aim line, swerve */
  var PX0 = 280, PX1 = 1480, PY_AIM = 655, PY_END = 365;
  function pitchPos(u) { return [lerp(PX0, PX1, u), PY_AIM - (PY_AIM - PY_END) * u * u]; }
  function drawStumps(S, x, yMid, scale, seed) {
    var L = F.look, dy = 48 * scale, dx = 28 * scale, h = 120 * scale, sw = 16 * scale;
    [-1, 0, 1].forEach(function (k, i) {
      var bx = x + k * 8 * scale, by = yMid + k * dy, tx = bx + dx, ty = by - h;
      L.path(S, [[bx - sw / 2, by], [tx - sw / 2, ty], [tx + sw / 2, ty], [bx + sw / 2, by]],
        { fill: 'a2', w: 0, closed: true, seed: seed + 'sp' + i, lint: false });
    });
    var t0x = x - 8 * scale + dx, t0y = yMid - dy - h, t1x = x + dx, t1y = yMid - h, t2x = x + 8 * scale + dx, t2y = yMid + dy - h;
    L.line(S, t0x, t0y - 3 * scale, t1x, t1y - 3 * scale, { color: 'ink', w: 7 * scale, seed: seed + 'b0', lint: false });
    L.line(S, t1x, t1y - 3 * scale, t2x, t2y - 3 * scale, { color: 'ink', w: 7 * scale, seed: seed + 'b1', lint: false });
  }
  function pitch(S, c) {
    var L = F.look, fly = c.v('fly', 0);
    L.line(S, PX0, PY_AIM - 210, PX0, PY_AIM + 180, { color: 'soft', w: 'thin', seed: 'cr0', lint: false });
    c.part('stumps', function () {
      L.line(S, PX1, PY_AIM - 210, PX1, PY_AIM + 180, { color: 'soft', w: 'thin', seed: 'cr1', lint: false });
      drawStumps(S, PX1, PY_AIM, 1, 'pst');
    });
    c.part('aim', function () {
      L.line(S, PX0, PY_AIM, PX1 - 24, PY_AIM, { color: 'a2', w: 'guide', dash: [18, 14], seed: 'paim', lint: false });
    }, { wipe: 'right', dur: 0.9 });
    c.part('ball', function () {
      var trail = K.trail(pitchPos, fly, 24);
      if (trail.length >= 2) L.path(S, trail, { color: 'a1', w: 11, seed: 'ptrl', lint: false });
      var p = pitchPos(fly);
      drawBall(S, p[0], p[1], 38, SEAM_DEG, { roughSide: 1, seed: 'pbl' });
    });
    c.part('gap', function () {
      L.dim(S, PX1 + 88, PY_AIM, PX1 + 88, PY_END, fmt(SWING_CM, 0) + ' cm', { side: -1, off: 54, size: 60, color: 'a1', seed: 'pgap' });
    }, { wipe: 'up', dur: 0.7 });
  }

  /* ---------------------------------------------------------------- scene "wrong": sideways spin vs backspin */
  function drawSpinArc(S, cx, cy, r, a0, a1, color, seed, cw) {
    var pts = [];
    for (var i = 0; i <= 28; i++) pts.push(ptOn(cx, cy, r, lerp(a0, a1, i / 28)));
    F.look.path(S, pts, { color: color, w: 13, seed: seed, lint: false });
    drawHead(S, cw ? pts : pts.slice().reverse(), color, 30, seed + 'hd');
  }
  function wrong(S, c) {
    var L = F.look, sp = c.v('spin', 0), bk = c.v('back', 0);
    c.part('ball', function () {
      drawBall(S, CX, CY, R_HERO, 0, { roughSide: 1, backPhase: bk * 5.0, seed: 'wbl' });
    });
    c.part('side', function () {
      var d = sp * 140;
      drawSpinArc(S, CX, CY, R_HERO + 55, 25 - d, 155 - d, 'a1', 'wsp1', true);
      drawSpinArc(S, CX, CY, R_HERO + 55, 205 - d, 335 - d, 'a1', 'wsp2', true);
    });
    c.part('back:arr', function () {
      var shift = ((bk * 140) % 140);
      [-1, 1].forEach(function (side, si) {
        var y = CY + side * (R_HERO + 55);
        L.arrow(S, CX + 135 - shift * 0.35, y, CX - 135 - shift * 0.35, y, { color: 'a2', w: 12, seed: 'wbk' + si, lint: false });
      });
    });
    c.part('back:num', function () {
      L.label(S, fmt(0, 0) + ' SIDESPIN', CX, 955, { size: 58, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "ball": shiny vs rough + 20 deg seam */
  function ball(S, c) {
    var L = F.look, ang = c.v('ang', 0);
    c.part('ball', function () { drawBallHalves(S, CX, CY, R_HERO, ang, { roughSide: 1, seed: 'bh' }); });
    c.part('lab', function () {
      L.label(S, 'ROUGH', CX, 175, { size: 60 });
      L.label(S, 'SHINY', CX, 905, { size: 60 });
    });
    c.part('seam', function () { drawSeam(S, CX, CY, R_HERO, ang, 'bsm', 0); });
    c.part('deg', function () {
      L.line(S, CX + R_HERO + 16, CY, CX + R_HERO + 185, CY, { color: 'soft', w: 'guide', dash: [14, 10], seed: 'bd0', lint: false });
      var p0 = ptOn(CX, CY, R_HERO + 16, SEAM_DEG), p1 = ptOn(CX, CY, R_HERO + 185, SEAM_DEG);
      L.line(S, p0[0], p0[1], p1[0], p1[1], { color: 'a1', w: 8, seed: 'bd1', lint: false });
      L.arc(S, CX, CY, R_HERO + 125, 0, SEAM_DEG, { color: 'a1', w: 10, seed: 'bda', lint: false });
      L.num(S, fmt(SEAM_DEG, 0) + '°', CX + R_HERO + 245, CY - 78, { size: 84, color: 'a2', anchor: 'start' });
    });
  }

  /* ---------------------------------------------------------------- scene "layer": boundary layer, laminar, turbulent */
  function layer(S, c) {
    var L = F.look, fL = c.v('fL', 0), fT = c.v('fT', 0);
    c.part('ball', function () { drawBall(S, CX, CY, R_HERO, SEAM_DEG, { roughSide: 1, seed: 'lyb' }); });
    c.part('air:in', function () {
      [-150, -50, 50, 150].forEach(function (dy, i) {
        L.arrow(S, 1650, CY + dy, 1295, CY + dy, { color: 'a2', w: 9, seed: 'ain' + i, lint: false });
      });
    }, { wipe: 'left', dur: 0.9 });
    c.part('air:bl', function () {
      L.arc(S, CX, CY, R_HERO + 15, -72, 72, { color: 'a1', w: 14, seed: 'abl', lint: false });
    });
    c.part('lam:flow', function () {
      drawStreamSet(S, CX, CY, R_HERO, -1, THETA_L, false, 3, fL, 'a2', { seed: 'llf' });
    });
    c.part('lam:sep', function () {
      var p = ptOn(CX, CY, R_HERO, -THETA_L), q = ptOn(CX, CY, R_HERO + 48, -THETA_L);
      L.line(S, p[0], p[1], q[0], q[1], { color: 'a2', w: 7, seed: 'llsp', lint: false });
      L.disc(S, p[0], p[1], 16, { color: 'a2', seed: 'llsd', lint: false });
      L.num(S, fmt(THETA_L, 0) + '°', CX + 40, 955, { size: 82, color: 'a2' });
    });
    c.part('turb:flow', function () {
      drawStreamSet(S, CX, CY, R_HERO, 1, THETA_T, 'thin', 3, fT, 'a1', { seed: 'ltf' });
    });
    c.part('turb:sep', function () {
      var p = ptOn(CX, CY, R_HERO, THETA_T), q = ptOn(CX, CY, R_HERO + 48, THETA_T);
      L.line(S, p[0], p[1], q[0], q[1], { color: 'a1', w: 7, seed: 'ltsp', lint: false });
      L.disc(S, p[0], p[1], 16, { color: 'a1', seed: 'ltsd', lint: false });
      L.num(S, fmt(THETA_T, 0) + '°', 780, 145, { size: 82, color: 'a2' });
    });
    c.part('term:bl', function () { L.term(S, 'boundary layer', CX, 115, { size: 58 }); });
    c.part('term:lam', function () { L.term(S, 'laminar flow', CX, 965, { size: 58 }); });
    c.part('term:turb', function () { L.term(S, 'turbulent flow', CX, 115, { size: 58 }); });
  }

  /* ---------------------------------------------------------------- scene "angles": plain geometric diagram */
  function angles(S, c) {
    var L = F.look, aL = c.v('aL', 0), aT = c.v('aT', 0);
    c.part('diff', function () {
      L.angle(S, CX, CY, THETA_L, THETA_T, { r: R_HERO, color: 'a1', seed: 'adw' });
      var r0 = ptOn(CX, CY, 0, 0), r1 = ptOn(CX, CY, R_HERO + 64, THETA_L);
      L.line(S, r0[0], r0[1], r1[0], r1[1], { color: 'a2', w: 'guide', dash: [12, 10], seed: 'adg', lint: false });
      L.num(S, '+' + fmt(DTHETA, 0) + '°', 475, 360, { size: 150, color: 'a1' });
      L.label(S, 'EXTRA CLING', 475, 475, { size: 46 });
    });
    c.part('ball', function () {
      L.path(S, circlePts(CX, CY, R_HERO, 72), { color: 'ink', w: 6, closed: true, seed: 'agc', lint: false });
      var s0 = ptOn(CX, CY, R_HERO + 16, 180 + SEAM_DEG), s1 = ptOn(CX, CY, R_HERO + 16, SEAM_DEG);
      L.line(S, s0[0], s0[1], s1[0], s1[1], { color: 'soft', w: 'thin', dash: [14, 10], seed: 'ags', lint: false });
      L.line(S, CX, CY, CX + R_HERO + 80, CY, { color: 'ink', w: 'guide', dash: [10, 10], seed: 'agn', lint: false });
      L.label(S, fmt(0, 0) + '°', CX + R_HERO + 125, CY, { size: 52, caps: false });
    });
    c.part('lam', function () {
      if (aL > 1) {
        L.arc(S, CX, CY, R_HERO + 38, -aL, 0, { color: 'a2', w: 9, seed: 'aga' });
        var p = ptOn(CX, CY, R_HERO + 56, -aL), q = ptOn(CX, CY, R_HERO, -aL);
        L.line(S, CX, CY, p[0], p[1], { color: 'a2', w: 6, seed: 'agl', lint: false });
        L.disc(S, q[0], q[1], 15, { color: 'a2', seed: 'agd', lint: false });
      }
      if (aL > 45) L.num(S, fmt(THETA_L, 0) + '°', 1150, 880, { size: 96, color: 'a2' });
    });
    c.part('turb', function () {
      if (aT > 1) {
        L.arc(S, CX, CY, R_HERO + 58, 0, aT, { color: 'a1', w: 9, seed: 'agta' });
        var p = ptOn(CX, CY, R_HERO + 76, aT), q = ptOn(CX, CY, R_HERO, aT);
        L.line(S, CX, CY, p[0], p[1], { color: 'a1', w: 6, seed: 'agtl', lint: false });
        L.disc(S, q[0], q[1], 15, { color: 'a1', seed: 'agtd', lint: false });
      }
      if (aT > 70) L.num(S, fmt(THETA_T, 0) + '°', 780, 155, { size: 96, color: 'a2' });
    });
    c.part('term', function () { L.term(S, 'separation point', CX, 975, { size: 58 }); });
  }

  /* ---------------------------------------------------------------- scene "push": wake & third law */
  function push(S, c) {
    var L = F.look, wk = c.v('wake', 0), ps = c.v('push', 0), dy = -26 * ps;
    c.part('flow', function () {
      drawStreamSet(S, CX, CY + dy, R_HERO, -1, THETA_L, false, 2, 1, 'a2', { seed: 'pfl' });
      drawStreamSet(S, CX, CY + dy, R_HERO, 1, THETA_T, 'thin', 2, 1, 'a1', { seed: 'pft' });
    });
    c.part('ball', function () { drawBall(S, CX, CY + dy, R_HERO, SEAM_DEG, { roughSide: 1, seed: 'pbl2' }); });
    c.part('wake', function () {
      var full = [];
      for (var i = 0; i <= 24; i++) {
        var u = i / 24;
        full.push([lerp(700, 375, u), lerp(465, 685, E(u))]);
      }
      var sub = slicePath(full, wk);
      if (sub.length >= 2) {
        L.path(S, sub, { color: 'a1', w: 14, seed: 'pwk', lint: false });
        if (wk > 0.1) drawHead(S, sub, 'a1', 30, 'pwkh');
      }
    });
    c.part('force:arr', function () {
      var y0 = CY + dy - R_HERO - 12, y1 = y0 - 175 * ps;
      if (ps > 0.05) {
        L.line(S, CX, y0, CX, y1, { color: 'a1', w: 18, seed: 'pfa', lint: false });
        drawHead(S, [[CX, y0], [CX, y1]], 'a1', 34, 'pfah');
      }
    });
    c.part('force:num', function () {
      L.num(S, fmt(F_SIDE, 1) + ' N', CX + 135, 165, { size: 96, color: 'a2', anchor: 'start' });
    });
  }

  /* ---------------------------------------------------------------- scene "rule": clean anchor */
  function rule(S, c) {
    var L = F.look;
    c.part('ball', function () { drawBall(S, CX, CY, R_HERO, SEAM_DEG, { roughSide: 1, seed: 'rbl' }); });
    c.part('dir', function () {
      L.arc(S, CX, CY, R_HERO + 32, SEAM_DEG, THETA_T, { color: 'a1', w: 14, seed: 'rarc', lint: false });
      L.arrow(S, CX, CY - R_HERO - 48, CX, 95, { color: 'a1', w: 18, seed: 'rarr', lint: false });
    }, { wipe: 'up', dur: 0.9 });
  }

  /* ---------------------------------------------------------------- scene "formula": plain formula walk with twins */
  var FS = 128, FY = 540, PICY = 225;
  var FTERMS = ['y', '=', '\\tfrac{1}{2}', '(F / m)', 't', '^{2}'];
  var FKEYS = ['y', 'eq', 'half', 'fm', 't2', 'exp'];
  function formula(S, c) {
    var L = F.look;
    var row = L.eqRow(S, FTERMS, CX, FY, { size: FS, gap: 22 });
    var boxes = {};
    FKEYS.forEach(function (k, i) { boxes[k] = row[i].box; });
    var bot = Math.max.apply(null, row.map(function (t) { return t.box.b; }));
    var fmBox = boxes.fm, t2Box = L.union(boxes.t2, boxes.exp), yBox = boxes.y;

    /* marks first (pink plate under violet math) */
    c.part('eq:m:y', function () { L.mark(S, yBox, { pad: 14, seed: 'fmy' }); });
    c.part('eq:m:fm', function () { L.mark(S, fmBox, { pad: 14, seed: 'fmf' }); });
    c.part('eq:m:t2', function () { L.mark(S, t2Box, { pad: 14, seed: 'fmt' }); });

    /* twin miniatures above */
    c.part('eq:p:fm', function () {
      var x = fmBox.cx;
      drawBall(S, x, PICY + 40, 44, SEAM_DEG, { roughSide: 1, seed: 'pfmb' });
      L.arrow(S, x, PICY - 18, x, PICY - 102, { color: 'a1', w: 12, seed: 'pfma', lint: false });
    });
    c.part('eq:p:t2', function () {
      var x = t2Box.cx, pts = [];
      for (var i = 0; i <= 20; i++) {
        var u = i / 20;
        pts.push([lerp(x - 120, x + 120, u), PICY + 56 - 112 * u * u]);
      }
      L.path(S, pts, { color: 'a1', w: 9, seed: 'pt2c', lint: false });
      L.disc(S, pts[10][0], pts[10][1], 11, { color: 'a2', seed: 'pt2m', lint: false });
      L.disc(S, pts[20][0], pts[20][1], 14, { color: 'a1', seed: 'pt2e', lint: false });
    });
    c.part('eq:p:y', function () {
      var x = yBox.cx;
      drawStumps(S, x + 78, PICY + 35, 0.36, 'pyst');
      var pts = [];
      for (var i = 0; i <= 18; i++) {
        var u = i / 18;
        pts.push([lerp(x - 105, x + 65, u), PICY + 35 - 78 * u * u]);
      }
      L.path(S, pts, { color: 'a1', w: 8, seed: 'pyc', lint: false });
      L.disc(S, pts[18][0], pts[18][1], 12, { color: 'a1', seed: 'pyb', lint: false });
    });

    /* equation symbols */
    FKEYS.forEach(function (k, i) { c.part('eq:t:' + k, function () { row[i].draw(); }); });

    /* concrete values below */
    c.part('eq:n:fm', function () {
      L.label(S, fmt(F_SIDE, 1) + ' N / ' + fmt(BALL_MASS, 2) + ' kg', fmBox.cx, bot + 125, { size: 50, caps: false });
    });
    c.part('eq:n:t2', function () {
      L.label(S, fmt(T_FLIGHT, 1) + ' s SQUARED', t2Box.cx, bot + 125, { size: 50, caps: false });
    });
    c.part('eq:n:y', function () {
      L.label(S, fmt(SWING_CM, 0) + ' cm SWING', yBox.cx + 40, bot + 125, { size: 54, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "test": 0 deg straight & -20 deg flip */
  function test(S, c) {
    var L = F.look, fl = c.v('flip', 0), ps = c.v('push', 0);
    var deg = lerp(0, -SEAM_DEG, fl), dy = 26 * ps;
    c.part('flow', function () {
      drawStreamSet(S, CX, CY + dy, R_HERO, 1, THETA_L, false, 2, 1, 'a2', { seed: 'tfl' });
      var botSep = lerp(THETA_L, THETA_T, fl);
      if (fl < 0.35) {
        drawStreamSet(S, CX, CY + dy, R_HERO, -1, botSep, false, 2, 1, 'a2', { seed: 'tfb0' });
      } else {
        var mix = clamp((fl - 0.35) / 0.45, 0, 1);
        if (mix < 0.999) c.dim(1 - mix, function () {
          drawStreamSet(S, CX, CY + dy, R_HERO, -1, botSep, false, 2, 1, 'a2', { seed: 'tfb0' });
        });
        c.dim(mix, function () {
          drawStreamSet(S, CX, CY + dy, R_HERO, -1, botSep, 'thin', 2, 1, 'a1', { seed: 'tfb1' });
        });
      }
    });
    c.part('ball', function () {
      drawBall(S, CX, CY + dy, R_HERO, deg, { roughSide: -1, seed: 'tbl' });
    });
    c.part('res:zero', function () {
      L.num(S, fmt(0, 0) + ' cm', CX, 125, { size: 100, color: 'a2' });
    });
    c.part('res:down', function () {
      var y0 = CY + dy + R_HERO + 12, y1 = y0 + 175 * ps;
      if (ps > 0.05) {
        L.line(S, CX, y0, CX, y1, { color: 'a1', w: 18, seed: 'tda', lint: false });
        drawHead(S, [[CX, y0], [CX, y1]], 'a1', 34, 'tdah');
      }
      L.num(S, fmt(SWING_CM, 0) + ' cm', CX + 135, 935, { size: 92, color: 'a2', anchor: 'start' });
    });
  }

  /* ---------------------------------------------------------------- scene "curve": plain speed-vs-force plot */
  var PLOT_BOX = Geo.box(340, 210, 1100, 640);
  var PLOT_AX = {
    x: { dom: [80, 160], ticks: [80, 120, 144, 160], label: 'SPEED (km/h)' },
    y: { dom: [-0.5, 0.5], ticks: [-0.4, 0, 0.4], label: 'FORCE (N)' }
  };
  function curve(S, c) {
    var L = F.look, sp = c.v('sp', 0);
    var ax = L.axes(S, PLOT_BOX, Object.assign({ measure: true }, PLOT_AX));
    var pts = Geo.fn(swingForce, 80, 160, 80).map(function (p) { return [ax.sx(p[0]), ax.sy(p[1])]; });
    c.part('axes', function () {
      L.axes(S, PLOT_BOX, PLOT_AX);
      L.line(S, ax.sx(80), ax.sy(0), ax.sx(160), ax.sy(0), { color: 'soft', w: 'guide', dash: [12, 10], seed: 'cz0', lint: false });
    });
    c.part('plot', function () {
      L.path(S, pts, { color: 'a1', w: 9, seed: 'ccrv' });
    }, { wipe: 'right', dur: 1.4 });
    c.part('dot', function () {
      var v = lerp(V_KMH, V_REV_KMH, sp), f = swingForce(v), px = ax.sx(v), py = ax.sy(f);
      L.line(S, ax.sx(80), py, px, py, { color: 'soft', w: 'guide', dash: [10, 10], seed: 'cgy', lint: false });
      L.line(S, px, ax.sy(-0.5), px, py, { color: 'soft', w: 'guide', dash: [10, 10], seed: 'cgx', lint: false });
      L.disc(S, px, py, 20, { color: 'a1', seed: 'cdot', lint: false });
    });
    c.part('mark:conv', function () {
      L.label(S, fmt(V_KMH, 0) + ' km/h  ·  +' + fmt(F_SIDE, 1) + ' N', ax.sx(V_KMH), 140, { size: 54, caps: false });
    });
    c.part('mark:rev', function () {
      L.label(S, fmt(V_REV_KMH, 0) + ' km/h  ·  ' + fmt(F_REV, 2) + ' N', ax.sx(V_REV_KMH), 140, { size: 54, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "reverse": 144 km/h reverse swing */
  function reverse(S, c) {
    var L = F.look, fB = c.v('fB', 0), fT = c.v('fT', 0), rv = c.v('rev', 0);
    var dy = 26 * rv;
    c.part('ball', function () { drawBall(S, CX, CY + dy, R_HERO, SEAM_DEG, { roughSide: 1, seed: 'rvbl' }); });
    c.part('bot:flow', function () {
      drawStreamSet(S, CX, CY + dy, R_HERO, -1, THETA_REV_BOT, 'thin', 2, fB, 'a1',
        { seed: 'rvbf', tripDeg: 35, hugPad: 10, laneGap: 40 });
    });
    c.part('top:flow', function () {
      drawStreamSet(S, CX, CY + dy, R_HERO, 1, THETA_REV_TOP, 'thick', 2, fT, 'a1',
        { seed: 'rvtf', tripDeg: 20, hugPad: 22, laneGap: 48, w: 11 });
    });
    c.part('bot:ang', function () {
      var p = ptOn(CX, CY + dy, R_HERO, -THETA_REV_BOT), q = ptOn(CX, CY + dy, R_HERO + 48, -THETA_REV_BOT);
      L.line(S, p[0], p[1], q[0], q[1], { color: 'a1', w: 7, seed: 'rvba', lint: false });
      L.disc(S, p[0], p[1], 16, { color: 'a1', seed: 'rvbd', lint: false });
      L.num(S, fmt(THETA_REV_BOT, 0) + '°', 760, 955, { size: 78, color: 'a2' });
    });
    c.part('top:ang', function () {
      var p = ptOn(CX, CY + dy, R_HERO, THETA_REV_TOP), q = ptOn(CX, CY + dy, R_HERO + 48, THETA_REV_TOP);
      L.line(S, p[0], p[1], q[0], q[1], { color: 'a1', w: 7, seed: 'rvta', lint: false });
      L.disc(S, p[0], p[1], 16, { color: 'a1', seed: 'rvtd', lint: false });
      L.num(S, fmt(THETA_REV_TOP, 0) + '°', 895, 130, { size: 78, color: 'a2' });
    });
    c.part('frev', function () {
      var wk = [];
      for (var i = 0; i <= 20; i++) {
        var u = i / 20;
        wk.push([lerp(710, 395, u), lerp(645, 505, E(u))]);
      }
      var sub = slicePath(wk, rv);
      if (sub.length >= 2) {
        L.path(S, sub, { color: 'a1', w: 13, seed: 'rvwk', lint: false });
        if (rv > 0.1) drawHead(S, sub, 'a1', 28, 'rvwkh');
      }
      var y0 = CY + dy + R_HERO + 12, y1 = y0 + 175 * rv;
      if (rv > 0.05) {
        L.line(S, CX, y0, CX, y1, { color: 'a1', w: 18, seed: 'rvfa', lint: false });
        drawHead(S, [[CX, y0], [CX, y1]], 'a1', 34, 'rvfah');
      }
      L.num(S, fmt(-SWING_REV_CM, 0) + ' cm', CX + 135, 935, { size: 90, color: 'a2', anchor: 'start' });
    });
    c.part('term', function () { L.term(S, 'reverse swing', CX, 115, { size: 58 }); });
  }

  function card(lines, size) { return function (S) { F.look.card(S, lines, { size: size }); }; }

  /* ---------------------------------------------------------------- shots & beats */
  F.film({
    id: 'swing', name: 'How a cricket ball swings', voice: 'af_heart',
    shots: [
      { id: 'title', card: true, draw: card(['Why a ball', 'swings'], 270),
        say: 'A cricket ball bends sideways in mid-air. How?' },

      /* ---- pitch: concrete case ---- */
      { id: 'pitch', scene: 'pitch', draw: pitch, beats: [
        { say: 'A bowler aims straight at middle stump.', show: ['stumps', 'aim'], focus: 'aim', cam: 'wide' },
        { say: 'At ' + w0(V_KMH) + ' kilometres an hour, it bends mid-air.', show: 'ball', set: { fly: 1, over: 2.2, as: 'linear' }, focus: 'ball' },
        { say: 'It misses by ' + w0(SWING_CM) + ' centimetres before bouncing.', show: 'gap', focus: ['ball', 'gap'], cam: { on: ['stumps', 'gap'], fit: 0.72 } }
      ] },
      { id: 'question', scene: 'pitch', draw: pitch,
        say: 'Nothing hits it, so what pushes it sideways?', focus: ['aim', 'ball'], cam: 'wide', pause: 0.6 },

      /* ---- wrong: sideways spin vs backspin ---- */
      { id: 'guess', scene: 'wrong', draw: wrong, beats: [
        { say: 'First guess: sideways spin, like a curving football.', show: ['ball', 'side'], set: { spin: 1, over: 1.8, as: 'linear' }, focus: 'side', cam: 'wide' },
        { say: 'Spinning air sideways would drag the ball across.', focus: ['ball', 'side'] }
      ] },
      { id: 'reality', scene: 'wrong', draw: wrong, beats: [
        { say: 'Watch a swing bowler: the seam rolls backward.', hide: 'side', show: 'back:arr', set: { back: 1, over: 1.8, as: 'linear' }, focus: ['ball', 'back:arr'], cam: { on: 'ball', z: 1.32 } },
        { say: 'There is ' + w0(0) + ' sidespin, yet bowlers polish one side.', show: 'back:num', focus: ['ball', 'back'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- ball: shiny vs rough + 20 deg seam ---- */
      { id: 'sides', scene: 'ball', draw: ball, beats: [
        { say: 'Look down on the ball from above.', show: 'ball', focus: 'ball', cam: 'wide' },
        { say: 'One half is polished shiny, the other left rough.', show: 'lab', focus: ['ball', 'lab'] }
      ] },
      { id: 'angle', scene: 'ball', draw: ball, beats: [
        { say: 'Between them runs a raised stitched seam.', hide: 'lab', show: 'seam', focus: ['ball', 'seam'], cam: { on: 'seam', z: 1.35 } },
        { say: 'They angle it ' + w0(SEAM_DEG) + ' degrees into oncoming air.', set: { ang: SEAM_DEG, over: 1.4, as: 'spring' }, show: 'deg', focus: ['seam', 'deg'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- layer: boundary layer, laminar flow, turbulent flow ---- */
      { id: 'stop', scene: 'layer', draw: layer, min: 7,
        say: 'Guess first: which side lets air cling further?', show: ['ball', 'air:in'], focus: ['ball', 'air:in'], cam: 'wide', pause: 1.5 },
      { id: 'boundary', scene: 'layer', draw: layer, beats: [
        { say: 'First, a thin skin of air hugs the ball.', show: 'air:bl', focus: ['ball', 'air:bl'], cam: { on: 'air:bl', z: 1.4 } },
        { say: 'The books call that skin the boundary layer.', show: 'term:bl', focus: ['air:bl', 'term:bl'], cam: 'wide', pause: 0.5 }
      ] },
      { id: 'laminar', scene: 'layer', draw: layer, beats: [
        { say: 'Underneath, air glides smoothly over the shiny half.', hide: ['air', 'term:bl'], show: 'lam:flow', set: { fL: 1, over: 2.0, as: 'linear' }, focus: 'lam:flow', cam: 'wide' },
        { say: 'That smooth flow is called laminar flow.', show: 'term:lam', focus: ['lam:flow', 'term:lam'] },
        { say: 'It tires fast and peels off early.', hide: 'term:lam', show: 'lam:sep', focus: ['ball', 'lam:sep'], cam: { on: ['ball', 'lam'], fit: 0.78 }, pause: 0.5 }
      ] },
      { id: 'turbulent', scene: 'layer', draw: layer, beats: [
        { say: 'Up top, air trips on the seam and churns.', show: 'turb:flow', set: { fT: 1, over: 2.2, as: 'linear' }, focus: 'turb:flow', cam: 'wide' },
        { say: 'The books call this churning, mixed air turbulent flow.', show: 'term:turb', focus: ['turb:flow', 'term:turb'] },
        { say: 'Churning pulls fresh energy down, so air clings longer.', hide: ['term:turb', 'lam'], show: 'turb:sep', focus: ['ball', 'turb:sep'], cam: { on: ['ball', 'turb'], fit: 0.78 }, pause: 0.6 }
      ] },

      /* ---- angles: geometric measurement (85 deg vs 120 deg -> 35 deg) ---- */
      { id: 'sep1', scene: 'angles', draw: angles, beats: [
        { say: 'Measure from the nose where each stream quits.', show: 'ball', focus: 'ball', cam: 'wide' },
        { say: 'Smooth laminar flow lets go at ' + w0(THETA_L) + ' degrees.', show: 'lam', set: { aL: THETA_L, over: 1.3 }, focus: ['ball', 'lam'], cam: { on: ['ball', 'lam'], fit: 0.72 } },
        { say: 'The books call where air quits the separation point.', show: 'term', focus: ['lam', 'term'], cam: 'wide' }
      ] },
      { id: 'sep2', scene: 'angles', draw: angles, beats: [
        { say: 'Its separation point sits way back at ' + w0(THETA_T) + ' degrees.', hide: ['term', 'lam'], show: 'turb', set: { aT: THETA_T, over: 1.4 }, focus: ['ball', 'turb'], cam: { on: ['ball', 'turb'], fit: 0.72 } },
        { say: 'The seam adds ' + w0(DTHETA) + ' degrees of extra cling.', show: ['lam', 'diff'], focus: ['turb', 'diff'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- push: wake steering & Newton's third law ---- */
      { id: 'wake', scene: 'push', draw: push, beats: [
        { say: 'Smooth laminar flow quits early; churning turbulent flow clings.', show: ['ball', 'flow'], focus: 'flow', cam: 'wide' },
        { say: 'Clinging round the back steers the wake downward.', show: 'wake', set: { wake: 1, over: 1.4 }, focus: 'wake', cam: { on: ['ball', 'wake'], fit: 0.75 } }
      ] },
      { id: 'force', scene: 'push', draw: push, beats: [
        { say: 'To steer air downward, the ball pushes air down.', focus: ['ball', 'wake'], cam: 'wide' },
        { say: 'By the third law, air pushes the ball up.', show: 'force:arr', set: { push: 1, over: 1.4, as: 'spring' }, focus: ['ball', 'force:arr'] },
        { say: 'That steady push is about ' + words(fmt(F_SIDE, 1)) + ' newtons.', show: 'force:num', focus: ['ball', 'force'], pause: 0.6 }
      ] },

      /* ---- rule: one clean sentence ---- */
      { id: 'rule', scene: 'rule', draw: rule,
        say: 'A ball always swings where air clings longer.', show: ['ball', 'dir'], focus: ['ball', 'dir'], cam: 'wide', pause: 0.7 },

      /* ---- formula: y = 1/2 (F/m) t^2 ---- */
      { id: 'eq1', scene: 'formula', draw: formula, beats: [
        { say: 'Now put numbers on that sideways swing.', show: 'eq:t', focus: 'eq:t', cam: 'wide' },
        { say: 'Divide ' + words(fmt(F_SIDE, 1)) + ' newtons by ' + words(fmt(BALL_MASS, 2)) + ' kilograms.', show: ['eq:m:fm', 'eq:p:fm', 'eq:n:fm'], focus: ['eq:t:fm', 'eq:m:fm', 'eq:p:fm', 'eq:n:fm'] },
        { say: 'Multiply by half of ' + words(fmt(T_FLIGHT, 1)) + ' seconds, squared.', hide: ['eq:m:fm', 'eq:p:fm', 'eq:n:fm'], show: ['eq:m:t2', 'eq:p:t2', 'eq:n:t2'], focus: ['eq:t:t2', 'eq:t:exp', 'eq:m:t2', 'eq:p:t2', 'eq:n:t2'] }
      ] },
      { id: 'eq2', scene: 'formula', draw: formula, beats: [
        { say: 'Squaring time puts most bend late, near the batter.', focus: ['eq:t:t2', 'eq:t:exp', 'eq:p:t2', 'eq:n:t2'] },
        { say: 'Together that gives ' + w0(SWING_CM) + ' centimetres of swing.', hide: ['eq:m:t2', 'eq:p:t2', 'eq:n:t2'], show: ['eq:m:y', 'eq:p:y', 'eq:n:y'], focus: ['eq:t', 'eq:m:y', 'eq:p:y', 'eq:n:y'], pause: 0.7 }
      ] },

      /* ---- test: second case (0 deg straight & -20 deg flipped) ---- */
      { id: 'straight', scene: 'test', draw: test, beats: [
        { say: 'Test it: point the seam straight ahead.', show: ['ball', 'flow'], focus: 'ball', cam: 'wide' },
        { say: 'Both sides quit early, giving ' + w0(0) + ' swing.', show: 'res:zero', focus: ['flow', 'res:zero'] }
      ] },
      { id: 'flip', scene: 'test', draw: test, beats: [
        { say: 'Flip the seam ' + w0(SEAM_DEG) + ' degrees, shiny side up.', hide: 'res:zero', set: { flip: 1, over: 1.6, as: 'spring' }, focus: 'ball', cam: { on: 'ball', z: 1.35 } },
        { say: 'Turbulent cling moves below, swinging the opposite way.', show: 'res:down', set: { push: 1, over: 1.1, as: 'spring' }, focus: ['flow', 'res:down'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- curve: speed vs force plot (where it breaks) ---- */
      { id: 'curve', scene: 'curve', draw: curve, beats: [
        { say: 'Now see where this breaks at extreme speed.', show: ['axes', 'plot'], focus: 'plot', cam: 'wide' },
        { say: 'At ' + w0(V_KMH) + ', conventional swing peaks at ' + words(fmt(F_SIDE, 1)) + ' newtons.', show: ['dot', 'mark:conv'], focus: ['dot', 'mark:conv'] },
        { say: 'At ' + w0(V_REV_KMH) + ', the force flips negative.', hide: 'mark:conv', set: { sp: 1, over: 2.2, as: 'linear' }, show: 'mark:rev', focus: ['dot', 'mark:rev'], pause: 0.6 }
      ] },

      /* ---- reverse: reverse swing at 144 km/h ---- */
      { id: 'revflow', scene: 'reverse', draw: reverse, beats: [
        { say: 'At ' + w0(V_REV_KMH) + ', the shiny side trips into thin turbulence.', show: ['ball', 'bot:flow'], set: { fB: 1, over: 1.8, as: 'linear' }, focus: 'bot:flow', cam: 'wide' },
        { say: 'Meanwhile, the seam makes top air thick and tired.', show: 'top:flow', set: { fT: 1, over: 1.8, as: 'linear' }, focus: 'top:flow', cam: { on: ['ball', 'top:flow'], fit: 0.78 } }
      ] },
      { id: 'revswing', scene: 'reverse', draw: reverse, beats: [
        { say: 'Shiny air clings to ' + w0(THETA_REV_BOT) + ' degrees, swinging ' + w0(-SWING_REV_CM) + ' centimetres back.', show: ['bot:ang', 'top:ang', 'frev'], set: { rev: 1, over: 1.4, as: 'spring' }, focus: ['bot:ang', 'frev'], cam: 'wide' },
        { say: 'Bowlers call that flip reverse swing.', hide: ['bot:ang', 'top:ang'], show: 'term', focus: ['frev', 'term'], pause: 0.7 }
      ] },

      /* ---- end card ---- */
      { id: 'end', card: true, draw: card(['Cricket', 'ball swing'], 260),
        say: 'Conventional or reverse, swing follows the air that clings.' }
    ]
  });
})();
