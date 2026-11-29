/*
question:  How can a computer find one name among a million in about twenty looks?
wrong:     Checking names one by one from the front; takes 11 looks on 15 names and up to 1,000,000 on a million.
toy:       15 sorted names (ADA, BEN, CAL, DAN, EVA, FAY, GUS, HAL, IRA, JOE, KAI, LEO, MAX, NOA, ORA). Target KAI (slot 11): mid 8 HAL -> right 9..15 -> mid 12 LEO -> left 9..11 -> mid 10 JOE -> right 11 -> KAI in 4 looks. Second case DAN (slot 4): mid 8 HAL -> left 1..7 -> mid 4 DAN in 2 looks.
picture:   A rising staircase of 15 name bars whose active span halves after every midpoint check.
terms:     sorted (in alphabetical order), midpoint (middle item), binary search (halving each look), logarithm / log_2 N (number of halvings from N to 1).
breaks:    Swap KAI and DAN so the list is unsorted; checking mid HAL sends the search right and discards KAI.
remember:  Binary search halves a sorted list on every look, cutting a million names down in twenty steps.
*/
(function () {
  var F = Fable;
  var fmt = F.kit.fmt;
  var words = F.kit.words;

  var NAMES = ['ADA', 'BEN', 'CAL', 'DAN', 'EVA', 'FAY', 'GUS', 'HAL', 'IRA', 'JOE', 'KAI', 'LEO', 'MAX', 'NOA', 'ORA'];
  var N_TOY = NAMES.length; // 15
  var TARGET = 'KAI';
  var TARGET_IDX = NAMES.indexOf(TARGET); // 10 (slot 11)
  var ALT_TARGET = 'DAN';
  var ALT_IDX = NAMES.indexOf(ALT_TARGET); // 3 (slot 4)

  var LINEAR_LOOKS = TARGET_IDX + 1; // 11
  var MILLION = 1000000;
  var MILLION_WORDS = words(fmt(MILLION / 1e6, 0)) + ' million';
  var MILLION_STR = '1,000,000';
  var HALF_1 = MILLION / 2; // 500000
  var HALF_2 = HALF_1 / 2; // 250000
  var MAX_LOOKS_MILLION = Math.ceil(Math.log2(MILLION)); // 20
  var TWO_POW_20 = Math.pow(2, MAX_LOOKS_MILLION); // 1048576
  var MAX_LOOKS_TOY = Math.ceil(Math.log2(N_TOY + 1)); // 4

  // Binary search trace on NAMES for TARGET_IDX = 10
  var MID_1 = Math.floor((0 + (N_TOY - 1)) / 2); // 7 (HAL)
  var LEFT_COUNT_1 = MID_1 + 1; // 8 discarded
  var REM_1 = N_TOY - LEFT_COUNT_1; // 7 remaining (8..14)
  var MID_2 = Math.floor((8 + 14) / 2); // 11 (LEO)
  var REM_2 = 10 - 8 + 1; // 3 remaining (8..10)
  var MID_3 = Math.floor((8 + 10) / 2); // 9 (JOE)
  var REM_3 = 1; // 1 remaining (10..10)
  var BIN_LOOKS = 4;
  var ALT_LOOKS = 2;

  // Shared 15-bar staircase layout (exact same position in wrong, sorted, halve, second, breaks)
  var TW = 96;
  var TG = 14;
  var TS = TW + TG; // 110
  var X0 = 142;
  var BASE = 740;

  function bx(k) { return X0 + k * TS; }
  function bcx(k) { return bx(k) + TW / 2; }
  function barH(rank) { return 90 + rank * 18; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function drawStaircase(S, c, opts) {
    var L = F.look;
    var lo = opts && opts.lo !== undefined ? opts.lo : 0;
    var hi = opts && opts.hi !== undefined ? opts.hi : N_TOY - 1;
    var swap = opts && opts.swap;
    for (var k = 0; k < N_TOY; k++) {
      (function (idx) {
        var rank = idx;
        if (swap) {
          if (idx === ALT_IDX) rank = TARGET_IDX;
          else if (idx === TARGET_IDX) rank = ALT_IDX;
        }
        c.part('row:' + idx, function (q) {
          var inRange = clamp(1 - Math.max(lo - idx, idx - hi, 0), 0, 1);
          var h = barH(rank) * q;
          var x = bx(idx);
          var y = BASE - h;
          var isSwappedOut = swap && (idx === ALT_IDX || idx === TARGET_IDX);
          var tone = 0.14 + 0.72 * inRange;
          var col = isSwappedOut && idx === ALT_IDX ? 'a1' : 'a2';
          L.block(S, x, y, TW, h, { color: col, tone: tone, seed: 'r' + idx });
          if (swap && idx === ALT_IDX) {
            L.label(S, TARGET, bcx(idx), y - 34, { size: 44, color: 'ink' });
          } else if (swap && idx === TARGET_IDX) {
            L.label(S, ALT_TARGET, bcx(idx), BASE + 38, { size: 44, color: 'ink' });
          }
        }, { dur: 0.35 + 0.025 * idx });
      })(k);
    }
  }

  function hook(S, c) {
    var L = F.look;
    var cols = 30, rows = 4, cell = 44, gap = 6;
    var gw = cols * (cell + gap) - gap; // 1494
    var gx = (1920 - gw) / 2; // 213
    var gy = 405;
    var targetCol = 22;
    var targetCellX = gx + targetCol * (cell + gap) + cell / 2;

    c.part('stack', function (q) {
      L.label(S, MILLION_STR + ' NAMES', 760, 345, { size: 54, color: 'ink' });
      var showCols = Math.max(1, Math.round(cols * q));
      L.cells(S, gx, gy, cols, rows, cell, {
        gap: gap,
        fill: function (col) {
          if (col >= showCols) return false;
          return { color: 'a2', tone: 0.72 };
        }
      });
    }, { dur: 0.7 });

    c.part('target', function (q) {
      var cy = 225 - (1 - q) * 25;
      L.chip(S, TARGET, targetCellX, cy, { color: 'a1', w: 190, h: 98, size: 56 });
      L.arrow(S, targetCellX, cy + 56, targetCellX, gy - 10, { color: 'a1', w: 'data' });
      L.block(S, targetCellX - cell / 2, gy, cell, rows * (cell + gap) - gap, { color: 'a1', tone: 0.85, seed: 'ht' });
    }, { dur: 0.5 });

    c.part('limit', function (q) {
      L.under(S, { x: 810, y: 830, w: 300, h: 24 });
      L.num(S, fmt(Math.round(MAX_LOOKS_MILLION * q), 0), 960, 755, { size: 175, color: 'a1' });
      L.label(S, 'LOOKS', 960, 900, { size: 50, color: 'ink' });
    }, { dur: 0.6 });
  }

  function wrong(S, c) {
    var L = F.look;
    var pos = c.v('pos', 0);
    var curIdx = clamp(Math.round(pos), 0, N_TOY - 1);

    drawStaircase(S, c);

    c.part('target', function () {
      var tx = bcx(TARGET_IDX);
      var topY = BASE - barH(TARGET_IDX);
      L.chip(S, TARGET, tx, 250, { color: 'a1', w: 170, h: 94, size: 54 });
      L.arrow(S, tx, 304, tx, topY - 16, { color: 'a1', w: 'data' });
    }, { wipe: 'down', dur: 0.45 });

    c.part('probe', function () {
      var px = bx(0) + pos * TS + TW / 2;
      L.arrow(S, px, 815, px, BASE + 16, { color: 'a1', w: 'data' });
      L.label(S, NAMES[curIdx], px, 865, { size: 48, color: 'ink' });
    }, { dur: 0.35 });

    c.part('count', function () {
      L.num(S, fmt(curIdx + 1, 0), 420, 225, { size: 155, color: 'a1' });
      L.label(S, 'LOOKS', 420, 330, { size: 46, color: 'ink' });
    }, { dur: 0.35 });

    c.part('failbar', function (q) {
      var bw = 1520 * q;
      L.block(S, 200, 810, bw, 76, { color: 'a1', tone: 0.85, seed: 'fb' });
      L.num(S, MILLION_STR, 960, 200, { size: 165, color: 'a1' });
      L.label(S, 'LOOKS MAX', 960, 345, { size: 48, color: 'ink' });
    }, { dur: 0.8 });
  }

  function sorted(S, c) {
    var L = F.look;
    drawStaircase(S, c);

    c.part('order', function (q) {
      var x1 = bcx(0), x2 = bcx(N_TOY - 1);
      var xe = x1 + (x2 - x1) * q;
      L.arrow(S, x1, 805, xe, 805, { color: 'a1', w: 'data' });
      L.label(S, 'A', x1, 865, { size: 52, color: 'ink' });
      if (q > 0.5) {
        L.label(S, 'O', x2, 865, { size: 52, color: 'ink' });
        L.label(S, 'IN ORDER', 960, 865, { size: 46, color: 'ink' });
      }
    }, { dur: 0.7 });

    c.part('term', function () {
      L.term(S, 'sorted', 960, 240, { size: 60 });
    }, { wipe: 'right', dur: 0.5 });
  }

  function drawHalveScene(S, c, targetName, opts) {
    var L = F.look;
    var lo = c.v('lo', 0);
    var hi = c.v('hi', N_TOY - 1);
    var mid = c.v('mid', MID_1);
    var step = c.v('step', 0);
    var loInt = clamp(Math.round(lo), 0, N_TOY - 1);
    var hiInt = clamp(Math.round(hi), 0, N_TOY - 1);
    var midInt = clamp(Math.round(mid), 0, N_TOY - 1);
    var remCount = Math.max(1, hiInt - loInt + 1);
    var targetX = opts && opts.targetX ? opts.targetX : 1060;
    var looksX = opts && opts.looksX ? opts.looksX : 1460;

    drawStaircase(S, c, { lo: lo, hi: hi });

    c.part('target', function () {
      L.chip(S, targetName, targetX, 190, { color: 'a1', w: 170, h: 92, size: 54 });
    }, { dur: 0.4 });

    c.part('mid', function () {
      var mx = bx(0) + mid * TS + TW / 2;
      var topY = BASE - barH(midInt);
      var lblY = Math.min(320, topY - 95);
      L.label(S, NAMES[midInt], mx, lblY, { size: 52, color: 'ink' });
      L.arrow(S, mx, lblY + 34, mx, topY - 16, { color: 'a1', w: 'data' });
    }, { dur: 0.4 });

    c.part('midterm', function () {
      L.term(S, 'midpoint', bcx(MID_1), 835, { size: 56 });
    }, { wipe: 'right', dur: 0.45 });

    c.part('span', function () {
      var x1 = bx(loInt);
      var x2 = bx(hiInt) + TW;
      var lbl = fmt(remCount, 0) + ' LEFT';
      L.brace(S, x1, 765, x2, 765, { side: -1, depth: 24, label: lbl, size: 46, color: 'a2' });
    }, { dur: 0.4 });

    c.part('looks', function () {
      L.num(S, fmt(Math.round(step), 0), looksX, 185, { size: 135, color: 'a1' });
      L.label(S, 'LOOKS', looksX, 278, { size: 44, color: 'ink' });
    }, { dur: 0.35 });

    c.part('bterm', function () {
      L.term(S, 'binary search', 960, 930, { size: 58 });
    }, { wipe: 'right', dur: 0.5 });
  }

  function halve(S, c) {
    drawHalveScene(S, c, TARGET, { targetX: 960, looksX: 1630 });
  }

  function second(S, c) {
    drawHalveScene(S, c, ALT_TARGET, { targetX: 640, looksX: 980 });
  }

  function scale(S, c) {
    var L = F.look;
    var k = c.v('k', 0);
    var FULL_W = 1400;
    var BX = 260;

    c.part('bar:0', function (q) {
      L.block(S, BX, 240, FULL_W * q, 100, { color: 'a2', tone: 0.78, seed: 's0' });
      L.label(S, MILLION_STR, 960, 195, { size: 52, color: 'ink' });
    }, { dur: 0.6 });

    c.part('bar:1', function (q) {
      var w1 = (FULL_W / 2) * q;
      L.line(S, BX + FULL_W / 2, 225, BX + FULL_W / 2, 575, { color: 'a1', w: 'guide' });
      L.block(S, BX, 450, w1, 100, { color: 'a1', tone: 0.78, seed: 's1' });
      L.label(S, '500,000', BX + FULL_W / 2 + 36, 500, { size: 52, color: 'ink', anchor: 'start' });
    }, { dur: 0.55 });

    c.part('bar:2', function (q) {
      var w2 = (FULL_W / 4) * q;
      L.line(S, BX + FULL_W / 4, 435, BX + FULL_W / 4, 785, { color: 'a1', w: 'guide' });
      L.block(S, BX, 660, w2, 100, { color: 'a2', tone: 0.82, seed: 's2' });
      L.label(S, '250,000', BX + FULL_W / 4 + 36, 710, { size: 52, color: 'ink', anchor: 'start' });
    }, { dur: 0.55 });

    c.part('ladder', function () {
      var rem = Math.max(1, Math.round(MILLION / Math.pow(2, k)));
      var rx = 200, rw = 760;
      L.line(S, rx, 560, rx + rw, 560, { color: 'ink', w: 'data' });
      for (var i = 0; i <= MAX_LOOKS_MILLION; i += 5) {
        var tx = rx + (i / MAX_LOOKS_MILLION) * rw;
        L.line(S, tx, 544, tx, 576, { color: 'ink', w: 'thin' });
        L.label(S, fmt(i, 0), tx, 616, { size: 42, color: 'ink' });
      }
      var frac = 1 / Math.pow(2, k);
      var bw = Math.max(28, rw * frac);
      L.block(S, rx, 410, bw, 110, { color: 'a2', tone: 0.8, seed: 'lad' });
      var mx = rx + (k / MAX_LOOKS_MILLION) * rw;
      L.disc(S, mx, 560, 18, { color: 'a1' });
      L.num(S, fmt(rem, 0), 580, 290, { size: 120, color: 'a2' });
      L.label(S, 'NAMES LEFT', 580, 380, { size: 44, color: 'ink' });
    }, { dur: 0.4 });

    c.part('hero', function () {
      L.under(S, { x: 1230, y: 585, w: 300, h: 24 });
      L.num(S, fmt(MAX_LOOKS_MILLION, 0), 1380, 495, { size: 220, color: 'a1' });
      L.label(S, 'LOOKS MAX', 1380, 665, { size: 50, color: 'ink' });
    }, { dur: 0.5 });
  }

  function formula(S, c) {
    var L = F.look;
    var row = L.eqRow(S, ['k', '=', '\\log_2', 'N'], 960, 540, { size: 140, gap: 76 });
    var kItem = row[0];
    var eqItem = row[1];
    var logItem = row[2];
    var nItem = row[3];

    c.part('n', function () {
      nItem.draw();
      var cx = nItem.box.cx;
      for (var i = 0; i < 4; i++) {
        var h = 34 + i * 18;
        L.block(S, cx - 64 + i * 34, 380 - h, 26, h, { color: 'a2', tone: 0.8, seed: 'fn' + i });
      }
      L.label(S, 'NAMES', cx, 695, { size: 46, color: 'ink' });
    }, { dur: 0.45 });

    c.part('eq', function () {
      eqItem.draw();
    }, { dur: 0.35 });

    c.part('k', function () {
      kItem.draw();
      var cx = kItem.box.cx;
      for (var i = 0; i < 4; i++) {
        L.disc(S, cx - 54 + i * 36, 330, 14, { color: 'a1' });
      }
      L.label(S, 'LOOKS', cx, 695, { size: 46, color: 'ink' });
    }, { dur: 0.45 });

    c.part('log', function () {
      logItem.draw();
      var cx = logItem.box.cx;
      L.block(S, cx - 110, 285, 220, 38, { color: 'a2', tone: 0.78, seed: 'fl1' });
      L.block(S, cx - 110, 338, 110, 38, { color: 'a1', tone: 0.85, seed: 'fl2' });
      L.label(S, 'HALVINGS', cx, 695, { size: 46, color: 'ink' });
    }, { dur: 0.45 });

    c.part('term', function () {
      L.term(S, 'logarithm', logItem.box.cx, 835, { size: 58 });
    }, { wipe: 'right', dur: 0.5 });
  }

  function breaks(S, c) {
    var L = F.look;
    var lo = c.v('lo', 0);
    var mid = c.v('mid', MID_1);
    var midInt = clamp(Math.round(mid), 0, N_TOY - 1);

    drawStaircase(S, c, { lo: lo, hi: N_TOY - 1, swap: true });

    c.part('target', function () {
      L.chip(S, TARGET, 960, 200, { color: 'a1', w: 170, h: 92, size: 54 });
    }, { dur: 0.4 });

    c.part('mid', function () {
      var mx = bx(0) + mid * TS + TW / 2;
      var topY = BASE - barH(midInt);
      L.label(S, NAMES[midInt], mx, topY - 95, { size: 52, color: 'ink' });
      L.arrow(S, mx, topY - 60, mx, topY - 16, { color: 'a1', w: 'data' });
    }, { dur: 0.4 });

    c.part('miss', function () {
      L.chip(S, 'MISSED', bcx(ALT_IDX), 860, { color: 'a1', w: 260, h: 96, size: 50 });
    }, { dur: 0.45 });
  }

  F.film({
    id: 'search',
    name: 'Binary search',
    voice: 'af_heart',
    shots: [
      {
        id: 'title',
        card: true,
        say: 'How can a computer find one name among a million in twenty looks?',
        draw: function (S) { F.look.card(S, ['Million names,', 'twenty looks']); }
      },
      {
        id: 'hook-list',
        scene: 'hook',
        draw: hook,
        beats: [
          { say: 'Imagine a list holding ' + MILLION_WORDS + ' names.', show: 'stack', focus: 'stack', cam: 'wide' },
          { say: 'Hidden inside is one name you want, Kai.', show: 'target', focus: 'target', cam: { on: [1040, 410], z: 1.32 } }
        ]
      },
      {
        id: 'hook-limit',
        scene: 'hook',
        draw: hook,
        beats: [
          { say: 'You get only ' + words(fmt(MAX_LOOKS_MILLION, 0)) + ' looks to find it.', show: 'limit', focus: 'limit', cam: 'wide' },
          { say: 'How can ' + words(fmt(MAX_LOOKS_MILLION, 0)) + ' looks ever cover so many names?', focus: ['stack', 'limit'], pause: 0.5 }
        ]
      },
      {
        id: 'wrong-try',
        scene: 'wrong',
        draw: wrong,
        beats: [
          { say: 'Test the obvious guess on ' + words(fmt(N_TOY, 0)) + ' names first.', show: 'row', focus: 'row', cam: 'wide' },
          { say: 'Suppose you are hunting for Kai near the right.', show: 'target', focus: ['row:10', 'target'], cam: { on: ['row:10', 'target'], z: 1.32 } }
        ]
      },
      {
        id: 'wrong-walk',
        scene: 'wrong',
        draw: wrong,
        beats: [
          { say: 'You start at the front and check one by one.', show: ['probe', 'count'], focus: ['probe', 'count'], cam: 'wide', set: { pos: { to: 4, over: 1.4 } } },
          { say: 'It takes ' + words(fmt(LINEAR_LOOKS, 0)) + ' looks just to reach Kai.', focus: ['probe', 'count'], set: { pos: { to: TARGET_IDX, over: 1.6 } } }
        ]
      },
      {
        id: 'wrong-fail',
        scene: 'wrong',
        draw: wrong,
        beats: [
          { say: 'On ' + MILLION_WORDS + ' names, that takes ' + MILLION_WORDS + ' looks.', hide: ['probe', 'count', 'target'], show: 'failbar', focus: 'failbar' },
          { say: 'Checking one by one fails our budget completely.', focus: 'failbar', pause: 0.6 }
        ]
      },
      {
        id: 'sorted-clue',
        scene: 'sorted',
        draw: sorted,
        beats: [
          { say: 'Why did we check every name along the way?', show: 'row', focus: 'row', cam: 'wide' },
          { say: 'Look closer: these names run in order from A to O.', show: 'order', focus: 'order' }
        ]
      },
      {
        id: 'sorted-term',
        scene: 'sorted',
        draw: sorted,
        beats: [
          { say: 'The books call an ordered list a sorted list.', show: 'term', focus: ['order', 'term'] },
          { say: 'Because it is sorted, one look splits the whole list.', hide: 'order', focus: ['row:7', 'term'], cam: { on: ['row:7', 'term'], z: 1.35 } }
        ]
      },
      {
        id: 'halve-step1',
        scene: 'halve',
        draw: halve,
        beats: [
          { say: 'Hunt for Kai again in these ' + words(fmt(N_TOY, 0)) + ' sorted names.', show: ['row', 'target'], focus: 'row', cam: 'wide' },
          { say: 'Skip the front and look right at the middle, Hal.', show: 'mid', focus: ['row:7', 'mid'], cam: { on: [960, 460], z: 1.32 } },
          { say: 'The books call this middle spot the midpoint.', show: 'midterm', focus: ['mid', 'midterm'], cam: 'wide' }
        ]
      },
      {
        id: 'halve-cut1',
        scene: 'halve',
        draw: halve,
        beats: [
          { say: 'Kai comes after Hal in the alphabet.', hide: 'midterm', show: ['span', 'looks'], focus: ['mid', 'target'], cam: 'wide' },
          { say: 'So all ' + words(fmt(LEFT_COUNT_1, 0)) + ' names up to Hal drop out at once.', set: { lo: 8, mid: MID_2, step: 1 }, focus: ['span', 'looks'] }
        ]
      },
      {
        id: 'halve-step2',
        scene: 'halve',
        draw: halve,
        beats: [
          { say: words(fmt(REM_1, 0)) + ' names remain, and the new midpoint is Leo.', focus: ['mid', 'target'], cam: { on: [1260, 480], z: 1.32 } },
          { say: 'Kai comes before Leo, so drop the right side.', set: { hi: 10, mid: MID_3, step: 2 }, focus: ['span', 'looks'], cam: 'wide' }
        ]
      },
      {
        id: 'halve-step3',
        scene: 'halve',
        draw: halve,
        beats: [
          { say: 'Only ' + words(fmt(REM_2, 0)) + ' names remain; the midpoint is Joe.', focus: ['mid', 'target'] },
          { say: 'Kai comes after Joe, leaving just ' + words(fmt(REM_3, 0)) + ' spot.', set: { lo: 10, mid: TARGET_IDX, step: 3 }, focus: ['span', 'looks'] }
        ]
      },
      {
        id: 'halve-found',
        scene: 'halve',
        draw: halve,
        beats: [
          { say: 'Look ' + words(fmt(BIN_LOOKS, 0)) + ' lands straight on Kai.', hide: ['span', 'mid'], set: { step: BIN_LOOKS }, focus: ['row:10', 'looks'], cam: { on: [1300, 470], z: 1.32 } },
          { say: 'Cutting the list in half each look is binary search.', hide: 'target', show: 'bterm', focus: ['looks', 'bterm'], cam: 'wide', pause: 0.6 }
        ]
      },
      {
        id: 'second-try',
        scene: 'second',
        draw: second,
        beats: [
          { say: 'Now test binary search on Dan near the left.', show: ['row', 'target'], focus: ['row:3', 'target'], cam: 'wide' },
          { say: 'Checking Hal rules out the right half on look ' + words(fmt(1, 0)) + '.', show: 'mid', set: { hi: 6, mid: ALT_IDX, step: 1 }, focus: ['mid', 'row:3'] }
        ]
      },
      {
        id: 'second-hit',
        scene: 'second',
        draw: second,
        beats: [
          { say: 'The next midpoint is Dan himself: found in ' + words(fmt(ALT_LOOKS, 0)) + ' looks.', show: 'looks', set: { step: ALT_LOOKS }, focus: ['row:3', 'looks'], cam: { on: [720, 460], z: 1.32 } },
          { say: 'At worst it needs ' + words(fmt(MAX_LOOKS_TOY, 0)) + ' looks, and often fewer.', cam: 'wide', focus: 'looks', pause: 0.5 }
        ]
      },
      {
        id: 'scale-cut',
        scene: 'scale',
        draw: scale,
        beats: [
          { say: 'Now watch what halving does to ' + MILLION_WORDS + ' names.', show: 'bar', focus: 'bar:0', cam: 'wide' },
          { say: 'Look ' + words(fmt(1, 0)) + ' cuts it down to ' + words(fmt(HALF_1, 0)) + '.', focus: ['bar:0', 'bar:1'] },
          { say: 'Look ' + words(fmt(2, 0)) + ' leaves only ' + words(fmt(HALF_2, 0)) + '.', focus: ['bar:1', 'bar:2'] }
        ]
      },
      {
        id: 'scale-twenty',
        scene: 'scale',
        draw: scale,
        beats: [
          { say: 'By look ' + words(fmt(10, 0)) + ', under a thousand remain; look ' + words(fmt(MAX_LOOKS_MILLION, 0)) + ' reaches ' + words(fmt(1, 0)) + '.', hide: 'bar', show: ['ladder', 'hero'], focus: 'ladder', set: { k: { to: MAX_LOOKS_MILLION, over: 1.8 } } },
          { say: words(fmt(MAX_LOOKS_MILLION, 0)) + ' looks conquer over ' + MILLION_WORDS + ' names.', hide: 'ladder', focus: 'hero', cam: { on: 'hero', z: 1.35 }, pause: 0.6 }
        ]
      },
      {
        id: 'formula-build',
        scene: 'formula',
        draw: formula,
        beats: [
          { say: 'Call N the number of names in your sorted list.', show: 'n', focus: 'n', cam: 'wide' },
          { say: 'Call k the most looks you could ever need.', show: ['eq', 'k'], focus: 'k' }
        ]
      },
      {
        id: 'formula-log',
        scene: 'formula',
        draw: formula,
        beats: [
          { say: 'How many times N halves is log base two of N.', show: 'log', focus: 'log' },
          { say: 'The books call that halving count a logarithm.', show: 'term', focus: ['log', 'term'], cam: { on: ['log', 'term'], z: 1.3 } },
          { say: 'For ' + MILLION_WORDS + ', that logarithm is ' + words(fmt(MAX_LOOKS_MILLION, 0)) + '.', cam: 'wide', focus: ['k', 'log'], pause: 0.6 }
        ]
      },
      {
        id: 'breaks-shuffle',
        scene: 'breaks',
        draw: breaks,
        beats: [
          { say: 'Now break one rule: scramble the ' + words(fmt(N_TOY, 0)) + ' names.', show: ['row', 'target'], focus: 'row', cam: 'wide' },
          { say: 'Kai sits on the left, out of alphabetical order.', focus: ['row:3', 'row:10'], cam: { on: [880, 480], z: 1.32 } }
        ]
      },
      {
        id: 'breaks-fail',
        scene: 'breaks',
        draw: breaks,
        beats: [
          { say: 'Binary search still checks the midpoint, Hal.', show: 'mid', focus: ['row:7', 'mid'], cam: { on: [960, 460], z: 1.32 } },
          { say: 'K comes after H, so it throws away Kai.', cam: 'wide', set: { lo: 8, mid: 11 }, focus: ['mid', 'row:3'] },
          { say: 'Without sorted order, binary search misses the target.', show: 'miss', focus: ['miss', 'row:3'], pause: 0.6 }
        ]
      },
      {
        id: 'end',
        card: true,
        say: 'Binary search halves a sorted list on every look.',
        draw: function (S) { F.look.card(S, ['Sorted list,', 'halve each look']); }
      }
    ]
  });
})();
