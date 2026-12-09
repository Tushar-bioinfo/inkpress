/* v3art — proof film for the art pass on the Fable v3 surfaces and the data table. Not a lesson: each scene proves
   one promise of the new look.
     1. stuff  : five materials told by engraved line, light to dark (pale wood, pale stone, pink cloth, plum leather,
                 violet steel), then three living things in the same marks (a cell, a leaf, a gland in its tissue).
     2. table  : L.table as a printed page sets it: open head under a two-plate rule, hairlines between rows, key
                 tags, quiet missing values, a wash band that slides for 5 s (the H.264 shimmer check) and a row that
                 leaves for its group, leaving a dashed slot.
     3. chi    : a contingency table: stub labels at the left, the totals in a wash, one cell picked out as a key.

   Run (from the repo root): fable check v3art --dir atelier/probe-v3-art -> fable strip v3art --moving --dir atelier/probe-v3-art */
(function () {
  var F = Fable, G = F.geo, K = F.kit;

  /* ---------------------------------------------------------------- NUMBERS */
  var DATA = [['Oslo', 'north', 4.1, 'yes'], ['Rome', 'south', 15.6, 'no'], ['Pune', 'south', 25.2, null], ['Bergen', 'north', 7.9, 'yes'], ['Lima', 'south', NaN, 'no']];
  var FLY = 1;                                           /* the row that flies to its group */
  var GROUP_X = 1040;                                    /* where the south rows gather: beside the table, in the row's own lane */
  var CHI = [[34, 16, 50], [21, 29, 50], [55, 45, 100]]; /* cases and controls by exposure, with the totals */

  /* ---------------------------------------------------------------- 1. SURFACES */
  var PLANK = [[-150, -95], [150, -95], [150, 95], [-150, 95]];
  var ROCK = [[-140, 20], [-100, -80], [-10, -112], [105, -85], [150, 10], [95, 95], [-60, 104]];
  function blob(rx, ry, n, a, b) { return G.ellipse(0, 0, rx, ry, n).map(function (p, i) { return [p[0] * (1 + a * Math.sin(i * 0.7)), p[1] * (1 + b * Math.cos(i * 0.5))]; }); }
  function leafPts() {
    var top = [], bot = [];
    for (var i = 0; i <= 24; i++) { var u = i / 24, x = -190 + 380 * u, h = 92 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.9); top.push([x, -h]); bot.push([x, h]); }
    return { top: top, bot: bot, all: top.concat(bot.reverse().slice(1, -1)) };
  }

  function stuff(S, c) {
    var L = F.look, t = c.now, Y = 290, Y2 = 760;
    c.part('mat:wood', function () {
      L.figure(S, 'wood', { x: 240, y: Y, k: 1 }, function (P) {
        var pl = P(PLANK);
        L.path(S, pl, { fill: { color: 'a1', tone: 0.36 }, stroke: false, smooth: false });
        L.texture(S, pl, 'grain', { angle: 3, knots: [[0.36, 0.46]], color: 'a1', smooth: false });
      });
      L.label(S, 'wood', 240, Y + 150, { size: 44 });
    });
    c.part('mat:stone', function () {
      L.figure(S, 'stone', { x: 600, y: Y, k: 1 }, function (P) {
        var st = P(ROCK);
        L.path(S, st, { fill: { color: 'a2', tone: 0.2 }, stroke: false, smooth: false });
        L.texture(S, st, 'stipple', { color: 'a2', grade: 0.7, smooth: false });
        L.texture(S, st, 'hatch', { color: 'a2', angle: 38, gap: 9, grade: 1, cross: true, smooth: false });   /* the faces turned from the light */
      });
      L.label(S, 'stone', 600, Y + 150, { size: 44 });
    });
    c.part('mat:cloth', function () {
      L.figure(S, 'cloth', { x: 960, y: Y, k: 1 }, function (P) {
        var top = K.wave([[-150, -95], [150, -95]], { amp: 10, len: 150, t: t, speed: 80 }), bot = K.wave([[-150, 95], [150, 95]], { amp: 10, len: 150, t: t, speed: 80 });
        var cl = P(top.concat(bot.reverse()));
        L.path(S, cl, { fill: 'a1', stroke: false, smooth: false });
        L.texture(S, cl, 'weave', { color: 'paper', folds: 2.5, smooth: false });
      });
      L.label(S, 'cloth', 960, Y + 150, { size: 44 });
    });
    c.part('mat:leather', function () {
      L.figure(S, 'leather', { x: 1320, y: Y, k: 1 }, function (P) {
        var ball = P(G.ellipse(0, 0, 115, 115, 64)), seam = [];
        for (var i = 0; i <= 20; i++) { var u = i / 20; seam.push([-30 + 150 * u + 34 * Math.sin(Math.PI * u), -112 + 224 * u - 30 * Math.sin(Math.PI * u)]); }   /* one seam, bowed */
        seam = P(seam);
        L.path(S, ball, { fill: 'mix', stroke: false });
        L.texture(S, ball, 'scuff', { color: 'paper', n: 30, size: 15, w: 2.4, grade: 0.6 });
        L.within(S, ball, function () {
          L.path(S, seam, { color: 'paper', w: 3 });
          L.along(S, seam, { mark: 'tick', pitch: 16, len: 20, w: 3, color: 'paper' });
        });
        L.shine(S, ball, { light: 135, size: 0.15, at: 0.74 });
      });
      L.label(S, 'leather', 1320, Y + 150, { size: 44 });
    });
    c.part('mat:steel', function () {
      L.figure(S, 'steel', { x: 1680, y: Y, k: 1 }, function (P) {
        var sp = P(G.ellipse(0, 0, 115, 115, 64));
        L.path(S, sp, { fill: 'a2', stroke: false });
        L.texture(S, sp, 'contour', { color: 'paper', n: 99, gap: 9, grade: 1 });
        L.shine(S, sp, { light: 315, kind: 'rim', size: 0.14 });
      });
      L.label(S, 'steel', 1680, Y + 150, { size: 44 });
    });
    /* living things, in the same marks: no shine, no scatter */
    c.part('bio:cell', function () {
      L.figure(S, 'cell', { x: 400, y: Y2, k: 1, turn: 5 * Math.sin(t * 0.8) }, function (P) {
        var body = P(blob(215, 150, 64, 0.05, 0.06)), nuc = P(G.ellipse(46, -8, 74, 62, 48)), nl = P(G.ellipse(62, -18, 20, 18, 24));
        L.path(S, body, { fill: { color: 'a2', tone: 0.14 }, stroke: false });
        L.texture(S, body, 'contour', { color: 'a2', n: 3, gap: 8 });                 /* the membrane: lines that follow the edge */
        L.texture(S, body, 'stipple', { color: 'a2', n: 150, size: 1.9 });
        [[-118, -42, 20], [-96, 62, -35], [70, 96, 8]].forEach(function (m) {         /* three mitochondria, hatched across */
          var mt = P(G.ellipse(0, 0, 34, 15, 24).map(function (p) { var a = m[2] * Math.PI / 180; return [m[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), m[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)]; }));
          L.path(S, mt, { fill: 'paper', stroke: false });
          L.path(S, mt, { fill: 'a1', stroke: false });
          L.texture(S, mt, 'hatch', { color: 'paper', angle: 90 - m[2], gap: 8, w: 2.6 });
        });
        L.path(S, nuc, { fill: 'paper', stroke: false });
        L.path(S, nuc, { fill: 'a1', stroke: false });
        L.texture(S, nuc, 'contour', { color: 'paper', n: 2, gap: 9, w: 2.6 });
        L.path(S, nl, { fill: 'a2', stroke: false });
      });
      L.label(S, 'cell', 400, Y2 + 215, { size: 44 });
    });
    c.part('bio:leaf', function () {
      L.figure(S, 'leaf', { x: 960, y: Y2, k: 1, turn: 14 }, function (P) {
        var lf = leafPts(), all = P(lf.all), up = P(lf.top.concat([[190, 0], [-190, 0]])), dn = P(lf.bot.concat([[-190, 0], [190, 0]]));
        L.path(S, all, { fill: 'a2', stroke: false });
        L.within(S, all, function () {
          L.texture(S, up, 'hatch', { color: 'paper', angle: 52 + 14, gap: 15, w: 2.6, grade: 0.5 });      /* the veins of each half */
          L.texture(S, dn, 'hatch', { color: 'paper', angle: -52 + 14, gap: 15, w: 2.6, grade: 0.5 });
          L.path(S, P([[-190, 0], [190, 0]]), { color: 'paper', w: 4.5 });                                  /* the midrib */
        });
        L.path(S, P([[-250, 0], [-186, 0]]), { color: 'a2', w: 7, lint: false });                           /* the stalk */
      });
      L.label(S, 'leaf', 960, Y2 + 215, { size: 44 });
    });
    c.part('bio:gland', function () {
      L.figure(S, 'gland', { x: 1520, y: Y2, k: 1 }, function (P) {
        var bed = P(blob(205, 160, 64, 0.04, 0.05)), ring = P(G.ellipse(0, 0, 112, 104, 56)), lumen = P(blob(40, 36, 32, 0.08, 0.1));
        L.path(S, bed, { fill: { color: 'a1', tone: 0.22 }, stroke: false });
        L.texture(S, bed, 'contour', { color: 'a1', n: 99, gap: 11, w: 2.4, fade: 0 });      /* the fibres of the tissue, round the gland */
        L.path(S, ring, { fill: 'paper', stroke: false });
        L.path(S, ring, { fill: 'a1', stroke: false });
        L.texture(S, ring, 'rays', { color: 'paper', n: 11, from: 0.3, to: 1.02, w: 4 });   /* the walls between its cells */
        L.path(S, lumen, { fill: 'paper', stroke: false });
        for (var i = 0; i < 11; i++) { var a = 6.283 * (i + 0.5) / 11; L.disc(S, P.x + Math.cos(a) * 82, P.y + Math.sin(a) * 76, 12, { color: 'a2' }); }
      });
      L.label(S, 'tissue', 1520, Y2 + 215, { size: 44 });
    });
  }

  /* ---------------------------------------------------------------- 2. THE TABLE */
  function table(S, c) {
    var L = F.look, fly = c.v('fly', 0), band = c.v('band', 0), grouped = c.v('grouped', 0);
    var t = L.table(S, { cols: ['city', 'side', 'temp', 'rain'], rows: DATA, x: 150, y: 190, size: 50, index: true, seed: 'probe' });
    c.part('band', function () {                          /* a wash that slides down the rows: the shimmer check */
      var y = t.rowY[0] + band * t.rowH;
      L.block(S, t.box.x, y + 2, t.box.w, t.rowH - 5, { color: 'a1', tone: 0.24, seed: 'band' });
    });
    c.part('table', function () {
      t.draw({ skip: grouped > 0.5 ? [FLY] : [], each: function (r, k) {
        if (r < 0) return null;
        if (k === 1) return { kind: 'key', color: DATA[r][1] === 'south' ? 'a2' : 'a1' };   /* the group key */
        if (k === 3 && DATA[r][3] == null) return { kind: 'missing' };
        if (k === 2 && DATA[r][2] !== DATA[r][2]) return { kind: 'missing' };              /* NaN */
        return null;
      } });
    });
    c.part('move:ghost', function () { t.row(FLY).draw({ kind: 'ghost' }); });
    c.part('move:flyer', function () {
      var a = t.row(FLY).box, b = { x: GROUP_X, y: a.y, w: a.w, h: a.h }, q = K.tweenBox(a, b, fly, 22);
      t.row(FLY).draw({ dx: q.x - a.x, dy: q.y - a.y, kind: 'wash', color: 'a2', tone: 0.16 });
    });
    c.part('move:group', function () { L.label(S, 'south', GROUP_X + 4, t.row(FLY).box.y - 44, { size: 44, anchor: 'start' }); });
  }

  /* ---------------------------------------------------------------- 3. A CONTINGENCY TABLE */
  function chi(S, c) {
    var L = F.look;
    var t = L.table(S, { cols: ['exposed', 'not', 'total'], rows: CHI, index: ['case', 'control', 'total'], cx: 960, cy: 520, size: 64, colW: 250, seed: 'chi' });
    c.part('chi', function () {
      t.draw({ each: function (r, k) {
        if (r === 0 && k === 0) return { kind: 'key', color: 'a1' };                         /* the cell the test is about */
        if (r >= 0 && k >= 0 && (r === 2 || k === 2)) return { kind: 'wash', color: 'a2', tone: 0.12 };   /* the totals */
        return null;
      } });
    });
    c.part('name', function () { L.eq(S, '\\chi^2', 960, 190, { size: 96 }); });
  }

  function card(lines) { return function (S) { F.look.card(S, lines); }; }

  /* ---------------------------------------------------------------- SHOTS AND BEATS */
  F.film({
    id: 'v3art', name: 'Fable v3 art pass: surfaces and tables', theme: 'riso', voice: 'af_heart',
    allow: ['filmSize', 'noLean', 'tooManyWords'],    /* a specimen sheet: eight names on one page; the cells of an L.table are data */
    shots: [
      { id: 'card', card: true, say: 'Two things, drawn again.', draw: card(['Surfaces', 'tables']) },
      { id: 'stuff', scene: 'stuff', draw: stuff, beats: [
        { say: 'Wood, stone, cloth, leather and steel, each told by its own engraved line.', show: 'mat', focus: 'mat' },
        { say: 'Living things take the same marks: a cell, a leaf, a gland in its tissue.', show: 'bio', focus: 'bio' },
        { say: 'Here they all are together, lit.', focus: ['mat', 'bio'] } ] },
      { id: 'table', scene: 'table', draw: table, beats: [
        { say: 'Here is a small table with keys, and two missing values.', show: 'table', focus: 'table' },
        { say: 'A soft wash slides down the rows, one by one, for five whole seconds.', show: 'band', focus: ['table', 'band'], set: { band: { to: 4, over: 5, as: 'linear' } } },
        { say: 'Now the Rome row flies over to join its group.', hide: 'band', show: 'move', focus: 'move', set: { grouped: { to: 1, as: 'step' }, fly: { to: 1, over: 2.2 } } } ] },
      { id: 'chi', scene: 'chi', draw: chi, beats: [
        { say: 'And a table of counts, with its totals.', show: ['chi', 'name'], focus: ['chi', 'name'] } ] },
      { id: 'end', card: true, say: 'Engraved surfaces, printed tables.', draw: card(['Engraved', 'printed']) }
    ]
  });
})();
