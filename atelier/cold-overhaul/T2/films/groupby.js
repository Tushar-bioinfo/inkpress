/*
question:  You have five daily sales rows in one table and two shop goals in another — how do group-by and merge reshape them into one answer?
hook:      The key column — a physical interlocking key tooth on the left edge of every row card (pink smooth square tooth for East, violet textured double-notch for West). Neither operation matches by row number; both read the key.
wrong:     Sliding the 2-row GOALS table straight beside the 5-row ORDERS table by row position. Since GOALS is ordered [West, East] and has only 2 rows, Row 0 (East | 2) collides with West | 10 (wrong shop AND one sale against a whole-day goal) while rows 2 to 4 hang over empty air.
toy:       ORDERS (5x2): [{shop:'East', sales:2}, {shop:'West', sales:5}, {shop:'East', sales:4}, {shop:'West', sales:3}, {shop:'East', sales:3}] -> East sum=9 (count=3, mean=3), West sum=8 (count=2, mean=4), total=17. GOALS (2x2): [{shop:'West', goal:10}, {shop:'East', goal:8}]. Merged (2x3): East 9 vs 8 (+1), West 8 vs 10 (-2). Unmatched North=5 in inner vs left join. Duplicate GOALS [East 6, East 8, West 10] -> East fans out 1x2=2, total jumps 17 -> 26 (+9 phantom sales).
picture:   Row cards with physical key teeth on the left and countable unit squares in the cells, sliding along live routing streams and locking teeth in a magnified docking seam.
anatomy:   *key tooth (pink smooth square tenon for East, violet hatched double-notch for West, faint triangle for North), *docking notch (female socket on GOALS cards that receives the matching tenon), *unit-square bar (countable squares showing sales magnitude), goal bar (outlined target bar with tick for easy comparison), routing channel (curved stream tracks sorting or matching by key), seam lens (3.5x magnifier on the locking joint).
medium:    Key-verification streams (L.flow along routing Bezier tracks on c.now): fast across open channels between matching keys, splitting smoothly into two buckets during group-by, crossing without colliding during merge, and forking into two branches when a duplicate key appears.
scales:    wide (full 5-row and 2-row tables across the stage) · close (focused single-bucket packing or wrong-row clash) · micro (L.lens 3.5x view on the physical tenon-and-mortise key seam clicking shut).
chain:     read key -> sort into matching buckets -> fold each bucket's squares into one number -> match leftover keys across tables -> glide goal payload across and lock seam -> compare sales vs goal. Every verb has its own moving card, stream, packing bar, or locking seam in that beat.
doubts:    "Why not just glue the two tables side by side?" (wrong scene tries row-by-row gluing and shows East hitting West plus dangling rows); "What happens to the three East numbers when they fold?" (apply_east packs 2+4+3 squares into 9 while redundant rows fold away); "Can group-by use a different folding rule?" (switch_agg levels the exact same squares into mean=3 and mean=4, flipping the leader); "How does merge find East in row two of GOALS?" (probe_keys shows crossing key streams and lens_dock zooms onto the East tooth clicking into its matching socket); "What if a key has no match?" (joins adds North=5 and compares inner join drop vs left join NULL stub); "What if the lookup table has two rows with the same key?" (breaks clones East=9 into two rows and counts 17->26).
moments:   1. Key teeth sliding out to reveal the shared key shape. 2. Row-by-row merge colliding East with West and leaving 3 dangling gaps. 3. Cards flying along curved tracks into East and West buckets and packing 2+4+3 into 9. 4. Bars levelling smoothly from sum (9 vs 8) to mean (3 vs 4). 5. L.lens showing the East tenon clicking into its female socket as the goal glides over. 6. One East row cloning into two under duplicate keys (+9 phantom sales).
terms:     key (the matching tooth tag on each row), aggregate (folding a bucket of rows into one number), split-apply-combine (group-by's three steps), inner join (drop unmatched rows), left join (keep left rows with NULL).
breaks:    Duplicate key in GOALS (two East rows: 6 and 8) makes East | 9 match twice (1 x 2 = 2), inflating total sales from 17 to 26 (+9 phantom sales).
remember:  Group-by shrinks rows by folding matching keys; merge widens columns by locking matching keys.
*/

