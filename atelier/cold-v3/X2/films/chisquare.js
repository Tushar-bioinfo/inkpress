/* chisquare — "Is this die loaded?" (Chi-square goodness-of-fit test).

   question:  You roll a die sixty times and get twenty sixes — is it loaded, or just lucky?
   hook:      A polished ivory six-sided die rolls onto six again and again; inside its one-pip wall may sit a hidden metal slug.
   wrong:     Sum the raw gaps from expected (five, two, one, two below ten; ten above ten): minuses and pluses cancel to zero.
   toy:       Sixty rolls of a suspect die [5, 8, 9, 8, 10, 20] vs fair expected count E = 10 per face (chi2 = 13.4, df = 5, p = 0.02); compared against a fair die [12, 9, 7, 14, 10, 8] (chi2 = 3.4, p = 0.64).
   picture:   A six-sided die whose hidden weight shows in a cutaway lens, and six face gaps squared and divided by expected count.
   chain:     roll -> count per face (O) -> subtract expected (O - E) -> square so signs stop cancelling (O - E)^2 -> divide by E to scale the surprise (O - E)^2 / E -> add all six into chi2 -> drop onto the fair-die curve to read p.
   moments:   hook: die tumbles along a bounce trail onto 6 then tilts to 1 + cutaway lens · counts: 60 tiles drop into 6 face columns · cancel: negative bars stack and collapse to 0 · square: squares grow out of gaps · scale: identical 100 squares morph onto E=10 tower vs E=100 sliver · chi2: scaled bars stack into chi2=13.4 · df: 5 counts lock the 6th · null: 5000 simulated runs fill histogram + 13.4 drops into tail · brk: smooth curve shatters at N=6 (E=1) · home: cutaway reveals solid weighted slug.
   terms:     expected count (E, fair average per category) · chi-square (chi2, total scaled squared surprise) · degrees of freedom (df, counts free to vary) · p-value (p, how often a fair die hits this far out)
   breaks:    Shrink sample size from N = 60 (E = 10) to N = 6 (E = 1): discrete counts jump in coarse steps and shatter the smooth curve (rule: E >= 5).
   remember:  Chi-square adds up each squared surprise divided by what you expected; if that total sits far in the fair tail, blame the die, not luck.

   anatomy:   1. *Ivory body with chamfered edges · 2. *Six faces (opposite pairs sum to 7: 6-1, 2-5, 3-4) · 3. *Drilled concave pips · 4. *Heavy hidden metal slug tucked inside the 1-pip wall · 5. Center-of-mass shifted toward face 1 · 6. Outer edge bevels.
   medium:    Tumbling die along table bounce trajectory (K.hop + K.trail) and rolling 60 discrete roll outcomes into face buckets, then 5000 fair 60-roll trials populating the null distribution.
   scales:    wide (die tumbling onto table) · close (6 face buckets & cutaway lens) · micro (inside wall showing slug pulling center of mass toward face 1).
   doubts:    "Why square instead of adding?" -> cancel scene collapses gaps to 0 · "Why divide by E?" -> scale scene reshapes identical 100-squares on E=10 vs E=100 · "Why df = 5 not 6?" -> df scene locks 6th slot from total 60 · "Why p = 0.02?" -> null scene builds 5000 fair runs and shades >= 13.4 · "When does it fail?" -> brk scene compares N=60 vs exact discrete N=6.
*/
(function () {
  var F = Fable, Geo = F.geo, K = F.kit, fmt = K.fmt, words = K.words, E = F.filmEase;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  function must(ok, msg) { if (!ok) throw new Error('chisquare: ' + msg); }
  function w0(v) { return words(fmt(v, 0)); }
  function w1(v) { return words(fmt(v, 1)); }
  function w2(v) { return words(fmt(v, 2)); }
  function Cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function lag(c, name, delay, dur) { var s = c.since(name); return s < 0 ? 1 : E(clamp((s - delay) / dur, 0, 1)); }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  /* ---------------------------------------------------------------- @harvest generic statistical helpers */

  /* @harvest chi2Dist: exact chi-square PDF and CDF for any degrees of freedom df > 0 */
  function chi2Dist(df) {
    function logGamma(z) {
      var p = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
        12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
      var t = z - 1, a = 0.99999999999980993;
      for (var i = 0; i < p.length; i++) a += p[i] / (t + i + 1);
      var w = t + p.length - 0.5;
      return 0.5 * Math.log(2 * Math.PI) + (t + 0.5) * Math.log(w) - w + Math.log(a);
    }
    var h = df / 2, c0 = -h * Math.log(2) - logGamma(h);
    function pdf(x) { return x <= 0 ? 0 : Math.exp((h - 1) * Math.log(x) - x / 2 + c0); }
    function cdf(x) {
      if (x <= 0) return 0;
      var n = 400, dx = x / n, s = pdf(1e-9) + pdf(x);
      for (var i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * pdf(i * dx);
      return Math.min(1, s * dx / 3);
    }
    return { pdf: pdf, cdf: cdf };
  }

  /* @harvest histogramBins: bin numeric samples over [x0, x1] into { x0, x1, cx, count, freq, density } */
  function histogramBins(vals, x0, x1, width) {
    var nb = Math.max(1, Math.round((x1 - x0) / width)), n = vals.length || 1, out = [];
    for (var i = 0; i < nb; i++) out.push({ x0: x0 + i * width, x1: x0 + (i + 1) * width, cx: x0 + (i + 0.5) * width, count: 0, freq: 0, density: 0 });
    vals.forEach(function (v) {
      if (v < x0 || v > x1) return;
      var idx = Math.min(nb - 1, Math.floor((v - x0) / width));
      out[idx].count++;
    });
    out.forEach(function (b) { b.freq = b.count / n; b.density = b.freq / width; });
    return out;
  }

  /* ---------------------------------------------------------------- computed toy data & distributions */
  var CHI5 = chi2Dist(5);
  function chiStats(obs) {
    var n = sum(obs), k = obs.length, df = k - 1, ex = n / k;
    var gaps = obs.map(function (o) { return o - ex; });
    var sq = gaps.map(function (g) { return g * g; });
    var terms = sq.map(function (s) { return s / ex; });
    var chi2 = sum(terms);
    return { obs: obs, n: n, k: k, df: df, E: ex, gaps: gaps, sq: sq, terms: terms, chi2: chi2, p: 1 - CHI5.cdf(chi2), sumGaps: sum(gaps) };
  }

  var LOADED = chiStats([5, 8, 9, 8, 10, 20]);
  var FAIR = chiStats([12, 9, 7, 14, 10, 8]);
  must(LOADED.n === 60 && LOADED.E === 10 && LOADED.sumGaps === 0 && Math.abs(LOADED.chi2 - 13.4) < 1e-9, 'loaded toy');
  must(FAIR.n === 60 && FAIR.E === 10 && Math.abs(FAIR.chi2 - 3.4) < 1e-9, 'fair toy');

  /* bisection for 5% critical value on chi2(df=5) */
  var CRIT_05 = (function () {
    var lo = 0, hi = 25;
    for (var i = 0; i < 40; i++) { var m = (lo + hi) / 2; if (CHI5.cdf(m) < 0.95) lo = m; else hi = m; }
    return (lo + hi) / 2;
  })();
  must(Math.abs(CRIT_05 - 11.0705) < 0.005, '5% critical value');

  /* deterministic PRNG (Mulberry32) for 60 die rolls and 5000 simulated fair trials */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* 60 rolls matching LOADED totals [5, 8, 9, 8, 10, 20] in deterministic arrival order */
  var ROLL_SEQ = (function () {
    var seq = [];
    LOADED.obs.forEach(function (cnt, f) { for (var j = 0; j < cnt; j++) seq.push(f); });
    var rng = mulberry32(4207);
    for (var i = seq.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), tmp = seq[i]; seq[i] = seq[j]; seq[j] = tmp; }
    return seq;
  })();
  var ROLL_STACK = (function () {
    var h = [0, 0, 0, 0, 0, 0];
    return ROLL_SEQ.map(function (f, idx) { var slot = h[f]; h[f]++; return { face: f, slot: slot, idx: idx }; });
  })();

  /* 5000 simulated fair 60-roll trials -> 30 histogram bins over [0, 20.1] (bin 20 starts at exact 13.4!) */
  var BIN_W = 0.67, X_MAX = 20.1;
  var NULL_BINS = (function () {
    var rng = mulberry32(202605), vals = [], ex = 10;
    for (var t = 0; t < 5000; t++) {
      var c = [0, 0, 0, 0, 0, 0];
      for (var r = 0; r < 60; r++) c[Math.floor(rng() * 6)]++;
      var s = 0; for (var f = 0; f < 6; f++) { var d = c[f] - ex; s += d * d / ex; }
      vals.push(s);
    }
    return histogramBins(vals, 0, X_MAX, BIN_W);
  })();
  must(Math.abs(NULL_BINS[20].x0 - LOADED.chi2) < 1e-9, 'bin 20 starts at exact 13.4');

  /* exact N=6 (E=1) discrete fair-die chi-square distribution across all 6^6 = 46,656 outcomes */
  var SMALL_BARS = (function () {
    var cnt = {}, tot = Math.pow(6, 6);
    for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) for (var c = 0; c < 6; c++)
      for (var d = 0; d < 6; d++) for (var e = 0; e < 6; e++) for (var f = 0; f < 6; f++) {
        var o = [0, 0, 0, 0, 0, 0]; o[a]++; o[b]++; o[c]++; o[d]++; o[e]++; o[f]++;
        var x2 = 0; for (var j = 0; j < 6; j++) x2 += (o[j] - 1) * (o[j] - 1);
        cnt[x2] = (cnt[x2] || 0) + 1;
      }
    return Object.keys(cnt).map(Number).sort(function (u, v) { return u - v; })
      .map(function (x2) { return { x: x2, prob: cnt[x2] / tot }; });
  })();

  /* scale-comparison numbers derived from face 6 gap (+10) */
  var BIG_GAP = LOADED.gaps[5], BIG_SQ = LOADED.sq[5];
  var E_SMALL = LOADED.E, E_BIG = 100;
  var SC_SMALL = BIG_SQ / E_SMALL, SC_BIG = BIG_SQ / E_BIG;
  must(BIG_GAP === 10 && BIG_SQ === 100 && SC_SMALL === 10 && SC_BIG === 1, 'scale example');

  /* ---------------------------------------------------------------- hero 3D die & mini 2D die faces */
  var PIPS = {
    1: [[0, 0]],
    2: [[-0.48, -0.48], [0.48, 0.48]],
    3: [[-0.48, -0.48], [0, 0], [0.48, 0.48]],
    4: [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]],
    5: [[-0.48, -0.48], [0.48, -0.48], [0, 0], [-0.48, 0.48], [0.48, 0.48]],
    6: [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0], [0.48, 0], [-0.48, 0.48], [0.48, 0.48]]
  };

  /* Probe cam3d coordinate & sign conventions once at startup */
  var PROBE0 = Geo.cam3d({ yaw: 0, pitch: 0, roll: 0, cx: 0, cy: 0, k: 1, persp: 0 });
  var UPY = PROBE0.project([0, 100, 0])[1] < 0 ? 1 : -1;
  var ZFRONT = PROBE0.splitDepth([[0, 0, 100], [0, 0, 100]], { at: 0, closed: false }).front.length > 0 ? 1 : -1;
  var DFRONT = PROBE0.project([0, 0, 100 * ZFRONT])[2] >= 0 ? 1 : -1;
  var PROBE_ANG = Geo.cam3d({ yaw: 34, pitch: 26, roll: 0, cx: 0, cy: 0, k: 1, persp: 0 });
  var PITCH_SIGN = PROBE_ANG.project([0, UPY * 100, 0])[2] * DFRONT > 0 ? 1 : -1;
  var YAW_SIGN = PROBE_ANG.project([100, 0, 0])[2] * DFRONT > 0 ? 1 : -1;

  function roundSquare2D(s, r, segs) {
    var pts = [], c = s - r;
    var corners = [[c, c, 0], [-c, c, Math.PI / 2], [-c, -c, Math.PI], [c, -c, 1.5 * Math.PI]];
    corners.forEach(function (co) {
      for (var i = 0; i <= segs; i++) {
        var a = co[2] + (Math.PI / 2) * (i / segs);
        pts.push([co[0] + r * Math.cos(a), co[1] + r * Math.sin(a)]);
      }
    });
    return pts;
  }
  function circle2D(cx, cy, rad, n) {
    var pts = [];
    for (var i = 0; i < n; i++) { var a = 2 * Math.PI * i / n; pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]); }
    return pts;
  }

  /* Six faces of a standard die: 6 top (+Y), 1 bottom (-Y), 2 front (+Z), 5 back (-Z), 3 right (+X), 4 left (-X) */
  var FACES = [
    { n: 6, c: [0, UPY, 0], u: [1, 0, 0], v: [0, 0, ZFRONT] },
    { n: 1, c: [0, -UPY, 0], u: [1, 0, 0], v: [0, 0, -ZFRONT] },
    { n: 2, c: [0, 0, ZFRONT], u: [1, 0, 0], v: [0, UPY, 0] },
    { n: 5, c: [0, 0, -ZFRONT], u: [-1, 0, 0], v: [0, UPY, 0] },
    { n: 3, c: [1, 0, 0], u: [0, 0, -ZFRONT], v: [0, UPY, 0] },
    { n: 4, c: [-1, 0, 0], u: [0, 0, ZFRONT], v: [0, UPY, 0] }
  ];
  var FACE_SQ = roundSquare2D(0.95, 0.19, 3);
  var PIP_C = circle2D(0, 0, 0.175, 16);
  var CUBE_CORNERS = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];

  /* 2D convex hull (Andrew monotone chain) for paper knockout behind 3D faces */
  function convexHull(pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], hi = [];
    p.forEach(function (pt) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pt) <= 0) lo.pop(); lo.push(pt); });
    for (var i = p.length - 1; i >= 0; i--) { var pt = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], pt) <= 0) hi.pop(); hi.push(pt); }
    lo.pop(); hi.pop();
    return lo.concat(hi);
  }

  /* Hero 3D die built inside L.figure; spin/flip/roll rotate in local 3D space before studio projection */
  function dieFigure(S, pose, opts) {
    var L = F.look;
    opts = opts || {};
    var R = 110;
    var cam = Geo.cam3d({ yaw: (opts.yaw != null ? opts.yaw : 34) * YAW_SIGN, pitch: (opts.pitch != null ? opts.pitch : 26) * PITCH_SIGN, roll: opts.roll || 0, cx: 0, cy: 0, k: 1, persp: 0 });
    var flipDeg = opts.flip || 0, spinDeg = opts.spin || 0, tiltDeg = opts.tilt || 0;
    var seed = opts.seed || 'die';

    function xform3(pt) {
      var p = pt;
      if (spinDeg) p = cam.rot(p, 'y', spinDeg);
      if (flipDeg) p = cam.rot(p, 'x', flipDeg);
      if (tiltDeg) p = cam.rot(p, 'z', tiltDeg);
      return cam.project([p[0] * R, p[1] * R, p[2] * R]);
    }
    function map3(pt) { var q = xform3(pt); return [q[0], q[1]]; }

    return L.figure(S, 'die', pose, function (P) {
      /* Paper knockout of outer cube hull so background lines/paper never bleed through ivory body */
      var hull = P(convexHull(CUBE_CORNERS.map(map3)));
      L.path(S, hull, { fill: 'paper', stroke: false, closed: true, wobble: 0, seed: seed + 'ko' });
      L.path(S, hull, { fill: { color: 'a2', tone: 0.14 }, stroke: false, closed: true, wobble: 0, seed: seed + 'bg' });

      var orig = xform3([0, 0, 0]);
      var vis = [];
      FACES.forEach(function (f) {
        var fc = xform3(f.c);
        var dx = fc[0] - orig[0], dy = fc[1] - orig[1], dz = (fc[2] - orig[2]) * DFRONT;
        var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        var nz = dz / len;
        if (nz <= 0.02) return;
        var nx = dx / len, ny = dy / len;
        /* Light from 135 deg (top-left): (-0.65, -0.65, +0.39) */
        var lit = clamp((-0.65 * nx - 0.65 * ny + 0.39 * nz + 0.5) / 1.4, 0, 1);
        vis.push({ f: f, nz: nz, lit: lit });
      });
      vis.sort(function (a, b) { return a.nz - b.nz; });

      vis.forEach(function (item) {
        var f = item.f, tone = 0.34 - 0.27 * item.lit;
        var poly = P(FACE_SQ.map(function (pt) {
          return map3([f.c[0] + f.u[0] * pt[0] + f.v[0] * pt[1], f.c[1] + f.u[1] * pt[0] + f.v[1] * pt[1], f.c[2] + f.u[2] * pt[0] + f.v[2] * pt[1]]);
        }));
        L.path(S, poly, { fill: 'paper', stroke: false, closed: true, wobble: 0, seed: seed + 'fp' + f.n });
        L.path(S, poly, { fill: { color: 'a2', tone: tone }, color: 'a2', w: P.len(1.8), closed: true, wobble: 0, cap: 'butt', lint: false, seed: seed + 'fb' + f.n });
        L.texture(S, poly, 'stipple', { color: 'a2', grade: 0.65, size: P.len(1.4), gap: P.len(13), seed: seed + 'st' + f.n });
        if (tone > 0.22 && P.k > 0.75) {
          L.texture(S, poly, 'hatch', { color: 'a2', angle: 38, grade: 0.85, w: P.len(1.1), gap: P.len(12), seed: seed + 'ht' + f.n });
        }

        /* Recessed concave pips on this face */
        PIPS[f.n].forEach(function (pp, pi) {
          var p3 = [f.c[0] + f.u[0] * pp[0] + f.v[0] * pp[1], f.c[1] + f.u[1] * pp[0] + f.v[1] * pp[1], f.c[2] + f.u[2] * pp[0] + f.v[2] * pp[1]];
          var pipPts = P(PIP_C.map(function (cp) {
            return map3([p3[0] + f.u[0] * cp[0] + f.v[0] * cp[1], p3[1] + f.u[1] * cp[0] + f.v[1] * cp[1], p3[2] + f.u[2] * cp[0] + f.v[2] * cp[1]]);
          }));
          L.path(S, pipPts, { fill: 'paper', stroke: false, closed: true, wobble: 0, seed: seed + 'pk' + f.n + pi });
          L.path(S, pipPts, { fill: 'a2', stroke: false, closed: true, wobble: 0, seed: seed + 'pb' + f.n + pi });
          if (P.k > 0.75) {
            var rimPts = P(circle2D(0.032, 0.032, 0.14, 12).map(function (cp) {
              return map3([p3[0] + f.u[0] * cp[0] + f.v[0] * cp[1], p3[1] + f.u[1] * cp[0] + f.v[1] * cp[1], p3[2] + f.u[2] * cp[0] + f.v[2] * cp[1]]);
            }));
            L.within(S, pipPts, function () {
              L.path(S, rimPts, { fill: 'paper', stroke: false, closed: true, wobble: 0, seed: seed + 'pr' + f.n + pi });
              var innerPts = P(circle2D(-0.015, -0.015, 0.15, 12).map(function (cp) {
                return map3([p3[0] + f.u[0] * cp[0] + f.v[0] * cp[1], p3[1] + f.u[1] * cp[0] + f.v[1] * cp[1], p3[2] + f.u[2] * cp[0] + f.v[2] * cp[1]]);
              }));
              L.path(S, innerPts, { fill: 'a2', stroke: false, closed: true, wobble: 0, seed: seed + 'pi' + f.n + pi });
            });
          }
        });
      });

      /* Dotted center-of-mass cue at the 1-pip wall when requested */
      if (opts.slugDot && P.k > 0.8) {
        var sp = P([map3([0, -0.82 * UPY, 0])])[0];
        L.disc(S, sp[0], sp[1], P.len(10), { color: 'a1', seed: seed + 'sd' });
      }
    });
  }

  /* Cutaway wall diagram inside L.lens: shows the 1-pip face wall, recessed pip bowl, and heavy pink metal slug */
  function drawCutawayLens(S, at, to, R, solidSlug, seed) {
    var L = F.look;
    return L.lens(S, { at: at, r: 42, to: to, R: R }, function (Z) {
      var w = 38, xL = at[0] - w, xR = at[0] + w, yT = at[1] - 32, yB = at[1] + 34;
      /* Ivory resin wall of the 1-pip face (lying at top inside the flipped closeup) */
      var wall = Z([[xL, yT + 14], [xL + 24, yT + 14], [xL + 30, yT + 22], [xR - 30, yT + 22], [xR - 24, yT + 14], [xR, yT + 14], [xR, yB], [xL, yB]]);
      L.path(S, wall, { fill: { color: 'a2', tone: 0.18 }, color: 'a2', w: Z.len(2), closed: true, wobble: 0, lint: false, seed: seed + 'wall' });
      L.texture(S, wall, 'hatch', { color: 'a2', angle: 42, w: Z.len(1.6), gap: Z.len(8), grade: 0.5, seed: seed + 'wh' });

      /* Drilled 1-pip concave bowl at top edge */
      var pipBowl = Z([[at[0] - 11, yT + 14], [at[0] - 8, yT + 22], [at[0] + 8, yT + 22], [at[0] + 11, yT + 14]]);
      L.path(S, pipBowl, { fill: 'a2', stroke: false, closed: true, wobble: 0, seed: seed + 'pbowl' });

      /* Embedded heavy metal slug behind the 1-pip */
      var slug = Z(roundSquare2D(12, 3, 2).map(function (p) { return [at[0] + p[0], at[1] + 4 + p[1]]; }));
      if (solidSlug) {
        L.path(S, slug, { fill: 'paper', stroke: false, closed: true, wobble: 0, seed: seed + 'sk' });
        L.path(S, slug, { fill: 'a1', stroke: false, closed: true, wobble: 0, seed: seed + 'sl' });
        L.texture(S, slug, 'hatch', { color: 'paper', angle: -38, w: Z.len(2), gap: Z.len(6), seed: seed + 'sh' });
        L.shine(S, slug, { light: 135, kind: 'glint', size: Z.len(4), seed: seed + 'sg' });
        /* Downward gravity pull arrow on the slug */
        var p0 = Z([[at[0], at[1] + 18]])[0], p1 = Z([[at[0], at[1] + 34]])[0];
        L.arrow(S, p0[0], p0[1], p1[0], p1[1], { color: 'a1', w: 9, bend: 0, seed: seed + 'grav' });
      } else {
        L.path(S, slug, { fill: { color: 'a1', tone: 0.25 }, color: 'a1', w: Z.len(3.5), dash: [10, 8], closed: true, wobble: 0, lint: false, seed: seed + 'slg' });
      }
    });
  }

  /* Crisp 2D mini die face icon under each bar column (no words needed to name faces 1..6) */
  function miniFace(S, faceNum, cx, cy, sz, seed) {
    var L = F.look, half = sz / 2, pts = roundSquare2D(half, sz * 0.18, 2).map(function (p) { return [cx + p[0], cy + p[1]]; });
    L.path(S, pts, { fill: 'paper', stroke: false, closed: true, wobble: 0, seed: seed + 'k' });
    L.path(S, pts, { fill: { color: 'a2', tone: 0.1 }, color: 'a2', w: 2.5, closed: true, wobble: 0, lint: false, seed: seed + 'b' });
    PIPS[faceNum].forEach(function (pp, i) {
      L.disc(S, cx + pp[0] * half, cy + pp[1] * half, Math.max(4.5, sz * 0.088), { color: 'a2', seed: seed + 'p' + i });
    });
    return Geo.box(cx - half, cy - half, sz, sz);
  }

  function card(lines, size) { return function (S) { F.look.card(S, lines, size ? { size: size } : {}); }; }

  /* ---------------------------------------------------------------- scene "hook": tumble onto 6, flip to 1, peek inside */
  var HOP_PTS = [[340, 440], [920, 620], [1360, 560]];
  function hookPos(u) {
    if (u <= 0) return { x: HOP_PTS[0][0], y: HOP_PTS[0][1], air: 0 };
    if (u < 0.62) {
      var h1 = K.hop(HOP_PTS[0], HOP_PTS[1], u / 0.62, 260);
      return { x: h1.x, y: h1.y, air: h1.air };
    }
    var h2 = K.hop(HOP_PTS[1], HOP_PTS[2], (u - 0.62) / 0.38, 120);
    return { x: h2.x, y: h2.y, air: h2.air };
  }
  var HOOK_TRAIL = K.trail(function (u) { return hookPos(u); }, 1, 48);

  function hook(S, c) {
    var L = F.look, toss = c.v('toss', 0), flip = c.v('flip', 0), cut = c.v('cut', 0), mid = c.v('mid', 0);
    var p = hookPos(toss);
    var bx = lerp(lerp(p.x, 580, cut), 960, mid), by = lerp(lerp(p.y, 540, cut), 540, mid);
    var k = lerp(lerp(1.55, 1.85, cut), 1.85, mid);
    var spinDeg = 720 * E(clamp(toss / 0.88, 0, 1));
    var flipDeg = 360 * E(clamp(toss / 0.88, 0, 1)) + 180 * E(flip);
    var tiltDeg = 12 * Math.sin(toss * Math.PI * 2);

    c.part('trail', function () {
      if (toss < 0.02) return;
      var n = Math.max(2, Math.round(HOOK_TRAIL.length * clamp(toss, 0, 1)));
      L.path(S, HOOK_TRAIL.slice(0, n), { color: 'a1', w: 'guide', seed: 'htr' });
    });

    var dieBox = null;
    c.part('die', function () {
      dieBox = dieFigure(S, { x: bx, y: by, k: k }, { spin: spinDeg, flip: flipDeg, tilt: tiltDeg, slugDot: cut > 0.2, seed: 'hd' });
    });

    c.part('note:opp', function () {
      var ref = dieBox || Geo.box(bx - 160, by - 160, 320, 320);
      var lb = L.label(S, 'OPPOSITE SIX', bx - 370, by - 250, { size: 48 });
      L.link(S, lb, ref, { color: 'a2', bend: 0.12, seed: 'hlk' });
    });

    c.part('lens', function () {
      var at = [bx, by - 88 * k * 0.4];
      drawCutawayLens(S, at, [1320, 500], 235, false, 'hl');
    });

    c.part('note:slug', function () {
      L.label(S, 'HIDDEN WEIGHT?', 1320, 815, { size: 48 });
    }, { tie: 'lens' });
  }

  /* ---------------------------------------------------------------- scene "counts": 60 rolls vs expected 10 */
  var CX0 = 360, CSTEP = 240, CY0 = 755, CU = 25, CW = 114;
  function cx(f) { return CX0 + f * CSTEP; }

  function counts(S, c) {
    var L = F.look, tally = c.v('tally', 0);
    var curH = [0, 0, 0, 0, 0, 0];
    ROLL_STACK.forEach(function (r) { if (r.idx < tally * 60) curH[r.face] = Math.max(curH[r.face], r.slot + 1); });

    range(6).forEach(function (f) {
      c.part('bars:' + f, function () {
        var x = cx(f), n = curH[f];
        L.line(S, x - 92, CY0, x + 92, CY0, { color: 'ink', w: 5, seed: 'cb' + f });
        for (var j = 0; j < n; j++) {
          var y = CY0 - (j + 1) * CU + 3;
          L.block(S, x - CW / 2, y, CW, CU - 5, { color: 'a2', tone: 0.65, seed: 'ct' + f + '-' + j });
        }
        miniFace(S, f + 1, x, CY0 + 50, 62, 'cmf' + f);
      });
    });

    c.part('onum', function () {
      LOADED.obs.forEach(function (o, f) {
        L.num(S, fmt(o, 0), cx(f), CY0 + 118, { size: 68, color: 'a2', seed: 'on' + f });
      });
    });

    var ey = CY0 - LOADED.E * CU;
    c.part('exp', function () {
      L.line(S, CX0 - 120, ey, cx(5) + 120, ey, { color: 'a2', w: 'guide', seed: 'cexp' });
      L.num(S, fmt(LOADED.E, 0), CX0 - 150, ey, { size: 78, color: 'a2', anchor: 'end', seed: 'ce10' });
    }, { wipe: 'right', dur: 1.0 });

    c.part('texp', function () {
      L.term(S, 'expected count', 960, 260, { size: 56 });
    });

    range(6).forEach(function (f) {
      var o = LOADED.obs[f], g = LOADED.gaps[f];
      c.part('gap:' + f, function (q) {
        if (g === 0) return;
        var yO = CY0 - o * CU, y2 = ey + (yO - ey) * q;
        var top = Math.min(ey, y2), h = Math.abs(y2 - ey);
        var gx = g > 0 ? cx(f) + CW / 2 + 16 : cx(f) - 24;
        var gw = g > 0 ? 34 : 48;
        if (h > 2) L.block(S, gx, top, gw, h, { color: 'a1', seed: 'cg' + f });
      }, { dur: 0.8 });

      c.part('glab:' + f, function () {
        if (g === 0) return;
        var yO = CY0 - o * CU;
        var txt = (g > 0 ? '+' : '−') + fmt(Math.abs(g), 0);
        var ly = g > 0 ? yO - 54 : ey - 56;
        L.num(S, txt, cx(f), ly, { size: 74, color: 'a1', seed: 'cgl' + f });
      });
    });
  }

  /* ---------------------------------------------------------------- scene "cancel": signed gaps sum to zero */
  var CAN_Y = 450, CAN_U = 30;
  var CAN_X = [450, 640, 830, 1020, 1210, 1460];
  var DN_IDX = [0, 1, 2, 3];
  function vArrow(S, x, y0, y1, seed) {
    if (Math.abs(y1 - y0) < 4) return;
    F.look.arrow(S, x, y0, x, y1, { color: 'a1', w: 12, bend: 0, head: Math.min(34, Math.abs(y1 - y0) * 0.55), seed: seed });
  }

  function cancel(S, c) {
    var L = F.look, st = c.v('stack', 0), mg = c.v('merge', 0), keep = 1 - mg;
    c.part('base', function () {
      L.line(S, 380, CAN_Y, 1580, CAN_Y, { color: 'a2', w: 'guide', seed: 'canb' });
      L.num(S, fmt(LOADED.E, 0), 355, CAN_Y, { size: 76, color: 'a2', anchor: 'end', seed: 'can10' });
    });

    c.part('arr', function () {
      /* negative gaps stack downward at x = 1020; positive gap (+10) moves left to x = 900 */
      var yAcc = CAN_Y;
      DN_IDX.forEach(function (f) {
        var h = -LOADED.gaps[f] * CAN_U * keep;
        var x = lerp(CAN_X[f], 1020, E(st)), y0 = lerp(CAN_Y, yAcc, E(st));
        vArrow(S, x, y0, y0 + h, 'ca' + f);
        yAcc += h;
      });
      var hp = LOADED.gaps[5] * CAN_U * keep;
      var xp = lerp(CAN_X[5], 900, E(st));
      var yp0 = lerp(CAN_Y, CAN_Y + hp, E(st));
      vArrow(S, xp, yp0, yp0 - hp, 'ca5');
    });

    c.part('sums', function () {
      var upH = LOADED.gaps[5] * CAN_U, a = clamp((st - 0.65) / 0.35, 0, 1);
      if (a <= 0.01) return;
      function drawSums() {
        L.num(S, '+' + fmt(LOADED.gaps[5], 0), 820, CAN_Y + upH / 2, { size: 110, anchor: 'end', color: 'a1', seed: 'csup' });
        L.num(S, fmt(sum(DN_IDX.map(function (f) { return LOADED.gaps[f]; })), 0), 1100, CAN_Y + upH / 2, { size: 110, anchor: 'start', color: 'a1', seed: 'csdn' });
      }
      if (a > 0.999) drawSums(); else c.dim(a, drawSums);
    });

    c.part('zero', function () {
      var a = clamp(mg * 2 - 0.8, 0, 1);
      if (a > 0.999) L.num(S, fmt(LOADED.sumGaps, 0), 960, 620, { size: 250, color: 'a1', seed: 'cz' });
      else if (a > 0.01) c.dim(a, function () { L.num(S, fmt(LOADED.sumGaps, 0), 960, 620, { size: 250, color: 'a1', seed: 'cz' }); });
    });
  }

  /* ---------------------------------------------------------------- scene "square": gaps become squares */
  var SQ_BASE = 720, SQ_U = 34;
  var SQ_CX = [340, 560, 730, 890, 1040, 1400];
  function drawGridSq(S, cx0, bot, sideUnits, u, q, seed) {
    var n = Math.round(sideUnits);
    if (n <= 0 || q <= 0.01) return Geo.box(cx0, bot, 0, 0);
    var gap = Math.max(3, u * 0.14), pitch = u, cell = pitch - gap, total = n * pitch - gap;
    var x0 = cx0 - total / 2;
    for (var r = 0; r < n; r++) {
      var pr = clamp(q * n - r, 0, 1);
      if (pr <= 0.01) continue;
      for (var cc = 0; cc < n; cc++) {
        var h = cell * pr;
        F.look.block(S, x0 + cc * pitch, bot - r * pitch - h, cell, h, { color: 'a1', seed: seed + r + '-' + cc });
      }
    }
    return Geo.box(x0, bot - total, total, total);
  }

  function square(S, c) {
    var L = F.look, gr = c.v('grow', 0);
    c.part('base', function () {
      L.line(S, 180, SQ_BASE, 1740, SQ_BASE, { color: 'ink', w: 5, seed: 'sqb' });
      range(6).forEach(function (f) { miniFace(S, f + 1, SQ_CX[f], SQ_BASE + 70, 68, 'sqmf' + f); });
    });

    range(6).forEach(function (f) {
      var absG = Math.abs(LOADED.gaps[f]), span = Math.max(18, absG * SQ_U - Math.max(3, SQ_U * 0.14));
      c.part('gap:' + f, function () {
        if (absG === 0) {
          L.disc(S, SQ_CX[f], SQ_BASE - 14, 12, { color: 'a1', hollow: true, seed: 'sqz' + f });
          return;
        }
        L.block(S, SQ_CX[f] - span / 2, SQ_BASE - 20, span, 14, { color: 'a1', seed: 'sqg' + f });
      });

      c.part('sq:' + f, function () {
        if (absG === 0) return;
        drawGridSq(S, SQ_CX[f], SQ_BASE - 24, absG, SQ_U, gr, 'sqs' + f);
      });

      c.part('sqn:' + f, function () {
        var total = absG * SQ_U - Math.max(3, SQ_U * 0.14);
        var ny = absG === 0 ? SQ_BASE - 66 : SQ_BASE - 24 - total - 54;
        L.num(S, fmt(LOADED.sq[f], 0), SQ_CX[f], ny, { size: absG >= 5 ? 92 : 66, color: 'a1', seed: 'sqn' + f });
      });
    });
  }

  /* ---------------------------------------------------------------- scene "scale": why divide by E (area-preserving pour) */
  var YS = 780, LX = 440, RX = 1280;
  var AREA_PX = 190 * 190;                    /* 36,100 px^2 square of side 190 representing 100 */
  var WL_SIDE = 190, WL_TOWER = 72, WR_SHELF = 720;

  function scaleScene(S, c) {
    var L = F.look, pour = c.v('pour', 0), e = E(pour);
    /* Left: E = 10 shelf; 190x190 morphs to 72 x 501.4 px preserving exact pixel area */
    var wL = lerp(WL_SIDE, WL_TOWER, e), hL = AREA_PX / wL;
    /* Right: E = 100 shelf; 190x190 morphs to 720 x 50.1 px preserving exact pixel area */
    var wR = lerp(WL_SIDE, WR_SHELF, e), hR = AREA_PX / wR;

    c.part('shelf:l', function () {
      L.block(S, LX - 150, YS, 300, 14, { color: 'a2', seed: 'sll' });
      L.eq(S, 'E = ' + fmt(E_SMALL, 0), LX, YS + 64, { size: 70 });
    });

    c.part('shelf:r', function () {
      L.block(S, RX - WR_SHELF / 2, YS, WR_SHELF, 14, { color: 'a2', seed: 'slr' });
      L.eq(S, 'E = ' + fmt(E_BIG, 0), RX, YS + 64, { size: 70 });
    });

    c.part('sq:l', function () {
      L.block(S, LX - wL / 2, YS - 12 - hL, wL, hL, { color: 'a1', seed: 'sql' });
    });

    c.part('sq:r', function () {
      L.block(S, RX - wR / 2, YS - 12 - hR, wR, hR, { color: 'a1', seed: 'sqr' });
    });

    c.part('note:l', function () {
      L.num(S, fmt(BIG_SQ, 0), LX, YS - 12 - WL_SIDE - 58, { size: 88, color: 'a1', seed: 'snl' });
    }, { tie: 'sq:l' });

    c.part('note:r', function () {
      L.num(S, fmt(BIG_SQ, 0), RX, YS - 12 - WL_SIDE - 58, { size: 88, color: 'a1', seed: 'snr' });
    }, { tie: 'sq:r' });

    c.part('res:l', function () {
      L.num(S, fmt(SC_SMALL, 1), LX, YS - 12 - AREA_PX / WL_TOWER - 64, { size: 120, color: 'a1', seed: 'srl' });
    });

    c.part('res:r', function () {
      L.num(S, fmt(SC_BIG, 1), RX, YS - 12 - AREA_PX / WR_SHELF - 64, { size: 120, color: 'a1', seed: 'srr' });
    });
  }

  /* ---------------------------------------------------------------- scene "chi2": scaled bars -> stacked total 13.4 */
  var C2_CX = [340, 560, 740, 920, 1090, 1420], C2_Y = 760, C2_W = 110;
  var C2_H_SQ = LOADED.sq.map(function (v) { return v * 4.2; });         /* up to 420 px for 100 */
  var C2_H_SC = LOADED.terms.map(function (v) { return v * 42.0; });     /* up to 420 px for 10.0 */
  var ST_Y = 270, ST_H = 115, ST_U = 92, ST_W = LOADED.chi2 * ST_U;      /* 1232.8 px wide */
  var ST_X0 = 960 - ST_W / 2;

  function chi2Scene(S, c) {
    var L = F.look, dv = E(c.v('div', 0)), st = E(c.v('stack', 0));
    var curX = ST_X0;
    var segs = LOADED.terms.map(function (t, f) {
      var sw = t * ST_U, sx = curX; curX += sw;
      return { sx: sx, sw: sw, h: lerp(C2_H_SQ[f], C2_H_SC[f], dv) };
    });

    c.part('faces', function () {
      L.line(S, 200, C2_Y, 1720, C2_Y, { color: 'ink', w: 5, seed: 'c2b' });
      range(6).forEach(function (f) { miniFace(S, f + 1, C2_CX[f], C2_Y + 66, 68, 'c2mf' + f); });
    });

    range(6).forEach(function (f) {
      c.part('bar:' + f, function () {
        var s = segs[f];
        if (s.sw < 1 && s.h < 1) return;
        var bx = lerp(C2_CX[f] - C2_W / 2, s.sx, st);
        var bw = lerp(C2_W, Math.max(2, s.sw - 4), st);
        var bh = lerp(s.h, ST_H, st);
        var by = lerp(C2_Y - 12 - s.h, ST_Y, st);
        if (bh >= 1 && bw >= 1) L.block(S, bx, by, bw, bh, { color: 'a1', seed: 'c2bar' + f });
      });

      c.part('num:' + f, function () {
        var val = lerp(LOADED.sq[f], LOADED.terms[f], dv);
        var dec = dv > 0.5 ? 1 : 0;
        var h = lerp(C2_H_SQ[f], C2_H_SC[f], dv);
        var txt = dec ? fmt(val, 1) : fmt(val, 0);
        L.num(S, txt, C2_CX[f], C2_Y - 12 - h - 54, { size: f === 5 || f === 0 ? 84 : 62, color: 'a1', seed: 'c2n' + f });
      });
    });

    c.part('eq', function (q) {
      L.eq(S, '\\chi^{2} = ' + fmt(LOADED.chi2 * q, 1), 960, 575, { size: 170 });
    }, { dur: 1.3 });

    c.part('term', function () {
      L.term(S, 'chi-square', 960, 765, { size: 60 });
    });
  }

  /* ---------------------------------------------------------------- scene "df": 5 free counts lock the 6th */
  var DF_X0 = 410, DF_STEP = 220, DF_Y = 410, DF_S = 156;
  function dfX(f) { return DF_X0 + f * DF_STEP; }

  function dfScene(S, c) {
    var L = F.look, lk = E(c.v('lock', 0));

    c.part('slots', function () {
      range(6).forEach(function (f) {
        var x = dfX(f);
        miniFace(S, f + 1, x, DF_Y - 140, 64, 'dfmf' + f);
        if (f < 5) {
          L.block(S, x - DF_S / 2, DF_Y - DF_S / 2, DF_S, DF_S, { color: 'a2', tone: 0.16, seed: 'dfs' + f });
          L.num(S, fmt(LOADED.obs[f], 0), x, DF_Y, { size: 92, color: 'a2', seed: 'dfn' + f });
        } else {
          L.path(S, roundSquare2D(DF_S / 2, 16, 2).map(function (p) { return [x + p[0], DF_Y + p[1]]; }),
            { color: 'a1', w: 5, dash: [14, 10], closed: true, wobble: 0, lint: false, seed: 'df6' });
        }
      });
    });

    c.part('tot', function () {
      L.eq(S, 'N = ' + fmt(LOADED.n, 0), 960, 660, { size: 92 });
    });

    c.part('last', function () {
      var x0 = dfX(0) - DF_S / 2, x1 = dfX(4) + DF_S / 2;
      L.brace(S, x0, DF_Y + DF_S / 2 + 24, x1, DF_Y + DF_S / 2 + 24, { side: -1, color: 'a2', label: fmt(LOADED.n - LOADED.obs[5], 0), size: 62, seed: 'dfbr' });
      if (lk > 0.02) {
        var yDrop = lerp(DF_Y - 140, DF_Y, lk);
        c.dim(lk, function () {
          L.block(S, dfX(5) - DF_S / 2 + 8, yDrop - DF_S / 2 + 8, DF_S - 16, DF_S - 16, { color: 'a1', tone: 0.25, seed: 'df6b' });
          L.num(S, fmt(LOADED.obs[5], 0), dfX(5), yDrop, { size: 92, color: 'a1', seed: 'df6n' });
        });
      }
    });

    c.part('eq', function () {
      L.eq(S, 'df = ' + fmt(LOADED.k, 0) + ' - 1 = ' + fmt(LOADED.df, 0), 960, 755, { size: 92 });
    });

    c.part('term', function () {
      L.term(S, 'degrees of freedom', 960, 900, { size: 58 });
    });
  }

  /* ---------------------------------------------------------------- scene "null": 5000 simulated fair runs + p-value */
  var NBOX = Geo.box(240, 210, 1440, 580);
  var NX = [0, X_MAX], NY = [0, 0.18];
  var NAX = { x: { dom: NX, ticks: [0, 5, 10, 15], label: { tex: '\\chi^{2}', size: 60 } }, y: { dom: NY, ticks: [0.05, 0.10, 0.15], label: 'share' }, tickSize: 44 };
  var CHI5_PTS = Geo.fn(function (x) { return CHI5.pdf(x); }, 0.05, X_MAX, 100);

  function nullScene(S, c) {
    var L = F.look, fill = E(c.v('fill', 0)), drop = E(c.v('drop', 0));
    var ax = L.axes(S, NBOX, Object.assign({}, NAX, { measure: true }));
    var sx = ax.sx, sy = ax.sy, y0 = sy(0);
    var tailOn = c.since('tail:bars') >= 0;

    c.part('axes', function () { L.axes(S, NBOX, NAX); });

    c.part('hist', function () {
      NULL_BINS.forEach(function (b, i) {
        if (tailOn && b.x0 >= LOADED.chi2 - 1e-6) return;
        var prog = clamp(fill * 1.4 - 0.4 * (i / NULL_BINS.length), 0, 1);
        var h = (y0 - sy(b.density)) * E(prog);
        if (h < 1) return;
        var xL = sx(b.x0) + 2, bw = sx(b.x1) - sx(b.x0) - 4;
        L.block(S, xL, y0 - h, bw, h, { color: 'a2', tone: 0.28, seed: 'nh' + i });
      });
    });

    c.part('curve', function () {
      L.path(S, CHI5_PTS.map(function (p) { return [sx(p[0]), sy(p[1])]; }), { color: 'a2', w: 'data', seed: 'ncurve' });
    }, { wipe: 'right', dur: 1.5 });

    c.part('tail:bars', function () {
      NULL_BINS.forEach(function (b, i) {
        if (b.x0 < LOADED.chi2 - 1e-6) return;
        var h = y0 - sy(b.density);
        if (h < 1) return;
        var xL = sx(b.x0) + 2, bw = sx(b.x1) - sx(b.x0) - 4;
        L.block(S, xL, y0 - h, bw, h, { color: 'a1', seed: 'nt' + i });
      });
    });

    c.part('tail:mark', function () {
      var x = sx(LOADED.chi2), yt = lerp(NBOX.y - 40, sy(0.115), drop);
      L.line(S, x, yt + 24, x, y0, { color: 'a1', w: 'data', seed: 'nml' });
      L.disc(S, x, sy(CHI5.pdf(LOADED.chi2)), 16, { color: 'a1', seed: 'nmd' });
      L.num(S, fmt(LOADED.chi2, 1), x, yt - 24, { size: 78, color: 'a1', seed: 'nmv' });
    });

    c.part('pbox:val', function () {
      var px = sx(16.6), py = sy(0.105);
      var b = L.eq(S, 'p = ' + fmt(LOADED.p, 2), px, py, { size: 78 });
      L.arrow(S, b.cx - 40, b.b + 12, sx(14.5), sy(0.028), { color: 'a1', bend: 0.14, seed: 'npa' });
    });

    c.part('pbox:term', function () {
      L.term(S, 'p-value', sx(16.6), sy(0.145), { size: 54 });
    });

    c.part('crit', function () {
      var cx5 = sx(CRIT_05);
      L.line(S, cx5, sy(0.155), cx5, y0, { color: 'a2', w: 'guide', seed: 'nc5' });
      L.num(S, fmt(CRIT_05, 1), cx5 - 30, sy(0.15), { size: 64, color: 'a2', anchor: 'end', seed: 'nc5n' });
    }, { wipe: 'down', dur: 0.8 });
  }

  /* ---------------------------------------------------------------- scene "fair": fair die [12, 9, 7, 14, 10, 8] */
  function fairBars(S, c) {
    var L = F.look, ey = CY0 - FAIR.E * CU;
    c.part('axes', function () {
      L.line(S, CX0 - 110, CY0, cx(5) + 110, CY0, { color: 'ink', w: 5, seed: 'fb' });
      range(6).forEach(function (f) { miniFace(S, f + 1, cx(f), CY0 + 50, 62, 'fmf' + f); });
    });

    c.part('exp', function () {
      L.line(S, CX0 - 120, ey, cx(5) + 120, ey, { color: 'a2', w: 'guide', seed: 'fexp' });
      L.num(S, fmt(FAIR.E, 0), CX0 - 150, ey, { size: 78, color: 'a2', anchor: 'end', seed: 'fe10' });
    });

    c.part('bars', function (q) {
      FAIR.obs.forEach(function (o, f) {
        var h = o * CU * q;
        if (h > 2) L.block(S, cx(f) - CW / 2, CY0 - h, CW, h, { color: 'a2', tone: 0.65, seed: 'fbar' + f });
        if (q > 0.6) L.num(S, fmt(o, 0), cx(f), CY0 + 118, { size: 68, color: 'a2', seed: 'fn' + f });
      });
    }, { dur: 1.1 });

    c.part('gap', function () {
      [2, 3].forEach(function (f) {
        var yO = CY0 - FAIR.obs[f] * CU, g = FAIR.gaps[f];
        var gx = g > 0 ? cx(f) + CW / 2 + 16 : cx(f) - 22;
        L.block(S, gx, Math.min(ey, yO), 32, Math.abs(ey - yO), { color: 'a1', seed: 'fgap' + f });
      });
    });
  }

  /* ---------------------------------------------------------------- scene "fairtest": 3.4 vs 13.4 on the curve */
  function fairScore(S, c) {
    var L = F.look, dF = E(c.v('dropF', 0));
    var ax = L.axes(S, NBOX, Object.assign({}, NAX, { measure: true }));
    var sx = ax.sx, sy = ax.sy, y0 = sy(0);

    c.part('curve', function () {
      L.axes(S, NBOX, NAX);
      L.path(S, CHI5_PTS.map(function (p) { return [sx(p[0]), sy(p[1])]; }), { color: 'a2', w: 'data', seed: 'ftc' });
    });

    c.part('fair', function () {
      var x = sx(FAIR.chi2), yt = lerp(NBOX.y - 40, sy(CHI5.pdf(FAIR.chi2)), dF);
      L.line(S, x, yt, x, y0, { color: 'a2', w: 'data', seed: 'ftl' });
      L.disc(S, x, yt, 18, { color: 'a2', seed: 'ftd' });
      L.eq(S, fmt(FAIR.chi2, 1), x, NBOX.y - 24, { size: 78 });
      L.eq(S, 'p = ' + fmt(FAIR.p, 2), sx(7.6), sy(0.152), { size: 68 });
    });

    c.part('loaded', function () {
      var x = sx(LOADED.chi2), yp = sy(CHI5.pdf(LOADED.chi2));
      L.line(S, x, sy(0.085), x, y0, { color: 'a1', w: 'data', seed: 'ltl' });
      L.disc(S, x, yp, 18, { color: 'a1', seed: 'ltd' });
      L.num(S, fmt(LOADED.chi2, 1), x, sy(0.115), { size: 80, color: 'a1', seed: 'ltv' });
      L.eq(S, 'p = ' + fmt(LOADED.p, 2), sx(16.6), sy(0.085), { size: 68 });
    });
  }

  /* ---------------------------------------------------------------- scene "formula": light walks over every piece */
  var FM_Y = 485, FM_PICY = 195, FM_SZ = 116;
  function formulaMini(S, k, cx0, cy0) {
    var L = F.look;
    if (k === 'gap') {
      L.line(S, cx0 - 110, cy0 + 28, cx0 + 110, cy0 + 28, { color: 'a2', w: 'guide', seed: 'fmg0' });
      L.block(S, cx0 - 44, cy0 - 66, 88, 92, { color: 'a2', tone: 0.25, seed: 'fmgb' });
      L.block(S, cx0 - 16, cy0 - 66, 32, 92, { color: 'a1', seed: 'fmgg' });
    } else if (k === 'sq') {
      drawGridSq(S, cx0, cy0 + 60, 4, 30, 1, 'fmsq');
    } else if (k === 'exp') {
      L.block(S, cx0 - 70, cy0 + 20, 140, 16, { color: 'a2', seed: 'fmes' });
      L.block(S, cx0 - 28, cy0 - 72, 56, 86, { color: 'a1', seed: 'fmel' });
    } else if (k === 'sum') {
      var w = 22, x0 = cx0 - 110;
      [34, 16, 10, 16, 4, 88].forEach(function (h, i) { L.block(S, x0 + i * 38, cy0 + 50 - h, w, h, { color: 'a1', seed: 'fms' + i }); });
    } else {
      var bx0 = cx0 - 130, by0 = cy0 + 52;
      L.line(S, bx0, by0, bx0 + 260, by0, { color: 'a2', w: 4, seed: 'fmca' });
      L.path(S, Geo.fn(function (x) { return CHI5.pdf(x); }, 0.1, 18, 40).map(function (p) { return [bx0 + p[0] / 18 * 260, by0 - p[1] / 0.16 * 105]; }), { color: 'a2', w: 6, seed: 'fmcc' });
      L.disc(S, bx0 + 13.4 / 18 * 260, by0 - CHI5.pdf(13.4) / 0.16 * 105, 11, { color: 'a1', seed: 'fmcd' });
    }
  }

  function formula(S, c) {
    var L = F.look;
    var leftRow = L.eqRow(S, ['\\chi^{2}', '=', '\\sum'], 0, FM_Y, { size: FM_SZ, gap: 30 });
    var numRow = L.eqRow(S, ['(O - E)', '^{2}'], 0, FM_Y, { size: FM_SZ });
    var denRow = L.eqRow(S, ['E'], 0, FM_Y, { size: FM_SZ });

    var wLeft = leftRow[leftRow.length - 1].box.r - leftRow[0].box.x;
    var wNum = numRow[numRow.length - 1].box.r - numRow[0].box.x;
    var wDen = denRow[0].box.w;
    var wFrac = Math.max(wNum, wDen) + 46, gapL = 38;
    var totW = wLeft + gapL + wFrac, x0 = 960 - totW / 2;

    var lr = L.eqRow(S, ['\\chi^{2}', '=', '\\sum'], x0 + wLeft / 2, FM_Y, { size: FM_SZ, gap: 30 });
    var cxFrac = x0 + wLeft + gapL + wFrac / 2;
    var yTop = FM_Y - 12 - numRow[0].box.h * 0.56;
    var yBot = FM_Y + 14 + denRow[0].box.h * 0.56;
    var nr = L.eqRow(S, ['(O - E)', '^{2}'], cxFrac, yTop, { size: FM_SZ });
    var dr = L.eqRow(S, ['E'], cxFrac, yBot, { size: FM_SZ });

    var boxes = {
      chi: lr[0].box,
      sum: lr[2].box,
      gap: nr[0].box,
      sq: nr[1].box,
      exp: dr[0].box
    };
    var at = {
      gap: boxes.gap.cx,
      sq: boxes.sq.cx,
      exp: boxes.exp.cx,
      sum: boxes.sum.cx,
      chi: boxes.chi.cx
    };
    var names = {
      gap: { text: 'gap', isTerm: false },
      sq: { text: 'squared', isTerm: false },
      exp: { text: 'expected count', isTerm: true },
      sum: { text: 'add up', isTerm: false },
      chi: { text: 'chi-square', isTerm: true }
    };

    ['gap', 'sq', 'exp', 'sum', 'chi'].forEach(function (k) {
      c.part('eq:m:' + k, function () { L.mark(S, boxes[k], { pad: 7, seed: 'fmk' + k }); });
      c.part('eq:p:' + k, function () { formulaMini(S, k, at[k], FM_PICY); });
      c.part('eq:n:' + k, function () {
        if (names[k].isTerm) L.term(S, names[k].text, at[k], 790, { size: 54 });
        else L.label(S, names[k].text, at[k], 790, { size: 54 });
      });
    });

    c.part('eq:t:chi', function () { lr[0].draw(); });
    c.part('eq:t:eq', function () { lr[1].draw(); });
    c.part('eq:t:sum', function () { lr[2].draw(); });
    c.part('eq:t:gap', function () { nr[0].draw(); });
    c.part('eq:t:sq', function () { nr[1].draw(); });
    c.part('eq:t:bar', function () { L.line(S, cxFrac - wFrac / 2, FM_Y, cxFrac + wFrac / 2, FM_Y, { color: 'a2', w: 'data', seed: 'fmbar', lint: false }); });
    c.part('eq:t:exp', function () { dr[0].draw(); });
  }
  function fmTrio(k) { return ['eq:m:' + k, 'eq:p:' + k, 'eq:n:' + k]; }
  function fmLit(k, syms) { return syms.map(function (s) { return 'eq:t:' + s; }).concat(fmTrio(k)); }

  /* ---------------------------------------------------------------- scene "brk": N = 60 vs N = 6 (E = 1) */
  var BBOX = Geo.box(240, 190, 1440, 620);
  var BAX = { x: { dom: [0, 16], ticks: [0, 5, 10, 15], label: { tex: '\\chi^{2}', size: 60 } }, y: { dom: [0, 0.38], ticks: [0.1, 0.2, 0.3], label: 'prob' }, tickSize: 44 };
  var BCURVE = Geo.fn(function (x) { return CHI5.pdf(x); }, 0.05, 16, 100);

  function brk(S, c) {
    var L = F.look, sh = E(c.v('shatter', 0));
    var ax = L.axes(S, BBOX, Object.assign({}, BAX, { measure: true }));
    var sx = ax.sx, sy = ax.sy, y0 = sy(0);

    c.part('curve', function () {
      L.axes(S, BBOX, BAX);
      L.path(S, BCURVE.map(function (p) { return [sx(p[0]), sy(p[1])]; }), { color: 'a2', w: 'data', seed: 'bkc' });
    });

    c.part('bars60', function () {
      NULL_BINS.forEach(function (b, i) {
        if (b.x1 > 16.05) return;
        var h = y0 - sy(b.density);
        if (h < 1) return;
        L.block(S, sx(b.x0) + 2, y0 - h, sx(b.x1) - sx(b.x0) - 4, h, { color: 'a2', tone: 0.26, seed: 'bk60-' + i });
      });
    });

    c.part('rule', function () {
      L.eq(S, 'N = ' + fmt(LOADED.n, 0) + ',\\ E = ' + fmt(LOADED.E, 0), 1340, 310, { size: 70 });
    });

    c.part('bars6', function () {
      SMALL_BARS.forEach(function (b, i) {
        if (b.x > 15.5) return;
        var h = (y0 - sy(b.prob)) * sh;
        if (h < 2) return;
        L.block(S, sx(b.x) - 18, y0 - h, 36, h, { color: 'a1', seed: 'bk6-' + i });
      });
      L.eq(S, 'N = ' + fmt(6, 0) + ',\\ E = ' + fmt(1, 0), 1095, 240, { size: 70 });
    });
  }

  /* ---------------------------------------------------------------- scene "home": cutaway proves weighted slug */
  function home(S, c) {
    var L = F.look, sp = E(c.v('spin', 0)), cut = E(c.v('cut', 0)), left = E(c.v('left', 0));
    var bx = lerp(960, 560, left), k = lerp(1.9, 1.82, left);
    var spinDeg = 360 * sp, flipDeg = 180 * cut, dieBox = null;

    c.part('die', function () {
      dieBox = dieFigure(S, { x: bx, y: 540, k: k }, { spin: spinDeg, flip: flipDeg, slugDot: cut > 0.2, seed: 'hm' });
    });

    c.part('lens', function () {
      var at = [bx, 540 - 88 * k * 0.4];
      drawCutawayLens(S, at, [1320, 500], 235, true, 'hml');
    });

    c.part('note', function () {
      L.label(S, 'WEIGHTED', 1320, 815, { size: 52 });
    }, { tie: 'lens' });

    c.part('res', function () {
      var b1 = L.eq(S, '\\chi^{2} = ' + fmt(LOADED.chi2, 1), 1340, 440, { size: 120 });
      L.eq(S, 'p = ' + fmt(LOADED.p, 2), b1.cx, 620, { size: 110 });
    });
  }

  /* ---------------------------------------------------------------- shots & beats */
  F.film({
    id: 'chisquare',
    name: 'Is this die loaded?',
    voice: 'af_heart',
    shots: [
      { id: 'title', card: true, draw: card(['Is this die', 'loaded?'], 270),
        say: 'You roll a die sixty times and get twenty sixes. Is it loaded, or just lucky?' },

      /* ---- hook: 3D die rolls onto 6, flips to 1, peek inside ---- */
      { id: 'roll', scene: 'hook', draw: hook, beats: [
        { say: 'Take one ordinary-looking six-sided die.', show: 'die', focus: 'die', cam: { on: 'die', z: 1.15 } },
        { say: 'Every time you roll it, six seems to land on top.', show: 'trail', set: { toss: 1, over: 1.8 }, focus: 'die', cam: 'wide' },
        { say: 'Look straight under six: opposite it sits face one.', hide: 'trail', show: 'note:opp', set: { flip: 1, over: 1.5 }, focus: ['die', 'note:opp'], cam: { on: ['die', 'note:opp'], fit: 0.72 } }
      ] },
      { id: 'suspect', scene: 'hook', draw: hook, beats: [
        { say: 'Could a hidden weight be taped behind one to pull six upward?', hide: 'note:opp', show: 'lens', set: { cut: 1, over: 1.2 }, focus: 'lens', cam: 'wide' },
        { say: 'To tell luck from a trick, first count all sixty rolls.', hide: 'lens', set: { cut: 0, flip: 0, mid: 1, over: 1.2 }, focus: 'die', pause: 0.5 }
      ] },

      /* ---- counts: 60 rolls vs expected 10 ---- */
      { id: 'rolls', scene: 'counts', draw: counts, beats: [
        { say: 'Roll the die sixty times and stack each face you see.', show: ['bars', 'onum'], set: { tally: 1, over: 2.0 }, focus: ['bars', 'onum'], cam: 'wide' },
        { say: 'If the die is fair, each face averages ten rolls.', show: 'exp', focus: ['exp', 'onum'] },
        { say: 'The books call ten the expected count.', show: 'texp', focus: ['exp', 'texp'] }
      ] },
      { id: 'gaps', scene: 'counts', draw: counts, beats: [
        { say: 'Now measure each gap from that fair line.', hide: ['onum', 'texp'], show: 'gap', focus: 'gap', cam: 'wide' },
        { say: 'Face six jumped ten above what we expected.', hide: ['bars:0', 'bars:1', 'bars:2', 'bars:3'], show: 'glab:5', focus: ['gap:5', 'glab:5'], cam: { on: [1460, 475], z: 1.3 } },
        { say: 'Faces one through four all fell short of ten.', show: ['bars', 'glab:0', 'glab:1', 'glab:2', 'glab:3'], focus: ['gap', 'glab'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- cancel: wrong guess tried & seen to fail ---- */
      { id: 'cancel', scene: 'cancel', draw: cancel, beats: [
        { say: 'First bad guess: just add those gaps together.', show: ['base', 'arr'], focus: 'arr', cam: 'wide' },
        { say: 'The four below-ten gaps total minus ten, matching plus ten.', show: 'sums', set: { stack: 1, over: 1.4 }, focus: ['arr', 'sums'], cam: { on: [960, 610], z: 1.32 } },
        { say: 'Put them together and they cancel straight to zero.', hide: 'sums', show: 'zero', set: { merge: 1, over: 1.3 }, focus: 'zero', cam: 'wide', pause: 0.6 }
      ] },

      /* ---- square: predict stop, then square every gap ---- */
      { id: 'stop', scene: 'square', draw: square, min: 7,
        say: 'How could you turn every miss positive before adding them up?', show: ['base', 'gap'], focus: 'gap', cam: { on: [960, 700], z: 1.2 }, pause: 1.4 },
      { id: 'sq', scene: 'square', draw: square, beats: [
        { say: 'Turn every gap into a square.', show: 'sq', set: { grow: 1, over: 1.4 }, focus: 'sq', cam: 'wide' },
        { say: 'A gap of five makes twenty-five.', show: 'sqn:0', focus: ['sq:0', 'sqn:0'], cam: { on: ['sq:0', 'sqn:0'], z: 1.45 } },
        { say: 'A gap of ten swells to one hundred.', show: 'sqn:5', focus: ['sq:5', 'sqn:5'], cam: { on: ['sq:5', 'sqn:5'], z: 1.3 } },
        { say: 'Every square is positive, so no gap can cancel.', show: ['sqn:1', 'sqn:2', 'sqn:3', 'sqn:4'], focus: 'sq', cam: 'wide', pause: 0.6 }
      ] },

      /* ---- scale: why divide by E ---- */
      { id: 'whydiv', scene: 'scale', draw: scaleScene, beats: [
        { say: 'Wait: does a squared gap of one hundred always mean trouble?', show: ['shelf:l', 'sq:l'], focus: ['shelf:l', 'sq:l'], cam: { on: [440, 650], z: 1.4 } },
        { say: 'Here you only expected ten, so an extra ten is double.', show: 'note:l', focus: 'sq:l' },
        { say: 'Now imagine six hundred rolls, where you expected one hundred.', show: ['shelf:r', 'sq:r'], focus: ['shelf:r', 'sq:r'], cam: { on: ['shelf:r', 'sq:r'], fit: 0.72 } },
        { say: 'Same gap, same square, yet out of one hundred that is a tiny sliver.', show: 'note:r', focus: 'sq', cam: 'wide' }
      ] },
      { id: 'divide', scene: 'scale', draw: scaleScene, beats: [
        { say: 'So spread each square across its own expected count.', hide: ['note:l', 'note:r'], set: { pour: 1, over: 1.8 }, focus: 'sq', cam: 'wide' },
        { say: 'Dividing by ten gives ' + w0(SC_SMALL) + '; dividing by one hundred leaves just ' + w0(SC_BIG) + '.', show: 'res', focus: ['sq', 'res'], pause: 0.7 }
      ] },

      /* ---- chi2: scaled surprises & sum into chi-square ---- */
      { id: 'scaled', scene: 'chi2', draw: chi2Scene, beats: [
        { say: 'Back to our die: divide all six squares by ten.', show: ['faces', 'bar'], set: { div: 1, over: 1.6 }, focus: 'bar', cam: 'wide' },
        { say: 'Face one contributes ' + w1(LOADED.terms[0]) + '; face six towers at ' + w0(LOADED.terms[5]) + '.', show: 'num', focus: ['bar:0', 'bar:5', 'num:0', 'num:5'], cam: { on: [960, 500], z: 1.24 } }
      ] },
      { id: 'total', scene: 'chi2', draw: chi2Scene, beats: [
        { say: 'Stack all six scaled surprises into one total: ' + w1(LOADED.chi2) + '.', hide: ['faces', 'num'], show: 'eq', set: { stack: 1, over: 1.5 }, focus: ['bar', 'eq'], cam: 'wide' },
        { say: 'Statisticians call that total score chi-square.', show: 'term', focus: ['eq', 'term'], cam: { on: [960, 575], z: 1.32 }, pause: 0.6 }
      ] },

      /* ---- df: degrees of freedom ---- */
      { id: 'df', scene: 'df', draw: dfScene, beats: [
        { say: 'Is ' + w1(LOADED.chi2) + ' huge or ordinary? That depends on how many counts can wander.', show: ['slots', 'tot'], focus: ['slots', 'tot'], cam: 'wide' },
        { say: 'Once five faces add to forty out of sixty, the sixth must be twenty.', hide: 'tot', show: 'last', set: { lock: 1, over: 1.4 }, focus: 'last', cam: { on: [960, 485], z: 1.32 } },
        { say: 'Only five counts are free to vary: five degrees of freedom.', show: ['eq', 'term'], focus: ['eq', 'term'], cam: 'wide', pause: 0.6 }
      ] },

      /* ---- null: 5000 fair trials build the chi2_5 distribution & p-value ---- */
      { id: 'curve', scene: 'null', draw: nullScene, beats: [
        { say: 'Simulate five thousand fair sixty-roll runs and stack their chi-square scores.', show: ['axes', 'hist'], set: { fill: 1, over: 2.0 }, focus: 'hist', cam: 'wide' },
        { say: 'Together they trace the smooth fair-die curve.', show: 'curve', focus: 'curve' },
        { say: 'Drop our ' + w1(LOADED.chi2) + ' onto this curve: it lands far out on the right.', show: 'tail:mark', set: { drop: 1, over: 1.2 }, focus: ['curve', 'tail:mark'], cam: { on: [1180, 520], z: 1.32 } }
      ] },
      { id: 'pval', scene: 'null', draw: nullScene, beats: [
        { say: 'Only about ' + w0(Math.round(LOADED.p * 100)) + ' percent of fair runs reach this far or further.', show: ['tail:bars', 'pbox:val'], focus: ['tail', 'pbox:val'], cam: 'wide' },
        { say: 'The books call that rare tail share the p-value.', show: 'pbox:term', focus: 'pbox', cam: 'wide' },
        { say: 'Past the five-percent line at ' + w1(CRIT_05) + ', luck is a poor excuse.', hide: 'hist', show: 'crit', focus: ['crit', 'tail'], pause: 0.6 }
      ] },

      /* ---- fair test: second test case [12, 9, 7, 14, 10, 8] -> 3.4 ---- */
      { id: 'fairbars', scene: 'fair', draw: fairBars, beats: [
        { say: 'Now test a genuinely fair die rolled sixty times.', show: ['axes', 'bars'], focus: 'bars', cam: 'wide' },
        { say: 'Counts wobble naturally around ten, like seven and fourteen.', show: ['exp', 'gap'], focus: ['bars', 'gap'], cam: { on: [960, 620], z: 1.32 } }
      ] },
      { id: 'fairscore', scene: 'fairtest', draw: fairScore, beats: [
        { say: 'Its chi-square score is ' + w1(FAIR.chi2) + ', sitting calmly in the middle.', show: ['curve', 'fair'], set: { dropF: 1, over: 1.3 }, focus: 'fair', cam: { on: [520, 445], z: 1.32 } },
        { say: 'A p-value of ' + w2(FAIR.p) + ' looks completely ordinary beside ' + w1(LOADED.chi2) + '.', show: 'loaded', focus: ['fair', 'loaded'], cam: 'wide', pause: 0.7 }
      ] },

      /* ---- formula: light walks over every piece ---- */
      { id: 'formula', scene: 'formula', draw: formula, beats: [
        { say: 'Every piece we built sits in one short formula.', show: 'eq:t', focus: 'eq:t', cam: 'wide' },
        { say: 'O minus E is the gap from observed to expected.', show: fmTrio('gap'), focus: fmLit('gap', ['gap']) },
        { say: 'Squaring keeps every gap positive and magnifies big surprises.', hide: fmTrio('gap'), show: fmTrio('sq'), focus: fmLit('sq', ['gap', 'sq']) }
      ] },
      { id: 'formula2', scene: 'formula', draw: formula, beats: [
        { say: 'Dividing by E scales each square by the expected count.', hide: fmTrio('sq'), show: fmTrio('exp'), focus: fmLit('exp', ['gap', 'sq', 'exp']) },
        { say: 'Sum every face to get chi-square.', hide: fmTrio('exp'), show: ['eq:m:chi', 'eq:p:chi', 'eq:n:chi'], focus: ['eq:t:chi', 'eq:t:sum', 'eq:m:chi', 'eq:p:chi', 'eq:n:chi'], pause: 0.7 }
      ] },

      /* ---- break: N = 6 (E = 1) shatters the smooth curve ---- */
      { id: 'brk', scene: 'brk', draw: brk, beats: [
        { say: 'One warning before you trust the smooth curve.', show: ['curve', 'bars60'], focus: ['curve', 'bars60'], cam: 'wide' },
        { say: 'At sixty rolls, each expected count is ten.', show: 'rule', focus: 'rule' },
        { say: 'Shrink to six rolls so expected counts drop to one.', hide: ['bars60', 'rule'], show: 'bars6', set: { shatter: 1, over: 1.5 }, focus: 'bars6', cam: { on: [800, 490], z: 1.3 } },
        { say: 'The bars become jagged spikes whenever expected counts are under five.', focus: ['curve', 'bars6'], cam: 'wide', pause: 0.8 }
      ] },

      /* ---- home: die spins, cutaway reveals weighted slug ---- */
      { id: 'home', scene: 'home', draw: home, beats: [
        { say: 'Back to our suspect die.', show: 'die', set: { spin: 1, over: 1.5 }, focus: 'die', cam: 'wide' },
        { say: 'Cut open the one-pip wall: a heavy metal slug pulls six upward.', show: ['lens', 'note'], set: { cut: 1, left: 1, over: 1.2 }, focus: 'lens', cam: { on: [960, 535], z: 1.32 } },
        { say: 'Chi-square of ' + w1(LOADED.chi2) + ' and p of ' + w2(LOADED.p) + ' caught the cheat.', hide: ['lens', 'note'], show: 'res', set: { cut: 0, over: 1.2 }, focus: ['die', 'res'], cam: 'wide', pause: 0.8 }
      ] },

      { id: 'end', card: true, draw: card(['Chi-square test'], 190),
        say: 'Square each surprise, divide by what you expected, and check how rare the total is.' }
    ]
  });
})();
