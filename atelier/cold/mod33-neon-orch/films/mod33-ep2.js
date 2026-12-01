/*
question:  Why does changing disease prevalence flip PPV while sensitivity and specificity stay fixed?
hook:      The exact same ninety-percent cholera test strip turns pink on a patient: in a rare-disease clinic it is wrong over half the time, yet in a severe outbreak it is right nine times in ten.
trap:      Learners expect a test's ninety-percent sensitivity to mean a ninety-percent chance a positive patient is sick, and miss how healthy false alarms outnumber true cases when disease is rare.
rungs:
  - Episode 1 column/row split (profile: taught in Ep 1 -> 1-beat visual recall of Se/Sp columns vs PPV/NPV rows)
  - prevalence as a count fraction (profile: rate=0 -> built from counts: fifty sick out of one thousand equals five percent)
  - reconstructing a 2x2 table from (N, P, Se, Sp) (profile: tables worked step-by-step -> built cell by cell with every middle product spoken)
  - fixed-height proportional area mosaic (profile: 0 -> geometric proof showing Se/Sp heights locked while column width P slides)
  - Bayes PPV derivation from known Ep 1 fractions (profile: prefers derivation from known forms -> P cancels in Se, stays in PPV)
  - clinical case definition & pre-test probability (profile: 0 -> triage gate narrows cohort to boost prevalence and PPV)
  - rare-disease & confirmatory diagnosis cases (profile: 0 -> Yellow Fever N=1,000 P=2% and NIPT 99% trap -> CVS/amniocentesis & culture/PCR)
toy:       Cholera RDT sweep (N=1,000, Se=90%, Sp=94%) sweeping prevalence from 5% (TP=45, FP=57 -> PPV=44.12%, NPV=99.44%) through 25% (PPV=83.33%) to 45% (TP=405, FP=33 -> PPV=92.47%, NPV=91.99%). Case definition shift: 5/100 (5%, PPV=44.1%) -> 5/20 (25%, PPV=83.3%).
picture:   The rapid lateral-flow screening cassette and its magnified capture antibodies alongside the sliding-wall proportional area mosaic.
anatomy:
  - rounded matte plastic cassette housing with grip ribs
  - circular sample well* (receives one specimen drop)
  - conjugate pad + porous nitrocellulose membrane
  - test line T* with anchored Y-shaped capture antibodies* and control line C
  - sliding proportional area mosaic (fixed vertical Se=90% and Sp=94% heights*, moving vertical prevalence divider P*)
  - confirmatory laboratory microtube* (gold-standard PCR, culture, CVS, or amniocentesis)
medium:    Capillary fluid carries antigen molecules or cross-reacting debris across fixed Y-shaped capture antibodies at the test line, while in the tested crowd the vertical boundary between sick and healthy columns slides left or right with prevalence.
scales:    wide (two clinical chairs and whole cassette) · micro (L.lens on Y-antibodies proving chemistry ignores prevalence) · macro (1,000-patient mosaic & prevalence sweep curve)
chain:
  - Y-antibodies only check one drop at a time -> capture rates Se=90% and Sp=94% stay locked (micro lens)
  - prevalence shifts the crowd mix -> narrow sick column meets wide healthy column at low P (mosaic sweeps 5% -> 45%)
  - healthy false-alarm strip stays wide while sick slice shrinks -> PPV drops while NPV rises (sweep plot + Bayes algebra)
  - tightening the clinical case definition removes mild healthy patients -> pre-test prevalence and PPV rise (triage gate)
  - positive screens feed slower gold-standard tests -> false alarms are cleared before invasive care (two-stage lab tube)
doubts:
  - why don't sensitivity and specificity change when the outbreak grows? -> micro lens shows antibody binding depends only on the drop, and algebra cancels P
  - how can a 94% specific test give mostly false positives at 5% prevalence? -> mosaic shows 6% of 950 (57 FP) wider than 90% of 50 (45 TP)
  - how can clinicians raise PPV without changing the test strip? -> triage gate tightens case definition from 5/100 to 5/20 (25%)
  - why is a 99% accurate NIPT screen only a coin flip at 1% prevalence? -> twin equal bars show 99 TP vs 99 FP (50% PPV)
moments:
  - mosaic_sweep: vertical prevalence divider glides smoothly from 5% to 45% while Se and Sp heights remain visibly pinned
  - sweep_plot: flat 90% and 94% dashed lines contrast against climbing PPV and falling NPV across 5% to 45%
  - case_definition: triage gate sweeps across 100 patients to isolate 20 severe cases and double PPV
  - nipt_trap: equal 99 pink and 99 violet columns rise side by side to shatter the 99% accuracy claim
terms:
  - Prevalence: share of people in a tested group who truly have the disease
  - Pre-test probability: chance a patient truly has the disease before the screening test runs
  - Clinical case definition: symptom rules choosing who gets tested, raising pre-test probability
  - Confirmatory diagnosis: slower, highly specific lab test (PCR, culture, CVS, amniocentesis) that verifies a positive screen
  - Two-stage testing: fast sensitive screen first, followed by specific diagnostic confirmation on positives
breaks:    Yellow Fever weekly clinic (N=1,000, P=2%, Se=95%, Sp=90% -> 19 TP vs 98 FP -> PPV=16.24%) and NIPT private marketing (N=10,000, P=1%, Se=99%, Sp=99% -> 99 TP vs 99 FP -> PPV=50.0% coin flip).
remember:  Sensitivity and specificity belong to the test strip; predictive values shift with the crowd you test.
*/
(function () {
  var F = Fable;
  var K = F.kit;
  var fmt = K.fmt;
  var words = K.words;
  var M = (typeof MOD33 !== 'undefined' ? MOD33 : (F.mod33 || window.MOD33));

  var C5 = M.DATA.choleraSweep[0];
  var C15 = M.DATA.choleraSweep[1];
  var C25 = M.DATA.choleraSweep[2];
  var C35 = M.DATA.choleraSweep[3];
  var C45 = M.DATA.choleraSweep[4];
  var YFW = M.DATA.yellowFeverWeekly;
  var NIPT = M.DATA.niptTrap;

  function wInt(v) { return words(fmt(v, 0)); }
  function wPct(v, d) { return words(fmt(v * 100, d == null ? 0 : d)) + ' percent'; }
  function wDec(v, d) { return words(fmt(v, d == null ? 2 : d)); }

  function cholAt(p) {
    var dis = 1000 * p;
    var well = 1000 - dis;
    var tp = 0.90 * dis;
    var fn = dis - tp;
    var tn = 0.94 * well;
    var fp = well - tn;
    var pos = tp + fp;
    var neg = fn + tn;
    return {
      n: 1000,
      prev: p,
      dis: dis,
      well: well,
      tp: tp,
      fn: fn,
      tn: tn,
      fp: fp,
      pos: pos,
      neg: neg,
      sens: 0.90,
      spec: 0.94,
      ppv: pos > 0 ? tp / pos : 0,
      npv: neg > 0 ? tn / neg : 0
    };
  }

  /* Scene 2: 1-beat Episode 1 recall + shifting crowd preview */
  function drawRecall(S, c) {
    var L = Fable.look;
    var shiftP = c.v('shiftP', 0);

    c.part('rc:strip', function () {
      M.drawCassette(S, { x: 455, y: 515, k: 0.86, turn: 0 }, {
        name: 'rc-rdt', wick: 1, tBand: 1, cBand: 1, flowT: c.now
      });
      L.label(S, 'SAME TEST STRIP', 455, 700, { size: 42, color: 'a2' });
    });

    c.part('rc:quads', function () {
      L.label(S, 'COLUMNS', 1345, 165, { size: 42, color: 'a1' });
      M.drawMini2x2(S, 1155, 275, 92, 'sens');
      L.eq(S, 'Se = 90\\%', 1155, 385, { size: 54, color: 'a1' });
      M.drawMini2x2(S, 1535, 275, 92, 'spec');
      L.eq(S, 'Sp = 94\\%', 1535, 385, { size: 54, color: 'a2' });

      L.line(S, 1005, 485, 1685, 485, { color: 'a2', w: 'thin' });

      L.label(S, 'ROWS', 1345, 560, { size: 42, color: 'a2' });
      M.drawMini2x2(S, 1155, 675, 92, 'ppv');
      L.eq(S, 'PPV = ?', 1155, 785, { size: 54, color: 'a1' });
      M.drawMini2x2(S, 1535, 675, 92, 'npv');
      L.eq(S, 'NPV = ?', 1535, 785, { size: 54, color: 'a2' });
    });

    c.part('rc:shift', function () {
      var bx = 1045, bw = 600, by = 545, bh = 58;
      var curP = 5 + 40 * shiftP;
      var mx = bx + bw * (0.05 + 0.90 * shiftP);
      L.chip(S, '5% RARE', 1150, 355, { color: 'a2', tone: 0.14, w: 250, h: 105, size: 40 });
      L.chip(S, '45% SURGE', 1545, 355, { color: 'a1', tone: 0.18, w: 270, h: 105, size: 40 });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'rc-bg' });
      L.block(S, bx, by, Math.max(24, mx - bx), bh, { color: 'a1', tone: 0.72, seed: 'rc-fg' });
      L.disc(S, mx, by + bh / 2, 18, { color: 'a1' });
      L.num(S, fmt(curP, 0) + '%', 1345, 745, { size: 125, color: 'a1' });
    });
  }

  /* Scene 3: Physician-patient framing (How worried? vs How reassured?) */
  function drawChair(S, c) {
    var L = Fable.look;
    var tPos = c.v('tPos', 0);
    var cNeg = c.v('cNeg', 0);

    c.part('lane:pos', function () {
      M.drawCassette(S, { x: 520, y: 270, k: 0.72, turn: 0 }, {
        name: 'ch-pos', wick: 1, tBand: tPos, cBand: 1, flowT: c.now
      });
      L.arrow(S, 520, 375, 520, 470, { color: 'a1', w: 5 });
      L.term(S, 'PPV', 520, 535, { size: 52 });
      L.label(S, 'HOW WORRIED?', 520, 660, { size: 46, color: 'a1' });
    });

    c.part('lane:neg', function () {
      M.drawCassette(S, { x: 1400, y: 270, k: 0.72, turn: 0 }, {
        name: 'ch-neg', wick: 1, tBand: 0, cBand: cNeg, flowT: c.now
      });
      L.arrow(S, 1400, 375, 1400, 470, { color: 'a2', w: 5 });
      L.term(S, 'NPV', 1400, 535, { size: 52 });
      L.label(S, 'HOW REASSURED?', 1400, 660, { size: 46, color: 'a2' });
    });

    c.part('dep:note', function () {
      L.chip(S, 'DEPENDS ON CROWD', 960, 865, {
        color: 'a1', tone: 0.16, w: 540, h: 120, size: 44
      });
    });
  }

  /* Scene 4: Micro capture-line lens (fixed biology vs changing town prevalence) */
  function drawMicro(S, c) {
    var L = Fable.look;
    var pose = { x: 350, y: 520, k: 0.76, turn: 0 };
    var tPos = M.cassetteAnchor(pose, 28, 0);
    var mode = c.v('mode', 0);
    var bind = c.v('bind', 0.9);
    var tb = c.v('tb', 1);
    var prevPct = c.v('prevPct', 5);

    c.part('rdt', function () {
      M.drawCassette(S, pose, {
        name: 'mic-rdt', wick: 1, tBand: tb, cBand: 1, flowT: c.now
      });
    });

    c.part('mic:lens', function () {
      L.lens(S, { at: tPos, r: 32, to: [920, 520], R: 245 }, function (Z) {
        M.drawMicroCapture(S, Z, tPos, 32, { mode: mode, bind: bind, t: c.now });
      });
    });

    c.part('mic:sick', function () {
      var b = L.chip(S, 'SICK DROP', 1425, 420, { color: 'a1', tone: 0.16, w: 300, h: 110, size: 42 });
      L.eq(S, 'Se = 90\\%', 1425, 585, { size: 68, color: 'a1' });
      L.arrow(S, b.x - 14, b.cy, 1180, 465, { color: 'a1', w: 5 });
    }, { tie: 'mic:lens' });

    c.part('mic:well', function () {
      var b = L.chip(S, 'WELL DROP', 1390, 420, { color: 'a2', tone: 0.16, w: 280, h: 110, size: 42 });
      L.eq(S, 'Sp = 94\\%', 1390, 585, { size: 68, color: 'a2' });
      L.arrow(S, b.x - 14, b.cy, 1180, 465, { color: 'a2', w: 5 });
    }, { tie: 'mic:lens' });

    c.part('town:prev', function () {
      L.label(S, 'TOWN PREVALENCE', 1525, 315, { size: 42, color: 'a1' });
      L.num(S, fmt(prevPct, 0) + '%', 1525, 480, { size: 165, color: 'a1' });
      L.eq(S, 'Se = 90\\%\\;\\;Sp = 94\\%', 1525, 675, { size: 48, color: 'a2' });
    });
  }

  /* Scenes 5, 6, 7, 8: Prevalence from counts + 2x2 reconstruction + low-P PPV/NPV */
  function drawRecon(S, c) {
    var L = Fable.look;
    var step = Math.round(c.v('rStep', 0));
    var pFill = c.v('pFill', 0);
    var qPop = c.v('qPop', 0);
    var barP5 = c.v('barP5', 0);
    var barN5 = c.v('barN5', 0);

    var blanks = {};
    if (step < 1) { blanks.dis = '?'; blanks.well = '?'; }
    if (step < 2) { blanks.tp = '?'; blanks.fn = '?'; }
    if (step < 3) { blanks.tn = '?'; }
    if (step < 4) { blanks.fp = '?'; blanks.pos = '?'; blanks.neg = '?'; }

    var tblObj = M.make2x2(S, C5, {
      cx: 560, cy: 550, colW: 175, rowH: 105, size: 44, seed: 'trc5',
      col0: 'CHOLERA +', col1: 'NO CHOLERA', blanks: blanks
    });
    var tbl = tblObj.table;

    c.part('tbl:r', function () {
      tbl.draw({
        each: function (r, col) {
          if (step === 1 && r === 2 && (col === 0 || col === 1)) {
            return { kind: col === 0 ? 'key' : 'wash', color: col === 0 ? 'a1' : 'a2', tone: 0.20 };
          }
          if (step === 2 && col === 0 && r >= 0) {
            return { kind: r === 0 ? 'key' : 'wash', color: 'a1', tone: r === 0 ? 0.22 : 0.12 };
          }
          if (step === 3 && col === 1 && r === 1) {
            return { kind: 'key', color: 'a2', tone: 0.22 };
          }
          if (step === 4 && col === 1 && r === 0) {
            return { kind: 'key', color: 'a2', tone: 0.22 };
          }
          if (step === 5 && r === 0 && col >= 0) {
            return { kind: col === 0 ? 'key' : 'wash', color: 'a1', tone: col === 0 ? 0.22 : 0.12 };
          }
          if (step === 6 && r === 1 && col >= 0) {
            return { kind: col === 1 ? 'key' : 'wash', color: 'a2', tone: col === 1 ? 0.22 : 0.12 };
          }
          return { kind: 'plain' };
        }
      });
    });

    c.part('calc:prev', function () {
      var bx = 1070, by = 485, bw = 560, bh = 68;
      L.term(S, 'PREVALENCE', bx + bw / 2, 200, { size: 52 });
      L.eq(S, '\\frac{50}{1{,}000} = 5\\%', bx + bw / 2, 355, { size: 74, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'pv5-bg' });
      L.block(S, bx, by, Math.max(12, bw * 0.05) * pFill, bh, { color: 'a1', tone: 0.90, seed: 'pv5-fg' });
      L.label(S, 'CHOLERA PATIENTS', bx + bw / 2, by + bh + 56, { size: 42, color: 'a1' });
    });

    c.part('calc:cols', function () {
      L.label(S, 'COLUMN TOTALS', 1350, 275, { size: 46, color: 'a2' });
      L.eq(S, '0.05 \\times 1{,}000 = 50', 1350, 445, { size: 68, color: 'a1' });
      L.eq(S, '1{,}000 - 50 = 950', 1350, 605, { size: 68, color: 'a2' });
    });

    c.part('calc:tpfn', function () {
      L.label(S, 'CHOLERA COLUMN', 1350, 275, { size: 46, color: 'a1' });
      L.eq(S, '0.90 \\times 50 = 45\\;TP', 1350, 445, { size: 66, color: 'a1' });
      L.eq(S, '50 - 45 = 5\\;FN', 1350, 605, { size: 66, color: 'a1' });
    });

    c.part('calc:tn', function () {
      L.label(S, 'HEALTHY COLUMN', 1350, 290, { size: 46, color: 'a2' });
      L.eq(S, '0.94 \\times 950 = 893\\;TN', 1350, 480, { size: 66, color: 'a2' });
    });

    c.part('calc:fprow', function () {
      L.label(S, 'FALSE ALARMS & ROWS', 1350, 250, { size: 44, color: 'a2' });
      L.eq(S, '950 - 893 = 57\\;FP', 1350, 405, { size: 64, color: 'a2' });
      L.eq(S, '45 + 57 = 102\\;POS', 1350, 555, { size: 64, color: 'a1' });
      L.eq(S, '5 + 893 = 898\\;NEG', 1350, 705, { size: 64, color: 'a2' });
    });

    c.part('calc:ask', function () {
      L.label(S, 'POSITIVE TEST', 1350, 270, { size: 46, color: 'a1' });
      L.eq(S, '\\frac{45}{45 + 57} = \\frac{45}{102}', 1350, 445, { size: 68, color: 'a1' });
      L.num(S, '?', 1350, 680, { size: 120 + 80 * qPop, color: 'a1' });
    });

    c.part('calc:ppv5', function () {
      var bx = 1070, by = 485, bw = 560, bh = 68;
      var wTP = bw * (C5.tp / C5.pos) * barP5;
      var wFP = bw * (C5.fp / C5.pos) * barP5;
      L.term(S, 'PPV AT 5%', bx + bw / 2, 200, { size: 50 });
      L.eq(S, '\\frac{45}{102} = 44.12\\%', bx + bw / 2, 360, { size: 72, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'p5-bg' });
      L.block(S, bx, by, wTP, bh, { color: 'a1', tone: 0.90, seed: 'p5-tp' });
      L.block(S, bx + wTP, by, wFP, bh, { color: 'a2', tone: 0.56, seed: 'p5-fp' });
      L.label(S, '45 TRUE · 57 FALSE', bx + bw / 2, by + bh + 56, { size: 42, color: 'a2' });
    });

    c.part('calc:npv5', function () {
      var bx = 1070, by = 485, bw = 560, bh = 68;
      var wTN = bw * (C5.tn / C5.neg) * barN5;
      L.term(S, 'NPV AT 5%', bx + bw / 2, 200, { size: 50 });
      L.eq(S, '\\frac{893}{898} = 99.44\\%', bx + bw / 2, 360, { size: 72, color: 'a2' });
      L.block(S, bx, by, bw, bh, { color: 'a1', tone: 0.25, seed: 'n5-bg' });
      L.block(S, bx, by, wTN, bh, { color: 'a2', tone: 0.88, seed: 'n5-tn' });
      L.label(S, '893 TRUE · 5 MISSED', bx + bw / 2, by + bh + 56, { size: 42, color: 'a2' });
    });
  }

  /* Scene 6: Fixed-height proportional area mosaic (P sweeps 5% -> 45%) */
  function drawMosaic(S, c) {
    var L = Fable.look;
    var prev = c.v('prev', 0.05);
    var st = cholAt(prev);

    var MX = 275, MY = 235, MW = 800, MH = 550, GAP = 14;
    var innerW = MW - GAP;
    var wDis = innerW * prev;
    var wWell = innerW * (1 - prev);
    var xDis = MX;
    var xWell = MX + wDis + GAP;

    var hTP = MH * 0.90;
    var hFN = MH - hTP;
    var hFP = MH * 0.06;
    var hTN = MH - hFP;

    c.part('mos:grid', function () {
      /* Left column: Sick (TP top 90%, FN bottom 10%) */
      L.block(S, xDis, MY, wDis, hTP, { color: 'a1', tone: 0.86, seed: 'ms-tp' });
      L.block(S, xDis, MY + hTP, wDis, hFN, { color: 'a1', tone: 0.20, seed: 'ms-fn' });

      /* Right column: Healthy (FP top 6%, TN bottom 94%) */
      L.block(S, xWell, MY, wWell, hFP, { color: 'a2', tone: 0.82, seed: 'ms-fp' });
      L.block(S, xWell, MY + hFP, wWell, hTN, { color: 'a2', tone: 0.16, seed: 'ms-tn' });

      /* Sliding vertical divider marker */
      L.line(S, xDis + wDis + GAP / 2, MY - 14, xDis + wDis + GAP / 2, MY + MH + 14, {
        color: 'a1', w: 5
      });

      L.label(S, 'PREVALENCE ' + fmt(prev * 100, 0) + '%', MX + MW / 2, 175, { size: 46, color: 'a1' });
      L.label(S, 'SICK ' + fmt(Math.round(st.dis), 0), MX, MY + MH + 45, {
        size: 42, color: 'a1', anchor: 'start'
      });
      L.label(S, 'WELL ' + fmt(Math.round(st.well), 0), MX + MW, MY + MH + 45, {
        size: 42, color: 'a2', anchor: 'end'
      });
    });

    c.part('mos:locks', function () {
      L.gap(S, MX - 26, MY, MY + hTP, { color: 'a1', side: -1 });
      L.label(S, 'SE 90%', MX - 54, MY + hTP / 2, { size: 42, color: 'a1', anchor: 'end' });

      L.gap(S, MX + MW + 26, MY + hFP, MY + MH, { color: 'a2', side: 1 });
      L.label(S, 'SP 94%', MX + MW + 54, MY + hFP + hTN / 2, { size: 42, color: 'a2', anchor: 'start' });
    });

    c.part('mos:read', function () {
      var rx = 1320, rw = 470, bh = 56;
      var wTPbar = rw * st.ppv;
      var wFPbar = rw - wTPbar;
      var wTNbar = rw * st.npv;

      L.label(S, 'PPV', rx, 255, { size: 44, color: 'a1', anchor: 'start' });
      L.num(S, fmt(st.ppv * 100, 1) + '%', rx + rw, 260, { size: 92, color: 'a1', anchor: 'end' });
      L.block(S, rx, 340, wTPbar, bh, { color: 'a1', tone: 0.90, seed: 'mr-tp' });
      L.block(S, rx + wTPbar, 340, wFPbar, bh, { color: 'a2', tone: 0.56, seed: 'mr-fp' });
      L.eq(S, fmt(Math.round(st.tp), 0) + '\\;TP\\;\\;vs\\;\\;' + fmt(Math.round(st.fp), 0) + '\\;FP', rx + rw / 2, 448, {
        size: 50, color: 'a1'
      });

      L.label(S, 'NPV', rx, 585, { size: 44, color: 'a2', anchor: 'start' });
      L.num(S, fmt(st.npv * 100, 1) + '%', rx + rw, 590, { size: 92, color: 'a2', anchor: 'end' });
      L.block(S, rx, 670, rw, bh, { color: 'a1', tone: 0.24, seed: 'mr-fn' });
      L.block(S, rx, 670, wTNbar, bh, { color: 'a2', tone: 0.88, seed: 'mr-tn' });
      L.eq(S, fmt(Math.round(st.tn), 0) + '\\;TN\\;\\;vs\\;\\;' + fmt(Math.round(st.fn), 0) + '\\;FN', rx + rw / 2, 778, {
        size: 50, color: 'a2'
      });
    });
  }

  /* Scene 7: Plain open-paper prevalence sweep plot (5% to 45%) */
  function drawSweepPlot(S, c) {
    var L = Fable.look;
    var uP = c.v('uP', 0);
    var uN = c.v('uN', 0);

    var AX_BOX = { x: 205, y: 185, w: 960, h: 660 };
    var axCfg = {
      x: { dom: [0, 50], ticks: [5, 25, 45], label: 'PREVALENCE (%)' },
      y: { dom: [0, 100], ticks: [0, 50, 100], label: 'RATE (%)' }
    };
    var ax = L.axes(S, AX_BOX, Object.assign({ measure: true }, axCfg));

    var sweepStops = [5, 15, 25, 35, 45];
    var curP_ppv = 5 + 40 * uP;
    var curP_npv = 5 + 40 * uN;

    function curvePts(metric, pMax) {
      var pts = [];
      var steps = 40;
      for (var i = 0; i <= steps; i++) {
        var pVal = 5 + (pMax - 5) * (i / steps);
        var st = cholAt(pVal / 100);
        pts.push([ax.sx(pVal), ax.sy(st[metric] * 100)]);
      }
      return pts;
    }

    c.part('ax', function () {
      L.axes(S, AX_BOX, axCfg);
    });

    c.part('plt:fixed', function () {
      L.line(S, ax.sx(5), ax.sy(94), ax.sx(45), ax.sy(94), { color: 'a2', w: 4.5, dash: [12, 8] });
      L.line(S, ax.sx(5), ax.sy(90), ax.sx(45), ax.sy(90), { color: 'a1', w: 4.5, dash: [12, 8] });

      L.eq(S, 'Sp = 94\\%', 1610, 210, { size: 54, color: 'a2' });
      L.arrow(S, 1465, 210, ax.sx(45) + 14, ax.sy(94), { color: 'a2', w: 4 });

      L.eq(S, 'Se = 90\\%', 1610, 345, { size: 54, color: 'a1' });
      L.arrow(S, 1465, 345, ax.sx(45) + 14, ax.sy(90), { color: 'a1', w: 4 });
    });

    c.part('plt:ppv', function () {
      var pts = curvePts('ppv', curP_ppv);
      if (pts.length >= 2) {
        L.path(S, pts, { color: 'a1', w: 6.5, wobble: 0 });
      }
      for (var i = 0; i < sweepStops.length; i++) {
        var pv = sweepStops[i];
        if (curP_ppv + 0.01 >= pv) {
          var v = cholAt(pv / 100).ppv * 100;
          L.disc(S, ax.sx(pv), ax.sy(v), pv === Math.round(curP_ppv) || (uP > 0.98 && pv === 45) ? 16 : 12, { color: 'a1' });
        }
      }
      var livePpv = cholAt(curP_ppv / 100).ppv * 100;
      L.disc(S, ax.sx(curP_ppv), ax.sy(livePpv), 18, { color: 'a1' });

      L.label(S, 'PPV RISES', 1610, 500, { size: 44, color: 'a1' });
      L.eq(S, fmt(livePpv, 1) + '\\%', 1610, 578, { size: 72, color: 'a1' });
    });

    c.part('plt:npv', function () {
      var pts = curvePts('npv', curP_npv);
      if (pts.length >= 2) {
        L.path(S, pts, { color: 'a2', w: 6.5, wobble: 0 });
      }
      for (var i = 0; i < sweepStops.length; i++) {
        var pv = sweepStops[i];
        if (curP_npv + 0.01 >= pv) {
          var v = cholAt(pv / 100).npv * 100;
          L.disc(S, ax.sx(pv), ax.sy(v), 12, { color: 'a2' });
        }
      }
      var liveNpv = cholAt(curP_npv / 100).npv * 100;
      L.disc(S, ax.sx(curP_npv), ax.sy(liveNpv), 18, { color: 'a2' });

      L.label(S, 'NPV FALLS', 1610, 705, { size: 44, color: 'a2' });
      L.eq(S, fmt(liveNpv, 1) + '\\%', 1610, 783, { size: 72, color: 'a2' });
    });
  }

  /* Scene 8: Bayes PPV derivation from Episode 1 fractions */
  function drawFormula(S, c) {
    var L = Fable.look;
    var cancelQ = c.v('cancelQ', 0);
    var mixQ = c.v('mixQ', 0);

    c.part('eq:known', function () {
      M.drawMini2x2(S, 540, 325, 96, 'sens');
      L.eq(S, 'Se = \\frac{TP}{TP + FN}', 540, 500, { size: 74, color: 'a1' });
      L.label(S, 'COLUMN: SICK', 540, 650, { size: 42, color: 'a1' });

      M.drawMini2x2(S, 1380, 325, 96, 'ppv');
      L.eq(S, 'PPV = \\frac{TP}{TP + FP}', 1380, 500, { size: 74, color: 'a1' });
      L.label(S, 'ROW: POSITIVE', 1380, 650, { size: 42, color: 'a1' });
    });

    c.part('eq:seCancel', function () {
      L.label(S, 'SUBSTITUTE P', 960, 250, { size: 46, color: 'a2' });
      L.eq(S, 'Se = \\frac{Se \\cdot P \\cdot N}{P \\cdot N} = Se', 960, 445, { size: 80, color: 'a1' });
      if (cancelQ > 0.15) {
        var u = Math.min(1, (cancelQ - 0.15) / 0.85);
        L.line(S, 975, 420, 975 + 115 * u, 372, { color: 'a1', w: 5, lint: false });
        L.line(S, 905, 520, 905 + 115 * u, 472, { color: 'a1', w: 5, lint: false });
      }
      L.chip(S, 'P CANCELS', 960, 680, { color: 'a1', tone: 0.16, w: 360, h: 110, size: 44 });
    });

    c.part('eq:ppvBayes', function () {
      L.label(S, 'MIX BOTH COLUMNS', 960, 235, { size: 46, color: 'a2' });
      L.eq(S, 'PPV = \\frac{Se \\cdot P}{Se \\cdot P + (1 - Sp)(1 - P)}', 960, 435, { size: 68, color: 'a1' });
      if (mixQ > 0.2) {
        L.arrow(S, 1080, 605, 1130, 505, { color: 'a1', w: 5 });
      }
      L.chip(S, 'P REMAINS', 960, 680, { color: 'a1', tone: 0.16, w: 360, h: 110, size: 44 });
    });
  }

  /* Scene 9: Tightening clinical case definition boosts pre-test probability */
  function drawCaseDef(S, c) {
    var L = Fable.look;
    var tight = c.v('tight', 0);
    var cdBar = c.v('cdBar', 0);

    var cols = 10, rows = 10, s = 38, gap = 14;
    var x0 = 210, y0 = 230;
    var totalW = cols * s + (cols - 1) * gap;
    var totalH = rows * s + (rows - 1) * gap;
    var gateRight = x0 + totalW + 16 - (8 * (s + gap)) * tight;

    c.part('cd:crowd', function () {
      /* Draw severe subset frame when gate narrows */
      var subW = 2 * s + gap + 22;
      if (tight > 0.05) {
        L.block(S, x0 - 11, y0 - 11, subW, totalH + 22, {
          color: 'a1', tone: 0.10 * tight, seed: 'cd-sub'
        });
      }
      for (var r = 0; r < rows; r++) {
        for (var col = 0; col < cols; col++) {
          var cx = x0 + col * (s + gap) + s / 2;
          var cy = y0 + r * (s + gap) + s / 2;
          var isSick = (col === 0 && r < 5);
          var isMildWell = (col >= 2);
          var dimOut = isMildWell && tight > 0.45;
          if (!dimOut) {
            if (isSick) {
              L.disc(S, cx, cy, 15, { color: 'a1' });
            } else {
              L.disc(S, cx, cy, 15, { color: 'a2', hollow: true });
            }
          }
        }
      }
      L.line(S, gateRight, y0 - 20, gateRight, y0 + totalH + 20, { color: 'a1', w: 6 });
      L.label(S, tight < 0.5 ? 'ALL 100 PATIENTS' : '20 SEVERE CASES', x0 + totalW / 2, y0 + totalH + 56, {
        size: 42, color: 'a1'
      });
    });

    c.part('cd:strip', function () {
      M.drawCassette(S, { x: 1340, y: 400, k: 0.80, turn: 0 }, {
        name: 'cd-rdt', wick: 1, tBand: 1, cBand: 1, flowT: c.now
      });
      L.eq(S, '\\frac{5}{100} = 5\\%\\;P', 1340, 610, { size: 64, color: 'a1' });
      L.label(S, 'BROAD TESTING', 1340, 725, { size: 44, color: 'a2' });
    });

    c.part('cd:term', function () {
      L.term(S, 'CASE DEFINITION', 1340, 260, { size: 46 });
      L.eq(S, '\\frac{5}{20} = 25\\%', 1340, 460, { size: 78, color: 'a1' });
      L.label(S, 'STRICT SYMPTOMS', 1340, 630, { size: 44, color: 'a2' });
    });

    c.part('cd:ppv', function () {
      var bx = 1045, bw = 580, by = 480, bh = 66;
      var curPpv = C5.ppv + (C25.ppv - C5.ppv) * cdBar;
      L.term(S, 'PRE-TEST PROBABILITY', bx + bw / 2, 235, { size: 44 });
      L.eq(S, '44.1\\% \\to 83.3\\%', bx + bw / 2, 375, { size: 66, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'cd-bg' });
      L.block(S, bx, by, bw * curPpv, bh, { color: 'a1', tone: 0.90, seed: 'cd-fg' });
      L.label(S, 'HIGHER PPV', bx + bw / 2, by + bh + 60, { size: 44, color: 'a1' });
    });
  }

  /* Scenes 10 & 11: Yellow Fever weekly facility (N=1,000, P=2%, Se=95%, Sp=90%) */
  function drawYellowFever(S, c) {
    var L = Fable.look;
    var step = Math.round(c.v('yfStep', 0));
    var bP = c.v('yfPpvBar', 0);
    var bN = c.v('yfNpvBar', 0);

    var blanks = {};
    if (step < 1) { blanks.dis = '?'; blanks.well = '?'; }
    if (step < 2) { blanks.tp = '?'; blanks.fn = '?'; }
    if (step < 3) { blanks.tn = '?'; blanks.fp = '?'; blanks.pos = '?'; blanks.neg = '?'; }

    var tblObj = M.make2x2(S, YFW, {
      cx: 560, cy: 550, colW: 175, rowH: 105, size: 44, seed: 'tyfw',
      col0: 'YF +', col1: 'NO YF', blanks: blanks
    });
    var tbl = tblObj.table;

    c.part('tbl:yfw', function () {
      tbl.draw({
        each: function (r, col) {
          if (step === 1 && r === 2 && (col === 0 || col === 1)) {
            return { kind: col === 0 ? 'key' : 'wash', color: col === 0 ? 'a1' : 'a2', tone: 0.20 };
          }
          if (step === 2 && col === 0 && r >= 0) {
            return { kind: r === 0 ? 'key' : 'wash', color: 'a1', tone: r === 0 ? 0.22 : 0.12 };
          }
          if (step === 3 && col === 1 && r >= 0) {
            return { kind: r === 0 ? 'key' : 'wash', color: 'a2', tone: r === 0 ? 0.22 : 0.12 };
          }
          if (step === 4 && r === 0 && col >= 0) {
            return { kind: col === 0 ? 'key' : 'wash', color: 'a1', tone: col === 0 ? 0.22 : 0.12 };
          }
          if (step === 5 && r === 1 && col >= 0) {
            return { kind: col === 1 ? 'key' : 'wash', color: 'a2', tone: col === 1 ? 0.22 : 0.12 };
          }
          return { kind: 'plain' };
        }
      });
    });

    c.part('yf:cols', function () {
      L.label(S, 'WEEKLY CLINIC · P = 2%', 1350, 260, { size: 44, color: 'a1' });
      L.eq(S, '0.02 \\times 1{,}000 = 20', 1350, 440, { size: 68, color: 'a1' });
      L.eq(S, '1{,}000 - 20 = 980', 1350, 600, { size: 68, color: 'a2' });
    });

    c.part('yf:tpfn', function () {
      L.label(S, 'SENSITIVITY 95%', 1350, 260, { size: 44, color: 'a1' });
      L.eq(S, '0.95 \\times 20 = 19\\;TP', 1350, 440, { size: 68, color: 'a1' });
      L.eq(S, '20 - 19 = 1\\;FN', 1350, 600, { size: 68, color: 'a1' });
    });

    c.part('yf:tnfp', function () {
      L.label(S, 'SPECIFICITY 90%', 1350, 250, { size: 44, color: 'a2' });
      L.eq(S, '0.90 \\times 980 = 882\\;TN', 1350, 405, { size: 64, color: 'a2' });
      L.eq(S, '980 - 882 = 98\\;FP', 1350, 555, { size: 64, color: 'a2' });
      L.eq(S, '19 + 98 = 117\\;POS', 1350, 705, { size: 64, color: 'a1' });
    });

    c.part('yf:ppv', function () {
      var bx = 1070, by = 485, bw = 560, bh = 68;
      var wTP = bw * YFW.ppv * bP;
      var wFP = bw * (1 - YFW.ppv) * bP;
      L.term(S, 'PPV AT 2%', bx + bw / 2, 200, { size: 50 });
      L.eq(S, '\\frac{19}{117} = 16.24\\%', bx + bw / 2, 360, { size: 72, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'yfw-bg' });
      L.block(S, bx, by, wTP, bh, { color: 'a1', tone: 0.90, seed: 'yfw-tp' });
      L.block(S, bx + wTP, by, wFP, bh, { color: 'a2', tone: 0.56, seed: 'yfw-fp' });
      L.label(S, '19 TRUE · 98 FALSE', bx + bw / 2, by + bh + 56, { size: 42, color: 'a2' });
    });

    c.part('yf:npv', function () {
      var bx = 1070, by = 485, bw = 560, bh = 68;
      var wTN = bw * YFW.npv * bN;
      L.term(S, 'NPV AT 2%', bx + bw / 2, 200, { size: 50 });
      L.eq(S, '\\frac{882}{883} = 99.89\\%', bx + bw / 2, 360, { size: 72, color: 'a2' });
      L.block(S, bx, by, bw, bh, { color: 'a1', tone: 0.24, seed: 'yfwn-bg' });
      L.block(S, bx, by, wTN, bh, { color: 'a2', tone: 0.88, seed: 'yfwn-tn' });
      L.label(S, '882 TRUE · 1 MISSED', bx + bw / 2, by + bh + 56, { size: 42, color: 'a2' });
    });

    c.part('yf:note', function () {
      L.chip(S, 'ACCEPT 98 ALARMS', 1350, 380, { color: 'a1', tone: 0.16, w: 460, h: 120, size: 42 });
      L.eq(S, '19\\;TP\\;\\;vs\\;\\;98\\;FP', 1350, 560, { size: 64, color: 'a2' });
      L.label(S, 'CLEAR BY LAB', 1350, 700, { size: 44, color: 'a2' });
    });
  }

  /* Scene 12: NIPT 99% accuracy trap (N=10,000, P=1%, Se=99%, Sp=99% -> 99 TP vs 99 FP -> 50%) */
  function drawNipt(S, c) {
    var L = Fable.look;
    var adPop = c.v('adPop', 0);
    var popBar = c.v('popBar', 0);
    var barEqual = c.v('barEqual', 0);

    c.part('nipt:ad', function () {
      L.label(S, 'PRENATAL SCREEN · NIPT', 960, 225, { size: 46, color: 'a2' });
      L.num(S, fmt(Math.round(99 * adPop), 0) + '%', 960, 480, { size: 260, color: 'a1' });
      L.chip(S, 'CLAIMED ACCURACY', 960, 765, { color: 'a2', tone: 0.16, w: 480, h: 120, size: 44 });
    });

    c.part('nipt:pop', function () {
      L.label(S, '10,000 TESTS · 1% PREVALENCE', 960, 210, { size: 44, color: 'a2' });

      L.num(S, fmt(Math.round(NIPT.dis * popBar), 0), 560, 430, { size: 170, color: 'a1' });
      L.label(S, 'TRISOMY', 560, 585, { size: 44, color: 'a1' });
      L.eq(S, '0.99 \\times 100 = 99\\;TP', 560, 720, { size: 58, color: 'a1' });

      L.num(S, fmt(Math.round(NIPT.well * popBar), 0), 1360, 430, { size: 170, color: 'a2' });
      L.label(S, 'UNAFFECTED', 1360, 585, { size: 44, color: 'a2' });
      L.eq(S, '0.01 \\times 9{,}900 = 99\\;FP', 1360, 720, { size: 58, color: 'a2' });
    });

    c.part('nipt:bars', function () {
      var baseY = 695, maxH = 340, bw = 220;
      var h = maxH * barEqual;
      L.num(S, fmt(Math.round(NIPT.tp * barEqual), 0), 690, 250, { size: 110, color: 'a1' });
      L.block(S, 580, baseY - h, bw, Math.max(8, h), { color: 'a1', tone: 0.90, seed: 'np-tp' });
      L.label(S, 'TRUE POSITIVE', 690, 775, { size: 42, color: 'a1' });

      L.num(S, fmt(Math.round(NIPT.fp * barEqual), 0), 1230, 250, { size: 110, color: 'a2' });
      L.block(S, 1120, baseY - h, bw, Math.max(8, h), { color: 'a2', tone: 0.78, seed: 'np-fp' });
      L.label(S, 'FALSE POSITIVE', 1230, 775, { size: 42, color: 'a2' });
    });

    c.part('nipt:flip', function () {
      L.eq(S, '\\frac{99}{99 + 99} = \\frac{99}{198}', 960, 240, { size: 78, color: 'a1' });
      L.num(S, '50.0%', 960, 505, { size: 235, color: 'a1' });
      L.chip(S, 'COIN FLIP ODDS', 960, 775, { color: 'a2', tone: 0.16, w: 460, h: 120, size: 44 });
    });
  }

  /* Scene 13: Two-stage confirmatory diagnosis (NIPT->CVS/Amnio, RDT->Culture/PCR) */
  function drawConfirm(S, c) {
    var L = Fable.look;
    var step = Math.round(c.v('cfStep', 1));

    c.part('conf:s1', function () {
      L.term(S, 'TWO-STAGE TESTING', 395, 225, { size: 42 });
      M.drawCassette(S, { x: 395, y: 470, k: 0.80, turn: 0 }, {
        name: 'cf-rdt', wick: 1, tBand: 1, cBand: 1, flowT: c.now
      });
      L.label(S, 'FAST SCREEN', 395, 680, { size: 42, color: 'a1' });
    });

    c.part('conf:flow', function () {
      L.arrow(S, 720, 470, 1210, 470, { color: 'a1', w: 6 });
      L.along(S, [[735, 470], [1165, 470]], {
        pitch: 42, mark: 'dash', len: 18, w: 4, shift: (c.now * 90) % 42, color: 'a1'
      });
      L.label(S, 'POSITIVE SCREENS', 965, 385, { size: 40, color: 'a1' });
    });

    c.part('conf:s2', function () {
      L.term(S, 'CONFIRMATORY DIAGNOSIS', 1525, 210, { size: 41 });
      M.drawLabTube(S, { x: 1525, y: 475, k: 1.25, turn: 0 }, {
        name: 'cf-tube', fill: step >= 2 ? 0.65 : 0.25
      });
      L.label(S, 'GOLD STANDARD', 1525, 695, { size: 42, color: 'a2' });
    });

    c.part('conf:pairs', function () {
      L.chip(S, 'NIPT · CVS / AMNIO', 965, 385, { color: 'a1', tone: 0.16, w: 450, h: 115, size: 40 });
      L.chip(S, 'RDT · CULTURE / PCR', 965, 565, { color: 'a2', tone: 0.16, w: 450, h: 115, size: 40 });
    });
  }

  /* Scene 14: Bring hero cassette home + open Episode 3 cutpoint question */
  function drawClose(S, c) {
    var L = Fable.look;
    var cutShift = c.v('cutShift', 0);
    var pose = { x: 960, y: 365, k: 1.12, turn: 0 };
    var tAnchor = M.cassetteAnchor(pose, 28, 62);

    c.part('rdt', function () {
      M.drawCassette(S, pose, {
        name: 'cl-rdt', wick: 1, tBand: 1, cBand: 1, flowT: c.now
      });
    });

    c.part('chip:fixed', function () {
      var b = L.chip(S, 'FIXED SE · SP', 540, 760, { color: 'a2', tone: 0.16, w: 500, h: 130, size: 44 });
      L.arrow(S, b.cx + 80, b.y - 12, tAnchor[0] - 20, tAnchor[1] + 28, { color: 'a2', w: 5 });
    });

    c.part('chip:crowd', function () {
      var b = L.chip(S, 'SHIFTING PPV · NPV', 1380, 760, { color: 'a1', tone: 0.16, w: 520, h: 130, size: 44 });
      L.arrow(S, b.cx - 80, b.y - 12, tAnchor[0] + 20, tAnchor[1] + 28, { color: 'a1', w: 5 });
    });

    c.part('next:cut', function () {
      var ax = L.axes(S, { x: 435, y: 260, w: 1050, h: 460 }, {
        x: { dom: [0, 10], ticks: [2, 5, 8], label: 'TEST SCORE' },
        y: { dom: [0, 1], ticks: [], label: '' },
        measure: true
      });
      function gauss(x, mu, sig) {
        var z = (x - mu) / sig;
        return 0.86 * Math.exp(-0.5 * z * z);
      }
      var ptsH = [];
      var ptsD = [];
      for (var i = 0; i <= 60; i++) {
        var xv = (10 * i) / 60;
        ptsH.push([ax.sx(xv), ax.sy(gauss(xv, 3.6, 1.35))]);
        ptsD.push([ax.sx(xv), ax.sy(gauss(xv, 6.4, 1.35))]);
      }
      L.line(S, ax.sx(0), ax.sy(0), ax.sx(10), ax.sy(0), { color: 'a2', w: 4 });
      L.path(S, ptsH, { color: 'a2', w: 6, wobble: 0 });
      L.path(S, ptsD, { color: 'a1', w: 6, wobble: 0 });

      var cutV = 5.0 - 1.3 * Math.sin(cutShift * Math.PI);
      var cxCut = ax.sx(cutV);
      L.line(S, cxCut, ax.sy(0), cxCut, ax.sy(0.95), { color: 'a1', w: 7 });
      L.label(S, 'CUTPOINT?', cxCut, ax.sy(1.12), { size: 46, color: 'a1' });
      L.label(S, 'HEALTHY', ax.sx(1.6), ax.sy(0.92), { size: 42, color: 'a2' });
      L.label(S, 'DISEASED', ax.sx(8.4), ax.sy(0.92), { size: 42, color: 'a1' });
    });
  }

  F.film({
    id: 'mod33-ep2',
    name: 'Why Prevalence Flips Predictive Value',
    series: 'mod33',
    part: 2,
    voice: 'af_heart',
    speed: 0.8,
    pronounce: {
      RDT: 'R D T',
      RDTs: 'R D Ts',
      PPV: 'P P V',
      NPV: 'N P V',
      TP: 'T P',
      FP: 'F P',
      FN: 'F N',
      TN: 'T N',
      PCR: 'P C R',
      AWD: 'A W D',
      NIPT: 'N I P T',
      cfDNA: 'cell free D N A',
      CVS: 'C V S',
      YF: 'yellow fever',
      Se: 'sensitivity',
      Sp: 'specificity'
    },
    shots: [
      /* 1. Opening hook */
      {
        id: 'title',
        card: true,
        say: 'The same test strip can be right nine times in ten, or wrong over half the time. Why?',
        draw: function (S) { F.look.card(S, ['Same strip,', 'new crowd']); }
      },

      /* 2. 1-beat Episode 1 recall + paradox preview */
      {
        id: 'ep1_recall',
        scene: 'recall',
        draw: drawRecall,
        beats: [
          {
            say: 'Columns measure the strip through sensitivity and specificity, while rows give positive and negative predictive value.',
            show: ['rc:strip', 'rc:quads'],
            focus: ['rc:strip', 'rc:quads'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'Now carry that exact same test from a rare clinic into a surging outbreak. Which numbers shift?',
            show: 'rc:shift',
            hide: ['rc:quads', 'rc:strip'],
            focus: 'rc:shift',
            cam: { on: [1345, 540], z: 1.30 },
            set: { shiftP: { to: 1, over: 1.5 } },
            pause: 'land'
          }
        ]
      },

      /* 3. Physician-patient clinical framing */
      {
        id: 'clinical_chair',
        scene: 'chair',
        draw: drawChair,
        beats: [
          {
            say: 'Think like a doctor across the desk. A positive line asks how worried this patient should be.',
            show: 'lane:pos',
            focus: 'lane:pos',
            cam: { on: 'lane:pos', z: 1.24 },
            set: { tPos: { to: 1, over: 1.1 } },
            pause: 'short'
          },
          {
            say: 'A blank test line asks the opposite: how reassured can a negative patient safely feel?',
            show: 'lane:neg',
            hide: 'lane:pos',
            focus: 'lane:neg',
            cam: { on: 'lane:neg', z: 1.24 },
            set: { cNeg: { to: 1, over: 1.1 } },
            pause: 'short'
          },
          {
            say: 'Unlike test accuracy, both patient answers depend heavily on the crowd walking into your clinic.',
            show: ['lane:pos', 'dep:note'],
            focus: 'dep:note',
            cam: 'wide',
            pause: 'land'
          }
        ]
      },

      /* 4. Micro lens: test chemistry ignores town prevalence */
      {
        id: 'micro_fixed',
        scene: 'micro',
        draw: drawMicro,
        beats: [
          {
            say: 'Inside the lens, capture arms see one drop at a time and catch ' + wPct(C5.sens, 0) + ' of sick samples.',
            show: ['rdt', 'mic:lens', 'mic:sick'],
            focus: ['rdt', 'mic:lens'],
            cam: 'wide',
            set: { mode: 0, bind: { to: 0.9, over: 1.4 }, tb: { to: 1, over: 1.0, after: 0.3 } },
            pause: 'short'
          },
          {
            say: 'For healthy drops, ' + wPct(C5.spec, 0) + ' stay clear while only six percent snag look-alike debris.',
            show: 'mic:well',
            hide: ['mic:sick', 'rdt'],
            focus: 'mic:lens',
            cam: { on: [880, 520], z: 1.30 },
            set: { mode: 2, bind: 0.2, tb: { to: 0.15, over: 0.9 } },
            pause: 'short'
          },
          {
            say: 'Antibodies only inspect one drop, so sensitivity and specificity stay fixed when town prevalence climbs.',
            show: 'town:prev',
            hide: 'mic:well',
            focus: ['mic:lens', 'town:prev'],
            cam: 'wide',
            set: { mode: 0, bind: 0.9, prevPct: { to: 45, over: 2.0, as: 'linear' } },
            pause: 'land'
          }
        ]
      },

      /* 5. Building prevalence from counts on the Cholera RDT cohort */
      {
        id: 'prevalence_intro',
        scene: 'recon',
        draw: drawRecon,
        beats: [
          {
            say: 'Out of ' + wInt(C5.n) + ' patients with watery diarrhea, ' + wInt(C5.dis) + ' have cholera. Fifty over one thousand is ' + wPct(C5.prev, 0) + '.',
            show: ['tbl:r', 'calc:prev'],
            focus: ['tbl:r', 'calc:prev'],
            cam: 'wide',
            set: { rStep: 0, pFill: { to: 1, over: 1.2 } },
            pause: 'short'
          },
          {
            say: 'That share is prevalence. Subtracting ' + wInt(C5.dis) + ' from ' + wInt(C5.n) + ' leaves ' + wInt(C5.well) + ' well patients.',
            show: 'calc:cols',
            hide: 'calc:prev',
            focus: ['tbl:r', 'calc:cols'],
            set: { rStep: 1 },
            pause: 'land'
          }
        ]
      },

      /* 6. Step-by-step reconstruction of the 2x2 table from (N, P, Se, Sp) */
      {
        id: 'reconstruct_2x2',
        scene: 'recon',
        draw: drawRecon,
        beats: [
          {
            say: 'At ' + wPct(C5.sens, 0) + ' sensitivity, zero point nine zero times ' + wInt(C5.dis) + ' gives ' + wInt(C5.tp) + ' true positives and ' + wInt(C5.fn) + ' missed.',
            show: 'calc:tpfn',
            hide: 'calc:cols',
            focus: 'calc:tpfn',
            set: { rStep: 2 },
            pause: 'short'
          },
          {
            say: 'At ' + wPct(C5.spec, 0) + ' specificity, zero point nine four times ' + wInt(C5.well) + ' gives ' + wInt(C5.tn) + ' true negatives.',
            show: 'calc:tn',
            hide: 'calc:tpfn',
            focus: 'calc:tn',
            set: { rStep: 3 },
            pause: 'short'
          },
          {
            say: 'Subtract ' + wInt(C5.tn) + ' from ' + wInt(C5.well) + ' for ' + wInt(C5.fp) + ' false alarms. Rows total ' + wInt(C5.pos) + ' and ' + wInt(C5.neg) + '.',
            show: 'calc:fprow',
            hide: 'calc:tn',
            focus: 'calc:fprow',
            set: { rStep: 4 },
            pause: 'short'
          }
        ]
      },

      /* 7. Think stop: predict PPV at 5% prevalence */
      {
        id: 'low_prev_question',
        scene: 'recon',
        think: 4,
        draw: drawRecon,
        beats: [
          {
            say: 'Only ' + wInt(C5.tp) + ' of ' + wInt(C5.pos) + ' positives are sick. Is a positive test likely cholera?',
            show: 'calc:ask',
            hide: 'calc:fprow',
            focus: ['tbl:r', 'calc:ask'],
            cam: 'wide',
            set: { rStep: 5, qPop: { to: 1, over: 1.0 } },
            pause: 'short'
          }
        ]
      },

      /* 8. Low-prevalence PPV & NPV answer */
      {
        id: 'low_prev_answer',
        scene: 'recon',
        draw: drawRecon,
        beats: [
          {
            say: wInt(C5.tp) + ' over ' + wInt(C5.pos) + ' is ' + wPct(C5.ppv, 2) + '. Over half of positive rapid tests are false alarms.',
            show: 'calc:ppv5',
            hide: 'calc:ask',
            focus: 'calc:ppv5',
            set: { rStep: 5, barP5: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Check the negative row. ' + wInt(C5.tn) + ' over ' + wInt(C5.neg) + ' gives ' + wPct(C5.npv, 2) + ' negative predictive value.',
            show: 'calc:npv5',
            hide: 'calc:ppv5',
            focus: 'calc:npv5',
            set: { rStep: 6, barN5: { to: 1, over: 1.3 } },
            pause: 'land'
          }
        ]
      },

      /* 9. Geometric proof: fixed-height mosaic sweeping P from 5% to 45% */
      {
        id: 'mosaic_sweep',
        scene: 'mosaic',
        draw: drawMosaic,
        beats: [
          {
            say: 'Draw ' + wInt(C5.n) + ' patients as a split rectangle: ' + wInt(C5.dis) + ' sick left, ' + wInt(C5.well) + ' well right.',
            show: 'mos:grid',
            focus: 'mos:grid',
            cam: { on: [675, 505], z: 1.30 },
            set: { prev: 0.05 },
            pause: 'short'
          },
          {
            say: 'Sensitivity pins the left height at ' + wPct(C5.sens, 0) + '. Specificity pins the right height at ' + wPct(C5.spec, 0) + '.',
            show: 'mos:locks',
            focus: ['mos:grid', 'mos:locks'],
            cam: { on: [675, 505], z: 1.30 },
            pause: 'short'
          },
          {
            say: 'At ' + wPct(C5.prev, 0) + ', six percent of ' + wInt(C5.well) + ' well people gives ' + wInt(C5.fp) + ', beating ' + wInt(C5.tp) + ' cases.',
            show: 'mos:read',
            focus: ['mos:grid', 'mos:read'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'Slide the divider to ' + wPct(C25.prev, 0) + '. True cases jump to ' + wInt(C25.tp) + ', lifting PPV to ' + wPct(C25.ppv, 1) + '.',
            focus: ['mos:grid', 'mos:read'],
            set: { prev: { to: 0.25, over: 2.3, as: 'linear' } },
            pause: 'short'
          },
          {
            say: 'At ' + wPct(C45.prev, 0) + ', ' + wInt(C45.tp) + ' cases swamp ' + wInt(C45.fp) + ' alarms. PPV reaches ' + wPct(C45.ppv, 1) + ' while NPV dips.',
            focus: ['mos:grid', 'mos:read'],
            set: { prev: { to: 0.45, over: 2.3, as: 'linear' } },
            pause: 'land'
          }
        ]
      },

      /* 10. Plain open-paper prevalence sweep plot */
      {
        id: 'sweep_plot',
        scene: 'plot',
        draw: drawSweepPlot,
        beats: [
          {
            say: 'Plot all five outbreak levels together. Sensitivity and specificity stay flat straight across.',
            show: ['ax', 'plt:fixed'],
            focus: ['ax', 'plt:fixed'],
            cam: 'wide',
            set: { uP: 0, uN: 0 },
            pause: 'short'
          },
          {
            say: 'Prevalence climbs from five to forty-five percent. Positive predictive value surges from ' + wPct(C5.ppv, 1) + ' to ' + wPct(C45.ppv, 1) + '.',
            show: 'plt:ppv',
            focus: 'plt:ppv',
            set: { uP: { to: 1, over: 2.2, as: 'linear' } },
            pause: 'short'
          },
          {
            say: 'At the same time, negative predictive value slides down from ' + wPct(C5.npv, 1) + ' to ' + wPct(C45.npv, 1) + '.',
            show: 'plt:npv',
            focus: ['plt:ppv', 'plt:npv'],
            set: { uN: { to: 1, over: 2.0, as: 'linear' } },
            pause: 'land'
          }
        ]
      },

      /* 11. Mathematical derivation from Episode 1 fractions */
      {
        id: 'bayes_from_counts',
        scene: 'formula',
        draw: drawFormula,
        beats: [
          {
            say: 'Look at our Episode one fractions. Both share true positives on top.',
            show: 'eq:known',
            focus: 'eq:known',
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'Write column counts with prevalence P. Top and bottom multiply by P, so P cancels from sensitivity.',
            show: 'eq:seCancel',
            hide: 'eq:known',
            focus: 'eq:seCancel',
            cam: { on: [960, 500], z: 1.30 },
            set: { cancelQ: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Positive predictive value mixes both columns. False alarms stay weighted by one minus P, so P stays in control.',
            show: 'eq:ppvBayes',
            hide: 'eq:seCancel',
            focus: 'eq:ppvBayes',
            cam: { on: [960, 500], z: 1.30 },
            set: { mixQ: { to: 1, over: 1.3 } },
            pause: 'land'
          }
        ]
      },

      /* 12. Clinical case definition & pre-test probability */
      {
        id: 'case_definition',
        scene: 'casedef',
        draw: drawCaseDef,
        beats: [
          {
            say: 'Can a clinic raise predictive value without a new test? Testing mild diarrhea gives five percent prevalence.',
            show: ['cd:crowd', 'cd:strip'],
            focus: ['cd:crowd', 'cd:strip'],
            cam: 'wide',
            set: { tight: 0, cdBar: 0 },
            pause: 'short'
          },
          {
            say: 'Tighten the clinical case definition to severe dehydration. Now five in twenty tested have cholera, reaching twenty-five percent.',
            show: 'cd:term',
            hide: 'cd:strip',
            focus: ['cd:crowd', 'cd:term'],
            set: { tight: { to: 1, over: 1.5 } },
            pause: 'short'
          },
          {
            say: 'Raising pre-test probability lifts positive predictive value from ' + wPct(C5.ppv, 1) + ' up to ' + wPct(C25.ppv, 1) + '.',
            show: 'cd:ppv',
            hide: 'cd:term',
            focus: 'cd:ppv',
            set: { cdBar: { to: 1, over: 1.3 } },
            pause: 'land'
          }
        ]
      },

      /* 13. Worked rare-disease case: Yellow Fever weekly clinic */
      {
        id: 'yf_weekly_build',
        scene: 'yf',
        draw: drawYellowFever,
        beats: [
          {
            say: 'Check a yellow fever clinic screening ' + wInt(YFW.n) + ' visitors at two percent prevalence: ' + wInt(YFW.dis) + ' sick and ' + wInt(YFW.well) + ' well.',
            show: ['tbl:yfw', 'yf:cols'],
            focus: ['tbl:yfw', 'yf:cols'],
            cam: 'wide',
            set: { yfStep: 1 },
            pause: 'short'
          },
          {
            say: 'At ' + wPct(YFW.sens, 0) + ' sensitivity, zero point nine five times ' + wInt(YFW.dis) + ' catches ' + wInt(YFW.tp) + ' cases and misses ' + wInt(YFW.fn) + '.',
            show: 'yf:tpfn',
            hide: 'yf:cols',
            focus: 'yf:tpfn',
            set: { yfStep: 2 },
            pause: 'short'
          },
          {
            say: 'Specificity is ' + wPct(YFW.spec, 0) + '. Zero point nine zero times ' + wInt(YFW.well) + ' gives ' + wInt(YFW.tn) + ' true negatives and ' + wInt(YFW.fp) + ' alarms.',
            show: 'yf:tnfp',
            hide: 'yf:tpfn',
            focus: 'yf:tnfp',
            set: { yfStep: 3 },
            pause: 'short'
          }
        ]
      },

      /* 14. Yellow Fever weekly clinic result + public health rationale */
      {
        id: 'yf_weekly_result',
        scene: 'yf',
        draw: drawYellowFever,
        beats: [
          {
            say: 'Out of ' + wInt(YFW.pos) + ' positives, ' + wInt(YFW.tp) + ' over ' + wInt(YFW.pos) + ' gives just ' + wPct(YFW.ppv, 2) + ' predictive value.',
            show: 'yf:ppv',
            hide: 'yf:tnfp',
            focus: 'yf:ppv',
            set: { yfStep: 4, yfPpvBar: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Check the negative row. ' + wInt(YFW.tn) + ' divided by ' + wInt(YFW.neg) + ' gives ' + wPct(YFW.npv, 2) + '.',
            show: 'yf:npv',
            hide: 'yf:ppv',
            focus: 'yf:npv',
            set: { yfStep: 5, yfNpvBar: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Teams accept ' + wInt(YFW.fp) + ' alarms rather than miss one outbreak case, then clear alarms with lab confirmation.',
            show: 'yf:note',
            hide: 'yf:npv',
            focus: 'yf:note',
            pause: 'land'
          }
        ]
      },

      /* 15. Real-world trap: NIPT 99% accuracy marketing claim */
      {
        id: 'nipt_trap',
        scene: 'nipt',
        draw: drawNipt,
        beats: [
          {
            say: 'Private prenatal clinics often advertise cell-free DNA testing as ninety-nine percent accurate.',
            show: 'nipt:ad',
            focus: 'nipt:ad',
            cam: 'wide',
            set: { adPop: { to: 1, over: 1.0 } },
            pause: 'short'
          },
          {
            say: 'Screen ' + wInt(NIPT.n) + ' pregnancies at one percent prevalence: ' + wInt(NIPT.tp) + ' of ' + wInt(NIPT.dis) + ' cases test positive beside ' + wInt(NIPT.fp) + ' false alarms.',
            show: 'nipt:pop',
            hide: 'nipt:ad',
            focus: 'nipt:pop',
            set: { popBar: { to: 1, over: 1.2 } },
            pause: 'short'
          },
          {
            say: 'Watch those two counts rise side by side: ninety-nine true positives stand level with ninety-nine false positives.',
            show: 'nipt:bars',
            hide: 'nipt:pop',
            focus: 'nipt:bars',
            cam: { on: [960, 510], z: 1.30 },
            set: { barEqual: { to: 1, over: 1.4 } },
            pause: 'short'
          },
          {
            say: 'Divide ' + wInt(NIPT.tp) + ' by ' + wInt(NIPT.pos) + ' for fifty percent predictive value. A positive screen is a coin flip.',
            show: 'nipt:flip',
            hide: 'nipt:bars',
            focus: 'nipt:flip',
            cam: 'wide',
            pause: 'short'
          }
        ]
      },

      /* 16. Two-stage confirmatory diagnosis */
      {
        id: 'confirm_stage',
        scene: 'confirm',
        draw: drawConfirm,
        beats: [
          {
            say: 'That is why screening uses two-stage testing. Stage one runs a fast, sensitive screen.',
            show: 'conf:s1',
            focus: 'conf:s1',
            cam: { on: [450, 470], z: 1.30 },
            set: { cfStep: 1 },
            pause: 'short'
          },
          {
            say: 'Positive screens move to confirmatory diagnosis with a slower, highly specific gold-standard test.',
            show: ['conf:flow', 'conf:s2'],
            focus: 'conf:s2',
            cam: 'wide',
            set: { cfStep: 2 },
            pause: 'short'
          },
          {
            say: 'Prenatal screens confirm via chorionic villus sampling or amniocentesis; cholera rapid tests confirm via culture or PCR.',
            show: 'conf:pairs',
            hide: 'conf:flow',
            focus: 'conf:pairs',
            set: { cfStep: 3 },
            pause: 'land'
          }
        ]
      },

      /* 17. Bring hero home & open Episode 3 cutpoint question */
      {
        id: 'bring_home',
        scene: 'close',
        draw: drawClose,
        beats: [
          {
            say: 'Sensitivity and specificity belong to the strip, while predictive values move with the crowd.',
            show: ['rdt', 'chip:fixed', 'chip:crowd'],
            focus: ['chip:fixed', 'chip:crowd'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'When prevalence stays fixed, how does sliding the test score cutpoint trade sensitivity against specificity?',
            show: 'next:cut',
            hide: ['rdt', 'chip:fixed', 'chip:crowd'],
            focus: 'next:cut',
            cam: { on: [960, 490], z: 1.30 },
            set: { cutShift: { to: 1, over: 1.8 } },
            pause: 'breath'
          }
        ]
      },

      /* 18. Closing card */
      {
        id: 'end_card',
        card: true,
        say: 'Same test strip, shifting crowd: always ask how common disease is before trusting a positive screen.',
        draw: function (S) { F.look.card(S, ['Fixed strip,', 'shifting crowd']); }
      }
    ]
  });
})();
