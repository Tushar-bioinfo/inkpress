/*
question:  What is an eigenvector (and eigenvalue) of a 2x2 matrix, geometrically and numerically?
hook:      When a 2x2 matrix stretches and tilts a flat square grid, almost every arrow swings off its starting line, while a few special arrows refuse to turn at all.
trap:      Learners often memorize Av = lambda*v as an abstract algebra rule without knowing how columns of A move one-step arrows, why ordinary vectors turn off their lines, or why a pure rotation has zero eigenvectors on the flat plane.
rungs:     vector as right+up arrow (0) -> 2x2 matrix columns as landing spots of one-step right and up arrows (0) -> matrix-vector combination turns ordinary vectors (0) -> special directions stay on their own line and only stretch (0) -> equation Av = lambda*v, 90-degree rotation break, and repeated-step prediction (0)
toy:       A = [[2, 1], [1, 2]] on [-4, 4] x [-4, 4]; intro vector (2, 1); ordinary (2, 0)->(4, 2) and (2, -1)->(3, 0); eigenvector 1 (1, 1)->(3, 3) and (-1, -1)->(-3, -3) with lambda = 3; eigenvector 2 (1, -1)->(1, -1) with lambda = 1; break case R = [[0, -1], [1, 0]] (90 deg rotation, 0 eigenvectors on the flat plane).
picture:   A flat 2D coordinate grid on warm paper with violet input arrows, dashed direction tracks, and pink output arrows that either split off into a V (ordinary) or print plum along the same line (eigenvectors).
chain:     build arrow from steps -> track where two one-step arrows land -> store landing columns in matrix -> combine columns on ordinary arrows (they turn) -> combine columns on diagonal arrows (they stay on line, stretching by lambda) -> test rotation (every arrow turns, zero eigenvectors) -> repeat matrix along eigenvector (predict multi-step growth directly).
moments:   whole-grid morph from square to sheared diamond; ordinary arrow splitting away from its dashed line with a pink wedge; prediction pause then (1, 1) gliding straight to (3, 3) along its track; all three arrows transforming together; 90-degree rotation swinging every arrow off its line; wildlife-habitat vector gliding straight along its diagonal eigenvector track as yearly totals scale 1 -> 3 -> 9 to exact scale.
terms:     vector (arrow made from right and up steps), matrix (two-column box recording where right and up steps land), eigenvector (nonzero vector kept on its own line by the matrix), eigenvalue (lambda, the stretch factor along that eigenvector's line).
breaks:    Pure 90-degree rotation matrix R = [[0, -1], [1, 0]] swings every vector sideways off its dashed line, leaving zero eigenvectors on the flat plane.
matters:   Forecasting wildlife populations split evenly between a north and south habitat: along the eigenvector line, each yearly matrix update keeps the balance fixed and multiplies the count by the eigenvalue (1 -> 3 -> 9), letting you predict future totals in one step.
remember:  An eigenvector is a direction a matrix only stretches, letting you predict repeated steps along that line at a glance.
*/

