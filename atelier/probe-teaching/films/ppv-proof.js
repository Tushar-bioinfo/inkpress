/*
question:  Why does an 80% accurate cholera strip give only a 63.2% chance of cholera after a positive result?
hook:      one positive strip in your hand; of 38 positives, only 24 are sick
trap:      learners mix sensitivity (start from the sick) with PPV (start from the positive strip); the denominator swap 30 -> 38 on screen clears it
rungs:     2x2 count table (0), share = part / whole (0), sensitivity (0), PPV (0)
toy:       100 people, 30 sick, 70 healthy; strip: 24 true +, 6 missed, 14 false +, 56 true -
picture:   a row of 38 positive lines: 24 violet sick + 14 pink healthy
chain:     test 100 -> 24 sick light up -> 14 healthy also light up -> positives pile to 38 -> 24 / 38 shrinks
moments:   table: positive row lights; math: 6 missed fade while 14 healthy grow in, denominator counts 30 -> 38
terms:     sensitivity = share of sick people the strip catches; PPV (positive predictive value) = share of positive strips that are truly sick
breaks:    the 14 healthy positives come from the 70 healthy people; more healthy people -> more false positives -> lower PPV
remember:  80% starts from the sick person; 63.2% starts from the positive strip.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  var SICK = 30, HEALTHY = 70, N = SICK + HEALTHY;
  var TP = 24, FN = SICK - TP, FP = 14, TN = HEALTHY - FP;
  var POS = TP + FP, NEG = FN + TN;
  var SENS = 100 * TP / SICK, PPV = 100 * TP / POS;
  function w0(v) { return words(fmt(v, 0)); }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  var sSens = words(fmt(SENS, 0)), sPpv = words(fmt(PPV, 1));

  // ---- table scene ----
  function table(S, c) {
    var L = F.look;
    var t = L.table(S, {
      cols: ['DISEASE +', 'DISEASE −', 'TOTAL'],
      index: ['TEST +', 'TEST −', 'TOTAL'],
      rows: [[TP, FP, POS], [FN, TN, NEG], [SICK, HEALTHY, N]],
      cx: 960, cy: 540, size: 84, colW: 400, rowH: 170
    });
    c.part('table', function () { t.draw({ skip: [0] }); });
    c.part('row:pos', function () { t.row(0).draw({ kind: 'wash', color: 'a1' }); });
  }

  // ---- math scene ----
  var PITCH = 40, BW = 24, BH = 320, GAP = 70, TOP = 130;
  var X0 = (1920 - (TP * PITCH + GAP + FP * PITCH)) / 2;
  var X1 = X0 + TP * PITCH + GAP;
  function math(S, c) {
    var L = F.look;
    var k = c.v('k', 0), e = c.v('e', 0), g = c.v('g', 0);
    var den = Math.round(SICK + (POS - SICK) * e);
    var pct = 100 * TP / den;
    var row = L.eqRow(S, ['\\dfrac{' + TP + '}{' + den + '}', '=', fmt(pct, den === SICK ? 0 : 1) + '\\%'], 960, 770, { size: 140, gap: 44 });
    var frac = row[0].box;

    c.part('sick', function (q) {
      for (var i = 0; i < TP; i++) {
        var h = BH * Math.min(1, Math.max(0, q * 1.6 - i * 0.025));
        L.block(S, X0 + i * PITCH, TOP + BH - h, BW, h, { color: 'a2', seed: 's' + i });
      }
      L.label(S, TP + ' SICK', X0 + TP * PITCH / 2, TOP + BH + 56, { size: 56 });
    }, { dur: 1.2 });
    c.part('miss', function () {
      for (var i = 0; i < FN; i++) L.block(S, X1 + i * PITCH, TOP, BW, BH, { color: 'a2', tone: 0.25, seed: 'm' + i });
      L.label(S, FN + ' MISSED', X1 + FN * PITCH / 2, TOP + BH + 56, { size: 56 });
    });
    c.part('false', function () {
      for (var i = 0; i < FP; i++) {
        var h = BH * Math.min(1, Math.max(0, k * 1.8 - i * 0.055));
        L.block(S, X1 + i * PITCH, TOP + BH - h, BW, h, { color: 'a1', seed: 'f' + i });
      }
      L.label(S, FP + ' HEALTHY', X1 + FP * PITCH / 2, TOP + BH + 56, { size: 56 });
    });
    c.part('grow', function () {
      L.mark(S, { x: frac.x - 20, y: frac.cy + 6, w: frac.w + 40, h: frac.h / 2 + 4 });
    }, { tie: 'eq' });
    c.part('eq', function () { row.forEach(function (r) { r.draw(); }); });
    c.part('term:sens', function () { L.term(S, 'sensitivity', 960, 975); });
    c.part('term:ppv', function () { L.term(S, 'PPV', 960, 975); });
  }

  F.film({ id: 'ppv-proof', name: 'Why 80% drops to 63%', voice: 'af_heart', allow: ['filmSize'],
    pronounce: { PPV: 'P P V' },
    shots: [
      { id: 'title', card: true,
        say: 'A cholera strip is ' + sSens + ' percent accurate. Why is a positive right only ' + w0(Math.floor(PPV)) + ' percent?',
        draw: function (S) { F.look.card(S, ['Why 80% drops', 'to 63%']); } },

      { id: 'table', scene: 'table', draw: table, beats: [
        { say: 'Test ' + w0(N) + ' people. ' + cap(w0(SICK)) + ' are sick.',
          show: 'table', focus: 'table', cam: 'wide' },
        { say: 'Look at the positive row. ' + cap(w0(TP)) + ' sick and ' + w0(FP) + ' healthy people test positive.',
          show: 'row:pos', focus: 'row:pos' } ] },

      { id: 'ask', scene: 'table', draw: table, think: 4,
        say: 'You hold a positive strip. How many of these ' + w0(POS) + ' are really sick?',
        focus: 'row:pos' },

      { id: 'math', scene: 'math', draw: math, beats: [
        { say: 'Start from the ' + w0(SICK) + ' sick. The strip catches ' + w0(TP) + ' and misses ' + w0(FN) + '.',
          show: ['sick', 'miss'], focus: ['sick', 'miss'], cam: 'wide' },
        { say: cap(w0(TP)) + ' divided by ' + w0(SICK) + ' is ' + sSens + ' percent. That share is the sensitivity.',
          show: ['eq', 'term:sens'], focus: ['eq', 'term:sens'] },
        { say: 'Now start from the positive strips. ' + cap(w0(TP)) + ' plus ' + w0(FP) + ' is ' + w0(POS) + '.',
          hide: ['miss', 'term:sens'], show: 'false', set: { k: 1, over: 2.4 }, focus: ['sick', 'false'] },
        { say: cap(w0(TP)) + ' divided by ' + w0(POS) + ' is ' + sPpv + ' percent. This is the positive predictive value, or PPV.',
          show: 'term:ppv', set: { e: 1, over: 2 }, focus: ['eq', 'term:ppv'], pause: 'land' } ] },

      { id: 'why', scene: 'math', draw: math,
        say: cap(w0(FP)) + ' healthy people now sit inside the ' + w0(POS) + '. A bigger denominator gives a smaller share.',
        hide: 'term:ppv', show: 'grow', focus: ['false', 'eq'], pause: 'land' }
    ] });
})();
