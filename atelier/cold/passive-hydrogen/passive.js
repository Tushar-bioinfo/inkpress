/*
 * question:  Why can "The vase was broken" hide who did it, and how do you spot that trick?
 * wrong:     A beginner guesses any sentence with "was" is passive ("Maya was quick"), which fails because nobody acts on Maya and "by someone" cannot fit.
 * toy:       Active: MAYA -> BROKE -> VASE (3 slots, 1-word verb); Passive: VASE -> WAS BROKEN -> BY MAYA (2-word verb, 3rd slot optional and droppable).
 * picture:   Three seat boxes across the stage: DOER and RECEIVER trade the front seat while the 1-word verb stretches into a 2-word bridge and the tail drops off.
 * terms:     subject (front seat), agent (doer), past participle (done form), passive voice (be + past participle with receiver in front)
 * breaks:    The same vase with an action that has no receiver ("The vase fell"): empty right slot leaves nobody to promote, so "was fallen" breaks.
 * remember:  Passive voice puts the receiver in the front seat, uses be plus a past participle, and lets the doer disappear.
 */
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  var TOY_ACTIVE = ['MAYA', 'BROKE', 'VASE'];
  var TOY_PASSIVE_VERB = ['WAS', 'BROKEN'];
  var SECOND_CASE = ['MISTAKES', 'WERE', 'MADE'];
  var VERB_BEFORE = 1;
  var VERB_AFTER = TOY_PASSIVE_VERB.length;
  var SLOT_COUNT = TOY_ACTIVE.length;
  var SPOT_STEPS = 2;

  // Shared 3-slot stage geometry (1920 x 1080)
  var CY = 540;
  var X_L = 340, X_M = 960, X_R = 1580;
  var CHIP_W = 420, CHIP_H = 190;

  function drawVaseIcon(L, S, cx, cy, s, color, broken) {
    var pts = [
      [cx - 0.35 * s, cy - 0.55 * s],
      [cx + 0.35 * s, cy - 0.55 * s],
      [cx + 0.24 * s, cy - 0.28 * s],
      [cx + 0.55 * s, cy + 0.15 * s],
      [cx + 0.34 * s, cy + 0.62 * s],
      [cx - 0.34 * s, cy + 0.62 * s],
      [cx - 0.55 * s, cy + 0.15 * s],
      [cx - 0.24 * s, cy - 0.28 * s]
    ];
    var b = L.poly(S, pts, { color: color || 'a2', tone: 0.72, seed: 'vase' });
    if (broken) {
      L.line(S, cx - 0.12 * s, cy - 0.32 * s, cx + 0.16 * s, cy + 0.05 * s, { color: 'a1', w: 'data' });
      L.line(S, cx + 0.16 * s, cy + 0.05 * s, cx - 0.14 * s, cy + 0.38 * s, { color: 'a1', w: 'data' });
    }
    return b;
  }

  function drawPersonIcon(L, S, cx, cy, s, color) {
    var head = L.disc(S, cx, cy - 0.34 * s, 0.24 * s, { color: color || 'a1', tone: 0.85 });
    var body = L.poly(S, [
      [cx - 0.42 * s, cy + 0.52 * s],
      [cx - 0.30 * s, cy + 0.02 * s],
      [cx + 0.30 * s, cy + 0.02 * s],
      [cx + 0.42 * s, cy + 0.52 * s]
    ], { color: color || 'a1', tone: 0.85, seed: 'person' });
    return L.union(head, body);
  }

  function drawSeatFrame(L, S, cx, cy, w, h, color) {
    var x1 = cx - w / 2 - 22, y1 = cy - h / 2 - 22;
    var x2 = cx + w / 2 + 22, y2 = cy + h / 2 + 22;
    L.line(S, x1, y1, x2, y1, { color: color || 'soft', w: 'guide', dash: [14, 10] });
    L.line(S, x2, y1, x2, y2, { color: color || 'soft', w: 'guide', dash: [14, 10] });
    L.line(S, x2, y2, x1, y2, { color: color || 'soft', w: 'guide', dash: [14, 10] });
    L.line(S, x1, y2, x1, y1, { color: color || 'soft', w: 'guide', dash: [14, 10] });
  }

  function crime(S, c) {
    var L = F.look;
    var doerBox = { x: X_L - CHIP_W / 2, y: CY - CHIP_H / 2, w: CHIP_W, h: CHIP_H, cx: X_L, cy: CY, r: X_L + CHIP_W / 2, b: CY + CHIP_H / 2 };
    var actBox = { x: X_M - 180, y: CY - 95, w: 360, h: 190, cx: X_M, cy: CY, r: X_M + 180, b: CY + 95 };
    var recvBox = { x: X_R - CHIP_W / 2, y: CY - CHIP_H / 2, w: CHIP_W, h: CHIP_H, cx: X_R, cy: CY, r: X_R + CHIP_W / 2, b: CY + CHIP_H / 2 };

    drawSeatFrame(L, S, X_L, CY, CHIP_W, CHIP_H, 'faint');

    c.part('c:doer', function (q) {
      drawPersonIcon(L, S, X_L, CY - 225, 130 * F.filmEase(q), 'a1');
      L.chip(S, TOY_ACTIVE[0], X_L, CY, { color: 'a1', tone: 0.22, w: CHIP_W, h: CHIP_H, size: 78 });
    }, { wipe: 'right', dur: 0.6 });

    c.part('c:act', function () {
      L.link(S, doerBox, actBox, { color: 'a2' });
      L.chip(S, TOY_ACTIVE[1], X_M, CY, { color: 'a2', tone: 0.16, w: 360, h: 190, size: 72 });
      L.link(S, actBox, recvBox, { color: 'a2' });
    }, { wipe: 'right', dur: 0.6 });

    c.part('c:recv', function (q) {
      drawVaseIcon(L, S, X_R, CY - 225, 135 * F.filmEase(q), 'a2', true);
      L.chip(S, 'THE ' + TOY_ACTIVE[2], X_R, CY, { color: 'a2', tone: 0.18, w: CHIP_W, h: CHIP_H, size: 74 });
    }, { dur: 0.6 });

    c.part('ct:subj', function () {
      L.term(S, 'subject', X_L, CY + 190, { size: 58 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('ct:agent', function () {
      L.term(S, 'agent', X_L, CY + 295, { size: 58 });
    }, { wipe: 'up', dur: 0.5 });
  }

  function flip(S, c) {
    var L = F.look;
    var sw = F.filmEase(c.v('sw', 0));

    var doerX = X_L + (X_R - X_L) * sw;
    var doerY = CY + 140 * Math.sin(Math.PI * sw);
    var recvX = X_R + (X_L - X_R) * sw;
    var recvY = CY - 140 * Math.sin(Math.PI * sw);

    var recvBox = { x: recvX - CHIP_W / 2, y: recvY - CHIP_H / 2, w: CHIP_W, h: CHIP_H, cx: recvX, cy: recvY, r: recvX + CHIP_W / 2, b: recvY + CHIP_H / 2 };
    var beBox = { x: X_M - 280, y: CY - 95, w: 230, h: 190, cx: X_M - 165, cy: CY, r: X_M - 50, b: CY + 95 };
    var ppBox = { x: X_M - 25, y: CY - 95, w: 310, h: 190, cx: X_M + 130, cy: CY, r: X_M + 285, b: CY + 95 };
    var actBox = { x: X_M - 170, y: CY - 90, w: 340, h: 180, cx: X_M, cy: CY, r: X_M + 170, b: CY + 90 };

    drawSeatFrame(L, S, X_L, CY, CHIP_W, CHIP_H, 'faint');

    c.part('f:act', function () {
      L.chip(S, TOY_ACTIVE[1], X_M, CY, { color: 'a2', tone: 0.16, w: 340, h: 180, size: 70 });
      L.brace(S, actBox.x, CY + 125, actBox.r, CY + 125, { side: -1, depth: 24, label: fmt(VERB_BEFORE, 0), size: 48 });
    }, { dur: 0.4 });

    c.part('f:be', function () {
      L.link(S, recvBox, beBox, { color: 'a2' });
      L.chip(S, TOY_PASSIVE_VERB[0], X_M - 165, CY, { color: 'a2', tone: 0.14, w: 230, h: 190, size: 68 });
    }, { wipe: 'right', dur: 0.5 });

    c.part('f:pp', function () {
      L.chip(S, TOY_PASSIVE_VERB[1], X_M + 130, CY, { color: 'a2', tone: 0.22, w: 310, h: 190, size: 68 });
      L.brace(S, beBox.x, CY + 125, ppBox.r, CY + 125, { side: -1, depth: 28, label: fmt(VERB_AFTER, 0) + ' WORDS', size: 48 });
    }, { wipe: 'right', dur: 0.6 });

    c.part('f:recv', function () {
      drawVaseIcon(L, S, recvX, recvY - 220, 125, 'a2', true);
      L.chip(S, 'THE ' + TOY_ACTIVE[2], recvX, recvY, { color: 'a2', tone: 0.18, w: CHIP_W, h: CHIP_H, size: 72 });
    }, { dur: 0.4 });

    c.part('f:doer', function () {
      drawPersonIcon(L, S, doerX, doerY - 220, 125, 'a1');
      var txt = sw > 0.5 ? 'BY ' + TOY_ACTIVE[0] : TOY_ACTIVE[0];
      L.chip(S, txt, doerX, doerY, { color: 'a1', tone: 0.22, w: CHIP_W, h: CHIP_H, size: 72 });
    }, { dur: 0.4 });

    c.part('ft:subj', function () {
      L.term(S, 'subject', X_L, CY + 205, { size: 58 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('ft:pp', function () {
      L.term(S, 'past participle', X_M + 130, CY - 190, { size: 54 });
    }, { wipe: 'down', dur: 0.5 });
  }

  function wrong(S, c) {
    var L = F.look;
    var wy = 430;
    var x1 = 440, x2 = 960, x3 = 1480;
    var adjBox = { x: x3 - 190, y: wy - 95, w: 380, h: 190, cx: x3, cy: wy, r: x3 + 190, b: wy + 95 };
    var failX = 960, failY = 800;

    c.part('w:subj', function () {
      drawPersonIcon(L, S, x1, wy - 205, 115, 'a1');
      L.chip(S, 'MAYA', x1, wy, { color: 'a1', tone: 0.22, w: 380, h: 190, size: 74 });
    }, { dur: 0.4 });

    c.part('w:be', function () {
      L.chip(S, 'WAS', x2, wy, { color: 'a2', tone: 0.14, w: 340, h: 190, size: 78 });
    }, { dur: 0.4 });

    c.part('w:adj', function () {
      L.chip(S, 'QUICK', x3, wy, { color: 'a2', tone: 0.18, w: 380, h: 190, size: 74 });
      L.label(S, 'STATE', x3, wy + 155, { size: 50 });
    }, { dur: 0.4 });

    c.part('w:fail', function (q) {
      var k = F.filmEase(q);
      L.arrow(S, adjBox.cx, adjBox.b + 16, failX + 220, failY - 102, { color: 'a1', bend: 0.2 });
      L.chip(S, 'BY SOMEONE', failX, failY, { color: 'a1', tone: 0.18, w: 460, h: 190, size: 64 });
      if (k > 0.25) {
        var t = (k - 0.25) / 0.75;
        L.line(S, failX - 245, failY - 115, failX - 245 + 490 * t, failY + 115, { color: 'a1', w: 14 });
        L.line(S, failX - 245, failY + 115, failX - 245 + 490 * t, failY - 115, { color: 'a1', w: 14 });
      }
    }, { wipe: 'down', dur: 0.8 });
  }

  function pattern(S, c) {
    var L = F.look;
    var py = 540;
    var xs = [300, 720, 1160, 1610];

    c.part('p:s', function () {
      drawVaseIcon(L, S, xs[0], py - 220, 115, 'a2', true);
      L.chip(S, 'S', xs[0], py, { color: 'a2', tone: 0.22, w: 280, h: 190, size: 96 });
      L.label(S, 'SUBJECT', xs[0], py + 170, { size: 50 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('p:be', function () {
      L.block(S, xs[1] - 90, py - 245, 75, 75, { color: 'a2', tone: 0.7, seed: 'pb1' });
      L.block(S, xs[1] + 15, py - 245, 75, 75, { color: 'a2', tone: 0.35, seed: 'pb2' });
      L.chip(S, 'BE', xs[1], py, { color: 'a2', tone: 0.14, w: 280, h: 190, size: 92 });
      L.label(S, 'HELPER', xs[1], py + 170, { size: 50 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('p:pp', function () {
      L.block(S, xs[2] - 90, py - 245, 75, 75, { color: 'a2', tone: 0.35, seed: 'pp1' });
      L.block(S, xs[2] + 15, py - 245, 75, 75, { color: 'a2', tone: 0.85, seed: 'pp2' });
      L.chip(S, 'P.P.', xs[2], py, { color: 'a2', tone: 0.22, w: 310, h: 190, size: 88 });
      L.label(S, 'PARTICIPLE', xs[2], py + 170, { size: 48 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('p:ag', function () {
      drawPersonIcon(L, S, xs[3], py - 220, 115, 'a1');
      L.chip(S, 'BY A', xs[3], py, { color: 'a1', tone: 0.20, w: 290, h: 190, size: 84 });
      L.label(S, 'AGENT', xs[3], py + 170, { size: 50 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('pt:passive', function () {
      L.brace(S, xs[1] - 135, py + 235, xs[2] + 150, py + 235, { side: -1, depth: 28 });
      L.term(S, 'passive voice', (xs[1] + xs[2]) / 2, py + 340, { size: 60 });
    }, { wipe: 'down', dur: 0.6 });
  }

  function spot(S, c) {
    var L = F.look;
    var sy = 500;
    var x0 = 330, x1 = 760, x2 = 1110, x3 = 1560;
    var b1 = { x: x1 - 140, y: sy - 90, w: 280, h: 180, cx: x1, cy: sy, r: x1 + 140, b: sy + 90 };
    var b2 = { x: x2 - 150, y: sy - 90, w: 300, h: 180, cx: x2, cy: sy, r: x2 + 150, b: sy + 90 };

    c.part('sp:subj', function () {
      L.chip(S, SECOND_CASE[0], x0, sy, { color: 'a2', tone: 0.18, w: 420, h: 180, size: 68 });
    }, { wipe: 'right', dur: 0.5 });

    c.part('sp:verb', function () {
      L.chip(S, SECOND_CASE[1], x1, sy, { color: 'a2', tone: 0.14, w: 280, h: 180, size: 68 });
      L.chip(S, SECOND_CASE[2], x2, sy, { color: 'a2', tone: 0.22, w: 300, h: 180, size: 68 });
    }, { wipe: 'right', dur: 0.6 });

    c.part('sp:bridge', function () {
      L.brace(S, b1.x, sy + 125, b2.r, sy + 125, { side: -1, depth: 28, label: 'BE + DONE', size: 52 });
      L.line(S, b1.x, sy - 110, b2.r, sy - 110, { color: 'a1', w: 10 });
    }, { wipe: 'down', dur: 0.5 });

    c.part('sp:test', function () {
      L.arrow(S, b2.r + 12, sy, x3 - 195, sy, { color: 'a1' });
      drawPersonIcon(L, S, x3, sy - 205, 110, 'a1');
      L.chip(S, 'BY SOMEONE', x3, sy, { color: 'a1', tone: 0.22, w: 370, h: 180, size: 54 });
    }, { wipe: 'right', dur: 0.6 });

    c.part('sp:ok', function () {
      L.chip(S, 'PASSIVE', (x1 + x2) / 2, sy - 220, { color: 'a1', tone: 0.22, w: 340, h: 120, size: 56 });
    }, { wipe: 'up', dur: 0.5 });

    c.part('sp:hide', function () {
      L.label(S, 'HIDDEN AGENT', x3, sy + 170, { size: 50 });
    }, { wipe: 'up', dur: 0.5 });
  }

  function breaks(S, c) {
    var L = F.look;
    var sBox = { x: X_L - 210, y: CY - 95, w: 420, h: 190, cx: X_L, cy: CY, r: X_L + 210, b: CY + 95 };
    var aBox = { x: X_M - 170, y: CY - 95, w: 340, h: 190, cx: X_M, cy: CY, r: X_M + 170, b: CY + 95 };
    var eBox = { x: X_R - 210, y: CY - 95, w: 420, h: 190, cx: X_R, cy: CY, r: X_R + 210, b: CY + 95 };

    c.part('br:subj', function () {
      drawVaseIcon(L, S, X_L, CY - 225, 130, 'a2', false);
      L.chip(S, 'THE VASE', X_L, CY, { color: 'a2', tone: 0.18, w: 420, h: 190, size: 72 });
    }, { dur: 0.4 });

    c.part('br:act', function () {
      L.link(S, sBox, aBox, { color: 'a2' });
      L.chip(S, 'FELL', X_M, CY, { color: 'a2', tone: 0.16, w: 340, h: 190, size: 74 });
    }, { wipe: 'right', dur: 0.5 });

    c.part('br:empty', function () {
      L.link(S, aBox, eBox, { color: 'soft' });
      drawSeatFrame(L, S, X_R, CY - 90, 380, 360, 'a1');
      L.label(S, 'NO RECEIVER', X_R, CY, { size: 54 });
    }, { dur: 0.5 });

    c.part('br:bad', function () {
      L.chip(S, 'WAS FALLEN', X_M + 120, CY, { color: 'a1', tone: 0.18, w: 500, h: 190, size: 72 });
    }, { wipe: 'right', dur: 0.5 });

    c.part('br:x', function (q) {
      var k = F.filmEase(q);
      var cx = X_M + 120;
      L.line(S, cx - 260, CY - 115, cx - 260 + 520 * k, CY + 115, { color: 'a1', w: 14 });
      L.line(S, cx - 260, CY + 115, cx - 260 + 520 * k, CY - 115, { color: 'a1', w: 14 });
      L.label(S, 'CANNOT FLIP', cx, CY + 180, { size: 52 });
    }, { dur: 0.6 });
  }

  function recap(S, c) {
    var L = F.look;
    var yTop = 340, yBot = 720;
    var drop = F.filmEase(c.v('drop', 0));

    var a1 = { x: 200, y: yTop - 85, w: 340, h: 170, cx: 370, cy: yTop, r: 540, b: yTop + 85 };
    var a2 = { x: 760, y: yTop - 85, w: 340, h: 170, cx: 930, cy: yTop, r: 1100, b: yTop + 85 };
    var a3 = { x: 1320, y: yTop - 85, w: 360, h: 170, cx: 1500, cy: yTop, r: 1680, b: yTop + 85 };

    var p1 = { x: 200, y: yBot - 85, w: 340, h: 170, cx: 370, cy: yBot, r: 540, b: yBot + 85 };
    var p2 = { x: 700, y: yBot - 85, w: 460, h: 170, cx: 930, cy: yBot, r: 1160, b: yBot + 85 };
    var p3 = { x: 1320, y: yBot - 85, w: 380, h: 170, cx: 1510, cy: yBot, r: 1700, b: yBot + 85 };

    c.part('r:act', function () {
      L.label(S, 'ACTIVE', 370, yTop - 150, { size: 48 });
      L.chip(S, TOY_ACTIVE[0], 370, yTop, { color: 'a1', tone: 0.22, w: 340, h: 170, size: 68 });
      L.link(S, a1, a2, { color: 'a2' });
      L.chip(S, TOY_ACTIVE[1], 930, yTop, { color: 'a2', tone: 0.16, w: 340, h: 170, size: 68 });
      L.link(S, a2, a3, { color: 'a2' });
      L.chip(S, TOY_ACTIVE[2], 1500, yTop, { color: 'a2', tone: 0.18, w: 360, h: 170, size: 68 });
    }, { wipe: 'right', dur: 0.6 });

    c.part('r:pas', function () {
      L.label(S, 'PASSIVE', 370, yBot - 150, { size: 48 });
      L.chip(S, TOY_ACTIVE[2], 370, yBot, { color: 'a2', tone: 0.18, w: 340, h: 170, size: 68 });
      L.link(S, p1, p2, { color: 'a2' });
      L.chip(S, TOY_PASSIVE_VERB.join(' '), 930, yBot, { color: 'a2', tone: 0.22, w: 460, h: 170, size: 64 });
      if (drop < 0.98) {
        c.dim(1 - drop, function () {
          var dy = 120 * drop;
          var p3Moved = { x: p3.x, y: p3.y + dy, w: p3.w, h: p3.h, cx: p3.cx, cy: p3.cy + dy, r: p3.r, b: p3.b + dy };
          L.link(S, p2, p3Moved, { color: 'a1' });
          L.chip(S, 'BY ' + TOY_ACTIVE[0], 1510, yBot + dy, { color: 'a1', tone: 0.22, w: 380, h: 170, size: 64 });
        });
      }
    }, { wipe: 'right', dur: 0.6 });
  }

  F.film({
    id: 'passive',
    name: 'How the passive voice hides the doer',
    voice: 'af_heart',
    shots: [
      { id: 'title', card: true, say: 'Why can a sentence hide who broke the vase?', draw: function (S) { F.look.card(S, ['Who broke', 'the vase?']); } },

      { id: 'case_build', scene: 'crime', draw: crime, beats: [
        { say: 'Start with a clear sentence of ' + words(fmt(SLOT_COUNT, 0)) + ' parts: first, the doer, Maya.', show: 'c:doer', focus: 'c:doer', cam: { on: 'c:doer', fit: 0.6 } },
        { say: 'Next comes the action itself: broke.', show: 'c:act', focus: 'c:act', cam: { on: ['c:doer', 'c:act'], fit: 0.78 } },
        { say: 'Last sits the receiver that took the hit: the vase.', show: 'c:recv', focus: 'c:recv', cam: 'wide' }
      ] },
      { id: 'case_terms', scene: 'crime', draw: crime, beats: [
        { say: 'The books call that front seat the subject.', show: 'ct:subj', focus: ['c:doer', 'ct:subj'], cam: { on: ['c:doer', 'ct:subj'], fit: 0.6 } },
        { say: 'And they call the doer who acted the agent.', show: 'ct:agent', focus: ['c:doer', 'ct:agent'], cam: { on: ['c:doer', 'ct:agent'], fit: 0.6 }, pause: 0.5 }
      ] },

      { id: 'swap', scene: 'flip', draw: flip, beats: [
        { say: 'Now trade who sits in that front seat.', show: ['f:doer', 'f:act', 'f:recv'], focus: ['f:doer', 'f:recv'], cam: 'wide' },
        { say: 'Pull the vase to the front, and push Maya to the back.', set: { sw: 1, over: 1.6 }, focus: ['f:recv', 'f:doer'] },
        { say: 'Now the vase sits in the subject seat.', show: 'ft:subj', focus: ['f:recv', 'ft:subj'], cam: { on: ['f:recv', 'ft:subj'], fit: 0.6 } }
      ] },
      { id: 'split_verb', scene: 'flip', draw: flip, beats: [
        { say: 'To make that flip work, the ' + words(fmt(VERB_BEFORE, 0)) + '-word verb stretches to ' + words(fmt(VERB_AFTER, 0)) + '.', hide: 'f:act', show: ['f:be', 'f:pp'], focus: ['f:be', 'f:pp'], cam: 'wide' },
        { say: 'First a helper word, was, then the done form, broken.', focus: 'f:pp', cam: 'wide' },
        { say: 'The books call that done form a past participle.', show: 'ft:pp', focus: ['f:pp', 'ft:pp'], cam: 'wide', pause: 0.5 }
      ] },
      { id: 'drop_agent', scene: 'flip', draw: flip, beats: [
        { say: 'Meanwhile the doer, the agent, hangs on the end with by.', hide: ['ft:subj', 'ft:pp'], focus: 'f:doer', cam: 'wide' },
        { say: 'Drop that tail completely, and the sentence still holds together.', hide: 'f:doer', focus: ['f:recv', 'f:be', 'f:pp'], cam: { on: ['f:recv', 'f:be', 'f:pp'], fit: 0.72 }, pause: 0.5 },
        { say: 'The vase was broken, and Maya vanished without a trace.', focus: ['f:recv', 'f:pp'], cam: { on: ['f:recv', 'f:be', 'f:pp'], fit: 0.72 }, pause: 0.6 }
      ] },

      { id: 'wrong_guess', scene: 'wrong', draw: wrong, beats: [
        { say: 'You might guess any sentence with was is passive.', show: ['w:subj', 'w:be', 'w:adj'], focus: 'w:be', cam: 'wide' },
        { say: 'Try Maya was quick: here was just describes Maya.', focus: ['w:subj', 'w:adj'], cam: { on: ['w:subj', 'w:adj'], fit: 0.72 } },
        { say: 'Nobody acted on her, so adding by someone breaks it.', show: 'w:fail', focus: 'w:fail', cam: 'wide', pause: 0.6 }
      ] },

      { id: 'pattern_build', scene: 'pattern', draw: pattern, beats: [
        { say: 'Here is the passive pattern in order: first the receiver as subject.', show: 'p:s', focus: 'p:s', cam: { on: 'p:s', fit: 0.6 } },
        { say: 'Second, a form of be, such as is, was, or were.', show: 'p:be', focus: 'p:be', cam: { on: 'p:be', fit: 0.6 } },
        { say: 'Third, the done form, the past participle, like broken.', show: 'p:pp', focus: 'p:pp', cam: { on: 'p:pp', fit: 0.6 } }
      ] },
      { id: 'pattern_fuse', scene: 'pattern', draw: pattern, beats: [
        { say: 'Fourth, the agent stays optional behind the word by.', show: 'p:ag', focus: 'p:ag', cam: { on: 'p:ag', fit: 0.6 } },
        { say: 'The subject sits in front, while the agent actually did the action.', focus: ['p:s', 'p:ag'], cam: 'wide' },
        { say: 'Put be plus a past participle together, and you have the passive voice.', show: 'pt:passive', focus: ['p:be', 'p:pp', 'pt:passive'], cam: 'wide', pause: 0.6 }
      ] },

      { id: 'spot_test', scene: 'spot', draw: spot, beats: [
        { say: 'Now test a famous headline with a ' + words(fmt(SPOT_STEPS, 0)) + '-step check: mistakes were made.', show: ['sp:subj', 'sp:verb'], focus: ['sp:subj', 'sp:verb'], cam: { on: ['sp:subj', 'sp:verb'], fit: 0.75 } },
        { say: 'Step one: spot the two-part verb, were plus made.', show: 'sp:bridge', focus: ['sp:verb', 'sp:bridge'], cam: { on: ['sp:subj', 'sp:verb', 'sp:bridge'], fit: 0.78 } },
        { say: 'Step two: try adding by someone right at the end.', show: 'sp:test', focus: 'sp:test', cam: 'wide' }
      ] },
      { id: 'spot_result', scene: 'spot', draw: spot, beats: [
        { say: 'It fits smoothly, so this headline uses the passive voice.', show: 'sp:ok', focus: ['sp:verb', 'sp:ok'], cam: 'wide' },
        { say: 'And notice what it hides: who made the mistakes.', show: 'sp:hide', focus: ['sp:test', 'sp:hide'], cam: 'wide', pause: 0.6 }
      ] },

      { id: 'break_setup', scene: 'breaks', draw: breaks, beats: [
        { say: 'Where does the passive flip stop working?', show: 'br:subj', focus: 'br:subj', cam: { on: 'br:subj', fit: 0.6 } },
        { say: 'Take the same vase: the vase fell.', show: 'br:act', focus: ['br:subj', 'br:act'], cam: { on: ['br:subj', 'br:act'], fit: 0.72 } },
        { say: 'There is no second thing taking the hit, only empty air.', show: 'br:empty', focus: 'br:empty', cam: 'wide' }
      ] },
      { id: 'break_fail', scene: 'breaks', draw: breaks, beats: [
        { say: 'Try flipping it anyway, and you get was fallen.', hide: ['br:act', 'br:empty'], show: 'br:bad', focus: 'br:bad', cam: { on: ['br:subj', 'br:bad'], fit: 0.75 } },
        { say: 'With no receiver to move forward, the passive flip breaks.', show: 'br:x', focus: ['br:bad', 'br:x'], cam: { on: ['br:subj', 'br:bad', 'br:x'], fit: 0.75 }, pause: 0.6 }
      ] },

      { id: 'recap', scene: 'recap', draw: recap, beats: [
        { say: 'First, put the active sentence along the top.', show: 'r:act', focus: 'r:act', cam: { on: 'r:act', fit: 0.75 } },
        { say: 'Now stack the passive version right below it.', show: 'r:pas', focus: 'r:pas', cam: { on: 'r:pas', fit: 0.75 } },
        { say: 'Active puts the agent first and names who acted.', focus: 'r:act', cam: { on: 'r:act', fit: 0.75 } },
        { say: 'Passive puts the receiver first, using be plus a past participle.', focus: 'r:pas', cam: { on: 'r:pas', fit: 0.75 } },
        { say: 'Drop the by-tail, and the agent disappears completely.', set: { drop: 1, over: 1.4 }, focus: 'r:pas', cam: 'wide', pause: 0.7 }
      ] },

      { id: 'end', card: true, say: 'Spot be plus the done form, and ask who is missing.', draw: function (S) { F.look.card(S, ['Passive', 'voice']); } }
    ]
  });
})();
