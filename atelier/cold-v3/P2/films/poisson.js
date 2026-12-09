/* poisson — "Three drops a minute" (The Poisson distribution, adv).

   who:      curious beginner (arithmetical proportions, exponents)
   knows:    counting, averages, multiplying independent chances
   question: A rain gauge averages three drops a minute, falling at random. What is the chance of catching zero, three, or five drops in the next minute?
   hook:     A graduated brass-and-glass rain gauge under steady drizzle catching three drops per minute on average, yet hitting five, zero, and four across three real minutes.
   wrong:    Dividing three drops evenly into one every twenty seconds gives three drops every single minute — steady average does not mean steady rhythm.
   toy:      lambda = 3 drops/min across three real minutes: Minute 1 = [0.09, 0.14, 0.42, 0.62, 0.88] (5 drops), Minute 2 = [] (0 drops), Minute 3 = [0.22, 0.49, 0.68, 0.91] (4 drops); mean = (5 + 0 + 4) / 3 = 3. Slicing Minute 1 at n = 6, 12, 60; building P(0) = 5.0%, P(1) = 14.9%, P(2) = 22.4%, P(3) = 22.4%.
   picture:  The brass-and-glass rain gauge beside a one-minute time bar chopped into finer and finer slices until each slice holds at most one drop.
   chain:    drizzle drifts independently -> enters brass catch-rim -> minute chops into n tiny slices -> each slice holds one coin flip (p = lam / n) -> misses multiply to e^-lam -> k hits multiply lam^k and scramble k! ways -> bars rise as Poisson(lam).
   moments:  hook: steady drizzle vs dry-to-five gauge swing | slice: two early drops trapped in one coarse slice split apart at sixty slices | micro: L.lens on brass lip showing one oblate drop pass a single one-second slice | zero: slices multiplying finer while curve climbs smoothly to e^-3 | buildk: six labelled permutations of three drops glide together and collapse into one | rate: rain thickens and gauge fills as lambda glides 3 -> 8 | break: roof eave dumps bursty clumps, spiking zero to 47.2%.
   terms:    rate parameter (lambda, average drops per window) · independent events (memoryless drops) · factorial (k!, ways to scramble k drops) · Poisson distribution (P(X = k), exact chance of each count)
   breaks:   Rain dripping off a roof eave in bursts of 3 to 5 drops still averages 3 drops/min ([0, 9, 0]), yet drops are no longer independent: zero jumps from 5.0% to 47.2% and big counts fatten the tail.
   remember: Slice time thin enough for one drop at a time, and one steady average sets the exact odds of every count.

   anatomy:  *rolled brass catch-rim lip* (aperture where drops enter) · tapered brass funnel · *inner drip spout* · *graduated glass cylinder* · *collected rainwater + top meniscus* · brass base collar · falling oblate raindrop
   medium:   Steady drizzle streamlines flowing across the sky into the gauge catch-rim; inside the roof-eave break, pooled droplets coalesce into heavy bursts.
   scales:   wide (rain gauge in steady drizzle) · close (horizontal time strip chopped 6 -> 12 -> 60 slices) · micro (L.lens on the brass catch-rim lip magnified to one hair-thin slice and one passing drop).
   doubts:   (1) Why doesn't a steady average guarantee three drops every minute? -> wrong/real (hook scene). (2) How do continuous drop times turn into discrete flips without missing double hits? -> slice scene (0.09 & 0.14 split at 60). (3) Why doesn't multiplying endless misses crush P(0) to zero? -> zero scene (rising curve to e^-3). (4) Why divide by k! when k drops land? -> buildk scene (two swap, six permutations collapse).
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, Geo = F.geo, K = F.kit, E = F.filmEase;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* @harvest barLayout: computes bar rectangles [{ k, val, x, y, w, h, cx, top, base }] on an L.axes scale for discrete series */
  function barLayout(ax, items, opts) {
    opts = opts || {};
    var fill = opts.fill || 0.72;
    var step = items.length > 1 ? Math.abs(ax.sx(items[1].k) - ax.sx(items[0].k)) : (opts.width || 60);
    var bw = opts.bw || Math.min(opts.maxW || 92, step * fill);
    var base = ax.sy(opts.base != null ? opts.base : 0);
    return items.map(function (it) {
      var top = ax.sy(it.v), cx = ax.sx(it.k);
      var h = Math.max(opts.minH || 0, base - top);
      return { k: it.k, val: it.v, x: cx - bw / 2, y: base - h, w: bw, h: h, cx: cx, top: base - h, base: base };
    });
  }

  /* ---------------------------------------------------------------- computed numbers (exact) */
  var LAM = 3, LAM2 = 8;
  var M1 = [0.09, 0.14, 0.42, 0.62, 0.88];   /* 5 drops: 0.09 & 0.14 share slot 0 at n=6, slot 1 at n=12, split at n=60 */
  var M2 = [];                                /* 0 drops */
  var M3 = [0.22, 0.49, 0.68, 0.91];          /* 4 drops */
  var MAVG = (M1.length + M2.length + M3.length) / 3;
  var EVEN3 = [1 / 6, 3 / 6, 5 / 6];

  function fact(k) { var r = 1; for (var i = 2; i <= k; i++) r *= i; return r; }
  function pois(k, lam) { return Math.pow(lam, k) * Math.exp(-lam) / fact(k); }
  function missProb(lam, n) { return Math.pow(1 - lam / n, n); }

  var P0 = pois(0, LAM), P1 = pois(1, LAM), P2 = pois(2, LAM), P3 = pois(3, LAM);
  var SLICES = [6, 12, 60, 6000];
  var MISS = SLICES.map(function (n) { return missProb(LAM, n); });

  /* Clumped break: M ~ Poisson(0.75) gusts/min, each gust drops C in {3, 4, 5} with [0.25, 0.5, 0.25] => E[Y] = 3 exact */
  var BURST_MIN = [0, 9, 0];
  var BURST_AVG = (BURST_MIN[0] + BURST_MIN[1] + BURST_MIN[2]) / 3;
  var CLUMP_PROBS = (function () {
    var maxK = 14, gustRate = 0.75, cDist = { 3: 0.25, 4: 0.50, 5: 0.25 };
    var conv = [[1]];
    for (var m = 1; m <= 5; m++) {
      var prev = conv[m - 1], cur = [];
      for (var i = 0; i <= maxK; i++) cur[i] = 0;
      for (var k = 0; k < prev.length; k++) {
        if (!prev[k]) continue;
        [3, 4, 5].forEach(function (c) {
          if (k + c <= maxK) cur[k + c] += prev[k] * cDist[c];
        });
      }
      conv.push(cur);
    }
    var out = [];
    for (var kk = 0; kk <= maxK; kk++) {
      var p = 0;
      for (var mm = 0; mm <= 5; mm++) p += pois(mm, gustRate) * (conv[mm][kk] || 0);
      out.push(p);
    }
    return out;
  })();

  function wInt(v) { return words(fmt(v, 0)); }
  function wPct(p) { return words(fmt(p * 100, 1)) + ' percent'; }
  function pctTick(v) { return fmt(v * 100, 0) + '%'; }
  function boxPoly(b) { return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]; }

  /* ---------------------------------------------------------------- hero & drop geometry */
  function ellipsePts(cx, cy, rx, ry, n) {
    var pts = [], N = n || 32;
    for (var i = 0; i < N; i++) {
      var t = (i / N) * Math.PI * 2;
      pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
    }
    return pts;
  }

  function arcPts(cx, cy, rx, ry, a0, a1, n) {
    var pts = [], N = n || 20;
    for (var i = 0; i <= N; i++) {
      var t = a0 + (a1 - a0) * (i / N);
      pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
    }
    return pts;
  }

  function dropPts(cx, cy, r, n) {
    var pts = [], N = n || 22;
    for (var i = 0; i < N; i++) {
      var t = (i / N) * Math.PI * 2;
      var st = Math.sin(t), ct = Math.cos(t);
      var w = Math.pow(Math.max(1e-5, (1 - ct) / 2), 0.32);
      var x = cx + r * st * w * 1.05;
      var y = cy + r * (-ct * (ct > 0 ? 1.24 : 0.74));
      pts.push([x, y]);
    }
    return pts;
  }

  function rainDrop(S, x, y, r, seed, opts) {
    var L = F.look, o = opts || {};
    var pts = dropPts(x, y, r, 22);
    L.path(S, pts, { fill: o.color || 'a1', stroke: false, seed: seed });
    if (r >= 9 && !o.noShine) L.shine(S, pts, { light: 135, kind: 'glint', size: Math.max(2, r * 0.14) });
  }

  function drawDropVia(S, via, x, y, r, seed) {
    var L = F.look, pts = via(dropPts(x, y, r, 22));
    L.path(S, pts, { fill: 'a1', stroke: false, seed: seed });
    L.shine(S, pts, { light: 135, kind: 'glint', size: 3.5 });
  }

  /* Hero rain gauge: drawn once in local coords (rim y=-175, glass y=-88..142, base y=142..182), reused everywhere */
  function rainGauge(S, pose, opts) {
    var L = F.look, o = opts || {};
    var lvl = clamp(o.level == null ? 0.35 : o.level, 0, 1);
    var rip = clamp(o.ripple || 0, 0, 1);
    var bead = clamp(o.bead || 0, 0, 1);
    return L.figure(S, o.name || 'gauge', pose, function (P) {
      /* 1. Back recessed brass rim opening */
      var rimBack = P(ellipsePts(0, -175, 88, 16, 32));
      L.path(S, rimBack, { fill: { color: 'a2', tone: 0.58 }, stroke: false, seed: 'grb' });

      /* 2. Graduated glass cylinder */
      var glassPts = P([[-56, -88], [56, -88], [56, 142], [-56, 142]]);
      L.path(S, glassPts, { fill: { color: 'a2', tone: 0.12 }, stroke: false, seed: 'ggl' });

      /* 3. Collected rainwater + meniscus inside glass */
      if (lvl > 0.01) {
        var topY = 142 - 210 * lvl;
        var waterPts = P([[-54, topY], [54, topY], [54, 142], [-54, 142]]);
        L.within(S, glassPts, function () {
          L.path(S, waterPts, { fill: { color: 'a1', tone: 0.36 }, stroke: false, seed: 'gw' });
          L.path(S, P(ellipsePts(0, topY, 54, 8, 28)), { fill: { color: 'a1', tone: 0.62 }, stroke: false, seed: 'gwm' });
          L.path(S, P(arcPts(0, topY, 54, 8, 0, Math.PI, 20)), { color: 'a1', w: P.len(2.5), wobble: 0, seed: 'gwr' });
          if (rip > 0.02 && P.k > 0.55) {
            var rr = 14 + 34 * rip;
            L.path(S, P(ellipsePts(0, topY, rr, rr * 0.15, 22)), { color: 'paper', w: P.len(2), wobble: 0, seed: 'grip' });
          }
        });
      }

      /* 4. Glass walls + right-side scale graduations + glossy glass rim shine */
      L.path(S, P([[-56, -88], [-56, 142]]), { color: 'a2', w: P.len(4), cap: 'butt', wobble: 0, seed: 'ggl1' });
      L.path(S, P([[56, -88], [56, 142]]), { color: 'a2', w: P.len(4), cap: 'butt', wobble: 0, seed: 'ggl2' });
      L.shine(S, glassPts, { light: 135, kind: 'rim', size: P.len(3) });

      L.within(S, glassPts, function () {
        var spoutPts = P([[-15, -88], [15, -88], [7, -64], [0, -52], [-7, -64]]);
        L.path(S, spoutPts, { fill: 'a2', stroke: false, seed: 'gsp' });
        if (bead > 0.05 && P.k > 0.5) {
          var bPts = P(dropPts(0, -45 + 10 * bead, 6.5 * Math.min(1, bead * 1.4), 16));
          L.path(S, bPts, { fill: 'a1', stroke: false, seed: 'gbd' });
        }
        if (P.k > 0.55) {
          for (var i = 1; i <= 7; i++) {
            var ty = 142 - i * 28;
            var tx0 = i % 2 === 0 ? 24 : 36;
            L.line(S, P([[tx0, ty]])[0][0], P([[tx0, ty]])[0][1], P([[54, ty]])[0][0], P([[54, ty]])[0][1], { color: 'a2', w: P.len(2.4), seed: 'gtk' + i });
          }
        }
      });

      /* 5. Conical brass funnel + hatch shading + glint */
      var funnelPts = P([[-88, -172], [88, -172], [58, -88], [-58, -88]]);
      L.path(S, funnelPts, { fill: 'a2', stroke: false, seed: 'gfn' });
      if (P.k > 0.6) {
        L.texture(S, funnelPts, 'hatch', { color: 'paper', angle: 90, grade: 0.72, light: 135, gap: P.len(11), w: P.len(2), seed: 'gfnh' });
      }
      L.shine(S, funnelPts, { light: 135, kind: 'glint', size: P.len(4.5) });

      /* 6. Brass base collar + foot */
      var basePts = P([[-64, 142], [64, 142], [72, 178], [-72, 178]]);
      L.path(S, basePts, { fill: 'a2', stroke: false, seed: 'gbs' });
      if (P.k > 0.6) {
        L.texture(S, basePts, 'hatch', { color: 'paper', angle: 90, grade: 0.65, light: 135, gap: P.len(11), w: P.len(2), seed: 'gbsh' });
      }
      L.shine(S, basePts, { light: 135, kind: 'glint', size: P.len(3.5) });

      /* 7. Rolled brass front catch-rim lip */
      var lipPts = P(arcPts(0, -175, 92, 17, 0, Math.PI, 24));
      L.path(S, lipPts, { color: 'a2', w: P.len(11), cap: 'round', wobble: 0, seed: 'glip' });
      L.path(S, P(arcPts(0, -177, 88, 13, 0.25, Math.PI - 0.5, 16)), { color: 'paper', w: P.len(2.5), cap: 'round', wobble: 0, seed: 'glips' });
    });
  }

  /* Reusable drizzle field above gauge */
  var HOOK_GAUGE_BOX = Geo.box(960 - 92, 660 - 192, 184, 376);
  var SLICE_GAUGE_BOX = Geo.box(250 - 92 * 0.78, 600 - 192 * 0.78, 184 * 0.78, 376 * 0.78);

  function drawSkyDrizzle(S, c, skyBox, gx, gy, seedPrefix, density) {
    var L = F.look;
    var f = K.field({ wind: [22, 340], body: { x: gx, y: gy, r: 96, skin: 18, leave: [85, 85] } });
    var n = density || 7;
    var rake = K.rake(skyBox.x + 20, skyBox.y + 10, skyBox.x + skyBox.w - 20, skyBox.y + 10, n);
    var streams = K.streams(f, rake, { n: 220, box: skyBox });
    L.within(S, boxPoly(skyBox), function () {
      L.flow(S, streams, { t: c.now, w: 3.5, dash: 0.16, every: 1.0, speed: 0.85, color: 'soft', seed: seedPrefix });
    });
  }

  /* ---------------------------------------------------------------- scene "hook" */
  var HOOK_SKY = Geo.box(680, 90, 560, 385);
  var COL_X = 460, COL_W = 110, COL_Y0 = 260, COL_H = 560;
  function colDropY(frac) { return COL_Y0 + frac * COL_H; }
  function drawHook(S, c) {
    var L = F.look;
    var ev = c.v('evenDrop', 0), mi = c.v('minIdx', 0);

    var gLvl = 0.35;
    if (ev > 0.01) gLvl = 0.20 + 0.32 * ev;
    if (mi > 0.01) {
      if (mi <= 1) gLvl = 0.25 + 0.45 * mi;
      else if (mi <= 2) gLvl = 0.70 * (1 - (mi - 1) * 0.92);
      else gLvl = 0.06 + 0.50 * (mi - 2);
    }

    c.part('sky', function () {
      drawSkyDrizzle(S, c, HOOK_SKY, 960, 660, 'hsky', 7);
    });

    c.part('gauge', function () {
      rainGauge(S, { x: 960, y: 660, k: 1.0 }, {
        level: gLvl,
        ripple: (ev > 0.2 || mi > 0.2) ? (c.now * 0.7) % 1 : 0,
        bead: 0.4
      });
    });

    c.part('rate:val', function () {
      L.num(S, fmt(MAVG, 0), 1370, 420, { size: 220, color: 'a2' });
      L.label(S, 'drops / min', 1370, 565, { size: 48, caps: false });
    });

    c.part('rate:term', function () {
      L.term(S, 'rate parameter', 1370, 710, { size: 56 });
      L.eq(S, '\\lambda = 3', 1370, 815, { size: 78 });
    });

    c.part('even:col', function () {
      L.block(S, COL_X - COL_W / 2, COL_Y0, COL_W, COL_H, { color: 'a2', tone: 0.14, seed: 'hevc' });
      L.line(S, COL_X - COL_W / 2, COL_Y0, COL_X - COL_W / 2, COL_Y0 + COL_H, { color: 'a2', w: 4, seed: 'hevl' });
      L.line(S, COL_X + COL_W / 2, COL_Y0, COL_X + COL_W / 2, COL_Y0 + COL_H, { color: 'a2', w: 4, seed: 'hevr' });
      [1 / 3, 2 / 3].forEach(function (f, i) {
        var ty = COL_Y0 + f * COL_H;
        L.line(S, COL_X - COL_W / 2, ty, COL_X + COL_W / 2, ty, { color: 'a2', w: 'guide', seed: 'hevg' + i });
      });
      EVEN3.forEach(function (f, i) {
        var u = clamp(ev * 1.4 - i * 0.22, 0, 1);
        if (u > 0.02) rainDrop(S, COL_X, colDropY(f) - 24 * (1 - E(u)), 17 * Math.min(1, u * 1.5), 'hevd' + i);
      });
    });

    c.part('even:count', function () {
      [0, 1, 2].forEach(function (i) {
        L.num(S, fmt(LAM, 0), 330 + i * 130, 910, { size: 84, color: 'a2' });
      });
    });

    c.part('real:col', function () {
      L.block(S, COL_X - COL_W / 2, COL_Y0, COL_W, COL_H, { color: 'a1', tone: 0.12, seed: 'hrlc' });
      L.line(S, COL_X - COL_W / 2, COL_Y0, COL_X - COL_W / 2, COL_Y0 + COL_H, { color: 'a2', w: 4, seed: 'hrll' });
      L.line(S, COL_X + COL_W / 2, COL_Y0, COL_X + COL_W / 2, COL_Y0 + COL_H, { color: 'a2', w: 4, seed: 'hrlr' });
      var activeList = mi < 1.35 ? M1 : (mi < 2.25 ? M2 : M3);
      var localU = mi < 1.35 ? clamp(mi, 0, 1) : (mi < 2.25 ? 1 : clamp(mi - 2, 0, 1));
      activeList.forEach(function (f, i) {
        var u = clamp(localU * 1.6 - i * 0.14, 0, 1);
        if (u > 0.02) rainDrop(S, COL_X, colDropY(f) - 22 * (1 - E(u)), 16 * Math.min(1, u * 1.5), 'hrld' + i);
      });
    });

    c.part('real:counts', function () {
      var counts = [M1.length, M2.length, M3.length];
      counts.forEach(function (cnt, i) {
        if (mi >= i + 0.15) L.num(S, fmt(cnt, 0), 330 + i * 130, 910, { size: 96, color: i === 1 ? 'a1' : 'a2' });
      });
    });
  }

  /* ---------------------------------------------------------------- scene "slice" */
  var STX = 560, STW = 1200, STY = 470, STH = 140;
  function drawSlice(S, c) {
    var L = F.look;
    var nS = c.v('nSlices', 1);
    var gPose = c.carry(HOOK_GAUGE_BOX, SLICE_GAUGE_BOX, c.v('carry', 0));
    var gk = gPose.w / HOOK_GAUGE_BOX.w;

    c.part('gauge', function () {
      rainGauge(S, { x: gPose.cx, y: gPose.cy, k: gk }, { level: 0.62 });
    });

    c.part('strip:bar', function () {
      L.block(S, STX, STY, STW, STH, { color: 'a2', tone: 0.10, seed: 'slb' });
      L.line(S, STX, STY, STX + STW, STY, { color: 'a2', w: 5, seed: 'slt' });
      L.line(S, STX, STY + STH, STX + STW, STY + STH, { color: 'a2', w: 5, seed: 'slbt' });
      L.line(S, STX, STY - 14, STX, STY + STH + 14, { color: 'a2', w: 5, seed: 'sll' });
      L.line(S, STX + STW, STY - 14, STX + STW, STY + STH + 14, { color: 'a2', w: 5, seed: 'slr' });
      L.label(S, '0s', STX, STY + STH + 56, { size: 46, caps: false });
      L.label(S, '60s', STX + STW, STY + STH + 56, { size: 46, caps: false });
    });

    c.part('strip:drops', function () {
      M1.forEach(function (t, i) {
        rainDrop(S, STX + t * STW, STY + STH / 2, 20, 'sld' + i);
      });
    });

    c.part('tindep', function () {
      L.term(S, 'independent events', 1160, 260, { size: 58 });
    });

    c.part('grid:lines', function () {
      var u6 = clamp((nS - 1) / 5, 0, 1);
      var u12 = clamp((nS - 6) / 6, 0, 1);
      var u60 = clamp((nS - 12) / 48, 0, 1);
      if (u6 > 0.02) {
        for (var i = 1; i < 6; i++) {
          var x6 = STX + (i / 6) * STW;
          L.line(S, x6, STY, x6, STY + STH * u6, { color: 'a2', w: 4, seed: 'sg6' + i });
        }
      }
      if (u12 > 0.02) {
        for (var j = 1; j < 12; j += 2) {
          var x12 = STX + (j / 12) * STW;
          L.line(S, x12, STY, x12, STY + STH * u12, { color: 'a2', w: 3, seed: 'sg12' + j });
        }
      }
      if (u60 > 0.02) {
        for (var m = 1; m < 60; m++) {
          if (m % 5 === 0) continue;
          var x60 = STX + (m / 60) * STW;
          L.line(S, x60, STY, x60, STY + STH * u60, { color: 'a1', w: 2, seed: 'sg60' + m });
        }
      }
    });

    c.part('grid:lab', function () {
      var shownN = nS < 9 ? 6 : (nS < 36 ? 12 : 60);
      L.label(S, fmt(shownN, 0) + ' slices', 1160, 290, { size: 54, caps: false });
    });

    c.part('pair:box', function () {
      var bx = nS > 9 ? STX + STW / 12 : STX;
      var bw = nS > 9 ? STW / 12 : STW / 6;
      L.mark(S, Geo.box(bx + 8, STY + 8, bw - 16, STH - 16), { pad: 8, seed: 'spmk' });
      [0, 1].forEach(function (idx) {
        rainDrop(S, STX + M1[idx] * STW, STY + STH / 2, 20, 'spdr' + idx);
      });
      L.label(S, '2 drops', STX + STW / 12, STY - 110, { size: 52, caps: false });
      L.brace(S, bx + 4, STY + STH + 22, bx + bw - 4, STY + STH + 22, { side: -1, label: '1 slice', size: 46, color: 'a2', seed: 'spbr' });
    });
  }

  /* ---------------------------------------------------------------- scene "micro" */
  function drawMicro(S, c) {
    var L = F.look;
    var dp = c.v('dropPass', 0);
    var gx = 450, gy = 620, gk = 0.90;
    var rimY = gy - 175 * gk;

    c.part('gauge', function () {
      rainGauge(S, { x: gx, y: gy, k: gk }, { level: 0.36 + 0.08 * dp, ripple: dp > 0.68 ? (dp - 0.68) * 3 : 0 });
      var cw = 158, cx0 = gx - cw / 2, cy0 = rimY - 190, ch = 180;
      L.line(S, cx0, cy0, cx0, cy0 + ch, { color: 'a2', w: 3, seed: 'mcl' });
      L.line(S, cx0 + cw, cy0, cx0 + cw, cy0 + ch, { color: 'a2', w: 3, seed: 'mcr' });
      for (var i = 0; i <= 9; i++) {
        var sy = cy0 + (i / 9) * ch;
        L.line(S, cx0, sy, cx0 + cw, sy, { color: i === 8 ? 'a1' : 'a2', w: i === 8 ? 4 : 1.5, seed: 'mcs' + i });
      }
    });

    c.part('lens', function () {
      /* Draw only the local catch-rim lip, funnel entrance, one slice band, and passing drop inside L.lens so bbox stays tight */
      L.lens(S, { at: [gx, rimY - 10], r: 44, to: [1250, 420], R: 255 }, function (Z) {
        var rimBack = Z(ellipsePts(gx, rimY, 88 * gk, 16 * gk, 32));
        L.path(S, rimBack, { fill: { color: 'a2', tone: 0.52 }, stroke: false, seed: 'lrb' });
        var funTop = Z([[gx - 88 * gk, rimY + 2], [gx + 88 * gk, rimY + 2], [gx + 68 * gk, rimY + 55], [gx - 68 * gk, rimY + 55]]);
        L.path(S, funTop, { fill: 'a2', stroke: false, seed: 'lfn' });
        L.shine(S, funTop, { light: 135, kind: 'glint', size: 12 });

        /* Magnified single slice window right above the rim */
        var slTop = rimY - 24, slBot = rimY - 5;
        var slBand = Z([[gx - 95, slTop], [gx + 95, slTop], [gx + 95, slBot], [gx - 95, slBot]]);
        L.path(S, slBand, { fill: { color: 'a1', tone: 0.22 }, stroke: false, seed: 'lzsl' });
        L.path(S, Z([[gx - 95, slTop], [gx + 95, slTop]]), { color: 'a1', w: 4, wobble: 0, seed: 'lzt' });
        L.path(S, Z([[gx - 95, slBot], [gx + 95, slBot]]), { color: 'a1', w: 4, wobble: 0, seed: 'lzb' });

        /* Magnified oblate raindrop descending through the slice behind front brass lip */
        var dropY = (rimY - 38) + 42 * E(dp);
        drawDropVia(S, Z, gx + 4, dropY, 4.6, 'lzdr');

        /* Rolled brass front catch-rim lip drawn last */
        L.path(S, Z(arcPts(gx, rimY, 92 * gk, 17 * gk, 0, Math.PI, 24)), { color: 'a2', w: 28, cap: 'round', wobble: 0, seed: 'lglip' });
        L.path(S, Z(arcPts(gx, rimY - 2, 88 * gk, 13 * gk, 0.25, Math.PI - 0.5, 16)), { color: 'paper', w: 6, cap: 'round', wobble: 0, seed: 'lglips' });
      });
    });

    c.part('tag:hit', function () {
      L.eq(S, 'p = \\frac{\\lambda}{n}', 1060, 820, { size: 78 });
    });

    c.part('tag:val', function () {
      L.eq(S, '\\frac{3}{60} = 5.0\\%', 1480, 820, { size: 72 });
    });

    c.part('tag:miss', function () {
      L.eq(S, '1 - \\frac{\\lambda}{n}', 1480, 820, { size: 78 });
    });
  }

  /* ---------------------------------------------------------------- scene "zero" */
  var ZERO_AX_BOX = Geo.box(240, 340, 920, 560);
  var ZERO_AX_CFG = {
    x: { dom: [-0.3, 3.3], ticks: [0, 1, 2, 3], fmt: function (v) { return fmt(SLICES[Math.round(v)] || 6, 0); }, label: 'slices (n)' },
    y: { dom: [0, 0.06], ticks: [0, 0.02, 0.04, 0.06], fmt: pctTick, label: 'zero chance' }
  };
  function drawZero(S, c) {
    var L = F.look;
    var step = c.v('step', 0);
    var ax = L.axes(S, ZERO_AX_BOX, Object.assign({ measure: true }, ZERO_AX_CFG));
    var curIdx = clamp(Math.round(step), 0, SLICES.length - 1);
    var curN = SLICES[curIdx];

    c.part('bar', function () {
      var bx = 240, by = 145, bw = 1440, bh = 74;
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.12, seed: 'zbar' });
      L.line(S, bx, by, bx + bw, by, { color: 'a2', w: 4, seed: 'zbt' });
      L.line(S, bx, by + bh, bx + bw, by + bh, { color: 'a2', w: 4, seed: 'zbb' });
      var linesN = Math.min(60, curN);
      for (var i = 0; i <= linesN; i++) {
        var lx = bx + (i / linesN) * bw;
        L.line(S, lx, by, lx, by + bh, { color: curN >= 60 ? 'a1' : 'a2', w: curN >= 60 ? 2 : 3.5, seed: 'zbs' + i });
      }
      L.label(S, fmt(curN, 0) + ' empty slices', 960, 98, { size: 46, caps: false });
    });

    c.part('axes', function () {
      L.axes(S, ZERO_AX_BOX, ZERO_AX_CFG);
    });

    c.part('curve:line', function () {
      var segs = Math.min(SLICES.length - 1, Math.max(0, step));
      var pts = [];
      for (var i = 0; i <= Math.floor(segs); i++) pts.push([ax.sx(i), ax.sy(MISS[i])]);
      var frac = segs - Math.floor(segs);
      if (frac > 0.01 && Math.floor(segs) + 1 < SLICES.length) {
        var k0 = Math.floor(segs);
        pts.push([ax.sx(k0 + frac), ax.sy(MISS[k0] + (MISS[k0 + 1] - MISS[k0]) * frac)]);
      }
      if (pts.length >= 2) L.path(S, pts, { color: 'a2', w: 'data', smooth: false, seed: 'zcl' });
    });

    c.part('curve:pts', function () {
      for (var i = 0; i <= curIdx; i++) {
        L.disc(S, ax.sx(i), ax.sy(MISS[i]), 16, { color: 'a1', seed: 'zdp' + i });
      }
      L.eq(S, '(1 - \\frac{3}{' + fmt(curN, 0) + '})^{' + fmt(curN, 0) + '} = ' + fmt(MISS[curIdx] * 100, 1) + '\\%', 1445, 415, { size: 46 });
    });

    c.part('asym', function () {
      var ay = ax.sy(P0);
      L.line(S, ax.sx(-0.2), ay, ax.sx(3.25), ay, { color: 'a1', w: 'guide', seed: 'zas' });
      L.eq(S, 'e^{-3}', ax.sx(0.35), ay - 46, { size: 54 });
    });

    c.part('p0:hero', function () {
      L.num(S, fmt(P0 * 100, 1) + '%', 1490, 680, { size: 175, color: 'a2' });
      L.eq(S, 'e^{-\\lambda}', 1490, 845, { size: 76 });
    });
  }

  /* ---------------------------------------------------------------- scene "buildk" */
  var BK_SLOTS = 12, BK_X = 300, BK_W = 1320, BK_Y = 380, BK_H = 120;
  function bkSlotX(i) { return BK_X + (i + 0.5) * (BK_W / BK_SLOTS); }
  function drawStripGrid(S, x, y, w, h, n, seed, activeList) {
    var L = F.look;
    L.block(S, x, y, w, h, { color: 'a2', tone: 0.10, seed: seed + 'bg' });
    if (activeList) {
      activeList.forEach(function (idx) {
        var sw = w / n;
        L.block(S, x + idx * sw + 2, y + 2, sw - 4, h - 4, { color: 'a1', tone: 0.24, seed: seed + 'ac' + idx });
      });
    }
    for (var i = 0; i <= n; i++) {
      var lx = x + (i / n) * w;
      L.line(S, lx, y, lx, y + h, { color: 'a2', w: 3, seed: seed + 'ln' + i });
    }
    L.line(S, x, y, x + w, y, { color: 'a2', w: 4, seed: seed + 'tp' });
    L.line(S, x, y + h, x + w, y + h, { color: 'a2', w: 4, seed: seed + 'bt' });
  }

  var PERMS3 = ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'];
  var PERM_SLOTS = [1, 4, 7];
  var PERM_TILES = PERMS3.map(function (lbl, i) {
    var col = i % 2, row = Math.floor(i / 2);
    return Geo.box(360 + col * 720, 260 + row * 165, 480, 74);
  });
  var PERM_TARGET = Geo.box(960 - 450, 375, 900, 120);

  function drawBuildk(S, c) {
    var L = F.look;
    var scan = c.v('scan', 0), swap = c.v('swap', 0), col = c.v('collapse', 0);

    /* Shot 1: k = 1 */
    c.part('strip1', function () {
      var activeSlot = Math.min(BK_SLOTS - 1, Math.floor(scan * (BK_SLOTS - 0.01)));
      drawStripGrid(S, BK_X, BK_Y, BK_W, BK_H, BK_SLOTS, 'bk1', [activeSlot]);
    });
    c.part('d1', function () {
      var activeSlot = Math.min(BK_SLOTS - 1, Math.floor(scan * (BK_SLOTS - 0.01)));
      rainDrop(S, bkSlotX(activeSlot), BK_Y + BK_H / 2, 22, 'bkd1');
    });
    c.part('eq1', function () {
      L.eq(S, 'n \\cdot \\frac{\\lambda}{n} \\cdot e^{-\\lambda} = \\lambda e^{-\\lambda}', 960, 615, { size: 76 });
    });
    c.part('res1', function () {
      L.num(S, fmt(P1 * 100, 1) + '%', 960, 785, { size: 170, color: 'a2' });
    });

    /* Shot 2: k = 2 */
    var sA = 3, sB = 8, xA = bkSlotX(sA), xB = bkSlotX(sB), yM = BK_Y + BK_H / 2;
    c.part('strip2', function () {
      drawStripGrid(S, BK_X, BK_Y, BK_W, BK_H, BK_SLOTS, 'bk2', [sA, sB]);
    });
    c.part('d2', function () {
      var u = E(swap);
      var hA = K.hop([xA, yM], [xB, yM], u, 160);
      var hB = K.hop([xB, yM], [xA, yM], u, -160);
      rainDrop(S, hA.x, hA.y, 22, 'bk2a');
      rainDrop(S, hB.x, hB.y, 22, 'bk2b');
      L.label(S, 'A', hA.x, hA.y - 96, { size: 46, caps: false });
      L.label(S, 'B', hB.x, hB.y + 96, { size: 46, caps: false });
    });
    c.part('res2', function () {
      L.eq(S, '\\frac{\\lambda^{2}}{2} e^{-\\lambda} = ' + fmt(P2 * 100, 1) + '\\%', 960, 680, { size: 84 });
    });

    /* Shot 3: k = 3 */
    c.part('perms', function () {
      PERMS3.forEach(function (lbl, i) {
        var b = K.tweenBox(PERM_TILES[i], PERM_TARGET, E(col), [0, (i % 2 ? -1 : 1) * 30]);
        drawStripGrid(S, b.x, b.y, b.w, b.h, 9, 'pm' + i, PERM_SLOTS);
        PERM_SLOTS.forEach(function (sl, j) {
          var dx = b.x + (sl + 0.5) * (b.w / 9);
          rainDrop(S, dx, b.y + b.h / 2, 13 + 6 * E(col), 'pmd' + i + j);
        });
      });
    });
    c.part('plabs', function () {
      PERMS3.forEach(function (lbl, i) {
        var tb = PERM_TILES[i];
        L.label(S, lbl, tb.x - 36, tb.cy, { size: 44, anchor: 'end', caps: false });
      });
    });
    c.part('t:fact', function () {
      L.term(S, 'factorial', 700, 610, { size: 56 });
      L.eq(S, '3! = 3 \\cdot 2 \\cdot 1 = 6', 1170, 610, { size: 74 });
    });
    c.part('t:res3', function () {
      L.eq(S, '\\frac{\\lambda^{3}}{3!} e^{-\\lambda} = ' + fmt(P3 * 100, 1) + '\\%', 960, 775, { size: 82 });
    });
  }

  /* ---------------------------------------------------------------- scene "dist" */
  var DIST_BOX = Geo.box(260, 220, 1360, 660);
  var DIST_CFG = {
    x: { dom: [-0.5, 8.5], ticks: [0, 3, 6, 8], fmt: function (v) { return fmt(v, 0); }, label: 'drops (k)' },
    y: { dom: [0, 0.28], ticks: [0, 0.1, 0.2], fmt: pctTick, label: 'chance' }
  };
  var DIST_ITEMS = [];
  for (var dk = 0; dk <= 8; dk++) DIST_ITEMS.push({ k: dk, v: pois(dk, LAM) });

  function drawDist(S, c) {
    var L = F.look;
    var grow = c.v('grow', 0);
    var ax = L.axes(S, DIST_BOX, Object.assign({ measure: true }, DIST_CFG));
    var fullBars = barLayout(ax, DIST_ITEMS);

    c.part('axes', function () {
      L.axes(S, DIST_BOX, DIST_CFG);
    });

    c.part('bars', function () {
      fullBars.forEach(function (b, i) {
        var u = clamp(grow * 2.2 - i * 0.14, 0, 1);
        var h = b.h * E(u);
        if (h > 1) L.block(S, b.x, b.base - h, b.w, h, { color: 'a1', seed: 'dbr' + i });
      });
    });

    c.part('t:pois', function () {
      L.term(S, 'Poisson distribution', 1320, 240, { size: 58 });
    });

    c.part('wall', function () {
      var b0 = fullBars[0];
      L.mark(S, Geo.box(b0.x - 10, b0.y - 10, b0.w + 20, b0.h + 20), { pad: 6, seed: 'wmk' });
      L.block(S, b0.x, b0.y, b0.w, b0.h, { color: 'a1', seed: 'wbr0' });
      L.num(S, fmt(P0 * 100, 1) + '%', b0.cx + 12, b0.top - 64, { size: 78, color: 'a2' });
    });

    c.part('tail', function () {
      for (var k = 5; k <= 8; k++) {
        var bk = fullBars[k];
        L.block(S, bk.x, bk.y, bk.w, bk.h, { color: 'a1', seed: 'tbr' + k });
      }
      var b5 = fullBars[5], b8 = fullBars[8];
      L.brace(S, b5.x, b5.top - 48, b8.x + b8.w, b5.top - 48, { side: 1, label: 'tail', size: 50, color: 'a2', seed: 'tbr' });
    });

    c.part('meanMark', function () {
      var mx = ax.sx(LAM);
      L.line(S, mx, DIST_BOX.y + 40, mx, DIST_BOX.y + DIST_BOX.h, { color: 'a2', w: 5, dash: 'guide', seed: 'dmm' });
      L.eq(S, '\\lambda = 3', mx, DIST_BOX.y - 20, { size: 70 });
      L.label(S, 'k = count', 1420, 270, { size: 48, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "formula" */
  var FY = 510, PICY = 200, TERMY = 825;
  var FORM_XS = { lhs: 470, eq: 780, pow: 980, mul: 1110, exp: 1250, fac: 1115 };
  function drawFormulaMini(S, k, cx, cy) {
    if (k === 'lam') {
      rainGauge(S, { x: cx, y: cy + 20, k: 0.42 }, { level: 0.5, name: 'fmlg' });
      rainDrop(S, cx - 28, cy - 68, 9, 'fmld1', { noShine: true });
      rainDrop(S, cx, cy - 82, 9, 'fmld2', { noShine: true });
      rainDrop(S, cx + 28, cy - 64, 9, 'fmld3', { noShine: true });
    } else if (k === 'exp') {
      drawStripGrid(S, cx - 140, cy - 26, 280, 52, 6, 'fmexp');
    } else if (k === 'pow') {
      drawStripGrid(S, cx - 140, cy - 26, 280, 52, 6, 'fmpow', [0, 2, 4]);
      [0, 2, 4].forEach(function (sl, i) {
        rainDrop(S, (cx - 140) + (sl + 0.5) * (280 / 6), cy, 11, 'fmpd' + i, { noShine: true });
      });
    } else if (k === 'fac') {
      [0, 1, 2].forEach(function (r) {
        drawStripGrid(S, cx - 110, cy - 64 + r * 46, 220, 34, 5, 'fmfc' + r, [0, 2, 4]);
      });
    }
  }

  function drawFormula(S, c) {
    var L = F.look;
    var fBoxes = {
      lhs: Geo.box(260, FY - 55, 420, 110),
      lam: Geo.box(915, FY - 135, 78, 110),
      pow: Geo.box(915, FY - 140, 130, 115),
      exp: Geo.box(1160, FY - 140, 185, 115),
      fac: Geo.box(1045, FY + 38, 140, 100)
    };
    var at = { lam: FORM_XS.pow, exp: FORM_XS.exp, pow: FORM_XS.pow, fac: FORM_XS.fac, lhs: 960 };

    ['lam', 'exp', 'pow', 'fac', 'lhs'].forEach(function (k) {
      c.part('eq:m:' + k, function () { L.mark(S, fBoxes[k], { pad: 12, seed: 'fm' + k }); });
    });
    ['lam', 'exp', 'pow', 'fac'].forEach(function (k) {
      c.part('eq:p:' + k, function () { drawFormulaMini(S, k, at[k], PICY); });
    });
    c.part('eq:t:lhs', function () { L.eq(S, 'P(X = k)', FORM_XS.lhs, FY, { size: 90 }); });
    c.part('eq:t:eq', function () { L.eq(S, '=', FORM_XS.eq, FY, { size: 90 }); });
    c.part('eq:t:pow', function () { L.eq(S, '\\lambda^{k}', FORM_XS.pow, FY - 82, { size: 94 }); });
    c.part('eq:t:mul', function () { L.eq(S, '\\cdot', FORM_XS.mul, FY - 82, { size: 94 }); });
    c.part('eq:t:exp', function () { L.eq(S, 'e^{-\\lambda}', FORM_XS.exp, FY - 82, { size: 94 }); });
    c.part('eq:t:bar', function () { L.line(S, 895, FY + 6, 1360, FY + 6, { color: 'a2', w: 9, lint: false, seed: 'fbar' }); });
    c.part('eq:t:fac', function () { L.eq(S, 'k!', FORM_XS.fac, FY + 88, { size: 94 }); });

    c.part('eq:n:lam', function () { L.term(S, 'rate parameter', at.lam, TERMY, { size: 56 }); });
    c.part('eq:n:exp', function () { L.label(S, 'all slices miss', at.exp, TERMY, { size: 52, caps: false }); });
    c.part('eq:n:pow', function () { L.label(S, 'k drop slots', at.pow, TERMY, { size: 52, caps: false }); });
    c.part('eq:n:fac', function () { L.term(S, 'factorial', at.fac, TERMY, { size: 56 }); });
    c.part('eq:n:lhs', function () { L.term(S, 'Poisson distribution', 960, TERMY, { size: 58 }); });
  }

  /* ---------------------------------------------------------------- scene "rate" */
  var RATE_BOX = Geo.box(615, 270, 1045, 600);
  var RATE_CFG = {
    x: { dom: [-0.5, 14.5], ticks: [0, 4, 8, 12], fmt: function (v) { return fmt(v, 0); }, label: 'k' },
    y: { dom: [0, 0.25], ticks: [0, 0.1, 0.2], fmt: pctTick, label: 'chance' }
  };
  function drawRate(S, c) {
    var L = F.look;
    var lam = c.v('lam', LAM);
    var ax = L.axes(S, RATE_BOX, Object.assign({ measure: true }, RATE_CFG));
    var items = [];
    for (var k = 0; k <= 14; k++) items.push({ k: k, v: pois(k, lam) });
    var bars = barLayout(ax, items);
    var lvl = clamp(0.24 + (lam - LAM) / (LAM2 - LAM) * 0.68, 0.2, 0.94);

    c.part('gauge', function () {
      drawSkyDrizzle(S, c, Geo.box(150, 100, 290, 330), 300, 620, 'rsky', Math.round(5 + lam * 1.4));
      rainGauge(S, { x: 300, y: 620, k: 0.88 }, { level: lvl, ripple: (c.now * 1.1) % 1 });
    });

    c.part('axes', function () {
      L.axes(S, RATE_BOX, RATE_CFG);
    });

    c.part('bars:hist', function () {
      bars.forEach(function (b, i) {
        if (b.h > 1.5) L.block(S, b.x, b.y, b.w, b.h, { color: 'a1', seed: 'rbr' + i });
      });
    });

    c.part('bars:lam', function () {
      L.eq(S, '\\lambda = ' + fmt(lam, 1), 1460, 190, { size: 78 });
    });

    c.part('zeroZoom', function () {
      var b0 = bars[0];
      L.mark(S, Geo.box(b0.x - 12, b0.base - 30, b0.w + 24, 42), { pad: 6, seed: 'rzmk' });
      L.num(S, '0.03%', b0.cx + 12, b0.base - 285, { size: 88, color: 'a2' });
      L.arrow(S, b0.cx + 12, b0.base - 215, b0.cx + 12, b0.base - 40, { color: 'a2', w: 5, seed: 'rzar' });
    });
  }

  /* ---------------------------------------------------------------- scene "clump" */
  function drawClump(S, c) {
    var L = F.look;
    var drip = c.v('drip', 0);
    var gLvl = clamp(0.06 + (drip > 0.55 ? (drip - 0.55) / 0.45 * 0.62 : 0), 0.05, 0.72);

    c.part('eave', function () {
      var woodPts = [[610, 140], [960, 230], [945, 290], [595, 200]];
      L.path(S, woodPts, { fill: { color: 'a2', tone: 0.25 }, stroke: false, seed: 'cew' });
      L.texture(S, woodPts, 'grain', { color: 'a2', grade: 0.5, light: 135, seed: 'cewg' });
      var flashPts = [[610, 132], [984, 226], [970, 248], [606, 154]];
      L.path(S, flashPts, { fill: 'a2', stroke: false, seed: 'cefl' });
      L.shine(S, flashPts, { light: 135, kind: 'glint', size: 4 });
    });

    c.part('gauge', function () {
      rainGauge(S, { x: 960, y: 670, k: 0.94 }, { level: gLvl, ripple: drip > 0.65 ? ((drip - 0.65) * 2.8) % 1 : 0 });
    });

    c.part('bursts', function () {
      var swell = clamp(drip / 0.30, 0, 1);
      if (drip < 0.30) {
        rainDrop(S, 960, 260 + 18 * swell, 10 + 14 * swell, 'csw');
      } else {
        var fall = clamp((drip - 0.28) / 0.72, 0, 1);
        var leadY = 278 + E(fall) * 218;
        var offsets = [[-26, -96], [22, -74], [-8, -50], [26, -24], [-16, 0]];
        offsets.forEach(function (off, i) {
          var y = leadY + off[1];
          if (y >= 260 && y <= 506) rainDrop(S, 960 + off[0], y, 16, 'cbp' + i);
        });
      }
    });

    c.part('counts', function () {
      BURST_MIN.forEach(function (cnt, i) {
        L.num(S, fmt(cnt, 0), 1300 + i * 150, 560, { size: 125, color: cnt === 0 ? 'a1' : 'a2' });
      });
      L.label(S, 'drops / min', 1450, 705, { size: 48, caps: false });
    });
  }

  /* ---------------------------------------------------------------- scene "breakplot" */
  var BREAK_BOX = Geo.box(260, 210, 1360, 670);
  var BREAK_CFG = {
    x: { dom: [-0.5, 12.5], ticks: [0, 4, 8, 12], fmt: function (v) { return fmt(v, 0); }, label: 'drops (k)' },
    y: { dom: [0, 0.52], ticks: [0, 0.15, 0.30, 0.45], fmt: pctTick, label: 'chance' }
  };
  var CLUMP_ITEMS = [];
  var POIS_CURVE_ITEMS = [];
  for (var bk = 0; bk <= 12; bk++) {
    CLUMP_ITEMS.push({ k: bk, v: CLUMP_PROBS[bk] });
    POIS_CURVE_ITEMS.push({ k: bk, v: pois(bk, LAM) });
  }

  function drawBreakplot(S, c) {
    var L = F.look;
    var ax = L.axes(S, BREAK_BOX, Object.assign({ measure: true }, BREAK_CFG));
    var cBars = barLayout(ax, CLUMP_ITEMS);

    c.part('axes', function () {
      L.axes(S, BREAK_BOX, BREAK_CFG);
    });

    c.part('clumpBars', function () {
      cBars.forEach(function (b, i) {
        if (b.h > 1.5) L.block(S, b.x, b.y, b.w, b.h, { color: 'a1', seed: 'bkb' + i });
      });
    });

    c.part('poisCurve', function () {
      var pts = POIS_CURVE_ITEMS.map(function (it) { return [ax.sx(it.k), ax.sy(it.v)]; });
      L.path(S, pts, { color: 'a2', w: 'data', smooth: false, seed: 'bkpc' });
      pts.forEach(function (p, i) { L.disc(S, p[0], p[1], 11, { color: 'a2', seed: 'bkpcd' + i }); });
      L.label(S, 'Poisson', ax.sx(3) + 120, ax.sy(P3) - 62, { size: 46, caps: false });
    });

    c.part('spikeLab', function () {
      var b0 = cBars[0];
      L.block(S, b0.x, b0.y, b0.w, b0.h, { color: 'a1', seed: 'bksp0' });
      L.num(S, fmt(CLUMP_PROBS[0] * 100, 1) + '%', b0.cx + 130, b0.top + 30, { size: 108, color: 'a1', anchor: 'start' });
      L.label(S, 'dry zeros', b0.cx + 130, b0.top + 108, { size: 46, caps: false, anchor: 'start' });
    });
  }

  /* ---------------------------------------------------------------- scene "home" */
  var MINI_BOX = Geo.box(960, 290, 740, 480);
  var MINI_CFG = {
    x: { dom: [-0.5, 8.5], ticks: [0, 3, 6, 8], fmt: function (v) { return fmt(v, 0); }, label: 'k' },
    y: { dom: [0, 0.28], ticks: [0, 0.1, 0.2], fmt: pctTick }
  };
  function drawHome(S, c) {
    var L = F.look;
    var ax = L.axes(S, MINI_BOX, Object.assign({ measure: true }, MINI_CFG));
    var bars = barLayout(ax, DIST_ITEMS);

    c.part('sky', function () {
      drawSkyDrizzle(S, c, Geo.box(240, 90, 540, 345), 510, 620, 'hmsky', 7);
    });

    c.part('gauge', function () {
      rainGauge(S, { x: 510, y: 620, k: 0.96 }, { level: 0.5, ripple: (c.now * 0.7) % 1 });
    });

    c.part('mini', function () {
      L.axes(S, MINI_BOX, MINI_CFG);
      bars.forEach(function (b, i) { L.block(S, b.x, b.y, b.w, b.h, { color: 'a1', seed: 'hmbr' + i }); });
      var pts = DIST_ITEMS.map(function (it) { return [ax.sx(it.k), ax.sy(it.v)]; });
      L.path(S, pts, { color: 'a2', w: 'data', smooth: false, seed: 'hmcrv' });
    });
  }

  /* ---------------------------------------------------------------- shots & beats */
  F.film({ id: 'poisson', name: 'Three drops a minute', voice: 'af_heart', shots: [
    /* ---- 0. title ---- */
    { id: 'title', card: true,
      say: 'A rain gauge catches three drops a minute on average.',
      draw: function (S) { F.look.card(S, ['Three drops', 'a minute']); } },

    /* ---- 1. hook: gauge in drizzle, wrong guess, real three minutes ---- */
    { id: 'hook', scene: 'hook', draw: drawHook, beats: [
      { say: 'Place a glass rain gauge under steady drizzle.', show: ['sky', 'gauge'], focus: 'gauge', cam: 'wide' },
      { say: 'Across a storm, it averages ' + wInt(MAVG) + ' drops per minute.', show: 'rate:val', focus: ['gauge', 'rate:val'], cam: { on: ['gauge', 'rate:val'], fit: 0.65 } },
      { say: 'The books call that steady rate lambda.', show: 'rate:term', focus: ['rate:val', 'rate:term'], cam: { on: ['rate:val', 'rate:term'], z: 1.3 } }
    ] },
    { id: 'wrong', scene: 'hook', draw: drawHook, beats: [
      { say: 'You might guess one drop lands every twenty seconds.', hide: ['rate:term'], show: 'even:col', focus: 'even:col', cam: 'wide', set: { evenDrop: 1, over: 1.6 } },
      { say: 'If rain ticked like clockwork, every minute would catch ' + wInt(LAM) + '.', show: 'even:count', focus: ['even:col', 'even:count'] }
    ] },
    { id: 'real', scene: 'hook', draw: drawHook, beats: [
      { say: 'Real drops fall at random, so minutes swing wildly.', hide: ['even:col', 'even:count'], show: 'real:col', focus: 'real:col', set: { minIdx: 1, over: 1.8 } },
      { say: 'Three minutes catch ' + wInt(M1.length) + ', ' + wInt(M2.length) + ', and ' + wInt(M3.length) + '.', set: { minIdx: 3, over: 2.2 }, show: 'real:counts', focus: 'real:counts' },
      { say: 'Still averaging ' + wInt(MAVG) + ', what is the chance of each count?', hide: ['real:col', 'real:counts'], focus: ['gauge', 'rate:val'], cam: { on: ['gauge', 'rate:val'], fit: 0.68 }, pause: 0.7 }
    ] },

    /* ---- 2. slice: continuous minute chopped 6 -> 12 -> 60 ---- */
    { id: 'indep', scene: 'slice', draw: drawSlice, min: 7,
      say: 'Think first: how can continuous time give exact count odds?',
      show: ['gauge', 'strip'], focus: 'strip:drops', set: { carry: 1, over: 1.2 }, cam: 'wide', pause: 1.2 },
    { id: 'indep2', scene: 'slice', draw: drawSlice, beats: [
      { say: 'Each drop lands with no memory of the last.', show: 'tindep', focus: ['strip:drops', 'tindep'] },
      { say: 'These are independent events along a sixty-second strip.', focus: ['strip:bar', 'tindep'] }
    ] },
    { id: 'chop6', scene: 'slice', draw: drawSlice, beats: [
      { say: 'First, chop the minute into six slices.', hide: 'tindep', show: ['grid:lines', 'grid:lab'], focus: ['strip:bar', 'grid'], set: { nSlices: 6, over: 0.9 } },
      { say: 'Wait: two early drops share one box.', hide: ['grid:lab', 'gauge'], show: 'pair:box', focus: 'pair:box', cam: { on: 'pair:box', z: 1.42 } }
    ] },
    { id: 'chop60', scene: 'slice', draw: drawSlice, beats: [
      { say: 'Cut to twelve slices, and both still crowd together.', set: { nSlices: 12, over: 0.9 }, focus: 'pair:box' },
      { say: 'Slice into sixty seconds, and the pair separates cleanly.', set: { nSlices: 60, over: 1.2 }, show: ['grid:lab', 'gauge'], cam: 'wide', focus: ['grid', 'strip:drops'] },
      { say: 'At tiny slices, each holds one drop or none.', hide: 'pair:box', focus: ['grid', 'strip:drops'], pause: 0.6 }
    ] },

    /* ---- 3. micro: L.lens on brass catch-rim lip and one hair-thin slice ---- */
    { id: 'zoom', scene: 'micro', draw: drawMicro, beats: [
      { say: 'Zoom onto the brass lip where one slice enters.', show: ['gauge', 'lens'], focus: 'lens', cam: 'wide' },
      { say: 'Inside one second, a drop falls in or misses.', set: { dropPass: 1, over: 1.6 }, focus: 'lens', cam: { on: 'lens', z: 1.35 } }
    ] },
    { id: 'coin', scene: 'micro', draw: drawMicro, beats: [
      { say: 'With n slices, each slice hits with chance lambda over n.', show: 'tag:hit', focus: ['lens', 'tag:hit'], cam: 'wide' },
      { say: 'At sixty slices for rate ' + wInt(LAM) + ', that equals ' + wPct(LAM / 60) + '.', show: 'tag:val', focus: ['lens', 'tag:val'] },
      { say: 'Missing that slice happens with chance one minus lambda over n.', hide: 'tag:val', show: 'tag:miss', focus: ['lens', 'tag:miss'], pause: 0.6 }
    ] },

    /* ---- 4. zero: multiplying misses to e^-lambda ---- */
    { id: 'empty', scene: 'zero', draw: drawZero, beats: [
      { say: 'To catch zero drops, every single slice must miss.', show: ['bar', 'axes'], focus: 'bar', cam: 'wide' },
      { say: 'Six slices multiply six misses to ' + wPct(MISS[0]) + '.', show: 'curve', set: { step: 0, over: 0.6 }, focus: ['bar', 'curve:pts'] },
      { say: 'Twelve reach ' + wPct(MISS[1]) + ', and sixty climb to ' + wPct(MISS[2]) + '.', set: { step: 2, over: 1.6 }, focus: ['bar', 'curve:pts'] }
    ] },
    { id: 'limit', scene: 'zero', draw: drawZero, beats: [
      { say: 'Why does multiplying endless misses not shrink to zero?', hide: ['axes', 'bar'], set: { step: 3, over: 1.2 }, focus: 'curve:pts', cam: { on: [1010, 560], z: 1.32 } },
      { say: 'More slices multiply more terms, each pulling closer to one.', show: ['axes', 'bar', 'asym'], focus: ['curve:pts', 'asym'], cam: 'wide' },
      { say: 'They balance at e to the minus lambda, ' + wPct(P0) + '.', show: 'p0:hero', focus: ['asym', 'p0:hero'], pause: 0.7 }
    ] },

    /* ---- 5. buildk: building k = 1, 2, 3 by hand ---- */
    { id: 'one', scene: 'buildk', draw: drawBuildk, beats: [
      { say: 'Now place one drop in any of the n slices.', show: ['strip1', 'd1'], focus: ['strip1', 'd1'], cam: 'wide' },
      { say: 'You get n slots, each paying lambda over n times misses.', set: { scan: 1, over: 1.6 }, show: 'eq1', focus: ['strip1', 'eq1'] },
      { say: 'The n cancels out, giving ' + wPct(P1) + '.', show: 'res1', focus: ['strip1', 'res1'], pause: 0.5 }
    ] },
    { id: 'two', scene: 'buildk', draw: drawBuildk, beats: [
      { say: 'With two drops, picking two slots gives lambda squared.', hide: ['strip1', 'd1', 'eq1', 'res1'], show: ['strip2', 'd2'], focus: ['strip2', 'd2'] },
      { say: 'Swapping drop A and drop B leaves the same minute.', set: { swap: 1, over: 1.5 }, focus: ['strip2', 'd2'], cam: { on: 'd2', z: 1.3 } },
      { say: 'Divide by two to clear duplicates, giving ' + wPct(P2) + '.', show: 'res2', focus: ['strip2', 'res2'], cam: 'wide', pause: 0.5 }
    ] },
    { id: 'three', scene: 'buildk', draw: drawBuildk, beats: [
      { say: 'Three drops swap across six orders in the same slots.', hide: ['strip2', 'd2', 'res2'], show: ['perms', 'plabs'], focus: ['perms', 'plabs'] },
      { say: 'All six collapse into one indistinguishable catch.', hide: 'plabs', set: { collapse: 1, over: 1.6 }, focus: 'perms' },
      { say: 'Three times two times one is three factorial.', show: ['t:fact', 't:res3'], focus: ['perms', 't'], pause: 0.7 }
    ] },

    /* ---- 6. dist: full Poisson bars and shape ---- */
    { id: 'bars', scene: 'dist', draw: drawDist, beats: [
      { say: 'Stacking every count draws the full bar chart.', show: ['axes', 'bars'], focus: 'bars', cam: 'wide', set: { grow: 1, over: 1.6 } },
      { say: 'This shape is the Poisson distribution for rate ' + wInt(LAM) + '.', show: 't:pois', focus: ['bars', 't:pois'], pause: 0.5 }
    ] },
    { id: 'shape', scene: 'dist', draw: drawDist, beats: [
      { say: 'Zero puts a wall on the left at ' + wPct(P0) + '.', hide: ['t:pois', 'axes'], show: 'wall', focus: 'wall', cam: { on: 'wall', z: 1.42 } },
      { say: 'Rare bursts stretch the right tail past ' + wInt(8) + ' drops.', hide: 'wall', show: 'tail', focus: 'tail', cam: { on: 'tail', fit: 0.55 } },
      { say: 'Lambda is the long-run average; k is one minute count.', hide: 'tail', show: ['axes', 'meanMark'], focus: ['bars', 'meanMark'], cam: 'wide', pause: 0.7 }
    ] },

    /* ---- 7. formula: stacked equation with twin mini-pictures and term labels ---- */
    { id: 'form1', scene: 'formula', draw: drawFormula, beats: [
      { say: 'Put every piece into one clean formula.', show: 'eq:t', focus: 'eq:t', cam: 'wide' },
      { say: 'Lambda is the rate parameter, setting the steady pace.', show: ['eq:m:lam', 'eq:p:lam', 'eq:n:lam'], focus: ['eq:t:pow', 'eq:m:lam', 'eq:p:lam', 'eq:n:lam'] }
    ] },
    { id: 'form2', scene: 'formula', draw: drawFormula, beats: [
      { say: 'E to the minus lambda prices every empty slice.', hide: ['eq:m:lam', 'eq:p:lam', 'eq:n:lam'], show: ['eq:m:exp', 'eq:p:exp', 'eq:n:exp'], focus: ['eq:t:exp', 'eq:m:exp', 'eq:p:exp', 'eq:n:exp'] },
      { say: 'Lambda to the k places k hitting drops.', hide: ['eq:m:exp', 'eq:p:exp', 'eq:n:exp'], show: ['eq:m:pow', 'eq:p:pow', 'eq:n:pow'], focus: ['eq:t:pow', 'eq:m:pow', 'eq:p:pow', 'eq:n:pow'] }
    ] },
    { id: 'form3', scene: 'formula', draw: drawFormula, beats: [
      { say: 'Dividing by k factorial strips out duplicate orders.', hide: ['eq:m:pow', 'eq:p:pow', 'eq:n:pow'], show: ['eq:m:fac', 'eq:p:fac', 'eq:n:fac'], focus: ['eq:t:fac', 'eq:m:fac', 'eq:p:fac', 'eq:n:fac'] },
      { say: 'Together they build the Poisson distribution for count k.', hide: ['eq:m:fac', 'eq:p:fac', 'eq:n:fac'], show: ['eq:m:lhs', 'eq:n:lhs'], focus: ['eq:t', 'eq:m:lhs', 'eq:n:lhs'], pause: 0.8 }
    ] },

    /* ---- 8. rate: second test case lambda 3 -> 8 ---- */
    { id: 'heavier', scene: 'rate', draw: drawRate, beats: [
      { say: 'Start back at rate ' + wInt(LAM) + ' on the probability bars.', show: ['axes', 'bars:hist'], focus: 'bars:hist', cam: 'wide' },
      { say: 'Now turn the rain harder from ' + wInt(LAM) + ' to ' + wInt(LAM2) + '.', show: ['gauge', 'bars:lam'], focus: ['gauge', 'bars'], set: { lam: LAM2, over: 2.6, as: 'linear' } },
      { say: 'Catching zero drops almost vanishes as rain pours.', hide: ['axes', 'gauge', 'bars:lam'], show: 'zeroZoom', focus: 'zeroZoom', cam: { on: 'zeroZoom', z: 1.65 } }
    ] },
    { id: 'bell', scene: 'rate', draw: drawRate, beats: [
      { say: 'The peak marches to ' + wInt(LAM2) + ', turning symmetric like a bell.', hide: 'zeroZoom', show: ['axes', 'gauge', 'bars:lam'], focus: 'bars', cam: 'wide', pause: 0.7 }
    ] },

    /* ---- 9. clump: break case — roof eave breaks independence ---- */
    { id: 'clump', scene: 'clump', draw: drawClump, beats: [
      { say: 'One trap breaks this: slide beneath a dripping roof eave.', show: ['eave', 'gauge'], focus: ['eave', 'gauge'], cam: 'wide' },
      { say: 'Water pools until ' + wInt(4) + ' or ' + wInt(5) + ' drops dump together.', set: { drip: 1, over: 1.8 }, show: 'bursts', focus: ['eave', 'bursts'], cam: { on: ['eave', 'bursts'], z: 1.35 } },
      { say: 'Minutes catch ' + wInt(BURST_MIN[0]) + ', ' + wInt(BURST_MIN[1]) + ', and ' + wInt(BURST_MIN[2]) + ': averaging ' + wInt(BURST_AVG) + ', never independent.', show: 'counts', focus: ['gauge', 'counts'], cam: 'wide', pause: 0.7 }
    ] },

    /* ---- 10. breakplot: Poisson curve vs clumped burst bars ---- */
    { id: 'breakplot', scene: 'breakplot', draw: drawBreakplot, beats: [
      { say: 'First plot our steady Poisson curve at rate ' + wInt(LAM) + '.', show: ['axes', 'poisCurve'], focus: 'poisCurve', cam: 'wide' },
      { say: 'Now place those roof-eave bursts beside it.', show: 'clumpBars', focus: ['poisCurve', 'clumpBars'] },
      { say: 'Dry zeros leap from ' + wPct(P0) + ' to ' + wPct(CLUMP_PROBS[0]) + '.', hide: ['axes', 'poisCurve'], show: 'spikeLab', focus: 'spikeLab', cam: { on: 'spikeLab', z: 1.45 } },
      { say: 'When drops trigger neighbors, the Poisson rule fails.', hide: 'spikeLab', show: ['axes', 'poisCurve'], focus: ['poisCurve', 'clumpBars'], cam: 'wide', pause: 0.7 }
    ] },

    /* ---- 11. home & end ---- */
    { id: 'home', scene: 'home', draw: drawHome, beats: [
      { say: 'Back in open drizzle, every drop falls alone.', show: ['sky', 'gauge'], focus: 'gauge', cam: { on: 'gauge', z: 1.45 } },
      { say: 'Chop time thin and one steady rate predicts every count.', show: 'mini', focus: ['gauge', 'mini'], cam: 'wide', pause: 0.8 }
    ] },
    { id: 'end', card: true,
      say: 'That is the Poisson distribution: independent hits from one steady rate.',
      draw: function (S) { F.look.card(S, ['Poisson', 'distribution']); } }
  ] });
})();
