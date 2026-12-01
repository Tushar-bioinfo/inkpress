/*
question:  How do four counts turn a screening test into sensitivity, specificity, and predictive values?
hook:      A faint pink line appears in the reading window of a rapid lateral-flow screening cassette; whether a patient has the disease depends on which total you divide by.
trap:      Learners confuse sensitivity (TP / all truly diseased, down a column) with PPV (TP / all positive tests, across a row), and confuse rows vs columns in screening 2x2 tables.
rungs:
  - natural history & preclinical window (profile: 0 -> own visual timeline scene before use)
  - screening vs confirmatory diagnosis (profile: 0 -> own visual contrast scene)
  - 2x2 screening outcomes TP, FP (Type I), FN (Type II), TN (profile: 0 -> built on 10x10 column-aligned cohort)
  - rate/proportion from counts: numerator over starting group (profile: 0 -> built step-by-step on cohort and columns/rows)
  - sensitivity, specificity, PPV, NPV + formula shape (profile: 0 -> derived one by one, compared side-by-side)
toy:       100-person cohort checked against gold standard: TP=24, FP=14, FN=6, TN=56 (Dis=30, Well=70, Pos=38, Neg=62 -> Sens=80%, Spec=80%, PPV=63.2%, NPV=90.3%). Field validation: Balochistan 2022 cholera RDT (N=1,000; TP=200, FP=46, FN=30, TN=724). Break case: Yellow Fever study (N=10,000; TP=32, FP=52, FN=218, TN=9,698).
picture:   The rapid lateral-flow screening cassette with its wet sample well, cutaway pads, capillary liquid front, and magnified T-line capture antibodies.
anatomy:
  - rounded matte plastic cassette housing with grip ribs
  - circular sample well* (receives liquid drop)
  - cellulose sample pad + conjugate pad* (pink-tagged marker beads)
  - porous nitrocellulose membrane* + absorbent wicking pad
  - reading window with immobilized Y-shaped T-line capture antibodies* and C-line control antibodies*
medium:    Liquid specimen drawn left-to-right by capillary flow through porous pads: fast in upper open channel, slower near nitrocellulose floor where Y-antibodies sit; leaves behind bound antigen-tag complexes (T line) or passes on to wicking pad.
scales:    wide (whole cassette + sample drop) · close (cutaway pads & capillary front) · micro (L.lens on Y-antibodies at T capture line)
chain:
  - drop lands in well -> capillary flow draws fluid through conjugate pad (drawCassette wick advances)
  - antigen meets Y-antibodies -> binds into pink T-band, or slips past / cross-reacts (L.lens drawMicroCapture)
  - earlier capture in preclinical window -> shifts detection left before symptoms (timeline detX slides left)
  - four quadrant counts move to 2x2 table -> columns measure test accuracy, rows measure result prediction (K.tweenBox + bars)
doubts:
  - why can a sick person test negative? -> lens mode 1 shows sparse low-load molecules sweeping past empty Y-arms
  - why can a healthy person test positive? -> lens mode 2 shows cross-reacting debris snagging Y-arms
  - why do sensitivity and PPV give different numbers from the same 24 true positives? -> side-by-side comparison 24/30 vs 24/38
  - why is high specificity alone not enough? -> Yellow Fever N=10,000 shows 99.47% specificity alongside 12.8% sensitivity
moments:
  - strip_wick: cutaway reveals internal pads as capillary wave sweeps through conjugate beads to paint T and C bands
  - micro_capture: live lens swaps cleanly from bound true capture to slipping sparse targets and snagging debris
  - natural_history: detection line slides left from clinical symptoms into pink preclinical window
  - table_orient: cohort counts fly along curved arcs into 2x2 table cells
  - derive_ppv: 24/30 vs 24/38 side-by-side fraction bars shatter the 80% illusion
  - yf_break: towering 99.47% specificity collapses into a tiny 12.8% sensitivity bar
terms:
  - Secondary prevention: screening in the preclinical window before symptoms appear
  - Sensitivity: TP / (TP + FN) — share of truly diseased people who test positive
  - Specificity: TN / (TN + FP) — share of truly disease-free people who test negative
  - Positive predictive value (PPV): TP / (TP + FP) — share of positive tests that are true cases
  - Negative predictive value (NPV): TN / (TN + FN) — share of negative tests that are truly disease-free
breaks:    Yellow Fever study (N=10,000; TP=32, FP=52, FN=218, TN=9,698): 99.47% specificity and 97.30% accuracy mask 12.80% sensitivity and 38.10% PPV.
remember:  Same four counts: divide down columns to judge the test, and across rows to interpret a patient's result.
*/
(function () {
  var F = Fable;
  var K = F.kit;
  var fmt = K.fmt;
  var words = K.words;
  var M = (typeof MOD33 !== 'undefined' ? MOD33 : (F.mod33 || window.MOD33));

  var C100 = M.DATA.cohort100;
  var CHOL = M.DATA.choleraBalochistan;
  var YF = M.DATA.yellowFeverBreak;

  var COHORT_MAIN_BOX = { x: 560, y: 200, w: 660, h: 660 };
  var COHORT_CARRY_BOX = { x: 140, y: 270, w: 460, h: 460 };

  function wInt(v) { return words(fmt(v, 0)); }
  function wPct(v, d) { return words(fmt(v * 100, d == null ? 0 : d)) + ' percent'; }

  /* Scene 2: Rapid lateral-flow screening cassette anatomy & capillary wicking */
  function drawStrip(S, c) {
    var L = Fable.look;
    var pose = { x: 960, y: 540, k: 1.45, turn: 0 };
    var drop = c.v('drop', 0);
    var cutaway = c.v('cutaway', 0);
    var wick = c.v('wick', 0);
    var tband = c.v('tband', 0);
    var cband = c.v('cband', 0);

    c.part('rdt', function () {
      M.drawCassette(S, pose, {
        name: 'rdt',
        drop: drop,
        cutaway: cutaway,
        wick: wick,
        tBand: tband,
        cBand: cband,
        flowT: c.now
      });
    });

    c.part('lbl:well', function () {
      var p = M.cassetteAnchor(pose, -230, 52);
      var b = L.label(S, 'SAMPLE WELL', p[0], 815, { size: 46, color: 'a1' });
      L.arrow(S, b.cx, b.y - 14, p[0], p[1] + 8, { color: 'a1', w: 5 });
    }, { tie: 'rdt' });

    c.part('lbl:pads', function () {
      var pConj = M.cassetteAnchor(pose, -146, -58);
      var pMem = M.cassetteAnchor(pose, 40, 58);
      var pWick = M.cassetteAnchor(pose, 235, -58);
      var b1 = L.label(S, 'CONJUGATE', 740, 275, { size: 44, color: 'a1' });
      var b2 = L.label(S, 'MEMBRANE', 1020, 800, { size: 44, color: 'a2' });
      var b3 = L.label(S, 'WICK PAD', 1300, 275, { size: 44, color: 'a2' });
      L.arrow(S, b1.cx, b1.b + 14, pConj[0], pConj[1] - 4, { color: 'a1', w: 5 });
      L.arrow(S, b2.cx, b2.y - 14, pMem[0], pMem[1] + 4, { color: 'a2', w: 5 });
      L.arrow(S, b3.cx, b3.b + 14, pWick[0], pWick[1] - 4, { color: 'a2', w: 5 });
    }, { tie: 'rdt' });

    c.part('lbl:bands', function () {
      var pT = M.cassetteAnchor(pose, 28, -68);
      var pC = M.cassetteAnchor(pose, 124, 68);
      var bT = L.label(S, 'TEST LINE', 990, 260, { size: 46, color: 'a1' });
      var bC = L.label(S, 'CONTROL', 1170, 810, { size: 46, color: 'a2' });
      L.arrow(S, bT.cx, bT.b + 14, pT[0], pT[1] - 6, { color: 'a1', w: 5 });
      L.arrow(S, bC.cx, bC.y - 14, pC[0], pC[1] + 6, { color: 'a2', w: 5 });
    }, { tie: 'rdt' });
  }

  /* Scene 3: Micro capture-line lens (true binding, low-load slip, cross-reactivity) */
  function drawMicro(S, c) {
    var L = Fable.look;
    var pose = { x: 375, y: 540, k: 0.78, turn: 0 };
    var tPos = M.cassetteAnchor(pose, 28, 0);
    var mode = c.v('mode', 0);
    var bind = c.v('bind', 1);
    var tb = c.v('tb', 1);

    c.part('rdt', function () {
      M.drawCassette(S, pose, {
        name: 'rdt',
        wick: 1,
        tBand: tb,
        cBand: 1,
        flowT: c.now
      });
    });

    c.part('mic:lens', function () {
      L.lens(S, { at: tPos, r: 32, to: [1085, 520], R: 270 }, function (Z) {
        M.drawMicroCapture(S, Z, tPos, 32, { mode: mode, bind: bind, t: c.now });
      });
    });

    c.part('mic:tp', function () {
      var b = L.chip(S, 'TRUE CAPTURE', 1590, 520, { color: 'a1', tone: 0.16, w: 330, h: 120, size: 44 });
      L.arrow(S, b.x - 10, b.cy, 1365, 520, { color: 'a1', w: 5 });
    }, { tie: 'mic:lens' });

    c.part('mic:fn', function () {
      var b = L.chip(S, 'LOW LOAD', 1565, 520, { color: 'a1', tone: 0.16, w: 300, h: 120, size: 44 });
      L.arrow(S, b.x - 12, b.cy, 1365, 520, { color: 'a1', w: 5 });
    }, { tie: 'mic:lens' });

    c.part('mic:fp', function () {
      var b = L.chip(S, 'FALSE BINDING', 1590, 520, { color: 'a2', tone: 0.16, w: 340, h: 120, size: 44 });
      L.arrow(S, b.x - 10, b.cy, 1365, 520, { color: 'a2', w: 5 });
    }, { tie: 'mic:lens' });
  }

  /* Scene 4: Natural history of disease & secondary prevention */
  function drawTimeline(S, c) {
    var L = Fable.look;
    var detX = c.v('detX', 1110);
    var stageY = 445, stageH = 165;
    var stages = [
      { label: 'SUSCEPTIBLE', x: 260, w: 330, col: 'a2', tone: 0.12 },
      { label: 'PRECLINICAL', x: 605, w: 335, col: 'a1', tone: 0.22 },
      { label: 'CLINICAL', x: 955, w: 335, col: 'a2', tone: 0.14 },
      { label: 'RECOVERY', x: 1305, w: 340, col: 'a2', tone: 0.12 }
    ];

    c.part('stages', function (q) {
      for (var i = 0; i < stages.length; i++) {
        var st = stages[i];
        L.block(S, st.x, stageY, st.w * q, stageH, { color: st.col, tone: st.tone, seed: 'st-' + i });
        L.label(S, st.label, st.x + st.w / 2, stageY + stageH + 42, { size: 40, color: st.col });
      }
      L.arrow(S, 270, 725, 270 + 1365 * q, 725, { color: 'a2', w: 6 });
    });

    c.part('events', function () {
      L.line(S, 597, stageY, 597, stageY + stageH, { color: 'a2', w: 'thin' });
      L.label(S, 'EXPOSURE', 597, 790, { size: 40, color: 'a2' });
      L.line(S, 947, stageY, 947, stageY + stageH, { color: 'a1', w: 'thin' });
      L.label(S, 'SYMPTOMS', 947, 845, { size: 40, color: 'a1' });
    });

    c.part('detect', function () {
      var isPre = detX < 947;
      L.line(S, detX, 325, detX, stageY + stageH * 0.5, { color: 'a1', w: 7 });
      L.disc(S, detX, stageY + stageH * 0.5, 18, { color: 'a1' });
      L.label(S, isPre ? 'SCREENING' : 'USUAL DIAGNOSIS', detX, 275, { size: 46, color: 'a1' });
    });

    c.part('term:sec', function () {
      L.term(S, 'SECONDARY PREVENTION', 772, 130, { size: 52 });
    });
  }

  /* Scene 5: Screening vs confirmatory lab gold-standard diagnosis */
  function drawScreenDiag(S, c) {
    var L = Fable.look;
    var casPose = { x: 470, y: 500, k: 0.85, turn: 0 };
    var tubePose = { x: 1450, y: 510, k: 1.25, turn: 0 };

    c.part('scr:card', function () {
      M.drawCassette(S, casPose, { name: 'scr-rdt', wick: 1, tBand: 1, cBand: 1, flowT: c.now });
      L.label(S, 'SCREENING', 470, 290, { size: 52, color: 'a1' });
      L.label(S, 'ASYMPTOMATIC', 470, 710, { size: 44, color: 'a2' });
    });

    c.part('diag:tube', function () {
      M.drawLabTube(S, tubePose, { name: 'diag-tube', fill: 0.58 });
      L.label(S, 'DIAGNOSIS', 1450, 270, { size: 52, color: 'a2' });
      L.label(S, 'LAB PCR', 1450, 740, { size: 44, color: 'a2' });
    });

    c.part('bridge:arrow', function (q) {
      L.arrow(S, 800, 500, 800 + 500 * q, 500, { color: 'a1', w: 6 });
      L.label(S, 'GOLD STANDARD', 1050, 425, { size: 44, color: 'a1' });
    });
  }

  /* Scenes 6 & 7: 100-person column-aligned cohort & 4 outcomes */
  function drawCohort(S, c) {
    var L = Fable.look;
    var lay = M.cohortLayout(COHORT_MAIN_BOX, { disCols: 3, gap: 12, colGap: 32 });
    var wash = c.v('wash', 0);

    c.part('grid:tp', function () {
      M.drawCohortQuad(S, lay, 'tp', { wash: wash * 0.24, washColor: 'a1' });
    });
    c.part('grid:fn', function () {
      M.drawCohortQuad(S, lay, 'fn', { wash: 0 });
    });
    c.part('grid:fp', function () {
      M.drawCohortQuad(S, lay, 'fp', { wash: wash * 0.24, washColor: 'a1' });
    });
    c.part('grid:tn', function () {
      M.drawCohortQuad(S, lay, 'tn', { wash: 0 });
    });

    c.part('lbl:truth', function () {
      L.label(S, 'DISEASE + (30)', lay.dis.cx, 130, { size: 44, color: 'a1' });
      L.label(S, 'DISEASE − (70)', lay.well.cx, 130, { size: 44, color: 'a2' });
    });

    c.part('lbl:posrow', function () {
      var b = L.label(S, 'TEST + (38)', 390, lay.fp.cy, { size: 44, color: 'a1' });
      L.arrow(S, b.r + 12, b.cy, lay.tp.x - 10, lay.fp.cy, { color: 'a1', w: 5 });
    });

    c.part('call:tp', function () {
      var b = L.chip(S, 'TRUE POSITIVE', 1480, lay.tp.cy - 20, { color: 'a1', tone: 0.16, w: 380, h: 120, size: 42 });
      L.label(S, 'TP · 24', b.cx, b.b + 45, { size: 48, color: 'a1' });
      L.arrow(S, b.x - 14, b.cy, lay.tp.r + 12, lay.tp.cy, { color: 'a1', w: 5 });
    });

    c.part('call:fn', function () {
      var b = L.chip(S, 'FALSE NEGATIVE', 1460, lay.fn.cy - 25, { color: 'a1', tone: 0.14, w: 380, h: 115, size: 42 });
      L.label(S, 'FN · TYPE II · 6', b.cx, b.b + 45, { size: 44, color: 'a1' });
      L.arrow(S, b.x - 14, b.cy, lay.fn.r + 12, lay.fn.cy, { color: 'a1', w: 5 });
    });

    c.part('call:fp', function () {
      var b = L.chip(S, 'FALSE POSITIVE', 1500, lay.fp.cy - 10, { color: 'a2', tone: 0.14, w: 380, h: 115, size: 42 });
      L.label(S, 'FP · TYPE I · 14', b.cx, b.b + 45, { size: 44, color: 'a2' });
      L.arrow(S, b.x - 14, b.cy, lay.fp.r + 12, lay.fp.cy, { color: 'a2', w: 5 });
    });

    c.part('call:tn', function () {
      var b = L.chip(S, 'TRUE NEGATIVE', 1500, lay.tn.cy - 20, { color: 'a2', tone: 0.16, w: 380, h: 120, size: 42 });
      L.label(S, 'TN · 56', b.cx, b.b + 45, { size: 48, color: 'a2' });
      L.arrow(S, b.x - 14, b.cy, lay.tn.r + 12, lay.tn.cy, { color: 'a2', w: 5 });
    });
  }

  /* Scene 7: 2x2 table orientation + flying counts from carried cohort */
  function drawTable2x2(S, c) {
    var L = Fable.look;
    var fly = c.v('fly', 0);
    var lay = M.cohortLayout(COHORT_CARRY_BOX, { disCols: 3, gap: 8, colGap: 20 });
    var tblObj = M.make2x2(S, C100, { cx: 1220, cy: 555, colW: 215, rowH: 115, size: 46, seed: 't2' });
    var tbl = tblObj.table;
    var cells = tblObj.cells;

    function boxOf(cell, r, cIdx) {
      if (cell && cell.box && cell.box.x != null) return cell.box;
      if (cell && cell.x != null && cell.w != null) return cell;
      var x = tbl.box.x + (cIdx + 1) * 215;
      var y = tbl.box.y + (r + 1) * 115;
      return { x: x, y: y, w: 215, h: 115, cx: x + 107.5, cy: y + 57.5 };
    }

    c.part('cohort', function () {
      var carry = c.carry(COHORT_MAIN_BOX, COHORT_CARRY_BOX);
      var cLay = M.cohortLayout(carry, { disCols: 3, gap: 8, colGap: 20 });
      M.drawCohortQuad(S, cLay, 'tp', { wash: 0.22, washColor: 'a1' });
      M.drawCohortQuad(S, cLay, 'fn', { wash: 0 });
      M.drawCohortQuad(S, cLay, 'fp', { wash: 0.22, washColor: 'a1' });
      M.drawCohortQuad(S, cLay, 'tn', { wash: 0 });
    });

    c.part('tbl:colhdr', function () {
      tbl.drawHeader({ color: 'a2' });
    });

    c.part('tbl:rowhdr', function () {
      tbl.cell(0, -1).draw({ color: 'a1' });
      tbl.cell(1, -1).draw({ color: 'a2' });
      tbl.cell(2, -1).draw({ color: 'a2' });
    });

    c.part('tbl:orient', function () {
      var bTp = boxOf(cells.tp, 0, 0);
      var bFp = boxOf(cells.fp, 0, 1);
      var x1 = bTp.x + 12;
      var x2 = bFp.x + bFp.w - 12;
      var braceCx = (x1 + x2) / 2;
      L.brace(S, x1, tbl.box.y - 10, x2, tbl.box.y - 10, {
        side: 1, depth: 24, color: 'a1'
      });
      L.label(S, 'GOLD STANDARD TRUTH', braceCx, tbl.box.y - 68, { size: 42, color: 'a1' });
      L.label(S, 'TEST RESULT', tbl.box.x + 108, tbl.box.b + 48, { size: 42, color: 'a2' });
    });

    c.part('tbl:cells', function () {
      var quads = [
        { k: 'tp', r: 0, col: 0, val: C100.tp, color: 'a1', lift: 95 },
        { k: 'fp', r: 0, col: 1, val: C100.fp, color: 'a1', lift: 65 },
        { k: 'fn', r: 1, col: 0, val: C100.fn, color: 'a2', lift: -85 },
        { k: 'tn', r: 1, col: 1, val: C100.tn, color: 'a2', lift: -95 }
      ];
      for (var i = 0; i < quads.length; i++) {
        var q = quads[i];
        var dst = cells[q.k];
        if (fly < 0.86) {
          var src = lay[q.k];
          var dstBox = boxOf(dst, q.r, q.col);
          var tw = K.tweenBox(src, dstBox, fly / 0.86, q.lift);
          L.block(S, tw.x + 8, tw.y + 8, Math.max(24, tw.w - 16), Math.max(24, tw.h - 16), {
            color: q.color, tone: 0.34, seed: 'fly-' + q.k
          });
        } else {
          dst.draw({ kind: 'key', color: q.color, tone: 0.16 });
        }
      }
    });

    c.part('tbl:rtot', function () {
      cells.pos.draw({ kind: 'plain', color: 'a1' });
      cells.neg.draw({ kind: 'plain', color: 'a2' });
    });

    c.part('tbl:ctot', function () {
      cells.dis.draw({ kind: 'plain', color: 'a1' });
      cells.well.draw({ kind: 'plain', color: 'a2' });
      cells.total.draw({ kind: 'wash', color: 'a2', tone: 0.14 });
    });
  }

  /* Scene 8: Deriving Sensitivity & Specificity down columns */
  function drawCols(S, c) {
    var L = Fable.look;
    var colMode = Math.round(c.v('colMode', 1));
    var sFill = c.v('sFill', 0);
    var pFill = c.v('pFill', 0);
    var tblObj = M.make2x2(S, C100, { cx: 565, cy: 540, colW: 175, rowH: 105, size: 44, seed: 'tcol' });
    var tbl = tblObj.table;

    c.part('tbl:base', function () {
      tbl.draw({
        each: function (r, col) {
          if (colMode === 1 && col === 0 && r >= 0) {
            return { kind: r === 0 ? 'key' : 'wash', color: 'a1', tone: r === 0 ? 0.22 : 0.12 };
          }
          if (colMode === 2 && col === 1 && r >= 0) {
            return { kind: r === 1 ? 'key' : 'wash', color: 'a2', tone: r === 1 ? 0.22 : 0.12 };
          }
          return { kind: 'plain' };
        }
      });
    });

    c.part('calc:sens', function () {
      var bx = 1040, by = 435, bw = 560, bh = 74;
      L.eq(S, '\\frac{24}{30} = 0.80 = 80\\%', bx + bw / 2, 305, { size: 74, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a1', tone: 0.14, seed: 'bs-bg' });
      L.block(S, bx, by, bw * C100.sens * sFill, bh, { color: 'a1', tone: 0.88, seed: 'bs-fg' });
      L.label(S, '24 POSITIVE / 30 DISEASED', bx + bw / 2, by + bh + 52, { size: 42, color: 'a1' });
    });

    c.part('term:sens', function () {
      L.term(S, 'SENSITIVITY', 1320, 700, { size: 54 });
      L.eq(S, '\\frac{TP}{TP + FN}', 1320, 825, { size: 74, color: 'a1' });
    });

    c.part('calc:spec', function () {
      var bx = 1040, by = 435, bw = 560, bh = 74;
      L.eq(S, '\\frac{56}{70} = 0.80 = 80\\%', bx + bw / 2, 305, { size: 74, color: 'a2' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'bp-bg' });
      L.block(S, bx, by, bw * C100.spec * pFill, bh, { color: 'a2', tone: 0.88, seed: 'bp-fg' });
      L.label(S, '56 NEGATIVE / 70 HEALTHY', bx + bw / 2, by + bh + 52, { size: 42, color: 'a2' });
    });

    c.part('term:spec', function () {
      L.term(S, 'SPECIFICITY', 1320, 700, { size: 54 });
      L.eq(S, '\\frac{TN}{TN + FP}', 1320, 825, { size: 74, color: 'a2' });
    });
  }

  /* Scene 9: Flipping seats to rows (PPV, Sens vs PPV contrast, NPV) */
  function drawRows(S, c) {
    var L = Fable.look;
    var rowMode = Math.round(c.v('rowMode', 1));
    var ppvFill = c.v('ppvFill', 0);
    var npvFill = c.v('npvFill', 0);
    var cmpBar = c.v('cmpBar', 0);

    var tblObj = M.make2x2(S, C100, { cx: 565, cy: 540, colW: 175, rowH: 105, size: 44, seed: 'trow' });
    var tbl = tblObj.table;

    c.part('tbl:base', function () {
      tbl.draw({
        each: function (r, col) {
          if (rowMode === 1 && r === 0 && col >= 0) {
            return { kind: col === 0 ? 'key' : 'wash', color: 'a1', tone: col === 0 ? 0.22 : 0.12 };
          }
          if (rowMode === 2 && r === 1 && col >= 0) {
            return { kind: col === 1 ? 'key' : 'wash', color: 'a2', tone: col === 1 ? 0.22 : 0.12 };
          }
          return { kind: 'plain' };
        }
      });
    });

    c.part('hero:pos', function () {
      M.drawCassette(S, { x: 1340, y: 375, k: 0.72, turn: 0 }, {
        name: 'row-rdt', wick: 1, tBand: 1, cBand: 1, flowT: c.now
      });
      L.label(S, 'POSITIVE RESULT', 1340, 520, { size: 46, color: 'a1' });
    });

    c.part('q:mark', function () {
      L.num(S, '80% ?', 1340, 700, { size: 150, color: 'a1' });
    });

    c.part('calc:ppv', function () {
      var bx = 1070, by = 435, bw = 560, bh = 74;
      L.eq(S, '\\frac{24}{24 + 14} = \\frac{24}{38} = 63.2\\%', bx + bw / 2, 305, { size: 64, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.16, seed: 'ppv-bg' });
      L.block(S, bx, by, bw * C100.ppv * ppvFill, bh, { color: 'a1', tone: 0.88, seed: 'ppv-fg' });
      L.label(S, '24 TRUE / 38 POSITIVE', bx + bw / 2, by + bh + 52, { size: 42, color: 'a1' });
    });

    c.part('term:ppv', function () {
      L.term(S, 'POSITIVE PREDICTIVE VALUE', 1350, 690, { size: 44 });
      L.eq(S, '\\frac{TP}{TP + FP}', 1350, 830, { size: 74, color: 'a1' });
    });

    c.part('cmp:sensppv', function () {
      var bx = 1070, bw = 560, bh = 68;
      var w30 = bw * (C100.dis / C100.pos);
      var w24 = bw * (C100.tp / C100.pos);

      L.label(S, 'SENSITIVITY: 24 / 30 = 80%', bx + w30 / 2, 290, { size: 42, color: 'a1' });
      L.block(S, bx, 335, w30, bh, { color: 'a1', tone: 0.14, seed: 'cs-bg' });
      L.block(S, bx, 335, w24 * cmpBar, bh, { color: 'a1', tone: 0.88, seed: 'cs-fg' });

      L.label(S, 'PPV: 24 / 38 = 63.2%', bx + bw / 2, 560, { size: 42, color: 'a2' });
      L.block(S, bx, 605, bw, bh, { color: 'a2', tone: 0.14, seed: 'cp-bg' });
      L.block(S, bx, 605, w24 * cmpBar, bh, { color: 'a1', tone: 0.88, seed: 'cp-fg' });
    });

    c.part('calc:npv', function () {
      var bx = 1070, by = 435, bw = 560, bh = 74;
      L.eq(S, '\\frac{56}{56 + 6} = \\frac{56}{62} = 90.3\\%', bx + bw / 2, 305, { size: 64, color: 'a2' });
      L.block(S, bx, by, bw, bh, { color: 'a1', tone: 0.16, seed: 'npv-bg' });
      L.block(S, bx, by, bw * C100.npv * npvFill, bh, { color: 'a2', tone: 0.88, seed: 'npv-fg' });
      L.label(S, '56 TRUE / 62 NEGATIVE', bx + bw / 2, by + bh + 52, { size: 42, color: 'a2' });
    });

    c.part('term:npv', function () {
      L.term(S, 'NEGATIVE PREDICTIVE VALUE', 1350, 690, { size: 44 });
      L.eq(S, '\\frac{TN}{TN + FN}', 1350, 830, { size: 74, color: 'a2' });
    });
  }

  /* Scene 10: Formula twins (columns above, rows below, mini 2x2 icons) */
  function drawFormulas(S, c) {
    var L = Fable.look;
    c.part('top:pair', function () {
      M.drawMini2x2(S, 540, 145, 92, 'sens');
      L.eq(S, '\\frac{TP}{TP + FN}', 540, 265, { size: 80, color: 'a1' });
      L.term(S, 'SENSITIVITY', 540, 385, { size: 46 });

      M.drawMini2x2(S, 1380, 145, 92, 'spec');
      L.eq(S, '\\frac{TN}{TN + FP}', 1380, 265, { size: 80, color: 'a2' });
      L.term(S, 'SPECIFICITY', 1380, 385, { size: 46 });
    });

    c.part('bot:pair', function () {
      M.drawMini2x2(S, 540, 650, 92, 'ppv');
      L.eq(S, '\\frac{TP}{TP + FP}', 540, 775, { size: 80, color: 'a1' });
      L.term(S, 'PPV', 540, 895, { size: 46 });

      M.drawMini2x2(S, 1380, 650, 92, 'npv');
      L.eq(S, '\\frac{TN}{TN + FN}', 1380, 775, { size: 80, color: 'a2' });
      L.term(S, 'NPV', 1380, 895, { size: 46 });
    });

    c.part('mid:rule', function (q) {
      L.line(S, 220, 520, 220 + 1480 * q, 520, { color: 'a2', w: 'data' });
      L.label(S, 'COLUMNS', 960, 475, { size: 42, color: 'a1' });
      L.label(S, 'ROWS', 960, 565, { size: 42, color: 'a2' });
    });
  }

  /* Scenes 11 & 12: Balochistan Cholera RDT (N=1,000) build + metrics */
  function drawCholera(S, c) {
    var L = Fable.look;
    var step = Math.round(c.v('chStep', 0));
    var b1 = c.v('chBar', 0);
    var b2 = c.v('chBar2', 0);
    var b3 = c.v('chBar3', 0);
    var b4 = c.v('chBar4', 0);

    var blanks = {};
    if (step < 1) blanks.fp = '?';
    if (step < 2) blanks.tn = '?';
    if (step < 3) { blanks.dis = '?'; blanks.well = '?'; }

    var tblObj = M.make2x2(S, CHOL, {
      cx: 565, cy: 550, colW: 175, rowH: 105, size: 44, seed: 'tchol',
      col0: 'CHOLERA +', col1: 'NO CHOLERA', blanks: blanks
    });
    var tbl = tblObj.table;

    c.part('tbl:ch', function () {
      tbl.draw({
        each: function (r, col) {
          if (step === 1 && r === 0 && col === 1) return { kind: 'key', color: 'a1', tone: 0.20 };
          if (step === 2 && r === 1 && col === 1) return { kind: 'key', color: 'a2', tone: 0.20 };
          if (step === 4 && col === 0 && r >= 0) return { kind: r === 0 ? 'key' : 'wash', color: 'a1', tone: r === 0 ? 0.22 : 0.12 };
          if (step === 5 && col === 1 && r >= 0) return { kind: r === 1 ? 'key' : 'wash', color: 'a2', tone: r === 1 ? 0.22 : 0.12 };
          if (step === 6 && r === 0 && col >= 0) return { kind: col === 0 ? 'key' : 'wash', color: 'a1', tone: col === 0 ? 0.22 : 0.12 };
          if (step === 7 && r === 1 && col >= 0) return { kind: col === 1 ? 'key' : 'wash', color: 'a2', tone: col === 1 ? 0.22 : 0.12 };
          return { kind: 'plain' };
        }
      });
    });

    c.part('hdr:ch', function () {
      L.label(S, 'BALOCHISTAN · N = 1,000', 565, 250, { size: 46, color: 'a1' });
    });

    c.part('calc:fp', function () {
      L.label(S, 'FALSE POSITIVES', 1350, 310, { size: 46, color: 'a1' });
      L.eq(S, '246 - 200 = 46', 1350, 480, { size: 80, color: 'a1' });
    });

    c.part('calc:tn', function () {
      L.label(S, 'TRUE NEGATIVES', 1350, 310, { size: 46, color: 'a2' });
      L.eq(S, '754 - 30 = 724', 1350, 480, { size: 80, color: 'a2' });
    });

    c.part('calc:cols', function () {
      L.label(S, 'COLUMN TOTALS', 1350, 280, { size: 46, color: 'a2' });
      L.eq(S, '200 + 30 = 230', 1350, 450, { size: 74, color: 'a1' });
      L.eq(S, '46 + 724 = 770', 1350, 610, { size: 74, color: 'a2' });
    });

    function drawMetricBar(title, fracTex, pctVal, barQ, col, claimPct) {
      var bx = 1040, by = 520, bw = 580, bh = 74;
      L.term(S, title, bx + bw / 2, 200, { size: 52 });
      L.eq(S, fracTex, bx + bw / 2, 370, { size: 72, color: col });
      L.block(S, bx, by, bw, bh, { color: col, tone: 0.14, seed: 'cm-bg' });
      L.block(S, bx, by, bw * pctVal * barQ, bh, { color: col, tone: 0.88, seed: 'cm-fg' });
      if (claimPct != null) {
        var cx = bx + bw * claimPct;
        L.line(S, cx, by - 16, cx, by + bh + 16, { color: 'a2', w: 5, dash: [8, 6] });
        L.label(S, 'CLAIM ' + fmt(claimPct * 100, 0) + '%', cx, by + bh + 54, { size: 42, color: 'a2' });
      } else {
        L.label(S, fmt(pctVal * 100, 2) + '%', bx + bw / 2, by + bh + 54, { size: 48, color: col });
      }
    }

    c.part('bar:sens', function () {
      drawMetricBar('SENSITIVITY', '\\frac{200}{230} = 86.96\\%', CHOL.sens, b1, 'a1', 0.93);
    });
    c.part('bar:spec', function () {
      drawMetricBar('SPECIFICITY', '\\frac{724}{770} = 94.03\\%', CHOL.spec, b2, 'a2', 0.97);
    });
    c.part('bar:ppv', function () {
      drawMetricBar('PPV', '\\frac{200}{246} = 81.30\\%', CHOL.ppv, b3, 'a1', null);
    });
    c.part('bar:npv', function () {
      drawMetricBar('NPV', '\\frac{724}{754} = 96.02\\%', CHOL.npv, b4, 'a2', null);
    });
  }

  /* Scene 13: Break case — Yellow Fever study (N=10,000) */
  function drawBreak(S, c) {
    var L = Fable.look;
    var intro = c.v('yfIntro', 0);
    var yfS = c.v('yfS', 0);
    var yfP = c.v('yfP', 0);
    var tblObj = M.make2x2(S, YF, {
      cx: 565, cy: 550, colW: 175, rowH: 105, size: 44, seed: 'tyf',
      col0: 'YF +', col1: 'NO YF'
    });
    var tbl = tblObj.table;

    c.part('hero:acc', function () {
      L.label(S, 'YELLOW FEVER · N = 10,000', 960, 210, { size: 48, color: 'a2' });
      L.num(S, fmt(YF.acc * 100 * intro, 1) + '%', 620, 490, { size: 170, color: 'a2' });
      L.label(S, 'ACCURACY', 620, 650, { size: 46, color: 'a2' });
      L.num(S, fmt(YF.spec * 100 * intro, 2) + '%', 1300, 490, { size: 170, color: 'a2' });
      L.label(S, 'SPECIFICITY', 1300, 650, { size: 46, color: 'a2' });
    });

    c.part('tbl:yf', function () {
      tbl.draw({
        each: function (r, col) {
          if (r === 0 && col === 0) return { kind: 'key', color: 'a1', tone: 0.22 };
          if (r === 1 && col === 0) return { kind: 'wash', color: 'a1', tone: 0.14 };
          return { kind: 'plain' };
        }
      });
    });

    c.part('yf:sens', function () {
      var bx = 1040, by = 520, bw = 580, bh = 76;
      L.term(S, 'SENSITIVITY', bx + bw / 2, 200, { size: 52 });
      L.eq(S, '\\frac{32}{250} = 12.8\\%', bx + bw / 2, 375, { size: 78, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a1', tone: 0.14, seed: 'yfs-bg' });
      L.block(S, bx, by, bw * YF.sens * yfS, bh, { color: 'a1', tone: 0.90, seed: 'yfs-fg' });
      L.label(S, '32 CAUGHT · 218 MISSED', bx + bw / 2, by + bh + 54, { size: 42, color: 'a1' });
    });

    c.part('yf:ppv', function () {
      var bx = 1040, by = 520, bw = 580, bh = 76;
      L.term(S, 'PPV', bx + bw / 2, 200, { size: 52 });
      L.eq(S, '\\frac{32}{84} = 38.10\\%', bx + bw / 2, 375, { size: 78, color: 'a1' });
      L.block(S, bx, by, bw, bh, { color: 'a2', tone: 0.14, seed: 'yfp-bg' });
      L.block(S, bx, by, bw * YF.ppv * yfP, bh, { color: 'a1', tone: 0.90, seed: 'yfp-fg' });
      L.label(S, '32 TRUE · 52 FALSE ALARMS', bx + bw / 2, by + bh + 54, { size: 42, color: 'a1' });
    });
  }

  /* Scene 14: Hero home + column/row rule summary */
  function drawClose(S, c) {
    var L = Fable.look;
    var pose = { x: 960, y: 370, k: 1.15, turn: 0 };
    var tAnchor = M.cassetteAnchor(pose, 28, 62);

    c.part('rdt', function () {
      M.drawCassette(S, pose, {
        name: 'close-rdt',
        wick: 1,
        tBand: 1,
        cBand: 1,
        flowT: c.now
      });
    });

    c.part('chip:cols', function () {
      var b = L.chip(S, 'COLUMNS: SENS & SPEC', 540, 770, {
        color: 'a1', tone: 0.16, w: 540, h: 140, size: 44
      });
      L.arrow(S, b.cx + 80, b.y - 12, tAnchor[0] - 20, tAnchor[1] + 28, { color: 'a1', w: 5 });
    });

    c.part('chip:rows', function () {
      var b = L.chip(S, 'ROWS: PPV & NPV', 1380, 770, {
        color: 'a2', tone: 0.16, w: 540, h: 140, size: 44
      });
      L.arrow(S, b.cx - 80, b.y - 12, tAnchor[0] + 20, tAnchor[1] + 28, { color: 'a2', w: 5 });
    });
  }

  F.film({
    id: 'mod33-ep1',
    name: 'Screening Tests: Four Counts, Four Measures',
    series: 'mod33',
    part: 1,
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
      AWD: 'A W D'
    },
    shots: [
      /* 1. Opening card */
      {
        id: 'title',
        card: true,
        say: 'A pink band on a paper strip says positive. How much should you trust it?',
        draw: function (S) { F.look.card(S, ['Inside a', 'screening test']); }
      },

      /* 2. Physical mechanism of a rapid lateral-flow screening cassette */
      {
        id: 'strip_wick',
        scene: 'strip',
        draw: drawStrip,
        beats: [
          {
            say: 'Place a liquid drop into the sample well on the left.',
            show: ['rdt', 'lbl:well'],
            focus: 'rdt',
            cam: 'wide',
            set: { drop: { to: 1, over: 1.4 } },
            pause: 'short'
          },
          {
            say: 'Paper pulls fluid forward by capillary flow, picking up pink marker beads.',
            show: 'lbl:pads',
            hide: 'lbl:well',
            focus: 'rdt',
            cam: { on: [960, 540], z: 1.32 },
            set: {
              cutaway: { to: 1, over: 0.9 },
              wick: { to: 0.48, over: 2.0, after: 0.3, as: 'linear' }
            },
            pause: 'short'
          },
          {
            say: 'Across the window, two lines can form: a test line and a control line.',
            show: 'lbl:bands',
            hide: 'lbl:pads',
            focus: 'rdt',
            cam: 'wide',
            set: {
              wick: { to: 1, over: 1.9, as: 'linear' },
              tband: { to: 1, over: 0.7, after: 0.7 },
              cband: { to: 1, over: 0.7, after: 1.2 }
            },
            pause: 'land'
          }
        ]
      },

      /* 3. Micro capture-line lens: TP, FN (low load), FP (cross-reactivity) */
      {
        id: 'micro_capture',
        scene: 'micro',
        draw: drawMicro,
        beats: [
          {
            say: 'At the test line, capture arms lock onto target molecules and stack into pink.',
            show: ['rdt', 'mic:lens', 'mic:tp'],
            focus: ['rdt', 'mic:lens'],
            cam: 'wide',
            set: { mode: 0, bind: { to: 1, over: 1.4 }, tb: { to: 1, over: 1.0, after: 0.3 } },
            pause: 'short'
          },
          {
            say: 'A faint sample carries too few targets to stick, leaving the line blank.',
            show: 'mic:fn',
            hide: ['mic:tp', 'rdt'],
            focus: 'mic:lens',
            cam: { on: [1065, 520], z: 1.32 },
            set: { mode: 1, bind: 0, tb: { to: 0, over: 0.8 } },
            pause: 'land'
          },
          {
            say: 'Or look-alike debris in a healthy sample snags the arms by mistake.',
            show: ['rdt', 'mic:fp'],
            hide: 'mic:fn',
            focus: ['rdt', 'mic:lens'],
            cam: 'wide',
            set: { mode: 2, bind: 0.7, tb: { to: 0.78, over: 1.0, after: 0.3 } },
            pause: 'land'
          }
        ]
      },

      /* 4. Natural history of disease & secondary prevention */
      {
        id: 'natural_history',
        scene: 'timeline',
        draw: drawTimeline,
        beats: [
          {
            say: 'Disease unfolds in four stages, starting silently long before symptoms appear.',
            show: ['stages', 'events'],
            focus: 'stages',
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'Usually, care begins late, only after symptoms start in clinical disease.',
            show: 'detect',
            focus: ['stages', 'detect'],
            cam: { on: [960, 540], z: 1.30 },
            pause: 'short'
          },
          {
            say: 'Screening shifts detection left into the preclinical window. That is secondary prevention.',
            show: 'term:sec',
            focus: ['detect', 'term:sec'],
            cam: 'wide',
            set: { detX: { to: 772, over: 1.5, as: 'ease' } },
            pause: 'breath'
          }
        ]
      },

      /* 5. Screening vs confirmatory gold-standard diagnosis */
      {
        id: 'screen_vs_diag',
        scene: 'screen_diag',
        draw: drawScreenDiag,
        beats: [
          {
            say: 'Screening tests groups without symptoms to flag who needs a closer look.',
            show: 'scr:card',
            focus: 'scr:card',
            cam: { on: 'scr:card', z: 1.32 },
            pause: 'short'
          },
          {
            say: 'Positive screens still need a slower lab gold standard, such as PCR, for diagnosis.',
            show: ['diag:tube', 'bridge:arrow'],
            focus: ['diag:tube', 'bridge:arrow'],
            cam: 'wide',
            pause: 'land'
          }
        ]
      },

      /* 6. 100-person cohort: true disease columns + positive test rows */
      {
        id: 'cohort_truth',
        scene: 'cohort',
        draw: drawCohort,
        beats: [
          {
            say: 'Follow ' + wInt(C100.n) + ' people checked by the lab gold standard.',
            show: ['grid:tp', 'grid:fn', 'lbl:truth'],
            focus: ['grid:tp', 'grid:fn'],
            cam: { on: ['grid:tp', 'grid:fn'], fit: 0.65 },
            pause: 'short'
          },
          {
            say: wInt(C100.dis) + ' on the left truly have disease, while ' + wInt(C100.well) + ' on the right are healthy.',
            show: ['grid:fp', 'grid:tn'],
            focus: ['grid:fp', 'grid:tn'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'Now test everyone with the strip. Shaded tiles mark the ' + wInt(C100.pos) + ' positive results.',
            show: 'lbl:posrow',
            focus: ['grid:tp', 'grid:fp'],
            set: { wash: { to: 1, over: 1.2 } },
            pause: 'land'
          }
        ]
      },

      /* 7. Four screening outcomes one by one (TP, FN/Type II, FP/Type I, TN) */
      {
        id: 'cohort_four',
        scene: 'cohort',
        draw: drawCohort,
        beats: [
          {
            say: wInt(C100.tp) + ' diseased people test positive: true positives.',
            show: 'call:tp',
            hide: ['lbl:truth', 'lbl:posrow'],
            focus: ['grid:tp', 'call:tp'],
            cam: { on: ['grid:tp', 'call:tp'], fit: 0.72 },
            pause: 'short'
          },
          {
            say: wInt(C100.fn) + ' diseased people test negative: false negatives, or type two errors.',
            show: 'call:fn',
            hide: 'call:tp',
            focus: ['grid:fn', 'call:fn'],
            cam: { on: ['grid:fn', 'call:fn'], fit: 0.72 },
            pause: 'land'
          },
          {
            say: wInt(C100.fp) + ' healthy people test positive: false positives, or type one errors.',
            show: 'call:fp',
            hide: 'call:fn',
            focus: ['grid:fp', 'call:fp'],
            cam: { on: ['grid:fp', 'call:fp'], fit: 0.72 },
            pause: 'land'
          },
          {
            say: 'And ' + wInt(C100.tn) + ' healthy people test negative: true negatives.',
            show: 'call:tn',
            hide: 'call:fp',
            focus: ['grid:tn', 'call:tn'],
            cam: 'wide',
            pause: 'breath'
          }
        ]
      },

      /* 8. 2x2 screening table orientation + flying counts */
      {
        id: 'table_orient',
        scene: 'table2x2',
        draw: drawTable2x2,
        beats: [
          {
            say: 'Put true disease across the columns and test results down the rows.',
            show: ['cohort', 'tbl:colhdr', 'tbl:rowhdr', 'tbl:orient'],
            focus: ['tbl:colhdr', 'tbl:rowhdr', 'tbl:orient'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'The four counts land in order: ' + wInt(C100.tp) + ', ' + wInt(C100.fp) + ', ' + wInt(C100.fn) + ', and ' + wInt(C100.tn) + '.',
            show: 'tbl:cells',
            hide: 'tbl:orient',
            focus: 'tbl:cells',
            set: { fly: { to: 1, over: 1.7 } },
            pause: 'land'
          },
          {
            say: 'Columns total ' + wInt(C100.dis) + ' and ' + wInt(C100.well) + '. Rows total ' + wInt(C100.pos) + ' and ' + wInt(C100.neg) + '.',
            show: ['tbl:rtot', 'tbl:ctot'],
            hide: 'cohort',
            focus: ['tbl:rtot', 'tbl:ctot'],
            cam: { on: [1220, 555], z: 1.32 },
            pause: 'breath'
          }
        ]
      },

      /* 9. Deriving Sensitivity from Column 1 */
      {
        id: 'derive_sens',
        scene: 'cols',
        draw: drawCols,
        beats: [
          {
            say: 'Isolate the left column: the ' + wInt(C100.dis) + ' people who truly have disease.',
            show: 'tbl:base',
            focus: 'tbl:base',
            cam: { on: 'tbl:base', fit: 0.65 },
            set: { colMode: 1 },
            pause: 'short'
          },
          {
            say: wInt(C100.tp) + ' of ' + wInt(C100.dis) + ' test positive. ' + wInt(C100.tp) + ' divided by ' + wInt(C100.dis) + ' is ' + wPct(C100.sens, 0) + '.',
            show: 'calc:sens',
            focus: 'calc:sens',
            cam: 'wide',
            set: { sFill: { to: 1, over: 1.4 } },
            pause: 'land'
          },
          {
            say: 'That column share is sensitivity: true positives divided by all diseased people.',
            show: 'term:sens',
            focus: ['calc:sens', 'term:sens'],
            pause: 'breath'
          }
        ]
      },

      /* 10. Deriving Specificity from Column 2 */
      {
        id: 'derive_spec',
        scene: 'cols',
        draw: drawCols,
        beats: [
          {
            say: 'Switch to the right column: the ' + wInt(C100.well) + ' healthy people.',
            hide: ['calc:sens', 'term:sens'],
            focus: 'tbl:base',
            cam: { on: 'tbl:base', fit: 0.65 },
            set: { colMode: 2 },
            pause: 'short'
          },
          {
            say: wInt(C100.tn) + ' of ' + wInt(C100.well) + ' test negative. ' + wInt(C100.tn) + ' divided by ' + wInt(C100.well) + ' is ' + wPct(C100.spec, 0) + '.',
            show: 'calc:spec',
            focus: 'calc:spec',
            cam: 'wide',
            set: { pFill: { to: 1, over: 1.4 } },
            pause: 'land'
          },
          {
            say: 'That right-column share is specificity: true negatives divided by all healthy people.',
            show: 'term:spec',
            focus: ['calc:spec', 'term:spec'],
            pause: 'breath'
          }
        ]
      },

      /* 11. Flip seats to the patient: think pause! */
      {
        id: 'flip_question',
        scene: 'rows',
        think: 4,
        draw: drawRows,
        beats: [
          {
            say: 'Now sit in the patient chair with a positive pink test line.',
            show: 'hero:pos',
            focus: 'hero:pos',
            cam: { on: 'hero:pos', fit: 0.65 },
            set: { rowMode: 1 },
            pause: 'short'
          },
          {
            say: 'Across these ' + wInt(C100.pos) + ' positive tests, is your chance of disease still ' + wPct(C100.sens, 0) + '?',
            show: ['tbl:base', 'q:mark'],
            focus: ['tbl:base', 'q:mark'],
            cam: 'wide',
            pause: 'short'
          }
        ]
      },

      /* 12. Deriving PPV from Row 1 + second-angle contrast 24/30 vs 24/38 */
      {
        id: 'derive_ppv',
        scene: 'rows',
        draw: drawRows,
        beats: [
          {
            say: wInt(C100.tp) + ' plus ' + wInt(C100.fp) + ' makes ' + wInt(C100.pos) + ' positive tests. ' + wInt(C100.tp) + ' over ' + wInt(C100.pos) + ' is ' + wPct(C100.ppv, 1) + '.',
            show: 'calc:ppv',
            hide: ['hero:pos', 'q:mark'],
            focus: 'calc:ppv',
            cam: 'wide',
            set: { ppvFill: { to: 1, over: 1.4 } },
            pause: 'land'
          },
          {
            say: 'This row share is positive predictive value: the chance a positive test is true.',
            show: 'term:ppv',
            focus: ['calc:ppv', 'term:ppv'],
            pause: 'land'
          },
          {
            say: 'Both have ' + wInt(C100.tp) + ' on top. Sensitivity divides by ' + wInt(C100.dis) + ' cases; predictive value divides by ' + wInt(C100.pos) + ' positives.',
            show: 'cmp:sensppv',
            hide: ['calc:ppv', 'term:ppv'],
            focus: 'cmp:sensppv',
            set: { cmpBar: { to: 1, over: 1.1 } },
            pause: 'breath'
          }
        ]
      },

      /* 13. Deriving NPV from Row 2 */
      {
        id: 'derive_npv',
        scene: 'rows',
        draw: drawRows,
        beats: [
          {
            say: wInt(C100.tn) + ' plus ' + wInt(C100.fn) + ' makes ' + wInt(C100.neg) + ' negatives. ' + wInt(C100.tn) + ' over ' + wInt(C100.neg) + ' is ' + wPct(C100.npv, 1) + '.',
            show: 'calc:npv',
            hide: 'cmp:sensppv',
            focus: 'calc:npv',
            cam: 'wide',
            set: { npvFill: { to: 1, over: 1.4 }, rowMode: 2 },
            pause: 'land'
          },
          {
            say: 'That lower row share is negative predictive value: how well a negative rules out disease.',
            show: 'term:npv',
            focus: ['calc:npv', 'term:npv'],
            pause: 'breath'
          }
        ]
      },

      /* 14. Formula twins: shared fraction shape */
      {
        id: 'formula_twins',
        scene: 'formulas',
        draw: drawFormulas,
        beats: [
          {
            say: 'Every measure is a match divided by its group. Sensitivity and specificity divide down columns.',
            show: 'top:pair',
            focus: 'top:pair',
            cam: { on: [960, 275], z: 1.32 },
            pause: 'land'
          },
          {
            say: 'Predictive values keep the same numerators, but divide across the test rows.',
            show: 'bot:pair',
            focus: 'bot:pair',
            cam: { on: [960, 845], z: 1.32 },
            pause: 'land'
          },
          {
            say: 'Columns judge the test; rows interpret the patient result.',
            show: 'mid:rule',
            focus: 'mid:rule',
            cam: 'wide',
            pause: 'breath'
          }
        ]
      },

      /* 15. Balochistan Cholera RDT field validation (N = 1,000): building the 2x2 table step by step */
      {
        id: 'cholera_build',
        scene: 'cholera',
        draw: drawCholera,
        beats: [
          {
            say: 'In Balochistan after floods, ' + wInt(CHOL.n) + ' patients took a cholera rapid test beside lab checks.',
            show: ['tbl:ch', 'hdr:ch'],
            focus: 'tbl:ch',
            cam: { on: [565, 495], z: 1.35 },
            set: { chStep: 0 },
            pause: 'short'
          },
          {
            say: wInt(CHOL.pos) + ' tests were positive, with ' + wInt(CHOL.tp) + ' confirmed. Subtracting leaves ' + wInt(CHOL.fp) + ' false positives.',
            show: 'calc:fp',
            hide: 'hdr:ch',
            focus: 'calc:fp',
            cam: 'wide',
            set: { chStep: 1 },
            pause: 'land'
          },
          {
            say: 'Of ' + wInt(CHOL.neg) + ' negatives, ' + wInt(CHOL.fn) + ' were missed cholera. That leaves ' + wInt(CHOL.tn) + ' true negatives.',
            show: 'calc:tn',
            hide: 'calc:fp',
            focus: 'calc:tn',
            set: { chStep: 2 },
            pause: 'land'
          },
          {
            say: 'Adding columns gives ' + wInt(CHOL.dis) + ' cholera cases and ' + wInt(CHOL.well) + ' disease-free patients.',
            show: 'calc:cols',
            hide: 'calc:tn',
            focus: 'calc:cols',
            set: { chStep: 3 },
            pause: 'breath'
          }
        ]
      },

      /* 16. Balochistan Cholera RDT metrics vs manufacturer claims */
      {
        id: 'cholera_metrics',
        scene: 'cholera',
        draw: drawCholera,
        beats: [
          {
            say: 'Sensitivity is ' + wInt(CHOL.tp) + ' over ' + wInt(CHOL.dis) + ', or ' + wPct(CHOL.sens, 2) + '. That trails the ninety three percent claim.',
            show: 'bar:sens',
            hide: 'calc:cols',
            focus: 'bar:sens',
            set: { chStep: 4, chBar: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Specificity is ' + wInt(CHOL.tn) + ' over ' + wInt(CHOL.well) + '. That gives ' + wPct(CHOL.spec, 2) + ', below ninety seven percent.',
            show: 'bar:spec',
            hide: 'bar:sens',
            focus: 'bar:spec',
            set: { chStep: 5, chBar: 0, chBar2: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Positive predictive value is ' + wInt(CHOL.tp) + ' over ' + wInt(CHOL.pos) + ', or ' + wPct(CHOL.ppv, 2) + '.',
            show: 'bar:ppv',
            hide: 'bar:spec',
            focus: 'bar:ppv',
            set: { chStep: 6, chBar3: { to: 1, over: 1.3 } },
            pause: 'short'
          },
          {
            say: 'Negative predictive value is ' + wInt(CHOL.tn) + ' over ' + wInt(CHOL.neg) + ', giving ' + wPct(CHOL.npv, 2) + '.',
            show: 'bar:npv',
            hide: 'bar:ppv',
            focus: 'bar:npv',
            set: { chStep: 7, chBar4: { to: 1, over: 1.3 } },
            pause: 'land'
          }
        ]
      },

      /* 17. Break case: Yellow Fever study (N = 10,000) */
      {
        id: 'yf_break',
        scene: 'break',
        draw: drawBreak,
        beats: [
          {
            say: 'Can ' + wPct(YF.spec, 2) + ' specificity hide a broken test? Check this yellow fever study.',
            show: 'hero:acc',
            focus: 'hero:acc',
            cam: 'wide',
            set: { yfIntro: { to: 1, over: 1.2 } },
            pause: 'short'
          },
          {
            say: 'Only ' + wInt(YF.tp) + ' cases test positive, while ' + wInt(YF.fn) + ' sick patients test negative.',
            show: 'tbl:yf',
            hide: 'hero:acc',
            focus: 'tbl:yf',
            cam: { on: 'tbl:yf', fit: 0.65 },
            pause: 'land'
          },
          {
            say: wInt(YF.tp) + ' out of ' + wInt(YF.dis) + ' cases gives ' + wPct(YF.sens, 1) + ' sensitivity. Nearly nine in ten are missed.',
            show: 'yf:sens',
            focus: 'yf:sens',
            cam: 'wide',
            set: { yfS: { to: 1, over: 1.4 } },
            pause: 'land'
          },
          {
            say: 'Of ' + wInt(YF.pos) + ' positives, ' + wInt(YF.fp) + ' are false alarms, dropping predictive value to ' + wPct(YF.ppv, 2) + '.',
            show: 'yf:ppv',
            hide: 'yf:sens',
            focus: 'yf:ppv',
            set: { yfP: { to: 1, over: 1.4 } },
            pause: 'breath'
          }
        ]
      },

      /* 18. Return hero home + bridge to Episode 2 */
      {
        id: 'takeaway',
        scene: 'close',
        draw: drawClose,
        beats: [
          {
            say: 'Columns judge the strip against truth: sensitivity catches disease, specificity clears health.',
            show: ['rdt', 'chip:cols'],
            focus: ['rdt', 'chip:cols'],
            cam: 'wide',
            pause: 'land'
          },
          {
            say: 'Rows interpret your result. Next, watch predictive value flip when disease grows rare.',
            show: 'chip:rows',
            focus: 'chip:rows',
            pause: 'breath'
          }
        ]
      },

      /* 19. Closing card */
      {
        id: 'end_card',
        card: true,
        say: 'Same four counts: divide down columns for the test, and across rows for the result.',
        draw: function (S) { F.look.card(S, ['Columns: test', 'Rows: result']); }
      }
    ]
  });
})();
