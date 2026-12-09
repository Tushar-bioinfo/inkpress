/*
question:  Why can a three-ring gimbal suddenly lose a way to turn?
hook:      Each inner ring is bolted inside its outer neighbor, so the middle ring carries the inner axle.
wrong:     The metal rings bumped into each other and physically jammed (shown failing via bearing clearance lens).
toy:       Three nested rings (outer yaw psi, middle pitch theta, inner roll phi) with theta: 0 -> 60 -> 90 deg, and +40 / -40 cancellation.
picture:   Three concentric rings (pink yaw, violet pitch, ink roll) holding a winged craft, with the inner pink roll shaft colliding onto the outer pink yaw shaft.
chain:     middle ring tilts (90 deg) -> carries inner axle -> aligns inner roll pin onto outer yaw pin -> two turns merge into one -> one axis disappears.
moments:
  - meet: rings spin into nested pose, then nose pitches to 90 deg and sideways nudge is blocked
  - jam: magnifier lens reveals generous bearing air gap while all three rings spin smoothly past each other
  - carry: tracking magnifier on middle-to-inner pin watches inner axle close from 90 deg to 30 deg to 0 deg onto the vertical yaw pin
  - twin: outer +40 deg and inner -40 deg cancel while the craft freezes dead still, then camera orbits edge-on to flatten both rings into one plane
  - formula: product R_y(psi) R_z(90) R_x(phi) collapses into R_y(psi + phi) R_z(90) with mini gimbal icons above each term
  - freedom: 3D axle parallelepiped squashes from 1.00 cube to 0.50 prism to 0.00 flat sheet alongside cos(theta)
  - whip: calm 16 deg nose sweep near 90 deg forces outer and inner rings to whip 160 deg
  - home: south pole -90 deg locks identically; removing the rings restores the missing X-axis turn; level rings restore all three axes
terms:
  - Euler angles (three nested ring turns: yaw, pitch, roll)
  - degrees of freedom (independent ways to turn)
  - gimbal lock (two axles aligned on one line, losing one turn)
  - singularity (the pole where axle volume hits zero and small craft moves force huge ring swings)
breaks:    Near 90 deg (missing straight up by ~1.4 deg), sweeping the nose just 16 deg forces 160 deg ring counter-whips; and at -90 deg south pole it locks too.
remember:  A gimbal locks because one ring tilts another until two axles share one line.

anatomy:
  - C-stand base and vertical yoke (soft neutral)*
  - Top and bottom yaw bearing collars and vertical pins (pink a1)*
  - Outer yaw ring, Y-Z plane with degree ticks (pink a1)*
  - Middle pitch ring, X-Z plane riding on outer Z-pins (violet a2)*
  - Inner roll ring, X-Y plane riding on middle X-pins (dark ink)
  - Inner roll spine shaft, along local X (pink a1)*
  - Faceted winged spacecraft with tall dorsal tail fin (violet a2 body, pink a1 fin)
medium:    Kinematic chain: outer rotation R_y(psi) carries middle ring and its pins; middle rotation R_z(theta) carries inner ring and its roll shaft.
scales:    wide (nested rings in stand) · close (bearing pin and clearance inside L.lens, and edge-on orbit) · micro (exact 3D axle alignment and parallelepiped collapse)
doubts:
  - "Did the rings physically jam or collide?" -> Scene jam (L.lens on bearing air gap while rings spin past)
  - "Why does pitching the middle ring move the roll axis?" -> Scene carry (tracking L.lens on middle-to-inner bearing)
  - "How can two different rings do the exact same move?" -> Scene twin (+40/-40 cancellation with frozen craft + edge-on camera orbit)
  - "Does it only fail at exactly ninety degrees?" -> Scene whip (16 deg nose sweep forcing 160 deg ring whip)
  - "Could another ring order or upside-down pole avoid it?" -> Scene home (-90 deg pole lock + ringless X-axis escape)
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;
  var RAD = Math.PI / 180, DEG = 180 / Math.PI;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function v3add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function v3sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3scale(v, s) { return [v[0] * s, v[1] * s, v[2] * s]; }
  function v3dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function v3cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function v3norm(v) {
    var m = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / m, v[1] / m, v[2] / m];
  }

  // Exact 3D rotation matrices (row-major 3x3)
  function rotY(deg) {
    var a = deg * RAD, c = Math.cos(a), s = Math.sin(a);
    return [c, 0, s,  0, 1, 0,  -s, 0, c];
  }
  function rotZ(deg) {
    var a = deg * RAD, c = Math.cos(a), s = Math.sin(a);
    return [c, -s, 0,  s, c, 0,  0, 0, 1];
  }
  function rotX(deg) {
    var a = deg * RAD, c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0,  0, c, -s,  0, s, c];
  }
  function mul3(A, B) {
    return [
      A[0]*B[0] + A[1]*B[3] + A[2]*B[6], A[0]*B[1] + A[1]*B[4] + A[2]*B[7], A[0]*B[2] + A[1]*B[5] + A[2]*B[8],
      A[3]*B[0] + A[4]*B[3] + A[5]*B[6], A[3]*B[1] + A[4]*B[4] + A[5]*B[7], A[3]*B[2] + A[4]*B[5] + A[5]*B[8],
      A[6]*B[0] + A[7]*B[3] + A[8]*B[6], A[6]*B[1] + A[7]*B[4] + A[8]*B[7], A[6]*B[2] + A[7]*B[5] + A[8]*B[8]
    ];
  }
  function mv3(M, p) {
    return [
      M[0] * p[0] + M[1] * p[1] + M[2] * p[2],
      M[3] * p[0] + M[4] * p[1] + M[5] * p[2],
      M[6] * p[0] + M[7] * p[1] + M[8] * p[2]
    ];
  }

  // Perspective camera projection into 2D figure space (+Y up in world -> -Y in figure)
  function makeCam3D(yawDeg, elevDeg, dist) {
    var a = yawDeg * RAD, b = elevDeg * RAD;
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    var right = [ca, 0, -sa];
    var dir = [sa * cb, sb, ca * cb];
    var up = [-sa * sb, cb, -ca * sb];
    dist = dist || 5.6;
    function proj(p) {
      var xc = v3dot(p, right);
      var yc = v3dot(p, up);
      var zc = v3dot(p, dir);
      var k = dist / (dist - zc);
      return { x: xc * k, y: -yc * k, z: zc, persp: k };
    }
    return { right: right, up: up, dir: dir, dist: dist, proj: proj };
  }

  // Near-lock sweep geometry: nose glides across the pole missing +Y by ~1.42 deg
  var X_HALF = Math.tan(8 * RAD);
  var Z_MISS = X_HALF / Math.tan(80 * RAD);

  function solveNearLock(u) {
    var nx = (1 - 2 * clamp(u, 0, 1)) * X_HALF;
    var n = v3norm([nx, 1, Z_MISS]);
    var theta = Math.asin(clamp(n[1], -1, 1)) * DEG;
    var psi = Math.atan2(-n[2], n[0]) * DEG;
    var sp = Math.sin(psi * RAD), cp = Math.cos(psi * RAD);
    var st = Math.sin(theta * RAD), ct = Math.cos(theta * RAD);
    var u0 = [-cp * st, ct, sp * st];
    var w0 = [sp, 0, cp];
    var dRef = [0, 0, 1];
    var dn = v3dot(dRef, n);
    var dPerp = v3norm([dRef[0] - dn * n[0], dRef[1] - dn * n[1], dRef[2] - dn * n[2]]);
    var phi = Math.atan2(v3dot(dPerp, w0), v3dot(dPerp, u0)) * DEG;
    if (phi < 0) phi += 360;
    return { psi: psi, theta: theta, phi: phi, nose: n };
  }

  var NL0 = solveNearLock(0), NL1 = solveNearLock(1);
  var NOSE_ARC = Math.round(Math.acos(clamp(v3dot(NL0.nose, NL1.nose), -1, 1)) * DEG);
  var RING_WHIP = Math.round(Math.abs(NL1.psi - NL0.psi));

  var GAP0 = 90, GAP60 = 30, GAP90 = 0;
  var COS0 = Math.cos(0), COS60 = Math.cos(60 * RAD), COS90 = 0;
  var SPIN40 = 40;

  // Gimbal geometry constants
  var R0 = 1.16, R1 = 1.00, B1 = 0.072;
  var R2 = 0.77, B2 = 0.065;
  var R3 = 0.56, B3 = 0.056;
  var YOKE_U = v3norm([-0.78, 0, -0.62]);

  function gimbalFrames(psi, theta, phi, freeX) {
    var M1 = rotY(psi);
    var M2 = mul3(M1, rotZ(theta));
    var M3 = mul3(M2, rotX(phi));
    if (freeX) M3 = mul3(rotX(freeX), M3);
    return {
      M1: M1, M2: M2, M3: M3,
      a1: [0, 1, 0],
      a2: mv3(M1, [0, 0, 1]),
      a3: mv3(M2, [1, 0, 0])
    };
  }

  // Exact back/front half-annulus polygon in plane (u, v)
  function ringHalfPoly(cam, u, v, R, b, isFront, steps) {
    steps = steps || 36;
    var du = v3dot(u, cam.dir), dv = v3dot(v, cam.dir);
    var phi0 = (du * du + dv * dv < 1e-8) ? 0 : Math.atan2(dv, du);
    var eps = isFront ? 0 : 0.04;
    var t0 = isFront ? (phi0 - Math.PI / 2) : (phi0 + Math.PI / 2 - eps);
    var t1 = isFront ? (phi0 + Math.PI / 2) : (phi0 + 1.5 * Math.PI + eps);
    var pts = [], mid = [];
    var i, t, dir, p;
    for (i = 0; i <= steps; i++) {
      t = t0 + (t1 - t0) * (i / steps);
      dir = v3add(v3scale(u, Math.cos(t)), v3scale(v, Math.sin(t)));
      p = cam.proj(v3scale(dir, R + b));
      pts.push([p.x, p.y]);
      p = cam.proj(v3scale(dir, R));
      mid.push([p.x, p.y]);
    }
    for (i = steps; i >= 0; i--) {
      t = t0 + (t1 - t0) * (i / steps);
      dir = v3add(v3scale(u, Math.cos(t)), v3scale(v, Math.sin(t)));
      p = cam.proj(v3scale(dir, R - b));
      pts.push([p.x, p.y]);
    }
    return { poly: pts, mid: mid };
  }

  function projList(cam, pts3) {
    return pts3.map(function (p) {
      var q = cam.proj(p);
      return [q.x, q.y];
    });
  }

  // Draw a 3D cylindrical rod / shaft with crisp end caps
  function drawRod3D(S, P, cam, p0, p1, radius, color, seed) {
    var d = v3sub(p1, p0);
    var len = Math.sqrt(v3dot(d, d));
    if (len < 1e-5) return;
    var dir = v3scale(d, 1 / len);
    var side = v3cross(dir, cam.dir);
    var sm = Math.sqrt(v3dot(side, side));
    if (sm < 1e-4) side = v3cross(dir, cam.up);
    side = v3norm(side);
    var off = v3scale(side, radius);
    var poly = projList(cam, [
      v3add(p0, off), v3add(p1, off), v3sub(p1, off), v3sub(p0, off)
    ]);
    F.look.path(S, P(poly), { fill: color, stroke: false, seed: seed });
  }

  function drawCollar3D(S, P, cam, center, r, color, seed) {
    var c = cam.proj(center);
    var rr = r * c.persp;
    F.look.disc(S, P([[c.x, c.y]])[0][0], P([[c.x, c.y]])[0][1], P.len(rr), { color: color, seed: seed });
    F.look.disc(S, P([[c.x, c.y]])[0][0], P([[c.x, c.y]])[0][1], P.len(rr * 0.42), { color: 'paper', seed: seed + '-b' });
  }

  // Draw one ring half (outer, mid, or inner) with real bearings and machined surface marks
  function drawRingHalf(S, P, cam, fr, which, isFront) {
    var L = F.look;
    var u, v, R, b, col, ticks, seed;
    if (which === 'outer') {
      u = mv3(fr.M1, [0, 1, 0]); v = mv3(fr.M1, [0, 0, 1]);
      R = R1; b = B1; col = 'a1'; ticks = true; seed = 'r1-' + (isFront ? 'f' : 'b');
    } else if (which === 'mid') {
      u = mv3(fr.M2, [1, 0, 0]); v = mv3(fr.M2, [0, 0, 1]);
      R = R2; b = B2; col = 'a2'; ticks = false; seed = 'r2-' + (isFront ? 'f' : 'b');
    } else {
      u = mv3(fr.M3, [1, 0, 0]); v = mv3(fr.M3, [0, 1, 0]);
      R = R3; b = B3; col = 'ink'; ticks = false; seed = 'r3-' + (isFront ? 'f' : 'b');
    }

    // Pins connecting parent ring -> this ring (back pins drawn on back half, front pins on front half)
    if (which === 'mid') {
      var pmA = mv3(fr.M1, [0, 0, R1 - B1 * 0.6]), pmB = mv3(fr.M1, [0, 0, R2 + B2 * 0.5]);
      var nmA = mv3(fr.M1, [0, 0, -(R1 - B1 * 0.6)]), nmB = mv3(fr.M1, [0, 0, -(R2 + B2 * 0.5)]);
      var zPos = cam.proj(pmA).z >= 0;
      if (isFront === zPos) {
        drawRod3D(S, P, cam, pmA, pmB, 0.028, 'a2', 'mpin-p');
        drawCollar3D(S, P, cam, mv3(fr.M1, [0, 0, R1]), 0.056, 'a2', 'mcol-p');
      }
      if (isFront !== zPos) {
        drawRod3D(S, P, cam, nmA, nmB, 0.028, 'a2', 'mpin-n');
        drawCollar3D(S, P, cam, mv3(fr.M1, [0, 0, -R1]), 0.056, 'a2', 'mcol-n');
      }
    } else if (which === 'inner') {
      // Pink inner roll axle pins connecting middle ring (R2) to inner ring (R3)
      var piA = mv3(fr.M2, [R2 - B2 * 0.5, 0, 0]), piB = mv3(fr.M2, [R3 + B3 * 0.4, 0, 0]);
      var niA = mv3(fr.M2, [-(R2 - B2 * 0.5), 0, 0]), niB = mv3(fr.M2, [-(R3 + B3 * 0.4), 0, 0]);
      var zPosI = cam.proj(piA).z >= 0;
      if (isFront === zPosI) {
        drawRod3D(S, P, cam, piA, piB, 0.030, 'a1', 'ipin-p');
        drawCollar3D(S, P, cam, mv3(fr.M2, [R2, 0, 0]), 0.054, 'a1', 'icol-p');
      }
      if (isFront !== zPosI) {
        drawRod3D(S, P, cam, niA, niB, 0.030, 'a1', 'ipin-n');
        drawCollar3D(S, P, cam, mv3(fr.M2, [-R2, 0, 0]), 0.054, 'a1', 'icol-n');
      }
    }

    var h = ringHalfPoly(cam, u, v, R, b, isFront, 34);
    var pPoly = P(h.poly);
    L.path(S, pPoly, { fill: col, stroke: false, seed: seed });
    if (P.k > 130) {
      var pMid = P(h.mid);
      if (ticks) {
        L.along(S, pMid, { pitch: P.len(0.15), mark: 'tick', len: P.len(0.05), w: P.len(0.013), color: 'paper' });
      } else {
        L.path(S, pMid, { color: 'paper', w: P.len(0.014) });
      }
    }
    if (P.k > 160 && isFront) {
      L.shine(S, pPoly, { light: 135, size: 0.12 });
    }
  }

  function drawStandHalf(S, P, cam, isFront) {
    var L = F.look;
    if (!isFront) {
      // C-yoke arc behind outer ring
      var arcPts = [], i, ang, dir, p;
      var steps = 28;
      for (i = 0; i <= steps; i++) {
        ang = Math.PI / 2 - Math.PI * (i / steps);
        dir = v3add(v3scale(YOKE_U, Math.cos(ang)), [0, Math.sin(ang), 0]);
        arcPts.push(v3scale(dir, R0 + 0.05));
      }
      for (i = steps; i >= 0; i--) {
        ang = Math.PI / 2 - Math.PI * (i / steps);
        dir = v3add(v3scale(YOKE_U, Math.cos(ang)), [0, Math.sin(ang), 0]);
        arcPts.push(v3scale(dir, R0 - 0.04));
      }
      L.path(S, P(projList(cam, arcPts)), { fill: 'soft', stroke: false, seed: 'yoke-b' });

      // Pedestal stem and elliptical desk foot
      drawRod3D(S, P, cam, [0, -R0, 0], [0, -1.38, 0], 0.055, 'soft', 'stem');
      var basePts = [];
      for (i = 0; i < 28; i++) {
        ang = (i / 28) * Math.PI * 2;
        basePts.push([0.52 * Math.cos(ang), -1.39, 0.34 * Math.sin(ang)]);
      }
      L.path(S, P(projList(cam, basePts)), { fill: 'soft', stroke: false, seed: 'base' });
      if (P.k > 130) {
        var rimPts = [];
        for (i = 0; i < 28; i++) {
          ang = (i / 28) * Math.PI * 2;
          rimPts.push([0.42 * Math.cos(ang), -1.39, 0.25 * Math.sin(ang)]);
        }
        L.path(S, P(projList(cam, rimPts)), { color: 'paper', w: P.len(0.012), closed: true });
      }
      // Bottom yaw pin and collar
      drawRod3D(S, P, cam, [0, -R0, 0], [0, -R1 + B1 * 0.4, 0], 0.032, 'a1', 'ypin-bot');
      drawCollar3D(S, P, cam, [0, -R0 + 0.01, 0], 0.062, 'soft', 'ycol-bot');
    } else {
      // Top yaw pin and bearing collar (prominent at the top of the stand!)
      drawRod3D(S, P, cam, [0, R0, 0], [0, R1 - B1 * 0.4, 0], 0.032, 'a1', 'ypin-top');
      drawCollar3D(S, P, cam, [0, R0 - 0.01, 0], 0.064, 'soft', 'ycol-top');
    }
  }

  // Real faceted 3D spacecraft with swept wings, canopy, and tall pink dorsal tail fin
  function drawCraft3D(S, P, cam, fr, showShaft) {
    var L = F.look;
    var M = fr.M3;
    function w(v) { return mv3(M, v); }

    if (showShaft) {
      drawRod3D(S, P, cam, w([-R3 + B3 * 0.3, 0, 0]), w([-0.26, 0, 0]), 0.025, 'a1', 'cshaft-b');
      drawRod3D(S, P, cam, w([0.28, 0, 0]), w([R3 - B3 * 0.3, 0, 0]), 0.025, 'a1', 'cshaft-f');
    }

    var nose = w([0.39, 0.00, 0.00]);
    var ft = w([0.07, 0.09, 0.00]), frt = w([0.07, -0.01, 0.085]), flt = w([0.07, -0.01, -0.085]), fb = w([0.07, -0.06, 0.00]);
    var at = w([-0.28, 0.08, 0.00]), art = w([-0.28, -0.01, 0.095]), alt = w([-0.28, -0.01, -0.095]), ab = w([-0.28, -0.06, 0.00]);

    var faces = [
      // Left & right delta wings
      { pts: [w([0.04, -0.01, 0.075]), w([-0.25, -0.01, 0.36]), w([-0.30, -0.01, 0.08])], fill: 'a2', seed: 'w-r', stripe: [w([-0.08, -0.01, 0.16]), w([-0.24, -0.01, 0.30])] },
      { pts: [w([0.04, -0.01, -0.075]), w([-0.25, -0.01, -0.36]), w([-0.30, -0.01, -0.08])], fill: 'a2', seed: 'w-l', stripe: [w([-0.08, -0.01, -0.16]), w([-0.24, -0.01, -0.30])] },
      // Fuselage top & bottom facets
      { pts: [nose, ft, frt], fill: 'a2', seed: 'f-nrt' },
      { pts: [nose, flt, ft], fill: 'a2', seed: 'f-nlt' },
      { pts: [nose, frt, fb], fill: 'ink', seed: 'f-nrb' },
      { pts: [nose, fb, flt], fill: 'ink', seed: 'f-nlb' },
      { pts: [ft, at, art, frt], fill: 'a2', seed: 'f-rt' },
      { pts: [ft, flt, alt, at], fill: 'a2', seed: 'f-lt' },
      { pts: [frt, art, ab, fb], fill: 'ink', seed: 'f-rb' },
      { pts: [flt, fb, ab, alt], fill: 'ink', seed: 'f-lb' },
      { pts: [at, art, ab, alt], fill: 'ink', seed: 'f-aft' },
      // Tall pink dorsal tail fin (makes roll unmistakable from any angle!)
      { pts: [w([-0.08, 0.075, 0]), w([-0.28, 0.275, 0]), w([-0.32, 0.075, 0])], fill: 'a1', seed: 'fin', stripe: [w([-0.17, 0.145, 0]), w([-0.27, 0.225, 0])] }
    ];

    faces.forEach(function (f) {
      var cx = 0, cy = 0, cz = 0;
      f.pts.forEach(function (pt) { cx += pt[0]; cy += pt[1]; cz += pt[2]; });
      var inv = 1 / f.pts.length;
      f.zc = cam.proj([cx * inv, cy * inv, cz * inv]).z;
    });
    faces.sort(function (a, b) { return a.zc - b.zc; });

    faces.forEach(function (f) {
      var p2 = P(projList(cam, f.pts));
      L.path(S, p2, { fill: f.fill, stroke: false, seed: f.seed });
      if (P.k > 120 && f.stripe) {
        L.path(S, P(projList(cam, f.stripe)), { color: 'paper', w: P.len(0.018) });
      }
    });

    // Canopy slit on top front spine if upper side faces camera
    var topZ = v3dot(w([0, 1, 0]), cam.dir);
    if (topZ > -0.25 && P.k > 110) {
      var canopy = [w([0.23, 0.048, 0]), w([0.11, 0.095, 0.032]), w([0.02, 0.092, 0]), w([0.11, 0.095, -0.032])];
      L.path(S, P(projList(cam, canopy)), { fill: 'paper', stroke: false, seed: 'canopy' });
    }
  }

  // Register all 9 depth-ordered gimbal subparts under top-level prefix 'gim'
  function registerGimbalParts(c, S, getPose, getState, cam, showShaft) {
    var order = [
      ['gim:stand:back', function (P, st) { drawStandHalf(S, P, cam, false); }],
      ['gim:outer:back', function (P, st) { drawRingHalf(S, P, cam, st, 'outer', false); }],
      ['gim:mid:back',   function (P, st) { drawRingHalf(S, P, cam, st, 'mid', false); }],
      ['gim:inner:back', function (P, st) { drawRingHalf(S, P, cam, st, 'inner', false); }],
      ['gim:craft',      function (P, st) { drawCraft3D(S, P, cam, st, showShaft); }],
      ['gim:inner:front',function (P, st) { drawRingHalf(S, P, cam, st, 'inner', true); }],
      ['gim:mid:front',  function (P, st) { drawRingHalf(S, P, cam, st, 'mid', true); }],
      ['gim:outer:front',function (P, st) { drawRingHalf(S, P, cam, st, 'outer', true); }],
      ['gim:stand:front',function (P, st) { drawStandHalf(S, P, cam, true); }]
    ];
    order.forEach(function (item) {
      c.part(item[0], function () {
        var pose = getPose(), st = getState();
        F.look.figure(S, item[0], pose, function (P) { item[1](P, st); });
      });
    });
  }

  // Draw complete gimbal directly (for inside L.lens or mini icon)
  function drawWholeGimbal(S, pose, cam, fr, opts) {
    opts = opts || {};
    var showStand = opts.stand !== false;
    var showShaft = opts.shaft !== false;
    F.look.figure(S, opts.figName || 'gim-whole', pose, function (P) {
      if (showStand) drawStandHalf(S, P, cam, false);
      drawRingHalf(S, P, cam, fr, 'outer', false);
      drawRingHalf(S, P, cam, fr, 'mid', false);
      drawRingHalf(S, P, cam, fr, 'inner', false);
      drawCraft3D(S, P, cam, fr, showShaft);
      drawRingHalf(S, P, cam, fr, 'inner', true);
      drawRingHalf(S, P, cam, fr, 'mid', true);
      drawRingHalf(S, P, cam, fr, 'outer', true);
      if (showStand) drawStandHalf(S, P, cam, true);
    });
  }

  // 3D axis arrow projected into stage coords via gimbal pose
  function stagePt(pose, cam, p3) {
    var q = cam.proj(p3);
    return [pose.x + pose.k * q.x, pose.y + pose.k * q.y];
  }

  function drawAxle3D(S, pose, cam, dir, rMin, rMax, color, opts) {
    opts = opts || {};
    var L = F.look;
    var p0 = stagePt(pose, cam, v3scale(dir, -rMax));
    var p1 = stagePt(pose, cam, v3scale(dir, rMax));
    if (opts.split) {
      var a0 = stagePt(pose, cam, v3scale(dir, -rMax));
      var a1 = stagePt(pose, cam, v3scale(dir, -rMin));
      var b0 = stagePt(pose, cam, v3scale(dir, rMin));
      var b1 = stagePt(pose, cam, v3scale(dir, rMax));
      L.line(S, a0[0], a0[1], a1[0], a1[1], { color: color, w: opts.w || 6, dash: opts.dash });
      L.arrow(S, b0[0], b0[1], b1[0], b1[1], { color: color, w: opts.w || 6 });
    } else {
      L.arrow(S, p0[0], p0[1], p1[0], p1[1], { color: color, w: opts.w || 6, dash: opts.dash });
    }
  }

  // 3D swept ribbon trail arc showing turned angle in a ring plane
  function drawSpinArc3D(S, pose, cam, r, deg0, deg1, u, v, color, seed) {
    if (Math.abs(deg1 - deg0) < 1) return;
    var pts = [], n = 28, i, a, p;
    for (i = 0; i <= n; i++) {
      a = (deg0 + (deg1 - deg0) * (i / n)) * RAD;
      p = stagePt(pose, cam, v3scale(v3add(v3scale(u, Math.cos(a)), v3scale(v, Math.sin(a))), r));
      pts.push(p);
    }
    F.look.path(S, pts, { color: color, w: 9 });
    // Arrowhead at end
    var last = pts[pts.length - 1], prev = pts[pts.length - 2];
    var dx = last[0] - prev[0], dy = last[1] - prev[1];
    var m = Math.sqrt(dx * dx + dy * dy) || 1;
    var tx = dx / m, ty = dy / m;
    var ah = [
      [last[0] + tx * 8, last[1] + ty * 8],
      [last[0] - tx * 16 - ty * 11, last[1] - ty * 16 + tx * 11],
      [last[0] - tx * 16 + ty * 11, last[1] - ty * 16 - tx * 11]
    ];
    F.look.poly(S, ah, { color: color, seed: seed || 'ah' });
  }

  // 3D angle wedge between vertical yaw axis [0,1,0] and tilted roll axis [cos theta, sin theta, 0]
  function drawAngleGap3D(S, pose, cam, thetaDeg) {
    var L = F.look;
    var gapDeg = Math.max(0, 90 - Math.abs(thetaDeg));
    if (gapDeg > 1.5) {
      var pts = [stagePt(pose, cam, [0, 0, 0])];
      var r = 0.62, n = 20, i, deg;
      for (i = 0; i <= n; i++) {
        deg = thetaDeg + (90 - thetaDeg) * (i / n);
        pts.push(stagePt(pose, cam, [r * Math.cos(deg * RAD), r * Math.sin(deg * RAD), 0]));
      }
      L.poly(S, pts, { color: 'a1', tone: 0.35, seed: 'gap-wedge' });
      var arc = pts.slice(1);
      L.path(S, arc, { color: 'a1', w: 5 });
    }
    var gx = pose.x < 800 ? 195 : 410;
    L.label(S, fmt(Math.round(gapDeg), 0) + '° GAP', gx, 540, { size: 52, color: 'a1', caps: false });
  }

  // 3D parallelepiped spanned by (a1, a2, a3) centered cleanly on (cx, cy)
  function drawFreedomBox3D(S, pose, cam, thetaDeg) {
    var L = F.look;
    var fr = gimbalFrames(0, thetaDeg, 0, 0);
    var e1 = v3scale(fr.a1, 0.56);
    var e2 = v3scale(fr.a2, 0.56);
    var e3 = v3scale(fr.a3, 0.56);

    function corner(s1, s2, s3) {
      return v3add(v3add(v3scale(e1, s1), v3scale(e2, s2)), v3scale(e3, s3));
    }

    var verts = [
      corner(-1, -1, -1), corner( 1, -1, -1), corner( 1,  1, -1), corner(-1,  1, -1),
      corner(-1, -1,  1), corner( 1, -1,  1), corner( 1,  1,  1), corner(-1,  1,  1)
    ];

    var quads = [
      { idx: [0, 1, 2, 3], col: 'a2', tone: 0.14, seed: 'qb0' },
      { idx: [4, 5, 6, 7], col: 'a2', tone: 0.18, seed: 'qb1' },
      { idx: [0, 1, 5, 4], col: 'a1', tone: 0.12, seed: 'qb2' },
      { idx: [3, 2, 6, 7], col: 'a1', tone: 0.16, seed: 'qb3' },
      { idx: [1, 2, 6, 5], col: 'a2', tone: 0.22, seed: 'qb4' },
      { idx: [0, 3, 7, 4], col: 'a2', tone: 0.20, seed: 'qb5' }
    ];

    quads.forEach(function (q) {
      var c = [0, 0, 0];
      q.idx.forEach(function (k) { c = v3add(c, verts[k]); });
      q.zc = cam.proj(v3scale(c, 0.25)).z;
    });
    quads.sort(function (a, b) { return a.zc - b.zc; });

    quads.forEach(function (q) {
      var pts = q.idx.map(function (k) { return stagePt(pose, cam, verts[k]); });
      L.poly(S, pts, { color: q.col, tone: q.tone, seed: q.seed });
    });

    var edges = [
      [0,1],[1,2],[2,3],[3,0],
      [4,5],[5,6],[6,7],[7,4],
      [0,4],[1,5],[2,6],[3,7]
    ];
    edges.forEach(function (e) {
      var p0 = stagePt(pose, cam, verts[e[0]]), p1 = stagePt(pose, cam, verts[e[1]]);
      L.line(S, p0[0], p0[1], p1[0], p1[1], { color: 'ink', w: 4 });
    });

    // Bold basis vectors emanating from back-bottom corner verts[0]
    var o = stagePt(pose, cam, verts[0]);
    var d1 = stagePt(pose, cam, verts[3]); // +e1 (yaw Y)
    var d2 = stagePt(pose, cam, verts[4]); // +e2 (pitch Z)
    var d3 = stagePt(pose, cam, verts[1]); // +e3 (roll X -> collapses onto e1!)
    L.arrow(S, o[0], o[1], d1[0], d1[1], { color: 'a1', w: 8 });
    L.arrow(S, o[0], o[1], d2[0], d2[1], { color: 'a2', w: 8 });
    L.arrow(S, o[0], o[1], d3[0], d3[1], { color: 'a1', w: 8 });
  }

  // ==================== SCENE 1: MEET ====================
  function meet(S, c) {
    var L = F.look;
    var psi = c.v('psi', 0), theta = c.v('theta', 0), phi = c.v('phi', 0);
    var pose = { x: 960, y: 585, k: 250 };
    var cam = makeCam3D(38, 24, 5.6);
    var fr = gimbalFrames(psi, theta, phi, 0);

    registerGimbalParts(c, S, function () { return pose; }, function () { return fr; }, cam, true);

    c.part('lbl:outer', function () {
      L.label(S, 'YAW', 1430, 490, { size: 52, color: 'a1' });
    });
    c.part('lbl:mid', function () {
      L.label(S, 'PITCH', 460, 490, { size: 52, color: 'a2' });
    });
    c.part('lbl:inner', function () {
      L.label(S, 'ROLL', 1430, 620, { size: 52, color: 'ink' });
    });
    c.part('ax:miss', function (q) {
      var p0 = stagePt(pose, cam, [0, 0, 0]);
      var p1 = stagePt(pose, cam, [0, 0, 1.35 * q]);
      L.arrow(S, p0[0], p0[1], p1[0], p1[1], { color: 'a1', w: 9, dash: [14, 10] });
    }, { dur: 0.6 });
    c.part('lbl:miss', function () {
      L.label(S, 'BLOCKED', 470, 730, { size: 52, color: 'a1' });
    });
  }

  // ==================== SCENE 2: JAM (WRONG GUESS + LENS) ====================
  function jam(S, c) {
    var L = F.look;
    var gx = c.v('gx', 960);
    var psi = c.v('psi', 0), theta = c.v('theta', 90), phi = c.v('phi', 0);
    var pose = { x: gx, y: 585, k: 245 };
    var cam = makeCam3D(38, 24, 5.6);
    var fr = gimbalFrames(psi, theta, phi, 0);

    registerGimbalParts(c, S, function () { return pose; }, function () { return fr; }, cam, true);

    c.part('lbl:gap', function () {
      var xTxt = gx < 800 ? 1440 : 1580;
      var yTxt = gx < 800 ? 875 : 490;
      L.label(S, 'CLEARANCE', xTxt, yTxt, { size: 50, color: 'a2' });
    });
    c.part('lens:top', function () {
      var spot = stagePt(pose, cam, [0, 1.07, 0]);
      L.lens(S, { at: spot, r: 46, to: [1440, 520], R: 235 }, function (Z) {
        drawWholeGimbal(S, Z.pose(pose), cam, fr, { stand: true, shaft: true, figName: 'lens-top' });
      });
    });
  }

  // ==================== SCENE 3: CARRY (MECHANISM + TRACKING LENS) ====================
  function carry(S, c) {
    var L = F.look;
    var gx = c.v('gx', 960);
    var theta = c.v('theta', 0);
    var pose = { x: gx, y: 585, k: 245 };
    var cam = makeCam3D(38, 24, 5.6);
    var fr = gimbalFrames(0, theta, 0, 0);

    registerGimbalParts(c, S, function () { return pose; }, function () { return fr; }, cam, true);

    c.part('ax:yaw', function () {
      drawAxle3D(S, pose, cam, fr.a1, 0, 1.38, 'a1', { w: 7 });
    });
    c.part('ax:pitch', function () {
      drawAxle3D(S, pose, cam, fr.a2, 0, 1.24, 'a2', { w: 7 });
    });
    c.part('ax:roll', function () {
      drawAxle3D(S, pose, cam, fr.a3, 0, 1.18, 'a1', { w: 7, dash: [16, 10] });
    });
    c.part('term:euler', function () {
      L.term(S, 'Euler angles', 960, 110, { size: 56 });
    });
    c.part('term:dof', function () {
      L.term(S, 'degrees of freedom', 960, 110, { size: 56 });
    });
    c.part('read:dof', function () {
      L.label(S, '3 AXES', 1610, 540, { size: 54, color: 'a2' });
    });
    c.part('term:lock', function () {
      L.term(S, 'gimbal lock', 960, 110, { size: 56 });
    });
    c.part('gap:angle', function () {
      drawAngleGap3D(S, pose, cam, theta);
    });
    c.part('lens:pin', function () {
      var pinWorld = mv3(fr.M2, [0.665, 0, 0]);
      var spot = stagePt(pose, cam, pinWorld);
      L.lens(S, { at: spot, r: 44, to: [1440, 520], R: 235 }, function (Z) {
        drawWholeGimbal(S, Z.pose(pose), cam, fr, { stand: true, shaft: true, figName: 'lens-pin' });
      });
    });
  }

  // ==================== SCENE 4: TWIN (REDUNDANCY + EDGE-ON ORBIT) ====================
  function twin(S, c) {
    var L = F.look;
    var psi = c.v('psi', 0), phi = c.v('phi', 0);
    var orbit = c.v('orbit', 0);
    var camYaw = 38 - 32 * orbit, camElev = 24 - 12 * orbit;
    var pose = { x: 960, y: 585, k: 250 };
    var cam = makeCam3D(camYaw, camElev, 5.6);
    var fr = gimbalFrames(psi, 90, phi, 0);

    registerGimbalParts(c, S, function () { return pose; }, function () { return fr; }, cam, true);

    c.part('trail:outer', function () {
      drawSpinArc3D(S, pose, cam, 1.14, 0, psi, [0, 0, 1], [1, 0, 0], 'a1', 'to-ah');
    });
    c.part('trail:inner', function () {
      drawSpinArc3D(S, pose, cam, 0.72, 0, phi, [0, 0, 1], [1, 0, 0], 'ink', 'ti-ah');
    });
    c.part('trail:cancel', function () {
      drawSpinArc3D(S, pose, cam, 1.14, 0, psi, [0, 0, 1], [1, 0, 0], 'a1', 'tco-ah');
      drawSpinArc3D(S, pose, cam, 0.72, 0, phi, [0, 0, 1], [1, 0, 0], 'ink', 'tci-ah');
    });
    c.part('read:cancel', function () {
      L.label(S, 'OUTER +' + fmt(Math.round(psi), 0) + '°', 370, 480, { size: 50, color: 'a1' });
      L.label(S, 'INNER ' + fmt(Math.round(phi), 0) + '°', 370, 610, { size: 50, color: 'ink' });
      L.label(S, 'NET ' + fmt(Math.round(psi + phi), 0) + '°', 1520, 540, { size: 54, color: 'a2' });
    });
    c.part('lbl:plane', function () {
      L.label(S, 'ONE PLANE', 450, 540, { size: 52, color: 'a2' });
    });
    c.part('ax:miss', function (q) {
      var p0 = stagePt(pose, cam, [0, 0, 0]);
      var p1 = stagePt(pose, cam, [1.45 * q, 0, 0]);
      L.arrow(S, p0[0], p0[1], p1[0], p1[1], { color: 'a1', w: 9, dash: [14, 10] });
    }, { dur: 0.6 });
    c.part('read:dof2', function () {
      L.label(S, '2 AXES', 1540, 540, { size: 54, color: 'a1' });
    });
  }

  // ==================== SCENE 5: FORMULA (WITH MINI GIMBAL TWINS) ====================
  function formula(S, c) {
    var L = F.look;
    var cam = makeCam3D(38, 24, 5.6);
    var topEq = L.eqRow(S, ['R_y(\\psi)', 'R_z(90^\\circ)', 'R_x(\\phi)'], 960, 445, { size: 112, gap: 60 });
    var botEq = L.eqRow(S, ['=', 'R_y(\\psi + \\phi)', 'R_z(90^\\circ)'], 960, 745, { size: 112, gap: 46 });

    var miniConfigs = [
      gimbalFrames(32, 0, 0, 0),
      gimbalFrames(0, 90, 0, 0),
      gimbalFrames(0, 0, 42, 0)
    ];

    topEq.forEach(function (item, i) {
      c.part('eqt:' + i, function () { item.draw({ color: 'ink' }); });
    });

    ['YAW', 'PITCH', 'ROLL'].forEach(function (word, i) {
      var cx = topEq[i].box.cx;
      c.part('pic:' + i, function () {
        drawWholeGimbal(S, { x: cx, y: 210, k: 82 }, cam, miniConfigs[i], { stand: false, shaft: true, figName: 'mini-' + i });
      });
      c.part('eqt:lbl' + i, function () {
        L.label(S, word, cx, 565, { size: 46, color: i === 1 ? 'a2' : (i === 0 ? 'a1' : 'ink') });
      });
    });

    c.part('eqb:eq', function () { botEq[0].draw({ color: 'ink' }); });
    c.part('eqb:0', function () {
      L.mark(S, botEq[1].box, { pad: 18 });
      botEq[1].draw({ color: 'ink' });
    });
    c.part('eqb:1', function () { botEq[2].draw({ color: 'ink' }); });
    c.part('eqb:toy', function () {
      L.label(S, '+40°  −  40°  =  0°', 960, 915, { size: 58, color: 'a1', caps: false });
    });
  }

  // ==================== SCENE 6: FREEDOM (3D PARALLELEPIPED + COS PLOT) ====================
  function freedom(S, c) {
    var L = F.look, G = F.geo;
    var theta = c.v('theta', 0);
    var vol = Math.max(0, Math.cos(theta * RAD));
    var cam = makeCam3D(38, 24, 5.6);
    var boxPose = { x: 430, y: 560, k: 185 };
    var axBox = { x: 960, y: 290, w: 540, h: 500 };
    var axCfg = {
      x: { dom: [0, 90], ticks: [0, 60, 90], label: 'pitch (deg)' },
      y: { dom: [0, 1], ticks: [0, 0.5, 1], label: 'volume' }
    };
    var axM = L.axes(S, axBox, Object.assign({}, axCfg, { measure: true }));
    var curvePts = G.fn(function (x) { return Math.cos(x * RAD); }, 0, 90, 48).map(function (p) {
      return [axM.sx(p[0]), axM.sy(p[1])];
    });

    c.part('box:vol', function () {
      drawFreedomBox3D(S, boxPose, cam, theta);
    });
    c.part('read:vol', function () {
      L.label(S, 'VOLUME', 430, 215, { size: 48, color: 'ink' });
      L.num(S, fmt(vol, 2), 430, 915, { size: 120, color: vol < 0.05 ? 'a1' : 'a2' });
    });
    c.part('plt:axes', function () {
      L.axes(S, axBox, axCfg);
    });
    c.part('plt:curve', function (q) {
      var n = Math.max(2, Math.floor(curvePts.length * q));
      L.path(S, curvePts.slice(0, n), { color: 'a2', w: 7 });
    }, { dur: 0.7 });
    c.part('plt:dot', function () {
      var px = axM.sx(theta), py = axM.sy(vol);
      if (theta > 5 && theta < 85 && vol > 0.06 && vol < 0.94) {
        L.line(S, px, py, px, axM.sy(0), { color: 'a1', w: 'guide' });
        L.line(S, axM.sx(0), py, px, py, { color: 'a1', w: 'guide' });
      }
      L.disc(S, px, py, 20, { color: 'a1', seed: 'pdot' });
    });
    c.part('term:sing', function () {
      L.term(S, 'singularity', 960, 110, { size: 56 });
    });
  }

  // ==================== SCENE 7: WHIP (NEAR-LOCK BREAKDOWN) ====================
  function whip(S, c) {
    var L = F.look;
    var u = c.v('u', 0);
    var sol = solveNearLock(u);
    var pose = { x: 960, y: 585, k: 250 };
    var cam = makeCam3D(38, 24, 5.6);
    var fr = gimbalFrames(sol.psi, sol.theta, sol.phi, 0);

    registerGimbalParts(c, S, function () { return pose; }, function () { return fr; }, cam, true);

    c.part('trail:nose', function () {
      var pts = [], steps = 28, i, ui, s;
      var uMax = Math.max(0.02, u);
      for (i = 0; i <= steps; i++) {
        ui = uMax * (i / steps);
        s = solveNearLock(ui);
        pts.push(stagePt(pose, cam, v3scale(s.nose, 0.52)));
      }
      L.path(S, pts, { color: 'a2', w: 10 });
      var endPt = pts[pts.length - 1];
      L.disc(S, endPt[0], endPt[1], 11, { color: 'a2', seed: 'nose-dot' });
    });
    c.part('trail:rings', function () {
      drawSpinArc3D(S, pose, cam, 1.14, NL0.psi, sol.psi, [0, 0, 1], [1, 0, 0], 'a1', 'whip-r');
    });
    c.part('read:whip', function () {
      var noseDone = Math.round(NOSE_ARC * u);
      var ringDone = Math.round(Math.abs(sol.psi - NL0.psi));
      L.label(S, 'NOSE ' + fmt(noseDone, 0) + '°', 340, 520, { size: 52, color: 'a2' });
      L.label(S, 'RINGS ' + fmt(ringDone, 0) + '°', 1560, 520, { size: 52, color: 'a1' });
    });
  }

  // ==================== SCENE 8: HOME (SOUTH POLE + FREE SPACE + RETURN) ====================
  function home(S, c) {
    var L = F.look;
    var theta = c.v('theta', -30);
    var freeX = c.v('freeX', 0);
    var pose = { x: 960, y: 585, k: 250 };
    var cam = makeCam3D(38, 24, 5.6);
    var fr = gimbalFrames(0, theta, 0, freeX);

    registerGimbalParts(c, S, function () { return pose; }, function () { return fr; }, cam, true);

    c.part('ax:yaw', function () {
      drawAxle3D(S, pose, cam, fr.a1, 0, 1.38, 'a1', { w: 7 });
    });
    c.part('ax:pitch', function () {
      drawAxle3D(S, pose, cam, fr.a2, 0, 1.24, 'a2', { w: 7 });
    });
    c.part('ax:roll', function () {
      drawAxle3D(S, pose, cam, fr.a3, 0, 1.18, 'a1', { w: 7, dash: [16, 10] });
    });
    c.part('ax:free', function () {
      drawAxle3D(S, pose, cam, [1, 0, 0], 0, 1.25, 'a1', { w: 8 });
    });
  }

  F.film({
    id: 'gimbal',
    name: 'Why gimbal lock happens',
    voice: 'af_heart',
    shots: [
      { id: 'title', card: true,
        say: 'Why can a gimbal suddenly lose a turn?',
        draw: function (S) { F.look.card(S, ['Gimbal', 'lock']); } },

      { id: 'nest', scene: 'meet', draw: meet, beats: [
        { say: 'A craft hangs inside three nested rings.',
          show: ['gim:stand', 'gim:craft'], focus: ['gim:stand', 'gim:craft'], cam: 'wide' },
        { say: 'The pink outer ring turns left and right.',
          show: ['gim:outer', 'lbl:outer'], focus: ['gim:outer', 'lbl:outer'],
          set: { psi: 32, over: 1.3 } },
        { say: 'Inside it, the violet ring tilts the nose.',
          show: ['gim:mid', 'lbl:mid'], focus: ['gim:mid', 'lbl:mid'],
          set: { theta: 28, over: 1.3 } },
        { say: 'Inside both, the dark ring rolls the wings.',
          show: ['gim:inner', 'lbl:inner'], focus: ['gim:inner', 'lbl:inner'],
          set: { phi: 35, over: 1.3 } }
      ] },

      { id: 'trouble', scene: 'meet', draw: meet, beats: [
        { say: 'Reset to level, then pitch straight up.',
          hide: ['lbl:outer', 'lbl:mid', 'lbl:inner'], focus: ['gim:mid', 'gim:craft'],
          set: { psi: 0, phi: 0, theta: 90, over: 1.7 }, cam: { on: 'gim:craft', z: 1.32 } },
        { say: 'Try tipping toward you, and nothing moves.',
          show: ['ax:miss', 'lbl:miss'], focus: ['ax:miss', 'lbl:miss'],
          cam: 'wide', pause: 0.5 }
      ] },

      { id: 'myth', scene: 'jam', draw: jam, beats: [
        { say: 'Maybe the metal rings bumped and jammed.',
          show: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'gim:craft', 'lbl:gap'],
          focus: ['gim:outer', 'gim:mid'], cam: 'wide' },
        { say: 'Open a lens on the top bearing pin.',
          show: ['lens:top'], focus: ['lens:top', 'lbl:gap'],
          set: { gx: 620, over: 0.9 } }
      ] },

      { id: 'freespin', scene: 'jam', draw: jam, beats: [
        { say: 'Each bearing collar clears its neighbor with air.',
          focus: ['lens:top', 'gim:outer'], set: { psi: 35, over: 1.3 } },
        { say: 'Tilt both inner rings, and every pin spins free.',
          focus: ['lens:top', 'gim:inner'], set: { theta: 74, phi: 45, over: 1.5 } },
        { say: 'So nothing jammed in the metal.',
          hide: ['lens:top', 'lbl:gap'], focus: ['gim:outer', 'gim:mid', 'gim:inner', 'gim:craft'],
          set: { gx: 960, over: 1.1 }, pause: 0.4 }
      ] },

      { id: 'euler', scene: 'carry', draw: carry, beats: [
        { say: 'Start level, where each ring owns one pin.',
          show: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'gim:craft', 'ax:yaw', 'ax:pitch', 'ax:roll'],
          focus: ['ax:yaw', 'ax:pitch', 'ax:roll'], cam: 'wide' },
        { say: 'Books call these three ring turns Euler angles.',
          show: ['term:euler'], focus: ['term:euler', 'ax:yaw', 'ax:pitch', 'ax:roll'] },
        { say: 'Three separate pins give three degrees of freedom.',
          hide: ['term:euler'], show: ['term:dof', 'read:dof'],
          focus: ['term:dof', 'read:dof'] }
      ] },

      { id: 'carry60', scene: 'carry', draw: carry, beats: [
        { say: 'Watch the pink yaw pin on the stand.',
          hide: ['term:dof', 'read:dof', 'ax:pitch', 'ax:roll'],
          focus: ['gim:stand', 'ax:yaw'] },
        { say: 'The middle ring carries the inner roll pin.',
          show: ['ax:roll', 'lens:pin', 'gap:angle'], focus: ['lens:pin', 'ax:roll'],
          set: { gx: 620, over: 0.8 } },
        { say: 'Pitch ' + words(fmt(60, 0)) + ' degrees, and the gap drops to ' + words(fmt(GAP60, 0)) + '.',
          focus: ['lens:pin', 'gap:angle'], set: { theta: 60, over: 1.8, as: 'linear' }, pause: 0.4 }
      ] },

      { id: 'predict', scene: 'carry', draw: carry, min: 5.5, beats: [
        { say: 'Pitch ' + words(fmt(30, 0)) + ' degrees more: where does that pin land?',
          hide: ['lens:pin'], focus: ['ax:yaw', 'ax:roll', 'gap:angle'],
          set: { gx: 960, over: 0.9 } }
      ] },

      { id: 'snap90', scene: 'carry', draw: carry, beats: [
        { say: 'At ' + words(fmt(90, 0)) + ' degrees, the roll pin hits the yaw pin.',
          focus: ['ax:yaw', 'ax:roll', 'gap:angle'], set: { theta: 90, over: 1.6, as: 'spring' } },
        { say: 'Look closer: both pink shafts share one vertical line.',
          hide: ['gap:angle'], focus: ['ax:yaw', 'ax:roll', 'gim:outer', 'gim:inner'],
          cam: { on: 'ax:yaw', z: 1.35 } },
        { say: 'Two aligned pins are gimbal lock.',
          show: ['term:lock'], focus: ['term:lock', 'ax:yaw', 'ax:roll'],
          cam: 'wide', pause: 0.5 }
      ] },

      { id: 'samespin', scene: 'twin', draw: twin, beats: [
        { say: 'Locked at ' + words(fmt(90, 0)) + ' degrees, turn outer ' + words(fmt(SPIN40, 0)) + ' degrees.',
          show: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'gim:craft', 'trail:outer'],
          focus: ['gim:outer', 'trail:outer'], set: { psi: SPIN40, over: 1.4 }, cam: 'wide' },
        { say: 'Bring the outer ring back to zero.',
          hide: ['trail:outer'], focus: ['gim:outer', 'gim:craft'],
          set: { psi: 0, over: 0.9 } },
        { say: 'Turn inner ' + words(fmt(SPIN40, 0)) + ' degrees, and the craft matches.',
          show: ['trail:inner'], focus: ['gim:inner', 'gim:craft', 'trail:inner'],
          set: { phi: SPIN40, over: 1.4 }, pause: 0.4 }
      ] },

      { id: 'cancel', scene: 'twin', draw: twin, beats: [
        { say: 'Reset to zero, then turn both opposite ways.',
          hide: ['trail:inner'], focus: ['gim:outer', 'gim:inner'],
          set: { phi: 0, over: 0.8 }, cam: { on: 'gim:craft', z: 1.3 } },
        { say: 'Plus ' + words(fmt(SPIN40, 0)) + ' meets minus ' + words(fmt(SPIN40, 0)) + ': the craft freezes.',
          show: ['trail:cancel', 'read:cancel'], focus: ['gim:craft', 'read:cancel'],
          set: { psi: SPIN40, phi: -SPIN40, over: 1.9, as: 'linear' }, cam: 'wide', pause: 0.5 }
      ] },

      { id: 'flat', scene: 'twin', draw: twin, beats: [
        { say: 'Return to zero and look edge-on.',
          hide: ['trail:cancel', 'read:cancel'], focus: ['gim:outer', 'gim:mid'],
          set: { psi: 0, phi: 0, orbit: 1, over: 1.8 } },
        { say: 'Both rings lie flat in one vertical sheet.',
          show: ['lbl:plane'], focus: ['gim:outer', 'lbl:plane'] },
        { say: 'Only two turns remain; the forward axis points straight out.',
          show: ['ax:miss', 'read:dof2'], focus: ['ax:miss', 'read:dof2'], pause: 0.5 }
      ] },

      { id: 'eqtop', scene: 'formula', draw: formula, beats: [
        { say: 'Write those three turns as rotation matrices.',
          show: ['eqt:0', 'eqt:1', 'eqt:2'], focus: ['eqt:0', 'eqt:1', 'eqt:2'], cam: 'wide' },
        { say: 'Psi spins the outer yaw ring.',
          show: ['pic:0', 'eqt:lbl0'], focus: ['eqt:0', 'eqt:lbl0', 'pic:0'] },
        { say: 'Ninety degrees tilts the middle pitch ring.',
          show: ['pic:1', 'eqt:lbl1'], focus: ['eqt:1', 'eqt:lbl1', 'pic:1'] },
        { say: 'And phi spins the inner roll ring.',
          show: ['pic:2', 'eqt:lbl2'], focus: ['eqt:2', 'eqt:lbl2', 'pic:2'] }
      ] },

      { id: 'eqcollapse', scene: 'formula', draw: formula, beats: [
        { say: 'At ' + words(fmt(90, 0)) + ' degrees, roll slides across pitch.',
          show: ['eqb:eq', 'eqb:0', 'eqb:1'], focus: ['eqb:eq', 'eqb:0', 'eqb:1'] },
        { say: 'Psi and phi add into one yaw turn.',
          focus: ['eqb:0'], pause: 0.4 },
        { say: 'Plus ' + words(fmt(SPIN40, 0)) + ' and minus ' + words(fmt(SPIN40, 0)) + ' add up to zero.',
          show: ['eqb:toy'], focus: ['eqb:0', 'eqb:toy'], pause: 0.5 }
      ] },

      { id: 'cube', scene: 'freedom', draw: freedom, beats: [
        { say: 'Picture the three axles as edges of a box.',
          show: ['box:vol', 'read:vol'],
          focus: ['box:vol', 'read:vol'], cam: 'wide' },
        { say: 'At zero pitch, the box volume is ' + words(fmt(COS0, 2)) + '.',
          show: ['plt:axes', 'plt:curve', 'plt:dot'], focus: ['plt:dot', 'read:vol'] }
      ] },

      { id: 'squash', scene: 'freedom', draw: freedom, beats: [
        { say: 'At ' + words(fmt(60, 0)) + ' degrees, the volume halves to ' + words(fmt(COS60, 2)) + '.',
          focus: ['box:vol', 'plt:dot'], set: { theta: 60, over: 1.7, as: 'linear' }, pause: 0.3 },
        { say: 'At ' + words(fmt(90, 0)) + ' degrees, the box flattens to zero.',
          focus: ['box:vol', 'plt:dot'], set: { theta: 90, over: 1.7, as: 'linear' }, pause: 0.4 },
        { say: 'Geometry calls that collapse a singularity.',
          show: ['term:sing'], focus: ['term:sing', 'box:vol'], pause: 0.5 }
      ] },

      { id: 'nearlock', scene: 'whip', draw: whip, beats: [
        { say: 'Even missing straight up creates trouble nearby.',
          show: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'gim:craft'],
          focus: ['gim:craft', 'gim:outer'], cam: { on: 'gim:craft', z: 1.3 } },
        { say: 'Sweep the nose ' + words(fmt(NOSE_ARC, 0)) + ' degrees past the pole.',
          show: ['trail:nose', 'trail:rings', 'read:whip'], focus: ['gim:outer', 'trail:nose', 'trail:rings'],
          set: { u: 1, over: 2.5, as: 'linear' }, cam: 'wide', pause: 0.4 },
        { say: 'The rings whip ' + words(fmt(RING_WHIP, 0)) + ' degrees to hold the wings level.',
          focus: ['read:whip', 'trail:rings'], pause: 0.5 }
      ] },

      { id: 'southpole', scene: 'home', draw: home, beats: [
        { say: 'Pitch down to minus ' + words(fmt(90, 0)) + ' degrees.',
          show: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'gim:craft', 'ax:yaw', 'ax:roll'],
          focus: ['gim:craft', 'ax:roll'], set: { theta: -90, over: 1.8 }, cam: 'wide' },
        { say: 'Both pink axles sit on one line: two poles, same trap.',
          focus: ['ax:yaw', 'ax:roll'], pause: 0.4 }
      ] },

      { id: 'escape', scene: 'home', draw: home, beats: [
        { say: 'Drop the rings, and the missing axis opens.',
          hide: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'ax:yaw', 'ax:roll'],
          show: ['ax:free'], focus: ['gim:craft', 'ax:free'],
          cam: { on: 'ax:free', z: 1.5 } },
        { say: 'Free space tips the nose cleanly around that third line.',
          focus: ['gim:craft', 'ax:free'], set: { freeX: -42, over: 1.4, as: 'spring' }, pause: 0.4 }
      ] },

      { id: 'bringhome', scene: 'home', draw: home, beats: [
        { say: 'Put the rings back and pitch to level.',
          hide: ['ax:free'], show: ['gim:stand', 'gim:outer', 'gim:mid', 'gim:inner', 'ax:yaw', 'ax:pitch', 'ax:roll'],
          focus: ['gim:outer', 'gim:mid', 'gim:inner'], set: { freeX: 0, theta: 0, over: 1.6 }, cam: 'wide' },
        { say: 'Two axles on one shared line is gimbal lock.',
          focus: ['ax:yaw', 'ax:pitch', 'ax:roll'], pause: 0.7 }
      ] },

      { id: 'end', card: true,
        say: 'That is gimbal lock.',
        draw: function (S) { F.look.card(S, ['Gimbal', 'lock']); } }
    ]
  });
})();
