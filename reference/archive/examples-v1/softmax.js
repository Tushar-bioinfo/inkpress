/* softmax — "Which word comes next?" A narrated film (FILM.md beats), theme riso, also renders in lab.

   Story (ROUND3.md section 4): card · prompt · three scores · one whole · trouble (3.1, and below zero) ·
   the number e · the ramp e^z (lift, read across; one step right = times e) · heights · tower ·
   fraction · the whole fills · a bigger lead · the formula · card.

   Colour code, every scene: mat = a1, sofa = a2, moon = a3; L.mark = look here; ink = structure.
   Every number comes from DATA.softmax or is computed here. The lifted heights are shown to 3 decimals and
   the tower is the sum of the shown heights, so what is on screen adds up (7.389 + 2.718 + 1.105 = 11.212). */
(function () {
  /* ---------------------------------------------------------------- DATA (inlined from the studio's content/data.js
     by kit/tools/sync-examples.mjs: the code that computes the numbers, so nothing is typed in) */
  var DATA = (function () {
    var D = {};
    /* 2. Softmax: three scores -> e^score -> share of the total. */
    (function () {
      var rows = [{ word: 'mat', z: 2.0 }, { word: 'sofa', z: 1.0 }, { word: 'moon', z: 0.1 }], sum = 0;
      rows.forEach(function (r) { r.e = Math.exp(r.z); sum += r.e; });
      rows.forEach(function (r) { r.p = r.e / sum; });
      D.softmax = { prompt: 'the cat sat on the', rows: rows, sum: sum, psum: rows.reduce(function (a, r) { return a + r.p; }, 0) };
    })();
    D.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('-', '−'); };
    return D;
  })();
  var F = Fable, G = F.geo, K = F.kit, D = DATA, SM = D.softmax, fmt = D.fmt;
  function ease(t) { return F.filmEase(t); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  /* k: 0 while a part is hidden, then eases 0 -> 1 over `over` seconds from its reveal (1 in a settled still) */
  function arrived(c, name, over) { var s = c.since(name); return s < 0 ? 0 : ease(s / over); }

  /* ------------------------------------------------------------------ numbers */
  var COL = { mat: 'a1', sofa: 'a2', moon: 'a3' };
  var ROWS = SM.rows.map(function (r) {
    return { word: r.word, z: r.z, e: r.e, p: r.p, col: COL[r.word], e3: Math.round(r.e * 1000) / 1000 };
  });
  var BY = {}; ROWS.forEach(function (r) { BY[r.word] = r; });
  var COLS = ROWS.map(function (r) { return r.col; });
  var ZSUM = ROWS.reduce(function (a, r) { return a + r.z; }, 0);    /* the wrong try: 3.1 */
  var NEG = -0.5;                                                   /* a what-if score below zero */
  var TOWER = ROWS.reduce(function (a, r) { return a + r.e3; }, 0);  /* sum of the shown heights: 11.212 */

  /* shares as cells of one whole: largest remainder, so the cells add to exactly 100 */
  function cells(ps) {
    var raw = ps.map(function (p) { return p * 100; }), fl = raw.map(Math.floor);
    var left = 100 - fl.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (v, i) { return [v - fl[i], i]; }).sort(function (a, b) { return b[0] - a[0]; })
      .slice(0, left).forEach(function (q) { fl[q[1]]++; });
    return fl;
  }
  var CELLS = cells(ROWS.map(function (r) { return r.p; }));        /* 66, 24, 10 */
  var SHARE = CELLS.map(function (n) { return fmt(n / 100, 2); });   /* 0.66, 0.24, 0.10: add to 1.00 */

  /* the bigger lead: mat's score 2, 3, 4 with sofa and moon kept */
  function leadP(zm) {
    var es = ROWS.map(function (r, i) { return Math.exp(i === 0 ? zm : r.z); }), s = es[0] + es[1] + es[2];
    return es.map(function (e) { return e / s; });
  }
  var LEAD = [2, 3, 4].map(function (zm) { var p = leadP(zm); return { z: zm, p: p, cells: cells(p) }; });
  /* the share printed for mat must equal its cells / 100 at every settled score */
  LEAD.forEach(function (l) { if (fmt(l.p[0], 2) !== fmt(l.cells[0] / 100, 2)) console.warn('softmax: lead share and cells disagree at z = ' + l.z); });
  ROWS.forEach(function (r, i) { if (fmt(r.p, 2) !== SHARE[i]) console.warn('softmax: share and cells disagree for ' + r.word); });

  /* a word's number, in the word's colour. Moon (a3) prints the same numeral with a bar of violet screen under
     it, the bar its word and its cells carry, so it never reads as sofa's. No overlap, so no plate order issue. */
  function wnum(S, r, text, x, y, o) {
    var L = Fable.look, moon = r.col === 'a3';
    var b = L.num(S, text, x, y, Object.assign({ color: r.col }, o, moon ? { swipe: false } : {}));
    if (moon) {
      var h = Math.max(16, b.h * 0.14), g = Math.max(10, b.h * 0.08);
      L.block(S, b.x, b.b + g, b.w, h, { color: 'a3', outline: false, seed: (o && o.seed || 'm') + 'bar' });
      b = L.union(b, G.box(b.x, b.b, b.w, g + h));
    }
    return b;
  }
  /* a word's point: moon is an open ring (a small screened disc reads as specks) */
  function wdot(S, r, x, y, rad, seed) {
    return Fable.look.disc(S, x, y, rad, { color: r.col, hollow: r.col === 'a3', seed: seed });
  }

  /* ------------------------------------------------------------------ card */
  function card(lines, size) {
    return function (S) { Fable.look.card(S, lines, size ? { size: size } : {}); };
  }

  /* ------------------------------------------------------------------ scene prompt: the cat sat on the ___ */
  /* the phrase and its blank share one line, whole and in frame: the blank is a gap with an underline (a word
     long), on a light pink screen. The size fits phrase + gap + blank into 1640 px in either look. */
  var P_SLOT = 2.6, P_GAP = 0.35;
  function prompt(S, c) {
    var L = Fable.look, text = SM.prompt;
    var w100 = S.measure(text, { role: 'label', size: 100 }).w;
    var size = Math.min(130, Math.floor(1640 * 100 / (w100 + 100 * (P_GAP + P_SLOT))));
    var m = S.measure(text, { role: 'label', size: size }), w = m.w, cap = m.h, slot = P_SLOT * size, gap = P_GAP * size;
    var k = arrived(c, 'blank', 0.8);
    var x0 = lerp(960 - w / 2, 960 - (w + gap + slot) / 2, k), sx = x0 + w + gap;
    c.part('blank', function (q) {
      L.mark(S, G.box(sx, 540 - cap * 0.42, slot, cap * 0.84), { pad: 10, tone: 0.35, seed: 'slot' });
      L.block(S, sx, 540 + cap * 0.42 + 8, slot * q, 12, { color: 'ink', seed: 'blank' });
    }, { dur: 0.7 });
    c.part('phrase', function () { L.label(S, text, x0, 540, { size: size, anchor: 'start' }); });
  }

  /* ------------------------------------------------------------------ scene scores: three words, three scores */
  var SC_X = [440, 960, 1480], SC_WORD_Y = 770, SC_NUM_Y = 450;
  function scores(S, c) {
    var L = Fable.look;
    /* the widest score at most 360 px, so the three columns never touch in a wide face */
    var w100 = Math.max.apply(null, ROWS.map(function (r) { return S.measure(fmt(r.z, 1), { role: 'num', size: 100 }).w; }));
    var nsz = Math.min(260, Math.floor(360 * 100 / w100));
    ROWS.forEach(function (r, i) {
      c.part('word:' + r.word, function (q) {
        var dy = 36 * (1 - q);
        L.label(S, r.word, SC_X[i], SC_WORD_Y + dy, { size: 140 });
        L.block(S, SC_X[i] - 170, SC_WORD_Y + 84 + dy, 340, 38, { color: r.col, seed: 'bar' + r.word });
      }, { dur: 0.5 + 0.25 * i });
    });
    ROWS.forEach(function (r, i) {
      c.part('score:' + r.word, function (q) {
        wnum(S, r, fmt(r.z * q, 1), SC_X[i], SC_NUM_Y, { size: nsz, seed: 'sc' + r.word });
      }, { dur: 0.8 });
    });
  }

  /* ------------------------------------------------------------------ scene whole / fill: one whole, 100 cells */
  var WH = { x: 360, y: 120, size: 800 };
  function shareY(i) {                         /* centre row of share i's cells, as a fraction of the block */
    var first = CELLS.slice(0, i).reduce(function (a, b) { return a + b; }, 0), n = CELLS[i], s = 0;
    for (var k = first; k < first + n; k++) s += Math.floor(k / 10) + 0.5;
    return WH.y + WH.size * (s / n) / 10;
  }
  /* label rows: each share's own rows, pushed up where two labels would touch (150 px numerals) */
  var SHY = [0, 1, 2].map(shareY);
  for (var j = 1; j >= 0; j--) SHY[j] = Math.min(SHY[j], SHY[j + 1] - 175);
  /* the empty whole, centred; then its first cell turns the look's mark colour and 1/100 sits beside it */
  var WE = { x: 560, y: 120, size: 800 }, cellBox = null;
  function wholeEmpty(S, c) {
    var L = Fable.look, one = Math.round(c.v('one', 0));
    c.part('block', function () {
      var b = L.whole(S, WE.x, WE.y, WE.size, [one, 0, 0], { colors: ['hi', 'a2', 'a3'] });
      cellBox = b.parts[0].box || G.box(b.x, b.y, b.cell, b.cell);
    }, { wipe: 'down', dur: 1.0 });
    var cb = cellBox || G.box(WE.x, WE.y, 70, 70);
    c.part('one', function () { L.num(S, '1/100', cb.x - 44, cb.cy, { size: 120, anchor: 'end', maxW: 250, seed: 'hund' }); });
  }
  function fill(S, c) {
    var L = Fable.look, n = [c.v('n0', 0), c.v('n1', 0), c.v('n2', 0)].map(Math.round);
    c.part('block', function () { L.whole(S, WH.x, WH.y, WH.size, n, { colors: COLS }); });
    ROWS.forEach(function (r, i) {
      c.part('share:' + r.word, function (q) {
        wnum(S, r, fmt(CELLS[i] / 100 * q, 2), 1240, SHY[i], { size: 150, anchor: 'start', seed: 'sh' + r.word });
      }, { dur: 1.0 });
    });
  }

  /* ------------------------------------------------------------------ scene trouble: add the raw scores */
  /* the column sum, centred on x = 960 (the sign, the figures and the rule) */
  var TR_Y = [200, 405, 610], TR_SIZE = 220;
  function trouble(S, c) {
    var L = Fable.look, neg = c.v('neg', 0);
    var vals = ROWS.map(function (r, i) { return i === 2 ? lerp(r.z, NEG, neg) : r.z; });
    var wOf = function (v) { return S.measure(fmt(v, 1), { role: 'num', size: TR_SIZE }).w; };
    var wsc = Math.max.apply(null, ROWS.map(function (r) { return wOf(r.z); })), wPlus = L.eqRow(S, ['+'], 0, 0, { size: 150 })[0].box.w;
    var TR_X = Math.round(960 + (wsc + 40 + wPlus) / 2);      /* sign + figures centred on x = 960 */
    var plusX = TR_X - lerp(wsc, Math.max(wsc, wOf(NEG)), neg) - 40;
    ROWS.forEach(function (r, i) {
      c.part('col:' + r.word, function () {
        if (i === 2) L.eq(S, '+', plusX, TR_Y[i], { size: 150, anchor: 'end' });
        wnum(S, r, fmt(vals[i], 1), TR_X, TR_Y[i], { size: TR_SIZE, anchor: 'end', seed: 'tr' + r.word });
      });
    });
    c.part('col:rule', function () { L.line(S, TR_X - wsc - 40 - wPlus - 20, 772, TR_X + 20, 772, { w: 'thin', color: 'ink', seed: 'rule' }); });
    c.part('sum', function (q) {
      L.num(S, fmt(ZSUM * q, 1), TR_X, 908, { size: 220, anchor: 'end', color: 'ink', seed: 'zsum' });   /* clear of the rule above it */
    }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ scene e: a fixed number */
  var E_SIZE = 440, E_NUM = 280;
  function eScene(S, c) {
    var L = Fable.look;
    var wE = L.eqRow(S, ['e'], 0, 0, { size: E_SIZE })[0].box.w, wA = L.eqRow(S, ['\\approx'], 0, 0, { size: 200 })[0].box.w;
    var txt = fmt(Math.E, 3), wN = S.measure(txt, { role: 'num', size: E_NUM }).w, g = 60;
    var total = wE + g + wA + g + wN, x0 = 960 - total / 2, k = arrived(c, 'val', 0.9);
    c.part('e', function () { L.eq(S, 'e', lerp(960, x0 + wE / 2, k), 520, { size: E_SIZE }); });
    c.part('val', function () {
      L.eq(S, '\\approx', x0 + wE + g + wA / 2, 540, { size: 200 });
      L.num(S, txt, x0 + wE + g + wA + g, 540, { size: E_NUM, anchor: 'start', seed: 'eval' });
    }, { wipe: 'right', dur: 0.9 });
  }

  /* ------------------------------------------------------------------ scene ramp: the curve e^z */
  var PB = G.box(560, 168, 920, 772), XD = [-2, 2.5], YD = [0, 9];
  var AXES = { x: { dom: XD, ticks: [-1, 0, 1, 2], label: { tex: 'z', size: 80 } }, y: { dom: YD, ticks: [], label: { tex: 'e^{z}', size: 72 } }, tickSize: 48 };
  var CURVE = G.fn(Math.exp, XD[0], Math.log(YD[1]), 90), TAIL = G.fn(Math.exp, XD[0], -0.45, 30);
  var ORDER = ['mat', 'sofa', 'moon'];      /* lifts: pink first so violet prints over it */
  function ramp(S, c) {
    var L = Fable.look, ax = null;
    c.part('axes', function () { ax = L.axes(S, PB, AXES); });
    if (!ax) ax = { sx: K.scale(XD[0], XD[1], PB.x, PB.r), sy: K.scale(YD[0], YD[1], PB.b, PB.y), box: PB };
    var sx = ax.sx, sy = ax.sy, xa = ax.box.x, y0 = ax.box.b;
    c.part('zs', function () {             /* the three scores, on the score axis */
      ORDER.forEach(function (w) { wdot(S, BY[w], sx(BY[w].z), y0, 18, 'zs' + w); });
    });
    ORDER.forEach(function (w) {
      var r = BY[w], u = c.v('u' + w, 0), xz = sx(r.z), ye = sy(r.e);
      c.part('lift:' + w, function (q) {
        var a = clamp(u, 0, 1), b = clamp(u - 1, 0, 1), yt = lerp(y0, ye, a), xl = lerp(xz, xa, b);
        c.dim(0.35, function () {            /* the route, faint: up to the curve, then across to the side */
          L.line(S, xz, y0, xz, ye, { w: 'guide', color: r.col, seed: 'ru' + w });
          L.line(S, xz, ye, xa, ye, { w: 'guide', color: r.col, seed: 'ra' + w });
        });
        if (a > 0.01) L.line(S, xz, y0, xz, yt, { w: 'guide', color: r.col, seed: 'ru' + w, lint: true });
        if (b > 0.01) L.line(S, xz, ye, xl, ye, { w: 'guide', color: r.col, seed: 'ra' + w, lint: true });
        wdot(S, r, xz, y0, 18, 'zs' + w);
        if (a > 0.01) wdot(S, r, xz, yt, 20, 'zc' + w);
        if (b > 0.01) wdot(S, r, xl, ye, 18, 'zl' + w);
      }, { dur: 0.7 });
    });
    c.part('curve', function () { L.path(S, CURVE.map(function (p) { return [sx(p[0]), sy(p[1])]; }), { color: 'ink', w: 'data', seed: 'ez' }); }, { wipe: 'right', dur: 1.5 });
    c.part('tail', function () {          /* the far left of the same curve, lit on its own: close to zero, never on it */
      L.path(S, TAIL.map(function (p) { return [sx(p[0]), sy(p[1])]; }), { color: 'ink', w: 'data', seed: 'ez' });
    }, { wipe: 'left', dur: 0.8 });
    ORDER.forEach(function (w) {
      var r = BY[w];
      c.part('val:' + w, function () {      /* waits 0.8 s for the camera to slide across, then counts up */
        var k = ease((c.since('val:' + w) - 0.8) / 0.9);
        if (k <= 0) return;
        c.dim(Math.min(1, k * 3), function () {
          wnum(S, r, fmt(r.e3 * k, 3), xa - 44, sy(r.e), { size: 120, anchor: 'end', maxW: 280, seed: 'v' + w });
        });
      });
    });
    /* one step right = times e: z 0 -> 1 -> 2, height 1 -> e -> e^2 */
    [[0, 'a'], [1, 'b']].forEach(function (st) {
      var z = st[0], xA = sx(z), xB = sx(z + 1), yA = sy(Math.exp(z)), yB = sy(Math.exp(z + 1));
      c.part('step:' + st[1] + ':run', function () {
        L.line(S, xA, yA, xB, yA, { w: 'thin', color: 'ink', seed: 'run' + z });
      }, { wipe: 'right', dur: 0.8 });
      c.part('step:' + st[1] + ':rise', function () {
        L.arrow(S, xB, yA, xB, yB + 4, { color: 'ink', bend: 0, seed: 'rise' + z });
        L.num(S, '\u00d7' + fmt(Math.E, 3), xB + 40, (yA + yB) / 2, { size: 100, anchor: 'start', color: 'ink', swipe: false, maxW: 270, seed: 'times' + z });
      }, { wipe: 'up', dur: 0.9 });
    });
  }

  /* ------------------------------------------------------------------ scene heights: side by side, then a tower */
  var H_BASE = 880, H_W = 300, H_GAP = 90, H_K = 760 / TOWER, H_NUM = 300, H_PAD = 100;
  function heights(S, c) {
    var L = Fable.look, st = c.v('st', 0), k = arrived(c, 'total', 0.9);
    var txt = fmt(TOWER, 3), wN = S.measure(txt, { role: 'num', size: H_NUM }).w;
    var towerX = lerp(960 - H_W / 2, 960 - (H_W + H_PAD + wN) / 2, k);
    var below = 0;
    ROWS.forEach(function (r, i) {
      var h = r.e3 * H_K, sideX = 960 + (i - 1) * (H_W + H_GAP) - H_W / 2, stackB = H_BASE - below, s = ease(clamp(st * 1.25 - i * 0.12, 0, 1));
      below += h;
      c.part('bar:' + r.word, function (q) {
        var x = lerp(sideX, towerX, s), b = lerp(H_BASE, stackB, s);
        L.block(S, x, b - h * q, H_W, h * q, { color: r.col, seed: 'hb' + r.word });
      }, { dur: 0.7 + 0.3 * i });
    });
    c.part('total', function (q) {
      L.num(S, fmt(TOWER * q, 3), towerX + H_W + H_PAD, H_BASE - 380, { size: H_NUM, anchor: 'start', seed: 'tower' });
    }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ scene fraction: mat's height over the tower */
  function fraction(S, c) {
    var L = Fable.look, mat = ROWS[0];
    var tTop = fmt(mat.e3, 3), tBot = fmt(TOWER, 3), tSh = SHARE[0];
    /* size so the whole line (fraction = share) fits 1600 px in either look */
    function wAt(s) {
      var fw = Math.max(S.measure(tTop, { role: 'num', size: s }).w, S.measure(tBot, { role: 'num', size: s }).w) + s * 0.25;
      return { fw: fw, eq: L.eqRow(S, ['='], 0, 0, { size: s * 0.6 })[0].box.w, sh: S.measure(tSh, { role: 'num', size: s }).w, g: s * 0.3 };
    }
    var m1 = wAt(100), size = Math.min(260, Math.floor(1600 * 100 / (m1.fw + m1.eq + m1.sh + 2 * m1.g))), m = wAt(size);
    var gy = size * 0.64, total = m.fw + m.g + m.eq + m.g + m.sh, k = arrived(c, 'share', 0.9);
    var fx = lerp(960, 960 - total / 2 + m.fw / 2, k), ex = 960 - total / 2 + m.fw + m.g + m.eq / 2, shx = ex + m.eq / 2 + m.g;
    c.part('frac:top', function () { L.num(S, tTop, fx, 540 - gy, { size: size, color: mat.col, seed: 'ftop' }); });
    c.part('frac:bot', function () {
      L.line(S, fx - m.fw / 2, 540, fx + m.fw / 2, 540, { w: 'data', color: 'ink', seed: 'fbar' });
      L.num(S, tBot, fx, 540 + gy, { size: size, color: 'ink', seed: 'fbot' });
    }, { dur: 0.8 });
    c.part('share', function (q) {
      L.eq(S, '=', ex, 540, { size: size * 0.6 });
      L.num(S, fmt(CELLS[0] / 100 * q, 2), shx, 540, { size: size, anchor: 'start', color: mat.col, seed: 'fsh' });
    }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ scene lead: mat's score grows */
  /* the block on the left (as in the fill scene), mat's score above its share on the right */
  var LD_X = 1500;
  function lead(S, c) {
    var L = Fable.look, zm = c.v('zm', 2), p = leadP(zm), n = cells(p);
    c.part('block', function () { L.whole(S, WH.x, WH.y, WH.size, n, { colors: COLS }); });
    c.part('score', function () {
      L.label(S, 'score', LD_X, 200, { size: 64 });
      L.num(S, fmt(zm, 1), LD_X, 360, { size: 240, color: 'a1', maxW: 480, seed: 'lz' });
    });
    c.part('share', function () {
      L.label(S, 'share', LD_X, 600, { size: 64 });
      L.num(S, fmt(p[0], 2), LD_X, 760, { size: 240, color: 'a1', maxW: 480, seed: 'lp' });
    });
  }

  /* ------------------------------------------------------------------ scene formula */
  var FM = 250;
  function formula(S, c) {
    var L = Fable.look, top = 'e^{z}', bot = '\\sum e^{z}';
    var bt = L.eqRow(S, [top], 0, 0, { size: FM })[0].box, bb = L.eqRow(S, [bot], 0, 0, { size: FM })[0].box, g = 34;
    var w = Math.max(bt.w, bb.w) + 80;
    c.part('eq:top', function () { L.eq(S, top, 960, 540 - g - bt.h / 2, { size: FM }); });
    c.part('eq:bar', function () { L.line(S, 960 - w / 2, 540, 960 + w / 2, 540, { w: 'data', color: 'ink', seed: 'fmbar' }); });
    c.part('eq:bot', function () { L.eq(S, bot, 960, 540 + g + bb.h / 2, { size: FM }); });
  }

  /* ------------------------------------------------------------------ the film */
  var M = 'mat', SO = 'sofa', MO = 'moon';
  F.film({
    id: 'softmax', name: 'Which word comes next?', theme: 'riso', voice: 'af_heart',
    shots: [
      { id: 'card', card: true, say: 'How does a computer pick the next word?', draw: card(['Which word', 'comes next?']) },

      { id: 'prompt', scene: 'prompt', draw: prompt, beats: [
        { say: 'Say you type: the cat sat on the...', show: 'phrase', focus: 'phrase' },
        { say: 'Your phone has to guess the missing word.', show: 'blank', focus: ['phrase', 'blank'], pause: 0.6 }
      ] },

      { id: 'words', scene: 'scores', draw: scores,
        say: 'Say it weighs three words: mat, sofa and moon.', show: 'word', focus: 'word', cam: { on: 'word', fit: 0.8 } },
      { id: 'scores', scene: 'scores', draw: scores, beats: [
        { say: 'It gives mat a two.', show: 'score:' + M, focus: ['word:' + M, 'score:' + M], cam: { on: ['word:' + M, 'score:' + M], z: 1.22 } },
        { say: 'Sofa gets a one.', show: 'score:' + SO, focus: ['word:' + SO, 'score:' + SO], cam: { on: ['word:' + SO, 'score:' + SO], z: 1.22 } },
        { say: 'Moon gets just zero point one.', show: 'score:' + MO, focus: ['word:' + MO, 'score:' + MO], cam: { on: ['word:' + MO, 'score:' + MO], z: 1.22 } },
        { say: 'These are scores. A bigger score means more likely.', focus: 'score', cam: 'wide', pause: 0.6 }
      ] },

      { id: 'whole', scene: 'whole', draw: wholeEmpty, beats: [
        { say: 'But you want shares that make one whole.', show: 'block', focus: 'block' },
        { say: 'It has a hundred cells; each is one hundredth.', show: 'one', focus: ['block', 'one'], set: { one: 1, over: 0.5 }, pause: 0.6 }
      ] },

      { id: 'sum', scene: 'trouble', draw: trouble, beats: [
        { say: 'First try: use the scores as the shares.', show: ['col:' + M, 'col:' + SO, 'col:' + MO], focus: ['col:' + M, 'col:' + SO, 'col:' + MO] },
        { say: 'Add them up: three point one.', show: ['col:rule', 'sum'], focus: ['col', 'sum'] },
        { say: 'But shares must add to one, not three point one.', hide: 'col', focus: 'sum', cam: { on: 'sum', fit: 0.55 }, pause: 0.5 }
      ] },
      { id: 'below', scene: 'trouble', draw: trouble, beats: [
        { say: 'Worse, a score can drop below zero, like minus zero point five.', hide: 'sum', show: 'col:' + MO, focus: 'col:' + MO, cam: { on: 'col:' + MO, fit: 0.5 }, set: { neg: 1, over: 1.4 } },
        { say: 'And a share below zero makes no sense.', pause: 0.6 }
      ] },

      { id: 'e', scene: 'e', draw: eScene, beats: [
        { say: 'The fix uses a fixed number, called e.', show: 'e', focus: 'e' },
        { say: 'It is about two point seven one eight.', show: 'val', focus: ['e', 'val'], pause: 0.5 }
      ] },

      { id: 'ramp', scene: 'ramp', draw: ramp, beats: [
        { say: 'Across, put the score, z. Up, put e to the z.', show: ['axes', 'zs'], focus: ['axes', 'zs'] },
        { say: 'The curve climbs slowly, then faster and faster.', show: 'curve', focus: 'curve' }
      ] },
      { id: 'floor', scene: 'ramp', draw: ramp, beats: [
        { say: 'Far left, it gets close to zero, but never touches.', show: 'tail', focus: 'tail', cam: { on: 'tail', fit: 0.6 } },
        { say: 'So every score, even below zero, lands above zero.', focus: 'curve', cam: 'wide', pause: 0.5 }
      ] },
      { id: 'lift-moon', scene: 'ramp', draw: ramp, beats: [
        { say: 'Take moon\'s score, zero point one.', hide: 'tail', show: 'lift:' + MO, focus: 'lift:' + MO, cam: { on: 'lift:' + MO, z: 2 } },
        { say: 'Go straight up to the curve.', set: { umoon: 1, over: 1.1 } },
        { say: 'Then across to the side.', set: { umoon: 2, over: 1.1 } },
        { say: 'It reads one point one zero five.', show: 'val:' + MO, focus: ['lift:' + MO, 'val:' + MO], cam: { on: ['lift:' + MO, 'val:' + MO], z: 1.6 }, pause: 0.4 }
      ] },
      { id: 'lift-sofa', scene: 'ramp', draw: ramp, beats: [
        { say: 'Sofa\'s score, one, goes up and across.', show: 'lift:' + SO, focus: 'lift:' + SO, cam: { on: [836, 823], z: 1.5 }, set: { usofa: 2, over: 2.0 } },
        { say: 'It reads two point seven one eight.', show: 'val:' + SO, focus: ['lift:' + SO, 'val:' + SO], cam: { on: ['lift:' + SO, 'val:' + SO], z: 1.25 } }
      ] },
      { id: 'lift-mat', scene: 'ramp', draw: ramp, beats: [
        { say: 'Mat\'s score, two, climbs much higher.', show: 'lift:' + M, focus: 'lift:' + M, cam: 'wide', set: { umat: 2, over: 2.0 } },
        { say: 'It reads seven point three eight nine.', show: 'val:' + M, focus: ['lift:' + M, 'val:' + M], cam: { on: ['lift:' + M, 'val:' + M], z: 1.2 }, pause: 0.5 }
      ] },
      { id: 'step-one', scene: 'ramp', draw: ramp, beats: [
        { say: 'Now take one step right, from zero to one.', hide: ['lift', 'val', 'zs'], show: 'step:a:run', focus: 'step:a:run', cam: { on: 'step:a:run', z: 2.2 }, allow: ['tooSmall'] },
        { say: 'The height gets multiplied by two point seven one eight.', show: 'step:a:rise', focus: 'step:a', cam: { on: 'step:a', fit: 0.6 } }
      ] },
      { id: 'step-two', scene: 'ramp', draw: ramp, beats: [
        { say: 'One more step, from one to two.', show: 'step:b:run', focus: 'step:b:run', cam: { on: 'step:b:run', z: 1.6 }, allow: ['tooSmall'] },
        { say: 'Multiplied by two point seven one eight again.', show: 'step:b:rise', focus: 'step:b', cam: { on: 'step:b', z: 1.45 } },
        { say: 'Same step, same multiplier, every time.', focus: ['curve', 'step'], cam: 'wide', pause: 0.6 }
      ] },

      { id: 'tower', scene: 'heights', draw: heights, beats: [
        { say: 'Now set the three new heights side by side.', show: 'bar', focus: 'bar' },
        { say: 'Stack them into one tower.', set: { st: 1, over: 1.6 } },
        { say: 'The tower stands eleven point two one two tall.', show: 'total', focus: ['bar', 'total'], pause: 0.4 }
      ] },

      { id: 'frac-parts', scene: 'fraction', draw: fraction, beats: [
        { say: 'For mat\'s share, put its height on top.', show: 'frac:top', focus: 'frac:top', cam: { on: 'frac:top', fit: 0.5 } },
        { say: 'Put the whole tower underneath.', hide: 'frac:top', show: 'frac:bot', focus: 'frac:bot', cam: { on: 'frac:bot', fit: 0.6 } },
        { say: 'Divide the top by the bottom.', show: 'frac:top', focus: 'frac', cam: { on: 'frac', fit: 0.8 } }
      ] },
      { id: 'frac-share', scene: 'fraction', draw: fraction, beats: [
        { say: 'That gives zero point six six.', hide: 'frac', show: 'share', focus: 'share', cam: { on: 'share', fit: 0.7 } },
        { say: 'That is mat\'s share of the whole.', show: 'frac', focus: ['frac', 'share'], cam: 'wide', pause: 0.5 }
      ] },

      { id: 'fill-mat', scene: 'fill', draw: fill, beats: [
        { say: 'Back to the hundred cells.', show: 'block', focus: 'block', cam: { on: 'block', z: 1 } },
        { say: 'Mat fills zero point six six of them.', show: 'share:' + M, focus: ['block', 'share:' + M], cam: 'wide', set: { n0: CELLS[0], over: 1.6 } }
      ] },
      { id: 'fill-rest', scene: 'fill', draw: fill, beats: [
        { say: 'Done the same way, sofa fills zero point two four.', show: 'share:' + SO, focus: ['block', 'share:' + SO], set: { n1: CELLS[1], over: 1.2 } },
        { say: 'Moon fills the last zero point one zero.', show: 'share:' + MO, focus: ['block', 'share:' + MO], set: { n2: CELLS[2], over: 1.0 } },
        { say: 'Every cell is used once: exactly one whole.', focus: ['block', 'share'], pause: 0.8 }
      ] },

      { id: 'lead-up', scene: 'lead', draw: lead, beats: [
        { say: 'What if mat\'s score were bigger?', show: 'score', focus: 'score', cam: { on: 'score', fit: 0.5 } },
        { say: 'Push it from two up to three.', show: 'block', focus: ['score', 'block'], cam: 'wide', set: { zm: LEAD[1].z, over: 1.6 } },
        { say: 'Mat\'s share grows to zero point eight four.', show: 'share', focus: ['block', 'share'] }
      ] },
      { id: 'lead-more', scene: 'lead', draw: lead, beats: [
        { say: 'Push it on to four.', focus: ['score', 'block'], set: { zm: LEAD[2].z, over: 1.4 } },
        { say: 'Now mat takes zero point nine three.', focus: ['block', 'share'] },
        { say: 'Sofa and moon shrink, but never reach zero.', hide: ['score', 'share'], focus: 'block', cam: { on: 'block', z: 1 } },
        { say: 'A bigger lead wins a much bigger share.', show: 'share', focus: ['block', 'share'], cam: 'wide', pause: 0.6 }
      ] },

      { id: 'formula', scene: 'formula', draw: formula, beats: [
        { say: 'Here is the whole recipe in one line.', show: 'eq', focus: 'eq' },
        { say: 'On top, e to the score: the lifted height.', focus: ['eq:top', 'eq:bar'] }
      ] },
      { id: 'formula-walk', scene: 'formula', draw: formula, beats: [
        { say: 'Below, every lifted height added up: the tower.', focus: ['eq:bar', 'eq:bot'] },
        { say: 'Top over bottom gives each word its share.', focus: 'eq', cam: 'wide', pause: 0.6 }
      ] },

      { id: 'end', card: true, say: 'This recipe is called softmax.', draw: card(['Softmax'], 330) }
    ]
  });
})();