(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  // --- Toy data (every derived number computed here) ---
  var ORDERS = [
    { shop: 'East', sales: 2 },
    { shop: 'West', sales: 5 },
    { shop: 'East', sales: 4 },
    { shop: 'West', sales: 3 },
    { shop: 'East', sales: 3 }
  ];

  var GOALS = [
    { shop: 'West', goal: 10 },
    { shop: 'East', goal: 8 }
  ];

  var DUP_GOALS = [
    { shop: 'East', goal: 6 },
    { shop: 'East', goal: 8 },
    { shop: 'West', goal: 10 }
  ];

  var NORTH_ROW = { shop: 'North', sales: 5 };

  function sumSales(rows, shop) {
    return rows.reduce(function (acc, r) {
      return (!shop || r.shop === shop) ? acc + r.sales : acc;
    }, 0);
  }
  function countRows(rows, shop) {
    return rows.reduce(function (acc, r) {
      return (!shop || r.shop === shop) ? acc + 1 : acc;
    }, 0);
  }

  var EAST_ROWS = ORDERS.filter(function (r) { return r.shop === 'East'; });
  var WEST_ROWS = ORDERS.filter(function (r) { return r.shop === 'West'; });
  var EAST_COUNT = countRows(ORDERS, 'East'); // 3
  var WEST_COUNT = countRows(ORDERS, 'West'); // 2
  var EAST_SUM = sumSales(ORDERS, 'East');     // 9
  var WEST_SUM = sumSales(ORDERS, 'West');     // 8
  var EAST_MEAN = EAST_SUM / EAST_COUNT;       // 3
  var WEST_MEAN = WEST_SUM / WEST_COUNT;       // 4
  var TOTAL_SALES = EAST_SUM + WEST_SUM;       // 17

  var EAST_GOAL = GOALS.filter(function (g) { return g.shop === 'East'; })[0].goal; // 8
  var WEST_GOAL = GOALS.filter(function (g) { return g.shop === 'West'; })[0].goal; // 10
  var EAST_DIFF = EAST_SUM - EAST_GOAL;        // +1
  var WEST_DIFF = WEST_SUM - WEST_GOAL;        // -2

  var DUP_EAST_COUNT = DUP_GOALS.filter(function (g) { return g.shop === 'East'; }).length; // 2
  var FANOUT_TOTAL = EAST_SUM * DUP_EAST_COUNT + WEST_SUM; // 26
  var PHANTOM_GAIN = FANOUT_TOTAL - TOTAL_SALES;           // 9

  var ORDERS_N = ORDERS.length; // 5
  var GOALS_N = GOALS.length;   // 2
  var DANGLING_N = ORDERS_N - GOALS_N; // 3
  var MERGED_COLS = 3;

  // --- Custom pure helpers (ADV.md section 5) ---

  function clamp01(t) { return t < 0 ? 0 : (t > 1 ? 1 : t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function shopColor(shop) {
    if (shop === 'East') return 'a1';
    if (shop === 'West') return 'a2';
    return 'soft';
  }

  // Sculptural key tooth polygon in local coordinates around (0, 0).
  // dir = -1 protrudes left (left-edge key); dir = 1 protrudes right (docking tenon).
  function keyToothPts(shop, w, h, dir) {
    var d = dir || -1;
    var hw = w * 0.5, hh = h * 0.5;
    if (shop === 'East') {
      // Smooth wide square tenon
      var s = hw * 0.85, sy = hh * 0.44;
      return [
        [0, -hh],
        [d * s * 0.12, -hh],
        [d * s * 0.12, -sy],
        [d * w, -sy],
        [d * w, sy],
        [d * s * 0.12, sy],
        [d * s * 0.12, hh],
        [0, hh]
      ];
    }
    if (shop === 'West') {
      // Double-stepped notch tooth (two sturdy prongs separated by a central notch)
      var y1 = hh * 0.70, y2 = hh * 0.22;
      return [
        [0, -hh],
        [d * w * 0.30, -hh],
        [d * w * 0.30, -y1],
        [d * w, -y1],
        [d * w, -y2],
        [d * w * 0.46, -y2],
        [d * w * 0.46, y2],
        [d * w, y2],
        [d * w, y1],
        [d * w * 0.30, y1],
        [d * w * 0.30, hh],
        [0, hh]
      ];
    }
    // North: angled triangle tooth (cannot lock into square or double-notch sockets)
    return [
      [0, -hh],
      [d * w * 0.24, -hh],
      [d * w * 0.24, -hh * 0.56],
      [d * w * 0.98, 0],
      [d * w * 0.24, hh * 0.56],
      [d * w * 0.24, hh],
      [0, hh]
    ];
  }

  // Female mortise socket block in local coordinates around (0, 0), receiving tenon from left (-x).
  function socketPlatePts(shop, w, h) {
    var hh = h * 0.5;
    if (shop === 'East') {
      var sy = hh * 0.46;
      return [
        [0, -hh],
        [w, -hh],
        [w, hh],
        [0, hh],
        [0, sy],
        [w * 0.68, sy],
        [w * 0.68, -sy],
        [0, -sy]
      ];
    }
    var y1 = hh * 0.72, y2 = hh * 0.20;
    return [
      [0, -hh],
      [w, -hh],
      [w, hh],
      [0, hh],
      [0, y1],
      [w * 0.66, y1],
      [w * 0.66, y2],
      [0, y2],
      [0, -y2],
      [w * 0.66, -y2],
      [w * 0.66, -y1],
      [0, -y1]
    ];
  }

  // Draws the physical sculptural key tooth as an L.figure (never overlaps card text).
  function drawKeyTooth(S, seed, shop, cx, cy, opts) {
    var L = F.look;
    var o = opts || {};
    var w = o.w || 42, h = o.h || 72, dir = o.dir || -1;
    var k = o.k || 1, turn = o.turn || 0;
    var col = o.color || shopColor(shop);
    return L.figure(S, seed, { x: cx, y: cy, k: k, turn: turn }, function (P) {
      var body = P(keyToothPts(shop, w, h, dir));
      L.path(S, body, { fill: col, w: 0, closed: true, seed: seed + ':b' });
      L.within(S, body, function () {
        if (shop === 'West' && P.k > 0.65) {
          L.texture(S, body, 'hatch', { n: 8, size: P.len(4), angle: 35, color: 'paper' });
        } else if (shop === 'North') {
          L.path(S, P([[dir * w * 0.2, -h * 0.22], [dir * w * 0.7, h * 0.14]]), { color: 'paper', w: P.len(4) });
        }
      });
      L.shade(S, body, { light: 135, depth: 0.18 });
      if (shop === 'East') L.shine(S, body, { light: 135, kind: 'glint' });
    });
  }

  // Draws the female docking mortise socket on GOALS cards during merge & lens zoom.
  function drawDockSocket(S, seed, shop, cx, cy, opts) {
    var L = F.look;
    var o = opts || {};
    var w = o.w || 56, h = o.h || 72;
    var k = o.k || 1, turn = o.turn || 0;
    var col = o.color || shopColor(shop);
    return L.figure(S, seed, { x: cx, y: cy, k: k, turn: turn }, function (P) {
      var body = P(socketPlatePts(shop, w, h));
      L.path(S, body, { fill: col, w: 0, closed: true, seed: seed + ':s' });
      L.within(S, body, function () {
        if (shop === 'West' && P.k > 0.65) {
          L.texture(S, body, 'hatch', { n: 7, size: P.len(3.5), angle: 35, color: 'paper' });
        }
      });
      L.shade(S, body, { light: 135, depth: 0.18 });
      if (shop === 'East') L.shine(S, body, { light: 135, kind: 'glint' });
    });
  }

  // Draws countable unit squares (filled for actual sales, outlined target boxes for goals).
  // Supports fractional count so values morph smoothly (e.g. sum 9 -> mean 3).
  function drawUnitBar(S, seed, x, cy, count, opts) {
    var L = F.look;
    var o = opts || {};
    var s = o.s || 22, gap = o.gap || 5, pitch = s + gap;
    var color = o.color || 'a2';
    var isGoal = o.kind === 'goal';
    var full = Math.floor(count);
    var frac = count - full;
    var totalSlots = Math.ceil(count);
    var boxes = [];
    for (var i = 0; i < totalSlots; i++) {
      var sx = x + i * pitch;
      var sy = cy - s * 0.5;
      var scale = (i < full) ? 1 : clamp01(frac);
      if (scale <= 0.04) continue;
      var curS = s * scale;
      var curX = sx + (s - curS) * 0.5;
      var curY = cy - curS * 0.5;
      if (isGoal) {
        var pts = [
          [curX, curY],
          [curX + curS, curY],
          [curX + curS, curY + curS],
          [curX, curY + curS]
        ];
        L.path(S, pts, { color: color, w: 3, closed: true });
      } else {
        L.block(S, curX, curY, curS, curS, { color: color, seed: seed + ':u' + i });
      }
      boxes.push({ x: curX, y: curY, w: curS, h: curS });
    }
    var endX = x + Math.max(1, totalSlots) * pitch;
    return { x: x, y: cy - s * 0.5, w: endX - x, h: s, r: endX, cy: cy };
  }

  // Draws a clean paper row card with modular zones:
  //   - left sculptural key tooth (outside text zone)
  //   - shop label on clean paper
  //   - optional unit squares + numeral on clean paper
  //   - optional right goal squares + numeral on clean paper
  //   - quiet bottom baseline rail well clear (>= 24 px) of text
  function drawRowRail(S, x, y, w, h, color) {
    F.look.line(S, x, y + h, x + w, y + h, { color: color || 'soft', w: 'thin' });
  }

  // Smooth cubic S-curve between (x0, y0) and (x1, y1) for key routing & merge tracks.
  function routeTrack(x0, y0, x1, y1, steps, bendY) {
    var n = steps || 36;
    var by = bendY || 0;
    var cx1 = lerp(x0, x1, 0.45), cy1 = y0 + by;
    var cx2 = lerp(x0, x1, 0.55), cy2 = y1 + by;
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      var x = u * u * u * x0 + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * x1;
      var y = u * u * u * y0 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y1;
      pts.push([x, y]);
    }
    return pts;
  }

  // Draws an L.lens magnifying the physical tenon-and-socket key seam (zero text inside lens).
  function drawSeamLens(S, cfg) {
    var L = F.look;
    var r = cfg.r || 58, R = cfg.R || 195;
    var at = cfg.at, to = cfg.to;
    var shop = cfg.shop || 'East';
    var dock = clamp01(cfg.dock || 0);
    var gap = lerp(52, 2, dock);
    var ax = at[0], ay = at[1];
    return L.lens(S, { at: at, r: r, to: to, R: R }, function (Z) {
      var leftOriginX = ax - 20;
      var rightOriginX = ax + lerp(28, -22, dock);
      var streamPts = [[ax - r, ay], [ax + r, ay]];
      L.flow(S, [streamPts], { via: Z, t: cfg.now || 0, speed: 90, w: 4, dash: 0.28, every: 0.85 });

      var tLocal = keyToothPts(shop, 42, 68, 1);
      var tPts = tLocal.map(function (p) { return [leftOriginX + p[0], ay + p[1]]; });
      var tMapped = Z(tPts);
      L.path(S, tMapped, { fill: shopColor(shop), w: 0, closed: true, seed: cfg.seed + ':lt' });
      L.shade(S, tMapped, { light: 135, depth: 0.18 });
      if (shop === 'East') L.shine(S, tMapped, { light: 135, kind: 'glint' });

      if (cfg.hasSocket !== false) {
        var sLocal = socketPlatePts(shop, 64, 68);
        var sPts = sLocal.map(function (p) { return [rightOriginX + p[0], ay + p[1]]; });
        var sMapped = Z(sPts);
        L.path(S, sMapped, { fill: 'a2', w: 0, closed: true, seed: cfg.seed + ':ls' });
        L.shade(S, sMapped, { light: 135, depth: 0.18 });
      } else {
        // Unmatched North: dashed empty air markers on the right side
        L.line(S, Z([[ax + 24, ay - 26]])[0][0], Z([[ax + 24, ay - 26]])[0][1],
                  Z([[ax + 24, ay + 26]])[0][0], Z([[ax + 24, ay + 26]])[0][1],
                  { color: 'soft', w: 'guide', dash: true });
      }
    });
  }

  // --- Scene 0: Title card ---
  function sCard(S) {
    F.look.card(S, ['Group-by', 'and merge']);
  }

  // --- Scene 1: Tables & the key hook ---
  function sTables(S, c) {
    var L = F.look;
    var toothOut = c.v('toothOut', 0);
    var ordX = 240, ordY0 = 230, rowH = 126;
    var goalX = 1180, goalY0 = 330;

    c.part('ord:tooth', function () {
      var slideOff = lerp(0, -34, toothOut);
      ORDERS.forEach(function (r, i) {
        var cy = ordY0 + i * rowH + 44;
        drawKeyTooth(S, 'tOrdT:' + i, r.shop, ordX + slideOff, cy, { w: 40, h: 68, dir: -1 });
      });
    });

    c.part('ord:key', function () {
      L.label(S, 'ORDERS', ordX + 160, ordY0 - 70, { size: 44, color: 'soft', anchor: 'middle' });
      ORDERS.forEach(function (r, i) {
        var y = ordY0 + i * rowH;
        var cy = y + 44;
        L.label(S, r.shop.toUpperCase(), ordX + 28, cy, { size: 46, color: shopColor(r.shop), anchor: 'start' });
        drawRowRail(S, ordX + 12, y, 520, 92, 'soft');
      });
    });

    c.part('ord:val', function () {
      ORDERS.forEach(function (r, i) {
        var cy = ordY0 + i * rowH + 44;
        drawUnitBar(S, 'tOrdU:' + i, ordX + 205, cy, r.sales, { s: 24, gap: 6, color: shopColor(r.shop) });
        L.num(S, fmt(r.sales, 0), ordX + 495, cy, { size: 52, color: 'a2', anchor: 'end' });
      });
    });

    c.part('goal', function () {
      var slideOff = lerp(0, -34, toothOut);
      L.label(S, 'GOALS', goalX + 240, goalY0 - 70, { size: 44, color: 'soft', anchor: 'middle' });
      GOALS.forEach(function (g, i) {
        var y = goalY0 + i * (rowH + 30);
        var cy = y + 44;
        drawKeyTooth(S, 'tGoalT:' + i, g.shop, goalX + slideOff, cy, { w: 40, h: 68, dir: -1 });
        L.label(S, g.shop.toUpperCase(), goalX + 28, cy, { size: 46, color: shopColor(g.shop), anchor: 'start' });
        drawUnitBar(S, 'tGoalU:' + i, goalX + 195, cy, g.goal, { s: 20, gap: 5, color: shopColor(g.shop), kind: 'goal' });
        L.num(S, fmt(g.goal, 0), goalX + 520, cy, { size: 52, color: 'a2', anchor: 'end' });
        drawRowRail(S, goalX + 12, y, 525, 92, 'soft');
      });
    });

    c.part('termKey', function () {
      L.term(S, 'key', 960, 910, { size: 56 });
      L.arrow(S, 875, 910, ordX - 58, ordY0 + 4 * rowH + 54, { color: 'a1', bend: -0.25, w: 'data' });
      L.arrow(S, 1045, 910, goalX - 54, goalY0 + (rowH + 30) + 44, { color: 'a1', bend: 0.14, w: 'data' });
    });
  }

  // --- Scene 2: Sensible wrong guess (glue by row number) ---
  function sWrong(S, c) {
    var L = F.look;
    var slide = c.v('slide', 0);
    var clash = c.v('clash', 0);
    var ordX = 240, y0 = 230, rowH = 128;
    var goalStartX = 1140, goalEndX = 785;
    var gx = lerp(goalStartX, goalEndX, slide);

    ORDERS.forEach(function (r, i) {
      c.part('wOrd:' + i, function () {
        var y = y0 + i * rowH, cy = y + 44;
        drawKeyTooth(S, 'wOrdT:' + i, r.shop, ordX, cy, { w: 38, h: 66, dir: -1 });
        L.label(S, r.shop.toUpperCase(), ordX + 26, cy, { size: 46, color: shopColor(r.shop), anchor: 'start' });
        drawUnitBar(S, 'wOrdU:' + i, ordX + 185, cy, r.sales, { s: 22, gap: 5, color: shopColor(r.shop) });
        L.num(S, fmt(r.sales, 0), ordX + 435, cy, { size: 50, color: 'a2', anchor: 'end' });
        drawRowRail(S, ordX + 12, y, 445, 92, 'soft');
      });
    });

    GOALS.forEach(function (g, i) {
      c.part('wGoal:' + i, function () {
        var y = y0 + i * rowH, cy = y + 44;
        var clashDx = (i === 0) ? lerp(0, -14, clash) : 0;
        drawKeyTooth(S, 'wGoalT:' + i, g.shop, gx + clashDx, cy, { w: 38, h: 66, dir: -1 });
        L.label(S, g.shop.toUpperCase(), gx + 28, cy, { size: 46, color: shopColor(g.shop), anchor: 'start' });
        drawUnitBar(S, 'wGoalU:' + i, gx + 185, cy, g.goal, { s: 20, gap: 5, color: shopColor(g.shop), kind: 'goal' });
        L.num(S, fmt(g.goal, 0), gx + 515, cy, { size: 50, color: 'a2', anchor: 'end' });
        drawRowRail(S, gx + 12, y, 520, 92, (i === 0 && clash > 0.3 && slide > 0.75) ? 'a1' : 'soft');
        if (i === 0 && clash > 0.25 && slide > 0.75) {
          // Physical clash bolt between misaligned East tooth and West tooth on row 0
          L.line(S, ordX + 472, cy - 26, gx - 42, cy + 26, { color: 'a1', w: 'data' });
          L.line(S, ordX + 472, cy + 26, gx - 42, cy - 26, { color: 'a1', w: 'data' });
        }
      });
    });

    c.part('wBlank', function () {
      for (var k = GOALS_N; k < ORDERS_N; k++) {
        var y = y0 + k * rowH, cy = y + 44;
        L.path(S, [
          [goalEndX + 16, y + 6],
          [goalEndX + 520, y + 6],
          [goalEndX + 520, y + 84],
          [goalEndX + 16, y + 84]
        ], { color: 'soft', w: 'guide', dash: true, closed: true });
        L.label(S, 'EMPTY', goalEndX + 268, cy, { size: 44, color: 'soft', anchor: 'middle' });
      }
    });
  }

  // --- Scene 3: Group-by (split -> apply -> combine) ---
  function sGroupby(S, c) {
    var L = F.look, K = Fable.kit;
    var splitE = c.v('splitE', 0);
    var splitW = c.v('splitW', 0);
    var packE = c.v('packE', 0);
    var packW = c.v('packW', 0);
    var combine = c.v('combine', 0);

    var srcX = 120, srcY0 = 200, srcStep = 135;
    var eDestX = 1120, eDestY0 = 150, eStep = 108;
    var wDestX = 1120, wDestY0 = 640, wStep = 114;

    // Combined summary coordinates (compact 2-row table centered on stage)
    var combX = 580, combEY = 330, combWY = 490;

    // Precompute source coordinates per East and West row index
    var eastIndices = [0, 2, 4];
    var westIndices = [1, 3];

    var eastTracks = eastIndices.map(function (origIdx, k) {
      return routeTrack(srcX + 565, srcY0 + origIdx * srcStep + 42, eDestX - 65, eDestY0 + k * eStep + 42, 32);
    });
    var westTracks = westIndices.map(function (origIdx, k) {
      return routeTrack(srcX + 565, srcY0 + origIdx * srcStep + 42, wDestX - 65, wDestY0 + k * wStep + 42, 32);
    });

    c.part('gbFlow', function () {
      L.flow(S, eastTracks, { t: c.now, speed: 250, w: 5, dash: 0.24, every: 0.8 });
      L.flow(S, westTracks, { t: c.now, speed: 250, w: 5, dash: 0.24, every: 0.8 });
      L.label(S, 'EAST', eDestX + 180, eDestY0 - 60, { size: 44, color: 'a1', anchor: 'middle' });
      L.label(S, 'WEST', wDestX + 180, wDestY0 - 60, { size: 44, color: 'a2', anchor: 'middle' });
    });

    c.part('gbCard:e', function () {
      eastIndices.forEach(function (origIdx, k) {
        var p0 = [srcX, srcY0 + origIdx * srcStep];
        var p1 = [eDestX, eDestY0 + k * eStep];
        var pos = K.onCurve(routeTrack(p0[0], p0[1], p1[0], p1[1], 32), splitE, true);
        var x = lerp(pos.x, combX, combine);
        var packedY = lerp(pos.y, eDestY0 + eStep, clamp01(packE));
        var y = lerp(packedY, combEY, combine);

        if (k === 0) {
          // Hero East row receives the 4 and 3 blocks sequentially while counting up 2 -> 9
          var curCount = lerp(EAST_ROWS[0].sales, EAST_SUM, clamp01(packE));
          var cy = y + 42;
          drawKeyTooth(S, 'gbET:' + k, 'East', x, cy, { w: 38, h: 64, dir: -1 });
          L.label(S, 'EAST', x + 26, cy, { size: 44, color: 'a1', anchor: 'start' });
          drawUnitBar(S, 'gbEU:' + k, x + 175, cy, curCount, { s: 24, gap: 6, color: 'a1' });
          L.num(S, fmt(Math.round(curCount), 0), x + 495, cy, { size: 52, color: 'a2', anchor: 'end' });
          drawRowRail(S, x + 12, y, 505, 88, 'a1');
        } else {
          // Rows 1 & 2 fly into hero row 0 (centered at eDestY0 + eStep) and vanish once packed
          if (packE >= 0.96 || combine > 0.05) return;
          var tPack = clamp01(packE * 1.2);
          var fx = lerp(x, eDestX + 60, tPack);
          var fy = lerp(pos.y, eDestY0 + eStep, tPack);
          var alpha = clamp01(1 - tPack * 1.25);
          if (alpha <= 0.04) return;
          c.dim(alpha, function () {
            var cy = fy + 42;
            drawKeyTooth(S, 'gbET:' + k, 'East', fx, cy, { w: 38, h: 64, dir: -1 });
            L.label(S, 'EAST', fx + 26, cy, { size: 44, color: 'a1', anchor: 'start' });
            drawUnitBar(S, 'gbEU:' + k, fx + 175, cy, EAST_ROWS[k].sales, { s: 24, gap: 6, color: 'a1' });
            L.num(S, fmt(EAST_ROWS[k].sales, 0), fx + 495, cy, { size: 52, color: 'a2', anchor: 'end' });
            drawRowRail(S, fx + 12, fy, 505, 88, 'soft');
          });
        }
      });
    });

    c.part('gbCard:w', function () {
      westIndices.forEach(function (origIdx, k) {
        var p0 = [srcX, srcY0 + origIdx * srcStep];
        var p1 = [wDestX, wDestY0 + k * wStep];
        var pos = K.onCurve(routeTrack(p0[0], p0[1], p1[0], p1[1], 32), splitW, true);
        var x = lerp(pos.x, combX, combine);
        var y = lerp(pos.y, combWY, combine);

        if (k === 0) {
          var curCount = lerp(WEST_ROWS[0].sales, WEST_SUM, clamp01(packW));
          var cy = y + 42;
          drawKeyTooth(S, 'gbWT:' + k, 'West', x, cy, { w: 38, h: 64, dir: -1 });
          L.label(S, 'WEST', x + 26, cy, { size: 44, color: 'a2', anchor: 'start' });
          drawUnitBar(S, 'gbWU:' + k, x + 175, cy, curCount, { s: 24, gap: 6, color: 'a2' });
          L.num(S, fmt(Math.round(curCount), 0), x + 495, cy, { size: 52, color: 'a2', anchor: 'end' });
          drawRowRail(S, x + 12, y, 505, 88, 'a2');
        } else {
          if (packW >= 0.96 || combine > 0.05) return;
          var tPack = clamp01(packW * 1.2);
          var fx = lerp(x, wDestX + 120, tPack);
          var fy = lerp(y, wDestY0, tPack);
          var alpha = clamp01(1 - tPack * 1.25);
          if (alpha <= 0.04) return;
          c.dim(alpha, function () {
            var cy = fy + 42;
            drawKeyTooth(S, 'gbWT:' + k, 'West', fx, cy, { w: 38, h: 64, dir: -1 });
            L.label(S, 'WEST', fx + 26, cy, { size: 44, color: 'a2', anchor: 'start' });
            drawUnitBar(S, 'gbWU:' + k, fx + 175, cy, WEST_ROWS[k].sales, { s: 24, gap: 6, color: 'a2' });
            L.num(S, fmt(WEST_ROWS[k].sales, 0), fx + 495, cy, { size: 52, color: 'a2', anchor: 'end' });
            drawRowRail(S, fx + 12, fy, 505, 88, 'soft');
          });
        }
      });
    });

    c.part('termAgg', function () {
      L.term(S, 'aggregate', wDestX + 240, wDestY0 + 185, { size: 54 });
    });

    c.part('gbShape', function () {
      L.brace(S, combX + 545, combEY + 8, combX + 545, combWY + 82, { side: 1, depth: 32, label: fmt(GOALS_N, 0) + ' ROWS', size: 46 });
    });

    c.part('termSAC', function () {
      L.term(S, 'split-apply-combine', combX + 260, combWY + 215, { size: 54 });
    });
  }

  // --- Scene 4: Switch aggregate (sum -> mean) ---
  function sAggChange(S, c) {
    var L = F.look;
    var mode = c.v('mode', 0); // 0 = sum, 1 = mean
    var eVal = lerp(EAST_SUM, EAST_MEAN, mode);
    var wVal = lerp(WEST_SUM, WEST_MEAN, mode);
    var ruleWord = (mode < 0.5) ? 'SUM' : 'MEAN';

    var x = 520, ey = 335, wy = 520;

    c.part('aggEast', function () {
      L.label(S, ruleWord, x + 400, 240, { size: 60, color: 'soft', anchor: 'middle' });
      var cy = ey + 48;
      drawKeyTooth(S, 'agET', 'East', x, cy, { w: 46, h: 78, dir: -1 });
      L.label(S, 'EAST', x + 36, cy, { size: 50, color: 'a1', anchor: 'start' });
      drawUnitBar(S, 'agEU', x + 220, cy, eVal, { s: 32, gap: 8, color: 'a1' });
      L.num(S, fmt(Math.round(eVal), 0), x + 760, cy, { size: 68, color: (mode < 0.5) ? 'a1' : 'a2', anchor: 'end' });
      drawRowRail(S, x + 16, ey, 780, 102, 'a1');
    });

    c.part('aggWest', function () {
      var cy = wy + 48;
      drawKeyTooth(S, 'agWT', 'West', x, cy, { w: 46, h: 78, dir: -1 });
      L.label(S, 'WEST', x + 36, cy, { size: 50, color: 'a2', anchor: 'start' });
      drawUnitBar(S, 'agWU', x + 220, cy, wVal, { s: 32, gap: 8, color: 'a2' });
      L.num(S, fmt(Math.round(wVal), 0), x + 760, cy, { size: 68, color: 'a2', anchor: 'end' });
      drawRowRail(S, x + 16, wy, 780, 102, 'a2');
    });

    c.part('aggWin', function () {
      L.mark(S, { x: x + 685, y: wy + 2, w: 112, h: 92 }, { pad: 6 });
      L.tag(S, 'lead', x + 890, wy + 48);
    });
  }

  // --- Scene 5: Merge by key + L.lens docking seam ---
  function sMerge(S, c) {
    var L = F.look;
    var probe = c.v('probe', 0);
    var dock = c.v('dock', 0);

    var leftX = 140, rightStartX = 1230, rightEndX = 724;
    var rowY = [590, 760]; // lower band leaves top sky open for the L.lens magnifier

    // Non-overlapping trajectories: East docks first (0..0.62), West bows down cleanly after (0.45..1.0)
    var eDock = clamp01(dock / 0.62);
    var wDock = clamp01((dock - 0.45) / 0.55);

    var eTrack = routeTrack(leftX + 575, rowY[0] + 44, rightStartX - 85, rowY[1] + 44, 32);
    var wTrack = routeTrack(leftX + 575, rowY[1] + 44, rightStartX - 85, rowY[0] + 44, 32);

    var seamAt = [leftX + 535, rowY[0] + 44];

    c.part('mStream', function () {
      var eShowLen = Math.max(2, Math.floor(eTrack.length * clamp01(0.15 + 0.85 * probe)));
      var wShowLen = Math.max(2, Math.floor(wTrack.length * clamp01(0.15 + 0.85 * probe)));
      L.flow(S, [eTrack.slice(0, eShowLen), wTrack.slice(0, wShowLen)], { t: c.now, speed: 240, w: 5, dash: 0.24, every: 0.8 });
    });

    c.part('mLeft', function () {
      var rows = [
        { shop: 'East', sales: EAST_SUM },
        { shop: 'West', sales: WEST_SUM }
      ];
      rows.forEach(function (r, i) {
        var y = rowY[i], cy = y + 44;
        drawKeyTooth(S, 'mLT:' + i, r.shop, leftX, cy, { w: 38, h: 66, dir: -1 });
        L.label(S, r.shop.toUpperCase(), leftX + 26, cy, { size: 46, color: shopColor(r.shop), anchor: 'start' });
        drawUnitBar(S, 'mLU:' + i, leftX + 170, cy, r.sales, { s: 22, gap: 5, color: shopColor(r.shop) });
        L.num(S, fmt(r.sales, 0), leftX + 460, cy, { size: 52, color: 'a2', anchor: 'end' });
        // Right-side docking tenon that locks into GOALS socket
        drawKeyTooth(S, 'mLR:' + i, r.shop, leftX + 515, cy, { w: 42, h: 64, dir: 1 });
        drawRowRail(S, leftX + 12, y, 470, 92, shopColor(r.shop));
      });
    });

    c.part('mRight', function () {
      // GOALS[0] = West 10 (starts at rowY[0], arcs down to rowY[1])
      // GOALS[1] = East 8 (starts at rowY[1], glides up-left to rowY[0])
      var targets = [
        { g: GOALS[0], y0: rowY[0], y1: rowY[1], t: wDock, arcSign: 1 },
        { g: GOALS[1], y0: rowY[1], y1: rowY[0], t: eDock, arcSign: 0 }
      ];
      targets.forEach(function (item, idx) {
        var x = lerp(rightStartX, rightEndX, item.t);
        var y = lerp(item.y0, item.y1, item.t) + item.arcSign * Math.sin(Math.PI * item.t) * 115;
        var cy = y + 44;
        var dropAlpha = clamp01(1 - item.t * 3.8);
        drawDockSocket(S, 'mRS:' + idx, item.g.shop, x - 65, cy, { w: 64, h: 66 });
        if (dropAlpha > 0.05) {
          c.dim(dropAlpha, function () {
            L.label(S, item.g.shop.toUpperCase(), x + 28, cy, { size: 44, color: shopColor(item.g.shop), anchor: 'start' });
          });
        }
        var payloadShift = lerp(0, -145, clamp01((item.t - 0.28) / 0.72));
        drawUnitBar(S, 'mRU:' + idx, x + 175 + payloadShift, cy, item.g.goal, { s: 20, gap: 5, color: shopColor(item.g.shop), kind: 'goal' });
        L.num(S, fmt(item.g.goal, 0), x + 500 + payloadShift, cy, { size: 52, color: 'a2', anchor: 'end' });
        drawRowRail(S, x + 14, y, 500 + payloadShift, 92, shopColor(item.g.shop));
      });
    });

    c.part('mLens', function () {
      drawSeamLens(S, {
        seed: 'mSeamL',
        shop: 'East',
        at: [seamAt[0], seamAt[1]],
        r: 50,
        to: [960, 240],
        R: 190,
        dock: eDock,
        now: c.now,
        hasSocket: true
      });
    });

    // Clean 2x3 merged output table (with explicit diff bars on lean)
    var joined = [
      { shop: 'East', sales: EAST_SUM, goal: EAST_GOAL, diff: EAST_DIFF, diffText: '+' + fmt(EAST_DIFF, 0) },
      { shop: 'West', sales: WEST_SUM, goal: WEST_GOAL, diff: WEST_DIFF, diffText: fmt(WEST_DIFF, 0) }
    ];
    joined.forEach(function (j, i) {
      c.part('mJoined:' + i, function () {
        var x = 230, y = 260 + i * 210, cy = y + 48;
        drawKeyTooth(S, 'mJT:' + i, j.shop, x, cy, { w: 42, h: 72, dir: -1 });
        L.label(S, j.shop.toUpperCase(), x + 32, cy, { size: 48, color: shopColor(j.shop), anchor: 'start' });

        drawUnitBar(S, 'mJS:' + i, x + 210, cy, j.sales, { s: 24, gap: 6, color: shopColor(j.shop) });
        L.num(S, fmt(j.sales, 0), x + 540, cy, { size: 56, color: 'a2', anchor: 'end' });

        drawUnitBar(S, 'mJG:' + i, x + 620, cy, j.goal, { s: 22, gap: 6, color: shopColor(j.shop), kind: 'goal' });
        L.num(S, fmt(j.goal, 0), x + 975, cy, { size: 56, color: 'a2', anchor: 'end' });

        L.num(S, j.diffText, x + 1185, cy, { size: 64, color: (j.diff >= 0) ? 'a1' : 'a2', anchor: 'end' });
        drawRowRail(S, x + 14, y, 1210, 102, shopColor(j.shop));
      });
    });
  }

  // --- Scene 6: Formula / formal code recipe + shape summary ---
  function sFormula(S, c) {
    var L = F.look;
    var pulseShape = c.v('pulseShape', 0);

    var items = ['orders', 'groupby(shop)', 'sum()', 'merge(goals)'];
    var row = L.row(S, items, 960, 560, { size: 68, maxW: 1680, color: 'a2' });

    row.forEach(function (it, k) {
      c.part('chip:' + k, function () {
        it.draw({ color: (k === 1 || k === 3) ? 'a1' : 'a2' });
      });
    });

    // Miniature visual twins placed cleanly above each chip inside one twin:k part
    c.part('twin:0', function () {
      var bx = row[0].box.cx, by = 290;
      L.cells(S, bx - 60, by - 95, 2, 5, 32, { gap: 8, color: 'a2', fill: function (cc, rr) {
        return { color: (rr % 2 === 0) ? 'a1' : 'a2' };
      } });
      L.label(S, fmt(ORDERS_N, 0) + ' x ' + fmt(GOALS_N, 0), bx, by + 130, { size: 46, color: 'a2', anchor: 'middle', caps: false });
    });

    c.part('twin:1', function () {
      var bx = row[1].box.cx, by = 290;
      drawKeyTooth(S, 'fT1e', 'East', bx - 50, by - 40, { w: 48, h: 66, dir: 1 });
      drawKeyTooth(S, 'fT1w', 'West', bx - 50, by + 48, { w: 48, h: 66, dir: 1 });
      L.label(S, 'BY KEY', bx + 48, by, { size: 44, color: 'a1', anchor: 'start' });
    });

    c.part('twin:2', function () {
      var bx = row[2].box.cx, by = 290;
      L.cells(S, bx - 50, by - 40, 2, 2, 36, { gap: 8, color: 'a2', fill: function (cc, rr) {
        return { color: (rr === 0) ? 'a1' : 'a2' };
      } });
      L.label(S, fmt(GOALS_N, 0) + ' x ' + fmt(GOALS_N, 0), bx, by + 100, { size: 46, color: 'a2', anchor: 'middle', caps: false });
    });

    c.part('twin:3', function () {
      var bx = row[3].box.cx, by = 290;
      L.cells(S, bx - 68, by - 40, 3, 2, 36, { gap: 8, color: 'a2', fill: function (cc, rr) {
        if (cc === 2) return { color: 'a1', tone: 0.45 };
        return { color: (rr === 0) ? 'a1' : 'a2' };
      } });
      L.label(S, fmt(GOALS_N, 0) + ' x ' + fmt(MERGED_COLS, 0), bx, by + 100, { size: 46, color: 'a1', anchor: 'middle', caps: false });
    });

    c.part('shapeSummary', function () {
      var cy = 500;
      // Left 5x2 block -> Middle 2x2 block -> Right 2x3 block
      var x0 = 330, x1 = 910, x2 = 1480;
      var s = 40, gap = 8;
      L.cells(S, x0 - 45, cy - 115, 2, 5, s, { gap: gap, fill: function (cc, rr) {
        return { color: (rr % 2 === 0) ? 'a1' : 'a2' };
      } });
      L.label(S, 'GROUP-BY', (x0 + x1) * 0.5, cy - 110, { size: 46, color: 'a1', anchor: 'middle' });
      L.arrow(S, x0 + 95, cy, lerp(x0 + 130, x1 - 95, pulseShape), cy, { color: 'a1', w: 'data' });

      L.cells(S, x1 - 45, cy - 45, 2, 2, s, { gap: gap, fill: function (cc, rr) {
        return { color: (rr === 0) ? 'a1' : 'a2' };
      } });
      L.label(S, 'MERGE', (x1 + x2) * 0.5, cy - 110, { size: 46, color: 'a2', anchor: 'middle' });
      L.arrow(S, x1 + 95, cy, lerp(x1 + 130, x2 - 125, pulseShape), cy, { color: 'a2', w: 'data' });

      L.cells(S, x2 - 70, cy - 45, 3, 2, s, { gap: gap, fill: function (cc, rr) {
        return { color: (cc === 2) ? 'a1' : 'a2' };
      } });
    });
  }

  // --- Scene 7: Unmatched key (inner join vs left join) ---
  function sJoins(S, c) {
    var L = F.look;
    var jLock = c.v('jLock', 0);
    var jProbe = c.v('jProbe', 0);
    var jMode = c.v('jMode', 0); // 0 = probing, 1 = inner (North dropped), 2 = left (North + NULL)

    var leftX = 140, rightStartX = 1230, rightLockX = 724;
    var ys = [190, 340, 490];
    var leftRows = [
      { shop: 'East', sales: EAST_SUM },
      { shop: 'West', sales: WEST_SUM },
      NORTH_ROW
    ];

    var northAlpha = clamp01(1 - clamp01(jMode) + clamp01(jMode - 1));
    var eLock = clamp01(jLock / 0.62);
    var wLock = clamp01((jLock - 0.45) / 0.55);

    var eCurRightX = lerp(rightStartX - 75, rightLockX - 75, eLock);
    var eCurRightY = lerp(ys[1], ys[0], eLock);
    var wCurRightX = lerp(rightStartX - 75, rightLockX - 75, wLock);
    var wCurRightY = lerp(ys[0], ys[1], wLock);

    c.part('jFlow', function () {
      var lines = [];
      if (eCurRightX > leftX + 585) lines.push(routeTrack(leftX + 575, ys[0] + 44, eCurRightX, eCurRightY + 44, 24));
      if (wCurRightX > leftX + 585) lines.push(routeTrack(leftX + 575, ys[1] + 44, wCurRightX, wCurRightY + 44, 24));
      lines.push(routeTrack(leftX + 575, ys[2] + 44, leftX + 575 + 290 * clamp01(0.25 + 0.75 * jProbe), ys[2] + 44, 0));
      L.flow(S, lines, { t: c.now, speed: 220, w: 5, dash: 0.24, every: 0.85 });
    });

    leftRows.forEach(function (r, i) {
      c.part('jLeft:' + i, function () {
        var y = ys[i], cy = y + 44;
        var a = (i === 2) ? northAlpha : 1;
        if (a <= 0.04) return;
        c.dim(a, function () {
          drawKeyTooth(S, 'jLT:' + i, r.shop, leftX, cy, { w: 38, h: 64, dir: -1 });
          L.label(S, r.shop.toUpperCase(), leftX + 26, cy, { size: 44, color: shopColor(r.shop), anchor: 'start' });
          drawUnitBar(S, 'jLU:' + i, leftX + 185, cy, r.sales, { s: 20, gap: 5, color: shopColor(r.shop) });
          L.num(S, fmt(r.sales, 0), leftX + 460, cy, { size: 50, color: 'a2', anchor: 'end' });
          drawKeyTooth(S, 'jLR:' + i, r.shop, leftX + 515, cy, { w: 42, h: 62, dir: 1 });
          drawRowRail(S, leftX + 12, y, 465, 90, shopColor(r.shop));
        });
      });
    });

    c.part('jRight', function () {
      var targets = [
        { g: GOALS[0], y0: ys[0], y1: ys[1], t: wLock },
        { g: GOALS[1], y0: ys[1], y1: ys[0], t: eLock }
      ];
      targets.forEach(function (it, idx) {
        var x = lerp(rightStartX, rightLockX, it.t);
        var y = lerp(it.y0, it.y1, it.t);
        var cy = y + 44;
        drawDockSocket(S, 'jRS:' + idx, it.g.shop, x - 65, cy, { w: 64, h: 64 });
        var shift = lerp(0, -145, it.t);
        if (it.t < 0.85) {
          c.dim(clamp01(1 - it.t * 1.4), function () {
            L.label(S, it.g.shop.toUpperCase(), x + 28, cy, { size: 44, color: shopColor(it.g.shop), anchor: 'start' });
          });
        }
        drawUnitBar(S, 'jRU:' + idx, x + 175 + shift, cy, it.g.goal, { s: 20, gap: 5, color: shopColor(it.g.shop), kind: 'goal' });
        L.num(S, fmt(it.g.goal, 0), x + 500 + shift, cy, { size: 50, color: 'a2', anchor: 'end' });
        drawRowRail(S, x + 14, y, 500 + shift, 90, shopColor(it.g.shop));
      });
    });

    c.part('jLens', function () {
      drawSeamLens(S, {
        seed: 'jSeamL',
        shop: 'North',
        at: [leftX + 565, ys[2] + 44],
        r: 48,
        to: [1160, 720],
        R: 185,
        dock: 0.25 * jProbe,
        now: c.now,
        hasSocket: false
      });
    });

    c.part('jNull', function () {
      if (jMode < 1.2) return;
      var x = rightLockX, y = ys[2], cy = y + 44;
      L.path(S, [
        [x + 12, y + 6],
        [x + 350, y + 6],
        [x + 350, y + 84],
        [x + 12, y + 84]
      ], { color: 'soft', w: 'guide', dash: true, closed: true });
      L.label(S, 'NULL', x + 180, cy, { size: 46, color: 'soft', anchor: 'middle' });
    });

    c.part('termInner', function () {
      L.term(S, 'inner join', 960, 840, { size: 54 });
    });

    c.part('termLeft', function () {
      L.term(S, 'left join', 960, 840, { size: 54 });
    });

    c.part('jRule', function () {
      L.label(S, 'MATCH ONLY', 560, 820, { size: 46, color: 'a2', anchor: 'middle' });
      L.label(S, 'KEEP LEFT', 1340, 820, { size: 46, color: 'a1', anchor: 'middle' });
    });
  }

  // --- Scene 8: Where merge breaks (duplicate key -> fan-out) ---
  function sBreaks(S, c) {
    var L = F.look;
    var bSplit = c.v('bSplit', 0);
    var bClone = c.v('bClone', 0);
    var bCount = c.v('bCount', 0);
    var bFix = c.v('bFix', 0);

    var leftX = 160, rightX = 1140;
    var rY = [210, 390, 570];
    var eCloneY = lerp(rY[0], rY[1], bClone);

    var forkA = routeTrack(leftX + 575, rY[0] + 44, rightX - 75, rY[0] + 44, 0);
    var forkB = routeTrack(leftX + 575, rY[0] + 44, rightX - 75, rY[1] + 44, 28);
    var westBranch = routeTrack(leftX + 575, rY[1] + 44, rightX - 75, rY[2] + 44, 28);

    c.part('bFork', function () {
      var lenA = Math.max(2, Math.floor(forkA.length * clamp01(0.2 + 0.8 * bSplit)));
      var lenB = Math.max(2, Math.floor(forkB.length * clamp01(0.2 + 0.8 * bSplit)));
      L.flow(S, [forkA.slice(0, lenA), forkB.slice(0, lenB), westBranch], { t: c.now, speed: 240, w: 5, dash: 0.24, every: 0.8 });
    });

    var curLeftX = lerp(leftX, 390, bClone);

    c.part('bLeft:0', function () {
      // Original East | 9 row
      var y0 = rY[0], cy0 = y0 + 44;
      drawKeyTooth(S, 'bLE0', 'East', curLeftX, cy0, { w: 38, h: 64, dir: -1 });
      L.label(S, 'EAST', curLeftX + 26, cy0, { size: 44, color: 'a1', anchor: 'start' });
      drawUnitBar(S, 'bLEU0', curLeftX + 170, cy0, EAST_SUM, { s: 22, gap: 5, color: 'a1' });
      L.num(S, fmt(EAST_SUM, 0), curLeftX + 460, cy0, { size: 52, color: 'a2', anchor: 'end' });
      drawKeyTooth(S, 'bLR0', 'East', curLeftX + 525, cy0, { w: 40, h: 62, dir: 1 });
      drawRowRail(S, curLeftX + 12, y0, 470, 90, 'a1');

      // Cloned phantom East | 9 row sliding down to match the duplicate goal
      if (bClone > 0.04) {
        c.dim(clamp01(bClone * 1.4), function () {
          var cy1 = eCloneY + 44;
          drawKeyTooth(S, 'bLE1', 'East', curLeftX, cy1, { w: 38, h: 64, dir: -1 });
          L.label(S, 'EAST', curLeftX + 26, cy1, { size: 44, color: 'a1', anchor: 'start' });
          drawUnitBar(S, 'bLEU1', curLeftX + 170, cy1, EAST_SUM, { s: 22, gap: 5, color: 'a1' });
          L.num(S, fmt(EAST_SUM, 0), curLeftX + 460, cy1, { size: 52, color: 'a2', anchor: 'end' });
          drawKeyTooth(S, 'bLR1', 'East', curLeftX + 525, cy1, { w: 40, h: 62, dir: 1 });
          drawRowRail(S, curLeftX + 12, eCloneY, 470, 90, 'a1');
        });
      }
    });

    c.part('bLeft:1', function () {
      var wy = lerp(rY[1], rY[2], bClone);
      var cy = wy + 44;
      drawKeyTooth(S, 'bLW', 'West', curLeftX, cy, { w: 38, h: 64, dir: -1 });
      L.label(S, 'WEST', curLeftX + 26, cy, { size: 44, color: 'a2', anchor: 'start' });
      drawUnitBar(S, 'bLWU', curLeftX + 170, cy, WEST_SUM, { s: 22, gap: 5, color: 'a2' });
      L.num(S, fmt(WEST_SUM, 0), curLeftX + 460, cy, { size: 52, color: 'a2', anchor: 'end' });
      drawKeyTooth(S, 'bLRW', 'West', curLeftX + 525, cy, { w: 40, h: 62, dir: 1 });
      drawRowRail(S, curLeftX + 12, wy, 470, 90, 'a2');
    });

    DUP_GOALS.forEach(function (g, i) {
      c.part('bRight:' + i, function () {
        var rx = lerp(rightX, curLeftX + 595, bClone);
        var y = rY[i], cy = y + 44;
        drawDockSocket(S, 'bRS:' + i, g.shop, rx - 65, cy, { w: 64, h: 64 });
        var shift = lerp(0, -145, clamp01((bClone - 0.28) / 0.72));
        if (bClone < 0.85) {
          c.dim(clamp01(1 - bClone * 3.8), function () {
            L.label(S, g.shop.toUpperCase(), rx + 28, cy, { size: 44, color: shopColor(g.shop), anchor: 'start' });
          });
        }
        drawUnitBar(S, 'bRU:' + i, rx + 185 + shift, cy, g.goal, { s: 20, gap: 5, color: shopColor(g.shop), kind: 'goal' });
        L.num(S, fmt(g.goal, 0), rx + 510 + shift, cy, { size: 52, color: 'a2', anchor: 'end' });
        drawRowRail(S, rx + 14, y, 510 + shift, 90, (i < 2) ? 'a1' : 'a2');
      });
    });

    c.part('bGuess', function () {
      L.num(S, '?', 960, 845, { size: 140, color: 'a1', anchor: 'middle' });
      L.label(S, 'NEW TOTAL', 960, 960, { size: 44, color: 'soft', anchor: 'middle' });
    });

    c.part('bTotal', function () {
      var cur = Math.round(lerp(TOTAL_SALES, FANOUT_TOTAL, bCount));
      L.num(S, fmt(cur, 0), 960, 840, { size: 140, color: 'a1', anchor: 'middle' });
      L.label(S, '+' + fmt(PHANTOM_GAIN, 0) + ' PHANTOM', 1320, 840, { size: 48, color: 'a1', anchor: 'start' });
    });

    c.part('bEq', function () {
      var nMatches = Math.round(lerp(DUP_EAST_COUNT, 1, bFix));
      var outRows = 1 * nMatches;
      var eqText = fmt(1, 0) + ' \\times ' + fmt(nMatches, 0) + ' = ' + fmt(outRows, 0);
      L.eq(S, eqText, 960, 460, { size: 118, color: (bFix < 0.5) ? 'a1' : 'a2' });
      L.label(S, (bFix < 0.5) ? 'DUPLICATE KEY' : 'UNIQUE KEY', 960, 650, { size: 50, color: (bFix < 0.5) ? 'a1' : 'a2', anchor: 'middle' });
    });
  }

  // --- Scene 9: Finale (full journey + closing card) ---
  function sFinale(S, c) {
    var L = F.look;
    var step = c.v('fStep', 0); // 0 -> 1 (group-by), 1 -> 2 (merge)
    var gPhase = clamp01(step);
    var mPhase = clamp01(step - 1);

    var xLeft = 340, xMid = 900, xRight = 1440;
    var s = 44, gap = 10;

    c.part('fFlow', function () {
      var t1 = routeTrack(xLeft + 145, 500, xMid - 40, 500, 0);
      var t2 = routeTrack(xMid + 145, 500, xRight - 40, 500, 0);
      L.flow(S, [t1, t2], { t: c.now, speed: 240, w: 5, dash: 0.24, every: 0.85 });
    });

    c.part('fStage', function () {
      // Stage 1: 5 x 2 orders
      L.cells(S, xLeft, 340, 2, 5, s, { gap: gap, fill: function (cc, rr) {
        return { color: (rr % 2 === 0) ? 'a1' : 'a2' };
      } });
      L.label(S, fmt(ORDERS_N, 0) + ' x ' + fmt(GOALS_N, 0), xLeft + 50, 680, { size: 46, color: 'a2', anchor: 'middle', caps: false });

      // Stage 2: 2 x 2 folded totals (reveals with gPhase)
      if (gPhase > 0.05) {
        c.dim(gPhase, function () {
          drawKeyTooth(S, 'finKT1', 'East', xMid - 24, 465, { w: 30, h: 40, dir: -1 });
          drawKeyTooth(S, 'finKT2', 'West', xMid - 24, 520, { w: 30, h: 40, dir: -1 });
          L.cells(S, xMid, 440, 2, 2, s, { gap: gap, fill: function (cc, rr) {
            return { color: (rr === 0) ? 'a1' : 'a2' };
          } });
          L.label(S, fmt(GOALS_N, 0) + ' x ' + fmt(GOALS_N, 0), xMid + 50, 600, { size: 46, color: 'a2', anchor: 'middle', caps: false });
        });
      }

      // Stage 3: 2 x 3 merged answer (reveals with mPhase)
      if (mPhase > 0.05) {
        c.dim(mPhase, function () {
          drawKeyTooth(S, 'finKT3', 'East', xRight - 24, 465, { w: 30, h: 40, dir: -1 });
          drawKeyTooth(S, 'finKT4', 'West', xRight - 24, 520, { w: 30, h: 40, dir: -1 });
          L.cells(S, xRight, 440, 3, 2, s, { gap: gap, fill: function (cc, rr) {
            return { color: (cc === 2) ? 'a1' : 'a2' };
          } });
          L.label(S, fmt(GOALS_N, 0) + ' x ' + fmt(MERGED_COLS, 0), xRight + 75, 600, { size: 46, color: 'a1', anchor: 'middle', caps: false });
        });
      }
    });

    c.part('fShape', function () {
      L.label(S, 'KEY SHRINKS', (xLeft + xMid) * 0.5 + 30, 280, { size: 44, color: 'a2', anchor: 'middle' });
      L.label(S, 'KEY WIDENS', (xMid + xRight) * 0.5 + 55, 280, { size: 44, color: 'a1', anchor: 'middle' });
    });
  }

  function sEnd(S) {
    F.look.card(S, ['Key shrinks,', 'key widens']);
  }

  F.film({
    id: 'groupby',
    name: 'Group-by and merge',
    voice: 'af_heart',
    shots: [
      // 01: Opening card
      {
        id: 'title',
        card: true,
        say: 'How do group-by and merge turn ' + words(fmt(ORDERS_N, 0)) + ' orders and ' + words(fmt(GOALS_N, 0)) + ' goals into one answer?',
        draw: sCard
      },

      // Scene 1: tables & the hook (key teeth)
      {
        id: 'intro',
        scene: 'tables',
        draw: sTables,
        beats: [
          {
            say: 'Start with ' + words(fmt(ORDERS_N, 0)) + ' daily order rows.',
            show: ['ord:tooth', 'ord:key'],
            focus: 'ord:key',
            cam: 'wide'
          },
          {
            say: 'Each row logs a shop and its sales.',
            show: 'ord:val',
            focus: 'ord:val',
            cam: { on: ['ord:key', 'ord:val'], fit: 0.72 }
          },
          {
            say: 'Beside them sit ' + words(fmt(GOALS_N, 0)) + ' shop goals, in reverse order.',
            show: 'goal',
            focus: 'goal',
            cam: 'wide'
          }
        ]
      },
      {
        id: 'hook',
        scene: 'tables',
        draw: sTables,
        beats: [
          {
            say: 'Every row carries a left tooth.',
            set: { toothOut: 1, over: 1.2 },
            focus: 'ord:tooth'
          },
          {
            say: 'The books call that matching column a key.',
            show: 'termKey',
            focus: ['ord:tooth', 'termKey'],
            pause: 0.4
          }
        ]
      },

      // Scene 2: sensible wrong guess (glue by row position)
      {
        id: 'try_glue',
        scene: 'wrong',
        draw: sWrong,
        beats: [
          {
            say: 'First guess: slide goals straight beside orders.',
            show: ['wOrd', 'wGoal'],
            focus: 'wGoal',
            set: { slide: 1, over: 1.5 },
            cam: 'wide'
          },
          {
            say: 'Look closely at row one.',
            hide: ['wOrd:2', 'wOrd:3', 'wOrd:4', 'wOrd:1', 'wGoal:1'],
            focus: ['wOrd:0', 'wGoal:0'],
            cam: { on: ['wOrd:0', 'wGoal:0'], fit: 0.72 }
          },
          {
            say: 'East sales of ' + words(fmt(ORDERS[0].sales, 0)) + ' clash with West goal ' + words(fmt(GOALS[0].goal, 0)) + '.',
            set: { clash: 1, over: 0.9 },
            focus: ['wOrd:0', 'wGoal:0'],
            pause: 0.4
          }
        ]
      },
      {
        id: 'dangling',
        scene: 'wrong',
        draw: sWrong,
        beats: [
          {
            say: 'Back wide, ' + words(fmt(DANGLING_N, 0)) + ' rows dangle over empty air.',
            show: ['wOrd:1', 'wOrd:2', 'wOrd:3', 'wOrd:4', 'wGoal:1', 'wBlank'],
            focus: 'wBlank',
            cam: 'wide'
          },
          {
            say: 'Row numbers fail when heights and orders differ.',
            set: { slide: 0, clash: 0, over: 1.2 },
            hide: 'wBlank',
            focus: 'wGoal',
            pause: 0.4
          }
        ]
      },

      // Scene 3: group-by (split -> apply -> combine)
      {
        id: 'split',
        scene: 'groupby',
        draw: sGroupby,
        beats: [
          {
            say: 'Group-by reads key teeth and opens tracks.',
            show: ['gbCard', 'gbFlow'],
            focus: 'gbFlow',
            cam: 'wide'
          },
          {
            say: words(fmt(EAST_COUNT, 0)) + ' East cards fly up into one bucket.',
            set: { splitE: 1, over: 1.5 },
            focus: 'gbCard:e'
          },
          {
            say: words(fmt(WEST_COUNT, 0)) + ' West cards glide down into theirs.',
            set: { splitW: 1, over: 1.5 },
            focus: 'gbCard:w'
          }
        ]
      },
      {
        id: 'apply_east',
        scene: 'groupby',
        draw: sGroupby,
        beats: [
          {
            say: 'Now fold the East bucket.',
            hide: ['gbCard:w', 'gbFlow'],
            focus: 'gbCard:e',
            cam: { on: 'gbCard:e', fit: 0.68 }
          },
          {
            say: 'Stack ' + words(fmt(EAST_ROWS[0].sales, 0)) + ', ' + words(fmt(EAST_ROWS[1].sales, 0)) + ', and ' + words(fmt(EAST_ROWS[2].sales, 0)) + ' into ' + words(fmt(EAST_SUM, 0)) + ' as extra rows fold away.',
            set: { packE: 1, over: 1.8 },
            focus: 'gbCard:e',
            pause: 0.4
          }
        ]
      },
      {
        id: 'apply_west',
        scene: 'groupby',
        draw: sGroupby,
        beats: [
          {
            say: 'Fold West next: ' + words(fmt(WEST_ROWS[0].sales, 0)) + ' plus ' + words(fmt(WEST_ROWS[1].sales, 0)) + ' packs into ' + words(fmt(WEST_SUM, 0)) + '.',
            hide: 'gbCard:e',
            show: 'gbCard:w',
            set: { packW: 1, over: 1.6 },
            focus: 'gbCard:w',
            cam: { on: 'gbCard:w', fit: 0.68 }
          },
          {
            say: 'The books call folding a bucket an aggregate.',
            show: 'termAgg',
            focus: ['gbCard:w', 'termAgg'],
            cam: { on: ['gbCard:w', 'termAgg'], fit: 0.68 },
            pause: 0.4
          }
        ]
      },
      {
        id: 'combine',
        scene: 'groupby',
        draw: sGroupby,
        beats: [
          {
            say: 'Combine both folded rows into one summary table.',
            hide: 'termAgg',
            show: ['gbCard:e', 'gbCard:w'],
            set: { combine: 1, over: 1.4 },
            focus: ['gbCard:e', 'gbCard:w'],
            cam: 'wide'
          },
          {
            say: words(fmt(ORDERS_N, 0)) + ' orders just shrank to ' + words(fmt(GOALS_N, 0)) + ' keys.',
            show: 'gbShape',
            focus: ['gbCard', 'gbShape'],
            cam: { on: ['gbCard', 'gbShape'], fit: 0.68 }
          },
          {
            say: 'The books call this split-apply-combine.',
            show: 'termSAC',
            focus: ['gbCard', 'termSAC'],
            cam: { on: ['gbCard', 'termSAC'], fit: 0.68 },
            pause: 0.4
          }
        ]
      },

      // Scene 4: change one thing (sum vs mean aggregate)
      {
        id: 'switch_agg',
        scene: 'agg_change',
        draw: sAggChange,
        beats: [
          {
            say: 'Under sum, East leads ' + words(fmt(EAST_SUM, 0)) + ' to ' + words(fmt(WEST_SUM, 0)) + '.',
            show: ['aggEast', 'aggWest'],
            focus: ['aggEast', 'aggWest'],
            cam: 'wide'
          },
          {
            say: 'Switch the folding rule, the aggregate, to mean.',
            set: { mode: 1, over: 1.7 },
            focus: ['aggEast', 'aggWest']
          },
          {
            say: 'East levels to ' + words(fmt(EAST_MEAN, 0)) + ', so West leads at ' + words(fmt(WEST_MEAN, 0)) + '.',
            show: 'aggWin',
            focus: ['aggWest', 'aggWin'],
            cam: { on: ['aggWest', 'aggWin'], z: 1.32 },
            pause: 0.4
          }
        ]
      },

      // Scene 5: merge by key + L.lens docking seam
      {
        id: 'probe_keys',
        scene: 'merge',
        draw: sMerge,
        beats: [
          {
            say: 'Now ' + words(fmt(GOALS_N, 0)) + ' totals meet ' + words(fmt(GOALS_N, 0)) + ' shop goals.',
            show: ['mLeft', 'mRight'],
            focus: ['mLeft', 'mRight'],
            cam: 'wide'
          },
          {
            say: 'Key streams leave each total for its twin.',
            show: 'mStream',
            focus: ['mLeft', 'mStream']
          },
          {
            say: 'The streams cross: East finds row two, West finds row one.',
            set: { probe: 1, over: 1.2 },
            focus: ['mStream', 'mRight']
          }
        ]
      },
      {
        id: 'lens_dock',
        scene: 'merge',
        draw: sMerge,
        beats: [
          {
            say: 'Zoom on the East seam as teeth meet.',
            show: 'mLens',
            focus: ['mLeft:0', 'mLens']
          },
          {
            say: 'The goal glides across; duplicate keys drop.',
            hide: 'mStream',
            set: { dock: 0.6, over: 1.4 },
            focus: ['mRight:1', 'mLens']
          },
          {
            say: 'East locks shut, and West locks behind.',
            set: { dock: 1, over: 1.3 },
            focus: ['mLeft', 'mLens'],
            pause: 0.4
          }
        ]
      },
      {
        id: 'answer',
        scene: 'merge',
        draw: sMerge,
        beats: [
          {
            say: 'Merged output is ' + words(fmt(GOALS_N, 0)) + ' by ' + words(fmt(MERGED_COLS, 0)) + '.',
            hide: ['mLens', 'mStream', 'mRight', 'mLeft'],
            show: 'mJoined',
            focus: 'mJoined',
            cam: 'wide'
          },
          {
            say: 'East hit ' + words(fmt(EAST_SUM, 0)) + ' against ' + words(fmt(EAST_GOAL, 0)) + ', up ' + words(fmt(EAST_DIFF, 0)) + '.',
            hide: 'mJoined:1',
            focus: 'mJoined:0',
            cam: { on: 'mJoined:0', fit: 0.72 }
          },
          {
            say: 'West hit ' + words(fmt(WEST_SUM, 0)) + ' against ' + words(fmt(WEST_GOAL, 0)) + ', short by ' + words(fmt(Math.abs(WEST_DIFF), 0)) + '.',
            hide: 'mJoined:0',
            show: 'mJoined:1',
            focus: 'mJoined:1',
            cam: { on: 'mJoined:1', fit: 0.72 },
            pause: 0.4
          }
        ]
      },

      // Scene 6: formal recipe (L.row chips + miniature visual twins)
      {
        id: 'recipe',
        scene: 'formula',
        draw: sFormula,
        beats: [
          {
            say: 'Each hand step maps to one code step.',
            show: 'chip',
            focus: 'chip',
            cam: 'wide'
          },
          {
            say: 'Start with orders, ' + words(fmt(ORDERS_N, 0)) + ' rows tall.',
            show: 'twin:0',
            focus: ['chip:0', 'twin:0']
          },
          {
            say: 'Group-by shop sorts every card by key.',
            show: 'twin:1',
            focus: ['chip:1', 'twin:1']
          },
          {
            say: 'Sum folds each bucket to ' + words(fmt(GOALS_N, 0)) + ' rows.',
            show: 'twin:2',
            focus: ['chip:2', 'twin:2']
          },
          {
            say: 'Merge locks goals across, making ' + words(fmt(MERGED_COLS, 0)) + ' columns.',
            show: 'twin:3',
            focus: ['chip:3', 'twin:3']
          }
        ]
      },
      {
        id: 'shape_rule',
        scene: 'formula',
        draw: sFormula,
        beats: [
          {
            say: 'Group-by shrinks height; merge widens columns.',
            hide: ['twin', 'chip'],
            show: 'shapeSummary',
            set: { pulseShape: 1, over: 1.5 },
            focus: 'shapeSummary',
            cam: { on: 'shapeSummary', fit: 0.75 },
            pause: 0.5
          }
        ]
      },

      // Scene 7: second case / unmatched key (inner join vs left join)
      {
        id: 'unmatched',
        scene: 'joins',
        draw: sJoins,
        beats: [
          {
            say: 'Suppose North logs ' + words(fmt(NORTH_ROW.sales, 0)) + ' sales and no goal.',
            show: ['jLeft', 'jRight'],
            focus: ['jLeft:2', 'jRight'],
            cam: 'wide'
          },
          {
            say: 'East and West lock across as before.',
            show: 'jFlow',
            set: { jLock: 1, over: 1.2 },
            focus: ['jLeft:0', 'jLeft:1']
          },
          {
            say: 'Zoom onto North: its triangle tooth finds no socket.',
            hide: ['jLeft:0', 'jLeft:1', 'jRight', 'jFlow'],
            show: 'jLens',
            set: { jProbe: 1, over: 1.3 },
            focus: ['jLeft:2', 'jLens'],
            cam: { on: ['jLeft:2', 'jLens'], fit: 0.78 }
          }
        ]
      },
      {
        id: 'inner_vs_left',
        scene: 'joins',
        draw: sJoins,
        beats: [
          {
            say: 'Drop unmatched North: the books call that inner join.',
            hide: 'jLens',
            show: ['jLeft:0', 'jLeft:1', 'jRight', 'termInner'],
            set: { jMode: 1, over: 1.1 },
            focus: ['jLeft', 'termInner'],
            cam: 'wide'
          },
          {
            say: 'Keep North with a null stub: that is left join.',
            hide: 'termInner',
            set: { jMode: 2, over: 1.2 },
            show: ['jNull', 'termLeft'],
            focus: ['jNull', 'termLeft']
          },
          {
            say: 'Inner keeps matches; left keeps every left row.',
            hide: 'termLeft',
            show: 'jRule',
            focus: ['jLeft:2', 'jRule'],
            pause: 0.5
          }
        ]
      },

      // Scene 8: where it breaks (duplicate keys -> fan-out)
      {
        id: 'dup_key',
        scene: 'breaks',
        draw: sBreaks,
        beats: [
          {
            say: 'Now see where merge breaks: East appears twice.',
            show: ['bLeft', 'bRight'],
            focus: ['bLeft', 'bRight'],
            cam: 'wide'
          },
          {
            say: 'One East goal says ' + words(fmt(DUP_GOALS[0].goal, 0)) + '; a second says ' + words(fmt(DUP_GOALS[1].goal, 0)) + '.',
            hide: ['bLeft', 'bRight:2'],
            focus: ['bRight:0', 'bRight:1'],
            cam: { on: ['bRight:0', 'bRight:1'], fit: 0.72 }
          },
          {
            say: 'Back wide, the pink stream forks into two branches.',
            show: ['bLeft', 'bRight:2', 'bFork'],
            set: { bSplit: 1, over: 1.2 },
            focus: ['bLeft:0', 'bFork'],
            cam: 'wide'
          }
        ]
      },
      {
        id: 'fanout',
        scene: 'breaks',
        draw: sBreaks,
        beats: [
          {
            say: 'East with ' + words(fmt(EAST_SUM, 0)) + ' sales clones to fill both.',
            hide: 'bFork',
            set: { bClone: 1, over: 1.6 },
            focus: 'bLeft:0'
          }
        ]
      },
      {
        id: 'predict',
        scene: 'breaks',
        min: 6,
        draw: sBreaks,
        beats: [
          {
            say: 'Guess what the total sales become now.',
            show: 'bGuess',
            focus: ['bLeft', 'bGuess']
          }
        ]
      },
      {
        id: 'fanout_result',
        scene: 'breaks',
        draw: sBreaks,
        beats: [
          {
            say: 'Sales jump from ' + words(fmt(TOTAL_SALES, 0)) + ' to ' + words(fmt(FANOUT_TOTAL, 0)) + ', adding ' + words(fmt(PHANTOM_GAIN, 0)) + ' phantom sales.',
            hide: 'bGuess',
            show: 'bTotal',
            set: { bCount: 1, over: 1.4 },
            focus: ['bLeft:0', 'bTotal'],
            pause: 0.5
          }
        ]
      },
      {
        id: 'mn_rule',
        scene: 'breaks',
        draw: sBreaks,
        beats: [
          {
            say: 'One left row times two matches builds two rows.',
            hide: ['bLeft', 'bRight', 'bTotal'],
            show: 'bEq',
            focus: 'bEq',
            cam: 'wide'
          },
          {
            say: 'Check unique keys first so one row stays one.',
            set: { bFix: 1, over: 1.4 },
            focus: 'bEq',
            pause: 0.5
          }
        ]
      },

      // Scene 9: bring it home + closing card
      {
        id: 'home',
        scene: 'finale',
        draw: sFinale,
        beats: [
          {
            say: 'Watch the whole flow: ' + words(fmt(ORDERS_N, 0)) + ' orders fold into ' + words(fmt(GOALS_N, 0)) + ' totals.',
            show: ['fStage', 'fFlow'],
            set: { fStep: 1, over: 1.5 },
            focus: 'fStage',
            cam: { on: 'fStage', fit: 0.72 }
          },
          {
            say: 'Then keys lock across: ' + words(fmt(ORDERS_N, 0)) + ' by ' + words(fmt(GOALS_N, 0)) + ' becomes ' + words(fmt(GOALS_N, 0)) + ' by ' + words(fmt(MERGED_COLS, 0)) + '.',
            set: { fStep: 2, over: 1.6 },
            show: 'fShape',
            focus: ['fStage', 'fShape'],
            cam: { on: ['fStage', 'fShape'], fit: 0.76 },
            pause: 0.6
          }
        ]
      },
      {
        id: 'end',
        card: true,
        say: 'Group-by shrinks rows by key; merge widens columns by key.',
        draw: sEnd
      }
    ]
  });
})();
