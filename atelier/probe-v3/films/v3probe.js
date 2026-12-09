/* v3probe — proof film for the Fable v3 surfaces (Stream A). Not a lesson: each scene proves one promise.
     1. stuff  : the upgraded Overprint marks. Wood (grain), stone (stipple grit), cloth (pulled hatch), leather (scuffs
                 and a glint), steel (rim and glint), one organic cell (washes, grit, no shine), and a pale wash beside
                 the coarse dot screen that is now only printed when asked (screen: 'dot').
     2. table  : L.table with every cell kind (plain, key, wash, ghost, missing); a wash band that slides for 5 s (the
                 H.264 shimmer check) and a row that leaves for its group along a K.tweenBox path, in its own lane
                 (it never runs over another row: the mid-beat crossing check would fail it), leaving a ghost slot.
     3. rings  : three nested rings turned in 3D with Fable.geo.cam3d. Each ring is one whole stroke; the hub is
                 knocked out of them in paper (inks overprint, only paper hides), and the front runs from splitDepth
                 print again inside the hub: the back half passes behind it, the front half in front. The camera
                 swings for 5 s.

   Run (from the repo root): fable check v3probe --dir atelier/probe-v3 -> fable strip v3probe --moving --dir atelier/probe-v3 */
(function () {
  var F = Fable, G = F.geo, K = F.kit;

  /* ---------------------------------------------------------------- NUMBERS */
  var DATA = [['Oslo', 'north', 4.1, 'yes'], ['Rome', 'south', 15.6, 'no'], ['Pune', 'south', 25.2, null], ['Bergen', 'north', 7.9, 'yes'], ['Lima', 'south', NaN, 'no']];
  var FLY = 1;                                           /* the row that flies to its group */
  var GROUP_X = 1040;                                    /* where the south rows gather: beside the table, in the row's own lane */
  var RINGS = [{ r: 1.0, tilt: ['x', 90], color: 'a2' }, { r: 0.78, tilt: ['y', 90], color: 'a1' }, { r: 0.56, tilt: ['x', 35], color: 'a2' }];

  /* ---------------------------------------------------------------- 1. SURFACES */
  function stuff(S, c) {
    var L = F.look, t = c.now, Y = 300;
    c.part('mat:wood', function () {
      L.figure(S, 'wood', { x: 240, y: Y, k: 1 }, function (P) {
        var pl = P([[-150, -95], [150, -95], [150, 95], [-150, 95]]);
        L.path(S, pl, { fill: 'a1', stroke: false, smooth: false });
        L.texture(S, pl, 'grain', { angle: 4, gap: 22, w: 6, color: 'a2', smooth: false });
        L.shade(S, pl, { light: 135, depth: 0.12, smooth: false });
      });
      L.label(S, 'wood', 240, Y + 150, { size: 44 });
    });
    c.part('mat:stone', function () {
      L.figure(S, 'stone', { x: 600, y: Y, k: 1 }, function (P) {
        var st = P([[-140, 20], [-100, -80], [-10, -112], [105, -85], [150, 10], [95, 95], [-60, 104]]);
        L.path(S, st, { fill: 'a2', stroke: false });
        L.texture(S, st, 'stipple', { n: 80, size: 5, color: 'paper' });
        L.shade(S, st, { light: 135, depth: 0.2, color: 'a1' });
      });
      L.label(S, 'stone', 600, Y + 150, { size: 44 });
    });
    c.part('mat:cloth', function () {
      L.figure(S, 'cloth', { x: 960, y: Y, k: 1 }, function (P) {
        var top = K.wave([[-150, -95], [150, -95]], { amp: 10, len: 150, t: t, speed: 80 }), bot = K.wave([[-150, 95], [150, 95]], { amp: 10, len: 150, t: t, speed: 80 });
        var cl = P(top.concat(bot.reverse()));
        L.path(S, cl, { fill: 'a1', stroke: false, smooth: false });
        L.texture(S, cl, 'hatch', { angle: 90, gap: 20, w: 7, color: 'paper', smooth: false });
      });
      L.label(S, 'cloth', 960, Y + 150, { size: 44 });
    });
    c.part('mat:leather', function () {
      L.figure(S, 'leather', { x: 1320, y: Y, k: 1 }, function (P) {
        var ball = P(G.ellipse(0, 0, 115, 115, 64));
        L.path(S, ball, { fill: 'a1', stroke: false });
        L.texture(S, ball, 'scuff', { n: 26, size: 22, w: 5, color: 'paper' });
        L.shade(S, ball, { light: 135, depth: 0.14 });
        L.shine(S, ball, { light: 135, size: 0.2, at: 0.6 });
      });
      L.label(S, 'leather', 1320, Y + 150, { size: 44 });
    });
    c.part('mat:steel', function () {
      L.figure(S, 'steel', { x: 1680, y: Y, k: 1 }, function (P) {
        var sp = P(G.ellipse(0, 0, 115, 115, 64));
        L.path(S, sp, { fill: 'a2', stroke: false });
        L.shine(S, sp, { light: 135, kind: 'rim', size: 0.2 });
        L.shine(S, sp, { light: 135, size: 0.2, at: 0.55 });
      });
      L.label(S, 'steel', 1680, Y + 150, { size: 44 });
    });
    /* an organic cell: matte, so no shine. Pale washes for the body and the nucleus, grit for the granules */
    c.part('cell', function () {
      L.figure(S, 'cell', { x: 520, y: 760, k: 1, turn: 6 * Math.sin(t * 0.8) }, function (P) {
        var body = P(G.ellipse(0, 0, 250, 170, 64).map(function (p, i) { return [p[0] * (1 + 0.05 * Math.sin(i * 0.7)), p[1] * (1 + 0.06 * Math.cos(i * 0.5))]; }));
        var nuc = P(G.ellipse(40, -10, 92, 76, 48));
        L.path(S, body, { fill: { color: 'a2', tone: 0.2 }, color: 'a2', w: 8, closed: true });
        L.within(S, body, function () { L.texture(S, body, 'stipple', { n: 40, size: 4, color: 'a2' }); });
        L.path(S, nuc, { fill: { color: 'a1', tone: 0.55 }, stroke: false });
        L.texture(S, nuc, 'stipple', { n: 22, size: 4, color: 'a2' });
      });
      L.label(S, 'a cell', 520, 1000, { size: 44 });
    });
    c.part('tone', function () {
      L.block(S, 1060, 640, 280, 180, { color: 'a2', tone: 0.3, seed: 'wsh' });
      L.block(S, 1420, 640, 280, 180, { color: 'a2', tone: 0.3, screen: 'dot', seed: 'dot' });
      L.label(S, 'wash', 1200, 870, { size: 44 });
      L.label(S, 'dots', 1560, 870, { size: 44 });
      L.chip(S, 'pale chip', 1380, 960, { color: 'a1', tone: 0.35, size: 50 });
    });
  }

  /* ---------------------------------------------------------------- 2. THE TABLE */
  function table(S, c) {
    var L = F.look, fly = c.v('fly', 0), band = c.v('band', 0), grouped = c.v('grouped', 0);
    var t = L.table(S, { cols: ['city', 'side', 'temp', 'rain'], rows: DATA, x: 150, y: 190, size: 50, index: true, seed: 'probe' });
    c.part('band', function () {                          /* a wash that slides down the rows: the shimmer check */
      var y = t.rowY[0] + band * t.rowH;
      L.block(S, t.box.x - 1, y + 1.5, t.box.w + 2, t.rowH - 3, { color: 'a1', tone: 0.32, seed: 'band' });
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
      t.row(FLY).draw({ dx: q.x - a.x, dy: q.y - a.y, kind: 'wash', color: 'a2', tone: 0.18 });
    });
    c.part('move:group', function () { L.label(S, 'south', GROUP_X + 4, t.row(FLY).box.y - 44, { size: 44, anchor: 'start' }); });
  }

  /* ---------------------------------------------------------------- 3. RINGS IN 3D */
  function rings(S, c) {
    var L = F.look, yaw = c.v('yaw', -30) + 8 * Math.sin(c.now * 0.9), cam = G.cam3d({ yaw: yaw, pitch: 22, cx: 960, cy: 560, k: 330, persp: 6 });
    function ring(R) {
      var pts = [];
      for (var a = 0; a <= 360; a += 6) pts.push(cam.rot([R.r * Math.cos(a * Math.PI / 180), R.r * Math.sin(a * Math.PI / 180), 0], R.tilt[0], R.tilt[1]));
      var sp = cam.splitDepth(pts, { closed: true });
      sp.whole = pts.slice(0, -1).map(function (p) { var q = cam.project(p); return [q[0], q[1]]; });
      return sp;
    }
    var cut = RINGS.map(ring), HUB = G.ellipse(960, 560, 70, 70, 48);
    function run(pts, i, key, closed) { L.path(S, pts, { color: RINGS[i].color, w: 16, closed: closed, cap: 'butt', wobble: 0, seed: key + i, lint: false }); }
    var order = [1, 0, 2];                                /* the pink ring first: light ink first */
    c.part('rings', function () {
      order.forEach(function (i) { run(cut[i].whole, i, 'rw', true); });                     /* 1. every ring whole: no seam */
      L.path(S, HUB, { fill: 'paper', stroke: false, seed: 'hub' });                          /* 2. the hub, knocked out of them */
      L.path(S, HUB, { fill: { color: 'a2', tone: 0.3 }, stroke: false, seed: 'hub' });
      L.disc(S, 960, 560, 24, { color: 'a2', seed: 'axle' });
      L.within(S, HUB, function () {                                                          /* 3. the front runs, over the hub */
        order.forEach(function (i) { cut[i].front.forEach(function (r, j) { run(r, i, 'rf' + j + ':', false); }); });
      });
    });
    c.part('name', function () { L.label(S, 'three rings, one hub', 960, 120, { size: 50 }); });
  }

  function card(lines) { return function (S) { F.look.card(S, lines); }; }

  /* ---------------------------------------------------------------- SHOTS AND BEATS */
  F.film({
    id: 'v3probe', name: 'Fable v3 surfaces probe', theme: 'riso', voice: 'af_heart',
    allow: ['filmSize', 'noLean'],                    /* no tooManyWords: the cells of an L.table are data, not prose */
    shots: [
      { id: 'card', card: true, say: 'Three things to check in the new kit.', draw: card(['Surfaces', 'tables', 'rings']) },
      { id: 'stuff', scene: 'stuff', draw: stuff, beats: [
        { say: 'Wood, stone, cloth, leather and steel, each printed with its own marks.', show: 'mat', focus: 'mat' },
        { say: 'A living cell stays matte: pale washes, fine grit, and no shine.', show: 'cell', focus: 'cell' },
        { say: 'A pale fill is now a wash. Dots come only when you ask for them.', show: 'tone', focus: 'tone' } ] },
      { id: 'table', scene: 'table', draw: table, beats: [
        { say: 'Here is a small table with keys, and two missing values.', show: 'table', focus: 'table' },
        { say: 'A soft wash slides down the rows, one by one, for five whole seconds.', show: 'band', focus: ['table', 'band'], set: { band: { to: 4, over: 5, as: 'linear' } } },
        { say: 'Now the Rome row flies over to join its group.', hide: 'band', show: 'move', focus: 'move', set: { grouped: { to: 1, as: 'step' }, fly: { to: 1, over: 2.2 } } } ] },
      { id: 'rings', scene: 'rings', draw: rings, beats: [
        { say: 'Three rings nest round one hub.', show: ['rings', 'name'], focus: ['rings', 'name'] },
        { say: 'As the camera swings, each ring passes behind the hub and then in front of it.', set: { yaw: { to: 60, over: 5, as: 'linear' } } } ] },
      { id: 'end', card: true, say: 'Printed marks, clean tables, real depth.', draw: card(['Printed', 'clean', 'deep']) }
    ]
  });
})();
