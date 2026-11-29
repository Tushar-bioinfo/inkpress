/* softmax — "How does a model pick the next word?" A Fable Press lesson in 8 steps.

   ONE stage for every step. Print never moves (new print full strength, old print dims to 0.5). Pencil belongs
   to its own step and is gone on the next (ROUND2 §2 law 5), so late steps stay as open as early ones.

     left column     the prompt "the cat / sat on / the ___ ?" (print), and under it the word labels
     centre          THE RAMP (the hero): score along the bottom (x), grown height up (y), 66 px per unit of height
     under the ramp  the score ruler: one row per word, a bar as long as its score, same x scale as the ramp, so a
                     score goes straight UP from its bar tip to the curve
     centre right    the grown heights: each point goes ACROSS to its own bar; under them the table (e^z, share)
     right           the stack (same scale as the ramp, stood on the bottom line), the one whole bar (fixed
                     height), the big shares beside it
     pencil space    the right half above the bars on steps 1-5 and 8; the empty top-left corner of the ramp
                     (left of the curve) on steps 4 and 7. Pencil is never left inside the ramp on a later step.

   Word looks, the same on every step and in both themes (colour + pattern):
     mat  = pink solid block (a1 fill, a1t text)
     sofa = violet / night cyan solid block (a2 fill, a2 text)
     moon = lilac / night violet DOTTED block (a3 tint + a3 halftone, plum text: dark plum by day, orchid by night)
   Graphite pencil = the tutor.

   Live step 7: knob = mat's score, −1.0 .. 4.0. The height axis is FIXED at 0..7.55 on every step (e^4 = 54.6
   would flatten everything else). A grown height above the top is drawn up to the top edge and cut with a
   pencil break mark; its bar label still gives the true value. The stack is cut the same way at y = 300. The
   shares and the whole bar always stay exact. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, SM = F.data.softmax, LIVE = 7;

  /* ------------------------------------------------------------------ fixed layout */
  var AX = 318, UX = 127, ZMIN = -1, ZMAX = 4;              /* score axis: x = AX + UX * (z - ZMIN); height axis at z = -1 */
  var B = 806, K = 66, EMAX = 7.55, YTOP = B - K * EMAX;     /* ramp: y = B - K * e (66 px per unit of grown height) */
  var ROW = [866, 906, 946], BH = 24, WX = 300;              /* score rows (mat, sofa, moon); word labels end at WX */
  var GX = [1130, 1070, 1010], GW = 46;                      /* grown bars: mat, sofa, moon (right to left) */
  var COL = { e: 1176, s: 1270 };                            /* table columns: e^z and share (both right edges) */
  var TX = 1290, TW = 80, TB = 955, TLIM = 300;              /* the stack: bottom TB, may not pass y = TLIM */
  var WBX = 1400, WBW = 80, WBH = 320, WBB = 955, WBT = WBB - WBH;   /* one whole bar: fixed height */
  var NX = WBX + WBW + 26, LX = NX + 150;                    /* the big shares (print), then their fractions (pencil) */
  var CX = 1290;                                             /* left edge of the right-hand pencil space */

  var LOOK = [
    { word: 'mat', fill: 'a1', text: 'a1t' },
    { word: 'sofa', fill: 'a2', text: 'a2' },
    { word: 'moon', fill: 'a3', text: 'plum', dots: true }
  ];
  function sx(z) { return AX + UX * (z - ZMIN); }
  function sy(e) { return B - K * e; }
  function r3(v) { return Math.round(v * 1000) / 1000; }

  /* every number on the page comes from here; mat's score is the knob on the live step */
  function model(ctx) {
    var z0 = ctx.step === LIVE && ctx.v != null ? ctx.v : SM.rows[0].z;
    var rows = SM.rows.map(function (r, i) {
      var z = i === 0 ? z0 : r.z, e = Math.exp(z);
      return { i: i, word: r.word, z: z, e: e, e3: r3(e), look: LOOK[i] };
    });
    var sum = rows.reduce(function (a, r) { return a + r.e; }, 0);
    var sumW = rows.reduce(function (a, r) { return a + Math.round(r.e * 1000); }, 0) / 1000;
    rows.forEach(function (r) { r.p = r.e / sum; });
    return { rows: rows, sum: sum, sumW: sumW, live: ctx.step === LIVE };
  }
  /* the data file and the page must agree */
  (function () {
    var w = SM.rows.reduce(function (a, r) { return a + Math.round(r.e * 1000); }, 0) / 1000;
    if (F.kit.fmt(w, 2) !== F.kit.fmt(SM.sum, 2)) throw new Error('softmax: written sum drifts from data');
  })();

  /* labels that must not touch: push apart (in order), keep inside [lo, hi] */
  function spread(ys, gap, lo, hi) {
    var out = ys.slice(), i;
    for (i = 0; i < out.length; i++) out[i] = Math.max(out[i], lo + i * gap);
    for (i = 1; i < out.length; i++) if (out[i] - out[i - 1] < gap) out[i] = out[i - 1] + gap;
    if (out[out.length - 1] > hi) { out[out.length - 1] = hi; for (i = out.length - 2; i >= 0; i--) if (out[i + 1] - out[i] < gap) out[i] = out[i + 1] - gap; }
    return out;
  }

  Fable.lesson({
    id: 'softmax', name: 'Softmax · how a model picks the next word',
    steps: [
      { id: 'blank', title: 'How sure should the model be?', how: 'Three words could fill the blank. Each one gets a score.', draw: draw },
      { id: 'shares', title: 'Can the scores be the shares?', how: 'Shares are parts of one whole, so they must add up to exactly 1.', draw: draw },
      { id: 'grow', title: 'Grow each score on a curve', how: 'Go up from each score to the curve, then across: that height is the grown score.', draw: draw },
      { id: 'mult', title: 'Equal steps multiply', how: 'One more point of score always multiplies the height by 2.718.', draw: draw },
      { id: 'add', title: 'Stack the grown heights', how: 'Put the three heights on top of each other and add them by hand.', draw: draw },
      { id: 'divide', title: 'Divide each by the stack', how: 'Each share = its height ÷ the whole stack. The shares fill one whole bar.', draw: draw },
      { id: 'live', title: 'A small lead, a big share', how: 'Drag mat\'s score. A lead of 1 wins two thirds; try a lead of 3.', draw: draw,
        live: { name: 'z', min: -1, max: 4, step: 0.05, value: 2.0, label: 'score of mat' } },
      { id: 'rule', title: 'Grow, add, divide: softmax', how: 'Check: whose slice of the whole bar is 2.718 ÷ 11.212?', draw: draw }
    ]
  });

  function draw(S, ctx) {
    var P = F.press, f = P.f, M = model(ctx), R = M.rows, live = M.live;
    var PRINT = { dim: 0.5 };                 /* print that does not follow the knob */
    var FOLLOW = { keep: live, dim: 0.5 };    /* print that follows the knob: full strength on the live step */

    /* print: one word's block. moon is dotted (pattern as well as colour) */
    function blk(x, y, w, h, look, seed) {
      if (w < 0.5 || h < 0.5) return G.box(x, y, w, h);
      if (look.dots) {
        P.block(S, x, y, w, h, { color: look.fill, alpha: 0.5, seed: seed });
        return P.tone(S, x, y, w, h, { color: look.fill, pitch: 10, r: 3.6, seed: seed + 'd' });
      }
      return P.block(S, x, y, w, h, { color: look.fill, off: true, under: look.fill, seed: seed });
    }
    function brk(x, y, w, seed) {            /* pencil break mark: two parallel zig-zags across a cut bar or line */
      [0, 9].forEach(function (d, j) {
        S.stroke([[x - 6, y + d + 5], [x + w * 0.3, y + d - 4], [x + w * 0.62, y + d + 5], [x + w + 6, y + d - 4]], { pen: 'pencil', w: 2.6, lint: false, seed: seed + j });
      });
    }
    /* pencil that lives on its own step only (law 5); `also` lists later steps that point at it */
    function pencil(k, name, fn, also) {
      ctx.part(k, function () { if (ctx.step === k || (also && also.indexOf(ctx.step) >= 0)) fn(); }, { seed: name, dim: 0.5 });
    }

    /* =============================================================== 1 · the prompt and the scores (print) */
    ctx.part(1, function () {
      var o = { size: 46 };
      P.say(S, 'the cat', 104, 356, o);
      P.say(S, 'sat on', 104, 412, o);
      var a = P.say(S, 'the', 104, 468, o);
      P.plateLine(S, [[a.r + 12, 474], [a.r + 92, 474]], { color: 'a1', w: 7, seed: 'blank' });
      P.say(S, '?', a.r + 104, 468, o);
    }, PRINT);

    /* the score ruler (the ramp's bottom axis from step 3 on) and one bar per word */
    ctx.part(1, function () {
      P.plateLine(S, [[AX - 8, B], [sx(ZMAX) + 24, B]], { color: 'ink', w: 4, seed: 'xax' });
      for (var z = ZMIN; z <= ZMAX; z++) {
        P.plateLine(S, [[sx(z), B], [sx(z), B + 10]], { color: 'ink', w: 3, seed: 'xt' + z });
        S.text(F.kit.fmt(z, 0), sx(z), B + 14, { role: 'mono', size: 28, color: 'soft', anchor: 'middle', baseline: 'top' });
      }
      P.label(S, 'score', AX - 30, B + 27, { size: 28, anchor: 'end', baseline: 'middle', color: 'soft' });
      P.plateLine(S, [[sx(0), ROW[0] - 20], [sx(0), ROW[2] + 20]], { color: 'ink', w: 3, seed: 'zero' });
      R.forEach(function (r) {
        var y = ROW[r.i], x0 = sx(Math.min(0, r.z)), w = Math.abs(r.z) * UX;
        S.text(r.word, WX, y, { role: 'body', size: 34, color: r.look.text, anchor: 'end', baseline: 'middle' });
        blk(x0, y - BH / 2, w, BH, r.look, 'sb' + r.i);
        S.text(f(r.z, 1), sx(Math.max(0, r.z)) + 16, y, { role: 'mono', size: 28, color: r.look.text, baseline: 'middle' });
      });
    }, FOLLOW);

    /* pencil, step 1: what a score is */
    pencil(1, 'p1gloss', function () {
      P.gloss(S, 'score', 'how much the model likes the word', 470, 752, { size: 32 });
    });
    /* pencil, steps 1-2: the empty whole bet (the whole bar fills this outline on step 6) */
    pencil(1, 'p1whole', function () {
      S.rect(WBX, WBT, WBW, WBH, { sharp: true, pen: 'construct', w: 2.4, cross: 8, stroke: true, lint: false, seed: 'wout' });
      P.note(S, ['the whole', 'bet = 1'], WBX + WBW + 24, WBT + 40, { size: 34 });
      P.note(S, '?', WBX + WBW / 2, WBT + WBH * 0.45, { size: 110, anchor: 'middle', baseline: 'middle' });
    }, [2]);
    /* pencil, step 1: the question */
    pencil(1, 'p1q', function () {
      var q = P.note(S, ['Split one whole bet', 'between the 3 words.', 'How much goes to mat?'], 640, 470, { size: 46, lh: 1.15 });
      P.arrow(S, [q.r + 16, q.y + 60], [WBX - 16, WBT + 90], { bend: -0.25, seed: 'qa' });
    });

    /* =============================================================== 2 · why not use the scores? (pencil, step 2) */
    pencil(2, 'p2', function () {
      /* the three scores laid end to end on the ruler's own scale */
      var at = sx(0), y = 440, h = 44;
      SM.rows.forEach(function (r, i) { blk(at, y, r.z * UX, h, LOOK[i], 'tg' + i); at += r.z * UX; });
      var tot = SM.rows.reduce(function (a, r) { return a + r.z; }, 0);
      S.text([{ t: SM.rows.map(function (r) { return f(r.z, 1); }).join(' + ') + ' = ' }, { t: f(tot, 1), color: 'a1t' }, { t: ', not 1', color: 'pencil' }],
        sx(0), y - 24, { role: 'hand', size: 46, color: 'pencil', tex: 'lead' });
      P.construct(S, sx(0), y + h, sx(0), B - 6, { ext: 0, seed: 'c0', dash: [6, 8] });
      P.construct(S, at, y + h, at, B - 6, { ext: 0, seed: 'c3', dash: [6, 8] });
      S.rect(sx(0), y + h + 18, UX, 30, { sharp: true, pen: 'pencil', w: 2.6, cross: 6, stroke: true, lint: false, seed: 'one' });
      S.text('one whole = 1', sx(1) + 18, y + h + 33, { role: 'hand', size: 34, color: 'pencil', baseline: 'middle', tex: 'lead' });
      /* a score can be below zero; a share cannot */
      var ny = 680;
      P.tone(S, sx(-0.5), ny - 18, 0.5 * UX, 36, { color: 'a3', seed: 'neg' });
      S.rect(sx(-0.5), ny - 18, 0.5 * UX, 36, { sharp: true, pen: 'pencil', w: 2, cross: 5, stroke: true, lint: false, seed: 'nego' });
      S.line(sx(0), ny - 34, sx(0), ny + 34, { pen: 'pencil', w: 2.6, lint: false, seed: 'negz' });
      S.text('−0.5', sx(-0.25), ny - 44, { role: 'hand', size: 32, color: 'pencil', anchor: 'middle', tex: 'lead' });
      P.note(S, ['a score can be below 0;', 'a share can\'t be less than nothing'], sx(0) + 30, ny - 8, { size: 36, lh: 1.2 });
      P.gloss(S, 'share', 'a part of one whole', CX, WBT - 40, { size: 34 });
    });

    /* =============================================================== 3 · grow each score on the e^z ramp (print) */
    ctx.part(3, function () {
      P.plateLine(S, [[AX, B + 8], [AX, YTOP - 14]], { color: 'ink', w: 4, seed: 'yax' });
      [2, 4, 6].forEach(function (v) { P.plateLine(S, [[AX - 10, sy(v)], [AX, sy(v)]], { color: 'ink', w: 3, seed: 'yt' + v }); });
      S.math('e^{z}', AX + 16, YTOP + 4, { size: 40, color: 'ink' });
      var zc = Math.log(EMAX), pts = G.fn(function (z) { return sy(Math.exp(z)); }, ZMIN, zc, 90).map(function (p) { return [sx(p[0]), p[1]]; });
      P.plateLine(S, pts, { color: 'ink', w: 7, seed: 'curve' });
    }, { keep: live, dim: 0.5 });

    ctx.part(3, function () {
      R.slice().reverse().forEach(function (r) {
        var px = sx(r.z), over = r.e > EMAX, py = over ? YTOP : sy(r.e), c = r.look.fill;
        P.plateLine(S, [[px, ROW[r.i] - BH / 2 - 4], [px, B + 46]], { color: c, w: 5, dash: [12, 9], seed: 'uq' + r.i });
        P.plateLine(S, [[px, B], [px, py + 15]], { color: c, w: 5, dash: [12, 9], seed: 'up' + r.i });
        P.plateLine(S, [[px + 15, py], [GX[r.i] - 6, py]], { color: c, w: 5, dash: [12, 9], seed: 'ac' + r.i });
      });
      /* the grown bars, each with its height written on top. mat's label reaches right (over empty paper),
         sofa's and moon's reach left over a bar that is always shorter */
      R.forEach(function (r) {
        var top = B - K * Math.min(r.e, EMAX), x = GX[r.i];
        blk(x, top, GW, B - top, r.look, 'gb' + r.i);
        S.text(f(r.e3, 3), r.i ? x + GW + (r.i === 2 ? 8 : 2) : x + 6, top - 16, { role: 'mono', size: 28, color: r.look.text, anchor: r.i ? 'end' : 'start' });
        if (r.e > EMAX) brk(x, top + 18, GW, 'gbk' + r.i);
      });
      R.forEach(function (r) {
        var over = r.e > EMAX, px = sx(r.z), py = over ? YTOP : sy(r.e);
        P.dot(S, px, py, 13, { color: r.look.fill, under: r.look.fill, seed: 'pt' + r.i });
        if (over) brk(px - 12, py + 30, 24, 'rbk' + r.i);
      });
      /* the table's e^z column, under the grown bars */
      S.math('e^{z}', COL.e, B + 26, { size: 32, color: 'ink', anchor: 'end' });
      R.forEach(function (r) { S.text(f(r.e3, 3), COL.e, ROW[r.i], { role: 'mono', size: 28, color: r.look.text, anchor: 'end', baseline: 'middle' }); });
    }, FOLLOW);

    /* pencil, step 3: the two new symbols */
    pencil(3, 'p3', function () {
      var a = S.text([{ t: 'grown score = ' }, { t: 'e' }, { t: 'z', role: 'vr', size: 40, dy: -22 }], CX + 20, 420, { role: 'hand', size: 52, color: 'pencil', tex: 'lead' });
      P.gloss(S, 'z', 'the score', CX + 20, a.b + 64, { size: 34 });
      P.gloss(S, 'e', '2.718, a fixed number', CX + 20, a.b + 122, { size: 34 });
    });

    /* =============================================================== 4 · equal steps multiply (pencil, step 4) */
    pencil(4, 'p4', function () {
      /* a staircase on the ramp, twice: each tread is +1 of score, each riser multiplies the height by 2.718 */
      var zs = [0, 1, 2], hs = [1, Math.E, Math.E * Math.E];
      P.dot(S, sx(0), sy(1), 10, { color: 'pencil', under: false, seed: 'p0' });
      S.text('1', sx(0) - 10, sy(1) - 28, { role: 'hand', size: 32, color: 'pencil', anchor: 'end', baseline: 'middle', tex: 'lead' });
      [0, 1].forEach(function (j) {
        var x0 = sx(zs[j]), x1 = sx(zs[j + 1]), y0 = sy(hs[j]), y1 = sy(hs[j + 1]);
        /* tread: +1 along (a pencil dimension) */
        S.line(x0 + 8, y0, x1, y0, { pen: 'pencil', w: 3.4, lint: false, seed: 'tr' + j });
        P.dim(S, [x0, y0], [x1, y0], '+1', { side: j ? -1 : 1, gap: 12, size: 34, seed: 'td' + j });   /* the 2nd label sits above, clear of the 1st riser's */
        /* riser: ×2.718 up (a pencil dimension), label right of it */
        S.line(x1, y0, x1, y1 + 14, { pen: 'pencil', w: 3.4, lint: false, seed: 'rs' + j });
        P.dim(S, [x1, y0], [x1, y1], '×2.718', { side: 1, gap: 14, size: 32, seed: 'rd' + j });
      });
      /* the off-the-top case, once */
      P.note(S, ['one more +1 (score 3):', '7.389 × 2.718 ≈ 20.1,', 'too tall for the page'], CX + 20, 420, { size: 38, lh: 1.25 });
    });

    /* =============================================================== 5 · stack the grown heights (print) */
    ctx.part(5, function () {
      var y = TB, cut = false;
      [2, 1, 0].forEach(function (i) {
        var r = R[i], h = K * r.e;
        if (y - h < TLIM) { h = y - TLIM; cut = true; }
        blk(TX, y - h, TW, Math.max(h, 0), r.look, 'tw' + i);
        y -= h;
      });
      if (cut) brk(TX, TLIM + 26, TW, 'twk');
    }, FOLLOW);

    /* pencil, step 5: the sum by hand */
    pencil(5, 'p5', function () {
      var sm = P.sum(S, [R[0].e3, R[1].e3, R[2].e3], M.sumW, 1640, 380, { colors: [R[0].look.text, R[1].look.text, R[2].look.text], approx: false, size: 44 });
      var n = P.note(S, ['= the whole stack'], TX + TW + 60, sm.b + 64, { size: 34 });
      P.arrow(S, [n.x - 8, n.y + 20], [TX + TW + 12, n.y + 20], { bend: 0, headSize: 13, seed: 'sa' });
      P.note(S, ['(the zig-zag: cut', 'to fit the page)'], TX + TW + 60, n.b + 46, { size: 30, color: 'pencilSoft' });
    });

    /* =============================================================== 6 · divide by the stack (print) */
    ctx.part(6, function () {
      var y = WBT, segs = [];
      R.forEach(function (r) {
        var h = WBH * r.p;
        blk(WBX, y, WBW, h, r.look, 'wb' + r.i);
        segs.push({ y: y, h: h, cy: y + h / 2 });
        y += h;
      });
      segs.forEach(function (s, i) { if (i) P.plateLine(S, [[WBX - 8, s.y], [WBX + WBW + 8, s.y]], { color: 'ink', w: 4, seed: 'cut' + i }); });
      P.label(S, '1 whole', NX, WBT + 6, { size: 28, baseline: 'middle' });
      var ly = spread(segs.map(function (s) { return s.cy; }), 86, WBT + 64, WBB - 36);
      R.forEach(function (r, i) {
        S.text(f(r.p, 2), NX, ly[i], { role: 'num', size: 60, color: r.look.text, baseline: 'middle' });
        if (Math.abs(ly[i] - segs[i].cy) > 10) S.line(WBX + WBW + 4, segs[i].cy, NX - 6, ly[i], { pen: 'printThin', color: r.look.fill, w: 2.4, lint: false, seed: 'll' + i });
      });
      /* the table's share column */
      P.label(S, 'share', COL.s, B + 27, { size: 28, anchor: 'end', baseline: 'middle' });
      R.forEach(function (r) { S.text(f(r.p, 2), COL.s, ROW[r.i], { role: 'mono', size: 28, color: r.look.text, anchor: 'end', baseline: 'middle' }); });
    }, FOLLOW);

    /* pencil, step 6: each share written as its height over the whole stack */
    pencil(6, 'p6', function () {
      var y = WBT, cys = R.map(function (r) { var c = y + WBH * r.p / 2; y += WBH * r.p; return c; });
      var ly = spread(cys, 86, WBT + 64, WBB - 36);
      R.forEach(function (r, i) {
        S.text('≈', LX - 36, ly[i], { role: 'hand', size: 36, color: 'pencilSoft', baseline: 'middle', tex: 'lead' });
        P.frac(S, f(r.e3, 3), f(M.sumW, 3), LX, ly[i], { size: 32, numColor: r.look.text });
      });
      var n = P.note(S, ['every height ÷ ' + f(M.sumW, 3) + ':', 'the stack shrinks', 'to one whole'], WBX + 10, 400, { size: 36, lh: 1.2 });
      P.arrow(S, [TX + TW + 12, 340], [n.x - 6, n.y + 14], { bend: -0.25, headSize: 12, seed: 'sq0' });
      P.arrow(S, [n.x + 40, n.b + 14], [WBX + WBW / 2, WBT - 12], { bend: 0.2, headSize: 13, seed: 'sq1' });
    });

    /* =============================================================== 7 · live: move mat's score (pencil, step 7) */
    pencil(7, 'p7', function () {
      var a = sx(R[1].z), b = sx(R[0].z), lead = R[0].z - R[1].z;
      if (Math.abs(b - a) > 10) P.dim(S, [Math.min(a, b), B - 16], [Math.max(a, b), B - 16], null, { seed: 'lead' });
      /* the readout sits in the open space above the whole bar, beside the shares it reports */
      P.note(S, 'drag mat\'s score', WBX + 10, 380, { size: 34, color: 'pencilSoft' });
      S.text([{ t: lead < 0 ? 'mat trails by ' : 'mat leads by ' }, { t: f(Math.abs(lead), 2) }], WBX + 10, 446, { role: 'hand', size: 44, color: 'pencil', tex: 'lead' });
      S.text([{ t: 'mat gets ' }, { t: f(R[0].p, 2), color: 'a1t' }], WBX + 10, 512, { role: 'hand', size: 44, color: 'pencil', tex: 'lead' });
    });

    /* =============================================================== 8 · the rule (pencil, step 8) */
    pencil(8, 'p8', function () {
      var cy = 372, sz = 50;
      var pb = S.math('p_i', 1420, cy, { size: sz, color: 'ink' });
      var eb = S.math('=', pb.r + 8, cy, { size: sz, color: 'ink' });
      var fb = S.math('\\dfrac{e^{z_i}}{\\sum_j e^{z_j}}', eb.r + 20, cy, { size: sz, color: 'ink' });
      /* leaders: each symbol to the ink it stands for (i = mat) */
      P.arrow(S, [pb.cx, pb.b + 8], [WBX + 24, WBT + 34], { bend: 0.1, headSize: 13, seed: 'lp' });
      P.arrow(S, [fb.x + 6, fb.y + 14], [GX[0] + GW / 2 + 8, sy(R[0].e) - 46], { bend: 0.35, headSize: 13, seed: 'le' });
      P.arrow(S, [fb.x + 4, fb.b - 16], [TX + TW + 8, TLIM + 160], { bend: -0.3, headSize: 13, seed: 'ls' });
      P.note(S, ['share = its grown', 'score ÷ all grown', 'scores added up'], pb.r + 44, fb.b + 50, { size: 32, lh: 1.15 });
    });
  }
})();