(function () {
  var F = Fable, K = F.kit, fmt = K.fmt, words = K.words;

  /* Exact toy matrices and vectors (all outputs computed programmatically) */
  var I = [[1, 0], [0, 1]];
  var A = [[2, 1], [1, 2]];
  var R = [[0, -1], [1, 0]];

  function mul(M, v) {
    return [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function lerpVec(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  }
  function lerpMat(M0, M1, t) {
    return [
      [lerp(M0[0][0], M1[0][0], t), lerp(M0[0][1], M1[0][1], t)],
      [lerp(M0[1][0], M1[1][0], t), lerp(M0[1][1], M1[1][1], t)]
    ];
  }
  function rotMat(deg) {
    var rad = deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
    return [[c, -s], [s, c]];
  }
  function angOf(v) {
    return Math.atan2(v[1], v[0]) * 180 / Math.PI;
  }

  var V0 = [2, 1];
  var B1 = mul(A, [1, 0]);
  var B2 = mul(A, [0, 1]);
  var U1 = [2, 0], AU1 = mul(A, U1);
  var U2 = [2, -1], AU2 = mul(A, U2);
  var E1 = [1, 1], AE1 = mul(A, E1), L1 = 3;
  var E1N = [-1, -1], AE1N = mul(A, E1N);
  var E2 = [1, -1], AE2 = mul(A, E2), L2 = 1;
  var R1 = [2, 0], R2 = [1, 1], R3 = [1, -1];
  var POWS = [1, L1, L1 * L1];

  /* Shared left-stage 2D coordinate grid: [-4, 4] x [-4, 4] inside x: 180..940, y: 160..920 */
  var OX = 560, OY = 540, U = 95, DOM = 4;
  var XMIN = OX - DOM * U, XMAX = OX + DOM * U;
  var YMIN = OY - DOM * U, YMAX = OY + DOM * U;
  var RX = 1480;

  function gx(x) { return OX + x * U; }
  function gy(y) { return OY - y * U; }

  /* Liang-Barsky clip to [XMIN, XMAX] x [YMIN, YMAX] so warped grid lines stay cleanly bounded */
  function clipSeg(x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, t0 = 0, t1 = 1;
    var p = [-dx, dx, -dy, dy];
    var q = [x0 - XMIN, XMAX - x0, y0 - YMIN, YMAX - y0];
    for (var i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-9) {
        if (q[i] < 0) return null;
      } else {
        var r = q[i] / p[i];
        if (p[i] < 0) {
          if (r > t1) return null;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return null;
          if (r < t1) t1 = r;
        }
      }
    }
    return [x0 + t0 * dx, y0 + t0 * dy, x0 + t1 * dx, y0 + t1 * dy];
  }

  function safeArrow(S, x1, y1, x2, y2, o) {
    o = o || {};
    var L = F.look;
    if (Math.hypot(x2 - x1, y2 - y1) < 14) {
      return L.disc(S, x1, y1, 8, { color: o.color || 'a2', seed: o.seed || 'sa' });
    }
    return L.arrow(S, x1, y1, x2, y2, o);
  }

  function dashedTrack(S, v, o) {
    o = o || {};
    var L = F.look;
    var s = 12, p0 = [-s * v[0], -s * v[1]], p1 = [s * v[0], s * v[1]];
    var seg = clipSeg(gx(p0[0]), gy(p0[1]), gx(p1[0]), gy(p1[1]));
    if (seg) {
      L.line(S, seg[0], seg[1], seg[2], seg[3], { color: o.color || 'a2', w: 'guide', lint: false, seed: o.seed || 'dt' });
    }
  }

  function drawGrid(S, c, mat, morphT) {
    var L = F.look, k;
    /* Faint fixed square reference grid */
    c.dim(0.18, function () {
      for (k = -DOM; k <= DOM; k++) {
        L.line(S, gx(k), YMIN, gx(k), YMAX, { color: 'a2', w: 2, lint: false, seed: 'rv' + k });
        L.line(S, XMIN, gy(k), XMAX, gy(k), { color: 'a2', w: 2, lint: false, seed: 'rh' + k });
      }
    });
    /* Warped pink grid lines when transforming */
    if (mat && morphT > 0.001) {
      c.dim(0.36 * Math.min(1, morphT * 1.4), function () {
        for (k = -8; k <= 8; k++) {
          var va0 = mul(mat, [k, -8]), va1 = mul(mat, [k, 8]);
          var sv = clipSeg(gx(va0[0]), gy(va0[1]), gx(va1[0]), gy(va1[1]));
          if (sv) L.line(S, sv[0], sv[1], sv[2], sv[3], { color: 'a1', w: 3, lint: false, seed: 'wv' + k });
          var ha0 = mul(mat, [-8, k]), ha1 = mul(mat, [8, k]);
          var sh = clipSeg(gx(ha0[0]), gy(ha0[1]), gx(ha1[0]), gy(ha1[1]));
          if (sh) L.line(S, sh[0], sh[1], sh[2], sh[3], { color: 'a1', w: 3, lint: false, seed: 'wh' + k });
        }
      });
    }
    /* Crisp coordinate axes */
    L.line(S, XMIN - 10, OY, XMAX + 14, OY, { color: 'a2', w: 4, lint: false, seed: 'axx' });
    L.line(S, OX, YMAX + 10, OX, YMIN - 14, { color: 'a2', w: 4, lint: false, seed: 'axy' });
    L.disc(S, OX, OY, 7, { color: 'a2', seed: 'orig' });

    /* Zoom-safe ticks */
    [-3, 0, 3].forEach(function (t, idx) {
      L.line(S, XMIN - 12, gy(t), XMIN, gy(t), { color: 'a2', w: 3, lint: false, seed: 'tyl' + idx });
      L.label(S, fmt(t, 0), XMIN - 22, gy(t), { size: 42, anchor: 'end', caps: false, lint: false });
      L.line(S, gx(t), YMAX, gx(t), YMAX + 12, { color: 'a2', w: 3, lint: false, seed: 'txb' + idx });
      L.label(S, fmt(t, 0), gx(t), YMAX + 54, { size: 42, anchor: 'middle', caps: false, lint: false });
    });
    L.eq(S, 'x', XMAX + 44, OY, { size: 46, lint: false });
    L.eq(S, 'y', OX, YMIN - 58, { size: 46, lint: false });
  }

  function matTex(M) {
    return '\\begin{bmatrix} ' + fmt(M[0][0], 0) + ' & ' + fmt(M[0][1], 0) + ' \\\\ ' + fmt(M[1][0], 0) + ' & ' + fmt(M[1][1], 0) + ' \\end{bmatrix}';
  }

  function colTex(v) {
    return '\\begin{bmatrix} ' + fmt(v[0], 0) + ' \\\\ ' + fmt(v[1], 0) + ' \\end{bmatrix}';
  }

  /* ------------------------------------------------------------------ Scene 1: Vector from scratch */
  function drawVec(S, c) {
    var L = F.look;
    var sx = c.v('sx', 0), sy = c.v('sy', 0), vp = c.v('vp', 0);

    c.part('grid', function () {
      drawGrid(S, c, I, 0);
    });
    c.part('steps:x', function () {
      var xEnd = gx(sx);
      L.line(S, OX, OY, xEnd, OY, { color: 'a1', w: 8, lint: false, seed: 'stx' });
      if (sx > 0.2) L.dim(S, OX, OY, xEnd, OY, fmt(V0[0], 0), { side: -1, off: 44, size: 48, color: 'a1', seed: 'dmx' });
    });
    c.part('steps:y', function () {
      var xAt = gx(V0[0]), yEnd = gy(sy);
      L.line(S, xAt, OY, xAt, yEnd, { color: 'a1', w: 8, lint: false, seed: 'sty' });
      L.disc(S, xAt, yEnd, 11, { color: 'a1', seed: 'pt0' });
      if (sy > 0.2) L.dim(S, xAt, OY, xAt, yEnd, fmt(V0[1], 0), { side: -1, off: 44, size: 48, color: 'a1', seed: 'dmy' });
    });
    c.part('vec', function () {
      var p = lerpVec([0, 0], V0, vp);
      safeArrow(S, OX, OY, gx(p[0]), gy(p[1]), { color: 'a2', w: 10, seed: 'v0' });
    });
    c.part('col', function () {
      var bx = L.eq(S, colTex(V0), RX - 60, 500, { size: 84 });
      L.label(S, 'RIGHT', bx.r + 74, bx.y + bx.h * 0.26, { size: 44, anchor: 'start' });
      L.label(S, 'UP', bx.r + 74, bx.y + bx.h * 0.74, { size: 44, anchor: 'start' });
    });
    c.part('term:vec', function () {
      L.term(S, 'vector', RX, 220, { size: 56 });
    });
  }

  /* ------------------------------------------------------------------ Scene 2: Matrix from two one-step arrows */
  function drawMat(S, c) {
    var L = F.look;
    var m = c.v('m', 0), sq = c.v('sq', 0), m1 = c.v('m1', 0), m2 = c.v('m2', 0);
    var curM = lerpMat(I, A, m);

    c.part('grid', function () {
      drawGrid(S, c, curM, m);
      if (sq > 0.01) {
        var c0 = [gx(0), gy(0)];
        var p1 = mul(curM, [1, 0]), p2 = mul(curM, [1, 1]), p3 = mul(curM, [0, 1]);
        c.dim(0.35 * sq, function () {
          L.path(S, [c0, [gx(p1[0]), gy(p1[1])], [gx(p2[0]), gy(p2[1])], [gx(p3[0]), gy(p3[1])]], {
            closed: true, color: 'a1', w: 5, fill: { color: 'a1', tone: 0.25 }, seed: 'usq', lint: false
          });
        });
      }
    });
    c.part('e1', function () {
      var cur1 = lerpVec([1, 0], B1, m1);
      safeArrow(S, OX, OY, gx(cur1[0]), gy(cur1[1]), { color: 'a1', w: 14, seed: 'e1p' });
      safeArrow(S, OX, OY, gx(1), gy(0), { color: 'a2', w: 8, seed: 'e1v' });
    });
    c.part('e2', function () {
      var cur2 = lerpVec([0, 1], B2, m2);
      safeArrow(S, OX, OY, gx(cur2[0]), gy(cur2[1]), { color: 'a1', w: 14, seed: 'e2p' });
      safeArrow(S, OX, OY, gx(0), gy(1), { color: 'a2', w: 8, seed: 'e2v' });
    });
    c.part('mat:c1', function () {
      L.label(S, 'COL 1', RX - 100, 420, { size: 44 });
      L.eq(S, colTex(B1), RX - 100, 550, { size: 78 });
    });
    c.part('mat:c2', function () {
      L.label(S, 'COL 2', RX + 100, 420, { size: 44 });
      L.eq(S, colTex(B2), RX + 100, 550, { size: 78 });
    });
    c.part('term:mat', function () {
      L.term(S, 'matrix', RX, 220, { size: 56 });
      L.eq(S, 'A = ' + matTex(A), RX, 770, { size: 68 });
    });
  }

  /* ------------------------------------------------------------------ Scene 3: Group A ALONE — Ordinary vectors turn */
  function drawOrd(S, c) {
    var L = F.look;
    var p1 = c.v('p1', 0), p2 = c.v('p2', 0);

    c.part('grid', function () {
      drawGrid(S, c, I, 0);
    });
    c.part('mat', function () {
      L.eq(S, 'A = ' + matTex(A), RX, 210, { size: 68 });
    });
    c.part('u1:in', function () {
      dashedTrack(S, U1, { seed: 'tu1' });
      safeArrow(S, OX, OY, gx(U1[0]), gy(U1[1]), { color: 'a2', w: 9, seed: 'u1i' });
    });
    c.part('u1:wedge', function () {
      var cur = lerpVec(U1, AU1, p1), a1 = angOf(cur);
      if (a1 > 1.5) L.angle(S, OX, OY, 0, a1, { r: 110, color: 'a1', tone: 0.45, seed: 'wu1' });
    });
    c.part('u1:out', function () {
      var cur = lerpVec(U1, AU1, p1);
      safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 14, seed: 'u1o' });
    });
    c.part('calc:1:set', function () {
      L.eq(S, 'A' + colTex(U1) + ' = 2' + colTex(B1) + ' + 0' + colTex(B2), RX, 485, { size: 46 });
    });
    c.part('calc:1:res', function () {
      L.eq(S, '= ' + colTex(AU1), RX, 695, { size: 62 });
    });
    c.part('u2:in', function () {
      dashedTrack(S, U2, { seed: 'tu2' });
      safeArrow(S, OX, OY, gx(U2[0]), gy(U2[1]), { color: 'a2', w: 9, seed: 'u2i' });
    });
    c.part('u2:wedge', function () {
      var cur = lerpVec(U2, AU2, p2), a0 = angOf(U2), a1 = angOf(cur);
      if (a1 - a0 > 1.5) L.angle(S, OX, OY, a0, a1, { r: 110, color: 'a1', tone: 0.45, seed: 'wu2' });
    });
    c.part('u2:out', function () {
      var cur = lerpVec(U2, AU2, p2);
      safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 14, seed: 'u2o' });
    });
    c.part('calc:2:set', function () {
      L.eq(S, 'A' + colTex(U2) + ' = 2' + colTex(B1) + ' - 1' + colTex(B2), RX, 485, { size: 46 });
    });
    c.part('calc:2:res', function () {
      L.eq(S, '= ' + colTex(AU2), RX, 695, { size: 62 });
    });
  }

  /* ------------------------------------------------------------------ Scene 4: Group B ALONE — First Eigenvector (1,1) & (-1,-1), lambda = 3 */
  function drawEig1(S, c) {
    var L = F.look;
    var p1 = c.v('p1', 0), p2 = c.v('p2', 0);

    c.part('grid', function () {
      drawGrid(S, c, I, 0);
    });
    c.part('mat', function () {
      L.eq(S, 'A = ' + matTex(A), RX, 200, { size: 68 });
    });
    c.part('ev:in', function () {
      dashedTrack(S, E1, { seed: 'te1' });
      safeArrow(S, OX, OY, gx(E1[0]), gy(E1[1]), { color: 'a2', w: 9, seed: 'e1i' });
    });
    c.part('ev:out', function () {
      var cur = lerpVec(E1, AE1, p1);
      safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 15, seed: 'e1o' });
      safeArrow(S, OX, OY, gx(E1[0]), gy(E1[1]), { color: 'a2', w: 9, seed: 'e1io' });
    });
    c.part('calc:pos:set', function () {
      L.eq(S, 'A' + colTex(E1) + ' = ' + colTex(B1) + ' + ' + colTex(B2), RX, 475, { size: 50 });
    });
    c.part('calc:pos:res', function () {
      L.eq(S, '= ' + colTex(AE1), RX, 690, { size: 64 });
    });
    c.part('ev:neg:in', function () {
      safeArrow(S, OX, OY, gx(E1N[0]), gy(E1N[1]), { color: 'a2', w: 9, seed: 'e1ni' });
    });
    c.part('ev:neg:out', function () {
      var cur = lerpVec(E1N, AE1N, p2);
      safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 15, seed: 'e1no' });
      safeArrow(S, OX, OY, gx(E1N[0]), gy(E1N[1]), { color: 'a2', w: 9, seed: 'e1nio' });
    });
    c.part('calc:neg:set', function () {
      L.eq(S, 'A' + colTex(E1N) + ' = -' + colTex(B1) + ' - ' + colTex(B2), RX, 485, { size: 46 });
    });
    c.part('calc:neg:res', function () {
      L.eq(S, '= ' + colTex(AE1N), RX, 690, { size: 62 });
    });
    c.part('term:ev', function () {
      L.term(S, 'eigenvector', RX, 470, { size: 56 });
    });
    c.part('term:val', function () {
      L.term(S, 'eigenvalue', RX, 650, { size: 56 });
      L.num(S, fmt(L1, 0), RX, 855, { size: 175, color: 'a1' });
    });
  }

  /* ------------------------------------------------------------------ Scene 5: Second Eigenvector ALONE — (1,-1), lambda = 1 */
  function drawEig2(S, c) {
    var L = F.look;
    var m = c.v('m', 0);
    var curM = lerpMat(I, A, m);

    c.part('grid', function () {
      drawGrid(S, c, curM, m);
    });
    c.part('mat', function () {
      L.eq(S, 'A = ' + matTex(A), RX, 210, { size: 68 });
    });
    c.part('e2:in', function () {
      dashedTrack(S, E2, { seed: 'te2' });
      safeArrow(S, OX, OY, gx(E2[0]), gy(E2[1]), { color: 'a2', w: 9, seed: 'e2i' });
    });
    c.part('e2:out', function () {
      var cur = mul(curM, E2);
      safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 15, seed: 'e2o' });
      safeArrow(S, OX, OY, gx(E2[0]), gy(E2[1]), { color: 'a2', w: 9, seed: 'e2io' });
    });
    c.part('calc:set', function () {
      L.eq(S, 'A' + colTex(E2) + ' = ' + colTex(B1) + ' - ' + colTex(B2), RX, 480, { size: 50 });
    });
    c.part('calc:res', function () {
      L.eq(S, '= ' + colTex(AE2), RX, 690, { size: 64 });
    });
    c.part('val', function () {
      L.term(S, 'eigenvalue', RX, 500, { size: 56 });
      L.num(S, fmt(L2, 0), RX, 720, { size: 190, color: 'a1' });
    });
  }

  /* ------------------------------------------------------------------ Scene 6: Both together — Ordinary vs Eigenvectors */
  function drawBoth(S, c) {
    var L = F.look;
    var morph = c.v('morph', 0);
    var curM = lerpMat(I, A, morph);

    c.part('grid', function () {
      drawGrid(S, c, curM, morph);
    });
    c.part('ord', function () {
      dashedTrack(S, U1, { seed: 'bto' });
      if (morph > 0.02) {
        var cur = mul(curM, U1), a1 = angOf(cur);
        if (a1 > 1.5) L.angle(S, OX, OY, 0, a1, { r: 105, color: 'a1', tone: 0.42, seed: 'bow' });
        safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 14, seed: 'boo' });
      }
      safeArrow(S, OX, OY, gx(U1[0]), gy(U1[1]), { color: 'a2', w: 9, seed: 'boi' });
    });
    c.part('eig:1', function () {
      dashedTrack(S, E1, { seed: 'bt1' });
      if (morph > 0.02) {
        var c1 = mul(curM, E1);
        safeArrow(S, OX, OY, gx(c1[0]), gy(c1[1]), { color: 'a1', w: 15, seed: 'b1o' });
      }
      safeArrow(S, OX, OY, gx(E1[0]), gy(E1[1]), { color: 'a2', w: 9, seed: 'b1i' });
    });
    c.part('eig:2', function () {
      dashedTrack(S, E2, { seed: 'bt2' });
      if (morph > 0.02) {
        var c2 = mul(curM, E2);
        safeArrow(S, OX, OY, gx(c2[0]), gy(c2[1]), { color: 'a1', w: 15, seed: 'b2o' });
      }
      safeArrow(S, OX, OY, gx(E2[0]), gy(E2[1]), { color: 'a2', w: 9, seed: 'b2i' });
    });
    c.part('key', function () {
      L.eq(S, '\\mathbf{v}_1 \\to \\times 3', RX, 320, { size: 64 });
      L.eq(S, '\\mathbf{v}_2 \\to \\times 1', RX, 520, { size: 64 });
      L.label(S, 'OTHERS TURN', RX, 720, { size: 48 });
    }, { tie: 'eig' });
  }

  /* ------------------------------------------------------------------ Scene 7: Formal equation A v = lambda v with geometric visual twins */
  function miniCross(S, cx, cy, r, prefix) {
    var L = F.look;
    L.line(S, cx - r, cy, cx + r, cy, { color: 'a2', w: 3, lint: false, seed: prefix + 'x' });
    L.line(S, cx, cy - r, cx, cy + r, { color: 'a2', w: 3, lint: false, seed: prefix + 'y' });
  }

  function drawEq(S, c) {
    var L = F.look;
    var row = L.eqRow(S, ['A', '\\mathbf{v}', '=', '\\lambda', '\\mathbf{v}'], 960, 485, { size: 132, gap: 110 });
    var bA = row[0].box, bv1 = row[1].box, blam = row[3].box, bv2 = row[4].box;

    c.part('sym:A', function () {
      row[0].draw();
      var cx = bA.cx, cy = 255, u = 22;
      c.dim(0.3, function () {
        L.path(S, [[cx, cy], [cx + u, cy], [cx + u, cy - u], [cx, cy - u]], { closed: true, color: 'a2', w: 3, seed: 'tAu', lint: false });
      });
      L.path(S, [[cx - u, cy + u], [cx + u, cy], [cx + 2 * u, cy - 2 * u], [cx, cy - u]], { closed: true, color: 'a1', w: 4, fill: { color: 'a1', tone: 0.3 }, seed: 'tAs', lint: false });
      var tb = L.term(S, 'matrix', 460, 665, { size: 48 });
      L.arrow(S, 460, tb.y - 12, bA.cx - 8, bA.b + 12, { color: 'a2', w: 'thin', seed: 'eqa' });
    });
    c.part('sym:v1', function () {
      row[1].draw();
      var cx = bv1.cx, cy = 255;
      miniCross(S, cx, cy, 46, 'tv1');
      L.line(S, cx - 38, cy + 38, cx + 44, cy - 44, { color: 'a2', w: 'guide', lint: false, seed: 'tv1d' });
      L.arrow(S, cx, cy, cx + 32, cy - 32, { color: 'a2', w: 8, seed: 'tv1a' });
      var tb = L.term(S, 'eigenvector', 960, 665, { size: 48 });
      L.arrow(S, 920, tb.y - 12, bv1.cx, bv1.b + 12, { color: 'a2', w: 'thin', seed: 'eqv' });
    });
    c.part('sym:eq', function () {
      row[2].draw();
    });
    c.part('sym:lam', function () {
      row[3].draw();
      var cx = blam.cx, cy = 255;
      miniCross(S, cx - 34, cy, 44, 'tlm');
      L.line(S, cx - 64, cy + 30, cx + 16, cy - 50, { color: 'a2', w: 'guide', lint: false, seed: 'tlmd' });
      L.arrow(S, cx - 34, cy, cx + 12, cy - 46, { color: 'a1', w: 10, seed: 'tlma' });
      L.eq(S, '\\times 3', cx + 56, cy + 8, { size: 48 });
      var tb = L.term(S, 'eigenvalue', 1460, 665, { size: 48 });
      L.arrow(S, 1460, tb.y - 12, blam.cx + 8, blam.b + 12, { color: 'a2', w: 'thin', seed: 'eql' });
    });
    c.part('sym:v2', function () {
      row[4].draw();
      var cx = bv2.cx, cy = 255;
      miniCross(S, cx, cy, 46, 'tv2');
      L.line(S, cx - 38, cy + 38, cx + 44, cy - 44, { color: 'a2', w: 'guide', lint: false, seed: 'tv2d' });
      L.arrow(S, cx, cy, cx + 32, cy - 32, { color: 'a2', w: 8, seed: 'tv2a' });
    });
    c.part('num:1', function () {
      L.eq(S, matTex(A) + colTex(E1) + ' = 3' + colTex(E1), 660, 880, { size: 52 });
    });
    c.part('num:2', function () {
      L.arrow(S, 940, 880, 1085, 880, { color: 'a2', w: 'thin', seed: 'numar' });
      var res = L.eq(S, colTex(AE1) + ' = ' + colTex([L1 * E1[0], L1 * E1[1]]), 1310, 880, { size: 54 });
      L.under(S, res, { color: 'a1' });
    });
  }

  /* ------------------------------------------------------------------ Scene 8: Where it breaks — 90 deg rotation matrix */
  function drawRot(S, c) {
    var L = F.look;
    var ang = c.v('ang', 0);
    var curM = rotMat(ang);

    c.part('grid', function () {
      drawGrid(S, c, curM, ang > 0.5 ? 1 : 0);
    });
    c.part('rmat', function () {
      L.eq(S, 'R = ' + matTex(R), RX, 220, { size: 68 });
      L.eq(S, '90^\\circ', RX, 410, { size: 78 });
    });
    c.part('vecs', function () {
      [R1, R2, R3].forEach(function (v, idx) {
        dashedTrack(S, v, { seed: 'rt' + idx });
        var cur = mul(curM, v), a0 = angOf(v);
        if (ang > 2) {
          L.angle(S, OX, OY, a0, a0 + ang, { r: 68 + idx * 18, color: 'a1', tone: 0.32, right: ang > 88, seed: 'ra' + idx });
          safeArrow(S, OX, OY, gx(cur[0]), gy(cur[1]), { color: 'a1', w: 13, seed: 'ro' + idx });
        }
        safeArrow(S, OX, OY, gx(v[0]), gy(v[1]), { color: 'a2', w: 8, seed: 'ri' + idx });
      });
    });
    c.part('verdict', function () {
      L.num(S, fmt(0, 0), RX, 670, { size: 190, color: 'a1' });
      L.label(S, 'EIGENVECTORS', RX, 860, { size: 46 });
    });
  }

  /* ------------------------------------------------------------------ Scene 9: Why it matters — wildlife habitat forecasting (100% computed to scale) */
  function drawMatters(S, c) {
    var L = F.look;
    var st = c.v('st', 0);
    var PX = 330, PY = 280, PW = 500, PH = 500, DOMM = 10;
    var BASEY = PY + PH;
    var XS = [1100, 1340, 1580], BW = 120, BAR_MAX_H = 450, MAX_POW = POWS[POWS.length - 1];
    function mx(v) { return PX + (v / DOMM) * PW; }
    function my(v) { return BASEY - (v / DOMM) * PH; }
    function barH(v) { return (v / MAX_POW) * BAR_MAX_H; }

    c.part('mgrid', function () {
      c.dim(0.16, function () {
        [3, 9].forEach(function (v, idx) {
          L.line(S, mx(v), PY, mx(v), BASEY, { color: 'a2', w: 2, lint: false, seed: 'mgv' + idx });
          L.line(S, PX, my(v), PX + PW, my(v), { color: 'a2', w: 2, lint: false, seed: 'mgh' + idx });
        });
      });
      L.axes(S, { x: PX, y: PY, w: PW, h: PH }, {
        x: { dom: [0, DOMM], ticks: [0, 3, 9], label: 'north', at: 'under' },
        y: { dom: [0, DOMM], ticks: [0, 3, 9], label: 'south' }
      });
      L.line(S, mx(0), my(0), mx(DOMM), my(DOMM), { color: 'a2', w: 'guide', lint: false, seed: 'mtrack' });
      L.axes(S, { x: XS[0], y: 310, w: XS[2] - XS[0], h: BASEY - 310 }, {
        x: { dom: [0, 2], ticks: [0, 1, 2], label: 'years', at: 'under' },
        y: false
      });
    });
    c.part('mstart', function () {
      safeArrow(S, mx(0), my(0), mx(POWS[0]), my(POWS[0]), { color: 'a2', w: 9, seed: 'mv0' });
      L.disc(S, mx(POWS[0]), my(POWS[0]), 9, { color: 'a2', seed: 'md0' });
      var h0 = barH(POWS[0]);
      L.block(S, XS[0] - BW / 2, BASEY - h0, BW, h0, { color: 'a2', seed: 'mb0' });
      L.num(S, fmt(POWS[0], 0), XS[0], BASEY - h0 - 48, { size: 68, color: 'a2' });
    });
    c.part('mstep', function () {
      var cur = Math.pow(L1, st);
      safeArrow(S, mx(0), my(0), mx(cur), my(cur), { color: 'a1', w: 14, seed: 'mv1' });
      safeArrow(S, mx(0), my(0), mx(POWS[0]), my(POWS[0]), { color: 'a2', w: 9, seed: 'mv0b' });
      if (st >= 0.95) L.disc(S, mx(POWS[1]), my(POWS[1]), 10, { color: 'a1', seed: 'md1' });
      if (st >= 1.95) L.disc(S, mx(POWS[2]), my(POWS[2]), 11, { color: 'a1', seed: 'md2' });
      for (var k = 1; k < POWS.length; k++) {
        var frac = Math.max(0, Math.min(1, st - (k - 1)));
        if (frac <= 0.01) continue;
        var h = barH(POWS[k]) * frac;
        L.block(S, XS[k] - BW / 2, BASEY - h, BW, h, { color: 'a1', seed: 'mb' + k });
        if (frac > 0.6) {
          L.num(S, fmt(POWS[k], 0), XS[k], BASEY - h - 48, { size: 72, color: 'a1' });
        }
      }
    });
    c.part('mjump', function () {
      L.label(S, 'EIGENVECTOR LINE', PX + PW * 0.72, 200, { size: 40 });
      L.arrow(S, XS[0] + 24, BASEY - barH(POWS[0]) - 108, XS[2] - 78, BASEY - barH(POWS[2]) - 18, { color: 'a2', w: 'data', bend: -0.14, seed: 'mjump' });
      L.eq(S, '\\times ' + fmt(L1, 0) + ' \\; \\text{EACH YEAR}', XS[1], 200, { size: 52 });
    });
  }

  F.film({
    id: 'eigenvectors',
    name: 'What is an eigenvector?',
    voice: 'af_heart',
    pronounce: { 'v': 'vee', 'A': 'ay', 'Av': 'ay vee', 'R': 'are' },
    shots: [
      /* Shot 1: Title card */
      {
        id: 'title',
        card: true,
        say: 'When a flat grid stretches and tilts, almost every arrow turns. Yet a few special arrows refuse to turn at all.',
        draw: function (S) { F.look.card(S, ['What is an', 'eigenvector?']); }
      },

      /* Scene 1: vec (Shots 2-3) */
      {
        id: 'vec-orient',
        scene: 'vec',
        draw: drawVec,
        beats: [
          {
            say: 'To see how that happens, start on a flat square grid with zero at the crossing of its horizontal and vertical lines.',
            show: 'grid',
            focus: 'grid',
            cam: { on: [560, 540], z: 1.35 }
          },
          {
            say: 'From that center dot, count ' + words(fmt(V0[0], 0)) + ' steady steps to the right along the flat line.',
            show: 'steps:x',
            focus: ['grid', 'steps:x'],
            set: { sx: V0[0], over: 1.2 }
          },
          {
            say: 'Next, climb ' + words(fmt(V0[1], 0)) + ' full step straight up from there.',
            show: 'steps:y',
            focus: ['grid', 'steps:y'],
            set: { sy: V0[1], over: 1.0 }
          }
        ]
      },
      {
        id: 'vec-name',
        scene: 'vec',
        draw: drawVec,
        beats: [
          {
            say: 'Now draw one straight violet arrow from the middle directly to that landing spot.',
            show: 'vec',
            focus: ['grid', 'vec'],
            set: { vp: 1, over: 1.1 },
            cam: 'wide'
          },
          {
            say: 'We store that arrow as a stacked pair of numbers, putting right steps on top and up steps below.',
            show: 'col',
            focus: ['vec', 'col']
          },
          {
            say: 'In mathematics, any arrow built from a direction and a length like this is called a vector.',
            show: 'term:vec',
            focus: ['vec', 'term:vec']
          }
        ]
      },

      /* Scene 2: mat (Shots 4-5) */
      {
        id: 'mat-morph',
        scene: 'mat',
        draw: drawMat,
        beats: [
          {
            say: 'Now imagine a steady rule that stretches and tilts every vector across this flat grid at once.',
            show: 'grid',
            focus: 'grid',
            set: { m: 1, over: 2.2 },
            cam: { on: [560, 540], z: 1.35 }
          },
          {
            say: 'Because straight lines stay straight and evenly spaced, tracking this single one-by-one square tells us how the entire grid moves.',
            set: { m: 0, sq: 1, over: 1.6 },
            focus: 'grid'
          }
        ]
      },
      {
        id: 'mat-cols',
        scene: 'mat',
        draw: drawMat,
        beats: [
          {
            say: 'First watch only the one-step arrow pointing right glide to ' + words(fmt(B1[0], 0)) + ' right and ' + words(fmt(B1[1], 0)) + ' up.',
            show: 'e1',
            focus: 'e1',
            set: { m1: 1, sq: 0, over: 1.8 },
            cam: { on: [630, 500], z: 1.5 }
          },
          {
            say: 'To remember where that first step lands, we write its new coordinates down inside the first column.',
            show: 'mat:c1',
            focus: ['e1', 'mat:c1'],
            cam: 'wide'
          },
          {
            say: 'Now leave that first step behind and watch the upward one-step arrow glide to ' + words(fmt(B2[0], 0)) + ' right and ' + words(fmt(B2[1], 0)) + ' up.',
            hide: 'e1',
            show: 'e2',
            focus: 'e2',
            set: { m2: 1, over: 1.8 }
          },
          {
            say: 'Then we place that second landing vector right beside the first, filling our two columns.',
            show: 'mat:c2',
            focus: ['e2', 'mat']
          },
          {
            say: 'That tidy box of two landing columns is called a matrix, and it defines the entire grid motion.',
            show: 'term:mat',
            focus: ['mat', 'term:mat']
          }
        ]
      },

      /* Scene 3: ord — Group A ALONE (Shots 6-7) */
      {
        id: 'ord-horiz',
        scene: 'ord',
        draw: drawOrd,
        beats: [
          {
            say: 'Now carry that same two-column matrix onto a fresh grid to see how it transforms any other vector.',
            show: ['grid', 'mat'],
            focus: 'mat'
          },
          {
            say: 'First look only at a vector pointing ' + words(fmt(U1[0], 0)) + ' steps right, resting along its dashed track.',
            show: 'u1:in',
            focus: 'u1:in'
          },
          {
            say: 'Because each step lands on its column, ' + words(fmt(U1[0], 0)) + ' right steps take ' + words(fmt(U1[0], 0)) + ' copies of column one and none of column two.',
            show: 'calc:1:set',
            focus: ['mat', 'calc:1:set']
          },
          {
            say: 'That doubling lands the output at ' + words(fmt(AU1[0], 0)) + ' right and ' + words(fmt(AU1[1], 0)) + ' up.',
            show: 'calc:1:res',
            focus: 'calc:1'
          },
          {
            say: 'Watch the pink output swing upward off that dashed track, turning through a clear angle.',
            show: ['u1:out', 'u1:wedge'],
            focus: 'u1',
            set: { p1: 1, over: 1.8 },
            pause: 'land'
          }
        ]
      },
      {
        id: 'ord-mix',
        scene: 'ord',
        draw: drawOrd,
        beats: [
          {
            say: 'Now clear that arrow and test a slanted vector pointing ' + words(fmt(U2[0], 0)) + ' right and ' + words(fmt(Math.abs(U2[1]), 0)) + ' down, at ' + words(fmt(U2[1], 0)) + '.',
            hide: ['u1', 'calc:1'],
            show: 'u2:in',
            focus: 'u2:in'
          },
          {
            say: 'Here we take ' + words(fmt(U2[0], 0)) + ' copies of column one, then subtract one copy of column two.',
            show: 'calc:2:set',
            focus: ['mat', 'calc:2:set']
          },
          {
            say: 'Combining those two columns gives an output at ' + words(fmt(AU2[0], 0)) + ' right and ' + words(fmt(AU2[1], 0)) + ' up.',
            show: 'calc:2:res',
            focus: 'calc:2'
          },
          {
            say: 'Again the pink arrow swings up off its dashed line, flattening onto the horizontal axis.',
            hide: 'calc:2',
            show: ['u2:out', 'u2:wedge'],
            focus: 'u2',
            set: { p2: 1, over: 1.8 },
            cam: { on: [560, 540], z: 1.35 }
          },
          {
            say: 'Notice that clear pink angle off the dashed line, and ask whether any special direction stays straight.',
            focus: 'u2',
            pause: 'land'
          }
        ]
      },

      /* Scene 4: eig1 — Group B ALONE (Shots 8-10, with think: 3.5 prediction stop) */
      {
        id: 'eig1-predict',
        scene: 'eig1',
        draw: drawEig1,
        think: 3.5,
        beats: [
          {
            say: 'Carry our same matrix onto a clean grid to test a diagonal direction.',
            show: ['grid', 'mat'],
            focus: 'mat'
          },
          {
            say: 'Place a violet arrow at ' + words(fmt(E1[0], 0)) + ' right and ' + words(fmt(E1[1], 0)) + ' up. Pause and predict whether it turns away or stays on that line.',
            show: 'ev:in',
            focus: 'ev:in'
          }
        ]
      },
      {
        id: 'eig1-reveal',
        scene: 'eig1',
        draw: drawEig1,
        beats: [
          {
            say: 'Because this vector takes one copy of each column, we add both columns straight together.',
            show: 'calc:pos:set',
            focus: ['mat', 'calc:pos:set']
          },
          {
            say: 'Adding them gives ' + words(fmt(AE1[0], 0)) + ' right and ' + words(fmt(AE1[1], 0)) + ' up, lying directly along that same diagonal.',
            show: 'calc:pos:res',
            focus: 'calc:pos'
          },
          {
            say: 'Watch the pink arrow glide straight outward along the exact same diagonal line, never turning.',
            show: 'ev:out',
            focus: 'ev',
            set: { p1: 1, over: 2.0 },
            pause: 'land'
          },
          {
            say: 'It reaches ' + words(fmt(AE1[0], 0)) + ' right and ' + words(fmt(AE1[1], 0)) + ' up, stretching to exactly ' + words(fmt(L1, 0)) + ' times its original length.',
            hide: 'calc:pos',
            cam: { on: [560, 540], z: 1.35 },
            focus: 'ev',
            pause: 'land'
          }
        ]
      },
      {
        id: 'eig1-name',
        scene: 'eig1',
        draw: drawEig1,
        beats: [
          {
            say: 'Now test a second vector on that very same line, pointing backward to ' + words(fmt(E1N[0], 0)) + ' and ' + words(fmt(E1N[1], 0)) + '.',
            cam: 'wide',
            show: 'ev:neg:in',
            focus: 'ev:neg:in'
          },
          {
            say: 'Because it points backward along both axes, we subtract one copy of each column.',
            show: 'calc:neg:set',
            focus: ['mat', 'calc:neg:set']
          },
          {
            say: 'That sum lands at ' + words(fmt(AE1N[0], 0)) + ' and ' + words(fmt(AE1N[1], 0)) + ', pointing the exact same backward way.',
            show: 'calc:neg:res',
            focus: 'calc:neg'
          },
          {
            say: 'Once again the pink arrow glides right along the track, stretching backward by the exact same factor of ' + words(fmt(L1, 0)) + '.',
            show: 'ev:neg:out',
            focus: 'ev:neg',
            set: { p2: 1, over: 1.8 },
            pause: 'land'
          },
          {
            say: 'Any nonzero vector that stays on its own line like this is called an eigenvector.',
            hide: 'calc:neg',
            show: 'term:ev',
            focus: ['ev', 'term:ev']
          },
          {
            say: 'And the stretch number along that line, here ' + words(fmt(L1, 0)) + ', is called its eigenvalue.',
            show: 'term:val',
            focus: ['ev', 'term:val']
          }
        ]
      },

      /* Scene 5: eig2 — Second Eigenvector ALONE (Shots 11-12) */
      {
        id: 'eig2-setup',
        scene: 'eig2',
        draw: drawEig2,
        beats: [
          {
            say: 'Could our same matrix hide a second eigenvector pointing along another direction?',
            show: ['grid', 'mat'],
            focus: 'mat'
          },
          {
            say: 'Try the opposite diagonal, starting at ' + words(fmt(E2[0], 0)) + ' right and ' + words(fmt(Math.abs(E2[1]), 0)) + ' down, at ' + words(fmt(E2[1], 0)) + '.',
            show: 'e2:in',
            focus: 'e2:in'
          }
        ]
      },
      {
        id: 'eig2-action',
        scene: 'eig2',
        draw: drawEig2,
        beats: [
          {
            say: 'Here we take one copy of the first column and subtract one copy of the second.',
            show: 'calc:set',
            focus: ['mat', 'calc:set']
          },
          {
            say: 'That subtraction returns ' + words(fmt(AE2[0], 0)) + ' right and ' + words(fmt(Math.abs(AE2[1]), 0)) + ' down, the exact vector we started with.',
            show: 'calc:res',
            focus: 'calc'
          },
          {
            say: 'As the whole grid stretches diagonally, this eigenvector neither turns nor grows, staying right on itself.',
            hide: 'calc',
            show: 'e2:out',
            focus: 'e2',
            set: { m: 1, over: 2.2 },
            cam: { on: [560, 540], z: 1.35 },
            pause: 'land'
          },
          {
            say: 'Beside our matrix, the pink output vector rests directly on top of the violet arrow.',
            cam: 'wide',
            focus: ['e2', 'mat']
          },
          {
            say: 'Because its length stayed completely unchanged, its eigenvalue along this second diagonal is just ' + words(fmt(L2, 0)) + '.',
            show: 'val',
            focus: ['e2', 'val'],
            pause: 'land'
          }
        ]
      },

      /* Scene 6: both — Group A + Group B Combined (Shot 13) */
      {
        id: 'compare-all',
        scene: 'both',
        draw: drawBoth,
        beats: [
          {
            say: 'Now bring our ordinary horizontal vector back onto the starting grid first.',
            cam: { on: [560, 540], z: 1.35 },
            show: ['grid', 'ord'],
            focus: 'ord'
          },
          {
            say: 'Then place both diagonal eigenvectors beside it along their dashed lines.',
            show: 'eig',
            focus: 'eig'
          },
          {
            say: 'Watch the whole grid transform together: the ordinary arrow swings away, while both eigenvectors ride straight along their tracks.',
            cam: 'wide',
            focus: ['ord', 'eig'],
            set: { morph: 1, over: 2.5 },
            pause: 'land'
          },
          {
            say: 'One eigenvector stretches by ' + words(fmt(L1, 0)) + ', the other holds at ' + words(fmt(L2, 0)) + ', and everything between them turns.',
            show: 'key',
            focus: ['ord', 'eig'],
            pause: 'land'
          }
        ]
      },

      /* Scene 7: eq — Formal equation Av = lambda v (Shots 14-15) */
      {
        id: 'eq-build',
        scene: 'eq',
        draw: drawEq,
        beats: [
          {
            say: 'Now we can write that exact geometric rule in one short formula, starting with our matrix.',
            show: 'sym:A',
            focus: 'sym:A'
          },
          {
            say: 'Multiply the matrix by any eigenvector, written with the bold letter v.',
            show: 'sym:v1',
            focus: 'sym:v1'
          },
          {
            say: 'That product must equal something that points in the exact same direction.',
            show: 'sym:eq',
            focus: 'sym:eq'
          },
          {
            say: 'Write the Greek letter lambda for the eigenvalue, our pure stretch number.',
            show: 'sym:lam',
            focus: 'sym:lam'
          },
          {
            say: 'Finish with that same eigenvector v on the right, stretched without turning.',
            show: 'sym:v2',
            focus: 'sym:v2'
          }
        ]
      },
      {
        id: 'eq-check',
        scene: 'eq',
        draw: drawEq,
        beats: [
          {
            say: 'Plug in our first eigenvector of ' + words(fmt(E1[0], 0)) + ' and ' + words(fmt(E1[1], 0)) + ' alongside its eigenvalue ' + words(fmt(L1, 0)) + '.',
            show: 'num:1',
            focus: ['sym', 'num:1']
          },
          {
            say: 'Both sides land on ' + words(fmt(AE1[0], 0)) + ' and ' + words(fmt(AE1[1], 0)) + ', proving the rule holds exactly.',
            show: 'num:2',
            focus: 'num',
            pause: 'land'
          }
        ]
      },

      /* Scene 8: rot — Where it breaks (Shot 16) */
      {
        id: 'breaks-rot',
        scene: 'rot',
        draw: drawRot,
        beats: [
          {
            say: 'Does every two by two matrix have an eigenvector? Let us test a quarter turn.',
            show: ['grid', 'rmat'],
            focus: 'rmat'
          },
          {
            say: 'Spin the entire grid by ninety degrees and watch what happens to every vector.',
            cam: { on: [560, 540], z: 1.35 },
            show: 'vecs',
            focus: 'vecs',
            set: { ang: 90, over: 2.4 }
          },
          {
            say: 'Look at our quarter-turn matrix beside those vectors: every single arrow sits ninety degrees off its dashed line.',
            cam: 'wide',
            focus: ['rmat', 'vecs'],
            pause: 'land'
          },
          {
            say: 'Because every arrow turns away from its starting line, this flat quarter turn has zero eigenvectors on the plane.',
            show: 'verdict',
            focus: ['vecs', 'verdict'],
            pause: 'land'
          }
        ]
      },

      /* Scene 9: matters — Why it matters (Shot 17) */
      {
        id: 'matters-forecast',
        scene: 'matters',
        draw: drawMatters,
        beats: [
          {
            say: 'So when a matrix does have an eigenvector, it helps forecast wildlife populations split evenly between a north and south habitat.',
            show: ['mgrid', 'mstart'],
            focus: 'mstart'
          },
          {
            say: 'Because this vector lies on our eigenvector line, each yearly update keeps both habitats balanced and multiplies the count by ' + words(fmt(L1, 0)) + '.',
            show: 'mstep',
            focus: 'mstep',
            set: { st: 2, over: 2.2 },
            pause: 'land'
          },
          {
            say: 'Instead of re-running the matrix year after year, you can predict future wildlife totals in one step using the eigenvalue alone.',
            show: 'mjump',
            focus: ['mstep', 'mjump'],
            cam: { on: [960, 535], z: 1.3 },
            pause: 'land'
          }
        ]
      },

      /* Shot 18: Closing card */
      {
        id: 'close',
        card: true,
        say: 'An eigenvector is a direction a matrix only stretches, letting you predict repeated steps along that line at a glance.',
        draw: function (S) { F.look.card(S, ['Stretch,', 'never turn']); }
      }
    ]
  });
})();
