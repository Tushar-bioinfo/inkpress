/* swing — "How a cricket ball swings" (adv)

   question:  Why does a cricket ball bend sideways in midair with no wind and no sidespin?
   hook:      The contrast between the ball's polished shiny half and its scuffed rough half, split by a tilted raised seam.
   wrong:     Air glides farther over the smooth shiny half and stalls early on rough leather, pushing the ball toward the shiny side.
              Shown failing: that tilts the wake down and swings up, the exact opposite of the real downward 51 cm bend.
   toy:       A 72 mm, 0.156 kg ball over an 18 m flight at 108 km/h (30 m/s) with seam tilted 20 deg toward rough;
              shiny separates at 85 deg, rough clings to 125 deg (+40 deg gap), wake tilts 20 deg up, side force = 0.44 N, swing = 51 cm;
              at 130 km/h both sides match (0 cm); at 144 km/h (40 m/s) rough stalls at 100 deg, shiny clings to 125 deg, force = -0.78 N (-51 cm).
   picture:   Top-down red cricket ball facing left: glossy pink top half, scuffed rough bottom half, angled stitched plum seam, inside streaming air.
   anatomy:   *1. Polished shiny hemisphere (smooth leather, paper glint)
              *2. Scuffed rough hemisphere (matte worn leather, scuff texture)
              *3. Raised stitched seam (angled 20 deg toward rough side, two rows of slanted stitches)
              4. Red leather core (72 mm sphere)
              5. Backspin axis (keeps tilted seam steady without wobbling)
   medium:    Air streams left-to-right at match speed: slow thin skin at the leather, faster outside;
              laminar sheets glide cleanly off shiny leather at 85 deg;
              air hitting the raised seam tumbles into turbulent swirls that mix fast outer air down, clinging to 125 deg;
              an asymmetric wake trails behind at 20 deg with curling eddies.
   scales:    wide (ball curving 51 cm past stumps on pitch) · close (whole ball in streaming wind tunnel) · micro (two L.lens windows comparing 85 deg laminar vs 125 deg turbulent boundary layers).
   chain:     hits seam -> trips into swirls -> pulls fast air down -> clings 40 deg farther -> tilts wake 20 deg up -> shoves ball 51 cm down.
              hits seam: bottom air strikes raised stitches in bottom lens;
              trips into swirls: smooth streams break into K.wave and L.eddies in bottom lens;
              pulls fast air down: churning eddies hug curved wall in bottom lens;
              clings 40 deg farther: flow stays attached to 125 deg vs 85 deg in flow & angles scenes;
              tilts wake 20 deg up: asymmetric separation bends eddy wake upward in flow & angles scenes;
              shoves ball 51 cm down: equal-and-opposite downward force arrow & recoil displace ball 51 cm on pitch.
   doubts:    "Does backspin make it curve?" -> backspin axis is along seam, symmetrical (wrong/ball scenes);
              "Wouldn't smooth slide farther?" -> tested directly in wrong scene and seen to point the wrong way;
              "What lives at the leather surface?" -> boundary layer shown at 3x in top/bottom L.lens windows;
              "Why do swirls cling longer than smooth flow?" -> swirling mixing brings fast outer momentum down to the wall (micro scene);
              "Why does tilting the wake push the ball?" -> upward air deflection demands equal downward side force (push scene);
              "What if the bowler flips the ball or bowls much faster?" -> flip flips swing up; 144 km/h triggers reverse swing (flip & reverse scenes).
   moments:   pitch: ball launches and curves 51 cm past stumps · ball: seam tilts 20 deg and backspin rolls stitches ·
              wrong: smooth-wins guess arrow collides with real downward swing · flow: tilting seam sweeps bottom flow to 125 deg and tilts wake 20 deg up ·
              micro: dual magnified lenses show smooth laminar peel vs seam-tripped turbulent clinging ·
              angles: 40 deg cling wedge splits into 20 deg wake tilt · push: air arrow up drives ball recoil down ·
              formula: F = 1/2 rho v^2 A C_s built with picture twins · flip: predict pause then wake & swing flip upward ·
              reverse: sweeping 108 -> 130 -> 144 km/h zeroes swing then flips into reverse swing · home: both paths side by side on pitch.
   terms:     separation point (where air breaks free) · boundary layer (thin clinging skin of air) ·
              laminar flow (smooth stacked sheets) · turbulent flow (swirling mixed air) · reverse swing (high-speed flip toward shiny side).
   breaks:    Older ball bowled above 130 km/h (to 144 km/h): smooth side also transitions early, rough layer thickens and stalls at 100 deg, swing reverses toward shiny.
   remember:  A cricket ball swings toward whichever side clings to the air longer.

   Inks: pink a1 = red leather, clinging/turbulent highlight, side force & swing path; violet a2 = airflow, wake eddies, seam (plum over pink), geometry, text. */

