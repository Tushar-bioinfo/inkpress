/*
question:  What do group-by and merge actually do to the rows of a table?
hook:      the DataFrame itself: a header (shop, qty), faint row labels 0..4, and one pink KEY cell per row.
           The key cell decides everything; it stays pink and in the picture to the end.
wrong:     "merge just glues two tables side by side". Tried for real: the city table's rows slide over by
           position, and shop A ends up beside B's city (Rome). Its rows came in another order.
toy:       orders  = A 3, B 5, A 4, C 2, B 1            (5 rows)
           group-by shop, sum qty -> A 7, B 6, C 2     (3 rows; total 15)
           shops   = B Rome, A Oslo, D Lima             (no C; an extra D)
           inner merge -> A 7 Oslo, B 6 Rome (C dropped; total 13); left merge keeps C 2 NaN
           break: shops lists A twice (A Oslo, A Bern) -> A is copied, cups add to 20, not 13
picture:   the five-row table whose rows fly into piles by their pink key, fuse, and close up into three rows
chain:     group-by: reads the key (pink cell lit) -> splits (rows fly into piles) -> adds inside each pile
           (the second chip slides into the first, unit squares pour in, the number counts up) -> combines
           (piles close up into a 3-row table, 5 vs 3 braces)
           merge: each left row looks up its key on the right (a line reaches to the same key) -> takes the
           partner's city (the city slides along the line into the row) -> no partner: dropped (inner, the C
           row slides out) or kept with NaN (left)
moments:   split: five rows flying into three piles, one by one. apply: 3 + 4 pouring into 7 squares.
           combine: five-row ghost vs three-row result. wrong: the city table sliding over and landing A beside
           Rome. match: lines crossing to the partner, cities riding them back. break: row A splitting in two.
terms:     key (the column that decides the pile / the partner), aggregation (many numbers -> one),
           split-apply-combine (the three moves of group-by), inner join (keep only rows with a partner),
           left join (keep every left row; missing = NaN)
breaks:    a key that repeats on the right: rows multiply and the total cups jump from 13 to 20
remember:  Group-by folds rows that share a key into one; merge pairs rows that share a key.

anatomy:   header row* (column names), row labels (index), key cell* (pink), value cell (pale violet),
           row (key + values moving together*), city cell (from the second table), NaN cell (empty city)
medium:    rows are what moves: they leave their slot (a dashed ghost stays), fly to a pile, fuse, close up;
           on merge a lookup line reaches across and a city rides it back
scales:    wide (the whole table) · close (one pile; one pair of keys) · micro (the two A cells side by side:
           an exact match)
doubts:    "how does it know which rows go together?" -> split shot, keys lit as rows fly
           "what happens to the cups inside a pile?" -> apply shot, units pour, number counts up
           "where did the shop column go?" -> combine shot, the shop names label the three rows
           "why not glue by position?" -> wrong shot, A lands beside Rome
           "how does merge find the partner?" -> match shots, the line goes to the same key wherever it is
           "what if there is no partner?" -> none / inner / left shots
           "can merge make rows?" -> break shot
*/
(function () {
  var F = Fable, K = F.kit, fmt = K.fmt, words = K.words, ease = F.filmEase;
  function cl(v) { return Math.max(0, Math.min(1, v)); }
  function sub(v, a, b) { return cl((v - a) / (b - a)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---- the toy, computed ---- */
  var ORD = [['A', 3], ['B', 5], ['A', 4], ['C', 2], ['B', 1]];
  var KEYS = ORD.map(function (r) { return r[0]; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort();
  var GRP = ORD.map(function (r) { return KEYS.indexOf(r[0]); });
  var RANK = ORD.map(function (r, i) { return ORD.slice(0, i).filter(function (o) { return o[0] === r[0]; }).length; });
  var SUM = KEYS.map(function (k) { return ORD.filter(function (r) { return r[0] === k; }).reduce(function (a, r) { return a + r[1]; }, 0); });
  var FIRST = KEYS.map(function (k) { return ORD.filter(function (r) { return r[0] === k; })[0][1]; });
  var TOTAL = SUM.reduce(function (a, b) { return a + b; }, 0);
  var SHOPS = [['B', 'Rome'], ['A', 'Oslo'], ['D', 'Lima']];
  var PART = KEYS.map(function (k) { return SHOPS.map(function (s) { return s[0]; }).indexOf(k); });   // -1 = no partner
  var INNER = KEYS.map(function (k, g) { return PART[g] >= 0 ? SUM[g] : 0; }).reduce(function (a, b) { return a + b; }, 0);
  var NOPART = KEYS.filter(function (k, g) { return PART[g] < 0; })[0];
  var SHOPS2 = [['A', 'Oslo'], ['A', 'Bern'], ['B', 'Rome']];
  var DUP = [];
  KEYS.forEach(function (k, g) { SHOPS2.forEach(function (s) { if (s[0] === k) DUP.push([k, SUM[g], s[1]]); }); });
  var DUPTOTAL = DUP.reduce(function (a, r) { return a + r[1]; }, 0);
  var GA = KEYS.indexOf('A');
  var W = function (v) { return words(fmt(v, 0)); };

  /* ---- custom helpers (ADV 5): one DataFrame cell, and a dashed empty slot ---- */
  var CW = 200, CH = 100;
  function cell(S, text, cx, cy, kind) {
    var L = F.look;
    if (kind === 'key') return L.chip(S, text, cx, cy, { color: 'a1', w: CW, h: CH, size: 60 });
    if (kind === 'nan') return L.chip(S, text, cx, cy, { color: 'a2', tone: 0.12, w: 220, h: CH, size: 56, caps: false });
    return L.chip(S, text, cx, cy, { color: 'a2', tone: 0.32, w: kind === 'city' ? 220 : CW, h: CH, size: 60, caps: false });
  }
  function slot(S, cx, cy, w, h) {
    var x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
    F.look.path(S, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed: true, w: 'guide', color: 'a2' });
  }

  /* ================= scene: orders (split, apply, combine) ================= */
  var IX = 250, TKX = 420, TVX = 640, HY = 200, PKX = 1000, PVX = 1220, UX = 1360, UP = 48, US = 40;
  function TY(i) { return 310 + 120 * i; }
  function PY(g, j) { return 310 + 280 * g + 120 * j; }
  function CYg(g) { return 310 + 120 * g; }
  function rowAt(i, s, f, m) {
    var g = GRP[i], j = RANK[i];
    var e = ease(sub(s, i * 0.2, i * 0.2 + 0.2));
    var kx = lerp(TKX, PKX, e), y = lerp(TY(i), PY(g, j), e);
    y -= Math.sin(Math.PI * e) * 50;                                   // a small lift while it travels
    if (j > 0) y = lerp(y, PY(g, 0) + CH + 4, ease(sub(f, 0, 0.25)));   // closes the gap until it touches, then is absorbed
    if (j === 0) y = lerp(y, CYg(g), ease(m));
    return { kx: kx, vx: kx + (TVX - TKX), y: y, a: j > 0 ? 1 - sub(f, 0.12, 0.34) : 1 };
  }
  function fused(g, f) { return Math.round(FIRST[g] + (SUM[g] - FIRST[g]) * ease(sub(f, 0.3, 0.9))); }

  function orders(S, c) {
    var L = F.look, s = c.v('split', 0), f = c.v('fuse', 0), m = c.v('comb', 0);
    c.part('tbl:hdr', function () {
      L.label(S, 'shop', TKX, HY, { caps: false, size: 52 });
      L.label(S, 'qty', TVX, HY, { caps: false, size: 52 });
      L.line(S, TKX - 110, HY + 45, TVX + 110, HY + 45, { w: 'thin', color: 'soft' });
    });
    c.part('tbl:idx', function () {
      ORD.forEach(function (r, i) { L.label(S, String(i), IX, TY(i), { caps: false, size: 48 }); });
    });
    c.part('tbl:ghost', function () {
      ORD.forEach(function (r, i) {
        var e = sub(s, i * 0.2, i * 0.2 + 0.1);
        if (e > 0) c.dim(e, function () { slot(S, TKX, TY(i), CW, CH); slot(S, TVX, TY(i), CW, CH); });
      });
    });
    c.part('grp:bin', function (q) {
      KEYS.forEach(function (k, g) {
        var n = ORD.filter(function (r) { return r[0] === k; }).length, y0 = PY(g, 0) - 66, y1 = PY(g, n - 1) + 66;
        var x0 = PKX - CW / 2 - 24, x1 = PVX + CW / 2 + 24;
        c.dim(q, function () { L.path(S, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed: true, w: 4, color: 'a1' }); });
      });
    });
    KEYS.forEach(function (k, g) {
      c.part('grp:unit:' + k, function (q) {
        var n = Math.round(fused(g, f) * q);
        for (var u = 0; u < n; u++) L.unit(S, UX + u * UP, PY(g, 0) - US / 2, US, { color: 'a2' });
      });
    });
    ORD.forEach(function (r, i) {
      var p = rowAt(i, s, f, m), g = GRP[i], j = RANK[i];
      var gone = j > 0 && f >= 0.34;
      c.part('row:' + i + ':key', function () { if (!gone) c.dim(p.a, function () { cell(S, r[0], p.kx, p.y, 'key'); }); });
      c.part('row:' + i + ':val', function () {
        if (!gone) c.dim(p.a, function () { cell(S, fmt(j === 0 ? fused(g, f) : r[1], 0), p.vx, p.y, 'val'); });
      });
    });
    c.part('res', function () {
      L.label(S, 'shop', PKX, HY, { caps: false, size: 52 });
      L.label(S, 'qty', PVX, HY, { caps: false, size: 52 });
      L.line(S, PKX - 110, HY + 45, PVX + 110, HY + 45, { w: 'thin', color: 'soft' });
    });
    c.part('brace:in', function () { L.brace(S, 170, TY(ORD.length - 1) + 50, 170, TY(0) - 50, { side: 1, label: fmt(ORD.length, 0), size: 72 }); });
    c.part('brace:out', function () { L.brace(S, PVX + 140, CYg(0) - 50, PVX + 140, CYg(KEYS.length - 1) + 50, { side: 1, label: fmt(KEYS.length, 0), size: 72 }); });
    c.part('term:key', function () { L.term(S, 'key', 1690, 450); });
    c.part('term:agg', function () { L.term(S, 'aggregation', 1500, 980); });
    c.part('term:sac', function () { L.term(S, 'split-apply-combine', 960, 930); });
  }
  var KEYCELLS = ORD.map(function (r, i) { return 'row:' + i + ':key'; });
  var VALCELLS = ORD.map(function (r, i) { return 'row:' + i + ':val'; });
  function rowsOf(k) { return ORD.map(function (r, i) { return r[0] === k ? 'row:' + i : null; }).filter(Boolean); }

  /* ================= scene: merge ================= */
  var LK = 300, LV = 520, LC = 770, RK = 1260, RC = 1500, HY2 = 350, GLUE = LC - RK;
  function Y(r) { return 480 + 120 * r; }
  var HOLE = [RK, Y(SHOPS.length) + 20];
  function lookEnd(g) { return PART[g] >= 0 ? [RK - CW / 2 - 14, Y(PART[g])] : [HOLE[0] - CW / 2 - 14, HOLE[1]]; }
  function mergeScene(S, c) {
    var L = F.look, gl = c.v('glue', 0), drop = c.v('drop', 0), dx = GLUE * ease(gl);
    c.part('lt:mark', function () { L.mark(S, L.union({ x: LK - 100, y: Y(0) - 50, w: 1, h: 100 }, { x: RK + dx + 100, y: Y(0) - 50, w: 1, h: 100 }), { pad: 22 }); });
    c.part('lt:hdr', function () {
      L.label(S, 'shop', LK, HY2, { caps: false, size: 52 }); L.label(S, 'qty', LV, HY2, { caps: false, size: 52 });
      L.line(S, LK - 110, HY2 + 45, LV + 110, HY2 + 45, { w: 'thin', color: 'soft' });
    });
    c.part('lt:chdr', function () {
      L.label(S, 'city', LC, HY2, { caps: false, size: 52 });
      L.line(S, LC - 120, HY2 + 45, LC + 120, HY2 + 45, { w: 'thin', color: 'soft' });
    });
    KEYS.forEach(function (k, g) {
      var yy = Y(g) + 140 * (g === KEYS.indexOf(NOPART) ? ease(drop) : 0), a = g === KEYS.indexOf(NOPART) ? 1 - drop : 1;
      c.part('lt:row:' + g + ':key', function () { c.dim(a, function () { cell(S, k, LK, yy, 'key'); }); });
      c.part('lt:row:' + g + ':val', function () { c.dim(a, function () { cell(S, fmt(SUM[g], 0), LV, yy, 'val'); }); });
      var lk = c.v('look' + g, 0), tk = c.v('take' + g, 0);
      c.part('lt:look:' + g, function () {
        var st = [LV + CW / 2 + 14, Y(g)], en = lookEnd(g);
        if (PART[g] >= 0 && tk > 0) {                    // the line shortens as the city rides it home
          var e = ease(tk); en = [lerp(RK - CW / 2 - 14 - 120, LC, e) - 110 - 12, lerp(Y(PART[g]), Y(g), e)];
          if (en[0] - st[0] < 30) return;
        }
        var u = ease(lk);
        c.dim(1 - drop, function () { L.arrow(S, st[0], st[1], lerp(st[0], en[0], u), lerp(st[1], en[1], u), { color: 'a1', w: 6 }); });
      });
      c.part('lt:city:' + g, function () {
        if (PART[g] < 0) return;
        var e = ease(tk), x = lerp(RK - CW / 2 - 14 - 120, LC, e), y = lerp(Y(PART[g]), Y(g), e);
        cell(S, SHOPS[PART[g]][1], x, y, 'city');
      });
    });
    c.part('lt:nan', function () { cell(S, 'NaN', LC, Y(KEYS.indexOf(NOPART)), 'nan'); });
    c.part('rt:hdr', function () {
      L.label(S, 'shop', RK + dx, HY2, { caps: false, size: 52 }); L.label(S, 'city', RC + dx, HY2, { caps: false, size: 52 });
      L.line(S, RK + dx - 110, HY2 + 45, RC + dx + 120, HY2 + 45, { w: 'thin', color: 'soft' });
    });
    SHOPS.forEach(function (s, j) {
      c.part('rt:row:' + j + ':key', function () { cell(S, s[0], RK + dx, Y(j), 'key'); });
      c.part('rt:row:' + j + ':city', function () { cell(S, s[1], RC + dx, Y(j), 'city'); });
    });
    c.part('rt:hole', function () { slot(S, HOLE[0], HOLE[1], CW, CH); });
    c.part('term:inner', function () { L.term(S, 'inner join', 960, 960); });
    c.part('term:left', function () { L.term(S, 'left join', 960, 960); });
  }
  var NG = KEYS.indexOf(NOPART), DPOS = SHOPS.map(function (s) { return s[0]; }).indexOf('D');

  /* ================= scene: the code ================= */
  function codeScene(pieces, pics, unders) {
    var row = null;
    return function (S, c) {
      var L = F.look;
      row = L.eqRow(S, pieces.map(function (p) { return '\\texttt{' + p + '}'; }), 960, 560, { size: 84, gap: 40 });
      row.forEach(function (it, k) {
        c.part('p' + k + ':eq', function () { it.draw(); });
        c.part('p' + k + ':pic', function (q) { pics[k](S, it.box.cx, 330, q); }, { dur: 1.2 });
        c.part('p' + k + ':w', function () { unders[k](S, it.box.cx, 760); });
      });
    };
  }
  function miniBlocks(S, cx, cy, groups, color, q) {      // small cells; q < 1 = still one column, flying to piles
    var s = 50, gp = 60, x0 = cx - (groups.length * 74 - 24) / 2, k = 0, e = q === undefined ? 1 : ease(q);
    var tot = groups.reduce(function (a, b) { return a + b; }, 0);
    groups.forEach(function (n, gi) {
      for (var r = 0; r < n; r++, k++) {
        var ex = x0 + gi * 74, ey = cy + 60 - (r + 1) * gp, sx = cx - s / 2, sy = cy + 60 - (tot - k) * gp;
        F.look.block(S, lerp(sx, ex, e), lerp(sy, ey, e), s, s, { color: color, seed: 'mb' + gi + r });
      }
    });
  }
  function miniUnits(S, cx, cy, n) { for (var u = 0; u < n; u++) F.look.unit(S, cx - (n * 40 - 8) / 2 + u * 40, cy - 16, 32, { color: 'a2' }); }
  var PILES = KEYS.map(function (k) { return ORD.filter(function (r) { return r[0] === k; }).length; });
  var code1 = codeScene(['df.groupby(', '"shop"', ')["qty"]', '.sum()'], [
    function (S, x, y, q) { miniBlocks(S, x, y, PILES, 'a1', q); },
    function (S, x, y) { miniBlocks(S, x, y, [ORD.length], 'a1'); },
    function (S, x, y) { miniBlocks(S, x, y, [ORD.length], 'a2'); },
    function (S, x, y) { miniUnits(S, x, y, SUM[GA]); }
  ], [
    function (S, x, y) { F.look.label(S, 'split', x, y, { caps: false, size: 52 }); },
    function (S, x, y) { F.look.term(S, 'key', x, y); },
    function (S, x, y) { F.look.label(S, 'apply to', x, y, { caps: false, size: 52 }); },
    function (S, x, y) { F.look.term(S, 'aggregation', x, y); }
  ]);
  var code2 = codeScene(['g.merge(shops,', 'on="shop",', 'how="left")'], [
    function (S, x, y) { miniBlocks(S, x - 60, y, [KEYS.length], 'a1'); miniBlocks(S, x + 60, y, [SHOPS.length], 'a2'); },
    function (S, x, y) { F.look.block(S, x - 110, y - 20, 60, 40, { color: 'a1', seed: 'k1' }); F.look.line(S, x - 40, y, x + 40, y, { color: 'a1', w: 6 }); F.look.block(S, x + 50, y - 20, 60, 40, { color: 'a1', seed: 'k2' }); },
    function (S, x, y) { miniBlocks(S, x, y, [KEYS.length], 'a1'); slot(S, x + 70, y + 20 - 46 * (KEYS.length - 1) - 23 + 92, 38, 38); }
  ], [
    function (S, x, y) { F.look.label(S, 'pair up', x, y, { caps: false, size: 52 }); },
    function (S, x, y) { F.look.term(S, 'key', x, y); },
    function (S, x, y) { F.look.term(S, 'left join', x, y); }
  ]);

  /* ================= scene: the break (a key that repeats) ================= */
  function dupScene(S, c) {
    var L = F.look, d = ease(c.v('dup', 0)), tq = c.v('tot', 0);
    c.part('lt:hdr', function () {
      L.label(S, 'shop', LK, HY2, { caps: false, size: 52 }); L.label(S, 'qty', LV, HY2, { caps: false, size: 52 }); L.label(S, 'city', LC, HY2, { caps: false, size: 52 });
      L.line(S, LK - 110, HY2 + 45, LC + 120, HY2 + 45, { w: 'thin', color: 'soft' });
    });
    c.part('lt:copy', function () {
      var y = lerp(Y(0), Y(1), d);
      if (d > 0.04) c.dim(sub(d, 0.04, 0.5), function () { cell(S, 'A', LK, y, 'key'); cell(S, fmt(SUM[GA], 0), LV, y, 'val'); cell(S, SHOPS2[1][1], LC, y, 'city'); });
    });
    c.part('lt:row:0', function () { cell(S, 'A', LK, Y(0), 'key'); cell(S, fmt(SUM[GA], 0), LV, Y(0), 'val'); cell(S, SHOPS2[0][1], LC, Y(0), 'city'); });
    c.part('lt:row:1', function () {
      var y = lerp(Y(1), Y(2), d), g = KEYS.indexOf('B');
      cell(S, 'B', LK, y, 'key'); cell(S, fmt(SUM[g], 0), LV, y, 'val'); cell(S, 'Rome', LC, y, 'city');
    });
    c.part('lt:look', function () {
      [0, 1].forEach(function (j) { L.arrow(S, LC + 124, Y(0), RK - CW / 2 - 14, Y(j), { color: 'a1', w: 6 }); });
    });
    c.part('rt:hdr', function () {
      L.label(S, 'shop', RK, HY2, { caps: false, size: 52 }); L.label(S, 'city', RC, HY2, { caps: false, size: 52 });
      L.line(S, RK - 110, HY2 + 45, RC + 120, HY2 + 45, { w: 'thin', color: 'soft' });
    });
    SHOPS2.forEach(function (s, j) {
      c.part('rt:row:' + j, function () { cell(S, s[0], RK, Y(j), 'key'); cell(S, s[1], RC, Y(j), 'city'); });
    });
    c.part('tot:sum', function () { L.num(S, fmt(Math.round(DUPTOTAL * ease(tq)), 0), LV, 900, { size: 190, color: 'a1' }); });
    c.part('tot:true', function () { L.num(S, fmt(INNER, 0), 960, 900, { size: 150 }); L.label(S, 'sold', 1080, 900, { caps: false, size: 56, anchor: 'start' }); });
  }

  F.film({ id: 'groupby', name: 'How group-by and merge reshape a table', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'What do group by and merge really do to a table?', draw: function (S) { F.look.card(S, ['Group-by', 'and merge']); } },

    { id: 'table', scene: 'orders', draw: orders, beats: [
      { say: 'Here are ' + W(ORD.length) + ' orders from a café, one per row.', show: ['tbl:hdr', 'tbl:idx', 'row'], focus: ['row'], cam: { on: ['row', 'tbl'], fit: 0.8 } },
      { say: 'Each row names the shop that made the sale,', focus: KEYCELLS.concat(['tbl:hdr']) },
      { say: 'and how many cups it sold.', focus: VALCELLS },
      { say: 'The faint numbers on the left are just row labels.', focus: 'tbl:idx', pause: 0.3 } ] },
    { id: 'ask', scene: 'orders', draw: orders, min: 6, beats: [
      { say: 'How many cups did each shop sell?', focus: ['row'] },
      { say: 'Guess shop A before we work it out.', focus: rowsOf('A'), cam: { on: ['row:0', 'row:2'], fit: 0.6 }, pause: 1.6 } ] },

    { id: 'split', scene: 'orders', draw: orders, beats: [
      { say: 'First, pull the rows apart by their shop.', hide: 'tbl:hdr', show: ['tbl:ghost', 'grp:bin'], focus: ['row', 'grp:bin'], cam: 'wide', set: { split: { to: 1, over: 3.6, as: 'linear' } }, pause: 0.6 },
      { say: 'Both A rows land in one pile,', focus: rowsOf('A'), cam: { on: rowsOf('A'), fit: 0.5 } },
      { say: 'the B rows in another, and C sits alone.', focus: rowsOf('B').concat(rowsOf('C')), cam: 'wide' } ] },
    { id: 'key', scene: 'orders', draw: orders, beats: [
      { say: 'Only the pink cell decided where each row went.', focus: KEYCELLS },
      { say: 'The books call that column the key.', show: 'term:key', focus: KEYCELLS.concat(['term:key']), pause: 0.6 } ] },

    { id: 'apply', scene: 'orders', draw: orders, beats: [
      { say: 'Now add up the cups inside each pile.', hide: 'term:key', show: ['grp:unit'], focus: ['row', 'grp:unit'], set: { fuse: { to: 1, over: 2.6 } }, pause: 0.4 },
      { say: W(FIRST[GA]) + ' cups and ' + W(SUM[GA] - FIRST[GA]) + ' more make ' + W(SUM[GA]) + '.', focus: ['row:0', 'grp:unit:A'], cam: { on: ['row:0', 'grp:unit:A'], fit: 0.6 }, pause: 0.5 },
      { say: 'B makes ' + W(SUM[1]) + ', and C stays at ' + W(SUM[2]) + '.', focus: ['row:1', 'row:3', 'grp:unit:B', 'grp:unit:C'], cam: 'wide' },
      { say: 'Squeezing a pile to one number is an aggregation.', show: 'term:agg', focus: ['row:0:val', 'row:1:val', 'row:3:val', 'term:agg'], pause: 0.6 } ] },

    { id: 'combine', scene: 'orders', draw: orders, beats: [
      { say: 'Last, the piles close up into one new table.', hide: ['grp', 'term:agg'], show: 'res', focus: ['row', 'res'], set: { comb: { to: 1, over: 1.8 } }, pause: 0.3 },
      { say: 'Each shop name now labels one row.', focus: ['row:0:key', 'row:1:key', 'row:3:key'] },
      { say: W(ORD.length) + ' rows went in,', show: 'brace:in', focus: ['tbl:ghost', 'brace:in'] },
      { say: 'and ' + W(KEYS.length) + ' came out, one per key.', show: 'brace:out', focus: ['row', 'brace:out'], pause: 0.5 } ] },
    { id: 'sac', scene: 'orders', draw: orders, beats: [
      { say: 'Split, apply, combine: that is the whole of group by.', hide: 'brace', show: 'term:sac', focus: ['row', 'term:sac'], pause: 0.8 } ] },

    { id: 'second', scene: 'merge', draw: mergeScene, beats: [
      { say: 'Keep that result, and bring a second table.', show: ['lt:hdr', 'lt:row'], focus: 'lt:row', cam: 'wide' },
      { say: 'It says which city each shop is in.', show: ['rt:hdr', 'rt:row'], focus: 'rt:row' },
      { say: 'Its rows come in a different order.', focus: ['rt:row:0:key', 'rt:row:1:key', 'rt:row:2:key'] } ] },
    { id: 'wrong', scene: 'merge', draw: mergeScene, beats: [
      { say: 'A first guess: slide it over and glue the rows side by side.', focus: ['lt:row', 'rt:row'], set: { glue: { to: 1, over: 2 } }, pause: 0.3 },
      { say: 'Now shop A sits beside the city of B.', show: 'lt:mark', focus: ['lt:mark', 'lt:row:0', 'rt:row:0'], cam: { on: ['lt:row:0', 'rt:row:0'], fit: 0.7 }, pause: 0.6 },
      { say: 'Row order means nothing, so the rows must match by shop.', hide: 'lt:mark', focus: ['lt:row:0', 'lt:row:1', 'lt:row:2', 'rt:row'], cam: 'wide', set: { glue: { to: 0, over: 1.8 } } } ] },

    { id: 'matchA', scene: 'merge', draw: mergeScene, beats: [
      { say: 'Row A looks for an A on the right,', show: 'lt:look:0', focus: ['lt:row:0', 'lt:look:0', 'rt:row:1'], set: { look0: { to: 1, over: 1.2 } } },
      { say: 'wherever it sits, and finds it.', focus: ['lt:row:0:key', 'rt:row:1:key', 'lt:look:0'], cam: { on: ['lt:row:0:key', 'rt:row:1:key'], fit: 0.7 }, pause: 0.4 },
      { say: 'Then it takes that row\'s city along.', show: ['lt:city:0', 'lt:chdr'], focus: ['lt:city:0', 'lt:row:0'], cam: 'wide', set: { take0: { to: 1, over: 1.6 } }, pause: 0.3 } ] },
    { id: 'matchB', scene: 'merge', draw: mergeScene, beats: [
      { say: 'Row B finds its partner the same way.', show: ['lt:look:1', 'lt:city:1'], focus: ['lt:row:1', 'lt:look:1', 'lt:city:1'], set: { look1: { to: 1, over: 1 }, take1: { to: 1, over: 1.4, after: 1.1 } }, pause: 0.4 } ] },
    { id: 'none', scene: 'merge', draw: mergeScene, beats: [
      { say: 'Row C looks too, and finds no C at all.', show: ['lt:look:2', 'rt:hole'], focus: ['lt:row:' + NG, 'lt:look:2', 'rt:hole'], set: { look2: { to: 1, over: 1.2 } }, pause: 0.5 },
      { say: 'And nobody asks for shop D.', focus: 'rt:row:' + DPOS, pause: 0.3 } ] },
    { id: 'inner', scene: 'merge', draw: mergeScene, beats: [
      { say: 'By default, merge keeps only rows with a partner,', hide: ['rt:hole', 'lt:look:2'], focus: ['lt:row', 'lt:city'], set: { drop: { to: 1, over: 1.4 } } },
      { say: 'so C\'s ' + W(SUM[NG]) + ' cups quietly drop out.', focus: 'lt:row:' + NG },
      { say: 'This is called an inner join.', show: 'term:inner', focus: ['lt:row', 'term:inner'], pause: 0.6 } ] },
    { id: 'left', scene: 'merge', draw: mergeScene, beats: [
      { say: 'Ask for a left join instead,', hide: 'term:inner', show: 'term:left', focus: ['lt:row', 'term:left'] },
      { say: 'and every row of the left table stays.', focus: 'lt:row:' + NG, set: { drop: { to: 0, over: 1.2 } } },
      { say: 'C gets an empty city, marked N A N.', show: 'lt:nan', focus: ['lt:row:' + NG, 'lt:nan'], cam: { on: ['lt:row:' + NG, 'lt:nan'], fit: 0.6 }, pause: 0.6 } ] },

    { id: 'code1', scene: 'code1', draw: code1, beats: [
      { say: 'In pandas, the whole group by is one line.', show: ['p0:eq', 'p1:eq', 'p2:eq', 'p3:eq'], focus: null },
      { say: 'Group by splits the rows into piles,', focus: 'p0' },
      { say: 'using the key in quotes, the shop column.', focus: 'p1' },
      { say: 'Then it picks the cups,', focus: 'p2' },
      { say: 'and sum is the aggregation.', focus: 'p3', pause: 0.5 } ] },
    { id: 'code2', scene: 'code2', draw: code2, beats: [
      { say: 'Merge is one line too.', show: ['p0:eq', 'p1:eq', 'p2:eq'], focus: null },
      { say: 'It pairs the result with the city table,', focus: 'p0' },
      { say: 'matching rows on the key,', focus: 'p1' },
      { say: 'and how says which rows to keep.', focus: 'p2', pause: 0.5 } ] },

    { id: 'dup', scene: 'dup', draw: dupScene, beats: [
      { say: 'Now suppose the city table lists shop A twice.', show: ['lt:hdr', 'lt:row', 'rt:hdr', 'rt:row'], focus: ['rt:row:0', 'rt:row:1'], cam: 'wide' },
      { say: 'Row A finds two partners,', show: 'lt:look', focus: ['lt:row:0', 'lt:look'] },
      { say: 'so merge makes one row for each.', hide: 'lt:look', show: 'lt:copy', focus: ['lt:copy', 'lt:row:1'], set: { dup: { to: 1, over: 1.6 } }, pause: 0.3 } ] },
    { id: 'total', scene: 'dup', draw: dupScene, beats: [
      { say: 'Add up the cups now and you get ' + W(DUPTOTAL) + ',', show: 'tot:sum', focus: ['tot:sum', 'lt:copy'], set: { tot: { to: 1, over: 1.4, as: 'linear' } }, pause: 0.3 },
      { say: 'though these shops sold only ' + W(INNER) + '.', show: 'tot:true', focus: 'tot', pause: 0.6 },
      { say: 'A key that repeats makes rows multiply.', focus: ['lt:copy', 'lt:row:0'], pause: 0.6 } ] },

    { id: 'home1', scene: 'home', draw: orders, beats: [
      { say: 'So group by folds rows that share a key into one,', show: ['tbl:hdr', 'tbl:idx', 'row', 'tbl:ghost', 'res'], focus: ['row', 'res'], cam: 'wide',
        set: { split: { to: 1, over: 2.2, as: 'linear' }, fuse: { to: 1, over: 1, after: 2.2 }, comb: { to: 1, over: 1, after: 3.2 } }, pause: 1.4 } ] },
    { id: 'home2', scene: 'home2', draw: mergeScene, beats: [
      { say: 'and merge pairs rows that share a key.', show: ['lt:hdr', 'lt:row', 'rt:hdr', 'rt:row', 'lt:look:0', 'lt:look:1', 'lt:city:0', 'lt:chdr'], focus: ['lt:row:0', 'lt:row:1', 'lt:look:0', 'lt:look:1', 'lt:city:0'],
        set: { look0: { to: 1, over: 0.8 }, look1: { to: 1, over: 0.8 }, take0: { to: 1, over: 1.2, after: 0.8 } }, pause: 1 },
      { say: 'Watch the key, and you know what each one will do.', show: 'lt:city:1', focus: ['lt:row:0:key', 'lt:row:1:key', 'lt:row:2:key', 'lt:city:1'], set: { take1: { to: 1, over: 1.2 } }, pause: 0.8 } ] },
    { id: 'end', card: true, say: 'Group by and merge: both follow the key.', draw: function (S) { F.look.card(S, ['Follow', 'the key']); } }
  ] });
})();
