/*
 * question:  How does a model fix its own bad guess without trying every number?
 * wrong:     Jump blindly from weight 1 to weight 5; the line overshoots the dots and error stays 20.
 * toy:       Line y = w * x fitting (1, 3) and (2, 6). Loss L(w) = (w - 3)^2 + (2w - 6)^2 = 5(w - 3)^2.
 *            Gradient g(w) = 10(w - 3). Step w' = w - alpha * g.
 *            With alpha = 0.05: w = 1 (L = 20, g = -20) -> w = 2 (L = 5, g = -10) -> w = 2.5 (L = 1.25, g = -5) -> w = 2.75.
 *            From right wall: w = 5 (L = 20, g = +20) -> w = 4 (L = 5).
 * picture:   A smooth bowl curve with a ball rolling down tangent by tangent.
 * terms:     weight (w = knob), loss (L = total squared error), gradient (g = slope of the bowl), learning rate (alpha = step size).
 * breaks:    Push learning rate to alpha = 0.25 from w = 1: step +5 lands at w = 6 where loss climbs to 45.
 * remember:  Follow the gradient in small steps, and the model finds the bottom on its own.
 */
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  // Toy model: y = w * x fitting two target points
  var PTS = [[1, 3], [2, 6]];
  function pred(w, x) { return w * x; }
  function loss(w) {
    var s = 0;
    for (var i = 0; i < PTS.length; i++) {
      var d = pred(w, PTS[i][0]) - PTS[i][1];
      s += d * d;
    }
    return s;
  }
  function grad(w) { return 10 * (w - 3); }
  function stepW(w, alpha) { return w - alpha * grad(w); }

  var W0 = 1, W_WRONG = 5;
  var ALPHA = 0.05, ALPHA_BIG = 0.25;
  var W1 = stepW(W0, ALPHA);              // 2
  var W2 = stepW(W1, ALPHA);              // 2.5
  var W3 = stepW(W2, ALPHA);              // 2.75
  var W_R0 = 5, W_R1 = stepW(W_R0, ALPHA); // 4
  var W_BRK = stepW(W0, ALPHA_BIG);       // 6

  var L_W0 = loss(W0), L_WRONG = loss(W_WRONG); // 20, 20
  var L_W1 = loss(W1), L_W2 = loss(W2);         // 5, 1.25
  var L_MIN = loss(3);                          // 0
  var L_BRK = loss(W_BRK);                      // 45

  var G_W0 = grad(W0), G_W1 = grad(W1);         // -20, -10
  var G_R0 = grad(W_R0);                        // 20
  var STEP_0 = -ALPHA * G_W0;                   // 1
  var STEP_B = -ALPHA_BIG * G_W0;               // 5

  function fmtSmart(v) {
    return Math.abs(v - Math.round(v)) < 0.03 ? fmt(Math.round(v), 0) : fmt(v, 1);
  }

  function curvePts(ax, wMin, wMax, n) {
    var pts = [], steps = n || 60;
    for (var i = 0; i <= steps; i++) {
      var w = wMin + (wMax - wMin) * (i / steps);
      pts.push([ax.sx(w), ax.sy(loss(w))]);
    }
    return pts;
  }

  function tangentSeg(ax, w, halfW) {
    var l0 = loss(w), g0 = grad(w);
    return [
      ax.sx(w - halfW), ax.sy(l0 - g0 * halfW),
      ax.sx(w + halfW), ax.sy(l0 + g0 * halfW)
    ];
  }

  // Scene 1: line + wrong guess
  var LINE_BOX = { x: 260, y: 200, w: 840, h: 660 };
  function lineScene(S, c) {
    var L = F.look;
    var ax = L.axes(S, LINE_BOX, {
      x: { dom: [0, 3], ticks: [0, 1, 2, 3], label: 'x' },
      y: { dom: [0, 12], ticks: [0, 3, 6, 9, 12], label: 'y' },
      measure: true
    });
    var w = c.v('w', W0);
    var y1 = pred(w, PTS[0][0]), y2 = pred(w, PTS[1][0]);
    var g1 = y1 - PTS[0][1], g2 = y2 - PTS[1][1];
    var errVal = g1 * g1 + g2 * g2;

    c.part('axes', function () {
      L.axes(S, LINE_BOX, {
        x: { dom: [0, 3], ticks: [0, 1, 2, 3], label: 'x' },
        y: { dom: [0, 12], ticks: [0, 3, 6, 9, 12], label: 'y' }
      });
      for (var i = 0; i < PTS.length; i++) {
        L.disc(S, ax.sx(PTS[i][0]), ax.sy(PTS[i][1]), 18, { color: 'a2' });
      }
    }, { dur: 0.4 });

    c.part('gaps', function (q) {
      var d1 = g1 * q, d2 = g2 * q;
      if (Math.abs(d1) > 0.15) {
        L.gap(S, ax.sx(PTS[0][0]) + 34, ax.sy(PTS[0][1]), ax.sy(PTS[0][1] + d1), {
          color: 'a1', label: fmtSmart(Math.abs(d1)), side: 1
        });
      }
      if (Math.abs(d2) > 0.15) {
        L.gap(S, ax.sx(PTS[1][0]) + 34, ax.sy(PTS[1][1]), ax.sy(PTS[1][1] + d2), {
          color: 'a1', label: fmtSmart(Math.abs(d2)), side: 1
        });
      }
    }, { dur: 0.6 });

    c.part('model', function (q) {
      var xEnd = Math.min(2.8, 11.5 / Math.max(w, 0.2)) * q;
      L.line(S, ax.sx(0), ax.sy(0), ax.sx(xEnd), ax.sy(w * xEnd), { color: 'a2', w: 'data' });
    }, { dur: 0.6 });

    c.part('knob', function () {
      L.label(S, 'KNOB', 1480, 190, { size: 46, anchor: 'middle' });
      L.num(S, fmtSmart(w), 1480, 300, { size: 170, color: 'a2', anchor: 'middle' });
    }, { dur: 0.5 });

    c.part('termW', function () {
      L.term(S, 'weight', 1480, 440, { size: 54 });
    }, { dur: 0.5 });

    c.part('err', function (q) {
      L.label(S, 'SQUARED ERROR', 1480, 560, { size: 46, anchor: 'middle' });
      L.num(S, fmtSmart(errVal * q), 1480, 690, { size: 180, color: 'a1', anchor: 'middle' });
    }, { dur: 0.6 });

    c.part('termL', function () {
      L.term(S, 'loss', 1480, 840, { size: 54 });
    }, { dur: 0.5 });
  }

  // Scene 2: bowl curve + gradient
  var BOWL_BOX = { x: 220, y: 160, w: 1120, h: 740 };
  function bowlScene(S, c) {
    var L = F.look;
    var ax = L.axes(S, BOWL_BOX, {
      x: { dom: [0, 6], ticks: [0, 1, 2, 3, 4, 5, 6], label: 'w' },
      y: { dom: [0, 25], ticks: [0, 5, 10, 15, 20, 25], label: 'L' },
      measure: true
    });
    var w = c.v('w', W0);
    var lVal = loss(w);
    var pts = curvePts(ax, 0.77, 5.23, 64);

    c.part('axes', function () {
      L.axes(S, BOWL_BOX, {
        x: { dom: [0, 6], ticks: [0, 1, 2, 3, 4, 5, 6], label: 'w' },
        y: { dom: [0, 25], ticks: [0, 5, 10, 15, 20, 25], label: 'L' }
      });
    }, { dur: 0.4 });

    c.part('slope', function () {
      var seg = tangentSeg(ax, w, 0.7);
      L.line(S, seg[0], seg[1], seg[2], seg[3], { color: 'a1', w: 'data' });
      L.label(S, 'SLOPE  ' + fmt(grad(w), 0), ax.sx(2.05), ax.sy(17), { size: 48, anchor: 'middle' });
    }, { wipe: 'right', dur: 0.6 });

    c.part('curve', function () {
      L.path(S, pts, { color: 'a2', w: 'data' });
    }, { wipe: 'right', dur: 1.0 });

    for (var k = 1; k <= 5; k++) {
      (function (wk) {
        c.part('dots:' + wk, function (q) {
          var yk = loss(wk);
          L.disc(S, ax.sx(wk), ax.sy(yk), 18 * q, { color: 'a2' });
          if (wk === 3) {
            L.label(S, 'L = 0', ax.sx(3), ax.sy(0) - 62, { size: 46, anchor: 'middle', caps: false });
          }
        }, { dur: 0.4 + 0.08 * wk });
      })(k);
    }

    c.part('ball', function () {
      var bx = ax.sx(w), by = ax.sy(lVal);
      L.line(S, bx, by, bx, ax.sy(0), { color: 'soft', w: 'guide' });
      L.line(S, bx, by, ax.sx(0), by, { color: 'soft', w: 'guide' });
      L.disc(S, bx, by, 22, { color: 'a2' });
    }, { dur: 0.5 });

    c.part('termG', function () {
      L.term(S, 'gradient', 1580, 480, { size: 54 });
    }, { dur: 0.5 });
  }

  // Scene 3: worked steps + learning rate
  var STEP_BOX = { x: 180, y: 160, w: 940, h: 740 };
  var TRAIL_WS = [W0, W1, W2, W3];
  function stepsScene(S, c) {
    var L = F.look;
    var ax = L.axes(S, STEP_BOX, {
      x: { dom: [0.5, 3.5], ticks: [1, 2, 3], label: 'w' },
      y: { dom: [0, 24], ticks: [0, 5, 10, 15, 20], label: 'L' },
      measure: true
    });

    var w = c.v('w', W0);
    var gVal = grad(w);
    var stepVal = -ALPHA * gVal;

    c.part('axes', function () {
      L.axes(S, STEP_BOX, {
        x: { dom: [0.5, 3.5], ticks: [1, 2, 3], label: 'w' },
        y: { dom: [0, 24], ticks: [0, 5, 10, 15, 20], label: 'L' }
      });
      L.path(S, curvePts(ax, 0.81, 3.4, 48), { color: 'faint', w: 'thin' });
      L.disc(S, ax.sx(3), ax.sy(0), 14, { color: 'faint' });
    }, { dur: 0.4 });

    for (var i = 0; i < TRAIL_WS.length; i++) {
      (function (idx, wt) {
        c.part('trail:' + idx, function () {
          var tx = ax.sx(wt), ty = ax.sy(loss(wt));
          if (idx > 0) {
            var wp = TRAIL_WS[idx - 1];
            L.arrow(S, ax.sx(wp), ax.sy(loss(wp)), tx - 14, ty - 14, { color: 'a1', bend: 0.18, w: 'thin' });
          }
          L.disc(S, tx, ty, 13, { color: 'a1' });
          if (idx === 2) {
            L.label(S, fmt(wt, 1), tx - 26, ty + 24, { size: 44, anchor: 'end' });
          } else if (idx === 3) {
            L.label(S, fmt(wt, 2), tx + 30, ty - 34, { size: 44, anchor: 'start' });
          } else {
            L.label(S, fmt(wt, 0), tx + 34, ty - 28, { size: 44, anchor: 'start' });
          }
        }, { dur: 0.5 });
      })(i, TRAIL_WS[i]);
    }

    c.part('walker', function () {
      var bx = ax.sx(w), by = ax.sy(loss(w));
      var seg = tangentSeg(ax, w, 0.45);
      L.line(S, seg[0], seg[1], seg[2], seg[3], { color: 'a1', w: 'data' });
      L.disc(S, bx, by, 22, { color: 'a2' });
      L.label(S, 'g = ' + fmtSmart(gVal), ax.sx(2.4), ax.sy(18), { size: 48, anchor: 'middle', caps: false });
    }, { dur: 0.5 });

    c.part('stepBox', function () {
      L.label(S, 'RATE  0.05', 1500, 260, { size: 48, anchor: 'middle' });
      L.label(S, 'STEP', 1500, 400, { size: 46, anchor: 'middle' });
      var sTxt = (stepVal >= 0 ? '+' : '') + (Math.abs(stepVal - Math.round(stepVal)) < 0.03 ? fmt(Math.round(stepVal), 0) : fmt(stepVal, 2));
      L.num(S, sTxt, 1500, 520, { size: 150, color: 'a1', anchor: 'middle' });
    }, { dur: 0.5 });

    c.part('termA', function () {
      L.term(S, 'learning rate', 1500, 720, { size: 54 });
    }, { dur: 0.5 });
  }

  // Scene 4: rule + formula walk with twins
  function miniBowlPts(x0, y0, w, h) {
    var pts = [];
    for (var i = 0; i <= 24; i++) {
      var t = 0.08 + 0.84 * (i / 24);
      var u = (t - 0.5) * 2;
      pts.push([x0 + t * w, y0 + h * (1 - u * u * 0.85)]);
    }
    return pts;
  }

  function miniBowl(S, cx, cy, showTangent) {
    var L = F.look;
    var bx = cx - 90, by = cy - 60, bw = 180, bh = 110;
    L.path(S, miniBowlPts(bx, by, bw, bh), { color: 'a2', w: 'thin' });
    var dx = bx + 0.25 * bw, dy = by + bh * (1 - 0.25 * 0.85);
    if (showTangent) {
      L.line(S, dx - 44, dy - 38, dx + 44, dy + 38, { color: 'a1', w: 'data' });
    } else {
      L.disc(S, dx, dy, 12, { color: 'a2' });
    }
  }

  function ruleScene(S, c) {
    var L = F.look;
    var eqParts = L.eqRow(S, ["w'", '=', 'w', '-', '\\alpha', 'g'], 960, 520, { size: 120, gap: 76 });
    var symKeys = ['new', 'eq', 'w', 'minus', 'alpha', 'g'];

    for (var i = 0; i < eqParts.length; i++) {
      (function (idx, key) {
        c.part('sym:' + key, function () {
          eqParts[idx].draw();
        }, { dur: 0.5 });
      })(i, symKeys[i]);
    }

    var cxNew = eqParts[0].box.cx;
    var cxW = eqParts[2].box.cx;
    var cxAlpha = eqParts[4].box.cx;
    var cxG = eqParts[5].box.cx;

    c.part('twin:w', function () {
      miniBowl(S, cxW, 270, false);
      L.label(S, 'WEIGHT', cxW, 740, { size: 46, anchor: 'middle' });
    }, { dur: 0.5 });

    c.part('twin:g', function () {
      miniBowl(S, cxG, 270, true);
      L.label(S, 'GRADIENT', cxG, 740, { size: 46, anchor: 'middle' });
    }, { dur: 0.5 });

    c.part('twin:alpha', function () {
      L.dim(S, cxAlpha - 65, 220, cxAlpha + 65, 220, '0.05', { side: -1, off: 36, size: 46 });
      L.line(S, cxAlpha, 600, cxAlpha, 825, { color: 'soft', w: 'guide' });
      L.label(S, 'LEARNING RATE', cxAlpha, 870, { size: 44, anchor: 'middle' });
    }, { dur: 0.5 });

    c.part('twin:new', function () {
      var bx = cxNew - 90, by = 210, bw = 180, bh = 110;
      L.path(S, miniBowlPts(bx, by, bw, bh), { color: 'a2', w: 'thin' });
      var x0 = bx + 0.25 * bw, y0 = by + bh * (1 - 0.25 * 0.85);
      var x1 = bx + 0.42 * bw, y1 = by + bh * (1 - 0.0256 * 0.85);
      L.arrow(S, x0, y0, x1 - 8, y1 - 8, { color: 'a1', w: 'thin' });
      L.disc(S, x1, y1, 12, { color: 'a2' });
      L.label(S, 'NEW WEIGHT', cxNew, 740, { size: 46, anchor: 'middle' });
    }, { dur: 0.5 });
  }

  // Scene 5: second case from right wall
  var OTHER_BOX = { x: 180, y: 160, w: 940, h: 740 };
  function otherScene(S, c) {
    var L = F.look;
    var ax = L.axes(S, OTHER_BOX, {
      x: { dom: [2.5, 5.5], ticks: [3, 4, 5], label: 'w' },
      y: { dom: [0, 24], ticks: [0, 5, 10, 15, 20], label: 'L' },
      measure: true
    });

    var w = c.v('w', W_R0);
    var gVal = grad(w);
    var stepVal = -ALPHA * gVal;

    c.part('axes', function () {
      L.axes(S, OTHER_BOX, {
        x: { dom: [2.5, 5.5], ticks: [3, 4, 5], label: 'w' },
        y: { dom: [0, 24], ticks: [0, 5, 10, 15, 20], label: 'L' }
      });
      L.path(S, curvePts(ax, 2.6, 5.19, 48), { color: 'faint', w: 'thin' });
      L.disc(S, ax.sx(3), ax.sy(0), 14, { color: 'faint' });
    }, { dur: 0.4 });

    c.part('markR', function () {
      L.disc(S, ax.sx(W_R0), ax.sy(loss(W_R0)), 14, { color: 'a1' });
      L.arrow(S, ax.sx(W_R0), ax.sy(loss(W_R0)), ax.sx(W_R1) + 18, ax.sy(loss(W_R1)) - 18, { color: 'a1', bend: -0.18, w: 'thin' });
    }, { dur: 0.5 });

    c.part('ballR', function () {
      var bx = ax.sx(w), by = ax.sy(loss(w));
      var seg = tangentSeg(ax, w, 0.42);
      L.line(S, seg[0], seg[1], seg[2], seg[3], { color: 'a1', w: 'data' });
      L.disc(S, bx, by, 22, { color: 'a2' });
      L.label(S, 'w = ' + fmtSmart(w), ax.sx(3.6), ax.sy(18), { size: 48, anchor: 'middle', caps: false });
    }, { dur: 0.5 });

    c.part('calcR', function () {
      L.label(S, 'g = +' + fmtSmart(gVal), 1490, 320, { size: 52, anchor: 'middle', caps: false });
      L.label(S, 'STEP', 1490, 440, { size: 46, anchor: 'middle' });
      L.num(S, fmt(stepVal, 1), 1490, 560, { size: 150, color: 'a1', anchor: 'middle' });
    }, { dur: 0.5 });
  }

  // Scene 6: where it breaks (learning rate 0.25)
  var BRK_BOX = { x: 260, y: 200, w: 1080, h: 650 };
  function breakScene(S, c) {
    var L = F.look;
    var ax = L.axes(S, BRK_BOX, {
      x: { dom: [0, 7], ticks: [0, 1, 2, 3, 4, 5, 6, 7], label: 'w' },
      y: { dom: [0, 50], ticks: [0, 10, 20, 30, 40, 50], label: 'L' },
      measure: true
    });

    var w = c.v('w', W0);
    var lVal = loss(w);

    c.part('axes', function () {
      L.axes(S, BRK_BOX, {
        x: { dom: [0, 7], ticks: [0, 1, 2, 3, 4, 5, 6, 7], label: 'w' },
        y: { dom: [0, 50], ticks: [0, 10, 20, 30, 40, 50], label: 'L' }
      });
      L.path(S, curvePts(ax, 0, 6.16, 64), { color: 'faint', w: 'thin' });
      L.disc(S, ax.sx(3), ax.sy(0), 14, { color: 'faint' });
    }, { dur: 0.4 });

    c.part('arc1', function () {
      L.disc(S, ax.sx(W0), ax.sy(L_W0), 14, { color: 'a1' });
      L.arrow(S, ax.sx(W0), ax.sy(L_W0), ax.sx(W_BRK) - 18, ax.sy(L_BRK) + 12, { color: 'a1', bend: 0.22, w: 'data' });
    }, { wipe: 'right', dur: 0.8 });

    c.part('dotB', function () {
      var bx = ax.sx(w), by = ax.sy(lVal);
      L.line(S, bx, by, ax.sx(0), by, { color: 'soft', w: 'guide' });
      L.disc(S, bx, by, 22, { color: 'a2' });
    }, { dur: 0.5 });

    c.part('rateB', function () {
      L.label(S, 'LEARNING RATE', 1620, 260, { size: 46, anchor: 'middle' });
      L.num(S, fmt(ALPHA_BIG, 2), 1620, 380, { size: 140, color: 'a1', anchor: 'middle' });
      L.label(S, 'STEP  +5', 1620, 520, { size: 48, anchor: 'middle' });
    }, { dur: 0.5 });

    c.part('warnB', function () {
      L.label(S, 'OVERSHOOT', ax.sx(4.0), ax.sy(43), { size: 48, anchor: 'middle' });
      L.num(S, fmt(L_BRK, 0), ax.sx(4.0), ax.sy(35), { size: 150, color: 'a1', anchor: 'middle' });
    }, { dur: 0.5 });
  }

  // Scene 7: recap
  var RECAP_BOX = { x: 360, y: 200, w: 1200, h: 650 };
  function recapScene(S, c) {
    var L = F.look;
    var ax = L.axes(S, RECAP_BOX, {
      x: { dom: [0, 6], ticks: [0, 1, 2, 3, 4, 5, 6], label: 'w' },
      y: { dom: [0, 25], ticks: [0, 5, 10, 15, 20, 25], label: 'L' },
      measure: true
    });
    var leftPts = [W0, W1, W2, W3];

    c.part('axes', function () {
      L.axes(S, RECAP_BOX, {
        x: { dom: [0, 6], ticks: [0, 1, 2, 3, 4, 5, 6], label: 'w' },
        y: { dom: [0, 25], ticks: [0, 5, 10, 15, 20, 25], label: 'L' }
      });
    }, { dur: 0.4 });

    c.part('pathR', function (q) {
      for (var i = 0; i < leftPts.length - 1; i++) {
        var a = leftPts[i], b = leftPts[i + 1];
        L.arrow(S, ax.sx(a), ax.sy(loss(a)), ax.sx(b) - 10, ax.sy(loss(b)) - 10, { color: 'a1', bend: 0.14, w: 'data' });
      }
      for (var j = 0; j < leftPts.length; j++) {
        L.disc(S, ax.sx(leftPts[j]), ax.sy(loss(leftPts[j])), 14 * q, { color: 'a1' });
      }
    }, { dur: 0.8 });

    c.part('bowlR', function () {
      L.path(S, curvePts(ax, 0.77, 5.23, 64), { color: 'a2', w: 'data' });
    }, { wipe: 'right', dur: 0.9 });

    c.part('minR', function () {
      L.arrow(S, ax.sx(3), ax.sy(0) - 96, ax.sx(3), ax.sy(0) - 34, { color: 'a1', w: 'data' });
      L.disc(S, ax.sx(3), ax.sy(0), 22, { color: 'a2' });
      L.label(S, 'MINIMUM', ax.sx(3), ax.sy(0) - 134, { size: 50, anchor: 'middle' });
    }, { dur: 0.5 });
  }

  F.film({
    id: 'grad',
    name: 'Walking downhill',
    voice: 'af_heart',
    shots: [
      {
        id: 'title',
        card: true,
        say: 'How does a model learn to fix its own bad guess?',
        draw: function (S) { F.look.card(S, ['Walking', 'downhill']); }
      },

      // Scene 1: line + wrong guess
      {
        id: 'setup',
        scene: 'line',
        draw: lineScene,
        beats: [
          { say: 'A tiny model turns each input into a guess using one knob.', show: ['axes', 'model'], focus: 'model', cam: 'wide' },
          { say: 'The books call that knob a weight.', show: ['knob', 'termW'], focus: ['knob', 'termW'] },
          { say: 'With weight ' + words(fmt(W0, 0)) + ', both guesses land below the targets.', hide: ['termW', 'knob'], show: 'gaps', focus: 'gaps', cam: { on: [660, 520], z: 1.32 } }
        ]
      },
      {
        id: 'score',
        scene: 'line',
        draw: lineScene,
        beats: [
          { say: 'Square each gap and add them, and the error is ' + words(fmt(L_W0, 0)) + '.', show: ['knob', 'err'], focus: ['gaps', 'err'], cam: 'wide' },
          { say: 'The books call that squared error the loss.', hide: 'knob', show: 'termL', focus: ['err', 'termL'], pause: 0.5 }
        ]
      },
      {
        id: 'wrong',
        scene: 'line',
        draw: lineScene,
        beats: [
          { say: 'Suppose we jump blind and push the weight to ' + words(fmt(W_WRONG, 0)) + '.', hide: 'termL', show: 'knob', set: { w: W_WRONG, over: 1.5 }, focus: ['model', 'knob'], cam: 'wide' },
          { say: 'Now the line shoots past, and the loss is still ' + words(fmt(L_WRONG, 0)) + '.', focus: ['gaps', 'err'], pause: 0.5 },
          { say: 'Blind jumps fail, so we need a map of the hill.', focus: ['model', 'err'] }
        ]
      },

      // Scene 2: bowl curve + gradient
      {
        id: 'curve',
        scene: 'bowl',
        draw: bowlScene,
        beats: [
          { say: 'Plot the loss for every weight, and the points form a bowl.', show: ['axes', 'dots', 'curve'], focus: ['dots', 'curve'], cam: 'wide' },
          { say: 'At weight ' + words(fmt(3, 0)) + ' the bowl hits bottom, where loss is ' + words(fmt(L_MIN, 0)) + '.', focus: 'dots:3', cam: { on: 'dots:3', z: 1.4 } }
        ]
      },
      {
        id: 'ride',
        scene: 'bowl',
        draw: bowlScene,
        beats: [
          { say: 'Drop our starting weight of ' + words(fmt(W0, 0)) + ' onto the left wall.', hide: 'dots', show: 'ball', focus: 'ball', cam: 'wide' },
          { say: 'Right here the floor tilts sharply downward to the right.', show: 'slope', focus: ['ball', 'slope'], cam: { on: ['ball', 'slope'], z: 1.35 } }
        ]
      },
      {
        id: 'gradient',
        scene: 'bowl',
        draw: bowlScene,
        beats: [
          { say: 'At weight ' + words(fmt(W0, 0)) + ', that slope is ' + words(fmt(G_W0, 0)) + '.', focus: 'slope', pause: 0.4 },
          { say: 'The books call that slope the gradient.', show: 'termG', focus: ['slope', 'termG'], cam: 'wide' }
        ]
      },

      // Scene 3: worked steps + learning rate
      {
        id: 'stepSize',
        scene: 'steps',
        draw: stepsScene,
        beats: [
          { say: 'To walk downhill, we step opposite the sign of the slope.', show: ['axes', 'walker'], focus: 'walker', cam: 'wide' },
          { say: 'Multiply the slope by a small scale factor, ' + words(fmt(ALPHA, 2)) + '.', show: 'stepBox', focus: ['walker', 'stepBox'] },
          { say: 'The books call that scale factor the learning rate.', show: 'termA', focus: ['stepBox', 'termA'] }
        ]
      },
      {
        id: 'stepOne',
        scene: 'steps',
        draw: stepsScene,
        beats: [
          { say: 'Subtracting ' + words(fmt(ALPHA, 2)) + ' times ' + words(fmt(G_W0, 0)) + ' adds ' + words(fmt(STEP_0, 0)) + '.', hide: 'termA', show: 'trail:0', focus: 'stepBox' },
          { say: 'So weight ' + words(fmt(W0, 0)) + ' steps to ' + words(fmt(W1, 0)) + ', and loss drops to ' + words(fmt(L_W1, 0)) + '.', hide: 'stepBox', set: { w: W1, over: 1.5 }, show: 'trail:1', focus: ['walker', 'trail:1'], cam: { on: 'walker', z: 1.35 }, pause: 0.5 }
        ]
      },
      {
        id: 'stepTwo',
        scene: 'steps',
        draw: stepsScene,
        beats: [
          { say: 'Now the bowl is flatter, so the gradient shrinks to ' + words(fmt(G_W1, 0)) + '.', show: 'stepBox', focus: 'walker', cam: 'wide' },
          { say: 'The same rate takes half a step, to ' + words(fmt(W2, 1)) + '.', set: { w: W2, over: 1.4 }, show: 'trail:2', focus: ['walker', 'trail:2'], pause: 0.4 },
          { say: 'Closer to the bottom, the steps slow down on their own.', set: { w: W3, over: 1.4 }, show: 'trail:3', focus: ['walker', 'trail'], pause: 0.5 }
        ]
      },

      // Scene 4: rule + formula walk with twins
      {
        id: 'rule',
        scene: 'rule',
        draw: ruleScene,
        beats: [
          { say: 'Step opposite the slope, scaled by the learning rate, and repeat.', show: 'sym', focus: 'sym', cam: 'wide' }
        ]
      },
      {
        id: 'twins1',
        scene: 'rule',
        draw: ruleScene,
        beats: [
          { say: 'The letter w is the current weight, our knob right now.', show: 'twin:w', focus: ['sym:w', 'twin:w'] },
          { say: 'The letter g is the gradient, how steeply the bowl tilts.', show: 'twin:g', focus: ['sym:g', 'twin:g'] }
        ]
      },
      {
        id: 'twins2',
        scene: 'rule',
        draw: ruleScene,
        beats: [
          { say: 'Alpha is the learning rate, the step size we pick.', show: 'twin:alpha', focus: ['sym:alpha', 'twin:alpha'] },
          { say: 'Subtracting alpha times g gives w prime, the new weight.', show: 'twin:new', focus: ['sym:new', 'twin:new'], pause: 0.5 },
          { say: 'The gradient says which way; the learning rate sets how far.', focus: ['twin:g', 'twin:alpha'], pause: 0.5 }
        ]
      },

      // Scene 5: second case from right wall
      {
        id: 'rightWall',
        scene: 'other',
        draw: otherScene,
        beats: [
          { say: 'Test the rule on the right wall, at weight ' + words(fmt(W_R0, 0)) + '.', show: ['axes', 'ballR'], focus: 'ballR', cam: { on: 'ballR', z: 1.35 } },
          { say: 'Here the floor tilts up, so the gradient is plus ' + words(fmt(G_R0, 0)) + '.', show: 'calcR', focus: ['ballR', 'calcR'], cam: 'wide' }
        ]
      },
      {
        id: 'stepLeft',
        scene: 'other',
        draw: otherScene,
        beats: [
          { say: 'Subtracting ' + words(fmt(ALPHA, 2)) + ' times plus ' + words(fmt(G_R0, 0)) + ' subtracts ' + words(fmt(STEP_0, 0)) + '.', focus: 'calcR', cam: 'wide' },
          { say: 'Subtracting a positive gradient walks left, to weight ' + words(fmt(W_R1, 0)) + '.', show: 'markR', set: { w: W_R1, over: 1.5 }, focus: ['ballR', 'markR'], pause: 0.5 }
        ]
      },

      // Scene 6: where it breaks
      {
        id: 'tooBig',
        scene: 'brk',
        draw: breakScene,
        beats: [
          { say: 'Now push the learning rate up to ' + words(fmt(ALPHA_BIG, 2)) + '.', show: ['axes', 'rateB'], focus: 'rateB', cam: 'wide' },
          { say: 'Back at weight ' + words(fmt(W0, 0)) + ', that big rate turns the slope into plus ' + words(fmt(STEP_B, 0)) + '.', show: 'dotB', focus: ['dotB', 'rateB'] }
        ]
      },
      {
        id: 'overshoot',
        scene: 'brk',
        draw: breakScene,
        beats: [
          { say: 'So the weight leaps past the bottom and lands at ' + words(fmt(W_BRK, 0)) + '.', show: 'arc1', set: { w: W_BRK, over: 1.6 }, focus: ['dotB', 'arc1'], pause: 0.4 },
          { say: 'The loss climbs from ' + words(fmt(L_W0, 0)) + ' to ' + words(fmt(L_BRK, 0)) + ', worse than before.', hide: 'rateB', show: 'warnB', focus: ['dotB', 'warnB'], cam: { on: [780, 520], z: 1.32 }, pause: 0.6 }
        ]
      },

      // Scene 7: recap + closing card
      {
        id: 'recap',
        scene: 'recap',
        draw: recapScene,
        beats: [
          { say: 'With a calm learning rate, each step reads the slope and walks downhill.', show: ['axes', 'bowlR', 'pathR'], focus: ['bowlR', 'pathR'], cam: 'wide', pause: 0.4 },
          { say: 'Follow the gradient in small steps, and the model finds the bottom.', show: 'minR', focus: ['pathR', 'minR'], cam: { on: [960, 520], z: 1.32 }, pause: 0.6 }
        ]
      },
      {
        id: 'end',
        card: true,
        say: 'That steady downhill walk is gradient descent.',
        draw: function (S) { F.look.card(S, ['Gradient', 'descent']); }
      }
    ]
  });
})();
