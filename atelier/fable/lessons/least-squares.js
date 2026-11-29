/* least-squares — "Which line fits best?"  8 steps in Fable Press (renders in press and pressnight unchanged).

   ONE STAGE FOR THE WHOLE LESSON. Law 5: PRINT STAYS, PENCIL BELONGS TO ITS STEP.
     Print (plot, lines, dots, squares, piles, totals, bowl) never moves: new print is full strength, old print dims
     (about 0.5 for numerals and labels). Pencil (question, worked subtraction, lens, notes, written sum, arrows,
     prompt, leaders) is drawn on its own step only. Kept pencil: the lens and its arrow on step 3 (the square is
     drawn inside it) and the written sum on step 5 (it follows the knob).
     plot    left, x 190..624 / y 390..886 (1 data unit = 62 px). Line names right of the plot, at the line ends.
     piles   right, starting x 850 (a clear gap after the line names). Line B's row on top (baseline 410), line A's
             row under it (baseline 580 = the written total's line), line A's total at x 1560, line B's right after its pile.
             Steps 4-5: the written sum sits between line A's pile and its total.
     bowl    bottom right: total against slope (axes from step 5), five small plots over their points (step 6).
     step 8  the formula over the plot; leaders to a square, a dot, the line and the pile. The check sits next to 0.94.
   COLOUR: pink a1 = line A (the poor line) and its squares; violet a2 = line B (the best line) and its squares;
   graphite pencil = the tutor. Every number is computed from Fable.data.fit. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, fit = F.data.fit;
  function P() { return F.press; }
  function f(v, d) { return F.kit.fmt(v, d == null ? 2 : d); }

  /* ---------------------------------------------------------------- stage layout (fixed for all steps) */
  var U = 62, X0 = 190, Y0 = 886;
  function sx(x) { return X0 + x * U; }
  function sy(y) { return Y0 - y * U; }
  var WK = 4, BL = 1;                       /* the worked dot (x = 5, above line A) and a dot below it (x = 2) */
  /* the written sum (size 32): its total line is where line A's pile and its total sit */
  var SUM = { r: 1500, y: 330, size: 32 };
  var NUMY = SUM.y + 5 * SUM.size * 1.22 + SUM.size * 0.45 + SUM.size * 1.25;
  var PILE = { x: 850, y: NUMY }, VPILE = { x: 850, y: 410 }, NUMX = 1560, NUMW = 290, VNUM = 118;
  var BW = { x0: 870, y0: 960, l: 900, r: 1700, top: 730, ymax: 14, m0: 0.1, m1: 1.6 };
  var MINI = { top: 626, w: 120 };
  /* where line B's total prints (step 7): just after its pile, 44 px gap (same arithmetic as Fable.press.pile) */
  var VNUMX = VPILE.x + fit.res(fit.best).reduce(function (a, r) { var w = Math.abs(r) * U; return a + w + (w > 0.5 ? 10 : 0); }, 0) - 10 + 44;
  function bx(m) { return BW.l + (m - BW.m0) / (BW.m1 - BW.m0) * (BW.r - BW.l); }
  function by(t) { return BW.y0 - t / BW.ymax * (BW.y0 - BW.top); }
  var BAD = fit.bad, BEST = fit.best;
  var MIR = [BAD, (BAD + BEST) / 2, BEST, BEST + (BEST - BAD) / 2, 2 * BEST - BAD];
  var wk = fit.pts[WK];
  function lineY(m, x) { var l = fit.line(m); return l.m * x + l.b; }

  /* each miss as a square: side = |miss|, between the dot and the line, on the side where the line leaves it
     (so the line only touches a corner); flipped inward when it would leave the plot */
  function squares(m) {
    var ln = fit.line(m), res = fit.res(m);
    return fit.pts.map(function (p, i) {
      var r = res[i], s = Math.abs(r) * U, left = (r > 0) === (m >= 0), x0 = left ? sx(p[0]) - s : sx(p[0]);
      if (x0 < sx(0.05)) x0 = sx(p[0]);
      if (x0 + s > sx(7)) x0 = sx(p[0]) - s;
      var ly = sy(ln.m * p[0] + ln.b);
      return { x: x0, y: Math.min(sy(p[1]), ly), s: s, r: r, px: sx(p[0]), py: sy(p[1]), ly: ly };
    });
  }
  /* the line, cut where it leaves the plot */
  function seg(m) {
    var ln = fit.line(m), a = 0.25, b = 6.75, lo = -0.15, hi = 7.95;
    if (ln.m > 0) { a = Math.max(a, (lo - ln.b) / ln.m); b = Math.min(b, (hi - ln.b) / ln.m); }
    return [[sx(a), sy(ln.m * a + ln.b)], [sx(b), sy(ln.m * b + ln.b)]];
  }
  /* where line A's squares sit in the pile (same arithmetic as Fable.press.pile) */
  function pileBoxes(m, x, y) {
    var at = x;
    return fit.res(m).map(function (r) {
      var w = Math.abs(r) * U, b = G.box(at, y - w, w, w);
      at += w + (w > 0.5 ? 10 : 0);
      return b;
    });
  }

  /* the magnifier (steps 2-3): the worked dot and its miss at 165 px per unit */
  var LZ = 165, LC = [1040, 466], LR = 170, LMID = [wk[0] - Math.abs(fit.res(BAD)[WK]) / 2, (wk[1] + lineY(BAD, wk[0])) / 2];
  function lx(x) { return LC[0] + (x - LMID[0]) * LZ; }
  function ly(y) { return LC[1] - (y - LMID[1]) * LZ; }

  Fable.lesson({
    id: 'least-squares', name: 'Least squares',
    steps: [
      { id: 'dots', title: 'Which line fits better?', how: 'Six measured dots and two candidate lines, A and B. No verdict yet.', draw: draw },
      { id: 'miss', title: 'How far off is one dot?', how: 'A miss is the straight up-or-down gap from a dot to the line.', draw: draw },
      { id: 'square', title: 'Turn each miss into a square', how: 'Side = miss, so area = miss × miss. An area is never negative.', draw: draw },
      { id: 'pile', title: 'Add up the squares', how: 'Line A’s six squares, side by side. Their total area is its score.', draw: draw },
      { id: 'tilt', title: 'Tilt the line', how: 'Drag the slope (how steep line A is) until its pile is smallest.', draw: draw,
        live: { name: 'm', min: 0.1, max: 1.6, step: 0.01, value: BAD, label: 'slope' } },
      { id: 'bowl', title: 'Every tilt at once', how: 'Each small plot sits over its own total. Together the totals make a bowl.', draw: draw },
      { id: 'best', title: 'The bottom of the bowl wins', how: 'Lowest total: slope ' + f(BEST, 2) + ', which is line B. Its pile is the smallest.', draw: draw },
      { id: 'rule', title: 'The rule, in one line', how: 'The best line is the one whose squares add up to the least.', draw: draw }
    ]
  });

  function draw(S, ctx) {
    var K = P(), st = ctx.step;
    var mLive = st === 5 ? ctx.v : BAD;
    function on(list, d) { return { dim: list.indexOf(st) >= 0 ? 1 : (d || 0.4) }; }
    function only(list) { return list.indexOf(st) < 0; }   /* pencil: true = not this step, draw nothing */

    /* 1 · axes */
    ctx.part(1, function () {
      K.plateLine(S, [[X0 - 6, Y0], [sx(7) + 22, Y0]], { w: 4, seed: 'ax' });
      K.plateLine(S, [[X0, Y0 + 6], [X0, sy(8) - 8]], { w: 4, seed: 'ay' });
      for (var x = 1; x <= 6; x++) {
        K.plateLine(S, [[sx(x), Y0], [sx(x), Y0 + 12]], { w: 3, seed: 'tx' + x });
        S.text(String(x), sx(x), Y0 + 22, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: 'soft' });
      }
      [2, 4, 6].forEach(function (y) {
        K.plateLine(S, [[X0 - 12, sy(y)], [X0, sy(y)]], { w: 3, seed: 'ty' + y });
        S.text(String(y), X0 - 22, sy(y), { role: 'mono', size: 28, anchor: 'end', baseline: 'middle', color: 'soft' });
      });
      S.text('0', X0 - 22, Y0 + 22, { role: 'mono', size: 28, anchor: 'end', baseline: 'top', color: 'soft' });
      K.label(S, 'x', sx(7) + 36, Y0 + 22, { baseline: 'top', size: 30 });
      K.label(S, 'y', X0, sy(8) - 26, { anchor: 'middle', size: 30 });
    }, { keep: true });

    /* 1 · pencil, step 1 only: two empty score slots where the totals will print, and the question */
    ctx.part(1, function () {
      if (only([1])) return;
      S.text('?', VNUMX + 24, VPILE.y, { role: 'hand', size: 160, color: 'a2', tex: 'lead' });
      K.note(S, 'score of line B', VNUMX - 16, VPILE.y - 20, { size: 34, anchor: 'end', color: 'a2' });
      S.text('?', NUMX + 24, PILE.y, { role: 'hand', size: 160, color: 'a1t', tex: 'lead' });
      K.note(S, 'score of line A', NUMX - 16, PILE.y - 20, { size: 34, anchor: 'end', color: 'a1t' });
      K.note(S, ['how would you measure', 'how well a line fits?'], 1130, 790, { size: 58, anchor: 'middle', lh: 1.25 });
    });

    /* 3 · line A's squares in the plot (they follow the knob on step 5) */
    ctx.part(3, function () {
      squares(mLive).forEach(function (q, i) { K.block(S, q.x, q.y, q.s, q.s, { color: 'a1', seed: 'sqA' + i }); });
    }, on([5, 8]));
    /* 7 · line B's squares (tiny) */
    ctx.part(7, function () {
      squares(BEST).forEach(function (q, i) { K.block(S, q.x, q.y, q.s, q.s, { color: 'a2', seed: 'sqB' + i }); });
    });
    /* 2 · the six misses as thin pink gaps */
    ctx.part(2, function () {
      squares(mLive).forEach(function (q, i) { K.plateLine(S, [[q.px, q.py], [q.px, q.ly]], { color: 'a1', w: 5, seed: 'gap' + i }); });
    }, on([5, 8]));
    /* 1 · line B (violet) and line A (pink: the line we measure, square and tilt) */
    ctx.part(1, function () { K.plateLine(S, seg(BEST), { color: 'a2', w: 9, seed: 'lnB' }); }, on([1, 7]));
    ctx.part(1, function () { K.plateLine(S, seg(mLive), { color: 'a1', w: 9, seed: 'lnA' }); }, on([1, 2, 3, 4, 5, 8]));
    /* 1 · the dots, always on top */
    ctx.part(1, function () { fit.pts.forEach(function (p, i) { K.dot(S, sx(p[0]), sy(p[1]), 11, { color: 'a2', under: 'a1', seed: 'pt' + i }); }); }, { keep: true });
    /* 1 · line names, at the right end of each line, outside the plot */
    ctx.part(1, function () { K.label(S, 'line B', sx(7) + 12, seg(BEST)[1][1], { baseline: 'middle', color: 'a2' }); }, on([1, 7], 0.6));
    ctx.part(1, function () {
      var yB = seg(BEST)[1][1], yA = seg(mLive)[1][1];
      if (Math.abs(yA - yB) < 36) yA = yB - 36;
      K.label(S, 'line A', sx(7) + 12, yA, { baseline: 'middle', color: 'a1t' });
    }, on([1, 2, 3, 4, 5, 8], 0.6));

    /* 2 · pencil, step 2 only: the worked dot ringed, the dot's and the line's heights carried to the axis */
    ctx.part(2, function () {
      if (only([2])) return;
      var x = sx(wk[0]), yd = sy(wk[1]), yl = sy(lineY(BAD, wk[0]));
      K.construct(S, X0, yd, x - 14, yd, { ext: 0, seed: 'hD', dash: [7, 7] });
      K.construct(S, X0, yl, x - 14, yl, { ext: 0, seed: 'hL', dash: [7, 7] });
      S.circle(x, yl, 9, { pen: 'pencil', w: 2.6, lint: false, seed: 'lp' });
      S.ellipse(x + 4, (yd + yl) / 2, 40, 62, { pen: 'pencil', w: 2.6, lint: false, seed: 'ring' });
    });

    /* 3 · pencil, step 3 only: inside the lens the miss becomes a square (painted under the lens ink) */
    ctx.part(3, function () {
      if (only([3])) return;
      var r = fit.res(BAD)[WK], x1 = lx(wk[0]), x0 = lx(wk[0] - r), y0 = ly(wk[1]), y1 = ly(lineY(BAD, wk[0]));
      K.block(S, x0, y0, x1 - x0, y1 - y0, { color: 'a1', seed: 'lensSq' });
      K.dim(S, [x0, y0], [x1, y0], f(r, 3), { off: -22, side: -1, seed: 'lensTop' });
      K.note(S, ['area = ' + f(r, 3) + ' × ' + f(r, 3), '= ' + f(r * r, 3)], LC[0] + LR + 22, (y0 + y1) / 2, { size: 32 });
    });
    /* 2 · pencil, steps 2-3: the magnifier (the worked dot, line A and the gap, big) and its arrow */
    ctx.part(2, function () {
      if (only([2, 3])) return;
      var ln = fit.line(BAD), xd = lx(wk[0]), yd = ly(wk[1]), yl = ly(lineY(BAD, wk[0]));
      var dx = 1, dy = -ln.m, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      var ox = xd - LC[0], oy = yl - LC[1], bq = ox * ux + oy * uy, cq = ox * ox + oy * oy - (LR - 8) * (LR - 8), dsc = Math.sqrt(bq * bq - cq);
      var t0 = -bq - dsc, t1 = -bq + dsc;
      K.plateLine(S, [[xd + ux * t0, yl + uy * t0], [xd + ux * t1, yl + uy * t1]], { color: 'a1', w: 13, seed: 'lensLn' });
      K.plateLine(S, [[xd, yd], [xd, yl]], { color: 'a1', w: 7, seed: 'lensGap' });
      K.dot(S, xd, yd, 19, { color: 'a2', under: 'a1', seed: 'lensDot' });
      S.circle(xd, yl, 11, { pen: 'pencil', w: 3, lint: false, seed: 'lensLp' });
      K.dim(S, [xd + 34, yd], [xd + 34, yl], null, { seed: 'lensDim' });
      S.circle(LC[0], LC[1], LR, { pen: 'pencil', w: 3.4, lint: false, seed: 'lens' });
      K.arrow(S, [sx(wk[0]) + 50, sy(wk[1]) + 22], [LC[0] - LR - 8, LC[1] + 44], { bend: -0.06, seed: 'lensAr' });
    }, { dim: 0.6 });
    /* 2 · pencil, step 2 only: the heights read off in the lens */
    ctx.part(2, function () {
      if (only([2])) return;
      var yd = ly(wk[1]), yl = ly(lineY(BAD, wk[0]));
      var tx = LC[0] + LR + 22, g = { role: 'hand', size: 32, tex: 'lead' };
      S.text([{ t: 'dot height  ', color: 'pencilSoft' }, { t: f(wk[1], 3), color: 'pencil' }], tx, yd + 10, g);
      S.text([{ t: 'miss  ', color: 'pencil' }, { t: f(fit.res(BAD)[WK], 3), color: 'a1t' }], tx, (yd + yl) / 2 + 10, g);
      S.text([{ t: 'line height  ', color: 'pencilSoft' }, { t: f(lineY(BAD, wk[0]), 3), color: 'pencil' }], tx, yl + 10, g);
    });

    /* 2 · pencil, step 2 only: the subtraction for that dot (lower right of the plot) */
    ctx.part(2, function () {
      if (only([2])) return;
      var xr = 742, xl = 436, y0 = 722, lh = 40;
      var mv = fit.res(BAD)[WK];
      K.note(S, 'dot height', xl, y0, { size: 32, color: 'pencilSoft' });
      S.text(f(wk[1], 3), xr, y0, { role: 'hand', size: 32, anchor: 'end', color: 'pencil', tex: 'lead' });
      K.note(S, 'line height', xl, y0 + lh, { size: 32, color: 'pencilSoft' });
      S.text('− ' + f(lineY(BAD, wk[0]), 3), xr, y0 + lh, { role: 'hand', size: 32, anchor: 'end', color: 'pencil', tex: 'lead' });
      S.line(xl, y0 + lh + 16, xr + 8, y0 + lh + 14, { pen: 'pencil', w: 2.6, lint: false, seed: 'r2' });
      S.text('miss', xl, y0 + 2 * lh + 16, { role: 'hand', size: 32, color: 'pencil', tex: 'lead' });
      var t = S.text(f(mv, 3), xr, y0 + 2 * lh + 16, { role: 'hand', size: 32, anchor: 'end', color: 'a1t', tex: 'lead' });
      K.swoosh(S, t, { color: 'cr1', seed: 'sw2' });
      K.gloss(S, 'miss', 'gap, dot to line', xl, y0 + 3 * lh + 22, { size: 30 });
    });

    /* 3 · pencil, step 3 only: a miss above and a miss below both give a positive area (upper left of the plot) */
    ctx.part(3, function () {
      if (only([3])) return;
      var x = 204, y = 412, lh = 37, ra = fit.res(BAD)[WK], rb = fit.res(BAD)[BL], g = { role: 'hand', size: 30, tex: 'lead' };
      S.text([{ t: 'above ', color: 'pencilSoft' }, { t: '+' + f(ra, 3), color: 'pencil' }], x, y, g);
      var a = S.text([{ t: '× itself = ', color: 'pencilSoft' }, { t: f(ra * ra, 3), color: 'a1t' }], x, y + lh, g);
      S.text([{ t: 'below ', color: 'pencilSoft' }, { t: f(rb, 3), color: 'pencil' }], x, y + 2 * lh + 10, g);
      var b = S.text([{ t: '× itself = ', color: 'pencilSoft' }, { t: f(rb * rb, 3), color: 'a1t' }], x, y + 3 * lh + 10, g);
      var qa = squares(BAD)[WK], qb = squares(BAD)[BL];
      K.arrow(S, [a.r + 16, a.b - 4], [qa.x + 18, qa.y + 12], { bend: 0.2, seed: 'ar3a' });
      K.arrow(S, [b.x + 40, b.b + 8], [qb.x + qb.s * 0.35, qb.y - 6], { bend: 0.2, seed: 'ar3b' });
    });

    /* 3 · pencil, step 3 only: twice the miss costs four times the area (unit squares to count) */
    ctx.part(3, function () {
      if (only([3])) return;
      var u = 38, x = 1250, xs = 1370, y1 = 640, y2 = 746;
      K.note(S, 'miss 1', x, y1 - 8, { size: 30, color: 'pencilSoft' });
      var k1 = keySquare(S, K, xs, y1, 1, u);
      K.note(S, '= 1 square', k1.r + 16, y1 - 8, { size: 30 });
      K.note(S, 'miss 2', x, y2 - 8, { size: 30, color: 'pencilSoft' });
      var k2 = keySquare(S, K, xs, y2, 2, u);
      K.note(S, '= 4 squares', k2.r + 16, y2 - 8, { size: 30 });
    });

    /* 4 · print: line A's pile and its total (they follow the knob on step 5) */
    ctx.part(4, function () {
      var res = fit.res(mLive), sse = fit.sse(mLive);
      K.pile(S, PILE.x, PILE.y, res.map(Math.abs), { scale: U, color: 'a1', gap: 10, seed: 'pileA' });
      var sz = Math.min(170, NUMW / S.measure('11.43', { role: 'num', size: 100 }).w * 100);
      K.num(S, f(sse, 2), NUMX, PILE.y, { size: sz, color: 'a1' });
    }, on([5, 8], 0.55));
    /* 4 · pencil, steps 4-5: the written sum (it follows the knob on step 5) */
    ctx.part(4, function () {
      if (only([4, 5])) return;
      var res = fit.res(mLive);
      K.sum(S, res.map(function (r) { return r * r; }), fit.sse(mLive), SUM.r, SUM.y, { size: SUM.size, colors: 'a1t', approx: 'sign' });
    }, { keep: true });
    /* 4 · pencil, step 4 only: name the pile */
    ctx.part(4, function () {
      if (only([4])) return;
      K.note(S, 'line A’s six squares, side by side', PILE.x, PILE.y + 44, { size: 32, color: 'pencilSoft' });
    });

    /* 5 · print: the total-against-slope axes, with one dot for the current tilt */
    ctx.part(5, function () {
      K.plateLine(S, [[BW.x0 - 6, BW.y0], [BW.r + 24, BW.y0]], { w: 4, seed: 'bax' });
      K.plateLine(S, [[BW.x0, BW.y0 + 6], [BW.x0, BW.top - 10]], { w: 4, seed: 'bay' });
      K.label(S, 'total', BW.x0 - 14, BW.top + 4, { anchor: 'end', baseline: 'middle' });
      K.label(S, 'slope', BW.r + 54, BW.y0, { baseline: 'middle' });
    }, { keep: true });
    ctx.part(5, function () {
      var px = bx(mLive), py = by(fit.sse(mLive));
      K.construct(S, px, BW.y0, px, py + 14, { ext: 0, seed: 'ld', dash: [8, 7] });
      K.dot(S, px, py, 13, { color: 'a1', under: 'a3', seed: 'ldot' });
      if (st === 5) {
        S.text(f(mLive, 2), px, BW.y0 + 12, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: 'a1t' });
        var rt = px > 1560;
        S.text(f(fit.sse(mLive), 2), px + (rt ? -24 : 24), py, { role: 'mono', size: 28, anchor: rt ? 'end' : 'start', baseline: 'middle', color: 'a1t' });
      }
    }, on([5]));
    /* 5 · pencil, step 5 only: what to watch */
    ctx.part(5, function () {
      if (only([5])) return;
      var px = bx(mLive), py = by(fit.sse(mLive)), tx = BW.x0 + 40;
      K.note(S, 'the lower this dot, the smaller the pile', tx, 670, { size: 34 });
      K.arrow(S, [tx + 150, 690], [px + (px < tx + 150 ? 4 : -14), py - 20], { bend: px < tx + 150 ? 0.1 : -0.1, seed: 'ar5' });
    });

    /* 6 · print: the bowl, every tilt's total; five small plots over their own points */
    ctx.part(6, function () {
      var curve = G.fn(function (m) { return by(fit.sse(m)); }, BW.m0, BW.m1, 90).map(function (p) { return [bx(p[0]), p[1]]; });
      K.plateLine(S, curve, { color: 'a2', w: 6, seed: 'bowl' });
      MIR.forEach(function (m, j) { if (j !== 2) miniAt(S, K, m, j, 'a1'); });
    }, { dim: 0.5 });
    ctx.part(6, function () { miniAt(S, K, BEST, 2, 'a2'); }, on([6, 7], 0.5));

    /* 7 · print: the lowest point; line B's pile and total in the row above line A's, same scale */
    ctx.part(7, function () {
      var res = fit.res(BEST), sse = fit.sse(BEST), px = bx(BEST), py = by(sse);
      K.dot(S, px, py, 15, { color: 'a2', under: 'a3', seed: 'best' });
      K.pile(S, VPILE.x, VPILE.y, res.map(Math.abs), { scale: U, color: 'a2', gap: 10, seed: 'pileB' });
      var nb = K.num(S, f(sse, 2), VNUMX, VPILE.y, { size: VNUM, color: 'a2' });
      /* pencil, step 7 only (last in this part, so the print above keeps its seeds) */
      if (st === 7) {
        K.loop(S, G.box(px - 30, py - 15, 60, 26), { pad: 6 });
        K.swoosh(S, nb, { color: 'cr2', seed: 'sw7' });
        K.note(S, '← line B’s squares', nb.r + 28, VPILE.y - 16, { size: 32, color: 'pencilSoft' });
      }
    }, { dim: 0.55 });

    /* 8 · the formula over the plot, each symbol tied to its ink; the check beside line B's total */
    ctx.part(8, function () {
      var y = 344, sz = 84, at = 278, bxs = {};
      [['sum', '\\sum'], ['l', '('], ['y', 'y'], ['m', '-'], ['yh', '\\hat{y}'], ['r', ')'], ['sq', '^{2}']].forEach(function (pc) {
        var b = S.math(pc[1], at, y, { size: sz, color: 'a2', baseline: 'middle' });
        bxs[pc[0]] = b; at = b.r + (pc[0] === 'sum' ? 14 : 6);
      });
      var pb = pileBoxes(BAD, PILE.x, PILE.y), q1 = squares(BAD)[0], d6 = fit.pts[5];
      var dotP = [sx(d6[0]), sy(d6[1])], lnP = [sx(d6[0] + 0.45), sy(lineY(BAD, d6[0] + 0.45))];
      K.arrow(S, [bxs.sum.cx, bxs.sum.b + 4], [q1.x + q1.s * 0.45, q1.y + 10], { bend: 0.1, seed: 'f8s' });
      K.arrow(S, [bxs.y.cx, bxs.y.b + 4], [dotP[0] - 12, dotP[1] - 14], { bend: 0.12, seed: 'f8y' });
      K.arrow(S, [bxs.yh.cx + 6, bxs.yh.b + 4], [lnP[0] + 2, lnP[1] - 12], { bend: -0.22, seed: 'f8h' });
      K.arrow(S, [bxs.sq.r + 6, bxs.sq.cy], [pb[0].x + 8, pb[0].y - 8], { bend: -0.12, seed: 'f8q' });
      K.note(S, ['check: can any tilt', 'beat line B’s ' + f(fit.sse(BEST), 2) + '?'], 1330, VPILE.y - 54, { size: 34 });
    });
  }

  function miniAt(S, K, m, j, c) {
    var px = bx(m), py = by(fit.sse(m)), ct = c === 'a1' ? 'a1t' : 'a2';
    var b = mini(S, K, px, MINI.top, m, c, 'mn' + j);
    S.text(f(fit.sse(m), 2), px, b.b + 10, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: ct });
    if (py - 13 > b.b + 50) K.construct(S, px, b.b + 44, px, py - 13, { ext: 0, seed: 'md' + j, dash: [7, 7] });
    K.dot(S, px, py, 10, { color: c, under: 'a3', seed: 'mp' + j });
    S.text(f(m, 2), px, BW.y0 + 12, { role: 'mono', size: 28, anchor: 'middle', baseline: 'top', color: ct });
  }

  /* a square of side n units, cut into n × n unit squares a learner can count */
  function keySquare(S, K, x, y, n, u) {
    var b = K.block(S, x, y - n * u, n * u, n * u, { color: 'a3', seed: 'ks' + n });
    S.rect(x, y - n * u, n * u, n * u, { sharp: true, pen: 'pencil', w: 2.2, cross: 6, stroke: true, lint: false, seed: 'kso' + n });
    for (var i = 1; i < n; i++) {
      S.line(x + i * u, y - n * u, x + i * u, y, { pen: 'pencil', w: 1.8, lint: false, seed: 'kg' + n + i });
      S.line(x, y - i * u, x + n * u, y - i * u, { pen: 'pencil', w: 1.8, lint: false, seed: 'kh' + n + i });
    }
    return b;
  }

  /* a small copy of the main plot at slope m: dots, line, squares (no axes, no text) */
  function mini(S, K, cx, top, m, c, sd) {
    var w = MINI.w, k = w / 6.2, x0 = cx - w / 2, h = 6.4 * k;
    function mx(x) { return x0 + (x - 0.4) * k; }
    function my(y) { return top + h - (y - 0.2) * k; }
    var ln = fit.line(m), res = fit.res(m);
    S.line(x0, top + h, x0 + w, top + h, { pen: 'construct', lint: false, seed: sd + 'b' });
    fit.pts.forEach(function (p, i) {
      var r = res[i], s = Math.abs(r) * k, left = (r > 0) === (m >= 0), qx = left ? mx(p[0]) - s : mx(p[0]);
      if (qx < x0) qx = mx(p[0]);
      if (qx + s > x0 + w) qx = mx(p[0]) - s;
      K.block(S, qx, Math.min(my(p[1]), my(ln.m * p[0] + ln.b)), s, s, { color: c, seed: sd + 'q' + i });
    });
    var a = Math.max(0.6, (0.25 - ln.b) / ln.m), b = Math.min(6.4, (6.9 - ln.b) / ln.m);
    K.plateLine(S, [[mx(a), my(ln.m * a + ln.b)], [mx(b), my(ln.m * b + ln.b)]], { color: c, w: 4, seed: sd + 'l' });
    fit.pts.forEach(function (p, i) { K.dot(S, mx(p[0]), my(p[1]), 4.5, { color: 'a2', under: false, seed: sd + 'd' + i }); });
    return G.box(x0, top, w, h);
  }
})();