(function () {
  var F = Fable, K = F.kit, Geo = F.geo, E = F.filmEase, fmt = K.fmt, words = K.words;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rad(deg) { return deg * Math.PI / 180; }
  function ptOn(cx, cy, r, deg) { return [cx + r * Math.cos(rad(deg)), cy - r * Math.sin(rad(deg))]; }

  /* ---------------------------------------------------------------- computed physics */
  var RHO = 1.2;                                           /* air density, kg/m^3 */
  var BALL_D_MM = 72;                                      /* ball diameter, mm */
  var BALL_R_M = BALL_D_MM / 2000;                         /* radius, 0.036 m */
  var BALL_A = Math.PI * BALL_R_M * BALL_R_M;              /* frontal area, m^2 */
  var BALL_M = 0.156;                                      /* ball mass, kg */
  var PITCH_M = 18;                                        /* pitch flight distance, m */

  var SEAM_DEG = 20;                                       /* seam angle toward rough side */
  var SEP_SHINY = 85;                                      /* laminar separation from nose, deg */
  var SEP_ROUGH = 125;                                     /* turbulent separation from nose, deg */
  var CLING_DIFF = SEP_ROUGH - SEP_SHINY;                  /* 40 deg cling difference */
  var WAKE_TILT = CLING_DIFF / 2;                          /* 20 deg wake deflection */

  var V_CONV_MS = 30;                                      /* 108 km/h */
  var V_CONV_KMH = Math.round(V_CONV_MS * 3.6);
  var CS_CONV = 0.20;

  var V_ZERO_KMH = 130;                                    /* crossover speed, km/h */
  var V_REV_MS = 40;                                       /* 144 km/h */
  var V_REV_KMH = Math.round(V_REV_MS * 3.6);
  var CS_REV = -0.20;

  function sideForce(vMs, cs) { return 0.5 * RHO * vMs * vMs * BALL_A * cs; }
  var F_CONV = sideForce(V_CONV_MS, CS_CONV);              /* 0.44 N */
  var F_REV = sideForce(V_REV_MS, CS_REV);                 /* -0.78 N */

  /* Custom helper 1: K.sim trajectory integrator across the 18 m pitch */
  function swingTrajectory(vMs, cs, xStart, xEnd, y0, pxPerCm) {
    var N = 36, T = PITCH_M / vMs, dt = T / N, ay = sideForce(vMs, cs) / BALL_M;
    var states = K.sim({ k: 0, yM: 0, vy: 0 }, function (s, k) {
      var vMid = s.vy + 0.5 * ay * dt;
      return { k: k + 1, yM: s.yM + vMid * dt, vy: s.vy + ay * dt };
    }, N);
    var pts = states.map(function (s) {
      var u = s.k / N;
      return [xStart + (xEnd - xStart) * u, y0 + s.yM * 100 * pxPerCm];
    });
    var endCm = states[N].yM * 100;
    return { pts: pts, endCm: endCm, endY: y0 + endCm * pxPerCm };
  }

  var PX_CM = 3.9;
  var PITCH_X0 = 1620, PITCH_X1 = 300, PITCH_Y0 = 460;
  var TRAJ_CONV = swingTrajectory(V_CONV_MS, CS_CONV, PITCH_X0, PITCH_X1, PITCH_Y0, PX_CM);
  var TRAJ_REV = swingTrajectory(V_REV_MS, CS_REV, PITCH_X0, PITCH_X1, PITCH_Y0, PX_CM);
  var SWING_CM = TRAJ_CONV.endCm;                          /* ~51 cm */
  var REV_SWING_CM = TRAJ_REV.endCm;                       /* ~-51 cm */

  /* Custom helper 2: Smooth aerodynamic Cs(vKmh) and separation angles(vKmh) */
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function csAtSpeed(vKmh) {
    if (vKmh <= V_CONV_KMH) {
      var t0 = smoothstep(70, V_CONV_KMH, vKmh);
      return 0.05 + (CS_CONV - 0.05) * t0;
    }
    if (vKmh <= V_ZERO_KMH) {
      return CS_CONV * (1 - smoothstep(V_CONV_KMH, V_ZERO_KMH, vKmh));
    }
    return CS_REV * smoothstep(V_ZERO_KMH, V_REV_KMH, vKmh);
  }
  function swingCmAtSpeed(vKmh) {
    var cs = csAtSpeed(vKmh);
    return swingTrajectory(vKmh / 3.6, cs, 0, 1, 0, 1).endCm;
  }
  function sepAngles(vKmh) {
    if (vKmh <= V_ZERO_KMH) {
      var t = smoothstep(V_CONV_KMH, V_ZERO_KMH, vKmh);
      return { top: SEP_SHINY + (108 - SEP_SHINY) * t, bot: SEP_ROUGH + (108 - SEP_ROUGH) * t };
    }
    var t2 = smoothstep(V_ZERO_KMH, V_REV_KMH, vKmh);
    return { top: 108 + (SEP_ROUGH - 108) * t2, bot: 108 + (100 - 108) * t2 };
  }

  /* Custom helper 3: K.field wrapper + stream box clipper */
  function makeField(cx, cy, r, sepTop, sepBot) {
    return K.field({
      wind: [380, 0],
      body: { x: cx, y: cy, r: r, skin: 24, leave: [sepBot, sepTop] }
    });
  }
  function clipStreams(lines, xMin, xMax, yMin, yMax) {
    var out = [];
    lines.forEach(function (pts) {
      var cur = [];
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var inside = p[0] >= xMin && p[0] <= xMax && p[1] >= yMin && p[1] <= yMax;
        if (inside) cur.push(p);
        else if (cur.length) {
          if (cur.length >= 2) out.push(cur);
          cur = [];
        }
      }
      if (cur.length >= 2) out.push(cur);
    });
    return out;
  }

  /* Custom helper 4: Hero cricket ball (local radius 100, nose faces left at 180 deg) */
  function cricketBall(S, pose, opts) {
    var L = F.look;
    opts = opts || {};
    var seamDeg = opts.seamDeg != null ? opts.seamDeg : SEAM_DEG;
    var spin = opts.spin || 0;
    var flip = opts.flip || 0;                             /* 0 = shiny top / rough bottom, 1 = rough top / shiny bottom */
    var wear = opts.wear != null ? opts.wear : 0.9;
    var shineAmt = opts.shineAmt != null ? opts.shineAmt : 1;

    return L.figure(S, 'cricketBall', pose, function (P) {
      var R = 100;
      var body = P(Geo.ellipse(0, 0, R, R, 64));
      var cosF = Math.cos(Math.PI * flip);
      var effSeam = seamDeg * cosF;                        /* +20 -> -20 as ball flips 180 deg around x-axis */
      var flipped = cosF < 0;
      var aFront = 180 + effSeam;
      var aBack = 360 + effSeam;

      function arcLocal(a0, a1, n) {
        var out = [];
        for (var i = 0; i <= n; i++) {
          var a = a0 + (a1 - a0) * (i / n);
          out.push([R * Math.cos(rad(a)), -R * Math.sin(rad(a))]);
        }
        return out;
      }

      /* Bottom half (180+effSeam .. 360+effSeam) is rough when flip<0.5, top half when flip>0.5 */
      var roughLocal = flipped ? arcLocal(effSeam, 180 + effSeam, 32) : arcLocal(aFront, aBack, 32);
      var shinyLocal = flipped ? arcLocal(aFront, aBack, 32) : arcLocal(effSeam, 180 + effSeam, 32);
      var roughPoly = P(roughLocal);
      var shinyPoly = P(shinyLocal);

      /* Seam geometry along effSeam diameter */
      var ux = Math.cos(rad(aFront)), uy = -Math.sin(rad(aFront)); /* unit along seam nose->tail? wait: cos(180+e) = -cos(e), -sin(180+e) = +sin(e) */
      var nx = -uy, ny = ux;
      var sPts0 = P([[-ux * R, -uy * R], [ux * R, uy * R]]);
      var sPtsA = P([[-ux * R + nx * 4.5, -uy * R + ny * 4.5], [ux * R + nx * 4.5, uy * R + ny * 4.5]]);
      var sPtsB = P([[-ux * R - nx * 4.5, -uy * R - ny * 4.5], [ux * R - nx * 4.5, uy * R - ny * 4.5]]);
      var seamBand = P([
        [-ux * R + nx * 9, -uy * R + ny * 9], [ux * R + nx * 9, uy * R + ny * 9],
        [ux * R - nx * 9, -uy * R - ny * 9], [-ux * R - nx * 9, -uy * R - ny * 9]
      ]);

      /* 1. Red leather plate */
      L.path(S, body, { fill: 'a1', stroke: false, closed: true, seed: 'cbody' });

      /* 2. Rough surface & raised stitched seam inside ball edge */
      L.within(S, body, function () {
        if (wear > 0.1) {
          if (P.k > 0.45) {
            L.texture(S, roughPoly, 'scuff', { n: Math.round(16 * wear), size: P.len(16), angle: -18, color: 'paper' });
          }
          if (P.k > 0.9) {
            L.texture(S, roughPoly, 'scuff', { n: Math.round(12 * wear), size: P.len(12), angle: 24, color: 'a2' });
          }
          if (wear > 1.05 && P.k > 0.45) {
            L.texture(S, shinyPoly, 'scuff', { n: 8, size: P.len(11), angle: 14, color: 'paper' });
          }
        }

        /* Raised stitched seam (violet over pink = deep plum) */
        L.poly(S, seamBand, { color: 'a2', seed: 'seamband' });
        L.path(S, sPts0, { color: 'paper', w: P.len(2.4), seed: 'seamgap' });
        if (P.k > 0.35) {
          var shiftPx = spin * P.len(42);
          L.along(S, sPtsA, { pitch: P.len(13), mark: 'slant', len: P.len(5.8), w: P.len(2.2), shift: shiftPx, color: 'paper' });
          L.along(S, sPtsB, { pitch: P.len(13), mark: 'slant', len: P.len(5.8), w: P.len(2.2), shift: shiftPx, color: 'paper' });
        }
      });

      /* 3. Shadow away from light (light 135 = top-left) */
      L.shade(S, body, { light: 135, color: 'a2', depth: 0.16 });

      /* 4. Glossy paper glint clipped solely to shiny polished half */
      if (shineAmt > 0.1) {
        L.within(S, shinyPoly, function () {
          L.shine(S, body, { light: 135, kind: 'glint', size: 0.16 });
        });
      }
    });
  }

  /* Custom helper 5: Top-down cricket pitch ground (stumps left, bowler crease right) */
  function pitchGround(S, y0) {
    var L = F.look;
    L.line(S, PITCH_X0 + 40, y0 - 150, PITCH_X0 + 40, y0 + 150, { w: 'thin', color: 'faint', seed: 'pcr0' });
    L.line(S, PITCH_X1 - 30, y0 - 150, PITCH_X1 - 30, y0 + 150, { w: 'thin', color: 'faint', seed: 'pcr1' });
    L.line(S, PITCH_X0, y0, PITCH_X1, y0, { w: 'guide', color: 'faint', seed: 'pcenter' });
    [-45, 0, 45].forEach(function (dy, i) {
      L.disc(S, PITCH_X1 - 55, y0 + dy, 9, { color: 'a2', seed: 'stump' + i });
    });
  }

  /* Custom helper 6: Draw a radial separation tick + angle arc outside a ball */
  function drawSepTick(S, cx, cy, r, deg, len, color, seed) {
    var p0 = ptOn(cx, cy, r, deg), p1 = ptOn(cx, cy, r + len, deg);
    F.look.line(S, p0[0], p0[1], p1[0], p1[1], { color: color, w: 'data', seed: seed });
    F.look.disc(S, p0[0], p0[1], 11, { color: color, seed: seed + 'd' });
  }

  function card(lines, size) { return function (S) { F.look.card(S, lines, { size: size }); }; }

  /* ---------------------------------------------------------------- Scene 2: "pitch" (hook + question) */
  function pitchScene(S, c) {
    var L = F.look, u = c.v('u', 0);
    var ballPos = K.onCurve(TRAJ_CONV.pts, u, true);
    pitchGround(S, PITCH_Y0);

    c.part('path', function () {
      var nShow = Math.max(2, Math.round(u * (TRAJ_CONV.pts.length - 1)) + 1);
      L.path(S, TRAJ_CONV.pts.slice(0, nShow), { color: 'a1', w: 'data', seed: 'ppath' });
    });

    c.part('ball', function () {
      cricketBall(S, { x: ballPos.x, y: ballPos.y, k: 0.42 }, { seamDeg: SEAM_DEG, spin: u * 4 });
    });

    c.part('gap', function (q) {
      var gx = PITCH_X1 + 65, yTop = PITCH_Y0, yBot = PITCH_Y0 + (TRAJ_CONV.endY - PITCH_Y0) * q;
      L.gap(S, gx, yTop, yBot, { color: 'a1', side: 1, seed: 'pgap' });
      if (q > 0.4) {
        var lx = 490, ly = 770;
        L.label(S, fmt(SWING_CM, 0) + ' cm', lx, ly, { size: 58, caps: false });
        L.link(S, { x: lx - 85, y: ly - 32, w: 170, h: 64 }, { x: gx - 8, y: yBot - 30, w: 16, h: 16 }, { color: 'a1' });
      }
    }, { dur: 0.9 });

    c.part('note', function () {
      L.chip(S, 'NO WIND · NO SIDESPIN', 960, 185, { color: 'a2', size: 48, w: 700, h: 105 });
    }, { dur: 0.6 });
  }

  /* ---------------------------------------------------------------- Scene 3: "ball" (halves + seam) */
  function ballScene(S, c) {
    var L = F.look, tilt = c.v('tilt', 0), roll = c.v('roll', 0);
    var BX = 960, BY = 540, BR = 240;

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 2.4 }, { seamDeg: tilt, spin: roll });
    });

    c.part('shiny', function () {
      var b = L.label(S, 'SHINY HALF', 1525, 300, { size: 52 });
      L.link(S, b, { x: BX + 85, y: BY - 180, w: 40, h: 40 }, { color: 'a2' });
    });

    c.part('rough', function () {
      var b = L.label(S, 'ROUGH HALF', 1525, 780, { size: 52 });
      L.link(S, b, { x: BX + 85, y: BY + 140, w: 40, h: 40 }, { color: 'a2' });
    });

    c.part('seam', function () {
      var tip = ptOn(BX, BY, BR, 180 + tilt);
      var b = L.label(S, 'RAISED SEAM', 445, 315, { size: 52 });
      L.link(S, b, { x: tip[0] - 12, y: tip[1] - 12, w: 24, h: 24 }, { color: 'a2' });
    });

    c.part('ang', function (q) {
      var tNow = tilt;
      L.line(S, BX - BR - 190, BY, BX - BR - 12, BY, { w: 'guide', color: 'a2', seed: 'bref' });
      var endP = ptOn(BX, BY, BR + 190, 180 + tNow);
      var startP = ptOn(BX, BY, BR + 14, 180 + tNow);
      L.line(S, startP[0], startP[1], endP[0], endP[1], { w: 'data', color: 'a1', seed: 'btilt' });
      if (tNow > 2) {
        L.angle(S, BX, BY, 180, 180 + tNow, { r: BR + 145, color: 'a1' });
      }
      if (q > 0.35) {
        var lb = L.num(S, fmt(SEAM_DEG, 0) + '°', 460, 685, { size: 96, color: 'a1' });
        L.link(S, lb, { x: BX - BR - 125, y: BY + 50, w: 30, h: 30 }, { color: 'a1' });
      }
    }, { dur: 0.9 });
  }

  /* ---------------------------------------------------------------- Scene 4: "wrong" (guess tested and fails) */
  function wrongScene(S, c) {
    var L = F.look, g = c.v('g', 0), r = c.v('r', 0);
    var BX = 640, BY = 540, BR = 145;
    /* Wrong guess: top shiny holds to 125, bottom rough lets go at 85 -> wake bends down */
    var fGuess = makeField(BX, BY, BR, SEP_ROUGH, SEP_SHINY);
    var sGuess = clipStreams(
      K.streams(fGuess, K.rake(120, 290, 120, 790, 10), { n: 260 }),
      100, 1240, 230, 850
    );

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.45 }, { seamDeg: SEAM_DEG, spin: 0 });
    });

    c.part('air', function () {
      var trail = fGuess.bodies[0].trail.filter(function (p) { return p[0] <= 1220; });
      L.flow(S, sGuess, { t: c.now, w: 5, dash: 0.24, every: 0.85 });
      if (trail.length >= 2) L.eddies(S, trail, { t: c.now, n: 4, r: [16, 46], life: 2.0 });
    });

    c.part('guess', function () {
      if (g < 0.05) return;
      var y0 = BY - BR - 16, yEnd = y0 - 110 * g;
      L.arrow(S, BX, y0, BX, yEnd, { color: 'a2', w: 'data', dash: '10 8' });
      if (g > 0.45) {
        var b = L.label(S, 'WRONG GUESS', 1550, 320, { size: 50 });
        L.link(S, b, { x: BX + 15, y: yEnd + 10, w: 40, h: 40 }, { color: 'a2' });
      }
    });

    c.part('real', function () {
      if (r < 0.05) return;
      var y0 = BY + BR + 16, yEnd = y0 + 110 * r;
      L.arrow(S, BX, y0, BX, yEnd, { color: 'a1', w: 10 });
      if (r > 0.45) {
        var b = L.label(S, 'REAL SWING', 1550, 760, { size: 50 });
        L.link(S, b, { x: BX + 15, y: yEnd - 50, w: 40, h: 40 }, { color: 'a1' });
      }
    });
  }

  /* ---------------------------------------------------------------- Scene 5: "flow" (real air + separation point) */
  function flowScene(S, c) {
    var L = F.look, tilt = c.v('tilt', 0), held = c.v('held', 0), roll = c.v('roll', 0);
    var BX = 700, BY = 540, BR = 145;
    var sepTop = SEP_SHINY, sepBot = SEP_SHINY + CLING_DIFF * held;
    var f = makeField(BX, BY, BR, sepTop, sepBot);
    var streams = clipStreams(
      K.streams(f, K.rake(110, 290, 110, 790, 10), { n: 260 }),
      90, 1260, 240, 840
    );
    var b0 = f.bodies[0];

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.45 }, { seamDeg: tilt, spin: roll });
    });

    c.part('air', function () {
      L.flow(S, streams, { t: c.now, w: 5, dash: 0.24, every: 0.85 });
      L.eddies(S, b0.trail.slice(0, 20), { t: c.now, n: 4, r: [16, 48], life: 2.0 });
    });

    c.part('sep', function () {
      L.disc(S, b0.sb[0], b0.sb[1], 18, { color: 'a1', seed: 'septop' });
      L.disc(S, b0.sa[0], b0.sa[1], 18, { color: 'a1', seed: 'sepbot' });
    });

    c.part('tsep', function () {
      var b = L.term(S, 'separation point', 1560, 210, { size: 48 });
      L.link(S, b, { x: b0.sb[0] - 12, y: b0.sb[1] - 12, w: 24, h: 24 }, { color: 'a1' });
    });

    c.part('note', function () {
      var b = L.label(S, 'CLINGS LONGER', 1560, 875, { size: 48 });
      L.link(S, b, { x: b0.sa[0] - 12, y: b0.sa[1] - 12, w: 24, h: 24 }, { color: 'a1' });
    });
  }

  /* ---------------------------------------------------------------- Scene 6: "micro" (dual L.lens boundary layers) */
  function microScene(S, c) {
    var L = F.look, lamSep = c.v('lamSep', 0), seamHit = c.v('seamHit', 0), turbHug = c.v('turbHug', 0);
    var BX = 400, BY = 540, BR = 115;
    var f = makeField(BX, BY, BR, SEP_SHINY, SEP_ROUGH);
    var streams = clipStreams(
      K.streams(f, K.rake(60, 270, 60, 810, 11), { n: 220 }),
      40, 740, 220, 860
    );

    /* Local boundary-layer sample curves in stage coords around the ball */
    var lamSkin = [];
    for (var i = 0; i <= 20; i++) {
      var a = 155 - 65 * (i / 20);
      lamSkin.push(ptOn(BX, BY, BR + 8 + 6 * (i / 20), a));
    }
    var lamPeel = [
      ptOn(BX, BY, BR + 14, 95),
      [BX + 20, BY - BR - 24],
      [BX + 62, BY - BR - 44]
    ];
    var turbPath = [];
    for (var j = 0; j <= 24; j++) {
      var ab = 198 + 107 * (j / 24);
      turbPath.push(ptOn(BX, BY, BR + 13, ab));
    }

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.15 }, { seamDeg: SEAM_DEG, spin: 0 });
      L.flow(S, streams, { t: c.now, w: 4.5, dash: 0.24, every: 0.85 });
    });

    c.part('ltop', function () {
      L.lens(S, { at: [BX - 4, BY - BR + 2], r: 54, to: [1035, 305], R: 190 }, function (Z) {
        cricketBall(S, Z.pose({ x: BX, y: BY, k: 1.15 }), { seamDeg: SEAM_DEG, spin: 0 });
        L.flow(S, streams, { t: c.now, via: Z, w: 6, dash: 0.24, every: 0.8 });
        /* Smooth stacked sheets inside the thin laminar boundary layer */
        [4, 11, 19].forEach(function (off, idx) {
          var sheet = [];
          for (var m = 0; m <= 16; m++) {
            var am = 148 - 54 * (m / 16);
            sheet.push(ptOn(BX, BY, BR + off, am));
          }
          if (lamSep > 0.1) {
            sheet.push(ptOn(BX, BY, BR + off + 14 * lamSep, 84));
            sheet.push([BX + 42, BY - BR - off - 24 * lamSep]);
          }
          L.flow(S, [Z(sheet)], { t: c.now, speed: 60 + idx * 55, w: 5, dash: 0.34, every: 0.7 });
        });
        if (lamSep > 0.3) {
          L.path(S, Z(lamPeel), { color: 'a1', w: 5, seed: 'lpeel' });
        }
      });
    });

    c.part('lbot', function () {
      L.lens(S, { at: [BX - 12, BY + BR - 12], r: 82, to: [1035, 775], R: 190 }, function (Z) {
        cricketBall(S, Z.pose({ x: BX, y: BY, k: 1.15 }), { seamDeg: SEAM_DEG, spin: 0 });
        L.flow(S, streams, { t: c.now, via: Z, w: 6, dash: 0.24, every: 0.8 });
        var wavy = K.wave(Z(turbPath), { amp: 6 + 6 * seamHit, len: 28, t: c.now, speed: 120, rough: 0.8 });
        L.path(S, wavy, { color: 'a1', w: 5, seed: 'twave' });
        if (seamHit > 0.1 || turbHug > 0.05) {
          var nEd = Math.round(4 + 2 * turbHug);
          var rMax = Math.round(20 + 8 * turbHug);
          L.eddies(S, Z(turbPath.slice(2)), { t: c.now, n: nEd, r: [12, rMax], life: 1.6, spin: 1 });
        }
      });
    });

    c.part('blab:plain', function () {
      var b = L.label(S, 'THIN AIR SKIN', 1595, 305, { size: 46 });
      L.link(S, b, { x: 1225, y: 295, w: 12, h: 20 }, { color: 'a2' });
    });

    c.part('blab:term', function () {
      var b = L.term(S, 'boundary layer', 1595, 305, { size: 46 });
      L.link(S, b, { x: 1225, y: 295, w: 12, h: 20 }, { color: 'a2' });
    });

    c.part('tlab:plain', function () {
      var b = L.label(S, 'STACKED SHEETS', 1595, 305, { size: 46 });
      L.link(S, b, { x: 1225, y: 295, w: 12, h: 20 }, { color: 'a2' });
    });

    c.part('tlab:term', function () {
      var b = L.term(S, 'laminar flow', 1595, 305, { size: 48 });
      L.link(S, b, { x: 1225, y: 295, w: 12, h: 20 }, { color: 'a2' });
    });

    c.part('ulab:plain', function () {
      var b = L.label(S, 'SWIRLING MIX', 1595, 775, { size: 46 });
      L.link(S, b, { x: 1225, y: 765, w: 12, h: 20 }, { color: 'a2' });
    });

    c.part('ulab:term', function () {
      var b = L.term(S, 'turbulent flow', 1595, 775, { size: 48 });
      L.link(S, b, { x: 1225, y: 765, w: 12, h: 20 }, { color: 'a2' });
    });
  }

  /* ---------------------------------------------------------------- Scene 7: "angles" (geometric measurements) */
  function anglesScene(S, c) {
    var L = F.look, aTop = c.v('aTop', 0), aBot = c.v('aBot', 0), aDiff = c.v('aDiff', 0), aWake = c.v('aWake', 0);
    var BX = 820, BY = 540, BR = 160;

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.6 }, { seamDeg: SEAM_DEG, spin: 0 });
      L.line(S, 450, BY, BX - BR - 12, BY, { w: 'guide', color: 'a2', seed: 'ax0' });
    });

    c.part('top', function () {
      var deg = 180 - SEP_SHINY * aTop;
      L.arc(S, BX, BY, BR + 65, deg, 180, { color: 'a2', w: 'data', seed: 'arct' });
      if (aTop > 0.2) drawSepTick(S, BX, BY, BR, deg, 85, 'a2', 'tkt');
      if (aTop > 0.7) {
        var b = L.num(S, fmt(SEP_SHINY, 0) + '°', 555, 290, { size: 96, color: 'a2' });
        L.link(S, b, { x: BX - 125, y: BY - 165, w: 20, h: 20 }, { color: 'a2' });
      }
    });

    c.part('bot', function () {
      var deg = 180 + SEP_ROUGH * aBot;
      L.arc(S, BX, BY, BR + 65, 180, deg, { color: 'a2', w: 'data', seed: 'arcb' });
      if (aBot > 0.2) drawSepTick(S, BX, BY, BR, deg, 85, 'a2', 'tkb');
      if (aBot > 0.7) {
        var b = L.num(S, fmt(SEP_ROUGH, 0) + '°', 555, 790, { size: 96, color: 'a2' });
        L.link(S, b, { x: BX - 125, y: BY + 145, w: 20, h: 20 }, { color: 'a2' });
      }
    });

    c.part('diff', function () {
      if (aDiff < 0.05) return;
      var a0 = 180 + SEP_SHINY, a1 = a0 + CLING_DIFF * aDiff;
      L.angle(S, BX, BY, a0, a1, { r: BR + 95, color: 'a1' });
      if (aDiff > 0.6) {
        var b = L.label(S, fmt(CLING_DIFF, 0) + '° EXTRA CLING', 1320, 815, { size: 52, color: 'a1' });
        var midP = ptOn(BX, BY, BR + 100, (a0 + a1) / 2);
        L.link(S, b, { x: midP[0] - 10, y: midP[1] - 10, w: 20, h: 20 }, { color: 'a1' });
      }
    });

    c.part('wake', function () {
      L.line(S, BX + BR + 16, BY, BX + BR + 390, BY, { w: 'guide', color: 'a2', seed: 'wref' });
      if (aWake > 0.05) {
        var wDeg = WAKE_TILT * aWake;
        var wEnd = ptOn(BX + BR + 16, BY, 370, wDeg);
        L.arrow(S, BX + BR + 16, BY, wEnd[0], wEnd[1], { color: 'a2', w: 'data' });
        if (wDeg > 2) L.angle(S, BX + BR + 16, BY, 0, wDeg, { r: 210, color: 'a2' });
        if (aWake > 0.6) {
          var b = L.label(S, fmt(WAKE_TILT, 0) + '° WAKE', 1520, 325, { size: 54 });
          L.link(S, b, { x: wEnd[0] - 25, y: wEnd[1] - 10, w: 20, h: 20 }, { color: 'a2' });
        }
      }
    });
  }

  /* ---------------------------------------------------------------- Scene 8: "push" (equal & opposite + rule) */
  function pushScene(S, c) {
    var L = F.look, uArr = c.v('uArr', 0), dArr = c.v('dArr', 0), push = c.v('push', 0);
    var BX = 720, BY = 500 + 85 * push, BR = 140;
    var f = makeField(BX, BY, BR, SEP_SHINY, SEP_ROUGH);
    var streams = clipStreams(
      K.streams(f, K.rake(100, 290, 100, 770, 10), { n: 260 }),
      80, 1210, 230, 840
    );

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.4 }, { seamDeg: SEAM_DEG, spin: 0 });
    });

    c.part('air', function () {
      var trail = f.bodies[0].trail.filter(function (p) { return p[0] <= 1210; });
      L.flow(S, streams, { t: c.now, w: 5, dash: 0.24, every: 0.85 });
      if (trail.length >= 2) L.eddies(S, trail, { t: c.now, n: 4, r: [16, 46], life: 2.0 });
    });

    c.part('up', function () {
      if (uArr < 0.05) return;
      var ax = 1090, ay0 = BY - 10;
      L.arrow(S, ax, ay0, ax, ay0 - 210 * uArr, { color: 'a2', w: 9 });
      if (uArr > 0.5) {
        var b = L.label(S, 'AIR PUSHED UP', 1555, 240, { size: 50 });
        L.link(S, b, { x: ax + 10, y: ay0 - 190, w: 20, h: 20 }, { color: 'a2' });
      }
    });

    c.part('down', function () {
      if (dArr < 0.05) return;
      var ay0 = BY + BR + 22;
      L.arrow(S, BX, ay0, BX, ay0 + 200 * dArr, { color: 'a1', w: 11 });
      if (dArr > 0.5) {
        var b = L.label(S, 'BALL PUSHED DOWN', 330, 915, { size: 50 });
        L.link(S, b, { x: BX - 25, y: ay0 + 165, w: 20, h: 20 }, { color: 'a1' });
      }
    });

    c.part('fnum', function () {
      var nb = L.num(S, fmt(F_CONV, 2) + ' N', 1555, 540, { size: 148, color: 'a1' });
      L.under(S, nb);
    });
  }

  /* ---------------------------------------------------------------- Scene 9: "formula" (F = 1/2 rho v^2 A Cs) */
  function formulaScene(S, c) {
    var L = F.look;
    var EQS = L.eqRow(S, ['F', '=', '\\tfrac{1}{2}', '\\rho', 'v^2', 'A', 'C_s'], 960, 560, { size: 110, gap: 52 });

    EQS.forEach(function (tok, i) {
      c.part('eq:' + i, function () { tok.draw(); });
    });

    function twinHeader(i, title, drawPic) {
      var cx = EQS[i].box.cx, yPic = 325, yLab = 785;
      c.part('tw:' + i, function () {
        drawPic(cx, yPic);
        L.label(S, title, cx, yLab, { size: 46 });
        L.link(S, { x: cx - 10, y: yLab - 42, w: 20, h: 12 }, { x: cx - 10, y: EQS[i].box.b + 14, w: 20, h: 12 }, { color: 'a2' });
      });
    }

    twinHeader(0, 'SIDE FORCE', function (cx, y) {
      L.disc(S, cx, y - 48, 30, { color: 'a1', seed: 'tfb' });
      L.arrow(S, cx, y - 4, cx, y + 72, { color: 'a1', w: 9 });
    });
    twinHeader(3, 'AIR DENSITY', function (cx, y) {
      L.cells(S, cx - 54, y - 54, 3, 3, 28, { gap: 10, color: 'a2', seed: 'trho' });
    });
    twinHeader(4, 'SPEED SQUARED', function (cx, y) {
      L.arrow(S, cx - 72, y - 22, cx + 72, y - 22, { color: 'a2', w: 7 });
      L.arrow(S, cx - 72, y + 22, cx + 72, y + 22, { color: 'a2', w: 7 });
    });
    twinHeader(5, 'BALL AREA', function (cx, y) {
      L.disc(S, cx, y, 52, { color: 'a1', seed: 'tarea' });
    });
    twinHeader(6, 'CLING GAP', function (cx, y) {
      L.disc(S, cx - 10, y, 34, { color: 'a1', seed: 'tcs' });
      L.arc(S, cx - 10, y, 52, 95, 180, { color: 'a2', w: 5, seed: 'tcsa' });
      L.arc(S, cx - 10, y, 52, 180, 305, { color: 'a1', w: 5, seed: 'tcsb' });
    });

    c.part('res', function () {
      var nb = L.num(S, '= ' + fmt(F_CONV, 2) + ' N', 960, 845, { size: 132, color: 'a1' });
      L.under(S, nb);
    });
  }

  /* ---------------------------------------------------------------- Scene 10: "flip" (predict then check) */
  function flipScene(S, c) {
    var L = F.look, flp = c.v('flp', 0), side = c.v('side', 0);
    var BX = 720, BY = 540, BR = 140;
    /* side: 0 = neutral straight during flip & predict, -1 = shiny bottom (125/85, up push) */
    var sepTop = 105 - 20 * side, sepBot = 105 + 20 * side;
    var f = makeField(BX, BY, BR, sepTop, sepBot);
    var streams = clipStreams(
      K.streams(f, K.rake(100, 290, 100, 790, 10), { n: 260 }),
      80, 1240, 240, 840
    );

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.4 }, { seamDeg: SEAM_DEG, flip: flp, spin: 0 });
    });

    c.part('air', function () {
      var trail = f.bodies[0].trail.filter(function (p) { return p[0] <= 1210; });
      L.flow(S, streams, { t: c.now, w: 5, dash: 0.24, every: 0.85 });
      if (trail.length >= 2) L.eddies(S, trail, { t: c.now, n: 4, r: [16, 46], life: 2.0 });
    });

    c.part('arr', function () {
      var ay0 = BY - BR - 20;
      L.arrow(S, BX, ay0, BX, ay0 - 210 * clamp(-side, 0, 1), { color: 'a1', w: 11 });
      if (side < -0.5) {
        var b = L.label(S, 'SWINGS UP', 1550, 285, { size: 54 });
        L.link(S, b, { x: BX + 15, y: ay0 - 180, w: 20, h: 20 }, { color: 'a1' });
      }
    });
  }

  /* ---------------------------------------------------------------- Scene 11: "reverse" (break + reverse swing) */
  function reverseScene(S, c) {
    var L = F.look, spd = c.v('spd', V_CONV_KMH);
    var AX_BOX = { x: 215, y: 270, w: 500, h: 520 };
    var axOpts = {
      x: { dom: [70, 155], ticks: [80, 110, 130, 145] },
      y: { dom: [-60, 60], ticks: [-50, 0, 50], label: 'SWING (cm)' }
    };
    var ax = L.axes(S, AX_BOX, { x: axOpts.x, y: axOpts.y, measure: true });
    var curvePts = Geo.fn(swingCmAtSpeed, 75, 148, 60).map(function (p) {
      return [ax.sx(p[0]), ax.sy(p[1])];
    });
    var curCm = swingCmAtSpeed(spd);
    var dotX = ax.sx(spd), dotY = ax.sy(curCm);

    var BX = 1235, BY = 540, BR = 112;
    var sp = sepAngles(spd);
    var f = makeField(BX, BY, BR, sp.top, sp.bot);
    var streams = clipStreams(
      K.streams(f, K.rake(980, 290, 980, 770, 9), { n: 220 }),
      965, 1485, 240, 820
    );

    c.part('ax', function () {
      L.axes(S, AX_BOX, axOpts);
      L.line(S, ax.sx(70), ax.sy(0), ax.sx(155), ax.sy(0), { w: 'guide', color: 'a2', seed: 'rax0' });
      L.label(S, 'SPEED (km/h)', AX_BOX.x + AX_BOX.w / 2, AX_BOX.y + AX_BOX.h + 115, { size: 42, caps: false });
    });

    c.part('plot', function () {
      L.path(S, curvePts, { color: 'a1', w: 'data', seed: 'rcurve' });
      L.disc(S, dotX, dotY, 18, { color: 'a1', seed: 'rdot' });
      L.label(S, fmt(spd, 0) + ' km/h', 550, 165, { size: 52, caps: false });
    });

    c.part('ball', function () {
      cricketBall(S, { x: BX, y: BY, k: 1.12 }, { seamDeg: SEAM_DEG, wear: 1.25, shineAmt: 0.7 });
    });

    c.part('tun', function () {
      var trail = f.bodies[0].trail.filter(function (p) { return p[0] <= 1435; });
      L.flow(S, streams, { t: c.now, w: 4.5, dash: 0.24, every: 0.85 });
      if (trail.length >= 2) L.eddies(S, trail, { t: c.now, n: 3, r: [14, 34], life: 2.0 });
      var dir = curCm >= 0 ? 1 : -1;
      var mag = clamp(Math.abs(curCm) / 51, 0, 1);
      if (mag > 0.08) {
        var ay0 = BY + dir * (BR + 18);
        L.arrow(S, BX, ay0, BX, ay0 + dir * 165 * mag, { color: 'a1', w: 10 });
      }
      L.num(S, fmt(curCm, 0) + ' cm', 1695, 540, { size: 78, color: 'a1' });
    });

    c.part('trev', function () {
      var b = L.term(S, 'reverse swing', 1295, 165, { size: 50 });
      L.link(S, b, { x: BX - 10, y: BY - BR - 125, w: 20, h: 20 }, { color: 'a1' });
    });
  }

  /* ---------------------------------------------------------------- Scene 12: "home" (both curves on pitch) */
  function homeScene(S, c) {
    var L = F.look, u1 = c.v('u1', 0), u2 = c.v('u2', 0);
    pitchGround(S, PITCH_Y0);

    c.part('conv', function () {
      var n1 = Math.max(2, Math.round(u1 * (TRAJ_CONV.pts.length - 1)) + 1);
      L.path(S, TRAJ_CONV.pts.slice(0, n1), { color: 'a1', w: 'data', seed: 'hconv' });
      var p1 = K.onCurve(TRAJ_CONV.pts, u1, true);
      cricketBall(S, { x: p1.x, y: p1.y, k: 0.42 }, { seamDeg: SEAM_DEG, spin: u1 * 4 });
      if (u1 > 0.6) {
        var b = L.label(S, fmt(V_CONV_KMH, 0) + ' km/h', 500, 795, { size: 52, caps: false });
        L.link(S, b, { x: PITCH_X1 + 25, y: TRAJ_CONV.endY + 25, w: 20, h: 20 }, { color: 'a1' });
      }
    });

    c.part('rev', function () {
      var n2 = Math.max(2, Math.round(u2 * (TRAJ_REV.pts.length - 1)) + 1);
      L.path(S, TRAJ_REV.pts.slice(0, n2), { color: 'a2', w: 'data', seed: 'hrev' });
      var p2 = K.onCurve(TRAJ_REV.pts, u2, true);
      cricketBall(S, { x: p2.x, y: p2.y, k: 0.42 }, { seamDeg: SEAM_DEG, wear: 1.25, spin: u2 * 5 });
      if (u2 > 0.6) {
        var b = L.label(S, fmt(V_REV_KMH, 0) + ' km/h', 500, 195, { size: 52, caps: false });
        L.link(S, b, { x: PITCH_X1 + 25, y: TRAJ_REV.endY - 45, w: 20, h: 20 }, { color: 'a2' });
      }
    });

    c.part('note', function () {
      L.chip(S, 'SWINGS TO CLINGING SIDE', 1120, 170, { color: 'a1', size: 48, w: 690, h: 105 });
    });
  }

  /* ---------------------------------------------------------------- film */
  F.film({
    id: 'swing',
    name: 'How a cricket ball swings',
    voice: 'af_heart',
    shots: [
      /* 1. Title card */
      { id: 'title', card: true, say: 'Why does a cricket ball bend sideways?', draw: card(['How a cricket', 'ball swings']) },

      /* 2-3. Pitch hook + question */
      { id: 'hook', scene: 'pitch', draw: pitchScene, beats: [
        { say: 'A fast bowler releases the ball straight.', show: 'ball', focus: 'ball', cam: 'wide' },
        { say: 'Halfway down, it bends across the pitch.', show: 'path', focus: ['ball', 'path'], set: { u: { to: 1, over: 1.6, as: 'in' } } },
        { say: 'It swings ' + words(fmt(SWING_CM, 0)) + ' centimetres past the stumps.', show: 'gap', focus: 'gap', cam: { on: ['gap', 'ball'], fit: 0.52 }, pause: 0.3 }
      ] },
      { id: 'question', scene: 'pitch', draw: pitchScene, beats: [
        { say: 'There is no crosswind and no side spin.', show: 'note', focus: 'note', cam: 'wide' },
        { say: 'So what pushes a smooth ball sideways?', hide: ['note', 'gap'], focus: 'ball', cam: { on: 'ball', z: 1.9 }, pause: 0.3 }
      ] },

      /* 4-5. Ball anatomy */
      { id: 'halves', scene: 'ball', draw: ballScene, beats: [
        { say: 'Look straight down at the ball.', show: 'ball', focus: 'ball', cam: 'wide' },
        { say: 'The top half is polished leather.', show: 'shiny', focus: ['ball', 'shiny'] },
        { say: 'The bottom half is scuffed rough.', show: 'rough', focus: ['ball', 'rough'] }
      ] },
      { id: 'seam', scene: 'ball', draw: ballScene, beats: [
        { say: 'Between them runs a raised stitched seam.', show: 'seam', focus: ['ball', 'seam'] },
        { say: 'Tilt that seam ' + words(fmt(SEAM_DEG, 0)) + ' degrees toward rough.', hide: ['shiny', 'rough'], show: 'ang', focus: ['ball', 'ang'], set: { tilt: { to: SEAM_DEG, over: 1.1, as: 'spring' } }, cam: { on: ['ball', 'ang', 'seam'], fit: 0.80 } },
        { say: 'Backspin keeps that angle steady in flight.', focus: 'ball', set: { roll: { to: 3, over: 1.8, as: 'linear' } }, cam: 'wide', pause: 0.3 }
      ] },

      /* 6-7. Wrong guess tested and seen to fail */
      { id: 'guess', scene: 'wrong', draw: wrongScene, beats: [
        { say: 'You might guess smooth air glides farther.', show: ['ball', 'air'], focus: ['ball', 'air'], cam: 'wide' },
        { say: 'Then the ball would swing toward shiny.', show: 'guess', focus: ['air', 'guess'], set: { g: { to: 1, over: 1.0 } } }
      ] },
      { id: 'fails', scene: 'wrong', draw: wrongScene, beats: [
        { say: 'Instead, the real ball swings toward rough.', show: 'real', focus: 'real', set: { r: { to: 1, over: 1.0 } } },
        { say: 'That guess fails: rough holds air longer.', focus: ['ball', 'real'], pause: 0.4 }
      ] },

      /* 8-9. Real airflow + separation point */
      { id: 'tilt', scene: 'flow', draw: flowScene, beats: [
        { say: 'Watch real air stream past the ball.', show: ['ball', 'air'], focus: ['ball', 'air'], cam: 'wide' },
        { say: 'A straight seam leaves a straight wake.', focus: 'air', set: { roll: { to: 2, over: 1.4, as: 'linear' } } },
        { say: 'Tilt ' + words(fmt(SEAM_DEG, 0)) + ' degrees, and bottom air wraps round.', focus: ['ball', 'air'], set: { tilt: { to: SEAM_DEG, over: 0.9, as: 'spring' }, held: { to: 1, over: 2.0, after: 0.2 } }, pause: 0.3 }
      ] },
      { id: 'seppoint', scene: 'flow', draw: flowScene, beats: [
        { say: 'Top flow peels early while bottom clings behind.', show: 'sep', focus: ['air', 'sep'], cam: { on: ['ball', 'sep'], fit: 0.7 } },
        { say: 'Where flow lets go is the separation point.', show: 'tsep', focus: ['sep', 'tsep'], cam: 'wide' },
        { say: 'Why does rough leather cling farther than smooth?', show: 'note', focus: ['sep', 'note'], pause: 0.4 }
      ] },

      /* 10-12. Micro dual lenses: boundary layer, laminar, turbulent */
      { id: 'skin', scene: 'micro', draw: microScene, beats: [
        { say: 'Look closely at the thin skin of air.', show: ['ball', 'ltop'], focus: ['ball', 'ltop'], cam: 'wide' },
        { say: 'The books call it the boundary layer.', show: 'blab:term', focus: ['ltop', 'blab:term'] }
      ] },
      { id: 'laminar', scene: 'micro', draw: microScene, beats: [
        { say: 'Over shiny leather, air glides in smooth sheets.', hide: 'blab', show: 'tlab:plain', focus: ['ltop', 'tlab:plain'] },
        { say: 'Those stacked sheets are laminar flow.', hide: 'tlab:plain', show: 'tlab:term', focus: ['ltop', 'tlab:term'] },
        { say: 'Slow near the wall, it peels off early.', set: { lamSep: { to: 1, over: 1.3 } }, focus: 'ltop', pause: 0.3 }
      ] },
      { id: 'turbulent', scene: 'micro', draw: microScene, beats: [
        { say: 'Below, air hits the seam and tumbles.', show: ['lbot', 'ulab:plain'], focus: ['lbot', 'ulab:plain'], set: { seamHit: { to: 1, over: 1.1 } } },
        { say: 'That churning mix is turbulent flow.', hide: 'ulab:plain', show: 'ulab:term', focus: ['lbot', 'ulab:term'] },
        { say: 'Swirls pull fast air down to cling round.', set: { turbHug: { to: 1, over: 1.4 } }, focus: ['lbot', 'ulab:term'], pause: 0.3 }
      ] },

      /* 13-14. Geometric angles */
      { id: 'measure', scene: 'angles', draw: anglesScene, beats: [
        { say: 'Laminar air leaves at ' + words(fmt(SEP_SHINY, 0)) + ' degrees.', show: ['ball', 'top'], focus: ['ball', 'top'], set: { aTop: { to: 1, over: 1.0 } }, cam: 'wide' },
        { say: 'Turbulent air clings until ' + words(fmt(SEP_ROUGH, 0)) + ' degrees.', show: 'bot', focus: ['ball', 'bot'], set: { aBot: { to: 1, over: 1.1 } } },
        { say: 'That gives ' + words(fmt(CLING_DIFF, 0)) + ' extra degrees of cling.', show: 'diff', focus: 'diff', set: { aDiff: { to: 1, over: 1.0 } } }
      ] },
      { id: 'tiltmath', scene: 'angles', draw: anglesScene, beats: [
        { say: 'So the wake tilts up by half that gap.', show: 'wake', focus: 'wake', set: { aWake: { to: 1, over: 1.0 } } },
        { say: 'The wake leaves ' + words(fmt(WAKE_TILT, 0)) + ' degrees upward.', hide: ['top', 'bot', 'diff'], focus: ['ball', 'wake'], cam: { on: ['ball', 'wake'], fit: 0.72 }, pause: 0.3 }
      ] },

      /* 15-16. Action-reaction force + one-sentence rule */
      { id: 'newton', scene: 'push', draw: pushScene, beats: [
        { say: 'Air leaves the ball tilted upward.', show: ['ball', 'air'], focus: ['ball', 'air'], cam: 'wide' },
        { say: 'To bend it, the ball shoves air up.', show: 'up', focus: ['air', 'up'], set: { uArr: { to: 1, over: 0.9 } } },
        { say: 'In return, the air shoves the ball down.', show: 'down', focus: 'down', set: { dArr: { to: 1, over: 0.9 }, push: { to: 1, over: 1.1, as: 'out', after: 0.25 } } },
        { say: 'At match speed that push is ' + words(fmt(F_CONV, 2)) + ' newtons.', show: 'fnum', focus: ['down', 'fnum'], pause: 0.4 }
      ] },
      { id: 'rule', scene: 'push', draw: pushScene, beats: [
        { say: 'A ball always swings toward whichever side clings longer.', focus: ['ball', 'down'], cam: 'wide', pause: 0.6 }
      ] },

      /* 17-18. Formula with twins */
      { id: 'eqbuild', scene: 'formula', draw: formulaScene, beats: [
        { say: 'F is the sideways force.', show: ['eq:0', 'tw:0'], focus: ['eq:0', 'tw:0'], cam: 'wide' },
        { say: 'One half rho sets the air density.', hide: 'tw:0', show: ['eq:1', 'eq:2', 'eq:3', 'tw:3'], focus: ['eq:3', 'tw:3'] },
        { say: 'V squared counts speed twice.', hide: 'tw:3', show: ['eq:4', 'tw:4'], focus: ['eq:4', 'tw:4'] }
      ] },
      { id: 'eqfinish', scene: 'formula', draw: formulaScene, beats: [
        { say: 'A is the ball face area.', hide: 'tw:4', show: ['eq:5', 'tw:5'], focus: ['eq:5', 'tw:5'] },
        { say: 'C sub s measures the cling gap.', hide: 'tw:5', show: ['eq:6', 'tw:6'], focus: ['eq:6', 'tw:6'] },
        { say: 'Together they give ' + words(fmt(F_CONV, 2)) + ' newtons.', hide: 'tw:6', show: 'res', focus: ['eq', 'res'], pause: 0.5 }
      ] },

      /* 19. Flip test (predict then check) */
      { id: 'inswing', scene: 'flip', draw: flipScene, beats: [
        { say: 'Flip the shiny half down and point the seam up.', show: ['ball', 'air'], focus: 'ball', set: { flp: { to: 1, over: 1.0 } }, cam: 'wide' },
        { say: 'Which way will it swing now?', focus: 'ball', pause: 1.3 },
        { say: 'Rough clings on top, so it swings up.', show: 'arr', focus: ['air', 'arr'], set: { side: { to: -1, over: 1.5 } }, pause: 0.4 }
      ] },

      /* 20-21. Where it breaks: reverse swing */
      { id: 'faster', scene: 'reverse', draw: reverseScene, beats: [
        { say: 'Keep the seam down on a faster, older ball.', show: ['ball', 'tun'], focus: ['ball', 'tun'], cam: 'wide' },
        { say: 'Near ' + words(fmt(V_ZERO_KMH, 0)) + ' kilometres an hour, both sides turn turbulent.', show: ['ax', 'plot'], focus: ['plot', 'tun'], set: { spd: { to: V_ZERO_KMH, over: 1.7, as: 'linear' } } },
        { say: 'Both break together, so swing drops to zero.', focus: ['plot', 'tun'], pause: 0.4 }
      ] },
      { id: 'revswing', scene: 'reverse', draw: reverseScene, beats: [
        { say: 'At ' + words(fmt(V_REV_KMH, 0)) + ' kilometres an hour, the rough layer stalls early.', focus: ['plot', 'tun'], set: { spd: { to: V_REV_KMH, over: 1.7, as: 'linear' } } },
        { say: 'Now shiny clings farther and swings the ball.', focus: ['plot', 'tun'], pause: 0.3 },
        { say: 'The books call that flip reverse swing.', show: 'trev', focus: ['tun', 'trev'], pause: 0.5 }
      ] },

      /* 22-23. Bring it home + closing card */
      { id: 'home', scene: 'home', draw: homeScene, beats: [
        { say: 'One rule explains both curves down the pitch.', show: 'conv', focus: 'conv', set: { u1: { to: 1, over: 1.3, as: 'in' } }, cam: 'wide' },
        { say: 'Conventional bends toward rough; reverse flips toward shiny.', show: 'rev', focus: ['conv', 'rev'], set: { u2: { to: 1, over: 1.2, as: 'in' } } },
        { say: 'A cricket ball always swings toward clinging air.', show: 'note', focus: 'note', pause: 0.6 }
      ] },
      { id: 'end', card: true, say: 'A ball always swings toward clinging air.', draw: card(['Swings toward', 'clinging air']) }
    ]
  });
})();
