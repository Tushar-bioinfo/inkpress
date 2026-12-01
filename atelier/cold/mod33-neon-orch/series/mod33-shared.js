/* Shared by every episode of the series "mod33" (Screening Tests (Module 3.3)).
   Loaded before each film that says Fable.film({ series: 'mod33', part: N, ... }).
   Holds exact screening counts/formulas, Overprint ink roles, hero cassette figure,
   micro capture-line renderer, lab gold-standard tube, and cohort/table helpers. */
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;

  function metrics(c) {
    var tp = c.tp, fp = c.fp, fn = c.fn, tn = c.tn;
    var pos = tp + fp;
    var neg = fn + tn;
    var dis = tp + fn;
    var well = fp + tn;
    var n = pos + neg;
    return {
      tp: tp, fp: fp, fn: fn, tn: tn,
      pos: pos, neg: neg, dis: dis, well: well, n: n,
      prev: n ? dis / n : 0,
      sens: dis ? tp / dis : 0,
      spec: well ? tn / well : 0,
      ppv: pos ? tp / pos : 0,
      npv: neg ? tn / neg : 0,
      acc: n ? (tp + tn) / n : 0,
      fpf: well ? fp / well : 0
    };
  }

  function fromPrevalence(n, prev, sens, spec) {
    var dis = Math.round(n * prev);
    var well = n - dis;
    var tp = Math.round(dis * sens);
    var fn = dis - tp;
    var tn = Math.round(well * spec);
    var fp = well - tn;
    return metrics({ tp: tp, fp: fp, fn: fn, tn: tn });
  }

  var DATA = {
    cohort100: metrics({ tp: 24, fp: 14, fn: 6, tn: 56 }),
    choleraBalochistan: metrics({ tp: 200, fp: 46, fn: 30, tn: 724 }),
    yellowFeverBreak: metrics({ tp: 32, fp: 52, fn: 218, tn: 9698 }),
    choleraSweep: [0.05, 0.15, 0.25, 0.35, 0.45].map(function (p) {
      return fromPrevalence(1000, p, 0.90, 0.94);
    }),
    yellowFeverWeekly: fromPrevalence(1000, 0.02, 0.95, 0.90),
    niptTrap: fromPrevalence(10000, 0.01, 0.99, 0.99)
  };

  var INK = {
    disease: 'a1',
    healthy: 'a2',
    light: 135
  };

  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  /* Rounded rectangle polygon in clockwise/CCW point loop */
  function roundRect(x, y, w, h, r, segs) {
    var s = segs || 6;
    var rr = Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    if (rr <= 0) {
      return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    }
    var pts = [];
    var corners = [
      [x + w - rr, y + rr, -Math.PI / 2, 0],
      [x + w - rr, y + h - rr, 0, Math.PI / 2],
      [x + rr, y + h - rr, Math.PI / 2, Math.PI],
      [x + rr, y + rr, Math.PI, Math.PI * 1.5]
    ];
    for (var ci = 0; ci < 4; ci++) {
      var cc = corners[ci];
      for (var i = 0; i <= s; i++) {
        var a = cc[2] + (cc[3] - cc[2]) * (i / s);
        pts.push([cc[0] + rr * Math.cos(a), cc[1] + rr * Math.sin(a)]);
      }
    }
    return pts;
  }

  function circlePts(cx, cy, r, n) {
    var segs = n || 32;
    var pts = [];
    for (var i = 0; i < segs; i++) {
      var a = (i / segs) * Math.PI * 2;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return pts;
  }

  function antibodyY(cx, cy, h, angDeg) {
    var rad = ((angDeg || 0) * Math.PI) / 180;
    function rot(dx, dy) {
      return [
        cx + dx * Math.cos(rad) - dy * Math.sin(rad),
        cy + dx * Math.sin(rad) + dy * Math.cos(rad)
      ];
    }
    var base = rot(0, 0);
    var fork = rot(0, -h * 0.52);
    var tipL = rot(-h * 0.42, -h);
    var tipR = rot(h * 0.42, -h);
    return {
      stem: [base, fork],
      leftArm: [fork, tipL],
      rightArm: [fork, tipR],
      seatL: rot(-h * 0.24, -h * 0.80),
      seatR: rot(h * 0.24, -h * 0.80),
      fork: fork
    };
  }

  function cassetteAnchor(pose, lx, ly) {
    var k = (pose && pose.k) || 1;
    var rad = (((pose && pose.turn) || 0) * Math.PI) / 180;
    var rx = lx * Math.cos(rad) - ly * Math.sin(rad);
    var ry = lx * Math.sin(rad) + ly * Math.cos(rad);
    return [(pose ? pose.x : 0) + rx * k, (pose ? pose.y : 0) + ry * k];
  }

  /* Hero object: Rapid lateral-flow screening cassette (-340..+340, -105..+105)
     Built back-to-front in cut-paper Overprint style; ZERO text inside L.figure. */
  function drawCassette(S, pose, opts) {
    var L = Fable.look;
    var K = Fable.kit;
    var o = opts || {};
    var cutaway = clamp01(o.cutaway == null ? 0 : o.cutaway);
    var wick = clamp01(o.wick == null ? 0 : o.wick);
    var tBand = clamp01(o.tBand == null ? 0 : o.tBand);
    var cBand = clamp01(o.cBand == null ? 0 : o.cBand);
    var drop = clamp01(o.drop == null ? 0 : o.drop);
    var flowT = o.flowT == null ? 0 : o.flowT;

    return L.figure(S, o.name || 'rdt', pose, function (P) {
      var body = P(roundRect(-340, -105, 680, 210, 28, 7));

      /* 1. Matte plastic cassette body */
      L.path(S, body, { fill: { color: INK.healthy, tone: 0.16 }, stroke: false });
      L.shade(S, body, { light: INK.light, depth: 0.12, kind: 'lines' });
      if (P.k > 0.65) {
        L.texture(S, body, 'contour', {
          color: INK.healthy, n: 2, grade: 0.45, light: INK.light, seed: 'cas-c'
        });
      }

      /* Molded seam + grip ridges at the right thumb tab */
      L.within(S, body, function () {
        for (var gi = 0; gi < 4; gi++) {
          var gx = 266 + gi * 15;
          L.path(S, P([[gx, -58], [gx, 58]]), {
            color: INK.healthy, w: P.len(3.5), cap: 'butt', wobble: 0
          });
        }
        /* Subtle outer plastic bevel ridge along top/bottom */
        L.path(S, P([[-312, -88], [312, -88]]), {
          color: 'paper', w: P.len(3), cap: 'butt', wobble: 0
        });
      });

      /* 2. Cutaway internal lateral-flow strip or recessed window frame */
      if (cutaway > 0.04) {
        var cutBox = P(roundRect(-276, -54, 562, 108, 12, 4));
        L.path(S, cutBox, { fill: 'paper', stroke: false });
        L.path(S, cutBox, { color: INK.healthy, w: P.len(2.5), closed: true, wobble: 0 });

        var samplePad = P(roundRect(-266, -40, 88, 80, 5, 3));
        var conjPad = P(roundRect(-184, -40, 76, 80, 4, 3));
        var ncStrip = P(roundRect(-114, -40, 310, 80, 2, 2));
        var wickPad = P(roundRect(190, -40, 88, 80, 5, 3));

        /* Nitrocellulose membrane base */
        L.path(S, ncStrip, { fill: 'paper', stroke: false });
        if (P.k > 0.8) {
          L.texture(S, ncStrip, 'grain', { color: INK.healthy, grade: 0.25, seed: 'nc-g' });
        }

        /* Sample pad (leftmost cellulose weave) */
        L.path(S, samplePad, {
          fill: { color: INK.healthy, tone: 0.14 * cutaway }, stroke: false
        });
        L.texture(S, samplePad, 'weave', { color: INK.healthy, gap: P.len(11), seed: 'sp-w' });

        /* Conjugate release pad (stored pink marker beads) */
        L.path(S, conjPad, {
          fill: { color: INK.disease, tone: 0.28 * cutaway }, stroke: false
        });
        L.texture(S, conjPad, 'stipple', { color: INK.disease, gap: P.len(10), seed: 'cp-s' });

        /* Absorbent wicking pad (right blotter) */
        L.path(S, wickPad, {
          fill: { color: INK.healthy, tone: 0.22 * cutaway }, stroke: false
        });
        L.texture(S, wickPad, 'hatch', {
          color: INK.healthy, cross: true, gap: P.len(12), seed: 'wp-h'
        });

        /* Pad overlap seams */
        L.path(S, P([[-180, -40], [-180, 40]]), { color: INK.healthy, w: P.len(2), wobble: 0 });
        L.path(S, P([[-110, -40], [-110, 40]]), { color: INK.disease, w: P.len(2), wobble: 0 });
        L.path(S, P([[192, -40], [192, 40]]), { color: INK.healthy, w: P.len(2), wobble: 0 });
      } else {
        /* Intact reading window bevel */
        var winBevel = P(roundRect(-52, -52, 248, 104, 14, 4));
        L.path(S, winBevel, { fill: { color: INK.healthy, tone: 0.28 }, stroke: false });
      }

      /* Reading window cutout on top of membrane */
      var winSlot = P(roundRect(-38, -40, 220, 80, 8, 4));
      if (cutaway < 0.05) {
        L.path(S, winSlot, { fill: 'paper', stroke: false });
      } else {
        /* Dashed window outline over cutaway so viewer keeps spatial anchor */
        L.path(S, winSlot, { color: INK.healthy, w: P.len(2), dash: [10, 8], closed: true, wobble: 0 });
      }

      /* 3. Capillary wicking front clipped to visible strip */
      var flowClip = cutaway > 0.04 ? P(roundRect(-266, -40, 544, 80, 4, 2)) : winSlot;
      if (wick > 0.01) {
        var frontX = -236 + wick * 504;
        var edgePts = K.wave([[-1, -42], [0, 42]], {
          amp: 4, len: 26, t: flowT, speed: 2.2, from: 0, rough: 1
        });
        var fluidPoly = [[-270, -42], [frontX - 4, -42]];
        for (var ei = 0; ei < edgePts.length; ei++) {
          fluidPoly.push([frontX + edgePts[ei][0], edgePts[ei][1]]);
        }
        fluidPoly.push([-270, 42]);

        L.within(S, flowClip, function () {
          L.path(S, P(fluidPoly), { fill: { color: INK.disease, tone: 0.14 }, stroke: false });
          /* Live moving capillary stream filaments */
          var spanStart = -250;
          var spanEnd = Math.max(spanStart + 10, frontX - 6);
          for (var li = -1; li <= 1; li++) {
            var sy = li * 20;
            L.along(S, P([[spanStart, sy], [spanEnd, sy]]), {
              pitch: P.len(36),
              mark: 'dash',
              len: P.len(16),
              w: P.len(2.5),
              shift: (flowT * 85) % 36,
              color: INK.disease
            });
          }
          /* Traveling marker dots once past conjugate pad */
          if (wick > 0.24) {
            var dotStart = Math.max(-175, frontX - 240);
            L.along(S, P([[dotStart, -10], [spanEnd, -10]]), {
              pitch: P.len(28),
              mark: 'dot',
              len: P.len(4.5),
              w: P.len(4.5),
              shift: (flowT * 75) % 28,
              color: INK.disease
            });
          }
        });
      }

      /* 4. Capture Test Line (T at x=+28) and Control Line (C at x=+124) */
      L.within(S, winSlot, function () {
        if (tBand > 0.02) {
          var tbPts = P(roundRect(20, -40, 16, 80, 2, 2));
          L.path(S, tbPts, { fill: { color: INK.disease, tone: 0.25 + 0.72 * tBand }, stroke: false });
        } else {
          /* Faint ghost capture zone guide */
          L.path(S, P([[28, -36], [28, 36]]), {
            color: INK.healthy, w: P.len(1.5), dash: [4, 6], wobble: 0
          });
        }
        if (cBand > 0.02) {
          var cbPts = P(roundRect(116, -40, 16, 80, 2, 2));
          L.path(S, cbPts, { fill: { color: INK.healthy, tone: 0.25 + 0.72 * cBand }, stroke: false });
        }
      });

      /* Molded notches on plastic frame directly above T and C (no text inside figure) */
      L.path(S, P([[28, -56], [28, -68]]), { color: INK.disease, w: P.len(4), cap: 'butt', wobble: 0 });
      L.path(S, P([[124, -56], [124, -68]]), { color: INK.healthy, w: P.len(4), cap: 'butt', wobble: 0 });

      /* 5. Sample well crater at x=-230 (drawn over sample pad edge when intact, beside it in cutaway) */
      var wellRim = P(circlePts(-230, 0, 38, 32));
      var wellCup = P(circlePts(-230, 0, 25, 28));
      L.path(S, wellRim, { fill: { color: INK.healthy, tone: 0.26 - 0.14 * cutaway }, stroke: false });
      L.path(S, wellCup, { fill: 'paper', stroke: false });
      L.path(S, wellCup, { color: INK.healthy, w: P.len(2.5), closed: true, wobble: 0 });

      /* 6. Wet specimen pool + falling drop (glint ONLY on wet liquid) */
      if (drop > 0.02) {
        var poolR = 21 * clamp01((drop - 0.35) / 0.65);
        if (poolR > 2) {
          var poolPts = P(circlePts(-230, 0, poolR, 24));
          L.path(S, poolPts, { fill: { color: INK.disease, tone: 0.55 }, stroke: false });
          if (P.k > 0.7) {
            L.shine(S, poolPts, { light: INK.light, kind: 'glint', size: 0.35, at: 0.25 });
          }
        }
        if (drop < 0.75) {
          var uFall = clamp01(drop / 0.75);
          var dy = -145 + 145 * uFall * uFall;
          var dropPts = P([
            [-230, dy - 22],
            [-217, dy + 2],
            [-220, dy + 14],
            [-230, dy + 18],
            [-240, dy + 14],
            [-243, dy + 2]
          ]);
          L.path(S, dropPts, { fill: { color: INK.disease, tone: 0.78 }, stroke: false });
          L.shine(S, dropPts, { light: INK.light, kind: 'glint', size: 0.4, at: 0.3 });
        }
      }
    });
  }

  /* Micro view inside L.lens: shows Y-shaped capture antibodies along the T-line,
     live capillary flow field (slower near membrane wall, faster mid-stream),
     and why true capture / false negative (low load) / false positive (cross-reactivity) happen.
     All coordinates are relative to `at = [ax, ay]` within radius `r`, mapped through `Z`.
     ZERO text drawn inside L.lens. */
  function drawMicroCapture(S, Z, at, r, opts) {
    var L = Fable.look;
    var K = Fable.kit;
    var o = opts || {};
    var mode = o.mode == null ? 0 : o.mode; // 0 = true capture, 1 = false neg (low load), 2 = false pos (cross-react)
    var bind = clamp01(o.bind == null ? 1 : o.bind);
    var t = o.t == null ? 0 : o.t;
    var ax = at[0], ay = at[1];

    function pt(lx, ly) {
      return [ax + lx * r, ay + ly * r];
    }
    function poly(pts) {
      return Z(pts.map(function (p) { return pt(p[0], p[1]); }));
    }

    /* Nitrocellulose floor bar across bottom of lens */
    var floorPts = poly([[-1.05, 0.56], [1.05, 0.56], [1.05, 1.05], [-1.05, 1.05]]);
    L.path(S, floorPts, { fill: { color: INK.healthy, tone: 0.16 }, stroke: false });
    L.path(S, poly([[-1.02, 0.56], [1.02, 0.56]]), { color: INK.healthy, w: 3, wobble: 0 });

    /* Capillary fluid streams above floor (faster in upper center, slower near floor) */
    var field = K.field({
      wind: [r * 1.4, 0],
      body: { x: ax, y: ay + 0.50 * r, r: 0.25 * r, skin: 0.12 * r, leave: [70, 110] }
    });
    var streams = K.streams(
      field,
      K.rake(ax - r * 0.95, ay - r * 0.65, ax - r * 0.95, ay + r * 0.35, 6),
      { n: 90, box: { x: ax - r, y: ay - r, w: 2 * r, h: 2 * r } }
    );
    L.flow(S, streams, {
      t: t, w: 2.5, dash: 0.28, every: 0.85, speed: 0.85, via: Z, color: INK.healthy
    });

    /* 5 anchored Y-shaped capture antibodies along the T-line floor */
    var slots = [-0.64, -0.32, 0, 0.32, 0.64];
    for (var si = 0; si < slots.length; si++) {
      var ab = antibodyY(slots[si], 0.56, 0.44, 0);
      L.path(S, poly(ab.stem), { color: INK.healthy, w: 5, cap: 'round', wobble: 0 });
      L.path(S, poly(ab.leftArm), { color: INK.healthy, w: 4.5, cap: 'round', wobble: 0 });
      L.path(S, poly(ab.rightArm), { color: INK.healthy, w: 4.5, cap: 'round', wobble: 0 });

      /* Bound complexes in mode 0 (true positives) or mode 2 (cross-reacting debris) */
      if (mode < 0.5) {
        var bCount = Math.round(bind * 5);
        if (si < bCount) {
          var agPos = Z([pt(slots[si], 0.20)])[0];
          L.disc(S, agPos[0], agPos[1], 14, { color: INK.disease });
          /* Pink conjugate tag dot attached atop antigen */
          var tagPos = Z([pt(slots[si], 0.04)])[0];
          L.disc(S, tagPos[0], tagPos[1], 7, { color: INK.disease, tone: 0.65 });
        }
      } else if (mode > 1.5 && (si === 1 || si === 3)) {
        /* Cross-reacting non-target debris (irregular violet shape) snagging Y-arm + stray pink tag */
        var deb = poly([
          [slots[si] - 0.11, 0.16],
          [slots[si] - 0.02, 0.05],
          [slots[si] + 0.12, 0.14],
          [slots[si] + 0.05, 0.28],
          [slots[si] - 0.07, 0.26]
        ]);
        L.poly(S, deb, { color: INK.healthy, tone: 0.72, seed: 'deb-' + si });
        var strayTag = Z([pt(slots[si] + 0.04, 0.03)])[0];
        L.disc(S, strayTag[0], strayTag[1], 8, { color: INK.disease, tone: 0.85 });
      }
    }

    /* Moving antigen / sparse particle trace across the top fast channel */
    if (mode < 0.5) {
      /* Abundant target particles streaming in */
      for (var ai = 0; ai < 4; ai++) {
        var uA = ((t * 0.42 + ai * 0.25) % 1);
        var px = -0.85 + uA * 1.70;
        var py = -0.52 + 0.14 * Math.sin(ai * 2.1 + t * 2);
        var dp = Z([pt(px, py)])[0];
        L.disc(S, dp[0], dp[1], 11, { color: INK.disease });
      }
    } else if (mode >= 0.5 && mode <= 1.5) {
      /* False negative: only 2 sparse targets ride high in fast flow and slip straight past */
      for (var fi = 0; fi < 2; fi++) {
        var uF = ((t * 0.48 + fi * 0.5) % 1);
        var fx = -0.88 + uF * 1.76;
        var fy = -0.44 + 0.08 * fi;
        var fp = Z([pt(fx, fy)])[0];
        L.disc(S, fp[0], fp[1], 11, { color: INK.disease });
      }
    } else {
      /* False positive: irregular violet debris particles drifting past without true pink antigen */
      for (var di = 0; di < 3; di++) {
        var uD = ((t * 0.36 + di * 0.33) % 1);
        var dx = -0.84 + uD * 1.68;
        var dy = -0.32 + 0.18 * (di - 1);
        var dPoly = poly([
          [dx - 0.08, dy - 0.05],
          [dx + 0.06, dy - 0.07],
          [dx + 0.09, dy + 0.04],
          [dx - 0.04, dy + 0.07]
        ]);
        L.poly(S, dPoly, { color: INK.healthy, tone: 0.58, seed: 'drift-' + di });
      }
    }
  }

  /* Gold-standard confirmatory PCR / culture lab microtube (-70..+70, -140..+140) */
  function drawLabTube(S, pose, opts) {
    var L = Fable.look;
    var o = opts || {};
    var fillLevel = clamp01(o.fill == null ? 0.55 : o.fill);
    return L.figure(S, o.name || 'labtube', pose, function (P) {
      var tube = P([
        [-42, -92], [42, -92], [38, 22], [14, 118], [-14, 118], [-38, 22]
      ]);
      var cap = P(roundRect(-52, -124, 104, 30, 8, 3));
      var rim = P(roundRect(-48, -96, 96, 12, 4, 2));

      /* Glassy tube silhouette */
      L.path(S, tube, { fill: { color: INK.healthy, tone: 0.12 }, stroke: false });
      L.path(S, tube, { color: INK.healthy, w: P.len(4), closed: true, wobble: 0 });

      /* Reagent liquid column inside conical tube */
      var topY = 98 - fillLevel * 125;
      var topW = 14 + (98 - topY) * 0.19;
      var liq = P([[-topW, topY], [topW, topY], [12, 114], [-12, 114]]);
      L.within(S, tube, function () {
        L.path(S, liq, { fill: { color: INK.disease, tone: 0.42 }, stroke: false });
        L.path(S, P([[-topW, topY], [topW, topY]]), { color: INK.disease, w: P.len(3), wobble: 0 });
        if (P.k > 0.6) {
          L.shine(S, liq, { light: INK.light, kind: 'glint', size: 0.35, at: 0.25 });
        }
        /* Graduation marks along tube wall */
        L.along(S, P([[22, -62], [16, 86]]), {
          pitch: P.len(22), mark: 'tick', len: P.len(12), w: P.len(2.5), color: INK.healthy
        });
      });

      /* Hinged cap + rim */
      L.path(S, rim, { fill: { color: INK.healthy, tone: 0.35 }, stroke: false });
      L.path(S, cap, { fill: { color: INK.healthy, tone: 0.62 }, stroke: false });
      L.shade(S, cap, { light: INK.light, depth: 0.16, kind: 'flat' });
      if (P.k > 0.65) {
        L.shine(S, tube, { light: INK.light, kind: 'rim', size: 0.3, at: 0.15 });
      }
    });
  }

  /* 10x10 column-aligned cohort layout (N=100; disCols=3 diseased on left, 7 well on right;
     rows 0..1 = FP (14 well), rows 0..7 = TP (24 dis), rows 8..9 = FN (6 dis), rows 2..9 = TN (56 well)).
     Aligns directly with the 2x2 screening table (Truth = columns, Test = rows). */
  function cohortLayout(box, opts) {
    var o = opts || {};
    var cols = 10, rows = 10;
    var disCols = o.disCols == null ? 3 : o.disCols;
    var gap = o.gap == null ? 10 : o.gap;
    var colGap = o.colGap == null ? 22 : o.colGap;
    var cellS = Math.min(
      (box.w - (cols - 1) * gap - colGap) / cols,
      (box.h - (rows - 1) * gap) / rows
    );
    var totalW = cols * cellS + (cols - 1) * gap + colGap;
    var totalH = rows * cellS + (rows - 1) * gap;
    var x0 = box.x + (box.w - totalW) / 2;
    var y0 = box.y + (box.h - totalH) / 2;

    function cell(c, r) {
      var x = x0 + c * (cellS + gap) + (c >= disCols ? colGap : 0);
      var y = y0 + r * (cellS + gap);
      return { x: x, y: y, w: cellS, h: cellS, cx: x + cellS / 2, cy: y + cellS / 2 };
    }

    function spanBox(c0, r0, c1, r1, pad) {
      var p = pad == null ? 8 : pad;
      var a = cell(c0, r0);
      var b = cell(c1, r1);
      var x = a.x - p;
      var y = a.y - p;
      var w = (b.x + b.w) - a.x + 2 * p;
      var h = (b.y + b.h) - a.y + 2 * p;
      return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h };
    }

    return {
      cellSize: cellS,
      disCols: disCols,
      cell: cell,
      box: { x: x0, y: y0, w: totalW, h: totalH, cx: x0 + totalW / 2, cy: y0 + totalH / 2, r: x0 + totalW, b: y0 + totalH },
      dis: spanBox(0, 0, disCols - 1, 9, 10),
      well: spanBox(disCols, 0, 9, 9, 10),
      tp: spanBox(0, 0, disCols - 1, 7, 8),
      fn: spanBox(0, 8, disCols - 1, 9, 8),
      fp: spanBox(disCols, 0, 9, 1, 8),
      tn: spanBox(disCols, 2, 9, 9, 8)
    };
  }

  function drawCohortQuad(S, layout, quad, opts) {
    var L = Fable.look;
    var o = opts || {};
    var pad = o.pad == null ? 1 : o.pad;
    var washTone = o.wash == null ? 0 : o.wash;
    var border = o.border;
    var qRanges = {
      tp: { c0: 0, c1: layout.disCols - 1, r0: 0, r1: 7, diseased: true, pos: true },
      fn: { c0: 0, c1: layout.disCols - 1, r0: 8, r1: 9, diseased: true, pos: false },
      fp: { c0: layout.disCols, c1: 9, r0: 0, r1: 1, diseased: false, pos: true },
      tn: { c0: layout.disCols, c1: 9, r0: 2, r1: 9, diseased: false, pos: false }
    };
    var rng = qRanges[quad];
    var qBox = layout[quad];
    if (washTone > 0.01) {
      L.block(S, qBox.x, qBox.y, qBox.w, qBox.h, {
        color: o.washColor || INK.disease,
        tone: washTone,
        seed: 'qw-' + quad
      });
    }
    if (border) {
      L.path(S, roundRect(qBox.x, qBox.y, qBox.w, qBox.h, 8, 3), {
        color: border, w: o.borderW || 3.5, closed: true, wobble: 0
      });
    }
    var rad = layout.cellSize * 0.34;
    for (var r = rng.r0; r <= rng.r1; r++) {
      for (var c = rng.c0; c <= rng.c1; c++) {
        var cell = layout.cell(c, r);
        if (rng.diseased) {
          L.disc(S, cell.cx, cell.cy, rad, { color: INK.disease });
        } else {
          L.disc(S, cell.cx, cell.cy, rad, { color: INK.healthy, hollow: true });
        }
      }
    }
    return qBox;
  }

  /* Standard 2x2 screening table layout (Truth = columns, Test = rows) */
  function make2x2(S, d, opts) {
    var L = Fable.look;
    var F = Fable;
    var fmt = F.kit.fmt;
    var o = opts || {};
    var showTotals = o.totals !== false;
    var blanks = o.blanks || {};

    function valStr(key, v) {
      if (blanks[key]) return blanks[key];
      return fmt(v, 0);
    }

    var cols = showTotals
      ? [o.col0 || 'DISEASE +', o.col1 || 'DISEASE −', o.col2 || 'TOTAL']
      : [o.col0 || 'DISEASE +', o.col1 || 'DISEASE −'];
    var index = showTotals
      ? [o.row0 || 'TEST +', o.row1 || 'TEST −', o.row2 || 'TOTAL']
      : [o.row0 || 'TEST +', o.row1 || 'TEST −'];
    var rows = showTotals
      ? [
          [valStr('tp', d.tp), valStr('fp', d.fp), valStr('pos', d.pos)],
          [valStr('fn', d.fn), valStr('tn', d.tn), valStr('neg', d.neg)],
          [valStr('dis', d.dis), valStr('well', d.well), valStr('n', d.n)]
        ]
      : [
          [valStr('tp', d.tp), valStr('fp', d.fp)],
          [valStr('fn', d.fn), valStr('tn', d.tn)]
        ];

    var tbl = L.table(S, {
      cols: cols,
      index: index,
      rows: rows,
      cx: o.cx,
      cy: o.cy,
      x: o.x,
      y: o.y,
      colW: o.colW || 210,
      rowH: o.rowH || 105,
      size: o.size || 46,
      align: o.align || 'center',
      seed: o.seed || 't2x2'
    });

    return {
      table: tbl,
      data: d,
      cells: {
        tp: tbl.cell(0, 0),
        fp: tbl.cell(0, 1),
        pos: showTotals ? tbl.cell(0, 2) : null,
        fn: tbl.cell(1, 0),
        tn: tbl.cell(1, 1),
        neg: showTotals ? tbl.cell(1, 2) : null,
        dis: showTotals ? tbl.cell(2, 0) : null,
        well: showTotals ? tbl.cell(2, 1) : null,
        total: showTotals ? tbl.cell(2, 2) : null
      }
    };
  }

  /* Mini 2x2 icon for Formula Twins scene (no text; shows column vs row denominator) */
  function drawMini2x2(S, cx, cy, size, mode) {
    var L = Fable.look;
    var hs = size / 2;
    var gap = Math.max(4, Math.round(size * 0.08));
    var cw = (size - gap) / 2;
    var rects = [
      { key: 'tp', x: cx - hs, y: cy - hs },
      { key: 'fp', x: cx - hs + cw + gap, y: cy - hs },
      { key: 'fn', x: cx - hs, y: cy - hs + cw + gap },
      { key: 'tn', x: cx - hs + cw + gap, y: cy - hs + cw + gap }
    ];
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      var inGroup = false;
      var isNum = false;
      var col = INK.healthy;
      if (mode === 'sens') {
        inGroup = (r.key === 'tp' || r.key === 'fn');
        isNum = (r.key === 'tp');
        col = INK.disease;
      } else if (mode === 'spec') {
        inGroup = (r.key === 'fp' || r.key === 'tn');
        isNum = (r.key === 'tn');
        col = INK.healthy;
      } else if (mode === 'ppv') {
        inGroup = (r.key === 'tp' || r.key === 'fp');
        isNum = (r.key === 'tp');
        col = INK.disease;
      } else if (mode === 'npv') {
        inGroup = (r.key === 'fn' || r.key === 'tn');
        isNum = (r.key === 'tn');
        col = INK.healthy;
      }
      L.block(S, r.x, r.y, cw, cw, {
        color: inGroup ? col : INK.healthy,
        tone: isNum ? 0.92 : (inGroup ? 0.28 : 0.08),
        seed: 'm2-' + mode + '-' + r.key
      });
    }
  }

  var MOD33 = {
    DATA: DATA,
    INK: INK,
    metrics: metrics,
    fromPrevalence: fromPrevalence,
    roundRect: roundRect,
    circlePts: circlePts,
    antibodyY: antibodyY,
    cassetteAnchor: cassetteAnchor,
    drawCassette: drawCassette,
    drawMicroCapture: drawMicroCapture,
    drawLabTube: drawLabTube,
    cohortLayout: cohortLayout,
    drawCohortQuad: drawCohortQuad,
    make2x2: make2x2,
    drawMini2x2: drawMini2x2
  };

  root.SERIES = root.SERIES || {};
  root.SERIES['mod33'] = MOD33;
  root.MOD33 = MOD33;
  if (typeof Fable !== 'undefined') Fable.mod33 = MOD33;
})();
