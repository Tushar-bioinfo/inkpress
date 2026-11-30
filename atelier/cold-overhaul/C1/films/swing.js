/* swing — How a cricket ball swings (adv).

question:  Why does a cricket ball bend sideways in the air when nobody spins it sideways?
hook:      the raised, stitched seam, tilted a little, on a ball with one polished half and one worn half
wrong:     "the shiny half is slippery, so the ball slides toward the shiny side": the dashed guess bends to the
           shiny side, the real flight bends the other way, toward the seam and the rough half
toy:       ball 160 g at 36 m/s (about 130 km/h) over 18 m: 0.5 s of flight. Side push 0.64 N, so
           a = 0.64 / 0.16 = 4 m/s2 and drift d = 1/2 a t^2 = 1/2 x 4 x 0.25 = 0.5 m (50 cm)
           smooth skin lets go 85 deg round from the front, churned skin 120 deg
picture:   the ball from above, seam tilted, air streaming round it, the wake bent to the shiny side
chain:     air meets the ball (streaks part at the front) -> drags a thin skin (lens: slow streaks by the wall)
           -> the seam trips the skin on one side (lens on the seam: smooth sheets break into churn)
           -> the churned skin clings longer (lens: smooth peels at 85, churned still on; separation dot slides
           round to 120) -> the wake tilts to the shiny side (eddies swing down) -> the ball throws air that way
           (air arrow along the wake) -> the air pushes the ball the other way (force arrow, ball rises)
           -> the ball curves toward the seam (top view, ball rides its path, trail stays)
moments:   ball: the seam turns twenty degrees; world: the real flight bends away from the guess;
           air: the tilt slides the top separation point round and the wake swings down; skin: smooth sheets
           peel off, churned ones cling; push: the arrow and the ball rise; maths: d counts up to 0.5 m;
           test: the mirrored ball bends down; fast: the wake flips up
terms:     boundary layer (the slow skin of air), laminar (smooth sheets), turbulent (churned),
           separation point (where it lets go), reverse swing (the push flipped at high speed)
breaks:    at about 40 m/s (144 km/h) with an old ball the shiny side's skin churns too and the seam side lets go
           first: the wake tips the other way and the ball swings toward the shiny side (reverse swing)
remember:  The seam trips the air on one side so it clings longer; the air is flung the other way and the ball
           moves toward the seam.

anatomy:  *raised seam (a ridge with rows of stitches); *polished half (smooth, glints); *worn half (scuffed);
          leather body (red); round outline; the seam's tilt to the line of flight (*20 deg)
medium:   air coming at the ball from its front (left; the ball flies left). Fast round the flanks, nearly still in
          the hair-thin skin at the surface, lets go at 85 deg where the skin is smooth, at 120 deg where it is
          churned; behind lies a slow, swirling wake, bent toward the side that let go first
scales:   wide: top view of the pitch, ball rides its curved path · close: the ball in its air stream ·
          micro: lenses on the skin (on the seam; on each side at the same angle)
doubts:   "clings to what?" -> skin scene, slow streaks at the wall (boundary layer);
          "why does the seam matter?" -> trip lens: smooth sheets hit the ridge and churn;
          "why does churned air cling longer?" -> top lens: fast air stirred down, the sheets stay on past 85;
          "why does a tilted wake push the ball?" -> push scene: air flung down, ball pushed up (thrown air);
          "how far does it move?" -> maths: d = 1/2 a t^2 = 0.5 m, the 50 cm from the pitch;
          "does the polish do nothing?" -> it keeps the far side smooth (laminar), so the two sides differ;
          "does it always go toward the seam?" -> fast scene: reverse swing
custom helpers (ADV section 5): ball() hero figure; skin() boundary-layer sheets, smooth or churned, with peel;
          airField() one field from tilt/fast; flight() constant side push, d = 1/2 a t^2 along the pitch.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, G = F.geo, K = F.kit;

  /* ---------------------------------------------------------------- toy numbers, computed */
  var M = 0.16, V = 36, DIST = 18, FORCE = 0.64;
  var T = DIST / V, A = FORCE / M, D = 0.5 * A * T * T, KMH = V * 3.6;
  var V_FAST = 40, KMH_FAST = V_FAST * 3.6;
  var SEAM = 20, LAM = 85, TURB = 120, REV_SHINY = 118, REV_SEAM = 100;
  function must(ok, msg) { if (!ok) throw new Error('swing film: ' + msg); }
  must(Math.abs(T - 0.5) < 1e-9 && Math.abs(A - 4) < 1e-9 && Math.abs(D - 0.5) < 1e-9, 'toy must give t 0.5, a 4, d 0.5');
  var S_T = fmt(T, 1), S_A = fmt(A, 0), S_D = fmt(D, 1), S_DCM = fmt(D * 100, 0), S_F = fmt(FORCE, 2), S_M = fmt(M, 2);
  var S_KMH = fmt(Math.round(KMH / 10) * 10, 0), S_KMHF = fmt(KMH_FAST, 0), S_G = fmt(M * 1000, 0);
  must(fmt(0.5 * A * Math.pow(Number(S_T), 2), 1) === S_D, 'shown drift matches the sum of the shown numbers');
  must(fmt(Number(S_F) / Number(S_M), 0) === S_A, 'shown a matches F / m');

  var RAD = Math.PI / 180;
  function lerp(a, b, k) { return a + (b - a) * k; }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function pt(p) { return Array.isArray(p) ? p : [p.x, p.y]; }
  function bx(x, y, w, h) { return G.box(x - w / 2, y - h / 2, w, h); }
  /* a point on a circle, `th` degrees round from the front (the left), on the low side (s = 1) or the top (s = -1) */
  function round(cx, cy, rr, th, s) { var ph = (180 + s * th) * RAD; return [cx + rr * Math.cos(ph), cy - rr * Math.sin(ph)]; }

  /* ---------------------------------------------------------------- helper: the ball (hero, drawn once)
     local units: radius 100, seam along the x axis; sd = 1 puts the polished half below the seam (local +y).
     Seen from above: a red leather disc, the raised seam a ridge across it with rows of stitches each side,
     the ridge pokes out of the outline where it crosses the rim. */
  function half(s, inset) {
    var p = [], a0 = Math.asin(inset / 100);
    for (var i = 0; i <= 40; i++) { var a = lerp(a0, Math.PI - a0, i / 40); p.push([100 * Math.cos(a), s * 100 * Math.sin(a)]); }
    return p;
  }
  function angd(a, b) { var d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); }
  var OUTLINE = (function () {
    var p = [];
    for (var i = 0; i < 120; i++) {
      var a = i / 120 * 2 * Math.PI;
      var rr = 100 + 3.4 * (Math.exp(-Math.pow(angd(a, 0) / 0.08, 2)) + Math.exp(-Math.pow(angd(a, Math.PI) / 0.08, 2)));
      p.push([rr * Math.cos(a), rr * Math.sin(a)]);
    }
    return p;
  })();
  function ball(S, pose, o) {
    var L = F.look; o = o || {}; var sd = o.side || 1;
    return L.figure(S, 'ball', pose, function (P) {
      var body = P(OUTLINE);
      L.path(S, body, { fill: 'a1', stroke: false, closed: true, seed: 'ball' });
      L.within(S, body, function () {
        L.poly(S, P([[-120, -7], [120, -7], [120, 7], [-120, 7]]), { color: 'a2', seed: 'seam' });
        [-12, 12].forEach(function (yy) {
          L.along(S, P([[-104, yy], [104, yy]]), { pitch: P.len(9), mark: 'slant', len: P.len(7), w: P.len(2.4), color: 'paper' });
        });
        if (P.k > 1) [-21, 21].forEach(function (yy) {
          L.along(S, P([[-104, yy], [104, yy]]), { pitch: P.len(9), mark: 'tick', len: P.len(5), w: P.len(2), color: 'paper' });
        });
        if (P.k > 0.6 && !o.allShiny) L.texture(S, P(half(-sd, 32)), 'scuff', { n: 10, size: P.len(12), color: 'paper' });
      });
      L.shade(S, body, { light: 135 });
      L.shine(S, P(half(sd, 30)), { light: 135, kind: 'glint', size: 0.22 });
      if (o.allShiny) L.shine(S, P(half(-sd, 30)), { light: 135, kind: 'glint' });
    });
  }

  /* ---------------------------------------------------------------- helper: the air round the ball
     one field from the scene's numbers: tilt turns the seam, so the seam side (top) clings from 85 to 120 deg;
     fast (reverse swing) lets the shiny side cling to 118 and the seam side let go at 100. leave = [low, top]. */
  function leaves(tilt, fast) {
    var top = lerp(LAM, TURB, tilt), low = LAM;
    return [lerp(low, REV_SHINY, fast), lerp(top, REV_SEAM, fast)];
  }
  function airField(cx, cy, r, lv) {
    return K.field({ wind: [380, 0], body: { x: cx, y: cy, r: r, skin: 20, leave: lv } });
  }

  /* ---------------------------------------------------------------- helper: the skin (boundary layer) in a lens
     n sheets at heights up to `thick` px off the leather, from angle `from` to `upTo`; slow near the wall.
     laminar: straight speed profile, sheets lift off after `sep` when peel > 0.
     churned (from `churnAt` on, by `churn` 0..1): a full profile (fast air stirred down), rough travelling waves. */
  function skin(S, Z, o, t) {
    var L = F.look, n = 4, U = 380;
    for (var i = 0; i < n; i++) {
      var h = (i + 1) / n, off = 3 + h * o.thick, clean = [], rough = [];
      var end = o.upTo;
      for (var th = o.from; th <= end + 0.01; th += 1.5) {
        var lift = 0;
        if (o.sep != null && th > o.sep) lift = Math.pow((th - o.sep) / 9, 2) * 4 * h + (th - o.sep) * 0.9;
        var bump = 4 * Math.exp(-Math.pow((th - (o.seamAt || -99)) / 5, 2));
        var p = round(o.cx, o.cy, o.r + off + lift + bump, th, o.s);
        if (o.churnAt != null && th >= o.churnAt) rough.push(p); else clean.push(p);
      }
      if (o.sep != null && o.peel != null) {
        /* the lifted tail grows with peel */
        var keep = clean.filter(function (q, k) { var th = o.from + 1.5 * k; return th <= o.sep + (end - o.sep) * o.peel; });
        clean = keep;
      }
      var vLam = U * (0.12 + 0.75 * h), vTurb = U * (0.45 + 0.45 * Math.sqrt(h));
      if (clean.length > 1) L.flow(S, [clean], { t: t, speed: vLam, w: 8, via: Z });
      if (rough.length > 1) {
        var k = o.churn == null ? 1 : o.churn;
        var wv = K.wave(rough, { amp: 0.4 + 2.2 * k, len: 9, t: t, speed: 60, rough: k });
        L.flow(S, [wv], { t: t, speed: lerp(vLam, vTurb, k), w: 8, via: Z });
      }
    }
  }

  /* ---------------------------------------------------------------- helper: the flight down the pitch (top view)
     constant side push: across = 1/2 a t^2, along the pitch at even speed, so across ~ u^2. Sideways drawn x5. */
  var PXM = 72, LAT = 5 * PXM, Y0 = 600, X_REL = 1600, X_BAT = X_REL - DIST * PXM, X_STUMPS = 236;
  var X_BSTUMPS = X_STUMPS + 20.12 * PXM, DRIFT_PX = D * LAT;
  function flight(u, sd) { return [lerp(X_REL, X_BAT, u), Y0 - sd * DRIFT_PX * u * u]; }

  /* ---------------------------------------------------------------- scenes */
  function ballScene(S, c) {
    var L = F.look, tilt = c.v('tilt', 0), CX = 960, CY = 540, R = 330;
    var turn = -SEAM * tilt;
    c.part('tiltang', function (q) {
      L.line(S, CX - R - 30, CY, CX - R - 230, CY, { w: 'guide' });
      var e = round(CX, CY, 1, SEAM * tilt, -1), dx = e[0] - CX, dy = e[1] - CY;
      L.line(S, CX + dx * (R + 30), CY + dy * (R + 30), CX + dx * (R + 230), CY + dy * (R + 230), { color: 'a2', w: 'data' });
      if (tilt > 0.05) L.arc(S, CX, CY, R + 170, 180 - SEAM * tilt, 180, { color: 'a1', w: 'data' });
      var lp = round(CX, CY, R + 300, SEAM * tilt / 2, -1);
      L.label(S, fmt(SEAM * tilt, 0) + '°', lp[0] - 40, lp[1], { caps: false, size: 64 });
    });
    ball(S, { x: CX, y: CY, k: R / 100, turn: turn });
    var seamEnd = round(CX, CY, R, SEAM * tilt, 1);
    c.part('n:seam', function () {
      var b = L.label(S, 'seam', 1560, 540, { size: 60 });
      L.link(S, b, bx(CX + R * Math.cos(-SEAM * tilt * RAD) + 10, CY - R * Math.sin(-SEAM * tilt * RAD), 20, 20));
    });
    c.part('n:shiny', function () {
      var b = L.label(S, 'shiny', 1560, 880, { size: 60 });
      var p = round(CX, CY, R * 0.85, 120, 1);
      L.link(S, b, bx(p[0], p[1], 20, 20));
    });
    c.part('n:rough', function () {
      var b = L.label(S, 'rough', 1560, 200, { size: 60 });
      var p = round(CX, CY, R * 0.85, 130, -1);
      L.link(S, b, bx(p[0], p[1], 20, 20));
    });
  }

  function world(sd) {
    return function (S, c) {
      var L = F.look, u = c.v('fly', 0);
      c.part('pitch', function () {
        [X_STUMPS, X_BSTUMPS].forEach(function (x, j) {
          [-1, 0, 1].forEach(function (k) { L.disc(S, x, Y0 + k * 0.095 * LAT, 13, { color: 'a2' }); });
          if (j) L.line(S, x - 1.22 * PXM, Y0 - 56, x - 1.22 * PXM, Y0 + 56, { w: 'thin' });
        });
        L.tag(S, 'sideways ×5', 1480, 940);
      });
      c.part('aim', function () { L.line(S, X_REL - 40, Y0, X_STUMPS + 30, Y0, { w: 'guide' }); });
      c.part('guess', function (q) {
        var pts = []; for (var k = 0; k <= 40 * q; k++) pts.push(flight(k / 40, -sd));
        if (pts.length > 1) L.along(S, pts, { pitch: 30, mark: 'dash', len: 16, w: 6, color: 'a1' });
        var e = flight(1, -sd);
        if (q > 0.95) L.tag(S, 'guess', e[0] + 40, e[1] + sd * 90);
      }, { dur: 1.4 });
      c.part('ball', function () {
        var tr = K.trail(function (v) { return flight(v, sd); }, u, 48);
        if (u > 0.01) L.path(S, tr, { color: 'a2', w: 'data' });
        var p = flight(u, sd);
        ball(S, { x: p[0], y: p[1], k: 0.36, turn: -sd * SEAM }, { side: sd });
      });
      c.part('drift', function () {
        var e = flight(1, sd);
        L.dim(S, X_BAT, Y0, X_BAT, e[1], S_DCM + ' cm', { side: sd, off: 30 });
      });
    };
  }

  function airScene(o) {
    return function (S, c) {
      var L = F.look, CX = 720, R = 170;
      var tilt = c.v('tilt', o.tilt), fast = c.v('fast', 0), rise = c.v('rise', 0);
      var lv = leaves(tilt, fast), push = lv[1] > lv[0] ? -1 : 1;     /* -1 = up */
      var CY = 540 + push * 50 * rise;
      var f = airField(CX, CY, R, lv), b0 = f.bodies[0];
      var lines = K.streams(f, K.rake(-200, 360, -200, 720, 12), { n: 420 });
      c.part('flow', function () { L.flow(S, lines, { t: c.now }); });
      c.part('wake', function () { L.eddies(S, b0.trail.slice(0, 28), { t: c.now, n: 5, r: [16, 56] }); });
      ball(S, { x: CX, y: CY, k: R / 100, turn: -SEAM * tilt });
      c.part('sep:low', function () { var p = pt(b0.sa); L.disc(S, p[0], p[1], 20, { color: 'a2' }); });
      c.part('sep:top', function () { var p = pt(b0.sb); L.disc(S, p[0], p[1], 20, { color: 'a2' }); });
      c.part('ang:low', function (q) {
        L.line(S, CX - R - 120, CY, CX, CY, { w: 'guide' });
        L.arc(S, CX, CY, R + 70, 180, 180 + lv[0] * q, { color: 'a1', w: 'data' });
        var lp = round(CX, CY, R + 170, lv[0] / 2, 1);
        L.label(S, fmt(lv[0], 0) + '°', lp[0] - 40, lp[1] + 40, { caps: false, size: 64 });
      });
      c.part('ang:top', function (q) {
        L.line(S, CX - R - 120, CY, CX, CY, { w: 'guide' });
        L.arc(S, CX, CY, R + 70, 180 - lv[1] * q, 180, { color: 'a1', w: 'data' });
        var lp = round(CX, CY, R + 170, lv[1] / 2, -1);
        L.label(S, fmt(lv[1], 0) + '°', lp[0] - 40, lp[1] - 40, { caps: false, size: 64 });
      });
      c.part('push:air', function (q) {
        var tr = b0.trail, a = pt(tr[Math.min(4, tr.length - 1)]), z = pt(tr[Math.min(18, tr.length - 1)]);
        L.arrow(S, a[0], a[1], lerp(a[0], z[0], q), lerp(a[1], z[1], q), { color: 'a2', w: 10 });
      });
      c.part('push:ball', function (q) {
        var y0 = CY + push * (R + 40);
        L.arrow(S, CX, y0, CX, y0 + push * 190 * q, { color: 'a1', w: 14 });
      });
      c.part('term:sep', function () {
        var b = L.term(S, 'separation point', 1240, 150);
        var p = pt(b0.sb); L.link(S, b, bx(p[0], p[1], 40, 40));
      });
      c.part('kmh', function () { L.num(S, S_KMHF + ' km/h', 1400, 960, { size: 100 }); });
      c.part('term:rev', function () { L.term(S, 'reverse swing', 1360, 960); });
    };
  }

  var SK = { cx: 430, cy: 540, r: 140 };
  function skinScene(S, c) {
    var L = F.look, pl = c.v('peelLow', 0), pt2 = c.v('peelTop', 0), tr = c.v('trip', 0);
    var lv = [LAM, lerp(LAM, TURB, pt2)];
    var pose = { x: SK.cx, y: SK.cy, k: SK.r / 100, turn: -SEAM };
    var f = airField(SK.cx, SK.cy, SK.r, [LAM, TURB]);
    var lines = K.streams(f, K.rake(-200, 400, -200, 680, 9), { n: 300, box: G.box(-200, 0, 1100, 1080) });
    c.part('flow', function () { L.flow(S, lines, { t: c.now }); });
    ball(S, pose);
    function lens(spot, to, draw) {
      return L.lens(S, { at: spot, r: 46, to: to, R: 220 }, function (Z) {
        ball(S, Z.pose(pose));
        L.flow(S, lines, { t: c.now, via: Z });
        draw(Z);
      });
    }
    var base = { cx: SK.cx, cy: SK.cy, r: SK.r, thick: 18 };
    function o2(extra) { var o = {}; for (var k in base) o[k] = base[k]; for (k in extra) o[k] = extra[k]; return o; }
    c.part('lens:low', function () {
      lens(round(SK.cx, SK.cy, SK.r + 8, 95, 1), [1170, 800], function (Z) {
        skin(S, Z, o2({ s: 1, from: 60, upTo: 130, sep: LAM, peel: pl }), c.now);
      });
    });
    c.part('lens:trip', function () {
      lens(round(SK.cx, SK.cy, SK.r + 8, SEAM, -1), [1170, 290], function (Z) {
        skin(S, Z, o2({ s: -1, from: 0, upTo: 45, seamAt: SEAM, churnAt: SEAM, churn: tr }), c.now);
      });
    });
    c.part('lens:top', function () {
      lens(round(SK.cx, SK.cy, SK.r + 8, 95, -1), [1170, 290], function (Z) {
        skin(S, Z, o2({ s: -1, from: 60, upTo: lerp(LAM, 130, pt2), churnAt: 0 }), c.now);
      });
    });
    c.part('term:bl', function () { L.term(S, 'boundary layer', SK.cx, 930); });
    c.part('term:lam', function () { L.term(S, 'laminar', 1610, 800); });
    c.part('term:turb', function () { L.term(S, 'turbulent', 1610, 290); });
  }

  function accelScene(S, c) {
    var L = F.look;
    var row = L.eqRow(S, ['a', '=', 'F', '/', 'm'], 960, 400, { size: 150, gap: 190 });
    function under(k, num, name) {
      var b = row[k].box;
      L.num(S, num, b.cx, b.b + 120, { size: 110 });
      L.label(S, name, b.cx, b.b + 250, { size: 48 });
    }
    c.part('e:a', function () { row[0].draw(); under(0, S_A + ' m/s²', 'acceleration'); });
    c.part('e:eq', function () { row[1].draw(); row[3].draw(); });
    c.part('e:F', function () { row[2].draw(); under(2, S_F + ' N', 'push'); });
    c.part('e:m', function () { row[4].draw(); under(4, S_M + ' kg', 'mass'); });
  }

  function driftScene(S, c) {
    var L = F.look, n = c.v('count', 0);
    var row = L.eqRow(S, ['d', '=', '\\tfrac{1}{2}', 'a', 't^2'], 960, 400, { size: 150, gap: 210 });
    function under(k, num, name) {
      var b = row[k].box;
      L.num(S, num, b.cx, b.b + 120, { size: 110 });
      L.label(S, name, b.cx, b.b + 250, { size: 48 });
    }
    c.part('d:d', function () { row[0].draw(); under(0, fmt(D * n, 1) + ' m', 'drift'); });
    c.part('d:eq', function () { row[1].draw(); });
    c.part('d:half', function () { row[2].draw(); });
    c.part('d:a', function () { row[3].draw(); under(3, S_A, 'acceleration'); });
    c.part('d:t', function () { row[4].draw(); under(4, S_T + ' s', 'time'); });
  }

  var film = { id: 'swing', name: 'How a cricket ball swings', voice: 'af_heart', shots: [] };

  film.shots = [
    { id: 'title', card: true, say: 'How does a cricket ball bend through the air?', draw: function (S) { F.look.card(S, ['Why does', 'it swing?']); } },

    /* ball: the hero, close */
    { id: 'ball', scene: 'ball', draw: ballScene, beats: [
      { say: 'Seen from above, a cricket ball has a raised seam.', show: 'n:seam', focus: 'n:seam', cam: 'wide' },
      { say: 'The bowler rubs one half until it shines.', show: 'n:shiny', focus: 'n:shiny' },
      { say: 'The other half is left to scuff and wear.', show: 'n:rough', focus: 'n:rough' } ] },
    { id: 'tilt', scene: 'ball', draw: ballScene, beats: [
      { say: 'Then the ball goes with the seam turned a little,', hide: 'n', set: { tilt: { to: 1, over: 1.8 } }, show: 'tiltang', focus: 'tiltang' },
      { say: 'about ' + words(fmt(SEAM, 0)) + ' degrees off the dashed line.', focus: 'tiltang', pause: 0.5 } ] },

    /* world: the flight, and the wrong guess */
    { id: 'pitch', scene: 'world', draw: world(1), beats: [
      { say: 'Now bowl it down the pitch, seen from above.', show: ['pitch', 'ball'], focus: 'ball', cam: { on: 'ball', z: 2.6 } },
      { say: 'It is aimed straight at the stumps.', show: 'aim', focus: 'aim', cam: 'wide' },
      { say: 'A fair guess: the slippery shiny side leads it,', show: 'guess', focus: 'guess' },
      { say: 'so it should end up on the shiny side.', focus: 'guess' } ] },
    { id: 'fly', scene: 'world', draw: world(1), beats: [
      { say: 'But watch: it bends the other way, toward the seam.', set: { fly: { to: 1, over: 2.6, as: 'linear' } }, focus: 'ball' },
      { say: 'It arrives ' + words(S_DCM) + ' centimetres off its aim.', show: 'drift', focus: 'drift', pause: 0.6 },
      { say: 'Nobody spun it sideways. So what pushed it?', hide: 'guess', focus: 'ball', pause: 0.8 } ] },

    /* air: the ball in its stream */
    { id: 'air', scene: 'air', draw: airScene({ tilt: 0 }), beats: [
      { say: 'Ride along with the ball, and the air rushes past.', show: 'flow', focus: 'flow', cam: 'wide' },
      { say: 'With the seam straight, both sides let go at the same place.', show: 'sep', focus: 'sep' },
      { say: 'The wake trails straight behind, so nothing pushes sideways.', show: 'wake', focus: 'wake' } ] },
    { id: 'turn', scene: 'air', draw: airScene({ tilt: 0 }), beats: [
      { say: 'Now turn the seam, the way the bowler did.', set: { tilt: { to: 1, over: 2.2 } }, focus: ['sep', 'wake'] },
      { say: 'On the seam side the air clings on, far round the back.', focus: 'sep:top', cam: { on: 'sep:top', z: 1.5 } },
      { say: 'The books call that spot the separation point.', show: 'term:sep', focus: ['sep:top', 'term:sep'], cam: 'wide', pause: 0.5 } ] },

    /* skin: lenses on the boundary layer */
    { id: 'skin', scene: 'skin', draw: skinScene, beats: [
      { say: 'Clings with what? Go right down to the leather.', show: 'flow', focus: 'flow', cam: 'wide' },
      { say: 'The air touching it is dragged almost still, in a hair-thin skin.', hide: 'flow', show: 'lens:low', focus: 'lens:low' },
      { say: 'The books call it the boundary layer.', show: 'term:bl', focus: ['lens:low', 'term:bl'] } ] },
    { id: 'smooth', scene: 'skin', draw: skinScene, beats: [
      { say: 'On the shiny side it slides in smooth sheets,', hide: 'term:bl', focus: 'lens:low' },
      { say: 'a laminar layer.', show: 'term:lam', focus: ['lens:low', 'term:lam'] },
      { say: 'Smooth sheets run out of push and peel off early.', set: { peelLow: { to: 1, over: 2 } }, focus: 'lens:low', pause: 0.4 } ] },
    { id: 'trip', scene: 'skin', draw: skinScene, beats: [
      { say: 'On the other side the sheets meet the seam.', show: 'lens:trip', focus: 'lens:trip' },
      { say: 'The ridge trips them, and they break into a churn.', set: { trip: { to: 1, over: 2 } }, focus: 'lens:trip' },
      { say: 'Churned air is called turbulent.', show: 'term:turb', focus: ['lens:trip', 'term:turb'] } ] },
    { id: 'cling', scene: 'skin', draw: skinScene, beats: [
      { say: 'Further round, the churn stirs fast air down into the skin,', hide: ['lens:trip', 'term'], show: 'lens:top', focus: 'lens:top' },
      { say: 'so it keeps going, where the smooth skin let go.', set: { peelTop: { to: 1, over: 2 } }, focus: ['lens:top', 'lens:low'], pause: 0.5 } ] },

    /* push: measure, then the push */
    { id: 'angles', scene: 'push', draw: airScene({ tilt: 1 }), beats: [
      { say: 'Now measure where each side lets go.', show: 'sep', focus: 'sep', cam: 'wide' },
      { say: 'The smooth side lets go ' + words(fmt(LAM, 0)) + ' degrees round from the front.', show: 'ang:low', focus: 'ang:low' },
      { say: 'The churned side holds on to ' + words(fmt(TURB, 0)) + '.', show: 'ang:top', focus: 'ang:top', pause: 0.5 } ] },
    { id: 'push', scene: 'push', draw: airScene({ tilt: 1 }), beats: [
      { say: 'So the wake leaves the ball tipped downward.', hide: 'ang', show: ['flow', 'wake'], focus: 'wake' },
      { say: 'The ball flings that air down,', show: 'push:air', focus: 'push:air' },
      { say: 'and the air pushes the ball up, toward the seam.', show: 'push:ball', set: { rise: { to: 1, over: 1.6, after: 0.3 } }, focus: 'push:ball', pause: 0.6 } ] },

    /* maths: how far */
    { id: 'accel', scene: 'accel', draw: accelScene, beats: [
      { say: 'The push is small, about ' + words(S_F) + ' newtons.', show: 'e:F', focus: 'e:F', cam: 'wide' },
      { say: 'The ball has a mass of ' + words(S_M) + ' kilograms.', show: 'e:m', focus: 'e:m' },
      { say: 'Push over mass: it gains ' + words(S_A) + ' metres per second, each second.', show: ['e:a', 'e:eq'], focus: 'e:a', pause: 0.5 } ] },
    { id: 'drift', scene: 'drift', draw: driftScene, beats: [
      { say: 'The flight down the pitch takes ' + words(S_T) + ' seconds.', show: 'd:t', focus: 'd:t', cam: 'wide' },
      { say: 'The drift is half the acceleration, times the time squared.', show: ['d:half', 'd:a', 'd:eq'], focus: ['d:half', 'd:a'] },
      { say: 'Half of ' + words(S_A) + ', times ' + words(S_T) + ' squared, is ' + words(S_D) + ' metres:', show: 'd:d', set: { count: { to: 1, over: 1.6 } }, focus: 'd:d' },
      { say: 'the ' + words(S_DCM) + ' centimetres we saw on the pitch.', focus: 'd:d', pause: 0.6 } ] },

    /* test: predict, then check */
    { id: 'predict', scene: 'test', draw: world(-1), min: 6, beats: [
      { say: 'Now hold the ball the other way round.', show: ['pitch', 'ball'], focus: 'ball', cam: { on: 'ball', z: 2.6 } },
      { say: 'The seam points down. Which way will it bend?', show: 'aim', focus: 'ball', cam: 'wide', pause: 2.2 } ] },
    { id: 'check', scene: 'test', draw: world(-1), beats: [
      { say: 'Toward the seam again, the other way.', set: { fly: { to: 1, over: 2.6, as: 'linear' } }, focus: 'ball', pause: 0.6 } ] },

    /* break: reverse swing */
    { id: 'fast', scene: 'fast', draw: airScene({ tilt: 1 }), beats: [
      { say: 'The rule breaks when the ball goes very fast.', show: ['flow', 'wake'], focus: 'wake', cam: 'wide' },
      { say: 'Near ' + words(S_KMHF) + ' kilometres an hour, the shiny side churns too,', show: ['kmh', 'sep'], set: { fast: { to: 1, over: 2.4 } }, focus: ['kmh', 'sep:low'] },
      { say: 'and the seam side now lets go first.', focus: 'sep:top' } ] },
    { id: 'reverse', scene: 'fast', draw: airScene({ tilt: 1 }), beats: [
      { say: 'The wake tips up, and the push flips over.', show: 'push:ball', focus: ['wake', 'push:ball'], cam: 'wide' },
      { say: 'The books call this reverse swing.', hide: 'kmh', show: 'term:rev', focus: ['push:ball', 'term:rev'], pause: 0.6 } ] },

    /* home */
    { id: 'home', scene: 'home', draw: world(1), beats: [
      { say: 'So the seam trips the air on one side.', show: ['pitch', 'ball'], focus: 'ball', cam: { on: 'ball', z: 2.6 } },
      { say: 'That side clings, and flings the air away,', show: 'aim', set: { fly: { to: 1, over: 4.2, as: 'linear' } }, focus: 'ball', cam: 'wide' },
      { say: 'so the ball swings toward the seam.', focus: 'ball', pause: 0.8 } ] },
    { id: 'end', card: true, say: 'That is how a cricket ball swings.', draw: function (S) { F.look.card(S, ['The seam', 'steers it']); } }
  ];

  F.film(film);
})();
