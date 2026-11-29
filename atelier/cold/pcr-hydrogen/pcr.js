/*
question:  How does a DNA test turn one invisible piece of DNA into a billion copies?
wrong:     Copy the original strand one piece at a time: after 30 rounds you have only 31 copies, still invisible.
toy:       A 6-rung double-stranded DNA target (A-T-G-C-A-T) cycled through 95 C, 55 C, 72 C; rounds 0..4 give 1, 2, 4, 8, 16; n=10 gives 1,024; n=30 gives 1,073,741,824.
picture:   Two paired strands unzipping with heat, short primers snapping onto the target edges, and polymerase filling the partner to double the count.
terms:     denature (heat splits the pair), primer (short starting tag), polymerase (strand builder), PCR (polymerase chain reaction)
breaks:    Push n past 30 to 40: the tube runs out of primers and free letters, so the curve flattens instead of growing forever.
remember:  Heat splits the pair, primers mark the target, and thirty rounds of doubling turn one strand into a billion.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, geo = F.geo;

  // Computed constants
  var LEN = 6;
  var ROUNDS = 30;
  var LIN_COPIES = 1 + ROUNDS;
  var T_HEAT = 95;
  var T_COOL = 55;
  var T_BUILD = 72;
  var DOUBLES = [0, 1, 2, 3, 4].map(function (r) { return Math.pow(2, r); });
  var N_MID = 10;
  var C_MID = Math.pow(2, N_MID);
  var N_TARGET = 30;
  var C_TARGET = Math.pow(2, N_TARGET);
  var N_BREAK = 40;

  function commas(n) {
    return fmt(n, 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // Helper: draw a horizontal DNA segment (rails + rungs)
  function drawDnaRun(L, S, x0, x1, yTop, yBot, rungs, opt) {
    var col = (opt && opt.color) || 'a2';
    var w = (opt && opt.w) || 12;
    L.line(S, x0, yTop, x1, yTop, { color: col, w: w });
    L.line(S, x0, yBot, x1, yBot, { color: col, w: w });
    rungs.forEach(function (rx) {
      L.line(S, rx, yTop, rx, yBot, { color: col, w: 10 });
    });
    return { x: x0, y: yTop, w: x1 - x0, h: yBot - yTop, cx: (x0 + x1) / 2, cy: (yTop + yBot) / 2, r: x1, b: yBot };
  }

  // Scene 1: Concrete need & wrong linear guess
  function needScene(S, c) {
    var L = F.look;
    var yTop = 340, yBot = 440;
    var leftRungs = [240, 320, 400, 480, 560, 640];
    var targetRungs = [780, 852, 924, 996, 1068, 1140];
    var rightRungs = [1280, 1360, 1440, 1520, 1600, 1680];

    c.part('strand', function () {
      drawDnaRun(L, S, 180, 720, yTop, yBot, leftRungs, { color: 'a2' });
      drawDnaRun(L, S, 1200, 1740, yTop, yBot, rightRungs, { color: 'a2' });
    }, { wipe: 'right', dur: 0.7 });

    c.part('target', function () {
      var b = drawDnaRun(L, S, 720, 1200, yTop, yBot, targetRungs, { color: 'a1' });
      L.brace(S, b.x + 12, yTop - 18, b.r - 12, yTop - 18, { side: 1, depth: 24, label: 'target', size: 48, color: 'a1' });
    }, { dur: 0.5 });

    c.part('goal', function () {
      var b1 = L.num(S, fmt(1, 0), 380, 740, { size: 170, color: 'a2' });
      var b2 = L.num(S, commas(1000000000), 1240, 740, { size: 112, color: 'a1', maxW: 820 });
      L.arrow(S, b1.r + 36, 740, b2.x - 36, 740, { color: 'a1', w: 10 });
      L.label(S, 'copies needed', b2.cx, b2.b + 58, { size: 46, color: 'a2', caps: false });
    }, { dur: 0.6 });

    c.part('linear', function () {
      var lin = Math.round(c.v('lin', 0));
      var cols = 16, rows = 2, s = 54, gap = 16;
      var gw = cols * s + (cols - 1) * gap;
      var gx = 960 - gw / 2, gy = 580;
      L.cells(S, gx, gy, cols, rows, s, {
        gap: gap,
        fill: function (col, row) {
          var idx = row * cols + col;
          if (idx === 0) return { color: 'a1' };
          if (idx <= lin) return { color: 'a2' };
          if (idx <= ROUNDS) return { color: 'a2', tone: 0.16 };
          return false;
        }
      });
    }, { dur: 0.5 });

    c.part('linnum', function () {
      var lin = Math.round(c.v('lin', 0));
      var b = L.num(S, fmt(1 + lin, 0), 860, 850, { size: 160, color: 'a2' });
      L.label(S, 'copies', b.r + 34, 855, { size: 52, anchor: 'start', color: 'a2', caps: false });
    }, { dur: 0.4 });
  }

  // Scene 2: Toy 6-rung target going through 95 -> 55 -> 72 C
  function cycleScene(S, c) {
    var L = F.look;
    var split = c.v('split', 0);
    var prime = c.v('prime', 0);
    var build = c.v('build', 0);

    var x0 = 460, x1 = 1460;
    var rungs = [610, 750, 890, 1030, 1170, 1310];
    var yTop = 496 - 196 * split;   // 496 -> 300
    var yBot = 584 + 196 * split;   // 584 -> 780
    var tooth = 42;

    // Pink new copy parts first so overlap prints plum
    c.part('primers', function () {
      var p = F.filmEase(prime);
      var pyTop = 540 + (yTop + 88 - 540) * p;
      L.line(S, 1100, pyTop, x1, pyTop, { color: 'a1', w: 12 });
      [1170, 1310].forEach(function (rx) {
        L.line(S, rx, pyTop - tooth, rx, pyTop, { color: 'a1', w: 10 });
      });
      var pyBot = 540 + (yBot - 88 - 540) * p;
      L.line(S, x0, pyBot, 820, pyBot, { color: 'a1', w: 12 });
      [610, 750].forEach(function (rx) {
        L.line(S, rx, pyBot, rx, pyBot + tooth, { color: 'a1', w: 10 });
      });
    }, { dur: 0.5 });

    c.part('poly', function () {
      var b = F.filmEase(build);
      var pyTop = yTop + 88;
      var pyBot = yBot - 88;
      var topTip = 1100 - (1100 - x0) * b;
      if (b > 0.02) {
        L.line(S, topTip, pyTop, 1100, pyTop, { color: 'a1', w: 12 });
        [1030, 890, 750, 610].forEach(function (rx) {
          if (topTip <= rx + 6) L.line(S, rx, pyTop - tooth, rx, pyTop, { color: 'a1', w: 10 });
        });
        if (b < 0.98) L.disc(S, topTip, pyTop, 24, { color: 'a1' });
      }
      var botTip = 820 + (x1 - 820) * b;
      if (b > 0.02) {
        L.line(S, 820, pyBot, botTip, pyBot, { color: 'a1', w: 12 });
        [890, 1030, 1170, 1310].forEach(function (rx) {
          if (botTip >= rx - 6) L.line(S, rx, pyBot, rx, pyBot + tooth, { color: 'a1', w: 10 });
        });
        if (b < 0.98) L.disc(S, botTip, pyBot, 24, { color: 'a1' });
      }
    }, { dur: 0.4 });

    c.part('toy', function () {
      L.line(S, x0, yTop, x1, yTop, { color: 'a2', w: 12 });
      rungs.forEach(function (rx) {
        L.line(S, rx, yTop, rx, yTop + tooth, { color: 'a2', w: 10 });
      });
      L.line(S, x0, yBot, x1, yBot, { color: 'a2', w: 12 });
      rungs.forEach(function (rx) {
        L.line(S, rx, yBot - tooth, rx, yBot, { color: 'a2', w: 10 });
      });
    }, { wipe: 'right', dur: 0.6 });

    c.part('heat', function () {
      L.chip(S, fmt(T_HEAT, 0) + ' °C', 320, 150, { color: 'a1', size: 64, w: 280, h: 120 });
    }, { dur: 0.4 });

    c.part('cool', function () {
      L.chip(S, fmt(T_COOL, 0) + ' °C', 320, 150, { color: 'a2', size: 64, w: 280, h: 120 });
    }, { dur: 0.4 });

    c.part('warm', function () {
      L.chip(S, fmt(T_BUILD, 0) + ' °C', 320, 150, { color: 'a1', size: 64, w: 280, h: 120 });
    }, { dur: 0.4 });

    c.part('term_den', function () { L.term(S, 'denature', 960, 540, { size: 64 }); }, { dur: 0.4 });
    c.part('term_pri', function () { L.term(S, 'primer', 960, 540, { size: 64 }); }, { dur: 0.4 });
    c.part('term_pol', function () { L.term(S, 'polymerase', 960, 540, { size: 64 }); }, { dur: 0.4 });

    c.part('two_count', function () {
      var b = L.num(S, fmt(DOUBLES[1], 0), 870, 540, { size: 160, color: 'a1' });
      L.label(S, 'copies', b.r + 32, 545, { size: 54, anchor: 'start', color: 'a2', caps: false });
    }, { dur: 0.4 });
  }

  // Scene 3: 3-stage cycle chip diagram
  function loopScene(S, c) {
    var L = F.look;
    var yChip = 460;
    var x1 = 400, x2 = 960, x3 = 1520;
    var cw = 320, ch = 150;

    c.part('s1', function () {
      L.chip(S, fmt(T_HEAT, 0) + ' °C', x1, yChip, { color: 'a1', size: 68, w: cw, h: ch });
      L.label(S, 'denature', x1, yChip + 120, { size: 48, color: 'a2', caps: false });
    }, { dur: 0.4 });

    c.part('s2', function () {
      L.arrow(S, x1 + cw / 2 + 18, yChip, x2 - cw / 2 - 18, yChip, { color: 'a2', w: 8 });
      L.chip(S, fmt(T_COOL, 0) + ' °C', x2, yChip, { color: 'a2', size: 68, w: cw, h: ch });
      L.label(S, 'primer', x2, yChip + 120, { size: 48, color: 'a2', caps: false });
    }, { dur: 0.4 });

    c.part('s3', function () {
      L.arrow(S, x2 + cw / 2 + 18, yChip, x3 - cw / 2 - 18, yChip, { color: 'a2', w: 8 });
      L.chip(S, fmt(T_BUILD, 0) + ' °C', x3, yChip, { color: 'a1', size: 68, w: cw, h: ch });
      L.label(S, 'polymerase', x3, yChip + 120, { size: 48, color: 'a2', caps: false });
    }, { dur: 0.4 });

    c.part('loopback', function () {
      // Right-to-left: positive bend arches upward cleanly above all chips
      L.arrow(S, x3, yChip - ch / 2 - 20, x1, yChip - ch / 2 - 20, { color: 'a1', bend: 0.24, w: 10 });
      L.label(S, 'double each round', 960, 145, { size: 52, color: 'a1', caps: false });
    }, { wipe: 'left', dur: 0.7 });

    c.part('term_pcr', function () {
      var t = L.term(S, 'PCR', 960, 760, { size: 72 });
      L.label(S, 'polymerase chain reaction', 960, t.b + 58, { size: 48, color: 'a2', caps: false });
    }, { dur: 0.5 });
  }

  // Scene 4: Doubling marks (1, 2, 4, 8, 16)
  function marksScene(S, c) {
    var L = F.look;
    var s = 48, gap = 10;
    var base = 810;

    function drawTower(xCenter, cols, rows, colRole) {
      var w = cols * s + (cols - 1) * gap;
      var h = rows * s + (rows - 1) * gap;
      L.cells(S, xCenter - w / 2, base - h, cols, rows, s, { gap: gap, color: colRole });
    }

    c.part('r0', function () {
      drawTower(360, 1, 1, 'a1');
      L.num(S, fmt(DOUBLES[0], 0), 360, base + 82, { size: 84, color: 'a1' });
      L.label(S, 'start', 360, base - 105, { size: 46, color: 'a2', caps: false });
    }, { dur: 0.4 });

    c.part('r1', function () {
      drawTower(650, 1, 2, 'a2');
      L.num(S, fmt(DOUBLES[1], 0), 650, base + 82, { size: 84, color: 'a2' });
      drawTower(940, 1, 4, 'a2');
      L.num(S, fmt(DOUBLES[2], 0), 940, base + 82, { size: 84, color: 'a2' });
    }, { dur: 0.5 });

    c.part('r3', function () {
      var p = F.filmEase(c.v('r3', 0));
      var rows3 = Math.max(1, Math.round(8 * p));
      var rows4 = Math.max(1, Math.round(8 * p));
      drawTower(1230, 1, rows3, 'a1');
      L.num(S, fmt(DOUBLES[3], 0), 1230, base + 82, { size: 84, color: 'a1' });
      drawTower(1540, 2, rows4, 'a1');
      L.num(S, fmt(DOUBLES[4], 0), 1540, base + 82, { size: 84, color: 'a1' });
    }, { dur: 0.5 });
  }

  // Scene 5: Plot linear 31 vs exponential 2^n
  function plotScene(S, c) {
    var L = F.look;
    var box = { x: 340, y: 180, w: 1240, h: 680 };
    var axCfg = {
      x: { dom: [0, 30], ticks: [0, 10, 20, 30], label: 'rounds' },
      y: {
        dom: [0, 1100000000],
        ticks: [0, 500000000, 1000000000],
        fmt: function (v) { return v === 0 ? '0' : v === 500000000 ? '0.5B' : '1B'; },
        label: 'copies'
      }
    };
    var axM = L.axes(S, box, Object.assign({}, axCfg, { measure: true }));

    c.part('ax', function () {
      L.axes(S, box, axCfg);
    }, { dur: 0.5 });

    c.part('lin_line', function () {
      var pts = geo.fn(function (x) { return 1 + x; }, 0, 30, 30).map(function (p) {
        return [axM.sx(p[0]), axM.sy(p[1])];
      });
      L.path(S, pts, { color: 'a2', w: 10 });
      var endX = axM.sx(30), endY = axM.sy(LIN_COPIES);
      L.disc(S, endX, endY, 18, { color: 'a2' });
      L.label(S, fmt(LIN_COPIES, 0) + ' copies', axM.sx(15), endY - 52, { size: 48, anchor: 'middle', color: 'a2', caps: false });
    }, { wipe: 'right', dur: 0.8 });

    c.part('exp_line', function () {
      var ride = c.v('ride', 0);
      var nMax = Math.max(0.5, ride);
      var pts = geo.fn(function (x) { return Math.pow(2, x); }, 0, nMax, 80).map(function (p) {
        return [axM.sx(p[0]), axM.sy(p[1])];
      });
      L.path(S, pts, { color: 'a1', w: 12 });
      var curY = Math.pow(2, nMax);
      L.disc(S, axM.sx(nMax), axM.sy(curY), 20, { color: 'a1' });
    }, { dur: 0.4 });

    c.part('billion', function () {
      var y1B = axM.sy(1000000000);
      L.line(S, axM.sx(0), y1B, axM.sx(30), y1B, { color: 'a1', w: 'guide' });
      L.label(S, '1 billion', 1180, y1B + 64, { size: 64, color: 'a1', caps: false });
    }, { dur: 0.4 });
  }

  // Scene 6: Formula C = 2^n with twin icons + term labels + tests
  function formulaScene(S, c) {
    var L = F.look;
    var items = L.eqRow(S, ['C', '=', '2', '^n'], 960, 420, { size: 150, gap: 48 });
    var yLbl = items[2].box.b + 96;

    c.part('eq:C', function () {
      items[0].draw();
      var cx = items[0].box.cx, yTop = items[0].box.y - 110;
      L.cells(S, cx - 54, yTop - 32, 3, 2, 26, { gap: 10, color: 'a1' });
      L.label(S, 'copies', cx - 60, yLbl, { size: 48, color: 'a2', caps: false });
      L.line(S, cx, items[0].box.b + 14, cx - 60, yLbl - 34, { color: 'a2', w: 'thin' });
    }, { dur: 0.4 });

    c.part('eq:eq', function () {
      items[1].draw();
    }, { dur: 0.4 });

    c.part('eq:two', function () {
      items[2].draw();
      var cx = items[2].box.cx, yTop = items[2].box.y - 90;
      L.line(S, cx - 44, yTop, cx, yTop, { color: 'a1', w: 8 });
      L.line(S, cx, yTop, cx + 44, yTop - 28, { color: 'a1', w: 8 });
      L.line(S, cx, yTop, cx + 44, yTop + 28, { color: 'a1', w: 8 });
      L.label(S, 'doubling', cx - 20, yLbl, { size: 48, color: 'a2', caps: false });
      L.line(S, cx, items[2].box.b + 14, cx - 20, yLbl - 34, { color: 'a2', w: 'thin' });
    }, { dur: 0.4 });

    c.part('eq:n', function () {
      items[3].draw();
      var cx = items[3].box.cx + 36, yTop = items[3].box.y - 90;
      L.arc(S, cx, yTop, 32, 30, 310, { color: 'a1', w: 8 });
      var rx = cx + 190;
      L.label(S, 'rounds', rx, yLbl, { size: 48, color: 'a2', caps: false });
      L.line(S, items[3].box.cx + 12, items[2].box.b + 14, rx, yLbl - 34, { color: 'a2', w: 'thin' });
    }, { dur: 0.4 });

    c.part('case10', function () {
      L.eq(S, '2^{10} = 1,024', 960, 810, { size: 96, color: 'a1' });
    }, { dur: 0.4 });

    c.part('ask30', function () {
      L.eq(S, '2^{30} = \\, ?', 960, 810, { size: 108, color: 'a1' });
    }, { dur: 0.4 });

    c.part('case30', function () {
      L.eq(S, '2^{30} = 1,073,741,824', 960, 810, { size: 88, color: 'a1' });
    }, { dur: 0.4 });
  }

  // Scene 7: Where it breaks — primers & letters run out past round 30
  function breaksScene(S, c) {
    var L = F.look;
    var box = { x: 240, y: 200, w: 940, h: 640 };
    var axCfg = {
      x: { dom: [0, 40], ticks: [0, 10, 20, 30, 40], label: 'rounds' },
      y: {
        dom: [0, 1200000000],
        ticks: [0, 500000000, 1000000000],
        fmt: function (v) { return v === 0 ? '0' : v === 500000000 ? '0.5B' : '1B'; },
        label: 'copies'
      }
    };
    var axM = L.axes(S, box, Object.assign({}, axCfg, { measure: true }));

    c.part('ax', function () {
      L.axes(S, box, axCfg);
    }, { dur: 0.4 });

    c.part('exp_line', function () {
      var pts = geo.fn(function (x) { return Math.min(1200000000, Math.pow(2, x)); }, 0, 30.2, 70).map(function (p) {
        return [axM.sx(p[0]), axM.sy(p[1])];
      });
      L.path(S, pts, { color: 'a1', w: 10 });
      L.line(S, axM.sx(30.15), axM.sy(1150000000), axM.sx(30.5), box.y - 24, { color: 'a1', w: 'guide' });
    }, { dur: 0.5 });

    c.part('pool', function () {
      var pool = c.v('pool', 1);
      var cols = 4, rows = 6, s = 54, gap = 14;
      var total = cols * rows;
      var left = Math.round(total * pool);
      var gx = 1380, gy = 300;
      L.label(S, 'primers left', gx + 125, gy - 54, { size: 48, color: 'a2', caps: false });
      L.cells(S, gx, gy, cols, rows, s, {
        gap: gap,
        fill: function (col, row) {
          var idx = row * cols + col;
          if (idx < left) return { color: 'a1' };
          return { color: 'a2', tone: 0.2 };
        }
      });
      L.num(S, fmt(left, 0), gx + 125, gy + rows * (s + gap) + 64, { size: 92, color: left === 0 ? 'a2' : 'a1' });
    }, { dur: 0.4 });

    c.part('flat', function () {
      var pts = [
        [axM.sx(29), axM.sy(Math.pow(2, 29))],
        [axM.sx(30), axM.sy(C_TARGET)],
        [axM.sx(31.5), axM.sy(1120000000)],
        [axM.sx(40), axM.sy(1120000000)]
      ];
      L.path(S, pts, { color: 'a2', w: 12 });
      L.label(S, 'plateau', axM.sx(35.5), axM.sy(1120000000) - 48, { size: 52, color: 'a2', caps: false });
    }, { wipe: 'right', dur: 0.6 });
  }

  // Scene 8: Closing rule visual
  function rememberScene(S, c) {
    var L = F.look;
    c.part('sum_loop', function () {
      var b1 = L.chip(S, fmt(T_HEAT, 0) + ' °C', 420, 320, { color: 'a1', size: 60, w: 280, h: 130 });
      var b2 = L.chip(S, fmt(T_COOL, 0) + ' °C', 960, 320, { color: 'a2', size: 60, w: 280, h: 130 });
      var b3 = L.chip(S, fmt(T_BUILD, 0) + ' °C', 1500, 320, { color: 'a1', size: 60, w: 280, h: 130 });
      L.link(S, b1, b2, { color: 'a2' });
      L.link(S, b2, b3, { color: 'a2' });
    }, { dur: 0.5 });

    c.part('sum_res', function () {
      var b1 = L.num(S, fmt(1, 0), 380, 680, { size: 170, color: 'a2' });
      var b2 = L.num(S, commas(C_TARGET), 1240, 680, { size: 108, color: 'a1', maxW: 820 });
      L.arrow(S, b1.r + 40, 680, b2.x - 40, 680, { color: 'a1', w: 10 });
      L.label(S, fmt(N_TARGET, 0) + ' rounds', (b1.r + b2.x) / 2, 620, { size: 46, color: 'a2', caps: false });
    }, { dur: 0.5 });
  }

  F.film({
    id: 'pcr',
    name: 'How PCR copies DNA',
    voice: 'af_heart',
    shots: [
      {
        id: 'title',
        card: true,
        say: 'How does one piece of DNA become a billion copies?',
        draw: function (S) { F.look.card(S, ['One piece', 'to a billion']); }
      },
      {
        id: 'one',
        scene: 'need',
        draw: needScene,
        beats: [
          { say: 'A swab holds a long double strand of DNA.', show: ['strand', 'target'], focus: 'strand', cam: 'wide' },
          { say: 'Hidden inside is one short piece you want to test.', focus: 'target', cam: { on: 'target', fit: 0.58 } },
          { say: 'One molecule is invisible, so you need a billion copies.', show: 'goal', focus: ['target', 'goal'], cam: 'wide' }
        ]
      },
      {
        id: 'wrong',
        scene: 'need',
        draw: needScene,
        beats: [
          { say: 'Suppose you copy that original strand one piece at a time.', hide: 'goal', show: 'linear', focus: 'linear', cam: 'wide' },
          { say: 'After ' + words(fmt(ROUNDS, 0)) + ' rounds, you have added only ' + words(fmt(ROUNDS, 0)) + ' more.', set: { lin: ROUNDS, over: 1.8 }, focus: 'linear' },
          { say: words(fmt(LIN_COPIES, 0)) + ' copies is nowhere near enough to see.', show: 'linnum', focus: ['linear', 'linnum'], cam: { on: ['linear', 'linnum'], fit: 0.72 }, pause: 0.5 }
        ]
      },
      {
        id: 'denature',
        scene: 'cycle',
        draw: cycleScene,
        beats: [
          { say: 'Instead, make every new copy act as a template too.', show: 'toy', focus: 'toy', cam: 'wide' },
          { say: 'First, heat the tube to ' + words(fmt(T_HEAT, 0)) + ' degrees Celsius.', show: 'heat', focus: ['heat', 'toy'], set: { split: 1, over: 1.6 } },
          { say: 'The paired strands separate, and books call that step denaturing.', hide: 'heat', show: 'term_den', focus: ['toy', 'term_den'], cam: { on: ['toy', 'term_den'], fit: 0.72 }, pause: 0.4 }
        ]
      },
      {
        id: 'prime',
        scene: 'cycle',
        draw: cycleScene,
        beats: [
          { say: 'Next, cool the tube down to ' + words(fmt(T_COOL, 0)) + ' degrees.', hide: 'term_den', show: 'cool', focus: ['cool', 'toy'], cam: 'wide' },
          { say: 'Short matching tags snap onto the edges of your target.', show: 'primers', focus: 'primers', set: { prime: 1, over: 1.4 } },
          { say: 'Each short starting tag is called a primer.', hide: 'cool', show: 'term_pri', focus: ['primers', 'term_pri'], cam: { on: ['primers', 'term_pri'], fit: 0.72 }, pause: 0.4 }
        ]
      },
      {
        id: 'extend',
        scene: 'cycle',
        draw: cycleScene,
        beats: [
          { say: 'Warm to ' + words(fmt(T_BUILD, 0)) + ' degrees so the builder can work.', hide: 'term_pri', show: 'warm', focus: ['warm', 'primers'], cam: 'wide' },
          { say: 'It walks from each primer, snapping in matching partners.', show: 'poly', focus: 'poly', set: { build: 1, over: 2.0 } },
          { say: 'The books call that strand builder polymerase.', hide: 'warm', show: 'term_pol', focus: ['poly', 'term_pol'], cam: { on: ['poly', 'term_pol'], fit: 0.72 }, pause: 0.4 }
        ]
      },
      {
        id: 'pair',
        scene: 'cycle',
        draw: cycleScene,
        beats: [
          { say: 'The primer marks where to start; polymerase builds the copy.', hide: 'term_pol', focus: ['toy', 'poly'], cam: 'wide' },
          { say: 'One double strand has just become ' + words(fmt(DOUBLES[1], 0)) + '.', show: 'two_count', focus: 'two_count', pause: 0.6 }
        ]
      },
      {
        id: 'stages',
        scene: 'loop',
        draw: loopScene,
        beats: [
          { say: words(fmt(T_HEAT, 0)) + ' degrees denatures, splitting the two strands apart.', show: 's1', focus: 's1', cam: 'wide' },
          { say: words(fmt(T_COOL, 0)) + ' degrees lands the short tags, the primers.', show: 's2', focus: 's2' },
          { say: words(fmt(T_BUILD, 0)) + ' degrees lets the builder, polymerase, finish both copies.', show: 's3', focus: 's3' }
        ]
      },
      {
        id: 'repeat',
        scene: 'loop',
        draw: loopScene,
        beats: [
          { say: 'Send the tube round that loop again, and both copies double.', show: 'loopback', focus: 'loopback' },
          { say: 'Repeating that loop is the polymerase chain reaction.', show: 'term_pcr', focus: 'term_pcr', pause: 0.5 }
        ]
      },
      {
        id: 'double_marks',
        scene: 'marks',
        draw: marksScene,
        beats: [
          { say: 'Start with ' + words(fmt(DOUBLES[0], 0)) + ' copy before any heat.', show: 'r0', focus: 'r0', cam: { on: 'r0', fit: 0.45 } },
          { say: 'Round one makes ' + words(fmt(DOUBLES[1], 0)) + ', and round two makes ' + words(fmt(DOUBLES[2], 0)) + '.', show: 'r1', focus: 'r1', cam: 'wide' },
          { say: 'By round four you already have ' + words(fmt(DOUBLES[4], 0)) + ', doubling each step.', show: 'r3', focus: 'r3', set: { r3: 1, over: 1.6 }, pause: 0.5 }
        ]
      },
      {
        id: 'curve',
        scene: 'plot',
        draw: plotScene,
        beats: [
          { say: 'Copying one by one crawls along the bottom to ' + words(fmt(LIN_COPIES, 0)) + '.', show: ['ax', 'lin_line'], focus: 'lin_line', cam: 'wide' },
          { say: 'Doubling climbs slowly at first, then rockets off the page.', show: 'exp_line', focus: 'exp_line', set: { ride: ROUNDS, over: 2.2 } },
          { say: 'At round ' + words(fmt(N_TARGET, 0)) + ', you cross a billion copies.', show: 'billion', focus: ['exp_line', 'billion'], pause: 0.6 }
        ]
      },
      {
        id: 'eq_walk',
        scene: 'formula',
        draw: formulaScene,
        beats: [
          { say: 'C is the final number of copies you get.', show: ['eq:C', 'eq:eq', 'eq:two', 'eq:n'], focus: 'eq:C', cam: 'wide' },
          { say: 'Two is how many strands each copy makes per round.', focus: 'eq:two' },
          { say: 'And n is the number of heating and cooling cycles.', focus: 'eq:n' }
        ]
      },
      {
        id: 'eq_test',
        scene: 'formula',
        draw: formulaScene,
        beats: [
          { say: 'Ten rounds give ' + words(fmt(C_MID, 0)) + ' copies, just over a thousand.', show: 'case10', focus: 'case10' },
          { say: 'Before it shows, guess what ' + words(fmt(N_TARGET, 0)) + ' rounds will make.', hide: 'case10', show: 'ask30', focus: 'ask30', pause: 2.0 },
          { say: 'Two to the ' + words(fmt(N_TARGET, 0)) + ' is over a billion copies.', hide: 'ask30', show: 'case30', focus: 'case30', cam: { on: ['eq', 'case30'], fit: 0.72 }, pause: 0.7 }
        ]
      },
      {
        id: 'limit',
        scene: 'breaks',
        draw: breaksScene,
        beats: [
          { say: 'Now push the cycle count past ' + words(fmt(N_TARGET, 0)) + ' to ' + words(fmt(N_BREAK, 0)) + '.', show: ['ax', 'exp_line'], focus: 'exp_line', cam: 'wide' },
          { say: 'The primers and free letters in your tube get used up.', show: 'pool', focus: 'pool', set: { pool: 0, over: 1.8 } },
          { say: 'Without spare parts, the curve flattens instead of growing forever.', hide: 'pool', show: 'flat', focus: 'flat', cam: { on: ['ax', 'flat'], fit: 0.8 }, pause: 0.6 }
        ]
      },
      {
        id: 'remember',
        scene: 'remember',
        draw: rememberScene,
        beats: [
          { say: 'Heat splits the pair, primers mark the target, and polymerase doubles it.', show: 'sum_loop', focus: 'sum_loop', cam: 'wide' },
          { say: 'Thirty rounds turn one hidden strand into a billion copies.', show: 'sum_res', focus: ['sum_loop', 'sum_res'], pause: 0.6 }
        ]
      },
      {
        id: 'end',
        card: true,
        say: 'That is the polymerase chain reaction.',
        draw: function (S) { F.look.card(S, ['Polymerase', 'Chain Reaction']); }
      }
    ]
  });
})();
